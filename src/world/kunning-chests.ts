import type Phaser from 'phaser';
import { distance, tileCenter } from '../map/core/room';
import { hasLineOfSight, tileKey } from '../map/core/vision';
import { KUNNING_CHESTS, type KunningChest } from '../map/rooms/ch01-kunning';
import { characterDepth } from '../render/layers';
import type { KunningAction, KunningContext } from './kunning-context';
import {
  FIELD_CHEST_EXPLORED_ALPHA,
  FIELD_CHEST_RADIUS,
  canReachFieldChest,
  chestFeetY,
  fieldChestVisible,
} from './chest-field';
import { ChestView } from './chest-view';

/** 交互半径 / 探索记忆压亮与慈宁宫、御膳房同一份口径（见 `chest-field.ts`）。 */
export const KUNNING_CHEST_RADIUS = FIELD_CHEST_RADIUS;
export const KUNNING_CHEST_EXPLORED_ALPHA = FIELD_CHEST_EXPLORED_ALPHA;

export interface KunningChestView {
  readonly def: KunningChest;
  readonly center: { readonly x: number; readonly y: number };
  readonly tileKey: string;
  readonly view: ChestView;
  readonly image: Phaser.GameObjects.Image;
}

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

/** 坤宁宫 22 个可选宝箱（世界表现 + 交互动作 + 存档恢复）。 */
export class KunningChests {
  private readonly views: KunningChestView[] = [];
  private readonly opened = new Set<string>();
  private destroyed = false;

  constructor(
    private readonly ctx: KunningContext,
    defs: readonly KunningChest[] = KUNNING_CHESTS,
  ) {
    const room = ctx.room;
    const maxFeetY = room.size[1] * room.tileSize;
    this.opened = new Set(ctx.bag.kunningChests());
    for (const def of defs) {
      const center = tileCenter(room, def.at[0], def.at[1]);
      const feetY = chestFeetY(center.y, room.tileSize);
      const view = new ChestView({
        scene: ctx.scene,
        x: center.x,
        y: feetY,
        depth: characterDepth(feetY, maxFeetY),
        opened: this.opened.has(def.id),
        reduced: ctx.reduced,
        id: def.id,
      });
      this.views.push({
        def,
        center,
        tileKey: tileKey(def.at[0], def.at[1]),
        view,
        image: view.image,
      });
    }
    this.sync();
  }

  update(): void {
    if (this.destroyed) return;
    this.sync();
  }

  private sync(): void {
    const visible = this.ctx.visible;
    const explored = this.ctx.explored;
    for (const view of this.views) {
      const opened = this.opened.has(view.def.id);
      const show = kunningChestVisible(view.tileKey, opened, visible, explored);
      view.view.syncState(opened, {
        visible: show,
        alpha: visible.has(view.tileKey) ? 1 : KUNNING_CHEST_EXPLORED_ALPHA,
        tint: null,
      });
    }
  }

  /** 可开宝箱动作（距离 ≤ 120、视线畅通、当前视野内、未打开；多个取最近）。 */
  action(): KunningAction | null {
    if (this.destroyed) return null;
    const player = this.ctx.player;
    if (!player) return null;
    const feet = player.position;
    let best: KunningChestView | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const view of this.views) {
      if (this.opened.has(view.def.id)) continue;
      if (!this.ctx.visible.has(view.tileKey)) continue;
      if (!canReachKunningChest(this.ctx.room, feet, view.center)) continue;
      const d = distance(feet, view.center);
      if (d < bestDistance) {
        best = view;
        bestDistance = d;
      }
    }
    if (!best) return null;
    const target = best;
    return {
      label: '打开宝箱',
      at: target.center,
      priority: 30,
      run: () => this.open(target),
    };
  }

  private open(view: KunningChestView): void {
    if (this.destroyed) return;
    if (this.opened.has(view.def.id) || this.ctx.bag.kunningChestOpened(view.def.id)) return;
    const result = this.ctx.bag.openKunningChest(view.def.id, KUNNING_CHESTS);
    this.ctx.notify(result.message);
    if (!result.ok) return;
    this.opened.add(view.def.id);
    view.view.playOpen(result.rewards, { reduced: this.ctx.reduced });
    this.ctx.changed();
    this.sync();
  }

  openedIds(): readonly string[] {
    return [...this.opened];
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const view of this.views) view.view.destroy();
    this.views.length = 0;
  }
}
