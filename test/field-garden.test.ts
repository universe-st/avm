import { describe, expect, it, vi } from 'vitest';

/**
 * 通用宫苑表现 `FieldGarden` 的护栏（不依赖慈宁/坤宁地图数据）：
 * 用一份合成的 `FieldGardenDef` 驱动唯一实现，锁住配置化能力：
 * - terrain 同时支持 col/row/cols/rows 与 x/y/w/h 两种写法 + 显式 frame；
 * - overhead entries 按 cells 三态收敛、depth 由配置函数算；
 * - water 的 ripples/surface/decor 全部取配置值；
 * - koi（offset 首帧 + 逐鱼雾态 + reduced 停帧）、lotus 雾态；
 * - 立物与树冠遮挡（配置 tileSize/mapHeight、reduced 立即落位开关）；
 * - 无 silhouettes 配置时不创建剪影 Graphics、debug 不含 silhouette 字段；
 * - 只读 explored/visible、暂停不推进、destroy 幂等且 update 不再动。
 */

vi.mock('../src/ui/pixel', () => ({ setPixelTextures: vi.fn() }));
vi.mock('phaser', () => ({ default: {} }));

import { FieldGarden, type FieldGardenContext, type FieldGardenDef } from '../src/explore/features/garden';
import { ciningRevealFromState } from '../src/world/cining-garden-reveal';
import { ciningFogAlpha } from '../src/world/cining-fog';
import { CINING_KOI_PLAN } from '../src/world/cining-koi';
import { CINING_GARDEN_DEF } from '../src/world/cining-garden';
import { CINING_ASSET_KEYS } from '../src/assets/keys';
import { LAYERS } from '../src/render/layers';

interface FakeImage {
  x: number;
  y: number;
  key: string;
  frame: unknown;
  alpha: number;
  visible: boolean;
  depth: number;
  scale: number;
  originX: number;
  originY: number;
  displayW: number;
  displayH: number;
  rotation: number;
  flipped: boolean;
  destroyed: boolean;
  setOrigin(x: number, y: number): FakeImage;
  setDisplaySize(w: number, h: number): FakeImage;
  setDepth(d: number): FakeImage;
  setAlpha(a: number): FakeImage;
  setVisible(v: boolean): FakeImage;
  setScale(s: number): FakeImage;
  setTexture(k: string): FakeImage;
  setPosition(x: number, y: number): FakeImage;
  setRotation(r: number): FakeImage;
  setFrame(f: number): FakeImage;
  setFlipX(v: boolean): FakeImage;
  setBlendMode(m: number): FakeImage;
  destroy(): void;
  /** 可选：Phaser 显示列表成员语义（仅 displayListApi 夹具启用）。 */
  inDisplayList?: boolean;
  addToDisplayList?(): FakeImage;
  removeFromDisplayList?(): FakeImage;
}

interface FakeGraphics {
  depth: number;
  destroyed: boolean;
  fills: Array<{ color: number; alpha: number }>;
  rects: Array<{ x: number; y: number; w: number; h: number }>;
  setDepth(d: number): FakeGraphics;
  clear(): void;
  lineStyle(...args: unknown[]): void;
  fillStyle(color: number, alpha: number): void;
  beginPath(): void;
  moveTo(...args: unknown[]): void;
  lineTo(...args: unknown[]): void;
  strokePath(): void;
  strokeRect(...args: unknown[]): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeEllipse(...args: unknown[]): void;
  fillEllipse(...args: unknown[]): void;
  save(): void;
  restore(): void;
  translateCanvas(...args: unknown[]): void;
  rotateCanvas(...args: unknown[]): void;
  destroy(): void;
}

function makeImage(key: string, x: number, y: number, frame?: unknown): FakeImage {
  const img: FakeImage = {
    x,
    y,
    key,
    frame,
    alpha: 1,
    visible: true,
    depth: 0,
    scale: 1,
    originX: 0.5,
    originY: 0.5,
    displayW: 0,
    displayH: 0,
    rotation: 0,
    flipped: false,
    destroyed: false,
    setOrigin(ox, oy) { img.originX = ox; img.originY = oy; return img; },
    setDisplaySize(w, h) { img.displayW = w; img.displayH = h; return img; },
    setDepth(d) { img.depth = d; return img; },
    setAlpha(a) { img.alpha = a; return img; },
    setVisible(v) { img.visible = v; return img; },
    setScale(s) { img.scale = s; return img; },
    setTexture(k) { img.key = k; return img; },
    setPosition(xx, yy) { img.x = xx; img.y = yy; return img; },
    setRotation(r) { img.rotation = r; return img; },
    setFrame(f) { (img as { frame: unknown }).frame = f; return img; },
    setFlipX(v) { img.flipped = v; return img; },
    setBlendMode() { return img; },
    destroy() { img.destroyed = true; },
  };
  return img;
}

function makeGraphics(): FakeGraphics {
  const g: FakeGraphics = {
    depth: 0,
    destroyed: false,
    fills: [],
    rects: [],
    setDepth(d) { g.depth = d; return g; },
    clear() { g.fills.length = 0; g.rects.length = 0; },
    lineStyle() {},
    fillStyle(color, alpha) { g.fills.push({ color, alpha }); },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    strokePath() {},
    strokeRect() {},
    fillRect(x, y, w, h) { g.rects.push({ x, y, w, h }); },
    strokeEllipse() {},
    fillEllipse() {},
    save() {},
    restore() {},
    translateCanvas() {},
    rotateCanvas() {},
    destroy() { g.destroyed = true; },
  };
  return g;
}

function makeWorld(options: {
  reduced?: boolean;
  visible?: string[];
  explored?: string[];
  feet?: { x: number; y: number };
  displayListApi?: boolean;
} = {}) {
  const images: FakeImage[] = [];
  const graphics: FakeGraphics[] = [];
  const frames: Array<{ key: string; name: string; x: number; y: number; w: number; h: number }> = [];
  const textures = {
    exists: () => true,
    get: (key: string) => ({
      setFilter() {},
      has: (name: string) => frames.some((f) => f.key === key && f.name === name),
      add: (name: string, _source: number, x: number, y: number, w: number, h: number) => {
        frames.push({ key, name, x, y, w, h });
      },
    }),
  };
  const scene = {
    textures,
    add: {
      image: (x: number, y: number, key: string, frame?: unknown) => {
        const i = makeImage(key, x, y, frame);
        if (options.displayListApi) i.inDisplayList = true;
        images.push(i);
        return i;
      },
      graphics: () => {
        const g = makeGraphics();
        graphics.push(g);
        return g;
      },
    },
    ...(options.displayListApi
      ? {
          make: {
            image: (config: Record<string, unknown>) => {
              const i = makeImage(
                String(config.key),
                Number(config.x ?? 0),
                Number(config.y ?? 0),
                config.frame,
              );
              const added = config.add !== false;
              i.inDisplayList = added;
              i.addToDisplayList = () => {
                i.inDisplayList = true;
                return i;
              };
              i.removeFromDisplayList = () => {
                i.inDisplayList = false;
                return i;
              };
              images.push(i);
              return i;
            },
          },
        }
      : {}),
  };
  const ctx: FieldGardenContext & {
    visible: Set<string>;
    explored: Set<string>;
    visionRevision: number;
    player: { position: { x: number; y: number }; display: { displayWidth: number; displayHeight: number; originY: number } };
    isWorldPaused: () => boolean;
  } = {
    scene: scene as unknown as FieldGardenContext['scene'],
    visible: new Set(options.visible ?? []),
    explored: new Set(options.explored ?? []),
    visionRevision: 0,
    reduced: options.reduced === true,
    player: {
      position: options.feet ?? { x: 5, y: 15 },
      display: { displayWidth: 10, displayHeight: 20, originY: 0.985 },
    },
    isWorldPaused: () => false,
  };
  return { ctx, images, graphics, frames };
}

function makeDef(overrides: { reducedImmediate?: boolean; driftingPetals?: boolean } = {}): FieldGardenDef {
  const revealTile = (visible: ReadonlySet<string>, explored: ReadonlySet<string>) =>
    ciningRevealFromState(visible.has('0,0') ? 'visible' : explored.has('0,0') ? 'explored' : 'unknown');
  return {
    runtime: {
      tileSize: 10,
      cols: 4,
      rows: 4,
      mapHeight: 40,
      dt: { fallbackMs: 0, maxMs: 120 },
      prePauseSync: ['standees', 'overhead', 'tree-occlusion', 'koi', 'lotus'],
      onBuild: {
        syncStandees: true,
        syncOverhead: true,
        syncTreeOcclusion: true,
        syncKoi: true,
        syncLotus: true,
        drawWater: true,
        drawPetals: true,
      },
      animateFx: true,
      fxIntervalMs: 1000 / 30,
      fxAccumulate: 'remainder',
    },
    terrain: {
      blocks: [
        { key: 'block-cols', col: 0, row: 0, cols: 2, rows: 2 },
        { key: 'block-xywh', x: 20, y: 0, w: 20, h: 20 },
      ],
      frame: '__BASE__',
    },
    overhead: {
      entries: [{
        key: 'block-cols',
        frame: 'oh-0-0',
        sx: 0,
        sy: 0,
        sw: 48,
        sh: 48,
        x: 0,
        y: 0,
        w: 20,
        h: 20,
        bottomY: 20,
        cells: ['0,1'],
      }],
      runCount: 3,
      depth: (bottomY) => 1000 + bottomY,
      initialAlpha: 0,
    },
    water: {
      rects: [[0, 0, 2, 2]],
      ripples: { style: 'streak', depth: 101, seed: 9 },
      surface: { color: 0x123456, alpha: 0.25, depth: 102 },
      decor: { blocks: [{ key: 'deco', col: 0, row: 0, cols: 2, rows: 2 }], depth: 104 },
    },
    koi: {
      specs: [CINING_KOI_PLAN[0]!, CINING_KOI_PLAN[1]!],
      textures: ['koi0', 'koi1', 'koi2', 'koi3'],
      aspects: [1, 1, 1, 1],
      anim: { frameW: 8, frameH: 8, frames: 4, frameMs: 90 },
      depth: 103,
      pose: () => ({ x: 15, y: 15, rotation: 0.5 }),
      frameOffsetStep: 7,
      initialFrame: 'offset',
      fogReveal: true,
      timeMode: 'own',
      animateWithGardenTime: false,
    },
    lotus: {
      texture: 'lotus',
      items: [{ x: 5, y: 5, size: 8, flip: true, col: 0, row: 0 }],
      depth: 105,
    },
    petals: overrides.driftingPetals
      ? {
          style: 'drifting',
          depth: 106,
          sources: [{ x: 10, y: 10, rx: 5, ry: 5, kind: 'bloom' }],
          skipWhenReduced: true,
        }
      : {
          style: 'ambient',
          depth: 106,
          items: [{ x: 5, y: 5, driftX: 1, span: 10, phase: 0, speed: 1, color: 0xffffff, size: 2 }],
          skipWhenReduced: false,
        },
    standees: {
      items: [{
        name: 'tree-custom',
        key: 'tree',
        x: 5,
        y: 20,
        w: 10,
        h: 12,
        col: 0,
        row: 1,
        flip: true,
        probes: [{ col: 0, row: 0, weight: 1 }],
      }],
      frame: '__BASE__',
      depth: (baseY) => 1000 + baseY,
      reveal: (_prepared, _probes, visible, explored) => revealTile(visible, explored),
    },
    canopyNames: ['tree-custom'],
    treeOcclusionImmediateInReduced: overrides.reducedImmediate === true,
  };
}

const imageOf = (images: FakeImage[], key: string): FakeImage | undefined => images.find((i) => i.key === key);

interface FrameRecord {
  key: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 模拟 Phaser 4.2.1 TextureManager 的 `firstFrame` 语义：
 * `Texture.add()` 会把首个非 `__BASE` 帧设成默认帧，之后省略 frame 的 Image 会解析到它。
 */
function makePhaserLikeTextures(baseSizes: Record<string, { w: number; h: number }>) {
  const records = new Map<string, FrameRecord[]>();
  const firstFrames = new Map<string, string>();
  for (const [key, size] of Object.entries(baseSizes)) {
    records.set(key, [{ key, name: '__BASE', x: 0, y: 0, w: size.w, h: size.h }]);
    firstFrames.set(key, '__BASE');
  }
  return {
    firstFrames,
    exists: (key: string): boolean => records.has(key),
    get: (key: string) => ({
      setFilter() {},
      has: (name: string): boolean => (records.get(key) ?? []).some((f) => f.name === name),
      add: (name: string, _source: number, x: number, y: number, w: number, h: number): void => {
        const frames = records.get(key);
        if (!frames || frames.some((f) => f.name === name)) return;
        frames.push({ key, name, x, y, w, h });
        if (firstFrames.get(key) === '__BASE') firstFrames.set(key, name);
      },
      getSourceImage: () => null,
    }),
    /** 与 Phaser 一致：省略 frame 时取 Texture.firstFrame；返回命中的帧名与源尺寸。 */
    resolve: (key: string, frame?: string | number): { name: string; w: number; h: number } => {
      const name = frame === undefined ? firstFrames.get(key) ?? '__BASE' : String(frame);
      const found = (records.get(key) ?? []).find((f) => f.name === name);
      return { name, w: found?.w ?? 0, h: found?.h ?? 0 };
    },
  };
}

type ResolvedFakeImage = FakeImage & { frameW: number; frameH: number };

/** `scene.add.image` 按 Phaser firstFrame 规则解析帧并记录尺寸的假场景。 */
function makeFirstFrameWorld(baseSizes: Record<string, { w: number; h: number }>) {
  const textures = makePhaserLikeTextures(baseSizes);
  const images: ResolvedFakeImage[] = [];
  const graphics: FakeGraphics[] = [];
  const scene = {
    textures,
    add: {
      image: (x: number, y: number, key: string, frame?: string | number) => {
        const resolved = textures.resolve(key, frame);
        const image = makeImage(key, x, y, resolved.name) as ResolvedFakeImage;
        image.frameW = resolved.w;
        image.frameH = resolved.h;
        images.push(image);
        return image;
      },
      graphics: () => {
        const g = makeGraphics();
        graphics.push(g);
        return g;
      },
    },
  };
  const ctx: FieldGardenContext = {
    scene: scene as unknown as FieldGardenContext['scene'],
    visible: new Set<string>(),
    explored: new Set<string>(),
    visionRevision: 0,
    reduced: false,
    player: {
      position: { x: 5, y: 15 },
      display: { displayWidth: 10, displayHeight: 20, originY: 0.985 },
    },
    isWorldPaused: () => false,
  };
  return { ctx, images, graphics, textures };
}

describe('FieldGarden · 配置驱动的通用能力', () => {
  it('terrain 兼容 col/row/cols/rows 与 x/y/w/h，显式 frame 透传，overhead/water/koi/lotus/decor 深度全部取配置', () => {
    const { ctx, images, graphics, frames } = makeWorld();
    const garden = new FieldGarden(ctx, makeDef());

    const colsBlock = imageOf(images, 'block-cols')!;
    const xyBlock = imageOf(images, 'block-xywh')!;
    expect(colsBlock).toMatchObject({ x: 0, y: 0, displayW: 20, displayH: 20, depth: LAYERS.background, frame: '__BASE__' });
    expect(xyBlock).toMatchObject({ x: 20, y: 0, displayW: 20, displayH: 20, depth: LAYERS.background, frame: '__BASE__' });
    // overhead：裁帧登记从 entry 的 sx/sy/sw/sh 来、深度走 depth(bottomY)
    const overhead = imageOf(images, 'block-cols') && images.filter((i) => i.key === 'block-cols' && i.frame === 'oh-0-0')[0]!;
    expect(overhead).toMatchObject({ x: 0, y: 0, displayW: 20, displayH: 20, depth: 1020, alpha: 0, visible: false });
    expect(frames.find((f) => f.key === 'block-cols' && f.name === 'oh-0-0')).toMatchObject({ x: 0, y: 0, w: 48, h: 48 });
    // 水面罩层：颜色/alpha/深度来自配置
    const surface = graphics.find((g) => g.depth === 102)!;
    expect(surface.fills).toEqual([{ color: 0x123456, alpha: 0.25 }]);
    expect(surface.rects).toEqual([{ x: 0, y: 0, w: 20, h: 20 }]);
    // 装饰层按 cols/rows*tileSize 铺
    expect(imageOf(images, 'deco')).toMatchObject({ x: 0, y: 0, displayW: 20, displayH: 20, depth: 104 });
    // 锦鲤：显式 frameOffset 首帧、深度/姿态来自配置
    const koi = imageOf(images, 'koi0')!;
    expect(koi).toMatchObject({ x: 15, y: 15, depth: 103, rotation: 0.5, frame: 0, displayW: 90, displayH: 90 });
    expect(imageOf(images, 'koi1')).toMatchObject({ frame: 3, displayW: 76, displayH: 76 });
    // 莲簇 depth 来自配置、flipX 来自数据
    expect(imageOf(images, 'lotus')).toMatchObject({ x: 5, y: 5, displayW: 8, displayH: 8, depth: 105, flipped: true });
    // 立物 frame '__BASE__'、深度由配置函数算
    expect(imageOf(images, 'tree')).toMatchObject({ frame: '__BASE__', depth: 1020, flipped: true, originX: 0.5, originY: 1 });
    // 无 silhouettes 配置：不创建剪影 Graphics，debug 也没有 silhouette 字段
    expect(graphics.some((g) => g.depth === LAYERS.fog + 1)).toBe(false);
    const dbg = garden.debug();
    expect(Object.keys(dbg).some((k) => k.toLowerCase().includes('silhouette'))).toBe(false);
    expect(dbg.overheadRuns).toBe(3);
    expect(dbg.overheadCells).toBe(1);
    garden.destroy();
  });

  it('overhead 三态按 cells 聚合：unknown 隐藏、explored 按 1−fogAlpha、visible 全亮；静止不重复收敛', () => {
    const { ctx, images } = makeWorld();
    const garden = new FieldGarden(ctx, makeDef());
    const overhead = images.find((i) => i.frame === 'oh-0-0')!;
    expect(overhead.visible).toBe(false);
    expect(overhead.alpha).toBe(0);

    ctx.explored.add('0,1');
    ctx.visionRevision = 1;
    garden.update(16);
    expect(overhead.visible).toBe(true);
    expect(overhead.alpha).toBeCloseTo(1 - ciningFogAlpha('explored'), 6);

    ctx.visible.add('0,1');
    ctx.visionRevision = 2;
    garden.update(16);
    expect(overhead.visible).toBe(true);
    expect(overhead.alpha).toBe(1);

    const passes = garden.debug().overheadPasses;
    for (let i = 0; i < 5; i += 1) garden.update(16);
    expect(garden.debug().overheadPasses).toBe(passes);
    garden.destroy();
  });

  it('overhead 隐藏裁块不挂显示列表：创建即不入列、揭示时才挂回；无 make API 的假场景退回旧行为', () => {
    // 有 Phaser make/显示列表 API：初始 unknown 不入列，explored/visible 才 addToDisplayList。
    const { ctx, images } = makeWorld({ displayListApi: true });
    const garden = new FieldGarden(ctx, makeDef());
    const overhead = images.find((i) => i.frame === 'oh-0-0')!;
    expect(overhead.inDisplayList).toBe(false);
    expect(overhead.visible).toBe(false);
    expect(garden.debug().overheadInDisplayList).toBe(0);

    ctx.explored.add('0,1');
    ctx.visionRevision = 1;
    garden.update(16);
    expect(overhead.inDisplayList).toBe(true);
    expect(overhead.visible).toBe(true);
    expect(overhead.alpha).toBeCloseTo(1 - ciningFogAlpha('explored'), 6);
    expect(garden.debug().overheadInDisplayList).toBe(1);

    // 静止帧不重复 add（闸门未变）
    const passes = garden.debug().overheadPasses;
    for (let i = 0; i < 5; i += 1) garden.update(16);
    expect(garden.debug().overheadPasses).toBe(passes);
    expect(garden.debug().overheadInDisplayList).toBe(1);
    garden.destroy();

    // 无 make API 的旧假场景（既有护栏夹具）：保持 visible=false、仍留在列表里仅靠 visible 控制。
    const legacy = makeWorld();
    const legacyGarden = new FieldGarden(legacy.ctx, makeDef());
    const legacyOverhead = legacy.images.find((i) => i.frame === 'oh-0-0')!;
    expect(legacyOverhead.inDisplayList).toBeUndefined();
    expect(legacyOverhead.visible).toBe(false);
    expect(legacyGarden.debug().overheadInDisplayList).toBe(1);
    legacyGarden.destroy();
  });

  it('koi/莲簇/立物按所在格雾态收敛；树冠遮挡走配置 tileSize/mapHeight 且 reduced 立即落位', () => {
    const { ctx, images } = makeWorld({ visible: ['0,0', '1,1'], explored: ['0,0', '1,1'], feet: { x: 5, y: 15 } });
    const garden = new FieldGarden(ctx, makeDef());
    // 立物可见（自定义 reveal 函数生效）→ alpha 1
    const tree = imageOf(images, 'tree')!;
    expect(tree.visible).toBe(true);
    expect(tree.alpha).toBe(1);
    // 构造期 syncTreeOcclusion(0)：dt=0 不推进遮挡系数
    expect(garden.debug().treeOccludedNow).toBe(1);
    expect(garden.debug().treeOcclusionK).toEqual([0]);

    // 树在角色前面（baseY 20 > feet 15）且探针覆盖身体 → 80ms 淡入到 0.5 → alpha 0.7
    garden.update(80);
    expect((garden.debug().trees as Array<{ occluded: boolean; occlusion: number; alpha: number }>)[0]).toMatchObject({ occluded: true, occlusion: 0.5, alpha: 0.7 });
    expect(tree.alpha).toBeCloseTo(0.7, 6);
    garden.update(80);
    expect(tree.alpha).toBeCloseTo(0.4, 6);

    // 莲簇/鱼按所在格（0,0 / 1,1）雾态：visible 时 alpha 1
    expect(imageOf(images, 'lotus')!.alpha).toBe(1);
    expect(imageOf(images, 'koi0')!.alpha).toBe(1);
    // 把鱼所在格 [1,1] 与莲簇格移出视野/探索 → 隐藏
    ctx.visible.clear();
    ctx.explored.clear();
    garden.update(16);
    expect(imageOf(images, 'koi0')!.visible).toBe(false);
    expect(imageOf(images, 'koi0')!.alpha).toBe(0);
    expect(imageOf(images, 'lotus')!.visible).toBe(false);
    expect(imageOf(images, 'lotus')!.alpha).toBe(0);
    garden.destroy();

    // reduced + 配置立即落位：构造期直接 k=1 → alpha 0.4
    const red = makeWorld({ reduced: true, visible: ['0,0'], explored: ['0,0'], feet: { x: 5, y: 15 } });
    const reducedGarden = new FieldGarden(red.ctx, makeDef({ reducedImmediate: true }));
    const reducedTree = imageOf(red.images, 'tree')!;
    expect(reducedTree.alpha).toBeCloseTo(0.4, 6);
    expect(reducedGarden.debug().treeOccludedNow).toBe(1);
    reducedGarden.destroy();
  });

  it('koi 己方时间推进/帧切；reduced 停帧停位；暂停不推进时间；drift 落瓣 reduced 不建', () => {
    const { ctx, images } = makeWorld({ visible: ['1,1'], explored: ['1,1'] });
    ctx.isWorldPaused = () => false;
    const garden = new FieldGarden(ctx, makeDef());
    const koi = imageOf(images, 'koi1')!;
    expect(Number(koi.frame)).toBe(3);
    // 推进 90ms（frameMs=90）→ 帧号 +1（3 → 0，4 帧循环）
    for (let i = 0; i < 9; i += 1) garden.update(10);
    expect(Number(koi.frame)).toBe(0);
    const t1 = garden.debug().time;
    ctx.isWorldPaused = () => true;
    garden.update(16);
    expect(garden.debug().time).toBe(t1);
    garden.destroy();

    const reduced = makeWorld({ reduced: true, visible: ['1,1'], explored: ['1,1'] });
    const rg = new FieldGarden(reduced.ctx, makeDef({ driftingPetals: true }));
    // 己方时间 reduced 时停在 t=0、帧停在 frameOffset
    const rKoi = imageOf(reduced.images, 'koi1')!;
    const snap = { x: rKoi.x, y: rKoi.y, frame: rKoi.frame };
    expect(Number(rKoi.frame)).toBe(3);
    for (let i = 0; i < 5; i += 1) rg.update(100);
    expect({ x: rKoi.x, y: rKoi.y, frame: rKoi.frame }).toEqual(snap);
    // drifting 落瓣 skipWhenReduced：不创建落瓣 Graphics（depth 106 不存在）
    expect(reduced.graphics.some((g) => g.depth === 106)).toBe(false);
    expect(rg.debug().petals).toBe(0);
    rg.destroy();
  });

  it('只读 explored/visible；destroy 销毁全部对象、清空队列且幂等，destroy 后 update 不再动', () => {
    const { ctx, images, graphics } = makeWorld();
    const explored = ctx.explored;
    const visible = ctx.visible;
    const garden = new FieldGarden(ctx, makeDef());
    explored.add('0,0');
    visible.add('0,0');
    garden.update(16);
    expect(ctx.explored).toBe(explored);
    expect(ctx.visible).toBe(visible);
    // 只增集合：FieldGarden 不调用 add/delete/clear（由调用方维护）；这里只断言集合内容未被改写。
    expect([...explored]).toEqual(['0,0']);
    expect([...visible]).toEqual(['0,0']);

    garden.destroy();
    expect(images.every((i) => i.destroyed)).toBe(true);
    expect(graphics.every((g) => g.destroyed)).toBe(true);
    expect(() => garden.destroy()).not.toThrow();
    const timeBefore = garden.debug().time;
    const imagesBefore = images.length;
    garden.update(100);
    expect(garden.debug().time).toBe(timeBefore);
    expect(images.length).toBe(imagesBefore);
    expect(garden.debug().overheadCells).toBe(0);
    expect(garden.debug().standees).toBe(0);
  });
});

describe('FieldGarden · 地形默认显式 __BASE 帧（P1-5）', () => {
  it('省略 frame 时默认传 __BASE；地图级 frame 与块级 frame 覆盖仍生效', () => {
    const base = makeDef();
    const { frame: _mapFrame, ...terrainWithoutFrame } = base.terrain;

    // 默认：块/地图都未配 frame → 显式 '__BASE'
    const defaultWorld = makeWorld();
    const defaultGarden = new FieldGarden(defaultWorld.ctx, { ...base, terrain: terrainWithoutFrame });
    expect(imageOf(defaultWorld.images, 'block-cols')).toMatchObject({ frame: '__BASE' });
    expect(imageOf(defaultWorld.images, 'block-xywh')).toMatchObject({ frame: '__BASE' });
    defaultGarden.destroy();

    // 地图级覆盖：所有块都用地图 frame
    const mapWorld = makeWorld();
    const mapGarden = new FieldGarden(mapWorld.ctx, {
      ...base,
      terrain: { ...terrainWithoutFrame, frame: 'atlas-map' },
    });
    expect(imageOf(mapWorld.images, 'block-cols')).toMatchObject({ frame: 'atlas-map' });
    expect(imageOf(mapWorld.images, 'block-xywh')).toMatchObject({ frame: 'atlas-map' });
    mapGarden.destroy();

    // 块级覆盖优先于地图级
    const blockWorld = makeWorld();
    const blockGarden = new FieldGarden(blockWorld.ctx, {
      ...base,
      terrain: {
        ...terrainWithoutFrame,
        frame: 'atlas-map',
        blocks: [
          { ...terrainWithoutFrame.blocks[0]!, frame: 'atlas-block' },
          terrainWithoutFrame.blocks[1]!,
        ],
      },
    });
    expect(imageOf(blockWorld.images, 'block-cols')).toMatchObject({ frame: 'atlas-block' });
    expect(imageOf(blockWorld.images, 'block-xywh')).toMatchObject({ frame: 'atlas-map' });
    blockGarden.destroy();
  });

  it('同一 TextureManager 连续 build→destroy→build：慈宁宫 8 块地形均用 __BASE 且帧尺寸完整', () => {
    const terrainKeys: readonly string[] = CINING_ASSET_KEYS.map.terrain;
    expect(terrainKeys).toHaveLength(8);
    const baseSizes = Object.fromEntries(terrainKeys.map((key) => [key, { w: 1152, h: 864 }]));
    const { ctx, images, textures } = makeFirstFrameWorld(baseSizes);
    const terrainImages = (): ResolvedFakeImage[] =>
      images.filter((image) => terrainKeys.includes(image.key) && image.depth === LAYERS.background);
    const expectFullBaseFrame = (list: ResolvedFakeImage[]): void => {
      expect(list).toHaveLength(8);
      expect(list.map((image) => image.key).sort()).toEqual([...terrainKeys].sort());
      for (const image of list) {
        expect(image.frame, image.key).toBe('__BASE');
        expect({ w: image.frameW, h: image.frameH }, image.key).toEqual({ w: 1152, h: 864 });
        expect({ w: image.displayW, h: image.displayH }, image.key).toEqual({ w: 2304, h: 1728 });
      }
    };

    // 第一次 build：地形先建，随后 buildOverhead 往同一批底图纹理里 add 裁帧。
    const first = new FieldGarden(ctx, CINING_GARDEN_DEF);
    expectFullBaseFrame(terrainImages());
    // buildOverhead 之后 firstFrame 已从 __BASE 变成首个 overhead 裁帧（复现 P1-5 的前提）。
    for (const key of terrainKeys) expect(textures.firstFrames.get(key), key).not.toBe('__BASE');
    first.destroy();
    expect(images.every((image) => image.destroyed)).toBe(true);

    // 第二次 build 复用同一 TextureManager：若省略 frame，Phaser 会解析到 overhead 小裁帧。
    images.length = 0;
    const omitted = textures.resolve(terrainKeys[0]!, undefined);
    expect(omitted.name).not.toBe('__BASE');
    expect(omitted.w * omitted.h).toBeLessThan(1152 * 864);

    const second = new FieldGarden(ctx, CINING_GARDEN_DEF);
    expectFullBaseFrame(terrainImages());
    second.destroy();
  });
});
