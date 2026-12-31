import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: { Textures: { FilterMode: { LINEAR: 0, NEAREST: 1 } } },
}));

import {
  CINING_FOG_TILE_GRID,
  circleIntersectsRect,
  fogTileBounds,
  fogTileIntersects,
  polygonIntersectsRect,
} from '../src/world/cining-fog';

describe('白雾分块（4×4）与脏块判定（纯函数）', () => {
  it('576×864 雾面切成 4×4 共 16 块，恰好无缝覆盖整图', () => {
    const tiles = fogTileBounds(576, 864);
    expect(CINING_FOG_TILE_GRID).toBe(4);
    expect(tiles).toHaveLength(16);
    expect(tiles.every((t) => t.width === 144 && t.height === 216)).toBe(true);
    expect(tiles[0]).toMatchObject({ col: 0, row: 0, x: 0, y: 0 });
    expect(tiles[15]).toMatchObject({ col: 3, row: 3, x: 432, y: 648 });
    // 覆盖面积 = 整图
    const area = tiles.reduce((sum, t) => sum + t.width * t.height, 0);
    expect(area).toBe(576 * 864);
  });

  it('多边形与矩形相交：含角点在多边形内、顶点在矩形内、边交叉；不相交返回 false', () => {
    // 三角形 (0,0)-(100,0)-(0,100)
    const tri = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }];
    expect(polygonIntersectsRect(tri, { x: 10, y: 10, width: 10, height: 10 })).toBe(true); // 角点在多边形内
    expect(polygonIntersectsRect(tri, { x: -10, y: -10, width: 30, height: 30 })).toBe(true); // 顶点在矩形内
    expect(polygonIntersectsRect(tri, { x: 40, y: -10, width: 20, height: 15 })).toBe(true); // 边与底边相交
    expect(polygonIntersectsRect(tri, { x: 200, y: 200, width: 10, height: 10 })).toBe(false);
    expect(polygonIntersectsRect(tri, { x: 70, y: 70, width: 10, height: 10 })).toBe(false);
    expect(polygonIntersectsRect([{ x: 0, y: 0 }, { x: 1, y: 0 }], { x: 0, y: 0, width: 5, height: 5 })).toBe(false);
  });

  it('圆与矩形相交（含边界，切角用最近点距离）', () => {
    const rect = { x: 100, y: 100, width: 50, height: 50 };
    expect(circleIntersectsRect({ x: 90, y: 120, radius: 10 }, rect)).toBe(true); // 正好相切
    expect(circleIntersectsRect({ x: 90, y: 120, radius: 9 }, rect)).toBe(false);
    expect(circleIntersectsRect({ x: 125, y: 125, radius: 1 }, rect)).toBe(true); // 圆心在内部
    expect(circleIntersectsRect({ x: 160, y: 160, radius: 14 }, rect)).toBe(false); // 差 ~14.14
    expect(circleIntersectsRect({ x: 160, y: 160, radius: 15 }, rect)).toBe(true);
  });

  it('fogTileIntersects：只有被扇形/墙格/环境光/新揭示格碰到的分块才脏', () => {
    const tiles = fogTileBounds(576, 864);
    // 小扇形只在左上角 (0..50, 0..50)，且无墙/圆：只应命中第 0 块
    const poly = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 0, y: 50 }];
    const hit = tiles.map((t) => fogTileIntersects(t, poly, [], [])).filter(Boolean).length;
    expect(hit).toBe(1);
    // 右下角环境光圆只碰最后一块
    const onlyLast = tiles.map((t) => fogTileIntersects(t, [], [], [{ x: 560, y: 850, radius: 8 }])).filter(Boolean).length;
    expect(onlyLast).toBe(1);
    // 一处命中墙格 rect（横跨两块边界）
    const wall = { x0: 140, y0: 10, x1: 150, y1: 20 };
    const wallHit = tiles.map((t) => fogTileIntersects(t, [], [wall], [])).filter(Boolean);
    expect(wallHit).toHaveLength(2);
  });

  it('源码护栏：白雾只刷新脏块，不再整张上传/每帧刷新遮罩贴图', () => {
    const code = readFileSync('src/world/cining-fog.ts', 'utf8');
    expect(code).not.toContain('fogCanvas');
    expect(code).not.toContain('mask.refresh()');
    expect(code).not.toContain('exploredKey');
    expect(code).toContain('private lastPaintedTiles: number[] = [];');
    expect(code).toContain('const dirty = new Set<number>(this.lastPaintedTiles);');
    expect(code).toContain('if (fogTileIntersects(tile, polygonPoints, wallRects, circles)) out.push(i);');
    expect(code).toContain('this.lastPaintedTiles = this.paintedTileIndices(view.polygon, view.at, []);');
    // 建图先铺全白乳白，且刷新/销毁覆盖全部分块 key
    expect(code).toContain('this.renderAllTiles(null, null);');
    expect(code).toContain('for (const tile of this.fogTiles) {');
  });
});
