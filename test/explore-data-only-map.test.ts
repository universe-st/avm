/**
 * Phase 4 · 数据驱动模板地图测试（Node 环境，纯逻辑层）。
 *
 * 边界说明（不写假通过）：
 * - 本文件运行在 vitest 的 node 环境；真正的 Phaser 场景需要 DOM / canvas / WebGL 与
 *   MVVM 运行时，无法在 node 里实例化 `DataMapScene`。因此这里断言的是**装配所依赖的
 *   全部纯逻辑**：模板数据包注册与 `validateExploreMapDef`、状态 schema 的 sanitize /
 *   读 / 写 / carry 往返、宝箱 open 成功与重复不可开、房间 + 巡逻派生与 `PatrolUnit`
 *   真实移动 / 警觉、视野几何、区域地图规格与出口标记、剧本 beat 拆解、触发器
 *   once 持久化、引导阶段/任务解析、注册 feature 的 `create`/`actions` 真实调用。
 * - 「真 `DataMapScene` 在浏览器里跑起来（移动 / 开箱 / 巡逻 / 对话 / 区域地图 / 出口 /
 *   存读档）」的断言在 `tools/explore-template-smoke.mjs`（Playwright/Chromium，缺依赖会
 *   明确报错退出，不静默跳过），由 `pnpm explore:template:smoke` 运行。
 * - 护栏：`DataMapScene` / `data-map-model` 源码不得出现任何具体地图名或模板专属分支；
 *   模板目录只能是纯数据（无 class/function、无 Phaser/场景 import）。
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SCENE_KEYS } from '../src/app/scene-keys';
import { CH01_KITCHEN_ASSET_KEYS } from '../src/assets/keys';
import { facingWedgeRad } from '../src/explore/area-map-spec';
import {
  buildDataMapAreaMapSpec,
  buildDataMapFieldGardenDef,
  buildDataMapRoom,
  buildDataMapTriggerContext,
  createDataMapStateModel,
  DATA_MAP_AREA_TILE,
  dataMapAreaMapSignature,
  dataMapChestConfig,
  dataMapConditionContext,
  dataMapFeatureConfig,
  dataMapGuideStages,
  dataMapLeadingCues,
  dataMapObjective,
  dataMapPatrolDefs,
  dataMapPointTile,
  dataMapQuestViews,
  dataMapScript,
  dataMapScriptLines,
  dataMapTerrainBlocks,
  dataMapTileWorld,
  dataMapTriggerFlagKey,
  dataMapWorldTile,
  isCueBeat,
  isLineBeat,
  isWaitBeat,
  markDataMapTriggerPersisted,
  readDataMapField,
  resolveDataMapGuide,
  syncDataMapTriggerFired,
  writeDataMapField,
} from '../src/explore/data-map-model';
import {
  getFeature,
  getMap,
  registerMap,
  resetExploreRegistry,
  unregisterMap,
} from '../src/explore/registry';
import { TriggerEngine } from '../src/explore/triggers';
import type { ExploreMapDef, FeatureContext, TriggerActionDef, TriggerRuleDef } from '../src/explore/types';
import { validateExploreMapDef } from '../src/explore/validate-map-def';
import { PatrolUnit } from '../src/map/core/patrol';
import { validateRoom } from '../src/map/core/room';
import { facingToRadians, tileKey, visibleTiles } from '../src/map/core/vision';
import type { Facing, RoomDef } from '../src/map/types';
import {
  TEMPLATE_CHEST_ID,
  TEMPLATE_MAP_DEF,
  TEMPLATE_MAP_ID,
  TEMPLATE_POINTS,
  TEMPLATE_TILE_SIZE,
} from '../src/maps/_template';
import { previewRun } from '../src/rpg/run-state';

const ROOT = resolve(process.cwd());

function freshRun() {
  return previewRun();
}

function makeFallbackRoom(): RoomDef {
  return buildDataMapRoom(TEMPLATE_MAP_DEF);
}

beforeEach(() => {
  registerMap(TEMPLATE_MAP_DEF);
});

afterEach(() => {
  unregisterMap(TEMPLATE_MAP_ID);
  resetExploreRegistry();
});

describe('模板数据包：注册与校验', () => {
  it('注册进 MAP_REGISTRY 后可按 id 取回，validateExploreMapDef 零错误通过', () => {
    expect(getMap(TEMPLATE_MAP_ID)).toBe(TEMPLATE_MAP_DEF);
    const result = validateExploreMapDef(TEMPLATE_MAP_DEF);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(TEMPLATE_MAP_DEF.sceneKey).toBe(SCENE_KEYS.exploreTemplate);
  });

  it('所有 feature 引用都在 FEATURE_CATALOG 注册且配置可 parse', () => {
    for (const entry of TEMPLATE_MAP_DEF.features) {
      const feature = getFeature(entry.feature);
      expect(feature, `未注册的 feature: ${entry.feature}`).toBeDefined();
      expect(() => feature?.parseConfig(entry.config)).not.toThrow();
    }
    expect(dataMapFeatureConfig(TEMPLATE_MAP_DEF, 'chests')).not.toBeNull();
    expect(dataMapFeatureConfig(TEMPLATE_MAP_DEF, 'exit-gate')).not.toBeNull();
  });
});

describe('状态 schema：通用 sanitize / 读 / 写 / carry 往返', () => {
  it('fresh 快照用 schema 默认值 + 通用字段兜底', () => {
    const model = createDataMapStateModel(TEMPLATE_MAP_DEF);
    const fresh = model.fresh();
    expect(fresh).toEqual({
      explored: [],
      cleared: [],
      respawnMs: {},
      flags: {},
      chests: [],
      openingSeen: false,
      completed: false,
    });
  });

  it('sanitize 按白名单丢弃脏数据并夹紧字段', () => {
    const model = createDataMapStateModel(TEMPLATE_MAP_DEF);
    const clean = model.sanitize({
      explored: ['1,2', 'bad tile', '1,2', 3, '3,2'],
      cleared: ['patrol.template', 'bad id!', 'patrol.template'],
      respawnMs: { 'patrol.template': 5000, 'not-cleared': 3000 },
      chests: [TEMPLATE_CHEST_ID, 'unexpected.chest', TEMPLATE_CHEST_ID, 'template.BAD'],
      flags: { 'story-interact.notice.done': true, count: 2, text: 'ok', nested: { a: 1 } },
      openingSeen: 'yes',
      completed: true,
      injected: 'drop-me',
    });
    expect(clean.explored).toEqual(['1,2', '3,2']);
    expect(clean.cleared).toEqual(['patrol.template']);
    expect(clean.respawnMs).toEqual({ 'patrol.template': 5000 });
    expect(clean.chests).toEqual([TEMPLATE_CHEST_ID]);
    expect(clean.flags).toEqual({
      'story-interact.notice.done': true,
      count: 2,
      text: 'ok',
    });
    expect(clean.openingSeen).toBe(false);
    expect(clean.completed).toBe(true);
    expect('injected' in clean).toBe(false);
  });

  it('writeState / readState 往返走 run.maps[mapId]，且不可变不污染原周目', () => {
    const model = createDataMapStateModel(TEMPLATE_MAP_DEF);
    const run0 = freshRun();
    const state = model.readState(run0);
    expect(state.openingSeen).toBe(false);
    expect(state.completed).toBe(false);
    expect(state.explored).toEqual([]);

    const written = model.writeState(run0, {
      ...state,
      explored: ['1,2', '2,2'],
      openingSeen: true,
      completed: true,
      flags: { 'trigger.template-opening': true },
    });
    expect(written).not.toBe(run0);
    expect(run0.maps?.[TEMPLATE_MAP_ID]).toBeUndefined();
    expect(written.maps?.[TEMPLATE_MAP_ID]).toMatchObject({
      explored: ['1,2', '2,2'],
      openingSeen: true,
      completed: true,
      chests: [],
    });

    const back = model.readState(written);
    expect(back.openingSeen).toBe(true);
    expect(back.completed).toBe(true);
    expect(back.explored).toEqual(['1,2', '2,2']);
    expect(back.flags).toEqual({ 'trigger.template-opening': true });
    expect('chests' in back).toBe(false);

    const carry = model.accessors.makeCarry(written);
    expect(carry.maps[TEMPLATE_MAP_ID]).toMatchObject({ completed: true });
    const carried = model.accessors.readCarry(carry);
    expect(carried?.completed).toBe(true);
    expect(carried?.explored).toEqual(['1,2', '2,2']);
    expect(model.accessors.readCarry({ maps: 'bad' })).toBeNull();
    expect(model.accessors.readCarry(null)).toBeNull();
  });

  it('setExplored 走通用白名单（去重/非法键丢弃）', () => {
    const model = createDataMapStateModel(TEMPLATE_MAP_DEF);
    const state = model.readState(freshRun());
    model.setExplored(state, ['2,2', '1,7', '2,2', 'oops', '1,7']);
    expect(state.explored).toEqual(['2,2', '1,7']);
  });

  it('字段读写口径：已声明字段写顶层；点号 key / 未声明 key 落 flags 桶', () => {
    const model = createDataMapStateModel(TEMPLATE_MAP_DEF);
    const state = model.readState(freshRun());
    writeDataMapField(state, 'completed', true);
    writeDataMapField(state, 'flags.table', 'open');
    writeDataMapField(state, 'story-interact.notice.done', true);
    expect(state.completed).toBe(true);
    expect(state.flags.table).toBe('open');
    expect(state.flags['story-interact.notice.done']).toBe(true);
    expect(readDataMapField(state, 'completed')).toBe(true);
    expect(readDataMapField(state, 'flags.table')).toBe('open');
    expect(readDataMapField(state, 'story-interact.notice.done')).toBe(true);
    expect(readDataMapField(state, 'never-set')).toBeUndefined();
  });
});

describe('宝箱：数据包配置 → openFieldChest 真实开箱', () => {
  it('配置从 chests feature 读出位置/碎屑/标签与交互半径', () => {
    const config = dataMapChestConfig(TEMPLATE_MAP_DEF);
    expect(config.openRadius).toBe(120);
    expect(config.declaredIds).toEqual([TEMPLATE_CHEST_ID]);
    expect(config.chests).toEqual([
      { id: TEMPLATE_CHEST_ID, at: [3, 2], chips: 7, label: '模板宝箱' },
    ]);
  });

  it('首次 open 成功并写 run.maps[mapId].chests；重复开 / 未知 id 不可开且不改周目', () => {
    const model = createDataMapStateModel(TEMPLATE_MAP_DEF);
    const chests = dataMapChestConfig(TEMPLATE_MAP_DEF).chests;
    const runA = freshRun();

    const first = model.openChest(runA, TEMPLATE_CHEST_ID, chests);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(model.accessors.chestOpened(first.run, TEMPLATE_CHEST_ID)).toBe(true);
    expect(model.openedChestIds(first.run)).toEqual([TEMPLATE_CHEST_ID]);
    const snapshot = first.run.maps?.[TEMPLATE_MAP_ID] as { chests?: string[] };
    expect(snapshot.chests).toEqual([TEMPLATE_CHEST_ID]);
    expect(model.accessors.chestOpened(runA, TEMPLATE_CHEST_ID)).toBe(false);

    const duplicate = model.openChest(first.run, TEMPLATE_CHEST_ID, chests);
    expect(duplicate.ok).toBe(false);
    if (duplicate.ok) return;
    expect(duplicate.message).toBe('宝箱不可开启');

    const unknown = model.openChest(runA, 'template.missing', chests);
    expect(unknown.ok).toBe(false);
    expect(model.openedChestIds(runA)).toEqual([]);

    // 之后写状态（探索/剧情字段）必须保留已开箱记录
    const stateAfter = model.readState(first.run);
    const saved = model.writeState(first.run, { ...stateAfter, explored: ['3,2'], openingSeen: true });
    const savedSnap = saved.maps?.[TEMPLATE_MAP_ID] as { chests?: string[]; explored?: string[] };
    expect(savedSnap.chests).toEqual([TEMPLATE_CHEST_ID]);
    expect(savedSnap.explored).toEqual(['3,2']);
    expect(model.accessors.chestOpened(saved, TEMPLATE_CHEST_ID)).toBe(true);
  });
});

describe('房间 / 巡逻 / 视野：房间从数据派生，PatrolUnit 真实移动与警觉', () => {
  it('buildDataMapRoom 把 enemies.patrols 挂进 RoomDef，且 validateRoom 通过', () => {
    const room = makeFallbackRoom();
    expect(room.patrols).toHaveLength(1);
    expect(room.patrols?.[0]).toMatchObject({
      id: 'patrol.template',
      kind: 'phantom',
      path: [[6, 3], [8, 3], [8, 5], [6, 5]],
      speed: 60,
    });
    expect(room.patrols?.[0]?.vision).toEqual({ fovDeg: 80, rangeTiles: 3.5 });
    expect(validateRoom(room)).toEqual([]);
    expect(dataMapPatrolDefs(TEMPLATE_MAP_DEF)).toEqual(room.patrols);
    expect(room.spawn.at).toEqual([1, 7]);
  });

  it('PatrolUnit 沿数据路径真的走起来（位置变化 + 航点推进）', () => {
    const room = makeFallbackRoom();
    const patrol = room.patrols?.[0];
    expect(patrol).toBeDefined();
    if (!patrol) return;
    const unit = new PatrolUnit(room, patrol);
    const start = { ...unit.position };
    const player = TEMPLATE_POINTS.notice;
    for (let i = 0; i < 20; i += 1) {
      unit.update({ dtMs: 100, player, playerVisible: false, playerPosture: 1 });
    }
    const moved = Math.hypot(unit.position.x - start.x, unit.position.y - start.y);
    expect(moved).toBeGreaterThan(10);
    expect(unit.waypoint).toBeGreaterThan(0);
  });

  it('PatrolUnit 在可见暴露时累积 alert，且视野几何来自房间 + 数据配置', () => {
    const room = makeFallbackRoom();
    const patrol = room.patrols?.[0];
    expect(patrol).toBeDefined();
    if (!patrol) return;
    const watcher = new PatrolUnit(room, patrol);
    watcher.update({
      dtMs: 500,
      player: watcher.position,
      playerVisible: true,
      playerPosture: 1,
    });
    expect(watcher.alert).toBeGreaterThan(0);

    const origin = dataMapTileWorld(room, 1, 7);
    const vision = visibleTiles(room, origin, facingToRadians('up'), {
      fovDeg: patrol.vision.fovDeg,
      range: patrol.vision.rangeTiles * room.tileSize,
      ambientRange: 0,
    });
    expect(vision.tiles.has(tileKey(1, 4))).toBe(true);
    expect(vision.tiles.has(tileKey(3, 5))).toBe(false);
  });

  it('命名点位 → tile 转换与 worldToTile 同口径', () => {
    const room = makeFallbackRoom();
    expect(dataMapPointTile(TEMPLATE_MAP_DEF, room, 'notice')).toEqual([1, 1]);
    expect(dataMapPointTile(TEMPLATE_MAP_DEF, room, 'chest')).toEqual([3, 2]);
    expect(dataMapPointTile(TEMPLATE_MAP_DEF, room, 'exit')).toEqual([10, 1]);
    expect(dataMapPointTile(TEMPLATE_MAP_DEF, room, 'exitArrival')).toEqual([9, 2]);
    expect(dataMapPointTile(TEMPLATE_MAP_DEF, room, 'missing')).toBeNull();
    expect(dataMapWorldTile(room, TEMPLATE_POINTS.chest)).toEqual([3, 2]);
    expect(TEMPLATE_POINTS.chest).toEqual({
      x: 3 * TEMPLATE_TILE_SIZE + TEMPLATE_TILE_SIZE / 2,
      y: 2 * TEMPLATE_TILE_SIZE + TEMPLATE_TILE_SIZE / 2,
    });
  });
});

describe('剧本 / 触发器：beat 拆解与 once 持久化', () => {
  it('模板剧本只含 line 拍；dataMapScriptLines 返回全部台词；缺失剧本返回 null', () => {
    const intro = dataMapScript(TEMPLATE_MAP_DEF, 'intro');
    expect(intro).not.toBeNull();
    if (intro) {
      expect(intro.beats.every(isLineBeat)).toBe(true);
      expect(intro.beats.some(isCueBeat)).toBe(false);
      expect(intro.beats.some(isWaitBeat)).toBe(false);
      expect(dataMapScriptLines(intro).map((line) => line.text)).toEqual([
        '模板地图：一间房、一只宝箱、一段巡逻、一段剧本、一个出口。',
        '这里的每个元素都来自数据包；场景、控制器与 HUD 没有为它写一行代码。',
      ]);
      expect(dataMapLeadingCues(intro)).toEqual([]);
    }
    expect(dataMapScript(TEMPLATE_MAP_DEF, 'notice')).not.toBeNull();
    expect(dataMapScript(TEMPLATE_MAP_DEF, 'exit')).not.toBeNull();
    for (const script of Object.values(TEMPLATE_MAP_DEF.story.scripts)) {
      expect(script.beats.every(isLineBeat)).toBe(true);
    }
    expect(dataMapScript(TEMPLATE_MAP_DEF, 'missing')).toBeNull();
  });

  it('触发器：openingSeen=false 命中开场规则，once 写 flags 后读档不重播', () => {
    const model = createDataMapStateModel(TEMPLATE_MAP_DEF);
    const state = model.readState(freshRun());
    const rules = TEMPLATE_MAP_DEF.story.triggers;
    const real = new TriggerEngine();
    const ctx = buildDataMapTriggerContext({
      state,
      worldFree: true,
      dialogue: false,
      modalOpen: false,
      nowMs: 1000,
      computed: {},
    });
    const opening = real.next(rules, ctx, 1000);
    expect(opening?.id).toBe('template-opening');
    if (!opening) return;
    const actions: TriggerActionDef[] = [];
    real.fire([opening], ctx, 1000, (_rule, action) => actions.push(action));
    expect(actions[0]).toEqual({ type: 'play-script', script: 'intro' });
    expect(actions[1]).toEqual({ type: 'set-state', key: 'openingSeen', value: true });

    markDataMapTriggerPersisted(state, opening.id);
    expect(state.flags[dataMapTriggerFlagKey('template-opening')]).toBe(true);

    const reloaded = new TriggerEngine();
    syncDataMapTriggerFired(reloaded, TEMPLATE_MAP_DEF, state);
    const reloadCtx = buildDataMapTriggerContext({
      state,
      worldFree: true,
      dialogue: false,
      modalOpen: false,
      nowMs: 2000,
      computed: {},
    });
    expect(reloaded.next(rules, reloadCtx, 2000)).toBeNull();
  });

  it('触发器：completed=true 时命中出口规则（剧本 + 传送 + 提示）', () => {
    const model = createDataMapStateModel(TEMPLATE_MAP_DEF);
    const state = model.readState(freshRun());
    state.completed = true;
    state.flags[dataMapTriggerFlagKey('template-opening')] = true;
    const rules: readonly TriggerRuleDef[] = TEMPLATE_MAP_DEF.story.triggers;
    const engine = new TriggerEngine();
    syncDataMapTriggerFired(engine, TEMPLATE_MAP_DEF, state);
    const ctx = buildDataMapTriggerContext({
      state,
      worldFree: true,
      dialogue: false,
      modalOpen: false,
      nowMs: 3000,
      computed: {},
    });
    const exitRule = engine.next(rules, ctx, 3000);
    expect(exitRule?.id).toBe('template-exit');
    if (!exitRule) return;
    const actions: TriggerActionDef[] = [];
    engine.fire([exitRule], ctx, 3000, (_rule, action) => actions.push(action));
    expect(actions).toEqual([
      { type: 'play-script', script: 'exit' },
      { type: 'teleport', point: 'exitArrival' },
      { type: 'notify', text: '你穿过了出口。' },
    ]);
  });
});

describe('引导 / 任务：阶段表与命名点位解析', () => {
  it('阶段目标点从 def.points 解析到格坐标；HUD 目标与任务状态随 completed 切换', () => {
    const model = createDataMapStateModel(TEMPLATE_MAP_DEF);
    const room = makeFallbackRoom();
    const state = model.readState(freshRun());
    const stages = dataMapGuideStages(TEMPLATE_MAP_DEF, room);
    expect(stages.map((stage) => stage.id)).toEqual(['find-exit', 'exit-done']);
    expect(stages[0]?.targetPoint).toEqual([3, 2]);
    expect(stages[1]?.targetPoint).toEqual([10, 1]);

    const ctx = dataMapConditionContext(state, { chestsOpened: 0 });
    const resolved = resolveDataMapGuide(TEMPLATE_MAP_DEF, room, ctx);
    expect(resolved.stage?.key).toBe('find-exit');
    expect(resolved.index).toBe(0);
    expect(dataMapObjective(TEMPLATE_MAP_DEF, room, ctx)).toBe('模板目标：打开宝箱，再找到出口');
    const activeQuests = dataMapQuestViews(TEMPLATE_MAP_DEF, room, ctx);
    expect(activeQuests.map((quest) => ({ id: quest.id, status: quest.status }))).toEqual([
      { id: 'q.template.find-exit', status: 'active' },
    ]);
    expect(activeQuests[0]?.target).toEqual({ x: 336, y: 240 });
    expect(activeQuests[0]?.targetLabel).toBe('宝箱');

    const doneState = { ...state, completed: true };
    const doneCtx = dataMapConditionContext(doneState, {});
    expect(dataMapObjective(TEMPLATE_MAP_DEF, room, doneCtx)).toBe('模板目标：出口已激活');
    expect(resolveDataMapGuide(TEMPLATE_MAP_DEF, room, doneCtx).stage?.key).toBe('exit-done');
    const doneQuests = dataMapQuestViews(TEMPLATE_MAP_DEF, room, doneCtx);
    expect(doneQuests.map((quest) => ({ id: quest.id, status: quest.status }))).toEqual([
      { id: 'q.template.find-exit', status: 'done' },
      { id: 'q.template.exit-done', status: 'active' },
    ]);
  });
});

describe('区域地图：地形块 + 出口标记 + 玩家坐标', () => {
  it('由数据生成 AreaMapDrawSpec；出口只在探索后出现，completed 后变 open', () => {
    const model = createDataMapStateModel(TEMPLATE_MAP_DEF);
    const room = makeFallbackRoom();
    expect(dataMapTerrainBlocks(TEMPLATE_MAP_DEF, room)).toEqual([
      { key: CH01_KITCHEN_ASSET_KEYS.map.kitchen, col: 0, row: 0, cols: 12, rows: 9 },
    ]);
    expect(buildDataMapFieldGardenDef(TEMPLATE_MAP_DEF, room).terrain.blocks).toEqual([
      { key: CH01_KITCHEN_ASSET_KEYS.map.kitchen, col: 0, row: 0, cols: 12, rows: 9 },
    ]);

    const state = model.readState(freshRun());
    const explored = new Set([tileKey(1, 7), tileKey(3, 2), tileKey(10, 1)]);
    const view = {
      def: TEMPLATE_MAP_DEF,
      room,
      explored,
      state,
      player: { x: 144, y: 720 },
      facing: 'up' as Facing,
    };
    const spec = buildDataMapAreaMapSpec(view);
    expect(spec.tile).toBe(DATA_MAP_AREA_TILE);
    expect(spec.room).toBe(room);
    expect(spec.terrain.blocks).toEqual([
      { key: CH01_KITCHEN_ASSET_KEYS.map.kitchen, col: 0, row: 0, cols: 12, rows: 9 },
    ]);
    expect(spec.markers).toEqual([{ kind: 'exit', col: 10, row: 1, open: false }]);
    expect(spec.player).toEqual({ x: 144, y: 720 });
    expect(spec.facingRad).toBe(facingWedgeRad('up'));

    const unlockedState = { ...state, completed: true };
    const unlockedSpec = buildDataMapAreaMapSpec({ ...view, state: unlockedState });
    expect(unlockedSpec.markers?.find((marker) => marker.kind === 'exit')?.open).toBe(true);
    expect(dataMapAreaMapSignature({ ...view, state: unlockedState })).not.toBe(
      dataMapAreaMapSignature(view),
    );

    const hiddenSpec = buildDataMapAreaMapSpec({
      ...view,
      explored: new Set([tileKey(1, 7)]),
    });
    expect(hiddenSpec.markers).toEqual([]);
  });
});

describe('注册 feature 的真实 runtime（story-interact / exit-gate）', () => {
  function contextFor(
    state: ReturnType<ReturnType<typeof createDataMapStateModel>['readState']>,
    world: Partial<FeatureContext['world']>,
  ): FeatureContext {
    return {
      mapId: TEMPLATE_MAP_ID,
      sceneKey: TEMPLATE_MAP_DEF.sceneKey,
      state: {
        get: (key) => readDataMapField(state, key),
        set: (key, value) => writeDataMapField(state, key, value),
        has: (key) => readDataMapField(state, key) !== undefined,
      },
      points: TEMPLATE_MAP_DEF.points ?? {},
      actors: {},
      world: {
        playScript: () => {},
        notify: () => {},
        requestBattle: () => {},
        teleport: () => {},
        setFlag: () => {},
        ...world,
      },
    };
  }

  it('story-interact 动作由配置生成，invoke → playScript(告示剧本) 并按 once 只触发一次', () => {
    const model = createDataMapStateModel(TEMPLATE_MAP_DEF);
    const state = model.readState(freshRun());
    const entry = TEMPLATE_MAP_DEF.features.find((item) => item.feature === 'story-interact');
    expect(entry).toBeDefined();
    const feature = getFeature('story-interact');
    expect(feature).toBeDefined();
    if (!entry || !feature) return;
    const played: string[] = [];
    const runtime = feature.create(
      contextFor(state, { playScript: (scriptId) => played.push(scriptId) }),
      feature.parseConfig(entry.config),
    );
    const actions = runtime.actions?.() ?? [];
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({
      id: 'story-interact.notice',
      label: '查看告示',
      point: 'notice',
      at: TEMPLATE_POINTS.notice,
      radius: 140,
    });
    expect(actions[0]?.available).toBe(true);
    actions[0]?.invoke();
    expect(played).toEqual(['notice']);
    expect(state.flags['story-interact.notice.done']).toBe(true);
    actions[0]?.invoke();
    expect(played).toEqual(['notice']);
    runtime.destroy?.();
  });

  it('exit-gate 动作由配置生成，invoke 幂等置 completed 并同步 setFlag', () => {
    const model = createDataMapStateModel(TEMPLATE_MAP_DEF);
    const state = model.readState(freshRun());
    const entry = TEMPLATE_MAP_DEF.features.find((item) => item.feature === 'exit-gate');
    expect(entry).toBeDefined();
    const feature = getFeature('exit-gate');
    expect(feature).toBeDefined();
    if (!entry || !feature) return;
    const flags: Record<string, unknown> = {};
    const runtime = feature.create(
      contextFor(state, {
        setFlag: (key, value) => {
          flags[key] = value;
        },
      }),
      feature.parseConfig(entry.config),
    );
    const actions = runtime.actions?.() ?? [];
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({
      id: 'exit',
      label: '穿过出口',
      point: 'exit',
      radius: 140,
    });
    expect(state.completed).toBe(false);
    actions[0]?.invoke();
    expect(state.completed).toBe(true);
    expect(flags.completed).toBe(true);
    actions[0]?.invoke();
    expect(state.completed).toBe(true);
    expect(Object.keys(flags)).toEqual(['completed']);
    runtime.destroy?.();
  });
});

describe('护栏：数据驱动场景不含地图分支，模板目录是纯数据', () => {
  it('DataMapScene / data-map-model 源码不出现具体地图名 / 模板专属分支', () => {
    for (const relative of ['src/explore/data-map-scene.ts', 'src/explore/data-map-model.ts']) {
      const source = readFileSync(resolve(ROOT, relative), 'utf8');
      expect(source, `${relative} 出现了具体地图名`).not.toMatch(/kunning|cining|kitchen/i);
      expect(source, `${relative} 出现模板专属分支`).not.toMatch(/template/);
      expect(source, `${relative} 按 mapId/sceneKey 写死字符串分支`).not.toMatch(
        /(?:mapId|sceneKey)\s*===\s*['"]/,
      );
      expect(source, `${relative} import 了具体地图数据包或场景`).not.toMatch(
        /from\s+['"](?:\.\.\/)+(?:maps|scenes)\//,
      );
    }
  });

  it('模板数据包目录只有纯数据（无 controller/scene/hud 逻辑文件、无 Phaser import）', () => {
    const dir = resolve(ROOT, 'src/maps/_template');
    const files = readdirSync(dir).filter((name) => name.endsWith('.ts')).sort();
    expect(files).toEqual(['index.ts']);
    const source = readFileSync(join(dir, 'index.ts'), 'utf8');
    const imports = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)]
      .map((match) => match[1])
      .sort();
    expect(imports).toEqual([
      '../../app/scene-keys',
      '../../assets/keys',
      '../../explore/types',
    ]);
    expect(source).not.toMatch(/\bclass\b|\bfunction\b/);
    expect(source).not.toMatch(/phaser/i);
    expect(source).not.toMatch(/from\s+['"][^'"]*Hud|Controller|Scene['"]/);
  });

  it('模板数据包所有硬编码内容都可从常量核对（防悄悄加逻辑）', () => {
    const def: ExploreMapDef = TEMPLATE_MAP_DEF;
    expect(def.room.size).toEqual([12, 9]);
    expect(def.enemies.patrols).toHaveLength(1);
    expect(def.story.scripts.intro?.beats).toHaveLength(2);
    expect(def.story.scripts.exit?.beats).toHaveLength(1);
    expect(def.guide.stages).toHaveLength(2);
    expect(def.features.map((entry) => entry.feature)).toEqual([
      'garden',
      'enemies',
      'chests',
      'story-interact',
      'exit-gate',
    ]);
  });
});
