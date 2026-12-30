import type { MapPoint } from '../types';

/** 光膜前最小脚距（设计 px）：大于脚盒上探 30px 并留 6px 净空，保证停在光膜前本身合法可站。 */
export const KUNNING_BARRIER_GAP_PX = 36;

export interface KunningBarrierStepResult {
  readonly position: MapPoint;
  /** 本帧玩家确有朝膜北向推进且被光膜挡下（供场景做冷却节流后的波纹/音效反馈）。 */
  readonly blocked: boolean;
}

/**
 * 正殿内门心防拦截（纯函数，替代旧的「以门格中心画 1.9 格圆径向推回」力场）。
 *
 * 旧实现问题（实测）：圆心 `[32,22]` 半径 1.9 格让玩家在离门 1.4 格的庭院空地 row 24 被拦下，
 * 径向向量 `(ux,uy)` 把人往左右下硬推离走廊；配合每帧重开 shake 导致原地振荡。
 *
 * 新模型：
 * - 光膜是一道位于门槛线 `membraneY` 的水平屏障，只限制 **y 方向越过 stopY**，**绝不改 x**（沿膜横走顺滑）；
 * - 玩家紧贴门槛前 `gapPx`（约 0.3 格）处被挡住，不会在庭院空地隔空撞墙；
 * - 不往回弹位移（`y` 最多钳在 `stopY` 与原 `from.y` 的靠外一侧），所以 60Hz 按住 W 位置收敛后零振荡；
 * - 只有 `blocked` 由场景在 550ms 冷却内触发一次波纹/音效反馈。
 */
export function resolveKunningBarrierStep(
  from: MapPoint,
  proposed: MapPoint,
  membraneY: number,
  gateX: number,
  bandHalfWidthPx: number,
  gapPx: number,
): KunningBarrierStepResult {
  const stopY = membraneY + gapPx;
  // 已在膜北侧（异常摆放/读档）不强行拉扯，交还普通碰撞处理。
  if (from.y < membraneY) return { position: proposed, blocked: false };
  const withinBand =
    Math.abs(from.x - gateX) <= bandHalfWidthPx || Math.abs(proposed.x - gateX) <= bandHalfWidthPx;
  if (!withinBand) return { position: proposed, blocked: false };
  if (proposed.y >= stopY) return { position: proposed, blocked: false };
  return {
    position: { x: proposed.x, y: stopY },
    blocked: proposed.y < from.y - 0.01,
  };
}
