import type { RunStateV1 } from './run-state';
import { grantChestRewards, type ChestResult, type FixedChestLoot } from './chest-rewards';

/**
 * 通用宝箱开箱口径（御膳房 / 慈宁宫 / 坤宁宫共用）：
 * 校验存在与未领取 → 按周目种子发整箱奖励 → 成功后才写「已领取」标记。
 *
 * 各图差异只在两处注入：
 * - `isOpened(run, id)`：已领取判定（御膳房查 `run.flags['chest.<id>']`，宫苑查 `run.maps[mapId].chests`）；
 * - `withOpened(run, id)`：成功后的不可变写回（同样分 flags / 地图快照）。
 *
 * 失败（未知 id / 重复领取 / 任一物品超 99）返回 `{ ok: false, message }`，原 `run` 不动：
 * `grantChestRewards` 只在副本上累加，`withOpened` 只在发奖成功后才调用。
 */

export interface OpenFieldChestOptions {
  /** 该箱是否已领取（周目真值）。 */
  readonly isOpened: (run: RunStateV1, id: string) => boolean;
  /** 发奖成功后的不可变写回：把 `id` 记入对应存储。 */
  readonly withOpened: (run: RunStateV1, id: string) => RunStateV1;
  /** 未知 id / 已领取时的提示文案；省略按 `'宝箱不可开启'`。 */
  readonly unavailableMessage?: string;
  /** 可选固定种子；省略取周目 `run.chestSeed ?? 0`（旧档缺种子按 0）。 */
  readonly seed?: number;
}

/** 一箱的完整开箱：校验 id/重复 → 整箱奖励 → 写已领取标记；任意失败原 `run` 不动。 */
export function openFieldChest<Chest extends { id: string; chips: number; fixed?: FixedChestLoot }>(
  run: RunStateV1,
  id: string,
  chests: readonly Chest[],
  options: OpenFieldChestOptions,
): ChestResult {
  const chest = chests.find((entry) => entry.id === id);
  if (!chest || options.isOpened(run, id)) {
    return { ok: false, message: options.unavailableMessage ?? '宝箱不可开启' };
  }
  const granted = grantChestRewards(run, id, chest.chips, options.seed ?? run.chestSeed ?? 0, chest.fixed);
  if (!granted.ok) return granted;
  return {
    ok: true,
    run: options.withOpened(granted.run, id),
    message: granted.message,
    rewards: granted.rewards,
  };
}
