import { describe, expect, it } from 'vitest';
import type { BattleSetup } from '../src/battle/types';
import { applyBattleAction, createBattle, startNextTurn } from '../src/battle/core/battle';
import { buildPartyFromRun } from '../src/battle/data/party';
import { SKILLS } from '../src/battle/data/skills';
import { previewRun, starterRun, type RunStateV1 } from '../src/rpg/run-state';
import {
  SKILL_MAX_LEVEL,
  canUpgradeSkill,
  emotionsForSkill,
  isUpgradableSkill,
  skillLevelOf,
  skillPowerMultiplier,
  skillUpgradeStatus,
  upgradeSkill,
  upgradeTierForLevel,
} from '../src/rpg/skills-upgrade';

function withFragments(fragments: Readonly<Record<string, number>>): RunStateV1 {
  return { ...starterRun(), fragments };
}

describe('skill upgrade', () => {
  it('tags 解离突刺 with 欢欣 / 愤怒 / 宁静 and leaves 普通攻击 without tags', () => {
    expect(emotionsForSkill('player.jielitusi')).toEqual(['joy', 'angry', 'calm']);
    expect(emotionsForSkill('player.basic')).toEqual([]);
    expect(isUpgradableSkill('player.jielitusi')).toBe(true);
    expect(isUpgradableSkill('player.basic')).toBe(false);
    expect(SKILLS['player.jielitusi']?.emotions).toEqual(['joy', 'angry', 'calm']);
    expect(SKILLS['player.basic']?.emotions).toBeUndefined();
  });

  it('defaults to Lv.1 and maps levels to 1.0 / 1.1 / 1.4 multipliers', () => {
    const zhou = starterRun().party[0]!;
    expect(skillLevelOf(zhou, 'player.jielitusi')).toBe(1);
    expect(skillLevelOf(zhou, 'player.basic')).toBe(1);
    expect(skillPowerMultiplier(1)).toBe(1);
    expect(skillPowerMultiplier(2)).toBeCloseTo(1.1, 10);
    expect(skillPowerMultiplier(3)).toBeCloseTo(1.2, 10);
    expect(skillPowerMultiplier(4)).toBeCloseTo(1.3, 10);
    expect(skillPowerMultiplier(5)).toBeCloseTo(1.4, 10);
    // 越界等级夹在 1..5。
    expect(skillPowerMultiplier(0)).toBe(1);
    expect(skillPowerMultiplier(9)).toBeCloseTo(1.4, 10);
    expect(SKILL_MAX_LEVEL).toBe(5);
  });

  it('charges one piece per emotion, stepping tiers with the level', () => {
    expect(upgradeTierForLevel(1)).toBe('shard');
    expect(upgradeTierForLevel(2)).toBe('crystal');
    expect(upgradeTierForLevel(3)).toBe('bead');
    expect(upgradeTierForLevel(4)).toBe('treasure');
    expect(upgradeTierForLevel(5)).toBeNull();

    const run = withFragments({ 'emo.joy.shard': 1, 'emo.angry.shard': 1, 'emo.calm.shard': 1 });
    const status = skillUpgradeStatus(run, 'zhou-quan', 'player.jielitusi');
    expect(status.costs.map((cost) => [cost.name, cost.need, cost.have])).toEqual([
      ['欢欣的残片', 1, 1],
      ['愤怒的残片', 1, 1],
      ['宁静的残片', 1, 1],
    ]);
    expect(status.canUpgrade).toBe(true);
    expect(status.powerMultiplier).toBe(1);
    expect(status.nextPowerMultiplier).toBeCloseTo(1.1, 10);
  });

  it('upgrades to Lv.2, spending one shard of every tagged emotion', () => {
    const run = withFragments({
      'emo.joy.shard': 2,
      'emo.angry.shard': 2,
      'emo.calm.shard': 2,
    });
    const result = upgradeSkill(run, 'zhou-quan', 'player.jielitusi');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.level).toBe(2);
    expect(skillLevelOf(result.run.party[0]!, 'player.jielitusi')).toBe(2);
    expect(result.run.fragments).toEqual({
      'emo.joy.shard': 1,
      'emo.angry.shard': 1,
      'emo.calm.shard': 1,
    });
    // 纯归约：原 run 不被改。
    expect(run.fragments['emo.joy.shard']).toBe(2);
    expect(skillLevelOf(run.party[0]!, 'player.jielitusi')).toBe(1);
  });

  it('refuses when a single tagged fragment is missing and changes nothing', () => {
    const run = withFragments({ 'emo.joy.shard': 1, 'emo.angry.shard': 1 });
    const check = canUpgradeSkill(run, 'zhou-quan', 'player.jielitusi');
    expect(check).toMatchObject({ ok: false, reason: 'not-enough-fragments' });
    expect(upgradeSkill(run, 'zhou-quan', 'player.jielitusi')).toEqual({
      ok: false,
      reason: 'not-enough-fragments',
    });
    expect(skillLevelOf(run.party[0]!, 'player.jielitusi')).toBe(1);
  });

  it('caps at Lv.5 and reports 已满级 afterwards', () => {
    const fragments = {
      'emo.joy.shard': 1, 'emo.angry.shard': 1, 'emo.calm.shard': 1,
      'emo.joy.crystal': 1, 'emo.angry.crystal': 1, 'emo.calm.crystal': 1,
      'emo.joy.bead': 1, 'emo.angry.bead': 1, 'emo.calm.bead': 1,
      'emo.joy.treasure': 1, 'emo.angry.treasure': 1, 'emo.calm.treasure': 1,
    };
    let run = withFragments(fragments);
    for (let level = 2; level <= SKILL_MAX_LEVEL; level += 1) {
      const result = upgradeSkill(run, 'zhou-quan', 'player.jielitusi');
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.level).toBe(level);
      run = result.run;
    }
    expect(skillLevelOf(run.party[0]!, 'player.jielitusi')).toBe(5);
    expect(skillUpgradeStatus(run, 'zhou-quan', 'player.jielitusi')).toMatchObject({
      level: 5,
      canUpgrade: false,
      reason: 'max-level',
      nextPowerMultiplier: null,
    });
    expect(upgradeSkill(run, 'zhou-quan', 'player.jielitusi')).toEqual({ ok: false, reason: 'max-level' });
  });

  it('marks 普通攻击 / unknown characters as not upgradable', () => {
    const run = starterRun();
    expect(skillUpgradeStatus(run, 'zhou-quan', 'player.basic')).toMatchObject({
      upgradable: false,
      canUpgrade: false,
      reason: 'not-upgradable',
      costs: [],
    });
    expect(upgradeSkill(run, 'zhou-quan', 'player.basic')).toEqual({ ok: false, reason: 'not-upgradable' });
    expect(canUpgradeSkill(run, 'nobody', 'player.jielitusi')).toMatchObject({
      ok: false,
      reason: 'unknown-character',
    });
  });

  it('preview run ships enough demo fragments to reach Lv.2 without writing a save', () => {
    const run = previewRun();
    expect(skillLevelOf(run.party[0]!, 'player.jielitusi')).toBe(1);
    for (const emotion of emotionsForSkill('player.jielitusi')) {
      expect(run.fragments[`emo.${emotion}.shard`]).toBeGreaterThanOrEqual(1);
    }
    const result = upgradeSkill(run, 'zhou-quan', 'player.jielitusi');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(skillLevelOf(result.run.party[0]!, 'player.jielitusi')).toBe(2);
  });

  it('carries skill levels into the battle party', () => {
    const run = previewRun();
    const upgraded = upgradeSkill(run, 'zhou-quan', 'player.jielitusi');
    expect(upgraded.ok).toBe(true);
    if (!upgraded.ok) return;
    const [unit] = buildPartyFromRun(upgraded.run);
    expect(unit!.skillLevels?.['player.jielitusi']).toBe(2);
  });
});

/** 手工战斗舞台：玩家在 left、木桩在 center，无闪避/暴击，伤害只看 atk × power。 */
function dummySetup(skillLevels?: Readonly<Record<string, number>>): BattleSetup {
  return {
    id: 'growth-damage',
    title: '伤害测试',
    arena: 'kitchen',
    party: [{
      id: 'zhou-quan',
      name: '周全',
      hp: 100,
      maxHp: 100,
      level: 1,
      atk: 16,
      spd: 14,
      defense: 0,
      dodge: 0,
      crit: 0,
      willMax: 2,
      skills: ['player.basic', 'player.jielitusi'],
      slot: 'left',
      ...(skillLevels ? { skillLevels } : {}),
    }],
    enemies: [{
      id: 'dummy',
      name: '木桩',
      hp: 500,
      maxHp: 500,
      atk: 0,
      spd: 0,
      defense: 0,
      dodge: 0,
      crit: 0,
      skills: ['cook.sweep'],
      art: 'cook',
      slot: 'center',
      behavior: 'stationary',
    }],
    initiative: 'party',
    intro: { badge: '', title: '', target: '', lines: [], ruleText: '' },
    victory: { text: '胜', lines: [] },
    defeat: { text: '败', lines: [] },
  };
}

function jieliDamage(skillLevels?: Readonly<Record<string, number>>): number {
  const setup = dummySetup(skillLevels);
  const state = startNextTurn(createBattle(setup, 1), setup).state;
  expect(state.activeId).toBe('zhou-quan');
  const result = applyBattleAction(
    state,
    { kind: 'attack', skillId: 'player.jielitusi', targetId: 'dummy' },
    setup,
  );
  const attack = result.events.find((event) => event.kind === 'attack');
  if (!attack || !('amount' in attack)) throw new Error('没有攻击事件');
  return attack.amount;
}

describe('skill level damage', () => {
  it('Lv.1 deals the plain skill power damage (16 × 1.0)', () => {
    expect(jieliDamage()).toBe(16);
    expect(jieliDamage({ 'player.jielitusi': 1 })).toBe(16);
  });

  it('Lv.2 multiplies the player skill power by 1.1 (16 × 1.1 → 18)', () => {
    expect(jieliDamage({ 'player.jielitusi': 2 })).toBe(18);
  });

  it('Lv.5 multiplies the player skill power by 1.4 (16 × 1.4 → 22)', () => {
    expect(jieliDamage({ 'player.jielitusi': 5 })).toBe(22);
  });

  it('does not change enemy skill damage (no skillLevels on enemies)', () => {
    const setup = dummySetup({ 'player.jielitusi': 5 });
    const state = startNextTurn(createBattle(setup, 1), setup).state;
    const enemy = state.enemies[0]!;
    expect(enemy.skillLevels).toBeUndefined();
    // 敌人招式仍按原始 power 结算：atk 0 时只保底 1 点，等级不会把它放大。
    const result = applyBattleAction(state, { kind: 'enemy-act' }, setup);
    const enemyHit = result.events.find((event) => event.kind === 'enemy-skill');
    if (enemyHit && 'amount' in enemyHit && enemyHit.hit) expect(enemyHit.amount).toBe(1);
  });
});