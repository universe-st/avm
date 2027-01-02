import type { KitchenRecap } from '../story/kitchen-recap';
import { DialogueReading } from '../ui/dialogue-reading';
import { battleSummary, strikeBadge } from '../ui/battle-log';
import Phaser from 'phaser';
import { ref, type Ref } from '@phaser-mvvm/core';
import { UIScene, type ModalHandle, type Widget } from '@phaser-mvvm/phaser';
import { Button, Column, Panel, Row, Text } from '@phaser-mvvm/widgets/compose';
import { enterModule } from '../app/director';
import { SCENE_KEYS } from '../app/scene-keys';
import { applyCamera, getViewportPlan } from '../app/viewport';
import { actionPlayback, enemyPauseMs, type BattleSpeed } from '../battle/playback';
import { battleEntryBgmId } from '../battle/bgm';
import { pulse } from '../app/feedback';
import { hasSeenTutorial, markTutorialSeen, controlSettings, rememberBattle, seenBattles, resolveReducedMotion, shakeScale, settings, textSpeedFactor } from '../app/settings';
import { loadProgress, saveProgress } from '../app/progress';
import { SceneLifecycle } from '../app/scene-lifecycle';
import { evaluateSaveAvailability } from '../app/save/save-availability';
import { restoreSaveFromScene } from '../app/save/load';
import { audioDirector } from '../audio/audio-director';
import { typeVoiceForSpeaker } from '../audio/type-voice';
import { bgmManager } from '../audio/bgm-manager';
import { sceneTrack } from '../audio/bgm-tracks';
import {
  BATTLE_ASSET_KEYS,
  BATTLE_COOK_ART,
  BATTLE_COOK_ATTACKS,
  BATTLE_ELITE_CHU_ART,
  BATTLE_ELITE_CHU_ATTACKS,
  PALACE_ASSET_KEYS,
  BATTLE_EUNUCH_ATTACKS,
  BATTLE_GUARD_ATTACKS,
  BATTLE_HEAD_FOR_ART,
  BATTLE_HEAD_KEYS,
  BATTLE_JIANGFEI_ART,
  BATTLE_JIANGFEI_ATTACKS,
  BATTLE_MINER_ART,
  BATTLE_MINER_ATTACKS,
  BATTLE_MINER_GUARD_ART,
  BATTLE_MINER_GUARD_ATTACKS,
  BATTLE_MINER_PATROL_ART,
  BATTLE_MINER_PATROL_ATTACKS,
  BATTLE_PLAYER_ART,
  BATTLE_PLAYER_FORMS,
  BATTLE_PLAYER_STRIKES,
  RPG_UI_ASSET_KEYS,
  KITCHEN_CAST,
  castDir,
  castScale,
  enemyAttackStripFor,
} from '../assets/keys';
import type {
  BattleAction,
  BattleEvent,
  BattleSetup,
  BattleState,
  BattleUnit,
  EnemyArtId,
  Facing8,
  MinerInfiltration,
  SlotId,
} from '../battle/types';
import {
  applyBattleAction,
  createBattle,
  isSlotOccupied,
  playerCanAttack,
  previewPlayerAttack,
  resolveDixinRedirect,
  startNextTurn,
} from '../battle/core/battle';
import { settleBattleRetreatOnce } from '../battle/core/retreat-settlement';
import { hitElite, planExtremeDodge, settleYangxinExtraction } from '../battle/core/extraction';
import { buildYangxinBattle, CH01_YANGXIN_BATTLE_ID, ELITE_CHU_ID } from '../battle/data/yangxin-battle';
import { CHU_EXTRACTION_LINES, CHU_HIT_LINES, CHU_ORDER_LINES } from '../story/ch01-yangxin-battle';
import { previewOrder } from '../battle/core/gauge';
import { critLoss, statusLines } from '../ui/battle-status';
import { formatStatusEffectText, statusKindLabel } from '../battle/data/statuses';
import {
  railMotionAlpha,
  railTransition,
  type RailSlotMotion,
  type RailTransition,
} from '../battle/core/rail-transition';
import {
  FACING_ANGLES,
  SLOT_ORDER,
  adjacentSlots,
  facingFromPoints,
  isAdjacentSlot,
} from '../battle/core/slots';
import { buildPreviewState, type BattlePreviewPhase } from '../battle/core/preview';
import {
  BATTLE_LAYOUT,
  BATTLE_RAIL_CHIP_DIAMETER,
  BATTLE_RAIL_HEIGHT,
  meleeStrikePoint,
  planBattleLayout,
  planYangxinEmperor,
  slotHitCircle,
  enemyTargetSize,
  type BattleLayout,
  type BattlePoint,
} from '../battle/layout';
import { DIXIN_INTERCEPT, planDixinRedirectAnimation } from '../battle/dixin-anim';
import { Spotlight, type SpotlightStep } from '../ui/spotlight';
import { battleGuideText, nextBattleGuide, type BattleLesson } from '../story/battle-guide';
import { CH01_FIRST_BATTLE_ID } from '../battle/data/ch01-first';
import { applyMinerInfiltration } from '../battle/data/miner-infiltration';
import { CH01_KITCHEN_BATTLE_ID, resolveBattleSetup } from '../battle/data/ch01-kitchen';
import { buildKitchenEncounter, type KitchenEncounterInput } from '../battle/data/kitchen-encounter';
import {
  CH01_KUNNING_BATTLE_ID,
  CH01_KUNNING_BOSS_BATTLE_ID,
  CH01_KUNNING_GATE_BATTLE_ID,
} from '../battle/data/kunning-battle';
import {
  buildKunningEncounter,
  kunningReturnPayload,
  readKunningCarryRun,
  type KunningEncounterInput,
} from '../battle/data/kunning-encounter';
import {
  CH01_KUNNING_GATE_BATTLE,
  buildKunningGateBattle,
} from '../battle/data/kunning-gate-battle';
import {
  CH01_KUNNING_BOSS_BATTLE,
  buildKunningBossBattle,
  kunningBossVictoryPreviewRun,
} from '../battle/data/kunning-boss-battle';
import {
  buildKunningBossMidPreview,
  bossCodexIdsOnSight,
  kunningBattleTalkPlan,
  nextKunningBossTalk,
  shouldPlayGateRetreat,
  type KunningBattleTalkSegment,
} from '../battle/kunning-scene-plan';
import {
  buildCiningEncounter,
  ciningReturnPayload,
  ciningVictoryPreviewRun,
  readCiningCarryRun,
  CH01_CINING_BATTLE_ID,
  type CiningBattleLaunch,
  type CiningEnemyKind,
  type CiningEncounterInput,
} from '../battle/data/cining-encounter';
import { AttackDoubleTap, initialTarget } from '../ui/battle-shortcuts';
import { ITEM_ICON_KEYS } from '../ui/rpg-menu-model';
import { battleSkillCard } from '../ui/battle-skill-card';
import { MINER_QUAKE_SKILL, resolveSkill } from '../battle/data/skills';
import { KUNNING_CUES, type KunningCue } from '../story/ch01-kunning';
import { loadKnownEnemies, markEnemyKnown } from '../battle/codex';
import { buildBattleCodexView } from '../battle/codex-entries';
import { loadRunState, saveRunState } from '../app/run-store';
import {
  isKunningBossDefeated,
  makeKunningCarry,
  withKunningBossVictory,
} from '../app/kunning-state';
import { previewRun, starterRun } from '../rpg/run-state';
import { buildPartyFromRun } from '../battle/data/party';
import {
  playerBattleForm,
  playerStrikeTrack,
  type PlayerBattleForm,
} from '../battle/core/player-form';
import { maxHpForCharacter, settleBattle, type BattleSettlement, type RunStateV1 } from '../rpg/run-state';
import {
  EMPTY_DROPS,
  applyDrops,
  dropLines,
  dropsForEncounter,
  dropsForSetup,
  type DropBundle,
} from '../rpg/drops';
import { attackHint, flourHint } from '../ui/battle-target';
import { ITEM_DEFS } from '../rpg/items';
import { BattleActor, type BattleActorArt, type BattleStrikeStrip } from '../actors/battle-actor';
import {
  FIRST_BATTLE_ATTACK_BEATS,
  FIRST_BATTLE_ENTER_BEATS,
  FIRST_BATTLE_GUARD_POST_LINES,
  FIRST_BATTLE_GUARD_PRE_LINES,
  FIRST_BATTLE_MOVE_POST_LINES,
  FIRST_BATTLE_MOVE_PRE_LINES,
  type FirstBattleTalkBeat,
  type FirstBattleTalkLine,
} from '../story/ch01-first-battle';
import { MINER_INFILTRATION_BEATS } from '../story/ch01-miner-infiltration';
import { DialoguePlayer, type DialogueEvent } from '../story/dialogue-player';
import {
  dialogueLayout,
  DIALOGUE_TYPE_MS,
  speakerLabel,
  type SpeakerTone,
} from '../story/dialogue';
import { buildBattleHud } from '../ui/battle-hud';
import { DialoguePortrait } from '../ui/dialogue-portrait';
import { isPointerOnUiControl } from '../ui/ui-pointer-guard';
import { MODAL_NO_AUTOFOCUS, modalTransition } from '../ui/modal-guard';
import { goldRule } from '../ui/card-kit';
import {
  openBattleCodex,
  openBattleDefeat,
  openBattleExit,
  openBattleIntro,
  openBattleSkill,
  openBattleItems,
  openBattleStatus,
  openBattleLog,
  openBattleVictory,
} from '../ui/battle-ch01-modals';
import { defeatPresentation, type BattleVictoryReport } from '../ui/battle-victory-view';
import {
  afterimage,
  bladeTrail,
  drawSlotRing,
  drawEnemyMarker,
  guardShield,
  hitBurst,
  lightBeam,
  protocolPressure,
  protocolScrim,
  slashArc,
  speedLines,
  HOLD_GHOST_ALPHA,
  slotHighlightDepth,
} from '../ui/battle-fx';
import { pickBattleSfx } from '../ui/battle-audio';
import { addCoverImage } from '../ui/background';
import { addDustMotes, addEdgeLight, addVignette, impactRing, screenRumble } from '../ui/fx-kit';
import { playDodgeBurst, playDodgeLabel } from '../ui/battle-dodge-fx';
import { playCritBanner, playCritDamageNumber, playCritImpact } from '../ui/battle-crit-fx';
import { playMinerInfoCastFx, playMinerSkillImpactFx } from '../ui/miner-strike-fx';
import { playInfiltrationChargeFx, playInfiltrationRevealFx } from '../ui/miner-infil-fx';
import { CRIT_FLASH_RGB, CRIT_FX_TIMING, planCritDamage } from '../ui/battle-crit-plan';
import {
  DODGE_FX_TIMING,
  DODGE_TRIGGER_FRACTION,
  dodgePairsWithAttack,
  dodgeTriggerMs,
  type DodgeEvent,
} from '../ui/battle-dodge-plan';
import { setLinearTextures, setPixelTextures } from '../ui/pixel';
import { LAYERS, SCREEN_LAYERS } from '../render/layers';
import { DANGER, GOLD, INK, MUTED, PAPER, SUCCESS, makeSceneText } from '../ui/cinematic';
import { openGameMenu } from '../ui/game-menu';
import { hashSeed } from '../dev/random';
import {
  isStageLaunchContext,
  stageBoolParam,
  stageParam,
  type StageLaunchContext,
} from '../dev/stage-types';

const FACING_VALUES: readonly Facing8[] = [
  'up',
  'upRight',
  'right',
  'downRight',
  'down',
  'downLeft',
  'left',
  'upLeft',
];

/** 战斗底部插话的内部节拍：除剧本台词与首场脚本动作外，支持坤宁宫 cue 拍。 */
type BattleTalkBeat =
  | { readonly kind: 'line'; readonly line: FirstBattleTalkLine }
  | { readonly kind: 'enemy-attack' }
  | { readonly kind: 'punch' }
  | { readonly kind: 'cue'; readonly cue: KunningCue };

const PREVIEW_PHASES: readonly BattlePreviewPhase[] = ['opening', 'mid', 'victory', 'defeat', 'extract'];

/**
 * 舞台预览旋钮 `kinds=eunuch,guard` 的解析（慈宁宫专用）。
 *
 * 正式流程的种类由探索侧 `battleKind` 给，只有验收需要在 URL 里直接造「混合怪」，
 * 所以这里只认两种允许值，别的一律丢掉（防止打出 `kinds=cook` 这种串味组合）。
 */
function parseCiningKinds(value: string | undefined): CiningEnemyKind[] | undefined {
  if (value === undefined) return undefined;
  const out: CiningEnemyKind[] = [];
  for (const raw of value.split(',')) {
    const kind = raw.trim();
    if (kind === 'eunuch' || kind === 'guard') out.push(kind);
  }
  return out.length > 0 ? out : undefined;
}

function normalizePhase(value: string | undefined): BattlePreviewPhase {
  if (value === 'mid' || value === 'victory' || value === 'defeat' || value === 'extract') return value;
  return 'opening';
}

interface BattleLaunchData {
  readonly encounterId?: string;
  readonly seed?: number;
  readonly preview?: boolean;
  /**
   * 战斗结束后回哪里。
   *
   * `dorm` = 第一章寝室剧情战；`kitchen` = 御膳房遭遇战；`cining` = 慈宁宫遭遇战
   * （2026-12-19 C3，返场发 `enterModule('ch01Cining', CiningBattleReturn)`）。
   */
  readonly returnTo?: 'dorm' | 'kitchen' | 'cining' | 'kunning';
  readonly clearedEnemyId?: string;
  readonly kitchenRecap?: KitchenRecap;
  readonly resumeAt?: 'explore' | 'gate';
  /**
   * 御膳房通关回传膳门态（邮件 uid=266 修正）：从通关态御膳房进战时带上，
   * 结算不覆盖进度检查点、返场仍回通关自由活动态（不重播剧情/教学/任务）。
   */
  readonly postgame?: boolean;
  /**
   * 动态遭遇参数：追击数 → 场上 2×N（上限 4）+ 援军，以及先手。
   * 御膳房与慈宁宫共用这个字段（两边的字段语义一致，具体模板由 `encounterId` 分派）；
   * 静态舞台预览不传，走 `resolveBattleSetup`。
   */
  readonly encounter?: KitchenEncounterInput | CiningEncounterInput | KunningEncounterInput;
  /**
   * 参战巡逻 id（慈宁宫用）：允许放在顶层，`encounter.clearedIds` 优先。
   *
   * 与御膳房的 `clearedEnemyId` 并存而不是替换：御膳房只清「被攻击的那一只」，
   * 慈宁宫一场可能同时清掉几只（被追上时全部追击者都参战）。
   */
  readonly clearedIds?: readonly string[];
  /** 战斗结束后回御膳房的落点（遇敌点，不是出生点）。 */
  readonly point?: { readonly x: number; readonly y: number; readonly heading?: number };
  /**
   * 慈宁宫探索侧的整份周目快照（机关 / 箱子 / 已清怪 / 探索记录）。
   *
   * 战斗不解读它，返场时原样送回——C2 每次 `create()` 都会 `new FieldBag()`，
   * 只回归清怪 id 与钥匙会把机关和 20 箱清空（2026-12-19 lead 复核）。
   */
  readonly carry?: Readonly<Record<string, unknown>>;
  /**
   * 预览也允许「回场景」（2026-12-19 复核）。
   *
   * 从慈宁宫**探索预览**进战斗时，玩家打完要能回去接着走；standalone 舞台预览仍只给
   * 「重开战斗 / 返回标题」。这个开关**只换按钮组**，不改变 preview 的「不写盘」语义
   * （永远不能靠传 `preview: false` 来换取返场——那会真的落盘）。
   */
  readonly allowReturn?: boolean;
}

/** 战斗结算首次计算后的暂存：写盘失败时原样保留，重试只重写同一份 nextRun。 */
interface PendingBattleSettlement {
  readonly victory: boolean;
  readonly before: RunStateV1;
  readonly result: BattleSettlement;
  readonly drops: DropBundle;
  readonly nextRun: RunStateV1;
}

/**
 * 坤宁宫三场战斗的进战事实（普通遭遇 / 突围 / Boss 共用）。
 *
 * 普通遭遇的 `encounter` 参与返场 `kunningReturnPayload`；突围与 Boss 只需
 * 带回 carry 与 point（`encounter` 为 null）。
 */
interface KunningSceneLaunch {
  readonly encounterId: string;
  readonly encounter: KunningEncounterInput | null;
  readonly returnTo: 'kunning';
  readonly preview?: boolean;
  readonly clearedIds?: readonly string[];
  readonly point?: { readonly x: number; readonly y: number; readonly heading?: number };
  readonly carry?: Readonly<Record<string, unknown>>;
}

function isBattleLaunchData(value: unknown): value is BattleLaunchData {
  return value !== null && typeof value === 'object' && 'encounterId' in value;
}

function isRightSide(slot: SlotId): boolean {
  return slot === 'right' || slot === 'upperRight' || slot === 'lowerRight';
}

function isRightFacing(facing: Facing8): boolean {
  return facing === 'right' || facing === 'upRight' || facing === 'downRight';
}

interface Step {
  (next: () => void): void;
}

/**
 * rail 左边的「行动表」标题（设计坐标）。
 *
 * chip 的起点由它算出来——两边各写一个数就会撞在一起
 * （2026-12-05 实测：标题的「表」被第一个 chip 的圆压住）。
 */
const RAIL_TITLE = {
  x: 24,
  size: 16,
  text: '行动表',
  /** 标题实际笔宽 → 第一个 chip 圆环之间留的空档。 */
  gap: 12,
} as const;

/**
 * 行动表头像 chip 的尺寸/节奏（设计坐标）。
 *
 * 直径 44、中心距 52；双御厨同头像时在右下角加 1/2 数字徽标。
 */
const RAIL_CHIP = {
  /** 与 `layout.ts` 的 rail 常量同源：rail 64 = 上 10 + chip 44 + 下 10。 */
  diameter: BATTLE_RAIL_CHIP_DIAMETER,
  pitch: 52,
  /** 第一个 chip 的**中心** x：标题笔宽 + 空档 + 半个 chip。 */
  firstX: RAIL_TITLE.x + RAIL_TITLE.text.length * RAIL_TITLE.size + RAIL_TITLE.gap + BATTLE_RAIL_CHIP_DIAMETER / 2,
  /** chip 在 rail 里垂直居中：44 的 chip 在 64 的 rail 里，中心 = 32。 */
  yOffset: BATTLE_RAIL_HEIGHT / 2,
  /** 序号徽标字号（设计 px）：11 太小，390 宽上基本读不出来。 */
  badgeSize: 14,
  /** 底衬轨道：chip 直径 + 上下各 6。 */
  trackHeight: BATTLE_RAIL_CHIP_DIAMETER + 12,
  moveMs: 190,
  pool: 12,
} as const;

interface OrderChipView {
  readonly container: Phaser.GameObjects.Container;
  readonly ring: Phaser.GameObjects.Graphics;
  readonly head: Phaser.GameObjects.Image;
  readonly fallback: Phaser.GameObjects.Text;
  readonly badge: Phaser.GameObjects.Text;
  readonly currentRing: Phaser.GameObjects.Graphics;
}

/**
 * 战斗场景（v3.3 · 十一点位四三四 / 无转向行动 / 多怪）。
 *
 * 职责边界：
 * - 判定全在 `src/battle/core/`（纯逻辑）；场景**只消费事件**播动画；
 * - 原生层画战场/角色/行动表/意图/伤害数字；Compose 只做顶栏与底部指令区；
 * - 预览模式（`StageLaunchContext.preview`）不写存档；phase=opening|mid|victory|defeat。
 */
export class BattleCh01Scene extends UIScene {
  private rawData: unknown = undefined;
  private context: StageLaunchContext | null = null;
  private preview = false;
  private seed = 1;
  private phaseParam: BattlePreviewPhase = 'opening';
  private previewFacing: Facing8 | null = null;
  private setup: BattleSetup = resolveBattleSetup(undefined);
  private state!: BattleState;
  private run: RunStateV1 = starterRun();
  private settlement: BattleSettlement | null = null;
  /** 结算前的进度：经验条要从这里滚到战后（预览只算不写）。 */
  private runBeforeSettlement: RunStateV1 | null = null;
  private battleSettled = false;
  /** 本场胜利掉落（战败为空）；面板与背包共用这一份，不各算一遍。 */
  private settlementDrops: DropBundle = EMPTY_DROPS;
  /** 写盘失败后暂存的结算：同一份 nextRun 等待显式重试，不重复发奖。 */
  private pendingSettlement: PendingBattleSettlement | null = null;
  private settlementSaveModal: ModalHandle | null = null;
  /** 胜利曲只起一次：`animateVictory` 与预览路径都可能在面板出现前触发。 */
  private victoryBgmStarted = false;
  /** 失败曲《驱逐》同理：`animateDefeat` 与 `showDefeatOverlay` 两条路径都可能先到。 */
  private defeatBgmStarted = false;
  private layout!: BattleLayout;
  private launchReturnTo: 'dorm' | 'kitchen' | 'cining' | 'kunning' = 'dorm';
  private launchClearedEnemyId: string | null = null;
  /**
   * 慈宁宫本场的进战事实（编制 + 参战巡逻 id + 持钥标记）。
   *
   * 返场的「清哪些怪 / 给不给铜钥」只从这里算（`ciningReturnPayload`），
   * 场景不另记一份布尔——否则钥匙会在「预览打了一场」之后凭空出现。
   */
  private ciningLaunch: CiningBattleLaunch | null = null;
  /** 坤宁宫三场战斗的进战事实（返场 payload 与 debug 快照共用）。 */
  private kunningLaunch: KunningSceneLaunch | null = null;
  /** 预览是否允许回场景（见 `BattleLaunchData.allowReturn`）。 */
  private launchAllowReturn = false;
  private kitchenRecap: KitchenRecap | undefined;
  private launchResumeAt: 'explore' | 'gate' = 'explore';
  private launchPoint: { readonly x: number; readonly y: number; readonly heading?: number } | null = null;
  private launchPostgame = false;

  private readonly lifecycle = new SceneLifecycle();
  private runId = 0;

  private playerActor: BattleActor | null = null;
  private readonly enemyActors = new Map<string, BattleActor>();
  /** 开场蚀变演出里已经换完贴图的敌人：换取前行动表头像也用原幻影（与开场卡同口径）。 */
  private readonly infiltrationsRevealed = new Set<string>();
  private readonly enemyIndex = new Map<string, number>();
  private readonly enemyTargetZones = new Map<string, Phaser.GameObjects.Zone>();
  private highlightGraphics: Phaser.GameObjects.Graphics | null = null;
  /** 选敌期间的绿色实线环和四角，独立脉冲层。 */
  private targetRingGraphics: Phaser.GameObjects.Graphics | null = null;
  private targetRingTween: Phaser.Tweens.Tween | null = null;
  /** 选中目标头顶的名字/血条；只有选中目标显示，取消/死亡/胜负后隐藏。 */
  private targetNameText: Phaser.GameObjects.Text | null = null;
  private targetHpBar: Phaser.GameObjects.Graphics | null = null;
  private targetHpFill: Phaser.GameObjects.Rectangle | null = null;
  private targetHpFillTween: Phaser.Tweens.Tween | null = null;
  /** 玩家受击时临时出现的头顶血条；动画结束后隐藏。 */
  private playerHpBar: Phaser.GameObjects.Graphics | null = null;
  private playerHpFill: Phaser.GameObjects.Rectangle | null = null;
  private playerHpFillTween: Phaser.Tweens.Tween | null = null;
  private playerHpHideTimer: Phaser.Time.TimerEvent | null = null;
  /** 选目标阶段：所有可选的相邻敌人脚下黄色虚线环（闪烁）。 */
  private validTargetsGraphics: Phaser.GameObjects.Graphics | null = null;
  private validTargetsTween: Phaser.Tweens.Tween | null = null;
  /** 非法目标的红叉与理由闪烁（选目标阶段点距离不够的怪）。 */
  private invalidRingGraphics: Phaser.GameObjects.Graphics | null = null;
  private invalidRingTween: Phaser.Tweens.Tween | null = null;
  private invalidPromptTween: Phaser.Tweens.Tween | null = null;

  private railTitle: Phaser.GameObjects.Text | null = null;
  private protocolStarted = false;
  private protocolText: Phaser.GameObjects.Text | null = null;
  /**
   * 战斗页眉（地点 / 目标 / 副标题）的 widget。
   *
   * 行动表要贴在它的**实测底边**下面：页眉是 Compose 排的，会被 UI 根的安全区 padding
   * 往下推（刘海/状态栏），而行动表是原生层、按设计坐标画。
   * 见 `src/battle/layout.ts` 文件头与 2026-12-05 邮件 uid=237。
   */
  private hudHeader: Widget | null = null;
  private selectedTargetId: string | null = null;
  /** 选好技能后等待玩家点敌人选目标；null = 不在选目标阶段。 */
  private readonly doubleTap = new AttackDoubleTap();
  private recentSkill: string | null = null;
  private readonly cancelIcon = ref<string | null>(null);
  private targetingSkillId: string | null = null;
  private knownEnemies: Set<string> = new Set();

  private readonly orderChips: OrderChipView[] = [];
  /** 行动表的底衬轨道（一条墨色药丸 + 1px 金线），跟着实测 `railTop` 走。 */
  private railTrack: Phaser.GameObjects.Graphics | null = null;
  /** 上一帧真正画出来的顺序；用于 `railTransition(prev, next)`（同组不重播）。 */
  private displayedOrder: readonly string[] = [];
  /** 首次绘制直接落终态，不播「从右侧进场」的出场动画。 */
  private orderSettled = false;
  private railTween: Phaser.Tweens.Tween | null = null;
  private readonly slotZones = new Map<SlotId, Phaser.GameObjects.Zone>();
  private readonly fx: Phaser.GameObjects.GameObject[] = [];

  private busy = false;
  private ended = false;
  private transitioning = false;
  private introOpen = false;
  private guide: Spotlight | null = null;
  private guidePending = false;
  private moveMode = false;
  /**
   * 近身攻击冲出去之后**暂时不回位**的状态（只有周全的解离突刺会用到）。
   *
   * 解离突刺非背袭命中后要玩家选落点：攻击结束先停在目标身旁，
   * 等 `post-move` 结算后再从当前位置落到选中的点位（选「留在原地」= 退回原点位）。
   * 其他近身攻击（怪物技能、教程出拳、背袭/闪避）一律攻击完自动回位，不经过这里。
   */
  private playerStrikeHold: { readonly homeSlot: SlotId } | null = null;
  /** 第一场教程：攻击按钮只允许点一次；移动/防御第一次各有插入对话。 */
  private firstBattleAttackLocked = false;
  /**
   * 战斗中插入对话（第一场教程）：**和剧情对话同一套底部面板**。
   *
   * 以前这里是一个居中的模态卡（说话人 + 大字 + 「继续」按钮），和走剧情时的
   * 打字机/分页/点任意处继续完全两套观感。现在统一走 `buildDialoguePanel`：
   * 同样的 672×300、同样的语义色、同样的「补全 / 继续」，外侧再挂 `DialoguePortrait`。
   */
  private readonly talkVisible = ref(false);
  private readonly reading = new DialogueReading(
    this, () => this.talkVisible.value, () => this.advanceBattleTalk(),
  );
  private readonly talkSpeaker = ref('');
  private readonly talkTone = ref<SpeakerTone>('default');
  private readonly talkText = ref('');
  private readonly talkHint = ref('继续');
  private readonly talkPageIndex = ref(0);
  private readonly largeDialogue = ref(false);
  private readonly talkPageCount = ref(1);
  private talkPlayer: DialoguePlayer | null = null;
  private talkDone: (() => void) | null = null;
  private talkTyped = 0;
  /** 战斗对话立绘；`create()` 建、SHUTDOWN 销毁。 */
  private portrait: DialoguePortrait | null = null;
  private firstBattleTalkRequested: 'move' | 'guard' | null = null;
  private firstBattleTalkPending: 'move' | 'guard' | null = null;
  private firstBattleMoveTalked = false;
  private firstBattleGuardTalked = false;
  /** 坤宁宫 Boss 战 5-A / 5-B 各只播一次。 */
  private bossTalkAPlayed = false;
  private bossTalkBPlayed = false;
  /** 5-A 开始播放时的 `playerActions`：5-B 至少再隔一次玩家行动才触发，防 A→B 一口气连播。 */
  private bossTalkAAtPlayerActions = 0;
  /** 突围战撤退结算幂等闩：同一场撤退只扣一次道具/buff、写回一次 HP。 */
  private retreatSettledRun: RunStateV1 | null = null;
  private extractionStarted = false;
  private eliteHitTalked = false;
  private extractionRun: RunStateV1 | null = null;
  /** 战斗插话跳过按钮（原生屏幕固定坐标，不随镜头滚动）。 */
  private talkSkipContainer: Phaser.GameObjects.Container | null = null;
  private talkSkipBounds: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null = null;
  /** 当前插话节拍组的跳过状态（只略过剩余台词行，非台词演出节拍照原流程走完）。 */
  private talkSequenceToken: object | null = null;
  private talkSkipRemainingLines = false;
  /** 战斗插话 cue 临时特效对象与延时器（跳过 / 重开 / shutdown 必清）。 */
  private readonly battleTalkCueObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly battleTalkCueTimers: Phaser.Time.TimerEvent[] = [];
  private battleTalkCueCancel: (() => void) | null = null;
  /** 突围战 1-D 撤退对白与转场闩（场景实例复用，resetRun 复位）。 */
  private gateRetreatStarted = false;
  private gateRetreatReturning = false;
  /** 突围撤退周目是否已成功写盘（失败重试不重复结算/发奖）。 */
  private retreatSaveCommitted = false;
  /** 最近一次「帝心所钟」转移（验收 debug 用）。 */
  private lastRedirect: { readonly from: string; readonly to: string } | null = null;
  /** 战斗曲是否已起播；开场卡期间不提前起，关掉卡/跳过开场才从 0 开始。 */
  private battleBgmStarted = false;

  private introModal: ModalHandle | null = null;
  private defeatModal: ModalHandle | null = null;
  private victoryModal: ModalHandle | null = null;
  private exitModal: ModalHandle | null = null;
  private menuModal: ModalHandle | null = null;
  private skillModal: ModalHandle | null = null;
  private itemModal: ModalHandle | null = null;
  private codexModal: ModalHandle | null = null;

  private readonly turnLabel = ref('战斗');
  private logModal: ModalHandle | null = null;
  private statusModal: ModalHandle | null = null;
  private playerStatus!: Ref<BattleUnit>;
  private readonly guarding = ref(false);
  private readonly hintText = ref('');
  /** 选目标 / 落点选择时，与「你的回合」同位置的红色常驻提示。 */
  private selectionPrompt: Phaser.GameObjects.Text | null = null;
  private readonly logText = ref('');
  private readonly attackLabel = ref('攻击');
  /** 已选中有效目标：攻击键变「确认攻击」并红色发光。 */
  private readonly confirming = ref(false);
  private readonly moveLabel = ref('移动');
  private readonly itemDisabled = ref(true);
  private readonly waitDisabled = ref(true);
  private readonly actionsDisabled = ref(true);
  private readonly attackDisabled = ref(true);
  private readonly guardDisabled = ref(true);

  private get reduced(): boolean {
    return resolveReducedMotion();
  }

  private actionSpeed: BattleSpeed = 1;
  private previousEnemy = false;

  private get encounterSpeed(): BattleSpeed {
    return this.isEncounterBattle ? controlSettings(this.preview).battleSpeed : 1;
  }

  private get isKitchen(): boolean {
    return this.setup.arena === 'kitchen';
  }

  /** 慈宁宫庭院遭遇战（2026-12-19 C3）：与御膳房共用这个战斗场景，只换舞台/返场/结算归属。 */
  private get isCining(): boolean {
    return this.setup.arena === 'cining';
  }

  /** 坤宁宫前庭 / 养心殿偏门突围 / 蒋妃 Boss 共用 `kunning` 舞台。 */
  private get isKunning(): boolean {
    return this.setup.arena === 'kunning';
  }

  private get isYangxin(): boolean {
    return this.setup.arena === 'yangxin';
  }

  private get isKunningGate(): boolean {
    return this.setup.id === CH01_KUNNING_GATE_BATTLE_ID;
  }

  private get isKunningBoss(): boolean {
    return this.setup.id === CH01_KUNNING_BOSS_BATTLE_ID;
  }

  /**
   * 「动态遭遇战」的共用口径：御膳房与慈宁宫都要战斗速度设置、追击曲、`approach` 引导文案、
   * 「回XX」的返场按钮与失败重来。
   *
   * 金殿第一场是剧情战，没有这些东西——所以判断收在这里一处，别再散落
   * `isKitchen || isCining` 到十几个分支里（那正是「加第三个 arena 就漏一处」的来源）。
   */
  private get isEncounterBattle(): boolean {
    if (this.isKunning) return true;
    if (this.isYangxin) return true;
    return this.isKitchen || this.isCining;
  }

  constructor() {
    super(SCENE_KEYS.battleCh01);
  }

  init(data: unknown): void {
    this.rawData = data;
    // 场景实例会被复用：上一场慈宁宫的进战事实（含 carry 快照）不能带进别的战斗。
    this.ciningLaunch = null;
    this.kunningLaunch = null;
    const context = isStageLaunchContext(data) ? data : null;
    this.context = context;
    const launch = isBattleLaunchData(data) ? data : null;
    this.preview = context?.preview === true || launch?.preview === true;
    const rawSeed = context?.seed ?? launch?.seed;
    this.seed = typeof rawSeed === 'number' && Number.isFinite(rawSeed)
      ? Math.floor(rawSeed) >>> 0
      : 1;

    const rawPhase = context ? stageParam(context, 'phase') : undefined;
    this.phaseParam = context ? normalizePhase(rawPhase) : 'opening';
    if (rawPhase !== undefined && !PREVIEW_PHASES.includes(rawPhase as BattlePreviewPhase)) {
      console.warn(`[battle-ch01] 未知 phase=${rawPhase}，回退 opening`);
    }

    const encounterId = launch?.encounterId ?? context?.stageId;
    if (this.phaseParam === 'extract' && encounterId !== CH01_YANGXIN_BATTLE_ID) this.phaseParam = 'opening';
    // 舞台预览旋钮：`enemies=4|8` + `initiative=party|enemy`，直接造一场动态遭遇。
    const previewEnemies = context ? Number(stageParam(context, 'enemies')) : Number.NaN;
    const previewInitiative = context ? stageParam(context, 'initiative') : undefined;
    const isCiningEncounter = encounterId === CH01_CINING_BATTLE_ID;
    const isKunningEncounter = encounterId === CH01_KUNNING_BATTLE_ID;
    const isKunningGate = encounterId === CH01_KUNNING_GATE_BATTLE_ID;
    const isKunningBoss = encounterId === CH01_KUNNING_BOSS_BATTLE_ID;
    const isKunningId = isKunningEncounter || isKunningGate || isKunningBoss;
    const previewChasers =
      Number.isFinite(previewEnemies) && previewEnemies > 0
        ? Math.max(1, Math.ceil(previewEnemies / 2))
        : null;
    /**
     * 慈宁宫的进战事实：正式流程用 payload 里的 `encounter`；舞台预览只要给了 `enemies/kinds/initiative`
     * 就造一份同构 input（预览与正式共用 `ciningReturnPayload`，返场判定只有一份）。
     * 什么都没给的静态舞台仍走 `resolveBattleSetup`（太监 + 金吾卫各一只的对照双怪）。
     */
    if (isCiningEncounter) {
      const previewKinds = context ? parseCiningKinds(stageParam(context, 'kinds')) : undefined;
      const hasPreviewKnobs =
        previewChasers !== null || previewKinds !== undefined || previewInitiative !== undefined;
      const input: CiningEncounterInput | null = launch?.encounter
        ? (launch.encounter as CiningEncounterInput)
        : hasPreviewKnobs
          ? {
              chasers: previewChasers ?? 1,
              ...(previewKinds ? { kinds: previewKinds } : {}),
              ...(previewInitiative === 'party' || previewInitiative === 'enemy'
                ? { initiative: previewInitiative }
                : {}),
            }
          : null;
      this.ciningLaunch = {
        encounterId: CH01_CINING_BATTLE_ID,
        encounter: input ?? { chasers: 1 },
        returnTo: 'cining',
        preview: this.preview,
        ...(launch?.clearedIds ? { clearedIds: launch.clearedIds } : {}),
        ...(launch?.point ? { point: launch.point } : {}),
        ...(launch?.carry ? { carry: launch.carry } : {}),
      };
      this.setup = input ? buildCiningEncounter(input) : resolveBattleSetup(encounterId);
    } else if (isKunningEncounter) {
      /**
       * 坤宁宫普通遭遇（2026-12-29）：正式流程用 payload 的 `encounter`；
       * 舞台预览的 `enemies=4|8` / `kinds=eunuch,guard` / `initiative` / `chase=1`
       * 造一份同构 input；什么都没给的静态舞台走 resolveBattleSetup（双怪对照）。
       * 预览与正式共用 `buildKunningEncounter` 与 `kunningReturnPayload`。
       */
      const previewKinds = context ? parseCiningKinds(stageParam(context, 'kinds')) : undefined;
      const previewChaseKnob = context ? stageBoolParam(context, 'chase', false) : false;
      const hasPreviewKnobs =
        previewChasers !== null ||
        previewKinds !== undefined ||
        previewInitiative !== undefined ||
        previewChaseKnob;
      const input: KunningEncounterInput | null = launch?.encounter
        ? (launch.encounter as KunningEncounterInput)
        : hasPreviewKnobs
          ? {
              chasers: previewChasers ?? 1,
              ...(previewKinds ? { kinds: previewKinds } : {}),
              ...(previewInitiative === 'party' || previewInitiative === 'enemy'
                ? { initiative: previewInitiative }
                : {}),
              ...(previewChaseKnob ? { chase: true } : {}),
            }
          : null;
      this.kunningLaunch = {
        encounterId: CH01_KUNNING_BATTLE_ID,
        encounter: input ?? { chasers: 1 },
        returnTo: 'kunning',
        preview: this.preview,
        ...(launch?.clearedIds ? { clearedIds: launch.clearedIds } : {}),
        ...(launch?.point ? { point: launch.point } : {}),
        ...(launch?.carry ? { carry: launch.carry } : {}),
      };
      this.setup = input ? buildKunningEncounter(input) : resolveBattleSetup(encounterId);
    } else if (isKunningGate || isKunningBoss) {
      /**
       * 养心殿偏门突围战 / 蒋妃 Boss 战：静态 setup 从 `resolveBattleSetup` 取
       * （battle-core 已注册三场）；真实队伍/道具在下面由专用 builder 覆盖。
       */
      const resolved = resolveBattleSetup(encounterId);
      this.setup = isKunningGate
        ? (resolved.id === CH01_KUNNING_GATE_BATTLE_ID ? resolved : CH01_KUNNING_GATE_BATTLE)
        : (resolved.id === CH01_KUNNING_BOSS_BATTLE_ID ? resolved : CH01_KUNNING_BOSS_BATTLE);
      this.kunningLaunch = {
        encounterId: isKunningGate ? CH01_KUNNING_GATE_BATTLE_ID : CH01_KUNNING_BOSS_BATTLE_ID,
        encounter: null,
        returnTo: 'kunning',
        preview: this.preview,
        ...(launch?.clearedIds ? { clearedIds: launch.clearedIds } : {}),
        ...(launch?.point ? { point: launch.point } : {}),
        ...(launch?.carry ? { carry: launch.carry } : {}),
      };
    } else if (context && encounterId === CH01_KITCHEN_BATTLE_ID && previewChasers !== null) {
      this.setup = buildKitchenEncounter({
        chasers: previewChasers,
        ...(previewInitiative === 'party' || previewInitiative === 'enemy'
          ? { initiative: previewInitiative }
          : {}),
      });
    } else {
      this.setup =
        launch?.encounter && encounterId === CH01_KITCHEN_BATTLE_ID
          ? buildKitchenEncounter(launch.encounter as KitchenEncounterInput)
          : resolveBattleSetup(encounterId);
    }

    /**
     * 舞台预览旋钮 `chase=1`：把这场战斗标成「被追击进入」（BGM 验收用）。
     * 正式流程没有这个参数——chase 由御膳房 `resolveEngagement()` / `enemy.caught`
     * 判定后写进 payload，见 `src/map/core/stealth.ts`。
     */
    if (
      context &&
      (encounterId === CH01_KITCHEN_BATTLE_ID || isCiningEncounter || isKunningEncounter) &&
      stageBoolParam(context, 'chase', false)
    ) {
      this.setup = { ...this.setup, chase: true };
    }

    /**
     * 角色进度只从 RunState 来：等级 → 属性、当前 HP 延续、活跃 buff 加暴击。
     *
     * 预览模式的取值优先级（2026-12-19 复核）：
     * 1. `carry.run`：从慈宁宫探索预览带着背包/等级/HP 进来的那份**内存周目**——战斗要真的读它，
     *    否则预览里换了装备/升了级打一场就退回 Lv.1 样本；
     * 2. 显式 `phase=victory` 的慈宁宫预览：换 `CINING_VICTORY_PREVIEW_LEVEL` 的演示队伍，
     *    靠正常 reducer 实打获胜（打不赢就退回重算的 mid）；
     * 3. 其余预览仍是 Lv.1 样本。
     * 三条都**不写盘**；正式流程的取值一个字没改。
     */
    const carriedRun = this.preview ? readCiningCarryRun(launch?.carry) : null;
    const wantsCiningVictoryPreview =
      this.preview && this.phaseParam === 'victory' && isCiningEncounter;
    const kunningCarriedRun =
      this.preview && isKunningId ? readKunningCarryRun(launch?.carry) : null;
    const wantsKunningBossVictoryPreview =
      this.preview && this.phaseParam === 'victory' && isKunningBoss;
    const previewRunBase =
      carriedRun ?? (wantsCiningVictoryPreview ? ciningVictoryPreviewRun() : previewRun());
    this.run = this.preview
      ? (kunningCarriedRun ??
          (wantsKunningBossVictoryPreview ? kunningBossVictoryPreviewRun() : previewRunBase))
      : loadRunState();
    const party = buildPartyFromRun(this.run, { slot: 'left' });
    if (this.setup.id === CH01_YANGXIN_BATTLE_ID) {
      this.setup = buildYangxinBattle(party, this.run.inventory);
    } else if (this.setup.id === CH01_KUNNING_GATE_BATTLE_ID) {
      this.setup = buildKunningGateBattle(party, this.run.inventory);
    } else if (this.setup.id === CH01_KUNNING_BOSS_BATTLE_ID) {
      this.setup = buildKunningBossBattle(party, this.run.inventory);
    } else {
      this.setup = {
        ...this.setup,
        party:
          this.setup.id === CH01_FIRST_BATTLE_ID
            ? party.map((unit) => ({ ...unit, skills: [], willMax: 0 }))
            : party,
        items: { ...this.run.inventory },
      };
    }

    /**
     * 遭遇战开战蚀变：每只梦域幻影按地图概率（当前御膳房/慈宁宫均 10%）独立变成
     * 三种普通矿工之一；`infiltrate=1/0` 预览旋钮可强制/关闭；seed 可复现。
     * 金殿第一场剧情战不走这里（`applyMinerInfiltration` 只认 kitchen/cining）。
     */
    {
      const rawInfiltrate = context ? stageParam(context, 'infiltrate') : undefined;
      const rate =
        rawInfiltrate === '1' || rawInfiltrate === 'true'
          ? 1
          : rawInfiltrate === '0' || rawInfiltrate === 'false'
            ? 0
            : undefined;
      this.setup = applyMinerInfiltration(
        this.setup,
        this.seed,
        rate === undefined ? {} : { rate },
      );
    }

    this.previewFacing = null;
    if (context) {
      const rawFacing = stageParam(context, 'facing');
      if (rawFacing !== undefined) {
        if (FACING_VALUES.includes(rawFacing as Facing8)) {
          this.previewFacing = rawFacing as Facing8;
        } else {
          console.warn(`[battle-ch01] 未知 facing=${rawFacing}，忽略`);
        }
      }
    }

    this.launchReturnTo =
      launch?.returnTo ??
      (this.isKunning
        ? 'kunning'
        : this.isCining
          ? 'cining'
          : this.isKitchen
            ? 'kitchen'
            : 'dorm');
    this.launchClearedEnemyId = launch?.clearedEnemyId ?? null;
    this.kitchenRecap = launch?.kitchenRecap;
    this.launchResumeAt = launch?.resumeAt ?? 'explore';
    this.launchPoint = launch?.point ?? null;
    this.launchPostgame = launch?.postgame === true;
    /**
     * 预览返场的判定：显式 `allowReturn`，或者「带 carry 的预览」——后者正是
     * `ch01-cining-scene` 从探索进战斗时发的那一份（standalone 舞台预览没有 carry）。
     * 这样即使调用方还没补新字段，探索预览也能立刻接着走；正式流程本来就走返场分支。
     */
    this.launchAllowReturn = launch?.allowReturn === true || (this.preview && launch?.carry !== undefined);

    if (this.preview && this.phaseParam !== 'opening') {
      // 坤宁宫 Boss 的蒋妃坐在 right，通用 mid 预览会把玩家也挪到 right 造成点位冲突；
      // 改用不挪位的真实 reducer 中局预览（left 站位、蒋妃仍在 right）。
      const kunningBossMid =
        this.setup.id === CH01_KUNNING_BOSS_BATTLE_ID && this.phaseParam === 'mid';
      this.state = kunningBossMid
        ? buildKunningBossMidPreview(this.setup, this.seed)
        : buildPreviewState(this.setup, this.phaseParam, this.seed);
      if (this.phaseParam === 'victory' && this.state.phase !== 'victory') {
        /**
         * 预览 victory 没打赢就**退回重算的 mid**——不把失败画成胜利（2026-12-19 复核）。
         *
         * 慈宁宫显式 victory 预览用的是演示等级队伍（`CINING_VICTORY_PREVIEW_LEVEL`），
         * 正常情况下能真赢；这里留兜底是给「换编制/换种子仍打不过」的将来兜底。
         * 金殿第一场没有「解」，`buildPreviewState` 本来就只会给中局。
         */
        console.warn('[battle-ch01] phase=victory 预览未能取胜，回退重算的 mid');
        this.phaseParam = 'mid';
        if (this.setup.id === CH01_KUNNING_BOSS_BATTLE_ID) {
          this.state = buildKunningBossMidPreview(this.setup, this.seed);
        } else {
          this.rebuildMidPreviewState();
        }
      }
      if (this.phaseParam === 'defeat' && this.state.phase !== 'defeat') {
        /**
         * 偏门突围战的防御推演先进入 `retreat`（牵制满后撤退，不是战败）：
         * 不把非战败终态当失败播死亡/失败卡，回退到重算的 mid。
         */
        console.warn('[battle-ch01] phase=defeat 预览未进入战败终态，回退重算的 mid');
        this.phaseParam = 'mid';
        if (this.setup.id === CH01_KUNNING_BOSS_BATTLE_ID) {
          this.state = buildKunningBossMidPreview(this.setup, this.seed);
        } else {
          this.rebuildMidPreviewState();
        }
      }
    } else {
      this.state = createBattle(this.setup, this.seed);
    }

    if (this.previewFacing) {
      const facing = this.previewFacing;
      this.state = {
        ...this.state,
        enemies: this.state.enemies.map((enemy, index) =>
          index === 0 ? { ...enemy, facing } : enemy,
        ),
      };
    }
  }

  /** victory 预览打输后的通用 mid 重算（坤宁宫 Boss 的 mid 另走不挪位版本）。 */
  private rebuildMidPreviewState(): void {
    this.state = buildPreviewState(this.setup, 'mid', this.seed);
  }

  override create(): void {
    this.resetRun();

    applyCamera(this);
    this.cameras.main.setBackgroundColor('#05060a');
    const plan = getViewportPlan();
    /**
     * 先按「兜底页眉底边」排一次盘：Compose 页面只读 `railHeight`（恒 64）这个常量，
     * 挂载完成后才量得到页眉的真实底边（含安全区）。量到之后再重排一次，
     * 让行动表/战场整段跟着页眉走——见 `planLayoutForHudHeader()`。
     */
    this.layout = planBattleLayout(plan.designWidth, plan.designHeight);
    this.knownEnemies = loadKnownEnemies();
    // Boss 登场信息（立绘与名字「蒋妃」已在屏幕上公开）：开场即标 known，避免全程被代承时图鉴永远 ？？？。
    for (const bossCodexId of bossCodexIdsOnSight(this.setup)) {
      const known = markEnemyKnown(bossCodexId, { preview: this.preview });
      this.knownEnemies = new Set([...this.knownEnemies, ...known]);
    }

    this.prepareTextures();
    // HUD 先挂载：页眉的底边（安全区把它推下来多少）只能从排好的页面上读。
    this.playerStatus = ref(this.playerUnit());
    this.guarding.value = this.playerUnit().guarding;
    super.create();
    this.reading.bind();
    this.guide = new Spotlight(this);
    this.layout = this.planLayoutForHudHeader(plan.designWidth, plan.designHeight);

    this.createBackdrop();
    this.createArena();
    this.createActors();
    this.createBarsAndRail();
    this.createSelectionPrompt();
    this.createTargetInfo();
    this.portrait = new DialoguePortrait(this, this.reduced);

    audioDirector.attach(this);
    // 对话期间「点屏幕任意位置 = 补全 / 继续」，与剧情对话同一套手感；
    // 顶栏按钮/弹窗由 `isPointerOnUiControl()` 先吃掉，不会把点按钮当成推进台词。
    this.input.on('pointerdown', this.onBattlePointerDown, this);
    this.input.on('pointermove', this.trackTap, this);
    window.addEventListener('touchstart', this.interruptMultiTouch, true);
    this.input.on('pointerupoutside', this.resetTap, this);
    this.input.keyboard?.on('keydown', this.resetTap, this);
    this.game.events.on(Phaser.Core.Events.BLUR, this.resetTap, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());

    // 有开场卡时，战斗曲等卡关掉再起播；开场卡期间沿用上一场景 BGM。
    const noIntro =
      this.context?.skip === true ||
      (this.preview &&
        (this.phaseParam === 'mid' ||
          this.phaseParam === 'extract' ||
          this.phaseParam === 'victory' ||
          this.phaseParam === 'defeat'));
    if (noIntro) this.startBattleBgm();

    this.syncActorPositions();
    this.clearTargeting();
    this.syncHud();
    this.installDebugHook();
    this.cameras.main.fadeIn(this.reduced ? 160 : 380, 5, 6, 10);

    if (this.state.phase === 'extract') {
      this.time.delayedCall(this.reduced ? 160 : 420, () => this.handleExtraction());
      return;
    }

    if (this.preview && this.phaseParam === 'defeat') {
      // 终局预览直接由防御推进，不经过事件演出。
      this.protocolStarted = !!this.setup.script && this.state.enemyActions >= this.setup.script.protocolAfterEnemyActions;
      this.hideSettlementHud();
      this.ended = true;
      this.actionsDisabled.value = true;
      this.playerActor?.die({ reduced: this.reduced, player: true });
      this.time.delayedCall(this.reduced ? 160 : 520, () => this.showDefeatOverlay());
      return;
    }
    if (this.preview && this.phaseParam === 'victory') {
      this.hideSettlementHud();
      this.ended = true;
      this.actionsDisabled.value = true;
      this.startVictoryBgm();
      for (const [id, actor] of this.enemyActors) {
        const enemy = this.unitById(id);
        if (!enemy || enemy.hp <= 0) actor.die({ reduced: this.reduced, player: false });
      }
      this.time.delayedCall(this.reduced ? 160 : 700, () => this.showVictoryOverlay());
      return;
    }

    if (this.preview && this.phaseParam === 'mid') {
      this.refreshTurnState();
      return;
    }

    if (this.context?.skip === true) {
      this.beginTurn();
      return;
    }

    if (this.encounterSpeed > 1 && seenBattles(this.preview).includes('opening')) {
      this.startBattleBgm();
      this.playOpeningInfiltrations(() => this.beginTurn());
      return;
    }
    this.time.delayedCall(this.reduced ? 120 : 380, () => this.showBattleIntro());
  }

  /**
   * 按**实测页眉底边**重排战场。
   *
   * 为什么不能直接用常量：页眉（地点 / 「第 N 动 · 敌方 M」/ 副标题）是 Compose 排的，
   * 它的 y 起点 = UI 根的安全区 padding（安卓全屏 + 状态栏/刘海约 50 CSS px ≈ 70–90 设计 px）。
   * 行动表是原生层、按设计坐标画，两边一旦不同源就叠字（2026-12-05 邮件 uid=237：
   * 手机版左上角行动列表压住地点/目标/副标题）。
   *
   * 这里只在 `create()` 里算一次：安全区/字号变化都会重建场景（`watchViewport`）。
   */
  private planLayoutForHudHeader(width: number, height: number): BattleLayout {
    return planBattleLayout(width, height, { headerBottom: this.measureHudHeaderBottom() });
  }

  /**
   * 页眉（含上下内边距）的底边，设计 px；量不到返回 `undefined`（layout 用兜底值）。
   *
   * Compose 的坐标是**页面局部**的，沿 `parentContainer` 一路把 y 加完才是设计坐标；
   * UI 根把安全区写成自己的 padding，所以这一路加完就已经包含 top inset。
   */
  private measureHudHeaderBottom(): number | undefined {
    const header = this.hudHeader;
    if (!header) return undefined;
    let bottom = header.y + header.height;
    let node: Phaser.GameObjects.Container | null = header.parentContainer;
    while (node) {
      bottom += node.y;
      node = node.parentContainer;
    }
    if (!Number.isFinite(bottom) || bottom <= 0) return undefined;
    return Math.round(bottom);
  }

  override update(_time: number, delta: number): void {
    // 等 HUD 绑定和本次回合的 busy / 禁用状态一起落定，再看玩家实际能做什么。
    if (this.guidePending) {
      this.guidePending = false;
      this.offerBattleGuide();
    }
    if (!this.talkPlayer || this.menuModal?.open === true) return;
    const dt = Math.min(50, Math.max(0, delta));
    if (this.reading.pressed) return;
    this.handleTalkEvents(this.talkPlayer.tick(dt));
  }

  protected content(): void {
    // 页眉 widget 留一手：`create()` 在挂载后量它的底边来排行动表（安全区/字号都走这条）。
    this.hudHeader = buildBattleHud({
      scene: this,
      turnLabel: this.turnLabel,
      player: this.playerStatus,
      buffs: this.run.activeBuffs,
      onStatus: () => this.openStatus(),
      guarding: this.guarding,
      hintText: this.hintText,
      logText: this.logText,
      onLog: () => this.openLog(),
      cancelIcon: this.cancelIcon,
      attackLabel: this.attackLabel,
      confirming: this.confirming,
      reduced: this.reduced,
      moveLabel: this.moveLabel,
      actionsDisabled: this.actionsDisabled,
      attackDisabled: this.attackDisabled,
      guardDisabled: this.guardDisabled,
      itemDisabled: this.itemDisabled,
      waitDisabled: this.waitDisabled,
      railHeight: this.layout.railHeight,
      onAttack: () => this.onAttack(),
      onMove: () => this.onMove(),
      onGuard: () => this.playerAction({ kind: 'guard' }),
      onItem: () => this.onItem(),
      onWait: () => this.playerAction({ kind: 'wait' }),
      onCodex: () => this.openCodex(),
      onMenu: () => {
        audioDirector.playClick();
        this.openMenu();
      },
      location: this.isYangxin ? '梦域 / 养心殿' : this.isKunning
        ? '梦域 / 坤宁宫'
        : this.isCining
          ? '梦域 / 慈宁宫'
          : this.isKitchen
            ? '梦域 / 御膳房'
            : '梦域 / 金殿',
      subtitle: this.hudSubtitle(),
      dialogue: {
        speaker: this.talkSpeaker,
        tone: this.talkTone,
        text: this.talkText,
        hint: this.talkHint,
        pageIndex: this.talkPageIndex,
        largeDialogue: this.largeDialogue,
        pageCount: this.talkPageCount,
        visible: this.talkVisible,
      },
    }).header;
  }

  /** 旧三场（金殿/御膳房/慈宁宫）的副标题原文不变；坤宁宫按 setup.id 分三档。 */
  private defaultHudSubtitle(): { readonly subtitle: string } {
    return {
      subtitle: this.isEncounterBattle ? '遭遇战 · 十一点位' : '剧情战 · 十一点位',
    };
  }

  private hudSubtitle(): string {
    if (this.isYangxin) return '精英战 · 丹陛玉院';
    if (this.isKunningGate) return '突围战 · 十一点位';
    if (this.isKunningBoss) return 'Boss 战 · 十一点位';
    return this.defaultHudSubtitle().subtitle;
  }

  /** 旧战斗和养心殿的菜单可用性与场景名；坤宁宫走独立分支。 */
  private legacyMenuInfo(): {
    readonly module: 'battleCining' | 'battleKitchen' | 'battleCh01' | 'battleYangxin';
    readonly sceneLabel: string;
  } {
    if (this.isYangxin) return { module: 'battleYangxin', sceneLabel: '养心殿 · 精英战' };
    return {
      module: this.isCining ? 'battleCining' : this.isKitchen ? 'battleKitchen' : 'battleCh01',
      sceneLabel: this.isCining
        ? '慈宁宫 · 遭遇战'
        : this.isKitchen
          ? '御膳房 · 遭遇战'
          : '梦域 · 遭遇战',
    };
  }

  /** 旧战斗失败卡的唤醒文案（原文保留；坤宁宫固定「回坤宁宫」）。 */
  private legacyWakeLabel(): { readonly wakeLabel: string } {
    return {
      wakeLabel: this.isCining ? '回慈宁宫' : this.isEncounterBattle ? '重来' : '醒来',
    };
  }

  // ------------------------------------------------------------------ 场景搭建

  private resetRun(): void {
    this.runId = this.lifecycle.beginRun();
    this.busy = false;
    this.ended = false;
    this.actionSpeed = 1;
    this.previousEnemy = false;
    this.settlement = null;
    this.runBeforeSettlement = null;
    this.settlementDrops = EMPTY_DROPS;
    this.pendingSettlement = null;
    this.settlementSaveModal = null;
    this.battleSettled = false;
    this.victoryBgmStarted = false;
    this.defeatBgmStarted = false;
    this.transitioning = false;
    this.introOpen = false;
    this.guide?.destroy();
    this.guide = null;
    this.guidePending = false;
    this.moveMode = false;
    this.battleBgmStarted = false;
    this.firstBattleAttackLocked = false;
    this.recentSkill = null;
    this.cancelIcon.value = null;
    this.firstBattleTalkRequested = null;
    this.firstBattleTalkPending = null;
    this.firstBattleMoveTalked = false;
    this.firstBattleGuardTalked = false;
    this.bossTalkAPlayed = false;
    this.bossTalkBPlayed = false;
    this.bossTalkAAtPlayerActions = 0;
    this.retreatSettledRun = null;
    this.extractionStarted = false;
    this.eliteHitTalked = false;
    this.extractionRun = null;
    this.retreatSaveCommitted = false;
    this.talkSequenceToken = null;
    this.talkSkipRemainingLines = false;
    this.clearBattleTalkCues();
    this.talkSkipContainer?.destroy();
    this.talkSkipContainer = null;
    this.talkSkipBounds = null;
    this.gateRetreatStarted = false;
    this.gateRetreatReturning = false;
    this.lastRedirect = null;
    this.talkPlayer = null;
    this.talkDone = null;
    this.talkTyped = 0;
    this.talkVisible.value = false;
    // 页眉 widget 每次 create() 都会重建（场景实例复用），这里先清掉上一次的引用。
    this.hudHeader = null;
    this.selectedTargetId = null;
    this.targetingSkillId = null;
    this.playerStrikeHold = null;
    this.introModal = null;
    this.defeatModal = null;
    this.victoryModal = null;
    this.exitModal = null;
    this.menuModal = null;
    this.skillModal = null;
    this.codexModal = null;
    this.playerActor = null;
    this.enemyActors.clear();
    this.infiltrationsRevealed.clear();
    this.enemyIndex.clear();
    this.enemyTargetZones.clear();
    this.highlightGraphics = null;
    this.targetRingTween?.remove();
    this.targetRingTween = null;
    this.targetRingGraphics = null;
    this.targetNameText?.setVisible(false);
    this.targetNameText = null;
    this.targetHpBar?.setVisible(false);
    this.targetHpBar = null;
    this.targetHpFillTween?.stop();
    this.targetHpFillTween = null;
    this.targetHpFill?.setVisible(false);
    this.targetHpFill = null;
    this.playerHpFillTween?.stop();
    this.playerHpFillTween = null;
    this.playerHpHideTimer?.remove();
    this.playerHpHideTimer = null;
    this.playerHpBar?.setVisible(false);
    this.playerHpBar = null;
    this.playerHpFill?.setVisible(false);
    this.playerHpFill = null;
    this.validTargetsTween?.remove();
    this.validTargetsTween = null;
    this.validTargetsGraphics = null;
    this.invalidRingTween?.stop();
    this.invalidRingTween = null;
    this.invalidPromptTween?.stop();
    this.invalidPromptTween = null;
    this.invalidRingGraphics = null;
    this.selectionPrompt = null;
    this.railTitle = null;
    this.protocolStarted = false;
    this.protocolText = null;
    this.orderChips.length = 0;
    this.railTrack = null;
    this.displayedOrder = [];
    this.orderSettled = false;
    this.railTween = null;
    this.slotZones.clear();
    for (const object of this.fx) object.destroy();
    this.fx.length = 0;
  }

  private prepareTextures(): void {
    // 空手三张与匕首四张都按 LINEAR 扫一遍：哪个套餐真的在包里有图，
    // `setLinearTextures` 会自己跳过不存在的 key（金殿包没有匕首图）。
    setLinearTextures(this, [
      BATTLE_ASSET_KEYS.player.idleRight,
      BATTLE_ASSET_KEYS.player.guardRight,
      BATTLE_ASSET_KEYS.player.attackRight,
      BATTLE_PLAYER_FORMS.dagger.idleKey,
      BATTLE_PLAYER_FORMS.dagger.guardKey,
      BATTLE_PLAYER_STRIKES['dagger-jab'].key,
      BATTLE_PLAYER_STRIKES['dagger-dissolve'].key,
      BATTLE_ASSET_KEYS.stage.kitchenHall,
      BATTLE_ASSET_KEYS.stage.ciningCourt,
      BATTLE_ASSET_KEYS.stage.kunningCourt,
      BATTLE_ASSET_KEYS.stage.yangxinCourt,
      BATTLE_HEAD_KEYS.eliteChu,
      ...Object.values(BATTLE_ELITE_CHU_ART.dirs),
      ...Object.values(BATTLE_ELITE_CHU_ATTACKS).map(strip => strip.key),
    ]);
    // 新八向是 HD 插画（不是 2× 像素图），按 LINEAR 采样；旧单面兜底保持 NEAREST。
    setLinearTextures(this, [
      BATTLE_ASSET_KEYS.miner.dirs.down,
      BATTLE_ASSET_KEYS.miner.dirs.up,
      BATTLE_ASSET_KEYS.miner.dirs.left,
      BATTLE_ASSET_KEYS.miner.dirs.right,
      BATTLE_ASSET_KEYS.miner.dirs.downLeft,
      BATTLE_ASSET_KEYS.miner.dirs.downRight,
      BATTLE_ASSET_KEYS.miner.dirs.upLeft,
      BATTLE_ASSET_KEYS.miner.dirs.upRight,
    ]);
    // 蒋妃战斗八向（坤宁宫 Boss）：HD 插画，按 LINEAR 采样；缺图时 enemyArtFor 回落 guard。
    setLinearTextures(
      this,
      FACING_VALUES.map((value) => BATTLE_ASSET_KEYS.jiangfei.dirs[value]),
    );
    setPixelTextures(this, [BATTLE_ASSET_KEYS.miner.fallback]);
    // 头像 chip 是 HD 插画，128→44 属于非整数缩放，必须 LINEAR。
    setLinearTextures(this, [
      BATTLE_HEAD_KEYS.zhou,
      BATTLE_HEAD_KEYS.miner,
      BATTLE_HEAD_KEYS.cook,
      BATTLE_HEAD_KEYS.jiangfei,
      BATTLE_HEAD_KEYS.xiaobai,
    ]);
  }

  private createBackdrop(): void {
    const plan = getViewportPlan();
    const hallKey = this.isYangxin ? BATTLE_ASSET_KEYS.stage.yangxinCourt : this.isKunning
      ? BATTLE_ASSET_KEYS.stage.kunningCourt
      : this.isCining
        ? BATTLE_ASSET_KEYS.stage.ciningCourt
        : this.isKitchen
          ? BATTLE_ASSET_KEYS.stage.kitchenHall
          : BATTLE_ASSET_KEYS.stage.minerHall;
    if (!addCoverImage(this, hallKey)) {
      // 底图缺失时的兜底：慈宁宫是露天青砖庭院，用冷一点的石灰底，别退回灶房的暖褐。
      const fallbackColor = this.isKunning
        ? 0x2c2420
        : this.isCining
          ? 0x2a2d28
          : this.isKitchen
            ? 0x211812
            : 0x1a1012;
      this.add
        .rectangle(0, 0, plan.designWidth, plan.designHeight, fallbackColor)
        .setOrigin(0, 0)
        .setDepth(LAYERS.background);
    }
    // 黑罩只做「把画面压进夜里」这件事：0.32 会把暖色地面光洗成灰，0.18 才留得住灶火色。
    this.add
      .rectangle(0, 0, plan.designWidth, plan.designHeight, INK, 0.18)
      .setOrigin(0, 0)
      .setDepth(LAYERS.props);

    if (this.isYangxin && this.textures.exists(PALACE_ASSET_KEYS.characters.zhengDown)) {
      // 落点避开 promptLane（回合横幅/选目标红字/技能名共用带），见 planYangxinEmperor 注释。
      const backdrop = planYangxinEmperor(this.layout, this.promptLaneY());
      const emperor = this.add.image(plan.designWidth / 2, backdrop.y, PALACE_ASSET_KEYS.characters.zhengDown)
        .setOrigin(0.5, 1).setDepth(LAYERS.props + 3).setTint(0xffc7a2);
      emperor.setScale(backdrop.height / emperor.height);
    }

    this.fx.push(
      // 斜光束用 `battle-fx` 的 `lightBeam`（canvas 软边贴图）：`fx-kit` 的 `addLightShaft` 在 Phaser 4 下
      // 每片被填成三角形，alpha 一提亮就是一排锯齿（见 `lightBeam` 的注释）。0.1 看不见，0.34 才读得出「一束光斜下来」。
      lightBeam(this, {
        x: plan.designWidth * 0.5,
        y: 40,
        width: 440,
        height: 980,
        angleDeg: this.isKunning ? -5 : this.isCining ? -10 : this.isKitchen ? -6 : 8,
        // 慈宁宫是日光（暖白）；御膳房是灶火（暖橙）；坤宁宫是暖金/粉白（宫灯与花影）；金殿是月光（淡金）。
        color: this.isYangxin ? 0xff4b43 : this.isKunning
          ? 0xffe2c4
          : this.isCining
            ? 0xffe8c4
            : this.isKitchen
              ? 0xffc98a
              : 0xffdfa0,
        alpha: 0.34,
        reduced: this.reduced,
        depth: LAYERS.props + 2,
      }),
      addVignette(this, { alpha: 0.34 }),
      addDustMotes(this, {
        x: 40,
        y: plan.designHeight * 0.24,
        width: plan.designWidth - 80,
        height: plan.designHeight * 0.46,
        count: 24,
        seed: this.seed ^ hashSeed('battle.v3.arena'),
        color: this.isKunning
          ? 0xe8c8b8
          : this.isCining
            ? 0xd9d2be
            : this.isKitchen
              ? 0xd8a76a
              : 0xd8b76a,
        alpha: 0.5,
        reduced: this.reduced,
        depth: LAYERS.effects - 40,
      }),
    );
  }

  private createArena(): void {
    this.highlightGraphics = this.add.graphics().setDepth(slotHighlightDepth(false));
    this.targetRingGraphics = this.add
      .graphics()
      .setDepth(LAYERS.markers + 5)
      .setVisible(false);
    this.invalidRingGraphics = this.add
      .graphics()
      .setDepth(LAYERS.markers + 6)
      .setVisible(false);
    this.validTargetsGraphics = this.add
      .graphics()
      .setDepth(LAYERS.markers + 4)
      .setVisible(false);
    if (this.reduced) {
      this.validTargetsGraphics.setAlpha(0.9);
    } else {
      this.validTargetsTween = this.tweens.add({
        targets: this.validTargetsGraphics,
        alpha: { from: 0.72, to: 1 },
        duration: 650,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
    if (this.reduced) {
      this.targetRingGraphics.setAlpha(0.95);
    } else {
      this.targetRingTween = this.tweens.add({
        targets: this.targetRingGraphics,
        alpha: { from: 0.72, to: 1 },
        duration: 650,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // 点位本身不常显：只保留不可见的**圆形**点击区（圆底贴脚底，2r <= spacing 保证不重叠）；
    // 地面圈只在 moveMode/落点选择时画。
    const hit = slotHitCircle(this.layout.spacing);
    for (const slot of SLOT_ORDER) {
      const point = this.layout.slots[slot];
      const zone = this.add
        .zone(point.x, point.y - hit.offsetY, hit.radius * 2, hit.radius * 2)
        .setOrigin(0.5)
        .setDepth(LAYERS.input)
        .setInteractive(
          new Phaser.Geom.Circle(hit.radius, hit.radius, hit.radius),
          Phaser.Geom.Circle.Contains,
        );
      zone.input!.cursor = 'pointer';
      zone.on('pointerdown', () => this.onSlotPointer(slot));
      zone.input!.enabled = false;
      this.slotZones.set(slot, zone);
    }
  }

  /**
   * 横幅 / 浮动提示 / 选目标红字的共用落点（设计 y）。
   *
   * 旧版钉在 `designH × 0.3 / 0.42`，正好压在上排角色的头上。现在放在
   * **`fieldTop` 与上排头顶之间**：上排头顶 = 上排脚底 − 最高怪物（200 设计 px）。
   * 两种视口都量得出（1200×648 的短屏也在 rail 下方留得住），不写死比例。
   */
  private promptLaneY(): number {
    const slots = this.layout.slots;
    const upperFeet = Math.min(
      slots.upperFarLeft.y,
      slots.upperLeft.y,
      slots.upperRight.y,
      slots.upperFarRight.y,
    );
    const top = this.layout.fieldTop + 22;
    const bottom = upperFeet - BATTLE_LAYOUT.enemyHeight - 14;
    if (bottom <= top) return top;
    return Math.round((top + bottom) / 2);
  }

  private createSelectionPrompt(): void {
    const plan = getViewportPlan();
    this.selectionPrompt = makeSceneText(
      this,
      plan.designWidth / 2,
      this.promptLaneY(),
      '请选择移动位置',
      {
        size: 32,
        color: DANGER,
        depth: LAYERS.effects + 70,
        stroke: 6,
        bold: true,
      },
    ).setVisible(false);
  }

  /** 选中目标头顶的名字和血条；单独一层，只有选中目标时显示。 */
  private createTargetInfo(): void {
    this.targetHpBar = this.add
      .graphics()
      .setDepth(LAYERS.effects + 19)
      .setVisible(false);
    this.targetHpFill = this.add
      .rectangle(0, 0, 1, 8, DANGER, 0.95)
      .setOrigin(0, 0.5)
      .setDepth(LAYERS.effects + 20)
      .setVisible(false);
    this.targetNameText = makeSceneText(this, 0, 0, '', {
      size: 18,
      color: PAPER,
      align: 'center',
      originX: 0.5,
      originY: 1,
      depth: LAYERS.effects + 21,
      stroke: 4,
      bold: true,
    }).setVisible(false);

    this.playerHpBar = this.add
      .graphics()
      .setDepth(LAYERS.effects + 19)
      .setVisible(false);
    this.playerHpFill = this.add
      .rectangle(0, 0, 1, 8, DANGER, 0.95)
      .setOrigin(0, 0.5)
      .setDepth(LAYERS.effects + 20)
      .setVisible(false);
  }

  private createActors(): void {
    const player = this.playerUnit();
    this.playerActor = new BattleActor(
      this,
      this.playerArt(),
      this.layout.slots[player.slot],
      { reduced: this.reduced, maxFeetY: this.layout.fieldBottom },
    );
    this.playerActor.setMirror(this.playerFlipForSlot(player.slot));

    this.state.enemies.forEach((enemy, index) => {
      this.enemyIndex.set(enemy.id, index + 1);
      const point = this.layout.slots[enemy.slot];
      const original = this.shouldPlayOpeningInfiltrations()
        ? this.openingInfiltrations().find((entry) => entry.enemyId === enemy.id)
        : undefined;
      const actor = new BattleActor(
        this,
        this.enemyArtFor(original?.fromArt ?? enemy.art, enemy.facing ?? 'left'),
        point,
        {
        reduced: this.reduced,
        maxFeetY: this.layout.fieldBottom,
        },
      );
      actor.setFacing(enemy.facing ?? 'left');
      actor.setPosition(point.x, point.y);
      this.enemyActors.set(enemy.id, actor);
    });
  }

  private createBarsAndRail(): void {
    const railTop = this.layout.railTop;

    this.railTitle = makeSceneText(this, RAIL_TITLE.x, railTop + 10, RAIL_TITLE.text, {
      size: RAIL_TITLE.size,
      color: GOLD,
      align: 'left',
      originX: 0,
      originY: 0,
      depth: LAYERS.effects,
      stroke: 4,
      bold: true,
    });
    // 清除协议倒计时是唯一保留的战场文字提示（非意图）。
    this.protocolText = makeSceneText(this, 696, railTop + 10, '', {
      size: 14,
      color: DANGER,
      align: 'right',
      originX: 1,
      originY: 0,
      depth: LAYERS.effects,
      stroke: 4,
      bold: true,
    });
    this.createOrderChips();

    // 敌人点击区保持不可见；场上不画名字/HP/意图/目标圈。
    for (const enemy of this.state.enemies) this.ensureTargetZone(enemy);
  }

  /** 敌人点击区（援军入场时也要补一个，否则新怪点不到）。 */
  private ensureTargetZone(unit: BattleUnit): void {
    if (this.enemyTargetZones.has(unit.id)) return;
    const point = this.layout.slots[unit.slot];
    const size = enemyTargetSize(this.layout.spacing);
    const zone = this.add
      .zone(point.x, point.y + size.bottom, size.halfWidth * 2, size.height)
      .setOrigin(0.5, 1)
      .setDepth(LAYERS.input + 2)
      .setInteractive({ useHandCursor: true });
    const targetAt = (pointer: Phaser.Input.Pointer) => {
      // 斜邻敌人的身体热区可能压住上一排脚下标记，点标记时优先交给其主人。
      const feet = this.livingEnemies().find(enemy => {
        const at = this.enemyPoint(enemy);
        return Math.abs(pointer.worldX - at.x) <= size.halfWidth &&
          Math.abs(pointer.worldY - at.y) <= size.bottom;
      });
      return feet?.id ?? unit.id;
    };
    zone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const id = targetAt(pointer);
      if (!this.singlePress(pointer)) {
        this.resetTap();
        return;
      }
      if (id === this.selectedTargetId && controlSettings(this.preview).doubleTapAttack &&
          !this.hasBattleModal() && !this.menuModal?.open && !this.busy && !this.talkVisible.value &&
          this.attackTarget()) {
        this.doubleTap.begin(this.tapPoint(pointer, id));
      } else {
        this.resetTap();
        this.onEnemyPointer(id);
      }
    });
    zone.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      const id = targetAt(pointer);
      if (pointer.wasCanceled || id !== this.selectedTargetId || !this.attackTarget() ||
          this.menuModal?.open || this.talkVisible.value || !this.targetingSkillId ||
          !controlSettings(this.preview).doubleTapAttack) {
        this.resetTap();
        return;
      }
      if (this.doubleTap.release(this.tapPoint(pointer, id))) this.onAttack();
    });
    this.enemyTargetZones.set(unit.id, zone);
  }

  /** 图鉴按「类型」记：`cook-phantom#2` → `cook-phantom`。 */
  private codexKeyOf(id: string): string {
    return this.unitById(id)?.codexId ?? id;
  }

  /** 命中（或代承命中）解锁图鉴：同时标实际承伤者与代承来源（蒋妃），预览只更新内存。 */
  private markUnitAndSourceKnown(targetId: string, redirectedFrom?: string): void {
    const ids = redirectedFrom === undefined ? [targetId] : [targetId, redirectedFrom];
    for (const id of ids) {
      const known = markEnemyKnown(this.codexKeyOf(id), { preview: this.preview });
      this.knownEnemies = new Set([...this.knownEnemies, ...known]);
    }
  }

  /**
   * 援军入场：场边走进来 + 落地闪一下。
   *
   * 新怪在 state 里已经占好点位（`promoteReserve` 算的），这里只负责表现：
   * 先把它摆到舞台外，再补间到点位。`reduced` 直接落位。
   */
  private animateReinforce(
    event: Extract<BattleEvent, { kind: 'reinforce' }>,
    next: () => void,
  ): void {
    const unit = this.unitById(event.actorId);
    if (!unit) {
      next();
      return;
    }
    let actor = this.enemyActors.get(unit.id);
    if (!actor) {
      const point = this.layout.slots[unit.slot];
      this.enemyIndex.set(unit.id, this.enemyIndex.size + 1);
      actor = new BattleActor(this, this.enemyArt(unit), point, {
        reduced: this.reduced,
        maxFeetY: this.layout.fieldBottom,
      });
      actor.setFacing(unit.facing ?? 'left');
      this.enemyActors.set(unit.id, actor);
      this.ensureTargetZone(unit);
      const plan = getViewportPlan();
      const offStageX = point.x < plan.designWidth / 2 ? -170 : plan.designWidth + 170;
      actor.setPosition(offStageX, point.y);
    }
    const point = this.layout.slots[unit.slot];
    this.playSfx(BATTLE_ASSET_KEYS.sfx.blink, 0.34, 1.15);
    if (this.reduced) {
      actor.setPosition(point.x, point.y);
      actor.flash(0xffffff, 90);
      next();
      return;
    }
    this.moveActorFeet(actor, point, 460, 'Quad.easeOut', () => {
      actor?.flash(0xffffff, 90);
      next();
    });
  }

  /**
   * 蒋妃「爱妃懿旨」召唤入场（坤宁宫 Boss 战）。
   *
   * 新单位在 `state.enemies` 里已经占好点位（core 选的 `event.slot`），这里从
   * 光柱里显形、落位到 `unit.slot`；播完由 step 队列继续后续事件。
   */
  private animateSummon(
    event: Extract<BattleEvent, { kind: 'summon' }>,
    next: () => void,
  ): void {
    const unit = this.state.enemies.find((entry) => entry.id === event.unitId);
    if (!unit) {
      next();
      return;
    }
    const point = this.layout.slots[unit.slot];
    let actor = this.enemyActors.get(unit.id);
    if (!actor) {
      this.enemyIndex.set(unit.id, this.enemyIndex.size + 1);
      actor = new BattleActor(this, this.enemyArt(unit), point, {
        reduced: this.reduced,
        maxFeetY: this.layout.fieldBottom,
      });
      actor.setFacing(unit.facing ?? 'left');
      actor.setPosition(point.x, point.y);
      actor.display.setAlpha(0);
      this.enemyActors.set(unit.id, actor);
      this.ensureTargetZone(unit);
    }
    const summoned = actor;
    this.playSfx(BATTLE_ASSET_KEYS.sfx.blink, 0.52, 1.08);
    this.floatLabel(resolveSkill('jiangfei.yizhi').name, point.x, point.y - 196, GOLD);
    // 光柱：逐层叠出的暖金/粉白光幕（临时对象，播完销毁；reduced 只保留静态环与闪白）。
    const pillar = this.add.graphics().setDepth(LAYERS.effects + 4);
    for (let layer = 0; layer < 6; layer += 1) {
      pillar.fillStyle(layer % 2 === 0 ? 0xffe2c4 : 0xffc9d8, 0.16 * (1 - layer / 7));
      pillar.fillRoundedRect(
        point.x - 34 - layer * 5,
        point.y - 300 + layer * 40,
        68 + layer * 10,
        46,
        14,
      );
    }
    impactRing(this, point.x, point.y - 16, {
      color: 0xffe2c4,
      radius: 78,
      ms: 360,
      reduced: this.reduced,
      depth: LAYERS.effects + 2,
    });
    if (this.reduced) {
      pillar.destroy();
      summoned.display.setAlpha(1);
      summoned.flash(0xffffff, 90);
      this.syncHud();
      this.time.delayedCall(100, next);
      return;
    }
    hitBurst(this, point.x, point.y - 110, {
      color: 0xffe2c4,
      reduced: false,
      seed: this.seed + this.state.seq + this.enemyActors.size,
      depth: LAYERS.effects + 6,
    });
    this.tweens.add({
      targets: pillar,
      alpha: 0,
      duration: 460,
      ease: 'Sine.easeOut',
      onComplete: () => pillar.destroy(),
    });
    this.syncHud();
    this.tweens.add({
      targets: summoned.display,
      alpha: 1,
      duration: 260,
      ease: 'Quad.easeOut',
      onComplete: () => {
        summoned.flash(0xffffff, 90);
        if (this.lifecycle.isLive(this.runId)) next();
      },
    });
  }

  /**
   * 突围战撤退（`phase='retreat'`）：只播 1-D 三句对白并自动返场，
   * **不走** `settleBattleOnce`（不判战败、不发经验/掉落、不播胜败曲、不出结算面板）。
   */
  private handleKunningRetreat(): void {
    if (!this.isKunningGate || this.ended) return;
    if (!shouldPlayGateRetreat(this.state.phase, this.gateRetreatStarted)) return;
    this.gateRetreatStarted = true;
    this.busy = true;
    this.actionsDisabled.value = true;
    this.transitioning = true;
    this.setMoveMode(false);
    this.clearTargeting();
    this.syncHud();
    this.startKunningBattleTalk('gateRetreat', () => {
      if (!this.lifecycle.isLive(this.runId)) return;
      this.finishGateRetreatReturn();
    });
  }

  /** 5-C：剧情命令、绝命双锯、撤离对白分别等待完成；跳过不改变抽离结局。 */
  private handleExtraction(): void {
    if (this.extractionStarted || this.ended || this.state.phase !== 'extract') return;
    this.extractionStarted = true;
    this.busy = true;
    this.actionsDisabled.value = true;
    this.clearTargeting();
    this.setMoveMode(false);
    this.syncActorPositions();
    this.syncHud();
    const runId = this.runId;
    this.showFirstBattleLines(CHU_ORDER_LINES, () => {
      const finale = planExtremeDodge(this.state, this.setup);
      this.state = finale.state;
      this.playerActor?.setPose('idle');
      this.showTurnBanner(resolveSkill(this.setup.extraction!.finisherSkillId).name, 'danger');
      this.enemyActorFor(ELITE_CHU_ID)?.flash(0xff362d, this.reduced ? 80 : 380);
      this.time.delayedCall(this.reduced ? 100 : 480, () => {
        if (!this.lifecycle.isLive(runId)) return;
        this.playSteps(finale.events, () => {
          this.syncActorPositions();
          this.showFirstBattleLines(CHU_EXTRACTION_LINES, () => {
            this.ended = true;
            this.hideSettlementHud();
            this.playSfx('audio.sfx.yangxin_extract', 0.94);
            bgmManager.stop(180);
            const duration = this.reduced ? 140 : 630;
            if (!this.reduced && this.playerActor) {
              const { x, y } = this.playerActor.position;
              const column = this.add.rectangle(x, y, 56, y + 100, 0xfff8dd, 0.78)
                .setOrigin(0.5, 1).setDepth(LAYERS.effects + 30);
              this.tweens.add({ targets: column, scaleX: 9, alpha: 0, duration });
            }
            this.cameras.main.fadeOut(duration, 255, 255, 255);
            this.time.delayedCall(duration + 36, () => {
              if (this.lifecycle.isLive(runId)) void this.returnFromExtraction();
            });
          });
        });
      });
    });
  }

  /** 进度写入失败或切场 busy 时重用同一结算结果，不再扣道具或发奖。 */
  private async returnFromExtraction(): Promise<void> {
    if (this.transitioning || !this.lifecycle.isLive(this.runId)) return;
    this.transitioning = true;
    const runId = this.runId;
    const fail = (): void => {
      if (!this.lifecycle.isLive(runId)) return;
      this.transitioning = false;
      this.presentSettlementSaveFailure('extract');
    };
    this.extractionRun ??= settleYangxinExtraction(this.run, this.state);
    if (!this.preview && !this.battleSettled) {
      if (!saveRunState(this.extractionRun)) return fail();
      this.battleSettled = true;
    }
    this.run = this.extractionRun;
    if (!this.preview && loadProgress()?.checkpoint !== 'yangxin.done' &&
      !saveProgress('yangxin.after', { preview: this.preview })) return fail();
    try {
      const result = await enterModule(this, 'ch01Dorm', {
        resume: 'afterYangxin', preview: this.preview, seed: this.seed, run: this.run, outcome: 'extract',
      });
      if (!result.ok) fail();
    } catch (error) {
      console.warn('[battle] 无法返回现实寝室', error);
      fail();
    }
  }

  /**
   * 突围撤退周目结算（幂等）：扣本场已用道具、写回当前 HP、持续 buff 场次 −1，不发经验/掉落。
   *
   * 正式流程写盘失败返回 null（不更新 this.run、不带未保存周目返场）；
   * 保留同一份 `retreatSettledRun`，重试只重写盘，不重复结算。
   */
  private retreatRunForReturn(): RunStateV1 | null {
    if (!this.retreatSettledRun) {
      this.retreatSettledRun = settleBattleRetreatOnce(this.run, this.state, null);
    }
    if (!this.preview && !this.retreatSaveCommitted) {
      if (!saveRunState(this.retreatSettledRun)) return null;
      this.retreatSaveCommitted = true;
    }
    this.run = this.retreatSettledRun;
    return this.retreatSettledRun;
  }

  /** 1-D 对白播完：隐藏战斗 HUD，白闪 + 淡出后回坤宁宫探索（reduced 走短闪）。 */
  private finishGateRetreatReturn(): void {
    if (this.ended || this.gateRetreatReturning) return;
    this.gateRetreatReturning = true;
    this.ended = true;
    this.busy = true;
    this.actionsDisabled.value = true;
    this.hideSettlementHud();
    this.playSfx(BATTLE_ASSET_KEYS.sfx.blink, 0.55, 1.15);
    const runId = this.runId;
    const camera = this.cameras.main;
    if (this.reduced) {
      camera.flash(120, 255, 255, 255);
      this.time.delayedCall(160, () => {
        if (this.lifecycle.isLive(runId)) this.returnFromGateRetreat();
      });
      return;
    }
    camera.flash(160, 255, 255, 255);
    camera.fadeOut(300, 255, 255, 255);
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (this.lifecycle.isLive(runId)) this.returnFromGateRetreat();
    });
  }

  /** 突围战撤退返场 payload（与 Kunning 场景约定：outcome='retreat' / victory=false）。 */
  private returnFromGateRetreat(): void {
    if (!this.lifecycle.isLive(this.runId)) return;
    const settledRun = this.retreatRunForReturn();
    if (!settledRun) {
      this.presentSettlementSaveFailure('retreat');
      return;
    }
    void enterModule(this, 'ch01Kunning', {
      retry: 'explore',
      victory: false,
      retreat: true,
      outcome: 'retreat',
      battleId: CH01_KUNNING_GATE_BATTLE_ID,
      cleared: [],
      point: this.launchPoint ?? undefined,
      carry: { ...(this.kunningLaunch?.carry ?? {}), run: settledRun },
      preview: this.preview,
    });
  }

  // ------------------------------------------------------------------ 行动表 chip

  private createOrderChips(): void {
    // 底衬轨道在 chip 之下（+13 < +14）：一条墨色药丸把头像串成一排，而不是散在背景上。
    this.railTrack = this.add.graphics().setDepth(LAYERS.effects + 13);
    for (let index = 0; index < RAIL_CHIP.pool; index += 1) {
      const ring = this.add.graphics();
      const head = this.add
        .image(0, 0, '__DEFAULT')
        .setDisplaySize(RAIL_CHIP.diameter, RAIL_CHIP.diameter)
        .setVisible(false);
      const fallback = makeSceneText(this, 0, 0, '', {
        size: 15,
        color: PAPER,
        depth: LAYERS.effects + 14,
        stroke: 3,
        bold: true,
      }).setVisible(false);
      const badge = makeSceneText(this, 15, 15, '', {
        size: RAIL_CHIP.badgeSize,
        color: PAPER,
        depth: LAYERS.effects + 15,
        stroke: 3,
        bold: true,
      })
        .setOrigin(0.5)
        .setVisible(false);
      const currentRing = this.add.graphics();
      const container = this.add
        .container(0, 0, [ring, head, fallback, badge, currentRing])
        .setDepth(LAYERS.effects + 14)
        .setVisible(false);
      this.orderChips.push({ container, ring, head, fallback, badge, currentRing });
    }
  }

  /** 底衬轨道：跟着 chip 的数量与**实测** `railTop` 画，不写死 y。 */
  private paintRailTrack(count: number): void {
    const graphics = this.railTrack;
    if (!graphics) return;
    graphics.clear();
    if (count <= 0) return;
    const radius = RAIL_CHIP.diameter / 2;
    const left = this.orderChipX(0) - radius - 4;
    const right = this.orderChipX(count - 1) + radius + 12;
    const centerY = this.orderChipY();
    const height = RAIL_CHIP.trackHeight;
    graphics.fillStyle(INK, 0.5);
    graphics.fillRoundedRect(left, centerY - height / 2, right - left, height, height / 2);
    graphics.lineStyle(1, GOLD, 0.32);
    graphics.strokeRoundedRect(left, centerY - height / 2, right - left, height, height / 2);
  }

  private orderChipX(slot: number): number {
    return RAIL_CHIP.firstX + slot * RAIL_CHIP.pitch;
  }

  private orderChipY(): number {
    return this.layout.railTop + RAIL_CHIP.yOffset;
  }

  private headKeyFor(id: string): string | null {
    const unit = this.unitById(id);
    if (!unit) return null;
    if (unit.team === 'party') return BATTLE_HEAD_KEYS.zhou;
    if (this.shouldPlayOpeningInfiltrations() && !this.infiltrationsRevealed.has(id)) {
      const original = this.openingInfiltrations().find((entry) => entry.enemyId === id);
      if (original) return BATTLE_HEAD_FOR_ART[original.fromArt ?? 'miner'] ?? null;
    }
    return BATTLE_HEAD_FOR_ART[unit.art ?? 'miner'] ?? null;
  }

  private unitInitial(id: string): string {
    const unit = this.unitById(id);
    if (!unit) return '?';
    if (unit.team === 'party') return '周';
    if (unit.art === 'jiangfei') return '蒋';
    return unit.art === 'cook' ? '厨' : '矿';
  }

  private paintOrderChip(view: OrderChipView, id: string, current: boolean): void {
    const unit = this.unitById(id);
    const isPlayer = unit?.team === 'party';
    const color = isPlayer ? GOLD : DANGER;
    const radius = RAIL_CHIP.diameter / 2;

    view.ring.clear();
    view.ring.fillStyle(INK, 0.94);
    view.ring.fillCircle(0, 0, radius);
    view.ring.lineStyle(2, color, current ? 0.95 : 0.66);
    view.ring.strokeCircle(0, 0, radius);

    const headKey = this.headKeyFor(id);
    if (headKey !== null && this.textures.exists(headKey)) {
      view.head
        .setTexture(headKey)
        .setDisplaySize(RAIL_CHIP.diameter, RAIL_CHIP.diameter)
        .setVisible(true);
      view.fallback.setVisible(false);
    } else {
      view.head.setVisible(false);
      view.fallback.setText(this.unitInitial(id)).setVisible(true);
    }

    const index = this.enemyIndex.get(id);
    if (!isPlayer && this.state.enemies.length > 1 && index !== undefined) {
      view.badge.setText(String(index)).setVisible(true);
    } else {
      view.badge.setVisible(false);
    }

    view.currentRing.clear();
    if (current) {
      // 当前行动者：金环（外圈一道淡金晕 + 2.5px 实金），不再是 2px 白描边——白环和头像的浅色边缘糊在一起。
      view.currentRing.lineStyle(4, GOLD, 0.26);
      view.currentRing.strokeCircle(0, 0, radius + 2.5);
      view.currentRing.lineStyle(2.5, GOLD, 1);
      view.currentRing.strokeCircle(0, 0, radius + 2);
    }
  }

  /** 直接落终态：首帧、reduced-motion、动画结束都走这里。 */
  private settleOrder(order: readonly string[]): void {
    this.cancelRailTween();
    this.paintRailTrack(order.length);
    for (let index = 0; index < this.orderChips.length; index += 1) {
      const view = this.orderChips[index]!;
      const id = order[index];
      if (id === undefined) {
        view.container.setVisible(false);
        continue;
      }
      this.paintOrderChip(view, id, index === 0);
      view.container
        .setPosition(this.orderChipX(index), this.orderChipY())
        .setAlpha(1)
        .setVisible(true);
    }
  }

  private playOrderTransition(transition: RailTransition, next: readonly string[]): void {
    this.cancelRailTween();
    // 轨道按新顺序的长度先落位：chip 还在滑的时候底衬已经是最终宽度，不会跟着抖。
    this.paintRailTrack(next.length);
    if (this.reduced) {
      this.settleOrder(next);
      return;
    }

    const moving: { view: OrderChipView; motion: RailSlotMotion }[] = [];
    for (let index = 0; index < this.orderChips.length; index += 1) {
      const view = this.orderChips[index]!;
      const motion = transition.motions[index];
      if (!motion) {
        view.container.setVisible(false);
        continue;
      }
      this.paintOrderChip(view, motion.id, false);
      view.container
        .setPosition(this.orderChipX(motion.from), this.orderChipY())
        .setAlpha(motion.fromAlpha)
        .setVisible(true);
      moving.push({ view, motion });
    }

    const clock = { t: 0 };
    this.railTween = this.tweens.add({
      targets: clock,
      t: 1,
      duration: RAIL_CHIP.moveMs,
      ease: 'Linear',
      onUpdate: () => {
        const progress = clock.t;
        const eased = 1 - Math.pow(1 - progress, 3);
        for (const { view, motion } of moving) {
          view.container.x = Phaser.Math.Linear(
            this.orderChipX(motion.from),
            this.orderChipX(motion.to),
            eased,
          );
          view.container.alpha = railMotionAlpha(motion, progress);
        }
      },
      onComplete: () => {
        this.railTween = null;
        if (!this.lifecycle.isLive(this.runId)) return;
        this.settleOrder(next);
      },
    });
  }

  private cancelRailTween(): void {
    if (!this.railTween) return;
    this.railTween.remove();
    this.railTween = null;
  }

  /**
   * 玩家当前该用哪套战斗贴图：**只看玩家单位有没有「解」**。
   *
   * 规则本身在 `battle/core/player-form.ts`（纯逻辑 + 单测），场景不许自己判场景名：
   * 金殿第一场 `setup.party[0].skills` 是空的 → `bare`；御膳房有 `player.jielitusi` → `dagger`。
   * 匕首素材缺失（还没生成完 / 发布包没带）时退回空手，绝不把玩家渲染成占位剪影。
   */
  private playerForm(): PlayerBattleForm {
    const id = this.playerUnit().id;
    const setupUnit = this.setup.party.find((unit) => unit.id === id) ?? this.setup.party[0];
    const form = playerBattleForm(setupUnit);
    if (form === 'dagger' && !this.textures.exists(BATTLE_PLAYER_FORMS.dagger.idleKey)) {
      return 'bare';
    }
    return form;
  }

  private playerArt(): BattleActorArt {
    const form = this.playerForm();
    const art = BATTLE_PLAYER_FORMS[form];
    // `attack` 是「没有指定技能时」的兜底条：空手 = 那条拳/突刺，匕首 = 短刺。
    const fallback = BATTLE_PLAYER_STRIKES[form === 'dagger' ? 'dagger-jab' : 'bare-thrust'];
    return {
      idleKey: art.idleKey,
      guardKey: art.guardKey,
      attack: { ...fallback },
      displayScale: BATTLE_PLAYER_ART.displayScale,
      figureHeight: BATTLE_PLAYER_ART.figureHeight,
      shadowWidth: 78,
      placeholder: 'player',
    };
  }

  private enemyArt(enemy: BattleUnit): BattleActorArt {
    return this.enemyArtFor(enemy.art, enemy.facing ?? 'left');
  }

  private enemyArtFor(art: EnemyArtId | undefined, facing: Facing8): BattleActorArt {
    if (art === 'jiangfei') {
      const dirs = BATTLE_ASSET_KEYS.jiangfei.dirs;
      if (this.textures.exists(dirs.down)) {
        return {
          idleKey: dirs[facing],
          dirKeys: dirs,
          facing,
          attacks: BATTLE_JIANGFEI_ATTACKS,
          displayScale: BATTLE_JIANGFEI_ART.displayScale,
          figureHeight: BATTLE_JIANGFEI_ART.figureHeight,
          shadowWidth: 104,
          placeholder: 'enemy',
        };
      }
      // 蒋妃八向缺图（素材未到位）时退回金吾卫八向；金吾卫也没有则交给 BattleActor 占位剪影。
      return this.enemyArtFor('guard', facing);
    }
    if (
      art === 'cook' ||
      art === 'helper' ||
      art === 'eunuch' ||
      art === 'guard'
    ) {
      // 御膳房的四种幻影共用同一套厨房八向（cook / eunuch / guard 三组素材都在 ch01.kitchen 闭包里）。
      const cast =
        art === 'eunuch'
          ? KITCHEN_CAST.eunuch
          : art === 'guard'
            ? KITCHEN_CAST.guard
            : KITCHEN_CAST.cook;
      const dirs = {} as Record<Facing8, string>;
      for (const value of FACING_VALUES) dirs[value] = cast.still[castDir(cast, value)];
      const scaleForFacing = (value: Facing8): number =>
        castScale(cast, castDir(cast, value)) * BATTLE_COOK_ART.scaleFactor;
      return {
        idleKey: dirs[facing],
        dirKeys: dirs,
        facing,
        // 按 art 挂技能帧条；太监/禁军与御膳房同 art 共用，同一套数据也由公共查表消费。
        attacks:
          art === 'eunuch'
            ? BATTLE_EUNUCH_ATTACKS
            : art === 'guard'
              ? BATTLE_GUARD_ATTACKS
              : BATTLE_COOK_ATTACKS,
        displayScale: scaleForFacing(facing),
        figureHeight: 371,
        scaleForFacing,
        shadowWidth: 104,
        placeholder: 'enemy',
      };
    }

    if (art === ELITE_CHU_ID && this.textures.exists(BATTLE_ELITE_CHU_ART.dirs.down)) {
      const meta = BATTLE_ELITE_CHU_ART;
      return {
        idleKey: meta.dirs.down, dirKeys: meta.dirs, facing, attacks: BATTLE_ELITE_CHU_ATTACKS,
        displayScale: meta.displayScale, figureHeight: meta.figureHeight, shadowWidth: 130, placeholder: 'enemy',
      };
    }
    if (art === 'miner-patrol' || art === 'miner-guard') {
      const meta = art === 'miner-patrol' ? BATTLE_MINER_PATROL_ART : BATTLE_MINER_GUARD_ART;
      if (this.textures.exists(meta.dirs.down)) {
        return {
          idleKey: meta.dirs.down,
          dirKeys: meta.dirs,
          facing,
          attacks: art === 'miner-patrol' ? BATTLE_MINER_PATROL_ATTACKS : BATTLE_MINER_GUARD_ATTACKS,
          displayScale: meta.displayScale,
          figureHeight: meta.figureHeight,
          shadowWidth: art === 'miner-guard' ? 104 : 76,
          placeholder: 'enemy',
        };
      }
      // 新矿工素材未加载时退回现有矿工八向，保证流程能跑。
      if (this.textures.exists(BATTLE_MINER_ART.dirs.down)) {
        return {
          idleKey: BATTLE_MINER_ART.dirs.down,
          dirKeys: BATTLE_MINER_ART.dirs,
          facing,
          attacks: BATTLE_MINER_ATTACKS,
          displayScale: BATTLE_MINER_ART.displayScale,
          figureHeight: BATTLE_MINER_ART.figureHeight,
          shadowWidth: 80,
          placeholder: 'enemy',
        };
      }
    }

    const hasDirs = this.textures.exists(BATTLE_MINER_ART.dirs.down);
    if (!hasDirs && this.textures.exists(BATTLE_ASSET_KEYS.miner.fallback)) {
      return {
        idleKey: BATTLE_ASSET_KEYS.miner.fallback,
        displayScale: BATTLE_MINER_ART.fallbackScale,
        figureHeight: 160,
        shadowWidth: 150,
        placeholder: 'enemy',
      };
    }
    return {
      idleKey: BATTLE_MINER_ART.dirs.down,
      dirKeys: BATTLE_MINER_ART.dirs,
      facing,
      attacks: BATTLE_MINER_ATTACKS,
      displayScale: BATTLE_MINER_ART.displayScale,
      figureHeight: BATTLE_MINER_ART.figureHeight,
      shadowWidth: 80,
      placeholder: 'enemy',
    };
  }

  // ------------------------------------------------------------------ 单位查询

  private unitById(id: string | null): BattleUnit | null {
    if (!id) return null;
    return (
      this.state.party.find((unit) => unit.id === id) ??
      this.state.enemies.find((unit) => unit.id === id) ??
      null
    );
  }

  private playerUnit(): BattleUnit {
    const active = this.unitById(this.state.activeId);
    if (active?.team === 'party') return active;
    return this.state.party.find((unit) => unit.hp > 0) ?? this.state.party[0]!;
  }

  private playerSetup(): BattleSetup['party'][number] | undefined {
    return this.setup.party.find((unit) => unit.id === this.playerUnit().id);
  }

  private livingEnemies(): readonly BattleUnit[] {
    return this.state.enemies.filter((enemy) => enemy.hp > 0);
  }

  private selectedEnemyUnit(): BattleUnit | null {
    if (!this.selectedTargetId) return null;
    return (
      this.state.enemies.find(
        (enemy) => enemy.id === this.selectedTargetId && enemy.hp > 0,
      ) ?? null
    );
  }

  private attackTarget(): BattleUnit | null {
    const target = this.selectedEnemyUnit();
    if (!target) return null;
    return isAdjacentSlot(this.playerUnit().slot, target.slot) ? target : null;
  }

  private clearTargeting(): void {
    this.resetTap();
    this.cancelIcon.value = null;
    this.clearInvalidTarget();
    this.targetingSkillId = null;
    this.selectedTargetId = null;
  }

  /** 非法目标：不写入 selectedTargetId；红叉闪 3 次、顶部闪原因，然后恢复未选中。 */
  private targetInvalidReason(enemy: BattleUnit): string | null {
    if (enemy.hp <= 0) return '目标已倒下';
    if (!isAdjacentSlot(this.playerUnit().slot, enemy.slot)) return '距离不够';
    return null;
  }

  private clearInvalidTarget(): void {
    this.invalidRingTween?.stop();
    this.invalidRingTween = null;
    this.invalidRingGraphics?.clear();
    this.invalidRingGraphics?.setVisible(false);
    this.invalidPromptTween?.stop();
    this.invalidPromptTween = null;
    this.selectionPrompt?.setX(getViewportPlan().designWidth / 2).setAlpha(1).setVisible(false);
  }

  private playInvalidTarget(enemy: BattleUnit, reason: string): void {
    this.clearInvalidTarget();
    const point = this.layout.slots[enemy.slot];
    const flash = this.reduced
      ? { alpha: 1, duration: 720 }
      : { alpha: { from: 1, to: 0.25 }, duration: 120, yoyo: true, repeat: 2 };
    const ring = this.invalidRingGraphics;
    if (ring) {
      ring.clear();
      drawEnemyMarker(ring, point, this.layout.spacing, 'invalid');
      ring.setVisible(true).setAlpha(1);
      this.invalidRingTween = this.tweens.add({
        targets: ring,
        ...flash,
        onComplete: () => {
          this.invalidRingTween = null;
          ring.clear();
          ring.setVisible(false);
        },
      });
    }

    const prompt = this.selectionPrompt;
    if (prompt) {
      prompt.setText(reason).setVisible(true).setAlpha(1);
      this.invalidPromptTween = this.tweens.add({
        targets: prompt,
        ...flash,
        x: prompt.x + 6 * shakeScale(),
        onComplete: () => {
          this.invalidPromptTween = null;
          this.syncHud();
        },
      });
    }
  }

  private enemyActorFor(id: string): BattleActor | undefined {
    return this.enemyActors.get(id);
  }

  private enemyPoint(enemy: BattleUnit): { readonly x: number; readonly y: number } {
    return this.layout.slots[enemy.slot];
  }

  private playerFlipForSlot(slot: SlotId): boolean {
    if (slot !== 'center') return isRightSide(slot);
    const target = this.selectedEnemyUnit() ?? this.livingEnemies()[0];
    if (!target) return false;
    return this.layout.slots[target.slot].x < this.layout.slots.center.x;
  }

  // ------------------------------------------------------------------ 回合循环

  private showBattleIntro(): void {
    if (this.introOpen || this.ended) return;
    this.introOpen = true;
    this.actionsDisabled.value = true;
    const run = this.runId;
    this.introModal = openBattleIntro(this.mvvm, {
      scene: this,
      badge: this.setup.intro.badge,
      title: this.setup.intro.title,
      target: this.setup.intro.target,
      lines: this.setup.intro.lines,
      ruleText: this.setup.intro.ruleText,
      headKeys: this.introHeadKeys(),
      onClose: () => {
        if (!this.lifecycle.isLive(run)) return;
        this.introOpen = false;
        this.introModal = null;
        if (!this.ended) {
          this.startBattleBgm();
          if (this.isFirstBattle()) this.startFirstBattleEnterTalk();
          else {
            rememberBattle(this.preview, 'opening');
            this.playOpeningInfiltrations(() => this.beginTurn());
          }
        }
      },
    });
  }

  private isFirstBattle(): boolean {
    return this.setup.id === CH01_FIRST_BATTLE_ID;
  }

  private openingInfiltrations(): readonly MinerInfiltration[] {
    return this.setup.infiltrations ?? [];
  }

  /** 正式开局与 `phase=opening` 预览：先把原幻影摆上台，关开场卡后播蚀变；其它预览/skip 直接显示变化后形态。 */
  private shouldPlayOpeningInfiltrations(): boolean {
    if (this.openingInfiltrations().length === 0) return false;
    if (this.context?.skip === true) return false;
    if (
      this.preview &&
      (this.phaseParam === 'mid' || this.phaseParam === 'victory' || this.phaseParam === 'defeat')
    ) {
      return false;
    }
    return true;
  }

  /**
   * 开战蚀变演出：依次播变化特效并换贴图；首次（设备级）再播四句小白/周全对话，然后交回回合循环。
   */
  private playOpeningInfiltrations(done: () => void): void {
    if (!this.shouldPlayOpeningInfiltrations()) {
      done();
      return;
    }
    const list = this.openingInfiltrations();
    const run = (index: number): void => {
      if (this.ended || !this.lifecycle.isLive(this.runId)) return;
      if (index < list.length) {
        this.animateInfiltration(list[index]!, () => run(index + 1));
        return;
      }
      if (!hasSeenTutorial('battle.minerInfiltration', this.preview)) {
        this.showFirstBattleBeats(MINER_INFILTRATION_BEATS, () => {
          if (this.ended || !this.lifecycle.isLive(this.runId)) return;
          markTutorialSeen('battle.minerInfiltration', { preview: this.preview });
          done();
        });
        return;
      }
      done();
    };
    run(0);
  }

  private animateInfiltration(entry: MinerInfiltration, next: () => void): void {
    const enemy = this.unitById(entry.enemyId);
    const actor = this.enemyActors.get(entry.enemyId);
    if (!enemy || !actor) {
      next();
      return;
    }
    const point = this.enemyPoint(enemy);
    const speed = Math.max(1, this.encounterSpeed);
    const revealIndex = this.infiltrationsRevealed.size;
    // 专属蚀变音（1.6s：数字故障→金属变形→重击锁定）；多只连续蚀变时后续略降音量避免叠响。
    this.playSfx(BATTLE_ASSET_KEYS.sfx.infiltration, revealIndex === 0 ? 0.64 : 0.5, 1.15);
    playInfiltrationChargeFx(this, {
      x: point.x,
      y: point.y,
      reduced: this.reduced,
      speed,
      seed: this.seed + this.state.seq + revealIndex,
    });
    actor.flash(0xd0425a, 160);
    this.floatLabel('矿工侵蚀……', point.x, point.y - 170, DANGER);
    this.time.delayedCall((this.reduced ? 100 : 360) / speed, () => {
      if (this.ended || !this.lifecycle.isLive(this.runId)) return;
      this.replaceEnemyActor(entry.enemyId);
      const fresh = this.enemyActors.get(entry.enemyId);
      if (!fresh) {
        next();
        return;
      }
      playInfiltrationRevealFx(this, {
        x: point.x,
        y: point.y,
        reduced: this.reduced,
        speed,
        seed: this.seed + this.state.seq + revealIndex + 1,
      });
      fresh.flash(0xffffff, 130);
      if (this.reduced) {
        next();
        return;
      }
      const sprite = fresh.display;
      const baseScale = sprite.scaleX;
      // 新矿工从略大姿态弹性落位（不改变 Actor 的 baseScale 账本，收势后仍归于站姿倍率）。
      sprite.setScale(baseScale * 1.16);
      sprite.setAlpha(0.28);
      this.tweens.add({
        targets: sprite,
        alpha: 1,
        scaleX: baseScale,
        scaleY: baseScale,
        duration: 280 / speed,
        ease: 'Cubic.easeOut',
        onComplete: () => next(),
      });
    });
  }

  /** 原地把一只敌人的贴图/头像换成当前 state 里的 art（蚀变时用）。 */
  private replaceEnemyActor(enemyId: string): void {
    const enemy = this.unitById(enemyId);
    if (!enemy) return;
    const point = this.enemyPoint(enemy);
    const facing = enemy.facing ?? 'left';
    const actor = new BattleActor(this, this.enemyArtFor(enemy.art, facing), point, {
      reduced: this.reduced,
      maxFeetY: this.layout.fieldBottom,
    });
    actor.setFacing(facing);
    actor.setPosition(point.x, point.y);
    this.enemyActors.get(enemyId)?.destroy();
    this.enemyActors.set(enemyId, actor);
    this.infiltrationsRevealed.add(enemyId);
    // 行动表顺序没变时 drawActionBar 会早退；这里主动重画一次，让头像随蚀变一起换。
    if (this.displayedOrder.length > 0) this.settleOrder(this.displayedOrder);
    this.syncHud();
  }

  /** 开场卡「目标」那一行的头像：按类型去重（两只御厨只画一颗），顺序跟 `intro.target` 的出场顺序。 */
  private introHeadKeys(): string[] {
    const keys: string[] = [];
    for (const enemy of [...this.setup.enemies, ...(this.setup.reserve ?? [])]) {
      const original = this.shouldPlayOpeningInfiltrations()
        ? this.openingInfiltrations().find((entry) => entry.enemyId === enemy.id)
        : undefined;
      const key = BATTLE_HEAD_FOR_ART[(original?.fromArt ?? enemy.art) ?? 'miner'];
      if (key !== undefined && !keys.includes(key)) keys.push(key);
    }
    return keys;
  }

  private learned(lesson: BattleLesson): boolean {
    return hasSeenTutorial(lesson, this.preview);
  }

  private teach(target: SpotlightStep['target'], text: string, activate: (index: number) => void): void {
    this.guide?.show({ target, text, onActivate: (_x, _y, index) => {
      this.guide?.hide();
      activate(index);
    } });
  }

  private offerBattleGuide(): void {
    if (!settings.dormHints || !this.canInspect() || this.state.phase !== 'player' ||
        this.state.activeId !== this.playerUnit().id || this.targetingSkillId || this.moveMode) return;
    const player = this.playerUnit();
    const step = nextBattleGuide({
      kitchen: this.isEncounterBattle, pending: !!this.state.pendingMove,
      will: player.willMax > 0,
      attack: !this.attackDisabled.value && this.legalEnemies().length > 0,
      move: adjacentSlots(player.slot).some(slot => !isSlotOccupied(this.state, slot)),
      guard: !this.guardDisabled.value,
    }, id => this.learned(id));
    if (!step) return;
    const acknowledge = () => {
      markTutorialSeen(step, { preview: this.preview });
      this.guidePending = true;
    };
    switch (step) {
      case 'battle.order':
        this.teach({ x: RAIL_TITLE.x, y: this.layout.railTop,
          width: this.orderChipX(5) + RAIL_CHIP.diameter / 2 - RAIL_TITLE.x,
          height: this.layout.railHeight }, battleGuideText.order, acknowledge);
        break;
      case 'battle.will': this.teach('battle-status', battleGuideText.will, acknowledge); break;
      case 'battle.guard': this.teach('battle-guard', battleGuideText.guard, () => this.playerAction({ kind: 'guard' })); break;
      case 'battle.move':
        this.teach('battle-move', this.isEncounterBattle ? battleGuideText.approach : battleGuideText.move, () => {
          this.onMove();
          if (this.moveMode) this.teachSlots(false);
        });
        break;
      case 'battle.landing': this.teachSlots(true); break;
      case 'battle.attack': this.teach('battle-attack', battleGuideText.attack, () => this.onAttack()); break;
    }
  }

  /** 复用已启用的点位，落点还可直接点底栏「留在原地」。 */
  private teachSlots(landing: boolean): void {
    const slots = [...this.slotZones].filter(([, zone]) => zone.input?.enabled);
    if (!slots.length) return;
    const targets = slots.map(([, zone]) => zone.getBounds());
    this.teach(landing ? [...targets, 'battle-move'] : targets,
      landing ? battleGuideText.landing : battleGuideText.slot, index => {
        const slot = slots[index];
        if (slot) this.onSlotPointer(slot[0]);
        else if (landing) this.onMove();
      });
  }

  private legalEnemies(): BattleUnit[] {
    return this.livingEnemies().filter(enemy => !this.targetInvalidReason(enemy));
  }

  private teachEnemy(): void {
    const enemies = this.legalEnemies();
    if (!enemies.length) return;
    this.teach(enemies.map(enemy => this.enemyTargetZones.get(enemy.id)?.getBounds()),
      battleGuideText.enemy, index => {
        const enemy = enemies[index];
        if (!enemy) return;
        this.onEnemyPointer(enemy.id);
        if (!this.attackTarget()) return;
        this.teach(['battle-attack', 'battle-move'], battleGuideText.confirm,
          choice => choice === 0 ? this.onAttack() : this.onMove());
      });
  }

  /**
   * 战斗里的一段插入对话：直接复用剧情的 `DialoguePlayer`（分页/打字机/补全），
   * 面板由 `buildDialoguePanel` 画在底部，立绘走 `DialoguePortrait`。
   *
   * 与剧情对话的差别是**没有存档/记录/自动**；提供「跳过」按钮时只略过当前插话段剩余台词行，
   * 非台词节拍（脚本出拳/攻击、坤宁宫 cue 后的状态收尾）与段末 `done()` 回调与自然播完完全一致。
   */
  private startBattleTalk(line: FirstBattleTalkLine, next: () => void): void {
    // 教学 Spotlight 属于全屏拦截遮罩：进入战斗插话必须先收起，避免盖住立绘/跳过按钮并吞掉点击。
    // 插话结束后 canInspect()/offerBattleGuide 会按原逻辑恢复未学课程。
    this.guide?.hide();
    this.talkDone = next;
    this.talkTyped = 0;
    this.largeDialogue.value = settings.largeText;
    this.talkPlayer = new DialoguePlayer(
      [
        {
          speaker: line.speaker,
          text: line.text,
          ...(line.portraitEmotion === undefined
            ? {}
            : { portraitEmotion: line.portraitEmotion }),
        },
      ],
      {
        ...dialogueLayout(this.largeDialogue.value),
        balanceLines: true,
        typeMs: Math.round(DIALOGUE_TYPE_MS * textSpeedFactor(settings.textSpeed)),
      },
    );
    this.talkSpeaker.value = speakerLabel(line.speaker);
    // 语义色沿用剧本里写的 tone（「侍卫机器人」不是按名字能推出来的矿工色）。
    this.talkTone.value = line.tone;
    this.talkText.value = '';
    this.talkHint.value = '继续';
    this.talkPageIndex.value = 0;
    this.talkPageCount.value = 1;
    this.talkVisible.value = true;
    this.showTalkSkipButton();
    this.handleTalkEvents(this.talkPlayer.start());
  }

  private handleTalkEvents(events: readonly DialogueEvent[]): void {
    for (const event of events) {
      if (event.type === 'line') {
        this.talkSpeaker.value = speakerLabel(event.speaker);
        this.talkPageIndex.value = event.pageIndex;
        this.talkPageCount.value = event.pageCount;
        if (event.pageIndex === 0) this.portrait?.alignForLine(event.line);
      } else if (event.type === 'type') {
        this.talkText.value = event.text;
        this.talkHint.value = event.done ? '继续' : '补全';
        this.talkPageIndex.value = event.pageIndex;
        this.talkPageCount.value = event.pageCount;
        const gained = event.typedCount - this.talkTyped;
        if (gained > 0 && gained <= 2) {
          audioDirector.playTypeBlip(typeVoiceForSpeaker(event.speaker));
        }
        this.talkTyped = event.typedCount;
      } else if (event.type === 'complete') {
        this.finishBattleTalk();
        return;
      }
    }
  }

  private advanceBattleTalk(): void {
    if (this.reading.pressed) return;
    if (!this.talkPlayer) return;
    if (this.menuModal?.open === true) return;
    this.handleTalkEvents(this.talkPlayer.requestAdvance());
  }

  private finishBattleTalk(): void {
    this.reading.cancel();
    this.talkPlayer = null;
    this.talkVisible.value = false;
    this.talkText.value = '';
    this.talkHint.value = '继续';
    this.talkPageIndex.value = 0;
    this.talkPageCount.value = 1;
    this.portrait?.hide();
    this.hideTalkSkipButton();
    const done = this.talkDone;
    this.talkDone = null;
    if (this.ended || !this.lifecycle.isLive(this.runId)) return;
    done?.();
  }

  /** 右上角偏下（行动表之下、上排头顶以上的提示带右侧）显示「跳过」按钮。 */
  private showTalkSkipButton(): void {
    const plan = getViewportPlan();
    const w = 132;
    const h = 56;
    const x = plan.designWidth - 24 - w / 2;
    const y = Math.max(this.layout.fieldTop + 36, this.promptLaneY());
    if (!this.talkSkipContainer) {
      const bg = this.add.graphics();
      bg.fillStyle(INK, 0.94);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
      bg.lineStyle(2.5, GOLD, 0.98);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
      bg.setScrollFactor(0);
      const label = makeSceneText(this, 0, 0, '跳过', {
        size: 25,
        color: GOLD,
        bold: true,
        stroke: 4,
      });
      label.setScrollFactor(0);
      this.talkSkipContainer = this.add
        .container(x, y, [bg, label])
        .setDepth(LAYERS.effects + 70)
        .setScrollFactor(0);
    }
    this.talkSkipContainer.setPosition(x, y).setVisible(true).setAlpha(1);
    // 触屏留 10px 余量的命中区；点击判定统一在 onBattlePointerDown 里先拦截。
    this.talkSkipBounds = { x, y, w: w + 20, h: h + 20 };
  }

  private hideTalkSkipButton(): void {
    this.talkSkipContainer?.setVisible(false);
    this.talkSkipBounds = null;
  }

  /** 「跳过」：略过本插话组剩余台词行，走与自然播完完全相同的 finishBattleTalk → 组 done 收尾。 */
  private skipActiveBattleTalk(): void {
    if (!this.talkVisible.value || this.ended || !this.lifecycle.isLive(this.runId)) return;
    audioDirector.playClick();
    this.clearBattleTalkCues();
    this.talkSkipRemainingLines = true;
    this.hideTalkSkipButton();
    this.finishBattleTalk();
  }

  private tapPoint(pointer: Phaser.Input.Pointer, id: string) {
    return { id, x: pointer.x, y: pointer.y, touch: pointer.wasTouch, time: pointer.event.timeStamp };
  }

  // 第二指可能落在画布外，Phaser 不一定能收到它的按下事件。
  private readonly interruptMultiTouch = (event: TouchEvent): void => {
    if (event.touches.length > 1) this.resetTap();
  };

  private singlePress(pointer: Phaser.Input.Pointer): boolean {
    const event = pointer.event;
    return 'touches' in event ? event.touches.length === 1 : pointer.buttons === 1;
  }

  private resetTap(): void {
    this.doubleTap.reset();
  }

  private trackTap(pointer: Phaser.Input.Pointer): void {
    this.doubleTap.move(pointer.x, pointer.y);
  }

  /** 点屏幕任意位置推进战斗对话（按钮/弹窗消费掉的点击不算）。 */
  private onBattlePointerDown(pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    // 「跳过」按钮命中：立即走统一跳过收尾并 return，不进入 reading.begin，pointerup 不会再推进一句。
    if (this.talkVisible.value && this.talkSkipBounds && this.menuModal?.open !== true && !this.hasBattleModal()) {
      const bounds = this.talkSkipBounds;
      if (
        Math.abs(pointer.worldX - bounds.x) <= bounds.w / 2 &&
        Math.abs(pointer.worldY - bounds.y) <= bounds.h / 2
      ) {
        this.resetTap();
        this.skipActiveBattleTalk();
        return;
      }
    }
    // Phaser 先派发 Zone 事件，再派发场景事件。空白、面板或另一根手指均中断连点。
    if (this.targetingSkillId && ![...this.enemyTargetZones.values()].some(zone => over.includes(zone))) {
      this.resetTap();
    }
    if (!this.talkVisible.value) return;
    if (isPointerOnUiControl(this, pointer)) return;
    this.reading.begin(pointer);
  }

  private showFirstBattleBeats(
    beats: readonly FirstBattleTalkBeat[],
    done: () => void,
  ): void {
    this.runBattleTalkBeats(beats, done);
  }

  /**
   * 统一战斗插话节拍组执行器：
   * - 自然播完与点击「跳过」最终汇聚到同一个 `done()`（每组只调一次）；
   * - 跳过时只略过 `line` 行，保留 `enemy-attack` / `punch` 脚本动作，绝不破坏「机器人已先出手一次」等回合前提；
   * - 用 `token` 隔离过期回调，场景重开 / 重复收尾不会二次触发旧 `done()`。
   */
  private runBattleTalkBeats(beats: readonly BattleTalkBeat[], done: () => void): void {
    this.clearBattleTalkCues();
    this.hideTalkSkipButton();
    const token = {};
    this.talkSequenceToken = token;
    this.talkSkipRemainingLines = false;
    const run = (startIndex: number): void => {
      if (token !== this.talkSequenceToken) return;
      if (this.ended || !this.lifecycle.isLive(this.runId)) return;
      let index = startIndex;
      while (index < beats.length && this.talkSkipRemainingLines && beats[index]!.kind === 'line') {
        index += 1;
      }
      if (index >= beats.length) {
        this.talkSequenceToken = null;
        this.talkSkipRemainingLines = false;
        this.hideTalkSkipButton();
        this.clearBattleTalkCueTimers();
        done();
        return;
      }
      const beat = beats[index]!;
      if (beat.kind === 'line') {
        this.startBattleTalk(beat.line, () => run(index + 1));
        return;
      }
      this.hideTalkSkipButton();
      if (beat.kind === 'enemy-attack') {
        this.playFirstBattleScriptedEnemyAttack(() => run(index + 1));
        return;
      }
      if (beat.kind === 'punch') {
        this.playFirstBattlePunch(() => run(index + 1));
        return;
      }
      this.playKunningBattleCue(beat.cue, () => run(index + 1));
    };
    run(0);
  }

  /** 坤宁宫战斗插话：按 `kunningBattleTalkPlan` 把剧本前置 cue / 段末 cue 与台词串成同一节拍组。 */
  private startKunningBattleTalk(segment: KunningBattleTalkSegment, done: () => void): void {
    const plan = kunningBattleTalkPlan(segment);
    const beats: BattleTalkBeat[] = [];
    plan.lines.forEach((line, index) => {
      for (const cue of plan.cuesBeforeLine[index] ?? []) {
        beats.push({ kind: 'cue', cue });
      }
      beats.push({ kind: 'line', line });
    });
    for (const cue of plan.trailingCues) {
      beats.push({ kind: 'cue', cue });
    }
    this.runBattleTalkBeats(beats, done);
  }

  private trackBattleTalkCueObject<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    if (typeof (obj as unknown as { setScrollFactor?: unknown }).setScrollFactor === 'function') {
      (obj as unknown as { setScrollFactor(x: number): unknown }).setScrollFactor(0);
    }
    this.battleTalkCueObjects.push(obj);
    this.fx.push(obj);
    obj.once(Phaser.GameObjects.Events.DESTROY, () => {
      const pull = (list: Phaser.GameObjects.GameObject[]): void => {
        const index = list.indexOf(obj);
        if (index >= 0) list.splice(index, 1);
      };
      pull(this.battleTalkCueObjects);
      pull(this.fx);
    });
    return obj;
  }

  private clearBattleTalkCueTimers(): void {
    for (const timer of this.battleTalkCueTimers.splice(0)) timer.remove();
  }

  private clearBattleTalkCueObjects(): void {
    this.tweens.killTweensOf(this.battleTalkCueObjects);
    for (const obj of [...this.battleTalkCueObjects]) {
      if (obj.active) obj.destroy();
    }
    this.battleTalkCueObjects.length = 0;
  }

  /** 清掉战斗插话 cue 的延时器与未播完的临时覆盖层（跳过 / 重开 / shutdown 调用）。 */
  private clearBattleTalkCues(): void {
    const cancel = this.battleTalkCueCancel;
    this.battleTalkCueCancel = null;
    if (cancel) cancel();
    this.clearBattleTalkCueTimers();
    this.clearBattleTalkCueObjects();
  }

  /**
   * 坤宁宫战斗插话 cue 的真实画面表现（全部屏幕固定坐标 `setScrollFactor(0)`，登记进 `this.fx` 随场景回收）：
   * - `resolve-grip`：周全身上蓝白「解」光柱爆闪 + 双层光环扩散 + 决心音效 + 轻震（reduced 只闪不震），停约 550ms 再进下一句；
   * - `guards-surge`：场上金吾卫依次闪金红光 + 金属甲叶声 + 左右下冷光软边压迫一闪；
   * - `retreat-swirl`：暖白淡梦域旋涡柔光渐强，收尾直接衔接白闪撤退转场。
   */
  private playKunningBattleCue(cue: KunningCue, next: () => void): void {
    this.clearBattleTalkCueTimers();
    let finished = false;
    const finish = (): void => {
      if (finished) return;
      finished = true;
      this.battleTalkCueCancel = null;
      this.clearBattleTalkCueTimers();
      next();
    };
    this.battleTalkCueCancel = () => {
      finished = true;
      this.clearBattleTalkCueTimers();
      this.clearBattleTalkCueObjects();
    };

    const plan = getViewportPlan();
    let ms = this.reduced ? 160 : 360;

    if (cue === KUNNING_CUES.resolveGrip) {
      const player = this.playerUnit();
      const feet = this.playerActor?.position ?? this.layout.slots[player.slot];
      const px = feet.x;
      const py = feet.y;
      const beam = this.trackBattleTalkCueObject(
        lightBeam(this, {
          x: px,
          y: py - 350,
          width: 180,
          height: 395,
          color: 0x9be8ff,
          alpha: 0.8,
          reduced: true,
          depth: LAYERS.effects + 34,
        }),
      );
      beam.setAlpha(this.reduced ? 0.65 : 0.88);
      this.tweens.add({
        targets: beam,
        alpha: 0,
        duration: this.reduced ? 340 : 950,
        ease: 'Sine.easeIn',
        onComplete: () => beam.destroy(),
      });
      const rings = this.add.graphics().setDepth(LAYERS.effects + 36);
      rings.lineStyle(5, 0xdff8ff, 0.95);
      rings.strokeCircle(0, 0, 44);
      rings.lineStyle(2.5, 0x8fe3ff, 0.9);
      rings.strokeCircle(0, 0, 68);
      rings.setPosition(px, py - 128).setScrollFactor(0);
      this.trackBattleTalkCueObject(rings);
      rings.setScale(0.5);
      this.tweens.add({
        targets: rings,
        scale: 1.6,
        alpha: 0,
        duration: this.reduced ? 200 : 680,
        ease: 'Quad.easeOut',
        onComplete: () => rings.destroy(),
      });
      impactRing(this, px, py - 24, {
        color: 0x9be8ff,
        radius: 84,
        ms: 420,
        reduced: this.reduced,
        depth: LAYERS.effects + 35,
      });
      this.playSfx(BATTLE_ASSET_KEYS.sfx.guard, 0.7, 1.25);
      const pingTimer = this.time.delayedCall(110, () => {
        this.playSfx(BATTLE_ASSET_KEYS.sfx.blink, 0.6, 1.3);
      });
      this.battleTalkCueTimers.push(pingTimer);
      screenRumble(this, { ms: 170, intensity: 0.006, reduced: this.reduced });
      ms = this.reduced ? 200 : 550;
    } else if (cue === KUNNING_CUES.guardsSurge) {
      const guards = this.state.enemies.filter(
        (unit) => unit.hp > 0 && (unit.codexId === 'guard-cining' || unit.art === 'guard'),
      );
      guards.forEach((unit, index) => {
        const ring = this.add.graphics().setDepth(LAYERS.effects + 34);
        ring.lineStyle(5, index % 2 === 0 ? 0xffd166 : 0xff6b4a, 0.95);
        ring.strokeCircle(0, 0, 56);
        const at = this.layout.slots[unit.slot];
        ring.setPosition(at.x, at.y - 22).setScrollFactor(0).setScale(0.6);
        this.trackBattleTalkCueObject(ring);
        const flashGuard = (): void => {
          this.enemyActorFor(unit.id)?.flash(0xffd166, this.reduced ? 90 : 150);
          this.playSfx(BATTLE_ASSET_KEYS.sfx.sweep, 0.6, 0.9 + index * 0.06);
        };
        if (this.reduced) {
          flashGuard();
        } else {
          this.battleTalkCueTimers.push(this.time.delayedCall(index * 80, flashGuard));
        }
        this.tweens.add({
          targets: ring,
          scale: 1.45,
          alpha: 0,
          delay: this.reduced ? 0 : index * 60,
          duration: 420,
          ease: 'Quad.easeOut',
          onComplete: () => ring.destroy(),
        });
      });
      for (const edge of ['left', 'right', 'bottom'] as const) {
        const light = addEdgeLight(this, {
          edge,
          color: 0x9fd8ff,
          alpha: 0.72,
          size: 260,
          reduced: true,
          depth: SCREEN_LAYERS.letterbox,
        });
        light.setAlpha(0.72).setScrollFactor(0);
        this.trackBattleTalkCueObject(light);
        this.tweens.add({
          targets: light,
          alpha: 0,
          duration: this.reduced ? 180 : 540,
          ease: 'Sine.easeOut',
          onComplete: () => light.destroy(),
        });
      }
      this.playSfx(BATTLE_ASSET_KEYS.sfx.quake, 0.42, 1.15);
      screenRumble(this, { ms: 220, intensity: 0.005, reduced: this.reduced });
      ms = this.reduced ? 200 : 540;
    } else if (cue === KUNNING_CUES.retreatSwirl) {
      const cx = plan.designWidth / 2;
      const cy = plan.designHeight / 2;
      const glow = this.add.graphics().setDepth(SCREEN_LAYERS.letterbox);
      // 亮白/淡蓝梦域柔光环（非黑压边，规则 20）：多层圆环叠出旋涡柔光渐强覆盖。
      for (let layer = 0; layer < 10; layer += 1) {
        glow.fillStyle(layer % 2 === 0 ? 0xfff8ec : 0xd9eeff, 0.06);
        glow.fillCircle(0, 0, 120 + layer * 48);
      }
      glow.lineStyle(6, 0xffffff, 0.5);
      glow.beginPath();
      for (let step = 0; step <= 64; step += 1) {
        const t = step / 64;
        const angle = t * Math.PI * 4;
        const radius = 30 + t * 420;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (step === 0) glow.moveTo(x, y);
        else glow.lineTo(x, y);
      }
      glow.strokePath();
      glow.setPosition(cx, cy).setScrollFactor(0).setScale(0.72).setAlpha(0);
      this.trackBattleTalkCueObject(glow);
      this.tweens.add({
        targets: glow,
        alpha: 0.92,
        scale: 1.22,
        angle: 35,
        duration: this.reduced ? 150 : 430,
        ease: 'Sine.easeIn',
      });
      // 兜底自毁：即便转场未立刻切走，1.25s 后也自毁，绝不残留白罩（由场景时钟在 shutdown 统一回收）。
      this.time.delayedCall(this.reduced ? 420 : 1250, () => {
        if (glow.active) glow.destroy();
      });
      this.playSfx(BATTLE_ASSET_KEYS.sfx.blink, 0.75, 0.82);
      ms = this.reduced ? 170 : 450;
    }

    this.battleTalkCueTimers.push(this.time.delayedCall(ms, finish));
  }

  private showFirstBattleLines(lines: readonly FirstBattleTalkLine[], done: () => void): void {
    this.showFirstBattleBeats(
      lines.map((line) => ({ kind: 'line', line }) as const),
      done,
    );
  }

  /** 进入战斗后的插入对白；机器人先真实攻击一次，再交给玩家回合。 */
  private startFirstBattleEnterTalk(): void {
    if (this.ended) return;
    this.busy = true;
    this.actionsDisabled.value = true;
    this.setMoveMode(false);
    this.clearTargeting();
    this.syncHud();
    this.showFirstBattleBeats(FIRST_BATTLE_ENTER_BEATS, () => {
      if (this.ended || !this.lifecycle.isLive(this.runId)) return;
      // 进场那一下已经消耗了怪物行动；接下来必须是玩家回合，
      // 不能再走 startNextTurn（它会让 SPD 20 的矿工连动一次）。
      this.state = {
        ...this.state,
        phase: 'player',
        activeId: this.playerUnit().id,
      };
      this.clearTargeting();
      this.setMoveMode(false);
      this.busy = false;
      this.playerActor?.setPose('idle');
      this.syncHud();
      this.showTurnBanner('你的回合');
    });
  }

  /** 教程里的脚本攻击：强制命中（不受周全 1 点闪避影响），避免「闪避了却喊痛」。 */
  private playFirstBattleScriptedEnemyAttack(done: () => void): void {
    const enemy = this.state.enemies.find((unit) => unit.hp > 0);
    if (!enemy) {
      done();
      return;
    }
    const savedDodge = this.state.party.map((unit) => unit.dodge);
    this.state = {
      ...this.state,
      phase: 'enemy',
      activeId: enemy.id,
      pendingMove: null,
      party: this.state.party.map((unit) => ({ ...unit, dodge: 0 })),
    };
    const result = applyBattleAction(this.state, { kind: 'enemy-act' }, this.setup);
    this.state = {
      ...result.state,
      party: result.state.party.map((unit, index) => ({
        ...unit,
        dodge: savedDodge[index] ?? unit.dodge,
      })),
    };
    if (result.events.length === 0) {
      this.syncHud();
      done();
      return;
    }
    this.playSteps(result.events, () => {
      if (this.ended || !this.lifecycle.isLive(this.runId)) return;
      this.syncHud();
      done();
    });
  }

  /** 第一次点「攻击」：只播教程对话与一拳，不结算伤害、不消耗回合。 */
  private startFirstBattleAttackTalk(): void {
    if (this.ended || this.busy) return;
    this.busy = true;
    this.actionsDisabled.value = true;
    this.setMoveMode(false);
    this.syncHud();
    this.showFirstBattleBeats(FIRST_BATTLE_ATTACK_BEATS, () => {
      if (this.ended || !this.lifecycle.isLive(this.runId)) return;
      this.firstBattleAttackLocked = true;
      this.busy = false;
      this.syncHud();
    });
  }

  /** 周全一拳砸在铁皮上：火星/无效/手疼，但不扣敌人 HP。 */
  private playFirstBattlePunch(next: () => void): void {
    const actor = this.playerActor;
    const target = this.state.enemies.find((unit) => unit.hp > 0);
    const targetActor = target ? this.enemyActorFor(target.id) : undefined;
    if (!actor || !target || !targetActor) {
      next();
      return;
    }
    const from = this.layout.slots[this.playerUnit().slot];
    const homeSlot = this.playerUnit().slot;
    const strike = meleeStrikePoint(from, this.layout.slots[target.slot], this.layout.spacing);
    const to = targetActor.headPoint;
    actor.setMirror(to.x < from.x);
    this.lungeToStrike(actor, target.slot, () => {
      actor.playAttack(
        { reduced: this.reduced },
        () => {
          targetActor.flash(0xffffff, 70);
          this.playSfx(BATTLE_ASSET_KEYS.sfx.hit, 0.85);
          hitBurst(this, to.x, to.y + 30, {
            color: GOLD,
            reduced: this.reduced,
            seed: this.seed + 17,
            depth: LAYERS.effects + 8,
          });
          this.floatLabel('无效', to.x, to.y - 8, MUTED);
          actor.flash(0xff6b5b, 120);
          this.floatLabel('痛', strike.x, strike.y - 150, DANGER);
          screenRumble(this, { ms: 120, intensity: 0.006, reduced: this.reduced });
        },
        () => {
          this.returnToSlot(actor, homeSlot, () => {
            this.time.delayedCall(this.reduced ? 60 : 180, next);
          });
        },
      );
    });
  }

  /** 敌人回合开始：第一场第一次移动/防御时先插一句对白，再让矿工真的出手。 */
  private startEnemyTurn(): void {
    this.busy = true;
    this.actionsDisabled.value = true;
    if (this.isFirstBattle() && this.firstBattleTalkRequested) {
      const type = this.firstBattleTalkRequested;
      this.firstBattleTalkRequested = null;
      this.firstBattleTalkPending = type;
      const lines = type === 'move' ? FIRST_BATTLE_MOVE_PRE_LINES : FIRST_BATTLE_GUARD_PRE_LINES;
      this.showFirstBattleLines(lines, () => {
        if (this.ended || !this.lifecycle.isLive(this.runId)) return;
        this.time.delayedCall(this.reduced ? 100 : 220, () => this.runEnemyTurn());
      });
      return;
    }
    const pause = enemyPauseMs(this.reduced, this.isEncounterBattle && this.previousEnemy, this.encounterSpeed);
    this.previousEnemy = true;
    this.time.delayedCall(pause, () => this.runEnemyTurn());
  }

  /**
   * 战斗曲入口 cue（开场卡关闭 / 跳过开场那一刻起播，从 0 开始、整首循环）：
   *
   * - 第一场矿工战（`battle.ch01.first`）→《清除协议》`ch01Dream`（用户 2026-12-28 选定 A 并要求
   *   用作第一场 / 矿工战的 BGM）；
   * - 从御膳房被追击进入（`encounter.chase` → `BattleSetup.chase`）→《梁上君子 · 追击》
   *   `ch01KitchenChase`（2026-12-12 邮件 uid=257 第 2 条）；
   * - 其余战斗 → 沿用场景绑定《刺王杀驾》`ch01Battle`。
   *
   * 判定唯一真值是 `battleEntryBgmId()`（纯函数）；入口 cue 只覆盖这一次进入，
   * **不改 `SCENE_BGM`、不 `bindScene`**——否则读档/重进战斗都会顶着入口曲，
   * 而且会把跨场景的绑定污染成「战斗一律某一首」。
   */
  private startBattleBgm(): void {
    if (
      this.battleBgmStarted ||
      this.ended ||
      !this.lifecycle.isLive(this.runId)
    ) {
      return;
    }
    this.battleBgmStarted = true;
    const entryId = battleEntryBgmId(this.setup);
    bgmManager.enterScene(this, entryId === undefined ? undefined : sceneTrack(entryId));
  }

  private beginTurn(): void {
    if (this.ended || !this.lifecycle.isLive(this.runId)) return;
    if (this.state.phase === 'extract') return this.handleExtraction();
    /**
     * 终局护栏（2026-12-19 实测）：`startNextTurn` 在战斗已结束时返回空事件，
     * 旧写法让它 `refreshTurnState()` → 没有 active → `beginTurn()` 互调，
     * 「预览 victory 实际打成 defeat」时直接 `Maximum call stack size exceeded`（整场预览崩掉）。
     * 终局只许落到结算面板，永远不要再排下一动。
     */
    if (this.state.phase === 'victory') {
      this.showVictoryOverlay();
      return;
    }
    if (this.state.phase === 'defeat') {
      this.showDefeatOverlay();
      return;
    }
    if (this.state.phase === 'retreat') {
      this.handleKunningRetreat();
      return;
    }
    if (this.state.pendingMove) {
      this.busy = false;
      this.syncHud();
      return;
    }
    this.setMoveMode(false);
    const turn = startNextTurn(this.state, this.setup);
    if (turn.events.length === 0) {
      this.refreshTurnState();
      return;
    }
    this.state = turn.state;
    const active = this.unitById(this.state.activeId);
    if (active?.team === 'party') this.clearTargeting();
    this.syncHud();

    if (this.state.phase === 'victory') {
      this.showVictoryOverlay();
      return;
    }
    if (this.state.phase === 'defeat') {
      this.showDefeatOverlay();
      return;
    }
    if (this.state.phase === 'retreat') {
      this.handleKunningRetreat();
      return;
    }
    if (active?.team === 'enemy') {
      this.busy = true;
      this.actionsDisabled.value = true;
      this.showTurnBanner(`${active.name}的回合`, 'danger');
      this.startEnemyTurn();
      return;
    }
    this.busy = false;
    this.playerActor?.setPose('idle');
    this.actionsDisabled.value = false;
    this.showTurnBanner('你的回合');
  }

  private refreshTurnState(): void {
    if (this.state.phase === 'extract') return this.handleExtraction();
    const active = this.unitById(this.state.activeId);
    if (!active && this.state.phase === 'victory') {
      this.showVictoryOverlay();
      return;
    }
    if (!active && this.state.phase === 'defeat') {
      this.showDefeatOverlay();
      return;
    }
    if (!active && this.state.phase === 'retreat') {
      this.handleKunningRetreat();
      return;
    }
    if (active?.team === 'party') {
      this.clearTargeting();
      this.syncHud();
      this.busy = false;
      this.actionsDisabled.value = false;
      this.showTurnBanner('你的回合');
      return;
    }
    if (active?.team === 'enemy') {
      this.busy = true;
      this.actionsDisabled.value = true;
      this.startEnemyTurn();
      return;
    }
    this.beginTurn();
  }

  private runEnemyTurn(): void {
    if (this.ended || !this.lifecycle.isLive(this.runId)) return;
    const active = this.unitById(this.state.activeId);
    if (active?.team !== 'enemy') return;
    this.busy = true;
    this.actionsDisabled.value = true;
    // 教程的「首次移动/首次防御」回手：11 点位之后玩家能走出矿工近战范围，
    // 普通招式会打空但剧本照旧播「痛」——这两拍强制打成全站位（核心脉冲）。
    const scriptedSkill =
      this.isFirstBattle() && this.firstBattleTalkPending !== null ? MINER_QUAKE_SKILL : undefined;
    const forceHit = scriptedSkill !== undefined;
    const savedDodge = forceHit ? this.state.party.map((unit) => unit.dodge) : null;
    if (forceHit) {
      this.state = {
        ...this.state,
        party: this.state.party.map((unit) => ({ ...unit, dodge: 0 })),
      };
    }
    const result = applyBattleAction(
      this.state,
      scriptedSkill === undefined
        ? { kind: 'enemy-act' }
        : { kind: 'enemy-act', forceSkillId: scriptedSkill },
      this.setup,
    );
    this.state = savedDodge
      ? {
          ...result.state,
          party: result.state.party.map((unit, index) => ({
            ...unit,
            dodge: savedDodge[index] ?? unit.dodge,
          })),
        }
      : result.state;
    if (result.events.length === 0) {
      this.afterAction();
      return;
    }
    this.playSteps(result.events, () => this.afterAction());
  }

  private playerAction(action: BattleAction): void {
    if (this.ended || this.transitioning || !this.lifecycle.isLive(this.runId)) return;
    if (this.menuModal?.open === true) return;
    if (this.hasBattleModal()) return;
    if (this.busy || this.actionsDisabled.value) return;
    if (this.state.phase !== 'player' || this.state.activeId !== this.playerUnit().id) return;

    this.previousEnemy = false;
    const beforeSlot = this.playerUnit().slot;
    // 落点选择（post-move）的收尾和普通行动不同：选「留在原地」时要先把角色
    // 从冲刺位退回原点位；选别的点由 `animateMove` 从冲刺位接下。
    const resolvingLanding = action.kind === 'post-move';
    const result = applyBattleAction(this.state, action, this.setup);
    if (result.events.length === 0) return;
    if (settings.dormHints) {
      const lesson = action.kind === 'post-move' ? 'battle.landing' : action.kind === 'attack' ? 'battle.attack'
        : action.kind === 'move' ? 'battle.move' : action.kind === 'guard' ? 'battle.guard' : null;
      if (lesson && !this.learned(lesson)) markTutorialSeen(lesson, { preview: this.preview });
    }
    if (this.isFirstBattle()) {
      const after = result.state.party.find((unit) => unit.id === this.playerUnit().id);
      if (
        action.kind === 'move' &&
        !this.firstBattleMoveTalked &&
        after !== undefined &&
        after.slot !== beforeSlot
      ) {
        this.firstBattleTalkRequested = 'move';
      } else if (action.kind === 'guard' && !this.firstBattleGuardTalked) {
        this.firstBattleTalkRequested = 'guard';
      }
    }

    this.busy = true;
    this.actionsDisabled.value = true;
    this.state = result.state;
    this.setMoveMode(false);
    this.selectionPrompt?.setVisible(false);
    this.playerStatus.value = this.playerUnit();
    this.guarding.value = this.playerStatus.value.guarding;
    // 行动一开始就把底栏切到「行动中」：攻击键不再挂着「确认攻击」红色高亮，
    // 提示与摘要即时换成新一步的内容（旧版要等 afterAction 才同步，整段动画都挂着旧提示）。
    this.syncHud();
    this.playSteps(result.events, () => {
      if (this.isYangxin && !this.eliteHitTalked && hitElite(result.events, ELITE_CHU_ID)) {
        this.eliteHitTalked = true;
        this.showFirstBattleLines(CHU_HIT_LINES, () => this.afterAction());
        return;
      }
      // 落点选了「留在原地」：没有 move 事件，从冲刺位（目标身旁）退回原点位；
      // 选了别的点则由 `animateMove` 从冲刺位接下，并把 hold 清掉。
      // 攻击行动本身留下的 hold 不能在这里消费——那是给玩家选落点用的。
      const hold = resolvingLanding ? this.playerStrikeHold : null;
      if (hold) {
        this.playerStrikeHold = null;
        this.setHoldGhost(false);
        const actor = this.playerActor;
        if (!actor) {
          this.afterAction();
          return;
        }
        this.returnToSlot(actor, hold.homeSlot, () => this.afterAction());
        return;
      }
      this.afterAction();
    });
  }

  private afterAction(): void {
    if (!this.lifecycle.isLive(this.runId)) return;
    if (this.state.phase === 'extract') return this.handleExtraction();
    this.busy = false;
    this.setMoveMode(false);
    this.syncActorPositions();

    const pending = this.state.pendingMove;
    if (pending) {
      // 攻击已命中，等玩家选落点：activeId 仍是玩家，攻击/防御禁用、移动键改「留在原地」。
      this.selectedTargetId = pending.targetId;
      this.syncHud();
      return;
    }

    this.clearTargeting();
    this.syncHud();

    if (this.state.phase === 'victory') {
      this.showVictoryOverlay();
      return;
    }
    if (this.state.phase === 'defeat') {
      this.showDefeatOverlay();
      return;
    }
    if (this.state.phase === 'retreat') {
      this.handleKunningRetreat();
      return;
    }
    if (this.maybeStartKunningBossTalk(() => this.beginTurn())) return;
    const talk = this.firstBattleTalkPending;
    if (talk) {
      this.firstBattleTalkPending = null;
      if (talk === 'move') this.firstBattleMoveTalked = true;
      else this.firstBattleGuardTalked = true;
      const lines = talk === 'move' ? FIRST_BATTLE_MOVE_POST_LINES : FIRST_BATTLE_GUARD_POST_LINES;
      this.busy = true;
      this.actionsDisabled.value = true;
      this.showFirstBattleLines(lines, () => {
        if (this.ended || !this.lifecycle.isLive(this.runId)) return;
        this.busy = false;
        this.syncHud();
        this.beginTurn();
      });
      return;
    }
    this.beginTurn();
  }

  /** 当前场上的蒋妃（按 art/codexId；已倒下也返回，用于读 0 HP 判定）。 */
  private kunningBossUnit(): BattleUnit | null {
    return (
      this.state.enemies.find(
        (enemy) => enemy.art === 'jiangfei' || enemy.codexId === 'jiangfei',
      ) ?? null
    );
  }

  /**
   * 坤宁宫 Boss 战 5-A / 5-B 插入对话（先 A 后 B，各一次）。
   *
   * 在行动结算后、下一动开始前调用；播放期间 `busy/actionsDisabled` 冻结输入与回合推进，
   * 播完由 `next()` 继续原流程。终局/有弹窗/已结束一律不抢播。
   */
  private maybeStartKunningBossTalk(next: () => void): boolean {
    if (!this.isKunningBoss || this.ended || !this.lifecycle.isLive(this.runId)) return false;
    if (this.hasBattleModal() || this.introOpen) return false;
    if (this.talkVisible.value) return false;
    const boss = this.kunningBossUnit();
    const segment = nextKunningBossTalk({
      phase: this.state.phase,
      playerActions: this.state.playerActions ?? 0,
      playerAttackActions: this.state.playerAttackActions ?? 0,
      aPlayedAtPlayerActions: this.bossTalkAAtPlayerActions,
      bossHp: boss?.hp ?? 0,
      bossMaxHp: boss?.maxHp ?? 120,
      aPlayed: this.bossTalkAPlayed,
      bPlayed: this.bossTalkBPlayed,
    });
    if (segment === null) return false;
    if (segment === 'bossTalkA') {
      this.bossTalkAPlayed = true;
      this.bossTalkAAtPlayerActions = this.state.playerActions ?? 0;
    } else {
      this.bossTalkBPlayed = true;
    }
    this.busy = true;
    this.actionsDisabled.value = true;
    this.setMoveMode(false);
    this.clearTargeting();
    this.syncHud();
    this.startKunningBattleTalk(segment, () => {
      if (this.ended || !this.lifecycle.isLive(this.runId)) return;
      this.busy = false;
      this.syncHud();
      // 5-A 播完直接恢复原回合流转；若本击已跨过 70% 阈值，5-B 至少等下一次玩家行动后再播。
      next();
    });
    return true;
  }

  // ------------------------------------------------------------------ 操作

  private onAttack(): void {
    audioDirector.playClick();
    if (this.busy || this.introOpen || this.actionsDisabled.value) return;
    if (this.state.pendingMove) return;
    if (this.hasBattleModal()) return;
    if (!playerCanAttack(this.setup, this.playerUnit().id)) {
      if (this.isFirstBattle() && !this.firstBattleAttackLocked) {
        this.startFirstBattleAttackTalk();
        return;
      }
      this.flashHint('你还没有「解」——这一场只能移动或防御。', '还没有「解」');
      return;
    }

    // 已经选好技能：这次点「攻击」是确认目标并发动。
    if (this.targetingSkillId) {
      const target = this.attackTarget();
      if (!target) {
        this.flashHint(
          this.selectedTargetId ? '目标不在相邻点位。' : '请点击敌人选择目标。',
          this.selectedTargetId ? '够不着' : '选目标',
        );
        return;
      }
      const targeting = this.targetingSkillId;
      this.resetTap();
      this.cancelIcon.value = null;
      this.targetingSkillId = null;
      this.clearInvalidTarget();
      if (targeting.startsWith('item:')) {
        this.playerAction({
          kind: 'attack-item',
          itemId: targeting.slice('item:'.length),
          targetId: target.id,
        });
        return;
      }
      this.playerAction({ kind: 'attack', skillId: targeting, targetId: target.id });
      return;
    }

    const legal = this.legalEnemies().map(enemy => enemy.id);
    if (legal.length === 0) {
      this.flashHint('没有可攻击的目标，请先移动到敌人旁边。', '请先移动');
      return;
    }
    const skillIds = this.playerSetup()?.skills ?? [];
    if (skillIds.length === 0) return;
    const will = this.playerUnit().will;
    const skills = skillIds.map((id) => battleSkillCard(id, will));
    const attackItems = Object.values(ITEM_DEFS)
      .filter((def) => def.contexts.includes('attack') && (this.state.items[def.id] ?? 0) > 0)
      .map((def) => ({
        id: def.id,
        name: def.name,
        desc: def.desc,
        count: this.state.items[def.id] ?? 0,
      }));
    const select = (id: string, icon: string) => {
      audioDirector.playClick();
      this.skillModal = null;
      this.resetTap();
      this.cancelIcon.value = icon;
      this.recentSkill = id;
      this.targetingSkillId = id;
      this.selectedTargetId = initialTarget(legal, controlSettings(this.preview).preselectTarget);
      this.syncHud();
    };
    const guided = settings.dormHints && !this.learned('battle.attack');
    const selectSkill = (skillId: string) => {
      select(skillId, battleSkillCard(skillId, will).icon);
      if (guided) this.teachEnemy();
    };
    this.skillModal = openBattleSkill(this.mvvm, {
      will,
      skills,
      recent: this.recentSkill,
      items: attackItems,
      onSelect: selectSkill,
      onSelectItem: itemId => select(`item:${itemId}`, ITEM_ICON_KEYS[itemId]),
      onClose: () => {
        this.skillModal = null;
      },
    });
    if (guided) {
      const available = skills.filter(skill => !skill.disabled);
      if (available.length) this.teach(available.map(skill => skill.name), battleGuideText.skill, index => {
        const skill = available[index];
        if (!skill || !this.skillModal?.open) return;
        this.skillModal.close();
        selectSkill(skill.id);
      });
    }
  }

  private onItem(): void {
    audioDirector.playClick();
    if (this.busy || this.ended || this.actionsDisabled.value) return;
    if (this.hasBattleModal()) return;
    if (this.state.activeId !== this.playerUnit().id) return;
    if (this.playerUnit().hp >= this.playerUnit().maxHp) {
      this.flashHint('生命已满，先别浪费小馒头。', '生命已满');
      return;
    }
    const items = Object.values(ITEM_DEFS)
      .filter((def) => def.contexts.includes('battle'))
      .map((def) => ({
        id: def.id,
        name: def.name,
        desc: def.desc,
        count: this.state.items[def.id] ?? 0,
      }));
    if (items.every((item) => item.count <= 0)) {
      this.flashHint('没有可用的战斗物品。', '物品');
      return;
    }
    this.itemModal = openBattleItems(this.mvvm, {
      scene: this,
      items,
      onSelect: (itemId) => {
        this.itemModal = null;
        audioDirector.action('custom');
        this.playSfx(RPG_UI_ASSET_KEYS.sfx.itemUse, 0.7);
        this.playerAction({ kind: 'use-item', itemId });
      },
      onClose: () => {
        this.itemModal = null;
      },
    });
  }

  private onMove(): void {
    audioDirector.playClick();
    if (this.busy || this.ended || this.actionsDisabled.value) return;
    if (this.hasBattleModal()) return;
    if (this.state.activeId !== this.playerUnit().id) return;
    if (this.targetingSkillId) {
      this.clearTargeting();
      this.syncHud();
      this.flashHint('已取消选择目标；点「攻击」重新选择技能。', '已取消', false);
      return;
    }
    if (this.state.pendingMove) {
      this.playerAction({ kind: 'post-move', slot: this.playerUnit().slot });
      return;
    }
    this.setMoveMode(!this.moveMode);
  }

  private setMoveMode(enabled: boolean): void {
    if (this.moveMode === enabled) {
      this.updateSlotInteractivity();
      return;
    }
    this.moveMode = enabled;
    this.updateSlotInteractivity();
    this.syncHud();
  }

  private onSlotPointer(slot: SlotId): void {
    if (this.busy || this.ended || this.talkVisible.value) return;
    if (this.hasBattleModal()) return;
    if (this.state.activeId !== this.playerUnit().id) return;

    const pending = this.state.pendingMove;
    if (pending) {
      if (slot !== this.playerUnit().slot && !pending.slots.includes(slot)) return;
      this.playerAction({ kind: 'post-move', slot });
      return;
    }

    if (!this.moveMode) return;
    const from = this.playerUnit().slot;
    if (slot === from || !isAdjacentSlot(from, slot)) return;
    if (isSlotOccupied(this.state, slot)) return;
    this.setMoveMode(false);
    this.playerAction({ kind: 'move', slot });
  }

  private onEnemyPointer(id: string): void {
    if (this.ended || this.busy || this.talkVisible.value || this.state.pendingMove) return;
    if (this.hasBattleModal()) return;
    if (this.menuModal?.open === true) return;
    if (!this.targetingSkillId) {
      this.flashHint('先点「攻击」选择技能，再选目标。', '先选技能');
      return;
    }
    const enemy = this.state.enemies.find((unit) => unit.id === id && unit.hp > 0);
    if (!enemy) return;
    const reason = this.targetInvalidReason(enemy);
    audioDirector.action(reason ? 'reject' : 'click');
    if (reason) {
      this.playInvalidTarget(enemy, reason);
      return;
    }
    this.clearInvalidTarget();
    this.selectedTargetId = id;
    this.syncHud();
  }

  private hasBattleModal(): boolean {
    return this.statusModal !== null || this.logModal !== null || this.skillModal?.open === true ||
      this.itemModal?.open === true || this.codexModal?.open === true;
  }

  private canInspect(): boolean {
    return !this.busy && !this.ended && !this.transitioning && !this.introOpen &&
      !this.actionsDisabled.value && !this.hasBattleModal() && !this.menuModal?.open &&
      !this.guide?.active && !this.talkVisible.value;
  }

  private openLog(): void {
    this.resetTap();
    if (!this.canInspect()) return;
    audioDirector.playClick();
    this.logModal = openBattleLog(this.mvvm, this.state.log, () => { this.logModal = null; });
  }

  private openStatus(): void {
    this.resetTap();
    if (!this.canInspect()) return;
    audioDirector.playClick();
    const player = this.playerUnit();
    const lines = statusLines(player, this.run.activeBuffs);
    for (const enemy of this.livingEnemies()) {
      const loss = critLoss(this.setup, enemy);
      if (loss) lines.push(`▼ ${enemy.name}　暴击 −${loss}（本场）`);
    }
    this.statusModal = openBattleStatus(this.mvvm, `${player.name} Lv.${player.level} · 战斗属性`, lines,
      () => { this.statusModal = null; });
  }

  private openCodex(): void {
    this.resetTap();
    if (this.ended || this.busy || this.introOpen) return;
    if (this.hasBattleModal()) return;
    if (this.menuModal?.open === true) return;
    audioDirector.playClick();
    const snapshot = buildBattleCodexView(this.setup, this.state, this.knownEnemies, {
      activeBuffs: this.run.activeBuffs,
    });
    this.codexModal = openBattleCodex(this.mvvm, {
      scene: this,
      entries: snapshot.entries,
      statusTable: snapshot.statusTable,
      onClose: () => {
        this.codexModal = null;
      },
    });
  }

  private updateSlotInteractivity(): void {
    const playerTurn =
      !this.busy &&
      !this.ended &&
      this.state.activeId === this.playerUnit().id &&
      this.state.phase === 'player';
    const from = this.playerUnit().slot;
    const pending = this.state.pendingMove;
    const targets = new Set<SlotId>();
    if (pending) {
      for (const slot of pending.slots) targets.add(slot);
      targets.add(from);
    } else if (this.moveMode) {
      for (const slot of adjacentSlots(from)) {
        if (!isSlotOccupied(this.state, slot)) targets.add(slot);
      }
    }
    for (const slot of SLOT_ORDER) {
      const zone = this.slotZones.get(slot);
      if (!zone?.input) continue;
      zone.input.enabled = playerTurn && targets.has(slot);
    }
  }

  // ------------------------------------------------------------------ 动画队列

  /**
   * 近身攻击的冲刺（2026-11-25）：先快速冲到目标身旁，再播攻击帧，最后快速回位。
   *
   * 只动表现层脚底坐标（影子/深度跟着 `setPosition` 走），不改 `state` 里的点位；
   * 判定、背袭、落点选择全部仍按真实站位算。
   * `reduced` 下整段位移取消（原地出招），与「prefers-reduced-motion 不做位移」一致。
   */
  private lungeToStrike(
    actor: BattleActor,
    targetSlot: SlotId,
    onDone: () => void,
    options: { readonly dashMs?: number; readonly trail?: number; readonly speedLines?: boolean } = {},
  ): void {
    if (this.reduced) {
      onDone();
      return;
    }
    const from = actor.position;
    const strike = meleeStrikePoint(
      from,
      this.layout.slots[targetSlot],
      this.layout.spacing,
    );
    const trail = Math.max(1, Math.floor(options.trail ?? 1));
    // 解离突刺多留两层残影 + 一条速度线：冲刺读起来才「快」。
    // 残影摆在起点与 1/3、2/3 处，跟随角色当前朝向镜像。
    for (let index = 0; index < trail; index += 1) {
      const t = trail === 1 ? 0 : index / (trail + 1);
      afterimage(this, actor.display.texture.key, from.x + (strike.x - from.x) * t, from.y + (strike.y - from.y) * t, {
        scale: Math.abs(actor.display.scaleX),
        flipX: actor.display.flipX,
        alpha: trail === 1 ? 0.3 : 0.16 + 0.08 * index,
        ms: trail === 1 ? 200 : 260,
        depth: LAYERS.effects + 4,
      });
    }
    if (options.speedLines === true) {
      speedLines(this, from, strike, {
        reduced: this.reduced,
        depth: LAYERS.effects + 2,
        seed: this.seed,
      });
    }
    this.moveActorFeet(actor, strike, options.dashMs ?? 115, 'Quad.easeOut', onDone);
  }

  /** 攻击结束后退回原点位（怪物技能、背袭/闪避、教程出拳都走这里）。 */
  private returnToSlot(actor: BattleActor, slot: SlotId, onDone: () => void): void {
    if (this.reduced) {
      onDone();
      return;
    }
    const point = this.layout.slots[slot];
    this.moveActorFeet(actor, point, 125, 'Quad.easeIn', onDone);
  }

  /** 把角色的脚底从前一点补间到目标点（`setPosition` 会同步影子与深度）。 */
  private moveActorFeet(
    actor: BattleActor,
    to: BattlePoint,
    ms: number,
    ease: string,
    onDone: () => void,
  ): void {
    const from = actor.position;
    const clock = { t: 0 };
    this.tweens.add({
      targets: clock,
      t: 1,
      duration: ms / this.actionSpeed,
      ease,
      onUpdate: () => {
        actor.setPosition(
          Phaser.Math.Linear(from.x, to.x, clock.t),
          Phaser.Math.Linear(from.y, to.y, clock.t),
        );
      },
      onComplete: () => {
        actor.setPosition(to.x, to.y);
        if (this.lifecycle.isLive(this.runId)) onDone();
      },
    });
  }

  private playSteps(events: readonly BattleEvent[], done: () => void): void {
    const runId = this.runId;
    const playback = actionPlayback(events, this.encounterSpeed, seenBattles(this.preview));
    this.actionSpeed = playback.speed;
    const steps: Step[] = [];
    for (let index = 0; index < events.length; index += 1) {
      const event = events[index]!;
      // 表现层配对：core 事件顺序仍是 [dodge, attack|enemy-skill(dodged:true)]；
      // 相邻配对成功时跳过 dodge 独立步骤，把它交给攻击方步骤在动作 65% 处触发（§8.3）。
      if (event.kind === 'dodge') {
        const follower = events[index + 1];
        if (
          follower
          && (follower.kind === 'attack' || follower.kind === 'enemy-skill')
          && dodgePairsWithAttack(event, follower)
        ) {
          continue;
        }
        const step = this.stepForEvent(event);
        if (step) steps.push(step);
        continue;
      }
      const previous = index > 0 ? events[index - 1] : undefined;
      const pairedDodge = previous?.kind === 'dodge'
        && (event.kind === 'attack' || event.kind === 'enemy-skill')
        && dodgePairsWithAttack(previous, event)
        ? previous
        : null;
      const step = this.stepForEvent(event, pairedDodge);
      if (step) steps.push(step);
    }
    const run = (index: number): void => {
      if (!this.lifecycle.isLive(runId) || this.ended) return;
      if (index >= steps.length) {
        if (this.isKitchen && !this.reduced && playback.first.length) rememberBattle(this.preview, ...playback.first);
        done();
        return;
      }
      steps[index]!(nextStep(run, index + 1));
    };
    run(0);
  }

  private stepForEvent(event: BattleEvent, pairedDodge: DodgeEvent | null = null): Step | null {
    switch (event.kind) {
      case 'turn-start':
        return (next) => next();
      case 'move':
        return (next) => this.animateMove(event, next);
      case 'attack':
        return (next) => this.animateAttack(event, next, pairedDodge ?? undefined);
      case 'guard':
        return (next) => this.animateGuard(next);
      case 'wait':
        return (next) => this.animateWait(next);
      case 'heal':
        return (next) => this.animateHeal(event, next);
      case 'item-attack':
        return (next) => this.animateItemAttack(event, next);
      case 'enemy-face':
        return (next) => this.animateEnemyFace(event, next);
      case 'enemy-move':
        return (next) => this.animateEnemyMove(event, next);
      case 'enemy-skill':
        return (next) => this.animateEnemySkill(event, next, pairedDodge ?? undefined);
      case 'status-apply':
        return (next) => this.animateStatusApply(event, next);
      case 'guard-swap':
        return (next) => this.animateGuardSwap(event, next);
      case 'dodge':
        return (next) => this.animateDodge(event, next);
      case 'protocol':
        this.protocolStarted = true;
        return (next) => this.animateProtocol(next);
      case 'reinforce':
        return (next) => this.animateReinforce(event, next);
      case 'summon':
        return (next) => this.animateSummon(event, next);
      case 'retreat':
        return () => this.handleKunningRetreat();
      case 'victory':
        return (next) => this.animateVictory(next);
      case 'defeat':
        return (next) => this.animateDefeat(next);
      case 'log':
        return (next) => next();
      default:
        return (next) => next();
    }
  }

  private animateMove(
    event: Extract<BattleEvent, { kind: 'move' }>,
    next: () => void,
  ): void {
    const actor = this.playerActor;
    const from = this.layout.slots[event.from];
    const to = this.layout.slots[event.to];
    const hold = this.playerStrikeHold;
    this.playerStrikeHold = null;
    if (hold) this.setHoldGhost(false);
    if (!actor) {
      next();
      return;
    }
    // 解离突刺的落点选择：角色此刻还停在目标身旁（冲刺位），
    // 直接从这个位置借势落到选中的点位，不要先瞬移回原点再走一遍。
    const start = hold ? actor.position : from;
    if (!hold) actor.setPosition(from.x, from.y);
    this.playSfx(BATTLE_ASSET_KEYS.sfx.blink, 0.28, 1.1);

    if (this.reduced) {
      actor.setPosition(to.x, to.y);
      actor.setMirror(this.playerFlipForSlot(event.to));
      next();
      return;
    }

    const mid = { x: (start.x + to.x) / 2, y: (start.y + to.y) / 2 };
    const outward = {
      x: mid.x - this.layout.slots.center.x,
      y: mid.y - this.layout.slots.center.y,
    };
    const length = Math.max(1, Math.hypot(outward.x, outward.y));
    const control = {
      x: mid.x + (outward.x / length) * 70,
      y: mid.y + (outward.y / length) * 70,
    };
    const clock = { t: 0 };
    let trailed = 0;
    this.tweens.add({
      targets: clock,
      t: 1,
      duration: 340 / this.actionSpeed,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        const t = clock.t;
        const one = 1 - t;
        const x = one * one * start.x + 2 * one * t * control.x + t * t * to.x;
        const y = one * one * start.y + 2 * one * t * control.y + t * t * to.y;
        actor.setPosition(x, y);
        if (!this.reduced && trailed < 2 && t > (trailed + 1) * 0.3) {
          trailed += 1;
          afterimage(this, BATTLE_PLAYER_ART.key, x, y, {
            scale: BATTLE_PLAYER_ART.displayScale,
            flipX: actor.display.flipX,
            alpha: 0.32,
            ms: 220,
          });
        }
      },
      onComplete: () => {
        actor.setPosition(to.x, to.y);
        actor.setMirror(this.playerFlipForSlot(event.to));
        impactRing(this, to.x, to.y - 46, {
          color: PAPER,
          radius: 50,
          ms: 180,
          reduced: this.reduced,
          depth: LAYERS.effects - 10,
        });
        next();
      },
    });
  }

  private animateAttack(
    event: Extract<BattleEvent, { kind: 'attack' }>,
    next: () => void,
    pairedDodge?: DodgeEvent,
  ): void {
    const actor = this.playerActor;
    const targetActor = this.enemyActorFor(event.targetId);
    // 按**所选技能**挑帧动画：普通攻击 = 匕首短刺，解离突刺 = 冲刺条；
    // 空手形态（金殿第一场）任何招式都只有那条拳/突刺，绝不误用匕首条。
    const track = playerStrikeTrack(this.playerForm(), event.skillId);
    const strip = BATTLE_PLAYER_STRIKES[track];
    const fireDodge = this.onceDodgeTrigger(pairedDodge);
    const runId = this.runId;
    if (!actor) {
      if (pairedDodge) {
        const total = (this.reduced ? 160 : strip.frameCount * strip.frameMs) / this.actionSpeed;
        this.time.delayedCall(dodgeTriggerMs(total), () => {
          if (!this.lifecycle.isLive(runId)) return;
          fireDodge?.();
          next();
        });
      } else {
        next();
      }
      return;
    }
    const fromPoint = this.layout.slots[event.from];
    let targetPoint = event.dodged
      ? {
          x: this.layout.slots[event.targetSlot].x,
          y: this.layout.slots[event.targetSlot].y - 180,
        }
      : targetActor?.headPoint ??
        {
          x: this.layout.slots[event.targetSlot].x,
          y: this.layout.slots[event.targetSlot].y - 180,
        };
    // 帝心所钟代承（邮件 uid=293）：命中（未闪避）且原目标（蒋妃）槽位可解析时，
    // 玩家仍朝原选中的蒋妃方向冲刺出招；实际承伤的友方（event.targetSlot）从自己的槽位移到
    // 「玩家 → 蒋妃」攻击线上、蒋妃身前拦下这一击。闪避 / 缺原目标 / 同点退化时计划为 null，沿用旧行为。
    const intendedSlot = event.redirectedFrom
      ? (this.unitById(event.redirectedFrom)?.slot ?? null)
      : null;
    const intendedPoint = intendedSlot === null ? null : this.layout.slots[intendedSlot];
    const redirectPlan =
      !event.dodged && intendedPoint !== null
        ? planDixinRedirectAnimation({
            from: fromPoint,
            intended: intendedPoint,
            spacing: this.layout.spacing,
          })
        : null;
    const facesRight = (redirectPlan && intendedPoint !== null ? intendedPoint : targetPoint).x >= fromPoint.x;
    actor.setMirror(!facesRight);
    // 冲出去之后是否留在目标身旁：解离突刺非背袭命中会进入落点选择，
    // 这一步的状态在进动画队列前已写进 `state`（`playerAction` 先落 state 再播）。
    const holdsForLanding = this.playerStrikeHoldAllowed();
    const strike = redirectPlan
      ? redirectPlan.playerStrike
      : meleeStrikePoint(
          fromPoint,
          this.layout.slots[event.targetSlot],
          this.layout.spacing,
        );
    /** 解离突刺专属的**演出层**加码（白闪/速度线/多重残影/更重的屏震），不改判定。 */
    const dissolve = track === 'dagger-dissolve';
    const dashMs = dissolve ? 95 : 115;
    const blockerActor = redirectPlan ? targetActor : undefined;

    const swing = (): void => {
      this.playSfx(BATTLE_ASSET_KEYS.sfx.slash, 0.9);
      actor.playTrack(
        strip,
        {
          reduced: this.reduced,
          speed: this.actionSpeed,
          // 闪避表现挂在攻击帧条进度 65%：命中帧 onHit 照常（dodged 直接 return），
          // 65% 时闪避者才位移并弹字；卡肉期间 attackElapsed 不走，所以按动作进度触发。
          ...(fireDodge
            ? { atFraction: { fraction: DODGE_TRIGGER_FRACTION, fire: fireDodge } }
            : {}),
        },
        () => {
          // 帝心所钟：目标已由 core 换成实际承伤的友方（targetId/targetSlot 都是友方）；
          // 蒋妃本体不受击、不闪白，只在两人之间补一条金色护持光链与「帝心所钟」小字。
          if (event.redirectedFrom) {
            // 拦截命中：落点取挡刀友方**此刻**的头顶（已移到攻击线上；reduced 原地不动）。
            if (redirectPlan) targetPoint = targetActor?.headPoint ?? targetPoint;
            const source = this.unitById(event.redirectedFrom);
            const sourcePoint = source ? this.layout.slots[source.slot] : null;
            if (sourcePoint) this.playDixinGuardFx(sourcePoint, targetPoint);
            this.lastRedirect = {
              from: event.redirectedFrom,
              to: event.redirectedTo ?? event.targetId,
            };
            this.syncHud();
          }
          if (event.dodged) {
            // 目标在 dodge 事件里已经闪到相邻空位；攻击只落空，不结算伤害/图鉴。
            return;
          }
          const crit = event.crit === true;
          targetActor?.flash(crit ? GOLD : 0xffffff, crit ? CRIT_FX_TIMING.targetFlashMs : 70);
          // 命中即解锁图鉴；预览只更新内存，不写盘。
          // markEnemyKnown 会从 storage 重新读；预览没有写盘，必须和当前内存集合求并，
          // 否则同一场预览里攻击第二只怪会把第一只的解锁状态冲掉。
          this.markUnitAndSourceKnown(event.targetId, event.redirectedFrom);
          bladeTrail(
            this,
            { x: strike.x + (facesRight ? 74 : -74), y: strike.y - 104 },
            { x: targetPoint.x, y: targetPoint.y + 34 },
            { reduced: this.reduced, depth: LAYERS.effects + 12 },
          );
          hitBurst(this, targetPoint.x, targetPoint.y + 30, {
            color: event.backstab ? 0xffe3a8 : GOLD,
            backstab: event.backstab,
            reduced: this.reduced,
            seed: this.seed + event.amount,
            depth: LAYERS.effects + 8,
          });
          const badge = strikeBadge(event.crit, event.backstab, resolveSkill(event.skillId).backstabMultiplier);
          if (crit) {
            // 暴击：64px 强化伤害数字 + 红金「暴击！」大字/爆闪（背袭+暴击时加二级背袭标签）。
            this.floatDamage(event.amount, targetPoint, GOLD, true);
            this.showCritFeedback({
              head: targetPoint,
              damageText: `-${event.amount}`,
              variant: 'player',
              backstab: event.backstab,
              backstabMultiplier: resolveSkill(event.skillId).backstabMultiplier,
              seed: this.seed + event.amount,
              fxPoint: { x: targetPoint.x, y: targetPoint.y + 30 },
            });
          } else {
            this.floatDamage(event.amount, targetPoint, badge ? GOLD : DANGER);
            if (badge) this.showImpactBadge(badge, targetPoint.x);
          }
          const enemy = this.state.enemies.find((unit) => unit.id === event.targetId);
          const hpBefore = Math.min(
            enemy?.maxHp ?? Number.POSITIVE_INFINITY,
            event.targetHp + event.amount,
          );
          const hpMax = enemy?.maxHp ?? event.targetHp + event.amount;
          if (redirectPlan && targetActor) {
            // 代承命中：血条下降画在挡刀友方（拦截位置）头顶，选中目标（蒋妃）的血条保持不动。
            this.animateRedirectTargetHp(targetActor, hpBefore, event.targetHp, hpMax);
          } else {
            this.animateTargetHp(event.targetId, hpBefore, event.targetHp, hpMax);
          }
          this.playSfx(
            event.backstab ? BATTLE_ASSET_KEYS.sfx.backstab : BATTLE_ASSET_KEYS.sfx.hit,
            event.backstab ? 1 : 0.85,
          );
          if (crit) {
            // 复用现有 hit 音做一记低音强调，不新增资源 key。
            this.playSfx(BATTLE_ASSET_KEYS.sfx.hit, CRIT_FX_TIMING.extraHitVolume, CRIT_FX_TIMING.extraHitRate);
          }
          screenRumble(this, {
            ms: crit ? CRIT_FX_TIMING.rumbleMs : event.backstab ? 200 : dissolve ? 160 : 110,
            intensity: crit
              ? CRIT_FX_TIMING.rumbleIntensity
              : event.backstab ? 0.01 : dissolve ? 0.008 : 0.005,
            reduced: this.reduced,
          });
          if (event.backstab && !crit && !this.reduced) this.cameras.main.flash(90, 216, 183, 106);
          // 解离突刺的「帅气」加码：命中一记短白闪 + 刀刃余像。纯演出，不碰任何判定。
          if (dissolve && !this.reduced) {
            if (!crit) this.cameras.main.flash(70, 236, 245, 255);
            afterimage(this, actor.display.texture.key, strike.x, strike.y, {
              scale: Math.abs(actor.display.scaleX),
              flipX: actor.display.flipX,
              // 攻击条的身体中心不在帧中心（`originX`），残影必须同源，否则横移半个身子。
              originX: actor.display.originX,
              alpha: 0.24,
              ms: 240,
              depth: LAYERS.effects + 6,
            });
          }
          if (crit && !this.reduced) {
            // 暴击暖金白闪放在最后：与解离突刺叠在同一命中帧时仍以暴击闪光收尾。
            this.cameras.main.flash(CRIT_FX_TIMING.flashMs, ...CRIT_FLASH_RGB.player);
          }
          if (event.targetHp <= 0 && this.state.enemies.some((enemy) => enemy.hp > 0)) {
            this.time.delayedCall((this.reduced ? 60 : 220) / this.actionSpeed, () => {
              if (this.lifecycle.isLive(this.runId)) {
                targetActor?.die({ reduced: this.reduced, speed: this.actionSpeed, player: false });
              }
            });
          }
        },
        () => {
          if (!this.lifecycle.isLive(this.runId)) return;
          // 帝心所钟代承：收势时挡刀友方退回自己的槽位（reduced 下 `returnToSlot` 原地同步回调），
          // 与玩家回位（或解离突刺留位等落点）一起收尾：两边都完成才 `next()` 一次。
          const tasks: Array<(done: () => void) => void> = [];
          if (holdsForLanding) {
            // 停在目标身旁，等玩家选落点（`post-move` 再从当前位置落地）。
            this.playerStrikeHold = { homeSlot: event.from };
            this.setHoldGhost(true);
          } else {
            tasks.push((done) => this.returnToSlot(actor, event.from, done));
          }
          if (redirectPlan && targetActor) {
            tasks.push((done) => this.returnToSlot(targetActor, event.targetSlot, done));
          }
          if (tasks.length === 0) {
            next();
            return;
          }
          let remaining = tasks.length;
          const finishOne = (): void => {
            remaining -= 1;
            if (remaining === 0) next();
          };
          for (const task of tasks) task(finishOne);
        },
      );
    };

    // 挡刀友方与玩家同一拍起跑、先落位（同 duration 但先创建 tween，onComplete 在前），
    // 保证命中帧时它已经在玩家刀锋与蒋妃之间。
    if (redirectPlan && blockerActor && !this.reduced) {
      this.moveActorFeet(
        blockerActor,
        redirectPlan.intercept,
        Math.min(DIXIN_INTERCEPT.enterMs, dashMs),
        'Quad.easeOut',
        () => {},
      );
    }
    this.lungeToStrike(actor, redirectPlan && intendedSlot !== null ? intendedSlot : event.targetSlot, swing, {
      dashMs,
      trail: dissolve ? 3 : 1,
      speedLines: dissolve,
    });
  }

  /** 帝心所钟护持表现：蒋妃 → 承伤友方的金色光链 + 护盾弧线 + 小字（reduced 只留静态图形）。 */
  private playDixinGuardFx(
    from: { readonly x: number; readonly y: number },
    head: { readonly x: number; readonly y: number },
  ): void {
    const shieldColor = 0xffd98a;
    guardShield(this, head.x, head.y + 54, {
      reduced: this.reduced,
      depth: LAYERS.effects + 12,
    });
    const chain = this.add.graphics().setDepth(LAYERS.effects + 11);
    const start = { x: from.x, y: from.y - 160 };
    const end = { x: head.x, y: head.y + 40 };
    const segments = 9;
    chain.lineStyle(2.5, shieldColor, 0.85);
    for (let index = 0; index < segments; index += 2) {
      const t0 = index / segments;
      const t1 = Math.min(1, (index + 1) / segments);
      chain.lineBetween(
        Phaser.Math.Linear(start.x, end.x, t0),
        Phaser.Math.Linear(start.y, end.y, t0) - Math.sin(t0 * Math.PI) * 18,
        Phaser.Math.Linear(start.x, end.x, t1),
        Phaser.Math.Linear(start.y, end.y, t1) - Math.sin(t1 * Math.PI) * 18,
      );
    }
    chain.lineStyle(1.5, 0xfff3d6, 0.75);
    chain.strokeCircle(end.x, end.y, 74);
    chain.setScrollFactor(0);
    if (this.reduced) {
      chain.setAlpha(0.65);
      this.time.delayedCall(240, () => chain.destroy());
    } else {
      this.tweens.add({
        targets: chain,
        alpha: 0,
        duration: 360,
        ease: 'Quad.easeOut',
        onComplete: () => chain.destroy(),
      });
    }
    this.showDixinRedirectTag(end);
  }

  /**
   * 「帝心所钟 · 代承」金紫小标：画在**实际承伤者**头顶、普通伤害数字上方（避开 -X 飘字）。
   */
  private showDixinRedirectTag(head: { readonly x: number; readonly y: number }): void {
    const plan = getViewportPlan();
    const text = `${resolveSkill('jiangfei.dixin').name} · 代承`;
    const label = makeSceneText(this, 0, 0, text, {
      size: 23,
      color: GOLD,
      bold: true,
      stroke: 3,
    });
    const boxW = label.width + 26;
    const boxH = 40;
    const bg = this.add.graphics();
    bg.fillStyle(0x3d2452, 0.92);
    bg.fillRoundedRect(-boxW / 2, -boxH / 2, boxW, boxH, 12);
    bg.lineStyle(2, 0xffd98a, 0.95);
    bg.strokeRoundedRect(-boxW / 2, -boxH / 2, boxW, boxH, 12);
    const x = Phaser.Math.Clamp(head.x, boxW / 2 + 12, plan.designWidth - boxW / 2 - 12);
    // 普通伤害飘字在 head.y - 88（紧凑位 head.y - 8），标签放到伤害数字上方避免叠字。
    const y = Math.max(this.layout.fieldTop + 42, head.y - 138);
    const tag = this.add
      .container(x, y, [bg, label])
      .setDepth(LAYERS.effects + 62)
      .setScrollFactor(0);
    bg.setScrollFactor(0);
    label.setScrollFactor(0);
    this.tweens.add({
      targets: tag,
      y: y - 22,
      alpha: 0,
      delay: this.reduced ? 240 : 480,
      duration: this.reduced ? 140 : 320,
      ease: 'Sine.easeOut',
      onComplete: () => tag.destroy(),
    });
  }

  /**
   * 等落点期间把停在目标身旁的玩家立绘压成半透明「借势」态。
   *
   * 玩家停在目标身旁时，上排空位的落点环正好落在他的立绘后面；配合
   * `drawHighlights` 的抬层（`slotHighlightDepth(true)`）让四个落点都完整可读。
   */
  private setHoldGhost(on: boolean): void {
    this.playerActor?.display.setAlpha(on ? HOLD_GHOST_ALPHA : 1);
  }

  /** 这次攻击结束后是否要停在目标身旁等落点选择（解离突刺非背袭命中）。 */
  private playerStrikeHoldAllowed(): boolean {
    return this.state.pendingMove !== null && !this.reduced;
  }

  /** 同一 dodge 事件只允许触发一次（帧进度/兜底/配对路径共用）。 */
  private onceDodgeTrigger(dodge: DodgeEvent | undefined): (() => void) | undefined {
    if (!dodge) return undefined;
    const runId = this.runId;
    let fired = false;
    return () => {
      if (fired || !this.lifecycle.isLive(runId)) return;
      fired = true;
      this.triggerDodge(dodge);
    };
  }

  /** 兜底路径：按攻击动作总时长（已按 actionSpeed 折算）的 65% 触发闪避。 */
  private scheduleDodgeFallback(fire: (() => void) | undefined, totalMs: number): void {
    if (!fire) return;
    const runId = this.runId;
    this.time.delayedCall(dodgeTriggerMs(totalMs), () => {
      if (this.lifecycle.isLive(runId)) fire();
    });
  }

  /** 未配对 dodge 事件的兜底：立即播整套闪避 + 沿用 140ms 步进，不吞事件。 */
  private animateDodge(
    event: DodgeEvent,
    next: () => void,
  ): void {
    const runId = this.runId;
    if (!this.triggerDodge(event)) {
      next();
      return;
    }
    this.time.delayedCall(DODGE_FX_TIMING.stepMs / this.actionSpeed, () => {
      if (this.lifecycle.isLive(runId)) next();
    });
  }

  /**
   * 闪避的视觉主体（纯表现）：专属音效 + 大字 + 非 reduced 的多层特效/位移/轻震。
   * 由配对攻击的 `atFraction`（65%）或未配对兜底调用；`reduced` 仍留音效+静态大字+直接落位。
   */
  private triggerDodge(event: DodgeEvent): boolean {
    const isPlayer = event.actorId === this.playerUnit().id;
    const actor = isPlayer ? this.playerActor : this.enemyActorFor(event.actorId);
    const from = this.layout.slots[event.from];
    const to = this.layout.slots[event.to];
    if (!actor) {
      return false;
    }
    const runId = this.runId;
    const textureKey = actor.display.texture.key;
    const flipX = actor.display.flipX;
    const scale = Math.abs(actor.display.scaleX);
    const originX = actor.display.originX;
    // 闪避者落点头顶（大字落点用；从角色当前脚底到头顶的高度反推，玩家/敌人/不同形态一致）。
    const figureHeight = Math.max(0, actor.position.y - actor.headPoint.y);
    const headY = to.y - figureHeight;
    // 专属闪避音（不再复用移动/闪现的 blink 变调）；大字与音效先于分支，reduced 也完整保留。
    this.playSfx(BATTLE_ASSET_KEYS.sfx.dodge, 0.86);
    playDodgeLabel(this, {
      from,
      to,
      headY,
      reduced: this.reduced,
      designWidth: getViewportPlan().designWidth,
      fieldTop: this.layout.fieldTop,
      fieldBottom: this.layout.fieldBottom,
      speed: this.actionSpeed,
    });
    if (this.reduced) {
      actor.setPosition(to.x, to.y);
      if (isPlayer) actor.setMirror(this.playerFlipForSlot(event.to));
      return true;
    }
    // 非 reduced：起点拖影/路径速度线/弧形刀光/落点冲击环+星芒微粒（纯表现）。
    playDodgeBurst(this, {
      textureKey,
      from,
      to,
      headY,
      scale,
      flipX,
      originX,
      reduced: this.reduced,
      seed: this.seed + this.state.seq,
      depth: LAYERS.effects,
      speed: this.actionSpeed,
    });
    // 角色本体沿闪避路径快速冲过去（轻量位移，不改判定）；落点短促高光。
    const clock = { t: 0 };
    this.tweens.add({
      targets: clock,
      t: 1,
      duration: DODGE_FX_TIMING.moveMs / this.actionSpeed,
      ease: 'Quad.easeOut',
      onUpdate: () => {
        if (!this.lifecycle.isLive(runId)) return;
        actor.setPosition(
          Phaser.Math.Linear(from.x, to.x, clock.t),
          Phaser.Math.Linear(from.y, to.y, clock.t),
        );
      },
      onComplete: () => {
        if (!this.lifecycle.isLive(runId)) return;
        actor.setPosition(to.x, to.y);
        if (isPlayer) actor.setMirror(this.playerFlipForSlot(event.to));
        actor.flash(PAPER, DODGE_FX_TIMING.flashMs);
      },
    });
    // 轻微镜头反馈（reduced 时 screenRumble 内部直接跳过，不震屏）。
    screenRumble(this, {
      ms: DODGE_FX_TIMING.rumbleMs,
      intensity: DODGE_FX_TIMING.rumbleIntensity,
      reduced: this.reduced,
    });
    return true;
  }

  private animateGuard(next: () => void): void {
    const actor = this.playerActor;
    actor?.setPose('guard');
    if (actor) {
      guardShield(this, actor.position.x, actor.headPoint.y + 54, {
        reduced: this.reduced,
        depth: LAYERS.effects + 8,
      });
    }
    this.playSfx(BATTLE_ASSET_KEYS.sfx.guard, 0.75);
    this.time.delayedCall((this.reduced ? 120 : 280) / this.actionSpeed, next);
  }

  private animateWait(next: () => void): void {
    const actor = this.playerActor;
    if (actor) this.floatLabel('待机', actor.headPoint.x, actor.headPoint.y - 50, MUTED);
    this.time.delayedCall((this.reduced ? 80 : 200) / this.actionSpeed, next);
  }

  private animateHeal(
    event: Extract<BattleEvent, { kind: 'heal' }>,
    next: () => void,
  ): void {
    const actor = this.playerActor;
    if (!actor) {
      next();
      return;
    }
    this.playSfx(BATTLE_ASSET_KEYS.sfx.guard, 0.55, 1.35);
    actor.flash(0x9cf0b0, 90);
    this.floatLabel(`+${event.amount}`, actor.headPoint.x, actor.headPoint.y - 46, SUCCESS);
    this.showPlayerHp(Math.max(0, event.hp - event.amount), event.hp);
    this.time.delayedCall((this.reduced ? 100 : 300) / this.actionSpeed, next);
  }

  private animateItemAttack(
    event: Extract<BattleEvent, { kind: 'item-attack' }>,
    next: () => void,
  ): void {
    const targetActor = this.enemyActorFor(event.targetId);
    this.markUnitAndSourceKnown(event.targetId, event.redirectedFrom);
    // 帝心所钟代承（邮件 uid=293）：面粉包同样先飞向原选中的蒋妃方向；
    // 实际承伤友方从自己的槽位移到「玩家 → 蒋妃」飞行线上拦下这一下（reduced 原地不动），随后回位。
    const intendedSlot = event.redirectedFrom
      ? (this.unitById(event.redirectedFrom)?.slot ?? null)
      : null;
    const redirectPlan =
      intendedSlot !== null
        ? planDixinRedirectAnimation({
            from: this.layout.slots[this.playerUnit().slot],
            intended: this.layout.slots[intendedSlot],
            spacing: this.layout.spacing,
          })
        : null;
    const impact = (): void => {
      if (!this.lifecycle.isLive(this.runId)) return;
      // 命中点取挡刀友方此刻的头顶（已移到飞行线上；reduced 原地不动）。
      const point =
        targetActor?.headPoint ?? {
          x: this.layout.slots[event.targetSlot].x,
          y: this.layout.slots[event.targetSlot].y - 180,
        };
      // 帝心所钟：面粉包砸的是实际承伤者（event.targetId/point），蒋妃与承伤者之间画金色护持链与代承小标。
      if (event.redirectedFrom) {
        const source = this.unitById(event.redirectedFrom);
        const sourcePoint = source ? this.layout.slots[source.slot] : null;
        if (sourcePoint) this.playDixinGuardFx(sourcePoint, point);
        this.lastRedirect = {
          from: event.redirectedFrom,
          to: event.redirectedTo ?? event.targetId,
        };
        this.syncHud();
      }
      targetActor?.flash(0xffffff, 70);
      this.playSfx(BATTLE_ASSET_KEYS.sfx.hit, 0.8);
      hitBurst(this, point.x, point.y + 30, {
        color: 0xf2c98b,
        reduced: this.reduced,
        seed: this.seed + event.amount,
        depth: LAYERS.effects + 8,
      });
      this.floatNumber(`-${event.amount}`, point.x, point.y - 8, GOLD, '面粉包');
      if (event.critDown > 0) {
        this.floatLabel(`暴击 −${event.critDown}`, point.x, point.y - 58, MUTED);
      }
      const enemy = this.state.enemies.find((unit) => unit.id === event.targetId);
      const hpBefore = Math.min(
        enemy?.maxHp ?? Number.POSITIVE_INFINITY,
        event.targetHp + event.amount,
      );
      const hpMax = enemy?.maxHp ?? event.targetHp + event.amount;
      if (redirectPlan && targetActor) {
        // 代承命中：血条下降画在挡刀友方（拦截位置）头顶，选中目标（蒋妃）的血条保持不动。
        this.animateRedirectTargetHp(targetActor, hpBefore, event.targetHp, hpMax);
      } else {
        this.animateTargetHp(event.targetId, hpBefore, event.targetHp, hpMax);
      }
      if (event.targetHp <= 0 && this.state.enemies.some((unit) => unit.hp > 0)) {
        this.time.delayedCall((this.reduced ? 60 : 220) / this.actionSpeed, () => {
          if (this.lifecycle.isLive(this.runId)) targetActor?.die({ reduced: this.reduced, speed: this.actionSpeed, player: false });
        });
      }
      const afterImpact = (): void => {
        if (!this.lifecycle.isLive(this.runId)) return;
        if (redirectPlan && targetActor) {
          this.returnToSlot(targetActor, event.targetSlot, next);
        } else {
          next();
        }
      };
      this.time.delayedCall((this.reduced ? 100 : 160) / this.actionSpeed, afterImpact);
    };
    if (redirectPlan && targetActor && !this.reduced) {
      this.moveActorFeet(
        targetActor,
        redirectPlan.intercept,
        DIXIN_INTERCEPT.enterMs,
        'Quad.easeOut',
        impact,
      );
    } else {
      impact();
    }
  }

  private animateEnemyFace(
    event: Extract<BattleEvent, { kind: 'enemy-face' }>,
    next: () => void,
  ): void {
    const actor = this.enemyActorFor(event.actorId);
    const enemy = this.unitById(event.actorId);
    actor?.setFacing(event.facing);
    this.playSfx(BATTLE_ASSET_KEYS.sfx.turn, 0.45);
    if (enemy) {
      const point = this.enemyPoint(enemy);
      impactRing(this, point.x, point.y - 30, {
        color: PAPER,
        radius: 82,
        ms: 180,
        reduced: this.reduced,
        depth: LAYERS.effects,
      });
    }
    this.time.delayedCall((this.reduced ? 80 : 160) / this.actionSpeed, next);
  }

  private animateEnemyMove(
    event: Extract<BattleEvent, { kind: 'enemy-move' }>,
    next: () => void,
  ): void {
    const actor = this.enemyActorFor(event.actorId);
    const from = this.layout.slots[event.from];
    const to = this.layout.slots[event.to];
    if (!actor) {
      next();
      return;
    }
    this.playSfx(BATTLE_ASSET_KEYS.sfx.blink, 0.3, 1.1);

    if (event.blocked) {
      const dx = (to.x - from.x) * 0.18;
      const dy = (to.y - from.y) * 0.18;
      actor.nudge(dx, dy, 130 / this.actionSpeed);
      actor.setFacing(event.facing);
      this.floatLabel('被挡住', from.x, from.y - 190, MUTED);
      this.time.delayedCall((this.reduced ? 80 : 180) / this.actionSpeed, next);
      return;
    }

    if (this.reduced) {
      actor.setPosition(to.x, to.y);
      actor.setFacing(event.facing);
      next();
      return;
    }

    actor.setPosition(from.x, from.y);
    const clock = { t: 0 };
    this.tweens.add({
      targets: clock,
      t: 1,
      duration: 260 / this.actionSpeed,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        actor.setPosition(
          Phaser.Math.Linear(from.x, to.x, clock.t),
          Phaser.Math.Linear(from.y, to.y, clock.t),
        );
      },
      onComplete: () => {
        actor.setPosition(to.x, to.y);
        actor.setFacing(event.facing);
        impactRing(this, to.x, to.y - 36, {
          color: PAPER,
          radius: 46,
          ms: 160,
          reduced: this.reduced,
          depth: LAYERS.effects - 10,
        });
        next();
      },
    });
  }

  private enemyStrikeStrip(
    art: BattleUnit['art'] | undefined,
    skillId: string,
  ): BattleStrikeStrip | undefined {
    // 唯一查表入口：未知技能 / 未配条的新 art 返回 undefined，由下方程序化表现兜底，不阻断回合。
    return enemyAttackStripFor(art, skillId);
  }

  private playEnemyImpactFx(
    isQuake: boolean,
    point: { readonly x: number; readonly y: number },
  ): void {
    if (!isQuake) return;
    impactRing(this, point.x, point.y - 28, {
      color: DANGER,
      radius: 240,
      ms: 460,
      reduced: this.reduced,
      depth: LAYERS.effects,
    });
    this.time.delayedCall((this.reduced ? 40 : 90) / this.actionSpeed, () => {
      impactRing(this, point.x, point.y - 28, {
        color: DANGER,
        radius: 380,
        ms: 520,
        reduced: this.reduced,
        depth: LAYERS.effects - 4,
      });
    });
    screenRumble(this, { ms: 300, intensity: 0.009, reduced: this.reduced });
  }

  private resolveEnemyHit(
    event: Extract<BattleEvent, { kind: 'enemy-skill' }>,
    targetPoint: { readonly x: number; readonly y: number },
  ): void {
    if (!this.lifecycle.isLive(this.runId)) return;
    if (event.dodged) return;
    const target = this.state.party.find((unit) => unit.id === event.targetId);
    if (event.hit) {
      const crit = event.crit === true;
      this.playerStatus.value = this.playerUnit();
      this.showPlayerHp(event.targetHp + event.amount, event.targetHp);
      this.playerActor?.flash(crit ? GOLD : 0xffffff, crit ? CRIT_FX_TIMING.targetFlashMs : 90);
      pulse(crit ? 48 : 36);
      // 近战角色已冲到身前，来向必须读事件原格；箭尖朝向受击者。
      const origin = this.layout.slots[event.from];
      const angle = Math.atan2(origin.y - targetPoint.y, origin.x - targetPoint.x);
      const marker = this.add.graphics().setName('hit-direction').setDepth(LAYERS.effects + 9)
        .setPosition(targetPoint.x + 64 * Math.cos(angle), targetPoint.y - 76 + 64 * Math.sin(angle))
        .setRotation(angle);
      marker.fillStyle(DANGER).fillTriangle(-18, 0, 16, -19, 16, 19)
        .lineStyle(3, GOLD).strokeTriangle(-18, 0, 16, -19, 16, 19);
      this.tweens.add({
        targets: marker, delay: this.reduced ? 440 : 240, duration: this.reduced ? 1 : 200,
        alpha: 0, onComplete: () => marker.destroy(),
      });
      const head = this.playerActor?.headPoint ?? { x: targetPoint.x, y: targetPoint.y - 170 };
      this.floatDamage(event.amount, head, crit ? GOLD : DANGER, crit);
      if (crit) {
        // 敌人暴击命中我方：与玩家暴击共用同一套暴击大字/强化伤害数字/红金爆闪。
        this.showCritFeedback({
          head,
          damageText: `-${event.amount}`,
          variant: 'enemy',
          seed: this.seed + this.state.seq,
          fxPoint: { x: targetPoint.x, y: targetPoint.y - 96 },
        });
      }
      hitBurst(this, targetPoint.x, targetPoint.y - 96, {
        color: crit ? GOLD : DANGER,
        reduced: this.reduced,
        seed: this.seed + this.state.seq,
        depth: LAYERS.effects + 8,
      });
      this.playSfx(
        target?.guarding ? BATTLE_ASSET_KEYS.sfx.guard : BATTLE_ASSET_KEYS.sfx.hit,
        0.85,
      );
      if (crit) {
        this.playSfx(BATTLE_ASSET_KEYS.sfx.hit, CRIT_FX_TIMING.extraHitVolume, CRIT_FX_TIMING.extraHitRate);
      }
      screenRumble(this, {
        ms: crit ? CRIT_FX_TIMING.enemyRumbleMs : 160,
        intensity: crit ? CRIT_FX_TIMING.enemyRumbleIntensity : 0.006,
        reduced: this.reduced,
      });
      if (crit && !this.reduced) {
        this.cameras.main.flash(CRIT_FX_TIMING.enemyFlashMs, ...CRIT_FLASH_RGB.enemy);
      }
    } else {
      this.floatLabel('打空', targetPoint.x, targetPoint.y - 150, MUTED);
    }
  }

  /** 防御协议：两只敌人互换站位（换位已经在 state 里生效，这里只同步演出位置）。 */
  private animateGuardSwap(
    event: Extract<BattleEvent, { kind: 'guard-swap' }>,
    next: () => void,
  ): void {
    const guard = this.enemyActorFor(event.guardId);
    const ally = this.enemyActorFor(event.allyId);
    const guardPoint = this.layout.slots[event.allyFrom];
    const allyPoint = this.layout.slots[event.guardFrom];
    this.playSfx(BATTLE_ASSET_KEYS.sfx.blink, 0.6, 1.25);
    guard?.setPosition(guardPoint.x, guardPoint.y);
    ally?.setPosition(allyPoint.x, allyPoint.y);
    // 换位后「选中目标」的名字 + 血条必须跟到实际承伤者（守卫）头顶：
    // 被挡下的原目标已退到守卫原点位，若名牌还留在旧点位会指错人；
    // 同时重画一次让名字/血条按换位后的 actor 位置重新对齐。
    if (this.selectedTargetId === event.allyId) this.selectedTargetId = event.guardId;
    this.drawTargetInfo();
    this.floatLabel('防御协议', guardPoint.x, guardPoint.y - 170, GOLD);
    if (this.reduced) {
      next();
      return;
    }
    this.time.delayedCall(220 / Math.max(1, this.encounterSpeed), next);
  }

  /** 具名状态（精准 / 露馅）：目标头顶浮字，名称/类型/数值全部取事件里的状态定义。 */
  private animateStatusApply(
    event: Extract<BattleEvent, { kind: 'status-apply' }>,
    next: () => void,
  ): void {
    const unit = this.unitById(event.targetId);
    let point = {
      x: getViewportPlan().designWidth / 2,
      y: this.promptLaneY(),
    };
    if (event.targetTeam === 'party' && this.playerActor) {
      point = this.playerActor.headPoint;
    } else if (unit) {
      point = this.enemyPoint(unit);
    }
    const positive = event.statusKind === 'buff';
    this.floatLabel(
      `${event.statusName}（${statusKindLabel(event.statusKind)}） · ${formatStatusEffectText(event)}`,
      point.x,
      point.y - 110,
      positive ? GOLD : DANGER,
    );
    // 信息优势：巡逻单元播「雷达扫描」施法帧条；缺图 / 减动效时回落到下面的纯浮字 + 短停。
    const source = event.actorId ? this.unitById(event.actorId) : null;
    const caster = event.actorId ? this.enemyActorFor(event.actorId) : null;
    const strip = source ? this.enemyStrikeStrip(source.art, event.skillId) : undefined;
    if (
      event.skillId === 'miner.patrol.info' &&
      source &&
      caster &&
      unit &&
      strip &&
      this.textures.exists(strip.key)
    ) {
      const facing = facingFromPoints(source.slot, unit.slot);
      this.playSfx(BATTLE_ASSET_KEYS.sfx.blink, 0.5, 0.82);
      // 信息优势：施法者头部雷达双环 + 到受益者的黄绿信标连线 + 目标双环/星火（AI 帧条之外的表现层叠加）。
      const targetHead =
        event.targetTeam === 'party'
          ? point
          : this.enemyActorFor(event.targetId)?.headPoint ?? { x: point.x, y: point.y - 150 };
      playMinerInfoCastFx(this, {
        caster: caster.headPoint,
        target: targetHead,
        reduced: this.reduced,
        speed: this.actionSpeed,
        seed: this.seed + this.state.seq,
      });
      caster.playStrike(
        strip,
        { reduced: this.reduced, speed: this.actionSpeed },
        () => {},
        () => {
          if (this.lifecycle.isLive(this.runId)) next();
        },
        isRightFacing(facing),
      );
      return;
    }
    if (this.reduced) {
      next();
      return;
    }
    this.time.delayedCall(300 / Math.max(1, this.encounterSpeed), next);
  }

  private animateEnemySkill(
    event: Extract<BattleEvent, { kind: 'enemy-skill' }>,
    next: () => void,
    pairedDodge?: DodgeEvent,
  ): void {
    const actor = this.enemyActorFor(event.actorId);
    const runId = this.runId;
    const fireDodge = this.onceDodgeTrigger(pairedDodge);
    const point = this.layout.slots[event.from];
    const facing = event.facing;
    const angle = FACING_ANGLES[facing];
    const isQuake = event.skillId.endsWith('quake');
    const target = this.state.party.find((unit) => unit.id === event.targetId);
    const targetSlot = event.dodged ? event.targetSlot : target?.slot ?? event.targetSlot;
    const targetPoint = this.layout.slots[targetSlot];
    const strip = this.enemyStrikeStrip(this.unitById(event.actorId)?.art, event.skillId);
    // 近身技能才冲过去；全站位（核心脉冲/灶台震地）是原地砸地，冲上去反而错。
    const melee = !event.aoe;
    const saw = event.actorId === ELITE_CHU_ID;
    if (saw) {
      this.playSfx('audio.sfx.yangxin_saw', event.aoe ? 1 : 0.8);
      if (event.aoe) this.actionSpeed = 1;
      if (event.aoe || event.skillId === 'chu.cleave') {
        const total = strip && this.textures.exists(strip.key) ? strip.frameCount * strip.frameMs : 580;
        this.time.delayedCall(this.reduced ? 80 : dodgeTriggerMs(total / this.actionSpeed), () => {
          if (!this.lifecycle.isLive(runId)) return;
          for (const sign of [-1, 1]) {
            slashArc(this, { x: targetPoint.x + sign * 18, y: targetPoint.y - 74 }, angle + sign * 38, {
              radius: event.aoe ? 224 : 136, color: sign < 0 ? 0xff3936 : 0xff8962,
              reduced: this.reduced, depth: LAYERS.effects + 20,
            });
            if (event.aoe) {
              this.add.rectangle(targetPoint.x + sign * 15, targetPoint.y, 94, 6, 0x321219, 0.83)
                .setRotation(sign * 0.33).setDepth(LAYERS.props + 8);
            }
          }
          if (event.aoe) {
            hitBurst(this, targetPoint.x, targetPoint.y, {
              color: 0xffbe7a, reduced: this.reduced, seed: this.seed, depth: LAYERS.effects + 19,
            });
            screenRumble(this, { ms: 175, intensity: 0.009, reduced: this.reduced });
          }
        });
      }
    }

    if (actor && strip && this.textures.exists(strip.key)) {
      const swing = (): void => {
        if (!saw) this.playSfx(
          isQuake ? BATTLE_ASSET_KEYS.sfx.quake : BATTLE_ASSET_KEYS.sfx.sweep,
          isQuake ? 0.95 : 0.85,
        );
        actor.playStrike(
          strip,
          {
            reduced: this.reduced,
            speed: this.actionSpeed,
            // 敌人技能条同样在动作进度 65% 时触发闪避（lunge 冲刺时间在动作开始前，不计入）。
            ...(fireDodge
              ? { atFraction: { fraction: DODGE_TRIGGER_FRACTION, fire: fireDodge } }
              : {}),
          },
          () => {
            if (!this.lifecycle.isLive(this.runId)) return;
            // 落地/震地的冲击圈仍画在它自己的点位上（判定是原地招式）。
            this.playEnemyImpactFx(isQuake, point);
            this.resolveEnemyHit(event, targetPoint);
            // 矿工技能表现层叠加：方向性冲击弧 / 地环裂纹 / 火星碎片 / 信标（未命中不播）。
            if (!event.dodged) {
              playMinerSkillImpactFx(this, {
                skillId: event.skillId,
                from: point,
                target: targetPoint,
                reduced: this.reduced,
                speed: this.actionSpeed,
                seed: this.seed + this.state.seq,
              });
            }
          },
          () => {
            if (!this.lifecycle.isLive(this.runId)) return;
            if (melee) {
              this.returnToSlot(actor, event.from, () => next());
              return;
            }
            next();
          },
          isRightFacing(facing),
        );
      };
      if (melee) this.lungeToStrike(actor, targetSlot, swing);
      else swing();
      return;
    }

    if (isQuake) {
      this.playSfx(BATTLE_ASSET_KEYS.sfx.quake, 0.95);
      this.playEnemyImpactFx(true, point);
      // 无 strip 的震地兜底：总时长 780 / reduced 180 除以 actionSpeed，65% 处触发闪避。
      const total = (this.reduced ? 180 : 780) / this.actionSpeed;
      this.scheduleDodgeFallback(fireDodge, total);
      this.time.delayedCall((this.reduced ? 90 : 260) / this.actionSpeed, () => {
        this.resolveEnemyHit(event, targetPoint);
      });
      this.time.delayedCall(total, () => {
        if (this.lifecycle.isLive(runId)) next();
      });
      return;
    }

    // 缺帧动画时的程序化兜底也要冲过去再砍，站位和正式素材一致。
    const swingFallback = (): void => {
      this.playSfx(BATTLE_ASSET_KEYS.sfx.sweep, 0.85);
      const dx = Math.cos((angle * Math.PI) / 180) * 42;
      const dy = -Math.sin((angle * Math.PI) / 180) * 42;
      const anchor = actor?.position ?? point;
      actor?.nudge(dx, dy, 150 / this.actionSpeed);
      slashArc(this, { x: anchor.x, y: anchor.y - 90 }, angle, {
        radius: 130,
        color: DANGER,
        reduced: this.reduced,
        depth: LAYERS.effects + 6,
      });
      this.time.delayedCall((this.reduced ? 90 : 180) / this.actionSpeed, () => {
        this.resolveEnemyHit(event, targetPoint);
      });
      // 缺帧兜底：总时长 580 / reduced 180 除以 actionSpeed，65% 处触发闪避。
      const total = (this.reduced ? 180 : 580) / this.actionSpeed;
      this.scheduleDodgeFallback(fireDodge, total);
      this.time.delayedCall(total, () => {
        if (!this.lifecycle.isLive(runId)) return;
        // 兜底路径也要回位，否则缺帧动画时怪物会永远停在玩家身旁。
        if (melee && actor) this.returnToSlot(actor, event.from, next);
        else next();
      });
    };
    if (melee && actor) this.lungeToStrike(actor, targetSlot, swingFallback);
    else swingFallback();
  }

  private animateProtocol(next: () => void): void {
    this.playSfx(BATTLE_ASSET_KEYS.sfx.protocol, 1);
    const scrim = protocolScrim(this, this.reduced);
    const enemy = this.livingEnemies()[0] ?? this.state.enemies[0];
    const point = enemy ? this.layout.slots[enemy.slot] : this.layout.centerPoint;
    const pressure = protocolPressure(this, point.x, point.y, {
      reduced: this.reduced,
    });
    this.fx.push(scrim, pressure);
    const label = makeSceneText(
      this,
      getViewportPlan().designWidth / 2,
      getViewportPlan().designHeight * 0.36,
      '清除协议',
      {
        size: 52,
        color: DANGER,
        depth: LAYERS.cinematic + 10,
        stroke: 8,
        bold: true,
      },
    );
    this.fx.push(label);
    this.tweens.add({
      targets: label,
      alpha: { from: 0, to: 1 },
      scale: { from: 0.9, to: 1 },
      duration: 220,
      ease: 'Quad.easeOut',
    });
    if (!this.reduced) this.cameras.main.flash(220, 192, 57, 43);
    screenRumble(this, { ms: 320, intensity: 0.012, reduced: this.reduced });
    this.time.delayedCall((this.reduced ? 320 : 1000) / this.actionSpeed, next);
  }

  private animateVictory(next: () => void): void {
    // 原有的胜利 SFX 是一段小号角，和新胜利曲叠在一起会「双响」；只留音乐。
    this.startVictoryBgm();
    const dead = this.state.enemies.filter((enemy) => enemy.hp <= 0);
    for (const [id, actor] of this.enemyActors) {
      const enemy = this.state.enemies.find((unit) => unit.id === id);
      if (!enemy || enemy.hp <= 0) actor.die({ reduced: this.reduced, speed: this.actionSpeed, player: false });
    }
    const point = dead[0]
      ? this.layout.slots[dead[0].slot]
      : this.layout.centerPoint;
    hitBurst(this, point.x, point.y - 120, {
      color: GOLD,
      backstab: true,
      reduced: this.reduced,
      seed: this.seed + 99,
      depth: LAYERS.effects + 8,
    });
    this.time.delayedCall((this.reduced ? 180 : 620) / this.actionSpeed, next);
  }

  private animateDefeat(next: () => void): void {
    // 战败判定那一刻就换曲：战斗曲淡出、失败曲《驱逐》进来，随后才弹结算卡。
    this.startDefeatBgm();
    this.playerActor?.die({ reduced: this.reduced, speed: this.actionSpeed, player: true });
    if (!this.reduced) this.cameras.main.flash(160, 192, 57, 43);
    this.time.delayedCall((this.reduced ? 160 : 480) / this.actionSpeed, next);
  }

  // ------------------------------------------------------------------ HUD / 绘制

  private syncHud(): void {
    this.guidePending = true;
    const player = this.playerUnit();
    const living = this.livingEnemies();
    const playerTurn =
      !this.ended &&
      !this.busy &&
      this.state.phase === 'player' &&
      this.state.activeId === player.id;

    this.turnLabel.value =
      this.setup.extraction ? `第 ${this.state.seq + 1} 动 · 精英行动 ${this.state.eliteActions ?? 0}/${this.setup.extraction.actions}`
      : this.isKunningGate && this.setup.guardReinforce
        ? `第 ${this.state.seq + 1} 动 · 牵制进度 · 敌方行动 ${this.state.guardActions ?? 0}/${this.setup.guardReinforce.retreatAfterActions}`
        : `第 ${this.state.seq + 1} 动 · 敌方 ${living.length}`;
    this.playerStatus.value = player;
    this.guarding.value = player.guarding === true;
    this.hintText.value = this.computeHint();
    // 蚀变演出结束前，底栏开场日志也用原幻影名（与开场卡/行动表同一口径，不提前剧透矿工）。
    const openingPending =
      this.shouldPlayOpeningInfiltrations() &&
      this.infiltrationsRevealed.size < this.openingInfiltrations().length;
    this.logText.value = battleSummary(
      openingPending
        ? this.state.log.map((entry, index) => {
            if (index !== 0) return entry;
            let text = entry.text;
            for (const unit of this.state.enemies) {
              const fromName = this.openingInfiltrations().find(
                (item) => item.enemyId === unit.id,
              )?.fromName;
              if (fromName !== undefined) text = text.replace(unit.name, fromName);
            }
            return { ...entry, text };
          })
        : this.state.log,
    );
    // 基础「攻击」；选中有效目标后变红色发光的「确认攻击」。
    const canConfirm = this.targetingSkillId !== null && this.attackTarget() !== null;
    this.attackLabel.value = canConfirm
      ? this.targetingSkillId?.startsWith('item:')
        ? '确认投掷'
        : '确认攻击'
      : '攻击';
    this.confirming.value = canConfirm;
    this.moveLabel.value = this.state.pendingMove
      ? '留在原地'
      : this.targetingSkillId
        ? '取消'
        : this.moveMode
          ? '取消移动'
          : '移动';

    this.actionsDisabled.value = !playerTurn;
    const canUseAttack = this.isFirstBattle()
      ? !this.firstBattleAttackLocked
      : playerCanAttack(this.setup, this.playerUnit().id);
    this.attackDisabled.value =
      !playerTurn ||
      this.moveMode ||
      this.state.pendingMove !== null ||
      !canUseAttack ||
      (this.targetingSkillId !== null && !this.attackTarget());
    this.guardDisabled.value =
      !playerTurn ||
      this.moveMode ||
      this.state.pendingMove !== null ||
      this.targetingSkillId !== null;
    const battleItemCount = Object.values(ITEM_DEFS)
      .filter((def) => def.contexts.includes('battle'))
      .reduce((sum, def) => sum + (this.state.items[def.id] ?? 0), 0);
    this.itemDisabled.value =
      !playerTurn ||
      this.moveMode ||
      this.state.pendingMove !== null ||
      this.targetingSkillId !== null ||
      battleItemCount <= 0;
    this.waitDisabled.value =
      !playerTurn ||
      this.moveMode ||
      this.state.pendingMove !== null ||
      this.targetingSkillId !== null;

    // 在选择阶段打开说明会令焦点范围只包含当时可用的按钮。等本帧禁用绑定落地，
    // 再收集一次，避免取消选择后 Tab 仍跳过恢复可用的指令。
    this.events.once(Phaser.Scenes.Events.RENDER, () => this.mvvm.focus.refresh());

    const prompt = this.state.pendingMove
      ? '请选择移动位置'
      : this.targetingSkillId !== null && !canConfirm
        ? '请选择攻击目标'
        : null;
    if (this.selectionPrompt) {
      // 演出中先不亮：`pendingMove` 在命中那刻就写进 `state`，但落点圈要等 `afterAction()`
      // 才画出来；提示与圈同帧出现，别让「请选择移动位置」提前挂在攻击动作上。
      this.selectionPrompt
        .setText(prompt ?? '请选择移动位置')
        .setVisible(prompt !== null && !this.ended && !this.busy);
    }

    this.syncTargetZones();
    if (this.protocolText) {
      const script = this.setup.script;
      if (script) {
        const left = Math.max(0, script.protocolAfterEnemyActions - this.state.enemyActions);
        this.protocolText.setText(`清除协议 · 剩余 ${left}`).setVisible(true);
      } else {
        this.protocolText.setVisible(false);
      }
    }

    this.drawActionBar();
    this.drawHighlights();
    this.drawTargetInfo();
    this.updateSlotInteractivity();
    this.syncActiveGlow();
  }

  /**
   * 当前行动者脚下的柔光池（`BattleActor.setActive`，不是环）。
   *
   * 只读 `state.activeId`；胜负之后全部收掉。纯表现，不参与任何判定。
   */
  private syncActiveGlow(): void {
    const activeId = this.ended ? null : this.state.activeId;
    this.playerActor?.setActive(activeId !== null && activeId === this.playerUnit().id);
    for (const [id, actor] of this.enemyActors) {
      actor.setActive(activeId !== null && activeId === id);
    }
  }

  private syncTargetZones(): void {
    // 敌人点击区保持不可见；落点选择期间锁定目标，不再换人。
    for (const enemy of this.state.enemies) {
      const zone = this.enemyTargetZones.get(enemy.id);
      if (!zone?.input) continue;
      const point = this.enemyPoint(enemy);
      zone.setPosition(point.x, point.y + enemyTargetSize(this.layout.spacing).bottom);
      zone.input.enabled =
        enemy.hp > 0 &&
        !this.ended &&
        this.state.pendingMove === null &&
        this.targetingSkillId !== null;
    }
  }

  private computeHint(): string {
    if (this.state.phase === 'defeat') return '你倒下了。';
    if (this.state.phase === 'victory') return '幻影散尽。';
    if (this.state.phase === 'retreat') return '金吾卫越聚越多——先撤！';
    if (this.state.phase === 'extract') return '警告！双锯过载！';
    if (this.busy) {
      // 行动事件结算后 `activeId` 已置空（玩家与敌人都是），用 phase 区分这两段演出。
      return this.state.phase === 'enemy' ? '等待它行动……' : '行动中……';
    }

    const pending = this.state.pendingMove;
    if (pending) {
      const target = this.state.enemies.find((enemy) => enemy.id === pending.targetId);
      return `点${target?.name ?? '目标'}附近的箭头落地，或按「留在原地」。`;
    }
    if (this.moveMode) {
      return '点空心蓝环移动，或按「取消移动」返回。';
    }
    if (!playerCanAttack(this.setup, this.playerUnit().id)) {
      if (this.isFirstBattle() && !this.firstBattleAttackLocked) {
        return '先试试「攻击」；打不动就移动或防御。';
      }
      return '你还没有「解」——只能移动或防御。';
    }
    if (this.state.activeId !== this.playerUnit().id) return '等待它行动……';

    // 新流程：先选技能，再点敌人选目标；可取消。唯一合法目标可按偏好预选。
    if (this.targetingSkillId) {
      const selected = this.selectedEnemyUnit();
      if (!selected) return '点敌人选择目标；点「取消」返回。';
      const target = this.attackTarget();
      if (!target) {
        return `目标${selected.name}不在相邻点位——点「取消」返回后先移动。`;
      }
      const skillId = this.targetingSkillId;
      if (skillId === 'item:flour') {
        // 面粉包也是单体攻击道具：与核心 attack-item 一样先走帝心所钟代承，再按承伤者算伤害/扣暴击。
        const redirect = resolveDixinRedirect(this.state, this.setup, target, false);
        const receiver = redirect.target;
        const receiverKnown = this.knownEnemies.has(this.codexKeyOf(receiver.id));
        const known = receiverKnown || this.knownEnemies.has(this.codexKeyOf(target.id));
        return flourHint(
          this.playerUnit(),
          receiver,
          known,
          redirect.redirectedFrom !== undefined ? target.name : undefined,
        );
      }
      const preview = previewPlayerAttack(this.state, this.setup, skillId, target.id);
      if (!preview) return `目标：${selected.name}`;
      const receiverId = preview.targetId ?? preview.redirectedTo ?? target.id;
      const receiverKnown = this.knownEnemies.has(this.codexKeyOf(receiverId));
      const known = receiverKnown || this.knownEnemies.has(this.codexKeyOf(target.id));
      return attackHint(this.state, target, preview, known);
    }

    if (this.isKunningGate && this.setup.guardReinforce) {
      return `牵制进度 · 敌方行动 ${this.state.guardActions ?? 0}/${this.setup.guardReinforce.retreatAfterActions} · 点「攻击」选择技能`;
    }
    return '点「攻击」选择技能；只打相邻点位。';
  }

  private drawActionBar(): void {
    const order = previewOrder(this.state, 6);
    if (!this.orderSettled) {
      this.orderSettled = true;
      this.displayedOrder = [...order];
      this.settleOrder(order);
      return;
    }

    const transition = railTransition(this.displayedOrder, order);
    if (!transition.changed) return;
    this.displayedOrder = [...order];
    this.playOrderTransition(transition, order);
  }

  private drawHighlights(): void {
    this.drawTargetRing();
    this.drawValidTargetRings();
    const graphics = this.highlightGraphics;
    if (!graphics) return;
    const pending = this.state.pendingMove;
    graphics.clear().setDepth(slotHighlightDepth(pending !== null));

    if (this.busy || this.ended) return;
    const { slots, spacing } = this.layout;
    const playerSlot = this.playerUnit().slot;
    if (pending) {
      drawSlotRing(graphics, slots[playerSlot], spacing, 'stay');
      for (const slot of pending.slots) {
        drawSlotRing(graphics, slots[slot], spacing, 'land', slots[pending.targetSlot]);
      }
    } else if (this.moveMode) {
      for (const slot of adjacentSlots(playerSlot)) {
        if (!isSlotOccupied(this.state, slot)) drawSlotRing(graphics, slots[slot], spacing, 'move');
      }
    }
  }

  /** 投掷没有背袭。位置判定沿用技能预览，不按贴图朝向推断。 */
  private canBackstab(enemy: BattleUnit): boolean {
    const id = this.targetingSkillId;
    return !!id && !id.startsWith('item:') &&
      previewPlayerAttack(this.state, this.setup, id, enemy.id)?.backstab === true;
  }

  private drawTargetRing(): void {
    const graphics = this.targetRingGraphics;
    if (!graphics) return;
    graphics.clear().setVisible(false);
    const target = this.selectedEnemyUnit();
    if (!target || !this.targetingSkillId || this.ended || this.busy) return;
    drawEnemyMarker(graphics, this.enemyPoint(target), this.layout.spacing, 'selected', this.canBackstab(target));
    graphics.setVisible(true);
  }

  private drawValidTargetRings(): void {
    const graphics = this.validTargetsGraphics;
    if (!graphics) return;
    graphics.clear().setVisible(false);
    if (!this.targetingSkillId || this.state.pendingMove || this.ended || this.busy) return;
    for (const enemy of this.state.enemies) {
      if (enemy.id === this.selectedTargetId || this.targetInvalidReason(enemy)) continue;
      drawEnemyMarker(graphics, this.enemyPoint(enemy), this.layout.spacing, 'available', this.canBackstab(enemy));
      graphics.setVisible(true);
    }
  }

  /** 选中目标头顶的名字 + 血条；只跟随当前选中目标，取消/死亡/胜负后隐藏。 */
  private drawTargetInfo(): void {
    const name = this.targetNameText;
    const bar = this.targetHpBar;
    if (!name || !bar) return;

    const target = this.selectedEnemyUnit();
    const actor = target ? this.enemyActors.get(target.id) : undefined;
    if (
      !target ||
      !actor ||
      this.ended ||
      this.state.phase === 'victory' ||
      this.state.phase === 'defeat'
    ) {
      name.setVisible(false);
      bar.clear().setVisible(false);
      this.targetHpFillTween?.stop();
      this.targetHpFillTween = null;
      this.targetHpFill?.setVisible(false);
      return;
    }

    const head = actor.headPoint;
    const barWidth = 130;
    const barHeight = 10;
    const x = head.x - barWidth / 2;
    const y = head.y - 20;

    const loss = critLoss(this.setup, target);
    const baseName = loss ? `${target.name} ▼暴击−${loss}` : target.name;
    // 蒋妃头顶名牌顺带提示「帝心所钟」被动（让玩家知道直接打她会被友方代承）。
    name.setText(target.art === 'jiangfei' ? `${baseName} · 帝心所钟` : baseName);
    const margin = name.width / 2 + 4;
    name.setPosition(Phaser.Math.Clamp(head.x, margin, 720 - margin), head.y - 38).setVisible(true);
    bar.clear();
    bar.fillStyle(INK, 0.82).fillRoundedRect(x, y, barWidth, barHeight, 3);
    bar.lineStyle(1, GOLD, 0.45).strokeRoundedRect(x, y, barWidth, barHeight, 3);
    bar.setVisible(true);
    const fill = this.targetHpFill;
    if (fill) {
      if (this.busy) {
        // 行动演出中：宽度归 `animateTargetHp` 管（命中帧从旧值滚到新值），
        // 这里只跟随位置——否则行动开始时 `state` 已扣的新血量会被提前画出来。
        fill.setPosition(x + 1, y + barHeight / 2).setVisible(true);
      } else {
        this.targetHpFillTween?.stop();
        this.targetHpFillTween = null;
        const ratio = Math.max(0, Math.min(1, target.hp / target.maxHp));
        fill
          .setPosition(x + 1, y + barHeight / 2)
          .setSize(Math.max(1, (barWidth - 2) * ratio), barHeight - 2)
          .setDisplaySize(Math.max(1, (barWidth - 2) * ratio), barHeight - 2)
          .setVisible(true);
      }
    }
  }

  /** 敌人被命中后，血条从旧值滑到新值。 */
  private animateTargetHp(
    targetId: string,
    oldHp: number,
    newHp: number,
    maxHp: number,
  ): void {
    const fill = this.targetHpFill;
    const actor = this.enemyActors.get(targetId);
    if (!fill || !actor) return;
    const barWidth = 130;
    const barHeight = 10;
    const head = actor.headPoint;
    const x = head.x - barWidth / 2;
    const y = head.y - 20;
    const ratio = (hp: number): number =>
      Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    fill
      .setPosition(x + 1, y + barHeight / 2)
      .setSize(Math.max(1, (barWidth - 2) * ratio(oldHp)), barHeight - 2)
      .setDisplaySize(Math.max(1, (barWidth - 2) * ratio(oldHp)), barHeight - 2)
      .setVisible(true);
    this.targetHpFillTween?.stop();
    if (this.reduced) {
      fill.setDisplaySize(Math.max(1, (barWidth - 2) * ratio(newHp)), barHeight - 2);
      return;
    }
    this.targetHpFillTween = this.tweens.add({
      targets: fill,
      displayWidth: Math.max(1, (barWidth - 2) * ratio(newHp)),
      duration: 360,
      ease: 'Cubic.easeOut',
    });
  }

  /**
   * 帝心所钟代承命中：在实际承伤友方头顶画一条**临时血条**（旧值→新值），落在它此刻的
   * 拦截位置；选中目标（蒋妃）自己的名牌与血条保持不动（蒋妃 HP 不变、不掉血）。
   * 播完自动淡出；reduced 只留静态短显，不移动。
   */
  private animateRedirectTargetHp(
    actor: BattleActor,
    oldHp: number,
    newHp: number,
    maxHp: number,
  ): void {
    const head = actor.headPoint;
    const barWidth = 130;
    const barHeight = 10;
    const x = head.x - barWidth / 2;
    const y = head.y - 20;
    const ratio = (hp: number): number =>
      Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const bg = this.add.graphics().setDepth(LAYERS.effects + 19);
    bg.fillStyle(INK, 0.82);
    bg.fillRoundedRect(x, y, barWidth, barHeight, 3);
    bg.lineStyle(1, GOLD, 0.45);
    bg.strokeRoundedRect(x, y, barWidth, barHeight, 3);
    const fill = this.add
      .rectangle(x + 1, y + barHeight / 2, 1, barHeight - 2, DANGER, 0.95)
      .setOrigin(0, 0.5)
      .setDepth(LAYERS.effects + 20);
    fill.setDisplaySize(Math.max(1, (barWidth - 2) * ratio(oldHp)), barHeight - 2);
    const vanish = (): void => {
      bg.destroy();
      fill.destroy();
    };
    if (this.reduced) {
      fill.setDisplaySize(Math.max(1, (barWidth - 2) * ratio(newHp)), barHeight - 2);
      this.time.delayedCall(180, vanish);
      return;
    }
    this.tweens.add({
      targets: fill,
      displayWidth: Math.max(1, (barWidth - 2) * ratio(newHp)),
      duration: 360,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: [bg, fill],
          alpha: 0,
          duration: 260,
          delay: 420,
          ease: 'Quad.easeOut',
          onComplete: vanish,
        });
      },
    });
  }

  /** 玩家受击时头顶临时血条：旧值滑到新值，随后自动隐藏。 */
  private showPlayerHp(oldHp: number, newHp: number): void {
    const bar = this.playerHpBar;
    const fill = this.playerHpFill;
    const actor = this.playerActor;
    if (!bar || !fill || !actor) return;
    const player = this.playerUnit();
    const barWidth = 130;
    const barHeight = 10;
    const head = actor.headPoint;
    const x = head.x - barWidth / 2;
    const y = head.y - 20;
    const ratio = (hp: number): number =>
      Math.max(0, Math.min(1, hp / Math.max(1, player.maxHp)));
    bar.clear();
    bar.fillStyle(INK, 0.82).fillRoundedRect(x, y, barWidth, barHeight, 3);
    bar.lineStyle(1, GOLD, 0.45).strokeRoundedRect(x, y, barWidth, barHeight, 3);
    bar.setVisible(true);
    fill
      .setPosition(x + 1, y + barHeight / 2)
      .setSize(Math.max(1, (barWidth - 2) * ratio(oldHp)), barHeight - 2)
      .setDisplaySize(Math.max(1, (barWidth - 2) * ratio(oldHp)), barHeight - 2)
      .setVisible(true);
    this.playerHpFillTween?.stop();
    if (this.reduced) {
      fill.setDisplaySize(Math.max(1, (barWidth - 2) * ratio(newHp)), barHeight - 2);
    } else {
      this.playerHpFillTween = this.tweens.add({
        targets: fill,
        displayWidth: Math.max(1, (barWidth - 2) * ratio(newHp)),
        duration: 360,
        ease: 'Cubic.easeOut',
      });
    }
    this.playerHpHideTimer?.remove();
    this.playerHpHideTimer = this.time.delayedCall(950, () => {
      if (!this.lifecycle.isLive(this.runId)) return;
      bar.setVisible(false);
      fill.setVisible(false);
    });
  }

  private syncActorPositions(): void {
    const player = this.playerActor;
    // 冲刺后等落点选择期间，角色**故意**停在目标身旁，不要被同步拉回原点位。
    if (player && !this.playerStrikeHold) {
      const party = this.playerUnit();
      const point = this.layout.slots[party.slot];
      player.setPosition(point.x, point.y);
      player.setMirror(this.playerFlipForSlot(party.slot));
      player.setPose(party.guarding ? 'guard' : 'idle');
    }
    for (const enemy of this.state.enemies) {
      const actor = this.enemyActors.get(enemy.id);
      if (!actor) continue;
      const point = this.layout.slots[enemy.slot];
      actor.setPosition(point.x, point.y);
      actor.setFacing(enemy.facing ?? 'left');
    }
  }

  private flashHint(text: string, floatText = '', rejected = true): void {
    if (rejected) audioDirector.action('reject');
    this.hintText.value = text;
    if (floatText) {
      this.floatLabel(
        floatText,
        getViewportPlan().designWidth / 2,
        this.promptLaneY(),
        DANGER,
      );
    }
  }

  // ------------------------------------------------------------------ 文本 / 音效

  /** 借用上排头顶与行动表之间的空带，两侧避让中央回合横幅。 */
  private showImpactBadge(text: string, targetX: number): void {
    const x = targetX < 360 ? 114 : 606;
    const label = makeSceneText(this, x, this.promptLaneY(), text, {
      size: 32, color: GOLD, depth: LAYERS.effects + 60, stroke: 6, bold: true,
    });
    if (!this.reduced) {
      label.setScale(0.8);
      this.tweens.add({ targets: label, scale: 1, duration: 170, ease: 'Back.easeOut' });
    }
    this.tweens.add({
      targets: label, alpha: 0, delay: this.reduced ? 300 : 520, duration: 160,
      onComplete: () => label.destroy(),
    });
  }

  /** 预留头顶名牌和血条。上排没有足够上浮空间时，改在内侧肩旁显示。 */
  private floatDamage(
    amount: number,
    head: { x: number; y: number },
    color: number,
    crit = false,
  ): void {
    if (crit) {
      // 暴击伤害数字：64px 三层强化版，落点由 planCritDamage 夹边并与暴击大字错开。
      const plan = planCritDamage(head, {
        fieldTop: this.layout.fieldTop,
        fieldBottom: this.layout.fieldBottom,
        designWidth: getViewportPlan().designWidth,
        text: `-${amount}`,
      });
      this.floatNumber(`-${amount}`, plan.x, plan.y, color, undefined, true);
      return;
    }
    const tight = head.y - 88 - 46 < this.layout.fieldTop + 32;
    const x = tight ? head.x + (head.x < 360 ? 110 : -110) : head.x;
    this.floatNumber(`-${amount}`, x, head.y - (tight ? 8 : 88), color);
  }

  /** 玩家暴击 / 敌人暴击共用的强化反馈入口：暴击大字 + 红金爆闪（reduced 自动降级）。 */
  private showCritFeedback(options: {
    readonly head: { readonly x: number; readonly y: number };
    readonly damageText: string;
    readonly variant: 'player' | 'enemy';
    readonly backstab?: boolean;
    readonly backstabMultiplier?: number;
    readonly seed: number;
    readonly fxPoint: { readonly x: number; readonly y: number };
  }): void {
    playCritBanner(this, {
      head: options.head,
      damageText: options.damageText,
      fieldTop: this.layout.fieldTop,
      fieldBottom: this.layout.fieldBottom,
      designWidth: getViewportPlan().designWidth,
      reduced: this.reduced,
      ...(options.backstab === true
        ? {
            backstab: true,
            ...(options.backstabMultiplier === undefined
              ? {}
              : { backstabMultiplier: options.backstabMultiplier }),
          }
        : {}),
      speed: this.actionSpeed,
    });
    playCritImpact(this, {
      x: options.fxPoint.x,
      y: options.fxPoint.y,
      reduced: this.reduced,
      seed: options.seed,
      depth: LAYERS.effects + 10,
      speed: this.actionSpeed,
    });
  }

  private floatNumber(
    text: string,
    x: number,
    y: number,
    color: number,
    sub?: string,
    crit = false,
  ): void {
    if (crit) {
      playCritDamageNumber(this, {
        text,
        x,
        y,
        reduced: this.reduced,
        depth: LAYERS.effects + 68,
        speed: this.actionSpeed,
      });
      return;
    }
    const label = makeSceneText(this, x, y, text, {
      size: 44,
      color,
      depth: LAYERS.effects + 60,
      stroke: 6,
      bold: true,
    });
    const extras: Phaser.GameObjects.Text[] = [label];
    if (sub) {
      extras.push(
        makeSceneText(this, x, y + 42, sub, {
          size: 18,
          color: PAPER,
          depth: LAYERS.effects + 60,
          stroke: 4,
        }),
      );
    }
    this.tweens.add({
      targets: extras,
      y: this.reduced ? '+=0' : '-=46',
      alpha: 0,
      duration: this.reduced ? 260 : 820,
      ease: 'Sine.easeOut',
      onComplete: () => {
        for (const object of extras) object.destroy();
      },
    });
  }

  private floatLabel(text: string, x: number, y: number, color: number): void {
    const label = makeSceneText(this, x, y, text, {
      size: 24,
      color,
      depth: LAYERS.effects + 55,
      stroke: 5,
      bold: true,
    });
    this.tweens.add({
      targets: label,
      y: '-=30',
      alpha: 0,
      duration: this.reduced ? 200 : 620,
      ease: 'Sine.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  private showTurnBanner(text: string, tone: 'gold' | 'danger' = 'gold'): void {
    const plan = getViewportPlan();
    const label = makeSceneText(this, plan.designWidth / 2, this.promptLaneY(), text, {
      size: 32,
      color: tone === 'danger' ? DANGER : GOLD,
      depth: LAYERS.effects + 70,
      stroke: 6,
      bold: true,
    });
    label.setAlpha(0);
    this.tweens.add({
      targets: label,
      alpha: 1,
      duration: 140,
      yoyo: true,
      hold: 480,
      onComplete: () => label.destroy(),
    });
  }

  private playSfx(key: string, volume = 1, rate?: number): void {
    // 敌方通用音（turn / sweep / quake）已迁入 battle.common，三场战斗 + 沙盒都拿得到；
    // 保留候选链兜底：万一某舞台缺键，按语义最接近的同包音效兜底，不再静默丢声。见 `battle-audio.ts`。
    const resolved = pickBattleSfx(key, candidate => this.cache.audio.exists(candidate));
    if (!resolved) return;
    audioDirector.playSfxAt(resolved, {
      volume,
      ...(rate === undefined ? {} : { rate }),
    });
  }

  // ------------------------------------------------------------------ 模态 / 流程

  private settleBattleOnce(victory: boolean): void {
    if (this.battleSettled) return;
    if (this.pendingSettlement) return;
    const before = this.run;
    /**
     * 本场全部敌人（场上 + 援军）：经验按等级算，掉落按 `codexId ?? id` 查表。
     * 同一份数组两处共用，避免「经验按 3 只算、掉落只发 2 只」这种分叉。
     */
    const enemies = [...this.setup.enemies, ...(this.setup.reserve ?? [])];
    const settled = settleBattle(before, {
      victory,
      party: this.state.party.map((unit) => ({ id: unit.id, hp: unit.hp })),
      enemies: enemies.map((enemy) => ({
        level: enemy.level ?? 1,
        ...(enemy.exp === undefined ? {} : { exp: enemy.exp }),
      })),
      itemsUsed: this.state.itemsUsed,
    });
    /**
     * 蒋妃 Boss 胜利：把 `maps.kunning.bossDefeated=true`（及 5-C 所需事实）与固定掉落
     * 放进同一个 nextRun，随后一次写入落盘——胜利卡出现前两者已同时提交，不会半提交。
     */
    const result: BattleSettlement = this.isKunningBoss && victory
      ? { ...settled, run: withKunningBossVictory(settled.run) }
      : settled;
    // 掉落：胜利按本场全部参战汇总；战败没有掉落（`docs/DESIGN-GROWTH.md` §4.2）。
    this.settlementDrops = victory ? dropsForEncounter(enemies) : EMPTY_DROPS;
    // 坤宁宫按 setup 口径结算：普通遭遇逐敌 / Boss 固定掉落 / 突围战空掉落（`dropsForSetup`）。
    if (this.isKunning) {
      this.settlementDrops = victory ? dropsForSetup(this.setup) : EMPTY_DROPS;
    }
    // Boss 已败（重复回放/旧档重入）：不再重复发固定掉落；地图胜利状态本身幂等。
    if (this.isKunningBoss && victory && isKunningBossDefeated(before)) {
      this.settlementDrops = EMPTY_DROPS;
    }
    if (this.preview) {
      /**
       * 预览只算不落盘，但**内存周目要跟着走**（2026-12-19 复核）：
       * 从慈宁宫探索预览带着 `carry.run` 进来，打完一场要能把经验/HP/掉落带回返场 payload，
       * 下次 `create()` 才有东西可恢复；这里只改内存，**不落盘**。
       * 只给慈宁宫做——御膳房/金殿的预览行为保持原样。
       */
      this.commitSettlement(before, result);
      if (this.isCining) this.run = applyDrops(result.run, this.settlementDrops);
      if (this.isKunning) this.run = this.settleKunningPreviewRun(result.run);
      this.battleSettled = true;
      return;
    }
    const nextRun = applyDrops(result.run, this.settlementDrops);
    const saved = saveRunState(nextRun);
    if (saved) {
      this.run = nextRun;
      this.commitSettlement(before, result);
      this.battleSettled = true;
      return;
    }
    // 写盘失败：不更新 this.run、不展示正常结算卡；保留同一份 nextRun 等显式重试（不重复结算/发奖）。
    const drops = this.settlementDrops;
    this.settlementDrops = EMPTY_DROPS;
    this.pendingSettlement = { victory, before, result, drops, nextRun };
  }

  /** 结算真正提交后（预览或写盘成功）才落内存展示态与附属记录。 */
  private commitSettlement(before: RunStateV1, result: BattleSettlement): void {
    this.runBeforeSettlement = before;
    this.settlement = result;
    // 同一场的面板重绘不重复结算。重战复用 rawData，下一场继续累加。
    if (this.isKitchen && this.kitchenRecap) {
      this.kitchenRecap.battles++;
      this.kitchenRecap.exp += result.expGained;
      // 通关回传膳门态（邮件 uid=266 修正）：战斗照常结算，但故事检查点仍在慈宁宫（cining.explore），
      // 不能因为回御膳房打了一架就把进度写回 kitchen.explore。
      if (!this.launchPostgame) saveProgress('kitchen.explore', { preview: this.preview, kitchenRecap: this.kitchenRecap });
    }
  }

  /** 坤宁宫预览用的内存周目推进（不写盘；与慈宁宫同口径）。 */
  private settleKunningPreviewRun(run: RunStateV1): RunStateV1 {
    return applyDrops(run, this.settlementDrops);
  }

  /**
   * 面板要的结算数据：等级/经验/生命都取「战前」「战后」两份。
   *
   * 胜利 / 失败共用一份（失败只是 `expGained` 是 10%、生命是回满后的值），
   * 面板按 `kind` 换标签，**不在这里写第二套数值**。
   */
  private settlementReport(): BattleVictoryReport | null {
    const result = this.settlement;
    const before = this.runBeforeSettlement;
    if (!result || !before) return null;
    const beforeCharacter = before.party[0];
    const afterCharacter = result.run.party[0];
    if (!beforeCharacter || !afterCharacter) return null;
    return {
      expGained: result.expGained,
      levelBefore: beforeCharacter.level,
      expBefore: beforeCharacter.exp,
      levelAfter: afterCharacter.level,
      expAfter: afterCharacter.exp,
      hp: afterCharacter.hp,
      // 心图生命节点抬高的上限也算：结算面板与菜单角色页必须同一个数。
      hpMax: maxHpForCharacter(result.run, afterCharacter),
      levelUps: result.levelUps.map((up) => ({ from: up.from, to: up.to, gains: up.gains })),
      // 掉落清单：碎片名走 `fragmentName()`、晶片走物品名，UI 不认识 id。
      drops: dropLines(this.settlementDrops),
    };
  }

  /**
   * 胜利曲《小赢一把》：停战斗曲、进结算。
   *
   * 只起一次（`animateVictory` 与预览分支都会提前调，面板出现时再兜一次）。
   * 「回御膳房后胜利曲还在响」不靠这里收尾：场景重进时御膳房 `create()` 的
   * `bgmManager.enterScene()` 会按绑定曲从 0 起播、并把胜利曲淡出销毁。
   */
  private startVictoryBgm(): void {
    if (this.victoryBgmStarted) return;
    this.victoryBgmStarted = true;
    bgmManager.play('ch01Victory');
  }

  /**
   * 失败曲《驱逐》（2026-12-12 邮件 uid=257）：停战斗曲、进失败结算。
   *
   * 用户口径：「失败结算也生成一个失败音乐，名为《驱逐》，电子乐风格，绝境中带着希望。」
   * 与胜利曲同一条路径：**场景内 cue，不写进 `SCENE_BGM`**；回御膳房/重开/回标题时
   * 由下一个场景的 `enterScene` 收掉。只起一次（`animateDefeat` 与
   * `showDefeatOverlay` 都会提前调，预览 `phase=defeat` 也走这里）。
   */
  private startDefeatBgm(): void {
    if (this.defeatBgmStarted) return;
    this.defeatBgmStarted = true;
    bgmManager.play('ch01Defeat');
  }

  private settlementPlayback(key: 'victory' | 'defeat') {
    if (!this.isKitchen) return undefined;
    const run = this.runId;
    return {
      seen: seenBattles(this.preview).includes(key),
      finish: () => {
        if (this.lifecycle.isLive(run)) rememberBattle(this.preview, key);
      },
    };
  }

  /** 结算只留舞台与独立模态。关闭到切场期间也不恢复旧战况。 */
  private hideSettlementHud(): void {
    this.page?.setVisible(false);
    this.playerHpBar?.setVisible(false);
    this.playerHpFill?.setVisible(false);
    this.targetHpBar?.setVisible(false);
    this.targetHpFill?.setVisible(false);
    this.targetNameText?.setVisible(false);
    this.protocolText?.setVisible(false);
    this.cancelRailTween();
    this.railTitle?.setVisible(false);
    this.railTrack?.setVisible(false);
    for (const chip of this.orderChips) chip.container.setVisible(false);
  }

  /**
   * 返场：胜利与失败走**同一条**路由，payload 由 `victory` 决定（不在两个模态里各写一遍）。
   *
   * - 慈宁宫：`ch01Cining` + `CiningBattleReturn`。`cleared` 是本次真实参战的巡逻 id，
   *   `keyEarned` 只在「真实持钥来源 + 胜利」为 true；失败/预览一律空，
   *   C2 据此只落点、不清怪、不给钥（失败回满血 + 10% 经验已在 `settleBattle` 里算完）。
   * - 御膳房：`ch01Kitchen`，只清被主动攻击的那一只（沿用 `clearedEnemyId`）。
   * - 金殿剧情战：回寝室 `afterBattle`。
   */
  private returnToOrigin(victory: boolean): void {
    if (this.launchReturnTo === 'cining' || this.isCining) {
      void enterModule(
        this,
        'ch01Cining',
        ciningReturnPayload(this.ciningLaunch?.encounter ?? null, {
          victory,
          preview: this.preview,
          ...(this.launchPoint ? { point: this.launchPoint } : {}),
          ...(this.ciningLaunch?.clearedIds
            ? { fallbackClearedIds: this.ciningLaunch.clearedIds }
            : {}),
          /**
           * 整份周目快照送回：机关、20 箱、已清怪、探索记录由 C2 先恢复再归约。
           * 预览额外把 `run` 换成这份**已结算的内存周目**（经验/HP/掉落都在里面），
           * C2 只写回预览样本、不碰正式周目（2026-12-19 复核）。
           */
          ...(this.ciningLaunch?.carry
            ? {
                carry: {
                  ...this.ciningLaunch.carry,
                  ...(this.preview && this.battleSettled ? { run: this.run } : {}),
                },
              }
            : {}),
        }),
      );
      return;
    }
    if (this.launchReturnTo === 'kunning' || this.isKunning) {
      this.returnToKunning(victory);
      return;
    }
    if (this.launchReturnTo === 'kitchen' || this.isKitchen) {
      void enterModule(this, 'ch01Kitchen', {
        retry: this.launchResumeAt,
        // 预览返场保留原 seed，下一次预览遭遇不会从 1 重新开始；正式流程无需带。
        ...(this.preview ? { seed: this.seed } : {}),
        // 战败不清怪：与原实现一致（`cleared` 只在胜利时带）。
        ...(victory && this.launchClearedEnemyId ? { cleared: this.launchClearedEnemyId } : {}),
        kitchenRecap: this.kitchenRecap,
        preview: this.preview,
        ...(this.launchPoint ? { point: this.launchPoint } : {}),
        ...(this.launchPostgame ? { postgame: true } : {}),
      });
      return;
    }
    void enterModule(this, 'ch01Dorm', { resume: 'afterBattle' });
  }

  /** 坤宁宫返场：普通遭遇走 `kunningReturnPayload`；突围/Boss 带 outcome/battleId（5-C 由探索场景播）。 */
  private returnToKunning(victory: boolean): void {
    /**
     * 返场 carry 以战后 `this.run` 为准（正式 = 已落盘的 nextRun；预览 = 内存周目）：
     * 进战时的 `kunningLaunch.carry.maps` 是旧快照，不能盖掉 Boss 胜利/奖励的原子提交。
     */
    const carry = { run: this.run, ...makeKunningCarry(this.run) };
    const point = this.launchPoint ?? undefined;
    if (this.setup.id === CH01_KUNNING_GATE_BATTLE_ID) {
      void enterModule(this, 'ch01Kunning', {
        retry: 'explore',
        victory,
        ...(victory ? { outcome: 'victory' } : { outcome: 'defeat' }),
        battleId: CH01_KUNNING_GATE_BATTLE_ID,
        cleared: [],
        point,
        carry,
        preview: this.preview,
      });
      return;
    }
    if (this.setup.id === CH01_KUNNING_BOSS_BATTLE_ID) {
      void enterModule(this, 'ch01Kunning', {
        retry: 'explore',
        victory,
        outcome: victory ? 'boss-victory' : 'defeat',
        battleId: CH01_KUNNING_BOSS_BATTLE_ID,
        cleared: [],
        point,
        carry,
        preview: this.preview,
      });
      return;
    }
    void enterModule(this, 'ch01Kunning', {
      ...kunningReturnPayload(this.kunningLaunch?.encounter ?? null, {
        victory,
        preview: this.preview,
        ...(point ? { point } : {}),
        ...(this.kunningLaunch?.clearedIds
          ? { fallbackClearedIds: this.kunningLaunch.clearedIds }
          : {}),
        carry,
      }),
      outcome: victory ? 'victory' : 'defeat',
      battleId: CH01_KUNNING_BATTLE_ID,
    });
  }

  private showVictoryOverlay(): void {
    if (this.victoryModal) return;
    this.settleBattleOnce(true);
    if (!this.battleSettled) {
      this.presentSettlementSaveFailure('victory');
      return;
    }
    this.startVictoryBgm();
    this.ended = true;
    this.actionsDisabled.value = true;
    this.hideSettlementHud();
    this.victoryModal = openBattleVictory(this.mvvm, {
      scene: this,
      reduced: this.reduced,
      title: this.setup.title,
      lines: this.setup.victory.lines,
      report: this.settlementReport(),
      playback: this.settlementPlayback('victory'),
      preview: this.preview,
      returnLabel: this.isKunning
        ? '回坤宁宫'
        : this.isEncounterBattle
          ? (this.isCining ? '回慈宁宫' : '回御膳房')
          : '继续',
      allowReturn: this.launchAllowReturn,
      onReturn: () => {
        audioDirector.playClick();
        this.transitioning = true;
        this.cameras.main.fadeOut(this.reduced ? 160 : 320, 8, 10, 16);
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
          this.returnToOrigin(true);
        });
      },
      onRestart: () => {
        audioDirector.playClick();
        this.scene.restart(this.rawData as object | undefined);
      },
      onTitle: () => {
        audioDirector.playClick();
        void enterModule(this, 'title');
      },
      onClose: () => {
        this.victoryModal = null;
      },
    });
  }

  private showDefeatOverlay(): void {
    if (this.defeatModal?.open === true) return;
    this.settleBattleOnce(false);
    if (!this.battleSettled) {
      this.presentSettlementSaveFailure('defeat');
      return;
    }
    // 战败判定到面板之间有 160–520ms 的倒地演出，曲子从判定那一刻起播；
    // 预览 `phase=defeat` 直接进这里，也照样能听到/验到失败曲。
    this.startDefeatBgm();
    this.ended = true;
    this.busy = false;
    this.actionsDisabled.value = true;
    this.syncHud();
    if (this.launchReturnTo === 'dorm') {
      saveProgress('dorm.after', { preview: this.preview });
    }

    this.hideSettlementHud();
    this.defeatModal = openBattleDefeat(this.mvvm, {
      scene: this,
      reduced: this.reduced,
      preview: this.preview,
      presentation: defeatPresentation(this.isFirstBattle(), this.protocolStarted),
      lines: this.setup.defeat.lines,
      // 失败结算：经验（本场 10%）/ 升级 / 生命已恢复。预览只有演示数据，不写盘。
      report: this.settlementReport(),
      playback: this.settlementPlayback('defeat'),
      /**
       * 慈宁宫战败的按钮就是「回慈宁宫」——正式流程与探索预览都一样（2026-12-19 复核）：
       * 它的去向本来就是 `ch01Cining`，写「重来」会让人以为要重打这一场。
       * 御膳房仍是「重来」（失利回到遇敌点），金殿剧情战仍是「醒来」。
       */
      wakeLabel: this.isKunning ? '回坤宁宫' : this.legacyWakeLabel().wakeLabel,
      allowReturn: this.launchAllowReturn,
      onRestart: () => {
        audioDirector.playClick();
        this.scene.restart(this.rawData as object | undefined);
      },
      onTitle: () => {
        audioDirector.playClick();
        void enterModule(this, 'title');
      },
      onWake: () => {
        audioDirector.playClick();
        this.transitioning = true;
        this.cameras.main.fadeOut(
          this.reduced ? 160 : 360,
          // 遭遇战（御膳房/慈宁宫）黑场收；金殿剧情战是「醒来」，走白场。
          this.isEncounterBattle ? 8 : 255,
          this.isEncounterBattle ? 10 : 255,
          this.isEncounterBattle ? 16 : 255,
        );
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
          this.returnToOrigin(false);
        });
      },
      onClose: () => {
        this.defeatModal = null;
      },
    });
  }

  /**
   * 结算 / 撤退写盘失败时的唯一出口：不打开正常结算卡、不带未保存周目返场，
   * 给出清楚的失败提示与「重试保存」；重试成功才回到正常结算/返场。
   */
  private presentSettlementSaveFailure(kind: 'victory' | 'defeat' | 'retreat' | 'extract'): void {
    if (this.settlementSaveModal !== null) return;
    this.ended = true;
    this.busy = false;
    this.actionsDisabled.value = true;
    this.hideSettlementHud();
    const retreating = kind === 'retreat';
    // 突围撤退的返场前白闪淡出已经完成：写盘失败时先恢复画面，失败模态才不会被淡出层盖住。
    if (retreating || kind === 'extract') this.cameras.main.resetFX();
    let modal: ModalHandle | null = null;
    modal = this.mvvm.modal.open(
      () => {
        Panel({ width: 580, padding: 28, gap: 14, variant: 'surface', radius: 10, elevation: 10 }, () => {
          Column({ width: 'fill', gap: 14, alignItems: 'stretch' }, () => {
            Text(kind === 'extract' ? '抽离中断' : retreating ? '撤退未保存' : '结算未保存', {
              size: 'lg',
              tone: 'danger',
              style: { fontStyle: 'bold' },
            });
            Text(
              kind === 'extract' ? '未能完成进度保存或返回寝室。请重试，已结算的奖励不会重复发放。' : retreating
                ? '本场撤退的进度尚未写入存档，还没有返回坤宁宫。请重试保存；保存成功后才会返场。'
                : '本场结算尚未写入存档，战斗结果还没有保存。请重试保存；保存成功后才会显示结算卡并继续。',
              { size: 'sm', tone: 'muted', wrap: true },
            );
            if (kind !== 'extract') Text('可能是存储空间不足或本地存储不可用；直接离开会丢失本场结果。', {
              size: 'xs',
              tone: 'muted',
              wrap: true,
            });
            goldRule('fill');
            Row({ width: 'fill', gap: 12, justifyContent: 'end' }, () => {
              Button('返回标题', {
                variant: 'secondary',
                size: 'md',
                width: 180,
                onClick: () => {
                  audioDirector.playClick();
                  const current = modal;
                  this.settlementSaveModal = null;
                  current?.close();
                  void enterModule(this, 'title');
                },
              });
              Button(retreating || kind === 'extract' ? '重试返回' : '重试保存', {
                variant: 'primary',
                size: 'md',
                width: 200,
                onClick: () => {
                  audioDirector.playClick();
                  const current = modal;
                  this.settlementSaveModal = null;
                  current?.close();
                  this.retrySettlementAfterSaveFailure(kind);
                },
              });
            });
          });
        });
      },
      {
        ...MODAL_NO_AUTOFOCUS,
        transition: modalTransition(),
        dismissible: false,
        scrim: 0.86,
        name: 'ch01-battle-save-failure',
        onClose: () => {
          if (this.settlementSaveModal === modal) this.settlementSaveModal = null;
        },
      },
    );
    modal.widget.setScrollFactor(0);
    this.settlementSaveModal = modal;
  }

  /** 显式重试：只重写同一份已算好的 nextRun / retreatSettledRun，成功后走正常结算或返场。 */
  private retrySettlementAfterSaveFailure(kind: 'victory' | 'defeat' | 'retreat' | 'extract'): void {
    if (kind === 'extract') {
      void this.returnFromExtraction();
      return;
    }
    if (kind === 'retreat') {
      this.returnFromGateRetreat();
      return;
    }
    const victory = kind === 'victory';
    const pending = this.pendingSettlement;
    if (pending && pending.victory === victory) {
      if (!saveRunState(pending.nextRun)) {
        this.presentSettlementSaveFailure(kind);
        return;
      }
      this.pendingSettlement = null;
      this.settlementDrops = pending.drops;
      this.run = pending.nextRun;
      this.commitSettlement(pending.before, pending.result);
      this.battleSettled = true;
    }
    if (!this.battleSettled) {
      this.presentSettlementSaveFailure(kind);
      return;
    }
    if (victory) this.showVictoryOverlay();
    else this.showDefeatOverlay();
  }

  private openMenu(): void {
    this.reading.cancel();
    this.resetTap();
    if (this.menuModal?.open === true) return;
    const legacy = this.legacyMenuInfo();
    this.menuModal = openGameMenu(this.mvvm, {
      preview: this.preview,
      availability: evaluateSaveAvailability({
        preview: this.preview,
        module: this.isKunning ? 'battleKunning' : legacy.module,
        phase: this.state.phase,
        ended: this.ended,
      }),
      sceneLabel: this.isKunning ? '坤宁宫 · 遭遇战' : legacy.sceneLabel,
      onSave: (slot) => ({ ok: false, slot, reason: 'io' }),
      onLoad: (save) => {
        void restoreSaveFromScene(this, save, { preview: this.preview });
      },
      onRequestTitle: () => this.openExitConfirm(),
      run: this.runForMenu(),
      allowItemUse: false,
      onClose: () => {
        this.menuModal = null;
      },
    });
  }

  private runForMenu(): RunStateV1 {
    return {
      ...this.run,
      inventory: this.battleSettled ? this.run.inventory : this.state.items,
      party: this.run.party.map((character) => {
        const unit = this.state.party.find((entry) => entry.id === character.id);
        return unit ? { ...character, hp: Math.max(0, unit.hp) } : character;
      }),
    };
  }

  private openExitConfirm(): void {
    if (this.exitModal?.open === true) return;
    this.exitModal = openBattleExit(this.mvvm, {
      onTitle: () => {
        audioDirector.playClick();
        void enterModule(this, 'title');
      },
      onClose: () => {
        this.exitModal = null;
      },
    });
  }

  protected override onBack(): boolean {
    if (this.defeatModal?.open === true) return true;
    this.openExitConfirm();
    return true;
  }

  /**
   * DEV 验收后门：`__avmBattle()` 返回当前战斗 state 的只读快照。
   * 用于 Playwright 断言「点了一下之后 seq/enemyActions/HP 各加了多少」，不靠截图猜。
   */
  private installDebugHook(): void {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __avmBattle?: () => unknown }).__avmBattle = () => this.debugSnapshot();
  }

  private debugSnapshot(): unknown {
    const state = this.state;
    const kunningBoss = this.kunningBossUnit();
    const party = state.party.map((unit) => ({
      id: unit.id,
      name: unit.name,
      hp: unit.hp,
      maxHp: unit.maxHp,
      level: unit.level,
      crit: unit.crit,
      will: unit.will,
      willMax: unit.willMax,
      slot: unit.slot,
      spd: unit.spd,
      defense: unit.defense,
      dodge: unit.dodge,
      statuses: unit.statuses ?? [],
      gauge: unit.gauge,
      guarding: unit.guarding,
    }));
    const enemies = state.enemies.map((unit) => ({
      id: unit.id,
      name: unit.name,
      hp: unit.hp,
      maxHp: unit.maxHp,
      level: unit.level,
      crit: unit.crit,
      slot: unit.slot,
      facing: unit.facing,
      art: unit.art ?? null,
      codexId: unit.codexId ?? null,
      dodge: unit.dodge,
      statuses: unit.statuses ?? [],
      spd: unit.spd,
      defense: unit.defense,
      gauge: unit.gauge,
      turnsSinceAttack: unit.turnsSinceAttack,
      intent: state.intents[unit.id] ?? null,
    }));
    return {
      encounterId: state.encounterId,
      /**
       * 开场卡原文（canvas 画的，DOM 里读不到）：验收「只留目标、无介绍/操作说明」用它，
       * 不用 OCR、也不靠截图猜。
       */
      intro: this.setup.intro,
      /** 舞台归属（`palace`/`kitchen`/`cining`）与返场目标：验收「同一场景三个 arena」。 */
      arena: this.setup.arena,
      setupId: this.setup.id,
      returnTo: this.launchReturnTo,
      /** 御膳房通关回传膳门态进战（邮件 uid=266 修正）：返场仍回通关自由活动、结算不覆盖 cining.explore。 */
      postgame: this.launchPostgame,
      /** 预览是否允许「回场景」（探索预览为 true；standalone 舞台预览为 false）。 */
      allowReturn: this.launchAllowReturn,
      preview: this.preview,
      /**
       * 进战随行快照的**键名**（只读回显）：探索预览应能看到 `run`（背包/等级/HP）。
       * 不把整份 run 打出来——那是玩家的进度，验收只需要确认它被带上了。
       */
      carryKeys: this.ciningLaunch?.carry ? Object.keys(this.ciningLaunch.carry) : [],
      hasCarryRun: this.ciningLaunch?.carry?.run !== undefined,
      kunningCarryKeys: this.kunningLaunch?.carry
        ? Object.keys(this.kunningLaunch.carry)
        : [],
      kunningHasCarryRun: this.kunningLaunch?.carry?.run !== undefined,
      /**
       * 慈宁宫的进战事实快照：参战巡逻 id / 持钥标记 / 当前预览开关。
       * 返场「清哪些怪、给不给铜钥」只由 `ciningReturnPayload` 算，这里只是只读回显。
       */
      cining: this.isCining
        ? {
            chasers: this.ciningLaunch?.encounter.chasers ?? null,
            kinds: this.ciningLaunch?.encounter.kinds ?? null,
            keyHolder: this.ciningLaunch?.encounter.keyHolder === true,
            clearedIds: [...(this.ciningLaunch?.encounter.clearedIds ?? [])],
            // 先手/追击口径回显（只读）：`?`→party、`!` 追击中主动→null（按速度）、被追上→enemy。
            // `null` 同时表示「按速度」与「未传」，场内可由 chase/编制辅助区分。
            initiative: this.ciningLaunch?.encounter.initiative ?? null,
            chase: this.ciningLaunch?.encounter.chase === true,
            keyEarned: ciningReturnPayload(this.ciningLaunch?.encounter ?? null, {
              victory: state.phase === 'victory',
              preview: this.preview,
            }).keyEarned,
          }
        : null,
      /** 坤宁宫三场的进战事实（encounter / carry / 对话与撤退闩）只读回显。 */
      kunning: this.isKunning
        ? {
            encounterId: this.setup.id,
            encounter: this.kunningLaunch?.encounter ?? null,
            returnTo: this.kunningLaunch?.returnTo ?? 'kunning',
            clearedIds: [...(this.kunningLaunch?.clearedIds ?? [])],
            bossTalkAPlayed: this.bossTalkAPlayed,
            bossTalkBPlayed: this.bossTalkBPlayed,
            gateRetreatStarted: this.gateRetreatStarted,
          }
        : null,
      phase: state.phase,
      activeId: state.activeId,
      /** 坤宁宫战斗计数器（5-A/5-B、突围增援/撤退、召唤、帝心所钟）。 */
      playerActions: state.playerActions ?? 0,
      bossSummons: state.bossSummons ?? 0,
      guardActions: state.guardActions ?? 0,
      reinforcementsSpawned: state.reinforcementsSpawned ?? 0,
      bossHp: kunningBoss?.hp ?? null,
      bossMaxHp: kunningBoss?.maxHp ?? null,
      redirected: this.lastRedirect,
      /** 先手回合（偷袭/被偷袭）与援军队列，验收多怪编制用。 */
      initiative: this.setup.initiative ?? null,
      /** 这场是不是「被追击进入」：决定战斗曲放《刺王杀驾》还是《梁上君子 · 追击》。 */
      chase: this.setup.chase === true,
      /**
       * 面板拿到的结算数据（战前/战后）。预览里是只算不存的演示数据：
       * 验收「战败只发 10% 经验、回满血」时直接读这里，不靠截图猜。
       */
      settlementReport: this.settlementReport(),
      surprise: state.surprise,
      surpriseActed: state.surpriseActed,
      reserve: state.reserve.map((unit) => unit.id),
      reserveSpawned: state.reserveSpawned,
      /** 开战蚀变记录（变化前的名字/图鉴/art）与当前每个敌人 actor 的贴图 / 头像，验收「先原幻影后矿工」。 */
      infiltrations: this.setup.infiltrations ?? [],
      minerInfiltrationSeen: hasSeenTutorial('battle.minerInfiltration', this.preview),
      enemyActors: [...this.enemyActors.entries()].map(([id, actor]) => ({
        id,
        texture: actor.display?.texture?.key ?? null,
      })),
      seq: state.seq,
      enemyActions: state.enemyActions,
      eliteActions: state.eliteActions ?? 0,
      extractionCause: state.extractionCause ?? null,
      eliteHitTalked: this.eliteHitTalked,
      party,
      enemies,
      intents: state.intents,
      pendingMove: state.pendingMove,
      items: state.items,
      itemsUsed: state.itemsUsed,
      knownEnemies: [...this.knownEnemies],
      order: previewOrder(state, 6),
      gauges: Object.fromEntries(
        [...state.party, ...state.enemies].map((unit) => [unit.id, unit.gauge]),
      ),
      selectedTargetId: this.selectedTargetId,
      targetingSkillId: this.targetingSkillId,
      playerHp: state.party[0]?.hp,
      enemyHp: state.enemies[0]?.hp,
      /** 战斗形态：`dagger` = 匕首素材，`bare` = 空手（金殿第一场必须永远是 bare）。 */
      playerForm: this.playerForm(),
      /** 玩家单位的技能表（`player.jielitusi` 有没有 = 有没有「解」）。 */
      playerSkills: [
        ...(this.setup.party.find((unit) => unit.id === state.party[0]?.id)?.skills ?? []),
      ],
      playerIdleKey: BATTLE_PLAYER_FORMS[this.playerForm()].idleKey,
      playerGuardKey: BATTLE_PLAYER_FORMS[this.playerForm()].guardKey,
      /** 玩家精灵此刻真正挂在身上的贴图 key（验收时直接对比，不靠截图猜）。 */
      playerTexture: this.playerActor?.display.texture.key ?? null,
      slot: state.party[0]?.slot,
      facing: state.enemies[0]?.facing,
      intent: state.enemies[0] ? (state.intents[state.enemies[0].id] ?? null) : null,
      log: state.log.slice(-4).map((entry) => entry.text),
      /** 战斗内插入对话（教程/首次蚀变四句）此刻显示的内容；验收四句逐字与顺序用。 */
      talk: {
        visible: this.talkVisible.value,
        speaker: this.talkSpeaker.value,
        text: this.talkText.value,
        hint: this.talkHint.value,
      },
      busy: this.busy,
      actionsDisabled: this.actionsDisabled.value,
      attackDisabled: this.attackDisabled.value,
    };
  }

  private cleanup(): void {
    this.lifecycle.close();
    if (import.meta.env.DEV) {
      delete (window as unknown as { __avmBattle?: () => unknown }).__avmBattle;
    }
    this.menuModal?.close('scene');
    this.menuModal = null;
    this.introModal?.close('scene');
    this.introModal = null;
    this.guide?.destroy();
    this.guide = null;
    this.skillModal?.close('scene');
    this.skillModal = null;
    this.itemModal?.close('scene');
    this.itemModal = null;
    this.logModal?.close('scene');
    this.logModal = null;
    this.statusModal?.close('scene');
    this.statusModal = null;
    this.codexModal?.close('scene');
    this.codexModal = null;
    this.settlementSaveModal?.close('scene');
    this.settlementSaveModal = null;
    this.talkSequenceToken = null;
    this.talkSkipRemainingLines = false;
    this.clearBattleTalkCues();
    this.talkSkipContainer?.destroy();
    this.talkSkipContainer = null;
    this.talkSkipBounds = null;
    this.talkPlayer = null;
    this.talkDone = null;
    this.talkVisible.value = false;
    this.portrait?.destroy();
    this.portrait = null;
    this.input.off('pointerdown', this.onBattlePointerDown, this);
    this.input.off('pointermove', this.trackTap, this);
    window.removeEventListener('touchstart', this.interruptMultiTouch, true);
    this.input.off('pointerupoutside', this.resetTap, this);
    this.input.keyboard?.off('keydown', this.resetTap, this);
    this.game.events.off(Phaser.Core.Events.BLUR, this.resetTap, this);
    this.resetTap();
    this.defeatModal = null;
    this.victoryModal = null;
    this.exitModal = null;
    this.playerActor?.destroy();
    this.playerActor = null;
    for (const actor of this.enemyActors.values()) actor.destroy();
    this.enemyActors.clear();
    for (const object of this.fx) object.destroy();
    this.fx.length = 0;
    this.highlightGraphics = null;
    this.targetRingTween?.remove();
    this.targetRingTween = null;
    this.targetRingGraphics = null;
    this.targetNameText?.setVisible(false);
    this.targetNameText = null;
    this.targetHpBar?.setVisible(false);
    this.targetHpBar = null;
    this.targetHpFillTween?.stop();
    this.targetHpFillTween = null;
    this.targetHpFill?.setVisible(false);
    this.targetHpFill = null;
    this.playerHpFillTween?.stop();
    this.playerHpFillTween = null;
    this.playerHpHideTimer?.remove();
    this.playerHpHideTimer = null;
    this.playerHpBar?.setVisible(false);
    this.playerHpBar = null;
    this.playerHpFill?.setVisible(false);
    this.playerHpFill = null;
    this.validTargetsTween?.remove();
    this.validTargetsTween = null;
    this.validTargetsGraphics = null;
    this.invalidRingTween?.stop();
    this.invalidRingTween = null;
    this.invalidPromptTween?.stop();
    this.invalidPromptTween = null;
    this.invalidRingGraphics = null;
    this.selectionPrompt = null;
    this.enemyIndex.clear();
    this.enemyTargetZones.clear();
    this.railTitle = null;
    this.protocolStarted = false;
    this.protocolText = null;
    this.orderChips.length = 0;
    this.railTrack = null;
    this.slotZones.clear();
    this.railTween = null;
  }
}

function nextStep(run: (index: number) => void, index: number): () => void {
  return () => run(index);
}
