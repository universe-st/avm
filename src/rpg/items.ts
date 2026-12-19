/**
 * 物品定义与效果（纯函数）。
 *
 * 三个使用入口互斥：
 * - `field`：探索 / 准备阶段的背包；
 * - `battle`：战斗底部「物品」按钮（不含攻击道具）；
 * - `attack`：点「攻击」后的技能窗道具页（算作攻击）。
 *
 * 持续型探索 buff 的规则（用户 2026-11-30 拍板）：
 * - 最多同时生效 3 个；
 * - 同名效果未消失前不能再次使用；
 * - 每次战斗结束（胜或败）剩余场次 −1，到 0 移除。
 *
 * 2026-12-19：数值与持续场次**由物品定义（`ItemDef.fieldBuff`）驱动**，
 * 不再在 `planFieldUse` 里写死辣条。旧档读档时也按同一条定义恢复数值。
 */

export type ItemId = 'phone' | 'spicy' | 'nuggets' | 'cola' | 'bun' | 'flour' | 'chip';
/**
 * 物品大类。
 *
 * `exchange` 是 2026-12-16 加的一类：**不是战斗消耗品**，只在物品详情里兑换
 * （识能碎屑 → 零钱）。它没有 field/battle/attack 任何一个上下文，
 * 所以战斗物品窗与攻击道具窗天然拿不到它（两处都按上下文 + `consumable` 过滤）。
 */
export type ItemKind = 'story' | 'consumable' | 'exchange';
export type ItemContext = 'field' | 'battle' | 'attack' | 'story';

/**
 * 探索型持续效果（战斗外使用、按场次消耗）。
 *
 * 三个加成字段互不排斥：辣条只加暴击，麦乐鸡只加防御，可乐只加速度；
 * 以后要加复合道具也不用改战斗/面板代码。
 */
export interface FieldBuff {
  readonly battles: number;
  readonly critBonus: number;
  readonly defenseBonus: number;
  readonly spdBonus: number;
}

export interface ItemDef {
  readonly id: ItemId;
  readonly name: string;
  readonly kind: ItemKind;
  readonly contexts: readonly ItemContext[];
  /** 背包里的一句话说明（功能向，战斗物品窗使用）。 */
  readonly desc: string;
  /** 物品详情页的“介绍”文案（风味向）。 */
  readonly lore: string;
  /** 战斗 / 攻击时给 UI 的短标签。 */
  readonly useLabel: string;
  /** 探索中使用后产生的持续效果；只有 `contexts` 含 `field` 的消耗品才有。 */
  readonly fieldBuff?: FieldBuff;
}

export interface ActiveBuff {
  readonly id: string;
  readonly itemId: ItemId;
  readonly name: string;
  /** 暴击点数。旧档 / 旧测试字段，创建时始终存在（没有暴击加成为 0）。 */
  readonly critBonus: number;
  /** 防御点数（麦乐鸡）；旧档没有该字段时按 0 读。 */
  readonly defenseBonus?: number;
  /** 速度点数（可乐）；旧档没有该字段时按 0 读。 */
  readonly spdBonus?: number;
  readonly battlesLeft: number;
}

export const MAX_ACTIVE_BUFFS = 3;
export const SPICY_BUFF_BATTLES = 5;
export const SPICY_CRIT_BONUS = 3;
export const NUGGETS_BUFF_BATTLES = 3;
export const NUGGETS_DEFENSE_BONUS = 2;
export const COLA_BUFF_BATTLES = 3;
export const COLA_SPD_BONUS = 3;
export const FLOUR_CRIT_DOWN = 3;
/** 小馒头固定回复量（2026-12-01 用户要求：不要按最大生命百分比，前期太强）。 */
export const BUN_HEAL = 20;
/** 识能碎屑的物品 id（掉落与兑换共用；不要在场景里再写一遍字符串）。 */
export const CHIP_ITEM_ID = 'chip';
/** 兑换价（`docs/DESIGN-GROWTH.md` §4.3：1 枚 = 5 零钱）。 */
export const CHIP_EXCHANGE_VALUE = 5;

const SPICY_FIELD_BUFF: FieldBuff = {
  battles: SPICY_BUFF_BATTLES,
  critBonus: SPICY_CRIT_BONUS,
  defenseBonus: 0,
  spdBonus: 0,
};

const NUGGETS_FIELD_BUFF: FieldBuff = {
  battles: NUGGETS_BUFF_BATTLES,
  critBonus: 0,
  defenseBonus: NUGGETS_DEFENSE_BONUS,
  spdBonus: 0,
};

const COLA_FIELD_BUFF: FieldBuff = {
  battles: COLA_BUFF_BATTLES,
  critBonus: 0,
  defenseBonus: 0,
  spdBonus: COLA_SPD_BONUS,
};

export const ITEM_DEFS: Readonly<Record<ItemId, ItemDef>> = {
  phone: {
    id: 'phone',
    name: '手机',
    kind: 'story',
    contexts: ['story'],
    desc: '剧情道具，可在菜单中查看。',
    lore: '拿零花钱买的手机，\n学校里不让用，\n但还是偷偷带着。',
    useLabel: '查看',
  },
  spicy: {
    id: 'spicy',
    name: '乃龙辣条',
    kind: 'consumable',
    contexts: ['field'],
    desc: `接下来 ${SPICY_FIELD_BUFF.battles} 场战斗\n暴击点数 +${SPICY_FIELD_BUFF.critBonus}`,
    lore: '即便吃一口要喝两大杯水，\n你还是很爱吃。',
    useLabel: '使用',
    fieldBuff: SPICY_FIELD_BUFF,
  },
  nuggets: {
    id: 'nuggets',
    name: '麦乐鸡',
    kind: 'consumable',
    contexts: ['field'],
    desc: `接下来 ${NUGGETS_FIELD_BUFF.battles} 场战斗\n防御 +${NUGGETS_FIELD_BUFF.defenseBonus}`,
    lore: '炸得金黄酥脆的鸡块，\n蘸甜酸酱最好吃。\n梦里居然还是热的。',
    useLabel: '使用',
    fieldBuff: NUGGETS_FIELD_BUFF,
  },
  cola: {
    id: 'cola',
    name: '可乐',
    kind: 'consumable',
    contexts: ['field'],
    desc: `接下来 ${COLA_FIELD_BUFF.battles} 场战斗\n战斗速度 +${COLA_FIELD_BUFF.spdBonus}`,
    lore: '冰过的汽水，\n拧开时还会冒气。\n梦里喝不出味道。',
    useLabel: '使用',
    fieldBuff: COLA_FIELD_BUFF,
  },
  bun: {
    id: 'bun',
    name: '喵仔小馒头',
    kind: 'consumable',
    contexts: ['battle'],
    desc: `战斗时使用\n恢复固定 ${BUN_HEAL} 点生命\n消耗回合，回复 1 点意志`,
    lore: '便宜的小甜点，脆脆的，\n有奶香味。',
    useLabel: '使用',
  },
  flour: {
    id: 'flour',
    name: '方便面粉包',
    kind: 'consumable',
    contexts: ['attack'],
    desc: '攻击时使用\n攻击力 50% 伤害（平减防御）\n目标暴击点 −3',
    lore: '之所以会剩下这个，\n还不是因为你饿急的时候\n把方便面饼生啃了。',
    useLabel: '投掷',
  },
  chip: {
    id: 'chip',
    name: '识能碎屑',
    kind: 'exchange',
    // 故意没有任何使用上下文：它不进战斗物品窗，也不进攻击道具窗（DESIGN-GROWTH §4.3）。
    contexts: [],
    desc: `梦域的一次性结算凭证\n1 枚 = ${CHIP_EXCHANGE_VALUE} 零钱\n在物品详情里兑换`,
    lore: '矿工身上的信息态编号，\n解离即核销。\n梦醒之后，它只值一点零钱。',
    useLabel: '兑换',
  },
};

export const ITEM_ORDER: readonly ItemId[] = ['phone', 'spicy', 'nuggets', 'cola', 'bun', 'flour', 'chip'];

export function itemDef(id: string): ItemDef | null {
  return Object.hasOwn(ITEM_DEFS, id) ? ITEM_DEFS[id as ItemId] : null;
}

export function isItemId(value: unknown): value is ItemId {
  return typeof value === 'string' && Object.hasOwn(ITEM_DEFS, value);
}

export function itemUsableIn(id: string, context: ItemContext): boolean {
  const def = itemDef(id);
  return def !== null && def.contexts.includes(context);
}

/** 小馒头回复量：固定值，不随最大生命/等级成长。 */
export function healAmount(): number {
  return BUN_HEAL;
}

/** 面粉包伤害：半攻平减防御；防御动作再减半；最低 1。 */
export function flourDamage(atk: number, defense: number, guarding: boolean): number {
  const raw = Math.max(0, Math.round(Math.max(0, atk) * 0.5) - Math.max(0, defense));
  const afterGuard = guarding ? raw * 0.5 : raw;
  return Math.max(1, Math.round(afterGuard));
}

export function activeCritBonus(buffs: readonly ActiveBuff[]): number {
  return activeBuffBonus(buffs, 'critBonus');
}

/** 活跃 buff 的某一项加成合计（缺省字段按 0；负数视为 0）。 */
export function activeBuffBonus(
  buffs: readonly ActiveBuff[],
  key: 'critBonus' | 'defenseBonus' | 'spdBonus',
): number {
  return buffs.reduce((sum, buff) => sum + Math.max(0, buff[key] ?? 0), 0);
}

export function activeDefenseBonus(buffs: readonly ActiveBuff[]): number {
  return activeBuffBonus(buffs, 'defenseBonus');
}

export function activeSpdBonus(buffs: readonly ActiveBuff[]): number {
  return activeBuffBonus(buffs, 'spdBonus');
}

/** 单个 buff 的加成文案（只列非零项）：`暴击 +3` / `防御 +2、速度 +3`。 */
export function buffBonusText(buff: ActiveBuff, separator = '、'): string {
  const parts: string[] = [];
  if (buff.critBonus > 0) parts.push(`暴击 +${buff.critBonus}`);
  if ((buff.defenseBonus ?? 0) > 0) parts.push(`防御 +${buff.defenseBonus}`);
  if ((buff.spdBonus ?? 0) > 0) parts.push(`速度 +${buff.spdBonus}`);
  return parts.length > 0 ? parts.join(separator) : '无增益';
}

/**
 * 战斗顶栏的增益短标签。
 *
 * 只有一种效果时直接写它的加成（`防御 +2`）；两种以上才收成 `增益 ×N`，
 * 具体加成点进状态窗看——这样不会把窄条撑爆，也不会为了省地方把「防御」写成「暴击」。
 */
export function buffHudLabel(buffs: readonly ActiveBuff[]): string {
  if (buffs.length === 0) return '';
  if (buffs.length === 1) return buffBonusText(buffs[0]!);
  return `增益 ×${buffs.length}`;
}

export function hasActiveBuff(buffs: readonly ActiveBuff[], itemId: ItemId): boolean {
  return buffs.some((buff) => buff.itemId === itemId);
}

export type FieldUseFailure =
  | 'not-found'
  | 'not-consumable'
  | 'not-field'
  | 'not-enough'
  | 'same-buff'
  | 'too-many-buffs';

export type FieldUseResult =
  | { readonly ok: true; readonly runBuffs: readonly ActiveBuff[] }
  | { readonly ok: false; readonly reason: FieldUseFailure };

/**
 * 判断探索中使用某道具的结果（不修改背包；调用方拿到 buff 后再扣数量）。
 */
export function planFieldUse(
  itemId: string,
  count: number,
  activeBuffs: readonly ActiveBuff[],
): FieldUseResult {
  const def = itemDef(itemId);
  if (!def) return { ok: false, reason: 'not-found' };
  if (def.kind !== 'consumable') return { ok: false, reason: 'not-consumable' };
  if (!def.contexts.includes('field')) return { ok: false, reason: 'not-field' };
  if (count <= 0) return { ok: false, reason: 'not-enough' };
  if (hasActiveBuff(activeBuffs, def.id)) return { ok: false, reason: 'same-buff' };
  if (activeBuffs.length >= MAX_ACTIVE_BUFFS) return { ok: false, reason: 'too-many-buffs' };

  const spec = def.fieldBuff;
  if (!spec) return { ok: false, reason: 'not-field' };
  const buff: ActiveBuff = {
    id: def.id,
    itemId: def.id,
    name: def.name,
    critBonus: spec.critBonus,
    defenseBonus: spec.defenseBonus,
    spdBonus: spec.spdBonus,
    battlesLeft: spec.battles,
  };
  return { ok: true, runBuffs: [...activeBuffs, buff] };
}

/** 战斗结束：所有持续 buff 场次 −1，归零移除。 */
export function tickActiveBuffs(buffs: readonly ActiveBuff[]): ActiveBuff[] {
  return buffs
    .map((buff) => ({ ...buff, battlesLeft: buff.battlesLeft - 1 }))
    .filter((buff) => buff.battlesLeft > 0);
}
