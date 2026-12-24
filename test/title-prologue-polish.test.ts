import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

/**
 * 2026-12-24 美术·动效·音效精修轮 · 标题 / 开幕护栏。
 *
 * 守四件事：
 * 1. 标题禁用键文字从 textDisabled 抬到 textMuted（WCAG AA，实测对比度 ≥ 4.5:1）；
 * 2. 首进（D02）标题背景有裂隙呼吸光晕 + 沿裂隙上升的星尘；reduced 下只保留静态层；
 * 3. 标题页错峰淡入、徽记柔光、版本号移入页脚（两栏定宽保证版权居中）；
 * 4. 开幕 WarOverlay / TitleCard 在 reduced 下只保留静态信息 / 淡入淡出（不脉冲、不扫线、不位移、金线不展开）。
 *
 * `theme.ts` 会拉起 Phaser，在 Node 里按 `test/avm-tokens.test.ts` 的做法挡住。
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
    spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 36 },
    radius: { sm: 0, md: 3, lg: 6, pill: 999 },
    controlHeight: { sm: 32, md: 40, lg: 48 },
    borderWidth: 1,
    focusRingWidth: 2,
    motion: { enter: 160, exit: 120 },
  },
  setTheme: () => {},
  getTheme: () => ({ fontFamily: 'mock', fontSize: { md: 16 } }),
  prefersReducedMotion: () => false,
}));

import { AVM_THEME } from '../src/theme/theme';

const TITLE = readFileSync('src/scenes/title-scene.ts', 'utf8');
const BACKDROP = readFileSync('src/ui/title-backdrop.ts', 'utf8');
const CINEMATIC = readFileSync('src/ui/cinematic.ts', 'utf8');
const PROLOGUE = readFileSync('src/scenes/prologue-scene.ts', 'utf8');

function relativeLuminance(color: number): number {
  const channel = (value: number): number => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * channel((color >> 16) & 0xff) +
    0.7152 * channel((color >> 8) & 0xff) +
    0.0722 * channel(color & 0xff)
  );
}

function contrastRatio(a: number, b: number): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

describe('标题 · 禁用态可读性', () => {
  it('旧 textDisabled 在 surfaceAlt 上不达 3:1；textMuted ≥ 4.5:1，标题页禁用键用后者', () => {
    const bg = AVM_THEME.colors.surfaceAlt;
    expect(contrastRatio(AVM_THEME.colors.textDisabled, bg)).toBeLessThan(3);
    expect(contrastRatio(AVM_THEME.colors.textMuted, bg)).toBeGreaterThanOrEqual(4.5);
    expect(TITLE).toContain('if (!this.enabled) label.setColor(cssColor(AVM_THEME.colors.textMuted));');
    // 「制作名单」等启用键仍是宣纸白，与禁用键拉开层级。
    expect(contrastRatio(AVM_THEME.colors.text, bg)).toBeGreaterThan(
      contrastRatio(AVM_THEME.colors.textMuted, bg),
    );
  });
});

describe('标题 · 首进背景呼吸层', () => {
  it('D02 加裂隙柔光（ADD）+ 冷白星尘；仅非梦域分支建光晕', () => {
    expect(BACKDROP).toContain("const RIFT_GLOW_KEY = '__avm.title.riftglow';");
    expect(BACKDROP).toContain('if (!dream && cover) {');
    expect(BACKDROP).toContain('.setBlendMode(Phaser.BlendModes.ADD)');
    expect(BACKDROP).toContain('color: AVM_THEME.colors.text, alpha: 0.58,');
    expect(BACKDROP).toContain('duration: 3400');
    // 颜色只取主题令牌。
    expect(BACKDROP).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('reduced 在加 tween 之前返回；重建 / 关闭时 kill + destroy 光晕', () => {
    const beforeReturn = BACKDROP.slice(0, BACKDROP.indexOf('if (reduced) return result;'));
    expect(beforeReturn).not.toContain('scene.tweens.add');
    expect(BACKDROP).toContain('scene.tweens.killTweensOf(riftGlow);');
    expect(BACKDROP).toContain('riftGlow.destroy();');
    expect(BACKDROP).toContain('embers?.destroy();');
  });
});

describe('标题 · 入场 / 柔光 / 页脚', () => {
  it('入场只动 alpha、错峰 4 组；reduced 直接到位', () => {
    expect(TITLE).toContain('this.playEntrance(reduced);');
    expect(TITLE).toContain('private playEntrance(reduced: boolean): void {');
    expect(TITLE).toContain('if (reduced) {');
    expect(TITLE).toContain('group.node.setAlpha(1);');
    expect(TITLE).toContain('alpha: 1,');
    expect(TITLE).not.toContain('group.node.setY');
    expect(TITLE.match(/delay: \d+ \},/g)?.length).toBe(4);
  });

  it('徽记柔光锚定 Compose 里的 128px 徽记、ADD 呼吸；切换设置时重建、shutdown 清理', () => {
    expect(TITLE).toContain("const CREST_HALO_KEY = '__avm.title.halo';");
    expect(TITLE).toContain("const CREST_HALO_SIZE = 200;");
    expect(TITLE).toContain('texture?.key === TITLE_LOGO_KEY');
    expect(TITLE).toContain('this.addCrestHalo(reduced);');
    expect(TITLE).toContain('this.addCrestHalo(next);');
    expect(TITLE).toContain('this.clearCrestHalo();');
    expect(TITLE).toContain('duration: MOTION_TOKENS.breathAltMs,');
    expect(TITLE).toContain('LAYERS.background + 0.75');
  });

  it('版本号在页脚右栏、版权居中（左右栏定宽），顶部只留设置', () => {
    const footerAt = TITLE.indexOf('const footer = Row(');
    const topBarAt = TITLE.indexOf('const topBar = Row(');
    const versionAt = TITLE.indexOf('Text(`v${__APP_VERSION__}`');
    expect(topBarAt).toBeGreaterThan(0);
    expect(footerAt).toBeGreaterThan(topBarAt);
    expect(versionAt).toBeGreaterThan(footerAt);
    expect(TITLE).toContain('const FOOTER_SIDE_WIDTH = 110;');
    expect(TITLE).toContain('width: FOOTER_SIDE_WIDTH');
    expect(TITLE).toContain("Text('© 2026 Universest', { size: 18, tone: 'muted' })");
    // 顶部不再出现版本号。
    expect(TITLE.slice(topBarAt, TITLE.indexOf('Spacer({ height: 14 });'))).not.toContain('__APP_VERSION__');
  });

  it('说明行成组 + 鎏金菱形引导，两条 if 与文案仍各出现一次', () => {
    expect(TITLE).toContain('function hintLine(text: string): void {');
    expect(TITLE).toContain("Rect({ width: 6, height: 6, color: AVM_THEME.colors.primary });");
    expect(TITLE).toContain('if (menu.showNoProgressHint || !canLoad) {');
    const column = TITLE.slice(TITLE.indexOf('Column({ width: 600, gap: menuGap'), TITLE.indexOf('// 底部一行'));
    expect(column.match(/还没有进度：从「开始游戏」进入第一章/g)).toHaveLength(1);
    expect(column.match(/还没有存档：在自由探索时点右上角菜单存档/g)).toHaveLength(1);
  });
});

describe('开幕 · reduced 动效纪律', () => {
  it('PrologueScene 把当前动效偏好传给 WarOverlay 与 TitleCard', () => {
    expect(PROLOGUE).toContain('this.war = new WarOverlay(this, this.reduced);');
    expect(PROLOGUE).toContain('reduced: this.reduced,');
  });

  it('WarOverlay reduced：六眼静态点亮，不建脉冲 / 扫描线 / 计时器', () => {
    const start = CINEMATIC.slice(CINEMATIC.indexOf('start(): void {', CINEMATIC.indexOf('class WarOverlay')));
    const reducedBranch = start.slice(start.indexOf('if (this.reduced) {'), start.indexOf('this.pulse.setVisible(true).setAlpha(0);'));
    expect(reducedBranch).toContain('this.pulse.setVisible(false);');
    expect(reducedBranch).toContain('this.scanline.setVisible(false);');
    expect(reducedBranch).toContain('this.litEyes = this.eyePositions.length;');
    expect(reducedBranch).toContain('this.drawEyes();');
    expect(reducedBranch).not.toContain('tweens.add');
    expect(reducedBranch).not.toContain('time.addEvent');
    // 早退：reduced 分支必须在循环 tween 之前 return。
    expect(reducedBranch).toContain('return;');
  });

  it('TitleCard reduced：只淡入，金线整条、三行字直接落在终位', () => {
    const show = CINEMATIC.slice(CINEMATIC.indexOf('show(lines: readonly string[]): void {', CINEMATIC.indexOf('class TitleCard')));
    const reduced = show.slice(show.indexOf('if (this.reduced) {'), show.indexOf('this.date.setAlpha(0).setY(62);'));
    expect(reduced).toContain('this.rule.setScale(1, 1).setAlpha(0);');
    expect(reduced).toContain('this.date.setAlpha(0).setY(52);');
    expect(reduced).toContain('this.school.setAlpha(0).setY(122);');
    expect(reduced).toContain('this.subtitle.setAlpha(0).setY(184);');
    expect(reduced).not.toContain('y: 52');
    expect(reduced).not.toContain('scaleX: 1');
  });
});
