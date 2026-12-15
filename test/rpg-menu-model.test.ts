import { describe, expect, it } from 'vitest';
import { RPG_UI_ASSET_KEYS } from '../src/assets/keys';
import { adoptRunState } from '../src/app/run-store';
import { expToNext, LEVEL_CAP, statsForLevel } from '../src/rpg/level';
import { starterRun, settleBattle, useFieldItem } from '../src/rpg/run-state';
import { itemRows, itemUseState, attributeCards, characterSummary } from '../src/ui/rpg-menu-model';

const run = {
  ...starterRun(),
  inventory: { phone: 1, spicy: 3, bun: 10, flour: 10 },
};
const zhou = run.party[0]!;

describe('rpg menu model', () => {
  it('builds all seven attribute cards with derived crit/dodge values', () => {
    const cards = attributeCards(run, zhou);
    expect(cards.map((card) => card.key)).toEqual([
      'hp',
      'atk',
      'defense',
      'dodge',
      'crit',
      'spd',
      'willpower',
    ]);
    expect(cards.find((card) => card.key === 'crit')?.value).toBe('10');
    expect(cards.find((card) => card.key === 'crit')?.current).toContain('10%');
    expect(cards.find((card) => card.key === 'crit')?.current).toContain('×1.20');
    expect(cards.find((card) => card.key === 'dodge')?.current).toContain('1.5%');
    expect(cards.find((card) => card.key === 'dodge')?.current).toContain('相邻空位');
    expect(cards.find((card) => card.key === 'hp')?.value).toBe('100 / 100');
  });

  it('summarizes the character for the hero header', () => {
    const summary = characterSummary(run, zhou);
    expect(summary.name).toBe('周全');
    expect(summary.level).toBe(1);
    expect(summary.maxHp).toBe(100);
    expect(summary.critRate).toBeGreaterThan(0);
  });

  it('uses the dedicated profile portrait and no growth on a legacy save without a run', () => {
    const legacy = adoptRunState(undefined, { preview: true });
    const hero = legacy.party[0]!;
    expect(characterSummary(legacy, hero)).toMatchObject({
      portraitKey: RPG_UI_ASSET_KEYS.profile.zhouQuan, role: '梦域行者', level: 1, accent: expect.any(Number),
    });
    expect(attributeCards(legacy, hero).every((card) => card.growth === 0)).toBe(true);
  });

  it('matches every real level-up including milestone gains, excluding battle damage and buff bonuses', () => {
    const resultOfUse = useFieldItem(run, 'spicy');
    if (!resultOfUse.ok) throw new Error(resultOfUse.reason);
    const boosted = resultOfUse.run;
    for (let level = 1; level < LEVEL_CAP; level++) {
      const current = { ...boosted, party: [{ ...zhou, level, hp: statsForLevel(level).hp }] };
      const result = settleBattle(current, {
        victory: true, party: [{ id: zhou.id, hp: 37 }], itemsUsed: {},
        enemies: [{ level, exp: expToNext(level) + 1 }],
      });
      expect(result.levelUps).toHaveLength(1);
      const hero = result.run.party[0]!;
      const summary = characterSummary(result.run, hero);
      const gains = result.levelUps[0]!.gains;
      expect(summary.hp).toBe(37 + gains.hp!);
      expect(summary.expCurrent).toBe(1);
      expect(summary.expNext).toBe(expToNext(level + 1));
      expect(summary.crit).toBe(statsForLevel(level + 1).crit + boosted.activeBuffs[0]!.critBonus);
      for (const card of attributeCards(result.run, hero)) {
        expect(card.growth).toBe(gains[card.key] ?? 0);
      }
    }
  });

  it('filters story and consumable rows', () => {
    expect(itemRows(run, 'all').map((row) => row.id)).toEqual(['phone', 'spicy', 'bun', 'flour']);
    expect(itemRows(run, 'story').map((row) => row.id)).toEqual(['phone']);
    expect(itemRows(run, 'consumable').map((row) => row.id)).toEqual(['spicy', 'bun', 'flour']);
  });

  it('explains why an item cannot be used', () => {
    expect(itemUseState(run, 'phone', true)).toMatchObject({ enabled: true });
    expect(itemUseState(run, 'bun', true)).toMatchObject({ enabled: false, reason: '战斗中使用' });
    expect(itemUseState(run, 'flour', true)).toMatchObject({ enabled: false, reason: '攻击时使用' });
    expect(itemUseState(run, 'spicy', false)).toMatchObject({ enabled: false, reason: '战斗中只读' });
  });

  it('blocks a second same-name field buff', () => {
    const active = {
      ...run,
      activeBuffs: [
        { id: 'b1', itemId: 'spicy' as const, name: '乃龙辣条', critBonus: 3, battlesLeft: 3 },
      ],
    };
    expect(itemUseState(active, 'spicy', true)).toMatchObject({
      enabled: false,
      reason: '同名效果未消失',
    });
  });
});
