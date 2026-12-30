import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/ui/pixel', () => ({ setPixelTextures: vi.fn() }));
vi.mock('phaser', () => ({ default: { BlendModes: { ADD: 1 } } }));
import { CINING_ASSET_KEYS, KUNNING_ASSET_KEYS } from '../src/assets/keys';
import { LAYERS } from '../src/render/layers';
import { tileKey } from '../src/map/core/vision';
import { KUNNING_TERRAIN } from '../src/map/rooms/ch01-kunning';
import { ciningFogAlpha } from '../src/world/cining-fog';
import { ciningKoiEnvelope, ciningKoiPose } from '../src/world/cining-koi';
import {
  CINING_ACTOR_BODY_DEFAULT,
  ciningActorBodyRect,
  ciningTreeAlphaWithOcclusion,
  ciningTreeOccludesActor,
} from '../src/world/cining-tree-occlusion';
import {
  KUNNING_KOI_SPECS,
  KUNNING_KOI_WATER_INSET,
  KUNNING_LANTERN_HALO_PEAK_ALPHA,
  KUNNING_LANTERN_HALO_TEXTURE,
  KUNNING_LOTUS_COUNT,
  KUNNING_LOTUS_SIZE_RANGE,
  KunningGarden,
  buildKunningLotusPlan,
  buildKunningKoiSpecs,
  kunningIsCanopyOcclusionTree,
  kunningStandeeReveal,
} from '../src/world/kunning-garden';
import { prepareCanopyReveal } from '../src/world/cining-garden-reveal';
import {
  KUNNING_MAP_STANDEES,
  KUNNING_MAP_WATER_RECTS,
} from '../src/world/kunning-map.gen';

const TILE = 96;
const MAP_H = 88 * TILE;
const ROOT = process.cwd();

function allTileKeys(): Set<string> {
  const s = new Set<string>();
  for (let r = 0; r < 88; r += 1) for (let c = 0; c < 64; c += 1) s.add(tileKey(c, r));
  return s;
}

function allWaterKeys(): Set<string> {
  const s = new Set<string>();
  for (const [c0, r0, c1, r1] of KUNNING_MAP_WATER_RECTS) {
    for (let r = r0; r < r1; r += 1) for (let c = c0; c < c1; c += 1) s.add(tileKey(c, r));
  }
  return s;
}

// ------------------------------------------------------------------ 假场景驱动真 KunningGarden

interface FakeImage {
  x: number;
  y: number;
  key: string;
  frame: string | number | undefined;
  alpha: number;
  visible: boolean;
  depth: number;
  flipX: boolean;
  displayW: number;
  displayH: number;
  rotation: number;
  originX: number;
  originY: number;
  destroyed: boolean;
  type: string;
  setOrigin(x: number, y: number): FakeImage;
  setDisplaySize(w: number, h: number): FakeImage;
  setDepth(d: number): FakeImage;
  setAlpha(a: number): FakeImage;
  setVisible(v: boolean): FakeImage;
  setPosition(x: number, y: number): FakeImage;
  setRotation(r: number): FakeImage;
  setFrame(f: number | string): FakeImage;
  setFlipX(v: boolean): FakeImage;
  setBlendMode(m: number): FakeImage;
  destroy(): void;
}

function makeFakeImage(x: number, y: number, key: string, frame?: string | number): FakeImage {
  const img: FakeImage = {
    x, y, key, frame, alpha: 1, visible: true, depth: 0, flipX: false,
    displayW: 0, displayH: 0, rotation: 0, originX: 0.5, originY: 0.5, destroyed: false, type: 'Image',
    setOrigin(ox, oy) { img.originX = ox; img.originY = oy; return img; },
    setDisplaySize(w, h) { img.displayW = w; img.displayH = h; return img; },
    setDepth(d) { img.depth = d; return img; },
    setAlpha(a) { img.alpha = a; return img; },
    setVisible(v) { img.visible = v; return img; },
    setPosition(xx, yy) { img.x = xx; img.y = yy; return img; },
    setRotation(r) { img.rotation = r; return img; },
    setFrame(f) { img.frame = f; return img; },
    setFlipX(v) { img.flipX = v; return img; },
    setBlendMode() { return img; },
    destroy() { img.destroyed = true; },
  };
  return img;
}

interface FakeEllipse {
  x: number; y: number; alpha: number; visible: boolean; depth: number;
  setAlpha(a: number): FakeEllipse;
  setVisible(v: boolean): FakeEllipse;
  setDepth(d: number): FakeEllipse;
  setBlendMode(): FakeEllipse;
  destroy(): void;
}

function makeWorld(options: {
  reduced?: boolean;
  missingLotus?: boolean;
  visible?: Set<string>;
  explored?: Set<string>;
  feet?: { x: number; y: number };
} = {}) {
  const images: FakeImage[] = [];
  const ellipses: FakeEllipse[] = [];
  const graphics: unknown[] = [];
  const fakeTextures = new Map<string, { setFilter(): void; has(): boolean; add(): void }>();
  const exists = (key: string) => !(options.missingLotus && key === KUNNING_ASSET_KEYS.map.lotusCluster);
  const scene = {
    textures: {
      exists,
      get: (key: string) => {
        if (!fakeTextures.has(key)) fakeTextures.set(key, { setFilter() {}, has: () => false, add() {} });
        return fakeTextures.get(key)!;
      },
    },
    add: {
      image: (x: number, y: number, key: string, frame?: string | number) => {
        const i = makeFakeImage(x, y, key, frame);
        images.push(i);
        return i;
      },
      ellipse: (x: number, y: number, _w: number, _h: number, _color: number, alpha: number) => {
        const e: FakeEllipse = {
          x, y, alpha, visible: true, depth: 0,
          setAlpha(a) { e.alpha = a; return e; },
          setVisible(v) { e.visible = v; return e; },
          setDepth(d) { e.depth = d; return e; },
          setBlendMode() { return e; },
          destroy() {},
        };
        ellipses.push(e);
        return e;
      },
      graphics: () => {
        const g = {
          depth: 0, clear() {}, lineStyle() {}, fillStyle() {}, strokeEllipse() {}, fillEllipse() {},
          setDepth(d: number) { g.depth = d; return g; },
          setBlendMode() { return g; },
          destroy() {},
        };
        graphics.push(g);
        return g;
      },
    },
  };
  const feet = options.feet ?? { x: 32.5 * TILE, y: 44 * TILE };
  const ctx = {
    scene,
    room: { id: 'ch01.kunning', size: [64, 88], tileSize: 96, origin: { x: 0, y: 0 }, ascii: [] },
    explored: options.explored ?? allTileKeys(),
    visible: options.visible ?? allTileKeys(),
    reduced: options.reduced === true,
    preview: true,
    visionRevision: 0,
    isWorldPaused: () => false,
    player: {
      position: feet,
      display: {
        displayWidth: CINING_ACTOR_BODY_DEFAULT.width,
        displayHeight: CINING_ACTOR_BODY_DEFAULT.height,
        originY: CINING_ACTOR_BODY_DEFAULT.originY,
      },
    },
  };
  return { ctx, images, ellipses, graphics, feet };
}

/** 找一张海棠探针覆盖下、角色站在树下且树在角色前方时必遮挡的落点。 */
function findOccludingSpotForTree(meta: (typeof KUNNING_MAP_STANDEES)[number]): { x: number; y: number } {
  const candidates: Array<{ x: number; y: number }> = [];
  for (let dr = -5; dr <= 1; dr += 0.5) {
    for (let dc = -3; dc <= 3; dc += 0.5) {
      candidates.push({ x: meta.x + dc * TILE, y: meta.y + dr * TILE });
    }
  }
  for (const pos of candidates) {
    const body = ciningActorBodyRect(pos, CINING_ACTOR_BODY_DEFAULT);
    const hit = ciningTreeOccludesActor({
      treeBaseY: meta.y,
      actorFeetY: pos.y,
      actorBody: body,
      probes: meta.probes,
      tileSize: TILE,
      mapHeight: MAP_H,
    });
    if (hit) return pos;
  }
  throw new Error(`no occluding spot found for tree ${meta.name}@${meta.col},${meta.row}`);
}

describe('坤宁宫锦鲤轨迹（纯函数 + ciningKoiPose）', () => {
  it('8 条鱼分布在东西两池，长期采样整条鱼包络都在各池内缩 20px 水域内，绝不上桥/上岸', () => {
    expect(KUNNING_KOI_SPECS).toHaveLength(8);
    expect(buildKunningKoiSpecs()).toEqual(KUNNING_KOI_SPECS);
    const waterBoxes = KUNNING_MAP_WATER_RECTS.map(([c0, r0, c1, r1]) => ({
      x0: c0 * TILE + KUNNING_KOI_WATER_INSET,
      y0: r0 * TILE + KUNNING_KOI_WATER_INSET,
      x1: c1 * TILE - KUNNING_KOI_WATER_INSET,
      y1: r1 * TILE - KUNNING_KOI_WATER_INSET,
    }));
    expect(waterBoxes).toHaveLength(2);

    for (const spec of KUNNING_KOI_SPECS) {
      const env = ciningKoiEnvelope(spec);
      let westCount = 0;
      let eastCount = 0;
      for (let t = 0; t <= 360000; t += 120) {
        const pose = ciningKoiPose(spec, t);
        const matched = waterBoxes.filter((b) =>
          pose.x - env >= b.x0 - 1e-6 && pose.x + env <= b.x1 + 1e-6
          && pose.y - env >= b.y0 - 1e-6 && pose.y + env <= b.y1 + 1e-6);
        expect(matched.length, `koi outside inset-20 water at t=${t}: ${pose.x},${pose.y}`).toBe(1);
        const c = Math.floor(pose.x / TILE);
        const r = Math.floor(pose.y / TILE);
        expect(KUNNING_TERRAIN[r]![c]).toBe('w');
        // 包络四角所在格也都是 w 水面（整条鱼不上御桥/池岸）
        const corners: Array<[number, number]> = [
          [pose.x - env, pose.y - env], [pose.x + env, pose.y - env],
          [pose.x - env, pose.y + env], [pose.x + env, pose.y + env],
        ];
        for (const [ex, ey] of corners) {
          expect(KUNNING_TERRAIN[Math.floor(ey / TILE)]![Math.floor(ex / TILE)]).toBe('w');
        }
        if (pose.x < 32.5 * TILE) westCount += 1;
        else eastCount += 1;
      }
      expect(westCount === 0 || eastCount === 0).toBe(true); // 不跨池串游
    }
  });
});

describe('坤宁宫荷叶莲花簇布点（固定 seed）', () => {
  it('12 簇尺寸 80–125、固定 seed 可复现、部分 flipX、整贴图不压御桥不出水面', () => {
    const plan = buildKunningLotusPlan();
    expect(plan).toHaveLength(KUNNING_LOTUS_COUNT);
    expect(plan.length).toBeGreaterThanOrEqual(10);
    expect(plan.length).toBeLessThanOrEqual(14);
    expect(buildKunningLotusPlan()).toEqual(plan);
    expect(plan.some((p) => p.flip)).toBe(true);
    expect(plan.some((p) => !p.flip)).toBe(true);
    const waterBounds = KUNNING_MAP_WATER_RECTS.map(([c0, r0, c1, r1]) => ({
      x0: c0 * TILE, y0: r0 * TILE, x1: c1 * TILE, y1: r1 * TILE,
    }));
    for (const item of plan) {
      expect(item.size).toBeGreaterThanOrEqual(KUNNING_LOTUS_SIZE_RANGE[0]);
      expect(item.size).toBeLessThanOrEqual(KUNNING_LOTUS_SIZE_RANGE[1]);
      const half = item.size / 2;
      const insideWater = waterBounds.some((b) =>
        item.x - half >= b.x0 && item.x + half <= b.x1
        && item.y - half >= b.y0 && item.y + half <= b.y1);
      expect(insideWater, `lotus sprite spills outside water: ${item.x},${item.y}`).toBe(true);
      expect(KUNNING_TERRAIN[item.row]![item.col]).toBe('w');
      for (const other of plan) {
        if (other === item) continue;
        expect(Math.hypot(item.x - other.x, item.y - other.y)).toBeGreaterThan(50);
      }
    }
  });
});

describe('KunningGarden 运行时：树冠遮挡、锦鲤、荷叶、无金框剪影', () => {
  it('树冠遮挡半透明：被遮淡到 reveal.alpha×0.4，每帧推进不走静止闸门，reduced 直接落位，unknown 恒隐藏', () => {
    const trees = KUNNING_MAP_STANDEES.filter((s) => s.name === 'tree-bloom');
    expect(trees.length).toBeGreaterThanOrEqual(3);
    const meta = trees[0]!;
    const spot = findOccludingSpotForTree(meta);
    const w = makeWorld({ feet: { ...spot } });
    const garden = new KunningGarden(w.ctx as never);
    const treeImg = w.images.find((i) => i.x === meta.x && i.y === meta.y && i.key === meta.key)!;
    expect(treeImg).toBeTruthy();

    // 收敛到 0.4
    for (let i = 0; i < 8; i += 1) garden.update(40);
    expect(garden.debug()['treeOccludedNow']).toBeGreaterThanOrEqual(1);
    expect(treeImg.alpha).toBeCloseTo(ciningTreeAlphaWithOcclusion(1, 1), 4);
    expect(treeImg.alpha).toBeCloseTo(0.4, 3);

    // 静止闸门：不改 visionRevision / actorCol / actorRow，树遮挡计数仍逐帧增长
    const passes0 = garden.debug()['treeOcclusionPasses'] as number;
    for (let i = 0; i < 5; i += 1) garden.update(16);
    expect(garden.debug()['treeOcclusionPasses'] as number).toBe(passes0 + 5);

    // 走到远处空地（同一 visible/explored 集合）：淡出恢复
    w.feet.x = meta.x;
    w.feet.y = meta.y + 12 * TILE;
    for (let i = 0; i < 12; i += 1) garden.update(50);
    expect(treeImg.alpha).toBeCloseTo(1, 4);

    // reduced：遮挡仍生效、直接落位（无渐变延迟）
    const wr = makeWorld({ reduced: true, feet: { ...spot } });
    const gr = new KunningGarden(wr.ctx as never);
    const treeImgR = wr.images.find((i) => i.x === meta.x && i.y === meta.y && i.key === meta.key)!;
    gr.update(16);
    expect(treeImgR.alpha).toBeCloseTo(0.4, 4);

    // unknown（reveal.visible=false）：玩家站在出生点远离树冠，全图雾未开时远处树隐藏且 alpha=0，遮挡绝不显形
    const wu = makeWorld({
      feet: { x: 32.5 * TILE, y: 86 * TILE },
      visible: new Set(),
      explored: new Set(),
    });
    const gu = new KunningGarden(wu.ctx as never);
    for (let i = 0; i < 5; i += 1) gu.update(80);
    expect(treeImg !== treeImgR).toBe(true);
    const treeImgU = wu.images.find((i) => i.x === meta.x && i.y === meta.y && i.key === meta.key)!;
    expect(treeImgU.visible).toBe(false);
    expect(treeImgU.alpha).toBe(0);
    gu.destroy();
    gr.destroy();
    garden.destroy();
  });

  it('锦鲤：8 条、depth=LAYERS.background+2、24 帧帧切、雾三态 alpha、reduced 停帧停位', () => {
    const w = makeWorld();
    const g = new KunningGarden(w.ctx as never);
    const koiKeys = new Set<string>(CINING_ASSET_KEYS.map.koi);
    const kois = w.images.filter((i) => koiKeys.has(i.key));
    expect(kois).toHaveLength(8);
    for (const k of kois) {
      expect(k.depth).toBe(LAYERS.background + 2);
      expect(typeof k.frame).toBe('number');
      expect(Number(k.frame)).toBeGreaterThanOrEqual(0);
      expect(Number(k.frame)).toBeLessThan(24);
      expect(k.visible).toBe(true);
      expect(k.alpha).toBeCloseTo(1 - ciningFogAlpha('visible'), 4);
    }
    const before = kois.map((k) => ({ x: k.x, y: k.y, f: k.frame }));
    for (let i = 0; i < 6; i += 1) g.update(100);
    const moved = kois.some((k, idx) => Math.hypot(k.x - before[idx]!.x, k.y - before[idx]!.y) > 1);
    expect(moved).toBe(true);
    const frameChanged = kois.some((k, idx) => k.frame !== before[idx]!.f);
    expect(frameChanged).toBe(true);

    // explored only（池格已探索但不在当前可见）：按 1 - ciningFogAlpha('explored')，visible=true
    const we = makeWorld({ explored: allWaterKeys(), visible: new Set() });
    const ge = new KunningGarden(we.ctx as never);
    const koisE = we.images.filter((i) => koiKeys.has(i.key));
    expect(koisE.length).toBe(8);
    for (const k of koisE) {
      expect(k.visible).toBe(true);
      expect(k.alpha).toBeCloseTo(1 - ciningFogAlpha('explored'), 4);
    }

    // unknown（不在 explored 也不在 visible）：隐藏
    const wu = makeWorld({ explored: new Set(), visible: new Set() });
    const gu = new KunningGarden(wu.ctx as never);
    for (const k of wu.images.filter((i) => koiKeys.has(i.key))) {
      expect(k.visible).toBe(false);
      expect(k.alpha).toBe(0);
    }

    // reduced：位置与帧完全不动
    const wr = makeWorld({ reduced: true });
    const gr = new KunningGarden(wr.ctx as never);
    const kr = wr.images.filter((i) => koiKeys.has(i.key));
    const snap = kr.map((k) => ({ x: k.x, y: k.y, f: k.frame }));
    for (let i = 0; i < 5; i += 1) gr.update(200);
    kr.forEach((k, idx) => {
      expect(k.x).toBe(snap[idx]!.x);
      expect(k.y).toBe(snap[idx]!.y);
      expect(k.frame).toBe(snap[idx]!.f);
    });
    gu.destroy(); ge.destroy(); gr.destroy(); g.destroy();
  });

  it('荷叶莲花：贴图存在画 12 簇（depth+4、雾态 alpha），贴图不存在时 0 簇且无兜底椭圆/图形', () => {
    const key = KUNNING_ASSET_KEYS.map.lotusCluster;
    const w = makeWorld();
    const g = new KunningGarden(w.ctx as never);
    const lotusImgs = w.images.filter((i) => i.key === key);
    expect(lotusImgs).toHaveLength(KUNNING_LOTUS_COUNT);
    for (const im of lotusImgs) {
      expect(im.depth).toBe(LAYERS.background + 4);
      expect(im.displayW).toBeGreaterThanOrEqual(80);
      expect(im.displayW).toBeLessThanOrEqual(125);
    }
    // explored-only 池格时荷叶按 explored 雾 alpha
    const we = makeWorld({ explored: allWaterKeys(), visible: new Set() });
    const ge = new KunningGarden(we.ctx as never);
    for (const im of we.images.filter((i) => i.key === key)) {
      expect(im.alpha).toBeCloseTo(1 - ciningFogAlpha('explored'), 4);
      expect(im.visible).toBe(true);
    }

    // 贴图缺失：不建任何荷叶贴图，也不额外创建兜底椭圆或 Graphics
    const wm = makeWorld({ missingLotus: true });
    const gm = new KunningGarden(wm.ctx as never);
    expect(wm.images.filter((i) => i.key === key)).toHaveLength(0);
    expect(gm.debug()['lotusClusters']).toBe(0);
    expect(wm.ellipses.length).toBe(w.ellipses.length);
    expect(wm.graphics.length).toBe(w.graphics.length);
    gm.destroy(); ge.destroy(); g.destroy();
  });

  it('彻底无未探索金框剪影：源码无 buildSilhouettes/silhouetteGraphics，debug 也无剪影字段', () => {
    const src = readFileSync(join(ROOT, 'src/world/kunning-garden.ts'), 'utf8');
    expect(src).not.toContain('silhouetteGraphics');
    expect(src).not.toContain('examinedStamp');
    expect(src).not.toContain('buildSilhouettes');
    expect(src).not.toContain('refreshSilhouettes');
    expect(src).toContain('meta.y - meta.h * 0.66');

    const w = makeWorld();
    const g = new KunningGarden(w.ctx as never);
    const dbg = g.debug();
    for (const k of Object.keys(dbg)) expect(k.toLowerCase()).not.toContain('silhouette');
    expect(dbg['kois']).toBe(8);
    expect(dbg['lotusClusters']).toBe(KUNNING_LOTUS_COUNT);
    expect(dbg['standees']).toBe(KUNNING_MAP_STANDEES.length);
    g.destroy();
  });
});

describe('KunningGarden UX 小修：枯树不幽灵化、宫灯柔光晕、少探针显隐兼容', () => {
  it('枯树 tree-bare 不进 0.4 幽灵淡化（玩家站其北侧/西侧重叠处 alpha 仍保持 reveal.alpha=1）', () => {
    expect(kunningIsCanopyOcclusionTree('tree-bare')).toBe(false);
    expect(kunningIsCanopyOcclusionTree('tree-bloom')).toBe(true);
    const bare = KUNNING_MAP_STANDEES.filter((s) => s.name === 'tree-bare');
    expect(bare.length).toBeGreaterThanOrEqual(1);
    for (const meta of bare) {
      const w = makeWorld({ feet: { x: meta.x, y: meta.y - TILE * 0.5 } });
      const g = new KunningGarden(w.ctx as never);
      const img = w.images.find((i) => i.key === meta.key && i.x === meta.x && i.y === meta.y)!;
      for (let i = 0; i < 12; i += 1) g.update(40);
      expect(img.visible).toBe(true);
      expect(img.alpha).toBeCloseTo(1, 4);
      expect(g.debug()['treeCanopies']).toBe(
        KUNNING_MAP_STANDEES.filter((s) => kunningIsCanopyOcclusionTree(s.name)).length,
      );
      g.destroy();
    }
  });

  it('宫灯光晕改径向渐变柔光贴图：无硬边椭圆、峰值 alpha ≤0.28、位置在灯室且随雾态显隐', () => {
    const src = readFileSync(join(ROOT, 'src/world/kunning-garden.ts'), 'utf8');
    expect(src).not.toContain('0xffd27a, 0.22');
    expect(KUNNING_LANTERN_HALO_PEAK_ALPHA).toBeLessThanOrEqual(0.28);
    expect(KUNNING_LANTERN_HALO_PEAK_ALPHA).toBeGreaterThan(0.15);

    const lanterns = KUNNING_MAP_STANDEES.filter((s) => s.name === 'lantern');
    expect(lanterns.length).toBeGreaterThan(0);
    const w = makeWorld();
    const g = new KunningGarden(w.ctx as never);
    g.update(16);
    const halos = w.images.filter((i) => i.key === KUNNING_LANTERN_HALO_TEXTURE);
    expect(halos.length).toBe(lanterns.length);
    expect(w.ellipses.length).toBe(0); // 不再画硬边 alpha 椭圆光斑
    for (const h of halos) {
      expect(h.visible).toBe(true);
      expect(h.alpha).toBeCloseTo(1 - ciningFogAlpha('visible'), 4);
      expect(h.displayW).toBeGreaterThan(0);
      expect(lanterns.some((l) => Math.abs(h.x - l.x) < 1e-6 && Math.abs(h.y - (l.y - l.h * 0.66)) < 1e-6)).toBe(true);
    }
    // unknown 雾态下光晕同步隐藏
    const wu = makeWorld({ visible: new Set(), explored: new Set(), feet: { x: 32.5 * TILE, y: 86 * TILE } });
    const gu = new KunningGarden(wu.ctx as never);
    gu.update(16);
    const visibleHalos = wu.images.filter((i) => i.key === KUNNING_LANTERN_HALO_TEXTURE && i.visible);
    expect(visibleHalos.length).toBe(0);
    gu.destroy();
    g.destroy();
  });

  it('少探针（1–3 个）显隐兼容：单探针 explored/visible 都能显立物，不再卡「hits≥2」死规则', () => {
    const anchorCol = 30;
    const anchorRow = 40;
    const farProbe = [{ col: 35, row: 46, weight: 0.9 }]; // 离锚点很远，不在 anchor/vicinity 内
    const prep1 = prepareCanopyReveal(anchorCol, anchorRow, farProbe);
    // 未探索时仍 unknown（绝不显形未探索区）
    expect(kunningStandeeReveal(prep1, farProbe, new Set(), new Set()).visible).toBe(false);
    // 唯一探针 explored（但非 anchor 格、非 vicinity）→ 立物 explored 可见
    const rExp = kunningStandeeReveal(prep1, farProbe, new Set(), new Set(['35,46']));
    expect(rExp.visible).toBe(true);
    expect(rExp.state).toBe('explored');
    // 任一有效探针 visible → 立物 visible
    const rVis = kunningStandeeReveal(prep1, farProbe, new Set(['35,46']), new Set(['35,46']));
    expect(rVis.visible).toBe(true);
    expect(rVis.state).toBe('visible');

    // 3 个探针只有 1 个 explored 但权重占比 ≥25% → 可见；全无探针时不报错
    const three = [
      { col: 35, row: 46, weight: 0.8 },
      { col: 36, row: 46, weight: 0.3 },
      { col: 37, row: 46, weight: 0.2 },
    ];
    const prep3 = prepareCanopyReveal(anchorCol, anchorRow, three);
    expect(kunningStandeeReveal(prep3, three, new Set(), new Set(['35,46'])).visible).toBe(true);
    const prep0 = prepareCanopyReveal(anchorCol, anchorRow, []);
    expect(kunningStandeeReveal(prep0, [], new Set(), new Set()).visible).toBe(false);
  });
});
