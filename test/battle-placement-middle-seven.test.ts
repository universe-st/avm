import { describe, expect, it } from 'vitest';
import type { BattleEnemySetup, BattleSetup } from '../src/battle/types';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';
import { buildKitchenEncounter } from '../src/battle/data/kitchen-encounter';
import { BATTLE_SANDBOX_MULTI } from '../src/battle/data/sandbox-multi';
import { placeUnits } from '../src/battle/core/placement';
import {
  CORNER_SLOTS,
  MIDDLE_SEVEN_SLOTS,
  SLOT_ORDER,
  allSlots,
} from '../src/battle/core/slots';

/**
 * 遭遇战敌人初始站位：只在「中间七个点位」内随机（2026-12-05 邮件 uid=240）。
 *
 * 唯一真值 `MIDDLE_SEVEN_SLOTS`（四三四去掉四个角）；显式 `slot` 的敌人不受影响。
 * 这里守：集合本身 / 多 seed × 1..4 只怪 / 同 seed 复现 / 不与我方重叠 /
 * 显式点位优先 / 超容量明确报错 / 默认池 = middle-seven。
 */

const PARTY_SLOT = 'left' as const;

/** 把模板复制成 `count` 只「不写点位」的怪。 */
function spawns(count: number): BattleEnemySetup[] {
  const template = CH01_KITCHEN_BATTLE.enemies[0]!;
  return Array.from({ length: count }, (_value, index) => {
    const { slot: _slot, ...rest } = template;
    return { ...rest, id: `spawn-${index}` };
  });
}

function setupWith(enemies: BattleEnemySetup[], pool?: 'middle-seven' | 'any'): BattleSetup {
  const party = CH01_KITCHEN_BATTLE.party.map((unit, index) =>
    index === 0 ? { ...unit, slot: PARTY_SLOT } : unit,
  );
  return {
    ...CH01_KITCHEN_BATTLE,
    ...(pool === undefined ? {} : { enemySpawn: pool }),
    party,
    enemies,
  };
}

describe('MIDDLE_SEVEN_SLOTS：四三四去掉四个角', () => {
  it('is the exact seven middle points in spatial order', () => {
    expect(MIDDLE_SEVEN_SLOTS).toEqual([
      'upperLeft',
      'upperRight',
      'left',
      'center',
      'right',
      'lowerLeft',
      'lowerRight',
    ]);
    expect(MIDDLE_SEVEN_SLOTS).toHaveLength(7);
    expect(new Set(MIDDLE_SEVEN_SLOTS).size).toBe(7);
  });

  it('is exactly the complement of the four corners on the 11-point board', () => {
    expect(CORNER_SLOTS).toEqual([
      'upperFarLeft',
      'upperFarRight',
      'lowerFarLeft',
      'lowerFarRight',
    ]);
    expect(allSlots()).toHaveLength(11);
    expect(SLOT_ORDER.filter((slot) => !CORNER_SLOTS.includes(slot))).toEqual([
      ...MIDDLE_SEVEN_SLOTS,
    ]);
    for (const corner of CORNER_SLOTS) {
      expect(MIDDLE_SEVEN_SLOTS).not.toContain(corner);
    }
  });
});

describe('遭遇战初始站位只在中间七点', () => {
  it('keeps 1..4 enemies inside the middle seven for every seed', () => {
    for (let count = 1; count <= 4; count += 1) {
      for (let seed = 1; seed <= 24; seed += 1) {
        const placement = placeUnits(setupWith(spawns(count)), seed);
        expect(placement.partySlots[0], `seed=${seed}`).toBe(PARTY_SLOT);
        expect(placement.enemySlots).toHaveLength(count);
        for (const slot of placement.enemySlots) {
          expect(MIDDLE_SEVEN_SLOTS, `seed=${seed} count=${count}`).toContain(slot);
        }
      }
    }
  });

  it('never overlaps the party nor another enemy', () => {
    for (let seed = 1; seed <= 24; seed += 1) {
      const placement = placeUnits(setupWith(spawns(4)), seed);
      const all = [...placement.partySlots, ...placement.enemySlots];
      expect(new Set(all).size, `seed=${seed}`).toBe(all.length);
      // 玩家默认 left → 中七点实际只剩 6 个可用。
      expect(placement.enemySlots).not.toContain(PARTY_SLOT);
    }
  });

  it('reproduces the same arrangement for the same seed', () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const first = placeUnits(setupWith(spawns(3)), seed);
      const second = placeUnits(setupWith(spawns(3)), seed);
      expect(first).toEqual(second);
    }
  });

  it('varies across seeds (the spawn is really randomized)', () => {
    const arrangements = new Set<string>();
    for (let seed = 1; seed <= 24; seed += 1) {
      arrangements.add(placeUnits(setupWith(spawns(2)), seed).enemySlots.join(','));
    }
    expect(arrangements.size).toBeGreaterThan(1);
  });

  it('defaults to the middle seven when the setup omits enemySpawn', () => {
    const { enemySpawn: _omitted, ...withoutField } = CH01_KITCHEN_BATTLE;
    expect(withoutField).not.toHaveProperty('enemySpawn');
    for (let seed = 1; seed <= 12; seed += 1) {
      const placement = placeUnits({ ...withoutField, enemies: spawns(2) }, seed);
      for (const slot of placement.enemySlots) {
        expect(MIDDLE_SEVEN_SLOTS).toContain(slot);
      }
    }
  });

  it('keeps explicit story slots (corners included) untouched', () => {
    const enemies: BattleEnemySetup[] = [
      { ...spawns(1)[0]!, slot: 'lowerFarLeft' },
      { ...spawns(1)[0]!, id: 'explicit-b', slot: 'center' },
    ];
    const placement = placeUnits(setupWith(enemies), 3);
    expect(placement.enemySlots).toEqual(['lowerFarLeft', 'center']);
  });

  it('applies to the dynamic kitchen encounter and the multi sandbox', () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const encounter = buildKitchenEncounter({ chasers: 2 });
      expect(encounter.enemySpawn).toBe('middle-seven');
      const placement = placeUnits(encounter, seed);
      expect(placement.enemySlots).toHaveLength(4);
      for (const slot of placement.enemySlots) {
        expect(MIDDLE_SEVEN_SLOTS).toContain(slot);
      }
      const sandbox = placeUnits(BATTLE_SANDBOX_MULTI, seed);
      expect(sandbox.enemySlots).toHaveLength(3);
      for (const slot of sandbox.enemySlots) {
        expect(MIDDLE_SEVEN_SLOTS).toContain(slot);
      }
    }
  });
});

describe('中间七点放不下时的数据错误', () => {
  it('throws a clear error instead of spilling into the corners', () => {
    // 我方 1 人（left）→ 中七点只剩 6 个；7 只未指定点位的怪装不下。
    for (const seed of [1, 7, 99]) {
      expect(() => placeUnits(setupWith(spawns(7)), seed)).toThrow(/点位不足/);
      expect(() => placeUnits(setupWith(spawns(7)), seed)).toThrow(/中间七个点位/);
      expect(() => placeUnits(setupWith(spawns(7)), seed)).toThrow(/6 个空位/);
      expect(() => placeUnits(setupWith(spawns(7)), seed)).toThrow(/7 只未指定点位/);
    }
  });

  it('still fits 6 unplaced enemies next to one party member', () => {
    const placement = placeUnits(setupWith(spawns(6)), 1);
    expect(placement.enemySlots).toHaveLength(6);
    expect([...placement.partySlots, ...placement.enemySlots]).toHaveLength(7);
  });

  it("lets enemySpawn: 'any' use the four corners again", () => {
    const placement = placeUnits(setupWith(spawns(7), 'any'), 1);
    expect(placement.enemySlots).toHaveLength(7);
    const all = [...placement.partySlots, ...placement.enemySlots];
    expect(new Set(all).size).toBe(8);
    // 至少有一只被放到四角（7 只怪 + 中七点只有 6 个空位，必然溢出到角落）。
    expect(placement.enemySlots.some((slot) => CORNER_SLOTS.includes(slot))).toBe(true);
  });
});