import { describe, expect, it } from 'vitest';
import { buildPartyFromRun, firstBattleParty } from '../src/battle/data/party';
import { starterRun } from '../src/rpg/run-state';
import { statsForLevel } from '../src/rpg/level';

describe('buildPartyFromRun', () => {
  it('carries current HP, level stats, will and active buff crit', () => {
    const base = starterRun();
    const run = {
      ...base,
      party: [{ ...base.party[0]!, level: 2, hp: 40 }],
      activeBuffs: [{ id: 'spicy', itemId: 'spicy' as const, name: '辣条', critBonus: 3, battlesLeft: 4 }],
    };
    const [unit] = buildPartyFromRun(run);
    expect(unit).toMatchObject({
      hp: 40,
      maxHp: statsForLevel(2).hp,
      level: 2,
      atk: statsForLevel(2).atk,
      crit: statsForLevel(2).crit + 3,
      willMax: statsForLevel(2).willpower,
    });
    expect(unit!.skills).toEqual(['player.basic', 'player.jielitusi']);
  });

  it('first battle strips all skills and will', () => {
    const [unit] = firstBattleParty();
    expect(unit!.skills).toEqual([]);
    expect(unit!.willMax).toBe(0);
  });
});
