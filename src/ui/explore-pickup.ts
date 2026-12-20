import type Phaser from 'phaser';
import type { Widget } from '@phaser-mvvm/phaser';
import { getViewportPlan } from '../app/viewport';
import type { MapPoint } from '../map/types';
import type { ChestReward } from '../rpg/chest-rewards';
import type { DropBundle } from '../rpg/drops';
import { DormPickup } from './dorm-pickup';
import {
  chestPickupRows,
  dropPickupRows,
  type PickupRow,
} from './dorm-feedback-model';

/**
 * 探索场景的「获得物品」表现（2026-12-20 邮件 uid=263）。
 *
 * 用户要求「探索中获得物品时，出现的动画效果应该照搬寝室里获取物品时的动画效果」：
 * 这里**直接复用**寝室的 `DormPickup`（同一张 `获得物品 / 物品名 ×数量 / 用途` 卡片、
 * 同一套 360ms 升起 → 数量在 420ms 内滚动到真实增量 → 1650ms 阅读 → 340ms 飞向右上菜单
 * 的节奏，以及减弱动效的静态卡片语义），只补两件探索场景特有的适配：
 * - 相机跟随滚动：入队时把世界坐标（箱口 / 地面掉落点）换算成屏幕层坐标
 *   （卡片与图标都是 `scrollFactor 0`，与寝室固定镜头下的世界≈屏幕不同）；
 * - 卡片固定在设计 y=930（并随设计高度收一点，保证矮屏也在视口内），
 *   不套用寝室 `feetY > 830` 的上下铺避让（探索场景的世界 y 会远大于 830）。
 *
 * 纯表现：只消费已经提交成功的奖励/掉落增量，不写 `RunState`/存档；预览模式同样只是内存表现。
 * 每个场景一个实例（`WeakMap` 按场景键登记），`sync` 每帧推进，场景 SHUTDOWN 调
 * `destroyExplorePickup(scene)` 清掉卡片、图标与排队。
 */

/** 卡片在设计坐标里的默认 y（与寝室下铺卡片一致）。 */
export const EXPLORE_PICKUP_CARD_Y = 930;

/** 世界坐标 → 屏幕设计坐标（探索场景相机滚动/缩放后；与旧奖励飞入同一换算口径）。 */
export function explorePickupToScreen(
  scene: Phaser.Scene,
  world: MapPoint,
): MapPoint {
  const cam = scene.cameras?.main;
  if (!cam) return world;
  const zoom = Number.isFinite(cam.zoom) ? cam.zoom : 1;
  const topLeft =
    typeof cam.getWorldPoint === 'function'
      ? cam.getWorldPoint(0, 0)
      : { x: cam.scrollX ?? 0, y: cam.scrollY ?? 0 };
  return { x: (world.x - topLeft.x) * zoom, y: (world.y - topLeft.y) * zoom };
}

function exploreCardY(): number {
  // Node 单测没有窗口：沿用设计高度兜底，不读 window。
  const height = typeof window === 'undefined' ? 1558 : getViewportPlan().designHeight;
  // 390×844 → 1558 → 930；极端矮屏也至少给底部操作区留出 ~140 设计 px。
  return Math.min(EXPLORE_PICKUP_CARD_Y, Math.max(600, height - 140));
}

export class ExplorePickup {
  private readonly pickup: DormPickup;

  constructor(
    scene: Phaser.Scene,
    reduced: boolean,
  ) {
    this.pickup = new DormPickup(scene, reduced, {
      cardY: exploreCardY(),
      toScreen: (world) => explorePickupToScreen(scene, world),
    });
  }

  /** 兼容 `ChestRewardPresenter`：宝箱奖励 → 寝室同款卡片队列。 */
  show(
    rewards: readonly ChestReward[],
    sourceWorld: MapPoint,
    _options?: { readonly reduced?: boolean; readonly startDelayMs?: number },
  ): void {
    this.enqueueRows(sourceWorld, chestPickupRows(rewards));
  }

  /** 地面掉落（御膳房背刺掉落 / 慈宁宫战利品）→ 背包物品卡片队列。 */
  showDrops(drops: DropBundle, sourceWorld: MapPoint): void {
    this.enqueueRows(sourceWorld, dropPickupRows(drops));
  }

  enqueueRows(sourceWorld: MapPoint, rows: readonly PickupRow[]): void {
    if (rows.length === 0) return;
    this.pickup.enqueue(sourceWorld, rows);
  }

  /** 与寝室 `DormPickup.sync` 同一套参数；`available=false`（模态/暂停）时隐藏并停表。 */
  sync(dt: number, available: boolean, page: Widget | null): void {
    this.pickup.sync(dt, available, page, 0);
  }

  /** 测试/验收只读：排队中（含正在演的那张）的卡片数。 */
  get pendingCount(): number {
    return this.pickup.pendingCount;
  }

  /** 测试/验收只读：当前正在演的物品 id。 */
  get activeId(): string | null {
    return this.pickup.activeId;
  }

  destroy(): void {
    this.pickup.destroy();
  }
}

const PICKUPS = new WeakMap<object, ExplorePickup>();

/** 取（或懒建）某探索场景的获得物品表现器；每个场景一个，跨箱/跨掉落共用一条队列。 */
export function getExplorePickup(scene: Phaser.Scene, reduced = false): ExplorePickup {
  let pickup = PICKUPS.get(scene as unknown as object);
  if (!pickup) {
    pickup = new ExplorePickup(scene, reduced);
    PICKUPS.set(scene as unknown as object, pickup);
  }
  return pickup;
}

/** 场景关闭/销毁时清理卡片、图标与排队。幂等；再次进入会懒建一个干净实例。 */
export function destroyExplorePickup(scene: Phaser.Scene): void {
  const pickup = PICKUPS.get(scene as unknown as object);
  if (!pickup) return;
  pickup.destroy();
  PICKUPS.delete(scene as unknown as object);
}
