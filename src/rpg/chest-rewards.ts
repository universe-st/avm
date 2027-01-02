import { hashSeed, mulberry32, randomInt } from '../dev/random';
import { CHIP_ITEM_ID, ITEM_DEFS, type ItemId } from './items';
import { addItem, itemCount, type RunStateV1 } from './run-state';
import { addFragments, fragmentCount, fragmentName } from './fragments';

/** 指定后不再抽随机零食；芯片仍由 chest.chips 唯一定义。 */
export interface FixedChestLoot {
  readonly item?: Exclude<ItemId, 'chip' | 'phone'>;
  readonly fragment?: string;
  readonly count: number;
}

/**
 * 宝箱奖励的公共口径（御膳房 / 慈宁宫共用）。
 *
 * 拆出来的原因：两个区域的箱子规则完全相同（固定识能碎屑 + 种子抽取的随机额外物品、
 * 99 件上限、整箱原子），但「已领取」的存法不同——
 * - 御膳房 15 箱写 `run.flags['chest.<id>']`；
 * - 慈宁宫 20 箱写 `run.cining.chests`（不占 `run.flags` 的 64 项上限，避免与其它 flag 抢桶）。
 * 所以这里**只发奖励、不写标记**，标记由各自的调用方在成功之后一次写入。
 */

const EXTRAS = ['nuggets', 'bun', 'cola', 'flour', 'spicy'] as const satisfies readonly ItemId[];

/** 20 等份，前 15 份每种占 3 份，最后 5 份只发碎屑。旧档缺种子固定按 0。 */
export function chestExtra(seed: number, id: string): ItemId | undefined {
  const next = mulberry32(hashSeed(`${seed}:${id}`));
  return EXTRAS[Math.floor(randomInt(next, 0, 19) / 3)];
}

/** 一箱里真实发到背包的奖励条目（表现层据此播真实物品图标，不再解析提示文案）。 */
export interface ChestReward {
  readonly id: ItemId;
  readonly count: number;
}

export type ChestResult =
  | {
      readonly ok: true;
      readonly run: RunStateV1;
      readonly message: string;
      readonly rewards: readonly ChestReward[];
    }
  | { readonly ok: false; readonly message: string };

/**
 * 发一箱奖励。**先在副本上校验整份增量**，避免 `addItem` 把超限物品截到 99 之后
 * 仍然核销宝箱（那等于把奖励吞了）。任一物品会超过 99 就整箱失败、返回中文原因。
 */
export function grantChestRewards(
  run: RunStateV1,
  id: string,
  chips: number,
  seed = run.chestSeed ?? 0,
  fixed?: FixedChestLoot,
): ChestResult {
  const extra = fixed ? fixed.item : chestExtra(seed, id);
  const rewards: ChestReward[] = chips > 0 ? [{ id: CHIP_ITEM_ID, count: chips }] : [];
  if (extra) rewards.push({ id: extra, count: fixed?.count ?? 1 });
  let next = run;
  const labels: string[] = [];
  if (fixed?.fragment) {
    const fragments = addFragments(run.fragments, fixed.fragment, fixed.count);
    const name = fragmentName(fixed.fragment);
    if (fragmentCount(fragments, fixed.fragment) - fragmentCount(run.fragments, fixed.fragment) !== fixed.count) {
      return { ok: false, message: `${name}将超上限，请先合成` };
    }
    labels.push(`${name} ×${fixed.count}`);
    next = { ...next, fragments };
  }
  for (const reward of rewards) {
    next = addItem(next, reward.id, reward.count);
    if (itemCount(next, reward.id) - itemCount(run, reward.id) !== reward.count) {
      const action = reward.id === CHIP_ITEM_ID ? '请先兑换' : '请先腾出容量';
      return { ok: false, message: `${ITEM_DEFS[reward.id].name}将超上限，${action}` };
    }
    labels.push(`${ITEM_DEFS[reward.id].name} ×${reward.count}`);
  }
  return {
    ok: true,
    run: next,
    message: '获得 ' + labels.join(' · '),
    rewards,
  };
}
