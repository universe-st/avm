import { describe, expect, it } from 'vitest';
import type {
  BattleEvent,
  BattlePartySetup,
  BattleState,
  BattleUnit,
  SlotId,
} from '../src/battle/types';
import {
  applyBattleAction,
  createBattle,
  startNextTurn,
} from '../src/battle/core/battle';
import { MIDDLE_SEVEN_SLOTS } from '../src/battle/core/slots';
import {
  buildKunningGateBattle,
  CH01_KUNNING_GATE_BATTLE,
  CH01_KUNNING_GATE_BATTLE_ID,
} from '../src/battle/data/kunning-gate-battle';
import {
  KUNNING_GATE_RETREAT_TEXT,
  KUNNING_GUARD_REINFORCE,
} from '../src/battle/data/kunning-battle';
import { resolveBattleSetup } from '../src/battle/data/ch01-kitchen';
import { applyMinerInfiltration } from '../src/battle/data/miner-infiltration';
import { dropsForEncounter, dropsForSetup, isEmptyDrops } from '../src/rpg/drops';

/**
 * 坤宁宫 · 养心殿偏门突围战（2026-12-29）：「重重护驾」增援与撤退。
 */

const setup = CH01_KUNNING_GATE_BATTLE;
const PARTY_ID = setup.party[0]!.id;

function fresh(seed = 1): BattleState {
  return createBattle(setup, seed);
}

function setPlayerSlot(state: BattleState, slot: SlotId): BattleState {
  return {
    ...state,
    party: state.party.map((unit, index) => (index === 0 ? { ...unit, slot } : unit)),
  };
}

function tankPlayer(state: BattleState): BattleState {
  return {
    ...state,
    party: state.party.map((unit) => ({ ...unit, hp: 500, maxHp: 500 })),
  };
}

function patchEnemy(state: BattleState, id: string, patch: Partial<BattleUnit>): BattleState {
  return {
    ...state,
    enemies: state.enemies.map((unit) => (unit.id === id ? { ...unit, ...patch } : unit)),
  };
}

function unitOf(state: BattleState, id: string): BattleUnit {
  const found = state.enemies.find((unit) => unit.id === id);
  if (!found) throw new Error(`missing enemy ${id}`);
  return found;
}

function playerAct(state: BattleState): BattleState {
  return { ...state, phase: 'player', activeId: PARTY_ID, pendingMove: null };
}

function guardTurn(state: BattleState, guardId: string): BattleState {
  return { ...state, phase: 'enemy', activeId: guardId, pendingMove: null };
}

function livingGuards(state: BattleState): BattleUnit[] {
  return state.enemies.filter(
    (unit) => unit.hp > 0 && (unit.codexId ?? unit.id) === 'guard-cining',
  );
}

function reinforceEvents(events: readonly BattleEvent[]) {
  return events.filter(
    (event): event is Extract<BattleEvent, { kind: 'reinforce' }> =>
      event.kind === 'reinforce',
  );
}

function retreatEvents(events: readonly BattleEvent[]) {
  return events.filter(
    (event): event is Extract<BattleEvent, { kind: 'retreat' }> => event.kind === 'retreat',
  );
}

describe('坤宁宫突围战 · 初始编制与模板', () => {
  it('金吾卫 ×2（center / upperRight），周全 left，arena=kunning，guardReinforce 口径', () => {
    expect(CH01_KUNNING_GATE_BATTLE.id).toBe('battle.ch01.kunning.gate');
    expect(CH01_KUNNING_GATE_BATTLE.arena).toBe('kunning');
    expect(CH01_KUNNING_GATE_BATTLE.noInfiltration).toBe(true);
    expect(CH01_KUNNING_GATE_BATTLE.guardReinforce).toEqual(KUNNING_GUARD_REINFORCE);
    expect(CH01_KUNNING_GATE_BATTLE.guardReinforce).toEqual({
      templateCodexId: 'guard-cining',
      cap: 4,
      everyActions: 2,
      retreatAfterActions: 4,
      retreatWhenFull: true,
    });
    expect(CH01_KUNNING_GATE_BATTLE.fixedDrops).toBeUndefined();
    expect(CH01_KUNNING_GATE_BATTLE.enemies).toHaveLength(2);
    expect(CH01_KUNNING_GATE_BATTLE.enemies.map((enemy) => [enemy.codexId, enemy.slot])).toEqual([
      ['guard-cining', 'center'],
      ['guard-cining', 'upperRight'],
    ]);
    for (const enemy of CH01_KUNNING_GATE_BATTLE.enemies) {
      expect(enemy).toMatchObject({
        name: '金吾卫',
        hp: 48,
        level: 4,
        atk: 12,
        spd: 13,
        defense: 4,
        dodge: 1,
        crit: 8,
        art: 'guard',
        behavior: 'chaser',
      });
      expect(enemy.skills).toEqual(['guard.sweep', 'guard.oil']);
    }

    const state = fresh();
    expect(state.party[0]).toMatchObject({ id: PARTY_ID, slot: 'left' });
    expect(state.enemies.map((unit) => [unit.id, unit.slot])).toEqual([
      ['guard-cining#1', 'center'],
      ['guard-cining#2', 'upperRight'],
    ]);
    expect(state.guardActions).toBe(0);
    expect(state.reinforcementsSpawned).toBe(0);
    expect(state.reserve).toEqual([]);
  });

  it('resolveBattleSetup 认得 gate id；buildKunningGateBattle 可传真实队伍/道具', () => {
    expect(resolveBattleSetup(CH01_KUNNING_GATE_BATTLE_ID)).toBe(CH01_KUNNING_GATE_BATTLE);
    const party: BattlePartySetup[] = [{ ...CH01_KUNNING_GATE_BATTLE.party[0]!, hp: 21, maxHp: 41 }];
    const built = buildKunningGateBattle(party, { flour: 1 });
    expect(built.party[0]).toMatchObject({ hp: 21, maxHp: 41 });
    expect(built.items).toEqual({ flour: 1 });
    expect(built.id).toBe(CH01_KUNNING_GATE_BATTLE_ID);
    expect(built.guardReinforce).toEqual(KUNNING_GUARD_REINFORCE);
    expect(CH01_KUNNING_GATE_BATTLE.party[0]!.maxHp).not.toBe(41);
    expect(CH01_KUNNING_GATE_BATTLE.items).toBeUndefined();
  });
});

describe('坤宁宫突围战 · 重重护驾（击杀补员 / 每 2 次行动补员）', () => {
  it('击倒 1 名金吾卫立刻补 1 名（≤4），新单位满血/gauge=0/朝左/点位合法不重叠', () => {
    let state = playerAct(setPlayerSlot(fresh(), 'left'));
    state = patchEnemy(state, 'guard-cining#1', { hp: 1 });
    const result = applyBattleAction(
      state,
      { kind: 'attack', skillId: 'player.basic', targetId: 'guard-cining#1' },
      setup,
    );
    expect(result.state.phase).not.toBe('victory');
    expect(result.state.phase).not.toBe('defeat');
    expect(result.state.phase).not.toBe('retreat');
    expect(result.events.some((event) => event.kind === 'victory')).toBe(false);
    expect(result.events.some((event) => event.kind === 'defeat')).toBe(false);

    const reinforces = reinforceEvents(result.events);
    expect(reinforces).toHaveLength(1);
    expect(reinforces[0]).toEqual({
      kind: 'reinforce',
      actorId: 'guard-cining#3',
      actorName: '金吾卫',
      slot: 'upperLeft',
      text: reinforces[0]!.text,
    });
    expect(reinforces[0]!.text).toContain('金吾卫');
    expect(result.state.reinforcementsSpawned).toBe(1);
    expect(result.state.guardActions).toBe(0);
    expect(result.state.reserve).toEqual([]);
    expect(unitOf(result.state, 'guard-cining#1').hp).toBe(0);

    const spawned = unitOf(result.state, 'guard-cining#3');
    expect(spawned).toMatchObject({
      name: '金吾卫',
      codexId: 'guard-cining',
      art: 'guard',
      behavior: 'chaser',
      slot: 'upperLeft',
      facing: 'left',
      hp: 48,
      maxHp: 48,
      gauge: 0,
      team: 'enemy',
    });
    expect(livingGuards(result.state)).toHaveLength(2);
    const livingSlots = [...result.state.party, ...result.state.enemies]
      .filter((unit) => unit.hp > 0)
      .map((unit) => unit.slot);
    expect(new Set(livingSlots).size).toBe(livingSlots.length);
    expect(MIDDLE_SEVEN_SLOTS).toContain(spawned.slot);
    expect(result.state.log.map((entry) => entry.text).join('\n')).toContain('补上了阵位');

    // 再击倒 1 名 → 再补 1 名，id 不重复、点位不重叠。
    let second = playerAct(setPlayerSlot(result.state, 'center'));
    second = patchEnemy(second, 'guard-cining#2', { hp: 1 });
    const next = applyBattleAction(
      second,
      { kind: 'attack', skillId: 'player.basic', targetId: 'guard-cining#2' },
      setup,
    );
    const reinforces2 = reinforceEvents(next.events);
    expect(reinforces2).toHaveLength(1);
    expect(reinforces2[0]!.actorId).toBe('guard-cining#4');
    expect(next.state.reinforcementsSpawned).toBe(2);
    expect(livingGuards(next.state)).toHaveLength(2);
    const livingSlots2 = [...next.state.party, ...next.state.enemies]
      .filter((unit) => unit.hp > 0)
      .map((unit) => unit.slot);
    expect(new Set(livingSlots2).size).toBe(livingSlots2.length);
  });

  it('不杀只拖：每 2 次金吾卫行动补 1 名（3 名），累计 4 次行动 → phase=retreat 并只发一次 retreat 事件', () => {
    // 把玩家 HP 设高，避免拖到撤退前被打死（本测试只验证增援/撤退节奏）。
    let state = tankPlayer(fresh());
    const allEvents: BattleEvent[] = [];
    for (let action = 1; action <= 4; action += 1) {
      const result = applyBattleAction(
        guardTurn(state, 'guard-cining#1'),
        { kind: 'enemy-act' },
        setup,
      );
      allEvents.push(...result.events);
      state = result.state;
      expect(state.guardActions).toBe(action);
      if (action === 1) {
        expect(reinforceEvents(result.events)).toHaveLength(0);
        expect(livingGuards(state)).toHaveLength(2);
        expect(state.reinforcementsSpawned).toBe(0);
        expect(state.phase).not.toBe('retreat');
      } else if (action === 2) {
        const reinforces = reinforceEvents(result.events);
        expect(reinforces).toHaveLength(1);
        expect(reinforces[0]).toMatchObject({
          kind: 'reinforce',
          actorId: 'guard-cining#3',
          actorName: '金吾卫',
          slot: 'upperLeft',
        });
        expect(livingGuards(state)).toHaveLength(3);
        expect(state.reinforcementsSpawned).toBe(1);
        expect(state.phase).not.toBe('retreat');
      } else if (action === 3) {
        expect(reinforceEvents(result.events)).toHaveLength(0);
        expect(livingGuards(state)).toHaveLength(3);
        expect(state.phase).not.toBe('retreat');
      } else {
        // 第 4 次行动：补到 4 名 + 累计行动 ≥ 4 → 撤退（只发一次事件）。
        expect(reinforceEvents(result.events)).toHaveLength(1);
        expect(livingGuards(state)).toHaveLength(4);
        expect(state.reinforcementsSpawned).toBe(2);
        const retreats = retreatEvents(result.events);
        expect(retreats).toHaveLength(1);
        expect(retreats[0]).toEqual({ kind: 'retreat', text: KUNNING_GATE_RETREAT_TEXT });
        expect(state.phase).toBe('retreat');
        expect(state.activeId).toBeNull();
        expect(state.pendingMove).toBeNull();
        expect(state.log.map((entry) => entry.text).join('\n')).toContain(KUNNING_GATE_RETREAT_TEXT);
      }
    }
    // 整个序列从不出现 victory/defeat 结算事件；撤退事件只有一次。
    expect(allEvents.some((event) => event.kind === 'victory')).toBe(false);
    expect(allEvents.some((event) => event.kind === 'defeat')).toBe(false);
    expect(allEvents.filter((event) => event.kind === 'retreat')).toHaveLength(1);
    expect(livingGuards(state)).toHaveLength(4);
    // 新单位点位合法且互不重叠。
    const slots = [...state.party, ...state.enemies]
      .filter((unit) => unit.hp > 0)
      .map((unit) => unit.slot);
    expect(new Set(slots).size).toBe(slots.length);

    // 撤退后核心不再行动/结算。
    const after = applyBattleAction(
      { ...state, activeId: 'guard-cining#1' },
      { kind: 'enemy-act' },
      setup,
    );
    expect(after.state.phase).toBe('retreat');
    expect(after.state.seq).toBe(state.seq);
    expect(after.state.enemies).toEqual(state.enemies);
    expect(after.state.log).toEqual(state.log);
    expect(after.state.guardActions).toBe(state.guardActions);
    expect(after.events).toEqual([]);
    const nextTurn = startNextTurn({ ...state, activeId: null }, setup);
    expect(nextTurn.state.phase).toBe('retreat');
    expect(nextTurn.events).toEqual([]);
  });

  it('场上同时 4 名金吾卫且已有增援 → 即使行动数未到 4 也立即撤退', () => {
    let state = tankPlayer(fresh());
    // 手工补到 4 名存活金吾卫（id/点位与新单位一致），并已有 1 次增援。
    const baseGuard = unitOf(state, 'guard-cining#1');
    const extra: BattleUnit[] = [
      { ...baseGuard, id: 'guard-cining#3', slot: 'upperFarLeft' },
      { ...baseGuard, id: 'guard-cining#4', slot: 'lowerFarLeft' },
    ];
    state = {
      ...state,
      enemies: [...state.enemies, ...extra],
      guardActions: 1,
      reinforcementsSpawned: 1,
    };
    // 第 2 次行动：满编所以不再补员（≤4），但「满 4 + 至少 1 增援」满足 → 撤退。
    const result = applyBattleAction(
      guardTurn(state, 'guard-cining#1'),
      { kind: 'enemy-act' },
      setup,
    );
    expect(result.state.guardActions).toBe(2);
    expect(livingGuards(result.state)).toHaveLength(4);
    expect(result.state.reinforcementsSpawned).toBe(1);
    expect(reinforceEvents(result.events)).toHaveLength(0);
    expect(retreatEvents(result.events)).toHaveLength(1);
    expect(result.state.phase).toBe('retreat');
    expect(result.events.some((event) => event.kind === 'victory')).toBe(false);
  });

  it('金吾卫移到空位也算一次行动（移动后 guardActions++，每 2 次补员）', () => {
    // 玩家挪到远处，金吾卫够不着只能走位；走位同样是完成一次行动。
    let state = tankPlayer(setPlayerSlot(fresh(), 'lowerFarLeft'));
    // guard#1 center → 玩家 lowerFarLeft 不相邻（dist √3），会移动。
    const first = applyBattleAction(
      guardTurn(state, 'guard-cining#1'),
      { kind: 'enemy-act' },
      setup,
    );
    expect(first.events.some((event) => event.kind === 'enemy-move')).toBe(true);
    expect(first.state.guardActions).toBe(1);
    const second = applyBattleAction(
      guardTurn(first.state, 'guard-cining#1'),
      { kind: 'enemy-act' },
      setup,
    );
    expect(second.state.guardActions).toBe(2);
    expect(reinforceEvents(second.events)).toHaveLength(1);
    expect(second.state.reinforcementsSpawned).toBe(1);
    expect(livingGuards(second.state)).toHaveLength(3);
  });
});

describe('坤宁宫突围战 · 掉落 / 蚀变 / 结算口径', () => {
  it('不触发矿工蚀变（noInfiltration，rate=1 也原样返回）', () => {
    const result = applyMinerInfiltration(CH01_KUNNING_GATE_BATTLE, 3, { rate: 1 });
    expect(result).toBe(CH01_KUNNING_GATE_BATTLE);
    expect(result.infiltrations).toBeUndefined();
    expect(result.enemies.every((enemy) => enemy.codexId === 'guard-cining')).toBe(true);
  });

  it('突围战无掉落（dropsForSetup / dropsForEncounter 按 gate setup 均空）', () => {
    const state = fresh();
    expect(isEmptyDrops(dropsForSetup(CH01_KUNNING_GATE_BATTLE))).toBe(true);
    expect(isEmptyDrops(dropsForEncounter(state.enemies, CH01_KUNNING_GATE_BATTLE))).toBe(true);
  });
});
