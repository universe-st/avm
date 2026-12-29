import { distance } from '../map/core/room';
import { hasLineOfSight } from '../map/core/vision';

/**
 * 宫苑场景宝箱公共口径（御膳房 / 慈宁宫 / 坤宁宫共用 ChestView 之后的纯逻辑部分）。
 *
 * 2026-12-29 坤宁宫落地时 KunningChests 曾把慈宁宫这段复制一遍；按用户「新地图尽量复用
 * 以前地图代码与逻辑」的要求抽到这里，两边只保留各自的 FieldBag 提交与文案接线。
 */

/** 交互半径：进入宝箱中心 120 设计 px 且视线畅通（与厨房同值）。 */
export const FIELD_CHEST_RADIUS = 120;

/** 已走过但当前不在视野：已开箱仍可辨认，压成半透明。 */
export const FIELD_CHEST_EXPLORED_ALPHA = 0.55;

/** 宝箱底部在格内偏下（脚底排序用）：与厨房一致，画格中心往下半格。 */
export function chestFeetY(centerY: number, tileSize: number): number {
  return centerY + tileSize / 2;
}

/** 当前视野 → 显示；只走过没看见 → 仅已打开的箱子显示；未知 → 不显示。 */
export function fieldChestVisible(
  key: string,
  opened: boolean,
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
): boolean {
  if (visible.has(key)) return true;
  return opened && explored.has(key);
}

/** 可达判定（与厨房 `canReachKitchenChest` 同口径）：半径内 + 视线不被墙挡。 */
export function canReachFieldChest(
  room: Parameters<typeof hasLineOfSight>[0],
  feet: { readonly x: number; readonly y: number },
  box: { readonly x: number; readonly y: number },
  radius = FIELD_CHEST_RADIUS,
): boolean {
  return distance(feet, box) <= radius && hasLineOfSight(room, feet, box);
}
