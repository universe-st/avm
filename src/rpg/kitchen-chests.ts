import { KITCHEN_CHESTS } from '../map/rooms/ch01-kitchen-chests';
import type { RunStateV1 } from './run-state';
import { grantChestRewards, type ChestResult } from './chest-rewards';

/**
 * 御膳房 15 个一次性宝箱。
 *
 * 奖励规则与「已领取」的写法：
 * - 奖励口径在 `chest-rewards.ts`（慈宁宫复用同一份：种子 + 稳定 id 抽额外物品、99 上限、整箱原子）；
 * - 已领取写 `run.flags['chest.<id>']`（御膳房箱数少，15 项不会顶到 `sanitizeFlags()` 的 64 项上限；
 *   慈宁宫 20 箱不走 flags，见 `rpg/cining-chests.ts`）。
 */

export { chestExtra, type ChestResult, type ChestReward } from './chest-rewards';

export function chestOpened(run: RunStateV1, id: string): boolean {
  return run.flags[`chest.${id}`] === true;
}

/** 先在副本校验整份奖励的增量，避免 addItem 截断超限物品后误核销宝箱。 */
export function openKitchenChest(run: RunStateV1, id: string): ChestResult {
  const chest = KITCHEN_CHESTS.find(entry => entry.id === id);
  if (!chest || chestOpened(run, id)) return { ok: false, message: '宝箱不可开启' };
  const granted = grantChestRewards(run, id, chest.chips, run.chestSeed ?? 0);
  if (!granted.ok) return granted;
  return {
    ok: true,
    run: { ...granted.run, flags: { ...granted.run.flags, [`chest.${id}`]: true } },
    message: granted.message,
    rewards: granted.rewards,
  };
}
