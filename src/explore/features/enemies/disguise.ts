import type Phaser from 'phaser';
import type { CiningEnemyKind } from '../../../map/core/cining-enemy-roles';
import { formatStealthCountdown, stealthCountdownCritical } from '../../../map/core/stealth';

/**
 * 10 秒伪装能力（背刺善变）的配置与共享画法。
 *
 * 两图共用同一套运行时（计时、替身跟脚、头顶电子屏），差异只在：
 * - HUD 显示名解析（慈宁宫查 `patrols` label / 坤宁宫固定「太监」）；
 * - 哪些种类背刺后给伪装（慈宁宫全部活怪；坤宁宫只有太监·幻影，金吾卫走战斗）；
 * - 电子屏宽度 / 外圈柔光 / 临界色 / 文字格式（`formatStealthCountdown` vs `太监 Ns`）。
 */
export interface DisguiseBadgeConfig {
  readonly width: number;
  readonly height?: number;
  /** 慈宁宫式外圈柔光 + 顶部双缺口；坤宁宫只有单描边。 */
  readonly glow: boolean;
  readonly normalTextColor: string;
  readonly criticalTextColor: string;
  /** 头顶电子屏文字（剩余毫秒）。 */
  readonly label: (remainingMs: number) => string;
}

export interface DisguiseConfig {
  /** HUD 显示名；内部 id 不出现在 UI。 */
  readonly labelFor: (enemyId: string | null, kind: CiningEnemyKind | null) => string | null;
  /** 背刺该种类是「得伪装」还是「进战斗」；省略 = 活怪背刺一律得伪装（慈宁宫）。 */
  readonly backstabGivesDisguise?: (kind: CiningEnemyKind) => boolean;
  readonly badge: DisguiseBadgeConfig;
}

/** 慈宁宫式倒计时文字（`formatStealthCountdown`）。 */
export function countdownBadgeLabel(remainingMs: number): string {
  return formatStealthCountdown(remainingMs);
}

/** 坤宁宫式倒计时文字：`太监 10s`。 */
export function eunuchSecondsBadgeLabel(remainingMs: number): string {
  const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
  return `太监 ${seconds}s`;
}

export function disguiseCritical(remainingMs: number): boolean {
  return stealthCountdownCritical(remainingMs);
}

/** 伪装头顶电子屏的画法（位置/临界色不变时调用方不重建）。 */
export function drawDisguiseBadge(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  rim: number,
  glow: boolean,
): void {
  graphics.fillStyle(0x06161c, 0.82);
  graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, 10);
  if (glow) {
    graphics.lineStyle(7, rim, 0.16);
    graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 10);
    graphics.lineStyle(2, rim, 0.95);
    graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 10);
    graphics.fillStyle(rim, 0.5);
    graphics.fillRect(x - width / 2 + 10, y - height / 2 + 7, 12, 2);
    graphics.fillRect(x + width / 2 - 22, y - height / 2 + 7, 12, 2);
  } else {
    graphics.lineStyle(2.5, rim, 0.95);
    graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 10);
  }
}

/** 默认（未配 `disguise` 时由 EnemyFieldDef 能力开关兜底）的伪装配置。 */
export const DEFAULT_DISGUISE_CONFIG: DisguiseConfig = {
  labelFor: () => null,
  badge: {
    width: 112,
    glow: true,
    normalTextColor: '#9ffbff',
    criticalTextColor: '#ffd79a',
    label: countdownBadgeLabel,
  },
};
