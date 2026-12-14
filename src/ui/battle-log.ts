import { backstabFactor } from '../battle/core/damage';
import type { BattleLogEntry } from '../battle/types';

/** 回合横幅和受击转身仍可回查，不顶掉上一条行动。 */
export function battleSummary(log: readonly BattleLogEntry[]): string {
  for (let i = log.length - 1; i >= 0; --i) {
    if (log[i]!.detail) continue;
    const text = log[i]!.text;
    return text.length > 22 ? `${text.slice(0, 10)}…${text.slice(-11)}` : text;
  }
  return '';
}

/** 按追加位置编号。同一行动可以产生多条记录，seq 不能当唯一键。 */
export const LOG_PAGE_SIZE = 8;
export function battleLogPage(log: readonly BattleLogEntry[], requested: number) {
  const count = Math.max(1, Math.ceil(log.length / LOG_PAGE_SIZE));
  const page = Math.max(1, Math.min(count, requested));
  const start = (page - 1) * LOG_PAGE_SIZE;
  const lines = log.slice(start, start + LOG_PAGE_SIZE).map((entry, i) =>
    `${start + i + 1}　${entry.text}`);
  return { page, count, lines };
}

export function strikeBadge(crit?: boolean, backstab?: boolean, multiplier?: number): string {
  if (backstab) return crit ? '背袭 · 暴击' : `背袭 ×${backstabFactor(multiplier)}`;
  return crit ? '暴击' : '';
}
