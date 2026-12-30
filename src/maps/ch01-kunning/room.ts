/**
 * 坤宁宫地图数据包 · 房间与点位（真值来自 `src/map/rooms/ch01-kunning.ts`）。
 *
 * `KUNNING_ROOM` 是全关基准（正殿内门 / 养心殿偏门为 `#`）；运行期场景按状态调用
 * `kunningRoom({ innerOpen, yangxinOpen })` 得到动态通行版本。本包原样再导出两者。
 */
import {
  KUNNING_CHESTS,
  KUNNING_GATES,
  KUNNING_PAPER_PILES,
  KUNNING_PATROLS,
  KUNNING_POINTS,
  KUNNING_PROPS,
  KUNNING_ROOM,
  KUNNING_ROOM_ASCII,
  KUNNING_STORY_GUARDS,
  KUNNING_ZONES,
  kunningRoom,
  type KunningChest,
  type KunningGateSets,
  type KunningPaperPileDef,
  type KunningPoints,
  type KunningProp,
  type KunningStoryGuard,
  type KunningZone,
} from '../../map/rooms/ch01-kunning';
import { KUNNING_GUIDE_DEFAULT_DISGUISE_TILE } from '../../map/core/kunning-guide-plan';
import type { MapPoint, RoomDef } from '../../map/types';

/**
 * 把 ascii 里的 'P'（出生点标记）对齐到 `spawn.at`。
 *
 * 真值背景：0.1.132 把坤宁宫出生点北移到 `[32,84]`（`KUNNING_POINTS.spawn`），但
 * `KUNNING_ROOM_ASCII` 的 'P' 还留在旧格 `[32,86]`（`ciningReturn`）；`validateRoom()`
 * 要求 `spawn.at` 落在 'P' 上。地图包 room 只把 'P' 这一枚纯标记挪到真实 spawn 格，
 * 不动墙/门/水/可走性；运行期 `KUNNING_ROOM` 原样保留，等待 `src/map/rooms/ch01-kunning.ts`
 * 后续自行修正。
 */
function alignSpawnMarker(room: RoomDef): RoomDef {
  const [spawnCol, spawnRow] = room.spawn.at;
  const rows = room.ascii.map((line) => line.split(''));
  if (rows[spawnRow]?.[spawnCol] === 'P') return room;
  let oldMarker: readonly [number, number] | null = null;
  for (let row = 0; row < rows.length && oldMarker === null; row += 1) {
    const col = rows[row]!.indexOf('P');
    if (col >= 0) oldMarker = [col, row];
  }
  if (oldMarker === null) return room;
  rows[oldMarker[1]]![oldMarker[0]] = '.';
  rows[spawnRow]![spawnCol] = 'P';
  return { ...room, ascii: rows.map((cells) => cells.join('')) };
}

export const KUNNING_MAP_ROOM: RoomDef = alignSpawnMarker(KUNNING_ROOM);
export const KUNNING_ROOM_ID = KUNNING_ROOM.id;
export const KUNNING_TILE_SIZE = KUNNING_ROOM.tileSize;
export const KUNNING_ROOM_SIZE = KUNNING_ROOM.size;

export {
  KUNNING_ROOM,
  KUNNING_ROOM_ASCII,
  KUNNING_GATES,
  KUNNING_POINTS,
  KUNNING_PAPER_PILES,
  KUNNING_PROPS,
  KUNNING_ZONES,
  KUNNING_PATROLS,
  KUNNING_STORY_GUARDS,
  KUNNING_CHESTS,
  kunningRoom,
};
export type {
  KunningChest,
  KunningGateSets,
  KunningPaperPileDef,
  KunningPoints,
  KunningProp,
  KunningStoryGuard,
  KunningZone,
};

export function kunningTilePoint(tile: readonly [number, number]): MapPoint {
  return {
    x: KUNNING_ROOM.origin.x + (tile[0] + 0.5) * KUNNING_ROOM.tileSize,
    y: KUNNING_ROOM.origin.y + (tile[1] + 0.5) * KUNNING_ROOM.tileSize,
  };
}

const DRAFTS = KUNNING_POINTS.drafts;
const LIONS = KUNNING_POINTS.lions;
const WASTE_PILE = KUNNING_PAPER_PILES.find((pile) => pile.kind === 'edict');

/**
 * 具名格点位（真值全部来自 KUNNING_POINTS / KUNNING_PAPER_PILES / 引导表默认落点）：
 * - KUNNING_POINTS 的 10 个标量锚点（spawn / ciningReturn / frontPoolCenter / innerGate /
 *   yangxinGate / eavesdrop / eavesdropWall / wastePile / southWestSafe / bossDefeatRespawn）；
 * - draft1..draft5 → `KUNNING_POINTS.drafts[0..4]`（5 处废稿纸堆可站参考站位）；
 * - lionNorthWest / lionNorthEast / lionSouthEast / lionSouthWest → `KUNNING_POINTS.lions[0..3]`；
 * - paperPileWaste → 主手谕废谕堆的可站参考格 `KUNNING_PAPER_PILES['waste'].standAt`（[55,47]）；
 * - yangxinDisguise → `KUNNING_GUIDE_DEFAULT_DISGUISE_TILE`（[56,26] 偏门外长夹道参考格）。
 */
const KUNNING_TILE_POINTS: Readonly<Record<string, readonly [number, number]>> = {
  spawn: KUNNING_POINTS.spawn,
  ciningReturn: KUNNING_POINTS.ciningReturn,
  frontPoolCenter: KUNNING_POINTS.frontPoolCenter,
  innerGate: KUNNING_POINTS.innerGate,
  yangxinGate: KUNNING_POINTS.yangxinGate,
  eavesdrop: KUNNING_POINTS.eavesdrop,
  eavesdropWall: KUNNING_POINTS.eavesdropWall,
  wastePile: KUNNING_POINTS.wastePile,
  southWestSafe: KUNNING_POINTS.southWestSafe,
  bossDefeatRespawn: KUNNING_POINTS.bossDefeatRespawn,
  yangxinDisguise: KUNNING_GUIDE_DEFAULT_DISGUISE_TILE,
  draft1: DRAFTS[0] ?? KUNNING_POINTS.wastePile,
  draft2: DRAFTS[1] ?? KUNNING_POINTS.wastePile,
  draft3: DRAFTS[2] ?? KUNNING_POINTS.wastePile,
  draft4: DRAFTS[3] ?? KUNNING_POINTS.wastePile,
  draft5: DRAFTS[4] ?? KUNNING_POINTS.wastePile,
  lionNorthWest: LIONS[0],
  lionNorthEast: LIONS[1],
  lionSouthEast: LIONS[2],
  lionSouthWest: LIONS[3],
  paperPileWaste: WASTE_PILE?.standAt ?? KUNNING_POINTS.wastePile,
};

export const KUNNING_TILE_POINT_TABLE = KUNNING_TILE_POINTS;

/** 命名点位表（世界设计坐标）：kunning 的 ExploreMapDef.points。 */
export const KUNNING_NAMED_POINTS: Readonly<Record<string, MapPoint>> = Object.fromEntries(
  Object.entries(KUNNING_TILE_POINTS).map(([id, tile]) => [id, kunningTilePoint(tile)]),
);
