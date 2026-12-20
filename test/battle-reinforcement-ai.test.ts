import { describe, expect, it } from 'vitest';
import type { BattleEnemySetup, BattleSetup, BattleState } from '../src/battle/types';
import { planEnemyIntent, planScriptedSkillIntent } from '../src/battle/core/ai';
import { applyBattleAction, createBattle, startNextTurn } from '../src/battle/core/battle';
import { buildKitchenEncounter } from '../src/battle/data/kitchen-encounter';
import { buildCiningEncounter } from '../src/battle/data/cining-encounter';
import type { SlotId } from '../src/battle/types';

/** 触发一次援军入场，并只留下「玩家 left / 援军 upperLeft」这一对相邻活单位。 */
function adjacentReinforcement(setup: BattleSetup): { state: BattleState; enemy: BattleEnemySetup } {
  const reserve = setup.reserve?.[0];
  expect(reserve, '这个用例需要至少一只援军').toBeDefined();
  const initial = createBattle(setup);
  const dead = {
    ...initial,
    activeId: null,
    surprise: null,
    enemies: initial.enemies.map((enemy) => ({ ...enemy, hp: 0 })),
  };
  const spawned = startNextTurn(dead, setup).state;
  const unit = spawned.enemies.find((enemy) => enemy.id === reserve!.id && enemy.hp > 0);
  expect(unit, '援军应在 settleReserve 后进入场上').toBeDefined();

  const player = {
    ...spawned.party[0]!,
    slot: 'left' as SlotId,
    hp: 500,
    maxHp: 500,
    dodge: 0,
  };
  const state: BattleState = {
    ...spawned,
    activeId: null,
    surprise: null,
    party: [player, ...spawned.party.slice(1).map((unit) => ({ ...unit, hp: 0 }))],
    enemies: spawned.enemies.map((enemy) =>
      enemy.id === reserve!.id
        ? { ...enemy, slot: 'upperLeft' as SlotId, cooldowns: {}, facing: 'down' as const }
        : { ...enemy, hp: 0 },
    ),
  };
  return { state, enemy: reserve! };
}

describe.each([
  ['御膳房', () => buildKitchenEncounter({ chasers: 3 })],
  ['慈宁宫', () => buildCiningEncounter({ chasers: 3 })],
] as const)('%s援军能按自己的技能表出手', (_name, build) => {
  const setup = build();

  it('相邻时计划出真实技能，而不是空等', () => {
    const { state, enemy } = adjacentReinforcement(setup);
    const intent = planEnemyIntent(state, setup, enemy.id);
    expect(intent).not.toBeNull();
    expect(intent).toMatchObject({ kind: 'skill', targetId: state.party[0]!.id });
    expect(enemy.skills).toContain(intent && intent.kind === 'skill' ? intent.skillId : '');
  });

  it('执行敌人行动会命中并扣玩家生命', () => {
    const { state, enemy } = adjacentReinforcement(setup);
    const acted = applyBattleAction({ ...state, activeId: enemy.id }, { kind: 'enemy-act' }, setup);
    expect(acted.events.some((event) => event.kind === 'enemy-skill')).toBe(true);
    expect(acted.state.party[0]!.hp).toBeLessThan(state.party[0]!.hp);
  });

  it('剧本指定招式也能查到援军的技能表', () => {
    const { state, enemy } = adjacentReinforcement(setup);
    const skillId = enemy.skills[0]!;
    expect(planScriptedSkillIntent(state, setup, enemy.id, skillId)).not.toBeNull();
    expect(planScriptedSkillIntent(state, setup, enemy.id, 'not.a.skill')).toBeNull();
  });
});
