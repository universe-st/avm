import type { EngagementReason } from '../map/core/stealth';
import { AVM_STATE_COLORS, AVM_THEME } from '../theme/theme';

/**
 * 攻击目标反馈的唯一真值（2026-12-14 A08「偷袭与攻击状态强化」）。
 *
 * 用户原文（《游戏界面与操作优化分析》第 530–556 行）要求六态可分：
 * 没有目标 / 可以攻击 / 可以偷袭 / 敌人起疑 / 正在追击 / 伪装期间。
 *
 * - `attackStateFromReason()` 只把 `resolveEngagement()` 已经算出的 `reason` 映射成状态，
 *   **不重新判定**背后/警觉/先手；场景在按下 K 前也读同一个函数，反馈与结算不会分叉。
 * - 头顶徽标只讲「锁定了谁、现在是什么状态」，动作名和键位留在底部按钮：
 *   所以状态词用「背袭 / 交战 / 先手 / 遭遇」，不与按钮的「偷袭 / 攻击」重复。
 * - 颜色只取主题令牌（`AVM_THEME` / `AVM_STATE_COLORS`），不在这里写魔法色值。
 */
export type AttackFeedbackState = 'none' | 'attack' | 'backstab' | 'suspicious' | 'chase';

/** 除「没有目标」外的五态徽标词。 */
export const ATTACK_STATE_LABELS = {
  attack: '交战',
  backstab: '背袭',
  suspicious: '先手',
  chase: '遭遇',
} as const satisfies Record<Exclude<AttackFeedbackState, 'none'>, string>;

/** 把 `resolveEngagement().reason` 映射成玩家看到的状态；`null` = 没有目标。 */
export function attackStateFromReason(reason: EngagementReason | null): AttackFeedbackState {
  if (reason === null) return 'none';
  if (reason === 'backstab') return 'backstab';
  if (reason === 'chase') return 'chase';
  if (reason === 'suspicious') return 'suspicious';
  return 'attack';
}

/** 底部攻击键的动作名；键位由 `interactHint()` 拼，触屏自动省略。 */
export function attackVerbFor(state: AttackFeedbackState): '偷袭' | '攻击' {
  return state === 'backstab' ? '偷袭' : '攻击';
}

/**
 * 头顶目标徽标：`◆ 御厨 · 背袭`。
 *
 * 名字保留是为了「选中了哪一只」仍然读得出来（尤其多怪贴身时）；
 * 它不跟着按钮文案走，所以不会再出现「头顶 [K] 偷袭 + 底部 偷袭」两份动作。
 */
export function attackTargetHint(
  name: string,
  state: Exclude<AttackFeedbackState, 'none'>,
): string {
  return `◆ ${name} · ${ATTACK_STATE_LABELS[state]}`;
}

/** 状态色：金色=可偷袭、暗红=普通攻击、琥珀=先手、朱红=遭遇、灰=没有目标。 */
export function attackToneColor(state: AttackFeedbackState): number {
  switch (state) {
    case 'backstab':
      return AVM_THEME.colors.focusRing;
    case 'suspicious':
      return AVM_THEME.colors.warning;
    case 'chase':
      return AVM_STATE_COLORS.chase;
    case 'attack':
      return AVM_STATE_COLORS.attack;
    default:
      return AVM_THEME.colors.textDisabled;
  }
}

/** 目标脚底高亮环的透明度：可偷袭最亮，普通攻击最克制。 */
export function attackToneAlpha(state: AttackFeedbackState): number {
  switch (state) {
    case 'backstab':
      return 0.85;
    case 'suspicious':
      return 0.65;
    case 'chase':
      return 0.8;
    case 'attack':
      return 0.5;
    default:
      return 0;
  }
}
