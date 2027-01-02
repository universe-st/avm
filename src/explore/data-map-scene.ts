/**
 * 数据驱动探索场景（`DataMapScene`）。
 *
 * 继承通用 `ExploreScene`：移动 / 视野 / 潜行 / 对话面板 / HUD / 菜单 / 区域地图控制器 /
 * 存读档 / 驱逐 / 调试钩子全部沿用基类；本类只做「按 `ExploreMapDef` 装配」：
 * - 状态：`createDataMapStateModel()`（schema 白名单 + `run.maps[mapId]`）；
 * - 房间 / 巡逻：`buildDataMapRoom()` 把 `def.enemies.patrols` 挂进 RoomDef；
 * - 表现/交互：`FieldGarden`（地形块）、`FieldEnemies`（巡逻/视野/警觉/遭遇请求）、
 *   `FieldChests`（map-state 宝箱）；其余逻辑全部来自 `def.features` 里注册的 feature runtime；
 * - 叙事：`def.story.scripts` 的台词拍走基类 `startDialogue()`，`def.story.triggers` 走
 *   `TriggerEngine`；`def.guide.stages` 驱动 HUD 目标 / 任务快照；`exit-gate` 与
 *   `teleport` 动作驱动出口/传送。
 *
 * 约定：**不出现任何具体地图 id / 名称分支**；新地图差异只能来自数据包。
 * 尚未映射进本类的数据包字段：garden 的 overhead/props/water/koi/canopies/lotus/lanterns、
 * 敌人 disguise/respawn/story-guards/yield 等高级能力、`ending-card` 触发动作、战斗场景入口
 * （`enterBattleScene` 在未注入模块解析器时明确报错，不静默吞掉）。
 */
import type { ModalHandle } from '@phaser-mvvm/phaser';
import { playClock } from '../app/play-time';
import { saveProgress } from '../app/progress';
import { createSaveData, type SaveModule, type SaveSlotId } from '../app/save/schema';
import { writeSlot, type SaveWriteResult } from '../app/save/save-store';
import { resolvePlayerRestore } from '../app/save/restore-plan';
import { controlSettings, settings, type ControlSettings } from '../app/settings';
import { CH01_ASSET_KEYS } from '../assets/keys';
import { audioDirector } from '../audio/audio-director';
import { tileCenter, worldToTile } from '../map/core/room';
import { facingToRadians } from '../map/core/vision';
import { PLAYER_FOOT } from '../map/player-foot';
import type { Facing, FootBox, MapPoint, RoomDef } from '../map/types';
import { openConfirmModal } from '../ui/explore-modals';
import { buildExploreHud, exploreSlots } from '../ui/explore-hud';
import { captureExploreEntryAnchor } from '../world/explore-entry-anchor';
import { flashCut, worldBurst, worldRing } from './cues';
import {
  assertDataMapChestBinding,
  buildDataMapAreaMapSpec,
  buildDataMapFieldGardenDef,
  buildDataMapRoom,
  buildDataMapTriggerContext,
  createDataMapStateModel,
  dataMapAreaMapSignature,
  dataMapChestConfig,
  dataMapConditionContext,
  dataMapEnemyBattleId,
  dataMapFeatureConfig,
  dataMapLeadingCues,
  dataMapObjective,
  dataMapPointTile,
  dataMapQuestViews,
  dataMapScript,
  dataMapScriptProblem,
  dataMapScriptLines,
  dataMapTileWorld,
  dispatchDataMapTrigger,
  readDataMapField,
  sampleDataMapMovement,
  syncDataMapTriggerFired,
  writeDataMapField,
  type DataMapAreaMapView,
  type DataMapChestConfig,
  type DataMapChestDef,
  type DataMapSnapshot,
  type DataMapState,
  type DataMapStateModel,
} from './data-map-model';
import { ExploreScene } from './explore-scene';
import { FieldChests } from './features/chests/field-chests';
import { FieldEnemies, type FieldEnemiesConfig } from './features/enemies/field-enemies';
import type {
  FieldEnemiesContext,
  FieldEnemiesState,
} from './features/enemies/types';
import { FieldGarden, type FieldGardenContext } from './features/garden';
import { getFeature } from './registry';
import {
  ACTION_REACH,
  REENTRY_GRACE_MS,
  type ExploreActionEntry,
  type ExploreActionSlots,
  type ExploreContextBase,
  type ExploreEnemyHudView,
  type ExploreLookController,
  type ExploreLookSide,
  type ExploreMovementSample,
  type ExploreSaveSlotPayload,
  type PickedExploreAction,
} from './scene-types';
import { tileKey } from './state';
import { TriggerEngine } from './triggers';
import type {
  ExploreMapDef,
  FeatureContext,
  FeatureRuntime,
  MapAction,
  TriggerActionDef,
} from './types';

/** 数据地图的战斗请求（由 `FieldEnemies` 的 draft 加上数据包声明的 battleId）。 */
export interface DataMapBattleRequest {
  readonly battleId: string;
  readonly returnPoint?: string;
  readonly chasers?: number;
  readonly kinds?: readonly string[];
  readonly initiative?: 'party' | 'enemy' | null;
  readonly chase?: boolean;
  readonly keyHolder?: boolean;
  readonly clearedIds?: readonly string[];
  readonly point?: { readonly x: number; readonly y: number; readonly heading?: number };
}

/** 数据地图的战斗 launch payload（交给 `enterBattleScene`）。 */
export interface DataMapBattleLaunch {
  readonly request: DataMapBattleRequest;
  readonly preview: boolean;
  readonly seed: number;
  readonly carry: unknown;
}

/** 场景上下文：沿用基类的最小约束（room / visionRevision）。 */
export interface DataMapContext extends ExploreContextBase {
  room: RoomDef;
  visionRevision: number;
}

/** 观察手势控制器（与通用探索手势同口径的本地实现）。 */
class DataMapLook implements ExploreLookController {
  private origin: (MapPoint & { id: number; side: ExploreLookSide }) | null = null;
  private vector: MapPoint | null = null;
  private pending: MapPoint | null = null;

  begin(pointer: MapPoint & { id: number }, width: number, side: ExploreLookSide): void {
    const { id, x, y } = pointer;
    const accepts = side === 'both' || (side === 'right' ? x > width / 2 : x < width / 2);
    if (this.origin || !accepts) return;
    this.origin = { id, x, y, side };
  }

  move(pointer: MapPoint & { id: number }): void {
    if (!this.origin || pointer.id !== this.origin.id) return;
    const x = pointer.x - this.origin.x;
    const y = pointer.y - this.origin.y;
    if (x * x + y * y < 16 * 16) return;
    this.vector = { x, y };
  }

  release(id: number, cancelled = false): void {
    if (id !== this.origin?.id) return;
    this.pending = cancelled ? null : this.vector;
    this.origin = null;
    this.vector = null;
  }

  sample(moving: boolean, side: ExploreLookSide): MapPoint | null {
    if (this.origin && this.origin.side !== side) this.reset();
    const direction = this.vector ?? (moving ? null : this.pending);
    this.pending = null;
    return direction;
  }

  reset(): void {
    this.origin = null;
    this.vector = null;
    this.pending = null;
  }
}

interface FeatureRuntimeEntry {
  readonly key: string;
  readonly feature: string;
  readonly runtime: FeatureRuntime;
}

/** 模块级探索记忆：按 room.id 累积已探索格（与基类雾记忆同口径；预览离开时清掉）。 */
const mapFogMemory = new Map<string, Set<string>>();

function fogMemoryFor(roomId: string): Set<string> {
  let memory = mapFogMemory.get(roomId);
  if (!memory) {
    memory = new Set<string>();
    mapFogMemory.set(roomId, memory);
  }
  return memory;
}

/** 单帧触发器追赶上限（避免多条常驻条件在同一帧死循环）。 */
const TRIGGER_BATCH_LIMIT = 8;

export class DataMapScene extends ExploreScene<
  DataMapState,
  DataMapContext,
  DataMapBattleLaunch,
  DataMapBattleRequest
> {
  protected override readonly look = new DataMapLook();

  private readonly def: ExploreMapDef;
  private readonly model: DataMapStateModel;
  private readonly chestConfig: DataMapChestConfig;
  private readonly triggerEngine = new TriggerEngine();
  private featureRuntimes: FeatureRuntimeEntry[] = [];
  private featureCtx: FeatureContext | null = null;
  private garden: FieldGarden | null = null;
  private enemies: FieldEnemies<DataMapBattleRequest> | null = null;
  private chests: FieldChests<DataMapChestDef> | null = null;

  constructor(sceneKey: string, def: ExploreMapDef) {
    super(sceneKey);
    this.def = def;
    this.model = createDataMapStateModel(def);
    this.chestConfig = dataMapChestConfig(def);
  }

  // ------------------------------------------------------------------ ExploreScene 钩子：配置

  protected override get mapId(): string {
    return this.def.id;
  }

  protected override get saveModule(): SaveModule {
    return this.def.saveModule;
  }

  protected override get locationLabel(): string {
    return this.def.ui?.location ?? this.def.room.title;
  }

  protected override get debugGlobalName(): string {
    return `__avmDataMap_${this.def.id}`;
  }

  protected override get defaultObjective(): string {
    return this.def.guide.fallbackObjective ?? '';
  }

  protected override get playerFoot(): FootBox {
    return PLAYER_FOOT;
  }

  protected override get controlRegionName(): string {
    return 'datamap-controls';
  }

  protected override get enemyHud(): ExploreEnemyHudView | null {
    return this.enemies;
  }

  protected override actionSlots(controls: ControlSettings): ExploreActionSlots {
    return exploreSlots(controls);
  }

  // ------------------------------------------------------------------ 状态 / 入口

  protected override initMapState(): void {
    const carried = this.carry as DataMapSnapshot | null;
    if (carried) {
      this.bag.saveMapSnapshot(this.mapId, carried);
      this.carry = null;
    }
    this.state = this.model.readState(this.bag.read());
    syncDataMapTriggerFired(this.triggerEngine, this.def, this.state);
  }

  protected override createRoom(): RoomDef {
    return buildDataMapRoom(this.def);
  }

  protected override prepareFogMemory(): void {
    const memoryId = this.room.id;
    if (this.freshEntry || this.preview || this.restore !== null) fogMemoryFor(memoryId).clear();
    const memory = fogMemoryFor(memoryId);
    this.explored = memory;
    if (this.preview) this.explored.clear();
    for (const key of this.state.explored) this.explored.add(key);
    this.visible = new Set<string>();
  }

  protected override clearPreviewFogMemory(): void {
    fogMemoryFor(this.room.id).clear();
  }

  protected override setExploredInState(): void {
    this.model.setExplored(this.state, this.explored);
  }

  protected override persistState(): boolean {
    return this.bag.write(this.model.writeState(this.bag.read(), this.state));
  }

  protected override saveExploreCheckpoint(): void {
    saveProgress(this.def.checkpoint, { preview: this.preview });
  }

  protected override readCarry(value: unknown): unknown {
    return this.model.accessors.readCarry(value);
  }

  protected override resolvePreviewSpot(spot: string): readonly [number, number] | null {
    const named = dataMapPointTile(this.def, this.room, spot);
    if (named) return named;
    const match = /^(-?\d+),(-?\d+)$/.exec(spot);
    if (!match) return null;
    return [Number(match[1]), Number(match[2])];
  }

  // ------------------------------------------------------------------ 世界模块装配

  protected override createWorldModules(): void {
    this.ctx = { room: this.room, visionRevision: 0 };
    this.featureCtx = this.createFeatureContext();
    for (const entry of this.def.features) {
      const feature = getFeature(entry.feature);
      if (!feature) {
        console.warn(`[${this.mapId}] 未注册的 feature "${entry.feature}"`);
        continue;
      }
      try {
        const config = feature.parseConfig(entry.config);
        const runtime = feature.create(this.featureCtx, config);
        this.featureRuntimes.push({
          key: entry.id ?? entry.feature,
          feature: entry.feature,
          runtime,
        });
      } catch (error) {
        console.warn(`[${this.mapId}] feature "${entry.feature}" 初始化失败`, error);
      }
    }

    if (dataMapFeatureConfig(this.def, 'garden') !== null && this.def.garden.tiles.length > 0) {
      const gardenCtx: FieldGardenContext = {
        scene: this,
        visible: this.visible,
        explored: this.explored,
        reduced: this.reduced,
        player: this.player,
        isWorldPaused: () => this.hardPaused() || this.worldBusy,
      };
      this.garden = new FieldGarden(gardenCtx, buildDataMapFieldGardenDef(this.def, this.room));
    }

    if ((this.room.patrols?.length ?? 0) > 0) {
      this.enemies = new FieldEnemies<DataMapBattleRequest>(
        this.createEnemiesContext(),
        this.enemyConfig(),
      );
    }

    if (this.chestConfig.chests.length > 0) {
      assertDataMapChestBinding(
        this.chestConfig.declaredIds,
        this.chestConfig.chests,
        this.mapId,
      );
      this.chests = new FieldChests<DataMapChestDef>({
        defs: this.chestConfig.chests,
        scene: this,
        room: () => this.room,
        initialOpened: this.model.accessors.openedChests(this.bag.read()),
        visible: () => this.visible,
        explored: () => this.explored,
        player: () => this.player,
        reduced: this.reduced,
        isOpened: (id) => this.model.accessors.chestOpened(this.bag.read(), id),
        open: (id) => this.openChest(id),
        notify: (text) => this.notify(text),
        changed: () => this.changed(),
        maxFeetY: this.room.size[1] * this.room.tileSize,
        radius: this.chestConfig.openRadius,
      });
    }
  }

  private createFeatureContext(): FeatureContext {
    return {
      mapId: this.def.id,
      sceneKey: this.def.sceneKey,
      state: {
        get: (key) => readDataMapField(this.state, key),
        set: (key, value) => {
          writeDataMapField(this.state, key, value);
          this.changed();
        },
        has: (key) => readDataMapField(this.state, key) !== undefined,
      },
      points: this.def.points ?? {},
      actors: {},
      world: {
        playScript: (scriptId) => this.playScript(scriptId),
        notify: (text) => this.notify(text),
        requestBattle: (battleId, returnPoint) => {
          this.requestBattle({ battleId, ...(returnPoint === undefined ? {} : { returnPoint }) });
        },
        teleport: (pointId) => {
          this.teleportToPoint(pointId);
        },
        setFlag: (key, value) => {
          this.state.flags[key] = value;
          this.changed();
        },
      },
    };
  }

  private createEnemiesContext(): FieldEnemiesContext<DataMapBattleRequest> {
    const scene = this;
    return {
      scene: this,
      get room(): RoomDef {
        return scene.room;
      },
      set room(_next: RoomDef) {
        /* 基类 refreshRoom 负责 this.room；这里不反向改写。 */
      },
      state: this.enemyStateAdapter(),
      bag: this.bag,
      player: this.player,
      preview: this.preview,
      reduced: this.reduced,
      visible: this.visible,
      explored: this.explored,
      notify: (text: string) => this.notify(text),
      changed: () => this.changed(),
      battle: (request: DataMapBattleRequest) => this.requestBattle(request),
      isWorldPaused: () => this.hardPaused() || this.worldBusy,
      now: () => this.time.now,
      safeAreaTop: () => this.mvvm.root.safeAreaInsets.top,
      get visionRevision(): number {
        return scene.ctx.visionRevision ?? 0;
      },
    };
  }

  private enemyStateAdapter(): FieldEnemiesState {
    const scene = this;
    return {
      get cleared(): string[] {
        return scene.state.cleared;
      },
      set cleared(value: string[]) {
        scene.state.cleared = value;
      },
      get hasKey(): boolean {
        return false;
      },
      set hasKey(_value: boolean) {
        /* 数据地图尚未接入持钥能力；无该能力时不会走到这里。 */
      },
      get keyDrop(): MapPoint | null {
        return null;
      },
      set keyDrop(_value: MapPoint | null) {
        /* 同上。 */
      },
      get flowerRespawnMs(): number {
        return -1;
      },
      set flowerRespawnMs(_value: number) {
        /* 同上。 */
      },
      get respawnMs(): Record<string, number> {
        return scene.state.respawnMs;
      },
      set respawnMs(value: Record<string, number>) {
        scene.state.respawnMs = value;
      },
      get jiangfeiForm(): boolean {
        return false;
      },
      set jiangfeiForm(_value: boolean) {
        /* 同上。 */
      },
    };
  }

  private enemyConfig(): FieldEnemiesConfig<DataMapBattleRequest> {
    return {
      battle: {
        attackStyle: 'single',
        buildRequest: (draft) => ({
          ...draft,
          battleId: dataMapEnemyBattleId(this.def),
        }),
      },
      onExpel: () => this.handleExpel(),
      field: this.def.enemies,
      reconcileRoomChange: false,
      skipHiddenTargets: false,
      visibilityWhilePaused: false,
      underWatchIgnoresDisguise: false,
      hideConesWhileYieldingOrDisguised: false,
    };
  }

  protected override applyEntryPosition(): void {
    const player = this.player;
    let facing: Facing = this.room.spawn.facing;
    if (this.restore) {
      const plan = resolvePlayerRestore(this.room, this.playerFoot, this.restore.player);
      player.moveTo(plan.position, plan.facing, false, 0);
      this.cameras.main.centerOn(plan.position.x, plan.position.y);
      facing = plan.facing;
      this.enemies?.resumeAfterReturn(Math.max(REENTRY_GRACE_MS, 0));
    } else if (this.preview && this.previewSpot) {
      const tile = this.spawnTile();
      const pos = tileCenter(this.room, tile[0], tile[1]);
      player.moveTo(pos, this.room.spawn.facing, false, 0);
      this.cameras.main.centerOn(pos.x, pos.y);
    } else {
      const spawnPos = tileCenter(this.room, this.room.spawn.at[0], this.room.spawn.at[1]);
      this.cameras.main.centerOn(spawnPos.x, spawnPos.y);
    }
    this.headingRad = facingToRadians(facing);
    this.entryAnchor = captureExploreEntryAnchor(
      this.room,
      player.position,
      player.facing,
      this.headingRad,
    );
  }

  // ------------------------------------------------------------------ 交互 / 行动

  protected override pickAction(): PickedExploreAction | null {
    const feet = this.player?.position;
    if (!feet) return null;
    let best: {
      action: ExploreActionEntry;
      source: string;
      priority: number;
      distance: number;
    } | null = null;

    const consider = (action: ExploreActionEntry, source: string): void => {
      if (!this.actionVisible(action.at)) return;
      const priority =
        typeof action.priority === 'number' && Number.isFinite(action.priority) ? action.priority : 100;
      const distance = Math.hypot(feet.x - action.at.x, feet.y - action.at.y);
      if (!best || priority < best.priority || (priority === best.priority && distance < best.distance)) {
        best = { action, source, priority, distance };
      }
    };

    for (const entry of this.featureRuntimes) {
      let actions: readonly MapAction[] = [];
      try {
        actions = entry.runtime.actions?.() ?? [];
      } catch (error) {
        console.warn(`[${this.mapId}] feature "${entry.feature}" actions 失败`, error);
      }
      for (const action of actions) {
        if (action.available === false || action.visible === false) continue;
        const at = this.actionAnchor(action);
        if (!at) continue;
        const radius = action.radius ?? ACTION_REACH;
        if (Math.hypot(feet.x - at.x, feet.y - at.y) > radius) continue;
        consider(
          {
            label: action.label,
            at,
            run: () => action.invoke(),
            ...(action.priority === undefined ? {} : { priority: action.priority }),
          },
          `feature:${entry.key}`,
        );
      }
    }

    const pickup = this.enemies?.pickup() ?? null;
    if (pickup && Math.hypot(feet.x - pickup.at.x, feet.y - pickup.at.y) <= ACTION_REACH) {
      consider(
        {
          label: pickup.label,
          at: pickup.at,
          run: pickup.run,
          ...(pickup.priority === undefined ? {} : { priority: pickup.priority }),
        },
        'enemies',
      );
    }

    const chestAction = this.chests?.action() ?? null;
    if (chestAction) {
      consider(
        {
          label: chestAction.label,
          at: chestAction.at,
          run: chestAction.run,
          ...(chestAction.priority === undefined ? {} : { priority: chestAction.priority }),
        },
        'chests',
      );
    }

    const chosen = best as {
      action: ExploreActionEntry;
      source: string;
      priority: number;
      distance: number;
    } | null;
    return chosen ? { action: chosen.action, source: chosen.source } : null;
  }

  private actionAnchor(action: MapAction): MapPoint | null {
    if (action.at) return action.at;
    if (action.point !== undefined) {
      const point = this.def.points?.[action.point];
      if (point) return point;
    }
    if (action.tile) return dataMapTileWorld(this.room, action.tile[0], action.tile[1]);
    return null;
  }

  private actionVisible(at: MapPoint): boolean {
    const tile = worldToTile(this.room, at);
    if (!tile) return false;
    return this.visible.has(tileKey(tile.col, tile.row));
  }

  private openChest(id: string): ReturnType<DataMapStateModel['openChest']> {
    const run = this.bag.read();
    const result = this.model.openChest(run, id, this.chestConfig.chests);
    if (!result.ok) return result;
    if (!this.bag.write(result.run)) {
      return { ok: false, message: '开箱保存失败，请重试' };
    }
    return result;
  }

  protected override performAttack(): void {
    this.enemies?.attack();
  }

  protected override hideAttackFeedback(): void {
    this.enemies?.hideAttackFeedback();
  }

  protected override sampleMovement(
    keyX: number,
    keyY: number,
    runHeld: boolean,
    sneak: boolean,
    stick: MapPoint,
    stickRunning: boolean,
    sensitivity: ControlSettings['sensitivity'],
  ): ExploreMovementSample {
    return sampleDataMapMovement(keyX, keyY, runHeld, sneak, stick, stickRunning, sensitivity);
  }

  protected override updateActorModules(deltaMs: number): void {
    this.enemies?.setPosture(this.sneak ? 0.55 : this.running ? 1.35 : 1);
    this.enemies?.update(deltaMs);
  }

  protected override updateWorldModules(deltaMs: number): void {
    this.chests?.update();
    this.garden?.update(deltaMs);
    for (const entry of this.featureRuntimes) {
      try {
        entry.runtime.update?.(deltaMs);
      } catch (error) {
        console.warn(`[${this.mapId}] feature "${entry.feature}" update 失败`, error);
      }
    }
  }

  protected override onExpelled(): void {
    this.enemies?.resumeAfterExpel();
  }

  protected override onWarpFailed(): void {
    this.enemies?.resumeAfterReturn(800);
  }

  protected override playStepSfx(which: 'a' | 'b', options: { volume: number; rate: number }): void {
    const key = which === 'a' ? CH01_ASSET_KEYS.audio.stepWoodA : CH01_ASSET_KEYS.audio.stepWoodB;
    audioDirector.playSfxAt(key, options);
  }

  // ------------------------------------------------------------------ 剧本 / 触发器

  private playScript(scriptId: string): boolean {
    if (this.dialogue !== null) {
      console.warn(`[${this.mapId}] 剧本 "${scriptId}" 启动失败：对话占用中`);
      return false;
    }
    const script = dataMapScript(this.def, scriptId);
    if (!script) {
      console.warn(`[${this.mapId}] 未知剧本 "${scriptId}"`);
      return false;
    }
    const problem = dataMapScriptProblem(script);
    if (problem) {
      console.warn(`[${this.mapId}] 剧本 "${scriptId}" 不符合 DataMap 执行契约：${problem}`);
      return false;
    }
    try {
      for (const beat of dataMapLeadingCues(script)) {
        this.runScriptCue(beat.cue, beat.params ?? {});
      }
      const lines = dataMapScriptLines(script);
      if (lines.length === 0) return true;
      this.startDialogue(lines);
      return true;
    } catch (error) {
      console.warn(`[${this.mapId}] 剧本 "${scriptId}" 启动失败`, error);
      return false;
    }
  }

  private runScriptCue(cue: string, params: Readonly<Record<string, unknown>>): void {
    const numeric = (key: string, fallback: number): number => {
      const value = params[key];
      return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
    };
    if (cue === 'flash-cut') {
      flashCut(this, {
        color: numeric('color', 0xffffff),
        alpha: numeric('alpha', 0.85),
        ms: numeric('ms', 220),
        reduced: this.reduced,
        isAlive: () => this.ready,
      });
      return;
    }
    if (cue === 'world-burst') {
      worldBurst(this, {
        x: numeric('x', this.player.position.x),
        y: numeric('y', this.player.position.y),
        color: numeric('color', 0xffd166),
        radius: numeric('radius', 90),
        count: numeric('count', 8),
        reduced: this.reduced,
      });
      return;
    }
    if (cue === 'world-ring') {
      worldRing(this, {
        x: numeric('x', this.player.position.x),
        y: numeric('y', this.player.position.y),
        color: numeric('color', 0xffd166),
        radius: numeric('radius', 120),
        reduced: this.reduced,
      });
      return;
    }
    console.warn(`[${this.mapId}] 未接线的 cue "${cue}"`);
  }

  protected override flushGuideTriggers(): void {
    if (!this.ready || !this.state || !this.room) return;
    const rules = this.def.story.triggers;
    if (rules.length === 0) return;
    syncDataMapTriggerFired(this.triggerEngine, this.def, this.state);
    const now = this.time.now;
    for (let guard = 0; guard < TRIGGER_BATCH_LIMIT; guard += 1) {
      const ctx = buildDataMapTriggerContext({
        state: this.state,
        worldFree: !this.hardPaused() && !this.worldBusy && this.dialogue === null,
        dialogue: this.dialogue !== null,
        modalOpen: this.mapOpen,
        nowMs: now,
        computed: this.dataMapComputed(),
      });
      const next = this.triggerEngine.next(rules, ctx, now);
      if (!next) break;
      const outcome = dispatchDataMapTrigger(
        next,
        this.def,
        this.triggerEngine,
        this.state,
        now,
        {
          dialogueBusy: this.dialogue !== null,
          playScript: (scriptId) => this.playScript(scriptId),
          executeAction: (action) => this.executeTriggerAction(action),
        },
      );
      if (outcome.persistedOnce) this.commitStateNow();
      if (!outcome.fired) {
        if (outcome.error) {
          console.warn(`[${this.mapId}] 触发器 "${next.id}" 未触发：${outcome.error}`);
        }
        break;
      }
      if (outcome.playedScript || this.dialogue !== null || next.once !== true) break;
    }
  }

  private executeTriggerAction(action: TriggerActionDef): void {
    switch (action.type) {
      case 'play-script':
        this.playScript(action.script);
        break;
      case 'set-state':
        writeDataMapField(this.state, action.key, action.value);
        this.commitStateNow();
        break;
      case 'teleport':
        this.teleportToPoint(action.point);
        break;
      case 'notify':
        this.notify(action.text);
        break;
      case 'battle':
        this.requestBattle({
          battleId: action.battleId,
          ...(action.returnPoint === undefined ? {} : { returnPoint: action.returnPoint }),
        });
        break;
      case 'ending-card':
        console.warn(`[${this.mapId}] ending-card 动作尚未接入 DataMapScene（id=${action.id}）`);
        break;
      default:
        break;
    }
  }

  private teleportToPoint(pointId: string): boolean {
    const point = this.def.points?.[pointId];
    if (!point) {
      console.warn(`[${this.mapId}] 未知命名点位 "${pointId}"`);
      return false;
    }
    const tile = worldToTile(this.room, point);
    const target = tile ? this.nearestStandable(tile.col, tile.row) : this.spawnTile();
    const pos = tileCenter(this.room, target[0], target[1]);
    this.player.moveTo(pos, this.player.facing, false, 0);
    this.cameras.main.centerOn(pos.x, pos.y);
    this.updateVision(0, true);
    this.syncMarkersAndBar();
    return true;
  }

  private dataMapComputed(): Record<string, unknown> {
    const opened = this.model.accessors.openedChests(this.bag.read());
    return { chestsOpened: opened.size, openedChestIds: [...opened] };
  }

  private guideContext(): ReturnType<typeof dataMapConditionContext> {
    return dataMapConditionContext(this.state, this.dataMapComputed());
  }

  protected override objectiveForFrame(): string {
    return dataMapObjective(this.def, this.room, this.guideContext());
  }

  protected override questViewsForState(): ReturnType<typeof dataMapQuestViews> {
    return dataMapQuestViews(this.def, this.room, this.guideContext());
  }

  // ------------------------------------------------------------------ 区域地图

  protected override openMapForDebug(): void {
    this.openMap();
  }

  private openMap(): void {
    if (this.mapOpen || this.hardPaused() || this.worldBusy) return;
    const view: DataMapAreaMapView = {
      def: this.def,
      room: this.room,
      explored: this.explored,
      state: this.state,
      player: {
        x: this.player.position.x - this.room.origin.x,
        y: this.player.position.y - this.room.origin.y,
      },
      facing: this.player.facing,
    };
    const opened = this.areaMap().open({
      textureKey: `datamap-${this.mapId}-area-map`,
      title: `${this.room.title} · 地图`,
      signature: dataMapAreaMapSignature(view),
      draw: buildDataMapAreaMapSpec(view),
    });
    if (!opened) {
      this.notify('地图绘制失败');
      return;
    }
    this.look.reset();
    this.syncHud();
  }

  // ------------------------------------------------------------------ 战斗 / 存读档

  protected override createBattleLaunch(request: DataMapBattleRequest): DataMapBattleLaunch {
    return {
      request,
      preview: this.preview,
      seed: this.seed,
      carry: this.model.accessors.makeCarry(this.bag.read()),
    };
  }

  protected override enterBattleScene(launch: DataMapBattleLaunch): Promise<unknown> {
    return Promise.reject(
      new Error(
        `数据地图 "${this.mapId}" 尚未配置战斗场景入口（battleId=${launch.request.battleId}）；` +
          'data-map 的遭遇战需要注入战斗模块解析器。',
      ),
    );
  }

  protected override writeSaveSlot(
    slot: SaveSlotId,
    payload: ExploreSaveSlotPayload,
  ): SaveWriteResult {
    return writeSlot(
      createSaveData({
        ...playClock.snapshot(),
        slot,
        module: this.def.saveModule,
        objective: payload.objective,
        bgmId: payload.bgmId,
        player: payload.player,
        dorm: { talkedZheng: true, phoneFound: true },
        run: payload.run,
      }),
    );
  }

  protected override openExitConfirmModal(callbacks: {
    onTitle: () => void;
    onClose?: () => void;
  }): ModalHandle {
    return openConfirmModal(this.mvvm, {
      name: 'datamap-exit-confirm',
      title: '返回标题？',
      message: '返回标题后可从「继续游戏」回到这张地图的检查点。',
      cancelLabel: '继续探索',
      confirmLabel: '返回标题',
      onConfirm: callbacks.onTitle,
      ...(callbacks.onClose ? { onClose: callbacks.onClose } : {}),
    });
  }

  // ------------------------------------------------------------------ 关停清理

  protected override resetMapTransientState(): void {
    this.triggerEngine.reset();
  }

  protected override destroyMapModules(): void {
    for (const entry of [...this.featureRuntimes].reverse()) {
      try {
        entry.runtime.destroy?.();
      } catch (error) {
        console.warn(`[${this.mapId}] feature "${entry.feature}" destroy 失败`, error);
      }
    }
    this.featureRuntimes = [];
    this.featureCtx = null;
    this.enemies?.destroy();
    this.enemies = null;
    this.chests?.destroy();
    this.chests = null;
    this.garden?.destroy();
    this.garden = null;
  }

  // ------------------------------------------------------------------ 界面内容（HUD）

  protected override content(): void {
    buildExploreHud({
      controls: controlSettings(this.preview),
      location: this.def.ui?.location ?? this.def.title,
      ...(this.def.ui?.chapter === undefined ? {} : { chapter: this.def.ui.chapter }),
      objective: this.objective,
      dialogueVisible: this.dialogueVisible,
      autoRemaining: this.reading.remaining,
      dialogueSpeaker: this.dialogueSpeaker,
      dialogueTone: this.dialogueTone,
      dialogueText: this.dialogueText,
      dialogueHint: this.dialogueHint,
      dialoguePageIndex: this.dialoguePageIndex,
      largeDialogue: this.largeDialogue,
      dialoguePageCount: this.dialoguePageCount,
      onSkipDialogue: () => {
        audioDirector.playClick();
        this.cancelAutoAdvance();
        this.story.request(this.mvvm, () => this.skipOpening(), () => this.scheduleAutoAdvance());
      },
      story: this.story,
      onFast: () => {
        audioDirector.playClick();
        this.story.toggle();
        this.scheduleAutoAdvance();
      },
      onAuto: () => {
        audioDirector.playClick();
        settings.autoAdvance = this.story.fast.value || !settings.autoAdvance;
        this.story.fast.value = false;
        this.scheduleAutoAdvance();
      },
      onHistory: () => {
        audioDirector.playClick();
        this.openHistory();
      },
      questSummary: this.questSummary,
      questsAvailable: this.questsAvailable,
      onQuests: () => this.openQuests(),
      notice: this.notice,
      interactLabel: this.interactLabel,
      interactAvailable: this.interactAvailable,
      attackLabel: this.attackLabel,
      attackAvailable: this.attackAvailable,
      attackState: this.attackState,
      backstabDisguised: this.backstabDisguised,
      attackHidden: this.attackHidden,
      sneakOn: this.sneakOn,
      sneakReady: this.sneakReady,
      sneakHint: this.sneakHint,
      disguiseVisible: this.disguiseVisible,
      disguiseName: this.disguiseName,
      disguiseClock: this.disguiseClock,
      disguiseCritical: this.disguiseCritical,
      actionHidden: this.actionHidden,
      overlayOpen: this.overlayOpen,
      onMenu: () => {
        audioDirector.playClick();
        this.openMenu();
      },
      onMap: () => {
        audioDirector.playClick();
        if (this.mapOpen) this.closeMap();
        else this.openMap();
      },
      onInteract: () => this.interact(),
      onAttack: () => this.attack(),
      onSneak: () => this.toggleSneak(),
      trackActive: this.trackActive,
      trackAvailable: this.trackAvailable,
      onTrack: () => this.onTrackAction(),
      makeIcon: (key, size, tint) =>
        this.add.image(0, 0, key).setOrigin(0, 0).setDisplaySize(size, size).setTint(tint),
      controlPrefix: 'datamap',
    });
  }

  // ------------------------------------------------------------------ DEV 调试

  protected override debugPreviewActions(): Record<string, unknown> {
    return {
      dataMapSnapshot: () => this.debugSnapshot(),
    };
  }

  protected override debugSnapshot(): unknown {
    let state: unknown = null;
    try {
      state = JSON.parse(JSON.stringify(this.state)) as unknown;
    } catch {
      state = null;
    }
    return {
      mapId: this.mapId,
      preview: this.preview,
      ready: this.ready,
      room: {
        id: this.room.id,
        size: this.room.size,
        patrols: this.room.patrols?.length ?? 0,
      },
      player: {
        x: Math.round(this.player.position.x * 100) / 100,
        y: Math.round(this.player.position.y * 100) / 100,
        facing: this.player.facing,
      },
      objective: this.objective.value,
      quests: this.questViews.map((quest) => ({
        id: quest.id,
        status: quest.status,
        target: quest.target,
        targetLabel: quest.targetLabel,
      })),
      state,
      explored: this.explored.size,
      visible: this.visible.size,
      openedChests: [...this.model.accessors.openedChests(this.bag.read())],
      chests: this.chests ? { opened: this.chests.openedIds() } : null,
      enemies: this.enemies ? this.enemies.debug() : null,
      track: this.trackDebug(),
      garden: this.garden ? this.garden.debug() : null,
      triggers: { fired: Object.keys(this.triggerEngine.state.fired) },
      features: this.featureRuntimes.map((entry) => {
        let debug: unknown = null;
        try {
          debug = entry.runtime.debug?.() ?? null;
        } catch (error) {
          debug = { error: error instanceof Error ? error.message : String(error) };
        }
        return { key: entry.key, feature: entry.feature, debug };
      }),
      dialogue: {
        active: this.dialogue !== null,
        speaker: this.dialogueSpeaker.value,
        text: this.dialogueText.value,
        hint: this.dialogueHint.value,
      },
      mapOpen: this.mapOpen,
      notice: this.notice.value,
    };
  }
}
