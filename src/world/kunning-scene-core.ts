import Phaser from 'phaser';
import { ref } from '@phaser-mvvm/core';
import type { ModalHandle } from '@phaser-mvvm/phaser';
import {
  CH01_KITCHEN_ASSET_KEYS,
  KITCHEN_CAST,
  KUNNING_ASSET_KEYS,
  castDir,
  castScale,
} from '../assets/keys';
import { KunningJiangfeiBody } from '../actors/kunning-jiangfei';
import { audioDirector } from '../audio/audio-director';
import { typeVoiceForSpeaker } from '../audio/type-voice';
import { enterModule } from '../app/director';
import { settings, textSpeedFactor } from '../app/settings';
import type { ControlSettings } from '../app/settings';
import { getViewportPlan } from '../app/viewport';
import { SCENE_KEYS } from '../app/scene-keys';
import { saveProgress } from '../app/progress';
import { tryAdoptRunState } from '../app/run-store';
import { canStartSneak } from '../map/core/cover';
import { facingFromVector } from '../map/core/collision';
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
import {
  kunningGuidePlan,
  kunningInteriorUnlocked,
  type KunningGuidePlan,
} from '../map/core/kunning-guide-plan';
import { resolveKunningBarrierStep, KUNNING_BARRIER_GAP_PX } from '../map/core/kunning-barrier';
import type { Facing, FootBox, MapPoint, RoomDef } from '../map/types';
import {
  KUNNING_PAPER_PILES,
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
import { captureExploreEntryAnchor } from '../world/explore-entry-anchor';
import type { KunningBattleRequest, KunningContext, KunningNormalBattleRequest } from '../world/kunning-context';
import { shouldTriggerKunningEdictRejected } from '../world/kunning-script-cues';
import {
  buildLinesOnlySteps,
  KunningBeatTimeline,
  kunningCueTiming,
  type KunningTimelineDirective,
} from '../world/kunning-beat-timeline';
import {
  JIANGFEI_DOOR_STEP_OFFSET,
  JIANGFEI_WALK_START_DELAY_MS,
  jiangfeiWalkDurationForHold,
  pickJiangfeiMeetPoint,
  planJiangfeiWalk,
  sampleJiangfeiWalk,
  type JiangfeiWalkPlan,
} from '../world/kunning-jiangfei-walk';
import {
  KUNNING_ACTIONS,
  KUNNING_CUES,
  KUNNING_NOTICES,
  KUNNING_SCRIPT,
  KUNNING_DRAFT_DIALOGUES,
  KUNNING_PREGATE_DEFLECT_LINES,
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
import { normalizeRunState, type RunStateV1 } from '../rpg/run-state';
import {
  KUNNING_MAP_TEXTURE_KEY,
  kunningAreaMapDrawSpec,
  kunningMapSignature,
  type KunningMapView,
} from '../ui/kunning-map';
import { KitchenLook } from '../ui/kitchen-look';
import { openKitchenExitConfirm } from '../ui/kitchen-modals';
import { isPointerOnUiControl } from '../ui/ui-pointer-guard';
import type { QuestView } from '../story/quests';
import { openKunningEndingCard } from '../ui/kunning-ending-card';
import { openKunningEdictReviewModal } from '../ui/kunning-edict-modal';
import { LAYERS, SCREEN_LAYERS, characterDepth } from '../render/layers';
import { saveKunningSlot } from '../app/save/kunning-save';
import { resolvePlayerRestore } from '../app/save/restore-plan';
import type { SaveModule, SaveSlotId } from '../app/save/schema';
import type { SaveWriteResult } from '../app/save/save-store';
import {
  DIALOGUE_TYPE_MS,
  dialogueLayout,
  speakerLabelForLine,
  speakerToneForLine,
  type DialogueLine,
} from '../story/dialogue';
import { DialoguePlayer, type DialogueEvent } from '../story/dialogue-player';
import { portraitForSpeaker } from '../story/portraits';
import { CgOverlay } from '../ui/cg-overlay';
import { ExploreScene } from '../explore/explore-scene';
import {
  EXPLORE_SAVE_DEBOUNCE_MS,
  REENTRY_GRACE_MS,
  type ExploreEnemyHudView,
  type ExploreMovementSample,
  type ExploreSaveSlotPayload,
  type PickedExploreAction,
} from '../explore/scene-types';
import {
  ScriptCamera,
  createScriptCamera,
  flashCut as cueFlashCut,
  screenRect as cueScreenRect,
  tilePx as cueTilePx,
  worldBurst as cueWorldBurst,
  worldRing as cueWorldRing,
} from '../explore/cues';
import {
  CH01_KUNNING_GATE_BATTLE_ID,
  CH01_KUNNING_BOSS_BATTLE_ID,
  CH01_KUNNING_BATTLE_ID,
} from '../battle/data/kunning-battle';
import { kunningEncounterSourceKey } from '../battle/data/kunning-encounter';
import {
  MAP_ENCOUNTER_MAP_IDS,
  resolveMapEncounterSeed,
  settleMapEncounterSeed,
} from '../battle/core/encounter-seed';

/**
 * 第一章第四节 · 坤宁宫宫苑探索场景（`ch01-kunning`）。
 *
 * 通用生命周期/输入/移动/视野/对话面板/HUD/菜单/地图/存读档/战斗转场/驱逐/调试钩子
 * 已迁入 `src/explore/explore-scene.ts` 的 `ExploreScene`；本文件只保留坤宁宫专属：
 * 六幕剧情与门岗补段（`KUNNING_SCRIPT`）的触发、演出 cue、战斗接线、世界模块
 * （宫苑 / 巡逻敌人 / 四狮莲池机关 / 宝箱）、存档状态与 DEV 验收快照。
 */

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

const ACTION_REACH = 232;
const GATE_REACH_TILES = 2.4;
const EAVESDROP_REACH_TILES = 2.2;
const PAPER_PILE_REACH_TILES = 1.85;
const GATE_RETREAT_SAFE_TILE: KunningTile = [32, 68];
const CINING_RETURN_REACH_TILES = 1.5;
const SNEAK_HINT_MS = 2400;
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

function normalizeKunningPreviewPhase(raw: string | null | undefined): KunningPreviewPhase {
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

/** 莲池核心区边界：从分区表 `poolCore` 派生，不写死坐标。 */
function kunningPoolCoreBounds(): { minCol: number; minRow: number; maxCol: number; maxRow: number } {
  const rect = KUNNING_ZONES.find((zone) => zone.id === 'poolCore')?.rect ?? [24, 36, 40, 52];
  return { minCol: rect[0], minRow: rect[1], maxCol: rect[2], maxRow: rect[3] };
}

export abstract class KunningSceneCore extends ExploreScene<
  KunningState,
  KunningContext,
  KunningBattleLaunchPayload,
  KunningBattleRequest,
  KunningReturnData
> {
  // ------------------------------------------------------------------ 坤宁宫专属入口标记
  private resumeExplore = false;
  private fromYangxin = false;

  // ------------------------------------------------------------------ 坤宁宫世界模块
  private jiangfeiBody!: KunningJiangfeiBody;
  private enemies: KunningEnemies | null = null;
  private puzzles: KunningPuzzles | null = null;
  private chests: KunningChests | null = null;
  private garden: KunningGarden | null = null;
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
  private activeScriptId: KunningScriptId | null = null;
  private activeSegment: KunningScriptSegment | null = null;
  private timeline: KunningBeatTimeline | null = null;
  private scriptPlaying = false;
  private currentLineOffset = 0;
  private keepClueCardDuringScript = false;
  private lastFinishedScriptSkipped = false;
  private bossFinishStarted = false;
  private fountainSolvedStarted = false;
  private barrierBounceFeedbackAt = 0;
  private disguiseBurstApplied = false;
  private scriptFrame = false;
  private visualFormOverride: boolean | null = null;
  private letterCardOverlay: Phaser.GameObjects.Container | null = null;
  private letterCardMode: 'ink' | 'strike' | null = null;
  private openEyesOverlay: Phaser.GameObjects.Container | null = null;
  private activeCueBeats: readonly string[] = [];
  private jiangfeiRunStaged = false;
  /** 4-B 蒋妃从内门走到落点的连续步行动线（执行期；到达/跳过/清理时置空）。 */
  private jiangfeiWalk: JiangfeiWalkPlan | null = null;
  /** 步行动线已播放时长（ms；含门口起步停顿）。 */
  private jiangfeiWalkElapsed = 0;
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
  private scriptCamera: ScriptCamera | null = null;
  private jiangfeiRunMeet: { x: number; y: number } | null = null;
  private scriptLog: ScriptLogEntry[] = [];
  private cueLog: CueLogEntry[] = [];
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
  /** 门禁前正殿内门的第一句「推不开就走」内心是否已播（仅运行时，不写档）。 */
  private preGateDeflectShown = false;
  /** 已听过 1-B 后再空手靠近偏门的轻提示冷却。 */
  private gateRevisitNoticeAt = 0;
  private edictRejectCount = 0;
  private endingCard: ModalHandle | null = null;
  private deferAfterEntry: (() => void) | null = null;
  private lastBattleReturn: { readonly victory: boolean; readonly cleared: readonly string[]; readonly battleId: string | null } | null = null;

  // ------------------------------------------------------------------ 对话 / CG（面板与历史由基类持有）
  private cg: CgOverlay | null = null;
  protected readonly dialogueBoxVisible = ref(false);
  protected readonly cinematicShot = ref(false);

  // ------------------------------------------------------------------ 输入
  protected override readonly look = new KitchenLook();

  constructor() {
    super(SCENE_KEYS.ch01Kunning);
  }

  // ------------------------------------------------------------------ ExploreScene 钩子：配置

  protected override get mapId(): string {
    return 'kunning';
  }

  protected override get saveModule(): SaveModule {
    return 'ch01Kunning';
  }

  protected override get locationLabel(): string {
    return '坤宁宫';
  }

  protected override get debugGlobalName(): string {
    return '__avmKunning';
  }

  protected override get defaultObjective(): string {
    return '';
  }

  protected override get playerFoot(): FootBox {
    return KITCHEN_PLAYER_FOOT;
  }

  protected override get controlRegionName(): string {
    return 'kunning-controls';
  }

  protected override get enemyHud(): ExploreEnemyHudView | null {
    return this.enemies;
  }

  private get scriptCameraDetached(): boolean {
    return this.scriptCamera?.isDetached === true;
  }

  // ------------------------------------------------------------------ ExploreScene 钩子：状态与房间

  /** 本次进入可恢复的周目快照：战斗返场优先，其次通用 carry。 */
  private returnCarryRun(): RunStateV1 | null {
    const carry = this.returnData?.carry ?? (isRecord(this.carry) ? this.carry : null);
    if (!isRecord(carry)) return null;
    const run = carry.run;
    // 走白名单规整而不是 `version` 类型断言：缺 inventory/party 的脏 carry 不能原样写进 FieldBag
    // （预览路径 `bag.write(carryRun)` 不经过 adoptRunState 的 normalize）。
    return isRecord(run) ? normalizeRunState(run) : null;
  }

  protected override initMapState(): void {
    const carryRun = this.returnCarryRun();
    if (carryRun) {
      if (this.preview) {
        this.bag.write(carryRun);
      } else {
        const adopted = tryAdoptRunState(carryRun, { preview: false });
        if (!adopted.ok) console.warn(`[ch01-kunning] 返场周目写入失败（${adopted.reason}），沿用已落盘周目`);
      }
    }
    /**
     * 有 `carry.run` 时以该 run 为准：返场 carry 里的 `maps.kunning` 可能是进战前的旧快照，
     * 再 adoptKunningCarry 会把 Boss 胜利（bossDefeated）与固定奖励等已提交状态覆盖回去。
     * 只有确实没有 carry.run 的旧调用方才回落到 carry 快照。
     */
    const carriedState =
      !carryRun && this.returnData?.carry ? this.bag.adoptKunningCarry(this.returnData.carry) : null;
    this.state = carriedState ?? this.bag.kunning();
    if (this.preview) this.applyPreviewConvenience();
    if ((this.restore !== null || this.returnData !== null) && !this.state.openingSeen) {
      this.state.openingSeen = true;
      this.bag.saveKunning(this.state);
    }
  }

  protected override createRoom(): RoomDef {
    return kunningRoom({
      innerOpen: areKunningLionsAligned(this.state.lions),
      yangxinOpen: this.state.completed === true,
    });
  }

  protected override prepareFogMemory(): void {
    this.fogRevision = 0;
    this.poolForceReveal = false;
    this.visionMemoPoolMode = '';
    this.eavesdropRevealKeys = [];
    this.innerRevealKeys = [];
    this.poolCoreBounds = kunningPoolCoreBounds();
    const { minCol, minRow, maxCol, maxRow } = this.poolCoreBounds;
    this.poolCoreKeys = [];
    for (let row = minRow; row <= maxRow; row += 1) {
      for (let col = minCol; col <= maxCol; col += 1) {
        this.poolCoreKeys.push(tileKey(col, row));
      }
    }
    for (let row = 17; row <= 30; row += 1) {
      for (let col = 26; col <= 38; col += 1) {
        this.innerRevealKeys.push(tileKey(col, row));
      }
    }
    if (this.freshEntry || this.preview || this.restore !== null) clearFogMemory('ch01.kunning');
    const memory = fogMemoryFor('ch01.kunning');
    this.explored = memory.tiles;
    if (this.preview) this.explored.clear();
    for (const key of this.state.explored) this.explored.add(key);
    this.visible = new Set<string>();
  }

  protected override clearPreviewFogMemory(): void {
    if (this.preview) clearFogMemory('ch01.kunning');
  }

  protected override setExploredInState(): void {
    this.state = setKunningExplored(this.state, this.explored);
  }

  protected override persistState(): boolean {
    return this.bag.saveKunning(this.state);
  }

  protected override saveExploreCheckpoint(): void {
    saveProgress(this.state.completed ? 'kunning.done' : 'kunning.explore', { preview: this.preview });
  }

  // ------------------------------------------------------------------ ExploreScene 钩子：入口 / 预览

  protected override readReturnPayload(data: unknown): KunningReturnData | null {
    return readKunningReturnPayload(data);
  }

  protected override readCarry(value: unknown): unknown | null {
    if (!isRecord(value)) return null;
    return value.run === undefined || (isRecord(value.run) && typeof value.run.version === 'number')
      ? value
      : null;
  }

  protected override readEntryFlags(data: unknown): void {
    this.fromYangxin = isRecord(data) && data.fromYangxin === true;
    if (isRecord(data) && data.resume === 'explore') this.resumeExplore = true;
  }

  protected override hasAltEntry(): boolean {
    return this.resumeExplore || this.fromYangxin;
  }

  protected override normalizePreviewPhase(raw: string | null | undefined): string {
    return normalizeKunningPreviewPhase(raw);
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

  protected override spawnTile(): readonly [number, number] {
    if (this.preview) {
      const spot = this.previewSpot ?? PREVIEW_PHASE_SPOT[this.previewPhase as KunningPreviewPhase];
      if (spot) {
        const tile = this.resolvePreviewSpot(spot);
        return this.nearestStandable(tile[0], tile[1]);
      }
    }
    return this.room.spawn.at;
  }

  protected override resolvePreviewSpot(spot: string): KunningTile {
    const named = PREVIEW_SPOT_TILES[spot];
    if (named) return named;
    const lionMatch = /^lion([0-3])$/.exec(spot);
    if (lionMatch) return KUNNING_POINTS.lions[Number(lionMatch[1])] ?? KUNNING_POINTS.frontPoolCenter;
    const raw = /^(\d+)\s*,\s*(\d+)$/.exec(spot);
    if (raw) {
      return this.nearestStandable(Math.floor(Number(raw[1])), Math.floor(Number(raw[2])));
    }
    const point: unknown = KUNNING_POINTS[spot as keyof typeof KUNNING_POINTS];
    if (Array.isArray(point) && point.length === 2 && typeof point[0] === 'number' && typeof point[1] === 'number') {
      return [point[0], point[1]];
    }
    return KUNNING_POINTS.spawn;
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
      this.applyBattleReturn(this.returnData);
      this.enemies?.resumeAfterReturn(REENTRY_GRACE_MS);
      facing = player.facing;
    } else if (this.fromYangxin) {
      const [x, y] = KUNNING_POINTS.yangxinGate;
      const pos = this.tilePx(this.nearestStandable(x, y + 2));
      facing = 'down';
      player.moveTo(pos, facing, false, 0);
      this.cameras.main.centerOn(pos.x, pos.y);
    } else if (this.preview && this.previewSpot) {
      const tile = this.resolvePreviewSpot(this.previewSpot);
      const pos = tileCenter(this.room, tile[0], tile[1]);
      player.moveTo(pos, this.room.spawn.facing, false, 0);
      this.cameras.main.centerOn(pos.x, pos.y);
      facing = this.room.spawn.facing;
    } else if (this.preview && !normalizeKunningPreviewPhase(this.previewPhase).startsWith('explore')) {
      const defaultSpot = PREVIEW_PHASE_SPOT[this.previewPhase as KunningPreviewPhase];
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
    // 遭遇 seed 结算：胜利清 pending（下一场分配新 serial），战败保留（重打同 seed）。
    this.settleEncounterSeed(victory);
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
          const near = this.nearestStandable(tile.col, tile.row);
          pos = tileCenter(this.room, near[0], near[1]);
        } else {
          pos = tileCenter(this.room, fallbackTile[0], fallbackTile[1]);
        }
      }
    } else {
      const near = this.nearestStandable(fallbackTile[0], fallbackTile[1]);
      pos = tileCenter(this.room, near[0], near[1]);
    }
    const facing = facingFromVector(Math.cos(heading), Math.sin(heading), 'up');
    player.moveTo(pos, facing, false, 0);
    this.headingRad = heading;
    this.cameras.main.centerOn(pos.x, pos.y);
  }

  // ------------------------------------------------------------------ ExploreScene 钩子：世界模块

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

  protected override createWorldModules(): void {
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
    this.createJiangfeiBody();
    this.cg = new CgOverlay(this, this.reduced);
    this.scriptCamera = createScriptCamera({
      scene: this,
      getPlayer: () => this.player,
      reduced: () => this.reduced,
      onReturn: () => {
        this.eavesdropCameraStopped = false;
        this.eavesdropCamTarget = null;
      },
    });
  }

  protected override onExploreReady(): void {
    this.installKunningInput();
    this.installKunningDebugHook();
    this.syncPlayerForm();
    const openingEntry = this.decideOpeningEntry();
    if (openingEntry === 'play') this.startOpening();
    const defer = this.deferAfterEntry;
    this.deferAfterEntry = null;
    defer?.();
  }

  // ------------------------------------------------------------------ 帧循环（剧本帧沿用基类 opening 分支）

  override update(_time: number, delta: number): void {
    if (this.ctx && this.ready) {
      // 对话/开幕/CG/菜单等冻结帧里下方提前 return，因此警觉条、追踪蓝箭头与金圈必须在公共段每帧收敛。
      if (this.dialogue !== null || this.openingActive || this.cg?.currentKey != null || this.hardPaused()) {
        this.highlightRing?.setVisible(false);
        this.questMarkers?.hide();
        this.alertBar?.hide();
        // 冻结帧里（如门禁对话打开中）仍推进蒋妃形态让路的跪姿与漫画气泡（邮件 uid=297）。
        this.enemies?.updateYieldPresentation(Math.min(100, Math.max(0, delta)));
      }
      this.updateCueAnimations(Math.min(100, Math.max(0, delta)));
      this.setJoystickVisible(!(this.hardPaused() || this.enemies?.busy === true));
      if (!this.scriptPlaying && this.state?.jiangfeiForm === true && this.sneak) this.applySneak(false);
    }
    this.scriptFrame = this.scriptPlaying;
    super.update(_time, delta);
    this.scriptFrame = false;
  }

  protected override objectiveForFrame(): string {
    return this.storyHiddenObjective() || this.scriptPlaying || this.dialogue !== null || this.cg?.currentKey != null
      ? ''
      : this.guidePlan().objective;
  }

  protected override updateOpening(dtMs: number): void {
    this.updateDialogueFrame(dtMs);
    this.jiangfeiBody?.update(0, this.player.position);
  }

  protected override updateActorModules(delta: number): void {
    if ((this.visualFormOverride ?? this.state.jiangfeiForm) === true) {
      this.jiangfeiBody?.update(Math.min(delta, 100), this.player.position);
      if (!this.running && this.ready) this.jiangfeiBody?.face(this.player.facing);
    } else {
      this.jiangfeiBody?.update(0, this.player.position);
    }
    this.enemies?.setPosture(this.sneak ? 0.55 : this.running ? 1.35 : 1);
    this.enemies?.update(delta);
  }

  protected override updateWorldModules(delta: number): void {
    this.puzzles?.update(delta);
    this.chests?.update();
    this.garden?.update(delta);
  }

  protected override flushGuideTriggers(): void {
    this.flushStoryTriggers();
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
   * 自然播完与任意位置跳过都走 `finishKunningScript` 共用 `onDone` 幂等收尾。
   */
  private startScript(id: KunningScriptId, onDone?: () => void): boolean {
    if (!this.ready && id !== 'opening') return false;
    if (this.scriptPlaying || this.dialogue !== null) return false;
    const segment = KUNNING_SCRIPT[id];
    this.activeScriptId = id;
    this.activeSegment = segment;
    this.timeline = new KunningBeatTimeline(segment, { reduced: this.reduced });
    this.scriptPlaying = true;
    this.openingActive = true;
    this.currentLineOffset = 0;
    this.keepClueCardDuringScript = id === 'clueFound';
    this.activeCueBeats = [];
    this.jiangfeiRunStaged = false;
    this.jiangfeiWalk = null;
    this.jiangfeiWalkElapsed = 0;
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
    this.openingActive = true;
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
        this.finishKunningScript(false);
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

  protected override handleDialogueEvents(events: readonly DialogueEvent[]): void {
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
          this.recordKunningHistory({ ...event, index: globalIndex });
        } else {
          this.recordKunningHistory({ ...event, index: this.currentLineOffset + event.index });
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
          this.finishKunningScript(false);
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

  private recordKunningHistory(event: DialogueEvent & { type: 'line' }): void {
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

  protected override advanceDialogue(): void {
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

  private finishKunningScript(skipped = false): void {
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
    this.openingActive = false;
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
      this.refreshKunningRoom();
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
    this.finishKunningScript(true);
  }

  // ------------------------------------------------------------------ 演出 cue（薄委托到共享 cues）
  private cueArt<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.cueArtifacts.push(object);
    return object;
  }

  private flashCut(color: number, alpha: number, ms: number, hold = false): void {
    const runId = this.lifecycle.runId;
    cueFlashCut(this, {
      color,
      alpha,
      ms,
      hold,
      reduced: this.reduced,
      ...(hold ? { onCreated: (rect: Phaser.GameObjects.Rectangle) => { this.cueArt(rect); } } : {}),
      isAlive: () => this.lifecycle.isLive(runId),
    });
  }

  private worldBurst(x: number, y: number, color: number, radius = 90, count = 8): void {
    const runId = this.lifecycle.runId;
    cueWorldBurst(this, {
      x,
      y,
      color,
      radius,
      count,
      reduced: this.reduced,
      isAlive: () => this.lifecycle.isLive(runId),
    });
  }

  private worldRing(x: number, y: number, color: number, radius: number): void {
    cueWorldRing(this, {
      x,
      y,
      color,
      radius,
      reduced: this.reduced,
      onCreated: (ring) => { this.cueArt(ring); },
    });
  }

  private tilePx(tile: KunningTile): MapPoint {
    return cueTilePx(this.room, tile);
  }

  // ------------------------------------------------------------------ 镜头（薄委托到共享 ScriptCamera）
  private returnCameraToPlayer(instant = false): void {
    this.scriptCamera?.returnCameraToPlayer(instant);
  }

  private panCameraTo(x: number, y: number, durationMs: number, onComplete?: () => void): void {
    this.scriptCamera?.panCameraTo(x, y, durationMs, onComplete);
  }

  private panCameraRoundTrip(x: number, y: number, totalMs: number): void {
    this.scriptCamera?.panCameraRoundTrip(x, y, totalMs);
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
        const rect = cueScreenRect(this, { color: 0xffffff, alpha: 0, depth: SCREEN_LAYERS.cut + 8 });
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
    // 1-C「身上微光闪烁」只落在太监替身本体的柔光上；对话冻结时也要逐帧推进。
    // 绝不能用 cameras.main.flash 闪整屏——那会在整个盘问对话期间反复刷白，玩家看到的就是疯狂闪烁。
    this.enemies?.setDisguiseFlicker(this.disguiseFlickering && !this.reduced, dtMs);
    if (this.bossTransformRig) {
      this.updateBossTransformRig();
    } else if (this.jiangfeiNpc && this.jiangfeiNpcPos) {
      if (this.jiangfeiWalk && !this.jiangfeiRunStaged) {
        // 4-B 蒋妃连续步行：从内门门口一路走到玩家面前的落点（逐帧沿可走折线推进，绝不瞬移）。
        this.updateJiangfeiWalk(dtMs);
      } else {
        this.jiangfeiNpc.update(dtMs, { x: this.jiangfeiNpcPos.x, y: this.jiangfeiNpcPos.y });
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

  /**
   * 4-B 蒋妃出场：从正殿内门门口（`KUNNING_POINTS.innerGate` 格中心南移 52px 的门口台阶，贴着门槛外沿）
   * 连续地一路走到 `computeJiangfeiMeetPoint()` 落点，到达后停稳面向玩家。全程无瞬移、无中途切镜：
   * - 动线由纯逻辑 `planJiangfeiWalk()` 按真实碰撞格 BFS + 全脚盒采样拉直，保证不穿墙/池/立物；
   * - 时长取自 `KUNNING_CUE_TIMING[jiangfeiRun].holdMs`（减去起步停顿与拍尾余量），
   *   保证 `jiangfeiRun` 拍内必走完，`jiangfei-freeze` / 台词拍不会半路把角色瞬移落位；
   * - 拍头先切镜对门（瞬时，她在门口就入画）并停顿 300ms，再逐帧跟拍蒋妃并逐渐拉成「玩家 + 落点」同框
   *   （沿用 `panCameraTo`）；
   * - reduced-motion 口径：不播连续走位，直接在落点就位面向玩家（无 tween / 无中途闪现）。
   */
  private startJiangfeiRunSequence(): void {
    const timing = kunningCueTiming(KUNNING_CUES.jiangfeiRun);
    this.jiangfeiRunStaged = false;
    this.jiangfeiRunMeet = null;
    this.jiangfeiWalk = null;
    this.jiangfeiWalkElapsed = 0;
    if (this.jiangfeiNpc) {
      this.jiangfeiNpc.destroy();
      this.jiangfeiNpc = null;
      this.jiangfeiNpcPos = null;
    }
    const meet = this.computeJiangfeiMeetPoint();
    this.jiangfeiRunMeet = meet;
    const startTile = KUNNING_POINTS.innerGate;
    const startCenter = tileCenter(this.room, startTile[0], startTile[1]);
    // 门口台阶点（门槛外沿 52px，depth 高于宫门框 → 拍头对门时不会被门挡没；旧 A 段同款起点）。
    const doorStep = { x: startCenter.x, y: startCenter.y + JIANGFEI_DOOR_STEP_OFFSET };
    if (this.reduced) {
      const body = this.spawnJiangfeiNpc(meet);
      body.face('down');
      this.finishJiangfeiRunLanding();
      const frame = this.jiangfeiRunEndFrame(meet);
      this.panCameraTo(frame.x, frame.y, 1);
      return;
    }
    const plan = planJiangfeiWalk(this.room, {
      fromTile: startTile,
      from: doorStep,
      to: meet,
      foot: KITCHEN_PLAYER_FOOT,
      durationMs: jiangfeiWalkDurationForHold(timing.holdMs),
      startDelayMs: JIANGFEI_WALK_START_DELAY_MS,
    });
    const start = plan?.points[0] ?? (canStandAt(this.room, doorStep, KITCHEN_PLAYER_FOOT) ? doorStep : startCenter);
    const body = this.spawnJiangfeiNpc(start);
    if (!this.jiangfeiNpcPos) return;
    this.tweens.killTweensOf(this.jiangfeiNpcPos);
    body.face('down');
    // 拍头先切镜对门（瞬时，避免上一句台词回正到玩家的机位让她在屏外站半秒），
    // 在门口停顿 `JIANGFEI_WALK_START_DELAY_MS` 后起步；随后逐帧跟拍把玩家与落点一起收进画面。
    this.panCameraTo(start.x, start.y + 24, 1);
    if (!plan || plan.length <= 0.0001) {
      // 理论兜底（门未开 / 落点不可站导致无可走路径）：直接落位，绝不产生两段位移。
      this.finishJiangfeiRunLanding();
      const frame = this.jiangfeiRunEndFrame(meet);
      this.panCameraTo(frame.x, frame.y, 0);
      return;
    }
    this.jiangfeiWalk = plan;
    this.jiangfeiWalkElapsed = 0;
  }

  /** 逐帧推进 4-B 蒋妃步行：按动线采样脚底坐标、交给 `KunningJiangfeiBody` 算步态/朝向、镜头跟拍。 */
  private updateJiangfeiWalk(dtMs: number): void {
    const plan = this.jiangfeiWalk;
    if (!plan || this.jiangfeiRunStaged || !this.jiangfeiNpc || !this.jiangfeiNpcPos) return;
    const prevX = this.jiangfeiNpcPos.x;
    const prevY = this.jiangfeiNpcPos.y;
    this.jiangfeiWalkElapsed += dtMs;
    const sample = sampleJiangfeiWalk(plan, this.jiangfeiWalkElapsed);
    this.jiangfeiNpcPos.x = sample.x;
    this.jiangfeiNpcPos.y = sample.y;
    const moved = Math.hypot(sample.x - prevX, sample.y - prevY) > 0.0001;
    if (moved) {
      // dtMs > 0 时 body 按位移更新朝向（八方向行走素材）并按累计路程推进 18 帧步态。
      this.jiangfeiNpc.update(dtMs, this.jiangfeiNpcPos);
      this.applyJiangfeiWalkCamera(plan, sample.progress);
    } else if (sample.arrived) {
      this.jiangfeiNpc.update(0, this.jiangfeiNpcPos);
    }
    if (sample.arrived) {
      this.finishJiangfeiRunLanding();
      this.applyJiangfeiWalkCamera(plan, 1);
    }
  }

  /** 4-B 步行跟拍：门口定格 → 跟住蒋妃 → 尾段平滑拉到「玩家 + 落点」同框（始终让她完整在屏内）。 */
  private applyJiangfeiWalkCamera(plan: JiangfeiWalkPlan, progress: number): void {
    const jf = this.jiangfeiNpcPos;
    const meet = this.jiangfeiRunMeet;
    if (!jf || !meet) return;
    const start = plan.points[0] ?? { x: jf.x, y: jf.y };
    const doorFrame = { x: start.x, y: start.y + 24 };
    const followFrame = { x: jf.x, y: jf.y - 140 };
    const endFrame = this.jiangfeiRunEndFrame(meet);
    const smooth = (edge0: number, edge1: number, value: number): number => {
      const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
      return t * t * (3 - 2 * t);
    };
    const intro = smooth(0, 0.12, progress);
    const outro = smooth(0.72, 0.96, progress);
    const followX = doorFrame.x + (followFrame.x - doorFrame.x) * intro;
    const followY = doorFrame.y + (followFrame.y - doorFrame.y) * intro;
    const x = followX + (endFrame.x - followX) * outro;
    const y = followY + (endFrame.y - followY) * outro;
    this.panCameraTo(x, y, 0);
  }

  /** 4-B 落点同框机位：玩家与蒋妃落点的中点（略上抬），沿用旧第 B 段构图。 */
  private jiangfeiRunEndFrame(meet: MapPoint): { x: number; y: number } {
    return {
      x: (this.player.position.x + meet.x) / 2,
      y: (this.player.position.y + meet.y) / 2 - 20,
    };
  }

  /**
   * 幂等落位：让蒋妃立即停在最终站位并面向玩家（供自然到达、快进当前拍、跳过与定身拍前调用）。
   * 会清掉步行动线与挂在她坐标上的残留 tween；多次调用结果一致（不残留任何补间）。
   */
  private finishJiangfeiRunLanding(): void {
    if (!this.jiangfeiNpc || !this.jiangfeiNpcPos) return;
    this.tweens.killTweensOf(this.jiangfeiNpcPos);
    const meet = this.jiangfeiRunMeet ?? this.computeJiangfeiMeetPoint();
    this.jiangfeiRunMeet = meet;
    this.jiangfeiRunStaged = true;
    this.jiangfeiWalk = null;
    this.jiangfeiWalkElapsed = 0;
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

  /** 选一个离玩家 1.2–2.5 格、可站立的相对格作为蒋妃停稳点（口径在 `pickJiangfeiMeetPoint()`，与测试同源）。 */
  private computeJiangfeiMeetPoint(): { x: number; y: number } {
    return pickJiangfeiMeetPoint(this.room, this.player.position, KITCHEN_PLAYER_FOOT);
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
    const backTile = this.nearestStandable( npcTileCol + 1, npcTileRow);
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
      if (this.jiangfeiNpcPos) this.tweens.killTweensOf(this.jiangfeiNpcPos);
      this.jiangfeiNpc.destroy();
      this.jiangfeiNpc = null;
      this.jiangfeiNpcPos = null;
    }
    this.jiangfeiWalk = null;
    this.jiangfeiWalkElapsed = 0;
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
    if (this.scriptCameraDetached) this.returnCameraToPlayer(false);
    this.disguiseFlickering = false;
  }

  // ------------------------------------------------------------------ 剧情触发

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
    });
  }

  /**
   * 宫内剧情是否已对主角开放：门禁先行（守卫在 1-C 说出放行规则 / 2-A 撤退回想之后），
   * 旧档只要已有任何宫内剧情进度即视为已解锁。见 `kunningInteriorUnlocked()`。
   */
  private isInteriorUnlocked(): boolean {
    return this.state ? kunningInteriorUnlocked(this.state) : false;
  }

  /**
   * 门禁前走到正殿内门：周全还不感兴趣（只想着养心殿），不播 2-B 心防段、不写任何进度。
   * 首次给一句「推不开就走」的内心，之后进 4 秒冷却的轻提示。
   */
  private deflectPreGateInnerGate(): void {
    if (this.dialogue || this.scriptPlaying) return;
    if (!this.preGateDeflectShown) {
      const started = this.startCustomDialogue(KUNNING_PREGATE_DEFLECT_LINES);
      if (started) {
        this.preGateDeflectShown = true;
        this.barrierNoticeAt = this.time.now + 4000;
      }
      return;
    }
    if (this.time.now >= this.barrierNoticeAt) {
      this.barrierNoticeAt = this.time.now + 4000;
      this.notify(KUNNING_NOTICES.preGateInnerGate);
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
    if (
      this.isInteriorUnlocked() &&
      aligned &&
      !state.bossDefeated &&
      !state.jiangfeiForm &&
      !state.completed &&
      !state.fountainSolvedSeen
    ) {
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

    // 正殿内门（2-B 心防 / 主动再战 Boss）：任何顺序走到这里都直接播 2-B，不再有顺序拦截。
    const innerDist = distance(feet, innerCenter);
    const eaves = this.tilePx(KUNNING_POINTS.eavesdrop);
    const eavesDist = distance(feet, eaves);
    if (innerDist <= 2.3 * tile) {
      if (aligned) {
        if (!state.bossDefeated && !state.jiangfeiForm && !state.completed) {
          // 4-B 已播过且 Boss 未胜：不自动拉战（Boss 战败返场不再死循环），由底部「挑战蒋妃」主动进战。
          return;
        }
      } else if (!this.isInteriorUnlocked()) {
        // 门禁先行：还没在偏门听过守卫说放行规则，正殿内门只是「推不开」——不感兴趣、直接走。
        this.deflectPreGateInnerGate();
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
        // 光膜波纹/震动由心防移动拦截的 550ms 冷却负责，这里只给 4s 轻提示。
      }
    }

    // 3-A 西宫墙外巷：靠近墙根自动听见太监闲话（无按键、无前置；已拿手谕后才首次听到则不播）。
    if (this.isInteriorUnlocked() && !state.eavesdropSeen && !state.edictClue) {
      if (eavesDist <= EAVESDROP_REACH_TILES * tile) {
        this.startScript('eavesdrop', () => {
          state.eavesdropSeen = true;
          this.commitStateNow();
          this.syncHud();
        });
        return;
      }
    }

    // 4-A 前庭莲池 (edictClue && !lionIntroSeen && !aligned)
    if (
      this.isInteriorUnlocked() &&
      state.edictClue &&
      !state.lionIntroSeen &&
      !aligned &&
      this.puzzles?.nearPool(feet) === true
    ) {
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
      const stageTile = this.nearestStandable( 32, 40);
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
      if (forceInteract) this.enterYangxin();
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
      // 已听过 1-B 门岗拦路：空手再回来不重播整段对话（HUD 已切到借行头 / 或门禁后另有指引），只给一句轻提示。
      if (state.gateWarned) {
        if (forceInteract || this.time.now >= this.gateRevisitNoticeAt) {
          this.gateRevisitNoticeAt = this.time.now + 4000;
          this.notify(KUNNING_NOTICES.gateWarnRevisit);
        }
        return;
      }
      this.startScript('gateUnmasked', () => {
        // 玩家已亲眼见过门岗拦路：HUD 引导这时才从「去偏门看看」切到「弄一身行头」。
        this.gateUnmaskedArmed = false;
        state.gateWarned = true;
        this.commitStateNow();
        this.syncHud();
      });
    }
  }

  /**
   * 「带着无玺废谕去门岗被拒」：带 `edictClue` 且未伪装/未变身/未击败蒋妃时只在第一次到访时播一次
   * （`state.edictRejectedSeen` 落盘，之后不再重播，也不占 `gateInterrogated`）。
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
      rejectedSeen: state.edictRejectedSeen === true,
    });
    if (!ready) {
      // 已播过时主动按交互只给一行短提示。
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
    this.edictRejectCount += 1;
    this.gateUnmaskedArmed = false;
    state.edictRejectedSeen = true;
    this.commitStateNow();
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
    // 同步门扇视觉、门格碰撞与视野（修复通关点「继续探索」偏门碰撞仍是 # 空气墙/跳过时门扇不开）。
    this.refreshKunningRoom();
    this.fog?.rebuild();
    this.updateVision(0, true);
    this.puzzles?.syncDoorsFromState();
    this.gatePassArmed = false;
    this.syncPlayerForm();
    this.syncHud();
    this.cameras.main.flash(220, 255, 252, 242);
    if (this.preview) this.openEndingCard();
    else this.enterYangxin();
  }

  private enterYangxin(): void {
    if (this.preview) {
      this.openEndingCard();
      return;
    }
    if (!this.ready || this.warping || this.expelling || !this.state.completed || !this.commitStateNow()) return;
    saveProgress('kunning.done', { preview: this.preview });
    this.expelling = true;
    this.look.reset();
    this.syncHud();
    const runId = this.lifecycle.runId;
    const retry = (): void => {
      if (!this.lifecycle.isLive(runId)) return;
      this.expelling = false;
      this.notify(KUNNING_NOTICES.yangxinRetry);
      this.syncHud();
    };
    void enterModule(this, 'ch01Yangxin', { fromKunning: true }).then((result) => {
      if (!result.ok) retry();
    }, retry);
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
    if (!this.isInteriorUnlocked()) return;
    // 拿到手谕后：主堆按钮变成「查看手谕」，随时重看四圈图样。
    if (this.state.edictClue) {
      this.openEdictClueCard();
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
    if (!this.isInteriorUnlocked()) return;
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

  // ------------------------------------------------------------------ 状态持久化 / 战斗
  protected override changed(): void {
    const geometryChanged = this.refreshKunningRoom();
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

  private refreshKunningRoom(): boolean {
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

  private battleCarry(): Record<string, unknown> {
    const run = this.bag.read();
    return { run, ...makeKunningCarry(run) };
  }

  /**
   * 本场坤宁宫**普通遭遇**的确定性 seed。
   *
   * 正式模式把 serial / pending 写进 `run.maps.kunningEncounter`（与 `maps.kunning` 进度快照分开）：
   * 同一 source 再解析（战败重打 / 读档重触发）复用不重掷；胜利结算后下一场（含 30 秒重刷的同组巡逻）
   * 分配新 serial → 新 seed。预览直接透传 `this.seed`，不写正式周目。
   * 突围战 / Boss 战不调用（`noInfiltration: true`，沿用 `this.seed`）。
   */
  private resolveEncounterSeed(request: KunningNormalBattleRequest): number {
    if (this.preview) return this.seed;
    const run = this.bag.read();
    const resolved = resolveMapEncounterSeed(this.bag.mapSnapshot(MAP_ENCOUNTER_MAP_IDS.kunning), {
      scope: 'kunning',
      chestSeed: run.chestSeed ?? 0,
      source: kunningEncounterSourceKey(request),
    });
    if (resolved.changed && !this.bag.saveMapSnapshot(MAP_ENCOUNTER_MAP_IDS.kunning, resolved.state)) {
      console.warn('[ch01-kunning] 遭遇种子序列保存失败，本次使用派生种子');
    }
    return resolved.record.seed;
  }

  /** 战斗返场结算遭遇 seed：胜利清 pending（下一场重新分配 serial）；战败保留（重打同 seed）。 */
  private settleEncounterSeed(victory: boolean): void {
    if (this.preview) return;
    const settled = settleMapEncounterSeed(this.bag.mapSnapshot(MAP_ENCOUNTER_MAP_IDS.kunning), victory);
    if (settled.changed && !this.bag.saveMapSnapshot(MAP_ENCOUNTER_MAP_IDS.kunning, settled.state)) {
      console.warn('[ch01-kunning] 遭遇种子结算保存失败');
    }
  }

  protected override createBattleLaunch(request: KunningBattleRequest): KunningBattleLaunchPayload {
    if (request.mode === 'gate') {
      const carry = this.battleCarry();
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
    if (request.mode === 'boss') {
      const carry = this.battleCarry();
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
    const req = request;
    // 先解析 seed（正式写 `run.maps.kunningEncounter`）再拼 carry：`battleCarry()` 带整份 run，
    // 返场 `returnCarryRun()` 会 adopt 它——在它之前写好的 seed 状态才会一起带回来，不被旧 run 回滚。
    const seed = this.resolveEncounterSeed(req);
    const carry = this.battleCarry();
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
      // 正式：持久化、逐场推进的确定性 seed（不再恒为 ExploreScene 的 1）；预览：透传舞台 seed。
      seed,
      carry,
      clearedIds: req.clearedIds ?? [],
      allowReturn: true,
    };
  }

  protected override enterBattleScene(launch: KunningBattleLaunchPayload): Promise<unknown> {
    return enterModule(this, 'battleKunning', launch);
  }

  protected override onWarpFailed(): void {
    this.enemies?.resumeAfterReturn(800);
  }

  protected override onExpelled(): void {
    this.enemies?.resumeAfterExpel();
  }

  // ------------------------------------------------------------------ 移动 / 潜行 hooks
  private applySneak(on: boolean): void {
    if (this.sneak === on) return;
    this.sneak = on;
    this.sneakOn.value = on;
    this.player?.setCrouch(on);
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.stepB, {
      volume: on ? 0.32 : 0.28,
      rate: on ? 1.15 : 1.05,
    });
  }

  protected override toggleSneak(): void {
    if (this.hardPaused() || this.enemies?.busy === true) return;
    if (this.state.jiangfeiForm === true) return;
    if (this.sneak) {
      this.applySneak(false);
      return;
    }
    if (!canStartSneak(this.room, this.player.position)) {
      this.sneakHint.value = '只有贴着砖墙才能潜行';
      this.sneakHintUntil = this.time.now + SNEAK_HINT_MS;
      return;
    }
    this.applySneak(true);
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
    return kitchenMovement(keyX, keyY, runHeld, sneak, stick, stickRunning, sensitivity);
  }

  protected override onMovementStopped(): void {
    this.stepDistance = 0;
  }

  protected override playStepSfx(kind: 'a' | 'b', options: { volume: number; rate: number }): void {
    audioDirector.playSfxAt(
      kind === 'a' ? CH01_KITCHEN_ASSET_KEYS.audio.stepA : CH01_KITCHEN_ASSET_KEYS.audio.stepB,
      options,
    );
  }

  protected override applyMovementGuard(from: MapPoint, next: MapPoint, delta: MapPoint): MapPoint {
    // 2-B 心防（未对齐）拦截：水平光膜只钳 y 不推 x，玩家贴在门槛前 36px 处顺滑横走、零振荡；
    // 波纹/震屏反馈放在 550ms 冷却内，绝不每帧重开 shake。
    let out = next;
    if (!areKunningLionsAligned(this.state.lions) && !this.state.completed) {
      const gate = this.tilePx(KUNNING_POINTS.innerGate);
      const membraneY = 23 * this.room.tileSize;
      const bounce = resolveKunningBarrierStep(from, out, membraneY, gate.x, 2.6 * this.room.tileSize, KUNNING_BARRIER_GAP_PX);
      out = bounce.position;
      if (bounce.blocked) {
        if (!this.isInteriorUnlocked()) {
          // 门禁前：正殿内门只是「推不开」的普通门——不震屏、不报心防，不写任何剧情进度。
          if (!this.dialogue && this.time.now >= this.barrierNoticeAt) {
            this.barrierNoticeAt = this.time.now + 4000;
            this.notify(KUNNING_NOTICES.preGateInnerGate);
          }
        } else {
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
    }
    // 折返时只在玩家主动交互后过门，不让落点自动触发来回切场。
    if (this.state.completed) {
      const gate = this.tilePx(KUNNING_POINTS.yangxinGate);
      const stopY = 19 * this.room.tileSize + 22;
      if (Math.abs(out.x - gate.x) <= 1.6 * this.room.tileSize && out.y < stopY) {
        out = { x: out.x, y: Math.max(from.y, stopY) };
        if (this.time.now >= this.barrierNoticeAt) {
          this.barrierNoticeAt = this.time.now + 3200;
          this.notify(KUNNING_NOTICES.yangxinGateReady);
        }
      }
    }
    void delta;
    return out;
  }

  protected override hideAttackFeedback(): void {
    this.enemies?.hideAttackFeedback();
  }

  // ------------------------------------------------------------------ 移动 / 视野 hooks
  private kunningVisionRange(): number {
    return getViewportPlan().designHeight * 1.2;
  }

  private inPoolCore(position: MapPoint): boolean {
    if (!this.room) return false;
    const tile = worldToTile(this.room, position);
    if (!tile) return false;
    const b = this.poolCoreBounds;
    return tile.col >= b.minCol && tile.col <= b.maxCol && tile.row >= b.minRow && tile.row <= b.maxRow;
  }

  protected override updateVision(dt: number, force = false): void {
    const fxDt = Math.min(100, Math.max(0, dt));
    this.visionClock += dt;
    if (!force && this.visionClock < 100) {
      if (this.scriptFrame) this.puzzles?.updateVisual(fxDt);
      return;
    }
    if (!this.player || !this.room) {
      if (this.scriptFrame) this.puzzles?.updateVisual(fxDt);
      return;
    }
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
      if (this.scriptFrame) this.puzzles?.updateVisual(fxDt);
      return;
    }
    const ambientRadius = (inCore || this.poolForceReveal ? 8 : 2.5) * this.room.tileSize;
    const polygon = castVisionPolygon(this.room, this.player.position, this.headingRad, {
      fovDeg: 120,
      range: this.kunningVisionRange(),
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
    if (this.scriptFrame) this.puzzles?.updateVisual(fxDt);
  }

  // ------------------------------------------------------------------ 交互 / 攻击

  // ------------------------------------------------------------------ 交互（坤宁宫动作候选）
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
    // 门禁前对宫内纸片还不感兴趣：不出现金圈与「翻找手谕 / 翻看废稿」按钮。
    if (!this.isInteriorUnlocked()) return null;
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
    // 门禁前正殿内门只给一句「推不开就走」的内心（flushStoryTriggers 的 deflect），不提供「查看内门」调查动作。
    if (!this.isInteriorUnlocked()) return null;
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
      label: this.state.completed ? '进入养心殿' : KUNNING_ACTIONS.approachYangxin,
      at: gate,
      run: () => {
        if (this.state.completed) {
          this.enterYangxin();
          return;
        }
        this.triggerYangxinGate(true);
      },
    };
  }

  protected override pickAction(): PickedExploreAction | null {
    if (!this.player) return null;
    const feet = this.player.position;
    const inReach = (at: MapPoint): boolean => Math.hypot(at.x - feet.x, at.y - feet.y) <= ACTION_REACH;
    const candidates: Array<{
      action: { readonly label: string; readonly at: MapPoint; readonly run: () => void; readonly priority?: number };
      source: 'puzzle' | 'edict' | 'chest' | 'return' | 'gate' | 'inner';
    }> = [];
    // 门禁前对宫内机关还不感兴趣：四狮不出现「转动石狮」动作（解锁后才可拨动）。
    const puzzle = this.isInteriorUnlocked() ? this.puzzles?.action() ?? null : null;
    if (puzzle && inReach(puzzle.at)) candidates.push({ action: puzzle, source: 'puzzle' });
    const edict = this.edictAction();
    if (edict && inReach(edict.at)) candidates.push({ action: edict, source: 'edict' });
    const inner = this.innerGateAction();
    if (inner && inReach(inner.at)) candidates.push({ action: inner, source: 'inner' });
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
    // 南门交互后直接返回慈宁宫（不再弹二次确认）；安全前置判断保留，防演出/战斗中误触发。
    this.leaveToCiningNow();
  }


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

  // ------------------------------------------------------------------ HUD / 任务
  /** 蒋妃样貌行走时不允许潜行（通用同步里只多这一个形态判断）。 */
  protected override sneakSuppressed(): boolean {
    return this.state?.jiangfeiForm === true;
  }

  /** 结束卡打开时底栏也整块收起（通用表现逻辑，不另写一份 syncHud）。 */
  protected override extraOverlayOpen(): boolean {
    return this.endingCard?.open === true;
  }

  // ------------------------------------------------------------------ 任务面板（数据钩子；同步与开面板走基类唯一实现）

  /** 交给基类 `syncQuests()` / `openQuests()` 的任务视图。 */
  protected override questViewsForState(): readonly QuestView[] {
    return this.state ? this.kunningQuestViews() : [];
  }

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
        target: plan.noArrow === true ? null : pt(plan.targetPoint),
        targetLabel: plan.noArrow === true ? null : plan.targetLabel,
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
      rows.push(done('q.kunning.done.eavesdrop', '宫墙外巷的闲话', '墙内谈到了手谕与东边废纸堆。'));
    }
    if (s.edictClue) {
      rows.push(done('q.kunning.done.edict', '手谕引泉图', '已找到背面朱笔图样（回东墙主纸堆按「查看手谕」可随时重看）。'));
    }
    if (areKunningLionsAligned(s.lions)) {
      rows.push(done('q.kunning.done.fountain', '四狮引水入池', '四尊石狮朝向正确，引泉水流已汇入莲池。'));
    }
    if (s.jiangfeiForm) {
      rows.push(done('q.kunning.done.form', '以蒋妃样貌脱身', '取得蒋妃的稳态样貌，可骗过养心殿门禁。'));
    }
    if (s.completed) {
      rows.push(done('q.kunning.done.gate', '通过养心殿偏门', '偏门已开，可往返养心殿与坤宁宫。'));
    }
    return rows;
  }

  // ------------------------------------------------------------------ HUD 内容

  /** 供外层入口类 content() 调用（跳过当前剧本 / 打开区域地图）。 */
  protected skipScriptForHud(): void {
    this.skipDialogue();
  }

  protected openMapForHud(): void {
    this.openMap();
  }

  // ------------------------------------------------------------------ 输入（坤宁宫专用 E / 空格 / 点屏）

  private installKunningInput(): void {
    this.removeBaseInputHandlers();
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.on('keydown-E', this.kunningInteractKey, this);
      keyboard.on('keydown-SPACE', this.kunningAdvanceKey, this);
      keyboard.on('keydown-ENTER', this.kunningAdvanceKey, this);
    }
    this.input.on('pointerdown', this.kunningPointerDown, this);
  }

  /** 基类 create 已按公共口径装了 E / 空格 / 回车 / pointerdown；坤宁宫改用带手谕弹窗/演出快进的版本。 */
  private removeBaseInputHandlers(): void {
    const self = this as unknown as Record<string, unknown>;
    const keyboard = this.input.keyboard;
    const offKey = (name: string, event: string): void => {
      const fn = self[name];
      if (typeof fn === 'function' && keyboard) keyboard.off(event, fn as (...args: unknown[]) => void, this);
    };
    offKey('onInteractKey', 'keydown-E');
    offKey('onAdvanceKey', 'keydown-SPACE');
    offKey('onAdvanceKey', 'keydown-ENTER');
    const pointer = self['onScenePointerDown'];
    if (typeof pointer === 'function') {
      this.input.off('pointerdown', pointer as (...args: unknown[]) => void, this);
    }
  }

  private kunningInteractKey(event: KeyboardEvent): void {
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

  private kunningAdvanceKey(event: KeyboardEvent): void {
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

  private kunningPointerDown(pointer: Phaser.Input.Pointer): void {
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

  // ------------------------------------------------------------------ 地图 / 菜单 / 存读档（钩子）
  protected override onBack(): boolean | void {
    if (this.closeEdictCardModal()) return true;
    if (this.mapOpen) {
      this.closeMap();
      return true;
    }
    return undefined;
  }

  // ------------------------------------------------------------------ 地图

  // ------------------------------------------------------------------ 地图
  private openMap(): void {
    if (this.mapOpen || this.hardPaused() || this.enemies?.busy === true) return;
    const view: KunningMapView = {
      room: this.room,
      state: this.state,
      explored: this.explored,
      visible: this.visible,
      player: this.player.position,
      facing: this.player.facing,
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


  protected override openMenu(): void {
    if (this.mapOpen) this.closeMap();
    if (this.menuModal?.open === true || this.questPanel?.open === true) return;
    if (!this.ready || this.warping || this.expelling || this.pendingBattle !== null) return;
    // 对话/演出中不打开菜单：防止提前 commit 半成品状态或吞掉阅读/自动推进计时。
    if (this.openingActive || this.scriptPlaying || this.dialogue !== null) return;
    this.look.reset();
    this.reading.cancel();
    this.cancelAutoAdvance();
    super.openMenu();
  }

  protected override writeSaveSlot(slot: SaveSlotId, payload: ExploreSaveSlotPayload): SaveWriteResult {
    return saveKunningSlot({
      slot,
      objective: payload.objective || this.guidePlan().objective,
      bgmId: payload.bgmId,
      player: {
        x: payload.player.x,
        y: payload.player.y,
        facing: payload.player.facing,
      },
      run: payload.run,
    });
  }

  protected override openExitConfirmModal(callbacks: { onTitle: () => void; onClose?: () => void }): ModalHandle {
    return openKitchenExitConfirm(this.mvvm, {
      onTitle: () => {
        this.cg?.hide();
        callbacks.onTitle();
      },
      onClose: callbacks.onClose,
    });
  }

  // ------------------------------------------------------------------ 关停 / 入口重置（基类钩子）
  protected override resetMapEntryState(): void {
    this.fromYangxin = false;
    this.resumeExplore = false;
    this.lastBattleReturn = null;
    this.attackHidden.value = false;
    this.activeScriptId = null;
    this.activeSegment = null;
    this.timeline = null;
    this.scriptPlaying = false;
    this.currentLineOffset = 0;
    this.keepClueCardDuringScript = false;
    this.lastFinishedScriptSkipped = false;
    this.bossFinishStarted = false;
    this.fountainSolvedStarted = false;
    this.barrierBounceFeedbackAt = 0;
    this.disguiseBurstApplied = false;
    this.scriptFrame = false;
    this.visualFormOverride = null;
    this.letterCardOverlay = null;
    this.letterCardMode = null;
    this.openEyesOverlay = null;
    this.activeCueBeats = [];
    this.jiangfeiRunStaged = false;
    this.jiangfeiWalk = null;
    this.jiangfeiWalkElapsed = 0;
    this.bossTransformRig = null;
    this.edictCardModal = null;
    this.scriptCamera?.destroy();
    this.scriptCamera = null;
    this.jiangfeiRunMeet = null;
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
    this.solvedCinematicPlayed = false;
    this.solvedDetectedAt = 0;
    this.fogRevision = 0;
    this.poolForceReveal = false;
    this.visionMemoPoolMode = '';
    this.gateUnmaskedArmed = true;
    this.gatePassArmed = true;
    this.gateInterrogateBusy = false;
    this.barrierNoticeAt = 0;
    this.preGateDeflectShown = false;
    this.gateRevisitNoticeAt = 0;
    this.edictRejectCount = 0;
    this.endingCard = null;
    this.deferAfterEntry = null;
    this.dialogueBoxVisible.value = false;
    this.cinematicShot.value = false;
    this.scriptOnDone = null;
    this.enemies = null;
    this.puzzles = null;
    this.chests = null;
    this.garden = null;
    this.cg = null;
  }

  protected override disposeOpeningObjects(): void {
    this.cancelAutoAdvance();
    this.clearCueArtifacts();
  }

  protected override resetMapTransientState(): void {
    this.endingCard?.close('scene');
    this.endingCard = null;
    this.edictCardModal?.close('scene');
    this.edictCardModal = null;
    const keyboard = this.input.keyboard;
    keyboard?.off('keydown-E', this.kunningInteractKey, this);
    keyboard?.off('keydown-SPACE', this.kunningAdvanceKey, this);
    keyboard?.off('keydown-ENTER', this.kunningAdvanceKey, this);
    this.input.off('pointerdown', this.kunningPointerDown, this);
  }

  protected override destroyMapModules(): void {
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
    this.jiangfeiBody?.destroy();
    this.scriptCamera?.destroy();
    this.scriptCamera = null;
  }

  // ------------------------------------------------------------------ 舞台中止 / 状态闸门（覆盖）
  protected override hardPaused(): boolean {
    return super.hardPaused()
      || this.scriptPlaying
      || this.edictCardModal?.open === true
      || this.endingCard?.open === true
      || (this.mvvm != null && this.mvvm.modal.top !== null);
  }

  protected override get worldBusy(): boolean {
    return this.enemies?.busy === true
      || this.scriptPlaying
      || this.dialogue !== null
      || this.cg?.currentKey != null
      || this.edictCardModal?.open === true
      || this.endingCard?.open === true
      || (this.mvvm != null && this.mvvm.modal.top != null);
  }

  protected override openMapForDebug(): void {
    this.openMap();
  }

  protected override performAttack(): void {
    if (this.enemies === null) return;
    if (this.state.jiangfeiForm === true) return;
    if (this.enemies.restoreDisguise()) {
      this.syncPlayerForm();
      return;
    }
    if (this.enemies.attackLabel === null) return;
    this.enemies.attack();
  }

  // ------------------------------------------------------------------ DEV / 预览验收
  protected override teleportTo(col: number, row: number): void {
    if (!this.preview && !this.debug) return;
    const tile = this.nearestStandable(Math.round(col), Math.round(row));
    const pos = tileCenter(this.room, tile[0], tile[1]);
    this.player.moveTo(pos, this.player.facing, false, 0);
    this.cameras.main.centerOn(pos.x, pos.y);
    this.jiangfeiBody?.update(0, pos);
    this.updateVision(0, true);
    this.syncMarkersAndBar();
  }
  private forceState(partial: unknown): unknown {
    if (!this.preview && !this.debug) return this.debugSnapshot();
    if (!isRecord(partial)) return this.debugSnapshot();
    const state = this.state;
    const boolKeys = [
      'openingSeen', 'eavesdropSeen', 'edictClue', 'lionIntroSeen', 'barrierSeen', 'breakoutSeen',
      'gateInterrogated', 'gateWarned', 'edictRejectedSeen', 'bossDefeated', 'jiangfeiForm',
      'completed', 'hasWitnessedTransformation', 'fountainSolvedSeen',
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
    // 调试改状态后重置门禁前的轻反应闩，保证同一页面里可以重复演练「门禁前 → 解锁」。
    this.preGateDeflectShown = false;
    this.barrierNoticeAt = 0;
    this.gateRevisitNoticeAt = 0;
    this.refreshKunningRoom();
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


  protected override debugSnapshot(): unknown {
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
          gateWarned: this.state.gateWarned,
          edictRejectedSeen: this.state.edictRejectedSeen,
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
      /** 跟踪（邮件 uid=292）：状态/目标/距离/跟随点/结束原因，验收只读。 */
      track: this.trackDebug(),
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
      /** 4-B 蒋妃步行验收读数（脚底坐标/朝向/进度/落点/机位；只读）。 */
      jiangfei: this.jiangfeiNpc && this.jiangfeiNpcPos
        ? (() => {
            const camera = this.cameras.main;
            const walk = this.jiangfeiWalk;
            const sample = walk ? sampleJiangfeiWalk(walk, this.jiangfeiWalkElapsed) : null;
            return {
              visible: this.jiangfeiNpc.visible,
              x: Math.round(this.jiangfeiNpcPos.x * 100) / 100,
              y: Math.round(this.jiangfeiNpcPos.y * 100) / 100,
              facing: this.jiangfeiNpc.facing,
              staged: this.jiangfeiRunStaged,
              walking: walk !== null && !this.jiangfeiRunStaged,
              arrived: this.jiangfeiRunStaged,
              progress: sample ? Math.round(sample.progress * 10000) / 10000 : (this.jiangfeiRunStaged ? 1 : 0),
              meet: this.jiangfeiRunMeet
                ? { x: Math.round(this.jiangfeiRunMeet.x * 100) / 100, y: Math.round(this.jiangfeiRunMeet.y * 100) / 100 }
                : null,
              pathLength: walk ? Math.round(walk.length * 100) / 100 : 0,
              points: walk ? walk.points.map((p) => [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100]) : [],
              camera: {
                x: Math.round(camera.midPoint.x * 100) / 100,
                y: Math.round(camera.midPoint.y * 100) / 100,
                width: Math.round(camera.worldView.width * 100) / 100,
                height: Math.round(camera.worldView.height * 100) / 100,
              },
            };
          })()
        : null,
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
      dialogue: {
        visible: this.dialogueVisible.value,
        speaker: this.dialogueSpeaker.value,
        text: this.dialogueText.value,
        hint: this.dialogueHint.value,
        pageIndex: this.dialoguePageIndex.value,
        pageCount: this.dialoguePageCount.value,
        scriptId: this.activeScriptId,
        openingActive: this.openingActive && this.activeScriptId === 'opening',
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
      interiorUnlocked: this.state ? kunningInteriorUnlocked(this.state) : false,
      preGateDeflectShown: this.preGateDeflectShown,
      escaped: this.state?.breakoutSeen === true,
      lastBattleReturn: this.lastBattleReturn,
      scriptLog: this.scriptLog.slice(-40),
      openingLog: this.openingLog.slice(0, 40),
      cueLog: this.cueLog.slice(-40),
    };
  }


  private installKunningDebugHook(): void {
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
