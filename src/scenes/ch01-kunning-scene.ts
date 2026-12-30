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
import { castVisionPolygon, facingToRadians, hasLineOfSight, tileKey, tilesInAmbient, tilesInPolygon } from '../map/core/vision';
import { canStandAt, distance, tileCenter, worldToTile } from '../map/core/room';
import {
  areKunningLionsAligned,
  completeKunningGate,
  normalizeKunningLions,
  KUNNING_LION_TARGET,
} from '../map/core/kunning-puzzle';
import { kunningGuidePlan, type KunningGuidePlan } from '../map/core/kunning-guide-plan';
import { resolveKunningBarrierStep, KUNNING_BARRIER_GAP_PX } from '../map/core/kunning-barrier';
import type { Facing, MapPoint, RoomDef } from '../map/types';
import {
  KUNNING_PAPER_PILES,
  KUNNING_PATROLS,
  KUNNING_POINTS,
  KUNNING_ZONES,
  kunningRoom,
  type KunningPaperPileDef,
  type KunningTile,
} from '../map/rooms/ch01-kunning';
import { CiningFog } from '../world/cining-fog';
import { KunningEnemies } from '../world/kunning-enemies';
import { KunningPuzzles } from '../world/kunning-puzzles';
import { KunningChests } from '../world/kunning-chests';
import { KunningGarden } from '../world/kunning-garden';
import { clearFogMemory, fogMemoryFor } from '../world/kitchen-fog-memory';
import type { KunningBattleRequest, KunningContext, KunningNormalBattleRequest } from '../world/kunning-context';
import { shouldTriggerKunningEdictRejected } from '../world/kunning-script-cues';
import {
  buildLinesOnlySteps,
  KunningBeatTimeline,
  type KunningTimelineDirective,
} from '../world/kunning-beat-timeline';
import {
  KUNNING_ACTIONS,
  KUNNING_CUES,
  KUNNING_NOTICES,
  KUNNING_SCRIPT,
  KUNNING_DRAFT_DIALOGUES,
  KUNNING_SEQUENCE_HINTS,
  type KunningCue,
  type KunningScriptSegment,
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
  reconcileTracking,
  trackedQuest,
  withManualToggle,
  type QuestView,
  type TrackingState,
} from '../story/quests';
import { openGameMenu } from '../ui/game-menu';
import { openKitchenExitConfirm } from '../ui/kitchen-modals';
import { openKunningEndingCard } from '../ui/kunning-ending-card';
import { openKunningEdictReviewModal } from '../ui/kunning-edict-modal';
import { openKunningLeaveConfirm } from '../ui/kunning-leave-modal';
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
const SNEAK_HINT_MS = 2400;
const NOTICE_MS = 2600;
const ACTION_REACH = 232;
const EXPLORE_SAVE_DEBOUNCE_MS = 1200;
const REENTRY_GRACE_MS = 2500;
const GATE_REACH_TILES = 2.4;
const EAVESDROP_REACH_TILES = 2.2;
const PAPER_PILE_REACH_TILES = 1.85;
const GATE_RETREAT_SAFE_TILE: KunningTile = [32, 68];
const CINING_RETURN_REACH_TILES = 1.5;
const BARRIER_REPEAT_NOTICE = '心防仍在，寻常办法破不开。';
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
  private activeSegment: KunningScriptSegment | null = null;
  private timeline: KunningBeatTimeline | null = null;
  private scriptPlaying = false;
  private currentLineOffset = 0;
  private keepClueCardDuringScript = false;
  private lastFinishedScriptSkipped = false;
  private bossFinishStarted = false;
  private fountainSolvedStarted = false;
  private sequenceBlockArmed = true;
  private barrierBounceFeedbackAt = 0;
  private disguiseBurstApplied = false;
  private scriptCameraDetached = false;
  private visualFormOverride: boolean | null = null;
  private letterCardOverlay: Phaser.GameObjects.Container | null = null;
  private letterCardMode: 'ink' | 'strike' | null = null;
  private openEyesOverlay: Phaser.GameObjects.Container | null = null;
  private activeCueBeats: readonly string[] = [];
  private jiangfeiRunStaged = false;
  private bossTransformRig: {
    npc: KunningJiangfeiBody;
    npcPos: { x: number; y: number };
    npcBaseX: number;
    npcBaseY: number;
    minions: Phaser.GameObjects.Image[];
    minionStarts: { x: number; y: number }[];
    playerFromX: number;
    playerFromY: number;
    backX: number;
    backY: number;
    sparks: { g: Phaser.GameObjects.Graphics; x: number; y: number; dx: number; speed: number }[];
    halo: Phaser.GameObjects.Graphics;
    mirror: Phaser.GameObjects.Graphics;
    phasesDone: boolean[];
  } | null = null;
  private edictCardModal: ModalHandle | null = null;
  private scriptCamPos: { x: number; y: number } | null = null;
  private scriptCamTween: Phaser.Tweens.Tween | null = null;
  private jiangfeiRunMeet: { x: number; y: number } | null = null;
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
  /** 已播/已进入 4-B 结算（持久化在 `state.fountainSolvedSeen` 上，不再只是内存闩）。 */
  private get solvedCinematicPlayed(): boolean {
    return this.state?.fountainSolvedSeen === true;
  }
  private set solvedCinematicPlayed(value: boolean) {
    if (this.state) this.state.fountainSolvedSeen = value;
  }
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
    this, () => this.dialogue !== null, () => this.advanceDialogue(), () => this.autoTimer,
  );
  private readonly dialogueBoxVisible = ref(false);
  private readonly cinematicShot = ref(false);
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
    this.activeSegment = null;
    this.timeline = null;
    this.scriptPlaying = false;
    this.currentLineOffset = 0;
    this.keepClueCardDuringScript = false;
    this.lastFinishedScriptSkipped = false;
    this.bossFinishStarted = false;
    this.fountainSolvedStarted = false;
    this.sequenceBlockArmed = true;
    this.barrierBounceFeedbackAt = 0;
    this.disguiseBurstApplied = false;
    this.scriptCameraDetached = false;
    this.visualFormOverride = null;
    this.letterCardOverlay = null;
    this.letterCardMode = null;
    this.openEyesOverlay = null;
    this.poolForceReveal = false;
    this.activeCueBeats = [];
    this.jiangfeiRunStaged = false;
    this.bossTransformRig = null;
    this.edictCardModal = null;
    this.scriptCamPos = null;
    this.scriptCamTween = null;
    this.jiangfeiRunMeet = null;
    this.dialogueBoxVisible.value = false;
    this.cinematicShot.value = false;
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
    saveProgress(this.state.completed ? 'kunning.done' : 'kunning.explore', { preview: this.preview });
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
        // 新六幕顺序下偷听前置是撞过心防 barrierSeen；预览 eavesdrop 阶段直接给齐前置，方便验收 3-A。
        s.breakoutSeen = true;
        s.barrierSeen = true;
        s.eavesdropSeen = false;
        break;
      case 'edict':
        s.breakoutSeen = true;
        s.barrierSeen = true;
        s.eavesdropSeen = true;
        break;
      case 'barrier':
        s.breakoutSeen = true;
        s.barrierSeen = false;
        s.eavesdropSeen = false;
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
    const jiangfei = this.visualFormOverride ?? (this.state.jiangfeiForm === true);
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
      // 突围撤退/败北不再传回西南角 75 格外（也不落回偏门门口），统一落到中轴御路安全撤退点 [32,68]（离内门近一半）。
      this.placeAtReturnPoint(undefined, GATE_RETREAT_SAFE_TILE, -Math.PI / 2);
      this.enemies?.resumeAfterReturn(REENTRY_GRACE_MS);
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
        // Boss 胜利先持久化 `bossDefeated=true`（防 5-C 中途强退丢胜利/重复领掉落）；
        // 若中途强退，重进探索由 flushStoryTriggers 的 `bossDefeated && !jiangfeiForm` 自动补播 5-C 拿形态。
        state.bossDefeated = true;
        state.lionIntroSeen = true;
        this.placeAtReturnPoint(ret.point, KUNNING_POINTS.bossDefeatRespawn, -Math.PI / 2);
        this.commitStateNow();
        this.deferAfterEntry = () => {
          this.startBossFinishSequence();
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
    this.objective.value = this.openingActive || this.storyHiddenObjective() || this.scriptPlaying
      || this.dialogue !== null || this.cg?.currentKey != null
      ? ''
      : this.guidePlan().objective;
    this.syncNotice();
    this.syncQuests();
    this.syncHud();

    if (this.openingActive || this.scriptPlaying || this.dialogue !== null) {
      this.updateDialogueFrame(Math.min(100, Math.max(0, delta)));
      this.jiangfeiBody.update(0, this.player.position);
      this.updateVision(delta);
      // 世界逻辑冻结但石狮转向/水流/水花粒子纯视觉继续推进，杜绝「连按转狮在半途被冻住」。
      this.puzzles?.updateVisual(Math.min(100, delta));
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
    if ((this.visualFormOverride ?? this.state.jiangfeiForm) === true) {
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
    return this.scriptPlaying || (this.dialogue !== null && this.activeScriptId === 'opening');
  }

  // ------------------------------------------------------------------ 对话 / 演出（时间线驱动）
  private startOpening(): void {
    if (this.scriptPlaying || this.dialogue) return;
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

  /**
   * 启动一段 `KUNNING_SCRIPT`：由无 Phaser 的 `KunningBeatTimeline` 按 beats 原顺序驱动——
   * 连续台词交给 `DialoguePlayer` 打字机/分页，纯画面 cue 拍逐个停留播放（绝不压到同帧齐发）。
   * 自然播完与任意位置跳过都走 `finishDialogue` 共用 `onDone` 幂等收尾。
   */
  private startScript(id: KunningScriptId, onDone?: () => void): boolean {
    if (!this.ready && id !== 'opening') return false;
    if (this.scriptPlaying || this.dialogue !== null) return false;
    const segment = KUNNING_SCRIPT[id];
    this.activeScriptId = id;
    this.activeSegment = segment;
    this.timeline = new KunningBeatTimeline(segment, { reduced: this.reduced });
    this.scriptPlaying = true;
    this.currentLineOffset = 0;
    this.keepClueCardDuringScript = id === 'clueFound';
    this.activeCueBeats = [];
    this.jiangfeiRunStaged = false;
    // 4-A 图样显影 / 4-B 泉脉贯通：强制揭开莲池与正殿内门/门前，避免目标藏在雾里看不见。
    if (id === 'fountainIntro' || id === 'fountainSolved') {
      this.poolForceReveal = true;
      if (this.ready) this.updateVision(0, true);
    }
    this.scriptLog = [];
    this.scriptOnDone = onDone ?? null;
    this.notice.value = '';
    this.noticeUntil = 0;
    this.largeDialogue.value = settings.largeText;
    this.story.begin(this.sys.settings.key, segment.lines, this.preview, true);
    this.dialogueBoxVisible.value = false;
    this.cinematicShot.value = false;
    this.dialogueVisible.value = true;
    this.highlightRing?.setVisible(false);
    this.syncHud();
    this.releaseUiFocus();
    const initial = this.timeline.start();
    this.applyTimelineDirectives(initial);
    return true;
  }

  /** 临时轻量对话（顺序拦截提示 / 5 份废稿彩蛋）：同样走打字机与统一收尾，不写进度 flag。 */
  private startCustomDialogue(lines: readonly DialogueLine[], onDone?: () => void): boolean {
    if (this.scriptPlaying || this.dialogue !== null || lines.length === 0) return false;
    this.activeScriptId = null;
    this.activeSegment = null;
    this.timeline = new KunningBeatTimeline(buildLinesOnlySteps(lines), { reduced: true });
    this.scriptPlaying = true;
    this.currentLineOffset = 0;
    this.keepClueCardDuringScript = false;
    this.activeCueBeats = [];
    this.scriptLog = [];
    this.scriptOnDone = onDone ?? null;
    this.largeDialogue.value = settings.largeText;
    this.story.begin(this.sys.settings.key, lines, this.preview, true);
    this.dialogueBoxVisible.value = false;
    this.cinematicShot.value = false;
    this.dialogueVisible.value = true;
    this.highlightRing?.setVisible(false);
    this.releaseUiFocus();
    const initial = this.timeline.start();
    this.applyTimelineDirectives(initial);
    return true;
  }

  private scriptOnDone: (() => void) | null = null;

  private applyTimelineDirectives(directives: readonly KunningTimelineDirective[]): void {
    const tl = this.timeline;
    for (const d of directives) {
      if (d.type === 'done') {
        this.story.complete();
        this.finishDialogue(false);
        break;
      }
      // 防重入：前一条指令若已切换脚本（例如 onDone 接播下一段），本批后续指令不再落到新脚本上。
      if (this.timeline !== tl || !this.scriptPlaying) break;
      if (d.type === 'cues') {
        this.enterCueStep(d.cues, d.beatIds, d.holdMs);
      } else {
        this.enterLinesStep(d.lines, d.firstScriptLineIndex);
      }
    }
  }

  private enterCueStep(cues: readonly KunningCue[], beatIds: readonly string[], holdMs: number): void {
    this.dialogue = null;
    this.cancelAutoAdvance();
    this.activeCueBeats = beatIds;
    this.dialogueBoxVisible.value = false;
    this.cinematicShot.value = holdMs > 0;
    this.portrait?.hide(120);
    this.cg?.hide();
    // 非图卡特写拍（如 clueFound 中段的 pool-reveal 实景分镜）暂时收图，避免大卡挡住镜头去看前庭实景。
    if (!cues.includes(KUNNING_CUES.clueCloseup)) this.hideClueOverlay();
    if (!cues.includes(KUNNING_CUES.edictCloseup)) this.hideLetterCard();
    for (let i = 0; i < cues.length; i += 1) {
      const c = cues[i];
      if (c) this.runCue(c, beatIds[i] ?? '');
    }
    this.syncHud();
  }

  /** 进入台词拍前把上一纯画面拍的动作落位（防点屏快进该拍后小人还在半路/服装没换完）。 */
  private settleActiveShotVisuals(): void {
    const beats = this.activeCueBeats;
    if (beats.some((b) => b.includes('bossFinish-cue-transform')) && this.bossTransformRig) {
      this.completeBossTransformVisual();
    }
    if (beats.some((b) => b.includes('jiangfei-run')) && this.jiangfeiNpc && this.jiangfeiNpcPos) {
      this.finishJiangfeiRunLanding();
    }
    // 偷听段镜头刻意停在玩家与墙内太监同框的机位，台词拍保留；其余演出镜头在台词开始前回正到玩家。
    if (this.scriptCameraDetached && this.activeScriptId !== 'eavesdrop') {
      this.returnCameraToPlayer(true);
    }
  }

  private enterLinesStep(lines: readonly DialogueLine[], firstScriptLineIndex: number): void {
    this.settleActiveShotVisuals();
    this.activeCueBeats = [];
    // clueFound 段（含最后一句黄字 systemNote）进入台词拍时确保图样卡挂回屏幕。
    if (this.keepClueCardDuringScript && !this.clueOverlay) this.spawnClueOverlay();
    this.currentLineOffset = firstScriptLineIndex;
    this.largeDialogue.value = settings.largeText;
    this.dialogue = new DialoguePlayer(lines, {
      ...dialogueLayout(this.largeDialogue.value),
      balanceLines: true,
      typeMs: Math.round(DIALOGUE_TYPE_MS * textSpeedFactor(settings.textSpeed)),
    });
    this.dialogueVisible.value = true;
    this.dialogueBoxVisible.value = true;
    this.cinematicShot.value = false;
    this.dialogueSpeaker.value = '';
    this.dialogueRole = null;
    this.dialogueTone.value = 'default';
    this.dialogueText.value = '';
    this.dialogueHint.value = '继续';
    this.dialoguePageIndex.value = 0;
    this.dialoguePageCount.value = 1;
    this.historyLineIndex = -2;
    this.lastTyped = 0;
    // 蒋妃 NPC 若在场上陪演，转身面向玩家
    this.faceJiangfeiNpcTowardPlayer();
    this.syncHud();
    this.releaseUiFocus();
    const player = this.dialogue;
    this.handleDialogueEvents(player.start());
  }

  private handleDialogueEvents(events: readonly DialogueEvent[]): void {
    for (const event of events) {
      if (event.type === 'line') {
        if (event.pageIndex === 0) {
          // 手谕引泉图样在整段 clueFound（含小白讲解第 2–4 句）全程挂图，不再第 2 句就销毁。
          if (!this.keepClueCardDuringScript) this.hideClueOverlay();
          const globalIndex = this.currentLineOffset + event.index;
          if (this.activeScriptId === 'edictPile') {
            // 用全局行号 globalIndex（段内跨 cue 分组后局部 event.index 会从 0 重计，不能用来判断第几句）。
            if (globalIndex === 1) this.showLetterCard('ink');
            else if (globalIndex === 2) this.showLetterCard('strike');
            else if (globalIndex >= 3) this.hideLetterCard();
          }
          this.dialogueRole = event.line.role ?? null;
          this.dialogueTone.value = speakerToneForLine(event.line);
          this.dialogueSpeaker.value = speakerLabelForLine(event.line);
          if (event.line.sfx !== undefined) {
            audioDirector.playSfxAt(event.line.sfx, { volume: 0.55, rate: 0.95 });
          }
          this.syncLineCg(event.line);
          this.portrait?.alignForLine(event.line);
          // 特写图卡展开期间暂不叠半身立绘；情书墨团卡只在小卡区、旁白本就不挂立绘，第 7 句自动恢复周全立绘。
          if (this.clueOverlay) this.portrait?.hide(120);
          if (this.activeScriptId !== null) {
            const entry: ScriptLogEntry = {
              id: this.activeScriptId,
              lineIndex: globalIndex,
              speaker: event.line.speaker ?? '',
              text: event.line.text,
            };
            this.scriptLog.push(entry);
            if (this.activeScriptId === 'opening') this.openingLog.push(entry);
          }
          this.recordHistory({ ...event, index: globalIndex });
        } else {
          this.recordHistory({ ...event, index: this.currentLineOffset + event.index });
        }
        this.dialoguePageIndex.value = event.pageIndex;
        this.dialoguePageCount.value = event.pageCount;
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
        this.dialogue = null;
        this.dialogueBoxVisible.value = false;
        this.cancelAutoAdvance();
        if (this.timeline && this.scriptPlaying) {
          const next = this.timeline.notifyLinesComplete();
          this.applyTimelineDirectives(next);
        } else {
          this.story.complete();
          this.finishDialogue(false);
        }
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

  private updateDialogueFrame(dtMs: number): void {
    if (!this.scriptPlaying && !this.dialogue) return;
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
    if (this.timeline?.isCueStep) {
      const next = this.timeline.tick(dtMs);
      if (next.length > 0) this.applyTimelineDirectives(next);
      return;
    }
    if (!this.dialogue) return;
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
    if (!this.dialogue && !this.timeline?.isCueStep) return;
    if (this.mvvm.modal.top !== null || this.menuModal?.open === true || this.mapOpen || this.exitModal?.open === true) return;
    if (this.timeline?.isCueStep) {
      this.fastForwardCueStep();
      return;
    }
    if (!this.dialogue) return;
    this.cancelAutoAdvance();
    this.handleDialogueEvents(this.dialogue.requestAdvance());
  }

  /** 玩家在纯画面分镜拍点屏/按键：只快进当前这一拍进入下一拍，不跳整段。 */
  private fastForwardCueStep(): void {
    if (!this.timeline?.isCueStep || this.scriptCameraDetached && this.endingCard?.open === true) return;
    if (this.mvvm.modal.top !== null || this.menuModal?.open === true || this.mapOpen || this.exitModal?.open === true) return;
    this.cancelAutoAdvance();
    this.settleActiveShotVisuals();
    const next = this.timeline.fastForwardCue();
    this.applyTimelineDirectives(next);
  }

  private finishDialogue(skipped = false): void {
    if (!this.scriptPlaying && !this.dialogue && !this.activeScriptId) return;
    this.cancelAutoAdvance();
    this.timeline?.finishNow();
    this.timeline = null;
    this.dialogue = null;
    const finishedScriptId = this.activeScriptId;
    const done = this.scriptOnDone;
    this.scriptOnDone = null;
    this.lastFinishedScriptSkipped = skipped;
    this.dialogueVisible.value = false;
    this.dialogueBoxVisible.value = false;
    this.cinematicShot.value = false;
    this.activeCueBeats = [];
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
    this.activeSegment = null;
    this.scriptPlaying = false;
    this.keepClueCardDuringScript = false;
    this.returnCameraToPlayer(false);
    if (finishedScriptId !== 'fountainSolved') this.poolForceReveal = false;
    // 状态型收尾统一在 onDone / 前置持久标记里幂等给出（跳过与自然收尾完全同路）。
    done?.();
    // 5-C 若被跳过：onDone 已写 jiangfeiForm，上面清掉 visualFormOverride 后画面仍是蒋妃形态。
    this.visualFormOverride = null;
    this.syncPlayerForm();
    this.refreshHudAndVisionAfterScript();
    this.syncHud();
  }

  /** 脚本收尾后视野/碰撞/任务立即同步一次（状态在 onDone 已改）。 */
  private refreshHudAndVisionAfterScript(): void {
    if (this.ready && this.room) {
      this.refreshRoom();
      this.fog?.rebuild();
      this.updateVision(0, true);
      this.syncQuests();
      this.syncMarkersAndBar(true);
      this.puzzles?.syncDoorsFromState();
    }
  }

  private skipDialogue(): void {
    if (!this.scriptPlaying && !this.dialogue) return;
    this.cancelAutoAdvance();
    this.story.reset();
    this.finishDialogue(true);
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

  private tilePx(tile: KunningTile): MapPoint {
    return tileCenter(this.room, tile[0], tile[1]);
  }

  private runCue(cue: KunningCue, beatId = ''): void {
    this.cueLog.push({ cue, script: this.activeScriptId, at: Math.round(this.time.now) });
    if (this.cueLog.length > 200) this.cueLog.shift();
    const reduced = this.reduced;
    const center = this.player.position;
    const pool = this.tilePx(KUNNING_POINTS.frontPoolCenter);
    const inner = this.tilePx(KUNNING_POINTS.innerGate);
    const yangxin = this.tilePx(KUNNING_POINTS.yangxinGate);
    switch (cue) {
      case 'open-eyes': {
        this.flashCut(0xffe9b8, 0.36, reduced ? 100 : 420);
        // 宫苑晨钟般轻水韵，镜头稳在玩家身上不推进白雾区；「坤宁宫」朱红匾额字卡走屏幕层居中。
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.3, rate: 0.92 });
        this.spawnOpenEyesPlaque();
        break;
      }
      case 'gate-cross-spear': {
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.latch, { volume: 0.5, rate: 0.8 });
        if (!reduced) this.cameras.main.shake(180, 0.003);
        const g = this.add.graphics().setDepth(LAYERS.effects + 2);
        g.lineStyle(7, 0x5a3d28, 0.96);
        g.lineBetween(yangxin.x - 78, yangxin.y + 40, yangxin.x + 30, yangxin.y - 92);
        g.lineBetween(yangxin.x + 78, yangxin.y + 40, yangxin.x - 30, yangxin.y - 92);
        g.lineStyle(4, 0xdfe8ee, 0.98);
        g.lineBetween(yangxin.x - 50, yangxin.y + 4, yangxin.x + 30, yangxin.y - 92);
        g.lineBetween(yangxin.x + 50, yangxin.y + 4, yangxin.x - 30, yangxin.y - 92);
        g.fillStyle(0xe8f0f6, 1);
        g.fillTriangle(yangxin.x + 36, yangxin.y - 104, yangxin.x + 20, yangxin.y - 90, yangxin.x + 40, yangxin.y - 82);
        g.fillTriangle(yangxin.x - 36, yangxin.y - 104, yangxin.x - 20, yangxin.y - 90, yangxin.x - 40, yangxin.y - 82);
        g.fillStyle(0xb83227, 0.95);
        g.fillCircle(yangxin.x + 22, yangxin.y - 76, 6);
        g.fillCircle(yangxin.x - 22, yangxin.y - 76, 6);
        this.cueArt(g);
        if (!reduced) this.tweens.add({ targets: g, alpha: 0, duration: 900, delay: 100 });
        break;
      }
      case 'disguise-flicker': {
        this.disguiseFlickering = true;
        this.nextFlickerAt = this.time.now + 180;
        break;
      }
      case 'disguise-burst': {
        this.applyDisguiseBurstState();
        this.flashCut(0xffffff, 0.88, reduced ? 90 : 200);
        this.worldBurst(center.x, center.y - 100, 0xffffff, 110, 10);
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.transform, { volume: 0.5, rate: 1.15 });
        if (!reduced) this.cameras.main.shake(200, 0.003);
        break;
      }
      case 'guards-surge': {
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.latch, { volume: 0.5, rate: 0.85 });
        if (!reduced) this.cameras.main.shake(220, 0.0035);
        this.spawnRushSquad(center, 680, true);
        this.flashCut(0xd94632, 0.2, reduced ? 80 : 320);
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
        // 不拿脚步音冒充喘气；用冷色柔压边光与心跳低音门闩轻闷响表达胸口发紧。
        this.flashCut(0x203048, 0.22, reduced ? 80 : 420);
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.latch, { volume: 0.2, rate: 0.52 });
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
        if (beatId === 'edictPile-cue-pages') {
          // 情书特写第二拍：宣纸卡上真画出一团浓墨，配合紧随的草稿引文台词。
          this.showLetterCard('ink');
          audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.14, rate: 1.45 });
        } else {
          this.flashCut(0xf6e3b8, 0.18, reduced ? 80 : 280);
          const mainPile = KUNNING_PAPER_PILES.find((p) => p.kind === 'edict')?.pileAt ?? ([55, 46] as KunningTile);
          const pilePos = this.tilePx(mainPile);
          this.worldRing(pilePos.x, pilePos.y, 0xf0d79a, 118);
          audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.latch, { volume: 0.14, rate: 1.45 });
        }
        break;
      }
      case 'flashback-warm': {
        this.flashbackEdgeGlow(360, 0xffd79a);
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.18, rate: 1.3 });
        break;
      }
      case 'flashback-shatter': {
        // 独立闪回碎散拍：这里就真实收起全屏 CG（不等第 7 句才收），暖金边光散场后回现实。
        this.cg?.hide();
        this.hideLetterCard();
        this.flashCut(0xfff3d6, 0.26, reduced ? 80 : 260);
        this.flashbackEdgeGlow(380, 0xffe6b3);
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.15, rate: 1.5 });
        break;
      }
      case 'clue-closeup': {
        this.spawnClueOverlay();
        break;
      }
      case 'water-murmur': {
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.36, rate: 0.86 });
        break;
      }
      case 'pool-reveal': {
        this.puzzles?.setClueRevealed(true);
        this.puzzles?.setPoolRevealed(true);
        this.poolForceReveal = true;
        if (this.ready) this.updateVision(0, true);
        // 镜头平滑推到前庭莲池看一眼真实水系，再拉回玩家（过去画在画外池心玩家看不到）。
        if (!reduced) this.panCameraRoundTrip(pool.x, pool.y, 1050);
        else this.worldRing(pool.x, pool.y, 0x9fd8ff, 150);
        this.worldRing(pool.x, pool.y, 0x9fd8ff, 170);
        for (const lion of KUNNING_POINTS.lions) {
          const lp = this.tilePx(lion);
          this.worldRing(lp.x, lp.y, 0x9fd8ff, 96);
        }
        break;
      }
      case 'lion-turn': {
        this.puzzles?.setClueRevealed(true);
        this.puzzles?.setPoolRevealed(true);
        // 与 pool-reveal 并行播放时池心已在镜头内，这里补金环与提示音、不抢镜头。
        this.worldRing(pool.x, pool.y, 0xffe0a0, 180);
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.36, rate: 1 });
        break;
      }
      case 'water-converge': {
        this.poolForceReveal = true;
        if (this.ready) this.updateVision(0, true);
        this.puzzles?.forceSettleLionsToState();
        this.puzzles?.playWaterConverge();
        // 4-B 镜头第 1 镜：停在莲池上方 1.35s 看四股水真正入池（下一镜再切内门）。
        this.panCameraTo(pool.x, pool.y - 24, reduced ? 1 : 480);
        this.flashCut(0xfff3d6, 0.16, reduced ? 80 : 300);
        break;
      }
      case 'barrier-shatter': {
        // 4-B 镜头第 2 镜：镜头切到正殿内门，亲眼看心防碎金粉（过去画在 30 格外）。
        this.panCameraTo(inner.x, inner.y + 12, reduced ? 1 : 440);
        this.puzzles?.shatterBarrier({ playSound: false });
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.barrierShatter, { volume: 0.5, rate: 1 });
        this.flashCut(0xfff2cc, 0.3, reduced ? 80 : 280);
        this.worldBurst(inner.x, inner.y - 54, 0xffe2a0, 170, 18);
        break;
      }
      case 'door-open': {
        // 4-B 镜头第 3 镜：镜头留在内门看朱门向内敞开、暖光涌出（openInnerGate 默认自播一次 gateOpen SFX）。
        this.panCameraTo(inner.x, inner.y + 28, reduced ? 1 : 320);
        this.puzzles?.openInnerGate(true, { playSound: true });
        this.worldBurst(inner.x, inner.y + 40, 0xffe2a8, 140, 12);
        const spill = this.add.graphics().setDepth(LAYERS.effects);
        spill.fillStyle(0xffd994, 0.32);
        spill.fillRoundedRect(inner.x - 108, inner.y - 30, 216, 190, 22);
        this.cueArt(spill);
        if (!reduced) this.tweens.add({ targets: spill, alpha: 0.4, duration: 900 });
        break;
      }
      case 'jiangfei-run': {
        this.startJiangfeiRunSequence();
        break;
      }
      case 'jiangfei-freeze': {
        // 她已经跑完停稳面向玩家（绝不边滑步边定身）：只做音乐外的静默顿帧与气质微光收敛。
        this.finishJiangfeiRunLanding();
        audioDirector.stopAllLoops();
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.14, rate: 0.62 });
        if (this.jiangfeiNpcPos) this.worldRing(this.jiangfeiNpcPos.x, this.jiangfeiNpcPos.y - 20, 0xd6ecff, 72);
        break;
      }
      case 'guards-rush': {
        // 6-A 前置护驾：在蒋妃身旁屏幕内可见位置跑出真实太监与金吾卫精灵护阵，不再用画外黑胶囊。
        this.finishJiangfeiRunLanding();
        const base = this.jiangfeiNpcPos ?? center;
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.latch, { volume: 0.44, rate: 1.05 });
        if (!reduced) this.cameras.main.shake(170, 0.003);
        this.spawnRushSquad({ x: base.x, y: base.y }, 760, false);
        break;
      }
      case 'resolve-grip': {
        this.flashCut(0xf6fbff, 0.2, reduced ? 60 : 180);
        this.worldRing(center.x, center.y - 80, 0xdff4ff, 80);
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.heartForm, { volume: 0.2, rate: 1.3 });
        break;
      }
      case 'boss-transform': {
        // 5-C：表现 cue 只跑前置动作分镜，不写任何 `state` 布尔；状态真值由 onDone 收尾幂等提交。
        this.startBossTransformRig();
        break;
      }
      case 'bow-yield': {
        // 垂首行礼（与 spears-down 同组并行）：在偏门两侧哨兵处画金色礼光环。
        for (const gx of [yangxin.x - 2 * this.room.tileSize, yangxin.x + 2 * this.room.tileSize]) {
          this.worldRing(gx, yangxin.y + 10, 0xffe3a3, 92);
        }
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.18, rate: 1.1 });
        break;
      }
      case 'spears-down': {
        // 收枪：金属轻碰声，不再用脚步音冒充。
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.latch, { volume: 0.28, rate: 1.1 });
        this.worldRing(yangxin.x, yangxin.y + 20, 0xffe3a3, 110);
        break;
      }
      case 'gate-open-gold': {
        // puzzles.openYangxinGate 默认 playSound:false，这里统一播一次 gateOpen SFX，消除 0.88/0.95 双叠拍频。
        this.puzzles?.openYangxinGate(true, { playSound: false });
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.gateOpen, { volume: 0.5, rate: 1 });
        if (!reduced) this.panCameraRoundTrip(yangxin.x, yangxin.y + 24, 920);
        const g = this.add.graphics().setDepth(LAYERS.effects);
        g.fillStyle(0xffdf9e, 0.34);
        g.fillRoundedRect(yangxin.x - 84, yangxin.y - 130, 168, 210, 20);
        this.cueArt(g);
        if (!reduced) this.tweens.add({ targets: g, alpha: 0.16, duration: 900 });
        break;
      }
      case 'fade-white': {
        // 放在末句黄字之后的独立尾拍：白场真实渐亮并在屏驻留，不再同帧创建即销毁。
        const rect = this.screenRect(0xffffff, 0);
        rect.setDepth(SCREEN_LAYERS.cut + 8);
        this.cueArt(rect);
        this.tweens.add({
          targets: rect,
          alpha: 0.96,
          duration: reduced ? 120 : 680,
          ease: 'Sine.easeIn',
        });
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.warp, { volume: 0.24, rate: 1.25 });
        break;
      }
      default:
        break;
    }
  }

  // ------------------------------------------------------------------ 镜头辅助（不碰 camera.zoom，符合规则 15）
  private detachScriptCamera(): void {
    this.cameras.main.stopFollow();
    this.scriptCameraDetached = true;
  }

  private returnCameraToPlayer(instant = false): void {
    this.scriptCamTween?.stop();
    this.scriptCamTween = null;
    this.scriptCamPos = null;
    this.scriptCameraDetached = false;
    this.eavesdropCameraStopped = false;
    this.eavesdropCamTarget = null;
    const d = this.player.display;
    if (d) {
      if (instant) this.cameras.main.centerOn(this.player.position.x, this.player.position.y);
      this.cameras.main.startFollow(d, true, 0.12, 0.12);
      this.cameras.main.setDeadzone(180, 270);
    }
  }

  private panCameraTo(x: number, y: number, durationMs: number, onComplete?: () => void): void {
    this.detachScriptCamera();
    this.scriptCamTween?.stop();
    if (!this.scriptCamPos) {
      const cam = this.cameras.main;
      this.scriptCamPos = { x: cam.worldView.x + cam.worldView.width / 2, y: cam.worldView.y + cam.worldView.height / 2 };
    }
    this.scriptCamPos.x = this.cameras.main.worldView.centerX;
    this.scriptCamPos.y = this.cameras.main.worldView.centerY;
    const pos = this.scriptCamPos;
    if (this.reduced || durationMs <= 1) {
      this.cameras.main.centerOn(x, y);
      onComplete?.();
      return;
    }
    this.scriptCamTween = this.tweens.add({
      targets: pos,
      x,
      y,
      duration: durationMs,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        if (this.scriptCameraDetached) this.cameras.main.centerOn(pos.x, pos.y);
      },
      onComplete: () => {
        this.scriptCamTween = null;
        if (this.scriptCameraDetached) onComplete?.();
      },
    });
  }

  /** 去目标看一眼再平滑回到玩家位置（总时长在对应 cue 停留时长内走完）。 */
  private panCameraRoundTrip(x: number, y: number, totalMs: number): void {
    const leg = Math.max(120, Math.floor(totalMs * 0.46));
    this.panCameraTo(x, y, leg, () => {
      const p = this.player.position;
      this.panCameraTo(p.x, p.y, leg, () => {
        this.returnCameraToPlayer(false);
      });
    });
  }

  // ------------------------------------------------------------------ 开场匾额与情书墨团特写
  private spawnOpenEyesPlaque(): void {
    const { designWidth: w, designHeight: h } = getViewportPlan();
    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(SCREEN_LAYERS.cut + 6);
    const bw = 380;
    const bh = 96;
    const cx = w / 2;
    const cy = Math.max(170, h * 0.2);
    const bg = this.add.graphics();
    bg.fillStyle(0x10151f, 0.45);
    bg.fillRoundedRect(cx - bw / 2 - 18, cy - bh / 2 - 12, bw + 36, bh + 24, 24);
    bg.fillStyle(0x7a1f1b, 0.96);
    bg.fillRoundedRect(cx - bw / 2, cy - bh / 2, bw, bh, 14);
    bg.lineStyle(3, 0xe8c47a, 0.95);
    bg.strokeRoundedRect(cx - bw / 2, cy - bh / 2, bw, bh, 14);
    bg.lineStyle(1, 0xe8c47a, 0.55);
    bg.strokeRoundedRect(cx - bw / 2 + 8, cy - bh / 2 + 8, bw - 16, bh - 16, 10);
    bg.fillStyle(0xe8c47a, 0.92);
    bg.fillCircle(cx - bw / 2 + 26, cy, 5);
    bg.fillCircle(cx + bw / 2 - 26, cy, 5);
    const label = this.add.text(cx, cy, '坤宁宫', {
      fontFamily: 'serif',
      fontSize: '52px',
      fontStyle: 'bold',
      color: '#ffe9b3',
      stroke: '#3a120c',
      strokeThickness: 6,
    }).setOrigin(0.5, 0.5);
    c.add([bg, label]);
    c.setAlpha(0);
    this.openEyesOverlay = c;
    this.cueArt(c);
    this.tweens.add({ targets: c, alpha: 1, duration: this.reduced ? 1 : 260 });
    if (!this.reduced) {
      const timer = this.time.delayedCall(900, () => {
        if (this.openEyesOverlay?.scene) {
          this.tweens.add({ targets: this.openEyesOverlay, alpha: 0, duration: 340 });
        }
      });
      this.cueTimers.push(timer);
    }
  }

  /** 情书废稿宣纸特写卡（墨团覆盖版 / 涂黑横划版），放在对话框上方独立区、无立绘遮挡。 */
  private showLetterCard(mode: 'ink' | 'strike'): void {
    if (this.letterCardOverlay && this.letterCardMode === mode) return;
    this.hideLetterCard();
    const { designWidth: w, designHeight: h } = getViewportPlan();
    const pw = Math.min(470, w * 0.7);
    const ph = Math.min(238, h * 0.17);
    const cardBottom = h - 434;
    const top = Math.max(92, cardBottom - ph);
    const c = this.add.container(w / 2, top).setScrollFactor(0).setDepth(LAYERS.cg + 2);
    const paper = this.add.graphics();
    // 纸页阴影与宣纸底
    paper.fillStyle(0x000000, 0.28);
    paper.fillRoundedRect(-pw / 2 + 6, 8, pw, ph, 14);
    paper.fillStyle(0xf0e1c0, 0.98);
    paper.fillRoundedRect(-pw / 2, 0, pw, ph, 14);
    paper.lineStyle(2, 0xbfa070, 0.9);
    paper.strokeRoundedRect(-pw / 2, 0, pw, ph, 14);
    paper.fillStyle(0xe6d3aa, 0.65);
    paper.fillRect(-pw / 2 + 10, 44, pw - 20, 2);
    c.add(paper);

    const tag = this.add.text(-pw / 2 + 22, 14, '未寄出的草稿', {
      fontFamily: 'sans-serif',
      fontSize: '20px',
      color: '#7a5a36',
    });
    c.add(tag);

    // 墨字笔迹线条（横排手写感短划线，模拟行草）
    const strokes = this.add.graphics();
    strokes.lineStyle(4, 0x3a3028, 0.55);
    const lineYs = [86, 118, 150, 180];
    for (let r = 0; r < lineYs.length; r += 1) {
      const y = lineYs[r] ?? 86;
      let x = -pw / 2 + 26;
      while (x < pw / 2 - 40) {
        const seg = 16 + ((Math.abs(x * 7 + r * 13) | 0) % 20);
        strokes.lineBetween(x, y, Math.min(x + seg, pw / 2 - 44), y + ((r + x | 0) % 3) - 1);
        x += seg + 9;
      }
    }
    c.add(strokes);

    if (mode === 'ink') {
      const salutation = this.add.text(-pw / 2 + 26, 50, '爱妃亲启', {
        fontFamily: 'serif',
        fontSize: '30px',
        color: '#2b2119',
      });
      c.add(salutation);
      // 真画一团浓墨（叠椭圆不规则团块 + 飞溅墨点），盖住右半幅字行
      const ink = this.add.graphics();
      ink.fillStyle(0x1b1715, 0.96);
      ink.fillEllipse(40, 122, 190, 108);
      ink.fillEllipse(88, 104, 128, 92);
      ink.fillEllipse(-8, 146, 126, 76);
      ink.fillCircle(146, 152, 14);
      ink.fillCircle(-82, 118, 11);
      ink.fillCircle(132, 72, 8);
      ink.fillCircle(168, 112, 6);
      ink.fillCircle(-60, 170, 7);
      ink.fillStyle(0x4a433d, 0.3);
      ink.fillEllipse(22, 96, 68, 24);
      c.add(ink);
      const verdict = this.add.text(pw / 2 - 24, ph - 14, '太酸，重写！', {
        fontFamily: 'serif',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#b3261e',
      }).setOrigin(1, 1);
      verdict.setRotation(-0.08);
      c.add(verdict);
    } else {
      const head = this.add.text(-pw / 2 + 26, 50, '见字如晤', {
        fontFamily: 'serif',
        fontSize: '30px',
        color: '#2b2119',
      });
      c.add(head);
      // 重笔斜涂抹掉下半幅（真实粗墨斜线交错覆盖）
      const smear = this.add.graphics();
      smear.lineStyle(15, 0x181411, 0.9);
      smear.lineBetween(-pw / 2 + 30, 148, pw / 2 - 34, 104);
      smear.lineBetween(-pw / 2 + 26, 124, pw / 2 - 28, 158);
      smear.lineBetween(-pw / 2 + 40, 172, pw / 2 - 40, 118);
      smear.lineStyle(10, 0x24201c, 0.85);
      smear.lineBetween(-pw / 2 + 46, 108, pw / 2 - 50, 172);
      c.add(smear);
    }
    c.setAlpha(0);
    this.letterCardOverlay = c;
    this.letterCardMode = mode;
    this.cueArt(c);
    this.tweens.add({ targets: c, alpha: 1, duration: this.reduced ? 1 : 180 });
  }

  private hideLetterCard(): void {
    const c = this.letterCardOverlay;
    this.letterCardOverlay = null;
    this.letterCardMode = null;
    if (!c) return;
    this.tweens.killTweensOf(c);
    const idx = this.cueArtifacts.indexOf(c);
    if (idx >= 0) this.cueArtifacts.splice(idx, 1);
    if (c.scene) c.destroy(true);
  }

  // ------------------------------------------------------------------ 手谕独立回看
  private openEdictClueCard(): void {
    if (this.edictCardModal?.open === true) return;
    this.cancelAutoAdvance();
    let srcW = 640;
    let srcH = 800;
    if (this.textures.exists(KUNNING_ASSET_KEYS.clue)) {
      const src = this.textures.get(KUNNING_ASSET_KEYS.clue).getSourceImage() as { width: number; height: number };
      srcW = src.width || 640;
      srcH = src.height || 800;
    }
    this.edictCardModal = openKunningEdictReviewModal(
      this.mvvm,
      KUNNING_ASSET_KEYS.clue,
      srcW,
      srcH,
      {
        onClose: () => {
          this.edictCardModal = null;
          this.syncHud();
        },
      },
    );
    this.edictCardModal.widget.setScrollFactor(0);
    this.syncHud();
  }

  private closeEdictCardModal(): boolean {
    const m = this.edictCardModal;
    if (!m || m.open !== true) return false;
    m.close();
    this.edictCardModal = null;
    this.syncHud();
    return true;
  }

  private updateCueAnimations(dtMs: number): void {
    if (this.disguiseFlickering && !this.reduced && this.time.now >= this.nextFlickerAt) {
      this.nextFlickerAt = this.time.now + 260;
      this.cameras.main.flash(70, 190, 235, 255);
    }
    if (this.bossTransformRig) {
      this.updateBossTransformRig();
    } else if (this.jiangfeiNpc && this.jiangfeiNpcPos) {
      this.jiangfeiNpc.update(dtMs, { x: this.jiangfeiNpcPos.x, y: this.jiangfeiNpcPos.y });
      if (
        !this.jiangfeiRunStaged &&
        this.jiangfeiRunMeet === null &&
        this.activeCueBeats.some((b) => b.includes('jiangfei-run')) &&
        (this.timeline?.cueProgress() ?? 1) >= 0.42
      ) {
        this.advanceJiangfeiRunStageB();
      }
    }
    if (this.eavesdropCameraStopped && this.eavesdropCamTarget && !this.scriptCameraDetached) {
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

  private spawnJiangfeiNpc(initialPos?: MapPoint): KunningJiangfeiBody {
    if (this.jiangfeiNpc) return this.jiangfeiNpc;
    const start = initialPos ?? { x: this.tilePx(KUNNING_POINTS.innerGate).x, y: this.tilePx(KUNNING_POINTS.innerGate).y + 46 };
    this.jiangfeiNpcPos = { x: start.x, y: start.y };
    this.jiangfeiNpc = new KunningJiangfeiBody(this, this.room.size[1] * this.room.tileSize, 'down');
    this.jiangfeiNpc.setVisible(true);
    this.jiangfeiNpc.update(0, this.jiangfeiNpcPos);
    return this.jiangfeiNpc;
  }

  /** 4-B 蒋妃出场第 A 段：在敞开的内门门槛处起步下台阶（镜头此刻正对内门）。 */
  private startJiangfeiRunSequence(): void {
    const inner = this.tilePx(KUNNING_POINTS.innerGate);
    const start = { x: inner.x, y: inner.y + 52 };
    this.jiangfeiRunStaged = false;
    this.jiangfeiRunMeet = null;
    if (this.jiangfeiNpc) {
      this.jiangfeiNpc.destroy();
      this.jiangfeiNpc = null;
      this.jiangfeiNpcPos = null;
    }
    const body = this.spawnJiangfeiNpc(start);
    if (!this.jiangfeiNpcPos) return;
    body.face('down');
    this.panCameraTo(start.x, start.y + 24, this.reduced ? 1 : 320);
    if (this.reduced) {
      this.advanceJiangfeiRunStageB();
      return;
    }
    this.tweens.add({
      targets: this.jiangfeiNpcPos,
      y: start.y + this.room.tileSize * 1.8,
      duration: 560,
      ease: 'Linear',
    });
  }

  /** 第 B 段：镜头剪到玩家与落点同框，蒋妃从停稳点上方 2.2 格小跑入画停到玩家面前（全程在屏内）。 */
  private advanceJiangfeiRunStageB(): void {
    if (this.jiangfeiRunStaged || !this.jiangfeiNpc || !this.jiangfeiNpcPos) return;
    this.jiangfeiRunStaged = true;
    const meet = this.jiangfeiRunMeet ?? this.computeJiangfeiMeetPoint();
    this.jiangfeiRunMeet = meet;
    this.tweens.killTweensOf(this.jiangfeiNpcPos);
    this.jiangfeiNpcPos.x = meet.x;
    this.jiangfeiNpcPos.y = meet.y - this.room.tileSize * 2.2;
    this.jiangfeiNpc.face('down');
    this.panCameraTo((this.player.position.x + meet.x) / 2, (this.player.position.y + meet.y) / 2 - 20, this.reduced ? 1 : 240);
    this.tweens.add({
      targets: this.jiangfeiNpcPos,
      x: meet.x,
      y: meet.y,
      duration: this.reduced ? 1 : 620,
      ease: 'Sine.easeOut',
      onComplete: () => this.faceJiangfeiNpcTowardPlayer(),
    });
  }

  /** 幂等落位：让蒋妃立即停在最终站位并面向玩家（供快进当前拍与定身拍前调用）。 */
  private finishJiangfeiRunLanding(): void {
    if (!this.jiangfeiNpc || !this.jiangfeiNpcPos) return;
    this.tweens.killTweensOf(this.jiangfeiNpcPos);
    const meet = this.jiangfeiRunMeet ?? this.computeJiangfeiMeetPoint();
    this.jiangfeiRunMeet = meet;
    this.jiangfeiRunStaged = true;
    this.jiangfeiNpcPos.x = meet.x;
    this.jiangfeiNpcPos.y = meet.y;
    this.faceJiangfeiNpcTowardPlayer();
  }

  private faceJiangfeiNpcTowardPlayer(): void {
    if (!this.jiangfeiNpc || !this.jiangfeiNpcPos) return;
    const f = facingFromVector(this.player.position.x - this.jiangfeiNpcPos.x, this.player.position.y - this.jiangfeiNpcPos.y, 'down');
    this.jiangfeiNpc.face(f);
    this.jiangfeiNpc.update(0, this.jiangfeiNpcPos);
  }

  /** 选一个离玩家 1.5–2.3 格、可站立的相对格作为对手 NPC 停稳点（优先玩家北侧上方御道）。 */
  private computeJiangfeiMeetPoint(): { x: number; y: number } {
    const tile = this.room.tileSize;
    const p = this.player.position;
    const preferred: ReadonlyArray<readonly [number, number]> = [
      [0, -1.75], [0.9, -1.6], [-0.9, -1.6], [1.5, -0.9], [-1.5, -0.9], [0, 1.7], [1.4, 1.3], [-1.4, 1.3],
    ];
    for (const [ox, oy] of preferred) {
      const col = Math.round(p.x / tile - 0.5 + ox);
      const row = Math.round(p.y / tile - 0.5 + oy);
      const near = nearestStandable(this.room, col, row);
      const pos = tileCenter(this.room, near[0], near[1]);
      const distTiles = distance(pos, p) / tile;
      if (distTiles >= 1.2 && distTiles <= 2.5) return pos;
    }
    return { x: p.x, y: p.y - tile * 1.7 };
  }

  /** 用地图巡逻同款真精灵（金吾卫金甲 / 太监蓝袍）生成护驾小队，绝不画黑胶囊。 */
  private spawnRushSquad(anchor: MapPoint, moveMs: number, fadeOut: boolean): void {
    const tile = this.room.tileSize;
    const mapHeight = this.room.size[1] * tile;
    const offsets: ReadonlyArray<readonly [number, number, 'guard' | 'eunuch']> = fadeOut
      ? [[-1.0, 0.05, 'guard'], [-1.95, -0.2, 'eunuch'], [1.0, -0.2, 'eunuch']]
      : [[-1.15, -0.18, 'eunuch'], [1.15, -0.18, 'eunuch'], [0, -1.12, 'guard']];
    offsets.forEach(([ox, oy, kind], i) => {
      const cast = kind === 'guard' ? KITCHEN_CAST.guard : KITCHEN_CAST.eunuch;
      const texDir = castDir(cast, 'down');
      const key = cast.still[texDir];
      if (!this.textures.exists(key)) return;
      const targetX = anchor.x + ox * tile;
      const targetY = anchor.y + oy * tile;
      const img = this.add
        .image(targetX + ox * 70, targetY - 90, key)
        .setOrigin(0.5, 394 / 400)
        .setScale(castScale(cast, texDir))
        .setAlpha(0)
        .setDepth(characterDepth(targetY, mapHeight) + 2 + i);
      this.cueArt(img);
      this.worldRing(targetX, targetY, kind === 'guard' ? 0xffd98a : 0xd6e8ff, 64);
      this.tweens.add({
        targets: img,
        alpha: 1,
        duration: this.reduced ? 1 : 120,
      });
      this.tweens.add({
        targets: img,
        x: targetX,
        y: targetY,
        duration: this.reduced ? 1 : moveMs,
        delay: this.reduced ? 0 : i * 70,
        ease: 'Cubic.easeOut',
      });
      if (fadeOut && !this.reduced) {
        this.tweens.add({ targets: img, alpha: 0, duration: 240, delay: 460 + i * 50 });
      }
    });
  }

  // ------------------------------------------------------------------ 5-C 变蒋妃前置动作分镜（无旁白纯画面）
  private startBossTransformRig(): void {
    this.destroyBossTransformRig();
    const tile = this.room.tileSize;
    const mapHeight = this.room.size[1] * tile;
    const base = this.computeJiangfeiMeetPoint();
    const npc = new KunningJiangfeiBody(this, mapHeight, 'down');
    npc.setVisible(true);
    const npcPos = { x: base.x, y: base.y };
    npc.update(0, npcPos);

    const npcTileCol = Math.floor(base.x / tile);
    const npcTileRow = Math.floor(base.y / tile);
    const backTile = nearestStandable(this.room, npcTileCol + 1, npcTileRow);
    const back = tileCenter(this.room, backTile[0], backTile[1]);

    const minionStarts = [
      { x: base.x - tile * 1.55, y: base.y - tile * 0.15 },
      { x: base.x + tile * 1.55, y: base.y - tile * 0.15 },
    ];
    const minions: Phaser.GameObjects.Image[] = [];
    (['eunuch', 'guard'] as const).forEach((kind, i) => {
      const cast = kind === 'guard' ? KITCHEN_CAST.guard : KITCHEN_CAST.eunuch;
      const texDir = castDir(cast, 'down');
      const key = cast.still[texDir];
      if (!this.textures.exists(key)) return;
      const ms = minionStarts[i] ?? { x: base.x, y: base.y };
      const img = this.add
        .image(ms.x, ms.y, key)
        .setOrigin(0.5, 394 / 400)
        .setScale(castScale(cast, texDir))
        .setDepth(characterDepth(ms.y, mapHeight));
      this.cueArt(img);
      minions.push(img);
    });

    const halo = this.add.graphics().setDepth(LAYERS.effects + 3);
    this.cueArt(halo);
    const mirror = this.add.graphics().setDepth(LAYERS.effects + 2);
    this.cueArt(mirror);
    const sparks: { g: Phaser.GameObjects.Graphics; x: number; y: number; dx: number; speed: number }[] = [];
    for (let i = 0; i < 36; i += 1) {
      const g = this.add.graphics().setDepth(LAYERS.effects + 4).setBlendMode(Phaser.BlendModes.ADD);
      const gold = i % 3 === 0 ? 0xfff3c4 : i % 3 === 1 ? 0xffe08a : 0xf6c86e;
      g.fillStyle(gold, 1);
      const r = 3.5 + (i % 4);
      g.fillCircle(0, 0, r);
      g.setAlpha(0);
      this.cueArt(g);
      sparks.push({
        g,
        x: base.x + Math.sin(i * 2.3) * (44 + (i % 6) * 24),
        y: base.y - 70 + Math.cos(i * 1.7) * 58,
        dx: Math.sin(i * 3.1) * 38,
        speed: 1,
      });
    }

    this.visualFormOverride = false;
    this.syncPlayerForm();
    this.bossTransformRig = {
      npc,
      npcPos,
      npcBaseX: base.x,
      npcBaseY: base.y,
      minions,
      minionStarts,
      playerFromX: this.player.position.x,
      playerFromY: this.player.position.y,
      backX: back.x,
      backY: back.y,
      sparks,
      halo,
      mirror,
      phasesDone: [],
    };
    // 固定中景机位：玩家、蒋妃与两名随从都在画面中心区域，完整看动作分镜。
    this.panCameraTo((this.player.position.x + base.x) / 2, (this.player.position.y + base.y) / 2 - 30, this.reduced ? 1 : 260);
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.warp, { volume: 0.24, rate: 0.68 });
  }

  private updateBossTransformRig(): void {
    const rig = this.bossTransformRig;
    if (!rig) return;
    const p = this.activeCueBeats.some((b) => b.includes('bossFinish-cue-transform'))
      ? (this.timeline?.cueProgress() ?? 1)
      : 1;
    const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
    const smooth = (t: number): number => t * t * (3 - 2 * t);

    // 阶段 1：踉跄（0–16%）
    if (p < 0.16) {
      rig.npcPos.x = rig.npcBaseX + Math.sin(p * 150) * 7;
      rig.npcPos.y = rig.npcBaseY + Math.sin(p * 110) * 3;
      rig.npc.setAlpha(1);
      rig.npc.update(0, rig.npcPos);
      if (!rig.phasesDone[0]) {
        rig.phasesDone[0] = true;
        this.worldRing(rig.npcBaseX, rig.npcBaseY - 24, 0xd9b36c, 72);
      }
    }

    // 阶段 2：瞬身绕后背刺寒芒（16%–36%，27% 处刀光出鞘后驻留至 ~48% 才淡尽）
    if (p >= 0.16 && p < 0.38) {
      const t = smooth(clamp01((p - 0.16) / 0.09));
      const nx = rig.playerFromX + (rig.backX - rig.playerFromX) * t;
      const ny = rig.playerFromY + (rig.backY - rig.playerFromY) * t;
      const face = facingFromVector(rig.npcBaseX - nx, rig.npcBaseY - ny, 'up');
      this.player.moveTo({ x: nx, y: ny }, face, false, 0);
      this.player.sync();
      rig.npcPos.x = rig.npcBaseX;
      rig.npcPos.y = rig.npcBaseY;
      rig.npc.update(0, rig.npcPos);
      if (p >= 0.27 && !rig.phasesDone[1]) {
        rig.phasesDone[1] = true;
        this.flashCut(0xffffff, 0.78, 180);
        if (!this.reduced) this.cameras.main.shake(190, 0.004);
        const slash = this.add.graphics().setDepth(LAYERS.effects + 6);
        // 斜月形刀光弧（外亮内白双描边，中心弯月高光），覆盖背刺瞬间的斜劈轨迹
        const sx = rig.npcBaseX - 8;
        const sy = rig.npcBaseY - 92;
        slash.lineStyle(26, 0xffe8a8, 0.42);
        slash.beginPath();
        slash.arc(sx, sy + 10, 112, -0.98, 0.42, false);
        slash.strokePath();
        slash.lineStyle(13, 0xffffff, 0.98);
        slash.beginPath();
        slash.arc(sx, sy + 10, 112, -0.98, 0.42, false);
        slash.strokePath();
        slash.lineStyle(4, 0xffffff, 1);
        slash.beginPath();
        slash.arc(sx, sy + 10, 118, -1.05, 0.48, false);
        slash.strokePath();
        this.cueArt(slash);
        this.tweens.add({ targets: slash, alpha: 0, duration: this.reduced ? 120 : 1350, delay: this.reduced ? 0 : 120, ease: 'Sine.easeIn' });
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.backstab, { volume: 0.6, rate: 1.05 });
      }
    }

    // 阶段 3：蒋妃与两名随从快速化作暖金光屑升腾消散（36%–54% 内散尽，不与玩家叠影拖泥带水）
    if (p >= 0.36) {
      const t = smooth(clamp01((p - 0.36) / 0.15));
      rig.npcPos.x = rig.npcBaseX;
      rig.npcPos.y = rig.npcBaseY - t * 34;
      rig.npc.setAlpha(Math.max(0, 1 - t * 1.25));
      rig.npc.update(0, rig.npcPos);
      rig.minions.forEach((m, i) => {
        const start = rig.minionStarts[i];
        if (start) m.y = start.y - t * 44;
        m.setAlpha(Math.max(0, 1 - t * 1.25));
      });
      if (p >= 0.365 && !rig.phasesDone[2]) {
        rig.phasesDone[2] = true;
        for (let i = 0; i < rig.sparks.length; i += 1) {
          const s = rig.sparks[i];
          if (!s) continue;
          s.g.setPosition(s.x, s.y);
          s.g.setAlpha(0.95);
          this.tweens.add({
            targets: s.g,
            x: s.x + s.dx,
            y: s.y - 105 - (i % 5) * 24,
            alpha: 0,
            duration: (this.reduced ? 260 : 1150) + (i % 4) * 150,
            ease: 'Sine.easeOut',
          });
        }
        audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.26, rate: 1.18 });
      }
      if (p >= 0.58 && !rig.phasesDone[25]) {
        rig.phasesDone[25] = true;
        rig.npc.setVisible(false);
        for (const m of rig.minions) m.setVisible(false);
      }
    }

    // 阶段 4：暖白光团裹身、峰值渐变宫装（56%–86%，仅改视觉预览模型，状态在收尾写）
    if (p >= 0.56 && p < 0.88) {
      const t = (p - 0.56) / 0.32;
      const bell = Math.sin(Math.PI * clamp01(t));
      rig.halo.clear();
      rig.halo.fillStyle(0xffe7ad, 0.24 * bell);
      rig.halo.fillCircle(this.player.position.x, this.player.position.y - 88, 136);
      rig.halo.fillStyle(0xfff3cf, 0.38 * bell);
      rig.halo.fillCircle(this.player.position.x, this.player.position.y - 88, 96);
      rig.halo.fillStyle(0xffffff, 0.5 * bell);
      rig.halo.fillCircle(this.player.position.x, this.player.position.y - 88, 62);
      if (p >= 0.67 && !rig.phasesDone[3]) {
        rig.phasesDone[3] = true;
        this.visualFormOverride = true;
        this.syncPlayerForm();
        this.flashCut(0xfff6dc, 0.62, this.reduced ? 100 : 320);
        this.worldBurst(this.player.position.x, this.player.position.y - 80, 0xffe2a0, 150, 14);
        audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.transform, { volume: 0.48, rate: 1.0 });
      }
      // 暖光渐敛时转身面向镜头亮相（不再只给观众看后脑勺）
      if (p >= 0.77 && !rig.phasesDone[33]) {
        rig.phasesDone[33] = true;
        this.player.moveTo(this.player.position, 'down', false, 0);
        this.player.sync();
        this.syncPlayerForm();
        this.jiangfeiBody.face('down');
      }
      if (t > 0.95) rig.halo.clear();
    } else if (p >= 0.88) {
      rig.halo.clear();
    }

    // 阶段 5：地面映出一池温柔金光倒影余韵，随后镜头交还对话。
    if (p >= 0.86 && !rig.phasesDone[4]) {
      rig.phasesDone[4] = true;
      rig.mirror.clear();
      rig.mirror.fillStyle(0xffe3a3, 0.32);
      rig.mirror.fillEllipse(this.player.position.x, this.player.position.y + 8, 170, 44);
      rig.mirror.lineStyle(3, 0xffe8b8, 0.6);
      rig.mirror.strokeEllipse(this.player.position.x, this.player.position.y + 8, 210, 58);
      rig.mirror.setAlpha(1);
      this.tweens.add({ targets: rig.mirror, alpha: 0, duration: this.reduced ? 120 : 640 });
      this.worldRing(this.player.position.x, this.player.position.y, 0xffe3a3, 116);
      audioDirector.playSfxAt(KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.22, rate: 1.36 });
    }
  }

  private completeBossTransformVisual(): void {
    this.destroyBossTransformRig();
    this.visualFormOverride = true;
    this.syncPlayerForm();
    this.player.sync();
    if (this.scriptCameraDetached) this.returnCameraToPlayer(true);
  }

  private destroyBossTransformRig(): void {
    const rig = this.bossTransformRig;
    this.bossTransformRig = null;
    if (!rig) return;
    const removeArt = (obj: Phaser.GameObjects.GameObject): void => {
      const idx = this.cueArtifacts.indexOf(obj);
      if (idx >= 0) this.cueArtifacts.splice(idx, 1);
    };
    removeArt(rig.halo);
    if (rig.halo.scene) rig.halo.destroy();
    removeArt(rig.mirror);
    if (rig.mirror.scene) rig.mirror.destroy();
    for (const m of rig.minions) {
      this.tweens.killTweensOf(m);
      removeArt(m);
      if (m.scene) m.destroy();
    }
    for (const s of rig.sparks) {
      this.tweens.killTweensOf(s.g);
      removeArt(s.g);
      if (s.g.scene) s.g.destroy();
    }
    rig.npc.destroy();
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
      // 不再硬切把玩家压在屏幕最左边缘 x=0：取「玩家位置 + 墙内太监中点」的折中机位并平滑 pan。
      const playerPos = this.player.position;
      const camX = (playerPos.x + (wall.x + tile * 1.85)) / 2;
      const camY = wall.y - tile * 0.16;
      this.eavesdropCamTarget = { x: camX, y: camY };
      this.panCameraTo(camX, camY, this.reduced ? 1 : 480);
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
    const bubbleY = Math.min(spots[0]!.y, spots[1]!.y) - 212;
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
    const footer = this.add.text(0, footerTop + footerH / 2, '背面朱笔：圈旁朱线箭头标示狮口朝向', {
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
    this.destroyBossTransformRig();
    for (const object of this.cueArtifacts) {
      this.tweens.killTweensOf(object);
      if (object.scene) object.destroy(true);
    }
    this.cueArtifacts = [];
    this.letterCardOverlay = null;
    this.letterCardMode = null;
    this.openEyesOverlay = null;
    if (this.jiangfeiNpc) {
      this.jiangfeiNpc.destroy();
      this.jiangfeiNpc = null;
      this.jiangfeiNpcPos = null;
    }
    this.jiangfeiRunMeet = null;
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
    if (this.scriptCameraDetached || this.scriptCamTween) this.returnCameraToPlayer(false);
    this.disguiseFlickering = false;
  }

  // ------------------------------------------------------------------ 剧情触发
  private hardPaused(): boolean {
    return !this.ready
      || this.openingActive
      || this.scriptPlaying
      || this.dialogue !== null
      || this.edictCardModal?.open === true
      || this.warping
      || this.expelling
      || this.pendingBattle !== null
      || this.mapOpen
      || this.menuModal?.open === true
      || this.exitModal?.open === true
      || this.questPanel?.open === true
      || this.endingCard?.open === true
      || (this.mvvm != null && this.mvvm.modal.top !== null);
  }

  private canTriggerStory(): boolean {
    return this.ready
      && !this.openingActive
      && !this.scriptPlaying
      && this.dialogue === null
      && this.edictCardModal?.open !== true
      && this.cg?.currentKey == null
      && !this.warping
      && !this.expelling
      && this.pendingBattle === null
      && !this.mapOpen
      && this.menuModal?.open !== true
      && this.exitModal?.open !== true
      && this.questPanel?.open !== true
      && this.endingCard?.open !== true
      && (this.mvvm == null || this.mvvm.modal.top === null)
      && this.enemies?.busy !== true
      && this.enemies?.underWatch !== true;
  }

  /** 场景唯一引导真值：HUD objective、任务 active 行与自动追踪箭头全部从这里派生，不可能再文字与箭头反向。 */
  private guidePlan(): KunningGuidePlan {
    return kunningGuidePlan({
      state: { ...this.state, aligned: areKunningLionsAligned(this.state.lions) },
      disguised: this.enemies?.disguised === true,
      disguiseTile: this.recommendedDisguiseTile(),
    });
  }

  /** 推荐借行头位置：优先偏门外近处可背刺的太监巡逻点（10 秒伪装内步行可达），找不到再退回 `edict.eunuch`。 */
  private recommendedDisguiseTile(): KunningTile {
    const nearGatePatrol = KUNNING_PATROLS.find((p) => p.id === 'yangxin.eunuch');
    if (nearGatePatrol && nearGatePatrol.path.length > 0) {
      const mid = nearGatePatrol.path[Math.floor(nearGatePatrol.path.length / 2)]!;
      const standable = nearestStandable(this.room, mid[0], mid[1]);
      return [standable[0], standable[1]];
    }
    const fallback = nearestStandable(this.room, 54, 36);
    return [fallback[0], fallback[1]];
  }

  /** 顺序软门控（仿慈宁宫 forwardBlock）：runtime 段、不写进度 flag、离开触发圈后重新武装。 */
  private trySequenceBlock(kind: 'innerBeforeGate' | 'eavesdropBeforeBreakout' | 'eavesdropBeforeBarrier'): void {
    if (!this.sequenceBlockArmed) return;
    if (this.canTriggerStory()) {
      const started = this.startCustomDialogue(KUNNING_SEQUENCE_HINTS[kind]);
      if (started) this.sequenceBlockArmed = false;
    }
  }

  private flushStoryTriggers(_forceInteract = false): void {
    if (!this.canTriggerStory()) return;
    const state = this.state;
    const feet = this.player.position;
    const tile = this.room.tileSize;
    const aligned = areKunningLionsAligned(state.lions);

    // 5-C 补播兜底（含 bossDefeated=true 但 jiangfeiForm=false 的旧档/中途强退档）：自动续播变身收尾，不卡 form。
    if (state.bossDefeated && !state.jiangfeiForm && !state.completed && !this.bossFinishStarted) {
      this.startBossFinishSequence();
      return;
    }

    // 4-B 自动演出：必须在莲池/内门区域、且四狮转向全部落位后才触发（快按半途不冻狮；南门读档不原地强拉 Boss）。
    const innerCenter = this.tilePx(KUNNING_POINTS.innerGate);
    const nearSolvedArea = distance(feet, this.tilePx(KUNNING_POINTS.frontPoolCenter)) <= 10.5 * tile
      || distance(feet, innerCenter) <= 7 * tile;
    if (aligned && !state.bossDefeated && !state.jiangfeiForm && !state.completed && !state.fountainSolvedSeen) {
      const settled = this.puzzles?.lionsSettled !== false;
      if (nearSolvedArea && settled) {
        if (this.solvedDetectedAt === 0) this.solvedDetectedAt = this.time.now;
        if (this.time.now - this.solvedDetectedAt >= (this.reduced ? 60 : 420)) {
          this.startFountainSolvedSequence();
          return;
        }
      } else {
        this.solvedDetectedAt = 0;
      }
    } else {
      this.solvedDetectedAt = 0;
    }

    // 正殿内门（顺序拦截 / 2-B 心防 / 主动再战 Boss）
    const innerDist = distance(feet, innerCenter);
    const eaves = this.tilePx(KUNNING_POINTS.eavesdrop);
    const eavesDist = distance(feet, eaves);
    if (
      innerDist > (2.3 + 1.4) * tile &&
      eavesDist > (EAVESDROP_REACH_TILES + 1.4) * tile
    ) {
      this.sequenceBlockArmed = true;
    }
    if (innerDist <= 2.3 * tile) {
      if (aligned) {
        if (!state.bossDefeated && !state.jiangfeiForm && !state.completed) {
          // 4-B 已播过且 Boss 未胜：不自动拉战（Boss 战败返场不再死循环），由底部「挑战蒋妃」主动进战。
          return;
        }
      } else if (!state.barrierSeen) {
        if (!state.breakoutSeen && !state.gateInterrogated) {
          this.trySequenceBlock('innerBeforeGate');
          return;
        }
        this.startScript('barrier', () => {
          state.barrierSeen = true;
          this.commitStateNow();
          this.syncHud();
        });
        return;
      } else if (this.time.now >= this.barrierNoticeAt) {
        this.barrierNoticeAt = this.time.now + 4000;
        this.notify(BARRIER_REPEAT_NOTICE);
        // 光膜波纹/震动由心防移动拦截的 550ms 冷却负责，这里只给 4s 轻提示。
      }
    }

    // 3-A 西墙偷听：需先经历偏门突围并撞过心防 barrierSeen（防直接跳过 1/2 幕导致认知断层）
    if (!state.eavesdropSeen) {
      if (eavesDist <= EAVESDROP_REACH_TILES * tile) {
        if (!state.barrierSeen) {
          this.trySequenceBlock(
            !state.breakoutSeen && !state.gateInterrogated ? 'eavesdropBeforeBreakout' : 'eavesdropBeforeBarrier',
          );
          return;
        }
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
      // 离开门岗圈后重置被拒到访闩：下次重新到访再播一次，但站在原地绝不按计时循环播。
      if (gateDist > (GATE_REACH_TILES + 1.5) * tile) this.lastEdictRejectedAt = -1;
    }
    if (gateDist <= GATE_REACH_TILES * tile && !state.completed) {
      if (!state.jiangfeiForm && this.enemies?.disguised !== true && state.edictClue) {
        if (this.tryEdictRejected(false)) return;
      }
      this.triggerYangxinGate(false);
    }
  }

  private startFountainSolvedSequence(): void {
    if (this.fountainSolvedStarted || this.state.fountainSolvedSeen) return;
    this.fountainSolvedStarted = true;
    const started = this.startScript('fountainSolved', () => {
      // 自然过完与任意位置跳过共用收尾（fountainSolvedSeen 已在开播前持久化）。
      this.state.fountainSolvedSeen = true;
      this.state.lionIntroSeen = true;
      this.commitStateNow();
      this.requestBattle({ mode: 'boss' });
    });
    if (!started) {
      this.fountainSolvedStarted = false;
      return;
    }
    // 先持久化「4-B 已开演」：中途退标题/杀进程再回来也不会在南门重播 4-B 或自动强拉 Boss，而由目标指引去内门主动挑战。
    this.state.fountainSolvedSeen = true;
    this.commitStateNow();
  }

  private startBossFinishSequence(): void {
    if (this.bossFinishStarted) return;
    this.bossFinishStarted = true;
    // 5-C 舞台放在前庭御桥北段、临时揭开莲池雾气（呼应「池畔变装」，避免在南门白雾砖地上变身）；
    // finishDialogue 统一收尾会把 poolForceReveal 归位并恢复雾态。
    if (!this.preview || this.state.jiangfeiForm !== true) {
      const stageTile = nearestStandable(this.room, 32, 40);
      const stagePos = tileCenter(this.room, stageTile[0], stageTile[1]);
      if (distance(this.player.position, stagePos) > 2 * this.room.tileSize) {
        this.player.moveTo(stagePos, 'down', false, 0);
        this.player.sync();
        this.cameras.main.centerOn(stagePos.x, stagePos.y - 20);
      }
    }
    this.poolForceReveal = true;
    this.updateVision(0, true);
    const started = this.startScript('bossFinish', () => {
      this.state.bossDefeated = true;
      this.state.jiangfeiForm = true;
      this.state.hasWitnessedTransformation = true;
      this.state.fountainSolvedSeen = true;
      this.bossFinishStarted = false;
      this.commitStateNow();
      saveProgress('kunning.explore', { preview: this.preview });
      this.syncPlayerForm();
      this.syncHud();
    });
    if (!started) this.bossFinishStarted = false;
  }

  private applyDisguiseBurstState(): void {
    if (this.disguiseBurstApplied) return;
    this.disguiseBurstApplied = true;
    this.disguiseFlickering = false;
    this.enemies?.restoreDisguise();
    this.syncPlayerForm();
  }

  private triggerYangxinGate(forceInteract: boolean): void {
    const state = this.state;
    const tile = this.room.tileSize;
    const gateDist = distance(this.player.position, this.tilePx(KUNNING_POINTS.yangxinGate));
    if (gateDist > GATE_REACH_TILES * tile) {
      if (forceInteract) this.notify(KUNNING_NOTICES.gateWarn);
      return;
    }
    if (state.completed) {
      if (forceInteract) this.notify(KUNNING_NOTICES.yangxinNextChapterPending);
      return;
    }
    if (state.jiangfeiForm === true) {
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
          // 状态型破伪装：跳过第 1–5 句（绕过 disguise-burst 表现拍）也必须真正解除伪装。
          this.applyDisguiseBurstState();
          this.commitStateNow();
          this.requestBattle({ mode: 'gate' });
        });
        return;
      }
      // 二次伪装不再「走近瞬进战」：只有玩家主动按交互才突围；自动靠近仅给一次轻提示。
      if (forceInteract && !this.pendingBattle) {
        this.requestBattle({ mode: 'gate' });
      } else if (this.gateUnmaskedArmed && !forceInteract) {
        this.gateUnmaskedArmed = false;
        this.notify(KUNNING_NOTICES.gateBreakoutManual);
      }
      return;
    }
    if (this.tryEdictRejected(forceInteract)) return;
    if (this.gateUnmaskedArmed || forceInteract) {
      this.gateUnmaskedArmed = false;
      this.startScript('gateUnmasked', () => {
        // 未伪装靠近一次后目标仍指「先借行头」，文案与蓝箭头不冲突。
        this.gateUnmaskedArmed = false;
      });
    }
  }

  /**
   * 「带着无玺废谕去门岗被拒」：带 `edictClue` 且未伪装/未变身/未击败蒋妃时每次到访偏门自动播一次，
   * 之后站在门口绝不按计时循环重播（修复每 15 秒连播 9 次）；手动按交互在 45s 冷却后可主动重看。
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
      forceInteract,
    });
    if (!ready) {
      // 冷却期内主动按交互也不连弹对话，只给一行短提示。
      if (
        forceInteract
        && inRange
        && this.enemies?.disguised !== true
        && !state.jiangfeiForm
        && !state.bossDefeated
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

  private completeGatePass(): void {
    const state = this.state;
    completeKunningGate(state);
    state.bossDefeated = true;
    state.jiangfeiForm = true;
    state.hasWitnessedTransformation = true;
    state.fountainSolvedSeen = true;
    this.puzzles?.openYangxinGate(false);
    this.commitStateNow();
    // 同步门扇视觉、门格碰撞与视野（修复通关点「继续探索」偏门碰撞仍是 # 空气墙/跳过时门扇不开）。
    this.refreshRoom();
    this.fog?.rebuild();
    this.updateVision(0, true);
    this.puzzles?.syncDoorsFromState();
    saveProgress('kunning.done', { preview: this.preview });
    this.gatePassArmed = false;
    this.syncPlayerForm();
    this.syncHud();
    this.cameras.main.flash(220, 255, 252, 242);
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
      onReturnCining: () => {
        this.endingCard = null;
        this.leaveToCiningNow();
      },
    });
    this.endingCard.widget.setScrollFactor(0);
  }

  private readWastePile(): void {
    if (this.scriptPlaying || this.dialogue) return;
    // 拿到手谕后：主堆按钮变成「查看手谕」，随时重看四圈图样。
    if (this.state.edictClue) {
      this.openEdictClueCard();
      return;
    }
    if (!this.state.eavesdropSeen) {
      // 未偷听也允许按交互，给明确下一步提示（不再按钮灰「交互」按了零反应）。
      this.notify(KUNNING_NOTICES.needEavesdropFirst);
      return;
    }
    this.startScript('edictPile', () => {
      this.startScript('clueFound', () => {
        const sawClueLine = this.scriptLog.some((e) => e.id === 'clueFound');
        this.state.edictClue = true;
        this.commitStateNow();
        this.puzzles?.setClueRevealed(true);
        if (!sawClueLine) {
          // 极端情况在 clueFound 第一拍就跳过：仍把图样卡打开给玩家看一眼，绝不只给标志不给图。
          this.openEdictClueCard();
        } else {
          this.notify(KUNNING_NOTICES.clueFound);
        }
        this.syncQuests();
        this.syncHud();
      });
    });
  }

  private readPaperDraft(pile: KunningPaperPileDef): void {
    if (this.scriptPlaying || this.dialogue) return;
    const index = pile.draftIndex ?? 0;
    const lines = KUNNING_DRAFT_DIALOGUES[index] ?? KUNNING_DRAFT_DIALOGUES[0]!;
    const firstTime = !this.state.draftsRead.includes(pile.id);
    if (firstTime) {
      this.state.draftsRead.push(pile.id);
      this.commitStateNow();
    }
    this.startCustomDialogue(lines, () => {
      if (firstTime) {
        const count = this.state.draftsRead.length;
        this.notify(`看完一份旧草稿（${count}/5）。`);
      }
    });
  }

  private triggerEavesdropInteract(): void {
    if (this.state.eavesdropSeen || this.scriptPlaying) return;
    if (!this.state.barrierSeen) {
      this.trySequenceBlock(
        !this.state.breakoutSeen && !this.state.gateInterrogated ? 'eavesdropBeforeBreakout' : 'eavesdropBeforeBarrier',
      );
      return;
    }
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
      this.flashSneakHint('只有贴着砖墙才能潜行');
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
    // 2-B 心防（未对齐）拦截：水平光膜只钳 y 不推 x，玩家贴在门槛前 36px 处顺滑横走、零振荡；
    // 波纹/震屏反馈放在 550ms 冷却内，绝不每帧重开 shake。
    if (!areKunningLionsAligned(this.state.lions) && !this.state.completed) {
      const gate = this.tilePx(KUNNING_POINTS.innerGate);
      const membraneY = 23 * this.room.tileSize;
      const bounce = resolveKunningBarrierStep(from, next, membraneY, gate.x, 2.6 * this.room.tileSize, KUNNING_BARRIER_GAP_PX);
      next = bounce.position;
      if (bounce.blocked) {
        if (this.time.now >= this.barrierBounceFeedbackAt) {
          this.barrierBounceFeedbackAt = this.time.now + 550;
          this.puzzles?.playBarrierBounce();
        }
        if (this.time.now >= this.barrierNoticeAt) {
          this.barrierNoticeAt = this.time.now + 2500;
          this.notify(this.state.barrierSeen ? BARRIER_REPEAT_NOTICE : KUNNING_NOTICES.barrierShort);
        }
      }
    }
    // 通关后继续探索：养心殿尚未实现（row 17 是死墙），拦住玩家继续往门后钻并明确提示「待续」。
    if (this.state.completed) {
      const gate = this.tilePx(KUNNING_POINTS.yangxinGate);
      const stopY = 19 * this.room.tileSize + 22;
      if (Math.abs(next.x - gate.x) <= 1.6 * this.room.tileSize && next.y < stopY) {
        next = { x: next.x, y: Math.max(from.y, stopY) };
        if (this.time.now >= this.barrierNoticeAt) {
          this.barrierNoticeAt = this.time.now + 3200;
          this.notify(KUNNING_NOTICES.yangxinNextChapterPending);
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
    if (this.poolForceReveal) {
      for (const key of this.innerRevealKeys) tiles.add(key);
    }
    if (this.eavesdropRevealKeys.length > 0) {
      for (const key of this.eavesdropRevealKeys) {
        tiles.add(key);
        this.explored.add(key);
      }
    }
    // 环境光擦亮圆（ambientTiles）同时进 `visible`：杜绝「地面已被环境光照亮、宝箱却因不在 visible 而隐形，转身才冒出」。
    const nextVisible = new Set<string>(tiles);
    for (const key of ambientTiles) nextVisible.add(key);
    let visibleChanged = nextVisible.size !== this.visible.size;
    if (!visibleChanged) {
      for (const key of nextVisible) {
        if (!this.visible.has(key)) {
          visibleChanged = true;
          break;
        }
      }
    }
    this.visible.clear();
    let added = false;
    for (const key of nextVisible) {
      this.visible.add(key);
      if (!this.explored.has(key)) {
        this.explored.add(key);
        added = true;
      }
    }
    // 池心矩形只记入 explored（地图记忆），不再整片塞进 visible 造成墙檐浮在雾上。
    if (inCore || this.poolForceReveal) {
      for (const key of this.poolCoreKeys) {
        if (!this.explored.has(key)) {
          this.explored.add(key);
          added = true;
        }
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
    const feet = this.player.position;
    const tile = this.room.tileSize;
    // 6 个纸堆一一对应 KUNNING_PAPER_PILES（1 主手谕堆 + 5 废稿彩蛋堆）：
    // 判定与金圈统一以纸堆本体 `pileAt` 为准，并查 `hasLineOfSight` 防隔墙翻纸；各圈互不重迭。
    let best: { action: { label: string; at: MapPoint; run: () => void; priority?: number }; dist: number } | null = null;
    for (const pile of KUNNING_PAPER_PILES) {
      const at = this.tilePx(pile.pileAt);
      const dist = distance(feet, at);
      if (dist > PAPER_PILE_REACH_TILES * tile) continue;
      if (!hasLineOfSight(this.room, feet, at)) continue;
      if (pile.kind === 'edict') {
        const action = this.state.edictClue
          ? { label: KUNNING_ACTIONS.viewEdict, at, priority: 20, run: (): void => this.openEdictClueCard() }
          : { label: KUNNING_ACTIONS.readMainEdict, at, priority: 20, run: (): void => this.readWastePile() };
        if (!best || dist < best.dist) best = { action, dist };
      } else {
        const read = this.state.draftsRead.includes(pile.id);
        const action = {
          label: read ? KUNNING_ACTIONS.reReadDraft : KUNNING_ACTIONS.readDraft,
          at,
          priority: 30,
          run: (): void => this.readPaperDraft(pile),
        };
        if (!best || dist < best.dist) best = { action, dist };
      }
    }
    return best?.action ?? null;
  }

  private innerGateAction(): { readonly label: string; readonly at: MapPoint; readonly run: () => void } | null {
    if (!this.room || !this.player) return null;
    const center = this.tilePx(KUNNING_POINTS.innerGate);
    if (distance(this.player.position, center) > 2.4 * this.room.tileSize) return null;
    const readyForBoss = areKunningLionsAligned(this.state.lions)
      && !this.state.bossDefeated && !this.state.jiangfeiForm && !this.state.completed;
    return {
      label: readyForBoss ? KUNNING_ACTIONS.retryBoss : KUNNING_ACTIONS.enterInnerGate,
      at: center,
      run: () => {
        if (this.scriptPlaying || this.dialogue) return;
        if (readyForBoss) {
          if (!this.state.fountainSolvedSeen) this.startFountainSolvedSequence();
          else this.requestBattle({ mode: 'boss' });
          return;
        }
        if (!areKunningLionsAligned(this.state.lions)) {
          if (!this.state.barrierSeen) {
            if (!this.state.breakoutSeen && !this.state.gateInterrogated) {
              this.sequenceBlockArmed = true;
              this.trySequenceBlock('innerBeforeGate');
              return;
            }
            this.startScript('barrier', () => {
              this.state.barrierSeen = true;
              this.commitStateNow();
              this.syncHud();
            });
            return;
          }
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
      label: this.state.completed ? KUNNING_ACTIONS.viewExit : KUNNING_ACTIONS.approachYangxin,
      at: gate,
      run: () => {
        if (this.state.completed) {
          this.notify(KUNNING_NOTICES.yangxinNextChapterPending);
          return;
        }
        this.triggerYangxinGate(true);
      },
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
    if (!this.ready || this.warping || this.expelling || this.pendingBattle !== null || this.scriptPlaying) return;
    // 正式流程加二次确认，彻底防键盘余波/误点把玩家一秒送回慈宁宫（预览直达便于验收往返）。
    if (this.preview) {
      this.leaveToCiningNow();
      return;
    }
    if (this.leaveModal?.open === true) return;
    this.cancelAutoAdvance();
    this.look.reset();
    this.leaveModal = openKunningLeaveConfirm(this.mvvm, {
      onConfirm: () => {
        this.leaveModal = null;
        this.leaveToCiningNow();
      },
      onClose: () => {
        this.leaveModal = null;
        this.syncHud();
      },
    });
    this.leaveModal.widget.setScrollFactor(0);
    this.syncHud();
  }

  private leaveModal: ModalHandle | null = null;

  private leaveToCiningNow(): void {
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
    // 对话/分镜/菜单时不仅变暗还要隐藏摇杆：防止立绘下摆渐隐透出摇杆金刻度圈。
    this.setJoystickVisible(!blocked);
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
      // 金圈套在目标本体（纸堆/门/狮）位置，并提到立物与角色之上，不再被石狮身挡住。
      this.highlightRing.setPosition(action.at.x, action.at.y).setDepth(LAYERS.effects + 2).setVisible(true);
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
    const plan = this.guidePlan();
    const rows: QuestView[] = [
      // active 行永远放第一位：`plan.questId` / `plan.objective` / `plan.targetPoint` 与 HUD 顶部文字同真值。
      {
        id: plan.questId as QuestView['id'],
        title: plan.questTitle,
        detail: plan.objective,
        status: 'active',
        target: pt(plan.targetPoint),
        targetLabel: plan.targetLabel,
      },
    ];
    const done = (id: string, title: string, detail: string): QuestView => ({
      id: id as QuestView['id'],
      title,
      detail,
      status: 'done',
      target: null,
      targetLabel: null,
    });
    if (s.breakoutSeen || s.gateInterrogated) {
      rows.push(done('q.kunning.done.borrow', '借行头与偏门突围', '已在偏门摸清门禁规矩，夺得一条退路。'));
    }
    if (s.barrierSeen) {
      rows.push(done('q.kunning.done.barrier', '正殿内门心防', '内门有心防拦路，寻常法器破不开。'));
    }
    if (s.eavesdropSeen) {
      rows.push(done('q.kunning.done.eavesdrop', '西墙偷听', '墙内谈到了手谕与东边废谕堆。'));
    }
    if (s.edictClue) {
      rows.push(done('q.kunning.done.edict', '废谕手谕', '已找到背面朱笔图样（回东墙主纸堆按「查看手谕」可随时重看）。'));
    }
    if (areKunningLionsAligned(s.lions)) {
      rows.push(done('q.kunning.done.fountain', '四狮引水入池', '四尊石狮朝向正确，引泉水流已汇入莲池。'));
    }
    if (s.jiangfeiForm) {
      rows.push(done('q.kunning.done.form', '以蒋妃样貌脱身', '取得蒋妃的稳态样貌，可骗过养心殿门禁。'));
    }
    if (s.completed) {
      rows.push(done('q.kunning.done.gate', '通过养心殿偏门', '坤宁宫已探索完成；养心殿尚未开放，可继续回走或返回慈宁宫。'));
    }
    return rows;
  }

  private canOpenQuests(): boolean {
    return this.ready && !this.warping && !this.expelling && this.pendingBattle === null
      && !this.openingActive && !this.scriptPlaying && this.dialogue === null && this.cg?.currentKey == null
      && this.edictCardModal?.open !== true
      && !this.mapOpen && this.menuModal?.open !== true && this.exitModal?.open !== true
      && this.questPanel?.open !== true && this.enemies?.busy !== true
      && (this.mvvm == null || this.mvvm.modal.top === null);
  }

  private syncQuests(): void {
    const views = this.state ? this.kunningQuestViews() : [];
    this.questViews = views;
    const autoId = views.find((row) => row.status === 'active')?.id ?? null;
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
      dialogueBoxVisible: this.dialogueBoxVisible,
      cinematicShot: this.cinematicShot,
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
    if (this.closeEdictCardModal()) {
      event.preventDefault();
      return;
    }
    if (this.mvvm.modal.top !== null || this.menuModal?.open === true) return;
    if (this.timeline?.isCueStep) {
      event.preventDefault();
      this.fastForwardCueStep();
      return;
    }
    if (this.hardPaused()) return;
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
    if (this.closeEdictCardModal()) {
      event.preventDefault();
      return;
    }
    if (this.mapOpen) {
      event.preventDefault();
      this.closeMap();
      return;
    }
    if (this.dialogue || this.timeline?.isCueStep) {
      if (this.mvvm.modal.top !== null || this.menuModal?.open === true) return;
      event.preventDefault();
      this.advanceDialogue();
      return;
    }
    // 非对话态不再让 Enter/Space 触发场景交互（根治推进对话余波的 Enter 把玩家误送回慈宁宫）。
    event.preventDefault();
  }

  private onScenePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.mapOpen || this.mvvm.modal.top !== null || this.edictCardModal?.open === true) return;
    if (isPointerOnUiControl(this, pointer) || this.joystick?.containsPointer(pointer) === true) return;
    if (this.timeline?.isCueStep) {
      this.fastForwardCueStep();
      return;
    }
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
    if (this.closeEdictCardModal()) return true;
    if (this.leaveModal?.open === true) {
      this.leaveModal.close();
      return true;
    }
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
      cutscene: this.openingActive || this.cinematicShot.value,
      card: false,
      // 通关「继续探索」后仍允许手动存档（对齐慈宁宫 ended:false）。
      ended: false,
      modalOpen: this.menuModal?.open === true || this.mapOpen,
    });
  }

  private openMenu(): void {
    if (this.mapOpen) this.closeMap();
    if (this.menuModal?.open === true || this.questPanel?.open === true) return;
    if (!this.ready || this.warping || this.expelling || this.pendingBattle !== null) return;
    // 对话/演出中不打开菜单：防止提前 commit 半成品状态或吞掉阅读/自动推进计时。
    if (this.openingActive || this.scriptPlaying || this.dialogue !== null) return;
    this.look.reset();
    this.reading.cancel();
    this.cancelAutoAdvance();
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
      objective: this.objective.value || this.guidePlan().objective,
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
    this.edictCardModal?.close('scene');
    this.edictCardModal = null;
    this.leaveModal?.close('scene');
    this.leaveModal = null;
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
      'fountainSolvedSeen',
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
    this.puzzles?.forceSettleLionsToState();
    this.puzzles?.syncDoorsFromState();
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
      : this.dialogue || this.scriptPlaying ? 'dialogue'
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
      guideKey: this.guidePlan().key,
      segmentBeatCount: this.activeSegment?.beats.length ?? 0,
      lastScriptSkipped: this.lastFinishedScriptSkipped,
      scriptPlaying: this.scriptPlaying,
      cinematicShot: this.cinematicShot.value,
      dialogueBoxVisible: this.dialogueBoxVisible.value,
      edictCardOpen: this.edictCardModal?.open === true,
      letterCardMode: this.letterCardMode,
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
            if (this.dialogue || this.timeline?.isCueStep) this.advanceDialogue();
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
