import type { MapPoint } from '../map/types';

/**
 * 任务追踪标记的**屏幕空间几何**（2026-12-12 邮件 256 第 2 条）。
 *
 * 用户原话：「如果追踪目标在屏幕显示范围，则追踪目标上黄色五角星闪烁。如果追踪目标不在
 * 屏幕显示范围内，主角与追踪目标的连线和屏幕边界的交点上出现醒目的指向目标的蓝色三角
 * 荧光箭头并且闪烁。」
 *
 * 这个文件只做判定（无 Phaser、可单测）：
 * - 目标在不在相机的可视范围里（**只看 `camera.worldView`**，被 HUD 挡住不算出屏）；
 * - 出屏时，从「主角的屏幕坐标」指向「目标的屏幕坐标」的连线与**屏幕安全边界**（内缩
 *   `QUEST_EDGE_INSET`）的交点、以及箭头朝向；
 * - 主角与目标几乎重合时的保护（`QUEST_MIN_PLAYER_DISTANCE`），避免箭头方向来回抖。
 *
 * 坐标系约定：相机 `zoom` 固定 1（`applyCamera()`，AGENTS §2 规则 5），所以
 * `worldView.width/height` 就是设计宽高，世界坐标减 `worldView` 原点即屏幕（设计）坐标。
 * **不要**读 `window.innerWidth` 做换算——390×844 与 1200×648 用的是同一套。
 */

/**
 * 屏幕安全边界的内缩（设计 px）：箭头不贴边，避免被屏幕边缘/刘海裁掉。
 *
 * **不能小于箭头自己伸出去的长度**：箭头的锚点是交点，尖端沿朝向再伸出
 * `ARROW_TIP × ARROW_GLOW_MAX_SCALE`（36 × 1.85 ≈ 66.6，见 `quest-marker.ts`）。
 * 旧的 28 是按「箭头很小」估的，结果目标在正上方/正下方时尖端被屏幕上沿切掉一截
 * （2026-12-12 实机截图）。现在取 68：整支箭头（含最外圈荧光）都落在屏幕内。
 */
export const QUEST_EDGE_INSET = 68;

/**
 * 星标离屏幕边缘至少留多少（设计 px）：**星标自己要完整落在屏幕里**。
 *
 * 星标钉在目标**上方**（头顶 / 物件上方），所以「目标点还在屏幕内、星却已经被上边缘切掉」
 * 是常有的位置（目标刚从上方进入画面时）。这时按「不在屏幕显示范围」处理、改画边界箭头，
 * 玩家看到的就是一枚完整的箭头而不是半颗星——判定仍然只用 `worldView`，不看 UI。
 */
export const QUEST_MARKER_MARGIN = 20;

/**
 * 主角与目标的屏幕距离下限（设计 px）。
 *
 * 目标刚从屏幕边缘出去、而玩家就站在那一边时，两者可能只差几十像素：
 * 这时箭头会在两条边之间来回跳，看起来像「方向乱抖」。低于这个距离干脆不画箭头。
 */
export const QUEST_MIN_PLAYER_DISTANCE = 72;

/** 相机的可视区（世界坐标），直接取 `camera.worldView` 的四个字段。 */
export interface QuestViewport {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * 设备安全区（设计 px），直接取 `UIRoot.safeAreaInsets`。
 *
 * 边界箭头在**屏幕空间**绘制，不经过 Compose 的安全区 padding；只留 `QUEST_EDGE_INSET`
 * 的话，刘海/状态栏占掉顶部 47 CSS px（390 宽下约 87 设计 px）时，朝上的箭头会整支
 * 落在安全区里。这里把每个边的安全区**加到同一条内缩线上**：箭头锚点仍负责让
 * `ARROW_TIP × ARROW_GLOW_MAX_SCALE` 的整支箭头留在屏幕内，安全区再负责把它推进可读区。
 */
export interface QuestSafeInsets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** 没有安全区（浏览器 / 无刘海设备）的默认值。 */
export const NO_QUEST_SAFE_INSETS: QuestSafeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * 追踪标记这一刻的形态：
 * - `target`：目标在屏幕内 → 星标钉在目标上（由世界层画，这里不给坐标）；
 * - `edge`：目标在屏幕外 → `at` 是屏幕（设计）坐标的交点，`angle` 是箭头朝向（弧度，指向目标）；
 * - `hidden`：不画（可视区还没算出来 / 主角与目标几乎重合）。
 */
export type QuestMarkerPlacement =
  | { readonly mode: 'target' }
  | { readonly mode: 'edge'; readonly at: MapPoint; readonly angle: number }
  | { readonly mode: 'hidden'; readonly reason: 'invalid-view' | 'too-close' };

export interface QuestMarkerInput {
  /** 主角世界坐标（相机跟着它，正常情况下一定在屏幕内）。 */
  readonly player: MapPoint;
  /** 追踪目标的世界坐标（脚底/物件中心；箭头方向按它算）。 */
  readonly target: MapPoint;
  /** 星标的世界坐标（目标点已经按头顶/物件上方抬高）。 */
  readonly anchor: MapPoint;
  /** 相机的可视区（世界坐标）。 */
  readonly view: QuestViewport;
  /** 屏幕安全边界内缩，默认 `QUEST_EDGE_INSET`。 */
  readonly inset?: number;
  /**
   * 设备安全区（设计 px，来自 `UIRoot.safeAreaInsets`）。
   *
   * 逐边加到 `inset` 上，避免刘海/手势条盖住屏幕边缘的箭头；省略 = 无安全区。
   */
  readonly safeInsets?: QuestSafeInsets;
  /** 主角↔目标最小屏幕距离，默认 `QUEST_MIN_PLAYER_DISTANCE`。 */
  readonly minPlayerDistance?: number;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** 世界坐标 → 屏幕（设计）坐标；相机 zoom 固定 1，见文件头。 */
export function worldToScreen(view: QuestViewport, point: MapPoint): MapPoint {
  return { x: point.x - view.x, y: point.y - view.y };
}

/** 目标在不在相机可视区里（闭区间；被 UI 遮住也算在屏幕内）。 */
export function isTargetOnScreen(view: QuestViewport, target: MapPoint): boolean {
  return (
    target.x >= view.x &&
    target.x <= view.x + view.width &&
    target.y >= view.y &&
    target.y <= view.y + view.height
  );
}

/**
 * 线段（主角屏幕坐标 → 目标屏幕坐标）与安全矩形的交点。
 *
 * 目标一定在安全矩形之外；主角可能贴在屏幕边缘，先把它钳进安全矩形，
 * 否则「从边界外出发」的线段会算出没有交点的结果。
 */
function edgeIntersection(
  from: MapPoint,
  to: MapPoint,
  bounds: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number },
): MapPoint | null {
  const { left, top, right, bottom } = bounds;
  if (right <= left || bottom <= top) return null;

  const start = { x: clamp(from.x, left, right), y: clamp(from.y, top, bottom) };
  const dx = to.x - start.x;
  const dy = to.y - start.y;

  // 逐轴求交，取最早穿过边界的那一次（目标在矩形外，所以一定有一次）。
  let t = Number.POSITIVE_INFINITY;
  if (dx !== 0) {
    if (to.x > right) t = Math.min(t, (right - start.x) / dx);
    if (to.x < left) t = Math.min(t, (left - start.x) / dx);
  }
  if (dy !== 0) {
    if (to.y > bottom) t = Math.min(t, (bottom - start.y) / dy);
    if (to.y < top) t = Math.min(t, (top - start.y) / dy);
  }
  // t = 0：主角正好压在安全边界上、目标就在同一侧外面——箭头落在主角所在的边线上即可。
  if (!Number.isFinite(t) || t < 0 || t > 1) return null;
  return { x: start.x + dx * t, y: start.y + dy * t };
}

/** 追踪目标此刻应该画星标、画边界箭头、还是不画。 */
export function placeQuestMarker(input: QuestMarkerInput): QuestMarkerPlacement {
  const { view, player, target, anchor } = input;
  if (!(view.width > 0) || !(view.height > 0)) {
    return { mode: 'hidden', reason: 'invalid-view' };
  }
  /**
   * 判定只按 worldView：目标在屏幕内但被 HUD 挡住**不算**屏幕外。
   * 判的是**星标的锚点**（留 `QUEST_MARKER_MARGIN`），不是脚底/物件中心——
   * 星钉在目标上方，用脚底判会让「目标刚进画面」时星被上边缘切掉半颗。
   */
  const margin = QUEST_MARKER_MARGIN;
  const anchorInView =
    anchor.x >= view.x + margin &&
    anchor.x <= view.x + view.width - margin &&
    anchor.y >= view.y + margin &&
    anchor.y <= view.y + view.height - margin;
  if (anchorInView) return { mode: 'target' };

  const inset = input.inset ?? QUEST_EDGE_INSET;
  const safe = input.safeInsets ?? NO_QUEST_SAFE_INSETS;
  const left = inset + safe.left;
  const top = inset + safe.top;
  const right = view.width - inset - safe.right;
  const bottom = view.height - inset - safe.bottom;
  if (right <= left || bottom <= top) return { mode: 'hidden', reason: 'invalid-view' };
  const minDistance = input.minPlayerDistance ?? QUEST_MIN_PLAYER_DISTANCE;
  const from = worldToScreen(view, player);
  /**
   * 连线终点：默认是**目标点**（需求的字面口径）。唯一例外是「目标点还在屏内、
   * 但星标已经被上边缘切掉」——这时目标点在视口里，连线根本穿不出边界，
   * 只能改用星标锚点求交，箭头才会指向「往上一点」。
   */
  const to = worldToScreen(view, isTargetOnScreen(view, target) ? anchor : target);
  // 玩家就站在「刚出屏」的目标旁边：方向会来回抖，宁可不画。
  if (Math.hypot(to.x - from.x, to.y - from.y) < minDistance) {
    return { mode: 'hidden', reason: 'too-close' };
  }

  const at = edgeIntersection(from, to, { left, top, right, bottom });
  if (at === null) return { mode: 'hidden', reason: 'invalid-view' };
  return { mode: 'edge', at, angle: Math.atan2(to.y - from.y, to.x - from.x) };
}
