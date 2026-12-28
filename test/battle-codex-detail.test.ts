import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildBattleCodexEntries,
  buildBattleCodexStatusTable,
  buildBattleCodexView,
  CODEX_UNKNOWN_VALUE,
  codexAttributes,
  codexRowSummary,
  codexSkillView,
  codexVisibleInstances,
  codexVisibleSkills,
  type BattleCodexEntry,
} from '../src/battle/codex-entries';
import { CH01_FIRST_BATTLE } from '../src/battle/data/ch01-first';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';
import { CH01_CINING_BATTLE } from '../src/battle/data/ch01-cining';
import { MINER_UNIT_TEMPLATES } from '../src/battle/data/miner-units';
import { SKILLS, resolveSkill } from '../src/battle/data/skills';
import { BATTLE_STATUS_DEFS } from '../src/battle/data/statuses';
import {
  applyStatus,
  effectiveCrit,
  effectiveDodge,
  makeStatus,
} from '../src/battle/core/status-effects';
import { createBattle } from '../src/battle/core/battle';
import { defaultParty, firstBattleParty } from '../src/battle/data/party';
import type { ActiveBuff } from '../src/rpg/items';
import type {
  BattleEnemySetup,
  BattlePartySetup,
  BattleSetup,
  BattleState,
  BattleUnit,
} from '../src/battle/types';

const read = (path: string): string => readFileSync(path, 'utf8');

function enemy(overrides: Partial<BattleEnemySetup> = {}): BattleEnemySetup {
  return {
    id: 'miner.clear-unit',
    codexId: 'miner.clear-unit',
    name: '矿工·清除单元',
    hp: 72,
    level: 4,
    crit: 5,
    atk: 12,
    spd: 14,
    defense: 4,
    dodge: 0,
    skills: ['miner.sweep', 'miner.thrust', 'miner.quake'],
    art: 'miner',
    behavior: 'chaser',
    ...overrides,
  };
}

function patrolEnemy(overrides: Partial<BattleEnemySetup> = {}): BattleEnemySetup {
  return enemy({
    id: 'miner.patrol-unit#1',
    codexId: 'miner.patrol-unit',
    name: '矿工·巡逻单元',
    hp: 60,
    level: 4,
    crit: 8,
    atk: 11,
    spd: 16,
    defense: 3,
    dodge: 3,
    skills: ['miner.patrol.info', 'miner.patrol.scout'],
    art: 'miner-patrol',
    ...overrides,
  });
}

function setupOf(
  enemies: BattleEnemySetup[],
  reserve: BattleEnemySetup[] = [],
  party: readonly BattlePartySetup[] = [],
): Pick<BattleSetup, 'party' | 'enemies' | 'reserve'> {
  return { party, enemies, ...(reserve.length > 0 ? { reserve } : {}) };
}

function stateOf(
  enemies: Array<{ id: string; codexId?: string; hp: number }>,
  party: BattleUnit[] = [],
): Pick<BattleState, 'party' | 'enemies'> {
  return { party, enemies: enemies as unknown as BattleState['enemies'] };
}

function fullSetup(
  enemies: BattleEnemySetup[],
  party: readonly BattlePartySetup[] = defaultParty('left'),
  reserve: BattleEnemySetup[] = [],
): BattleSetup {
  return {
    id: 'test.codex',
    title: '图鉴测试',
    arena: 'kitchen',
    party,
    enemies,
    ...(reserve.length > 0 ? { reserve } : {}),
    intro: { badge: 'T', title: 'T', target: '测试', lines: [], ruleText: '' },
    victory: { text: '胜', lines: [] },
    defeat: { text: '负', lines: [] },
  };
}

/** 所有出现过的敌方技能 id（含矿工三模板与三场战斗）。 */
function allEnemySkillIds(): string[] {
  const ids = new Set<string>();
  for (const setup of [CH01_FIRST_BATTLE, CH01_KITCHEN_BATTLE, CH01_CINING_BATTLE]) {
    for (const e of [...setup.enemies, ...(setup.reserve ?? [])]) {
      for (const skill of e.skills) ids.add(skill);
    }
  }
  for (const template of Object.values(MINER_UNIT_TEMPLATES)) {
    for (const skill of template.skills) ids.add(skill);
  }
  return [...ids];
}

const INFO_SKILL = resolveSkill('miner.patrol.info');
const SCOUT_SKILL = resolveSkill('miner.patrol.scout');

describe('小白图鉴 · 技能信息装配（uid=285）', () => {
  it('每个敌方技能 id 都能装出 名称 + 描述 + 类型，量取自 SKILLS 真值（不抄第二份）', () => {
    for (const id of allEnemySkillIds()) {
      const view = codexSkillView(id);
      const def = resolveSkill(id);
      expect(view.id, id).toBe(id);
      expect(view.name, id).toBe(def.name);
      expect(view.desc, id).toBe(def.desc);
      expect(view.desc.trim().length, id).toBeGreaterThan(0);
      expect(view.kind, id).toBe(def.kind ?? 'attack');
      expect(SKILLS[id], id).toBeDefined();
    }
  });

  it('被动技能防御协议也在图鉴描述里说明（kind=passive、描述含「被动」与 30% 换位）', () => {
    const protocol = codexSkillView('miner.guard.protocol');
    expect(protocol.name).toBe('防御协议');
    expect(protocol.kind).toBe('passive');
    expect(protocol.desc).toContain('被动');
    expect(protocol.desc).toContain('30%');
    expect(protocol.desc).toContain('交换位置');
    // 主动 / 辅助技能类型也透传：信息优势是 buff，其它是 attack。
    expect(codexSkillView('miner.patrol.info').kind).toBe('buff');
    expect(codexSkillView('miner.guard.fist').kind).toBe('attack');
    // 巡逻矿工技能描述写清会施加「精准」/「露馅」及数值与持续时长（来自状态真值）。
    const info = codexSkillView('miner.patrol.info');
    expect(info.desc).toContain('精准');
    expect(info.desc).toContain('暴击点 +8');
    expect(info.desc).toContain('闪避点 +8');
    expect(info.desc).toContain('持续到目标下一回合结束');
    expect(info.desc).toContain('不可叠加');
    const scout = codexSkillView('miner.patrol.scout');
    expect(scout.desc).toContain('露馅');
    expect(scout.desc).toContain('暴击点 −6');
    expect(scout.desc).toContain('闪避点 −6');
    expect(scout.desc).toContain('持续到目标下一回合结束');
    expect(scout.desc).toContain('不可叠加');
  });

  it('未知技能 id 回落到 resolveSkill 的兜底条目，仍带可显示的描述', () => {
    const view = codexSkillView('no.such.skill');
    expect(view.name).toBe('未知招式');
    expect(view.desc.length).toBeGreaterThan(0);
    expect(view.kind).toBe('attack');
  });

  it('按 codexId 去重（含援军、保序）；hp 取实时单位，maxHp/属性取 setup 模板', () => {
    const first = enemy({ id: 'miner.clear-unit#1' });
    const sameType = enemy({ id: 'miner.clear-unit#2', hp: 1 });
    const patrol = patrolEnemy();
    const entries = buildBattleCodexEntries(
      setupOf([first], [sameType, patrol]),
      stateOf([{ id: 'miner.clear-unit#1', codexId: 'miner.clear-unit', hp: 31 }]),
      new Set(['miner.clear-unit']),
    );
    expect(entries.map((entry) => entry.id)).toEqual(['miner.clear-unit', 'miner.patrol-unit']);
    const clear = entries[0]!;
    expect(clear.side).toBe('enemy');
    expect(clear.known).toBe(true);
    expect(clear.hp).toBe(31);
    expect(clear.maxHp).toBe(72);
    expect(clear.level).toBe(4);
    expect(clear.atk).toBe(12);
    expect(clear.defense).toBe(4);
    expect(clear.spd).toBe(14);
    expect(clear.dodge).toBe(0);
    expect(clear.crit).toBe(5);
    expect(clear.skills.map((skill) => skill.name)).toEqual(['铁臂横扫', '钻头突进', '核心脉冲']);
    expect(clear.skills.map((skill) => skill.desc)).toEqual([
      resolveSkill('miner.sweep').desc,
      resolveSkill('miner.thrust').desc,
      resolveSkill('miner.quake').desc,
    ]);
    expect(clear.headKey).toBe('img.char.battle.head_miner');

    // 援军 / 未入场单位不在 state.enemies 里：hp 记 0，但条目仍然出现。
    const patrolEntry = entries[1]!;
    expect(patrolEntry.known).toBe(false);
    expect(patrolEntry.hp).toBe(0);
    expect(patrolEntry.maxHp).toBe(60);
    expect(patrolEntry.headKey).toBe('img.char.battle.head_miner_patrol');
    expect(patrolEntry.skills.map((skill) => skill.name)).toEqual(['信息优势', '侦查攻击']);
    expect(patrolEntry.skills[0]!.desc).toContain('精准');
    expect(patrolEntry.skills[1]!.desc).toContain('露馅');
  });

  it('金殿清除单元（120 HP / 3 招）与矿工守卫（含被动）装配后都带完整技能描述', () => {
    const first = buildBattleCodexEntries(
      CH01_FIRST_BATTLE,
      stateOf([{ id: 'miner.clear-unit', hp: 120 }]),
      new Set(['miner.clear-unit']),
    );
    expect(first).toHaveLength(1);
    expect(first[0]!.maxHp).toBe(120);
    expect(first[0]!.skills.map((skill) => skill.name)).toEqual(['铁臂横扫', '钻头突进', '核心脉冲']);
    for (const skill of first[0]!.skills) expect(skill.desc.length).toBeGreaterThan(0);

    const guard = buildBattleCodexEntries(
      setupOf([
        enemy({
          id: 'miner.guard-unit#1',
          codexId: 'miner.guard-unit',
          name: '矿工·守卫单元',
          hp: 78,
          crit: 5,
          atk: 12,
          spd: 11,
          defense: 5,
          dodge: 0,
          skills: ['miner.guard.fist', 'miner.guard.protocol'],
          art: 'miner-guard',
        }),
      ]),
      stateOf([{ id: 'miner.guard-unit#1', codexId: 'miner.guard-unit', hp: 78 }]),
      new Set(['miner.guard-unit']),
    );
    expect(guard[0]!.skills.map((skill) => skill.name)).toEqual(['铁拳进攻', '防御协议']);
    const protocol = guard[0]!.skills[1]!;
    expect(protocol.kind).toBe('passive');
    expect(protocol.desc).toContain('被动');
  });
});

describe('小白图鉴 · 我方与敌方同时展示（uid=287）', () => {
  it('我方条目来自 state.party + setup.party 技能：7 项实时属性 + 技能名/描述/类型来自 resolveSkill', () => {
    const setup = fullSetup([enemy()], defaultParty('left'));
    const state = createBattle(setup, 1);
    const entries = buildBattleCodexEntries(setup, state, new Set(['miner.clear-unit']));
    expect(entries[0]!.side).toBe('party');
    expect(entries.slice(1).every((entry) => entry.side === 'enemy')).toBe(true);
    const party = entries[0]!;
    expect(party.id).toBe('party:zhou-quan');
    expect(party.known).toBe(true);
    expect(party.name).toBe('周全');
    const unit = state.party[0]!;
    expect(party.level).toBe(unit.level);
    expect(party.hp).toBe(unit.hp);
    expect(party.maxHp).toBe(unit.maxHp);
    expect(party.atk).toBe(unit.atk);
    expect(party.defense).toBe(unit.defense);
    expect(party.spd).toBe(unit.spd);
    expect(party.crit).toBe(effectiveCrit(unit));
    expect(party.dodge).toBe(effectiveDodge(unit));
    expect(party.skills.map((skill) => skill.name)).toEqual(['普通攻击', '解离突刺']);
    expect(party.skills.map((skill) => skill.id)).toEqual(['player.basic', 'player.jielitusi']);
    for (const skill of party.skills) {
      const def = resolveSkill(skill.id);
      expect(skill.desc, skill.id).toBe(def.desc);
      expect(skill.kind, skill.id).toBe(def.kind ?? 'attack');
      expect(skill.level, skill.id).toBe(1);
    }
    expect(party.headKey).toBe('img.char.battle.head_zhou');
    const attrs = Object.fromEntries(codexAttributes(party).map((attr) => [attr.label, attr.value]));
    expect(attrs).toEqual({
      等级: `Lv.${unit.level}`,
      生命: `${unit.hp}/${unit.maxHp}`,
      攻击: `${unit.atk}`,
      防御: `${unit.defense}`,
      速度: `${unit.spd}`,
      闪避: `${effectiveDodge(unit)}`,
      暴击: `${effectiveCrit(unit)}`,
    });
    expect(codexRowSummary(party).stats).toContain('Lv.1');
    expect(codexRowSummary(party).skills).toBe('技能：普通攻击 / 解离突刺');
    expect(codexVisibleSkills(party)).toHaveLength(2);
  });

  it('第一场剧情战我方没有技能时优雅显示「无」（列表摘要/详情技能），属性仍可见', () => {
    const setup = fullSetup([enemy()], firstBattleParty());
    const state = createBattle(setup, 1);
    const entries = buildBattleCodexEntries(setup, state, new Set(['miner.clear-unit']));
    const party = entries[0]!;
    expect(party.side).toBe('party');
    expect(party.skills).toEqual([]);
    expect(codexVisibleSkills(party)).toEqual([]);
    expect(codexRowSummary(party).skills).toBe('技能：无');
    expect(codexAttributes(party).every((attr) => attr.value !== CODEX_UNKNOWN_VALUE)).toBe(true);
  });

  it('我方实时属性与当前状态：受状态影响时 crit/dodge 按 effectiveCrit/effectiveDodge，条目带状态明细', () => {
    const setup = fullSetup([enemy()], defaultParty('left'));
    const initial = createBattle(setup, 1);
    const withStatus: BattleState = {
      ...initial,
      party: initial.party.map((unit) => applyStatus(unit, makeStatus(INFO_SKILL, 'patrol-1', 1))),
    };
    const entries = buildBattleCodexEntries(setup, withStatus, new Set(['miner.clear-unit']));
    const party = entries[0]!;
    const unit = withStatus.party[0]!;
    expect(party.crit).toBe(effectiveCrit(unit));
    expect(party.crit).toBe(unit.crit + 8);
    expect(party.dodge).toBe(effectiveDodge(unit));
    expect(party.dodge).toBe(unit.dodge + 8);
    expect(party.instances).toHaveLength(1);
    expect(party.instances[0]!.label).toBe('周全');
    expect(party.instances[0]!.crit).toBe(effectiveCrit(unit));
    expect(party.instances[0]!.dodge).toBe(effectiveDodge(unit));
    expect(party.instances[0]!.statuses).toHaveLength(1);
    expect(party.instances[0]!.statuses[0]).toMatchObject({
      id: 'precision',
      name: '精准',
      kind: 'buff',
      kindLabel: '增益',
      stackable: false,
      stackableText: '不可叠加',
      effectText: '暴击点 +8、闪避点 +8',
      desc: BATTLE_STATUS_DEFS.precision.desc,
      remainingTurns: 1,
      skillId: 'miner.patrol.info',
      skillName: '信息优势',
      sourceId: 'patrol-1',
      sourceName: null,
    });
    // 详情属性展示生效后的实时值（不是基础值）。
    const attrs = Object.fromEntries(codexAttributes(party).map((attr) => [attr.label, attr.value]));
    expect(attrs['暴击']).toBe(`${unit.crit + 8}`);
    expect(attrs['闪避']).toBe(`${unit.dodge + 8}`);
  });

  it('敌方已知条目按 codexId 匹配当前状态并展示实时值；未知怪不泄露状态/数值/技能', () => {
    const setup = fullSetup([patrolEnemy()], defaultParty('left'));
    const initial = createBattle(setup, 1);
    const status = makeStatus(SCOUT_SKILL, initial.party[0]!.id, 2);
    const state: BattleState = {
      ...initial,
      enemies: initial.enemies.map((unit) => applyStatus(unit, status)),
    };
    const knownEntries = buildBattleCodexEntries(setup, state, new Set(['miner.patrol-unit']));
    const enemyEntry = knownEntries.find((entry) => entry.side === 'enemy')!;
    expect(enemyEntry.known).toBe(true);
    expect(enemyEntry.crit).toBe(effectiveCrit(state.enemies[0]!));
    expect(enemyEntry.crit).toBe(Math.max(0, 8 - 6));
    expect(enemyEntry.dodge).toBe(effectiveDodge(state.enemies[0]!));
    expect(enemyEntry.dodge).toBe(0);
    expect(enemyEntry.instances).toHaveLength(1);
    expect(enemyEntry.instances[0]!.label).toBe('矿工·巡逻单元');
    expect(enemyEntry.instances[0]!.statuses[0]).toMatchObject({
      id: 'exposed',
      name: '露馅',
      kind: 'debuff',
      kindLabel: '减益',
      stackable: false,
      stackableText: '不可叠加',
      effectText: '暴击点 −6、闪避点 −6',
      remainingTurns: 1,
      sourceId: 'zhou-quan',
      sourceName: '周全',
    });
    expect(codexVisibleInstances(enemyEntry)).toHaveLength(1);

    const unknownEntries = buildBattleCodexEntries(setup, state, new Set());
    const unknownEntry = unknownEntries.find((entry) => entry.side === 'enemy')!;
    expect(unknownEntry.known).toBe(false);
    expect(unknownEntry.instances).toEqual([]);
    expect(codexVisibleInstances(unknownEntry)).toEqual([]);
    expect(codexVisibleSkills(unknownEntry)).toEqual([]);
    expect(codexAttributes(unknownEntry).every((attr) => attr.value === CODEX_UNKNOWN_VALUE)).toBe(true);
  });

  it('buildBattleCodexView 一次性装配条目 + 状态表，并带 run.activeBuffs 持续效果', () => {
    const setup = fullSetup([patrolEnemy()], defaultParty('left'));
    const state = createBattle(setup, 1);
    const activeBuff: ActiveBuff = {
      id: 'spicy',
      itemId: 'spicy',
      name: '乃龙辣条',
      critBonus: 3,
      battlesLeft: 3,
    };
    const view = buildBattleCodexView(setup, state, new Set(['miner.patrol-unit']), {
      activeBuffs: [activeBuff],
    });
    expect(view.entries.some((entry) => entry.side === 'party')).toBe(true);
    expect(view.entries.some((entry) => entry.side === 'enemy')).toBe(true);
    expect(view.statusTable.party).toHaveLength(1);
    expect(view.statusTable.enemies).toHaveLength(1);
    expect(view.statusTable.persistentBuffs).toEqual([
      { id: 'spicy', name: '乃龙辣条', effect: '暴击 +3', battlesLeft: 3 },
    ]);
  });
});

describe('小白图鉴 · 状态表（双方当前生效 + 状态说明，uid=287）', () => {
  it('状态表包含我方与每个存活敌方实例（同类型 #n）的精准/露馅、剩余回合、来源；死亡敌人不列', () => {
    const patrolA = patrolEnemy({ id: 'miner.patrol-unit#1', slot: 'upperLeft' });
    const patrolB = patrolEnemy({ id: 'miner.patrol-unit#2', slot: 'upperRight' });
    const dead = enemy({ id: 'miner.clear-unit#1', slot: 'lowerLeft', hp: 0 });
    const setup = fullSetup([patrolA, patrolB, dead], defaultParty('left'));
    const initial = createBattle(setup, 1);
    const [liveA, liveB] = initial.enemies.filter((unit) => unit.codexId === 'miner.patrol-unit');
    const partyId = initial.party[0]!.id;
    const state: BattleState = {
      ...initial,
      party: initial.party.map((unit) => applyStatus(unit, makeStatus(SCOUT_SKILL, liveA!.id, 2))),
      enemies: initial.enemies.map((unit) => {
        if (unit.id === liveA!.id) return applyStatus(unit, makeStatus(INFO_SKILL, partyId, 2));
        if (unit.id === liveB!.id) {
          let next = applyStatus(unit, makeStatus(INFO_SKILL, partyId, 2));
          next = applyStatus(next, makeStatus(SCOUT_SKILL, partyId, 2));
          return next;
        }
        return unit;
      }),
    };
    const table = buildBattleCodexStatusTable(state, []);
    expect(table.party).toHaveLength(1);
    expect(table.party[0]!.label).toBe('周全');
    expect(table.party[0]!.statuses).toHaveLength(1);
    expect(table.party[0]!.statuses[0]).toMatchObject({
      id: 'exposed',
      name: '露馅',
      kind: 'debuff',
      kindLabel: '减益',
      effectText: '暴击点 −6、闪避点 −6',
      desc: BATTLE_STATUS_DEFS.exposed.desc,
      remainingTurns: 1,
      skillName: '侦查攻击',
      sourceName: '矿工·巡逻单元',
    });
    expect(table.enemies.map((unit) => unit.label)).toEqual([
      '矿工·巡逻单元#1',
      '矿工·巡逻单元#2',
    ]);
    expect(table.enemies[0]!.statuses).toHaveLength(1);
    expect(table.enemies[0]!.statuses[0]).toMatchObject({
      id: 'precision',
      name: '精准',
      kind: 'buff',
      kindLabel: '增益',
      effectText: '暴击点 +8、闪避点 +8',
      desc: BATTLE_STATUS_DEFS.precision.desc,
      remainingTurns: 1,
      sourceName: '周全',
    });
    expect(table.enemies[0]!.crit).toBe(effectiveCrit(state.enemies.find((u) => u.id === liveA!.id)!));
    expect(table.enemies[0]!.dodge).toBe(effectiveDodge(state.enemies.find((u) => u.id === liveA!.id)!));
    expect(table.enemies[1]!.statuses.map((status) => status.name)).toEqual(['精准', '露馅']);
    expect(table.activeCount).toBe(4);
    // 状态说明表来自状态定义真值（不硬编码在 UI）。
    expect(table.definitions.map((def) => def.name)).toEqual(['精准', '露馅']);
    expect(table.definitions.map((def) => def.kind)).toEqual(['buff', 'debuff']);
    expect(table.definitions[0]).toEqual({
      id: 'precision',
      name: '精准',
      kind: 'buff',
      kindLabel: '增益',
      stackable: false,
      stackableText: '不可叠加',
      critDelta: 8,
      dodgeDelta: 8,
      effectText: '暴击点 +8、闪避点 +8',
      durationText: '持续到目标下一回合结束',
      desc: BATTLE_STATUS_DEFS.precision.desc,
    });
    expect(table.definitions[1]).toEqual({
      id: 'exposed',
      name: '露馅',
      kind: 'debuff',
      kindLabel: '减益',
      stackable: false,
      stackableText: '不可叠加',
      critDelta: -6,
      dodgeDelta: -6,
      effectText: '暴击点 −6、闪避点 −6',
      durationText: '持续到目标下一回合结束',
      desc: BATTLE_STATUS_DEFS.exposed.desc,
    });
  });

  it('双方都没有状态时 activeCount=0（UI 显示明确提示），状态说明表仍完整；可附持续效果', () => {
    const setup = fullSetup([enemy()], defaultParty('left'));
    const state = createBattle(setup, 1);
    const table = buildBattleCodexStatusTable(state, []);
    expect(table.activeCount).toBe(0);
    expect(table.party[0]!.statuses).toEqual([]);
    expect(table.enemies.every((unit) => unit.statuses.length === 0)).toBe(true);
    expect(table.definitions.map((def) => def.name)).toEqual(['精准', '露馅']);
    expect(table.persistentBuffs).toEqual([]);

    const buff: ActiveBuff = {
      id: 'cola',
      itemId: 'cola',
      name: '可乐',
      critBonus: 0,
      spdBonus: 3,
      battlesLeft: 2,
    };
    const withBuff = buildBattleCodexStatusTable(state, [buff]);
    expect(withBuff.persistentBuffs).toEqual([
      { id: 'cola', name: '可乐', effect: '速度 +3', battlesLeft: 2 },
    ]);
  });

  it('快照随 BattleState 更新：重新装配即可看到最新状态/剩余回合（无上一场残留）', () => {
    const setup = fullSetup([patrolEnemy()], defaultParty('left'));
    const initial = createBattle(setup, 1);
    const firstState: BattleState = {
      ...initial,
      party: initial.party.map((unit) => applyStatus(unit, makeStatus(SCOUT_SKILL, 'patrol-1', 1))),
    };
    const stale = buildBattleCodexStatusTable(firstState, []);
    expect(stale.party[0]!.statuses[0]!.name).toBe('露馅');
    const refreshed: BattleState = {
      ...initial,
      party: initial.party.map((unit) => applyStatus(unit, makeStatus(INFO_SKILL, 'patrol-1', 3))),
    };
    const fresh = buildBattleCodexStatusTable(refreshed, []);
    expect(fresh.party[0]!.statuses[0]!.name).toBe('精准');
    expect(fresh.party[0]!.statuses[0]!.kind).toBe('buff');
    expect(fresh.party[0]!.statuses[0]!.remainingTurns).toBe(1);
    expect(fresh.activeCount).toBe(1);
  });
});

describe('小白图鉴 · 未知怪不泄露真实信息', () => {
  const raw: BattleCodexEntry = {
    id: 'miner.patrol-unit',
    side: 'enemy',
    name: '矿工·巡逻单元',
    known: false,
    level: 4,
    hp: 17,
    maxHp: 60,
    atk: 11,
    defense: 3,
    spd: 16,
    dodge: 3,
    crit: 8,
    skills: [
      codexSkillView('miner.patrol.info'),
      codexSkillView('miner.patrol.scout'),
    ],
    instances: [],
    headKey: 'img.char.battle.head_miner_patrol',
  };

  it('属性 7 项全是问号（不含真实等级/血量/攻防/速/闪/暴）', () => {
    const attrs = codexAttributes(raw);
    expect(attrs.map((attr) => attr.label)).toEqual(['等级', '生命', '攻击', '防御', '速度', '闪避', '暴击']);
    for (const attr of attrs) expect(attr.value).toBe(CODEX_UNKNOWN_VALUE);
    const joined = attrs.map((attr) => `${attr.label}${attr.value}`).join(' ');
    for (const leak of ['17', '60', '11', '16', 'Lv.4', '4/']) {
      expect(joined, leak).not.toContain(leak);
    }
  });

  it('可见技能与当前状态均为空（技能名/描述/状态都不下发到 UI）', () => {
    expect(codexVisibleSkills(raw)).toEqual([]);
    expect(codexVisibleSkills({ ...raw, known: true })).toHaveLength(2);
    expect(codexVisibleInstances(raw)).toEqual([]);
    expect(codexVisibleInstances({ ...raw, known: true })).toEqual([]);
  });

  it('列表摘要只有问号，不含真实数值与技能名', () => {
    const summary = codexRowSummary(raw);
    expect(summary.stats).toContain(CODEX_UNKNOWN_VALUE);
    expect(summary.skills).toBe(`技能 ${CODEX_UNKNOWN_VALUE}`);
    for (const leak of ['17', '60', '11', '巡逻', '信息优势', '侦查攻击']) {
      expect(summary.stats + summary.skills, leak).not.toContain(leak);
    }
    const knownSummary = codexRowSummary({ ...raw, known: true });
    expect(knownSummary.stats).toContain('Lv.4');
    expect(knownSummary.stats).toContain('HP 17/60');
    expect(knownSummary.stats).toContain('攻击 11');
    expect(knownSummary.stats).toContain('防御 3');
    expect(knownSummary.skills).toBe('技能：信息优势 / 侦查攻击');
  });

  it('已知怪详情给完整 7 项真实属性', () => {
    const attrs = codexAttributes({ ...raw, known: true });
    expect(Object.fromEntries(attrs.map((attr) => [attr.label, attr.value]))).toEqual({
      等级: 'Lv.4',
      生命: '17/60',
      攻击: '11',
      防御: '3',
      速度: '16',
      闪避: '3',
      暴击: '8',
    });
  });
});

describe('小白图鉴 · 弹窗与场景接线（源码级护栏）', () => {
  const modals = read('src/ui/battle-ch01-modals.ts');
  const scene = read('src/scenes/battle-ch01-scene.ts');
  const codexStart = modals.indexOf('export function openBattleCodex(');
  const codex = modals.slice(codexStart, modals.indexOf('\nexport function openBattleExit(', codexStart));

  it('场景用 buildBattleCodexView 一次性装配（含 activeBuffs/状态表快照）', () => {
    const openIdx = scene.indexOf('private openCodex(');
    const body = scene.slice(openIdx, scene.indexOf('\n  }\n', openIdx));
    expect(body).toContain('buildBattleCodexView(this.setup, this.state, this.knownEnemies');
    expect(body).toContain('activeBuffs: this.run.activeBuffs');
    expect(body).toContain('entries: snapshot.entries');
    expect(body).toContain('statusTable: snapshot.statusTable');
    expect(body).not.toContain('resolveSkill(skillId).name');
    expect(body).toContain('openBattleCodex(this.mvvm');
    expect(scene).toContain("from '../battle/codex-entries'");
  });

  it('图鉴弹窗是列表 ↔ 详情 + 状态表主从：Branch 切换、Scroll 滚动、我方/敌方分组、明确返回与关闭', () => {
    expect(codex).toContain('Branch(() => view.value');
    expect(codex).toContain('list: renderList');
    expect(codex).toContain('detail: renderDetail');
    expect(codex).toContain('status: renderStatus');
    expect(codex).toContain("name: 'battle-codex-list'");
    expect(codex).toContain("name: 'battle-codex-detail'");
    expect(codex).toContain("name: 'battle-codex-status'");
    expect(codex).toContain('height: codexListHeight(items)');
    expect(codex).toContain('height: codexDetailViewportHeight(entry)');
    expect(codex).toContain('height: CODEX_STATUS_VIEWPORT_HEIGHT');
    expect(codex).toContain("iconButton('返回列表'");
    expect(codex).toContain("Button('关闭'");
    expect(codex).toContain('row.onActivate = () => openDetail(entry.id)');
    expect(codex).toContain('const openDetail = (id: string): void => {');
    expect(codex).toContain('const openStatusTable = (): void => {');
    expect(codex).toContain('const backToList = (): void => {');
    // 我方 / 敌方分组与状态表入口
    expect(codex).toContain('codexListItems(options.entries)');
    expect(codex).toContain("item.side === 'party' ? '我方' : '敌方'");
    expect(codex).toContain("Button('状态表 · 双方 buff / debuff'");
    expect(codex).toContain("name: 'codex-status-open'");
    expect(codex).toContain('codexEntryStatuses(entry)');
    expect(modals).toContain('codexVisibleInstances(entry)');
    expect(codex).toContain('table.definitions');
    expect(codex).toContain('当前没有生效中的 buff / debuff');
    expect(codex).toContain('selectedSide');
  });

  it('弹窗仍守 MODAL_NO_AUTOFOCUS / modalTransition / dismissible / onClose 与原名字', () => {
    expect(codex).toContain('...MODAL_NO_AUTOFOCUS');
    expect(codex).toContain('transition: modalTransition()');
    expect(codex).toContain('dismissible: true');
    expect(codex).toContain("name: 'ch01-battle-codex'");
    expect(codex).toContain('onClose: options.onClose');
    expect(codex).toContain('cardHeader(');
    expect(codex).toContain("variant: 'surface'");
    expect(codex).toContain('ensureUnknownSilhouette(options.scene)');
    // Branch 切换后重新收集焦点，避免焦点留在已销毁的行上。
    expect(codex).toContain('mvvm.focus.refresh()');
    // Scroll 的 WebGL 裁切相机按局部 y 取景：必须包在 0 位移 Column 里，且视口本身不进焦点集合
    // （Tab 直接落首行、方向键逐行、离屏行由 ScrollView reveal 自动滚入）。
    expect(modals).toContain('function codexScroll(');
    expect(modals).toContain('scroll.focusable = false');
    expect(modals).toContain("Column({ width: 'fill' }, () => {\n    const scroll = Scroll(");
    expect(codex).toContain('codexScroll(');
  });

  it('详情/列表不硬编码技能或状态描述；未知分支不渲染真实属性、技能或状态', () => {
    expect(codex).toContain('codexAttributes(entry)');
    expect(codex).toContain('codexVisibleSkills(entry)');
    expect(codex).toContain('codexRowSummary(entry)');
    // 技能名称/描述只来自数据：UI 文件里不该出现任何一个敌方技能描述原文。
    for (const id of allEnemySkillIds()) {
      expect(codex, id).not.toContain(resolveSkill(id).desc);
    }
    // 状态名称/效果/说明只来自状态定义真值（经状态表快照传入），UI 不 import 状态表、不抄文案。
    expect(modals).not.toContain("from '../battle/data/statuses'");
    expect(codex).not.toContain('BATTLE_STATUS_DEFS');
    for (const def of Object.values(BATTLE_STATUS_DEFS)) {
      expect(codex, def.id).not.toContain(def.desc);
      expect(codex, def.id).not.toContain(`「${def.name}」`);
    }
    const knownStart = codex.indexOf('if (known) {');
    const unknownStart = codex.indexOf('} else {', knownStart);
    const unknownEnd = codex.indexOf('const renderStatus = (): void => {', unknownStart);
    const unknownBranch = codex.slice(unknownStart, unknownEnd);
    expect(unknownBranch).toContain('技能 ？？？');
    expect(unknownBranch).toContain('攻击它一次解锁');
    expect(unknownBranch).toContain('状态 ？？？');
    expect(unknownBranch).not.toContain('skills.map');
    expect(unknownBranch).not.toContain('skill.desc');
    expect(unknownBranch).not.toContain('codexEntryStatuses');
  });
});
