import Phaser from 'phaser';
import {
  CH01_KITCHEN_ASSET_KEYS,
} from '../assets/keys';
import { gaitDistance } from '../actors/gait';
import { CiningDisguiseBody } from '../actors/cining-disguise';
import { audioDirector } from '../audio/audio-director';
import { enterModule } from '../app/director';
import { saveProgress } from '../app/progress';
import { controlSettings, settings } from '../app/settings';
import type { ControlSettings } from '../app/settings';
import { getViewportPlan } from '../app/viewport';
import { SCENE_KEYS } from '../app/scene-keys';
import { facingFromVector, moveWithCollision } from '../map/core/collision';
import { kitchenMovement } from '../map/core/kitchen-movement';
import { KITCHEN_PLAYER_FOOT } from '../map/player-foot';
import { facingToRadians } from '../map/core/vision';
import { canStandAt, tileCenter, worldToTile } from '../map/core/room';
import type { Facing, FootBox, MapPoint, RoomDef } from '../map/types';
import {
  CINING_GATES,
  CINING_POINTS,
  CINING_WATERWORKS,
  CINING_ZONES,
  ciningRoom,
  type CiningTile,
} from '../map/rooms/ch01-cining';
import { CiningFog } from '../world/cining-fog';
import { CiningEnemies } from '../world/cining-enemies';
import { CiningPuzzles } from '../world/cining-puzzles';
import { ExploreAttackController } from '../world/explore-attack-controller';
import { ciningPuzzleLayoutFromPoints } from '../map/core/cining-puzzle';
import {
  CINING_EXIT_LEAVE_LABEL,
  CINING_PUZZLE_ACTION_LABELS,
} from '../story/cining-puzzle';
import { ciningKitchenDoorReachable } from '../map/core/cining-kitchen-door';
import { CINING_RETURN_KITCHEN_LABEL } from '../story/cining-kitchen-return';
import { CiningChests } from '../world/cining-chests';
import { CiningGarden } from '../world/cining-garden';
import { clearFogMemory, fogMemoryFor } from '../world/kitchen-fog-memory';
import {
  CINING_BATTLE_ID,
  applyCiningReturn,
  toCiningBattleLaunch,
  type CiningBattleLaunch,
  type CiningCarry,
  type CiningBattleRequest,
  type CiningContext,
  type CiningReturnData,
  type CiningState,
} from './cining-context';
import { ciningEncounterSourceKey } from '../battle/data/cining-encounter';
import {
  MAP_ENCOUNTER_MAP_IDS,
  resolveMapEncounterSeed,
  settleMapEncounterSeed,
} from '../battle/core/encounter-seed';
import { normalizeRunState, type RunStateV1 } from '../rpg/run-state';
import { makeCiningCarry, setCiningExplored } from '../app/cining-state';
import { buildCiningHud, ciningSlots } from '../ui/cining-hud';
import { CINING_MAP_TEXTURE_KEY, ciningAreaMapDrawSpec } from '../ui/cining-map';
import { ciningMapSignature, type CiningMapView } from '../ui/cining-map-model';
import { effectiveStick } from '../ui/control-layout';
import { REENTRY_GRACE_MS } from '../explore/scene-types';
import type { ExploreActionSlots, ExploreEnemyHudView, ExploreMovementSample, ExploreSaveSlotPayload, PickedExploreAction } from '../explore/scene-types';
import { ExploreScene } from '../explore/explore-scene';
import type { SaveModule, SaveSlotId } from '../app/save/schema';
import type { SaveWriteResult } from '../app/save/save-store';
import { saveCiningSlot } from '../app/save/cining-save';
import { resolvePlayerRestore } from '../app/save/restore-plan';
import { captureExploreEntryAnchor } from '../world/explore-entry-anchor';
import {
  type DialogueLine,
} from '../story/dialogue';
import type { DialogueEvent } from '../story/dialogue-player';
import {
  CINING_OPENING_INDEXES,
  CINING_OPENING_LINES,
  CINING_OPENING_STAGE,
  decideCiningOpeningEntry,
  normalizeCiningPreviewPhase,
  openingActorAt,
  openingCuesAt,
  type CiningOpeningActor,
  type CiningOpeningCue,
  type CiningOpeningNpcState,
  type CiningOpeningPreviewPhase,
} from '../story/ch01-cining-opening';
import { DialoguePortrait } from '../ui/dialogue-portrait';
import { EmotionBubble } from '../ui/emotion-bubble';
import { KitchenLook } from '../ui/kitchen-look';
import { openKitchenExitConfirm } from '../ui/kitchen-modals';
import type { ModalHandle } from '@phaser-mvvm/phaser';
import {
  CINING_GUIDE_SCRIPTS,
  CINING_OBSERVE_LABEL,
  ciningForwardEntryBlocked,
  ciningForwardGuidePending,
  ciningGuideObjective,
  ciningObservationSpot,
  ciningRejectedGuidePlan,
  nextCiningGuide,
  type CiningGuideEvent,
  type CiningGuideId,
  type CiningGuideRuntimeTag,
} from '../story/ch01-cining-guide';

/**
 * 慈宁宫 · 探索场景（C2 主整合，`docs/CINING-IMPLEMENTATION.md`）。
 *
 * 通用生命周期/输入/移动/视野/对话/HUD/菜单/地图/存读档/战斗转场/驱逐/调试钩子
 * 已迁入 `src/explore/explore-scene.ts` 的 `ExploreScene`；本文件只保留慈宁宫专属：
 * 开幕演出、解谜引导 G1–G8、机关/敌人/宝箱/出口接线、慈宁宫专属动作与调试快照。
 */

const DEFAULT_OBJECTIVE = '在慈宁宫中自由探索';
/** 只给预览 `spot` 用的定位参考（计划 §2 的定位点）；落在墙上时会自动找最近可站格。 */
const PREVIEW_SPOT_TILES: Readonly<Record<string, readonly [number, number]>> = {
  // stage-catalog 文档里的落点名（flow）
  junction: [24, 53],
  pool: [24, 43],
  west: [15, 43],
  east: [33, 43],
  court: [24, 23],
  north: [24, 38],
  exit: [28, 4],
  // 兼容别名
  crossroad: [24, 53],
  westBank: [15, 43],
  eastBank: [33, 43],
  lionCourt: [24, 23],
  arch: [24, 14],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** 战斗中原样带回的 carry：`cining` 归 C5 的白名单规整；预览时另带整份 `run` 内存样本。 */
interface CiningSceneCarry extends Readonly<Record<string, unknown>> {
  readonly run?: RunStateV1;
}

function isCiningSceneCarry(value: unknown): value is CiningSceneCarry {
  if (!isRecord(value)) return false;
  return value.run === undefined || (isRecord(value.run) && typeof value.run.version === 'number');
}

/** 读档/返场 payload 的守卫（宽松收，严格用）。 */
function readCiningReturnPayload(data: unknown): CiningReturnData | null {
  if (!isRecord(data)) return null;
  if (data.retry !== 'explore' && typeof data.victory !== 'boolean') return null;
  if (typeof data.victory !== 'boolean') return null;
  const cleared = Array.isArray(data.cleared)
    ? data.cleared.filter((id): id is string => typeof id === 'string' && id.length > 0)
    : [];
  const point = isRecord(data.point) && Number.isFinite(data.point.x) && Number.isFinite(data.point.y)
    ? {
        x: data.point.x as number,
        y: data.point.y as number,
        ...(Number.isFinite(data.point.heading) ? { heading: data.point.heading as number } : {}),
      }
    : undefined;
  return {
    retry: 'explore',
    victory: data.victory === true,
    cleared,
    keyEarned: data.keyEarned === true,
    ...(point ? { point } : {}),
    preview: data.preview === true,
    ...(isRecord(data.carry) ? { carry: data.carry } : {}),
  };
}

/** 开幕自动走位的一段折线（只演表现，不改碰撞解算公式）。 */
interface OpeningMove {
  readonly points: readonly MapPoint[];
  readonly total: number;
  readonly duration: number;
  readonly facing: Facing;
  readonly onDone: () => void;
  elapsed: number;
}

/** 太监横穿南夹道。 */
interface OpeningEunuchWalk {
  readonly from: MapPoint;
  readonly to: MapPoint;
  readonly duration: number;
  elapsed: number;
}

/** 折线上距起点 `distance` 处的位置（越界夹到端点）。 */
function pointAlongPolyline(points: readonly MapPoint[], distance: number): MapPoint {
  if (points.length === 0) return { x: 0, y: 0 };
  const first = points[0] as MapPoint;
  if (points.length === 1 || distance <= 0) return { x: first.x, y: first.y };
  let remaining = distance;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1] as MapPoint;
    const to = points[index] as MapPoint;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (remaining <= length || index === points.length - 1) {
      const ratio = length <= 0.0001 ? 1 : Math.max(0, Math.min(1, remaining / length));
      return { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio };
    }
    remaining -= length;
  }
  const last = points[points.length - 1] as MapPoint;
  return { x: last.x, y: last.y };
}

function polylineLength(points: readonly MapPoint[]): number {
  let total = 0;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1] as MapPoint;
    const to = points[index] as MapPoint;
    total += Math.hypot(to.x - from.x, to.y - from.y);
  }
  return total;
}

export class Ch01CiningScene extends ExploreScene<
  CiningState,
  CiningContext,
  CiningBattleLaunch,
  CiningBattleRequest,
  CiningReturnData
> {
  // ------------------------------------------------------------------ 慈宁宫专属入口标记
  /** 从坤宁宫南门洞返回：落回北出口（exit 点旁），朝南。 */
  private fromKunning = false;
  private openingEntry: 'play' | 'skip' | 'skip-mark-seen' | 'none' = 'none';
  private lastBattleReturn: { victory: boolean; cleared: string[]; keyEarned: boolean } | null = null;

  // ------------------------------------------------------------------ 慈宁宫世界模块
  private enemies: CiningEnemies | null = null;
  private puzzles: CiningPuzzles | null = null;
  private chests: CiningChests | null = null;
  private garden: CiningGarden | null = null;

  // ------------------------------------------------------------------ 开幕（邮件 uid=275）
  private openingStage: 'idle' | 'cross' | 'approach' | 'pat' | 'talk' | 'stab' | 'transform' | 'done' = 'idle';
  private openingActor: CiningOpeningActor = 'zhou';
  private openingNpc: CiningOpeningNpcState = 'offstage';
  private openingBody: CiningDisguiseBody | null = null;
  private openingEunuch: CiningDisguiseBody | null = null;
  private openingEunuchPos: MapPoint = { x: 0, y: 0 };
  private openingEunuchWalk: OpeningEunuchWalk | null = null;
  private openingEunuchStepsAcc = 0;
  private openingEunuchStepFlip = false;
  private openingMove: OpeningMove | null = null;
  private openingBubble: EmotionBubble | null = null;
  private openingBubbleKind: 'surprised' | 'annoyed' | null = null;
  private openingAttackFx: ExploreAttackController | null = null;
  private openingStabTimer: Phaser.Time.TimerEvent | null = null;
  private openingPatDone = false;
  private openingTurnPending = false;
  private openingStabStarted = false;
  private openingRunId = 0;
  private openingLog: Array<{ readonly lineIndex: number; readonly speaker: string; readonly text: string }> = [];
  private openingCueLog: Array<{ readonly cue: CiningOpeningCue; readonly at: number }> = [];

  /**
   * 慈宁宫后续解谜引导（`src/story/ch01-cining-guide.ts`，2026-12-25）：
   * 当前引导段标签、最近一段的逐句日志（验收只读）、待消费的瞬时被拒事件。
   * 持久化的「已播过」标记在 `this.state.guidesSeen`（随周目/存档/carry 走）。
   */
  private activeGuideId: CiningGuideRuntimeTag | null = null;
  private guideLog: Array<{
    readonly id: CiningGuideRuntimeTag | null;
    readonly lineIndex: number;
    readonly speaker: string;
    readonly text: string;
  }> = [];
  private guidePending: { mirrorRejected: boolean; lockRejected: boolean } = {
    mirrorRejected: false,
    lockRejected: false,
  };
  /**
   * 开局「先到前面看看」阶段的左右分支阻止（邮件 uid=282）：
   * - `forwardBlockArmed`：玩家松开方向 / 离开拦截边界后才重新武装，按住方向不会连弹；
   * - `forwardBlockCount`：本次进入已触发次数（验收只读）；阻止短句不写 `guidesSeen`。
   */
  private forwardBlockArmed = true;
  private forwardBlockCount = 0;

  constructor() {
    super(SCENE_KEYS.ch01Cining);
  }

  protected override readonly look = new KitchenLook();

  // ------------------------------------------------------------------ ExploreScene 钩子：配置

  protected override get mapId(): string {
    return 'cining';
  }

  protected override get saveModule(): SaveModule {
    return 'ch01Cining';
  }

  protected override get locationLabel(): string {
    return '慈宁宫';
  }

  protected override get debugGlobalName(): string {
    return '__avmCining';
  }

  protected override get defaultObjective(): string {
    return DEFAULT_OBJECTIVE;
  }

  protected override get playerFoot(): FootBox {
    return KITCHEN_PLAYER_FOOT;
  }

  protected override get controlRegionName(): string {
    return 'cining-controls';
  }

  protected override get enemyHud(): ExploreEnemyHudView | null {
    return this.enemies;
  }

  protected override actionSlots(controls: ControlSettings): ExploreActionSlots {
    return ciningSlots(controls);
  }

  // ------------------------------------------------------------------ ExploreScene 钩子：状态/入口

  protected override initMapState(): void {
    if (this.preview && isCiningSceneCarry(this.carry) && this.carry.run) {
      const run = normalizeRunState(this.carry.run);
      if (run) this.bag.write(run);
    }
    const carried = this.carry ? this.bag.adoptCiningCarry(this.carry) : null;
    // C5：`bag.cining()` 每次返回新对象 —— 只在进入时取一次，之后只改这一份工作副本。
    this.state = carried ?? this.bag.cining();
  }

  protected override afterStateLoaded(): void {
    /**
     * 开幕进入口径（纯函数 `decideCiningOpeningEntry`，邮件 uid=275）：
     * - 预览只有 `phase=opening` 才播（可反复看，不写盘）；
     * - 读档 / 战斗返场不播；旧档若未记 `openingSeen` 且已有本区进度，归约里已视作已看；
     * - 正式首次进入且 `openingSeen=false` 才播一次；播完/跳过在 `finishOpening()` 置真落盘。
     */
    const openingEntry = decideCiningOpeningEntry({
      preview: this.preview,
      previewPhase: this.previewPhase as CiningOpeningPreviewPhase,
      restored: this.restore !== null,
      battleReturn: this.returnData !== null,
      openingSeen: this.state.openingSeen,
    });
    if (openingEntry === 'skip-mark-seen' && !this.state.openingSeen) {
      this.state.openingSeen = true;
      this.bag.saveCining(this.state);
    }
    this.openingEntry = openingEntry;
  }

  protected override createRoom(): RoomDef {
    return ciningRoom(this.state);
  }

  protected override prepareFogMemory(): void {
    // 探索记忆：正式首次进入清空；战斗回来/读档/预览之外保留并合并存档里的格集合。
    const memoryId = this.room.id;
    // 换档/读档（restore）也清掉内存里的旧遮罩，再按该槽 state.explored 重建，避免混用上一槽的探索记忆。
    if (this.freshEntry || this.preview || this.restore !== null) clearFogMemory(memoryId);
    const memory = fogMemoryFor(memoryId);
    this.explored = memory.tiles;
    if (this.preview) this.explored.clear();
    for (const key of this.state.explored) this.explored.add(key);
    this.visible = new Set<string>();
  }

  protected override clearPreviewFogMemory(): void {
    clearFogMemory(this.room.id);
  }

  protected override setExploredInState(): void {
    setCiningExplored(this.state, this.explored);
  }

  protected override persistState(): boolean {
    return this.bag.saveCining(this.state);
  }

  protected override saveExploreCheckpoint(): void {
    // 检查点 `cining.explore`：进入自由探索即写（预览由 saveProgress 内部直接返回 false，不落盘）。
    if (!this.fromKunning) saveProgress('cining.explore', { preview: this.preview });
  }

  protected override onExploreReady(): void {
    if (this.openingEntry === 'play') this.startOpening();
  }

  protected override createWorldModules(): void {
    const ctx: CiningContext = {
      scene: this,
      room: this.room,
      state: this.state,
      bag: this.bag,
      player: this.player,
      preview: this.preview,
      reduced: this.reduced,
      visible: this.visible,
      visionRevision: 0,
      explored: this.explored,
      notify: (text: string) => this.notify(text),
      changed: () => this.changed(),
      battle: (request: CiningBattleRequest) => this.requestBattle(request),
      isWorldPaused: () => this.hardPaused() || this.enemies?.busy === true,
      now: () => this.time.now,
      guideEvent: (event: CiningGuideEvent) => this.handleGuideEvent(event),
      safeAreaTop: () => this.mvvm.root.safeAreaInsets.top,
    };
    if (this.preview || this.debug) {
      ctx.debugTeleport = (col: number, row: number) => this.teleportTo(col, row);
    }
    this.ctx = ctx;

    this.garden = new CiningGarden(this.ctx);
    // 白雾只在自由探索里画：构造时传当前 room 与记忆 id；几何由场景喂。
    this.fog = new CiningFog(this, this.room, {
      memoryId: this.room.id,
      reduced: this.reduced,
      preview: this.preview,
      clearMemory: false,
    });
    const keyFallback = tileCenter(this.room, CINING_POINTS.keyFallback[0], CINING_POINTS.keyFallback[1]);
    this.enemies = new CiningEnemies(this.ctx, { onExpel: () => this.handleExpel(), keyFallback });
    // C1 的冻结数据直接喂给 C4（缺点位/闸格由布局函数抛错，场景不保留兜底坐标）。
    const layout = ciningPuzzleLayoutFromPoints(CINING_POINTS, CINING_GATES, CINING_WATERWORKS);
    this.puzzles = new CiningPuzzles(this.ctx, this.enemies, layout);
    this.chests = new CiningChests(this.ctx);
  }

  protected override applyEntryPosition(): void {
    const player = this.player;
    let facing: Facing = this.room.spawn.facing;
    if (this.restore) {
      const plan = resolvePlayerRestore(this.room, KITCHEN_PLAYER_FOOT, this.restore.player);
      player.moveTo(plan.position, plan.facing, false, 0);
      facing = plan.facing;
      this.cameras.main.centerOn(plan.position.x, plan.position.y);
    } else if (this.returnData) {
      const ret = this.returnData;
      // 1) 先归约：胜利累加已清目标；keyEarned 只在这里置钥匙。失败不动已清/机关/箱子。
      // 预览与正式同一条归约：胜利累加 cleared、keyEarned 才置钥匙；失败保持原样。
      // 正式在保存前 commit、预览只写内存样本（由 FieldBag 的 preview 分支挡住）。
      const applied = applyCiningReturn(this.state, ret);
      // 遭遇 seed 结算：胜利清 pending（下一场分配新 serial），战败保留（重打同 seed）。
      this.settleEncounterSeed(ret.victory === true);
      this.lastBattleReturn = { victory: ret.victory, cleared: [...applied.cleared], keyEarned: applied.keyEarned };
      if (ret.victory) {
        this.notify(applied.keyEarned ? '取得双齿铜钥。' : '已清除交战的守卫。');
      } else {
        this.notify('败退，回到遇敌前的位置。');
      }
      // 2) 落点：遇敌点（世界像素）；不可站则找最近可站格。
      const point = ret.point;
      if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
        const heading = Number.isFinite(point.heading) ? (point.heading as number) : -Math.PI / 2;
        let pos: MapPoint = { x: point.x, y: point.y };
        if (!canStandAt(this.room, pos, KITCHEN_PLAYER_FOOT)) {
          const tile = worldToTile(this.room, pos);
          if (tile) {
            const near = this.nearestStandable(tile.col, tile.row);
            pos = tileCenter(this.room, near[0], near[1]);
          } else {
            pos = tileCenter(this.room, this.room.spawn.at[0], this.room.spawn.at[1]);
          }
        }
        facing = facingFromVector(Math.cos(heading), Math.sin(heading), 'up');
        this.headingRad = heading;
        player.moveTo(pos, facing, false, 0);
        this.cameras.main.centerOn(pos.x, pos.y);
      } else {
        const spawnPos = tileCenter(this.room, this.room.spawn.at[0], this.room.spawn.at[1]);
        player.moveTo(spawnPos, this.room.spawn.facing, false, 0);
        this.cameras.main.centerOn(spawnPos.x, spawnPos.y);
      }
      this.headingRad = facingToRadians(facing);
      // 3) 保存归约结果（预览不写盘；FieldBag 在 preview 下只写内存样本）。
      this.commitStateNow();
      this.enemies?.resumeAfterReturn(Math.max(REENTRY_GRACE_MS, 0));
    } else if (this.fromKunning) {
      // 从坤宁宫南门洞返回：落回北出口旁（可站格），朝南回到宫苑里。
      const exit = CINING_POINTS.exit;
      const near = this.nearestStandable(exit[0], exit[1]);
      const pos = tileCenter(this.room, near[0], near[1]);
      facing = 'down';
      player.moveTo(pos, facing, false, 0);
      this.cameras.main.centerOn(pos.x, pos.y);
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
    // 本次进入落点（邮件 uid=286）：读档/战斗返场/预览 spot/南门洞初始落点都取这里实际放下的位置。
    this.entryAnchor = captureExploreEntryAnchor(
      this.room,
      player.position,
      player.facing,
      this.headingRad,
    );
  }

  protected override resolvePreviewSpot(spot: string): CiningTile | null {
    const named = PREVIEW_SPOT_TILES[spot];
    if (named) return named;
    const lionMatch = /^lion([0-3])$/.exec(spot);
    if (lionMatch) return CINING_POINTS.lions[Number(lionMatch[1])] ?? null;
    if (spot !== 'lions') {
      const point: unknown = CINING_POINTS[spot as keyof typeof CINING_POINTS];
      if (Array.isArray(point) && point.length === 2 && typeof point[0] === 'number' && typeof point[1] === 'number') {
        return [point[0], point[1]];
      }
    }
    const pair = /^(-?\d+),(-?\d+)$/.exec(spot);
    if (pair) return [Number(pair[1]), Number(pair[2])];
    return null;
  }

  protected override readReturnPayload(data: unknown): CiningReturnData | null {
    return readCiningReturnPayload(data);
  }

  protected override readCarry(value: unknown): unknown | null {
    return isCiningSceneCarry(value) ? value : null;
  }

  protected override normalizePreviewPhase(raw: string | null | undefined): string {
    return normalizeCiningPreviewPhase(raw);
  }

  protected override readEntryFlags(data: unknown): void {
    if (isRecord(data) && data.fromKunning === true) this.fromKunning = true;
  }

  protected override hasAltEntry(): boolean {
    return this.fromKunning;
  }

  protected override resetMapEntryState(): void {
    this.fromKunning = false;
    this.openingEntry = 'none';
    this.lastBattleReturn = null;
    this.openingStage = 'idle';
    this.openingActor = 'zhou';
    this.openingNpc = 'offstage';
    this.openingBody = null;
    this.openingEunuch = null;
    this.openingEunuchWalk = null;
    this.openingMove = null;
    this.openingBubble = null;
    this.openingBubbleKind = null;
    this.openingAttackFx = null;
    this.openingStabTimer = null;
    this.openingPatDone = false;
    this.openingTurnPending = false;
    this.openingStabStarted = false;
    this.openingRunId = 0;
    this.openingLog = [];
    this.openingCueLog = [];
    this.activeGuideId = null;
    this.guideLog = [];
    this.guidePending = { mirrorRejected: false, lockRejected: false };
    this.forwardBlockArmed = true;
    this.forwardBlockCount = 0;
  }

  protected override resetMapTransientState(): void {
    this.activeGuideId = null;
    this.guideLog = [];
    this.guidePending = { mirrorRejected: false, lockRejected: false };
    this.forwardBlockArmed = true;
    this.forwardBlockCount = 0;
  }

  protected override destroyMapModules(): void {
    this.chests?.destroy();
    this.chests = null;
    this.puzzles?.destroy();
    this.puzzles = null;
    this.enemies?.destroy();
    this.enemies = null;
    this.fog?.destroy();
    this.fog = null;
    this.garden?.destroy();
    this.garden = null;
  }

  // ------------------------------------------------------------------ ExploreScene 钩子：移动/世界

  protected override sampleMovement(
    keyX: number,
    keyY: number,
    runHeld: boolean,
    sneak: boolean,
    stick: MapPoint,
    stickRunning: boolean,
    sensitivity: ControlSettings['sensitivity'],
  ): ExploreMovementSample {
    return kitchenMovement(keyX, keyY, runHeld, sneak, stick, stickRunning, sensitivity);
  }

  protected override playStepSfx(which: 'a' | 'b', options: { volume: number; rate: number }): void {
    audioDirector.playSfxAt(
      which === 'a' ? CH01_KITCHEN_ASSET_KEYS.audio.stepA : CH01_KITCHEN_ASSET_KEYS.audio.stepB,
      options,
    );
  }

  protected override onMovementStopped(): void {
    // 松开方向后重新武装开局分支阻止（邮件 uid=282）：按住不放不会连弹，松开再按才会再拦。
    this.forwardBlockArmed = true;
  }

  protected override applyMovementGuard(
    from: MapPoint,
    next: MapPoint,
    delta: { x: number; y: number },
  ): MapPoint {
    // 开局「先到前面看看」阶段（邮件 uid=282）：从中央通道试图拐进西/东分支时拦回中央一侧。
    // 纯判定 `ciningForwardEntryBlocked` 只拦「非分支 → 分支」的入口；已在分支内的旧档/异常摆位放行。
    const forwardBlocked = this.forwardGuardBlocks(from, next);
    if (!forwardBlocked) {
      this.forwardBlockArmed = true;
      return next;
    }
    // 斜向刚蹭到边界时允许沿中央一侧单轴滑动；两轴都被拦就原地不动。
    // 结果位置都来自 moveWithCollision（可站、不穿墙），绝不落进分支。
    const tryAxis = (dx: number, dy: number): MapPoint | null => {
      const next = moveWithCollision(this.room, from, { x: dx, y: dy }, KITCHEN_PLAYER_FOOT);
      return this.forwardGuardBlocks(from, next.position) ? null : next.position;
    };
    const xOnly = tryAxis(delta.x, 0);
    const yOnly = tryAxis(0, delta.y);
    const xDist = xOnly ? gaitDistance(from, xOnly) : -1;
    const yDist = yOnly ? gaitDistance(from, yOnly) : -1;
    if (xDist < 0 && yDist < 0) next = { x: from.x, y: from.y };
    else next = { ...(xDist >= yDist ? (xOnly as MapPoint) : (yOnly as MapPoint)) };
    // 周全阻止短句「先到前面看看吧。」：只在重新尝试（已武装）且安全态可播时弹一次；
    // 不写 `guidesSeen`（可重复），对话期间世界/输入冻结天然不会弹第二次。
    if (this.forwardBlockArmed && this.startForwardBlockDialogue()) {
      this.forwardBlockArmed = false;
    }
    return next;
  }

  /**
   * 开局「先到前面看看」阶段的左右分支软屏障（邮件 uid=282）：只拦「中央通道 → 西/东分支」
   * 的跨界一步（纯判定 `ciningForwardEntryBlocked`，G2 播完或已有左右线进度后恒为 false）。
   * 不碰 `RoomDef` 碰撞表，只影响玩家这一帧的位移结算。
   */
  private forwardGuardBlocks(from: MapPoint, to: MapPoint): boolean {
    if (!this.state || !this.room) return false;
    const fromTile = worldToTile(this.room, from);
    const toTile = worldToTile(this.room, to);
    if (!fromTile || !toTile) return false;
    return ciningForwardEntryBlocked(this.state, fromTile, toTile);
  }

  /**
   * 试图拐进左侧/右侧分支时的周全阻止短句（逐字「先到前面看看吧。」）：
   * - 复用引导对话面板（`this.dialogue`，对话期间 `hardPaused()` 冻结世界与输入）；
   * - 运行时段落 `forwardBlock`、`marks` 为空 —— **不写 `guidesSeen`**，可重复触发；
   * - 返回是否真的开播：被出招/被盯等安全态让位时返回 false，下一次尝试仍会拦。
   */
  private startForwardBlockDialogue(): boolean {
    if (!this.canPlayGuide()) return false;
    this.activeGuideId = 'forwardBlock';
    this.guideLog = [];
    this.forwardBlockCount += 1;
    this.notice.value = '';
    this.noticeUntil = 0;
    this.startDialogue(CINING_GUIDE_SCRIPTS.forwardBlock, () => {
      this.activeGuideId = null;
      // 结束时不再自动武装：必须松开方向或离开边界后重新尝试，才会再弹下一次。
    }, false);
    return true;
  }

  protected override updateActorModules(delta: number): void {
    this.enemies?.setPosture(this.sneak ? 0.55 : this.running ? 1.35 : 1);
    this.enemies?.update(delta);
  }

  protected override updateWorldModules(delta: number): void {
    this.puzzles?.update(delta);
    this.chests?.update();
    this.garden?.update(delta);
  }

  protected override performAttack(): void {
    if (this.enemies === null) return;
    // 邮件 uid=265：背刺 10 秒变身期间，同一颗 K / 底部「恢复」键立刻恢复原样并恢复攻击能力。
    if (this.enemies.restoreDisguise()) return;
    if (this.enemies.attackLabel === null) return;
    this.enemies.attack();
  }

  protected override hideAttackFeedback(): void {
    this.enemies?.hideAttackFeedback();
  }

  protected override onExpelled(): void {
    this.enemies?.resumeAfterExpel();
  }

  protected override onWarpFailed(): void {
    this.enemies?.resumeAfterReturn(800);
  }

  // ------------------------------------------------------------------ 交互 / 动作

  /**
   * 南夹道最南端门洞（[24,70]）的「返回御膳房」交互（邮件 uid=266）。
   *
   * 判定唯一真值 `ciningKitchenDoorReachable()`（`src/map/core/cining-kitchen-door.ts`）：
   * 站在门洞 1.5 格内即出现交互，不需要先完成任何机关；与机关的完成状态/坤宁宫出口无关。
   */
  private kitchenReturnAction(): { readonly label: string; readonly at: MapPoint; readonly run: () => void } | null {
    if (!this.room || !this.player) return null;
    const [col, row] = CINING_POINTS.kitchenReturn;
    const door = tileCenter(this.room, col, row);
    if (!ciningKitchenDoorReachable(this.player.position, door, this.room.tileSize)) return null;
    return {
      label: CINING_RETURN_KITCHEN_LABEL,
      at: door,
      run: () => this.leaveToKitchen(),
    };
  }

  /**
   * 桥上「观景」交互（G4-V，2026-12-25）：对应半桥已浮起可走、玩家站在桥面中段 1.2 格内。
   * 可重复的彩蛋交互，不改机关、不写进度；优先级排在返程门之后。
   */
  private observationAction(): { readonly label: string; readonly at: MapPoint; readonly run: () => void } | null {
    if (!this.room || !this.player || !this.state) return null;
    const spot = ciningObservationSpot(this.player.position, this.room.tileSize, this.room.origin, this.state);
    if (!spot) return null;
    return {
      label: CINING_OBSERVE_LABEL,
      at: spot.at,
      run: () => this.playObservation(),
    };
  }

  /** 交互动作选择：机关 > 地面拾取 > 宝箱 > 南门洞返回御膳房 > 桥上观景（契约顺序，不按距离抢）。 */
  protected override pickAction(): PickedExploreAction | null {
    if (!this.player) return null;
    const feet = this.player.position;
    const inReach = (at: MapPoint): boolean => Math.hypot(at.x - feet.x, at.y - feet.y) <= 195;
    const puzzle = this.puzzles?.action() ?? null;
    if (puzzle && inReach(puzzle.at)) {
      if (puzzle.label === CINING_PUZZLE_ACTION_LABELS.exit) {
        const g8Seen = this.state.guidesSeen.includes('g8');
        if (this.state.completed && g8Seen) {
          // G8 已播完：北出口动作变为「前往坤宁宫」，直接进下一节。
          return {
            action: { label: CINING_EXIT_LEAVE_LABEL, at: puzzle.at, run: () => this.leaveToKunning() },
            source: 'puzzle',
          };
        }
      }
      return { action: puzzle, source: 'puzzle' };
    }
    const pickup = this.enemies?.pickup() ?? null;
    if (pickup && inReach(pickup.at)) return { action: pickup, source: 'pickup' };
    const chest = this.chests?.action() ?? null;
    if (chest && inReach(chest.at)) return { action: chest, source: 'chest' };
    const kitchenReturn = this.kitchenReturnAction();
    if (kitchenReturn) return { action: kitchenReturn, source: 'return' };
    const observe = this.observationAction();
    if (observe) return { action: observe, source: 'observe' };
    return null;
  }

  /**
   * 从南门洞返回御膳房（邮件 uid=266）。
   *
   * - 先把本区状态（门桥/四狮/宝箱/已清怪/探索格）经 `commitStateNow()` 提交进周目（预览只写内存样本）；
   * - 走统一 `enterModule()` 门禁；目标御膳房收到 `{ fromCining: true }` 进入通关后的回传膳门态
   *   （预览另带 `preview: true`，全程不写存档/进度）；
   * - 转场期间用 `expelling` 冻结世界（同被逐出转场的闸门），失败可恢复。
   */
  private leaveToKitchen(): void {
    if (!this.ready || this.warping || this.expelling || this.pendingBattle !== null) return;
    this.commitStateNow();
    this.expelling = true;
    this.look.reset();
    this.currentAction = null;
    this.lastActionSource = null;
    this.interactAvailable.value = false;
    this.highlightRing?.setVisible(false);
    this.questMarkers?.hide();
    this.syncHud();
    const payload = this.preview ? { fromCining: true, preview: true } : { fromCining: true };
    void enterModule(this, 'ch01Kitchen', payload).catch((error: unknown) => {
      console.warn('[ch01-cining] 返回御膳房失败', error);
      this.expelling = false;
      this.syncHud();
    });
  }

  /**
   * 前往坤宁宫（北出口 / G8 播完自动调用）：
   * - `state.completed` 已由 `completeCiningExit()` 写清；
   * - `commitStateNow()` 提交本区状态（预览只写内存样本）后走统一 `enterModule()`；
   * - 失败可恢复（`expelling=false`），再次按北出口（「前往坤宁宫」）重试。
   */
  private leaveToKunning(): void {
    if (!this.ready || this.warping || this.expelling || this.pendingBattle !== null) return;
    this.commitStateNow();
    this.expelling = true;
    this.look.reset();
    this.currentAction = null;
    this.lastActionSource = null;
    this.interactAvailable.value = false;
    this.highlightRing?.setVisible(false);
    this.questMarkers?.hide();
    this.syncHud();
    const payload = this.preview ? { fromCining: true, preview: true } : { fromCining: true };
    void enterModule(this, 'ch01Kunning', payload).catch((error: unknown) => {
      console.warn('[ch01-cining] 前往坤宁宫失败', error);
      this.expelling = false;
      this.syncHud();
    });
  }

  // ------------------------------------------------------------------ 目标 / 任务文案

  protected override objectiveForFrame(): string {
    return ciningGuideObjective(this.state, this.puzzles?.objective() ?? DEFAULT_OBJECTIVE);
  }

  protected override questViewsForState(): readonly ReturnType<CiningPuzzles['questViews']>[number][] {
    // 开局「先到前面看看」阶段（邮件 uid=282）：机关阶段还没揭晓，不列出「照镜开西侧花门」等
    // 左右线任务，也不画指向西门的星标；G2 播完（或旧档已有左右线进度）后自动恢复。
    const views = this.state && ciningForwardGuidePending(this.state)
      ? []
      : (this.puzzles?.questViews() ?? []);
    return views;
  }

  // ------------------------------------------------------------------ 战场接线

  protected override requestBattle(request: CiningBattleRequest): boolean {
    return super.requestBattle(request);
  }

  protected override createBattleLaunch(request: CiningBattleRequest): CiningBattleLaunch {
    // carry：C5 的 `makeCiningCarry(run)` = `{ cining: 完整快照（含 20 箱已开记录） }`；
    // 预览再附整份 RunStateV1 内存样本（返场不退回初始周目），战斗只存不读、原样带回。
    const run = this.bag.read();
    const base = makeCiningCarry(run);
    const carry: CiningCarry = this.preview ? { ...base, run } : { ...base };
    return toCiningBattleLaunch(request, {
      preview: this.preview,
      // 正式：持久化、逐场推进的确定性 seed（不再恒为 ExploreScene 的 1）；
      // 预览：透传当前舞台 seed，不写周目。
      seed: this.resolveEncounterSeed(request),
      carry,
    });
  }

  /**
   * 本场慈宁宫普通遭遇的确定性 seed。
   *
   * 正式模式把 serial / pending 写进 `run.maps.ciningEncounter`（与 `maps.cining` 进度快照分开）：
   * 同一 source 再解析（战败重打 / 读档重触发）复用不重掷；胜利结算后下一场（含同组巡逻重刷）
   * 分配新 serial → 新 seed。预览直接透传 `this.seed`，不写正式周目。
   */
  private resolveEncounterSeed(request: CiningBattleRequest): number {
    if (this.preview) return this.seed;
    const run = this.bag.read();
    const resolved = resolveMapEncounterSeed(this.bag.mapSnapshot(MAP_ENCOUNTER_MAP_IDS.cining), {
      scope: 'cining',
      chestSeed: run.chestSeed ?? 0,
      source: ciningEncounterSourceKey(request),
    });
    if (resolved.changed && !this.bag.saveMapSnapshot(MAP_ENCOUNTER_MAP_IDS.cining, resolved.state)) {
      console.warn('[ch01-cining] 遭遇种子序列保存失败，本次使用派生种子');
    }
    return resolved.record.seed;
  }

  /** 战斗返场结算遭遇 seed：胜利清 pending（下一场重新分配 serial）；战败保留（重打同 seed）。 */
  private settleEncounterSeed(victory: boolean): void {
    if (this.preview) return;
    const settled = settleMapEncounterSeed(this.bag.mapSnapshot(MAP_ENCOUNTER_MAP_IDS.cining), victory);
    if (settled.changed && !this.bag.saveMapSnapshot(MAP_ENCOUNTER_MAP_IDS.cining, settled.state)) {
      console.warn('[ch01-cining] 遭遇种子结算保存失败');
    }
  }

  protected override enterBattleScene(launch: CiningBattleLaunch): Promise<unknown> {
    return enterModule(this, 'battleCining', launch);
  }

  protected override writeSaveSlot(slot: SaveSlotId, payload: ExploreSaveSlotPayload): SaveWriteResult {
    return saveCiningSlot({ slot, ...payload });
  }

  protected override openExitConfirmModal(callbacks: { onTitle: () => void; onClose?: () => void }): ModalHandle {
    return openKitchenExitConfirm(this.mvvm, callbacks);
  }

  // ------------------------------------------------------------------ 地图

  /** 区域地图控制器：与御膳房共用同一份画布绘制 / 屏幕层覆盖层 / 防误触与关闭逻辑。 */
  private openMap(): void {
    if (this.mapOpen || this.hardPaused() || this.enemies?.busy === true) return;
    const view: CiningMapView = {
      room: this.room,
      state: this.state,
      explored: this.explored,
      visible: this.visible,
      player: this.player.position,
      facing: this.player.facing,
      gates: CINING_GATES,
      zones: CINING_ZONES,
      lions: CINING_POINTS.lions,
      exit: CINING_POINTS.exit,
    };
    // 公共 `AreaMapController`：同签名 + 纹理还在 → 复用；否则 `drawAreaMap` 重拼 8 块地形贴图。
    const opened = this.areaMap().open({
      textureKey: CINING_MAP_TEXTURE_KEY,
      title: `${this.room.title} · 地图`,
      signature: ciningMapSignature(view),
      draw: ciningAreaMapDrawSpec(view),
    });
    if (!opened) {
      this.notify('地图绘制失败');
      return;
    }
    this.look.reset();
    this.syncHud();
  }

  protected override openMapForDebug(): void {
    this.openMap();
  }

  // ------------------------------------------------------------------ 界面内容（HUD）

  protected override content(): void {
    buildCiningHud({
      controls: controlSettings(this.preview),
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
      makeIcon: (key, size, tint) => this.add.image(0, 0, key).setOrigin(0, 0).setDisplaySize(size, size).setTint(tint),
    });
  }

  // ------------------------------------------------------------------ 开幕（邮件 uid=275）

  private openingTileCenter(tile: readonly [number, number]): MapPoint {
    return tileCenter(this.room, tile[0], tile[1]);
  }

  /**
   * 切换主角的**世界外观**：
   * - oldMai / eunuch：隐藏玩家本体贴图，用 `CiningDisguiseBody`（老麦/太监八向站走 + 脚底阴影）顶在脚底；
   * - zhou：销毁替身、恢复玩家本体贴图并同步姿态。
   */
  private spawnOpeningActor(actor: CiningOpeningActor): void {
    this.openingActor = actor;
    this.openingBody?.destroy();
    this.openingBody = null;
    if (actor === 'zhou') {
      // 串帧复位只由公共 ExploreAttackController 负责（cancel/destroy 会 setStrikeOverride(false)）。
      this.openingAttackFx?.cancel();
      this.player.display?.setVisible(true);
      this.player.moveTo(this.player.position, this.player.facing, false, 0);
      return;
    }
    const body = new CiningDisguiseBody(
      this,
      actor === 'oldMai' ? 'oldMai' : 'eunuch',
      this.room.size[1] * this.room.tileSize,
    );
    body.setVisible(true);
    body.setFacing(this.player.facing);
    body.update(0, this.player.position);
    this.openingBody = body;
    this.player.display?.setVisible(false);
  }

  private startOpening(): void {
    if (this.openingActive) return;
    this.openingActive = true;
    this.openingFinished = false;
    this.openingStage = 'idle';
    this.openingLog = [];
    this.openingCueLog = [];
    this.openingRunId = this.lifecycle.runId;
    this.openingNpc = 'offstage';
    this.openingPatDone = false;
    this.openingTurnPending = false;
    this.openingStabStarted = false;
    this.openingEunuchStepsAcc = 0;
    this.openingEunuchStepFlip = false;
    this.look.reset();
    this.currentAction = null;
    this.lastActionSource = null;
    this.interactAvailable.value = false;
    this.highlightRing?.setVisible(false);
    this.questMarkers?.hide();
    this.alertBar?.hide();
    this.enemies?.hideAttackFeedback();
    this.setJoystickVisible(false);
    /**
     * 开场落点在地图最南端，正常相机边界会把玩家压在画面底部、被对话面板盖住。
     * 开幕期间把相机下边界临时放宽一屏并居中到玩家上方一点（只挪相机位置、不改 zoom），
     * 让主角（老麦形象）与前方 2 格的太监都完整露在对话框上方；收尾恢复原边界。
     */
    const viewport = getViewportPlan();
    this.cameras.main.setBounds(
      0,
      0,
      this.room.size[0] * this.room.tileSize,
      this.room.size[1] * this.room.tileSize + viewport.designHeight,
    );
    this.cameras.main.centerOn(this.player.position.x, this.player.position.y - 40);
    this.objective.value = '';
    this.portrait ??= new DialoguePortrait(this, this.reduced);
    this.openingBubble = new EmotionBubble(this, this.reduced);
    this.openingAttackFx = new ExploreAttackController(this, {
      reduced: () => this.reduced,
      topReserve: () => this.mvvm.root.safeAreaInsets.top,
    });
    // 进场第一句：主角就是老麦形象（御膳房结尾善变成老麦并端菜出门）。
    this.spawnOpeningActor(openingActorAt(0));
    this.startDialogue(CINING_OPENING_LINES, () => this.finishOpening('complete'), true);
    this.syncHud();
  }

  /** 单句开始时按纯逻辑时间线执行演出节拍；不在这里写索引 if 链。 */
  private onOpeningBeatLine(index: number): void {
    if (this.openingBubbleKind === 'surprised' && index > CINING_OPENING_INDEXES.eunuchTurn) {
      this.hideOpeningBubble();
    }
    if (this.openingBubbleKind === 'annoyed' && index > CINING_OPENING_INDEXES.eunuchSneer) {
      this.hideOpeningBubble();
    }
    for (const cue of openingCuesAt(index)) this.runOpeningCue(cue);
  }

  private runOpeningCue(cue: CiningOpeningCue): void {
    this.openingCueLog.push({ cue, at: Math.round(this.time.now) });
    switch (cue) {
      case 'eunuch-cross':
        this.beginOpeningEunuchCross();
        break;
      case 'approach-pat':
        this.beginOpeningApproach();
        break;
      case 'eunuch-turn':
        this.beginOpeningTurn();
        break;
      case 'eunuch-sneer':
        this.beginOpeningSneer();
        break;
      case 'revert-stab':
        this.beginOpeningRevertStab();
        break;
      case 'transform-eunuch':
        this.beginOpeningTransform();
        break;
    }
  }

  private spawnOpeningEunuch(): void {
    if (this.openingEunuch) return;
    const body = new CiningDisguiseBody(this, 'eunuch', this.room.size[1] * this.room.tileSize);
    body.setVisible(true);
    this.openingEunuchPos = this.openingTileCenter(CINING_OPENING_STAGE.eunuchFrom);
    body.setFacing(CINING_OPENING_STAGE.eunuchWalkFacing);
    body.update(0, this.openingEunuchPos);
    this.openingEunuch = body;
  }

  private showOpeningBubble(kind: 'surprised' | 'annoyed', pinned: boolean): void {
    if (!this.openingBubble) return;
    this.openingBubbleKind = kind;
    const at = this.openingEunuchPos;
    this.openingBubble.show(
      kind,
      at.x,
      at.y - 230,
      pinned ? 0 : 900,
      pinned ? { pinned: true } : undefined,
    );
  }

  private hideOpeningBubble(): void {
    this.openingBubble?.hide();
    this.openingBubbleKind = null;
  }

  private beginOpeningEunuchCross(): void {
    this.spawnOpeningEunuch();
    const from = this.openingTileCenter(CINING_OPENING_STAGE.eunuchFrom);
    const to = this.openingTileCenter(CINING_OPENING_STAGE.eunuchStop);
    this.openingNpc = 'walking';
    this.openingStage = 'cross';
    this.openingEunuchPos = { ...from };
    this.openingEunuch?.setFacing(CINING_OPENING_STAGE.eunuchWalkFacing);
    this.openingEunuch?.update(0, from);
    this.openingEunuchWalk = {
      from: { ...from },
      to: { ...to },
      duration: CINING_OPENING_STAGE.eunuchWalkMs,
      elapsed: 0,
    };
  }

  private beginOpeningApproach(): void {
    this.spawnOpeningEunuch();
    // 若太监还在走：直接收步到停点，别让主角追着一个还在走的人拍背。
    if (this.openingEunuchWalk) {
      const walk = this.openingEunuchWalk;
      this.openingEunuchWalk = null;
      this.openingEunuchPos = { ...walk.to };
      this.openingEunuch?.setFacing(CINING_OPENING_STAGE.eunuchWalkFacing);
      this.openingEunuch?.update(0, this.openingEunuchPos);
    }
    this.openingNpc = 'approached';
    this.openingStage = 'approach';
    const points: MapPoint[] = [
      { ...this.player.position },
      ...CINING_OPENING_STAGE.playerApproachPath.map((tile) => this.openingTileCenter(tile)),
    ];
    this.openingMove = {
      points,
      total: Math.max(1, polylineLength(points)),
      duration: CINING_OPENING_STAGE.playerApproachMs,
      facing: CINING_OPENING_STAGE.playerPatFacing,
      onDone: () => this.completeOpeningApproach(),
      elapsed: 0,
    };
  }

  private completeOpeningApproach(): void {
    if (!this.openingActive) return;
    this.openingStage = 'pat';
    this.openingPatDone = true;
    this.openingNpc = 'approached';
    this.openingBody?.setFacing(CINING_OPENING_STAGE.playerPatFacing);
    this.openingBody?.playBump(16, -3, CINING_OPENING_STAGE.patMs, this.reduced);
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.stepB, { volume: 0.24, rate: 1.12 });
    if (this.openingTurnPending) {
      this.openingTurnPending = false;
      this.beginOpeningTurn();
    }
  }

  private beginOpeningTurn(): void {
    if (!this.openingPatDone && this.openingMove !== null) {
      this.openingTurnPending = true;
      return;
    }
    this.openingNpc = 'turned';
    this.openingStage = 'talk';
    this.openingEunuch?.setFacing(CINING_OPENING_STAGE.eunuchTurnFacing);
    this.openingEunuch?.update(0, this.openingEunuchPos);
    const current = this.dialogue?.state.lineIndex ?? CINING_OPENING_INDEXES.eunuchTurn;
    // 正常节奏：惊叹号气泡钉在「欸？」这句（太监被拍背回头）期间；点太快晚到则短暂显示。
    this.showOpeningBubble('surprised', current <= CINING_OPENING_INDEXES.eunuchTurn);
  }

  private beginOpeningSneer(): void {
    this.openingStage = 'talk';
    this.openingNpc = 'turned';
    this.openingEunuch?.setFacing(CINING_OPENING_STAGE.eunuchTurnFacing);
    this.openingEunuch?.update(0, this.openingEunuchPos);
    this.showOpeningBubble('annoyed', true);
  }

  private beginOpeningRevertStab(): void {
    if (this.openingStabStarted) return;
    this.openingStabStarted = true;
    this.openingStage = 'stab';
    this.openingNpc = 'struck';
    this.hideOpeningBubble();
    this.openingMove = null;
    // 「太监哼了一声，转身就要走」：转回面朝东（背对主角）；「你突然变回了原本的模样」：收回老麦替身。
    this.openingEunuch?.setFacing(CINING_OPENING_STAGE.eunuchWalkFacing);
    this.openingEunuch?.update(0, this.openingEunuchPos);
    this.spawnOpeningActor('zhou');
    const runId = this.openingRunId;
    this.openingStabTimer?.remove(false);
    this.openingStabTimer = this.time.delayedCall(this.reduced ? 0 : 180, () => {
      this.openingStabTimer = null;
      if (!this.lifecycle.isLive(runId) || !this.openingActive || !this.openingStabStarted) return;
      const fx = this.openingAttackFx;
      if (!fx) return;
      // 复用公共 ExploreAttackController：冲刺 → CH01_Q_BACKSTAB 8 帧逐帧刺击 → 命中帧红闪/白闪/斜斩/冲击环/火花。
      fx.play({
        player: this.player,
        from: { ...this.player.position },
        target: { ...this.openingEunuchPos },
        tileSize: this.room.tileSize,
        targetActor: this.openingEunuch,
        onHit: () => {
          if (!this.openingActive) return;
          this.openingEunuch?.playHit(this.reduced);
        },
        onComplete: () => {
          if (!this.openingActive) return;
          this.openingStage = 'talk';
        },
      });
    });
  }

  private beginOpeningTransform(): void {
    this.openingStage = 'transform';
    this.openingNpc = 'gone';
    this.hideOpeningBubble();
    this.openingStabTimer?.remove(false);
    this.openingStabTimer = null;
    this.openingAttackFx?.cancel();
    this.openingMove = null;
    // 真太监退场，主角换成太监替身；善变音效由这句台词的 `sfx` 播放，白闪遵守 reduced 降级。
    this.openingEunuch?.destroy();
    this.openingEunuch = null;
    this.spawnOpeningActor('eunuch');
    if (!this.reduced) this.cameras.main.flash(160, 235, 250, 255);
  }

  protected override updateOpening(dtMs: number): void {
    if (!this.openingActive) return;
    if (
      this.mvvm.modal.top !== null ||
      this.menuModal?.open === true ||
      this.exitModal?.open === true ||
      this.questPanel?.open === true ||
      this.historyModal?.open === true
    ) {
      return;
    }
    if (!this.reading.pressed && !this.story.blocked) {
      if (this.story.due(dtMs)) {
        this.advanceDialogue();
        if (!this.openingActive) return;
      } else if (this.dialogue) {
        this.handleDialogueEvents(this.dialogue.tick(dtMs));
        if (!this.openingActive) return;
      }
    }
    this.updateOpeningMove(dtMs);
    if (!this.openingActive) return;
    this.updateOpeningEunuchWalk(dtMs);
    this.openingBody?.update(dtMs, this.player.position);
    if (this.openingBubbleKind !== null && this.openingBubble) {
      this.openingBubble.follow(this.openingEunuchPos.x, this.openingEunuchPos.y - 230);
    }
  }

  private updateOpeningMove(dtMs: number): void {
    const move = this.openingMove;
    if (!move) return;
    move.elapsed = Math.min(move.duration, move.elapsed + Math.max(0, dtMs));
    const ratio = move.duration <= 0 ? 1 : move.elapsed / move.duration;
    const pos = pointAlongPolyline(move.points, move.total * ratio);
    const previous = this.player.position;
    const moved = gaitDistance(previous, pos);
    const walking = move.elapsed < move.duration && moved > 0.001;
    this.player.moveTo(pos, move.facing, walking, dtMs);
    if (moved > 0.05) this.advanceFootsteps(moved);
    if (move.elapsed >= move.duration) {
      this.openingMove = null;
      const last = move.points[move.points.length - 1] ?? pos;
      this.player.moveTo(last, move.facing, false, 0);
      move.onDone();
    }
  }

  private updateOpeningEunuchWalk(dtMs: number): void {
    const walk = this.openingEunuchWalk;
    if (!walk) return;
    walk.elapsed = Math.min(walk.duration, walk.elapsed + Math.max(0, dtMs));
    const ratio = walk.duration <= 0 ? 1 : walk.elapsed / walk.duration;
    const pos = {
      x: Phaser.Math.Linear(walk.from.x, walk.to.x, ratio),
      y: Phaser.Math.Linear(walk.from.y, walk.to.y, ratio),
    };
    const moved = gaitDistance(this.openingEunuchPos, pos);
    this.openingEunuchPos = pos;
    this.openingEunuch?.update(dtMs, pos);
    if (moved > 0.05) {
      this.openingEunuchStepsAcc += moved;
      if (this.openingEunuchStepsAcc >= 78) {
        this.openingEunuchStepsAcc %= 78;
        this.openingEunuchStepFlip = !this.openingEunuchStepFlip;
        audioDirector.playSfxAt(
          this.openingEunuchStepFlip ? CH01_KITCHEN_ASSET_KEYS.audio.stepB : CH01_KITCHEN_ASSET_KEYS.audio.stepA,
          { volume: 0.13, rate: this.openingEunuchStepFlip ? 1.06 : 1 },
        );
      }
    }
    if (walk.elapsed >= walk.duration) {
      this.openingEunuchWalk = null;
      this.openingEunuchPos = { ...walk.to };
      this.openingEunuch?.setFacing(CINING_OPENING_STAGE.eunuchWalkFacing);
      this.openingEunuch?.update(0, this.openingEunuchPos);
      if (this.openingNpc === 'walking') this.openingNpc = 'stopped';
    }
  }

  /**
   * 开幕唯一收尾（自然播完 / 跳过 / 场景销毁共用，幂等）：
   * 清替身/气泡/延时器/立绘、恢复玩家本体、置已看标记（正式落盘 / 预览仅内存样本）、
   * 把控制权还给自由探索。跳过与自然过完走同一条路径。
   */
  protected override finishOpening(reason: 'complete' | 'skip'): void {
    if (!this.openingActive) return;
    if (!this.lifecycle.isLive(this.openingRunId)) return;
    this.openingStage = 'done';
    this.openingFinished = true;
    this.openingActive = false;
    this.disposeOpeningObjects();
    this.openingActor = 'zhou';
    this.openingNpc = 'gone';
    this.story.reset();
    this.releaseUiFocus();
    // 已看过开幕：正式进入写入 run.cining.openingSeen；预览只写 FieldBag 内存样本，不碰 localStorage。
    this.state.openingSeen = true;
    this.commitStateNow();
    // 恢复相机边界与探索目标：交还自由探索。
    this.cameras.main.setBounds(
      0,
      0,
      this.room.size[0] * this.room.tileSize,
      this.room.size[1] * this.room.tileSize,
    );
    this.cameras.main.centerOn(this.player.position.x, this.player.position.y);
    this.player.moveTo(this.player.position, this.player.facing, false, 0);
    this.sneak = false;
    this.sneakOn.value = false;
    this.sneakReady.value = false;
    this.updateVision(0, true);
    this.enemies?.resumeAfterReturn(REENTRY_GRACE_MS);
    /**
     * 邮件 uid=277 第 2 条：按剧情刺杀太监后，进入自由探索时赐予 10 秒玩法层太监善变
     * （HUD 显示「善变 太监 + 倒计时」，到点/按恢复回周全本体；不是掌花太监、不落盘）。
     * 自然播完与「跳过」走同一个收尾：跳过只是快进同一段既成剧情，同样给这 10 秒；
     * 读档 / 战斗返场 / 再次进入不经过这里（openingEntry !== 'play'），不会重复触发。
     */
    this.enemies?.beginStoryEunuchDisguise();
    this.updateNear();
    this.syncHud();
    void reason;
  }

  /** 销毁全部过场对象与延时器（不写状态）；finishOpening 与 SHUTDOWN 共用。 */
  protected override disposeOpeningObjects(): void {
    this.openingStabTimer?.remove(false);
    this.openingStabTimer = null;
    this.openingAttackFx?.cancel();
    this.openingAttackFx?.destroy();
    this.openingAttackFx = null;
    this.openingBody?.destroy();
    this.openingBody = null;
    this.openingEunuch?.destroy();
    this.openingEunuch = null;
    this.openingBubble?.destroy();
    this.openingBubble = null;
    this.openingBubbleKind = null;
    this.openingEunuchWalk = null;
    this.openingMove = null;
    this.openingPatDone = false;
    this.openingTurnPending = false;
    this.openingStabStarted = false;
    this.openingEunuchStepsAcc = 0;
    this.openingEunuchStepFlip = false;
    this.cancelAutoAdvance();
    this.dialogue = null;
    this.dialogueOnDone = null;
    this.dialogueVisible.value = false;
    this.dialogueSpeaker.value = '';
    this.dialogueTone.value = 'default';
    this.dialogueText.value = '';
    this.dialogueHint.value = '继续';
    this.dialoguePageIndex.value = 0;
    this.dialoguePageCount.value = 1;
    this.portrait?.hide();
    // 任何收尾都不让玩家停在替身/串帧里：本体贴图放回并同步姿态。
    this.player?.display?.setVisible(true);
    this.player?.sync();
  }

  // ------------------------------------------------------------------ 对话面板（与寝室/御膳房同一套）

  // ------------------------------------------------------------------ 对话行回调

  protected override onDialogueLine(event: DialogueEvent & { type: 'line' }): void {
    if (this.openingActive && this.openingRunId === this.lifecycle.runId) {
      this.openingLog.push({
        lineIndex: event.index,
        speaker: event.line.speaker ?? '',
        text: event.line.text,
      });
      this.onOpeningBeatLine(event.index);
    } else if (this.activeGuideId !== null) {
      this.guideLog.push({
        id: this.activeGuideId,
        lineIndex: event.index,
        speaker: event.line.speaker ?? '',
        text: event.line.text,
      });
    }
  }

  // ------------------------------------------------------------------ 后续解谜引导（ch01-cining-guide）

  /** 机关模块抛出的瞬时交互被拒事件（照镜被拒 / 无钥开锁被拒）先入队，帧末按安全态弹出。 */
  private handleGuideEvent(event: CiningGuideEvent): void {
    if (event === 'mirror-rejected') this.guidePending.mirrorRejected = true;
    else if (event === 'lock-rejected') this.guidePending.lockRejected = true;
  }

  /**
   * 当前是否适合弹出引导对话：自由可操作、不在追击/警觉、不在出招/锁定态。
   * 被挡期间条件不满足就延后到安全时再播（不丢事件；常驻触发每帧重判）。
   *
   * 善变状态（背刺 10 秒伪装 / 开局 `story:eunuch` 太监善变 / 金吾卫善变）**不阻塞**任何引导触发
   * （邮件 uid=280 用户口径：「善变状态一般情况下不应该影响对话、剧情的触发」）。
   * 对话打开期间世界冻结（`hardPaused()` 含 `this.dialogue !== null`），`enemies.update()`
   * 不推进，变身倒计时自然冻结；对话播完后从剩余时间继续倒数。
   */
  private canPlayGuide(): boolean {
    if (!this.ready || this.dialogue !== null || this.openingActive) return false;
    if (this.hardPaused()) return false;
    const enemies = this.enemies;
    if (enemies && (enemies.busy || enemies.underWatch)) return false;
    return true;
  }

  /**
   * 引导触发收敛（自由探索每帧末尾调一次）：
   * 1. 清掉过期瞬时事件（门已开 / 该段已看过）；
   * 2. 瞬时被拒事件优先（照镜被拒 → G3-W；无钥开锁 → G3-E 分支 A）；
   * 3. 常驻状态/位置触发 `nextCiningGuide()`（G1/G2/G3-W-R/G4-W/G4-E/G5/G3-E-B/G6/G7/G8）。
   *
   * 善变状态不再作为门控（邮件 uid=280）：开局 10 秒太监善变中走到 G1 触发区立即弹出；
   * 对话期间世界冻结，变身倒计时不被消耗，播完从剩余时间继续倒数。
   */
  protected override flushGuideTriggers(): void {
    if (!this.state || !this.player || !this.room) return;
    const state = this.state;
    if (state.westDoor || state.guidesSeen.includes('g3w')) this.guidePending.mirrorRejected = false;
    if (state.eastDoor || state.guidesSeen.includes('g3e')) this.guidePending.lockRejected = false;
    if (!this.canPlayGuide()) return;
    if (this.guidePending.mirrorRejected) {
      this.guidePending.mirrorRejected = false;
      const plan = ciningRejectedGuidePlan('mirror-rejected', state);
      if (plan) {
        this.startGuideDialogue(plan.id, plan.marks, plan.lines);
        return;
      }
    }
    if (this.guidePending.lockRejected) {
      this.guidePending.lockRejected = false;
      const plan = ciningRejectedGuidePlan('lock-rejected', state);
      if (plan) {
        this.startGuideDialogue(plan.id, plan.marks, plan.lines);
        return;
      }
    }
    const tile = worldToTile(this.room, this.player.position);
    const plan = nextCiningGuide(state, tile, this.enemies?.disguiseId ?? null, {
      lionsSettled: this.puzzles?.lionsSettled ?? true,
    });
    if (plan) this.startGuideDialogue(plan.id, plan.marks, plan.lines);
  }

  /**
   * 播一段引导对话；自然播完或跳过都走 `finishDialogue()` → 同一个 `onDone`：
   * 把 `marks` 写入 `state.guidesSeen` 并提交（预览只写内存样本、不落盘）。
   * `important=false`：短引导不弹「未读完确认」框，跳过一步到位。
   */
  private startGuideDialogue(
    id: CiningGuideRuntimeTag,
    marks: readonly CiningGuideId[],
    lines: readonly DialogueLine[],
  ): void {
    if (!this.canPlayGuide()) return;
    this.activeGuideId = id;
    this.guideLog = [];
    // 引导对话框接住刚才的短通知内容（若干段的首句就是同一件事的展开），避免上下同时重复一行。
    this.notice.value = '';
    this.noticeUntil = 0;
    this.startDialogue(lines, () => {
      this.activeGuideId = null;
      let dirty = false;
      for (const mark of marks) {
        if (!this.state.guidesSeen.includes(mark)) {
          this.state.guidesSeen.push(mark);
          dirty = true;
        }
      }
      if (dirty) this.commitStateNow();
      // G8 播完（自然或跳过）→ 直接穿过北宫门进入坤宁宫（预览同样不写盘）。
      if (id === 'g8') this.leaveToKunning();
    }, false);
  }

  /**
   * G4-V · 桥上观景：可重复彩蛋交互，不写 `guidesSeen`、不改机关状态。
   * 与其它引导同一口径（邮件 uid=280）：善变状态不阻塞，桥面可用且走到观景半径即可触发。
   */
  private playObservation(): void {
    if (!this.canPlayGuide()) return;
    this.startGuideDialogue('observe', [], CINING_GUIDE_SCRIPTS.observe);
  }

  // ------------------------------------------------------------------ 对话面板（与寝室/御膳房同一套）

  // ------------------------------------------------------------------ 调试钩子 / 快照

  protected override debugPreviewActions(): Record<string, unknown> {
    return {
      /** DEV 预览：直接设地图警觉度 0–100（截图/验收「相同警觉值对比」「满格吐出」用；不写盘）。 */
      setExposure: (value: number): unknown => {
        this.enemies?.setExposureForPreview(Number(value));
        this.syncExposureBar();
        return this.debugSnapshot();
      },
    };
  }

  protected override debugSnapshot(): unknown {
    const player = this.player;
    const controls = controlSettings(this.preview);
    const tile = player ? worldToTile(this.room, player.position) : null;
    const [kitchenCol, kitchenRow] = CINING_POINTS.kitchenReturn;
    const kitchenDoor = this.room ? tileCenter(this.room, kitchenCol, kitchenRow) : null;
    const dbg = this.enemies?.debug() as Record<string, unknown> | undefined;
    const attackFx = (dbg?.attackFx ?? null) as {
      badgeText?: string;
      ringVisible?: boolean;
      ringAlpha?: number | null;
      lockVisible?: boolean;
      badgeScale?: number | null;
      strikePlaying?: boolean;
      strikeFrame?: number;
    } | null;
    return {
      module: 'ch01Cining',
      sceneKey: SCENE_KEYS.ch01Cining,
      preview: this.preview,
      reduced: this.reduced,
      phase: this.openingActive ? 'opening' : 'explore',
      ready: this.ready,
      roomId: this.room?.id ?? null,
      roomSize: this.room ? [...this.room.size] : null,
      tileSize: this.room?.tileSize ?? null,
      player: player
        ? {
            x: Math.round(player.position.x * 100) / 100,
            y: Math.round(player.position.y * 100) / 100,
            col: tile?.col ?? null,
            row: tile?.row ?? null,
            facing: player.facing,
            heading: Math.round(this.headingRad * 1000) / 1000,
            crouching: player.isCrouching,
          }
        : null,
      state: this.state ? { ...this.state, lions: [...this.state.lions], cleared: [...this.state.cleared] } : null,
      explored: this.explored.size,
      visible: this.visible.size,
      fogRevision: this.fog?.revision ?? 0,
      objective: this.objective.value,
      notice: this.notice.value,
      lastNotice: this.lastNotice,
      lastActionSource: this.lastActionSource,
      questMarker: this.questMarkers?.state ?? null,
      puzzleMarker: this.puzzles?.marker() ?? null,
      questSummary: this.questSummary.value,
      questsAvailable: this.questsAvailable.value,
      trackedQuestId: this.tracking.trackedId,
      tracking: { ...this.tracking },
      /** 跟踪（邮件 uid=292）：状态/目标/距离/跟随点/结束原因，验收只读。 */
      track: this.trackDebug(),
      quests: this.questViews.map((quest) => ({
        id: quest.id,
        title: quest.title,
        status: quest.status,
        targetLabel: quest.targetLabel,
        target: quest.target,
      })),
      questPanelOpen: this.questPanel?.open === true,
      questPanelView: this.questPanel?.view ?? null,
      questPanelSelected: this.questPanel?.selectedId ?? null,
      questPanelTracked: this.questPanel?.trackedId ?? null,
      interactLabel: this.interactLabel.value,
      interactAvailable: this.interactAvailable.value,
      /** 南门洞「返回御膳房」（邮件 uid=266）：门洞格 + 当前是否在可交互半径内。 */
      kitchenReturn: {
        at: [kitchenCol, kitchenRow],
        reachable: player !== null && kitchenDoor !== null
          && ciningKitchenDoorReachable(player.position, kitchenDoor, this.room.tileSize),
      },
      attackLabel: this.attackLabel.value,
      attackAvailable: this.attackAvailable.value,
      attackState: this.attackState.value,
      backstabDisguised: this.backstabDisguised.value,
      attackSlot: this.enemies?.attackSlot ?? 'attack',
      /** 攻击锁定反馈 / 出招时间线快照（公共控制器；验收只读）。 */
      attackBadgeText: attackFx?.badgeText ?? '',
      attackRingVisible: attackFx?.ringVisible === true,
      attackRingAlpha: attackFx?.ringAlpha ?? null,
      attackLockVisible: attackFx?.lockVisible === true,
      attackBadgeScale: attackFx?.badgeScale ?? null,
      attackStrikePlaying: attackFx?.strikePlaying === true,
      attackStrikeFrame: attackFx?.strikeFrame ?? -1,
      sneak: this.sneak,
      sneakReady: this.sneakReady.value,
      sneakHint: this.sneakHint.value,
      running: this.running,
      moveSpeed: Math.round(this.moveSpeed),
      stickRunning: this.stickRunning,
      stickVector: this.joystick ? { x: Math.round(this.joystick.vector.x * 1000) / 1000, y: Math.round(this.joystick.vector.y * 1000) / 1000 } : null,
      layout: controls.layout,
      hand: controls.hand,
      stickMode: effectiveStick(controls),
      controlEnabled: this.joystick?.isEnabled ?? null,
      mapOpen: this.mapOpen,
      menuOpen: this.menuModal?.open === true,
      warping: this.warping,
      pendingBattle: this.pendingBattle !== null,
      expelling: this.expelling,
      /** 本次进入落点（内存，邮件 uid=286）：满格送回的目标，验收只读。 */
      entryAnchor: this.entryAnchor ? { ...this.entryAnchor } : null,
      /** 公共顶部警觉条快照（几何/显隐/危急文案，验收只读）。 */
      alertBar: this.alertBar?.debug() ?? null,
      lastBattleReturn: this.lastBattleReturn,
      exposure: this.enemies?.exposure ?? 0,
      disguiseId: this.enemies?.disguiseId ?? null,
      disguiseLabel: this.enemies?.disguiseLabel ?? null,
      /** 是否带掌花太监身份（剧情赐予的太监善变应为 false；铜镜验身只认 true）。 */
      flowerIdentity: this.enemies?.flowerIdentity ?? false,
      /** 善变剩余毫秒（显示 10 秒倒计时用；验收只读）。 */
      disguiseRemainingMs: this.enemies?.disguiseRemainingMs ?? 0,
      disguiseName: this.disguiseName.value,
      disguiseVisible: this.disguiseVisible.value,
      disguiseClock: this.disguiseClock.value,
      /** 掌花太监重刷时钟：-1 = 在场；0..30000 = 已消失、距重刷的剩余毫秒（验收只读）。 */
      flowerRespawnMs: this.state?.flowerRespawnMs ?? -1,
      enemies: dbg?.enemies ?? null,
      keyDrop: this.state?.keyDrop ?? null,
      hasKey: this.state?.hasKey ?? false,
      /** 开幕剧本（邮件 uid=275）验收快照：阶段 / 外观 / NPC / 气泡 / 台词进度 / 跳过与已看标记。 */
      opening: {
        active: this.openingActive,
        finished: this.openingFinished,
        seen: this.state?.openingSeen === true,
        previewPhase: this.previewPhase,
        stage: this.openingStage,
        actor: this.openingActor,
        npc: this.openingNpc,
        npcFacing: this.openingEunuch?.facing ?? null,
        npcVisible: this.openingEunuch?.visible === true,
        npcPos: { x: Math.round(this.openingEunuchPos.x), y: Math.round(this.openingEunuchPos.y) },
        bodyVisible: this.openingBody?.visible === true,
        bodyFacing: this.openingBody?.facing ?? null,
        bubble: {
          visible: this.openingBubble?.visible === true,
          kind: this.openingBubbleKind,
        },
        dialogueVisible: this.dialogueVisible.value,
        lineIndex: this.dialogue?.state.lineIndex ?? -1,
        lineCount: CINING_OPENING_LINES.length,
        speaker: this.dialogueSpeaker.value,
        text: this.dialogue?.currentLine?.text ?? '',
        typedText: this.dialogueText.value,
        pageIndex: this.dialoguePageIndex.value,
        pageCount: this.dialoguePageCount.value,
        hint: this.dialogueHint.value,
        portraitKey: this.portrait?.currentKey ?? null,
        moveActive: this.openingMove !== null,
        eunuchWalking: this.openingEunuchWalk !== null,
        patDone: this.openingPatDone,
        attackStrikePlaying: this.openingAttackFx?.playing === true,
        attackStrikeFrame: this.openingAttackFx?.snapshot.strikeFrame ?? -1,
        log: this.openingLog,
        cues: this.openingCueLog,
      },
      /** 后续解谜引导（ch01-cining-guide）验收快照：已看标记 / 当前段 / 最近一段逐句日志 / 待消费被拒事件。 */
      guides: {
        seen: this.state ? [...this.state.guidesSeen] : [],
        activeId: this.activeGuideId,
        log: this.guideLog,
        pending: { ...this.guidePending },
        /** 开局「先到前面看看」阶段是否仍在（G2 前且无左右线进度；验收只读）。 */
        forwardPending: this.state ? ciningForwardGuidePending(this.state) : false,
        /** 开局左右分支阻止短句已触发次数与是否已重新武装（验收只读）。 */
        forwardBlockCount: this.forwardBlockCount,
        forwardBlockArmed: this.forwardBlockArmed,
        /** 四狮转向动画是否全部落位（G7 触发门控，验收只读）。 */
        lionsSettled: this.puzzles?.lionsSettled ?? true,
      },
      /** G4-V 桥上观景：当前脚位是否落在可用观景交互半径内（验收只读）。 */
      observeReachable: this.room && this.player
        && ciningObservationSpot(this.player.position, this.room.tileSize, this.room.origin, this.state) !== null,
      battleId: CINING_BATTLE_ID,
      camera: {
        scrollX: Math.round(this.cameras.main.scrollX),
        scrollY: Math.round(this.cameras.main.scrollY),
        zoom: this.cameras.main.zoom,
      },
    };
  }
}
