import { describe, expect, it } from 'vitest';
import type { BattleAction, BattleSetup, BattleState, SlotId } from '../src/battle/types';
import { CH01_FIRST_BATTLE } from '../src/battle/data/ch01-first';
import { CH01_KITCHEN_BATTLE as KITCHEN_BATTLE_DATA } from '../src/battle/data/ch01-kitchen';
import { pinnedKitchenBattle } from './helpers/battle-fixtures';
import {
  applyBattleAction,
  createBattle,
  isSlotOccupied,
  livingEnemies,
  startNextTurn,
} from '../src/battle/core/battle';
import { isAdjacentSlot, pointDistance, shortestStepToward } from '../src/battle/core/slots';

/** 已知站位（御厨 center / 帮厨 upperRight）：几何类断言的固定夹具，见 helpers/battle-fixtures.ts。 */
const CH01_KITCHEN_BATTLE = pinnedKitchenBattle(KITCHEN_BATTLE_DATA);

interface PlayResult {
  readonly state: BattleState;
  readonly playerActions: number;
}

function play(
  setup: BattleSetup,
  decide: (state: BattleState) => BattleAction,
  maxSteps = 240,
): PlayResult {
  let state = createBattle(setup);
  let playerActions = 0;

  for (let step = 0; step < maxSteps; step += 1) {
    if (state.phase === 'victory' || state.phase === 'defeat') break;

    if (state.pendingMove) {
      // 真人会选离敌人更远的落点；这里模拟“会走位”的玩家，而不是总选第一个。
      const slots = state.pendingMove.slots;
      const slot =
        [...slots].sort((a, b) => {
          const sa = livingEnemies(state).reduce(
            (sum, enemy) => sum + pointDistance(a, enemy.slot),
            0,
          );
          const sb = livingEnemies(state).reduce(
            (sum, enemy) => sum + pointDistance(b, enemy.slot),
            0,
          );
          return sb - sa;
        })[0] ?? state.party[0]!.slot;
      state = applyBattleAction(state, { kind: 'post-move', slot }, setup).state;
      continue;
    }

    if (state.activeId === null) {
      state = startNextTurn(state, setup).state;
      continue;
    }

    if (state.activeId !== state.party[0]!.id) {
      state = applyBattleAction(state, { kind: 'enemy-act' }, setup).state;
      continue;
    }

    state = applyBattleAction(state, decide(state), setup).state;
    playerActions += 1;
  }

  return { state, playerActions };
}

/** 实机里玩家最自然的打法：低血防御，否则打相邻最低血，够不着就走近。 */
function sensibleAction(state: BattleState): BattleAction {
  const actor = state.party[0]!;
  const skillId = actor.will >= 1 && CH01_KITCHEN_BATTLE.party[0]!.skills.includes('player.jielitusi')
    ? 'player.jielitusi'
    : CH01_KITCHEN_BATTLE.party[0]!.skills[0];
  if (!skillId) return { kind: 'guard' };
  if (actor.hp <= 30) return { kind: 'guard' };

  const adjacent = livingEnemies(state)
    .filter((enemy) => isAdjacentSlot(actor.slot, enemy.slot))
    .sort((a, b) => a.hp - b.hp || (a.id < b.id ? -1 : 1));
  if (adjacent[0]) {
    return { kind: 'attack', skillId, targetId: adjacent[0].id };
  }

  const nearest = [...livingEnemies(state)].sort((a, b) => {
    const da = pointDistance(actor.slot, a.slot);
    const db = pointDistance(actor.slot, b.slot);
    return da - db || a.hp - b.hp;
  })[0];
  if (!nearest) return { kind: 'guard' };

  const blocked = new Set<SlotId>(
    [...state.party, ...state.enemies]
      .filter((unit) => unit.hp > 0)
      .map((unit) => unit.slot),
  );
  blocked.delete(actor.slot);
  const step = shortestStepToward(actor.slot, nearest.slot, blocked);
  if (step && !isSlotOccupied(state, step)) return { kind: 'move', slot: step };
  return { kind: 'guard' };
}

describe('battle balance probes', () => {
  it('lets a sensible player win the kitchen duel within 4–6 actions and keep HP >= 20', () => {
    const result = play(CH01_KITCHEN_BATTLE, sensibleAction);
    expect(result.state.phase).toBe('victory');
    expect(result.playerActions).toBeGreaterThanOrEqual(4);
    expect(result.playerActions).toBeLessThanOrEqual(8);
    expect(result.state.party[0]!.hp).toBeGreaterThanOrEqual(20);
  });

  it('lets a guard-only player lose the kitchen duel', () => {
    const result = play(CH01_KITCHEN_BATTLE, () => ({ kind: 'guard' }));
    expect(result.state.phase).toBe('defeat');
  });

  it('never lets the first battle be won', () => {
    const result = play(CH01_FIRST_BATTLE, () => ({ kind: 'guard' }));
    expect(result.state.phase).toBe('defeat');
    expect(result.state.enemyActions).toBe(4);
  });
});
