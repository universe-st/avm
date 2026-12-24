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

/** 提示卡落点计算的入参（全部是屏幕设计坐标）。 */
export interface SpotlightPlacementInput {
  readonly width: number;
  readonly height: number;
  readonly safe: {
    readonly top: number;
    readonly bottom: number;
    readonly left: number;
    readonly right: number;
  };
  /** 被高亮的洞（目标控件，可能多个）。 */
  readonly holes: readonly SpotlightRect[];
  /** 其他可见控件 / 面板的屏幕矩形：提示卡不去盖它们。 */
  readonly obstacles: readonly SpotlightRect[];
  /** 提示卡自身的尺寸。 */
  readonly box: { readonly width: number; readonly height: number };
}

export interface SpotlightPlacement {
  readonly x: number;
  readonly y: number;
}

function intersects(a: SpotlightRect, b: SpotlightRect, pad = 0): boolean {
  return (
    a.x < b.x + b.width + pad &&
    a.x + a.width > b.x - pad &&
    a.y < b.y + b.height + pad &&
    a.y + a.height > b.y - pad
  );
}

/**
 * 算提示卡该落在哪（纯函数，便于单测）。
 *
 * 旧实现只在「目标洞」的上下 32px 里挑第一个不压洞的位置——它不知道同屏还有任务卷宗这类面板，
 * 于是 `quest.list` / `quest.detail` 两步的提示卡直接盖在「仅追踪…/关闭」那一行和详情正文上
 * （2026-12-24 390×844 实测）。现在按优先级挑第一个**既不压洞、也不压任何可见控件**的候选 y：
 *
 * 1. 紧邻目标洞的上 / 下（目标在下半屏先上、上半屏先下——与旧手感一致）；
 * 2. 由各控件外沿推出来的空位（面板上方 / 下方 32px），按离目标洞的远近排序；
 *    任务卷宗两步会落在这里：卡片正下方 / 正上方的空地；
 * 3. 安全区贴顶 / 贴底；
 * 4. 实在没有空位：退回旧行为（忽略控件，只避开洞）。
 */
export function placeSpotlightLabel(input: SpotlightPlacementInput): SpotlightPlacement {
  const { width, height, safe, holes, obstacles, box } = input;
  const gap = 32;
  const edge = 16;
  const obstaclePad = 10;
  const holePad = 6;
  const x = Math.round(safe.left + (width - safe.left - safe.right - box.width) / 2);
  const top = safe.top + edge;
  const bottom = height - safe.bottom - edge;
  const inBounds = (y: number): boolean => y >= top && y + box.height <= bottom;
  const rectAt = (y: number): SpotlightRect => ({ x, y, width: box.width, height: box.height });
  const free = (y: number): boolean => {
    if (!inBounds(y)) return false;
    const rect = rectAt(y);
    return !hits(rect, holes, holePad) && !hits(rect, obstacles, obstaclePad);
  };
  const first = holes[0];
  if (!first) return { x, y: Math.round(top) };
  const topEdge = Math.min(...holes.map((r) => r.y));
  const bottomEdge = Math.max(...holes.map((r) => r.y + r.height));
  const above = topEdge - gap - box.height;
  const below = bottomEdge + gap;
  const ordered = first.y > height / 2 ? [above, below] : [below, above];
  for (const y of ordered) if (free(y)) return { x, y: Math.round(y) };
  // 控件外沿的空位：按离目标洞中心的距离由近到远。
  const holeCenter = (topEdge + bottomEdge) / 2;
  const derived = new Set<number>();
  for (const o of obstacles) {
    derived.add(o.y - gap - box.height);
    derived.add(o.y + o.height + gap);
  }
  const ranked = [...derived]
    .filter(free)
    .sort((a, b) => Math.abs(a + box.height / 2 - holeCenter) - Math.abs(b + box.height / 2 - holeCenter));
  const nearest = ranked[0];
  if (nearest !== undefined) return { x, y: Math.round(nearest) };
  if (free(top)) return { x, y: Math.round(top) };
  if (free(bottom - box.height)) return { x, y: Math.round(bottom - box.height) };
  // 兜底：旧行为（只避洞、不避控件）。
  for (const y of ordered) if (inBounds(y) && !hits(rectAt(y), holes, holePad)) return { x, y: Math.round(y) };
  return { x, y: Math.round(top) };
}

function hits(rect: SpotlightRect, list: readonly SpotlightRect[], pad: number): boolean {
  for (const other of list) {
    if (intersects(rect, other, pad)) return true;
  }
  return false;
}
