import type { MapPoint, RoomDef } from '../map/types';
import { KUNNING_LION_COUNT, KUNNING_LION_TARGET } from '../map/core/kunning-puzzle';
import { KUNNING_POINTS, KUNNING_TERRAIN } from '../map/rooms/ch01-kunning';

/**
 * 坤宁宫「四狮引泉」水系纯几何（2026-12-30 UX 返工：4 狮朝池喷水、消灭外圈回字管框与井盖石钵）。
 *
 * 布局：前庭东西两块海棠莲池夹南北向汉白玉御桥（`cols 31–33`）；
 * 四狮位于北岸两隅 `[29,37]`、`[35,37]` 与南岸两隅 `[35,51]`、`[29,51]`（`KUNNING_POINTS.lions`）。
 * 正解方向读 `KUNNING_LION_TARGET`（`[2,2,0,0]`：NW/NE 朝南、SE/SW 朝北）：
 * - 每尊狮对应一条正前方直行浅石砌导水槽（`start` → `end` 全在池外干岸 `t` 上，≤1 格，不拐弯、不跨御桥）；
 * - 对齐且落位（`aligned && settled`）后，狮嘴抛物线水弧越过短槽恰好落入 `poolPoint`
 *   （`poolPoint` 落在对应莲池水面 `w` 格内部：NW/SW 入西池、NE/SE 入东池），槽内亮水、入池点起暖金白涟漪；
 * - 未对齐时狮嘴水弧落点在近处干岸（`KUNNING_SPRAY_DRY_REACH_PX`），落在青砖上溅白水花、石槽保持干；
 * - 旧版外圈 4 个石钵与绕池 `spillPaths` 长折线管网已彻底废弃：`bowls` / `spillPaths` 恒为空数组。
 */

/** 石狮视觉比例（`CiningLionVisual` 自带莲瓣石座，tileSize/96 缩放，固定 1）。 */
export const KUNNING_LION_VISUAL_SCALE = 1;

/** @deprecated 外圈石钵已取消，保留导出名向后兼容（恒为空数组）。 */
export const KUNNING_LION_BOWLS_TILE: readonly (readonly [number, number])[] = [];

/** 石砌导水槽岸端起点距狮座中心的距离（格；0.72×96 = 69.12px，自莲座外沿伸出，不埋进狮身）。 */
export const KUNNING_FEEDER_START_TILES = 0.72;
/** 导水槽靠池一端的岸唇终点距狮座中心距离（格；1.46×96 = 140.16px，停在干岸侧、恰好接池岸）。 */
export const KUNNING_FEEDER_BANK_END_TILES = 1.46;

/**
 * 狮嘴吐水起点距基座中心半径（96 尺度局部 px，与 `CiningLionVisual.spraySpoutRadius` 默认一致）。
 * 另：`KUNNING_WATER_OUTLET_OFFSET_TILES` 保留旧名，现指向短石槽岸端起点比例 `KUNNING_FEEDER_START_TILES`。
 */
export const KUNNING_WATER_OUTLET_OFFSET_TILES = KUNNING_FEEDER_START_TILES;
export const KUNNING_SPOUT_START_PX = 54;
/** 正解落位时水弧沿朝向的水平投影距离（px；174px 落在 row 39 / row 49 水格内约 30px 深处）。 */
export const KUNNING_SPRAY_POOL_REACH_PX = 174;
/** 未对齐喷水横向（东西）沿朝向投影距离（px；130px 落在 `col 30/34` 干岸、不跨御桥 31–33 列）。 */
export const KUNNING_SPRAY_DRY_REACH_PX = 130;
/** 未对齐喷水南北向纵深投影距离（px；126px 使北向水弧落在鬃冠前干岸、南向未落位水弧也停在 row 38 岸砖不提前入池）。 */
export const KUNNING_SPRAY_DRY_REACH_Y_PX = 126;
/** 未对齐水弧落点附加下落偏移（px，默认 0）。 */
export const KUNNING_SPRAY_GROUND_DROP_PX = 0;

/** 水渠映射常量（保留向后兼容；新导水槽一一对应狮 i → 池岸口 i）。 */
export const KUNNING_WATERWORKS_LINKS: readonly number[] = [0, 1, 2, 3];

/**
 * 东西两块海棠莲池水域格范围（闭区间列/行号，供导水终点、涟漪与测试共用同一契约）。
 * 御桥 `cols 31–33` 位于两池之间，不属于水域。
 */
export const KUNNING_LOTUS_POND_TILE_RECTS = [
  { minCol: 27, maxCol: 30, minRow: 39, maxRow: 49 },
  { minCol: 34, maxCol: 37, minRow: 39, maxRow: 49 },
] as const;

export interface KunningFeederChannel {
  readonly lionIndex: number;
  /** 正解朝向（直接取 `KUNNING_LION_TARGET[lionIndex]`，0 北 / 1 东 / 2 南 / 3 西）。 */
  readonly dir: number;
  /** 对应莲池下标：0 = 西/左池（NW、SW），1 = 东/右池（NE、SE）。 */
  readonly pondIndex: number;
  /** 石砌浅槽岸端起点（世界像素，干岸 `t`）。 */
  readonly start: MapPoint;
  /** 石砌浅槽靠池岸唇终点（世界像素，干岸 `t` 侧池沿前）。 */
  readonly end: MapPoint;
  /** 正解水弧入池落水点（世界像素，落在 `pondIndex` 对应池水面 `w` 格内部）。 */
  readonly poolPoint: MapPoint;
  /** 石槽实体覆盖的网格 `[col, row]`（全部干岸格，不含狮座格、御桥格、墙格、水格）。 */
  readonly cells: readonly (readonly [number, number])[];
}

export interface KunningWaterworksLayout {
  /** 四狮基座中心（世界像素）。 */
  readonly bases: readonly MapPoint[];
  /** 四狮正解入池落水点（= `feeders[i].poolPoint`）。 */
  readonly inlets: readonly MapPoint[];
  /** 四条浅石槽岸端起点（= `feeders[i].start`）。 */
  readonly outlets: readonly MapPoint[];
  /** 已废弃：恒为空数组（不再画灰圆盘石钵）。 */
  readonly bowls: readonly MapPoint[];
  /** 已废弃：恒为空数组（不再有绕外圈的回字溢流折线）。 */
  readonly spillPaths: readonly (readonly MapPoint[])[];
  /** 每块莲池水面的世界像素矩形（西池在前、东池在后）。 */
  readonly pondRects: readonly {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  }[];
  readonly links: readonly number[];
  /** 4 条正前方直行短接水石槽计划。 */
  readonly feeders: readonly KunningFeederChannel[];
}

/** 朝向编号 → 单位向量（0 北 / 1 东 / 2 南 / 3 西，其余非整数按四舍五入取整到 0..3）。 */
export function kunningHeadingVector(direction: number): MapPoint {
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

/** 连续格坐标落在哪块莲池矩形内（-1 表示不在任何莲池矩形内；纯几何，不查 TERRAIN）。 */
export function pondRectIndexAt(xTile: number, yTile: number): number {
  for (let i = 0; i < KUNNING_LOTUS_POND_TILE_RECTS.length; i += 1) {
    const r = KUNNING_LOTUS_POND_TILE_RECTS[i]!;
    if (xTile >= r.minCol && xTile <= r.maxCol + 1 && yTile >= r.minRow && yTile <= r.maxRow + 1) return i;
  }
  return -1;
}

/**
 * 世界像素点是否真正落在莲池水面 `w` 格内（既在 `KUNNING_LOTUS_POND_TILE_RECTS` 契约矩形内，
 * 又满足 `KUNNING_TERRAIN[row][col] === 'w'`）。返回所属池下标（0 西 / 1 东）或 -1。
 */
export function lotusPondWaterIndexAt(point: MapPoint, tileSize = 96): number {
  const xT = point.x / tileSize;
  const yT = point.y / tileSize;
  const rectIdx = pondRectIndexAt(xT, yT);
  if (rectIdx < 0) return -1;
  const col = Math.floor(xT);
  const row = Math.floor(yT);
  if (KUNNING_TERRAIN[row]?.[col] !== 'w') return -1;
  // 注意：御桥 cols 31–33 不在 minCol..maxCol 区间内，无需额外排除；仅当矩形贴桥沿时额外防御
  const r = KUNNING_LOTUS_POND_TILE_RECTS[rectIdx]!;
  if (col < r.minCol || col > r.maxCol || row < r.minRow || row > r.maxRow) return -1;
  return rectIdx;
}

/** 某狮在某个朝向角（`0` 北、`1` 东、`2` 南、`3` 西，支持小数插值角）下非对齐/对齐水弧落点（世界像素）。 */
export function kunningSprayLandingWorld(
  base: MapPoint,
  directionUnits: number,
  flowing: boolean,
  poolDir: number = KUNNING_LION_TARGET[0] ?? 2,
): MapPoint {
  const theta = (directionUnits * Math.PI) / 2;
  const hx = Math.sin(theta);
  const hy = -Math.cos(theta);
  if (flowing) {
    return { x: base.x + hx * KUNNING_SPRAY_POOL_REACH_PX, y: base.y + hy * KUNNING_SPRAY_POOL_REACH_PX };
  }
  const poolDirY = poolDir === 2 ? 1 : poolDir === 0 ? -1 : 0;
  const towardPool = hy * poolDirY;
  const localY = towardPool > 0
    ? Math.max(-120, Math.min(120, hy * 172)) + KUNNING_SPRAY_GROUND_DROP_PX
    : hy * 172 + KUNNING_SPRAY_GROUND_DROP_PX;
  return {
    x: base.x + hx * KUNNING_SPRAY_DRY_REACH_PX,
    y: base.y + localY,
  };
}

/** 构建 4 条正前方直行短接水石槽计划（纯函数，方向一律取 `KUNNING_LION_TARGET`）。 */
export function kunningFeederChannels(room: RoomDef, tileSize = room.tileSize): KunningFeederChannel[] {
  const out: KunningFeederChannel[] = [];
  for (let i = 0; i < KUNNING_LION_COUNT; i += 1) {
    const cell = KUNNING_POINTS.lions[i] ?? KUNNING_POINTS.frontPoolCenter;
    const base = {
      x: room.origin.x + cell[0] * tileSize + tileSize / 2,
      y: room.origin.y + cell[1] * tileSize + tileSize / 2,
    };
    const dir = KUNNING_LION_TARGET[i] ?? 0;
    const h = kunningHeadingVector(dir);
    const start = {
      x: base.x + h.x * tileSize * KUNNING_FEEDER_START_TILES,
      y: base.y + h.y * tileSize * KUNNING_FEEDER_START_TILES,
    };
    const end = {
      x: base.x + h.x * tileSize * KUNNING_FEEDER_BANK_END_TILES,
      y: base.y + h.y * tileSize * KUNNING_FEEDER_BANK_END_TILES,
    };
    const poolPoint = {
      x: base.x + h.x * KUNNING_SPRAY_POOL_REACH_PX,
      y: base.y + h.y * KUNNING_SPRAY_POOL_REACH_PX,
    };
    const pondIndex = lotusPondWaterIndexAt(poolPoint, tileSize);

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

/** 构建四狮引泉水系几何（纯函数，确定性：同 room/tileSize 恒返回相同结构；bowls/spillPaths 恒空）。 */
export function kunningWaterworksLayout(room: RoomDef, tileSize = room.tileSize): KunningWaterworksLayout {
  const feeders = kunningFeederChannels(room, tileSize);
  return {
    bases: feeders.map((f) => ({
      x: room.origin.x + (KUNNING_POINTS.lions[f.lionIndex]?.[0] ?? 0) * tileSize + tileSize / 2,
      y: room.origin.y + (KUNNING_POINTS.lions[f.lionIndex]?.[1] ?? 0) * tileSize + tileSize / 2,
    })),
    inlets: feeders.map((f) => f.poolPoint),
    outlets: feeders.map((f) => f.start),
    bowls: [],
    pondRects: KUNNING_LOTUS_POND_TILE_RECTS.map((r) => ({
      x: r.minCol * tileSize + room.origin.x,
      y: r.minRow * tileSize + room.origin.y,
      width: (r.maxCol - r.minCol + 1) * tileSize,
      height: (r.maxRow - r.minRow + 1) * tileSize,
    })),
    spillPaths: [],
    links: [...KUNNING_WATERWORKS_LINKS],
    feeders,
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

/** 沿一条折线按弧长比例 `u∈[0,1]` 取样（纯函数，保留导出向后兼容）。 */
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
