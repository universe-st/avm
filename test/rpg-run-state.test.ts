import { describe, expect, it } from 'vitest';
import {
  grantPrepLoot,
  maxHpForCharacter,
  normalizeRunState,
  itemCount,
  previewRun,
  settleBattle,
  starterRun,
  statsForRun,
  useFieldItem,
} from '../src/rpg/run-state';
import { maxHpForLevel, statsForLevel } from '../src/rpg/level';
import { saveRunState } from '../src/app/run-store';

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
    expect(run.fragments).toEqual({});
    expect(run.money).toBe(0);
    expect(run.party[0]!.skillLevels).toEqual({});
    expect(run.party[0]!.heartNodes).toEqual([]);
  });

  it('reads a legacy save without fragments / money / skillLevels', () => {
    const legacy = {
      version: 1 as const,
      party: [{ id: 'zhou-quan', level: 2, exp: 3, hp: 50, skillIds: ['player.basic', 'player.jielitusi'] }],
      inventory: { phone: 1 },
      flags: {},
      activeBuffs: [],
    };
    const run = normalizeRunState(legacy);
    expect(run).not.toBeNull();
    expect(run!.fragments).toEqual({});
    expect(run!.money).toBe(0);
    expect(run!.party[0]!.skillLevels).toEqual({});
    // 心图（任务 3）：旧档没有 `heartNodes` 就按空数组补默认。
    expect(run!.party[0]!.heartNodes).toEqual([]);
    expect(statsForRun(run!, run!.party[0]!)).toEqual(statsForLevel(2));
  });

  it('normalizes untrusted fragments / money / skill levels', () => {
    const run = normalizeRunState({
      ...starterRun(),
      fragments: { 'emo.joy.shard': 3, 'nope.x': 4, 'emo.calm.shard': 0 },
      money: -5,
      party: [{
        ...starterRun().party[0]!,
        skillLevels: { 'player.jielitusi': 9, 'player.basic': 1, '': 4, other: 0 },
      }],
    });
    expect(run!.fragments).toEqual({ 'emo.joy.shard': 3 });
    expect(run!.money).toBe(0);
    // 上限 5；缺省 1 的条目不存。
    expect(run!.party[0]!.skillLevels).toEqual({ 'player.jielitusi': 5 });
  });

  it('derives effective stats through statsForRun / maxHpForCharacter', () => {
    const run = starterRun();
    const character = run.party[0]!;
    expect(statsForRun(run, character)).toEqual({
      hp: maxHpForLevel(1),
      atk: 16,
      defense: 2,
      dodge: 1,
      crit: 10,
      spd: 14,
      willpower: 2,
    });
    expect(maxHpForCharacter(run, character)).toBe(maxHpForLevel(1));
  });

  it('preview carries demo fragments and never writes to storage', () => {
    const run = previewRun();
    expect(run.fragments['emo.joy.shard']).toBe(2);
    expect(run.fragments['emo.angry.shard']).toBe(2);
    expect(run.fragments['emo.calm.shard']).toBe(2);
    // 心图（任务 3）的演示品格碎片与情绪碎片并存，互不覆盖。
    expect(run.fragments['virtue.kind.shard']).toBe(2);
    expect(run.fragments['virtue.brave.treasure']).toBe(2);
    expect(run.party[0]!.heartNodes).toEqual([]);

    const store = {
      data: new Map<string, string>(),
      getItem(key: string) { return this.data.get(key) ?? null; },
      setItem(key: string, value: string) { this.data.set(key, value); },
      removeItem(key: string) { this.data.delete(key); },
    };
    expect(saveRunState(run, { preview: true, storage: store })).toBe(false);
    expect(store.data.size).toBe(0);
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
    // 战败不是 0 经验：本场 39（Lv.1 打 Lv.2）→ 10% 向下取整 = 3。
    expect(result.expGained).toBe(3);
    expect(result.run.party[0]).toMatchObject({ level: 1, exp: 3 });
  });

  /**
   * 2026-12-12 邮件 uid=257：战败只发本场经验的 10%，但仍回满血。
   * 用户原话「战斗中被怪物击败，触发失败结算，弹出失败结算窗口，只有10%的经验。」
   */
  it('awards exactly 10% of the battle exp on defeat (floored)', () => {
    const result = settleBattle(starterRun(), {
      victory: false,
      party: [{ id: 'zhou-quan', hp: 0 }],
      // Lv.1 打 Lv.2(39) + Lv.1(20) = 59 → 5.9 → 5（向下取整，绝不超过 10%）。
      enemies: [{ level: 2 }, { level: 1 }],
      itemsUsed: {},
    });
    expect(result.expGained).toBe(5);
    expect(result.run.party[0]).toMatchObject({ level: 1, exp: 5 });
    expect(result.run.party[0]!.hp).toBe(maxHpForLevel(1));
    expect(result.hpAfter).toBe(maxHpForLevel(1));
  });

  it('floors the 10% : 39 exp → 3, never 4', () => {
    const result = settleBattle(starterRun(), {
      victory: false,
      party: [{ id: 'zhou-quan', hp: 1 }],
      enemies: [{ level: 2 }],
      itemsUsed: {},
    });
    expect(result.expGained).toBe(3);
  });

  it('10% exp can still level up — defeat refills to the NEW max HP', () => {
    const base = starterRun();
    // Lv.1 差 1 点升级（expToNext(1) = 40）。
    const run = { ...base, party: [{ ...base.party[0]!, level: 1, exp: 39, hp: 12 }] };
    const result = settleBattle(run, {
      victory: false,
      party: [{ id: 'zhou-quan', hp: 0 }],
      // Lv.1 打 Lv.1 = 20 → 10% = 2 → 39 + 2 = 41 → Lv.2 + 1。
      enemies: [{ level: 1 }],
      itemsUsed: {},
    });
    expect(result.expGained).toBe(2);
    expect(result.run.party[0]).toMatchObject({ level: 2, exp: 1, hp: maxHpForLevel(2) });
    expect(result.run.party[0]!.hp).toBeGreaterThan(maxHpForLevel(1));
    expect(result.hpAfter).toBe(maxHpForLevel(2));
    expect(result.levelUps).toEqual([expect.objectContaining({ from: 1, to: 2 })]);
  });

  it('0 exp on defeat does not crash and still refills HP', () => {
    const base = starterRun();
    const run = { ...base, party: [{ ...base.party[0]!, exp: 7, hp: 3 }] };
    const result = settleBattle(run, {
      victory: false,
      party: [{ id: 'zhou-quan', hp: 0 }],
      // 本场只有 5 点经验 → 10% = 0.5 → 0。
      enemies: [{ level: 1, exp: 5 }],
      itemsUsed: {},
    });
    expect(result.expGained).toBe(0);
    expect(result.run.party[0]).toMatchObject({ level: 1, exp: 7, hp: maxHpForLevel(1) });
    expect(result.levelUps).toEqual([]);
  });

  it('victory still grants the full battle exp (10% rule is defeat-only)', () => {
    const result = settleBattle(starterRun(), {
      victory: true,
      party: [{ id: 'zhou-quan', hp: 40 }],
      enemies: [{ level: 2 }, { level: 1 }],
      itemsUsed: {},
    });
    expect(result.expGained).toBe(59);
  });
});
