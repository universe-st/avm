import { describe, expect, it } from 'vitest';
import type { BattleSetup, BattleState } from '../src/battle/types';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';
import { applyBattleAction, createBattle, startNextTurn } from '../src/battle/core/battle';

function critSetup(): BattleSetup {
  return {
    ...CH01_KITCHEN_BATTLE,
    party: [{ ...CH01_KITCHEN_BATTLE.party[0]!, crit: 100, willMax: 2 }],
    enemies: [
      {
        ...CH01_KITCHEN_BATTLE.enemies[0]!,
        hp: 500,
        atk: 0,
        defense: 0,
        dodge: 0,
        crit: 0,
        slot: 'center',
      },
    ],
  };
}

function playerTurn(state: BattleState, setup: BattleSetup): BattleState {
  let next = startNextTurn(state, setup).state;
  for (let i = 0; i < 20 && next.activeId !== next.party[0]!.id; i += 1) {
    next = applyBattleAction(next, { kind: 'enemy-act' }, setup).state;
    next = startNextTurn(next, setup).state;
  }
  return next;
}

describe('battle crit', () => {
  it('crit triggers at 100 points and multiplies damage', () => {
    const setup = critSetup();
    let found: ReturnType<typeof applyBattleAction> | null = null;
    for (let seed = 1; seed <= 40 && !found; seed += 1) {
      const state = playerTurn(createBattle(setup, seed), setup);
      if (state.activeId !== state.party[0]!.id) continue;
      const result = applyBattleAction(
        state,
        { kind: 'attack', skillId: 'player.jielitusi', targetId: state.enemies[0]!.id },
        setup,
      );
      if (result.events.some((event) => event.kind === 'attack' && event.crit)) found = result;
    }
    expect(found).not.toBeNull();
    const attack = found!.events.find((event) => event.kind === 'attack');
    expect(attack).toMatchObject({ kind: 'attack', crit: true, critMultiplier: 2 });
    expect(attack && 'amount' in attack ? attack.amount : 0).toBe(32);
  });

  it('same seed + same action is deterministic', () => {
    const setup = critSetup();
    const state = playerTurn(createBattle(setup, 7), setup);
    if (state.activeId !== state.party[0]!.id) return;
    const action = { kind: 'attack', skillId: 'player.jielitusi', targetId: state.enemies[0]!.id } as const;
    const first = applyBattleAction(state, action, setup);
    const second = applyBattleAction(state, action, setup);
    expect(JSON.stringify(first.events)).toBe(JSON.stringify(second.events));
  });
});
