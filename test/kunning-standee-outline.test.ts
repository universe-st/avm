import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * 立物 1 源 px 深色描边护栏（C3 笔触统一）。
 *
 * - 默认关闭：def 不给 `standeeOutline` 时不派生任何纹理，立物仍用源 key；
 * - 慈宁宫 def 未开启、坤宁宫 def 显式开启（源码级 + 运行时双查）；
 * - 开启后：派生纹理与源**同尺寸**、描边像素确实存在（alpha 膨胀 + 只描外轮廓）、
 *   源像素逐字节不变、NEAREST 过滤、立物显示尺寸/雾态显隐/树冠遮挡半透明都不受影响；
 * - 源纹理不存在仍跳过（`scene.textures.exists` 守卫不被破坏）；缺 `createCanvas`/`document` 回落源纹理。
 */

vi.mock('phaser', () => ({
  default: { Textures: { FilterMode: { LINEAR: 0, NEAREST: 1 } } },
}));

import { FieldGarden } from '../src/explore/features/garden/field-garden';
import type { FieldGardenContext, FieldGardenDef } from '../src/explore/features/garden/garden-types';
import {
  STANDEE_OUTLINE_SOLID_ALPHA,
  ensureStandeeOutlineTexture,
  standeeOutlinePixels,
  standeeOutlineTextureKey,
} from '../src/explore/features/garden/standee-outline';

const OUTLINE = { color: 0x1a1410, px: 1 } as const;
const OUTLINE_RGBA = [0x1a, 0x14, 0x10, 255] as const;

/* ------------------------------------------------------------------ 假画布 / 假纹理 */

interface FakeCanvas {
  width: number;
  height: number;
  getContext(): FakeContext;
  readonly pixels: Uint8ClampedArray;
}

interface FakeContext {
  clearRect(x: number, y: number, w: number, h: number): void;
  drawImage(image: { readonly pixels?: Uint8ClampedArray }, dx: number, dy: number, dw: number, dh: number): void;
  getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray; width: number; height: number };
  putImageData(image: { data: Uint8ClampedArray }, dx: number, dy: number): void;
}

function makeCanvas(): FakeCanvas {
  let buffer: Uint8ClampedArray | null = null;
  let bufferSize = '';
  const canvas = {
    width: 0,
    height: 0,
    get pixels(): Uint8ClampedArray {
      const size = `${canvas.width}x${canvas.height}`;
      if (!buffer || bufferSize !== size) {
        buffer = new Uint8ClampedArray(canvas.width * canvas.height * 4);
        bufferSize = size;
      }
      return buffer;
    },
    getContext(): FakeContext {
      return {
        clearRect() {
          canvas.pixels.fill(0);
        },
        drawImage(image, dx, dy, dw, dh) {
          const source = image.pixels;
          if (!source || dw !== canvas.width || dh !== canvas.height) throw new Error('drawImage: 尺寸不符');
          canvas.pixels.set(source.subarray(0, canvas.pixels.length), dx * 4 + dy * canvas.width * 4);
        },
        getImageData(_x: number, _y: number, w: number, h: number) {
          if (w !== canvas.width || h !== canvas.height) throw new Error('getImageData: 尺寸不符');
          return { data: new Uint8ClampedArray(canvas.pixels), width: w, height: h };
        },
        putImageData(image, dx, dy) {
          if (dx !== 0 || dy !== 0) throw new Error('putImageData: 只支持 (0,0)');
          canvas.pixels.set(image.data);
        },
      };
    },
  };
  return canvas as unknown as FakeCanvas;
}

interface SourceImage {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8ClampedArray;
}

function makeSourceImage(width: number, height: number, paint: (x: number, y: number) => readonly [number, number, number, number]): SourceImage {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = paint(x, y);
      const o = (y * width + x) * 4;
      pixels[o] = r;
      pixels[o + 1] = g;
      pixels[o + 2] = b;
      pixels[o + 3] = a;
    }
  }
  return { width, height, pixels };
}

interface FakeImage {
  x: number;
  y: number;
  key: string;
  frame: unknown;
  alpha: number;
  visible: boolean;
  depth: number;
  originX: number;
  originY: number;
  displayW: number;
  displayH: number;
  destroyed: boolean;
  setOrigin(ox: number, oy: number): FakeImage;
  setDisplaySize(w: number, h: number): FakeImage;
  setDepth(d: number): FakeImage;
  setAlpha(a: number): FakeImage;
  setVisible(v: boolean): FakeImage;
  setFlipX(v: boolean): FakeImage;
  destroy(): void;
}

function makeImage(x: number, y: number, key: string, frame?: unknown): FakeImage {
  const img: FakeImage = {
    x, y, key, frame, alpha: 1, visible: true, depth: 0, originX: 0.5, originY: 0.5,
    displayW: 0, displayH: 0, destroyed: false,
    setOrigin(ox, oy) { img.originX = ox; img.originY = oy; return img; },
    setDisplaySize(w, h) { img.displayW = w; img.displayH = h; return img; },
    setDepth(d) { img.depth = d; return img; },
    setAlpha(a) { img.alpha = a; return img; },
    setVisible(v) { img.visible = v; return img; },
    setFlipX() { return img; },
    destroy() { img.destroyed = true; },
  };
  return img;
}

function makeWorld(options: {
  sources?: Record<string, SourceImage>;
  withCreateCanvas?: boolean;
  withDocument?: boolean;
  visible?: string[];
  explored?: string[];
  feet?: { x: number; y: number };
} = {}) {
  const sources = options.sources ?? {};
  const canvasTextures = new Map<string, { canvas: FakeCanvas; refreshed: number }>();
  const filters = new Map<string, number>();
  const images: FakeImage[] = [];
  const createCanvasCalls: string[] = [];
  const textures = {
    exists: (key: string) => key in sources || canvasTextures.has(key),
    get: (key: string) => ({
      setFilter: (mode: number) => { filters.set(key, mode); },
      getSourceImage: () => sources[key] ?? null,
    }),
    createCanvas: options.withCreateCanvas === false
      ? undefined
      : (key: string, width: number, height: number) => {
        createCanvasCalls.push(key);
        if (canvasTextures.has(key)) return null;
        const canvas = makeCanvas();
        canvas.width = width;
        canvas.height = height;
        const entry = { canvas, refreshed: 0 };
        canvasTextures.set(key, entry);
        return {
          canvas,
          context: canvas.getContext(),
          refresh: () => { entry.refreshed += 1; },
        };
      },
  };
  const scene = {
    textures,
    add: {
      image: (x: number, y: number, key: string, frame?: unknown) => {
        const image = makeImage(x, y, key, frame);
        images.push(image);
        return image;
      },
      graphics: () => {
        const g = { setDepth() { return g; }, clear() {}, destroy() {} };
        return g;
      },
    },
  };
  const ctx = {
    scene: scene as unknown as FieldGardenContext['scene'],
    visible: new Set(options.visible ?? []),
    explored: new Set(options.explored ?? []),
    visionRevision: 0,
    reduced: false,
    player: {
      position: options.feet ?? { x: 5, y: 15 },
      display: { displayWidth: 10, displayHeight: 20, originY: 0.985 },
    },
    isWorldPaused: () => false,
  } as unknown as FieldGardenContext & {
    visible: Set<string>;
    explored: Set<string>;
    visionRevision: number;
  };
  return { ctx, scene, images, textures, sources, canvasTextures, filters, createCanvasCalls };
}

function makeDef(overrides: {
  outline?: { color: number; px: number; skipNames?: readonly string[] };
  frame?: string;
  canopy?: boolean;
  key?: string;
  extraItems?: readonly { name: string; key: string }[];
} = {}): FieldGardenDef {
  return {
    runtime: {
      tileSize: 10,
      cols: 4,
      rows: 4,
      mapHeight: 40,
      dt: { fallbackMs: 0, maxMs: 120 },
      prePauseSync: ['standees', 'tree-occlusion'],
      onBuild: { syncStandees: true, syncTreeOcclusion: true },
      fxIntervalMs: 1000 / 30,
      fxAccumulate: 'remainder',
    },
    terrain: { blocks: [] },
    standees: {
      items: [
        {
          name: overrides.canopy ? 'tree-bloom' : 'flowerpot',
          key: overrides.key ?? 'standee.flowerpot',
          x: 5,
          y: 20,
          w: 10,
          h: 12,
          col: 0,
          row: 1,
          probes: [{ col: 0, row: 0, weight: 1 }],
        },
        ...(overrides.extraItems ?? []).map((item, index) => ({
          name: item.name,
          key: item.key,
          x: 15,
          y: 20 + index,
          w: 10,
          h: 12,
          col: 1,
          row: 1,
          probes: [{ col: 1, row: 0, weight: 1 }],
        })),
      ],
      ...(overrides.frame === undefined ? {} : { frame: overrides.frame }),
      depth: (baseY) => 1000 + baseY,
    },
    ...(overrides.canopy ? { canopyNames: ['tree-bloom'] } : {}),
    ...(overrides.outline ? { standeeOutline: overrides.outline } : {}),
  };
}

/** 4×4 不透明红方块居中的 8×8 源图：方块外全是透明像素。 */
function squareSource(): SourceImage {
  return makeSourceImage(8, 8, (x, y) => (
    x >= 2 && x <= 5 && y >= 2 && y <= 5 ? [200, 40, 40, 255] : [0, 0, 0, 0]
  ));
}

function pixelAt(pixels: Uint8ClampedArray, width: number, x: number, y: number): number[] {
  const o = (y * width + x) * 4;
  return [pixels[o]!, pixels[o + 1]!, pixels[o + 2]!, pixels[o + 3]!];
}

function installFakeDocument(): void {
  (globalThis as { document?: unknown }).document = { createElement: () => makeCanvas() };
}

function removeFakeDocument(): void {
  delete (globalThis as { document?: unknown }).document;
}

afterEach(() => {
  removeFakeDocument();
  vi.restoreAllMocks();
});

/* ------------------------------------------------------------------ 纯函数 */

describe('standeeOutlinePixels · alpha 膨胀只描外轮廓', () => {
  it('有图像素逐字节不变；紧邻有图的透明像素填不透明描边色；更远的透明像素不动', () => {
    const source = squareSource();
    const before = new Uint8ClampedArray(source.pixels);
    const out = standeeOutlinePixels(source.pixels, 8, 8, OUTLINE);
    expect(source.pixels).toEqual(before); // 不改入参
    // 方块内像素不变
    for (let y = 2; y <= 5; y += 1) {
      for (let x = 2; x <= 5; x += 1) expect(pixelAt(out, 8, x, y)).toEqual([200, 40, 40, 255]);
    }
    // 贴着方块的一圈（8 邻域）全部是描边色
    for (let y = 1; y <= 6; y += 1) {
      for (let x = 1; x <= 6; x += 1) {
        if (x >= 2 && x <= 5 && y >= 2 && y <= 5) continue;
        expect(pixelAt(out, 8, x, y)).toEqual([...OUTLINE_RGBA]);
      }
    }
    // 再往外一圈仍是透明
    for (const [x, y] of [[0, 0], [7, 0], [0, 7], [7, 7], [1, 0], [0, 1], [6, 0], [7, 6]] as const) {
      expect(pixelAt(out, 8, x, y)).toEqual([0, 0, 0, 0]);
    }
  });

  it('外沿半透明柔边像素也描（不漏边）；立物内部被有图包住的半透明像素不描（不出现黑块）', () => {
    // 6×6：x 2–4 × y 1–4 有图；其中 (3,3) 是被有图四邻包住的内部半透明像素（alpha 100）；
    // 外沿 (1,2) 是与画布外连通的半透明柔边（alpha 60）。
    const withHalo = makeSourceImage(6, 6, (x, y) => {
      if (x === 3 && y === 3) return [250, 220, 120, 100];
      if (x >= 2 && x <= 4 && y >= 1 && y <= 4) return [200, 40, 40, 255];
      if (x === 1 && y === 2) return [200, 40, 40, 60];
      return [0, 0, 0, 0];
    });
    const out = standeeOutlinePixels(withHalo.pixels, 6, 6, OUTLINE);
    // 内部半透明像素保持原样（不涂黑）
    expect(pixelAt(out, 6, 3, 3)).toEqual([250, 220, 120, 100]);
    // 外沿柔边像素（alpha 60 < 128，紧邻有图且与画布外连通）被描边
    expect(pixelAt(out, 6, 1, 2)).toEqual([...OUTLINE_RGBA]);
    // 贴图边缘的透明像素照常描
    expect(pixelAt(out, 6, 1, 1)).toEqual([...OUTLINE_RGBA]);
  });

  it('px>1 加粗；alpha 恰为阈值算有图；非法尺寸/短缓冲原样返回', () => {
    const source = squareSource();
    const thick = standeeOutlinePixels(source.pixels, 8, 8, { color: 0x1a1410, px: 2 });
    expect(pixelAt(thick, 8, 0, 0)).toEqual([...OUTLINE_RGBA]); // 两圈都描到了
    expect(pixelAt(thick, 8, 2, 2)).toEqual([200, 40, 40, 255]);
    const threshold = makeSourceImage(3, 3, (x, y) => (
      x === 1 && y === 1 ? [10, 20, 30, STANDEE_OUTLINE_SOLID_ALPHA] : [0, 0, 0, 0]
    ));
    const out = standeeOutlinePixels(threshold.pixels, 3, 3, OUTLINE);
    expect(pixelAt(out, 3, 1, 1)).toEqual([10, 20, 30, STANDEE_OUTLINE_SOLID_ALPHA]);
    expect(pixelAt(out, 3, 0, 0)).toEqual([...OUTLINE_RGBA]);
    const short = new Uint8ClampedArray(4);
    expect(standeeOutlinePixels(short, 4, 4, OUTLINE)).toEqual(short);
    expect(standeeOutlinePixels(source.pixels, 0, 8, OUTLINE)).toEqual(source.pixels);
  });

  it('派生 key 带源 key / 描边色 / 宽度 / 源尺寸（源图换尺寸不会复用旧派生纹理）', () => {
    const key = standeeOutlineTextureKey('standee.flowerpot', OUTLINE, 136, 124);
    expect(key).toContain('standee.flowerpot');
    expect(key).toContain('1a1410');
    expect(key).toContain('136x124');
    expect(standeeOutlineTextureKey('standee.flowerpot', OUTLINE, 272, 248)).not.toBe(key);
  });
});

/* ------------------------------------------------------------------ 场景接线 */

describe('ensureStandeeOutlineTexture · 场景接线与回落', () => {
  it('派生纹理与源同尺寸、描边像素存在、源像素不变、refresh 一次、NEAREST 过滤', () => {
    installFakeDocument();
    const source = squareSource();
    const w = makeWorld({ sources: { 'standee.flowerpot': source } });
    const key = ensureStandeeOutlineTexture(w.scene as never, 'standee.flowerpot', OUTLINE);
    expect(key).toBe(standeeOutlineTextureKey('standee.flowerpot', OUTLINE, 8, 8));
    expect(w.textures.exists(key!)).toBe(true);
    const entry = w.canvasTextures.get(key!)!;
    expect(entry.canvas.width).toBe(source.width);
    expect(entry.canvas.height).toBe(source.height);
    expect(entry.refreshed).toBe(1);
    expect(w.filters.get(key!)).toBe(1); // NEAREST
    const pixels = entry.canvas.pixels;
    expect(pixelAt(pixels, 8, 3, 3)).toEqual([200, 40, 40, 255]);
    expect(pixelAt(pixels, 8, 1, 3)).toEqual([...OUTLINE_RGBA]);
    expect(pixelAt(pixels, 8, 0, 0)).toEqual([0, 0, 0, 0]);
    // 同一源 key 再调一次：复用已建纹理，不再 createCanvas
    expect(ensureStandeeOutlineTexture(w.scene as never, 'standee.flowerpot', OUTLINE)).toBe(key);
    expect(w.createCanvasCalls).toHaveLength(1);
  });

  it('源纹理不存在 / 缺 createCanvas / 缺 document：一律回落 null，不建纹理不抛错', () => {
    installFakeDocument();
    const w = makeWorld({ sources: { 'standee.flowerpot': squareSource() } });
    expect(ensureStandeeOutlineTexture(w.scene as never, 'standee.missing', OUTLINE)).toBeNull();
    expect(w.createCanvasCalls).toHaveLength(0);

    const noCanvas = makeWorld({ sources: { 'standee.flowerpot': squareSource() }, withCreateCanvas: false });
    expect(ensureStandeeOutlineTexture(noCanvas.scene as never, 'standee.flowerpot', OUTLINE)).toBeNull();

    removeFakeDocument();
    expect(ensureStandeeOutlineTexture(w.scene as never, 'standee.flowerpot', OUTLINE)).toBeNull();
    expect(w.createCanvasCalls).toHaveLength(0);
  });
});

/* ------------------------------------------------------------------ FieldGarden 护栏 */

describe('FieldGarden 立物描边 · 默认关闭 / 慈宁宫不受影响 / 开启后派生', () => {
  it('默认关闭：def 不给 standeeOutline 时不派生纹理，立物仍用源 key 与源 frame', () => {
    installFakeDocument();
    const w = makeWorld({ sources: { 'standee.flowerpot': squareSource() }, visible: ['0,0'], explored: ['0,0'] });
    const garden = new FieldGarden(w.ctx, makeDef({ frame: '__BASE' }));
    expect(w.createCanvasCalls).toHaveLength(0);
    expect(w.canvasTextures.size).toBe(0);
    expect(w.images).toHaveLength(1);
    expect(w.images[0]!.key).toBe('standee.flowerpot');
    expect(w.images[0]!.frame).toBe('__BASE');
    garden.destroy();
  });

  it('慈宁宫 def 未开启、坤宁宫 def 显式开启（1 源 px #1a1410）', () => {
    const cining = readFileSync(new URL('../src/world/cining-garden.ts', import.meta.url), 'utf8');
    expect(cining).not.toContain('standeeOutline');
    const kunning = readFileSync(new URL('../src/world/kunning-garden.ts', import.meta.url), 'utf8');
    expect(kunning).toContain('export const KUNNING_STANDEE_OUTLINE = {');
    expect(kunning).toContain('color: 0x1a1410,');
    expect(kunning).toContain('px: 1,');
    // 有机体立物（树冠/花/草/芦苇/绿篱）不描边：2026-12-31 用户真机反馈「灌木出戏」后加入。
    // 2027-01-01 补景轮：新立物 peony-pink 与两种低矮花丛也是细碎叶尖的有机体，一并跳过硬描边。
    for (const name of ['hedge', 'tree-bloom', 'tree-bare', 'peony', 'peony-white', 'peony-pink', 'hosta', 'reeds', 'flower-cluster-pink', 'flower-cluster-iris']) {
      expect(kunning).toContain(`'${name}'`);
    }
    expect(kunning).toMatch(/skipNames:\s*\[/);
    expect(kunning).toContain('standeeOutline: KUNNING_STANDEE_OUTLINE');
    // 类型上必须是可选字段：不给就是关闭，没有默认值
    const types = readFileSync(new URL('../src/explore/features/garden/garden-types.ts', import.meta.url), 'utf8');
    expect(types).toContain('readonly standeeOutline?: FieldGardenStandeeOutlineDef;');
    const field = readFileSync(new URL('../src/explore/features/garden/field-garden.ts', import.meta.url), 'utf8');
    expect(field).not.toContain('textures.remove');
  });

  it('skipNames：被跳过的有机体立物不派生描边纹理（仍用源 key），同一 def 里其它立物照常派生', () => {
    installFakeDocument();
    const w = makeWorld({
      sources: { 'standee.flowerpot': squareSource(), 'standee.hedge': squareSource() },
      visible: ['0,0'],
      explored: ['0,0'],
    });
    const garden = new FieldGarden(w.ctx, makeDef({
      outline: { color: 0x1a1410, px: 1, skipNames: ['hedge'] },
      frame: '__BASE',
      extraItems: [{ name: 'hedge', key: 'standee.hedge' }],
    }));
    const derivedKey = standeeOutlineTextureKey('standee.flowerpot', OUTLINE, 8, 8);
    expect(w.images).toHaveLength(2);
    // 花缸照常派生；绿篱仍用源 key（不建派生纹理）
    expect(w.images[0]!.key).toBe(derivedKey);
    expect(w.images[1]!.key).toBe('standee.hedge');
    expect(w.canvasTextures.has(derivedKey)).toBe(true);
    expect(w.canvasTextures.has(standeeOutlineTextureKey('standee.hedge', OUTLINE, 8, 8))).toBe(false);
    expect(w.createCanvasCalls).toHaveLength(1);
    garden.destroy();
  });

  it('开启后：立物改用同尺寸派生纹理（描边像素确实存在），显示尺寸与雾态显隐不变', () => {
    installFakeDocument();
    const source = squareSource();
    const w = makeWorld({ sources: { 'standee.flowerpot': source }, visible: ['0,0'], explored: ['0,0'] });
    const garden = new FieldGarden(w.ctx, makeDef({ outline: OUTLINE, frame: '__BASE' }));
    const derivedKey = standeeOutlineTextureKey('standee.flowerpot', OUTLINE, 8, 8);
    expect(w.images).toHaveLength(1);
    const image = w.images[0]!;
    expect(image.key).toBe(derivedKey);
    expect(image.frame).toBe('__BASE');
    expect(image).toMatchObject({ x: 5, y: 20, displayW: 10, displayH: 12, originX: 0.5, originY: 1, depth: 1020 });
    // 雾态显隐照旧（visible 格 → 可见且 alpha 1）
    expect(image.visible).toBe(true);
    expect(image.alpha).toBe(1);
    // 派生纹理：与源同尺寸 + 描边像素存在 + 源像素不变 + NEAREST
    const entry = w.canvasTextures.get(derivedKey)!;
    expect([entry.canvas.width, entry.canvas.height]).toEqual([source.width, source.height]);
    const pixels = entry.canvas.pixels;
    expect(pixelAt(pixels, 8, 3, 3)).toEqual([200, 40, 40, 255]);
    let outlinePixels = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] === 255 && pixels[i] === 0x1a && pixels[i + 1] === 0x14 && pixels[i + 2] === 0x10) outlinePixels += 1;
    }
    expect(outlinePixels).toBe(20); // 4×4 方块外一圈（含对角）：6×6 − 4×4 = 20
    expect(w.filters.get(derivedKey)).toBe(1);
    expect(w.filters.get('standee.flowerpot')).toBe(1);
    garden.destroy();
  });

  it('源纹理不存在的立物仍被跳过（exists 守卫不破坏）；自定义裁帧名的 def 不派生', () => {
    installFakeDocument();
    const missing = makeWorld({ sources: {}, visible: ['0,0'] });
    new FieldGarden(missing.ctx, makeDef({ outline: OUTLINE, key: 'standee.missing' })).destroy();
    expect(missing.images).toHaveLength(0);
    expect(missing.createCanvasCalls).toHaveLength(0);

    const customFrame = makeWorld({ sources: { 'standee.flowerpot': squareSource() }, visible: ['0,0'] });
    new FieldGarden(customFrame.ctx, makeDef({ outline: OUTLINE, frame: 'crop-0' })).destroy();
    expect(customFrame.createCanvasCalls).toHaveLength(0);
    expect(customFrame.images[0]!.key).toBe('standee.flowerpot');
    expect(customFrame.images[0]!.frame).toBe('crop-0');
  });

  it('开启描边后树冠遮挡半透明照旧（80ms → 0.7，再 80ms → 0.4），派生纹理不被换回源 key', () => {
    installFakeDocument();
    const w = makeWorld({
      sources: { 'standee.flowerpot': squareSource() },
      visible: ['0,0'],
      explored: ['0,0'],
      feet: { x: 5, y: 15 },
    });
    const garden = new FieldGarden(w.ctx, makeDef({ outline: OUTLINE, canopy: true }));
    const image = w.images[0]!;
    expect(image.key).toBe(standeeOutlineTextureKey('standee.flowerpot', OUTLINE, 8, 8));
    expect(garden.debug().treeOccludedNow).toBe(1);
    garden.update(80);
    expect(image.alpha).toBeCloseTo(0.7, 6);
    garden.update(80);
    expect(image.alpha).toBeCloseTo(0.4, 6);
    expect(image.key).toBe(standeeOutlineTextureKey('standee.flowerpot', OUTLINE, 8, 8));
    garden.destroy();
  });
});
