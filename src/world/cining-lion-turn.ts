import { normalizeCiningDirection } from '../map/core/cining-puzzle';
import type { MapPoint } from '../map/types';

/** 对应 make-cining-lion-turn.py：北起，顺时针 0/12/24/36，脚底在帧内 y=166。 */
export const LION_TURN = {
  size: 176, foot: 166, columns: 8, framesPerStep: 12, stepMs: 420,
} as const;
export const LION_FRAME_COUNT = 4 * LION_TURN.framesPerStep;

/** 同一帧角给指针、出水口、基座深槽使用，北=0，东=1。 */
export function lionHeading(direction: number): MapPoint {
  const theta = direction * Math.PI / 2;
  return { x: Math.sin(theta), y: -Math.cos(theta) };
}

/** C1 的格列表按行列递增，并非都按水流顺序。离出水狮最近的一端才是起点。 */
export function lionChannelEnds(base: MapPoint, first: MapPoint, last: MapPoint): [MapPoint, MapPoint] {
  const distance = (p: MapPoint): number => Math.hypot(p.x - base.x, p.y - base.y);
  return distance(first) <= distance(last) ? [first, last] : [last, first];
}

/**
 * 唯一的表现时钟，不参与判定或存档。终点用未取模的整步数，连按只向前延长；
 * 跨过西→北不会反转，途中经过正确方向也不会抢亮水槽。恢复状态时清空余程。
 */
export class CiningLionTurn {
  private goal = 0;
  private elapsed = 0;
  private aligned = false;

  get frame(): number {
    return Math.floor(this.elapsed * LION_TURN.framesPerStep / LION_TURN.stepMs) % LION_FRAME_COUNT;
  }

  /** 转向动画是否已完全落位（最后一步 `elapsed === goal * stepMs`；不看朝向是否对齐）。 */
  get settled(): boolean {
    return this.elapsed === this.goal * LION_TURN.stepMs;
  }

  get flowing(): boolean {
    return this.aligned && this.settled;
  }

  setState(direction: number, aligned: boolean): void {
    this.goal = normalizeCiningDirection(direction);
    this.elapsed = this.goal * LION_TURN.stepMs;
    this.aligned = aligned;
  }

  rotateTo(direction: number, aligned: boolean, instant: boolean): void {
    if (instant) {
      this.setState(direction, aligned);
      return;
    }
    this.goal += normalizeCiningDirection(direction - this.goal);
    this.aligned = aligned;
  }

  update(dtMs: number, reduced: boolean): void {
    const end = this.goal * LION_TURN.stepMs;
    if (reduced) {
      this.elapsed = end;
    } else if (this.elapsed < end && dtMs > 0) {
      // 只对积压的步数加速，最后 90° 始终按单步速度落位。跨界的 dt 不重复计入。
      const backlog = Math.max(0, end - this.elapsed - LION_TURN.stepMs);
      this.elapsed = Math.min(end, this.elapsed + dtMs + Math.min(dtMs, backlog / 2));
    }
  }
}
