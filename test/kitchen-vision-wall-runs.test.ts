import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  castRayHit,
  castVisionPolygon,
  hasLineOfSight,
  isAngleInCone,
  isSightBlockedTile,
  pointInPolygon,
  tileKey,
  tilesInPolygon,
  type VisionPolygon,
  type WallRun,
} from '../src/map/core/vision';
import { CH01_KITCHEN_ROOM as ROOM } from '../src/map/rooms/ch01-kitchen';
import { tileCenter } from '../src/map/core/room';
import type { MapPoint, RoomDef } from '../src/map/types';

/**
 * 2026-12-09 邮件 uid=253「avm-探索问题处理」。
 *
 * 用户原话（只有一句）：
 *   「现在斜着看墙还是有黑色锯齿（左边的墙）。视野判断上应该把墙视为一个整体
 *     而不是单独的一块块。」
 *
 * 前两轮（249/250）分别修了「墙埋在暗幕里」与「一格内部的四角」。这一轮的问题是
 * **格与格之间**：`wallTiles` 只收射线正好撞到的那几格（同一条墙线上更远/更近的格子
 * 没被撞到就不补），而地面扇形又是按「墙格外沿」填色的 —— 斜着看墙时多边形边缘把墙格
 * 切掉一个角，那一格又不在 `wallTiles` 里，屏幕上就剩一块三角亮斑，一串砖看过去就是阶梯。
 *
 * 本轮契约（本文件的护栏）：
 * 1. `wallRuns`：把命中的第一层墙格沿墙面**轴向**归一成段（相邻、同层、格心能直视、
 *    方向还在视锥内才并进来）。段内没有洞。
 * 2. 「可见的第一层墙格」= `wallTiles` = `wallRuns` 的并集：一格不漏、一格不多。
 * 3. 地面扇形改用 `floorPoints`（撞墙退回到墙的迎光面），墙格像素只由整格补亮负责。
 * 4. 判定口径不动：`hasLineOfSight()` / `visibleTiles()` / `castRay()` 仍是原样，
 *    敌人视锥不会因此看穿墙；墙后（第二层墙 / 墙后地板）照旧全黑。
 */
const T = ROOM.tileSize;
const SOURCE = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
const VISION_SOURCE = readFileSync(resolve(process.cwd(), 'src/map/core/vision.ts'), 'utf8');

function fan(
  room: RoomDef,
  origin: MapPoint,
  heading: number,
  rangeTiles = 14,
  rays = 96,
): VisionPolygon {
  return castVisionPolygon(room, origin, heading, {
    fovDeg: 120,
    range: rangeTiles * T,
    rays,
  });
}

function centerOf(col: number, row: number): MapPoint {
  return tileCenter(ROOM, col, row);
}

function runCells(run: WallRun): { col: number; row: number }[] {
  const cells: { col: number; row: number }[] = [];
  for (let i = 0; i < run.length; i += 1) {
    cells.push({
      col: run.axis === 'horizontal' ? run.col + i : run.col,
      row: run.axis === 'horizontal' ? run.row : run.row + i,
    });
  }
  return cells;
}

/** 「这一格是不是 origin 看向它时撞到的第一面墙」（DDA，与 `castRayHit()` 同一口径）。 */
function isFirstWall(origin: MapPoint, col: number, row: number, range: number): boolean {
  const center = tileCenter(ROOM, col, row);
  const dx = center.x - origin.x;
  const dy = center.y - origin.y;
  const distance = Math.hypot(dx, dy);
  const hit = castRayHit(ROOM, origin, Math.atan2(dy, dx), Math.min(distance + T, range));
  return hit.wall !== null && hit.wall.col === col && hit.wall.row === row;
}

/**
 * 这条墙（合成房间）是「一条竖直直墙」：列 5，行 2–8。
 * 玩家站(9,8) 往左上斜看 —— 就是「斜着看墙」的最小复现。
 */
const STRAIGHT_ROOM: RoomDef = {
  id: 'test.vision.straight-wall',
  chapter: 'ch01',
  title: '直墙测试箱',
  size: [13, 13],
  tileSize: T,
  origin: { x: 0, y: 0 },
  // 列 5 是一条竖直直墙（上下都接到房间外壳），列 6–11 是地板，玩家站在 (9,8)。
  ascii: [
    '#############',
    '#############',
    '######......#',
    '######......#',
    '######......#',
    '######......#',
    '######......#',
    '######......#',
    '######......#',
    '#############',
    '#############',
    '#############',
    '#############',
  ],
  spawn: { at: [9, 8], facing: 'upLeft' },
  interactables: [],
};

describe('墙面段：同一条墙当一个整体补亮（邮件 253）', () => {
  it('直墙 + 斜视：补亮集合沿墙面轴向连续，没有洞', () => {
    const origin = tileCenter(STRAIGHT_ROOM, 9, 8);
    const cases: { heading: number; rangeTiles: number }[] = [
      { heading: (-3 * Math.PI) / 4, rangeTiles: 12 },
      { heading: -2.2, rangeTiles: 12 },
      { heading: -1.9, rangeTiles: 12 },
      { heading: Math.PI, rangeTiles: 12 },
      { heading: -2.0, rangeTiles: 5 },
    ];
    let checkedRuns = 0;
    for (const item of cases) {
      const polygon = castVisionPolygon(STRAIGHT_ROOM, origin, item.heading, {
        fovDeg: 120,
        range: item.rangeTiles * T,
        rays: 96,
      });
      // ① 每段沿轴向连续：格子都是墙，且相邻格在格线上相接。
      for (const run of polygon.wallRuns) {
        checkedRuns += 1;
        const cells = runCells(run);
        expect(cells).toHaveLength(run.length);
        for (const cell of cells) {
          expect(STRAIGHT_ROOM.ascii[cell.row]![cell.col]).toBe('#');
        }
        for (let i = 1; i < cells.length; i += 1) {
          const prev = cells[i - 1]!;
          const next = cells[i]!;
          const adjacent =
            run.axis === 'vertical'
              ? prev.col === next.col && next.row === prev.row + 1
              : prev.row === next.row && next.col === prev.col + 1;
          expect(adjacent, `段 ${run.axis} (${run.col},${run.row})+${run.length} 内部有洞`).toBe(true);
        }
      }
      // ② 段是极大的：段两端再往前一格都不该是「该亮却没亮」的同一层墙。
      const lit = new Set(polygon.wallTiles.map((wall) => tileKey(wall.col, wall.row)));
      for (const run of polygon.wallRuns) {
        const cells = runCells(run);
        const head = cells[0]!;
        const tail = cells[cells.length - 1]!;
        const before = run.axis === 'vertical' ? { col: head.col, row: head.row - 1 } : { col: head.col - 1, row: head.row };
        const after = run.axis === 'vertical' ? { col: tail.col, row: tail.row + 1 } : { col: tail.col + 1, row: tail.row };
        for (const outside of [before, after]) {
          const line = STRAIGHT_ROOM.ascii[outside.row];
          const char = line?.[outside.col];
          if (char !== '#') continue;
          const center = tileCenter(STRAIGHT_ROOM, outside.col, outside.row);
          const distance = Math.hypot(center.x - origin.x, center.y - origin.y);
          const inCone = isAngleInCone(Math.atan2(center.y - origin.y, center.x - origin.x), item.heading, 120);
          const visible = inCone && distance <= item.rangeTiles * T && hasLineOfSight(STRAIGHT_ROOM, origin, center);
          const first = isFirstWall(origin, outside.col, outside.row, item.rangeTiles * T);
          expect(visible && first, `段外 ${outside.col},${outside.row} 该亮却没并进段里`).toBe(false);
        }
      }
      // ③ 一格不漏：直墙上每一个「格心可见 + 第一层」的格子都在补亮集合里。
      for (let row = 2; row <= 8; row += 1) {
        const center = tileCenter(STRAIGHT_ROOM, 5, row);
        const distance = Math.hypot(center.x - origin.x, center.y - origin.y);
        if (distance > item.rangeTiles * T) continue;
        if (!isAngleInCone(Math.atan2(center.y - origin.y, center.x - origin.x), item.heading, 120)) continue;
        if (!hasLineOfSight(STRAIGHT_ROOM, origin, center)) continue;
        if (!isFirstWall(origin, 5, row, item.rangeTiles * T)) continue;
        expect(lit.has(tileKey(5, row)), `直墙 (5,${row}) 可见却没补亮（阶梯就是这么来的）`).toBe(true);
      }
      // ④ 第二层墙（列 4 在行 2–8 也是墙）一格都不许亮。
      for (let row = 2; row <= 8; row += 1) {
        if (!isFirstWall(origin, 4, row, item.rangeTiles * T)) {
          expect(lit.has(tileKey(4, row))).toBe(false);
        }
      }
    }
    expect(checkedRuns).toBeGreaterThan(6);
  });

  it('真实地图左墙斜视：可见的第一层墙格全在补亮集合里，且格心 LOS 为真', () => {
    const origins: readonly (readonly [number, number])[] = [
      [7, 21],
      [6, 44],
      [6, 55],
      [7, 54],
      [8, 47],
      [10, 45],
    ];
    const headings = [Math.PI, -2.4, -2.2, -1.9, 2.4, 2.2] as const;
    let checked = 0;
    const problems: string[] = [];
    for (const [col, row] of origins) {
      const origin = centerOf(col, row);
      for (const heading of headings) {
        const polygon = fan(ROOM, origin, heading, 12);
        const lit = new Set(polygon.wallTiles.map((wall) => tileKey(wall.col, wall.row)));
        // ① 补亮集合里没有「被别的墙挡住」的格子。
        for (const wall of polygon.wallTiles) {
          const center = tileCenter(ROOM, wall.col, wall.row);
          if (!hasLineOfSight(ROOM, origin, center)) {
            problems.push(`${col},${row} h=${heading.toFixed(2)}: ${wall.col},${wall.row} 格心 LOS 为假`);
          }
          if (ROOM.ascii[wall.row]?.[wall.col] !== '#') {
            problems.push(`${col},${row} h=${heading.toFixed(2)}: ${wall.col},${wall.row} 不是墙`);
          }
        }
        // ② 一格不漏：视野内每个「第一层 + 格心可见」的墙格都必须在补亮集合里。
        for (let r = Math.max(0, row - 12); r <= Math.min(ROOM.size[1] - 1, row + 12); r += 1) {
          for (let c = Math.max(0, col - 12); c <= Math.min(ROOM.size[0] - 1, col + 12); c += 1) {
            if (!isSightBlockedTile(ROOM, c, r)) continue;
            const center = tileCenter(ROOM, c, r);
            const distance = Math.hypot(center.x - origin.x, center.y - origin.y);
            if (distance > 12 * T) continue;
            if (!isAngleInCone(Math.atan2(center.y - origin.y, center.x - origin.x), heading, 120)) continue;
            if (!hasLineOfSight(ROOM, origin, center)) continue;
            if (!isFirstWall(origin, c, r, 12 * T)) continue;
            checked += 1;
            if (!lit.has(tileKey(c, r))) {
              problems.push(`${col},${row} h=${heading.toFixed(2)}: 可见墙格 ${c},${r} 没补亮`);
            }
          }
        }
        // ③ `wallRuns` 与 `wallTiles` 严格同源：并集相等、段之间不重叠、段内连续。
        const fromRuns = new Set<string>();
        for (const run of polygon.wallRuns) {
          for (const cell of runCells(run)) {
            const key = tileKey(cell.col, cell.row);
            if (fromRuns.has(key)) problems.push(`${col},${row}: 段重叠 ${key}`);
            fromRuns.add(key);
          }
        }
        if (fromRuns.size !== lit.size) {
          problems.push(`${col},${row} h=${heading.toFixed(2)}: wallRuns ${fromRuns.size} != wallTiles ${lit.size}`);
        }
        for (const key of lit) if (!fromRuns.has(key)) problems.push(`${col},${row}: ${key} 不在任何段里`);
      }
    }
    expect(checked).toBeGreaterThan(200);
    expect(problems).toHaveLength(0);
  });

  it('补亮集合仍然进 tilesInPolygon（渲染与格子判定同源），墙后地板不进', () => {
    const origin = centerOf(7, 54);
    for (const heading of [-2.36, -2.3, Math.PI]) {
      const polygon = fan(ROOM, origin, heading, 12);
      const tiles = tilesInPolygon(ROOM, origin, polygon.points, polygon.wallTiles);
      for (const wall of polygon.wallTiles) {
        expect(tiles.has(tileKey(wall.col, wall.row))).toBe(true);
      }
    }
    // 墙后地板：柴房 (7,55) 正北，行 49 是第一层、48 是第二层、47 是墙后地板。
    const north = fan(ROOM, centerOf(7, 55), -Math.PI / 2, 12);
    const northTiles = tilesInPolygon(ROOM, centerOf(7, 55), north.points, north.wallTiles);
    for (const key of [tileKey(6, 47), tileKey(7, 47), tileKey(7, 48), tileKey(6, 48)]) {
      expect(northTiles.has(key)).toBe(false);
    }
    expect(northTiles.has(tileKey(7, 49))).toBe(true);
    // 正北方那一段墙带（行 49、列 7–13）必须整段连续补亮。
    const band = north.wallTiles
      .filter((wall) => wall.row === 49 && wall.col >= 7 && wall.col <= 13)
      .map((wall) => wall.col)
      .sort((a, b) => a - b);
    expect(band).toEqual([7, 8, 9, 10, 11, 12, 13]);
  });

  it('地面扇形的填充口径退到墙的迎光面（floorPoints），判定口径仍停在墙格外沿', () => {
    // 合成房间：一条**没有缺口**的横墙（行 5），人在下面正对着它。
    const room: RoomDef = {
      id: 'test.vision.flat-wall',
      chapter: 'ch01',
      title: '平墙测试箱',
      size: [15, 15],
      tileSize: T,
      origin: { x: 0, y: 0 },
      ascii: [
        '###############',
        '###############',
        '###############',
        '###############',
        '###############',
        '###############',
        '...............',
        '...............',
        '...............',
        '...............',
        '...............',
        '...............',
        '...............',
        '###############',
        '###############',
      ],
      spawn: { at: [7, 10], facing: 'up' },
      interactables: [],
    };
    const origin = tileCenter(room, 7, 10);
    const polygon = castVisionPolygon(room, origin, -Math.PI / 2, {
      fovDeg: 120,
      range: 12 * T,
      rays: 96,
    });
    expect(polygon.floorPoints).toHaveLength(polygon.points.length);
    // 墙在行 5：判定点停在墙格外沿 y = 5·T，填充点退到迎光面 y = 6·T。
    const pointYs = polygon.points.map((p) => p.y / T);
    const floorYs = polygon.floorPoints.map((p) => p.y / T);
    expect(Math.min(...pointYs)).toBeCloseTo(5, 5);
    expect(Math.min(...floorYs)).toBeCloseTo(6, 5);
    // 迎光面永远不比判定点更远（填充只会更保守，不会把墙后拉进来）。
    for (let i = 0; i < polygon.points.length; i += 1) {
      const a = polygon.points[i]!;
      const b = polygon.floorPoints[i]!;
      expect(Math.hypot(b.x - origin.x, b.y - origin.y)).toBeLessThanOrEqual(
        Math.hypot(a.x - origin.x, a.y - origin.y) + 1e-6,
      );
    }
    // 扇形（floorPoints + 圆心）里不能再含墙后的像素：墙格中心、墙后地板的格心都不在里面。
    const pie = [origin, ...polygon.floorPoints];
    expect(pointInPolygon(pie, 7.5 * T, 5.5 * T)).toBe(false);
    expect(pointInPolygon(pie, 7.5 * T, 4.5 * T)).toBe(false);
  });

  it('场景接线：扇形用 floorPoints 填、墙面按 wallTiles 整格补（暗幕 + 探索遮罩同源）', () => {
    const at = SOURCE.indexOf('private paintVision(');
    expect(at).toBeGreaterThanOrEqual(0);
    const body = SOURCE.slice(at, at + 4200);
    // 填色口径：地面扇形从 floorPoints 画（撞墙退到迎光面）。
    expect(body).toMatch(/if \(polygon\.floorPoints\.length >= 3\)/);
    expect(body).toMatch(/for \(const point of polygon\.floorPoints\)/);
    // 墙面口径：命中的第一层墙格整格补亮（wallTiles 已经是墙面段的并集）。
    expect(body).toMatch(/for \(const wall of polygon\.wallTiles\)/);
    expect(body).toMatch(/fillRect\(\s*wall\.col \* size, wall\.row \* size, size, size,?\s*\)/);
    expect(body).toMatch(/const size = this\.room\.tileSize \/ Ch01KitchenScene\.FOG_RT_SCALE;/);
    // 格子判定跟渲染同源：wallTiles 也要进 tilesInPolygon。
    expect(SOURCE).toMatch(
      /tilesInPolygon\(this\.room, player\.position, polygon\.points, polygon\.wallTiles\)/,
    );
    // 唯一真值在 vision.ts：段是在那儿归一出来的，场景不许自己拼格子。
    expect(VISION_SOURCE).toMatch(/const wallRuns = buildWallRuns\(/);
    expect(VISION_SOURCE).toMatch(/readonly wallRuns: readonly WallRun\[\]/);
    // 不许走「整体调亮暗幕 / 给墙加自发光」那条路。
    expect(SOURCE).toMatch(/ctx\.fillStyle = '#05060a';/);
    expect(SOURCE).toMatch(/EXPLORED_DIM = 0\.72/);
  });

  it('视线判定没变：hasLineOfSight 仍然穿不过墙', () => {
    expect(hasLineOfSight(ROOM, centerOf(7, 55), centerOf(7, 47))).toBe(false);
    expect(hasLineOfSight(ROOM, centerOf(7, 55), centerOf(7, 49))).toBe(true);
    expect(hasLineOfSight(ROOM, centerOf(6, 55), centerOf(2, 55))).toBe(true);
  });
});