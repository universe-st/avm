import { describe, expect, it } from 'vitest';
import type { BattleSetup, BattleState } from '../src/battle/types';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';
import { applyBattleAction, createBattle } from '../src/battle/core/battle';

function setup(hp = 50): BattleSetup {
  return {
    ...CH01_KITCHEN_BATTLE,
    party: [{ ...CH01_KITCHEN_BATTLE.party[0]!, hp, maxHp: 100, willMax: 2, crit: 0 }],
    enemies: [
      { ...CH01_KITCHEN_BATTLE.enemies[0]!, hp: 500, atk: 0, dodge: 0, crit: 10, slot: 'center' },
    ],
    items: { bun: 2, flour: 2 },
  };
}

function forcePlayer(state: BattleState): BattleState {
  return { ...state, phase: 'player', activeId: state.party[0]!.id, pendingMove: null };
}

describe('battle items', () => {
  it('bun heals a flat 20, consumes a turn and recovers 1 will', () => {
    const s = setup(40);
    let state = forcePlayer(createBattle(s));
    state = { ...state, party: state.party.map((unit) => ({ ...unit, will: 0 })) };
    const result = applyBattleAction(state, { kind: 'use-item', itemId: 'bun' }, s);
    const player = result.state.party[0]!;
    expect(player.hp).toBe(60);
    expect(player.will).toBe(1);
    expect(result.state.items.bun).toBe(1);
    expect(result.state.itemsUsed.bun).toBe(1);
    expect(result.events.some((event) => event.kind === 'heal')).toBe(true);
  });

  it('rejects bun at full HP', () => {
    const s = setup(100);
    const state = forcePlayer(createBattle(s));
    const result = applyBattleAction(state, { kind: 'use-item', itemId: 'bun' }, s);
    expect(result.events).toEqual([]);
    expect(result.state).toBe(state);
  });

  it('flour attacks, lowers crit, does not recover will, and counts as used', () => {
    const s = setup(80);
    let state = forcePlayer(createBattle(s));
    state = { ...state, party: state.party.map((unit) => ({ ...unit, will: 1 })) };
    const beforeEnemy = state.enemies[0]!;
    const result = applyBattleAction(
      state,
      { kind: 'attack-item', itemId: 'flour', targetId: beforeEnemy.id },
      s,
    );
    const afterEnemy = result.state.enemies[0]!;
    expect(afterEnemy.hp).toBeLessThan(beforeEnemy.hp);
    expect(afterEnemy.crit).toBe(Math.max(0, beforeEnemy.crit - 3));
    expect(result.state.party[0]!.will).toBe(1);
    expect(result.state.items.flour).toBe(1);
    expect(result.events.some((event) => event.kind === 'item-attack')).toBe(true);
  });

  it('attack items are not accepted by the battle item action', () => {
    const s = setup(80);
    const state = forcePlayer(createBattle(s));
    const result = applyBattleAction(state, { kind: 'use-item', itemId: 'flour' }, s);
    expect(result.events).toEqual([]);
  });
});
