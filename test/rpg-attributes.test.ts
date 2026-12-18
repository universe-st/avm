import { describe, expect, it } from 'vitest';
import {
  ATTRIBUTE_LABELS,
  ATTRIBUTE_ORDER,
  critChance,
  critDamageBonus,
  critMultiplier,
  dodgeChance,
  willMaxForLevel,
} from '../src/rpg/attributes';

describe('rpg attributes', () => {
  it('crit anchors: 10 → 10%, 100 → 80%, asymptote < 100%', () => {
    expect(critChance(0)).toBe(0);
    expect(critChance(10)).toBeCloseTo(0.1, 10);
    expect(critChance(100)).toBeCloseTo(0.8, 10);
    expect(critChance(1000)).toBeGreaterThan(0.98);
    expect(critChance(1000)).toBeLessThan(1);
    expect(critChance(20)).toBeGreaterThan(critChance(10));
    expect(critChance(200)).toBeGreaterThan(critChance(100));
  });

  it('crit damage: 10 → 1.2x, 100 → 2.0x, linear afterwards', () => {
    expect(critDamageBonus(10)).toBeCloseTo(0.2, 10);
    expect(critMultiplier(10)).toBeCloseTo(1.2, 10);
    expect(critDamageBonus(100)).toBeCloseTo(1, 10);
    expect(critMultiplier(100)).toBeCloseTo(2, 10);
    expect(critMultiplier(200) - critMultiplier(150)).toBeCloseTo(
      critMultiplier(150) - critMultiplier(100),
      10,
    );
  });

  it('keeps the existing dodge curve', () => {
    expect(dodgeChance(1)).toBeCloseTo(1 - 200 / 203, 10);
    expect(dodgeChance(100)).toBeCloseTo(0.6, 10);
    expect(dodgeChance(10000)).toBeLessThan(1);
  });

  it('will max = 2 + floor(level/10)', () => {
    expect(willMaxForLevel(1)).toBe(2);
    expect(willMaxForLevel(9)).toBe(2);
    expect(willMaxForLevel(10)).toBe(3);
    expect(willMaxForLevel(19)).toBe(3);
    expect(willMaxForLevel(20)).toBe(4);
  });

  it('attribute labels cover every key exactly once with a non-empty name', () => {
    expect(Object.keys(ATTRIBUTE_LABELS).sort()).toEqual([...ATTRIBUTE_ORDER].sort());
    for (const key of ATTRIBUTE_ORDER) {
      expect(ATTRIBUTE_LABELS[key].trim().length).toBeGreaterThan(0);
    }
  });
});
