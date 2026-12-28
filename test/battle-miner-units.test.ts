import { describe, expect, it } from 'vitest';
import type {
  BattleEnemySetup,
  BattleSetup,
  BattleState,
  MinerUnitKind,
  SlotId,
} from '../src/battle/types';
import {
  applyBattleAction,
  createBattle,
} from '../src/battle/core/battle';
import { planEnemyIntent } from '../src/battle/core/ai';
import {
  applyStatus,
  effectiveCrit,
  effectiveDodge,
  makeStatus,
  skillAppliedStatusId,
  statusTotals,
  tickStatusesOnActionEnd,
  unitHasStatusFromSkill,
} from '../src/battle/core/status-effects';
import {
  GUARD_PROTOCOL_CHANCE,
  GUARD_PROTOCOL_SKILL_ID,
  planGuardProtocolSwap,
} from '../src/battle/core/guard-protocol';
import { resolveSkill, PLAYER_SKILL_BASIC } from '../src/battle/data/skills';
import {
  BATTLE_STATUS_DEFS,
  formatStatusEffectText,
  statusKindLabel,
  statusStackableText,
} from '../src/battle/data/statuses';
import { statusLines } from '../src/ui/battle-status';
import { defaultParty } from '../src/battle/data/party';
import { CH01_FIRST_BATTLE } from '../src/battle/data/ch01-first';
import { buildKitchenEncounter } from '../src/battle/data/kitchen-encounter';
import {
  MINER_UNIT_KINDS,
  MINER_UNIT_TEMPLATES,
} from '../src/battle/data/miner-units';
import {
  applyMinerInfiltration,
  MINER_INFILTRATION_RATES,
} from '../src/battle/data/miner-infiltration';

function enemyOf(
  kind: MinerUnitKind,
  id: string,
  overrides: Partial<BattleEnemySetup> = {},
): BattleEnemySetup {
  const template = MINER_UNIT_TEMPLATES[kind];
  return {
    id,
    codexId: template.type,
    name: template.name,
    hp: template.hp,
    level: template.level,
    crit: template.crit,
    atk: template.atk,
    spd: template.spd,
    ...(template.defense === undefined ? {} : { defense: template.defense }),
    ...(template.dodge === undefined ? {} : { dodge: template.dodge }),
    skills: template.skills,
    art: template.art,
    behavior: template.behavior,
    ...overrides,
  };
}

function fixture(enemies: BattleEnemySetup[], overrides: Partial<BattleSetup> = {}): BattleSetup {
  return {
    id: 'test.miner-battle',
    title: '矿工测试',
    arena: 'kitchen',
    party: defaultParty('left'),
    enemies,
    intro: { badge: 'T', title: 'T', target: '测试', lines: [], ruleText: '' },
    victory: { text: '胜', lines: [] },
    defeat: { text: '负', lines: [] },
    ...overrides,
  };
}

function setPlayerSlot(state: BattleState, slot: SlotId): BattleState {
  return { ...state, party: state.party.map((unit) => ({ ...unit, slot })) };
}

const INFO_SKILL = resolveSkill('miner.patrol.info');
const SCOUT_SKILL = resolveSkill('miner.patrol.scout');

describe('普通矿工模板（三种并列为同一水准）', () => {
  it('三种普通矿工齐全，遭遇战清除单元已压到和巡逻/守卫同档（金殿剧情战不动）', () => {
    expect(MINER_UNIT_KINDS).toEqual(['clear', 'patrol', 'guard']);
    expect(MINER_UNIT_TEMPLATES.clear.name).toBe('矿工·清除单元');
    expect(MINER_UNIT_TEMPLATES.patrol.name).toBe('矿工·巡逻单元');
    expect(MINER_UNIT_TEMPLATES.guard.name).toBe('矿工·守卫单元');
    // 遭遇战版清除单元 72 HP（旧剧情战 120 HP 保持不动）。
    expect(MINER_UNIT_TEMPLATES.clear.hp).toBe(72);
    expect(MINER_UNIT_TEMPLATES.clear.level).toBe(4);
    expect(MINER_UNIT_TEMPLATES.clear.art).toBe('miner');
    expect(CH01_FIRST_BATTLE.enemies[0]!.hp).toBe(120);
    expect(CH01_FIRST_BATTLE.enemies[0]!.atk).toBe(16);
    // 三只的等级一致；血量都在 60–78 这同一档（不是 120）。
    const hps = MINER_UNIT_KINDS.map((kind) => MINER_UNIT_TEMPLATES[kind].hp);
    expect(Math.min(...hps)).toBe(60);
    expect(Math.max(...hps)).toBe(78);
  });

  it('新技能表：辅助/被动类型与数值口径', () => {
    const info = resolveSkill('miner.patrol.info');
    expect(info.kind).toBe('buff');
    expect(info.target).toBe('ally');
    expect(info.cooldown).toBe(2);
    expect(info.statusId).toBe('precision');
    expect(info.statModifier).toEqual({ critDelta: 8, dodgeDelta: 8, turns: 1 });
    expect(info.desc).toContain('精准');
    expect(info.desc).toContain('增益');
    expect(info.desc).toContain('暴击点 +8');
    expect(info.desc).toContain('闪避点 +8');
    expect(info.desc).toContain('持续到目标下一回合结束');
    expect(info.desc).toContain('不可叠加');
    const scout = resolveSkill('miner.patrol.scout');
    expect(scout.kind ?? 'attack').toBe('attack');
    expect(scout.hit).toBe('single-front');
    expect(scout.power).toBe(0.8);
    expect(scout.cooldown).toBe(2);
    expect(scout.statusId).toBe('exposed');
    expect(scout.statModifier).toEqual({ critDelta: -6, dodgeDelta: -6, turns: 1 });
    expect(scout.desc).toContain('露馅');
    expect(scout.desc).toContain('减益');
    expect(scout.desc).toContain('暴击点 −6');
    expect(scout.desc).toContain('闪避点 −6');
    expect(scout.desc).toContain('持续到目标下一回合结束');
    expect(scout.desc).toContain('不可叠加');
    const fist = resolveSkill('miner.guard.fist');
    expect(fist.hit).toBe('single-front');
    expect(fist.power).toBe(1);
    expect(fist.kind ?? 'attack').toBe('attack');
    expect(resolveSkill(GUARD_PROTOCOL_SKILL_ID).kind).toBe('passive');
    expect(resolveSkill(GUARD_PROTOCOL_SKILL_ID).name).toBe('防御协议');
  });

  it('状态定义真值：精准(buff +8/+8) 与 露馅(debuff −6/−6)，技能数值/描述与状态表同源', () => {
    const precision = BATTLE_STATUS_DEFS.precision;
    expect(precision).toMatchObject({
      id: 'precision',
      name: '精准',
      kind: 'buff',
      critDelta: 8,
      dodgeDelta: 8,
      turns: 1,
      stackable: false,
      stackableText: '不可叠加',
    });
    expect(precision.effectText).toBe('暴击点 +8、闪避点 +8');
    expect(precision.durationText).toBe('持续到目标下一回合结束');
    expect(precision.desc).toBe('暴击点 +8、闪避点 +8，持续到目标下一回合结束，不可叠加。');
    const exposed = BATTLE_STATUS_DEFS.exposed;
    expect(exposed).toMatchObject({
      id: 'exposed',
      name: '露馅',
      kind: 'debuff',
      critDelta: -6,
      dodgeDelta: -6,
      turns: 1,
      stackable: false,
      stackableText: '不可叠加',
    });
    expect(exposed.effectText).toBe('暴击点 −6、闪避点 −6');
    expect(exposed.durationText).toBe('持续到目标下一回合结束');
    expect(exposed.desc).toBe('暴击点 −6、闪避点 −6，持续到目标下一回合结束，不可叠加。');
    expect(statusKindLabel('buff')).toBe('增益');
    expect(statusKindLabel('debuff')).toBe('减益');
    expect(statusStackableText(true)).toBe('可叠加');
    expect(statusStackableText(false)).toBe('不可叠加');
    for (const [skillId, statusId, def] of [
      ['miner.patrol.info', 'precision', precision],
      ['miner.patrol.scout', 'exposed', exposed],
    ] as const) {
      const skill = resolveSkill(skillId);
      expect(skill.statusId, skillId).toBe(statusId);
      expect(skill.statModifier, skillId).toEqual({
        critDelta: def.critDelta,
        dodgeDelta: def.dodgeDelta,
        turns: def.turns,
      });
      expect(skill.desc, skillId).toContain(`「${def.name}」`);
      expect(skill.desc, skillId).toContain(def.effectText);
      expect(skill.desc, skillId).toContain(def.durationText);
      expect(skill.desc, skillId).toContain(def.stackableText);
    }
  });
});

describe('临时属性修正（状态）纯逻辑', () => {
  const base = {
    id: 'u',
    name: 'u',
    hp: 10,
    maxHp: 10,
    level: 1,
    team: 'enemy' as const,
    atk: 1,
    spd: 1,
    crit: 10,
    dodge: 2,
    defense: 0,
    gauge: 0,
    guarding: false,
    will: 0,
    willMax: 0,
    cooldowns: {},
    turnsSinceAttack: 0,
    slot: 'center' as SlotId,
    facing: 'down' as const,
    statuses: undefined,
  };
  it('有效暴击/闪避 = 基础 + 全部状态，最低 0', () => {
    expect(effectiveCrit(base)).toBe(10);
    expect(effectiveDodge(base)).toBe(2);
    const buffed = applyStatus(base, makeStatus(INFO_SKILL, 'p', 3));
    expect(effectiveCrit(buffed)).toBe(18);
    expect(effectiveDodge(buffed)).toBe(10);
    expect(buffed.statuses![0]).toMatchObject({
      id: 'precision',
      skillId: 'miner.patrol.info',
      name: '精准',
      kind: 'buff',
      stackable: false,
      desc: BATTLE_STATUS_DEFS.precision.desc,
      sourceId: 'p',
      critDelta: 8,
      dodgeDelta: 8,
      remainingTurns: 1,
      appliedSeq: 3,
    });
    expect(formatStatusEffectText(buffed.statuses![0]!)).toBe('暴击点 +8、闪避点 +8');
    const debuffed = applyStatus(buffed, makeStatus(SCOUT_SKILL, 'p', 4));
    expect(effectiveCrit(debuffed)).toBe(12);
    expect(effectiveDodge(debuffed)).toBe(4);
    const exposedOnly = applyStatus(base, makeStatus(SCOUT_SKILL, 'p', 4));
    expect(effectiveCrit(exposedOnly)).toBe(4);
    expect(effectiveDodge(exposedOnly)).toBe(0);
    expect(debuffed.statuses![1]).toMatchObject({
      id: 'exposed',
      skillId: 'miner.patrol.scout',
      name: '露馅',
      kind: 'debuff',
      desc: BATTLE_STATUS_DEFS.exposed.desc,
      critDelta: -6,
      dodgeDelta: -6,
      remainingTurns: 1,
      appliedSeq: 4,
    });
  });

  it('同 id 重复施加刷新持续时间、不叠加数值', () => {
    const first = applyStatus(base, makeStatus(INFO_SKILL, 'a', 1));
    const ticked = tickStatusesOnActionEnd(first, 2); // 1 → 0?
    expect(ticked.statuses).toHaveLength(0);
    const refreshed = applyStatus(
      { ...first, statuses: [{ ...first.statuses![0]!, remainingTurns: 2 }] },
      makeStatus(INFO_SKILL, 'b', 5),
    );
    expect(refreshed.statuses).toHaveLength(1);
    expect(refreshed.statuses![0]!.id).toBe('precision');
    expect(refreshed.statuses![0]!.name).toBe('精准');
    expect(refreshed.statuses![0]!.kind).toBe('buff');
    expect(refreshed.statuses![0]!.remainingTurns).toBe(2);
    expect(effectiveCrit(refreshed)).toBe(18);
    expect(refreshed.statuses![0]!.sourceId).toBe('b');
    expect(statusTotals(refreshed)).toEqual({ crit: 8, dodge: 8 });
  });

  it('可叠加状态：同 id 再次施加新增独立层，数值按层累计、各层独立递减与清理', () => {
    const stackable = (
      sourceId: string,
      appliedSeq: number,
      remainingTurns: number,
    ) => ({
      ...makeStatus(INFO_SKILL, sourceId, appliedSeq),
      id: 'stackable-test',
      stackable: true,
      remainingTurns,
    });
    const one = applyStatus(base, stackable('a', 1, 3));
    const two = applyStatus(one, stackable('b', 2, 1));
    expect(two.statuses).toHaveLength(2);
    expect(two.statuses!.map((status) => status.sourceId)).toEqual(['a', 'b']);
    expect(two.statuses!.map((status) => status.remainingTurns)).toEqual([3, 1]);
    expect(two.statuses!.map((status) => status.appliedSeq)).toEqual([1, 2]);
    expect(statusTotals(two)).toEqual({ crit: 16, dodge: 16 });
    expect(effectiveCrit(two)).toBe(26);
    expect(effectiveDodge(two)).toBe(18);

    // 第一次行动结束（seq=2）：第一层 3→2，第二层同行动施加不扣。
    const afterTwo = tickStatusesOnActionEnd(two, 2);
    expect(afterTwo.statuses!.map((status) => status.remainingTurns)).toEqual([2, 1]);
    expect(effectiveCrit(afterTwo)).toBe(26);
    // 第二次行动结束（seq=3）：第一层 2→1，第二层 1→0 清理，只剩一层。
    const afterThree = tickStatusesOnActionEnd(afterTwo, 3);
    expect(afterThree.statuses).toHaveLength(1);
    expect(afterThree.statuses![0]!.sourceId).toBe('a');
    expect(afterThree.statuses![0]!.remainingTurns).toBe(1);
    expect(effectiveCrit(afterThree)).toBe(18);
    // 第三次行动结束（seq=4）：最后一层到期清空。
    expect(tickStatusesOnActionEnd(afterThree, 4).statuses ?? []).toHaveLength(0);
  });

  it('未具名兜底状态默认不可叠加（重复施加只刷新同一条）', () => {
    const legacySkill = {
      id: 'legacy.skill',
      name: '旧招',
      statModifier: { critDelta: 4, dodgeDelta: 0, turns: 1 },
    };
    const status = makeStatus(legacySkill, 'a', 1);
    expect(status.id).toBe('legacy.skill');
    expect(status.stackable).toBe(false);
    expect(status.desc).toBe('暴击点 +4，持续到目标下一回合结束，不可叠加。');
    const twice = applyStatus(applyStatus(base, status), makeStatus(legacySkill, 'b', 2));
    expect(twice.statuses).toHaveLength(1);
    expect(statusTotals(twice)).toEqual({ crit: 4, dodge: 0 });
  });

  it('技能将施加的状态 id 统一口径：具名 / statModifier 旧兜底 / 纯伤害 null', () => {
    expect(skillAppliedStatusId(INFO_SKILL)).toBe('precision');
    expect(skillAppliedStatusId(SCOUT_SKILL)).toBe('exposed');
    expect(skillAppliedStatusId(resolveSkill(PLAYER_SKILL_BASIC))).toBeNull();
    expect(
      skillAppliedStatusId({
        id: 'legacy.attack',
        name: '旧攻击',
        statModifier: { critDelta: -2, dodgeDelta: 0, turns: 1 },
      }),
    ).toBe('legacy.attack');
    expect(skillAppliedStatusId({ id: 'legacy.buff', name: '旧增益', kind: 'buff' })).toBe(
      'legacy.buff',
    );
    const withPrecision = applyStatus(base, makeStatus(INFO_SKILL, 'p', 1));
    expect(unitHasStatusFromSkill(withPrecision, INFO_SKILL)).toBe(true);
    expect(unitHasStatusFromSkill(withPrecision, SCOUT_SKILL)).toBe(false);
    expect(unitHasStatusFromSkill(withPrecision, resolveSkill(PLAYER_SKILL_BASIC))).toBe(false);
  });

  it('同一行动内给自己施加的状态，不在这次行动结束时立即扣掉', () => {
    const status = makeStatus(INFO_SKILL, 'self', 7);
    const selfBuffed = applyStatus(base, status);
    const sameActionEnd = tickStatusesOnActionEnd(selfBuffed, 7);
    expect(sameActionEnd.statuses).toHaveLength(1);
    expect(sameActionEnd.statuses![0]!.remainingTurns).toBe(1);
    // 下一次自己的行动结束（seq 前进）才到期。
    const nextActionEnd = tickStatusesOnActionEnd(sameActionEnd, 9);
    expect(nextActionEnd.statuses).toHaveLength(0);
  });
});

describe('新矿工 AI 选招', () => {
  it('巡逻单元相邻优先侦查攻击；冷却时放信息优势（给除自己外暴击最高的友方）', () => {
    const setup = fixture([
      enemyOf('patrol', 'patrol-1', { slot: 'upperLeft' }),
      enemyOf('guard', 'guard-1', { slot: 'center', crit: 5 }),
      enemyOf('clear', 'clear-1', { slot: 'upperRight', crit: 20 }),
    ]);
    const state = createBattle(setup, 1);
    const scout = planEnemyIntent(state, setup, 'patrol-1');
    expect(scout).toMatchObject({ kind: 'skill', skillId: 'miner.patrol.scout' });

    const cooling = {
      ...state,
      enemies: state.enemies.map((unit) =>
        unit.id === 'patrol-1' ? { ...unit, cooldowns: { 'miner.patrol.scout': 2 } } : unit,
      ),
    };
    const info = planEnemyIntent(cooling, setup, 'patrol-1');
    expect(info).toMatchObject({ kind: 'buff', skillId: 'miner.patrol.info', targetId: 'clear-1' });
  });

  it('信息优势算有效暴击点：被减益压低的友方会让位', () => {
    const setup = fixture([
      enemyOf('patrol', 'patrol-1', { slot: 'upperLeft' }),
      enemyOf('guard', 'guard-1', { slot: 'center', crit: 5 }),
      enemyOf('clear', 'clear-1', { slot: 'upperRight', crit: 10 }),
    ]);
    const state = createBattle(setup, 1);
    const debuffed = {
      ...state,
      enemies: state.enemies.map((unit) =>
        unit.id === 'patrol-1'
          ? { ...unit, cooldowns: { 'miner.patrol.scout': 2 } }
          : unit.id === 'clear-1'
            ? applyStatus(unit, makeStatus(SCOUT_SKILL, 'x', 1))
            : unit,
      ),
    };
    const info = planEnemyIntent(debuffed, setup, 'patrol-1');
    expect(info).toMatchObject({ kind: 'buff', targetId: 'guard-1' });
  });

  it('只剩自己时信息优势可以给自己', () => {
    const setup = fixture([enemyOf('patrol', 'patrol-1', { slot: 'upperLeft' })]);
    const state = createBattle(setup, 1);
    const cooling = {
      ...state,
      enemies: state.enemies.map((unit) => ({ ...unit, cooldowns: { 'miner.patrol.scout': 2 } })),
    };
    expect(planEnemyIntent(cooling, setup, 'patrol-1')).toMatchObject({
      kind: 'buff',
      skillId: 'miner.patrol.info',
      targetId: 'patrol-1',
    });
  });

  it('信息优势跳过已带精准的友方，改选次高有效暴击；其他友方都不合法才考虑自己，自己也有则不再放', () => {
    const setup = fixture([
      enemyOf('patrol', 'patrol-1', { slot: 'upperLeft' }),
      enemyOf('guard', 'guard-1', { slot: 'center', crit: 5 }),
      enemyOf('clear', 'clear-1', { slot: 'upperRight', crit: 20 }),
    ]);
    const baseState = createBattle(setup, 1);
    const cooling = {
      ...baseState,
      enemies: baseState.enemies.map((unit) =>
        unit.id === 'patrol-1' ? { ...unit, cooldowns: { 'miner.patrol.scout': 2 } } : unit,
      ),
    };
    const withStatus = (state: BattleState, ids: string[]) => ({
      ...state,
      enemies: state.enemies.map((unit) =>
        ids.includes(unit.id)
          ? applyStatus(unit, makeStatus(INFO_SKILL, 'patrol-1', 1))
          : unit,
      ),
    });
    // clear-1（暴击最高）已有精准 → 选 guard-1。
    const skipTop = withStatus(cooling, ['clear-1']);
    expect(planEnemyIntent(skipTop, setup, 'patrol-1')).toMatchObject({
      kind: 'buff',
      skillId: 'miner.patrol.info',
      targetId: 'guard-1',
    });
    // 其他友方都有精准、自己还没有 → 给自己。
    const othersOnly = withStatus(cooling, ['clear-1', 'guard-1']);
    expect(planEnemyIntent(othersOnly, setup, 'patrol-1')).toMatchObject({
      kind: 'buff',
      skillId: 'miner.patrol.info',
      targetId: 'patrol-1',
    });
    // 所有友方（含自己）都有精准 → 本轮不施放（相邻等待）。
    const everyone = withStatus(cooling, ['clear-1', 'guard-1', 'patrol-1']);
    expect(planEnemyIntent(everyone, setup, 'patrol-1')).toBeNull();
  });

  it('目标已有露馅时不重复放侦查攻击：回落可用辅助技能 / 追击走位 / 等待', () => {
    const soloSetup = fixture([enemyOf('patrol', 'patrol-1', { slot: 'upperLeft' })]);
    const solo = createBattle(soloSetup, 1);
    const playerExposed = {
      ...solo,
      party: solo.party.map((unit) => applyStatus(unit, makeStatus(SCOUT_SKILL, 'patrol-1', 1))),
    };
    // 相邻且目标已有露馅 → 不选侦查攻击；信息优势可用则给自己。
    expect(planEnemyIntent(playerExposed, soloSetup, 'patrol-1')).toMatchObject({
      kind: 'buff',
      skillId: 'miner.patrol.info',
      targetId: 'patrol-1',
    });
    // 自己已有精准 ⇒ 没有任何合法辅助目标，相邻也没有可用攻击 → 等待（不重复挂露馅）。
    const selfBuffed = {
      ...playerExposed,
      enemies: playerExposed.enemies.map((unit) =>
        applyStatus(unit, makeStatus(INFO_SKILL, 'patrol-1', 1)),
      ),
    };
    expect(planEnemyIntent(selfBuffed, soloSetup, 'patrol-1')).toBeNull();

    // 不相邻：不重复挂露馅、辅助无合法目标 → 按追击规则走一步。
    const farSetup = fixture([enemyOf('patrol', 'patrol-1', { slot: 'upperRight' })]);
    const far = createBattle(farSetup, 1);
    const farExposed = {
      ...far,
      party: far.party.map((unit) => applyStatus(unit, makeStatus(SCOUT_SKILL, 'patrol-1', 1))),
      enemies: far.enemies.map((unit) =>
        applyStatus(unit, makeStatus(INFO_SKILL, 'patrol-1', 1)),
      ),
    };
    expect(planEnemyIntent(farExposed, farSetup, 'patrol-1')).toMatchObject({ kind: 'move' });
  });

  it('不相邻：先尝试信息优势；冷却后按追击走一步；都在冷却就等待', () => {
    const setup = fixture([enemyOf('patrol', 'patrol-1', { slot: 'upperRight' })]);
    const state = createBattle(setup, 1);
    expect(planEnemyIntent(state, setup, 'patrol-1')).toMatchObject({ kind: 'buff' });
    const cooling = {
      ...state,
      enemies: state.enemies.map((unit) => ({
        ...unit,
        cooldowns: { 'miner.patrol.info': 2, 'miner.patrol.scout': 2 },
      })),
    };
    expect(planEnemyIntent(cooling, setup, 'patrol-1')).toMatchObject({ kind: 'move' });
    const adjacent = setPlayerSlot(state, 'upperLeft'); // 与 upperRight 相邻？换成下面直接贴脸的站位
    void adjacent;
    const faceToFace = {
      ...state,
      party: state.party.map((unit) => ({ ...unit, slot: 'left' as SlotId })),
      enemies: state.enemies.map((unit) => ({ ...unit, slot: 'upperLeft' as SlotId, cooldowns: { 'miner.patrol.info': 2, 'miner.patrol.scout': 2 } })),
    };
    expect(planEnemyIntent(faceToFace, setup, 'patrol-1')).toBeNull();
  });

  it('守卫相邻放铁拳进攻；被动（防御协议）不进选招；铁拳冷却时等待', () => {
    const setup = fixture([enemyOf('guard', 'guard-1', { slot: 'upperLeft' })]);
    const state = createBattle(setup, 1);
    expect(planEnemyIntent(state, setup, 'guard-1')).toMatchObject({
      kind: 'skill',
      skillId: 'miner.guard.fist',
    });
    const cooling = {
      ...state,
      enemies: state.enemies.map((unit) => ({ ...unit, cooldowns: { 'miner.guard.fist': 2 } })),
    };
    expect(planEnemyIntent(cooling, setup, 'guard-1')).toBeNull();
  });
});

describe('信息优势 / 侦查攻击 的执行与到期', () => {
  it('信息优势：敌方行动后友方获得 +8/+8 状态；该友方下一次行动结束后到期', () => {
    const setup = fixture([
      enemyOf('patrol', 'patrol-1', { slot: 'upperLeft' }),
      enemyOf('guard', 'guard-1', { slot: 'center' }),
    ]);
    const initial = createBattle(setup, 1);
    const readyState: BattleState = {
      ...initial,
      phase: 'enemy',
      activeId: 'patrol-1',
      enemies: initial.enemies.map((unit) =>
        unit.id === 'patrol-1' ? { ...unit, cooldowns: { 'miner.patrol.scout': 2 } } : unit,
      ),
    };
    const acted = applyBattleAction(readyState, { kind: 'enemy-act' }, setup);
    expect(acted.events.some((event) => event.kind === 'status-apply' && event.targetId === 'guard-1')).toBe(true);
    const statusEvent = acted.events.find((event) => event.kind === 'status-apply');
    expect(statusEvent).toMatchObject({
      kind: 'status-apply',
      actorId: 'patrol-1',
      targetId: 'guard-1',
      targetTeam: 'enemy',
      skillId: 'miner.patrol.info',
      skillName: '信息优势',
      statusId: 'precision',
      statusName: '精准',
      statusKind: 'buff',
      statusDesc: BATTLE_STATUS_DEFS.precision.desc,
      critDelta: 8,
      dodgeDelta: 8,
      turns: 1,
    });
    const guard = acted.state.enemies.find((unit) => unit.id === 'guard-1')!;
    expect(guard.statuses).toHaveLength(1);
    expect(guard.statuses![0]).toMatchObject({
      id: 'precision',
      skillId: 'miner.patrol.info',
      name: '精准',
      kind: 'buff',
      desc: BATTLE_STATUS_DEFS.precision.desc,
      sourceId: 'patrol-1',
      critDelta: 8,
      dodgeDelta: 8,
      remainingTurns: 1,
    });
    const buffLog = acted.state.log[acted.state.log.length - 1]!.text;
    expect(buffLog).toContain('信息优势');
    expect(buffLog).toContain('精准');
    expect(buffLog).toContain('暴击点 +8');
    expect(buffLog).toContain('闪避点 +8');
    expect(buffLog).toContain('持续到目标下一回合结束');
    expect(buffLog).toContain('不可叠加');
    expect(effectiveCrit(guard)).toBe(13);
    expect(effectiveDodge(guard)).toBe(8);

    // 守卫（受术友方）完成自己的下一次行动 → 状态到期。
    const guardTurn: BattleState = { ...acted.state, phase: 'enemy', activeId: 'guard-1' };
    const after = applyBattleAction(guardTurn, { kind: 'enemy-act' }, setup);
    expect(after.state.enemies.find((unit) => unit.id === 'guard-1')!.statuses ?? []).toHaveLength(0);
  });

  it('信息优势给自己时本回合结束不消失，下一次自己行动结束才到期', () => {
    const setup = fixture([enemyOf('patrol', 'patrol-1', { slot: 'upperLeft' })]);
    const initial = createBattle(setup, 1);
    const readyState: BattleState = {
      ...initial,
      phase: 'enemy',
      activeId: 'patrol-1',
      enemies: initial.enemies.map((unit) => ({ ...unit, cooldowns: { 'miner.patrol.scout': 2 } })),
    };
    const acted = applyBattleAction(readyState, { kind: 'enemy-act' }, setup);
    expect(acted.events.some((event) => event.kind === 'status-apply' && event.targetTeam === 'enemy')).toBe(true);
    const patrol = acted.state.enemies.find((unit) => unit.id === 'patrol-1')!;
    expect(patrol.statuses).toHaveLength(1);
    expect(patrol.statuses![0]).toMatchObject({ name: '精准', kind: 'buff' });
    expect(patrol.statuses![0]!.remainingTurns).toBe(1);
  });

  it('侦查攻击：命中后目标获得 -6/-6；目标下一次行动结束到期', () => {
    const setup = fixture([enemyOf('patrol', 'patrol-1', { slot: 'upperLeft' })]);
    const initial = createBattle(setup, 1);
    const state: BattleState = {
      ...initial,
      phase: 'enemy',
      activeId: 'patrol-1',
      party: initial.party.map((unit) => ({ ...unit, dodge: 0 })),
    };
    const acted = applyBattleAction(state, { kind: 'enemy-act' }, setup);
    const debuffEvent = acted.events.find((event) => event.kind === 'status-apply');
    expect(debuffEvent).toMatchObject({
      targetTeam: 'party',
      skillId: 'miner.patrol.scout',
      skillName: '侦查攻击',
      statusId: 'exposed',
      statusName: '露馅',
      statusKind: 'debuff',
      statusDesc: BATTLE_STATUS_DEFS.exposed.desc,
      critDelta: -6,
      dodgeDelta: -6,
      turns: 1,
    });
    const player = acted.state.party[0]!;
    expect(player.statuses).toHaveLength(1);
    expect(player.statuses![0]).toMatchObject({
      id: 'exposed',
      skillId: 'miner.patrol.scout',
      name: '露馅',
      kind: 'debuff',
      desc: BATTLE_STATUS_DEFS.exposed.desc,
      sourceId: 'patrol-1',
      critDelta: -6,
      dodgeDelta: -6,
      remainingTurns: 1,
    });
    const debuffLog = acted.state.log[acted.state.log.length - 1]!.text;
    expect(debuffLog).toContain('露馅');
    expect(debuffLog).toContain('暴击点 −6');
    expect(debuffLog).toContain('闪避点 −6');
    expect(effectiveCrit(player)).toBe(Math.max(0, player.crit - 6));
    expect(effectiveDodge(player)).toBe(0);

    const playerTurn: BattleState = { ...acted.state, phase: 'player', activeId: player.id };
    const after = applyBattleAction(playerTurn, { kind: 'guard' }, setup);
    expect(after.state.party[0]!.statuses ?? []).toHaveLength(0);
  });

  it('侦查攻击被闪避时不施加状态', () => {
    const setup = fixture([enemyOf('patrol', 'patrol-1', { slot: 'upperLeft' })]);
    const initial = createBattle(setup, 1);
    const state: BattleState = {
      ...initial,
      phase: 'enemy',
      activeId: 'patrol-1',
      party: initial.party.map((unit) => ({ ...unit, dodge: 1000 })),
    };
    let acted = applyBattleAction(state, { kind: 'enemy-act' }, setup);
    let guard = 0;
    while (!acted.events.some((event) => event.kind === 'dodge') && guard < 20) {
      guard += 1;
      acted = applyBattleAction({ ...state, seed: state.seed + guard }, { kind: 'enemy-act' }, setup);
    }
    expect(acted.events.some((event) => event.kind === 'dodge')).toBe(true);
    expect(acted.events.some((event) => event.kind === 'status-apply')).toBe(false);
    expect(acted.state.party[0]!.statuses ?? []).toHaveLength(0);
  });

  it('状态面板 statusLines 显示具名状态、类型、效果说明与剩余行动次数', () => {
    const setup = fixture([enemyOf('patrol', 'patrol-1', { slot: 'upperLeft' })]);
    const state = createBattle(setup, 1);
    const debuffed = applyStatus(state.party[0]!, makeStatus(SCOUT_SKILL, 'patrol-1', 1));
    const debuffLines = statusLines(debuffed, []).join('\n');
    expect(debuffLines).toContain('▼ 露馅（减益）');
    expect(debuffLines).toContain('不可叠加');
    expect(debuffLines).toContain('暴击点 −6、闪避点 −6');
    expect(debuffLines).toContain('还剩 1 次自己的行动');
    const buffed = applyStatus(state.party[0]!, makeStatus(INFO_SKILL, 'patrol-1', 1));
    const buffLines = statusLines(buffed, []).join('\n');
    expect(buffLines).toContain('▲ 精准（增益）');
    expect(buffLines).toContain('不可叠加');
    expect(buffLines).toContain('暴击点 +8、闪避点 +8');
    expect(buffLines).toContain('还剩 1 次自己的行动');
  });
});

describe('防御协议（被动换位）', () => {
  const guardSetup = () =>
    fixture([
      enemyOf('clear', 'ally-1', { slot: 'upperLeft', hp: 200, maxHp: 200 }),
      enemyOf('guard', 'guard-1', { slot: 'center', hp: 200, maxHp: 200 }),
    ]);

  it('概率常量是 30%，且只在身边 1 距离友方被单体攻击时触发', () => {
    expect(GUARD_PROTOCOL_CHANCE).toBe(0.3);
    const setup = guardSetup();
    const base = createBattle(setup, 1);
    const target = base.enemies.find((unit) => unit.id === 'ally-1')!;
    let hit: ReturnType<typeof planGuardProtocolSwap> = null;
    let missSeed = -1;
    let hitSeed = -1;
    for (let seed = 1; seed <= 200; seed += 1) {
      const state = createBattle(setup, seed);
      const t = state.enemies.find((unit) => unit.id === 'ally-1')!;
      const result = planGuardProtocolSwap(state, setup, t, { attackerId: state.party[0]!.id, skillId: PLAYER_SKILL_BASIC });
      if (result && hitSeed < 0) {
        hit = result;
        hitSeed = seed;
      }
      if (!result && missSeed < 0) missSeed = seed;
      if (hitSeed > 0 && missSeed > 0) break;
    }
    expect(hitSeed).toBeGreaterThan(0);
    expect(missSeed).toBeGreaterThan(0);
    expect(hit).toMatchObject({ guard: { id: 'guard-1' }, ally: { id: 'ally-1' } });
    // 把守卫挪远一格（不相邻）→ 永不触发。
    const far = {
      ...base,
      enemies: base.enemies.map((unit) => (unit.id === 'guard-1' ? { ...unit, slot: 'lowerFarRight' as SlotId } : unit)),
    };
    const farTarget = far.enemies.find((unit) => unit.id === 'ally-1')!;
    for (let seed = 1; seed <= 40; seed += 1) {
      expect(planGuardProtocolSwap({ ...far, seed }, setup, farTarget, { attackerId: far.party[0]!.id, skillId: PLAYER_SKILL_BASIC })).toBeNull();
    }
    void target;
  });

  it('触发后：守卫换到原目标点位、攻击改打到守卫、原幻影不掉血', () => {
    const setup = guardSetup();
    let triggerSeed = -1;
    for (let seed = 1; seed <= 200; seed += 1) {
      const state = createBattle(setup, seed);
      const target = state.enemies.find((unit) => unit.id === 'ally-1')!;
      if (planGuardProtocolSwap(state, setup, target, { attackerId: state.party[0]!.id, skillId: PLAYER_SKILL_BASIC })) {
        triggerSeed = seed;
        break;
      }
    }
    expect(triggerSeed).toBeGreaterThan(0);
    const state = createBattle(setup, triggerSeed);
    const allyHpBefore = state.enemies.find((unit) => unit.id === 'ally-1')!.hp;
    const guardHpBefore = state.enemies.find((unit) => unit.id === 'guard-1')!.hp;
    const acted = applyBattleAction(
      { ...state, activeId: state.party[0]!.id, phase: 'player' },
      { kind: 'attack', skillId: PLAYER_SKILL_BASIC, targetId: 'ally-1' },
      setup,
    );
    const swap = acted.events.find((event) => event.kind === 'guard-swap');
    expect(swap).toMatchObject({ guardId: 'guard-1', allyId: 'ally-1', guardFrom: 'center', allyFrom: 'upperLeft' });
    const attack = acted.events.find((event) => event.kind === 'attack');
    expect(attack).toMatchObject({ targetId: 'guard-1', targetSlot: 'upperLeft' });
    const guard = acted.state.enemies.find((unit) => unit.id === 'guard-1')!;
    const ally = acted.state.enemies.find((unit) => unit.id === 'ally-1')!;
    expect(guard.slot).toBe('upperLeft');
    expect(ally.slot).toBe('center');
    expect(ally.hp).toBe(allyHpBefore);
    expect(guard.hp).toBeLessThan(guardHpBefore);
  });

  it('不触发时正常打原目标；投掷道具（粉包）不触发防御协议', () => {
    const setup = guardSetup();
    let missSeed = -1;
    for (let seed = 1; seed <= 200; seed += 1) {
      const state = createBattle(setup, seed);
      const target = state.enemies.find((unit) => unit.id === 'ally-1')!;
      if (!planGuardProtocolSwap(state, setup, target, { attackerId: state.party[0]!.id, skillId: PLAYER_SKILL_BASIC })) {
        missSeed = seed;
        break;
      }
    }
    expect(missSeed).toBeGreaterThan(0);
    const state = createBattle(setup, missSeed);
    const missed = applyBattleAction(
      { ...state, activeId: state.party[0]!.id, phase: 'player' },
      { kind: 'attack', skillId: PLAYER_SKILL_BASIC, targetId: 'ally-1' },
      setup,
    );
    expect(missed.events.some((event) => event.kind === 'guard-swap')).toBe(false);
    expect(missed.events.find((event) => event.kind === 'attack')).toMatchObject({ targetId: 'ally-1' });
    expect(missed.state.enemies.find((unit) => unit.id === 'ally-1')!.hp).toBeLessThan(200);

    // 找一个对 basic 会触发的 seed，再验证 attack-item 不触发（攻击道具是单独分支）。
    let triggerSeed = -1;
    for (let seed = 1; seed <= 300; seed += 1) {
      const s = createBattle(setup, seed);
      const t = s.enemies.find((unit) => unit.id === 'ally-1')!;
      if (planGuardProtocolSwap(s, setup, t, { attackerId: s.party[0]!.id, skillId: PLAYER_SKILL_BASIC })) {
        triggerSeed = seed;
        break;
      }
    }
    expect(triggerSeed).toBeGreaterThan(0);
    const itemState = createBattle(setup, triggerSeed);
    const withFlour: BattleState = {
      ...itemState,
      activeId: itemState.party[0]!.id,
      phase: 'player',
    };
    const itemSetup: BattleSetup = { ...setup, items: { flour: 1 } };
    const itemActed = applyBattleAction(
      withFlour,
      { kind: 'attack-item', itemId: 'flour', targetId: 'ally-1' },
      itemSetup,
    );
    expect(itemActed.events.some((event) => event.kind === 'guard-swap')).toBe(false);
  });
});

describe('遭遇战蚀变：梦域幻影 → 三种普通矿工', () => {
  it('两图概率都是 10%、三种矿工等概率常量', () => {
    expect(MINER_INFILTRATION_RATES).toEqual({ kitchen: 0.1, cining: 0.1 });
    expect(MINER_UNIT_KINDS).toHaveLength(3);
  });

  it('rate=1：场上与援军全部换模板，id 不变、开场目标文字不变、记录变化前信息', () => {
    const original = buildKitchenEncounter({ chasers: 4 });
    const changed = applyMinerInfiltration(original, 7, { rate: 1 });
    expect(changed.infiltrations).toBeDefined();
    const expectedCount = original.enemies.length + (original.reserve?.length ?? 0);
    expect(changed.infiltrations).toHaveLength(expectedCount);
    expect(changed.intro.target).toBe(original.intro.target);
    for (const [index, enemy] of changed.enemies.entries()) {
      expect(enemy.id).toBe(original.enemies[index]!.id);
      const kind = changed.infiltrations!.find((entry) => entry.enemyId === enemy.id)!.kind;
      const template = MINER_UNIT_TEMPLATES[kind];
      expect(enemy.name).toBe(template.name);
      expect(enemy.codexId).toBe(template.type);
      expect(enemy.art).toBe(template.art);
      expect(enemy.hp).toBe(template.hp);
      expect(enemy.skills).toEqual(template.skills);
      expect(enemy.behavior).toBe(template.behavior);
    }
    for (const [index, enemy] of (changed.reserve ?? []).entries()) {
      expect(enemy.id).toBe(original.reserve![index]!.id);
      expect(changed.infiltrations!.some((entry) => entry.enemyId === enemy.id)).toBe(true);
    }
    expect(new Set(changed.infiltrations!.map((entry) => entry.kind)).size).toBeGreaterThanOrEqual(2);
  });

  it('同 seed 同结果；rate=0 / 非遭遇战 / 已是矿工 原样返回', () => {
    const original = buildKitchenEncounter({ chasers: 3 });
    const a = applyMinerInfiltration(original, 42, { rate: 1 });
    const b = applyMinerInfiltration(original, 42, { rate: 1 });
    expect(a).toEqual(b);
    expect(applyMinerInfiltration(original, 42, { rate: 0 })).toBe(original);
    expect(applyMinerInfiltration(CH01_FIRST_BATTLE, 42, { rate: 1 })).toBe(CH01_FIRST_BATTLE);
    // 第二次调用不再变化（矿工不会二次蚀变）。
    const second = applyMinerInfiltration(a, 99, { rate: 1 });
    expect(second.enemies.map((unit) => unit.name)).toEqual(a.enemies.map((unit) => unit.name));
    expect(second.infiltrations).toEqual(a.infiltrations);
  });

  it('每只幻影独立掷骰、三种矿工都能被抽到；慈宁宫同样生效', () => {
    const kitchen = buildKitchenEncounter({ chasers: 4 });
    const kindsFound = new Set<string>();
    let sawSingle = false;
    let sawMultiple = false;
    for (let seed = 1; seed <= 80; seed += 1) {
      const changed = applyMinerInfiltration(kitchen, seed);
      const count = changed.infiltrations?.length ?? 0;
      if (count === 1) sawSingle = true;
      if (count >= 2) sawMultiple = true;
      for (const entry of changed.infiltrations ?? []) kindsFound.add(entry.kind);
    }
    expect(sawSingle).toBe(true); // 不是整场一起变
    expect(sawMultiple).toBe(true);
    expect([...kindsFound].sort()).toEqual(['clear', 'guard', 'patrol']);

    const cining = applyMinerInfiltration(
      {
        ...kitchen,
        id: 'cining.test',
        arena: 'cining',
      },
      7,
      { rate: 1 },
    );
    expect(cining.infiltrations!.length).toBeGreaterThan(0);
    expect(cining.infiltrations!.length).toBeGreaterThan(0);
  });
});
