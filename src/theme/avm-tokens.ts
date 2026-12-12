import type Phaser from 'phaser';
import { AVM_THEME } from './theme';

/**
 * 「刺客终端」UI 令牌：展示字体 / 卡片几何 / 动效时长。
 *
 * 这里只放**跨画面包共用的常量**，颜色一律引用 `AVM_THEME`（不写十六进制、不改 `theme.ts` 的现有值，
 * 也不动 vendor 的 `Theme` 类型）。五个画面包（标题 / 菜单 / 任务 / 战斗 / 结算）照抄同一套数值，
 * 卡片之间才不会出现「这张压边 6、那张 8」这种事。
 *
 * 配套文档：`docs/ART-STYLE.md` §9「UI 卡片 / 字体 / 动效规范」；组件实现：`src/ui/card-kit.ts`。
 */

/**
 * 展示字体（方舟像素 Ark Pixel，OFL）：标题、卡头、数字。
 *
 * 字体文件由资源侧提供（`index.html` 的 `@font-face` + `core` bundle）；没加载完或缺字体时
 * 回落到系统中文黑体，**不会**变成无衬线乱码，所以可以无条件写进样式里。
 */
export const DISPLAY_FONT_FAMILY =
  '"Ark Pixel 12px", "PingFang SC", "Noto Sans CJK SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif';

/**
 * 像素字体**只允许**这三档字号（设计 px）。
 *
 * Ark Pixel 是按 12px 美术字号设计的：12 的整数倍（24 / 36 / 48）才是一个美术像素落在整数个
 * 屏幕像素上，其它字号会被插值糊掉。正文一律用主题字体（思源黑体系），别拿像素字体排长句。
 */
export const DISPLAY_FONT_SIZES = [24, 36, 48] as const;

/** 像素字体允许的字号（编译期挡住 26 / 30 / 34 这类会糊的档位）。 */
export type DisplayFontSize = (typeof DISPLAY_FONT_SIZES)[number];

/**
 * 像素字体缺字表：源码（`src` 目录下所有 `.ts` + `index.html`）里出现过、
 * 但方舟像素 12px 的 cmap 里**没有**的字符。
 *
 * 浏览器对缺字是**逐字回落**的：一个像素字标题里夹一个黑体字会非常显眼。
 * 所以标题不要直接写 `DISPLAY_FONT_FAMILY`，一律走 `displayFontFamily(text)`：
 * 命中这张表里的任意一个字，**整串**改用系统黑体栈。
 *
 * 这张表是「源码里出现过」的字符，注释里的字也算，所以偏保守（宁可整串回落，也不夹字）。
 *
 * **重算**：`python3 tools/check-display-font-coverage.py`（只读，打印缺字表 + 可直接粘贴的常量）。
 * 字体子集换了、或新增了标题 / 标签文案之后都要重跑一次。
 */
export const DISPLAY_FONT_MISSING =
  '›ℏ∂∇∑−√∞∩∪∫≈≠≤≥⚠✦势即坨垫奖嵌廊徽恐惑执拖拳掰搬摇擎斜施旋既梁概榄橄毁滚热然瞬稽窗筑紧纵缘药警蹙陛隙雾餐骰️';

const DISPLAY_FONT_MISSING_SET: ReadonlySet<string> = new Set(Array.from(DISPLAY_FONT_MISSING));

/**
 * 这段文字能不能用像素字体：命中缺字表里的任意字符 → 整串回落系统黑体栈（`AVM_THEME.fontFamily`）。
 *
 * 不传 `text` 视为可用（用于数字、符号这类确定覆盖的短串）。
 *
 * Compose 的 `Text` **不支持函数式 `fontFamily`**（`style` 是字面量，Label 只在构造时套一次），
 * 所以：静态标题直接 `displayFontFamily('对话记录')`；文案是 `Ref` / getter 的地方，
 * **先确认没有缺字再用** `DISPLAY_FONT_FAMILY`（或传当前值进 `displayFontStyle`）。
 */
export function displayFontFamily(text?: string): string {
  if (text !== undefined) {
    for (const char of text) {
      if (DISPLAY_FONT_MISSING_SET.has(char)) return AVM_THEME.fontFamily;
    }
  }
  return DISPLAY_FONT_FAMILY;
}

/**
 * 给 `Text` / `Label` 用的展示字体样式（字体族 + 字号一起写进 `style`）。
 *
 * `size` 只能是 24 / 36 / 48：编译期挡住会糊的档位。`text` 传当前文案时会过一遍缺字表
 * （见 `displayFontFamily`）。`extra` 用来叠字色、描边等（颜色仍只取主题令牌）。
 */
export function displayFontStyle(
  size: DisplayFontSize,
  text?: string,
  extra?: Phaser.Types.GameObjects.Text.TextStyle,
): Phaser.Types.GameObjects.Text.TextStyle {
  return { fontFamily: displayFontFamily(text), fontSize: `${size}px`, ...extra };
}

/** 主题色（数字）→ CSS 十六进制串。UI 里需要 CSS 颜色时走这里，别手写 `#xxxxxx`。 */
export function cssColor(value: number): string {
  return `#${value.toString(16).padStart(6, '0')}`;
}

/** 主题色（数字）→ `rgba(r, g, b, a)`；canvas 渐变贴图用（`src/ui/fx-kit.ts`）。 */
export function rgbaColor(value: number, alpha: number): string {
  const r = (value >> 16) & 0xff;
  const g = (value >> 8) & 0xff;
  const b = value & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** 卡片几何与强调色。 */
export const CARD_TOKENS = {
  /** 顶部压边高（设计 px）：全宽、贴卡片上沿，颜色 = 强调色。 */
  pressHeight: 6,
  /** 分隔线厚（设计 px）：卡头下方那道全宽金线。 */
  ruleThickness: 2,
  /** 鎏金：卡头标题、金线、进度条填充。只引用主题主色。 */
  gold: AVM_THEME.colors.primary,
  /** 朱红：危险卡的压边（失败 / 警告）。只引用主题危险色。 */
  danger: AVM_THEME.colors.danger,
  /** 轨道 / 底衬色：比 surface 高一档的悬停色，结算卡的经验条用的就是它。 */
  track: AVM_THEME.colors.surfaceHover,
  /** 卡片底衬：结算卡的经验块、升级块那种「卡中卡」。 */
  inset: AVM_THEME.colors.surfaceAlt,
} as const;

/** 卡片强调色档位：gold = 奖励 / 常规；danger = 失败 / 警告。 */
export type CardTone = 'gold' | 'danger';

/** 强调色档位 → 主题色（数字）。 */
export function cardAccent(tone: CardTone = 'gold'): number {
  return tone === 'danger' ? CARD_TOKENS.danger : CARD_TOKENS.gold;
}

/**
 * 动效时长（毫秒）。
 *
 * - `enterMs` / `exitMs`：模态与卡片的入场 / 退场，**只给 `mvvm.modal.open()` 的转场用**
 *   （与 `AVM_THEME.motion` 同一份真值），组件里不手写 tween。
 * - `breathMs` / `breathAltMs`：呼吸的单程时长（yoyo 一来一回 = 2×）。同一画面里有两个会呼吸的
 *   元素时**必须错开周期**（一个 960、一个 1180），否则它们会同步成「一起亮一起灭」，像坏掉的灯。
 *
 * 任何动效在 reduced（系统 `prefers-reduced-motion` 或游戏内「动效：减弱」）下都必须退化成静态构图。
 */
export const MOTION_TOKENS = {
  enterMs: AVM_THEME.motion.enter,
  exitMs: AVM_THEME.motion.exit,
  breathMs: 960,
  breathAltMs: 1180,
} as const;
