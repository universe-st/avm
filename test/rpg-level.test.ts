import { describe, expect, it } from 'vitest';
import { expToNext, grantExperience, statsForLevel } from '../src/rpg/level';

describe('rpg level', () => {
  it('exp curve anchors', () => {
    expect(expToNext(1)).toBe(40);
    expect(expToNext(2)).toBe(95);
    expect(expToNext(3)).toBe(162);
  });

  it('stat table anchors', () => {
    expect(statsForLevel(1)).toEqual({ hp: 100, atk: 16, defense: 2, dodge: 1, crit: 10, spd: 14, willpower: 2 });
    expect(statsForLevel(5)).toMatchObject({ hp: 148, crit: 16, spd: 16 });
    expect(statsForLevel(10)).toMatchObject({ hp: 208, atk: 34, crit: 23, spd: 19, willpower: 3 });
    expect(statsForLevel(20)).toMatchObject({ hp: 328, crit: 37, dodge: 7, willpower: 4 });
  });

  it('handles multi-level grant and carries remainder', () => {
    const result = grantExperience(1, 0, 156);
    expect(result.level).toBe(3);
    expect(result.exp).toBe(21);
    expect(result.gainedLevels.map((entry) => entry.to)).toEqual([2, 3]);
    expect(result.gainedLevels[0]!.gains.hp).toBe(12);
  });
});
