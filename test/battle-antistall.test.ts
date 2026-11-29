import { describe, expect, it } from 'vitest';
import type { BattleAction, BattleEvent, BattleSetup, BattleState } from '../src/battle/types';
import { CH01_FIRST_BATTLE } from '../src/battle/data/ch01-first';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';
import { BATTLE_SANDBOX_MULTI } from '../src/battle/data/sandbox-multi';
import { applyBattleAction, createBattle, startNextTurn } from '../src/battle/core/battle';
import { planEnemyIntent } from '../src/battle/core/ai';

/**
 * 站桩怪不能造成无限僵局（2026-11-29 用户实测：御膳房只剩御厨·幻影、
 * 玩家站在它够不着的点位一直防御，幻影**每一动都按住阵脚**，战斗永远不推进）。
 *
 * 规则：`stationary` = 够得着就守点；一旦「连着没出手」，它必须放弃守点朝目标走，
 * 而且走了也算没出手（要继续走），直到打到人或真被占位堵死。
 */

const WAIT_MARK = '按住阵脚';

interface DriveResult {
  readonly state: BattleState;
  readonly events: readonly BattleEvent[];
  readonly actions: number;
}

/** 玩家每动都防御，怪物按 `enemy-act` 行动；跑到分出胜负或动作数用尽。 */
function driveGuardOnly(initial: BattleState, setup: BattleSetup, maxActions = 400): DriveResult {
  let state = initial;
  const events: BattleEvent[] = [];
  let actions = 0;

  for (let guard = 0; guard < maxActions; guard += 1) {
    if (state.phase === 'victory' || state.phase === 'defeat') break;
    if (state.pendingMove) {
      state = applyBattleAction(
        state,
        { kind: 'post-move', slot: state.pendingMove.slots[0] ?? state.party[0]!.slot },
        setup,
      ).state;
      continue;
    }
    if (state.activeId === null) {
      const turn = startNextTurn(state, setup);
      state = turn.state;
      events.push(...turn.events);
      continue;
    }
    const action: BattleAction =
      state.activeId === state.party[0]!.id ? { kind: 'guard' } : { kind: 'enemy-act' };
    const result = applyBattleAction(state, action, setup);
    state = result.state;
    events.push(...result.events);
    actions += 1;
  }

  return { state, events, actions };
}

/** 只剩站桩的御厨·幻影（帮厨已死），玩家站在它够不着的点位。 */
function lonePhantom(
  partySlot: BattleState['party'][number]['slot'],
  phantomSlot: BattleState['enemies'][number]['slot'],
): { setup: BattleSetup; state: BattleState } {
  const setup: BattleSetup = {
    ...CH01_KITCHEN_BATTLE,
    enemies: CH01_KITCHEN_BATTLE.enemies.map((enemy) =>
      enemy.id === 'cook-phantom-b' ? { ...enemy, hp: 0 } : enemy,
    ),
  };
  const base = createBattle(setup);
  return {
    setup,
    state: {
      ...base,
      party: base.party.map((unit) => ({ ...unit, slot: partySlot })),
      enemies: base.enemies.map((unit) => (unit.id === 'cook-phantom-a' ? { ...unit, slot: phantomSlot } : unit)),
    },
  };
}

function waitLines(state: BattleState): string[] {
  return state.log.map((entry) => entry.text).filter((text) => text.includes(WAIT_MARK));
}

function phantomOf(state: BattleState) {
  return state.enemies.find((enemy) => enemy.id === 'cook-phantom-a')!;
}

describe('battle anti-stall: 站桩怪不能永远按住阵脚', () => {
  it('holds one turn, then advances toward the target', () => {
    const { setup, state } = lonePhantom('upperFarLeft', 'center');
    expect(planEnemyIntent(state, setup, 'cook-phantom-a')).toBeNull();

    const provoked: BattleState = {
      ...state,
      enemies: state.enemies.map((enemy) => ({ ...enemy, turnsSinceAttack: 1 })),
    };
    expect(planEnemyIntent(provoked, setup, 'cook-phantom-a')).toMatchObject({
      kind: 'move',
      from: 'center',
      to: 'upperLeft',
    });
  });

  it('does not reset the counter on a step: it keeps advancing instead of wait / step / wait', () => {
    const { setup, state } = lonePhantom('upperFarLeft', 'lowerFarRight');
    let current: BattleState = { ...state, phase: 'enemy', activeId: 'cook-phantom-a' };

    const waited = applyBattleAction(current, { kind: 'enemy-act' }, setup);
    current = waited.state;
    expect(phantomOf(current).slot).toBe('lowerFarRight');
    expect(phantomOf(current).turnsSinceAttack).toBe(1);

    // 一次行动结算后 activeId 会被清空；把行动权交回给它，观察它的下一动。
    const stepped = applyBattleAction(
      { ...current, phase: 'enemy', activeId: 'cook-phantom-a' },
      { kind: 'enemy-act' },
      setup,
    );
    current = stepped.state;
    expect(phantomOf(current).slot).not.toBe('lowerFarRight');
    // 还没出手：计数不能清零，否则下一动又会退回「按住阵脚」。
    expect(phantomOf(current).turnsSinceAttack).toBeGreaterThanOrEqual(1);
    expect(planEnemyIntent(current, setup, 'cook-phantom-a')).toMatchObject({ kind: 'move' });
  });

  it('advances every turn until it can hit the player', () => {
    const { setup, state } = lonePhantom('upperFarLeft', 'lowerFarRight');
    const result = driveGuardOnly(state, setup, 16);
    const moves = result.events.filter(
      (event) => event.kind === 'enemy-move' && event.actorId === 'cook-phantom-a',
    );
    expect(moves.length).toBeGreaterThanOrEqual(2);
    expect(waitLines(result.state).length).toBeLessThanOrEqual(1);
  });

  it('reaches the player and lands a hit when the player only guards', () => {
    const { setup, state } = lonePhantom('upperFarLeft', 'center');
    const result = driveGuardOnly(state, setup, 40);
    const hits = result.events.filter(
      (event) => event.kind === 'enemy-skill' && event.actorId === 'cook-phantom-a' && event.hit,
    );
    expect(hits.length).toBeGreaterThan(0);
    expect(result.state.party[0]!.hp).toBeLessThan(90);
  });

  it('guard-only play reaches defeat instead of running forever', () => {
    const setups: readonly BattleSetup[] = [
      CH01_FIRST_BATTLE,
      CH01_KITCHEN_BATTLE,
      BATTLE_SANDBOX_MULTI,
    ];
    for (const setup of setups) {
      const result = driveGuardOnly(createBattle(setup), setup, 600);
      expect(result.state.phase, `${setup.id} 只防御时应能分出胜负，不能无限僵局`).toBe('defeat');
    }
  });
});