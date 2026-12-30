/**
 * 慈宁宫地图数据包 · 地景（GardenDef）。
 *
 * 全部字段从真实数据源转换而来：
 * - tiles：`CINING_MAP_BLOCKS`（8 块 24×18 格 × 96 px，`img.map.ch01.cining.terrain0..7`）；
 * - overhead：`CINING_MAP_OVERHEAD`（墙/屋檐高处裁帧段；rows 由 96 px 高换算）；
 * - props：`CINING_MAP_STANDEES`（57 件立物：树/牡丹/叠石/石灯/绿篱/芦苇等，贴图 key 原样）；
 * - water：`CINING_MAP_WATER_RECTS`（3 片池水；源数据为半开 `[c0,r0,c1,r1)`，这里转成闭区间）；
 * - koi：`CINING_KOI_PLAN`（8 条锦鲤，4 条水带 × 各 2 条，颜色贴图取 `CINING_ASSET_KEYS.map.koi`，
 *   轨迹/相位真值仍在 `src/world/cining-koi.ts` 的 `ciningKoiPose`）；
 * - canopies：两株海棠（tree-bloom / tree-bare）的遮挡探针格（`probes`），淡化档与
 *   `src/world/cining-tree-occlusion.ts` 的 `CINING_TREE_OCCLUDED_ALPHA=0.4 / FADE_IN=160 / FADE_OUT=280`
 *   一致（该模块顶层带 Phaser，故这里以常量复刻并在单测对拍说明）。
 *
 * 莲叶/莲苞簇是烘在 `CINING_MAP_WATER_DECORS` 水面装饰层的独立贴图（非随机莲簇），
 * 因此不填 GardenDef.lotus，另导出 `CINING_WATER_DECOR_BLOCKS` 供后续渲染使用。
 */
import { CINING_ASSET_KEYS } from '../../assets/keys';
import type { GardenCanopyDef, GardenDef, GardenKoiDef, GardenLanternDef, GardenOverheadDef, GardenPropDef, GardenTileSetDef, GardenWaterDef } from '../../explore/types';
import {
  CINING_MAP_BLOCKS,
  CINING_MAP_OVERHEAD,
  CINING_MAP_STANDEES,
  CINING_MAP_WATER_DECORS,
  CINING_MAP_WATER_RECTS,
} from '../../world/cining-map.gen';
import { CINING_KOI_ANIM, CINING_KOI_BANDS, CINING_KOI_PLAN } from '../../world/cining-koi';
import { CINING_TILE_SIZE } from './room';

/** 树冠遮挡淡化档（与 `src/world/cining-tree-occlusion.ts` 的导出常量一致）。 */
export const CINING_CANOPY_FADE_ALPHA = 0.4;
export const CINING_CANOPY_FADE_IN_MS = 160;
export const CINING_CANOPY_FADE_OUT_MS = 280;

const TILE = CINING_TILE_SIZE;
const KOI_KEYS = CINING_ASSET_KEYS.map.koi;

const CINING_TILES: readonly GardenTileSetDef[] = CINING_MAP_BLOCKS.map((block) => ({
  key: block.key,
  cols: block.cols,
  rows: block.rows,
  tileSize: TILE,
  origin: { x: block.col * TILE, y: block.row * TILE },
}));

const CINING_OVERHEAD: readonly GardenOverheadDef[] = CINING_MAP_OVERHEAD.map((item, index) => ({
  id: `cining.overhead.${index}`,
  col: item.col,
  row: item.row,
  cols: item.cols,
  rows: Math.max(1, Math.round(item.h / TILE)),
  texture: item.key,
}));

const CINING_PROPS: readonly GardenPropDef[] = CINING_MAP_STANDEES.map((standee, index) => ({
  id: `cining.standee.${index}`,
  kind: standee.name,
  asset: standee.key,
  at: [standee.col, standee.row] as const,
  scale: 1,
  variant: standee.flip ? 'flip' : 'normal',
  label: standee.name,
  ...(standee.name === 'tree-bloom' || standee.name === 'tree-bare'
    ? { canopyTiles: standee.probes.map((probe) => [probe.col, probe.row] as const) }
    : {}),
}));

const CINING_CANOPIES: readonly GardenCanopyDef[] = CINING_MAP_STANDEES.flatMap((standee, index) => {
  if (standee.name !== 'tree-bloom' && standee.name !== 'tree-bare') return [];
  return [
    {
      id: `cining.canopy.${index}`,
      propId: `cining.standee.${index}`,
      tiles: standee.probes.map((probe) => [probe.col, probe.row] as const),
      fadeAlpha: CINING_CANOPY_FADE_ALPHA,
      fadeInMs: CINING_CANOPY_FADE_IN_MS,
      fadeOutMs: CINING_CANOPY_FADE_OUT_MS,
    },
  ];
});

const CINING_WATER: readonly GardenWaterDef[] = CINING_MAP_WATER_RECTS.map((rect, index) => ({
  id: `cining.pool.${index}`,
  kind: 'pool',
  rect: [rect[0], rect[1], rect[2] - 1, rect[3] - 1] as const,
}));

const CINING_KOI: readonly GardenKoiDef[] = CINING_KOI_PLAN.map((spec, index) => {
  const band = CINING_KOI_BANDS[spec.band];
  return {
    id: `cining.koi.${index}`,
    rect: [
      Math.floor(band.x0 / TILE),
      Math.floor(band.y0 / TILE),
      Math.ceil(band.x1 / TILE) - 1,
      Math.ceil(band.y1 / TILE) - 1,
    ] as const,
    asset: KOI_KEYS[spec.texture] ?? KOI_KEYS[0],
    frames: CINING_KOI_ANIM.frames,
    frameMs: CINING_KOI_ANIM.frameMs,
    count: 1,
    seed: index,
  };
});

const CINING_LANTERNS: readonly GardenLanternDef[] = CINING_MAP_STANDEES.flatMap((standee, index) => {
  if (standee.name !== 'lantern') return [];
  return [
    {
      id: `cining.lantern.${index}`,
      at: [standee.col, standee.row] as const,
      asset: standee.key,
      pulse: true,
    },
  ];
});

/** 慈宁宫地景数据（真实底图块 / 高处裁帧 / 立物 / 水面 / 锦鲤 / 树冠 / 宫灯）。 */
export const CINING_GARDEN: GardenDef = {
  tiles: CINING_TILES,
  overhead: CINING_OVERHEAD,
  props: CINING_PROPS,
  water: CINING_WATER,
  koi: CINING_KOI,
  canopies: CINING_CANOPIES,
  lanterns: CINING_LANTERNS,
};

/** 水面装饰层（荷叶/莲苞 RGBA 贴图块，叠在底图水面之上，非 GardenDef 标准字段）。 */
export const CINING_WATER_DECOR_BLOCKS = CINING_MAP_WATER_DECORS;
