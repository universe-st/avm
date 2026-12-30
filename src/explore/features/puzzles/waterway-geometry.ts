/**
 * 通用石狮水系/槽位纯几何（无 Phaser、无地图数据）。
 *
 * 两套布局都由同一份配置结构推导：
 * - `ring`：慈宁宫环形接龙——出口槽 i → 下一尊入口（依次流过四段长槽与四个石钵），
 *   槽体可由地图给的点位/格子覆盖（如 C1 的 `waterworks`）；
 * - `direct`：坤宁宫直入池——每尊正前方一条短石槽 + 入池点，bowls / spillPaths 可为空，
 *   莲池矩形与水域判定由配置给。
 */
import type { MapPoint } from '../../../map/types';

/* ------------------------------------------------------------------ *
 * 基础几何
 * ------------------------------------------------------------------ */

/** 朝向编号 → 单位向量（0 北 / 1 东 / 2 南 / 3 西）。 */
export function headingVector(direction: number): MapPoint {
  const d = ((Math.round(direction) % 4) + 4) % 4;
  switch (d) {
    case 0:
      return { x: 0, y: -1 };
    case 1:
      return { x: 1, y: 0 };
    case 2:
      return { x: 0, y: 1 };
    default:
      return { x: -1, y: 0 };
  }
}

export function tilePointToWorld(xTile: number, yTile: number, tile: number): MapPoint {
  return { x: xTile * tile, y: yTile * tile };
}

/** 格中心的世界坐标（带地图原点偏移；与 `tileCenter()` 同口径）。 */
export function tileCenterWorld(
  col: number,
  row: number,
  tileSize: number,
  origin: { readonly x: number; readonly y: number } = { x: 0, y: 0 },
): MapPoint {
  return {
    x: origin.x + (col + 0.5) * tileSize,
    y: origin.y + (row + 0.5) * tileSize,
  };
}

/** 离石狮基座最近的一端是槽的起点（石狮出口），另一端是入口/石钵。 */
export function lionChannelEnds(base: MapPoint, first: MapPoint, last: MapPoint): [MapPoint, MapPoint] {
  const distance = (p: MapPoint): number => Math.hypot(p.x - base.x, p.y - base.y);
  return distance(first) <= distance(last) ? [first, last] : [last, first];
}

/** 点到线段的距离（纯函数）。 */
export function distancePointToSegment(point: MapPoint, a: MapPoint, b: MapPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-9) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lenSq));
  return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t));
}

/** 沿一条折线按弧长比例 `u∈[0,1]` 取样（纯函数）。 */
export function samplePolyline(path: readonly MapPoint[], u: number): MapPoint {
  if (path.length === 0) return { x: 0, y: 0 };
  if (path.length === 1) return path[0]!;
  let total = 0;
  const lengths: number[] = [];
  for (let i = 1; i < path.length; i += 1) {
    const d = Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.y - path[i - 1]!.y);
    lengths.push(d);
    total += d;
  }
  if (total <= 1e-6) return path[0]!;
  let target = Math.max(0, Math.min(1, u)) * total;
  for (let i = 0; i < lengths.length; i += 1) {
    if (target <= lengths[i]! || i === lengths.length - 1) {
      const a = path[i]!;
      const b = path[i + 1]!;
      const k = lengths[i]! > 1e-6 ? Math.max(0, Math.min(1, target / lengths[i]!)) : 0;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    target -= lengths[i]!;
  }
  return path[path.length - 1]!;
}

/* ------------------------------------------------------------------ *
 * 莲池矩形 / 水格判定
 * ------------------------------------------------------------------ */

/** 莲池水域格范围（闭区间列/行号）。 */
export interface PondTileRect {
  readonly minCol: number;
  readonly maxCol: number;
  readonly minRow: number;
  readonly maxRow: number;
}

export interface PondWorldRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** 连续格坐标落在哪块莲池矩形内（-1 表示不在任何矩形内；纯几何，不查地形）。 */
export function pondRectIndexAt(
  xTile: number,
  yTile: number,
  rects: readonly PondTileRect[],
): number {
  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i]!;
    if (xTile >= r.minCol && xTile <= r.maxCol + 1 && yTile >= r.minRow && yTile <= r.maxRow + 1) return i;
  }
  return -1;
}

/**
 * 世界像素点是否真正落在某莲池水面格内（既在契约矩形内，又满足可选的 `waterAt` 水格判定）。
 * 返回所属池下标或 -1。
 */
export function pondWaterIndexAt(
  point: MapPoint,
  tileSize: number,
  rects: readonly PondTileRect[],
  waterAt?: (col: number, row: number) => boolean,
): number {
  const xT = point.x / tileSize;
  const yT = point.y / tileSize;
  const rectIdx = pondRectIndexAt(xT, yT, rects);
  if (rectIdx < 0) return -1;
  const col = Math.floor(xT);
  const row = Math.floor(yT);
  if (waterAt && !waterAt(col, row)) return -1;
  const r = rects[rectIdx]!;
  if (col < r.minCol || col > r.maxCol || row < r.minRow || row > r.maxRow) return -1;
  return rectIdx;
}

/* ------------------------------------------------------------------ *
 * 喷水弧落点
 * ------------------------------------------------------------------ */

export interface SprayLandingOptions {
  /** 正解朝向（0 北 / 2 南，决定目标池在狮座哪一侧；缺省 2 南）。 */
  readonly poolDir?: number;
  /** 对齐落位后水弧落水距离（px；默认 174）。 */
  readonly poolReachPx?: number;
  /** 未对齐水弧横向（东西）投影距离（px；默认 130）。 */
  readonly dryReachPx?: number;
  /** 未对齐水弧南北纵深投影距离（px；默认 172）。 */
  readonly dryReachYPx?: number;
  /** 朝池方向未对齐水弧的最大纵深（px；默认 120）。 */
  readonly dryTowardPoolMaxPx?: number;
  /** 未对齐水弧落点附加下落偏移（px；默认 0）。 */
  readonly groundDropPx?: number;
}

export const DEFAULT_SPRAY_LANDING: Required<SprayLandingOptions> = {
  poolDir: 2,
  poolReachPx: 174,
  dryReachPx: 130,
  dryReachYPx: 172,
  dryTowardPoolMaxPx: 120,
  groundDropPx: 0,
};

/** 某狮在某个朝向角（0 北、1 东、2 南、3 西，支持小数插值角）下非对齐/对齐水弧落点（世界像素）。 */
export function sprayLandingWorld(
  base: MapPoint,
  directionUnits: number,
  flowing: boolean,
  options: SprayLandingOptions = {},
): MapPoint {
  const poolDir = options.poolDir ?? DEFAULT_SPRAY_LANDING.poolDir;
  const poolReachPx = options.poolReachPx ?? DEFAULT_SPRAY_LANDING.poolReachPx;
  const dryReachPx = options.dryReachPx ?? DEFAULT_SPRAY_LANDING.dryReachPx;
  const dryReachYPx = options.dryReachYPx ?? DEFAULT_SPRAY_LANDING.dryReachYPx;
  const towardMax = options.dryTowardPoolMaxPx ?? DEFAULT_SPRAY_LANDING.dryTowardPoolMaxPx;
  const groundDropPx = options.groundDropPx ?? DEFAULT_SPRAY_LANDING.groundDropPx;
  const theta = (directionUnits * Math.PI) / 2;
  const hx = Math.sin(theta);
  const hy = -Math.cos(theta);
  if (flowing) {
    return { x: base.x + hx * poolReachPx, y: base.y + hy * poolReachPx };
  }
  const poolDirY = poolDir === 2 ? 1 : poolDir === 0 ? -1 : 0;
  const towardPool = hy * poolDirY;
  const localY = towardPool > 0
    ? Math.max(-towardMax, Math.min(towardMax, hy * dryReachYPx)) + groundDropPx
    : hy * dryReachYPx + groundDropPx;
  return {
    x: base.x + hx * dryReachPx,
    y: base.y + localY,
  };
}

/* ------------------------------------------------------------------ *
 * 直入池布局（短石槽 feeders）
 * ------------------------------------------------------------------ */

export interface FeederChannel {
  readonly lionIndex: number;
  /** 正解朝向（0 北 / 1 东 / 2 南 / 3 西）。 */
  readonly dir: number;
  /** 对应莲池下标：-1 = 入池点不在任何配置的莲池内。 */
  readonly pondIndex: number;
  /** 石砌浅槽岸端起点（世界像素）。 */
  readonly start: MapPoint;
  /** 石砌浅槽靠池岸唇终点（世界像素）。 */
  readonly end: MapPoint;
  /** 正解水弧入池落水点（世界像素）。 */
  readonly poolPoint: MapPoint;
  /** 石槽实体覆盖的网格 `[col, row]`。 */
  readonly cells: readonly (readonly [number, number])[];
}

export interface DirectWaterwayInput {
  /** 每尊石狮的格坐标（按顺序对应 target）。 */
  readonly lionCells: readonly (readonly [number, number])[];
  /** 每尊的正解朝向（0 北 / 1 东 / 2 南 / 3 西）。 */
  readonly target: readonly number[];
  readonly tileSize: number;
  readonly origin?: { readonly x: number; readonly y: number };
  /** 缺项时的回落格（地图主池中心）。 */
  readonly fallbackCell?: readonly [number, number];
  readonly feederStartTiles?: number;
  readonly feederBankEndTiles?: number;
  readonly sprayPoolReachPx?: number;
  readonly pondRects?: readonly PondTileRect[];
  /** 可选的格级水域判定（如地形 `'w'`）。 */
  readonly waterAt?: (col: number, row: number) => boolean;
  readonly links?: readonly number[];
  readonly bowls?: readonly MapPoint[];
  readonly spillPaths?: readonly (readonly MapPoint[])[];
}

export interface DirectWaterwayLayout {
  readonly bases: readonly MapPoint[];
  readonly inlets: readonly MapPoint[];
  readonly outlets: readonly MapPoint[];
  readonly bowls: readonly MapPoint[];
  readonly spillPaths: readonly (readonly MapPoint[])[];
  readonly pondRects: readonly PondWorldRect[];
  readonly links: readonly number[];
  readonly feeders: readonly FeederChannel[];
}

export const DEFAULT_FEEDER_GEOMETRY = {
  feederStartTiles: 0.72,
  feederBankEndTiles: 1.46,
  sprayPoolReachPx: 174,
} as const;

/** 构建每尊石狮正前方直行短接水石槽计划（纯函数）。 */
export function buildFeederChannels(input: DirectWaterwayInput): FeederChannel[] {
  const tileSize = input.tileSize;
  const origin = input.origin ?? { x: 0, y: 0 };
  const rects = input.pondRects ?? [];
  const startTiles = input.feederStartTiles ?? DEFAULT_FEEDER_GEOMETRY.feederStartTiles;
  const bankEndTiles = input.feederBankEndTiles ?? DEFAULT_FEEDER_GEOMETRY.feederBankEndTiles;
  const poolReachPx = input.sprayPoolReachPx ?? DEFAULT_FEEDER_GEOMETRY.sprayPoolReachPx;
  const out: FeederChannel[] = [];
  for (let i = 0; i < input.lionCells.length; i += 1) {
    const cell = input.lionCells[i] ?? input.fallbackCell ?? [0, 0];
    const base = {
      x: origin.x + cell[0] * tileSize + tileSize / 2,
      y: origin.y + cell[1] * tileSize + tileSize / 2,
    };
    const dir = input.target[i] ?? 0;
    const h = headingVector(dir);
    const start = {
      x: base.x + h.x * tileSize * startTiles,
      y: base.y + h.y * tileSize * startTiles,
    };
    const end = {
      x: base.x + h.x * tileSize * bankEndTiles,
      y: base.y + h.y * tileSize * bankEndTiles,
    };
    const poolPoint = {
      x: base.x + h.x * poolReachPx,
      y: base.y + h.y * poolReachPx,
    };
    const pondIndex = rects.length === 0
      ? -1
      : pondWaterIndexAt(poolPoint, tileSize, rects, input.waterAt);

    const minCol = Math.floor(Math.min(start.x, end.x) / tileSize);
    const maxCol = Math.floor((Math.max(start.x, end.x) - 1e-6) / tileSize);
    const minRow = Math.floor(Math.min(start.y, end.y) / tileSize);
    const maxRow = Math.floor((Math.max(start.y, end.y) - 1e-6) / tileSize);
    const cells: [number, number][] = [];
    for (let r = minRow; r <= maxRow; r += 1) {
      for (let c = minCol; c <= maxCol; c += 1) cells.push([c, r]);
    }
    out.push({ lionIndex: i, dir, pondIndex, start, end, poolPoint, cells });
  }
  return out;
}

/** 构建直入池水系几何（确定性；bowls/spillPaths 默认为空，links 默认一狮一槽 i→i）。 */
export function buildDirectWaterwayLayout(input: DirectWaterwayInput): DirectWaterwayLayout {
  const tileSize = input.tileSize;
  const origin = input.origin ?? { x: 0, y: 0 };
  const feeders = buildFeederChannels(input);
  const rects = input.pondRects ?? [];
  return {
    bases: feeders.map((f) => {
      const cell = input.lionCells[f.lionIndex] ?? input.fallbackCell ?? [0, 0];
      return {
        x: origin.x + cell[0] * tileSize + tileSize / 2,
        y: origin.y + cell[1] * tileSize + tileSize / 2,
      };
    }),
    inlets: feeders.map((f) => f.poolPoint),
    outlets: feeders.map((f) => f.start),
    bowls: [...(input.bowls ?? [])],
    spillPaths: [...(input.spillPaths ?? [])],
    pondRects: rects.map((r) => ({
      x: r.minCol * tileSize + origin.x,
      y: r.minRow * tileSize + origin.y,
      width: (r.maxCol - r.minCol + 1) * tileSize,
      height: (r.maxRow - r.minRow + 1) * tileSize,
    })),
    links: input.links ? [...input.links] : feeders.map((_, index) => index),
    feeders,
  };
}

/* ------------------------------------------------------------------ *
 * 环形接龙布局（长槽 + 石钵）
 * ------------------------------------------------------------------ */

export interface WaterworkSource {
  readonly from: number;
  readonly to: number;
  readonly tiles: readonly (readonly [number, number])[];
}

export interface RingWaterwayInput {
  /** 每尊石狮基座中心（世界像素）。 */
  readonly bases: readonly MapPoint[];
  /** 每尊的正解朝向。 */
  readonly target: readonly number[];
  readonly tileSize: number;
  readonly origin?: { readonly x: number; readonly y: number };
  /** 出口距基座中心的格数（默认 0.69）；石钵在上一尊正解方向反侧（默认 0.9 格）。 */
  readonly outletDistanceTiles?: number;
  readonly bowlOffsetTiles?: number;
  /** 可选：地图给定的长槽格子（从上一尊槽尾到下一尊石钵），覆盖自动推导的出口/石钵。 */
  readonly waterworks?: readonly WaterworkSource[];
  /** 每段水槽通往第几个石钵（缺省 i→(i+1)%N）。 */
  readonly links?: readonly number[];
  /** 可选：溢流折线（缺省空）。 */
  readonly spillPaths?: readonly (readonly MapPoint[])[];
}

export interface WaterChannel {
  readonly index: number;
  readonly from: number;
  readonly to: number;
  readonly start: MapPoint;
  readonly end: MapPoint;
}

export interface RingWaterwayLayout {
  readonly bases: readonly MapPoint[];
  readonly inlets: readonly MapPoint[];
  readonly outlets: readonly MapPoint[];
  readonly bowls: readonly MapPoint[];
  readonly spillPaths: readonly (readonly MapPoint[])[];
  readonly links: readonly number[];
  readonly channels: readonly WaterChannel[];
}

/** 构建环形接龙四段（N 段）水槽与石钵几何（确定性）。 */
export function buildRingWaterwayLayout(input: RingWaterwayInput): RingWaterwayLayout {
  const n = input.bases.length;
  const tileSize = input.tileSize;
  const origin = input.origin ?? { x: 0, y: 0 };
  const outletDist = input.outletDistanceTiles ?? 0.69;
  const bowlDist = input.bowlOffsetTiles ?? 0.9;
  const target = (index: number): number => input.target[index] ?? 0;
  const outlets: MapPoint[] = input.bases.map((base, index) => {
    const h = headingVector(target(index));
    return { x: base.x + h.x * tileSize * outletDist, y: base.y + h.y * tileSize * outletDist };
  });
  const bowls: MapPoint[] = input.bases.map((base, index) => {
    const prev = ((index - 1) % n + n) % n;
    const h = headingVector(target(prev));
    return { x: base.x - h.x * tileSize * bowlDist, y: base.y - h.y * tileSize * bowlDist };
  });
  const baseAt = (index: number): MapPoint | undefined => input.bases[index];
  for (const work of input.waterworks ?? []) {
    const first = work.tiles[0];
    const last = work.tiles[work.tiles.length - 1];
    const sourceBase = baseAt(work.from);
    if (!first || !last || !sourceBase || !baseAt(work.to)) continue;
    const firstWorld = tileCenterWorld(first[0], first[1], tileSize, origin);
    const lastWorld = tileCenterWorld(last[0], last[1], tileSize, origin);
    const [outlet, inlet] = lionChannelEnds(sourceBase, firstWorld, lastWorld);
    outlets[work.from] = outlet;
    bowls[work.to] = inlet;
  }
  const inlets = [...bowls];
  const links = input.links
    ? [...input.links]
    : Array.from({ length: n }, (_, index) => (index + 1) % n);
  const channels: WaterChannel[] = [];
  for (let i = 0; i < n; i += 1) {
    const to = links[i] ?? (i + 1) % n;
    const start = outlets[i]!;
    const end = bowls[to] ?? inlets[to] ?? bowls[0] ?? start;
    channels.push({ index: i, from: i, to, start, end });
  }
  return {
    bases: input.bases,
    inlets,
    outlets,
    bowls,
    spillPaths: [...(input.spillPaths ?? [])],
    links,
    channels,
  };
}
