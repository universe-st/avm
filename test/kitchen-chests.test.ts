import { afterEach, describe, expect, it, vi } from 'vitest';
import { FieldBag } from '../src/app/field-bag';
import { adoptRunState, loadRunState, resetRunState, serializeRunState } from '../src/app/run-store';
import { reachableTiles, tileCenter } from '../src/map/core/room';
import { CH01_KITCHEN_ROOM as room } from '../src/map/rooms/ch01-kitchen';
import { KITCHEN_CHESTS as boxes, KITCHEN_CHEST_RADIUS, canReachKitchenChest } from '../src/map/rooms/ch01-kitchen-chests';
import { CH01_KITCHEN_VISUAL } from '../src/map/rooms/ch01-kitchen-visual.gen';
import { chestExtra, chestOpened, openKitchenChest } from '../src/rpg/kitchen-chests';
import { ITEM_DEFS, type ItemId } from '../src/rpg/items';
import { isNewItem, itemCount, normalizeRunState, starterRun, type RunStateV1 } from '../src/rpg/run-state';

afterEach(() => vi.unstubAllGlobals());

const first = boxes[0]!.id;
function open(run: RunStateV1, id: string) {
  const result = openKitchenChest(run, id);
  if (!result.ok) throw Error(result.message);
  return result.run;
}

describe('御膳房宝箱', () => {
  it('15 处均为空地且可达，交互圈避开门与灶台，箱子彼此分散', () => {
    const reachable = reachableTiles(room);
    expect(new Set(boxes.map(box => box.id)).size).toBe(15);
    for (const box of boxes) {
      const [x, y] = box.at;
      expect(reachable.has(`${x},${y}`)).toBe(true);
      expect(CH01_KITCHEN_VISUAL[y]?.[x]).toBe('.');
      expect(room.ascii[y]?.[x]).toBe('.');
      for (const prop of room.interactables) {
        const distance = Math.hypot(x - prop.at[0], y - prop.at[1]) * room.tileSize;
        expect(distance).toBeGreaterThan((prop.radius ?? 0) + KITCHEN_CHEST_RADIUS);
      }
      for (const other of boxes) if (other !== box) {
        expect(Math.hypot(x - other.at[0], y - other.at[1])).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it('只允许半径内有视线的交互，不可斜穿库房墙角', () => {
    const box = tileCenter(room, 5, 58);
    expect(canReachKitchenChest(room, { x: box.x + 120, y: box.y }, box)).toBe(true);
    expect(canReachKitchenChest(room, { x: box.x + 121, y: box.y }, box)).toBe(false);
    // (4,5) 是墙，(3,5) 和 (4,4) 是地面；连线短于半径但穿过墙角。
    const corner = tileCenter(room, 4, 4);
    expect(canReachKitchenChest(room, { x: 4 * 96 - 5, y: 5 * 96 + 42 }, corner)).toBe(false);
  });

  it('每箱固定保底，开齐共 20 份，开箱顺序不影响奖励，旧档用种子 0', () => {
    let run = starterRun();
    expect(openKitchenChest(run, 'unknown').ok).toBe(false);
    for (const box of boxes) {
      const next = open(run, box.id);
      expect(itemCount(next, 'chip') - itemCount(run, 'chip')).toBe(box.chips);
      expect(isNewItem(next, 'chip')).toBe(true);
      expect(chestOpened(next, box.id)).toBe(true);
      expect(openKitchenChest(next, box.id).ok).toBe(false);
      run = normalizeRunState(JSON.parse(serializeRunState(next)))!;
    }
    expect(run.inventory.chip).toBe(20);
    const reverse = [...boxes].reverse().reduce<RunStateV1>((state, box) => open(state, box.id), { ...starterRun(), chestSeed: 0 });
    expect(reverse.inventory).toEqual(run.inventory);
    expect(reverse.flags).toEqual(run.flags);
  });

  it('同一 seed 复现，五种额外零食或无额外物品，每次至多一件', () => {
    const extras = new Set<string | undefined>();
    for (let seed = 0; seed < 100; seed++) {
      const extra = chestExtra(seed, first);
      const run = open({ ...starterRun(), chestSeed: seed }, first);
      expect(run.inventory).toEqual({ phone: 1, chip: 1, ...(extra ? { [extra]: 1 } : {}) });
      extras.add(extra);
    }
    expect(extras).toEqual(new Set(['nuggets', 'bun', 'cola', 'flour', 'spicy', undefined]));
  });

  it('碎屑或零食超 99 时整箱保留，腾出空间后仍获得原奖励', () => {
    const large = boxes.find(box => box.chips === 3)!;
    const run = { ...starterRun(), inventory: { chip: 97 } };
    expect(openKitchenChest(run, large.id).ok).toBe(false);
    expect(chestOpened(run, large.id)).toBe(false);
    expect(open({ ...run, inventory: { chip: 96 } }, large.id).inventory.chip).toBe(99);
    const seed = Array.from({ length: 100 }, (_, i) => i).find(i => !!chestExtra(i, first))!;
    const key = chestExtra(seed, first)!;
    const full = { ...starterRun(), chestSeed: seed, inventory: { [key]: 99 } };
    expect(openKitchenChest(full, first).ok).toBe(false);
    expect(full.inventory.chip).toBeUndefined();
    expect(chestOpened(full, first)).toBe(false);
    expect(open({ ...full, inventory: { [key]: 98 } }, first).inventory[key]).toBe(99);
  });

  it('ChestResult.rewards 给出真实发放的逐项奖励（与背包增量/message 一致），失败不带 rewards', () => {
    let sawExtra = false;
    let sawChipsOnly = false;
    const box = boxes[0]!;
    for (let seed = 0; seed < 100; seed++) {
      const run = { ...starterRun(), chestSeed: seed };
      const result = openKitchenChest(run, first);
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      const extra = chestExtra(seed, first);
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
    const failed = openKitchenChest({ ...starterRun(), inventory: { chip: 99 } }, first);
    expect(failed.ok).toBe(false);
    expect('rewards' in failed).toBe(false);
  });

  it('正式存档单次写入，失败可重试，槽位和预览隔离，新周目复位', () => {
    let raw: string | null = null;
    const setItem = vi.fn((_key: string, text: string) => { raw = text; });
    vi.stubGlobal('localStorage', { getItem: () => raw, setItem });
    const snapshot = resetRunState();
    expect(loadRunState().chestSeed).toEqual(expect.any(Number));
    const bag = new FieldBag(false);
    setItem.mockClear().mockImplementationOnce(() => { throw Error('full'); });
    expect(bag.openChest(first).ok).toBe(false);
    expect(bag.read()).toEqual(snapshot);
    expect(bag.openChest(first).ok).toBe(true);
    expect(new FieldBag(false).openChest(first).ok).toBe(false);
    expect(setItem).toHaveBeenCalledTimes(2);
    const preview = new FieldBag(true, 77);
    expect(preview.read().chestSeed).toBe(77);
    expect(preview.openChest(first).ok).toBe(true);
    expect(preview.openChest(first).ok).toBe(false);
    expect(setItem).toHaveBeenCalledTimes(2);
    adoptRunState(snapshot);
    expect(bag.read()).toEqual(snapshot);
    expect(bag.openChest(first).ok).toBe(true);
    resetRunState();
    expect(chestOpened(bag.read(), first)).toBe(false);
  });
});
