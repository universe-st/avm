import { CHARACTER_TEMPLATES, templateFor, ZHOU_QUAN } from './characters';
import {
  MAX_ACTIVE_BUFFS,
  activeCritBonus,
  activeDefenseBonus,
  activeSpdBonus,
  isItemId,
  itemDef,
  planFieldUse,
  tickActiveBuffs,
  type ActiveBuff,
} from './items';
import type { CharacterStats } from './attributes';
import {
  FRAGMENT_TIER_ORDER,
  VIRTUE_FRAGMENT_KINDS,
  fragmentId,
  sanitizeFragmentInventory,
} from './fragments';
import {
  addHeartBonus,
  heartGrantedSkills,
  heartMaxHp,
  sanitizeHeartNodes,
} from './heart-map';
import { expToNext, grantExperience, maxHpForLevel, statsForLevel, type LevelUpGain } from './level';
import { SKILL_BASE_LEVEL, SKILL_MAX_LEVEL } from './skills-upgrade';
import {
  battleExperience,
  defeatExperience,
  partyCompositeLevel,
  type EnemyExpInput,
} from './exp';

/**
 * 当前周目的角色 / 背包 / 活跃 buff 状态。
 *
 * 只存等级、经验、当前 HP、技能与道具；攻击/防御/暴击等全部由等级表算出来。
 * 这里不依赖 Phaser，存档解析、战斗结算、UI 都复用同一套规范化逻辑。
 */

export const RUN_VERSION = 1;

export interface CharacterStateV1 {
  readonly id: string;
  readonly level: number;
  readonly exp: number;
  /** 当前生命；战斗之间延续。 */
  readonly hp: number;
  readonly skillIds: readonly string[];
  /** 技能 id → 等级（缺省 1；只存升过级的条目）。 */
  readonly skillLevels: Readonly<Record<string, number>>;
  /** 已点亮的心图节点 id（`heart.<virtue>.<tier>`；按分支/档位顺序，最多 28 条）。 */
  readonly heartNodes: readonly string[];
}

export interface RunStateV1 {
  readonly version: typeof RUN_VERSION;
  readonly party: readonly CharacterStateV1[];
  readonly inventory: Readonly<Record<string, number>>;
  /** 碎片库存（key = `emo.<kind>.<tier>` / `virtue.<kind>.<tier>`，0..99）。 */
  readonly fragments: Readonly<Record<string, number>>;
  /** 现实零钱（初始 0；兑换留给后续任务）。 */
  readonly money: number;
  readonly flags: Readonly<Record<string, boolean>>;
  /** 正式新周目生成一次，旧档缺省按 0。 */
  readonly chestSeed?: number;
  readonly activeBuffs: readonly ActiveBuff[];
  /**
   * 通用地图快照桶：key = mapId（如 `cining` / `kunning`），value 为该图的 plain object 快照。
   *
   * 地图进度（宝箱 / 机关 / 已清目标 / 探索记忆等）不进 `flags`（64 项上限），
   * 由 `src/explore/state.ts` 的通用读写与各图 state 模块的白名单 sanitize 管理。
   * 用户拍板不兼容旧档：旧字段 `run.cining` / `run.kunning` 已删除，
   * 读档时直接忽略、不迁移，按该图默认快照处理。
   */
  readonly maps?: Readonly<Record<string, unknown>>;
}

/** 预览演示用：欢欣 / 愤怒 / 宁静 四档各 2 枚（够把解离突刺一路升到 Lv.5）。 */
const PREVIEW_FRAGMENTS: Readonly<Record<string, number>> = {
  'emo.joy.shard': 2,
  'emo.joy.crystal': 2,
  'emo.joy.bead': 2,
  'emo.joy.treasure': 2,
  'emo.angry.shard': 2,
  'emo.angry.crystal': 2,
  'emo.angry.bead': 2,
  'emo.angry.treasure': 2,
  'emo.calm.shard': 2,
  'emo.calm.crystal': 2,
  'emo.calm.bead': 2,
  'emo.calm.treasure': 2,
};

/**
 * 预览演示用品格碎片：7 种 × 4 档各 2 枚（够点亮若干心图节点，包括勇敢瑰宝）。
 *
 * 当前剧情**没有可打赢的矿工**，品格碎片没有正常来源（2026-12-16 用户拍板），
 * 所以心图只能靠预览/调试注入验收。这里不写盘，只服务舞台预览与截图。
 */
const PREVIEW_VIRTUE_FRAGMENTS: Readonly<Record<string, number>> = Object.fromEntries(
  VIRTUE_FRAGMENT_KINDS.flatMap((kind) =>
    FRAGMENT_TIER_ORDER.map((tier) => [fragmentId('virtue', kind.key, tier), 2]),
  ),
);

/** 舞台预览用：Lv.1 + 一点道具 + 演示碎片，不写盘。 */
export function previewRun(): RunStateV1 {
  return {
    ...starterRun(),
    // 识能碎屑给 2 枚：物品页截图能同时看到「兑换」与零钱变化，兑换后归零。
    inventory: { phone: 1, spicy: 1, bun: 3, flour: 3, chip: 2 },
    // 情绪碎片（任务 1）与品格碎片（任务 3）都在：技能页、心图页同一份预览里都能演示。
    fragments: { ...PREVIEW_FRAGMENTS, ...PREVIEW_VIRTUE_FRAGMENTS },
    flags: { itemUnlocked: true },
  };
}

export function starterRun(): RunStateV1 {
  const level = 1;
  return {
    version: RUN_VERSION,
    party: [
      {
        id: ZHOU_QUAN.id,
        level,
        exp: 0,
        hp: maxHpForLevel(level),
        skillIds: [...ZHOU_QUAN.skillIds],
        skillLevels: {},
        heartNodes: [],
      },
    ],
    inventory: { phone: 1 },
    fragments: {},
    money: 0,
    flags: {},
    activeBuffs: [],
    maps: {},
  };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function sanitizeFlags(value: unknown): Record<string, boolean> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, boolean> = {};
  let count = 0;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (count >= 64) break;
    if (key.length === 0 || key.length > 40) continue;
    if (typeof raw !== 'boolean') continue;
    out[key] = raw;
    count += 1;
  }
  return out;
}

function sanitizeInventory(value: unknown): Record<string, number> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!isItemId(key)) continue;
    const count = clampInt(raw, 0, 99, 0);
    if (count > 0) out[key] = count;
  }
  return out;
}

/**
 * 技能等级：白名单键长、夹在 1..5，缺省 1 的条目**不存**（旧档/新角色都按 1 读）。
 *
 * 不校验 id 是否还在技能表里：删掉的技能留一条无用的等级无害，
 * 但反过来「技能表改名 → 玩家等级被清零」是坏事。
 */
function sanitizeSkillLevels(value: unknown): Record<string, number> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, number> = {};
  let count = 0;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (count >= 32) break;
    if (key.length === 0 || key.length > 60) continue;
    const level = clampInt(raw, SKILL_BASE_LEVEL, SKILL_MAX_LEVEL, SKILL_BASE_LEVEL);
    if (level > SKILL_BASE_LEVEL) {
      out[key] = level;
      count += 1;
    }
  }
  return out;
}

function sanitizeBuffs(value: unknown): ActiveBuff[] {
  if (!Array.isArray(value)) return [];
  const out: ActiveBuff[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (out.length >= MAX_ACTIVE_BUFFS) break;
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const item = raw as Partial<ActiveBuff>;
    if (typeof item.itemId !== 'string' || !isItemId(item.itemId)) continue;
    /**
     * 只恢复「物品定义里带 `fieldBuff`」的探索型持续效果。
     *
     * 数值与持续场次以 `ITEM_DEFS` 为准（不在存档里信任旧数值）：
     * 旧档只有辣条，读档后仍按定义恢复成暴击 +3 / 5 场；
     * 麦乐鸡、可乐加入后同样能按 itemId 恢复，不需要升存档版本。
     */
    const def = itemDef(item.itemId);
    const spec = def?.fieldBuff;
    if (!def || !spec) continue;
    if (seen.has(item.itemId)) continue;
    // 最小 0（不是 1）：存档里已经到 0 的增益必须被过滤，不能夹成 1 场复活。
    const battlesLeft = clampInt(item.battlesLeft, 0, spec.battles, 0);
    if (battlesLeft <= 0) continue;
    out.push({
      id: typeof item.id === 'string' && item.id.length > 0 ? item.id.slice(0, 80) : `${item.itemId}:legacy`,
      itemId: item.itemId,
      name: def.name,
      critBonus: spec.critBonus,
      defenseBonus: spec.defenseBonus,
      spdBonus: spec.spdBonus,
      battlesLeft,
    });
    seen.add(item.itemId);
  }
  return out;
}

/** 通用地图快照桶：只保留 plain object 条目；旧 `cining` / `kunning` 字段不读、不迁移。 */
function sanitizeMaps(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) continue;
    out[key] = raw;
  }
  return out;
}

/** 把不可信数据规整成 RunState；无法识别时返回 null（调用方回退 starterRun）。 */
export function normalizeRunState(raw: unknown): RunStateV1 | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Partial<RunStateV1> & Record<string, unknown>;
  if (value.version !== RUN_VERSION) return null;
  if (!Array.isArray(value.party) || value.party.length === 0) return null;

  const party: CharacterStateV1[] = [];
  for (const entry of value.party) {
    if (entry === null || typeof entry !== 'object') continue;
    const item = entry as Partial<CharacterStateV1>;
    if (typeof item.id !== 'string' || !templateFor(item.id)) continue;
    const level = clampInt(item.level, 1, 50, 1);
    const expMax = Math.max(1, expToNext(level) - 1);
    const exp = clampInt(item.exp, 0, expMax, 0);
    // 心图生命节点抬高的上限必须参与夹取：否则读一份带 `heartNodes` 的档会把生命压回基础上限。
    const heartNodes = sanitizeHeartNodes(item.heartNodes);
    const maxHp = heartMaxHp(level, heartNodes);
    const hp = clampInt(item.hp, 1, maxHp, maxHp);
    const skills = Array.isArray(item.skillIds)
      ? item.skillIds.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 32)
      : [...(CHARACTER_TEMPLATES[item.id]?.skillIds ?? [])];
    party.push({
      id: item.id,
      level,
      exp,
      hp,
      skillIds: skills,
      skillLevels: sanitizeSkillLevels(item.skillLevels),
      heartNodes,
    });
    if (party.length >= 4) break;
  }
  if (party.length === 0) return null;

  return {
    version: RUN_VERSION,
    party,
    inventory: sanitizeInventory(value.inventory),
    fragments: sanitizeFragmentInventory(value.fragments),
    money: clampInt(value.money, 0, 99_999_999, 0),
    flags: sanitizeFlags(value.flags),
    ...(Number.isInteger(value.chestSeed) ? { chestSeed: Number(value.chestSeed) >>> 0 } : {}),
    activeBuffs: sanitizeBuffs(value.activeBuffs),
    // 通用地图快照桶：各图快照在各自 read 时做字段级白名单；这里只留 plain object 条目。
    maps: sanitizeMaps(value.maps),
  };
}

export function itemCount(run: RunStateV1, itemId: string): number {
  return Math.max(0, Math.floor(run.inventory[itemId] ?? 0));
}

/** 旧档未记录的库存默认为已看。仅实际增加数量时重新亮标。 */
export function isNewItem(run: RunStateV1, id: string): boolean {
  return itemCount(run, id) > 0 && run.flags[`new.${id}`] === true;
}

export function markItemSeen(run: RunStateV1, id: string): RunStateV1 {
  const key = `new.${id}`;
  if (!run.flags[key]) return run;
  const flags = { ...run.flags };
  delete flags[key];
  return { ...run, flags };
}

export function addItem(run: RunStateV1, itemId: string, count = 1): RunStateV1 {
  const current = itemCount(run, itemId);
  const next = Math.min(99, current + Math.floor(count));
  if (!(next > current)) return run;
  return {
    ...run,
    inventory: { ...run.inventory, [itemId]: next },
    flags: { ...run.flags, [`new.${itemId}`]: true },
  };
}

export function removeItem(run: RunStateV1, itemId: string, count = 1): RunStateV1 {
  const next = itemCount(run, itemId) - Math.max(0, Math.floor(count));
  if (next === itemCount(run, itemId)) return run;
  const inventory = { ...run.inventory };
  if (next > 0) inventory[itemId] = next;
  else delete inventory[itemId];
  return { ...markItemSeen(run, itemId), inventory };
}

export function characterOf(run: RunStateV1, id?: string): CharacterStateV1 {
  return run.party.find((entry) => entry.id === id) ?? run.party[0]!;
}

/** 有效暴击点（等级基础 + 心图 + 活跃 buff）。战斗队伍与角色面板都从这里取。 */
export function totalCrit(run: RunStateV1, id?: string): number {
  const character = characterOf(run, id);
  return effectiveStatsForRun(run, character).crit;
}

/**
 * 角色的**有效属性** = 等级基础 + 心图加成。
 *
 * 战斗队伍、菜单属性卡、战斗结算回血上限、读档生命夹取都走这一个函数，
 * **不要再直接调 `statsForLevel`**，否则心图加成会漏掉某处。
 * `statsForLevel` 只用于「等级基础 / 升级成长」口径，不改等级数值。
 */
export function statsForRun(
  _run: RunStateV1,
  character: CharacterStateV1,
): CharacterStats {
  return addHeartBonus(statsForLevel(character.level), character.heartNodes);
}

/**
 * 战斗中的**有效属性** = `statsForRun`（等级 + 心图）+ 活跃持续效果。
 *
 * 战斗队伍、角色页属性卡、战斗状态窗都走这一个函数；**不要再各加一次 buff**，
 * 否则面板与实战会一边算两次、一边漏一项。
 * 探索 buff 只加暴击 / 防御 / 速度，生命与攻击不受影响。
 */
export function effectiveStatsForRun(
  run: RunStateV1,
  character: CharacterStateV1,
): CharacterStats {
  const stats = statsForRun(run, character);
  const crit = activeCritBonus(run.activeBuffs);
  const defense = activeDefenseBonus(run.activeBuffs);
  const spd = activeSpdBonus(run.activeBuffs);
  if (crit === 0 && defense === 0 && spd === 0) return stats;
  return {
    ...stats,
    crit: stats.crit + crit,
    defense: stats.defense + defense,
    spd: stats.spd + spd,
  };
}

/** 有效最大生命（升级加血、心图生命节点、战败回满都读它）。 */
export function maxHpForCharacter(run: RunStateV1, character: CharacterStateV1): number {
  return statsForRun(run, character).hp;
}

/**
 * 角色可用技能 = 存档 `skillIds` + 心图解禁技能（去重、保持顺序）。
 *
 * **不在这里加普通攻击**：战斗要能显式清空技能表（金殿第一场），
 * 普通攻击由 `buildPartyFromRun` / 技能页按自己的规则补在最前面。
 */
export function effectiveSkillIds(character: CharacterStateV1): string[] {
  const out: string[] = [];
  for (const id of [...character.skillIds, ...heartGrantedSkills(character.heartNodes)]) {
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

/** 准备阶段一次性战利品：床 / 桌子。重复调用不会重复发。 */
export type PrepLootId = 'bed' | 'desk';

export function grantPrepLoot(run: RunStateV1, id: PrepLootId): RunStateV1 {
  const flag = id === 'bed' ? 'loot.bed' : 'loot.desk';
  if (run.flags[flag]) return run;
  let next = id === 'bed' ? addItem(run, 'spicy', 3) : addItem(addItem(run, 'bun', 10), 'flour', 10);
  next = { ...next, flags: { ...next.flags, [flag]: true } };
  return next;
}

export type FieldUseRunResult =
  | { readonly ok: true; readonly run: RunStateV1 }
  | { readonly ok: false; readonly reason: string };

/** 探索 / 准备阶段使用道具；成功时扣 1 并写入 buff。 */
export function useFieldItem(run: RunStateV1, itemId: string): FieldUseRunResult {
  const plan = planFieldUse(itemId, itemCount(run, itemId), run.activeBuffs);
  if (!plan.ok) return plan;
  return {
    ok: true,
    run: {
      ...removeItem(run, itemId),
      activeBuffs: plan.runBuffs,
    },
  };
}

export interface BattlePartyOutcome {
  readonly id: string;
  readonly hp: number;
}

export interface BattleSettlementInput {
  readonly victory: boolean;
  readonly party: readonly BattlePartyOutcome[];
  readonly enemies: readonly EnemyExpInput[];
  readonly itemsUsed: Readonly<Record<string, number>>;
}

export interface CharacterLevelUp {
  readonly characterId: string;
  readonly from: number;
  readonly to: number;
  readonly gains: LevelUpGain['gains'];
}

export interface BattleSettlement {
  readonly run: RunStateV1;
  readonly expGained: number;
  readonly levelUps: readonly CharacterLevelUp[];
  readonly hpBefore: number;
  readonly hpAfter: number;
}

/**
 * 战斗结束结算：
 * - 先扣战斗内用掉的道具；
 * - 活跃 buff 场次 −1（胜败都算）；
 * - 每个参战角色各拿一份：胜利拿本场全额经验，**战败只拿本场经验的 10%（向下取整）**；
 * - 胜利时升级增加的最大生命差值加到当前生命（不直接满血）；
 * - 战败回满血（否则回遇敌点会以 0 HP 重开）；若 10% 经验带来升级，
 *   回满的是**新等级**的上限（升级→加满，不是「先加差值再满」）。
 */
export function settleBattle(run: RunStateV1, input: BattleSettlementInput): BattleSettlement {
  let next: RunStateV1 = {
    ...Object.entries(input.itemsUsed).reduce(
      (current, [id, count]) => removeItem(current, id, count), run,
    ),
    activeBuffs: tickActiveBuffs(run.activeBuffs),
  };

  const enemies = input.enemies;
  const partyLevel = partyCompositeLevel(next.party.map((entry) => entry.level));
  const battleExp = battleExperience(enemies, partyLevel).total;
  // 战败不是「不发经验」，而是「只发本场经验的 10%」（2026-12-12 邮件 uid=257）。
  const expGained = input.victory ? battleExp : defeatExperience(battleExp);
  const levelUps: CharacterLevelUp[] = [];
  const beforeHp = characterOf(next).hp;

  const party = next.party.map((character) => {
    const outcome = input.party.find((entry) => entry.id === character.id);
    // 心图生命节点抬高的上限也要算进去：否则每次战斗结算都会把有效上限当成基础上限。
    const oldMax = maxHpForCharacter(next, character);
    const nextHp = outcome ? Math.max(0, Math.min(oldMax, Math.floor(outcome.hp))) : character.hp;

    // 战败也走同一条升级结算：10% 经验同样可能升级（用户 2026-12-12 的要求）。
    const granted = grantExperience(character.level, character.exp, expGained);
    const newMax = maxHpForCharacter(next, { ...character, level: granted.level });
    const hpAfterLevel = input.victory
      ? Math.max(1, Math.min(newMax, nextHp + (newMax - oldMax)))
      : // 战败回满血；按**结算后**等级的上限回满。
        newMax;
    for (const gain of granted.gainedLevels) {
      levelUps.push({
        characterId: character.id,
        from: gain.from,
        to: gain.to,
        gains: gain.gains,
      });
    }
    return { ...character, level: granted.level, exp: granted.exp, hp: hpAfterLevel };
  });

  next = { ...next, party };
  return {
    run: next,
    expGained,
    levelUps,
    hpBefore: beforeHp,
    hpAfter: characterOf(next).hp,
  };
}
