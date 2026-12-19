import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * `ChestRewardFx` 直接读取 `AVM_THEME` / `cssColor`；`theme.ts` 会 import `@phaser-mvvm/phaser`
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
import { CHIP_GEM_COLOR } from '../src/theme/fragment-colors';
import { AVM_THEME } from '../src/theme/theme';
import { cssColor } from '../src/theme/avm-tokens';
import { ITEM_ICON_KEYS } from '../src/ui/rpg-menu-model';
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
import {
  CHEST_REWARD_TIMING,
  ChestRewardFx,
  chestRewardIcons,
  destroyChestRewardFx,
  getChestRewardFx,
} from '../src/ui/chest-reward-fx';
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

describe('奖励 → 真实图标映射', () => {
  it('识能碎屑逐枚复用心图碎片宝石并带暖金 tint；零食复用背包原图标', () => {
    const icons = chestRewardIcons([
      { id: 'chip', count: 3 },
      { id: 'nuggets', count: 1 },
      { id: 'bun', count: 1 },
      { id: 'cola', count: 1 },
      { id: 'flour', count: 1 },
      { id: 'spicy', count: 1 },
    ]);
    expect(icons).toHaveLength(8);
    expect(icons.map((icon) => icon.serial)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    for (const icon of icons.slice(0, 3)) {
      expect(icon.iconKey).toBe(ITEM_ICON_KEYS.chip);
      expect(icon.tint).toBe(CHIP_GEM_COLOR);
    }
    for (const id of ['nuggets', 'bun', 'cola', 'flour', 'spicy'] as const) {
      const icon = icons.find((entry) => entry.id === id)!;
      expect(icon.iconKey).toBe(ITEM_ICON_KEYS[id]);
      expect(icon.tint).toBeUndefined();
    }
    expect(chestRewardIcons([])).toEqual([]);
    expect(chestRewardIcons([{ id: 'chip', count: 0 }])).toEqual([]);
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

  it('减弱动效：直接切 open 合成静帧，不建 tween/光效、不飞奖励', () => {
    const { scene, view, rewards, presenter } = viewHarness({ reduced: true });
    expect(view.playOpen(rewards)).toBe(true);
    expect(view.isAnimating).toBe(false);
    expect(view.image.texture.key).toBe(KEYS.open);
    expect(view.image.visible).toBe(false); // 显隐仍由场景视野决定
    expect(scene.images).toHaveLength(1);
    expect(scene.tweens.entries).toHaveLength(0);
    expect(presenter!.show).not.toHaveBeenCalled();
    // 即使构造未标 reduced，playOpen 传入 reduced 也走同一短路。
    const second = viewHarness();
    expect(second.view.playOpen(second.rewards, { reduced: true })).toBe(true);
    expect(second.view.image.texture.key).toBe(KEYS.open);
    expect(second.presenter!.show).not.toHaveBeenCalled();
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

describe('ChestRewardFx · 真实奖励依次飞入收纳徽记', () => {
  function fxHarness() {
    const scene = new FakeScene();
    const anchor = { x: 600, y: 300 };
    const world = { x: 420, y: 700 };
    const fx = new ChestRewardFx(asScene(scene));
    return { scene, anchor, world, fx };
  }

  it('延迟起飞时按当时的相机位置换算屏幕坐标（不是 show 那一刻的旧镜头）', () => {
    const { scene, anchor, world, fx } = fxHarness();
    scene.time.now = 1000;
    scene.cameras.main.scrollX = 40;
    scene.cameras.main.scrollY = 100;
    fx.show([{ id: 'chip', count: 1 }], world, { badgeAnchor: anchor });
    // show 当下不创建图标（只显示徽记），计时器仍待触发。
    expect(scene.time.pending).toBe(1);
    expect(scene.images.filter((img) => img.texture.key === ITEM_ICON_KEYS.chip)).toHaveLength(0);
    // 430ms 内玩家/镜头移动了 280px。
    scene.cameras.main.scrollX = 320;
    scene.cameras.main.scrollY = 200;
    scene.time.runAll();
    const icon = scene.images.find((img) => img.texture.key === ITEM_ICON_KEYS.chip)!;
    expect(icon).toBeDefined();
    // serial 0 的散开 dx = -9；屏幕 x = (420-320)-9；y 初值 = (700-200)-2+6。
    expect(icon.x).toBe(420 - 320 - 9);
    expect(icon.y).toBe(700 - 200 - 2 + 6);
    expect(icon.tint).toBe(CHIP_GEM_COLOR);
    expect(icon.scrollFactor).toBe(0);
  });

  it('徽记明显可见：金环挎包图 + 主题色「收纳」字；真实图标按数量错峰起飞并收进徽记', () => {
    const { scene, anchor, world, fx } = fxHarness();
    fx.show(
      [{ id: 'chip', count: 2 }, { id: 'nuggets', count: 1 }],
      world,
      { badgeAnchor: anchor },
    );
    // 3 个奖励单位 → 3 个错峰 timer：430 / 560 / 690。
    const delays = scene.time.timers.map((timer) => timer.delay);
    expect(delays).toEqual([430, 560, 690]);
    const badge = scene.images.find((img) => img.texture.key === KEYS.badge)!;
    expect(badge).toBeDefined();
    expect(badge.visible).toBe(true);
    expect(badge.scrollFactor).toBe(0);
    expect(badge.depth).toBe(scene.images[0]!.depth);
    expect(badge.scaleX).toBeCloseTo(CHEST_REWARD_TIMING.badgeScale, 6);
    const label = scene.texts.find((entry) => entry.text === '收纳')!;
    expect(label).toBeDefined();
    expect(label.visible).toBe(true);
    expect(label.scrollFactor).toBe(0);
    expect(label.style.color).toBe(cssColor(AVM_THEME.colors.focusRing));
    expect(label.style.stroke).toBe(cssColor(AVM_THEME.colors.background));
    expect(label.style.fontFamily).toBe(AVM_THEME.fontFamily);
    // 徽记淡入中：尚未完全显示前 timer 已排好。
    scene.tweens.finishAll(); // 让徽记淡入/脉冲完成（此时奖励 timer 还没触发）
    expect(badge.alpha).toBe(1);
    expect(label.alpha).toBe(1);

    scene.time.runAll(); // 依次触发三枚图标生成
    const iconImages = scene.images.filter(
      (img) => img.texture.key === ITEM_ICON_KEYS.chip || img.texture.key === ITEM_ICON_KEYS.nuggets,
    );
    expect(iconImages).toHaveLength(3);
    expect(iconImages.filter((img) => img.tint === CHIP_GEM_COLOR)).toHaveLength(2);
    expect(iconImages.filter((img) => img.tint === null && img.texture.key === ITEM_ICON_KEYS.nuggets)).toHaveLength(1);
    expect(iconImages.every((img) => img.scrollFactor === 0 && img.alpha === 0)).toBe(true);
    expect(fx.inFlightCount).toBe(3);

    // 推进弹起/飞行：图标向徽记落点靠近、缩小，随后被销毁收纳。
    scene.tweens.finishAll();
    expect(fx.inFlightCount).toBe(0);
    expect(fx.pendingCount).toBe(0);
    expect(iconImages.every((img) => img.destroyed)).toBe(true);
    // 全部落袋后停留 680ms 再淡出。
    expect(scene.time.pending).toBe(1);
    expect(scene.time.timers.filter((t) => !t.removed && !t.fired)[0]!.delay).toBe(
      CHEST_REWARD_TIMING.lingerMs,
    );
    expect(badge.visible).toBe(true);
    scene.time.runAll();
    scene.tweens.finishAll();
    expect(badge.visible).toBe(false);
    expect(label.visible).toBe(false);
    expect(badge.alpha).toBe(0);
    expect(scene.tweens.activeCount).toBe(0);
  });

  it('徽记淡出中再开一箱：撤掉旧淡出 tween、恢复完全不透明并继续吸收新奖励，不残图不漂移', () => {
    const { scene, anchor, world, fx } = fxHarness();
    fx.show([{ id: 'chip', count: 1 }], world, { badgeAnchor: anchor });
    // 第一箱全部收完并进入 680ms 停留 → 触发隐藏 timer → 淡出 tween 进行中。
    scene.time.runAll();
    scene.tweens.finishAll();
    scene.time.runAll();
    const badge = scene.images.find((img) => img.texture.key === KEYS.badge)!;
    const label = scene.texts.find((entry) => entry.text === '收纳')!;
    scene.tweens.advance(0.5);
    expect(badge.alpha).toBeGreaterThan(0);
    expect(badge.alpha).toBeLessThan(1);
    const oldActive = scene.tweens.activeCount;
    expect(oldActive).toBeGreaterThan(0);

    // 第二箱此时打开（新的奖励、新的来源点）。
    fx.show([{ id: 'bun', count: 1 }], { x: 150, y: 420 }, { badgeAnchor: anchor });
    // 旧淡出 tween 必须被移除；只保留新的淡入/脉冲 tween。
    expect(scene.tweens.entries.filter((entry) => !entry.removed && !entry.fired).length).toBeLessThan(oldActive + 2);
    scene.time.runAll();
    scene.tweens.finishAll();
    // 徽记保持唯一且完整显示，新图标已收纳销毁，没有残图。
    expect(scene.images.filter((img) => img.texture.key === KEYS.badge)).toHaveLength(1);
    expect(badge.visible).toBe(true);
    expect(badge.alpha).toBeCloseTo(1, 6);
    expect(badge.scaleX).toBeCloseTo(CHEST_REWARD_TIMING.badgeScale, 5);
    expect(label.alpha).toBeCloseTo(1, 6);
    expect(fx.inFlightCount).toBe(0);
    expect(fx.pendingCount).toBe(0);
    expect(scene.images.find((img) => img.texture.key === ITEM_ICON_KEYS.bun)?.destroyed).toBe(true);
    // 第二次停留结束后才隐藏。
    expect(scene.time.pending).toBe(1);
    scene.time.runAll();
    scene.tweens.finishAll();
    expect(badge.visible).toBe(false);
    expect(scene.tweens.activeCount).toBe(0);
  });

  it('减弱动效直接跳过奖励飞入/徽记（不建 timer、不建对象）', () => {
    const { scene, anchor, world, fx } = fxHarness();
    fx.show([{ id: 'chip', count: 1 }], world, { badgeAnchor: anchor, reduced: true });
    expect(scene.time.timers).toHaveLength(0);
    expect(scene.images).toHaveLength(0);
    expect(scene.texts).toHaveLength(0);
    expect(fx.pendingCount).toBe(0);
    expect(fx.hasBadge).toBe(false);
  });

  it('离场清理：飞行中途/计时器待触发时 destroyChestRewardFx 清掉全部 timer、tween、图标、徽记与字', () => {
    const scene = new FakeScene();
    const fx = getChestRewardFx(asScene(scene));
    const world = { x: 420, y: 700 };
    fx.show([{ id: 'chip', count: 2 }, { id: 'cola', count: 1 }], world, { badgeAnchor: { x: 600, y: 300 } });
    scene.time.runAll(); // 三枚图标均已创建，pop tween 待跑
    scene.tweens.advance(0.5); // 弹起中途
    const badge = scene.images.find((img) => img.texture.key === KEYS.badge)!;
    const liveIcons = scene.images.filter(
      (img) => img.texture.key === ITEM_ICON_KEYS.chip || img.texture.key === ITEM_ICON_KEYS.cola,
    );
    expect(liveIcons.length).toBe(3);
    destroyChestRewardFx(asScene(scene));
    expect(badge.destroyed).toBe(true);
    expect(scene.texts.every((entry) => entry.destroyed)).toBe(true);
    expect(liveIcons.every((img) => img.destroyed)).toBe(true);
    expect(scene.tweens.activeCount).toBe(0);
    expect(scene.time.pending).toBe(0);
    // 再调用与旧实例后续操作都安全；同场景可重新懒建一个干净实例。
    expect(() => destroyChestRewardFx(asScene(scene))).not.toThrow();
    expect(() => fx.show([{ id: 'chip', count: 1 }], world)).not.toThrow();
    expect(scene.images.filter((img) => img.active).length).toBe(0);
    const fresh = getChestRewardFx(asScene(scene));
    expect(fresh).not.toBe(fx);
    fresh.show([{ id: 'chip', count: 1 }], world, { badgeAnchor: { x: 600, y: 300 } });
    expect(scene.time.pending).toBe(1);
    destroyChestRewardFx(asScene(scene));
  });

  it('计时器待触发（图标尚未生成）时离场也能被 destroy 清干净', () => {
    const scene = new FakeScene();
    const fx = getChestRewardFx(asScene(scene));
    fx.show([{ id: 'spicy', count: 1 }], { x: 420, y: 700 }, { badgeAnchor: { x: 600, y: 300 } });
    expect(scene.time.pending).toBe(1);
    destroyChestRewardFx(asScene(scene));
    expect(scene.time.pending).toBe(0);
    scene.time.runAll();
    expect(scene.images.some((img) => img.active && img.texture.key === ITEM_ICON_KEYS.spicy)).toBe(false);
    expect(scene.tweens.activeCount).toBe(0);
  });
});
