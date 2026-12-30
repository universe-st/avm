import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * `ChestView` / `ExplorePickup`（经 `dorm-pickup.ts`）会读到 `AVM_THEME` / `cssColor`；`theme.ts` 会 import `@phaser-mvvm/phaser`
 * （Node 里拉起 Phaser 浏览器入口会炸）。与 `test/avm-tokens.test.ts` / `test/attack-target.test.ts`
 * 同一套挡法：只替换 `DARK_THEME` / `setTheme`，`AVM_THEME` 自身覆盖值保持真实。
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
import {
  CHEST_GLOW_MS,
  CHEST_LAST_FRAME,
  CHEST_OPEN_MS,
  CHEST_REWARD_EMIT,
  ChestView,
  chestFrameIndex,
  chestGlowEnvelope,
  type ChestRewardPresenter,
} from '../src/world/chest-view';
import { ciningSfx } from '../src/audio/cining-sound';
import { chestPickupRows, dropPickupRows } from '../src/ui/dorm-feedback-model';
import { FakeScene } from './helpers/chest-fake-scene';

const KEYS = CH01_KITCHEN_ASSET_KEYS.chest;

function asScene(scene: FakeScene): Phaser.Scene {
  return scene as unknown as Phaser.Scene;
}

function viewHarness(options: { opened?: boolean; reduced?: boolean; presenter?: ChestRewardPresenter | null } = {}) {
  const scene = new FakeScene();
  const rewards = [{ id: 'chip', count: 2 } as const, { id: 'nuggets', count: 1 } as const];
  const presenter: ChestRewardPresenter | null =
    options.presenter === undefined ? { show: vi.fn() } : options.presenter;
  const view = new ChestView({
    scene: asScene(scene),
    x: 500,
    y: 900,
    depth: 1234,
    opened: options.opened,
    reduced: options.reduced,
    id: 'test.chest',
    rewardPresenter: presenter,
  });
  return { scene, view, rewards, presenter };
}

afterEach(() => vi.unstubAllGlobals());

describe('宝箱开盖纯时间函数', () => {
  it('chestFrameIndex 把缓动值单调映射到 0..10 并夹紧/NaN 安全', () => {
    expect(chestFrameIndex(Number.NaN)).toBe(0);
    expect(chestFrameIndex(-1)).toBe(0);
    expect(chestFrameIndex(0)).toBe(0);
    expect(chestFrameIndex(0.99)).toBe(0);
    expect(chestFrameIndex(1)).toBe(1);
    expect(chestFrameIndex(4.57)).toBe(4);
    expect(chestFrameIndex(9.99)).toBe(9);
    expect(chestFrameIndex(10)).toBe(10);
    expect(chestFrameIndex(999)).toBe(CHEST_LAST_FRAME);
    let previous = -1;
    for (let i = 0; i <= 100; i += 1) {
      const frame = chestFrameIndex((i / 100) * CHEST_LAST_FRAME);
      expect(frame).toBeGreaterThanOrEqual(previous);
      previous = frame;
    }
  });

  it('chestGlowEnvelope 从 0 升到 1（p=0.35）再回到 0', () => {
    expect(chestGlowEnvelope(Number.NaN)).toBe(0);
    expect(chestGlowEnvelope(0)).toBe(0);
    expect(chestGlowEnvelope(0.35)).toBeCloseTo(1, 6);
    expect(chestGlowEnvelope(1)).toBe(0);
    expect(chestGlowEnvelope(0.175)).toBeGreaterThan(0);
    expect(chestGlowEnvelope(0.675)).toBeGreaterThan(0);
    expect(chestGlowEnvelope(1.4)).toBe(0);
  });
});

describe('ChestView · 两关共享开盖表现', () => {
  it('常态：单张合成图 + origin(0.5,1) + depth；syncState 同步显隐/alpha/tint 且不换错贴图', () => {
    const { scene, view } = viewHarness();
    expect(scene.images).toHaveLength(1);
    const image = view.image;
    expect(image.x).toBe(500);
    expect(image.y).toBe(900);
    expect(image.originX).toBe(0.5);
    expect(image.originY).toBe(1);
    expect(image.depth).toBe(1234);
    expect(image.visible).toBe(false);
    expect(image.texture.key).toBe(KEYS.closed);

    view.syncState(false, { visible: true, alpha: 1 });
    expect(image.visible).toBe(true);
    expect(image.alpha).toBe(1);
    expect(image.tint).toBeNull();
    expect(view.isAnimating).toBe(false);

    view.syncState(false, { visible: true, alpha: 0.55, tint: 0x333333 });
    expect(image.alpha).toBe(0.55);
    expect(image.tint).toBe(0x333333);
    view.syncState(false, { visible: false, alpha: 1, tint: null });
    expect(image.visible).toBe(false);
    expect(image.tint).toBeNull();
    expect(scene.tweens.entries).toHaveLength(0);
  });

  it('已开箱构造：直接 open 合成静帧，不重播/不建 tween', () => {
    const { scene, view, rewards, presenter } = viewHarness({ opened: true });
    expect(view.image.texture.key).toBe(KEYS.open);
    expect(view.isOpened).toBe(true);
    expect(view.isAnimating).toBe(false);
    expect(view.playOpen(rewards)).toBe(false);
    expect(presenter!.show).not.toHaveBeenCalled();
    expect(scene.tweens.entries).toHaveLength(0);
    expect(view.currentKey).toBe(KEYS.open);
  });

  it('视野状态未变时 syncState 幂等，不重复写显隐 / alpha / tint / 贴图', () => {
    const { view } = viewHarness();
    view.syncState(false, { visible: true, alpha: 1, tint: null });
    const image = view.image;
    const setVisible = vi.spyOn(image, 'setVisible');
    const setAlpha = vi.spyOn(image, 'setAlpha');
    const setTint = vi.spyOn(image, 'setTint');
    const clearTint = vi.spyOn(image, 'clearTint');
    const setTexture = vi.spyOn(image, 'setTexture');
    for (let frame = 0; frame < 60; frame += 1) {
      view.syncState(false, { visible: true, alpha: 1, tint: null });
    }
    expect(setVisible).not.toHaveBeenCalled();
    expect(setAlpha).not.toHaveBeenCalled();
    expect(setTint).not.toHaveBeenCalled();
    expect(clearTint).not.toHaveBeenCalled();
    expect(setTexture).not.toHaveBeenCalled();
    view.syncState(false, { visible: true, alpha: 0.55, tint: 0x333333 });
    expect(setAlpha).toHaveBeenCalledTimes(1);
    expect(setTint).toHaveBeenCalledTimes(1);
    expect([image.alpha, image.tint]).toEqual([0.55, 0x333333]);
    view.syncState(false, { visible: true, alpha: 1, tint: null });
    expect(setAlpha).toHaveBeenCalledTimes(2);
    expect(clearTint).toHaveBeenCalledTimes(1);
    expect([image.alpha, image.tint]).toEqual([1, null]);
    vi.restoreAllMocks();
  });

  it('开盖时间线：11 帧（闭→sheet f01..f09→开）连续单调，结束回 open 合成并销毁光效子图', () => {
    const { scene, view, rewards, presenter } = viewHarness();
    view.syncState(false, { visible: true, alpha: 1 });
    const added = scene.images.length; // 1
    expect(view.playOpen(rewards)).toBe(true);
    expect(view.isAnimating).toBe(true);
    expect(view.image.texture.key).toBe(KEYS.closed);
    // 生成了内胆暖光遮罩 + 柔光两个 ADD 子图（同脚底深度）。
    const overlays = scene.images.slice(added);
    expect(overlays).toHaveLength(2);
    expect(overlays.every((img) => img.blendMode === 1 && img.depth === 1234)).toBe(true);
    expect(overlays.every((img) => img.visible === false && img.alpha === 0)).toBe(true);
    // 奖励表现器拿到真实奖励、箱口世界坐标与未减弱标记。
    expect(presenter!.show).toHaveBeenCalledTimes(1);
    expect(presenter!.show).toHaveBeenCalledWith(
      rewards,
      { x: 500 + CHEST_REWARD_EMIT.dx, y: 900 + CHEST_REWARD_EMIT.dy },
      { reduced: false },
    );
    // 运行时把 sheet 切成 9 个命名帧（f01..f09）。
    const sheetFrames = scene.textureFrames.get(KEYS.sheet);
    expect(sheetFrames).toBeDefined();
    for (let i = 1; i <= 9; i += 1) {
      expect(sheetFrames!.has(`f${String(i).padStart(2, '0')}`)).toBe(true);
    }

    const seen: string[] = [];
    const record = () => {
      seen.push(view.image.texture.key === KEYS.sheet ? view.image.frame.name : view.image.texture.key);
    };
    record();
    for (const progress of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) {
      scene.tweens.advance(progress);
      record();
    }
    expect(seen).toEqual([
      KEYS.closed,
      'f01',
      'f02',
      'f03',
      'f04',
      'f05',
      'f06',
      'f07',
      'f08',
      'f09',
      KEYS.open,
    ]);
    // 光效在开盖中段点亮（alpha > 0），不是永远 0。
    scene.tweens.advance(0.4);
    expect(overlays[0]!.alpha).toBeGreaterThan(0);
    expect(overlays[0]!.visible).toBe(true);
    // 走完两条 tween：回 open 静态 key、销毁光效、停止动画。
    scene.tweens.finishAll();
    expect(view.isAnimating).toBe(false);
    expect(view.image.texture.key).toBe(KEYS.open);
    expect(view.image.frame.name).toBe('__BASE');
    expect(overlays.every((img) => img.destroyed)).toBe(true);
    expect(view.currentFrame).toBe(CHEST_LAST_FRAME);
    expect(CHEST_OPEN_MS).toBeGreaterThan(0);
    expect(CHEST_GLOW_MS).toBeGreaterThan(0);
  });

  it('连点/重复 playOpen 幂等：动画中或已开都不再启动、不重复通知奖励表现器', () => {
    const { scene, view, rewards, presenter } = viewHarness();
    expect(view.playOpen(rewards)).toBe(true);
    expect(view.playOpen(rewards)).toBe(false);
    expect(view.playOpen(rewards)).toBe(false);
    expect(presenter!.show).toHaveBeenCalledTimes(1);
    scene.tweens.advance(0.5);
    expect(view.playOpen(rewards)).toBe(false);
    scene.tweens.finishAll();
    expect(view.isOpened).toBe(true);
    expect(view.playOpen(rewards)).toBe(false);
    expect(presenter!.show).toHaveBeenCalledTimes(1);
  });

  it('减弱动效：直接切 open 合成静帧，不建 tween/光效；仍把奖励交给寝室同款卡片（静态阅读）', () => {
    const { scene, view, rewards, presenter } = viewHarness({ reduced: true });
    expect(view.playOpen(rewards)).toBe(true);
    expect(view.isAnimating).toBe(false);
    expect(view.image.texture.key).toBe(KEYS.open);
    expect(view.image.visible).toBe(false); // 显隐仍由场景视野决定
    expect(scene.images).toHaveLength(1);
    expect(scene.tweens.entries).toHaveLength(0);
    // 减弱动效不再吞掉奖励表现：卡片队列照常收到 {reduced:true}（DormPickup 展示静态卡片）。
    expect(presenter!.show).toHaveBeenCalledTimes(1);
    expect(presenter!.show).toHaveBeenCalledWith(
      rewards,
      { x: 500 + CHEST_REWARD_EMIT.dx, y: 900 + CHEST_REWARD_EMIT.dy },
      { reduced: true },
    );
    // 即使构造未标 reduced，playOpen 传入 reduced 也走同一短路。
    const second = viewHarness();
    expect(second.view.playOpen(second.rewards, { reduced: true })).toBe(true);
    expect(second.view.image.texture.key).toBe(KEYS.open);
    expect(second.presenter!.show).toHaveBeenCalledTimes(1);
    expect(second.presenter!.show).toHaveBeenCalledWith(
      second.rewards,
      { x: 500 + CHEST_REWARD_EMIT.dx, y: 900 + CHEST_REWARD_EMIT.dy },
      { reduced: true },
    );
  });

  it('视野压暗/探索记忆 alpha 在动画中仍生效于底图与光效，且不会覆盖当前帧', () => {
    const { scene, view, rewards } = viewHarness();
    view.syncState(false, { visible: true, alpha: 1, tint: null });
    view.playOpen(rewards);
    scene.tweens.advance(0.3);
    const frameBefore = view.image.frame.name;
    const overlay = scene.images[1]!;
    view.setVision(true, 0x445566, 0.55);
    expect(view.image.tint).toBe(0x445566);
    expect(overlay.tint).toBe(0x445566);
    expect(overlay.alpha).toBeLessThanOrEqual(0.55);
    expect(view.image.texture.key).toBe(KEYS.sheet);
    expect(view.image.frame.name).toBe(frameBefore);
    // 慈宁宫 syncState 已开也不得把进行中的 sheet 帧覆盖成 open。
    view.syncState(true, { visible: false, alpha: 0.55, tint: null });
    expect(view.image.visible).toBe(false);
    expect(overlay.visible).toBe(false);
    expect(view.image.frame.name).toBe(frameBefore);
    scene.tweens.finishAll();
    expect(view.image.texture.key).toBe(KEYS.open);
    view.syncState(true, { visible: true, alpha: 0.55, tint: null });
    expect(view.image.alpha).toBeCloseTo(0.55, 5);
    expect(view.image.visible).toBe(true);
  });

  it('离场清理：动画中途 destroy 会移除 tween、销毁光效和底图；之后调用全部安全 no-op', () => {
    const { scene, view, rewards } = viewHarness();
    view.syncState(false, { visible: true, alpha: 1 });
    view.playOpen(rewards);
    scene.tweens.advance(0.3);
    const overlay = scene.images[1]!;
    const halo = scene.images[2]!;
    view.destroy();
    expect(view.isDestroyed).toBe(true);
    expect(view.isAnimating).toBe(false);
    expect(overlay.destroyed).toBe(true);
    expect(halo.destroyed).toBe(true);
    expect(view.image.active).toBe(false);
    expect(scene.tweens.activeCount).toBe(0);
    expect(() => view.destroy()).not.toThrow();
    expect(() => view.syncState(true, { visible: true })).not.toThrow();
    expect(() => view.setVision(true)).not.toThrow();
    expect(view.playOpen(rewards)).toBe(false);
  });

  it('从动画中立即收尾（异常兜底）：回 open 并清理光效', () => {
    const { scene, view, rewards } = viewHarness();
    view.playOpen(rewards);
    scene.tweens.advance(0.2);
    view.finishImmediately();
    expect(view.isAnimating).toBe(false);
    expect(view.image.texture.key).toBe(KEYS.open);
    expect(scene.tweens.activeCount).toBe(0);
    expect(scene.images.slice(1).every((img) => img.destroyed)).toBe(true);
  });
});



describe('开箱音效 · 两关共用 ChestView（邮件 uid=263）', () => {
  afterEach(() => vi.restoreAllMocks());

  it('打开瞬间触发一次 ciningSfx.chestOpen；重复/已开不再响，减弱动效仍播', () => {
    const spy = vi.spyOn(ciningSfx, 'chestOpen');
    const { view, rewards } = viewHarness();
    expect(view.playOpen(rewards)).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![0]).toEqual({ volume: 0.5 });
    // 动画中 / 已开重复调用：幂等返回 false，不重复出声。
    expect(view.playOpen(rewards)).toBe(false);
    expect(view.playOpen(rewards)).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);
    // 已开箱构造：不开盖也不响。
    const opened = viewHarness({ opened: true });
    expect(opened.view.playOpen(opened.rewards)).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);
    // 减弱动效：只跳视觉位移，开箱音照常触发（音效不归 motion 管）。
    const reduced = viewHarness({ reduced: true });
    expect(reduced.view.playOpen(reduced.rewards)).toBe(true);
    expect(spy).toHaveBeenCalledTimes(2);
    // 即使构造未标 reduced、playOpen 传 reduced，也照常响。
    const second = viewHarness();
    expect(second.view.playOpen(second.rewards, { reduced: true })).toBe(true);
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('合成器不可用（HTML5/无音频宿主）时静默降级，不抛错、不影响开箱', () => {
    const { view, rewards } = viewHarness();
    // FakeScene 没有 sound.context → ciningSfx.attach 失败、chestOpen 返回 false，不应抛出。
    expect(() => view.playOpen(rewards)).not.toThrow();
    expect(view.isAnimating).toBe(true);
  });

  it('慈宁宫与御膳房开箱接线同源：都调 ChestView.playOpen，无一侧被 reduced 闸掉声音', () => {
    const fieldChests = readFileSync(
      join(process.cwd(), 'src/explore/features/chests/field-chests.ts'),
      'utf8',
    );
    const cining = readFileSync(join(process.cwd(), 'src/world/cining-chests.ts'), 'utf8');
    const kitchen = readFileSync(join(process.cwd(), 'src/scenes/ch01-kitchen-scene.ts'), 'utf8');
    const view = readFileSync(join(process.cwd(), 'src/world/chest-view.ts'), 'utf8');
    // 慈宁宫走公共 FieldChests（薄包装不自己调 playOpen），公共实现把 reduced 原样交给 ChestView。
    expect(cining).toContain("from '../explore/features/chests/field-chests'");
    expect(cining).not.toContain('playOpen(');
    expect(fieldChests).toContain('view.view.playOpen(result.rewards, { reduced: this.options.reduced })');
    expect(kitchen).toContain('chest.view.playOpen(result.rewards, { reduced: this.reduced })');
    // 开箱音在 ChestView 里、在 reduced 短路之前触发。
    const playOpen = view.slice(view.indexOf('playOpen(rewards: readonly ChestReward[]'));
    const soundAt = playOpen.indexOf('ciningSfx.chestOpen(');
    const reducedBranch = playOpen.indexOf('if (reduced || !hasTweens)');
    expect(soundAt).toBeGreaterThan(-1);
    expect(reducedBranch).toBeGreaterThan(soundAt);
    // 旧的御膳房专属 latch 音被 reduced 闸住（`if (started && !this.reduced)`）已移除。
    expect(kitchen).not.toContain('if (started && !this.reduced)');
  });
});

describe('宝箱/掉落奖励 → 寝室同款卡片行（邮件 uid=263）', () => {
  it('ChestReward[] 按 ITEM_ORDER 排、同 id 合并、非法/零/负数丢弃', () => {
    expect(chestPickupRows([{ id: 'chip', count: 2 }, { id: 'nuggets', count: 1 }])).toEqual([
      { id: 'nuggets', count: 1 },
      { id: 'chip', count: 2 },
    ]);
    expect(chestPickupRows([
      { id: 'chip', count: 1 },
      { id: 'spicy', count: 1 },
      { id: 'chip', count: 2 },
      { id: 'cola', count: 0 },
      { id: 'bun', count: -3 },
      { id: 'phantom' as never, count: 5 },
    ])).toEqual([
      { id: 'spicy', count: 1 },
      { id: 'chip', count: 3 },
    ]);
    expect(chestPickupRows([])).toEqual([]);
    // 真实一箱的口径：碎屑 ×1–3 + 零食 ×0/1。
    expect(chestPickupRows([{ id: 'chip', count: 3 }, { id: 'bun', count: 1 }])).toEqual([
      { id: 'bun', count: 1 },
      { id: 'chip', count: 3 },
    ]);
  });

  it('DropBundle 只取背包物品（含识能碎屑），碎片不进物品卡片', () => {
    expect(dropPickupRows({
      fragments: { 'emo.calm.shard': 1 },
      items: { chip: 2, spicy: 1, ghost: 9 },
    })).toEqual([
      { id: 'spicy', count: 1 },
      { id: 'chip', count: 2 },
    ]);
    expect(dropPickupRows({ fragments: { 'emo.calm.shard': 1 }, items: {} })).toEqual([]);
  });
});
