/**
 * 坤宁宫地图数据包 · 能力声明（features）。
 *
 * - 机关能力：lion-rotation / lion-waterway（direct 直入池）/ palace-gate（正殿内门 + 养心殿偏门）/
 *   barrier（正殿内门心防光膜）/ exit-gate（养心殿偏门去向）；
 * - 通用能力：garden / enemies / chests / story-interact（废谕堆、5 废稿、偷听角、内门、偏门、回慈宁宫）。
 *
 * `palace-gate` 的数值来自 `src/world/kunning-puzzles.ts` 的 `KUNNING_PALACE_GATE_CONFIG`
 * （该模块顶层带 Phaser，故这里以同值常量复刻；单测与 `KUNNING_PALACE_GATE_CONFIG` 对拍）。
 */
import type { MapFeatureEntry } from '../../explore/types';
import { FIELD_CHEST_RADIUS } from '../../explore/features/chests/chest-field';
import { STEALTH_DISGUISE_MS } from '../../map/core/stealth';
import { KUNNING_BARRIER_GAP_PX } from '../../map/core/kunning-barrier';
import {
  KUNNING_LION_COUNT,
  KUNNING_LION_INITIAL,
  KUNNING_LION_PRESSES,
  KUNNING_LION_TARGET,
} from '../../map/core/kunning-puzzle';
import {
  KUNNING_FEEDER_BANK_END_TILES,
  KUNNING_FEEDER_START_TILES,
  KUNNING_LOTUS_POND_TILE_RECTS,
  KUNNING_SPRAY_POOL_REACH_PX,
  KUNNING_WATERWORKS_LINKS,
} from '../../world/kunning-waterworks';
import { KUNNING_RESPAWN_MS } from '../../app/kunning-state';
import { KUNNING_ACTIONS } from '../../story/kunning-text';
import {
  KUNNING_CHESTS,
  KUNNING_PAPER_PILES,
  KUNNING_POINTS,
  KUNNING_ROOM,
  KUNNING_TILE_SIZE,
  kunningTilePoint,
} from './room';

/** 宫门配置（与 `KUNNING_PALACE_GATE_CONFIG` 同值；来源 `src/world/kunning-puzzles.ts`）。 */
export const KUNNING_PALACE_GATE_CONFIG_MIRROR = {
  textureKey: 'kunning.palace.gate.leaf',
  textureWidth: 160,
  textureHeight: 320,
  knobs: { u: 0.68, v: 0.5, ringDiameterRatio: 0.16 },
  openMinScale: 0.1,
  lintelHeight: 22,
  pierWidth: 24,
  pierOutset: 13,
  kinds: {
    inner: { netWidth: 264, leafHeight: 276 },
    yangxin: { netWidth: 176, leafHeight: 230 },
  },
} as const;

/** 交互半径（场景 `src/scenes/ch01-kunning-scene.ts` 的 REACH 常量 × 格宽）。 */
const GATE_REACH_TILES = 2.4;
const INNER_REACH_TILES = 2.3;
const EAVESDROP_REACH_TILES = 2.2;
const PAPER_PILE_REACH_TILES = 1.85;
const CINING_RETURN_REACH_TILES = 1.5;

const STORY_INTERACT_POINTS = [
  {
    id: 'eavesdrop',
    point: 'eavesdrop',
    radius: EAVESDROP_REACH_TILES * KUNNING_TILE_SIZE,
    label: KUNNING_ACTIONS.listenWall,
    script: 'eavesdrop',
  },
  ...KUNNING_PAPER_PILES.map((pile) => ({
    id: pile.id,
    point: pile.kind === 'edict' ? 'paperPileWaste' : `draft${(pile.draftIndex ?? 0) + 1}`,
    radius: PAPER_PILE_REACH_TILES * KUNNING_TILE_SIZE,
    label: pile.kind === 'edict' ? KUNNING_ACTIONS.readMainEdict : KUNNING_ACTIONS.readDraft,
    script: pile.kind === 'edict' ? 'edict-pile' : `draft-${(pile.draftIndex ?? 0) + 1}`,
    ...(pile.kind === 'edict' ? { once: true } : {}),
  })),
  {
    id: 'inner-gate',
    point: 'innerGate',
    radius: INNER_REACH_TILES * KUNNING_TILE_SIZE,
    label: KUNNING_ACTIONS.enterInnerGate,
  },
  {
    id: 'yangxin-gate',
    point: 'yangxinGate',
    radius: GATE_REACH_TILES * KUNNING_TILE_SIZE,
    label: KUNNING_ACTIONS.approachYangxin,
  },
  {
    id: 'cining-return',
    point: 'ciningReturn',
    radius: CINING_RETURN_REACH_TILES * KUNNING_TILE_SIZE,
    label: KUNNING_ACTIONS.returnCining,
  },
];

export const KUNNING_FEATURES: readonly MapFeatureEntry[] = [
  {
    feature: 'garden',
    config: { renderer: 'field-garden', fogReveal: true, treeOcclusion: true, ambientFx: true },
  },
  {
    feature: 'enemies',
    config: {
      defaultRespawnMs: KUNNING_RESPAWN_MS,
      disguiseMs: STEALTH_DISGUISE_MS,
      yieldWhen: 'jiangfeiForm',
      storyGuards: true,
    },
  },
  {
    feature: 'chests',
    config: {
      openRadius: FIELD_CHEST_RADIUS,
      store: 'map-state',
      chestIds: KUNNING_CHESTS.map((chest) => chest.id),
    },
  },
  {
    feature: 'lion-rotation',
    config: {
      count: KUNNING_LION_COUNT,
      initial: [...KUNNING_LION_INITIAL],
      target: [...KUNNING_LION_TARGET],
      presses: [...KUNNING_LION_PRESSES],
      stateKey: 'lions',
      unlockedField: 'edictClue',
      actionLabel: KUNNING_ACTIONS.rotateLion,
      actionIdPrefix: 'lion',
    },
  },
  {
    feature: 'lion-waterway',
    config: {
      mode: 'direct',
      tileSize: KUNNING_TILE_SIZE,
      origin: KUNNING_ROOM.origin,
      lionCells: KUNNING_POINTS.lions,
      target: [...KUNNING_LION_TARGET],
      fallbackCell: KUNNING_POINTS.frontPoolCenter,
      pondRects: KUNNING_LOTUS_POND_TILE_RECTS,
      feederStartTiles: KUNNING_FEEDER_START_TILES,
      feederBankEndTiles: KUNNING_FEEDER_BANK_END_TILES,
      sprayPoolReachPx: KUNNING_SPRAY_POOL_REACH_PX,
      links: KUNNING_WATERWORKS_LINKS,
      bowls: [],
      spillPaths: [],
    },
  },
  {
    feature: 'palace-gate',
    config: {
      ...KUNNING_PALACE_GATE_CONFIG_MIRROR,
      kinds: {
        inner: { ...KUNNING_PALACE_GATE_CONFIG_MIRROR.kinds.inner },
        yangxin: { ...KUNNING_PALACE_GATE_CONFIG_MIRROR.kinds.yangxin },
      },
    },
  },
  {
    feature: 'barrier',
    config: {
      membraneY: 23 * KUNNING_TILE_SIZE,
      gateX: kunningTilePoint(KUNNING_POINTS.innerGate).x,
      bandHalfWidthPx: 2.6 * KUNNING_TILE_SIZE,
      gapPx: KUNNING_BARRIER_GAP_PX,
    },
  },
  {
    feature: 'exit-gate',
    config: {
      actionId: 'exit',
      label: KUNNING_ACTIONS.viewExit,
      completedStateKey: 'completed',
      tile: KUNNING_POINTS.yangxinGate,
      radius: GATE_REACH_TILES * KUNNING_TILE_SIZE,
    },
  },
  {
    feature: 'story-interact',
    config: { points: STORY_INTERACT_POINTS },
  },
];

/** 坤宁宫 story-interact 点位（导出供测试）。 */
export const KUNNING_STORY_INTERACT_POINTS = STORY_INTERACT_POINTS;
