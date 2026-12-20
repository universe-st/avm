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
import { CINING_MAP_SILK, CINING_MAP_SILK_ANCHORS, CINING_MAP_REFLECTION, CINING_MAP_STANDEES, CINING_MAP_ZONES } from '../src/world/cining-map.gen';
import { CINING_ASSET_KEYS } from '../src/assets/keys';
import { rotateCiningLion } from '../src/map/core/cining-puzzle';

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

describe('CiningGarden 运行时行为（假场景，北池无树倒影）', () => {
  it('构造：只贴 8 底图 / 1 南池倒影 / 2 处红绸 / 立物，不再建任何北池倒影，也不启动环境床', () => {
    const { ctx, images } = makeWorld([0, 0, 0, 0]);
    const garden = new CiningGarden(ctx as never);
    // 8 底图 + 1 南池倒影 + 2 处实体树红绸（西花树 / 东枯枝）+ 独立立物。
    expect(CINING_MAP_SILK_ANCHORS).toHaveLength(2);
    expect(images.length).toBe(8 + 1 + CINING_MAP_SILK_ANCHORS.length + CINING_MAP_STANDEES.length);
    expect(images.some((i) => i.key.includes('reflectionNorth') || i.key.includes('reflection-north'))).toBe(false);
    // 南池倒影仍在且位置/尺寸不变。
    const south = byKey(images, CINING_ASSET_KEYS.map.reflection)!;
    expect([south.x, south.y, south.displayW, south.displayH]).toEqual([CINING_MAP_REFLECTION.x, CINING_MAP_REFLECTION.y, CINING_MAP_REFLECTION.w, CINING_MAP_REFLECTION.h]);
    // 红绸只剩两处实体树，挂第 0 帧、整数 2×。
    const silks = images.filter((i) => CINING_MAP_SILK.keys.includes(i.key as never));
    expect(silks.length).toBe(2);
    expect(silks.every((s) => s.key === CINING_MAP_SILK.keys[0] && s.scale === 2)).toBe(true);
    // 调试快照不再声称存在北池两态。
    const debug = garden.debug() as Record<string, unknown>;
    expect(debug).not.toHaveProperty('northReflectionWhole');
    expect(debug).not.toHaveProperty('northReflectionBlend');
    // 2026-12-20 邮件 uid=262：慈宁宫去掉「雾气噪声」（原风/树叶合成环境床），宫苑不再启动它。
    expect(ciningSfx.startAmbience).not.toHaveBeenCalled();
    expect(ciningSfx.setAmbienceLevel).not.toHaveBeenCalled();
    expect(ciningSfx.stopAmbience).not.toHaveBeenCalled();
  });

  it('四狮全对 / 读档已解也不会变出整树倒影：图像清单与未解时一致，南池照常保留', () => {
    const unsolved = makeWorld([1, 2, 3, 1]);
    const solved = makeWorld([1, 2, 3, 0]);
    const g1 = new CiningGarden(unsolved.ctx as never);
    const g2 = new CiningGarden(solved.ctx as never);
    for (let i = 0; i < 8; i += 1) {
      g1.update(120);
      g2.update(120);
    }
    expect(solved.images.map((i) => i.key).sort()).toEqual(unsolved.images.map((i) => i.key).sort());
    expect(solved.images.filter((i) => i.key.includes('reflection')).length).toBe(1);
    expect(byKey(solved.images, CINING_ASSET_KEYS.map.reflection)).toBeTruthy();
    expect(g2.debug()).not.toHaveProperty('northReflectionWhole');
    expect(g2.debug()).not.toHaveProperty('northReflectionBlend');
  });

  it('reduced：南池倒影不摆、红绸停第 0 帧、不做粒子；不碰环境床', () => {
    const { ctx, images, graphics } = makeWorld([0, 0, 0, 0], true);
    const garden = new CiningGarden(ctx as never);
    // reduced 下不建落瓣 Graphics（少 1 个对象），仍保留水纹 Graphics 与剪影 Graphics。
    expect(graphics.length).toBeGreaterThanOrEqual(2);
    expect(byKey(images, CINING_ASSET_KEYS.map.reflection)!.y).toBe(CINING_MAP_REFLECTION.y);
    for (let i = 0; i < 10; i += 1) garden.update(120);
    const silks = images.filter((i) => CINING_MAP_SILK.keys.includes(i.key as never));
    expect(silks.every((s) => s.key === CINING_MAP_SILK.keys[0])).toBe(true);
    expect(byKey(images, CINING_ASSET_KEYS.map.reflection)!.y).toBe(CINING_MAP_REFLECTION.y);
    expect(ciningSfx.startAmbience).not.toHaveBeenCalled();
    expect(ciningSfx.stopAmbience).not.toHaveBeenCalled();
  });

  it('常态动效：红绸每 420ms 换一帧循环 4 帧；南池倒影竖向轻摆；世界暂停时不推进时间', () => {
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
    for (const forbidden of ['state.lions', 'northHalf', 'northWhole', 'northBlend', 'lionsAligned', 'CINING_LION_TARGET', 'CINING_MAP_NORTH_REFLECTION', 'reflectionNorth']) {
      expect(GARDEN_CODE, forbidden).not.toContain(forbidden);
    }
  });
});
