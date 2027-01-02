import type {
  BattleSetup,
  BattleState,
  BattleUnit,
  EnemyIntent,
  SkillDef,
  SlotId,
} from '../types';
import {
  JIANGFEI_FENGXIU_SKILL,
  JIANGFEI_YIZHI_SKILL,
  resolveSkill,
} from '../data/skills';
import { skillIdsForEnemyUnit, skillsForEnemyUnit } from './enemy-skills';
import { effectiveCrit, unitHasStatusFromSkill } from './status-effects';
import {
  adjacentSlotsOf,
  CORNER_SLOTS,
  facingFromPoints,
  formatSlots,
  hitPointsFor,
  isAdjacentSlot,
  KUNNING_REDIRECT_PRIORITY,
  MIDDLE_SEVEN_SLOTS,
  pointDistance,
  shortestStepToward,
  slotLabel,
  facingLabel,
} from './slots';

/**
 * 怪物 AI（纯函数，确定性）。
 *
 * 规则见 `docs/DESIGN-BATTLE.md` §5：
 * 1. 目标 = 最近的玩家角色（BFS 步数）；平局取 HP 低者 → id 字典序。
 * 2. 目标相邻：按 single-front → front-arc → all-slots 选冷却好的技能；
 *    瞄准确切目标点位，执行时免费转身。
 * 3. 目标不相邻：AOE 冷却好 → AOE；否则 chaser 沿 11 点图走一步缩短距离
 *    （避开占位）；无路可走 → **返回 null（本动等待）**，绝不瞄无人点位空放。
 * 4. stationary 默认守点不移动；但「连着没出手」（`turnsSinceAttack > 0`）时必须
 *    放弃守点走一步——否则玩家站在够不着的点位一直防御就是无限僵局。被占位堵死
 *    时仍然等待。
 *
 * 意图不上屏；执行时 `applyEnemyAction` 会按当前站位重新计划，避免玩家移动后
 * 打向旧点位。这里返回的 intent 只是计划/调试，不是锁死目标。
 */
export function planEnemyIntents(
  state: BattleState,
  setup: BattleSetup,
): Record<string, EnemyIntent> {
  const intents: Record<string, EnemyIntent> = {};
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) continue;
    const intent = planEnemyIntent(state, setup, enemy.id);
    if (intent) intents[enemy.id] = intent;
  }
  return intents;
}

export function planEnemyIntent(
  state: BattleState,
  setup: BattleSetup,
  enemyId: string,
): EnemyIntent | null {
  const enemy = state.enemies.find((unit) => unit.id === enemyId);
  if (!enemy || enemy.hp <= 0) return null;
  const target = nearestPartyTarget(state, enemy);
  if (!target) return null;

  const setupEnemy = setupEnemyById(setup, enemyId);
  const skills = skillsForEnemyUnit(setup, enemy);
  // 蒋妃 Boss（坤宁宫）：专属行动逻辑（爱妃懿旨 / 凤袖斥退 / 端坐等待），永不移动。
  if (isKunningBossUnit(enemy)) {
    return planBossIntent(state, setup, enemy, skills, target);
  }
  const ready = (skill: SkillDef): boolean => (enemy.cooldowns[skill.id] ?? 0) <= 0;
  // 伤害招：只从 attack 类型（省略 kind 的旧数据同义）里按命中形状挑；被动不参与选招。
  const attacks = skills.filter((skill) => (skill.kind ?? 'attack') === 'attack');
  // 带 debuff 的攻击技能：目标已带该状态时本轮不施放（不对同一目标重复挂）。
  const attackUsable = (skill: SkillDef): boolean =>
    ready(skill) && !unitHasStatusFromSkill(target, skill);
  const single = attacks.find((skill) => skill.hit === 'single-front' && attackUsable(skill));
  const arc = attacks.find((skill) => skill.hit === 'front-arc' && attackUsable(skill));
  const aoe = attacks.find((skill) => skill.hit === 'all-slots' && attackUsable(skill));
  const buff = skills.find((skill) => skill.kind === 'buff' && ready(skill));
  const buffTarget = buff ? pickBuffTarget(state, enemy, buff) : null;

  const adjacent = isAdjacentSlot(enemy.slot, target.slot);

  if (adjacent) {
    // SkillHit 只有上面三种；ready 即必然已被 single/arc/aoe 之一命中。
    // 精英先挥双锯、冷却间隙突锯。其余追击者仍保持单点优先。
    const chosen = setup.extraction?.eliteId === enemy.id ? arc ?? single : single ?? arc ?? aoe;
    if (chosen) return skillIntent(chosen, enemy, target, target.slot);
    // 没有可出的伤害招：有辅助技能且目标合法就放，否则等一拍。
    if (buff && buffTarget) return buffIntent(buff, enemy, buffTarget);
    // 所有招式都在冷却：宁可等一拍，也不能放冷却中的招式（冷却会被 execute 绕过）。
    return null;
  }

  // 不相邻：AOE 是唯一能打到远处的招式。
  if (aoe) return skillIntent(aoe, enemy, target, target.slot);
  if (buff && buffTarget) return buffIntent(buff, enemy, buffTarget);

  const behavior = setupEnemy?.behavior ?? enemy.behavior ?? 'chaser';
  // 站桩怪只「守一拍」：够不着就空等一次；之后必须放弃守点朝目标走。
  // 不这样的话，玩家站在它够不着的点位一直防御，战斗就永远不推进（2026-11-29 实测）。
  // 注意「走一步」也不算出手（`turnsSinceAttack` 继续累加），所以它会连着走，直到打到人。
  if (behavior === 'chaser' || enemy.turnsSinceAttack > 0) {
    const blocked = occupiedPoints(state);
    blocked.delete(enemy.slot);
    const step = shortestStepToward(enemy.slot, target.slot, blocked);
    if (step) return moveIntent(enemy, target, step);
  }

  // 够不着、没有 AOE、也没有可走的追击步：本动等待，绝不空放。
  return null;
}

/**
 * 是不是蒋妃 Boss（坤宁宫）单位：`art === 'jiangfei'` 或 `codexId === 'jiangfei'`。
 * 蒋妃永远不移动，也不走通用 stationary 的「守一拍后追人」兜底。
 */
export function isKunningBossUnit(unit: {
  readonly art?: string | null;
  readonly codexId?: string | null;
}): boolean {
  return unit.art === 'jiangfei' || unit.codexId === 'jiangfei';
}

/**
 * 「爱妃懿旨」召唤落点：先蒋妃的相邻空位（`ADJACENT` 固定顺序，即 `SLOT_ORDER` 下标序），
 * 优先序与 `KUNNING_REDIRECT_PRIORITY` 同源：先中间七点（蒋妃在 `right` 时为
 * `upperRight → center → lowerRight`），再相邻角点（`upperFarRight → lowerFarRight`），
 * 最后补其余中间七点与角点空位；不把召唤物优先生进死角罚站。无空位返回 null。
 * AI 判定与执行分支共用这一份，保证意图/落点一致。
 */
export function pickBossSummonSlot(
  state: Pick<BattleState, 'party' | 'enemies'>,
  bossSlot: SlotId,
): SlotId | null {
  const taken = new Set(
    [...state.party, ...state.enemies].filter((unit) => unit.hp > 0).map((unit) => unit.slot),
  );
  const adjacent = new Set(adjacentSlotsOf(bossSlot));
  const priority: SlotId[] = [];
  for (const slot of KUNNING_REDIRECT_PRIORITY) {
    if (adjacent.has(slot)) priority.push(slot);
  }
  for (const slot of MIDDLE_SEVEN_SLOTS) {
    if (!adjacent.has(slot)) priority.push(slot);
  }
  for (const slot of CORNER_SLOTS) {
    if (!priority.includes(slot)) priority.push(slot);
  }
  for (const slot of priority) {
    if (!taken.has(slot)) return slot;
  }
  return null;
}

/**
 * 蒋妃 Boss 行动：存活敌方（含蒋妃）< summonThreshold 且召唤冷却好且有空位 → 召唤；
 * 否则只要玩家与蒋妃相邻且凤袖斥退冷却好（含人数不足、召唤冷却未好时的贴身自卫）→ 凤袖斥退；
 * 玩家不相邻且无法召唤时端坐等待（null → 执行分支等待，蒋妃永不移动）。
 */
function planBossIntent(
  state: BattleState,
  setup: BattleSetup,
  enemy: BattleUnit,
  skills: readonly SkillDef[],
  target: BattleUnit,
): EnemyIntent | null {
  const rules = setup.bossRules;
  const threshold = rules?.summonThreshold ?? 3;
  const living = state.enemies.filter((unit) => unit.hp > 0);
  const summonSkillId = rules?.summonSkillId ?? JIANGFEI_YIZHI_SKILL;
  const summonSkill = skills.find((skill) => skill.id === summonSkillId);
  if (
    living.length < threshold &&
    summonSkill !== undefined &&
    (enemy.cooldowns[summonSkill.id] ?? 0) <= 0 &&
    pickBossSummonSlot(state, enemy.slot) !== null
  ) {
    return {
      kind: 'summon',
      skillId: summonSkill.id,
      skillName: summonSkill.name,
      text: `${summonSkill.name} · 召唤援手`,
    };
  }
  if (
    isAdjacentSlot(enemy.slot, target.slot)
  ) {
    const fengxiu = skills.find(
      (skill) => skill.id === JIANGFEI_FENGXIU_SKILL && (skill.kind ?? 'attack') === 'attack',
    );
    if (fengxiu && (enemy.cooldowns[fengxiu.id] ?? 0) <= 0) {
      return skillIntent(fengxiu, enemy, target, target.slot);
    }
  }
  return null;
}

/**
 * 剧本指定招式（`BattleAction.forceSkillId`）：不看距离/冷却，直接以当前目标为瞄准点。
 *
 * 只服务教程节拍（第一场「首次移动/首次防御」的矿工回手必须真打到人）。
 * 招式不在该敌人的 `skills` 里 → 返回 null，调用方回落正常 AI。
 */
export function planScriptedSkillIntent(
  state: BattleState,
  setup: BattleSetup,
  enemyId: string,
  skillId: string,
): EnemyIntent | null {
  const enemy = state.enemies.find((unit) => unit.id === enemyId);
  if (!enemy || enemy.hp <= 0) return null;
  if (!skillIdsForEnemyUnit(setup, enemy).includes(skillId)) return null;
  const target = nearestPartyTarget(state, enemy);
  if (!target) return null;
  return skillIntent(resolveSkill(skillId), enemy, target, target.slot);
}

/**
 * 按实例 id 取敌方静态配置；援军从 `reserve` 入场后仍要能查到自己的技能与行为。
 * 不能只查 `setup.enemies`，否则增援在场上永远没有可用招式（相邻也会一直空等）。
 */
function setupEnemyById(setup: BattleSetup, enemyId: string) {
  return setup.enemies.find((candidate) => candidate.id === enemyId)
    ?? setup.reserve?.find((candidate) => candidate.id === enemyId);
}

function nearestPartyTarget(state: BattleState, enemy: BattleUnit): BattleUnit | null {
  const party = state.party.filter((unit) => unit.hp > 0);
  if (party.length === 0) return null;
  return [...party].sort((a, b) => {
    const da = pointDistance(enemy.slot, a.slot);
    const db = pointDistance(enemy.slot, b.slot);
    if (da !== db) return da - db;
    if (a.hp !== b.hp) return a.hp - b.hp;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  })[0]!;
}

function occupiedPoints(state: BattleState): Set<BattleUnit['slot']> {
  return new Set(
    [...state.party, ...state.enemies]
      .filter((unit) => unit.hp > 0)
      .map((unit) => unit.slot),
  );
}

function skillIntent(
  skill: SkillDef,
  enemy: BattleUnit,
  target: BattleUnit,
  aim: BattleUnit['slot'],
  suffix = '',
): EnemyIntent {
  const facing = facingFromPoints(enemy.slot, aim);
  const hitSlots = hitPointsFor(enemy.slot, aim, skill.hit);
  const aoe = skill.hit === 'all-slots';
  const text = aoe
    ? `${skill.name} · 全站位（无法走位躲避）`
    : `${skill.name} · 命中 ${formatSlots(hitSlots)}`;
  return {
    kind: 'skill',
    skillId: skill.id,
    skillName: skill.name,
    origin: enemy.slot,
    aim,
    facing,
    targetId: target.id,
    targetSlot: target.slot,
    hitSlots,
    hitsPlayer: hitSlots.includes(target.slot),
    aoe,
    text: `${text}${suffix}`,
  };
}

/**
 * 辅助技能的目标：优先「除自己外当前有效暴击点最高」的存活友方（平局按 id 字典序），
 * 但**跳过已经带有该技能所施加状态**的单位；其他友方都不合法时才考虑自己，
 * 自己已有该状态或没有合法目标时返回 null（本轮不施放）。
 */
function pickBuffTarget(
  state: BattleState,
  enemy: BattleUnit,
  skill: SkillDef,
): BattleUnit | null {
  const allies = state.enemies.filter(
    (unit) => unit.hp > 0 && unit.id !== enemy.id && !unitHasStatusFromSkill(unit, skill),
  );
  if (allies.length > 0) {
    return [...allies].sort((a, b) => {
      const diff = effectiveCrit(b) - effectiveCrit(a);
      if (diff !== 0) return diff;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    })[0]!;
  }
  const self = state.enemies.find((unit) => unit.id === enemy.id && unit.hp > 0);
  return self && !unitHasStatusFromSkill(self, skill) ? self : null;
}

function buffIntent(skill: SkillDef, enemy: BattleUnit, target: BattleUnit): EnemyIntent {
  const modifier = skill.statModifier ?? { critDelta: 0, dodgeDelta: 0, turns: 1 };
  return {
    kind: 'buff',
    skillId: skill.id,
    skillName: skill.name,
    sourceId: enemy.id,
    targetId: target.id,
    targetSlot: target.slot,
    critDelta: modifier.critDelta,
    dodgeDelta: modifier.dodgeDelta,
    turns: modifier.turns,
    text: `${skill.name} · ${target.name}`,
  };
}

function moveIntent(enemy: BattleUnit, target: BattleUnit, to: BattleUnit['slot']): EnemyIntent {
  const facing = facingFromPoints(enemy.slot, to);
  return {
    kind: 'move',
    from: enemy.slot,
    to,
    facing,
    targetId: target.id,
    text: `移动 · ${slotLabel(to)}（面朝${facingLabel(facing)}）`,
  };
}

/** 给 HUD 的一行摘要。 */
export function formatIntent(intent: EnemyIntent | null | undefined): string {
  if (!intent) return '——';
  if (intent.kind === 'move') {
    return `移动 · ${slotLabel(intent.to)}（面朝${facingLabel(intent.facing)}）`;
  }
  if (intent.kind === 'buff') {
    return `${intent.skillName} · ${slotLabel(intent.targetSlot)}`;
  }
  if (intent.kind === 'summon') {
    return `${intent.skillName} · 召唤援手`;
  }
  if (intent.aoe) {
    return `${intent.skillName} · 全站位（无法走位躲避）`;
  }
  return `${intent.skillName} · 命中 ${formatSlots(intent.hitSlots)}`;
}
