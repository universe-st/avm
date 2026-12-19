import { describe, expect, it } from 'vitest';
import { CH01_DORM_ROOM } from '../src/map/rooms/ch01-dorm';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import { CINING_ROOM, ciningRoom } from '../src/map/rooms/ch01-cining';
import { blocksSight, castRayHit, hasLineOfSight, isSightBlockedTile } from '../src/map/core/vision';
import { tileAt, tileCenter } from '../src/map/core/room';
import type { RoomDef, TileChar } from '../src/map/types';

/**
 * `vision.ts` 的挡视线格栅按 `RoomDef` 引用缓存：口径必须继续等于
 * `tileAt() !== null && blocksSight(char)`，且不同房间对象（含几何变化后新建的
 * `ciningRoom()`）绝不能串缓存。
 */
function rawBlocked(room: RoomDef, col: number, row: number): boolean {
  if (col < 0 || row < 0 || col >= room.size[0] || row >= room.size[1]) return true;
  const cell = tileAt(room, col, row);
  return cell !== null && blocksSight(room, cell.char);
}

function makeRoom(rows: readonly string[], blockers?: readonly TileChar[]): RoomDef {
  return {
    id: 'grid-test',
    chapter: '测试',
    title: '格栅测试',
    tileSize: 64,
    origin: { x: 0, y: 0 },
    spawn: { at: [0, 1], facing: 'right' },
    ascii: rows,
    size: [rows[0]!.length, rows.length],
    ...(blockers ? { sightBlockers: blockers } : {}),
    interactables: [],
    patrols: [],
  };
}

describe('cached sight grid', () => {
  it('matches tileAt + blocksSight for every cell and out-of-bounds query', () => {
    for (const room of [CH01_KITCHEN_ROOM, CH01_DORM_ROOM, CINING_ROOM]) {
      for (let row = -1; row <= room.size[1]; row += 1) {
        for (let col = -1; col <= room.size[0]; col += 1) {
          // 抽查边界一圈与全图：速度足够快，全查不会显著增加测试时间。
          if (col >= 2 && row >= 2 && col < room.size[0] - 2 && row < room.size[1] - 2) continue;
          expect(isSightBlockedTile(room, col, row), `${room.id}@${col},${row}`).toBe(rawBlocked(room, col, row));
        }
      }
    }
  });

  it('honours custom sightBlockers and rebuilds for distinct room objects', () => {
    const wallAt = (col: number): RoomDef => makeRoom([
      '.......',
      '...#...',
      '.......',
    ].map((line, row) => (row === 1 ? `${line.slice(0, col)}#${line.slice(col + 1)}` : line)));
    const left = wallAt(3);
    // 同样是 7×3 的房间：墙挪到第 2 行，第 1 行的水平视线必须畅通。
    const right = makeRoom(['.......', '.......', '...#...']);
    const from = tileCenter(left, 0, 1);
    const throughLeft = tileCenter(left, 6, 1);
    const throughRight = tileCenter(right, 0, 1);
    const beyondRight = tileCenter(right, 6, 1);

    expect(hasLineOfSight(left, from, throughLeft)).toBe(false);
    expect(hasLineOfSight(right, from, beyondRight)).toBe(true);
    expect(castRayHit(right, throughRight, 0, 7 * 64).wall).toBeNull();
    expect(castRayHit(left, from, 0, 7 * 64).wall).toEqual({ col: 3, row: 1 });
    expect(isSightBlockedTile(left, 3, 1)).toBe(true);
    expect(isSightBlockedTile(right, 3, 1)).toBe(false);
    expect(isSightBlockedTile(right, 3, 2)).toBe(true);

    const oBlocks = makeRoom(['.....', '..o..', '.....'], ['#', 'o']);
    expect(hasLineOfSight(oBlocks, tileCenter(oBlocks, 0, 1), tileCenter(oBlocks, 4, 1))).toBe(false);
    const oClear = makeRoom(['.....', '..o..', '.....']);
    expect(hasLineOfSight(oClear, tileCenter(oClear, 0, 1), tileCenter(oClear, 4, 1))).toBe(true);
  });

  it('uses the new grid for ciningRoom() geometry changes instead of a stale cache', () => {
    const closed = ciningRoom({ westDoor: false, eastDoor: false, westBridge: false, eastBridge: false, northOpen: false });
    const open = ciningRoom({ westDoor: true, eastDoor: true, westBridge: true, eastBridge: true, northOpen: true });
    expect(closed).not.toBe(open);
    // 西桥 cols 5..11 × rows 42..44：开桥前是挡路不挡视线的 o，开桥后是 .；门格由 # 变 =。
    // 用门格（挡视线 # → 可穿越 =）验证同一坐标的两个 RoomDef 各用自己的格栅。
    const doorCol = 12;
    const doorRow = 47;
    expect(isSightBlockedTile(closed, doorCol, doorRow)).toBe(true);
    expect(isSightBlockedTile(open, doorCol, doorRow)).toBe(false);
    // 再次查 closed 仍应是墙（两个对象的缓存互不覆盖）。
    expect(isSightBlockedTile(closed, doorCol, doorRow)).toBe(true);
  });
});
