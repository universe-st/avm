import { LAYERS } from '../render/layers';

/**
 * 御膳房「梦域灶房」的环境光与浮尘（2026-12-24 美术·动效精修轮）。
 *
 * 背景（审查实测）：御膳房探索画面 44%–51% 的像素是 `#05060a` 死黑，视锥内地面均值
 * 只有 RGB(40,36,35) / 亮度 38，而角色白衫 ~240 —— 可见区又暗又灰、且 4 秒内除小白外
 * 没有任何画面变化。根因有二：
 *   ① 地图底图本身在灶房/走廊就偏暗（`kitchen.webp` 在 (13,40) 处均值 RGB(58,48,42)），
 *      暗幕只负责「擦开」，没有补任何暖光层次；
 *   ② 底图上烘焙的壁灯、灶火、草堆金光都是静态贴图，运行期没有会呼吸的光源，也没有空气里的
 *      火星/浮尘 —— 暗幕一遮，整屏就是一张静止的灰黑剪纸。
 *
 * 本模块只做**表现层补光**，不改视野/碰撞/暗幕几何：
 *   - 暖光源 `KITCHEN_HEARTHS`（壁灯 / 灶台 / 传膳门 / 干草堆）与跟着主角的「提灯暖光」都用
 *     `addSoftGlow` 的径向渐变贴图 + SCREEN 混合（暗处提亮明显、亮处不爆高光），depth = `LAYERS.fog - 1`（**在暗幕之下**）：
 *     暗幕没擦开的格子（alpha = 1 的 `#05060a`）会把光完全盖住 → 不会向未探索区漏光；
 *     当前视野内暗幕被擦成全透明 → 暖光直接落在底图与地面上，把灰褐地面照成暖褐；
 *     已探索但当前看不见的格子（暗幕残留 0.72 黑）只透出 28% 的微光，像记忆里的余烬。
 *   - 火星/浮尘 `KITCHEN_MOTES`：14 颗小光点围绕主角在 380px 高的竖带里缓慢上升、左右轻摆、
 *     首尾淡入淡出；位置由纯函数 `kitchenMoteAt()` 按时间算出（不分配对象、不用随机数），
 *     同样在暗幕之下（`LAYERS.fog - 0.5`）→ 只出现在已经照亮的地方、且永远压在角色贴图后面。
 *   - 呼吸/闪烁由 `addSoftGlow({ breatheMs })` 的 tween 驱动，`reduced`（prefers-reduced-motion
 *     或游戏内「动效：减弱」）下 tween 不建、浮尘不建，暖光静态保留 —— 信息不丢，只是不动。
 *
 * 所有坐标取自 `tileCenter(room, col, row)`（房间 tileSize = 48，与底图像素一一对应）；
 * 色值取自底图实测的壁灯/灶火/门缝暖色，不读主题外的新令牌（这里属于场景调色板）。
 */

export interface KitchenHearth {
  readonly id: string;
  /** 房间格坐标（可带小数，对应底图上烘焙光源的中心）。 */
  readonly tile: readonly [number, number];
  /** 柔光半径（设计 px）。 */
  readonly radius: number;
  readonly color: number;
  readonly alpha: number;
  /** 呼吸单程时长（ms）；省略 = 不呼吸。 */
  readonly breatheMs: number;
  readonly falloff: number;
}

/** 底图上烘焙了暖色的地标：六盏壁灯（col 6 / 25 的 rows 30.5 / 36.5 / 41.5）、灶台、传膳门、干草堆。 */
export const KITCHEN_HEARTHS: readonly KitchenHearth[] = [
  { id: 'gate', tile: [15, 5.2], radius: 200, color: 0xff5a36, alpha: 0.34, breatheMs: 2400, falloff: 2.0 },
  { id: 'stove', tile: [6, 5.6], radius: 175, color: 0xffa449, alpha: 0.36, breatheMs: 1700, falloff: 1.9 },
  { id: 'lamp-w-upper', tile: [6, 30.5], radius: 135, color: 0xffb45c, alpha: 0.4, breatheMs: 1500, falloff: 2.0 },
  { id: 'lamp-e-upper', tile: [25, 30.5], radius: 135, color: 0xffb45c, alpha: 0.4, breatheMs: 1900, falloff: 2.0 },
  { id: 'lamp-w-mid', tile: [6, 36.5], radius: 135, color: 0xffb45c, alpha: 0.4, breatheMs: 1650, falloff: 2.0 },
  { id: 'lamp-e-mid', tile: [25, 36.5], radius: 135, color: 0xffb45c, alpha: 0.4, breatheMs: 2100, falloff: 2.0 },
  { id: 'lamp-w-lower', tile: [6, 41.5], radius: 135, color: 0xffb45c, alpha: 0.4, breatheMs: 1800, falloff: 2.0 },
  { id: 'lamp-e-lower', tile: [25, 41.5], radius: 135, color: 0xffb45c, alpha: 0.4, breatheMs: 1450, falloff: 2.0 },
  { id: 'hay', tile: [5, 45.2], radius: 170, color: 0xffc85a, alpha: 0.3, breatheMs: 3200, falloff: 2.1 },
];

/** 跟着主角的提灯暖光：不是真的灯笼，只是把「当前视野」这一圈补回暖色与亮度。 */
export const KITCHEN_LANTERN = {
  radius: 290,
  color: 0xffa35c,
  alpha: 0.46,
  breatheMs: 2800,
  falloff: 1.6,
  /** 光心比脚底略靠上，让角色整个站进光晕中心。 */
  lift: 26,
  /** 在暗幕之下的深度：`LAYERS.fog`(500) - 1。 */
  depth: LAYERS.fog - 1,
} as const;

/** 暗幕之下的环境层深度（光 < 提灯 < 浮尘 < 暗幕 500 < 角色 1000+）。 */
export const KITCHEN_ATMOSPHERE_DEPTH = {
  hearth: LAYERS.fog - 1,
  lantern: LAYERS.fog - 0.8,
  mote: LAYERS.fog - 0.5,
} as const;

export interface KitchenMote {
  readonly id: number;
  /** 横向基准偏移与摆幅（相对主角，设计 px）。 */
  readonly dx: number;
  readonly sway: number;
  /** 左右摆动角频率（rad/s）。 */
  readonly swaySpeed: number;
  /** 上下循环一圈所需秒数（越小上升越快）与相位 0..1。 */
  readonly riseSeconds: number;
  readonly phase: number;
  /** 峰值不透明度 / 尺寸（半径，设计 px）/ 闪烁角频率。 */
  readonly alpha: number;
  readonly size: number;
  readonly twinkle: number;
}

/** 浮尘竖带：从主角脚下 +190 升到 -190（设计 px），首尾淡入淡出。 */
export const KITCHEN_MOTES = {
  count: 14,
  spanY: 380,
  color: 0xffd08f,
  depth: KITCHEN_ATMOSPHERE_DEPTH.mote,
  /** 暗幕之下的暖色火星尺寸范围（设计 px 半径）。 */
  sizeMin: 2.2,
  sizeMax: 3.8,
  xSpread: 230,
  seed: 0x6b17a3,
} as const;

/** mulberry32：确定性随机（预览同 seed 同画面，不使用非确定性随机源）。 */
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

/** 生成浮尘规格（确定性）。 */
export function kitchenMoteSpecs(count: number = KITCHEN_MOTES.count, seed: number = KITCHEN_MOTES.seed): KitchenMote[] {
  const rng = mulberry(seed);
  const specs: KitchenMote[] = [];
  const n = Math.max(0, Math.floor(count));
  for (let i = 0; i < n; i += 1) {
    const size = KITCHEN_MOTES.sizeMin + rng() * (KITCHEN_MOTES.sizeMax - KITCHEN_MOTES.sizeMin);
    specs.push({
      id: i,
      dx: (rng() * 2 - 1) * KITCHEN_MOTES.xSpread,
      sway: 10 + rng() * 22,
      swaySpeed: 0.5 + rng() * 0.8,
      riseSeconds: 9 + rng() * 9,
      phase: rng(),
      alpha: 0.28 + rng() * 0.36,
      size,
      twinkle: 1.4 + rng() * 2.4,
    });
  }
  return specs;
}

export interface KitchenMotePose {
  /** 相对主角的世界偏移（设计 px）。 */
  dx: number;
  dy: number;
  alpha: number;
}

/**
 * 单颗浮尘在 `tMs` 时刻相对主角的偏移与不透明度（纯函数；写入 `out`，不分配）。
 *
 * `u` 在 [0,1) 里循环：y 从 +spanY/2 匀速升到 -spanY/2；首尾用 `sin(πu)` 包络淡入淡出，
 * 所以循环接缝处 alpha = 0，不会出现「到顶突然消失/重现在脚下」的跳变。
 */
export function kitchenMoteAt(spec: KitchenMote, tMs: number, out: KitchenMotePose): KitchenMotePose {
  const t = Number.isFinite(tMs) ? tMs / 1000 : 0;
  const u = (((t / spec.riseSeconds + spec.phase) % 1) + 1) % 1;
  const envelope = Math.sin(Math.PI * u);
  const flicker = 0.72 + 0.28 * Math.sin(t * spec.twinkle + spec.phase * Math.PI * 2);
  out.dx = spec.dx + Math.sin(t * spec.swaySpeed + spec.phase * Math.PI * 2) * spec.sway;
  out.dy = KITCHEN_MOTES.spanY * (0.5 - u);
  out.alpha = Math.max(0, spec.alpha * envelope * flicker);
  return out;
}

/** 便利包装（单测/取证用）：返回新对象。热循环里用 `kitchenMoteAt` 写复用的 `out`。 */
export function kitchenMotePose(spec: KitchenMote, tMs: number): KitchenMotePose {
  return kitchenMoteAt(spec, tMs, { dx: 0, dy: 0, alpha: 0 });
}

/** 呼吸光 alpha 的等效闪烁系数（纯函数，供单测断言「有呼吸但不刺眼」）。 */
export function kitchenGlowPulse(tMs: number, periodMs: number, phase = 0): number {
  const period = Math.max(1, periodMs);
  return 0.775 + 0.225 * Math.sin((tMs / period) * Math.PI * 2 + phase);
}

/**
 * 御膳房环境层：地标暖光 + 提灯暖光 + 浮尘。
 * 只持有 Image 句柄；所有对象都在 `LAYERS.fog` 之下，随暗幕一起被遮住/揭示。
 */
