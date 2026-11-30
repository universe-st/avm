import { describe, expect, it } from 'vitest';
import type { BattleSetup, BattleState } from '../src/battle/types';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';
import { applyBattleAction, createBattle } from '../src/battle/core/battle';

function setup(): BattleSetup {
  return {
    ...CH01_KITCHEN_BATTLE,
    party: [{ ...CH01_KITCHEN_BATTLE.party[0]!, willMax: 2, crit: 0 }],
    enemies: [
      { ...CH01_KITCHEN_BATTLE.enemies[0]!, hp: 500, atk: 0, dodge: 0, crit: 0, slot: 'center' },
    ],
  };
}

function forcePlayer(state: BattleState): BattleState {
  return { ...state, phase: 'player', activeId: state.party[0]!.id, pendingMove: null };
}

describe('battle will', () => {
  it('starts full, spends on skills, recovers on wait', () => {
    const s = setup();
    let state = forcePlayer(createBattle(s));
    expect(state.party[0]!.will).toBe(2);
    state = applyBattleAction(state, { kind: 'attack', skillId: 'player.jielitusi', targetId: state.enemies[0]!.id }, s).state;
    expect(state.party[0]!.will).toBe(1);
    state = forcePlayer(state);
    state = applyBattleAction(state, { kind: 'attack', skillId: 'player.jielitusi', targetId: state.enemies[0]!.id }, s).state;
    expect(state.party[0]!.will).toBe(0);
    state = forcePlayer(state);
    state = applyBattleAction(state, { kind: 'wait' }, s).state;
    expect(state.party[0]!.will).toBe(1);
  });

  it('rejects skills when will is insufficient', () => {
    const s = setup();
    let state = forcePlayer(createBattle(s));
    state = { ...state, party: state.party.map((unit) => ({ ...unit, will: 0 })) };
    const result = applyBattleAction(
      state,
      { kind: 'attack', skillId: 'player.jielitusi', targetId: state.enemies[0]!.id },
      s,
    );
    expect(result.events).toEqual([]);
    expect(result.state).toBe(state);
  });

  it('recovers 1 when hit while guarding', () => {
    const s = setup();
    let state = forcePlayer(createBattle(s));
    state = {
      ...state,
      party: state.party.map((unit) => ({ ...unit, guarding: true, will: 0, dodge: 0 })),
      phase: 'enemy',
      activeId: state.enemies[0]!.id,
    };
    const result = applyBattleAction(state, { kind: 'enemy-act' }, s);
    const hit = result.events.find((event) => event.kind === 'enemy-skill' && event.hit);
    expect(hit).toBeDefined();
    expect(result.state.party[0]!.will).toBe(1);
  });
});
