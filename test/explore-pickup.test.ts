import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * `ExplorePickup` / `DormPickup` 走 `theme.ts` → `@phaser-mvvm/phaser`；与
 * `test/chest-presentation.test.ts` 同一套挡法（Node 里不能拉 Phaser 浏览器入口）。
 */
vi.mock('@phaser-mvvm/phaser', () => {
  const theme = {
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
  };
  return { DARK_THEME: theme, getTheme: () => theme, setTheme: () => {} };
});

import type Phaser from 'phaser';
import type { Widget } from '@phaser-mvvm/phaser';
import { planViewport, setViewportPlan } from '../src/app/viewport';
import { SCREEN_LAYERS } from '../src/render/layers';
import { CHIP_GEM_COLOR } from '../src/theme/fragment-colors';
import { DormPickup } from '../src/ui/dorm-pickup';
import {
  EXPLORE_PICKUP_CARD_Y,
  ExplorePickup,
  destroyExplorePickup,
  explorePickupToScreen,
  getExplorePickup,
} from '../src/ui/explore-pickup';
import { FakeScene } from './helpers/chest-fake-scene';

function asScene(scene: FakeScene): Phaser.Scene {
  return scene as unknown as Phaser.Scene;
}

/** 假页眉菜单按钮：飞入终点应落在 (600+32, 80+32) = (632, 112)。 */
const MENU = {
  name: 'stage-header-menu',
  visible: true,
  appliedRect: { width: 64, height: 64 },
  getWorldTransformMatrix: () => ({
    transformPoint: (x: number, y: number) => ({ x: 600 + x, y: 80 + y }),
  }),
  getWidgetChildren: () => [],
} as unknown as Widget;

type PickupLike = { sync(dt: number, available: boolean, page: Widget | null): void };

/** 以 10ms 步进推进到给定年龄，最后补一次 dt=0 渲染当前年龄的帧。 */
function advance(pickup: PickupLike, age: { value: number }, ms: number, available = true): void {
  let remaining = ms;
  while (remaining > 0) {
    const step = Math.min(10, remaining);
    pickup.sync(step, available, MENU);
    age.value += step;
    remaining -= step;
  }
  pickup.sync(0, available, MENU);
}

const card = (scene: FakeScene) => scene.containers.find((c) => c.name === 'dorm-pickup')!;
const icon = (scene: FakeScene) => scene.images.find((i) => i.name === 'dorm-pickup-icon')!;
const quantityText = (scene: FakeScene) => scene.texts.find((t) => t.text.includes('×'))!;

beforeEach(() => {
  setViewportPlan(planViewport(390, 844, 2)); // designHeight = 1558
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('探索获得物品 · 寝室同款 DormPickup 卡片（邮件 uid=263）', () => {
  it('开箱奖励：图标从箱口屏幕坐标升起 → 落卡、数量滚动 → 停读 → 飞向右上菜单后释放', () => {
    const scene = new FakeScene();
    scene.cameras.main.scrollX = 100;
    scene.cameras.main.scrollY = 200;
    const pickup = new ExplorePickup(asScene(scene), false);
    pickup.show([{ id: 'chip', count: 2 }], { x: 420, y: 700 });
    expect(pickup.pendingCount).toBe(1);
    expect(pickup.activeId).toBe('chip');
    // 纯表现：不入队/不写任何存储。
    const age = { value: 0 };
    advance(pickup, age, 0);

    const cardObj = card(scene);
    const iconObj = icon(scene);
    // 卡片固定屏幕层（scrollFactor 0）+ 设计 y=930（390×844→1558）。
    expect(cardObj.scrollFactor).toBe(0);
    expect(cardObj.depth).toBe(SCREEN_LAYERS.stamp);
    expect(cardObj.x).toBe(360);
    expect(cardObj.y).toBe(EXPLORE_PICKUP_CARD_Y);
    expect(scene.texts.some((t) => t.text === '获得物品')).toBe(true);
    expect(scene.texts.some((t) => t.text === '识能碎屑 ×2')).toBe(true);
    // 图标：屏幕层、在卡片之上、碎屑沿用暖金 tint。
    expect(iconObj.scrollFactor).toBe(0);
    expect(iconObj.depth).toBe(SCREEN_LAYERS.stamp + 1);
    expect(iconObj.tint).toBe(CHIP_GEM_COLOR);
    // 升起起点 = 箱口世界坐标 − 相机滚动（420−100, 700−200）。
    expect(iconObj.x).toBeCloseTo(320, 6);
    expect(iconObj.y).toBeCloseTo(500, 6);
    expect(cardObj.visible).toBe(false); // 升起阶段卡片尚未出现

    // 升起中段（180ms，t=0.5）：沿弧线抬升，尺寸从 0.56 → 1 倍。
    advance(pickup, age, 180);
    expect(iconObj.x).toBeCloseTo(320 + (221 - 320) * 0.5, 4);
    expect(iconObj.y).toBeCloseTo(500 + (930 - 500) * 0.125 - 84, 4);
    expect(iconObj.scaleX).toBeCloseTo((0.56 + 0.44 * 0.5) * 104 / 256, 5);
    expect(cardObj.visible).toBe(false);

    // 到 360ms：进阅读阶段，图标落在卡片左侧 (221, 930)，卡片出现，数量从 0 开始滚。
    advance(pickup, age, 180);
    expect(age.value).toBe(360);
    expect(cardObj.visible).toBe(true);
    expect(iconObj.x).toBeCloseTo(221, 6);
    expect(iconObj.y).toBeCloseTo(930, 6);
    expect(quantityText(scene).text).toBe('识能碎屑 ×0');
    // 420ms 滚动：570ms → ×1，790ms → ×2。
    advance(pickup, age, 210);
    expect(quantityText(scene).text).toBe('识能碎屑 ×1');
    advance(pickup, age, 220);
    expect(quantityText(scene).text).toBe('识能碎屑 ×2');

    // 2010ms 进入飞行：卡片收起，图标从卡片左侧朝右上菜单按钮（632,112）移动/缩小。
    advance(pickup, age, 1220);
    expect(age.value).toBe(2010);
    expect(cardObj.visible).toBe(false);
    advance(pickup, age, 290); // 2300ms：飞行终点
    expect(iconObj.x).toBeCloseTo(632, 4);
    expect(iconObj.y).toBeCloseTo(112, 4);
    expect(iconObj.scaleX).toBeCloseTo(104 * 0.14 / 256, 5);
    expect(pickup.pendingCount).toBe(1);

    // 2350ms 之后一帧：释放并出队。
    advance(pickup, age, 60);
    expect(pickup.pendingCount).toBe(0);
    expect(pickup.activeId).toBeNull();
    expect(cardObj.destroyed).toBe(true);
    expect(iconObj.destroyed).toBe(true);
    pickup.destroy();
  });

  it('多件奖励排队：一件演完才创建下一件的卡片，不叠卡不丢件', () => {
    const scene = new FakeScene();
    const pickup = new ExplorePickup(asScene(scene), false);
    pickup.show(
      [{ id: 'chip', count: 2 }, { id: 'nuggets', count: 1 }],
      { x: 360, y: 700 },
    );
    // ITEM_ORDER：麦乐鸡在碎屑前。
    expect(pickup.pendingCount).toBe(2);
    expect(pickup.activeId).toBe('nuggets');
    const age = { value: 0 };
    advance(pickup, age, 0);
    expect(scene.containers.filter((c) => c.name === 'dorm-pickup')).toHaveLength(1);
    expect(scene.texts.some((t) => t.text === '麦乐鸡 ×1')).toBe(true);
    // 第一张 2350ms 完成 → 下一帧出队并创建碎屑卡片。
    advance(pickup, age, 2360);
    expect(pickup.pendingCount).toBe(1);
    expect(pickup.activeId).toBe('chip');
    expect(scene.containers.filter((c) => c.name === 'dorm-pickup')).toHaveLength(2);
    expect(scene.containers[0]!.destroyed).toBe(true);
    expect(scene.containers[1]!.destroyed).toBe(false);
    expect(scene.texts.some((t) => t.text === '识能碎屑 ×2')).toBe(true);
    const secondIcon = scene.images.filter((i) => i.name === 'dorm-pickup-icon')[1]!;
    expect(secondIcon.active).toBe(true);
    // 第二张再演一轮才清空。
    advance(pickup, age, 2360);
    expect(pickup.pendingCount).toBe(0);
    expect(scene.containers.every((c) => c.destroyed)).toBe(true);
    expect(scene.images.filter((i) => i.name === 'dorm-pickup-icon').every((i) => i.destroyed)).toBe(true);
    pickup.destroy();
  });

  it('减弱动效：不升起不飞入，直接在卡片上静态显示真实数量 1650ms 后消失', () => {
    const scene = new FakeScene();
    scene.cameras.main.scrollX = 500;
    const pickup = new ExplorePickup(asScene(scene), true);
    pickup.show([{ id: 'spicy', count: 3 }], { x: 100, y: 1200 });
    const age = { value: 0 };
    advance(pickup, age, 0);
    const cardObj = card(scene);
    const iconObj = icon(scene);
    // 立刻处于 read：卡片可见、图标直接落在卡片左侧（不看来源坐标）、数量直接是终值。
    expect(cardObj.visible).toBe(true);
    expect(iconObj.x).toBeCloseTo(221, 6);
    expect(iconObj.y).toBeCloseTo(930, 6);
    expect(quantityText(scene).text).toBe('乃龙辣条 ×3');
    advance(pickup, age, 1640);
    expect(pickup.pendingCount).toBe(1);
    expect(cardObj.visible).toBe(true);
    advance(pickup, age, 20); // 1650ms 整 → 下一帧释放
    expect(pickup.pendingCount).toBe(0);
    expect(cardObj.destroyed).toBe(true);
    pickup.destroy();
  });

  it('available=false（模态/暂停）时隐藏并停表；恢复后从原进度继续', () => {
    const scene = new FakeScene();
    const pickup = new ExplorePickup(asScene(scene), false);
    pickup.show([{ id: 'bun', count: 10 }], { x: 360, y: 700 });
    const age = { value: 0 };
    advance(pickup, age, 400); // 已进入 read
    const cardObj = card(scene);
    const iconObj = icon(scene);
    expect(cardObj.visible).toBe(true);
    const ageBefore = age.value;
    pickup.sync(200, false, MENU); // 隐藏且不推进 age
    expect(cardObj.visible).toBe(false);
    expect(iconObj.visible).toBe(false);
    expect(pickup.pendingCount).toBe(1);
    // 恢复后：下一帧仍在 read、卡片重新出现（age 没被模态时间消耗）。
    pickup.sync(0, true, MENU);
    expect(cardObj.visible).toBe(true);
    expect(iconObj.visible).toBe(true);
    expect(age.value).toBe(ageBefore);
    pickup.destroy();
  });

  it('世界坐标 → 屏幕坐标：相机滚动/缩放换算与旧奖励飞入口径一致', () => {
    const scene = new FakeScene();
    scene.cameras.main.scrollX = 100;
    scene.cameras.main.scrollY = 200;
    expect(explorePickupToScreen(asScene(scene), { x: 420, y: 700 })).toEqual({ x: 320, y: 500 });
    scene.cameras.main.zoom = 0.5;
    expect(explorePickupToScreen(asScene(scene), { x: 420, y: 700 })).toEqual({ x: 160, y: 250 });
  });

  it('离场清理：演出中途 destroyExplorePickup 清掉卡片/图标/队列；再取得到干净实例', () => {
    const scene = new FakeScene();
    const pickup = getExplorePickup(asScene(scene), false);
    pickup.show([{ id: 'chip', count: 2 }], { x: 360, y: 700 });
    const age = { value: 0 };
    advance(pickup, age, 100);
    const cardObj = card(scene);
    const iconObj = icon(scene);
    expect(cardObj.destroyed).toBe(false);
    destroyExplorePickup(asScene(scene));
    expect(cardObj.destroyed).toBe(true);
    expect(iconObj.destroyed).toBe(true);
    expect(pickup.pendingCount).toBe(0);
    expect(pickup.activeId).toBeNull();
    // 幂等 + 旧实例后续调用安全。
    expect(() => destroyExplorePickup(asScene(scene))).not.toThrow();
    expect(() => pickup.sync(16, true, MENU)).not.toThrow();
    const fresh = getExplorePickup(asScene(scene), false);
    expect(fresh).not.toBe(pickup);
    expect(fresh.pendingCount).toBe(0);
    destroyExplorePickup(asScene(scene));
  });

  it('预览/正式都只是纯表现：全程不读写 localStorage', () => {
    const getItem = vi.fn(() => null);
    const setItem = vi.fn();
    const removeItem = vi.fn();
    vi.stubGlobal('localStorage', { getItem, setItem, removeItem });
    const scene = new FakeScene();
    const pickup = getExplorePickup(asScene(scene), false);
    pickup.show([{ id: 'chip', count: 3 }], { x: 360, y: 700 });
    pickup.showDrops(
      { fragments: { 'emo.calm.shard': 1 }, items: { spicy: 1 } },
      { x: 100, y: 200 },
    );
    const age = { value: 0 };
    advance(pickup, age, 600);
    expect(getItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    expect(removeItem).not.toHaveBeenCalled();
    // 掉落里只有背包物品进卡片队列（碎片不进）。
    expect(pickup.pendingCount).toBe(2);
    destroyExplorePickup(asScene(scene));
  });
});

describe('寝室 DormPickup 原有观感不变（无适配参数时）', () => {
  it('不给 options：卡片仍在 930 / feetY>830 时让到 440，图标起点用原始坐标（不扣相机）', () => {
    const scene = new FakeScene();
    scene.cameras.main.scrollX = 50;
    scene.cameras.main.scrollY = 60;
    const pickup = new DormPickup(asScene(scene), false);
    pickup.enqueue({ x: 100, y: 1200 }, [{ id: 'spicy', count: 3 }]);
    pickup.sync(0, true, MENU, 0);
    const cardObj = card(scene);
    const iconObj = icon(scene);
    expect(cardObj.y).toBe(930);
    expect(iconObj.x).toBeCloseTo(100, 6);
    expect(iconObj.y).toBeCloseTo(1200, 6);
    // 已进入 read 后：玩家向下走到卡片前 → 卡片让到上铺 440；走回上方恢复 930。
    for (let i = 0; i < 40; i += 1) pickup.sync(10, true, MENU, 900);
    expect(cardObj.y).toBe(440);
    pickup.sync(0, true, MENU, 100);
    expect(cardObj.y).toBe(930);
    pickup.destroy();
  });
});
