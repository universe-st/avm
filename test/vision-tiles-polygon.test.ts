import { describe, expect, it } from 'vitest';
import { CH01_DORM_ROOM } from '../src/map/rooms/ch01-dorm';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import { CINING_ROOM } from '../src/map/rooms/ch01-cining';
import { tileCenter, worldToTile } from '../src/map/core/room';
import {
  castVisionPolygon,
  hasLineOfSight,
  pointInPolygon,
  tilesInPolygon,
  type TileRef,
} from '../src/map/core/vision';
import type { MapPoint, RoomDef } from '../src/map/types';

/**
 * `tilesInPolygon()` 的等价护栏。
 *
 * 实现把「圆心 + 弧顶点」的多边形边预处理一次，逐格查询复用同一份边数据，
 * 并在 `touches` 前做严格安全的包围盒排除。`referenceTilesInPolygon()` 是优化前
 * 的朴素写法（原点换算按与 `worldToTile()` 同口径修正），作为真值；随机/边缘场景
 * 的 Set 内容与迭代顺序都必须逐项一致。
 */
function referenceTilesInPolygon(
  room: RoomDef,
  origin: MapPoint,
  points: readonly MapPoint[],
  wallTiles?: readonly TileRef[],
): Set<string> {
  const tiles = new Set<string>();
  const tile = room.tileSize;
  if (wallTiles) {
    for (const wall of wallTiles) tiles.add(`${wall.col},${wall.row}`);
  }
  if (points.length < 3) {
    const own = worldToTile(room, origin);
    if (own) tiles.add(`${own.col},${own.row}`);
    return tiles;
  }
  const pie: MapPoint[] = [origin, ...points];
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const p of pie) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const minCol = Math.max(0, Math.floor((minX - room.origin.x) / tile));
  const maxCol = Math.min(room.size[0] - 1, Math.floor((maxX - room.origin.x) / tile));
  const minRow = Math.max(0, Math.floor((minY - room.origin.y) / tile));
  const maxRow = Math.min(room.size[1] - 1, Math.floor((maxY - room.origin.y) / tile));
  for (let row = minRow; row <= maxRow; row += 1) {
    for (let col = minCol; col <= maxCol; col += 1) {
      const center = tileCenter(room, col, row);
      if (pointInPolygon(pie, center.x, center.y)) {
        tiles.add(`${col},${row}`);
        continue;
      }
      if (!referenceTouches(pie, center, tile * 0.45)) continue;
      if (!hasLineOfSight(room, origin, center)) continue;
      tiles.add(`${col},${row}`);
    }
  }
  const own = worldToTile(room, origin);
  if (own) tiles.add(`${own.col},${own.row}`);
  return tiles;
}

function referenceTouches(points: readonly MapPoint[], center: MapPoint, half: number): boolean {
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const a = points[i]!;
    const b = points[j]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    if (len2 <= 0.0001) continue;
    let t = ((center.x - a.x) * dx + (center.y - a.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    if (Math.hypot(center.x - px, center.y - py) <= half) return true;
  }
  return false;
}

function check(room: RoomDef, origin: MapPoint, points: readonly MapPoint[], wallTiles?: readonly TileRef[]): void {
  expect([...tilesInPolygon(room, origin, points, wallTiles)]).toEqual([
    ...referenceTilesInPolygon(room, origin, points, wallTiles),
  ]);
}

/** 固定种子 LCG：护栏不使用 Math.random。 */
function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe('tilesInPolygon keeps the pre-optimization semantics', () => {
  it('matches the reference on real vision polygons in all three rooms', () => {
    const random = lcg(20261220);
    const rooms: readonly RoomDef[] = [CH01_KITCHEN_ROOM, CINING_ROOM, CH01_DORM_ROOM];
    for (const room of rooms) {
      for (let i = 0; i < 18; i += 1) {
        const col = 1 + Math.floor(random() * (room.size[0] - 2));
        const row = 1 + Math.floor(random() * (room.size[1] - 2));
        const origin = {
          x: room.origin.x + col * room.tileSize + room.tileSize * (0.2 + random() * 0.6),
          y: room.origin.y + row * room.tileSize + room.tileSize * (0.2 + random() * 0.6),
        };
        const config = i % 4 === 0
          ? { fovDeg: 360, range: 4 * room.tileSize, rays: 32 }
          : i % 4 === 1
            ? { fovDeg: 120, range: 1558 * 1.2, ambientRange: 2.5 * room.tileSize, rays: 96 }
            : { fovDeg: 100, range: (2 + random() * 5) * room.tileSize, rays: 40 };
        const polygon = castVisionPolygon(room, origin, random() * Math.PI * 2 - Math.PI, config);
        check(room, origin, polygon.points, polygon.wallTiles);
        // `floorPoints` / 空墙列表也必须与旧口径一致。
        check(room, origin, polygon.floorPoints);
      }
    }
  });

  it('matches the reference for synthetic polygons with collinear and duplicate vertices', () => {
    const room = CH01_KITCHEN_ROOM;
    const T = room.tileSize;
    const origin = tileCenter(room, 15, 36);
    const rays = 24;
    const points: MapPoint[] = [];
    for (let i = 0; i < rays; i += 1) {
      const angle = (i / rays) * Math.PI * 2;
      const radius = i % 3 === 0 ? 3 * T : 2.2 * T;
      points.push({
        x: origin.x + Math.cos(angle) * radius,
        y: origin.y + Math.sin(angle) * radius,
      });
    }
    // 共线且重复的顶点（len2 = 0 的退化边）会出现在真实墙角二分里。
    const withDegenerate = [...points, { ...points[0]! }, { ...points[0]! }, points[1]!, points[1]!];
    check(room, origin, points);
    check(room, origin, withDegenerate);
  });

  it('matches the reference near the 0.45-tile touch boundary', () => {
    const room = CH01_DORM_ROOM;
    const T = room.tileSize;
    const origin = { x: room.origin.x + 5.5 * T, y: room.origin.y + 6.5 * T };
    // 竖直边放在格心外恰好 0.45 格，并用纵向共线点增加候选数量。
    const candidates = [0, 1, 2, 3, 4, 6, 8].map((k) => origin.y + (k - 3) * T);
    for (const dy of [-0.4500001, -0.45, -0.4499999, 0, 0.4499999, 0.45, 0.4500001]) {
      const edgeX = origin.x + (0.45 + dy) * T;
      const points: MapPoint[] = [
        { x: edgeX, y: candidates[0]! },
        ...candidates.map((y) => ({ x: edgeX, y })),
        { x: edgeX + 3 * T, y: candidates[0]! },
        { x: edgeX + 3 * T, y: candidates[candidates.length - 1]! },
      ];
      check(room, origin, points);
    }
  });

  it('matches the reference for short polygons (< 3 vertices) and out-of-room origin', () => {
    const room = CH01_KITCHEN_ROOM;
    const inside = tileCenter(room, 12, 36);
    check(room, inside, []);
    check(room, inside, [inside, { x: inside.x + 100, y: inside.y }]);
    check(room, { x: -50, y: -50 }, [inside, { x: inside.x + 100, y: inside.y }, { x: inside.x, y: inside.y + 100 }]);
  });
});
