import type { RunStateV1 } from './run-state';
import type { ChestResult } from './chest-rewards';
import { openFieldChest } from './chest-open';
import { kunningChestOpened, withKunningChestOpened } from '../app/kunning-state';

/**
 * 坤宁宫 22 个可选宝箱的纯逻辑（不依赖 Phaser）。
 *
 * 与慈宁宫箱子同口径：已领取记录存 `run.kunning.chests`，不写 `run.flags`
 * （`flags` 有 64 项上限）。坐标/碎屑数量属于地图数据（`KUNNING_CHESTS`），这里只吃结构；
 * 稳定 id + `run.chestSeed` 保证开箱顺序、读档、失败重试都不会改变同一箱的奖励。
 */

export interface KunningChestDef {
  readonly id: string;
  readonly at: readonly [number, number];
  readonly chips: number;
}

/** 一箱的完整开箱：校验 id/重复 → 整箱奖励 → 写已领取标记。失败时周目原样不动。 */
export function openKunningChest(
  run: RunStateV1,
  id: string,
  chests: readonly KunningChestDef[],
): ChestResult {
  return openFieldChest(run, id, chests, {
    isOpened: kunningChestOpened,
    withOpened: withKunningChestOpened,
  });
}
