import type { MapPoint, RoomDef } from '../types';
import { blocksSight } from './vision';
import { tileAt } from './room';

/**
 * 「贴墙潜行」的纯判定（无 Phaser 依赖）。
 *
 * 规则（2026-11-29 用户要求）：潜行只能在墙边进行，且潜行更慢。
 * 「墙」= 挡视线的 `#`（墙、柜子、屏风）；矮案台 `o` 不算——它本来就挡不住视线，
 * 拿它当掩体在直觉上也不成立。
 *
 * 两个阈值（滞回 hysteresis）：
 * - 进入：离掩体 ≤ `SNEAK_COVER_ENTER_TILES`（0.9 格）；
 * - 保持：离掩体 ≤ `SNEAK_COVER_KEEP_TILES`（1.25 格）。
 * 只用一个阈值的话，贴着墙角原地转身就会反复「进入/退出」潜行。
 */

export const SNEAK_COVER_ENTER_TILES = 0.9;
export const SNEAK_COVER_KEEP_TILES = 1.25;

/** 扫描半径（格）；比保持阈值再宽半格，保证「刚好在边缘」也能量到。 */
const SCAN_TILES = 2;

function distanceToTile(point: MapPoint, room: RoomDef, col: number, row: number): number {
  const left = room.origin.x + col * room.tileSize;
  const top = room.origin.y + row * room.tileSize;
  const right = left + room.tileSize;
  const bottom = top + room.tileSize;
  const dx = Math.max(left - point.x, 0, point.x - right);
  const dy = Math.max(top - point.y, 0, point.y - bottom);
  return Math.hypot(dx, dy) / room.tileSize;
}

/**
 * 点到最近掩体格的距离（**单位是格**，不是像素）；附近没有掩体时返回 `Infinity`。
 *
 * 只扫脚底周围 `SCAN_TILES` 格：御膳房一格 96px，2 格足够覆盖 1.25 格的保持阈值。
 */
export function nearestCoverDistanceTiles(room: RoomDef, feet: MapPoint): number {
  const col = Math.floor((feet.x - room.origin.x) / room.tileSize);
  const row = Math.floor((feet.y - room.origin.y) / room.tileSize);
  let best = Number.POSITIVE_INFINITY;
  for (let r = row - SCAN_TILES; r <= row + SCAN_TILES; r += 1) {
    for (let c = col - SCAN_TILES; c <= col + SCAN_TILES; c += 1) {
      const tile = tileAt(room, c, r);
      if (!tile || !blocksSight(room, tile.char)) continue;
      const distance = distanceToTile(feet, room, c, r);
      if (distance < best) best = distance;
    }
  }
  return best;
}

/** 现在能不能**开始**潜行（玩家按「潜行」的那一刻）。 */
export function canStartSneak(room: RoomDef, feet: MapPoint): boolean {
  return nearestCoverDistanceTiles(room, feet) <= SNEAK_COVER_ENTER_TILES;
}

/**
 * 潜行中还能不能保持（滞回）。
 *
 * `active` 为假时用进入阈值（等价于 `canStartSneak`），为真时用更宽的保持阈值。
 */
export function canKeepSneak(room: RoomDef, feet: MapPoint, active: boolean): boolean {
  const limit = active ? SNEAK_COVER_KEEP_TILES : SNEAK_COVER_ENTER_TILES;
  return nearestCoverDistanceTiles(room, feet) <= limit;
}