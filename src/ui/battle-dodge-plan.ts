/**
 * 战斗「闪避」演出纯参数（无 Phaser / 无 DOM，Node 单测直接可跑）。
 *
 * 唯一口径（邮件 uid=274）：
 * - 「闪避」大字固定用 `DODGE_LABEL_TEXT`，字号/描边层级只在这里；
 *   2026-12-21 用户反馈「闪避两个字也不用那么大，小一些，原本一半的宽高就好」：
 *   主字 92→46、外圈 104→52、描边同比例减半，整字包围盒严格减半为 114×62（设计 px）；
 * - 落点位置 `planDodgeLabel()` 保证：不超出 720 设计宽、不压住头顶名字/血条
 *   （名字/血条在 `headPoint.y - 8 .. headPoint.y - 38` 一带，文字下沿至少让出 64px）；
 * - 音效与闪避节奏的毫秒数也只在这里，场景与特效模块都从这里取。
 */

import type { BattleEvent } from '../battle/types';

export const DODGE_LABEL_TEXT = '闪避';

/**
 * 闪避整套表现（位移 + 大字/音效/特效/轻震）的触发时机：
 * 攻击方本次攻击动作完成 **65%** 时（2026-12-21 用户追加反馈「闪避动作的触发时机在对方已经完成65%动作的时候」）。
 * 唯一真值，不要在场景/角色里另写 0.65。
 */
export const DODGE_TRIGGER_FRACTION = 0.65;

/** 按攻击动作总时长计算 65% 触发时刻（毫秒，四舍五入）；非正/非法时长回 0。 */
export function dodgeTriggerMs(actionMs: number): number {
  if (!Number.isFinite(actionMs) || actionMs <= 0) return 0;
  return Math.round(actionMs * DODGE_TRIGGER_FRACTION);
}

export type DodgeEvent = Extract<BattleEvent, { kind: 'dodge' }>;
export type DodgeAttackerEvent =
  | Extract<BattleEvent, { kind: 'attack' }>
  | Extract<BattleEvent, { kind: 'enemy-skill' }>;

/**
 * 相邻 `dodge` 与其后的攻击事件是否同一次闪避（供场景配对，不改 core 事件顺序）：
 * `dodged:true` 且 dodge.actorId === 攻击目标、dodge.attackerId === 攻击者、技能 id 相同。
 */
export function dodgePairsWithAttack(dodge: DodgeEvent, attacker: DodgeAttackerEvent): boolean {
  return attacker.dodged === true
    && dodge.actorId === attacker.targetId
    && dodge.attackerId === attacker.actorId
    && dodge.skillId === attacker.skillId;
}

export const DODGE_LABEL_STYLE = {
  /**
   * 主字（宣纸白）字号，设计 px。
   * 2026-12-21 用户反馈后由 92 减半到 46（整字包围盒由 228×124 减半到 114×62）。
   */
  mainSize: 46,
  /** 外圈鎏金描边字字号（略大，叠在主字下面形成金边）；由 104 减半到 52。 */
  rimSize: 52,
  mainStroke: 2,
  rimStroke: 10,
  /** 弹入峰值（含 Back.easeOut 过冲）的保险倍率：水平夹边时按这个放大后再留安全边。 */
  peakScale: 1.24,
  /** 左右安全边（设计 px）。 */
  edgeMargin: 18,
  /**
   * 字心相对闪避者头顶上移的距离。字高减半后由 144 收到 96：
   * 下沿 = headY - 96 + 31 = headY - 65，仍满足「下沿至少让出头顶 64px」，不再悬在高处。
   */
  aboveHead: 96,
  /** 文字包围盒下沿与头顶的距离（头顶名字/血条占用区之上）。 */
  minClearance: 64,
} as const;

/** 闪避演出时间表（毫秒，均按 1× 基准，实际播放除以 actionSpeed）。 */
export const DODGE_FX_TIMING = {
  /** 闪避动作让位给后续事件（`next`）的步长——沿用原版节奏。 */
  stepMs: 140,
  /** 角色从起格冲到落格的时长（必须早于 stepMs 结束）。 */
  moveMs: 90,
  /** 大字弹入（0.28 → 1.24）。 */
  enterMs: 150,
  /** 大字回弹（1.24 → 1.0）。 */
  settleMs: 110,
  /** 大字停留。 */
  holdMs: 150,
  /** 大字斜向飞出淡出。 */
  exitMs: 240,
  /** 减弱动效：静态大字停留与淡出。 */
  reducedHoldMs: 420,
  reducedFadeMs: 160,
  /** 起点多重拖影/落点余像寿命。 */
  ghostMs: 300,
  /** 路径弧光、速度线。 */
  arcMs: 280,
  streakMs: 270,
  /** 落点冲击环/星芒/微粒。 */
  ringMs: 320,
  starburstMs: 340,
  sparkMs: 360,
  /** 镜头反馈（reduced 时 screenRumble 直接跳过）。 */
  rumbleMs: 110,
  rumbleIntensity: 0.0045,
  /** 角色落点高光闪烁时长。 */
  flashMs: 90,
} as const;

export interface DodgePoint {
  readonly x: number;
  readonly y: number;
}

/** 起格 → 落格的单位方向；同点闪避回退为斜向上，避免除零。 */
export function normalizeDodgeDirection(from: DodgePoint, to: DodgePoint): DodgePoint {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length < 0.001) return { x: 0, y: -1 };
  return { x: dx / length, y: dy / length };
}

/** 大字包围盒估算（含外圈描边）：2 个汉字 × 外圈字号 + 外圈描边。 */
export function dodgeLabelBox(): { readonly width: number; readonly height: number } {
  const chars = Array.from(DODGE_LABEL_TEXT).length;
  return {
    width: chars * Math.max(DODGE_LABEL_STYLE.mainSize, DODGE_LABEL_STYLE.rimSize) + DODGE_LABEL_STYLE.rimStroke,
    height: DODGE_LABEL_STYLE.rimSize + DODGE_LABEL_STYLE.rimStroke,
  };
}

export interface DodgeLabelPlanInput {
  /** 闪避者落点脚底 x。 */
  readonly x: number;
  /** 闪避者落点头顶 y（`actor.headPoint.y`）。 */
  readonly headY: number;
  readonly designWidth?: number;
  readonly fieldTop?: number;
  readonly fieldBottom?: number;
  /** 可选：真实量出来的文字宽高（未传用 `dodgeLabelBox()`）。 */
  readonly textWidth?: number;
  readonly textHeight?: number;
}

export interface DodgeLabelPlan {
  /** 大字中心（设计坐标）。 */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  /** `above` = 头顶上方（默认）；`side` = 上方垂直空间不足时改到闪避者侧旁（仍避开名字/血条）。 */
  readonly mode: 'above' | 'side';
}

/**
 * 大字「闪避」的落点：对准闪避者，整体上移到头顶名字/血条与行动表之下。
 * 水平方向夹在 720 设计框内（含安全边），绝不越界。
 */
export function planDodgeLabel(input: DodgeLabelPlanInput): DodgeLabelPlan {
  const designWidth = input.designWidth ?? 720;
  const box = dodgeLabelBox();
  const width = Math.max(box.width, input.textWidth ?? box.width);
  const height = Math.max(box.height, input.textHeight ?? box.height);
  const halfW = width / 2;
  const halfH = height / 2;
  // 水平夹边按弹入峰值倍率放大后的半宽算，保证放大到 1.24×（过冲）时也不越出 720 设计框。
  const peakPad = halfW * (DODGE_LABEL_STYLE.peakScale - 1);
  const minX = DODGE_LABEL_STYLE.edgeMargin + halfW + peakPad;
  const maxX = Math.max(minX, designWidth - DODGE_LABEL_STYLE.edgeMargin - halfW - peakPad);

  const plannedY = input.headY - DODGE_LABEL_STYLE.aboveHead;
  const headSafeMax = input.headY - DODGE_LABEL_STYLE.minClearance - halfH;
  const fieldMin = input.fieldTop === undefined ? -Infinity : input.fieldTop + halfH + 8;
  const fieldMax = input.fieldBottom === undefined ? Infinity : input.fieldBottom - halfH - 8;
  const upper = Math.min(headSafeMax, fieldMax);
  const aboveY = Math.min(upper, Math.max(fieldMin, plannedY));
  const fitsAbove = fieldMin <= upper && aboveY >= fieldMin && aboveY <= upper;
  let x: number;
  let y: number;
  let mode: 'above' | 'side';
  if (fitsAbove) {
    x = Math.min(maxX, Math.max(minX, input.x));
    y = aboveY;
    mode = 'above';
  } else {
    // 头顶上方塞不下（安全区把页眉压低 / 极端矮屏）：改到闪避者侧旁，
    // 与头顶名字/血条横向让开（血条半宽 65 + 间距），字身仍贴着闪避者。
    y = Math.min(fieldMax, Math.max(fieldMin, input.headY - 22));
    const gap = 76 + halfW + peakPad;
    const preferRight = input.x < designWidth / 2;
    const preferred = preferRight ? input.x + gap : input.x - gap;
    const alternate = preferRight ? input.x - gap : input.x + gap;
    const pick = preferred >= minX && preferred <= maxX ? preferred : alternate;
    x = Math.min(maxX, Math.max(minX, pick));
    mode = 'side';
  }

  return {
    x: Math.round(x),
    y: Math.round(y),
    width,
    height,
    left: Math.round(x - halfW),
    right: Math.round(x + halfW),
    top: Math.round(y - halfH),
    bottom: Math.round(y + halfH),
    mode,
  };
}
