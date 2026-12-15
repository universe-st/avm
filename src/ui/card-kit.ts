import type Phaser from 'phaser';
import { TRACK_SKY } from '../theme/track-colors';
import { headerOrnament, type HeaderOrnament } from './header-ornament';
import { bindValue, type Widget } from '@phaser-mvvm/phaser';
import { isRef, type Ref } from '@phaser-mvvm/core';
import type { InsetsInput, Length } from '@phaser-mvvm/layout';
import { Absolute, Button, Column, Rect, Text, type ButtonDslOptions } from '@phaser-mvvm/widgets/compose';
import type { Button as ButtonWidget } from '@phaser-mvvm/widgets';
import {
  CARD_TOKENS,
  cardAccent,
  displayFontStyle,
  type CardTone,
  type DisplayFontSize,
} from '../theme/avm-tokens';

/**
 * 卡片件：全项目模态 / 卡片的「卡头 + 金线 + 进度条 + 图标按钮」四件套。
 *
 * 语言抄自 `src/ui/battle-ch01-modals.ts` 的 `composeSettlementBlock`（结算卡是全项目最成熟的一套
 * 卡头 / 金线 / 经验条），做成可复用件之后五个画面包照抄同一套数值与结构。
 *
 * 三条纪律：
 * - **只用现有 Compose 组件 + 程序化绘制，不改 vendor**（vendor 没有九宫格皮肤；这里全是
 *   `Panel` / `Column` / `Rect` / `Absolute` / `Text` / `Button`）。
 * - **颜色只取主题令牌**（`src/theme/avm-tokens.ts` → `AVM_THEME`），不写十六进制。
 * - **入场 / 退场转场继续交给 `mvvm.modal.open()`**（时长 = 主题 `motion.enter` / `motion.exit`，
 *   reduced 下由 `modalTransition()` 压成 `false`）：本文件**不建任何 tween**，组件只负责静态构图。
 *
 * 参考实现：`src/ui/history-modal.ts`（对话记录窗）。
 */

/** 数据槽的三种形状：常量 / `ref` / getter（与 Compose 的数据槽一致）。 */
type Reactive<T> = T | Ref<T> | (() => T);

function readReactive<T>(value: Reactive<T>): T {
  if (isRef(value)) return value.value;
  if (typeof value === 'function') return (value as () => T)();
  return value;
}

const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

export interface CardHeaderOptions {
  readonly ornament?: HeaderOrnament;
  /** 强调色档位：`gold`（默认，奖励 / 常规）或 `danger`（失败 / 警告）。只影响压边色。 */
  readonly tone?: CardTone;
  /** 可选副标题（页码、来源、一句说明）；省略就不画。 */
  readonly subtitle?: Reactive<string>;
  /** 标题对齐；默认 `left`。 */
  readonly align?: 'left' | 'center';
  /** 标题字号；只能是 24 / 36 / 48（像素字体的整数倍档位），默认 36。 */
  readonly titleSize?: DisplayFontSize;
  /** 标题块内边距（CSS 顺序：上 右 下 左）；默认 `[18, 28, 14, 28]`。 */
  readonly padding?: InsetsInput;
}

/**
 * 卡头：6px 顶部压边 + 鎏金标题（像素字体 36）+ 可选副标题 + 2px 金线分隔。
 *
 * 放进 `Panel({ padding: 0, gap: 0, variant: 'surface' })` 的**第一个**子节点：压边与金线都是
 * `width: 'fill'`，靠外层零内边距做到「贴卡片边」，标题块自己带内边距。
 *
 * ```ts
 * Panel({ width: 640, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
 *   cardHeader('对话记录', { subtitle: () => `第 ${page.value + 1} / ${pages.length} 页` });
 *   Column({ width: 'fill', padding: 26, gap: 14 }, () => {
 *     // 正文
 *   });
 * });
 * ```
 */
export function cardHeader(title: Reactive<string>, opts: CardHeaderOptions = {}): void {
  const align = opts.align ?? 'left';
  const titleSize = opts.titleSize ?? 36;

  const scan = opts.ornament === 'scanner';
  // 压边：全宽、贴卡片上沿，先于标题出现，给「这张卡是什么」定调。
  Rect({ width: 'fill', height: CARD_TOKENS.pressHeight, color: scan ? TRACK_SKY : cardAccent(opts.tone) });

  Column(
    {
      width: 'fill',
      padding: opts.padding ?? [18, 28, 14, 28],
      gap: 6,
      alignItems: align === 'center' ? 'center' : 'start',
    },
    () => {
      // 标题永远鎏金（`tone: 'primary'` → 主题主色），像素字体走 24/36/48 三档。
      // 缺字整串回落（`displayFontFamily`）：静态标题按文案判定；Ref / getter 只能按**建卡那一刻**的
      // 文案判定——Compose 的 Text 不支持函数式 fontFamily，之后换的文案先确认没有缺字。
      Text(title, {
        size: titleSize,
        tone: 'primary',
        align,
        style: displayFontStyle(titleSize, readReactive(title)),
      });
      if (opts.subtitle !== undefined) {
        Text(opts.subtitle, { size: 'xs', tone: 'muted', align });
      }
    },
  );

  // 2px 金线：卡头与正文之间的分隔。
  Rect({ width: 'fill', height: CARD_TOKENS.ruleThickness, color: scan ? TRACK_SKY : CARD_TOKENS.gold });
  if (opts.ornament) headerOrnament(opts.ornament);
}

/** `goldRule` 的盒高：细线居中，四角角标向上下各伸出一点。 */
const RULE_BOX_HEIGHT = 14;
/** 角标横臂 / 竖臂长度（设计 px）。 */
const RULE_ARM = 10;
const RULE_ARM_V = 5;
/** 角标线宽：细线 1px、角标 2px（沿用舞台框 `drawGoldRule` 的 1px 线 + 2px 角标）。 */
const RULE_LINE = 1;
const RULE_CORNER = 2;

/**
 * 鎏金细线：1px 细线 + 四角短角标（造型沿用 `src/ui/stage-frame.ts` 的 `drawGoldRule`）。
 *
 * 用在卡内两段内容之间（列表 ↔ 按钮行、详情 ↔ 操作），比卡头那道 2px 全宽金线轻一档。
 * `width` 传数字就是固定宽，传 `'fill'`（默认）跟着父容器走。
 */
export function goldRule(width: Length = 'fill'): void {
  const mid = Math.floor(RULE_BOX_HEIGHT / 2);
  Absolute({ width, height: RULE_BOX_HEIGHT }, () => {
    Rect({
      position: 'absolute',
      left: 0,
      top: mid,
      width: 'fill',
      height: RULE_LINE,
      color: CARD_TOKENS.gold,
      alpha: 0.5,
    });
    // 四角：左上 / 右上 / 左下 / 右下各一个短 L（横臂 + 竖臂），落在细线两端。
    for (const vertical of ['top', 'bottom'] as const) {
      for (const horizontal of ['left', 'right'] as const) {
        const anchor: { left?: number; right?: number; top?: number; bottom?: number } = {
          [horizontal]: 0,
          [vertical]: 0,
        };
        Rect({
          position: 'absolute',
          ...anchor,
          width: RULE_ARM,
          height: RULE_CORNER,
          color: CARD_TOKENS.gold,
          alpha: 0.85,
        });
        Rect({
          position: 'absolute',
          ...anchor,
          width: RULE_CORNER,
          height: RULE_ARM_V,
          color: CARD_TOKENS.gold,
          alpha: 0.85,
        });
      }
    }
  });
}

export interface ProgressBarOptions {
  /** 整条进度条的宽；默认 `'fill'`。 */
  readonly width?: Length;
  /** 条高（设计 px）；默认 12（结算卡经验条同款）。 */
  readonly height?: number;
  /** 填充色档位；默认 `gold`。 */
  readonly tone?: CardTone;
  /** 覆盖填充色（仍应取主题令牌，例如生命条用 `AVM_THEME.colors.danger`）。 */
  readonly fillColor?: number;
  /** 覆盖轨道色（默认 `CARD_TOKENS.track` = 主题 `surfaceHover`）。 */
  readonly trackColor?: number;
}

export interface ProgressBarHandle {
  /** 轨道（满宽底色）。 */
  readonly track: Widget;
  /** 填充块：左对齐，宽度 = 轨道宽 × ratio（对 widget 做 `setScale(ratio, 1)`，左边缘不动）。 */
  readonly fill: Widget;
  /** 手动设比例（0..1，自动钳制）；数值滚动用 tween 打这个或直接写绑定的 `ref`。 */
  setRatio(ratio: number): void;
}

/**
 * 真进度条：轨道 + 填充，填充宽度随 `ratio` 变（做法抄结算卡的经验条）。
 *
 * `ratio` 可以是常量、`ref` 或 getter：传 `ref` 时填充跟着数值走，结算卡那种「经验从战前滚到战后」
 * 就把滚动值写进同一个 `ref`。要自己 tween 就用 `handle.setRatio()`（或 tween `handle.fill` 的
 * `scaleX`），两条路都只动填充的宽度，不碰轨道与布局。
 */
export function progressBar(ratio: Reactive<number>, opts: ProgressBarOptions = {}): ProgressBarHandle {
  const height = Math.max(1, Math.round(opts.height ?? 12));
  const width = opts.width ?? 'fill';
  // Compose 先声明后填：widget 引用要从内容 lambda 里带出来，用对象属性装（直接 `let` 会被 TS 收窄成 never）。
  const nodes: { track: Widget | null; fill: Widget | null } = { track: null, fill: null };

  Absolute({ width, height }, () => {
    nodes.track = Rect({
      position: 'absolute',
      left: 0,
      top: 0,
      width: 'fill',
      height,
      color: opts.trackColor ?? CARD_TOKENS.track,
    });
    nodes.fill = Rect({
      position: 'absolute',
      left: 0,
      top: 0,
      width: 'fill',
      height,
      color: opts.fillColor ?? cardAccent(opts.tone),
    });
  });

  const trackNode = nodes.track;
  const fillNode = nodes.fill;
  if (trackNode === null || fillNode === null) {
    throw new Error('progressBar: 轨道 / 填充没建出来——它必须建在 Absolute() 的内容 lambda 里');
  }
  const read = (): number => clamp01(readReactive(ratio));
  const setRatio = (value: number): void => {
    fillNode.setScale(clamp01(value), 1);
  };
  setRatio(read());
  if (isRef(ratio) || typeof ratio === 'function') {
    bindValue(fillNode, read, (value) => setRatio(value));
  }
  return { track: trackNode, fill: fillNode, setRatio };
}

/** `iconButton` 的选项：就是 Compose `Button` 的那一套，`icon` 可覆盖第二个参数。 */
export type IconButtonOptions = ButtonDslOptions;

/**
 * 带图标的按钮：`iconButton('小白', BATTLE_HEAD_KEYS.xiaobai, { size: 'sm', width: 104, onClick })`。
 *
 * **图标是纯白烘焙的**（资源侧按「纯白 RGBA」出图，框架不做任何染色）：
 * - 只要原样显示 → 传**纹理 key**（第二个参数），框架自己 `new Image` 并 cap 进按钮内容盒。
 * - 需要染色（鎏金 / 朱红 / 悬停变色）→ 传**现成的 GameObject**：
 *
 *   ```ts
 *   const icon = scene.make.image({ key, x: 0, y: 0 }, false)   // false = 不进场景显示列表
 *     .setOrigin(0, 0)                                          // 必须是左上原点
 *     .setTint(AVM_THEME.colors.primary);                       // 颜色仍只取主题令牌
 *   iconButton('确认', key, { icon });
 *   ```
 *
 *   GameObject 必须暴露 `width` / `height`（`Image` / `Sprite` / 带尺寸的 `Container` 都行）；
 *   按钮会按自己的内容盒把它 cap 住（`setDisplaySize` / `setScale`），不会画到按钮外面。
 *   运行中换图标用 `button.setIcon(next)`（传 key 或 GameObject 都行），`clearIcon()` 摘掉。
 */
export function iconButton(
  label: Reactive<string>,
  iconKey: string | Phaser.GameObjects.GameObject,
  opts: IconButtonOptions = {},
): ButtonWidget {
  const { icon, ...rest } = opts;
  return Button(label, {
    variant: 'secondary',
    size: 'md',
    ...rest,
    icon: icon ?? iconKey,
  });
}
