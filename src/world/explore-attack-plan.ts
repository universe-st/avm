import { CH01_Q_BACKSTAB } from '../assets/keys';
import { sequenceDuration } from '../battle/core/frame-sequence';
import { meleeStrikePoint } from '../battle/layout';
import { facingFromVector } from '../map/core/collision';
import type { Facing, MapPoint } from '../map/types';
import type { AttackFeedbackState } from '../ui/attack-target';

/**
 * 探索攻击反馈 / 演出的**纯参数与几何**（无 Phaser，可在 Node 单测）。
 *
 * 唯一真值仍是 `ExploreAttackController`；这里放的是它可以被单测的常量与纯函数：
 * 脚环/徽标尺寸与偏移、徽标相机边缘收拢 + 顶部避让、脚环落点、冲刺几何（朝向/镜像/落位）、
 * 出招时长（reduced / speed）、切换动效参数（reduced 下不放大不呼吸）。
 * 御膳房与慈宁宫都经控制器消费同一份，不许在场景里另抄一份数值或公式。
 */

/** 目标脚底环：椭圆尺寸与御膳房 A08 现状一致。 */
export const EXPLORE_ATTACK_RING_WIDTH = 156;
export const EXPLORE_ATTACK_RING_HEIGHT = 64;
/** 环心相对目标脚底的偏移；锁定角标贴在环下沿。 */
export const EXPLORE_ATTACK_RING_OFFSET_Y = 8;
export const EXPLORE_ATTACK_LOCK_OFFSET_Y = EXPLORE_ATTACK_RING_OFFSET_Y + EXPLORE_ATTACK_RING_HEIGHT / 2;
/** 徽标挂在目标头顶偏上、横向从名字两侧 56px 起（避开 `?`/`!` 气泡）。 */
export const EXPLORE_ATTACK_BADGE_OFFSET_X = 56;
export const EXPLORE_ATTACK_BADGE_OFFSET_Y = 280;
/** 徽标离相机左右边缘的最小内缩（设计 px）。 */
export const EXPLORE_ATTACK_BADGE_EDGE = 12;
/** 冲刺时长（未减弱动效）；`reduced` 下为 0，与御膳房现状一致。 */
export const EXPLORE_ATTACK_DASH_MS = 140;
/** 目标受击红闪色（与两处旧实现一致）。 */
export const EXPLORE_ATTACK_HIT_COLOR = 0xff3b30;
/** 刺击帧条整段时长：`CH01_Q_BACKSTAB.frameCount * frameMs`（8 × 55 = 440ms）。 */
export const EXPLORE_ATTACK_STRIP_MS = sequenceDuration(
  CH01_Q_BACKSTAB.frameCount,
  CH01_Q_BACKSTAB.frameMs,
);
/** 整段出招时长（冲刺 + 帧条）；慈宁宫的墙钟兜底用它算期限。 */
export function exploreStrikeDurationMs(reduced: boolean, speed = 1): number {
  const factor = Number.isFinite(speed) && speed > 0 ? speed : 1;
  const dash = reduced ? 0 : EXPLORE_ATTACK_DASH_MS / factor;
  return dash + EXPLORE_ATTACK_STRIP_MS / factor;
}

/** 相机的世界可见矩形（只需要这三条边）。 */
export interface AttackViewBounds {
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

export interface AttackBadgeLayout {
  readonly rightSide: boolean;
  readonly x: number;
  readonly y: number;
  readonly originX: 0 | 1;
}

/**
 * 徽标定位（纯函数）：优先挂在目标右侧（origin 0），右边放不下换左侧（origin 1），
 * 再按相机可见范围向内收；顶部不高于 `view.top + topReserve`（安全区 + 页眉/提示条）。
 * 等价于御膳房 A08 旧实现（`syncAttackFeedback`）里的同一组公式，行为逐字保持。
 */
export function exploreAttackBadgeLayout(
  anchor: MapPoint,
  textWidth: number,
  view: AttackViewBounds,
  topReserve: number,
): AttackBadgeLayout {
  const edge = EXPLORE_ATTACK_BADGE_EDGE;
  const rightSide = anchor.x + EXPLORE_ATTACK_BADGE_OFFSET_X + textWidth <= view.right - edge;
  const rawX = rightSide
    ? anchor.x + EXPLORE_ATTACK_BADGE_OFFSET_X
    : anchor.x - EXPLORE_ATTACK_BADGE_OFFSET_X;
  const minX = rightSide ? view.left + edge : view.left + edge + textWidth;
  const maxX = rightSide ? view.right - edge - textWidth : view.right - edge;
  const x = Math.min(Math.max(rawX, minX), maxX);
  const y = Math.max(anchor.y - EXPLORE_ATTACK_BADGE_OFFSET_Y, view.top + topReserve);
  return { rightSide, x, y, originX: rightSide ? 0 : 1 };
}

/** 脚环 / 锁定角标相对目标脚底的落点（纯函数）。 */
export function exploreAttackRingPose(anchor: MapPoint): {
  readonly ringX: number;
  readonly ringY: number;
  readonly lockX: number;
  readonly lockY: number;
} {
  return {
    ringX: anchor.x,
    ringY: anchor.y + EXPLORE_ATTACK_RING_OFFSET_Y,
    lockX: anchor.x,
    lockY: anchor.y + EXPLORE_ATTACK_LOCK_OFFSET_Y,
  };
}

export interface ExploreStrikePlan {
  readonly from: MapPoint;
  readonly target: MapPoint;
  /** 冲刺落位（`meleeStrikePoint`：只决定角色站哪，不参与判定）。 */
  readonly strike: MapPoint;
  readonly facing: Facing;
  /** 素材朝右；向左冲杀时镜像。 */
  readonly mirrored: boolean;
  readonly angle: number;
}

/** 冲刺的纯几何计划：朝向、镜像、落位；与场景/判定无关。 */
export function planExploreStrike(
  from: MapPoint,
  target: MapPoint,
  tileSize: number,
  fallbackFacing: Facing,
): ExploreStrikePlan {
  const angle = Math.atan2(target.y - from.y, target.x - from.x);
  const facing = facingFromVector(Math.cos(angle), Math.sin(angle), fallbackFacing);
  return {
    from: { x: from.x, y: from.y },
    target: { x: target.x, y: target.y },
    strike: meleeStrikePoint(from, target, tileSize),
    facing,
    mirrored: Math.cos(angle) < 0,
    angle,
  };
}

export interface AttackSwitchMotion {
  /** 徽标切换时的起始缩放；1 = 不放大（减弱动效）。 */
  readonly badgeScaleFrom: number;
  /** 徽标回弹时长；0 = 不建 tween。 */
  readonly badgeScaleMs: number;
  /** 可偷袭时脚底环是否呼吸（减弱动效下不呼吸）。 */
  readonly ringPulse: boolean;
  readonly ringPulseMs: number;
}

/**
 * 目标/状态切换动效的唯一参数表（纯函数）：减弱动效下只换字/换色，
 * 不放大、不呼吸、不建任何 tween；其余状态徽标短促放大，可偷袭时脚底环呼吸。
 */
export function exploreAttackSwitchMotion(
  reduced: boolean,
  state: AttackFeedbackState,
): AttackSwitchMotion {
  if (reduced) {
    return { badgeScaleFrom: 1, badgeScaleMs: 0, ringPulse: false, ringPulseMs: 0 };
  }
  return { badgeScaleFrom: 1.14, badgeScaleMs: 180, ringPulse: state === 'backstab', ringPulseMs: 780 };
}

