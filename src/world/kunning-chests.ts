import { KUNNING_CHESTS, type KunningChest } from '../map/rooms/ch01-kunning';
import { hasLineOfSight } from '../map/core/vision';
import type { KunningAction, KunningContext } from './kunning-context';
import {
  FIELD_CHEST_EXPLORED_ALPHA,
  FIELD_CHEST_RADIUS,
  canReachFieldChest,
  fieldChestVisible,
} from '../explore/features/chests/chest-field';
import { FieldChests, type FieldChestView } from '../explore/features/chests/field-chests';

/**
 * 坤宁宫 22 个可选宝箱（通用 `FieldChests` 的薄包装）。
 *
 * 全部行为（ChestView 构建 / 可见三态 / 最近可达 / 原子开箱后的表现）在
 * `src/explore/features/chests/field-chests.ts`；这里只注入坤宁宫的 defs、上下文与 bag 开箱函数。
 * 已领取记录存 `run.maps.kunning.chests`，不占 `run.flags` 的 64 项上限。
 */

/** 交互半径 / 探索记忆压亮与慈宁宫、御膳房同一份口径（见 features/chests/chest-field.ts）。 */
export const KUNNING_CHEST_RADIUS = FIELD_CHEST_RADIUS;
export const KUNNING_CHEST_EXPLORED_ALPHA = FIELD_CHEST_EXPLORED_ALPHA;

export type KunningChestView = FieldChestView<KunningChest>;

/** 当前视野 → 显示；仅走过没看见 → 只显示已打开的箱子；未知 → 不显示（公共真值）。 */
export function kunningChestVisible(
  key: string,
  opened: boolean,
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
): boolean {
  return fieldChestVisible(key, opened, visible, explored);
}

export function canReachKunningChest(
  room: Parameters<typeof hasLineOfSight>[0],
  feet: { readonly x: number; readonly y: number },
  box: { readonly x: number; readonly y: number },
): boolean {
  return canReachFieldChest(room, feet, box, KUNNING_CHEST_RADIUS);
}

export class KunningChests {
  private readonly field: FieldChests<KunningChest>;

  constructor(ctx: KunningContext, defs: readonly KunningChest[] = KUNNING_CHESTS) {
    this.field = new FieldChests<KunningChest>({
      defs,
      scene: ctx.scene,
      room: () => ctx.room,
      initialOpened: ctx.bag.kunningChests(),
      visible: () => ctx.visible,
      explored: () => ctx.explored,
      player: () => ctx.player,
      reduced: ctx.reduced,
      isOpened: (id) => ctx.bag.kunningChestOpened(id),
      open: (id) => ctx.bag.openKunningChest(id, KUNNING_CHESTS),
      notify: (text) => ctx.notify(text),
      changed: () => ctx.changed(),
      maxFeetY: ctx.room.size[1] * ctx.room.tileSize,
      idOf: (def) => def.id,
      atOf: (def) => def.at,
    });
  }

  update(): void {
    this.field.update();
  }

  /** 可开宝箱动作（距离 ≤ 120、视线畅通、当前视野内、未打开；多个取最近）。 */
  action(): KunningAction | null {
    return this.field.action();
  }

  openedIds(): readonly string[] {
    return this.field.openedIds();
  }

  destroy(): void {
    this.field.destroy();
  }
}
