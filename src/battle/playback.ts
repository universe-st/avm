import type { BattleEvent } from './types';
import { getSkill } from './data/skills';

export const BATTLE_SPEEDS = [1, 1.5, 2] as const;
export type BattleSpeed = typeof BATTLE_SPEEDS[number];

/** 只认已发布的演出，损坏设置不会生成无限增长的历史表。 */
export function parseSeenBattles(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((key): key is string => typeof key === 'string' &&
    (['opening', 'victory', 'defeat', 'item:flour'].includes(key) || getSkill(key)?.id === key)))];
}

/** 首见保护覆盖整次行动，包括闪避、突进和收招。 */
export function actionPlayback(events: readonly BattleEvent[], speed: BattleSpeed, seen: readonly string[]) {
  const first = events.flatMap(event => {
    const key = event.kind === 'attack' || event.kind === 'enemy-skill' ? event.skillId
      : event.kind === 'item-attack' ? `item:${event.itemId}` : null;
    return key && !seen.includes(key) ? [key] : [];
  });
  return { speed: first.length || events.some(e => e.kind === 'protocol') ? 1 : speed, first } as const;
}

export function enemyPauseMs(reduced: boolean, consecutive: boolean, speed: BattleSpeed): number {
  const duration = consecutive ? (reduced ? 70 : 160) : (reduced ? 140 : 420);
  return duration / speed;
}
