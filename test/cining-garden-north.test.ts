import { describe, expect, it, vi } from 'vitest';

/**
 * C6 `CiningGarden` 行为单测：用最小假场景对象驱动真实类代码。
 * 重点验证两件实景里不易逐帧抓的事：
 *  1) 北侧四狮庭水池倒影按 `state.lions`（与 C4 同一张 `CINING_LION_TARGET`）从「半繁花半枯枝」合为「整树」；
 *  2) `reduced` 下直接切态、不淡合、不摆红绸；红绸 4 帧循环只改 texture。
 */

vi.mock('../src/ui/pixel', () => ({ setPixelTextures: vi.fn() }));
vi.mock('../src/audio/cining-sound', () => ({
  ciningSfx: { startAmbience: vi.fn(() => true), setLevel: vi.fn(), stopAmbience: vi.fn() },
}));
vi.mock('phaser', () => ({ default: {} }));

import { CINING_GARDEN_FX_INTERVAL_MS, CiningGarden } from '../src/world/cining-garden';
import { ciningSfx } from '../src/audio/cining-sound';
import { CINING_MAP_NORTH_REFLECTION, CINING_MAP_SILK, CINING_MAP_SILK_ANCHORS, CINING_MAP_REFLECTION, CINING_MAP_STANDEES } from '../src/world/cining-map.gen';
import { CINING_ASSET_KEYS } from '../src/assets/keys';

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
  destroyed: boolean;
  setOrigin(x: number, y: number): FakeImage;
  setDisplaySize(w: number, h: number): FakeImage;
  setDepth(d: number): FakeImage;
  setAlpha(a: number): FakeImage;
  setVisible(v: boolean): FakeImage;
  setScale(s: number): FakeImage;
  setTexture(k: string): FakeImage;
  setY(y: number): FakeImage;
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
  destroy(): void;
}

function makeImage(key: string, x: number, y: number): FakeImage {
  const img: FakeImage = {
    x, y, key, alpha: 1, visible: true, depth: 0, scale: 1, originX: 0.5, originY: 0.5, displayW: 0, displayH: 0, destroyed: false,
    setOrigin(ox: number, oy: number) { img.originX = ox; img.originY = oy; return img; },
    setDisplaySize(w: number, h: number) { img.displayW = w; img.displayH = h; return img; },
    setDepth(d: number) { img.depth = d; return img; },
    setAlpha(a: number) { img.alpha = a; return img; },
    setVisible(v: boolean) { img.visible = v; return img; },
    setScale(s: number) { img.scale = s; return img; },
    setTexture(k: string) { img.key = k; return img; },
    setY(yy: number) { img.y = yy; return img; },
    destroy() { img.destroyed = true; },
  };
  return img;
}
function makeGraphics(): FakeGraphics {
  const g: FakeGraphics = {
    depth: 0, destroyed: false,
    setDepth(d: number) { g.depth = d; return g; },
    clear() {}, lineStyle() {}, fillStyle() {}, beginPath() {}, moveTo() {}, lineTo() {}, strokePath() {}, fillRect() {}, strokeRect() {},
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

describe('CiningGarden 运行时行为（假场景）', () => {
  it('构造：贴底图块 / 南池倒影 / 北池 half+whole / 红绸三处 / 环境床启动', () => {
    const { ctx, images } = makeWorld([0, 0, 0, 0]);
    const garden = new CiningGarden(ctx as never);
    // 8 底图 + 1 南池倒影 + 2 北池倒影 + 3 红绸 + 独立立物（树/牡丹/叠石/石灯/残碑/绿篱等）
    expect(images.length).toBe(8 + 1 + 2 + CINING_MAP_SILK_ANCHORS.length + CINING_MAP_STANDEES.length);
    const half = byKey(images, CINING_ASSET_KEYS.map.reflectionNorthHalf)!;
    const whole = byKey(images, CINING_ASSET_KEYS.map.reflectionNorthWhole)!;
    expect(half).toBeTruthy();
    expect(whole).toBeTruthy();
    // 两态同矩形、压在北池上、初始只显示 half
    expect([half.x, half.y, half.displayW, half.displayH]).toEqual([CINING_MAP_NORTH_REFLECTION.x, CINING_MAP_NORTH_REFLECTION.y, CINING_MAP_NORTH_REFLECTION.w, CINING_MAP_NORTH_REFLECTION.h]);
    expect([whole.x, whole.y, whole.displayW, whole.displayH]).toEqual([half.x, half.y, half.displayW, half.displayH]);
    expect(half.visible).toBe(true);
    expect(half.alpha).toBeGreaterThan(0.9);
    expect(whole.visible).toBe(false);
    expect(whole.alpha).toBe(0);
    // 南池倒影独立
    const south = byKey(images, CINING_ASSET_KEYS.map.reflection)!;
    expect([south.x, south.y, south.displayW, south.displayH]).toEqual([CINING_MAP_REFLECTION.x, CINING_MAP_REFLECTION.y, CINING_MAP_REFLECTION.w, CINING_MAP_REFLECTION.h]);
    // 红绸：3 处，第 0 帧
    const silks = images.filter((i) => CINING_MAP_SILK.keys.includes(i.key as never));
    expect(silks.length).toBe(3);
    expect(silks.every((s) => s.key === CINING_MAP_SILK.keys[0] && s.scale === 2)).toBe(true);
    // 环境床由 garden 持有
    expect(ciningSfx.startAmbience).toHaveBeenCalledTimes(1);
    expect(ciningSfx.startAmbience).toHaveBeenCalledWith(ctx.scene, { level: 0.55 });
    expect((garden.debug() as { northReflectionWhole: boolean }).northReflectionWhole).toBe(false);
  });

  it('四狮未全对（[1,2,3,1] / 初始）保持半繁花半枯枝；全对（[1,2,3,0]）480ms 内淡合成整树', () => {
    const { ctx, images } = makeWorld([1, 2, 3, 1]);
    const garden = new CiningGarden(ctx as never);
    const half = byKey(images, CINING_ASSET_KEYS.map.reflectionNorthHalf)!;
    const whole = byKey(images, CINING_ASSET_KEYS.map.reflectionNorthWhole)!;
    garden.update(120);
    garden.update(120);
    expect(whole.visible).toBe(false);
    expect(half.visible).toBe(true);
    expect(half.alpha).toBeCloseTo(0.92, 2);
    // 第四尊转对 → 全通
    ctx.state.lions = [1, 2, 3, 0];
    garden.update(120);
    // 中途：两态同时存在（交叉淡化）
    expect(whole.visible).toBe(true);
    expect(whole.alpha).toBeGreaterThan(0);
    expect(whole.alpha).toBeLessThan(0.5);
    expect(half.visible).toBe(true);
    expect(half.alpha).toBeLessThan(0.92);
    for (let i = 0; i < 5; i += 1) garden.update(120);
    expect(whole.visible).toBe(true);
    expect(whole.alpha).toBeGreaterThan(0.93);
    expect(half.visible).toBe(false);
    expect((garden.debug() as { northReflectionWhole: boolean }).northReflectionWhole).toBe(true);
    // 反向：狮子又被转乱 → 回到 half
    ctx.state.lions = [0, 2, 3, 0];
    for (let i = 0; i < 6; i += 1) garden.update(120);
    expect(half.visible).toBe(true);
    expect(half.alpha).toBeGreaterThan(0.9);
    expect(whole.visible).toBe(false);
  });

  it('读档回来已经全通：构造即整树（不需要等一次淡合）', () => {
    const { ctx, images } = makeWorld([1, 2, 3, 0]);
    new CiningGarden(ctx as never);
    const half = byKey(images, CINING_ASSET_KEYS.map.reflectionNorthHalf)!;
    const whole = byKey(images, CINING_ASSET_KEYS.map.reflectionNorthWhole)!;
    expect(whole.visible).toBe(true);
    expect(whole.alpha).toBeGreaterThan(0.9);
    expect(half.visible).toBe(false);
  });

  it('reduced：全通时直接切整树、不淡合；红绸停第 0 帧、不做粒子；环境音不停', () => {
    const { ctx, images, graphics } = makeWorld([0, 0, 0, 0], true);
    const garden = new CiningGarden(ctx as never);
    const half = byKey(images, CINING_ASSET_KEYS.map.reflectionNorthHalf)!;
    const whole = byKey(images, CINING_ASSET_KEYS.map.reflectionNorthWhole)!;
    // reduced 下不建落瓣 Graphics（少 1 个对象），仍保留水纹 Graphics 与剪影 Graphics
    expect(graphics.length).toBeGreaterThanOrEqual(2);
    expect(byKey(images, CINING_ASSET_KEYS.map.reflection)!.y).toBe(CINING_MAP_REFLECTION.y);
    ctx.state.lions = [1, 2, 3, 0];
    garden.update(16);
    expect(whole.visible).toBe(true);
    expect(whole.alpha).toBeGreaterThan(0.93);
    expect(half.visible).toBe(false);
    // 红绸始终第 0 帧
    ctx.state.lions = [0, 0, 0, 0];
    for (let i = 0; i < 10; i += 1) garden.update(120);
    const silks = images.filter((i) => CINING_MAP_SILK.keys.includes(i.key as never));
    expect(silks.every((s) => s.key === CINING_MAP_SILK.keys[0])).toBe(true);
    // 倒影不摆
    expect(byKey(images, CINING_ASSET_KEYS.map.reflection)!.y).toBe(CINING_MAP_REFLECTION.y);
    expect(ciningSfx.stopAmbience).not.toHaveBeenCalled();
  });

  it('常态动效：红绸每 420ms 换一帧循环 4 帧；倒影竖向轻摆；世界暂停时不推进时间', () => {
    const { ctx, images } = makeWorld([0, 0, 0, 0]);
    let paused = false;
    ctx.isWorldPaused = () => paused;
    const garden = new CiningGarden(ctx as never);
    const refl = byKey(images, CINING_ASSET_KEYS.map.reflection)!;
    const baseY = refl.y;
    for (let i = 0; i < 4; i += 1) garden.update(120); // 480ms → 第 1 帧
    const silks = images.filter((i) => CINING_MAP_SILK.keys.includes(i.key as never));
    expect(silks.every((s) => s.key === CINING_MAP_SILK.keys[1])).toBe(true);
    for (let i = 0; i < 4; i += 1) garden.update(120);
    expect(silks.every((s) => s.key === CINING_MAP_SILK.keys[2])).toBe(true);
    for (let i = 0; i < 20; i += 1) garden.update(120);
    expect(silks.every((s) => CINING_MAP_SILK.keys.includes(s.key as never))).toBe(true);
    // 倒影有轻摆（y 离开基线）但幅度不超过 ±3px
    expect(Math.abs(refl.y - baseY)).toBeLessThanOrEqual(3.01);
    const t1 = (garden.debug() as { time: number }).time;
    paused = true;
    garden.update(120);
    expect((garden.debug() as { time: number }).time).toBe(t1);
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

  it('未探索剪影：explored 为空时每区画双线+角标；某区踩过一格后立刻撤掉该区轮廓', async () => {
    const { CINING_MAP_ZONES } = await import('../src/world/cining-map.gen');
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

  it('destroy()：停环境床、销毁全部对象、重复调用安全', () => {
    const { ctx, images, graphics } = makeWorld([0, 0, 0, 0]);
    const garden = new CiningGarden(ctx as never);
    garden.destroy();
    expect(ciningSfx.stopAmbience).toHaveBeenCalled();
    expect(images.every((i) => i.destroyed)).toBe(true);
    expect(graphics.every((g) => g.destroyed)).toBe(true);
    expect(() => garden.destroy()).not.toThrow();
    // destroy 后 update 不再动
    const before = images.length;
    garden.update(120);
    expect(images.length).toBe(before);
  });
});
