import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * C6 `CiningGarden` 行为单测：用最小假场景对象驱动真实类代码。
 * 重点验证：
 *  1) 北池已无树倒影（2026-12-20 邮件 260 第 2 条）——无论四狮是否全对，都只建 8 底图 + 南池倒影 + 2 处红绸 + 立物；
 *  2) `reduced` 下南池倒影不摆、红绸停第 0 帧；常态轻摆/红绸 4 帧循环只改 texture；
 *  3) 狮谜解开的反馈仍由公共机关逻辑承担（通知 lionsSolved / 音效 / 开北拱门），不依赖被删掉的倒影。
 */

vi.mock('../src/ui/pixel', () => ({ setPixelTextures: vi.fn() }));
vi.mock('../src/audio/cining-sound', () => ({
  ciningSfx: {
    startAmbience: vi.fn(() => true),
    setAmbienceLevel: vi.fn(),
    stopAmbience: vi.fn(),
  },
}));
vi.mock('phaser', () => ({ default: {} }));

import { CINING_GARDEN_FX_INTERVAL_MS, CiningGarden } from '../src/world/cining-garden';
import { ciningSfx } from '../src/audio/cining-sound';
import { CINING_MAP_OVERHEAD, CINING_MAP_SILK, CINING_MAP_SILK_ANCHORS, CINING_MAP_STANDEES, CINING_MAP_WATER_DECORS, CINING_MAP_ZONES } from '../src/world/cining-map.gen';
import { CINING_ASSET_KEYS } from '../src/assets/keys';
import { rotateCiningLion } from '../src/map/core/cining-puzzle';
import { CINING_KOI_BANDS } from '../src/world/cining-koi';
import { CINING_WATER_LAYERS } from '../src/world/cining-water';
import { ciningOverheadCells } from '../src/world/cining-overhead';

const ROOT = process.cwd();
const GARDEN_SRC = readFileSync(join(ROOT, 'src/world/cining-garden.ts'), 'utf8');
const GARDEN_CODE = GARDEN_SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const PUZZLES_SRC = readFileSync(join(ROOT, 'src/world/cining-puzzles.ts'), 'utf8');

beforeEach(() => {
  vi.clearAllMocks();
});

interface FakeImage {
  x: number;
  y: number;
  key: string;
  alpha: number;
  visible: boolean;
  depth: number;
  scale: number;
  originX: number;
  originY: number;
  displayW: number;
  displayH: number;
  rotation: number;
  frame: number;
  destroyed: boolean;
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
  destroy(): void;
}
interface FakeGraphics {
  depth: number;
  destroyed: boolean;
  setDepth(d: number): FakeGraphics;
  clear(): void;
  lineStyle(...args: unknown[]): void;
  fillStyle(...args: unknown[]): void;
  beginPath(): void;
  moveTo(...args: unknown[]): void;
  lineTo(...args: unknown[]): void;
  strokePath(): void;
  fillRect(...args: unknown[]): void;
  strokeRect(...args: unknown[]): void;
  save(): void;
  restore(): void;
  translateCanvas(...args: unknown[]): void;
  rotateCanvas(...args: unknown[]): void;
  fillEllipse(...args: unknown[]): void;
  destroy(): void;
}

function makeImage(key: string, x: number, y: number): FakeImage {
  const img: FakeImage = {
    x, y, key, alpha: 1, visible: true, depth: 0, scale: 1, originX: 0.5, originY: 0.5, displayW: 0, displayH: 0, rotation: 0, destroyed: false, frame: 0,
    setOrigin(ox: number, oy: number) { img.originX = ox; img.originY = oy; return img; },
    setDisplaySize(w: number, h: number) { img.displayW = w; img.displayH = h; return img; },
    setDepth(d: number) { img.depth = d; return img; },
    setAlpha(a: number) { img.alpha = a; return img; },
    setVisible(v: boolean) { img.visible = v; return img; },
    setScale(s: number) { img.scale = s; return img; },
    setTexture(k: string) { img.key = k; return img; },
    setY(yy: number) { img.y = yy; return img; },
    setPosition(xx: number, yy: number) { img.x = xx; img.y = yy; return img; },
    setRotation(r: number) { img.rotation = r; return img; },
    setFrame(f: number) { (img as unknown as { frame: number }).frame = f; return img; },
    destroy() { img.destroyed = true; },
  };
  return img;
}
function makeGraphics(): FakeGraphics {
  const g: FakeGraphics = {
    depth: 0, destroyed: false,
    setDepth(d: number) { g.depth = d; return g; },
    clear() {}, lineStyle() {}, fillStyle() {}, beginPath() {}, moveTo() {}, lineTo() {}, strokePath() {}, fillRect() {}, strokeRect() {}, save() {}, restore() {}, translateCanvas() {}, rotateCanvas() {}, fillEllipse() {},
    destroy() { g.destroyed = true; },
  };
  return g;
}

function makeWorld(lions: number[], reduced = false) {
  const images: FakeImage[] = [];
  const graphics: FakeGraphics[] = [];
  const scene = {
    textures: { exists: () => true, get: () => ({ setFilter() {} }) },
    add: {
      image: (x: number, y: number, key: string) => { const i = makeImage(key, x, y); images.push(i); return i; },
      graphics: () => { const g = makeGraphics(); graphics.push(g); return g; },
    },
  };
  const ctx = {
    scene,
    state: { lions: [...lions], westDoor: false, eastDoor: false, westBridge: false, eastBridge: false, northOpen: false, completed: false, hasKey: false, cleared: [], keyDrop: null, explored: [] },
    explored: new Set<string>(),
    visible: new Set<string>(),
    reduced,
    preview: true,
    isWorldPaused: () => false,
    notify() {},
    changed() {},
  };
  return { ctx, images, graphics };
}

const byKey = (images: FakeImage[], key: string) => images.find((i) => i.key === key);

describe('CiningGarden 运行时行为（假场景，北池无树倒影）', () => {
  it('构造：8 底图 / 8 锦鲤 / 2 处红绸 / 立物，无任何树倒影贴片，也不启动环境床', () => {
    const { ctx, images } = makeWorld([0, 0, 0, 0]);
    const garden = new CiningGarden(ctx as never);
    // 8 底图 + 屋檐/墙体 overhead 逐墙格图（邮件 uid=277 第 5 条，55 段元数据展开成墙格裁帧，不新增资源）
    // + 8 锦鲤 + 2 处实体树红绸（西花树 / 东枯枝）+ 独立立物 + 4 块拆出的荷叶水面装饰层；南池 reflection.webp 已于 2026-12-20 删除。
    expect(CINING_MAP_SILK_ANCHORS).toHaveLength(2);
    expect(CINING_MAP_OVERHEAD.length).toBeGreaterThan(0);
    const overheadCells = ciningOverheadCells(CINING_MAP_OVERHEAD).length;
    expect(overheadCells).toBe(1652);
    // + 每座石灯的呼吸光晕（复用坤宁宫同款径向渐变贴图，不新增资源 key）。
    const lanternHalos = CINING_MAP_STANDEES.filter((s) => s.name === 'lantern').length;
    expect(images.length).toBe(8 + overheadCells + 8 + CINING_MAP_SILK_ANCHORS.length + CINING_MAP_STANDEES.length + CINING_MAP_WATER_DECORS.length + lanternHalos);
    expect(images.some((i) => i.key.includes('reflection'))).toBe(false);
    // 锦鲤：8 条都来自锦鲤贴图 key、覆盖 4 种花色、深度 CINING_WATER_LAYERS.koi（水纹之上、半透明水面/荷叶/桥面/白雾/角色之下）。
    const koiKeys = CINING_ASSET_KEYS.map.koi as readonly string[];
    const kois = images.filter((i) => koiKeys.includes(i.key));
    expect(kois.length).toBe(8);
    expect(new Set(kois.map((k) => k.key))).toEqual(new Set([...koiKeys]));
    expect(kois.every((k) => k.depth === CINING_WATER_LAYERS.koi)).toBe(true);
    // 红绸只剩两处实体树，挂第 0 帧、整数 2×。
    const silks = images.filter((i) => CINING_MAP_SILK.keys.includes(i.key as never));
    expect(silks.length).toBe(2);
    expect(silks.every((s) => s.key === CINING_MAP_SILK.keys[0] && s.scale === 2)).toBe(true);
    // 调试快照不再声称存在北池两态。
    const debug = garden.debug() as Record<string, unknown>;
    expect(debug).not.toHaveProperty('northReflectionWhole');
    expect(debug).not.toHaveProperty('northReflectionBlend');
    expect(debug.koi).toBe(8);
    // 2026-12-20 邮件 uid=262：慈宁宫去掉「雾气噪声」（原风/树叶合成环境床），宫苑不再启动它。
    expect(ciningSfx.startAmbience).not.toHaveBeenCalled();
    expect(ciningSfx.setAmbienceLevel).not.toHaveBeenCalled();
    expect(ciningSfx.stopAmbience).not.toHaveBeenCalled();
  });

  it('四狮全对 / 读档已解也不会变出整树倒影：图像清单与未解时一致，锦鲤照常', () => {
    const unsolved = makeWorld([1, 2, 3, 1]);
    const solved = makeWorld([1, 2, 3, 0]);
    const g1 = new CiningGarden(unsolved.ctx as never);
    const g2 = new CiningGarden(solved.ctx as never);
    for (let i = 0; i < 8; i += 1) {
      g1.update(120);
      g2.update(120);
    }
    expect(solved.images.map((i) => i.key).sort()).toEqual(unsolved.images.map((i) => i.key).sort());
    expect(solved.images.filter((i) => i.key.includes('reflection')).length).toBe(0);
    expect(byKey(solved.images, CINING_ASSET_KEYS.map.koi[0])).toBeTruthy();
    expect(g2.debug()).not.toHaveProperty('northReflectionWhole');
    expect(g2.debug()).not.toHaveProperty('northReflectionBlend');
  });

  it('reduced：锦鲤停在 t=0 静态姿态、红绸停第 0 帧、不做粒子；不碰环境床', () => {
    const { ctx, images, graphics } = makeWorld([0, 0, 0, 0], true);
    const garden = new CiningGarden(ctx as never);
    // reduced 下不建落瓣 Graphics（少 1 个对象），仍保留水纹 Graphics 与剪影 Graphics。
    expect(graphics.length).toBeGreaterThanOrEqual(2);
    const koiKeys = CINING_ASSET_KEYS.map.koi as readonly string[];
    const kois = images.filter((i) => koiKeys.includes(i.key));
    const before = kois.map((k) => [k.x, k.y, k.rotation, (k as unknown as { frame: number }).frame]);
    for (let i = 0; i < 10; i += 1) garden.update(120);
    const silks = images.filter((i) => CINING_MAP_SILK.keys.includes(i.key as never));
    expect(silks.every((s) => s.key === CINING_MAP_SILK.keys[0])).toBe(true);
    expect(kois.map((k) => [k.x, k.y, k.rotation, (k as unknown as { frame: number }).frame])).toEqual(before);
    expect(kois.every((k) => (k as unknown as { frame: number }).frame === 0)).toBe(true);
    expect(ciningSfx.startAmbience).not.toHaveBeenCalled();
    expect(ciningSfx.stopAmbience).not.toHaveBeenCalled();
  });

  it('常态动效：红绸每 420ms 换一帧循环 4 帧；锦鲤游动（位置/朝向变化、不出水带）；世界暂停时不推进时间', () => {
    const { ctx, images } = makeWorld([0, 0, 0, 0]);
    let paused = false;
    ctx.isWorldPaused = () => paused;
    const garden = new CiningGarden(ctx as never);
    const koiKeys = CINING_ASSET_KEYS.map.koi as readonly string[];
    const kois = images.filter((i) => koiKeys.includes(i.key));
    const before = kois.map((k) => [k.x, k.y]);
    for (let i = 0; i < 4; i += 1) garden.update(120); // 480ms → 第 1 帧
    const silks = images.filter((i) => CINING_MAP_SILK.keys.includes(i.key as never));
    expect(silks.every((s) => s.key === CINING_MAP_SILK.keys[1])).toBe(true);
    for (let i = 0; i < 4; i += 1) garden.update(120);
    expect(silks.every((s) => s.key === CINING_MAP_SILK.keys[2])).toBe(true);
    for (let i = 0; i < 20; i += 1) garden.update(120);
    expect(silks.every((s) => CINING_MAP_SILK.keys.includes(s.key as never))).toBe(true);
    // 锦鲤真的游起来了：至少一条位移 > 1px，朝向各不相同，且全都还在自己的水带内。
    expect(kois.some((k, i) => Math.hypot(k.x - before[i]![0]!, k.y - before[i]![1]!) > 1)).toBe(true);
    expect(new Set(kois.map((k) => k.rotation.toFixed(3))).size).toBeGreaterThan(1);
    // 帧动画：游动 2.9s 后至少一条鱼已切过帧，帧号都在 0..23，且不是全员同一帧（错相位）。
    const framesNow = kois.map((k) => (k as unknown as { frame: number }).frame);
    expect(framesNow.some((f) => f > 0)).toBe(true);
    expect(framesNow.every((f) => Number.isInteger(f) && f >= 0 && f < 24)).toBe(true);
    expect(new Set(framesNow).size).toBeGreaterThan(1);
    for (const k of kois) {
      const inBand = CINING_KOI_BANDS.some((b) => k.x > b.x0 && k.x < b.x1 && k.y > b.y0 && k.y < b.y1);
      expect(inBand, `koi (${k.x.toFixed(1)},${k.y.toFixed(1)})`).toBe(true);
    }
    const t1 = (garden.debug() as { time: number }).time;
    const posBeforePause = kois.map((k) => [k.x, k.y]);
    paused = true;
    garden.update(120);
    expect((garden.debug() as { time: number }).time).toBe(t1);
    expect(kois.map((k) => [k.x, k.y])).toEqual(posBeforePause);
  });

  it('水纹/落瓣 30Hz 节流：常态 60fps 每 2–3 帧重绘一次；reduced 构造后不再重画', () => {
    const normal = makeWorld([0, 0, 0, 0]);
    const garden = new CiningGarden(normal.ctx as never);
    expect(CINING_GARDEN_FX_INTERVAL_MS).toBeCloseTo(1000 / 30, 6);
    const water = normal.graphics[0] as FakeGraphics & { clear: () => void };
    let clears = 0;
    const originalClear = water.clear;
    water.clear = () => { clears += 1; originalClear(); };
    for (let i = 0; i < 12; i += 1) garden.update(16);
    // 未节流时 12 帧会重画 12 次；30Hz 下 192ms 只重画 5 次左右（构造首帧不算）。
    expect(clears).toBeGreaterThanOrEqual(4);
    expect(clears).toBeLessThanOrEqual(6);

    const reduced = makeWorld([0, 0, 0, 0], true);
    const staticGarden = new CiningGarden(reduced.ctx as never);
    const staticWater = reduced.graphics[0] as FakeGraphics & { clear: () => void };
    let reducedClears = 0;
    const staticClear = staticWater.clear;
    staticWater.clear = () => { reducedClears += 1; staticClear(); };
    for (let i = 0; i < 30; i += 1) staticGarden.update(16);
    // 常态水纹只在 buildWater() 画一次；减弱动效下静态水光保持，不参与每帧重绘。
    expect(reducedClears).toBe(0);
  });

  it('未探索剪影：explored 为空时每区画双线+角标；某区踩过一格后立刻撤掉该区轮廓', () => {
    const { ctx } = makeWorld([0, 0, 0, 0]);
    const graphicsList: (FakeGraphics & { strokes: number })[] = [];
    const scene2 = {
      textures: { exists: () => true, get: () => ({ setFilter() {} }) },
      add: {
        image: (x: number, y: number, key: string) => makeImage(key, x, y),
        graphics: () => {
          const g = makeGraphics() as FakeGraphics & { strokes: number };
          let n = 0;
          Object.defineProperty(g, 'strokes', { get: () => n, enumerable: true });
          g.clear = () => { n = 0; };
          g.strokeRect = () => { n += 1; };
          g.strokePath = () => { n += 1; };
          graphicsList.push(g);
          return g;
        },
      },
    };
    const ctx2 = { ...ctx, scene: scene2, explored: new Set<string>() };
    const g2 = new CiningGarden(ctx2 as never);
    const silhouettes = graphicsList.find((g) => g.depth === 501);
    expect(silhouettes).toBeTruthy();
    const fullCount = silhouettes!.strokes;
    // 每个未探索分区 2 条双线 + 4 条角标描边
    expect(fullCount).toBe(CINING_MAP_ZONES.length * 6);
    // 南夹道踩一格：该区轮廓撤掉
    ctx2.explored.add('24,66');
    g2.update(16);
    const afterOne = silhouettes!.strokes;
    expect(afterOne).toBe((CINING_MAP_ZONES.length - 1) * 6);
    // 全部区都有探索格：不再有剪影描边
    for (const zone of CINING_MAP_ZONES) {
      const [x0, y0] = zone.rect;
      ctx2.explored.add(`${Math.floor(x0 / 96)},${Math.floor(y0 / 96)}`);
    }
    g2.update(16);
    expect(silhouettes!.strokes).toBe(0);
  });

  it('destroy()：不持有/不停止环境床、销毁全部对象、重复调用安全', () => {
    const { ctx, images, graphics } = makeWorld([0, 0, 0, 0]);
    const garden = new CiningGarden(ctx as never);
    garden.destroy();
    expect(ciningSfx.startAmbience).not.toHaveBeenCalled();
    expect(ciningSfx.stopAmbience).not.toHaveBeenCalled();
    expect(images.every((i) => i.destroyed)).toBe(true);
    expect(graphics.every((g) => g.destroyed)).toBe(true);
    expect(() => garden.destroy()).not.toThrow();
    // destroy 后 update 不再动
    const before = images.length;
    garden.update(120);
    expect(images.length).toBe(before);
  });
});

describe('狮谜反馈不依赖北池倒影（2026-12-20 邮件 260 第 2 条）', () => {
  it('最后一尊转对时纯逻辑仍返回 solved/archOpenedNow；C4 仍通知 lionsSolved、开北拱门并通知、播音效', () => {
    const state = {
      westDoor: true,
      eastDoor: true,
      westBridge: true,
      eastBridge: true,
      northOpen: true,
      completed: false,
      hasKey: true,
      lions: [1, 2, 3, 3],
      cleared: [] as string[],
      keyDrop: null,
    };
    const result = rotateCiningLion(state, 3);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rotation.solved).toBe(true);
    expect(result.rotation.archOpenedNow).toBe(true);
    expect(state.lions).toEqual([1, 2, 3, 0]);
    // 反馈在公共机关控制器里：通知 + 石转/通水/门闩音效 + 拱门打开，而非靠 garden 的贴片。
    expect(PUZZLES_SRC).toContain('this.ctx.notify(CINING_PUZZLE_NOTICES.lionsSolved)');
    expect(PUZZLES_SRC).toContain('this.archGate?.setOpen(true, this.reduced)');
    expect(PUZZLES_SRC).toContain('this.ctx.notify(CINING_PUZZLE_NOTICES.northArchOpened)');
    expect(PUZZLES_SRC).toContain("this.play('water'");
    expect(PUZZLES_SRC).toContain("this.play('latch'");
    expect(PUZZLES_SRC).toContain("this.play('door'");
    // 被删的 garden 层不再读写四狮状态或引用两态贴片。
    for (const forbidden of ['state.lions', 'northHalf', 'northWhole', 'northBlend', 'lionsAligned', 'CINING_LION_TARGET', 'CINING_MAP_NORTH_REFLECTION', 'CINING_MAP_REFLECTION', 'reflectionNorth', 'buildReflection', 'reflectionBaseY']) {
      expect(GARDEN_CODE, forbidden).not.toContain(forbidden);
    }
  });
});
