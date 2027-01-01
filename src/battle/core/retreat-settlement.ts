import {
  maxHpForCharacter,
  removeItem,
  type RunStateV1,
} from '../../rpg/run-state';
import { tickActiveBuffs } from '../../rpg/items';
import type { BattleState } from '../types';

/**
 * 突围战（剧情主动撤退）的周目结算（纯函数）。
 *
 * 与 `settleBattle` 共用同一套消耗扣减原语：
 * - 背包道具：按 `state.itemsUsed` 用 `removeItem` 扣除（不返还战斗中吃掉的 bun / 扔出的 flour）；
 * - 持续 buff：用 `tickActiveBuffs` 剩余场次 −1（规则 34「每场战斗结束剩余场次 −1」，胜败撤退都算一场）；
 * - 当前 HP：写回战斗结束时的实际 HP（按有效最大生命夹取，下限 1 防止探索 0 HP，绝不回满到战前）；
 * - 经验 / 掉落：撤退不发经验也不发掉落（level / exp 原样保留）。
 */
export function settleBattleRetreat(
  run: RunStateV1,
  state: Pick<BattleState, 'party' | 'itemsUsed'>,
): RunStateV1 {
  let next: RunStateV1 = {
    ...Object.entries(state.itemsUsed).reduce(
      (current, [id, count]) => removeItem(current, id, count),
      run,
    ),
    activeBuffs: tickActiveBuffs(run.activeBuffs),
  };

  const party = next.party.map((character) => {
    // 只按 id 匹配；缺失时保持该角色原 HP（旧实现回退 state.party[0] 会把 0 号位 HP 写给别人）。
    // 与 `settleBattle`（rpg/run-state.ts）同一口径。
    const outcome = state.party.find((unit) => unit.id === character.id);
    if (!outcome) return character;
    const maxHp = maxHpForCharacter(next, character);
    const hp = Math.max(1, Math.min(maxHp, Math.floor(outcome.hp)));
    return { ...character, hp };
  });

  next = { ...next, party };
  return next;
}

/**
 * 幂等收尾助手：同一场战斗只结算一次（与 `settleBattleOnce` 的 `battleSettled` 闩同语义）。
 * `settled` 为 null 时执行 `settleBattleRetreat`；非 null 时原样返回已结算结果，绝不二次扣道具/扣 buff。
 */
export function settleBattleRetreatOnce(
  run: RunStateV1,
  state: Pick<BattleState, 'party' | 'itemsUsed'>,
  settled: RunStateV1 | null,
): RunStateV1 {
  return settled ?? settleBattleRetreat(run, state);
}
