import { afterEach, describe, expect, it, vi } from 'vitest';
import { FieldBag } from '../src/app/field-bag';
import { ciningChestOpened, readCiningSnapshot } from '../src/app/cining-state';
import { loadRunState, resetRunState, serializeRunState } from '../src/app/run-store';
import { chestExtra } from '../src/rpg/chest-rewards';
import { openCiningChest, type CiningChestDef } from '../src/rpg/cining-chests';
import { ITEM_DEFS, type ItemId } from '../src/rpg/items';
import { isNewItem, itemCount, normalizeRunState, starterRun, type RunStateV1 } from '../src/rpg/run-state';

afterEach(() => vi.unstubAllGlobals());

/** 与 `PLAN-CINING-PALACE.md` §4.2 同构的 20 箱（坐标/碎屑最终以 C1 的 `CINING_CHESTS` 为准）。 */
const CHESTS: readonly CiningChestDef[] = Array.from({ length: 20 }, (_, index) => ({
  id: `ch01.cining.${String(index + 1).padStart(2, '0')}`,
  at: [10 + (index % 5), 20 + Math.floor(index / 5)] as const,
  chips: index % 3 === 0 ? 3 : index % 2 === 0 ? 2 : 1,
}));

const first = CHESTS[0]!.id;

function open(run: RunStateV1, id: string): RunStateV1 {
  const result = openCiningChest(run, id, CHESTS);
  if (!result.ok) throw Error(result.message);
  return result.run;
}

function memoryLocal() {
  const map = new Map<string, string>();
  const setItem = vi.fn((key: string, value: string) => {
    map.set(key, value);
  });
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem,
    removeItem: (key: string) => map.delete(key),
    map,
  };
}

describe('慈宁宫 20 个宝箱', () => {
  it('只认表内 id 与未开过的箱子', () => {
    const run = starterRun();
    expect(openCiningChest(run, 'ch01.cining.99', CHESTS).ok).toBe(false);
    expect(openCiningChest(run, 'unknown', CHESTS).ok).toBe(false);
    const next = open(run, first);
    expect(openCiningChest(next, first, CHESTS).ok).toBe(false);
    expect(readCiningSnapshot(next).chests).toEqual([first]);
  });

  it('种子 + 稳定 id：开箱顺序不影响奖励，旧档缺种子按 0', () => {
    const forward = CHESTS.reduce<RunStateV1>((run, chest) => open(run, chest.id), {
      ...starterRun(),
      chestSeed: 4242,
    });
    const reverse = [...CHESTS].reverse().reduce<RunStateV1>((run, chest) => open(run, chest.id), {
      ...starterRun(),
      chestSeed: 4242,
    });
    expect(forward.inventory).toEqual(reverse.inventory);
    expect([...readCiningSnapshot(forward).chests].sort()).toEqual(
      [...readCiningSnapshot(reverse).chests].sort(),
    );
    // 序列化往返后仍完全一致（读档不重抽）。
    const kept = normalizeRunState(JSON.parse(serializeRunState(forward)))!;
    expect(kept.inventory).toEqual(forward.inventory);
    expect(readCiningSnapshot(kept).chests).toEqual(readCiningSnapshot(forward).chests);
    // 缺 seed 的旧档按 0 复现。
    const legacyA = open({ ...starterRun(), chestSeed: undefined }, first);
    const legacyB = open({ ...starterRun() }, first);
    expect(legacyA.inventory).toEqual(legacyB.inventory);
  });

  it('每箱保底碎屑，额外物品同一 seed 不变、每次至多一件', () => {
    for (const chest of CHESTS) {
      for (let seed = 0; seed < 20; seed += 1) {
        const run = open({ ...starterRun(), chestSeed: seed }, chest.id);
        const extra = chestExtra(seed, chest.id);
        expect(itemCount(run, 'chip')).toBe(chest.chips);
        expect(isNewItem(run, 'chip')).toBe(true);
        expect(run.inventory).toEqual({
          phone: 1,
          chip: chest.chips,
          ...(extra ? { [extra]: 1 } : {}),
        });
      }
    }
    const extras = new Set<string | undefined>();
    for (let seed = 0; seed < 100; seed += 1) extras.add(chestExtra(seed, first));
    expect(extras).toEqual(new Set(['nuggets', 'bun', 'cola', 'flour', 'spicy', undefined]));
  });

  it('容量 99：超量整箱保留，腾出空间后仍拿原奖励', () => {
    const large = CHESTS.find((chest) => chest.chips === 3)!;
    const overflow = { ...starterRun(), inventory: { chip: 97 } };
    const result = openCiningChest(overflow, large.id, CHESTS);
    expect(result.ok).toBe(false);
    expect(ciningChestOpened(overflow, large.id)).toBe(false);
    // 腾到 96 → 99 刚好装得下。
    const fits = open({ ...starterRun(), inventory: { chip: 96 }, chestSeed: 0 }, large.id);
    expect(itemCount(fits, 'chip')).toBe(99);
  });

  it('ChestResult.rewards 给出真实发放的逐项奖励且失败不带 rewards', () => {
    const box = CHESTS[0]!;
    let sawExtra = false;
    let sawChipsOnly = false;
    for (let seed = 0; seed < 60; seed += 1) {
      const run = { ...starterRun(), chestSeed: seed };
      const result = openCiningChest(run, box.id, CHESTS);
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      const extra = chestExtra(seed, box.id);
      const expected: { id: ItemId; count: number }[] = [
        { id: 'chip', count: box.chips },
        ...(extra ? [{ id: extra, count: 1 }] : []),
      ];
      expect(result.rewards).toEqual(expected);
      expect(result.message).toBe(
        '获得 ' + expected.map((reward) => `${ITEM_DEFS[reward.id].name} ×${reward.count}`).join(' · '),
      );
      for (const reward of result.rewards) {
        expect(itemCount(result.run, reward.id) - itemCount(run, reward.id)).toBe(reward.count);
      }
      if (extra) sawExtra = true;
      else sawChipsOnly = true;
    }
    expect(sawExtra).toBe(true);
    expect(sawChipsOnly).toBe(true);
    const failed = openCiningChest({ ...starterRun(), inventory: { chip: 99 } }, box.id, CHESTS);
    expect(failed.ok).toBe(false);
    expect('rewards' in failed).toBe(false);
  });

  it('额外物品到 99 也整箱失败（不能只吞掉额外那份）', () => {
    const seed = Array.from({ length: 100 }, (_, i) => i).find((i) => !!chestExtra(i, first))!;
    const extra = chestExtra(seed, first)!;
    const full = { ...starterRun(), chestSeed: seed, inventory: { [extra]: 99 } as Record<string, number> };
    const result = openCiningChest(full, first, CHESTS);
    expect(result.ok).toBe(false);
    expect(ciningChestOpened(full, first)).toBe(false);
    expect(itemCount(full, 'chip')).toBe(0);
  });

  it('单次写入、失败原子、可重试；预览不写盘', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    const snapshot = resetRunState();
    const bag = new FieldBag(false);
    storage.setItem.mockClear();
    storage.setItem.mockImplementationOnce(() => {
      throw Error('full');
    });
    const failed = bag.openCiningChest(first, CHESTS);
    expect(failed.ok).toBe(false);
    expect(bag.ciningChestOpened(first)).toBe(false);
    expect(bag.read()).toEqual(snapshot);
    expect(storage.setItem).toHaveBeenCalledTimes(1);

    const ok = bag.openCiningChest(first, CHESTS);
    expect(ok.ok).toBe(true);
    expect(bag.ciningChestOpened(first)).toBe(true);
    // 同一箱不会被开第二次（换新实例读存储也一样）。
    expect(new FieldBag(false).openCiningChest(first, CHESTS).ok).toBe(false);
    expect(storage.setItem).toHaveBeenCalledTimes(2);

    const preview = new FieldBag(true, 7);
    expect(preview.openCiningChest(first, CHESTS).ok).toBe(true);
    expect(preview.ciningChestOpened(first)).toBe(true);
    expect(storage.setItem).toHaveBeenCalledTimes(2);
    // 预览不污染正式周目。
    expect(new FieldBag(false).ciningChestOpened(first)).toBe(true);
  });

  it('新周目清空已开集合（其他周目字段不动）', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    const bag = new FieldBag(false);
    bag.openCiningChest(first, CHESTS);
    expect(bag.ciningChestOpened(first)).toBe(true);
    const fresh = resetRunState();
    expect(readCiningSnapshot(fresh).chests).toEqual([]);
    expect(itemCount(loadRunState(), 'chip')).toBe(0);
  });
});
