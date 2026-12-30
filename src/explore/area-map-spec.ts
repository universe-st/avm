/**
 * 通用区域地图规格生成器（`buildAreaMapSpec`）与标记几何 helper。
 *
 * 地图包/适配器只提供数据（房间、预览每格像素、已探索集合、地形块/整图、分区、标记、
 * 玩家世界坐标、朝向与朝向扇形计算函数），这里统一组装成公共绘制件消费的 `AreaMapDrawSpec`。
 * 纯函数、不 import Phaser 运行期。
 *
 * 标记几何约定：
 * - 一组动态格 = 一个实际物件（门 / 桥 / 双闩 / 拱门）→ 只出一个标记；
 * - 标记落在整组格包围盒的中心格 `floor((min + max) / 2)`（包围盒按组内全部格计算，
 *   即使部分格尚未探索）；整组都没探索过就不画（不剧透雾外的门桥）；
 * - 单个石狮/出口这类本身就是一格的标记由调用方直接 push，不走 helper。
 */

import type { Facing, MapPoint, RoomDef } from '../map/types';
import type {
  AreaMapDrawSpec,
  AreaMapMarker,
  AreaMapTerrainBlock,
  AreaMapTerrainSource,
  AreaMapZone,
} from '../ui/area-map-draw';

/** 与公共绘制件的 `AreaMapMarker` 同形的标记（kind 可收窄为地图自己的联合类型）。 */
export interface AreaMapGroupMarker<Kind extends string = string> {
  readonly kind: Kind;
  readonly col: number;
  readonly row: number;
  readonly open: boolean;
}

export interface MarkerGroupCenter {
  readonly col: number;
  readonly row: number;
}

/**
 * 一组格的包围盒中心格（`floor((min + max) / 2)`）；空组/缺省返回 `null`。
 */
export function markerGroupCenter(
  cells: readonly (readonly [number, number])[] | undefined,
): MarkerGroupCenter | null {
  if (!cells || cells.length === 0) return null;
  let minCol = Infinity;
  let maxCol = -Infinity;
  let minRow = Infinity;
  let maxRow = -Infinity;
  for (const [col, row] of cells) {
    if (col < minCol) minCol = col;
    if (col > maxCol) maxCol = col;
    if (row < minRow) minRow = row;
    if (row > maxRow) maxRow = row;
  }
  return {
    col: Math.floor((minCol + maxCol) / 2),
    row: Math.floor((minRow + maxRow) / 2),
  };
}

/**
 * 把一组动态格压成一个标记（落在包围盒中心格）；空组或整组未探索时不 push。
 */
export function pushGroupMarker<Kind extends string>(
  markers: AreaMapGroupMarker<Kind>[],
  kind: Kind,
  cells: readonly (readonly [number, number])[] | undefined,
  open: boolean,
  known: (col: number, row: number) => boolean,
): void {
  if (!cells || cells.length === 0) return;
  if (!cells.some(([col, row]) => known(col, row))) return;
  const center = markerGroupCenter(cells);
  if (!center) return;
  markers.push({ kind, col: center.col, row: center.row, open });
}

/** 当前朝向上的一枚金色扇形角度弧度（地图上的朝向，不画整只角色）。 */
export function facingWedgeRad(facing: Facing): number {
  switch (facing) {
    case 'up':
      return -Math.PI / 2;
    case 'upRight':
      return -Math.PI / 4;
    case 'right':
      return 0;
    case 'downRight':
      return Math.PI / 4;
    case 'down':
      return Math.PI / 2;
    case 'downLeft':
      return (Math.PI * 3) / 4;
    case 'left':
      return Math.PI;
    case 'upLeft':
      return (-Math.PI * 3) / 4;
    default:
      return -Math.PI / 2;
  }
}

export interface AreaMapSpecInput {
  readonly room: RoomDef;
  /** 预览画布每格像素（不是房间世界格宽）。 */
  readonly tile: number;
  readonly explored: ReadonlySet<string>;
  /** 地形来源：整图 `single` 或分块 `blocks`（与 `AreaMapDrawSpec.terrain` 同形）。 */
  readonly terrain?: AreaMapTerrainSource;
  /** `terrain` 的便捷写法：只给分块列表时自动包成 `{ blocks }`。 */
  readonly blocks?: readonly AreaMapTerrainBlock[];
  /** 分区标题；只画「矩形里至少去过一格」的区。 */
  readonly zones?: readonly AreaMapZone[];
  /** 地图标记（门/桥/狮/出口）；调用方只传已探索范围内的。 */
  readonly markers?: readonly AreaMapMarker[];
  /** 玩家世界坐标（px）。 */
  readonly player?: MapPoint | null;
  /** 当前朝向；与 `facingWedge` 一起算出 `facingRad`。 */
  readonly facing?: Facing;
  /** 直接给出朝向弧度（优先于 `facing` + `facingWedge`）。 */
  readonly facingRad?: number;
  /** 朝向弧度计算函数（不传则不给 `facingRad`，地图不画朝向扇形）。 */
  readonly facingWedge?: (facing: Facing) => number;
}

/** 把地图数据组装成公共 `drawAreaMap` 消费的绘制规格。 */
export function buildAreaMapSpec(input: AreaMapSpecInput): AreaMapDrawSpec {
  const terrain: AreaMapTerrainSource = input.terrain ?? { blocks: input.blocks ?? [] };
  const facingRad =
    input.facingRad !== undefined
      ? input.facingRad
      : input.facing !== undefined && input.facingWedge !== undefined
        ? input.facingWedge(input.facing)
        : undefined;
  return {
    room: input.room,
    tile: input.tile,
    explored: input.explored,
    terrain,
    zones: input.zones,
    markers: input.markers,
    player: input.player,
    facingRad,
  };
}
