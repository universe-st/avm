import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BattleSetup, BattleState, BattleUnit, SlotId } from '../src/battle/types';
import {
  applyBattleAction,
  createBattle,
  previewPlayerAttack,
  resolveDixinRedirect,
  startNextTurn,
} from '../src/battle/core/battle';
import { pickBossSummonSlot, planEnemyIntent } from '../src/battle/core/ai';
import { skillIdsForEnemyUnit, skillsForEnemyUnit } from '../src/battle/core/enemy-skills';
import {
  settleBattleRetreat,
  settleBattleRetreatOnce,
} from '../src/battle/core/retreat-settlement';
import { CORNER_SLOTS, MIDDLE_SEVEN_SLOTS, adjacentSlotsOf, isAdjacentSlot } from '../src/battle/core/slots';
import {
  CH01_KUNNING_BOSS_BATTLE,
  buildKunningBossBattle,
} from '../src/battle/data/kunning-boss-battle';
import {
  CH01_KUNNING_GATE_BATTLE,
} from '../src/battle/data/kunning-gate-battle';
import {
  KUNNING_BOSS_VICTORY,
  KUNNING_GATE_GAP_RETREAT_TEXT,
  KUNNING_GATE_VICTORY,
  KUNNING_GUARD_REINFORCE,
} from '../src/battle/data/kunning-battle';
import { GUARD_SKILLS, resolveSkill, SKILLS } from '../src/battle/data/skills';
import { attackHint, flourHint } from '../src/ui/battle-target';
import { SUMMARY_MAX, battleSummary } from '../src/ui/battle-log';
import {
  bossCodexIdsOnSight,
  kunningBattleTalkLines,
  kunningBattleTalkPlan,
  nextKunningBossTalk,
} from '../src/battle/kunning-scene-plan';
import { KUNNING_CUES, KUNNING_SCRIPT } from '../src/story/ch01-kunning';
import { planKunningSegment } from '../src/world/kunning-script-cues';
import { buildBattleCodexEntries, codexVisibleSkills } from '../src/battle/codex-entries';
import { markEnemyKnown } from '../src/battle/codex';
import {
  maxHpForCharacter,
  settleBattle,
  starterRun,
  type RunStateV1,
} from '../src/rpg/run-state';
import { FLOUR_CRIT_DOWN, flourDamage, planFieldUse } from '../src/rpg/items';

const BOSS_ID = 'jiangfei';
const PARTY_ID = CH01_KUNNING_BOSS_BATTLE.party[0]!.id;

function patchUnits(state: BattleState, fn: (unit: BattleUnit) => BattleUnit): BattleState {
  return { ...state, party: state.party.map(fn), enemies: state.enemies.map(fn) };
}

function putAt(state: BattleState, id: string, patch: Partial<BattleUnit> & { slot: SlotId }): BattleState {
  return {
    ...state,
    enemies: state.enemies.map((u) => (u.id === id ? { ...u, ...patch } : u)),
    party: state.party.map((u) => (u.id === id ? { ...u, ...patch } : u)),
  };
}

/** 让指定敌方单位立刻进入其回合（其它单位 gauge 置 0，走真实 startNextTurn / beginTurn）。 */
function forceUnitTurn(state: BattleState, setup: BattleSetup, unitId: string): BattleState {
  const forced: BattleState = {
    ...state,
    activeId: null,
    pendingMove: null,
    surprise: null,
    party: state.party.map((u) => ({ ...u, gauge: 0 })),
    enemies: state.enemies.map((u) => ({ ...u, gauge: u.id === unitId ? 1000 : 0 })),
  };
  const started = startNextTurn(forced, setup);
  expect(started.state.activeId).toBe(unitId);
  return started.state;
}

function playerTurn(state: BattleState, slot?: SlotId): BattleState {
  const actor = state.party[0]!;
  return {
    ...state,
    phase: 'player',
    activeId: actor.id,
    pendingMove: null,
    party: state.party.map((u, i) =>
      i === 0 ? { ...u, ...(slot === undefined ? {} : { slot }), gauge: 1000 } : u,
    ),
  };
}

// ------------------------------------------------------------------ 任务 1：召唤与突围增援技能

describe('任务1：动态召唤怪与突围增援拥有技能表并正常出手', () => {
  it('skillIdsForEnemyUnit 优先读 unit.skillIds，再回退 setup 静态配置，最后按 codexId 模板兜底', () => {
    const setup = CH01_KUNNING_BOSS_BATTLE;
    const unit = { ...setup.enemies[1]!, id: 'guard-cining#77', codexId: 'guard-cining', skillIds: ['guard.oil'] };
    expect(skillIdsForEnemyUnit(setup, unit)).toEqual(['guard.oil']);

    const noOwn = { ...unit, skillIds: undefined };
    expect(skillIdsForEnemyUnit(setup, noOwn)).toEqual(expect.arrayContaining(['guard.sweep', 'guard.oil']));
    expect(skillsForEnemyUnit(setup, noOwn).map((s) => s.name)).toContain('金吾卫冲撞');

    // 不在 setup 名单里的突围增援 guard-cining#3 也能按 codexId 模板拿到金吾卫技能。
    expect(skillIdsForEnemyUnit(setup, { id: 'guard-cining#3', codexId: 'guard-cining' })).toEqual([
      'guard.sweep',
      'guard.oil',
    ]);
  });

  it('爱妃懿旨召唤出的太监·幻影 / 金吾卫带 skillIds，相邻回合正常出招、不刷「靠不近你」', () => {
    const setup = buildKunningBossBattle(CH01_KUNNING_BOSS_BATTLE.party, {});

    for (const [summonOffset, expectedCodex] of [
      [0, 'eunuch-phantom'],
      [1, 'guard-cining'],
    ] as const) {
      let state = createBattle(setup, 7);
      // 只留蒋妃，玩家站 center（与蒋妃 right 相邻）。
      state = {
        ...state,
        enemies: state.enemies.map((u) => (u.id === BOSS_ID ? u : { ...u, hp: 0 })),
        bossSummons: summonOffset,
      };
      state = playerTurn(state, 'center');

      const bossTurn = forceUnitTurn(state, setup, BOSS_ID);
      const s1 = applyBattleAction(bossTurn, { kind: 'enemy-act' }, setup);
      const summonEvent = s1.events.find(
        (e): e is Extract<typeof s1.events[number], { kind: 'summon' }> => e.kind === 'summon',
      );
      expect(summonEvent).toBeDefined();
      const unitId = summonEvent!.unitId;
      expect(summonEvent!.unitCodexId).toBe(expectedCodex);

      const summoned = s1.state.enemies.find((u) => u.id === unitId)!;
      expect(summoned.hp).toBeGreaterThan(0);
      expect(summoned.skillIds).toEqual(skillIdsForEnemyUnit(setup, summoned));
      expect(summoned.skillIds!.length).toBeGreaterThan(0);

      // 把召唤怪放到与玩家相邻的空位，面朝玩家、招式无冷却，强制其回合。
      const playerSlot = s1.state.party[0]!.slot;
      const freeAdj = adjacentSlotsOf(playerSlot).find((slot) =>
        !s1.state.enemies.some((u) => u.hp > 0 && u.id !== unitId && u.slot === slot) &&
        !s1.state.party.some((u) => u.hp > 0 && u.slot === slot),
      )!;
      expect(freeAdj).toBeDefined();

      const arranged = putAt(s1.state, unitId, {
        slot: freeAdj,
        facing: 'left',
        dodge: 0,
        cooldowns: {},
      });
      const ready: BattleState = {
        ...arranged,
        party: arranged.party.map((u) => ({ ...u, dodge: 0, guarding: false, hp: 160, maxHp: 160 })),
      };
      const turn = forceUnitTurn(ready, setup, unitId);
      expect(planEnemyIntent(turn, setup, unitId)).not.toBeNull();
      const res = applyBattleAction(turn, { kind: 'enemy-act' }, setup);
      const skillEvents = res.events.filter((e) => e.kind === 'enemy-skill');
      expect(skillEvents.length).toBeGreaterThan(0);
      expect(res.state.party[0]!.hp).toBeLessThan(160);
      const logs = res.state.log.slice(-4).map((l) => l.text).join('\n');
      expect(logs).not.toContain('靠不近你');
      // 召唤出的近卫同样参与帝心所钟代承。
      const summonUnit = res.state.enemies.find((u) => u.id === unitId)!;
      expect(summonUnit.hp).toBeGreaterThan(0);
    }

    // 验证召唤的近卫在蒋妃邻格时能被帝心所钟选中代承。
    const checkState = createBattle(setup, 1);
    const redirected = resolveDixinRedirect(
      checkState,
      setup,
      checkState.enemies.find((u) => u.id === BOSS_ID)!,
      false,
    );
    expect(redirected.redirectedFrom).toBe(BOSS_ID);
  });

  it('突围战增援金吾卫（#3）正常进攻玩家，且 guardActions 只在真实有效行动时增加', () => {
    const setup = CH01_KUNNING_GATE_BATTLE;
    const state = createBattle(setup, 3);
    // 显式把玩家放 left、guard#1 放 center（相邻）并将其打到 1 HP 一刀收掉，触发击杀补员。
    let pTurn = playerTurn(state, 'left');
    pTurn = patchUnits(pTurn, (u) => ({ ...u, dodge: 0, crit: 0 }));
    pTurn = putAt(pTurn, 'guard-cining#1', { slot: 'center', hp: 1, facing: 'up' });
    const killRes = applyBattleAction(
      pTurn,
      { kind: 'attack', skillId: 'player.jielitusi', targetId: 'guard-cining#1' },
      setup,
    );
    expect(killRes.events.some((e) => e.kind === 'reinforce')).toBe(true);
    const killed = killRes.state;
    const spawned = killed.enemies.find((u) => u.id === 'guard-cining#3')!;
    expect(spawned).toBeDefined();
    expect(spawned.skillIds).toEqual(expect.arrayContaining(['guard.sweep', 'guard.oil']));

    // 把增援摆到玩家相邻空位行动（若满 4 早退则先用普通非 retreat 局面）。
    const playerSlot = killed.party[0]!.slot;
    const adjSlot = adjacentSlotsOf(playerSlot).find(
      (slot) =>
        !killed.enemies.some((u) => u.hp > 0 && u.id !== spawned.id && u.slot === slot) &&
        !killed.party.some((u) => u.slot === slot),
    )!;
    const ready = putAt(
      patchUnits(killed, (u) => ({ ...u, dodge: 0, guarding: false })),
      spawned.id,
      { slot: adjSlot, facing: 'left', cooldowns: {} },
    );
    const turn = forceUnitTurn(ready, setup, spawned.id);
    expect(turn.phase).toBe('enemy');
    const beforeGuardActions = turn.guardActions ?? 0;
    const hpBefore = turn.party[0]!.hp;
    const res = applyBattleAction(turn, { kind: 'enemy-act' }, setup);
    expect(res.events.some((e) => e.kind === 'enemy-skill')).toBe(true);
    expect(res.state.party[0]!.hp).toBeLessThan(hpBefore);
    expect(res.state.guardActions).toBe(beforeGuardActions + 1);
    expect(res.state.log.slice(-4).map((l) => l.text).join('\n')).not.toContain('靠不近你');

    // 若仍未撤退：再让它所有招式冷却中（蓄势空过），则不计 guardActions。
    if (res.state.phase !== 'retreat') {
      const cooling: BattleState = {
        ...res.state,
        phase: 'enemy',
        enemies: res.state.enemies.map((u) =>
          u.id === spawned.id
            ? { ...u, slot: adjSlot, cooldowns: { 'guard.sweep': 6, 'guard.oil': 6 } }
            : u,
        ),
      };
      const coolTurn = forceUnitTurn(cooling, setup, spawned.id);
      expect(planEnemyIntent(coolTurn, setup, spawned.id)).toBeNull();
      const coolRes = applyBattleAction(coolTurn, { kind: 'enemy-act' }, setup);
      expect(coolRes.state.guardActions).toBe(coolTurn.guardActions);
    }
  });
});

// ------------------------------------------------------------------ 任务 2：帝心所钟图鉴 / 提示 / 落点 / 面粉 / 摘要

describe('任务2：帝心所钟图鉴解锁、代承提示与落点、面粉代承、底栏摘要', () => {
  it('Boss 开场 bossCodexIdsOnSight 返回 jiangfei，配合 markEnemyKnown 后图鉴可见三技能', () => {
    expect(bossCodexIdsOnSight(CH01_KUNNING_BOSS_BATTLE)).toEqual(['jiangfei']);
    expect(bossCodexIdsOnSight(CH01_KUNNING_GATE_BATTLE)).toEqual([]);

    const mem = new Set<string>(['guard-cining']);
    for (const id of bossCodexIdsOnSight(CH01_KUNNING_BOSS_BATTLE)) {
      const known = markEnemyKnown(id, { preview: true, storage: null });
      for (const k of known) mem.add(k);
    }
    expect(mem.has('jiangfei')).toBe(true);

    const state = createBattle(CH01_KUNNING_BOSS_BATTLE, 1);
    const entries = buildBattleCodexEntries(CH01_KUNNING_BOSS_BATTLE, state, mem);
    const bossEntry = entries.find((e) => e.id === 'jiangfei')!;
    expect(bossEntry.known).toBe(true);
    expect(codexVisibleSkills(bossEntry).map((s) => s.name)).toEqual(['帝心所钟', '爱妃懿旨', '凤袖斥退']);

    const scene = readFileSync(join(process.cwd(), 'src/scenes/battle-ch01-scene.ts'), 'utf8');
    expect(scene).toContain('bossCodexIdsOnSight(this.setup)');
    const callCount = scene.split('this.markUnitAndSourceKnown(event.targetId, event.redirectedFrom);').length - 1;
    expect(callCount).toBe(2); // animateAttack + animateItemAttack
  });

  it('Case B：代承者守角点（upperFarRight）无空邻格时，提示「留在原地」且真实 pendingMove=null，预计伤害按承伤者', () => {
    const setup = CH01_KUNNING_BOSS_BATTLE;
    let state = createBattle(setup, 1);
    state = putAt(state, PARTY_ID, { slot: 'upperRight' });
    state = putAt(state, 'guard-cining#1', { slot: 'upperFarRight', facing: 'left' });
    state = putAt(state, 'eunuch-phantom#1', { slot: 'lowerLeft' });
    state = putAt(state, 'eunuch-phantom#2', { slot: 'upperLeft' });
    state = patchUnits(state, (u) => ({ ...u, dodge: 0, crit: 0 }));
    state = playerTurn(state);

    const preview = previewPlayerAttack(state, setup, 'player.jielitusi', BOSS_ID)!;
    expect(preview.redirectedFrom).toBe(BOSS_ID);
    expect(preview.targetSlot).toBe('upperFarRight');
    expect(preview.backstab).toBe(false);

    const hint = attackHint(state, state.enemies.find((u) => u.id === BOSS_ID)!, preview, true);
    expect(hint).toContain('帝心所钟');
    expect(hint).toContain('金吾卫');
    expect(hint).toContain('代承');
    expect(hint).toContain('留在原地');
    expect(hint).not.toContain('命中后可选落点');
    expect(hint).toContain(`预计 ${preview.amount} 伤害`);

    const result = applyBattleAction(
      state,
      { kind: 'attack', skillId: 'player.jielitusi', targetId: BOSS_ID },
      setup,
    );
    expect(result.state.pendingMove).toBeNull();
    expect(result.state.party[0]!.slot).toBe('upperRight');
    const atkEvent = result.events.find(
      (e): e is Extract<typeof result.events[number], { kind: 'attack' }> => e.kind === 'attack',
    )!;
    expect(atkEvent.targetId).toBe(preview.targetId);
    expect(atkEvent.amount).toBe(preview.amount);
    expect(result.state.enemies.find((u) => u.id === BOSS_ID)!.hp).toBe(120);
  });

  it('Case C：蒋妃邻格全满、代承者（upperRight）有空邻格时，提示「命中后可选落点」且弹出 pendingMove', () => {
    const setup = CH01_KUNNING_BOSS_BATTLE;
    let state = createBattle(setup, 1);
    const eunuchA = state.enemies.find((u) => u.id === 'eunuch-phantom#1')!;
    state = putAt(state, PARTY_ID, { slot: 'center' });
    state = putAt(state, 'guard-cining#1', { slot: 'upperRight', facing: 'left' });
    state = putAt(state, 'eunuch-phantom#1', { slot: 'lowerRight' });
    state = putAt(state, 'eunuch-phantom#2', { slot: 'lowerFarRight' });
    state = {
      ...state,
      enemies: [
        ...state.enemies,
        { ...eunuchA, id: 'eunuch-phantom#extra', slot: 'upperFarRight' as const, hp: 38 },
      ],
    };
    state = patchUnits(state, (u) => ({ ...u, dodge: 0, crit: 0 }));
    state = playerTurn(state);

    const preview = previewPlayerAttack(state, setup, 'player.jielitusi', BOSS_ID)!;
    expect(preview.redirectedFrom).toBe(BOSS_ID);
    expect(preview.targetSlot).toBe('upperRight');
    expect(preview.backstab).toBe(false);

    const hint = attackHint(state, state.enemies.find((u) => u.id === BOSS_ID)!, preview, true);
    expect(hint).toContain('由 金吾卫');
    expect(hint).toContain('代承');
    expect(hint).toContain('命中后可选落点');
    expect(hint).toContain(`预计 ${preview.amount} 伤害`);

    const result = applyBattleAction(
      state,
      { kind: 'attack', skillId: 'player.jielitusi', targetId: BOSS_ID },
      setup,
    );
    expect(result.state.pendingMove).not.toBeNull();
    expect(result.state.pendingMove!.targetSlot).toBe('upperRight');
    expect(result.state.pendingMove!.slots).toContain('upperLeft');
  });

  it('普通未代承时 attackHint 保持原格式，不受帝心所钟改动影响', () => {
    const setup = CH01_KUNNING_GATE_BATTLE;
    const state = createBattle(setup, 1);
    const target = state.enemies.find((u) => u.id === 'guard-cining#1')!; // center，相邻玩家 left
    const preview = previewPlayerAttack(state, setup, 'player.jielitusi', target.id)!;
    expect(preview.redirectedFrom).toBeUndefined();
    const hint = attackHint(state, target, preview, true);
    expect(hint.startsWith(`${target.name} · `)).toBe(true);
    expect(hint).not.toContain('代承');
  });

  it('面粉包对蒋妃代承：flourHint 写代承者名、按承伤者算暴击扣减与伤害；事件与日志一致', () => {
    const setup = { ...CH01_KUNNING_BOSS_BATTLE, items: { flour: 2 } };
    let state = createBattle(setup, 5);
    state = putAt(state, PARTY_ID, { slot: 'lowerFarRight' });
    state = playerTurn(state);
    const target = state.enemies.find((u) => u.id === BOSS_ID)!;
    const redirect = resolveDixinRedirect(state, setup, target, false);
    expect(redirect.redirectedFrom).toBe(BOSS_ID);
    const receiver = redirect.target;
    expect(receiver.id).toBe('eunuch-phantom#1');

    const hint = flourHint(state.party[0]!, receiver, true, target.name);
    expect(hint).toContain('代承');
    expect(hint).toContain(receiver.name);
    expect(hint).toContain(`暴击点 −${Math.min(receiver.crit, FLOUR_CRIT_DOWN)}`);
    expect(hint).toContain(`预计 ${flourDamage(state.party[0]!.atk, receiver.defense, receiver.guarding)} 伤害`);

    const res = applyBattleAction(state, { kind: 'attack-item', itemId: 'flour', targetId: BOSS_ID }, setup);
    const itemEvent = res.events.find(
      (e): e is Extract<typeof res.events[number], { kind: 'item-attack' }> => e.kind === 'item-attack',
    )!;
    expect(itemEvent.redirectedFrom).toBe(BOSS_ID);
    expect(itemEvent.targetId).toBe(receiver.id);
    expect(itemEvent.amount).toBe(flourDamage(state.party[0]!.atk, receiver.defense, receiver.guarding));
    expect(itemEvent.critDown).toBe(Math.min(receiver.crit, FLOUR_CRIT_DOWN));
    expect(res.state.enemies.find((u) => u.id === BOSS_ID)!.crit).toBe(target.crit);

    // 代承者暴击只有 2 点时只扣 2（按承伤者当前暴击，不按蒋妃 5）。
    expect(flourHint(state.party[0]!, { ...receiver, crit: 2 }, true, target.name)).toContain('暴击点 −2');

    // 场景 computeHint 不再有为 flour 绕过代承的提前 return 提示，且 animateItemAttack 读取了 redirectedFrom。
    const scene = readFileSync(join(process.cwd(), 'src/scenes/battle-ch01-scene.ts'), 'utf8');
    expect(scene).toContain('const redirect = resolveDixinRedirect(this.state, this.setup, target, false);');
    expect(scene).not.toContain('帝心所钟：将由友方代承');
  });

  it('底栏摘要 battleSummary 显示帝心所钟代承主体与伤害（不再只显示命中句），非代承摘要回归不变', () => {
    const setup = CH01_KUNNING_BOSS_BATTLE;
    let state = createBattle(setup, 11);
    state = putAt(state, PARTY_ID, { slot: 'lowerFarRight' });
    state = playerTurn(state);
    state = patchUnits(state, (u) => ({ ...u, dodge: 0 }));
    const res = applyBattleAction(
      state,
      { kind: 'attack', skillId: 'player.jielitusi', targetId: BOSS_ID },
      setup,
    );
    const atk = res.events.find(
      (e): e is Extract<typeof res.events[number], { kind: 'attack' }> => e.kind === 'attack' && !e.dodged,
    )!;
    const summary = battleSummary(res.state.log);
    expect(summary).toContain('代承');
    expect(summary).toContain(`-${atk.amount}`);
    expect(summary).toContain('太监');
    expect(summary.length).toBeLessThanOrEqual(SUMMARY_MAX);

    const flourRes = applyBattleAction(
      { ...state, items: { flour: 1 } },
      { kind: 'attack-item', itemId: 'flour', targetId: BOSS_ID },
      { ...setup, items: { flour: 1 } },
    );
    const itemSum = battleSummary(flourRes.state.log);
    expect(itemSum).toContain('代承');
    expect(itemSum.length).toBeLessThanOrEqual(SUMMARY_MAX);

    const plain = [{ seq: 1, text: '解离突刺命中正面（-23）。', tone: 'player' as const }];
    expect(battleSummary(plain)).toBe('解离突刺命中正面（-23）。');
  });
});

// ------------------------------------------------------------------ 任务 3：撤退结算与突围进度/边界

describe('任务3：settleBattleRetreat 撤退结算与突围文案/边界', () => {
  function richRun(): RunStateV1 {
    const base = starterRun();
    const spicy = planFieldUse('spicy', 3, []);
    if (!spicy.ok) throw new Error('spicy plan failed');
    const nuggets = planFieldUse('nuggets', 3, spicy.runBuffs);
    if (!nuggets.ok) throw new Error('nuggets plan failed');
    return {
      ...base,
      party: base.party.map((c) => ({ ...c, hp: 160, exp: 42 })),
      inventory: { phone: 1, bun: 5, flour: 4, spicy: 3, nuggets: 3 },
      activeBuffs: nuggets.runBuffs,
      money: 88,
    };
  }

  function usedState(run: RunStateV1, hp: number) {
    const base = createBattle({ ...CH01_KUNNING_GATE_BATTLE, items: { bun: 5, flour: 4 } }, 1);
    return {
      ...base,
      party: base.party.map((u) => ({ ...u, id: run.party[0]!.id, hp })),
      itemsUsed: { bun: 2, flour: 3 } as Readonly<Record<string, number>>,
    };
  }

  it('消耗品不返还（与 settleBattle 同口径扣减），且原 run 不被修改', () => {
    const run = richRun();
    const snapshot = JSON.stringify(run);
    const state = usedState(run, 90);
    const next = settleBattleRetreat(run, state);
    expect(next.inventory.bun).toBe(3);
    expect(next.inventory.flour).toBe(1);
    expect(next.inventory.spicy).toBe(run.inventory.spicy);
    expect(JSON.stringify(run)).toBe(snapshot);

    const settleRef = settleBattle(run, {
      victory: false,
      party: [{ id: run.party[0]!.id, hp: 90 }],
      enemies: [],
      itemsUsed: state.itemsUsed,
    });
    expect(next.inventory).toEqual(settleRef.run.inventory);
  });

  it('HP 不回满、按实际剩余 HP 写回，且最低保底 1（上限取角色有效 maxHp）', () => {
    const run = richRun();
    const next = settleBattleRetreat(run, usedState(run, 37));
    expect(next.party[0]!.hp).toBe(37);
    expect(next.party[0]!.hp).toBeLessThan(run.party[0]!.hp);

    expect(settleBattleRetreat(run, usedState(run, 0)).party[0]!.hp).toBe(1);
    expect(settleBattleRetreat(run, usedState(run, 9999)).party[0]!.hp).toBe(
      maxHpForCharacter(run, run.party[0]!),
    );
  });

  it('activeBuffs 每场剩余场次 −1（归零移除），与 settleBattle 的 buff 扣减一致；不发经验/掉落', () => {
    const run = richRun();
    const customBuffs = run.activeBuffs.map((b, i) => ({ ...b, battlesLeft: i === 0 ? 1 : 2 }));
    const r0 = { ...run, activeBuffs: customBuffs };
    const next = settleBattleRetreat(r0, usedState(r0, 80));
    expect(next.activeBuffs).toHaveLength(1);
    expect(next.activeBuffs[0]!.battlesLeft).toBe(1);

    const ref = settleBattle(r0, {
      victory: false,
      party: [{ id: r0.party[0]!.id, hp: 80 }],
      enemies: [],
      itemsUsed: usedState(r0, 80).itemsUsed,
    });
    expect(next.activeBuffs).toEqual(ref.run.activeBuffs);

    expect(next.party[0]!.level).toBe(run.party[0]!.level);
    expect(next.party[0]!.exp).toBe(42);
    expect(next.money).toBe(88);
    expect(next.fragments).toEqual(run.fragments);
  });

  it('幂等不重复扣：settleBattleRetreatOnce 对同一场第二次/第三次调用原样返回已结算 run', () => {
    const run = richRun();
    const state = usedState(run, 64);
    const once = settleBattleRetreatOnce(run, state, null);
    const twice = settleBattleRetreatOnce(run, state, once);
    const thrice = settleBattleRetreatOnce(once, state, twice);
    expect(twice).toBe(once);
    expect(thrice).toBe(once);
    expect(twice.inventory.bun).toBe(3);
    expect(twice.party[0]!.hp).toBe(64);
  });

  it('突围文案与场景撤退接线：ruleText 准确、HUD 牵制进度、兜底文案与 Boss 四狮引泉文案', () => {
    const ruleText = CH01_KUNNING_GATE_BATTLE.intro.ruleText;
    expect(ruleText).not.toContain('撑到第 2 轮');
    expect(ruleText).toContain('牵制');
    expect(ruleText).toContain('4 次');
    expect(ruleText).toContain('满 4 人');
    expect(KUNNING_GATE_VICTORY.text).not.toContain('杀出偏门');
    expect(KUNNING_BOSS_VICTORY.lines.join('\n')).toContain('四道引泉');
    expect(KUNNING_BOSS_VICTORY.lines.join('\n')).not.toMatch(/六道水弧|水心|爱心/);

    const scene = readFileSync(join(process.cwd(), 'src/scenes/battle-ch01-scene.ts'), 'utf8');
    expect(scene).toContain('牵制进度 · 敌方行动');
    expect(scene).toContain('this.state.guardActions ?? 0');
    expect(scene).toContain('this.settleBattleOnce(false);'); // 突围战败仍走规则 31 战败结算
  });

  it('场上金吾卫清空走 retreat（缺口出现，趁现在撤！）且不留 pendingMove/activeId', () => {
    const setup = CH01_KUNNING_GATE_BATTLE;
    const base = createBattle(setup, 1);
    const wiped: BattleState = {
      ...base,
      activeId: null,
      pendingMove: null,
      enemies: base.enemies.map((u) => ({ ...u, hp: 0, gauge: 0 })),
    };
    const res = startNextTurn(wiped, setup);
    expect(res.state.phase).toBe('retreat');
    expect(res.state.pendingMove).toBeNull();
    expect(res.state.activeId).toBeNull();
    const retreatEv = res.events.find(
      (e): e is Extract<typeof res.events[number], { kind: 'retreat' }> => e.kind === 'retreat',
    )!;
    expect(retreatEv.text).toBe(KUNNING_GATE_GAP_RETREAT_TEXT);
    expect(retreatEv.text).toBe('缺口出现，趁现在撤！');
  });

  it('击杀补回第 4 只触发满编撤退时，取消攻击产生的 pendingMove，核心进入干净终态不再卡死', () => {
    const setup = CH01_KUNNING_GATE_BATTLE;
    const base = patchUnits(createBattle(setup, 2), (u) => ({ ...u, dodge: 0 }));
    const g1 = base.enemies.find((u) => u.id === 'guard-cining#1')!;
    const g2 = base.enemies.find((u) => u.id === 'guard-cining#2')!;
    const cleanEnemies: BattleUnit[] = [
      { ...g1, slot: 'center', hp: 10, facing: 'down', dodge: 0 },
      { ...g2, slot: 'lowerLeft', hp: 48, facing: 'down', dodge: 0 },
      { ...g1, id: 'guard-cining#3', slot: 'lowerFarLeft', hp: 48, facing: 'down', dodge: 0 },
      { ...g1, id: 'guard-cining#4', slot: 'lowerRight', hp: 48, facing: 'down', dodge: 0 },
    ];
    const pTurn = playerTurn(
      {
        ...base,
        enemies: cleanEnemies,
        reinforcementsSpawned: 1,
        guardActions: 0,
        items: {},
      },
      'left',
    );
    const finalP: BattleState = {
      ...pTurn,
      party: pTurn.party.map((u) => ({ ...u, crit: 0, will: 2 })),
    };

    // 对照组：关闭满 4 撤退，同一刀确实会产生 pendingMove（证明本站位本可触发落点）。
    const controlSetup: BattleSetup = {
      ...setup,
      guardReinforce: { ...KUNNING_GUARD_REINFORCE, retreatWhenFull: false, retreatAfterActions: 999 },
    };
    const control = applyBattleAction(
      finalP,
      { kind: 'attack', skillId: 'player.jielitusi', targetId: 'guard-cining#1' },
      controlSetup,
    );
    expect(control.state.pendingMove).not.toBeNull();

    // 正式突围战：kill 补回第 4 只 → living=4 且 reinforcementsSpawned>=1 → 立即撤退并清掉 pendingMove。
    const res = applyBattleAction(
      finalP,
      { kind: 'attack', skillId: 'player.jielitusi', targetId: 'guard-cining#1' },
      setup,
    );
    expect(res.state.phase).toBe('retreat');
    expect(res.state.pendingMove).toBeNull();
    expect(res.state.activeId).toBeNull();
    expect(res.events.filter((e) => e.kind === 'retreat')).toHaveLength(1);
    expect(Object.keys(res.state.intents)).toHaveLength(0);

    // 撤退后再发任何动作或 startNextTurn 都不再改变状态、不抛错、不再发 retreat。
    const after = applyBattleAction(res.state, { kind: 'post-move', slot: 'upperLeft' }, setup);
    expect(after.state).toBe(res.state);
    expect(after.events).toEqual([]);
    const next = startNextTurn({ ...res.state, activeId: null }, setup);
    expect(next.state.phase).toBe('retreat');
    expect(next.events).toEqual([]);
    expect(isAdjacentSlot('left', 'center')).toBe(true);
  });
});

// ------------------------------------------------------------------ 任务 4：AI / 凤袖 / 落点 / 描述 / 技能名 / 保底日志

describe('任务4：AI 自卫、召唤落点顺序、三技能描述、金吾卫招式名、保底日志', () => {
  it('pickBossSummonSlot 顺序为 upperRight → center → lowerRight → upperFarRight → lowerFarRight（角点最后）', () => {
    const base = createBattle(CH01_KUNNING_BOSS_BATTLE, 1);
    const bossSlot: SlotId = 'right';
    const expected: SlotId[] = ['upperRight', 'center', 'lowerRight', 'upperFarRight', 'lowerFarRight'];
    const blockers: BattleUnit[] = [];
    for (const slot of expected) {
      const state = {
        ...base,
        party: base.party.map((u) => ({ ...u, slot: 'left' as const, hp: 999, maxHp: 999 })),
        enemies: [...base.enemies.map((u) => ({ ...u, hp: 0 })), ...blockers],
      };
      expect(pickBossSummonSlot(state, bossSlot)).toBe(slot);
      blockers.push({ ...base.enemies[1]!, id: `block-${slot}`, slot, hp: 48 });
    }
    // 相邻空位（含角点）全占完后 → 其余中间七点空位（upperLeft），不会跳去其它死角。
    const filled: BattleState = {
      ...base,
      party: base.party.map((u) => ({ ...u, slot: 'left' as const, hp: 999, maxHp: 999 })),
      enemies: [
        ...base.enemies.map((u) => ({ ...u, hp: 0 })),
        ...blockers,
      ],
    };
    expect(pickBossSummonSlot(filled, bossSlot)).toBe('upperLeft');

    // 11 格全满 → null。
    const allSlotsList: SlotId[] = [...MIDDLE_SEVEN_SLOTS, ...CORNER_SLOTS];
    const full = {
      ...base,
      party: base.party.map((u) => ({ ...u, slot: 'center' as const, hp: 999, maxHp: 999 })),
      enemies: allSlotsList
        .filter((s) => s !== 'center')
        .map((s, i) => ({ ...base.enemies[1]!, id: `m-${i}`, slot: s, hp: 48 })),
    };
    expect(pickBossSummonSlot(full, bossSlot)).toBeNull();
  });

  it('living=2、爱妃懿旨冷却 1（beginTurn 后）、玩家相邻：凤袖自卫 intent 非空且执行真实攻击', () => {
    const setup = CH01_KUNNING_BOSS_BATTLE;
    let state = patchUnits(createBattle(setup, 4), (u) => ({ ...u, dodge: 0, crit: 0 }));
    const boss = state.enemies.find((u) => u.id === BOSS_ID)!;
    const guard = state.enemies.find((u) => u.id === 'guard-cining#1')!;
    state = {
      ...state,
      enemies: [
        { ...boss, cooldowns: { 'jiangfei.yizhi': 2 }, hp: 120 },
        { ...guard, slot: 'upperFarLeft', hp: 48 },
      ],
      party: state.party.map((u) => ({ ...u, slot: 'center' as const, hp: 160, maxHp: 160, guarding: false })),
    };
    const turn = forceUnitTurn(state, setup, BOSS_ID);
    expect(turn.enemies.find((u) => u.id === BOSS_ID)!.cooldowns['jiangfei.yizhi']).toBe(1);
    const intent = planEnemyIntent(turn, setup, BOSS_ID);
    expect(intent).not.toBeNull();
    expect(intent).toMatchObject({ kind: 'skill', skillId: 'jiangfei.fengxiu' });
    const hpBefore = turn.party[0]!.hp;
    const res = applyBattleAction(turn, { kind: 'enemy-act' }, setup);
    const sk = res.events.find(
      (e): e is Extract<typeof res.events[number], { kind: 'enemy-skill' }> => e.kind === 'enemy-skill',
    )!;
    expect(sk.skillId).toBe('jiangfei.fengxiu');
    expect(res.state.party[0]!.hp).toBeLessThan(hpBefore);
    expect(res.state.enemies.find((u) => u.id === BOSS_ID)!.slot).toBe('right');

    // 玩家不相邻时仍然端坐等待（不移动、不放凤袖）。
    const far = putAt(turn, PARTY_ID, { slot: 'left' });
    const farEnemy = {
      ...far,
      enemies: far.enemies.map((u) => u.id === BOSS_ID ? { ...u, cooldowns: { 'jiangfei.yizhi': 1 } } : u),
    };
    expect(planEnemyIntent(farEnemy, setup, BOSS_ID)).toBeNull();
  });

  it('三技能 desc 含代承/面粉/召唤参与、交替顺序、间隔 2 次自身行动、凤袖不击退等关键约束', () => {
    const dixin = SKILLS['jiangfei.dixin']!.desc;
    expect(dixin).toContain('攻击道具');
    expect(dixin).toContain('代承者计算');
    expect(dixin).toContain('近卫');
    expect(dixin).toContain('全站位');

    const yizhi = SKILLS['jiangfei.yizhi']!.desc;
    expect(yizhi).toContain('少于 3 人');
    expect(yizhi).toContain('交替');
    expect(yizhi.indexOf('太监·幻影')).toBeLessThan(yizhi.indexOf('金吾卫'));
    expect(yizhi).toContain('间隔 2 次自身行动');
    expect(yizhi).toContain('第 1、2 次自身行动冷却未好');
    expect(yizhi).toContain('第 3 次自身行动恢复可用');

    const fengxiu = SKILLS['jiangfei.fengxiu']!.desc;
    expect(fengxiu).toContain('不击退');
    expect(fengxiu).toContain('相邻');
  });

  it('金吾卫招式名/描述统一为金吾卫，不再含「禁军」，数值完全不动', () => {
    for (const id of GUARD_SKILLS) {
      const s = resolveSkill(id);
      expect(s.name).not.toContain('禁军');
      expect(s.desc).not.toContain('禁军');
    }
    expect(resolveSkill('guard.oil').name).toBe('金吾卫冲撞');
    expect(resolveSkill('guard.sweep').desc).toBe('金吾卫的铁臂扫过正面与侧面。');
    expect(resolveSkill('guard.sweep').power).toBe(0.75);
    expect(resolveSkill('guard.oil').power).toBe(1.1);
    expect(resolveSkill('guard.oil').cooldown).toBe(2);
  });

  it('防御减半真实降低伤害时才写「防御减半」；最低 1 点保底（不防御也 1 点）时写普通伤害格式不误导', () => {
    const setup = buildKunningBossBattle(CH01_KUNNING_BOSS_BATTLE.party, {});
    let state = patchUnits(createBattle(setup, 9), (u) => ({ ...u, dodge: 0, crit: 0 }));
    state = {
      ...state,
      party: state.party.map((u) => ({
        ...u, slot: 'center' as const, hp: 160, maxHp: 160, defense: 7, guarding: true,
      })),
    };
    const turn = forceUnitTurn(state, setup, BOSS_ID);
    const res = applyBattleAction(turn, { kind: 'enemy-act' }, setup);
    const sk = res.events.find(
      (e): e is Extract<typeof res.events[number], { kind: 'enemy-skill' }> => e.kind === 'enemy-skill',
    )!;
    expect(sk.skillId).toBe('jiangfei.fengxiu');
    expect(sk.amount).toBe(1);
    expect(sk.text).toContain('（-1）');
    expect(sk.text).not.toContain('防御减半');

    // 对照：金吾卫招式打低防玩家、防御确实让伤害下降 → 保留「防御减半」。
    const guard = state.enemies.find((u) => u.id === 'guard-cining#1')!;
    const guardState: BattleState = {
      ...state,
      party: state.party.map((u) => ({ ...u, slot: 'left' as const, hp: 200, maxHp: 200, defense: 2, guarding: true })),
      enemies: state.enemies.map((u) =>
        u.id === guard.id ? { ...u, slot: 'center', facing: 'left', cooldowns: { 'guard.oil': 0 } } : { ...u, hp: 0 },
      ),
    };
    const gTurn = forceUnitTurn(guardState, setup, guard.id);
    const gRes = applyBattleAction(gTurn, { kind: 'enemy-act' }, setup);
    const gSkill = gRes.events.find(
      (e): e is Extract<typeof gRes.events[number], { kind: 'enemy-skill' }> => e.kind === 'enemy-skill',
    );
    expect(gSkill).toBeDefined();
    if (gSkill?.hit) {
      expect(gSkill.text).toContain('防御减半');
    }
  });
});

// ------------------------------------------------------------------ 任务 5：战斗插话触发 / 不连播 / cue 计划 / 跳过

describe('任务5：战斗插话首次攻击才触发 5-A、A 后不当即连播 B、cue 计划完整、跳过收尾一致', () => {
  it('reducer playerAttackActions：移动/防御/待机/回血物品不计，普通攻击/技能/攻击道具计，post-move 不重复计', () => {
    const setup = { ...CH01_KUNNING_BOSS_BATTLE, items: { bun: 2, flour: 2 } };
    const base = createBattle(setup, 1);
    expect(base.playerAttackActions).toBe(0);
    const baseTalkInput = { phase: 'player' as const, bossHp: 120, bossMaxHp: 120, aPlayed: false, bPlayed: false };

    const moveRes = applyBattleAction(playerTurn(base, 'left'), { kind: 'move', slot: 'upperLeft' }, setup);
    expect(moveRes.state.playerActions).toBe(1);
    expect(moveRes.state.playerAttackActions).toBe(0);
    expect(nextKunningBossTalk({
      ...baseTalkInput,
      playerActions: moveRes.state.playerActions!,
      playerAttackActions: moveRes.state.playerAttackActions,
    })).toBeNull();

    const guardRes = applyBattleAction(playerTurn(base, 'left'), { kind: 'guard' }, setup);
    expect(guardRes.state.playerAttackActions).toBe(0);
    expect(nextKunningBossTalk({
      ...baseTalkInput,
      playerActions: guardRes.state.playerActions!,
      playerAttackActions: guardRes.state.playerAttackActions,
    })).toBeNull();

    const waitRes = applyBattleAction(playerTurn(base, 'left'), { kind: 'wait' }, setup);
    expect(waitRes.state.playerAttackActions).toBe(0);

    const atkRes = applyBattleAction(
      playerTurn(base, 'left'),
      { kind: 'attack', skillId: 'player.jielitusi', targetId: 'guard-cining#1' },
      setup,
    );
    expect(atkRes.state.playerAttackActions).toBe(1);
    expect(nextKunningBossTalk({
      ...baseTalkInput,
      playerActions: atkRes.state.playerActions!,
      playerAttackActions: atkRes.state.playerAttackActions,
    })).toBe('bossTalkA');
    if (atkRes.state.pendingMove) {
      const post = applyBattleAction(
        atkRes.state,
        { kind: 'post-move', slot: atkRes.state.party[0]!.slot },
        setup,
      );
      expect(post.state.playerAttackActions).toBe(1);
      expect(post.state.playerActions).toBe(1);
    }

    const hurt = { ...base, party: base.party.map((u) => ({ ...u, hp: u.hp - 30 })) };
    const useBun = applyBattleAction(playerTurn(hurt, 'left'), { kind: 'use-item', itemId: 'bun' }, setup);
    expect(useBun.state.playerAttackActions ?? 0).toBe(0);
    const flourRes = applyBattleAction(
      playerTurn(useBun.state, 'left'),
      { kind: 'attack-item', itemId: 'flour', targetId: 'guard-cining#1' },
      setup,
    );
    expect(flourRes.events.length).toBeGreaterThan(0);
    expect(flourRes.state.playerAttackActions).toBe(1);

    // 普通攻击（basic）同样 +1。
    const basicRes = applyBattleAction(
      playerTurn(base, 'left'),
      { kind: 'attack', skillId: 'player.basic', targetId: 'guard-cining#1' },
      setup,
    );
    expect(basicRes.state.playerAttackActions).toBe(1);
  });

  it('跨双阈值首击也只先触发 5-A；5-A 后至少隔一次玩家行动才播 5-B；各只播一次', () => {
    const base = { phase: 'player' as const, bossMaxHp: 120 };
    expect(nextKunningBossTalk({
      ...base, bossHp: 80, playerActions: 1, playerAttackActions: 1, aPlayed: false, bPlayed: false,
    })).toBe('bossTalkA');

    const afterA = {
      ...base, bossHp: 80, aPlayed: true, bPlayed: false, aPlayedAtPlayerActions: 1,
    };
    expect(nextKunningBossTalk({ ...afterA, playerActions: 1, playerAttackActions: 1 })).toBeNull();
    expect(nextKunningBossTalk({ ...afterA, playerActions: 2, playerAttackActions: 1 })).toBe('bossTalkB');
    expect(nextKunningBossTalk({ ...afterA, bPlayed: true, playerActions: 3 })).toBeNull();
    expect(nextKunningBossTalk({ ...afterA, bossHp: 0, phase: 'victory', playerActions: 5 })).toBeNull();
  });

  it('kunningBattleTalkPlan 包含 resolve-grip / guards-surge / retreat-swirl，kunningBattleTalkLines 与其 lines 完全一致', () => {
    const planB = kunningBattleTalkPlan('bossTalkB');
    expect(planB.lines).toHaveLength(6);
    expect(planB.cuesBeforeLine).toHaveLength(6);
    expect(planB.cuesBeforeLine[4]).toContain(KUNNING_CUES.resolveGrip);
    expect(planB.lines[4]!.text).toBe('……说得对。她不是真的蒋玉。');
    expect(planB.trailingCues).toEqual([]);

    const planGate = kunningBattleTalkPlan('gateRetreat');
    expect(planGate.lines).toHaveLength(3);
    expect(planGate.cuesBeforeLine[0]).toContain(KUNNING_CUES.guardsSurge);
    expect(planGate.trailingCues).toContain(KUNNING_CUES.retreatSwirl);

    for (const seg of ['bossTalkA', 'bossTalkB', 'gateRetreat'] as const) {
      expect(kunningBattleTalkLines(seg)).toEqual(kunningBattleTalkPlan(seg).lines);
      const ref = planKunningSegment(KUNNING_SCRIPT[seg]);
      const allCues = [
        ...kunningBattleTalkPlan(seg).cuesBeforeLine.flat(),
        ...kunningBattleTalkPlan(seg).trailingCues,
      ];
      expect(allCues).toEqual([...ref.cuesBeforeLine.flat(), ...ref.trailingCues]);
    }
  });

  it('插话立绘走 alignForLine、跳过与自然收尾共用 finishBattleTalk、cue 对象与跳过按钮在 cleanup/resetRun 清理', () => {
    const scene = readFileSync(join(process.cwd(), 'src/scenes/battle-ch01-scene.ts'), 'utf8');
    expect(scene).toContain('this.portrait?.alignForLine(event.line)');
    const cleanupSlice = scene.slice(scene.indexOf('private cleanup(): void {'));
    expect(cleanupSlice).toContain('this.clearBattleTalkCues();');
    expect(cleanupSlice).toContain('this.talkSkipContainer?.destroy();');
    expect(cleanupSlice).toContain('this.portrait?.destroy();');
    expect(cleanupSlice).toContain('this.talkSequenceToken = null;');

    // onBattlePointerDown 在 reading.begin 之前拦截跳过命中，防止跳过后同一次 pointerup 又推进一句。
    const downSlice = scene.slice(
      scene.indexOf('private onBattlePointerDown('),
      scene.indexOf('private playFirstBattlePunch('),
    );
    expect(downSlice.indexOf('skipActiveBattleTalk')).toBeLessThan(downSlice.indexOf('this.reading.begin(pointer)'));
  });
});
