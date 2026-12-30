/**
 * 慈宁宫地图数据包 · 能力声明（features）。
 *
 * 机关能力（mirror-door / bell-door / bridge-seat / exit-gate / lion-rotation / lion-waterway）
 * 的配置全部来自 `src/map/core/cining-puzzle.ts` 与文案真值 `src/story/cining-puzzle.ts`。
 */
import type { MapFeatureEntry } from '../../explore/types';
import { FIELD_CHEST_RADIUS } from '../../explore/features/chests/chest-field';
import {
  CINING_DISGUISE_MS,
  CINING_FLOWER_RESPAWN_MS,
} from '../../map/core/cining-enemy-rules';
import {
  CINING_FLOWER_ID,
  CINING_KEY_ID,
} from '../../map/core/cining-enemy-roles';
import {
  CINING_LION_COUNT,
  CINING_LION_INITIAL,
  CINING_LION_PRESSES,
  CINING_LION_TARGET,
  CINING_PUZZLE_RADII,
} from '../../map/core/cining-puzzle';
import {
  CINING_OBSERVE_LABEL,
  CINING_OBSERVE_RADIUS_TILES,
} from '../../story/ch01-cining-guide';
import { CINING_PUZZLE_ACTION_LABELS } from '../../story/cining-puzzle';
import {
  CINING_CHESTS,
  CINING_POINTS,
  CINING_ROOM,
  CINING_TILE_SIZE,
  CINING_WATERWORKS,
} from './room';

export const CINING_FEATURES: readonly MapFeatureEntry[] = [
  {
    feature: 'garden',
    config: { renderer: 'field-garden', fogReveal: true, treeOcclusion: true, ambientFx: true },
  },
  {
    feature: 'enemies',
    config: {
      defaultRespawnMs: CINING_FLOWER_RESPAWN_MS,
      flowerRespawnMs: CINING_FLOWER_RESPAWN_MS,
      disguiseMs: CINING_DISGUISE_MS,
      flowerIdentity: true,
      keyCarrier: true,
      echo: true,
    },
  },
  {
    feature: 'chests',
    config: {
      openRadius: FIELD_CHEST_RADIUS,
      store: 'map-state',
      chestIds: CINING_CHESTS.map((chest) => chest.id),
    },
  },
  {
    feature: 'mirror-door',
    config: {
      actionId: 'mirror',
      label: CINING_PUZZLE_ACTION_LABELS.mirror,
      doorStateKey: 'westDoor',
      identityStateKey: 'disguiseId',
      expectedIdentity: CINING_FLOWER_ID,
      tile: CINING_POINTS.mirror,
      radius: CINING_PUZZLE_RADII.mirror,
    },
  },
  {
    feature: 'bell-door',
    config: {
      actionId: 'lock',
      label: CINING_PUZZLE_ACTION_LABELS.lock,
      doorStateKey: 'eastDoor',
      keyStateKey: 'hasKey',
      tile: CINING_POINTS.lock,
      radius: CINING_PUZZLE_RADII.lock,
    },
  },
  {
    feature: 'bridge-seat',
    config: {
      boltsStateKey: 'northOpen',
      seats: [
        {
          id: 'west',
          doorStateKey: 'westDoor',
          raisedStateKey: 'westBridge',
          tile: CINING_POINTS.westBridge,
          radius: CINING_PUZZLE_RADII.bridge,
          label: CINING_PUZZLE_ACTION_LABELS.westBridge,
        },
        {
          id: 'east',
          doorStateKey: 'eastDoor',
          raisedStateKey: 'eastBridge',
          tile: CINING_POINTS.eastBridge,
          radius: CINING_PUZZLE_RADII.bridge,
          label: CINING_PUZZLE_ACTION_LABELS.eastBridge,
        },
      ],
    },
  },
  {
    feature: 'exit-gate',
    config: {
      actionId: 'exit',
      label: CINING_PUZZLE_ACTION_LABELS.exit,
      completedStateKey: 'completed',
      tile: CINING_POINTS.exit,
      radius: CINING_PUZZLE_RADII.exit,
    },
  },
  {
    feature: 'lion-rotation',
    config: {
      count: CINING_LION_COUNT,
      initial: [...CINING_LION_INITIAL],
      target: [...CINING_LION_TARGET],
      presses: [...CINING_LION_PRESSES],
      stateKey: 'lions',
      actionLabel: CINING_PUZZLE_ACTION_LABELS.lion0,
      actionIdPrefix: 'lion',
    },
  },
  {
    feature: 'lion-waterway',
    config: {
      mode: 'ring',
      tileSize: CINING_TILE_SIZE,
      origin: CINING_ROOM.origin,
      lionCells: CINING_POINTS.lions,
      target: [...CINING_LION_TARGET],
      waterworks: CINING_WATERWORKS,
    },
  },
  {
    feature: 'story-interact',
    config: {
      points: [
        {
          id: 'observe-west',
          point: 'observeWest',
          radius: CINING_OBSERVE_RADIUS_TILES * CINING_TILE_SIZE,
          label: CINING_OBSERVE_LABEL,
          script: 'observe',
        },
        {
          id: 'observe-east',
          point: 'observeEast',
          radius: CINING_OBSERVE_RADIUS_TILES * CINING_TILE_SIZE,
          label: CINING_OBSERVE_LABEL,
          script: 'observe',
        },
      ],
    },
  },
];

/** 慈宁宫敌人身份层常量（供测试/后续场景引用）。 */
export const CINING_ENEMY_IDENTITY = {
  flowerId: CINING_FLOWER_ID,
  keyId: CINING_KEY_ID,
  keyDropPoint: 'keyFallback',
} as const;
