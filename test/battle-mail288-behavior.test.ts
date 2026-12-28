import { describe, expect, it } from 'vitest';
import type { BattleEnemySetup, BattleSetup, BattleState, SlotId } from '../src/battle/types';
import { createBattle } from '../src/battle/core/battle';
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
import { BATTLE_STATUS_DEFS } from '../src/battle/data/statuses';
import { resolveSkill } from '../src/battle/data/skills';
import { defaultParty } from '../src/battle/data/party';
import {
  MINER_UNIT_TEMPLATES,
} from '../src/battle/data/miner-units';

function enemyOf(
  kind: 'patrol' | 'guard' | 'clear',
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

function fixture(enemies: BattleEnemySetup[]): BattleSetup {
  return {
    id: 'test.mail288',
    title: '邮件 288 行为验证',
    arena: 'kitchen',
    party: defaultParty('left'),
    enemies,
    intro: { badge: 'T', title: 'T', target: '测试', lines: [], ruleText: '' },
    victory: { text: '胜', lines: [] },
    defeat: { text: '负', lines: [] },
  };
}

const INFO_SKILL = resolveSkill('miner.patrol.info');
const SCOUT_SKILL = resolveSkill('miner.patrol.scout');

const baseUnit = {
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

describe('邮件 288 行为验证（可重复跑）', () => {
  it('不可叠加：同 id 重复施加保留一条、刷新剩余行动数（取较大值）、数值不重复累计', () => {
    expect(BATTLE_STATUS_DEFS.precision.stackable).toBe(false);
    expect(BATTLE_STATUS_DEFS.exposed.stackable).toBe(false);
    const first = applyStatus(baseUnit, makeStatus(INFO_SKILL, 'a', 1));
    const twoTurn = {
      ...first,
      statuses: first.statuses!.map((status) => ({ ...status, remainingTurns: 2 })),
    };
    const refreshed = applyStatus(twoTurn, makeStatus(INFO_SKILL, 'b', 5));
    expect(refreshed.statuses).toHaveLength(1);
    expect(refreshed.statuses![0]).toMatchObject({
      id: 'precision',
      sourceId: 'b',
      stackable: false,
      remainingTurns: 2,
    });
    expect(statusTotals(refreshed)).toEqual({ crit: 8, dodge: 8 });
    expect(effectiveCrit(refreshed)).toBe(18);
    expect(effectiveDodge(refreshed)).toBe(10);
    // 反向：新施加回合更短时仍取较大值。
    const shorter = applyStatus(refreshed, makeStatus(INFO_SKILL, 'c', 6));
    expect(shorter.statuses).toHaveLength(1);
    expect(shorter.statuses![0]!.remainingTurns).toBe(2);
  });

  it('可叠加：同 id 两层各自独立，数值累计（+8/+8 ×2）且各层独立递减与清理', () => {
    const layer = (sourceId: string, appliedSeq: number, remainingTurns: number) => ({
      ...makeStatus(INFO_SKILL, sourceId, appliedSeq),
      id: 'stackable-demo',
      stackable: true,
      remainingTurns,
    });
    const one = applyStatus(baseUnit, layer('a', 1, 3));
    const two = applyStatus(one, layer('b', 2, 1));
    expect(two.statuses).toHaveLength(2);
    expect(two.statuses!.map((status) => status.sourceId)).toEqual(['a', 'b']);
    expect(statusTotals(two)).toEqual({ crit: 16, dodge: 16 });
    expect(effectiveCrit(two)).toBe(26);
    expect(effectiveDodge(two)).toBe(18);
    const afterSeq2 = tickStatusesOnActionEnd(two, 2);
    expect(afterSeq2.statuses!.map((status) => status.remainingTurns)).toEqual([2, 1]);
    expect(effectiveCrit(afterSeq2)).toBe(26);
    const afterSeq3 = tickStatusesOnActionEnd(afterSeq2, 3);
    expect(afterSeq3.statuses!.map((status) => status.sourceId)).toEqual(['a']);
    expect(afterSeq3.statuses![0]!.remainingTurns).toBe(1);
    expect(statusTotals(afterSeq3)).toEqual({ crit: 8, dodge: 8 });
    const afterSeq4 = tickStatusesOnActionEnd(afterSeq3, 4);
    expect(afterSeq4.statuses ?? []).toHaveLength(0);
  });

  it('AI 跳过已带精准的友方，改选有效暴击最高的其他友方', () => {
    const setup = fixture([
      enemyOf('patrol', 'patrol-1', { slot: 'upperLeft' }),
      enemyOf('guard', 'guard-1', { slot: 'center', crit: 5 }),
      enemyOf('clear', 'clear-1', { slot: 'upperRight', crit: 20 }),
    ]);
    const initial = createBattle(setup, 1);
    const state: BattleState = {
      ...initial,
      enemies: initial.enemies.map((unit) => {
        if (unit.id === 'patrol-1') return { ...unit, cooldowns: { 'miner.patrol.scout': 2 } };
        if (unit.id === 'clear-1') {
          return applyStatus(unit, makeStatus(INFO_SKILL, 'patrol-1', 1));
        }
        return unit;
      }),
    };
    expect(unitHasStatusFromSkill(state.enemies.find((u) => u.id === 'clear-1')!, INFO_SKILL)).toBe(
      true,
    );
    expect(skillAppliedStatusId(INFO_SKILL)).toBe('precision');
    expect(skillAppliedStatusId(SCOUT_SKILL)).toBe('exposed');
    const intent = planEnemyIntent(state, setup, 'patrol-1');
    expect(intent).toMatchObject({
      kind: 'buff',
      skillId: 'miner.patrol.info',
      targetId: 'guard-1',
    });
  });

  it('所有友方（含自己）都有精准时不再放信息优势（相邻等待）', () => {
    const setup = fixture([
      enemyOf('patrol', 'patrol-1', { slot: 'upperLeft' }),
      enemyOf('guard', 'guard-1', { slot: 'center', crit: 5 }),
      enemyOf('clear', 'clear-1', { slot: 'upperRight', crit: 20 }),
    ]);
    const initial = createBattle(setup, 1);
    const everyonePrecision: BattleState = {
      ...initial,
      enemies: initial.enemies.map((unit) => {
        const buffed = applyStatus(unit, makeStatus(INFO_SKILL, 'patrol-1', 1));
        return unit.id === 'patrol-1'
          ? { ...buffed, cooldowns: { 'miner.patrol.scout': 2 } }
          : buffed;
      }),
    };
    expect(planEnemyIntent(everyonePrecision, setup, 'patrol-1')).toBeNull();

    // 其他友方都有精准但自己还没有 → 给自己（仍允许，不重复挂给已有者）。
    const othersOnly = {
      ...everyonePrecision,
      enemies: everyonePrecision.enemies.map((unit) =>
        unit.id === 'patrol-1' ? { ...unit, statuses: [] } : unit,
      ),
    };
    expect(planEnemyIntent(othersOnly, setup, 'patrol-1')).toMatchObject({
      kind: 'buff',
      skillId: 'miner.patrol.info',
      targetId: 'patrol-1',
    });
  });

  it('目标已有露馅时不再放侦查攻击，回落辅助技能 / 走位 / 等待', () => {
    const setup = fixture([enemyOf('patrol', 'patrol-1', { slot: 'upperLeft' })]);
    const initial = createBattle(setup, 1);
    const exposedPlayer: BattleState = {
      ...initial,
      party: initial.party.map((unit) =>
        applyStatus(unit, makeStatus(SCOUT_SKILL, 'patrol-1', 1)),
      ),
    };
    // 相邻且目标已有露馅：不选侦查攻击；可用辅助技能给自己。
    const intent = planEnemyIntent(exposedPlayer, setup, 'patrol-1');
    expect(intent).toMatchObject({
      kind: 'buff',
      skillId: 'miner.patrol.info',
      targetId: 'patrol-1',
    });
    expect(intent?.kind === 'buff' || intent?.kind === 'skill' ? intent.skillId : null).not.toBe(
      'miner.patrol.scout',
    );
    // 自己也有精准 ⇒ 无合法辅助目标、相邻无可用攻击 ⇒ 等待。
    const nothingLeft: BattleState = {
      ...exposedPlayer,
      enemies: exposedPlayer.enemies.map((unit) =>
        applyStatus(unit, makeStatus(INFO_SKILL, 'patrol-1', 1)),
      ),
    };
    expect(planEnemyIntent(nothingLeft, setup, 'patrol-1')).toBeNull();

    // 不相邻：不重复挂露馅、辅助无合法目标 ⇒ 追击走一步。
    const farSetup = fixture([enemyOf('patrol', 'patrol-1', { slot: 'upperRight' })]);
    const farInitial = createBattle(farSetup, 1);
    const farState: BattleState = {
      ...farInitial,
      party: farInitial.party.map((unit) =>
        applyStatus(unit, makeStatus(SCOUT_SKILL, 'patrol-1', 1)),
      ),
      enemies: farInitial.enemies.map((unit) =>
        applyStatus(unit, makeStatus(INFO_SKILL, 'patrol-1', 1)),
      ),
    };
    expect(planEnemyIntent(farState, farSetup, 'patrol-1')).toMatchObject({ kind: 'move' });
  });
});
