/**
 * 御膳房地图数据包 · 地景（GardenDef）。
 *
 * 御膳房是**单张烘焙底图**（`img.map.ch01.kitchen`，32×64 格 × 96 px），没有独立的
 * overhead / 立物 / 水面图层；雾态（已探索）走 `src/app/save/kitchen-explored.ts`。
 */
import { CH01_KITCHEN_ASSET_KEYS } from '../../assets/keys';
import type { GardenDef } from '../../explore/types';
import { KITCHEN_ROOM } from './room';

const [KITCHEN_COLS, KITCHEN_ROWS] = KITCHEN_ROOM.size;

export const KITCHEN_GARDEN: GardenDef = {
  tiles: [
    {
      key: CH01_KITCHEN_ASSET_KEYS.map.kitchen,
      cols: KITCHEN_COLS ?? 32,
      rows: KITCHEN_ROWS ?? 64,
      tileSize: KITCHEN_ROOM.tileSize,
      origin: KITCHEN_ROOM.origin,
    },
  ],
  overhead: [],
  props: [],
  water: [],
};
