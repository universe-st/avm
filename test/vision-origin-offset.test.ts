import { describe, expect, it } from 'vitest';
import { CH01_DORM_ROOM } from '../src/map/rooms/ch01-dorm';
import { tileCenter } from '../src/map/core/room';
import {
  castRayHit,
  castVisionPolygon,
  tilesInPolygon,
  visibleTiles,
} from '../src/map/core/vision';
import type { MapPoint, RoomDef } from '../src/map/types';

/**
 * 视野几何必须和 `worldToTile()` / `tileCenter()` 用同一个坐标系：
 * 所有对外坐标都是世界坐标，`room.origin` 只负责把「格坐标」平移到世界。
 * 现有寝室就是非零原点（y=96），此前只有 `castRayHit` / `tilesInPolygon` /
 * `visibleTiles` 的边界换算漏减了 `room.origin`，把房间整体平移后结果就会变。
 */
const ROWS = [
  '#########',
  '#.......#',
  '#...#...#',
  '#...#...#',
  '#.......#',
  '#########',
];

function roomAt(origin: MapPoint): RoomDef {
  return {
    id: 'origin-test',
    chapter: '测试',
    title: '原点测试',
    tileSize: 64,
    origin,
    spawn: { at: [1, 1], facing: 'right' },
    ascii: ROWS,
    size: [ROWS[0]!.length, ROWS.length],
    interactables: [],
    patrols: [],
  };
}

const shift = (point: MapPoint, origin: MapPoint): MapPoint => ({
  x: point.x + origin.x,
  y: point.y + origin.y,
});

describe('vision geometry honours non-zero room.origin', () => {
  it('castRayHit returns the same wall and a translated hit for shifted rooms', () => {
    const baseRoom = roomAt({ x: 0, y: 0 });
    const basePoints: MapPoint[] = [
      { x: 1.5 * 64, y: 1.5 * 64 },
      { x: 1.6 * 64, y: 4.4 * 64 },
      { x: 4.5 * 64, y: 1.5 * 64 },
      { x: 4.5 * 64, y: 4.5 * 64 },
      { x: 7.3 * 64, y: 2.4 * 64 },
    ];
    for (const origin of [{ x: 37, y: -52 }, { x: 96, y: 96 }, { x: -13, y: 211.5 }]) {
      const shiftedRoom = roomAt(origin);
      for (const local of basePoints) {
        for (let i = 0; i < 16; i += 1) {
          const angle = (i / 16) * Math.PI * 2 - Math.PI + 0.031;
          for (const range of [64, 3.2 * 64, 20 * 64]) {
            const expected = castRayHit(baseRoom, local, angle, range);
            const actual = castRayHit(shiftedRoom, shift(local, origin), angle, range);
            expect(actual.wall).toEqual(expected.wall);
            expect(actual.point.x).toBeCloseTo(expected.point.x + origin.x, 7);
            expect(actual.point.y).toBeCloseTo(expected.point.y + origin.y, 7);
            expect(actual.entry.x).toBeCloseTo(expected.entry.x + origin.x, 7);
            expect(actual.entry.y).toBeCloseTo(expected.entry.y + origin.y, 7);
          }
        }
      }
    }
  });

  it('castVisionPolygon, tilesInPolygon and visibleTiles agree after translating the room', () => {
    const baseRoom = roomAt({ x: 0, y: 0 });
    const origin = { x: 96, y: 96 };
    const shiftedRoom = roomAt(origin);
    const local: MapPoint = { x: 4.5 * 64, y: 4.5 * 64 };
    const heading = 0.4;
    const config = { fovDeg: 140, range: 5 * 64, ambientRange: 1.5 * 64, rays: 48 };

    const basePolygon = castVisionPolygon(baseRoom, local, heading, config);
    const shiftedPolygon = castVisionPolygon(shiftedRoom, shift(local, origin), heading, config);
    expect(shiftedPolygon.wallTiles).toEqual(basePolygon.wallTiles);
    expect(shiftedPolygon.wallRuns).toEqual(basePolygon.wallRuns);
    expect(shiftedPolygon.points.length).toBe(basePolygon.points.length);
    for (let i = 0; i < basePolygon.points.length; i += 1) {
      expect(shiftedPolygon.points[i]!.x).toBeCloseTo(basePolygon.points[i]!.x + origin.x, 7);
      expect(shiftedPolygon.points[i]!.y).toBeCloseTo(basePolygon.points[i]!.y + origin.y, 7);
    }

    const expectedTiles = tilesInPolygon(baseRoom, local, basePolygon.points, basePolygon.wallTiles);
    const actualTiles = tilesInPolygon(
      shiftedRoom,
      shift(local, origin),
      shiftedPolygon.points,
      shiftedPolygon.wallTiles,
    );
    expect([...actualTiles]).toEqual([...expectedTiles]);

    const expectedVisible = visibleTiles(baseRoom, local, heading, config);
    const actualVisible = visibleTiles(shiftedRoom, shift(local, origin), heading, config);
    expect([...actualVisible.tiles]).toEqual([...expectedVisible.tiles]);
    expect(actualVisible.ordered.map((item) => [item.col, item.row]))
      .toEqual(expectedVisible.ordered.map((item) => [item.col, item.row]));
  });

  it('uses the real dorm room origin (y=96) when computing polygon tile coverage and visible tiles', () => {
    const origin = CH01_DORM_ROOM.origin;
    expect(origin.y).not.toBe(0);
    const zeroOriginRoom: RoomDef = { ...CH01_DORM_ROOM, origin: { x: 0, y: 0 } };
    const local = tileCenter(zeroOriginRoom, 5, 7);
    const localConfig = { fovDeg: 150, range: 7 * 21.8, ambientRange: 2 * 21.8, rays: 48 };
    const basePolygon = castVisionPolygon(zeroOriginRoom, local, 0.2, localConfig);
    const realPolygon = castVisionPolygon(CH01_DORM_ROOM, shift(local, origin), 0.2, localConfig);
    expect(tilesInPolygon(zeroOriginRoom, local, basePolygon.points, basePolygon.wallTiles).size)
      .toBeGreaterThan(0);
    expect([...tilesInPolygon(CH01_DORM_ROOM, shift(local, origin), realPolygon.points, realPolygon.wallTiles)].sort())
      .toEqual([...tilesInPolygon(zeroOriginRoom, local, basePolygon.points, basePolygon.wallTiles)].sort());
    // visibleTiles 的扫描行号不能整体偏移：此前漏减 origin.y=96 会从第 9 行起扫，
    // 玩家脚下的 (5,7) 之外一个邻格都看不到（寝室第 8–10 行是整排墙）。非整数
    // tileSize 下边界采样会有浮点末位差，这里只断言修复前必然缺失的近邻。
    const baseVisible = visibleTiles(zeroOriginRoom, local, 0.2, localConfig);
    const realVisible = visibleTiles(CH01_DORM_ROOM, shift(local, origin), 0.2, localConfig);
    expect(baseVisible.ordered.some((item) => item.row === 7)).toBe(true);
    expect(realVisible.tiles.has('5,7')).toBe(true);
    expect(realVisible.tiles.has('5,6')).toBe(true);
    expect(realVisible.tiles.has('4,7')).toBe(true);
    expect(realVisible.tiles.size).toBeGreaterThan(1);
  });
});
