import { hashSeed, mulberry32, randomInt } from '../dev/random';
import { KITCHEN_CHESTS } from '../map/rooms/ch01-kitchen-chests';
import { CHIP_ITEM_ID, ITEM_DEFS, type ItemId } from './items';
import { addItem, itemCount, type RunStateV1 } from './run-state';

const EXTRAS = ['nuggets', 'bun', 'cola', 'flour', 'spicy'] as const satisfies readonly ItemId[];

export function chestOpened(run: RunStateV1, id: string): boolean {
  return run.flags[`chest.${id}`] === true;
}

/** 20 等份，前 15 份每种占 3 份，最后 5 份只发碎屑。旧档缺种子固定按 0。 */
export function chestExtra(seed: number, id: string): ItemId | undefined {
  const next = mulberry32(hashSeed(`${seed}:${id}`));
  return EXTRAS[Math.floor(randomInt(next, 0, 19) / 3)];
}

export type ChestResult =
  | { readonly ok: true; readonly run: RunStateV1; readonly message: string }
  | { readonly ok: false; readonly message: string };

/** 先在副本校验整份奖励的增量，避免 addItem 截断超限物品后误核销宝箱。 */
export function openKitchenChest(run: RunStateV1, id: string): ChestResult {
  const chest = KITCHEN_CHESTS.find(entry => entry.id === id);
  if (!chest || chestOpened(run, id)) return { ok: false, message: '宝箱不可开启' };
  const extra = chestExtra(run.chestSeed ?? 0, id);
  const rewards: [ItemId, number][] = [[CHIP_ITEM_ID, chest.chips]];
  if (extra) rewards.push([extra, 1]);
  let next = run;
  for (const [key, count] of rewards) {
    next = addItem(next, key, count);
    if (itemCount(next, key) - itemCount(run, key) !== count) {
      const action = key === CHIP_ITEM_ID ? '请先兑换' : '请先腾出容量';
      return { ok: false, message: `${ITEM_DEFS[key].name}将超上限，${action}` };
    }
  }
  return {
    ok: true,
    run: { ...next, flags: { ...next.flags, [`chest.${id}`]: true } },
    message: '获得 ' + rewards.map(([key, count]) => `${ITEM_DEFS[key].name} ×${count}`).join(' · '),
  };
}
