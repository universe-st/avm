import { CINING_CHESTS, type CiningChest } from '../map/rooms/ch01-cining';
import { hasLineOfSight } from '../map/core/vision';
import type { CiningAction, CiningContext } from '../scenes/cining-context';
import {
  FIELD_CHEST_EXPLORED_ALPHA,
  FIELD_CHEST_RADIUS,
  canReachFieldChest,
  fieldChestVisible,
} from '../explore/features/chests/chest-field';
import { FieldChests, type FieldChestView } from '../explore/features/chests/field-chests';

/**
 * 慈宁宫 C5：20 个可选宝箱（通用 `FieldChests` 的薄包装）。
 *
 * 全部行为（ChestView 构建 / 可见三态 / 最近可达 / 原子开箱后的表现）在
 * `src/explore/features/chests/field-chests.ts`；这里只注入慈宁宫的 defs、上下文与 bag 开箱函数。
 * 已领取记录存 `run.maps.cining.chests`，不占 `run.flags` 的 64 项上限。
 */

/** 交互半径 / 探索记忆压亮与厨房、坤宁宫同一份口径（见 features/chests/chest-field.ts）。 */
export const CINING_CHEST_RADIUS = FIELD_CHEST_RADIUS;
export const CINING_CHEST_EXPLORED_ALPHA = FIELD_CHEST_EXPLORED_ALPHA;

export type CiningChestView = FieldChestView<CiningChest>;

/** 当前视野 → 显示；只走过没看见 → 仅已打开的箱子显示；未知 → 不显示（纯函数）。 */
export function ciningChestVisible(
  key: string,
  opened: boolean,
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
): boolean {
  return fieldChestVisible(key, opened, visible, explored);
}

/** 可达判定（与厨房 `canReachKitchenChest` 同口径）：半径内 + 视线不被墙挡。 */
export function canReachCiningChest(
  room: Parameters<typeof hasLineOfSight>[0],
  feet: { readonly x: number; readonly y: number },
  box: { readonly x: number; readonly y: number },
): boolean {
  return canReachFieldChest(room, feet, box, CINING_CHEST_RADIUS);
}

export class CiningChests {
  private readonly field: FieldChests<CiningChest>;

  /**
   * `defs` 默认读地图真值 `CINING_CHESTS`；只有单测会注入相邻的合成箱，
   * 用来覆盖「多箱同时在 120px 内时取最近」的交互优先级。
   */
  constructor(ctx: CiningContext, defs: readonly CiningChest[] = CINING_CHESTS) {
    this.field = new FieldChests<CiningChest>({
      defs,
      scene: ctx.scene,
      room: () => ctx.room,
      initialOpened: ctx.bag.ciningChests(),
      visible: () => ctx.visible,
      explored: () => ctx.explored,
      player: () => ctx.player,
      reduced: ctx.reduced,
      isOpened: (id) => ctx.bag.ciningChestOpened(id),
      open: (id) => ctx.bag.openCiningChest(id, CINING_CHESTS),
      notify: (text) => ctx.notify(text),
      changed: () => ctx.changed(),
      maxFeetY: ctx.room.size[1] * ctx.room.tileSize,
      idOf: (def) => def.id,
      atOf: (def) => def.at,
    });
  }

  /** 每帧：按可见/已探索/已开状态收敛贴图与显隐。幂等。 */
  update(): void {
    this.field.update();
  }

  /** 当前可开的宝箱动作（距离 ≤ 120、视线无遮挡、当前视野内、未打开；多个取最近）。 */
  action(): CiningAction | null {
    return this.field.action();
  }

  /** 只读：已打开的箱子 id（调试/验收用）。 */
  openedIds(): readonly string[] {
    return this.field.openedIds();
  }

  destroy(): void {
    this.field.destroy();
  }
}
