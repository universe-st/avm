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
 * 场景会拉起 Phaser，Node 里 import 不了，所以这里按源码断言；
 * 真实画面与按键行为在 `.evidence/docs/screenshots/ui-20261213/A08/` 的 Chromium 取证里。
 */
const SCENE_RAW = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');
const HUD_RAW = readFileSync('src/ui/ch01-kitchen-hud.ts', 'utf8');

function code(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

const SCENE = code(SCENE_RAW);
const HUD = code(HUD_RAW);

function block(start: string, end: string): string {
  const from = SCENE.indexOf(start);
  expect(from, `找不到 ${start}`).toBeGreaterThan(-1);
  const to = SCENE.indexOf(end, from + start.length);
  expect(to, `找不到 ${end}`).toBeGreaterThan(from);
  return SCENE.slice(from, to);
}

describe('A08 · 偷袭与攻击状态强化', () => {
  it('世界层不再重复动作文案：头顶只写「目标 + 状态」', () => {
    // 旧实现：`[K] 偷袭` / `[K] 攻击` 挂在目标头顶，与底部按钮重复。
    expect(SCENE).not.toContain("interactHint('偷袭'");
    expect(SCENE).not.toContain("interactHint('攻击'");
    expect(SCENE).not.toContain('[K]');
    expect(SCENE).toContain('attackTargetHint(name, state)');

    const sync = block('private syncAttackFeedback(', 'private playAttackFeedbackSwitch(');
    // 徽标只用目标名 + 状态，不接收动作名/键位。
    expect(sync).toContain('const label = attackTargetHint(name, state);');
    expect(sync).not.toContain('interactHint');
    expect(sync).not.toContain('attackVerbFor');
  });

  it('底部攻击键是动作名 + 键位的唯一出口（桌面 [K]、触屏动作名）', () => {
    // 所有写入都走 attackVerbFor() -> interactHint(..., BACKSTAB_KEY)。
    expect(SCENE).toContain('interactHint(attackVerbFor(');
    expect(SCENE).not.toContain("attackLabel.value = '攻击'");
    expect(SCENE).not.toContain("attackLabel.value = '偷袭'");
    expect(HUD).toContain('() => model.attackLabel.value');
    expect(HUD).not.toContain('interactHint(');
  });

  it('反馈与结算同源：UI 只读 resolveEngagement()，场景不写第二套背后/警觉判定', () => {
    expect(SCENE).toContain('private engagementFor(enemy: KitchenEnemy): Engagement | null {');
    const engagement = block('private engagementFor(', 'private syncAttackFeedback(');
    expect(engagement).toContain('resolveEngagement({');
    expect(engagement).toContain('alert: enemy.alertValue');
    expect(engagement).toContain('phase: enemy.phase');

    // 唯一调用点：engagementFor()；onAttack() 与 updateNear() 都消费它。
    expect(SCENE.match(/resolveEngagement\(/g)?.length).toBe(1);
    const near = block('private updateNear(): void {', 'private engagementFor(');
    expect(near).toContain('const engagement = this.attackTarget ? this.engagementFor(this.attackTarget) : null;');
    expect(near).toContain('attackStateFromReason(engagement?.reason ?? null)');

    const attack = block('private onAttack(): void {', 'private doTakedown(');
    expect(attack).toContain('const engagement = this.engagementFor(target);');
    expect(attack).not.toContain('resolveEngagement({');

    // 战斗规则本身没有动：搜索半径、背后判定仍只来自 map/core。
    expect(SCENE).toContain('distance > ATTACK_RANGE_TILES * this.room.tileSize');
    expect(SCENE).not.toContain('canBackstab(');
  });

  it('六态全部接上：没有目标灰、攻击暗红、偷袭金、先手琥珀、遭遇朱红、伪装隐藏', () => {
    expect(HUD).toContain('readonly attackState: Ref<AttackFeedbackState>;');
    expect(HUD).toContain('tint: () => attackToneColor(model.attackState.value)');
    expect(HUD).toContain('tintSource: model.attackState');
    expect(HUD).toContain('labelColor: () => attackToneColor(model.attackState.value)');
    // 攻击键改 secondary 深底，状态色才不会被金底吃掉。
    expect(HUD).toContain("variant: 'secondary'");
    // 没有目标时按钮 disabled 自动灰；可用时颜色由 attackState 驱动。
    expect(HUD).toContain('disabled: () => !readEnabled()');
    expect(HUD).toContain('(options.tint?.() ?? keyIconTint(options.variant, true))');
    expect(HUD).toContain('AVM_THEME.colors.textDisabled');
    // 伪装期：隐藏攻击键并保留同尺寸占位（不换位、不误触）。
    expect(HUD).toContain('visible: () => !model.disguised.value && !model.stealthDisguised.value');
    expect(HUD).toContain('visible: () => model.disguised.value || model.stealthDisguised.value');
  });

  it('目标定位仍有效：头顶徽标 + 脚底高亮环都跟着当前目标', () => {
    expect(SCENE).toContain('private attackTargetRing: Phaser.GameObjects.Ellipse | null = null;');
    const sync = block('private syncAttackFeedback(', 'private playAttackFeedbackSwitch(');
    expect(sync).toContain('setPosition(x, y)');
    expect(sync).toContain('anchor.x + ATTACK_BADGE_OFFSET_X');
    expect(sync).toContain('anchor.x - ATTACK_BADGE_OFFSET_X');
    expect(sync).toContain('text.setOrigin(rightSide ? 0 : 1, 0.5)');
    expect(sync).toContain('view.top + this.mvvm.root.safeAreaInsets.top + ALERT_PLATE_TOP + ALERT_PLATE_HEIGHT + 22');
    expect(sync).toContain('setPosition(anchor.x, anchor.y + 8)');
    expect(sync).toContain('setStrokeStyle(2, attackToneColor(state), attackToneAlpha(state))');
    expect(SCENE).toContain('this.syncAttackFeedback(this.pairKen.name, \'backstab\', this.pairKen.position);');
    expect(SCENE).toContain('this.attackTarget?.displayName ?? null');
  });

  it('颜色 / 动效只走主题与 reduced-motion，不新增全局防抖', () => {
    expect(HUD).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    expect(SCENE).not.toContain('0xc0453a');
    expect(SCENE).not.toContain('0xf05446');
    const pulse = block('private playAttackFeedbackSwitch(', 'private hideAttackFeedback(');
    expect(pulse).toContain('if (this.reduced) {');
    // reduced 分支在两条 tween 之前 return。
    expect(pulse.indexOf('if (this.reduced) {')).toBeLessThan(pulse.indexOf('this.tweens.add('));
    expect(SCENE).not.toContain('debounce');
    expect(HUD).not.toContain('debounce');
  });

  it('草堆「已躲藏但可偷袭老肯」也给出可偷袭状态，不再挂着「攻击」', () => {
    const near = block('private updateNear(): void {', 'private engagementFor(');
    const start = near.indexOf('if (this.hidden) {');
    expect(start).toBeGreaterThan(-1);
    const hidden = near.slice(start, near.indexOf('this.syncHideMarker();', start));
    expect(hidden).toContain('const ken = this.haystackReady ? this.pairKen : null;');
    expect(hidden).toContain("const state: AttackFeedbackState = ken ? 'backstab' : 'none';");
    expect(hidden).toContain('interactHint(attackVerbFor(state), BACKSTAB_KEY)');
    expect(hidden).toContain('this.syncAttackFeedback(ken?.name ?? null, state, ken?.position ?? null);');
  });
});
