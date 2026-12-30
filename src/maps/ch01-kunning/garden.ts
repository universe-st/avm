/**
 * 坤宁宫地图数据包 · 地景（GardenDef）。
 *
 * 数据来源：
 * - tiles：`KUNNING_MAP_BLOCKS`（20 块底图，按格整数贴到世界坐标 col×96 / row×96）；
 * - overhead：`KUNNING_MAP_OVERHEAD`（屋檐/墙体高处裁帧段，含 rows）；
 * - props：`KUNNING_MAP_STANDEES`（72 件立物、13 种：假山/花坛/宫灯/海棠/芦苇/牡丹/玉簪 + 坤宁宫
 *   专属花缸/香炉/瑞鹤/废谕纸堆等，贴图 key 与探针原样）；
 * - water：`KUNNING_MAP_WATER_RECTS`（东西两方莲池，半开区间转闭区间）；
 * - koi：东西莲池各 4 条 = 8 条（帧 24 / 90ms 与 `CINING_KOI_ANIM` 同档；精确 8 条轨迹由
 *   `src/world/kunning-garden.ts` 的 `KUNNING_KOI_SPECS` 生成，脱离 Phaser 的纯模块待 Phase 3 迁移）；
 * - lotus：东西莲池 12 簇（每池 6 簇，尺寸 80–125，种子 20261230 —— 与 `KUNNING_LOTUS_*` 常量一致）；
 * - canopies：只含宽冠活海棠 `tree-bloom`（`kunningIsCanopyOcclusionTree` 口径，枯树不淡化），
 *   淡化档 0.4 / 160ms / 280ms 与通用 FieldGarden 树冠遮挡一致；
 * - lanterns：12 件 `lantern` 立物，光晕峰值 alpha 0.26（`KUNNING_LANTERN_HALO_PEAK_ALPHA`）。
 */
import { CINING_ASSET_KEYS, KUNNING_ASSET_KEYS } from '../../assets/keys';
import type {
  GardenCanopyDef,
  GardenDef,
  GardenKoiDef,
  GardenLanternDef,
  GardenLotusDef,
  GardenOverheadDef,
  GardenPropDef,
  GardenTileSetDef,
  GardenWaterDef,
} from '../../explore/types';
import {
  KUNNING_MAP_BLOCKS,
  KUNNING_MAP_OVERHEAD,
  KUNNING_MAP_STANDEES,
  KUNNING_MAP_TILE,
  KUNNING_MAP_WATER_RECTS,
} from '../../world/kunning-map.gen';
import { CINING_KOI_ANIM } from '../../world/cining-koi';
import { KUNNING_LOTUS_POND_TILE_RECTS } from '../../world/kunning-waterworks';
import { KUNNING_TILE_SIZE } from './room';

/** 树冠遮挡淡化档（与通用 FieldGarden / 慈宁宫树冠遮挡同一组值）。 */
export const KUNNING_CANOPY_FADE_ALPHA = 0.4;
export const KUNNING_CANOPY_FADE_IN_MS = 160;
export const KUNNING_CANOPY_FADE_OUT_MS = 280;

/** 莲簇参数（与 `src/world/kunning-garden.ts` 的 KUNNING_LOTUS_* 常量一致）。 */
export const KUNNING_LOTUS_TOTAL = 12;
export const KUNNING_LOTUS_SIZE_RANGE = [80, 125] as const;
export const KUNNING_LOTUS_SEED = 20261230;
/** 莲池锦鲤每池条数（东西各 4 条，共 8 条）。 */
export const KUNNING_KOI_PER_POOL = 4;
/** 宫灯光晕峰值 alpha（`KUNNING_LANTERN_HALO_PEAK_ALPHA`）。 */
export const KUNNING_LANTERN_ALPHA = 0.26;

const TILE = KUNNING_TILE_SIZE;
const KOI_KEYS = CINING_ASSET_KEYS.map.koi;

const KUNNING_TILES: readonly GardenTileSetDef[] = KUNNING_MAP_BLOCKS.map((block) => ({
  key: block.key,
  cols: block.cols,
  rows: block.rows,
  tileSize: TILE,
  origin: { x: block.col * TILE, y: block.row * TILE },
}));

const KUNNING_OVERHEAD: readonly GardenOverheadDef[] = KUNNING_MAP_OVERHEAD.map((item, index) => ({
  id: `kunning.overhead.${index}`,
  col: item.col,
  row: item.row,
  cols: item.cols,
  rows: item.rows,
  texture: item.key,
}));

const KUNNING_PROPS: readonly GardenPropDef[] = KUNNING_MAP_STANDEES.map((standee, index) => ({
  id: `kunning.standee.${index}`,
  kind: standee.name,
  asset: standee.key,
  at: [standee.col, standee.row] as const,
  scale: 1,
  variant: standee.flip ? 'flip' : 'normal',
  label: standee.name,
  ...(standee.name === 'tree-bloom'
    ? { canopyTiles: standee.probes.map((probe) => [probe.col, probe.row] as const) }
    : {}),
}));

const KUNNING_CANOPIES: readonly GardenCanopyDef[] = KUNNING_MAP_STANDEES.flatMap((standee, index) => {
  if (standee.name !== 'tree-bloom') return [];
  return [
    {
      id: `kunning.canopy.${index}`,
      propId: `kunning.standee.${index}`,
      tiles: standee.probes.map((probe) => [probe.col, probe.row] as const),
      fadeAlpha: KUNNING_CANOPY_FADE_ALPHA,
      fadeInMs: KUNNING_CANOPY_FADE_IN_MS,
      fadeOutMs: KUNNING_CANOPY_FADE_OUT_MS,
    },
  ];
});

const KUNNING_WATER: readonly GardenWaterDef[] = KUNNING_MAP_WATER_RECTS.map((rect, index) => ({
  id: index === 0 ? 'kunning.pool.west' : 'kunning.pool.east',
  kind: 'pool',
  rect: [rect[0], rect[1], rect[2] - 1, rect[3] - 1] as const,
}));

const KUNNING_KOI: readonly GardenKoiDef[] = KUNNING_LOTUS_POND_TILE_RECTS.map((pond, index) => ({
  id: index === 0 ? 'kunning.koi.west' : 'kunning.koi.east',
  waterId: index === 0 ? 'kunning.pool.west' : 'kunning.pool.east',
  rect: [pond.minCol, pond.minRow, pond.maxCol, pond.maxRow] as const,
  asset: KOI_KEYS[0],
  frames: CINING_KOI_ANIM.frames,
  frameMs: CINING_KOI_ANIM.frameMs,
  count: KUNNING_KOI_PER_POOL,
  seed: KUNNING_LOTUS_SEED,
}));

const KUNNING_LOTUS: readonly GardenLotusDef[] = KUNNING_LOTUS_POND_TILE_RECTS.map((pond, index) => ({
  id: index === 0 ? 'kunning.lotus.west' : 'kunning.lotus.east',
  rect: [pond.minCol, pond.minRow, pond.maxCol, pond.maxRow] as const,
  asset: KUNNING_ASSET_KEYS.map.lotusCluster,
  count: KUNNING_LOTUS_TOTAL / KUNNING_LOTUS_POND_TILE_RECTS.length,
  sizeRange: KUNNING_LOTUS_SIZE_RANGE,
  seed: KUNNING_LOTUS_SEED,
}));

const KUNNING_LANTERNS: readonly GardenLanternDef[] = KUNNING_MAP_STANDEES.flatMap((standee, index) => {
  if (standee.name !== 'lantern') return [];
  return [
    {
      id: `kunning.lantern.${index}`,
      at: [standee.col, standee.row] as const,
      asset: standee.key,
      peakAlpha: KUNNING_LANTERN_ALPHA,
      pulse: true,
    },
  ];
});

/** 坤宁宫地景数据（真实底图块 / 高处裁帧 / 72 件立物 / 两方莲池 / 8 条锦鲤 / 12 簇莲 / 宫灯 / 海棠树冠）。 */
export const KUNNING_GARDEN: GardenDef = {
  tiles: KUNNING_TILES,
  overhead: KUNNING_OVERHEAD,
  props: KUNNING_PROPS,
  water: KUNNING_WATER,
  koi: KUNNING_KOI,
  canopies: KUNNING_CANOPIES,
  lotus: KUNNING_LOTUS,
  lanterns: KUNNING_LANTERNS,
};

/** 坤宁宫地景换算用的格宽（`KUNNING_MAP_TILE === KUNNING_TILE_SIZE === 96`）。 */
export const KUNNING_GARDEN_TILE = KUNNING_MAP_TILE;
