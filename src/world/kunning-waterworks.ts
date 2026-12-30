import type { MapPoint, RoomDef } from '../map/types';
import { tileCenter } from '../map/core/room';
import { KUNNING_LION_TARGET, KUNNING_LION_COUNT } from '../map/core/kunning-puzzle';
import { KUNNING_POINTS } from '../map/rooms/ch01-kunning';
import type { CiningLionWaterLayout } from './cining-puzzles-art';

/**
 * 坤宁宫「四狮引泉」水系纯几何（2026-12-30 全面优化，取代旧 kunning-heart 心形水弧）。
 *
 * 结构：前庭东西两块海棠莲池夹一座南北向汉白玉御桥；四尊慈宁宫青石狮分立御桥北岸两隅与南岸两隅。
 * 每尊狮口对准自己的青石水渠入口方向（`KUNNING_LION_TARGET = [0,1,2,3]`，即北/东/南/西）后，
 * 口中水流注入石渠 → 流进渠末石莲盂（`bowls[i]`）→ 再经短导水沟溢入对应的莲池水面。
 * 全部点位、折线与安全距离均为纯函数可验证量，不含任何爱心曲线或程序画狮坐标。
 */

/** 石狮视觉比例（`CiningLionVisual` 自带莲瓣石座，tileSize/96 已按格宽缩放，固定 1）。 */
export const KUNNING_LION_VISUAL_SCALE = 1;

/** 四个石莲盂中心（连续格坐标：x=col+0.5 为该列中心，再乘以 tileSize 得世界像素）。 */
export const KUNNING_LION_BOWLS_TILE = [
  [29.5, 34.8],
  [38.6, 37.5],
  [35.5, 54.4],
  [26.4, 51.5],
] as const;

/** 石狮到导水石渠起点 `outlets[i]` 的距离（格），与慈宁宫 `CiningWaterways` 入口槽偏移一致。 */
export const KUNNING_WATER_OUTLET_OFFSET_TILES = 0.69;

/** 第 i 尊石狮的水渠通往第几个石钵（本设计一一对应：渠 i → 钵 i）。 */
export const KUNNING_WATERWORKS_LINKS: readonly number[] = [0, 1, 2, 3];

/**
 * 东西两块海棠莲池水域格范围（闭区间列/行号，供导水终点、涟漪与测试共用同一契约）。
 * 御桥 `cols 31–33` 位于两池之间，不属于水域。
 */
export const KUNNING_LOTUS_POND_TILE_RECTS = [
  { minCol: 27, maxCol: 30, minRow: 39, maxRow: 49 },
  { minCol: 34, maxCol: 37, minRow: 39, maxRow: 49 },
] as const;

/**
 * 四个石莲盂各自的溢流折线（连续格坐标点列：正交折线，末点跨入对应莲池水面约 0.2 格）。
 * 每一段都经过几何单测：不穿过任何石狮视觉基座安全圈、不跨御桥水面、中途拐点不落水。
 */
const SPILL_POINTS_TILE: readonly (readonly (readonly [number, number])[])[] = [
  // NW 钵（北岸）→ 绕西北狮西侧 → 从西池北岸入水
  [
    [29.5, 34.8],
    [28.5, 34.8],
    [28.5, 39.25],
  ],
  // NE 钵（row 37 东端）→ 向南折西绕开东北狮 → 从东池北岸入水
  [
    [38.6, 37.5],
    [38.6, 38.65],
    [36.5, 38.65],
    [36.5, 39.25],
  ],
  // SE 钵（南岸）→ 向东绕开东南狮到东岸 → 从东池东岸入水
  [
    [35.5, 54.4],
    [38.5, 54.4],
    [38.5, 48.5],
    [37.5, 48.5],
  ],
  // SW 钵（row 51 西端）→ 沿西池西岸北上 → 从西池西岸入水
  [
    [26.4, 51.5],
    [26.4, 45.5],
    [27.4, 45.5],
  ],
];

export interface KunningWaterworksLayout extends CiningLionWaterLayout {
  /** 每尊石狮水渠对应的莲池水面矩形（世界像素）。 */
  readonly pondRects: readonly {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  }[];
  /** 每个石钵到莲池的溢流正交折线（世界像素点列）。 */
  readonly spillPaths: readonly (readonly MapPoint[])[];
  /** 水渠映射：第 i 段渠流向 `bowls[links[i]]`。 */
  readonly links: readonly number[];
}

function headingVector(direction: number): MapPoint {
  switch (direction) {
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

/** 构建四狮引泉水系几何（纯函数，确定性：同 room.tileSize 恒返回相同结构）。 */
export function kunningWaterworksLayout(room: RoomDef, tileSize = room.tileSize): KunningWaterworksLayout {
  const bases: MapPoint[] = [];
  const outlets: MapPoint[] = [];
  const bowls: MapPoint[] = [];
  const spillPaths: (readonly MapPoint[])[] = [];

  for (let i = 0; i < KUNNING_LION_COUNT; i += 1) {
    const cell = KUNNING_POINTS.lions[i] ?? KUNNING_POINTS.frontPoolCenter;
    const base = tileCenter(room, cell[0], cell[1]);
    const heading = headingVector(KUNNING_LION_TARGET[i] ?? 0);
    bases.push(base);
    outlets.push({
      x: base.x + heading.x * tileSize * KUNNING_WATER_OUTLET_OFFSET_TILES,
      y: base.y + heading.y * tileSize * KUNNING_WATER_OUTLET_OFFSET_TILES,
    });
    const bowlTile = KUNNING_LION_BOWLS_TILE[i] ?? [29.5, 34.8];
    bowls.push(tilePointToWorld(bowlTile[0], bowlTile[1], tileSize));
    const path = (SPILL_POINTS_TILE[i] ?? []).map(([x, y]) => tilePointToWorld(x, y, tileSize));
    spillPaths.push(path);
  }

  return {
    bases: bases as unknown as CiningLionWaterLayout['bases'],
    inlets: bowls as unknown as CiningLionWaterLayout['inlets'],
    outlets: outlets as unknown as CiningLionWaterLayout['outlets'],
    bowls: bowls as unknown as CiningLionWaterLayout['bowls'],
    pondRects: KUNNING_LOTUS_POND_TILE_RECTS.map((r) => ({
      x: r.minCol * tileSize,
      y: r.minRow * tileSize,
      width: (r.maxCol - r.minCol + 1) * tileSize,
      height: (r.maxRow - r.minRow + 1) * tileSize,
    })),
    spillPaths,
    links: KUNNING_WATERWORKS_LINKS,
  };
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

/** 沿一条折线按弧长比例 `u∈[0,1]` 取样（纯函数，供流动水线亮段与测试使用）。 */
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
