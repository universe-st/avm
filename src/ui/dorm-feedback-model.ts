import { ITEM_DEFS, ITEM_ORDER, type ItemId } from '../rpg/items';
import { itemCount, type RunStateV1 } from '../rpg/run-state';
import type { ChestReward } from '../rpg/chest-rewards';
import type { DropBundle } from '../rpg/drops';
import type { Ch01FlowState } from '../story/ch01-flow';

/** 追踪星与近身金圈由场景原有组件负责。普通调查只记本次在场期间。 */
export function dormMark(id: string, flow: Ch01FlowState, checked: boolean, looted: boolean,
  tracked: boolean, near: boolean): 'diamond' | 'repeat' | null {
  if (tracked) return null;
  if (flow.phase === 'prep') {
    if (id === 'zheng') return 'repeat';
    if (id !== 'bed' && id !== 'desk') return null;
    return looted || near ? null : 'diamond';
  }
  if (flow.phase !== 'explore') return null;
  if (id === 'zheng' ? flow.talkedZheng : checked) return 'repeat';
  return near ? null : 'diamond';
}

/** 一张「获得物品」卡片：`id` 必在背包物品表（`ITEM_DEFS`）里。 */
export interface PickupRow {
  readonly id: ItemId;
  readonly count: number;
}

/** 只消费已成功入包的增量，不从对话、旧档或「新」徽记反推奖励。 */
export function pickupRows(before: RunStateV1, after: RunStateV1): PickupRow[] {
  return ITEM_ORDER.map(id => ({ id, count: itemCount(after, id) - itemCount(before, id) }))
    .filter(row => row.count > 0);
}

/** 计数表 → 按 `ITEM_ORDER` 排好的卡片行（同一 id 累加、≤0 与非物品 id 丢弃）。 */
function rowsFromCounts(raw: Readonly<Record<string, number>>): PickupRow[] {
  const out: PickupRow[] = [];
  for (const id of ITEM_ORDER) {
    const count = Math.max(0, Math.floor(Number(raw[id] ?? 0)));
    if (count > 0 && ITEM_DEFS[id]) out.push({ id, count });
  }
  return out;
}

/**
 * 宝箱 `ChestReward[]` → 寝室同款物品卡片行（邮件 uid=263）。
 *
 * 箱子固定发「识能碎屑 ×N」+ 可能的随机零食 ×1；数量按 id 合并、按 `ITEM_ORDER` 排，
 * 与寝室 `pickupRows` 同一顺序。纯映射，不读写背包/存档。
 */
export function chestPickupRows(rewards: readonly ChestReward[]): PickupRow[] {
  const counts: Record<string, number> = {};
  for (const reward of rewards) {
    if (!reward || !(reward.id in ITEM_DEFS)) continue;
    const count = Math.max(0, Math.floor(Number(reward.count) || 0));
    if (count > 0) counts[reward.id] = (counts[reward.id] ?? 0) + count;
  }
  return rowsFromCounts(counts);
}

/**
 * 地面掉落 `DropBundle` → 物品卡片行（只取背包物品，含识能碎屑；情绪/品格碎片不是背包物品，
 * 仍由原有提示/结算承载，不塞进 `ITEM_DEFS` 卡片）。
 */
export function dropPickupRows(drops: DropBundle): PickupRow[] {
  return rowsFromCounts(drops?.items ?? {});
}

const PICKUP_RISE = 360;

/** 图标落卡后 420ms 内滚到真实增量，余下阅读时间保持终值。 */
export function pickupCount(count: number, age: number, reduced: boolean): number {
  return reduced ? count : Math.max(0, Math.min(count, Math.floor((age - PICKUP_RISE) * count / 420)));
}

export function pickupFrame(age: number, reduced: boolean) {
  const rise = reduced ? 0 : PICKUP_RISE;
  const read = 1650;
  const fly = reduced ? 0 : 340;
  if (age < rise) return { phase: 'rise', progress: age / rise } as const;
  if (age < rise + read) return { phase: 'read', progress: 1 } as const;
  if (age < rise + read + fly) return { phase: 'fly', progress: Math.min(1, (age - rise - read) / (fly - 50)) } as const;
  return null;
}
