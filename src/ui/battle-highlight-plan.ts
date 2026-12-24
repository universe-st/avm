import { LAYERS } from '../render/layers';

/**
 * 战斗地面点位圈 / 等落点「借势」立绘的纯参数（无 Phaser，可单测）。
 *
 * 平时移动与普通落点环压在角色之下（地面层）；等落点（`pendingMove`）时玩家停在
 * 目标身旁，上排空位的落点环正好落在他的立绘后面——压在角色之下只剩头顶一截蓝弧
 * （390×844 实测：右邻→中心，upperRight 落点环被立绘挡住约 80%）。所以等落点期间
 * 把圈层抬到角色之上（仍在伤害数字 `LAYERS.effects + 55` 之下），并给停住的玩家
 * 一个半透明「借势」态，让四个落点都完整可读。
 */

/** 地面点位圈（移动 / 落点 / 原位）平时压在角色之下。 */
export const SLOT_HIGHLIGHT_DEPTH = LAYERS.markers + 4;

/** 落点选择时的地面圈层：高于角色带（`characterDepth` ≤ 1900），低于伤害数字。 */
export const PENDING_HIGHLIGHT_DEPTH = LAYERS.effects - 60;

/** 等落点期间玩家的半透明「借势」立绘透明度（0..1）。 */
export const HOLD_GHOST_ALPHA = 0.42;

/** 点位高亮层的 depth：等落点时抬到角色之上，其余时候仍是地面层。 */
export function slotHighlightDepth(pending: boolean): number {
  return pending ? PENDING_HIGHLIGHT_DEPTH : SLOT_HIGHLIGHT_DEPTH;
}
