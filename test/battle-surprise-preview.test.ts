import { describe, expect, it } from 'vitest';
import type { BattleSetup, BattleState } from '../src/battle/types';
import { applyBattleAction, createBattle, startNextTurn } from '../src/battle/core/battle';
import { previewOrder } from '../src/battle/core/gauge';
import { buildKitchenEncounter } from '../src/battle/data/kitchen-encounter';
import { buildCiningEncounter } from '../src/battle/data/cining-encounter';

function actualSurpriseOrder(setup: BattleSetup): string[] {
  let state: BattleState = createBattle(setup);
  const order: string[] = [];
  for (let guard = 0; guard < 16; guard += 1) {
    if (state.surprise === null) break;
    const started = startNextTurn(state, setup);
    if (started.state.surprise === null || started.state.activeId === null) break;
    order.push(started.state.activeId);
    state = applyBattleAction(started.state, { kind: 'enemy-act' }, setup).state;
    state = { ...state, pendingMove: null };
    if (state.phase === 'defeat') break;
  }
  return order;
}

describe.each([
  ['御膳房', () => buildKitchenEncounter({ chasers: 2, initiative: 'enemy' })],
  ['慈宁宫', () => buildCiningEncounter({ chasers: 2, initiative: 'enemy' })],
] as const)('%s敌方先手：行动表与实际出手顺序一致', (_name, build) => {
  const setup = build();

  it('混速编成时首位到末位都按 SPD 降序对拍', () => {
    const state = createBattle(setup);
    const order = actualSurpriseOrder(setup);
    expect(order.length).toBeGreaterThanOrEqual(3);
    const speeds = order.map((id) => state.enemies.find((enemy) => enemy.id === id)?.spd ?? -1);
    expect(speeds).toEqual([...speeds].sort((a, b) => b - a));
    expect(previewOrder(state, order.length)).toEqual(order);
  });

  it('已经在先手回合中时也先显示当前行动者，再按同一顺序补全', () => {
    const first = startNextTurn(createBattle(setup), setup).state;
    const preview = previewOrder(first, 1);
    expect(preview).toEqual([first.activeId]);
  });
});
