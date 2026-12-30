import type { ExposureStage } from '../map/core/exposure';
import { LAYERS, SCREEN_LAYERS } from '../render/layers';
import { ASSIST_COLORS } from '../theme/assist-colors';

/**
 * 探索地图顶部警觉条的纯几何/配色（无 Phaser 依赖，单测直接 import；邮件 uid=286）。
 *
 * 御膳房此前的美化版胶囊样式是唯一标准：屏幕层、顶部居中、安全区 + 196、40 高胶囊
 * （surface + border）、26×26 眼睛、232×10 轨道、55%/80% 两道刻度、四档颜色、危急呼吸、
 * colorAssist 斜纹/网纹 + 20 高、危急时「即将被梦域驱逐」+ 两侧光带呼吸。
 * 渲染实现见 `src/ui/explore-alert-bar.ts`；两地图场景只传状态，不再各写几何/绘制。
 */
export const EXPLORE_ALERT_BAR = {
  plateTop: 196,
  plateHeight: 40,
  padLeft: 14,
  padRight: 16,
  eyeSize: 26,
  eyeGap: 10,
  barWidth: 232,
  barHeight: 10,
} as const;

/**
 * 警觉条屏幕层内的显式子分层（胶囊底、眼睛、警示文案不再共用同一个 depth）。
 *
 * 2026-12-30 黑空壳根因：`eye` 先建、`graphics`（0.88 不透明胶囊底）后建且二者同为
 * `SCREEN_LAYERS.stamp`，同 depth 按创建顺序后建的胶囊底把眼睛盖住，眼睛只剩 ~5% 可见度。
 * `SCREEN_LAYERS` 相邻项差 20（`stamp` 7040 / `cut` 7060），`+1`、`+2` 完全在 stamp 带内、
 * 不会撞到 `cut`（7060）或 Compose UIRoot（10000）。
 */
export const EXPLORE_ALERT_DEPTHS = {
  border: LAYERS.cinematic - 10,
  plate: SCREEN_LAYERS.stamp,
  eye: SCREEN_LAYERS.stamp + 1,
  warning: SCREEN_LAYERS.stamp + 2,
} as const;

/** 攻击锁定徽标的顶部避让（不含安全区）：胶囊底边 236 + 22 呼吸（196 起，避让页眉 161 + 提示行 161–189）。两地图共用。 */
export const EXPLORE_ALERT_ATTACK_TOP_RESERVE =
  EXPLORE_ALERT_BAR.plateTop + EXPLORE_ALERT_BAR.plateHeight + 22;

/** 危急档警示文案（不写进 Compose；在胶囊右侧随危急档出现）。 */
export const EXPLORE_ALERT_WARNING_TEXT = '即将被梦域驱逐';

/** 四档语义色（普通模式）。 */
export const EXPLORE_ALERT_STAGE_COLORS: Readonly<Record<ExposureStage, number>> = {
  calm: 0x9be7c8,
  nervous: 0xffd166,
  alert: 0xff9d4d,
  critical: 0xff5a4a,
};

/** 条高：辅助色模式固定 20（留出纹理空间），普通模式 calm 10、其余 16。 */
export function exploreAlertBarHeight(stage: ExposureStage, colorAssist: boolean): number {
  if (colorAssist) return 20;
  return stage === 'calm' ? EXPLORE_ALERT_BAR.barHeight : 16;
}

/** 分档颜色：辅助色模式走 `ASSIST_COLORS` 的亮色/白，不依赖红绿区分。 */
export function exploreAlertBarColor(stage: ExposureStage, colorAssist: boolean): number {
  return colorAssist ? ASSIST_COLORS[stage] : EXPLORE_ALERT_STAGE_COLORS[stage];
}

/** 危急呼吸（辅助色或减弱动效时冻结为 1）。 */
export function exploreAlertBarPulse(
  time: number,
  stage: ExposureStage,
  colorAssist: boolean,
  reduced: boolean,
): number {
  if (colorAssist || reduced || stage !== 'critical') return 1;
  return 0.55 + 0.45 * Math.abs(Math.sin(time / 220));
}

/** 眼睛透明度：有警觉时 0.65..1.0 随脉冲清晰明亮，没有警觉时 0.78（原 0.4 偏暗）。 */
export function exploreAlertBarAlpha(ratio: number, pulse: number): number {
  return ratio > 0.01 ? 0.65 + 0.35 * pulse : 0.78;
}

/** 危急警示文案占用的额外胶囊宽度（文案宽 + 18 间距）。 */
export function exploreAlertBarExtraWidth(showWarning: boolean, warningWidth: number): number {
  return showWarning ? Math.max(0, warningWidth) + 18 : 0;
}

export interface ExploreAlertBarLayoutInput {
  readonly designWidth: number;
  readonly safeTop: number;
  readonly stage: ExposureStage;
  readonly colorAssist: boolean;
  readonly showWarning: boolean;
  readonly warningWidth: number;
}

export interface ExploreAlertBarLayout {
  readonly plateX: number;
  readonly plateTop: number;
  readonly plateWidth: number;
  readonly plateHeight: number;
  readonly barX: number;
  readonly barY: number;
  readonly barWidth: number;
  readonly barHeight: number;
  readonly eyeX: number;
  readonly eyeY: number;
  readonly eyeSize: number;
  readonly warningX: number;
  readonly warningY: number;
  readonly extra: number;
}

/** 纯几何：设计宽度 + 安全区 + 分档/辅助色/危急文案 → 全部绘制坐标（两地图与单测共用）。 */
export function exploreAlertBarLayout(input: ExploreAlertBarLayoutInput): ExploreAlertBarLayout {
  const G = EXPLORE_ALERT_BAR;
  const height = exploreAlertBarHeight(input.stage, input.colorAssist);
  const extra = exploreAlertBarExtraWidth(input.showWarning, input.warningWidth);
  const plateWidth = G.padLeft + G.eyeSize + G.eyeGap + G.barWidth + G.padRight + extra;
  const plateTop = input.safeTop + G.plateTop;
  const plateX = input.designWidth / 2 - plateWidth / 2;
  const barX = plateX + G.padLeft + G.eyeSize + G.eyeGap;
  const barY = plateTop + (G.plateHeight - height) / 2;
  return {
    plateX,
    plateTop,
    plateWidth,
    plateHeight: G.plateHeight,
    barX,
    barY,
    barWidth: G.barWidth,
    barHeight: height,
    eyeX: plateX + G.padLeft + G.eyeSize / 2,
    eyeY: plateTop + G.plateHeight / 2,
    eyeSize: G.eyeSize,
    warningX: barX + G.barWidth + extra / 2,
    warningY: plateTop + G.plateHeight / 2,
    extra,
  };
}
