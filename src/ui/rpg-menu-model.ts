import type { CharacterStateV1, RunStateV1 } from '../rpg/run-state';
import { effectiveSkillIds, effectiveStatsForRun, itemCount, statsForRun } from '../rpg/run-state';
import { expProgress } from '../rpg/level';
import {
  heartBranchSummaries,
  heartNodeStatusOf,
  heartStatsBonus,
  HEART_NODES,
  type HeartNodeDef,
} from '../rpg/heart-map';
import { emotionKindName } from '../rpg/fragments';
import {
  SKILL_UPGRADE_REASON_TEXT,
  skillLevelOf,
  skillUpgradeStatus,
  type SkillUpgradeStatus,
} from '../rpg/skills-upgrade';
import {
  ATTRIBUTE_LABELS,
  ATTRIBUTE_ORDER,
  critChance,
  critDamageBonus,
  dodgeChance,
  type AttributeKey,
} from '../rpg/attributes';
import { actionIntervalTicks } from '../battle/core/gauge';
import { PLAYER_SKILL_BASIC, PLAYER_SKILL_JIELITUSI, SKILLS } from '../battle/data/skills';
import {
  ITEM_DEFS,
  ITEM_ORDER,
  MAX_ACTIVE_BUFFS,
  CHIP_EXCHANGE_VALUE,
  CHIP_ITEM_ID,
  hasActiveBuff,
  itemUsableIn,
  type ItemDef,
  type ItemId,
} from '../rpg/items';
import { ZHOU_QUAN } from '../rpg/characters';
import { CHARACTER_COLORS } from '../theme/character-colors';
import { GROWTH_UI_ASSET_KEYS, RPG_UI_ASSET_KEYS, UI_ICON_KEYS } from '../assets/keys';
import { CHIP_GEM_COLOR } from '../theme/fragment-colors';
import {
  fragmentColor,
  skillIconKey,
  skillLevelPips,
  skillUnlockNote,
} from './growth-icons';

/**
 * 角色 / 物品菜单的派生数据（纯函数，供 UI 和单测共用）。
 *
 * UI 不直接算暴击率/闪避率/经验进度；这些都在这里收敛，换公式只改 rpg/。
 */

export interface CharacterUiInfo {
  readonly name: string;
  readonly role: string;
  readonly avatarKey: string;
  readonly portraitKey?: string;
  readonly accent?: number;
}

const CHARACTER_UI: Readonly<Record<string, CharacterUiInfo>> = {
  [ZHOU_QUAN.id]: {
    portraitKey: RPG_UI_ASSET_KEYS.profile.zhouQuan,
    accent: CHARACTER_COLORS.zhou,
    name: ZHOU_QUAN.name,
    role: '梦域行者',
    avatarKey: RPG_UI_ASSET_KEYS.avatar.zhouQuan,
  },
};

export function characterUiInfo(id: string): CharacterUiInfo {
  return CHARACTER_UI[id] ?? { name: id, role: '梦域行者', avatarKey: RPG_UI_ASSET_KEYS.avatar.zhouQuan };
}

const STAT_ICONS = {
  hp: UI_ICON_KEYS.life,
  atk: UI_ICON_KEYS.attack,
  defense: UI_ICON_KEYS.guard,
  crit: UI_ICON_KEYS.crit,
  dodge: UI_ICON_KEYS.dodge,
  spd: UI_ICON_KEYS.speed,
  willpower: UI_ICON_KEYS.will,
} satisfies Record<AttributeKey, string>;

export interface AttributeCard {
  readonly iconKey: string;
  readonly key: AttributeKey;
  readonly label: string;
  readonly value: string;
  /** 默认展示：这个属性在实战里影响什么，不带开发者术语。 */
  readonly effect: string;
  /** 默认展示：真实当前值与派生率（暴击概率/倍率、闪避率、行动间隔、意志上限）。 */
  readonly current: string;
  /** 展开「详细规则」后才展示的准确公式与机制。 */
  readonly detail: readonly string[];
  readonly emphasis: boolean;
  /** 本级相对上一级的基础成长，不含持续效果和战损。 */
  readonly growth: number;
}

/** 技能消耗以战斗技能表为准，避免说明文案和数值各写一份。 */
const JIELI_COST = SKILLS[PLAYER_SKILL_JIELITUSI]?.willCost ?? 1;
/** 解离突刺的穿防比例（背袭时只折算多少防御），同样以技能表为准。 */
const JIELI_PIERCE = SKILLS[PLAYER_SKILL_JIELITUSI]?.backstabDefensePierce ?? 0;

const ATTRIBUTE_TEXT: Readonly<
  Record<AttributeKey, { readonly effect: string; readonly detail: readonly string[] }>
> = {
  hp: {
    effect: '归零就倒下。战斗之间的当前生命会延续，战败后回满。',
    detail: [
      '生命上限 = 100 + 12 ×（等级 − 1）。',
      '升级时最大生命与当前生命同步增加。',
      '战斗之间生命延续；战败后按上限回满。',
    ],
  },
  atk: {
    effect: '攻击越高，命中后造成的伤害越高。',
    detail: [
      '伤害先算：攻击 × 技能倍率 × 背袭加成。',
      '背袭加成默认 1.5，技能可以覆盖。',
      '再减有效防御：防御 ×（1 − 穿防比例）。',
      '只有背袭且该技能带穿防时才折算有效防御。',
      `穿防比例由技能给出；解离突刺为 ${JIELI_PIERCE}。`,
      '之后防御动作 ×0.5、暴击乘倍率。',
      '最后四舍五入，至少造成 1 点伤害。',
    ],
  },
  defense: {
    effect: '被击中时按点数抵消伤害，不是按百分比减。',
    detail: [
      '每点防御直接抵消伤害，不是按百分比减。',
      '背袭且技能带穿防时，防御只按（1 − 穿防比例）折算。',
      '穿防 0.5 = 只算一半防御。',
      '防御动作让最终伤害再 ×0.5，结算后至少造成 1 点伤害。',
    ],
  },
  dodge: {
    effect: '有概率闪开攻击并免伤，但身边要有相邻空位。',
    detail: [
      '闪避率 = 1 − 200 ÷（3 × 点数 + 200）。',
      '必须存在相邻空位才会掷闪避。',
      '闪开后移动到相邻空位。',
      '100 点 = 60%，永远不会到 100%。',
    ],
  },
  crit: {
    effect: '暴击点越高，越容易暴击，暴击也打得更疼。',
    detail: [
      '暴击率 = 9 × 点数² ÷（9 × 点数² + 160 × 点数 + 6500）。',
      '暴击伤害加成 =（8 × 点数 + 100）÷ 900。',
      '10 点 = +20%，100 点 = +100%。',
      '倍率 = 1 + 加成：10 点 = ×1.20，100 点 = ×2.00。',
      '之后继续线性增长。',
    ],
  },
  spd: {
    effect: '速度越高，两次行动之间等得越短（按「刻」计，数字越小越快）。',
    detail: [
      '行动条 0..1000，每一刻按速度累加。',
      '先到 1000 的单位行动，行动后清零。',
      '行动间隔 = 1000 ÷ 速度 后向上取整（刻）；速度 14 约 72 刻，速度 15 约 67 刻。',
    ],
  },
  willpower: {
    effect: '决定意志上限。技能要花意志，移动、防御、待机和战斗道具会回复。',
    detail: [
      '意志上限 = 2 + 每 10 级 1 点。',
      'Lv.1–9 为 2，Lv.10–19 为 3，Lv.20–29 为 4。',
      '之后每 10 级 +1；战斗开始满格。',
      `解离突刺消耗 ${JIELI_COST} 点；普通攻击不回复。`,
      '移动/防御/待机/战斗物品各 +1。',
      '防御中受击也 +1。',
    ],
  },
};

function pct(value: number): string {
  return `${Math.round(value * 1000) / 10}%`;
}

export function attributeCards(run: RunStateV1, character: CharacterStateV1): AttributeCard[] {
  // 面板与战斗共用 `effectiveStatsForRun`：防御 / 速度 / 暴击的持续效果都算进来。
  const stats = effectiveStatsForRun(run, character);
  const base = statsForRun(run, character);
  // 「本级成长」= 同一份心图在上一级时的有效属性差：心图加成不算成长（否则点亮节点会被读成升级）。
  const previous = character.level > 1
    ? statsForRun(run, { ...character, level: character.level - 1 })
    : base;
  const crit = stats.crit;
  return ATTRIBUTE_ORDER.map((key) => {
    const text = ATTRIBUTE_TEXT[key];
    let value = '';
    const effect = text.effect;
    let current = '';
    switch (key) {
      case 'hp':
        value = `${character.hp} / ${stats.hp}`;
        current = `当前 ${character.hp} / 最大 ${stats.hp}`;
        break;
      case 'crit':
        value = `${crit}`;
        current = `当前 ${crit} 点：暴击率 ${pct(critChance(crit))}，暴击伤害 ×${(1 + critDamageBonus(crit)).toFixed(2)}`;
        break;
      case 'dodge':
        value = `${stats.dodge}`;
        current = `当前 ${stats.dodge} 点：闪避率 ${pct(dodgeChance(stats.dodge))}（需要相邻空位）`;
        break;
      case 'willpower':
        value = `${stats.willpower}`;
        current = `当前意志上限 ${stats.willpower} 点：解离突刺消耗 ${JIELI_COST} 点，非攻击行动各回复 1 点`;
        break;
      case 'spd':
        value = `${stats.spd}`;
        current = `当前 ${stats.spd} 点：行动间隔约 ${actionIntervalTicks(stats.spd)} 刻`;
        break;
      case 'atk':
        value = `${stats.atk}`;
        current = `当前 ${stats.atk} 点：普通攻击的伤害基数`;
        break;
      case 'defense':
        value = `${stats.defense}`;
        current = `当前 ${stats.defense} 点：通常先按点数抵消伤害\n背袭穿防时只折算一部分`;
        break;
      default:
        value = `${stats[key]}`;
        current = `${value} 点`;
        break;
    }
    return {
      key,
      iconKey: STAT_ICONS[key],
      label: ATTRIBUTE_LABELS[key],
      // 持续效果是临时加成，不进入「本级成长」。
      growth: base[key] - previous[key],
      value,
      effect,
      current,
      detail: text.detail,
      emphasis: key === 'crit',
    };
  });
}

export interface CharacterSummary extends CharacterUiInfo {
  readonly id: string;
  readonly level: number;
  readonly expCurrent: number;
  readonly expNext: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly crit: number;
  readonly critRate: number;
  readonly critMultiplier: number;
}

export function characterSummary(run: RunStateV1, character: CharacterStateV1): CharacterSummary {
  const stats = effectiveStatsForRun(run, character);
  const progress = expProgress(character.level, character.exp);
  const ui = characterUiInfo(character.id);
  const crit = stats.crit;
  return {
    id: character.id,
    ...ui,
    level: character.level,
    expCurrent: progress.current,
    expNext: progress.next,
    hp: character.hp,
    maxHp: stats.hp,
    crit,
    critRate: critChance(crit),
    critMultiplier: 1 + critDamageBonus(crit),
  };
}

export type ItemFilter = 'all' | 'story' | 'consumable';

export interface ItemRow {
  readonly id: ItemId;
  readonly def: ItemDef;
  readonly count: number;
  readonly contextLabel: string;
  readonly iconKey: string;
  /** 图标染色（识能碎屑的金色）；其它物品为 undefined = 原样显示。 */
  readonly tint?: number;
}

export const ITEM_ICON_KEYS: Readonly<Record<ItemId, string>> = {
  phone: RPG_UI_ASSET_KEYS.item.phone,
  spicy: RPG_UI_ASSET_KEYS.item.spicy,
  nuggets: RPG_UI_ASSET_KEYS.item.nuggets,
  cola: RPG_UI_ASSET_KEYS.item.cola,
  bun: RPG_UI_ASSET_KEYS.item.bun,
  flour: RPG_UI_ASSET_KEYS.item.flour,
  // 识能碎屑没有专属美术：复用养成素材里的碎片宝石（与掉落块、技能消耗同一枚），
  // 只按碎屑金染色；不新造资源 key、不跑生成素材（任务 2 的明确约束）。
  chip: GROWTH_UI_ASSET_KEYS.fragmentGem,
};

function contextLabel(def: ItemDef): string {
  if (def.kind === 'exchange') return '兑换';
  if (def.contexts.includes('story')) return '剧情';
  if (def.contexts.includes('field')) return '探索';
  if (def.contexts.includes('battle')) return '战斗';
  if (def.contexts.includes('attack')) return '攻击';
  return '';
}

export function itemRows(run: RunStateV1 | null, filter: ItemFilter): ItemRow[] {
  if (!run) return [];
  return ITEM_ORDER.filter((id) => {
    const def = ITEM_DEFS[id];
    return itemCount(run, id) > 0 && (filter === 'all' || def.kind === filter);
  }).map((id) => {
    const def = ITEM_DEFS[id];
    return {
      id,
      def,
      count: itemCount(run, id),
      contextLabel: contextLabel(def),
      iconKey: ITEM_ICON_KEYS[id],
      tint: id === CHIP_ITEM_ID ? CHIP_GEM_COLOR : undefined,
    };
  });
}

/** 保留仍有效的选项。用尽时优先原位，末项退出时向前退一格。 */
export function itemSelection(
  run: RunStateV1 | null, filter: ItemFilter, selected: ItemId | null, previous?: RunStateV1 | null,
): ItemId | null {
  const rows = itemRows(run, filter);
  if (rows.some(row => row.id === selected)) return selected;
  const index = previous ? itemRows(previous, filter).findIndex(row => row.id === selected) : 0;
  return rows[Math.max(0, Math.min(index, rows.length - 1))]?.id ?? null;
}

export function itemRoute(id: ItemId): string {
  if (itemUsableIn(id, 'attack')) return '战斗 → 攻击 → 技能窗「攻击道具」区';
  if (itemUsableIn(id, 'battle')) return '战斗 → 底部「物品」\n生命未满时可用';
  if (itemUsableIn(id, 'story')) return '探索 → 物品 → 查看（不消耗）';
  if (ITEM_DEFS[id].kind === 'exchange') return '探索 / 准备 → 物品 → 详情「兑换」';
  return '探索 → 物品 → 使用';
}

export interface ItemUseState {
  readonly enabled: boolean;
  readonly reason: string;
}

export function itemUseState(
  run: RunStateV1 | null,
  id: ItemId,
  allowItemUse: boolean,
): ItemUseState {
  if (!run) return { enabled: false, reason: '没有角色数据' };
  const def = ITEM_DEFS[id];
  const count = itemCount(run, id);
  if (count <= 0) return { enabled: false, reason: '数量不足' };
  if (!allowItemUse) return { enabled: false, reason: '战斗中只读' };
  if (id === 'phone') return { enabled: true, reason: '查看剧情道具' };
  // 兑换是独立动作（`chipExchangeState`）：这里只负责让通用「使用」按钮留在不可用态，
  // 免得识能碎屑混进 `planFieldUse` 的 buff 链。
  if (def.kind === 'exchange') return { enabled: false, reason: '在详情里兑换' };
  if (!itemUsableIn(id, 'field')) {
    if (itemUsableIn(id, 'battle')) return { enabled: false, reason: '战斗中使用' };
    if (itemUsableIn(id, 'attack')) return { enabled: false, reason: '攻击时使用' };
    return { enabled: false, reason: '当前不可用' };
  }
  if (hasActiveBuff(run.activeBuffs, id)) return { enabled: false, reason: '同名效果未消失' };
  if (run.activeBuffs.length >= MAX_ACTIVE_BUFFS) {
    return { enabled: false, reason: `持续效果已满 ${MAX_ACTIVE_BUFFS} 个` };
  }
  return { enabled: true, reason: def.useLabel };
}

/* ------------------------------------------------------------------ *
 * 识能碎屑兑换（任务 2）：独立于 `planFieldUse` 的一条路
 * ------------------------------------------------------------------ */

export interface ChipExchangeState {
  /** 可以兑换（有碎屑 + 非战斗只读）。 */
  readonly enabled: boolean;
  /** 不可兑换时给玩家看的原因；可兑换时是动作摘要。 */
  readonly reason: string;
  readonly chips: number;
  /** 这批碎屑能换到的零钱。 */
  readonly value: number;
}

export function chipExchangeState(run: RunStateV1 | null, allowExchange: boolean): ChipExchangeState {
  if (!run) return { enabled: false, reason: '没有角色数据', chips: 0, value: 0 };
  const chips = Math.max(0, Math.floor(run.inventory[CHIP_ITEM_ID] ?? 0));
  const value = chips * CHIP_EXCHANGE_VALUE;
  if (chips <= 0) return { enabled: false, reason: `没有${ITEM_DEFS[CHIP_ITEM_ID].name}`, chips, value };
  if (!allowExchange) return { enabled: false, reason: '战斗中只读', chips, value };
  return { enabled: true, reason: `兑换全部 ${chips} 枚 · 得到 ¥${value}`, chips, value };
}

/** 详情面板里那行兑换预览：`可兑换 ¥10` / `暂无可兑换的识能碎屑`。 */
export interface ChipExchangePreview {
  readonly chips: number;
  readonly value: number;
  readonly text: string;
}

/**
 * 兑换预览（纯展示，不含「能不能换」的判定）。
 *
 * 与 `chipExchangeState` 同一份折算（`CHIP_EXCHANGE_VALUE`），
 * 但**只回答「现在这批能换多少钱」**——按钮可用性与原因仍由上面那个状态函数给出。
 */
export function chipExchangePreview(run: RunStateV1 | null): ChipExchangePreview {
  const chips = chipCount(run);
  const value = chips * CHIP_EXCHANGE_VALUE;
  return {
    chips,
    value,
    text: chips > 0 ? `可兑换 ¥${value}` : `暂无可兑换的${ITEM_DEFS[CHIP_ITEM_ID].name}`,
  };
}

/** 物品页的零钱行（`零钱 ¥N`）。场景/角色页也能复用同一句文案。 */
export function moneyText(run: RunStateV1 | null): string {
  return `零钱 ¥${run ? Math.max(0, Math.floor(run.money)) : 0}`;
}

/** 钱袋条上的零钱数值（`¥25`）；标签「零钱」由版式单独给，避免同一行写两遍。 */
export function moneyAmountText(run: RunStateV1 | null): string {
  return `¥${run ? Math.max(0, Math.floor(run.money)) : 0}`;
}

/** 当前碎屑数量（物品页摘要用；预览不写盘也照样显示）。 */
export function chipCount(run: RunStateV1 | null): number {
  return run ? itemCount(run, CHIP_ITEM_ID) : 0;
}

/* ------------------------------------------------------------------ *
 * 技能页（任务 1）：等级 / 情绪标签 / 升级消耗 / 不可升级原因
 * ------------------------------------------------------------------ */

export interface SkillCostRow {
  readonly id: string;
  /** 碎片中文名：`欢欣的残片`。 */
  readonly name: string;
  /** 情绪种类 key（`joy` / `angry` / `calm`）。 */
  readonly emotion: string;
  /** 碎片代表色（主题色表；技能页小宝石按它上色）。 */
  readonly color: number;
  readonly have: number;
  readonly need: number;
  readonly met: boolean;
}

export interface SkillRow {
  readonly id: string;
  readonly name: string;
  readonly desc: string;
  /** 技能图标（`UI_ICON_KEYS` / `GROWTH_UI_ASSET_KEYS`，见 `growth-icons.ts`）。 */
  readonly iconKey: string;
  readonly level: number;
  readonly maxLevel: number;
  /** 等级刻痕：5 档里点亮到当前 Lv（未到为 false → 暗色）。 */
  readonly levelPips: readonly boolean[];
  /** 不可升级技能的信息行（`心图 · 勇敢瑰宝解锁`）；普通攻击等为 null。 */
  readonly unlockNote: string | null;
  /** 当前威力倍率（Lv.1 = 1）。 */
  readonly powerMultiplier: number;
  /** `威力 ×1.00（基准）` / `威力 ×1.10（+10%）`。 */
  readonly powerText: string;
  /** 下一级倍率文案；满级或不可升级为 null。 */
  readonly nextPowerText: string | null;
  /** 情绪标签中文（`欢欣` / `愤怒` / `宁静`）；不可升级为空。 */
  readonly emotionLabels: readonly string[];
  readonly emissionText: string;
  readonly costs: readonly SkillCostRow[];
  /** 带情绪标签（可以升级）。 */
  readonly upgradable: boolean;
  readonly canUpgrade: boolean;
  /** 不可升级时给玩家看的原因；可升级为空串。 */
  readonly reason: string;
  readonly status: SkillUpgradeStatus;
}

/**
 * 当前角色的技能 id 列表（普通攻击在前，其后按存档技能 + 心图解禁技能；去重、跳过未知技能）。
 *
 * 心图技能（`player.pofu`）没有情绪标签，所以默认 Lv.1、不可升级，但必须出现在技能页。
 */
export function skillIdsFor(_run: RunStateV1, character: CharacterStateV1): string[] {
  const ids = [...new Set([PLAYER_SKILL_BASIC, ...effectiveSkillIds(character)])];
  return ids.filter((id) => SKILLS[id] !== undefined);
}

function multiplierText(multiplier: number): string {
  const percent = Math.round((multiplier - 1) * 100);
  return percent <= 0 ? '威力 ×1.00（基准）' : `威力 ×${multiplier.toFixed(2)}（+${percent}%）`;
}

/** 技能页的每一行（等级、标签、消耗、能否升级、原因）。 */
export function skillRows(run: RunStateV1, character: CharacterStateV1): SkillRow[] {
  return skillIdsFor(run, character).map((id) => {
    const def = SKILLS[id]!;
    const status = skillUpgradeStatus(run, character.id, id);
    const emotionLabels = (def.emotions ?? []).map((key) => emotionKindName(key));
    const next = status.nextPowerMultiplier;
    return {
      id,
      name: def.name,
      desc: def.desc,
      iconKey: skillIconKey(id),
      level: skillLevelOf(character, id),
      maxLevel: status.maxLevel,
      levelPips: skillLevelPips(skillLevelOf(character, id), status.maxLevel),
      unlockNote: skillUnlockNote(id),
      powerMultiplier: status.powerMultiplier,
      powerText: multiplierText(status.powerMultiplier),
      nextPowerText: next === null ? null : `下一级 ${multiplierText(next)}`,
      emotionLabels,
      emissionText: emotionLabels.length > 0 ? `情绪 · ${emotionLabels.join(' / ')}` : '情绪 · 无（不可升级）',
      costs: status.costs.map((cost) => ({
        id: cost.id,
        name: cost.name,
        emotion: cost.emotion,
        color: fragmentColor(cost.id),
        have: cost.have,
        need: cost.need,
        met: cost.have >= cost.need,
      })),
      upgradable: status.upgradable,
      canUpgrade: status.canUpgrade,
      reason: status.reason ? SKILL_UPGRADE_REASON_TEXT[status.reason] : '',
      status,
    };
  });
}

/* ------------------------------------------------------------------ *
 * 心图页（任务 3）：7 条分支 × 4 节点的状态、消耗与加成
 * ------------------------------------------------------------------ */

export interface HeartNodeRow {
  readonly id: string;
  readonly tierName: string;
  /** `+10`（勇敢瑰宝另带 `解锁破釜突刺`）。 */
  readonly bonusText: string;
  readonly attributeName: string;
  /** 解禁技能中文名；没有为 null。 */
  readonly grantSkillName: string | null;
  /** 消耗碎片中文名（`仁义的残片`）。 */
  readonly fragmentName: string;
  readonly have: number;
  readonly need: number;
  readonly unlocked: boolean;
  /** 前置已满足（可以消耗碎片点亮）。 */
  readonly available: boolean;
  readonly canUnlock: boolean;
  /** 节点状态文案：`已点亮` / `可点亮` / `未解锁` / `碎片不足`。 */
  readonly statusText: string;
}

export interface HeartBranchRow {
  readonly virtue: string;
  readonly name: string;
  readonly attribute: AttributeKey;
  readonly attributeName: string;
  /** 本分支已获得的加成合计。 */
  readonly bonus: number;
  /** `生命 +70`。 */
  readonly bonusText: string;
  readonly unlocked: number;
  readonly total: number;
  /** `2/4`。 */
  readonly progressText: string;
  readonly nodes: readonly HeartNodeRow[];
}

function heartNodeRow(run: RunStateV1, characterId: string, def: HeartNodeDef): HeartNodeRow {
  const status = heartNodeStatusOf(run, characterId, def.id);
  let statusText: string;
  if (status.unlocked) statusText = '已点亮';
  else if (status.reason === 'not-enough-fragments') statusText = '碎片不足';
  else if (status.reason === 'missing-prerequisite') statusText = '未解锁';
  else statusText = '可点亮';
  return {
    id: def.id,
    tierName: def.tierName,
    bonusText: `+${def.bonus}`,
    attributeName: def.attributeName,
    grantSkillName: def.grantedSkillName,
    fragmentName: def.fragmentName,
    have: status.have,
    need: status.need,
    unlocked: status.unlocked,
    available: status.state === 'available',
    canUnlock: status.canUnlock,
    statusText,
  };
}

/** 心图页的 7 条分支（每条 4 个节点）；没有角色数据时为空数组。 */
export function heartRows(run: RunStateV1 | null, characterId: string): HeartBranchRow[] {
  if (!run) return [];
  const character = run.party.find((entry) => entry.id === characterId);
  if (!character) return [];
  const nodes = character.heartNodes;
  const rows: HeartBranchRow[] = [];
  for (const summary of heartBranchSummaries(nodes)) {
    const branch = summary.branch;
    rows.push({
      virtue: branch.virtue,
      name: branch.name,
      attribute: branch.attribute,
      attributeName: branch.attributeName,
      bonus: summary.bonus,
      bonusText: `${branch.attributeName} +${summary.bonus}`,
      unlocked: summary.unlocked,
      total: summary.total,
      progressText: `${summary.unlocked}/${summary.total}`,
      nodes: branch.nodes.map((def) => heartNodeRow(run, characterId, def)),
    });
  }
  return rows;
}

/** 心图节点总数（页头「已点亮 3 / 28」用）。 */
export const HEART_TOTAL_NODES = HEART_NODES.length;

/** 当前已点亮节点数。 */
export function heartUnlockedCount(run: RunStateV1 | null, characterId: string): number {
  if (!run) return 0;
  const character = run.party.find((entry) => entry.id === characterId);
  if (!character) return 0;
  return heartBranchSummaries(character.heartNodes).reduce((sum, row) => sum + row.unlocked, 0);
}

/**
 * 页头那句「心图加成 · 生命 +70 · 攻击 +4」。
 *
 * 只由已点亮节点算出来（与 `statsForRun` 同一份 `heartStatsBonus`），
 * 所以点亮/读档后即时刷新，不需要另存一份摘要。
 */
export function heartBonusLine(run: RunStateV1 | null, characterId: string): string {
  const character = run?.party.find((entry) => entry.id === characterId);
  if (!character) return '心图加成 · 暂无';
  const bonus = heartStatsBonus(character.heartNodes);
  const parts = ATTRIBUTE_ORDER
    .filter((key) => (bonus[key] ?? 0) > 0)
    .map((key) => `${ATTRIBUTE_LABELS[key]} +${bonus[key]}`);
  return parts.length > 0 ? `心图加成 · ${parts.join(' · ')}` : '心图加成 · 暂无（点亮后直接进入战斗）';
}
