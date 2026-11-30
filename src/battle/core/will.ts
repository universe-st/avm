import type { BattleUnit } from '../types';

/** 意志回复（上限封顶，不溢出）。 */
export function recoverWill(unit: BattleUnit, amount = 1): BattleUnit {
  if (unit.willMax <= 0) return unit;
  const next = Math.min(unit.willMax, unit.will + Math.max(0, amount));
  return next === unit.will ? unit : { ...unit, will: next };
}

/** 消耗意志；不足返回 null（调用方拒绝行动）。 */
export function spendWill(unit: BattleUnit, amount: number): BattleUnit | null {
  const cost = Math.max(0, Math.floor(amount));
  if (cost <= 0) return unit;
  if (unit.will < cost) return null;
  return { ...unit, will: unit.will - cost };
}

export function willLabel(unit: BattleUnit): string {
  const max = Math.max(0, unit.willMax);
  if (max <= 0) return '';
  const filled = Math.max(0, Math.min(max, unit.will));
  return `${'●'.repeat(filled)}${'○'.repeat(max - filled)}`;
}
