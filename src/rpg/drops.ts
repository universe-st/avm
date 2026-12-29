/**
 * 掉落（纯函数，2026-12-16 设计定稿）。
 *
 * 每条掉落只有一份真值：**敌人 codexId → 情绪碎片 ×1 + 识能碎屑 ×N**
 * （`docs/DESIGN-GROWTH.md` §4.1）。两条投放路径共用同一张表：
 * - 战斗胜利：按本场全部参战（含援军）敌人汇总，`applyDrops()` 自动进包；
 * - 背刺成功：按目标 `battleKind` 取同一份掉落，经 `grantDirectDrops()` **得手即直接入包**
 *   （2026-12-26 邮件 uid=284，不再落地拾取；仅写盘失败才由调用方落一条可拾取地面掉落兜底）。
 *
 * 这里不依赖 Phaser：场景只消费 `dropsFor*` / `applyDrops` / `grantDirectDrops` / `exchangeChips`，
 * 不在场景里另写数量表。掉落数量与档位**严格按设计表**，不要擅自加/减。
 */

import type { MapPoint } from '../map/types';
import { FRAGMENT_IDS, addFragments, fragmentName } from './fragments';
import {
  CHIP_EXCHANGE_VALUE,
  CHIP_ITEM_ID,
  ITEM_ORDER,
  itemDef,
} from './items';
import { addItem, itemCount, removeItem, type RunStateV1 } from './run-state';
import { KITCHEN_ENEMY_TEMPLATES, type KitchenEnemyKind } from '../battle/data/kitchen-battle';
import { CINING_ENEMY_TEMPLATES, type CiningEnemyKind } from '../battle/data/cining-battle';
import { CH01_KUNNING_GATE_BATTLE_ID } from '../battle/data/kunning-battle';
import type { BattleSetup } from '../battle/types';

/** 一份掉落：碎片按 `RunStateV1.fragments` 的 id，物品按 `RunStateV1.inventory` 的 id。 */
export interface DropBundle {
  readonly fragments: Readonly<Record<string, number>>;
  readonly items: Readonly<Record<string, number>>;
}

/** 空掉落（未知敌人 / 战败 / 没有可掉的东西）。 */
export const EMPTY_DROPS: DropBundle = { fragments: {}, items: {} };

interface EnemyDropEntry {
  /** 情绪/品格碎片 id；没有碎片只有碎屑的敌人写 null。 */
  readonly fragmentId: string | null;
  /** 识能碎屑数量。 */
  readonly chips: number;
}

/**
 * 敌人 codexId → 掉落（唯一真值，`DESIGN-GROWTH.md` §4.1 的表格逐行照抄）。
 *
 * 未知 codexId 一律空掉落（坏档 / 新章节的怪不会凭空发东西）。
 */
export const ENEMY_DROP_TABLE: Readonly<Record<string, EnemyDropEntry>> = {
  'cook-phantom': { fragmentId: 'emo.calm.shard', chips: 1 },
  'helper-phantom': { fragmentId: 'emo.joy.shard', chips: 1 },
  'eunuch-phantom': { fragmentId: 'emo.angry.shard', chips: 1 },
  'guard-phantom': { fragmentId: 'emo.worry.shard', chips: 1 },
  'shade-phantom': { fragmentId: 'emo.sad.shard', chips: 1 },
  /**
   * 慈宁宫「金吾卫」（2026-12-28 改名：codexId 改为 `guard-cining`）。
   *
   * 图鉴是独立身份：八向与数值沿用禁军，但图鉴不并进 `guard-phantom`（那是梦里的禁军幻影）；
   * 掉落按**正常幻影**：忧虑的残片 ×1 + 识能碎屑 ×1。
   */
  'guard-cining': { fragmentId: 'emo.worry.shard', chips: 1 },
  /** 矿工三单位（清除单元 / 巡逻单元 / 守卫单元）：统一勤奋的残片 ×1 + 识能碎屑 ×2。 */
  'miner.clear-unit': { fragmentId: 'virtue.diligent.shard', chips: 2 },
  'miner.patrol-unit': { fragmentId: 'virtue.diligent.shard', chips: 2 },
  'miner.guard-unit': { fragmentId: 'virtue.diligent.shard', chips: 2 },
  /** 蒋妃（Boss）：幸福的凝珠 ×1 + 识能碎屑 ×3（小兵掉落不另计）。 */
  jiangfei: { fragmentId: 'emo.happy.bead', chips: 3 },
};

function withCount(record: Readonly<Record<string, number>>, id: string, count: number): Record<string, number> {
  const add = Math.max(0, Math.floor(count));
  if (add <= 0) return { ...record };
  return { ...record, [id]: (record[id] ?? 0) + add };
}

/**
 * 合并多份掉落（同一 id 累加）。
 *
 * 空输入返回 `EMPTY_DROPS` 本身（调用方可以按引用判断「没有掉落」）。
 */
export function mergeDrops(drops: readonly DropBundle[]): DropBundle {
  if (drops.length === 0) return EMPTY_DROPS;
  const fragments: Record<string, number> = {};
  const items: Record<string, number> = {};
  for (const drop of drops) {
    for (const [id, count] of Object.entries(drop.fragments)) {
      const add = Math.max(0, Math.floor(count));
      if (add > 0) fragments[id] = (fragments[id] ?? 0) + add;
    }
    for (const [id, count] of Object.entries(drop.items)) {
      const add = Math.max(0, Math.floor(count));
      if (add > 0) items[id] = (items[id] ?? 0) + add;
    }
  }
  if (Object.keys(fragments).length === 0 && Object.keys(items).length === 0) return EMPTY_DROPS;
  return { fragments, items };
}

export function isEmptyDrops(drops: DropBundle): boolean {
  return Object.keys(drops.fragments).length === 0 && Object.keys(drops.items).length === 0;
}

/** 单只敌人的掉落；未知 codexId（含空串）→ 空掉落。 */
export function dropsForEnemy(codexId: string | null | undefined): DropBundle {
  const entry = typeof codexId === 'string' ? ENEMY_DROP_TABLE[codexId] : undefined;
  if (!entry) return EMPTY_DROPS;
  const fragments = entry.fragmentId === null ? {} : withCount({}, entry.fragmentId, 1);
  const items = withCount({}, CHIP_ITEM_ID, entry.chips);
  return { fragments, items };
}

/** 背刺来源：御膳房巡逻种类（`shade` 只在动态战斗编制里作为援军出现）。 */
export type KitchenDropKind = KitchenEnemyKind | 'shade';

/**
 * 按巡逻种类取掉落。
 *
 * codexId **只从 `KITCHEN_ENEMY_TEMPLATES[kind].type` 取**（唯一真值）：
 * 场景里 `KitchenEnemy.battleKind` 与战斗模板本来就是同一套判定，
 * 这里再手抄一份「cook → cook-phantom」迟早会和模板分叉。
 */
export function dropsForKitchenKind(kind: KitchenDropKind): DropBundle {
  if (kind === 'shade') return dropsForEnemy('shade-phantom');
  const template = KITCHEN_ENEMY_TEMPLATES[kind];
  return dropsForEnemy(template?.type);
}

/**
 * 慈宁宫巡逻种类 → 掉落（背刺与战斗胜利**同一张表**）。
 *
 * 与御膳房同一条规矩：codexId 只从模板的 `type` 取，不在场景里手抄
 * 「guard → guard-cining」。慈宁宫的金吾卫是**独立图鉴身份**（`guard-cining`），
 * 掉落按正常幻影：忧虑的残片 ×1 + 识能碎屑 ×1（与御膳房禁军同一张掉落）。
 */
export function dropsForCiningKind(kind: CiningEnemyKind): DropBundle {
  const template = CINING_ENEMY_TEMPLATES[kind];
  return dropsForEnemy(template?.type);
}

/** 汇总用的最小敌人形状：战斗编制（`codexId`）与带 id 的旧数据都吃得下。 */
export interface EncounterEnemy {
  readonly codexId?: string | null;
  readonly id?: string | null;
}

/** 本场敌人 key：优先 codexId，退回 id（`BattleUnitSetup` 的口径）。 */
export function dropKeyForEnemy(enemy: EncounterEnemy): string | null {
  const key = enemy.codexId ?? enemy.id ?? null;
  return typeof key === 'string' && key.length > 0 ? key : null;
}

type EncounterDropSetup = Pick<BattleSetup, 'id' | 'fixedDrops' | 'guardReinforce'>;

function dropsFromFixed(
  fixed: NonNullable<BattleSetup['fixedDrops']>,
): DropBundle {
  const fragments = withCount({}, fixed.fragmentId, fixed.fragmentCount);
  const items = withCount({}, CHIP_ITEM_ID, fixed.chips);
  if (Object.keys(fragments).length === 0 && Object.keys(items).length === 0) return EMPTY_DROPS;
  return { fragments, items };
}

/** 突围战（撤退/强制退出）不结算任何掉落；Boss 战固定掉落不累计随从。 */
function isKunningNoDropSetup(setup: EncounterDropSetup): boolean {
  return setup.guardReinforce !== undefined || setup.id === CH01_KUNNING_GATE_BATTLE_ID;
}

/**
 * 一场遭遇战的掉落：场上 + 援军逐个查表后汇总。
 *
 * 同一只怪只该出现一次（场上与 reserve 不重叠）；这里仍按「逐个 + 累加」处理，
 * 因为「两只御厨 = 两枚宁静残片」正是设计要的。
 *
 * 传入 `setup` 时优先按 setup 口径：
 * - 突围战（`guardReinforce` / gate id）→ 空掉落（撤退不判胜、不发奖励）；
 * - 带 `fixedDrops` 的 Boss 战 → 只给固定掉落（幸福的凝珠 ×1 + 识能碎屑 ×3）；
 * - 普通遭遇 → 逐敌汇总。
 *
 * 不传 `setup` 时也能识别 Boss：名单里含 `jiangfei` 就只返回蒋妃的固定掉落，
 * 不把残余太监/金吾卫的掉落重复算进去。
 */
export function dropsForEncounter(
  enemies: readonly EncounterEnemy[],
  setup?: EncounterDropSetup,
): DropBundle {
  if (setup) {
    if (isKunningNoDropSetup(setup)) return EMPTY_DROPS;
    if (setup.fixedDrops) return dropsFromFixed(setup.fixedDrops);
  }
  if (enemies.some((enemy) => dropKeyForEnemy(enemy) === 'jiangfei')) {
    return dropsForEnemy('jiangfei');
  }
  const perEnemy = enemies.map((enemy) => dropsForEnemy(dropKeyForEnemy(enemy)));
  return mergeDrops(perEnemy);
}

/** setup 版掉落入口（Boss 固定掉落 / 突围战空掉落 / 普通遭遇逐敌汇总）。 */
export function dropsForSetup(
  setup: EncounterDropSetup & {
    readonly enemies?: readonly EncounterEnemy[];
    readonly reserve?: readonly EncounterEnemy[];
  },
): DropBundle {
  if (isKunningNoDropSetup(setup)) return EMPTY_DROPS;
  if (setup.fixedDrops) return dropsFromFixed(setup.fixedDrops);
  return dropsForEncounter([...(setup.enemies ?? []), ...(setup.reserve ?? [])]);
}

/** 坤宁宫场景按 setup 结算时的显式别名（与 `dropsForSetup` 同一实现）。 */
export const dropsForKunningSetup = dropsForSetup;

/**
 * 掉落入包（纯归约，不写盘）。
 *
 * 碎片走 `addFragments`（0..99 上限），物品走 `addItem`（0..99 上限 + `new.<id>` 亮标）；
 * 未知物品 id 直接忽略，坏表不会把垃圾写进背包。
 */
export function applyDrops(run: RunStateV1, drops: DropBundle): RunStateV1 {
  let next = run;
  for (const [id, count] of Object.entries(drops.fragments)) {
    const fragments = addFragments(next.fragments, id, count);
    if (fragments !== next.fragments) next = { ...next, fragments };
  }
  for (const [id, count] of Object.entries(drops.items)) {
    if (!itemDef(id)) continue;
    next = addItem(next, id, count);
  }
  return next;
}

export interface ChipExchangeResult {
  readonly ok: boolean;
  /** 兑换后的 RunState；没兑换时原样返回。 */
  readonly run: RunStateV1;
  /** 这次换掉的碎屑数。 */
  readonly chips: number;
  /** 这次换到的零钱。 */
  readonly money: number;
}

/**
 * 把全部识能碎屑兑成零钱（1 枚 = 5 零钱，一次全换）。
 *
 * 同时清掉 `new.chip` 亮标（`removeItem` 已经处理）：库存空了还挂着「新」是坏状态。
 * 没有碎屑时不改任何东西，`ok: false`。
 */
export function exchangeChips(run: RunStateV1): ChipExchangeResult {
  const chips = itemCount(run, CHIP_ITEM_ID);
  if (chips <= 0) return { ok: false, run, chips: 0, money: 0 };
  const money = chips * CHIP_EXCHANGE_VALUE;
  const removed = removeItem(run, CHIP_ITEM_ID, chips);
  return { ok: true, run: { ...removed, money: removed.money + money }, chips, money };
}

/** 面板/世界层通用的一行掉落（名称已解析，UI 不再认识 id）。 */
export interface DropLine {
  readonly id: string;
  readonly name: string;
  readonly count: number;
  readonly kind: 'fragment' | 'item';
  /** `欢欣的残片 ×1`。 */
  readonly text: string;
}

/**
 * 掉落清单：碎片在前（按 56 件表顺序）、物品在后（按 `ITEM_ORDER`）。
 *
 * 顺序固定 = 同一场结算两次刷新不会让行跳来跳去。
 */
export function dropLines(drops: DropBundle): DropLine[] {
  const out: DropLine[] = [];
  for (const id of FRAGMENT_IDS) {
    const count = Math.max(0, Math.floor(drops.fragments[id] ?? 0));
    if (count <= 0) continue;
    out.push({ id, name: fragmentName(id), count, kind: 'fragment', text: `${fragmentName(id)} ×${count}` });
  }
  for (const id of ITEM_ORDER) {
    const count = Math.max(0, Math.floor(drops.items[id] ?? 0));
    if (count <= 0) continue;
    const def = itemDef(id);
    if (!def) continue;
    out.push({ id, name: def.name, count, kind: 'item', text: `${def.name} ×${count}` });
  }
  return out;
}

/** 一行文案（世界层提示 / 结算卡兜底文本）：`欢欣的残片 ×1 · 识能碎屑 ×1`。 */
export function dropSummaryText(drops: DropBundle): string {
  return dropLines(drops)
    .map((line) => line.text)
    .join(' · ');
}

/* ------------------------------------------------------------------ *
 * 背刺掉落直接入包（2026-12-26 邮件 uid=284 的唯一口径）
 * ------------------------------------------------------------------ */

/** 直接入包的结局：空掉落 / 已发过 / 已入包 / 写盘失败已落地面兜底。 */
export type DirectDropOutcome = 'empty' | 'duplicate' | 'granted' | 'fallback';

/** 写盘失败（已落一条可拾取地面掉落兜底）的统一提示。 */
export const DIRECT_DROP_FALLBACK_NOTE = '背刺奖励入包失败：存档写入失败，掉落已留在地上';

/** 兜底地面掉落在玩家按交互键重试入包失败时的统一提示。 */
export const DROP_RETRY_FAILED_NOTE = '拾取失败：存档写入失败';

/** 一行获得反馈：`已获得 欢欣的残片 ×1 · 识能碎屑 ×1`。 */
export function grantedDropNote(summary: string): string {
  return `已获得 ${summary}`;
}

/**
 * 背刺直接入包所需的场景钩子（只保留各场景无法共用的差异）。
 *
 * - `collect`：`FieldBag.collect()`（御膳房 / 慈宁宫同一入包路径；预览只改内存样本、不写盘）；
 * - `showCard`：`getExplorePickup(scene, reduced).showDrops(drops, at)`（「获得物品」卡片）；
 * - `notify`：一行反馈（御膳房 `flashKitchenNote` / 慈宁宫 `ctx.notify`）；
 * - `fallback`：写盘失败时落一条可拾取地面掉落（御膳房 `spawnGroundDrop` / 慈宁宫 `spawnLoot`）。
 */
export interface DirectDropHooks {
  readonly collect: (drops: DropBundle) => { readonly ok: boolean };
  readonly showCard: (drops: DropBundle, at: MapPoint) => void;
  readonly notify: (text: string) => void;
  readonly fallback: (drops: DropBundle, summary: string) => void;
}

/**
 * 背刺掉落直接入包的唯一策略（御膳房 / 慈宁宫共用；纯函数、不碰 Phaser / 存档）。
 *
 * 顺序：空掉落 → 已发过（`duplicate`，重进 / 重播幂等）→ `collect` 入包；
 * - 成功：`showCard(drops, at)` 播「获得物品」卡片 + `notify('已获得 …')`；
 * - 写盘失败：`fallback(drops, summary)` 落一条可拾取地面掉落 + `notify(失败提示)`，**不静默丢奖励**。
 * 返回结局供调用方记账（御膳房 `grantedBackstabDrops.add(sourceId)` 只在 `granted` 时做）。
 */
export function grantDirectDrops(
  drops: DropBundle,
  at: MapPoint,
  duplicate: boolean,
  hooks: DirectDropHooks,
): DirectDropOutcome {
  if (isEmptyDrops(drops)) return 'empty';
  if (duplicate) return 'duplicate';
  const summary = dropSummaryText(drops);
  const collected = hooks.collect(drops);
  if (!collected.ok) {
    hooks.fallback(drops, summary);
    hooks.notify(DIRECT_DROP_FALLBACK_NOTE);
    return 'fallback';
  }
  hooks.showCard(drops, at);
  hooks.notify(grantedDropNote(summary));
  return 'granted';
}
