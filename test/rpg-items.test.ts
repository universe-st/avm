import { describe, expect, it } from 'vitest';
import {
  MAX_ACTIVE_BUFFS,
  activeCritBonus,
  flourDamage,
  healAmount,
  itemUsableIn,
  planFieldUse,
  tickActiveBuffs,
  type ActiveBuff,
} from '../src/rpg/items';

describe('rpg items', () => {
  it('separates field / battle / attack contexts', () => {
    expect(itemUsableIn('spicy', 'field')).toBe(true);
    expect(itemUsableIn('spicy', 'battle')).toBe(false);
    expect(itemUsableIn('bun', 'battle')).toBe(true);
    expect(itemUsableIn('bun', 'attack')).toBe(false);
    expect(itemUsableIn('flour', 'attack')).toBe(true);
    expect(itemUsableIn('flour', 'battle')).toBe(false);
  });

  it('heal and flour values', () => {
    expect(healAmount(100)).toBe(30);
    expect(flourDamage(16, 3, false)).toBe(5);
    expect(flourDamage(16, 3, true)).toBe(3);
  });

  it('allows one same-name buff at a time, max 3 active', () => {
    const first = planFieldUse('spicy', 1, []);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(activeCritBonus(first.runBuffs)).toBe(3);
    const same = planFieldUse('spicy', 1, first.runBuffs);
    expect(same).toEqual({ ok: false, reason: 'same-buff' });

    const three: ActiveBuff[] = [
      { id: 'a', itemId: 'bun', name: 'A', critBonus: 1, battlesLeft: 2 },
      { id: 'b', itemId: 'flour', name: 'B', critBonus: 1, battlesLeft: 2 },
      { id: 'c', itemId: 'phone', name: 'C', critBonus: 1, battlesLeft: 2 },
    ];
    expect(three).toHaveLength(MAX_ACTIVE_BUFFS);
    expect(planFieldUse('spicy', 1, three)).toEqual({ ok: false, reason: 'too-many-buffs' });
  });

  it('ticks buff battles and removes expired', () => {
    const buffs: ActiveBuff[] = [
      { id: 'a', itemId: 'spicy', name: '辣条', critBonus: 3, battlesLeft: 2 },
      { id: 'b', itemId: 'spicy', name: '辣条', critBonus: 3, battlesLeft: 1 },
    ];
    expect(tickActiveBuffs(buffs)).toEqual([
      { id: 'a', itemId: 'spicy', name: '辣条', critBonus: 3, battlesLeft: 1 },
    ]);
  });
});
