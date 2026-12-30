/**
 * 慈宁宫地图数据包 · 房间与点位（真值来自 `src/map/rooms/ch01-cining.ts`）。
 *
 * `CINING_ROOM` 是机关全开的基准 RoomDef；运行期场景按状态用 `ciningRoom(state)`
 * 得到动态通行版本（门 / 半桥 / 双闩 / 北拱门）。本包原样再导出两者，不改旧行为。
 */
import {
  CINING_CHESTS,
  CINING_GATES,
  CINING_POINTS,
  CINING_PROPS,
  CINING_ROOM,
  CINING_TREES,
  CINING_WATERWORKS,
  CINING_ZONES,
  ciningRoom,
  type CiningChest,
  type CiningGateSets,
  type CiningPoints,
  type CiningProp,
  type CiningTree,
  type CiningWaterwork,
  type CiningZone,
} from '../../map/rooms/ch01-cining';
import { CINING_OBSERVE_TILES } from '../../story/ch01-cining-guide';
import type { MapPoint, RoomDef } from '../../map/types';

export const CINING_MAP_ROOM: RoomDef = CINING_ROOM;
export const CINING_ROOM_ID = CINING_ROOM.id;
export const CINING_TILE_SIZE = CINING_ROOM.tileSize;
export const CINING_ROOM_SIZE = CINING_ROOM.size;

export {
  CINING_ROOM,
  CINING_GATES,
  CINING_POINTS,
  CINING_TREES,
  CINING_WATERWORKS,
  CINING_ZONES,
  CINING_PROPS,
  CINING_CHESTS,
  ciningRoom,
};
export type { CiningChest, CiningGateSets, CiningPoints, CiningProp, CiningTree, CiningWaterwork, CiningZone };

export function ciningTilePoint(tile: readonly [number, number]): MapPoint {
  return {
    x: CINING_ROOM.origin.x + (tile[0] + 0.5) * CINING_ROOM.tileSize,
    y: CINING_ROOM.origin.y + (tile[1] + 0.5) * CINING_ROOM.tileSize,
  };
}

/**
 * 具名格点位：
 * - CINING_POINTS 的 9 个标量锚点（mirror / echo / lock / westBridge / eastBridge / northGate /
 *   exit / keyFallback / kitchenReturn）；
 * - spawn = kitchenReturn（房间默认出生点，也是南侧回御膳房的门洞格）；
 * - bridgeApproach = G2 观景触发区石堤入口 `[24, 47]`（`CINING_G2_VIEW` cols 23..25 × rows 45..47）；
 * - observeWest / observeEast = 桥上观景交互点（`CINING_OBSERVE_TILES`）；
 * - northArch = 北拱门三格中心 `[24, 14]`；
 * - lions = 四狮水庭中心 `[24, 23]`（四狮座 [20,19]/[28,19]/[28,27]/[20,27] 的几何中心）。
 */
const CINING_TILE_POINTS: Readonly<Record<string, readonly [number, number]>> = {
  spawn: CINING_POINTS.kitchenReturn,
  mirror: CINING_POINTS.mirror,
  echo: CINING_POINTS.echo,
  lock: CINING_POINTS.lock,
  westBridge: CINING_POINTS.westBridge,
  eastBridge: CINING_POINTS.eastBridge,
  northGate: CINING_POINTS.northGate,
  exit: CINING_POINTS.exit,
  keyFallback: CINING_POINTS.keyFallback,
  kitchenReturn: CINING_POINTS.kitchenReturn,
  bridgeApproach: [24, 47],
  observeWest: CINING_OBSERVE_TILES.west,
  observeEast: CINING_OBSERVE_TILES.east,
  northArch: [24, 14],
  lions: [24, 23],
};

export const CINING_TILE_POINT_TABLE = CINING_TILE_POINTS;

/** 命名点位表（世界设计坐标）：cining 的 ExploreMapDef.points。 */
export const CINING_NAMED_POINTS: Readonly<Record<string, MapPoint>> = Object.fromEntries(
  Object.entries(CINING_TILE_POINTS).map(([id, tile]) => [id, ciningTilePoint(tile)]),
);

/** 四狮座位（顺序 NW / NE / SE / SW，与 `CINING_LION_ORDER` 一致）。 */
export const CINING_LION_TILES = CINING_POINTS.lions;

/** 关键门格集合（花门 / 铃门 / 半桥 / 双闩 / 北拱门 / 倒影）。 */
export const CINING_DOOR_TILES = CINING_GATES;
