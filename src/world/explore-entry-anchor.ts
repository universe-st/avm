import type { Facing, MapPoint, RoomDef } from '../map/types';
import { tileCenter, worldToTile } from '../map/core/room';
import { facingToRadians } from '../map/core/vision';

/**
 * 探索地图的「本次进入落点」（2026-12-28 邮件 uid=286）。
 *
 * 唯一语义：玩家**这一次进入该地图时被放下**的脚底坐标 + 朝向，只存在场景内存里
 * （不写存档）。警觉条满格被梦域吐出去时，两地图都直接回到这里：
 * - 首次从寝室进御膳房 → 柴房入口 room.spawn；
 * - 从慈宁宫南门洞返回御膳房 → 传膳门内侧 [15,6] 朝下；
 * - 从御膳房进慈宁宫 → 南夹道门洞 [24,70] 朝上；
 * - 战斗返场 → 遇敌点 ret.point / retryPoint；读档 → 读档落点；预览 spot → spot 落点。
 *
 * 之后在本次进入里走动、传送、再被送回来都**不覆盖**它；下次重新进入场景
 * （`init()` → 重新放置玩家）时才重新记录。
 */
export interface ExploreEntryAnchor {
  readonly x: number;
  readonly y: number;
  readonly col: number;
  readonly row: number;
  readonly facing: Facing;
  readonly heading: number;
}

/** 从玩家实际被放置的脚底位置/朝向记录落点（`worldToTile` 失败时格号为 -1，不回退改坐标）。 */
export function captureExploreEntryAnchor(
  room: RoomDef,
  feet: MapPoint,
  facing: Facing,
  heading: number,
): ExploreEntryAnchor {
  const tile = worldToTile(room, feet);
  return {
    x: feet.x,
    y: feet.y,
    col: tile?.col ?? -1,
    row: tile?.row ?? -1,
    facing,
    heading: Number.isFinite(heading) ? heading : facingToRadians(facing),
  };
}

/** 按格记录落点（世界坐标取 `tileCenter`，朝向转 heading）。 */
export function exploreEntryAnchorAtTile(
  room: RoomDef,
  tile: readonly [number, number],
  facing: Facing,
  heading: number = facingToRadians(facing),
): ExploreEntryAnchor {
  return captureExploreEntryAnchor(room, tileCenter(room, tile[0], tile[1]), facing, heading);
}

/** 满格送回时的目标位姿（位置/朝向/朝向弧度）。 */
export function exploreEntryAnchorTarget(anchor: ExploreEntryAnchor): {
  readonly position: MapPoint;
  readonly facing: Facing;
  readonly heading: number;
} {
  return {
    position: { x: anchor.x, y: anchor.y },
    facing: anchor.facing,
    heading: anchor.heading,
  };
}

/** 载荷守卫：只接受完整记录的落点。 */
export function isExploreEntryAnchor(value: unknown): value is ExploreEntryAnchor {
  if (value === null || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (
    Number.isFinite(row.x) && Number.isFinite(row.y) &&
    Number.isFinite(row.col) && Number.isFinite(row.row) &&
    Number.isFinite(row.heading) &&
    (row.facing === 'up' || row.facing === 'down' || row.facing === 'left' || row.facing === 'right')
  );
}
