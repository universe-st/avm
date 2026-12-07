import { describe, expect, it } from 'vitest';
import {
  castRay,
  castVisionPolygon,
  hasLineOfSight,
  pointInPolygon,
  tileKey,
  tilesInPolygon,
} from '../src/map/core/vision';
import { CH01_KITCHEN_ROOM as ROOM } from '../src/map/rooms/ch01-kitchen';
import { tileCenter } from '../src/map/core/room';

const T = ROOM.tileSize;

describe('vision polygon (ray cast)', () => {
  it('stops at the far face of the wall tile instead of passing through it', () => {
    // 柴房里从 (7,55) 往正北打：列 7 一路通畅到行 49，行 49 是整条横墙（缺口在 14-17）。
    // 2026-12-08 邮件 249：命中后要**多推一格到墙格外沿**（y = 49 * T），
    // 这样多边形才盖得住整块墙格；以前停在墙内缘（y = 50 * T），墙就埋在暗幕里。
    const origin = tileCenter(ROOM, 7, 55);
    const hit = castRay(ROOM, origin, -Math.PI / 2, 20 * T);
    expect(hit.y).toBeCloseTo(49 * T, 5);
    // 停点越过墙格中心（49.5 * T），落在墙的外侧；往里 1px 还是墙。
    expect(hit.y).toBeLessThan(49.5 * T);
    expect(Math.floor((hit.y + 1) / T)).toBe(49);
  });

  it('runs the full range when nothing blocks the way', () => {
    // 柴房内部横向开阔，4 格射程内无墙。
    const origin = tileCenter(ROOM, 6, 55);
    const hit = castRay(ROOM, origin, 0, 4 * T);
    expect(hit.x).toBeCloseTo(origin.x + 4 * T, 5);
    expect(hit.y).toBeCloseTo(origin.y, 5);
  });

  it('produces a fan with one vertex per ray plus the two edges', () => {
    const origin = tileCenter(ROOM, 15, 36);
    const polygon = castVisionPolygon(ROOM, origin, -Math.PI / 2, {
      fovDeg: 120,
      range: 7.5 * T,
      rays: 48,
    });
    expect(polygon.points).toHaveLength(49);
  });

  it('keeps every vertex inside the fov', () => {
    const origin = tileCenter(ROOM, 15, 36);
    const heading = 0.4;
    const half = (120 * Math.PI) / 360;
    const polygon = castVisionPolygon(ROOM, origin, heading, {
      fovDeg: 120,
      range: 7.5 * T,
      rays: 32,
    });
    for (const point of polygon.points) {
      const angle = Math.atan2(point.y - origin.y, point.x - origin.x);
      let delta = angle - heading;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      expect(Math.abs(delta)).toBeLessThanOrEqual(half + 1e-6);
    }
  });

  it('covers a full circle when fov is 360', () => {
    const origin = tileCenter(ROOM, 15, 36);
    const polygon = castVisionPolygon(ROOM, origin, 0, {
      fovDeg: 360,
      range: 3 * T,
      rays: 24,
    });
    expect(polygon.points).toHaveLength(24);
    const radii = polygon.points.map((p) => Math.hypot(p.x - origin.x, p.y - origin.y));
    for (const r of radii) expect(r).toBeLessThanOrEqual(3 * T + 1e-6);
  });

  it('lights the whole first wall tile but nothing behind it', () => {
    // 射线停在这一面墙的**外沿**，所以墙心必须在多边形里面（墙面要看得见）；
    // 墙后（第二层墙 / 墙后的地板）必须全部在外面 —— 2026-12-08 邮件 249 的契约。
    const origin = tileCenter(ROOM, 7, 55);
    const polygon = castVisionPolygon(ROOM, origin, -Math.PI / 2, {
      fovDeg: 120,
      range: 10 * T,
      rays: 96,
    });
    const inside = (x: number, y: number): boolean =>
      pointInPolygon([origin, ...polygon.points], x, y);
    // 第一层墙（行 49）的格心在里面。
    expect(inside(7 * T + T / 2, 49 * T + T / 2)).toBe(true);
    // 行 48 是第二层墙，行 47 是墙后地板：都在外面。
    expect(inside(7 * T + T / 2, 48 * T + T / 2)).toBe(false);
    expect(inside(7 * T + T / 2, 47 * T + T / 2)).toBe(false);
    // 墙前一行（行 50 的格心）仍然亮。
    expect(inside(7 * T + T / 2, 50 * T + T / 2)).toBe(true);
  });

  it('never sees through a wall', () => {
    // 停点本身可能已经在墙的外沿上（所以从停点往回 2px 取样）：
    // 这一小段必须一路通畅 —— 射线在墙前面就停住了，没穿过去。
    const origin = tileCenter(ROOM, 6, 58);
    for (let i = 0; i < 64; i += 1) {
      const angle = (i / 64) * Math.PI * 2;
      const hit = castRay(ROOM, origin, angle, 8 * T);
      const before = { x: hit.x - Math.cos(angle) * 2, y: hit.y - Math.sin(angle) * 2 };
      expect(hasLineOfSight(ROOM, origin, before)).toBe(true);
      const reach = Math.hypot(hit.x - origin.x, hit.y - origin.y);
      if (reach >= 8 * T - 1) continue; // 一路通畅，停在射程端点
      // 撞墙的方向：停点再往外 3px 已经越过第一层墙（第二层墙 / 墙后地面）。
      const beyond = { x: hit.x + Math.cos(angle) * 3, y: hit.y + Math.sin(angle) * 3 };
      const col = Math.floor(beyond.x / T);
      const row = Math.floor(beyond.y / T);
      if (col >= 0 && row >= 0 && col < ROOM.size[0] && row < ROOM.size[1]) {
        if (ROOM.ascii[row]![col] !== '#') {
          expect(hasLineOfSight(ROOM, origin, beyond)).toBe(false);
        }
      }
    }
  });
});

describe('ray cast dda (all four quadrants)', () => {
  // 曾经的 bug：正方向分支把"格线绝对坐标"当成了"到格线的距离"，
  // 于是朝右/朝下的射线永远打空，扇形只剩脚下那圈环境光。
  it('hits the wall when casting right', () => {
    // 柴房里 (6,58) 往东：列 29/30/31 是三层外墙，射到第一层的出口（x = 30 * T）。
    const origin = tileCenter(ROOM, 6, 58);
    const hit = castRay(ROOM, origin, 0, 40 * T);
    expect(Math.floor((hit.x - 1) / T)).toBe(29);
    expect(hit.x).toBeCloseTo(30 * T, 5);
  });

  it('hits the wall when casting down', () => {
    const origin = tileCenter(ROOM, 6, 55);
    const hit = castRay(ROOM, origin, Math.PI / 2, 40 * T);
    expect(Math.floor((hit.y - 1) / T)).toBe(63);
    expect(hit.y).toBeCloseTo(64 * T, 5);
  });

});

describe('infinite range (walls are the only limit)', () => {
  const ROOM_DIAG = Math.hypot(ROOM.size[0] * T, ROOM.size[1] * T);

  it('reaches across the whole corridor until a wall stops it', () => {
    // 灶房正中往北：一路到行 28 的横墙为止，远超原来的 7.5 格。
    const origin = tileCenter(ROOM, 15, 44);
    const polygon = castVisionPolygon(ROOM, origin, -Math.PI / 2, {
      fovDeg: 120,
      range: ROOM_DIAG,
      rays: 64,
    });
    const maxReach = Math.max(
      ...polygon.points.map((p) => Math.hypot(p.x - origin.x, p.y - origin.y)),
    );
    expect(maxReach).toBeGreaterThan(10 * T);
    expect(maxReach).toBeLessThan(ROOM_DIAG);
  });

  it('still stops at a wall no matter how far the ray could go', () => {
    const origin = tileCenter(ROOM, 15, 44);
    for (let i = 0; i < 48; i += 1) {
      // 正 45° 的八条射线是从格点正中擦角过去的（DDA 的平局分支），
      // 落点就是格点本身、±1px 都可能落在斜对角的格子里 —— 不在这条断言的口径内。
      if (i % 6 === 0) continue;
      const angle = -Math.PI + (i / 48) * Math.PI * 2;
      const hit = castRay(ROOM, origin, angle, ROOM_DIAG);
      const reach = Math.hypot(hit.x - origin.x, hit.y - origin.y);
      expect(reach).toBeLessThanOrEqual(ROOM_DIAG + 1);
      if (reach >= ROOM_DIAG - 1) continue; // 这个方向一路通畅，停在射程端点上
      // 停点是「墙的外沿」：往内推 1px 一定是墙格（往外推就是在下一格了）。
      const inside = { x: hit.x - Math.cos(angle) * 1, y: hit.y - Math.sin(angle) * 1 };
      const col = Math.floor(inside.x / T);
      const row = Math.floor(inside.y / T);
      const out = col < 0 || row < 0 || col >= ROOM.size[0] || row >= ROOM.size[1];
      if (!out) expect(ROOM.ascii[row]![col]).toBe('#');
    }
  });

  it('derives the same tiles from the polygon as a straight look would', () => {
    const origin = tileCenter(ROOM, 15, 44);
    const polygon = castVisionPolygon(ROOM, origin, -Math.PI / 2, {
      fovDeg: 120,
      range: ROOM_DIAG,
      rays: 96,
    });
    const tiles = tilesInPolygon(ROOM, origin, polygon.points);
    // 灶房到行 26 都是通的，行 25 才是横墙。
    expect(tiles.has(tileKey(15, 40))).toBe(true);
    expect(tiles.has(tileKey(15, 30))).toBe(true);
    expect(tiles.has(tileKey(15, 26))).toBe(true);
    expect(tiles.has(tileKey(15, 24))).toBe(true); // 从缺口穿过去
    // 行 24/25 的墙带：col 15 是缺口（通路），col 13 才是墙。
    expect(ROOM.ascii[25]![15]).toBe('.');
    // 墙本身可以算"看得见"（要照亮墙面），但墙那一侧绝对不行。
    expect(ROOM.ascii[25]![10]).toBe('#');
    expect(tiles.has(tileKey(10, 23))).toBe(false);
    // 顺着走廊能一直看到墙，说明射程已经远超原来的 7.5 格。
    expect(origin.y - tileCenter(ROOM, 15, 26).y).toBeGreaterThan(15 * T);
  });
});
