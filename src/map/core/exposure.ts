/**
 * 地图级「警觉度」纯逻辑（无 Phaser 依赖）。
 *
 * 和 `PatrolUnit.alert` 的区别（两者同时存在，别混）：
 * - `PatrolUnit.alert` 是**每只怪自己**的 0..1：它决定头顶 `?`/`!` 和要不要追你；
 * - 这里的 `exposure` 是**整张地图共用的 0..100**：被任何一道目光扫到都会涨，
 *   满格 = 被梦域驱逐（不进战斗；短转场后自动回到本次进入地图时的落点，不触发对话，见规则 41j）。
 *
 * 为什么要有第二套：只靠「被抓→打一场」时，玩家绕背失败一次还能打赢再接着走，
 * 「被看见」几乎没有成本。警觉度让「一直暴露在视线里」变成一条独立的失败路径。
 */

export const EXPOSURE_MAX = 100;
/**
 * 单只怪最近距离时的涨速（每秒）。
 *
 * 2026-11-29 实测调参：初版 22..46 / 上限 70 时，两只怪一起盯 **1.4 秒**就满格，
 * 玩家还没被追上就被吐出去了 —— 「被抓进战斗」那条路几乎走不到。现在：
 * 单只中距离约 5.4s、两只约 2.7s、三只以上封顶 2.4s，追击（4 格起约 1.3s 贴上）
 * 通常先到，战斗仍然是主路径。
 */
export const EXPOSURE_NEAR_RATE = 24;
/** 单只怪最远视距边缘时的涨速（每秒）。 */
export const EXPOSURE_FAR_RATE = 10;
/** 多只怪同时盯住时的总涨速上限（每秒）：三只以上不再线性叠加，避免瞬满。 */
export const EXPOSURE_RATE_CAP = 42;
/** 脱视线后的衰减速度（每秒）。 */
export const EXPOSURE_DECAY = 12;
/** 脱视线后的宽限时间：这段时间内不衰减（避免视线一闪一闪时数值抖动）。 */
export const EXPOSURE_GRACE_MS = 1200;

/** 潜行 0.55 / 走 1 / 跑 1.35 / 躲藏·伪装 0（与 `updatePatrols` 的 posture 同源）。 */
export const EXPOSURE_POSTURE = {
  hidden: 0,
  sneak: 0.55,
  walk: 1,
  run: 1.35,
} as const;

export interface ExposureState {
  /** 0..100。 */
  readonly value: number;
  /** 连续没被看见的毫秒数（用于宽限）。 */
  readonly unseenMs: number;
}

export interface ExposureInput {
  /** 正在「看见你」的怪数量；0 = 没人在看。 */
  readonly seenBy: number;
  /** 最近那只怪的远近系数 0..1（1 = 贴脸，0 = 视距边缘）。省略按 1。 */
  readonly proximity?: number;
  /** 姿态系数，见 `EXPOSURE_POSTURE`。0 = 躲藏/伪装（等于没被看见）。 */
  readonly posture: number;
  readonly dtMs: number;
}

export type ExposureStage = 'calm' | 'nervous' | 'alert' | 'critical';

export function initialExposure(): ExposureState {
  return { value: 0, unseenMs: 0 };
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * 当前每秒钟涨多少（含多怪封顶）；`seenBy <= 0` 或姿态为 0 时返回 0。
 *
 * 单独抽出来给 HUD 的「正在被盯」提示和单测用，避免测试自己再推一遍公式。
 */
export function exposureGainRate(input: Omit<ExposureInput, 'dtMs'>): number {
  const seenBy = Math.max(0, Math.floor(input.seenBy));
  const posture = clamp01(input.posture);
  if (seenBy === 0 || posture <= 0) return 0;
  const proximity = clamp01(input.proximity ?? 1);
  const perEnemy = EXPOSURE_FAR_RATE + (EXPOSURE_NEAR_RATE - EXPOSURE_FAR_RATE) * proximity;
  return Math.min(EXPOSURE_RATE_CAP, perEnemy * seenBy * posture);
}

/**
 * 推进一帧。
 *
 * - 被看见：按 `exposureGainRate` 涨，封顶 100，宽限计时清零；
 * - 没被看见：先走宽限，再按 `EXPOSURE_DECAY` 落，落到 0 为止。
 */
export function stepExposure(state: ExposureState, input: ExposureInput): ExposureState {
  const dtMs = Number.isFinite(input.dtMs) ? Math.max(0, input.dtMs) : 0;
  if (dtMs <= 0) return state;
  const dtSeconds = dtMs / 1000;
  const rate = exposureGainRate(input);
  if (rate > 0) {
    const value = Math.min(EXPOSURE_MAX, state.value + rate * dtSeconds);
    return { value, unseenMs: 0 };
  }
  const unseenMs = state.unseenMs + dtMs;
  if (unseenMs < EXPOSURE_GRACE_MS) {
    return { value: state.value, unseenMs };
  }
  const value = Math.max(0, state.value - EXPOSURE_DECAY * dtSeconds);
  return { value, unseenMs };
}

export function isExposureFull(state: ExposureState): boolean {
  return state.value >= EXPOSURE_MAX;
}

/** 0–100 分档：HUD 用颜色/文字，逻辑不读它。 */
export function exposureStage(state: ExposureState): ExposureStage {
  if (state.value >= 80) return 'critical';
  if (state.value >= 55) return 'alert';
  if (state.value >= 25) return 'nervous';
  return 'calm';
}

/** 0..1，给进度条用。 */
export function exposureRatio(state: ExposureState): number {
  return clamp01(state.value / EXPOSURE_MAX);
}