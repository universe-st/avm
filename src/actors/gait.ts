import type { MapPoint } from '../map/types';

/** 设计像素。保留寝室 140px/s 约 1.3s 一轮、潜行 130px/s 约 0.76s 一轮的步频。 */
export const WALK_CYCLE = 180;
export const CROUCH_CYCLE = 100;

/** 只给表现层用。触摸顶墙时另一个轴仍可能残留 1e-7 px 的舍入误差。 */
export function gaitDistance(from: MapPoint, to: MapPoint): number {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  return Number.isFinite(distance) && distance > 0.001 ? distance : 0;
}

/** 按累计路程选帧，转向保留相位，慢帧允许跨过多个帧格。 */
export function gaitFrame(distance: number, count: number, cycle = WALK_CYCLE): number {
  if (distance <= 0 || count <= 0 || cycle <= 0) return 0;
  return Math.floor((distance * count) / cycle + 1e-9) % count;
}
