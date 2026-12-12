import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

/**
 * UI 令牌护栏（`src/theme/avm-tokens.ts`）。
 *
 * `avm-tokens` 会 import `theme.ts`，而 `theme.ts` import `@phaser-mvvm/phaser`（拉起 Phaser，
 * 在 Node 里会炸）。`theme.ts` 只用到 `DARK_THEME`（做展开的底）与 `setTheme` 两个导出，
 * 这里把它们挡住，就能在 Node 里真的 import 令牌并调用 `displayFontFamily()`。
 * `AVM_THEME` 自己的颜色 / 字体 / motion 都在 `theme.ts` 里显式覆盖，不受这个替身影响。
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
import {
  CARD_TOKENS,
  DISPLAY_FONT_FAMILY,
  DISPLAY_FONT_MISSING,
  DISPLAY_FONT_SIZES,
  MOTION_TOKENS,
  cardAccent,
  cssColor,
  displayFontFamily,
  displayFontStyle,
  rgbaColor,
} from '../src/theme/avm-tokens';

const TOKENS_SOURCE = readFileSync('src/theme/avm-tokens.ts', 'utf8');
const THEME_SOURCE = readFileSync('src/theme/theme.ts', 'utf8');

describe('展示字体', () => {
  it('像素字体只放行 24 / 36 / 48 三档', () => {
    expect([...DISPLAY_FONT_SIZES]).toEqual([24, 36, 48]);
    expect(displayFontStyle(36).fontSize).toBe('36px');
    expect(displayFontStyle(24).fontFamily).toBe(DISPLAY_FONT_FAMILY);
  });

  it('字体族以方舟像素开头、系统中文黑体兜底', () => {
    expect(DISPLAY_FONT_FAMILY.startsWith('"Ark Pixel 12px"')).toBe(true);
    expect(DISPLAY_FONT_FAMILY).toContain('"PingFang SC"');
  });

  it('缺字表非空：都是非 ASCII 的可见字符、没有重复', () => {
    const chars = Array.from(DISPLAY_FONT_MISSING);
    expect(chars.length).toBeGreaterThan(0);
    expect(new Set(chars).size).toBe(chars.length);
    for (const char of chars) {
      expect(char.codePointAt(0) ?? 0).toBeGreaterThan(0x7f);
      expect(char.trim()).not.toBe('');
    }
    // 素材侧报告里点名的那几个（GB2312 一级字，字体没覆盖）。
    for (const char of ['然', '热', '即', '警', '窗']) {
      expect(DISPLAY_FONT_MISSING).toContain(char);
    }
  });

  it('缺字整串回落系统黑体栈（不让像素字里夹黑体字）', () => {
    expect(displayFontFamily('然')).toBe(AVM_THEME.fontFamily);
    expect(displayFontFamily('虽然如此')).toBe(AVM_THEME.fontFamily);
    // 串里只要有一个缺字，整串都回落。
    expect(displayFontFamily('对然话')).toBe(AVM_THEME.fontFamily);
    expect(displayFontStyle(36, '然').fontFamily).toBe(AVM_THEME.fontFamily);
    expect(AVM_THEME.fontFamily).not.toContain('Ark Pixel');
  });

  it('没命中缺字表就仍走像素字体（ASCII / 数字 / 已覆盖的汉字）', () => {
    expect(displayFontFamily('LV.36 100%')).toBe(DISPLAY_FONT_FAMILY);
    expect(displayFontFamily('对话记录')).toBe(DISPLAY_FONT_FAMILY);
    expect(displayFontFamily('寝室 / 群英高中')).toBe(DISPLAY_FONT_FAMILY);
    expect(displayFontFamily('御膳房 / 梦域')).toBe(DISPLAY_FONT_FAMILY);
    expect(displayFontFamily('梦域 / 金殿')).toBe(DISPLAY_FONT_FAMILY);
    // 不传文案视为可用。
    expect(displayFontFamily()).toBe(DISPLAY_FONT_FAMILY);
  });

  it('重算入口写在注释里（tools/check-display-font-coverage.py）', () => {
    expect(TOKENS_SOURCE).toContain('tools/check-display-font-coverage.py');
  });
});

describe('卡片几何与颜色', () => {
  it('压边 6 / 分隔线 2', () => {
    expect(CARD_TOKENS.pressHeight).toBe(6);
    expect(CARD_TOKENS.ruleThickness).toBe(2);
  });

  it('金线色 / 危险色只引用主题，不写十六进制', () => {
    expect(CARD_TOKENS.gold).toBe(AVM_THEME.colors.primary);
    expect(CARD_TOKENS.danger).toBe(AVM_THEME.colors.danger);
    expect(CARD_TOKENS.track).toBe(AVM_THEME.colors.surfaceHover);
    expect(CARD_TOKENS.inset).toBe(AVM_THEME.colors.surfaceAlt);
    expect(cardAccent()).toBe(AVM_THEME.colors.primary);
    expect(cardAccent('danger')).toBe(AVM_THEME.colors.danger);
    // 主题值没被改过（墨黑 / 鎏金 / 朱红）。
    expect(THEME_SOURCE).toContain('primary: 0xd8b76a');
    expect(THEME_SOURCE).toContain('danger: 0xc0392b');
    // 令牌文件里不出现任何十六进制颜色字面量。
    expect(TOKENS_SOURCE).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(TOKENS_SOURCE).not.toMatch(/\b0x[0-9a-fA-F]{3,8}\b/);
  });

  it('CSS 颜色助手只做数字 → 字符串的换算', () => {
    expect(cssColor(AVM_THEME.colors.primary)).toBe('#d8b76a');
    expect(cssColor(0x05060a)).toBe('#05060a');
    expect(rgbaColor(AVM_THEME.colors.primary, 0.5)).toBe('rgba(216, 183, 106, 0.5)');
  });
});

describe('动效时长', () => {
  it('enter 220 / exit 160（与主题 motion 同一份真值）', () => {
    expect(MOTION_TOKENS.enterMs).toBe(220);
    expect(MOTION_TOKENS.exitMs).toBe(160);
    expect(MOTION_TOKENS.enterMs).toBe(AVM_THEME.motion.enter);
    expect(MOTION_TOKENS.exitMs).toBe(AVM_THEME.motion.exit);
  });

  it('呼吸 960 / 1180：两个错开周期', () => {
    expect(MOTION_TOKENS.breathMs).toBe(960);
    expect(MOTION_TOKENS.breathAltMs).toBe(1180);
    expect(MOTION_TOKENS.breathMs).not.toBe(MOTION_TOKENS.breathAltMs);
  });
});
