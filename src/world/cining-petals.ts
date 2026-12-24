/**
 * 慈宁宫「落花」的纯逻辑编排（无 Phaser 依赖，2026-12-24 美术·动效精修轮）。
 *
 * 审查实测（BEFORE，`CiningGarden.drawPetals` 旧实现）：
 *   - 26 片落花是 4–6px 的**轴对齐方块**（`fillRect`），散布在花树与花径上像噪点/贴图错误；
 *   - 不透明度用 `0.55 + 0.35·sin(t·0.002 + phase)` 振荡，单瓣在 0.20↔0.90 间以 3.14s 周期**闪烁**，
 *     像在眨眼而不是在飘落；
 *   - 下落到 `cy + ry + 30` 时整片**瞬间消失**（循环回顶重新出现），在屏幕里能看到跳变。
 *
 * 现在把运动学抽到这里（纯函数 + mulberry 确定性随机）：
 *   - 每片有独立的下落速度与总行程；`u = 生命周期进度 ∈ [0,1)`，位置从源区顶部匀速落到源区底部
 *     之外 26px，水平做「风移 + 正弦摆动」；
 *   - 旋转 = 初始角 + 摆转 + 缓慢自转；横向宽度按 `|cos|` 收窄模拟花瓣翻面（3D 翻滚感），高度不变；
 *   - 不透明度只在生命周期首尾淡入淡出（无周期闪烁），循环接缝处 alpha = 0 → 不跳变；
 *   - 调色板沿用原 4 个粉色；数量沿用原 11（花树 bloom）+ 15（花径 path）不变。
 * `CiningGarden` 每帧按 `ciningPetalPose()` 写进复用 scratch，再用 `Graphics.fillEllipse` + 画布旋转
 * 画成软椭圆花瓣（不再画方块）；`reduced` 下不建运行期落花（与旧行为一致，只留底图烘焙的落瓣）。
 */

export interface CiningPetalSource {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  readonly kind: string;
}

export interface CiningPetal {
  /** 源区下标（0 = 西院花树 bloom，1 = 花径 path）。 */
  readonly source: number;
  readonly x0: number;
  readonly y0: number;
  /** 水平风移总量（px，整段生命周期）。 */
  readonly wind: number;
  /** 下落总行程（px）与速度（px/s）→ lifetimeMs = travel / fallSpeed × 1000。 */
  readonly travel: number;
  readonly fallSpeed: number;
  readonly lifetimeMs: number;
  /** 起始相位 0..1（错开生命周期，画面里始终有花在飘）。 */
  readonly phase: number;
  /** 水平摆动：幅度（px）、角频率（rad/s）、初相（rad）。 */
  readonly sway: number;
  readonly swaySpeed: number;
  readonly swayPhase: number;
  /** 旋转：初始角、摆转振幅、慢自转（rad/s）、摆转角频率。 */
  readonly rot0: number;
  readonly rotAmp: number;
  readonly rotSpeed: number;
  readonly rotFreq: number;
  /** 翻面：一个生命周期里翻滚的次数与初相。 */
  readonly tumbleCycles: number;
  readonly tumblePhase: number;
  /** 花瓣高度（px）与颜色。 */
  readonly size: number;
  readonly color: number;
}

/** 落花调色板（沿用旧实现的 4 个粉色：白粉 / 桃粉 / 亮粉 / 胭脂粉）。 */
export const CINING_PETAL_PALETTE: readonly number[] = [0xf3c2ce, 0xe6a6b8, 0xfbe2e2, 0xd88aa0];

/** 两类源的落花数量（与旧实现一致：bloom 11 / 其余 15）与下落速度区间（px/s）。 */
export const CINING_PETAL_RULES = {
  bloom: { count: 11, fallMin: 26, fallMax: 40 },
  path: { count: 15, fallMin: 42, fallMax: 66 },
  /** 落出源区底边后再多落 26px 才结束生命周期。 */
  overshoot: 26,
  /** 首尾淡入/淡出占生命周期的比例。 */
  fadeIn: 0.08,
  fadeOut: 0.2,
  /** 花瓣高度（设计 px）与宽高比上限（翻到正面时宽 = 高 × 0.82）。旧方块 4–6px 在 390 宽屏上只有 2–3 CSS px。 */
  sizeMin: 8,
  sizeMax: 13,
  aspect: 0.82,
  seed: 0x9e3779b1,
} as const;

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

/** 生成全部落花规格（确定性、纯函数）。未知 kind 按 path 规则。 */
export function ciningPetalPlan(
  sources: readonly CiningPetalSource[],
  seed: number = CINING_PETAL_RULES.seed,
): CiningPetal[] {
  const rng = mulberry(seed);
  const plan: CiningPetal[] = [];
  sources.forEach((source, index) => {
    const rule = source.kind === 'bloom' ? CINING_PETAL_RULES.bloom : CINING_PETAL_RULES.path;
    for (let i = 0; i < rule.count; i += 1) {
      const x0 = source.x + (rng() * 2 - 1) * source.rx;
      // 出生点在源区上 70% 的高度带里（y0 ∈ [cy - ry, cy + 0.4·ry]）：保证每片都有足够行程
      // （bloom 最短 ≈ 62px / 26px·s⁻¹ ≈ 1.5s），不会在底边附近「闪一下就消失」。
      const y0 = source.y - source.ry + rng() * source.ry * 1.4;
      const bottom = source.y + source.ry + CINING_PETAL_RULES.overshoot;
      const travel = bottom - y0;
      const fallSpeed = rule.fallMin + rng() * (rule.fallMax - rule.fallMin);
      const size = CINING_PETAL_RULES.sizeMin + rng() * (CINING_PETAL_RULES.sizeMax - CINING_PETAL_RULES.sizeMin);
      const rot0 = rng() * Math.PI * 2;
      plan.push({
        source: index,
        x0,
        y0,
        wind: (rng() * 2 - 1) * Math.min(140, source.rx * 0.35),
        travel,
        fallSpeed,
        lifetimeMs: (travel / fallSpeed) * 1000,
        phase: rng(),
        sway: 8 + rng() * 16,
        swaySpeed: 0.9 + rng() * 1.6,
        swayPhase: rng() * Math.PI * 2,
        rot0,
        rotAmp: 0.5 + rng() * 0.9,
        rotSpeed: (rng() * 2 - 1) * 0.5,
        rotFreq: 1.2 + rng() * 1.8,
        tumbleCycles: 1 + Math.floor(rng() * 3),
        tumblePhase: rng() * Math.PI * 2,
        size,
        color: CINING_PETAL_PALETTE[Math.floor(rng() * CINING_PETAL_PALETTE.length)] ?? CINING_PETAL_PALETTE[0]!,
      });
    }
  });
  return plan;
}

/** 生命周期进度 u ∈ [0,1)（纯函数，处理负时间）。 */
export function ciningPetalCycle(petal: CiningPetal, tMs: number): number {
  const t = Number.isFinite(tMs) ? tMs : 0;
  const u = (t / petal.lifetimeMs + petal.phase) % 1;
  return u < 0 ? u + 1 : u;
}

/**
 * 淡入淡出包络：u=0 与 u=1 都是 0，中段为 1（线性斜坡，无振荡 → 不闪烁）。
 * 首 8% 淡入、末 20% 淡出。
 */
export function ciningPetalEnvelope(u: number): number {
  if (!(u > 0) || u >= 1) return 0;
  const rise = u / CINING_PETAL_RULES.fadeIn;
  const fall = (1 - u) / CINING_PETAL_RULES.fadeOut;
  return Math.max(0, Math.min(1, rise, fall));
}

export interface CiningPetalPose {
  x: number;
  y: number;
  /** 画布旋转（rad）。 */
  rotation: number;
  /** 椭圆宽 / 高（设计 px；翻面时宽随 |cos| 收窄）。 */
  width: number;
  height: number;
  alpha: number;
}

/** 单瓣在 `tMs` 时刻的姿态（纯函数；写入 `out` 复用对象，热循环零分配）。 */
export function ciningPetalPose(petal: CiningPetal, tMs: number, out: CiningPetalPose): CiningPetalPose {
  const t = Number.isFinite(tMs) ? tMs / 1000 : 0;
  const u = ciningPetalCycle(petal, tMs);
  const y = petal.y0 + petal.travel * u;
  const x = petal.x0 + petal.wind * (u - 0.5) + Math.sin(t * petal.swaySpeed + petal.swayPhase) * petal.sway;
  const rotation = petal.rot0 + petal.rotSpeed * t + Math.sin(t * petal.rotFreq + petal.swayPhase) * petal.rotAmp;
  // 翻面：|cos| = 1 时正对镜头（最宽），0 时侧立（只剩一条细线）。
  const face = 0.28 + 0.72 * Math.abs(Math.cos(u * Math.PI * 2 * petal.tumbleCycles + petal.tumblePhase));
  out.x = x;
  out.y = y;
  out.rotation = rotation;
  out.height = petal.size;
  out.width = petal.size * CINING_PETAL_RULES.aspect * face;
  out.alpha = 0.88 * ciningPetalEnvelope(u);
  return out;
}

/** 便利包装（单测用）：返回新对象。 */
export function ciningPetalPoseAt(petal: CiningPetal, tMs: number): CiningPetalPose {
  return ciningPetalPose(petal, tMs, { x: 0, y: 0, rotation: 0, width: 0, height: 0, alpha: 0 });
}
