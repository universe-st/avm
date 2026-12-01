import { describe, expect, it } from 'vitest';
import { starterRun } from '../src/rpg/run-state';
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
    expect(cards.find((card) => card.key === 'crit')?.short).toContain('10%');
    expect(cards.find((card) => card.key === 'dodge')?.short).toContain('1.5%');
    expect(cards.find((card) => card.key === 'hp')?.value).toBe('100 / 100');
  });

  it('summarizes the character for the hero header', () => {
    const summary = characterSummary(run, zhou);
    expect(summary.name).toBe('周全');
    expect(summary.level).toBe(1);
    expect(summary.maxHp).toBe(100);
    expect(summary.critRate).toBeGreaterThan(0);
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
