import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { UI_ICON_KEYS } from '../src/assets/keys';

/**
 * `attack-slot` 读主题令牌，`theme.ts` 会 import `@phaser-mvvm/phaser`
 * （Node 里拉起 Phaser 会炸）；与 `test/attack-target.test.ts` 同一套挡法。
 */
vi.mock('@phaser-mvvm/phaser', () => ({
  DARK_THEME: {
    name: 'dark',
    colors: {
      background: 0x000000,
      surface: 0x000000,
      surfaceAlt: 0x000000,
      surfaceHover: 0x000000,
      overlay: 0x000000,
      primary: 0x000000,
      primaryHover: 0x000000,
      primaryPressed: 0x000000,
      onPrimary: 0x000000,
      text: 0x000000,
      textMuted: 0x000000,
      textDisabled: 0x000000,
      border: 0x000000,
      borderStrong: 0x000000,
      focusRing: 0x000000,
      danger: 0x000000,
      success: 0x000000,
      warning: 0x000000,
    },
    fontFamily: 'mock',
    fontSize: { xs: 12, sm: 14, md: 16, lg: 20, xl: 24 },
    spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 },
    radius: { sm: 0, md: 3, lg: 6, pill: 999 },
    controlHeight: { sm: 32, md: 40, lg: 48 },
    borderWidth: 1,
    focusRingWidth: 2,
    motion: { enter: 160, exit: 120 },
  },
  setTheme: () => {},
}));

import { AVM_THEME } from '../src/theme/theme';
import { attackToneColor } from '../src/ui/attack-target';
import {
  ATTACK_SLOT_KEY,
  RESTORE_ACTION_ICON,
  RESTORE_ACTION_LABEL,
  attackSlotMode,
  attackSlotPresentation,
} from '../src/ui/attack-slot';

/**
 * 邮件 uid=265：探索底栏「攻击键 ↔ 恢复键」公共纯逻辑 + 两场景接线护栏。
 *
 * 规则原文：「当周全处于变身状态下时，攻击按钮变成恢复按钮，点击后变回原本样子并恢复攻击能力。」
 * - 只覆盖背刺后的 10 秒探索变身（御膳房 `stealthDisguised` / 慈宁宫 `disguiseActive(disguise)`）；
 * - 御膳房第四幕 60 秒剧本善变（`disguised`）不提供中途恢复，仍隐藏并占位；
 * - 两套 HUD 的文案 / 图标 / 可点态都走 `attackSlotPresentation()`，场景只接同一条恢复收尾。
 */

const read = (path: string): string => readFileSync(path, 'utf8');
const code = (text: string): string => text
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const SLOT = code(read('src/ui/attack-slot.ts'));
const KITCHEN_HUD = code(read('src/ui/ch01-kitchen-hud.ts'));
const EXPLORE_HUD = code(read('src/ui/explore-hud.ts'));
const KITCHEN_SCENE = code(
  `${read('src/scenes/ch01-kitchen-scene.ts')}\n${read('src/explore/features/kitchen/kitchen-core.ts')}\n${read('src/explore/explore-scene.ts')}`,
).replace(/\bprotected /g, 'private ');
const CINING_SCENE = code(`${read('src/scenes/ch01-cining-scene.ts')}\n${read('src/explore/explore-scene.ts')}`);
const CINING_ENEMIES = code(read('src/explore/features/enemies/field-enemies.ts'));

function bodyOf(text: string, signature: string): string {
  const start = text.indexOf(signature);
  expect(start, `没找到 ${signature}`).toBeGreaterThanOrEqual(0);
  let open = -1;
  for (let cursor = text.indexOf('{', start); cursor >= 0; cursor = text.indexOf('{', cursor + 1)) {
    if (text[cursor + 1] === '\n' || text[cursor + 1] === '\r') {
      open = cursor;
      break;
    }
  }
  expect(open, `${signature} 没有方法体`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let cursor = open; cursor < text.length; cursor += 1) {
    const char = text[cursor];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, cursor + 1);
    }
  }
  throw new Error(`${signature} 的花括号没有闭合`);
}

describe('攻击槽映射（纯逻辑）', () => {
  it('普通探索 → 攻击；背刺 10 秒变身 → 恢复；第四幕剧本善变 → 仍隐藏', () => {
    expect(attackSlotMode({ backstabDisguise: false })).toBe('attack');
    expect(attackSlotMode({ backstabDisguise: false, scriptDisguise: false })).toBe('attack');
    expect(attackSlotMode({ backstabDisguise: true })).toBe('restore');
    expect(attackSlotMode({ backstabDisguise: true, scriptDisguise: false })).toBe('restore');
    expect(attackSlotMode({ backstabDisguise: false, scriptDisguise: true })).toBe('hidden');
  });

  it('理论分支：剧本善变与背刺变身同时为真 → 按剧本善变隐藏，不提供恢复把剧本替身扯掉', () => {
    expect(attackSlotMode({ backstabDisguise: true, scriptDisguise: true })).toBe('hidden');
    const view = attackSlotPresentation({
      backstabDisguise: true,
      scriptDisguise: true,
      attackState: 'none',
      attackLabel: '[K] 攻击',
      attackAvailable: false,
      touch: false,
    });
    expect(view.mode).toBe('hidden');
    expect(view.visible).toBe(false);
    expect(view.enabled).toBe(false);
    expect(view.label).toBe('');
  });

  it('恢复态：同一槽位清晰可点，桌面 `[K] 恢复`、触屏 `恢复`，不算可偷袭机会', () => {
    const desktop = attackSlotPresentation({
      backstabDisguise: true,
      attackState: 'none',
      attackLabel: '[K] 攻击',
      attackAvailable: false,
      touch: false,
    });
    expect(desktop.mode).toBe('restore');
    expect(desktop.visible).toBe(true);
    expect(desktop.enabled).toBe(true);
    expect(desktop.label).toBe(`[${ATTACK_SLOT_KEY}] ${RESTORE_ACTION_LABEL}`);
    expect(desktop.label).toBe('[K] 恢复');
    expect(desktop.iconKey).toBe(RESTORE_ACTION_ICON);
    expect(desktop.iconKey).toBe(UI_ICON_KEYS.back);
    expect(desktop.tint).toBe(AVM_THEME.colors.focusRing);
    expect(desktop.labelColor).toBe(AVM_THEME.colors.focusRing);
    expect(desktop.opportunity).toBe(false);

    const touch = attackSlotPresentation({
      backstabDisguise: true,
      attackState: 'backstab',
      attackLabel: '偷袭',
      attackAvailable: true,
      touch: true,
    });
    // 即便有残留的偷袭状态，恢复键仍是恢复文案与图标、不是机会音效。
    expect(touch.label).toBe('恢复');
    expect(touch.iconKey).toBe(RESTORE_ACTION_ICON);
    expect(touch.opportunity).toBe(false);
  });

  it('攻击态：文案/可用态/图标/颜色仍走原有 attack-target 口径', () => {
    const backstab = attackSlotPresentation({
      backstabDisguise: false,
      attackState: 'backstab',
      attackLabel: '[K] 偷袭',
      attackAvailable: true,
      touch: false,
    });
    expect(backstab).toMatchObject({
      mode: 'attack',
      visible: true,
      enabled: true,
      label: '[K] 偷袭',
      iconKey: UI_ICON_KEYS.backstab,
      opportunity: true,
    });
    expect(backstab.tint).toBe(attackToneColor('backstab'));
    expect(backstab.labelColor).toBe(attackToneColor('backstab'));

    const none = attackSlotPresentation({
      backstabDisguise: false,
      attackState: 'none',
      attackLabel: '[K] 攻击',
      attackAvailable: false,
      touch: false,
    });
    expect(none.iconKey).toBe(UI_ICON_KEYS.attack);
    expect(none.enabled).toBe(false);
    expect(none.tint).toBe(AVM_THEME.colors.textDisabled);
    expect(none.labelColor).toBe(attackToneColor('none'));
    expect(none.opportunity).toBe(true);

    const attack = attackSlotPresentation({
      backstabDisguise: false,
      attackState: 'attack',
      attackLabel: '攻击',
      attackAvailable: true,
      touch: true,
    });
    expect(attack.iconKey).toBe(UI_ICON_KEYS.attack);
    expect(attack.enabled).toBe(true);
    expect(attack.tint).toBe(attackToneColor('attack'));
  });
});

describe('攻击槽 · 公共件约束', () => {
  it('公共件只取主题令牌与常驻图标，不写死颜色、不含 Phaser/场景判断', () => {
    expect(SLOT).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(SLOT).not.toMatch(/\b0x[0-9a-fA-F]{3,8}\b/);
    expect(SLOT).not.toContain('Phaser');
    expect(SLOT).not.toContain('resolveEngagement');
    expect(SLOT).not.toContain('disguiseRemainingMs');
    expect(SLOT).toContain('AVM_THEME.colors.focusRing');
    expect(SLOT).toContain('attackToneColor(input.attackState)');
    expect(SLOT).toContain("formatKeyHint(RESTORE_ACTION_LABEL, ATTACK_SLOT_KEY, input.touch)");
  });
});

describe('攻击槽 · 两套 HUD 接线护栏', () => {
  it('两套 HUD 都从公共 attackSlotPresentation() 取文案/图标/可点态，不各写一份恢复逻辑', () => {
    for (const hud of [KITCHEN_HUD, EXPLORE_HUD]) {
      expect(hud).toContain("import { attackSlotPresentation, type AttackSlotPresentation } from './attack-slot';");
      expect(hud).toContain('attackSlotPresentation({');
      expect(hud).toContain('presentation: attackSlot');
      expect(hud).not.toContain('RESTORE_ACTION_LABEL');
      expect(hud).not.toContain("'恢复'");
      expect(hud).not.toContain('attackSlotMode(');
    }
    // 御膳房：剧本善变 + 背刺变身两个状态都喂给公共映射；占位只在隐藏时出现。
    expect(KITCHEN_HUD).toContain('backstabDisguise: model.stealthDisguised.value');
    expect(KITCHEN_HUD).toContain('scriptDisguise: model.disguised.value');
    expect(KITCHEN_HUD).toContain("visible: () => attackSlot().mode === 'hidden'");
    // 慈宁宫：背刺变身状态来自场景的 backstabDisguised ref。
    expect(EXPLORE_HUD).toContain('backstabDisguise: model.backstabDisguised.value');
    expect(EXPLORE_HUD).toContain('readonly backstabDisguised: Ref<boolean>;');
    // 两套 HUD 仍然只把 attackState 交给同一个霓虹/机会音效公共件（恢复态 attackState='none'，不会响）。
    expect(KITCHEN_HUD).toContain('decorateAttackButton(button, readState);');
    expect(EXPLORE_HUD).toContain('decorateAttackButton(button, readState);');
    expect(KITCHEN_HUD).toContain('tintSource: model.attackState');
    expect(EXPLORE_HUD).toContain('tintSource: model.attackState');
  });
});

describe('攻击槽 · 场景恢复入口护栏', () => {
  it('御膳房：K / 底部按钮都进 onAttack()，先判恢复再走偷袭/战斗；同一颗 K 文案来自公共件', () => {
    const onAttack = bodyOf(KITCHEN_SCENE, 'private onAttack(): void {');
    expect(onAttack).toContain(
      "attackSlotMode({ backstabDisguise: this.stealthDisguised, scriptDisguise: this.disguised }) === 'restore'",
    );
    const restoreAt = onAttack.indexOf('this.restoreStealthDisguise();');
    const takeoverAt = onAttack.indexOf('if (this.haystackReady)');
    const targetAt = onAttack.indexOf('const target = this.attackTarget;');
    expect(restoreAt).toBeGreaterThan(0);
    expect(restoreAt).toBeLessThan(takeoverAt);
    expect(restoreAt).toBeLessThan(targetAt);
    // 恢复收尾与到点收尾是同一个 endStealthDisguise()，并且幂等（先判状态）。
    const restore = bodyOf(KITCHEN_SCENE, 'private restoreStealthDisguise(): boolean {');
    expect(restore).toContain("!== 'restore'");
    expect(restore).toContain('return false;');
    expect(restore).toContain('this.endStealthDisguise();');
    expect(restore).toContain('this.updateNear();');
    expect(restore).toContain('return true;');
    const end = bodyOf(KITCHEN_SCENE, 'private endStealthDisguise(): void {');
    expect(end).toContain('if (!this.stealthDisguised) return;');
    expect(end).toContain('this.stealthDisguised = false;');
    expect(end).toContain('this.stealthDisguisedFlag.value = false;');
    expect(end).toContain('this.stealthRemainingMs = 0;');
    expect(end).toContain('this.stealthCastKind = null;');
    expect(end).toContain('this.syncStealthBadge();');
    expect(end).toContain('if (this.disguised) return;');
    expect(end).toContain('this.disguiseBody?.destroy();');
    expect(end).toContain('this.disguiseBody = null;');
    expect(end).toContain('this.disguiseBodyCast = null;');
    expect(end).toContain('this.player?.display?.setVisible(true);');
    // 到点仍走同一收尾（不点恢复）。
    const tick = bodyOf(KITCHEN_SCENE, 'private tickStealthDisguise(dt: number): void {');
    expect(tick).toContain('if (this.stealthRemainingMs <= 0) this.endStealthDisguise();');
    // 伪装期间仍然锁不到攻击目标，恢复后由 updateNear -> findAttackTarget 重新锁定。
    const find = bodyOf(KITCHEN_SCENE, 'private findAttackTarget(): KitchenEnemy | null {');
    expect(find).toContain('if (!player || this.disguised || this.stealthDisguised) return null;');
    // 开始变身处：攻击态清零（机会音效/霓虹装饰不会在变身中亮起）。
    const begin = bodyOf(KITCHEN_SCENE, 'private beginStealthDisguise(kind: KitchenEnemyKind): void {');
    expect(begin).toContain('this.attackState.value = \'none\';');
    expect(begin).toContain('this.attackFx?.hide();');
    // 没有另写一份「点恢复直接把脚本善变扯掉」的分支：restore 只在 restore 模式生效。
    expect(KITCHEN_SCENE).not.toMatch(/endStealthDisguise\([^)]*\)[^;]*disguised\s*=\s*false/);
  });

  it('慈宁宫：restoreDisguise() 复用 endDisguise(true) 同一收尾且幂等；场景 attack() 先恢复再攻击', () => {
    const restore = bodyOf(CINING_ENEMIES, 'restoreDisguise(): boolean {');
    expect(restore).toContain('if (!this.alive || !disguiseActive(this.disguise)) return false;');
    expect(restore).toContain('this.endDisguise(true);');
    expect(restore).toContain('return true;');
    const end = bodyOf(CINING_ENEMIES, 'private endDisguise(restoreBody: boolean): void {');
    // wasActive 在清状态前抓、白闪/音效/重算攻击键只在曾经激活 + 恢复本体时发生；
    // disguise 先清空，所以到点与手动都幂等。
    expect(end).toContain('const wasActive = disguiseActive(this.disguise);');
    expect(end).toContain('this.disguise = noDisguise();');
    expect(end).toContain('this.disguiseBodyKind = null;');
    expect(end).toContain('this.disguiseMarker = null;');
    expect(end).toContain('this.disguiseBody?.destroy();');
    expect(end).toContain('this.disguiseBody = null;');
    expect(end).toContain('if (restoreBody && this.alive) this.ctx.player.display?.setVisible(true);');
    expect(end).toContain('this.badgeShown = false;');
    expect(end).toContain('if (wasActive && restoreBody && this.alive) {');
    expect(end).toContain('this.updateAttackLabel();');
    // 到点仍走同一个 endDisguise(true)。
    const tick = bodyOf(CINING_ENEMIES, 'private tickDisguiseState(dt: number): void {');
    expect(tick).toContain('if (!disguiseActive(this.disguise)) return;');
    expect(tick).toContain('this.endDisguise(true);');
    // 场景点击/按键入口：先恢复，恢复成功就不走普通攻击。
    const attack = bodyOf(CINING_SCENE, 'protected override performAttack(): void {');
    expect(attack).toContain('if (this.enemies.restoreDisguise()) return;');
    expect(attack.indexOf('this.enemies.restoreDisguise()'))
      .toBeLessThan(attack.indexOf('this.enemies.attackLabel === null'));
    expect(attack.indexOf('this.enemies.restoreDisguise()'))
      .toBeLessThan(attack.indexOf('this.enemies.attack();'));
    // 场景把变身状态喂给 HUD 的 backstabDisguised ref。
    expect(CINING_SCENE).toContain('this.backstabDisguised.value = id !== null;');
    expect(CINING_SCENE).toContain('backstabDisguised: this.backstabDisguised,');
    // 开始变身仍清空攻击态（机会音效/霓虹装饰不亮）。
    // 邮件 277 第 2 条重构：beginDisguise(source) 委派给 beginDisguiseIdentity(id, kind, markerRole)，
    // 剧情赐予的太监善变（beginStoryEunuchDisguise）走同一个落地方法。
    const begin = bodyOf(CINING_ENEMIES, 'private beginDisguiseIdentity(id: string, kind: CiningEnemyKind, markerRole: \'flower\' | null): void {');
    expect(begin).toContain("this.attackStateValue = 'none';");
    expect(begin).toContain('this.attackFx.hide();');
    expect(CINING_ENEMIES).toContain('this.beginDisguiseIdentity(source.id, source.kind, source.role === \'flower\' ? \'flower\' : null);');
    // 伪装期间 canAct() 仍锁着普通攻击。
    const canAct = bodyOf(CINING_ENEMIES, 'private canAct(): boolean {');
    expect(canAct).toContain('if (disguiseActive(this.disguise)) return false;');
  });
});
