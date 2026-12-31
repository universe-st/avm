import type { BattlePoint } from './layout';
import { meleeStrikePoint } from './layout';

/**
 * 帝心所钟代承的动画几何（2026-12-31 邮件 uid=293）。
 *
 * 当玩家选中蒋妃、实际伤害由相邻友方代承时，表现层按「玩家仍打蒋妃、友方抢到刀前挡刀」来演：
 * - 玩家（周全）仍沿「自己槽位 → 蒋妃槽位」的连线冲刺出招，**不再**改朝挡刀友方所在槽位；
 * - 挡刀友方离开自己的槽位，移动到这条攻击线上、蒋妃身前的拦截点吃下这一击，之后再退回原位。
 *
 * 纯几何（设计坐标，无 Phaser）：场景接线与单测 / 验收读数共用这一份，不把比例散落在场景里。
 */
export const DIXIN_INTERCEPT = {
  /**
   * 拦截点离蒋妃脚底的距离 = 「玩家刀位 → 蒋妃」剩余距离 × 该比例
   * （0 = 蒋妃脚下，1 = 玩家刀位；0.5 即夹在蒋妃与玩家刀锋正中间）。
   */
  gapRatio: 0.5,
  /** 拦截点离蒋妃脚底的最小距离（设计 px）：短屏也不贴到蒋妃脚上。 */
  minOffset: 18,
  /** 挡刀友方抢到拦截点的时长（ms，未除 actionSpeed；与玩家冲刺同一拍起跑、先落地）。 */
  enterMs: 115,
  /** 挡刀友方退回自己槽位的时长（ms，未除 actionSpeed；与玩家收势同拍）。 */
  returnMs: 125,
} as const;

export interface DixinRedirectAnimationPlan {
  /** 玩家冲刺落点：朝原先选中的蒋妃方向，沿用近身攻击的贴身规则。 */
  readonly playerStrike: BattlePoint;
  /** 挡刀友方的拦截点：在「蒋妃 → 玩家刀位」连线上、蒋妃前方。 */
  readonly intercept: BattlePoint;
  /** 玩家出招朝向（true = 朝右）：按蒋妃位置判断，而不是挡刀友方所在槽位。 */
  readonly facesRight: boolean;
}

export interface DixinRedirectAnimationInput {
  /** 玩家出招前所在槽位的脚底坐标。 */
  readonly from: BattlePoint;
  /** 原先选中的蒋妃槽位脚底坐标。 */
  readonly intended: BattlePoint;
  /** 相邻点位间距 `layout.spacing`。 */
  readonly spacing: number;
}

/**
 * 计算一次帝心所钟代承的动画落点。
 *
 * - `playerStrike`：与直接攻击蒋妃时同一套 `meleeStrikePoint`（冲刺到蒋妃身旁）。
 * - `intercept`：从蒋妃脚底沿「蒋妃 → 玩家刀位」方向、按 `DIXIN_INTERCEPT` 取远的点，
 *   保证严格落在玩家刀锋与蒋妃之间；点到线的距离为 0。
 * - 玩家与蒋妃同点 / 坐标非法 / 间距退化为 0 时返回 `null`，调用方回退既有动画行为。
 */
export function planDixinRedirectAnimation(
  input: DixinRedirectAnimationInput,
): DixinRedirectAnimationPlan | null {
  const { from, intended, spacing } = input;
  const coords = [from.x, from.y, intended.x, intended.y];
  if (coords.some((value) => !Number.isFinite(value))) return null;
  const lineDistance = Math.hypot(from.x - intended.x, from.y - intended.y);
  if (!Number.isFinite(lineDistance) || lineDistance < 1) return null;
  const playerStrike = meleeStrikePoint(from, intended, spacing);
  const dx = playerStrike.x - intended.x;
  const dy = playerStrike.y - intended.y;
  const gap = Math.hypot(dx, dy);
  if (!Number.isFinite(gap) || gap < 1) return null;
  const offset = Math.min(
    Math.max(gap * DIXIN_INTERCEPT.gapRatio, DIXIN_INTERCEPT.minOffset),
    gap,
  );
  const intercept: BattlePoint = {
    x: Math.round(intended.x + (dx / gap) * offset),
    y: Math.round(intended.y + (dy / gap) * offset),
  };
  return {
    playerStrike,
    intercept,
    facesRight: intended.x >= from.x,
  };
}
