/**
 * 坤宁宫正殿内门心防拦截（薄包装）：通用规则在
 * `src/explore/features/puzzles/barrier.ts`（resolveBarrierStep / DEFAULT_BARRIER_GAP_PX）。
 *
 * 光膜是位于门槛线 `membraneY` 的水平屏障，只限制 y 方向越过 `stopY`，不改 x；
 * 玩家紧贴门槛前 `gapPx` 处被挡住；只有朝膜推进被挡时 `blocked=true`。
 */
import type { MapPoint } from '../types';
import {
  DEFAULT_BARRIER_GAP_PX,
  resolveBarrierStep,
  type BarrierStepResult,
} from '../../explore/features/puzzles/barrier';

/** 光膜前最小脚距（设计 px）：大于脚盒上探 30px 并留 6px 净空，保证停在光膜前本身合法可站。 */
export const KUNNING_BARRIER_GAP_PX = DEFAULT_BARRIER_GAP_PX;

export type KunningBarrierStepResult = BarrierStepResult;

export function resolveKunningBarrierStep(
  from: MapPoint,
  proposed: MapPoint,
  membraneY: number,
  gateX: number,
  bandHalfWidthPx: number,
  gapPx: number,
): KunningBarrierStepResult {
  return resolveBarrierStep(from, proposed, { membraneY, gateX, bandHalfWidthPx, gapPx });
}
