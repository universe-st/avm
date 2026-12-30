import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  castRayHit,
  castVisionPolygon,
  hasLineOfSight,
  isSightBlockedTile,
  pointInPolygon,
  tileKey,
  tilesInPolygon,
  type VisionPolygon,
} from '../src/map/core/vision';
import type { MapPoint } from '../src/map/types';
import { CH01_KITCHEN_ROOM as ROOM } from '../src/map/rooms/ch01-kitchen';
import { tileAt, tileCenter } from '../src/map/core/room';
import type { RoomDef } from '../src/map/types';

/**
 * 2026-12-08 邮件 uid=250「回复：avm-探索优化」。
 *
 * 用户原话：「我当然希望「墙砖四角也全亮」，不要那种锯齿样子。」
 *
 * 上一轮（249）让 `castRay()` 命中墙后推进到该墙格的**外沿**，多边形因此盖住整块
 * 第一层墙格。但多边形是一条折线：射线斜着从墙格**侧面**出射时，停点落在格子边上
 * 而不是角上，相邻两条射线之间一拉弦就把这格的远角切掉 —— 一串墙砖看过去就是一排
 * V 形黑口（`before-closeup.png`）。
 *
 * 本轮契约：`castVisionPolygon()` 额外上报 `wallTiles`（本帧命中的**第一层**墙格），
 * 场景 `paintVision()` 在画完多边形后再把这些格子的**整格矩形**补擦 / 补绘一遍
 * （同时写进探索遮罩）。所以「可见区域」= 扇形多边形 ∪ 这些墙格的整格矩形。
 *
 * 为什么不会漏光到墙后：补的矩形 == 该墙格自己的占地（fog 空间里 96/8=12 的整数方框），
 * 一像素都不越界；而这格是射线撞到的**第一格**，它的像素面本来就是视线终点。
 * 本文件的第三条用例把这句话钉成数值：墙后（第二层墙 / 墙后地板）的**格心**
 * 既不在多边形里、也不在任何一个补齐矩形里。
 */
const SOURCE = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
const T = ROOM.tileSize;

function fan(origin: MapPoint, heading: number, rangeTiles = 14, rays = 96): VisionPolygon {
  return castVisionPolygon(ROOM, origin, heading, { fovDeg: 120, range: rangeTiles * T, rays });
}

function centerOf(col: number, row: number): MapPoint {
  return tileCenter(ROOM, col, row);
}

function cornersOf(col: number, row: number, inset = 1): MapPoint[] {
  return [
    { x: col * T + inset, y: row * T + inset },
    { x: (col + 1) * T - inset, y: row * T + inset },
    { x: col * T + inset, y: (row + 1) * T - inset },
    { x: (col + 1) * T - inset, y: (row + 1) * T - inset },
  ];
}

/** 场景里「被擦亮」的判定：扇形多边形内 ∪ 命中的第一层墙格整格。 */
function litBy(
  origin: MapPoint,
  polygon: VisionPolygon,
  x: number,
  y: number,
  tileSize = T,
): boolean {
  if (pointInPolygon([origin, ...polygon.points], x, y)) return true;
  const col = Math.floor(x / tileSize);
  const row = Math.floor(y / tileSize);
  return polygon.wallTiles.some((wall) => wall.col === col && wall.row === row);
}

describe('视锥命中的第一层墙格：整格四角全亮（邮件 250）', () => {
  it('castRayHit()：撞墙时同时报出「停在哪一格」', () => {
    // 柴房 (7,55) 往正北：行 49 是第一层墙（缺口在 14–17），行 48 是第二层。
    const hit = castRayHit(ROOM, centerOf(7, 55), -Math.PI / 2, 20 * T);
    expect(hit.wall).toEqual({ col: 7, row: 49 });
    expect(hit.point.y).toBeCloseTo(49 * T, 5); // 墙格外沿

    // 三层厚墙：只报第一层（列 29），不是 30/31。
    expect(castRayHit(ROOM, centerOf(6, 58), 0, 40 * T).wall).toEqual({ col: 29, row: 58 });

    // 一路通畅：wall = null（射程端点）。
    expect(castRayHit(ROOM, centerOf(6, 55), 0, 4 * T).wall).toBeNull();

    // 起点就在墙里：不报整格（否则会把整片点亮）。
    expect(castRayHit(ROOM, centerOf(7, 49), -Math.PI / 2, 8 * T).wall).toBeNull();
  });

  it('正对墙：命中格四角都在可见区域里（几何 + 格子集合）', () => {
    const origin = centerOf(10, 21);
    const polygon = fan(origin, -Math.PI / 2);
    const tiles = tilesInPolygon(ROOM, origin, polygon.points, polygon.wallTiles);
    expect(ROOM.ascii[15]![10]).toBe('#');
    expect(polygon.wallTiles).toContainEqual({ col: 10, row: 15 });
    for (const corner of cornersOf(10, 15)) {
      expect(litBy(origin, polygon, corner.x, corner.y)).toBe(true);
    }
    expect(tiles.has(tileKey(10, 15))).toBe(true);
  });

  it('斜视墙角的墙砖：四角全亮 —— 这是上一版会露出 V 形黑口的格子', () => {
    // (6,20) 斜上右 40°：命中行 15 的横墙，(11,15) 的**上**两角在上一版是黑的
    // （射线从这格的左右侧面出射，停点落在格子边上）。
    const origin = centerOf(6, 20);
    const polygon = fan(origin, -0.7);
    expect(ROOM.ascii[15]![11]).toBe('#');
    expect(polygon.wallTiles).toContainEqual({ col: 11, row: 15 });
    for (const corner of cornersOf(11, 15)) {
      expect(litBy(origin, polygon, corner.x, corner.y)).toBe(true);
    }
    // 上一版的证据：这格的上两角在纯多边形里是**黑的**（所以必须靠补齐）。
    const pieOnly = [origin, ...polygon.points];
    const topLeft = cornersOf(11, 15)[0]!;
    expect(pointInPolygon(pieOnly, topLeft.x, topLeft.y)).toBe(false);

    // 同一帧里命中的每一格都一样：四角全亮。
    for (const wall of polygon.wallTiles) {
      for (const corner of cornersOf(wall.col, wall.row)) {
        expect(litBy(origin, polygon, corner.x, corner.y)).toBe(true);
      }
    }
  });

  it('扫描 18 站位 × 24 朝向：命中的墙格全是真墙、四角全亮、且都在格子集合里', () => {
    const origins: readonly (readonly [number, number])[] = [
      [7, 55],
      [6, 58],
      [13, 50],
      [18, 51],
      [14, 48],
      [15, 50],
      [10, 20],
      [25, 41],
      [7, 10],
      [15, 30],
      [6, 20],
      [10, 21],
      [25, 26],
      [7, 20],
      [15, 36],
      [15, 44],
      [10, 23],
      [13, 40],
    ];
    let checked = 0;
    const problems: string[] = [];
    for (const [col, row] of origins) {
      if (isSightBlockedTile(ROOM, col, row)) continue;
      const origin = centerOf(col, row);
      for (let i = 0; i < 24; i += 1) {
        const heading = (i / 24) * Math.PI * 2 - Math.PI;
        const polygon = fan(origin, heading);
        const tiles = tilesInPolygon(ROOM, origin, polygon.points, polygon.wallTiles);
        for (const wall of polygon.wallTiles) {
          checked += 1;
          const key = `${wall.col},${wall.row}`;
          const cell = tileAt(ROOM, wall.col, wall.row);
          if (!cell || cell.char !== '#') problems.push(`${key} 不是墙格（${col},${row} h=${heading.toFixed(2)}）`);
          if (!tiles.has(key)) problems.push(`${key} 不在 tilesInPolygon（${col},${row} h=${heading.toFixed(2)}）`);
          const dark = cornersOf(wall.col, wall.row).filter(
            (corner) => !litBy(origin, polygon, corner.x, corner.y),
          );
          if (dark.length > 0) {
            problems.push(`${key} 有 ${dark.length} 个角没亮（${col},${row} h=${heading.toFixed(2)}）`);
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(problems).toHaveLength(0);
  });

  it('厚度 >1 的墙：第二层墙与墙后地板连四角都不许亮', () => {
    // 柴房 (7,55) 正北：行 49 是第一层，行 48 是第二层，行 47 是墙后地板。
    const origin = centerOf(7, 55);
    const polygon = fan(origin, -Math.PI / 2);
    const tiles = tilesInPolygon(ROOM, origin, polygon.points, polygon.wallTiles);
    expect(ROOM.ascii[49]![7]).toBe('#');
    expect(ROOM.ascii[48]![7]).toBe('#');
    expect(polygon.wallTiles).toContainEqual({ col: 7, row: 49 });
    expect(polygon.wallTiles).not.toContainEqual({ col: 7, row: 48 });
    for (const tile of [
      { col: 7, row: 48 },
      { col: 7, row: 47 },
    ]) {
      for (const corner of cornersOf(tile.col, tile.row)) {
        expect(litBy(origin, polygon, corner.x, corner.y)).toBe(false);
      }
      expect(tiles.has(tileKey(tile.col, tile.row))).toBe(false);
    }

    // 三层厚外墙：列 29 是第一层，30/31 连角都不许亮。
    const east = centerOf(6, 58);
    const eastPolygon = fan(east, 0, 26);
    const eastTiles = tilesInPolygon(ROOM, east, eastPolygon.points, eastPolygon.wallTiles);
    expect(eastPolygon.wallTiles).toContainEqual({ col: 29, row: 58 });
    for (const col of [30, 31]) {
      for (const corner of cornersOf(col, 58)) {
        expect(litBy(east, eastPolygon, corner.x, corner.y)).toBe(false);
      }
      expect(eastTiles.has(tileKey(col, 58))).toBe(false);
    }
  });

  it('墙后第一格的中心仍在可见区域外（10 站位 × 8 朝向，与上一轮同口径且不变差）', () => {
    const origins: readonly (readonly [number, number])[] = [
      [7, 55],
      [6, 58],
      [13, 50],
      [18, 51],
      [14, 48],
      [15, 50],
      [10, 20],
      [25, 41],
      [7, 10],
      [15, 30],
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

    const leaks: string[] = [];
    let checked = 0;
    for (const [col, row] of origins) {
      const origin = centerOf(col, row);
      for (const heading of headings) {
        const polygon = fan(origin, heading);
        const tiles = tilesInPolygon(ROOM, origin, polygon.points, polygon.wallTiles);
        const box = polygon.points.reduce(
          (acc, p) => ({
            minX: Math.min(acc.minX, p.x),
            minY: Math.min(acc.minY, p.y),
            maxX: Math.max(acc.maxX, p.x),
            maxY: Math.max(acc.maxY, p.y),
          }),
          { minX: origin.x, minY: origin.y, maxX: origin.x, maxY: origin.y },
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
            const hit = castRayHit(ROOM, origin, Math.atan2(dy, dx), distance);
            const stop = Math.hypot(hit.point.x - origin.x, hit.point.y - origin.y);
            // 停在半格以外 => 这格被墙挡在后面（贴边擦过的不算）。
            if (stop >= distance - T * 0.5) continue;
            const cell = tileAt(ROOM, c, r);
            if (!cell) continue;
            const angle = Math.atan2(dy, dx);
            // 正 45° 从格点擦角：视线判定本身是临界值，跳过这种退化用例（与 249 同口径）。
            const stopAt = (a: number): number => {
              const p = castRayHit(ROOM, origin, a, distance);
              return Math.hypot(p.point.x - origin.x, p.point.y - origin.y);
            };
            if (stopAt(angle - 0.0015) > distance - T * 0.25) continue;
            if (stopAt(angle + 0.0015) > distance - T * 0.25) continue;
            const first = {
              col: Math.floor((hit.point.x - Math.cos(angle)) / T),
              row: Math.floor((hit.point.y - Math.sin(angle)) / T),
            };
            checked += 1;
            // 墙后（含墙带的第二层）：格心既不许多边形内，也不许落在任何补齐矩形里。
            if (cell.char === '#') {
              if (first.col === c && first.row === r) continue;
              expect(
                polygon.wallTiles,
                `站位 ${col},${row} 朝向 ${heading.toFixed(2)}：墙带第二层 ${c},${r} 进了 wallTiles`,
              ).not.toContainEqual({ col: c, row: r });
              if (litBy(origin, polygon, center.x, center.y)) {
                leaks.push(`${col},${row} → ${c},${r} 墙带第二层 stop=${(stop / T).toFixed(2)}t`);
              }
              continue;
            }
            if (litBy(origin, polygon, center.x, center.y) || tiles.has(tileKey(c, r))) {
              leaks.push(`${col},${row} → ${c},${r} 墙后 stop=${(stop / T).toFixed(2)}t`);
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(leaks).toHaveLength(0);
  });

  it('贴墙擦角（45° 两侧）：墙后的格子一格都不亮', () => {
    // 合成房间：cols 3–5 / rows 3–4 是一块墙。(6,5) 站着往左上 45° 正好擦过
    // 这块墙的右下角 —— 就是「贴墙擦角」最刁钻的角度。
    const room: RoomDef = {
      id: 'test.vision.corner',
      chapter: 'ch01',
      title: '擦角测试箱',
      size: [9, 9],
      tileSize: T,
      origin: { x: 0, y: 0 },
      ascii: [
        '#########',
        '#.......#',
        '#.......#',
        '#..###..#',
        '#..###..#',
        '#.......#',
        '#.......#',
        '#.......#',
        '#########',
      ],
      spawn: { at: [6, 5], facing: 'up' },
      interactables: [],
    };
    const origin = tileCenter(room, 6, 5);
    for (const heading of [-Math.PI / 4, -0.75, -0.8, -0.6, Math.PI / 4]) {
      const polygon = castVisionPolygon(room, origin, heading, {
        fovDeg: 120,
        range: 12 * T,
        rays: 96,
      });
      const tiles = tilesInPolygon(room, origin, polygon.points, polygon.wallTiles);
      const lit = (c: number, r: number): boolean =>
        litBy(origin, polygon, (c + 0.5) * T, (r + 0.5) * T, T) ||
        tiles.has(`${c},${r}`);
      // 墙块**后面**（玩家在右下方，墙块上方那一片）一格都不许亮。
      for (const behind of [
        [3, 2],
        [4, 2],
        [5, 2],
        [3, 1],
        [4, 1],
        [5, 1],
      ] as const) {
        expect(
          lit(behind[0], behind[1]),
          `heading ${heading.toFixed(2)} 照亮了墙后的 ${behind.join(',')}`,
        ).toBe(false);
      }
      // 墙块自身：只有被射到的第一层格允许亮，且必须整格（四角）亮。
      for (const wall of polygon.wallTiles) {
        expect(room.ascii[wall.row]![wall.col]).toBe('#');
        for (const corner of cornersOf(wall.col, wall.row)) {
          expect(litBy(origin, polygon, corner.x, corner.y, T)).toBe(true);
        }
      }
    }
  });

  it('贴墙擦角（真实地图）：沿墙带斜看，墙后地板仍是全黑', () => {
    // 灶房 (7,54) 贴着墙块（cols 4–6 / rows 51–53）往左上斜看：
    // 视线贴着墙块的右下角擦过去，墙块上方（行 50 / 行 49 之外）不许亮。
    const origin = centerOf(7, 54);
    for (const heading of [-2.30, -2.36, -2.42]) {
      const polygon = fan(origin, heading);
      const tiles = tilesInPolygon(ROOM, origin, polygon.points, polygon.wallTiles);
      for (const behind of [
        [5, 50],
        [6, 50],
        [5, 49],
      ] as const) {
        const center = centerOf(behind[0], behind[1]);
        expect(litBy(origin, polygon, center.x, center.y)).toBe(false);
        expect(tiles.has(tileKey(behind[0], behind[1]))).toBe(false);
      }
    }
  });

  it('场景接线：补整格写在 paintVision() 里（暗幕 + 探索遮罩同源），tilesInPolygon 也吃 wallTiles', () => {
    // 静态护栏：`paintVision()` 是「擦暗幕」和「写探索遮罩」共用的那一支笔。
    // 补整格必须落在这里 —— 只重画暗幕的话，战斗回来 / 重进时墙砖又变黑。
    const at = SOURCE.indexOf('private paintVision(');
    expect(at).toBeGreaterThanOrEqual(0);
    const body = SOURCE.slice(at, at + 4000);
    expect(body).toMatch(/for \(const wall of polygon\.wallTiles\)/);
    expect(body).toMatch(/fillRect\(\s*wall\.col \* size, wall\.row \* size, size, size,?\s*\)/);
    // 整格 = 12 个 fog 像素（96 / 8），不许加/减 epsilon（加一点就会漏到墙后那一格）。
    expect(body).toMatch(/const size = this\.room\.tileSize \/ Ch01KitchenScene\.FOG_RT_SCALE;/);
    // 格子判定跟渲染同源：wallTiles 也要进 tilesInPolygon，否则「画亮了、visible 里没有」。
    expect(SOURCE).toMatch(
      /tilesInPolygon\(this\.room, player\.position, polygon\.points, polygon\.wallTiles\)/,
    );
    // 不许换回「整体调亮暗幕」那条路：底色仍是 #05060a，已探索压暗仍是 0.72。
    expect(SOURCE).toMatch(/ctx\.fillStyle = '#05060a';/);
    expect(SOURCE).toMatch(/EXPLORED_DIM = 0\.72/);
  });

  it('视线判定没变：hasLineOfSight 仍然穿不过墙（敌人视锥不会看穿墙）', () => {
    expect(hasLineOfSight(ROOM, centerOf(7, 55), centerOf(7, 47))).toBe(false);
    expect(hasLineOfSight(ROOM, centerOf(6, 58), centerOf(31, 58))).toBe(false);
    expect(hasLineOfSight(ROOM, centerOf(7, 55), centerOf(7, 50))).toBe(true);
    expect(hasLineOfSight(ROOM, centerOf(7, 55), centerOf(7, 49))).toBe(true);
  });
});