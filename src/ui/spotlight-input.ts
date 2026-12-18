export interface SpotlightRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** 多锚点中隐藏项不改变其他项的业务索引。 */
  readonly index?: number;
}

export interface SpotlightActions {
  readonly keys?: readonly string[];
  readonly onActivate?: (x: number, y: number, index: number) => void;
  /** 相对按下点的累计设计像素；拖动途中允许离开摇杆。 */
  readonly onDrag?: (dx: number, dy: number, x: number, y: number) => void;
  readonly onRelease?: () => void;
  readonly onKey?: (code: string, down: boolean) => void;
}

/** 黑幕分条绘制，多个洞交叠也不重复加深。 */
export function shadeRects(width: number, height: number, holes: readonly SpotlightRect[]): SpotlightRect[] {
  const result: SpotlightRect[] = [];
  const ys = [...new Set([0, height, ...holes.flatMap(r => [r.y, r.y + r.height])])].sort((a, b) => a - b);
  const sorted = [...holes].sort((a, b) => a.x - b.x);
  for (const [i, y] of ys.entries()) {
    const end = ys[i + 1];
    if (end === undefined) break;
    let x = 0;
    for (const r of sorted) {
      if (r.y >= end || r.y + r.height <= y) continue;
      if (r.x > x) result.push({ x, y, width: r.x - x, height: end - y });
      x = Math.max(x, r.x + r.width);
    }
    if (x < width) result.push({ x, y, width: width - x, height: end - y });
  }
  return result;
}

/** 一次只接一根手指，必须在同一个目标按下和抬起；换步必须重新按下。 */
export class SpotlightInput {
  private press?: { id: number; x: number; y: number; index: number; dragged: boolean };
  private readonly held = new Set<string>();
  constructor(private readonly actions: SpotlightActions) {}

  pointer(kind: 'down' | 'move' | 'up' | 'cancel', id: number, x: number, y: number, targets: readonly SpotlightRect[]): void {
    const position = targets.findIndex(r => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height);
    const hit = targets[position]?.index ?? position;
    if (kind === 'down') {
      if (!this.press && hit >= 0) this.press = { id, x, y, index: hit, dragged: false };
      return;
    }
    const p = this.press;
    if (!p || p.id !== id) return;
    if (kind === 'move') {
      const dx = x - p.x, dy = y - p.y;
      if (Math.hypot(dx, dy) >= 16) p.dragged = true;
      if (p.dragged) this.actions.onDrag?.(dx, dy, x, y);
      return;
    }
    this.press = undefined;
    if (p.dragged) this.actions.onRelease?.();
    else if (kind === 'up' && hit === p.index) this.actions.onActivate?.(x, y, hit);
  }

  key(code: string, down: boolean, targets: readonly SpotlightRect[]): void {
    if (!down) {
      if (this.held.delete(code)) this.actions.onKey?.(code, false);
      return;
    }
    const r = targets[0];
    if (!r || this.held.has(code) || !this.actions.keys?.includes(code)) return;
    this.held.add(code);
    if (this.actions.onKey) this.actions.onKey(code, true);
    else this.actions.onActivate?.(r.x + r.width / 2, r.y + r.height / 2, r.index ?? 0);
  }

  release(): void {
    const dragged = this.press?.dragged;
    this.press = undefined;
    if (dragged) this.actions.onRelease?.();
    for (const code of this.held) this.key(code, false, []);
  }
}
