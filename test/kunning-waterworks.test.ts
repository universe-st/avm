import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KUNNING_LION_INITIAL, KUNNING_LION_TARGET } from '../src/map/core/kunning-puzzle';
import { KUNNING_POINTS, KUNNING_ROOM } from '../src/map/rooms/ch01-kunning';
import { tileCenter } from '../src/map/core/room';
import {
  KUNNING_LION_BOWLS_TILE,
  KUNNING_LOTUS_POND_TILE_RECTS,
  KUNNING_WATER_OUTLET_OFFSET_TILES,
  KUNNING_WATERWORKS_LINKS,
  distancePointToSegment,
  kunningWaterworksLayout,
  samplePolyline,
} from '../src/world/kunning-waterworks';

describe('坤宁宫四狮引泉：水系纯几何', () => {
  const room = KUNNING_ROOM;
  const tile = room.tileSize;
  const layout = kunningWaterworksLayout(room, tile);

  it('四狮基座与 KUNNING_POINTS.lions 一一对应，朝向正解方向偏 0.69 格得渠口', () => {
    expect(layout.bases).toHaveLength(4);
    expect(layout.outlets).toHaveLength(4);
    expect(layout.bowls).toHaveLength(4);
    expect(layout.inlets).toHaveLength(4);
    expect(KUNNING_POINTS.lions).toEqual([
      [29, 37],
      [35, 37],
      [35, 51],
      [29, 51],
    ]);
    for (let i = 0; i < 4; i += 1) {
      const [c, r] = KUNNING_POINTS.lions[i]!;
      expect(layout.bases[i]).toEqual(tileCenter(room, c, r));
      const dx = layout.outlets[i]!.x - layout.bases[i]!.x;
      const dy = layout.outlets[i]!.y - layout.bases[i]!.y;
      expect(Math.hypot(dx, dy) / tile).toBeCloseTo(KUNNING_WATER_OUTLET_OFFSET_TILES, 6);
      const targetDir = KUNNING_LION_TARGET[i]!;
      if (targetDir === 0) expect(dy).toBeLessThan(0);
      if (targetDir === 1) expect(dx).toBeGreaterThan(0);
      if (targetDir === 2) expect(dy).toBeGreaterThan(0);
      if (targetDir === 3) expect(dx).toBeLessThan(0);
    }
    expect(KUNNING_LION_INITIAL).not.toEqual(KUNNING_LION_TARGET);
  });

  it('石钵位置与溢流起点一致，links 一一映射渠 i → 钵 i，无爱心依赖文件残留', () => {
    for (let i = 0; i < 4; i += 1) {
      const bt = KUNNING_LION_BOWLS_TILE[i]!;
      expect(layout.bowls[i]!.x / tile).toBeCloseTo(bt[0], 6);
      expect(layout.bowls[i]!.y / tile).toBeCloseTo(bt[1], 6);
      expect(layout.spillPaths[i]![0]).toEqual(layout.bowls[i]);
    }
    expect([...layout.links]).toEqual([...KUNNING_WATERWORKS_LINKS]);
    expect(new Set(layout.links).size).toBe(4);
    const puzzlesSrc = readFileSync(new URL('../src/world/kunning-puzzles.ts', import.meta.url), 'utf8');
    expect(puzzlesSrc).not.toContain('kunning-heart');
    expect(puzzlesSrc).not.toContain('kunningHeartOutline');
    expect(puzzlesSrc).toContain('CiningLionVisual');
    expect(puzzlesSrc).toContain('CiningWaterways');
  });

  it('四条正渠（狮口→石钵）共线且直落干砖，不压莲池水面与御桥', () => {
    const ascii = room.ascii;
    const cellCharAt = (xTile: number, yTile: number): string => {
      const col = Math.floor(xTile);
      const row = Math.floor(yTile);
      return ascii[row]?.[col] ?? '#';
    };
    for (let i = 0; i < 4; i += 1) {
      const from = layout.outlets[i]!;
      const to = layout.bowls[i]!;
      // 正渠必须正交（横平竖直），不能斜穿
      const sameAxis = Math.abs(from.x - to.x) < 1e-4 || Math.abs(from.y - to.y) < 1e-4;
      expect(sameAxis).toBe(true);
      for (let k = 0; k <= 30; k += 1) {
        const t = k / 30;
        const xT = (from.x + (to.x - from.x) * t) / tile;
        const yT = (from.y + (to.y - from.y) * t) / tile;
        const ch = cellCharAt(xT, yT);
        // 不在水面/桥 `b`（`terrain` b 格 ASCII 为 `.`，需单独排除御桥 cols 31–33 rows 38–50）
        const inBridge = Math.floor(xT) >= 31 && Math.floor(xT) <= 33 && Math.floor(yT) >= 38 && Math.floor(yT) <= 50;
        expect(ch, `channel ${i} sample (${xT.toFixed(2)},${yT.toFixed(2)})`).not.toBe('#');
        expect(inBridge, `channel ${i} sample on bridge`).toBe(false);
        // 在莲池 water 矩形外的格子不能被误画到水面 o 上——检查不属于两块水区（末格石钵本来就在岸上）
        const inWaterRect = KUNNING_LOTUS_POND_TILE_RECTS.some(
          (r) => xT >= r.minCol && xT <= r.maxCol + 1 && yT >= r.minRow && yT <= r.maxRow + 1,
        );
        expect(inWaterRect, `channel ${i} sample over lotus pond`).toBe(false);
      }
    }
  });

  it('溢流折线全部正交、终点入对应莲池水面，且不穿过石狮视觉安全圈、不进御桥', () => {
    for (let i = 0; i < 4; i += 1) {
      const path = layout.spillPaths[i]!;
      expect(path.length).toBeGreaterThanOrEqual(3);
      for (let s = 1; s < path.length; s += 1) {
        const a = path[s - 1]!;
        const b = path[s]!;
        expect(Math.abs(a.x - b.x) < 1e-4 || Math.abs(a.y - b.y) < 1e-4).toBe(true);
      }
      const end = path[path.length - 1]!;
      const endXTile = end.x / tile;
      const endYTile = end.y / tile;
      const targetRect = KUNNING_LOTUS_POND_TILE_RECTS[i < 2 ? i : i === 2 ? 1 : 0]!;
      expect(endXTile).toBeGreaterThanOrEqual(targetRect.minCol);
      expect(endXTile).toBeLessThanOrEqual(targetRect.maxCol + 1);
      expect(endYTile).toBeGreaterThanOrEqual(targetRect.minRow);
      expect(endYTile).toBeLessThanOrEqual(targetRect.maxRow + 1);

      // 全程与所有石狮中心的距离 ≥0.85 格（石狮视觉半径约 0.62 格，导水沟宽 0.2 格不擦狮身）
      for (let s = 1; s < path.length; s += 1) {
        for (let l = 0; l < 4; l += 1) {
          const d = distancePointToSegment(layout.bases[l]!, path[s - 1]!, path[s]!) / tile;
          expect(d, `spill ${i} seg ${s} vs lion ${l}`).toBeGreaterThanOrEqual(0.85);
        }
      }
      // 末端以外不入御桥、不提前跨入其它水域
      for (let s = 0; s < path.length - 1; s += 1) {
        const p = path[s]!;
        const xT = p.x / tile;
        const yT = p.y / tile;
        const inBridge = xT > 31 && xT < 34 && yT > 38 && yT < 50;
        expect(inBridge, `spill ${i} vertex on bridge`).toBe(false);
      }
    }
  });

  it('确定性：同房间同 tile 两次 layout 深相等；折线取样在端点精确落位', () => {
    expect(kunningWaterworksLayout(room, tile)).toEqual(layout);
    const p0 = layout.spillPaths[0]!;
    expect(samplePolyline(p0, 0)).toEqual(p0[0]);
    expect(samplePolyline(p0, 1)).toEqual(p0[p0.length - 1]);
    const mid = samplePolyline(p0, 0.5);
    expect(Number.isFinite(mid.x)).toBe(true);
    expect(Number.isFinite(mid.y)).toBe(true);
  });
});
