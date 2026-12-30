/**
 * 机关布局几何（纯函数，无 Phaser、无地图数据）。
 *
 * 从格集合包围盒推导门洞开关方向、桥跨度、半桥贴图矩形与脚盒安全带；
 * 慈宁宫 `cining-puzzle.ts` / `cining-bridge-geometry.ts` 只做旧名字和旧常量的薄包装。
 */
import type { FootBlockerRect, FootBox, MapPoint } from '../../../map/types';

export type TilePoint = readonly [number, number];
export type PointLike = TilePoint | { readonly at: TilePoint };

/* ------------------------------------------------------------------ *
 * 格集合包围盒 / 门洞 / 桥跨度
 * ------------------------------------------------------------------ */

export interface TileBox {
  readonly minCol: number;
  readonly maxCol: number;
  readonly minRow: number;
  readonly maxRow: number;
  readonly cols: number;
  readonly rows: number;
}

/** 格集合的轴对齐包围盒（空集合返回 null）。 */
export function tileBox(tiles: readonly TilePoint[]): TileBox | null {
  if (tiles.length === 0) return null;
  let minCol = Infinity;
  let maxCol = -Infinity;
  let minRow = Infinity;
  let maxRow = -Infinity;
  for (const [col, row] of tiles) {
    if (col < minCol) minCol = col;
    if (col > maxCol) maxCol = col;
    if (row < minRow) minRow = row;
    if (row > maxRow) maxRow = row;
  }
  return {
    minCol,
    maxCol,
    minRow,
    maxRow,
    cols: maxCol - minCol + 1,
    rows: maxRow - minRow + 1,
  };
}

/**
 * 门的开向与尺度：直接由门格集合包围盒得出。
 *
 * - 横向门（`axis: 'horizontal'`）：门洞沿列展开，双扇并排；
 * - 纵向门（`axis: 'vertical'`）：门洞沿行展开，双扇上下排；
 * - `cols >= rows` 判横向；格集合为空返回 null（表现层不画门扇）。
 */
export interface GateOpening {
  readonly axis: 'horizontal' | 'vertical';
  readonly cols: number;
  readonly rows: number;
  readonly widthCells: number;
  readonly center: TilePoint;
}

export function gateOpening(tiles: readonly TilePoint[]): GateOpening | null {
  const box = tileBox(tiles);
  if (!box) return null;
  const horizontal = box.cols >= box.rows;
  return {
    axis: horizontal ? 'horizontal' : 'vertical',
    cols: box.cols,
    rows: box.rows,
    widthCells: horizontal ? box.cols : box.rows,
    center: [(box.minCol + box.maxCol) / 2, (box.minRow + box.maxRow) / 2],
  };
}

/**
 * 半桥的跨度：由桥格集合包围盒得出（桥板从 `from` 铺到 `to`）。
 *
 * 若桥格为空返回 null；沿较长的一边取方向。`head` 只用于确定哪一端靠岸（不参与坐标）。
 */
export interface BridgeSpan {
  readonly from: TilePoint;
  readonly to: TilePoint;
  readonly widthCells: number;
  readonly center: TilePoint;
}

export function bridgeSpan(
  tiles: readonly TilePoint[],
  head?: TilePoint,
): BridgeSpan | null {
  const box = tileBox(tiles);
  if (!box) return null;
  const horizontal = box.cols >= box.rows;
  // 桥面宽 3 格时，桥面中线在包围盒中间那一行/列（不是 minRow）。
  const centerCol = (box.minCol + box.maxCol) / 2;
  const centerRow = (box.minRow + box.maxRow) / 2;
  const from: TilePoint = horizontal ? [box.minCol, centerRow] : [centerCol, box.minRow];
  const to: TilePoint = horizontal ? [box.maxCol, centerRow] : [centerCol, box.maxRow];
  let start = from;
  let end = to;
  if (head) {
    const distFrom = Math.abs(from[0] - head[0]) + Math.abs(from[1] - head[1]);
    const distTo = Math.abs(to[0] - head[0]) + Math.abs(to[1] - head[1]);
    if (distTo < distFrom) {
      start = to;
      end = from;
    }
  }
  return {
    from: start,
    to: end,
    widthCells: horizontal ? box.rows : box.cols,
    center: [centerCol, centerRow],
  };
}

/* ------------------------------------------------------------------ *
 * 半桥贴图几何与脚盒安全带
 * ------------------------------------------------------------------ */

/**
 * 半桥贴图默认契约（7×3 格设计尺寸的 2×，俯视石桥两条石栏烘焙在图内）。
 * 换贴图时通过参数覆盖同名字段即可复用整套几何/碰撞计算。
 */
export const BRIDGE_ART = {
  sourceWidth: 1344,
  sourceHeight: 576,
  tileCols: 7,
  tileRows: 3,
  railTopSourceY: 138,
  railBottomSourceY: 444,
} as const;

export interface BridgeArtSpec {
  readonly sourceWidth: number;
  readonly sourceHeight: number;
  readonly tileCols: number;
  readonly tileRows: number;
  readonly railTopSourceY: number;
  readonly railBottomSourceY: number;
}

export interface BridgeGeometry {
  readonly center: { readonly x: number; readonly y: number };
  readonly length: number;
  readonly height: number;
  /** 整张贴图（含两侧栏杆）在设计坐标里的矩形。 */
  readonly image: FootBlockerRect;
  /** 两栏之间真正可踩的桥面矩形。 */
  readonly deck: FootBlockerRect;
  readonly railTop: FootBlockerRect;
  readonly railBottom: FootBlockerRect;
  /** 上栏底沿 / 下栏顶沿占整张贴图高度的比例（美术/测试共用）。 */
  readonly railTopRatio: number;
  readonly railBottomRatio: number;
}

/** 由桥跨度算出贴图摆放矩形、内侧桥面与两条栏杆矩形（设计/世界坐标）。 */
export function bridgeGeometry(
  span: BridgeSpan,
  tileSize: number,
  origin: { readonly x: number; readonly y: number },
  art: BridgeArtSpec = BRIDGE_ART,
): BridgeGeometry {
  const a = {
    x: origin.x + (span.from[0] + 0.5) * tileSize,
    y: origin.y + (span.from[1] + 0.5) * tileSize,
  };
  const b = {
    x: origin.x + (span.to[0] + 0.5) * tileSize,
    y: origin.y + (span.to[1] + 0.5) * tileSize,
  };
  const centerX = (a.x + b.x) / 2;
  const centerY = (a.y + b.y) / 2;
  const length = Math.abs(b.x - a.x) + tileSize;
  const height = span.widthCells * tileSize;
  const left = centerX - length / 2;
  const right = centerX + length / 2;
  const top = centerY - height / 2;
  const bottom = centerY + height / 2;
  const railTopRatio = art.railTopSourceY / art.sourceHeight;
  const railBottomRatio = art.railBottomSourceY / art.sourceHeight;
  const deckTop = top + height * railTopRatio;
  const deckBottom = top + height * railBottomRatio;
  return {
    center: { x: centerX, y: centerY },
    length,
    height,
    image: { left, top, right, bottom },
    deck: { left, top: deckTop, right, bottom: deckBottom },
    railTop: { left, top, right, bottom: deckTop },
    railBottom: { left, top: deckBottom, right, bottom },
    railTopRatio,
    railBottomRatio,
  };
}

/** 半桥两侧石栏的脚盒禁区（用于 `RoomDef.footBlockers`）。 */
export function bridgeFootBlockers(
  span: BridgeSpan,
  tileSize: number,
  origin: { readonly x: number; readonly y: number },
  art: BridgeArtSpec = BRIDGE_ART,
): readonly FootBlockerRect[] {
  const geometry = bridgeGeometry(span, tileSize, origin, art);
  return [geometry.railTop, geometry.railBottom];
}

export interface BridgeFootBand {
  /** 脚底中心 y 的最小值（脚盒上沿 + padding 正好贴住上栏内沿）。 */
  readonly minFeetY: number;
  /** 脚底中心 y 的最大值（脚盒下沿 + padding 正好贴住下栏内沿）。 */
  readonly maxFeetY: number;
}

/** 某脚盒在桥面上允许的脚底 y 安全带（只按竖直方向；横向由桥面格/桥端决定）。 */
export function bridgeFootBand(geometry: BridgeGeometry, foot: FootBox): BridgeFootBand {
  const pad = foot.padding ?? 0;
  return {
    minFeetY: geometry.deck.top + foot.height + pad,
    maxFeetY: geometry.deck.bottom - pad,
  };
}

/** 脚盒（含 padding）是否压进矩形（边界相接不算压入）。 */
export function footBoxIntersectsRect(
  feet: { readonly x: number; readonly y: number },
  foot: FootBox,
  rect: FootBlockerRect,
): boolean {
  const pad = foot.padding ?? 0;
  const half = foot.width / 2;
  const left = feet.x - half - pad;
  const right = feet.x + half + pad;
  const top = feet.y - foot.height - pad;
  const bottom = feet.y + pad;
  return right > rect.left && left < rect.right && bottom > rect.top && top < rect.bottom;
}

/* ------------------------------------------------------------------ *
 * 半桥两种静态视觉档
 * ------------------------------------------------------------------ */

export interface BridgeVisualStateOptions {
  readonly loweredAlpha?: number;
  readonly loweredSinkPx?: number;
  readonly raisedAlpha?: number;
  readonly raisedSinkPx?: number;
}

export const DEFAULT_BRIDGE_VISUAL_STATE = {
  loweredAlpha: 0.22,
  loweredSinkPx: 34,
  raisedAlpha: 1,
  raisedSinkPx: 0,
} as const;

export interface BridgeVisualState {
  readonly raised: boolean;
  readonly alpha: number;
  readonly sinkPx: number;
  readonly bright: boolean;
}

/** 半桥升起/下沉两档的唯一视觉真值（构造默认、读档落位、减弱动效终态共用）。 */
export function bridgeVisualState(
  raised: boolean,
  options: BridgeVisualStateOptions = {},
): BridgeVisualState {
  const loweredAlpha = options.loweredAlpha ?? DEFAULT_BRIDGE_VISUAL_STATE.loweredAlpha;
  const loweredSinkPx = options.loweredSinkPx ?? DEFAULT_BRIDGE_VISUAL_STATE.loweredSinkPx;
  const raisedAlpha = options.raisedAlpha ?? DEFAULT_BRIDGE_VISUAL_STATE.raisedAlpha;
  const raisedSinkPx = options.raisedSinkPx ?? DEFAULT_BRIDGE_VISUAL_STATE.raisedSinkPx;
  return raised
    ? { raised: true, alpha: raisedAlpha, sinkPx: raisedSinkPx, bright: true }
    : { raised: false, alpha: loweredAlpha, sinkPx: loweredSinkPx, bright: false };
}

/** 世界像素点 → 格坐标辅助（供桥/门几何与测试使用）。 */
export function gateTileCenterWorld(
  tile: TilePoint,
  tileSize: number,
  origin: { readonly x: number; readonly y: number } = { x: 0, y: 0 },
): MapPoint {
  return {
    x: origin.x + (tile[0] + 0.5) * tileSize,
    y: origin.y + (tile[1] + 0.5) * tileSize,
  };
}
