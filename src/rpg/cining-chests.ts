import type { RunStateV1 } from './run-state';
import { grantChestRewards, type ChestResult } from './chest-rewards';
import { ciningChestOpened, withCiningChestOpened } from '../app/cining-state';

/**
 * 慈宁宫 20 个可选宝箱的纯逻辑（不依赖 Phaser）。
 *
 * 与御膳房箱子的差异只有一个：**已领取记录存 `run.cining.chests`，不写 `run.flags`**。
 * 理由：`run.flags` 有 64 项上限（`sanitizeFlags()`），与御膳房 15 个箱子标记、`new.*` 物品亮标
 * 以及其它系统共用同一个桶；15 + 20 本身不到 64，但继续叠加就可能触顶。慈宁宫把开箱记录
 * 与门桥/四狮/钥匙/探索一起放独立的 `run.cining` 白名单快照，不抢 flag 名额。
 *
 * 坐标/碎屑数量属于地图数据（C1 的 `CINING_CHESTS`），这里只吃结构；
 * 稳定 id + `run.chestSeed` 保证开箱顺序、读档、失败重试都不会改变同一箱的奖励。
 */

export interface CiningChestDef {
  readonly id: string;
  readonly at: readonly [number, number];
  readonly chips: number;
}

/** 一箱的完整开箱：校验 id/重复 → 整箱奖励 → 写已领取标记。失败时周目原样不动。 */
export function openCiningChest(
  run: RunStateV1,
  id: string,
  chests: readonly CiningChestDef[],
): ChestResult {
  const chest = chests.find((entry) => entry.id === id);
  if (!chest || ciningChestOpened(run, id)) return { ok: false, message: '宝箱不可开启' };
  const granted = grantChestRewards(run, id, chest.chips);
  if (!granted.ok) return granted;
  return {
    ok: true,
    run: withCiningChestOpened(granted.run, id),
    message: granted.message,
    rewards: granted.rewards,
  };
}
