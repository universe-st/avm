import Phaser from 'phaser';
import { ref } from '@phaser-mvvm/core';
import { UIScene, type ModalHandle } from '@phaser-mvvm/phaser';
import {
  CH01_KITCHEN_ASSET_KEYS,
  CH01_Q_BACKSTAB,
  CH01_Q_CROUCH_FRAME,
  CH01_Q_CROUCH_FRAME_COUNT,
  CH01_Q_CROUCH_STATIC,
  CH01_Q_CROUCH_WALK_SHEETS,
  CH01_Q_STATIC_SPRITES,
  CH01_Q_WALK_FRAME,
  CH01_Q_WALK_FRAME_COUNT,
  CH01_Q_WALK_SHEETS,
} from '../assets/keys';
import { gaitDistance, WALK_CYCLE, CROUCH_CYCLE } from '../actors/gait';
import { PlayerActor } from '../actors/player-actor';
import { CiningDisguiseBody } from '../actors/cining-disguise';
import { audioDirector } from '../audio/audio-director';
import { bgmManager } from '../audio/bgm-manager';
import { typeVoiceForSpeaker } from '../audio/type-voice';
import { enterModule } from '../app/director';
import { FieldBag } from '../app/field-bag';
import { SceneLifecycle } from '../app/scene-lifecycle';
import { autoAdvanceDelay, controlSettings, resolveReducedMotion, settings, textSpeedFactor } from '../app/settings';
import { applyCamera, getViewportPlan } from '../app/viewport';
import { SCENE_KEYS } from '../app/scene-keys';
import { saveProgress } from '../app/progress';
import { isStageLaunchContext, stageBoolParam, stageParam, type StageLaunchContext } from '../dev/stage-types';
import { canKeepSneak, canStartSneak } from '../map/core/cover';
import { formatStealthCountdown, stealthCountdownCritical } from '../map/core/stealth';
import { facingFromVector, moveWithCollision } from '../map/core/collision';
import { kitchenMovement } from '../map/core/kitchen-movement';
import { KITCHEN_PLAYER_FOOT } from '../map/player-foot';
import { castVisionPolygon, facingToRadians, tileKey, tilesInAmbient, tilesInPolygon } from '../map/core/vision';
import { canStandAt, tileCenter, worldToTile } from '../map/core/room';
import type { Facing, MapPoint, RoomDef } from '../map/types';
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
import type { RunStateV1 } from '../rpg/run-state';
import { makeCiningCarry, setCiningExplored } from '../app/cining-state';
import { buildCiningHud, ciningSlots } from '../ui/cining-hud';
import { destroyExplorePickup, getExplorePickup, type ExplorePickup } from '../ui/explore-pickup';
import { AreaMapController } from '../ui/area-map';
import { CINING_MAP_TEXTURE_KEY, ciningAreaMapDrawSpec } from '../ui/cining-map';
import { ciningMapSignature, type CiningMapView } from '../ui/cining-map-model';
import { actionBoxOrigin, effectiveStick } from '../ui/control-layout';
import { interactHint } from '../ui/interaction-hint';
import type { AttackFeedbackState } from '../ui/attack-target';
import { AttackOpportunityCue } from '../ui/attack-opportunity';
import { VirtualJoystick } from '../ui/joystick';
import { KitchenLook } from '../ui/kitchen-look';
import { isPointerOnUiControl } from '../ui/ui-pointer-guard';
import { QuestMarkers } from '../ui/quest-marker';
import { openQuestPanel, type QuestPanelHandle } from '../ui/quest-panel';
import {
  NO_TRACKING,
  primaryQuestId,
  reconcileTracking,
  trackedQuest,
  withManualToggle,
  type QuestView,
  type TrackingState,
} from '../story/quests';
import { openGameMenu } from '../ui/game-menu';
import { openKitchenExitConfirm } from '../ui/kitchen-modals';
import { playDreamWarp, type DreamWarpHandle } from '../ui/dream-warp';
import { LAYERS } from '../render/layers';
import { ExploreAlertBar } from '../ui/explore-alert-bar';
import { captureExploreEntryAnchor, exploreEntryAnchorAtTile, exploreEntryAnchorTarget, type ExploreEntryAnchor } from '../world/explore-entry-anchor';
import { exposureStage } from '../map/core/exposure';
import { evaluateSaveAvailability, type SaveAvailability } from '../app/save/save-availability';
import { readRestorePayload, type SaveDataV1, type SaveSlotId } from '../app/save/schema';
import type { SaveWriteResult } from '../app/save/save-store';
import { saveCiningSlot } from '../app/save/cining-save';
import { resolvePlayerRestore } from '../app/save/restore-plan';
import { restoreSaveFromScene } from '../app/save/load';
import {
  DIALOGUE_TYPE_MS,
  dialogueLayout,
  speakerLabelForLine,
  speakerToneForLine,
  type DialogueLine,
  type SpeakerTone,
} from '../story/dialogue';
import { DialoguePlayer, type DialogueEvent } from '../story/dialogue-player';
import { DialogueHistory } from '../story/dialogue-history';
import { portraitForSpeaker } from '../story/portraits';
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
import { DialogueReading } from '../ui/dialogue-reading';
import { StoryControls } from '../ui/story-controls';
import { EmotionBubble } from '../ui/emotion-bubble';
import { openDialogueHistory } from '../ui/history-modal';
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
 * 本区没有剧情/对白/过场：传膳门白闪后直接落在南夹道自由活动。
 * 场景是唯一的调度者与状态提交者（`changed()`）；敌人/机关/宝箱/宫苑/白雾都是
 * `CiningContext` 上的只读消费者（`src/scenes/cining-context.ts`）。
 *
 * 输入：触屏虚拟摇杆（力度分区：走/跑/潜行）、WASD/方向键、R 跑、Shift 切换潜行、
 * E 交互、K 攻击、空格/回车交互、拖动空白区转身（`KitchenLook`）。
 * 预览：`?stage=scene.ch01.cining&hud=0&spot=<落点>`；`spot` 只在预览生效，
 * 生产流程没有传送/加资源的作弊入口；DEV 的 `__avmCining()` 只读快照用于验收。
 */

interface MovementKeys {
  readonly W: Phaser.Input.Keyboard.Key;
  readonly A: Phaser.Input.Keyboard.Key;
  readonly S: Phaser.Input.Keyboard.Key;
  readonly D: Phaser.Input.Keyboard.Key;
  readonly UP: Phaser.Input.Keyboard.Key;
  readonly DOWN: Phaser.Input.Keyboard.Key;
  readonly LEFT: Phaser.Input.Keyboard.Key;
  readonly RIGHT: Phaser.Input.Keyboard.Key;
  readonly R: Phaser.Input.Keyboard.Key;
}

const PLAYER_SCALE = 0.6138;
const PLAYER_HEAD_OFFSET = 232;
const BACKSTAB_KEY = 'K';
const DEFAULT_OBJECTIVE = '在慈宁宫中自由探索';
const SNEAK_HINT_MS = 1500;
const NOTICE_MS = 2600;
/** 交互动作的最大有效站距（设计 px）；各模块已按自身半径判过一次，这里只兜底。 */
const ACTION_REACH = 195;
/** 探索记忆写盘的防抖（ms）：不必每 100ms 写一次 localStorage。 */
const EXPLORE_SAVE_DEBOUNCE_MS = 1200;
const REENTRY_GRACE_MS = 2500;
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
function readReturnPayload(data: unknown): CiningReturnData | null {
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

/** 从 (col,row) 出发 BFS 找最近的可站格（只在预览落点/失效返场点时用）。 */
function nearestStandable(room: RoomDef, col: number, row: number): readonly [number, number] {
  const start: readonly [number, number] = [col, row];
  const seen = new Set<string>([tileKey(col, row)]);
  const queue: Array<readonly [number, number]> = [start];
  while (queue.length > 0) {
    const next = queue.shift() as readonly [number, number];
    if (canStandAt(room, tileCenter(room, next[0], next[1]), KITCHEN_PLAYER_FOOT)) return next;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const c = next[0] + dc;
      const r = next[1] + dr;
      if (c < 0 || r < 0 || c >= room.size[0] || r >= room.size[1]) continue;
      const key = tileKey(c, r);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push([c, r]);
    }
  }
  return room.spawn.at;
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

export class Ch01CiningScene extends UIScene {
  // ------------------------------------------------------------------ 进入参数
  private preview = false;
  private debug = false;
  private seed = 1;
  private previewSpot: string | null = null;
  /** 预览 `phase`：默认 explore；`phase=opening` 可反复看 275 慈宁宫开幕。 */
  private previewPhase: CiningOpeningPreviewPhase = 'explore';
  private restore: SaveDataV1 | null = null;
  private returnData: CiningReturnData | null = null;
  private freshEntry = true;
  /** 战斗返场带回的整份周目快照（`carry`）；开局先恢复它，再建状态/敌人。 */
  private carry: CiningSceneCarry | null = null;
  /** 从坤宁宫南门洞返回：落回北出口（exit 点旁），朝南。 */
  private fromKunning = false;

  // ------------------------------------------------------------------ 世界
  private bag!: FieldBag;
  private room!: RoomDef;
  private state!: CiningState;
  private player!: PlayerActor;
  private ctx!: CiningContext;
  private fog: CiningFog | null = null;
  private enemies: CiningEnemies | null = null;
  private puzzles: CiningPuzzles | null = null;
  private chests: CiningChests | null = null;
  private garden: CiningGarden | null = null;
  private visible = new Set<string>();
  private explored = new Set<string>();
  private visionClock = 0;
  /** 视野 memo：站定且朝向/已探索集合不变时复用上次结果（force 调用不受限）。 */
  private visionMemoRoom: RoomDef | null = null;
  private visionMemoX = Number.NaN;
  private visionMemoY = Number.NaN;
  private visionMemoHeading = Number.NaN;
  private visionMemoFacing = '';
  private visionMemoExplored = -1;
  private exploreDirty = false;
  private exploreSaveAt = 0;
  private headingRad = -Math.PI / 2;

  // ------------------------------------------------------------------ 开幕（邮件 uid=275）
  /** 每轮 create() 的 runId：防悬挂 tween/delayedCall 打到下一轮（见 scene-lifecycle.ts）。 */
  private readonly lifecycle = new SceneLifecycle();
  private openingActive = false;
  private openingFinished = false;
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

  // ------------------------------------------------------------------ 对话（慈宁宫开幕 / 与御膳房同一套面板）
  private dialogue: DialoguePlayer | null = null;
  /** 对话立绘：每句按 `src/story/portraits.ts` 换脸；SHUTDOWN 销毁、create 重建。 */
  private portrait: DialoguePortrait | null = null;
  private dialogueOnDone: (() => void) | null = null;
  private historyModal: ModalHandle | null = null;
  private autoTimer: Phaser.Time.TimerEvent | null = null;
  private historyLineIndex = -1;
  private lastTyped = 0;
  private dialogueRole: DialogueLine['role'] | null = null;
  private readonly history = new DialogueHistory();
  private readonly dialogueVisible = ref(false);
  private readonly story = new StoryControls();
  private readonly reading = new DialogueReading(
    this, () => this.dialogueVisible.value, () => this.advanceDialogue(), () => this.autoTimer,
  );
  private readonly dialogueSpeaker = ref('');
  private readonly dialogueTone = ref<SpeakerTone>('default');
  private readonly dialogueText = ref('');
  private readonly dialogueHint = ref('继续');
  private readonly dialoguePageIndex = ref(0);
  private readonly largeDialogue = ref(false);
  private readonly dialoguePageCount = ref(1);

  // ------------------------------------------------------------------ 输入 / 操作
  private joystick: VirtualJoystick | null = null;
  private keys: MovementKeys | null = null;
  private readonly look = new KitchenLook();
  private sneak = false;
  private running = false;
  private stickRunning = false;
  private moveSpeed = 0;
  private stepDistance = 0;
  private stepFlip = false;
  private sneakHintUntil = 0;
  private noticeUntil = 0;
  private currentAction: { readonly label: string; readonly at: MapPoint; readonly run: () => void } | null = null;
  private lastNotice = '';
  private lastActionSource: 'puzzle' | 'pickup' | 'chest' | 'return' | 'observe' | null = null;
  /** 探索获得物品（寝室同款 DormPickup 卡片）：每帧 sync、SHUTDOWN 清理。 */
  private explorePickup: ExplorePickup | null = null;

  // ------------------------------------------------------------------ 状态 / 模态 / 转场
  private ready = false;
  private warping = false;
  private warp: DreamWarpHandle | null = null;
  private pendingBattle: CiningBattleLaunch | null = null;
  private expelling = false;
  /** 区域地图控制器（公共 AreaMapController）：打开时暂停世界，与菜单同等待遇。 */
  private areaMapCtl: AreaMapController | null = null;
  /** 公共顶部警觉条（屏幕层，御膳房共用 `src/ui/explore-alert-bar.ts`）。 */
  private alertBar: ExploreAlertBar | null = null;
  /** 本次进入被放下的落点（内存，不写存档；满格吐出时落这里，走动/传送不覆盖）。 */
  private entryAnchor: ExploreEntryAnchor | null = null;
  private menuModal: ModalHandle | null = null;
  private exitModal: ModalHandle | null = null;
  private lastBattleReturn: { victory: boolean; cleared: string[]; keyEarned: boolean } | null = null;
  /** 任务追踪（`src/story/quests.ts` 的三件套：快照、追踪状态、任务面板）。 */
  private questViews: readonly QuestView[] = [];
  private tracking: TrackingState = NO_TRACKING;
  private questPanel: QuestPanelHandle | null = null;

  // ------------------------------------------------------------------ 原生 HUD 标记
  private questMarkers: QuestMarkers | null = null;
  private highlightRing: Phaser.GameObjects.Ellipse | null = null;

  // ------------------------------------------------------------------ HUD refs
  private readonly objective = ref(DEFAULT_OBJECTIVE);
  private readonly notice = ref('');
  private readonly interactLabel = ref(interactHint('交互'));
  private readonly interactAvailable = ref(false);
  private readonly attackLabel = ref(interactHint('攻击', BACKSTAB_KEY));
  private readonly attackAvailable = ref(false);
  private readonly attackState = ref<AttackFeedbackState>('none');
  /** 背刺后的 10 秒探索变身（可主动恢复）：底部攻击槽据此变成「恢复」键。 */
  private readonly backstabDisguised = ref(false);
  /** 「攻击 → 偷袭」提示音（与御膳房共用同一边沿判定与音效）。 */
  private readonly backstabCue = new AttackOpportunityCue();
  private readonly sneakOn = ref(false);
  private readonly sneakReady = ref(false);
  private readonly sneakHint = ref('');
  private readonly disguiseVisible = ref(false);
  private readonly disguiseName = ref('');
  private readonly disguiseClock = ref('0:10');
  private readonly disguiseCritical = ref(false);
  private readonly actionHidden = ref(false);
  private readonly overlayOpen = ref(false);
  private readonly questSummary = ref('');
  private readonly questsAvailable = ref(false);

  constructor() {
    super(SCENE_KEYS.ch01Cining);
  }

  private get reduced(): boolean {
    return resolveReducedMotion();
  }

  /** 观察手势的空白侧（与御膳房同口径：扇形两侧都收，其余在动作手一侧）。 */
  private get lookSide(): 'left' | 'right' | 'both' {
    const controls = controlSettings(this.preview);
    return controls.layout === 'fan' ? 'both' : controls.hand;
  }

  // ------------------------------------------------------------------ 生命周期

  init(data: unknown): void {
    this.preview = false;
    this.debug = false;
    this.seed = 1;
    this.previewSpot = null;
    this.previewPhase = 'explore';
    this.restore = null;
    this.returnData = null;
    this.freshEntry = true;
    this.carry = null;
    this.fromKunning = false;
    // 场景实例复用：这些一次性闩必须在每次进入时清零（AGENTS §23）。
    this.warping = false;
    this.warp = null;
    this.pendingBattle = null;
    this.expelling = false;
    this.areaMapCtl?.destroy();
    this.areaMapCtl = null;
    this.entryAnchor = null;
    this.menuModal = null;
    this.exitModal = null;
    this.questViews = [];
    this.tracking = NO_TRACKING;
    this.questPanel = null;
    this.questSummary.value = '';
    this.questsAvailable.value = false;
    this.backstabCue.reset();
    this.ready = false;
    this.currentAction = null;
    this.lastActionSource = null;
    this.explorePickup = null;
    this.lastBattleReturn = null;
    this.sneak = false;
    this.running = false;
    this.stickRunning = false;
    this.moveSpeed = 0;
    this.sneakHintUntil = 0;
    this.noticeUntil = 0;
    this.lastNotice = '';
    this.actionHidden.value = false;
    this.overlayOpen.value = false;
    this.sneakOn.value = false;
    this.sneakReady.value = false;
    this.sneakHint.value = '';
    this.notice.value = '';
    this.objective.value = DEFAULT_OBJECTIVE;
    // 开幕与对话的状态每次进入清零（场景实例复用，避免上一轮残留）。
    this.openingActive = false;
    this.openingFinished = false;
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
    this.dialogue = null;
    this.dialogueOnDone = null;
    this.historyModal = null;
    this.autoTimer = null;
    this.historyLineIndex = -1;
    this.lastTyped = 0;
    this.dialogueRole = null;
    this.dialogueVisible.value = false;
    this.dialogueSpeaker.value = '';
    this.dialogueTone.value = 'default';
    this.dialogueText.value = '';
    this.dialogueHint.value = '继续';
    this.dialoguePageIndex.value = 0;
    this.dialoguePageCount.value = 1;
    this.story.reset();
    this.history.clear();

    if (isStageLaunchContext(data)) {
      const context: StageLaunchContext = data;
      this.preview = true;
      this.debug = stageBoolParam(context, 'debug', false);
      this.seed = context.seed;
      this.previewSpot = stageParam(context, 'spot') ?? null;
      this.previewPhase = normalizeCiningPreviewPhase(stageParam(context, 'phase'));
      return;
    }
    if (isRecord(data) && data.preview === true) this.preview = true;
    this.restore = readRestorePayload(data);
    this.returnData = readReturnPayload(data);
    if (this.returnData?.preview === true) this.preview = true;
    if (isRecord(data) && Number.isFinite(data.seed)) this.seed = Number(data.seed);
    // 战斗把进战时拿到的 carry 原样带回；预览/正式同一条路。
    if (this.returnData?.carry && isCiningSceneCarry(this.returnData.carry)) this.carry = this.returnData.carry;
    this.fromKunning = isRecord(data) && data.fromKunning === true;
    this.freshEntry = this.restore === null && this.returnData === null && !this.preview && !this.fromKunning;
  }

  override create(): void {
    this.lifecycle.beginRun();
    applyCamera(this);
    this.cameras.main.setBackgroundColor('#e9e5db');
    this.bag = new FieldBag(this.preview, this.seed, this.restore?.run);
    // 战斗返场：先恢复 carry，再取 state / 建敌人。
    // - 预览：carry.run 是整份 RunStateV1 内存样本（含箱子奖励/碎屑/零钱），先写回样本；
    // - 正式：不拿 carry.run 覆盖当前周目（战斗已把 HP/经验结算写进同一份周目）；
    // - `adoptCiningCarry` 用白名单把 `{ cining }`（含 chests）规整后写回周目/预览样本。
    if (this.preview && this.carry?.run) this.bag.write(this.carry.run);
    const carried = this.carry ? this.bag.adoptCiningCarry(this.carry) : null;
    // C5：`bag.cining()` 每次返回新对象 —— 只在进入时取一次，之后只改这一份工作副本。
    this.state = carried ?? this.bag.cining();
    /**
     * 开幕进入口径（纯函数 `decideCiningOpeningEntry`，邮件 uid=275）：
     * - 预览只有 `phase=opening` 才播（可反复看，不写盘）；
     * - 读档 / 战斗返场不播；旧档若未记 `openingSeen` 且已有本区进度，归约里已视作已看；
     * - 正式首次进入且 `openingSeen=false` 才播一次；播完/跳过在 `finishOpening()` 置真落盘。
     */
    const openingEntry = decideCiningOpeningEntry({
      preview: this.preview,
      previewPhase: this.previewPhase,
      restored: this.restore !== null,
      battleReturn: this.returnData !== null,
      openingSeen: this.state.openingSeen,
    });
    if (openingEntry === 'skip-mark-seen' && !this.state.openingSeen) {
      this.state.openingSeen = true;
      this.bag.saveCining(this.state);
    }
    this.room = ciningRoom(this.state);
    this.visionClock = 0;
    this.visionMemoRoom = null;
    this.visionMemoX = Number.NaN;
    this.visionMemoY = Number.NaN;
    this.visionMemoHeading = Number.NaN;
    this.visionMemoFacing = '';
    this.visionMemoExplored = -1;
    this.cameras.main.setBounds(0, 0, this.room.size[0] * this.room.tileSize, this.room.size[1] * this.room.tileSize);

    // 探索记忆：正式首次进入清空；战斗回来/读档/预览之外保留并合并存档里的格集合。
    const memoryId = this.room.id;
    // 换档/读档（restore）也清掉内存里的旧遮罩，再按该槽 state.explored 重建，避免混用上一槽的探索记忆。
    if (this.freshEntry || this.preview || this.restore !== null) clearFogMemory(memoryId);
    const memory = fogMemoryFor(memoryId);
    this.explored = memory.tiles;
    if (this.preview) this.explored.clear();
    for (const key of this.state.explored) this.explored.add(key);
    this.visible = new Set<string>();

    this.createPlayer();
    this.portrait = new DialoguePortrait(this, this.reduced);
    this.createLayersAndModules();
    this.applyEntryPosition();

    super.create();
    this.reading.bind();
    this.page?.setScrollFactor(0);
    audioDirector.attach(this);
    bgmManager.enterScene(this);
    // 露天宫苑只保留 BGM 与脚步；不播御膳房的灶火/室内环境循环。
    this.installInput();
    this.cameras.main.fadeIn(this.reduced ? 160 : 320, 233, 229, 220);
    this.ready = true;
    // 检查点 `cining.explore`：进入自由探索即写（预览由 saveProgress 内部直接返回 false，不落盘）。
    if (!this.fromKunning) saveProgress('cining.explore', { preview: this.preview });
    this.updateVision(0, true);
    this.syncHud();
    this.installDebugHook();
    if (openingEntry === 'play') this.startOpening();
  }

  private createPlayer(): void {
    const spawnAt = this.spawnTile();
    this.player = new PlayerActor(this, this.room, {
      staticKeys: CH01_Q_STATIC_SPRITES,
      walkSheets: CH01_Q_WALK_SHEETS,
      frameWidth: CH01_Q_WALK_FRAME.width,
      frameHeight: CH01_Q_WALK_FRAME.height,
      walkFrameCount: CH01_Q_WALK_FRAME_COUNT,
      spriteScale: PLAYER_SCALE,
      headOffset: PLAYER_HEAD_OFFSET,
      linearTextures: true,
      depthMaxY: this.room.size[1] * this.room.tileSize,
      spawn: { at: spawnAt, facing: this.room.spawn.facing },
      crouchStaticKeys: CH01_Q_CROUCH_STATIC,
      crouchWalkSheets: CH01_Q_CROUCH_WALK_SHEETS,
      crouchFrameCount: CH01_Q_CROUCH_FRAME_COUNT,
      crouchFrameWidth: CH01_Q_CROUCH_FRAME.width,
      strikeStrip: {
        key: CH01_Q_BACKSTAB.key,
        frameCount: CH01_Q_BACKSTAB.frameCount,
        frameWidth: CH01_Q_BACKSTAB.frameWidth,
        frameHeight: CH01_Q_BACKSTAB.frameHeight,
      },
    });
    const plan = getViewportPlan();
    this.cameras.main.setZoom(plan.scale);
    if (this.player.display) this.cameras.main.startFollow(this.player.display, true, 0.12, 0.12);
    this.cameras.main.setDeadzone(180, 270);
    this.cameras.main.centerOn(this.player.position.x, this.player.position.y);
    this.headingRad = facingToRadians(this.player.facing);
  }

  private spawnTile(): readonly [number, number] {
    if (this.preview && this.previewSpot) {
      const spot = this.resolvePreviewSpot(this.previewSpot);
      if (spot) return nearestStandable(this.room, spot[0], spot[1]);
    }
    return this.room.spawn.at;
  }

  /** 预览 `spot` → 格坐标（命名落点 / `CINING_POINTS` 点位 / `lion0..3` / `col,row`）。 */
  private resolvePreviewSpot(spot: string): CiningTile | null {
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

  private createLayersAndModules(): void {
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
    // 寝室同款「获得物品」表现（2026-12-20 邮件 uid=263）：开箱 / 战利品共用一条队列。
    this.explorePickup = getExplorePickup(this, this.reduced);

    this.questMarkers = new QuestMarkers(this, this.reduced);
    this.highlightRing = this.add
      .ellipse(0, 0, 72, 36, 0x000000, 0)
      .setStrokeStyle(3, 0xffd166, 0.92)
      .setDepth(LAYERS.markers + 8)
      .setVisible(false);
    this.alertBar = new ExploreAlertBar(this, { reduced: () => this.reduced });
  }

  private applyEntryPosition(): void {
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
            const near = nearestStandable(this.room, tile.col, tile.row);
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
      const near = nearestStandable(this.room, exit[0], exit[1]);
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

  override update(_time: number, delta: number): void {
    if (!this.ctx) return;
    this.syncControl();
    if (!this.ready) return;

    // 顶部目标与 HUD 读数：即便世界被菜单/地图冻住，读数也跟着当前状态收敛。
    // 开幕期间不显示探索目标（机关目标如「到西花院…」此时还没发生）。
    // 邮件 uid=282：开局 G2 之前固定显示「到前面看看」，G2 播完（或旧档已有左右线进度）才恢复机关阶段目标，
    // 不让 HUD 提前显示「到西花院…」把玩家往左边引。
    this.objective.value = this.openingActive
      ? ''
      : ciningGuideObjective(this.state, this.puzzles?.objective() ?? DEFAULT_OBJECTIVE);
    this.syncNotice();
    this.syncQuests();
    this.syncHud();
    // 获得物品卡片每帧推进：模态/转场时隐藏并暂停（同寝室 available 语义），
    // 放在 hardPaused() 早退之前，任何暂停都不会留下悬着的卡片。
    this.explorePickup?.sync(Math.min(50, Math.max(0, delta)), !this.hardPaused(), this.page);

    // 开幕演出（邮件 uid=275）：放在 hardPaused() 早退之前，自己不跑巡逻/机关/宝箱。
    // 注意 update() 里的 `syncMarkersAndBar(false)` 计数有既有护栏（恰好 2 处），
    // 这里只推进演出与视野，不另调它。
    if (this.openingActive) {
      this.updateOpening(Math.min(100, Math.max(0, delta)));
      if (this.ready) this.updateVision(delta);
      return;
    }

    // 后续解谜引导对话（ch01-cining-guide）：世界冻结，只推进对话本身（与御膳房同一套逐字/自动）。
    if (this.dialogue) {
      this.updateGuideDialogue(Math.min(100, Math.max(0, delta)));
      if (this.ready) this.updateVision(delta);
      return;
    }

    // pendingBattle 必须在 hardPaused() 早退**之前**消费：玩家在帧间按 K / 点攻击键时
    // `requestBattle()` 已把 pendingBattle 置上，而 `hardPaused()` 包含它——
    // 若先判 hardPaused 就会永远卡在 pendingBattle=true、不切战斗（C3 2026-12-19 实测）。
    if (this.pendingBattle && !this.warping) {
      const launch = this.pendingBattle;
      this.pendingBattle = null;
      this.enterBattleWithWarp(launch);
      return;
    }
    if (this.hardPaused()) {
      this.updateNear();
      // 本帧顶部已经 syncQuests()，标记刷新直接复用这份 questViews，别为同一状态再建一遍。
      this.syncMarkersAndBar(false);
      return;
    }

    if (this.enemies?.busy !== true) {
      this.updateMovement(Math.min(delta, 100));
    } else {
      this.moveSpeed = 0;
      // 冻结期间只让贴图跟随当前姿态：出招冲刺由公共控制器的 tween 在 UPDATE 阶段推进
      // （先于 scene.update），这里不能再 `moveTo(..., false, 0)` 把 pose.walking 清掉，
      // 否则冲刺中的行走帧会被每帧重置成立姿（只影响表现，不改判定）。
      this.player.sync();
    }
    this.updateVision(delta);
    this.enemies?.setPosture(this.sneak ? 0.55 : this.running ? 1.35 : 1);
    this.enemies?.update(delta);
    // 帧内触发（被追上 / 警戒中主动攻击）：enemies.update() 里调 ctx.battle() 设上 pending。
    if (this.pendingBattle && !this.warping) {
      const launch = this.pendingBattle;
      this.pendingBattle = null;
      this.enterBattleWithWarp(launch);
      return;
    }
    this.puzzles?.update(delta);
    this.chests?.update();
    this.garden?.update(delta);
    // 机关改了 state 可能没自己 changed()（例如纯表现阶段）；room 引用变了就补一次同步。
    this.flushExploreSave();
    this.flushGuideTriggers();
    this.updateNear();
    this.syncMarkersAndBar(false);
  }

  // ------------------------------------------------------------------ 上下文回调

  private notify(text: string): void {
    if (typeof text !== 'string' || text.length === 0) return;
    this.lastNotice = text;
    this.notice.value = text;
    this.noticeUntil = this.time.now + NOTICE_MS;
  }

  private syncNotice(): void {
    if (this.notice.value !== '' && this.time.now > this.noticeUntil) this.notice.value = '';
  }

  /**
   * `ctx.changed()`：唯一的状态提交口。
   *
   * 只有**真正改变通行几何**（开门/升桥/北拱门/完成改写房间 ASCII）时才换 `room` 引用、
   * 重建白雾并重算视野；开宝箱/转狮/重映这类不改碰撞的变更只写盘 + 收敛标记，
   * 避免每次开箱都重建房间与迷雾（也让 C3 的巡逻不会因 `ctx.room` 换引用被无谓重建）。
   */
  private changed(): void {
    const geometryChanged = this.refreshRoom();
    if (geometryChanged) {
      if (this.fog) this.fog.rebuild(this.room);
      this.commitStateNow();
      // 动态房间换引用后，当前视野/金圈/攻击环立刻按新墙算一次。
      if (this.ready) {
        this.updateVision(0, true);
        this.syncMarkersAndBar();
      }
      return;
    }
    this.commitStateNow();
    if (this.ready) this.syncMarkersAndBar();
  }

  /** 重算 `ciningRoom(state)`；ASCII 完全一致时保留旧 `room` 引用（返回 false = 几何未变）。 */
  private refreshRoom(): boolean {
    if (!this.state || !this.ctx || !this.room) return false;
    const next = ciningRoom(this.state);
    const same = next.size[0] === this.room.size[0] && next.size[1] === this.room.size[1]
      && next.tileSize === this.room.tileSize
      && next.ascii.length === this.room.ascii.length
      && next.ascii.every((line, index) => line === this.room.ascii[index]);
    if (same) return false;
    this.room = next;
    this.ctx.room = next;
    return true;
  }

  /** 把当前状态（含探索格）写回周目；失败只提示，不回滚内存状态。 */
  private commitStateNow(): void {
    if (!this.state || !this.bag || !this.ctx) return;
    setCiningExplored(this.state, this.explored);
    this.exploreDirty = false;
    this.exploreSaveAt = 0;
    const ok = this.bag.saveCining(this.state);
    if (!ok) this.notify('进度保存失败');
  }

  private flushExploreSave(): void {
    if (!this.exploreDirty) return;
    if (this.time.now < this.exploreSaveAt) return;
    this.commitStateNow();
  }

  private requestBattle(request: CiningBattleRequest): boolean {
    if (this.hardPaused()) return false;
    if (this.pendingBattle || this.warping) return false;
    // 进战前把已探索格一起落盘；预览不写盘（FieldBag 只写内存样本）。
    this.commitStateNow();
    // carry：C5 的 `makeCiningCarry(run)` = `{ cining: 完整快照（含 20 箱已开记录） }`；
    // 预览再附整份 RunStateV1 内存样本（返场不退回初始周目），战斗只存不读、原样带回。
    const run = this.bag.read();
    const base = makeCiningCarry(run);
    const carry: CiningCarry = this.preview ? { ...base, run } : { ...base };
    const launch = toCiningBattleLaunch(request, { preview: this.preview, seed: this.seed, carry });
    this.pendingBattle = launch;
    return true;
  }

  private hardPaused(): boolean {
    return !this.ready
      || this.openingActive
      || this.dialogue !== null
      || this.warping
      || this.expelling
      || this.pendingBattle !== null
      || this.mapOpen
      || this.menuModal?.open === true
      || this.exitModal?.open === true
      || this.questPanel?.open === true;
  }

  // ------------------------------------------------------------------ 移动 / 视野

  private setSneak(on: boolean): void {
    if (this.sneak === on) return;
    this.sneak = on;
    this.sneakOn.value = on;
    this.player?.setCrouch(on);
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.stepB, {
      volume: on ? 0.32 : 0.28,
      rate: on ? 1.15 : 1.05,
    });
  }

  private flashSneakHint(text: string): void {
    this.sneakHint.value = text;
    this.sneakHintUntil = this.time.now + SNEAK_HINT_MS;
  }

  private toggleSneak(): void {
    if (this.hardPaused() || this.enemies?.busy === true) return;
    if (this.sneak) {
      this.setSneak(false);
      return;
    }
    if (!canStartSneak(this.room, this.player.position)) {
      this.flashSneakHint('贴着墙才能潜行');
      return;
    }
    this.setSneak(true);
  }

  private updateMovement(deltaMs: number): void {
    const player = this.player;
    if (!player) return;
    if (this.sneak && !canKeepSneak(this.room, player.position, true)) this.setSneak(false);
    const keys = this.keys;
    let ix = 0;
    let iy = 0;
    if (keys) {
      if (keys.A.isDown || keys.LEFT.isDown) ix -= 1;
      if (keys.D.isDown || keys.RIGHT.isDown) ix += 1;
      if (keys.W.isDown || keys.UP.isDown) iy -= 1;
      if (keys.S.isDown || keys.DOWN.isDown) iy += 1;
    }
    const { direction, moving, running, speedScale, stickRunning } = kitchenMovement(
      ix,
      iy,
      keys?.R.isDown === true,
      this.sneak,
      this.joystick?.vector,
      this.stickRunning,
      settings.controls.sensitivity,
    );
    this.running = running;
    this.stickRunning = stickRunning;
    this.joystick?.setMode(this.sneak ? 'sneak' : running ? 'run' : 'walk');
    const gaze = this.look.sample(moving, this.lookSide);
    const aim = gaze ?? direction;
    if (moving || gaze) this.headingRad = Math.atan2(aim.y, aim.x);
    const facing = facingFromVector(aim.x, aim.y, player.facing);
    if (!moving) {
      // 松开方向后重新武装开局分支阻止（邮件 uid=282）：按住不放不会连弹，松开再按才会再拦。
      this.forwardBlockArmed = true;
      this.moveSpeed = 0;
      player.moveTo(player.position, facing, false, 0);
      return;
    }
    const speed = this.sneak ? 130 : running ? 380 : 250 * speedScale;
    this.moveSpeed = speed;
    const step = (speed * deltaMs) / 1000;
    const from = player.position;
    const delta = { x: direction.x * step, y: direction.y * step };
    const move = moveWithCollision(this.room, from, delta, KITCHEN_PLAYER_FOOT);
    let next: MapPoint = move.position;
    // 开局「先到前面看看」阶段（邮件 uid=282）：从中央通道试图拐进西/东分支时拦回中央一侧。
    // 纯判定 `ciningForwardEntryBlocked` 只拦「非分支 → 分支」的入口；已在分支内的旧档/异常摆位放行。
    const forwardBlocked = this.forwardGuardBlocks(from, next);
    if (!forwardBlocked) {
      this.forwardBlockArmed = true;
    } else {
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
    }
    const distance = gaitDistance(from, next);
    const moved = distance > 0;
    player.moveTo(next, facing, moved, deltaMs);
    if (moved) this.advanceFootsteps(distance);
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

  private advanceFootsteps(distance: number): void {
    if (!Number.isFinite(distance) || distance <= 0) return;
    this.stepDistance += distance;
    const stride = (this.sneak ? CROUCH_CYCLE : WALK_CYCLE) / 2;
    if (this.stepDistance < stride) return;
    this.stepDistance %= stride;
    this.stepFlip = !this.stepFlip;
    audioDirector.playSfxAt(
      this.stepFlip ? CH01_KITCHEN_ASSET_KEYS.audio.stepB : CH01_KITCHEN_ASSET_KEYS.audio.stepA,
      { volume: 0.16, rate: this.stepFlip ? 1.02 : 0.98 },
    );
  }

  /** 与御膳房同一套有限射程：比视口设计高度远一点，屏幕内全亮、一屏外分段揭开。 */
  private visionRange(): number {
    return getViewportPlan().designHeight * 1.2;
  }

  private updateVision(dt: number, force = false): void {
    this.visionClock += dt;
    if (!force && this.visionClock < 100) return;
    if (!this.player || !this.room) return;
    this.visionClock = 0;
    if (!force &&
        this.visionMemoRoom === this.room &&
        this.visionMemoX === this.player.position.x &&
        this.visionMemoY === this.player.position.y &&
        this.visionMemoHeading === this.headingRad &&
        this.visionMemoFacing === this.player.facing &&
        this.visionMemoExplored === this.explored.size) {
      return;
    }
    const polygon = castVisionPolygon(this.room, this.player.position, this.headingRad, {
      fovDeg: 120,
      range: this.visionRange(),
      ambientRange: 2.5 * this.room.tileSize,
      rays: 96,
    });
    const tiles = tilesInPolygon(this.room, this.player.position, polygon.points, polygon.wallTiles);
    // 脚下 2.5 格全向环境光同样会把雾擦亮（`paintVision()` 的 ambient 圆），这批格不在 120° 视锥的
    // `tiles` 里。必须一并并入 `explored`（只增不减）：否则玩家一离开，旧位置在 `renderFog()`
    // 里既不在遮罩、又不在新视野，会整块退回未探索的浓白（2026-12-21 邮件 uid=273 根因）。
    // 只并入 explored，不并入 visible —— `visible` 仍是视锥格，敌人/宝箱判定口径不变。
    const ambientTiles = tilesInAmbient(this.room, this.player.position, polygon.ambient?.radius ?? 0);
    // 先对比旧 visible 再 clear/add：同大小但换格（同一格内微移/转向）也算变化 → visionRevision +1。
    let visibleChanged = tiles.size !== this.visible.size;
    if (!visibleChanged) {
      for (const key of tiles) {
        if (!this.visible.has(key)) {
          visibleChanged = true;
          break;
        }
      }
    }
    this.visible.clear();
    let added = false;
    for (const key of tiles) {
      this.visible.add(key);
      if (!this.explored.has(key)) {
        this.explored.add(key);
        added = true;
      }
    }
    for (const key of ambientTiles) {
      if (!this.explored.has(key)) {
        this.explored.add(key);
        added = true;
      }
    }
    if (visibleChanged) this.ctx.visionRevision = (this.ctx.visionRevision ?? 0) + 1;
    this.fog?.update({
      polygon,
      visible: this.visible,
      explored: this.explored,
      at: this.player.position,
      facing: this.player.facing,
      heading: this.headingRad,
    });
    if (added) {
      this.exploreDirty = true;
      this.exploreSaveAt = this.time.now + EXPLORE_SAVE_DEBOUNCE_MS;
    }
    this.visionMemoRoom = this.room;
    this.visionMemoX = this.player.position.x;
    this.visionMemoY = this.player.position.y;
    this.visionMemoHeading = this.headingRad;
    this.visionMemoFacing = this.player.facing;
    this.visionMemoExplored = this.explored.size;
  }

  // ------------------------------------------------------------------ 交互 / 攻击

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
  private pickAction(): { action: { readonly label: string; readonly at: MapPoint; readonly run: () => void }; source: 'puzzle' | 'pickup' | 'chest' | 'return' | 'observe' } | null {
    if (!this.player) return null;
    const feet = this.player.position;
    const inReach = (at: MapPoint): boolean => Math.hypot(at.x - feet.x, at.y - feet.y) <= ACTION_REACH;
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

  private updateNear(): void {
    if (this.hardPaused() || this.enemies?.busy === true) {
      this.currentAction = null;
      this.lastActionSource = null;
      this.interactAvailable.value = false;
      this.interactLabel.value = interactHint('交互');
      return;
    }
    const picked = this.pickAction();
    this.currentAction = picked?.action ?? null;
    this.lastActionSource = picked?.source ?? null;
    if (this.currentAction) {
      this.interactAvailable.value = true;
      this.interactLabel.value = interactHint(this.currentAction.label);
    } else {
      this.interactAvailable.value = false;
      this.interactLabel.value = interactHint('交互');
    }
  }

  private interact(): void {
    if (this.hardPaused() || this.enemies?.busy === true) return;
    const picked = this.pickAction();
    if (!picked) {
      this.updateNear();
      return;
    }
    this.currentAction = picked.action;
    this.lastActionSource = picked.source;
    audioDirector.playClick();
    picked.action.run();
    // 模块在 run() 里已经改了 state 并（应当）调了 ctx.changed()；这里再收敛一次 HUD/环。
    if (this.ready) {
      this.updateNear();
      this.syncMarkersAndBar();
    }
  }

  private attack(): void {
    if (this.hardPaused() || this.enemies?.busy === true) return;
    if (this.enemies === null) return;
    // 邮件 uid=265：背刺 10 秒变身期间，同一颗 K / 底部「恢复」键立刻恢复原样并恢复攻击能力。
    if (this.enemies.restoreDisguise()) return;
    if (this.enemies.attackLabel === null) return;
    this.enemies.attack();
  }

  private syncHud(): void {
    const enemies = this.enemies;
    if (enemies) {
      const state = enemies.attackState;
      this.attackState.value = state;
      this.attackAvailable.value = enemies.attackLabel !== null && !enemies.busy && !this.hardPaused();
      this.attackLabel.value = enemies.attackLabel ?? interactHint('攻击', BACKSTAB_KEY);
      const id = enemies.disguiseId;
      this.backstabDisguised.value = id !== null;
      this.disguiseVisible.value = id !== null && !this.hardPaused();
      // 只显示巡逻表里的 label（重映按掌花太监）；没有标签就留空，绝不把内部 id 写进 HUD。
      this.disguiseName.value = enemies.disguiseLabel ?? '';
      const remain = Math.max(0, enemies.disguiseRemainingMs);
      this.disguiseClock.value = formatStealthCountdown(remain);
      this.disguiseCritical.value = stealthCountdownCritical(remain);
    }
    this.sneakOn.value = this.sneak;
    const ready = this.ready && !this.hardPaused() && this.enemies?.busy !== true
      && canStartSneak(this.room, this.player.position);
    this.sneakReady.value = ready;
    if (this.sneakHint.value !== '' && this.time.now > this.sneakHintUntil) this.sneakHint.value = '';
    this.actionHidden.value = this.warping || this.expelling || this.pendingBattle !== null;
    this.overlayOpen.value = this.mapOpen || this.menuModal?.open === true || this.exitModal?.open === true
      || this.questPanel?.open === true;
    // 「可偷袭」提示音只在可操作帧沿消费：菜单/地图/演出/出招中遮住按钮不消耗也不重置，
    // 回到可操作且仍是背袭态时不重播；真正离开背袭条件再回来才再次提示。
    const hudReady = !this.hardPaused() && !this.actionHidden.value && !this.overlayOpen.value
      && this.enemies?.busy !== true;
    this.backstabCue.sync(hudReady, this.attackState.value);
  }

  private syncControl(): void {
    const blocked = this.hardPaused() || this.enemies?.busy === true;
    if (blocked) {
      this.running = false;
      this.moveSpeed = 0;
      if (this.keys) {
        for (const key of Object.values(this.keys)) if (key.isDown) key.reset();
      }
      this.look.reset();
    }
    this.joystick?.syncEnabled(!blocked);
  }

  /** 目标星标 / 屏幕边缘箭头 + 交互金圈 + 警觉条（攻击锁定反馈归公共控制器）。 */
  private syncMarkersAndBar(syncQuests = true): void {
    const player = this.player;
    if (!player) return;
    const blocked = this.hardPaused() || this.enemies?.busy === true;
    if (blocked) {
      this.questMarkers?.hide();
      // 攻击锁定反馈（脚底环/角标/徽标）由公共控制器统一收掉（菜单/地图/转场/演出冻结时）。
      this.enemies?.hideAttackFeedback();
      this.highlightRing?.setVisible(false);
      this.syncExposureBar();
      return;
    }
    // 任务追踪：只指向玩家追踪且目标已知的那条；目标在雾外时 quest.target 为 null，不画。
    if (syncQuests) this.syncQuests();
    const marker = trackedQuest(this.questViews, this.tracking.trackedId)?.target ?? null;
    if (marker && this.questMarkers) {
      this.questMarkers.sync({
        player: player.position,
        target: marker,
        anchor: { x: marker.x, y: marker.y - 40 },
        camera: this.cameras.main,
        safeInsets: this.mvvm.root.safeAreaInsets,
      });
    } else {
      this.questMarkers?.hide();
    }
    const action = this.currentAction;
    if (action && this.highlightRing) {
      this.highlightRing.setPosition(action.at.x, action.at.y).setVisible(true);
    } else {
      this.highlightRing?.setVisible(false);
    }
    this.syncExposureBar();
  }

  /**
   * 公共顶部警觉条（邮件 uid=286）：与御膳房同一组件、同一几何/分档/呼吸/辅助色/危急文案。
   * 慈宁宫现口径：开幕/对话/菜单/地图/任务面板/转场/驱逐演出（`hardPaused()`）或敌人出招/被追
   * （`enemies.busy`）时收起；自由探索时始终显示（含 0 警觉，和御膳房一致）。
   */
  private syncExposureBar(): void {
    const bar = this.alertBar;
    if (!bar) return;
    const enemies = this.enemies;
    const value = enemies?.exposure ?? 0;
    const stage = exposureStage({ value, unseenMs: 0 });
    const blocked = this.hardPaused() || enemies?.busy === true;
    const visible = this.ready && !!enemies && !blocked;
    bar.sync({
      value,
      stage,
      safeTop: this.mvvm.root.safeAreaInsets.top,
      visible,
      warning: visible && stage === 'critical',
      border: visible && (stage === 'alert' || stage === 'critical'),
    });
  }

  // ------------------------------------------------------------------ 任务追踪

  /** 现在能不能打开任务面板：转场/菜单/地图/战斗交接/敌人演出期间都不行。 */
  private canOpenQuests(): boolean {
    return this.ready && !this.warping && !this.expelling && this.pendingBattle === null
      && !this.openingActive
      && !this.mapOpen && this.menuModal?.open !== true && this.exitModal?.open !== true
      && this.questPanel?.open !== true && this.enemies?.busy !== true;
  }

  /**
   * 每帧收敛任务快照与追踪状态（规则在 `src/story/quests.ts`，这里只转调）。
   * - 当前机关阶段只有一条进行中；默认自动追踪它（`primaryQuestId`）；
   * - 玩家点「停止追踪」后保持关闭，直到再次点亮或重进场景；
   * - 当前条完成后自动续追下一条（东院先开时：铃门 → 东桥 → 西线）。
   */
  private syncQuests(): void {
    // 开局「先到前面看看」阶段（邮件 uid=282）：机关阶段还没揭晓，不列出「照镜开西侧花门」等
    // 左右线任务，也不画指向西门的星标；G2 播完（或旧档已有左右线进度）后自动恢复。
    const views = this.state && ciningForwardGuidePending(this.state)
      ? []
      : (this.puzzles?.questViews() ?? []);
    this.questViews = views;
    const autoId = primaryQuestId(views);
    this.tracking = reconcileTracking(this.tracking, 'cining', views, autoId);
    const available = this.canOpenQuests();
    this.questsAvailable.value = available;
    const current = trackedQuest(views, this.tracking.trackedId) ?? views.find((row) => row.status === 'active') ?? null;
    this.questSummary.value = available ? current?.detail ?? this.objective.value : this.objective.value;
  }

  /** 左上角目标区 → 任务面板（完成项可回看；只读快照，追踪改动交回 `withManualToggle`）。 */
  private openQuests(): void {
    if (!this.canOpenQuests()) return;
    this.look.reset();
    this.syncQuests();
    this.questPanel = openQuestPanel(this.mvvm, {
      location: '慈宁宫',
      quests: this.questViews,
      trackedId: this.tracking.trackedId,
      onToggleTrack: (id) => {
        const quest = this.questViews.find((item) => item.id === id);
        if (!quest) return this.tracking.trackedId;
        this.tracking = withManualToggle(this.tracking, quest);
        return this.tracking.trackedId;
      },
      onClosed: () => {
        this.questPanel = null;
        this.syncHud();
      },
    });
    this.syncHud();
  }

  // ------------------------------------------------------------------ 输入安装

  private installInput(): void {
    const controls = controlSettings(this.preview);
    this.joystick = new VirtualJoystick(this, controls, () => ciningSlots(controls).width, 96, () => {
      const slots = ciningSlots(controls);
      const plan = getViewportPlan();
      const origin = actionBoxOrigin(controls, slots.width, slots.height, plan.designWidth, plan.designHeight, this.mvvm.root.safeAreaInsets);
      return [slots.sneak, slots.attack, slots.interact].map((slot) => ({
        left: origin.left + slot.left,
        top: origin.top + slot.top,
        width: slot.width,
        height: slot.height,
      }));
    });

    const keyboard = this.input.keyboard;
    if (keyboard) {
      this.keys = keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,R') as unknown as MovementKeys;
      keyboard.on('keydown-E', this.onInteractKey, this);
      keyboard.on(`keydown-${BACKSTAB_KEY}`, this.onAttackKey, this);
      keyboard.on('keydown-SHIFT', this.onSneakKey, this);
      keyboard.on('keydown-SPACE', this.onAdvanceKey, this);
      keyboard.on('keydown-ENTER', this.onAdvanceKey, this);
    }
    this.input.once('pointerdown', () => audioDirector.unlock());
    this.input.on('pointerdown', this.onScenePointerDown, this);
    this.input.on('pointermove', this.onLookMove, this);
    this.input.on('pointerup', this.onLookUp, this);
    this.input.on('pointerupoutside', this.onLookUp, this);
    this.input.on('gameout', this.onLookMouseOut, this);
    this.game.events.on(Phaser.Core.Events.BLUR, this.look.reset, this.look);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
  }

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
      makeIcon: (key, size, tint) => this.add.image(0, 0, key).setOrigin(0, 0).setDisplaySize(size, size).setTint(tint),
    });
  }

  private onInteractKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    if (this.hardPaused() || this.mvvm.modal.top !== null) return;
    event.preventDefault();
    this.interact();
  }

  private onAttackKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    if (this.hardPaused() || this.mvvm.modal.top !== null) return;
    event.preventDefault();
    this.attack();
  }

  private onSneakKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    if (this.hardPaused() || this.mvvm.modal.top !== null) return;
    event.preventDefault();
    this.toggleSneak();
  }

  private onAdvanceKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    if (this.mapOpen) {
      event.preventDefault();
      this.closeMap();
      return;
    }
    // 开幕对话进行中：回车/空格补全本页 → 翻页 → 推进（与御膳房「看，飞机！」同一套）。
    if (this.dialogue) {
      if (this.mvvm.modal.top !== null || this.menuModal?.open === true) return;
      event.preventDefault();
      this.advanceDialogue();
      return;
    }
    if (this.hardPaused() || this.mvvm.modal.top !== null) return;
    event.preventDefault();
    if (this.interactAvailable.value) this.interact();
  }

  private onScenePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.mapOpen || this.mvvm.modal.top !== null) return;
    if (isPointerOnUiControl(this, pointer) || this.joystick?.containsPointer(pointer) === true) return;
    // 对话推进（点任意非 UI 区域）：与寝室/御膳房同一个 DialogueReading（长按窥屏）。
    if (this.dialogueVisible.value) {
      this.reading.begin(pointer);
      return;
    }
    if (this.hardPaused()) return;
    if (!this.joystick?.isEnabled) return;
    if (!pointer.wasTouch && pointer.button !== 0) return;
    if (isPointerOnUiControl(this, pointer, ['stage-header', 'cining-controls'])) return;
    this.look.begin(pointer, getViewportPlan().gameWidth, this.lookSide);
  }

  private onLookMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.isDown) this.look.move(pointer);
  }

  private onLookUp(pointer: Phaser.Input.Pointer): void {
    this.look.release(pointer.id, pointer.wasCanceled);
  }

  private onLookMouseOut(): void {
    this.look.release(0, true);
  }

  protected override onBack(): boolean | void {
    if (this.mapOpen) {
      this.closeMap();
      return true;
    }
    return undefined;
  }

  // ------------------------------------------------------------------ 地图

  /** 区域地图控制器：与御膳房共用同一份画布绘制 / 屏幕层覆盖层 / 防误触与关闭逻辑。 */
  private areaMap(): AreaMapController {
    this.areaMapCtl ??= new AreaMapController({
      scene: this,
      // 纹理保留到场景关停：同一状态反复开关地图直接复用，世界变化后签名失配再重画。
      keepTextureOnClose: true,
      onClosed: () => {
        this.syncHud();
      },
    });
    return this.areaMapCtl;
  }

  private get mapOpen(): boolean {
    return this.areaMapCtl?.isOpen === true;
  }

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

  private closeMap(): void {
    this.areaMapCtl?.close();
  }

  // ------------------------------------------------------------------ 菜单 / 存读档

  private saveAvailability(): SaveAvailability {
    return evaluateSaveAvailability({
      preview: this.preview,
      module: 'ch01Cining',
      // 开幕演出中由 `cutscene`（先于 `dialogue`/`not-free-roam` 命中）挡住存档：不能把半截演出存成可玩局面。
      phase: 'explore',
      dialogue: this.dialogue !== null,
      performance: false,
      transition: this.warping || this.expelling || this.pendingBattle !== null,
      cutscene: this.openingActive,
      card: false,
      ended: false,
      modalOpen: this.menuModal?.open === true || this.mapOpen,
    });
  }

  private openMenu(): void {
    if (this.mapOpen) this.closeMap();
    if (this.menuModal?.open === true || this.questPanel?.open === true) return;
    if (!this.ready || this.warping || this.expelling || this.pendingBattle !== null) return;
    this.look.reset();
    // 打开存档菜单前把当前周目（含 explored）落一次盘。
    this.commitStateNow();
    this.menuModal = openGameMenu(this.mvvm, {
      preview: this.preview,
      availability: this.saveAvailability(),
      sceneLabel: '慈宁宫',
      onSave: (slot) => this.saveToSlot(slot),
      onLoad: (save) => {
        void this.loadSave(save);
      },
      onRequestTitle: () => this.openExitConfirm(),
      run: this.bag.read(),
      allowItemUse: true,
      allowSkillUpgrade: true,
      onUpgradeSkill: (characterId, skillId) => this.bag.upgradeSkill(characterId, skillId),
      allowHeartUnlock: true,
      onUnlockHeartNode: (characterId, nodeId) => this.bag.unlockHeartNode(characterId, nodeId),
      onViewItem: (id) => this.bag.view(id),
      onUseItem: (id) => this.bag.use(id),
      onExchangeChips: () => this.bag.exchangeChips(),
      onClose: () => {
        this.menuModal = null;
        this.syncHud();
      },
    });
    this.syncHud();
  }

  private saveToSlot(slot: SaveSlotId): SaveWriteResult {
    const player = this.player;
    if (!player) return { ok: false, slot, reason: 'serialize' };
    this.commitStateNow();
    return saveCiningSlot({
      slot,
      objective: this.objective.value || DEFAULT_OBJECTIVE,
      bgmId: bgmManager.currentBgmId,
      player: {
        x: player.position.x - this.room.origin.x,
        y: player.position.y - this.room.origin.y,
        facing: player.facing,
      },
      run: this.bag.read(),
    });
  }

  private async loadSave(save: SaveDataV1): Promise<void> {
    audioDirector.stopAllLoops();
    await restoreSaveFromScene(this, save, { preview: this.preview });
  }

  private openExitConfirm(): void {
    if (this.exitModal?.open === true) return;
    this.exitModal = openKitchenExitConfirm(this.mvvm, {
      onTitle: () => {
        void enterModule(this, 'title');
      },
      onClose: () => {
        this.exitModal = null;
        this.syncHud();
      },
    });
    this.syncHud();
  }

  // ------------------------------------------------------------------ 转场：进战斗 / 被逐

  private enterBattleWithWarp(launch: CiningBattleLaunch): void {
    if (this.warping || this.warp) return;
    this.warping = true;
    this.look.reset();
    this.setSneak(false);
    this.actionHidden.value = true;
    this.page?.setVisible(false);
    this.questMarkers?.hide();
    this.enemies?.hideAttackFeedback();
    this.highlightRing?.setVisible(false);
    this.alertBar?.hide();
    this.setJoystickVisible(false);
    this.warp = playDreamWarp(this, {
      reduced: this.reduced,
      onComplete: () => {
        void enterModule(this, 'battleCining', launch).catch((error: unknown) => {
          console.warn('[ch01-cining] 进入战斗失败', error);
          this.warping = false;
          this.warp = null;
          this.page?.setVisible(true);
          this.setJoystickVisible(true);
          this.enemies?.resumeAfterReturn(800);
          this.syncHud();
        });
      },
    });
  }

  private setJoystickVisible(visible: boolean): void {
    const joystick = this.joystick as unknown as {
      base?: Phaser.GameObjects.Graphics;
      knob?: Phaser.GameObjects.Graphics;
    } | null;
    joystick?.base?.setVisible(visible);
    joystick?.knob?.setVisible(visible);
  }

  /**
   * C3 回调：警觉满格被梦域吐回**本次进入慈宁宫时被放下的地方**（邮件 uid=286）。
   * 无对白、不等待点击：短白闪 + 短提示，期间 `expelling` 冻结世界并收起警觉条。
   * 落点记录在 `applyEntryPosition()`（首次进门 [24,70] / 战斗返场遇敌点 / 读档落点 / 预览 spot）。
   */
  private handleExpel(): void {
    if (this.warping || this.pendingBattle || this.expelling || !this.ready) return;
    this.expelling = true;
    this.alertBar?.hide();
    this.setSneak(false);
    this.look.reset();
    const finish = (): void => {
      const anchor = this.entryAnchor
        ?? exploreEntryAnchorAtTile(this.room, this.room.spawn.at, this.room.spawn.facing);
      const landing = exploreEntryAnchorTarget(anchor);
      this.player.moveTo(landing.position, landing.facing, false, 0);
      this.headingRad = landing.heading;
      this.cameras.main.centerOn(landing.position.x, landing.position.y);
      this.enemies?.resumeAfterExpel();
      this.expelling = false;
      this.notify('被梦域吐了出去，回到进入此地时的位置。');
      this.updateVision(0, true);
      this.syncHud();
    };
    if (this.reduced) {
      finish();
      return;
    }
    this.cameras.main.flash(180, 233, 229, 220);
    this.time.delayedCall(180, finish);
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

  private updateOpening(dtMs: number): void {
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
  private finishOpening(reason: 'complete' | 'skip'): void {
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
  private disposeOpeningObjects(): void {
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

  // ------------------------------------------------------------------ 后续解谜引导（ch01-cining-guide）

  /** 机关模块抛出的瞬时交互被拒事件（照镜被拒 / 无钥开锁被拒）先入队，帧末按安全态弹出。 */
  private handleGuideEvent(event: CiningGuideEvent): void {
    if (event === 'mirror-rejected') this.guidePending.mirrorRejected = true;
    else if (event === 'lock-rejected') this.guidePending.lockRejected = true;
  }

  /** 引导对话（非开幕）推进一帧：与开幕/御膳房同一套 StoryControls + DialogueReading。 */
  private updateGuideDialogue(dtMs: number): void {
    if (!this.dialogue) return;
    if (
      this.mvvm.modal.top !== null ||
      this.menuModal?.open === true ||
      this.exitModal?.open === true ||
      this.questPanel?.open === true ||
      this.historyModal?.open === true
    ) {
      return;
    }
    if (this.reading.pressed || this.story.blocked) return;
    if (this.story.due(dtMs)) {
      this.advanceDialogue();
      return;
    }
    this.handleDialogueEvents(this.dialogue.tick(dtMs));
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
  private flushGuideTriggers(): void {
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

  private releaseUiFocus(): void {
    try {
      const focused = this.mvvm.focus.focusedWidget;
      if (focused) this.mvvm.focus.blur(focused);
    } catch {
      // 焦点系统还没挂上（单测/无 UI 场景）时不用管。
    }
  }

  private startDialogue(lines: readonly DialogueLine[], onDone?: () => void, important = true): void {
    this.largeDialogue.value = settings.largeText;
    this.story.begin(this.sys.settings.key, lines, this.preview, important);
    this.dialogue = new DialoguePlayer(lines, {
      ...dialogueLayout(this.largeDialogue.value),
      balanceLines: true,
      typeMs: Math.round(DIALOGUE_TYPE_MS * textSpeedFactor(settings.textSpeed)),
    });
    this.dialogueOnDone = onDone ?? null;
    this.highlightRing?.setVisible(false);
    this.dialogueVisible.value = true;
    this.dialogueSpeaker.value = '';
    this.dialogueRole = null;
    this.dialogueTone.value = 'default';
    this.dialogueText.value = '';
    this.dialogueHint.value = '继续';
    this.dialoguePageIndex.value = 0;
    this.dialoguePageCount.value = 1;
    this.historyLineIndex = -1;
    this.lastTyped = 0;
    this.syncHud();
    this.releaseUiFocus();
    this.handleDialogueEvents(this.dialogue.start());
  }

  private handleDialogueEvents(events: readonly DialogueEvent[]): void {
    for (const event of events) {
      if (event.type === 'line') {
        const firstPage = event.pageIndex === 0;
        this.dialogueRole = event.line.role ?? null;
        this.dialogueTone.value = speakerToneForLine(event.line);
        this.dialogueSpeaker.value = speakerLabelForLine(event.line);
        this.dialoguePageIndex.value = event.pageIndex;
        this.dialoguePageCount.value = event.pageCount;
        if (firstPage) {
          if (event.line.sfx !== undefined) {
            audioDirector.playSfxAt(event.line.sfx, { volume: 0.55, rate: 0.95 });
          }
          // 谁开口谁上脸（旁白收脸）；对位唯一真值是 src/story/portraits.ts。
          this.portrait?.alignForLine(event.line);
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
        this.recordHistory(event);
      } else if (event.type === 'type') {
        this.dialogueText.value = event.text;
        this.dialogueHint.value = event.done ? '继续' : '补全';
        this.dialoguePageIndex.value = event.pageIndex;
        this.dialoguePageCount.value = event.pageCount;
        const gained = event.typedCount - this.lastTyped;
        if (gained > 0 && gained <= 2) {
          audioDirector.playTypeBlip(typeVoiceForSpeaker(event.speaker, this.dialogueRole ?? undefined));
        }
        this.lastTyped = event.typedCount;
        if (event.done) this.scheduleAutoAdvance();
        else this.cancelAutoAdvance();
      } else if (event.type === 'complete') {
        this.story.complete();
        this.finishDialogue();
      }
    }
  }

  private recordHistory(event: DialogueEvent & { type: 'line' }): void {
    if (this.historyLineIndex === event.index) return;
    this.historyLineIndex = event.index;
    const narration = speakerToneForLine(event.line) === 'narration';
    this.history.push({
      speaker: speakerLabelForLine(event.line),
      avatar: portraitForSpeaker(event.line.speaker, event.line.role, event.line.portraitEmotion)?.key,
      text: event.line.text,
      narration,
      at: this.time.now,
    });
  }

  private advanceDialogue(): void {
    if (this.story.blocked || this.historyModal?.open === true) return;
    if (this.reading.pressed) return;
    if (!this.dialogue) return;
    if (this.mvvm.modal.top !== null || this.menuModal?.open === true || this.mapOpen || this.exitModal?.open === true) return;
    this.cancelAutoAdvance();
    this.handleDialogueEvents(this.dialogue.requestAdvance());
  }

  private finishDialogue(): void {
    this.cancelAutoAdvance();
    this.dialogue = null;
    const done = this.dialogueOnDone;
    this.dialogueOnDone = null;
    this.dialogueVisible.value = false;
    this.dialogueSpeaker.value = '';
    this.dialogueTone.value = 'default';
    this.dialogueText.value = '';
    this.dialogueHint.value = '继续';
    this.dialoguePageIndex.value = 0;
    this.dialoguePageCount.value = 1;
    this.portrait?.hide();
    done?.();
    this.syncHud();
  }

  /**
   * 「跳过」按钮唯一入口：
   * - 开幕：与自然播完走同一个 `finishOpening('skip')`（幂等、清干净、置已看、还控制权）；
   * - 后续解谜引导：与自然播完走同一个 `finishDialogue()`（onDone 写 `guidesSeen`、收脸与面板）。
   */
  private skipOpening(): void {
    if (!this.openingActive) {
      if (!this.dialogue) return;
      this.cancelAutoAdvance();
      this.story.reset();
      this.finishDialogue();
      return;
    }
    this.cancelAutoAdvance();
    this.story.reset();
    this.finishOpening('skip');
  }

  private cancelAutoAdvance(): void {
    this.reading.cancel();
    this.autoTimer?.remove();
    this.autoTimer = null;
  }

  private scheduleAutoAdvance(): void {
    this.cancelAutoAdvance();
    if (this.story.fast.value || this.historyModal?.open === true) return;
    if (this.menuModal?.open === true) return;
    if (!settings.autoAdvance || !this.dialogue) return;
    if (this.dialogue.state.phase !== 'waiting') return;
    const chars = Array.from(this.dialogue.pageText).length;
    const delay = autoAdvanceDelay(chars, settings.autoSpeed);
    this.autoTimer = this.time.delayedCall(delay, () => {
      this.autoTimer = null;
      if (this.story.skipButton?.pressed) return this.scheduleAutoAdvance();
      if (!this.dialogue || this.historyModal?.open === true || this.menuModal?.open === true) return;
      this.advanceDialogue();
    });
  }

  private openHistory(): void {
    if (this.menuModal?.open === true) return;
    if (this.historyModal?.open === true) return;
    this.cancelAutoAdvance();
    this.historyModal = openDialogueHistory(this.mvvm, this.history.entries, {
      onClose: () => {
        this.historyModal = null;
        if (this.dialogue) this.scheduleAutoAdvance();
      },
    });
    this.historyModal.widget.setScrollFactor(0);
  }

  // ------------------------------------------------------------------ 关停

  private onShutdown(): void {
    this.ready = false;
    this.lifecycle.close();
    // 过场清理（邮件 uid=275）：清替身/气泡/延时器/攻击控制器，取消可能挂着的 stab 定时器；
    // 迟到的 tween/delayedCall 回调第一件事都是 lifecycle.isLive(runId)，不会打进下一轮。
    this.disposeOpeningObjects();
    this.activeGuideId = null;
    this.guideLog = [];
    this.guidePending = { mirrorRejected: false, lockRejected: false };
    this.forwardBlockArmed = true;
    this.forwardBlockCount = 0;
    this.historyModal?.close('scene');
    this.historyModal = null;
    this.story.reset();
    this.areaMapCtl?.destroy();
    this.areaMapCtl = null;
    this.input.off('pointerdown', this.onScenePointerDown, this);
    this.input.off('pointermove', this.onLookMove, this);
    this.input.off('pointerup', this.onLookUp, this);
    this.input.off('pointerupoutside', this.onLookUp, this);
    this.input.off('gameout', this.onLookMouseOut, this);
    this.game.events.off(Phaser.Core.Events.BLUR, this.look.reset, this.look);
    this.look.reset();
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.off('keydown-E', this.onInteractKey, this);
      keyboard.off(`keydown-${BACKSTAB_KEY}`, this.onAttackKey, this);
      keyboard.off('keydown-SHIFT', this.onSneakKey, this);
      keyboard.off('keydown-SPACE', this.onAdvanceKey, this);
      keyboard.off('keydown-ENTER', this.onAdvanceKey, this);
    }
    this.keys = null;
    this.joystick?.destroy();
    this.joystick = null;
    this.menuModal?.close('scene');
    this.menuModal = null;
    this.exitModal?.close('scene');
    this.exitModal = null;
    this.questPanel?.close('scene');
    this.questPanel = null;
    this.warp?.destroy();
    this.warp = null;
    this.warping = false;
    // 获得物品卡片/图标/排队统一收尾（寝室同款 DormPickup；与场景实例复用解耦）。
    destroyExplorePickup(this);
    this.explorePickup = null;
    this.portrait?.destroy();
    this.portrait = null;
    // 逆序销毁模块；每个模块只销毁自己的 GameObject。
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
    this.questMarkers?.destroy();
    this.questMarkers = null;
    this.highlightRing?.destroy();
    this.highlightRing = null;
    this.alertBar?.destroy();
    this.alertBar = null;
    if (this.preview) clearFogMemory(this.room?.id ?? 'ch01-cining');
    audioDirector.stopAllLoops();
    if (import.meta.env.DEV) {
      delete (window as unknown as { __avmCining?: unknown }).__avmCining;
    }
  }

  // ------------------------------------------------------------------ DEV / 预览验收

  private teleportTo(col: number, row: number): void {
    if (!this.preview && !this.debug) return;
    const tile = nearestStandable(this.room, Math.round(col), Math.round(row));
    const pos = tileCenter(this.room, tile[0], tile[1]);
    this.player.moveTo(pos, this.player.facing, false, 0);
    this.cameras.main.centerOn(pos.x, pos.y);
    this.updateVision(0, true);
    this.syncMarkersAndBar();
  }

  private installDebugHook(): void {
    if (!import.meta.env.DEV) return;
    const hook = Object.assign(() => this.debugSnapshot(), this.preview
      ? {
          teleport: (col: number, row: number): unknown => {
            this.teleportTo(Number(col), Number(row));
            return this.debugSnapshot();
          },
          interact: (): unknown => {
            this.interact();
            return this.debugSnapshot();
          },
          attack: (): unknown => {
            this.attack();
            return this.debugSnapshot();
          },
          openMap: (): unknown => {
            this.openMap();
            return this.debugSnapshot();
          },
          closeMap: (): unknown => {
            this.closeMap();
            return this.debugSnapshot();
          },
          advance: (): unknown => {
            this.advanceDialogue();
            return this.debugSnapshot();
          },
          skipOpening: (): unknown => {
            this.skipOpening();
            return this.debugSnapshot();
          },
          skipGuide: (): unknown => {
            this.skipOpening();
            return this.debugSnapshot();
          },
          /** DEV 预览：直接设地图警觉度 0–100（截图/验收「相同警觉值对比」「满格吐出」用；不写盘）。 */
          setExposure: (value: number): unknown => {
            this.enemies?.setExposureForPreview(Number(value));
            this.syncExposureBar();
            return this.debugSnapshot();
          },
        }
      : {});
    (window as unknown as { __avmCining?: typeof hook }).__avmCining = hook;
  }

  private debugSnapshot(): unknown {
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
      /** 公共顶部警觉条快照（几何/显隐/危急文案，两地图同构，验收只读）。 */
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
