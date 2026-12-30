import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type Phaser from 'phaser';
import {
  AREA_MAP_IGNORE_POINTER_MS,
  AREA_MAP_PALETTE,
  AREA_MAP_SCRIM,
  AREA_MAP_TEXTS,
  AREA_MAP_TEXT_STYLE,
  areaMapPointToDesign,
  planAreaMapLayout,
} from '../src/ui/area-map-model';
import { drawAreaMap, type AreaMapDrawSpec, type AreaMapMarker } from '../src/ui/area-map-draw';
import {
  CINING_MAP_TERRAIN_BLOCKS,
  CINING_MAP_TEXTURE_KEY,
  ciningAreaMapDrawSpec,
} from '../src/ui/cining-map';
import {
  CINING_MAP_TILE,
  ciningMapFacingWedge,
  ciningMapMarkers,
  type CiningMapView,
} from '../src/ui/cining-map-model';
import { CINING_ASSET_KEYS } from '../src/assets/keys';
import { CINING_MAP_BLOCKS } from '../src/world/cining-map.gen';
import { CINING_GATES, CINING_POINTS } from '../src/map/rooms/ch01-cining';
import { KUNNING_ZONES } from '../src/map/rooms/ch01-kunning';
import { newCiningState } from '../src/app/cining-state';
import type { RoomDef } from '../src/map/types';

/* ------------------------------------------------------------------ *
 * 假 canvas 场景：记录所有 2D 绘制调用（不依赖真 Phaser / DOM）
 * ------------------------------------------------------------------ */

interface DrawOp {
  readonly kind: string;
  readonly fillStyle?: string;
  readonly strokeStyle?: string;
  readonly lineWidth?: number;
  readonly args: readonly unknown[];
}

function makeHarness(keysPresent: readonly string[]) {
  const ops: DrawOp[] = [];
  const keys = new Set(keysPresent);
  const removed: string[] = [];
  const state = { fillStyle: '', strokeStyle: '', lineWidth: 0 };
  const created: { key: string; width: number; height: number }[] = [];
  const ctx = {
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v: string) { state.fillStyle = v; },
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v: string) { state.strokeStyle = v; },
    get lineWidth() { return state.lineWidth; },
    set lineWidth(v: number) { state.lineWidth = v; },
    textAlign: '',
    textBaseline: '',
    font: '',
    fillRect(x: number, y: number, w: number, h: number) {
      ops.push({ kind: 'fillRect', fillStyle: state.fillStyle, args: [x, y, w, h] });
    },
    strokeRect(x: number, y: number, w: number, h: number) {
      ops.push({ kind: 'strokeRect', strokeStyle: state.strokeStyle, lineWidth: state.lineWidth, args: [x, y, w, h] });
    },
    beginPath() { ops.push({ kind: 'beginPath', args: [] }); },
    closePath() { ops.push({ kind: 'closePath', args: [] }); },
    moveTo(x: number, y: number) { ops.push({ kind: 'moveTo', args: [x, y] }); },
    lineTo(x: number, y: number) { ops.push({ kind: 'lineTo', args: [x, y] }); },
    arc(x: number, y: number, r: number, a0: number, a1: number) {
      ops.push({ kind: 'arc', args: [x, y, r, a0, a1] });
    },
    fill() { ops.push({ kind: 'fill', fillStyle: state.fillStyle, args: [] }); },
    stroke() { ops.push({ kind: 'stroke', strokeStyle: state.strokeStyle, lineWidth: state.lineWidth, args: [] }); },
    fillText(text: string, x: number, y: number) {
      ops.push({ kind: 'fillText', fillStyle: state.fillStyle, args: [text, x, y] });
    },
    measureText(text: string) { return { width: [...text].length * 13 }; },
    setLineDash(dash: number[]) { ops.push({ kind: 'setLineDash', args: [dash] }); },
    drawImage(...args: unknown[]) { ops.push({ kind: 'drawImage', args }); },
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    refresh() { ops.push({ kind: 'refresh', args: [] }); },
  };
  const scene = {
    textures: {
      exists: (key: string) => keys.has(key),
      remove: (key: string) => { keys.delete(key); removed.push(key); },
      createCanvas: (key: string, width: number, height: number) => {
        canvas.width = width;
        canvas.height = height;
        created.push({ key, width, height });
        ops.push({ kind: 'createCanvas', args: [key, width, height] });
        return canvas;
      },
      get: (key: string) => ({ getSourceImage: () => ({ textureKey: key }) }),
    },
  };
  return { scene: scene as unknown as Phaser.Scene, ops, removed, created };
}

function makeRoom(cols: number, rows: number, title = '测试'): RoomDef {
  return {
    id: 'test.room',
    chapter: 'ch01',
    title,
    size: [cols, rows],
    tileSize: 96,
    origin: { x: 0, y: 0 },
    ascii: Array.from({ length: rows }, () => '#'.repeat(cols)),
    spawn: { at: [1, 1], facing: 'down' },
    interactables: [],
  };
}

/* ------------------------------------------------------------------ *
 * 1) 纯布局 / 配色 / 文案（与御膳房原值逐项对齐）
 * ------------------------------------------------------------------ */

describe('区域地图公共模型：御膳房既有数值不回归', () => {
  it('御膳房 32×64 @12px：布局与改前同坐标（384×768，居中 y=797，标题 383 / 提示 1207 / 关闭 1243）', () => {
    const plan = planAreaMapLayout({ designWidth: 720, designHeight: 1558, cols: 32, rows: 64, tile: 12 });
    expect([plan.mapWidth, plan.mapHeight]).toEqual([384, 768]);
    expect(plan.fit).toBe(1);
    expect([plan.centerX, plan.centerY]).toEqual([360, 797]);
    expect([plan.mapLeft, plan.mapTop, plan.mapRight, plan.mapBottom]).toEqual([168, 413, 552, 1181]);
    expect([plan.titleY, plan.hintY, plan.closeY]).toEqual([383, 1207, 1243]);
  });

  it('慈宁宫 48×72 @12px：576×864 在 390×844（设计 720×1558）完整可见、不溢出、文字不叠', () => {
    const plan = planAreaMapLayout({ designWidth: 720, designHeight: 1558, cols: 48, rows: 72, tile: CINING_MAP_TILE });
    expect(CINING_MAP_TILE).toBe(12);
    expect([plan.mapWidth, plan.mapHeight]).toEqual([576, 864]);
    expect(plan.fit).toBe(1);
    expect(plan.mapLeft).toBeGreaterThanOrEqual(0);
    expect(plan.mapRight).toBeLessThanOrEqual(720);
    expect(plan.mapTop).toBeGreaterThan(plan.titleY);
    expect(plan.hintY).toBeGreaterThan(plan.mapBottom);
    expect(plan.closeY).toBeGreaterThan(plan.hintY);
    expect(plan.closeY + 12).toBeLessThanOrEqual(1558);
    // 390×844 CSS：设计 720 → CSS 390，整块（含标题/提示）都在一屏内。
    const cssScale = 390 / 720;
    expect(plan.mapWidth * cssScale).toBeLessThanOrEqual(390);
    expect(plan.titleY * cssScale).toBeGreaterThan(0);
    expect(plan.closeY * cssScale).toBeLessThan(844);
  });

  it('矮屏/横屏时按 fit 缩小，标题/提示/关闭仍在地图上下且不溢出', () => {
    const plan = planAreaMapLayout({ designWidth: 720, designHeight: 1100, cols: 48, rows: 72, tile: 12 });
    expect(plan.fit).toBeLessThan(1);
    expect(plan.fit).toBeGreaterThan(0.9);
    expect(plan.mapLeft).toBeGreaterThanOrEqual(0);
    expect(plan.mapTop).toBeGreaterThan(0);
    expect(plan.titleY).toBeLessThan(plan.mapTop);
    expect(plan.hintY).toBeGreaterThan(plan.mapBottom);
    expect(plan.closeY).toBeGreaterThan(plan.hintY);
    expect(plan.closeY + 12).toBeLessThanOrEqual(1100);
  });

  it('世界坐标 → 设计坐标：与御膳房旧公式 (width - cols*tile)/2 + x*tile/tileSize 同值', () => {
    const plan = planAreaMapLayout({ designWidth: 720, designHeight: 1558, cols: 32, rows: 64, tile: 12 });
    const p = areaMapPointToDesign(plan, 624, 5328, 96);
    const oldX = (720 - 32 * 12) / 2 + 624 * 12 / 96;
    const oldY = 797 - (64 * 12) / 2 + 5328 * 12 / 96;
    expect(p.x).toBeCloseTo(oldX);
    expect(p.y).toBeCloseTo(oldY);
  });

  it('配色/文案/遮罩/字号与御膳房改前一致，慈宁宫共用同一套', () => {
    expect(AREA_MAP_PALETTE.background).toBe('#05060a');
    expect(AREA_MAP_PALETTE.grid).toBe('rgba(242, 239, 230, 0.06)');
    expect(AREA_MAP_PALETTE.zoneBackdrop).toBe('rgba(5, 6, 10, 0.62)');
    expect(AREA_MAP_PALETTE.zoneText).toBe('rgba(242, 239, 230, 0.92)');
    expect(AREA_MAP_PALETTE.playerDot).toBe('#ffd166');
    expect(AREA_MAP_PALETTE.playerRing).toBe('rgba(255, 209, 102, 0.75)');
    expect(AREA_MAP_PALETTE.border).toBe('rgba(242, 239, 230, 0.22)');
    expect(AREA_MAP_PALETTE.markerOpen).not.toBe(AREA_MAP_PALETTE.markerClosed);
    expect(AREA_MAP_TEXTS).toEqual({ hint: '深色 = 还没去过', close: '点任意处关闭', titleSuffix: ' · 地图' });
    expect(AREA_MAP_SCRIM).toEqual({ color: 0x05060a, alpha: 0.88 });
    expect(AREA_MAP_IGNORE_POINTER_MS).toBe(160);
    expect(AREA_MAP_TEXT_STYLE.title).toEqual({ size: 26, color: 0xf2efe6, bold: true, stroke: 4 });
    expect(AREA_MAP_TEXT_STYLE.hint).toEqual({ size: 16, color: 0x9aa3b2, stroke: 3 });
    expect(AREA_MAP_TEXT_STYLE.close).toEqual({ size: 18, color: 0xffd166, stroke: 3 });
  });
});

/* ------------------------------------------------------------------ *
 * 2) 公共画布 drawAreaMap：贴图 / 未探索涂黑 / 已去分区名 / 玩家金点 / 标记
 * ------------------------------------------------------------------ */

describe('公共 drawAreaMap：同一份贴图预览画法', () => {
  it('单张整图底图：先铺满底图，再只把未探索格整格涂黑 + 极淡网格 + 已去分区名 + 玩家金点/外环 + 外框', () => {
    const h = makeHarness(['test.map.single']);
    const room = makeRoom(4, 4);
    const explored = new Set(['0,0', '1,0', '1,1']);
    const spec: AreaMapDrawSpec = {
      room, tile: 12, explored,
      terrain: { single: 'test.map.single' },
      zones: [
        { title: '甲区', rect: [0, 0, 1, 1] },
        { title: '乙区', rect: [2, 2, 3, 3] },
      ],
      player: { x: 1.5 * 96, y: 1.5 * 96 },
    };
    expect(drawAreaMap(h.scene, spec, 'preview')).toBe('preview');
    expect(h.created).toEqual([{ key: 'preview', width: 48, height: 48 }]);

    // ① 底色 + 整图铺满
    const bg = h.ops.find((o) => o.kind === 'fillRect');
    expect(bg).toMatchObject({ fillStyle: '#05060a', args: [0, 0, 48, 48] });
    const base = h.ops.find((o) => o.kind === 'drawImage');
    expect(base?.args.slice(1)).toEqual([0, 0, 48, 48]);

    // ② 未探索格逐格涂黑：16 格 - 3 格已探索 = 13 次（+1 次底色 = 14 次 #05060a 填充）
    const blackRects = h.ops.filter((o) => o.kind === 'fillRect' && o.fillStyle === '#05060a');
    expect(blackRects).toHaveLength(1 + 16 - 3);
    for (const o of blackRects.slice(1)) {
      const args = o.args as number[];
      const x = args[0]!;
      const y = args[1]!;
      const w = args[2]!;
      const hh = args[3]!;
      expect(w).toBe(12.5);
      expect(hh).toBe(12.5);
      const col = Math.round(x / 12);
      const row = Math.round(y / 12);
      expect(explored.has(`${col},${row}`)).toBe(false);
    }
    // 极淡网格：竖 3 条 + 横 3 条
    const gridStrokes = h.ops.filter((o) => o.kind === 'stroke' && o.strokeStyle === 'rgba(242, 239, 230, 0.06)');
    expect(gridStrokes).toHaveLength(6);
    expect(gridStrokes.every((o) => o.lineWidth === 1)).toBe(true);

    // ③ 分区名只标去过的区（甲区），未去的乙区不画
    const texts = h.ops.filter((o) => o.kind === 'fillText');
    expect(texts.map((o) => o.args[0])).toEqual(['甲区']);
    expect(texts[0]).toMatchObject({ fillStyle: 'rgba(242, 239, 230, 0.92)', args: ['甲区', 12, 13] });
    const backdrop = h.ops.find((o) => o.kind === 'fillRect' && o.fillStyle === 'rgba(5, 6, 10, 0.62)');
    expect(backdrop?.args).toEqual([12 - 26, 12 - 10, 52, 20]);

    // ④ 玩家：金色圆点 + 外环（无朝向参数时不画扇形）
    const halos = h.ops.filter((o) => o.kind === 'fill' && o.fillStyle === 'rgba(5, 6, 10, 0.65)');
    const dots = h.ops.filter((o) => o.kind === 'fill' && o.fillStyle === '#ffd166');
    const rings = h.ops.filter((o) => o.kind === 'stroke' && o.strokeStyle === 'rgba(255, 209, 102, 0.75)');
    expect(halos).toHaveLength(1);
    expect(dots).toHaveLength(1);
    expect(rings).toHaveLength(1);
    expect(rings[0]!.lineWidth).toBe(1.5);
    const arcs = h.ops.filter((o) => o.kind === 'arc').map((o) => (o.args as number[]).slice(0, 3));
    expect(arcs).toEqual([[18, 18, 7], [18, 18, 4.5], [18, 18, 7.5]]);
    expect(h.ops.some((o) => o.kind === 'fill' && o.fillStyle === AREA_MAP_PALETTE.playerWedge)).toBe(false);

    // ⑤ 外框 + refresh 收尾
    expect(h.ops.find((o) => o.kind === 'strokeRect')).toMatchObject({
      strokeStyle: 'rgba(242, 239, 230, 0.22)', lineWidth: 2, args: [1, 1, 46, 46],
    });
    expect(h.ops[h.ops.length - 1]?.kind).toBe('refresh');
  });

  it('分区矩形越界/误按像素传入时被裁剪或丢弃，分区扫描次数有界（坤宁宫点击地图卡死根因护栏）', () => {
    const h = makeHarness(['test.map.single']);
    const room = makeRoom(64, 88);
    let calls = 0;
    const explored = {
      has: (key: string) => {
        calls += 1;
        if (calls > 200_000) throw new Error('分区扫描次数超限：矩形未收敛到网格内');
        return key === '10,10';
      },
    } as unknown as ReadonlySet<string>;
    // 修复前的错坐标：把 KUNNING_ZONES 的格坐标再乘 96 像素（会扫约 2 亿次把主线程卡死）。
    const wrongZones = KUNNING_ZONES.map((zone) => ({
      title: zone.title,
      rect: [zone.rect[0] * 96, zone.rect[1] * 96, zone.rect[2] * 96, zone.rect[3] * 96] as const,
    }));
    const spec: AreaMapDrawSpec = {
      room,
      tile: 10,
      explored,
      terrain: { single: 'test.map.single' },
      zones: [...wrongZones, { title: '部分越界', rect: [-2, 9, 11, 11] }],
    };
    expect(drawAreaMap(h.scene, spec, 'preview')).toBe('preview');
    // 未探索涂黑本身 64×88 次；10 个错坐标分区全部落在图外被丢弃，只剩部分越界那一个被裁到 [0,9,11,11] 内扫描。
    expect(calls).toBeLessThanOrEqual(64 * 88 + 12 * 3);
    const texts = h.ops.filter((o) => o.kind === 'fillText').map((o) => o.args[0]);
    expect(texts).toEqual(['部分越界']);
  });

  it('缺贴图 / 没给贴图时返回 null，不建空画布', () => {
    const missing = makeHarness([]);
    expect(drawAreaMap(missing.scene, {
      room: makeRoom(4, 4), tile: 12, explored: new Set(), terrain: { single: 'test.map.single' },
    }, 'preview')).toBeNull();
    expect(missing.created).toHaveLength(0);
    const empty = makeHarness([]);
    expect(drawAreaMap(empty.scene, {
      room: makeRoom(4, 4), tile: 12, explored: new Set(), terrain: {},
    }, 'preview')).toBeNull();
    expect(empty.created).toHaveLength(0);
  });

  it('分块贴图：慈宁宫 8 块按格坐标逐块 drawImage 拼成 576×864（2 列 × 4 行）', () => {
    const h = makeHarness(CINING_ASSET_KEYS.map.terrain);
    const room = makeRoom(48, 72, '慈宁宫');
    const spec: AreaMapDrawSpec = {
      room, tile: 12, explored: new Set(['1,1', '24,70']),
      terrain: { blocks: CINING_MAP_TERRAIN_BLOCKS },
      player: { x: 24.5 * 96, y: 70.5 * 96 },
      facingRad: -Math.PI / 2,
    };
    expect(drawAreaMap(h.scene, spec, 'cining-preview')).toBe('cining-preview');
    expect(h.created).toEqual([{ key: 'cining-preview', width: 576, height: 864 }]);
    const drawn = h.ops.filter((o) => o.kind === 'drawImage');
    expect(drawn).toHaveLength(8);
    expect(drawn.map((o) => (o.args[0] as { textureKey: string }).textureKey)).toEqual([...CINING_ASSET_KEYS.map.terrain]);
    expect(drawn.map((o) => o.args.slice(1))).toEqual([
      [0, 0, 288, 216],
      [288, 0, 288, 216],
      [0, 216, 288, 216],
      [288, 216, 288, 216],
      [0, 432, 288, 216],
      [288, 432, 288, 216],
      [0, 648, 288, 216],
      [288, 648, 288, 216],
    ]);
    // 未探索格 48×72-2 格涂黑
    const black = h.ops.filter((o) => o.kind === 'fillRect' && o.fillStyle === '#05060a');
    expect(black).toHaveLength(1 + 48 * 72 - 2);
    // 朝向扇形在圆点之下（先画扇形再画金点）
    const wedgeIndex = h.ops.findIndex((o) => o.kind === 'fill' && o.fillStyle === AREA_MAP_PALETTE.playerWedge);
    const dotIndex = h.ops.findIndex((o) => o.kind === 'fill' && o.fillStyle === AREA_MAP_PALETTE.playerDot);
    expect(wedgeIndex).toBeGreaterThan(-1);
    expect(dotIndex).toBeGreaterThan(wedgeIndex);
    const wedgeArc = h.ops.filter((o) => o.kind === 'arc').map((o) => o.args as number[]).find((a) => a[2] === 11);
    expect(wedgeArc).toBeDefined();
    expect(wedgeArc![0]).toBeCloseTo(24.5 * 12);
    expect(wedgeArc![1]).toBeCloseTo(70.5 * 12);
    expect(wedgeArc![3]).toBeCloseTo(-Math.PI / 2 - 0.42);
    expect(wedgeArc![4]).toBeCloseTo(-Math.PI / 2 + 0.42);
  });

  it('慈宁宫附加标记：门/桥/狮/出口保留形状与 open/closed 区分，配色在暗底上清晰（暖金 vs 冷灰 + 暗描边）', () => {
    const h = makeHarness(['test.map.single']);
    const room = makeRoom(12, 12);
    const markers: AreaMapMarker[] = [
      { kind: 'door', col: 1, row: 1, open: true },
      { kind: 'door', col: 3, row: 1, open: false },
      { kind: 'bridge', col: 1, row: 3, open: true },
      { kind: 'bridge', col: 3, row: 3, open: false },
      { kind: 'lion', col: 5, row: 1, open: true },
      { kind: 'lion', col: 5, row: 3, open: false },
      { kind: 'exit', col: 7, row: 1, open: true },
    ];
    expect(drawAreaMap(h.scene, {
      room, tile: 12, explored: new Set(['0,0']), terrain: { single: 'test.map.single' },
      markers,
    }, 'markers')).toBe('markers');

    // 形状：门 = strokeRect + 关闭时中间竖闩；桥 = 三段线 + 关闭时虚线栏杆；狮 = 菱形；出口 = 箭头
    const doorOutlines = h.ops.filter((o) => o.kind === 'strokeRect' && o.lineWidth === 3);
    expect(doorOutlines).toHaveLength(2);
    expect(doorOutlines.map((o) => o.args[0])).toEqual([12 + 6 - 4, 36 + 6 - 4]);
    // 关闭的门多一条竖闩（moveTo(x, y-3) → lineTo(x, y+3)）
    expect(h.ops.some((o) => o.kind === 'moveTo' && o.args[0] === (3 + 0.5) * 12 && o.args[1] === (1 + 0.5) * 12 - 3)).toBe(true);
    // 关闭的桥用虚线栏杆；开的桥实线
    expect(h.ops.some((o) => o.kind === 'setLineDash' && JSON.stringify(o.args[0]) === JSON.stringify([1.6, 2.2]))).toBe(true);
    expect(h.ops.some((o) => o.kind === 'setLineDash' && JSON.stringify(o.args[0]) === JSON.stringify([]))).toBe(true);
    // 两只狮子菱形 + 出口箭头各一次 closePath
    expect(h.ops.filter((o) => o.kind === 'closePath')).toHaveLength(3);
    const fillsOpen = h.ops.filter((o) => o.kind === 'fill' && o.fillStyle === AREA_MAP_PALETTE.markerOpen);
    const fillsClosed = h.ops.filter((o) => o.kind === 'fill' && o.fillStyle === AREA_MAP_PALETTE.markerClosed);
    expect(fillsOpen.length).toBe(2); // 开狮 + 出口
    expect(fillsClosed.length).toBe(1); // 关狮
    // 门用 fillRect：一开一关各一
    expect(h.ops.filter((o) => o.kind === 'fillRect' && o.fillStyle === AREA_MAP_PALETTE.markerOpen)).toHaveLength(1);
    expect(h.ops.filter((o) => o.kind === 'fillRect' && o.fillStyle === AREA_MAP_PALETTE.markerClosed)).toHaveLength(1);
    // 全部标记都有暗描边（保证压在贴图上可读）
    const outlines = h.ops.filter((o) => o.kind === 'stroke' && o.strokeStyle === AREA_MAP_PALETTE.markerOutline);
    expect(outlines.length).toBeGreaterThanOrEqual(6);
  });
});

/* ------------------------------------------------------------------ *
 * 3) 慈宁宫适配器：真正把 8 块贴图与模型标记交给公共件
 * ------------------------------------------------------------------ */

describe('慈宁宫 → 公共地图数据适配（ciningAreaMapDrawSpec）', () => {
  it('8 块地形：格坐标与 CINING_MAP_BLOCKS 一致，key 全来自 CINING_ASSET_KEYS.map.terrain（不手写资源 key）', () => {
    expect(CINING_MAP_TERRAIN_BLOCKS).toHaveLength(8);
    expect(CINING_MAP_BLOCKS).toHaveLength(8);
    for (let i = 0; i < 8; i += 1) {
      const gen = CINING_MAP_BLOCKS[i]!;
      const block = CINING_MAP_TERRAIN_BLOCKS[i]!;
      expect(block.key).toBe(CINING_ASSET_KEYS.map.terrain[gen.index]);
      expect(block.key).toBe(gen.key);
      expect([block.col, block.row, block.cols, block.rows]).toEqual([gen.col, gen.row, gen.cols, gen.rows]);
      expect(gen.cols).toBe(24);
      expect(gen.rows).toBe(18);
    }
    expect(CINING_MAP_TERRAIN_BLOCKS.map((b) => [b.col, b.row])).toEqual([
      [0, 0], [24, 0], [0, 18], [24, 18], [0, 36], [24, 36], [0, 54], [24, 54],
    ]);
    expect(CINING_MAP_TEXTURE_KEY).toBe('cining-map-preview');
  });

  it('慈宁宫视图 → 公共绘制数据：房间/探索/分区/标记/玩家/朝向全接线', () => {
    const room = makeRoom(48, 72, '慈宁宫');
    const explored = new Set<string>();
    for (const cells of Object.values(CINING_GATES)) for (const [c, r] of cells) explored.add(`${c},${r}`);
    for (const [c, r] of CINING_POINTS.lions) explored.add(`${c},${r}`);
    explored.add(`${CINING_POINTS.exit[0]},${CINING_POINTS.exit[1]}`);
    const zones = [{ title: '西花院', rect: [4, 48, 15, 57] as const }, { title: '往坤宁宫', rect: [27, 4, 29, 4] as const }];
    const view: CiningMapView = {
      room,
      state: { ...newCiningState(), westDoor: true, northOpen: true, completed: true, lions: [1, 2, 3, 0] },
      explored,
      visible: new Set(['24,66']),
      player: { x: 24.5 * 96, y: 66.5 * 96 },
      facing: 'upLeft',
      gates: CINING_GATES,
      zones,
      lions: CINING_POINTS.lions,
      exit: CINING_POINTS.exit,
    };
    const spec = ciningAreaMapDrawSpec(view);
    expect(spec.room).toBe(room);
    expect(spec.tile).toBe(12);
    expect(spec.explored).toBe(explored);
    expect(spec.terrain.blocks).toHaveLength(8);
    expect(spec.zones).toBe(zones);
    expect(spec.markers).toEqual(ciningMapMarkers(view));
    expect(spec.markers!.length).toBe(11);
    expect(spec.player).toEqual(view.player);
    expect(spec.facingRad).toBeCloseTo(ciningMapFacingWedge('upLeft'));
    // 未探索范围不画：空 explored 时标记为空
    const blank = ciningAreaMapDrawSpec({ ...view, explored: new Set() });
    expect(blank.markers).toEqual([]);
  });
});

/* ------------------------------------------------------------------ *
 * 4) 源码级护栏：两场景调用同一份实现，不复制画布/打开逻辑
 * ------------------------------------------------------------------ */

describe('共享模块被两场景调用（源码级，禁止复制）', () => {
  const areaMap = readFileSync(resolve(process.cwd(), 'src/ui/area-map.ts'), 'utf8');
  const drawSrc = readFileSync(resolve(process.cwd(), 'src/ui/area-map-draw.ts'), 'utf8');
  const model = readFileSync(resolve(process.cwd(), 'src/ui/area-map-model.ts'), 'utf8');
  const kitchen = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
  const cining = `${readFileSync(resolve(process.cwd(), 'src/scenes/ch01-cining-scene.ts'), 'utf8')}\n${readFileSync(resolve(process.cwd(), 'src/explore/explore-scene.ts'), 'utf8')}`;
  const adapter = readFileSync(resolve(process.cwd(), 'src/ui/cining-map.ts'), 'utf8');

  function slice(source: string, from: string, to: string): string {
    const a = source.indexOf(from);
    const b = source.indexOf(to, a + from.length);
    expect(a, `找不到 ${from}`).toBeGreaterThanOrEqual(0);
    expect(b, `找不到 ${to}`).toBeGreaterThan(a);
    return source.slice(a, b);
  }

  it('两场景都 import 并实例化同一个 AreaMapController、调用同一个 open/drawAreaMap', () => {
    for (const [name, src] of [['御膳房', kitchen], ['慈宁宫', cining]] as const) {
      expect(src, name).toContain("from '../ui/area-map'");
      expect(src, name).toContain('new AreaMapController({');
      expect(src, name).toMatch(/this\.areaMapCtl \?\?= new AreaMapController\(\{/);
      expect(src, name).toContain('this.areaMap().open({');
      expect(src, name).toContain('this.areaMapCtl?.close()');
      expect(src, name).toContain('this.areaMapCtl?.destroy()');
    }
    // 御膳房传整图底图；慈宁宫传 8 块地形适配器的绘制数据。
    const kitchenOpen = slice(kitchen, '  private openMap(', '  protected override closeMap(): void {');
    expect(kitchenOpen).toContain('terrain: { single: CH01_KITCHEN_ASSET_KEYS.map.kitchen }');
    expect(kitchenOpen).toContain('title: `${this.room.title} · 地图`');
    const ciningOpen = slice(cining, '  private openMap(): void {', '  protected override openMapForDebug(): void {');
    expect(ciningOpen).toContain('draw: ciningAreaMapDrawSpec(view)');
    expect(ciningOpen).toContain('signature: ciningMapSignature(view)');
    expect(ciningOpen).toContain('title: `${this.room.title} · 地图`');
  });

  it('场景与慈宁宫适配器里没有第二份画布绘制 / 覆盖层 / 关闭逻辑', () => {
    const kitchenMap = slice(kitchen, '  protected override areaMap(): AreaMapController {', '  protected override get mapOpen(): boolean {');
    for (const forbidden of ['createCanvas', 'drawImage', 'getSourceImage', 'fillRect(', 'strokeRect(', 'makeSceneText', "input.on('pointerdown'", 'setDepth(']) {
      expect(kitchenMap, `御膳房地图段不应有 ${forbidden}`).not.toContain(forbidden);
    }
    const ciningMap = slice(cining, '  protected areaMap(): AreaMapController {', '  // ------------------------------------------------------------------ 菜单 / 存读档');
    for (const forbidden of ['createCanvas', 'drawImage', 'getSourceImage', 'fillRect(', 'strokeRect(', 'makeSceneText', "input.on('pointerdown'", 'setDepth(']) {
      expect(ciningMap, `慈宁宫地图段不应有 ${forbidden}`).not.toContain(forbidden);
    }
    for (const forbidden of ['createCanvas', 'drawImage', 'getContext(', 'fillRect(', 'strokeRect(', 'makeSceneText', 'onPointerDown']) {
      expect(adapter, `cining-map 适配器不应有 ${forbidden}`).not.toContain(forbidden);
    }
    // 整份源码只有公共件画地图 canvas。
    expect(drawSrc.match(/textures\.createCanvas\(/g)).toHaveLength(1);
    expect(drawSrc.match(/ctx\.drawImage\(/g)).toHaveLength(2); // 整图 1 处 + 分块循环 1 处
    for (const sceneSrc of [kitchen, cining]) {
      expect(sceneSrc).not.toContain("from '../ui/area-map-draw'");
    }
    expect(areaMap).toContain("from './area-map-draw'");
    expect(kitchen).not.toContain('buildMapPreview');
    expect(cining).not.toContain('drawCiningMap');
    expect(cining).not.toContain('CiningMapOverlay');
    expect(areaMap).not.toMatch(/img\.map\.ch01|kitchen\.webp/);
  });

  it('公共件保留全部样式常量：屏幕层 depth、夜色遮罩、160ms 防误触、提示文案、金点/外环/朝向扇形', () => {
    expect(areaMap).toContain('.setDepth(SCREEN_LAYERS.stamp + 2)');
    expect(areaMap).toContain('AREA_MAP_SCRIM.color, AREA_MAP_SCRIM.alpha');
    expect(areaMap).toContain('AREA_MAP_IGNORE_POINTER_MS');
    expect(areaMap).toContain('scene.time.now + (this.options.ignorePointerMs ?? AREA_MAP_IGNORE_POINTER_MS)');
    expect(areaMap).toContain('options.hint ?? AREA_MAP_TEXTS.hint');
    expect(areaMap).toContain('options.closeHint ?? AREA_MAP_TEXTS.close');
    expect(drawSrc).toContain('AREA_MAP_PALETTE.playerWedge');
    expect(drawSrc).toContain('AREA_MAP_PALETTE.markerOpen');
    expect(drawSrc).toContain('AREA_MAP_PALETTE.markerClosed');
    expect(drawSrc).toContain('AREA_MAP_PALETTE.markerOutline');
    expect(drawSrc).toContain('if (explored.has(tileKey(col, row))) continue;');
    expect(drawSrc).toContain('ctx.fillRect(col * tile, row * tile, tile + 0.5, tile + 0.5)');
    expect(model).toContain("hint: '深色 = 还没去过'");
    expect(model).toContain("close: '点任意处关闭'");
    expect(model).toContain("zoneText: 'rgba(242, 239, 230, 0.92)'");
  });
});
