import type { Facing, MapPoint, RoomDef } from '../map/types';
import type { KunningState } from '../app/kunning-state';
import { areKunningLionsAligned } from '../map/core/kunning-puzzle';
import { tileKey } from '../map/core/vision';
import { KUNNING_GATES, KUNNING_POINTS, KUNNING_ZONES } from '../map/rooms/ch01-kunning';
import { KUNNING_MAP_BLOCKS, KUNNING_MAP_TILE as KUNNING_MAP_TILE_PX } from '../world/kunning-map.gen';
import type { AreaMapDrawSpec, AreaMapTerrainBlock } from './area-map';
import { ciningMapFacingWedge, type CiningMapRect } from './cining-map-model';

export type KunningMapRect = CiningMapRect;

/** 屏幕地图每格像素（64×88 → 768×1056；竖屏下按公共布局自动缩放）。 */
export const KUNNING_MAP_TILE = 10;
export const KUNNING_MAP_TEXTURE_KEY = 'kunning-map-preview';

export interface KunningMapView {
  readonly room: RoomDef;
  readonly state: KunningState;
  readonly explored: ReadonlySet<string>;
  readonly visible: ReadonlySet<string>;
  readonly player: MapPoint;
  readonly facing: Facing;
}

export type KunningMapMarkerKind = 'door' | 'bridge' | 'lion' | 'exit';

export interface KunningMapMarker {
  readonly kind: KunningMapMarkerKind;
  readonly col: number;
  readonly row: number;
  readonly open: boolean;
}

export const KUNNING_MAP_TERRAIN_BLOCKS: readonly AreaMapTerrainBlock[] = KUNNING_MAP_BLOCKS.map((block) => ({
  key: block.key,
  col: block.col,
  row: block.row,
  cols: block.cols,
  rows: block.rows,
}));

function pushGroup(
  markers: KunningMapMarker[],
  kind: KunningMapMarkerKind,
  cells: readonly (readonly [number, number])[] | undefined,
  open: boolean,
  known: (col: number, row: number) => boolean,
): void {
  if (!cells || cells.length === 0) return;
  if (!cells.some(([c, r]) => known(c, r))) return;
  let minC = Infinity;
  let maxC = -Infinity;
  let minR = Infinity;
  let maxR = -Infinity;
  for (const [c, r] of cells) {
    if (c < minC) minC = c;
    if (c > maxC) maxC = c;
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
  }
  markers.push({ kind, col: Math.floor((minC + maxC) / 2), row: Math.floor((minR + maxR) / 2), open });
}

export function kunningMapMarkers(view: KunningMapView): KunningMapMarker[] {
  const markers: KunningMapMarker[] = [];
  const known = (col: number, row: number): boolean => view.explored.has(tileKey(col, row));
  const aligned = areKunningLionsAligned(view.state.lions);
  pushGroup(markers, 'door', KUNNING_GATES.inner, aligned, known);
  pushGroup(markers, 'door', KUNNING_GATES.yangxin, view.state.completed === true, known);
  pushGroup(markers, 'exit', KUNNING_GATES.ciningDoor, true, known);
  pushGroup(markers, 'door', KUNNING_GATES.moonWest, true, known);
  pushGroup(markers, 'door', KUNNING_GATES.moonEast, true, known);
  pushGroup(markers, 'door', KUNNING_GATES.outerGate, true, known);
  for (const [col, row] of KUNNING_POINTS.lions) {
    if (known(col, row)) markers.push({ kind: 'lion', col, row, open: aligned });
  }
  if (known(KUNNING_POINTS.ciningReturn[0], KUNNING_POINTS.ciningReturn[1])) {
    markers.push({
      kind: 'exit',
      col: KUNNING_POINTS.ciningReturn[0],
      row: KUNNING_POINTS.ciningReturn[1],
      open: true,
    });
  }
  if (known(KUNNING_POINTS.yangxinGate[0], KUNNING_POINTS.yangxinGate[1])) {
    markers.push({
      kind: 'exit',
      col: KUNNING_POINTS.yangxinGate[0],
      row: KUNNING_POINTS.yangxinGate[1],
      open: view.state.completed === true,
    });
  }
  return markers;
}

export function kunningMapSignature(view: KunningMapView): string {
  return JSON.stringify({
    room: view.room.id,
    explored: [...view.explored].sort(),
    visible: [...view.visible].sort(),
    player: [view.player.x, view.player.y],
    facing: view.facing,
    markers: kunningMapMarkers(view),
  });
}

export function kunningAreaMapDrawSpec(view: KunningMapView): AreaMapDrawSpec {
  return {
    room: view.room,
    tile: KUNNING_MAP_TILE,
    explored: view.explored,
    terrain: { blocks: KUNNING_MAP_TERRAIN_BLOCKS },
    // 分区唯一真值是 `KUNNING_ZONES`（格坐标 [c0,r0,c1,r1] 闭区间）；绝不在场景里再换算成像素。
    zones: KUNNING_ZONES.map((zone) => ({ title: zone.title, rect: zone.rect })),
    markers: kunningMapMarkers(view),
    player: view.player,
    facingRad: ciningMapFacingWedge(view.facing),
  };
}

export function kunningMapFacingWedge(facing: Facing): number {
  return ciningMapFacingWedge(facing);
}

export { KUNNING_MAP_TILE_PX };
