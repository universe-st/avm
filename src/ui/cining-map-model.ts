/**
 * 慈宁宫屏幕地图的纯数据/纯函数模型（不 import Phaser，单测直接吃）。
 *
 * 画图在 `cining-map.ts`；这里只回答「这一格怎么显示」「哪些标记该画」「朝向角是多少」。
 */
import type { Facing, MapPoint, RoomDef, TileChar } from '../map/types';
import type { CiningState } from '../app/cining-state';
import { tileKey } from '../map/core/vision';
import { areCiningLionsAligned } from '../map/core/cining-puzzle';

/** 屏幕地图每格像素（48×72 → 528×792，720 宽设计画面里左右各留 96）。 */
export const CINING_MAP_TILE = 11;

export interface CiningMapRect {
  readonly title: string;
  readonly rect: readonly [number, number, number, number];
}

export interface CiningMapGateSet {
  readonly westDoor?: readonly (readonly [number, number])[];
  readonly eastDoor?: readonly (readonly [number, number])[];
  readonly westBridge?: readonly (readonly [number, number])[];
  readonly eastBridge?: readonly (readonly [number, number])[];
  readonly northGate?: readonly (readonly [number, number])[];
  /** 北拱门三格（四狮全对齐 + 双闩已开才通）。 */
  readonly northArch?: readonly (readonly [number, number])[];
}

export interface CiningMapView {
  readonly room: RoomDef;
  readonly state: CiningState;
  readonly explored: ReadonlySet<string>;
  readonly visible: ReadonlySet<string>;
  readonly player: MapPoint;
  readonly facing: Facing;
  /** C1 的 `CINING_GATES`；缺省时只按 ASCII `=` 画门。 */
  readonly gates?: CiningMapGateSet;
  /** C1 的分区标题；只给「至少去过一格」的区标字。 */
  readonly zones?: readonly CiningMapRect[];
  /** 四狮基座格（`CINING_POINTS.lions`）。 */
  readonly lions?: readonly (readonly [number, number])[];
  readonly exit?: readonly [number, number];
}

/** 地形底色：只依赖 ASCII 字符，不依赖美术资源。 */
export const CINING_MAP_COLORS: Readonly<Record<TileChar, number>> = {
  '#': 0x6b665c,
  '.': 0xcfc6b4,
  '~': 0x9fb6b4,
  P: 0xded5c4,
  '=': 0xb08a54,
  o: 0x8f887a,
};

export interface CiningMapTileStyle {
  readonly color: number;
  readonly alpha: number;
  /** 未探索格用乳白盖住（不画地形）。 */
  readonly veiled: boolean;
}

/**
 * 单格的显示样式（纯函数，单测直接吃）。
 *
 * visible → 全亮；explored → 压暗但仍可认路；未知 → 乳白面纱（`veiled`）。
 */
export function ciningMapTileStyle(
  char: TileChar,
  explored: boolean,
  visible: boolean,
): CiningMapTileStyle {
  if (visible) return { color: CINING_MAP_COLORS[char], alpha: 1, veiled: false };
  if (explored) return { color: CINING_MAP_COLORS[char], alpha: 0.52, veiled: true };
  return { color: 0xefe9dc, alpha: 0.94, veiled: true };
}

/** 门/桥/狮/出口的标记几何（纯数据，方便断言「未探索不画」）。 */
export interface CiningMapMarker {
  readonly kind: 'door' | 'bridge' | 'lion' | 'exit';
  readonly col: number;
  readonly row: number;
  readonly open: boolean;
}

/**
 * 一组动态格 = 一个实际物件（门 / 桥 / 双闩 / 拱门）→ 只出一个标记。
 * 标记落在这组格包围盒的中心格；整组都没探索过就不画（不剧透雾外的门桥）。
 */
function pushGroup(
  markers: CiningMapMarker[],
  kind: CiningMapMarker['kind'],
  cells: readonly (readonly [number, number])[] | undefined,
  open: boolean,
  known: (col: number, row: number) => boolean,
): void {
  if (!cells || cells.length === 0) return;
  if (!cells.some(([col, row]) => known(col, row))) return;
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
  markers.push({
    kind,
    col: Math.floor((minCol + maxCol) / 2),
    row: Math.floor((minRow + maxRow) / 2),
    open,
  });
}

export function ciningMapMarkers(view: CiningMapView): CiningMapMarker[] {
  const markers: CiningMapMarker[] = [];
  const known = (col: number, row: number): boolean => view.explored.has(tileKey(col, row));
  // 每件实物一个标记：花门 / 铃门 / 西半桥 / 东半桥 / 双闩门（九格一组）/ 北拱门。
  pushGroup(markers, 'door', view.gates?.westDoor, view.state.westDoor, known);
  pushGroup(markers, 'door', view.gates?.eastDoor, view.state.eastDoor, known);
  pushGroup(markers, 'bridge', view.gates?.westBridge, view.state.westBridge, known);
  pushGroup(markers, 'bridge', view.gates?.eastBridge, view.state.eastBridge, known);
  pushGroup(markers, 'bridge', view.gates?.northGate, view.state.northOpen, known);
  if (view.gates?.northArch && view.gates.northArch.length > 0) {
    // 北拱门：双闩已开且四狮全对齐才通（与 `ciningRoom()` / C4 同一判定）。
    pushGroup(markers, 'door', view.gates.northArch, view.state.northOpen && areCiningLionsAligned(view.state.lions), known);
  }
  if (view.lions) {
    for (const [col, row] of view.lions) {
      if (known(col, row)) markers.push({ kind: 'lion', col, row, open: view.state.northOpen });
    }
  }
  if (view.exit && known(view.exit[0], view.exit[1])) {
    markers.push({ kind: 'exit', col: view.exit[0], row: view.exit[1], open: view.state.completed });
  }
  return markers;
}

/**
 * 屏幕地图的重绘签名：只有会影响画布像素的输入变化时才需要重建纹理。
 *
 * 探索/视野集合按字典序归一，集合插入顺序不同不会触发无谓重绘；
 * 门/桥/狮/出口直接用 `ciningMapMarkers` 的输出，保证签名与画法同源。
 */
export function ciningMapSignature(view: CiningMapView): string {
  return JSON.stringify({
    room: view.room.id,
    explored: [...view.explored].sort(),
    visible: [...view.visible].sort(),
    player: [view.player.x, view.player.y],
    facing: view.facing,
    markers: ciningMapMarkers(view),
  });
}

/** 当前朝向上的一枚金色扇形（地图上的朝向，不画整只角色）。 */
export function ciningMapFacingWedge(facing: Facing): number {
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
