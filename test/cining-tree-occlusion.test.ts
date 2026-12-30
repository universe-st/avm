import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 邮件 uid=281「在角色被树遮挡时，树应该变成半透明，以便让玩家观察」护栏：
 *  - 纯逻辑：`src/world/cining-tree-occlusion.ts`（纵深比较 / 探针覆盖 / 平滑淡入淡出 / reveal.alpha × 遮挡系数）；
 *  - 场景接线：`CiningGarden.syncTreeOcclusion()`（每帧收敛、不被静止闸门卡住、unknown 不显形、红绸跟随）；
 *  - 用真实 `CINING_MAP_STANDEES` 的树探针 + 假场景驱动真实 `CiningGarden` 类。
 */

vi.mock('../src/ui/pixel', () => ({ setPixelTextures: vi.fn() }));
vi.mock('phaser', () => ({ default: {} }));

import {
  CINING_ACTOR_BODY_DEFAULT,
  CINING_ACTOR_BODY_INSET,
  CINING_TREE_OCCLUDED_ALPHA,
  CINING_TREE_OCCLUSION_COVERAGE,
  CINING_TREE_OCCLUSION_FADE_IN_MS,
  CINING_TREE_OCCLUSION_FADE_OUT_MS,
  ciningActorBodyRect,
  ciningOcclusionFade,
  ciningTreeAlphaWithOcclusion,
  ciningTreeCanopyCoverage,
  ciningTreeInFrontOfActor,
  ciningTreeOccludesActor,
} from '../src/world/cining-tree-occlusion';
import { ciningPropDepth } from '../src/world/cining-garden-reveal';
import { CiningGarden } from '../src/world/cining-garden';
import { CINING_MAP_SILK, CINING_MAP_STANDEES, CINING_MAP_TILE, CINING_MAP_TREES } from '../src/world/cining-map.gen';
import { CINING_ASSET_KEYS } from '../src/assets/keys';

const ROOT = process.cwd();
const GARDEN_SRC = readFileSync(join(ROOT, 'src/explore/features/garden/field-garden.ts'), 'utf8');
const GARDEN_CODE = GARDEN_SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const GARDEN_WRAPPER_SRC = readFileSync(join(ROOT, 'src/world/cining-garden.ts'), 'utf8');

const tileCenter = (col: number, row: number) => ({ x: col * CINING_MAP_TILE + CINING_MAP_TILE / 2, y: row * CINING_MAP_TILE + CINING_MAP_TILE / 2 });
const TREE_WEST = CINING_MAP_STANDEES.find((s) => s.name === 'tree-bloom')!;
const TREE_EAST = CINING_MAP_STANDEES.find((s) => s.name === 'tree-bare')!;

describe('cining-tree-occlusion · 纯逻辑', () => {
  it('可见身体 bbox：贴在脚底、去掉画布透明留边，不含脚下光圈/影子', () => {
    const feet = tileCenter(8, 50); // (816, 4848)
    const rect = ciningActorBodyRect(feet);
    const w = CINING_ACTOR_BODY_DEFAULT.width * (1 - 2 * CINING_ACTOR_BODY_INSET.x);
    expect(rect.w).toBeCloseTo(w, 6);
    expect(rect.x).toBeCloseTo(feet.x - w / 2, 6);
    // 顶部 = 脚底 − originY×高 + 顶部收边；底部 ≈ 脚底（不把脚下光圈算进去）
    expect(rect.y).toBeCloseTo(feet.y - 0.985 * CINING_ACTOR_BODY_DEFAULT.height + 0.02 * CINING_ACTOR_BODY_DEFAULT.height, 6);
    expect(rect.y + rect.h).toBeGreaterThanOrEqual(feet.y - 0.5);
    expect(rect.y + rect.h).toBeLessThan(feet.y + 2);
    // 非法度量回退默认值；脚底非有限数按 0 处理
    expect(ciningActorBodyRect(feet, { width: -1, height: NaN, originY: 9 }).w).toBeCloseTo(w, 6);
    expect(ciningActorBodyRect({ x: NaN, y: NaN }).h).toBeGreaterThan(0);
  });

  it('纵深：树根 y 比脚底 y 更靠南（depth 更大）才算树在角色前面；平手/在南侧不算', () => {
    expect(ciningTreeInFrontOfActor(TREE_WEST.y, tileCenter(8, 50).y)).toBe(true); // 5253 > 4848
    expect(ciningTreeInFrontOfActor(TREE_EAST.y, tileCenter(42, 54).y)).toBe(true); // 5445 > 5232
    expect(ciningTreeInFrontOfActor(TREE_WEST.y, tileCenter(8, 56).y)).toBe(false); // 玩家已在树南侧
    expect(ciningTreeInFrontOfActor(TREE_WEST.y, TREE_WEST.y)).toBe(false);
    expect(ciningTreeInFrontOfActor(NaN, 100)).toBe(false);
    // 走的是与立物同一张 characterDepth 表：ciningPropDepth 同值 → false；差 1px 仍可能同 depth → false
    expect(ciningPropDepth(TREE_WEST.y)).toBeGreaterThan(ciningPropDepth(tileCenter(8, 50).y));
    expect(ciningTreeInFrontOfActor(TREE_WEST.y, TREE_WEST.y - 0.001)).toBe(ciningPropDepth(TREE_WEST.y) > ciningPropDepth(TREE_WEST.y - 0.001));
  });

  it('西院盛花树（真实探针）：树冠核心 16 格判定为遮挡，北侧走廊 row 48 与树南侧不误触发', () => {
    const hit = (col: number, row: number) => ciningTreeOccludesActor({
      treeBaseY: TREE_WEST.y, actorFeetY: tileCenter(col, row).y, actorBody: ciningActorBodyRect(tileCenter(col, row)), probes: TREE_WEST.probes,
    });
    // 树冠核心（玩家躲在海棠后面）
    for (const [c, r] of [[8, 50], [7, 50], [9, 50], [10, 50], [8, 51], [9, 51], [10, 51], [11, 51], [6, 52], [8, 52], [10, 52], [11, 52], [11, 53], [8, 49]] as const) {
      expect(hit(c, r), `应该遮挡 [${c},${r}]`).toBe(true);
    }
    // 北侧靠墙走廊 row 48：只有树梢权重（[8,48] 0.254）且只占身体高度一小截 → 不遮挡（不会一路半透明）
    for (const c of [4, 5, 6, 7, 8, 9, 10, 11, 12]) expect(hit(c, 48), `row48 [${c}] 不应遮挡`).toBe(false);
    // 树南侧（玩家在树前面）：即使探针与身体框在屏幕上重叠，树画在角色后面 → 不遮挡
    const south = tileCenter(8, 56);
    expect(ciningTreeCanopyCoverage(ciningActorBodyRect(south), TREE_WEST.probes)).toBeGreaterThan(CINING_TREE_OCCLUSION_COVERAGE);
    expect(hit(8, 56)).toBe(false);
    expect(hit(9, 57)).toBe(false);
    // 远离树
    expect(hit(24, 66)).toBe(false);
    expect(hit(12, 52)).toBe(false);
    // 边缘擦到：[9,49] 覆盖约 23% < 25% 默认不触发；把阈值调到 20% 才触发（证明是阈值判定而不是硬编码格）
    const edge = tileCenter(9, 49);
    const edgeBody = ciningActorBodyRect(edge);
    const edgeCov = ciningTreeCanopyCoverage(edgeBody, TREE_WEST.probes);
    expect(edgeCov).toBeGreaterThan(0.2);
    expect(edgeCov).toBeLessThan(CINING_TREE_OCCLUSION_COVERAGE);
    expect(ciningTreeOccludesActor({ treeBaseY: TREE_WEST.y, actorFeetY: edge.y, actorBody: edgeBody, probes: TREE_WEST.probes })).toBe(false);
    expect(ciningTreeOccludesActor({ treeBaseY: TREE_WEST.y, actorFeetY: edge.y, actorBody: edgeBody, probes: TREE_WEST.probes, coverageThreshold: 0.2 })).toBe(true);
  });

  it('东院枯树（真实探针）：[41..43,53]、[41..43,54]、[42..43,55]、[42,56] 遮挡；南侧/远侧不遮挡', () => {
    const hit = (col: number, row: number) => ciningTreeOccludesActor({
      treeBaseY: TREE_EAST.y, actorFeetY: tileCenter(col, row).y, actorBody: ciningActorBodyRect(tileCenter(col, row)), probes: TREE_EAST.probes,
    });
    for (const [c, r] of [[41, 53], [42, 53], [43, 53], [41, 54], [42, 54], [43, 54], [42, 55], [43, 55], [42, 56]] as const) {
      expect(hit(c, r), `应该遮挡 [${c},${r}]`).toBe(true);
    }
    // 树南侧 row 57（[43,57] 覆盖 62% 但树在角色后面）与更北 row 51/52（探针覆盖不足）
    expect(hit(43, 57)).toBe(false);
    expect(hit(42, 57)).toBe(false);
    expect(hit(42, 52)).toBe(false);
    expect(hit(42, 51)).toBe(false);
    expect(hit(24, 66)).toBe(false);
    expect(hit(36, 53)).toBe(false);
  });

  it('退化输入：空探针 / 零面积身体 / 非正阈值 → false', () => {
    const body = ciningActorBodyRect(tileCenter(8, 50));
    expect(ciningTreeOccludesActor({ treeBaseY: TREE_WEST.y, actorFeetY: 4848, actorBody: body, probes: [] })).toBe(false);
    expect(ciningTreeOccludesActor({ treeBaseY: TREE_WEST.y, actorFeetY: 4848, actorBody: { x: 0, y: 0, w: 0, h: 0 }, probes: TREE_WEST.probes })).toBe(false);
    expect(ciningTreeOccludesActor({ treeBaseY: TREE_WEST.y, actorFeetY: 4848, actorBody: body, probes: TREE_WEST.probes, coverageThreshold: 0 })).toBe(false);
    expect(ciningTreeCanopyCoverage({ x: 0, y: 0, w: 10, h: 10 }, [{ col: 100, row: 100, weight: 1 }])).toBe(0);
    expect(ciningTreeCanopyCoverage({ x: 0, y: 0, w: 10, h: 10 }, [{ col: 0, row: 0, weight: 0 }])).toBe(0);
  });

  it('遮挡系数平滑：淡入 160ms / 淡出 280ms、饱和到精确 0/1、dt 夹 120ms、0/负/NaN 不变', () => {
    expect(CINING_TREE_OCCLUSION_FADE_IN_MS).toBe(160);
    expect(CINING_TREE_OCCLUSION_FADE_OUT_MS).toBe(280);
    expect(ciningOcclusionFade(0, true, 80)).toBeCloseTo(0.5, 6);
    expect(ciningOcclusionFade(0.5, true, 80)).toBe(1);
    expect(ciningOcclusionFade(1, true, 16)).toBe(1);
    // dt 上限 120ms：淡出 120ms → 退 120/280
    expect(ciningOcclusionFade(1, false, 120)).toBeCloseTo(1 - 120 / 280, 6);
    expect(ciningOcclusionFade(0.5, false, 120)).toBeCloseTo(0.5 - 120 / 280, 6);
    expect(ciningOcclusionFade(0, false, 16)).toBe(0);
    // 单帧 dt 上限 120ms：从 1 淡出 1000ms 只退 120/280
    expect(ciningOcclusionFade(1, false, 1000)).toBeCloseTo(1 - 120 / 280, 6);
    expect(ciningOcclusionFade(0.25, true, 0)).toBe(0.25);
    expect(ciningOcclusionFade(0.25, true, -50)).toBe(0.25);
    expect(ciningOcclusionFade(0.25, true, NaN)).toBe(0.25);
    expect(ciningOcclusionFade(7, false, 1)).toBeCloseTo(1 - 1 / 280, 6); // 越界 level 先夹到 1，再退 1/280
    expect(ciningOcclusionFade(0, true, 16, 0, 280)).toBe(1); // 淡入时长 0 → 立即
    expect(ciningOcclusionFade(1, false, 16, 160, 0)).toBe(0); // 淡出时长 0 → 立即
  });

  it('最终 alpha = reveal.alpha × (1 − k×(1−0.4))：不遮挡原样、完全遮挡 ×0.4、unknown(0) 恒为 0', () => {
    expect(CINING_TREE_OCCLUDED_ALPHA).toBe(0.4);
    expect(ciningTreeAlphaWithOcclusion(1, 0)).toBe(1);
    expect(ciningTreeAlphaWithOcclusion(1, 1)).toBeCloseTo(0.4, 6);
    expect(ciningTreeAlphaWithOcclusion(1, 0.5)).toBeCloseTo(0.7, 6);
    // explored 淡出档（1 − CINING_FOG.exploredAlpha = 0.961）是上限：再乘 0.4
    expect(ciningTreeAlphaWithOcclusion(0.961, 1)).toBeCloseTo(0.3844, 6);
    expect(ciningTreeAlphaWithOcclusion(0.961, 0)).toBeCloseTo(0.961, 6);
    // unknown：reveal.alpha = 0 → 不论遮挡系数是多少都隐藏（半透明绝不把未知树显形）
    expect(ciningTreeAlphaWithOcclusion(0, 1)).toBe(0);
    expect(ciningTreeAlphaWithOcclusion(0, 0)).toBe(0);
    // 越界夹取
    expect(ciningTreeAlphaWithOcclusion(3, 1)).toBeCloseTo(0.4, 6);
    expect(ciningTreeAlphaWithOcclusion(1, 9)).toBeCloseTo(0.4, 6);
    expect(ciningTreeAlphaWithOcclusion(1, -2)).toBe(1);
  });
});

// ------------------------------------------------------------------ 假场景驱动真实 CiningGarden

interface FakeImage {
  x: number; y: number; key: string; alpha: number; visible: boolean; depth: number; scale: number;
  originX: number; originY: number; displayW: number; displayH: number; rotation: number; destroyed: boolean;
  setOrigin(x: number, y: number): FakeImage; setDisplaySize(w: number, h: number): FakeImage;
  setDepth(d: number): FakeImage; setAlpha(a: number): FakeImage; setVisible(v: boolean): FakeImage;
  setScale(s: number): FakeImage; setTexture(k: string): FakeImage; setY(y: number): FakeImage;
  setPosition(x: number, y: number): FakeImage; setRotation(r: number): FakeImage; setFrame(f: number): FakeImage;
  setFlipX(v: boolean): FakeImage; destroy(): void;
}

function makeImage(key: string, x: number, y: number): FakeImage {
  const img: FakeImage = {
    x, y, key, alpha: 1, visible: true, depth: 0, scale: 1, originX: 0.5, originY: 0.5, displayW: 0, displayH: 0, rotation: 0, destroyed: false,
    setOrigin(ox, oy) { img.originX = ox; img.originY = oy; return img; },
    setDisplaySize(w, h) { img.displayW = w; img.displayH = h; return img; },
    setDepth(d) { img.depth = d; return img; },
    setAlpha(a) { img.alpha = a; return img; },
    setVisible(v) { img.visible = v; return img; },
    setScale(s) { img.scale = s; return img; },
    setTexture(k) { img.key = k; return img; },
    setY(yy) { img.y = yy; return img; },
    setPosition(xx, yy) { img.x = xx; img.y = yy; return img; },
    setRotation(r) { img.rotation = r; return img; },
    setFrame() { return img; },
    setFlipX() { return img; },
    destroy() { img.destroyed = true; },
  };
  return img;
}

function makeWorld(options: { reduced?: boolean; visible?: string[]; explored?: string[]; feet?: { x: number; y: number } } = {}) {
  const images: FakeImage[] = [];
  const scene = {
    textures: { exists: () => true, get: () => ({ setFilter() {} }) },
    add: {
      image: (x: number, y: number, key: string) => { const i = makeImage(key, x, y); images.push(i); return i; },
      graphics: () => {
        const g = { depth: 0, setDepth() { return g; }, clear() {}, lineStyle() {}, fillStyle() {}, beginPath() {}, moveTo() {}, lineTo() {}, strokePath() {}, fillRect() {}, strokeRect() {}, save() {}, restore() {}, translateCanvas() {}, rotateCanvas() {}, fillEllipse() {}, destroy() {} };
        return g;
      },
    },
  };
  const feet = options.feet ?? { x: 816, y: 4848 }; // [8,50] 海棠树冠正后方
  const ctx = {
    scene,
    state: { lions: [0, 0, 0, 0], westDoor: false, eastDoor: false, westBridge: false, eastBridge: false, northOpen: false, completed: false, hasKey: false, cleared: [], keyDrop: null, explored: [] },
    explored: new Set<string>(options.explored ?? []),
    visible: new Set<string>(options.visible ?? ['8,54', '8,50', '8,49', '8,51', '9,54']),
    reduced: options.reduced === true,
    preview: true,
    visionRevision: 0,
    isWorldPaused: () => false,
    notify() {},
    changed() {},
    player: {
      position: feet,
      display: { displayWidth: CINING_ACTOR_BODY_DEFAULT.width, displayHeight: CINING_ACTOR_BODY_DEFAULT.height, originY: CINING_ACTOR_BODY_DEFAULT.originY },
    },
  };
  return { ctx, images, feet };
}

type GardenDebug = { trees: { id: string; alpha: number; baseAlpha: number; state: string; visible: boolean; occluded: boolean; occlusion: number; silkAlpha: number | null }[]; treeOcclusionPasses: number };
const treeDebug = (garden: CiningGarden, id: 'tree.west' | 'tree.east') =>
  (garden.debug() as GardenDebug).trees.find((t) => t.id === id)!;
const imageOf = (images: FakeImage[], key: string) => images.find((i) => i.key === key);

describe('CiningGarden · 树冠遮挡 → 半透明（假场景驱动真实类）', () => {
  it('玩家在海棠树冠正后方 [8,50]：树与红绸平滑淡到 0.4（每帧收敛、160ms 内线性），离开后回到 1', () => {
    const { ctx, images } = makeWorld();
    const garden = new CiningGarden(ctx as never);
    const tree = imageOf(images, CINING_ASSET_KEYS.map.standees.treeBloom)!;
    const silk = imageOf(images, CINING_MAP_SILK.keys[0])!;
    // 构造后尚未 update：reveal 先按雾三态给出（可见 → alpha 1）
    expect(tree.alpha).toBe(1);
    expect(tree.visible).toBe(true);
    // 真实场景里 updateVision 会推进 revision；这里手动 +1 让「静止闸门」打开一次，红绸拿到 reveal
    ctx.visionRevision = 1;

    // 第 1 帧 dt=80ms：遮挡目标成立，系数 80/160=0.5 → alpha = 1 × (1 − 0.5×0.6) = 0.7
    garden.update(80);
    expect(treeDebug(garden, 'tree.west')).toMatchObject({ occluded: true, occlusion: 0.5, alpha: 0.7, baseAlpha: 1, state: 'visible', visible: true, silkAlpha: 0.7 });
    expect(tree.alpha).toBeCloseTo(0.7, 6);
    expect(silk.alpha).toBeCloseTo(0.7, 6);

    // 第 2 帧 dt=80ms：饱和到 1 → alpha 0.4（树与红绸同步；其它立物不参与）
    garden.update(80);
    expect(treeDebug(garden, 'tree.west')).toMatchObject({ occluded: true, occlusion: 1, alpha: CINING_TREE_OCCLUDED_ALPHA, silkAlpha: CINING_TREE_OCCLUDED_ALPHA });
    expect(tree.alpha).toBeCloseTo(0.4, 6);
    expect(silk.alpha).toBeCloseTo(0.4, 6);
    const hedge = images.find((i) => i.key === CINING_ASSET_KEYS.map.standees.hedgeH);
    if (hedge) expect(hedge.alpha).not.toBeCloseTo(0.4, 3);

    // 原地静止多帧：保持 0.4，不反复抖动
    for (let i = 0; i < 6; i += 1) garden.update(16);
    expect(tree.alpha).toBeCloseTo(0.4, 6);

    // 走到树南侧（树画在角色后面）：遮挡解除，淡出 280ms
    ctx.player.position.x = 1200;
    ctx.player.position.y = 5520; // [12,57]
    garden.update(120);
    const mid = treeDebug(garden, 'tree.west');
    expect(mid.occluded).toBe(false);
    // debug() 读数保留 3 位小数
    expect(mid.occlusion).toBeCloseTo(1 - 120 / 280, 2);
    expect(mid.alpha).toBeCloseTo(ciningTreeAlphaWithOcclusion(1, 1 - 120 / 280), 2);
    expect(mid.silkAlpha).toBeCloseTo(mid.alpha, 3);
    garden.update(120);
    garden.update(120);
    const done = treeDebug(garden, 'tree.west');
    expect(done).toMatchObject({ occluded: false, occlusion: 0, alpha: 1, baseAlpha: 1, silkAlpha: 1 });
    expect(tree.alpha).toBe(1);
    expect(silk.alpha).toBe(1);
  });

  it('静止闸门（同一格内连续走位）：actorCol/actorRow 与 visible/explored 都没变，遮挡仍逐帧更新', () => {
    // [8,49] 同一格内：y=4710（刚进格、只在树梢边缘，覆盖不足）不遮挡；y=4790（身体进入树冠）遮挡。
    const { ctx, images } = makeWorld({ feet: { x: 816, y: 4710 } });
    const garden = new CiningGarden(ctx as never);
    const tree = imageOf(images, CINING_ASSET_KEYS.map.standees.treeBloom)!;
    garden.update(16);
    garden.update(16);
    garden.update(16);
    expect(treeDebug(garden, 'tree.west')).toMatchObject({ occluded: false, occlusion: 0, alpha: 1 });
    const passesBefore = (garden.debug() as GardenDebug).treeOcclusionPasses;

    ctx.player.position.y = 4790; // 仍在 [8,49]：col/row 不变，visible/explored 不变，visionRevision 不变
    garden.update(80);
    garden.update(80);
    expect(treeDebug(garden, 'tree.west')).toMatchObject({ occluded: true, occlusion: 1, alpha: CINING_TREE_OCCLUDED_ALPHA });
    expect(tree.alpha).toBeCloseTo(0.4, 6);
    // 每帧都真的跑了一次遮挡收敛（不是靠跨格才更新）
    expect((garden.debug() as GardenDebug).treeOcclusionPasses).toBeGreaterThan(passesBefore + 1);
  });

  it('雾 unknown：树仍隐藏（visible=false, alpha 0），不因玩家在附近/站在树后而显形；也不会先按半透明画出来', () => {
    // 角色站在未探索的树冠正后方（假场景直接给位置，不经过真实视野）：探针命中角色格会让 reveal 变 visible，
    // 所以 unknown 只可能出现在视野/探针都没点亮的远处——这里验证 unknown 树的贴图/调试读数始终隐藏、alpha 0。
    const { ctx, images } = makeWorld({ visible: [], explored: [], feet: { x: 2400, y: 5568 } });
    const garden = new CiningGarden(ctx as never);
    const tree = imageOf(images, CINING_ASSET_KEYS.map.standees.treeBloom)!;
    for (let i = 0; i < 5; i += 1) garden.update(80);
    const d = treeDebug(garden, 'tree.west');
    expect(d).toMatchObject({ state: 'unknown', visible: false, alpha: 0, baseAlpha: 0, occluded: false, occlusion: 0, silkAlpha: 0 });
    expect(tree.visible).toBe(false);
    expect(tree.alpha).toBe(0);
    // unknown 的 reveal.alpha=0 是硬上限：纯函数乘任何遮挡系数都为 0（半透明绝不把未知树显形）
    expect(ciningTreeAlphaWithOcclusion(d.baseAlpha, 1)).toBe(0);
  });

  it('雾 explored 淡出档是上限：远离角色时保持 reveal alpha；遮挡系数叠乘在 reveal.alpha 上', () => {
    // 只有探索记忆、没有当前视野：树按 explored 淡出（0.961）；角色站远处（nearActor=false）→ 不触发遮挡
    const { ctx, images } = makeWorld({ visible: [], explored: ['8,54'], feet: { x: 2400, y: 5568 } });
    const garden = new CiningGarden(ctx as never);
    const tree = imageOf(images, CINING_ASSET_KEYS.map.standees.treeBloom)!;
    garden.update(80);
    const explored = treeDebug(garden, 'tree.west');
    expect(explored.state).toBe('explored');
    expect(explored.occluded).toBe(false);
    expect(explored.alpha).toBeCloseTo(explored.baseAlpha, 6);
    expect(explored.baseAlpha).toBeLessThan(1);
    // 同一 reveal alpha 下被遮挡时再乘 0.4（纯函数口径；garden 只在 reveal.alpha 上乘遮挡系数）
    expect(ciningTreeAlphaWithOcclusion(explored.baseAlpha, 1)).toBeCloseTo(explored.baseAlpha * 0.4, 6);
    expect(tree.alpha).toBeCloseTo(explored.baseAlpha, 6);
  });

  it('东院枯树同规则：站到 tree.east 北侧树冠下 → tree-bare alpha 0.4；走开恢复 1；西树未被误触发', () => {
    const { ctx, images } = makeWorld({ visible: ['43,56', '42,54', '42,55', '43,55'], feet: { x: 4080, y: 5232 } }); // [42,54]
    const garden = new CiningGarden(ctx as never);
    const bare = imageOf(images, CINING_ASSET_KEYS.map.standees.treeBare)!;
    garden.update(80);
    garden.update(80);
    const east = treeDebug(garden, 'tree.east');
    expect(east).toMatchObject({ occluded: true, occlusion: 1, alpha: CINING_TREE_OCCLUDED_ALPHA, visible: true });
    expect(bare.alpha).toBeCloseTo(0.4, 6);
    // 西树不在角色附近、此假场景也没有它的视野/探索记忆 → unknown 隐藏，不遮挡
    expect(treeDebug(garden, 'tree.west')).toMatchObject({ occluded: false, state: 'unknown', alpha: 0 });
    // 走到枯树南侧 [42,57]（角色在树前）→ 恢复 1
    ctx.player.position.x = 4080;
    ctx.player.position.y = 5520;
    for (let i = 0; i < 4; i += 1) garden.update(120);
    expect(treeDebug(garden, 'tree.east')).toMatchObject({ occluded: false, occlusion: 0, alpha: 1 });
    expect(bare.alpha).toBe(1);
  });

  it('reduced（减弱动效）：遮挡半透明照常生效（不是动效，属于可读性）', () => {
    const { ctx, images } = makeWorld({ reduced: true });
    const garden = new CiningGarden(ctx as never);
    const tree = imageOf(images, CINING_ASSET_KEYS.map.standees.treeBloom)!;
    garden.update(120);
    garden.update(120);
    expect(treeDebug(garden, 'tree.west')).toMatchObject({ occluded: true, alpha: 0.4 });
    expect(tree.alpha).toBeCloseTo(0.4, 6);
  });
});

describe('cining-tree-occlusion · 场景接线护栏（源码级）', () => {
  it('garden 引入纯模块；update() 在 isWorldPaused 早退之前调用 syncTreeOcclusion；只在两株海棠上接线', () => {
    expect(GARDEN_CODE).toMatch(/from '\.\.\/\.\.\/\.\.\/world\/cining-tree-occlusion'/);
    expect(GARDEN_CODE).toContain('this.syncTreeOcclusion(dt)');
    const idxSync = GARDEN_CODE.indexOf('this.syncTreeOcclusion(dt)');
    const idxPaused = GARDEN_CODE.indexOf('if (this.ctx.isWorldPaused?.()) return;');
    expect(idxSync).toBeGreaterThan(0);
    expect(idxPaused).toBeGreaterThan(idxSync);
    // 慈宁宫配置把 CINING_MAP_TREES 交给唯一实现；实现按 meta.x/y 对位（两株），红绸挂到同一棵树冠上跟随
    expect(GARDEN_WRAPPER_SRC).toContain('trees: CINING_MAP_TREES');
    expect(GARDEN_CODE).toContain('.find((t) => t.x === meta.x && t.y === meta.y)');
    expect(GARDEN_CODE).toContain('canopy.silk = silk');
    // 判定走纯函数 + 预计算探针（不读像素、不新建 Canvas/纹理）
    expect(GARDEN_CODE).toContain('ciningTreeOccludesActor({');
    expect(GARDEN_CODE).toContain('probes: standee.meta.probes');
    expect(GARDEN_CODE).not.toMatch(/getImageData|readPixels|snapshotPixel|canvas\.getContext/);
  });

  it('syncTreeOcclusion 不读静止闸门字段（visionRevision/explored/actorCol/actorRow），静止时只在变化时 setAlpha', () => {
    const start = GARDEN_CODE.indexOf('private syncTreeOcclusion(dtMs: number): void {');
    expect(start).toBeGreaterThan(0);
    const end = GARDEN_CODE.indexOf('private refreshSilhouettes(', start);
    expect(end).toBeGreaterThan(start);
    const body = GARDEN_CODE.slice(start, end);
    expect(body).not.toMatch(/standeeVisionRevision|standeeActorCol|standeeActorRow|standeeExploredSize|standeeExploredRef/);
    expect(body).toContain('if (alpha !== canopy.appliedAlpha)');
    expect(body).toContain('if (silkAlpha !== canopy.appliedSilkAlpha)');
    expect(body).toContain('ciningOcclusionFade(canopy.occlusion, target, dtMs)');
    expect(body).toContain('ciningTreeAlphaWithOcclusion(reveal.alpha, canopy.occlusion)');
    // unknown / reveal 不可见时：既不判遮挡目标，也会把 alpha 压成 0（不改变雾三态显隐）
    expect(body).toContain('const visible = reveal?.visible === true;');
    expect(body).toContain('const target = visible && pos !== undefined && body !== null && ciningTreeOccludesActor({');
    expect(body).toContain('const alpha = visible && reveal ? ciningTreeAlphaWithOcclusion(reveal.alpha, canopy.occlusion) : 0;');
  });

  it('debug() 暴露两株树的遮挡读数；destroy() 清空树冠状态（场景实例复用不残留）', () => {
    expect(GARDEN_CODE).toContain('treeOcclusionPasses');
    expect(GARDEN_SRC).toMatch(/trees: this\.treeCanopies\.map/);
    expect(GARDEN_CODE).toMatch(/this\.treeCanopies\.length = 0/);
    // 只有 CINING_MAP_TREES 里登记的两株树进入遮挡系统（不会把牡丹/叠石/绿篱也变半透明）
    expect(CINING_MAP_TREES.map((t) => t.id).sort()).toEqual(['tree.east', 'tree.west']);
  });
});
