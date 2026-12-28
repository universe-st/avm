import type { BattleStatus, BattleUnit, SkillStatModifier } from '../types';

/**
 * 战斗内临时属性修正（暴击点 / 闪避点）的唯一口径。
 *
 * - `effectiveCrit` / `effectiveDodge` = 基础值 + 全部状态增减，夹到 ≥0；
 * - 状态到期：目标完成一次自己的行动时统一扣 1（`appliedSeq` 相同的同回合自增益不扣），
 *   扣到 0 移除。`turns: 1` 即「持续到目标下一回合结束」。
 * - 同一 `id` 重复施加刷新持续时间，不叠加数值。
 */

export function statusTotals(
  unit: Pick<BattleUnit, 'statuses'>,
): { readonly crit: number; readonly dodge: number } {
  let crit = 0;
  let dodge = 0;
  for (const status of unit.statuses ?? []) {
    crit += status.critDelta;
    dodge += status.dodgeDelta;
  }
  return { crit, dodge };
}

export function effectiveCrit(unit: Pick<BattleUnit, 'crit' | 'statuses'>): number {
  return Math.max(0, Math.round(unit.crit + statusTotals(unit).crit));
}

export function effectiveDodge(unit: Pick<BattleUnit, 'dodge' | 'statuses'>): number {
  return Math.max(0, Math.round(unit.dodge + statusTotals(unit).dodge));
}

export function makeStatus(
  skillId: string,
  skillName: string,
  sourceId: string,
  modifier: SkillStatModifier,
  appliedSeq: number,
): BattleStatus {
  return {
    id: skillId,
    skillId,
    name: skillName,
    sourceId,
    critDelta: modifier.critDelta,
    dodgeDelta: modifier.dodgeDelta,
    remainingTurns: Math.max(1, Math.floor(modifier.turns)),
    appliedSeq,
  };
}

/** 施加/刷新一条状态：同 id 刷新持续时间（取较大剩余行动数），不叠加。 */
export function applyStatus(unit: BattleUnit, status: BattleStatus): BattleUnit {
  const list = unit.statuses ?? [];
  const existing = list.find((entry) => entry.id === status.id);
  const next = existing
    ? list.map((entry) =>
        entry.id === status.id
          ? {
              ...status,
              remainingTurns: Math.max(entry.remainingTurns, status.remainingTurns),
            }
          : entry,
      )
    : [...list, status];
  return { ...unit, statuses: next };
}

/** 单位完成一次自己的行动后调用：同行动内刚施加的状态不扣，其余 −1 并清理到期项。 */
export function tickStatusesOnActionEnd(unit: BattleUnit, actionSeq: number): BattleUnit {
  const list = unit.statuses;
  if (!list || list.length === 0) return unit;
  const next = list
    .map((status) =>
      status.appliedSeq === actionSeq
        ? status
        : { ...status, remainingTurns: status.remainingTurns - 1 },
    )
    .filter((status) => status.remainingTurns > 0);
  return { ...unit, statuses: next };
}
