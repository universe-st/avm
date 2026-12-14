import type { CharacterStateV1, RunStateV1 } from '../rpg/run-state';
import { itemCount, totalCrit } from '../rpg/run-state';
import { expProgress, statsForLevel } from '../rpg/level';
import {
  ATTRIBUTE_LABELS,
  ATTRIBUTE_ORDER,
  critChance,
  critDamageBonus,
  dodgeChance,
  type AttributeKey,
} from '../rpg/attributes';
import {
  ITEM_DEFS,
  ITEM_ORDER,
  MAX_ACTIVE_BUFFS,
  hasActiveBuff,
  itemUsableIn,
  type ItemDef,
  type ItemId,
} from '../rpg/items';
import { ZHOU_QUAN } from '../rpg/characters';
import { CHARACTER_COLORS } from '../theme/character-colors';
import { PORTRAIT_ASSET_KEYS, RPG_UI_ASSET_KEYS } from '../assets/keys';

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
    portraitKey: PORTRAIT_ASSET_KEYS.zhou,
    accent: CHARACTER_COLORS.zhou,
    name: ZHOU_QUAN.name,
    role: '梦域行者',
    avatarKey: RPG_UI_ASSET_KEYS.avatar.zhouQuan,
  },
};

export function characterUiInfo(id: string): CharacterUiInfo {
  return CHARACTER_UI[id] ?? { name: id, role: '梦域行者', avatarKey: RPG_UI_ASSET_KEYS.avatar.zhouQuan };
}

export interface AttributeCard {
  readonly key: AttributeKey;
  readonly label: string;
  readonly value: string;
  readonly short: string;
  readonly current: string;
  readonly formula: string;
  readonly emphasis: boolean;
  /** 本级相对上一级的基础成长，不含持续效果和战损。 */
  readonly growth: number;
}

const ATTRIBUTE_TEXT: Readonly<Record<AttributeKey, { readonly short: string; readonly formula: string }>> = {
  hp: {
    short: '归零则倒下；战斗之间的当前生命会延续，战败回满。',
    formula: '当前 HP / 最大 HP；升级时最大生命 +12，当前生命同步增加。',
  },
  atk: {
    short: '决定命中后的伤害基数。',
    formula: '伤害 = 攻击 × 技能倍率 × 背袭 − 目标防御；防御动作再 ×0.5。',
  },
  defense: {
    short: '被击中时平减伤害，不是百分比。',
    formula: '每点防御直接减伤；防御动作让最终伤害再减半。',
  },
  dodge: {
    short: '有相邻空位时，有一定概率闪开并免伤。',
    formula: '闪避率 = 1 − 200/(3x+200)；100 点 = 60%，永不 100%。',
  },
  crit: {
    short: '暴击点数决定暴击率与暴击伤害。',
    formula: '10 点 = 10% / ×1.20；100 点 = 80% / ×2.00；暴伤之后线性增加。',
  },
  spd: {
    short: '跑条速度，越快行动越多。',
    formula: '行动条 0..1000，每 tick 累加速度；先到 1000 行动。',
  },
  willpower: {
    short: '战斗意志上限；技能消耗意志，非攻击行动回复。',
    formula: '初始 2，每 10 级 +1；Lv.10 起为 3。',
  },
};

function pct(value: number): string {
  return `${Math.round(value * 1000) / 10}%`;
}

export function attributeCards(run: RunStateV1, character: CharacterStateV1): AttributeCard[] {
  const stats = statsForLevel(character.level);
  const previous = character.level > 1 ? statsForLevel(character.level - 1) : stats;
  const crit = totalCrit(run, character.id);
  return ATTRIBUTE_ORDER.map((key) => {
    const text = ATTRIBUTE_TEXT[key];
    let value = '';
    let short = text.short;
    let current = '';
    switch (key) {
      case 'hp':
        value = `${character.hp} / ${stats.hp}`;
        current = `当前 ${character.hp} / 最大 ${stats.hp}`;
        break;
      case 'crit':
        value = `${crit}`;
        short = `${pct(critChance(crit))} 暴击 · 伤害 ×${(1 + critDamageBonus(crit)).toFixed(2)}`;
        current = `${crit} 点 → ${pct(critChance(crit))} · ×${(1 + critDamageBonus(crit)).toFixed(2)}`;
        break;
      case 'dodge':
        value = `${stats.dodge}`;
        short = `${pct(dodgeChance(stats.dodge))} 闪避`;
        current = `${stats.dodge} 点 → ${pct(dodgeChance(stats.dodge))}`;
        break;
      case 'willpower':
        value = `${stats.willpower}`;
        short = `意志上限 ${stats.willpower}`;
        current = `意识强度 ${stats.willpower} → 意志上限 ${stats.willpower}`;
        break;
      case 'spd':
        value = `${stats.spd}`;
        current = `${stats.spd} 点 · 每 tick 累加 ${stats.spd}`;
        break;
      default:
        value = `${stats[key]}`;
        current = `${value} 点`;
        break;
    }
    return {
      key,
      label: ATTRIBUTE_LABELS[key],
      growth: stats[key] - previous[key],
      value,
      short,
      current,
      formula: text.formula,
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
  const stats = statsForLevel(character.level);
  const progress = expProgress(character.level, character.exp);
  const ui = characterUiInfo(character.id);
  const crit = totalCrit(run, character.id);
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
}

export const ITEM_ICON_KEYS: Readonly<Record<ItemId, string>> = {
  phone: RPG_UI_ASSET_KEYS.item.phone,
  spicy: RPG_UI_ASSET_KEYS.item.spicy,
  bun: RPG_UI_ASSET_KEYS.item.bun,
  flour: RPG_UI_ASSET_KEYS.item.flour,
};

function contextLabel(def: ItemDef): string {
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
    if (filter === 'all') return true;
    return def.kind === filter;
  }).map((id) => {
    const def = ITEM_DEFS[id];
    return {
      id,
      def,
      count: itemCount(run, id),
      contextLabel: contextLabel(def),
      iconKey: ITEM_ICON_KEYS[id],
    };
  });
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
