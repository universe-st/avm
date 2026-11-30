import { describe, expect, it } from 'vitest';
import {
  grantPrepLoot,
  normalizeRunState,
  itemCount,
  settleBattle,
  starterRun,
  useFieldItem,
} from '../src/rpg/run-state';
import { maxHpForLevel } from '../src/rpg/level';

describe('run state', () => {
  it('drops malformed entries without discarding later valid buffs', () => {
    const base = starterRun();
    const run = normalizeRunState({
      ...base,
      inventory: { toString: 9, bun: 2 },
      activeBuffs: [null, { itemId: 'spicy', battlesLeft: 2, critBonus: 3 }],
    });
    expect(run?.inventory).toEqual({ bun: 2 });
    expect(run?.activeBuffs).toHaveLength(1);
    expect(run?.activeBuffs[0]).toMatchObject({ itemId: 'spicy', battlesLeft: 2 });
  });

  it('starts with phone, full HP and level 1', () => {
    const run = starterRun();
    expect(run.party[0]).toMatchObject({ level: 1, exp: 0, hp: 100 });
    expect(itemCount(run, 'phone')).toBe(1);
    expect(run.activeBuffs).toEqual([]);
  });

  it('grants prep loot once', () => {
    let run = grantPrepLoot(starterRun(), 'bed');
    expect(itemCount(run, 'spicy')).toBe(3);
    run = grantPrepLoot(run, 'bed');
    expect(itemCount(run, 'spicy')).toBe(3);

    run = grantPrepLoot(run, 'desk');
    expect(itemCount(run, 'bun')).toBe(10);
    expect(itemCount(run, 'flour')).toBe(10);
  });

  it('uses spicy only when no same buff is active', () => {
    const run = grantPrepLoot(starterRun(), 'bed');
    const first = useFieldItem(run, 'spicy');
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(itemCount(first.run, 'spicy')).toBe(2);
    expect(first.run.activeBuffs[0]).toMatchObject({ critBonus: 3, battlesLeft: 5 });
    expect(useFieldItem(first.run, 'spicy')).toEqual({ ok: false, reason: 'same-buff' });
  });

  it('persists current HP and awards exp on victory', () => {
    const run = starterRun();
    const result = settleBattle(run, {
      victory: true,
      party: [{ id: 'zhou-quan', hp: 40 }],
      enemies: [{ level: 2 }, { level: 1 }],
      itemsUsed: {},
    });
    expect(result.expGained).toBe(59);
    expect(result.run.party[0]).toMatchObject({ level: 2, exp: 19 });
    expect(result.run.party[0]!.hp).toBe(52);
    expect(result.hpBefore).toBe(100);
    expect(result.hpAfter).toBe(52);
  });

  it('restores full HP on defeat and consumes used items + buff ticks', () => {
    const base = grantPrepLoot(starterRun(), 'bed');
    const used = useFieldItem(base, 'spicy');
    expect(used.ok).toBe(true);
    if (!used.ok) return;
    const withBun = { ...used.run, inventory: { ...used.run.inventory, bun: 2 } };
    const result = settleBattle(withBun, {
      victory: false,
      party: [{ id: 'zhou-quan', hp: 0 }],
      enemies: [{ level: 2 }],
      itemsUsed: { bun: 1 },
    });
    expect(result.run.party[0]!.hp).toBe(maxHpForLevel(1));
    expect(itemCount(result.run, 'bun')).toBe(1);
    expect(result.run.activeBuffs[0]!.battlesLeft).toBe(4);
  });
});
