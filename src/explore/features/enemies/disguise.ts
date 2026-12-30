import type Phaser from 'phaser';
import type { CiningEnemyKind } from '../../../map/core/cining-enemy-roles';
import { formatStealthCountdown, stealthCountdownCritical } from '../../../map/core/stealth';

/**
 * 10 秒伪装能力（背刺善变）的配置与共享画法。
 *
 * 所有地图共用同一套运行时与同一块头顶电子屏（只显示两位秒数，外圈柔光、末 3 秒转琥珀）。
 * 地图之间只允许玩法数据差异：
 * - HUD 显示名解析（查巡逻表 label / 固定身份名）；
 * - 哪些种类背刺后给伪装。
 */
export interface DisguiseConfig {
  /** HUD 显示名；内部 id 不出现在 UI。 */
  readonly labelFor: (enemyId: string | null, kind: CiningEnemyKind | null) => string | null;
  /** 背刺该种类是「得伪装」还是「进战斗」；省略 = 活怪背刺一律得伪装（慈宁宫）。 */
  readonly backstabGivesDisguise?: (kind: CiningEnemyKind) => boolean;
}

/** 头顶电子屏倒计时文字（`formatStealthCountdown`，两位秒数）。 */
export function countdownBadgeLabel(remainingMs: number): string {
  return formatStealthCountdown(remainingMs);
}

/** 头顶电子屏唯一规格（全地图共用；不开放逐图覆写）。 */
export const DISGUISE_BADGE = {
  width: 112,
  height: 50,
  normalTextColor: '#9ffbff',
  criticalTextColor: '#ffd79a',
  label: countdownBadgeLabel,
} as const;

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
): void {
  graphics.fillStyle(0x06161c, 0.82);
  graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, 10);
  graphics.lineStyle(7, rim, 0.16);
  graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 10);
  graphics.lineStyle(2, rim, 0.95);
  graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 10);
  graphics.fillStyle(rim, 0.5);
  graphics.fillRect(x - width / 2 + 10, y - height / 2 + 7, 12, 2);
  graphics.fillRect(x + width / 2 - 22, y - height / 2 + 7, 12, 2);
}

/** 默认（未配 `disguise` 时由 EnemyFieldDef 能力开关兜底）的伪装配置。 */
export const DEFAULT_DISGUISE_CONFIG: DisguiseConfig = {
  labelFor: () => null,
};
