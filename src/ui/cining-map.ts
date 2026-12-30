import { CINING_ASSET_KEYS } from '../assets/keys';
import { CINING_MAP_BLOCKS } from '../world/cining-map.gen';
import { buildAreaMapSpec } from '../explore/area-map-spec';
import type { AreaMapDrawSpec, AreaMapTerrainBlock } from './area-map';
import {
  CINING_MAP_TILE,
  ciningMapFacingWedge,
  ciningMapMarkers,
  type CiningMapView,
} from './cining-map-model';

export {
  CINING_MAP_TILE,
  ciningMapFacingWedge,
  ciningMapMarkers,
  ciningMapSignature,
} from './cining-map-model';
export type {
  CiningMapGateSet,
  CiningMapMarker,
  CiningMapRect,
  CiningMapView,
} from './cining-map-model';

/** 屏幕地图的纹理 key（场景建/销同一份）。 */
export const CINING_MAP_TEXTURE_KEY = 'cining-map-preview';

/**
 * 慈宁宫 8 块 1152×864 地形贴图（每块 24×18 格）→ 公共地图绘制所需的分块列表。
 *
 * key 一律从 `CINING_ASSET_KEYS.map.terrain` 取（禁止在 UI 里手写资源 key）；
 * 格坐标取 `CINING_MAP_BLOCKS`（由 `tools/compose-cining-map.py` 生成，2 列 × 4 行拼成 48×72）。
 */
export const CINING_MAP_TERRAIN_BLOCKS: readonly AreaMapTerrainBlock[] = CINING_MAP_BLOCKS.map((block) => {
  const key = CINING_ASSET_KEYS.map.terrain[block.index];
  if (!key) throw new Error(`CINING_MAP_BLOCKS[${block.index}] 缺少地形贴图 key`);
  return { key, col: block.col, row: block.row, cols: block.cols, rows: block.rows };
});

/**
 * 慈宁宫屏幕地图的绘制数据：整块地形贴图 + 去过才画的分区/门桥狮出口 + 玩家金点与朝向扇形。
 * 真正画到 canvas 的是公共件 `drawAreaMap()`（与御膳房同一份实现）。
 */
export function ciningAreaMapDrawSpec(view: CiningMapView): AreaMapDrawSpec {
  return buildAreaMapSpec({
    room: view.room,
    tile: CINING_MAP_TILE,
    explored: view.explored,
    terrain: { blocks: CINING_MAP_TERRAIN_BLOCKS },
    zones: view.zones,
    markers: ciningMapMarkers(view),
    player: view.player,
    facing: view.facing,
    facingWedge: ciningMapFacingWedge,
  });
}
