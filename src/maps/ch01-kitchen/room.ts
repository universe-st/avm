/**
 * 御膳房地图数据包 · 房间与点位（真值来自 `src/map/rooms/ch01-kitchen.ts`）。
 *
 * 本文件只做「再导出 + 命名点位转换」，不改动旧模块导出，不引入任何运行期行为。
 */
import {
  CH01_KITCHEN_ROOM,
  KITCHEN_GATE_GUARD_ID,
  KITCHEN_ZONES,
  type KitchenZone,
} from '../../map/rooms/ch01-kitchen';
import {
  KITCHEN_CHEST_RADIUS,
  KITCHEN_CHESTS,
  type KitchenChest,
} from '../../map/rooms/ch01-kitchen-chests';
import type { MapPoint, RoomDef } from '../../map/types';

export const KITCHEN_ROOM: RoomDef = CH01_KITCHEN_ROOM;
export const KITCHEN_ROOM_ID = CH01_KITCHEN_ROOM.id;
export const KITCHEN_TILE_SIZE = CH01_KITCHEN_ROOM.tileSize;
export const KITCHEN_ROOM_SIZE = CH01_KITCHEN_ROOM.size;

export { KITCHEN_ZONES, KITCHEN_CHEST_RADIUS, KITCHEN_CHESTS, KITCHEN_GATE_GUARD_ID };
export type { KitchenZone, KitchenChest };

/** 格坐标 → 房间设计坐标（与 `map/core/room.ts` 的 `tileCenter` 同口径）。 */
export function kitchenTilePoint(tile: readonly [number, number]): MapPoint {
  return {
    x: KITCHEN_ROOM.origin.x + (tile[0] + 0.5) * KITCHEN_ROOM.tileSize,
    y: KITCHEN_ROOM.origin.y + (tile[1] + 0.5) * KITCHEN_ROOM.tileSize,
  };
}

/**
 * 具名格点位（真值全部来自房间数据 / 任务表的既有目标格）：
 * - spawn：房间默认落点；
 * - gateFront：KITCHEN_QUESTS.flight 的 `targetTile: [15, 4]`（传膳门前）；
 * - 其余来自 `room.interactables`（backdoor / gate / stove.west.1..3 / stove.east.1..2 / stove.tray）
 *   与 `room.hides`（hide.hay / hide.cabinet / hide.screen）。
 */
const KITCHEN_TILE_POINTS: Readonly<Record<string, readonly [number, number]>> = (() => {
  const tiles: Record<string, readonly [number, number]> = {
    spawn: CH01_KITCHEN_ROOM.spawn.at,
    gateFront: [15, 4],
  };
  for (const item of CH01_KITCHEN_ROOM.interactables) tiles[item.id] = item.at;
  for (const hide of CH01_KITCHEN_ROOM.hides ?? []) tiles[hide.id] = hide.at;
  return tiles;
})();

/** 命名点位表（世界设计坐标）：kitchen 的 ExploreMapDef.points。 */
export const KITCHEN_POINTS: Readonly<Record<string, MapPoint>> = Object.fromEntries(
  Object.entries(KITCHEN_TILE_POINTS).map(([id, tile]) => [id, kitchenTilePoint(tile)]),
);

/** 命名格点位表（格坐标；供测试与后续迁移用）。 */
export const KITCHEN_TILE_POINT_TABLE = KITCHEN_TILE_POINTS;

/** 御膳房区域的真实分区（柴房 / 灶房 / 备膳间 / 库房 / 传膳廊）。 */
export const KITCHEN_AREAS = KITCHEN_ZONES;
