import type { Facing, MapPoint } from '../types';

/**
 * 慈宁宫 ⇄ 御膳房 的南门洞（2026-12-20 邮件 uid=266）。
 *
 * 截图定位：慈宁宫「南夹道」最南端、南墙上的三格门洞（cols 23–25 × row 70；row 71 是南墙）。
 * 截图上方是南夹道北口（rows 58–59 × cols 23–25）的金瓦墙与白石门墩，下方是门洞里的金瓦南墙；
 * 玩家脚底落在 row 70、门洞中央一列（[24,70]）朝上——这就是进入慈宁宫的初始落点。
 *
 * 唯一真值（C1 地图 / 两场景 / 测试都读这里，不另抄坐标、半径或存档键）：
 * - `CINING_KITCHEN_DOOR_TILE`：门洞中央格，同时是 `CINING_ROOM.spawn` 与 `CINING_POINTS.kitchenReturn`；
 * - `CINING_KITCHEN_RETURN_RADIUS_TILES`：在门洞多少格内可交互「返回御膳房」；
 * - `KITCHEN_FROM_CINING_TILE` / `KITCHEN_FROM_CINING_FACING`：从慈宁宫回到御膳房时的落点
 *   （传膳门内南侧一格，面朝屋内）；
 * - `KITCHEN_POSTGAME_FLAG`：御膳房通关后回传膳门的存档标记（写进 v1 存档 `flags` 白名单桶，读档按它恢复）；
 * - `KITCHEN_POSTGAME_CHECKPOINT`：通关态御膳房存档记的检查点——故事进度仍在慈宁宫，
 *   不能因为回御膳房逛一圈就被写回 `kitchen.explore`。
 */

/** 慈宁宫南夹道最南端门洞（通御膳房）的中央格——也是进入慈宁宫的初始站位。 */
export const CINING_KITCHEN_DOOR_TILE: readonly [number, number] = [24, 70];
/** 站在门洞 1.5 格内（同格与八邻格最远 √2≈1.41 格）即可交互「返回御膳房」。 */
export const CINING_KITCHEN_RETURN_RADIUS_TILES = 1.5;
/** 慈宁宫 → 御膳房：落在御膳房传膳门（15,5）正南一格，面朝屋内。 */
export const KITCHEN_FROM_CINING_TILE: readonly [number, number] = [15, 6];
export const KITCHEN_FROM_CINING_FACING: Facing = 'down';
/** 御膳房通关态（从慈宁宫返回后）写进存档 flags 的标记；读档按它恢复通关自由活动。 */
export const KITCHEN_POSTGAME_FLAG = 'kitchen.postgame';
/** 御膳房通关态存档记录的检查点：故事进度仍在慈宁宫，不能回退成 kitchen.explore。 */
export const KITCHEN_POSTGAME_CHECKPOINT = 'cining.explore' as const;

/** 脚底是否在门洞交互半径内（纯距离判定；场景再叠自己的暂停/忙碌闸门）。 */
export function ciningKitchenDoorReachable(
  feet: MapPoint,
  doorCenter: MapPoint,
  tileSize: number,
): boolean {
  if (!Number.isFinite(feet.x) || !Number.isFinite(feet.y)) return false;
  if (!Number.isFinite(doorCenter.x) || !Number.isFinite(doorCenter.y)) return false;
  if (!Number.isFinite(tileSize) || tileSize <= 0) return false;
  return Math.hypot(feet.x - doorCenter.x, feet.y - doorCenter.y) <= tileSize * CINING_KITCHEN_RETURN_RADIUS_TILES;
}

/** 场景间载荷守卫：从慈宁宫返回御膳房（`{ fromCining: true, preview?: true }`）。 */
export function isKitchenReturnPayload(data: unknown): data is { readonly fromCining: true; readonly preview?: boolean } {
  return data !== null && typeof data === 'object' && (data as { fromCining?: unknown }).fromCining === true;
}

/** 御膳房存档 flags 是否标记为通关后的自由活动态。 */
export function isKitchenPostgameFlags(flags: Readonly<Record<string, unknown>> | null | undefined): boolean {
  return flags?.[KITCHEN_POSTGAME_FLAG] === true;
}