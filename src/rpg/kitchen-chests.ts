import { KITCHEN_CHESTS } from '../map/rooms/ch01-kitchen-chests';
import type { RunStateV1 } from './run-state';
import type { ChestResult } from './chest-rewards';
import { openFieldChest } from './chest-open';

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

/** 通用开箱（`chest-open.ts`）：已开判定/写回仍走 `run.flags['chest.<id>']`。 */
export function openKitchenChest(run: RunStateV1, id: string): ChestResult {
  return openFieldChest(run, id, KITCHEN_CHESTS, {
    isOpened: chestOpened,
    withOpened: (next, chestId) => ({
      ...next,
      flags: { ...next.flags, [`chest.${chestId}`]: true },
    }),
  });
}
