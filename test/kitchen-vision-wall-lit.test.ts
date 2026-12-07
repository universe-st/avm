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
import { tileAt, tileCenter } from '../src/map/core/room';
import type { MapPoint, RoomDef } from '../src/map/types';

/**
 * 2026-12-08 邮件 uid=249「avm-探索优化」。
 *
 * 用户原话：「目光投向墙的时候，虽然不能看到墙壁后面，但是墙至少得显示出来。
 * 不能靠近了才发现是墙。」
 *
 * 根因：`castRay()` 命中挡视线格时返回的是**进入墙格的那条格线交点（墙内缘）**，
 * `castVisionPolygon()` 的多边形止步于此；场景 `paintVision()` 只把多边形覆盖的像素
 * 从暗幕里擦掉 —— 墙格本体大部分像素在多边形外，于是墙一直埋在暗幕下。
 *
 * 契约（本文件的护栏）：射线命中墙后继续推进到**该墙格的出口格线（外沿）**，
 * 多边形盖住整块第一层墙格；墙后（第二层墙 / 墙后地板）一律在多边形外。
 * `hasLineOfSight()` / `visibleTiles()` 的判定口径不变（敌人视锥也用这套，
 * 不能因此「看穿墙」）。
 */
const T = ROOM.tileSize;

function fan(origin: MapPoint, heading: number, rangeTiles: number, rays = 96) {
  const polygon = castVisionPolygon(ROOM, origin, heading, {
    fovDeg: 120,
    range: rangeTiles * T,
    rays,
  });
  return polygon;
}

/** 扇形多边形（补上圆心，才是扇形而不是弓形）+ 点判定。 */
function pieContains(origin: MapPoint, points: readonly MapPoint[], x: number, y: number): boolean {
  return pointInPolygon([origin, ...points], x, y);
}

function centerOf(col: number, row: number): MapPoint {
  return tileCenter(ROOM, col, row);
}

describe('视锥命中墙：多边形盖住第一层墙格（邮件 249）', () => {
  it('单格墙：命中点越过墙格中心，停在墙格外沿（数值断言）', () => {
    // 柴房 (6,55) 往正南：行 63 是房间最后一行，单层外墙。
    const origin = centerOf(6, 55);
    const hit = castRay(ROOM, origin, Math.PI / 2, 20 * T);
    expect(ROOM.ascii[63]![6]).toBe('#');

    // 墙格外沿 = 64*T；墙格中心 = 63.5*T。返回点必须越过中心、落在靠外一侧。
    expect(hit.x).toBeCloseTo(6.5 * T, 5);
    expect(hit.y).toBeCloseTo(64 * T, 5);
    expect(hit.y).toBeGreaterThan(63.5 * T);
    // 命中距离 8.5 格（55.5 → 64），多推的那一格就是墙格本体。
    expect((hit.y - origin.y) / T).toBeCloseTo(8.5, 5);
    // 再往里 1px 就是墙（不是「停在墙前面」）。
    expect(ROOM.ascii[Math.floor((hit.y - 1) / T)]![6]).toBe('#');
  });

  it('多格厚墙：只推进第一层，不打到更远的墙', () => {
    // 柴房 (6,58) 往正东：列 29/30/31 是三层厚外墙（房间右边界）。
    const origin = centerOf(6, 58);
    expect(ROOM.ascii[58]![29]).toBe('#');
    expect(ROOM.ascii[58]![30]).toBe('#');
    expect(ROOM.ascii[58]![31]).toBe('#');
    const hit = castRay(ROOM, origin, 0, 40 * T);

    // 第一层的出口格线 = 30*T（也就是第二层的入口）。
    expect(hit.x).toBeCloseTo(30 * T, 5);
    expect(hit.y).toBeCloseTo(58.5 * T, 5);
    expect(hit.x).toBeLessThan(31 * T);
    expect(ROOM.ascii[58]![Math.floor((hit.x - 1) / T)]).toBe('#');

    const polygon = fan(origin, 0, 26);
    // 第一层墙心在多边形里（要照亮整块墙砖），第二/第三层墙心必须在外面。
    expect(pieContains(origin, polygon.points, 29.5 * T, 58.5 * T)).toBe(true);
    expect(pieContains(origin, polygon.points, 30.5 * T, 58.5 * T)).toBe(false);
    expect(pieContains(origin, polygon.points, 31.5 * T, 58.5 * T)).toBe(false);
  });

  it('面朝墙：多边形盖住整块墙格，第二层墙与墙后地板都在外面', () => {
    // 柴房 (7,55) 往正北：行 49/48 是两道横墙（cols 0–13），缺口在 14–17。
    const origin = centerOf(7, 55);
    const polygon = fan(origin, -Math.PI / 2, 12);
    // 第一层墙心 (7,49) 必须亮（旧实现这里是 false —— 就是用户报的现象）。
    expect(pieContains(origin, polygon.points, 7.5 * T, 49.5 * T)).toBe(true);
    // 第二层墙 (7,48) 与墙后第一格地板 (7,47) 必须黑。
    expect(pieContains(origin, polygon.points, 7.5 * T, 48.5 * T)).toBe(false);
    expect(pieContains(origin, polygon.points, 7.5 * T, 47.5 * T)).toBe(false);
    // 墙前地板仍然亮。
    expect(pieContains(origin, polygon.points, 7.5 * T, 50.5 * T)).toBe(true);
  });

  it('tilesInPolygon：包含墙格，不包含墙后第一格', () => {
    const origin = centerOf(7, 55);
    const polygon = fan(origin, -Math.PI / 2, 12);
    const tiles = tilesInPolygon(ROOM, origin, polygon.points);

    expect(tiles.has(tileKey(7, 49))).toBe(true); // 第一层墙
    expect(tiles.has(tileKey(7, 50))).toBe(true); // 墙前地板
    expect(tiles.has(tileKey(7, 48))).toBe(false); // 第二层墙
    expect(tiles.has(tileKey(7, 47))).toBe(false); // 墙后第一格地板
    expect(tiles.has(tileKey(7, 46))).toBe(false);
  });

  it('斜射 / 墙角：墙后一格的中心永远在多边形外，也不进格子集合', () => {
    // 泛化检查：对每个「目标格中心」，沿原点→格心打一条射线；
    // 若第一个挡视线格明显更近（≥半格），这格就是「隔着墙」，
    // 它的中心必须在多边形外、也不在 tilesInPolygon 里。
    const origins: readonly (readonly [number, number])[] = [
      [7, 55], // 两道横墙前
      [6, 58], // 三层厚右墙前
      [13, 50], // 横墙缺口左侧（墙角贴脸）
      [18, 51], // 缺口右侧墙角
      [14, 48], // 站在门洞里
      [15, 50], // 门洞前
      [10, 20], // 备膳间
      [25, 41], // 东侧案台旁
      [7, 10], // 库房
      [15, 30], // 灶房中部
    ];
    const headings = [
      -Math.PI / 2,
      -Math.PI / 4,
      0,
      Math.PI / 4,
      Math.PI / 2,
      (Math.PI * 3) / 4,
      Math.PI,
      (-Math.PI * 3) / 4,
    ] as const;

    let leaks: string[] = [];
    let checked = 0;
    for (const [col, row] of origins) {
      const origin = centerOf(col, row);
      for (const heading of headings) {
        const polygon = fan(origin, heading, 14);
        const tiles = tilesInPolygon(ROOM, origin, polygon.points);
        const box = polygon.points.reduce(
          (acc, p) => ({
            minX: Math.min(acc.minX, p.x),
            minY: Math.min(acc.minY, p.y),
            maxX: Math.max(acc.maxX, p.x),
            maxY: Math.max(acc.maxY, p.y),
          }),
          {
            minX: origin.x,
            minY: origin.y,
            maxX: origin.x,
            maxY: origin.y,
          },
        );
        const minCol = Math.max(0, Math.floor(box.minX / T));
        const maxCol = Math.min(ROOM.size[0] - 1, Math.floor(box.maxX / T));
        const minRow = Math.max(0, Math.floor(box.minY / T));
        const maxRow = Math.min(ROOM.size[1] - 1, Math.floor(box.maxY / T));
        for (let r = minRow; r <= maxRow; r += 1) {
          for (let c = minCol; c <= maxCol; c += 1) {
            if (c === col && r === row) continue;
            const center = tileCenter(ROOM, c, r);
            const dx = center.x - origin.x;
            const dy = center.y - origin.y;
            const distance = Math.hypot(dx, dy);
            if (distance <= T) continue;
            // 沿「原点 → 格心」这一条线，第一个挡视线格停在哪？
            const hit = castRay(ROOM, origin, Math.atan2(dy, dx), distance);
            const stop = Math.hypot(hit.x - origin.x, hit.y - origin.y);
            // 停在半格以外 => 这格被墙挡在后面（贴着格子边缘擦过去的擦边不算）。
            if (stop >= distance - T * 0.5) continue;
            const cell = tileAt(ROOM, c, r);
            if (!cell) continue;
            const angle = Math.atan2(dy, dx);
            // 45° 正对格点擦角：视线判定本身是临界值（左右各偏 0.09° 就能穿过去），
            // 不算「墙后透光」，跳过这种退化用例。
            const stopAt = (a: number): number => {
              const p = castRay(ROOM, origin, a, distance);
              return Math.hypot(p.x - origin.x, p.y - origin.y);
            };
            if (stopAt(angle - 0.0015) > distance - T * 0.25) continue;
            if (stopAt(angle + 0.0015) > distance - T * 0.25) continue;
            // 射线撞上的第一块挡视线格（停点往里 1px 所在的格）。
            const first = {
              col: Math.floor((hit.x - Math.cos(angle)) / T),
              row: Math.floor((hit.y - Math.sin(angle)) / T),
            };
            checked += 1;
            if (cell.char === '#') {
              // 墙格：只有「射线上第一块被撞的墙」才允许被照亮（第一层）；
              // 墙带里更深的那几层同样不能亮。
              if (first.col === c && first.row === r) continue;
              if (tiles.has(tileKey(c, r)) || pieContains(origin, polygon.points, center.x, center.y)) {
                leaks.push(`${col},${row} → ${c},${r} 墙带第二层 stop=${(stop / T).toFixed(2)}t`);
              }
              continue;
            }
            if (tiles.has(tileKey(c, r)) || pieContains(origin, polygon.points, center.x, center.y)) {
              leaks.push(`${col},${row} → ${c},${r} 墙后 stop=${(stop / T).toFixed(2)}t`);
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(leaks).toHaveLength(0);
  });

  it('面朝墙时第一层墙格一定要进格子集合（四个正方向）', () => {
    const cases: readonly { at: readonly [number, number]; heading: number; wall: readonly [number, number] }[] = [
      { at: [7, 55], heading: -Math.PI / 2, wall: [7, 49] },
      { at: [6, 58], heading: 0, wall: [29, 58] },
      { at: [6, 55], heading: Math.PI / 2, wall: [6, 63] },
      { at: [7, 55], heading: Math.PI, wall: [2, 55] },
    ];
    for (const item of cases) {
      const origin = centerOf(item.at[0], item.at[1]);
      const polygon = fan(origin, item.heading, 26);
      const tiles = tilesInPolygon(ROOM, origin, polygon.points);
      const center = centerOf(item.wall[0], item.wall[1]);
      expect(ROOM.ascii[item.wall[1]]![item.wall[0]]).toBe('#');
      // 墙格本体被照亮（格子判定 + 渲染几何两处都要）。
      expect(tiles.has(tileKey(item.wall[0], item.wall[1]))).toBe(true);
      expect(pieContains(origin, polygon.points, center.x, center.y)).toBe(true);
    }
  });

  it('视线判定没变：hasLineOfSight 仍然穿不过墙（敌人视锥不会看穿墙）', () => {
    // 墙后地板的格心依旧「看不见」—— 敌人不会因为渲染改了就看到墙后的人。
    expect(hasLineOfSight(ROOM, centerOf(7, 55), centerOf(7, 47))).toBe(false);
    expect(hasLineOfSight(ROOM, centerOf(6, 58), centerOf(31, 58))).toBe(false);
    // 墙前地板和墙格自身（终点豁免）仍然「看得见」。
    expect(hasLineOfSight(ROOM, centerOf(7, 55), centerOf(7, 50))).toBe(true);
    expect(hasLineOfSight(ROOM, centerOf(7, 55), centerOf(7, 49))).toBe(true);
  });

  it('合成小房间：单格墙 / 双层墙的出口格线都只多推一格', () => {
    const room: RoomDef = {
      id: 'test.vision.wall',
      chapter: 'ch01',
      title: '视野测试箱',
      size: [8, 8],
      tileSize: T,
      origin: { x: 0, y: 0 },
      ascii: [
        '########',
        '##..####',
        '#....###',
        '#..#####',
        '#....###',
        '#....###',
        '#..#####',
        '########',
      ],
      spawn: { at: [1, 5], facing: 'up' },
      interactables: [],
    };
    const origin = tileCenter(room, 1, 5);
    // 正北：行 4/3/2 可走，行 1 第一层墙（col 1），行 0 第二层墙。
    expect(room.ascii[1]![1]).toBe('#');
    const hit = castRay(room, origin, -Math.PI / 2, 8 * T);
    expect(hit.y).toBeCloseTo(1 * T, 5); // 第一层的出口格线 = 第二层的入口
    const polygon = castVisionPolygon(room, origin, -Math.PI / 2, { fovDeg: 90, range: 8 * T, rays: 64 });
    const tiles = tilesInPolygon(room, origin, polygon.points);
    expect(tiles.has(tileKey(1, 1))).toBe(true); // 第一层墙亮
    expect(tiles.has(tileKey(1, 0))).toBe(false); // 第二层墙黑
  });
});