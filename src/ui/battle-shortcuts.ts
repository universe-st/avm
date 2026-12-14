/** 只消费场景用同一合法性判定筛过的敌人。 */
export function initialTarget(legal: readonly string[], enabled: boolean): string | null {
  return enabled && legal.length === 1 ? legal[0]! : null;
}

interface Tap {
  readonly id: string;
  readonly touch: boolean;
  readonly x: number;
  readonly y: number;
  readonly time: number;
}

/** 仅已选目标的两次完整短按可确认。坐标为设计像素，时间来自输入事件。 */
export class AttackDoubleTap {
  private down: Tap | null = null;
  private previous: Tap | null = null;

  reset(): void {
    this.down = this.previous = null;
  }

  begin(tap: Tap): void {
    if (this.down) {
      this.reset();
      return;
    }
    this.down = tap;
  }

  move(x: number, y: number): void {
    if (this.down && Math.hypot(x - this.down.x, y - this.down.y) > 14) this.reset();
  }

  release(tap: Tap): boolean {
    this.move(tap.x, tap.y);
    const { down, previous } = this;
    this.reset();
    if (!down || down.id !== tap.id || down.touch !== tap.touch ||
        tap.time < down.time || tap.time - down.time > 240) return false;
    if (previous && previous.id === tap.id && previous.touch === tap.touch &&
        tap.time > previous.time && tap.time - previous.time <= 350 &&
        Math.hypot(previous.x - tap.x, previous.y - tap.y) <= 30) return true;
    this.previous = tap;
    return false;
  }
}
