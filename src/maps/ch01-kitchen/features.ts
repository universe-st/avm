/**
 * 御膳房地图数据包 · 能力声明（features）。
 *
 * 只列该图实际用到的能力；每个 config 都通过 `src/explore/features/builtin.ts` 的
 * parseConfig 校验/归一，数值全部取自对应真值模块。
 */
import type { MapFeatureEntry } from '../../explore/types';
import { STEALTH_DISGUISE_MS } from '../../map/core/stealth';
import { CH01_KITCHEN_ROOM } from '../../map/rooms/ch01-kitchen';
import {
  FLIGHT_SECOND_WINDOW_MS,
  FLIGHT_WINDOW_MS,
  FOLLOW_AHEAD_MS,
  FOLLOW_AHEAD_TILES,
  FOLLOW_ANSWER_WINDOW_MS,
  FOLLOW_ANSWER_WORDS,
  FOLLOW_ARM_TILES,
  FOLLOW_BEATS,
  FOLLOW_DISGUISE_MS,
  FOLLOW_GATE_TILE,
  FOLLOW_GUARD_TILE,
  FOLLOW_LOST_MS,
  FOLLOW_LOST_TILES,
  FOLLOW_PATH_TILES,
  FOLLOW_SUSPICION_MAX,
} from '../../story/ch01-kitchen-follow';
import {
  KITCHEN_HIDE_PROMPTS,
  KITCHEN_INTERACTABLE_PROMPTS,
} from '../../story/ch01-kitchen';
import type { KitchenStep } from '../../story/kitchen-tutorial';
import { KITCHEN_CHEST_RADIUS, KITCHEN_CHESTS } from './room';

const HIDE_LABELS: Readonly<Record<string, string>> = KITCHEN_HIDE_PROMPTS;
const INTERACT_LABELS: Readonly<Record<string, string>> = KITCHEN_INTERACTABLE_PROMPTS;

const KITCHEN_TUTORIAL_STEPS: readonly KitchenStep[] = [
  'kitchen.map',
  'kitchen.look',
  'kitchen.sneak',
  'kitchen.backstab',
  'kitchen.attack',
];

const INTERACT_SCRIPTS: Readonly<Record<string, string>> = {
  gate: 'gate',
  backdoor: 'backdoor',
  'stove.tray': 'fetch-food',
};

export const KITCHEN_FEATURES: readonly MapFeatureEntry[] = [
  {
    feature: 'garden',
    config: { renderer: 'static', fogReveal: true, treeOcclusion: false, ambientFx: false },
  },
  {
    feature: 'enemies',
    config: { defaultRespawnMs: 0, disguiseMs: STEALTH_DISGUISE_MS },
  },
  {
    feature: 'chests',
    config: {
      openRadius: KITCHEN_CHEST_RADIUS,
      store: 'flags',
      chestIds: KITCHEN_CHESTS.map((chest) => chest.id),
    },
  },
  {
    feature: 'story-interact',
    config: {
      points: CH01_KITCHEN_ROOM.interactables.map((item) => {
        const script = INTERACT_SCRIPTS[item.id];
        return {
          id: item.id,
          point: item.id,
          radius: item.radius,
          label: INTERACT_LABELS[item.id] ?? item.id,
          ...(script === undefined ? {} : { script }),
        };
      }),
    },
  },
  {
    feature: 'hide-spot',
    config: {
      points: (CH01_KITCHEN_ROOM.hides ?? []).map((hide) => ({
        id: hide.id,
        tile: hide.at,
        ...(hide.marker === undefined ? {} : { marker: hide.marker }),
        kind: hide.kind,
        peek: hide.peek,
        enterMs: hide.enterMs,
        exitMs: hide.exitMs,
        scriptedSearch: hide.scriptedSearch ?? false,
        label: HIDE_LABELS[hide.id] ?? hide.id,
      })),
    },
  },
  {
    feature: 'follow-npc',
    config: {
      actor: 'mai',
      path: FOLLOW_PATH_TILES,
      stops: FOLLOW_BEATS.map((beat) => ({ id: beat.id, at: beat.at })),
      guardTile: FOLLOW_GUARD_TILE,
      gateTile: FOLLOW_GATE_TILE,
      lostTiles: FOLLOW_LOST_TILES,
      lostMs: FOLLOW_LOST_MS,
      aheadTiles: FOLLOW_AHEAD_TILES,
      aheadMs: FOLLOW_AHEAD_MS,
      armTiles: FOLLOW_ARM_TILES,
      disguiseMs: FOLLOW_DISGUISE_MS,
      suspicionMax: FOLLOW_SUSPICION_MAX,
    },
  },
  {
    feature: 'timed-response',
    config: {
      windowMs: FOLLOW_ANSWER_WINDOW_MS,
      maxSuspicion: FOLLOW_SUSPICION_MAX,
      words: [...FOLLOW_ANSWER_WORDS],
      secondWindowMs: FLIGHT_SECOND_WINDOW_MS,
      flightWindowMs: FLIGHT_WINDOW_MS,
    },
  },
  {
    feature: 'tutorial-steps',
    config: { steps: [...KITCHEN_TUTORIAL_STEPS] },
  },
];
