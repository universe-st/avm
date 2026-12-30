import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/ui/pixel', () => ({ setPixelTextures: vi.fn() }));
vi.mock('phaser', () => ({ default: {} }));

import {
  CINING_BRIDGE_DECK_DEPTH,
  CINING_WATER_LAYERS,
  CINING_WATER_SURFACE,
  ciningWaterDepthOrder,
  ciningWaterLayersOrdered,
} from '../src/world/cining-water';
import { LAYERS } from '../src/render/layers';
import { CINING_ASSET_KEYS } from '../src/assets/keys';
import { BUNDLES, collectAssets } from '../src/assets/bundles';
import {
  CINING_MAP_BLOCKS,
  CINING_MAP_STANDEES,
  CINING_MAP_TILE,
  CINING_MAP_WATER_DECORS,
  CINING_MAP_WATER_LOTUS,
  CINING_MAP_WATER_RECTS,
} from '../src/world/cining-map.gen';
import {
  CINING_KOI_BANDS,
  CINING_KOI_MAX_ASPECT,
  CINING_KOI_PLAN,
  ciningKoiEnvelope,
  ciningKoiPose,
} from '../src/world/cining-koi';
import { ciningPropDepth } from '../src/world/cining-garden-reveal';
import { CiningGarden } from '../src/world/cining-garden';

/**
 * 慈宁宫水域遮挡护栏（2026-12-20 邮件 uid=268）：
 * 用户原话「游鱼在水中时应该被半透明的水遮挡。并且和荷叶、水草等装饰物重叠时，
 * 应该被装饰物遮挡，而不是游到荷叶上面。」
 *
 * 验证四件事：
 * 1) 唯一深度契约：水纹 < 锦鲤 < 半透明水面 < 荷叶装饰 < C4 桥面 < 白雾 < 角色/芦苇立物；
 * 2) 三处水池（南池西/东水带、北池）都铺同一水色/透明度的半透明水面罩层，8 条鱼全在其下；
 * 3) 6 簇荷叶已从底图拆成 4 块独立透明装饰层并盖在鱼/水面上（底图不再烘焙荷叶），
 *    8 丛芦苇仍是独立 standee 且根格全在水内、深度天然高于鱼/水面/荷叶；
 * 4) reduced 下水面/荷叶/鱼的层级不变，鱼的动画仍停在 t=0 静态姿态。
 */

const ROOT = process.cwd();
const PUBLIC = join(ROOT, 'public');
const GARDEN_SRC = readFileSync('src/world/cining-garden.ts', 'utf8');
const GARDEN_CODE = GARDEN_SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const FIELD_GARDEN_SRC = readFileSync('src/explore/features/garden/field-garden.ts', 'utf8');
const FIELD_GARDEN_CODE = FIELD_GARDEN_SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
// 通用半桥视觉主体在 explore/features/puzzles/bridge-seat-visual.ts（唯一实现）。
const PUZZLES_ART_SRC =
  readFileSync('src/world/cining-puzzles-art.ts', 'utf8') +
  readFileSync('src/explore/features/puzzles/bridge-seat-visual.ts', 'utf8');
const COMPOSE_SRC = readFileSync('tools/compose-cining-map.py', 'utf8');
const T = CINING_MAP_TILE;

function webpInfo(buffer: Buffer): { width: number; height: number; alpha: boolean } | null {
  if (buffer.length < 30 || buffer.toString('ascii', 0, 4) !== 'RIFF') return null;
  if (buffer.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buffer.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    const flags = buffer[20] ?? 0;
    return { width: 1 + (buffer.readUIntLE(24, 3) & 0xffffff), height: 1 + (buffer.readUIntLE(27, 3) & 0xffffff), alpha: (flags & 0x10) !== 0 };
  }
  if (chunk === 'VP8 ') return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff, alpha: false };
  if (chunk === 'VP8L') {
    const bits = buffer.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1, alpha: true };
  }
  return null;
}

function rectOfCell(c0: number, r0: number, c1: number, r1: number): readonly [number, number, number, number] {
  return [c0 * T, r0 * T, c1 * T, r1 * T];
}

function cellInWater(col: number, row: number): boolean {
  return CINING_MAP_WATER_RECTS.some(([c0, r0, c1, r1]) => col >= c0 && col < c1 && row >= r0 && row < r1);
}

interface FakeImage {
  x: number; y: number; key: string; alpha: number; visible: boolean; depth: number; scale: number;
  originX: number; originY: number; displayW: number; displayH: number; destroyed: boolean; frame: number; rotation: number;
  setOrigin(x: number, y: number): FakeImage;
  setDisplaySize(w: number, h: number): FakeImage;
  setDepth(d: number): FakeImage;
  setAlpha(a: number): FakeImage;
  setVisible(v: boolean): FakeImage;
  setScale(s: number): FakeImage;
  setTexture(k: string): FakeImage;
  setY(y: number): FakeImage;
  setPosition(x: number, y: number): FakeImage;
  setRotation(r: number): FakeImage;
  setFrame(f: number): FakeImage;
  setFlipX(v: boolean): FakeImage;
  destroy(): void;
}
interface Fill { color: number; alpha: number }
interface Rect { x: number; y: number; w: number; h: number }
interface FakeGraphics {
  depth: number; destroyed: boolean; fills: Fill[]; rects: Rect[];
  setDepth(d: number): FakeGraphics;
  clear(): void; lineStyle(...a: unknown[]): void; fillStyle(color: number, alpha: number): FakeGraphics;
  beginPath(): void; moveTo(...a: unknown[]): void; lineTo(...a: unknown[]): void; strokePath(): void;
  strokeRect(...a: unknown[]): void; fillRect(x: number, y: number, w: number, h: number): FakeGraphics;
  save(): void; restore(): void; translateCanvas(x: number, y: number): void; rotateCanvas(r: number): void; fillEllipse(x: number, y: number, w: number, h: number): FakeGraphics;
  destroy(): void;
}

function makeWorld(options: { reduced?: boolean } = {}) {
  const images: FakeImage[] = [];
  const graphics: FakeGraphics[] = [];
  const makeImage = (key: string, x: number, y: number): FakeImage => {
    const img: FakeImage = {
      x, y, key, alpha: 1, visible: true, depth: 0, scale: 1, originX: 0.5, originY: 0.5, displayW: 0, displayH: 0, destroyed: false, frame: 0, rotation: 0,
      setOrigin(ox, oy) { img.originX = ox; img.originY = oy; return img; },
      setDisplaySize(w, h) { img.displayW = w; img.displayH = h; return img; },
      setDepth(d) { img.depth = d; return img; },
      setAlpha(a) { img.alpha = a; return img; },
      setVisible(v) { img.visible = v; return img; },
      setScale(s) { img.scale = s; return img; },
      setTexture(k) { img.key = k; return img; },
      setY(yy) { img.y = yy; return img; },
      setPosition(xx, yy) { img.x = xx; img.y = yy; return img; },
      setRotation(r) { (img as unknown as { rotation: number }).rotation = r; return img; },
      setFrame(f) { (img as unknown as { frame: number }).frame = f; return img; },
      setFlipX(v) { (img as unknown as { flipped: boolean }).flipped = v; return img; },
      destroy() { img.destroyed = true; },
    };
    return img;
  };
  const makeGraphics = (): FakeGraphics => {
    const g: FakeGraphics = {
      depth: 0, destroyed: false, fills: [], rects: [],
      setDepth(d) { g.depth = d; return g; },
      clear() {},
      lineStyle() {},
      fillStyle(color, alpha) { g.fills.push({ color, alpha }); return g; },
      beginPath() {}, moveTo() {}, lineTo() {}, strokePath() {}, strokeRect() {}, save() {}, restore() {}, translateCanvas() {}, rotateCanvas() {},
      fillRect(x, y, w, h) { g.rects.push({ x, y, w, h }); return g; },
      fillEllipse() { return g; },
      destroy() { g.destroyed = true; },
    };
    return g;
  };
  const scene = {
    textures: {
      exists: () => true,
      get: () => ({ setFilter() {}, add() {}, has: () => true }),
    },
    add: {
      image: (x: number, y: number, key: string) => { const i = makeImage(key, x, y); images.push(i); return i; },
      graphics: () => { const g = makeGraphics(); graphics.push(g); return g; },
    },
  };
  const ctx = {
    scene,
    state: { lions: [0, 0, 0, 0], westDoor: false, eastDoor: false, westBridge: false, eastBridge: false, northOpen: false, completed: false, hasKey: false, cleared: [], keyDrop: null, explored: [] },
    visible: new Set<string>(),
    explored: new Set<string>(),
    visionRevision: 0,
    player: { position: { x: 24.5 * T, y: 66.5 * T } },
    reduced: options.reduced === true,
    preview: true,
    isWorldPaused: () => false,
    notify() {},
    changed() {},
  };
  return { ctx, images, graphics };
}

describe('慈宁宫水域分层契约（唯一真值 cining-water.ts）', () => {
  it('深度大顺序严格递增：background(0) < ripples(101) < koi(102) < surface(102.2) < decor(102.4) < bridgeDeck(103) < fog(500) < characters(1000)', () => {
    expect(CINING_WATER_LAYERS).toEqual({
      ripples: LAYERS.props + 1,
      koi: LAYERS.props + 2,
      surface: LAYERS.props + 2.2,
      decor: LAYERS.props + 2.4,
    });
    expect(CINING_BRIDGE_DECK_DEPTH).toBe(LAYERS.props + 3);
    expect(ciningWaterDepthOrder()).toEqual({
      background: LAYERS.background,
      ripples: 101,
      koi: 102,
      surface: 102.2,
      decor: 102.4,
      bridgeDeck: 103,
      fog: 500,
      characters: 1000,
    });
    expect(ciningWaterLayersOrdered()).toBe(true);
    // 负例：任何一层被调乱（如水面放回鱼下面）都必须判否。
    const broken = ciningWaterDepthOrder();
    expect(ciningWaterLayersOrdered({ ...broken, surface: broken.koi })).toBe(false);
    expect(ciningWaterLayersOrdered({ ...broken, decor: broken.bridgeDeck })).toBe(false);
    expect(ciningWaterLayersOrdered({ ...broken, bridgeDeck: broken.decor })).toBe(false);
    // C4 桥面容器仍固定在桥面档（103），荷叶装饰 102.4 必须低于它。
    expect(PUZZLES_ART_SRC).toContain('container.setDepth(LAYERS.props + 3);');
    expect(CINING_WATER_LAYERS.decor).toBeLessThan(LAYERS.props + 3);
    expect(LAYERS.props + 3).toBeLessThan(LAYERS.fog);
    expect(LAYERS.fog).toBeLessThan(LAYERS.characters);
  });

  it('半透明水面参数：青绿水色（G>R、G≥B）、alpha 0.30（>0 且 <0.6，既遮住鱼又可看清花色）', () => {
    expect(CINING_WATER_SURFACE.alpha).toBeCloseTo(0.3, 6);
    expect(CINING_WATER_SURFACE.alpha).toBeGreaterThan(0.05);
    expect(CINING_WATER_SURFACE.alpha).toBeLessThan(0.6);
    const color = CINING_WATER_SURFACE.color;
    const r = (color >> 16) & 0xff;
    const g = (color >> 8) & 0xff;
    const b = color & 0xff;
    expect(r).toBeGreaterThan(40);
    expect(r).toBeLessThan(120);
    expect(g).toBeGreaterThan(r + 20);
    expect(g).toBeGreaterThanOrEqual(b);
    expect(b).toBeGreaterThan(r);
    expect(Object.isFrozen(CINING_WATER_SURFACE)).toBe(true);
  });

  it('Garden 源码只用契约层：不写魔法 depth，不用调淡锦鲤本体冒充水面遮挡', () => {
    expect(GARDEN_SRC).toContain("from './cining-water'");
    expect(GARDEN_SRC).toContain('CINING_WATER_LAYERS.koi');
    expect(GARDEN_SRC).toContain('CINING_WATER_LAYERS.surface');
    expect(GARDEN_SRC).toContain('CINING_WATER_LAYERS.decor');
    expect(GARDEN_SRC).toContain('CINING_WATER_LAYERS.ripples');
    expect(GARDEN_SRC).toContain('CINING_WATER_SURFACE.color');
    expect(GARDEN_SRC).toContain('CINING_WATER_SURFACE.alpha');
    // 唯一实现 FieldGarden 不写魔法 depth；契约常量由慈宁宫配置注入。
    expect(GARDEN_CODE).not.toMatch(/setDepth\(\s*\d/);
    expect(FIELD_GARDEN_CODE).not.toMatch(/setDepth\(\s*\d/);
    expect(FIELD_GARDEN_CODE).not.toContain('setDepth(LAYERS.props + 2)');
    // 鱼的 buildKoi 不调用 setAlpha/setTint：遮挡必须来自上方真实图层，而不是把鱼调淡。
    const buildKoi = FIELD_GARDEN_CODE.slice(FIELD_GARDEN_CODE.indexOf('private buildKoi'), FIELD_GARDEN_CODE.indexOf('private buildSilk'));
    expect(buildKoi).not.toContain('setAlpha');
    expect(buildKoi).not.toContain('setTint');
  });
});

describe('慈宁宫水域运行时：三池水面罩层 / 8 条锦鲤 / 荷叶装饰层 / 芦苇立物', () => {
  it('三处水池（南池西/东水带 + 北池）整矩形铺同一 color/alpha 半透明水面层；每处池子都被覆盖且矩形精确等于 CINING_MAP_WATER_RECTS', () => {
    expect(CINING_MAP_WATER_RECTS).toEqual([[16, 39, 23, 48], [21, 22, 28, 26], [26, 39, 33, 48]]);
    const { ctx, graphics } = makeWorld();
    new CiningGarden(ctx as never);
    const surface = graphics.find((g) => g.depth === CINING_WATER_LAYERS.surface);
    expect(surface, '缺少半透明水面罩层 Graphics').toBeTruthy();
    expect(surface!.fills).toEqual([{ color: CINING_WATER_SURFACE.color, alpha: CINING_WATER_SURFACE.alpha }]);
    expect(surface!.rects).toEqual(CINING_MAP_WATER_RECTS.map(([c0, r0, c1, r1]) => ({ x: c0 * T, y: r0 * T, w: (c1 - c0) * T, h: (r1 - r0) * T })));
    // 三处池（含无鱼的北池）都拿到同一层：不是只给南池或只盖到水带。
    expect(surface!.rects).toHaveLength(3);
    expect(surface!.rects.map((r) => rectOfCell(r.x / T, r.y / T, (r.x + r.w) / T, (r.y + r.h) / T))).toEqual([
      rectOfCell(16, 39, 23, 48),
      rectOfCell(21, 22, 28, 26),
      rectOfCell(26, 39, 33, 48),
    ]);
    // 水面层在所有池的鱼带上方，但低于桥面(103)/白雾(500)。
    expect(surface!.depth).toBeGreaterThan(CINING_WATER_LAYERS.koi);
    expect(surface!.depth).toBeLessThan(CINING_WATER_LAYERS.decor);
    expect(surface!.depth).toBeLessThan(CINING_BRIDGE_DECK_DEPTH);
    expect(surface!.depth).toBeLessThan(LAYERS.fog);
  });

  it('8 条锦鲤全部在 koi 契约层；每条都只在自己的水带内（位于三处水池矩形中）；4 种花色齐全', () => {
    const { ctx, images } = makeWorld();
    new CiningGarden(ctx as never);
    const koiKeys = CINING_ASSET_KEYS.map.koi as readonly string[];
    const kois = images.filter((i) => koiKeys.includes(i.key));
    expect(kois).toHaveLength(8);
    expect(CINING_KOI_PLAN).toHaveLength(8);
    expect(new Set(CINING_KOI_PLAN.map((k) => k.texture)).size).toBe(4);
    for (const k of kois) expect(k.depth).toBe(CINING_WATER_LAYERS.koi);
    for (const band of CINING_KOI_BANDS) {
      expect(cellInWater(Math.floor(band.x0 / T), Math.floor(band.y0 / T))).toBe(true);
      expect(cellInWater(Math.floor((band.x1 - 1) / T), Math.floor((band.y1 - 1) / T))).toBe(true);
    }
    // 每条鱼初始落位都在四条水带之一，且在南池水面矩形内。
    const bands = CINING_KOI_PLAN.map((s) => CINING_KOI_BANDS[s.band]!);
    expect(bands.every((b) => b.x0 >= 16 * T && b.x1 <= 33 * T && b.y0 >= 39 * T && b.y1 <= 48 * T)).toBe(true);
    for (const k of kois) {
      const inBand = bands.some((b) => k.x > b.x0 && k.x < b.x1 && k.y > b.y0 && k.y < b.y1);
      expect(inBand, `koi (${k.x},${k.y})`).toBe(true);
      expect(k.depth).toBeLessThan(LAYERS.fog);
      expect(k.depth).toBeLessThan(LAYERS.characters);
    }
  });

  it('荷叶装饰层：4 块非空分块（2/3/4/5）按底图同坐标/同显示尺寸铺在 decor(102.4)，盖在锦鲤与水面之上、白雾/角色之下', () => {
    expect(CINING_MAP_WATER_DECORS.map((b) => b.index)).toEqual([2, 3, 4, 5]);
    for (const b of CINING_MAP_WATER_DECORS) {
      const terrain = CINING_MAP_BLOCKS[b.index]!;
      expect(b.col).toBe(terrain.col);
      expect(b.row).toBe(terrain.row);
      expect(b.cols).toBe(terrain.cols);
      expect(b.rows).toBe(terrain.rows);
      expect(b.w).toBe(terrain.w);
      expect(b.h).toBe(terrain.h);
    }
    const { ctx, images } = makeWorld();
    new CiningGarden(ctx as never);
    const decoKeys = CINING_MAP_WATER_DECORS.map((b) => b.key);
    expect(decoKeys).toEqual([...CINING_ASSET_KEYS.map.waterDecor]);
    const decos = images.filter((i) => decoKeys.includes(i.key));
    expect(decos).toHaveLength(4);
    for (const d of decos) {
      const block = CINING_MAP_WATER_DECORS.find((b) => b.key === d.key)!;
      expect(d.depth).toBe(CINING_WATER_LAYERS.decor);
      expect(d.x).toBe(block.col * T);
      expect(d.y).toBe(block.row * T);
      expect(d.displayW).toBe(block.cols * T);
      expect(d.displayH).toBe(block.rows * T);
      expect(d.originX).toBe(0);
      expect(d.originY).toBe(0);
      expect(d.depth).toBeGreaterThan(CINING_WATER_LAYERS.koi);
      expect(d.depth).toBeGreaterThan(CINING_WATER_LAYERS.surface);
      expect(d.depth).toBeLessThan(CINING_BRIDGE_DECK_DEPTH);
      expect(d.depth).toBeLessThan(LAYERS.fog);
      expect(d.depth).toBeLessThan(LAYERS.characters);
    }
    expect(CINING_MAP_WATER_LOTUS).toHaveLength(6);
    for (const l of CINING_MAP_WATER_LOTUS) expect(cellInWater(l.col, l.row)).toBe(true);
    // 6 簇分布：南池 4（西/东各 2，北/南水带各 1）+ 北池 2。
    const poolOf = (col: number, row: number) => CINING_MAP_WATER_RECTS.findIndex(([c0, r0, c1, r1]) => col >= c0 && col < c1 && row >= r0 && row < r1);
    const lotusPools = CINING_MAP_WATER_LOTUS.map((l) => poolOf(l.col, l.row));
    // CINING_MAP_WATER_RECTS 顺序：0 西半池 / 1 北池 / 2 东半池。
    expect(lotusPools.filter((p) => p === 0)).toHaveLength(2);
    expect(lotusPools.filter((p) => p === 1)).toHaveLength(2);
    expect(lotusPools.filter((p) => p === 2)).toHaveLength(2);
  });

  it('素材与合成：荷叶从底图拆到 water-deco-{2..5}.webp（1152×864 RGBA）；合成脚本把 lotus 烘进 deco 层而非底图', () => {
    expect(CINING_ASSET_KEYS.map.waterDecor).toEqual([
      'img.map.ch01.cining.waterDeco2',
      'img.map.ch01.cining.waterDeco3',
      'img.map.ch01.cining.waterDeco4',
      'img.map.ch01.cining.waterDeco5',
    ]);
    const all = collectAssets(['ch01.cining']);
    const ownKeys = BUNDLES['ch01.cining'].assets.map((a) => a.key);
    CINING_ASSET_KEYS.map.waterDecor.forEach((key, i) => {
      expect(ownKeys).toContain(key);
      const asset = all.find((a) => a.key === key);
      expect(asset, key).toBeTruthy();
      expect(asset!.url).toBe(`assets/img/map/ch01/cining/water-deco-${[2, 3, 4, 5][i]}.webp`);
      const abs = join(PUBLIC, asset!.url);
      expect(existsSync(abs), abs).toBe(true);
      const buf = readFileSync(abs);
      const info = webpInfo(buf);
      expect(info, key).toBeTruthy();
      expect([info!.width, info!.height]).toEqual([1152, 864]);
      expect(info!.alpha).toBe(true);
      expect(buf.length).toBeGreaterThan(5_000);
      expect(buf.length).toBeLessThan(100_000);
    });
    // 合成脚本：lotus 必须带 target=deco_img；旧版直接烘进 img 的写法不得回归。
    expect(COMPOSE_SRC).toContain('bake_sprite("lotus", lx, ly, width=lw, target=deco_img)');
    expect(COMPOSE_SRC).not.toContain('bake_sprite("lotus", lx, ly, width=lw)');
    expect(COMPOSE_SRC).toContain('water-deco-');
    expect(COMPOSE_SRC).toContain('CINING_MAP_WATER_DECORS');
    expect(COMPOSE_SRC).toContain('CINING_MAP_WATER_LOTUS');
    expect(COMPOSE_SRC).toContain('preserve_alpha=True');
  });

  it('芦苇 8 丛全是独立 standee 且根格在水内（西 3 / 东 3 / 北 2）；深度≥1000，天然高于鱼/水面/荷叶但同表参与角色遮挡', () => {
    const reeds = CINING_MAP_STANDEES.filter((s) => s.name === 'reeds');
    expect(reeds).toHaveLength(8);
    const waterStandees = CINING_MAP_STANDEES.filter((s) => cellInWater(s.col, s.row));
    expect(waterStandees.map((s) => s.name)).toEqual(Array(8).fill('reeds'));
    const poolOf = (col: number, row: number) => CINING_MAP_WATER_RECTS.findIndex(([c0, r0, c1, r1]) => col >= c0 && col < c1 && row >= r0 && row < r1);
    expect(reeds.filter((s) => poolOf(s.col, s.row) === 0)).toHaveLength(3);
    expect(reeds.filter((s) => poolOf(s.col, s.row) === 1)).toHaveLength(2);
    expect(reeds.filter((s) => poolOf(s.col, s.row) === 2)).toHaveLength(3);
    for (const reed of reeds) {
      const depth = ciningPropDepth(reed.y);
      expect(depth).toBeGreaterThan(CINING_WATER_LAYERS.decor);
      expect(depth).toBeGreaterThan(CINING_WATER_LAYERS.surface);
      expect(depth).toBeGreaterThan(CINING_WATER_LAYERS.koi);
      expect(depth).toBeGreaterThan(LAYERS.fog);
      expect(depth).toBeGreaterThanOrEqual(LAYERS.characters);
      expect(depth).toBeLessThan(LAYERS.fog + 1400);
    }
    // 运行时：8 张芦苇 standee 的 depth 与 ciningPropDepth 同源，且全部在荷叶层之上。
    const { ctx, images } = makeWorld();
    new CiningGarden(ctx as never);
    const reedsKey = CINING_ASSET_KEYS.map.standees.reeds;
    const reedImages = images.filter((i) => i.key === reedsKey);
    expect(reedImages).toHaveLength(8);
    for (const r of reedImages) {
      expect(r.depth).toBeGreaterThan(CINING_WATER_LAYERS.decor);
      expect(r.depth).toBeGreaterThan(CINING_WATER_LAYERS.surface);
      expect(r.depth).toBeGreaterThan(CINING_WATER_LAYERS.koi);
      expect(r.depth).toBeGreaterThan(LAYERS.fog);
    }
  });

  it('真实轨迹确有「鱼游到荷叶/芦苇之下」的重叠：4 个南池荷叶簇均与至少一条鱼包络相交；8 条鱼任意时刻都在水面/荷叶之下', () => {
    const southLotus = CINING_MAP_WATER_LOTUS.filter((l) => l.row >= 39);
    expect(southLotus).toHaveLength(4);
    const reedSprites = CINING_MAP_STANDEES.filter((s) => s.name === 'reeds');
    const lotusesHit = new Set<number>();
    const reedsHit = new Set<number>();
    const fishWithLotus = new Set<number>();
    const fishWithReed = new Set<number>();
    for (let i = 0; i < CINING_KOI_PLAN.length; i += 1) {
      const spec = CINING_KOI_PLAN[i]!;
      const r = ciningKoiEnvelope(spec);
      expect(r).toBeGreaterThan(spec.size / 2);
      expect(CINING_KOI_MAX_ASPECT).toBeGreaterThan(0);
      for (let t = 0; t <= 120000; t += 200) {
        const p = ciningKoiPose(spec, t);
        southLotus.forEach((l, li) => {
          // 旋转包络圆 vs 荷叶簇包围盒（底根中心 x/y + w/h）。
          const nx = Math.max(l.x - l.w / 2, Math.min(p.x, l.x + l.w / 2));
          const ny = Math.max(l.y - l.h, Math.min(p.y, l.y));
          if (Math.hypot(p.x - nx, p.y - ny) <= r) { lotusesHit.add(li); fishWithLotus.add(i); }
        });
        reedSprites.forEach((reed, ri) => {
          const nx = Math.max(reed.x - reed.w / 2, Math.min(p.x, reed.x + reed.w / 2));
          const ny = Math.max(reed.y - reed.h, Math.min(p.y, reed.y));
          if (Math.hypot(p.x - nx, p.y - ny) <= r) { reedsHit.add(ri); fishWithReed.add(i); }
        });
      }
    }
    // 南池每个荷叶簇都会真的被鱼身压到（触发遮挡）；南池 6 丛芦苇全部与至少一条鱼轨迹重叠。
    // 北池无鱼（CINING_KOI_PLAN 只在南池四条水带），北池 2 簇荷叶 + 2 丛芦苇仍与鱼共用同一深度契约。
    expect(lotusesHit.size).toBe(4);
    const southReedIndexes = reedSprites.map((s, i) => (s.row >= 39 ? i : -1)).filter((i) => i >= 0);
    expect(southReedIndexes).toHaveLength(6);
    expect([...reedsHit].sort()).toEqual(southReedIndexes);
    expect(fishWithLotus.size).toBeGreaterThanOrEqual(6);
    expect(fishWithReed.size).toBeGreaterThanOrEqual(6);
    // 定格锚点：t=0 fish0 在西北荷叶簇包围盒内、fish6 在东南荷叶簇包围盒内（reduced 静态姿态同样受荷叶遮挡）。
    const fish0 = ciningKoiPose(CINING_KOI_PLAN[0]!, 0);
    const westNorth = southLotus.find((l) => l.x === 1728 && l.y === 4003)!;
    expect(fish0.x).toBeGreaterThan(westNorth.x - westNorth.w / 2);
    expect(fish0.x).toBeLessThan(westNorth.x + westNorth.w / 2);
    expect(fish0.y).toBeGreaterThan(westNorth.y - westNorth.h);
    expect(fish0.y).toBeLessThan(westNorth.y);
    const fish6 = ciningKoiPose(CINING_KOI_PLAN[6]!, 0);
    const eastSouth = southLotus.find((l) => l.x === 2986 && l.y === 4435)!;
    expect(fish6.x).toBeGreaterThan(eastSouth.x - eastSouth.w / 2);
    expect(fish6.x).toBeLessThan(eastSouth.x + eastSouth.w / 2);
    expect(fish6.y).toBeGreaterThan(eastSouth.y - eastSouth.h);
    expect(fish6.y).toBeLessThan(eastSouth.y);
  });

  it('reduced 减弱动效：水面层、荷叶装饰层、8 条锦鲤仍按同一深度顺序存在，鱼停 t=0 静态姿态且不推进；芦苇仍高于装饰层', () => {
    const { ctx, images, graphics } = makeWorld({ reduced: true });
    const garden = new CiningGarden(ctx as never);
    const surface = graphics.find((g) => g.depth === CINING_WATER_LAYERS.surface);
    expect(surface).toBeTruthy();
    expect(surface!.fills).toEqual([{ color: CINING_WATER_SURFACE.color, alpha: CINING_WATER_SURFACE.alpha }]);
    const koiKeys = CINING_ASSET_KEYS.map.koi as readonly string[];
    const kois = images.filter((i) => koiKeys.includes(i.key));
    expect(kois).toHaveLength(8);
    expect(kois.every((k) => k.depth === CINING_WATER_LAYERS.koi)).toBe(true);
    const decoKeys: readonly string[] = CINING_ASSET_KEYS.map.waterDecor;
    const decos = images.filter((i) => decoKeys.includes(i.key));
    expect(decos).toHaveLength(4);
    expect(decos.every((d) => d.depth === CINING_WATER_LAYERS.decor)).toBe(true);
    expect(decos.every((d) => d.depth > CINING_WATER_LAYERS.koi && d.depth > surface!.depth)).toBe(true);
    const reeds = images.filter((i) => i.key === CINING_ASSET_KEYS.map.standees.reeds);
    expect(reeds).toHaveLength(8);
    expect(reeds.every((r) => r.depth > CINING_WATER_LAYERS.decor)).toBe(true);
    const before = kois.map((k) => [k.x, k.y, (k as unknown as { rotation?: number }).rotation, (k as unknown as { frame?: number }).frame]);
    for (let i = 0; i < 12; i += 1) garden.update(120);
    expect(kois.map((k) => [k.x, k.y, (k as unknown as { rotation?: number }).rotation, (k as unknown as { frame?: number }).frame])).toEqual(before);
    expect(kois.every((k) => (k as unknown as { frame?: number }).frame === 0)).toBe(true);
    const dbg = garden.debug() as Record<string, number>;
    expect(dbg.koi).toBe(8);
    expect(dbg.waterSurfaceRects).toBe(3);
    expect(dbg.waterDecorBlocks).toBe(4);
  });
});
