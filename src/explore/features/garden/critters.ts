import type {
  FieldGardenCritterDef,
  FieldGardenCritterKind,
} from './garden-types';

/**
 * 花坛上空的环境小飞虫（蝴蝶 / 蜜蜂）——纯逻辑模块（无 Phaser 依赖，可单测）。
 *
 * 为什么单独放一个纯模块：
 * - 运动学是纯函数 `gardenCritterPose(critter, tMs)`：同 t 同结果，暂停/减弱动效不推进，
 *   不会每帧 `Math.random`（重进地图、预览、回放画面完全一致）；
 * - 规划 `gardenCritterPlan()` 用固定种子一次性生成相位/颜色/半径（每图 ≤10 只），
 *   运行期只遍历既有的只读数组，不重建粒子数组；
 * - 绘制 `drawGardenCritter()` 只发 `fillStyle + fillEllipse`：每只每帧最多 5 个椭圆
 *   （蝴蝶 2 大翅 + 2 小下翅 + 身体；蜜蜂 2 翅 + 黄身 + 黑纹 + 头），不建贴图/资源 key。
 *
 * 视觉口径（与两宫美术一致）：
 * - 蝴蝶：低饱和翅色（粉白 / 淡黄 / 浅蓝 / 杏色 / 淡绿白），双翅以 `sin` 开合——
 *   左右翅椭圆宽度随 flap 收缩；沿 Lissajous 轨迹在花坛上方 1–2 格内缓慢游走并轻微上下起伏；
 * - 蜜蜂：更小、更快，绕锚点 30–50px 小半径飞绕；黄身 + 一条深色纹 + 深色小头 + 高频小叶翅。
 */

/** 每图总数量上限（性能约束：≤10 只；两宫各 6 蝴蝶 + 4 蜜蜂 = 10）。 */
export const GARDEN_CRITTER_MAX_TOTAL = 10;

/** 雾态显隐 alpha（与 `drawPetals` 的 ambient 分支同口径：visible 0.9 / explored 0.45 / unknown 不画）。 */
export const GARDEN_CRITTER_FOG_ALPHA = {
  visible: 0.9,
  explored: 0.45,
} as const;

/** 蝴蝶低饱和调色板：粉白 / 淡黄 / 浅蓝 / 杏色 / 淡绿白（主色 + 下翅/身体辅色成对）。 */
export const GARDEN_BUTTERFLY_PALETTE: readonly { readonly color: number; readonly accent: number }[] = [
  { color: 0xf5d9e1, accent: 0xe8bcc9 }, // 粉白
  { color: 0xf3e7b4, accent: 0xe6d596 }, // 淡黄
  { color: 0xc9dcee, accent: 0xadc6e2 }, // 浅蓝
  { color: 0xf2d4b8, accent: 0xe4bc98 }, // 杏色
  { color: 0xdde7cd, accent: 0xc5d6b2 }, // 淡绿白
];

/** 蜜蜂配色：小黄身 + 深褐黑纹/头 + 极淡的叶翅。 */
export const GARDEN_BEE_COLORS = {
  body: 0xf0c84b,
  stripe: 0x4a3a24,
  wing: 0xf7f3e6,
} as const;

/** 蝴蝶/蜜蜂身体中轴与翅的深浅色（不跟调色板变，保证小体型仍可读）。 */
export const GARDEN_CRITTER_BODY_COLOR = 0x5b4a3a;

/** 运动参数区间（单测锁幅度；单位：px / rad·ms⁻¹）。 */
export const GARDEN_CRITTER_RULES = {
  /** 锚点附近抖动半幅（格数）：保证仍落在花坛/花圃上方，不飞出太远。 */
  anchorJitterTiles: 0.24,
  butterfly: {
    radiusXMin: 30,
    radiusXMax: 56,
    radiusYMin: 18,
    radiusYMax: 36,
    driftMin: 0.00055,
    driftMax: 0.00095,
    bobMin: 3,
    bobMax: 8,
    bobSpeedMin: 0.0028,
    bobSpeedMax: 0.0052,
    flapMin: 0.016,
    flapMax: 0.026,
    sizeMin: 8,
    sizeMax: 12,
  },
  bee: {
    /** 绕锚点小半径 30–50px（任务契约）。 */
    radiusMin: 30,
    radiusMax: 50,
    driftMin: 0.0024,
    driftMax: 0.0036,
    bobMin: 1.5,
    bobMax: 3.5,
    bobSpeedMin: 0.006,
    bobSpeedMax: 0.01,
    flapMin: 0.048,
    flapMax: 0.075,
    sizeMin: 4.5,
    sizeMax: 6.5,
  },
} as const;

/** 配置里的花坛锚点（格坐标；运行期按 `tileSize` 换算为世界 px）。 */
export interface GardenCritterAnchor {
  readonly kind: FieldGardenCritterKind;
  readonly col: number;
  readonly row: number;
}

/** mulberry32：固定种子确定性随机（与 `cining-petals.ts` / `FieldGarden` 同款，不用 Math.random）。 */
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (min: number, max: number, u: number): number => min + (max - min) * u;

/**
 * 由花坛锚点 + 固定种子生成整份确定性参数表（纯函数；同 seed 同结果）。
 * 只调用一次（模块加载期构造配置时），运行期不重建、不分配。
 */
export function gardenCritterPlan(
  anchors: readonly GardenCritterAnchor[],
  tileSize: number,
  seed: number,
): readonly FieldGardenCritterDef[] {
  const rnd = mulberry(seed);
  const jitterPx = tileSize * GARDEN_CRITTER_RULES.anchorJitterTiles;
  const plan: FieldGardenCritterDef[] = [];
  anchors.forEach((anchor, index) => {
    // 锚点按格坐标 × tileSize 换算世界 px，再加固定种子的有界抖动（避免每只都落在几何正中）。
    const x = anchor.col * tileSize + (rnd() - 0.5) * jitterPx;
    const y = anchor.row * tileSize + (rnd() - 0.5) * jitterPx;
    const phaseX = rnd() * Math.PI * 2;
    const phaseY = rnd() * Math.PI * 2;
    const dir: 1 | -1 = rnd() < 0.5 ? 1 : -1;
    const bobPhase = rnd() * Math.PI * 2;
    const flapPhase = rnd() * Math.PI * 2;
    if (anchor.kind === 'butterfly') {
      const palette = GARDEN_BUTTERFLY_PALETTE[index % GARDEN_BUTTERFLY_PALETTE.length]!;
      const r = GARDEN_CRITTER_RULES.butterfly;
      plan.push({
        kind: 'butterfly',
        x,
        y,
        radiusX: lerp(r.radiusXMin, r.radiusXMax, rnd()),
        radiusY: lerp(r.radiusYMin, r.radiusYMax, rnd()),
        driftSpeed: lerp(r.driftMin, r.driftMax, rnd()),
        phaseX,
        phaseY,
        dir,
        bobAmp: lerp(r.bobMin, r.bobMax, rnd()),
        bobSpeed: lerp(r.bobSpeedMin, r.bobSpeedMax, rnd()),
        bobPhase,
        flapSpeed: lerp(r.flapMin, r.flapMax, rnd()),
        flapPhase,
        size: lerp(r.sizeMin, r.sizeMax, rnd()),
        color: palette.color,
        accent: palette.accent,
      });
      return;
    }
    const r = GARDEN_CRITTER_RULES.bee;
    plan.push({
      kind: 'bee',
      x,
      y,
      radiusX: lerp(r.radiusMin, r.radiusMax, rnd()),
      radiusY: lerp(r.radiusMin, r.radiusMax, rnd()),
      driftSpeed: lerp(r.driftMin, r.driftMax, rnd()),
      phaseX,
      phaseY,
      dir,
      bobAmp: lerp(r.bobMin, r.bobMax, rnd()),
      bobSpeed: lerp(r.bobSpeedMin, r.bobSpeedMax, rnd()),
      bobPhase,
      flapSpeed: lerp(r.flapMin, r.flapMax, rnd()),
      flapPhase,
      size: lerp(r.sizeMin, r.sizeMax, rnd()),
      color: GARDEN_BEE_COLORS.body,
      accent: GARDEN_BEE_COLORS.stripe,
    });
  });
  return plan;
}

/** 一只飞虫在某时刻的姿态（复用 out 对象，不每帧分配）。 */
export interface FieldGardenCritterPose {
  x: number;
  y: number;
  /** 翅膀开合 0..1（0 合拢、1 全开；由 sin 决定，绘制时左右翅宽度随之收缩）。 */
  flap: number;
  /** 朝向（+1 面向右 / -1 面向左），由轨迹切向决定，仅供蜜蜂头部/翅偏移。 */
  heading: number;
}

/**
 * 确定性运动学（纯函数）：同 t 同结果，无随机、无累计状态。
 *
 * - 蝴蝶：`x = ax + rx·sin(ωt+φx)`，`y = ay + ry·sin(0.73ωt+φy) + bob·sin(ωb·t+φb)`；
 * - 蜜蜂：绕锚点小椭圆 `(rx·cos(θ), ry·sin(θ))`（`θ = dir·ωt + φx + φy`），轨迹更快；
 * - 两者 `flap = 0.5 + 0.5·sin(ωf·t + φf) ∈ [0,1]`。
 */
export function gardenCritterPose(
  critter: FieldGardenCritterDef,
  tMs: number,
  out?: FieldGardenCritterPose,
): FieldGardenCritterPose {
  const pose = out ?? { x: 0, y: 0, flap: 0, heading: 1 };
  const t = Number.isFinite(tMs) ? tMs : 0;
  const flap = 0.5 + 0.5 * Math.sin(t * critter.flapSpeed + critter.flapPhase);
  const bob = Math.sin(t * critter.bobSpeed + critter.bobPhase) * critter.bobAmp;
  let x: number;
  let y: number;
  let heading: number;
  if (critter.kind === 'butterfly') {
    const wx = t * critter.driftSpeed;
    x = critter.x + Math.sin(wx + critter.phaseX) * critter.radiusX;
    y = critter.y + Math.sin(wx * 0.73 + critter.phaseY) * critter.radiusY + bob;
    // 切向 dx/dt ∝ cos(wx+φx)：水平速度为 0 的瞬间保持上一侧朝向（取 0 视为 +1）。
    heading = Math.cos(wx + critter.phaseX) * critter.dir >= 0 ? 1 : -1;
  } else {
    const angle = (t * critter.driftSpeed + critter.phaseX) * critter.dir + critter.phaseY;
    x = critter.x + Math.cos(angle) * critter.radiusX;
    y = critter.y + Math.sin(angle) * critter.radiusY + bob;
    heading = -Math.sin(angle) * critter.dir >= 0 ? 1 : -1;
  }
  // 写回复用对象（对象字面量仅首次分配；稳定形状，运行期零分配）。
  pose.x = x;
  pose.y = y;
  pose.flap = flap;
  pose.heading = heading;
  return pose;
}

/** 绘制所需的最小 Graphics 接口（Phaser.GameObjects.Graphics 结构兼容，单测可传假对象计数）。 */
export interface GardenCritterGraphics {
  fillStyle(color: number, alpha: number): unknown;
  fillEllipse(x: number, y: number, width: number, height: number, smoothness?: number): unknown;
}

/**
 * 画一只飞虫（纯绘制，不读写状态）。每只最多 5 个椭圆：
 * 蝴蝶 = 2 大翅 + 2 小下翅 + 1 身体；蜜蜂 = 2 翅 + 1 黄身 + 1 深纹 + 1 头。
 */
export function drawGardenCritter(
  g: GardenCritterGraphics,
  critter: FieldGardenCritterDef,
  pose: FieldGardenCritterPose,
  alpha: number,
): void {
  const { x, y, flap, heading } = pose;
  const size = critter.size;
  if (critter.kind === 'butterfly') {
    // 双翅扇动：开合 0..1 映射到翅宽 0.2..1 倍（合拢时收成细缝，仍能看到一条翅影）。
    const open = 0.2 + 0.8 * flap;
    const wingW = size * 1.05 * open;
    const wingH = size * 1.15;
    const halfW = wingW * 0.5;
    const gap = size * 0.1;
    g.fillStyle(critter.color, alpha * 0.92);
    g.fillEllipse(x - gap - halfW, y - size * 0.12, wingW, wingH, 10);
    g.fillEllipse(x + gap + halfW, y - size * 0.12, wingW, wingH, 10);
    // 小下翅（颜色略深，像两片垂下的后翅；宽度同样随开合收缩）。
    const lowerW = wingW * 0.62;
    g.fillStyle(critter.accent, alpha * 0.8);
    g.fillEllipse(x - gap - lowerW * 0.5, y + size * 0.46, lowerW, wingH * 0.56, 8);
    g.fillEllipse(x + gap + lowerW * 0.5, y + size * 0.46, lowerW, wingH * 0.56, 8);
    // 小身体（竖向细椭圆，压在两翅中缝上）。
    g.fillStyle(GARDEN_CRITTER_BODY_COLOR, alpha * 0.9);
    g.fillEllipse(x, y + size * 0.02, size * 0.24, size * 0.95, 8);
    return;
  }
  // 蜜蜂：黄身 + 深色条纹 + 深色小头（头部朝轨迹切向）+ 两片高频小叶翅。
  const bodyW = size * 1.35;
  const bodyH = size * 0.85;
  g.fillStyle(critter.color, alpha * 0.95);
  g.fillEllipse(x, y, bodyW, bodyH, 8);
  g.fillStyle(critter.accent, alpha * 0.9);
  g.fillEllipse(x - heading * size * 0.12, y, size * 0.42, bodyH * 0.98, 8);
  g.fillEllipse(x + heading * size * 0.72, y, size * 0.46, size * 0.46, 8);
  const wingW = size * 0.9 * (0.35 + 0.65 * flap);
  const wingH = size * 0.44;
  g.fillStyle(GARDEN_BEE_COLORS.wing, alpha * 0.6);
  g.fillEllipse(x - size * 0.16, y - size * 0.72, wingW, wingH, 8);
  g.fillEllipse(x + size * 0.34, y - size * 0.68, wingW, wingH, 8);
}
