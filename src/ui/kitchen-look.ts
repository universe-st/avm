import type { MapPoint } from '../map/types';

/** 观察手势允许起拖的区域：单侧半屏，或单手扇形下的两侧空白。 */
export type LookSide = 'left' | 'right' | 'both';

/** 起点固定在允许一侧；拖过中线仍归原指针，切换观察侧则丢弃旧手势。 */
export class KitchenLook {
  private origin: (MapPoint & { id: number; side: LookSide }) | null = null;
  private vector: MapPoint | null = null;
  private pending: MapPoint | null = null;

  begin(pointer: MapPoint & { id: number }, width: number, side: LookSide): void {
    const { id, x, y } = pointer;
    const accepts = side === 'both'
      || (side === 'right' ? x > width / 2 : x < width / 2);
    if (this.origin || !accepts) return;
    this.origin = { id, x, y, side };
  }

  move(pointer: MapPoint & { id: number }): void {
    if (!this.origin || pointer.id !== this.origin.id) return;
    const x = pointer.x - this.origin.x;
    const y = pointer.y - this.origin.y;
    // 约 9 CSS px（390 宽）。回到中心时保持上一个有效角度，避免抖动翻面。
    if (x * x + y * y < 16 * 16) return;
    this.vector = { x, y };
  }

  release(id: number, cancelled = false): void {
    if (id !== this.origin?.id) return;
    // 一帧内完成的短划也要能转身。松开时移动输入优先。
    this.pending = cancelled ? null : this.vector;
    this.origin = null;
    this.vector = null;
  }

  sample(moving: boolean, side: LookSide): MapPoint | null {
    if (this.origin && this.origin.side !== side) this.reset();
    const direction = this.vector ?? (moving ? null : this.pending);
    this.pending = null;
    return direction;
  }

  reset(): void {
    this.origin = null;
    this.vector = null;
    this.pending = null;
  }
}
