import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * `FieldChests → ChestView → ExplorePickup/DormPickup` 会读取 `AVM_THEME` / `cssColor`；
 * 与 `test/cining-chest-world.test.ts` / `test/chest-presentation.test.ts` 同套挡法 mock
 * `@phaser-mvvm/phaser`，避免 Node 里拉起 Phaser 浏览器入口。
 */
vi.mock('@phaser-mvvm/phaser', () => ({
  DARK_THEME: {
    name: 'dark',
    colors: {
      background: 0x000000, surface: 0x000000, surfaceAlt: 0x000000, surfaceHover: 0x000000,
      overlay: 0x000000, primary: 0x000000, primaryHover: 0x000000, primaryPressed: 0x000000,
      onPrimary: 0x000000, text: 0x000000, textMuted: 0x000000, textDisabled: 0x000000,
      border: 0x000000, borderStrong: 0x000000, focusRing: 0x000000, danger: 0x000000,
      success: 0x000000, warning: 0x000000,
    },
    fontFamily: 'mock',
    fontSize: { xs: 12, sm: 14, md: 16, lg: 20, xl: 24 },
    spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 },
    radius: { sm: 0, md: 3, lg: 6, pill: 999 },
    controlHeight: { sm: 32, md: 40, lg: 48 },
    borderWidth: 1,
    focusRingWidth: 2,
    motion: { enter: 160, exit: 120 },
  },
  setTheme: () => {},
}));

import type Phaser from 'phaser';
import { CH01_KITCHEN_ASSET_KEYS } from '../src/assets/keys';
import { ciningChestOpened, withCiningChestOpened } from '../src/app/cining-state';
import { kunningChestOpened, withKunningChestOpened } from '../src/app/kunning-state';
import * as chestIndex from '../src/explore/features/chests';
import * as featureChestField from '../src/explore/features/chests/chest-field';
import {
  FieldChests,
  type FieldChestPlayer,
  type FieldChestsOptions,
} from '../src/explore/features/chests/field-chests';
import { readMapSnapshot } from '../src/explore/state';
import { tileCenter } from '../src/map/core/room';
import { tileKey } from '../src/map/core/vision';
import { CINING_CHESTS } from '../src/map/rooms/ch01-cining';
import { KITCHEN_CHESTS } from '../src/map/rooms/ch01-kitchen-chests';
import { KUNNING_CHESTS } from '../src/map/rooms/ch01-kunning';
import type { RoomDef } from '../src/map/types';
import { characterDepth } from '../src/render/layers';
import { openFieldChest, type OpenFieldChestOptions } from '../src/rpg/chest-open';
import { chestExtra, grantChestRewards, type ChestResult } from '../src/rpg/chest-rewards';
import { openCiningChest } from '../src/rpg/cining-chests';
import { chestOpened, openKitchenChest } from '../src/rpg/kitchen-chests';
import { openKunningChest } from '../src/rpg/kunning-chests';
import { itemCount, starterRun, type RunStateV1 } from '../src/rpg/run-state';
import * as worldChestField from '../src/world/chest-field';
import { FakeScene } from './helpers/chest-fake-scene';

afterEach(() => vi.restoreAllMocks());

const source = (relative: string): string => readFileSync(join(process.cwd(), relative), 'utf8');

// ---------------------------------------------------------------------------
// 通用 openFieldChest（纯逻辑）
// ---------------------------------------------------------------------------

interface TestChest {
  readonly id: string;
  readonly at: readonly [number, number];
  readonly chips: number;
}

const TEST_CHESTS: readonly TestChest[] = [
  { id: 'alpha', at: [0, 0], chips: 2 },
  { id: 'beta', at: [1, 1], chips: 3 },
];

const isMarked = (run: RunStateV1, id: string): boolean => run.flags[`test.${id}`] === true;
const mark = (run: RunStateV1, id: string): RunStateV1 => ({
  ...run,
  flags: { ...run.flags, [`test.${id}`]: true },
});
const OPTIONS: OpenFieldChestOptions = { isOpened: isMarked, withOpened: mark };

function openAll(
  options: OpenFieldChestOptions,
  seed: number | undefined,
  reverse = false,
): RunStateV1 {
  const list = reverse ? [...TEST_CHESTS].reverse() : TEST_CHESTS;
  let run: RunStateV1 = { ...starterRun(), chestSeed: seed };
  for (const chest of list) {
    const result = openFieldChest(run, chest.id, TEST_CHESTS, options);
    if (!result.ok) throw Error(result.message);
    run = result.run;
  }
  return run;
}

describe('通用 openFieldChest', () => {
  it('成功发整箱奖励并写入已领取；重复/无箱都返回「宝箱不可开启」且不改周目', () => {
    const run: RunStateV1 = { ...starterRun(), chestSeed: 42 };
    const result = openFieldChest(run, 'alpha', TEST_CHESTS, OPTIONS);
    const expected = grantChestRewards(run, 'alpha', 2, 42);
    expect(expected.ok).toBe(true);
    if (expected.ok) {
      expect(result).toEqual({
        ok: true,
        run: mark(expected.run, 'alpha'),
        message: expected.message,
        rewards: expected.rewards,
      });
      expect(result.ok && result.run).not.toBe(run);
    }
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(itemCount(result.run, 'chip')).toBe(2);
    expect(isMarked(result.run, 'alpha')).toBe(true);
    // 失败不碰原 run。
    expect(isMarked(run, 'alpha')).toBe(false);
    expect(itemCount(run, 'chip')).toBe(0);

    const before = result.run;
    expect(openFieldChest(before, 'alpha', TEST_CHESTS, OPTIONS)).toEqual({
      ok: false,
      message: '宝箱不可开启',
    });
    expect(openFieldChest(before, 'missing', TEST_CHESTS, OPTIONS)).toEqual({
      ok: false,
      message: '宝箱不可开启',
    });
    expect(openFieldChest(before, 'alpha', [], OPTIONS)).toEqual({
      ok: false,
      message: '宝箱不可开启',
    });
    expect(itemCount(before, 'chip')).toBe(2);
    expect(openFieldChest(run, 'missing', TEST_CHESTS, {
      ...OPTIONS,
      unavailableMessage: '此箱不可开',
    })).toEqual({ ok: false, message: '此箱不可开' });
  });

  it('容量 99 超限时整箱失败：原 run 引用/内容不动、不调 withOpened、不带 run/rewards', () => {
    const full: RunStateV1 = { ...starterRun(), chestSeed: 9, inventory: { chip: 99 } };
    const inventoryBefore = full.inventory;
    const flagsBefore = full.flags;
    const withOpened = vi.fn(mark);
    const result = openFieldChest(full, 'alpha', TEST_CHESTS, {
      isOpened: isMarked,
      withOpened,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toContain('超上限');
    expect('run' in result).toBe(false);
    expect('rewards' in result).toBe(false);
    expect(withOpened).not.toHaveBeenCalled();
    expect(full.inventory).toBe(inventoryBefore);
    expect(full.flags).toBe(flagsBefore);
    expect(isMarked(full, 'alpha')).toBe(false);
    expect(itemCount(full, 'chip')).toBe(99);

    // 随机额外物品到 99 也整箱失败，不吞掉那份额外奖励。
    const seed = Array.from({ length: 100 }, (_, index) => index).find(
      (value) => !!chestExtra(value, 'alpha'),
    )!;
    const extra = chestExtra(seed, 'alpha')!;
    const fullExtra: RunStateV1 = {
      ...starterRun(),
      chestSeed: seed,
      inventory: { [extra]: 99 },
    };
    const extraResult = openFieldChest(fullExtra, 'alpha', TEST_CHESTS, OPTIONS);
    expect(extraResult.ok).toBe(false);
    expect(fullExtra.inventory).toEqual({ [extra]: 99 });
    expect(isMarked(fullExtra, 'alpha')).toBe(false);
  });

  it('种子稳定：顺序无关、缺省按 0、可选 seed 覆盖原口径', () => {
    const forward = openAll(OPTIONS, 4242);
    const reverse = openAll(OPTIONS, 4242, true);
    expect(forward.inventory).toEqual(reverse.inventory);
    expect(forward.flags).toEqual(reverse.flags);
    for (const chest of TEST_CHESTS) expect(isMarked(forward, chest.id)).toBe(true);

    const legacy = openFieldChest({ ...starterRun(), chestSeed: undefined }, 'alpha', TEST_CHESTS, OPTIONS);
    const zero = openFieldChest(starterRun(), 'alpha', TEST_CHESTS, OPTIONS);
    expect(legacy.ok && zero.ok).toBe(true);
    if (legacy.ok && zero.ok) {
      expect(legacy.run.inventory).toEqual(zero.run.inventory);
      expect(legacy.message).toBe(zero.message);
    }

    const run: RunStateV1 = { ...starterRun(), chestSeed: 1 };
    const overridden = openFieldChest(run, 'alpha', TEST_CHESTS, { ...OPTIONS, seed: 77 });
    const expected = grantChestRewards(run, 'alpha', 2, 77);
    expect(overridden.ok && expected.ok).toBe(true);
    if (overridden.ok && expected.ok) {
      expect(overridden.rewards).toEqual(expected.rewards);
      expect(overridden.message).toBe(expected.message);
      expect(overridden.run.inventory).toEqual(expected.run.inventory);
    }
  });
});

// ---------------------------------------------------------------------------
// 三图 RPG 薄包装保留差异
// ---------------------------------------------------------------------------

describe('kitchen / cining / kunning 薄包装（chest-open.ts）', () => {
  it('御膳房仍写 run.flags[\'chest.<id>\']，不写 maps；通用结果与直调一致', () => {
    const run: RunStateV1 = { ...starterRun(), chestSeed: 11 };
    const id = KITCHEN_CHESTS[0]!.id;
    const direct = openFieldChest(run, id, KITCHEN_CHESTS, {
      isOpened: chestOpened,
      withOpened: (next, chestId) => ({
        ...next,
        flags: { ...next.flags, [`chest.${chestId}`]: true },
      }),
    });
    const result = openKitchenChest(run, id);
    expect(result).toEqual(direct);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(chestOpened(result.run, id)).toBe(true);
    expect(result.run.maps).toEqual({});
    expect(itemCount(result.run, 'chip')).toBe(KITCHEN_CHESTS[0]!.chips);
    expect(openKitchenChest(result.run, id)).toEqual({ ok: false, message: '宝箱不可开启' });
    expect(openKitchenChest(run, 'ch01.kitchen.99')).toEqual({ ok: false, message: '宝箱不可开启' });
  });

  it('慈宁宫/坤宁宫仍走 state 的 cining/kunningChestOpened + with*ChestOpened 写 maps 快照，不写 flags', () => {
    const run: RunStateV1 = { ...starterRun(), chestSeed: 5 };

    const ciningId = CINING_CHESTS[0]!.id;
    const ciningDirect = openFieldChest(run, ciningId, CINING_CHESTS, {
      isOpened: ciningChestOpened,
      withOpened: withCiningChestOpened,
    });
    const ciningResult = openCiningChest(run, ciningId, CINING_CHESTS);
    expect(ciningResult).toEqual(ciningDirect);
    expect(ciningResult.ok).toBe(true);
    if (ciningResult.ok) {
      expect(ciningChestOpened(ciningResult.run, ciningId)).toBe(true);
      expect(readMapSnapshot(ciningResult.run, 'cining')).toMatchObject({ chests: [ciningId] });
      expect(Object.keys(ciningResult.run.flags).filter((key) => key.startsWith('chest.'))).toEqual([]);
      expect(openCiningChest(ciningResult.run, ciningId, CINING_CHESTS)).toEqual({
        ok: false,
        message: '宝箱不可开启',
      });
    }
    expect(openCiningChest(run, 'ch01.cining.99', CINING_CHESTS)).toEqual({
      ok: false,
      message: '宝箱不可开启',
    });

    const kunningId = KUNNING_CHESTS[0]!.id;
    const kunningDirect = openFieldChest(run, kunningId, KUNNING_CHESTS, {
      isOpened: kunningChestOpened,
      withOpened: withKunningChestOpened,
    });
    const kunningResult = openKunningChest(run, kunningId, KUNNING_CHESTS);
    expect(kunningResult).toEqual(kunningDirect);
    expect(kunningResult.ok).toBe(true);
    if (kunningResult.ok) {
      expect(kunningChestOpened(kunningResult.run, kunningId)).toBe(true);
      expect(readMapSnapshot(kunningResult.run, 'kunning')).toMatchObject({ chests: [kunningId] });
      expect(Object.keys(kunningResult.run.flags).filter((key) => key.startsWith('chest.'))).toEqual([]);
      expect(openKunningChest(kunningResult.run, kunningId, KUNNING_CHESTS)).toEqual({
        ok: false,
        message: '宝箱不可开启',
      });
    }
    expect(openKunningChest(run, 'ch01.kunning.99', KUNNING_CHESTS)).toEqual({
      ok: false,
      message: '宝箱不可开启',
    });
  });

  it('源码护栏：三个 RPG 文件只调 openFieldChest，各自保留判定/写回注入与导出', () => {
    const chestOpen = source('src/rpg/chest-open.ts');
    expect(chestOpen).toContain("'宝箱不可开启'");
    expect(chestOpen).toContain(
      'grantChestRewards(run, id, chest.chips, options.seed ?? run.chestSeed ?? 0, chest.fixed)',
    );
    expect(chestOpen).toContain('if (!granted.ok) return granted;');
    expect(chestOpen).toContain('run: options.withOpened(granted.run, id)');

    for (const file of ['kitchen-chests.ts', 'cining-chests.ts', 'kunning-chests.ts']) {
      const text = source(`src/rpg/${file}`);
      expect(text, file).toContain("from './chest-open'");
      expect(text, file).toContain('openFieldChest(');
      expect(text, file).not.toContain('grantChestRewards(');
    }
    const kitchen = source('src/rpg/kitchen-chests.ts');
    expect(kitchen).toContain('export function chestOpened');
    expect(kitchen).toContain('run.flags[`chest.${id}`] === true');
    expect(kitchen).toContain('flags: { ...next.flags, [`chest.${chestId}`]: true }');
    expect(kitchen).toContain('isOpened: chestOpened');
    expect(kitchen).toContain("export { chestExtra, type ChestResult, type ChestReward } from './chest-rewards'");

    const cining = source('src/rpg/cining-chests.ts');
    expect(cining).toContain('isOpened: ciningChestOpened');
    expect(cining).toContain('withOpened: withCiningChestOpened');
    const kunning = source('src/rpg/kunning-chests.ts');
    expect(kunning).toContain('isOpened: kunningChestOpened');
    expect(kunning).toContain('withOpened: withKunningChestOpened');
  });
});

// ---------------------------------------------------------------------------
// chest-field 唯一实现 + 兼容 re-export
// ---------------------------------------------------------------------------

describe('features/chests/chest-field 唯一实现', () => {
  it('纯逻辑口径不变，world/chest-field 只是 re-export（同一函数/常量引用）', () => {
    expect(featureChestField.FIELD_CHEST_RADIUS).toBe(120);
    expect(featureChestField.FIELD_CHEST_EXPLORED_ALPHA).toBe(0.55);
    expect(featureChestField.chestFeetY(100, 96)).toBe(148);
    expect(featureChestField.fieldChestVisible('1,2', false, new Set(['1,2']), new Set())).toBe(true);
    expect(featureChestField.fieldChestVisible('1,2', false, new Set(), new Set(['1,2']))).toBe(false);
    expect(featureChestField.fieldChestVisible('1,2', true, new Set(), new Set(['1,2']))).toBe(true);
    expect(featureChestField.fieldChestVisible('1,2', true, new Set(), new Set())).toBe(false);

    expect(worldChestField.FIELD_CHEST_RADIUS).toBe(featureChestField.FIELD_CHEST_RADIUS);
    expect(worldChestField.FIELD_CHEST_EXPLORED_ALPHA).toBe(
      featureChestField.FIELD_CHEST_EXPLORED_ALPHA,
    );
    expect(worldChestField.chestFeetY).toBe(featureChestField.chestFeetY);
    expect(worldChestField.fieldChestVisible).toBe(featureChestField.fieldChestVisible);
    expect(worldChestField.canReachFieldChest).toBe(featureChestField.canReachFieldChest);
    expect(chestIndex.fieldChestVisible).toBe(featureChestField.fieldChestVisible);
    expect(chestIndex.FieldChests).toBe(FieldChests);
  });

  it('旧路径不得留第二份实现：world/chest-field.ts 只有 re-export', () => {
    const compat = source('src/world/chest-field.ts');
    expect(compat).toContain("from '../explore/features/chests/chest-field'");
    expect(compat).not.toMatch(/export\s+(const|function|class|let|var)\b/);
    expect(compat).not.toContain('hasLineOfSight(');
    expect(compat).not.toContain('distance(');
    expect(compat).not.toContain('return');
  });
});

// ---------------------------------------------------------------------------
// 世界层薄包装（cining / kunning）
// ---------------------------------------------------------------------------

describe('cining / kunning 世界层薄包装基于 FieldChests', () => {
  it('保留全部原导出名，常量与纯函数转发到唯一实现，类不再自建 ChestView', () => {
    const cining = source('src/world/cining-chests.ts');
    const kunning = source('src/world/kunning-chests.ts');
    for (const [name, text] of [
      ['cining', cining],
      ['kunning', kunning],
    ] as const) {
      expect(text, name).toContain("from '../explore/features/chests/chest-field'");
      expect(text, name).toContain("from '../explore/features/chests/field-chests'");
      expect(text, name).toContain('new FieldChests<');
      expect(text, name).toContain('this.field.update()');
      expect(text, name).toContain('this.field.action()');
      expect(text, name).toContain('this.field.openedIds()');
      expect(text, name).toContain('this.field.destroy()');
      expect(text, name).not.toContain('new ChestView');
      expect(text, name).not.toContain('characterDepth(');
      expect(text, name).not.toContain('tileCenter(');
      expect(text, name).not.toContain('view.view.playOpen');
    }

    expect(cining).toContain('export const CINING_CHEST_RADIUS = FIELD_CHEST_RADIUS;');
    expect(cining).toContain(
      'export const CINING_CHEST_EXPLORED_ALPHA = FIELD_CHEST_EXPLORED_ALPHA;',
    );
    expect(cining).toContain('export type CiningChestView = FieldChestView<CiningChest>;');
    expect(cining).toContain('export function ciningChestVisible(');
    expect(cining).toContain('return fieldChestVisible(key, opened, visible, explored);');
    expect(cining).toContain('export function canReachCiningChest(');
    expect(cining).toContain('return canReachFieldChest(room, feet, box, CINING_CHEST_RADIUS);');
    expect(cining).toContain('export class CiningChests');
    expect(cining).toContain('defs: readonly CiningChest[] = CINING_CHESTS');
    expect(cining).toContain('ctx.bag.openCiningChest(id, CINING_CHESTS)');
    expect(cining).toContain('ctx.bag.ciningChestOpened(id)');
    expect(cining).toContain('ctx.bag.ciningChests()');

    expect(kunning).toContain('export const KUNNING_CHEST_RADIUS = FIELD_CHEST_RADIUS;');
    expect(kunning).toContain(
      'export const KUNNING_CHEST_EXPLORED_ALPHA = FIELD_CHEST_EXPLORED_ALPHA;',
    );
    expect(kunning).toContain('export type KunningChestView = FieldChestView<KunningChest>;');
    expect(kunning).toContain('export function kunningChestVisible(');
    expect(kunning).toContain('return fieldChestVisible(key, opened, visible, explored);');
    expect(kunning).toContain('export function canReachKunningChest(');
    expect(kunning).toContain('return canReachFieldChest(room, feet, box, KUNNING_CHEST_RADIUS);');
    expect(kunning).toContain('export class KunningChests');
    expect(kunning).toContain('defs: readonly KunningChest[] = KUNNING_CHESTS');
    expect(kunning).toContain('ctx.bag.openKunningChest(id, KUNNING_CHESTS)');
    expect(kunning).toContain('ctx.bag.kunningChestOpened(id)');
    expect(kunning).toContain('ctx.bag.kunningChests()');

    const generic = source('src/explore/features/chests/field-chests.ts');
    expect(generic).toContain("options.label ?? '打开宝箱'");
    expect(generic).toContain('options.priority ?? 30');
    expect(generic).toContain('options.radius ?? FIELD_CHEST_RADIUS');
    expect(generic).toContain('options.exploredAlpha ?? FIELD_CHEST_EXPLORED_ALPHA');
    expect(generic).toContain('options.idOf ?? ((def) => (def as FieldChestDef).id)');
    expect(generic).toContain('options.atOf ?? ((def) => (def as FieldChestDef).at)');
    expect(generic).toContain('characterDepth(feetY, options.maxFeetY)');
    expect(generic).toContain('canReachFieldChest(room, feet, view.center, this.radius)');
    expect(generic).toContain('if (this.opened.has(id) || this.options.isOpened(id)) return;');
    expect(generic).toContain(
      'view.view.playOpen(result.rewards, { reduced: this.options.reduced })',
    );
  });
});

// ---------------------------------------------------------------------------
// 通用 FieldChests 参数化行为（直接实例化，不经过 cining/kunning 包装）
// ---------------------------------------------------------------------------

interface CustomChest {
  readonly key: string;
  readonly cell: readonly [number, number];
  readonly chips: number;
}

const CUSTOM_CHESTS: readonly CustomChest[] = [
  { key: 'c1', cell: [2, 2], chips: 2 },
  { key: 'c2', cell: [3, 2], chips: 3 },
];

const ROOM: RoomDef = {
  id: 'test.field-chests-room',
  chapter: 'ch01',
  title: '测试院',
  size: [10, 10],
  tileSize: 96,
  origin: { x: 0, y: 0 },
  ascii: Array.from({ length: 10 }, () => '..........'),
  spawn: { at: [1, 1], facing: 'down' },
  interactables: [],
};

function fieldHarness() {
  const scene = new FakeScene();
  const visible = new Set<string>();
  const explored = new Set<string>();
  let player: FieldChestPlayer | null = { position: { x: 0, y: 0 } };
  const notify = vi.fn();
  const changed = vi.fn();
  const persisted = new Set<string>(['c2']);
  let nextResult: ChestResult | null = null;
  const open = vi.fn((id: string): ChestResult => {
    if (nextResult) {
      const result = nextResult;
      nextResult = null;
      return result;
    }
    const def = CUSTOM_CHESTS.find((entry) => entry.key === id);
    persisted.add(id);
    return {
      ok: true,
      run: starterRun(),
      message: `获得 碎屑 ×${def?.chips ?? 0}`,
      rewards: [{ id: 'chip', count: def?.chips ?? 0 }],
    };
  });
  const options: FieldChestsOptions<CustomChest> = {
    defs: CUSTOM_CHESTS,
    scene: scene as unknown as Phaser.Scene,
    room: () => ROOM,
    initialOpened: new Set(persisted),
    visible: () => visible,
    explored: () => explored,
    player: () => player,
    reduced: true,
    isOpened: (id) => persisted.has(id),
    open,
    notify,
    changed,
    maxFeetY: ROOM.size[1] * ROOM.tileSize,
    label: '开启密匣',
    priority: 7,
    idOf: (def) => def.key,
    atOf: (def) => def.cell,
  };
  return {
    scene,
    visible,
    explored,
    notify,
    changed,
    open,
    options,
    setPlayer: (next: FieldChestPlayer | null) => {
      player = next;
    },
    setNextResult: (result: ChestResult) => {
      nextResult = result;
    },
  };
}

describe('通用 FieldChests 参数化', () => {
  it('构建/可见三态/自定义标签优先级/idOf-atOf/失败仅 notify/成功提交与幂等/destroy', () => {
    const h = fieldHarness();
    const chests = new FieldChests<CustomChest>(h.options);
    const center1 = tileCenter(ROOM, 2, 2);
    const key1 = tileKey(2, 2);
    const key2 = tileKey(3, 2);
    expect(h.scene.images).toHaveLength(2);
    const first = h.scene.images[0]!;
    const second = h.scene.images[1]!;
    expect(first.x).toBe(center1.x);
    expect(first.y).toBe(center1.y + ROOM.tileSize / 2);
    expect(first.originX).toBe(0.5);
    expect(first.originY).toBe(1);
    expect(first.depth).toBe(
      characterDepth(center1.y + ROOM.tileSize / 2, ROOM.size[1] * ROOM.tileSize),
    );
    expect(first.texture.key).toBe(CH01_KITCHEN_ASSET_KEYS.chest.closed);
    expect(second.texture.key).toBe(CH01_KITCHEN_ASSET_KEYS.chest.open);
    expect(first.visible).toBe(false);
    expect(second.visible).toBe(false);
    expect(chests.openedIds()).toEqual(['c2']);

    // 可见三态：当前视野全亮；探索记忆仅已开箱半透明保留；未知不画。
    h.visible.add(key1);
    h.explored.add(key1);
    h.explored.add(key2);
    chests.update();
    expect(first.visible).toBe(true);
    expect(first.alpha).toBe(1);
    expect(second.visible).toBe(true);
    expect(second.alpha).toBe(0.55);
    chests.update();
    expect(second.alpha).toBe(0.55); // 幂等
    h.visible.add(key2);
    chests.update();
    expect(second.alpha).toBe(1);

    // 玩家为空 → 无动作。
    h.setPlayer(null);
    expect(chests.action()).toBeNull();
    h.setPlayer({ position: { x: center1.x, y: center1.y } });

    // 自定义动作标签与优先级，at 取宝箱中心，初始已开 c2 不参与。
    const action = chests.action();
    expect(action).not.toBeNull();
    expect(action!.label).toBe('开启密匣');
    expect(action!.priority).toBe(7);
    expect(action!.at).toEqual(center1);

    // 失败仅 notify，不 changed、不标已开、贴图不变，同一动作可重试。
    h.setNextResult({ ok: false, message: '碎屑将超上限，请先兑换' });
    action!.run();
    expect(h.open).toHaveBeenCalledWith('c1');
    expect(h.notify).toHaveBeenLastCalledWith('碎屑将超上限，请先兑换');
    expect(h.changed).not.toHaveBeenCalled();
    expect(chests.openedIds()).toEqual(['c2']);
    expect(first.texture.key).toBe(CH01_KITCHEN_ASSET_KEYS.chest.closed);

    // 成功：playOpen(rewards,{reduced})（reduced 下同步切 open）+ changed + sync。
    const retry = chests.action();
    expect(retry).not.toBeNull();
    retry!.run();
    expect(h.notify).toHaveBeenLastCalledWith('获得 碎屑 ×2');
    expect(h.changed).toHaveBeenCalledTimes(1);
    expect(chests.openedIds()).toEqual(['c2', 'c1']);
    expect(first.texture.key).toBe(CH01_KITCHEN_ASSET_KEYS.chest.open);
    expect(chests.action()).toBeNull();

    // 重复触发同一动作不再提交/提示/刷新。
    const openCalls = h.open.mock.calls.length;
    const notifyCalls = h.notify.mock.calls.length;
    retry!.run();
    expect(h.open).toHaveBeenCalledTimes(openCalls);
    expect(h.notify).toHaveBeenCalledTimes(notifyCalls);
    expect(h.changed).toHaveBeenCalledTimes(1);

    chests.destroy();
    expect(first.destroyed).toBe(true);
    expect(second.destroyed).toBe(true);
    expect(() => chests.update()).not.toThrow();
    expect(chests.action()).toBeNull();
    expect(() => chests.destroy()).not.toThrow();
  });
});
