import { dodgeChance } from '../../rpg/attributes';

/**
 * 闪避（纯函数）。
 *
 * 公式唯一真值在 `src/rpg/attributes.ts`：闪避点 x 为整数，
 * 闪避率 = 1 - 200/(3x+200)。x=0 → 0%；x=100 → 60%；x→∞ 接近 100%。
 */
export { dodgeChance };

/** 给 UI 的整数百分比（100 点 → 60）。 */
export function dodgePercent(dodge: number): number {
  return Math.round(dodgeChance(dodge) * 100);
}
