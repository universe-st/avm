import type { MapPoint } from '../map/types';
import { ciningPropDepth, type CiningCanopyProbe } from './cining-garden-reveal';

/**
 * 慈宁宫 · 海棠树冠遮挡 → 树变半透明（邮件 uid=281，用户原话：「在角色被树遮挡时，树应该变成半透明，
 * 以便让玩家观察。」）。
 *
 * 背景：两株海棠（tree.west @ [8,54] 盛花、tree.east @ [43,56] 枯枝）是独立立物，底缘（树根）y 比
 * 玩家脚底 y 更靠南时按 `characterDepth` 画在角色前面。树冠很大（768×608 设计 px），玩家走到树北侧
 * 或树冠下时会被整块盖住，在 390×844 竖屏下几乎看不到自己。
 *
 * 规则（纯函数、只读、零分配）：
 * - **树在角色前面**：`ciningPropDepth(treeBaseY) > ciningPropDepth(actorFeetY)`（与立物/角色同一张
 *   `characterDepth` 表；不比较魔法 depth，不拿贴图矩形下缘 y 近似）。
 * - **树冠确实盖住角色身体**：用立物元数据里预计算的「不透明覆盖探针格」（`meta.probes`：每格权重 =
 *   该格被树贴图不透明像素覆盖的比例，0..1）与角色**可见身体 bbox**（不含脚下光圈/影子）求交集：
 *   `coverage = Σ weight × 交集面积 / 身体面积`，达到 `CINING_TREE_OCCLUSION_COVERAGE`（25%）才算被遮挡。
 *   这样只擦到一点树梢（例如北侧走廊 row 48 的 [8,48] 权重 0.254、只占身体高度一小截）不会误触发。
 * - **只作用于树本身（与挂在树上的红绸）**：不改白雾三态显隐。最终 alpha =
 *   `reveal.alpha × (1 - k × (1 - CINING_TREE_OCCLUDED_ALPHA))`：
 *     · 雾 unknown（reveal.visible=false，alpha 0）→ 仍隐藏，绝不显形；
 *     · 雾 explored/visible 的原 reveal alpha 是上限，被遮挡时压到最多 ×0.4；
 *     · k 是逐帧平滑的遮挡系数 0..1（淡入 160ms / 淡出 280ms），避免树在遮挡临界点闪跳。
 * - 不在热路径读像素/贴图：只用预计算的探针格 + 角色当前位置的 bbox，简单整数矩形求交。
 */

/** 树被角色遮挡时的不透明度（1 = 全不透明 → 0.4）。 */
export const CINING_TREE_OCCLUDED_ALPHA = 0.4;
/** 判定为「被树冠遮挡」所需的最小覆盖比例（树冠不透明像素覆盖角色可见身体面积的比例）。 */
export const CINING_TREE_OCCLUSION_COVERAGE = 0.25;
/** 进入遮挡（1 → 半透明）的淡入时长（ms）。 */
export const CINING_TREE_OCCLUSION_FADE_IN_MS = 160;
/** 离开遮挡（半透明 → 1）的淡出时长（ms）。 */
export const CINING_TREE_OCCLUSION_FADE_OUT_MS = 280;
/** 单帧 dt 上限（与 `CiningGarden.update` 的 120ms 夹取同源，切后台回来不跳变）。 */
export const CINING_TREE_OCCLUSION_MAX_DT_MS = 120;
export const CINING_OCCLUSION_DEFAULT_TILE = 96;
/** 默认地图高度（48×72 格 × 96 = 6912）：传给 `ciningPropDepth` / `characterDepth`。 */
export const CINING_OCCLUSION_MAP_HEIGHT = 72 * CINING_OCCLUSION_DEFAULT_TILE;

/** 世界设计 px 矩形（左上角 + 宽高）。 */
export interface CiningOcclusionRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** 角色贴图显示尺寸（用于从脚底推可见身体 bbox）。 */
export interface CiningActorBodyMetrics {
  /** 贴图显示宽（Phaser Image.displayWidth）。 */
  readonly width: number;
  /** 贴图显示高（Phaser Image.displayHeight）。 */
  readonly height: number;
  /** 锚点 y（PlayerActor 为 0.985：脚在帧内 y=394/400）。 */
  readonly originY: number;
}

/**
 * 玩家贴图缺省度量（没有 `player.display` 的假场景/测试兜底）：160×400 帧 × `PLAYER_SCALE` 0.6138。
 * 真实场景读的是 `player.display.displayWidth/Height/originY`，与这里同值。
 */
export const CINING_ACTOR_BODY_DEFAULT: CiningActorBodyMetrics = Object.freeze({
  width: 160 * 0.6138,
  height: 400 * 0.6138,
  originY: 0.985,
});

/** 可见身体相对贴图画布的收边比例：左右各收 14%（画布比人物剪影宽），顶部 2%，底部 1%（鞋底留白）。 */
export const CINING_ACTOR_BODY_INSET = Object.freeze({ x: 0.14, top: 0.02, bottom: 0.01 });

/** 从脚底坐标 + 贴图度量求玩家**可见身体 bbox**（世界 px；不含脚下光圈/影子，不含画布透明留边）。 */
export function ciningActorBodyRect(
  feet: MapPoint,
  metrics: CiningActorBodyMetrics = CINING_ACTOR_BODY_DEFAULT,
): CiningOcclusionRect {
  const w0 = Number.isFinite(metrics.width) && metrics.width > 0 ? metrics.width : CINING_ACTOR_BODY_DEFAULT.width;
  const h0 = Number.isFinite(metrics.height) && metrics.height > 0 ? metrics.height : CINING_ACTOR_BODY_DEFAULT.height;
  const originY = Number.isFinite(metrics.originY) && metrics.originY > 0 && metrics.originY <= 1
    ? metrics.originY
    : CINING_ACTOR_BODY_DEFAULT.originY;
  const fx = Number.isFinite(feet.x) ? feet.x : 0;
  const fy = Number.isFinite(feet.y) ? feet.y : 0;
  const w = w0 * (1 - 2 * CINING_ACTOR_BODY_INSET.x);
  const top = fy - originY * h0 + h0 * CINING_ACTOR_BODY_INSET.top;
  const bottom = fy + (1 - originY) * h0 - h0 * CINING_ACTOR_BODY_INSET.bottom;
  return { x: fx - w / 2, y: top, w, h: Math.max(0, bottom - top) };
}

/** 树在角色前面？与立物/角色同一张 `characterDepth` 表比较（平手不算在前面：同 depth 后画的反而压住）。 */
export function ciningTreeInFrontOfActor(
  treeBaseY: number,
  actorFeetY: number,
  mapHeight: number = CINING_OCCLUSION_MAP_HEIGHT,
): boolean {
  if (!Number.isFinite(treeBaseY) || !Number.isFinite(actorFeetY)) return false;
  return ciningPropDepth(treeBaseY, mapHeight) > ciningPropDepth(actorFeetY, mapHeight);
}

/**
 * 树冠探针格对角色可见身体 bbox 的加权覆盖比例（0..1；可能略 >1 当探针权重之和本身 >1，调用方按阈值比）。
 * 探针权重来自 `CINING_MAP_STANDEES[].probes`（构图期按贴图 alpha 遮罩预计算，运行期不读像素）。
 */
export function ciningTreeCanopyCoverage(
  actorBody: CiningOcclusionRect,
  probes: readonly CiningCanopyProbe[],
  tileSize: number = CINING_OCCLUSION_DEFAULT_TILE,
): number {
  const area = actorBody.w * actorBody.h;
  if (!(area > 0) || probes.length === 0) return 0;
  const bx0 = actorBody.x;
  const bx1 = actorBody.x + actorBody.w;
  const by0 = actorBody.y;
  const by1 = actorBody.y + actorBody.h;
  let covered = 0;
  for (let i = 0; i < probes.length; i += 1) {
    const probe = probes[i]!;
    const weight = Math.min(1, Math.max(0, probe.weight));
    if (weight <= 0) continue;
    const cx0 = probe.col * tileSize;
    const cy0 = probe.row * tileSize;
    const ix = Math.min(bx1, cx0 + tileSize) - Math.max(bx0, cx0);
    if (ix <= 0) continue;
    const iy = Math.min(by1, cy0 + tileSize) - Math.max(by0, cy0);
    if (iy <= 0) continue;
    covered += weight * ix * iy;
  }
  return covered / area;
}

export interface CiningTreeOcclusionInput {
  /** 树根脚底 y（世界 px；`CINING_MAP_TREES[].y` / `CINING_MAP_STANDEES[].y`）。 */
  readonly treeBaseY: number;
  /** 角色脚底 y（世界 px）。 */
  readonly actorFeetY: number;
  /** 角色可见身体 bbox（`ciningActorBodyRect()`）。 */
  readonly actorBody: CiningOcclusionRect;
  /** 树冠不透明覆盖探针格（`CiningMapStandee.probes`）。 */
  readonly probes: readonly CiningCanopyProbe[];
  readonly tileSize?: number;
  readonly mapHeight?: number;
  readonly coverageThreshold?: number;
}

/**
 * 判定「树此时正挡在角色前面且确实盖住了足够多的身体」→ 该树应进入半透明。
 * 不满足任一条都返回 false：不在前面（角色在树南侧/树后）、探针为空、身体框非法、覆盖不到阈值。
 */
export function ciningTreeOccludesActor(input: CiningTreeOcclusionInput): boolean {
  const { actorBody, probes } = input;
  if (!probes || probes.length === 0) return false;
  if (!(actorBody.w > 0) || !(actorBody.h > 0)) return false;
  if (!ciningTreeInFrontOfActor(input.treeBaseY, input.actorFeetY, input.mapHeight ?? CINING_OCCLUSION_MAP_HEIGHT)) {
    return false;
  }
  const threshold = input.coverageThreshold ?? CINING_TREE_OCCLUSION_COVERAGE;
  if (!(threshold > 0)) return false;
  return ciningTreeCanopyCoverage(actorBody, probes, input.tileSize ?? CINING_OCCLUSION_DEFAULT_TILE) >= threshold;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(1, Math.max(0, v));
}

/**
 * 每帧把遮挡系数（0 = 全不透明，1 = 完全进入半透明档）朝目标推进。
 * 目标为 true 用淡入时长、false 用淡出时长；dt 夹在 [0, 120]ms；饱和后精确为 0/1。
 */
export function ciningOcclusionFade(
  level: number,
  target: boolean,
  dtMs: number,
  fadeInMs: number = CINING_TREE_OCCLUSION_FADE_IN_MS,
  fadeOutMs: number = CINING_TREE_OCCLUSION_FADE_OUT_MS,
): number {
  const current = clamp01(level);
  if (!Number.isFinite(dtMs) || dtMs <= 0) return current;
  const dt = Math.min(dtMs, CINING_TREE_OCCLUSION_MAX_DT_MS);
  if (target) {
    return fadeInMs > 0 ? Math.min(1, current + dt / fadeInMs) : 1;
  }
  return fadeOutMs > 0 ? Math.max(0, current - dt / fadeOutMs) : 0;
}

/**
 * 树的最终 alpha（树本身与挂在树上的红绸共用）：
 * `revealAlpha × (1 - occlusion × (1 - CINING_TREE_OCCLUDED_ALPHA))`。
 * - occlusion=0 → 原样返回 revealAlpha（不改雾三态）；
 * - occlusion=1 → revealAlpha × 0.4（explored 淡出档同样再乘 0.4，reveal 是上限）；
 * - revealAlpha=0（unknown 隐藏）→ 恒为 0，半透明绝不会把未知树显形。
 */
export function ciningTreeAlphaWithOcclusion(
  revealAlpha: number,
  occlusion: number,
  occludedAlpha: number = CINING_TREE_OCCLUDED_ALPHA,
): number {
  const base = clamp01(revealAlpha);
  const k = clamp01(occlusion);
  const floor = clamp01(occludedAlpha);
  return base * (1 - k * (1 - floor));
}
