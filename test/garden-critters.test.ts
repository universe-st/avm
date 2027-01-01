import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/ui/pixel', () => ({ setPixelTextures: vi.fn() }));
vi.mock('phaser', () => ({ default: { BlendModes: { ADD: 1 }, Textures: { FilterMode: { LINEAR: 1 } } } }));

import {
  CINING_CRITTER_ANCHORS,
  CINING_GARDEN_DEF,
  CiningGarden,
} from '../src/world/cining-garden';
import {
  KUNNING_CRITTER_ANCHORS,
  KUNNING_GARDEN_DEF,
  KUNNING_LANTERN_HALO_PEAK_ALPHA,
  KUNNING_LANTERN_HALO_TEXTURE,
  ensureKunningLanternHaloTexture,
} from '../src/world/kunning-garden';
import {
  GARDEN_LANTERN_HALO_PEAK_ALPHA,
  GARDEN_LANTERN_HALO_TEXTURE,
  ensureGardenLanternHaloTexture,
} from '../src/world/lantern-halo';
import { CINING_MAP_STANDEES, CINING_MAP_TILE } from '../src/world/cining-map.gen';
import { CINING_FOG } from '../src/world/cining-fog';
import { ciningPropDepth } from '../src/world/cining-garden-reveal';
import {
  GARDEN_BEE_COLORS,
  GARDEN_BUTTERFLY_PALETTE,
  GARDEN_CRITTER_FOG_ALPHA,
  GARDEN_CRITTER_MAX_TOTAL,
  GARDEN_CRITTER_RULES,
  FieldGarden,
  drawGardenCritter,
  gardenCritterPlan,
  gardenCritterPose,
  type FieldGardenContext,
  type FieldGardenCritterDef,
  type FieldGardenCrittersDef,
  type FieldGardenDef,
  type GardenCritterAnchor,
  type GardenCritterGraphics,
} from '../src/explore/features/garden';

/** 数一数每次绘制发了多少条 Graphics 指令/多少个椭圆（每只每帧 ≤6 个椭圆是性能契约）。 */
function countingGraphics() {
  const fillStyles: Array<{ color: number; alpha: number }> = [];
  const ellipses: Array<{ x: number; y: number; w: number; h: number }> = [];
  const g: GardenCritterGraphics & {
    fillStyles: typeof fillStyles;
    ellipses: typeof ellipses;
    reset(): void;
  } = {
    fillStyles,
    ellipses,
    reset() { fillStyles.length = 0; ellipses.length = 0; },
    fillStyle(color, alpha) { fillStyles.push({ color, alpha }); return g; },
    fillEllipse(x, y, w, h) { ellipses.push({ x, y, w, h }); return g; },
  };
  return g;
}

const itemsOf = (def: FieldGardenDef): readonly FieldGardenCritterDef[] => def.critters?.items ?? [];

describe('花坛上空动态氛围 · 两宫静态配置', () => {
  it('两图都有 critters：6 蝴蝶 + 4 蜜蜂 = 10 只，不低于下限、不超过每图 10 只上限', () => {
    for (const def of [KUNNING_GARDEN_DEF, CINING_GARDEN_DEF]) {
      const critters = def.critters;
      expect(critters).toBeTruthy();
      const items = critters!.items;
      const butterflies = items.filter((c) => c.kind === 'butterfly');
      const bees = items.filter((c) => c.kind === 'bee');
      expect(butterflies.length).toBeGreaterThanOrEqual(5);
      expect(butterflies.length).toBeLessThanOrEqual(6);
      expect(bees.length).toBeGreaterThanOrEqual(3);
      expect(bees.length).toBeLessThanOrEqual(4);
      expect(items.length).toBeLessThanOrEqual(GARDEN_CRITTER_MAX_TOTAL);
      expect(items.length).toBe(10);
      expect(butterflies.length).toBe(6);
      expect(bees.length).toBe(4);
      // 纯表现：不新增贴图/资源 key，构建期固定种子，reduced 整层跳过。
      expect(critters!.skipWhenReduced).toBe(true);
      expect(critters!.fogReveal === true || critters!.fogReveal === false).toBe(true);
      expect(typeof critters!.seed).toBe('number');
      expect(critters!.depth).toBeLessThan(500); // 白雾层(LAYERS.fog=500)之下：慈宁整层雾遮罩有效
      expect(def.runtime.onBuild?.drawCritters).toBe(true);
    }
  });

  it('雾态口径静态差异：坤宁 fogReveal=true（逐只按格收敛），慈宁 fogReveal=false（整层白雾遮罩）', () => {
    expect(KUNNING_GARDEN_DEF.critters!.fogReveal).toBe(true);
    expect(CINING_GARDEN_DEF.critters!.fogReveal).toBe(false);
    // 慈宁与 drifting 落瓣同深度带（落瓣 ripples=101 < 飞虫 101.5 < 锦鲤 koi=102）。
    expect(CINING_GARDEN_DEF.critters!.depth).toBeGreaterThan(CINING_GARDEN_DEF.petals!.depth);
    expect(CINING_GARDEN_DEF.critters!.depth).toBeLessThan(102);
  });

  it('锚点落在给定花坛/花圃附近（蝴蝶/蜜蜂顺序与锚点一一对应，抖动不越出 0.3 格）', () => {
    const check = (anchors: readonly GardenCritterAnchor[], def: FieldGardenDef) => {
      const items = itemsOf(def);
      expect(items.length).toBe(anchors.length);
      anchors.forEach((anchor, i) => {
        const critter = items[i]!;
        expect(critter.kind).toBe(anchor.kind);
        // 世界像素 = 格坐标 × 96（CINING_MAP_TILE / KUNNING_MAP_TILE 均为 96）。
        expect(Math.abs(critter.x - anchor.col * 96)).toBeLessThanOrEqual(96 * 0.3);
        expect(Math.abs(critter.y - anchor.row * 96)).toBeLessThanOrEqual(96 * 0.3);
      });
    };
    check(KUNNING_CRITTER_ANCHORS, KUNNING_GARDEN_DEF);
    check(CINING_CRITTER_ANCHORS, CINING_GARDEN_DEF);
    // 坤宁宫 10 块花圃；慈宁宫南夹道两花坛 / 南露台 / 南岸 / 池畔 / 北庭。
    expect(KUNNING_CRITTER_ANCHORS).toHaveLength(10);
    expect(CINING_CRITTER_ANCHORS).toHaveLength(10);
    expect(KUNNING_CRITTER_ANCHORS.filter((a) => a.kind === 'butterfly')).toHaveLength(6);
    expect(KUNNING_CRITTER_ANCHORS.filter((a) => a.kind === 'bee')).toHaveLength(4);
    expect(CINING_CRITTER_ANCHORS.filter((a) => a.kind === 'butterfly')).toHaveLength(6);
    expect(CINING_CRITTER_ANCHORS.filter((a) => a.kind === 'bee')).toHaveLength(4);
  });

  it('固定种子确定性：同 seed 同结果、不同 seed 不同；配置用 96px 格换算世界坐标', () => {
    const a = itemsOf(KUNNING_GARDEN_DEF);
    const b = itemsOf(CINING_GARDEN_DEF);
    expect(a).not.toEqual(b);
    // 重新按同 seed 规划与配置内嵌的参数完全一致（构建期一次生成，运行期不重建）。
    expect(gardenCritterPlan(KUNNING_CRITTER_ANCHORS, 96, KUNNING_GARDEN_DEF.critters!.seed!)).toEqual(a);
    expect(gardenCritterPlan(CINING_CRITTER_ANCHORS, 96, CINING_GARDEN_DEF.critters!.seed!)).toEqual(b);
    expect(gardenCritterPlan(KUNNING_CRITTER_ANCHORS, 96, 1)).not.toEqual(gardenCritterPlan(KUNNING_CRITTER_ANCHORS, 96, 2));
  });
});

describe('花坛上空动态氛围 · 运动学（纯函数）', () => {
  const allCritters = [...itemsOf(KUNNING_GARDEN_DEF), ...itemsOf(CINING_GARDEN_DEF)];

  it('同 t 同结果、不同 t 在动；写入复用 out 对象不每帧分配', () => {
    for (const critter of allCritters) {
      const p1 = gardenCritterPose(critter, 1234.5);
      const p2 = gardenCritterPose(critter, 1234.5);
      expect(p2).toEqual(p1);
      const later = gardenCritterPose(critter, 2234.5);
      expect(later.x !== p1.x || later.y !== p1.y).toBe(true);
      const out = { x: 0, y: 0, flap: 0, heading: 1 };
      expect(gardenCritterPose(critter, 777, out)).toBe(out);
      expect(Number.isFinite(out.x) && Number.isFinite(out.y)).toBe(true);
      expect(out.flap).toBeGreaterThanOrEqual(0);
      expect(out.flap).toBeLessThanOrEqual(1);
      expect([1, -1]).toContain(out.heading);
    }
  });

  it('幅度范围：蝴蝶在锚点 1–2 格内缓慢游走；蜜蜂绕锚点 30–50px 小半径更快飞绕', () => {
    const B = GARDEN_CRITTER_RULES.butterfly;
    const E = GARDEN_CRITTER_RULES.bee;
    for (const critter of allCritters) {
      for (let t = 0; t <= 20000; t += 137) {
        const pose = gardenCritterPose(critter, t);
        expect(Math.abs(pose.x - critter.x)).toBeLessThanOrEqual(critter.radiusX + 1e-6);
        expect(Math.abs(pose.y - critter.y)).toBeLessThanOrEqual(critter.radiusY + critter.bobAmp + 1e-6);
        expect(pose.flap).toBeGreaterThanOrEqual(0);
        expect(pose.flap).toBeLessThanOrEqual(1);
      }
      if (critter.kind === 'butterfly') {
        expect(critter.radiusX).toBeGreaterThanOrEqual(B.radiusXMin);
        expect(critter.radiusX).toBeLessThanOrEqual(B.radiusXMax);
        expect(critter.radiusY).toBeGreaterThanOrEqual(B.radiusYMin);
        expect(critter.radiusY).toBeLessThanOrEqual(B.radiusYMax);
        // 1–2 格范围（≤ 1 格半幅，整条轨迹跨度 ≈1 格，加起伏不越 2 格）。
        expect(critter.radiusX).toBeLessThanOrEqual(96);
        expect(critter.radiusY + critter.bobAmp).toBeLessThanOrEqual(96);
        expect(critter.flapSpeed).toBeLessThanOrEqual(B.flapMax);
      } else {
        expect(critter.radiusX).toBeGreaterThanOrEqual(30);
        expect(critter.radiusX).toBeLessThanOrEqual(50);
        expect(critter.radiusY).toBeGreaterThanOrEqual(30);
        expect(critter.radiusY).toBeLessThanOrEqual(50);
        expect(critter.driftSpeed).toBeGreaterThanOrEqual(E.driftMin);
        expect(critter.flapSpeed).toBeGreaterThanOrEqual(E.flapMin);
      }
    }
    // 蜜蜂轨迹/扇翅频率显著快于蝴蝶（蝴蝶慢漂、蜜蜂高频）。
    for (const b of allCritters.filter((c) => c.kind === 'butterfly')) {
      for (const e of allCritters.filter((c) => c.kind === 'bee')) {
        expect(b.driftSpeed).toBeLessThan(e.driftSpeed);
        expect(b.flapSpeed).toBeLessThan(e.flapSpeed);
      }
    }
  });

  it('蝴蝶低饱和翅色来自调色板（RGB 通道极差 ≤70），蜜蜂黄身+深色条纹', () => {
    const palette = new Set(GARDEN_BUTTERFLY_PALETTE.map((p) => p.color));
    for (const critter of allCritters) {
      if (critter.kind === 'butterfly') {
        expect(palette.has(critter.color)).toBe(true);
        const r = (critter.color >> 16) & 0xff;
        const g = (critter.color >> 8) & 0xff;
        const b = critter.color & 0xff;
        expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(70);
      } else {
        expect(critter.color).toBe(GARDEN_BEE_COLORS.body);
        expect(critter.accent).toBe(GARDEN_BEE_COLORS.stripe);
      }
    }
  });

  it('绘制约束：每只每帧最多 6 个椭圆（实际 5），alpha 随雾态传入，纯 Graphics 无贴图 key', () => {
    const g = countingGraphics();
    for (const critter of allCritters) {
      g.reset();
      const pose = gardenCritterPose(critter, 900);
      drawGardenCritter(g, critter, pose, 0.45);
      expect(g.ellipses.length).toBeGreaterThan(0);
      expect(g.ellipses.length).toBeLessThanOrEqual(6);
      expect(g.fillStyles.length).toBeGreaterThan(0);
      expect(g.fillStyles.every((s) => s.alpha > 0 && s.alpha <= 0.45 + 1e-9)).toBe(true);
    }
    const strip = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const src = strip(readFileSync('src/explore/features/garden/critters.ts', 'utf8'));
    expect(src).not.toContain('Math.random');
    const field = strip(readFileSync('src/explore/features/garden/field-garden.ts', 'utf8'));
    expect(field).not.toContain('Math.random');
    // 飞虫绘制入口挂在落瓣/水纹同一节拍（fxIntervalMs）里，而不是每帧独立清画。
    expect(field).toContain('this.drawCritters();');
  });
});

// ------------------------------------------------------------------ 假场景：FieldGarden 节流/reduced/雾态

interface FakeGraphics {
  depth: number;
  destroyed: boolean;
  clears: number;
  fillStyles: Array<{ color: number; alpha: number }>;
  ellipses: number;
  setDepth(d: number): FakeGraphics;
  clear(): void;
  lineStyle(...args: unknown[]): FakeGraphics;
  fillStyle(color: number, alpha: number): FakeGraphics;
  beginPath(): FakeGraphics;
  moveTo(...args: unknown[]): FakeGraphics;
  lineTo(...args: unknown[]): FakeGraphics;
  strokePath(): FakeGraphics;
  strokeRect(...args: unknown[]): FakeGraphics;
  fillRect(...args: unknown[]): FakeGraphics;
  strokeEllipse(...args: unknown[]): FakeGraphics;
  fillEllipse(...args: unknown[]): FakeGraphics;
  save(): FakeGraphics;
  restore(): FakeGraphics;
  translateCanvas(...args: unknown[]): FakeGraphics;
  rotateCanvas(...args: unknown[]): FakeGraphics;
  destroy(): void;
}

function makeGraphics(): FakeGraphics {
  const g: FakeGraphics = {
    depth: 0,
    destroyed: false,
    clears: 0,
    fillStyles: [],
    ellipses: 0,
    setDepth(d) { g.depth = d; return g; },
    clear() { g.clears += 1; g.fillStyles.length = 0; g.ellipses = 0; },
    lineStyle() { return g; },
    fillStyle(color, alpha) { g.fillStyles.push({ color, alpha }); return g; },
    beginPath() { return g; },
    moveTo() { return g; },
    lineTo() { return g; },
    strokePath() { return g; },
    strokeRect() { return g; },
    fillRect() { return g; },
    strokeEllipse() { return g; },
    fillEllipse() { g.ellipses += 1; return g; },
    save() { return g; },
    restore() { return g; },
    translateCanvas() { return g; },
    rotateCanvas() { return g; },
    destroy() { g.destroyed = true; },
  };
  return g;
}

function makeFieldWorld(options: { reduced?: boolean } = {}) {
  const graphics: FakeGraphics[] = [];
  const scene = {
    textures: { exists: () => false, get: () => ({}) },
    add: {
      graphics: () => {
        const g = makeGraphics();
        graphics.push(g);
        return g;
      },
      image: () => { throw new Error('critters 不得创建贴图 Image'); },
    },
  };
  const ctx: FieldGardenContext & { visible: Set<string>; explored: Set<string>; visionRevision: number } = {
    scene: scene as unknown as FieldGardenContext['scene'],
    visible: new Set<string>(),
    explored: new Set<string>(),
    visionRevision: 0,
    reduced: options.reduced === true,
    isWorldPaused: () => false,
  };
  return { ctx, graphics };
}

function makeCritterDef(fogReveal: boolean): FieldGardenDef {
  const critters: FieldGardenCrittersDef = {
    depth: 6,
    items: gardenCritterPlanFixture(),
    skipWhenReduced: true,
    fogReveal,
    seed: 7,
  };
  return {
    runtime: {
      tileSize: 96,
      cols: 60,
      rows: 60,
      mapHeight: 60 * 96,
      dt: { fallbackMs: 0, maxMs: 120 },
      prePauseSync: [],
      onBuild: { drawCritters: true },
      animateFx: true,
      fxIntervalMs: 50,
      fxAccumulate: 'reset',
    },
    terrain: { blocks: [] },
    critters,
  };
}

let planFixture: readonly FieldGardenCritterDef[] | null = null;
function gardenCritterPlanFixture(): readonly FieldGardenCritterDef[] {
  if (!planFixture) {
    // 单只蝴蝶 + 单只蜜蜂，锚点都在 (10,10) 格内：便于精确验证雾态/节流。
    const anchors: GardenCritterAnchor[] = [
      { kind: 'butterfly', col: 10.5, row: 10.5 },
      { kind: 'bee', col: 10.5, row: 10.5 },
    ];
    planFixture = gardenCritterPlan(anchors, 96, 99);
  }
  return planFixture;
}

describe('花坛上空动态氛围 · FieldGarden 生命周期/节流/雾态', () => {
  it('非 reduced 构建一次 Graphics 并首帧绘制；debug().critters 可数；destroy 清理', () => {
    const { ctx, graphics } = makeFieldWorld();
    const garden = new FieldGarden(ctx, makeCritterDef(false));
    expect(graphics).toHaveLength(1);
    expect(graphics[0]!.depth).toBe(6);
    expect(graphics[0]!.ellipses).toBeGreaterThan(0); // 首帧已画
    expect(garden.debug().critters).toBe(2);
    garden.destroy();
    expect(graphics[0]!.destroyed).toBe(true);
    expect(garden.debug().critters).toBe(0);
    const before = graphics[0]!.clears;
    garden.update(200);
    expect(graphics[0]!.clears).toBe(before); // destroy 后不再重绘
  });

  it('按 fxIntervalMs 节流重绘（复用落瓣/水纹节拍，不每帧 clear），暂停不推进', () => {
    const { ctx, graphics } = makeFieldWorld();
    const garden = new FieldGarden(ctx, makeCritterDef(false));
    const g = graphics[0]!;
    const startClears = g.clears;
    let paused = false;
    (ctx as { isWorldPaused?: () => boolean }).isWorldPaused = () => paused;
    // 60fps × 10 帧 = 166ms：50ms 一档 → 2–3 次重绘（不是 10 次）。
    for (let i = 0; i < 10; i += 1) garden.update(16.67);
    const redraws = g.clears - startClears;
    expect(redraws).toBeGreaterThanOrEqual(2);
    expect(redraws).toBeLessThanOrEqual(4);
    paused = true;
    const pausedClears = g.clears;
    for (let i = 0; i < 10; i += 1) garden.update(60);
    expect(g.clears).toBe(pausedClears); // 暂停：不重绘、时间不推进
    garden.destroy();
  });

  it('reduced + skipWhenReduced：不建 Graphics、不绘制、不推进，critters 读数为 0', () => {
    const { ctx, graphics } = makeFieldWorld({ reduced: true });
    const garden = new FieldGarden(ctx, makeCritterDef(false));
    expect(graphics).toHaveLength(0);
    expect(garden.debug().critters).toBe(0);
    for (let i = 0; i < 8; i += 1) garden.update(60);
    expect(graphics).toHaveLength(0);
    garden.destroy();
  });

  it('fogReveal=true（坤宁口径）：unknown 不画；explored 用 0.45；visible 用 0.9', () => {
    const def = makeCritterDef(true);
    const items = def.critters!.items;
    // 锚点格：蝴蝶/蜜蜂都随 t 移动，但轨迹半幅 ≤1 格，先用锚点所在格附近探索；直接遍历所有覆盖格。
    const cells = new Set<string>();
    for (const critter of items) {
      for (let t = 0; t <= 30000; t += 500) {
        const p = gardenCritterPose(critter, t);
        cells.add(`${Math.floor(p.x / 96)},${Math.floor(p.y / 96)}`);
      }
    }
    const { ctx, graphics } = makeFieldWorld();
    const garden = new FieldGarden(ctx, def);
    expect(graphics[0]!.ellipses).toBe(0); // unknown：不画
    for (const cell of cells) ctx.explored.add(cell);
    ctx.visionRevision += 1;
    garden.update(60);
    const exploredAlphas = graphics[0]!.fillStyles.map((s) => s.alpha);
    expect(graphics[0]!.ellipses).toBeGreaterThan(0);
    expect(Math.max(...exploredAlphas)).toBeLessThanOrEqual(GARDEN_CRITTER_FOG_ALPHA.explored + 1e-9);
    for (const cell of cells) ctx.visible.add(cell);
    ctx.visionRevision += 1;
    garden.update(60);
    const visibleAlphas = graphics[0]!.fillStyles.map((s) => s.alpha);
    expect(Math.max(...visibleAlphas)).toBeGreaterThan(GARDEN_CRITTER_FOG_ALPHA.explored);
    expect(Math.max(...visibleAlphas)).toBeLessThanOrEqual(GARDEN_CRITTER_FOG_ALPHA.visible + 1e-9);
    // explored(0.45) 明显低于 visible(0.9)：两者都受 0.9 封顶映射。
    expect(GARDEN_CRITTER_FOG_ALPHA.explored / GARDEN_CRITTER_FOG_ALPHA.visible).toBeCloseTo(0.5, 5);
    garden.destroy();
  });

  it('fogReveal=false（慈宁口径）：不逐只判雾，整层白雾遮罩下照常绘制', () => {
    const { ctx, graphics } = makeFieldWorld();
    const garden = new FieldGarden(ctx, makeCritterDef(false));
    expect(graphics[0]!.ellipses).toBeGreaterThan(0);
    // 白色雾层盖在飞虫之上（depth < LAYERS.fog=500）。
    expect(graphics[0]!.depth).toBeLessThan(500);
    garden.destroy();
  });

  it('视口裁剪：相机视野外不画，视野内才画（带 160px 缓冲）', () => {
    const { ctx, graphics } = makeFieldWorld();
    const cam = { worldView: { x: 5000, y: 5000, width: 400, height: 800 } };
    (ctx.scene as unknown as { cameras?: { main: typeof cam } }).cameras = { main: cam };
    const garden = new FieldGarden(ctx, makeCritterDef(false));
    expect(graphics[0]!.ellipses).toBe(0);
    cam.worldView.x = 900;
    cam.worldView.y = 900;
    garden.update(60);
    expect(graphics[0]!.ellipses).toBeGreaterThan(0);
    garden.destroy();
  });
});

// ------------------------------------------------------------------ 慈宁石灯复用坤宁光晕

describe('慈宁宫石灯复用坤宁宫同款呼吸光晕', () => {
  it('慈宁 standees.lantern 与坤宁同款参数（12 座 lantern 的 glowY 全部有限）', () => {
    const cining = CINING_GARDEN_DEF.standees?.lantern;
    const kunning = KUNNING_GARDEN_DEF.standees?.lantern;
    expect(cining).toBeTruthy();
    expect(kunning).toBeTruthy();
    expect(cining!.standeeName).toBe('lantern');
    expect(cining!.texture).toBe(GARDEN_LANTERN_HALO_TEXTURE);
    expect(cining!.texture).toBe(KUNNING_LANTERN_HALO_TEXTURE);
    expect(cining!.ensureTexture).toBe(ensureGardenLanternHaloTexture);
    expect(cining!.ensureTexture).toBe(ensureKunningLanternHaloTexture);
    expect(cining!.glowY).toBeTypeOf('function');
    expect(cining!.widthScale).toBe(3.2);
    expect(cining!.heightScale).toBe(2.8);
    expect(cining!.blendMode).toBe(1); // Phaser.BlendModes.ADD
    expect(cining!.depthOffset).toBe(-1);
    // 与坤宁完全同款：参数逐项一致（坤宁现状不变）。
    expect(cining!.standeeName).toBe(kunning!.standeeName);
    expect(cining!.texture).toBe(kunning!.texture);
    expect(cining!.widthScale).toBe(kunning!.widthScale);
    expect(cining!.heightScale).toBe(kunning!.heightScale);
    expect(cining!.blendMode).toBe(kunning!.blendMode);
    expect(cining!.depthOffset).toBe(kunning!.depthOffset);
    expect(cining!.ensureTexture).toBe(kunning!.ensureTexture);

    const lanterns = CINING_MAP_STANDEES.filter((s) => s.name === 'lantern');
    expect(lanterns).toHaveLength(12);
    for (const meta of lanterns) {
      const glowY = cining!.glowY({ ...meta });
      expect(Number.isFinite(glowY)).toBe(true);
      expect(glowY).toBeCloseTo(meta.y - meta.h * 0.66, 6);
    }
  });

  it('坤宁旧导出仍可用：纹理名/峰值 alpha/ensure 函数保留，并与共享模块同值同引用', () => {
    expect(KUNNING_LANTERN_HALO_TEXTURE).toBe(GARDEN_LANTERN_HALO_TEXTURE);
    expect(KUNNING_LANTERN_HALO_TEXTURE).toBe('kunning.garden.lantern.halo');
    expect(KUNNING_LANTERN_HALO_PEAK_ALPHA).toBe(GARDEN_LANTERN_HALO_PEAK_ALPHA);
    expect(KUNNING_LANTERN_HALO_PEAK_ALPHA).toBe(0.26);
    expect(typeof ensureKunningLanternHaloTexture).toBe('function');
    expect(ensureKunningLanternHaloTexture).toBe(ensureGardenLanternHaloTexture);
    // 假场景（无 createCanvas）幂等返回纹理 key，不抛错。
    const scene = { textures: { exists: () => false } } as never;
    expect(ensureGardenLanternHaloTexture(scene)).toBe(GARDEN_LANTERN_HALO_TEXTURE);
  });

  it('运行期：慈宁 12 座石灯各建 1 个光晕，初始随白雾隐藏、explored 淡出、visible 足额，depth = 立物深度 -1', () => {
    const images: Array<{
      x: number; y: number; key: string; alpha: number; visible: boolean; depth: number;
      displayW: number; displayH: number; destroyed: boolean;
      setOrigin(x: number, y: number): unknown; setDisplaySize(w: number, h: number): unknown;
      setDepth(d: number): unknown; setAlpha(a: number): unknown; setVisible(v: boolean): unknown;
      setFlipX(v: boolean): unknown; setPosition(x: number, y: number): unknown;
      setRotation(r: number): unknown; setFrame(f: number): unknown; setTexture(k: string): unknown;
      setScale(s: number): unknown;
      destroy(): void;
    }> = [];
    const scene = {
      textures: {
        exists: () => true,
        get: () => ({ setFilter() {}, has: () => false, add() {} }),
      },
      add: {
        image: (x: number, y: number, key: string) => {
          const img = {
            x, y, key, alpha: 1, visible: true, depth: 0, displayW: 0, displayH: 0, destroyed: false,
            setOrigin() { return img; },
            setDisplaySize(w: number, h: number) { img.displayW = w; img.displayH = h; return img; },
            setDepth(d: number) { img.depth = d; return img; },
            setAlpha(a: number) { img.alpha = a; return img; },
            setVisible(v: boolean) { img.visible = v; return img; },
            setFlipX() { return img; },
            setPosition(xx: number, yy: number) { img.x = xx; img.y = yy; return img; },
            setRotation() { return img; },
            setFrame() { return img; },
            setTexture(k: string) { img.key = k; return img; },
            setScale() { return img; },
            destroy() { img.destroyed = true; },
          };
          images.push(img);
          return img;
        },
        graphics: () => {
          const g = makeGraphics();
          return g;
        },
      },
    };
    const ctx = {
      scene,
      visible: new Set<string>(),
      explored: new Set<string>(),
      visionRevision: 0,
      player: { position: { x: 24.5 * CINING_MAP_TILE, y: 66.5 * CINING_MAP_TILE } },
      reduced: false,
      isWorldPaused: () => false,
    };
    const garden = new CiningGarden(ctx as never);
    const halos = images.filter((i) => i.key === GARDEN_LANTERN_HALO_TEXTURE);
    const lanterns = CINING_MAP_STANDEES.filter((s) => s.name === 'lantern');
    expect(halos).toHaveLength(12);
    expect(lanterns).toHaveLength(12);
    for (const meta of lanterns) {
      const halo = halos.find((h) => h.x === meta.x && Math.abs(h.y - (meta.y - meta.h * 0.66)) < 1e-6);
      expect(halo, `缺少石灯光晕 ${meta.x},${meta.y}`).toBeTruthy();
      expect(halo!.visible).toBe(false); // 未知雾态：随灯体隐藏
      expect(halo!.alpha).toBe(0);
      expect(halo!.displayW).toBe(meta.w * 3.2);
      expect(halo!.displayH).toBe(meta.w * 2.8);
      expect(halo!.depth).toBe(ciningPropDepth(meta.y) - 1);
    }
    // 已探索但不在当前视野：光晕随灯体同 reveal.alpha 淡出 1 - exploredAlpha。
    ctx.explored.add('38,61');
    ctx.visionRevision += 1;
    garden.update(16);
    const top = halos.find((h) => h.x === 3696 && h.y === 5972 - 140 * 0.66)!;
    expect(top.visible).toBe(true);
    expect(top.alpha).toBeCloseTo(1 - CINING_FOG.exploredAlpha, 5);
    // 当前视野内：足额 alpha 1。
    ctx.visible.add('38,62');
    ctx.visionRevision += 1;
    garden.update(16);
    expect(top.visible).toBe(true);
    expect(top.alpha).toBe(1);
    garden.destroy();
  });
});
