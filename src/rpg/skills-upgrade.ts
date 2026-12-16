import {
  addFragments,
  fragmentDef,
  fragmentCount,
  fragmentId,
  fragmentName,
  removeFragments,
  type FragmentTier,
} from './fragments';
// 只取类型：`run-state.ts` 会从本文件取等级上下限常量，运行时依赖必须单向（run-state → 本文件）。
import type { CharacterStateV1, RunStateV1 } from './run-state';

/**
 * 技能升级（纯函数，2026-12-16 设计定稿）。
 *
 * - 技能可带一组**情绪标签**；普通攻击没有标签，不可升级。
 * - 等级上限 5，缺省 1；每升一级**每个情绪标签各交 1 枚对应档位**的碎片
 *   （1→2 残片、2→3 结晶、3→4 凝珠、4→5 瑰宝）。
 * - 威力：`power × (1 + 0.1 × (level − 1))`，Lv.5 = ×1.4；只作用于玩家技能。
 *
 * 这里不 import 战斗表/Phaser：战斗侧只消费 `skillPowerMultiplier`，
 * 菜单只消费 `skillUpgradeStatus` / `upgradeSkill`。设计见 `docs/DESIGN-GROWTH.md` §5。
 */

export const SKILL_MAX_LEVEL = 5;
export const SKILL_BASE_LEVEL = 1;
/** 每级威力加成（0.1 = +10%）。 */
export const SKILL_POWER_PER_LEVEL = 0.1;

/**
 * 技能情绪标签的**唯一真值**（`src/battle/data/skills.ts` 的定义从这里取值，不另写一份）。
 *
 * key 是情绪碎片种类 key（`src/rpg/fragments.ts`）；没有条目的技能 = 不可升级。
 */
export const SKILL_EMOTION_TAGS: Readonly<Record<string, readonly string[]>> = {
  /** 周全：解离突刺 = 欢欣 + 愤怒 + 宁静。 */
  'player.jielitusi': ['joy', 'angry', 'calm'],
};

export function emotionsForSkill(skillId: string): readonly string[] {
  return SKILL_EMOTION_TAGS[skillId] ?? [];
}

export function isUpgradableSkill(skillId: string): boolean {
  return emotionsForSkill(skillId).length > 0;
}

function clampLevel(level: unknown): number {
  if (typeof level !== 'number' || !Number.isFinite(level)) return SKILL_BASE_LEVEL;
  return Math.max(SKILL_BASE_LEVEL, Math.min(SKILL_MAX_LEVEL, Math.floor(level)));
}

/** 技能等级（缺省 1，夹在 1..5）。 */
export function skillLevelOf(character: CharacterStateV1, skillId: string): number {
  return clampLevel(character.skillLevels?.[skillId] ?? SKILL_BASE_LEVEL);
}

/** 威力倍率：Lv.1 = 1.0、Lv.2 = 1.1、Lv.5 = 1.4。 */
export function skillPowerMultiplier(level: number): number {
  return 1 + SKILL_POWER_PER_LEVEL * (clampLevel(level) - 1);
}

/** 从 `level` 升到 `level + 1` 要用的档位；满级返回 null。 */
export function upgradeTierForLevel(level: number): FragmentTier | null {
  const lv = clampLevel(level);
  switch (lv) {
    case 1:
      return 'shard';
    case 2:
      return 'crystal';
    case 3:
      return 'bead';
    case 4:
      return 'treasure';
    default:
      return null;
  }
}

export interface SkillUpgradeCost {
  /** 碎片 id（`emo.joy.shard`）。 */
  readonly id: string;
  /** 碎片中文名（`欢欣的残片`）。 */
  readonly name: string;
  readonly emotion: string;
  readonly tier: FragmentTier;
  /** 每次升级各要 1 枚。 */
  readonly need: number;
  readonly have: number;
}

/** 升级到下一级要交的碎片（每种情绪各 1 枚对应档位）；满级/不可升级返回空数组。 */
export function skillUpgradeCosts(
  run: RunStateV1,
  skillId: string,
  level: number,
): readonly SkillUpgradeCost[] {
  const tier = upgradeTierForLevel(level);
  if (!tier) return [];
  return emotionsForSkill(skillId).map((emotion) => {
    const id = fragmentId('emotion', emotion, tier);
    const def = fragmentDef(id);
    return {
      id,
      name: fragmentName(id),
      emotion,
      tier: def?.tier ?? tier,
      need: 1,
      have: fragmentCount(run.fragments, id),
    };
  });
}

export type SkillUpgradeFailure =
  | 'unknown-character'
  | 'not-upgradable'
  | 'max-level'
  | 'not-enough-fragments';

/** 失败原因 → 给玩家看的一句话（菜单直接显示，避免各页面各写一份文案）。 */
export const SKILL_UPGRADE_REASON_TEXT: Readonly<Record<SkillUpgradeFailure, string>> = {
  'unknown-character': '没有这个角色',
  'not-upgradable': '不可升级',
  'max-level': '已满级',
  'not-enough-fragments': '碎片不足',
};

export interface SkillUpgradeStatus {
  readonly skillId: string;
  readonly level: number;
  readonly maxLevel: number;
  /** 这个技能带不带情绪标签（带 = 可以升级）。 */
  readonly upgradable: boolean;
  /** 当前等级是否还能升（未满级且可升级）。 */
  readonly canLevelUp: boolean;
  readonly canUpgrade: boolean;
  /** 失败原因 key；可升级时为 null。 */
  readonly reason: SkillUpgradeFailure | null;
  readonly costs: readonly SkillUpgradeCost[];
  readonly powerMultiplier: number;
  readonly nextPowerMultiplier: number | null;
}

export function skillUpgradeStatus(
  run: RunStateV1,
  characterId: string,
  skillId: string,
): SkillUpgradeStatus {
  const character = run.party.find((entry) => entry.id === characterId);
  const upgradable = isUpgradableSkill(skillId);
  const level = character ? skillLevelOf(character, skillId) : SKILL_BASE_LEVEL;
  const maxed = level >= SKILL_MAX_LEVEL;
  const costs = character && upgradable && !maxed ? skillUpgradeCosts(run, skillId, level) : [];
  const affordable = costs.length > 0 && costs.every((cost) => cost.have >= cost.need);
  let reason: SkillUpgradeFailure | null = null;
  if (!character) reason = 'unknown-character';
  else if (!upgradable) reason = 'not-upgradable';
  else if (maxed) reason = 'max-level';
  else if (!affordable) reason = 'not-enough-fragments';
  return {
    skillId,
    level,
    maxLevel: SKILL_MAX_LEVEL,
    upgradable,
    canLevelUp: upgradable && !maxed,
    canUpgrade: reason === null,
    reason,
    costs,
    powerMultiplier: skillPowerMultiplier(level),
    nextPowerMultiplier: upgradable && !maxed ? skillPowerMultiplier(level + 1) : null,
  };
}

export type SkillUpgradeCheck =
  | { readonly ok: true; readonly status: SkillUpgradeStatus }
  | { readonly ok: false; readonly reason: SkillUpgradeFailure; readonly status: SkillUpgradeStatus };

export function canUpgradeSkill(
  run: RunStateV1,
  characterId: string,
  skillId: string,
): SkillUpgradeCheck {
  const status = skillUpgradeStatus(run, characterId, skillId);
  return status.canUpgrade
    ? { ok: true, status }
    : { ok: false, reason: status.reason ?? 'not-upgradable', status };
}

export type SkillUpgradeResult =
  | { readonly ok: true; readonly run: RunStateV1; readonly level: number }
  | { readonly ok: false; readonly reason: SkillUpgradeFailure };

/**
 * 升级归约：扣掉每种情绪各 1 枚对应档位碎片，等级 +1。
 *
 * 失败时原样返回原因，不改 RunState（调用方据此提示「碎片不足 / 已满级 / 不可升级」）。
 */
export function upgradeSkill(
  run: RunStateV1,
  characterId: string,
  skillId: string,
): SkillUpgradeResult {
  const check = canUpgradeSkill(run, characterId, skillId);
  if (!check.ok) return { ok: false, reason: check.reason };
  const { status } = check;
  let fragments = run.fragments;
  for (const cost of status.costs) fragments = removeFragments(fragments, cost.id, cost.need);
  const nextLevel = status.level + 1;
  const party = run.party.map((character) =>
    character.id === characterId
      ? {
          ...character,
          skillLevels: { ...character.skillLevels, [skillId]: nextLevel },
        }
      : character,
  );
  return { ok: true, run: { ...run, fragments, party }, level: nextLevel };
}

/** 碎片掉落入包（任务 2 的掉落表会用；任务 1 只需菜单升级扣减）。 */
export function grantFragments(
  run: RunStateV1,
  id: string,
  count = 1,
): RunStateV1 {
  const fragments = addFragments(run.fragments, id, count);
  if (fragments === run.fragments) return run;
  return { ...run, fragments };
}

/** 当前角色的技能等级表（缺省 1 的技能也补齐，供战斗/菜单统一读取）。 */
export function skillLevelsFor(
  character: CharacterStateV1,
  skillIds: readonly string[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of skillIds) out[id] = skillLevelOf(character, id);
  return out;
}
