import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CH01_Q_BACKSTAB } from '../src/assets/keys';
import {
  EXPLORE_ATTACK_BADGE_EDGE,
  EXPLORE_ATTACK_BADGE_OFFSET_X,
  EXPLORE_ATTACK_BADGE_OFFSET_Y,
  EXPLORE_ATTACK_DASH_MS,
  EXPLORE_ATTACK_HIT_COLOR,
  EXPLORE_ATTACK_LOCK_OFFSET_Y,
  EXPLORE_ATTACK_RING_HEIGHT,
  EXPLORE_ATTACK_RING_OFFSET_Y,
  EXPLORE_ATTACK_RING_WIDTH,
  EXPLORE_ATTACK_STRIP_MS,
  exploreAttackBadgeLayout,
  exploreAttackRingPose,
  exploreAttackSwitchMotion,
  exploreStrikeDurationMs,
  planExploreStrike,
} from '../src/world/explore-attack-plan';

/**
 * 邮件 260-A：探索攻击反馈 / 演出公共控制器护栏。
 *
 * 用户拍板：「该交给公共的逻辑交给公共」「确保别的地方没这个问题」。
 * 这里分两层：
 * 1. 纯函数单测：徽标收拢/顶部避让、脚环落点、冲刺几何（朝向/镜像/落位）、
 *    出招时长（含 reduced / speed）、reduced 下不呼吸不放大；
 * 2. 源码级护栏：两场景/模块都接公共控制器、旧私有实现（御膳房 attackTargetRing /
 *    syncAttackFeedback / flashStrikeHit，慈宁宫 beginStrike / updateStrike /
 *    playStrikeFlash 与场景私有 attackRing）不得回归；`showStrikeFrame` /
 *    `setStrikeOverride` / `attackTargetHint` 在 `src/` 里只有一个调用方（控制器）。
 */

const root = process.cwd();
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
/** 去掉块注释/行注释（源码护栏只看真实代码，不看说明文字里的举例）。 */
function code(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

const KITCHEN = `${read('src/scenes/ch01-kitchen-scene.ts')}\n${read('src/explore/features/kitchen/kitchen-core.ts').replace(/\bprotected (?!override\b)/g, 'private ')}`;
const CINING_ENEMIES = read('src/explore/features/enemies/field-enemies.ts');
const CINING_SCENE = `${read('src/scenes/ch01-cining-scene.ts')}\n${read('src/explore/explore-scene.ts')}`;
const CONTROLLER = read('src/world/explore-attack-controller.ts');
const PLAN = read('src/world/explore-attack-plan.ts');
const CONTEXT = read('src/scenes/cining-context.ts');
const CONTROLLER_CODE = code(CONTROLLER);

function sourceFilesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...sourceFilesUnder(rel));
    else if (entry.name.endsWith('.ts')) out.push(rel);
  }
  return out;
}

function callers(needle: string): string[] {
  return sourceFilesUnder('src').filter((file) => read(file).includes(needle));
}

describe('ExploreAttackController：纯函数（徽标 / 脚环 / 冲刺 / 时长 / 动效）', () => {
  it('锁定反馈常量与御膳房 A08 现状一致（尺寸/偏移/颜色/冲刺）', () => {
    expect(EXPLORE_ATTACK_RING_WIDTH).toBe(156);
    expect(EXPLORE_ATTACK_RING_HEIGHT).toBe(64);
    expect(EXPLORE_ATTACK_RING_OFFSET_Y).toBe(8);
    expect(EXPLORE_ATTACK_LOCK_OFFSET_Y).toBe(8 + 64 / 2);
    expect(EXPLORE_ATTACK_BADGE_OFFSET_X).toBe(56);
    expect(EXPLORE_ATTACK_BADGE_OFFSET_Y).toBe(280);
    expect(EXPLORE_ATTACK_BADGE_EDGE).toBe(12);
    expect(EXPLORE_ATTACK_DASH_MS).toBe(140);
    expect(EXPLORE_ATTACK_HIT_COLOR).toBe(0xff3b30);
  });

  it('刺击帧条：8 帧 × 55ms = 440ms，命中帧 3', () => {
    expect(CH01_Q_BACKSTAB.frameCount).toBe(8);
    expect(CH01_Q_BACKSTAB.frameMs).toBe(55);
    expect(CH01_Q_BACKSTAB.hitFrame).toBe(3);
    expect(EXPLORE_ATTACK_STRIP_MS).toBe(440);
  });

  it('出招时长：普通 140+440=580ms；reduced 只省冲刺（440ms）；speed 等比缩放', () => {
    expect(exploreStrikeDurationMs(false)).toBe(580);
    expect(exploreStrikeDurationMs(true)).toBe(440);
    expect(exploreStrikeDurationMs(false, 2)).toBe(290);
    expect(exploreStrikeDurationMs(true, 2)).toBe(220);
    // 非法 speed 回退 1（与旧实现「忽略非法倍率」一致）。
    expect(exploreStrikeDurationMs(false, 0)).toBe(580);
    expect(exploreStrikeDurationMs(false, Number.NaN)).toBe(580);
  });

  it('脚环与锁定角标相对目标脚底的落点', () => {
    expect(exploreAttackRingPose({ x: 100, y: 200 })).toEqual({
      ringX: 100,
      ringY: 208,
      lockX: 100,
      lockY: 240,
    });
  });

  it('徽标默认挂目标右侧（origin 0,0.5），y 为头顶上方 280', () => {
    const layout = exploreAttackBadgeLayout(
      { x: 200, y: 400 },
      100,
      { left: 0, right: 720, top: 0 },
      0,
    );
    expect(layout).toEqual({ rightSide: true, x: 256, y: 120, originX: 0 });
  });

  it('右侧放不下换左侧（origin 1,0.5），文字仍贴在名字另一侧', () => {
    const layout = exploreAttackBadgeLayout(
      { x: 650, y: 400 },
      100,
      { left: 0, right: 720, top: 0 },
      0,
    );
    expect(layout).toEqual({ rightSide: false, x: 594, y: 120, originX: 1 });
  });

  it('靠近相机左右边缘时向内收（不裁掉名字）', () => {
    const left = exploreAttackBadgeLayout(
      { x: -100, y: 400 },
      100,
      { left: 0, right: 720, top: 0 },
      0,
    );
    expect(left).toEqual({ rightSide: true, x: 12, y: 120, originX: 0 });
    const right = exploreAttackBadgeLayout(
      { x: 800, y: 400 },
      100,
      { left: 0, right: 720, top: 0 },
      0,
    );
    expect(right).toEqual({ rightSide: false, x: 708, y: 120, originX: 1 });
    // 目标在左侧贴边、但徽标宽过半个屏幕：左收拢仍不越过 left + edge。
    const wide = exploreAttackBadgeLayout(
      { x: 200, y: 400 },
      600,
      { left: 0, right: 720, top: 0 },
      0,
    );
    expect(wide).toEqual({ rightSide: false, x: 612, y: 120, originX: 1 });
  });

  it('右侧可用边界是 view.right - 12（恰好贴边仍选右，超 1px 换左）', () => {
    const view = { left: 0, right: 720, top: 0 };
    expect(exploreAttackBadgeLayout({ x: 552, y: 400 }, 100, view, 0).rightSide).toBe(true);
    expect(exploreAttackBadgeLayout({ x: 553, y: 400 }, 100, view, 0).rightSide).toBe(false);
  });

  it('徽标顶部避让：不低于 view.top + topReserve（安全区 + 页眉/提示条）', () => {
    const clamped = exploreAttackBadgeLayout(
      { x: 200, y: 200 },
      100,
      { left: 0, right: 720, top: 0 },
      246,
    );
    expect(clamped.y).toBe(246);
    const withCamera = exploreAttackBadgeLayout(
      { x: 200, y: 200 },
      100,
      { left: 0, right: 720, top: -100 },
      246,
    );
    expect(withCamera.y).toBe(146);
    // 目标够高时维持头顶 280 的偏移（不被顶部下限顶下来）。
    expect(
      exploreAttackBadgeLayout({ x: 200, y: 600 }, 100, { left: 0, right: 720, top: 0 }, 246).y,
    ).toBe(320);
  });

  it('冲刺计划：向右→facing right、不镜像、落位在目标前（meleeStrikePoint）', () => {
    const plan = planExploreStrike({ x: 100, y: 200 }, { x: 400, y: 200 }, 96, 'up');
    expect(plan.facing).toBe('right');
    expect(plan.mirrored).toBe(false);
    expect(plan.angle).toBe(0);
    expect(plan.strike).toEqual({ x: 358, y: 200 });
    expect(plan.from).toEqual({ x: 100, y: 200 });
    expect(plan.target).toEqual({ x: 400, y: 200 });
  });

  it('冲刺计划：向左时镜像；向下/斜向按 facingFromVector 取八向', () => {
    const left = planExploreStrike({ x: 400, y: 200 }, { x: 100, y: 200 }, 96, 'up');
    expect(left.facing).toBe('left');
    expect(left.mirrored).toBe(true);
    expect(left.strike).toEqual({ x: 142, y: 200 });

    const down = planExploreStrike({ x: 100, y: 100 }, { x: 100, y: 400 }, 96, 'up');
    expect(down.facing).toBe('down');
    expect(down.mirrored).toBe(false);
    expect(down.strike).toEqual({ x: 100, y: 358 });

    const diagonal = planExploreStrike({ x: 0, y: 0 }, { x: 300, y: 300 }, 96, 'up');
    expect(diagonal.facing).toBe('downRight');
    expect(diagonal.mirrored).toBe(false);
    expect(diagonal.strike).toEqual({ x: 270, y: 270 });

    const diagonalLeft = planExploreStrike({ x: 0, y: 0 }, { x: -300, y: 300 }, 96, 'up');
    expect(diagonalLeft.facing).toBe('downLeft');
    expect(diagonalLeft.mirrored).toBe(true);
  });

  it('切换动效：普通态徽标短促放大 1.14→1（180ms）；可偷袭脚底环呼吸（780ms）', () => {
    expect(exploreAttackSwitchMotion(false, 'backstab')).toEqual({
      badgeScaleFrom: 1.14,
      badgeScaleMs: 180,
      ringPulse: true,
      ringPulseMs: 780,
    });
    expect(exploreAttackSwitchMotion(false, 'attack').ringPulse).toBe(false);
    expect(exploreAttackSwitchMotion(false, 'attack').badgeScaleMs).toBe(180);
    expect(exploreAttackSwitchMotion(false, 'suspicious').ringPulse).toBe(false);
  });

  it('减弱动效：只换字/换色，不放大、不呼吸、不建任何 tween', () => {
    for (const state of ['attack', 'backstab', 'suspicious', 'chase'] as const) {
      expect(exploreAttackSwitchMotion(true, state)).toEqual({
        badgeScaleFrom: 1,
        badgeScaleMs: 0,
        ringPulse: false,
        ringPulseMs: 0,
      });
    }
  });
});

describe('260-A 源码护栏：唯一真值 + 两场景复用', () => {
  it('公共控制器在 src/world/ 正式模块里，注释写明唯一真值地位', () => {
    expect(CONTROLLER).toContain('探索层「攻击反馈 / 演出」的唯一真值');
    expect(CONTROLLER).toContain('export class ExploreAttackController');
  });

  it('御膳房场景 import 并创建公共控制器；旧私有实现与字段全部消失', () => {
    expect(KITCHEN).toContain("import { ExploreAttackController } from '../world/explore-attack-controller';");
    expect(KITCHEN).toContain('new ExploreAttackController(this, {');
    expect(KITCHEN).toContain('this.attackFx?.play({');
    expect(KITCHEN).toContain('this.attackFx?.sync(');
    expect(KITCHEN).not.toContain('attackTargetRing');
    expect(KITCHEN).not.toContain('syncAttackFeedback');
    expect(KITCHEN).not.toContain('playAttackFeedbackSwitch');
    expect(KITCHEN).not.toContain('private hideAttackFeedback');
    expect(KITCHEN).toContain('protected override hideAttackFeedback(): void {\n    this.attackFx?.hide();');
    expect(KITCHEN).not.toContain('flashStrikeHit');
    expect(KITCHEN).not.toContain('private attackBadgeText');
    expect(KITCHEN).not.toContain('private attackLock');
    expect(KITCHEN).not.toContain('ATTACK_BADGE_OFFSET');
    expect(KITCHEN).not.toContain('ATTACK_RING_HEIGHT');
    expect(KITCHEN).not.toContain('showStrikeFrame');
    expect(KITCHEN).not.toContain('setStrikeOverride');
    expect(KITCHEN).not.toContain('impactRing(');
    expect(KITCHEN).not.toContain('sparkBurst(');
  });

  it('慈宁宫敌人模块 import 并创建公共控制器；旧私有出招时间线/斩击全部消失', () => {
    expect(CINING_ENEMIES).toContain("import { ExploreAttackController, exploreStrikeDurationMs } from '../../../world/explore-attack-controller';");
    expect(CINING_ENEMIES).toContain('new ExploreAttackController(ctx.scene, {');
    expect(CINING_ENEMIES).toContain('this.attackFx.play({');
    expect(CINING_ENEMIES).toContain('this.attackFx.sync(');
    expect(CINING_ENEMIES).not.toContain('StrikeRuntime');
    expect(CINING_ENEMIES).not.toContain('private beginStrike');
    expect(CINING_ENEMIES).not.toContain('updateStrike');
    expect(CINING_ENEMIES).not.toContain('playStrikeFlash');
    expect(CINING_ENEMIES).not.toContain('private strike:');
    expect(CINING_ENEMIES).not.toContain('showStrikeFrame');
    expect(CINING_ENEMIES).not.toContain('setStrikeOverride');
    expect(CINING_ENEMIES).not.toContain('attackTargetRing');
    // 旧的慈宁宫出招命中只有白闪 + 斜斩，没有冲击环/火花/帧条；现在统一由控制器出。
    expect(CINING_ENEMIES).not.toContain('sparkBurst');
    expect(CINING_ENEMIES).not.toContain('impactRing');
  });

  it('慈宁宫场景不再自建攻击脚环（私有 attackRing 字段删除）；通过敌人模块收放锁定反馈', () => {
    expect(CINING_SCENE).not.toContain('private attackRing');
    expect(CINING_SCENE).not.toContain('this.attackRing');
    expect(CINING_SCENE).not.toContain('attackToneColor');
    expect(CINING_SCENE).not.toContain('attackToneAlpha');
    expect(CINING_SCENE).toContain('this.enemies?.hideAttackFeedback();');
    expect(CINING_ENEMIES).toContain('hideAttackFeedback(): void {');
    expect(CINING_ENEMIES).toContain('this.attackFx.hide();');
    // 场景把安全区交给上下文（控制器徽标顶部避让用），不读 window.innerWidth。
    expect(CINING_SCENE).toContain('safeAreaTop: () => this.mvvm.root.safeAreaInsets.top,');
    expect(CONTEXT).toContain('readonly safeAreaTop?: () => number;');
    expect(CONTROLLER_CODE).not.toContain('window.innerWidth');
    expect(code(PLAN)).not.toContain('window.innerWidth');
  });

  it('出招时间线/帧条播放只有控制器一处在 src/ 里调用（其它场景不得各写一套）', () => {
    expect(callers('.showStrikeFrame(')).toEqual(['src/world/explore-attack-controller.ts']);
    expect(callers('.setStrikeOverride(')).toEqual(['src/world/explore-attack-controller.ts']);
    // 目标徽标文案只由控制器拼；其它场景只喂「名字 + 状态」。
    expect(callers('attackTargetHint(').sort()).toEqual([
      'src/ui/attack-target.ts',
      'src/world/explore-attack-controller.ts',
    ]);
    expect(CONTROLLER_CODE.match(/\.showStrikeFrame\(/g)?.length).toBe(1);
    expect(CONTROLLER_CODE.match(/\.setStrikeOverride\(/g)?.length).toBe(2);
    expect(CONTROLLER_CODE.match(/attackTargetHint\(/g)?.length).toBe(1);
  });

  it('命中反馈（相机白闪/斜斩/冲击环/火花/目标红闪）只在控制器里有一份', () => {
    expect(CONTROLLER).toContain('request.targetActor?.flash(EXPLORE_ATTACK_HIT_COLOR, reduced ? 60 : 90)');
    expect(CONTROLLER).toContain('this.scene.cameras.main.flash(reduced ? 40 : 70, 255, 244, 220)');
    expect(CONTROLLER).toContain('impactRing(this.scene, at.x, at.y - 96, {');
    expect(CONTROLLER).toContain('sparkBurst(this.scene, at.x, at.y - 96, {');
    expect(CONTROLLER).toContain('slash.moveTo(at.x - 96, at.y - 156)');
    expect(CONTROLLER).toContain('slash.lineTo(at.x + 64, at.y - 42)');
    // 背刺音效只在这里起播一次（御膳房剧本节拍/慈宁宫变身另有自己的音效，不在此列）。
    expect(CONTROLLER.match(/playSfxAt\(CH01_KITCHEN_ASSET_KEYS\.audio\.backstab/g)?.length).toBe(1);
    // 御膳房普通攻击（onAttack）不再自己起播背刺音效。
    const onAttack = KITCHEN.slice(
      KITCHEN.indexOf('private onAttack(): void {'),
      KITCHEN.indexOf('private removeClearedEnemy('),
    );
    expect(onAttack).not.toContain('audio.backstab');
  });

  it('控制器异常/销毁时的收势：SHUTDOWN 监听 + finishStrike 先复位 setStrikeOverride(false) 再回调', () => {
    expect(CONTROLLER).toContain('scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onSceneShutdown);');
    expect(CONTROLLER).toContain('this.onSceneShutdown = () => this.cancel();');
    const finish = CONTROLLER.slice(
      CONTROLLER.indexOf('private finishStrike(runComplete: boolean): void {'),
      CONTROLLER.indexOf('/** 中止当前出招'),
    );
    expect(finish).toContain('session.player.setStrikeOverride(false);');
    expect(finish.indexOf('setStrikeOverride(false)')).toBeLessThan(
      finish.indexOf('if (runComplete && !this.destroyed) session.request.onComplete();'),
    );
    expect(finish).toContain('catch {');
    // destroy 先 cancel（复位串帧）再销毁对象。
    const destroy = CONTROLLER.slice(CONTROLLER.indexOf('destroy(): void {'));
    expect(destroy.indexOf('this.cancel();')).toBeLessThan(destroy.indexOf('this.badgeText?.destroy();'));
  });

  it('玩法判定/结算分支留在各自场景：控制器不出现 resolveEngagement / requestBattle / beginEncounter / 掉落', () => {
    for (const forbidden of [
      'resolveEngagement',
      'requestBattle',
      'beginEncounter',
      'spawnGroundDrop',
      'spawnLoot',
      'placeKeyDrop',
      'beginStealthDisguise',
      'beginDisguise',
      'CINING_FLOWER_ID',
    ]) {
      expect(CONTROLLER_CODE, `控制器不应包含 ${forbidden}`).not.toContain(forbidden);
    }
    // 慈宁宫四条结算分支仍逐字保留在通用底座 field-enemies.ts（薄包装不另写）。
    expect(CINING_ENEMIES).toContain('this.finishBackstabEcho(echo)');
    expect(CINING_ENEMIES).toContain('this.finishBackstabLive(live)');
    expect(CINING_ENEMIES).toContain("this.endEcho('spotted')");
    expect(CINING_ENEMIES).toContain('keyHolder: live.spec.keyCarrier,');
    expect(CINING_ENEMIES).toContain('clearedIds: [live.spec.id],');
    expect(CINING_ENEMIES).toContain("beginDisguise({ ...spec, id: CINING_FLOWER_ID, kind: 'eunuch' })");
    expect(CINING_ENEMIES).toContain('if (live.spec.keyCarrier) this.placeKeyDrop(position);');
    // 邮件 uid=284：背刺普通战利品直接入包（spawnLoot 只留给 bag.collect 失败兜底）。
    expect(CINING_ENEMIES).toContain('this.grantBackstabDrops(live.spec, position);');
    expect(CINING_ENEMIES).toContain('private spawnLoot(');
  });
});
