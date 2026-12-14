import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

/**
 * WP1 · 标题美化护栏（`src/scenes/title-scene.ts`）。
 *
 * 与 `test/avm-tokens.test.ts` 同一套替身：`theme.ts` 会拉起 Phaser，在 Node 里必须挡住。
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
}));

import { DISPLAY_FONT_FAMILY, DISPLAY_FONT_SIZES, displayFontFamily } from '../src/theme/avm-tokens';
import {
  NEW_GAME_CONFIRM_COPY,
  TITLE_CONTINUE_LABEL,
  TITLE_NEW_GAME_LABEL,
  TITLE_START_LABEL,
} from '../src/app/title-menu';

const SOURCE = readFileSync('src/scenes/title-scene.ts', 'utf8');
/** 去掉注释后的源码。 */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

/** `pixelButton('文案', …)` 的文案。 */
function pixelButtonLabels(): string[] {
  return [...SOURCE.matchAll(/pixelButton\('([^']+)'/g)].map((match) => match[1] ?? '');
}

describe('标题 · 构图', () => {
  it('标题组贴顶（不再用 Spacer 把三行字顶到星座线稿上），下面垫一条渐隐墨底带', () => {
    expect(SOURCE).not.toContain('Spacer({ grow: 0.45 })');
    expect(SOURCE).toContain('Spacer({ height: 14 });');
    expect(SOURCE).toContain('private addTitlePlate(): Phaser.GameObjects.Image | null');
    // 衬底夹在背景层（LAYERS.background）之上、余烬 / 暗角之下，不压 Compose UI。
    expect(SOURCE).toContain('LAYERS.background + 0.5');
    // 衬底带的下沿（62 + 262 = 324）落在主视觉中心 4:5 安全区（390×844 → y≈329 起）之上。
    const top = Number(/const TITLE_PLATE_TOP = (\d+);/.exec(SOURCE)?.[1]);
    const height = Number(/const TITLE_PLATE_HEIGHT = (\d+);/.exec(SOURCE)?.[1]);
    expect(top + height).toBeLessThanOrEqual(328);
  });

  it('首行单键，次行三键：主按钮 + 三个 secondary（「制作名单」不再是 ghost）', () => {
    const column = SOURCE.slice(SOURCE.indexOf("Column({ width: 600, gap: menuGap"), SOURCE.indexOf('// 底部一行'));
    // A03：主按钮随进度切换（继续游戏 / 开始游戏），变体由 `titleMenuLayout()` 给；
    // 读取存档 / 制作名单仍是固定的 secondary，两行保持同族。
    expect(column).toContain('variant: menu.continueVariant');
    expect(column).toContain('variant: menu.startVariant');
    expect(column.match(/variant: 'secondary'/g)).toHaveLength(2);
    expect(column).not.toContain("variant: 'ghost'");
    expect(column.match(/Row\(\{ width: 'fill'/g)).toHaveLength(2);
    expect(column.match(/grow: 1/g)).toHaveLength(4);
    expect(SOURCE).toContain('minWidth: target.min, minHeight: target.min');
    expect(SOURCE).toContain("gap: menuGap, justifyContent: 'end'");
  });

  it('说明文字只在对应按钮禁用时出现', () => {
    const column = SOURCE.slice(SOURCE.indexOf("Column({ width: 600, gap: menuGap"), SOURCE.indexOf('// 底部一行'));
    expect(column).toContain('if (menu.showNoProgressHint) {');
    expect(column).toContain('if (!canLoad) {');
    // 两句说明各只出现一次，且都在自己的 if 里（不传条件就是「永远盖住下半屏」）。
    expect(column.match(/还没有进度：从「开始游戏」进入第一章/g)).toHaveLength(1);
    expect(column.match(/还没有存档：在自由探索时点右上角菜单存档/g)).toHaveLength(1);
  });
});

describe('标题 · 字体 / 颜色 / 徽记', () => {
  it('三行标题与按钮文字走像素字体（24 / 36 / 48 三档）', () => {
    expect(SOURCE).toContain('displayFontStyle(24, TITLE_KICKER');
    expect(SOURCE).toContain('displayFontStyle(48, TITLE_NAME');
    expect(SOURCE).toContain('displayFontStyle(24, TITLE_EN');
    expect(SOURCE).toContain('const BUTTON_FONT_SIZE = 24;');
    expect(SOURCE).toContain('displayFontStyle(BUTTON_FONT_SIZE, this.getText())');
    expect(DISPLAY_FONT_SIZES).toEqual([24, 36, 48]);
  });

  it('像素字体覆盖这些文案（缺字会整串回落系统黑体，夹字很显眼）', () => {
    const texts = [
      '此刻，潜入谁的梦？',
      '刺客大战矿工',
      'ASSASSINS  VS.  MINERS',
      ...pixelButtonLabels(),
      TITLE_START_LABEL,
      TITLE_NEW_GAME_LABEL,
      TITLE_CONTINUE_LABEL,
      NEW_GAME_CONFIRM_COPY.title,
      NEW_GAME_CONFIRM_COPY.confirm,
      NEW_GAME_CONFIRM_COPY.cancel,
    ];
    expect(texts.length).toBeGreaterThanOrEqual(9);
    for (const text of texts) {
      expect(displayFontFamily(text), `缺字：${text}`).toBe(DISPLAY_FONT_FAMILY);
    }
  });

  it('颜色只取主题令牌（不写十六进制）', () => {
    expect(SOURCE).toContain("import { AVM_THEME } from '../theme/theme';");
    expect(SOURCE).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    for (const legacy of ['#d9d3c4', '#f7f3e8', '#e2d5ab']) {
      expect(SOURCE).not.toContain(legacy);
    }
  });

  it('logo 徽记上屏（title bundle 的 img.title.logo）', () => {
    expect(SOURCE).toContain("const TITLE_LOGO_KEY = 'img.title.logo';");
    expect(SOURCE).toContain('texture: TITLE_LOGO_KEY');
    // 512 源图按 1/4 整数倍缩放（像素素材不许非整数倍）。
    expect(SOURCE).toContain('const TITLE_LOGO_SIZE = 128;');
  });
});

describe('标题 · 模态与既有契约', () => {
  it('设置 / 制作名单的 modal.open 套 MODAL_NO_AUTOFOCUS + modalTransition()', () => {
    const opens = [...SOURCE.matchAll(/\{ \.\.\.MODAL_NO_AUTOFOCUS, transition: modalTransition\(\), dismissible: true \}/g)];
    expect(opens).toHaveLength(2);
    // 入场 / 退场不手写 tween。
    const modals = SOURCE.slice(SOURCE.indexOf('private openSettings'), SOURCE.indexOf('private openCredits'));
    const credits = SOURCE.slice(SOURCE.indexOf('private openCredits'));
    expect(modals).not.toContain('this.tweens.add');
    expect(credits).not.toContain('this.tweens.add');
  });

  it('弹窗用卡片件（cardHeader），外壳零内边距', () => {
    expect(SOURCE).toContain("import { cardHeader } from '../ui/card-kit';");
    expect(SOURCE.match(/cardHeader\('(设置|制作名单)'\);/g)).toHaveLength(2);
    // 设置 / 制作名单 / A03 新的游戏确认卡。
    expect(SOURCE.match(/Panel\(\{ width: 600, padding: 0, gap: 0, variant: 'surface'/g)).toHaveLength(3);
    expect(SOURCE).toContain('cardHeader(NEW_GAME_CONFIRM_COPY.title)');
  });

  it('左下「测试」入口与 STAGE_CATALOG 单一真值、onBack 吞返回、版本号与版权行都还在', () => {
    expect(SOURCE).toContain("pixelButton('测试'");
    expect(SOURCE).toContain('openStageListModal(this.mvvm, {');
    // 清单由 openStageListModal 从 STAGE_CATALOG 生成：标题页不许 import 它、自己再列一份。
    expect(CODE).not.toContain('STAGE_CATALOG');
    expect(CODE).not.toContain('stage-catalog');
    expect(bodyOfOnBack()).toContain('return true;');
    expect(SOURCE).toContain('Text(`v${__APP_VERSION__}`');
    expect(SOURCE).toContain("Text('© 2026 Universest'");
    expect(SOURCE).toContain('const reduced = resolveReducedMotion();');
  });
});

function bodyOfOnBack(): string {
  const start = SOURCE.indexOf('protected override onBack(): boolean {');
  expect(start).toBeGreaterThanOrEqual(0);
  return SOURCE.slice(start, SOURCE.indexOf('}', start) + 1);
}
