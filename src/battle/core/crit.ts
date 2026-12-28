import { critChance, critMultiplier } from '../../rpg/attributes';
import type { BattleState, BattleUnit } from '../types';
import { battleRandom } from './rng';
import { effectiveCrit } from './status-effects';

/**
 * 暴击判定（确定性）。
 *
 * 与闪避用同一个 `battleRandom`，但 key 不同，互不消耗随机数；
 * 同 seed + seq + 攻击者/目标/技能永远得到同一结果。
 */
export interface CritResult {
  readonly crit: boolean;
  readonly chance: number;
  readonly multiplier: number;
}

export function rollCrit(
  state: BattleState,
  attacker: BattleUnit,
  target: BattleUnit,
  skillId: string,
): CritResult {
  const critPoints = effectiveCrit(attacker);
  const chance = critChance(critPoints);
  if (chance <= 0) return { crit: false, chance, multiplier: 1 };
  const roll = battleRandom(
    state.seed,
    state.seq + 1,
    `${attacker.id}:${target.id}:${skillId}:crit`,
  );
  const crit = roll < chance;
  return { crit, chance, multiplier: crit ? critMultiplier(critPoints) : 1 };
}
