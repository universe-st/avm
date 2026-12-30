import { describe, expect, it } from 'vitest';
import type {
  BattleEvent,
  BattlePartySetup,
  BattleSetup,
  BattleState,
  BattleUnit,
  SlotId,
} from '../src/battle/types';
import {
  applyBattleAction,
  createBattle,
  livingEnemies,
  previewPlayerAttack,
  resolveDixinRedirect,
  startNextTurn,
} from '../src/battle/core/battle';
import { formatIntent, planEnemyIntent } from '../src/battle/core/ai';
import {
  adjacentSlotsOf,
  KUNNING_REDIRECT_PRIORITY,
  MIDDLE_SEVEN_SLOTS,
} from '../src/battle/core/slots';
import { computeDamage } from '../src/battle/core/damage';
import { JIANGFEI_SKILLS, SKILLS, resolveSkill } from '../src/battle/data/skills';
import {
  buildKunningBossBattle,
  CH01_KUNNING_BOSS_BATTLE,
  CH01_KUNNING_BOSS_BATTLE_ID,
  KUNNING_BOSS_VICTORY_PREVIEW_LEVEL,
  kunningBossVictoryPreviewRun,
} from '../src/battle/data/kunning-boss-battle';
import {
  KUNNING_BOSS_FIXED_DROPS,
  KUNNING_BOSS_RULES,
} from '../src/battle/data/kunning-battle';
import { CH01_KUNNING_GATE_BATTLE } from '../src/battle/data/kunning-gate-battle';
import { applyMinerInfiltration } from '../src/battle/data/miner-infiltration';
import {
  dropsForEncounter,
  dropsForEnemy,
  dropsForSetup,
  dropSummaryText,
  isEmptyDrops,
} from '../src/rpg/drops';
import {
  buildBattleCodexEntries,
  CODEX_UNKNOWN_VALUE,
  codexAttributes,
  codexVisibleSkills,
} from '../src/battle/codex-entries';
import {
  BATTLE_HEAD_FOR_ART,
  BATTLE_JIANGFEI_ART,
  BATTLE_JIANGFEI_ATTACKS,
} from '../src/assets/keys';
import { FLOUR_CRIT_DOWN } from '../src/rpg/items';
import { buildPartyFromRun } from '../src/battle/data/party';
import { buildPreviewState } from '../src/battle/core/preview';

/**
 * 坤宁宫 · 蒋妃 Boss 战（2026-12-29）：
 * 帝心所钟 / 爱妃懿旨 / 凤袖斥退 / HP 归零立即胜利 / 禁蚀变 / 掉落 / 图鉴。
 */

const setup = CH01_KUNNING_BOSS_BATTLE;
const PARTY_ID = setup.party[0]!.id;
const BOSS_ID = 'jiangfei';
const GUARD_ID = 'guard-cining#1';
const EUNUCH_A = 'eunuch-phantom#1';
const EUNUCH_B = 'eunuch-phantom#2';

function fresh(seed = 1, customSetup: BattleSetup = setup): BattleState {
  return createBattle(customSetup, seed);
}

function setPlayerSlot(state: BattleState, slot: SlotId): BattleState {
  return {
    ...state,
    party: state.party.map((unit, index) => (index === 0 ? { ...unit, slot } : unit)),
  };
}

function patchEnemy(state: BattleState, id: string, patch: Partial<BattleUnit>): BattleState {
  return {
    ...state,
    enemies: state.enemies.map((unit) => (unit.id === id ? { ...unit, ...patch } : unit)),
  };
}

function playerAct(state: BattleState): BattleState {
  return { ...state, phase: 'player', activeId: PARTY_ID, pendingMove: null };
}

function unitOf(state: BattleState, id: string): BattleUnit {
  const found = state.enemies.find((unit) => unit.id === id);
  if (!found) throw new Error(`missing enemy ${id}`);
  return found;
}

function onlyBossAlive(state: BattleState): BattleState {
  return {
    ...state,
    enemies: state.enemies.map((unit) =>
      unit.id === BOSS_ID ? unit : { ...unit, hp: 0 },
    ),
  };
}

/** 强制轮到蒋妃：跑条只把蒋妃推到 1000（其余归 0），走真实 `startNextTurn/beginTurn`（含冷却 −1）。 */
function forceBossTurn(state: BattleState, customSetup: BattleSetup = setup): BattleState {
  const forced: BattleState = {
    ...state,
    activeId: null,
    pendingMove: null,
    surprise: null,
    party: state.party.map((unit) => ({ ...unit, gauge: 0 })),
    enemies: state.enemies.map((unit) => ({
      ...unit,
      gauge: unit.id === BOSS_ID ? 1000 : 0,
    })),
  };
  const started = startNextTurn(forced, customSetup);
  expect(started.state.activeId).toBe(BOSS_ID);
  return started.state;
}

function bossAct(state: BattleState, customSetup: BattleSetup = setup) {
  return applyBattleAction(forceBossTurn(state, customSetup), { kind: 'enemy-act' }, customSetup);
}

function attackEvents(events: readonly BattleEvent[]) {
  return events.filter(
    (event): event is Extract<BattleEvent, { kind: 'attack' }> => event.kind === 'attack',
  );
}

function withSkills(...skills: string[]): BattleSetup {
  return {
    ...setup,
    party: setup.party.map((unit) => ({ ...unit, skills })),
  };
}

function withItems(items: Readonly<Record<string, number>>, customSetup: BattleSetup = setup): BattleSetup {
  return { ...customSetup, items };
}

function expectedPlayerDamage(
  actor: BattleUnit,
  target: BattleUnit,
  event: Extract<BattleEvent, { kind: 'attack' }>,
  skillId: string,
  skillLevel = 1,
): number {
  const skill = resolveSkill(skillId);
  return computeDamage({
    atk: actor.atk,
    power: skill.power * (1 + 0.1 * (skillLevel - 1)),
    backstab: event.backstab,
    ...(skill.backstabMultiplier === undefined
      ? {}
      : { backstabMultiplier: skill.backstabMultiplier }),
    defense: target.defense,
    ...(skill.backstabDefensePierce === undefined
      ? {}
      : { backstabDefensePierce: skill.backstabDefensePierce }),
    guarding: false,
    ...(event.crit ? { critMultiplier: event.critMultiplier } : {}),
  });
}

describe('坤宁宫 Boss · 开局编制与模板', () => {
  it('蒋妃 right / 金吾卫 center / 太监·幻影 upperRight + lowerRight（全部显式点位）', () => {
    expect(CH01_KUNNING_BOSS_BATTLE.id).toBe('battle.ch01.kunning.boss');
    expect(CH01_KUNNING_BOSS_BATTLE.id).toBe(CH01_KUNNING_BOSS_BATTLE_ID);
    expect(CH01_KUNNING_BOSS_BATTLE.arena).toBe('kunning');
    expect(CH01_KUNNING_BOSS_BATTLE.noInfiltration).toBe(true);
    expect(CH01_KUNNING_BOSS_BATTLE.bossRules).toEqual(KUNNING_BOSS_RULES);
    expect(CH01_KUNNING_BOSS_BATTLE.fixedDrops).toEqual(KUNNING_BOSS_FIXED_DROPS);

    const state = fresh();
    expect(state.enemies.map((unit) => [unit.id, unit.codexId, unit.slot, unit.hp])).toEqual([
      [BOSS_ID, 'jiangfei', 'right', 120],
      [GUARD_ID, 'guard-cining', 'center', 48],
      [EUNUCH_A, 'eunuch-phantom', 'upperRight', 38],
      [EUNUCH_B, 'eunuch-phantom', 'lowerRight', 38],
    ]);
    const boss = unitOf(state, BOSS_ID);
    expect(boss).toMatchObject({
      name: '蒋妃',
      level: 6,
      atk: 10,
      spd: 7,
      defense: 4,
      dodge: 0,
      crit: 5,
      art: 'jiangfei',
      behavior: 'stationary',
      facing: 'left',
      hp: 120,
      maxHp: 120,
    });
    expect([...setup.enemies[0]!.skills]).toEqual([...JIANGFEI_SKILLS]);
    expect(boss.facing).toBe('left');
    expect(unitOf(state, GUARD_ID)).toMatchObject({
      name: '金吾卫',
      atk: 12,
      spd: 13,
      defense: 4,
      dodge: 1,
      crit: 8,
      art: 'guard',
      behavior: 'chaser',
    });
    expect(unitOf(state, EUNUCH_A)).toMatchObject({
      name: '太监·幻影',
      atk: 10,
      spd: 12,
      defense: 3,
      dodge: 2,
      crit: 8,
      art: 'eunuch',
      behavior: 'chaser',
    });
    expect(state.guardActions).toBe(0);
    expect(state.bossSummons).toBe(0);
    expect(state.reinforcementsSpawned).toBe(0);
    expect(state.playerActions).toBe(0);
  });

  it('buildKunningBossBattle 可覆盖真实队伍与道具，静态常量不变', () => {
    const party: BattlePartySetup[] = [{ ...setup.party[0]!, hp: 17, maxHp: 40 }];
    const built = buildKunningBossBattle(party, { flour: 2 });
    expect(built.party[0]).toMatchObject({ hp: 17, maxHp: 40 });
    expect(built.items).toEqual({ flour: 2 });
    expect(built.id).toBe(CH01_KUNNING_BOSS_BATTLE_ID);
    expect(built.bossRules).toEqual(KUNNING_BOSS_RULES);
    expect(setup.items).toBeUndefined();
    expect(setup.party[0]!.maxHp).not.toBe(40);
  });
});

describe('坤宁宫 Boss · 帝心所钟（友方代承）', () => {
  it('相邻点/优先顺序：先中间七点展示顺序，再四角', () => {
    expect(KUNNING_REDIRECT_PRIORITY).toEqual([...MIDDLE_SEVEN_SLOTS, ...(['upperFarLeft', 'upperFarRight', 'lowerFarLeft', 'lowerFarRight'] as const)]);
    expect(adjacentSlotsOf('right')).toEqual([
      'upperRight',
      'upperFarRight',
      'center',
      'lowerRight',
      'lowerFarRight',
    ]);
    const priorityForRight = KUNNING_REDIRECT_PRIORITY.filter((slot) =>
      adjacentSlotsOf('right').includes(slot),
    );
    expect(priorityForRight).toEqual([
      'upperRight',
      'center',
      'lowerRight',
      'upperFarRight',
      'lowerFarRight',
    ]);
  });

  it('普通攻击指向蒋妃 → 相邻友方（按固定顺序：upperRight 的太监）代承，蒋妃 0 伤', () => {
    const state = playerAct(setPlayerSlot(fresh(), 'lowerFarRight'));
    const actor = state.party[0]!;
    const beforeEunuch = unitOf(state, EUNUCH_A);
    const result = applyBattleAction(
      state,
      { kind: 'attack', skillId: 'player.basic', targetId: BOSS_ID },
      setup,
    );
    const attack = attackEvents(result.events)[0]!;
    expect(attack).toMatchObject({
      kind: 'attack',
      actorId: PARTY_ID,
      targetId: EUNUCH_A,
      targetSlot: 'upperRight',
      redirectedFrom: BOSS_ID,
      redirectedTo: EUNUCH_A,
      skillId: 'player.basic',
    });
    const afterTarget = unitOf(result.state, EUNUCH_A);
    expect(afterTarget.hp).toBeLessThan(beforeEunuch.hp);
    expect(attack.amount).toBe(beforeEunuch.hp - afterTarget.hp);
    expect(attack.targetHp).toBe(afterTarget.hp);
    expect(unitOf(result.state, BOSS_ID).hp).toBe(120);
    expect(unitOf(result.state, BOSS_ID).slot).toBe('right');
    // 伤害按承伤友方（太监 def 3，而非蒋妃 def 4）结算。
    expect(attack.amount).toBe(expectedPlayerDamage(actor, beforeEunuch, attack, 'player.basic'));
    const log = result.state.log.map((entry) => entry.text).join('\n');
    expect(log).toContain('帝心所钟');
    expect(log).toContain('太监·幻影替蒋妃挡下了攻击');
  });

  it('解离突刺 / 破釜突刺 / 攻击道具同样被帝心所钟转移', () => {
    // 解离突刺（默认队伍已有）
    {
      const state = playerAct(setPlayerSlot(fresh(), 'lowerFarRight'));
      const result = applyBattleAction(
        state,
        { kind: 'attack', skillId: 'player.jielitusi', targetId: BOSS_ID },
        setup,
      );
      const attack = attackEvents(result.events)[0]!;
      expect(attack.targetId).toBe(EUNUCH_A);
      expect(attack).toMatchObject({ redirectedFrom: BOSS_ID, redirectedTo: EUNUCH_A });
      expect(unitOf(result.state, BOSS_ID).hp).toBe(120);
      expect(unitOf(result.state, EUNUCH_A).hp).toBeLessThan(38);
    }
    // 破釜突刺（心图解禁技能）
    {
      const pofuSetup = withSkills('player.basic', 'player.jielitusi', 'player.pofu');
      expect(SKILLS['player.pofu']).toBeDefined();
      const state = playerAct(setPlayerSlot(fresh(1, pofuSetup), 'lowerFarRight'));
      const result = applyBattleAction(
        state,
        { kind: 'attack', skillId: 'player.pofu', targetId: BOSS_ID },
        pofuSetup,
      );
      const attack = attackEvents(result.events)[0]!;
      expect(attack.targetId).toBe(EUNUCH_A);
      expect(attack).toMatchObject({ redirectedFrom: BOSS_ID, redirectedTo: EUNUCH_A });
      expect(unitOf(result.state, BOSS_ID).hp).toBe(120);
      expect(unitOf(result.state, EUNUCH_A).hp).toBeLessThan(38);
    }
    // 攻击道具（面粉）
    {
      const itemSetup = withItems({ flour: 2 });
      const state = playerAct(setPlayerSlot(fresh(1, itemSetup), 'lowerFarRight'));
      const beforeEunuch = unitOf(state, EUNUCH_A);
      const result = applyBattleAction(
        state,
        { kind: 'attack-item', itemId: 'flour', targetId: BOSS_ID },
        itemSetup,
      );
      const itemEvent = result.events.find(
        (event): event is Extract<BattleEvent, { kind: 'item-attack' }> => event.kind === 'item-attack',
      )!;
      expect(itemEvent).toMatchObject({
        itemId: 'flour',
        targetId: EUNUCH_A,
        targetSlot: 'upperRight',
        redirectedFrom: BOSS_ID,
        redirectedTo: EUNUCH_A,
      });
      const after = unitOf(result.state, EUNUCH_A);
      expect(after.hp).toBeLessThan(beforeEunuch.hp);
      expect(after.crit).toBe(Math.max(0, beforeEunuch.crit - FLOUR_CRIT_DOWN));
      expect(itemEvent.amount).toBe(beforeEunuch.hp - after.hp);
      expect(unitOf(result.state, BOSS_ID).hp).toBe(120);
      const log = result.state.log.map((entry) => entry.text).join('\n');
      expect(log).toContain('帝心所钟');
      expect(log).toContain('太监·幻影替蒋妃挡下了攻击');
      expect(result.state.items.flour).toBe(1);
      expect(result.state.itemsUsed.flour).toBe(1);
    }
  });

  it('多名相邻友方：按 upperRight → center → lowerRight → upperFarRight 的固定顺序取第一个', () => {
    const state0 = playerAct(setPlayerSlot(fresh(), 'lowerFarRight'));
    const first = applyBattleAction(
      state0,
      { kind: 'attack', skillId: 'player.basic', targetId: BOSS_ID },
      setup,
    );
    expect(attackEvents(first.events)[0]!.targetId).toBe(EUNUCH_A);

    const deadA = patchEnemy(playerAct(setPlayerSlot(fresh(), 'lowerFarRight')), EUNUCH_A, { hp: 0 });
    const second = applyBattleAction(
      deadA,
      { kind: 'attack', skillId: 'player.basic', targetId: BOSS_ID },
      setup,
    );
    expect(attackEvents(second.events)[0]!.targetId).toBe(GUARD_ID);
    expect(attackEvents(second.events)[0]!.targetSlot).toBe('center');

    const deadBoth = patchEnemy(deadA, GUARD_ID, { hp: 0 });
    const third = applyBattleAction(
      deadBoth,
      { kind: 'attack', skillId: 'player.basic', targetId: BOSS_ID },
      setup,
    );
    expect(attackEvents(third.events)[0]!.targetId).toBe(EUNUCH_B);
    expect(attackEvents(third.events)[0]!.targetSlot).toBe('lowerRight');

    // 相邻三只都倒下后，把一只活友方放到 upperFarRight（四角，优先级在中间七点之后）。
    const far = patchEnemy(
      patchEnemy(patchEnemy(deadBoth, EUNUCH_B, { hp: 0 }), GUARD_ID, {
        hp: 48,
        slot: 'upperFarRight',
      }),
      EUNUCH_A,
      { hp: 0 },
    );
    const fourth = applyBattleAction(
      far,
      { kind: 'attack', skillId: 'player.basic', targetId: BOSS_ID },
      setup,
    );
    expect(attackEvents(fourth.events)[0]!.targetId).toBe(GUARD_ID);
    expect(attackEvents(fourth.events)[0]!.targetSlot).toBe('upperFarRight');
  });

  it('相邻友方已死不算；所有相邻点无存活友方时直接打蒋妃本体', () => {
    const allDead = patchEnemy(
      patchEnemy(patchEnemy(fresh(), EUNUCH_A, { hp: 0 }), GUARD_ID, { hp: 0 }),
      EUNUCH_B,
      { hp: 0 },
    );
    const state = playerAct(setPlayerSlot(allDead, 'lowerFarRight'));
    const result = applyBattleAction(
      state,
      { kind: 'attack', skillId: 'player.basic', targetId: BOSS_ID },
      setup,
    );
    const attack = attackEvents(result.events)[0]!;
    expect(attack.targetId).toBe(BOSS_ID);
    expect(attack.targetSlot).toBe('right');
    expect(attack.redirectedFrom).toBeUndefined();
    expect(attack.redirectedTo).toBeUndefined();
    expect(unitOf(result.state, BOSS_ID).hp).toBeLessThan(120);
    expect(result.state.log.map((entry) => entry.text).join('\n')).not.toContain('帝心所钟');

    // 友方都活着但都不在蒋妃相邻点（远位）→ 不转移。
    const farAlive: BattleState = {
      ...playerAct(setPlayerSlot(fresh(), 'upperRight')),
      enemies: fresh().enemies.map((unit) => {
        if (unit.id === EUNUCH_A) return { ...unit, slot: 'upperFarLeft' };
        if (unit.id === GUARD_ID) return { ...unit, slot: 'left' };
        if (unit.id === EUNUCH_B) return { ...unit, slot: 'lowerFarLeft' };
        return unit;
      }),
    };
    const direct = applyBattleAction(
      farAlive,
      { kind: 'attack', skillId: 'player.basic', targetId: BOSS_ID },
      setup,
    );
    const directAttack = attackEvents(direct.events)[0]!;
    expect(directAttack.targetId).toBe(BOSS_ID);
    expect(directAttack.redirectedFrom).toBeUndefined();
    expect(unitOf(direct.state, BOSS_ID).hp).toBeLessThan(120);
    expect(unitOf(direct.state, EUNUCH_A).hp).toBe(38);
  });

  it('全站位 AOE 不转移（hit === all-slots 直接打蒋妃）', () => {
    const aoeSetup = withSkills('miner.quake');
    expect(resolveSkill('miner.quake').hit).toBe('all-slots');
    const state = playerAct(setPlayerSlot(fresh(1, aoeSetup), 'lowerFarRight'));
    const result = applyBattleAction(
      state,
      { kind: 'attack', skillId: 'miner.quake', targetId: BOSS_ID },
      aoeSetup,
    );
    const attack = attackEvents(result.events)[0]!;
    expect(attack.targetId).toBe(BOSS_ID);
    expect(attack.targetSlot).toBe('right');
    expect(attack.redirectedFrom).toBeUndefined();
    expect(unitOf(result.state, BOSS_ID).hp).toBeLessThan(120);
    expect(unitOf(result.state, EUNUCH_A).hp).toBe(38);
  });

  it('转移后按承伤友方位置/朝向重算背袭（蒋妃本体本来是正面）', () => {
    const base = fresh();
    // 玩家站在 upperRight：对蒋妃（right、朝左）是正面（60°）；把唯一相邻友方（金吾卫）
    // 放到 lowerRight 并朝下，玩家在其背后（90° vs 270° → 背袭）。
    const state: BattleState = {
      ...playerAct(setPlayerSlot(base, 'upperRight')),
      enemies: base.enemies.map((unit) => {
        if (unit.id === BOSS_ID) return { ...unit, facing: 'left' as const };
        if (unit.id === GUARD_ID) {
          return { ...unit, slot: 'lowerRight' as const, facing: 'down' as const };
        }
        if (unit.id === EUNUCH_A) return { ...unit, hp: 0, slot: 'upperFarLeft' as const };
        return { ...unit, hp: 0, slot: 'lowerFarLeft' as const };
      }),
    };
    const result = applyBattleAction(
      state,
      { kind: 'attack', skillId: 'player.jielitusi', targetId: BOSS_ID },
      setup,
    );
    const attack = attackEvents(result.events)[0]!;
    expect(attack).toMatchObject({
      targetId: GUARD_ID,
      targetSlot: 'lowerRight',
      zone: 'back',
      backstab: true,
      redirectedFrom: BOSS_ID,
      redirectedTo: GUARD_ID,
    });
    expect(attack.text).toContain('背袭');
    expect(unitOf(result.state, BOSS_ID).hp).toBe(120);
    expect(unitOf(result.state, GUARD_ID).hp).toBeLessThan(48);
    // 与承伤友方（def 4、背袭穿半防、×1.5）的公式一致。
    expect(attack.amount).toBe(
      expectedPlayerDamage(state.party[0]!, unitOf(state, GUARD_ID), attack, 'player.jielitusi'),
    );
    // 预览与实际一致：预览返回实际承伤友方与背袭/伤害（用未暴击的种子对照）。
    for (let seed = 1; seed <= 40; seed += 1) {
      const s = { ...state, seed };
      const preview = previewPlayerAttack(s, setup, 'player.jielitusi', BOSS_ID)!;
      expect(preview).toMatchObject({
        targetId: GUARD_ID,
        targetSlot: 'lowerRight',
        redirectedFrom: BOSS_ID,
        redirectedTo: GUARD_ID,
        backstab: true,
        zone: 'back',
        from: 'upperRight',
      });
      const r = applyBattleAction(
        s,
        { kind: 'attack', skillId: 'player.jielitusi', targetId: BOSS_ID },
        setup,
      );
      const ev = attackEvents(r.events)[0]!;
      if (!ev.crit) {
        expect(preview.amount).toBe(ev.amount);
        expect(preview.backstab).toBe(ev.backstab);
        break;
      }
    }
  });

  it('转移后按承伤友方闪避点结算：高闪避友方闪到相邻空位、蒋妃仍满血；0 闪避则吃伤害', () => {
    let dodged = false;
    for (let seed = 1; seed <= 60 && !dodged; seed += 1) {
      const base = fresh(seed);
      const state: BattleState = {
        ...playerAct(setPlayerSlot(base, 'upperRight')),
        enemies: base.enemies.map((unit) => {
          if (unit.id === BOSS_ID) return { ...unit, facing: 'left' as const };
          if (unit.id === GUARD_ID) {
            return { ...unit, slot: 'lowerRight' as const, facing: 'down' as const, dodge: 1000 };
          }
          if (unit.id === EUNUCH_A) return { ...unit, hp: 0, slot: 'upperFarLeft' as const };
          return { ...unit, hp: 0, slot: 'lowerFarLeft' as const };
        }),
      };
      const result = applyBattleAction(
        state,
        { kind: 'attack', skillId: 'player.jielitusi', targetId: BOSS_ID },
        setup,
      );
      const dodge = result.events.find(
        (event): event is Extract<BattleEvent, { kind: 'dodge' }> => event.kind === 'dodge',
      );
      if (!dodge) continue;
      dodged = true;
      expect(dodge).toMatchObject({ actorId: GUARD_ID, attackerId: PARTY_ID, skillId: 'player.jielitusi' });
      expect(dodge.from).toBe('lowerRight');
      expect(adjacentSlotsOf('lowerRight')).toContain(dodge.to);
      const attack = attackEvents(result.events)[0]!;
      expect(attack).toMatchObject({
        targetId: GUARD_ID,
        dodged: true,
        amount: 0,
        redirectedFrom: BOSS_ID,
        redirectedTo: GUARD_ID,
      });
      expect(unitOf(result.state, BOSS_ID).hp).toBe(120);
      expect(unitOf(result.state, GUARD_ID).hp).toBe(48);
      expect(unitOf(result.state, GUARD_ID).slot).toBe(dodge.to);
      expect(result.state.log.map((entry) => entry.text).join('\n')).toContain('帝心所钟');
    }
    expect(dodged).toBe(true);

    // 对照：同一格局把承伤友方闪避点调回 0 → 不闪避、掉血。
    const base = fresh(1);
    const zeroDodge: BattleState = {
      ...playerAct(setPlayerSlot(base, 'upperRight')),
      seed: 3,
      enemies: base.enemies.map((unit) => {
        if (unit.id === BOSS_ID) return { ...unit, facing: 'left' as const };
        if (unit.id === GUARD_ID) {
          return { ...unit, slot: 'lowerRight' as const, facing: 'down' as const, dodge: 0 };
        }
        if (unit.id === EUNUCH_A) return { ...unit, hp: 0, slot: 'upperFarLeft' as const };
        return { ...unit, hp: 0, slot: 'lowerFarLeft' as const };
      }),
    };
    const result = applyBattleAction(
      zeroDodge,
      { kind: 'attack', skillId: 'player.jielitusi', targetId: BOSS_ID },
      setup,
    );
    expect(result.events.some((event) => event.kind === 'dodge')).toBe(false);
    expect(attackEvents(result.events)[0]!.targetId).toBe(GUARD_ID);
    expect(unitOf(result.state, GUARD_ID).hp).toBeLessThan(48);
    expect(unitOf(result.state, BOSS_ID).hp).toBe(120);
  });

  it('resolveDixinRedirect 对非蒋妃/空血目标不生效', () => {
    const state = fresh();
    const guard = unitOf(state, GUARD_ID);
    const untouched = resolveDixinRedirect(state, setup, guard, false);
    expect(untouched.target.id).toBe(GUARD_ID);
    expect(untouched.redirectedFrom).toBeUndefined();
    const deadBoss = patchEnemy(state, BOSS_ID, { hp: 0 });
    expect(resolveDixinRedirect(deadBoss, setup, unitOf(deadBoss, BOSS_ID), false).target.id).toBe(BOSS_ID);
  });
});

describe('坤宁宫 Boss · 爱妃懿旨（召唤）', () => {
  it('存活 < 3 时施放：优先蒋妃相邻空位、gauge=0、满血、朝左、bossSummons++', () => {
    const state = onlyBossAlive(fresh());
    const bossTurn = forceBossTurn(state);
    const result = applyBattleAction(bossTurn, { kind: 'enemy-act' }, setup);
    const summon = result.events.find(
      (event): event is Extract<BattleEvent, { kind: 'summon' }> => event.kind === 'summon',
    );
    expect(summon).toBeDefined();
    expect(summon).toMatchObject({
      kind: 'summon',
      actorId: BOSS_ID,
      actorName: '蒋妃',
      unitCodexId: 'eunuch-phantom',
      unitName: '太监·幻影',
      unitArt: 'eunuch',
      slot: 'upperRight',
    });
    expect(result.events.some((event) => event.kind === 'reinforce')).toBe(false);
    const unit = unitOf(result.state, summon!.unitId);
    expect(unit).toMatchObject({
      name: '太监·幻影',
      codexId: 'eunuch-phantom',
      art: 'eunuch',
      behavior: 'chaser',
      slot: 'upperRight',
      facing: 'left',
      hp: 38,
      maxHp: 38,
      gauge: 0,
      team: 'enemy',
    });
    expect(unit.cooldowns).toEqual({});
    expect(result.state.bossSummons).toBe(1);
    expect(result.state.reserve).toEqual([]);
    expect(result.state.activeId).toBeNull();
    expect(result.state.enemyActions).toBe(state.enemyActions + 1);
    expect(result.state.log[result.state.log.length - 1]!.text).toContain('爱妃懿旨');
    expect(result.state.log[result.state.log.length - 1]!.text).toContain('太监·幻影');
    expect(unitOf(result.state, BOSS_ID).slot).toBe('right');
  });

  it('相邻点位全占 → 落中间七点顺序第一个空位（upperLeft）', () => {
    const base = onlyBossAlive(fresh());
    // 只留蒋妃 + 金吾卫（存活敌方 2 < 3，且金吾卫挪去 upperFarLeft 不占蒋妃邻位）。
    let state: BattleState = {
      ...base,
      enemies: base.enemies.map((unit) => {
        if (unit.id === BOSS_ID) return unit;
        if (unit.id === GUARD_ID) return { ...unit, hp: 48, slot: 'upperFarLeft' as const };
        return { ...unit, hp: 0 };
      }),
    };
    // 用 5 名我方单位占满蒋妃（right）的 5 个相邻点，其余点位留空（upperLeft 空着）。
    const adjacent = adjacentSlotsOf('right');
    const dummies: BattleUnit[] = adjacent.map((slot, index) => ({
      ...state.party[0]!,
      id: `dummy-${index}`,
      name: `Dummy-${index}`,
      slot,
    }));
    state = {
      ...state,
      party: [{ ...state.party[0]!, slot: 'left' as SlotId }, ...dummies],
    };
    const result = applyBattleAction(forceBossTurn(state), { kind: 'enemy-act' }, setup);
    const summon = result.events.find(
      (event): event is Extract<BattleEvent, { kind: 'summon' }> => event.kind === 'summon',
    );
    expect(summon).toBeDefined();
    expect(summon!.slot).toBe('upperLeft');
    expect(MIDDLE_SEVEN_SLOTS[0]).toBe('upperLeft');
    expect(livingEnemies(result.state)).toHaveLength(3);
    expect(unitOf(result.state, summon!.unitId).slot).toBe('upperLeft');
  });

  it('类型交替：第一次太监、第二次金吾卫、第三次太监', () => {
    let state = fresh();
    // 第 1 次：只留蒋妃（存活 1 < 3）。
    let result = bossAct(onlyBossAlive(state));
    let summon = result.events.find(
      (event): event is Extract<BattleEvent, { kind: 'summon' }> => event.kind === 'summon',
    )!;
    expect(summon.unitCodexId).toBe('eunuch-phantom');
    expect(summon.unitName).toBe('太监·幻影');
    expect(result.state.bossSummons).toBe(1);
    state = result.state;

    // 第 2 次（间隔 2 次自身行动后冷却好）：先等两次自身行动，第 3 次自身行动只留蒋妃 → 金吾卫。
    state = onlyBossAlive(state);
    result = bossAct(state);
    expect(result.events.some((event) => event.kind === 'summon')).toBe(false);
    state = onlyBossAlive(result.state);
    result = bossAct(state);
    expect(result.events.some((event) => event.kind === 'summon')).toBe(false);
    state = onlyBossAlive(result.state);
    result = bossAct(state);
    summon = result.events.find(
      (event): event is Extract<BattleEvent, { kind: 'summon' }> => event.kind === 'summon',
    )!;
    expect(summon.unitCodexId).toBe('guard-cining');
    expect(summon.unitName).toBe('金吾卫');
    expect(summon.unitArt).toBe('guard');
    expect(unitOf(result.state, summon.unitId)).toMatchObject({
      hp: 48,
      maxHp: 48,
      gauge: 0,
      facing: 'left',
      art: 'guard',
      codexId: 'guard-cining',
    });
    expect(result.state.bossSummons).toBe(2);
    state = result.state;

    // 第 3 次：同样间隔 2 次自身行动 → 太监。
    state = onlyBossAlive(state);
    result = bossAct(state);
    expect(result.events.some((event) => event.kind === 'summon')).toBe(false);
    result = bossAct(onlyBossAlive(result.state));
    expect(result.events.some((event) => event.kind === 'summon')).toBe(false);
    result = bossAct(onlyBossAlive(result.state));
    summon = result.events.find(
      (event): event is Extract<BattleEvent, { kind: 'summon' }> => event.kind === 'summon',
    )!;
    expect(summon.unitCodexId).toBe('eunuch-phantom');
    expect(result.state.bossSummons).toBe(3);
  });

  it('冷却 2（间隔 2 次自身行动）：施放后第 1、2 次自身行动不可召唤，第 3 次自身行动恢复可用', () => {
    let state = onlyBossAlive(fresh());
    const first = bossAct(state);
    expect(first.events.some((event) => event.kind === 'summon')).toBe(true);
    expect(first.state.bossSummons).toBe(1);
    // 施放时写入「冷却 + 1 = 3」：下回合 beginTurn 3→2、再下回合 2→1（仍不可用）、第三次 1→0（可用）。
    expect(unitOf(first.state, BOSS_ID).cooldowns['jiangfei.yizhi']).toBe(3);

    // 第 1 次后续自身行动（只留蒋妃，人数仍 < 3，玩家 left 不相邻）：冷却未好 → 等待，不召唤。
    state = onlyBossAlive(first.state);
    const secondTurn = forceBossTurn(state);
    expect(unitOf(secondTurn, BOSS_ID).cooldowns['jiangfei.yizhi']).toBe(2);
    const second = applyBattleAction(secondTurn, { kind: 'enemy-act' }, setup);
    expect(second.events.some((event) => event.kind === 'summon')).toBe(false);
    expect(second.state.bossSummons).toBe(1);
    expect(livingEnemies(second.state)).toHaveLength(1);
    expect(second.state.log[second.state.log.length - 1]!.text).toContain('端坐不动');

    // 第 2 次后续自身行动：冷却 2→1，仍不可召唤。
    const thirdTurn = forceBossTurn(onlyBossAlive(second.state));
    expect(unitOf(thirdTurn, BOSS_ID).cooldowns['jiangfei.yizhi']).toBe(1);
    const third = applyBattleAction(thirdTurn, { kind: 'enemy-act' }, setup);
    expect(third.events.some((event) => event.kind === 'summon')).toBe(false);
    expect(third.state.bossSummons).toBe(1);

    // 第 3 次后续自身行动：冷却 1→0，可再次召唤。
    const fourthTurn = forceBossTurn(onlyBossAlive(third.state));
    expect(unitOf(fourthTurn, BOSS_ID).cooldowns['jiangfei.yizhi']).toBe(0);
    const fourth = applyBattleAction(fourthTurn, { kind: 'enemy-act' }, setup);
    expect(fourth.events.some((event) => event.kind === 'summon')).toBe(true);
    expect(fourth.state.bossSummons).toBe(2);
  });

  it('存活 ≥ 3 且玩家不相邻时不召唤不出手；满场无空位时不召唤不移动（玩家相邻则凤袖自卫）', () => {
    // ≥ 3：开局 4 敌存活，玩家在 left 不相邻 → 端坐等待，不召唤、不移动。
    const fourAlive = fresh();
    const waitTurn = forceBossTurn(patchEnemy(fourAlive, BOSS_ID, { turnsSinceAttack: 3 }));
    expect(planEnemyIntent(waitTurn, setup, BOSS_ID)).toBeNull();
    const waited = applyBattleAction(waitTurn, { kind: 'enemy-act' }, setup);
    expect(waited.events.some((event) => event.kind === 'summon')).toBe(false);
    expect(waited.events.some((event) => event.kind === 'enemy-skill')).toBe(false);
    expect(waited.events.some((event) => event.kind === 'enemy-move')).toBe(false);
    expect(unitOf(waited.state, BOSS_ID).slot).toBe('right');
    expect(waited.state.activeId).toBeNull();
    expect(waited.state.bossSummons).toBe(0);

    // 满场：11 个点位全被占（我方 9 人 + 蒋妃 + 金吾卫），存活敌方 2 < 3 但没有空位 → 等待。
    const base = onlyBossAlive(fresh());
    const twoAlive: BattleState = {
      ...base,
      enemies: base.enemies.map((unit) =>
        unit.id === GUARD_ID ? { ...unit, hp: 48, slot: 'upperFarLeft' as const } : unit,
      ),
    };
    const occupiedByEnemies = new Set<SlotId>(['right', 'upperFarLeft']);
    const freeSlots = (['upperFarLeft', 'upperLeft', 'upperRight', 'upperFarRight', 'left', 'center', 'right', 'lowerFarLeft', 'lowerLeft', 'lowerRight', 'lowerFarRight'] as SlotId[])
      .filter((slot) => !occupiedByEnemies.has(slot));
    const dummies: BattleUnit[] = freeSlots.map((slot, index) => ({
      ...twoAlive.party[0]!,
      id: `full-${index}`,
      slot,
    }));
    const full: BattleState = { ...twoAlive, party: dummies };
    const bossTurn = forceBossTurn(full);
    expect(planEnemyIntent(bossTurn, setup, BOSS_ID)).toMatchObject({
      kind: 'skill',
      skillId: 'jiangfei.fengxiu',
    });
    const result = applyBattleAction(bossTurn, { kind: 'enemy-act' }, setup);
    expect(result.events.some((event) => event.kind === 'summon')).toBe(false);
    expect(result.events.some((event) => event.kind === 'enemy-move')).toBe(false);
    expect(result.state.bossSummons).toBe(0);
    expect(unitOf(result.state, BOSS_ID).slot).toBe('right');
  });

  it('AI 计划：<3 且有空位给出 summon 意图，formatIntent 可读', () => {
    const state = onlyBossAlive(fresh());
    const intent = planEnemyIntent(state, setup, BOSS_ID);
    expect(intent).toMatchObject({ kind: 'summon', skillId: 'jiangfei.yizhi', skillName: '爱妃懿旨' });
    expect(formatIntent(intent)).toContain('爱妃懿旨');
    expect(formatIntent(intent)).toContain('召唤');
  });
});

describe('坤宁宫 Boss · 凤袖斥退', () => {
  it('玩家相邻且本动未召唤 → 使用 0.65 倍凤袖斥退自卫（含人数 < 3 召唤冷却期）；不相邻则等待', () => {
    const base = fresh();
    // 把金吾卫挪到远位，腾出 center 给玩家（与蒋妃相邻），4 敌存活 ≥ 3。
    const adjacentState: BattleState = {
      ...playerAct(setPlayerSlot(base, 'center')),
      enemies: base.enemies.map((unit) =>
        unit.id === GUARD_ID ? { ...unit, slot: 'upperFarLeft' as const } : unit,
      ),
    };
    const bossTurn = forceBossTurn(adjacentState);
    const playerBefore = bossTurn.party[0]!;
    const result = applyBattleAction(bossTurn, { kind: 'enemy-act' }, setup);
    const skillEvent = result.events.find(
      (event): event is Extract<BattleEvent, { kind: 'enemy-skill' }> => event.kind === 'enemy-skill',
    )!;
    expect(skillEvent).toMatchObject({
      skillId: 'jiangfei.fengxiu',
      skillName: '凤袖斥退',
      actorId: BOSS_ID,
      targetId: PARTY_ID,
      targetSlot: 'center',
      from: 'right',
      aim: 'center',
      hit: true,
    });
    const expected = computeDamage({
      atk: 10,
      power: 0.65,
      backstab: false,
      defense: playerBefore.defense,
      backstabDefensePierce: 0,
      guarding: false,
      ...(skillEvent.crit ? { critMultiplier: skillEvent.critMultiplier } : {}),
    });
    expect(skillEvent.amount).toBe(expected);
    expect(skillEvent.amount).toBeGreaterThan(0);
    expect(unitOf(result.state, BOSS_ID).slot).toBe('right');
    expect(result.state.party[0]!.hp).toBe(playerBefore.hp - skillEvent.amount);
    expect(result.events.some((event) => event.kind === 'enemy-move')).toBe(false);

    // 不相邻（玩家初始 left）→ 等待，不出手、不移动。
    const far = bossAct(patchEnemy(fresh(), BOSS_ID, { turnsSinceAttack: 4 }));
    expect(far.events.some((event) => event.kind === 'enemy-skill')).toBe(false);
    expect(far.events.some((event) => event.kind === 'enemy-move')).toBe(false);
    expect(unitOf(far.state, BOSS_ID).slot).toBe('right');
    expect(far.state.log[far.state.log.length - 1]!.text).toContain('端坐不动');

    // 人数 < 3（只留蒋妃 + 金吾卫）且玩家相邻、爱妃懿旨冷却未好 → 凤袖自卫出手，不空转、不放召唤。
    let lowCount: BattleState = {
      ...adjacentState,
      enemies: adjacentState.enemies.map((unit) => {
        if (unit.id === BOSS_ID) return unit;
        if (unit.id === GUARD_ID) return { ...unit, hp: 48, slot: 'lowerFarRight' as const };
        return { ...unit, hp: 0 };
      }),
    };
    lowCount = patchEnemy(lowCount, BOSS_ID, { cooldowns: { 'jiangfei.yizhi': 2 } });
    const lowTurn = forceBossTurn(lowCount);
    expect(unitOf(lowTurn, BOSS_ID).cooldowns['jiangfei.yizhi']).toBe(1);
    expect(planEnemyIntent(lowTurn, setup, BOSS_ID)).toMatchObject({
      kind: 'skill',
      skillId: 'jiangfei.fengxiu',
    });
    const lowResult = applyBattleAction(lowTurn, { kind: 'enemy-act' }, setup);
    expect(lowResult.events.some((event) => event.kind === 'enemy-skill')).toBe(true);
    expect(lowResult.events.some((event) => event.kind === 'summon')).toBe(false);
    expect(lowResult.events.some((event) => event.kind === 'enemy-move')).toBe(false);
    expect(lowResult.state.party[0]!.hp).toBeLessThan(playerBefore.hp);
    expect(unitOf(lowResult.state, BOSS_ID).slot).toBe('right');
  });

  it('蒋妃永不移动：远距 + 多回合未出手 + 无可用招式时依然原地等待', () => {
    const base = patchEnemy(
      patchEnemy(fresh(), BOSS_ID, { turnsSinceAttack: 9, cooldowns: { 'jiangfei.yizhi': 2 } }),
      GUARD_ID,
      { slot: 'upperFarLeft' },
    );
    const state: BattleState = {
      ...base,
      enemies: base.enemies.map((unit) =>
        unit.codexId === 'eunuch-phantom' ? { ...unit, hp: 0 } : unit,
      ),
    };
    // 存活 2 < 3，但冷却未好 → 等待，不移动。
    const bossTurn = forceBossTurn(state);
    expect(planEnemyIntent(bossTurn, setup, BOSS_ID)).toBeNull();
    const result = applyBattleAction(bossTurn, { kind: 'enemy-act' }, setup);
    expect(result.events.some((event) => event.kind === 'enemy-move')).toBe(false);
    expect(result.state.pendingMove).toBeNull();
    expect(unitOf(result.state, BOSS_ID).slot).toBe('right');
    expect(result.state.activeId).toBeNull();
    expect(result.state.enemyActions).toBe(state.enemyActions + 1);
  });
});

describe('坤宁宫 Boss · 胜负与规则', () => {
  it('蒋妃 HP 归零立即 phase=victory（即使随从仍存活），之后不再接受行动', () => {
    const base = fresh();
    const state: BattleState = {
      ...playerAct(setPlayerSlot(base, 'upperRight')),
      enemies: base.enemies.map((unit) => {
        if (unit.id === BOSS_ID) return { ...unit, hp: 5 };
        // 随从全部活着但不与蒋妃相邻（不触发帝心所钟）。
        if (unit.id === GUARD_ID) return { ...unit, slot: 'left' as const };
        if (unit.id === EUNUCH_A) return { ...unit, slot: 'upperFarLeft' as const };
        return { ...unit, slot: 'lowerFarLeft' as const };
      }),
    };
    const result = applyBattleAction(
      state,
      { kind: 'attack', skillId: 'player.basic', targetId: BOSS_ID },
      setup,
    );
    const attack = attackEvents(result.events)[0]!;
    expect(attack.targetId).toBe(BOSS_ID);
    expect(attack.targetHp).toBe(0);
    expect(result.state.phase).toBe('victory');
    expect(unitOf(result.state, BOSS_ID).hp).toBe(0);
    expect(livingEnemies(result.state)).toHaveLength(3);
    const victoryEvent = result.events.find(
      (event): event is Extract<BattleEvent, { kind: 'victory' }> => event.kind === 'victory',
    );
    expect(victoryEvent?.text).toBe('心防散尽。');
    const log = result.state.log.map((entry) => entry.text).join('\n');
    expect(log).toContain('心防散尽。');
    expect(log).toContain('残余的幻影随之崩解');
    expect(result.state.activeId).toBeNull();
    expect(result.state.pendingMove).toBeNull();

    // 胜利之后核心不再行动/推进。
    const after = applyBattleAction(
      result.state,
      { kind: 'attack', skillId: 'player.basic', targetId: EUNUCH_A },
      setup,
    );
    expect(after.state).toBe(result.state);
    expect(after.events).toEqual([]);
    const next = startNextTurn(result.state, setup);
    expect(next.state).toBe(result.state);
    expect(next.events).toEqual([]);
  });

  it('攻击道具令蒋妃 HP 归零同样立即胜利（随从存活）', () => {
    const itemSetup = withItems({ flour: 1 });
    const base = fresh(1, itemSetup);
    const state: BattleState = {
      ...playerAct(setPlayerSlot(base, 'upperRight')),
      enemies: base.enemies.map((unit) => {
        if (unit.id === BOSS_ID) return { ...unit, hp: 1 };
        if (unit.id === GUARD_ID) return { ...unit, slot: 'left' as const };
        if (unit.id === EUNUCH_A) return { ...unit, slot: 'upperFarLeft' as const };
        return { ...unit, slot: 'lowerFarLeft' as const };
      }),
    };
    const result = applyBattleAction(
      state,
      { kind: 'attack-item', itemId: 'flour', targetId: BOSS_ID },
      itemSetup,
    );
    expect(result.state.phase).toBe('victory');
    expect(unitOf(result.state, BOSS_ID).hp).toBe(0);
    expect(livingEnemies(result.state)).toHaveLength(3);
    expect(result.events.some((event) => event.kind === 'victory')).toBe(true);
  });

  it('战败沿用 setup.defeat 文案（玩家 HP 归零）', () => {
    const base = fresh();
    const state: BattleState = {
      ...base,
      phase: 'enemy',
      activeId: GUARD_ID,
      party: base.party.map((unit) => ({ ...unit, hp: 0 })),
      pendingMove: null,
    };
    const result = applyBattleAction(
      { ...state, activeId: GUARD_ID },
      { kind: 'enemy-act' },
      setup,
    );
    expect(result.state.phase).toBe('defeat');
    const defeat = result.events.find(
      (event): event is Extract<BattleEvent, { kind: 'defeat' }> => event.kind === 'defeat',
    );
    expect(defeat?.text).toBe('被凤袖扫落在地。');
  });

  it('不触发矿工蚀变（noInfiltration，即使 rate=1 也原样返回）', () => {
    const boss = applyMinerInfiltration(CH01_KUNNING_BOSS_BATTLE, 7, { rate: 1 });
    expect(boss).toBe(CH01_KUNNING_BOSS_BATTLE);
    expect(boss.infiltrations).toBeUndefined();
    expect(boss.enemies.every((enemy) => !enemy.codexId?.startsWith('miner.'))).toBe(true);
    // 突围战同样禁蚀变。
    const gate = applyMinerInfiltration(CH01_KUNNING_GATE_BATTLE, 7, { rate: 1 });
    expect(gate).toBe(CH01_KUNNING_GATE_BATTLE);
    expect(gate.noInfiltration).toBe(true);
  });

  it('玩家成功行动次数：攻击带落点选择只计 1 次（post-move 不重复计）', () => {
    const state = playerAct(fresh());
    const first = applyBattleAction(
      state,
      { kind: 'attack', skillId: 'player.jielitusi', targetId: GUARD_ID },
      setup,
    );
    expect(first.state.playerActions).toBe(1);
    if (first.state.pendingMove) {
      const post = applyBattleAction(
        first.state,
        { kind: 'post-move', slot: first.state.pendingMove.slots[0]! },
        setup,
      );
      expect(post.state.playerActions).toBe(1);
    }
  });

  it('victory 舞台预览用 Lv.10 演示队伍真实打穿 Boss（仍走 reducer，不改敌人 HP）', () => {
    expect(KUNNING_BOSS_VICTORY_PREVIEW_LEVEL).toBe(10);
    const run = kunningBossVictoryPreviewRun();
    const party = buildPartyFromRun(run, { slot: 'left' });
    const previewSetup = buildKunningBossBattle(party);
    // 敌人模板仍是 120 HP（不伪造血量），玩家按演示周目 Lv.10 真正打到 victory。
    expect(previewSetup.enemies.find((enemy) => enemy.id === BOSS_ID)!.hp).toBe(120);
    const previewState = buildPreviewState(previewSetup, 'victory', 1);
    expect(previewState.phase).toBe('victory');
    expect(unitOf(previewState, BOSS_ID).hp).toBe(0);
  });
});

describe('坤宁宫 Boss · 掉落 / 技能表 / 图鉴', () => {
  it('技能表：帝心所钟承伤方向正确（友方替蒋妃）、爱妃懿旨冷却 2、凤袖斥退 0.65', () => {
    const dixin = SKILLS['jiangfei.dixin']!;
    expect(dixin).toMatchObject({
      id: 'jiangfei.dixin',
      name: '帝心所钟',
      power: 0,
      kind: 'passive',
    });
    expect(dixin.desc).toContain('代替蒋妃承受');
    expect(dixin.desc).not.toContain('代替友方承受');
    expect(dixin.desc).toContain('全站位');
    expect(dixin.desc).toContain('攻击道具');
    expect(dixin.desc).toContain('代承者计算');

    const yizhi = SKILLS['jiangfei.yizhi']!;
    expect(yizhi).toMatchObject({
      id: 'jiangfei.yizhi',
      name: '爱妃懿旨',
      power: 0,
      kind: 'summon',
      target: 'self',
      cooldown: 2,
    });
    expect(yizhi.desc).toContain('少于 3 人');
    expect(yizhi.desc).toContain('交替');
    expect(yizhi.desc).toContain('太监·幻影');
    expect(yizhi.desc).toContain('金吾卫');
    expect(yizhi.desc).toContain('间隔 2 次自身行动');

    const fengxiu = SKILLS['jiangfei.fengxiu']!;
    expect(fengxiu).toMatchObject({
      id: 'jiangfei.fengxiu',
      name: '凤袖斥退',
      power: 0.65,
      positional: false,
      hit: 'single-front',
    });
    expect(fengxiu.desc).toContain('低伤害自卫');
    expect(fengxiu.desc).toContain('不击退');
    expect([...JIANGFEI_SKILLS]).toEqual([
      'jiangfei.dixin',
      'jiangfei.yizhi',
      'jiangfei.fengxiu',
    ]);
  });

  it('dropsForEnemy(\'jiangfei\') = 幸福的凝珠 ×1 + 识能碎屑 ×3；Boss 战不累计随从掉落', () => {
    const bossDrops = dropsForEnemy('jiangfei');
    expect(bossDrops).toEqual({
      fragments: { 'emo.happy.bead': 1 },
      items: { chip: 3 },
    });
    expect(dropSummaryText(bossDrops)).toContain('幸福的凝珠 ×1');
    expect(dropSummaryText(bossDrops)).toContain('识能碎屑 ×3');

    const state = fresh();
    // 无论是否传 setup，Boss 战只给固定掉落（残余随从不另计）。
    expect(dropsForEncounter(state.enemies)).toEqual(bossDrops);
    expect(dropsForEncounter(state.enemies, CH01_KUNNING_BOSS_BATTLE)).toEqual(bossDrops);
    expect(dropsForSetup(CH01_KUNNING_BOSS_BATTLE)).toEqual(bossDrops);
    // 突围战空掉落。
    expect(isEmptyDrops(dropsForSetup(CH01_KUNNING_GATE_BATTLE))).toBe(true);
    expect(dropsForEncounter([])).toEqual({ fragments: {}, items: {} });
  });

  it('蒋妃图鉴条目：数值来自模板、技能描述来自 SKILLS、未知隐私规则照旧', () => {
    const state = fresh();
    const knownEntries = buildBattleCodexEntries(
      CH01_KUNNING_BOSS_BATTLE,
      state,
      new Set(['jiangfei', 'guard-cining', 'eunuch-phantom']),
    );
    const entry = knownEntries.find((item) => item.id === 'jiangfei')!;
    expect(entry).toMatchObject({
      side: 'enemy',
      known: true,
      name: '蒋妃',
      level: 6,
      hp: 120,
      maxHp: 120,
      atk: 10,
      defense: 4,
      spd: 7,
      dodge: 0,
      crit: 5,
    });
    expect(entry.headKey).toBe(BATTLE_HEAD_FOR_ART.jiangfei);
    const skills = codexVisibleSkills(entry);
    expect(skills.map((skill) => skill.id)).toEqual([
      'jiangfei.dixin',
      'jiangfei.yizhi',
      'jiangfei.fengxiu',
    ]);
    expect(skills[0]).toMatchObject({
      name: '帝心所钟',
      kind: 'passive',
      desc: SKILLS['jiangfei.dixin']!.desc,
    });
    expect(skills[0]!.desc).toContain('代替蒋妃承受');
    expect(skills[1]).toMatchObject({ name: '爱妃懿旨', kind: 'summon' });
    expect(skills[2]).toMatchObject({ name: '凤袖斥退', kind: 'attack' });
    const attributes = codexAttributes(entry);
    expect(attributes.map((item) => `${item.label}:${item.value}`)).toEqual([
      '等级:Lv.6',
      '生命:120/120',
      '攻击:10',
      '防御:4',
      '速度:7',
      '闪避:0',
      '暴击:5',
    ]);

    // 未知隐私：属性全问号、技能不下发。
    const unknown = buildBattleCodexEntries(CH01_KUNNING_BOSS_BATTLE, state, new Set())!
      .find((item) => item.id === 'jiangfei')!;
    expect(unknown.known).toBe(false);
    expect(codexVisibleSkills(unknown)).toEqual([]);
    expect(codexAttributes(unknown).every((item) => item.value === CODEX_UNKNOWN_VALUE)).toBe(true);
  });
});

describe('坤宁宫 · 蒋妃战斗立绘口径（2026-12-30 二次真机反馈：保持原 Q 版）', () => {
  it('沿用原 Q 版素材与主角同档 0.458，原技能帧条 originX 0.71/0.5', () => {
    // 用户反馈：写实 5 头身与 Q 版旁怪违和；不得改成 0.549 或新写实美术口径。
    expect(BATTLE_JIANGFEI_ART.displayScale).toBe(0.458);
    expect(BATTLE_JIANGFEI_ART.figureHeight).toBe(371);
    expect(BATTLE_JIANGFEI_ATTACKS['jiangfei.fengxiu']!.originX).toBe(0.71);
    expect(BATTLE_JIANGFEI_ATTACKS['jiangfei.yizhi']!.originX).toBe(0.5);
    expect(BATTLE_JIANGFEI_ATTACKS['jiangfei.fengxiu']!.hitFrame).toBe(3);
    expect(BATTLE_JIANGFEI_ATTACKS['jiangfei.yizhi']!.hitFrame).toBe(4);
  });
});
