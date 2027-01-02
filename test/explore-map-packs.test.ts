import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: {
    Textures: { FilterMode: { LINEAR: 1, NEAREST: 0 } },
    BlendModes: { ADD: 1 },
  },
}));

import { BGM_TRACKS } from '../src/audio/bgm-tracks';
import { BUNDLES } from '../src/assets/bundles';
import { CH01_KITCHEN_ASSET_KEYS } from '../src/assets/keys';
import { CHECKPOINTS } from '../src/app/progress';
import { MODULES } from '../src/app/modules';
import { SAVE_MODULES, type SaveModule } from '../src/app/save/schema';
import { SCENE_KEYS } from '../src/app/scene-keys';
import {
  FEATURE_CATALOG,
  MAP_REGISTRY,
  ensureBuiltins,
  getFeature,
  getMap,
  listFeatures,
  listMaps,
  registerFeature,
  registerMap,
  resetExploreRegistry,
  unregisterFeature,
  unregisterMap,
  validateExploreMapDef,
} from '../src/explore';
import type { BeatDef, ExploreFeature, ExploreMapDef, FeatureContext, FeatureRuntime } from '../src/explore/types';
import type { MapPoint } from '../src/map/types';
import {
  BUILTIN_FEATURE_BY_ID,
  BUILTIN_FEATURES,
  BUILTIN_FEATURE_IDS,
  parseChestsConfig,
  parseEnemiesConfig,
  parseFollowNpcConfig,
  parseGardenConfig,
  parseHideSpotConfig,
  parseStoryInteractConfig,
  parseTimedResponseConfig,
  parseTutorialStepsConfig,
} from '../src/explore/features/builtin';
import { PUZZLE_FEATURES } from '../src/explore/features/puzzles';
import { BUILTIN_MAPS, BUILTIN_MAP_BY_ID, registerBuiltinMaps } from '../src/maps';
import {
  CINING_CHESTS,
  CINING_ENEMIES,
  CINING_FEATURES,
  CINING_GARDEN,
  CINING_GUIDE,
  CINING_MAP_DEF,
  CINING_NAMED_POINTS,
  CINING_PATROL_COUNT,
  CINING_ROOM,
  CINING_STATE_SCHEMA,
  CINING_STORY,
  CINING_TILE_SIZE,
} from '../src/maps/ch01-cining';
import {
  KITCHEN_CHESTS,
  KITCHEN_ENEMIES,
  KITCHEN_FEATURES,
  KITCHEN_GARDEN,
  KITCHEN_GUIDE,
  KITCHEN_MAP_DEF,
  KITCHEN_PATROL_COUNT,
  KITCHEN_POINTS,
  KITCHEN_ROOM,
  KITCHEN_STATE_SCHEMA,
  KITCHEN_STORY,
  KITCHEN_TILE_SIZE,
} from '../src/maps/ch01-kitchen';
import {
  KUNNING_CHESTS,
  KUNNING_ENEMIES,
  KUNNING_FEATURES,
  KUNNING_GARDEN,
  KUNNING_GUIDE,
  KUNNING_MAP_DEF,
  KUNNING_NAMED_POINTS,
  KUNNING_PATROL_COUNT,
  KUNNING_ROOM,
  KUNNING_STATE_SCHEMA,
  KUNNING_STORY_GUARD_COUNT,
  KUNNING_STORY,
  KUNNING_TILE_SIZE,
  KUNNING_YIELD_NOTICE,
} from '../src/maps/ch01-kunning';
import { KITCHEN_EXPLORED_MAX } from '../src/app/save/kitchen-explored';
import {
  CINING_CHEST_ID_PATTERN,
  newCiningSnapshot,
} from '../src/app/cining-state';
import {
  KUNNING_CHEST_ID_PATTERN,
  KUNNING_PUZZLE_RULE_VERSION,
  KUNNING_RESPAWN_MS,
  newKunningSnapshot,
} from '../src/app/kunning-state';
import { CINING_MAP_OVERHEAD, CINING_MAP_STANDEES } from '../src/world/cining-map.gen';
import { CINING_KOI_PLAN } from '../src/world/cining-koi';
import {
  CINING_FORWARD_OBJECTIVE,
  CINING_GUIDE_IDS,
  CINING_GUIDE_SCRIPTS,
  CINING_OBSERVE_TILES,
} from '../src/story/ch01-cining-guide';
import { CINING_SCRIPT_ID_BY_KEY } from '../src/maps/ch01-cining';
import { CINING_OPENING_BEATS } from '../src/story/ch01-cining-opening';
import {
  CINING_PUZZLE_ACTION_LABELS,
  CINING_PUZZLE_OBJECTIVES,
  CINING_QUEST_DEFS,
} from '../src/story/cining-puzzle';
import {
  CINING_LION_COUNT,
  CINING_LION_INITIAL,
  CINING_LION_PRESSES,
  CINING_LION_TARGET,
} from '../src/map/core/cining-puzzle';
import {
  KUNNING_MAP_BLOCKS,
  KUNNING_MAP_OVERHEAD,
  KUNNING_MAP_STANDEES,
} from '../src/world/kunning-map.gen';
import {
  KUNNING_ACTIONS,
  KUNNING_NOTICES,
  KUNNING_OBJECTIVES,
} from '../src/story/kunning-text';
import {
  KUNNING_DRAFT_DIALOGUES,
  KUNNING_SCRIPT,
  KUNNING_SCRIPT_IDS,
} from '../src/story/ch01-kunning';
import {
  KUNNING_GUIDE_DEFAULT_DISGUISE_TILE,
  KUNNING_GUIDE_STAGES,
} from '../src/map/core/kunning-guide-plan';
import {
  KUNNING_LION_COUNT,
  KUNNING_LION_INITIAL,
  KUNNING_LION_PRESSES,
  KUNNING_LION_TARGET,
} from '../src/map/core/kunning-puzzle';
import { KUNNING_LOTUS_POND_TILE_RECTS } from '../src/world/kunning-waterworks';
import { KUNNING_PALACE_GATE_CONFIG } from '../src/world/kunning-puzzles';
import {
  FOLLOW_ANSWER_WINDOW_MS,
  FOLLOW_BEATS,
  FOLLOW_PATH_TILES,
} from '../src/story/ch01-kitchen-follow';
import {
  KITCHEN_HIDE_PROMPTS,
  KITCHEN_INTERACTABLE_PROMPTS,
  KITCHEN_NODES,
  KITCHEN_OBJECTIVES,
  KITCHEN_QUEST_IDS,
  KITCHEN_QUESTS,
} from '../src/story/ch01-kitchen';
import { KUNNING_PALACE_GATE_CONFIG_MIRROR, KUNNING_SCRIPT_ID_BY_SOURCE } from '../src/maps/ch01-kunning';

afterEach(() => {
  resetExploreRegistry();
});

// ---------------------------------------------------------------------------
// 夹具
// ---------------------------------------------------------------------------

function parseFeatureDef(id: string): ExploreFeature {
  const feature = getFeature(id);
  expect(feature, `feature "${id}" 未注册`).toBeDefined();
  return feature as ExploreFeature;
}

function makeCtx(def: ExploreMapDef): {
  ctx: FeatureContext;
  store: Map<string, unknown>;
  scripts: string[];
  flags: Record<string, boolean | number | string>;
} {
  const store = new Map<string, unknown>();
  const scripts: string[] = [];
  const flags: Record<string, boolean | number | string> = {};
  const ctx: FeatureContext = {
    mapId: def.id,
    sceneKey: def.sceneKey,
    state: {
      get: (key) => store.get(key),
      set: (key, value) => {
        store.set(key, value);
      },
      has: (key) => store.has(key),
    },
    points: def.points ?? {},
    actors: {},
    world: {
      playScript: (scriptId) => {
        scripts.push(scriptId);
      },
      notify: () => undefined,
      requestBattle: () => undefined,
      teleport: () => undefined,
      setFlag: (key, value) => {
        flags[key] = value;
      },
    },
  };
  return { ctx, store, scripts, flags };
}

function beatLine(beat: BeatDef | undefined): unknown {
  return beat !== undefined && 'line' in beat ? beat.line : undefined;
}

function beatCue(beat: BeatDef | undefined): unknown {
  return beat !== undefined && 'cue' in beat ? beat.cue : undefined;
}

function tilePoint(room: { origin: MapPoint; tileSize: number }, tile: readonly [number, number]): MapPoint {
  return {
    x: room.origin.x + (tile[0] + 0.5) * room.tileSize,
    y: room.origin.y + (tile[1] + 0.5) * room.tileSize,
  };
}

const MAP_EXPECTATIONS: readonly {
  readonly id: string;
  readonly def: ExploreMapDef;
  readonly sceneKey: string;
  readonly checkpoint: string;
  readonly saveModule: SaveModule;
  readonly bgm: string;
  readonly name: string;
  readonly requires: readonly string[];
}[] = [
  {
    id: 'kitchen',
    def: KITCHEN_MAP_DEF,
    sceneKey: SCENE_KEYS.ch01Kitchen,
    checkpoint: 'kitchen.explore',
    saveModule: 'ch01Kitchen',
    bgm: 'ch01Kitchen',
    name: '御膳房',
    requires: [
      'core',
      'ui',
      'ch01.portraits',
      'ch01.char',
      'ch01.kitchen',
      'ch01.stealth',
      'ch01.chase',
      'ch01.bgm',
    ],
  },
  {
    id: 'cining',
    def: CINING_MAP_DEF,
    sceneKey: SCENE_KEYS.ch01Cining,
    checkpoint: 'cining.explore',
    saveModule: 'ch01Cining',
    bgm: 'ch01Outdoor',
    name: '慈宁宫',
    requires: [
      'core',
      'ui',
      'ch01.char',
      'ch01.portraits',
      'ch01.kitchen',
      'ch01.stealth',
      'ch01.chase',
      'ch01.outdoor',
      'ch01.bgm',
      'ch01.cining',
    ],
  },
  {
    id: 'kunning',
    def: KUNNING_MAP_DEF,
    sceneKey: SCENE_KEYS.ch01Kunning,
    checkpoint: 'kunning.explore',
    saveModule: 'ch01Kunning',
    bgm: 'ch01Outdoor',
    name: '坤宁宫',
    requires: [
      'core',
      'ui',
      'ch01.char',
      'ch01.portraits',
      'cutscene.ch01palace',
      'ch01.kitchen',
      'ch01.stealth',
      'ch01.chase',
      'ch01.outdoor',
      'ch01.bgm',
      'ch01.cining',
      'ch01.kunning',
    ],
  },
];

// ---------------------------------------------------------------------------
// 三张地图数据包：validate 全过 + 元数据一致
// ---------------------------------------------------------------------------

describe('三张地图数据包（src/maps）', () => {
  it.each(MAP_EXPECTATIONS)('$id：validateExploreMapDef 通过且无任何 error', ({ def }) => {
    const result = validateExploreMapDef(def);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it.each(MAP_EXPECTATIONS)(
    '$id：元数据与 SCENE_KEYS / CHECKPOINTS / SAVE_MODULES / MODULES / BGM_TRACKS / BUNDLES 一致',
    ({ id, def, sceneKey, checkpoint, saveModule, bgm, name, requires }) => {
      expect(def.id).toBe(id);
      expect(def.sceneKey).toBe(sceneKey);
      expect(def.checkpoint).toBe(checkpoint);
      expect(CHECKPOINTS).toContain(def.checkpoint);
      expect(def.saveModule).toBe(saveModule);
      expect(SAVE_MODULES).toContain(def.saveModule);
      expect(def.bgm).toBe(bgm);
      expect(Object.keys(BGM_TRACKS)).toContain(def.bgm);
      expect(def.title).toContain(name);
      expect(def.tags).toEqual(['ch01', 'map', id]);
      expect(def.status).toBe('ready');
      expect((def.description ?? '').length).toBeGreaterThan(10);

      const module = MODULES[def.saveModule as keyof typeof MODULES];
      expect(module.sceneKey).toBe(def.sceneKey);
      expect([...module.requires]).toEqual([...requires]);
      expect([...def.assets.stageRequires]).toEqual([...requires]);
      expect(def.assets.bundle).toBe(`ch01.${id}`);
      expect(Object.keys(BUNDLES)).toContain(def.assets.bundle);
      for (const bundle of def.assets.battleBundles ?? []) {
        expect(Object.keys(BUNDLES)).toContain(bundle);
      }
    },
  );

  it('registry 返回的就是三张真实数据包，不再是占位 room', () => {
    expect(listMaps().map((def) => def.id)).toEqual(['kitchen', 'cining', 'kunning', 'yangxin']);
    expect(MAP_REGISTRY.size).toBe(4);
    expect(getMap('kitchen')).toBe(KITCHEN_MAP_DEF);
    expect(getMap('cining')).toBe(CINING_MAP_DEF);
    expect(getMap('kunning')).toBe(KUNNING_MAP_DEF);
    expect(KITCHEN_MAP_DEF.room.id).toBe('ch01.kitchen');
    expect(CINING_MAP_DEF.room.id).toBe('ch01.cining');
    expect(KUNNING_MAP_DEF.room.id).toBe('ch01.kunning');
    for (const def of BUILTIN_MAPS) {
      expect(def.room.size).toEqual(new Map([
        ['kitchen', [32, 64]], ['cining', [48, 72]], ['kunning', [64, 88]], ['yangxin', [40, 56]],
      ]).get(def.id));
      expect(def.room.tileSize).toBe(96);
      expect(def.room.spawn).toBeDefined();
    }
    expect(BUILTIN_MAPS.map((def) => def.id)).toEqual(['kitchen', 'cining', 'kunning', 'yangxin']);
    expect(BUILTIN_MAP_BY_ID.kunning).toBe(KUNNING_MAP_DEF);
    expect(BUILTIN_MAP_BY_ID.cining).toBe(CINING_MAP_DEF);
    expect(BUILTIN_MAP_BY_ID.kitchen).toBe(KITCHEN_MAP_DEF);
  });

  it('registerBuiltinMaps 按 kitchen→cining→kunning 顺序回调', () => {
    const seen: string[] = [];
    const returned = registerBuiltinMaps((def) => {
      seen.push(def.id);
    });
    expect(seen).toEqual(['kitchen', 'cining', 'kunning', 'yangxin']);
    expect(returned).toBe(BUILTIN_MAPS);
  });

  it('三张地图所有 feature 引用都已注册且 config 能过 parseConfig', () => {
    for (const def of BUILTIN_MAPS) {
      for (const entry of def.features) {
        const feature = parseFeatureDef(entry.feature);
        expect(FEATURE_CATALOG.has(entry.feature)).toBe(true);
        const parsed = feature.parseConfig(entry.config);
        expect(parsed).toBeTypeOf('object');
        const { ctx } = makeCtx(def);
        const runtime = feature.create(ctx, parsed) as FeatureRuntime;
        expect(runtime).toBeTruthy();
        expect(runtime.debug?.()).toBeTruthy();
        expect(Array.isArray(runtime.actions?.() ?? [])).toBe(true);
        expect(Array.isArray(runtime.markers?.() ?? [])).toBe(true);
        runtime.destroy?.();
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 御膳房
// ---------------------------------------------------------------------------

describe('ch01-kitchen 数据包真实数据', () => {
  it('房间 / 地景 / 战斗与真值模块同源', () => {
    expect(KITCHEN_ROOM).toBe(KITCHEN_MAP_DEF.room);
    expect(KITCHEN_ROOM.size).toEqual([32, 64]);
    expect(KITCHEN_TILE_SIZE).toBe(96);
    expect(KITCHEN_GARDEN.tiles).toHaveLength(1);
    expect(KITCHEN_GARDEN.tiles[0]).toMatchObject({
      key: CH01_KITCHEN_ASSET_KEYS.map.kitchen,
      cols: 32,
      rows: 64,
      tileSize: 96,
    });
    expect(KITCHEN_GARDEN.overhead).toEqual([]);
    expect(KITCHEN_GARDEN.props).toEqual([]);
    expect(KITCHEN_GARDEN.water).toEqual([]);
    expect(KITCHEN_MAP_DEF.battles?.map((battle) => battle.battleId)).toEqual(['battle.ch01.kitchen']);
  });

  it('命名点位覆盖 spawn / gate / 交互点 / 躲藏点 / gateFront（世界坐标）', () => {
    expect(KITCHEN_POINTS.spawn).toEqual(tilePoint(KITCHEN_ROOM, KITCHEN_ROOM.spawn.at));
    expect(KITCHEN_POINTS.gate).toEqual(tilePoint(KITCHEN_ROOM, [15, 5]));
    expect(KITCHEN_POINTS.gateFront).toEqual(tilePoint(KITCHEN_ROOM, [15, 4]));
    expect(KITCHEN_POINTS.backdoor).toEqual(tilePoint(KITCHEN_ROOM, [10, 62]));
    expect(KITCHEN_POINTS['stove.tray']).toEqual(tilePoint(KITCHEN_ROOM, [11, 40]));
    for (const hide of KITCHEN_ROOM.hides ?? []) {
      expect(KITCHEN_POINTS[hide.id]).toEqual(tilePoint(KITCHEN_ROOM, hide.at));
    }
    for (const item of KITCHEN_ROOM.interactables) {
      expect(KITCHEN_POINTS[item.id]).toEqual(tilePoint(KITCHEN_ROOM, item.at));
    }
  });

  it('巡逻 EnemyUnitDef 与 room.patrols 一一对应（7 条）', () => {
    const patrols = KITCHEN_ROOM.patrols ?? [];
    expect(KITCHEN_PATROL_COUNT).toBe(patrols.length);
    expect(KITCHEN_PATROL_COUNT).toBe(9);
    expect(KITCHEN_ENEMIES.patrols.map((unit) => unit.id)).toEqual(patrols.map((patrol) => patrol.id));
    KITCHEN_ENEMIES.patrols.forEach((unit, index) => {
      const patrol = patrols[index]!;
      expect(unit.kind).toBe(patrol.kind);
      expect(unit.path).toEqual(patrol.path);
      expect(unit.speed).toBe(patrol.speed);
      expect(unit.pauseMs).toBe(patrol.pauseMs);
      expect(unit.scanDeg).toBe(patrol.scanDeg);
      expect(unit.vision).toEqual(patrol.vision);
      expect(unit.abilities?.some((ability) => ability.kind === 'disguise')).toBe(true);
    });
    expect(KITCHEN_ENEMIES.respawn?.defaultMs).toBe(0);
  });

  it('features 清单 / 配置与真实常量一致', () => {
    expect(KITCHEN_FEATURES.map((entry) => entry.feature)).toEqual([
      'garden',
      'enemies',
      'chests',
      'story-interact',
      'hide-spot',
      'follow-npc',
      'timed-response',
      'tutorial-steps',
    ]);
    const byId = Object.fromEntries(KITCHEN_FEATURES.map((entry) => [entry.feature, entry.config]));
    const chests = parseChestsConfig(byId.chests);
    expect(chests.store).toBe('flags');
    expect(chests.openRadius).toBe(120);
    expect(chests.chestIds).toEqual(KITCHEN_CHESTS.map((chest) => chest.id));
    expect(chests.chestIds).toHaveLength(15);

    const hide = parseHideSpotConfig(byId['hide-spot']);
    expect(hide.points.map((p) => p.id)).toEqual((KITCHEN_ROOM.hides ?? []).map((h) => h.id));
    expect(hide.points.find((p) => p.id === 'hide.hay')?.label).toBe(KITCHEN_HIDE_PROMPTS['hide.hay']);
    expect(hide.points.find((p) => p.id === 'hide.screen')?.label).toBe(KITCHEN_HIDE_PROMPTS['hide.screen']);

    const follow = parseFollowNpcConfig(byId['follow-npc']);
    expect(follow.actor).toBe('mai');
    expect(follow.path).toEqual(FOLLOW_PATH_TILES);
    expect(follow.stops.map((stop) => stop.id)).toEqual(FOLLOW_BEATS.map((beat) => beat.id));
    expect(follow.stops.map((stop) => stop.at)).toEqual(FOLLOW_BEATS.map((beat) => beat.at));

    const timed = parseTimedResponseConfig(byId['timed-response']);
    expect(timed.windowMs).toBe(FOLLOW_ANSWER_WINDOW_MS);
    expect(timed.maxSuspicion).toBe(3);
    expect(timed.words.length).toBe(3);

    const tutorial = parseTutorialStepsConfig(byId['tutorial-steps']);
    expect(tutorial.steps).toEqual([
      'kitchen.map',
      'kitchen.look',
      'kitchen.sneak',
      'kitchen.backstab',
      'kitchen.attack',
    ]);

    const storyInteract = parseStoryInteractConfig(byId['story-interact']);
    expect(storyInteract.points.map((p) => p.id)).toEqual(
      KITCHEN_ROOM.interactables.map((item) => item.id),
    );
    for (const point of storyInteract.points) {
      const id = point.id as keyof typeof KITCHEN_INTERACTABLE_PROMPTS;
      expect(point.label).toBe(KITCHEN_INTERACTABLE_PROMPTS[id]);
    }
    expect(storyInteract.points.find((p) => p.id === 'gate')?.script).toBe('gate');
    expect(storyInteract.points.find((p) => p.id === 'backdoor')?.script).toBe('backdoor');
    expect(storyInteract.points.find((p) => p.id === 'stove.tray')?.script).toBe('fetch-food');
  });

  it('剧本 scripts 来自 KITCHEN_NODES 与跟随/应答/看飞机真值', () => {
    expect(KITCHEN_STORY.scripts).toBeDefined();
    for (const node of Object.values(KITCHEN_NODES)) {
      const script = KITCHEN_STORY.scripts?.[node.id];
      expect(script, node.id).toBeDefined();
      expect(script?.beats).toHaveLength(node.lines.length);
      expect(beatLine(script?.beats[0])).toBe(node.lines[0]);
    }
    expect(KITCHEN_STORY.scripts?.['follow-start']?.beats.length).toBeGreaterThan(0);
    expect(KITCHEN_STORY.scripts?.['fetch-food']?.beats.length).toBeGreaterThan(0);
    expect(beatLine(KITCHEN_STORY.scripts?.['answer1-ask']?.beats[0])).toEqual(FOLLOW_BEATS[0]?.ask);
    expect(KITCHEN_STORY.scripts?.['answer1-reply']?.beats.length).toBeGreaterThan(0);
    expect(KITCHEN_STORY.scripts?.['answer1-timeout']?.beats.length).toBeGreaterThan(0);
    expect(KITCHEN_STORY.scripts?.['flight-arrive']?.beats.length).toBeGreaterThan(0);
    expect(KITCHEN_STORY.scripts?.['flight-kill']?.beats.length).toBeGreaterThan(0);

    const triggers = KITCHEN_STORY.triggers ?? [];
    expect(triggers.map((t) => t.id)).toContain('kitchen-intro');
    expect(triggers.map((t) => t.id)).toContain('kitchen-encounter');
    const intro = triggers.find((t) => t.id === 'kitchen-intro');
    expect(intro?.when).toEqual({ field: 'event', eq: 'kitchen-intro' });
    expect(intro?.do).toEqual({ type: 'play-script', script: 'intro' });
    const encounter = triggers.find((t) => t.id === 'kitchen-encounter');
    expect(encounter?.do).toMatchObject({ type: 'battle', battleId: 'battle.ch01.kitchen' });
    for (const trigger of triggers) {
      const actions = Array.isArray(trigger.do) ? trigger.do : [trigger.do];
      for (const action of actions) {
        if (action.type === 'play-script') {
          expect(KITCHEN_STORY.scripts?.[action.script], action.script).toBeDefined();
        }
      }
    }
  });

  it('引导阶段表（GuideDef）覆盖五幕 + 失败/通关，questId 唯一', () => {
    const ids = KITCHEN_GUIDE.stages.map((stage) => stage.id);
    expect(ids).toEqual([
      'postgame',
      'explore',
      'gate',
      'hide',
      'pair',
      'haystack-hide',
      'haystack-ambush',
      'return',
      'follow',
      'flight',
      'expelled',
      'failed',
      'done',
    ]);
    const questIds = KITCHEN_GUIDE.stages.map((stage) => stage.questId);
    expect(new Set(questIds).size).toBe(questIds.length);
    const byId = Object.fromEntries(KITCHEN_GUIDE.stages.map((stage) => [stage.id, stage]));
    expect(byId.explore?.objective).toBe(KITCHEN_OBJECTIVES.explore);
    expect(byId.explore?.questId).toBe(KITCHEN_QUEST_IDS.explore);
    expect(byId.explore?.questTitle).toBe(KITCHEN_QUESTS[KITCHEN_QUEST_IDS.explore].title);
    expect(byId.gate?.objective).toBe(KITCHEN_OBJECTIVES.gate);
    expect(byId.hide?.objective).toBe(KITCHEN_OBJECTIVES.hide);
    expect(byId['haystack-hide']?.objective).toBe(KITCHEN_OBJECTIVES.hideHay);
    expect(byId['haystack-ambush']?.objective).toBe(KITCHEN_OBJECTIVES.ambush);
    expect(byId.return?.objective).toBe(KITCHEN_OBJECTIVES.fetchFood);
    expect(byId.follow?.objective).toBe(KITCHEN_OBJECTIVES.followMai);
    expect(byId.flight?.objective).toBe(KITCHEN_OBJECTIVES.flight);
    expect(byId.done?.objective).toBe(KITCHEN_OBJECTIVES.postgame);
    expect(byId.pair?.target).toEqual({ actor: 'ken' });
    expect(byId.follow?.target).toEqual({ actor: 'mai' });
    expect(byId.flight?.target).toEqual({ point: 'gateFront' });
    expect(KITCHEN_GUIDE.fallbackObjective).toBe(KITCHEN_OBJECTIVES.explore);
  });

  it('状态字段表只声明真实落盘的 explored，边界与 EXPLORED_MAX 同源', () => {
    const fields = KITCHEN_STATE_SCHEMA.fields;
    expect(Object.keys(fields)).toEqual(['explored']);
    expect(fields.explored?.type).toBe('string[]');
    expect(fields.explored?.maxLength).toBe(KITCHEN_EXPLORED_MAX);
    expect(fields.explored?.default).toEqual([]);
    expect(KITCHEN_STATE_SCHEMA.maxExplored).toBe(KITCHEN_EXPLORED_MAX);
    const pattern = new RegExp(KITCHEN_STATE_SCHEMA.exploredKeyPattern ?? '');
    expect(pattern.test('6,55')).toBe(true);
    expect(pattern.test('31,63')).toBe(true);
    expect(pattern.test('06,5')).toBe(false);
    expect(pattern.test('32,64')).toBe(false);
    expect(pattern.test('31,64')).toBe(false);
    expect(pattern.test('32,5')).toBe(false);
    expect(KITCHEN_STATE_SCHEMA.chestIdPattern).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// 慈宁宫
// ---------------------------------------------------------------------------

describe('ch01-cining 数据包真实数据', () => {
  it('房间 / 门格 / 宝箱 / 战斗与真值模块同源', () => {
    expect(CINING_ROOM).toBe(CINING_MAP_DEF.room);
    expect(CINING_ROOM.size).toEqual([48, 72]);
    expect(CINING_TILE_SIZE).toBe(96);
    expect(CINING_CHESTS).toHaveLength(20);
    expect(CINING_CHESTS[0]?.id).toBe('ch01.cining.01');
    expect(CINING_MAP_DEF.battles?.map((battle) => battle.battleId)).toEqual(['battle.ch01.cining']);
  });

  it('命名点位覆盖 spawn / mirror / lock / 桥 / 出口 / 观景 / 桥前石堤', () => {
    expect(CINING_NAMED_POINTS.spawn).toEqual(tilePoint(CINING_ROOM, [24, 70]));
    expect(CINING_NAMED_POINTS.mirror).toEqual(tilePoint(CINING_ROOM, [12, 48]));
    expect(CINING_NAMED_POINTS.lock).toEqual(tilePoint(CINING_ROOM, [36, 48]));
    expect(CINING_NAMED_POINTS.exit).toEqual(tilePoint(CINING_ROOM, [28, 5]));
    expect(CINING_NAMED_POINTS.bridgeApproach).toEqual(tilePoint(CINING_ROOM, [24, 47]));
    expect(CINING_NAMED_POINTS.observeWest).toEqual(tilePoint(CINING_ROOM, CINING_OBSERVE_TILES.west));
    expect(CINING_NAMED_POINTS.observeEast).toEqual(tilePoint(CINING_ROOM, CINING_OBSERVE_TILES.east));
    expect(CINING_NAMED_POINTS.lions).toEqual(tilePoint(CINING_ROOM, [24, 23]));
  });

  it('地景来自 cining-map.gen（8 底图块 / overhead / 57 立物 / 水面 / 8 锦鲤 / 树冠 / 宫灯）', () => {
    expect(CINING_GARDEN.tiles).toHaveLength(8);
    expect(CINING_GARDEN.tiles[0]).toMatchObject({ key: 'img.map.ch01.cining.terrain0', cols: 24, rows: 18, tileSize: 96 });
    expect(CINING_GARDEN.tiles[7]).toMatchObject({ key: 'img.map.ch01.cining.terrain7' });
    expect(CINING_GARDEN.overhead).toHaveLength(CINING_MAP_OVERHEAD.length);
    expect(CINING_GARDEN.props).toHaveLength(CINING_MAP_STANDEES.length);
    expect(CINING_GARDEN.props.some((prop) => prop.kind === 'tree-bloom')).toBe(true);
    expect(CINING_GARDEN.props.some((prop) => prop.kind === 'tree-bare')).toBe(true);
    expect(CINING_GARDEN.water?.map((water) => water.rect)).toEqual([
      [16, 39, 22, 47],
      [21, 22, 27, 25],
      [26, 39, 32, 47],
    ]);
    expect(CINING_GARDEN.koi).toHaveLength(CINING_KOI_PLAN.length);
    expect(CINING_GARDEN.koi).toHaveLength(8);
    expect(CINING_GARDEN.koi?.every((koi) => koi.frames === 24 && koi.frameMs === 90 && koi.count === 1)).toBe(true);
    const canopyKinds = CINING_GARDEN.canopies?.map((canopy) => {
      const prop = CINING_GARDEN.props.find((item) => item.id === canopy.propId);
      return prop?.kind;
    });
    expect(canopyKinds).toEqual(['tree-bloom', 'tree-bare']);
    expect(CINING_GARDEN.canopies?.every((canopy) => canopy.tiles.length > 0)).toBe(true);
    expect(CINING_GARDEN.canopies?.every((canopy) => canopy.fadeAlpha === 0.4 && canopy.fadeInMs === 160 && canopy.fadeOutMs === 280)).toBe(true);
    const lanternProps = CINING_GARDEN.props.filter((prop) => prop.kind === 'lantern');
    expect(CINING_GARDEN.lanterns).toHaveLength(lanternProps.length);
    expect(CINING_GARDEN.lanterns?.every((lantern) => lantern.pulse === true)).toBe(true);
  });

  it('9 条巡逻转成 EnemyUnitDef：身份层与能力配置正确', () => {
    const patrols = CINING_ROOM.patrols ?? [];
    expect(CINING_PATROL_COUNT).toBe(9);
    expect(CINING_ENEMIES.patrols).toHaveLength(patrols.length);
    expect(CINING_ENEMIES.patrols.map((unit) => unit.id)).toEqual(patrols.map((patrol) => patrol.id));
    const flower = CINING_ENEMIES.patrols.find((unit) => unit.id === 'flower');
    expect(flower?.role).toBe('flower');
    expect(flower?.respawnMs).toBe(30000);
    expect(flower?.disguise?.durationMs).toBe(10000);
    const key = CINING_ENEMIES.patrols.find((unit) => unit.id === 'key');
    expect(key?.role).toBe('key');
    expect(CINING_ENEMIES.identity).toEqual({ flowerId: 'flower', keyId: 'key', keyDropPoint: 'keyFallback' });
    expect(CINING_ENEMIES.respawn).toEqual({ defaultMs: 30000, flowerMs: 30000 });
    expect(CINING_ENEMIES.disguises?.[0]).toMatchObject({ id: 'flower', durationMs: 10000 });
    const group = CINING_ENEMIES.battleGroups?.[0];
    expect(group?.battleId).toBe('battle.ch01.cining');
    expect(group?.unitIds).toHaveLength(9);
    expect(CINING_ENEMIES.abilities?.map((ability) => ability.kind)).toEqual([
      'disguise',
      'respawn',
      'flower-identity',
      'key-carrier',
      'echo',
    ]);
  });

  it('features 配置与机关真值一致（mirror/bell/bridge/exit/lion/waterway/chests）', () => {
    expect(CINING_FEATURES.map((entry) => entry.feature)).toEqual([
      'garden',
      'enemies',
      'chests',
      'mirror-door',
      'bell-door',
      'bridge-seat',
      'exit-gate',
      'lion-rotation',
      'lion-waterway',
      'story-interact',
    ]);
    const byId = Object.fromEntries(CINING_FEATURES.map((entry) => [entry.feature, entry.config]));
    const chests = parseChestsConfig(byId.chests);
    expect(chests.store).toBe('map-state');
    expect(chests.chestIds).toEqual(CINING_CHESTS.map((chest) => chest.id));
    expect(chests.chestIds).toHaveLength(20);

    const lion = parseFeatureDef('lion-rotation').parseConfig(byId['lion-rotation']) as Record<string, unknown>;
    expect(lion.count).toBe(CINING_LION_COUNT);
    expect(lion.initial).toEqual([...CINING_LION_INITIAL]);
    expect(lion.target).toEqual([...CINING_LION_TARGET]);
    expect(lion.presses).toEqual([...CINING_LION_PRESSES]);
    expect(lion.stateKey).toBe('lions');

    const waterway = parseFeatureDef('lion-waterway').parseConfig(byId['lion-waterway']) as Record<string, unknown>;
    expect(waterway.mode).toBe('ring');
    expect(waterway.lionCells).toEqual([
      [20, 19],
      [28, 19],
      [28, 27],
      [20, 27],
    ]);
    expect(Array.isArray(waterway.waterworks)).toBe(true);
    expect((waterway.waterworks as unknown[]).length).toBe(4);
    expect((byId['lion-waterway'] as { mode: string }).mode).toBe('ring');

    const mirror = parseFeatureDef('mirror-door').parseConfig(byId['mirror-door']) as Record<string, unknown>;
    expect(mirror).toMatchObject({
      actionId: 'mirror',
      label: CINING_PUZZLE_ACTION_LABELS.mirror,
      doorStateKey: 'westDoor',
      expectedIdentity: 'flower',
      radius: 150,
    });
    const bell = parseFeatureDef('bell-door').parseConfig(byId['bell-door']) as Record<string, unknown>;
    expect(bell).toMatchObject({ actionId: 'lock', doorStateKey: 'eastDoor', keyStateKey: 'hasKey', radius: 150 });
    const bridge = parseFeatureDef('bridge-seat').parseConfig(byId['bridge-seat']) as { seats: { id: string; raisedStateKey: string }[] };
    expect(bridge.seats.map((seat) => seat.id)).toEqual(['west', 'east']);
    expect(bridge.seats.map((seat) => seat.raisedStateKey)).toEqual(['westBridge', 'eastBridge']);
    const exit = parseFeatureDef('exit-gate').parseConfig(byId['exit-gate']) as Record<string, unknown>;
    expect(exit).toMatchObject({ actionId: 'exit', completedStateKey: 'completed', radius: 160 });

    const storyInteract = parseStoryInteractConfig(byId['story-interact']);
    expect(storyInteract.points.map((p) => p.id)).toEqual(['observe-west', 'observe-east']);
  });

  it('剧本：opening 28 拍 + 引导 17 段（含 cue/line 拍）', () => {
    expect(CINING_STORY.scripts?.['opening']?.beats.length).toBe(
      CINING_OPENING_BEATS.reduce((total, beat) => total + beat.cues.length + 1, 0),
    );
    for (const [key, lines] of Object.entries(CINING_GUIDE_SCRIPTS)) {
      const id = CINING_SCRIPT_ID_BY_KEY[key] ?? key;
      const script = CINING_STORY.scripts?.[id];
      expect(script, id).toBeDefined();
      expect(script?.beats).toHaveLength(lines.length);
      expect(beatLine(script?.beats[0])).toEqual(lines[0]);
    }
    const triggerIds = (CINING_STORY.triggers ?? []).map((trigger) => trigger.id);
    expect(triggerIds).toContain('cining-opening');
    expect(triggerIds).toContain('cining-g8');
    expect(triggerIds).toContain('cining-encounter');
    expect(triggerIds).toContain('cining-forward-block');
    const opening = CINING_STORY.triggers?.find((trigger) => trigger.id === 'cining-opening');
    expect(opening?.when).toEqual({ field: 'openingSeen', eq: false });
    expect(opening?.do).toEqual([
      { type: 'play-script', script: 'opening' },
      { type: 'set-state', key: 'openingSeen', value: true },
    ]);
    const encounter = CINING_STORY.triggers?.find((trigger) => trigger.id === 'cining-encounter');
    expect(encounter?.do).toMatchObject({ type: 'battle', battleId: 'battle.ch01.cining' });
    for (const trigger of CINING_STORY.triggers ?? []) {
      const actions = Array.isArray(trigger.do) ? trigger.do : [trigger.do];
      for (const action of actions) {
        if (action.type === 'play-script') {
          expect(CINING_STORY.scripts?.[action.script], action.script).toBeDefined();
        }
      }
    }
  });

  it('引导阶段严格对齐 ciningPuzzleStage 优先级 + g2go 前置阶段', () => {
    const ids = CINING_GUIDE.stages.map((stage) => stage.id);
    expect(ids).toEqual([
      'completed',
      'forward',
      'east-bridge',
      'west-door',
      'west-bridge',
      'east-door',
      'lions',
      'exit',
    ]);
    const questIds = CINING_GUIDE.stages.map((stage) => stage.questId);
    expect(new Set(questIds).size).toBe(questIds.length);
    const byId = Object.fromEntries(CINING_GUIDE.stages.map((stage) => [stage.id, stage]));
    expect(byId.completed?.objective).toBe(CINING_PUZZLE_OBJECTIVES.done);
    expect(byId.completed?.questTitle).toBe(CINING_QUEST_DEFS['q.cining.done'].title);
    expect(byId.forward?.objective).toBe(CINING_FORWARD_OBJECTIVE);
    expect(byId.forward?.target).toEqual({ point: 'bridgeApproach' });
    expect(byId['west-door']?.objective).toBe(CINING_PUZZLE_OBJECTIVES.westDoor);
    expect(byId['west-door']?.targetLabel).toBe(CINING_QUEST_DEFS['q.cining.westDoor'].targetLabel);
    expect(byId['east-bridge']?.when).toMatchObject({
      any: expect.arrayContaining([
        expect.objectContaining({ all: expect.arrayContaining([{ field: 'westDoor', eq: false }]) }),
      ]),
    });
    expect(byId.lions?.when).toMatchObject({
      all: expect.arrayContaining([{ computed: 'ciningLionsAligned', eq: false }]),
    });
    expect(byId.exit?.objective).toBe(CINING_PUZZLE_OBJECTIVES.exit);
    expect(CINING_GUIDE.completed).toEqual({ field: 'completed', eq: true });
  });

  it('状态字段表覆盖 CiningSnapshotV1 全部字段，默认值/边界与 cining-state 一致', () => {
    const fresh = newCiningSnapshot();
    const fields = CINING_STATE_SCHEMA.fields;
    for (const key of Object.keys(fresh)) {
      expect(fields[key], `缺字段 ${key}`).toBeDefined();
    }
    expect(fields.openingSeen?.default).toBe(fresh.openingSeen);
    expect(fields.westDoor?.default).toBe(fresh.westDoor);
    expect(fields.northOpen?.default).toBe(fresh.northOpen);
    expect(fields.hasKey?.default).toBe(fresh.hasKey);
    expect(fields.lions).toMatchObject({
      type: 'number[]',
      default: [...CINING_LION_INITIAL],
      min: 0,
      max: 3,
      maxLength: CINING_LION_COUNT,
    });
    expect(fields.flowerRespawnMs).toMatchObject({ type: 'number', default: -1, min: -1, max: 30000 });
    expect(fields.keyDrop).toMatchObject({ type: 'point', nullable: true, default: null });
    expect(fields.guidesSeen?.enum).toEqual([...CINING_GUIDE_IDS]);
    expect(fields.guidesSeen?.maxLength).toBe(CINING_GUIDE_IDS.length);
    expect(fields.cleared?.default).toEqual([]);
    expect(fields.chests?.default).toEqual([]);
    expect(fields.explored?.maxLength).toBe(4096);
    expect(CINING_STATE_SCHEMA.maxExplored).toBe(4096);
    expect(CINING_STATE_SCHEMA.maxCleared).toBe(64);
    expect(CINING_STATE_SCHEMA.maxChests).toBe(32);
    expect(CINING_STATE_SCHEMA.chestIdPattern).toBe(CINING_CHEST_ID_PATTERN.source);
    const pattern = new RegExp(CINING_STATE_SCHEMA.chestIdPattern ?? '');
    expect(pattern.test('ch01.cining.01')).toBe(true);
    expect(pattern.test('ch01.cining.20')).toBe(true);
    expect(pattern.test('ch01.cining.21')).toBe(false);
    expect(new RegExp(CINING_STATE_SCHEMA.exploredKeyPattern ?? '').test('24,70')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 坤宁宫
// ---------------------------------------------------------------------------

describe('ch01-kunning 数据包真实数据', () => {
  it('房间 / 门格 / 宝箱 / 三场战斗与真值模块同源', () => {
    expect(KUNNING_MAP_DEF.room.id).toBe(KUNNING_ROOM.id);
    expect(KUNNING_MAP_DEF.room.spawn).toEqual(KUNNING_ROOM.spawn);
    expect(KUNNING_ROOM.size).toEqual([64, 88]);
    expect(KUNNING_TILE_SIZE).toBe(96);
    expect(KUNNING_CHESTS).toHaveLength(22);
    expect(KUNNING_CHESTS[0]?.id).toBe('ch01.kunning.01');
    expect(KUNNING_MAP_DEF.battles?.map((battle) => battle.battleId)).toEqual([
      'battle.ch01.kunning',
      'battle.ch01.kunning.gate',
      'battle.ch01.kunning.boss',
    ]);
  });

  it('命名点位覆盖 spawn / 四狮 / 内门 / 偏门 / 偷听 / 废谕堆 / 回慈宁 / 默认伪装格 / 废稿', () => {
    expect(KUNNING_NAMED_POINTS.spawn).toEqual(tilePoint(KUNNING_ROOM, [32, 84]));
    expect(KUNNING_NAMED_POINTS.ciningReturn).toEqual(tilePoint(KUNNING_ROOM, [32, 86]));
    expect(KUNNING_NAMED_POINTS.frontPoolCenter).toEqual(tilePoint(KUNNING_ROOM, [32, 44]));
    expect(KUNNING_NAMED_POINTS.innerGate).toEqual(tilePoint(KUNNING_ROOM, [32, 22]));
    expect(KUNNING_NAMED_POINTS.yangxinGate).toEqual(tilePoint(KUNNING_ROOM, [56, 20]));
    expect(KUNNING_NAMED_POINTS.eavesdrop).toEqual(tilePoint(KUNNING_ROOM, [12, 51]));
    expect(KUNNING_NAMED_POINTS.wastePile).toEqual(tilePoint(KUNNING_ROOM, [56, 47]));
    expect(KUNNING_NAMED_POINTS.southWestSafe).toEqual(tilePoint(KUNNING_ROOM, [10, 80]));
    expect(KUNNING_NAMED_POINTS.bossDefeatRespawn).toEqual(tilePoint(KUNNING_ROOM, [32, 50]));
    expect(KUNNING_NAMED_POINTS.yangxinDisguise).toEqual(
      tilePoint(KUNNING_ROOM, KUNNING_GUIDE_DEFAULT_DISGUISE_TILE),
    );
    expect(KUNNING_NAMED_POINTS.paperPileWaste).toEqual(tilePoint(KUNNING_ROOM, [55, 47]));
    expect(KUNNING_NAMED_POINTS.draft1).toEqual(tilePoint(KUNNING_ROOM, [47, 41]));
    expect(KUNNING_NAMED_POINTS.draft5).toEqual(tilePoint(KUNNING_ROOM, [55, 56]));
    expect(KUNNING_NAMED_POINTS.lionNorthWest).toEqual(tilePoint(KUNNING_ROOM, [29, 37]));
    expect(KUNNING_NAMED_POINTS.lionSouthWest).toEqual(tilePoint(KUNNING_ROOM, [29, 51]));
  });

  it('地景来自 kunning-map.gen（20 底图 / overhead / 147 立物 / 两池 / 锦鲤 / 莲 / 宫灯 / 海棠树冠）', () => {
    expect(KUNNING_GARDEN.tiles).toHaveLength(KUNNING_MAP_BLOCKS.length);
    expect(KUNNING_GARDEN.overhead).toHaveLength(KUNNING_MAP_OVERHEAD.length);
    expect(KUNNING_GARDEN.props).toHaveLength(KUNNING_MAP_STANDEES.length);
    // 2026-12-31 美术修改轮批次 C：72 → 75；2027-01-01 两宫补景轮：75 → 147（花坛加密 56 株 + 补空立物 + 5 种新立物），gen.ts 已随 compose 重烘。
    expect(KUNNING_GARDEN.props).toHaveLength(147);
    expect(KUNNING_GARDEN.props.filter((prop) => prop.kind === 'lantern').length).toBeGreaterThan(0);
    expect(KUNNING_GARDEN.water?.map((water) => water.rect)).toEqual([
      [27, 39, 30, 49],
      [34, 39, 37, 49],
    ]);
    expect(KUNNING_GARDEN.koi).toHaveLength(2);
    expect(KUNNING_GARDEN.koi?.every((koi) => koi.count === 4 && koi.frames === 24 && koi.frameMs === 90)).toBe(true);
    expect(KUNNING_GARDEN.koi?.map((koi) => koi.rect)).toEqual(
      KUNNING_LOTUS_POND_TILE_RECTS.map((pond) => [pond.minCol, pond.minRow, pond.maxCol, pond.maxRow]),
    );
    expect(KUNNING_GARDEN.lotus).toHaveLength(2);
    expect(KUNNING_GARDEN.lotus?.every((lotus) => lotus.count === 6)).toBe(true);
    expect(KUNNING_GARDEN.lotus?.every((lotus) => lotus.sizeRange?.[0] === 80 && lotus.sizeRange?.[1] === 125)).toBe(true);
    const bloomCount = KUNNING_MAP_STANDEES.filter((standee) => standee.name === 'tree-bloom').length;
    expect(KUNNING_GARDEN.canopies).toHaveLength(bloomCount);
    for (const canopy of KUNNING_GARDEN.canopies ?? []) {
      const prop = KUNNING_GARDEN.props.find((item) => item.id === canopy.propId);
      expect(prop?.kind).toBe('tree-bloom');
      expect(canopy.tiles.length).toBeGreaterThan(0);
    }
    const lanternCount = KUNNING_MAP_STANDEES.filter((standee) => standee.name === 'lantern').length;
    expect(KUNNING_GARDEN.lanterns).toHaveLength(lanternCount);
    expect(KUNNING_GARDEN.lanterns?.every((lantern) => lantern.pulse === true && lantern.peakAlpha === 0.26)).toBe(true);
  });

  it('13 条巡逻 + 2 名剧情哨兵转成 EnemyUnitDef：让路 / 重刷 / 伪装正确', () => {
    const patrols = KUNNING_ROOM.patrols ?? [];
    expect(KUNNING_PATROL_COUNT).toBe(13);
    expect(KUNNING_PATROL_COUNT).toBe(patrols.length);
    expect(KUNNING_STORY_GUARD_COUNT).toBe(2);
    expect(KUNNING_ENEMIES.patrols).toHaveLength(15);
    expect(KUNNING_ENEMIES.patrols.slice(0, 13).map((unit) => unit.id)).toEqual(patrols.map((patrol) => patrol.id));
    const story = KUNNING_ENEMIES.patrols.slice(13);
    expect(story.map((unit) => unit.id)).toEqual(['yangxin.guard.0', 'yangxin.guard.1']);
    expect(story.map((unit) => unit.facing)).toEqual(['right', 'left']);
    expect(story.every((unit) => unit.role === 'story' && unit.speed === 0)).toBe(true);
    expect(KUNNING_ENEMIES.patrols.every((unit) => unit.yieldTo?.includes('jiangfei'))).toBe(true);
    expect(KUNNING_ENEMIES.respawn?.defaultMs).toBe(KUNNING_RESPAWN_MS);
    expect(KUNNING_ENEMIES.respawn?.defaultMs).toBe(30000);
    expect(KUNNING_ENEMIES.disguises?.[0]?.durationMs).toBe(10000);
    expect(KUNNING_ENEMIES.battleGroups?.map((group) => group.battleId)).toEqual([
      'battle.ch01.kunning',
      'battle.ch01.kunning.gate',
    ]);
    expect(KUNNING_YIELD_NOTICE).toBe(KUNNING_NOTICES.jiangfeiYield);
  });

  it('features 配置与机关真值一致（lion-rotation / lion-waterway / palace-gate / barrier / exit-gate / chests）', () => {
    expect(KUNNING_FEATURES.map((entry) => entry.feature)).toEqual([
      'garden',
      'enemies',
      'chests',
      'lion-rotation',
      'lion-waterway',
      'palace-gate',
      'barrier',
      'exit-gate',
      'story-interact',
    ]);
    const byId = Object.fromEntries(KUNNING_FEATURES.map((entry) => [entry.feature, entry.config]));
    const chests = parseChestsConfig(byId.chests);
    expect(chests.store).toBe('map-state');
    expect(chests.chestIds).toEqual(KUNNING_CHESTS.map((chest) => chest.id));
    expect(chests.chestIds).toHaveLength(22);

    const lion = parseFeatureDef('lion-rotation').parseConfig(byId['lion-rotation']) as Record<string, unknown>;
    expect(lion).toMatchObject({
      count: KUNNING_LION_COUNT,
      initial: [...KUNNING_LION_INITIAL],
      target: [...KUNNING_LION_TARGET],
      presses: [...KUNNING_LION_PRESSES],
      stateKey: 'lions',
      unlockedField: 'edictClue',
      actionLabel: KUNNING_ACTIONS.rotateLion,
    });

    const waterway = parseFeatureDef('lion-waterway').parseConfig(byId['lion-waterway']) as Record<string, unknown>;
    expect(waterway.mode).toBe('direct');
    expect(waterway.tileSize).toBe(96);
    expect(waterway.lionCells).toEqual([
      [29, 37],
      [35, 37],
      [35, 51],
      [29, 51],
    ]);
    expect(waterway.target).toEqual([...KUNNING_LION_TARGET]);

    const gate = parseFeatureDef('palace-gate').parseConfig(byId['palace-gate']) as unknown;
    expect(gate).toEqual(KUNNING_PALACE_GATE_CONFIG);
    expect(KUNNING_PALACE_GATE_CONFIG_MIRROR).toEqual(KUNNING_PALACE_GATE_CONFIG);

    const barrier = parseFeatureDef('barrier').parseConfig(byId.barrier) as Record<string, unknown>;
    expect(barrier).toMatchObject({
      membraneY: 23 * 96,
      gateX: tilePoint(KUNNING_ROOM, [32, 22]).x,
      bandHalfWidthPx: 2.6 * 96,
      gapPx: 36,
    });

    const exit = parseFeatureDef('exit-gate').parseConfig(byId['exit-gate']) as Record<string, unknown>;
    expect(exit).toMatchObject({
      actionId: 'exit',
      label: KUNNING_ACTIONS.viewExit,
      completedStateKey: 'completed',
      radius: 2.4 * 96,
    });

    const storyInteract = parseStoryInteractConfig(byId['story-interact']);
    expect(storyInteract.points.map((p) => p.id)).toEqual([
      'waste',
      'draft.1',
      'draft.2',
      'draft.3',
      'draft.4',
      'draft.5',
      'inner-gate',
      'yangxin-gate',
      'cining-return',
    ]);
    expect(storyInteract.points.find((p) => p.id === 'waste')).toMatchObject({
      point: 'paperPileWaste',
      label: KUNNING_ACTIONS.readMainEdict,
      script: 'edict-pile',
      once: true,
    });
    expect(storyInteract.points.find((p) => p.id === 'draft.3')).toMatchObject({
      point: 'draft3',
      label: KUNNING_ACTIONS.readDraft,
      script: 'draft-3',
    });
  });

  it('剧本：16 段主剧本逐拍转换 + 5 废稿 + 3 顺序提示；trigger 与 script 全部对得上', () => {
    expect(KUNNING_SCRIPT_IDS).toHaveLength(16);
    for (const sourceId of KUNNING_SCRIPT_IDS) {
      const id = KUNNING_SCRIPT_ID_BY_SOURCE[sourceId] ?? sourceId;
      const script = KUNNING_STORY.scripts?.[id];
      expect(script, id).toBeDefined();
      expect(script?.beats).toHaveLength(KUNNING_SCRIPT[sourceId].beats.length);
    }
    // 台词拍保 line；画面拍保 cue。
    const openingScript = KUNNING_STORY.scripts?.opening;
    const openingBeats = KUNNING_SCRIPT.opening.beats;
    openingScript?.beats.forEach((beat, index) => {
      const source = openingBeats[index]!;
      if (source.line !== undefined) expect(beatLine(beat)).toEqual(source.line);
      else expect(beatCue(beat)).toBe(source.cue);
    });
    expect(KUNNING_DRAFT_DIALOGUES).toHaveLength(5);
    for (let index = 0; index < 5; index += 1) {
      const script = KUNNING_STORY.scripts?.[`draft-${index + 1}`];
      expect(script?.beats).toHaveLength(KUNNING_DRAFT_DIALOGUES[index]!.length);
      expect(beatLine(script?.beats[0])).toEqual(KUNNING_DRAFT_DIALOGUES[index]![0]);
    }
    // 顺序软闸（三句超前提示）已整体删除，不再有 sequence-* 剧本。
    expect(KUNNING_STORY.scripts?.['sequence-inner-before-gate']).toBeUndefined();
    expect(KUNNING_STORY.scripts?.['sequence-eavesdrop-before-breakout']).toBeUndefined();
    expect(KUNNING_STORY.scripts?.['sequence-eavesdrop-before-barrier']).toBeUndefined();

    const triggers = KUNNING_STORY.triggers ?? [];
    const triggerIds = triggers.map((trigger) => trigger.id);
    expect(triggerIds).toContain('kunning-opening');
    expect(triggerIds).toContain('kunning-eavesdrop');
    expect(triggerIds).toContain('kunning-clue-found');
    expect(triggerIds).toContain('kunning-boss-finish');
    expect(triggerIds).toContain('kunning-boss-battle');
    const opening = triggers.find((trigger) => trigger.id === 'kunning-opening');
    expect(opening?.when).toEqual({ field: 'openingSeen', eq: false });
    expect(opening?.do).toEqual([
      { type: 'play-script', script: 'opening' },
      { type: 'set-state', key: 'openingSeen', value: true },
    ]);
    const eavesdrop = triggers.find((trigger) => trigger.id === 'kunning-eavesdrop');
    expect(eavesdrop?.do).toEqual([
      { type: 'play-script', script: 'eavesdrop' },
      { type: 'set-state', key: 'eavesdropSeen', value: true },
    ]);
    const clue = triggers.find((trigger) => trigger.id === 'kunning-clue-found');
    expect(clue?.do).toEqual([
      { type: 'play-script', script: 'clue-found' },
      { type: 'set-state', key: 'edictClue', value: true },
    ]);
    const bossBattle = triggers.find((trigger) => trigger.id === 'kunning-boss-battle');
    expect(bossBattle?.do).toMatchObject({ type: 'battle', battleId: 'battle.ch01.kunning.boss' });
    for (const trigger of triggers) {
      const actions = Array.isArray(trigger.do) ? trigger.do : [trigger.do];
      for (const action of actions) {
        if (action.type === 'play-script') {
          expect(KUNNING_STORY.scripts?.[action.script], action.script).toBeDefined();
        }
        if (action.type === 'battle') {
          expect(KUNNING_MAP_DEF.battles?.map((battle) => battle.battleId)).toContain(action.battleId);
        }
      }
    }
  });

  it('引导阶段表由 KUNNING_GUIDE_STAGES 直接转换（目标点位全部声明，aligned → computed）', () => {
    expect(KUNNING_GUIDE.stages).toHaveLength(KUNNING_GUIDE_STAGES.length);
    expect(KUNNING_GUIDE.stages.map((stage) => stage.id)).toEqual(KUNNING_GUIDE_STAGES.map((stage) => stage.id));
    expect(KUNNING_GUIDE.stages).toHaveLength(11);
    const questIds = KUNNING_GUIDE.stages.map((stage) => stage.questId);
    expect(new Set(questIds).size).toBe(questIds.length);
    const serialized = JSON.stringify(KUNNING_GUIDE.stages);
    expect(serialized).not.toContain('"field":"aligned"');
    const faceBoss = KUNNING_GUIDE.stages.find((stage) => stage.id === 'face-boss');
    expect(JSON.stringify(faceBoss?.when)).toContain('"computed":"lionsAligned"');
    const completed = KUNNING_GUIDE.stages.find((stage) => stage.id === 'completed');
    expect(completed?.objective).toBe(KUNNING_OBJECTIVES.done);
    expect(completed?.target).toEqual({ point: 'yangxinGate' });
    const borrow = KUNNING_GUIDE.stages.find((stage) => stage.id === 'borrow-disguise');
    expect(borrow?.target).toEqual({ point: 'yangxinDisguise' });
    for (const stage of KUNNING_GUIDE.stages) {
      const target = stage.target;
      expect(target && 'point' in target ? target.point in (KUNNING_MAP_DEF.points ?? {}) : true).toBe(true);
      expect(stage.objective.length).toBeGreaterThan(0);
      expect(stage.questTitle.length).toBeGreaterThan(0);
      expect(stage.targetLabel.length).toBeGreaterThan(0);
    }
    expect(KUNNING_GUIDE.fallbackObjective).toBe(KUNNING_OBJECTIVES.findClue);
    expect(KUNNING_GUIDE.completed).toEqual({ field: 'completed', eq: true });
  });

  it('状态字段表覆盖 KunningSnapshotV1 全部字段，默认值/边界与 kunning-state 一致', () => {
    const fresh = newKunningSnapshot();
    const fields = KUNNING_STATE_SCHEMA.fields;
    for (const key of Object.keys(fresh)) {
      expect(fields[key], `缺字段 ${key}`).toBeDefined();
    }
    expect(fields.openingSeen?.default).toBe(fresh.openingSeen);
    expect(fields.edictClue?.default).toBe(fresh.edictClue);
    expect(fields.lions).toMatchObject({
      type: 'number[]',
      default: [...KUNNING_LION_INITIAL],
      min: 0,
      max: 3,
      maxLength: KUNNING_LION_COUNT,
    });
    expect(fields.lions?.default).toEqual([1, 0, 3, 2]);
    expect(fields.puzzleRuleVersion).toMatchObject({
      type: 'number',
      default: KUNNING_PUZZLE_RULE_VERSION,
      min: 1,
      max: 2,
    });
    expect(fields.draftsRead?.enum).toEqual(['draft.1', 'draft.2', 'draft.3', 'draft.4', 'draft.5']);
    expect(fields.draftsRead?.maxLength).toBe(5);
    expect(fields.respawnMs?.type).toBe('record');
    expect(fields.respawnMs?.default).toEqual({});
    expect(fields.cleared?.default).toEqual([]);
    expect(fields.chests?.default).toEqual([]);
    expect(fields.explored?.maxLength).toBe(4096);
    expect(KUNNING_STATE_SCHEMA.maxExplored).toBe(4096);
    expect(KUNNING_STATE_SCHEMA.maxCleared).toBe(64);
    expect(KUNNING_STATE_SCHEMA.maxChests).toBe(32);
    expect(KUNNING_STATE_SCHEMA.chestIdPattern).toBe(KUNNING_CHEST_ID_PATTERN.source);
    const pattern = new RegExp(KUNNING_STATE_SCHEMA.chestIdPattern ?? '');
    expect(pattern.test('ch01.kunning.01')).toBe(true);
    expect(pattern.test('ch01.kunning.22')).toBe(true);
    expect(pattern.test('ch01.kunning.23')).toBe(false);
    expect(new RegExp(KUNNING_STATE_SCHEMA.exploredKeyPattern ?? '').test('32,84')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 内置 feature 目录（builtin.ts）
// ---------------------------------------------------------------------------

describe('builtin 能力目录', () => {
  it('聚合 9 个机关（含 palace-gate）+ garden/enemies/chests/story-interact + 御膳房四能力', () => {
    const ids = [...BUILTIN_FEATURE_IDS];
    for (const puzzle of PUZZLE_FEATURES) {
      expect(ids, `缺少机关 ${puzzle.id}`).toContain(puzzle.id);
    }
    for (const id of [
      'lion-rotation',
      'lion-waterway',
      'palace-gate',
      'barrier',
      'bridge-seat',
      'mirror-door',
      'key-door',
      'bell-door',
      'exit-gate',
      'garden',
      'enemies',
      'chests',
      'story-interact',
      'hide-spot',
      'follow-npc',
      'timed-response',
      'tutorial-steps',
      'scrutiny-patrol',
      'story-sequence',
    ]) {
      expect(ids).toContain(id);
      expect(BUILTIN_FEATURE_BY_ID[id]).toBeDefined();
      expect(getFeature(id)).toBe(BUILTIN_FEATURE_BY_ID[id]);
    }
    expect(new Set(ids).size).toBe(BUILTIN_FEATURES.length);
    expect(BUILTIN_FEATURES).toHaveLength(19);
    for (const feature of BUILTIN_FEATURES) {
      expect(typeof feature.parseConfig).toBe('function');
      expect(typeof feature.create).toBe('function');
      expect(feature.id.length).toBeGreaterThan(0);
    }
  });

  it('palace-gate 壳的配置解析与 puzzles/palace-gate 真值同口径', () => {
    const real = PUZZLE_FEATURES.find((feature) => feature.id === 'palace-gate');
    expect(real).toBeDefined();
    const shell = BUILTIN_FEATURE_BY_ID['palace-gate']!;
    const sample = {
      textureKey: 'test.gate.leaf',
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
    };
    expect(shell.parseConfig(sample)).toEqual(real!.parseConfig(sample));
    for (const bad of [
      null,
      {},
      { ...sample, textureKey: '' },
      { ...sample, textureWidth: 0 },
      { ...sample, knobs: { u: 0.5, v: 0.5 } },
      { ...sample, openMinScale: 2 },
      { ...sample, kinds: {} },
      { ...sample, kinds: { inner: { netWidth: -1, leafHeight: 10 } } },
    ]) {
      expect(() => shell.parseConfig(bad)).toThrow();
      expect(() => real!.parseConfig(bad)).toThrow();
    }
  });

  it('garden / enemies / chests / story-interact / hide-spot / follow-npc / timed-response / tutorial-steps 的 parseConfig 校验与归一', () => {
    expect(parseGardenConfig({})).toEqual({
      renderer: 'field-garden',
      fogReveal: true,
      treeOcclusion: true,
      ambientFx: true,
    });
    expect(parseGardenConfig({ renderer: 'static' })).toEqual({
      renderer: 'static',
      fogReveal: true,
      treeOcclusion: false,
      ambientFx: false,
    });
    expect(() => parseGardenConfig(null)).toThrow();
    expect(() => parseGardenConfig({ renderer: 'x' })).toThrow();
    expect(() => parseGardenConfig({ fogReveal: 'yes' })).toThrow();

    expect(parseEnemiesConfig({})).toEqual({
      handler: 'field-enemies',
      defaultRespawnMs: 30000,
      storyGuards: false,
      flowerIdentity: false,
      keyCarrier: false,
      echo: false,
    });
    expect(parseEnemiesConfig({ defaultRespawnMs: 0, flowerRespawnMs: 30000, disguiseMs: 10000, yieldWhen: 'jiangfeiForm', storyGuards: true })).toMatchObject({
      defaultRespawnMs: 0,
      flowerRespawnMs: 30000,
      disguiseMs: 10000,
      yieldWhen: 'jiangfeiForm',
      storyGuards: true,
    });
    expect(() => parseEnemiesConfig({ defaultRespawnMs: -1 })).toThrow();
    expect(() => parseEnemiesConfig({ yieldWhen: '' })).toThrow();

    expect(parseChestsConfig({ openRadius: 150 })).toEqual({
      handler: 'field-chests',
      openRadius: 150,
      store: 'map-state',
    });
    expect(() => parseChestsConfig({ openRadius: 0 })).toThrow();
    expect(() => parseChestsConfig({ store: 'disk' })).toThrow();
    expect(() => parseChestsConfig({ chestIds: ['a', 'a'] })).toThrow(/重复/);
    expect(() => parseChestsConfig({ chestIds: [] })).toThrow();

    expect(parseStoryInteractConfig({ points: [] })).toEqual({ points: [] });
    expect(() => parseStoryInteractConfig({ points: [{ id: 'a', label: '互动' }] })).toThrow(/point 或 tile/);
    expect(() => parseStoryInteractConfig({ points: [{ id: 'a', label: '互动', tile: [1, 2] }, { id: 'a', label: '重复', tile: [2, 3] }] })).toThrow(/重复/);
    expect(() => parseStoryInteractConfig({ points: [{ id: 'a', label: '互动', tile: [1, 2], kind: 'x' }] })).toThrow();

    expect(() => parseHideSpotConfig({ points: [{ id: 'h', tile: [1, 2], kind: 'bush' }] })).toThrow();
    expect(parseHideSpotConfig({ points: [{ id: 'h', tile: [1, 2], kind: 'hay' }] }).points[0]).toMatchObject({
      label: '躲藏',
      peek: false,
      enterMs: 0,
      exitMs: 0,
      scriptedSearch: false,
    });

    expect(() =>
      parseFollowNpcConfig({ actor: 'a', path: [[1, 2]], stops: [] }),
    ).toThrow(/lostTiles/);
    expect(
      parseFollowNpcConfig({
        actor: 'mai',
        path: [[1, 2]],
        stops: [],
        lostTiles: 4.5,
        lostMs: 2000,
        aheadTiles: 1.5,
        aheadMs: 1200,
        armTiles: 4,
        disguiseMs: 60000,
        suspicionMax: 3,
      }),
    ).toMatchObject({ actor: 'mai', suspicionMax: 3 });
    expect(() =>
      parseFollowNpcConfig({
        actor: 'mai',
        path: [],
        stops: [],
        lostTiles: 4.5,
        lostMs: 2000,
        aheadTiles: 1.5,
        aheadMs: 1200,
        armTiles: 4,
        disguiseMs: 60000,
        suspicionMax: 3,
      }),
    ).toThrow();

    expect(parseTimedResponseConfig({ windowMs: 2500, maxSuspicion: 3, words: ['嗯'] })).toMatchObject({
      windowMs: 2500,
      maxSuspicion: 3,
      words: ['嗯'],
    });
    expect(() => parseTimedResponseConfig({ windowMs: 0, maxSuspicion: 1, words: ['嗯'] })).toThrow();
    expect(() => parseTimedResponseConfig({ windowMs: 1, maxSuspicion: 1, words: [] })).toThrow();

    expect(parseTutorialStepsConfig({ steps: ['a', 'b'] })).toEqual({ steps: ['a', 'b'] });
    expect(() => parseTutorialStepsConfig({ steps: ['a', 'a'] })).toThrow(/重复/);
    expect(() => parseTutorialStepsConfig({ steps: [] })).toThrow();
  });

  it('create 壳返回最小 runtime；story-interact 动作能播剧本且 once 只播一次', () => {
    const feature = parseFeatureDef('story-interact');
    const config = parseStoryInteractConfig({
      points: [
        { id: 'gate', point: 'gate', label: '查看传膳门', script: 'gate', once: true },
        { id: 'plain', tile: [1, 2], label: '看看' },
      ],
    });
    const { ctx, store, scripts } = makeCtx(KITCHEN_MAP_DEF);
    const runtime = feature.create(ctx, config);
    const markers = runtime.markers?.() ?? [];
    expect(markers.map((marker) => marker.id)).toEqual(['story-interact.gate.marker']);
    expect(markers[0]?.kind).toBe('point');
    expect(markers[0]?.target).toBe('gate');

    const actions = runtime.actions?.() ?? [];
    expect(actions.map((action) => action.id)).toEqual(['story-interact.gate', 'story-interact.plain']);
    expect(actions[0]?.at).toEqual(KITCHEN_POINTS.gate);
    expect(actions[0]?.available).toBe(true);
    actions[0]!.invoke();
    expect(scripts).toEqual(['gate']);
    actions[0]!.invoke();
    expect(scripts).toEqual(['gate']);
    expect(store.get('story-interact.gate.done')).toBe(true);
    actions[1]!.invoke();
    expect(scripts).toEqual(['gate']);

    expect(runtime.debug?.()).toMatchObject({ feature: 'story-interact', mapId: 'kitchen', points: 2 });
    runtime.destroy?.();
    expect(runtime.actions?.() ?? []).toEqual([]);
    expect(runtime.markers?.() ?? []).toEqual([]);
  });

  it('hide-spot 壳的 invoke 写 hidden 状态与 flag；marker 跟随 marker 格', () => {
    const feature = parseFeatureDef('hide-spot');
    const config = parseHideSpotConfig({
      points: [
        { id: 'hide.cabinet', tile: [26, 45], marker: [27, 45], kind: 'cabinet', label: '躲进橱柜' },
      ],
    });
    const { ctx, store, flags } = makeCtx(KITCHEN_MAP_DEF);
    const runtime = feature.create(ctx, config);
    const markers = runtime.markers?.() ?? [];
    expect(markers[0]).toMatchObject({ kind: 'area', rect: [27, 45, 27, 45], label: '躲进橱柜' });
    const action = runtime.actions?.()[0];
    expect(action).toMatchObject({ id: 'hide-spot.hide.cabinet', tile: [26, 45] });
    action?.invoke();
    expect(store.get('hidden')).toBe('hide.cabinet');
    expect(flags.hidden).toBe('hide.cabinet');
  });

  it('内置注册幂等：ensureBuiltins 可重复调用；reset 恢复内置三图与内置能力', () => {
    const featureCount = listFeatures().length;
    ensureBuiltins();
    ensureBuiltins();
    expect(listFeatures()).toHaveLength(featureCount);
    expect(MAP_REGISTRY.size).toBe(4);

    expect(() => registerFeature(parseFeatureDef('tutorial-steps'))).toThrow(/重复/);
    expect(() => registerMap(KITCHEN_MAP_DEF)).toThrow(/重复/);

    registerFeature({
      id: 'temp-test-feature',
      parseConfig: (raw) => raw,
      create: () => ({}),
    });
    const custom: ExploreMapDef = { ...KITCHEN_MAP_DEF, id: 'temp-test-map' };
    registerMap(custom);
    expect(getMap('temp-test-map')).toBe(custom);
    expect(getFeature('temp-test-feature')).toBeDefined();

    expect(unregisterFeature('temp-test-feature')).toBe(true);
    expect(unregisterMap('temp-test-map')).toBe(true);
    expect(getFeature('temp-test-feature')).toBeUndefined();
    expect(getMap('temp-test-map')).toBeUndefined();

    // 已有内置能力被测试删掉后，reset 要还原。
    expect(unregisterFeature('tutorial-steps')).toBe(true);
    resetExploreRegistry();
    expect(getFeature('tutorial-steps')).toBeDefined();
    expect(listFeatures().map((feature) => feature.id)).toEqual([...BUILTIN_FEATURE_IDS]);
    expect(listMaps().map((def) => def.id)).toEqual(['kitchen', 'cining', 'kunning', 'yangxin']);
  });

  it('三个实现文件里没有 Phaser 运行时依赖（builtin / registry / maps 可纯 Node import）', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const files = [
      'src/explore/registry.ts',
      'src/explore/features/builtin.ts',
      'src/maps/index.ts',
    ];
    for (const file of files) {
      const source = fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');
      expect(source).not.toMatch(/^\s*import\s+(?!type\b).*from\s+['"]phaser['"]/m);
      expect(source).not.toMatch(/from\s+['"][^'"]*features\/puzzles['"]/);
    }
    // registry 加载时内置能力全部入目录。
    for (const id of BUILTIN_FEATURE_IDS) {
      expect(FEATURE_CATALOG.has(id)).toBe(true);
    }
  });
});
