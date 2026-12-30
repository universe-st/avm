import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KUNNING_LION_INITIAL, KUNNING_LION_TARGET } from '../src/map/core/kunning-puzzle';
import { KUNNING_POINTS, KUNNING_ROOM, KUNNING_TERRAIN } from '../src/map/rooms/ch01-kunning';
import type { MapPoint } from '../src/map/types';
import {
  KUNNING_FEEDER_BANK_END_TILES,
  KUNNING_FEEDER_START_TILES,
  KUNNING_LION_BOWLS_TILE,
  KUNNING_LOTUS_POND_TILE_RECTS,
  distancePointToSegment,
  kunningFeederChannels,
  kunningHeadingVector,
  kunningSprayLandingWorld,
  kunningWaterworksLayout,
  lotusPondWaterIndexAt,
  pondRectIndexAt,
  samplePolyline,
} from '../src/world/kunning-waterworks';

function segmentsIntersect(a: MapPoint, b: MapPoint, c: MapPoint, d: MapPoint): boolean {
  const cross = (p: MapPoint, q: MapPoint, r: MapPoint): number =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = cross(a, b, c);
  const d2 = cross(a, b, d);
  const d3 = cross(c, d, a);
  const d4 = cross(c, d, b);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

describe('坤宁宫四狮朝池引泉：新水系纯几何契约（无外圈管网/石钵）', () => {
  const room = KUNNING_ROOM;
  const tile = room.tileSize;
  const layout = kunningWaterworksLayout(room, tile);
  const feeders = kunningFeederChannels(room, tile);

  it('四狮坐标不变，正解方向从 KUNNING_LION_TARGET 读取且为 [2,2,0,0]（南/南/北/北朝池）', () => {
    expect(KUNNING_LION_TARGET).toEqual([2, 2, 0, 0]);
    expect(KUNNING_LION_INITIAL).toEqual([1, 0, 3, 2]);
    expect(KUNNING_POINTS.lions).toEqual([
      [29, 37],
      [35, 37],
      [35, 51],
      [29, 51],
    ]);
    expect(feeders).toHaveLength(4);
    expect(layout.bases).toHaveLength(4);
    for (let i = 0; i < 4; i += 1) {
      const ch = feeders[i]!;
      expect(ch.lionIndex).toBe(i);
      expect(ch.dir).toBe(KUNNING_LION_TARGET[i]);
      expect(KUNNING_TERRAIN[KUNNING_POINTS.lions[i]![1]]![KUNNING_POINTS.lions[i]![0]]).not.toBe('w');
    }
  });

  it('4 条正解水线延长入池点全部落在对应池水面 `w` 格：NW/SW→西(左)池，NE/SE→东(右)池', () => {
    for (let i = 0; i < 4; i += 1) {
      const ch = feeders[i]!;
      const base = layout.bases[i]!;
      const expectedPond = i === 0 || i === 3 ? 0 : 1;
      expect(ch.pondIndex, `lion ${i} pond ownership`).toBe(expectedPond);
      expect(pondRectIndexAt(ch.poolPoint.x / tile, ch.poolPoint.y / tile)).toBe(expectedPond);
      expect(lotusPondWaterIndexAt(ch.poolPoint, tile)).toBe(expectedPond);

      const col = Math.floor(ch.poolPoint.x / tile);
      const row = Math.floor(ch.poolPoint.y / tile);
      expect(KUNNING_TERRAIN[row]![col]).toBe('w');
      const rect = KUNNING_LOTUS_POND_TILE_RECTS[expectedPond]!;
      expect(col).toBeGreaterThanOrEqual(rect.minCol);
      expect(col).toBeLessThanOrEqual(rect.maxCol);
      expect(row).toBeGreaterThanOrEqual(rect.minRow);
      expect(row).toBeLessThanOrEqual(rect.maxRow);
      // 御桥列不属于任何池水面
      expect(col === 31 || col === 32 || col === 33).toBe(false);

      // 几何自洽：poolPoint 恰在狮座中心沿正解方向的正前方射线上（正交直行、落点与流向一致）
      const h = kunningHeadingVector(ch.dir);
      const cross = (ch.poolPoint.x - base.x) * h.y - (ch.poolPoint.y - base.y) * h.x;
      expect(Math.abs(cross)).toBeLessThan(1e-6);
      const dot = (ch.poolPoint.x - base.x) * h.x + (ch.poolPoint.y - base.y) * h.y;
      expect(dot).toBeGreaterThan(0);
      if (i < 2) {
        expect(ch.dir).toBe(2);
        expect(row).toBeGreaterThanOrEqual(39);
        expect(ch.poolPoint.y).toBeGreaterThan(base.y);
      } else {
        expect(ch.dir).toBe(0);
        expect(row).toBeLessThanOrEqual(49);
        expect(ch.poolPoint.y).toBeLessThan(base.y);
      }

      // 水弧落点与入池涟漪点严格重合（aligned && settled 时）
      const arcLanding = kunningSprayLandingWorld(base, ch.dir, true);
      expect(arcLanding.x).toBeCloseTo(ch.poolPoint.x, 6);
      expect(arcLanding.y).toBeCloseTo(ch.poolPoint.y, 6);
    }
  });

  it('石槽短（≤2.5 格，实测 ≤1 格）、正交不拐弯、不穿 # 墙、不绕狮座、不跨御桥、四条路径互不交叉', () => {
    for (let i = 0; i < 4; i += 1) {
      const ch = feeders[i]!;
      const base = layout.bases[i]!;
      const lengthTiles = Math.hypot(ch.end.x - ch.start.x, ch.end.y - ch.start.y) / tile;
      expect(lengthTiles).toBeLessThanOrEqual(2.5);
      expect(lengthTiles).toBeLessThanOrEqual(1.0);
      expect(ch.end.x - ch.start.x === 0 || ch.end.y - ch.start.y === 0).toBe(true);

      // 石槽两端都在正解射线同侧正前方（不绕过狮子身体）
      const h = kunningHeadingVector(ch.dir);
      for (const p of [ch.start, ch.end]) {
        const cross = (p.x - base.x) * h.y - (p.y - base.y) * h.x;
        const dot = (p.x - base.x) * h.x + (p.y - base.y) * h.y;
        expect(Math.abs(cross)).toBeLessThan(1e-6);
        expect(dot).toBeGreaterThan(0);
      }
      expect(KUNNING_FEEDER_START_TILES).toBeGreaterThan(0.5);
      expect(KUNNING_FEEDER_BANK_END_TILES).toBeLessThan(1.5);

      // 石槽线段到任意狮座中心的最近距离 ≥0.7 格（离本狮狮头/座心至少 0.7 格，不横穿狮身、不碰其它狮）
      for (let l = 0; l < 4; l += 1) {
        const dTiles = distancePointToSegment(layout.bases[l]!, ch.start, ch.end) / tile;
        expect(dTiles, `feeder ${i} vs lion ${l}`).toBeGreaterThanOrEqual(0.7);
      }

      // 覆盖格全为干岸 `t` 且 ASCII 非 `#` 墙、不在御桥 31–33 列
      expect(ch.cells.length).toBeGreaterThanOrEqual(1);
      for (const [c, r] of ch.cells) {
        expect(KUNNING_ROOM.ascii[r]![c]).not.toBe('#');
        expect(KUNNING_TERRAIN[r]![c]).toBe('t');
        expect(c < 31 || c > 33).toBe(true);
      }
    }

    // 四条石槽线段以及四条完整水弧入池线两两不相交
    for (let i = 0; i < 4; i += 1) {
      for (let j = i + 1; j < 4; j += 1) {
        const a = feeders[i]!;
        const b = feeders[j]!;
        expect(segmentsIntersect(a.start, a.end, b.start, b.end)).toBe(false);
        const ab = layout.bases[i]!;
        const bb = layout.bases[j]!;
        expect(segmentsIntersect(ab, a.poolPoint, bb, b.poolPoint)).toBe(false);
      }
    }
  });

  it('外圈回字管框与灰圆井盖石钵彻底移除：bowls/spillPaths 恒为空数组', () => {
    expect(KUNNING_LION_BOWLS_TILE).toEqual([]);
    expect(layout.bowls).toEqual([]);
    expect(layout.spillPaths).toEqual([]);
    expect(layout.spillPaths).toHaveLength(0);
    expect(layout.bowls).toHaveLength(0);
    // 兼容字段重指到浅槽起点与入池点，不再有远外圈钵位
    expect(layout.outlets).toEqual(feeders.map((f) => f.start));
    expect(layout.inlets).toEqual(feeders.map((f) => f.poolPoint));
    expect(layout.links).toHaveLength(4);
    // 狮座槽口距离断言更新：outlet 即石槽岸端起点
    for (let i = 0; i < 4; i += 1) {
      const d = Math.hypot(
        layout.outlets[i]!.x - layout.bases[i]!.x,
        layout.outlets[i]!.y - layout.bases[i]!.y,
      ) / tile;
      expect(d).toBeCloseTo(KUNNING_FEEDER_START_TILES, 6);
    }

    const puzzlesSrc = readFileSync(new URL('../src/world/kunning-puzzles.ts', import.meta.url), 'utf8');
    expect(puzzlesSrc).not.toContain('kunning-heart');
    expect(puzzlesSrc).not.toContain('kunningHeartOutline');
    expect(puzzlesSrc).toContain('CiningLionVisual');
    expect(puzzlesSrc).toContain('kunningWaterworksLayout');
    expect(puzzlesSrc).not.toContain('CiningWaterways');
    expect(puzzlesSrc).toContain('alwaysSpray: true');
    expect(puzzlesSrc).toContain('streamAboveLion: true');
    expect(puzzlesSrc).toContain('neutralPedestal: true');
  });

  it('每个非正解正交方向的水弧终点都落在非莲池水面（未对齐落点全部在 t 干岸，朝池即唯一入池方向）', () => {
    for (let i = 0; i < 4; i += 1) {
      const base = layout.bases[i]!;
      let waterLandings = 0;
      for (let dir = 0; dir < 4; dir += 1) {
        const landingDry = kunningSprayLandingWorld(base, dir, false, KUNNING_LION_TARGET[i]!);
        const landingFlow = kunningSprayLandingWorld(base, dir, true, KUNNING_LION_TARGET[i]!);
        const dryPondIdx = lotusPondWaterIndexAt(landingDry, tile);
        const flowPondIdx = lotusPondWaterIndexAt(landingFlow, tile);
        if (dir === KUNNING_LION_TARGET[i]) {
          waterLandings += 1;
          expect(flowPondIdx).toBe(feeders[i]!.pondIndex);
          expect(lotusPondWaterIndexAt(landingDry, tile)).toBe(-1); // 未落位前即使朝南/北也滋在岸沿干砖
        } else {
          expect(dryPondIdx, `lion ${i} non-target dir ${dir} dry landing in pond`).toBe(-1);
          expect(flowPondIdx, `lion ${i} non-target dir ${dir} flow landing in pond`).toBe(-1);
          const c = Math.floor(landingDry.x / tile);
          const r = Math.floor(landingDry.y / tile);
          expect(KUNNING_TERRAIN[r]![c]).toBe('t');
          expect(KUNNING_ROOM.ascii[r]![c]).not.toBe('#');
        }
      }
      expect(waterLandings).toBe(1);
    }
  });

  it('确定性：同房间同 tile 两次计划深相等；折线取样与线段距离辅助函数正常', () => {
    expect(kunningWaterworksLayout(room, tile)).toEqual(layout);
    expect(kunningFeederChannels(room, tile)).toEqual(feeders);
    const seg = [feeders[0]!.start, feeders[0]!.end];
    expect(samplePolyline(seg, 0)).toEqual(seg[0]);
    expect(samplePolyline(seg, 1)).toEqual(seg[1]);
    expect(distancePointToSegment({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 })).toBeCloseTo(10, 6);
    expect(lotusPondWaterIndexAt({ x: 2832, y: 3600 }, tile)).toBe(-1); // 狮座不在池里
  });
});
