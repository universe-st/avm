import { describe, expect, it } from 'vitest';
import type { BattlePartySetup } from '../src/battle/types';
import {
  buildKunningEncounter,
  CH01_KUNNING_BATTLE,
  CH01_KUNNING_BATTLE_ID as ENCOUNTER_BATTLE_ID,
  kunningEngagedIds,
  kunningReturnPayload,
  readKunningCarryRun,
  type KunningEncounterInput,
} from '../src/battle/data/kunning-encounter';
import {
  CH01_KUNNING_BATTLE_ID,
  CH01_KUNNING_BOSS_BATTLE_ID,
  CH01_KUNNING_GATE_BATTLE_ID,
  KUNNING_ENEMY_TEMPLATES,
} from '../src/battle/data/kunning-battle';
import { CH01_KUNNING_GATE_BATTLE } from '../src/battle/data/kunning-gate-battle';
import {
  CH01_KUNNING_BOSS_BATTLE,
  buildKunningBossBattle,
} from '../src/battle/data/kunning-boss-battle';
import { resolveBattleSetup } from '../src/battle/data/ch01-kitchen';
import { CH01_KITCHEN_BATTLE_ID } from '../src/battle/data/kitchen-battle';
import { CH01_CINING_BATTLE_ID } from '../src/battle/data/cining-battle';
import { CH01_FIRST_BATTLE_ID } from '../src/battle/data/ch01-first';
import { createBattle } from '../src/battle/core/battle';
import { MIDDLE_SEVEN_SLOTS } from '../src/battle/core/slots';
import {
  applyMinerInfiltration,
  KUNNING_INFILTRATION_RATE,
} from '../src/battle/data/miner-infiltration';
import { battleEntryBgmId } from '../src/battle/bgm';
import { defaultParty } from '../src/battle/data/party';
import { previewRun } from '../src/rpg/run-state';

/**
 * 坤宁宫普通遭遇战（2026-12-29）：动态编制 / 先手 / reserve / 上限 4 / 种类限制 /
 * 三个静态 setup 的 resolveBattleSetup 注册 / 入口 BGM / 往返 helper。
 */

const ALLOWED_CODEX = new Set<string>(['eunuch-phantom', 'guard-cining']);

describe('坤宁宫普通遭遇 · 动态编制', () => {
  it('1 只追击 = 场上 2 只；省略 kinds 默认太监·幻影', () => {
    const setup = buildKunningEncounter({ chasers: 1 });
    expect(setup.enemies).toHaveLength(2);
    expect(setup.reserve ?? []).toHaveLength(0);
    expect(setup.enemies.map((enemy) => enemy.codexId)).toEqual([
      'eunuch-phantom',
      'eunuch-phantom',
    ]);
    expect(setup.enemies.map((enemy) => enemy.name)).toEqual(['太监·幻影', '太监·幻影']);
    expect(setup.enemies.map((enemy) => enemy.id)).toEqual([
      'eunuch-phantom#1',
      'eunuch-phantom#2',
    ]);
    expect(setup.enemies.map((enemy) => enemy.art)).toEqual(['eunuch', 'eunuch']);
  });

  it('1 只金吾卫追上来 = 打 2 只金吾卫（guard-cining，数值/八向沿用模板）', () => {
    const setup = buildKunningEncounter({ chasers: 1, kinds: ['guard'] });
    expect(setup.enemies.map((enemy) => enemy.codexId)).toEqual(['guard-cining', 'guard-cining']);
    expect(setup.enemies.map((enemy) => enemy.name)).toEqual(['金吾卫', '金吾卫']);
    expect(setup.enemies.map((enemy) => enemy.art)).toEqual(['guard', 'guard']);
    for (const enemy of setup.enemies) {
      expect(enemy).toMatchObject({
        hp: 48,
        level: 4,
        atk: 12,
        spd: 13,
        defense: 4,
        dodge: 1,
        crit: 8,
        behavior: 'chaser',
      });
      expect(enemy.skills).toEqual(['guard.sweep', 'guard.oil']);
    }
  });

  it('混合来源：每个追击者两只同种，顺序=谁先贴上来', () => {
    const setup = buildKunningEncounter({ chasers: 2, kinds: ['eunuch', 'guard'] });
    expect(setup.enemies).toHaveLength(4);
    expect(setup.reserve ?? []).toHaveLength(0);
    expect(setup.enemies.map((enemy) => enemy.codexId)).toEqual([
      'eunuch-phantom',
      'eunuch-phantom',
      'guard-cining',
      'guard-cining',
    ]);
    expect(setup.enemies.map((enemy) => enemy.id)).toEqual([
      'eunuch-phantom#1',
      'eunuch-phantom#2',
      'guard-cining#1',
      'guard-cining#2',
    ]);
  });

  it('3 只追击 = 6 只：场上 4 + 援军 2；4 只及以上按 4 只计（4 + 4）', () => {
    const three = buildKunningEncounter({ chasers: 3, kinds: ['eunuch', 'guard', 'eunuch'] });
    expect(three.enemies).toHaveLength(4);
    expect(three.reserve).toHaveLength(2);
    expect([...three.enemies, ...(three.reserve ?? [])].map((enemy) => enemy.codexId)).toEqual([
      'eunuch-phantom',
      'eunuch-phantom',
      'guard-cining',
      'guard-cining',
      'eunuch-phantom',
      'eunuch-phantom',
    ]);
    const ids = [...three.enemies, ...(three.reserve ?? [])].map((enemy) => enemy.id);
    expect(new Set(ids).size).toBe(6);
    expect(ids).toEqual([
      'eunuch-phantom#1',
      'eunuch-phantom#2',
      'guard-cining#1',
      'guard-cining#2',
      'eunuch-phantom#3',
      'eunuch-phantom#4',
    ]);

    for (const chasers of [4, 9]) {
      const setup = buildKunningEncounter({ chasers });
      expect(setup.enemies).toHaveLength(4);
      expect(setup.reserve).toHaveLength(4);
      expect(setup.enemies.length + (setup.reserve?.length ?? 0)).toBe(8);
    }
  });

  it('fieldCap 可覆盖场上上限；同输入同输出（纯函数）', () => {
    const small = buildKunningEncounter({ chasers: 2, kinds: ['guard'], fieldCap: 2 });
    expect(small.enemies).toHaveLength(2);
    expect(small.reserve).toHaveLength(2);
    const once = buildKunningEncounter({ chasers: 2, kinds: ['guard', 'eunuch'] });
    const twice = buildKunningEncounter({ chasers: 2, kinds: ['guard', 'eunuch'] });
    expect(twice.enemies.map((enemy) => enemy.id)).toEqual(once.enemies.map((enemy) => enemy.id));
  });
});

describe('坤宁宫普通遭遇 · 只出两类敌人 / Arena / 文案', () => {
  it('任何追击数/来源组合都不会带出厨子、帮厨、残影、禁军', () => {
    const combos: readonly (readonly ('eunuch' | 'guard')[])[] = [
      ['eunuch'],
      ['guard'],
      ['eunuch', 'guard'],
      ['guard', 'eunuch', 'guard', 'eunuch'],
    ];
    for (const kinds of combos) {
      for (const chasers of [1, 2, 3, 4, 8]) {
        const setup = buildKunningEncounter({ chasers, kinds });
        const all = [...setup.enemies, ...(setup.reserve ?? [])];
        for (const enemy of all) {
          expect(ALLOWED_CODEX.has(enemy.codexId ?? '')).toBe(true);
          expect(['eunuch', 'guard']).toContain(enemy.art);
        }
        for (const banned of ['cook-phantom', 'helper-phantom', 'shade-phantom', 'guard-phantom']) {
          expect(all.map((enemy) => enemy.codexId)).not.toContain(banned);
        }
      }
    }
  });

  it('arena=kunning、中七点随机池、开场卡只留目标且同名去重', () => {
    const setup = buildKunningEncounter({ chasers: 2, kinds: ['eunuch', 'guard'] });
    expect(setup.id).toBe('battle.ch01.kunning');
    expect(setup.id).toBe(CH01_KUNNING_BATTLE_ID);
    expect(setup.id).toBe(ENCOUNTER_BATTLE_ID);
    expect(setup.title).toBe('坤宁宫 · 惊动');
    expect(setup.arena).toBe('kunning');
    expect(setup.enemySpawn).toBe('middle-seven');
    expect(setup.intro).toMatchObject({
      badge: 'ENCOUNTER / DREAM',
      title: '坤宁宫 · 惊动',
      target: '太监·幻影 / 金吾卫',
      lines: [],
      ruleText: '',
    });
    // 普通遭遇不设 noInfiltration（沿用 10% 蚀变）；也不带 Boss/gate 规则。
    expect(setup.noInfiltration).toBeUndefined();
    expect(setup.bossRules).toBeUndefined();
    expect(setup.guardReinforce).toBeUndefined();
    expect(setup.fixedDrops).toBeUndefined();
    // 未写 point 的敌人由 createBattle 按 seed 放进中七点，互不重叠。
    for (const seed of [1, 2, 3, 4]) {
      const state = createBattle(setup, seed);
      const slots = state.enemies.map((enemy) => enemy.slot);
      expect(new Set(slots).size).toBe(slots.length);
      for (const slot of slots) expect(MIDDLE_SEVEN_SLOTS).toContain(slot);
    }
  });

  it('先手 / 追击 / 队伍 / 道具透传', () => {
    const party: BattlePartySetup[] = [{ ...defaultParty('left')[0]!, hp: 13, maxHp: 39 }];
    const setup = buildKunningEncounter({
      chasers: 1,
      kinds: ['eunuch'],
      initiative: 'party',
      chase: true,
      party,
      items: { flour: 2 },
    });
    expect(setup.initiative).toBe('party');
    expect(setup.chase).toBe(true);
    expect(setup.party[0]).toMatchObject({ hp: 13, maxHp: 39 });
    expect(setup.items).toEqual({ flour: 2 });

    const enemyFirst = buildKunningEncounter({ chasers: 1, initiative: 'enemy' });
    expect(enemyFirst.initiative).toBe('enemy');
    expect(enemyFirst.chase).toBeUndefined();
    const neutral = buildKunningEncounter({ chasers: 1, initiative: null });
    expect(neutral.initiative).toBeUndefined();
  });

  it('静态预览 setup：太监·幻影 + 金吾卫各 1，中七点，arena kunning', () => {
    expect(CH01_KUNNING_BATTLE.id).toBe(CH01_KUNNING_BATTLE_ID);
    expect(CH01_KUNNING_BATTLE.arena).toBe('kunning');
    expect(CH01_KUNNING_BATTLE.enemySpawn).toBe('middle-seven');
    expect(CH01_KUNNING_BATTLE.enemies).toHaveLength(2);
    expect(CH01_KUNNING_BATTLE.enemies.map((enemy) => enemy.codexId)).toEqual([
      'eunuch-phantom',
      'guard-cining',
    ]);
    expect(CH01_KUNNING_BATTLE.enemies.map((enemy) => enemy.slot)).toEqual([undefined, undefined]);
    expect(CH01_KUNNING_BATTLE.party[0]!.slot).toBe('left');
    expect(CH01_KUNNING_BATTLE.intro.target).toBe('太监·幻影 / 金吾卫');
    expect(CH01_KUNNING_BATTLE.intro.lines).toEqual([]);
    expect(CH01_KUNNING_BATTLE.intro.ruleText).toBe('');
    const state = createBattle(CH01_KUNNING_BATTLE, 1);
    const slots = state.enemies.map((enemy) => enemy.slot);
    expect(slots.every((slot) => MIDDLE_SEVEN_SLOTS.includes(slot))).toBe(true);
    expect(new Set(slots).size).toBe(2);
  });
});

describe('坤宁宫普通遭遇 · 蚀变（仅普通遭遇可蚀变）', () => {
  it('默认概率 0.1；rate=1 时场上与援军全部蚀变成矿工并记录 infiltrations', () => {
    expect(KUNNING_INFILTRATION_RATE).toBe(0.1);
    const setup = buildKunningEncounter({ chasers: 3, kinds: ['eunuch', 'guard'] });
    const total = setup.enemies.length + (setup.reserve?.length ?? 0);
    expect(total).toBe(6);
    const mutated = applyMinerInfiltration(setup, 5, { rate: 1 });
    expect(mutated).not.toBe(setup);
    expect(mutated.arena).toBe('kunning');
    expect(mutated.infiltrations).toHaveLength(total);
    for (const enemy of [...mutated.enemies, ...(mutated.reserve ?? [])]) {
      expect(enemy.codexId?.startsWith('miner.')).toBe(true);
    }
    // 默认 rate（0.1）对某些种子仍有 10% 蚀变能力（不锁死具体种子，只验证入口仍开放）。
    let anyMutated = false;
    for (let seed = 1; seed <= 200 && !anyMutated; seed += 1) {
      const normal = applyMinerInfiltration(setup, seed);
      if (normal !== setup) anyMutated = true;
    }
    expect(anyMutated).toBe(true);
  });
});

describe('坤宁宫 · resolveBattleSetup / BGM / 返场 helper', () => {
  it('resolveBattleSetup 认得三个坤宁宫 id，并兼容御膳房/慈宁宫/未知回退', () => {
    expect(resolveBattleSetup('battle.ch01.kunning')).toBe(CH01_KUNNING_BATTLE);
    expect(resolveBattleSetup('battle.ch01.kunning.gate')).toBe(CH01_KUNNING_GATE_BATTLE);
    expect(resolveBattleSetup('battle.ch01.kunning.boss')).toBe(CH01_KUNNING_BOSS_BATTLE);
    expect(resolveBattleSetup(CH01_KUNNING_BATTLE_ID).id).toBe(CH01_KUNNING_BATTLE_ID);
    expect(resolveBattleSetup(CH01_KUNNING_GATE_BATTLE_ID).id).toBe(CH01_KUNNING_GATE_BATTLE_ID);
    expect(resolveBattleSetup(CH01_KUNNING_BOSS_BATTLE_ID).id).toBe(CH01_KUNNING_BOSS_BATTLE_ID);
    expect(resolveBattleSetup(CH01_KITCHEN_BATTLE_ID).id).toBe(CH01_KITCHEN_BATTLE_ID);
    expect(resolveBattleSetup(CH01_CINING_BATTLE_ID).id).toBe(CH01_CINING_BATTLE_ID);
    expect(resolveBattleSetup(undefined).id).toBe(CH01_FIRST_BATTLE_ID);
    expect(resolveBattleSetup('unknown.battle').id).toBe(CH01_FIRST_BATTLE_ID);
  });

  it('入口 BGM：Boss 战 → ch01KunningBoss；普通遭遇/突围 → undefined（走场景绑定）', () => {
    expect(battleEntryBgmId(CH01_KUNNING_BOSS_BATTLE)).toBe('ch01KunningBoss');
    expect(battleEntryBgmId(CH01_KUNNING_GATE_BATTLE)).toBeUndefined();
    expect(battleEntryBgmId(CH01_KUNNING_BATTLE)).toBeUndefined();
    expect(battleEntryBgmId({ ...CH01_KUNNING_BATTLE, chase: true })).toBeUndefined();
    expect(battleEntryBgmId({ id: 'battle.ch01.kitchen', chase: true })).toBe('ch01KitchenChase');
    expect(battleEntryBgmId({ id: 'battle.ch01.kitchen' })).toBeUndefined();
  });

  it('buildKunningBossBattle / buildKunningGateBattle 与静态 setup 共享规则', () => {
    expect(buildKunningBossBattle().bossRules).toEqual(CH01_KUNNING_BOSS_BATTLE.bossRules);
    expect(buildKunningBossBattle().fixedDrops).toEqual(CH01_KUNNING_BOSS_BATTLE.fixedDrops);
    expect(buildKunningBossBattle().noInfiltration).toBe(true);
    expect(buildKunningBossBattle().items).toBeUndefined();
    expect(KUNNING_ENEMY_TEMPLATES.guard.type).toBe('guard-cining');
    expect(KUNNING_ENEMY_TEMPLATES.eunuch.type).toBe('eunuch-phantom');
  });

  it('遭遇返场 helper：clearedIds 去重/优先 encounter、战败清空、carry 原样带回', () => {
    const input: KunningEncounterInput = {
      chasers: 1,
      clearedIds: [' guard-a ', 'guard-b', 'guard-a', ''],
    };
    expect(kunningEngagedIds(input)).toEqual(['guard-a', 'guard-b']);
    expect(kunningEngagedIds({ chasers: 1 }, ['fallback', 'fallback', ' '])).toEqual(['fallback']);
    expect(kunningEngagedIds(undefined)).toEqual([]);

    const carry = { maps: { kunning: { explored: ['1,2'] } }, run: previewRun() };
    const victory = kunningReturnPayload(input, {
      victory: true,
      preview: true,
      point: { x: 12, y: 34, heading: 1.5 },
      carry,
    });
    expect(victory).toEqual({
      retry: 'explore',
      victory: true,
      cleared: ['guard-a', 'guard-b'],
      point: { x: 12, y: 34, heading: 1.5 },
      preview: true,
      carry,
    });
    const defeat = kunningReturnPayload(input, { victory: false });
    expect(defeat).toEqual({
      retry: 'explore',
      victory: false,
      cleared: [],
      preview: false,
    });
    expect(
      kunningReturnPayload(null, { victory: true, fallbackClearedIds: ['x', 'x'] }).cleared,
    ).toEqual(['x']);
  });

  it('readKunningCarryRun：合法 run 正常读回，缺失/坏数据返回 null', () => {
    const run = previewRun();
    const read = readKunningCarryRun({ run });
    expect(read?.party[0]?.id).toBe(run.party[0]?.id);
    expect(readKunningCarryRun(undefined)).toBeNull();
    expect(readKunningCarryRun({})).toBeNull();
    expect(readKunningCarryRun({ run: { broken: true } })).toBeNull();
  });
});
