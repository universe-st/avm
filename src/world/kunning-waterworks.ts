/**
 * 坤宁宫「四狮引泉」水系纯几何（薄配置包装：通用构建器在
 * `src/explore/features/puzzles/waterway-geometry.ts`）。
 *
 * 布局：前庭东西两块海棠莲池夹南北向汉白玉御桥（`cols 31–33`）；
 * 四狮位于北岸两隅 `[29,37]`、`[35,37]` 与南岸两隅 `[35,51]`、`[29,51]`（`KUNNING_POINTS.lions`）。
 * 正解方向读 `KUNNING_LION_TARGET`（`[2,2,0,0]`：NW/NE 朝南、SE/SW 朝北）：
 * - 每尊狮对应一条正前方直行浅石砌导水槽（`start` → `end` 全在池外干岸 `t` 上，≤1 格，不拐弯、不跨御桥）；
 * - 对齐且落位（`aligned && settled`）后，狮嘴抛物线水弧越过短槽恰好落入 `poolPoint`；
 * - 旧版外圈 4 个石钵与绕池 `spillPaths` 长折线管网已废弃：`bowls` / `spillPaths` 恒为空数组；
 * - 通用 `buildDirectWaterwayLayout` 用 `mode:'direct'` + 本文件常量即可复现全部输出字段。
 */
import type { MapPoint, RoomDef } from '../map/types';
import { KUNNING_LION_COUNT, KUNNING_LION_TARGET } from '../map/core/kunning-puzzle';
import { KUNNING_POINTS, KUNNING_TERRAIN } from '../map/rooms/ch01-kunning';
import {
  buildDirectWaterwayLayout,
  buildFeederChannels,
  distancePointToSegment,
  headingVector,
  pondRectIndexAt as genericPondRectIndexAt,
  pondWaterIndexAt,
  samplePolyline,
  tilePointToWorld,
  type DirectWaterwayInput,
  type DirectWaterwayLayout,
  type FeederChannel,
  type PondTileRect,
} from '../explore/features/puzzles/waterway-geometry';

export { distancePointToSegment, samplePolyline, tilePointToWorld };

/** 石狮视觉比例（`CiningLionVisual` 自带莲瓣石座，tileSize/96 缩放，固定 1）。 */
export const KUNNING_LION_VISUAL_SCALE = 1;

/**
 * 石狮美术放大倍率（层级修正，C1）：原石座 150 设计 px 比花缸 272×248 / 香炉 288×300 / 瑞鹤 224×304 都小，
 * 香炉瑞鹤甚至高过主角（约 170 高）。运行时把石座 150 → 200 设计 px、狮身图集等比 ×(200/150)=4/3。
 * 碰撞仍 1 格（ASCII 不动）；四狮格位 `[29,37] [35,37] [35,51] [29,51]` 不变。
 */
export const KUNNING_LION_SCALE = 4 / 3;
/** 放大后的石座显示边长（设计 px）= 150 × 4/3 = 200；半径 100 不盖御桥 cols 31–33、不压莲池 rows 39–49。 */
export const KUNNING_LION_PEDESTAL_SIZE = 150 * KUNNING_LION_SCALE;

/** @deprecated 外圈石钵已取消，保留导出名向后兼容（恒为空数组）。 */
export const KUNNING_LION_BOWLS_TILE: readonly (readonly [number, number])[] = [];

/**
 * 石砌导水槽岸端起点距狮座中心的距离（格；1.13×96 = 108.48px）。
 * 石座放大到半径 100 设计 px 后，旧值 0.72 格（69.12px）会被埋进狮身，改为落在底座外沿之外 ≥8px。
 */
export const KUNNING_FEEDER_START_TILES = 1.13;
/** 导水槽靠池一端的岸唇终点距狮座中心距离（格；1.46×96 = 140.16px，停在干岸侧、恰好接池岸）。 */
export const KUNNING_FEEDER_BANK_END_TILES = 1.46;

/**
 * 放大后狮嘴吐水起点距基座中心的水平半径（设计 px）= 96 尺度 54px × `KUNNING_LION_SCALE`。
 * 运行时由 `LionVisual` 按 `lionScale` 从 96 尺度默认值换算，这里只把换算结果写成可核对的常量。
 * 另：`KUNNING_WATER_OUTLET_OFFSET_TILES` 保留旧名，现指向短石槽岸端起点比例 `KUNNING_FEEDER_START_TILES`。
 */
export const KUNNING_WATER_OUTLET_OFFSET_TILES = KUNNING_FEEDER_START_TILES;
export const KUNNING_SPOUT_START_PX = 54 * KUNNING_LION_SCALE;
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
export const KUNNING_LOTUS_POND_TILE_RECTS: readonly PondTileRect[] = [
  { minCol: 27, maxCol: 30, minRow: 39, maxRow: 49 },
  { minCol: 34, maxCol: 37, minRow: 39, maxRow: 49 },
] as const;

export type KunningFeederChannel = FeederChannel;
export type KunningWaterworksLayout = DirectWaterwayLayout;

/** 朝向编号 → 单位向量（0 北 / 1 东 / 2 南 / 3 西，其余非整数按四舍五入取整到 0..3）。 */
export function kunningHeadingVector(direction: number): MapPoint {
  return headingVector(direction);
}

/** 连续格坐标落在哪块莲池矩形内（-1 表示不在任何莲池矩形内；纯几何，不查 TERRAIN）。 */
export function pondRectIndexAt(xTile: number, yTile: number): number {
  return genericPondRectIndexAt(xTile, yTile, KUNNING_LOTUS_POND_TILE_RECTS);
}

/**
 * 世界像素点是否真正落在莲池水面 `w` 格内（既在 `KUNNING_LOTUS_POND_TILE_RECTS` 契约矩形内，
 * 又满足 `KUNNING_TERRAIN[row][col] === 'w'`）。返回所属池下标（0 西 / 1 东）或 -1。
 */
export function lotusPondWaterIndexAt(point: MapPoint, tileSize = 96): number {
  return pondWaterIndexAt(point, tileSize, KUNNING_LOTUS_POND_TILE_RECTS, (col, row) =>
    KUNNING_TERRAIN[row]?.[col] === 'w',
  );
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
  // 历史落点公式：朝池方向截到 ±120，纵深按 172px 投影（与 126px 配置常量分开保留，行为不变）。
  const localY = towardPool > 0
    ? Math.max(-120, Math.min(120, hy * 172)) + KUNNING_SPRAY_GROUND_DROP_PX
    : hy * 172 + KUNNING_SPRAY_GROUND_DROP_PX;
  return {
    x: base.x + hx * KUNNING_SPRAY_DRY_REACH_PX,
    y: base.y + localY,
  };
}

/** 坤宁宫直入池配置（通用构建器的薄配置包装）。 */
function kunningDirectWaterwayInput(room: RoomDef, tileSize: number): DirectWaterwayInput {
  return {
    lionCells: KUNNING_POINTS.lions,
    target: KUNNING_LION_TARGET,
    tileSize,
    origin: room.origin,
    fallbackCell: KUNNING_POINTS.frontPoolCenter,
    feederStartTiles: KUNNING_FEEDER_START_TILES,
    feederBankEndTiles: KUNNING_FEEDER_BANK_END_TILES,
    sprayPoolReachPx: KUNNING_SPRAY_POOL_REACH_PX,
    pondRects: KUNNING_LOTUS_POND_TILE_RECTS,
    waterAt: (col, row) => KUNNING_TERRAIN[row]?.[col] === 'w',
    links: KUNNING_WATERWORKS_LINKS,
    bowls: [],
    spillPaths: [],
  };
}

/** 构建 4 条正前方直行短接水石槽计划（纯函数，方向一律取 `KUNNING_LION_TARGET`）。 */
export function kunningFeederChannels(room: RoomDef, tileSize = room.tileSize): KunningFeederChannel[] {
  return buildFeederChannels(kunningDirectWaterwayInput(room, tileSize));
}

/** 构建四狮引泉水系几何（纯函数，确定性：同 room/tileSize 恒返回相同结构；bowls/spillPaths 恒空）。 */
export function kunningWaterworksLayout(room: RoomDef, tileSize = room.tileSize): KunningWaterworksLayout {
  // 显式按 KUNNING_LION_COUNT 取前 N 项，保持与旧实现完全相同的输出形状。
  return buildDirectWaterwayLayout({
    ...kunningDirectWaterwayInput(room, tileSize),
    lionCells: Array.from({ length: KUNNING_LION_COUNT }, (_, index) =>
      KUNNING_POINTS.lions[index] ?? KUNNING_POINTS.frontPoolCenter,
    ),
    target: Array.from({ length: KUNNING_LION_COUNT }, (_, index) => KUNNING_LION_TARGET[index] ?? 0),
  });
}
