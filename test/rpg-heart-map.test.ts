import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  HEART_BRANCHES,
  HEART_NODE_COUNT,
  HEART_NODES,
  HEART_UNLOCK_REASON_TEXT,
  POFU_SKILL_ID,
  POFU_SKILL_NAME,
  canUnlockHeartNode,
  heartBranchSummaries,
  heartGrantedSkills,
  heartMaxHp,
  heartNode,
  heartNodeStatus,
  heartNodeStatusOf,
  heartStatsBonus,
  sanitizeHeartNodes,
  unlockHeartNode,
} from '../src/rpg/heart-map';
import {
  effectiveSkillIds,
  maxHpForCharacter,
  normalizeRunState,
  previewRun,
  settleBattle,
  starterRun,
  statsForRun,
  totalCrit,
  type RunStateV1,
} from '../src/rpg/run-state';
import { statsForLevel } from '../src/rpg/level';
import { ATTRIBUTE_LABELS, ATTRIBUTE_ORDER } from '../src/rpg/attributes';
import { FRAGMENT_TIER_ORDER, VIRTUE_FRAGMENT_KINDS, fragmentId } from '../src/rpg/fragments';
import { PLAYER_SKILL_BASIC, PLAYER_SKILL_POFU, SKILLS } from '../src/battle/data/skills';
import { buildPartyFromRun } from '../src/battle/data/party';
import { playerStrikeTrack } from '../src/battle/core/player-form';
import { battleSkillCard } from '../src/ui/battle-skill-card';
import { heartBonusLine, heartRows, skillIdsFor, skillRows } from '../src/ui/rpg-menu-model';
import { FieldBag } from '../src/app/field-bag';

const ZHOU = 'zhou-quan';

/** 全部 28 件品格碎片各给 `count` 枚的周目（心图单测的通用起点）。 */
function virtueRun(count = 2): RunStateV1 {
  const fragments: Record<string, number> = {};
  for (const kind of VIRTUE_FRAGMENT_KINDS) {
    for (const tier of FRAGMENT_TIER_ORDER) fragments[fragmentId('virtue', kind.key, tier)] = count;
  }
  return { ...starterRun(), fragments };
}

/** 按 `HEART_BRANCHES` 的顺序把某分支点到 `tier`（含）。 */
function unlockUpTo(run: RunStateV1, virtue: string, tier: string): RunStateV1 {
  let next = run;
  for (const node of HEART_BRANCHES.find((branch) => branch.virtue === virtue)!.nodes) {
    const result = unlockHeartNode(next, ZHOU, node.id);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.reason);
    next = result.run;
    if (node.tier === tier) break;
  }
  return next;
}

describe('心图：节点表（DESIGN-GROWTH §6.1）', () => {
  it('7 条分支 × 4 节点，id 是 heart.<virtue>.<tier>', () => {
    expect(HEART_BRANCHES).toHaveLength(7);
    expect(HEART_NODES).toHaveLength(HEART_NODE_COUNT);
    expect(HEART_NODE_COUNT).toBe(28);
    for (const branch of HEART_BRANCHES) {
      expect(branch.nodes).toHaveLength(4);
      for (const node of branch.nodes) {
        expect(node.id).toBe(`heart.${branch.virtue}.${node.tier}`);
      }
      expect(branch.nodes.map((node) => node.tier)).toEqual([...FRAGMENT_TIER_ORDER]);
    }
    expect(new Set(HEART_NODES.map((node) => node.id)).size).toBe(28);
  });

  it('分支顺序与属性对应严格按设计表', () => {
    expect(HEART_BRANCHES.map((branch) => [branch.name, branch.attribute])).toEqual([
      ['仁义', 'hp'],
      ['勇敢', 'atk'],
      ['忠诚', 'defense'],
      ['谦逊', 'dodge'],
      ['理性', 'crit'],
      ['勤奋', 'spd'],
      ['节制', 'willpower'],
    ]);
  });

  it('每节点加成严格按设计表', () => {
    const table: Readonly<Record<string, readonly number[]>> = {
      kind: [10, 20, 30, 40],
      brave: [1, 1, 2, 2],
      loyal: [1, 1, 2, 2],
      humble: [1, 2, 2, 3],
      reason: [2, 3, 5, 8],
      diligent: [1, 1, 1, 2],
      temper: [1, 1, 1, 1],
    };
    for (const branch of HEART_BRANCHES) {
      expect(branch.nodes.map((node) => node.bonus)).toEqual(table[branch.virtue]);
    }
  });

  it('前置是同一分支的前一节点，首节点无前置；消耗是 virtue.<key>.<tier>', () => {
    for (const branch of HEART_BRANCHES) {
      branch.nodes.forEach((node, index) => {
        expect(node.requires).toBe(index === 0 ? null : branch.nodes[index - 1]!.id);
        expect(node.fragmentId).toBe(`virtue.${branch.virtue}.${node.tier}`);
      });
    }
  });

  it('勇敢 · 瑰宝解禁破釜突刺，其余节点不解禁技能', () => {
    const grants = HEART_NODES.filter((node) => node.grantedSkillId !== null);
    expect(grants.map((node) => node.id)).toEqual(['heart.brave.treasure']);
    expect(grants[0]).toMatchObject({
      grantedSkillId: POFU_SKILL_ID,
      grantedSkillName: POFU_SKILL_NAME,
    });
    // 技能名与战斗技能表一致（两处表不许各写一份不同的中文名）。
    expect(SKILLS[PLAYER_SKILL_POFU]!.name).toBe(POFU_SKILL_NAME);
  });
});

describe('心图：前置 / 消耗 / 三态', () => {
  it('首节点可点亮，后面的节点在点亮前是未解锁', () => {
    expect(heartNodeStatus([], 'heart.kind.shard')).toBe('available');
    expect(heartNodeStatus([], 'heart.kind.crystal')).toBe('locked');
    expect(heartNodeStatus(['heart.kind.shard'], 'heart.kind.crystal')).toBe('available');
    expect(heartNodeStatus(['heart.kind.shard'], 'heart.kind.shard')).toBe('unlocked');
    expect(heartNodeStatus([], 'nope')).toBe('locked');
  });

  it('点亮扣 1 枚对应档位的品格碎片，并写进 heartNodes', () => {
    const run = virtueRun(3);
    const result = unlockHeartNode(run, ZHOU, 'heart.kind.shard');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.run.fragments['virtue.kind.shard']).toBe(2);
    expect(result.run.party[0]!.heartNodes).toEqual(['heart.kind.shard']);
    // 其它碎片与其它角色字段都不动。
    expect(result.run.fragments['virtue.brave.shard']).toBe(3);
    expect(result.run.party[0]!.level).toBe(1);
  });

  it('前置没点亮 / 碎片不足 / 已点亮都会给出准确原因', () => {
    const empty = starterRun();
    const locked = unlockHeartNode(empty, ZHOU, 'heart.kind.crystal');
    expect(locked).toEqual({ ok: false, reason: 'missing-prerequisite' });
    expect(HEART_UNLOCK_REASON_TEXT['missing-prerequisite']).toContain('前一节点');

    const broke = unlockHeartNode(empty, ZHOU, 'heart.kind.shard');
    expect(broke).toEqual({ ok: false, reason: 'not-enough-fragments' });

    const noCharacter = unlockHeartNode(empty, 'nobody', 'heart.kind.shard');
    expect(noCharacter).toEqual({ ok: false, reason: 'unknown-character' });
    const noNode = unlockHeartNode(empty, ZHOU, 'heart.nope.shard');
    expect(noNode).toEqual({ ok: false, reason: 'unknown-node' });
  });

  it('心图节点不可重复点亮，重复点不再扣碎片', () => {
    const once = unlockHeartNode(virtueRun(), ZHOU, 'heart.kind.shard');
    expect(once.ok).toBe(true);
    if (!once.ok) return;
    const twice = unlockHeartNode(once.run, ZHOU, 'heart.kind.shard');
    expect(twice).toEqual({ ok: false, reason: 'already-unlocked' });
    expect(once.run.fragments['virtue.kind.shard']).toBe(1);
  });

  it('节点状态带上持有/需要与不可点原因（菜单直接显示）', () => {
    const run = virtueRun(1);
    const status = heartNodeStatusOf(run, ZHOU, 'heart.brave.treasure');
    expect(status).toMatchObject({
      state: 'locked',
      unlocked: false,
      canUnlock: false,
      reason: 'missing-prerequisite',
      fragmentName: '勇敢的瑰宝',
      have: 1,
      need: 1,
      attribute: 'atk',
      attributeName: '攻击',
      bonus: 2,
    });
    expect(canUnlockHeartNode(run, ZHOU, 'heart.brave.shard')).toMatchObject({ ok: true });
  });

  it('分支不互斥：28 个节点可以全部点满', () => {
    let run = virtueRun(1);
    for (const node of HEART_NODES) {
      const result = unlockHeartNode(run, ZHOU, node.id);
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error(`${node.id}: ${result.reason}`);
      run = result.run;
    }
    expect(run.party[0]!.heartNodes).toHaveLength(28);
    expect(Object.keys(run.fragments)).toHaveLength(0);
    expect(heartStatsBonus(run.party[0]!.heartNodes)).toEqual({
      hp: 100,
      atk: 6,
      defense: 6,
      dodge: 8,
      crit: 18,
      spd: 5,
      willpower: 4,
    });
    // 再点一次任何节点都失败（没有碎片也没前置）。
    expect(unlockHeartNode(run, ZHOU, 'heart.temper.treasure')).toEqual({
      ok: false,
      reason: 'already-unlocked',
    });
  });
});

describe('心图：加成', () => {
  it('属性总加成按节点累加，同一节点重复出现只算一次', () => {
    const nodes = ['heart.kind.shard', 'heart.kind.crystal', 'heart.reason.shard'];
    expect(heartStatsBonus(nodes)).toEqual({ hp: 30, crit: 2 });
    expect(heartStatsBonus([...nodes, 'heart.kind.shard', 'heart.kind.crystal'])).toEqual({
      hp: 30,
      crit: 2,
    });
    expect(heartStatsBonus([])).toEqual({});
    expect(heartStatsBonus(null)).toEqual({});
  });

  it('statsForRun = 等级基础 + 心图加成（战斗队伍 / 角色页同一份）', () => {
    const run = unlockUpTo(virtueRun(), 'kind', 'treasure');
    const character = run.party[0]!;
    const base = statsForLevel(character.level);
    expect(statsForRun(run, character)).toEqual({
      ...base,
      hp: base.hp + 100,
    });
    expect(maxHpForCharacter(run, character)).toBe(base.hp + 100);

    const brave = unlockUpTo(virtueRun(), 'brave', 'treasure');
    const hero = brave.party[0]!;
    expect(statsForRun(brave, hero).atk).toBe(16 + 6);
  });

  it('totalCrit 含心图暴击（理性分支），仍叠加活跃 buff 暴击', () => {
    const run = unlockUpTo(virtueRun(), 'reason', 'treasure');
    expect(statsForRun(run, run.party[0]!).crit).toBe(10 + 18);
    expect(totalCrit(run)).toBe(10 + 18);
    const buffed: RunStateV1 = {
      ...run,
      activeBuffs: [{ id: 'b1', itemId: 'spicy', name: '乃龙辣条', critBonus: 3, battlesLeft: 2 }],
    };
    expect(totalCrit(buffed)).toBe(10 + 18 + 3);
  });

  it('生命节点点亮时当前生命同步 +同值，且不超过新上限', () => {
    const base = starterRun();
    const first = unlockHeartNode({ ...base, fragments: virtueRun().fragments }, ZHOU, 'heart.kind.shard');
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.hpGained).toBe(10);
    expect(first.run.party[0]!.hp).toBe(base.party[0]!.hp + 10);
    expect(first.run.party[0]!.hp).toBe(maxHpForCharacter(first.run, first.run.party[0]!));

    // 已受伤时只加差值，不顺手回满。
    const hurt: RunStateV1 = {
      ...base,
      fragments: virtueRun().fragments,
      party: [{ ...base.party[0]!, hp: 40 }],
    };
    const healed = unlockHeartNode(hurt, ZHOU, 'heart.kind.shard');
    expect(healed.ok).toBe(true);
    if (!healed.ok) return;
    expect(healed.run.party[0]!.hp).toBe(50);

    // 非生命节点不动当前生命。
    const brave = unlockHeartNode(virtueRun(), ZHOU, 'heart.brave.shard');
    expect(brave.ok).toBe(true);
    if (!brave.ok) return;
    expect(brave.run.party[0]!.hp).toBe(base.party[0]!.hp);
    expect(brave.hpGained).toBe(0);
  });

  it('heartMaxHp / 分支汇总给 UI 的是同一份数', () => {
    const run = unlockUpTo(virtueRun(), 'kind', 'crystal');
    const nodes = run.party[0]!.heartNodes;
    expect(heartMaxHp(1, nodes)).toBe(130);
    const summaries = heartBranchSummaries(nodes);
    expect(summaries).toHaveLength(7);
    expect(summaries[0]).toMatchObject({
      unlocked: 2,
      total: 4,
      bonus: 30,
      nextNodeId: 'heart.kind.bead',
      nextFragmentId: 'virtue.kind.bead',
    });
    expect(summaries[1]).toMatchObject({ unlocked: 0, bonus: 0, nextNodeId: 'heart.brave.shard' });
  });
});

describe('心图：存档兼容 / 预览', () => {
  it('旧档缺 heartNodes 时按空数组补默认', () => {
    const legacy = {
      version: 1 as const,
      party: [{ id: ZHOU, level: 2, exp: 3, hp: 50, skillIds: [PLAYER_SKILL_BASIC] }],
      inventory: { phone: 1 },
      flags: {},
      activeBuffs: [],
    };
    const run = normalizeRunState(legacy);
    expect(run).not.toBeNull();
    expect(run!.party[0]!.heartNodes).toEqual([]);
    expect(statsForRun(run!, run!.party[0]!)).toEqual(statsForLevel(2));
  });

  it('坏档丢弃未知 id / 重复 / 断链节点，并保持合法顺序', () => {
    expect(
      sanitizeHeartNodes([
        'heart.brave.bead',
        'nope',
        'heart.kind.crystal',
        'heart.kind.shard',
        'heart.kind.shard',
        42,
        null,
      ]),
    ).toEqual(['heart.kind.shard', 'heart.kind.crystal']);
    expect(sanitizeHeartNodes('heart.kind.shard')).toEqual([]);
    expect(sanitizeHeartNodes(undefined)).toEqual([]);
  });

  it('读档时 hp 按心图后的上限夹取，不被基础上限压低', () => {
    const base = starterRun();
    const run = normalizeRunState({
      ...base,
      party: [{
        ...base.party[0]!,
        hp: 125,
        heartNodes: ['heart.kind.shard', 'heart.kind.crystal'],
      }],
    });
    expect(run!.party[0]!.heartNodes).toEqual(['heart.kind.shard', 'heart.kind.crystal']);
    // 基础上限 100 + 30 = 130：125 不该被夹回 100。
    expect(run!.party[0]!.hp).toBe(125);
    expect(maxHpForCharacter(run!, run!.party[0]!)).toBe(130);

    const over = normalizeRunState({
      ...base,
      party: [{
        ...base.party[0]!,
        hp: 999,
        heartNodes: ['heart.kind.shard', 'heart.kind.crystal'],
      }],
    });
    expect(over!.party[0]!.hp).toBe(130);
  });

  it('预览带 7 种品格 × 4 档演示碎片，且保留任务 1 的情绪碎片', () => {
    const run = previewRun();
    for (const kind of VIRTUE_FRAGMENT_KINDS) {
      for (const tier of FRAGMENT_TIER_ORDER) {
        expect(run.fragments[fragmentId('virtue', kind.key, tier)]).toBe(2);
      }
    }
    expect(run.fragments['emo.joy.shard']).toBe(2);
    expect(run.fragments['emo.angry.crystal']).toBe(2);
    expect(run.party[0]!.heartNodes).toEqual([]);
  });
});

describe('心图：技能解禁与战斗接入', () => {
  it('破釜突刺数据按设计表，且没有情绪标签（不可升级）', () => {
    const pofu = SKILLS[PLAYER_SKILL_POFU]!;
    expect(pofu).toMatchObject({
      name: '破釜突刺',
      power: 1.25,
      willCost: 2,
      positional: true,
      backstabMultiplier: 1.5,
      backstabDefensePierce: 0.5,
      postHitMove: 'near-target',
      hit: 'single-front',
    });
    expect(pofu.emotions ?? []).toEqual([]);
    expect(battleSkillCard(PLAYER_SKILL_POFU, 1)).toMatchObject({
      disabled: true,
      badge: '◆ 意志 2 · 还缺 1 点',
      traits: '单体 · 相邻 · 位移',
    });
    expect(battleSkillCard(PLAYER_SKILL_POFU, 2).disabled).toBe(false);
  });

  it('勇敢 · 瑰宝点亮后 heartGrantedSkills / effectiveSkillIds 都含 player.pofu', () => {
    const run = unlockUpTo(virtueRun(), 'brave', 'treasure');
    const nodes = run.party[0]!.heartNodes;
    expect(heartGrantedSkills(nodes)).toEqual([PLAYER_SKILL_POFU]);
    expect(effectiveSkillIds(run.party[0]!)).toEqual([
      PLAYER_SKILL_BASIC,
      'player.jielitusi',
      PLAYER_SKILL_POFU,
    ]);
    // 没点满之前不解禁。
    expect(heartGrantedSkills(['heart.brave.shard'])).toEqual([]);
    expect(heartGrantedSkills([])).toEqual([]);
  });

  it('心图属性与心图技能真的进入战斗队伍（buildPartyFromRun）', () => {
    let run = unlockUpTo(virtueRun(), 'brave', 'treasure');
    run = unlockUpTo(run, 'kind', 'treasure');
    run = unlockUpTo(run, 'reason', 'treasure');
    const [unit] = buildPartyFromRun(run, { slot: 'left' });
    expect(unit).toMatchObject({
      maxHp: 200,
      hp: 200,
      atk: 22,
      crit: 28,
      level: 1,
    });
    expect(unit!.skills).toEqual([PLAYER_SKILL_BASIC, 'player.jielitusi', PLAYER_SKILL_POFU]);
    // 心图技能默认 Lv.1：skillLevels 里没有条目。
    expect(unit!.skillLevels?.[PLAYER_SKILL_POFU]).toBeUndefined();
  });

  it('菜单技能页与心图页都认心图技能 / 节点', () => {
    const run = unlockUpTo(virtueRun(), 'brave', 'treasure');
    const hero = run.party[0]!;
    expect(skillIdsFor(run, hero)).toContain(PLAYER_SKILL_POFU);
    const row = skillRows(run, hero).find((entry) => entry.id === PLAYER_SKILL_POFU)!;
    expect(row).toMatchObject({
      name: '破釜突刺',
      level: 1,
      upgradable: false,
      canUpgrade: false,
      reason: '不可升级',
      emissionText: '情绪 · 无（不可升级）',
    });
    const rows = heartRows(run, ZHOU);
    expect(rows.map((entry) => entry.name)).toEqual([
      '仁义', '勇敢', '忠诚', '谦逊', '理性', '勤奋', '节制',
    ]);
    const brave = rows.find((entry) => entry.virtue === 'brave')!;
    expect(brave).toMatchObject({ bonusText: '攻击 +6', unlocked: 4, progressText: '4/4' });
    expect(brave.nodes[0]).toMatchObject({
      tierName: '残片',
      bonusText: '+1',
      fragmentName: '勇敢的残片',
      have: 1,
      need: 1,
      unlocked: true,
      statusText: '已点亮',
    });
    expect(brave.nodes[3]).toMatchObject({ grantSkillName: '破釜突刺', bonusText: '+2' });
    const kind = rows.find((entry) => entry.virtue === 'kind')!;
    expect(kind.nodes[0]).toMatchObject({ unlocked: false, statusText: '可点亮', have: 2 });
    // 碎片不够时状态直接写「碎片不足」，菜单不需要自己再判一次库存。
    const broke = { ...run, fragments: { ...run.fragments, 'virtue.kind.shard': 0 } };
    expect(
      heartRows(broke, ZHOU).find((entry) => entry.virtue === 'kind')!.nodes[0],
    ).toMatchObject({ statusText: '碎片不足', unlocked: false, have: 0 });
    expect(heartBonusLine(run, ZHOU)).toBe('心图加成 · 攻击 +6');
  });

  it('破釜突刺复用解离突刺的冲刺帧动画', () => {
    expect(playerStrikeTrack('dagger', PLAYER_SKILL_POFU)).toBe('dagger-dissolve');
    expect(playerStrikeTrack('dagger', PLAYER_SKILL_BASIC)).toBe('dagger-jab');
    expect(playerStrikeTrack('bare', PLAYER_SKILL_POFU)).toBe('bare-thrust');
  });

  it('战斗结算用有效生命上限（胜利/战败都不按基础上限回血）', () => {
    const base = unlockUpTo(virtueRun(), 'kind', 'treasure');
    const run: RunStateV1 = { ...base, party: [{ ...base.party[0]!, hp: 60 }] };
    const won = settleBattle(run, {
      victory: true,
      party: [{ id: ZHOU, hp: 60 }],
      enemies: [{ level: 1, exp: 0 }],
      itemsUsed: {},
    });
    expect(won.run.party[0]!.hp).toBe(60);
    expect(maxHpForCharacter(won.run, won.run.party[0]!)).toBe(200);
    expect(won.hpAfter).toBe(60);

    const lost = settleBattle(
      { ...base, party: [{ ...base.party[0]!, hp: 0 }] },
      {
        victory: false,
        party: [{ id: ZHOU, hp: 0 }],
        enemies: [{ level: 1, exp: 0 }],
        itemsUsed: {},
      },
    );
    // 战败回满 = 心图后的 200，不是基础上限 100。
    expect(lost.run.party[0]!.hp).toBe(200);
    expect(lost.hpAfter).toBe(200);
  });

  it('心图节点在 heartNode() 里可查，未知返回 null', () => {
    expect(heartNode('heart.temper.bead')).toMatchObject({
      virtueName: '节制',
      tierName: '凝珠',
      attribute: 'willpower',
      bonus: 1,
    });
    expect(heartNode('heart.nope.bead')).toBeNull();
  });
});
describe('心图：菜单接线 / 预览样本', () => {
  const MENU = readFileSync('src/ui/rpg-menu.ts', 'utf8');
  const GAME_MENU = readFileSync('src/ui/game-menu.ts', 'utf8');
  const DORM = readFileSync('src/scenes/ch01-dorm-scene.ts', 'utf8');
  const KITCHEN = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));

  it('页签是 角色 / 技能 / 心图 / 物品，根菜单有心图入口', () => {
    expect(MENU).toContain("export type RpgTab = 'character' | 'skills' | 'heart' | 'items'");
    for (const label of ["Button('角色'", "Button('技能'", "Button('心图'", "Button('物品'"]) {
      expect(MENU).toContain(label);
    }
    expect(GAME_MENU).toContain("iconButton('心图'");
    expect(GAME_MENU).toContain("heart: '心图'");
    expect(GAME_MENU).toContain("go('heart')");
  });

  it('战斗 / 金殿只读：allowHeartUnlock 未开时按钮禁用并写明原因', () => {
    expect(MENU).toContain('战斗中只读 · 回探索或准备阶段才能点亮');
    expect(MENU).toContain('disabled: () => !model.allowHeartUnlock');
    // 探索场景沿用技能升级同一道门（寝室：手机到手 / prep；御膳房：探索）。
    expect(DORM).toContain('allowHeartUnlock');
    expect(DORM).toContain('onUnlockHeartNode');
    expect(KITCHEN).toContain('allowHeartUnlock: true');
    expect(KITCHEN).toContain('onUnlockHeartNode');
  });

  it('FieldBag 预览路径只改内存样本，不落盘', () => {
    const bag = new FieldBag(true);
    const before = bag.read();
    const result = bag.unlockHeartNode(ZHOU, 'heart.kind.shard');
    expect(result.ok).toBe(true);
    expect(result.message).toContain('仁义 · 残片');
    const after = bag.read();
    expect(after.party[0]!.heartNodes).toEqual(['heart.kind.shard']);
    expect(after.party[0]!.hp).toBe(before.party[0]!.hp + 10);
    expect(after.fragments['virtue.kind.shard']).toBe(1);
    expect(result.run).toBe(after);
  });
});

describe('心图：属性中文名只有一份真值（ATTRIBUTE_LABELS）', () => {
  it('7 条分支 / 28 个节点的 attributeName 与 ATTRIBUTE_LABELS 逐项一致', () => {
    for (const branch of HEART_BRANCHES) {
      expect(branch.attributeName).toBe(ATTRIBUTE_LABELS[branch.attribute]);
      for (const node of branch.nodes) {
        expect(node.attributeName).toBe(ATTRIBUTE_LABELS[node.attribute]);
      }
    }
    // 边界：未知节点的兜底文案也走同一张表，不是硬编码的第二个字符串。
    expect(heartNodeStatusOf(starterRun(), ZHOU, 'heart.nope.shard').attributeName).toBe(
      ATTRIBUTE_LABELS.hp,
    );
  });

  it('心图正好覆盖 7 个属性键，且每个键都有非空中文名', () => {
    expect(new Set(HEART_NODES.map((node) => node.attribute))).toEqual(new Set(ATTRIBUTE_ORDER));
    for (const branch of HEART_BRANCHES) {
      expect(ATTRIBUTE_ORDER).toContain(branch.attribute);
      expect(branch.attributeName.trim().length).toBeGreaterThan(0);
    }
  });
});
