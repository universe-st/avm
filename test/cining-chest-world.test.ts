import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * `CiningChests → ChestView → ExplorePickup/DormPickup` 直接读取 `AVM_THEME` / `cssColor`；
 * 与 `test/avm-tokens.test.ts` / `test/attack-target.test.ts` 同套挡法 mock `@phaser-mvvm/phaser`
 * 的 `DARK_THEME` / `setTheme`，避免 Node 里拉起 Phaser 浏览器入口。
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
import type { RoomDef } from '../src/map/types';
import type { CiningContext } from '../src/scenes/cining-context';

import { CH01_KITCHEN_ASSET_KEYS } from '../src/assets/keys';
import { ciningSfx } from '../src/audio/cining-sound';
import { CiningChests, CINING_CHEST_EXPLORED_ALPHA, CINING_CHEST_RADIUS, canReachCiningChest, ciningChestVisible } from '../src/world/cining-chests';
import { FieldBag } from '../src/app/field-bag';
import { resetRunState } from '../src/app/run-store';
import { itemCount } from '../src/rpg/run-state';
import { newCiningState, readCiningSnapshot } from '../src/app/cining-state';
import { characterDepth } from '../src/render/layers';
import { tileCenter } from '../src/map/core/room';
import { tileKey } from '../src/map/core/vision';
import { CINING_CHESTS, ciningRoom, type CiningChest } from '../src/map/rooms/ch01-cining';
import { openCiningChest } from '../src/rpg/cining-chests';
import { starterRun, type RunStateV1 } from '../src/rpg/run-state';
import { FakeScene } from './helpers/chest-fake-scene';

afterEach(() => vi.unstubAllGlobals());

/** 真实慈宁宫动态房间（新周目初始开关状态）。 */
const ROOM: RoomDef = ciningRoom(newCiningState());

/** 8×8 空地 + 一堵墙：只给 `canReachCiningChest` 的视线遮挡单测用。 */
const WALL_ROOM: RoomDef = {
  id: 'test.cining.chest-room',
  chapter: 'ch01',
  title: '测试院',
  size: [8, 8],
  tileSize: 96,
  origin: { x: 0, y: 0 },
  ascii: [
    '........',
    '........',
    '....#...',
    '........',
    '........',
    '........',
    '........',
    '........',
  ],
  spawn: { at: [1, 1], facing: 'up' },
  interactables: [],
};

function memoryLocal() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    map,
  };
}

function harness(reduced = false) {
  vi.stubGlobal('localStorage', memoryLocal());
  resetRunState();
  const bag = new FieldBag(false);
  const scene = new FakeScene();
  const images = scene.images;
  const state = newCiningState();
  const visible = new Set<string>();
  const explored = new Set<string>();
  const player = { position: { x: 0, y: 0 } };
  const notify = vi.fn();
  const changed = vi.fn();
  const ctx: CiningContext = {
    scene: scene as unknown as Phaser.Scene,
    room: ROOM,
    state,
    bag,
    player: player as unknown as CiningContext['player'],
    preview: false,
    reduced,
    visible,
    explored,
    notify,
    changed,
    battle: () => false,
    isWorldPaused: () => false,
    now: () => 0,
  };
  return { ctx, bag, images, visible, explored, player, notify, changed, scene };
}

/** 推进假时钟/假 tween：开盖帧 → 奖励图标起飞/飞入 → 徽记停留淡出全部走完。 */
function settleChestFx(scene: FakeScene): void {
  scene.time.runAll();
  scene.tweens.finishAll();
  scene.time.runAll();
  scene.tweens.finishAll();
}

describe('慈宁宫宝箱世界层（CiningChests）', () => {
  it('按 C1 的 CINING_CHESTS 建 20 箱：贴图/脚底深度/初始隐藏，id 全部落表', () => {
    expect(CINING_CHESTS).toHaveLength(20);
    expect(new Set(CINING_CHESTS.map((c) => c.id)).size).toBe(20);
    const h = harness();
    const chests = new CiningChests(h.ctx);
    expect(h.images).toHaveLength(20);
    for (const [index, img] of h.images.entries()) {
      const def = CINING_CHESTS[index]!;
      const center = tileCenter(ROOM, def.at[0], def.at[1]);
      const feetY = center.y + ROOM.tileSize / 2;
      expect(img.x).toBe(center.x);
      expect(img.y).toBe(feetY);
      expect(img.originX).toBe(0.5);
      expect(img.originY).toBe(1);
      // 脚底层：与厨房箱子同一套 characterDepth（角色可按 y 压过/被压）。
      expect(img.depth).toBe(characterDepth(feetY, ROOM.size[1] * ROOM.tileSize));
      expect(img.depth).toBeGreaterThanOrEqual(1000);
      expect(img.texture.key).toBe(CH01_KITCHEN_ASSET_KEYS.chest.closed);
    }
    // 未探索/不可见：一律不画（未知区不能透出箱子轮廓）。
    expect(h.images.every((img) => img.visible === false)).toBe(true);
    chests.destroy();
  });

  it('可见性三态：当前视野显示；探索记忆里只保留已开箱；未知不显示', () => {
    expect(ciningChestVisible('1,2', false, new Set(['1,2']), new Set())).toBe(true);
    expect(ciningChestVisible('1,2', false, new Set(), new Set(['1,2']))).toBe(false);
    expect(ciningChestVisible('1,2', true, new Set(), new Set(['1,2']))).toBe(true);
    expect(ciningChestVisible('1,2', true, new Set(), new Set())).toBe(false);

    const h = harness();
    const chests = new CiningChests(h.ctx);
    const [box1, box2] = [CINING_CHESTS[0]!, CINING_CHESTS[1]!];
    const key1 = tileKey(box1.at[0], box1.at[1]);
    const key2 = tileKey(box2.at[0], box2.at[1]);
    h.visible.add(key1);
    h.explored.add(key1);
    h.explored.add(key2);
    chests.update();
    const [first, second] = h.images;
    expect(first!.visible).toBe(true);
    expect(first!.alpha).toBe(1);
    // 走过但当前不可见且未开：不显示。
    expect(second!.visible).toBe(false);

    // 把第二箱记为已开：探索记忆里以半透明保留（新实例从周目读已开集合）。
    const opened = h.ctx.bag.openCiningChest(box2.id, CINING_CHESTS);
    expect(opened.ok).toBe(true);
    chests.update();
    expect(second!.visible).toBe(false); // 内存 opened 集合是构造时快照，等下次进入/新实例
    const start = h.images.length;
    const fresh = new CiningChests(h.ctx);
    const reopened = h.images[start + 1]!; // 第二个实例的第二个箱子
    expect(reopened.visible).toBe(true);
    expect(reopened.texture.key).toBe(CH01_KITCHEN_ASSET_KEYS.chest.open);
    expect(reopened.alpha).toBe(CINING_CHEST_EXPLORED_ALPHA);
    // 视野内时恢复全亮。
    h.visible.add(key2);
    fresh.update();
    expect(reopened.alpha).toBe(1);
    chests.destroy();
    fresh.destroy();
  });

  it('动作：120px 内 + 视线畅通 + 当前视野内 + 未开，近者优先，优先级 30', () => {
    const h = harness();
    // 正式地图 20 箱已分散到至少相隔 6 格；这里注入两口相邻合成箱，覆盖「多箱同时可选取最近」。
    const boxes: readonly CiningChest[] = [
      { id: 'ch01.cining.03', at: [24, 49], chips: 1 },
      { id: 'ch01.cining.05', at: [25, 49], chips: 2 },
    ];
    const chests = new CiningChests(h.ctx, boxes);
    const box3 = boxes[0]!;
    const box5 = boxes[1]!;
    const c3 = tileCenter(ROOM, box3.at[0], box3.at[1]);
    const c5 = tileCenter(ROOM, box5.at[0], box5.at[1]);
    expect(CINING_CHEST_RADIUS).toBe(120);

    // 未知（不在 visible）→ 没有动作。
    h.player.position = { x: c3.x + 10, y: c3.y };
    expect(chests.action()).toBeNull();

    h.visible.add(tileKey(box3.at[0], box3.at[1]));
    h.visible.add(tileKey(box5.at[0], box5.at[1]));
    const action = chests.action();
    expect(action).not.toBeNull();
    expect(action!.label).toBe('打开宝箱');
    expect(action!.priority).toBe(30);
    expect(action!.at).toEqual(c3);

    // 超过 120 → null；正好 120 → 可交互（向左远离相邻的 box5）。
    h.player.position = { x: c3.x - 121, y: c3.y };
    expect(chests.action()).toBeNull();
    h.player.position = { x: c3.x - 120, y: c3.y };
    expect(chests.action()).not.toBeNull();

    // 近者优先：两箱相距 1 格（96px），站在两箱之间时都 <= 120px，取更近的一口。
    h.player.position = { x: c3.x + 30, y: c3.y };
    expect(chests.action()?.at).toEqual(c3);
    h.player.position = { x: c3.x + 70, y: c3.y };
    expect(chests.action()?.at).toEqual(c5);
    chests.destroy();

    // 视线遮挡：小房间里的墙后箱子（纯函数几何）。
    expect(WALL_ROOM.ascii[2]![4]).toBe('#');
    const behindWall = tileCenter(WALL_ROOM, 5, 2);
    const across = tileCenter(WALL_ROOM, 3, 2); // 距 192 > 120
    expect(canReachCiningChest(WALL_ROOM, across, behindWall)).toBe(false);
    // 贴墙且距箱子 <120px，但连线穿过 (4,2) 的墙格内部：不可交互。
    const besideWall = { x: 4 * 96 - 5, y: 2 * 96 + 42 }; // 格 (3,2) 内
    const behindCorner = { x: 4 * 96 + 2, y: 2 * 96 - 2 }; // 格 (4,1) 内，距墙格仅一线
    expect(Math.hypot(besideWall.x - behindCorner.x, besideWall.y - behindCorner.y)).toBeLessThanOrEqual(120);
    expect(canReachCiningChest(WALL_ROOM, besideWall, behindCorner)).toBe(false);
    // 同一侧无墙：可达。
    expect(canReachCiningChest(WALL_ROOM, tileCenter(WALL_ROOM, 1, 2), tileCenter(WALL_ROOM, 2, 2))).toBe(true);
  });

  it('开箱：一次提交 → 连续开盖 11 帧 → 最终 open；sync 不覆盖动画，重复触发不重复发奖', () => {
    const h = harness();
    const chests = new CiningChests(h.ctx);
    const box = CINING_CHESTS[0]!;
    const key = tileKey(box.at[0], box.at[1]);
    h.visible.add(key);
    h.player.position = tileCenter(ROOM, box.at[0], box.at[1]);
    const action = chests.action()!;
    action.run();
    expect(h.bag.ciningChestOpened(box.id)).toBe(true);
    expect(itemCount(h.bag.read(), 'chip')).toBe(box.chips);
    expect(h.notify).toHaveBeenCalledTimes(1);
    expect(h.notify.mock.calls[0]![0]).toContain('获得');
    expect(h.changed).toHaveBeenCalledTimes(1);
    // 起始帧复用旧 closed key；动画进行中。
    expect(h.images[0]!.texture.key).toBe(CH01_KITCHEN_ASSET_KEYS.chest.closed);
    expect(h.scene.tweens.activeCount).toBeGreaterThan(0);
    // 中途是单张 sheet 的中间帧 f04；每帧 sync() 不得把它覆盖成 open 静帧。
    h.scene.tweens.advance(0.4);
    expect(h.images[0]!.texture.key).toBe(CH01_KITCHEN_ASSET_KEYS.chest.sheet);
    expect(h.images[0]!.frame.name).toBe('f04');
    chests.update();
    expect(h.images[0]!.texture.key).toBe(CH01_KITCHEN_ASSET_KEYS.chest.sheet);
    expect(h.images[0]!.frame.name).toBe('f04');
    expect(h.scene.textureFrames.get(CH01_KITCHEN_ASSET_KEYS.chest.sheet)?.has('f04')).toBe(true);
    // 时间线走完 → 最终 open 合成图，奖励飞入/徽记全部收尾。
    settleChestFx(h.scene);
    expect(h.images[0]!.texture.key).toBe(CH01_KITCHEN_ASSET_KEYS.chest.open);
    expect(h.images[0]!.frame.name).toBe('__BASE');
    // 再次触发同一个 action 不重复发奖、不再提示。
    action.run();
    expect(itemCount(h.bag.read(), 'chip')).toBe(box.chips);
    expect(h.notify).toHaveBeenCalledTimes(1);
    // 动作列表里不再出现这个箱子。
    expect(chests.action()).toBeNull();
    expect(chests.openedIds()).toEqual([box.id]);
    chests.destroy();
  });

  it('失败原子：容量 99 超限时整箱未开、贴图不变、不触发 changed；腾出后同一动作可重试成功', () => {
    const h = harness();
    const box = CINING_CHESTS[0]!; // chips 1
    let run = h.bag.read();
    run = { ...run, inventory: { ...run.inventory, chip: 99 } };
    expect(h.bag.write(run)).toBe(true);
    const chests = new CiningChests(h.ctx);
    h.visible.add(tileKey(box.at[0], box.at[1]));
    h.player.position = tileCenter(ROOM, box.at[0], box.at[1]);
    const action = chests.action()!;
    action.run();
    expect(h.bag.ciningChestOpened(box.id)).toBe(false);
    expect(h.images[0]!.texture.key).toBe(CH01_KITCHEN_ASSET_KEYS.chest.closed);
    expect(h.notify).toHaveBeenCalledTimes(1);
    expect(h.notify.mock.calls[0]![0]).toContain('超上限');
    expect(h.changed).not.toHaveBeenCalled();
    expect(h.scene.tweens.activeCount).toBe(0);
    expect(h.images).toHaveLength(20);
    // 腾出一格：同一动作重试成功，奖励足额。
    const freed = h.bag.read();
    expect(h.bag.write({ ...freed, inventory: { ...freed.inventory, chip: 90 } })).toBe(true);
    action.run();
    expect(h.bag.ciningChestOpened(box.id)).toBe(true);
    expect(itemCount(h.bag.read(), 'chip')).toBe(90 + box.chips);
    expect(h.images[0]!.texture.key).toBe(CH01_KITCHEN_ASSET_KEYS.chest.closed);
    settleChestFx(h.scene);
    expect(h.images[0]!.texture.key).toBe(CH01_KITCHEN_ASSET_KEYS.chest.open);
    expect(h.changed).toHaveBeenCalledTimes(1);
    chests.destroy();
  });

  it('20 箱全收集（纯逻辑 + 真实 CINING_CHESTS）：每箱只开一次、奖励只按种子+id 发一次', () => {
    let run: RunStateV1 = { ...starterRun(), chestSeed: 777 };
    for (const box of CINING_CHESTS) {
      const result = openCiningChest(run, box.id, CINING_CHESTS);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      run = result.run;
      expect(openCiningChest(run, box.id, CINING_CHESTS).ok).toBe(false);
    }
    // 20 箱全部落在周目 maps.cining.chests；没有一条 chest.* 写进 flags（不会顶掉 64 项上限）。
    expect(readCiningSnapshot(run).chests).toHaveLength(20);
    expect(Object.keys(run.flags).filter((k) => k.startsWith('chest.'))).toEqual([]);
    expect(itemCount(run, 'chip')).toBe(CINING_CHESTS.reduce((sum, b) => sum + b.chips, 0));
  });

  it('开箱触发开箱音（含减弱动效 ctx）：CiningChests → 共享 ChestView.playOpen → ciningSfx.chestOpen', () => {
    const spy = vi.spyOn(ciningSfx, 'chestOpen');
    const h = harness(true); // 减弱动效：只切静帧，声音照常
    const chests = new CiningChests(h.ctx);
    const box = CINING_CHESTS[0]!;
    h.visible.add(tileKey(box.at[0], box.at[1]));
    h.player.position = tileCenter(ROOM, box.at[0], box.at[1]);
    const action = chests.action()!;
    action.run();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![0]).toEqual({ volume: 0.5 });
    expect(itemCount(h.bag.read(), 'chip')).toBe(box.chips);
    // 已开箱重复动作：不再提交也不再响。
    action.run();
    expect(spy).toHaveBeenCalledTimes(1);
    chests.destroy();
    spy.mockRestore();
  });

  it('destroy 后 update/action 都是 no-op，不抛错', () => {
    const h = harness();
    const chests = new CiningChests(h.ctx);
    const box = CINING_CHESTS[0]!;
    h.visible.add(tileKey(box.at[0], box.at[1]));
    h.player.position = tileCenter(ROOM, box.at[0], box.at[1]);
    chests.destroy();
    expect(h.images.every((img) => img.destroyed)).toBe(true);
    expect(() => chests.update()).not.toThrow();
    expect(chests.action()).toBeNull();
  });
});
