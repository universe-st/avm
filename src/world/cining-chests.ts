import type Phaser from 'phaser';
import { CH01_KITCHEN_ASSET_KEYS } from '../assets/keys';
import { distance, tileCenter } from '../map/core/room';
import { hasLineOfSight, tileKey } from '../map/core/vision';
import { CINING_CHESTS, type CiningChest } from '../map/rooms/ch01-cining';
import { characterDepth } from '../render/layers';
import type { CiningAction, CiningContext } from '../scenes/cining-context';

/**
 * 慈宁宫 C5：20 个可选宝箱（世界层表现 + 交互动作）。
 *
 * 口径（`PLAN-CINING-PALACE.md` §4.2 / `docs/CINING-IMPLEMENTATION.md`）：
 * - **不改通行、不挡视线**：宝箱只画精灵，不参与 `RoomDef` 碰撞；`CINING_CHESTS` 的格子在所有
 *   机关状态下都保持可走，20 箱都是可选收集物，不是任何门的条件。
 * - **可见才画、可见才能开**：
 *   - 当前视野（`ctx.visible`）内：本体 + 金圈 + 可交互；
 *   - 走过但当前看不见（`ctx.explored`）：**只有已打开的箱子**仍可辨认（半透明压亮），
 *     未打开的箱子不透视轮廓——和「未知区不显示箱子本体」同一条规则；
 *   - 未知区：一律不画。
 * - **脚底层**：精灵深度走 `characterDepth(feetY, mapHeight)`（与厨房箱子同一套），
 *   主角按脚底排序压过/被压，和雾层（`LAYERS.fog` 500）不冲突：箱子只在可见时显示。
 * - **原子开箱**：奖励与「已领取」由 `FieldBag.openCiningChest()` 一次提交
 *   （种子 + 稳定 id 抽额外物品、99 上限、写失败整箱不动）；失败只提示、贴图不变。
 * - 已领取记录存 `run.cining.chests`，**不占 `run.flags` 的 64 项上限**。
 */

/** 交互半径：进入宝箱中心 120 设计 px 且视线畅通（与厨房同值）。 */
export const CINING_CHEST_RADIUS = 120;

/** 已走过但当前不在视野：已开箱仍可辨认，压成半透明。 */
export const CINING_CHEST_EXPLORED_ALPHA = 0.55;

/** 宝箱底部在格内偏下（脚底排序用）：与厨房一致，画格中心往下半格。 */
function chestFeetY(centerY: number, tileSize: number): number {
  return centerY + tileSize / 2;
}

export interface CiningChestView {
  readonly def: CiningChest;
  /** 世界设计像素：宝箱中心。 */
  readonly center: { readonly x: number; readonly y: number };
  readonly tileKey: string;
  readonly image: Phaser.GameObjects.Image;
}

/**
 * 本帧这口箱子该不该显示。
 *
 * 纯函数（导出给测试）：当前视野 → 显示；只走过没看见 → 仅已打开的箱子显示；未知 → 不显示。
 */
export function ciningChestVisible(
  key: string,
  opened: boolean,
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
): boolean {
  if (visible.has(key)) return true;
  return opened && explored.has(key);
}

export class CiningChests {
  private readonly views: CiningChestView[] = [];
  private readonly opened = new Set<string>();
  private destroyed = false;

  constructor(private readonly ctx: CiningContext) {
    const textures = CH01_KITCHEN_ASSET_KEYS.chest;
    const room = ctx.room;
    const maxFeetY = room.size[1] * room.tileSize;
    this.opened = new Set(ctx.bag.ciningChests());
    for (const def of CINING_CHESTS) {
      const center = tileCenter(room, def.at[0], def.at[1]);
      const feetY = chestFeetY(center.y, room.tileSize);
      const image = ctx.scene.add
        .image(center.x, feetY, this.opened.has(def.id) ? textures.open : textures.closed)
        .setOrigin(0.5, 1)
        .setDepth(characterDepth(feetY, maxFeetY))
        .setVisible(false);
      this.views.push({ def, center, tileKey: tileKey(def.at[0], def.at[1]), image });
    }
    this.sync();
  }

  /** 每帧：按可见/已探索/已开状态收敛贴图与显隐。幂等、廉价（20 次 setVisible）。 */
  update(): void {
    if (this.destroyed) return;
    this.sync();
  }

  private sync(): void {
    const visible = this.ctx.visible;
    const explored = this.ctx.explored;
    for (const view of this.views) {
      const opened = this.opened.has(view.def.id);
      const show = ciningChestVisible(view.tileKey, opened, visible, explored);
      view.image.setVisible(show);
      if (!show) continue;
      const texture =
        opened ? CH01_KITCHEN_ASSET_KEYS.chest.open : CH01_KITCHEN_ASSET_KEYS.chest.closed;
      if (view.image.texture.key !== texture) view.image.setTexture(texture);
      // 当前视野：全亮；只在探索记忆里（已开箱）：半透明压亮。
      view.image.setAlpha(visible.has(view.tileKey) ? 1 : CINING_CHEST_EXPLORED_ALPHA);
    }
  }

  /**
   * 当前可开的宝箱动作（距离 ≤ 120、视线无遮挡、当前视野内、未打开）。
   * 多个同时满足时取最近的；优先级 30（机关 10 / 地面钥匙 20 先于开箱）。
   */
  action(): CiningAction | null {
    if (this.destroyed) return null;
    const player = this.ctx.player;
    if (!player) return null;
    const feet = player.position;
    let best: CiningChestView | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const view of this.views) {
      if (this.opened.has(view.def.id)) continue;
      if (!this.ctx.visible.has(view.tileKey)) continue;
      if (!canReachCiningChest(this.ctx.room, feet, view.center)) continue;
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

  /** 真正开箱：单次提交；失败（重复/超 99/写盘失败）整箱保持未开，只提示。 */
  private open(view: CiningChestView): void {
    if (this.destroyed) return;
    if (this.opened.has(view.def.id) || this.ctx.bag.ciningChestOpened(view.def.id)) return;
    const result = this.ctx.bag.openCiningChest(view.def.id, CINING_CHESTS);
    this.ctx.notify(result.message);
    if (!result.ok) return;
    this.opened.add(view.def.id);
    view.image.setTexture(CH01_KITCHEN_ASSET_KEYS.chest.open);
    // 雾/房间/存档一起刷新（预览模式 FieldBag 只写内存样本）。
    this.ctx.changed();
    this.sync();
  }

  /** 只读：已打开的箱子 id（调试/验收用）。 */
  openedIds(): readonly string[] {
    return [...this.opened];
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const view of this.views) view.image.destroy();
    this.views.length = 0;
  }
}

/**
 * 可达判定（与厨房 `canReachKitchenChest` 同口径）：半径内 + 视线不被墙挡。
 * 纯函数，导出供单测与 C4 的优先级排序复用。
 */
export function canReachCiningChest(
  room: Parameters<typeof hasLineOfSight>[0],
  feet: { readonly x: number; readonly y: number },
  box: { readonly x: number; readonly y: number },
): boolean {
  return distance(feet, box) <= CINING_CHEST_RADIUS && hasLineOfSight(room, feet, box);
}
