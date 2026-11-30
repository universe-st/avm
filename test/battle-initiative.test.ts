import { describe, expect, it } from 'vitest';
import type { BattleAction, BattleSetup, BattleState, SlotId } from '../src/battle/types';
import { buildKitchenEncounter } from '../src/battle/data/kitchen-encounter';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';
import {
  applyBattleAction,
  createBattle,
  isSlotOccupied,
  livingEnemies,
  startNextTurn,
} from '../src/battle/core/battle';
import { isAdjacentSlot, pointDistance, shortestStepToward } from '../src/battle/core/slots';

interface PlayResult {
  readonly state: BattleState;
  readonly maxField: number;
  readonly reinforceIds: string[];
  readonly seenIds: string[];
  readonly playerActions: number;
}

/** 和 `battle-balance` 同一套「会走位、会挑残血」的机器人。 */
function sensibleAction(state: BattleState, setup: BattleSetup): BattleAction {
  const actor = state.party[0]!;
  const skillId = actor.will >= 1 && setup.party[0]!.skills.includes('player.jielitusi')
    ? 'player.jielitusi'
    : setup.party[0]!.skills[0];
  if (!skillId) return { kind: 'guard' };
  if (actor.hp <= 30) return { kind: 'guard' };

  const adjacent = livingEnemies(state)
    .filter((enemy) => isAdjacentSlot(actor.slot, enemy.slot))
    .sort((a, b) => a.hp - b.hp || (a.id < b.id ? -1 : 1));
  if (adjacent[0]) return { kind: 'attack', skillId, targetId: adjacent[0].id };

  const nearest = [...livingEnemies(state)].sort((a, b) => {
    const da = pointDistance(actor.slot, a.slot);
    const db = pointDistance(b.slot, actor.slot);
    return da - db || a.hp - b.hp;
  })[0];
  if (!nearest) return { kind: 'guard' };

  const blocked = new Set<SlotId>(
    [...state.party, ...state.enemies].filter((unit) => unit.hp > 0).map((unit) => unit.slot),
  );
  blocked.delete(actor.slot);
  const step = shortestStepToward(actor.slot, nearest.slot, blocked);
  if (step && !isSlotOccupied(state, step)) return { kind: 'move', slot: step };
  return { kind: 'guard' };
}

function play(
  setup: BattleSetup,
  decide: (state: BattleState) => BattleAction,
  maxSteps = 400,
): PlayResult {
  let state = createBattle(setup);
  let playerActions = 0;
  let maxField = state.enemies.filter((enemy) => enemy.hp > 0).length;
  const reinforceIds: string[] = [];
  const seenIds = new Set(state.enemies.map((enemy) => enemy.id));

  const track = (next: BattleState, events: readonly { kind: string; actorId?: string }[]): void => {
    state = next;
    maxField = Math.max(maxField, next.enemies.filter((enemy) => enemy.hp > 0).length);
    for (const enemy of next.enemies) seenIds.add(enemy.id);
    for (const event of events) {
      if (event.kind === 'reinforce' && event.actorId) reinforceIds.push(event.actorId);
    }
  };

  for (let step = 0; step < maxSteps; step += 1) {
    if (state.phase === 'victory' || state.phase === 'defeat') break;

    if (state.pendingMove) {
      const slots = state.pendingMove.slots;
      const slot =
        [...slots].sort((a, b) => {
          const sa = livingEnemies(state).reduce((sum, enemy) => sum + pointDistance(a, enemy.slot), 0);
          const sb = livingEnemies(state).reduce((sum, enemy) => sum + pointDistance(b, enemy.slot), 0);
          return sb - sa;
        })[0] ?? state.party[0]!.slot;
      const result = applyBattleAction(state, { kind: 'post-move', slot }, setup);
      track(result.state, result.events);
      continue;
    }

    if (state.activeId === null) {
      const result = startNextTurn(state, setup);
      track(result.state, result.events);
      continue;
    }

    if (state.activeId !== state.party[0]!.id) {
      const result = applyBattleAction(state, { kind: 'enemy-act' }, setup);
      track(result.state, result.events);
      continue;
    }

    const result = applyBattleAction(state, decide(state), setup);
    track(result.state, result.events);
    playerActions += 1;
  }

  return {
    state,
    maxField,
    reinforceIds,
    seenIds: [...seenIds].sort(),
    playerActions,
  };
}

const attackAll = (setup: BattleSetup) => (state: BattleState) => sensibleAction(state, setup);

describe('动态遭遇编制', () => {
  it('1 追 → 2 只，全部开场在场', () => {
    const setup = buildKitchenEncounter({ chasers: 1 });
    expect(setup.enemies).toHaveLength(2);
    expect(setup.reserve ?? []).toHaveLength(0);
    expect(setup.enemies.map((enemy) => enemy.codexId)).toEqual(['cook-phantom', 'helper-phantom']);
  });

  it('3 追 → 6 只：场上 4 只 + 援军 2 只，id 唯一', () => {
    const setup = buildKitchenEncounter({ chasers: 3 });
    expect(setup.enemies).toHaveLength(4);
    expect(setup.reserve).toHaveLength(2);
    const ids = [...setup.enemies, ...(setup.reserve ?? [])].map((enemy) => enemy.id);
    expect(new Set(ids).size).toBe(6);
    // 第 3 只起是残影，不是又一整只满血御厨。
    expect(setup.enemies[2]!.codexId).toBe('shade-phantom');
    expect(setup.enemies[2]!.hp).toBeLessThan(setup.enemies[0]!.hp);
  });

  it('9 追也截断在 8 只（4 + 4）', () => {
    const setup = buildKitchenEncounter({ chasers: 9 });
    expect(setup.enemies).toHaveLength(4);
    expect(setup.reserve).toHaveLength(4);
  });

  it('先手 / 玩家 HP 由入参决定，其余不变', () => {
    const back = buildKitchenEncounter({ chasers: 1, initiative: 'party' });
    const caught = buildKitchenEncounter({ chasers: 1, initiative: 'enemy' });
    expect(back.initiative).toBe('party');
    expect(caught.initiative).toBe('enemy');
    expect(back.party[0]!.hp).toBe(100);
    const wounded = buildKitchenEncounter({ chasers: 1, party: [{ ...back.party[0]!, hp: 57 }] });
    expect(wounded.party[0]!.hp).toBe(57);
  });

  it('同输入同输出（不用随机）', () => {
    expect(JSON.stringify(buildKitchenEncounter({ chasers: 3 }))).toBe(
      JSON.stringify(buildKitchenEncounter({ chasers: 3 })),
    );
  });
});

describe('援军入场', () => {
  it('场上最多 4 只，死一只从队列补一只，全清才算赢', () => {
    // 这一条验的是援军编制，不是 6 怪平衡：给一个高 HP/高攻的测试队伍，别让平衡噪声干扰。
    const base = buildKitchenEncounter({ chasers: 3 });
    const setup = { ...base, party: [{ ...base.party[0]!, hp: 400, maxHp: 400, atk: 40 }] };
    const result = play(setup, attackAll(setup));
    // 4 + 2 只全部上场过。
    expect(result.seenIds).toHaveLength(6);
    expect(result.reinforceIds).toHaveLength(2);
    expect(result.maxField).toBe(4);
    expect(result.state.phase).toBe('victory');
    expect(result.state.enemies.filter((enemy) => enemy.hp > 0)).toHaveLength(0);
  });

  it('援军序号按队列顺序入场（#1 先上）', () => {
    const setup = buildKitchenEncounter({ chasers: 3 });
    const result = play(setup, attackAll(setup));
    // 场上是 #1/#2，援军接着编号 #3/#4。
    expect(result.reinforceIds).toEqual(['shade-phantom#3', 'shade-phantom#4']);
  });

  it('援军没打完时不能胜利（胜利判定要看队列）', () => {
    const setup = buildKitchenEncounter({ chasers: 4 });
    const state = createBattle(setup);
    // 手动把场上所有怪打死：队列还有 4 只，不能赢。
    const allDead: BattleState = {
      ...state,
      enemies: state.enemies.map((enemy) => ({ ...enemy, hp: 0 })),
      activeId: null,
    };
    const result = startNextTurn(allDead, setup);
    expect(result.state.phase).not.toBe('victory');
    expect(result.state.enemies.filter((enemy) => enemy.hp > 0).length).toBeGreaterThan(0);
  });
});

describe('先手回合', () => {
  it('玩家偷袭：我方先动，动完回到跑条', () => {
    const setup = buildKitchenEncounter({ chasers: 1, initiative: 'party' });
    let state = createBattle(setup);
    expect(state.surprise).toBe('party');

    const first = startNextTurn(state, setup);
    expect(first.state.activeId).toBe('zhou-quan');

    const acted = applyBattleAction(first.state, { kind: 'guard' }, setup);
    expect(acted.state.surpriseActed).toContain('zhou-quan');

    const next = startNextTurn(acted.state, setup);
    // 我方只有一个单位：先手回合结束，回到正常跑条。
    expect(next.state.surprise).toBeNull();
  });

  it('被怪偷袭：敌方按 SPD 依次各动一次', () => {
    const setup = buildKitchenEncounter({ chasers: 2, initiative: 'enemy' });
    expect(setup.enemies).toHaveLength(4);
    let state = createBattle(setup);
    const order: string[] = [];

    for (let guard = 0; guard < 20; guard += 1) {
      if (state.surprise === null) break;
      const started = startNextTurn(state, setup);
      // 这一步已经把先手回合用完了：这次启动的是跑条回合，不算进先手顺序。
      if (started.state.surprise === null || started.state.activeId === null) break;
      order.push(started.state.activeId);
      state = applyBattleAction(started.state, { kind: 'enemy-act' }, setup).state;
      state = { ...state, pendingMove: null };
      if (state.phase === 'defeat') break;
    }

    // 先手用完之后的那一次 startNextTurn 会把 surprise 清掉并回到跑条。
    const resumed = startNextTurn(state, setup);
    expect(resumed.state.surprise).toBeNull();
    expect(resumed.state.activeId).toBe('zhou-quan');
    state = resumed.state;
    // 4 只怪各动一次：御厨 12 → 残影 11 ×2 → 帮厨 10。
    expect(order).toHaveLength(4);
    expect(order[0]).toBe('cook-phantom#1');
    expect(order[3]).toBe('helper-phantom#1');
  });

  it('没有先手的遭遇战保持原样（先轮到速度更快的玩家）', () => {
    const setup = buildKitchenEncounter({ chasers: 1 });
    const state = createBattle(setup);
    expect(state.surprise).toBeNull();
    expect(startNextTurn(state, setup).state.activeId).toBe('zhou-quan');
  });

  it('旧的双怪固定配置不受影响', () => {
    const state = createBattle(CH01_KITCHEN_BATTLE);
    expect(state.surprise).toBeNull();
    expect(state.reserve).toHaveLength(0);
    expect(state.enemies).toHaveLength(2);
  });
});

describe('偷袭谁就打谁（2026-11-29 用户验收）', () => {
  it('kinds 的第一个决定第一只幻影的种类与贴图', () => {
    const setup = buildKitchenEncounter({ chasers: 1, kinds: ['eunuch'], initiative: 'party' });
    expect(setup.enemies).toHaveLength(2);
    expect(setup.enemies[0]!.name).toBe('太监·幻影');
    expect(setup.enemies[0]!.art).toBe('eunuch');
    expect(setup.enemies[0]!.codexId).toBe('eunuch-phantom');
    // 技能是太监自己的（数值同厨子，只换名）。
    expect(setup.enemies[0]!.skills[0]).toBe('eunuch.sweep');
    // 第二只是兜底帮厨。
    expect(setup.enemies[1]!.name).toBe('帮厨·幻影');
  });

  it('禁军 / 帮厨 也各有自己的名字与贴图', () => {
    const guard = buildKitchenEncounter({ chasers: 1, kinds: ['guard'] });
    expect(guard.enemies[0]!.name).toBe('禁军·幻影');
    expect(guard.enemies[0]!.art).toBe('guard');
    expect(guard.enemies[0]!.skills[0]).toBe('guard.sweep');

    const helper = buildKitchenEncounter({ chasers: 1, kinds: ['helper'] });
    expect(helper.enemies[0]!.name).toBe('帮厨·幻影');
    expect(helper.enemies[0]!.art).toBe('helper');
  });

  it('不传 kinds 时行为与旧版一致（御厨 + 帮厨）', () => {
    const setup = buildKitchenEncounter({ chasers: 1 });
    expect(setup.enemies.map((enemy) => enemy.name)).toEqual(['御厨·幻影', '帮厨·幻影']);
  });

  it('kinds 数量不足时后续按残影补位', () => {
    const setup = buildKitchenEncounter({ chasers: 2, kinds: ['eunuch'] });
    expect(setup.enemies.map((enemy) => enemy.name)).toEqual([
      '太监·幻影',
      '帮厨·幻影',
      '幻影·残影',
      '幻影·残影',
    ]);
  });
});
