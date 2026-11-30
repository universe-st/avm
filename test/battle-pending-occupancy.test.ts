import { describe, expect, it } from 'vitest';
import type { BattleState } from '../src/battle/types';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';
import { applyBattleAction, createBattle } from '../src/battle/core/battle';

describe('pending landing occupancy', () => {
  it('rejects landing on a slot occupied after the killing blow', () => {
    const setup = CH01_KITCHEN_BATTLE;
    let state = createBattle(setup, 1);
    state = {
      ...state,
      activeId: state.party[0]!.id,
      phase: 'player',
      pendingMove: {
        actorId: state.party[0]!.id,
        targetId: state.enemies[0]!.id,
        targetSlot: 'center',
        slots: ['upperLeft'],
      },
      enemies: state.enemies.map((enemy, index) =>
        index === 0 ? { ...enemy, slot: 'upperLeft' } : enemy,
      ),
    } as BattleState;
    const result = applyBattleAction(state, { kind: 'post-move', slot: 'upperLeft' }, setup);
    expect(result.events).toEqual([]);
    expect(result.state).toBe(state);
  });
});
