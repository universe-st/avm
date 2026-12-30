import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * A08 · 偷袭与攻击状态强化（2026-12-14）源码护栏。
 *
 * 原文（《游戏界面与操作优化分析》530–556）要求：
 * - 保留攻击目标定位；
 * - 优化「可偷袭 / 普通攻击 / 目标选择」状态反馈；
 * - 去掉头顶与底部重复的动作文案；
 * - 六态可分：没有目标 / 可以攻击 / 可以偷袭 / 起疑（先手）/ 追击（遭遇）/ 伪装；
 * - 不改任何战斗判定规则。
 *
 * 2026-12-20 邮件 260-A：锁定反馈（脚底环 / 锁定角标 / 头顶徽标 / 切换动效）已抽进
 * `src/world/explore-attack-controller.ts`，御膳房场景只保留目标选择与结算分支。
 * 这里仍守 A08 的语义（徽标只写 `◆ 目标名 · 状态`、颜色取主题、判定同源、reduced 静态），
 * 只是真值文件从场景换成了公共控制器。
 *
 * 场景会拉起 Phaser，Node 里 import 不了，所以这里按源码断言；
 * 真实画面与按键行为在 `.evidence/email/260-a/` 的 Chromium 取证里。
 */
const SCENE_RAW = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
const HUD_RAW = readFileSync('src/ui/ch01-kitchen-hud.ts', 'utf8');
const CONTROLLER_RAW = readFileSync('src/world/explore-attack-controller.ts', 'utf8');
const PLAN_RAW = readFileSync('src/world/explore-attack-plan.ts', 'utf8');

function code(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

const SCENE = code(SCENE_RAW);
const HUD = code(HUD_RAW);
const CONTROLLER = code(CONTROLLER_RAW);
const PLAN = code(PLAN_RAW);

function blockIn(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  expect(from, `找不到 ${start}`).toBeGreaterThan(-1);
  const to = source.indexOf(end, from + start.length);
  expect(to, `找不到 ${end}`).toBeGreaterThan(from);
  return source.slice(from, to);
}

describe('A08 · 偷袭与攻击状态强化（260-A 后：真值在公共控制器）', () => {
  it('世界层不再重复动作文案：头顶只写「目标 + 状态」', () => {
    // 旧实现：`[K] 偷袭` / `[K] 攻击` 挂在目标头顶，与底部按钮重复。
    expect(SCENE).not.toContain("interactHint('偷袭'");
    expect(SCENE).not.toContain("interactHint('攻击'");
    expect(SCENE).not.toContain('[K]');
    // 场景不再自己拼徽标文案（公共控制器统一走 attackTargetHint）。
    expect(SCENE).not.toContain('attackTargetHint');
    expect(CONTROLLER).toContain('const label = attackTargetHint(name, state);');

    const sync = blockIn(CONTROLLER, '  sync(name: string | null', '  hide(): void {');
    // 徽标只用目标名 + 状态，不接收动作名/键位。
    expect(sync).not.toContain('interactHint');
    expect(sync).not.toContain('attackVerbFor');
  });

  it('底部攻击键是动作名 + 键位的唯一出口（桌面 [K]、触屏动作名）', () => {
    // 所有写入都走 attackVerbFor() -> interactHint(..., BACKSTAB_KEY)。
    expect(SCENE).toContain('interactHint(attackVerbFor(');
    expect(SCENE).not.toContain("attackLabel.value = '攻击'");
    expect(SCENE).not.toContain("attackLabel.value = '偷袭'");
    // 邮件 265：HUD 的普通攻击文案来自公共 attackSlotPresentation，恢复文案也由它给出。
    expect(HUD).toContain('attackLabel: model.attackLabel.value');
    expect(HUD).toContain('attackSlotPresentation({');
    expect(HUD).not.toContain('interactHint(');
  });

  it('反馈与结算同源：UI 只读 resolveEngagement()，场景不写第二套背后/警觉判定', () => {
    expect(SCENE).toContain('private engagementFor(enemy: KitchenEnemy): Engagement | null {');
    const engagement = blockIn(SCENE, 'private engagementFor(', 'protected override toggleSneak(');
    expect(engagement).toContain('resolveEngagement({');
    expect(engagement).toContain('alert: enemy.alertValue');
    expect(engagement).toContain('phase: enemy.phase');

    // 唯一调用点：engagementFor()；onAttack() 与 updateNear() 都消费它。
    expect(SCENE.match(/resolveEngagement\(/g)?.length).toBe(1);
    const near = blockIn(SCENE, 'protected override updateNear(): void {', 'private syncHideMarker(');
    expect(near).toContain('const engagement = this.attackTarget ? this.engagementFor(this.attackTarget) : null;');
    expect(near).toContain('attackStateFromReason(engagement?.reason ?? null)');

    const attack = blockIn(SCENE, 'private onAttack(): void {', 'private removeClearedEnemy(');
    expect(attack).toContain('const engagement = this.engagementFor(target);');
    expect(attack).not.toContain('resolveEngagement({');

    // 战斗规则本身没有动：搜索半径、背后判定仍只来自 map/core。
    expect(SCENE).toContain('distance > ATTACK_RANGE_TILES * this.room.tileSize');
    expect(SCENE).not.toContain('canBackstab(');

    // 状态词与颜色只来自 attack-target.ts（它消费 resolveEngagement 的 reason），
    // 控制器不自己写状态映射/色值。
    expect(CONTROLLER).toContain('attackTargetHint');
    expect(CONTROLLER).toContain('attackToneColor(state)');
    expect(CONTROLLER).toContain('attackToneAlpha(state)');
    expect(CONTROLLER).not.toContain('resolveEngagement');
    expect(CONTROLLER).not.toContain('canBackstab');
  });

  it('六态全部接上：没有目标灰、攻击暗红、偷袭金、先手琥珀、遭遇朱红、伪装恢复/隐藏', () => {
    expect(HUD).toContain('readonly attackState: Ref<AttackFeedbackState>;');
    expect(HUD).toContain('presentation: attackSlot');
    expect(HUD).toContain('attackSlotPresentation(');
    expect(HUD).toContain('tintSource: model.attackState');
    // 攻击键改 secondary 深底，状态色才不会被金底吃掉。
    expect(HUD).toContain("variant: 'secondary'");
    // 没有目标时按钮 disabled 自动灰；可用时颜色由 attackState 驱动。
    expect(HUD).toContain('disabled: () => !readEnabled()');
    expect(HUD).toContain('(options.tint?.() ?? keyIconTint(readVariant(), true))');
    // 2026-12-24：禁用色改用 ACTION_KEY_DISABLED_COLOR（textMuted，5.7:1）——仍是显式禁用档，
    // 不再落到 2.36:1 的 textDisabled；可用态的状态色仍只来自 attack-slot / attack-tone。
    expect(HUD).toContain('ACTION_KEY_DISABLED_COLOR');
    // 颜色映射唯一来源是公共 attack-slot.ts（消费 attack-tone）。
    const slot = code(readFileSync('src/ui/attack-slot.ts', 'utf8'));
    expect(slot).toContain('attackToneColor(input.attackState)');
    // 邮件 265：背刺 10 秒变身同一槽位变成「恢复」；第四幕剧本善变仍隐藏并留同尺寸占位。
    expect(HUD).toContain('backstabDisguise: model.stealthDisguised.value');
    expect(HUD).toContain('scriptDisguise: model.disguised.value');
    expect(HUD).toContain("visible: () => attackSlot().mode === 'hidden'");
  });

  it('目标定位仍有效：头顶徽标 + 脚底高亮环 + 锁定角标都由公共控制器跟着目标走', () => {
    // 御膳房场景不再持有私有脚环/徽标/角标。
    expect(SCENE).not.toContain('private attackTargetRing');
    expect(SCENE).not.toContain('private attackBadgeText');
    expect(SCENE).not.toContain('private attackLock');
    expect(SCENE).toContain('new ExploreAttackController(this, {');
    expect(SCENE).toContain("this.attackFx?.sync(this.pairKen.name, 'backstab', this.pairKen.position);");
    expect(SCENE).toContain('this.attackTarget?.displayName ?? null');

    // 尺寸/偏移/呼吸与御膳房 A08 现状一致，全部收在控制器常量里。
    expect(PLAN).toContain('export const EXPLORE_ATTACK_RING_WIDTH = 156;');
    expect(PLAN).toContain('export const EXPLORE_ATTACK_RING_HEIGHT = 64;');
    expect(PLAN).toContain('export const EXPLORE_ATTACK_BADGE_OFFSET_X = 56;');
    expect(PLAN).toContain('export const EXPLORE_ATTACK_BADGE_OFFSET_Y = 280;');
    expect(PLAN).toContain('export const EXPLORE_ATTACK_BADGE_EDGE = 12;');
    // 顶部避让仍是「安全区 + 警觉条胶囊」（184+40+22，与慈宁宫共用同一常量，邮件 uid=286）。
    expect(SCENE).toContain('topReserve: () => this.mvvm.root.safeAreaInsets.top + EXPLORE_ALERT_ATTACK_TOP_RESERVE,');

    const sync = blockIn(CONTROLLER, '  sync(name: string | null', '  hide(): void {');
    expect(sync).toContain('exploreAttackBadgeLayout(');
    expect(sync).toContain('this.scene.cameras.main.worldView');
    expect(sync).toContain('exploreAttackRingPose(anchor)');
    expect(sync).toContain('ring.setStrokeStyle(2, attackToneColor(state), attackToneAlpha(state));');
    // 不读 window.innerWidth 做布局。
    expect(CONTROLLER).not.toContain('window.innerWidth');

    const layout = blockIn(PLAN, 'export function exploreAttackBadgeLayout(', 'export function exploreAttackRingPose(');
    expect(layout).toContain('anchor.x + EXPLORE_ATTACK_BADGE_OFFSET_X');
    expect(layout).toContain('anchor.x - EXPLORE_ATTACK_BADGE_OFFSET_X');
    expect(layout).toContain('Math.max(anchor.y - EXPLORE_ATTACK_BADGE_OFFSET_Y, view.top + topReserve)');
  });

  it('颜色 / 动效只走主题与 reduced-motion，不新增全局防抖', () => {
    expect(HUD).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    expect(SCENE).not.toContain('0xc0453a');
    expect(SCENE).not.toContain('0xf05446');
    expect(CONTROLLER).not.toContain('0xc0453a');
    expect(CONTROLLER).not.toContain('0xf05446');
    const pulse = blockIn(CONTROLLER, '  private playSwitch(state: AttackFeedbackState): void {', '  play(request: ExploreAttackRequest): void {');
    // reduced 的判断在唯一的纯函数参数表里；动效 tween 只在非 reduced 分支创建。
    expect(pulse).toContain('exploreAttackSwitchMotion(this.options.reduced(), state)');
    expect(pulse.indexOf('if (motion.badgeScaleMs <= 0) return;')).toBeLessThan(pulse.indexOf('this.scene.tweens.add('));
    expect(SCENE).not.toContain('debounce');
    expect(HUD).not.toContain('debounce');
  });

  it('草堆「已躲藏但可偷袭老肯」也给出可偷袭状态，不再挂着「攻击」', () => {
    const near = blockIn(SCENE, 'protected override updateNear(): void {', 'private syncHideMarker(');
    const start = near.indexOf('if (this.hidden) {');
    expect(start).toBeGreaterThan(-1);
    const hidden = near.slice(start, near.indexOf('this.syncHideMarker();', start));
    expect(hidden).toContain('const ken = this.haystackReady ? this.pairKen : null;');
    expect(hidden).toContain("const state: AttackFeedbackState = ken ? 'backstab' : 'none';");
    expect(hidden).toContain('interactHint(attackVerbFor(state), BACKSTAB_KEY)');
    expect(hidden).toContain('this.attackFx?.sync(ken?.name ?? null, state, ken?.position ?? null);');
  });
});
