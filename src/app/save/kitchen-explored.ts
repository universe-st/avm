import { CH01_KITCHEN_ROOM } from '../../map/rooms/ch01-kitchen';
import { clearFogMemory, fogMemoryFor } from '../../world/kitchen-fog-memory';

/**
 * 御膳房「已探索格」的存档表示（2026-12-26 邮件 uid=279）。
 *
 * 为什么只存格集合、不存遮罩像素：
 * - 遮罩是 1/8 分辨率的 `ImageData`，base64 后几十 KB，会挤占 localStorage 配额；
 * - 地图面板本来就按 `col,row` 集合判断亮暗，世界暗幕在 `createFogLayer()` 里已有
 *   「只有格集合没有像素 → 按格补柔边圆」的重建路径，读档恢复走同一份真值即可。
 *
 * 格式与慈宁宫 `explored` 同口径：`"列,行"`（零基），白名单只收御膳房房间范围内的
 * 整数格键，去重并按行、列排序（序列化稳定、diff 可读）。
 */

export const KITCHEN_FOG_ROOM_ID = CH01_KITCHEN_ROOM.id;
/** 与慈宁宫探索格上限同口径；御膳房 32×64 实际最多 2048 格。 */
export const KITCHEN_EXPLORED_MAX = 4096;
/** 最坏情况（全图 2048 格）的 JSON 体积预算；实际约 16 KB，远低于 localStorage 5 MB 配额。 */
export const KITCHEN_EXPLORED_MAX_JSON_BYTES = 20 * 1024;

const MAX_TILE_KEY = 16;
const TILE_KEY_PATTERN = /^(0|[1-9]\d?),(0|[1-9]\d?)$/;
const MAX_SCAN = KITCHEN_EXPLORED_MAX * 4;

/** 解析 `"列,行"` 为整数格坐标；越出御膳房房间范围返回 null。 */
export function parseKitchenTileKey(key: string): { readonly col: number; readonly row: number } | null {
  if (typeof key !== 'string' || key.length === 0 || key.length > MAX_TILE_KEY) return null;
  if (!TILE_KEY_PATTERN.test(key)) return null;
  const [colText, rowText] = key.split(',');
  const col = Number(colText);
  const row = Number(rowText);
  if (!Number.isInteger(col) || !Number.isInteger(row)) return null;
  if (col < 0 || row < 0 || col >= CH01_KITCHEN_ROOM.size[0] || row >= CH01_KITCHEN_ROOM.size[1]) return null;
  return { col, row };
}

/** 白名单清洗：只收数组里的合法格键，去重、排序、截到上限；坏值一律丢弃。 */
export function sanitizeKitchenExplored(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const parsed: Array<{ readonly key: string; readonly col: number; readonly row: number }> = [];
  const scanLimit = Math.min(value.length, MAX_SCAN);
  for (let index = 0; index < scanLimit && parsed.length < KITCHEN_EXPLORED_MAX; index += 1) {
    const raw = value[index];
    if (typeof raw !== 'string' || seen.has(raw)) continue;
    const tile = parseKitchenTileKey(raw);
    if (tile === null) continue;
    seen.add(raw);
    parsed.push({ key: raw, col: tile.col, row: tile.row });
  }
  parsed.sort((a, b) => a.row - b.row || a.col - b.col);
  return parsed.map((entry) => entry.key);
}

/** 场景的探索集合（Set）→ 可写进存档的稳定数组。 */
export function collectKitchenExplored(tiles: Iterable<string>): string[] {
  return sanitizeKitchenExplored([...tiles]);
}

/**
 * 读档恢复：先清掉模块级记忆里的旧格与旧遮罩像素（避免混入上一槽/本轮多探的格），
 * 再并入存档里的已探索格；返回实际并入的格。旧档没有该字段时得到空集合 = 未探索。
 */
export function adoptKitchenFogMemory(roomId: string, saved: unknown): string[] {
  clearFogMemory(roomId);
  const tiles = sanitizeKitchenExplored(saved);
  const memory = fogMemoryFor(roomId);
  for (const key of tiles) memory.tiles.add(key);
  return tiles;
}

/** 只用于存档体积断言：格数组序列化成 JSON 后的字节数（格键全是 ASCII）。 */
export function kitchenExploredJsonBytes(tiles: readonly string[]): number {
  return JSON.stringify(tiles).length;
}
