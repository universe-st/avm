import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BATTLE_ASSET_KEYS } from '../src/assets/keys';
import { collectAssets } from '../src/assets/bundles';
import { planBattleLayout } from '../src/battle/layout';
import { SLOT_ORDER } from '../src/battle/core/slots';
import {
  DODGE_FX_TIMING,
  DODGE_LABEL_STYLE,
  DODGE_LABEL_TEXT,
  DODGE_TRIGGER_FRACTION,
  dodgePairsWithAttack,
  dodgeLabelBox,
  dodgeTriggerMs,
  normalizeDodgeDirection,
  planDodgeLabel,
} from '../src/ui/battle-dodge-plan';

/**
 * 邮件 uid=274「战斗闪避完整反馈」护栏：
 * 1. 纯参数：大字位置夹在 720 设计框内且不压头顶名字/血条；时间表保持 140ms 步长；
 * 2. 源码接线：animateDodge 使用专属闪避 SFX key、大字与特效调用；
 *    reduced 分支仍先播大字+音效、不调用强动效层；
 * 3. 资源：battle.common 登记 `audio.sfx.battle_dodge`、文件存在且非空、catalog 同字节；
 * 4. 文档 / 合成脚本登记。
 */

const ROOT = process.cwd();
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const code = (text: string): string => text
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const SCENE = code(read('src/scenes/battle-ch01-scene.ts'));
const FX = code(read('src/ui/battle-dodge-fx.ts'));
const ACTOR = code(read('src/actors/battle-actor.ts'));
const CORE = code(read('src/battle/core/battle.ts'));
const SCRIPT = read('tools/make-dodge-sfx.py');
const RESOURCE_SPEC = read('docs/RESOURCE-SPEC.md');
const CREDITS = read('docs/ASSET-CREDITS.md');
const DESIGN = read('docs/DESIGN-BATTLE.md');
const AGENTS = read('AGENTS.md');

function methodBody(source: string, signature: string): string {
  const start = source.indexOf(signature);
  expect(start, `找不到方法：${signature}`).toBeGreaterThanOrEqual(0);
  const rest = source.slice(start + signature.length);
  const end = rest.search(/\n  (?:private|protected|public|override)\b|\n  \/\/ -{10,}/);
  return end < 0 ? rest : rest.slice(0, end);
}

describe('闪避大字 · 纯参数与布局', () => {
  it('触发比例唯一真值：0.65 与 dodgeTriggerMs 纯函数（含边界）', () => {
    expect(DODGE_TRIGGER_FRACTION).toBe(0.65);
    expect(dodgeTriggerMs(1000)).toBe(650);
    expect(dodgeTriggerMs(200)).toBe(130);
    expect(dodgeTriggerMs(550)).toBe(358); // 357.5 四舍五入
    expect(dodgeTriggerMs(80)).toBe(52);
    expect(dodgeTriggerMs(180)).toBe(117);
    expect(dodgeTriggerMs(580)).toBe(377);
    expect(dodgeTriggerMs(780)).toBe(507);
    expect(dodgeTriggerMs(0)).toBe(0);
    expect(dodgeTriggerMs(-100)).toBe(0);
    expect(dodgeTriggerMs(Number.NaN)).toBe(0);
  });

  it('dodge→attack/enemy-skill 配对纯函数：玩家打敌人与敌人打玩家都认，字段对不上不配', () => {
    const dodgeEnemy = {
      kind: 'dodge' as const, actorId: 'cook-phantom-a', attackerId: 'zhou-quan',
      skillId: 'player.jielitusi', from: 'center' as const, to: 'lowerRight' as const, aoe: false, text: '',
    };
    const attack = {
      kind: 'attack' as const, actorId: 'zhou-quan', targetId: 'cook-phantom-a', targetSlot: 'center' as const,
      skillId: 'player.jielitusi', skillName: '', amount: 0, zone: 'front' as const, backstab: false,
      targetHp: 1, from: 'left' as const, dodged: true, text: '',
    };
    expect(dodgePairsWithAttack(dodgeEnemy, attack)).toBe(true);
    expect(dodgePairsWithAttack(dodgeEnemy, { ...attack, dodged: false })).toBe(false);
    expect(dodgePairsWithAttack(dodgeEnemy, { ...attack, actorId: 'cook-phantom-b' })).toBe(false);
    expect(dodgePairsWithAttack(dodgeEnemy, { ...attack, skillId: 'player.basic' })).toBe(false);

    const dodgePlayer = {
      kind: 'dodge' as const, actorId: 'zhou-quan', attackerId: 'cook-phantom-a',
      skillId: 'cook.oil', from: 'left' as const, to: 'lowerFarLeft' as const, aoe: false, text: '',
    };
    const enemySkill = {
      kind: 'enemy-skill' as const, actorId: 'cook-phantom-a', targetId: 'zhou-quan', targetSlot: 'left' as const,
      skillId: 'cook.oil', skillName: '', from: 'center' as const, aim: 'left' as const, facing: 'left' as const,
      hitSlots: ['left'] as const, hit: false, amount: 0, targetHp: 1, aoe: false, dodged: true, text: '',
    };
    expect(dodgePairsWithAttack(dodgePlayer, enemySkill)).toBe(true);
    expect(dodgePairsWithAttack(dodgePlayer, { ...enemySkill, dodged: false })).toBe(false);
    expect(dodgePairsWithAttack(dodgePlayer, { ...enemySkill, targetId: 'zhou-quan-2' })).toBe(false);
    expect(dodgePairsWithAttack(dodgePlayer, { ...enemySkill, skillId: 'cook.sweep' })).toBe(false);
  });

  it('「闪避」大字为原宽高的一半（46/52 号、包围盒 114×62），仍是醒目粗描边艺术字', () => {
    expect(DODGE_LABEL_TEXT).toBe('闪避');
    // 2026-12-21 用户反馈「闪避两个字也不用那么大，小一些，原本一半的宽高就好」：
    // 旧版 92/104、包围盒 228×124 → 减半后 46/52、包围盒 114×62。
    expect(DODGE_LABEL_STYLE.mainSize).toBe(46);
    expect(DODGE_LABEL_STYLE.rimSize).toBe(52);
    expect(DODGE_LABEL_STYLE.mainStroke).toBe(2);
    expect(DODGE_LABEL_STYLE.rimStroke).toBe(10);
    expect(DODGE_LABEL_STYLE.rimSize).toBeGreaterThan(DODGE_LABEL_STYLE.mainSize);
    const box = dodgeLabelBox();
    expect(box).toEqual({ width: 114, height: 62 });
    // 原有节奏保持 140ms 步长；位移必须在步长内落地。
    expect(DODGE_FX_TIMING.stepMs).toBe(140);
    expect(DODGE_FX_TIMING.moveMs).toBeLessThan(DODGE_FX_TIMING.stepMs);
    expect(DODGE_FX_TIMING.enterMs + DODGE_FX_TIMING.settleMs + DODGE_FX_TIMING.holdMs + DODGE_FX_TIMING.exitMs)
      .toBeGreaterThan(500);
    expect(DODGE_FX_TIMING.reducedHoldMs).toBeGreaterThanOrEqual(300);
  });

  it('方向归一化：同点回退为向上，不产生 NaN', () => {
    const same = normalizeDodgeDirection({ x: 100, y: 100 }, { x: 100, y: 100 });
    expect(same).toEqual({ x: 0, y: -1 });
    const right = normalizeDodgeDirection({ x: 100, y: 100 }, { x: 200, y: 100 });
    expect(right.x).toBeCloseTo(1, 9);
    expect(right.y).toBeCloseTo(0, 9);
  });

  it('所有 11 点位 / 多视口高度下，大字不出 720 设计宽，也不压头顶名字血条', () => {
    const layouts = [
      planBattleLayout(720, 1558),
      planBattleLayout(720, 1558, { headerBottom: 200 }),
      planBattleLayout(720, 1558, { headerBottom: 320 }),
      planBattleLayout(720, 1100),
      planBattleLayout(720, 1700),
    ];
    for (const layout of layouts) {
      for (const slot of SLOT_ORDER) {
        const point = layout.slots[slot];
        // 最高怪约 200 design px；玩家约 170。取更高的 200 作最坏情况。
        const headY = point.y - 200;
        const plan = planDodgeLabel({
          x: point.x,
          headY,
          designWidth: layout.width,
          fieldTop: layout.fieldTop,
          fieldBottom: layout.fieldBottom,
        });
        expect(plan.left, `${slot} left`).toBeGreaterThanOrEqual(0);
        expect(plan.right, `${slot} right`).toBeLessThanOrEqual(layout.width);
        // 弹入峰值（含过冲保险倍率）也不能越出 720 设计宽。
        const peakHalfW = (plan.width / 2) * DODGE_LABEL_STYLE.peakScale;
        expect(plan.x - peakHalfW, `${slot} peak left`).toBeGreaterThanOrEqual(0);
        expect(plan.x + peakHalfW, `${slot} peak right`).toBeLessThanOrEqual(layout.width);
        expect(plan.left, `${slot} inner left`).toBeGreaterThanOrEqual(DODGE_LABEL_STYLE.edgeMargin - 1);
        expect(plan.right, `${slot} inner right`).toBeLessThanOrEqual(layout.width - DODGE_LABEL_STYLE.edgeMargin + 1);
        expect(plan.top, `${slot} top`).toBeGreaterThanOrEqual(layout.fieldTop);
        expect(plan.bottom, `${slot} bottom`).toBeLessThanOrEqual(layout.fieldBottom);
        const halfW = plan.width / 2;
        if (plan.mode === 'above') {
          // 名字/血条占头顶上方 8–58px；大字下沿至少留 64px。
          expect(plan.bottom, `${slot} clearance`).toBeLessThanOrEqual(headY - DODGE_LABEL_STYLE.minClearance + 1);
        } else {
          // 侧旁布局：与头顶血条（半宽 65）横向让开。
          expect(Math.abs(plan.x - point.x), `${slot} side gap`).toBeGreaterThanOrEqual(65 + halfW - 1);
        }
      }
    }
  });

  it('超宽/越界 x 会被夹回设计框内', () => {
    const left = planDodgeLabel({ x: -500, headY: 700, fieldTop: 190, fieldBottom: 1198 });
    const right = planDodgeLabel({ x: 2000, headY: 700, fieldTop: 190, fieldBottom: 1198 });
    expect(left.left).toBeGreaterThanOrEqual(18);
    expect(right.right).toBeLessThanOrEqual(702);
    // 390×844 典型布局：头顶上方模式。
    const normal = planDodgeLabel({ x: 102, headY: 585, fieldTop: 192, fieldBottom: 1198 });
    expect(normal.mode).toBe('above');
    expect(normal.bottom).toBeLessThanOrEqual(585 - 64);
  });
});

describe('闪避演出 · 场景接线护栏', () => {
  const trigger = methodBody(SCENE, 'private triggerDodge(');
  const fallback = methodBody(SCENE, 'private animateDodge(');
  const attack = methodBody(SCENE, 'private animateAttack(');
  const enemySkill = methodBody(SCENE, 'private animateEnemySkill(');
  const playSteps = methodBody(SCENE, 'private playSteps(');
  const stepForEvent = methodBody(SCENE, 'private stepForEvent(');
  const onceTrigger = methodBody(SCENE, 'private onceDodgeTrigger(');
  const strike = methodBody(ACTOR, 'playStrike(');

  it('triggerDodge 使用专属闪避音效 key，不再复用 blink 变调或 32px 侧边提示', () => {
    expect(trigger).toContain('BATTLE_ASSET_KEYS.sfx.dodge');
    expect(trigger).not.toContain('BATTLE_ASSET_KEYS.sfx.blink');
    expect(trigger).not.toContain("showImpactBadge('闪避'");
    expect(SCENE).toContain('playDodgeBurst, playDodgeLabel');
  });

  it('triggerDodge：大字与音效先于 reduced 分支（reduced 仍保留字样+音效），强动效只在非 reduced', () => {
    const sfx = trigger.indexOf('BATTLE_ASSET_KEYS.sfx.dodge');
    const label = trigger.indexOf('playDodgeLabel(this');
    const reduced = trigger.indexOf('if (this.reduced)');
    const burst = trigger.indexOf('playDodgeBurst(this');
    expect(sfx).toBeGreaterThanOrEqual(0);
    expect(label).toBeGreaterThanOrEqual(0);
    expect(reduced).toBeGreaterThan(sfx);
    expect(reduced).toBeGreaterThan(label);
    expect(burst).toBeGreaterThan(reduced);
    expect(trigger).toMatch(/playDodgeLabel\(this, \{[\s\S]*?reduced: this\.reduced/);
    expect(trigger).toMatch(/playDodgeBurst\(this, \{[\s\S]*?reduced: this\.reduced/);
    // reduced 分支里仍把角色落到目标点（不再由它推进事件队列，next 归攻击步骤）。
    const reducedBranch = trigger.slice(reduced, trigger.indexOf('playDodgeBurst(this,'));
    expect(reducedBranch).toContain('actor.setPosition(to.x, to.y)');
    expect(reducedBranch).not.toContain('next()');
  });

  it('triggerDodge 使用轻镜头反馈；未配对 animateDodge 兜底立即播放 + 140ms 步进且不吞事件', () => {
    expect(trigger).toContain('screenRumble(this');
    expect(trigger).toContain('DODGE_FX_TIMING.rumbleMs');
    expect(trigger).toContain('reduced: this.reduced');
    expect(trigger).toContain('actor.flash(PAPER');
    expect(fallback).toContain('this.triggerDodge(event)');
    expect(fallback).toContain('DODGE_FX_TIMING.stepMs / this.actionSpeed');
    expect(fallback).toContain('this.lifecycle.isLive(runId)');
    expect(fallback).toContain('next()');
  });

  it('playSteps 配对相邻 dodge → attack/enemy-skill（不改 core 事件顺序），跳过独立 dodge 步骤', () => {
    expect(playSteps).toContain('dodgePairsWithAttack(event, follower)');
    expect(playSteps).toContain('dodgePairsWithAttack(previous, event)');
    expect(playSteps).toContain('pairedDodge');
    expect(playSteps).toContain('this.stepForEvent(event, pairedDodge)');
    expect(stepForEvent).toContain('this.animateAttack(event, next, pairedDodge ?? undefined)');
    expect(stepForEvent).toContain('this.animateEnemySkill(event, next, pairedDodge ?? undefined)');
    // core 仍是 dodge 在前、attack/enemy-skill(dodged:true) 在后（两处闪避分支）。
    const dodgeIdx = [...CORE.matchAll(/kind: 'dodge'/g)].map((m) => m.index ?? 0);
    const dodgedIdx = [...CORE.matchAll(/dodged: true/g)].map((m) => m.index ?? 0);
    expect(dodgeIdx).toHaveLength(2);
    expect(dodgedIdx.length).toBeGreaterThanOrEqual(2);
    expect(dodgeIdx[0]).toBeLessThan(dodgedIdx[0]!);
    expect(dodgeIdx[1]).toBeLessThan(dodgedIdx[1]!);
  });

  it('玩家攻击路径：playTrack 挂 atFraction=0.65，配对 dodge 只触发一次，缺 actor 也有 65% 兜底', () => {
    expect(attack).toContain('pairedDodge?: DodgeEvent');
    expect(attack).toContain('this.onceDodgeTrigger(pairedDodge)');
    expect(attack).toContain('atFraction: { fraction: DODGE_TRIGGER_FRACTION, fire: fireDodge }');
    expect(attack).toContain('actor.playTrack(');
    expect(attack).toContain('dodgeTriggerMs(total)');
    expect(onceTrigger).toContain('let fired = false');
    expect(onceTrigger).toContain('if (fired || !this.lifecycle.isLive(runId)) return');
    expect(onceTrigger).toContain('fired = true');
    expect(onceTrigger).toContain('this.triggerDodge(dodge)');
  });

  it('敌人技能路径：playStrike 挂 atFraction=0.65；震地/缺帧兜底按动作总时长 65% 触发', () => {
    expect(enemySkill).toContain('pairedDodge?: DodgeEvent');
    expect(enemySkill).toContain('this.onceDodgeTrigger(pairedDodge)');
    expect(enemySkill).toContain('atFraction: { fraction: DODGE_TRIGGER_FRACTION, fire: fireDodge }');
    expect(enemySkill).toContain('actor.playStrike(');
    // 震地兜底总时长 780 / reduced 180；缺帧兜底总时长 580 / reduced 180。
    expect(enemySkill).toContain('(this.reduced ? 180 : 780) / this.actionSpeed');
    expect(enemySkill).toContain('(this.reduced ? 180 : 580) / this.actionSpeed');
    expect(enemySkill).toContain('this.scheduleDodgeFallback(fireDodge, total)');
    // 两处兜底各出现一次 scheduleDodgeFallback（震地 + 缺帧），都不漏闪。
    expect((enemySkill.match(/this\.scheduleDodgeFallback\(fireDodge, total\)/g) ?? []).length).toBe(2);
    const schedule = methodBody(SCENE, 'private scheduleDodgeFallback(');
    expect(schedule).toContain('dodgeTriggerMs(totalMs)');
    expect(schedule).toContain('this.lifecycle.isLive(runId)');
  });

  it('BattleActor.playStrike：正常帧进度按 attackElapsed/total 首次达 65% 触发一次；reduced/缺帧兜底按总时长 65%', () => {
    expect(ACTOR).toContain('atFraction?: BattleStrikeAtFraction');
    expect(ACTOR).toContain('fraction: number');
    expect(strike).toContain('if (fractionFired || this.destroyed) return;');
    expect(strike).toContain('fractionFired = true;');
    // 正常帧动画路径：total = frameCount * frameMs，attackElapsed >= fractionThreshold。
    expect(strike).toContain('const total = strip.frameCount * strip.frameMs;');
    expect(strike).toContain('const fractionThreshold = total * Math.max(0, Math.min(1, rawFraction));');
    expect(strike).toContain('!fractionFired && this.attackElapsed >= fractionThreshold');
    // reduced / 缺帧兜底路径：total = (80|160)/speed，按 same fraction delayedCall 一次，destroyed 不触发。
    expect(strike).toContain('const total = (options.reduced ? 80 : 160) / speed;');
    expect(strike).toContain('const fireAt = Math.round(total * fraction);');
    expect(strike).toContain('this.attackTimer = this.scene.time.delayedCall(fireAt');
    expect(strike).toContain('if (this.destroyed) return;');
    // 卡肉不改 elapsed 累加规则（attackFrozenUntil 分支仍在累加前 return）。
    expect(strike).toMatch(/if \(this\.attackFrozenUntil > 0\) \{[\s\S]*?if \(now < this\.attackFrozenUntil\) return;[\s\S]*?this\.attackElapsed \+= delta \* speed;/);
    // 原 onHit/onDone 语义保持。
    expect(strike).toContain('onHit();');
    expect(strike).toContain('onDone();');
  });

  it('特效模块：大字弹入/回弹/飞出 + 拖影/速度线/弧光/冲击环/星芒/微粒；reduced 静态退化', () => {
    for (const token of [
      'dodge-label',
      'dodge-label-rim',
      'dodge-label-main',
      'dodge-label-echo-',
      'dodge-ghost-',
      'dodge-streaks',
      'dodge-arc',
      'dodge-starburst',
    ]) {
      expect(FX).toContain(token);
    }
    for (const call of ['afterimage(scene', 'speedLines(scene', 'arcPoints(', 'impactRing(scene', 'sparkBurst(scene']) {
      expect(FX).toContain(call);
    }
    expect(FX).toContain('Back.easeOut');
    expect(FX).toContain('scaleX: 1.16');
    expect(FX).toContain('export function playDodgeBurst(');
    expect(FX).toMatch(/export function playDodgeBurst\([\s\S]*?if \(options\.reduced\) return;/);
    // reduced 大字分支：静态 1 倍、只做 alpha 淡出，没有放大/飞出补间。
    const reducedBranch = FX.slice(FX.indexOf('if (options.reduced) {'), FX.indexOf('const tilt ='));
    expect(reducedBranch).toContain('container.setScale(1).setAlpha(1)');
    expect(reducedBranch).not.toContain('1.16');
    expect(reducedBranch).not.toContain('Back.easeOut');
    // 颜色只取主题令牌，不写魔法十六进制。
    expect(FX).not.toMatch(/\b0x[0-9a-fA-F]{6}\b/);
    expect(FX).not.toMatch(/#[0-9a-fA-F]{6}\b/);
  });
});

describe('闪避音效 · 资源与登记', () => {
  it('keys.ts / bundles.ts 登记专属 key，且落在 battle.common 公共战斗包', () => {
    expect(BATTLE_ASSET_KEYS.sfx.dodge).toBe('audio.sfx.battle_dodge');
    // 原有 blink 保留给移动/闪现。
    expect(BATTLE_ASSET_KEYS.sfx.blink).toBe('audio.sfx.battle_blink');
    const assets = collectAssets(['battle.common']);
    const asset = assets.find((entry) => entry.key === BATTLE_ASSET_KEYS.sfx.dodge);
    expect(asset, 'battle.common 缺 audio.sfx.battle_dodge').toBeDefined();
    expect(asset!.url).toBe('assets/audio/sfx/battle_dodge.mp3');
    // 两场战斗（battle.ch01 / battle.kitchen）均传递依赖 battle.common。
    const first = collectAssets(['battle.ch01']).map((entry) => entry.key);
    const kitchen = collectAssets(['battle.kitchen']).map((entry) => entry.key);
    expect(first).toContain(BATTLE_ASSET_KEYS.sfx.dodge);
    expect(kitchen).toContain(BATTLE_ASSET_KEYS.sfx.dodge);
  });

  it('音效文件存在、非空、catalog 字节一致，合成脚本可复现且非 AI', () => {
    const file = join(ROOT, 'public', 'assets', 'audio', 'sfx', 'battle_dodge.mp3');
    expect(existsSync(file)).toBe(true);
    const bytes = statSync(file).size;
    expect(bytes).toBeGreaterThan(3000);
    expect(bytes).toBeLessThan(40000);
    const catalog = JSON.parse(read('src/assets/catalog.gen.json')) as Record<string, { bytes: number }>;
    expect(catalog['assets/audio/sfx/battle_dodge.mp3']?.bytes).toBe(bytes);
    const header = readFileSync(file).subarray(0, 3);
    expect(header.toString('ascii') === 'ID3' || header[0] === 0xff).toBe(true);
    expect(SCRIPT).toContain('battle_dodge.mp3');
    expect(SCRIPT).toContain('np.random.default_rng(SEED)');
    expect(SCRIPT).toContain('bandpass');
    expect(SCRIPT).toContain('TARGET_PEAK_DB');
    expect(SCRIPT).toContain('libmp3lame');
  });

  it('文档登记：RESOURCE-SPEC / ASSET-CREDITS / DESIGN-BATTLE / AGENTS 本轮规则', () => {
    expect(RESOURCE_SPEC).toContain('audio.sfx.battle_dodge');
    expect(RESOURCE_SPEC).toContain('battle_dodge.mp3');
    expect(CREDITS).toContain('audio.sfx.battle_dodge');
    expect(CREDITS).toContain('make-dodge-sfx.py');
    expect(DESIGN).toContain('audio.sfx.battle_dodge');
    expect(DESIGN).toContain('DODGE_TRIGGER_FRACTION = 0.65');
    expect(DESIGN).toContain('attackElapsed');
    expect(AGENTS).toContain('闪避');
    expect(AGENTS).toContain('audio.sfx.battle_dodge');
    expect(AGENTS).toContain('DODGE_TRIGGER_FRACTION=0.65');
  });
});
