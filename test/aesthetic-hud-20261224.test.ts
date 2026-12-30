import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

/**
 * 2026-12-24 美术·动效·音效精修轮（HUD/菜单子代理）的回归护栏。
 *
 * 覆盖四件事：
 * 1. 探索底栏禁用态文字不再落到 2.36:1 的 textDisabled，而用 5.7:1 的 textMuted（保留 disabled 语义）；
 * 2. 慈宁宫「返回御膳房」等退出类交互不再占 primary 金色主操作位；
 * 3. 暂停根菜单「任务」不再独占半宽行留空洞，暂停 / 返回标题确认遮罩压到 0.82；
 * 4. 暂停菜单打开时页眉收起（788×1288 的心图卡不再切到页眉文字），且每帧不分配。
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
  bindValue: () => {},
}));

import { AVM_THEME } from '../src/theme/theme';
import { ACTION_KEY_DISABLED_COLOR } from '../src/ui/action-key-style';
import { interactActionVariant } from '../src/ui/interaction-hint';

const read = (path: string): string => readFileSync(path, 'utf8');
const code = (text: string): string => text
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const KITCHEN_HUD = read('src/ui/ch01-kitchen-hud.ts');
const EXPLORE_HUD = read('src/ui/explore-hud.ts');
const CH01_HUD = read('src/ui/ch01-hud.ts');
const GAME_MENU = read('src/ui/game-menu.ts');
const CH01_MODALS = read('src/ui/ch01-modals.ts');
const KITCHEN_MODALS = read('src/ui/kitchen-modals.ts');
const HUD_KIT = read('src/ui/hud-kit.ts');

/** WCAG 2.x 相对亮度对比度（只用数值，不引第三方库）。 */
function contrast(a: number, b: number): number {
  const lum = (value: number): number => {
    const channel = (shift: number): number => {
      const c = ((value >> shift) & 0xff) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
  };
  const hi = Math.max(lum(a), lum(b));
  const lo = Math.min(lum(a), lum(b));
  return (hi + 0.05) / (lo + 0.05);
}

describe('探索底栏操作键 · 禁用态可读性', () => {
  it('禁用文字色从 textDisabled 提到 textMuted：对 surfaceAlt ≥ 4.5:1，旧值只有 2.36:1', () => {
    const surfaceAlt = AVM_THEME.colors.surfaceAlt;
    expect(ACTION_KEY_DISABLED_COLOR).toBe(AVM_THEME.colors.textMuted);
    expect(contrast(AVM_THEME.colors.textDisabled, surfaceAlt)).toBeLessThan(3);
    expect(contrast(ACTION_KEY_DISABLED_COLOR, surfaceAlt)).toBeGreaterThanOrEqual(4.5);
  });

  it('两套探索 HUD 都接 keepDisabledActionReadable，图标禁用色也走可读档', () => {
    for (const hud of [KITCHEN_HUD, EXPLORE_HUD]) {
      expect(hud).toContain("import { ACTION_KEY_DISABLED_COLOR, keepDisabledActionReadable } from './action-key-style';");
      expect(hud).toContain('keepDisabledActionReadable(button, readEnabled);');
      expect(hud).toContain('return ACTION_KEY_DISABLED_COLOR;');
      // 禁用态不再把主题 textDisabled 写进操作键图标。
      expect(hud).not.toMatch(/keyIconTint[\s\S]{0,120}textDisabled/);
    }
    // 寝室交互键同样接住（描边/图标亮度 0.38 → 0.55）。
    expect(CH01_HUD).toContain("import { keepDisabledActionReadable } from './action-key-style';");
    expect(CH01_HUD).toContain('keepDisabledActionReadable(button, () => model.interactAvailable.value);');
    expect(CH01_HUD).toMatch(/const INTERACT_DIM_ALPHA = 0\.55;/);
  });

  it('禁用语义本身不动：仍然把 readEnabled 反相后交给 Button 的 disabled', () => {
    for (const hud of [KITCHEN_HUD, EXPLORE_HUD]) {
      expect(hud).toContain('disabled: () => !readEnabled(),');
    }
  });
});

describe('交互键强调档位 · 退出 / 返回类不占 primary', () => {
  it('「返回御膳房」「离开」降为 secondary，普通交互仍是 primary，桌面键位前缀不影响判定', () => {
    expect(interactActionVariant('返回御膳房')).toBe('secondary');
    expect(interactActionVariant('[E] 返回御膳房')).toBe('secondary');
    expect(interactActionVariant('离开')).toBe('secondary');
    expect(interactActionVariant('打开宝箱')).toBe('primary');
    expect(interactActionVariant('[E] 打开宝箱')).toBe('primary');
    expect(interactActionVariant('交互')).toBe('primary');
    expect(interactActionVariant('前往慈宁宫')).toBe('primary');
  });

  it('两套 HUD 的交互键 variant 按当前文案实时取，且图标随档位重染', () => {
    for (const hud of [KITCHEN_HUD, EXPLORE_HUD]) {
      expect(hud).toContain("import { interactActionVariant } from './interaction-hint';");
      expect(hud).toContain('variant: () => interactActionVariant(model.interactLabel.value),');
      expect(hud).toContain('const readVariant = ():');
      expect(hud).toContain('variant: readVariant,');
      // 只盯 enabled 会漏掉「可用 → 可用」的换档（返回御膳房 ⇄ 打开宝箱）。
      expect(hud).toContain('${options.enabled ? readVariant() : \'\'}|${readEnabled()}');
    }
  });
});

describe('暂停菜单 · 遮罩层级与「任务」行', () => {
  it('暂停卡遮罩 0.82，与任务卷宗同档；两张返回标题确认卡也压到 0.82', () => {
    const menu = code(GAME_MENU);
    const scrim = menu.match(/scrim: (0\.\d+)/);
    expect(scrim).not.toBeNull();
    expect(Number(scrim?.[1] ?? 0)).toBeGreaterThanOrEqual(0.8);
    expect(menu).toContain("name: 'stage-menu'");
    for (const modal of [CH01_MODALS, KITCHEN_MODALS]) {
      const body = code(modal);
      const scrims = [...body.matchAll(/scrim: (0\.\d+)/g)].map((m) => Number(m[1]));
      expect(scrims.length).toBeGreaterThanOrEqual(1);
      expect(Math.min(...scrims)).toBeGreaterThanOrEqual(0.8);
    }
  });

  it('「任务」占满一行而不是 303 + Spacer 留半个空洞', () => {
    const menu = code(GAME_MENU);
    expect(menu).toContain("iconButton('任务', sizedIcon(scene, UI_ICON_KEYS.map), {");
    expect(menu).toContain("width: 'fill', onClick: () => {");
    expect(menu).not.toMatch(/iconButton\('任务'[\s\S]{0,80}width: 303/);
  });
});

describe('暂停菜单打开时页眉收起（788×1288 心图页不与页眉相撞）', () => {
  it('页眉挂上 stage-menu 检测，按 depth 变化才读 handles（常态零分配），销毁时解绑', () => {
    expect(HUD_KIT).toContain('hideHeaderUnderPauseMenu(header);');
    expect(HUD_KIT).toContain("handle.widget?.name === 'stage-menu'");
    expect(HUD_KIT).toContain('const depth = mvvm.modal.depth;');
    expect(HUD_KIT).toContain('if (depth === lastDepth) return;');
    expect(HUD_KIT).toContain('header.setVisible(!next);');
    expect(HUD_KIT).toContain('scene.events.off(Phaser.Scenes.Events.UPDATE, sync);');
  });

  it('只认暂停菜单，不误伤任务卷宗 / 教程卡 / 剧情选项', () => {
    const helper = HUD_KIT.slice(HUD_KIT.indexOf('function hideHeaderUnderPauseMenu'));
    expect(helper).toContain("'stage-menu'");
    expect(helper).not.toContain('quest-panel');
    expect(helper).not.toContain('tutorial');
  });
});
