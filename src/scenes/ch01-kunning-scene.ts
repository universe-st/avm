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
  KITCHEN_CAST,
  KUNNING_ASSET_KEYS,
  castDir,
  castScale,
} from '../assets/keys';
import { CROUCH_CYCLE, WALK_CYCLE, gaitDistance } from '../actors/gait';
import { PlayerActor } from '../actors/player-actor';
import { KunningJiangfeiBody } from '../actors/kunning-jiangfei';
import { audioDirector } from '../audio/audio-director';
import { bgmManager } from '../audio/bgm-manager';
import { typeVoiceForSpeaker } from '../audio/type-voice';
import { enterModule } from '../app/director';
import { FieldBag } from '../app/field-bag';
import { SceneLifecycle } from '../app/scene-lifecycle';
import { autoAdvanceDelay, controlSettings, resolveReducedMotion, settings, textSpeedFactor } from '../app/settings';
import { getViewportPlan } from '../app/viewport';
import { SCENE_KEYS } from '../app/scene-keys';
import { saveProgress } from '../app/progress';
import { adoptRunState } from '../app/run-store';
import { isStageLaunchContext, stageBoolParam, stageParam, type StageLaunchContext } from '../dev/stage-types';
import { canKeepSneak, canStartSneak } from '../map/core/cover';
import { formatStealthCountdown, stealthCountdownCritical } from '../map/core/stealth';
import { facingFromVector, moveWithCollision } from '../map/core/collision';
import { kitchenMovement } from '../map/core/kitchen-movement';
import { KITCHEN_PLAYER_FOOT } from '../map/player-foot';
import { castVisionPolygon, facingToRadians, tileKey, tilesInAmbient, tilesInPolygon } from '../map/core/vision';
import { canStandAt, distance, tileCenter, worldToTile } from '../map/core/room';
import {
  KUNNING_LION_TARGET,
  areKunningLionsAligned,
  completeKunningGate,
  kunningAutoObjective,
  normalizeKunningLions,
} from '../map/core/kunning-puzzle';
import type { Facing, MapPoint, RoomDef } from '../map/types';
import { KUNNING_POINTS, KUNNING_ZONES, kunningRoom, type KunningTile } from '../map/rooms/ch01-kunning';
import { CiningFog } from '../world/cining-fog';
import { KunningEnemies } from '../world/kunning-enemies';
import { KunningPuzzles } from '../world/kunning-puzzles';
import { KunningChests } from '../world/kunning-chests';
import { KunningGarden } from '../world/kunning-garden';
import { clearFogMemory, fogMemoryFor } from '../world/kitchen-fog-memory';
import type { KunningBattleRequest, KunningContext, KunningNormalBattleRequest } from '../world/kunning-context';
import type { KunningCuePlan } from '../world/kunning-script-cues';
import { planKunningSegment, shouldTriggerKunningEdictRejected } from '../world/kunning-script-cues';
import {
  KUNNING_ACTIONS,
  KUNNING_NOTICES,
  KUNNING_SCRIPT,
  type KunningCue,
  type KunningScriptId,
} from '../story/ch01-kunning';
import {
  clearKunningPatrol,
  makeKunningCarry,
  setKunningExplored,
  type KunningState,
} from '../app/kunning-state';
import type { RunStateV1 } from '../rpg/run-state';
import { buildKunningHud, kunningSlots } from '../ui/kunning-hud';
import { AreaMapController } from '../ui/area-map';
import {
  KUNNING_MAP_TEXTURE_KEY,
  kunningAreaMapDrawSpec,
  kunningMapSignature,
  type KunningMapView,
} from '../ui/kunning-map';
import { actionBoxOrigin } from '../ui/control-layout';
import { interactHint } from '../ui/interaction-hint';
import type { AttackFeedbackState } from '../ui/attack-target';
import { AttackOpportunityCue } from '../ui/attack-opportunity';
import { attackVerbFor } from '../ui/attack-target';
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
import { openKunningEndingCard } from '../ui/kunning-ending-card';
import { playDreamWarp, type DreamWarpHandle } from '../ui/dream-warp';
import { LAYERS, SCREEN_LAYERS, characterDepth } from '../render/layers';
import { ExploreAlertBar } from '../ui/explore-alert-bar';
import {
  captureExploreEntryAnchor,
  exploreEntryAnchorAtTile,
  exploreEntryAnchorTarget,
  type ExploreEntryAnchor,
} from '../world/explore-entry-anchor';
import { exposureStage } from '../map/core/exposure';
import { evaluateSaveAvailability, type SaveAvailability } from '../app/save/save-availability';
import { readRestorePayload, type SaveDataV1, type SaveSlotId } from '../app/save/schema';
import type { SaveWriteResult } from '../app/save/save-store';
import { saveKunningSlot } from '../app/save/kunning-save';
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
import { DialoguePortrait } from '../ui/dialogue-portrait';
import { CgOverlay } from '../ui/cg-overlay';
import { DialogueReading } from '../ui/dialogue-reading';
import { StoryControls } from '../ui/story-controls';
import { openDialogueHistory } from '../ui/history-modal';
import {
  CH01_KUNNING_GATE_BATTLE_ID,
  CH01_KUNNING_BOSS_BATTLE_ID,
  CH01_KUNNING_BATTLE_ID,
} from '../battle/data/kunning-battle';

/**
 * 第一章第四节 · 坤宁宫宫苑探索场景（`ch01-kunning`）。
 *
 * 唯一调度者：六幕剧情与门岗补段（`KUNNING_SCRIPT`）的触发、对话、演出 cue、战斗转场、
 * 世界模块（宫苑 / 巡逻敌人 / 四狮莲池机关 / 宝箱）、存档与 DEV 验收快照都在这里汇合。
 * 场景不硬编码台词；所有目标行 / 动作名 / 短通知来自 `kunning-text.ts`，所有演出节拍来自
 * `KUNNING_SCRIPT` 的 beats（`planKunningSegment()` 摊平成逐句 cue 计划）。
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

type KunningPreviewPhase =
  | 'opening'
  | 'explore'
  | 'gate'
  | 'fountain'
  | 'boss'
  | 'form'
  | 'done'
  | 'eavesdrop'
  | 'edict'
  | 'barrier';

interface KunningBattleLaunchPayload {
  readonly encounterId: string;
  readonly encounter?: KunningNormalBattleRequest;
  readonly returnTo: 'kunning';
  readonly resumeAt: 'explore';
  readonly point: { readonly x: number; readonly y: number; readonly heading: number };
  readonly preview: boolean;
  readonly seed: number;
  readonly carry: Record<string, unknown>;
  readonly clearedIds: readonly string[];
  readonly allowReturn: true;
}

interface KunningReturnData {
  readonly retry: 'explore';
  readonly victory: boolean;
  readonly cleared: readonly string[];
  readonly point?: { readonly x: number; readonly y: number; readonly heading?: number };
  readonly preview: boolean;
  readonly carry?: Record<string, unknown>;
  readonly battleId?: string;
  readonly outcome?: string;
  readonly retreat?: boolean;
}

interface KunningSceneCarry extends Readonly<Record<string, unknown>> {
  readonly run?: RunStateV1;
}

interface ScriptLogEntry {
  readonly id: KunningScriptId | null;
  readonly lineIndex: number;
  readonly speaker: string;
  readonly text: string;
}

interface CueLogEntry {
  readonly cue: KunningCue;
  readonly script: KunningScriptId | null;
  readonly at: number;
}

type PendingBattle =
  | { readonly mode: 'normal'; readonly request: KunningNormalBattleRequest }
  | { readonly mode: 'gate' }
  | { readonly mode: 'boss' };

const PLAYER_SCALE = 0.6138;
const PLAYER_HEAD_OFFSET = 232;
const BACKSTAB_KEY = 'K';
const SNEAK_HINT_MS = 1500;
const NOTICE_MS = 2600;
const ACTION_REACH = 232;
const EXPLORE_SAVE_DEBOUNCE_MS = 1200;
const REENTRY_GRACE_MS = 2500;
const GATE_REACH_TILES = 2.4;
const EAVESDROP_REACH_TILES = 2.2;
const WASTE_PILE_REACH_TILES = 2.2;
const DRAFT_REACH_TILES = 1.9;
const CINING_RETURN_REACH_TILES = 1.5;
const BARRIER_REPEAT_NOTICE = '心防仍在，寻常办法破不开。';
const GATE_BREAKOUT_NOTICE = '金吾卫识破了伪装——突围！';
const BOSS_RETRY_NOTICE = '心防已散，蒋妃还在门前等着。';

const PREVIEW_SPOT_TILES: Readonly<Record<string, readonly [number, number]>> = {
  entrance: KUNNING_POINTS.spawn,
  southStreet: [32, 78],
  hydrangea: [13, 65],
  westAlley: [13, 45],
  eavesdrop: KUNNING_POINTS.eavesdrop,
  backLane: [51, 67],
  edict: KUNNING_POINTS.wastePile,
  yangxin: KUNNING_POINTS.yangxinGate,
  court: [32, 28],
  pool: KUNNING_POINTS.frontPoolCenter,
  inner: [32, 24],
  return: KUNNING_POINTS.ciningReturn,
};

const PREVIEW_PHASE_SPOT: Readonly<Record<KunningPreviewPhase, string | null>> = {
  opening: null,
  explore: null,
  gate: 'yangxin',
  fountain: 'pool',
  boss: 'inner',
  form: 'inner',
  done: 'yangxin',
  eavesdrop: 'eavesdrop',
  edict: 'edict',
  barrier: 'inner',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizePreviewPhase(raw: string | null | undefined): KunningPreviewPhase {
  const allowed: readonly KunningPreviewPhase[] = [
    'opening', 'explore', 'gate', 'fountain', 'boss', 'form', 'done', 'eavesdrop', 'edict', 'barrier',
  ];
  return allowed.includes(raw as KunningPreviewPhase) ? (raw as KunningPreviewPhase) : 'explore';
}

function readKunningReturnPayload(data: unknown): KunningReturnData | null {
  if (!isRecord(data)) return null;
  if (data.retry !== 'explore' && typeof data.victory !== 'boolean') return null;
  if (typeof data.victory !== 'boolean' && data.outcome === undefined) return null;
  const victory = data.victory === true || data.outcome === 'victory' || data.outcome === 'boss-victory';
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
  const battleId = typeof data.battleId === 'string' ? data.battleId
    : typeof data.encounterId === 'string' ? data.encounterId : undefined;
  return {
    retry: 'explore',
    victory,
    cleared,
    ...(point ? { point } : {}),
    preview: data.preview === true,
    ...(isRecord(data.carry) ? { carry: data.carry } : {}),
    ...(battleId !== undefined ? { battleId } : {}),
    ...(typeof data.outcome === 'string' ? { outcome: data.outcome } : {}),
    retreat: data.retreat === true,
  };
}

function nearestStandable(room: RoomDef, col: number, row: number): readonly [number, number] {
  const seen = new Set<string>([tileKey(col, row)]);
  const queue: Array<readonly [number, number]> = [[col, row]];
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

/** 莲池核心区边界：从分区表 `poolCore` 派生，不写死坐标。 */
function kunningPoolCoreBounds(): { minCol: number; minRow: number; maxCol: number; maxRow: number } {
  const rect = KUNNING_ZONES.find((zone) => zone.id === 'poolCore')?.rect ?? [24, 36, 40, 52];
  return { minCol: rect[0], minRow: rect[1], maxCol: rect[2], maxRow: rect[3] };
}

export class Ch01KunningScene extends UIScene {
  // ------------------------------------------------------------------ 进入参数
  private preview = false;
  private debug = false;
  private seed = 1;
  private previewSpot: string | null = null;
  private previewPhase: KunningPreviewPhase = 'explore';
  private restore: SaveDataV1 | null = null;
  private returnData: KunningReturnData | null = null;
  private freshEntry = true;
  private carry: KunningSceneCarry | null = null;
  private resumeExplore = false;

  // ------------------------------------------------------------------ 世界
  private bag!: FieldBag;
  private room!: RoomDef;
  private state!: KunningState;
  private player!: PlayerActor;
  private jiangfeiBody!: KunningJiangfeiBody;
  private ctx!: KunningContext;
  private fog: CiningFog | null = null;
  private enemies: KunningEnemies | null = null;
  private puzzles: KunningPuzzles | null = null;
  private chests: KunningChests | null = null;
  private garden: KunningGarden | null = null;
  private visible = new Set<string>();
  private explored = new Set<string>();
  private visionClock = 0;
  private visionMemoRoom: RoomDef | null = null;
  private visionMemoX = Number.NaN;
  private visionMemoY = Number.NaN;
  private visionMemoHeading = Number.NaN;
  private visionMemoFacing = '';
  private visionMemoExplored = -1;
  private exploreDirty = false;
  private exploreSaveAt = 0;
  private headingRad = -Math.PI / 2;
  private fogRevision = 0;
  /** 莲池核心区（分区表 poolCore rect）：进入后环境光临时 8 格并把整池标 visible/explored。 */
  private poolCoreBounds = kunningPoolCoreBounds();
  private poolCoreKeys: string[] = [];
  /** 演出期间额外强制揭开的正殿内门/门前格。 */
  private innerRevealKeys: string[] = [];
  /** 4-A 显影 / 4-B 泉脉贯通（water-converge → 进战前）强制揭雾；战斗返场/init 复位。 */
  private poolForceReveal = false;
  private visionMemoPoolMode = '';

  // ------------------------------------------------------------------ 剧本 / 演出
  private readonly lifecycle = new SceneLifecycle();
  private activeScriptId: KunningScriptId | null = null;
  private scriptCuePlan: KunningCuePlan | null = null;
  private scriptLog: ScriptLogEntry[] = [];
  private cueLog: CueLogEntry[] = [];
  private openingActive = false;
  private openingFinished = false;
  private openingLog: ScriptLogEntry[] = [];
  private cueArtifacts: Phaser.GameObjects.GameObject[] = [];
  private cueTimers: Phaser.Time.TimerEvent[] = [];
  private clueOverlay: Phaser.GameObjects.Container | null = null;
  private eavesdropOverlay: Phaser.GameObjects.Container | null = null;
  private eavesdropSilhouettes: Array<{ image: Phaser.GameObjects.Image; key: string }> = [];
  private eavesdropBubble: Phaser.GameObjects.Container | null = null;
  private eavesdropRevealKeys: string[] = [];
  private eavesdropCameraStopped = false;
  private eavesdropCamTarget: MapPoint | null = null;
  private jiangfeiNpc: KunningJiangfeiBody | null = null;
  private jiangfeiNpcPos: { x: number; y: number } | null = null;
  private disguiseFlickering = false;
  private nextFlickerAt = 0;
  private solvedCinematicPlayed = false;
  private solvedDetectedAt = 0;
  private gateUnmaskedArmed = true;
  private gatePassArmed = true;
  private gateInterrogateBusy = false;
  private barrierNoticeAt = 0;
  private lastEdictRejectedAt = -1;
  private edictRejectCount = 0;
  private endingCard: ModalHandle | null = null;
  private deferAfterEntry: (() => void) | null = null;

  // ------------------------------------------------------------------ 对话
  private dialogue: DialoguePlayer | null = null;
  private portrait: DialoguePortrait | null = null;
  private cg: CgOverlay | null = null;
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

  // ------------------------------------------------------------------ 输入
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
  private lastActionSource: 'puzzle' | 'edict' | 'chest' | 'return' | 'gate' | 'inner' | 'eavesdrop' | null = null;
  private lastNotice = '';

  // ------------------------------------------------------------------ 状态 / 模态 / 转场
  private ready = false;
  private warping = false;
  private warp: DreamWarpHandle | null = null;
  private pendingBattle: PendingBattle | null = null;
  private expelling = false;
  private areaMapCtl: AreaMapController | null = null;
  private alertBar: ExploreAlertBar | null = null;
  private entryAnchor: ExploreEntryAnchor | null = null;
  private menuModal: ModalHandle | null = null;
  private exitModal: ModalHandle | null = null;
  private lastBattleReturn: { readonly victory: boolean; readonly cleared: readonly string[]; readonly battleId: string | null } | null = null;
  private questViews: readonly QuestView[] = [];
  private tracking: TrackingState = NO_TRACKING;
  private questPanel: QuestPanelHandle | null = null;
  private questMarkers: QuestMarkers | null = null;
  private highlightRing: Phaser.GameObjects.Ellipse | null = null;

  // ------------------------------------------------------------------ HUD refs
  private readonly objective = ref('');
  private readonly notice = ref('');
  private readonly interactLabel = ref(interactHint('交互'));
  private readonly interactAvailable = ref(false);
  private readonly attackLabel = ref(interactHint('攻击', BACKSTAB_KEY));
  private readonly attackAvailable = ref(false);
  private readonly attackState = ref<AttackFeedbackState>('none');
  private readonly backstabDisguised = ref(false);
  private readonly attackHidden = ref(false);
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
    super(SCENE_KEYS.ch01Kunning);
  }

  private get reduced(): boolean {
    return resolveReducedMotion();
  }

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
    this.resumeExplore = false;
    this.warping = false;
    this.warp = null;
    this.pendingBattle = null;
    this.expelling = false;
    this.areaMapCtl?.destroy();
    this.areaMapCtl = null;
    this.entryAnchor = null;
    this.menuModal = null;
    this.exitModal = null;
    this.endingCard = null;
    this.questViews = [];
    this.tracking = NO_TRACKING;
    this.questPanel = null;
    this.questSummary.value = '';
    this.questsAvailable.value = false;
    this.backstabCue.reset();
    this.ready = false;
    this.currentAction = null;
    this.lastActionSource = null;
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
    this.objective.value = '';
    this.attackHidden.value = false;
    this.openingActive = false;
    this.openingFinished = false;
    this.activeScriptId = null;
    this.scriptCuePlan = null;
    this.scriptLog = [];
    this.cueLog = [];
    this.openingLog = [];
    this.cueArtifacts = [];
    this.cueTimers = [];
    this.clueOverlay = null;
    this.eavesdropOverlay = null;
    this.eavesdropSilhouettes = [];
    this.eavesdropBubble = null;
    this.eavesdropRevealKeys = [];
    this.eavesdropCameraStopped = false;
    this.eavesdropCamTarget = null;
    this.jiangfeiNpc = null;
    this.jiangfeiNpcPos = null;
    this.disguiseFlickering = false;
    this.nextFlickerAt = 0;
    this.solvedCinematicPlayed = false;
    this.solvedDetectedAt = 0;
    this.poolForceReveal = false;
    this.visionMemoPoolMode = '';
    this.poolCoreKeys = [];
    this.innerRevealKeys = [];
    this.gateUnmaskedArmed = true;
    this.gatePassArmed = true;
    this.gateInterrogateBusy = false;
    this.barrierNoticeAt = 0;
    this.lastEdictRejectedAt = -1;
    this.edictRejectCount = 0;
    this.deferAfterEntry = null;
    this.dialogue = null;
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

    if (isStageLaunchContext(data)) {
      const context: StageLaunchContext = data;
      this.preview = true;
      this.debug = stageBoolParam(context, 'debug', false);
      this.seed = context.seed;
      this.previewPhase = normalizePreviewPhase(stageParam(context, 'phase'));
      this.previewSpot = stageParam(context, 'spot') ?? null;
      return;
    }
    if (!isRecord(data)) return;
    if (data.preview === true) this.preview = true;
    this.seed = typeof data.seed === 'number' && Number.isFinite(data.seed) ? Math.trunc(data.seed) : 1;
    this.restore = readRestorePayload(data);
    this.returnData = readKunningReturnPayload(data);
    this.resumeExplore = data.resume === 'explore';
    this.freshEntry = this.restore === null && this.returnData === null && !this.resumeExplore;
    if (isRecord(data.carry)) {
      const candidate = data.carry;
      if (candidate.run === undefined || (isRecord(candidate.run) && typeof candidate.run.version === 'number')) {
        this.carry = candidate as KunningSceneCarry;
      }
    }
    if (this.returnData?.preview === true) this.preview = true;
  }

  override create(): void {
    this.lifecycle.beginRun();
    this.restore = this.restore ?? null;
    this.ready = false;

    const carryRun = this.returnCarryRun();
    const initialRun = this.restore?.run ?? (this.preview ? carryRun ?? undefined : undefined);
    this.bag = new FieldBag(this.preview, this.seed, initialRun);
    if (carryRun) {
      if (this.preview) this.bag.write(carryRun);
      else adoptRunState(carryRun, { preview: false });
    }
    const carriedState = this.returnData?.carry ? this.bag.adoptKunningCarry(this.returnData.carry) : null;
    this.state = carriedState ?? this.bag.kunning();
    if (this.preview) this.applyPreviewConvenience();
    if ((this.restore !== null || this.returnData !== null) && !this.state.openingSeen) {
      this.state.openingSeen = true;
      this.bag.saveKunning(this.state);
    }
    this.room = kunningRoom({ innerOpen: areKunningLionsAligned(this.state.lions), yangxinOpen: this.state.completed === true });
    this.visionClock = 0;
    this.visionMemoRoom = null;
    this.visionMemoX = Number.NaN;
    this.visionMemoY = Number.NaN;
    this.visionMemoHeading = Number.NaN;
    this.visionMemoFacing = '';
    this.visionMemoExplored = -1;
    this.fogRevision = 0;
    this.poolForceReveal = false;
    this.visionMemoPoolMode = '';
    {
      this.poolCoreBounds = kunningPoolCoreBounds();
      const { minCol, minRow, maxCol, maxRow } = this.poolCoreBounds;
      this.poolCoreKeys = [];
      for (let row = minRow; row <= maxRow; row += 1) {
        for (let col = minCol; col <= maxCol; col += 1) this.poolCoreKeys.push(tileKey(col, row));
      }
      // 正殿内门门格 cols 30–34 rows 21–22 + 门前前庭（cols 26–38 × rows 17–30）。
      this.innerRevealKeys = [];
      for (let row = 17; row <= 30; row += 1) {
        for (let col = 26; col <= 38; col += 1) this.innerRevealKeys.push(tileKey(col, row));
      }
    }
    this.cameras.main.setBounds(0, 0, this.room.size[0] * this.room.tileSize, this.room.size[1] * this.room.tileSize);

    const memoryId = 'ch01.kunning';
    if (this.freshEntry || this.preview || this.restore !== null) clearFogMemory(memoryId);
    const memory = fogMemoryFor(memoryId);
    this.explored = memory.tiles;
    if (this.preview) this.explored.clear();
    for (const key of this.state.explored) this.explored.add(key);
    this.visible = new Set<string>();

    this.createPlayer();
    this.createJiangfeiBody();
    this.portrait = new DialoguePortrait(this, this.reduced);
    this.cg = new CgOverlay(this, this.reduced);
    this.createLayersAndModules();
    this.applyEntryPosition();

    super.create();
    this.reading.bind();
    this.page?.setScrollFactor(0);
    audioDirector.attach(this);
    bgmManager.enterScene(this);
    this.installInput();
    this.cameras.main.fadeIn(this.reduced ? 160 : 320, 233, 229, 220);
    this.ready = true;
    saveProgress('kunning.explore', { preview: this.preview });
    this.updateVision(0, true);
    this.syncPlayerForm();
    this.syncQuests();
    this.syncHud();
    this.installDebugHook();

    const openingEntry = this.decideOpeningEntry();
    if (openingEntry === 'play') this.startOpening();
    const defer = this.deferAfterEntry;
    this.deferAfterEntry = null;
    defer?.();
  }

  private returnCarryRun(): RunStateV1 | null {
    const carry = this.returnData?.carry ?? this.carry;
    if (!carry) return null;
    const run = carry.run;
    if (isRecord(run) && typeof run.version === 'number') {
      return run as unknown as RunStateV1;
    }
    return null;
  }

  private decideOpeningEntry(): 'play' | 'none' {
    if (this.preview) {
      if (this.previewPhase === 'opening') return 'play';
      return 'none';
    }
    if (this.restore !== null || this.returnData !== null) return 'none';
    return this.state.openingSeen ? 'none' : 'play';
  }

  /** 预览 phase 的便利初始状态（只在内存里；预览 FieldBag 写样本不落盘）。 */
  private applyPreviewConvenience(): void {
    const s = this.state;
    const phase = this.previewPhase;
    const solveLions = (): void => {
      s.lions = [...KUNNING_LION_TARGET];
      s.lionIntroSeen = true;
      s.barrierSeen = true;
    };
    if (phase !== 'opening') s.openingSeen = true;
    switch (phase) {
      case 'gate':
        s.eavesdropSeen = true;
        s.breakoutSeen = true;
        break;
      case 'fountain':
        s.eavesdropSeen = true;
        s.edictClue = true;
        s.lionIntroSeen = false;
        break;
      case 'boss':
        s.eavesdropSeen = true;
        s.edictClue = true;
        solveLions();
        this.solvedCinematicPlayed = true;
        break;
      case 'form':
        s.eavesdropSeen = true;
        s.edictClue = true;
        solveLions();
        s.bossDefeated = true;
        s.jiangfeiForm = true;
        s.hasWitnessedTransformation = true;
        this.solvedCinematicPlayed = true;
        break;
      case 'done':
        s.eavesdropSeen = true;
        s.edictClue = true;
        solveLions();
        s.bossDefeated = true;
        s.jiangfeiForm = true;
        s.hasWitnessedTransformation = true;
        s.completed = true;
        this.solvedCinematicPlayed = true;
        break;
      case 'eavesdrop':
        break;
      case 'edict':
        s.eavesdropSeen = true;
        break;
      case 'barrier':
        s.eavesdropSeen = true;
        s.edictClue = true;
        s.lionIntroSeen = true;
        break;
      default:
        break;
    }
    this.bag.saveKunning(s);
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

  private createJiangfeiBody(): void {
    this.jiangfeiBody = new KunningJiangfeiBody(
      this,
      this.room.size[1] * this.room.tileSize,
      this.player.facing,
    );
    this.jiangfeiBody.setVisible(false);
    this.jiangfeiBody.update(0, this.player.position);
  }

  private syncPlayerForm(): void {
    const jiangfei = this.state.jiangfeiForm === true;
    const disguised = this.enemies?.disguised === true;
    this.player.display?.setVisible(!jiangfei && !disguised);
    if (this.jiangfeiBody) {
      this.jiangfeiBody.setVisible(jiangfei);
      if (jiangfei) this.jiangfeiBody.update(0, this.player.position);
    }
  }

  private createLayersAndModules(): void {
    const ctx: KunningContext = {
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
      battle: (request: KunningBattleRequest) => this.requestBattle(request),
      isWorldPaused: () => this.hardPaused(),
      now: () => this.time.now,
      safeAreaTop: () => this.mvvm.root.safeAreaInsets.top,
    };
    if (this.preview || this.debug) {
      ctx.debugTeleport = (col: number, row: number) => this.teleportTo(col, row);
    }
    this.ctx = ctx;
    this.garden = new KunningGarden(this.ctx);
    this.fog = new CiningFog(this, this.room, {
      memoryId: 'ch01.kunning',
      reduced: this.reduced,
      preview: this.preview,
      clearMemory: false,
    });
    this.enemies = new KunningEnemies(this.ctx, { onExpel: () => this.handleExpel() });
    this.puzzles = new KunningPuzzles(this.ctx);
    this.chests = new KunningChests(this.ctx);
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
      this.applyBattleReturn(this.returnData);
      this.enemies?.resumeAfterReturn(REENTRY_GRACE_MS);
      facing = player.facing;
    } else if (this.preview && this.previewSpot) {
      const tile = this.resolvePreviewSpot(this.previewSpot);
      const pos = tileCenter(this.room, tile[0], tile[1]);
      player.moveTo(pos, this.room.spawn.facing, false, 0);
      this.cameras.main.centerOn(pos.x, pos.y);
      facing = this.room.spawn.facing;
    } else if (this.preview && !normalizePreviewPhase(this.previewPhase).startsWith('explore')) {
      const defaultSpot = PREVIEW_PHASE_SPOT[this.previewPhase];
      if (defaultSpot) {
        const tile = this.resolvePreviewSpot(defaultSpot);
        const pos = tileCenter(this.room, tile[0], tile[1]);
        player.moveTo(pos, this.room.spawn.facing, false, 0);
        this.cameras.main.centerOn(pos.x, pos.y);
        facing = this.room.spawn.facing;
      }
    } else {
      const spawnPos = tileCenter(this.room, this.room.spawn.at[0], this.room.spawn.at[1]);
      this.cameras.main.centerOn(spawnPos.x, spawnPos.y);
    }
    this.headingRad = facingToRadians(facing);
    this.entryAnchor = captureExploreEntryAnchor(this.room, player.position, player.facing, this.headingRad);
    if (this.preview && this.previewPhase === 'gate') this.enemies?.beginEunuchDisguise();
  }

  private applyBattleReturn(ret: KunningReturnData): void {
    this.poolForceReveal = false;
    const state = this.state;
    const bid = ret.battleId;
    const outcome = ret.outcome;
    const isGate = bid === CH01_KUNNING_GATE_BATTLE_ID || outcome === 'retreat' || ret.retreat === true;
    const isBoss = !isGate && (bid === CH01_KUNNING_BOSS_BATTLE_ID || outcome === 'boss-victory' || outcome === 'boss-defeat');
    const victory = ret.victory === true;
    this.lastBattleReturn = { victory, cleared: [...ret.cleared], battleId: bid ?? null };

    if (isGate) {
      this.placeAtReturnPoint(ret.point, KUNNING_POINTS.southWestSafe, -Math.PI / 2);
      if (!state.breakoutSeen) {
        this.deferAfterEntry = () => {
          // 1-D `gateRetreat` 已由战斗场景在撤退前播完（`kunningBattleTalkLines('gateRetreat')`）；
          // 探索侧返场只播 2-A `escapeReturn`，不重复。
          this.startScript('escapeReturn', () => {
            state.breakoutSeen = true;
            this.commitStateNow();
            this.syncHud();
          });
        };
      }
      this.commitStateNow();
      return;
    }

    if (isBoss) {
      if (victory) {
        state.lions = normalizeKunningLions(state.lions);
        this.solvedCinematicPlayed = true;
        this.placeAtReturnPoint(ret.point, KUNNING_POINTS.bossDefeatRespawn, -Math.PI / 2);
        this.commitStateNow();
        this.deferAfterEntry = () => {
          this.startScript('bossFinish', () => {
            state.bossDefeated = true;
            state.jiangfeiForm = true;
            state.hasWitnessedTransformation = true;
            this.solvedCinematicPlayed = true;
            this.syncPlayerForm();
            this.commitStateNow();
            saveProgress('kunning.explore', { preview: this.preview });
            this.notify('已取得蒋妃的样貌。');
            this.syncHud();
          });
        };
      } else {
        this.solvedCinematicPlayed = true;
        this.placeAtReturnPoint(ret.point, KUNNING_POINTS.bossDefeatRespawn, -Math.PI / 2);
        this.notify(BOSS_RETRY_NOTICE);
        this.commitStateNow();
      }
      return;
    }

    // 普通遭遇战
    if (victory) {
      for (const id of ret.cleared) {
        clearKunningPatrol(state, id, this.time.now);
      }
      if (state.cleared.length > 0) this.notify('已清除交战的守卫。');
    } else {
      this.notify('败退，回到遇敌前的位置。');
    }
    this.placeAtReturnPoint(ret.point, KUNNING_POINTS.spawn, this.headingRad);
    this.commitStateNow();
  }

  private placeAtReturnPoint(
    point: { readonly x: number; readonly y: number; readonly heading?: number } | undefined,
    fallbackTile: KunningTile,
    fallbackHeading: number,
  ): void {
    const player = this.player;
    let pos: MapPoint;
    let heading = fallbackHeading;
    if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
      pos = { x: point.x, y: point.y };
      if (Number.isFinite(point.heading)) heading = point.heading as number;
      if (!canStandAt(this.room, pos, KITCHEN_PLAYER_FOOT)) {
        const tile = worldToTile(this.room, pos);
        if (tile) {
          const near = nearestStandable(this.room, tile.col, tile.row);
          pos = tileCenter(this.room, near[0], near[1]);
        } else {
          pos = tileCenter(this.room, fallbackTile[0], fallbackTile[1]);
        }
      }
    } else {
      const near = nearestStandable(this.room, fallbackTile[0], fallbackTile[1]);
      pos = tileCenter(this.room, near[0], near[1]);
    }
    const facing = facingFromVector(Math.cos(heading), Math.sin(heading), 'up');
    player.moveTo(pos, facing, false, 0);
    this.headingRad = heading;
    this.cameras.main.centerOn(pos.x, pos.y);
  }

  private spawnTile(): readonly [number, number] {
    if (this.preview) {
      const spot = this.previewSpot ?? PREVIEW_PHASE_SPOT[this.previewPhase];
      if (spot) {
        const tile = this.resolvePreviewSpot(spot);
        return nearestStandable(this.room, tile[0], tile[1]);
      }
    }
    return this.room.spawn.at;
  }

  private resolvePreviewSpot(spot: string): KunningTile {
    const named = PREVIEW_SPOT_TILES[spot];
    if (named) return named;
    const lionMatch = /^lion([0-3])$/.exec(spot);
    if (lionMatch) return KUNNING_POINTS.lions[Number(lionMatch[1])] ?? KUNNING_POINTS.frontPoolCenter;
    const raw = /^(\d+)\s*,\s*(\d+)$/.exec(spot);
    if (raw) {
      return nearestStandable(this.room, Math.floor(Number(raw[1])), Math.floor(Number(raw[2])));
    }
    const point: unknown = KUNNING_POINTS[spot as keyof typeof KUNNING_POINTS];
    if (Array.isArray(point) && point.length === 2 && typeof point[0] === 'number' && typeof point[1] === 'number') {
      return [point[0], point[1]];
    }
    return KUNNING_POINTS.spawn;
  }

  // ------------------------------------------------------------------ 帧循环
  override update(_time: number, delta: number): void {
    if (!this.ctx) return;
    this.syncControl();
    if (!this.ready) return;
    // 对话/开幕/CG/菜单等冻结帧里下方提前 return，因此警觉条、追踪蓝箭头与金圈必须在公共段每帧收敛。
    if (this.dialogue !== null || this.openingActive || this.cg?.currentKey != null || this.hardPaused()) {
      this.highlightRing?.setVisible(false);
      this.questMarkers?.hide();
      this.alertBar?.hide();
    }
    this.updateCueAnimations(Math.min(100, Math.max(0, delta)));
    this.objective.value = this.openingActive || this.storyHiddenObjective()
      || this.dialogue !== null || this.cg?.currentKey != null
      ? ''
      : kunningAutoObjective(this.state);
    this.syncNotice();
    this.syncQuests();
    this.syncHud();

    if (this.openingActive || this.dialogue) {
      this.updateDialogueFrame(Math.min(100, Math.max(0, delta)));
      this.jiangfeiBody.update(0, this.player.position);
      this.updateVision(delta);
      this.puzzles?.update(0);
      return;
    }

    if (this.pendingBattle && !this.warping) {
      const pending = this.pendingBattle;
      this.pendingBattle = null;
      this.enterBattleWithWarp(this.launchFor(pending));
      return;
    }
    if (this.hardPaused()) {
      this.updateNear();
      this.syncMarkersAndBar(false);
      return;
    }

    if (this.enemies?.busy !== true) {
      this.updateMovement(Math.min(delta, 100));
    } else {
      this.moveSpeed = 0;
      this.player.sync();
    }
    if (this.state.jiangfeiForm === true) {
      this.jiangfeiBody.update(Math.min(delta, 100), this.player.position);
      if (!this.running && this.ready) this.jiangfeiBody.face(this.player.facing);
    } else {
      this.jiangfeiBody.update(0, this.player.position);
    }
    this.updateVision(delta);
    this.enemies?.setPosture(this.sneak ? 0.55 : this.running ? 1.35 : 1);
    this.enemies?.update(delta);
    if (this.pendingBattle && !this.warping) {
      const pending = this.pendingBattle;
      this.pendingBattle = null;
      this.enterBattleWithWarp(this.launchFor(pending));
      return;
    }
    this.puzzles?.update(delta);
    this.chests?.update();
    this.garden?.update(delta);
    this.flushExploreSave();
    this.flushStoryTriggers();
    this.updateNear();
    this.syncMarkersAndBar(false);
  }

  private storyHiddenObjective(): boolean {
    return this.dialogue !== null && this.activeScriptId === 'opening';
  }

  // ------------------------------------------------------------------ 对话 / 演出
  private startOpening(): void {
    if (this.dialogue) return;
    this.openingActive = true;
    this.openingFinished = false;
    this.openingLog = [];
    this.startScript('opening', () => {
      this.openingActive = false;
      this.openingFinished = true;
      this.state.openingSeen = true;
      this.commitStateNow();
      saveProgress('kunning.explore', { preview: this.preview });
      this.syncHud();
    });
  }

  /** 启动一段 `KUNNING_SCRIPT`：按 beats 摊平 cue 计划，自然播完/跳过共用 onDone。 */
  private startScript(id: KunningScriptId, onDone?: () => void): boolean {
    if (!this.ready && id !== 'opening') return false;
    if (this.dialogue) return false;
    const segment = KUNNING_SCRIPT[id];
    this.activeScriptId = id;
    this.scriptCuePlan = planKunningSegment(segment);
    // 4-A 图样显影 / 4-B 泉脉贯通（含对话与世界暂停期间）：强制揭开莲池与正殿内门/门前。
    if (id === 'fountainIntro' || id === 'fountainSolved') {
      this.poolForceReveal = true;
      if (this.ready) this.updateVision(0, true);
    }
    this.scriptLog = [];
    this.scriptOnDone = onDone ?? null;
    this.notice.value = '';
    this.noticeUntil = 0;
    this.startDialogue(segment.lines);
    return true;
  }

  private scriptOnDone: (() => void) | null = null;

  private startDialogue(lines: readonly DialogueLine[]): void {
    this.largeDialogue.value = settings.largeText;
    this.story.begin(this.sys.settings.key, lines, this.preview, true);
    this.dialogue = new DialoguePlayer(lines, {
      ...dialogueLayout(this.largeDialogue.value),
      balanceLines: true,
      typeMs: Math.round(DIALOGUE_TYPE_MS * textSpeedFactor(settings.textSpeed)),
    });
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
        if (event.pageIndex === 0) {
          this.hideClueOverlay();
          this.runCuesBeforeLine(event.index);
          this.dialogueRole = event.line.role ?? null;
          this.dialogueTone.value = speakerToneForLine(event.line);
          this.dialogueSpeaker.value = speakerLabelForLine(event.line);
          if (event.line.sfx !== undefined) {
            audioDirector.playSfxAt(event.line.sfx, { volume: 0.55, rate: 0.95 });
          }
          this.syncLineCg(event.line);
          this.portrait?.alignForLine(event.line);
          // 手谕特写整页展开期间暂不叠半身立绘，下一行（特写已收）自动由 alignForLine 恢复。
          if (this.clueOverlay) this.portrait?.hide(120);
          if (this.activeScriptId !== null) {
            const entry: ScriptLogEntry = {
              id: this.activeScriptId,
              lineIndex: event.index,
              speaker: event.line.speaker ?? '',
              text: event.line.text,
            };
            this.scriptLog.push(entry);
            if (this.activeScriptId === 'opening') this.openingLog.push(entry);
          }
        }
        this.dialoguePageIndex.value = event.pageIndex;
        this.dialoguePageCount.value = event.pageCount;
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
        this.runTrailingCues();
        this.story.complete();
        this.finishDialogue();
      }
    }
  }

  /** 行级全屏 CG 同步（表现型 cue）：有 cg 且纹理已加载则显示，否则收起；立绘由归约同步处理。 */
  private syncLineCg(line: DialogueLine): void {
    if (line.cg && this.textures.exists(line.cg)) {
      this.cg?.show(line.cg, line.fx);
      this.pinCgToScreen();
    } else {
      this.cg?.hide();
    }
  }

  /**
   * `CgOverlay` 按寝室固定镜头习惯把图放在世界坐标 `(designW/2, designH/2)`（未设 scrollFactor）。
   * 坤宁宫是跟随相机的卷动地图，必须把 CG 图与它的分级层容器都钉到 `scrollFactor(0)`，否则图落在镜头外。
   */
  private pinCgToScreen(): void {
    for (const obj of this.children.list) {
      const depth = (obj as Phaser.GameObjects.GameObject & { readonly depth?: number }).depth;
      if ((depth === LAYERS.cg || depth === LAYERS.cg + 1) && 'setScrollFactor' in obj) {
        (obj as Phaser.GameObjects.Image).setScrollFactor(0);
      }
    }
  }

  private runCuesBeforeLine(index: number): void {
    const cues = this.scriptCuePlan?.cuesBeforeLine[index];
    if (!cues) return;
    for (const cue of cues) this.runCue(cue);
  }

  private runTrailingCues(): void {
    const cues = this.scriptCuePlan?.trailingCues;
    if (!cues) return;
    for (const cue of cues) this.runCue(cue);
  }

  private updateDialogueFrame(dtMs: number): void {
    if (!this.dialogue) return;
    if (
      this.mvvm.modal.top !== null ||
      this.menuModal?.open === true ||
      this.exitModal?.open === true ||
      this.questPanel?.open === true ||
      this.historyModal?.open === true ||
      this.endingCard?.open === true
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

  private recordHistory(event: DialogueEvent & { type: 'line' }): void {
    if (this.historyLineIndex === event.index) return;
    this.historyLineIndex = event.index;
    this.history.push({
      speaker: speakerLabelForLine(event.line),
      avatar: portraitForSpeaker(event.line.speaker, event.line.role, event.line.portraitEmotion)?.key,
      text: event.line.text,
      narration: speakerToneForLine(event.line) === 'narration',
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
    const finishedScriptId = this.activeScriptId;
    const done = this.scriptOnDone;
    this.scriptOnDone = null;
    this.dialogueVisible.value = false;
    this.dialogueSpeaker.value = '';
    this.dialogueTone.value = 'default';
    this.dialogueText.value = '';
    this.dialogueHint.value = '继续';
    this.dialoguePageIndex.value = 0;
    this.dialoguePageCount.value = 1;
    this.portrait?.hide();
    this.cg?.hide();
    this.disguiseFlickering = false;
    this.clearCueArtifacts();
    this.activeScriptId = null;
    this.scriptCuePlan = null;
    if (finishedScriptId !== 'fountainSolved') this.poolForceReveal = false;
    done?.();
    this.syncHud();
  }

  private skipDialogue(): void {
    if (!this.dialogue) return;
    this.cancelAutoAdvance();
    this.story.reset();
    this.finishDialogue();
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

  private releaseUiFocus(): void {
    try {
      const focused = this.mvvm.focus.focusedWidget;
      if (focused) this.mvvm.focus.blur(focused);
    } catch {
      // 焦点系统还没挂上（单测/无 UI 场景）。
    }
  }

  // ------------------------------------------------------------------ 演出 cue
  private cueArt<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.cueArtifacts.push(object);
    return object;
  }

  private screenRect(color: number, alpha: number): Phaser.GameObjects.Rectangle {
    const plan = getViewportPlan();
    return this.add
      .rectangle(0, 0, plan.designWidth, plan.designHeight, color, alpha)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(SCREEN_LAYERS.cut);
  }

  private flashCut(color: number, alpha: number, ms: number, hold = false): void {
    const rect = this.screenRect(color, alpha);
    if (hold) {
      this.cueArt(rect);
      return;
    }
    const runId = this.lifecycle.runId;
    this.tweens.add({
      targets: rect,
      alpha: 0,
      duration: this.reduced ? Math.min(80, ms) : ms,
      onComplete: () => {
        if (this.lifecycle.isLive(runId)) rect.destroy();
        else rect.destroy();
      },
    });
  }

  private worldBurst(x: number, y: number, color: number, radius = 90, count = 8): void {
    if (this.reduced) return;
    const runId = this.lifecycle.runId;
    for (let i = 0; i < count; i += 1) {
      const g = this.add.graphics().setDepth(LAYERS.effects);
      const a = (i / count) * Math.PI * 2;
      const dx = Math.cos(a) * radius;
      const dy = Math.sin(a) * radius;
      g.fillStyle(color, 0.9);
      g.fillCircle(x, y, 4 + (i % 3));
      this.tweens.add({
        targets: g,
        x: dx,
        y: dy,
        alpha: 0,
        duration: 420 + (i % 4) * 60,
        onComplete: () => {
          if (this.lifecycle.isLive(runId)) g.destroy();
          else g.destroy();
        },
      });
    }
  }

  private worldRing(x: number, y: number, color: number, radius: number): void {
    const ring = this.add.graphics().setDepth(LAYERS.effects);
    ring.lineStyle(4, color, 0.9);
    ring.strokeCircle(x, y, 26);
    this.cueArt(ring);
    if (this.reduced) return;
    this.tweens.add({ targets: ring, scale: radius / 26, alpha: 0, duration: 520 });
  }

  private worldLabel(x: number, y: number, text: string, color = 0xffe6ad): void {
    const label = this.add.text(x, y, text, {
      fontFamily: 'sans-serif',
      fontSize: '30px',
      color: `#${color.toString(16).padStart(6, '0')}`,
      stroke: '#22160c',
      strokeThickness: 5,
    }).setOrigin(0.5, 1).setDepth(LAYERS.effects + 3);
    this.cueArt(label);
    if (!this.reduced) this.tweens.add({ targets: label, y: y - 42, alpha: 0, duration: 1100 });
  }

  private tilePx(tile: KunningTile): MapPoint {
    return tileCenter(this.room, tile[0], tile[1]);
  }

  private runCue(cue: KunningCue): void {
    this.cueLog.push({ cue, script: this.activeScriptId, at: Math.round(this.time.now) });
    if (this.cueLog.length > 200) this.cueLog.shift();
    const reduced = this.reduced;
    const center = this.player.position;
    const pool = this.tilePx(KUNNING_POINTS.frontPoolCenter);
    const inner = this.tilePx(KUNNING_POINTS.innerGate);
    const yangxin = this.tilePx(KUNNING_POINTS.yangxinGate);
    switch (cue) {
      case 'open-eyes': {
        this.flashCut(0xffe9b8, 0.42, reduced ? 120 : 560);
        if (!reduced) this.cameras.main.shake(320, 0.002);
        this.worldLabel(pool.x, pool.y - 190, '坤宁宫', 0xffe6ad);
        break;
      }
      case 'gate-cross-spear': {
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.latch, { volume: 0.5, rate: 0.9 });
        if (!reduced) this.cameras.main.shake(180, 0.003);
        const g = this.add.graphics().setDepth(LAYERS.effects);
        g.lineStyle(6, 0xdfe8ee, 0.95);
        g.lineBetween(yangxin.x - 70, yangxin.y + 30, yangxin.x + 20, yangxin.y - 80);
        g.lineBetween(yangxin.x + 70, yangxin.y + 30, yangxin.x - 20, yangxin.y - 80);
        this.cueArt(g);
        if (!reduced) this.tweens.add({ targets: g, alpha: 0, duration: 620 });
        break;
      }
      case 'disguise-flicker': {
        this.disguiseFlickering = true;
        this.nextFlickerAt = this.time.now + 180;
        break;
      }
      case 'disguise-burst': {
        this.disguiseFlickering = false;
        this.enemies?.restoreDisguise();
        this.syncPlayerForm();
        this.flashCut(0xffffff, 0.88, reduced ? 90 : 200);
        this.worldBurst(center.x, center.y - 100, 0xffffff, 110, 10);
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.transform, { volume: 0.5, rate: 1.15 });
        if (!reduced) this.cameras.main.shake(200, 0.003);
        break;
      }
      case 'guards-surge': {
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.latch, { volume: 0.5, rate: 0.8 });
        if (!reduced) this.cameras.main.shake(240, 0.0035);
        for (let i = 0; i < 3; i += 1) {
          const g = this.add.graphics().setDepth(LAYERS.effects);
          g.fillStyle(0x232630, 0.85);
          g.fillRoundedRect(-16, -86, 32, 86, 10);
          g.fillCircle(0, -98, 15);
          g.setPosition(yangxin.x + (i - 1) * 46, yangxin.y + 150);
          this.cueArt(g);
          if (!reduced) this.tweens.add({ targets: g, y: yangxin.y + 30, alpha: 0, duration: 520 + i * 80 });
        }
        break;
      }
      case 'retreat-swirl': {
        this.flashCut(0xffffff, 0.7, reduced ? 100 : 420);
        if (!reduced) this.cameras.main.shake(260, 0.004);
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.warp, { volume: 0.45, rate: 1.1 });
        break;
      }
      case 'breathe-shake': {
        if (!reduced) this.cameras.main.shake(360, 0.0022);
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.stepB, { volume: 0.24, rate: 0.85 });
        break;
      }
      case 'barrier-bounce': {
        this.puzzles?.playBarrierBounce();
        break;
      }
      case 'dagger-strike': {
        this.puzzles?.playDaggerStrike();
        if (!reduced) this.flashCut(0xf4fbff, 0.28, 160);
        break;
      }
      case 'eavesdrop-silhouette': {
        this.spawnEavesdropOverlay();
        break;
      }
      case 'edict-closeup': {
        this.flashCut(0xf6e3b8, 0.22, reduced ? 80 : 360);
        const pile = this.tilePx(KUNNING_POINTS.wastePile);
        this.worldRing(pile.x, pile.y, 0xf0d79a, 110);
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.stepA, { volume: 0.22, rate: 1.2 });
        break;
      }
      case 'flashback-warm': {
        this.flashbackEdgeGlow(360, 0xffd79a);
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.18, rate: 1.3 });
        break;
      }
      case 'flashback-shatter': {
        // 全屏 CG 由紧随其后的 edictPile-7（无 cg 字段）经 syncLineCg 收起；这里只做轻量暖金边光。
        this.flashbackEdgeGlow(320, 0xffe6b3);
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.14, rate: 1.48 });
        break;
      }
      case 'clue-closeup': {
        this.spawnClueOverlay();
        break;
      }
      case 'water-murmur': {
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.4, rate: 0.86 });
        break;
      }
      case 'pool-reveal': {
        this.puzzles?.setClueRevealed(true);
        this.worldRing(pool.x, pool.y, 0x9fd8ff, 160);
        break;
      }
      case 'lion-turn': {
        this.puzzles?.setClueRevealed(true);
        this.puzzles?.setPoolRevealed(true);
        this.worldRing(pool.x, pool.y, 0xffe0a0, 180);
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.44, rate: 1 });
        break;
      }
      case 'water-converge': {
        this.poolForceReveal = true;
        if (this.ready) this.updateVision(0, true);
        this.puzzles?.playWaterConverge();
        // 主水脉音效由 puzzles.playWaterConverge() 播放，这里只叠一层极轻高八度余韵。
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.heartForm, { volume: 0.16, rate: 1.25 });
        this.flashCut(0xfff3d6, 0.2, reduced ? 100 : 360);
        break;
      }
      case 'barrier-shatter': {
        this.puzzles?.shatterBarrier();
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.barrierShatter, { volume: 0.5, rate: 1 });
        this.flashCut(0xfff2cc, 0.32, reduced ? 80 : 300);
        break;
      }
      case 'door-open': {
        this.puzzles?.openInnerGate(true);
        this.worldBurst(inner.x, inner.y + 40, 0xffe2a8, 140, 12);
        break;
      }
      case 'jiangfei-run': {
        this.spawnJiangfeiNpc();
        break;
      }
      case 'jiangfei-freeze': {
        audioDirector.stopAllLoops();
        if (!reduced) this.cameras.main.shake(140, 0.002);
        if (this.jiangfeiNpc) this.jiangfeiNpc.face('down');
        break;
      }
      case 'guards-rush': {
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.latch, { volume: 0.42, rate: 1.05 });
        if (!reduced) this.cameras.main.shake(180, 0.003);
        for (let i = 0; i < 3; i += 1) {
          const g = this.add.graphics().setDepth(LAYERS.effects);
          g.fillStyle(i === 2 ? 0x2d3c5c : 0x232630, 0.88);
          g.fillRoundedRect(-15, -80, 30, 80, 9);
          g.fillCircle(0, -92, 14);
          g.setPosition(inner.x + (i - 1) * 52, inner.y + 20);
          this.cueArt(g);
          if (!reduced) this.tweens.add({ targets: g, y: inner.y + 150, duration: 380 });
        }
        break;
      }
      case 'resolve-grip': {
        this.flashCut(0xf6fbff, 0.2, reduced ? 60 : 180);
        this.worldRing(center.x, center.y - 80, 0xdff4ff, 80);
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.stepB, { volume: 0.3, rate: 1.25 });
        break;
      }
      case 'boss-transform': {
        this.state.jiangfeiForm = true;
        this.state.hasWitnessedTransformation = true;
        this.state.bossDefeated = true;
        this.syncPlayerForm();
        this.flashCut(0xfff6dc, 0.85, reduced ? 100 : 460);
        this.worldBurst(center.x, center.y - 100, 0xffe2a0, 160, 18);
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.transform, { volume: 0.55, rate: 0.9 });
        if (this.jiangfeiNpc) {
          if (reduced) {
            this.jiangfeiNpc.destroy();
            this.jiangfeiNpc = null;
          } else {
            this.tweens.add({ targets: this.jiangfeiNpcPos, alpha: 0, duration: 1 });
          }
        }
        break;
      }
      case 'bow-yield': {
        if (!reduced) this.cameras.main.shake(160, 0.0018);
        this.worldBurst(yangxin.x, yangxin.y + 20, 0xffe3a3, 120, 10);
        break;
      }
      case 'spears-down': {
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.stepA, { volume: 0.32, rate: 1.2 });
        this.worldRing(yangxin.x, yangxin.y + 20, 0xffe3a3, 100);
        break;
      }
      case 'gate-open-gold': {
        this.puzzles?.openYangxinGate();
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.gateOpen, { volume: 0.5, rate: 0.95 });
        const g = this.add.graphics().setDepth(LAYERS.effects);
        g.fillStyle(0xffdf9e, 0.4);
        g.fillRect(yangxin.x - 150, yangxin.y - 30, 300, 210);
        this.cueArt(g);
        if (!reduced) this.tweens.add({ targets: g, alpha: 0.12, duration: 900 });
        break;
      }
      case 'fade-white': {
        this.flashCut(0xffffff, 0.92, 0, true);
        break;
      }
      default:
        break;
    }
  }

  private updateCueAnimations(dtMs: number): void {
    if (this.disguiseFlickering && !this.reduced && this.time.now >= this.nextFlickerAt) {
      this.nextFlickerAt = this.time.now + 260;
      this.cameras.main.flash(70, 190, 235, 255);
    }
    if (this.jiangfeiNpc && this.jiangfeiNpcPos) {
      this.jiangfeiNpc.update(dtMs, { x: this.jiangfeiNpcPos.x, y: this.jiangfeiNpcPos.y });
    }
    if (this.eavesdropCameraStopped && this.eavesdropCamTarget) {
      this.cameras.main.centerOn(this.eavesdropCamTarget.x, this.eavesdropCamTarget.y);
    }
    for (const item of this.eavesdropSilhouettes) {
      const known = this.explored.has(item.key);
      item.image.setVisible(known);
      if (known) item.image.setAlpha(this.visible.has(item.key) ? 0.92 : 0.62);
    }
    const firstEavesdropKey = this.eavesdropSilhouettes[0]?.key;
    if (this.eavesdropBubble && firstEavesdropKey !== undefined) {
      this.eavesdropBubble.setVisible(this.explored.has(firstEavesdropKey));
    }
  }

  private spawnJiangfeiNpc(): void {
    if (this.jiangfeiNpc) return;
    const from = this.tilePx(KUNNING_POINTS.innerGate);
    const to = { x: this.tilePx(KUNNING_POINTS.frontPoolCenter).x, y: this.tilePx(KUNNING_POINTS.frontPoolCenter).y - this.room.tileSize * 3.2 };
    this.jiangfeiNpcPos = { x: from.x, y: from.y + 40 };
    this.jiangfeiNpc = new KunningJiangfeiBody(this, this.room.size[1] * this.room.tileSize, 'down');
    this.jiangfeiNpc.setVisible(true);
    this.jiangfeiNpc.update(0, this.jiangfeiNpcPos);
    const target = { x: to.x, y: to.y };
    if (this.reduced) {
      this.jiangfeiNpcPos.x = target.x;
      this.jiangfeiNpcPos.y = target.y;
      this.jiangfeiNpc.update(0, this.jiangfeiNpcPos);
      return;
    }
    this.tweens.add({
      targets: this.jiangfeiNpcPos,
      x: target.x,
      y: target.y,
      duration: 1150,
      ease: 'Sine.easeOut',
    });
  }

  private spawnEavesdropOverlay(): void {
    if (this.eavesdropOverlay) return;
    const tile = this.room.tileSize;
    const mapHeight = this.room.size[1] * tile;
    const wall = this.tilePx(KUNNING_POINTS.eavesdropWall);
    const cast = KITCHEN_CAST.eunuch;

    // 墙内内院（cols 15–18 × rows 49–53）在演出期间临时揭开白雾，台词结束/跳过随 clearCueArtifacts 复原。
    this.eavesdropRevealKeys = [];
    for (let row = 49; row <= 53; row += 1) {
      for (let col = 15; col <= 18; col += 1) this.eavesdropRevealKeys.push(tileKey(col, row));
    }

    // 镜头转向影壁内侧院落中心，让两名太监剪影与头顶气泡完整居中入画；收尾恢复跟随玩家。
    if (this.player.display) {
      this.cameras.main.stopFollow();
      this.eavesdropCameraStopped = true;
      this.eavesdropCamTarget = { x: wall.x + tile * 1.75, y: wall.y - tile * 0.12 };
      this.cameras.main.centerOn(this.eavesdropCamTarget.x, this.eavesdropCamTarget.y);
    }

    // 两名真实太监精灵静态贴图（与地图巡逻太监同一 KITCHEN_CAST.eunuch 素材与 castScale 缩放）。
    const spots: ReadonlyArray<{ readonly x: number; readonly y: number; readonly dir: 'downRight' | 'downLeft' }> = [
      { x: wall.x + tile * 1.42, y: wall.y - tile * 0.65, dir: 'downRight' },
      { x: wall.x + tile * 2.28, y: wall.y + tile * 0.65, dir: 'downLeft' },
    ];
    spots.forEach((spot, index) => {
      const texDir = castDir(cast, spot.dir);
      const key = cast.still[texDir];
      if (!this.textures.exists(key)) return;
      const image = this.add
        .image(spot.x, spot.y, key)
        .setOrigin(0.5, 394 / 400)
        .setScale(castScale(cast, texDir))
        .setTint(0x434d61)
        .setAlpha(0.92)
        .setDepth(characterDepth(spot.y, mapHeight));
      this.cueArt(image);
      this.eavesdropSilhouettes.push({
        image,
        key: tileKey(Math.floor(spot.x / tile), Math.floor(spot.y / tile)),
      });
      if (!this.reduced) {
        this.tweens.add({
          targets: image,
          y: spot.y - 4,
          duration: 900 + index * 160,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      }
    });

    // 头顶只画一个浅色圆角气泡：量文字宽后气泡宽 = 文字宽 + 44，文字 origin(0.5) 正中不溢出。
    const bubbleText = this.add.text(0, 0, '……手谕……', {
      fontFamily: 'sans-serif',
      fontSize: '24px',
      color: '#2c2117',
    }).setOrigin(0.5, 0.5);
    const bw = bubbleText.width + 44;
    const bh = 54;
    const bg = this.add.graphics();
    bg.fillStyle(0xf7efe0, 0.96);
    bg.fillRoundedRect(-bw / 2, -bh / 2, bw, bh, 16);
    bg.fillTriangle(-13, bh / 2 - 2, 13, bh / 2 - 2, 0, bh / 2 + 18);
    bg.lineStyle(2, 0xc9b58c, 0.85);
    bg.strokeRoundedRect(-bw / 2, -bh / 2, bw, bh, 16);
    const bubbleX = (spots[0]!.x + spots[1]!.x) / 2;
    const bubbleY = Math.min(spots[0]!.y, spots[1]!.y) - 290;
    const bubbleContainer = this.add
      .container(bubbleX, bubbleY, [bg, bubbleText])
      .setDepth(characterDepth(spots[1]!.y, mapHeight) + 4);
    this.cueArt(bubbleContainer);
    this.eavesdropBubble = bubbleContainer;
    this.eavesdropOverlay = bubbleContainer;
    this.updateVision(0, true);
  }

  /** 闪回暖光/散去：只在外圈 26px 屏幕边沿画一道暖色软边，<450ms 淡出自动回收，绝不盖住全屏 CG。 */
  private flashbackEdgeGlow(ms: number, color: number): void {
    const { designWidth: w, designHeight: h } = getViewportPlan();
    const band = 26;
    const g = this.add.graphics().setScrollFactor(0).setDepth(SCREEN_LAYERS.cut);
    g.fillStyle(color, 0.42);
    g.fillRect(0, 0, w, band);
    g.fillRect(0, h - band, w, band);
    g.fillRect(0, band, band, h - band * 2);
    g.fillRect(w - band, band, band, h - band * 2);
    this.cueArt(g);
    this.tweens.add({
      targets: g,
      alpha: 0,
      duration: this.reduced ? Math.min(80, ms) : ms,
      ease: 'Sine.easeOut',
      onComplete: () => {
        const index = this.cueArtifacts.indexOf(g);
        if (index >= 0) this.cueArtifacts.splice(index, 1);
        if (g.scene) g.destroy();
      },
    });
  }

  private hideClueOverlay(): void {
    const overlay = this.clueOverlay;
    if (!overlay) return;
    this.clueOverlay = null;
    this.tweens.killTweensOf(overlay);
    const index = this.cueArtifacts.indexOf(overlay);
    if (index >= 0) this.cueArtifacts.splice(index, 1);
    if (overlay.scene) overlay.destroy(true);
  }

  private spawnClueOverlay(): void {
    if (this.clueOverlay) return;
    const plan = getViewportPlan();
    const w = plan.designWidth;
    const h = plan.designHeight;
    const container = this.add.container(0, 0).setScrollFactor(0).setDepth(LAYERS.cg + 2);

    // 全屏半透明暗底（压暗地图；Compose 对话框在 depth 10000，远在卡片之上不受影响）。
    container.add(this.add.rectangle(0, 0, w, h, 0x0b0e14, 0.66).setOrigin(0, 0));

    const pw = Math.min(540, w * 0.78);
    const pad = 14;
    const titleH = 70;
    const gap = 16;
    const footerH = 64;
    const imgW = pw - 56;
    const hasClueTex = this.textures.exists(KUNNING_ASSET_KEYS.clue);
    const src = hasClueTex
      ? (this.textures.get(KUNNING_ASSET_KEYS.clue).getSourceImage() as { width: number; height: number })
      : { width: 640, height: 800 };
    const sw = Math.max(1, src.width || 640);
    const sh = Math.max(1, src.height || 800);
    const maxImgH = Math.max(240, h - 430 - (pad * 2 + titleH + gap * 2 + footerH));
    const imageScale = Math.min(imgW / sw, maxImgH / sh);
    const imgH = Math.round(sh * imageScale);
    const cardTotalH = pad + titleH + gap + imgH + gap + footerH + pad;
    // 卡片放在对话框上方（底边 ≤ h - 420），titleTop → imageTop → footerTop 顺序相加，结构上不重叠。
    const cardTopOnScreen = Math.max(72, h - 420 - cardTotalH);
    const cardCenterY = cardTopOnScreen + cardTotalH / 2;
    const cardLocalTop = -cardTotalH / 2;
    const cardBox = this.add.container(w / 2, cardCenterY);

    const frame = this.add.graphics();
    frame.fillStyle(0x161c26, 0.97);
    frame.fillRoundedRect(-pw / 2, cardLocalTop, pw, cardTotalH, 24);
    frame.lineStyle(3, 0xd9b36c, 0.92);
    frame.strokeRoundedRect(-pw / 2, cardLocalTop, pw, cardTotalH, 24);

    // 1) 标题区：深朱红横条 + 暖金字，居中在标题区正中。
    const titleTop = cardLocalTop + pad;
    frame.fillStyle(0x7a1f1b, 1);
    frame.fillRoundedRect(-pw / 2 + 10, titleTop, pw - 20, titleH, 14);
    const title = this.add.text(0, titleTop + titleH / 2, '手谕残页 · 引泉图样', {
      fontFamily: 'sans-serif',
      fontSize: '30px',
      color: '#ffe6ad',
    }).setOrigin(0.5, 0.5);
    cardBox.add(frame);
    cardBox.add(title);

    // 2) 图样区：标题区下方 +16px，等比缩放（宽 pw - 56），顶边对齐 imageTop。
    const imageTop = titleTop + titleH + gap;
    if (hasClueTex) {
      const image = this.add
        .image(0, imageTop, KUNNING_ASSET_KEYS.clue)
        .setOrigin(0.5, 0)
        .setScale(imageScale);
      cardBox.add(image);
    } else {
      const paper = this.add.graphics();
      paper.fillStyle(0xf1e2c2, 1);
      paper.fillRoundedRect(-imgW / 2, imageTop, imgW, imgH, 8);
      cardBox.add(paper);
    }

    // 3) 底注区：footerTop = imageTop + imgH + 16，独立横条写小字。
    const footerTop = imageTop + imgH + gap;
    const footerBg = this.add.graphics();
    footerBg.fillStyle(0x1d2430, 0.96);
    footerBg.fillRoundedRect(-pw / 2 + 10, footerTop, pw - 20, footerH, 12);
    const footer = this.add.text(0, footerTop + footerH / 2, '背面朱笔：圈外短线，标示四狮狮口所向', {
      fontFamily: 'sans-serif',
      fontSize: '22px',
      color: '#f2e6cf',
    }).setOrigin(0.5, 0.5);
    cardBox.add(footerBg);
    cardBox.add(footer);

    container.add(cardBox);
    container.setAlpha(0);
    this.clueOverlay = container;
    this.cueArt(container);
    this.tweens.add({ targets: container, alpha: 1, duration: this.reduced ? 1 : 240 });
  }

  private clearCueArtifacts(): void {
    for (const timer of this.cueTimers) timer.remove(false);
    this.cueTimers = [];
    for (const object of this.cueArtifacts) {
      this.tweens.killTweensOf(object);
      if (object.scene) object.destroy(true);
    }
    this.cueArtifacts = [];
    if (this.jiangfeiNpc) {
      this.jiangfeiNpc.destroy();
      this.jiangfeiNpc = null;
      this.jiangfeiNpcPos = null;
    }
    this.clueOverlay = null;
    this.eavesdropOverlay = null;
    this.eavesdropSilhouettes = [];
    this.eavesdropBubble = null;
    if (this.eavesdropRevealKeys.length > 0) {
      this.eavesdropRevealKeys = [];
      if (this.ready) this.updateVision(0, true);
    }
    if (this.eavesdropCameraStopped) {
      this.eavesdropCameraStopped = false;
      this.eavesdropCamTarget = null;
      if (this.player.display) {
        this.cameras.main.startFollow(this.player.display, true, 0.12, 0.12);
        this.cameras.main.setDeadzone(180, 270);
      }
    }
    this.disguiseFlickering = false;
  }

  // ------------------------------------------------------------------ 剧情触发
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
      || this.questPanel?.open === true
      || this.endingCard?.open === true;
  }

  private canTriggerStory(): boolean {
    return this.ready
      && !this.openingActive
      && this.dialogue === null
      && !this.warping
      && !this.expelling
      && this.pendingBattle === null
      && !this.mapOpen
      && this.menuModal?.open !== true
      && this.exitModal?.open !== true
      && this.questPanel?.open !== true
      && this.endingCard?.open !== true
      && this.enemies?.busy !== true;
  }

  private flushStoryTriggers(forceInteract = false): void {
    if (!this.canTriggerStory()) return;
    const state = this.state;
    const feet = this.player.position;
    const tile = this.room.tileSize;
    const aligned = areKunningLionsAligned(state.lions);

    // 4-B 自动大演出：全解后 450ms（转向动画落位）在莲池旁自动开始，不要求按交互。
    if (aligned && !state.bossDefeated && !state.jiangfeiForm && !state.completed && !this.solvedCinematicPlayed) {
      if (this.solvedDetectedAt === 0) this.solvedDetectedAt = this.time.now;
      if (this.time.now - this.solvedDetectedAt >= (this.reduced ? 60 : 450)) {
        this.startScript('fountainSolved', () => {
          this.solvedCinematicPlayed = true;
          state.lionIntroSeen = true;
          state.barrierSeen = true;
          this.commitStateNow();
          this.requestBattle({ mode: 'boss' });
        });
        return;
      }
    } else if (!aligned) {
      this.solvedDetectedAt = 0;
    }

    // 正殿内门（2-B 心防 / 补播 4-B / 再战 Boss）
    const innerCenter = this.tilePx(KUNNING_POINTS.innerGate);
    if (distance(feet, innerCenter) <= 2.2 * tile) {
      if (aligned) {
        if (!state.bossDefeated && !state.jiangfeiForm && !state.completed) {
          if (!this.solvedCinematicPlayed) {
            this.startScript('fountainSolved', () => {
              this.solvedCinematicPlayed = true;
              state.barrierSeen = true;
              state.lionIntroSeen = true;
              this.commitStateNow();
              this.requestBattle({ mode: 'boss' });
            });
            return;
          }
          // 预览 phase=boss 停在「门已开、蒋妃在门后」的待机态，由「查看正殿内门」交互才进战；
          // 正式流程仍按靠近内门自动重战。
          if (this.preview && this.previewPhase === 'boss' && !forceInteract) return;
          this.notify(BOSS_RETRY_NOTICE);
          this.requestBattle({ mode: 'boss' });
          return;
        }
      } else if (!state.barrierSeen) {
        this.startScript('barrier', () => {
          state.barrierSeen = true;
          this.commitStateNow();
          this.syncHud();
        });
        return;
      } else if (this.time.now >= this.barrierNoticeAt) {
        this.barrierNoticeAt = this.time.now + 4000;
        this.notify(BARRIER_REPEAT_NOTICE);
        this.puzzles?.playBarrierBounce();
      }
    }

    // 3-A 西墙偷听：靠近绿篱拐角自动触发
    if (!state.eavesdropSeen) {
      const eaves = this.tilePx(KUNNING_POINTS.eavesdrop);
      if (distance(feet, eaves) <= EAVESDROP_REACH_TILES * tile) {
        this.startScript('eavesdrop', () => {
          state.eavesdropSeen = true;
          this.commitStateNow();
          this.syncHud();
        });
        return;
      }
    }

    // 4-A 前庭莲池 (edictClue && !lionIntroSeen && !aligned)
    if (state.edictClue && !state.lionIntroSeen && !aligned && this.puzzles?.nearPool(feet) === true) {
      this.startScript('fountainIntro', () => {
        state.lionIntroSeen = true;
        this.commitStateNow();
        this.puzzles?.setPoolRevealed(true);
        this.syncHud();
      });
      return;
    }

    // 养心殿偏门（1-B / 1-C / 6-A）
    const yangxinCenter = this.tilePx(KUNNING_POINTS.yangxinGate);
    const gateDist = distance(feet, yangxinCenter);
    if (gateDist > (GATE_REACH_TILES + 0.8) * tile) {
      this.gateUnmaskedArmed = true;
      this.gatePassArmed = true;
    }
    if (gateDist <= GATE_REACH_TILES * tile) {
      if (this.tryEdictRejected(false)) return;
      this.triggerYangxinGate(false);
    }
  }

  private triggerYangxinGate(forceInteract: boolean): void {
    const state = this.state;
    const tile = this.room.tileSize;
    const gateDist = distance(this.player.position, this.tilePx(KUNNING_POINTS.yangxinGate));
    if (gateDist > GATE_REACH_TILES * tile) {
      if (forceInteract) this.notify(KUNNING_NOTICES.gateWarn);
      return;
    }
    if (state.jiangfeiForm === true) {
      if (state.completed) {
        if (forceInteract) this.notify(KUNNING_NOTICES.completedStillExplore);
        return;
      }
      if (!this.gatePassArmed && !forceInteract) return;
      this.gatePassArmed = false;
      this.startScript('gatePass', () => this.completeGatePass());
      return;
    }
    if (this.enemies?.disguised === true) {
      if (!state.gateInterrogated) {
        if (this.gateInterrogateBusy) return;
        this.gateInterrogateBusy = true;
        this.startScript('gateInterrogate', () => {
          this.gateInterrogateBusy = false;
          state.gateInterrogated = true;
          this.commitStateNow();
          this.requestBattle({ mode: 'gate' });
        });
        return;
      }
      if (!this.pendingBattle) {
        this.notify(GATE_BREAKOUT_NOTICE);
        this.requestBattle({ mode: 'gate' });
      }
      return;
    }
    if (this.tryEdictRejected(forceInteract)) return;
    if (this.gateUnmaskedArmed || forceInteract) {
      this.gateUnmaskedArmed = false;
      this.startScript('gateUnmasked');
    }
  }

  /**
   * 「拿着无玺废谕去养心殿门岗被怼」：带 `edictClue` 且未伪装/未变身/未击败蒋妃时靠近偏门播一次。
   * 纯运行时 latch（`lastEdictRejectedAt` ≥15s 冷却，`init()` 复位），不占 `gateInterrogated`、不写档；
   * 伪装成太监的玩家照旧落入上面的 `gateInterrogate` 盘问分支。
   */
  private tryEdictRejected(forceInteract: boolean): boolean {
    const state = this.state;
    if (!state || state.edictClue !== true) return false;
    const gateDist = distance(this.player.position, this.tilePx(KUNNING_POINTS.yangxinGate));
    const inRange = gateDist <= GATE_REACH_TILES * this.room.tileSize;
    const ready = shouldTriggerKunningEdictRejected({
      edictClue: state.edictClue === true,
      jiangfeiForm: state.jiangfeiForm === true,
      bossDefeated: state.bossDefeated === true,
      disguised: this.enemies?.disguised === true,
      inRange,
      busy: !this.canTriggerStory() || this.gateInterrogateBusy,
      nowMs: this.time.now,
      lastRejectedAtMs: this.lastEdictRejectedAt,
    });
    if (!ready) {
      // 冷却期内主动按交互也不连弹对话，只给一行短提示（不触发通用 gateUnmasked 连播）。
      if (
        forceInteract
        && inRange
        && this.enemies?.disguised !== true
        && !state.jiangfeiForm
        && !state.bossDefeated
        && this.lastRejectedInCooldown()
      ) {
        this.notify(KUNNING_NOTICES.gateWarn);
        return true;
      }
      return false;
    }
    this.lastEdictRejectedAt = this.time.now;
    this.edictRejectCount += 1;
    this.gateUnmaskedArmed = false;
    this.startScript('gateEdictRejected');
    return true;
  }

  private lastRejectedInCooldown(): boolean {
    return this.lastEdictRejectedAt >= 0
      && this.time.now - this.lastEdictRejectedAt < 15_000;
  }

  private completeGatePass(): void {
    const state = this.state;
    completeKunningGate(state);
    state.bossDefeated = true;
    state.jiangfeiForm = true;
    state.hasWitnessedTransformation = true;
    this.commitStateNow();
    saveProgress('kunning.done', { preview: this.preview });
    this.gatePassArmed = false;
    this.syncPlayerForm();
    this.syncHud();
    this.openEndingCard();
  }

  private openEndingCard(): void {
    if (this.endingCard?.open === true) return;
    this.cancelAutoAdvance();
    this.endingCard = openKunningEndingCard(this.mvvm, {
      onClose: () => {
        this.endingCard = null;
        this.syncHud();
      },
    });
    this.endingCard.widget.setScrollFactor(0);
  }

  private readWastePile(): void {
    if (!this.state.eavesdropSeen) return;
    if (this.state.edictClue) {
      this.notify(KUNNING_NOTICES.draftEmpty);
      return;
    }
    if (this.dialogue) return;
    this.startScript('edictPile', () => {
      this.startScript('clueFound', () => {
        this.state.edictClue = true;
        this.commitStateNow();
        this.puzzles?.setClueRevealed(true);
        this.notify(KUNNING_NOTICES.clueFound);
        this.syncHud();
      });
    });
  }

  private readDraft(index: number): void {
    if (!this.state.eavesdropSeen) return;
    const id = `draft.${index + 1}`;
    if (this.state.draftsRead.includes(id)) {
      this.notify(KUNNING_NOTICES.draftEmpty);
      return;
    }
    this.state.draftsRead.push(id);
    this.commitStateNow();
    this.notify(KUNNING_NOTICES.draftRead);
  }

  private triggerEavesdropInteract(): void {
    if (this.state.eavesdropSeen) return;
    this.startScript('eavesdrop', () => {
      this.state.eavesdropSeen = true;
      this.commitStateNow();
      this.syncHud();
    });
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

  private changed(): void {
    const geometryChanged = this.refreshRoom();
    if (geometryChanged) {
      this.fog?.rebuild(this.room);
      this.commitStateNow();
      if (this.ready) {
        this.updateVision(0, true);
        this.syncMarkersAndBar();
      }
      return;
    }
    this.commitStateNow();
    if (this.ready) this.syncMarkersAndBar();
  }

  private refreshRoom(): boolean {
    if (!this.state || !this.ctx || !this.room) return false;
    const aligned = areKunningLionsAligned(this.state.lions);
    const next = kunningRoom({ innerOpen: aligned, yangxinOpen: this.state.completed === true });
    const same = next.ascii.length === this.room.ascii.length
      && next.ascii.every((line, index) => line === this.room.ascii[index]);
    if (same) return false;
    this.room = next;
    this.ctx.room = next;
    this.fogRevision += 1;
    return true;
  }

  private commitStateNow(): void {
    if (!this.state || !this.bag) return;
    setKunningExplored(this.state, this.explored);
    this.exploreDirty = false;
    this.exploreSaveAt = 0;
    const ok = this.bag.saveKunning(this.state);
    if (!ok) this.notify('进度保存失败');
  }

  private flushExploreSave(): void {
    if (!this.exploreDirty) return;
    if (this.time.now < this.exploreSaveAt) return;
    this.commitStateNow();
  }

  private battleCarry(): Record<string, unknown> {
    const run = this.bag.read();
    return { run, ...makeKunningCarry(run) };
  }

  private requestBattle(request: KunningBattleRequest): boolean {
    if (this.pendingBattle || this.warping || this.expelling) return false;
    this.commitStateNow();
    if (request.mode === 'normal') {
      this.pendingBattle = { mode: 'normal', request };
    } else {
      this.pendingBattle = { mode: request.mode };
    }
    return true;
  }

  private launchFor(pending: PendingBattle): KunningBattleLaunchPayload {
    const carry = this.battleCarry();
    if (pending.mode === 'gate') {
      const point = this.tilePx(KUNNING_POINTS.southWestSafe);
      return {
        encounterId: CH01_KUNNING_GATE_BATTLE_ID,
        returnTo: 'kunning',
        resumeAt: 'explore',
        point: { x: point.x, y: point.y, heading: -Math.PI / 2 },
        preview: this.preview,
        seed: this.seed,
        carry,
        clearedIds: [],
        allowReturn: true,
      };
    }
    if (pending.mode === 'boss') {
      const point = this.tilePx(KUNNING_POINTS.bossDefeatRespawn);
      return {
        encounterId: CH01_KUNNING_BOSS_BATTLE_ID,
        returnTo: 'kunning',
        resumeAt: 'explore',
        point: { x: point.x, y: point.y, heading: -Math.PI / 2 },
        preview: this.preview,
        seed: this.seed,
        carry,
        clearedIds: [],
        allowReturn: true,
      };
    }
    const req = pending.request;
    const fallback = {
      x: this.player.position.x,
      y: this.player.position.y,
      heading: facingToRadians(this.player.facing),
    };
    return {
      encounterId: CH01_KUNNING_BATTLE_ID,
      encounter: req,
      returnTo: 'kunning',
      resumeAt: 'explore',
      point: req.point
        ? { x: req.point.x, y: req.point.y, heading: req.point.heading ?? fallback.heading }
        : fallback,
      preview: this.preview,
      seed: this.seed,
      carry,
      clearedIds: req.clearedIds ?? [],
      allowReturn: true,
    };
  }

  private enterBattleWithWarp(launch: KunningBattleLaunchPayload): void {
    if (this.warping || this.warp) return;
    this.warping = true;
    this.cancelAutoAdvance();
    this.look.reset();
    this.setSneak(false);
    this.actionHidden.value = true;
    this.page?.setVisible(false);
    this.questMarkers?.hide();
    this.enemies?.hideAttackFeedback();
    this.highlightRing?.setVisible(false);
    this.cg?.hide();
    this.alertBar?.hide();
    this.setJoystickVisible(false);
    this.warp = playDreamWarp(this, {
      reduced: this.reduced,
      onComplete: () => {
        void enterModule(this, 'battleKunning', launch).catch((error: unknown) => {
          console.warn('[ch01-kunning] 进入战斗失败', error);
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

  private handleExpel(): void {
    if (this.warping || this.pendingBattle || this.expelling || !this.ready) return;
    this.expelling = true;
    this.alertBar?.hide();
    this.setSneak(false);
    this.look.reset();
    const finish = (): void => {
      const anchor = this.entryAnchor ?? exploreEntryAnchorAtTile(this.room, this.room.spawn.at, this.room.spawn.facing);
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
    if (this.state.jiangfeiForm === true) return;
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
    if (this.state.jiangfeiForm === true && this.sneak) this.setSneak(false);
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
      this.moveSpeed = 0;
      this.stepDistance = 0;
      player.moveTo(player.position, facing, false, 0);
      return;
    }
    const speed = this.sneak ? 130 : running ? 380 : 250 * speedScale;
    this.moveSpeed = speed;
    const step = (speed * deltaMs) / 1000;
    const from = player.position;
    const delta = { x: direction.x * step, y: direction.y * step };
    let move = moveWithCollision(this.room, from, delta, KITCHEN_PLAYER_FOOT);
    let next: MapPoint = move.position;
    // 2-B 心防（未对齐）拦截：试图穿过正殿内门时弹回一步（门格本身也是 #）。
    if (!areKunningLionsAligned(this.state.lions) && !this.state.completed) {
      const gate = this.tilePx(KUNNING_POINTS.innerGate);
      const beforeDist = distance(from, gate);
      const afterDist = distance(next, gate);
      if (afterDist < beforeDist && afterDist < 1.9 * this.room.tileSize) {
        const back = { x: from.x, y: from.y };
        // 轻推回退 10px，避免贴着膜抖动
        const ux = from.x - gate.x;
        const uy = from.y - gate.y;
        const len = Math.max(1, Math.hypot(ux, uy));
        back.x += (ux / len) * 10;
        back.y += (uy / len) * 10;
        const ret = moveWithCollision(this.room, from, { x: back.x - from.x, y: back.y - from.y }, KITCHEN_PLAYER_FOOT);
        next = ret.position;
        this.puzzles?.playBarrierBounce();
        if (this.time.now >= this.barrierNoticeAt) {
          this.barrierNoticeAt = this.time.now + 2500;
          this.notify(this.state.barrierSeen ? BARRIER_REPEAT_NOTICE : KUNNING_NOTICES.barrierShort);
        }
      }
    }
    const movedDistance = gaitDistance(from, next);
    const moved = movedDistance > 0;
    player.moveTo(next, facing, moved, deltaMs);
    if (moved) this.advanceFootsteps(movedDistance);
  }

  private advanceFootsteps(distanceMoved: number): void {
    if (!Number.isFinite(distanceMoved) || distanceMoved <= 0) return;
    this.stepDistance += distanceMoved;
    const stride = (this.sneak ? CROUCH_CYCLE : WALK_CYCLE) / 2;
    if (this.stepDistance < stride) return;
    this.stepDistance %= stride;
    this.stepFlip = !this.stepFlip;
    audioDirector.playSfxAt(
      this.stepFlip ? CH01_KITCHEN_ASSET_KEYS.audio.stepB : CH01_KITCHEN_ASSET_KEYS.audio.stepA,
      { volume: 0.16, rate: this.stepFlip ? 1.02 : 0.98 },
    );
  }

  private visionRange(): number {
    return getViewportPlan().designHeight * 1.2;
  }

  private inPoolCore(position: MapPoint): boolean {
    if (!this.room) return false;
    const tile = worldToTile(this.room, position);
    if (!tile) return false;
    const b = this.poolCoreBounds;
    return tile.col >= b.minCol && tile.col <= b.maxCol && tile.row >= b.minRow && tile.row <= b.maxRow;
  }

  private updateVision(dt: number, force = false): void {
    this.visionClock += dt;
    if (!force && this.visionClock < 100) return;
    if (!this.player || !this.room) return;
    this.visionClock = 0;
    const inCore = this.inPoolCore(this.player.position);
    // 池心 / 4-A·4-B 演出期间：环境光 2.5 → 8 格，并强制把莲池核心区（及演出时内门/门前）写进 visible/explored。
    const revealMode = this.poolForceReveal ? 'cinematic' : inCore ? 'core' : 'none';
    if (!force &&
        this.visionMemoRoom === this.room &&
        this.visionMemoX === this.player.position.x &&
        this.visionMemoY === this.player.position.y &&
        this.visionMemoHeading === this.headingRad &&
        this.visionMemoFacing === this.player.facing &&
        this.visionMemoExplored === this.explored.size &&
        this.visionMemoPoolMode === revealMode) {
      return;
    }
    const ambientRadius = (inCore || this.poolForceReveal ? 8 : 2.5) * this.room.tileSize;
    const polygon = castVisionPolygon(this.room, this.player.position, this.headingRad, {
      fovDeg: 120,
      range: this.visionRange(),
      ambientRange: ambientRadius,
      rays: 96,
    });
    const tiles = tilesInPolygon(this.room, this.player.position, polygon.points, polygon.wallTiles);
    const ambientTiles = tilesInAmbient(this.room, this.player.position, polygon.ambient?.radius ?? ambientRadius);
    if (inCore || this.poolForceReveal) {
      for (const key of this.poolCoreKeys) tiles.add(key);
    }
    if (this.poolForceReveal) {
      for (const key of this.innerRevealKeys) tiles.add(key);
    }
    if (this.eavesdropRevealKeys.length > 0) {
      for (const key of this.eavesdropRevealKeys) {
        tiles.add(key);
        this.explored.add(key);
      }
    }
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
    if (visibleChanged) {
      this.ctx.visionRevision = (this.ctx.visionRevision ?? 0) + 1;
      this.fogRevision += 1;
    }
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
    this.visionMemoPoolMode = revealMode;
  }

  // ------------------------------------------------------------------ 交互 / 攻击
  private ciningReturnAction(): { readonly label: string; readonly at: MapPoint; readonly run: () => void } | null {
    if (!this.room || !this.player) return null;
    const door = this.tilePx(KUNNING_POINTS.ciningReturn);
    if (distance(this.player.position, door) > CINING_RETURN_REACH_TILES * this.room.tileSize) return null;
    return {
      label: KUNNING_ACTIONS.returnCining,
      at: door,
      run: () => this.leaveToCining(),
    };
  }

  private edictAction(): { readonly label: string; readonly at: MapPoint; readonly run: () => void } | null {
    if (!this.room || !this.player) return null;
    // 3-A 偷听之后才知道「废谕堆」这条线索：未偷听前不提供翻看入口，避免跳过线索直接拿手谕。
    if (!this.state.eavesdropSeen) return null;
    const feet = this.player.position;
    const tile = this.room.tileSize;
    const waste = this.tilePx(KUNNING_POINTS.wastePile);
    if (distance(feet, waste) <= WASTE_PILE_REACH_TILES * tile) {
      return { label: KUNNING_ACTIONS.readEdict, at: waste, run: () => this.readWastePile() };
    }
    for (let i = 0; i < KUNNING_POINTS.drafts.length; i += 1) {
      const at = this.tilePx(KUNNING_POINTS.drafts[i] as KunningTile);
      if (distance(feet, at) <= DRAFT_REACH_TILES * tile) {
        return { label: KUNNING_ACTIONS.readEdict, at, run: () => this.readDraft(i) };
      }
    }
    return null;
  }

  private innerGateAction(): { readonly label: string; readonly at: MapPoint; readonly run: () => void } | null {
    if (!this.room || !this.player) return null;
    const gate = this.tilePx(KUNNING_POINTS.innerGate);
    if (distance(this.player.position, gate) > 2.2 * this.room.tileSize) return null;
    return {
      label: KUNNING_ACTIONS.enterInnerGate,
      at: gate,
      run: () => {
        if (areKunningLionsAligned(this.state.lions)
          && !this.state.bossDefeated && !this.state.jiangfeiForm && !this.state.completed
          && this.solvedCinematicPlayed) {
          this.requestBattle({ mode: 'boss' });
          return;
        }
        this.flushStoryTriggers(true);
        if (this.dialogue || this.pendingBattle) return;
        if (!areKunningLionsAligned(this.state.lions)) {
          this.puzzles?.playBarrierBounce();
          this.notify(this.state.barrierSeen ? BARRIER_REPEAT_NOTICE : KUNNING_NOTICES.barrierShort);
        }
      },
    };
  }

  private yangxinAction(): { readonly label: string; readonly at: MapPoint; readonly run: () => void } | null {
    if (!this.room || !this.player) return null;
    const gate = this.tilePx(KUNNING_POINTS.yangxinGate);
    if (distance(this.player.position, gate) > GATE_REACH_TILES * this.room.tileSize) return null;
    return {
      label: KUNNING_ACTIONS.approachYangxin,
      at: gate,
      run: () => this.triggerYangxinGate(true),
    };
  }

  private eavesdropAction(): { readonly label: string; readonly at: MapPoint; readonly run: () => void } | null {
    if (!this.player || this.state.eavesdropSeen) return null;
    const at = this.tilePx(KUNNING_POINTS.eavesdrop);
    if (distance(this.player.position, at) > EAVESDROP_REACH_TILES * this.room.tileSize) return null;
    return { label: KUNNING_ACTIONS.listenWall, at, run: () => this.triggerEavesdropInteract() };
  }

  private pickAction(): {
    action: { readonly label: string; readonly at: MapPoint; readonly run: () => void };
    source: 'puzzle' | 'edict' | 'chest' | 'return' | 'gate' | 'inner' | 'eavesdrop';
  } | null {
    if (!this.player) return null;
    const feet = this.player.position;
    const inReach = (at: MapPoint): boolean => Math.hypot(at.x - feet.x, at.y - feet.y) <= ACTION_REACH;
    const candidates: Array<{
      action: { readonly label: string; readonly at: MapPoint; readonly run: () => void; readonly priority?: number };
      source: 'puzzle' | 'edict' | 'chest' | 'return' | 'gate' | 'inner' | 'eavesdrop';
    }> = [];
    const puzzle = this.puzzles?.action() ?? null;
    if (puzzle && inReach(puzzle.at)) candidates.push({ action: puzzle, source: 'puzzle' });
    const edict = this.edictAction();
    if (edict && inReach(edict.at)) candidates.push({ action: edict, source: 'edict' });
    const inner = this.innerGateAction();
    if (inner && inReach(inner.at)) candidates.push({ action: inner, source: 'inner' });
    const eaves = this.eavesdropAction();
    if (eaves && inReach(eaves.at)) candidates.push({ action: eaves, source: 'eavesdrop' });
    const gate = this.yangxinAction();
    if (gate && inReach(gate.at)) candidates.push({ action: gate, source: 'gate' });
    const chest = this.chests?.action() ?? null;
    if (chest && inReach(chest.at)) candidates.push({ action: chest, source: 'chest' });
    const ret = this.ciningReturnAction();
    if (ret) candidates.push({ action: ret, source: 'return' });
    if (!candidates.length) return null;
    candidates.sort((a, b) => {
      const pa = a.action.priority ?? 100;
      const pb = b.action.priority ?? 100;
      if (pa !== pb) return pa - pb;
      return distance(a.action.at, feet) - distance(b.action.at, feet);
    });
    const first = candidates[0];
    return first ? { action: first.action, source: first.source } : null;
  }

  private leaveToCining(): void {
    if (!this.ready || this.warping || this.expelling || this.pendingBattle !== null) return;
    this.commitStateNow();
    this.expelling = true;
    this.look.reset();
    this.currentAction = null;
    this.lastActionSource = null;
    this.interactAvailable.value = false;
    this.highlightRing?.setVisible(false);
    this.cg?.hide();
    this.questMarkers?.hide();
    this.syncHud();
    const payload = this.preview ? { fromKunning: true, preview: true } : { fromKunning: true };
    void enterModule(this, 'ch01Cining', payload).catch((error: unknown) => {
      console.warn('[ch01-kunning] 返回慈宁宫失败', error);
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
    if (this.ready) {
      this.updateNear();
      this.syncMarkersAndBar();
    }
  }

  private attack(): void {
    if (this.hardPaused() || this.enemies?.busy === true) return;
    if (this.enemies === null) return;
    if (this.state.jiangfeiForm === true) return;
    if (this.enemies.restoreDisguise()) {
      this.syncPlayerForm();
      return;
    }
    if (this.enemies.attackLabel === null) return;
    this.enemies.attack();
  }

  private syncHud(): void {
    const enemies = this.enemies;
    if (enemies) {
      const state = enemies.attackState;
      this.attackState.value = state;
      const jiangfei = this.state?.jiangfeiForm === true;
      this.attackHidden.value = jiangfei;
      this.attackAvailable.value = !jiangfei && enemies.attackLabel !== null && !enemies.busy && !this.hardPaused();
      this.attackLabel.value = enemies.attackLabel ?? interactHint(attackVerbFor(state === 'none' ? 'attack' : state), BACKSTAB_KEY);
      const id = enemies.disguiseId;
      this.backstabDisguised.value = id !== null && this.state?.jiangfeiForm !== true;
      this.disguiseVisible.value = id !== null && !this.hardPaused();
      this.disguiseName.value = enemies.disguiseLabel ?? '';
      const remain = Math.max(0, enemies.disguiseRemainingMs);
      this.disguiseClock.value = formatStealthCountdown(remain);
      this.disguiseCritical.value = stealthCountdownCritical(remain);
    }
    this.sneakOn.value = this.sneak;
    const ready = this.ready && !this.hardPaused() && this.enemies?.busy !== true
      && this.state.jiangfeiForm !== true && canStartSneak(this.room, this.player.position);
    this.sneakReady.value = ready;
    if (this.sneakHint.value !== '' && this.time.now > this.sneakHintUntil) this.sneakHint.value = '';
    this.actionHidden.value = this.warping || this.expelling || this.pendingBattle !== null;
    this.overlayOpen.value = this.mapOpen || this.menuModal?.open === true || this.exitModal?.open === true
      || this.questPanel?.open === true || this.endingCard?.open === true;
    const hudReady = !this.hardPaused() && !this.actionHidden.value && !this.overlayOpen.value
      && this.enemies?.busy !== true && this.state?.jiangfeiForm !== true;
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

  private syncMarkersAndBar(syncQuests = true): void {
    const player = this.player;
    if (!player) return;
    const blocked = this.hardPaused() || this.enemies?.busy === true;
    if (blocked) {
      this.questMarkers?.hide();
      this.enemies?.hideAttackFeedback();
      this.highlightRing?.setVisible(false);
      this.syncExposureBar();
      return;
    }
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
    const overlayBusy = this.dialogue !== null || this.openingActive || this.cg?.currentKey != null;
    if (action && this.highlightRing && !overlayBusy) {
      this.highlightRing.setPosition(action.at.x, action.at.y).setVisible(true);
    } else {
      this.highlightRing?.setVisible(false);
    }
    this.syncExposureBar();
  }

  private syncExposureBar(): void {
    const bar = this.alertBar;
    if (!bar) return;
    const enemies = this.enemies;
    const value = enemies?.exposure ?? 0;
    const stage = exposureStage({ value, unseenMs: 0 });
    const blocked = this.hardPaused() || enemies?.busy === true || this.state?.jiangfeiForm === true
      || enemies?.disguised === true;
    const visible = this.ready && !!enemies && !blocked && this.state?.jiangfeiForm !== true;
    bar.sync({
      value,
      stage,
      safeTop: this.mvvm.root.safeAreaInsets.top,
      visible,
      warning: visible && stage === 'critical',
      border: visible && (stage === 'alert' || stage === 'critical'),
    });
  }

  // ------------------------------------------------------------------ 任务面板（简化：当前目标 + 已完成）
  private kunningQuestViews(): readonly QuestView[] {
    const s = this.state;
    if (!s) return [];
    const pt = (t: KunningTile): MapPoint => tileCenter(this.room, t[0], t[1]);
    const objective = kunningAutoObjective(s);
    const rows: QuestView[] = [];
    const done = (id: string, title: string, detail: string): QuestView => ({
      id: id as QuestView['id'],
      title,
      detail,
      status: 'done',
      target: null,
      targetLabel: null,
    });
    const active = (id: string, title: string, detail: string, target: MapPoint | null, label: string | null): QuestView => ({
      id: id as QuestView['id'],
      title,
      detail,
      status: 'active',
      target,
      targetLabel: label,
    });
    if (!s.eavesdropSeen) {
      rows.push(active('q.kunning.clue', '坤宁宫 · 寻找手谕线索', objective, pt(KUNNING_POINTS.eavesdrop), '西墙拐角'));
      return rows;
    }
    rows.push(done('q.kunning.clue', '西墙偷听', '墙内谈到了废谕与手谕。'));
    if (!s.edictClue) {
      rows.push(active('q.kunning.edict', '翻看废谕', objective, pt(KUNNING_POINTS.wastePile), '废谕堆'));
      return rows;
    }
    rows.push(done('q.kunning.edict', '废谕手谕', '找到背面画着朱笔引泉图样的手谕残页。'));
    if (!areKunningLionsAligned(s.lions)) {
      rows.push(active('q.kunning.fountain', '四狮莲池', objective, pt(KUNNING_POINTS.frontPoolCenter), '前庭莲池'));
      return rows;
    }
    if (!s.jiangfeiForm) {
      rows.push(active('q.kunning.boss', '正殿内门', objective, pt(KUNNING_POINTS.innerGate), '正殿内门'));
      return rows;
    }
    if (!s.completed) {
      rows.push(active('q.kunning.gate', '养心殿偏门', objective, pt(KUNNING_POINTS.yangxinGate), '养心殿偏门'));
      return rows;
    }
    rows.push(done('q.kunning.gate', '通过养心殿偏门', objective));
    return rows;
  }

  private canOpenQuests(): boolean {
    return this.ready && !this.warping && !this.expelling && this.pendingBattle === null
      && !this.openingActive && this.dialogue === null && this.cg?.currentKey == null
      && !this.mapOpen && this.menuModal?.open !== true && this.exitModal?.open !== true
      && this.questPanel?.open !== true && this.enemies?.busy !== true;
  }

  private syncQuests(): void {
    const views = this.state ? this.kunningQuestViews() : [];
    this.questViews = views;
    const autoId = primaryQuestId(views);
    this.tracking = reconcileTracking(this.tracking, 'kunning', views, autoId);
    const available = this.canOpenQuests();
    this.questsAvailable.value = available;
    const current = trackedQuest(views, this.tracking.trackedId) ?? views.find((row) => row.status === 'active') ?? null;
    this.questSummary.value = available ? current?.detail ?? this.objective.value : this.objective.value;
  }

  private openQuests(): void {
    if (!this.canOpenQuests()) return;
    this.look.reset();
    this.syncQuests();
    this.questPanel = openQuestPanel(this.mvvm, {
      location: '坤宁宫',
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

  // ------------------------------------------------------------------ 输入 / HUD
  private installInput(): void {
    const controls = controlSettings(this.preview);
    this.joystick = new VirtualJoystick(this, controls, () => kunningSlots(controls).width, 96, () => {
      const slots = kunningSlots(controls);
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
    buildKunningHud({
      controls: controlSettings(this.preview),
      location: '坤宁宫 / 宫苑',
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
        this.story.request(this.mvvm, () => this.skipDialogue(), () => this.scheduleAutoAdvance());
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
    if (this.dialogueVisible.value) {
      this.reading.begin(pointer);
      return;
    }
    if (this.hardPaused()) return;
    if (!this.joystick?.isEnabled) return;
    if (!pointer.wasTouch && pointer.button !== 0) return;
    if (isPointerOnUiControl(this, pointer, ['stage-header', 'kunning-controls'])) return;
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
  private areaMap(): AreaMapController {
    this.areaMapCtl ??= new AreaMapController({
      scene: this,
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
    const view: KunningMapView = {
      room: this.room,
      state: this.state,
      explored: this.explored,
      visible: this.visible,
      player: this.player.position,
      facing: this.player.facing,
      zones: KUNNING_ZONES.map((zone) => ({
        title: zone.title,
        rect: [
          zone.rect[0] * this.room.tileSize,
          zone.rect[1] * this.room.tileSize,
          (zone.rect[2] + 1) * this.room.tileSize,
          (zone.rect[3] + 1) * this.room.tileSize,
        ] as const,
      })),
    };
    const opened = this.areaMap().open({
      textureKey: KUNNING_MAP_TEXTURE_KEY,
      title: `${this.room.title} · 地图`,
      signature: kunningMapSignature(view),
      draw: kunningAreaMapDrawSpec(view),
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
      module: 'ch01Kunning',
      phase: 'explore',
      dialogue: this.dialogue !== null,
      performance: false,
      transition: this.warping || this.expelling || this.pendingBattle !== null,
      cutscene: this.openingActive || this.dialogue !== null,
      card: false,
      ended: this.state?.completed === true,
      modalOpen: this.menuModal?.open === true || this.mapOpen,
    });
  }

  private openMenu(): void {
    if (this.mapOpen) this.closeMap();
    if (this.menuModal?.open === true || this.questPanel?.open === true) return;
    if (!this.ready || this.warping || this.expelling || this.pendingBattle !== null) return;
    this.look.reset();
    this.commitStateNow();
    this.menuModal = openGameMenu(this.mvvm, {
      preview: this.preview,
      availability: this.saveAvailability(),
      sceneLabel: '坤宁宫',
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
    return saveKunningSlot({
      slot,
      objective: this.objective.value || kunningAutoObjective(this.state),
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
    this.cg?.hide();
    audioDirector.stopAllLoops();
    await restoreSaveFromScene(this, save, { preview: this.preview });
  }

  private openExitConfirm(): void {
    if (this.exitModal?.open === true) return;
    this.exitModal = openKitchenExitConfirm(this.mvvm, {
      onTitle: () => {
        this.cg?.hide();
        void enterModule(this, 'title');
      },
      onClose: () => {
        this.exitModal = null;
        this.syncHud();
      },
    });
    this.syncHud();
  }

  // ------------------------------------------------------------------ 关停
  private onShutdown(): void {
    this.ready = false;
    this.lifecycle.close();
    this.cancelAutoAdvance();
    this.clearCueArtifacts();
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
    this.endingCard?.close('scene');
    this.endingCard = null;
    this.warp?.destroy();
    this.warp = null;
    this.warping = false;
    this.portrait?.destroy();
    this.portrait = null;
    this.cg?.destroy();
    this.cg = null;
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
    this.jiangfeiBody?.destroy();
    this.ifPreviewClearFog();
    audioDirector.stopAllLoops();
    if (import.meta.env.DEV) {
      delete (window as unknown as { __avmKunning?: unknown }).__avmKunning;
    }
  }

  private ifPreviewClearFog(): void {
    if (this.preview) clearFogMemory('ch01.kunning');
  }

  // ------------------------------------------------------------------ DEV / 预览验收
  private teleportTo(col: number, row: number): void {
    if (!this.preview && !this.debug) return;
    const tile = nearestStandable(this.room, Math.round(col), Math.round(row));
    const pos = tileCenter(this.room, tile[0], tile[1]);
    this.player.moveTo(pos, this.player.facing, false, 0);
    this.cameras.main.centerOn(pos.x, pos.y);
    this.jiangfeiBody.update(0, pos);
    this.updateVision(0, true);
    this.syncMarkersAndBar();
  }

  private forceState(partial: unknown): unknown {
    if (!this.preview && !this.debug) return this.debugSnapshot();
    if (!isRecord(partial)) return this.debugSnapshot();
    const state = this.state;
    const boolKeys = [
      'openingSeen', 'eavesdropSeen', 'edictClue', 'lionIntroSeen', 'barrierSeen', 'breakoutSeen',
      'gateInterrogated', 'bossDefeated', 'jiangfeiForm', 'completed', 'hasWitnessedTransformation',
    ] as const;
    for (const key of boolKeys) {
      if (typeof partial[key] === 'boolean') (state as unknown as Record<string, unknown>)[key] = partial[key];
    }
    if (Array.isArray(partial.lions)) state.lions = normalizeKunningLions(partial.lions as number[]);
    if (Array.isArray(partial.draftsRead)) {
      state.draftsRead = partial.draftsRead.filter((v): v is string => typeof v === 'string');
    }
    if (Array.isArray(partial.cleared)) {
      state.cleared = partial.cleared.filter((v): v is string => typeof v === 'string');
    }
    if (isRecord(partial.respawnMs)) {
      state.respawnMs = {};
      for (const [k, v] of Object.entries(partial.respawnMs)) {
        if (typeof v === 'number' && Number.isFinite(v)) state.respawnMs[k] = v;
      }
    }
    if (state.jiangfeiForm) state.bossDefeated = true;
    if (state.completed) {
      state.bossDefeated = true;
      state.jiangfeiForm = true;
    }
    this.refreshRoom();
    this.fog?.rebuild(this.room);
    this.enemies?.resyncFromState();
    this.puzzles?.setClueRevealed(state.edictClue === true || state.lionIntroSeen === true);
    this.puzzles?.setPoolRevealed(state.lionIntroSeen === true || areKunningLionsAligned(state.lions));
    this.syncPlayerForm();
    this.commitStateNow();
    this.updateVision(0, true);
    this.puzzles?.update(0);
    this.syncHud();
    this.syncQuests();
    return this.debugSnapshot();
  }

  private debugSnapshot(): unknown {
    const pos = this.player?.position ?? { x: 0, y: 0 };
    const tile = this.room ? worldToTile(this.room, pos) : null;
    const enemiesDebug = this.enemies?.debug() as Record<string, unknown> | undefined;
    const puzzleDebug = this.puzzles
      ? {
          ...(this.puzzles.debug() as Record<string, unknown>),
          waterConverged: this.puzzles.waterConverged,
        }
      : undefined;
    const gardenDebug = this.garden?.debug() as Record<string, unknown> | undefined;
    const form = this.state?.jiangfeiForm === true ? 'jiangfei'
      : this.enemies?.disguised === true ? 'eunuch' : 'zhou';
    const stateSnapshot = this.state
      ? {
          openingSeen: this.state.openingSeen,
          eavesdropSeen: this.state.eavesdropSeen,
          edictClue: this.state.edictClue,
          draftsRead: [...this.state.draftsRead],
          lionIntroSeen: this.state.lionIntroSeen,
          barrierSeen: this.state.barrierSeen,
          lions: [...this.state.lions],
          breakoutSeen: this.state.breakoutSeen,
          gateInterrogated: this.state.gateInterrogated,
          bossDefeated: this.state.bossDefeated,
          jiangfeiForm: this.state.jiangfeiForm,
          completed: this.state.completed,
          hasWitnessedTransformation: this.state.hasWitnessedTransformation,
          cleared: [...this.state.cleared],
          respawnMs: { ...this.state.respawnMs },
          explored: this.explored.size,
          chests: [...(this.bag?.kunningChests() ?? [])],
        }
      : null;
    const phase = this.warping ? 'battle'
      : this.dialogue ? 'dialogue'
        : this.pendingBattle ? 'battlePending'
          : this.endingCard?.open === true ? 'ending'
            : this.openingActive ? 'opening' : 'explore';
    return {
      module: 'ch01Kunning',
      sceneKey: 'ch01-kunning',
      preview: this.preview,
      debug: this.debug,
      reduced: this.reduced,
      phase,
      ready: this.ready,
      roomId: this.room?.id ?? null,
      roomSize: this.room ? [this.room.size[0], this.room.size[1]] : null,
      tileSize: this.room?.tileSize ?? null,
      player: {
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        col: tile?.col ?? -1,
        row: tile?.row ?? -1,
        facing: this.player?.facing ?? 'down',
        form,
      },
      state: stateSnapshot,
      objective: this.objective.value,
      notice: this.notice.value,
      lastNotice: this.lastNotice,
      interactLabel: this.interactLabel.value,
      interactAvailable: this.interactAvailable.value,
      currentAction: this.currentAction?.label ?? null,
      lastActionSource: this.lastActionSource,
      attack: {
        label: this.backstabDisguised.value ? '恢复' : this.attackLabel.value,
        available: this.attackAvailable.value,
        state: this.attackState.value,
        slot: this.enemies?.attackSlot ?? 'attack',
        hidden: this.attackHidden.value,
      },
      cgKey: this.cg?.currentKey ?? null,
      highlightRingVisible: this.highlightRing?.visible === true,
      edictRejectCount: this.edictRejectCount,
      lastEdictRejectedAt: this.lastEdictRejectedAt,
      dialogue: {
        visible: this.dialogueVisible.value,
        speaker: this.dialogueSpeaker.value,
        text: this.dialogueText.value,
        hint: this.dialogueHint.value,
        pageIndex: this.dialoguePageIndex.value,
        pageCount: this.dialoguePageCount.value,
        scriptId: this.activeScriptId,
        openingActive: this.openingActive,
        pageText: this.dialogue?.pageText ?? '',
        lineIndex: this.dialogue?.state.lineIndex ?? -1,
        portraitKey: this.portrait?.currentKey ?? null,
      },
      enemies: enemiesDebug ?? null,
      exposure: this.enemies?.exposure ?? 0,
      attackState: this.enemies?.attackState ?? 'none',
      disguiseRemainingMs: this.enemies?.disguiseRemainingMs ?? 0,
      disguise: {
        active: this.enemies?.disguised ?? false,
        label: this.enemies?.disguiseLabel ?? null,
        remainingMs: Math.round(this.enemies?.disguiseRemainingMs ?? 0),
        critical: this.disguiseCritical.value,
      },
      puzzle: puzzleDebug ?? null,
      garden: gardenDebug ?? null,
      battlePending: this.pendingBattle !== null,
      warping: this.warping,
      expelling: this.expelling,
      modalOpen: this.mvvm?.modal?.top !== null && this.mvvm?.modal?.top !== undefined,
      menuOpen: this.menuModal?.open === true,
      mapOpen: this.mapOpen,
      endingOpen: this.endingCard?.open === true,
      fogRevision: this.fogRevision,
      vision: {
        poolCore: this.room ? this.inPoolCore(pos) : false,
        poolRevealActive: this.poolForceReveal,
        ambientTiles: this.poolForceReveal || (this.room ? this.inPoolCore(pos) : false) ? 8 : 2.5,
        poolCoreVisible: this.poolCoreKeys.length > 0 && this.poolCoreKeys.every((key) => this.visible.has(key)),
        poolCoreExplored: this.poolCoreKeys.length > 0 && this.poolCoreKeys.every((key) => this.explored.has(key)),
        innerRevealVisible: this.innerRevealKeys.length > 0 && this.innerRevealKeys.every((key) => this.visible.has(key)),
      },
      exploredCount: this.explored.size,
      visibleCount: this.visible.size,
      solvedCinematicPlayed: this.solvedCinematicPlayed,
      openingFinished: this.openingFinished,
      moveSpeed: Math.round(this.moveSpeed),
      gateUnmaskedArmed: this.gateUnmaskedArmed,
      gatePassArmed: this.gatePassArmed,
      escaped: this.state?.breakoutSeen === true,
      lastBattleReturn: this.lastBattleReturn,
      scriptLog: this.scriptLog.slice(-40),
      openingLog: this.openingLog.slice(0, 40),
      cueLog: this.cueLog.slice(-40),
    };
  }

  private installDebugHook(): void {
    if (!import.meta.env.DEV) return;
    const canWrite = this.preview || this.debug;
    const hook = Object.assign(() => this.debugSnapshot(), canWrite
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
          advance: (): unknown => {
            if (this.dialogue) this.advanceDialogue();
            else if (this.interactAvailable.value) this.interact();
            return this.debugSnapshot();
          },
          skipDialogue: (): unknown => {
            this.skipDialogue();
            return this.debugSnapshot();
          },
          skipScript: (): unknown => {
            this.skipDialogue();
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
          setExposure: (value: number): unknown => {
            this.enemies?.setExposureForPreview(Number(value));
            this.syncHud();
            return this.debugSnapshot();
          },
          setDisguise: (ms = 10_000): unknown => {
            if (!this.enemies?.disguised) this.enemies?.beginEunuchDisguise();
            this.enemies?.setDisguiseRemainingForPreview(Number(ms));
            this.syncPlayerForm();
            this.syncHud();
            return this.debugSnapshot();
          },
          forceState: (partial: unknown): unknown => this.forceState(partial),
        }
      : {});
    (window as unknown as { __avmKunning?: unknown }).__avmKunning = hook;
  }
}
