import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: {
    Textures: { FilterMode: { LINEAR: 0, NEAREST: 1 } },
    BlendModes: { ADD: 1, NORMAL: 0 },
  },
}));

import { newKunningState } from '../src/app/kunning-state';
import { drawBarrierMembrane, mixColor } from '../src/explore/features/puzzles/barrier';
import { drawFeederWater, drawPoolGlow } from '../src/explore/features/puzzles/waterway-visual';
import { KUNNING_LION_TARGET } from '../src/map/core/kunning-puzzle';
import { KUNNING_GATES, kunningRoom } from '../src/map/rooms/ch01-kunning';
import type { RoomDef } from '../src/map/types';
import { LAYERS } from '../src/render/layers';
import {
  KUNNING_GATE_INTERIOR_BANDS,
  KUNNING_GATE_LEAF_TEXTURE,
  KUNNING_GATE_THRESHOLD_BANDS,
  KunningPuzzles,
  drawKunningGateInteriorBands,
  drawKunningGateThresholdBands,
  kunningGateGeometry,
  kunningGateLeafPlacement,
  kunningGateLeafScaleX,
  type KunningGateBackdropGeometry,
  type KunningGateGeometry,
} from '../src/world/kunning-puzzles';
import { kunningWaterworksLayout } from '../src/world/kunning-waterworks';

/**
 * 2027-01-02 审查 §4 第一项：坤宁宫谜题门静态内景 / 门槛与动态脉冲拆分。
 *
 * 旧实现：每次 `updateVisual(dt)` 都 clear 并重画两座门 `glow`（各 28 道内景渐变带 + 10 条门槛带，
 * 两门同时可见时每帧 76 条 `fillRect` + 76 条 `fillStyle` + 2 次 `clear`）。
 * 新实现：内景 28 带与门槛 10 带拆成独立静态 Graphics，只在显隐 / 开合比例 / 几何代次变化时重画，
 * 动态脉冲（心防光膜、通水槽、莲池清波、粒子、石狮）仍每帧更新。
 *
 * 测试用 fake Graphics 逐条记录绘图命令，并用测试内保留的「旧实现公式」纯函数 golden 做逐命令对拍。
 */

const TILE = 96;
const MAP_H = 88 * TILE;
const INNER_GEOM = kunningGateGeometry('inner', KUNNING_GATES.inner, TILE, MAP_H);
const YANGXIN_GEOM = kunningGateGeometry('yangxin', KUNNING_GATES.yangxin, TILE, MAP_H);
const INNER_CELL_KEYS = KUNNING_GATES.inner.map(([c, r]) => `${c},${r}`);
const YANGXIN_CELL_KEYS = KUNNING_GATES.yangxin.map(([c, r]) => `${c},${r}`);

type GCall = readonly [op: string, ...args: number[]];

interface FakeGraphics extends Record<string, unknown> {
  readonly calls: GCall[];
  readonly history: GCall[];
  readonly clears: number;
  visible: boolean;
  alpha: number;
  depth: number;
  destroyed: boolean;
}

interface FakeWorld {
  readonly scene: Record<string, unknown>;
  readonly ctx: {
    scene: Record<string, unknown>;
    room: RoomDef;
    state: ReturnType<typeof newKunningState>;
    explored: Set<string>;
    visible: Set<string>;
    reduced: boolean;
    preview: boolean;
    visionRevision: number;
    player: { position: { x: number; y: number } };
    notify: ReturnType<typeof vi.fn>;
    changed: ReturnType<typeof vi.fn>;
    battle: ReturnType<typeof vi.fn>;
    isWorldPaused: () => boolean;
    now: () => number;
  };
  readonly graphics: FakeGraphics[];
  readonly images: Record<string, unknown>[];
  readonly containers: Record<string, unknown>[];
}

function createRecordingGraphics(): FakeGraphics {
  const calls: GCall[] = [];
  const history: GCall[] = [];
  let clears = 0;
  const g: Record<string, unknown> = {
    kind: 'graphics',
    get calls() {
      return calls;
    },
    get history() {
      return history;
    },
    get clears() {
      return clears;
    },
    visible: true,
    alpha: 1,
    depth: 0,
    destroyed: false,
  };
  const record = (op: string, ...args: number[]): Record<string, unknown> => {
    const call: GCall = [op, ...args];
    calls.push(call);
    history.push(call);
    return g;
  };
  g.clear = (): Record<string, unknown> => {
    calls.length = 0;
    clears += 1;
    history.push(['clear']);
    return g;
  };
  g.fillStyle = (color: number, alpha: number) => record('fillStyle', color, alpha);
  g.lineStyle = (width: number, color: number, alpha: number) => record('lineStyle', width, color, alpha);
  g.fillRect = (x: number, y: number, w: number, h: number) => record('fillRect', x, y, w, h);
  g.fillRoundedRect = (x: number, y: number, w: number, h: number, r: number) =>
    record('fillRoundedRect', x, y, w, h, r);
  g.strokeRoundedRect = (x: number, y: number, w: number, h: number, r: number) =>
    record('strokeRoundedRect', x, y, w, h, r);
  g.fillCircle = (x: number, y: number, r: number) => record('fillCircle', x, y, r);
  g.strokeCircle = (x: number, y: number, r: number) => record('strokeCircle', x, y, r);
  g.fillEllipse = (x: number, y: number, w: number, h: number) => record('fillEllipse', x, y, w, h);
  g.strokeEllipse = (x: number, y: number, w: number, h: number) => record('strokeEllipse', x, y, w, h);
  g.fillTriangle = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) =>
    record('fillTriangle', x0, y0, x1, y1, x2, y2);
  g.strokeTriangle = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) =>
    record('strokeTriangle', x0, y0, x1, y1, x2, y2);
  g.lineBetween = (x1: number, y1: number, x2: number, y2: number) => record('lineBetween', x1, y1, x2, y2);
  g.beginPath = () => record('beginPath');
  g.moveTo = (x: number, y: number) => record('moveTo', x, y);
  g.lineTo = (x: number, y: number) => record('lineTo', x, y);
  g.closePath = () => record('closePath');
  g.strokePath = () => record('strokePath');
  g.fillPath = () => record('fillPath');
  g.arc = (x: number, y: number, r: number, a0: number, a1: number, anti?: boolean) =>
    record('arc', x, y, r, a0, a1, anti ? 1 : 0);
  g.slice = (x: number, y: number, r: number, a0: number, a1: number, anti?: boolean) =>
    record('slice', x, y, r, a0, a1, anti ? 1 : 0);
  g.setDepth = (d: number) => {
    g.depth = d;
    return g;
  };
  g.setVisible = (v: boolean) => {
    g.visible = v;
    return g;
  };
  g.setAlpha = (a: number) => {
    g.alpha = a;
    return g;
  };
  g.setBlendMode = () => g;
  g.setScrollFactor = () => g;
  g.destroy = () => {
    g.destroyed = true;
  };
  return g as unknown as FakeGraphics;
}

function allTileKeys(): Set<string> {
  const keys = new Set<string>();
  for (let r = 0; r < 88; r += 1) for (let c = 0; c < 64; c += 1) keys.add(`${c},${r}`);
  return keys;
}

function makeFakeWorld(
  options: {
    readonly visible?: Iterable<string>;
    readonly explored?: Iterable<string>;
    readonly gateInterrogated?: boolean;
    readonly edictClue?: boolean;
  } = {},
): FakeWorld {
  const graphics: FakeGraphics[] = [];
  const images: Record<string, unknown>[] = [];
  const containers: Record<string, unknown>[] = [];

  const makeGraphics = (): FakeGraphics => {
    const g = createRecordingGraphics();
    graphics.push(g);
    return g;
  };

  const makeContainer = (x: number, y: number): Record<string, unknown> => {
    const c: Record<string, unknown> = {
      kind: 'container',
      x,
      y,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      visible: true,
      depth: 0,
      children: [] as unknown[],
      destroyed: false,
    };
    c.setScale = (sx: number, sy: number) => {
      c.scaleX = sx;
      c.scaleY = sy;
      return c;
    };
    c.setPosition = (xx: number, yy: number) => {
      c.x = xx;
      c.y = yy;
      return c;
    };
    c.setAlpha = (a: number) => {
      c.alpha = a;
      return c;
    };
    c.setVisible = (v: boolean) => {
      c.visible = v;
      return c;
    };
    c.setDepth = (d: number) => {
      c.depth = d;
      return c;
    };
    c.add = (child: unknown | unknown[]) => {
      const list = Array.isArray(child) ? child : [child];
      (c.children as unknown[]).push(...list);
      return c;
    };
    c.removeAll = () => {
      (c.children as unknown[]).length = 0;
      return c;
    };
    c.destroy = () => {
      c.destroyed = true;
    };
    containers.push(c);
    return c;
  };

  const makeImage = (x: number, y: number, key: string, frame?: number | string): Record<string, unknown> => {
    const im: Record<string, unknown> = {
      kind: 'image',
      x,
      y,
      key,
      frame,
      originX: 0.5,
      originY: 0.5,
      displayWidth: 0,
      displayHeight: 0,
      flipX: false,
      rotation: 0,
      alpha: 1,
      visible: true,
      depth: 0,
      destroyed: false,
    };
    im.setPosition = (xx: number, yy: number) => {
      im.x = xx;
      im.y = yy;
      return im;
    };
    im.setOrigin = (ox: number, oy: number) => {
      im.originX = ox;
      im.originY = oy;
      return im;
    };
    im.setDisplaySize = (w: number, h: number) => {
      im.displayWidth = w;
      im.displayHeight = h;
      return im;
    };
    im.setFlipX = (f: boolean) => {
      im.flipX = f;
      return im;
    };
    im.setRotation = (r: number) => {
      im.rotation = r;
      return im;
    };
    im.setFrame = (f: number | string) => {
      im.frame = f;
      return im;
    };
    im.setTint = () => im;
    im.setAlpha = (a: number) => {
      im.alpha = a;
      return im;
    };
    im.setVisible = (v: boolean) => {
      im.visible = v;
      return im;
    };
    im.setDepth = (d: number) => {
      im.depth = d;
      return im;
    };
    im.setBlendMode = () => im;
    im.destroy = () => {
      im.destroyed = true;
    };
    images.push(im);
    return im;
  };

  const fakeTex = { has: () => true, add: () => {}, setFilter: () => {} };
  const scene = {
    add: {
      graphics: () => makeGraphics(),
      container: (x: number, y: number) => makeContainer(x, y),
      image: (x: number, y: number, key: string, frame?: number | string) => makeImage(x, y, key, frame),
    },
    textures: {
      exists: () => true,
      get: () => fakeTex,
      createCanvas: () => null,
    },
    cameras: { main: { shake: () => {}, flash: () => {} } },
    cache: { audio: { exists: () => true } },
  };

  const state = newKunningState();
  state.gateInterrogated = options.gateInterrogated ?? true;
  if (options.edictClue ?? false) state.edictClue = true;
  const ctx = {
    scene,
    room: kunningRoom({ innerOpen: false, yangxinOpen: false }),
    state,
    explored: new Set<string>(options.explored ?? allTileKeys()),
    visible: new Set<string>(options.visible ?? allTileKeys()),
    reduced: false,
    preview: true,
    visionRevision: 0,
    player: { position: { x: 32.5 * TILE, y: 44.5 * TILE } },
    notify: vi.fn(),
    changed: vi.fn(),
    battle: vi.fn(() => false),
    isWorldPaused: () => false,
    now: () => 0,
  };
  return { scene, ctx, graphics, images, containers };
}

function easeOutCubic(t: number): number {
  const u = 1 - Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  return 1 - u * u * u;
}

/**
 * 旧实现（拆分前）`syncGatesVisual` 中门 `glow` 的逐条命令复刻：
 * 一次 clear + 28 道内景渐变带 + 10 条门槛暖光带（共 77 条命令）。
 * 仅作命令级 golden 基准，不进入生产路径。
 */
function legacyGateGlowCalls(geom: KunningGateBackdropGeometry, eased: number): GCall[] {
  const calls: GCall[] = [];
  const g = {
    clear: () => {
      calls.push(['clear']);
      return g;
    },
    fillStyle: (color: number, alpha: number) => {
      calls.push(['fillStyle', color, alpha]);
      return g;
    },
    fillRect: (x: number, y: number, w: number, h: number) => {
      calls.push(['fillRect', x, y, w, h]);
      return g;
    },
  };
  g.clear();
  const bands = 28;
  const bandH = geom.leafHeight / bands;
  for (let i = 0; i < bands; i += 1) {
    const k = i / (bands - 1);
    const col = k < 0.7
      ? mixColor(0x24100e, 0x3f1e17, k / 0.7)
      : mixColor(0x3f1e17, 0x7a462c, (k - 0.7) / 0.3);
    g.fillStyle(col, 1);
    g.fillRect(geom.leftAxisX, geom.lintelBottomY + i * bandH, geom.netWidth, bandH + 0.8);
  }
  for (let k = 0; k < 10; k += 1) {
    g.fillStyle(0xffd98e, (0.2 * (1 - k / 10)) * (0.35 + 0.65 * eased));
    g.fillRect(geom.leftAxisX, geom.thresholdY - (k + 1) * 5, geom.netWidth, 5.15);
  }
  return calls;
}

function totalHistory(graphics: readonly FakeGraphics[]): number {
  return graphics.reduce((sum, g) => sum + g.history.length, 0);
}

function countOp(g: FakeGraphics, op: string): number {
  return g.history.filter((c) => c[0] === op).length;
}

function graphicsAtDepth(world: FakeWorld, depth: number): FakeGraphics[] {
  return world.graphics.filter((g) => g.depth === depth);
}

function singleGraphicsAtDepth(world: FakeWorld, depth: number): FakeGraphics {
  const hits = graphicsAtDepth(world, depth);
  expect(hits).toHaveLength(1);
  return hits[0]!;
}

interface GateLayers {
  readonly innerRoot: Record<string, unknown>;
  readonly yangxinRoot: Record<string, unknown>;
  readonly innerInterior: FakeGraphics;
  readonly innerThreshold: FakeGraphics;
  readonly yangxinInterior: FakeGraphics;
  readonly yangxinThreshold: FakeGraphics;
}

/** 从 root 容器（(0,0) 且含两片门叶容器）按 root 内顺序取出 [内景, 门槛] 两层静态 Graphics。 */
function gateLayers(world: FakeWorld): GateLayers {
  const roots = world.containers.filter((c) => {
    if (c.x !== 0 || c.y !== 0) return false;
    const kids = c.children as Record<string, unknown>[];
    return kids.some((child) => {
      const grand = child.children as Record<string, unknown>[] | undefined;
      return Array.isArray(grand) && grand.some((im) => im.key === KUNNING_GATE_LEAF_TEXTURE);
    });
  });
  expect(roots).toHaveLength(2);
  const innerRoot = roots[0]!;
  const yangxinRoot = roots[1]!;
  const innerChildren = innerRoot.children as Record<string, unknown>[];
  const yangxinChildren = yangxinRoot.children as Record<string, unknown>[];
  return {
    innerRoot,
    yangxinRoot,
    innerInterior: innerChildren[0] as unknown as FakeGraphics,
    innerThreshold: innerChildren[1] as unknown as FakeGraphics,
    yangxinInterior: yangxinChildren[0] as unknown as FakeGraphics,
    yangxinThreshold: yangxinChildren[1] as unknown as FakeGraphics,
  };
}

function leafContainers(root: Record<string, unknown>): Record<string, unknown>[] {
  return (root.children as Record<string, unknown>[]).filter((child) => {
    const grand = child.children as Record<string, unknown>[] | undefined;
    return Array.isArray(grand) && grand.some((im) => im.key === KUNNING_GATE_LEAF_TEXTURE);
  });
}

function gateOpenState(p: KunningPuzzles): { innerOpen: number; yangxinOpen: number } {
  const priv = p as unknown as {
    innerGate: { open: number };
    yangxinGate: { open: number };
  };
  return { innerOpen: priv.innerGate.open, yangxinOpen: priv.yangxinGate.open };
}

function visualTime(p: KunningPuzzles): number {
  return (p as unknown as { time: number }).time;
}

/** 逐条断言内景 28 带 + 门槛 10 带的颜色 / 位置 / 尺寸 / alpha（对任意几何都成立）。 */
function expectGateBands(
  interior: FakeGraphics,
  threshold: FakeGraphics,
  geom: KunningGateBackdropGeometry,
  eased: number,
): void {
  const fills = interior.calls.filter((c) => c[0] === 'fillStyle');
  const rects = interior.calls.filter((c) => c[0] === 'fillRect');
  expect(rects).toHaveLength(KUNNING_GATE_INTERIOR_BANDS);
  expect(fills).toHaveLength(KUNNING_GATE_INTERIOR_BANDS);
  const bandH = geom.leafHeight / KUNNING_GATE_INTERIOR_BANDS;
  for (let i = 0; i < KUNNING_GATE_INTERIOR_BANDS; i += 1) {
    const k = i / (KUNNING_GATE_INTERIOR_BANDS - 1);
    const col = k < 0.7
      ? mixColor(0x24100e, 0x3f1e17, k / 0.7)
      : mixColor(0x3f1e17, 0x7a462c, (k - 0.7) / 0.3);
    expect(fills[i]).toEqual(['fillStyle', col, 1]);
    expect(rects[i]![1]).toBeCloseTo(geom.leftAxisX, 9);
    expect(rects[i]![2]).toBeCloseTo(geom.lintelBottomY + i * bandH, 9);
    expect(rects[i]![3]).toBeCloseTo(geom.netWidth, 9);
    expect(rects[i]![4]).toBeCloseTo(bandH + 0.8, 9);
  }

  const thresholdFills = threshold.calls.filter((c) => c[0] === 'fillStyle');
  const thresholdRects = threshold.calls.filter((c) => c[0] === 'fillRect');
  expect(thresholdRects).toHaveLength(KUNNING_GATE_THRESHOLD_BANDS);
  expect(thresholdFills).toHaveLength(KUNNING_GATE_THRESHOLD_BANDS);
  for (let k = 0; k < KUNNING_GATE_THRESHOLD_BANDS; k += 1) {
    expect(thresholdFills[k]).toEqual([
      'fillStyle',
      0xffd98e,
      (0.2 * (1 - k / KUNNING_GATE_THRESHOLD_BANDS)) * (0.35 + 0.65 * eased),
    ]);
    expect(thresholdRects[k]![1]).toBeCloseTo(geom.leftAxisX, 9);
    expect(thresholdRects[k]![2]).toBeCloseTo(geom.thresholdY - (k + 1) * 5, 9);
    expect(thresholdRects[k]![3]).toBeCloseTo(geom.netWidth, 9);
    expect(thresholdRects[k]![4]).toBeCloseTo(5.15, 9);
  }
}

describe('2027-01-02 审查 §4-1：坤宁宫谜题门静态内景 / 门槛拆分与动态脉冲保留', () => {
  it('同一状态连续 pulse update：静态门带重绘次数不增长；旧行为 154 条/帧门命令（76 fillRect）→ 新实现 0 条', () => {
    expect(KUNNING_GATE_INTERIOR_BANDS).toBe(28);
    expect(KUNNING_GATE_THRESHOLD_BANDS).toBe(10);
    const legacyOneGate = legacyGateGlowCalls(INNER_GEOM, 0);
    expect(legacyOneGate).toHaveLength(77); // 1 clear + 38 fillStyle + 38 fillRect
    expect(legacyOneGate.filter((c) => c[0] === 'fillRect')).toHaveLength(38);

    const w = makeFakeWorld({ edictClue: true });
    const p = new KunningPuzzles(w.ctx as never);
    const layers = gateLayers(w);
    const gateStatic: FakeGraphics[] = [
      layers.innerInterior,
      layers.innerThreshold,
      layers.yangxinInterior,
      layers.yangxinThreshold,
    ];

    // 第一帧只用来让 syncGateReveal 定格到 full（双门 + 心防光膜均可见），之后进入同状态脉冲阶段。
    p.updateVisual(16.67);
    expect(layers.innerRoot.visible).toBe(true);
    expect(layers.yangxinRoot.visible).toBe(true);

    const barrier = singleGraphicsAtDepth(w, INNER_GEOM.depth + 2);
    expect(barrier.visible).toBe(true);
    expect(countOp(barrier, 'fillRect')).toBe(26); // 光膜：24 条渐变色带 + 2 层柔光
    const barrierAlphaBefore = barrier.calls.find((c) => c[0] === 'fillStyle')![2] as number;

    const staticBefore = {
      calls: totalHistory(gateStatic),
      clears: gateStatic.reduce((n, g) => n + g.clears, 0),
      fills: gateStatic.reduce((n, g) => n + countOp(g, 'fillRect'), 0),
      innerInteriorSnapshot: JSON.stringify(layers.innerInterior.calls),
      innerThresholdSnapshot: JSON.stringify(layers.innerThreshold.calls),
      yangxinInteriorSnapshot: JSON.stringify(layers.yangxinInterior.calls),
      yangxinThresholdSnapshot: JSON.stringify(layers.yangxinThreshold.calls),
    };
    const totalCallsBefore = totalHistory(w.graphics);
    const totalFillRectsBefore = w.graphics.reduce((n, g) => n + countOp(g, 'fillRect'), 0);
    const barrierFillsBefore = countOp(barrier, 'fillRect');

    const updates = 60;
    for (let i = 0; i < updates; i += 1) p.updateVisual(16.67);

    // 1) 同一状态反复 pulse update：四条静态门层 Graphics 零命令、零 clear、零 fillRect。
    expect(totalHistory(gateStatic) - staticBefore.calls).toBe(0);
    expect(gateStatic.reduce((n, g) => n + g.clears, 0) - staticBefore.clears).toBe(0);
    expect(gateStatic.reduce((n, g) => n + countOp(g, 'fillRect'), 0) - staticBefore.fills).toBe(0);
    expect(JSON.stringify(layers.innerInterior.calls)).toBe(staticBefore.innerInteriorSnapshot);
    expect(JSON.stringify(layers.innerThreshold.calls)).toBe(staticBefore.innerThresholdSnapshot);
    expect(JSON.stringify(layers.yangxinInterior.calls)).toBe(staticBefore.yangxinInteriorSnapshot);
    expect(JSON.stringify(layers.yangxinThreshold.calls)).toBe(staticBefore.yangxinThresholdSnapshot);

    // 2) 动态脉冲仍在每帧推进：光膜 26 条 fillRect/帧照旧重画且整体脉冲相位在变。
    const barrierFillsDelta = countOp(barrier, 'fillRect') - barrierFillsBefore;
    expect(barrierFillsDelta).toBe(updates * 26);
    const barrierAlphaAfter = barrier.calls.find((c) => c[0] === 'fillStyle')![2] as number;
    expect(barrierAlphaAfter).not.toBeCloseTo(barrierAlphaBefore, 6);

    // 3) 全场景 fillRect：旧行为 = 光膜 26 + 两门 76 = 102/帧；新实现 = 26/帧。
    const newTotalFillRects = w.graphics.reduce((n, g) => n + countOp(g, 'fillRect'), 0) - totalFillRectsBefore;
    expect(newTotalFillRects).toBe(updates * 26);
    const legacyTotalFillRects = newTotalFillRects + updates * 76;
    expect(legacyTotalFillRects).toBe(updates * 102);
    expect(newTotalFillRects / legacyTotalFillRects).toBeCloseTo(26 / 102, 12);

    // 4) 全部 Graphics 命令（绘图 + clear）：旧行为 = 新实现 + 两门 × 77 条/帧。
    //    实测稳态每帧新实现 642 条、旧行为 796 条（−19.35%，余下为仍须动态更新的石狮喷水 /
    //    心防光膜 / 池面水波）；门层自身命令 154 → 0（−100%），其中 fillRect 76 → 0。
    const newTotalCalls = totalHistory(w.graphics) - totalCallsBefore;
    const legacyGateCalls = updates * 2 * legacyOneGate.length;
    const legacyTotalCalls = newTotalCalls + legacyGateCalls;
    expect(newTotalCalls).toBe(updates * 642);
    expect(legacyTotalCalls).toBe(updates * 796);
    expect(newTotalCalls).toBeLessThan(legacyTotalCalls);
    expect(legacyTotalCalls - newTotalCalls).toBe(updates * 154);

    p.destroy();
  });

  it('门 hidden / visible / open / 两门同时可见：静态层只在显隐与开合比例变化时重绘，位置尺寸正确', () => {
    const w = makeFakeWorld({ visible: [], explored: [], edictClue: true });
    const p = new KunningPuzzles(w.ctx as never);
    const l = gateLayers(w);
    p.update(0); // syncGateReveal → hidden
    expect(l.innerRoot.visible).toBe(false);
    expect(l.yangxinRoot.visible).toBe(false);
    for (const g of [l.innerInterior, l.innerThreshold, l.yangxinInterior, l.yangxinThreshold]) {
      expect(g.visible).toBe(false);
      expect(g.history).toHaveLength(0);
    }

    // 隐藏状态连续 10 次更新：零命令（旧实现每帧仍 clear 两个 glow）。
    for (let i = 0; i < 10; i += 1) p.updateVisual(16);
    expect(totalHistory([l.innerInterior, l.innerThreshold, l.yangxinInterior, l.yangxinThreshold])).toBe(0);

    // 仅内门可见：内门静态层画一次（28 + 10），偏门仍隐藏且零命令。
    for (const key of INNER_CELL_KEYS) w.ctx.visible.add(key);
    p.updateVisual(16);
    expect(l.innerRoot.visible).toBe(true);
    expect(l.yangxinRoot.visible).toBe(false);
    expect(l.innerInterior.visible).toBe(true);
    expect(l.innerThreshold.visible).toBe(true);
    expect(l.innerInterior.clears).toBe(1);
    expect(l.innerThreshold.clears).toBe(1);
    expectGateBands(l.innerInterior, l.innerThreshold, INNER_GEOM, 0);
    expect(l.yangxinInterior.history).toHaveLength(0);
    expect(l.yangxinThreshold.history).toHaveLength(0);

    // 同状态继续更新 5 次：内门不再重绘。
    const afterReveal = {
      innerInterior: l.innerInterior.clears,
      innerThreshold: l.innerThreshold.clears,
      innerHistory: l.innerInterior.history.length + l.innerThreshold.history.length,
    };
    for (let i = 0; i < 5; i += 1) p.updateVisual(16);
    expect(l.innerInterior.clears).toBe(afterReveal.innerInterior);
    expect(l.innerThreshold.clears).toBe(afterReveal.innerThreshold);
    expect(l.innerInterior.history.length + l.innerThreshold.history.length).toBe(afterReveal.innerHistory);

    // 重新隐藏：清空并隐藏一次；随后连续更新不再产生任何命令。
    for (const key of INNER_CELL_KEYS) w.ctx.visible.delete(key);
    p.updateVisual(16);
    expect(l.innerRoot.visible).toBe(false);
    expect(l.innerInterior.visible).toBe(false);
    expect(l.innerThreshold.visible).toBe(false);
    expect(l.innerInterior.calls).toHaveLength(0);
    expect(l.innerThreshold.calls).toHaveLength(0);
    // 隐藏 branch 清一次（第 2 次 clear）；之后连续更新不再产生任何命令。
    expect(l.innerInterior.clears).toBe(2);
    expect(l.innerThreshold.clears).toBe(2);
    const hiddenHistory = l.innerInterior.history.length + l.innerThreshold.history.length;
    for (let i = 0; i < 5; i += 1) p.updateVisual(16);
    expect(l.innerInterior.history.length + l.innerThreshold.history.length).toBe(hiddenHistory);

    // 两门同时可见：两门各按自己的几何重绘一次（28 + 10），坐标/尺寸/颜色正确。
    for (const key of [...INNER_CELL_KEYS, ...YANGXIN_CELL_KEYS]) w.ctx.visible.add(key);
    p.updateVisual(16);
    expect(l.innerRoot.visible).toBe(true);
    expect(l.yangxinRoot.visible).toBe(true);
    expect(l.innerInterior.clears).toBe(3);
    expect(l.innerThreshold.clears).toBe(3);
    expect(l.yangxinInterior.clears).toBe(1);
    expect(l.yangxinThreshold.clears).toBe(1);
    expectGateBands(l.innerInterior, l.innerThreshold, INNER_GEOM, 0);
    expectGateBands(l.yangxinInterior, l.yangxinThreshold, YANGXIN_GEOM, 0);
    // 两门几何不同（内门 264×276 / 偏门 176×230），确认静态层没有串用几何。
    expect(INNER_GEOM.netWidth).toBe(264);
    expect(YANGXIN_GEOM.netWidth).toBe(176);
    expect(INNER_GEOM.leafHeight).toBe(276);
    expect(YANGXIN_GEOM.leafHeight).toBe(230);
    // 两门同时可见且开合比例不变时，连续更新零重绘。
    const both = {
      innerInterior: l.innerInterior.clears,
      innerThreshold: l.innerThreshold.clears,
      yangxinInterior: l.yangxinInterior.clears,
      yangxinThreshold: l.yangxinThreshold.clears,
    };
    for (let i = 0; i < 5; i += 1) p.updateVisual(16);
    expect(l.innerInterior.clears).toBe(both.innerInterior);
    expect(l.innerThreshold.clears).toBe(both.innerThreshold);
    expect(l.yangxinInterior.clears).toBe(both.yangxinInterior);
    expect(l.yangxinThreshold.clears).toBe(both.yangxinThreshold);

    p.destroy();
  });

  it('开门动画：内景 28 带全程不重画，只有正在开的那道门重画门槛 10 带；到位后静止零重绘', () => {
    const w = makeFakeWorld({ edictClue: true });
    const p = new KunningPuzzles(w.ctx as never);
    const l = gateLayers(w);
    p.updateVisual(16);
    const base = {
      innerInterior: l.innerInterior.clears,
      innerThreshold: l.innerThreshold.clears,
      yangxinInterior: l.yangxinInterior.clears,
      yangxinThreshold: l.yangxinThreshold.clears,
    };
    expect(base).toEqual({ innerInterior: 1, innerThreshold: 1, yangxinInterior: 1, yangxinThreshold: 1 });
    const thresholdHistoryBeforeOpen = l.innerThreshold.history.length;

    // 只设目标（dt=0）不推进也不重画。
    p.openInnerGate(true, { playSound: false });
    expect(l.innerInterior.clears).toBe(base.innerInterior);
    expect(l.innerThreshold.clears).toBe(base.innerThreshold);

    let steps = 0;
    let redraws = 0;
    let prevEased = 0;
    while (gateOpenState(p).innerOpen < 1 && steps < 30) {
      p.updateVisual(100);
      steps += 1;
      const open = gateOpenState(p).innerOpen;
      const eased = easeOutCubic(open);
      if (eased !== prevEased) redraws += 1;
      prevEased = eased;
      expect(l.innerInterior.clears, `step ${steps}: interior stays cached`).toBe(base.innerInterior);
      expect(l.innerThreshold.clears, `step ${steps}: threshold redraws with eased`).toBe(
        base.innerThreshold + redraws,
      );
      expect(l.yangxinInterior.clears).toBe(base.yangxinInterior);
      expect(l.yangxinThreshold.clears).toBe(base.yangxinThreshold);
      expectGateBands(l.innerInterior, l.innerThreshold, INNER_GEOM, eased);
      const scales = leafContainers(l.innerRoot).map((c) => c.scaleX as number);
      expect(scales).toHaveLength(2);
      for (const s of scales) expect(s).toBeCloseTo(kunningGateLeafScaleX(open), 12);
    }
    expect(gateOpenState(p).innerOpen).toBe(1);
    expect(steps).toBe(14); // 13 步到达 0.9999999999999998（eased 已为 1），第 14 步 open 钳到 1
    expect(redraws).toBe(13); // eased 只变化 13 次 → 门槛只重画 13 次，内景 0 次
    // 开门期间门层只产生 13 × 21 = 273 条命令（每步 1 clear + 10 fillStyle + 10 fillRect），
    // 对比旧行为每帧两门固定 154 条（其中 76 fillRect）。
    expect(l.innerThreshold.history.length - thresholdHistoryBeforeOpen).toBe(redraws * 21);

    // 内门到位后：连续 20 次更新，两门四条静态层全部零重绘。
    const afterInnerOpen = {
      innerInterior: l.innerInterior.clears,
      innerThreshold: l.innerThreshold.clears,
      yangxinInterior: l.yangxinInterior.clears,
      yangxinThreshold: l.yangxinThreshold.clears,
    };
    for (let i = 0; i < 20; i += 1) p.updateVisual(16);
    expect(l.innerInterior.clears).toBe(afterInnerOpen.innerInterior);
    expect(l.innerThreshold.clears).toBe(afterInnerOpen.innerThreshold);
    expect(l.yangxinInterior.clears).toBe(afterInnerOpen.yangxinInterior);
    expect(l.yangxinThreshold.clears).toBe(afterInnerOpen.yangxinThreshold);

    // 再开偏门（950ms）：两门同时可见；期间内门零重绘，偏门只重画门槛，到位后两门都零重绘。
    p.openYangxinGate(true, { playSound: false });
    let yangxinSteps = 0;
    let yangxinRedraws = 0;
    let prevYangxinEased = 0;
    while (gateOpenState(p).yangxinOpen < 1 && yangxinSteps < 30) {
      p.updateVisual(100);
      yangxinSteps += 1;
      const open = gateOpenState(p).yangxinOpen;
      const eased = easeOutCubic(open);
      if (eased !== prevYangxinEased) yangxinRedraws += 1;
      prevYangxinEased = eased;
      expect(l.innerInterior.clears).toBe(afterInnerOpen.innerInterior);
      expect(l.innerThreshold.clears).toBe(afterInnerOpen.innerThreshold);
      expect(l.yangxinInterior.clears).toBe(afterInnerOpen.yangxinInterior);
      expect(l.yangxinThreshold.clears).toBe(afterInnerOpen.yangxinThreshold + yangxinRedraws);
      expectGateBands(l.innerInterior, l.innerThreshold, INNER_GEOM, 1);
      expectGateBands(l.yangxinInterior, l.yangxinThreshold, YANGXIN_GEOM, eased);
      const yangxinScales = leafContainers(l.yangxinRoot).map((c) => c.scaleX as number);
      for (const s of yangxinScales) expect(s).toBeCloseTo(kunningGateLeafScaleX(open), 12);
    }
    expect(gateOpenState(p).yangxinOpen).toBe(1);
    expect(yangxinSteps).toBe(10); // 10 × 100 / 950 > 1
    expect(yangxinRedraws).toBe(10);

    const bothOpen = {
      innerInterior: l.innerInterior.clears,
      innerThreshold: l.innerThreshold.clears,
      yangxinInterior: l.yangxinInterior.clears,
      yangxinThreshold: l.yangxinThreshold.clears,
    };
    for (let i = 0; i < 20; i += 1) p.updateVisual(16);
    expect(l.innerInterior.clears).toBe(bothOpen.innerInterior);
    expect(l.innerThreshold.clears).toBe(bothOpen.innerThreshold);
    expect(l.yangxinInterior.clears).toBe(bothOpen.yangxinInterior);
    expect(l.yangxinThreshold.clears).toBe(bothOpen.yangxinThreshold);
    expectGateBands(l.innerInterior, l.innerThreshold, INNER_GEOM, 1);
    expectGateBands(l.yangxinInterior, l.yangxinThreshold, YANGXIN_GEOM, 1);

    p.destroy();
  });

  it('resize / geometry dirty：几何变化时静态层按新门洞坐标重绘一次，门叶/门框/深度同步；幂等', () => {
    const w = makeFakeWorld({ edictClue: true });
    const p = new KunningPuzzles(w.ctx as never);
    const l = gateLayers(w);
    p.updateVisual(16);
    expectGateBands(l.innerInterior, l.innerThreshold, INNER_GEOM, 0);
    expectGateBands(l.yangxinInterior, l.yangxinThreshold, YANGXIN_GEOM, 0);

    // 几何未变：refreshGateGeometry 幂等，零重绘。
    const before = {
      innerInterior: l.innerInterior.clears,
      innerThreshold: l.innerThreshold.clears,
      yangxinInterior: l.yangxinInterior.clears,
      yangxinThreshold: l.yangxinThreshold.clears,
      innerCalls: l.innerInterior.history.length,
      innerThresholdCalls: l.innerThreshold.history.length,
    };
    p.refreshGateGeometry();
    expect(l.innerInterior.clears).toBe(before.innerInterior);
    expect(l.innerThreshold.clears).toBe(before.innerThreshold);
    expect(l.yangxinInterior.clears).toBe(before.yangxinInterior);
    expect(l.yangxinThreshold.clears).toBe(before.yangxinThreshold);
    expect(l.innerInterior.history.length).toBe(before.innerCalls);
    expect(l.innerThreshold.history.length).toBe(before.innerThresholdCalls);

    // 模拟 resize：房间 tileSize 96 → 120，同时地图行数 88 → 100（门洞坐标与相对纵深都变）。
    const scaledTile = 120;
    const scaledMapH = 100 * scaledTile;
    w.ctx.room = { ...w.ctx.room, tileSize: scaledTile, size: [64, 100] as const };
    p.refreshGateGeometry();

    const newInner = kunningGateGeometry('inner', KUNNING_GATES.inner, scaledTile, scaledMapH);
    const newYangxin = kunningGateGeometry('yangxin', KUNNING_GATES.yangxin, scaledTile, scaledMapH);
    expect(newInner.cx).not.toBe(INNER_GEOM.cx);
    expect(newInner.thresholdY).not.toBe(INNER_GEOM.thresholdY);
    expect(newYangxin.cx).not.toBe(YANGXIN_GEOM.cx);

    // 四条静态层各按新几何重绘一次。
    expect(l.innerInterior.clears).toBe(before.innerInterior + 1);
    expect(l.innerThreshold.clears).toBe(before.innerThreshold + 1);
    expect(l.yangxinInterior.clears).toBe(before.yangxinInterior + 1);
    expect(l.yangxinThreshold.clears).toBe(before.yangxinThreshold + 1);
    expectGateBands(l.innerInterior, l.innerThreshold, newInner, 0);
    expectGateBands(l.yangxinInterior, l.yangxinThreshold, newYangxin, 0);

    // 门叶容器 / 图像位置与尺寸、root 深度、光膜深度全部跟随新几何。
    const checkLeaves = (root: Record<string, unknown>, geom: KunningGateGeometry): void => {
      const leaves = leafContainers(root);
      expect(leaves).toHaveLength(2);
      for (const [index, left] of [true, false].entries()) {
        const pLeaf = kunningGateLeafPlacement(geom, left);
        const container = leaves[index]!;
        expect(container.x).toBeCloseTo(pLeaf.containerX, 9);
        expect(container.y).toBeCloseTo(pLeaf.containerY, 9);
        const image = (container.children as Record<string, unknown>[])[0]!;
        expect(image.x).toBeCloseTo(pLeaf.localX, 9);
        expect(image.y).toBeCloseTo(pLeaf.localY, 9);
        expect(image.displayWidth).toBeCloseTo(pLeaf.displayWidth, 9);
        expect(image.displayHeight).toBeCloseTo(pLeaf.displayHeight, 9);
        expect(image.originX).toBe(pLeaf.originX);
        expect(image.originY).toBe(pLeaf.originY);
        expect(image.flipX).toBe(pLeaf.flipX);
      }
    };
    checkLeaves(l.innerRoot, newInner);
    checkLeaves(l.yangxinRoot, newYangxin);
    expect(l.innerRoot.depth).toBe(newInner.depth);
    expect(l.yangxinRoot.depth).toBe(newYangxin.depth);
    expect(l.innerRoot.visible).toBe(true);
    expect(l.yangxinRoot.visible).toBe(true);
    // root 子节点顺序保持 [内景, 门槛, 门框, 左叶, 右叶]。
    expect(l.innerRoot.children).toHaveLength(5);
    expect((l.innerRoot.children as unknown[])[0]).toBe(l.innerInterior);
    expect((l.innerRoot.children as unknown[])[1]).toBe(l.innerThreshold);
    // 心防光膜仍压在重建后的内门之上。
    expect(graphicsAtDepth(w, newInner.depth + 2)).toHaveLength(1);
    expect(graphicsAtDepth(w, INNER_GEOM.depth + 2)).toHaveLength(0);

    // resize 后连续更新：不再重绘；再次 refresh（几何未变）也幂等。
    const afterRefresh = {
      innerInterior: l.innerInterior.clears,
      innerThreshold: l.innerThreshold.clears,
      yangxinInterior: l.yangxinInterior.clears,
      yangxinThreshold: l.yangxinThreshold.clears,
    };
    for (let i = 0; i < 10; i += 1) p.updateVisual(16);
    p.refreshGateGeometry();
    expect(l.innerInterior.clears).toBe(afterRefresh.innerInterior);
    expect(l.innerThreshold.clears).toBe(afterRefresh.innerThreshold);
    expect(l.yangxinInterior.clears).toBe(afterRefresh.yangxinInterior);
    expect(l.yangxinThreshold.clears).toBe(afterRefresh.yangxinThreshold);

    p.destroy();
  });

  it('同一状态序列逐命令 golden：内景 28 带、门槛 10 带、心防光膜、导水槽与莲池柔光与旧实现完全一致', () => {
    const w = makeFakeWorld({ edictClue: true });
    const p = new KunningPuzzles(w.ctx as never);
    const l = gateLayers(w);
    const barrier = singleGraphicsAtDepth(w, INNER_GEOM.depth + 2);
    const poolGlow = singleGraphicsAtDepth(w, LAYERS.background + 6);
    const feederWater = singleGraphicsAtDepth(w, LAYERS.props + 5);
    const layout = kunningWaterworksLayout(w.ctx.room, TILE);

    const expectGatesGolden = (label: string): void => {
      const { innerOpen, yangxinOpen } = gateOpenState(p);
      const rows: Array<{
        name: string;
        interior: FakeGraphics;
        threshold: FakeGraphics;
        geom: KunningGateGeometry;
        eased: number;
      }> = [
        {
          name: 'inner',
          interior: l.innerInterior,
          threshold: l.innerThreshold,
          geom: INNER_GEOM,
          eased: easeOutCubic(innerOpen),
        },
        {
          name: 'yangxin',
          interior: l.yangxinInterior,
          threshold: l.yangxinThreshold,
          geom: YANGXIN_GEOM,
          eased: easeOutCubic(yangxinOpen),
        },
      ];
      for (const row of rows) {
        const legacy = legacyGateGlowCalls(row.geom, row.eased).slice(1);
        expect(legacy, `${label}: legacy ${row.name} command count`).toHaveLength(76);
        expect(
          [...row.interior.calls, ...row.threshold.calls],
          `${label}: ${row.name} gate bands vs legacy`,
        ).toEqual(legacy);
      }
    };

    const expectBarrierGolden = (label: string): void => {
      if (!barrier.visible) {
        expect(barrier.calls, `${label}: barrier hidden`).toEqual([]);
        return;
      }
      const time = visualTime(p);
      const ref = createRecordingGraphics();
      drawBarrierMembrane(ref as never, {
        geom: INNER_GEOM,
        time,
        reduced: false,
        masterAlpha: 1,
        pulse: 0.5 + 0.5 * Math.sin(time * 0.0028),
        flash: 0,
        ripple: 0,
      });
      expect(barrier.calls, `${label}: barrier membrane vs reference`).toEqual(ref.calls);
    };

    const expectPondGolden = (label: string, solved: boolean): void => {
      const time = visualTime(p);
      const refPool = createRecordingGraphics();
      drawPoolGlow(refPool as never, {
        pondRects: layout.pondRects,
        clueRevealed: true,
        poolRevealed: solved,
        aligned: solved,
        converged: solved,
        time,
        reduced: false,
        pulseBoost: 0,
      });
      expect(poolGlow.calls, `${label}: pool glow vs reference`).toEqual(refPool.calls);

      const refFeeder = createRecordingGraphics();
      const flowing = drawFeederWater(refFeeder as never, {
        feeders: layout.feeders,
        flowing: () => solved,
        time,
        reduced: false,
        pulseBoost: 0,
      });
      expect(flowing).toBe(solved);
      expect(feederWater.visible, `${label}: feeder water visibility`).toBe(solved);
      expect(feederWater.calls, `${label}: feeder water vs reference`).toEqual(refFeeder.calls);
    };

    const step = (dt: number): void => {
      p.updateVisual(dt);
    };

    // 0) 构造完成（未推进）：门内景 + 门槛已缓存；gateReveal 仍是 hidden，心防未显形。
    expectGatesGolden('constructed');
    expect(barrier.visible).toBe(false);
    expectBarrierGolden('constructed');
    expectPondGolden('constructed', false);

    // 1) 第一帧：gateReveal → full，心防光膜显形（24 色带 + 2 柔光层 + 丝光纹 + 法印）。
    step(16);
    expect(barrier.visible).toBe(true);
    // 光膜精确覆盖内门净门洞矩形（24 色带 + 2 柔光层 = 26 fillRect，位置/尺寸与旧实现一致）。
    const barrierRects = barrier.calls.filter((c) => c[0] === 'fillRect');
    expect(barrierRects).toHaveLength(26);
    expect(barrierRects[0]![1]).toBeCloseTo(INNER_GEOM.cx - INNER_GEOM.netWidth / 2, 9);
    expect(barrierRects[0]![2]).toBeCloseTo(INNER_GEOM.thresholdY - INNER_GEOM.leafHeight, 9);
    expect(barrierRects[0]![3]).toBeCloseTo(INNER_GEOM.netWidth, 9);
    expect(barrierRects[0]![4]).toBeCloseTo(INNER_GEOM.leafHeight / 24 + 0.6, 9);
    expectBarrierGolden('reveal t=16');
    expectGatesGolden('reveal t=16');
    expectPondGolden('reveal t=16', false);

    // 2) 后续脉冲帧：光膜时间相位推进，但门静态层不动；golden 逐命令一致。
    step(100);
    expectBarrierGolden('pulse t=116');
    expectGatesGolden('pulse t=116');
    expectPondGolden('pulse t=116', false);
    const alphaEarly = barrier.calls.find((c) => c[0] === 'fillStyle')![2] as number;

    // 3) 内门开门动画：逐步推进，门内景 + 门槛合成命令始终等于旧实现单层 glow 的 38 带。
    p.openInnerGate(true, { playSound: false });
    for (let i = 0; i < 4; i += 1) step(120);
    let { innerOpen } = gateOpenState(p);
    expect(innerOpen).toBeGreaterThan(0);
    expect(innerOpen).toBeLessThan(1);
    expectGatesGolden('inner opening mid');
    expectBarrierGolden('inner opening mid');
    expectPondGolden('inner opening mid', false);
    while (innerOpen < 1) {
      step(120);
      innerOpen = gateOpenState(p).innerOpen;
      expectGatesGolden('inner opening step');
    }
    expect(innerOpen).toBe(1);
    expectGatesGolden('inner opened');
    expectBarrierGolden('inner opened');
    const alphaLate = barrier.calls.find((c) => c[0] === 'fillStyle')![2] as number;
    expect(alphaLate).not.toBeCloseTo(alphaEarly, 4);

    // 4) 四狮对齐落位：心防碎裂隐藏，导水槽通水、莲池清波亮起；golden 与旧纯函数一致。
    w.ctx.state.lions = [...KUNNING_LION_TARGET];
    p.forceSettleLionsToState();
    expect(barrier.visible).toBe(false);
    expectBarrierGolden('solved');
    expectGatesGolden('solved');
    expectPondGolden('solved', true);
    step(16);
    expectBarrierGolden('solved +16');
    expectGatesGolden('solved +16');
    expectPondGolden('solved +16', true);
    // 导水槽水线与入池涟漪位置对照旧公式：首个 fillEllipse 落在 0 号狮导水槽的 poolPoint。
    const poolDrop = feederWater.calls.find((c) => c[0] === 'fillEllipse');
    expect(poolDrop).toBeDefined();
    expect(poolDrop![1]).toBeCloseTo(layout.feeders[0]!.poolPoint.x, 9);
    expect(poolDrop![2]).toBeCloseTo(layout.feeders[0]!.poolPoint.y, 9);
    expect(poolDrop![3]).toBe(66);
    expect(poolDrop![4]).toBe(28);

    // 5) 偏门开启：两门同时可见；内门静止、偏门门槛随 eased 变化，golden 仍逐命令一致。
    p.openYangxinGate(true, { playSound: false });
    let { yangxinOpen } = gateOpenState(p);
    while (yangxinOpen < 1) {
      step(120);
      yangxinOpen = gateOpenState(p).yangxinOpen;
      expectGatesGolden('yangxin opening step');
      expectPondGolden('yangxin opening step', true);
    }
    expectGatesGolden('both opened');
    expectBarrierGolden('both opened');
    expectPondGolden('both opened', true);

    // 6) 两门全开静止：连续帧内门静态层零重绘，而莲池/槽水脉冲仍在更新。
    const clearsBefore = [
      l.innerInterior.clears,
      l.innerThreshold.clears,
      l.yangxinInterior.clears,
      l.yangxinThreshold.clears,
    ];
    const timeBefore = visualTime(p);
    step(16);
    step(16);
    expect([
      l.innerInterior.clears,
      l.innerThreshold.clears,
      l.yangxinInterior.clears,
      l.yangxinThreshold.clears,
    ]).toEqual(clearsBefore);
    expect(visualTime(p)).toBeGreaterThan(timeBefore);
    expect(feederWater.calls.length).toBeGreaterThan(0);
    expect(poolGlow.calls.length).toBeGreaterThan(0);
    expectGatesGolden('both opened resting');
    expectPondGolden('both opened resting', true);

    p.destroy();
  });

  it('纯绘制函数：任意几何下 28 + 10 条带的位置 / 尺寸 / 颜色随几何正确缩放，并与旧公式逐命令一致', () => {
    const geom: KunningGateBackdropGeometry = {
      leftAxisX: 123.5,
      lintelBottomY: 45.25,
      thresholdY: 345.25,
      netWidth: 210,
      leafHeight: 300,
    };
    const eased = 0.37;
    const interior = createRecordingGraphics();
    const threshold = createRecordingGraphics();
    drawKunningGateInteriorBands(interior as never, geom);
    drawKunningGateThresholdBands(threshold as never, geom, eased);

    const legacy = legacyGateGlowCalls(geom, eased).slice(1);
    expect([...interior.calls, ...threshold.calls]).toEqual(legacy);
    expectGateBands(interior, threshold, geom, eased);

    const rects = interior.calls.filter((c) => c[0] === 'fillRect');
    expect(rects[0]).toEqual(['fillRect', 123.5, 45.25, 210, 300 / 28 + 0.8]);
    const last = rects[27]!;
    expect(last[1]).toBe(123.5);
    expect(last[2]).toBeCloseTo(45.25 + 27 * (300 / 28), 9);
    expect(last[3]).toBe(210);
    expect(last[4]).toBeCloseTo(300 / 28 + 0.8, 9);
    const tRects = threshold.calls.filter((c) => c[0] === 'fillRect');
    expect(tRects[0]).toEqual(['fillRect', 123.5, 340.25, 210, 5.15]);
    expect(tRects[9]).toEqual(['fillRect', 123.5, 295.25, 210, 5.15]);
  });
});
