/**
 * 慈宁宫屏幕地图的纯数据/纯函数模型（不 import Phaser，单测直接吃）。
 *
 * 画图在公共件 `area-map.ts`（与御膳房共用同一份带完整贴图的预览画法）；
 * 这里只回答「哪些标记该画」「朝向角是多少」「重绘签名是什么」。
 */
import type { Facing, MapPoint, RoomDef } from '../map/types';
import type { CiningState } from '../app/cining-state';
import { tileKey } from '../map/core/vision';
import { areCiningLionsAligned } from '../map/core/cining-puzzle';
import { facingWedgeRad, pushGroupMarker } from '../explore/area-map-spec';

/**
 * 屏幕地图每格像素（48×72 → 576×864，与御膳房同为每格 12px）。
 *
 * 390×844 竖屏下设计画面 720×1558、地图以 1× 显示（CSS 约 312×468），
 * 既完整放得下又保留 8 块 1152×864 地形贴图的细节。
 */
export const CINING_MAP_TILE = 12;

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

/** 门/桥/狮/出口的标记几何（纯数据，方便断言「未探索不画」）。 */
export interface CiningMapMarker {
  readonly kind: 'door' | 'bridge' | 'lion' | 'exit';
  readonly col: number;
  readonly row: number;
  readonly open: boolean;
}

export function ciningMapMarkers(view: CiningMapView): CiningMapMarker[] {
  const markers: CiningMapMarker[] = [];
  const known = (col: number, row: number): boolean => view.explored.has(tileKey(col, row));
  // 每件实物一个标记：花门 / 铃门 / 西半桥 / 东半桥 / 双闩门（九格一组）/ 北拱门。
  pushGroupMarker(markers, 'door', view.gates?.westDoor, view.state.westDoor, known);
  pushGroupMarker(markers, 'door', view.gates?.eastDoor, view.state.eastDoor, known);
  pushGroupMarker(markers, 'bridge', view.gates?.westBridge, view.state.westBridge, known);
  pushGroupMarker(markers, 'bridge', view.gates?.eastBridge, view.state.eastBridge, known);
  pushGroupMarker(markers, 'bridge', view.gates?.northGate, view.state.northOpen, known);
  if (view.gates?.northArch && view.gates.northArch.length > 0) {
    // 北拱门：双闩已开且四狮全对齐才通（与 `ciningRoom()` / C4 同一判定）。
    pushGroupMarker(markers, 'door', view.gates.northArch, view.state.northOpen && areCiningLionsAligned(view.state.lions), known);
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
  return facingWedgeRad(facing);
}
