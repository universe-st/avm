import { describe, expect, it } from 'vitest';
import {
  battleExperience,
  enemyBaseExp,
  levelGapMultiplier,
  partyCompositeLevel,
} from '../src/rpg/exp';

describe('rpg exp', () => {
  it('base exp = 10 + 10 * level, overridable', () => {
    expect(enemyBaseExp({ level: 1 })).toBe(20);
    expect(enemyBaseExp({ level: 3 })).toBe(40);
    expect(enemyBaseExp({ level: 3, exp: 99 })).toBe(99);
  });

  it('gap multiplier rewards over-level and kills low-level farming', () => {
    expect(levelGapMultiplier(0)).toBe(1);
    expect(levelGapMultiplier(1)).toBeCloseTo(1.3);
    expect(levelGapMultiplier(5)).toBeCloseTo(2.5);
    expect(levelGapMultiplier(9)).toBeCloseTo(2.5);
    expect(levelGapMultiplier(-1)).toBe(0.75);
    expect(levelGapMultiplier(-5)).toBe(0.07);
    expect(levelGapMultiplier(-6)).toBe(0);
  });

  it('computes party level and battle total', () => {
    expect(partyCompositeLevel([1])).toBe(1);
    expect(partyCompositeLevel([1, 2])).toBe(2);
    const result = battleExperience([{ level: 2 }, { level: 1 }], 1);
    expect(result.total).toBe(59);
    expect(result.breakdown.map((entry) => entry.exp)).toEqual([39, 20]);
  });
});
