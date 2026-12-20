import type { FootBox, MapPoint, RoomDef } from '../types';
import {
  blockerAtPoint,
  isWalkableAt,
  isWalkableTile,
  tileCenter,
} from './room';

/**
 * 敌人移动的脚盒禁区辅助（纯逻辑，无 Phaser）。
 *
 * 与主角共用 `RoomDef.footBlockers` + `cining-bridge-geometry.ts` 的同一份几何真值：
 * 慈宁宫半桥两侧石栏要求敌人脚盒也不能压入，但**只增加禁区判定**，不改敌人原有
 * tile 级 `isWalkableAt` / BFS 寻路 / 速度 / 警觉 / 遭遇规则。没有 `footBlockers` 的
 * 地图（御膳房等）走原路径，数值与旧实现逐位一致。
 */

/**
 * 把落在脚盒禁区内的路点推到最近的栏杆外安全位置（设计 px）。
 *
 * 只在路点脚盒确实压进 `footBlockers` 时沿竖直方向推出（半桥栏是上下两条横向带）：
 * 压到上栏就推到上栏下沿的安全带起点，压到下栏就推到下栏上沿的安全带终点。
 * 非禁区路点原样返回（不改原有非桥面路径）。
 */
export function enemyWaypoint(room: RoomDef, point: MapPoint, foot: FootBox): MapPoint {
  let y = point.y;
  const x = point.x;
  for (let pass = 0; pass < 4; pass += 1) {
    const blocker = blockerAtPoint(room, { x, y }, foot);
    if (!blocker) return y === point.y ? point : { x, y };
    const pad = foot.padding ?? 0;
    const above = blocker.top - pad;
    const below = blocker.bottom + foot.height + pad;
    const nextY = Math.abs(above - y) <= Math.abs(below - y) ? above : below;
    if (nextY === y) break;
    y = nextY;
  }
  return y === point.y ? point : { x, y };
}

/** 敌人脚盒可站在这个像素点：脚下 tile 可走且脚盒（含 padding）不压任何 footBlocker。 */
export function enemyCanOccupy(room: RoomDef, point: MapPoint, foot: FootBox): boolean {
  return isWalkableAt(room, point) && blockerAtPoint(room, point, foot) === null;
}

/** 敌人 tile 寻路节点是否可用：tile 可走，且该格中心放得下敌人脚盒（不压栏杆）。 */
export function enemyTileOpen(
  room: RoomDef,
  col: number,
  row: number,
  foot: FootBox,
): boolean {
  if (!isWalkableTile(room, col, row)) return false;
  if (!room.footBlockers || room.footBlockers.length === 0) return true;
  return blockerAtPoint(room, tileCenter(room, col, row), foot) === null;
}

/**
 * 只按脚盒禁区做滑行/绕行：目标点不压栏杆就原样返回（非禁区行为完全不变）。
 *
 * 压进栏杆带时：
 * - 横向移动被挡（主方向是 X）：保留 X，改沿竖直方向朝栏杆内侧（桥面安全带）滑一步；
 * - 纵向移动被挡（主方向是 Y）：保留 Y，改沿水平方向朝最近的桥端滑一步；
 * - 都不行就停在原地（绝不把脚盒送进 footBlocker）。
 */
export function slideAroundFootBlockers(
  room: RoomDef,
  from: MapPoint,
  to: MapPoint,
  foot: FootBox,
): MapPoint {
  const hit = blockerAtPoint(room, to, foot);
  if (hit === null) return to;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const step = Math.hypot(dx, dy);
  if (step <= 0) return from;
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  if (horizontal) {
    if (Math.abs(dx) > 1e-9) {
      const xOnly = { x: to.x, y: from.y };
      if (blockerAtPoint(room, xOnly, foot) === null) return xOnly;
    }
    const towardDeck = from.y >= (hit.top + hit.bottom) / 2 ? 1 : -1;
    const slid = { x: from.x, y: from.y + towardDeck * step };
    if (blockerAtPoint(room, slid, foot) === null) return slid;
    return from;
  }
  if (Math.abs(dy) > 1e-9) {
    const yOnly = { x: from.x, y: to.y };
    if (blockerAtPoint(room, yOnly, foot) === null) return yOnly;
  }
  const towardEnd = from.x >= (hit.left + hit.right) / 2 ? 1 : -1;
  const slid = { x: from.x + towardEnd * step, y: from.y };
  if (blockerAtPoint(room, slid, foot) === null) return slid;
  return from;
}

/** BFS 四邻域：返回从 from 向 goal 的第一步可走格（节点须放得下敌人脚盒）；不可达返回 null。 */
export function nextEnemyWalkTile(
  room: RoomDef,
  from: { col: number; row: number },
  goal: { col: number; row: number },
  foot: FootBox,
): { col: number; row: number } | null {
  if (from.col === goal.col && from.row === goal.row) return null;
  const width = room.size[0];
  const height = room.size[1];
  const key = (col: number, row: number): number => row * width + col;
  const queue: Array<{ col: number; row: number; first: { col: number; row: number } | null }> = [
    { col: from.col, row: from.row, first: null },
  ];
  const seen = new Set<number>([key(from.col, from.row)]);
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head]!;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const col = current.col + dc;
      const row = current.row + dr;
      if (col < 0 || row < 0 || col >= width || row >= height) continue;
      const id = key(col, row);
      if (seen.has(id) || !enemyTileOpen(room, col, row, foot)) continue;
      seen.add(id);
      const first = current.first ?? { col, row };
      if (col === goal.col && row === goal.row) return first;
      queue.push({ col, row, first });
    }
  }
  return null;
}
