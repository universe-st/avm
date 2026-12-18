import { describe, expect, it } from 'vitest';
import { CH01_DORM_ROOM } from '../src/map/rooms/ch01-dorm';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import { tileAt, tileCenter, worldToTile } from '../src/map/core/room';
import { blocksSight, hasLineOfSight } from '../src/map/core/vision';
import type { MapPoint, RoomDef } from '../src/map/types';

/**
 * `hasLineOfSight()` 的等价护栏：循环里的 tile 用局部整数求、同一格的连续采样只查一次，
 * 但采样位置与判定口径必须与旧写法完全一致。
 *
 * `referenceLos()` 就是优化前的写法，原样保留作为真值（不要改它去迁就实现）。
 */

/** 优化前的实现。 */
function referenceLos(room: RoomDef, from: MapPoint, to: MapPoint, sampleStep = 4): boolean {
  const start = worldToTile(room, from);
  const end = worldToTile(room, to);
  if (!start || !end) return false;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance) || distance <= 0.0001) return true;
  const step = Math.max(2, sampleStep);
  const count = Math.ceil(distance / step);
  for (let index = 1; index < count; index += 1) {
    const t = index / count;
    const sample = { x: from.x + dx * t, y: from.y + dy * t };
    const tile = worldToTile(room, sample);
    if (!tile) return false;
    if (tile.col === start.col && tile.row === start.row) continue;
    if (tile.col === end.col && tile.row === end.row) continue;
    const cell = tileAt(room, tile.col, tile.row);
    if (cell !== null && blocksSight(room, cell.char)) return false;
  }
  return true;
}

function check(room: RoomDef, from: MapPoint, to: MapPoint, sampleStep?: number): void {
  expect(hasLineOfSight(room, from, to, sampleStep)).toBe(referenceLos(room, from, to, sampleStep));
}

/** 确定性伪随机（护栏不许用 Math.random）。 */
function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const KITCHEN = CH01_KITCHEN_ROOM;
const DORM = CH01_DORM_ROOM;
const T = KITCHEN.tileSize;

describe('hasLineOfSight keeps the pre-optimization semantics', () => {
  it('matches the reference on a coarse grid of kitchen tile centers', () => {
    const step = 3;
    const points: MapPoint[] = [];
    for (let row = 1; row < KITCHEN.size[1]; row += step) {
      for (let col = 1; col < KITCHEN.size[0]; col += step) {
        points.push(tileCenter(KITCHEN, col, row));
      }
    }
    for (let i = 0; i < points.length; i += 1) {
      for (let k = 1; k <= 6; k += 1) {
        check(KITCHEN, points[i]!, points[(i + k * 7) % points.length]!);
      }
    }
  });

  it('matches the reference for jittered feet positions (kitchen)', () => {
    const random = lcg(20261218);
    const points: MapPoint[] = [];
    for (let row = 2; row < KITCHEN.size[1]; row += 5) {
      for (let col = 2; col < KITCHEN.size[0]; col += 3) points.push(tileCenter(KITCHEN, col, row));
    }
    for (let i = 0; i < points.length; i += 1) {
      const from = {
        x: points[i]!.x + (random() - 0.5) * 0.4 * T,
        y: points[i]!.y + (random() - 0.5) * 0.4 * T,
      };
      const target = points[(i * 3 + 11) % points.length]!;
      const to = {
        x: target.x + (random() - 0.5) * 0.4 * T,
        y: target.y + (random() - 0.5) * 0.4 * T,
      };
      check(KITCHEN, from, to);
    }
  });

  it('matches the reference on every tile center of the dorm map', () => {
    for (let row = 0; row < DORM.size[1]; row += 1) {
      for (let col = 0; col < DORM.size[0]; col += 1) {
        check(
          DORM,
          tileCenter(DORM, col, row),
          tileCenter(DORM, (col * 5 + 3) % DORM.size[0], (row * 3 + 1) % DORM.size[1]),
        );
      }
    }
  });

  it('keeps the exact tile boundaries (endpoints sitting on grid lines)', () => {
    const boundaries = [0, T, T - Number.EPSILON, T + Number.EPSILON, 5 * T, 5 * T + 1e-7, 20 * T, -0.5, -T];
    const base = tileCenter(KITCHEN, 15, 36);
    for (const x of boundaries) {
      for (const y of boundaries) {
        check(KITCHEN, { x, y }, base);
        check(KITCHEN, base, { x, y });
        check(KITCHEN, { x, y }, { x: base.x + y, y: base.y + x });
      }
    }
  });

  it('rejects out-of-room endpoints and accepts degenerate segments', () => {
    const inside = tileCenter(KITCHEN, 15, 36);
    check(KITCHEN, { x: -10, y: 100 }, inside);
    check(KITCHEN, inside, { x: -10, y: 100 });
    check(KITCHEN, inside, { x: KITCHEN.size[0] * T + 1, y: 100 });
    check(KITCHEN, { x: inside.x, y: 20000 }, inside);
    check(KITCHEN, inside, inside);
    check(KITCHEN, inside, { x: inside.x + 0.00005, y: inside.y });
    check(KITCHEN, inside, { x: inside.x + 0.001, y: inside.y });
    check(KITCHEN, inside, { x: Number.NaN, y: inside.y });
    check(KITCHEN, inside, { x: Number.POSITIVE_INFINITY, y: inside.y });
  });

  it('matches the reference for every sampleStep the callers may pass', () => {
    const from = tileCenter(KITCHEN, 7, 55);
    const targets = [
      tileCenter(KITCHEN, 7, 40),
      tileCenter(KITCHEN, 15, 36),
      tileCenter(KITCHEN, 3, 6),
      { x: 14.5 * T, y: 20.5 * T },
    ];
    for (const target of targets) {
      for (const sampleStep of [0, 1, 2, 3, 4, 5, 7, 16, 63, 96, 4096, -8]) {
        check(KITCHEN, from, target, sampleStep);
      }
    }
  });

  it('still blocks through a 1-tile-thin wall at long range', () => {
    const from = tileCenter(KITCHEN, 7, 55);
    const corridor = tileCenter(KITCHEN, 7, 20);
    expect(hasLineOfSight(KITCHEN, from, corridor)).toBe(false);
    check(KITCHEN, from, corridor);
    check(KITCHEN, tileCenter(KITCHEN, 15, 52), tileCenter(KITCHEN, 15, 45));
  });
});