import { discoveredOnFailure, newlySpotted, newKitchenRecap, readKitchenRecap, type KitchenRecap } from '../story/kitchen-recap';
import { chasePointer } from '../ui/kitchen-alert';
import { portraitForSpeaker } from '../story/portraits';
import { StoryControls } from '../ui/story-controls';
import { DialogueReading } from '../ui/dialogue-reading';
import { playClock } from '../app/play-time';
import Phaser from 'phaser';
import { ref } from '@phaser-mvvm/core';
import { UIScene, type ModalHandle } from '@phaser-mvvm/phaser';
import {
  CH01_ASSET_KEYS,
  CH01_Q_BACKSTAB,
  CH01_Q_CROUCH_FRAME,
  CH01_Q_CROUCH_FRAME_COUNT,
  CH01_Q_CROUCH_STATIC,
  CH01_Q_CROUCH_WALK_SHEETS,
  CH01_Q_WALK_FRAME,
  CH01_Q_STATIC_SPRITES,
  CH01_Q_WALK_FRAME_COUNT,
  CH01_Q_WALK_SHEETS,
  GROWTH_UI_ASSET_KEYS,
} from '../assets/keys';
import { gaitDistance, WALK_CYCLE, CROUCH_CYCLE } from '../actors/gait';
import { PlayerActor } from '../actors/player-actor';
import { KitchenEnemy } from '../actors/kitchen-enemy';
import { PairActor } from '../actors/pair-actor';
import { Ch01KitchenRoomView } from '../world/ch01-kitchen-room-view';
import { KitchenAtmosphere } from '../world/kitchen-atmosphere';
import { ExploreAttackController } from '../world/explore-attack-controller';
import {
  clearFogMemory,
  fogMemoryFor,
  rememberFogMask,
} from '../world/kitchen-fog-memory';
import { buildKitchenHud, kitchenSlots } from '../ui/ch01-kitchen-hud';
import { AreaMapController } from '../ui/area-map';
import { destroyExplorePickup, getExplorePickup, type ExplorePickup } from '../ui/explore-pickup';
import { actionBoxOrigin, effectiveStick } from '../ui/control-layout';
import { interactHint } from '../ui/interaction-hint';
import {
  openKitchenEndCard,
  openKitchenExitConfirm,
  openKitchenFailCard,
} from '../ui/kitchen-modals';
import { KITCHEN_CHESTS, canReachKitchenChest, type KitchenChest } from '../map/rooms/ch01-kitchen-chests';
import { chestOpened } from '../rpg/kitchen-chests';
import { ChestView } from '../world/chest-view';
import { characterDepth, LAYERS, SCREEN_LAYERS } from '../render/layers';
import { ASSIST_COLORS, AVM_THEME } from '../theme/theme';
import { rgbaColor } from '../theme/avm-tokens';
import { SCENE_KEYS } from '../app/scene-keys';
import { applyCamera, getViewportPlan } from '../app/viewport';
import { enterModule } from '../app/director';
import { saveProgress } from '../app/progress';
import { loadRunState } from '../app/run-store';
import { FieldBag } from '../app/field-bag';
import {
  DROP_RETRY_FAILED_NOTE,
  dropSummaryText,
  dropsForKitchenKind,
  grantDirectDrops,
  grantedDropNote,
  isEmptyDrops,
  type DropBundle,
  type KitchenDropKind,
} from '../rpg/drops';
import { CH01_KITCHEN_BATTLE_ID } from '../battle/data/ch01-kitchen';
import { dropBundleTint } from '../ui/growth-icons';
import { audioDirector } from '../audio/audio-director';
import { bgmManager } from '../audio/bgm-manager';
import { CH01_KITCHEN_ASSET_KEYS, KITCHEN_CAST } from '../assets/keys';
import { typeVoiceForSpeaker } from '../audio/type-voice';
import { AttackOpportunityCue } from '../ui/attack-opportunity';
import { controlSettings, autoAdvanceDelay, shakeCamera, resolveReducedMotion, settings, textSpeedFactor, hasSeenTutorial, markTutorialSeen } from '../app/settings';
import { isStageLaunchContext, stageBoolParam, stageParam, type StageLaunchContext } from '../dev/stage-types';
import {
  CH01_KITCHEN_ROOM,
  KITCHEN_ZONES,
} from '../map/rooms/ch01-kitchen';
import {
  ATTACK_RANGE_TILES,
  STEALTH_DISGUISE_MS,
  formatStealthCountdown,
  resolveEngagement,
  stealthCastFor,
  stealthCountdownCritical,
  type Engagement,
  type StealthCast,
} from '../map/core/stealth';
import {
  attackStateFromReason,
  attackVerbFor,
  type AttackFeedbackState,
} from '../ui/attack-target';
import { attackSlotMode } from '../ui/attack-slot';
import { canStartSneak, canKeepSneak } from '../map/core/cover';
import {
  kitchenMovement,
  RUN_SPEED,
  SNEAK_SPEED,
  WALK_SPEED,
  type StickZone,
} from '../map/core/kitchen-movement';
import { findAlarmTargets } from '../map/core/alarm';
import {
  EXPOSURE_POSTURE,
  exposureRatio,
  exposureStage,
  initialExposure,
  stepExposure,
  type ExposureStage,
  type ExposureState,
} from '../map/core/exposure';
import {
  castVisionPolygon,
  facingToRadians,
  tilesInPolygon,
  type VisionPolygon,
  hasLineOfSight,
  isAngleInCone,
  tileKey,
} from '../map/core/vision';
import { findInteractableNear, interactableCenter, tileCenter, worldToTile } from '../map/core/room';
import {
  KITCHEN_FROM_CINING_FACING,
  KITCHEN_FROM_CINING_TILE,
  KITCHEN_POSTGAME_CHECKPOINT,
  KITCHEN_POSTGAME_FLAG,
  isKitchenPostgameFlags,
  isKitchenReturnPayload,
} from '../map/core/cining-kitchen-door';
import { KITCHEN_RETURN_CINING_LABEL } from '../story/cining-kitchen-return';
import { KITCHEN_PLAYER_FOOT } from '../map/player-foot';
import {
  facingFromVector,
  moveWithCollision,
} from '../map/core/collision';
import type { HideDef, InteractableDef, MapPoint, RoomDef } from '../map/types';
import {
  KITCHEN_CHAPTER_CARD,
  KITCHEN_FETCH_FOOD_ID,
  KITCHEN_FETCH_FOOD_MARKER,
  KITCHEN_HIDE_PROMPTS,
  KITCHEN_HIDE_SCREEN_MARKER,
  KITCHEN_HIDE_HAY_MARKER,
  KITCHEN_INTERACTABLE_PROMPTS,
  KITCHEN_NODES,
  KITCHEN_OBJECTIVES,
  KITCHEN_QUEST_IDS,
  KITCHEN_QUESTS,
  kitchenQuestRows,
  type KitchenInteractableId,
  type KitchenRuntimePhase,
} from '../story/ch01-kitchen';
import { kitchenFailure, type FailureStreak, type KitchenFailure } from '../story/ch01-kitchen-failure';
import {
  isTrackingPhase,
  trackingCheckpointFor,
  trackingSpotLine,
  trackingSpotterForKind,
  trackingSpotterForPair,
  type KitchenCheckpoint,
  type TrackingSpotter,
} from '../story/ch01-kitchen-detection';
import {
  FETCH_FOOD_LINES,
  FLIGHT_EXIT_LINES,
  FLIGHT_KILL_LINES,
  FLIGHT_KILL_TRANSFORM_INDEX,
  FLIGHT_MISS_LINE,
  FLIGHT_SECOND_WINDOW_MS,
  FLIGHT_WIN_LINES,
  FLIGHT_WINDOW_MS,
  FOLLOW_ANSWER_WINDOW_MS,
  FOLLOW_ANSWER_WORDS,
  FOLLOW_BEATS,
  FOLLOW_DISGUISE_MS,
  FOLLOW_DISGUISE_RED_MS,
  FOLLOW_GUARD_LINES,
  FOLLOW_PATH_TILES,
  FOLLOW_START_LINES,
  FOLLOW_SUSPICION_INITIAL,
  applyFollowAnswer,
  flightArrivalLines,
  followAnswerOutcomeLines,
  followStopAt,
  followTurnsEarly,
  formatDisguiseClock,
  nextFollowSuspicion,
  type FollowAnswerWord,
  type FollowBeat,
  type FollowStop,
  type FollowSuspicionState,
} from '../story/ch01-kitchen-follow';
import { DialoguePlayer, type DialogueEvent } from '../story/dialogue-player';
import {
  dialogueLayout,
  DIALOGUE_TYPE_MS,
  speakerLabelForLine,
  speakerToneForLine,
  type DialogueLine,
  type SpeakerTone,
} from '../story/dialogue';
import { DialogueHistory } from '../story/dialogue-history';
import { openDialogueHistory } from '../ui/history-modal';
import { openStoryChoice } from '../ui/story-choice';
import { DialoguePortrait } from '../ui/dialogue-portrait';
import { openGameMenu } from '../ui/game-menu';
import { GOLD, TitleCard, makeSceneText } from '../ui/cinematic';
import { addVignette } from '../ui/fx-kit';
import { playDreamWarp, type DreamWarpHandle } from '../ui/dream-warp';
import type { KitchenEnemyKind } from '../battle/data/kitchen-encounter';
import { KitchenLook } from '../ui/kitchen-look';
import { VirtualJoystick } from '../ui/joystick';
import { isPointerOnUiControl } from '../ui/ui-pointer-guard';
import { evaluateSaveAvailability, type SaveAvailability } from '../app/save/save-availability';
import {
  createSaveData,
  readRestorePayload,
  type SaveDataV1,
  type SaveSlotId,
} from '../app/save/schema';
import { writeSlot, type SaveWriteResult } from '../app/save/save-store';
import { kitchenExploredFromSave, planBgmRestore, resolvePlayerRestore } from '../app/save/restore-plan';
import { restoreSaveFromScene } from '../app/save/load';
import { adoptKitchenFogMemory, collectKitchenExplored } from '../app/save/kitchen-explored';
import { kitchenGuideTarget, type KitchenGuideTarget } from '../story/ch01-kitchen-guide';
import {
  NO_TRACKING,
  primaryQuestId,
  questView,
  reconcileTracking,
  trackedQuest,
  withManualToggle,
  type QuestDef,
  type QuestId,
  type QuestView,
  type TrackingState,
} from '../story/quests';
import {
  QUEST_STAR_HEAD_PAD,
  QUEST_STAR_POINT_LIFT,
  QuestMarkers,
} from '../ui/quest-marker';
import { QuestFeedback } from '../ui/quest-feedback';
import { openQuestPanel, type QuestPanelHandle } from '../ui/quest-panel';
import { Spotlight } from '../ui/spotlight';
import { isTouchUi } from '../app/input-mode';
import { kitchenInstruction, kitchenLesson, MAP_LOCATE, type KitchenStep } from '../story/kitchen-tutorial';

const PLAYER_SCALE = 0.6138;
const PLAYER_HEAD_OFFSET = 232;
/**
 * 移动速度（2026-11-29 用户「移动太慢」）：
 * 走 250 / 跑 380 / 潜行 130。追击速度下限 265 卡在走与跑之间——
 * 走路甩不掉追兵，必须跑或断视线。
 *
 * 2026-12-14 A06 起三档常量挪进 `kitchen-movement.ts`（摇杆力度分区也要用），
 * 场景只做「潜行 > 跑 > 走 × 力度倍率」这一处映射。
 */
/** 驱逐/战斗回来后的宽限：这段时间目光不涨警觉，免得刚落地就被二次盯上。 */
const REENTRY_GRACE_MS = 2500;
/** 「贴着墙才能潜行」提示停留时长。 */
const SNEAK_HINT_MS = 1500;
const BACKSTAB_KEY = 'K';
/**
 * 背刺掉落物的**主动拾取**半径（设计 px）。
 *
 * 走到东西旁边才亮「拾取」；不做自动吸附（DESIGN-GROWTH §4.2「需要主动拾取」）。
 * 132 ≈ 1.4 格，比交互点的 170/195 紧一点：掉落物是「脚下这一摊」，不该隔着半条走廊就能捡。
 */
const DROP_PICK_RADIUS = 132;
/**
 * 第二幕「躲起来」的窗口长度。
 *
 * 设计稿写的是 4 秒，实测拿不出来：门一开玩家要同时辨认「进来两个人 + 一个红视锥门卫 +
 * 屏风在哪」，而且屏风在挡路柱 (17,5)-(17,6) 的东侧，得先上到 row 4 再绕过去——
 * 4 秒连方向都定不下来。6.5 秒仍会在最后一段撞线，9 秒是「紧但不冤」的实测值。
 * 催命感由门轴声 + 心跳 + 门卫红视锥提供，不再靠掐秒。
 */
const HIDE_DEADLINE_MS = 9000;
/**
 * 走速一律按「格/秒」对齐：御膳房 2026-10-31 从 `tileSize 64` 放大到 96，
 * 所有 px 速度 ×1.5，追逐/赛跑的松紧和调校时完全一致。
 * 老麦/老肯仍比玩家步行（210）慢，玩家才追得上。
 */
const PAIR_SPEED = 158;
/**
 * 老肯第三幕「去草堆看看」的步速。
 *
 * 2026-12-06 起这段不再是「抢跑」：玩家先躲好、老肯才起疑走过来，
 * 所以这个速度只是「慢慢踱过来」的手感，不再承担「玩家能不能赶上」的平衡。
 */
const KEN_SEARCH_SPEED = 123;
/**
 * 第三幕跟随的两条硬约束（2026-12-06 用户拍板）。
 *
 * - 老肯与老麦固定 2 格间距：两人是一队，不是「一个在队首、一个在队尾」；
 * - 跟随判定看**队尾**（老肯）：玩家的直觉对象是最后一个人，逼人贴到队首
 *   只会让玩家超过老肯往前挤（用户原话「大摇大摆走在老肯前头」）。
 */
const PAIR_GAP_TILES = 2;
const PAIR_FOLLOW_TILES = 4;
/**
 * 老麦/老肯的正面视锥（2026-12-09 邮件 254 第 1 条）。
 *
 * **判定与渲染共用这一份**：`pairSpotsPlayer()` 用它判「有没有认出你」，
 * `drawPairCones()` 用同一组数字画扇形——画出来的锥永远等于真的会触发失败的锥，
 * 不许在渲染侧另写一套（旧注释写的「5 格」是错的，判定一直是 2.5 格）。
 */
const PAIR_VISION_FOV_DEG = 100;
const PAIR_VISION_RANGE_TILES = 2.5;
/** 画锥的幕：第三幕跟随 / 草堆 / 得手后走回灶台 / 第四幕跟老麦。 */
const PAIR_CONE_PHASES: ReadonlySet<KitchenPhase> = new Set<KitchenPhase>([
  'pair',
  'haystack',
  'return',
  'follow',
]);
/**
 * 老麦/老肯**本人**看见你会判负的幕（2026-12-11 邮件 255 第 6 条）。
 *
 * 不含 `follow`：第四幕玩家顶着老肯的脸，老麦回头看见「老肯」是剧情正常对白，
 * 不是发现敌人；那一幕的露馅由 60 秒善变与疑心两条规则负责。
 */
const PAIR_SELF_SPOT_PHASES: ReadonlySet<KitchenPhase> = new Set<KitchenPhase>([
  'pair',
  'haystack',
  'return',
]);
/** 背刺伪装：头顶电子屏离脚底多高（和 `PLAYER_HEAD_OFFSET` 同一量级，略高一点不压头发）。 */
const STEALTH_BADGE_OFFSET = 300;
/**
 * 老麦/老肯视锥的颜色：淡青。
 *
 * 不能再用暖金/琥珀——那是巡逻的锥（0xffc96b / 0xff9d4d / 0xff4d4d），
 * 追兵和「被追踪的两个人」在画面上必须一眼分得开。alpha 也比敌人更低：
 * 两条锥常驻在地面上，糊住地板和人物就没法看走位了。
 */
const PAIR_CONE_COLOR = 0x8fe6ff;
/** 领先队尾多少格算「走到他们前面」，以及容忍多久。 */
const PAIR_OVERTAKE_TILES = 0.75;
const PAIR_OVERTAKE_GRACE_MS = 800;
/**
 * 灶台幕兜底：玩家迟迟不躲，老肯也照样起疑走过来（没藏好就判负）。
 * 没有这条，玩家一旦不躲就永远卡在「躲进干草堆」。
 */
const HAYSTACK_HIDE_FALLBACK_MS = 16_000;

/**
 * 警觉条胶囊底衬的几何（设计 px，屏幕层）。
 *
 * `ALERT_PLATE_TOP` 压在页眉与「有动静 / 被看到了！」那行字之下：`hud-kit` 的
 * `buildStageHeader` 实测高 149，HUD 那行状态字占 149–177（实测），再留 7px 呼吸。
 * 旧值 y=116 落在页眉第三行（「任务 ›」标签）那一带，三行字和一根细条挤在一起。
 */
const ALERT_PLATE_TOP = 184;
const ALERT_PLATE_HEIGHT = 40;
const ALERT_PLATE_PAD_LEFT = 14;
const ALERT_PLATE_PAD_RIGHT = 16;
const ALERT_EYE_SIZE = 26;
const ALERT_EYE_GAP = 10;
const ALERT_BAR_WIDTH = 232;
const ALERT_BAR_HEIGHT = 10;

/**
 * 暗幕扇形直边的羽化带宽（设计 px）。2026-12-12 美化 WP4：暗幕 1/8 分辨率下直边是 8px 一级的
 * 台阶，4 倍分辨率实测超预算（见 `FOG_RT_SCALE`），所以改用这条 30px（≈3.75 个暗幕像素）的渐隐带。
 */
const FOG_EDGE_FEATHER_PX = 30;
/**
 * 门光（2026-12-12 美化 WP4）：一束从门缝漏进走廊的暖光。
 *
 * 颜色沿用原来的暖白；几何沿用原来的梯形（门口半宽 1.15 格、走廊里散到 2.1 格、长 2.5 格），
 * 只是把「整块平涂」换成纵向渐变 + 两侧羽化。`stops` 是纵向 alpha，`sideStops` 是两侧羽化。
 */
const DOOR_LIGHT_COLOR = 0xffe0a8;
const DOOR_LIGHT_HALF_TOP_TILES = 1.15;
const DOOR_LIGHT_HALF_BOTTOM_TILES = 2.1;
const DOOR_LIGHT_LENGTH_TILES = 2.5;
const DOOR_LIGHT_STOPS: readonly (readonly [number, number])[] = [
  [0, 0.5],
  [0.3, 0.3],
  [0.65, 0.12],
  [1, 0],
];
const DOOR_LIGHT_SIDE_STOPS: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.24, 1],
  [0.76, 1],
  [1, 0],
];
/** 羽化带的 alpha 曲线（1 − smoothstep）：贴着直边最实，往扇形里平滑收到 0。 */
const FOG_EDGE_FEATHER_STOPS: readonly (readonly [number, number])[] = [
  [0, 1],
  [0.25, 0.84],
  [0.5, 0.5],
  [0.75, 0.16],
  [1, 0],
];

interface MovementKeys {
  readonly R: Phaser.Input.Keyboard.Key;
  readonly W: Phaser.Input.Keyboard.Key;
  readonly A: Phaser.Input.Keyboard.Key;
  readonly S: Phaser.Input.Keyboard.Key;
  readonly D: Phaser.Input.Keyboard.Key;
  readonly UP: Phaser.Input.Keyboard.Key;
  readonly DOWN: Phaser.Input.Keyboard.Key;
  readonly LEFT: Phaser.Input.Keyboard.Key;
  readonly RIGHT: Phaser.Input.Keyboard.Key;
}

/**
 * 运行期的幕。
 *
 * 类型真值在 `src/story/ch01-kitchen.ts` 的 `KITCHEN_RUNTIME_PHASES`（任务表按同一套幕分组，
 * `kitchenQuestRows()` 吃它）；场景这里只做别名，别两处各写一份联合——漂了以后任务表会静默错档。
 */
type KitchenPhase = KitchenRuntimePhase;

/**
 * 失败卡的重开检查点（真值在 `src/story/ch01-kitchen-detection.ts` 的
 * `TRACKING_CHECKPOINTS` / `KitchenCheckpoint`，这里只 import 类型）。
 *
 * - `pair`：第三幕「跟住他们」失败（被看见 / 超到前面）→ 回屏风后重新缀上去；
 * - `stove`：灶台到草堆这段失败（没躲好、躲了橱柜、回灶台途中被发现）→ 回灶台前；
 * - `follow`：第四幕之后。
 */

interface FollowPlanStep {
  readonly at: MapPoint;
  readonly stop: FollowStop;
}

type KitchenPreviewPhase =
  | 'intro'
  | 'explore'
  | 'gate'
  | 'hide'
  | 'haystack'
  | 'follow'
  | 'flight'
  | 'expelled'
  | 'done'
  | 'fail';

interface KitchenRetryData {
  readonly failureStreak?: FailureStreak;
  readonly retry?: KitchenCheckpoint;
  /** 战斗里已经解决掉的巡逻 id：重开时不再生成。 */
  readonly cleared?: string;
  /** 从战斗打回来时保持预览态，不写真实进度。 */
  readonly preview?: boolean;
  /**
   * 通关后回传膳门态（邮件 uid=266 修正）：战斗返场 / 重开时保持通关自由活动，
   * 不回到普通探索、不写 `kitchen.explore`、不重播剧情任务。
   */
  readonly postgame?: boolean;
  /**
   * 战斗结束后回到哪（**遇敌点**，不是出生点）。
   *
   * 旧实现一律回 `room.spawn.at`，用户实测「战斗后回到起始点」——
   * 打一场被扔回柴房，走回来的路上还得穿过所有巡逻。
   */
  readonly point?: { readonly x: number; readonly y: number; readonly heading?: number };
}

const KITCHEN_PREVIEW_PHASES: readonly KitchenPreviewPhase[] = [
  'intro',
  'explore',
  'gate',
  'hide',
  'haystack',
  'follow',
  'flight',
  'expelled',
  'done',
  'fail',
];

function normalizePreviewPhase(raw: string | undefined): KitchenPreviewPhase {
  if (
    raw === 'explore' ||
    raw === 'gate' ||
    raw === 'hide' ||
    raw === 'haystack' ||
    raw === 'follow' ||
    raw === 'flight' ||
    raw === 'expelled' ||
    raw === 'done' ||
    raw === 'fail'
  ) {
    return raw;
  }
  return 'intro';
}

function isKitchenRetryData(value: unknown): value is KitchenRetryData {
  if (value === null || typeof value !== 'object') return false;
  const retry = (value as KitchenRetryData).retry;
  return (
    retry === 'explore' ||
    retry === 'gate' ||
    retry === 'pair' ||
    retry === 'stove' ||
    retry === 'follow'
  );
}

/**
 * 背刺掉落物（**仅入包失败兜底**）：世界层上的那一摊东西 + 它的名称提示。
 *
 * 2026-12-26 邮件 uid=284 起，背刺成功时掉落**在得手那一刻直接入包**（`grantBackstabDrops`），
 * 不再生成任何地面掉落物 / 星晶 / 名称提示 / 「拾取掉落」交互；
 * 只有 `bag.collect()` 写盘失败时才在地面留这一份，让玩家走近按 [E] 重试入包，不静默丢奖励。
 * 掉落数据本身是纯的（`src/rpg/drops.ts`）；这里只持有 Phaser 物件和拾取状态。
 * `id` 用怪的 `def.id`，同一只怪不会掉第二次（`clearedEnemies` / `grantedBackstabDrops` 之外再兜一层）。
 */
interface GroundDrop {
  readonly id: string;
  readonly position: MapPoint;
  readonly drops: DropBundle;
  /** 世界层名称提示：`欢欣的残片 ×1 · 识能碎屑 ×1`。 */
  readonly labelText: Phaser.GameObjects.Text;
  /** 名称提示的深色圆角底衬（压在文字下面一层，黑底上也能读清）。 */
  readonly labelPlate: Phaser.GameObjects.Graphics;
  readonly ring: Phaser.GameObjects.Ellipse;
  /** 星晶本体：`fragment_gem` 按主要碎片情绪染色。 */
  readonly gem: Phaser.GameObjects.Image;
  /** 柔和光晕：两层 ADD 椭圆，`reduced` 下仍静态保留。 */
  readonly glow: readonly Phaser.GameObjects.Ellipse[];
  readonly tween: Phaser.Tweens.Tween | null;
}

/**
 * 第一章第二节《御膳房》P1 白盒。
 *
 * 一张 32×64 灰盒地图；玩家视野/迷雾、巡逻/警戒、背后偷袭、躲藏、
 * 门开躲屏风、草堆偷袭老肯。第四/五幕只做到结束卡 stub。
 */
export class Ch01KitchenScene extends UIScene {
  private room: RoomDef = CH01_KITCHEN_ROOM;
  private missingFinalRecap = false;
  private recap: KitchenRecap = newKitchenRecap();
  /** 已经被战斗或偷袭清掉的巡逻（本次运行内有效）。 */
  private clearedEnemies = new Set<string>();
  /**
   * 已经直接发放过背刺掉落的怪 id（邮件 uid=284）。
   *
   * 与 `clearedEnemies` 同一个生命周期：每次进入 / 重试在 `init()` 里清空；
   * 直接发放与地面兜底都按这个 id 防重复（重进 / 重播不会重复发）。
   */
  private grantedBackstabDrops = new Set<string>();
  /**
   * 背刺留下的地面掉落物（**仅入包失败兜底**，2026-12-26 邮件 uid=284）。
   *
   * 正常情况下背刺成功即直接入包（`grantBackstabDrops`），这里保持为空、不生成任何物件；
   * 只有 `bag.collect()` 写盘失败时才 push 一条，玩家走近按 [E] 重试入包（`pickUpGroundDrop`）。
   * 与 `clearedEnemies` 同一个生命周期：本次运行内有效，失败重开 / 重进本节都会清空。
   */
  private groundDrops: GroundDrop[] = [];
  /** 仅用于舞台预览，正式种子来自当前周目。 */
  private previewChestSeed = 1;
  /** 探索获得物品（寝室同款 DormPickup 卡片）：每帧 sync、SHUTDOWN 清理。 */
  private explorePickup: ExplorePickup | null = null;
  private chests: Array<{
    def: KitchenChest;
    position: MapPoint;
    view: ChestView;
    opened: boolean;
  }> = [];
  /** 正在跳去战斗，防重复触发。必须在每次进入场景时复位（实例是复用的）。 */
  private encountering = false;
  /** 战斗回来要落的点（遇敌点）；null = 用出生点/检查点。 */
  private retryPoint: { readonly x: number; readonly y: number; readonly heading?: number } | null = null;
  /** 地图级警觉度（0..100）。 */
  private exposure: ExposureState = initialExposure();
  /** 这段时间内目光不涨警觉（刚重进梦域/刚打完战斗）。 */
  private gazeGraceUntil = 0;
  /** 已经喊过人的怪（避免每帧重复召唤；它停下巡逻后会被清掉，可以再喊）。 */
  private readonly provoked = new Set<string>();
  /** 驱逐演出用：黑幕 + 「跟小白说话」这一拍。 */
  private expelVeil: Phaser.GameObjects.Rectangle | null = null;
  private expelHint: Phaser.GameObjects.Text | null = null;
  /** 偷袭演出的串帧状态（演出期间冻结世界）。 */
  private strikePlaying = false;
  /** 梦域扭曲转场进行中（期间冻结世界、隐藏 HUD）。 */
  private warping = false;
  private warp: DreamWarpHandle | null = null;
  /** 演出/转场期间把底部操作条整块收掉。 */
  private readonly actionHidden = ref(false);
  /** 潜行提示的到期时间（0 = 没有提示）。 */
  private sneakHintUntil = 0;
  /** 老麦/老肯的发现判定节流。 */
  private pairSpotClock = 0;
  private view: Ch01KitchenRoomView | null = null;
  private player: PlayerActor | null = null;
  private xiaobai: Phaser.GameObjects.Image | null = null;
  /** 小白的漂浮偏移（tween 在它身上跑；位置由 updateXiaobai 合成，避免互相覆盖）。 */
  private xiaobaiBob = 0;
  private enemies: KitchenEnemy[] = [];
  private pairMai: PairActor | null = null;
  private pairKen: PairActor | null = null;

  /**
   * 累积暗幕：一张「房间大小」的低分辨率 RenderTexture，铺满纯黑，
   * 每次视野更新把扇形多边形**擦掉**——擦过的区域就是永久已探索。
   * 放大显示时走线性过滤，边界天然是柔弧，不再是 96px 的台阶。
   */
  private fog: Phaser.GameObjects.Image | null = null;
  /**
   * 暗幕的像素画布。用 CanvasTexture 而不是 RenderTexture：
   * `destination-out` 合成是 2D 上下文的标准行为，擦除语义稳定，
   * 还能顺手画径向渐变的环境光。
   */
  private fogCanvas: Phaser.Textures.CanvasTexture | null = null;
  private fogKey = 'kitchen-fog';
  /**
   * 「已探索」遮罩（累积、永不回退）。
   *
   * 暗幕现在是三层，不再是"擦掉就完事"：
   * 没探索 = 全黑；探索过但当前看不见 = 压暗（`EXPLORED_DIM`）；当前视野内 = 全亮。
   * 所以每次都要用这张遮罩重画一遍暗幕，而不是直接往暗幕上擦。
   */
  private exploredCanvas: Phaser.Textures.CanvasTexture | null = null;
  private exploredKey = 'kitchen-fog-explored';
  /** 已探索区域的压暗程度：0 = 不压暗，1 = 和没探索一样黑。 */
  private static readonly EXPLORED_DIM = 0.72;
  /** 玩家连续朝向（弧度）。`facing` 只有 8 档，扇形会每 45° 跳一下。 */
  private headingRad = -Math.PI / 2;
  /** 上次擦除时的位置/朝向，用来跳过无意义的整张纹理上传。 */
  private lastCarve = { x: Number.NaN, y: Number.NaN, heading: Number.NaN };
  private cones: Phaser.GameObjects.Graphics | null = null;
  private alertBorder: Phaser.GameObjects.Graphics | null = null;
  /** 2026-12-24：暗幕之下的暖光 / 提灯 / 浮尘（只做表现，不改视野几何）。 */
  private atmosphere: KitchenAtmosphere | null = null;
  /**
   * 探索攻击反馈 / 演出（2026-12-20 邮件 260-A）：公共控制器唯一实例。
   *
   * 目标脚底环、锁定角标、头顶 `◆ 目标名 · 状态` 徽标、出招冲刺/帧条/命中特效都在
   * `ExploreAttackController` 里；本场景只保留目标选择（`findAttackTarget` /
   * `engagementFor`）与结算分支（背袭变身 / 进战斗 / 剧本草堆）。
   */
  private attackFx: ExploreAttackController | null = null;
  /**
   * 躲藏窗口的指路标记（「◆ 躲到屏风后」+ 金圈）。
   *
   * 2026-12-06 邮件 242：原来只有一个贴在躲藏格上的小字，还会被屏幕右缘裁掉一半；
   * 现在标记钉在屏风正面、右对齐收在屏风左边沿，走到哪儿都读得全。
   */
  private hideMarkerText: Phaser.GameObjects.Text | null = null;
  /**
   * 躲进屏风后挡在人物前面的那张「半透明纸面」（2026-12-06 邮件 242 用户验收）。
   *
   * 俯视图里 1×2 的屏风根本遮不住人：玩家明明已经进藏，画面上却像站在空地上。
   * 蹲下 + 降 alpha 还不够——所以在躲藏格上盖一层半透明的绢面（木框 + 纸面），
   * 人是「隔着纸的一道影子」，两人从旁边走过去也看不见他。
   */
  private screenVeil: Phaser.GameObjects.Graphics | null = null;
  private hideMarkerRing: Phaser.GameObjects.Ellipse | null = null;
  private hideMarkerTween: Phaser.Tweens.Tween | null = null;
  /** 门开演出进行中（两人正走进来）：期间禁交互、收底部操作条。 */
  private doorOpening = false;
  /** 两人已经进门：门卫的岗位/视野从这一刻才生效。 */
  /**
   * 第二幕的「看着他们进门」是剧本演出：玩家缩在屏风后不能转身，
   * 视锥够不到门口——不强制可见的话，这段最关键的画面是空的（2026-12-06 实测）。
   */
  private pairForced = false;
  /** 老麦停下等玩家时头顶的「跟上来」，否则玩家不知道队伍为什么不动了。 */
  private pairWaitText: Phaser.GameObjects.Text | null = null;
  private highlightRing: Phaser.GameObjects.Ellipse | null = null;
  /**
   * 追踪标记（2026-12-12 邮件 256 第 2 条）：星标是世界层（`LAYERS.questMarker`），
   * 出屏箭头是屏幕层（`SCREEN_LAYERS.questArrow`、`setScrollFactor(0)`）。
   */
  private questMarkers: QuestMarkers | null = null;
  /**
   * 任务追踪（2026-12-11 邮件 uid=255 第 3 条）。
   *
   * - `questViews`：按当前幕重建的任务快照（文案在 `src/story/ch01-kitchen.ts`，坐标在这里解析）；
   * - `tracking`：纯状态机（`src/story/quests.ts`）——同一时刻只追一条、换幕回主任务、
   *   玩家手动停止不被自动追踪顶回来，全在那边判；
   * - `questPanel`：任务列表/详情模态；打开期间世界暂停（`update()` 早退）。
   */
  private questViews: readonly QuestView[] = [];
  /** 任务视图缓存：同一幕/躲藏态/动态目标位置（1px 量化）下复用，避免每帧重建/查找。 */
  private questViewsKey = '';
  private questViewsCache: readonly QuestView[] = [];
  private tracking: TrackingState = NO_TRACKING;
  private questPanel: QuestPanelHandle | null = null;
  private readonly questSummary = ref('');
  private questFeedback: QuestFeedback | null = null;
  /** 这一刻能不能开任务面板（HUD 用它决定左上角目标区是卡片还是普通文字）。 */
  private readonly questsAvailable = ref(false);
  /** 门被拉开时漏进走廊的那束暖光（表现型，一次性；见 `showDoorLight()`）。 */
  private doorLight: Phaser.GameObjects.Image | null = null;
  /** 门光贴图的 key（场景内生成的 canvas 渐变，不进 bundle；用完即删）。 */
  private static readonly DOOR_LIGHT_KEY = 'kitchen-door-light';
  private card: TitleCard | null = null;
  private cardTimer: Phaser.Time.TimerEvent | null = null;
  private cardDone = false;

  private readonly look = new KitchenLook();
  /**
   * 观察手势的空白侧：旧布局在动作手同侧；单手扇形允许两侧空白（同侧按键组上方也能滑动），
   * 轮盘、按钮、隐藏占位与按键区包围盒仍由 `onScenePointerDown()` 先行隔离，不会带动观察。
   */
  private get lookSide(): 'left' | 'right' | 'both' {
    const controls = controlSettings(this.preview);
    if (controls.layout === 'fan') return 'both';
    return controls.hand;
  }
  private joystick: VirtualJoystick | null = null;
  private keys: MovementKeys | null = null;
  private dialogue: DialoguePlayer | null = null;
  /** 对话立绘：每句按 `src/story/portraits.ts` 换脸；SHUTDOWN 销毁、create 重建。 */
  private portrait: DialoguePortrait | null = null;
  private dialogueOnDone: (() => void) | null = null;
  private readonly history = new DialogueHistory();
  private historyModal: ModalHandle | null = null;
  /** 区域地图：公共 `AreaMapController`（原生屏幕层，打开时暂停世界，和菜单同等待遇）。 */
  private areaMapCtl: AreaMapController | null = null;
  private static readonly MAP_PREVIEW_KEY = 'kitchen-map-preview';
  private static readonly MAP_TILE = 12;
  private failureStreak: FailureStreak | null = null;
  private lastFailReason = '';
  private failCard: ModalHandle | null = null;
  private endCard: ModalHandle | null = null;
  private exitModal: ModalHandle | null = null;
  /** 右上角图标菜单（音量 / 返回标题 / 读档 / 存档）。打开期间暂停对话推进。 */
  private menuModal: ModalHandle | null = null;
  /** 读档进来的存档；null = 普通启动。 */
  private restore: SaveDataV1 | null = null;
  private autoTimer: Phaser.Time.TimerEvent | null = null;
  private historyLineIndex = -1;
  private lastTyped = 0;

  private phase: KitchenPhase = 'intro';
  private previewPhase: KitchenPreviewPhase = 'intro';
  private retryPhase: KitchenCheckpoint = 'explore';
  private retried = false;
  private preview = false;
  private bag!: FieldBag;
  private debug = false;
  private previewSpot: string | null = null;
  /** 预览旋钮：`alert=` 直接设警觉，`chasers=` 让前 N 只怪直接追你。 */
  private previewAlert: number | null = null;
  private previewChasers = 0;
  /** 从慈宁宫南门洞返回 / 读回通关态存档：御膳房处于「已完成、可回走」的自由活动态（邮件 uid=266）。 */
  private postgame = false;
  /** 从检查点恢复时直接跳到哪一幕。 */
  private resumePhase: 'explore' | 'done' | null = null;
  private ended = false;
  private cardVisible = false;
  private tutorial: Spotlight | null = null;
  private lesson: KitchenStep | null = null;
  private readonly missingLessons = new Set<KitchenStep>();
  /** 第一幕末的推门演出已经演过（防重入；不再有任何按格子自动触发的路径）。 */
  private gatePlayed = false;
  private gateOpen = false;
  private hideDeadline = 0;
  private hideCooldownUntil = 0;
  private hidden: string | null = null;
  private haystackReady = false;
  /**
   * 灶台幕的状态机（2026-12-06「先躲后起疑」）：
   * `hide`（等玩家躲进草堆）→ `suspect`（老肯起疑并走过来）。
   * 兜底计时器保证玩家迟迟不躲也进得去，不会软锁。
   */
  private stoveSuspectStarted = false;
  private stoveFallback: Phaser.Time.TimerEvent | null = null;
  /** 第三幕「超到他们前面」累计毫秒（>0.8s 判负）。 */
  private pairOvertakeMs = 0;
  /** 善变换皮用的替身（复用老肯/老麦/御厨/太监/禁军的 cast），世界里的“脸”靠它。 */
  private disguiseBody: PairActor | null = null;
  private disguiseBodyCast: 'ken' | 'mai' | StealthCast | null = null;
  /**
   * 背刺变身（2026-12-11 邮件 uid=255 第 5 条）：**另一套**伪装，别和第四幕的 `disguised` 混。
   *
   * - `disguised`：剧本状态（变成老肯/老麦、60 秒、HUD 徽章、疑心）；
   * - `stealthDisguised`：探索玩法状态（背刺不杀、10 秒、头顶电子屏、敌人看不见你）。
   *
   * 两者共用同一具 `PairActor` 替身（谁最后设置谁生效），但计时/UI/判定互不影响。
   */
  private stealthDisguised = false;
  private stealthRemainingMs = 0;
  private stealthCastKind: StealthCast | null = null;
  /** 伪装电子屏上次绘制的签名；位置/危急档未变时不重建 Graphics 与文本位置。 */
  private stealthBadgeKey = '';
  /** 头顶电子屏：底屏（Graphics）+ 等宽数字（Text），世界坐标跟着玩家。 */
  private stealthBadge: Phaser.GameObjects.Graphics | null = null;
  private stealthClockText: Phaser.GameObjects.Text | null = null;
  private disguised = false;
  private pairAtStove = false;
  private pairWalking = false;
  /** 老麦这一趟要走的拐点，按段推进。 */
  private pairWaypoints: MapPoint[] = [];
  private pairStep = 0;
  private pairWaiting = false;
  /** 回灶台端菜（2026-12-11 邮件 255 第 2 条）：玩家已经在案台边按下 [E] 端起了鸡。 */
  private foodTaken = false;
  /** 第四幕：老麦走向传膳门的逐段路点与停点。 */
  private followPlanSteps: readonly FollowPlanStep[] = [];
  private followStep = 0;
  private followPhase: 'walk' | 'wait' | 'beat' | 'arrival' | 'flight' = 'walk';
  private followStop: FollowStop = 'none';
  /**
   * 疑心值只有一个权威状态：`followSuspicionState`（2026-12-14 A04 补修）。
   *
   * 这里是**只读**视图，不是第二份可写计数。旧实现里另有一个独立的
   * `followSuspicion` 字段：应答超时写它、每帧 `nextFollowSuspicion()` 又用状态回写它，
   * 而状态里的 `suspicion` 还是旧值 —— 于是超时的 +1 在世界恢复的下一帧被归零。
   * 现在「应答」与「走位」都只通过纯函数（`applyFollowAnswer` / `nextFollowSuspicion`）
   * 更新**同一份状态**，谁都不许再赋值一个独立的数。
   */
  private get followSuspicion(): number {
    return this.followSuspicionState.suspicion;
  }
  private answerModal: ModalHandle | null = null;
  private answerTimer: Phaser.Time.TimerEvent | null = null;
  private flightModal: ModalHandle | null = null;
  private flightTimer: Phaser.Time.TimerEvent | null = null;
  /**
   * 限时选项窗的剩余毫秒（A04）：选项层只读这个 ref，写它的只有 `syncChoiceCountdown()`。
   *
   * 数值来自**真正触发超时的那个 `TimerEvent.getRemaining()`**——显示与实际超时同源。
   * 不要在 UI 里另算一条 `windowMs - elapsed`：两条计时线一有偏差，就会出现
   * 「进度条见底却还没超时」或「已经超时进度条还剩一截」。
   */
  private readonly choiceRemainingMs = ref(0);
  private flightAttempt = 0;
  /** 善变剩余毫秒（只在世界推进时扣；对话/选项/演出冻结期间暂停）。 */
  private disguiseRemainingMs = 0;
  /** 伪装期的 HUD 名牌：「老肯」→（得手后）「老麦」。 */
  private disguiseLabel = '老肯';
  /** 已经变成老麦：时限不再判负（出门只剩几秒）。 */
  private transformedIntoMai = false;
  /**
   * 走位疑心的三个计时器（2026-12-11 邮件 255 第 1 条）。
   *
   * 判定唯一真值是 `nextFollowSuspicion()`（`src/story/ch01-kitchen-follow.ts`）；
   * 场景只保存它返回的状态、再喂回去——**不要在这里另写一套 if**。
   * 旧实现里的「贴身跑 +1」已删除：那是正常跟随的操作。
   */
  private followSuspicionState: FollowSuspicionState = FOLLOW_SUSPICION_INITIAL;
  /** 疑心满提前进第五幕：只触发一次。 */
  private followEarlyTriggered = false;
  /** 提前进场后老麦已走到门前，等玩家靠近再弹「看，飞机！」。 */
  private flightPromptPending = false;
  /** 第五幕立绘：老肯原地 soft 换成老麦（下一句老麦开口时消费）。 */
  private softPortraitSwitch: '老麦' | null = null;
  /** 正在播「得手」这一段（用来识别立绘换脸的台词下标，别在别处消费）。 */
  private flightKillPlaying = false;
  /**
   * 选项窗正在「延后一拍打开」。
   *
   * 不延后的话：对话框最后一页按 Enter/Space 收尾 → 同一帧弹出选项 →
   * Compose 的键盘源把**同一次 keydown** 交给刚聚焦的按钮，选项被瞬间点掉
   * （2026-10-31 结束卡被 Space 点掉是同一类坑）。
   */
  private promptPending = false;
  /**
   * 演出锁：只锁**玩家输入**，不冻世界（世界还要跑老麦的走位）。
   *
   * 用于「老麦走过来」这类没有台词的过场：`dialogue` 会连 PairActor 一起冻住，
   * 不能拿来干这个；`hidden` 又会把玩家藏起来。
   */
  private beatLock = false;
  /**
   * 当前可攻击的目标（2026-12-11 邮件 255 第 5 条）。
   *
   * 语义从「背后能偷袭的那只」放宽成「2.2 格内最近的一只」：
   * 到底算背刺变身还是进战斗，由 `resolveEngagement()` 在按下 K 的那一刻判定，
   * 这里只负责选中目标。
   */
  private attackTarget: KitchenEnemy | null = null;
  private heartbeatOn = false;
  private alarm: Phaser.Sound.BaseSound | null = null;
  private expelWarning: Phaser.GameObjects.Text | null = null;
  private sneak = false;
  private running = false;
  /** 摇杆跑步迟滞锁存（A06）：上一帧是否已进入摇杆跑步。 */
  private stickRunning = false;
  /** 本帧摇杆力度分区（仅调试快照 / 验收用）。 */
  private stickZone: StickZone = 'none';
  /** 本帧实际移动速度（px/s），冻结/静止时为 0。 */
  private moveSpeed = 0;
  private visionClock = 0;
  /** 视野 memo：站定且朝向/已探索集合不变时，100ms 的重算直接复用上次结果。 */
  private visionMemoRoom: RoomDef | null = null;
  private visionMemoX = Number.NaN;
  private visionMemoY = Number.NaN;
  private visionMemoHeading = Number.NaN;
  private visionMemoExplored = -1;
  private coneClock = 0;
  private stepDistance = 0;
  private stepFlip = false;
  private visible: ReadonlySet<string> = new Set<string>();
  private explored = new Set<string>();

  private readonly objective = ref<string>(KITCHEN_OBJECTIVES.explore);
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
  private readonly interactLabel = ref('交互');
  private readonly interactAvailable = ref(false);
  /**
   * 底栏攻击键可不可按。
   *
   * 名字是历史遗留（原本只表示「背后能偷袭」）；2026-12-11 邮件 255 第 5 条起语义是
   * **「2.2 格内有可攻击目标」**，具体走背刺还是战斗由 `resolveEngagement()` 判。
   * 键位仍是 K，提示文案统一走 `interactHint('偷袭'|'攻击', BACKSTAB_KEY)`。
   */
  private readonly backstabAvailable = ref(false);
  /**
   * 攻击键文案（含键位）：桌面 `[K] 偷袭` / `[K] 攻击`，触屏只有动作名。
   *
   * 文案与状态都来自 `resolveEngagement()` 的同一个结果，避免「按钮说偷袭、
   * 按下去却进战斗」的分叉（A08）。
   */
  private readonly attackLabel = ref('攻击');
  /** 攻击反馈六态里的可显示五态（伪装期仍由 `disguised` / `stealthDisguised` 隐藏按钮）。 */
  private readonly backstabCue = new AttackOpportunityCue();
  private readonly attackState = ref<AttackFeedbackState>('none');
  /** 背刺变身的 10 秒伪装（HUD 只用来隐藏攻击键，不挂第四幕那个「善变」徽章）。 */
  private readonly stealthDisguisedFlag = ref(false);
  /** 伪装期：底部「偷袭/攻击」按钮隐藏（稿本 §4-1），玩家现在只有「跟住」这一件事。 */
  private readonly disguisedFlag = ref(false);
  /** 伪装 HUD：名牌 + 倒计时徽章。 */
  private readonly disguiseVisible = ref(false);
  private readonly disguiseName = ref('老肯');
  private readonly disguiseClock = ref('1:00');
  private readonly disguiseCritical = ref(false);
  private readonly sneakOn = ref(false);
  private readonly alertText = ref('');
  /** 警觉条（0..100）与分档，给 HUD 上色/呼吸用。 */
  private readonly exposureValue = ref(0);
  private readonly exposureStageValue = ref<ExposureStage>('calm');
  /** 现在能不能开始潜行（贴墙与否）。 */
  private readonly sneakReady = ref(false);
  /** 「贴着墙才能潜行」这类一次性提示。 */
  private readonly sneakHint = ref('');
  /** 被驱逐（HUD 只留「跟小白说话」）。 */
  private readonly expelledFlag = ref(false);
  /** 原生警觉条（屏幕层）：颜色/脉冲状态多，用 Graphics 比 Compose 树更好控。 */
  private alertMeter: Phaser.GameObjects.Graphics | null = null;
  private alertEye: Phaser.GameObjects.Image | null = null;
  /** POST_UPDATE 每帧收敛用：上一帧画出的状态签名，相同则跳过 clear + 重绘。 */
  private alertMeterKey = '';
  private chaseHintsKey = '';
  /** 屏幕外正在追你的怪：边缘小箭头（减少「背后被贴」的莫名感）。 */
  private chaseHints: Phaser.GameObjects.Graphics | null = null;
  /** 上一帧是否有怪在追；用来在「刚甩掉」那一刻给一句提示。 */
  private wasChasing = false;
  private lostNoticeUntil = 0;
  /** 追击曲是否在放（进 chase 切过去，甩掉后切回潜行曲）。 */
  private chaseBgmOn = false;
  /** 追击结束到这个时间点再切回潜行曲（1.2s 迟滞，防止视线一闪一闪时来回切）。 */
  private chaseBgmReleaseAt = 0;
  private readonly cardActive = ref(false);
  /** 本节结束后（结束卡/失败卡）把底部操作条整块收掉，别留一个还能按的按钮。 */
  private readonly runOver = ref(false);
  private dialogueRole: DialogueLine['role'] | null = null;

  constructor() {
    super(SCENE_KEYS.ch01Kitchen);
  }

  private get reduced(): boolean {
    return resolveReducedMotion();
  }

  init(data: unknown): void {
    this.preview = false;
    this.previewChestSeed = 1;
    this.debug = false;
    this.previewPhase = 'intro';
    this.recap = newKitchenRecap();
    this.missingFinalRecap = false;
    this.failureStreak = null;
    this.lastFailReason = '';
    this.retryPhase = 'explore';
    this.retried = false;
    this.previewSpot = null;
    this.previewAlert = null;
    this.previewChasers = 0;
    this.resumePhase = null;
    this.restore = null;
    // init 独有：`resetState()` 不清它（同 retryPayload，见 AGENTS §27）。
    this.postgame = false;
    // 场景实例会被复用：这些「一次运行内有效」的闩必须在每次进入时清零，
    // 否则打完一场回来 `encountering` 永远是 true —— 再遇怪也不触发战斗（2026-11-29 实测）。
    this.encountering = false;
    this.explorePickup = null;
    this.clearedEnemies.clear();
    this.grantedBackstabDrops.clear();
    this.retryPoint = null;
    this.exposure = initialExposure();
    this.gazeGraceUntil = 0;
    this.provoked.clear();
    this.strikePlaying = false;
    this.warping = false;
    this.warp = null;
    // 任务追踪/面板不跨场景实例：上一轮留着的 trackedId 会让新一局开局就亮着一个旧目标。
    this.questViews = [];
    this.questViewsKey = '';
    this.questViewsCache = [];
    this.tracking = NO_TRACKING;
    this.questPanel = null;
    this.actionHidden.value = false;
    this.sneakHintUntil = 0;
    if (isStageLaunchContext(data)) {
      const context: StageLaunchContext = data;
      this.preview = true;
      this.debug = stageBoolParam(context, 'debug', false);
      this.previewChestSeed = context.seed;
      this.previewSpot = stageParam(context, 'spot') ?? null;
      const rawAlert = Number(stageParam(context, 'alert'));
      this.previewAlert = Number.isFinite(rawAlert) ? Math.max(0, Math.min(100, rawAlert)) : null;
      const rawChasers = Number(stageParam(context, 'chasers'));
      this.previewChasers = Number.isFinite(rawChasers) ? Math.max(0, Math.min(8, Math.floor(rawChasers))) : 0;
      const raw = stageParam(context, 'phase');
      this.previewPhase = normalizePreviewPhase(raw);
      if (raw !== undefined && !KITCHEN_PREVIEW_PHASES.includes(raw as KitchenPreviewPhase)) {
        console.warn(`[ch01-kitchen] 未知 phase=${raw}，回退 intro`);
      }
      // 预览不继承正式周目的房间级探索记忆（预览本身也不写盘，离开时再清一次）。
      clearFogMemory(this.room.id);
      return;
    }

    // 从别的场景 enterModule 过来时带的是普通对象：先认 preview 标记，
    // 否则"从预览里的结束卡进第二节"会被当成真实流程、写掉玩家进度。
    if (data !== null && typeof data === 'object' && (data as { preview?: unknown }).preview === true) {
      this.preview = true;
    }
    // 从慈宁宫南门洞「返回御膳房」：进入通关后的回传膳门态（预览另带 preview 标记，不写盘）。
    if (isKitchenReturnPayload(data)) {
      this.postgame = true;
      if (data.preview === true) this.preview = true;
    }
    if (data !== null && typeof data === 'object' && 'resume' in data) {
      const resume = (data as { resume?: unknown }).resume;
      if (resume === 'explore' || resume === 'done') this.resumePhase = resume;
    }

    if (isKitchenRetryData(data)) {
      this.retried = true;
      this.failureStreak = data.failureStreak ?? null;
      this.retryPhase = data.retry ?? 'explore';
      // 通关态下的战斗返场 / 重开：继续留在通关自由活动态（邮件 uid=266 修正）。
      if (data.postgame === true) this.postgame = true;
      // 已清怪：战斗回来带一个 id，失败重开带逗号分隔的一串（背刺变身不清场也说不过去）。
      if (data.cleared) {
        for (const id of data.cleared.split(',')) {
          if (id !== '') this.clearedEnemies.add(id);
        }
      }
      if (data.point) this.retryPoint = data.point;
      // 从战斗打回来仍然是预览会话，别写真实进度。
      if (data.preview === true) this.preview = true;
    }

    // 读档：`{ restore: SaveDataV1 }`（由 `restoreSaveFromScene()` 统一投递）。
    // 存档只写在自由探索，所以恢复目标就是「进入 explore」；位置/BGM 在 create 里落。
    this.restore = readRestorePayload(data);
    // 通关态存档（在御膳房回走时手动存的档）：flags 里的标记把读档落回同一个回传膳门态。
    if (this.restore && isKitchenPostgameFlags(this.restore.flags)) this.postgame = true;
    if (this.restore || this.resumePhase || this.retried) {
      const source = this.restore ?? data;
      const previous = source && typeof source === 'object' && 'kitchenRecap' in source
        ? readKitchenRecap(source.kitchenRecap).kitchenRecap : undefined;
      this.missingFinalRecap = this.resumePhase === 'done' && !previous;
      this.recap = previous ?? newKitchenRecap(true);
    }
    // 读档不复活已经背刺掉的巡逻：`saveToSlot()` 把它们写进 flags['kitchen.cleared']。
    // 通关回传膳门态例外（邮件 uid=266 修正）：返回御膳房时巡逻敌人全部重置刷新，
    // 通关态存档也不写清怪记录——读档同样按正常巡逻配置全员在场，不能变成无敌人。
    const carried = this.postgame ? undefined : this.restore?.flags['kitchen.cleared'];
    if (typeof carried === 'string') {
      for (const id of carried.split(',')) {
        if (id !== '') this.clearedEnemies.add(id);
      }
    }
    // 只有「从头进本节」才清空探索记忆；战斗回来（retried）、读档与通关后从慈宁宫返回（postgame）
    // 都要保留（用户 2026-11-29：探索过的阴影消失状态要扛过一场战斗）。
    if (!this.retried && !this.restore && !this.postgame) clearFogMemory(this.room.id);
    // 读档（2026-12-26 邮件 uid=279）：以存档里的已探索格为准重建房间记忆（清掉旧格与旧遮罩像素）；
    // 旧档没有 `kitchenExplored` 字段时得到空集合 = 未探索。
    if (this.restore) adoptKitchenFogMemory(this.room.id, kitchenExploredFromSave(this.restore));
  }

  override create(): void {
    this.resetState();
    applyCamera(this);
    this.cameras.main.setBackgroundColor('#05060a');
    this.portrait = new DialoguePortrait(this, this.reduced);
    this.cameras.main.setBounds(
      0,
      0,
      CH01_KITCHEN_ROOM.size[0] * CH01_KITCHEN_ROOM.tileSize,
      CH01_KITCHEN_ROOM.size[1] * CH01_KITCHEN_ROOM.tileSize,
    );

    this.createWorld();
    // 读档落点：在玩家创建之后、第一帧 update 之前，避免「先出生再瞬移」的一帧。
    this.applyRestoredPlayer();
    super.create();
    this.reading.bind();
    // 相机跟随玩家滚动；Compose 页面必须钉在屏幕上，否则 HUD 会跟着地图滚走。
    this.page?.setScrollFactor(0);
    this.tutorial = new Spotlight(this);
    audioDirector.attach(this);
    // 场景绑定：潜入戏复用《危机来临》的冷脉冲；进战斗切《刺王杀驾》并从 0 起播。
    bgmManager.enterScene(this);
    // 状态型 cue：存档里那首必须显式补播（场景绑定只知道「御膳房默认放危机曲」）。
    this.applyRestoredBgm();
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.ambience, { volume: 0.22, loop: true });
    this.cameras.main.fadeIn(this.reduced ? 180 : 360, 5, 6, 10);
    this.installInput();

    this.time.delayedCall(180, () => this.startFromPhase());
  }

  override update(time: number, delta: number): void {
    // 每帧把「能不能动」收敛到当前状态：任何分支提前 return 也不会把摇杆留在禁用态。
    this.restoreControl();
    // 环境层跟随主角（提灯 / 浮尘）；不依赖世界是否暂停，暂停时也保持贴住人物。
    this.atmosphere?.update(time, this.player?.position ?? null);
    // 追踪标记也在这里收敛：下面的暂停分支一律提前 return，标记跟着一起收掉。
    this.syncQuestMarkers();
    // 限时选项窗的读数同理：`TimerEvent` 不会因为教程 / 任务面板 / 对话而停，
    // 所以显示也必须在**所有提前 return 之前**每帧收敛，否则那几帧里显示会冻住、
    // 超时却照常触发——那就不是「同源」了。
    this.syncChoiceCountdown();
    // 获得物品卡片：与寝室一样每帧最前面推进，模态/暂停时隐藏并停表；
    // 后面的提前 return 不会留下悬在半空的卡片。
    this.explorePickup?.sync(
      Math.min(50, Math.max(0, delta)),
      this.pickupAvailable(),
      this.page,
    );
    // 引导只在自由探索中出现。世界暂停时也保留战后目光宽限（绝对时间）。
    if (this.tutorial?.active === true) {
      if (this.gazeGraceUntil > time - delta) this.gazeGraceUntil += delta;
      this.player?.sync();
      this.updateXiaobai();
      return;
    }
    // 任务面板是模态：世界整块冻住（对话逐字/巡逻/视锥/计时器都不走），关掉后从原状态继续。
    if (this.questPanel?.open === true) {
      this.player?.sync();
      this.updateXiaobai();
      return;
    }
    const dt = Math.min(50, Math.max(0, delta));
    // 头顶电子屏也每帧收敛一次：下面的暂停分支一律提前 return，倒计时牌不能留在半空。
    this.syncStealthBadge();
    // 菜单打开 = 游戏暂停：对话逐字/巡逻/视锥全部停住，关闭后从原状态继续。
    if (this.menuModal?.open === true || this.mapOpen || this.exitModal?.open === true) {
      this.player?.sync();
      this.updateXiaobai();
      return;
    }
    // 应答 / 「看，飞机！」选项打开：世界冻住，等玩家选或超时。
    if (this.answerModal?.open === true || this.flightModal?.open === true) {
      this.player?.sync();
      this.updateXiaobai();
      return;
    }
    if (this.cardVisible) {
      this.player?.sync();
      this.updateXiaobai();
      return;
    }
    if (this.dialogue) {
      if (this.reading.pressed || this.story.blocked || this.historyModal?.open) return;
      if (this.story.due(dt)) {
        this.advanceDialogue();
        return;
      }
      this.handleDialogueEvents(this.dialogue.tick(dt));
      this.player?.sync();
      this.updateXiaobai();
      return;
    }
    // 偷袭演出：世界冻结一秒（不跑巡逻/输入/同步），让这一段有「慢镜头」的分量。
    if (this.strikePlaying) {
      this.updateXiaobai();
      return;
    }
    // 扭曲转场：世界也冻住，只让屏幕层特效跑。
    if (this.warping) {
      this.updateXiaobai();
      return;
    }
    if (this.phase === 'expelled') {
      this.player?.sync();
      this.updateXiaobai();
      this.updateExpelHint();
      return;
    }
    if (this.ended || this.phase === 'done' || this.phase === 'failed') {
      this.player?.sync();
      this.updateXiaobai();
      return;
    }

    // 善变时限只随世界推进走：上面的对话/选项/菜单/地图/演出分支都已提前 return，
    // 所以这里扣时间天然就是「冻结期间暂停」。
    if (!this.beatLock && !this.promptPending && !this.doorOpening && !this.encountering && this.phase !== 'intro') {
      this.recap.exploreMs += dt;
    }
    this.tickDisguise(dt);
    // 背刺伪装的 10 秒同理：只在世界推进段扣，读台词的时间不算。
    this.tickStealthDisguise(dt);
    if (this.ended) return;
    if (!this.hidden) this.updateMovement(dt);
    this.syncDisguiseBody(dt);
    this.syncStealthBadge();
    this.updateVision(dt);
    this.updatePatrols(dt);
    this.updateCones(dt);
    this.updatePair(dt);
    this.updateReturnToStove();
    this.updateFollow(dt);
    this.updateFlightPromptApproach();
    this.updateNear();
    this.offerLesson();
    this.updateXiaobai();
    if (this.phase === 'hide' && time > this.hideDeadline) {
      // 窗口到点：门照样开、两人照样进来——玩家没躲就是当着门卫的面站在走廊里。
      this.openDoorForPair(() => {
        if (this.hidden) this.beginPairDialogue();
        else this.fail('gate', 'gate');
      });
    }
  }

  protected content(): void {
    buildKitchenHud({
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
      interactLabel: this.interactLabel,
      interactAvailable: this.interactAvailable,
      backstabAvailable: this.backstabAvailable,
      attackLabel: this.attackLabel,
      attackState: this.attackState,
      stealthDisguised: this.stealthDisguisedFlag,
      disguised: this.disguisedFlag,
      disguiseVisible: this.disguiseVisible,
      disguiseName: this.disguiseName,
      disguiseClock: this.disguiseClock,
      disguiseCritical: this.disguiseCritical,
      sneakOn: this.sneakOn,
      sneakReady: this.sneakReady,
      sneakHint: this.sneakHint,
      expelled: this.expelledFlag,
      expelLabel: interactHint('跟小白说话'),
      actionHidden: this.actionHidden,
      alertText: this.alertText,
      cardActive: this.cardActive,
      runOver: this.runOver,
      onMenu: () => {
        audioDirector.playClick();
        this.openMenu();
      },
      // 底部三键的图标：纯白烘焙的基座图标在这里按设计 px 定尺寸并染色（见 `ch01-kitchen-hud.ts`）。
      makeIcon: (key, size, tint) =>
        this.add.image(0, 0, key).setOrigin(0, 0).setDisplaySize(size, size).setTint(tint),
      onQuests: () => {
        audioDirector.playClick();
        this.openQuests();
      },
      questSummary: this.questSummary,
      questsAvailable: this.questsAvailable,
      onMap: () => {
        audioDirector.playClick();
        if (this.mapOpen) this.closeMap();
        else this.openMap();
      },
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
      onInteract: () => {
        audioDirector.playClick();
        this.interact();
      },
      onBackstab: () => {
        audioDirector.playClick();
        this.onBackstab();
      },
      onSneak: () => {
        audioDirector.playClick();
        this.toggleSneak();
      },
    });
  }

  protected override onBack(): boolean {
    if (this.tutorial?.active) return true;
    if (this.mapOpen) {
      this.closeMap();
      return true;
    }
    if (this.ended) return true;
    this.openExitConfirm();
    return true;
  }

  private resetState(): void {
    this.backstabCue.reset();
    this.bag = new FieldBag(this.preview, this.previewChestSeed, this.restore?.run);
    this.look.reset();
    this.phase = 'intro';
    this.ended = false;
    this.cardVisible = false;
    this.cardDone = false;
    // 场景实例复用：推门演出的闩每次进入都复位，重开/读档回来走到门前按 E 仍有反应
    // （首推走 gate、已开门走 gate-repeat，由 `gateOpen` 决定）。
    this.gatePlayed = false;
    this.gateOpen = false;
    this.hideDeadline = 0;
    this.hideCooldownUntil = 0;
    this.hidden = null;
    this.haystackReady = false;
    // 灶台「先躲后起疑」与第三幕超车判定都是「一次进入内有效」的闩。
    this.stoveSuspectStarted = false;
    this.stoveFallback?.remove();
    this.stoveFallback = null;
    this.pairOvertakeMs = 0;
    // 场景实例复用：门开演出/两人已进门/标记 tween 都要在每次进入时归零。
    this.doorOpening = false;
    this.pairForced = false;
    this.hideMarkerTween?.remove();
    this.hideMarkerTween = null;
    this.disguised = false;
    this.pairAtStove = false;
    this.pairWalking = false;
    this.pairWaypoints = [];
    this.pairStep = 0;
    this.pairWaiting = false;
    // 端菜交互是一次性的：场景实例复用，不重置的话重进本节会在 Phase return 之外
    // 认为「鸡已经端走了」。
    this.foodTaken = false;
    this.followPlanSteps = [];
    this.followStep = 0;
    this.followPhase = 'walk';
    this.followStop = 'none';
    this.answerModal = null;
    this.answerTimer?.remove();
    this.answerTimer = null;
    this.flightModal = null;
    this.flightTimer?.remove();
    this.flightTimer = null;
    // 场景实例复用：限时选项窗的倒计时读数也归零，重进本段时不会先闪一帧旧读数。
    this.choiceRemainingMs.value = 0;
    this.promptPending = false;
    this.flightAttempt = 0;
    this.disguiseRemainingMs = 0;
    this.disguiseLabel = '老肯';
    this.transformedIntoMai = false;
    this.followSuspicionState = FOLLOW_SUSPICION_INITIAL;
    this.followEarlyTriggered = false;
    this.flightPromptPending = false;
    this.softPortraitSwitch = null;
    this.flightKillPlaying = false;
    this.promptPending = false;
    this.beatLock = false;
    this.attackTarget = null;
    // A06：摇杆迟滞锁存 / 力度分区 / 实际速度都是「一次进入内有效」的输入态。
    this.stickRunning = false;
    this.stickZone = 'none';
    this.moveSpeed = 0;
    // 背刺伪装的 10 秒与头顶电子屏都是「一次进入内有效」的状态（场景实例复用）。
    this.stealthDisguised = false;
    this.stealthRemainingMs = 0;
    this.stealthCastKind = null;
    this.stealthBadgeKey = '';
    this.stealthBadge = null;
    this.stealthClockText = null;
    this.sneak = false;
    this.running = false;
    this.visionClock = 0;
    this.visionMemoRoom = null;
    this.visionMemoX = Number.NaN;
    this.visionMemoY = Number.NaN;
    this.visionMemoHeading = Number.NaN;
    this.visionMemoExplored = -1;
    this.coneClock = 0;
    // 场景实例复用：不重置会在重进时先按上一局的方向画一帧视锥，
    // 被偷袭判定也会拿旧朝向（2026-12-02 清理时补上）。
    this.headingRad = -Math.PI / 2;
    this.lastCarve = { x: Number.NaN, y: Number.NaN, heading: Number.NaN };
    this.areaMapCtl?.destroy();
    this.areaMapCtl = null;
    this.stepDistance = 0;
    this.stepFlip = false;
    this.visible = new Set<string>();
    // 已探索区域挂在房间级记忆里：战斗换场景回来仍然亮着（用户 2026-11-29 要求）。
    this.explored = fogMemoryFor(this.room.id).tiles;
    this.enemies = [];
    // 背刺兜底掉落（仅入包失败时存在）跟着本次进入一起重置（地面上的东西不跨场景实例；重进时旧的已被 Phaser 销毁）。
    this.groundDrops = [];
    this.encountering = false;
    // 注意：`clearedEnemies` / `retryPoint` 由 `init()` 负责清（它先跑），
    // `create()` 里的 resetState 再清一次会把战斗带回来的遇敌点/已清怪擦掉
    // —— 「战斗后回到御膳房入口」就是这么来的（2026-11-29 实测）。
    this.exposure = initialExposure();
    this.gazeGraceUntil = 0;
    this.provoked.clear();
    this.strikePlaying = false;
    this.warping = false;
    this.warp = null;
    this.actionHidden.value = false;
    this.sneakHintUntil = 0;
    this.expelVeil = null;
    this.expelHint = null;
    this.dialogue = null;
    this.dialogueOnDone = null;
    this.history.clear();
    this.historyLineIndex = -1;
    this.lastTyped = 0;
    this.autoTimer?.remove();
    this.autoTimer = null;
    this.cardTimer?.remove();
    this.cardTimer = null;
    this.view = null;
    this.player = null;
    this.xiaobai = null;
    this.xiaobaiBob = 0;
    this.pairMai = null;
    this.pairKen = null;
    this.fog = null;
    this.cones = null;
    this.alertBorder = null;
    this.attackFx = null;
    this.hideMarkerText = null;
    this.hideMarkerRing = null;
    this.screenVeil = null;
    this.pairWaitText = null;
    this.highlightRing = null;
    this.questMarkers = null;
    this.doorLight = null;
    this.joystick = null;
    this.keys = null;
    this.card = null;
    this.dialogueVisible.value = false;
    this.dialogueSpeaker.value = '';
    this.dialogueTone.value = 'default';
    this.dialogueText.value = '';
    this.dialogueHint.value = '继续';
    this.dialoguePageIndex.value = 0;
    this.dialoguePageCount.value = 1;
    this.interactLabel.value = interactHint('交互');
    this.interactAvailable.value = false;
    this.backstabAvailable.value = false;
    this.attackLabel.value = interactHint(attackVerbFor('none'), BACKSTAB_KEY);
    this.attackState.value = 'none';
    this.stealthDisguisedFlag.value = false;
    this.disguisedFlag.value = false;
    this.disguiseVisible.value = false;
    this.disguiseName.value = '老肯';
    this.disguiseClock.value = '1:00';
    this.disguiseCritical.value = false;
    this.sneakOn.value = false;
    this.alertText.value = '';
    this.exposureValue.value = 0;
    this.exposureStageValue.value = 'calm';
    this.sneakReady.value = false;
    this.sneakHint.value = '';
    this.expelledFlag.value = false;
    this.alertMeter = null;
    this.alertEye = null;
    this.chaseHints = null;
    this.alertMeterKey = '';
    this.chaseHintsKey = '';
    this.wasChasing = false;
    this.lostNoticeUntil = 0;
    this.chaseBgmOn = false;
    this.chaseBgmReleaseAt = 0;
    this.tutorial?.destroy();
    this.tutorial = null;
    this.lesson = null;
    this.missingLessons.clear();
    this.cardActive.value = false;
    this.runOver.value = false;
    this.objective.value = KITCHEN_OBJECTIVES.explore;
  }

  private createWorld(): void {
    this.room = CH01_KITCHEN_ROOM;
    this.view = new Ch01KitchenRoomView(this, this.room, this.debug);
    const run = this.bag.read();
    this.chests = KITCHEN_CHESTS.map(def => {
      const position = tileCenter(this.room, ...def.at);
      const feetY = position.y + this.room.tileSize / 2;
      const opened = chestOpened(run, def.id);
      const view = new ChestView({
        scene: this,
        x: position.x,
        y: feetY,
        depth: characterDepth(feetY, this.room.size[1] * this.room.tileSize),
        opened,
        reduced: this.reduced,
        id: def.id,
      });
      return { def, position, view, opened };
    });
    // 寝室同款「获得物品」表现（2026-12-20 邮件 uid=263）：开箱 / 地面掉落共用一条队列。
    this.explorePickup = getExplorePickup(this, this.reduced);
    const spawnAt: readonly [number, number] = this.resolveSpawnAt();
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
      spawn: { at: spawnAt, facing: 'up' },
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
    // 战斗回来落在遇敌点（不是出生点）；同时把朝向恢复成被打断时的方向。
    if (this.retryPoint) {
      this.player.moveTo(
        { x: this.retryPoint.x, y: this.retryPoint.y },
        facingFromVector(
          Math.cos(this.retryPoint.heading ?? -Math.PI / 2),
          Math.sin(this.retryPoint.heading ?? -Math.PI / 2),
          'up',
        ),
        false,
        0,
      );
      this.headingRad = this.retryPoint.heading ?? -Math.PI / 2;
    }

    const plan = getViewportPlan();
    this.cameras.main.setZoom(plan.scale);
    if (this.player.display) {
      this.cameras.main.startFollow(this.player.display, true, 0.12, 0.12);
    }
    this.cameras.main.setDeadzone(180, 270);
    this.cameras.main.centerOn(this.player.position.x, this.player.position.y);

    this.xiaobai = this.addXiaobai();

    this.cones = this.add.graphics().setDepth(LAYERS.markers + 20);
    this.createFogLayer();
    // 暗幕之下：壁灯/灶火/传膳门/草堆暖光 + 跟随主角的提灯暖光 + 火星浮尘（都在 fog 之下，不会向未探索区漏光）。
    this.atmosphere = new KitchenAtmosphere(this, this.room, this.reduced);
    this.alertBorder = this.add
      .graphics()
      .setDepth(LAYERS.cinematic - 10)
      .setScrollFactor(0);
    // 警觉条是屏幕层：必须压在驱逐黑幕（`letterbox - 10`）之上，否则「满格」那一拍看不见。
    this.alertEye = this.add
      .image(0, 0, CH01_KITCHEN_ASSET_KEYS.ui.eye)
      .setDisplaySize(26, 26)
      .setScrollFactor(0)
      .setDepth(SCREEN_LAYERS.stamp)
      .setVisible(false);
    this.expelWarning = makeSceneText(this, 0, 0, '即将被梦域驱逐', {
      size: 22, color: AVM_THEME.colors.text, depth: SCREEN_LAYERS.stamp + 1,
    }).setScrollFactor(0).setVisible(false);
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncAlerts, this);
    this.alertMeter = this.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(SCREEN_LAYERS.stamp)
      .setVisible(false);
    this.chaseHints = this.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(LAYERS.cinematic - 8);

    this.attackFx = new ExploreAttackController(this, {
      reduced: () => this.reduced,
      // 徽标顶部避让：安全区 + 警觉条胶囊（页眉与状态行之下），与 A08 现状逐字一致。
      topReserve: () => this.mvvm.root.safeAreaInsets.top + ALERT_PLATE_TOP + ALERT_PLATE_HEIGHT + 22,
    });
    /**
     * 背刺变身的头顶电子屏（2026-12-11 邮件 uid=255 第 5 条）。
     *
     * 底屏是原生 Graphics（暗底 + 青色描边 + 外发光），数字用等宽字体单独一层 Text：
     * 不用 Compose —— 它是**世界坐标**、要跟着玩家走，屏幕层挂不住。
     * `prefers-reduced-motion` 只影响颜色/闪烁（本实现本来就不抖），不做位移。
     */
    this.stealthBadge = this.add
      .graphics()
      .setDepth(LAYERS.effects + 8)
      .setVisible(false);
    this.stealthClockText = makeSceneText(this, 0, 0, formatStealthCountdown(STEALTH_DISGUISE_MS), {
      size: 30,
      color: 0x9ffbff,
      depth: LAYERS.effects + 9,
      stroke: 5,
      bold: true,
    })
      .setFontFamily('Menlo, Consolas, "Courier New", monospace')
      .setLetterSpacing(3)
      .setVisible(false);
    this.pairWaitText = makeSceneText(this, 0, 0, '', {
      size: 20,
      color: 0xffd166,
      depth: LAYERS.effects + 1,
      stroke: 4,
    }).setVisible(false);
    this.hideMarkerText = makeSceneText(this, 0, 0, KITCHEN_HIDE_SCREEN_MARKER, {
      size: 24,
      color: GOLD,
      depth: LAYERS.markers + 12,
      stroke: 4,
      bold: true,
    })
      // 右对齐：字往屏风左边沿外面长，不会被屏幕右缘裁掉（邮件 242 实测裁了半句）。
      .setOrigin(1, 0.5)
      .setVisible(false);
    this.hideMarkerRing = this.add
      .ellipse(0, 0, 190, 84, GOLD, 0)
      .setStrokeStyle(3, GOLD, 0.85)
      .setDepth(LAYERS.markers + 10)
      .setVisible(false);
    this.screenVeil = this.add.graphics().setVisible(false);
    this.highlightRing = this.add
      .ellipse(0, 0, 180, 78, GOLD, 0)
      .setStrokeStyle(2, GOLD, 0.75)
      .setDepth(LAYERS.markers + 10)
      .setVisible(false);
    this.questMarkers = new QuestMarkers(this, this.reduced);
    this.questFeedback = new QuestFeedback(this, this.reduced);
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncQuestFeedback, this);

    // 巡逻/站桩敌人按房间的完整巡逻配置生成（`clearedEnemies` 只记本次探索里已背刺/已打赢的）。
    // 通关后回传膳门态（邮件 uid=266 修正）：每次从慈宁宫返回时 `init()` 已清空清怪记录，
    // 所以这里按正常探索态配置把全部巡逻/站桩重新生成（全新警觉/位置）。
    this.enemies = this.room.patrols
      ? this.room.patrols
          .filter((def) => !this.clearedEnemies.has(def.id))
          .map((def) => new KitchenEnemy(this, this.room, def, this.reduced))
      : [];

    this.pairMai = new PairActor(
      this,
      '老麦',
      0xd9844a,
      tileCenter(this.room, 15, 4),
      this.room.size[1] * this.room.tileSize,
      KITCHEN_CAST.oldMai,
    );
    this.pairKen = new PairActor(
      this,
      '老肯',
      0x6f9e86,
      tileCenter(this.room, 16, 4),
      this.room.size[1] * this.room.tileSize,
      KITCHEN_CAST.oldKen,
    );
    this.pairMai.setVisible(false);
    this.pairKen.setVisible(false);

    this.card = new TitleCard(this, { depth: LAYERS.cinematic, screenSpace: true });
    addVignette(this, { alpha: 0.32 });
  }

  private resolveSpawnAt(): readonly [number, number] {
    // 从慈宁宫南门洞回来：落在传膳门内侧（[15,6] 朝下），第一帧就站在门前可再前往慈宁宫。
    // 通关态存档读档时 create() 后面的 applyRestoredPlayer() 会再落到存档位置。
    if (this.postgame) return KITCHEN_FROM_CINING_TILE;
    if (this.previewSpot === 'backstab') return [12, 36];
    if (this.previewSpot === 'kitchen') return [13, 40];
    if (this.previewSpot === 'hay') return [5, 46];
    if (this.previewSpot === 'gate') return [15, 6];
    // 库房站桩太监的正后方：验收「偷袭太监 → 战斗里也是太监」。
    if (this.previewSpot === 'larder') return [10, 10];
    if (this.previewPhase === 'haystack') return [5, 45];
    if (this.previewPhase === 'hide' || this.previewPhase === 'gate') return [15, 6];
    if (this.retryPhase === 'gate') return [15, 6];
    if (this.retryPhase === 'pair') return [18, 6];
    if (this.retryPhase === 'stove') return [13, 40];
    if (this.retryPhase === 'follow') return [15, 7];
    return this.room.spawn.at;
  }

  private beginHidePreview(): void {
    this.phase = 'hide';
    this.openGate();
    // 预览给足时间看双人+门卫站位，不按正式 4 秒窗口失败。
    this.hideDeadline = this.time.now + 20000;
  }

  /** 舞台预览：直接进第四幕起点（玩家在 (15,36)，老麦在灶台 (15,40)）。 */
  private beginFollowPreview(): void {
    this.player?.moveTo(tileCenter(this.room, 15, 36), 'up', false, 0);
    this.pairMai?.setVisible(true);
    this.pairMai?.setPosition(tileCenter(this.room, 15, 40));
    this.pairKen?.setVisible(false);
    this.revealAround(15, 38, 4);
    this.updateVision(120);
    this.startFollow();
  }

  /** 舞台预览：直接进第五幕「你变了」（不重打草堆）。 */
  private beginFlightPreview(): void {
    this.player?.moveTo(tileCenter(this.room, 15, 7), 'down', false, 0);
    this.pairMai?.setVisible(true);
    this.pairMai?.setPosition(tileCenter(this.room, 15, 6));
    this.pairKen?.hideNow();
    this.disguised = true;
    this.disguisedFlag.value = true;
    this.disguiseLabel = '老肯';
    this.disguiseRemainingMs = FOLLOW_DISGUISE_MS;
    this.disguiseVisible.value = true;
    this.syncDisguiseHud();
    this.ensureDisguiseBody('ken');
    this.revealAround(15, 7, 5);
    this.updateVision(120);
    this.startFlightArrival();
  }

  /**
   * 舞台预览 `phase=haystack`：**灶台幕的躲藏段**（2026-12-06 改）。
   *
   * 旧预览直接把人塞进草堆、按钮亮着，验的是「偷袭那一下」；
   * 现在这一幕的前半是「先躲」，预览就从灶台边起步，玩家自己走过去躲。
   */
  private beginHaystackPreview(): void {
    this.phase = 'haystack';
    this.pairAtStove = true;
    this.pairMai?.setVisible(true);
    this.pairMai?.setPosition(tileCenter(this.room, 15, 40));
    this.pairKen?.setVisible(true);
    this.pairKen?.setPosition(tileCenter(this.room, 15, 38));
    this.player?.moveTo(tileCenter(this.room, 12, 42), 'up', false, 0);
    this.revealAround(5, 45, 3);
    this.revealAround(15, 40, 3);
    this.updateVision(200);
    this.updateCones(100);
    this.beginHaystackHide();
  }

  private addXiaobai(): Phaser.GameObjects.Image | null {
    const key = CH01_ASSET_KEYS.characters.xiaobai;
    if (!this.textures.exists(key)) return null;
    const image = this.add
      .image(0, 0, key)
      .setScale(0.36)
      .setDepth(LAYERS.effects + 2)
      .setAlpha(0.9);
    // 漂浮只能 tween「偏移量」，不能 tween image.y：
    // `updateXiaobai()` 每帧都会写 y，直接 tween y 会被每帧覆盖回起点（和 PairActor 抢贴图同一类坑）。
    this.xiaobaiBob = this.reduced ? 3 : 8;
    this.tweens.add({
      targets: this,
      xiaobaiBob: `-=${this.xiaobaiBob}`,
      duration: this.reduced ? 2600 : 1600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    return image;
  }

  private installInput(): void {
    const controls = controlSettings(this.preview);
    this.joystick = new VirtualJoystick(
      this, controls, () => kitchenSlots(controls).width, 96, () => {
        // 按钮（含禁用 / 隐藏攻击占位）的屏幕矩形：扇形下它们贴着轮盘，按下归按钮不归摇杆。
        const slots = kitchenSlots(controls);
        const plan = getViewportPlan();
        const origin = actionBoxOrigin(
          controls, slots.width, slots.height, plan.designWidth, plan.designHeight,
          this.mvvm.root.safeAreaInsets,
        );
        return [slots.sneak, slots.attack, slots.interact].map(slot => ({
          left: origin.left + slot.left,
          top: origin.top + slot.top,
          width: slot.width,
          height: slot.height,
        }));
      },
    );

    const keyboard = this.input.keyboard;
    if (keyboard) {
      this.keys = keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,R') as unknown as MovementKeys;
      keyboard.on('keydown-E', this.onInteractKey, this);
      keyboard.on(`keydown-${BACKSTAB_KEY}`, this.onBackstabKey, this);
      keyboard.on('keydown-SHIFT', this.onSneakKey, this);
      keyboard.on('keydown-SPACE', this.onAdvanceKey, this);
      keyboard.on('keydown-ENTER', this.onAdvanceKey, this);
    }

    this.installDebugHook();
    this.input.once('pointerdown', () => audioDirector.unlock());
    this.input.on('pointerdown', this.onScenePointerDown, this);
    this.input.on('pointermove', this.onLookMove, this);
    this.input.on('pointerup', this.onLookUp, this);
    this.input.on('pointerupoutside', this.onLookUp, this);
    this.input.on('gameout', this.onLookMouseOut, this);
    this.game.events.on(Phaser.Core.Events.BLUR, this.look.reset, this.look);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
  }

  /**
   * DEV 验收后门：`__avmKitchen()` 返回当前探索状态的只读快照。
   *
   * 用来断言「警觉涨到多少 / 有几只在追 / 现在能不能潜行」，不靠截图猜。
   */
  private installDebugHook(): void {
    if (!import.meta.env.DEV) return;
    const hook = Object.assign(() => this.debugSnapshot(), {
      /** 直接设警觉度（截图/验收用；只会被 DEV 后门调用）。 */
      /**
       * 模拟「战斗结束回到御膳房」：用 `scene.restart({retry,point})` 走**同一条**
       * init(读 retry) → create → resetState → createFogLayer 的路径，
       * 用来验证「已探索的阴影不黑回去」而不必真打一场（DEV 后门）。
       */
      simulateBattleReturn: (point?: { x?: number; y?: number }): unknown => {
        const at = point && Number.isFinite(point.x) && Number.isFinite(point.y)
          ? { x: point.x as number, y: point.y as number, heading: this.headingRad }
          : this.player
            ? { x: this.player.position.x, y: this.player.position.y, heading: this.headingRad }
            : undefined;
        this.scene.restart({
          retry: 'explore',
          kitchenRecap: this.recap,
          ...(at ? { point: at } : {}),
          preview: this.preview,
        });
        return null;
      },
      /**
       * 走交互同一条入口（`handleInteractable`）而不必真的站到物件旁边：
       * 用来验收「对话结束后控制权有没有还回来」（2026-11-29 锅盖卡人）。
       */
      interact: (id: string): unknown => {
        this.handleInteractable(id);
        return this.debugSnapshot();
      },
      setExposure: (value: number): unknown => {
        const clamped = Math.max(0, Math.min(100, Number(value) || 0));
        this.exposure = { value: clamped, unseenMs: 0 };
        this.exposureValue.value = clamped;
        this.exposureStageValue.value = exposureStage(this.exposure);
        return this.debugSnapshot();
      },
      /**
       * DEV 验收：把玩家直接落到某一格（不改变任何判定，只省去长距离走位）。
       * 用来稳定复现「背后 / 正面 / 两个目标切换 / 离开范围」四种锁定场景。
       */
      teleport: (col: number, row: number): unknown => {
        if (!this.player) return null;
        const at = tileCenter(this.room, Number(col), Number(row));
        this.player.moveTo(at, this.player.facing, false, 0);
        this.cameras.main.centerOn(at.x, at.y);
        this.updateVision(16);
        this.updateCones(16);
        return this.debugSnapshot();
      },
    });
    (window as unknown as { __avmKitchen?: typeof hook }).__avmKitchen = hook;
  }

  private debugSnapshot(): unknown {
    const player = this.player;
    const controls = controlSettings(this.preview);
    return {
      atmosphere: this.atmosphere?.debug() ?? null,
      preview: this.preview,
      /** 当前操作布局与生效摇杆（单手扇形恒为固定）。 */
      layout: controls.layout,
      hand: controls.hand,
      stickMode: effectiveStick(controls),
      lookSide: this.lookSide,
      exploredCount: this.explored.size,
      /** 已探索格集合（读档往返断言用；与地图面板/暗幕读的是同一份 `this.explored`）。 */
      exploredTiles: [...this.explored].sort(),
      mapOpen: this.mapOpen,
      controlEnabled: this.joystick?.isEnabled ?? null,
      dialogueOpen: this.dialogue !== null,
      cardVisible: this.cardVisible,
      /** 结束卡已经出现（`showDone()` 之后）。 */
      ended: this.ended,
      phase: this.phase,
      /** 通关后回传膳门态（邮件 uid=266）：从慈宁宫南门洞返回 / 读回通关态存档。 */
      postgame: this.postgame,
      /** 顶部目标行文案（断言「目标改成了端菜动作」）。 */
      objective: this.objective.value,
      exposure: this.exposure.value,
      exposureStage: this.exposureStageValue.value,
      grace: Math.max(0, Math.round(this.gazeGraceUntil - this.time.now)),
      sneaking: this.sneak,
      /** 这一帧是否进入跑步暴露（A02：R / 摇杆幅度 / 潜行优先级）。 */
      running: this.running,
      /** A06：摇杆原始向量、力度分区、迟滞锁存与实际速度（验收不靠截图猜）。 */
      stick: this.joystick
        ? {
            x: Math.round(this.joystick.vector.x * 1000) / 1000,
            y: Math.round(this.joystick.vector.y * 1000) / 1000,
            magnitude:
              Math.round(Math.hypot(this.joystick.vector.x, this.joystick.vector.y) * 1000) / 1000,
          }
        : null,
      stickZone: this.stickZone,
      stickRunning: this.stickRunning,
      moveSpeed: Math.round(this.moveSpeed * 10) / 10,
      crouching: player?.isCrouching ?? false,
      xiaobaiBob: Math.round(this.xiaobaiBob * 10) / 10,
      nearCover: player ? canStartSneak(this.room, player.position) : false,
      hidden: this.hidden,
      haystackReady: this.haystackReady,
      disguised: this.disguised,
      /** 背刺变身的 10 秒伪装（与第四幕 `disguised` 是两套，见字段注释）。 */
      stealthDisguised: this.stealthDisguised,
      /** 底部攻击槽当前形态（邮件 265）：attack / restore / hidden。 */
      attackSlot: attackSlotMode({ backstabDisguise: this.stealthDisguised, scriptDisguise: this.disguised }),
      stealthRemainingMs: Math.round(this.stealthRemainingMs),
      stealthClock: formatStealthCountdown(this.stealthRemainingMs),
      stealthCast: this.stealthCastKind,
      /** 攻击键当前文案与目标（验收「? 攻击 / ! 攻击」用）。 */
      attackLabel: this.attackLabel.value,
      attackTarget: this.attackTarget?.def.id ?? null,
      attackTargetName:
        this.attackTarget?.displayName ?? (this.haystackReady ? (this.pairKen?.name ?? null) : null),
      /** A08 六态里的可显示五态（none/attack/backstab/suspicious/chase）。 */
      attackState: this.attackState.value,
      /** 头顶徽标的实际文字（世界层只应出现「◆ 目标 · 状态」，不应有 [K] 动作）。 */
      attackBadgeText: this.attackFx?.snapshot.badgeText ?? '',
      attackRingVisible: this.attackFx?.snapshot.ringVisible === true,
      /** A08 动效验收：减弱动效下徽标不放大、脚底环不呼吸。 */
      reducedMotion: this.reduced,
      attackBadgeScale: this.attackFx?.snapshot.badgeScale ?? null,
      attackRingAlpha: this.attackFx?.snapshot.ringAlpha ?? null,
      /** 攻击键可不可按（背刺变身期/第四幕伪装期都必须是 false）。 */
      backstabAvailable: this.backstabAvailable.value,
      /** 第四幕那个「善变」徽章（背刺变身不挂它，只有头顶电子屏）。 */
      disguiseVisible: this.disguiseVisible.value,
      /** 当前是不是「追踪剧情」幕（这些幕被发现是判负，不是进战斗）。 */
      tracking: this.isTrackingAct,
      /** 回灶台端菜：玩家是否已经按 [E] 端起那盘鸡（2026-12-11 邮件 255 第 2 条）。 */
      foodTaken: this.foodTaken,
      /** 善变 HUD：名牌 + 剩余毫秒（断言 60 秒从哪一刻起算）。 */
      disguiseName: this.disguiseLabel,
      disguiseRemainingMs: Math.round(this.disguiseRemainingMs),
      disguiseClock: this.disguiseClock.value,
      followSuspicion: this.followSuspicion,
      /** 疑心计时的三个累加器（断言「正常跟随不涨」时看它们有没有在走）。 */
      followLostMs: Math.round(this.followSuspicionState.lostMs),
      followAheadMs: Math.round(this.followSuspicionState.aheadMs),
      followStep: this.followStep,
      followStop: this.followStop,
      followPhase: this.followPhase,
      flightAttempt: this.flightAttempt,
      /** 疑心满提前进场只触发一次：验收要断言「没走这条分支」。 */
      followEarlyTriggered: this.followEarlyTriggered,
      /** 底部交互按钮此刻的文案（案台边应是「端起黄金脆皮鸡」）。 */
      interactLabel: this.interactLabel.value,
      /** 当前是否有可交互目标（底部交互键亮不亮；邮件 uid=266 验收「前往慈宁宫」用）。 */
      interactAvailable: this.interactAvailable.value,
      /** 端菜金标是否挂在案台上（世界层，不在 Compose 里）。 */
      fetchMarkerVisible: this.hideMarkerText?.visible === true,
      answerOpen: this.answerModal?.open === true,
      flightOpen: this.flightModal?.open === true,
      encountering: this.encountering,
      player: player ? { x: player.position.x, y: player.position.y, facing: player.facing } : null,
      pairMai: this.pairMai ? { x: this.pairMai.position.x, y: this.pairMai.position.y } : null,
      pairKen: this.pairKen ? { x: this.pairKen.position.x, y: this.pairKen.position.y } : null,
      disguiseBody: this.disguiseBody
        ? { cast: this.disguiseBodyCast, x: this.disguiseBody.position.x, y: this.disguiseBody.position.y }
        : null,
      /** 任务追踪（邮件 255 第 3 条）：任务表 / 追踪状态 / 面板状态，验收不靠截图猜。 */
      quests: this.questViews.map((quest) => ({
        id: quest.id,
        title: quest.title,
        status: quest.status,
        trackable: quest.targetLabel !== null,
        target: quest.target ? { x: Math.round(quest.target.x), y: Math.round(quest.target.y) } : null,
      })),
      trackedId: this.tracking.trackedId,
      trackedManual: this.tracking.manual,
      trackedTarget: trackedQuest(this.questViews, this.tracking.trackedId)?.target ?? null,
      questPanelOpen: this.questPanel?.open === true,
      kitchenRecap: { ...this.recap },
      lastFailReason: this.lastFailReason,
      failureCount: this.failureStreak?.count ?? 0,
      /** 当前强引导目标；不预排尚不可操作的步骤。 */
      tutorialOpen: this.tutorial?.active === true,
      tutorialId: this.lesson,
      questPanelView: this.questPanel?.view ?? null,
      questPanelSelected: this.questPanel?.selectedId ?? null,
      questsAvailable: this.questsAvailable.value,
      /**
       * 追踪标记（邮件 256 第 2 条）：`mode` = target（屏内星标）/ edge（屏外箭头）/ hidden；
       * `star` 是世界坐标，`arrow` 是屏幕坐标 + 朝向，验收两态不靠截图猜。
       */
      questMarker: this.questMarkers?.state ?? null,
      questMarkerHidden: this.questMarkers?.hiddenReason ?? null,
      /** 当前对话页原文（断言新台词真的上屏，不用 OCR）。 */
      dialogueText: this.dialogue?.pageText ?? '',
      dialogueLine: this.dialogue?.state.lineIndex ?? -1,
      /** 当前说话人（上屏的名字，旁白为空）——断言「这句是谁说的」不用 OCR。 */
      dialogueSpeaker: this.dialogueSpeaker.value,
      /** 打字完成是「继续」、还在逐字是「补全」（截图脚本靠它等这一页打完）。 */
      dialogueHint: this.dialogueHint.value,
      beatLock: this.beatLock,
      enemies: this.enemies.map((enemy) => ({
        id: enemy.def.id,
        label: enemy.def.label ?? '',
        phase: enemy.phase,
        alert: enemy.alertValue,
        frame: enemy.spriteFrame,
        x: enemy.position.x,
        y: enemy.position.y,
      })),
      chasers: this.enemies.filter((enemy) => enemy.phase === 'chase').map((enemy) => enemy.def.id),
      cleared: [...this.clearedEnemies],
      /** 背刺兜底掉落（仅 `bag.collect()` 失败时存在）：数量 / 最近一条 / 当前是否够得着。只读快照。 */
      chests: this.chests.map(({ def, opened, view }) => ({ ...def, opened, visible: view.image.visible })),
      nearestChestId: this.findNearChest()?.def.id ?? null,
      inventory: this.bag.read().inventory,
      /** 已直接发放背刺掉落的怪 id（只读，验收幂等用）。 */
      grantedDrops: [...this.grantedBackstabDrops],
      /** 底部一行临时提示（`已获得 …` / 失败提示；只读，验收用）。 */
      note: this.sneakHint.value,
      groundDropCount: this.groundDrops.length,
      groundDrops: this.groundDrops.map((drop) => ({
        id: drop.id,
        x: Math.round(drop.position.x),
        y: Math.round(drop.position.y),
        text: dropSummaryText(drop.drops),
      })),
      nearestGroundDropId: this.findNearGroundDrop()?.id ?? null,
      /** 零钱 / 识能碎屑（兑换前后对比；预览读的是本次场景样本，不写盘）。 */
      money: this.bag.read().money,
      chips: this.bag.read().inventory['chip'] ?? 0,
    };
  }

  private startFromPhase(): void {
    // 从慈宁宫返回 / 读回通关态存档 / 通关态战斗返场：先于 preview / restore 的普通分支，
    // 统一走通关自由活动（不重播剧情/教学/任务、不写 kitchen.explore）。
    if (this.postgame) {
      if (this.retried) {
        // 通关态里的战斗返场：`init()` 已按 data.cleared 留住刚打赢的那只，`createWorld()`
        // 已把人落在遇敌点；这里只清警觉/给返场宽限，再进通关自由活动。
        this.exposure = initialExposure();
        this.exposureValue.value = 0;
        this.exposureStageValue.value = 'calm';
        this.revealAround(
          Math.floor(this.player!.position.x / this.room.tileSize),
          Math.floor(this.player!.position.y / this.room.tileSize),
          2,
        );
        this.beginPostgame();
        return;
      }
      this.beginPostgame();
      return;
    }
    if (this.restore) {
      this.startFromRestore();
      return;
    }
    if (this.preview) {
      if (this.previewPhase === 'explore') {
        this.beginExplore();
        this.applyPreviewKnobs();
        return;
      }
      if (this.previewPhase === 'gate') {
        this.beginGate();
        return;
      }
      if (this.previewPhase === 'hide') {
        this.beginHidePreview();
        return;
      }
      if (this.previewPhase === 'haystack') {
        this.beginHaystackPreview();
        return;
      }
      if (this.previewPhase === 'follow') {
        this.beginFollowPreview();
        return;
      }
      if (this.previewPhase === 'flight') {
        this.beginFlightPreview();
        return;
      }
      if (this.previewPhase === 'expelled') {
        this.beginExpelPreview();
        return;
      }
      if (this.previewPhase === 'done') {
        this.showDone();
        return;
      }
      if (this.previewPhase === 'fail') {
        this.fail('preview', 'explore');
        return;
      }
    }
    if (this.retried && this.retryPhase === 'pair') {
      this.beginPairRetry();
      return;
    }
    if (this.retried && this.retryPhase === 'stove') {
      this.beginStoveRetry();
      return;
    }
    if (this.retried && this.retryPhase === 'follow') {
      this.beginFollowRetry();
      return;
    }
    if (this.retried) {
      // 战斗回来：别再被刚打过的怪立刻二次贴上。
      this.gazeGraceUntil = this.time.now + REENTRY_GRACE_MS;
      this.exposure = initialExposure();
      this.exposureValue.value = 0;
      this.revealAround(
        Math.floor(this.player!.position.x / this.room.tileSize),
        Math.floor(this.player!.position.y / this.room.tileSize),
        2,
      );
      this.beginExplore();
      return;
    }
    // 从标题「继续游戏」回来：跳过开场卡直接进对应幕。
    if (this.resumePhase === 'explore') {
      this.revealAround(6, 55, 2);
      this.beginExplore();
      return;
    }
    if (this.resumePhase === 'done') {
      this.revealAround(22, 26, 3);
      this.showDone();
      return;
    }
    this.beginIntro();
  }

  private beginIntro(): void {
    this.phase = 'intro';
    this.objective.value = KITCHEN_OBJECTIVES.explore;
    this.cardVisible = true;
    this.cardActive.value = true;
    this.joystick?.setEnabled(false);
    this.card?.show(KITCHEN_CHAPTER_CARD);
    this.cardTimer?.remove();
    this.cardTimer = this.time.delayedCall(this.reduced ? 1200 : 2100, () => this.finishCard());
  }

  private finishCard(): void {
    if (this.cardDone) return;
    this.cardDone = true;
    this.cardTimer?.remove();
    this.cardTimer = null;
    this.cardVisible = false;
    this.cardActive.value = false;
    this.card?.hide();
    if (this.phase === 'intro' && !this.dialogue) {
      this.startDialogue(KITCHEN_NODES.intro.lines, () => this.beginExplore());
    }
  }

  private beginExplore(): void {
    this.phase = 'explore';
    // 第二节正式开始：点亮「继续游戏」。预览模式不写盘（saveProgress 内部已挡）。
    saveProgress('kitchen.explore', { preview: this.preview, kitchenRecap: this.recap });
    this.objective.value = KITCHEN_OBJECTIVES.explore;
    this.joystick?.setEnabled(true);
  }

  /**
   * 通关后的「回传膳门」自由活动态（邮件 uid=266：慈宁宫南门洞返回御膳房）。
   *
   * - `phase = 'explore'`：可走动、可开剩余宝箱、可存档、可看地图/菜单；
   * - **巡逻/站桩敌人照常在场**（2026-12-20 用户修正：返回后敌人刷新，潜行/躲藏/偷袭/追击进战全部恢复）；
   * - 已走过的剧情、对白、教学、任务引导不再出现（`postgame` 闸门只管这些）；
   * - 返场宽限：`gazeGraceUntil = now + REENTRY_GRACE_MS`（与战斗返场同一套 2.5s 不涨警觉），
   *   起点 [15,6] 离任何巡逻/站桩初始位置都超过视距，落地不会被立刻追进战斗；
   * - 传膳门已开（`gateOpen/gatePlayed`），在门前按交互改为「前往慈宁宫」再回去；
   * - **不调用 `saveProgress()`**：故事检查点仍是慈宁宫（`cining.explore`），不能回退成 `kitchen.explore`；
   *   预览模式同一条路，且不写存档/进度。
   */
  private beginPostgame(): void {
    this.phase = 'explore';
    this.ended = false;
    this.cardVisible = false;
    this.gateOpen = true;
    this.gatePlayed = true;
    this.objective.value = KITCHEN_OBJECTIVES.postgame;
    this.joystick?.setEnabled(true);
    // 返场宽限：与战斗返回同一套（REENTRY_GRACE_MS 内 `stepExposure` 的 seenBy 按 0 算，不涨警觉）。
    this.gazeGraceUntil = this.time.now + REENTRY_GRACE_MS;
    this.exposure = initialExposure();
    this.exposureValue.value = 0;
    this.exposureStageValue.value = 'calm';
    const kept = (this.restore !== null || this.retried) && this.player !== null;
    if (kept) {
      // 读回通关态存档 / 战斗返场：位置已由 applyRestoredPlayer() / retryPoint 落好，只照亮周围。
      const tile = worldToTile(this.room, this.player!.position);
      if (tile) this.revealAround(tile.col, tile.row, 2);
      this.headingRad = facingToRadians(this.player!.facing);
    } else {
      this.revealAround(KITCHEN_FROM_CINING_TILE[0], KITCHEN_FROM_CINING_TILE[1], 3);
      this.player?.moveTo(
        tileCenter(this.room, KITCHEN_FROM_CINING_TILE[0], KITCHEN_FROM_CINING_TILE[1]),
        KITCHEN_FROM_CINING_FACING,
        false,
        0,
      );
      this.headingRad = facingToRadians(KITCHEN_FROM_CINING_FACING);
      this.cameras.main.centerOn(this.player?.position.x ?? 0, this.player?.position.y ?? 0);
    }
    this.updateVision(200);
    this.updateCones(100);
    this.updateNear();
  }

  /** 通关态在传膳门按交互：带着周目回到慈宁宫（预览带 preview 标记，不写盘）。 */
  private returnToCining(): void {
    if (this.warping || this.strikePlaying || this.encountering) return;
    this.warping = true;
    const payload = this.preview ? { resume: 'explore', preview: true } : { resume: 'explore' };
    void enterModule(this, 'ch01Cining', payload).catch((error: unknown) => {
      console.warn('[ch01-kitchen] 返回慈宁宫失败', error);
      this.warping = false;
      this.restoreControl();
    });
  }

  /** 预览旋钮：警觉值 + 直接让前 N 只怪追你（验收追击/召唤/驱逐用）。 */
  private applyPreviewKnobs(): void {
    if (this.previewAlert !== null) {
      this.exposure = { value: this.previewAlert, unseenMs: 0 };
      this.exposureValue.value = this.previewAlert;
      this.exposureStageValue.value = exposureStage(this.exposure);
    }
    if (this.previewChasers > 0 && this.player) {
      for (const enemy of this.enemies.slice(0, this.previewChasers)) {
        enemy.unit.provoke(this.player.position);
      }
    }
  }

  /**
   * 第一幕收尾 · 传膳门。
   *
   * **唯一入口是玩家主动交互**（2026-12-06 邮件 243）：走到门前（交互点 `gate` 在 (15,5)、
   * 半径 195）出现 `[E] 查看传膳门`，按下才走这里；已经把门推过的再按走 `gate-repeat`。
   * 按玩家所在格自动开演的那条路径（`updateTriggers()`：命中 `triggers.gate.rect` 就进这里）
   * 已经整段删掉——用户原话
   * 「无论从哪个方向靠近门都会自动闪过去。不要这样，应该玩家主动操控和门交互才触发。」
   *
   * 邮件 242 的两条要求仍然保留：先把他**落到门前格** (15,4)、把门从暗幕里照亮，再开台词
   * ——这样无论从哪个方向按的 E，推门那句都不会在离门两三格的地方播。
   */
  private beginGate(): void {
    if (this.gatePlayed) return;
    this.gatePlayed = true;
    this.phase = 'gate';
    this.objective.value = KITCHEN_OBJECTIVES.gate;
    this.joystick?.setEnabled(false);
    this.walkToDoor();
    // 门在暗幕里：不先挖掉，玩家推到的是「一堵看不见的黑墙」。
    this.revealAround(15, 3, 4);
    this.updateVision(120);
    this.startDialogue(KITCHEN_NODES.gate.lines, () => this.openGate());
  }

  /**
   * 把玩家落到传膳门前那一格。
   *
   * 交互点半径 195（约两格），所以玩家可能在 (15,6) 就按了 E——那一下离门还差一格，
   * 推门台词就会在「离门一格」的地方播。这里统一补上落位（已经在门前就不动）。
   */
  private walkToDoor(): void {
    const player = this.player;
    if (!player) return;
    const at = tileCenter(this.room, 15, 4);
    if (Math.hypot(player.position.x - at.x, player.position.y - at.y) < 6) return;
    player.moveTo(at, 'up', false, 0);
    this.headingRad = -Math.PI / 2;
  }

  /**
   * 门闩响 → 躲藏窗口开始。
   *
   * 2026-12-06 邮件 242：**两人这时还在门外**。旧写法门一开就把老麦老肯摆到门口，
   * 玩家必须当着两个活人的面横穿走廊去屏风后（「也太离谱了」）。
   * 现在只给「门外有人」的声音与光：屏风打上金标，玩家躲进去之后 `openDoorForPair()`
   * 才让门真的开、两人才进来。
   */
  private openGate(): void {
    this.gateOpen = true;
    this.phase = 'hide';
    this.objective.value = KITCHEN_OBJECTIVES.hide;
    this.hideDeadline = this.time.now + HIDE_DEADLINE_MS;
    this.doorOpening = false;
    this.pairMai?.hideNow();
    this.pairKen?.hideNow();
    // 玩家从下面摸上来，屏风那一片还在黑幕里；不先照亮，窗口里根本没东西可躲。
    this.revealAround(18, 6, 3);
    this.updateVision(1000);
    this.syncHideMarker();
    this.joystick?.setEnabled(true);
    this.cameras.main.flash(this.reduced ? 80 : 160, 40, 32, 24);
    // 门闩在外头被人拨了一下：这一声就是「他们到了」的倒计时起手。
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.latch, { volume: 0.5 });
    audioDirector.playSfxAt(CH01_ASSET_KEYS.audio.chapterChime, { volume: 0.3, rate: 0.8 });
  }

  /**
   * 门开 + 两人进场的小演出（约 1 秒，没有台词）。
   *
   * 只在「玩家已经躲进屏风」（或者窗口到点失败）时调用：门被从外面拉开、门卫先进来、
   * 老麦老肯跟着进来，贴着屏风另一侧往南走两步——玩家这时候在屏风后面看着，
   * 不存在「当着两个人的面横穿走廊」。
   */
  private openDoorForPair(then: () => void): void {
    if (this.doorOpening || this.ended) return;
    this.doorOpening = true;
    this.pairForced = true;
    this.syncHideMarker();
    this.joystick?.setEnabled(false);
    this.revealAround(15, 5, 3);
    this.updateVision(120);
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.door, { volume: 0.5 });
    this.cameras.main.flash(this.reduced ? 60 : 140, 40, 32, 24);
    this.showDoorLight();
    this.pairMai?.setPosition(tileCenter(this.room, 15, 4));
    this.pairKen?.setPosition(tileCenter(this.room, 16, 4));
    this.pairMai?.setVisible(true);
    this.pairKen?.setVisible(true);
    this.pairMai?.updateAnimation(0);
    this.pairKen?.updateAnimation(0);
    const arrive = (): void => {
      if (!this.doorOpening || this.ended) return;
      this.doorOpening = false;
      then();
    };
    this.pairMai?.walk([tileCenter(this.room, 15, 7)], PAIR_SPEED, arrive);
    this.pairKen?.walk([tileCenter(this.room, 16, 7)], PAIR_SPEED);
  }

  /**
   * 传膳门被拉开的那一下：从门缝里斜斜漏进来的一束暖光。
   *
   * 2026-12-09 邮件 254 第 2 条要加一句「门口，一个身披铠甲的守卫站在那里」。
   * 门卫**不出场**（AGENTS §45 / 邮件 244），画面上必须自己说清「门外有人、门真的开过」：
   * 第一句旁白本来就写着「一线光扫过走廊」，这里把那一线光画出来。只有光、没有人形，
   * 守卫仍然只以「门外的声音 + 门底缝的红光 + 这束光」存在。
   *
   * 2026-12-12 美化（WP4）：原来是一块**平涂**的梯形（整块 alpha 0.2，像一张半透明贴纸）。
   * 现在是一张场景内生成的 canvas 渐变（`DOOR_LIGHT_KEY`，不进 bundle）：
   * 门口最亮、往走廊里收到 0，两侧再羽化——才像「光」而不是「色块」。ADD 混合，不遮地面纹理。
   *
   * `prefers-reduced-motion`：不做淡出，亮 320ms 直接撤（不推拉、不呼吸）。
   */
  private showDoorLight(): void {
    this.doorLight?.destroy();
    const mouth = tileCenter(this.room, 15, 4);
    const halfBottom = this.room.tileSize * DOOR_LIGHT_HALF_BOTTOM_TILES;
    const top = mouth.y - this.room.tileSize;
    const key = this.ensureDoorLightTexture();
    const light = this.add
      .image(mouth.x - halfBottom, top, key)
      .setOrigin(0, 0)
      .setDepth(LAYERS.props + 6)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.doorLight = light;
    const clear = (): void => {
      if (this.doorLight === light) this.doorLight = null;
      light.destroy();
      if (this.textures.exists(Ch01KitchenScene.DOOR_LIGHT_KEY)) {
        this.textures.remove(Ch01KitchenScene.DOOR_LIGHT_KEY);
      }
    };
    if (this.reduced) {
      this.time.delayedCall(320, clear);
      return;
    }
    this.tweens.add({
      targets: light,
      alpha: 0,
      duration: 900,
      ease: 'Sine.easeOut',
      onComplete: clear,
    });
  }

  /**
   * 门光贴图：按当前房间尺寸画一张梯形光束（纵向由亮到暗 + 两侧羽化）。
   *
   * 只在 `showDoorLight()` 那一拍存在，用完即删（见 `clear()`）；SHUTDOWN 还有一道兜底。
   */
  private ensureDoorLightTexture(): string {
    const key = Ch01KitchenScene.DOOR_LIGHT_KEY;
    if (this.textures.exists(key)) return key;
    const tile = this.room.tileSize;
    const halfTop = tile * DOOR_LIGHT_HALF_TOP_TILES;
    const halfBottom = tile * DOOR_LIGHT_HALF_BOTTOM_TILES;
    const width = Math.ceil(halfBottom * 2);
    const height = Math.ceil(tile * DOOR_LIGHT_LENGTH_TILES);
    const canvas = this.textures.createCanvas(key, width, height);
    if (!canvas) return key;
    const ctx = canvas.getContext();
    ctx.clearRect(0, 0, width, height);
    const beam = ctx.createLinearGradient(0, 0, 0, height);
    for (const [stop, alpha] of DOOR_LIGHT_STOPS) {
      beam.addColorStop(stop, rgbaColor(DOOR_LIGHT_COLOR, alpha));
    }
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(width / 2 - halfTop, 0);
    ctx.lineTo(width / 2 + halfTop, 0);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();
    // 两侧羽化：只留中间一段不透明，左右边缘收到 0（destination-in 只看 alpha）。
    ctx.globalCompositeOperation = 'destination-in';
    const side = ctx.createLinearGradient(0, 0, width, 0);
    for (const [stop, alpha] of DOOR_LIGHT_SIDE_STOPS) {
      side.addColorStop(stop, `rgba(0,0,0,${alpha})`);
    }
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    canvas.refresh();
    return key;
  }

  /**
   * 进战斗。
   *
   * 三个入口共用一个出口（2026-11-29 需求 + 2026-12-11 邮件 255 第 5 条）：
   * - 被怪贴上：怪的数量 = 同时追你的怪 × 2（场上最多 4，其余援军），**敌方先手**；
   * - 玩家对「?」/正面主动攻击：1 只，**我方先手**（`initiative:'party'`）；
   * - 玩家对「!」追击中的怪主动攻击：1 只，正常跑条（`initiative:null`）。
   * 背刺成功**不进这里**：它在 `onAttack()` 里走 stealth 分支（变身，不战斗、不给经验）。
   *
   * 所有入口都先播「梦域扭曲」转场再切场景（用户要求：偷袭/被追上都有这个特效）。
   * `point` 是遇敌点：打完回来落这里，不再被扔回柴房出生点。
   */
  private beginEncounter(options: {
    readonly clearedId?: string;
    readonly chasers: number;
    readonly kinds?: readonly KitchenEnemyKind[];
    readonly initiative?: 'party' | 'enemy' | null;
    /**
     * 这次战斗是不是「被追击进入」的（2026-12-12 邮件 uid=257）。
     *
     * 只有两条路是 `true`：被追到（`enemy.caught`）与主动打「!」的怪
     * （`resolveEngagement().reason === 'chase'`）。「?」态与正面主动攻击是 `false`。
     * 战斗场景据此选战斗曲，**不要在战斗场景里再猜一次**。
     */
    readonly chase?: boolean;
    /** 主动攻击已经有自己的演出，略过被抓的反应时间。 */
    readonly skipCatchDelay?: boolean;
  }): void {
    if (this.ended || this.encountering || this.warping) return;
    this.encountering = true;
    this.actionHidden.value = true;
    this.joystick?.setEnabled(false);
    this.interactAvailable.value = false;
    audioDirector.stopLoop(CH01_KITCHEN_ASSET_KEYS.audio.heartbeat);
    this.heartbeatOn = false;
    const payload = this.buildBattlePayload(options);
    if (options.skipCatchDelay !== true) {
      // 保留原反应窗口，发现时已响过警报。
      this.time.delayedCall(this.reduced ? 60 : 220, () => this.enterBattleWithWarp(payload));
      return;
    }
    this.enterBattleWithWarp(payload);
  }

  private buildBattlePayload(options: {
    readonly clearedId?: string;
    readonly chasers: number;
    readonly kinds?: readonly KitchenEnemyKind[];
    readonly initiative?: 'party' | 'enemy' | null;
    readonly chase?: boolean;
  }): Record<string, unknown> {
    const point = this.player
      ? { x: this.player.position.x, y: this.player.position.y, heading: this.headingRad }
      : undefined;
    return {
      encounterId: CH01_KITCHEN_BATTLE_ID,
      encounter: {
        chasers: Math.max(1, Math.floor(options.chasers)),
        ...(options.kinds && options.kinds.length > 0 ? { kinds: options.kinds } : {}),
        ...(options.initiative ? { initiative: options.initiative } : {}),
        ...(options.chase ? { chase: true } : {}),
      },
      returnTo: 'kitchen',
      kitchenRecap: this.recap,
      // 一律回「自由探索」：战斗回来必须落遇敌点。旧实现传 'gate' 会让打完一场
      // 就重播一遍门开/躲屏风（9s 窗口），玩家被卡在一段已经演过的过场里。
      resumeAt: 'explore',
      ...(options.clearedId ? { clearedEnemyId: options.clearedId } : {}),
      ...(point ? { point } : {}),
      preview: this.preview,
      // 通关后回传膳门态（邮件 uid=266 修正）：
      // - `postgame` 随战斗往返带回御膳房，回来仍留在通关自由活动态（不重播剧情/任务、不写 kitchen.explore）；
      // - 预览里的通关态战斗允许「回御膳房」（与正式一致，便于验收返场自洽）。
      ...(this.postgame ? { postgame: true, ...(this.preview ? { allowReturn: true } : {}) } : {}),
    };
  }

  /**
   * 梦域扭曲 → 切战斗场景。
   *
   * 扭曲期间隐藏 Compose 页面（否则 HUD 会跟着相机一起转），世界冻结；
   * 转场本身在 `ui/dream-warp.ts`，这里只管生命周期与切场景。
   */
  private enterBattleWithWarp(payload: Record<string, unknown>): void {
    if (this.warping || this.warp) return;
    this.warping = true;
    this.actionHidden.value = true;
    this.page?.setVisible(false);
    // 原生层（警觉条/追兵箭头/红边/提示）也要收掉：相机一旋转它们会跟着歪。
    this.alertMeter?.setVisible(false);
    this.expelWarning?.setVisible(false);
    this.alertEye?.setVisible(false);
    this.chaseHints?.clear();
    this.alertBorder?.clear();
    this.chaseHintsKey = '';
    this.attackFx?.hide();
    this.syncHideMarker();
    this.highlightRing?.setVisible(false);
    // 摇杆也是原生屏幕层（`setScrollFactor(0)`，相机一拧照样跟着歪），转场里整只藏掉。
    this.setJoystickVisible(false);
    this.warp = playDreamWarp(this, {
      reduced: this.reduced,
      onComplete: () => {
        void enterModule(this, 'battleKitchen', payload as unknown).catch((error: unknown) => {
          console.warn('[ch01-kitchen] 进入战斗失败', error);
          this.warping = false;
          this.encountering = false;
          this.page?.setVisible(true);
          this.setJoystickVisible(true);
          this.restoreControl();
        });
      },
    });
  }

  /**
   * 显隐摇杆（只在扭曲转场里用）。
   *
   * `VirtualJoystick` 的公开接口只有「禁用 = 变暗、不消失」（`setEnabled`），没有显隐；
   * 转场要求「隐藏原生屏幕层」，所以这里直接动它的两块 Graphics。
   * `restoreControl()` 走的是 `syncEnabled()`（状态没变就不重画），不会在转场里把它又亮回来。
   */
  private setJoystickVisible(visible: boolean): void {
    const joystick = this.joystick as unknown as {
      base?: Phaser.GameObjects.Graphics;
      knob?: Phaser.GameObjects.Graphics;
    } | null;
    joystick?.base?.setVisible(visible);
    joystick?.knob?.setVisible(visible);
  }

  /**
   * 两人进门之后的台词（`pair-enter`）。
   *
   * 进到这里的前提是「玩家已经在屏风后」——门已经由 `openDoorForPair()` 开过、
   * 两人已经走到屏风旁边，所以这段台词里那句「你缩在屏风后」和画面对得上。
   */
  private beginPairDialogue(): void {
    if (this.phase !== 'hide') return;
    this.failureStreak = null;
    this.phase = 'pair';
    this.objective.value = KITCHEN_OBJECTIVES.follow;
    this.actionHidden.value = false;
    this.syncHideMarker();
    this.joystick?.setEnabled(false);
    this.startDialogue(KITCHEN_NODES['pair-enter'].lines, () => this.leaveScreenAndFollow());
  }

  /**
   * 台词收尾：从屏风后出来，远远跟上。
   *
   * 不自动出藏的话，玩家会被卡在屏风后（`hidden` 期间摇杆是禁用的），
   * 而两人已经往下走了——「跟住他们」这条就更像 bug 了。
   */
  private leaveScreenAndFollow(): void {
    if (this.ended) return;
    this.pairForced = false;
    if (this.hidden) this.exitHide();
    this.startPairWalk();
  }

  /** 剧本幕：这几幕的失败由各自的时间窗/视线规则决定，巡逻不得把人拽进战斗。 */
  private get isScriptedAct(): boolean {
    return (
      this.phase === 'hide' ||
      this.phase === 'pair' ||
      this.phase === 'haystack' ||
      this.phase === 'return' ||
      this.phase === 'follow' ||
      this.phase === 'flight'
    );
  }

  /**
   * 「特定追踪剧情状态」（2026-12-11 邮件 255 第 6 条）：`pair` / `haystack` / `return` / `follow`。
   *
   * 与 `isScriptedAct` 的区别：后者是「巡逻不能把玩家拽进战斗」的全部剧本幕（含躲屏风/门前），
   * 这里只圈出**被任何敌人发现就判负**的四幕。判定真值在
   * `src/story/ch01-kitchen-detection.ts` 的 `KITCHEN_TRACKING_PHASES`。
   */
  private get isTrackingAct(): boolean {
    return isTrackingPhase(this.phase);
  }

  /**
   * 两人往灶房走的路点。
   *
   * 起点是「进门后走到的那一格」(15,7)：旧路径从门前 (15,4) 起步，
   * 改成先进门之后，第一步就往回走会像倒带。
   */
  private pairPath(): MapPoint[] {
    const points: readonly (readonly [number, number])[] = [
      [15, 7],
      [15, 10],
      [15, 15],
      [15, 20],
      [15, 24],
      [15, 30],
      [15, 36],
      [15, 40],
    ];
    return points.map(([col, row]) => tileCenter(this.room, col, row));
  }

  private kenSearchPath(): MapPoint[] {
    const points: readonly (readonly [number, number])[] = [
      [15, 40],
      [15, 42],
      [7, 42],
      [6, 42],
      [6, 45],
    ];
    return points.map(([col, row]) => tileCenter(this.room, col, row));
  }

  private startPairWalk(): void {
    if (this.pairWalking) return;
    this.pairWalking = true;
    this.phase = 'pair';
    this.objective.value = KITCHEN_OBJECTIVES.follow;
    this.joystick?.setEnabled(true);
    this.pairWaypoints = this.pairPath();
    this.pairStep = 0;
    this.pairWaiting = false;
    this.advancePair();
  }

  /**
   * 「跟住他们」必须真的跟。
   *
   * 原来一次把整条路走完，老麦 100px/s 甩开 140px/s 的玩家完全追不上：
   * 灶台那句「这锅有人动过吧？」会在十几格外的黑幕里播，玩家什么也看不见。
   * 改成逐段推进：走完一个拐点就停住等玩家跟上，再走下一段。
   */
  private advancePair(): void {
    const target = this.pairWaypoints[this.pairStep];
    if (!target) {
      this.pairWaiting = false;
      this.onPairAtStove();
      return;
    }
    this.pairMai?.walk([target], PAIR_SPEED, () => {
      this.pairWaiting = true;
    });
    // 老肯跟在老麦身后**固定 2 格**（旧写法是「落后一个路点」= 3–6 格：
    // 玩家要么贴着他的背，要么超过去，2026-12-06 用户实测「大摇大摆走在老肯前头」）。
    // 第一段他站原地（刚进门时的位置就在老麦身后），不然两人会叠在同一格上。
    if (this.pairStep > 0) {
      const from = this.pairWaypoints[this.pairStep - 1];
      if (from) this.pairKen?.walk([this.trailingBehind(from, target, PAIR_GAP_TILES)], PAIR_SPEED);
    }
  }

  /** 沿 `from → to` 往回退 `gapTiles` 格；段比间距还短时取起点。 */
  private trailingBehind(from: MapPoint, to: MapPoint, gapTiles: number): MapPoint {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    const gap = this.room.tileSize * gapTiles;
    if (length < 0.001 || length <= gap) return { x: from.x, y: from.y };
    const k = (length - gap) / length;
    return { x: from.x + dx * k, y: from.y + dy * k };
  }

  /** 队伍停下来等人时，在**老肯**头顶钉一句「跟上来」，否则玩家只会觉得他们卡住了。 */
  private updatePairWaitMarker(): void {
    const marker = this.pairWaitText;
    if (!marker) return;
    const ken = this.pairKen;
    if (!ken || !this.pairWalking || !this.pairWaiting || this.pairShouldAdvance) {
      marker.setVisible(false);
      return;
    }
    marker
      .setText('跟上来')
      .setPosition(ken.position.x, ken.position.y - 286)
      .setVisible(true);
  }

  /**
   * 队伍什么时候继续走：看**队尾**（老肯）离玩家多远。
   *
   * 2026-12-06：旧值测的是队首老麦。玩家贴到老肯背后 2 格时离老麦还有 4.86 格，
   * 「跟上来」仍挂在老麦头上——玩家只能绕过老肯走到前面去，正是用户说的「出戏」。
   */
  private get pairShouldAdvance(): boolean {
    const player = this.player;
    const ken = this.pairKen ?? this.pairMai;
    if (!player || !ken) return true;
    const distance = Math.hypot(ken.position.x - player.position.x, ken.position.y - player.position.y);
    return distance <= this.room.tileSize * PAIR_FOLLOW_TILES;
  }

  /**
   * 灶台停步（v1.7，2026-12-06）：两人先忙自己的，玩家先找掩体。
   *
   * 旧写法是一到这里就让老肯起疑、玩家再跨 11 格去钻草堆——用户原话
   * 「周全却主动跨越大半个地图往草堆里钻，剧情还找了个理由是为了『被发现』」。
   */
  private onPairAtStove(): void {
    if (this.pairAtStove) return;
    this.failureStreak = null;
    this.pairAtStove = true;
    this.pairWalking = false;
    this.pairWaitText?.setVisible(false);
    this.joystick?.setEnabled(false);
    this.revealAround(15, 40, 3);
    this.updateVision(1000);
    this.startDialogue(KITCHEN_NODES['stove-arrive'].lines, () => this.beginHaystackHide());
  }

  /** 灶台幕：两人背对着灶房，目标点名干草堆；兜底计时器保证不会软锁。 */
  private beginHaystackHide(): void {
    if (this.ended) return;
    this.phase = 'haystack';
    this.objective.value = KITCHEN_OBJECTIVES.hideHay;
    this.haystackReady = false;
    this.revealAround(5, 45, 3);
    this.revealAround(15, 40, 2);
    this.updateVision(1000);
    this.restoreControl();
    this.joystick?.setEnabled(true);
    this.stoveFallback?.remove();
    this.stoveFallback = this.time.delayedCall(HAYSTACK_HIDE_FALLBACK_MS, () => {
      this.stoveFallback = null;
      if (this.ended || this.phase !== 'haystack') return;
      this.beginStoveSuspect();
    });
  }

  /**
   * 老肯起疑：他走到草堆边时，玩家**已经在里面**（原著顺序）。
   *
   * `enterHide` 命中草堆会调这里；兜底计时器也会调——两条路都只跑一次。
   */
  private beginStoveSuspect(): void {
    if (this.ended || this.stoveSuspectStarted) return;
    this.stoveSuspectStarted = true;
    this.stoveFallback?.remove();
    this.stoveFallback = null;
    this.phase = 'haystack';
    this.objective.value = KITCHEN_OBJECTIVES.ambush;
    this.joystick?.setEnabled(false);
    this.revealAround(5, 45, 3);
    this.updateVision(200);
    this.startDialogue(KITCHEN_NODES.stove.lines, () => this.walkKenToHay());
  }

  /** 老肯朝草堆走（台词已经说完「就是现在」）。 */
  private walkKenToHay(): void {
    if (this.ended || this.phase !== 'haystack') return;
    this.pairKen?.walk(this.kenSearchPath(), KEN_SEARCH_SPEED, () => this.onKenAtHaystack());
  }

  private onKenAtHaystack(): void {
    if (this.hidden === 'hide.hay') {
      this.haystackReady = true;
      this.backstabAvailable.value = true;
      return;
    }
    if (this.hidden === 'hide.cabinet') {
      this.fail('cabinet', 'stove');
      return;
    }
    this.fail('hay', 'stove');
  }

  /**
   * 第三幕失败重开：回屏风后重新缀上去（2026-12-06）。
   *
   * 旧实现一路回 `gate`——要重演门闩、9 秒躲藏窗口和整段进门台词；
   * 只是跟丢/超车而已，不该把前面五分钟再过一遍。
   */
  private beginPairRetry(): void {
    if (this.ended || !this.player) return;
    this.phase = 'pair';
    this.objective.value = KITCHEN_OBJECTIVES.follow;
    this.gateOpen = true;
    this.gatePlayed = true;
    this.pairAtStove = false;
    this.pairWalking = false;
    this.pairWaiting = false;
    this.hidden = null;
    this.exitHide();
    this.player.moveTo(tileCenter(this.room, 18, 6), 'down', false, 0);
    this.pairMai?.setVisible(true);
    this.pairMai?.setPosition(tileCenter(this.room, 15, 7));
    this.pairKen?.setVisible(true);
    this.pairKen?.setPosition(tileCenter(this.room, 16, 7));
    this.revealAround(15, 8, 4);
    this.updateVision(200);
    this.startPairWalk();
  }

  /**
   * 灶台幕失败重开：回到灶台前重来（2026-12-06）。
   *
   * 覆盖「没躲进草堆 / 躲了橱柜」两种失败；两人已经走到灶台，直接从
   * 「灶台前没遮拦，先找地方藏起来」重播，不再从走廊起步。
   */
  private beginStoveRetry(): void {
    if (this.ended || !this.player) return;
    this.phase = 'haystack';
    this.pairAtStove = true;
    this.pairWalking = false;
    this.pairWaiting = false;
    this.haystackReady = false;
    this.hidden = null;
    this.stoveSuspectStarted = false;
    this.exitHide();
    this.player.moveTo(tileCenter(this.room, 13, 40), 'up', false, 0);
    this.pairMai?.setVisible(true);
    this.pairMai?.setPosition(tileCenter(this.room, 15, 40));
    this.pairKen?.setVisible(true);
    this.pairKen?.setPosition(tileCenter(this.room, 15, 38));
    this.revealAround(15, 40, 4);
    this.updateVision(200);
    this.objective.value = KITCHEN_OBJECTIVES.hideHay;
    this.startDialogue(KITCHEN_NODES['stove-arrive'].lines, () => this.beginHaystackHide());
  }

  /**
   * 老麦/老肯的「看见」：和他们身后跟着是不同的。
   *
   * 他们走的是朝向前方的视锥（`PAIR_VISION_FOV_DEG` / `PAIR_VISION_RANGE_TILES`，
   * 也就是 100° / 2.5 格、要有视线）；玩家跟在后头不会被发现，
   * 一旦跑到他们前面晃，就是被认出来了 —— 直接失败重试，不打仗。
   * 画在屏幕上的扇形读的是**同一组常量**（见 `drawPairCones()`）。
   */
  private pairSpotsPlayer(dt: number): void {
    this.pairSpotClock += dt;
    if (this.pairSpotClock < 120) return;
    this.pairSpotClock = 0;
    const player = this.player;
    /**
     * 生效的幕：第三幕跟随 / 草堆 / 回灶台（2026-12-11 邮件 255 第 6 条）。
     *
     * - 不含 `hide`：他们还在门外，发现由 9 秒躲藏窗口判；
     * - 不含 `follow`：玩家顶着老肯的脸，老麦回头看见「老肯」是正常对白；
     * - 草堆/回灶台里只判**画得出来的人**（`pair.shown`）：老肯被解离后只剩一个隐藏的
     *   坐标残留，拿它判负会出现「空气把你认出来了」。
     */
    if (!PAIR_SELF_SPOT_PHASES.has(this.phase)) return;
    /**
     * `disguised` ＝ 已经换上了他们其中一人的皮（`doTakedown()` 之后到门卫核验之间的全部时间）：
     * 顶着老肯的脸站在草堆边，老麦回头看见的是「老肯」，不是陌生人——
     * 与不含 `follow` 是同一条理由。**偷袭之前**（`disguised === false`）的 haystack 照样判负，
     * 所以「先躲好、别被看见」这一段的紧张感不受影响。
     */
    if (!player || this.hidden || this.disguised || this.ended || this.encountering) return;
    for (const pair of [this.pairMai, this.pairKen]) {
      if (!pair || !pair.shown) continue;
      const distance = Math.hypot(pair.position.x - player.position.x, pair.position.y - player.position.y);
      if (distance > this.room.tileSize * PAIR_VISION_RANGE_TILES) continue;
      if (!hasLineOfSight(this.room, pair.position, player.position)) continue;
      const facing = pair.facing;
      const angle = Math.abs(
        Phaser.Math.Angle.Wrap(
          Math.atan2(player.position.y - pair.position.y, player.position.x - pair.position.x) -
            facingToRadians(facing),
        ),
      );
      if (angle > Phaser.Math.DegToRad(PAIR_VISION_FOV_DEG / 2)) continue;
      // 被跟踪的人看见你：按「谁看见」播台词（老麦/老肯），再走失败卡。
      this.failSpotted(trackingSpotterForPair(pair === this.pairKen ? 'ken' : 'mai'));
      return;
    }
    this.pairOvertookPlayer(dt);
  }

  /**
   * 「跑到他们前面」= 被认出来（2026-12-06 用户报的「大摇大摆走在老肯前头」）。
   *
   * 正面视锥只有 2.5 格：从侧边横切到队伍前面根本判不到，玩家可以一路走在他们前头。
   * 这里补一条**沿路线主轴的超前判定**——玩家领先队尾（老肯）0.75 格以上、
   * 横向还在队伍附近、并持续 0.8 秒，就判负；沿路的「跟丢了」不算（那只是慢）。
   */
  private pairOvertookPlayer(dt: number): void {
    const player = this.player;
    const ken = this.pairKen;
    const target = this.pairWaypoints[this.pairStep];
    const from = this.pairWaypoints[Math.max(0, this.pairStep - 1)];
    if (!player || !ken || !target || !from || !this.pairWalking) {
      this.pairOvertakeMs = 0;
      return;
    }
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length < 0.001) {
      this.pairOvertakeMs = 0;
      return;
    }
    const dirX = dx / length;
    const dirY = dy / length;
    const relX = player.position.x - ken.position.x;
    const relY = player.position.y - ken.position.y;
    const along = relX * dirX + relY * dirY;
    const lateral = Math.abs(relX * dirY - relY * dirX);
    const ahead =
      along > this.room.tileSize * PAIR_OVERTAKE_TILES && lateral < this.room.tileSize * 3;
    this.pairOvertakeMs = ahead ? this.pairOvertakeMs + dt : 0;
    if (this.pairOvertakeMs >= PAIR_OVERTAKE_GRACE_MS) {
      this.pairOvertakeMs = 0;
      this.fail('ahead', 'pair');
    }
  }

  private updatePair(dt: number): void {
    this.pairSpotsPlayer(dt);
    const busy = this.pairWalking || this.pairMai?.walking || this.pairKen?.walking;
    // 先沿路径走，再取本帧朝向与距离。到达路点的当帧就站定。
    if (busy || this.pairWaiting) {
      this.pairMai?.update(dt);
      this.pairKen?.update(dt);
    }
    this.pairMai?.updateAnimation(dt);
    this.pairKen?.updateAnimation(dt);
    if (!busy && !this.pairWaiting) return;
    this.updatePairWaitMarker();
    if (!this.pairWalking || !this.pairWaiting) return;
    if (this.pairMai?.walking || this.pairKen?.walking) return;
    if (this.pairStep >= this.pairWaypoints.length) {
      this.pairWaiting = false;
      this.onPairAtStove();
      return;
    }
    if (!this.pairShouldAdvance) return;
    this.pairStep += 1;
    this.pairWaiting = false;
    this.advancePair();
  }

  private updateMovement(deltaMs: number, guidedGaze?: MapPoint): void {
    const player = this.player;
    if (!player) return;
    // 演出锁（老麦踱过来这类没有台词的过场）：只锁玩家输入，世界照跑。
    if (this.beatLock) {
      this.moveSpeed = 0;
      player.moveTo(player.position, player.facing, false, 0);
      return;
    }
    // 潜行只能在墙边；走出掩体就自动起身（1.25 格迟滞，贴墙转身不会抖）。
    if (this.sneak && !canKeepSneak(this.room, player.position, true)) {
      this.setSneak(false);
    }
    const keys = this.keys;
    let ix = 0;
    let iy = 0;
    if (keys) {
      if (keys.A.isDown || keys.LEFT.isDown) ix -= 1;
      if (keys.D.isDown || keys.RIGHT.isDown) ix += 1;
      if (keys.W.isDown || keys.UP.isDown) iy -= 1;
      if (keys.S.isDown || keys.DOWN.isDown) iy += 1;
    }
    const { direction, moving, running, speedScale, zone, stickRunning } = kitchenMovement(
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
    this.stickZone = zone;
    this.joystick?.setMode(this.sneak ? 'sneak' : running ? 'run' : 'walk');
    // 观察只接管连续视角和贴图。碰撞、步速和脚步始终只读移动向量。
    const gaze = guidedGaze ?? this.look.sample(moving, this.lookSide);
    const aim = gaze ?? direction;
    if (moving || gaze) this.headingRad = Math.atan2(aim.y, aim.x);
    const facing = facingFromVector(aim.x, aim.y, player.facing);
    if (!moving) {
      this.moveSpeed = 0;
      player.moveTo(player.position, facing, false, 0);
      return;
    }

    // 速度唯一映射：潜行固定 130；跑步 380；走路按摇杆力度倍率（键盘恒为 1）。
    const speed = this.sneak ? SNEAK_SPEED : this.running ? RUN_SPEED : WALK_SPEED * speedScale;
    this.moveSpeed = speed;
    const step = (speed * deltaMs) / 1000;
    const result = moveWithCollision(
      this.room,
      player.position,
      { x: direction.x * step, y: direction.y * step },
      KITCHEN_PLAYER_FOOT,
    );
    const distance = gaitDistance(player.position, result.position);
    const moved = distance > 0;
    player.moveTo(result.position, facing, moved, deltaMs);
    if (moved) this.advanceFootsteps(distance);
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
      { volume: 0.18, rate: this.stepFlip ? 1.02 : 0.98 },
    );
  }

  /**
   * 玩家视野：**略超一屏的有限射程**（2026-11-30 用户要求）。
   *
   * 用户原话：「玩家视野不再设成无限了。比屏幕的高度远一点就可以。」
   * 之前取房间对角线（等价于「到墙为止」）：站在灶房就能把远处走廊整片点亮，
   * 迷雾的「一段一段摸过去」就没意义了。现在取**视口设计高度的 1.2 倍**：
   * 竖屏下玩家在屏幕中心，到屏幕上下边只有 designHeight/2，所以屏幕内仍是全亮、
   * 看不出视野边界；但一屏之外的房间不会再被一次点亮，`tilesInPolygon()`
   * 反推的格子数也明显下降。
   */
  private playerVisionRange(): number {
    return getViewportPlan().designHeight * 1.2;
  }

  private updateVision(dt: number): void {
    this.visionClock += dt;
    if (this.visionClock < 100) return;
    this.visionClock = 0;
    const player = this.player;
    if (!player) return;
    if (this.visionMemoRoom === this.room &&
        this.visionMemoX === player.position.x &&
        this.visionMemoY === player.position.y &&
        this.visionMemoHeading === this.headingRad &&
        this.visionMemoExplored === this.explored.size) {
      return;
    }
    const polygon = castVisionPolygon(this.room, player.position, this.headingRad, {
      fovDeg: 120,
      range: this.playerVisionRange(),
      ambientRange: 2.5 * this.room.tileSize,
      rays: 96,
    });
    const tiles = tilesInPolygon(this.room, player.position, polygon.points, polygon.wallTiles);
    this.visible = tiles;
    for (const key of tiles) this.explored.add(key);
    // 脚底排序层在暗幕之上，按同一批视野格同步箱子，未探索时绝不透出轮廓。
    const dim = Math.round(Ch01KitchenScene.EXPLORED_DIM * 255) * 0x010101;
    for (const { view, def } of this.chests) {
      const key = tileKey(...def.at);
      view.setVision(this.explored.has(key), tiles.has(key) ? null : dim);
    }
    this.carveVision(polygon);
    this.visionMemoRoom = this.room;
    this.visionMemoX = player.position.x;
    this.visionMemoY = player.position.y;
    this.visionMemoHeading = this.headingRad;
    this.visionMemoExplored = this.explored.size;
  }

  /**
   * 暗幕像素 = 多少设计像素。8 = 8 倍放大，边界自带柔和过渡。
   *
   * 2026-12-12 美化（WP4）量过 4 倍：扇形直边的台阶会从 8px 缩到 4px，但两次纹理上传
   * （探索遮罩 + 暗幕，768×1536）把 `carveVision()` 从 2.5ms 抬到 10.5ms（p95 20ms），
   * 每 100ms 掉一帧 —— 超预算，所以保持 8，台阶改用**直边羽化**解决（见 `paintVision()`）。
   * 实测：`.evidence/beautify/wp4/fog-measure-scale8.json` / `fog-measure-scale4.json`。
   */
  private static readonly FOG_RT_SCALE = 8;

  private createFogLayer(): void {
    const scale = Ch01KitchenScene.FOG_RT_SCALE;
    const roomW = this.room.size[0] * this.room.tileSize;
    const roomH = this.room.size[1] * this.room.tileSize;
    const width = Math.ceil(roomW / scale);
    const height = Math.ceil(roomH / scale);
    if (this.textures.exists(this.fogKey)) this.textures.remove(this.fogKey);
    const canvas = this.textures.createCanvas(this.fogKey, width, height);
    if (!canvas) return;
    const ctx = canvas.getContext();
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#05060a';
    ctx.fillRect(0, 0, width, height);
    canvas.refresh();
    canvas.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.fogCanvas = canvas;

    // 已探索遮罩：透明底，走一次擦一次，只增不减。
    if (this.textures.exists(this.exploredKey)) this.textures.remove(this.exploredKey);
    const mask = this.textures.createCanvas(this.exploredKey, width, height);
    if (mask) {
      const mctx = mask.getContext();
      mctx.clearRect(0, 0, width, height);
      const memory = fogMemoryFor(this.room.id);
      if (memory.mask && memory.mask.width === width && memory.mask.height === height) {
        // 战斗回来 / 重进：像素级还原上一次的探索遮罩（比按格重画柔边圆更准）。
        mctx.putImageData(memory.mask, 0, 0);
      } else if (memory.tiles.size > 0) {
        // 兜底：只有格集合没有像素（例如上一轮是被强杀退出的），按格补柔边圆。
        for (const key of memory.tiles) {
          const parts = key.split(',');
          const col = Number(parts[0]);
          const row = Number(parts[1]);
          if (!Number.isFinite(col) || !Number.isFinite(row)) continue;
          const center = this.toFogSpace(tileCenter(this.room, col, row));
          const r = (this.room.tileSize * 0.9) / Ch01KitchenScene.FOG_RT_SCALE;
          const gradient = mctx.createRadialGradient(center.x, center.y, r * 0.45, center.x, center.y, r);
          gradient.addColorStop(0, 'rgba(255,255,255,1)');
          gradient.addColorStop(1, 'rgba(255,255,255,0)');
          mctx.fillStyle = gradient;
          mctx.beginPath();
          mctx.arc(center.x, center.y, r, 0, Math.PI * 2);
          mctx.fill();
        }
      }
      mask.refresh();
      mask.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    this.exploredCanvas = mask;

    const image = this.add.image(0, 0, this.fogKey).setOrigin(0, 0).setDepth(LAYERS.fog);
    image.setDisplaySize(roomW, roomH);
    this.fog = image;
  }

  /** 世界坐标 → 暗幕像素。 */
  private toFogSpace(point: MapPoint): MapPoint {
    const scale = Ch01KitchenScene.FOG_RT_SCALE;
    return { x: point.x / scale, y: point.y / scale };
  }

  /**
   * 更新视野：把扇形记进「已探索」遮罩（`destination-out` 累积擦除，边界是历代扇形的并集，
   * 不是 96px 的台阶），然后重画三层暗幕：没探索 = 全黑，探索过但当前看不见 = `EXPLORED_DIM` 压暗，
   * 当前视野 = 全亮。
   */
  private carveVision(polygonIn?: VisionPolygon): void {
    const player = this.player;
    const mask = this.exploredCanvas;
    if (!mask || !player) return;
    // 站着不动就别每 100ms 重传一次 384×768 的纹理（手机上这一下很贵）。
    // 第一次必须擦：`lastCarve` 是 NaN 时任何比较都是 false，不特判就永远不会开灯。
    const first = !Number.isFinite(this.lastCarve.x) || !Number.isFinite(this.lastCarve.heading);
    const moved =
      Math.hypot(player.position.x - this.lastCarve.x, player.position.y - this.lastCarve.y) > 6;
    const turned = Math.abs(this.headingRad - this.lastCarve.heading) > 0.02;
    if (!first && !moved && !turned) return;
    this.lastCarve = {
      x: player.position.x,
      y: player.position.y,
      heading: this.headingRad,
    };
    const polygon =
      polygonIn ??
      castVisionPolygon(this.room, player.position, this.headingRad, {
        fovDeg: 120,
        range: this.playerVisionRange(),
        ambientRange: 2.5 * this.room.tileSize,
        rays: 96,
      });
    const mctx = mask.getContext();
    mctx.save();
    // 遮罩记的是「看见过多少」：白色累积，0=没去过、1=去过。
    // （反过来记"剩余黑暗"会让渲染时的 destination-out 越探索越黑。）
    mctx.globalCompositeOperation = 'source-over';
    this.paintVision(mctx, polygon, '255,255,255', 'mask');
    mctx.restore();
    mask.refresh();
    this.renderFog(polygon);
  }

  /**
   * 把扇形（含脚下柔光 + 命中的整格墙）画到某个 2D 上下文里；擦除和重绘共用同一套几何。
   *
   * `surface` 只决定直边羽化要不要做：**只在暗幕上做**。探索遮罩是只增不减的累积层，
   * 在它上面擦白会留下永久的放射状黑缝（2026-12-12 实机 bug，见 `featherVisionEdges`）。
   */
  private paintVision(
    ctx: CanvasRenderingContext2D,
    polygon: VisionPolygon,
    tint = '0,0,0',
    surface: 'fog' | 'mask' = 'fog',
  ): void {
    const player = this.player;
    if (!player) return;
    const origin = this.toFogSpace(player.position);
    // 边缘渐隐：射程 55% 以内全亮，到射程边缘淡出。硬切的扇形边在手机上像 UI 遮罩。
    // 射程无限时这条渐变基本落在房间外，室内就是「到墙为止全亮」。
    // 墙格补齐也用同一支笔刷，免得补出来的砖和周围亮度不同。
    const rangeRt = this.playerVisionRange() / Ch01KitchenScene.FOG_RT_SCALE;
    const falloff = ctx.createRadialGradient(
      origin.x,
      origin.y,
      rangeRt * 0.55,
      origin.x,
      origin.y,
      rangeRt,
    );
    falloff.addColorStop(0, `rgba(${tint},1)`);
    falloff.addColorStop(1, `rgba(${tint},0)`);
    // 填色用 `floorPoints`（2026-12-09 邮件 uid=253）：撞墙的射线在这里退回到墙的
    // **迎光面**，扇形到墙面就收笔。墙格本体的像素全部交给下面那段「整格补亮」，
    // 两边在格线上严格接缝 —— 这样斜着看墙时，墙面不会再被扇形边缘切出一块块三角亮斑
    // （用户原话：「现在斜着看墙还是有黑色锯齿（左边的墙）」）。
    // `polygon.points` 是判定口径（停在墙格外沿），仍旧喂给 `tilesInPolygon()`，
    // 墙格判定一个字没改。
    if (polygon.floorPoints.length >= 3) {
      // 从脚下出发画「扇形」而不是「弓形」：`castVisionPolygon` 只给弧上的点，
      // 直接闭合会连成一道弦，把玩家自己那块擦不到（会出现一条贴脸的暗缝）。
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      for (const point of polygon.floorPoints) {
        const p = this.toFogSpace(point);
        ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.fillStyle = falloff;
      ctx.fill();
    }
    // 命中的**第一层墙格整格补齐**（2026-12-08 邮件 uid=250；2026-12-09 邮件 uid=253 起
    // 这批格子已经是「墙面段」`wallRuns` 的并集：同一条墙线上相邻、同层、格心能直视的
    // 格子都会进来，所以整条墙面连续亮，不再是一格一格的阶梯）。
    //
    // 多边形是折线：射线斜着从墙格**侧面**出射时，停点落在格子边上而不是角上，
    // 相邻两条射线一拉弦就把这格的远角切掉 —— 一格格这样切，屏幕上就是一排
    // 「砖缝状锯齿」。用户原话：「我当然希望「墙砖四角也全亮」，不要那种锯齿样子。」
    //
    // 这里补的矩形**就是该墙格自己的占地**（fog 空间里 96/8 = 12px 的整数方框，
    // 落不到隔壁一像素），所以：
    // ① 补进去的每一像素都属于这面墙的砖面，不可能漏到墙后；
    // ② 这格是射线撞到的第一格，它的像素面本来就是视线终点，第二层墙 / 墙后地板
    //    仍在矩形之外（`test/kitchen-vision-wall-corners.test.ts` 有数值护栏）。
    // 顺带写进探索遮罩（`carveVision()` 用的是同一个 `paintVision`），
    // 所以战斗回来 / 重进、走过去再回头看，墙砖依然是亮的。
    if (polygon.wallTiles.length > 0) {
      const size = this.room.tileSize / Ch01KitchenScene.FOG_RT_SCALE;
      ctx.fillStyle = falloff;
      for (const wall of polygon.wallTiles) {
        ctx.fillRect(wall.col * size, wall.row * size, size, size);
      }
    }
    // 两条直边羽化（2026-12-12 美化 WP4）：暗幕 1/8 分辨率下，直边被放大后是 8px 一级的台阶；
    // 这里沿直边往里铺一条 30px 的渐隐带，把台阶糊成一条软边。几何一个字没动（见 `featherVisionEdges`）。
    //
    // **只在暗幕上羽化，探索遮罩上不羽化**（2026-12-12 用户报「环顾四周出现黑色辐射状阴影」）：
    // 遮罩是「只增不减」的累积层，在它上面 `destination-out` 擦白等于把「去过的地方」永久挖掉
    // 一条 30px 的楔形缝 —— 每转一个方向留一条，最后就是一地从脚下放射出去的黑纹。
    // 暗幕每帧整张重画，羽化不会累积，所以只有它能做这件事。
    if (surface === 'fog') this.featherVisionEdges(ctx, polygon, origin);
    // 脚下环境光：径向渐变，边缘是渐隐的，不会转身时脚下忽明忽暗。
    if (polygon.ambient) {
      const r = polygon.ambient.radius / Ch01KitchenScene.FOG_RT_SCALE;
      const gradient = ctx.createRadialGradient(origin.x, origin.y, r * 0.55, origin.x, origin.y, r);
      gradient.addColorStop(0, `rgba(${tint},1)`);
      gradient.addColorStop(1, `rgba(${tint},0)`);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * 扇形两条直边的羽化带（2026-12-12 美化 WP4；同日用户报「黑色辐射状阴影」后修）。
   *
   * 为什么要它：暗幕是 1/8 分辨率（`FOG_RT_SCALE = 8`，4 倍实测超预算，见该常量注释），
   * 扇形的两条**直边**（从脚下射出的首/末两条射线）是任意角度的斜线，放大 8 倍后是
   * 8px 一级的台阶；墙边与射程弧不受影响（墙边贴着格线、弧是径向渐变）。
   *
   * 做法：沿每条直边往扇形**内部**铺一条 `FOG_EDGE_FEATHER_PX` 宽的线性渐变，
   * 直边上墨色最实、往里收到 0，把台阶糊成一条软边。
   *
   * **只能在暗幕上做（`surface === 'fog'` 才会调到这里）**，三条口径：
   * - **探索遮罩绝不羽化**：遮罩是「只增不减」的累积层，在它上面 `destination-out` 擦白
   *   等于把去过的地方永久挖掉一条 30px 楔形缝；玩家每转一个方向留一条，最后就是
   *   一地从脚下放射出去的黑纹（2026-12-12 用户实机截图）。暗幕每帧整张重画，不会累积。
   * - **补的墨不能比「视野外」更黑**：已探索区域只是压暗 `EXPLORED_DIM`（黑度 0.28），
   *   而扇形外面还是探索遮罩管着。所以补完墨后再用同一张遮罩 `destination-out`
   *   把这条带按 `EXPLORED_DIM` 提回来 —— 直边处的终值刚好等于「已探索但看不见」的背景色，
   *   过渡带从「背景暗度」平滑升到全亮，既不出黑线也不留台阶。
   *   未探索区遮罩为 0，这一步不生效，直边外侧仍是全黑，软边照旧。
   * - **几何不动**：`points` / `floorPoints` / `wallTiles` 一个字没改，判定与填色仍同源；
   *   羽化带**只往扇形里收**（直边外侧永远比扇形内暗），所以渲染只会比判定「少亮一点」。
   *   裁剪在「扇形 ∪ 命中的墙格」里，墙后的像素永远碰不到。
   */
  private featherVisionEdges(ctx: CanvasRenderingContext2D, polygon: VisionPolygon, origin: MapPoint): void {
    const points = polygon.floorPoints;
    const first = points[0];
    const last = points[points.length - 1];
    const player = this.player;
    if (!player || !first || !last || points.length < 3) return;

    // 首/末射线落点 → 直边方向；法线取指向扇形内部的那一侧（首边角度递增、末边角度递减）。
    const normals: MapPoint[] = [];
    for (const [end, sign] of [
      [first, 1],
      [last, -1],
    ] as const) {
      const ex = end.x - player.position.x;
      const ey = end.y - player.position.y;
      const length = Math.hypot(ex, ey);
      // 落点贴着脚下（< 1 设计 px）时方向不可靠，这条边不羽化。
      if (length < 1) continue;
      normals.push({ x: (sign * -ey) / length, y: (sign * ex) / length });
    }
    if (normals.length === 0) return;

    const band = FOG_EDGE_FEATHER_PX / Ch01KitchenScene.FOG_RT_SCALE;
    const size = this.room.tileSize / Ch01KitchenScene.FOG_RT_SCALE;
    let minX = origin.x;
    let minY = origin.y;
    let maxX = origin.x;
    let maxY = origin.y;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    for (const point of points) {
      const p = this.toFogSpace(point);
      ctx.lineTo(p.x, p.y);
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    ctx.closePath();
    for (const wall of polygon.wallTiles) {
      ctx.rect(wall.col * size, wall.row * size, size, size);
    }
    ctx.clip();
    ctx.globalCompositeOperation = 'source-over';
    for (const normal of normals) {
      const gradient = ctx.createLinearGradient(
        origin.x,
        origin.y,
        origin.x + normal.x * band,
        origin.y + normal.y * band,
      );
      for (const [stop, alpha] of FOG_EDGE_FEATHER_STOPS) {
        gradient.addColorStop(stop, `rgba(5,6,10,${alpha})`);
      }
      ctx.fillStyle = gradient;
      ctx.fillRect(minX - 1, minY - 1, maxX - minX + 2, maxY - minY + 2);
    }
    // 按探索遮罩把这条带「提回」到已探索背景的暗度（见方法注释第 2 条）。
    // 只削已经补上的墨：扇形内部是全透明（alpha 0），这里擦不到它，所以不会破坏「当前视野全亮」。
    const mask = this.exploredCanvas;
    if (mask) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = Ch01KitchenScene.EXPLORED_DIM;
      ctx.drawImage(mask.getSourceImage() as CanvasImageSource, 0, 0);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /** 用「已探索遮罩 + 当前视野」重画整张暗幕。 */
  private renderFog(polygon: VisionPolygon): void {
    const canvas = this.fogCanvas;
    const mask = this.exploredCanvas;
    if (!canvas || !mask) return;
    const ctx = canvas.getContext();
    const width = canvas.width;
    const height = canvas.height;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#05060a';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'destination-out';
    // ① 探索过的地方压暗（不是全亮，也不是全黑）
    ctx.globalAlpha = Ch01KitchenScene.EXPLORED_DIM;
    ctx.drawImage(mask.getSourceImage() as CanvasImageSource, 0, 0);
    // ② 当前视野内全亮
    ctx.globalAlpha = 1;
    this.paintVision(ctx, polygon);
    ctx.restore();
    canvas.refresh();
  }

  /** 剧情要"先让他看见"时，直接在暗幕上挖一个柔边圆。 */
  private carveCircle(col: number, row: number, radius: number): void {
    const mask = this.exploredCanvas;
    if (!mask) return;
    const center = this.toFogSpace(tileCenter(this.room, col, row));
    const r = ((radius + 0.5) * this.room.tileSize) / Ch01KitchenScene.FOG_RT_SCALE;
    const mctx = mask.getContext();
    mctx.save();
    mctx.globalCompositeOperation = 'source-over';
    const gradient = mctx.createRadialGradient(center.x, center.y, r * 0.5, center.x, center.y, r);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    mctx.fillStyle = gradient;
    mctx.beginPath();
    mctx.arc(center.x, center.y, r, 0, Math.PI * 2);
    mctx.fill();
    mctx.restore();
    mask.refresh();
    // 记进探索遮罩之后，暗幕要按新遮罩重画一遍（压暗档，不是全亮）。
    const player = this.player;
    if (!player) return;
    this.renderFog(
      castVisionPolygon(this.room, player.position, this.headingRad, {
        fovDeg: 120,
        range: this.playerVisionRange(),
        ambientRange: 2.5 * this.room.tileSize,
        rays: 96,
      }),
    );
  }

  /**
   * 某个 NPC 现在该不该被玩家看见。
   *
   * 只按「视锥命中」判会让站在两步外的门卫、刚进门的队友全 alpha=0，
   * 玩家被看不见的东西抓住。所以再加一条「近身且有视线」。
   */
  private npcSeen(at: MapPoint, nearTiles = 2.5): boolean {
    const tile = worldToTile(this.room, at);
    if (tile && this.visible.has(tileKey(tile.col, tile.row))) return true;
    const player = this.player;
    if (!player) return false;
    const distance = Math.hypot(at.x - player.position.x, at.y - player.position.y);
    if (distance > this.room.tileSize * nearTiles) return false;
    return hasLineOfSight(this.room, player.position, at);
  }

  /**
   * 这个点在不在相机画面里（留一圈边距）。
   *
   * 2026-12-09 邮件 254 第 5 条：老麦老肯「只要活动在屏幕内就显示」。
   * 原来的条件只有「脚下格子亮着 / 近身有视线」，玩家一转头（视锥没扫到）
   * 两个人就淡成透明——走廊里跟着跟就跟丢了，草堆里干等更像卡死。
   *
   * 判定用相机的 `worldView`（世界坐标，已经吃进 zoom 与滚动），
   * 390×844 与 1200×648 两个视口是同一套算法，不读 `window.innerWidth`。
   * 相机还没画过第一帧时 `worldView` 是空的，退回 `scrollX + 视口大小`。
   */
  private inCameraView(at: MapPoint, marginPx = 120): boolean {
    const cam = this.cameras.main;
    const view = cam.worldView;
    const hasView = view.width > 0 && view.height > 0;
    const zoom = cam.zoom > 0 ? cam.zoom : 1;
    const left = hasView ? view.x : cam.scrollX;
    const top = hasView ? view.y : cam.scrollY;
    const width = hasView ? view.width : cam.width / zoom;
    const height = hasView ? view.height : cam.height / zoom;
    return (
      at.x >= left - marginPx &&
      at.x <= left + width + marginPx &&
      at.y >= top - marginPx &&
      at.y <= top + height + marginPx
    );
  }

  /** 把一块区域标成已探索：剧情把玩家逼进昏暗角落时，先让他看见该看见的东西。 */
  private revealAround(col: number, row: number, radius = 2): void {
    for (let r = row - radius; r <= row + radius; r += 1) {
      for (let c = col - radius; c <= col + radius; c += 1) {
        if (c < 0 || r < 0 || c >= this.room.size[0] || r >= this.room.size[1]) continue;
        this.explored.add(tileKey(c, r));
      }
    }
    this.carveCircle(col, row, radius);
  }

  /**
   * 巡逻/门卫的视线判定 + 警戒表现。
   *
   * 判定仍然是格子/视锥（`isAngleInCone` + `hasLineOfSight`），
   * 只有渲染换成了射线多边形 —— 逻辑和表现分开，数值不用重调。
   */
  private updatePatrols(dt: number): void {
    const player = this.player;
    if (!player) return;
    const posture =
      this.hidden || this.disguised || this.stealthDisguised
        ? EXPOSURE_POSTURE.hidden
        : this.sneak
          ? EXPOSURE_POSTURE.sneak
          : this.running
            ? EXPOSURE_POSTURE.run
            : EXPOSURE_POSTURE.walk;
    let chasing = false;
    let suspicious = false;
    /** 这一帧正在看你：几只 + 最近那只的远近系数（0=视距边缘，1=贴脸）。 */
    let seenBy = 0;
    let proximity = 0;
    /** 同时追击的怪数：决定战斗编制（2×N）。 */
    let chasers = 0;

    for (const enemy of this.enemies) {
      const dx = player.position.x - enemy.position.x;
      const dy = player.position.y - enemy.position.y;
      const distance = Math.hypot(dx, dy);
      const range = enemy.def.vision.rangeTiles * this.room.tileSize;
      const inCone =
        distance <= range &&
        isAngleInCone(Math.atan2(dy, dx), enemy.facingRad, enemy.def.vision.fovDeg);
      const visible =
        !this.hidden &&
        !this.disguised &&
        // 背刺伪装（10 秒）：在敌人视野里也看不见你（用户第 5 条）。
        !this.stealthDisguised &&
        inCone &&
        hasLineOfSight(this.room, enemy.position, player.position);

      // 只数亲眼看见并首次进入追击的巡逻。被同伴喊来的已处于 chase。
      const before = enemy.phase;
      enemy.unit.update({
        player: player.position,
        playerVisible: visible,
        playerPosture: posture,
        dtMs: dt,
      });
      enemy.sync();
      enemy.setBodyVisible(this.npcSeen(enemy.position));
      enemy.updateVisibility(dt);
      enemy.updateAnimation(dt);

      /**
       * 追踪剧情（第三幕跟随 / 草堆 / 回灶台 / 第四幕伪装）里被巡逻发现 = 任务失败，
       * 不触发战斗（2026-12-11 邮件 255 第 6 条）。
       *
       * 判据是「此刻真在它视野里」且已经到 `?`（suspicious）或 `!`（chase）：
       * 只看 `visible` 会在它刚扫过来的那一帧就判负，玩家连「被瞄了一眼」都反应不过来；
       * 走到 `?` 才是「被发现了」。剧本幕优先判负，绝不走下面的 `beginEncounter`。
       */
      if (
        visible &&
        this.isTrackingAct &&
        (enemy.phase === 'suspicious' || enemy.phase === 'chase')
      ) {
        this.failSpotted(trackingSpotterForKind(enemy.battleKind));
        return;
      }

      if (visible && this.phase === 'explore' && newlySpotted(before, enemy.phase)) {
        this.recap.discoveries++;
      }
      if (visible) {
        seenBy += 1;
        proximity = Math.max(proximity, Math.max(0, Math.min(1, 1 - distance / range)));
      }

      if (enemy.phase === 'chase') {
        chasing = true;
        chasers += 1;
        // 一只怪发现你 → 喊 7.5 格内的同伴一起追（不要求视线，当作听见喊声）。
        this.callForHelp(enemy);
      } else if (enemy.phase === 'patrol' || enemy.phase === 'return') {
        // 回到巡逻以后可以再喊一次，避免「喊过一次就永远哑巴」。
        this.provoked.delete(enemy.def.id);
      }
      if (enemy.suspicious) suspicious = true;
      // 第四、五幕是剧本段（伪装/应答/门前）：巡逻只做视觉，不能把人拽进战斗。
      // 剧本幕（躲屏风/进门/跟随/门前）有各自的失败判定，巡逻只做视觉：
      // 让门卫在第二幕「看见」玩家直接进战斗，会把整个门开段落打断（2026-12-06）。
      if (enemy.caught && !this.isScriptedAct) {
        /**
         * 被追到 = 被动进入战斗，**敌方全体先手**（2026-12-11 邮件 255 第 5 条第 4 款）。
         *
         * 旧实现按「贴你的那只在不在玩家视野里」分支（视野外才给敌方先手）：
         * 玩家盯着追兵看就会被抓成正常跑条，和用户这次拍的规则不一致——
         * 被追上就是被追上，跟你看没看见它无关。
         */
        // 第一个 kind 必须是贴你的那只（战斗里它当「本体」）。
        const chaserKinds = this.enemies
          .filter((candidate) => candidate.phase === 'chase' || candidate === enemy)
          .sort((a, b) => (a === enemy ? -1 : b === enemy ? 1 : 0))
          .map((candidate) => candidate.battleKind);
        this.beginEncounter({
          clearedId: enemy.def.id,
          chasers,
          kinds: chaserKinds,
          initiative: 'enemy',
          // 被追上 = 追击态进战斗 → 战斗曲改用《梁上君子 · 追击》。
          chase: true,
        });
        return;
      }
    }

    for (const pair of [this.pairMai, this.pairKen]) {
      if (!pair) continue;
      // 2026-12-09 邮件 254 第 5 条：**只要在屏幕内就显示**，不因为玩家没看向他们而淡出。
      // 这条只给老麦/老肯（剧情里的「人」）；巡逻/门卫的 `npcSeen` 规则一个字不动。
      pair.setVisionVisible(
        this.pairForced || this.npcSeen(pair.position) || this.inCameraView(pair.position),
      );
      pair.updateVisibility(dt);
    }

    // 地图级警觉度只在自由探索里累积：剧本幕（门开/跟随/草堆）有自己的失败判定，
    // 再叠一条「被看见就驱逐」会把演出打断得莫名其妙。
    if (this.phase === 'explore' && !this.encountering && !this.warping && !this.strikePlaying) {
      const inGrace = this.time.now < this.gazeGraceUntil;
      this.exposure = stepExposure(this.exposure, {
        seenBy: inGrace ? 0 : seenBy,
        proximity,
        posture: inGrace ? 0 : posture,
        dtMs: dt,
      });
      this.exposureValue.value = exposureRatio(this.exposure) * 100;
      this.exposureStageValue.value = exposureStage(this.exposure);
      if (this.exposure.value >= 100) {
        this.expel();
        return;
      }
    }

    this.updateHeartbeat(!this.encountering && (chasing || (this.phase === 'explore' && this.exposureStageValue.value === 'critical')));
    // 刚甩掉的那一刻给一句「甩掉了」，否则玩家不知道警报解没解。
    if (this.wasChasing && !chasing) this.lostNoticeUntil = this.time.now + 1400;
    // 以整队追击的上升沿为准，同伴响应、被抓和同帧多次发现都不叠声。
    if (!this.wasChasing && chasing && !this.encountering && !this.alarm?.isPlaying) {
      this.alarm = audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.alert, { volume: 0.55, rate: 1.25 });
    }
    this.wasChasing = chasing;
    this.alertText.value = chasing
      ? '被看到了！'
      : suspicious
        ? '有动静'
        : this.time.now < this.lostNoticeUntil
          ? '甩掉了'
          : '';
    this.updateChaseBgm(chasing);
  }

  /**
   * 潜行曲 ↔ 追击曲。
   *
   * 只在自由探索里切（剧本幕有自己的曲子/节奏）；进 chase 立刻切，甩掉 1.2s 后再切回，
   * 避免「视线一闪一闪」时两首来回淡入淡出。
   */
  private updateChaseBgm(chasing: boolean): void {
    if (this.phase !== 'explore') return;
    if (chasing) {
      this.chaseBgmReleaseAt = this.time.now + 1200;
      if (!this.chaseBgmOn) {
        this.chaseBgmOn = true;
        bgmManager.play('ch01KitchenChase');
      }
      return;
    }
    if (!this.chaseBgmOn) return;
    if (this.time.now < this.chaseBgmReleaseAt) return;
    this.chaseBgmOn = false;
    bgmManager.applySceneBinding();
  }

  /** 喊人：把召唤半径内的怪一起拉进追击（同一只怪只喊一次）。 */
  private callForHelp(caller: KitchenEnemy): void {
    const player = this.player;
    if (!player || this.provoked.has(caller.def.id)) return;
    this.provoked.add(caller.def.id);
    const targets = findAlarmTargets(
      this.enemies.map((enemy) => ({ id: enemy.def.id, position: enemy.position })),
      caller.def.id,
      caller.position,
    );
    for (const id of targets) {
      const other = this.enemies.find((enemy) => enemy.def.id === id);
      if (!other || other.phase === 'chase' || other.caught) continue;
      other.unit.provoke(player.position);
      this.provoked.add(id);
    }
  }

  /** 在所有世界推进和暂停分支之后绘制，切场/模态同帧撤掉原生层。 */
  private syncAlerts(): void {
    this.drawAlertMeter(this.time.now);
    this.drawChaseHints();
    if (!this.alertMeter?.visible || this.phase === 'expelled') this.alertText.value = '';
  }

  private drawChaseHints(): void {
    const graphics = this.chaseHints;
    if (!graphics) return;
    const enabled = !this.warping && this.alertMeter?.visible === true && this.phase !== 'expelled';
    const view = this.cameras.main.worldView;
    const plan = getViewportPlan();
    const player = this.player;
    const color = settings.colorAssist ? ASSIST_COLORS.critical : 0xff6157;
    const safe = this.mvvm.root.safeAreaInsets;
    // 先算「这一帧要画什么」的签名，并同步每只怪的警觉气泡（气泡每帧都要跟人）。
    // 签名没变（绝大多数时间是空闲/无追兵）就不 clear、不重画。
    const pointers: MapPoint[] = [];
    const marks: Array<
      | { readonly kind: 'seen'; readonly x: number; readonly y: number }
      | { readonly kind: 'pointer'; readonly x: number; readonly y: number; readonly angle: number }
    > = [];
    for (const enemy of this.enemies) {
      const x = enemy.position.x - view.x;
      const y = enemy.position.y - view.y;
      const belowHeader = y + enemy.bubbleOffsetY > ALERT_PLATE_TOP + safe.top + ALERT_PLATE_HEIGHT + 60;
      enemy.syncAlertBubble(enabled && belowHeader && x >= safe.left + 34 && x <= plan.designWidth - safe.right - 34);
      if (!enabled || !player || enemy.phase !== 'chase') continue;
      // 视野内脚下两枚向内的尖角，留出攻击环和脚底。雾中只提示方向。
      if (enemy.seen && x > safe.left + 64 && x < plan.designWidth - safe.right - 64 &&
          y > safe.top + 232 && y < plan.designHeight - safe.bottom - 360) {
        marks.push({ kind: 'seen', x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
        continue;
      }
      const hint = chasePointer(
        { x: player.position.x - view.x, y: player.position.y - view.y }, { x, y },
        plan.designWidth, plan.designHeight, safe,
      );
      if (!hint || pointers.some(p => Math.hypot(p.x - hint.x, p.y - hint.y) < 46)) continue;
      pointers.push(hint);
      marks.push({
        kind: 'pointer',
        x: Math.round(hint.x * 10) / 10,
        y: Math.round(hint.y * 10) / 10,
        angle: Math.round(hint.angle * 1000) / 1000,
      });
    }
    const key = `${enabled ? 1 : 0}|${color}|${marks.map(m =>
      m.kind === 'seen' ? `s${m.x},${m.y}` : `p${m.x},${m.y},${m.angle}`).join(';')}`;
    if (key === this.chaseHintsKey) return;
    this.chaseHintsKey = key;
    graphics.clear();
    for (const mark of marks) {
      if (mark.kind === 'seen') {
        graphics.fillStyle(color, 1);
        for (const side of [-1, 1]) {
          graphics.fillTriangle(
            mark.x + side * 62, mark.y - 5, mark.x + side * 62, mark.y + 19, mark.x + side * 40, mark.y + 7,
          );
        }
        continue;
      }
      const { x: px, y: py, angle } = mark;
      graphics.fillStyle(AVM_THEME.colors.background, 0.94);
      graphics.fillCircle(px, py, 23);
      graphics.fillStyle(color, 1);
      graphics.fillTriangle(px + Math.cos(angle) * 18, py + Math.sin(angle) * 18,
        px + Math.cos(angle + 2.3) * 17, py + Math.sin(angle + 2.3) * 17,
        px + Math.cos(angle - 2.3) * 17, py + Math.sin(angle - 2.3) * 17);
    }
  }

  /**
   * 地图级警觉条（屏幕层，顶部居中）。
   *
   * 分档变色：<25 青、<55 黄、<80 橙、≥80 红并呼吸；`reduced` 不做呼吸。
   * 对话/章节卡/结束态自动隐藏（HUD 的底部条也是同一套判定）。
   *
   * 2026-12-12 美化（WP4）：原来 y=116 正好落在页眉第三行（「任务 ›」标签）那一带，
   * 三行页眉 + 一根细条挤在一起。现在整块下移到页眉之下（`ALERT_PLATE_TOP`），
   * 并垫一块胶囊底衬（主题 `surface` + `border`，和「任务 ›」标签同一套语言），
   * 眼睛图标收进底衬里，不再悬在条外。
   */
  private drawAlertMeter(time: number): void {
    const graphics = this.alertMeter;
    const eye = this.alertEye;
    if (!graphics || !eye) return;
    // 扭曲转场期间必须收掉（AGENTS §2.28）：它是屏幕层，相机一拧就会跟着歪。
    // 旧实现只在 `enterBattleWithWarp()` 里关一次，这一行每帧又把它打开（2026-12-12 实机截图）。
    const visible =
      !this.ended &&
      this.phase !== 'done' &&
      this.phase !== 'failed' &&
      !this.cardVisible &&
      !this.dialogue &&
      !this.warping && !this.encountering && !this.strikePlaying && !this.mapOpen &&
      !this.menuModal?.open && !this.questPanel?.open && !this.tutorial?.active &&
      !this.answerModal?.open && !this.flightModal?.open;
    if (!visible) {
      // 隐藏态也是一次状态：只在「刚变成隐藏」那帧清一次，之后不再每帧 clear/setVisible。
      if (this.alertMeterKey !== 'hidden') {
        this.alertMeterKey = 'hidden';
        this.alertBorder?.clear();
        this.expelWarning?.setVisible(false);
        graphics.setVisible(false);
        eye.setVisible(false);
      }
      return;
    }

    const plan = getViewportPlan();
    const plateTop = ALERT_PLATE_TOP + this.mvvm.root.safeAreaInsets.top;
    const width = ALERT_BAR_WIDTH;
    const assist = settings.colorAssist;
    const stage = this.exposureStageValue.value;
    const height = assist ? 20 : stage === 'calm' ? ALERT_BAR_HEIGHT : 16;
    const warn = this.phase === 'explore' && stage === 'critical';
    const extra = warn ? (this.expelWarning?.width ?? 0) + 18 : 0;
    const plateWidth = ALERT_PLATE_PAD_LEFT + ALERT_EYE_SIZE + ALERT_EYE_GAP + width + ALERT_PLATE_PAD_RIGHT + extra;
    const plateX = plan.designWidth / 2 - plateWidth / 2;
    const x = plateX + ALERT_PLATE_PAD_LEFT + ALERT_EYE_SIZE + ALERT_EYE_GAP;
    const y = plateTop + (ALERT_PLATE_HEIGHT - height) / 2;
    const ratio = Math.max(0, Math.min(1, this.exposureValue.value / 100));
    const borderOn = this.phase === 'explore' && (stage === 'alert' || warn);
    // 脉冲（危急呼吸 / 追兵边线心跳）按时间连续变化，这两种状态下不缓存。
    const pulseOn = !assist && stage === 'critical' && !this.reduced;
    const key = `${plateTop}|${assist ? 1 : 0}|${stage}|${height}|${warn ? 1 : 0}|${extra}|${ratio}|${this.phase}`;
    if (!pulseOn && !borderOn && graphics.visible && key === this.alertMeterKey) return;
    this.alertMeterKey = key;

    this.alertBorder?.clear();
    this.expelWarning?.setVisible(false);
    graphics.setVisible(visible);
    eye.setVisible(visible);
    const color = assist ? ASSIST_COLORS[stage] :
      stage === 'critical' ? 0xff5a4a : stage === 'alert' ? 0xff9d4d : stage === 'nervous' ? 0xffd166 : 0x9be7c8;
    const pulse = !assist && stage === 'critical' && !this.reduced ? 0.55 + 0.45 * Math.abs(Math.sin(time / 220)) : 1;

    graphics.clear();
    if (warn) this.expelWarning?.setPosition(x + width + extra / 2, plateTop + ALERT_PLATE_HEIGHT / 2).setVisible(true);
    if (this.phase === 'explore' && (stage === 'alert' || warn)) this.drawAlertBorder(time, color, warn);
    // 胶囊底衬：把警觉条和页眉隔开（颜色只取主题令牌）。
    graphics.fillStyle(AVM_THEME.colors.surface, 0.88);
    graphics.fillRoundedRect(plateX, plateTop, plateWidth, ALERT_PLATE_HEIGHT, ALERT_PLATE_HEIGHT / 2);
    graphics.lineStyle(1, AVM_THEME.colors.border, 0.9);
    graphics.strokeRoundedRect(
      plateX + 0.5,
      plateTop + 0.5,
      plateWidth - 1,
      ALERT_PLATE_HEIGHT - 1,
      ALERT_PLATE_HEIGHT / 2,
    );
    // 轨道 + 填充 + 两道档位刻度（55% / 80%）。
    graphics.fillStyle(AVM_THEME.colors.surfaceHover, 1);
    graphics.fillRoundedRect(x, y, width, height, 5);
    if (ratio > 0) {
      graphics.fillStyle(color, 0.92 * pulse);
      graphics.fillRoundedRect(x, y, Math.max(6, width * ratio), height, 5);
    }
    if (assist) {
      // 警觉升高时斜纹加密，危急阶段改为交叉网纹，关闭亮度脉冲。
      const pitch = stage === 'nervous' ? 30 : 16;
      graphics.lineStyle(4, AVM_THEME.colors.background, 1);
      if (stage !== 'calm') {
        for (let dx = 6; dx + 12 < width * ratio; dx += pitch) {
          graphics.lineBetween(x + dx, y + height - 2, x + dx + 10, y + 2);
          if (stage === 'critical') graphics.lineBetween(x + dx, y + 2, x + dx + 10, y + height - 2);
        }
      }
      graphics.lineStyle(2, AVM_THEME.colors.text, 1);
      graphics.strokeRoundedRect(x, y, width, height, 5);
    }
    for (const mark of [0.55, 0.8]) {
      graphics.lineStyle(1, AVM_THEME.colors.textMuted, 0.55);
      graphics.lineBetween(x + width * mark, y - 2, x + width * mark, y + height + 2);
    }
    eye
      .setPosition(plateX + ALERT_PLATE_PAD_LEFT + ALERT_EYE_SIZE / 2, plateTop + ALERT_PLATE_HEIGHT / 2)
      .setAlpha(ratio > 0.01 ? 0.55 + 0.45 * pulse : 0.4)
      .setTint(stage === 'calm' ? 0xffffff : color);
  }

  /** 被追时的心跳：只在进入 chase 时开，退出就关。 */
  private updateHeartbeat(chasing: boolean): void {
    if (chasing === this.heartbeatOn) return;
    this.heartbeatOn = chasing;
    if (chasing) {
      audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.heartbeat, { volume: 0.5, loop: true });
    } else {
      audioDirector.stopLoop(CH01_KITCHEN_ASSET_KEYS.audio.heartbeat);
    }
  }

  private updateCones(dt: number): void {
    this.coneClock += dt;
    if (this.coneClock < 100) return;
    this.coneClock = 0;
    const graphics = this.cones;
    const player = this.player;
    if (!graphics || !player) return;
    graphics.clear();
    // 只画「你看得见」或「正在追你」的锥：巡逻从 5 只加到 10 只以后，
    // 全图锥一起画会糊成一片，也浪费射线预算。
    const cullDistance = this.room.tileSize * 14;
    for (const enemy of this.enemies) {
      const distance = Math.hypot(enemy.position.x - player.position.x, enemy.position.y - player.position.y);
      if (distance > cullDistance && enemy.phase !== 'chase') continue;
      const color =
        enemy.phase === 'chase' ? 0xff4d4d : enemy.phase === 'suspicious' ? 0xff9d4d : 0xffc96b;
      const alpha = enemy.phase === 'chase' ? 0.2 : enemy.phase === 'suspicious' ? 0.14 : 0.09;
      // 描边（2026-12-12 美化 WP4）：以前只有一层很淡的平涂，暖色锥落在暖色地砖上几乎读不出边界。
      // 描边用同一个色相、更高的 alpha；越紧张越实（追兵 > 起疑 > 巡逻）。
      // 老麦/老肯的淡青锥（`drawPairCones`）本来就是「淡青 + 描边」，两套色相在画面上必须分得开（§48）。
      const edgeAlpha = enemy.phase === 'chase' ? 0.6 : enemy.phase === 'suspicious' ? 0.46 : 0.32;
      // 敌人视锥也画成扇形：玩家视野已经是弧线了，再画格子会明显穿帮。
      const cone = castVisionPolygon(this.room, enemy.position, enemy.facingRad, {
        fovDeg: enemy.def.vision.fovDeg,
        range: enemy.def.vision.rangeTiles * this.room.tileSize,
        rays: 40,
      });
      if (cone.points.length < 3) continue;
      graphics.fillStyle(color, alpha);
      graphics.lineStyle(2, color, edgeAlpha);
      graphics.beginPath();
      graphics.moveTo(enemy.position.x, enemy.position.y);
      for (const point of cone.points) graphics.lineTo(point.x, point.y);
      graphics.closePath();
      graphics.fillPath();
      graphics.strokePath();
    }
    this.drawPairCones(graphics);
  }

  /**
   * 老麦/老肯的正面视锥（2026-12-09 邮件 254 第 1 条）。
   *
   * 用户原话：「在跟踪老麦和老肯的时候，和怪一样显示老麦和老肯的视野。」
   *
   * 三条口径：
   * - **同一套射线**：`castVisionPolygon` + `PAIR_VISION_FOV_DEG`/`PAIR_VISION_RANGE_TILES`
   *   与 `pairSpotsPlayer()` 的判定同源，画出来的锥就是真会认出你的范围；
   * - **只画看得见的人**：`pair.shown` 为假（还没进场/已经隐藏/正在淡出）就不画，
   *   否则第四幕会留下一条老肯的幽灵锥；
   * - **暂停语义跟敌人锥一致**：本函数只在世界推进段被调用，对话/菜单/冻结时整块
   *   Graphics 不再重画（画面停住），不会比敌人锥多活一帧。
   */
  private drawPairCones(graphics: Phaser.GameObjects.Graphics): void {
    if (!PAIR_CONE_PHASES.has(this.phase)) return;
    for (const pair of [this.pairMai, this.pairKen]) {
      if (!pair || !pair.shown) continue;
      const cone = castVisionPolygon(this.room, pair.position, facingToRadians(pair.facing), {
        fovDeg: PAIR_VISION_FOV_DEG,
        range: PAIR_VISION_RANGE_TILES * this.room.tileSize,
        rays: 36,
      });
      if (cone.points.length < 3) continue;
      graphics.fillStyle(PAIR_CONE_COLOR, 0.13);
      graphics.lineStyle(2, PAIR_CONE_COLOR, 0.28);
      graphics.beginPath();
      graphics.moveTo(pair.position.x, pair.position.y);
      for (const point of cone.points) graphics.lineTo(point.x, point.y);
      graphics.closePath();
      graphics.fillPath();
      graphics.strokePath();
    }
  }

  /**
   * 任务追踪标记（2026-12-12 邮件 uid=256 第 2 条）。
   *
   * 用户原话：「现在的蓝色圈加箭头在日常里出现画风太突兀，不要了。追踪改成以下形式：
   * 如果追踪目标在屏幕显示范围，则追踪目标上黄色五角星闪烁。如果追踪目标不在屏幕显示范围内，
   * 主角与追踪目标的连线和屏幕边界的交点上出现醒目的指向目标的蓝色三角荧光箭头并且闪烁。」
   *
   * 只有一条路径：追踪中的任务 → 它的 `target` → `QuestMarkers`（屏内星标 / 屏外边界箭头）。
   * `kitchenGuideTarget()` 不再是渲染入口，只负责「这一幕该自动追踪哪一条」（见 `autoTrackQuestId()`）。
   * 「屏幕内还是屏幕外」由 `quest-marker-geometry.ts` 按 `camera.worldView` 判定，场景不写这条 if。
   *
   * 每一帧在 `update()` 的最前面收敛一次（紧跟 `restoreControl()`）：
   * 那次之后有一串提前 return（菜单/卡面/对话/演出/转场/任务面板），
   * 只有放在这里才能保证「任何一种暂停都一定收掉标记」，不用每处都补一行。
   */
  private syncQuestMarkers(): void {
    // 教学期间保留任务标签，但不允许打开面板。
    this.questsAvailable.value = this.canOpenQuests() || this.tutorial?.active === true;
    // 任务表与追踪状态每帧收敛：换幕自动回主任务、目标点每帧重解析（老肯会走）。
    this.syncQuestTracking();
    const markers = this.questMarkers;
    const player = this.player;
    if (!markers || !player) {
      markers?.hide();
      return;
    }
    const blocked =
      this.dialogue !== null ||
      this.cardVisible ||
      this.strikePlaying ||
      this.warping ||
      this.ended ||
      this.menuModal?.open === true ||
      this.mapOpen ||
      this.answerModal?.open === true ||
      this.flightModal?.open === true ||
      // 任务面板是模态：开着时标记必须收掉（面板里的「追踪中」就是标记的状态说明）。
      this.questPanel?.open === true ||
      // 教学期间只突出操作目标，隐藏星标。
      this.tutorial?.active === true ||
      this.phase === 'expelled' ||
      this.phase === 'failed' ||
      this.phase === 'done';
    const quest = blocked ? null : trackedQuest(this.questViews, this.tracking.trackedId);
    const point = quest?.target ?? null;
    if (!quest || !point) {
      markers.hide();
      return;
    }
    markers.sync({
      player: player.position,
      target: point,
      anchor: this.questStarAnchor(quest, point),
      camera: this.cameras.main,
      safeInsets: this.mvvm.root.safeAreaInsets,
    });
  }

  /**
   * 星标钉在哪：老麦/老肯这类会走的角色抬到**头顶上方**（名字牌之上），
   * 静态点（传膳门/屏风/案台/草堆）浮在该点上方一点。
   *
   * 目标点本身是「脚底/物件中心」——直接画星会糊在脸上。屏幕内/外的判定看星标锚点
   * （`quest-marker-geometry.ts`：星被上边缘切掉时改画边界箭头），箭头方向仍指向目标点。
   */
  private questStarAnchor(quest: QuestView, point: MapPoint): MapPoint {
    const headTop = this.questTargetTop(quest);
    if (headTop !== null) return { x: point.x, y: headTop - QUEST_STAR_HEAD_PAD };
    return { x: point.x, y: point.y - QUEST_STAR_POINT_LIFT };
  }

  /** 动态目标的头顶高度；静态目标返回 null。 */
  private questTargetTop(quest: QuestView): number | null {
    if (quest.targetActor === 'ken') return this.pairKen?.topY ?? null;
    if (quest.targetActor === 'mai') return this.pairMai?.topY ?? null;
    if (quest.targetActor === 'xiaobai' && this.xiaobai) return this.xiaobai.getBounds().top;
    return null;
  }

  private syncQuestFeedback(): void {
    const ready = this.canOpenQuests();
    const current = this.questViews.find(row => row.status === 'active');
    this.questSummary.value = ready ? current?.detail ?? this.objective.value : '';
    // 失败分支也会收起指路。起疑超时或误躲别处，不能把收起指路播成成功。
    const missedHay = this.phase === 'haystack' && this.hidden !== 'hide.hay' &&
      (this.hidden !== null || this.stoveSuspectStarted);
    const rows = this.phase === 'expelled' || missedHay ? [] : this.questViews;
    this.questFeedback?.sync(rows, ready, this.mvvm.root.safeAreaInsets.top);
    // 只消费可操作帧。菜单、对话、演出收掉徽标，不代表离开了偷袭条件。
    this.backstabCue.sync(ready, this.attackState.value);
  }

  /** 每帧收敛任务快照与追踪状态（纯规则在 `src/story/quests.ts`）。 */
  private syncQuestTracking(): void {
    this.questViews = this.buildQuestViews();
    this.tracking = reconcileTracking(
      this.tracking,
      this.phase,
      this.questViews,
      this.autoTrackQuestId(this.questViews),
    );
  }

  /** 当前幕的任务列表：文案来自 `src/story/ch01-kitchen.ts`，坐标在这里解析。 */
  private buildQuestViews(): readonly QuestView[] {
    // 通关后回传膳门态：御膳房剧情任务已全部结束，不再挂探索/传膳门任务或指路星标。
    if (this.postgame) return [];
    const at = (point: { readonly x: number; readonly y: number } | null | undefined): string =>
      point ? `${Math.round(point.x)},${Math.round(point.y)}` : '';
    const key = `${this.phase}|${this.hidden ?? ''}|${this.stoveSuspectStarted ? 1 : 0}|${at(this.pairKen?.position)}|${at(this.pairMai?.position)}`;
    if (key === this.questViewsKey) return this.questViewsCache;
    this.questViewsKey = key;
    this.questViewsCache = kitchenQuestRows(this.phase, {
      hidden: this.hidden,
      suspectStarted: this.stoveSuspectStarted,
    }).map((row) => questView(KITCHEN_QUESTS[row.id], row.status, this.resolveQuestTarget(KITCHEN_QUESTS[row.id])));
    return this.questViewsCache;
  }

  /**
   * 自动追踪哪一条（换幕 / 玩家没手动选时）。
   *
   * 追踪剧情幕沿用 story 的「剧情指路」规则（`kitchenGuideTarget()`：跟队尾老肯、灶台幕指干草堆），
   * 其余幕取任务表里第一条「进行中且可追踪」的任务。两条口径在同一幕给出同一答案
   * （`test/quests.test.ts` 逐幕比对），这里只是把 §44 的剧情规则留在它自己的模块里，
   * 免得「是指老肯还是指老麦」这种判断又散回场景。
   */
  private autoTrackQuestId(quests: readonly QuestView[]): QuestId | null {
    const story = kitchenGuideTarget({
      phase: this.phase,
      hidden: this.hidden,
      suspectStarted: this.stoveSuspectStarted,
      disguised: this.disguised,
    });
    if (story === 'ken') return KITCHEN_QUEST_IDS.follow;
    if (story === 'hay') return KITCHEN_QUEST_IDS.hay;
    return primaryQuestId(quests);
  }

  /**
   * 任务目标 → 世界坐标。
   *
   * 三种写法：动态角色（老肯/老麦，每帧取）、地图物 id（屏风/草堆，坐标归房间数据）、
   * 格坐标（传膳门/案台/门前）。解析不到返回 null：面板显示「暂时不在场上」，
   * 标记先收起来，但**追踪状态保留**——人走回来标记就重新出现（报告里的取舍）。
   */
  private resolveQuestTarget(def: QuestDef): MapPoint | null {
    if (def.targetActor === 'ken') return this.guideTargetPoint('ken');
    if (def.targetActor === 'mai') return this.pairMai?.position ?? null;
    // 草堆的坐标一直由 `guideTargetPoint()` 从房间数据里取（旧指路规则的同一份口径）。
    if (def.targetRef === 'hide.hay') return this.guideTargetPoint('hay');
    if (def.targetRef !== undefined) {
      const hide = this.room.hides?.find((item) => item.id === def.targetRef);
      if (hide) return tileCenter(this.room, hide.at[0], hide.at[1]);
      const interactable = this.room.interactables.find((item) => item.id === def.targetRef);
      if (interactable) return tileCenter(this.room, interactable.at[0], interactable.at[1]);
      return null;
    }
    if (def.targetTile) return tileCenter(this.room, def.targetTile[0], def.targetTile[1]);
    return null;
  }

  /** 现在能不能打开任务面板：对话/卡面/演出/转场/菜单/地图/结束一律不行（邮件第 3 条）。 */
  private canOpenQuests(): boolean {
    return (
      // 通关后回传膳门态没有剧情任务（邮件 uid=266）：任务表为空，任务入口也不亮。
      !this.postgame &&
      // startFromPhase 延迟 180 ms，之前的 intro 占位不能当作已经玩过探索幕。
      this.phase !== 'intro' &&
      !this.promptPending && !this.beatLock && !this.doorOpening && !this.encountering &&
      this.dialogue === null &&
      !this.cardVisible &&
      !this.strikePlaying &&
      !this.warping &&
      !this.ended &&
      this.menuModal?.open !== true &&
      !this.mapOpen &&
      this.answerModal?.open !== true &&
      this.flightModal?.open !== true &&
      this.exitModal?.open !== true &&
      this.questPanel?.open !== true &&
      // 教学期间不再打开任务面板。
      this.tutorial?.active !== true &&
      // 被吐出梦域时仍可翻任务（那一条没有目标点，正好展示「置灰 + 原因」）；
      // 失败卡 / 结束卡盖在上面时不行——那时底部操作条都收掉了。
      this.phase !== 'failed' &&
      this.phase !== 'done'
    );
  }

  /**
   * 左上角目标区 → 任务面板。
   *
   * 打开前把任务表再收敛一次（面板拿的是快照）；面板开着时 `update()` 早退，世界不动。
   * 点「追踪/停止追踪」交回 `withManualToggle()`——同一时刻只能追一条、手动停止不被自动追踪顶回来，
   * 两条规则都在 `src/story/quests.ts` 里。
   */
  private openQuests(): void {
    if (!this.canOpenQuests()) return;
    this.syncQuestTracking();
    this.questPanel = openQuestPanel(this.mvvm, {
      location: '御膳房',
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
      },
    });
  }

  /** 先更新目标判定再冻结；不打断剧情、躲藏、伪装或限时窗口。 */
  private offerLesson(): void {
    const guide = this.tutorial;
    if (!guide || !settings.dormHints || this.postgame || this.phase !== 'explore' || this.hidden || this.stealthDisguisedFlag.value ||
        !this.canOpenQuests() || this.mvvm.modal.top !== null) return;
    const id = kitchenLesson({
      opening: !this.retried && !this.restore,
      moved: this.moveSpeed > 0, nearWall: this.sneakReady.value,
      attack: this.attackState.value, chasing: this.wasChasing,
    }, step => this.missingLessons.has(step) || hasSeenTutorial(step, this.preview));
    if (!id) return;
    this.lesson = id;
    const text = kitchenInstruction(id, isTouchUi(), this.lookSide);
    const end = (completed: boolean) => {
      if (completed) markTutorialSeen(id, { preview: this.preview });
      else this.missingLessons.add(id);
      this.lesson = null;
      guide.hide();
      this.restoreControl();
    };
    const finish = () => end(true);
    const onMissing = () => end(false);
    if (id === 'kitchen.map') {
      guide.show({ target: 'stage-header-map', text, onMissing, onActivate: () => {
        this.openMap(finish);
        if (!this.mapOpen) onMissing();
      } });
    } else if (id === 'kitchen.look') {
      guide.show({ text, onMissing, target: () => {
        const { designWidth, designHeight } = getViewportPlan();
        const side = this.lookSide;
        const half = designWidth / 2;
        return { x: side === 'right' ? half + 8 : 24, y: designHeight * 0.35,
          width: side === 'both' ? designWidth - 48 : half - 32, height: designHeight * 0.25 };
      }, onDrag: (dx, dy) => {
        this.updateMovement(0, { x: dx, y: dy });
        this.updateVision(100);
      }, onRelease: () => { if (guide.active) finish(); } });
    } else if (id === 'kitchen.sneak') {
      guide.show({ target: 'kitchen-key-sneak', text, onMissing, keys: ['ShiftLeft', 'ShiftRight'], onActivate: () => {
        this.toggleSneak();
        if (this.sneak) finish();
      } });
    } else {
      // 只确认动作含义，不代玩家开战。保留遮罩吃掉双击，并让敌人继续停在原地。
      let confirmed = false;
      guide.show({ target: 'kitchen-key-attack', text, onMissing, keys: [`Key${BACKSTAB_KEY}`], onActivate: () => {
        if (confirmed) return;
        confirmed = true;
        audioDirector.playClick();
        this.time.delayedCall(450, finish);
      } });
    }
    this.restoreControl();
  }

  /** 指引目标的世界坐标。`ken` 取**队尾的老肯**（AGENTS §44），`hay` 取草堆的躲藏格。 */
  private guideTargetPoint(target: KitchenGuideTarget): MapPoint | null {
    if (target === 'ken') return this.pairKen?.position ?? null;
    const hay = this.room.hides?.find((item) => item.id === 'hide.hay');
    return hay ? tileCenter(this.room, hay.at[0], hay.at[1]) : null;
  }

  private drawAlertBorder(time: number, color: number, critical: boolean): void {
    const g = this.alertBorder;
    if (!g) return;
    const plan = getViewportPlan();
    const pulse = this.reduced || settings.colorAssist ? 1 : 0.65 + 0.35 * Math.sin(time / (critical ? 155 : 255));
    for (const x of [6, plan.designWidth - 6]) {
      const center = plan.designHeight / 2;
      for (const side of [-1, 1]) {
        const y = center + side * 12;
        const end = y + side * (critical ? 112 : 72);
        g.lineStyle(18, color, 0.16 * pulse).lineBetween(x, y, x, end);
        g.lineStyle(5, color, 0.9 * pulse).lineBetween(x, y, x, end);
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * 警觉满格：被驱逐出梦域（跟小白说话才能重新进去）
   * ------------------------------------------------------------------ */

  /**
   * 警觉度满格 → 被梦域吐出去。
   *
   * 不是失败卡、也不进战斗：屏幕压黑 → 只能「跟小白说话」→ 她把你送回来。
   * 回来的落点是**地图入口**（柴房 (6,55)，2026-12-11 邮件 255 第 5 条第 5 款），
   * 警觉清零、怪全部复位、给 2.5s 宽限。台词与黑幕照旧（已有叙事）。
   */
  private expel(): void {
    if (this.ended || this.phase !== 'explore') return;
    // 已经在进战斗（被抓 220ms 延迟 + 扭曲 550ms）时不能再插一脚「被驱逐」：
    // 两者都会切场景，撞在一起会留下一个半死的场景（2026-11-29 实测）。
    if (this.encountering || this.warping || this.strikePlaying) return;
    this.wasChasing = false;
    this.lostNoticeUntil = 0;
    this.chaseBgmReleaseAt = 0;
    this.updateChaseBgm(false);
    this.alarm?.destroy();
    this.alarm = null;
    this.phase = 'expelled';
    this.expelledFlag.value = true;
    this.sneak = false;
    this.sneakOn.value = false;
    this.player?.setCrouch(false);
    this.joystick?.setEnabled(false);
    this.interactAvailable.value = false;
    this.backstabAvailable.value = false;
    this.attackFx?.hide();
    this.highlightRing?.setVisible(false);
    audioDirector.stopLoop(CH01_KITCHEN_ASSET_KEYS.audio.heartbeat);
    this.heartbeatOn = false;
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.transform, { volume: 0.38, rate: 0.7 });
    this.cameras.main.flash(this.reduced ? 120 : 320, 236, 240, 255);

    const plan = getViewportPlan();
    const veil = this.add
      .rectangle(plan.designWidth / 2, plan.designHeight / 2, plan.designWidth, plan.designHeight, 0x05060a, 1)
      .setAlpha(0)
      .setScrollFactor(0)
      .setDepth(SCREEN_LAYERS.letterbox - 10);
    this.expelVeil = veil;
    this.tweens.add({
      targets: veil,
      alpha: 0.9,
      duration: this.reduced ? 120 : 460,
      delay: this.reduced ? 0 : 140,
    });
    this.expelHint = makeSceneText(this, 0, 0, '梦境排斥', {
      size: 40,
      color: GOLD,
      depth: SCREEN_LAYERS.letterbox + 10,
      stroke: 4,
    })
      .setScrollFactor(0)
      .setVisible(false);
    this.exposureValue.value = 100;
    this.exposureStageValue.value = 'critical';
    this.objective.value = KITCHEN_OBJECTIVES.expelled;
    this.updateExpelHint();
  }

  private updateExpelHint(): void {
    const hint = this.expelHint;
    if (!hint) return;
    const plan = getViewportPlan();
    hint
      .setPosition(plan.designWidth / 2, plan.designHeight / 2)
      .setVisible(true);
  }

  private startExpelDialogue(): void {
    if (this.phase !== 'expelled' || this.dialogue) return;
    this.expelHint?.setVisible(false);
    this.startDialogue(KITCHEN_NODES.expelled.lines, () => this.reenter());
  }

  /** 被小白重新送进梦域：清警觉、复位怪物、回检查点、给一段宽限。 */
  private reenter(): void {
    const veil = this.expelVeil;
    this.expelVeil = null;
    if (veil) {
      this.tweens.add({
        targets: veil,
        alpha: 0,
        duration: this.reduced ? 80 : 320,
        onComplete: () => veil.destroy(),
      });
    }
    this.expelHint?.destroy();
    this.expelHint = null;

    this.exposure = initialExposure();
    this.exposureValue.value = 0;
    this.exposureStageValue.value = 'calm';
    this.provoked.clear();
    for (const enemy of this.enemies) enemy.unit.reset();
    this.hidden = null;
    this.haystackReady = false;
    this.attackTarget = null;
    this.gazeGraceUntil = this.time.now + REENTRY_GRACE_MS;

    /**
     * 落点 = **地图入口**（2026-12-11 邮件 255 第 5 条第 5 款）：
     * 「未被追到但一直暴露在敌方视野，导致警觉条拉满：探索失败，回到地图入口重新开始。」
     *
     * 旧实现回 `gateOpen ? (15,6) : spawn`（检查点）；用户这次要的是「探索失败」的惩罚感，
     * 所以一律回柴房入口 (6,55)，把已经摸过的路重走一遍。暗幕记忆（`explored`）不回退，
     * 地形还是亮的——只是人回到起点。
     */
    const checkpoint = this.room.spawn.at;
    const at = tileCenter(this.room, checkpoint[0], checkpoint[1]);
    this.player?.moveTo(at, 'up', false, 0);
    this.player?.display?.setAlpha(1);
    this.headingRad = -Math.PI / 2;
    this.phase = 'explore';
    this.expelledFlag.value = false;
    // 通关后回传膳门态被逐出再回来：目标仍是通关目标（不退回普通探索目标，也不写 kitchen.explore）。
    this.objective.value = this.postgame ? KITCHEN_OBJECTIVES.postgame : KITCHEN_OBJECTIVES.explore;
    this.restoreControl();
    this.cameras.main.flash(this.reduced ? 80 : 260, 255, 255, 255);
    this.updateVision(1000);
    this.updateCones(100);
  }

  private beginExpelPreview(): void {
    this.phase = 'explore';
    this.objective.value = KITCHEN_OBJECTIVES.explore;
    this.exposure = { value: 100, unseenMs: 0 };
    this.expel();
  }

  private updateNear(): void {
    const active =
      (this.phase === 'explore' ||
        this.phase === 'gate' ||
        this.phase === 'hide' ||
        this.phase === 'pair' ||
        // 回灶台端菜（2026-12-11 邮件 255 第 2 条）：这一幕要有 [E]「端起脆皮鸡」。
        this.phase === 'return' ||
        this.phase === 'haystack') &&
      !this.dialogue &&
      !this.cardVisible &&
      !this.ended;

    if (this.sneakHintUntil > 0 && this.time.now > this.sneakHintUntil) {
      this.sneakHintUntil = 0;
      this.sneakHint.value = '';
    }

    if (!active || !this.player) {
      this.interactAvailable.value = false;
      this.backstabAvailable.value = false;
      this.attackLabel.value = interactHint(attackVerbFor('none'), BACKSTAB_KEY);
      this.attackState.value = 'none';
      this.sneakReady.value = false;
      // 按钮灰掉了，但文案不能留着上一幕的：第四幕底部挂着「端起黄金脆皮鸡」
      // 就是忘在这里复位（2026-12-11 邮件 255 实机截图发现）。
      this.interactLabel.value = interactHint('交互');
      this.attackFx?.hide();
      this.highlightRing?.setVisible(false);
      return;
    }

    if (this.hidden) {
      this.interactLabel.value = interactHint('离开');
      this.interactAvailable.value = true;
      /**
       * 草堆里等老肯走过来时，玩家仍然是「已躲藏」，但攻击键已经可以偷袭。
       * 旧实现把这条路径整个跳过了，按钮挂着「攻击」却按 K 直接放倒老肯——
       * A08 把状态、文案与头顶徽标一起补上（不改 `haystackReady` 的判定）。
       */
      const ken = this.haystackReady ? this.pairKen : null;
      const state: AttackFeedbackState = ken ? 'backstab' : 'none';
      this.backstabAvailable.value = ken !== null;
      this.attackLabel.value = interactHint(attackVerbFor(state), BACKSTAB_KEY);
      this.attackState.value = state;
      this.attackFx?.sync(ken?.name ?? null, state, ken?.position ?? null);
      this.syncHideMarker();
      this.highlightRing?.setVisible(false);
      return;
    }

    this.syncHideMarker();
    this.sneakReady.value = !this.sneak && !this.hidden && canStartSneak(this.room, this.player.position);

    // 回灶台这一幕只做「端菜」这一件事：草堆/橱柜/屏风不参与，
    // 免得玩家端菜路上顺手钻进草堆（旧实现这条路本来也没拦，多一层干扰）。
    const hide = this.phase === 'return' ? null : this.findNearHide();
    // 躲藏窗口里只提示"躲哪"，别再叠一个"查看传膳门"——两个 [E] 同时挂在屏幕上只会让人犹豫。
    const item = hide || this.phase === 'hide' ? null : this.findNearInteractable();
    /**
     * 地面掉落物（仅入包失败兜底时存在）优先于宝箱，低于剧情交互：
     * 有躲藏点或地图交互物时先让它们（gate / stove / hide 的优先级一个字不动），
     * 只有玩家站在「没有别的可互动的东西」的位置、且够得着兜底掉落时，才把它当交互目标。
     * 正常背刺直接入包、不落地，`groundDrops` 为空时这里不产生任何交互。
     */
    const drop = hide || item || this.phase === 'hide' ? null : this.findNearGroundDrop();
    const chest = hide || item || drop ? null : this.findNearChest();
    this.attackTarget = this.findAttackTarget();
    /**
     * 攻击反馈的唯一来源（A08）：先让 `resolveEngagement()` 算出「这一下会怎样」，
     * 再把同一个 `reason` 同时喂给底部按钮（动作 + 颜色）和头顶徽标（目标 + 状态）。
     * 不在 UI 侧重新判背后/警觉/先手，反馈与按下 K 的结算不会分叉。
     */
    const engagement = this.attackTarget ? this.engagementFor(this.attackTarget) : null;
    // 草堆偷袭老肯是剧本节拍（不经过 `findAttackTarget`），它固定是「可偷袭」。
    const state: AttackFeedbackState = this.haystackReady
      ? 'backstab'
      : attackStateFromReason(engagement?.reason ?? null);
    this.backstabAvailable.value = this.attackTarget !== null || this.haystackReady;
    this.attackLabel.value = interactHint(attackVerbFor(state), BACKSTAB_KEY);
    this.attackState.value = state;

    if (hide) {
      const label = KITCHEN_HIDE_PROMPTS[hide.id as keyof typeof KITCHEN_HIDE_PROMPTS] ?? '躲藏';
      this.interactLabel.value = interactHint(label);
      this.interactAvailable.value = true;
      const marker = hide.marker ?? hide.at;
      const at = tileCenter(this.room, marker[0], marker[1]);
      this.showInteractRing(at);
    } else if (item) {
      const label =
        this.postgame && item.id === 'gate'
          ? KITCHEN_RETURN_CINING_LABEL
          : item.id in KITCHEN_INTERACTABLE_PROMPTS
            ? KITCHEN_INTERACTABLE_PROMPTS[item.id as KitchenInteractableId]
            : '交互';
      this.interactLabel.value = interactHint(label);
      this.interactAvailable.value = true;
      const at = interactableCenter(this.room, item);
      this.showInteractRing(at);
    } else if (drop) {
      // 名字 × 数量写在掉落物上方的世界层提示里（按钮那条 258px 放不下两种物品名）。
      this.interactLabel.value = interactHint('拾取掉落');
      this.interactAvailable.value = true;
      this.showInteractRing({ x: drop.position.x, y: drop.position.y + 6 });
    } else if (chest) {
      this.interactLabel.value = interactHint('打开宝箱');
      this.interactAvailable.value = true;
      this.showInteractRing(chest.position);
    } else {
      this.interactLabel.value = interactHint('交互');
      this.interactAvailable.value = false;
      this.highlightRing?.setVisible(false);
    }

    /**
     * 头顶徽标：只写「锁定了谁 + 现在什么状态」。
     *
     * 动作名与键位已经由底部攻击键承担（桌面 `[K] 偷袭` / 触屏 `偷袭`），
     * 世界层不再重复同一句动作文案。草堆偷袭老肯走剧本节拍，同样给老肯挂徽标。
     */
    if (this.haystackReady && this.pairKen) {
      this.attackFx?.sync(this.pairKen.name, 'backstab', this.pairKen.position);
    } else {
      this.attackFx?.sync(
        this.attackTarget?.displayName ?? null,
        state,
        this.attackTarget?.position ?? null,
      );
    }
  }

  /**
   * 这一只目标的结算预览（A08）。
   *
   * 只把场景已有的输入交给唯一判定 `resolveEngagement()`：UI 读它的 `reason`，
   * 按下 K 时 `onAttack()` 也读同一个结果。**不要**在这里另写背后/警觉的 if。
   */
  private engagementFor(enemy: KitchenEnemy): Engagement | null {
    const player = this.player;
    if (!player) return null;
    return resolveEngagement({
      enemy: enemy.position,
      enemyFacingRad: enemy.facingRad,
      player: player.position,
      alert: enemy.alertValue,
      phase: enemy.phase,
      tileSize: this.room.tileSize,
    });
  }

  /**
   * 第二幕的躲藏窗口：门还没开，玩家得在「他们进来」之前钻进屏风后。
   *
   * 只把地形照亮不够——「躲起来」三个字等于没说（2026-12-06 邮件 242 用户原话：
   * 「剧情没有明确提示让他躲哪里去」）。所以这里有**两件东西**：
   * 1. 屏风正面一条常驻的金色标记「◆ 躲到屏风后」（右对齐，不会被屏幕右缘裁掉）；
   * 2. 躲藏格上一圈脉动的金圈——走近了只剩金圈与右下交互按钮（A07 去重，世界文字已删）。
   *
   * 只在这一幕、还没躲进去、没有对话/卡面/演出时显示；其余状态一律收掉，
   * 免得它留在草堆幕或结束卡背后。
   */
  private syncHideMarker(): void {
    const text = this.hideMarkerText;
    const ring = this.hideMarkerRing;
    if (!text || !ring) return;
    const screenAct =
      this.phase === 'hide' &&
      !this.hidden &&
      !this.dialogue &&
      !this.cardVisible &&
      !this.ended &&
      !this.doorOpening;
    /**
     * 灶台幕（2026-12-06）：目标写着「躲进干草堆」，就得有个东西指着那堆草。
     * 草堆在灶房西南角、离灶台 11 格，不标出来玩家只会看见一片黑。
     */
    const hayAct =
      this.phase === 'haystack' &&
      !this.hidden &&
      !this.dialogue &&
      !this.cardVisible &&
      !this.ended &&
      !this.stoveSuspectStarted;
    /**
     * 回灶台端菜（2026-12-11 邮件 255 第 2 条）：目标写着「去灶台端起黄金脆皮鸡」，
     * 案台上那盘鸡也得有个东西指着——和草堆金标同一个道理。
     * 端起之后（`foodTaken`）就没得指了，直接收掉。
     */
    const fetchAct =
      this.phase === 'return' &&
      !this.foodTaken &&
      !this.dialogue &&
      !this.cardVisible &&
      !this.ended;
    if (!screenAct && !hayAct && !fetchAct) {
      text.setVisible(false);
      ring.setVisible(false);
      this.hideMarkerTween?.remove();
      this.hideMarkerTween = null;
      return;
    }
    if (fetchAct) {
      const tray = this.room.interactables.find((item) => item.id === KITCHEN_FETCH_FOOD_ID);
      if (!tray) {
        text.setVisible(false);
        ring.setVisible(false);
        return;
      }
      const at = tileCenter(this.room, tray.at[0], tray.at[1]);
      // 走到够得着的地方就把金标收掉：这时由 [E] 提示接手，
      // 两个「端起黄金脆皮鸡」叠在人物头顶只会糊成一团（2026-12-11 实机截图里很难读）。
      const player = this.player;
      const near =
        player !== null &&
        Math.hypot(player.position.x - at.x, player.position.y - at.y) <= (tray.radius ?? 0);
      ring.setPosition(at.x, at.y + 18).setVisible(true);
      text
        .setOrigin(0.5, 0.5)
        .setText(KITCHEN_FETCH_FOOD_MARKER)
        .setPosition(at.x, at.y - 150)
        .setVisible(!near);
      this.pulseHideMarker(text, ring);
      return;
    }
    if (hayAct) {
      const hay = this.room.hides?.find((item) => item.id === 'hide.hay');
      if (!hay) {
        text.setVisible(false);
        ring.setVisible(false);
        return;
      }
      const at = tileCenter(this.room, hay.at[0], hay.at[1]);
      ring.setPosition(at.x, at.y + 18).setVisible(true);
      text
        .setOrigin(0, 0.5)
        .setText(KITCHEN_HIDE_HAY_MARKER)
        .setPosition(at.x + 96, at.y - 190)
        .setVisible(true);
      this.pulseHideMarker(text, ring);
      return;
    }
    const hide = this.room.hides?.find((item) => item.id === 'hide.screen');
    if (!hide) {
      text.setVisible(false);
      ring.setVisible(false);
      return;
    }
    const at = tileCenter(this.room, hide.at[0], hide.at[1]);
    ring.setPosition(at.x, at.y + 18).setVisible(true);
    // 标记贴着屏风朝玩家那一侧：屏风是挡路的 `#`，从躲藏格往西找最近的一列墙。
    const anchor = this.hideMarkerAnchor(at);
    text
      .setOrigin(1, 0.5)
      .setText(KITCHEN_HIDE_SCREEN_MARKER)
      .setPosition(anchor.x, anchor.y)
      .setVisible(true);
    this.pulseHideMarker(text, ring);
  }

  /** 躲藏标记的脉动（reduced-motion 只留静态）。 */
  private pulseHideMarker(
    text: Phaser.GameObjects.Text,
    ring: Phaser.GameObjects.Ellipse,
  ): void {
    if (this.reduced || this.hideMarkerTween) return;
    // 和准备阶段的「◆ 翻找」同一套手感。
    this.hideMarkerTween = this.tweens.add({
      targets: [text, ring],
      alpha: { from: 1, to: 0.45 },
      duration: 720,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /**
   * 标记锚点：躲藏格西侧最近的一列墙（屏风）的**左沿**再收 24px。
   *
   * 标记是右对齐的，所以文字往左长、字尾正好停在屏风边上——既指着屏风，
   * 又不会被屏幕右缘裁掉（邮件 242 的旧提示就被裁了半句）。
   * 不用魔法列号：屏风是 ASCII 里的 `#`，换位置时标记会自己跟过去。
   */
  private hideMarkerAnchor(at: MapPoint): MapPoint {
    const tile = worldToTile(this.room, at);
    if (!tile) return { x: at.x, y: at.y - 150 };
    for (let col = tile.col - 1; col >= 0; col -= 1) {
      const line = this.room.ascii[tile.row];
      if (line?.[col] === '#') {
        return {
          x: this.room.origin.x + col * this.room.tileSize - 24,
          y: at.y - 140,
        };
      }
    }
    return { x: at.x, y: at.y - 140 };
  }

  /**
   * 交互目标只留金圈：动作名与键位统一在右下交互按钮（A07 去重）。
   *
   * 2026-12-14 之前这里还会在世界坐标 `at + (69, -108)` 再画一行同名文字
   * （桌面 `[E] 查看传膳门`）。它和右下按钮重复，而且叠在主角头/胸口；
   * 寝室 2026-12-12 已按同一规则删掉世界文字，御膳房在 A07 补上。
   * 远距离指引不走这里：屏风 / 案台的「◆ …」标记在 `syncHideMarker()`。
   */
  private showInteractRing(at: MapPoint): void {
    this.highlightRing
      ?.setPosition(at.x, at.y + 16)
      .setVisible(true);
  }

  private findNearHide(): HideDef | null {
    const player = this.player;
    if (!player) return null;
    let best: HideDef | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const hide of this.room.hides ?? []) {
      const at = tileCenter(this.room, hide.at[0], hide.at[1]);
      const distance = Math.hypot(player.position.x - at.x, player.position.y - at.y);
      if (distance <= 165 && distance < bestDistance) {
        best = hide;
        bestDistance = distance;
      }
    }
    return best;
  }

  private findNearInteractable(): InteractableDef | null {
    const player = this.player;
    if (!player) return null;
    const item = findInteractableNear(this.room, player.position);
    if (!item) return null;
    // 端菜点只在「回灶台」那一幕活着（`phase === 'return'`）。它单独摆在案台边，
    // 附近没有别的交互物，所以「最近的这个不活」直接等于「这一幕没有交互」。
    return this.interactableActive(item.id) ? item : null;
  }

  /**
   * 这一幕里哪些交互物是活的。
   *
   * 唯一例外是端菜点 `stove.tray`：案台边在别的幕也有东西可看，但「端起黄金脆皮鸡」
   * 只属于 `return` 这一幕（2026-12-11 邮件 255 第 2 条；按钮上显示「端起脆皮鸡」，
   * 5 个字才装得进 168 宽的按钮）。其余一律照旧。
   */
  private interactableActive(id: string): boolean {
    if (id === KITCHEN_FETCH_FOOD_ID) return this.phase === 'return' && !this.foodTaken;
    return true;
  }

  /**
   * 攻击键当前选中的目标（2026-12-11 邮件 255 第 5 条）。
   *
   * **只负责「2.2 格内最近的一只」**：背刺要贴背（1.2 格）、主动攻击要够得着（2.2 格），
   * 两个范围都写进 `src/map/core/stealth.ts` 的常量，别在这里再写一份距离。
   * 到底算 stealth 还是 battle 由 `resolveEngagement()` 在按下 K 时判，选中阶段不区分。
   *
   * 只在自由探索里给目标：剧本幕（躲屏风/跟随/端菜/伪装）有自己的判负与交互，
   * 草堆里对老肯的「偷袭」走 `haystackReady` 的剧本节拍，不经过这里。
   */
  private findAttackTarget(): KitchenEnemy | null {
    const player = this.player;
    if (!player || this.disguised || this.stealthDisguised) return null;
    if (this.phase !== 'explore') return null;
    let best: KitchenEnemy | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const enemy of this.enemies) {
      const distance = Math.hypot(
        enemy.position.x - player.position.x,
        enemy.position.y - player.position.y,
      );
      if (distance > ATTACK_RANGE_TILES * this.room.tileSize) continue;
      if (distance < bestDistance) {
        best = enemy;
        bestDistance = distance;
      }
    }
    return best;
  }

  private onInteractKey(event: KeyboardEvent): void {
    event.preventDefault();
    // 系统按键重复（按住 E）不是新的一次交互：进藏后 450ms 保护期一过，
    // 重复的 keydown 会立刻把人「出藏」，看起来像按键失灵。
    if (event.repeat) return;
    if (this.mvvm.modal.top !== null) return;
    if (this.menuModal?.open === true) return;
    // 任务面板或教学期间不处理世界快捷键。
    if (this.questPanel?.open === true || this.tutorial?.active === true) return;
    this.interact();
  }

  private onBackstabKey(event: KeyboardEvent): void {
    event.preventDefault();
    // 按住 K 的系统重复不能变成连击/重复开战。
    if (event.repeat) return;
    if (this.mvvm.modal.top !== null) return;
    if (this.menuModal?.open === true) return;
    // 任务面板或教学期间不处理世界快捷键。
    if (this.questPanel?.open === true || this.tutorial?.active === true) return;
    this.onBackstab();
  }

  private onSneakKey(event: KeyboardEvent): void {
    event.preventDefault();
    // Shift 是开关：系统重复会把「按下」翻成「关掉→再打开」，
    // 按住不放时潜行会来回闪；只认真正的第一次 keydown。
    if (event.repeat) return;
    if (this.mvvm.modal.top !== null) return;
    if (this.menuModal?.open === true) return;
    // 任务面板或教学期间不处理世界快捷键。
    if (this.questPanel?.open === true || this.tutorial?.active === true) return;
    this.toggleSneak();
  }

  private onAdvanceKey(event: KeyboardEvent): void {
    event.preventDefault();
    // 按住回车/空格会按系统重复一路跳过台词与卡面；推进只认第一次按下。
    if (event.repeat) return;
    if (this.mvvm.modal.top !== null) return;
    if (this.menuModal?.open === true || this.mapOpen) return;
    if (this.questPanel?.open === true || this.tutorial?.active === true) return;
    if (this.cardVisible) {
      this.finishCard();
      return;
    }
    if (this.dialogue) {
      this.advanceDialogue();
      return;
    }
    if (this.phase === 'expelled') {
      this.startExpelDialogue();
      return;
    }
    if (this.interactAvailable.value) this.interact();
  }

  private onScenePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.tutorial?.active) return;
    // Compose 控件（顶栏按钮 / 底栏操作键 / 弹窗）和原生摇杆都不算“点画面推进”。
    if (isPointerOnUiControl(this, pointer) || this.joystick?.containsPointer(pointer) === true) {
      return;
    }
    if (this.dialogueVisible.value) {
      this.reading.begin(pointer);
      return;
    }
    if (this.cardVisible) {
      this.finishCard();
      return;
    }
    if (this.phase !== 'explore' || !this.joystick?.isEnabled || this.mapOpen) return;
    if (!pointer.wasTouch && pointer.button !== 0) return;
    // 连禁用键、伪装占位、按键间隙也隔离，布局和安全区变化时随容器走。
    // 单手扇形的观察空白侧在另一只手，按钮区包围盒仍整块隔离，隐藏占位/间隙不发起观察。
    if (isPointerOnUiControl(this, pointer, ['stage-header', 'kitchen-controls'])) return;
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

  private toggleSneak(): void {
    if (this.menuModal?.open === true || this.mapOpen) return;
    if (this.ended || this.dialogue || this.cardVisible || this.phase === 'expelled') return;
    if (this.sneak) {
      this.setSneak(false);
      return;
    }
    const player = this.player;
    if (!player) return;
    // 「潜行限制在墙边」：不在掩体边按不出潜行，给一句明确提示。
    if (!canStartSneak(this.room, player.position)) {
      this.flashSneakHint('贴着墙才能潜行');
      return;
    }
    this.setSneak(true);
  }

  private setSneak(on: boolean): void {
    if (this.sneak === on) return;
    this.sneak = on;
    this.sneakOn.value = on;
    this.player?.setCrouch(on);
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.stepB, {
      volume: on ? 0.35 : 0.3,
      rate: on ? 1.15 : 1.05,
    });
  }

  private flashSneakHint(text: string): void {
    audioDirector.action('reject');
    this.sneakHint.value = text;
    this.sneakHintUntil = this.time.now + SNEAK_HINT_MS;
  }

  private interact(): void {
    if (this.menuModal?.open === true || this.mapOpen) return;
    if (this.exitModal?.open === true || this.answerModal?.open === true || this.flightModal?.open === true) return;
    if (this.ended || this.dialogue || this.cardVisible) return;
    // 演出/转场期间世界是冻结的：`restoreControl()` 已经把这些状态算作「压着」，
    // 交互入口也要用同一套闸门，否则串帧/扭曲里还能进藏、开对话。
    if (this.warping || this.strikePlaying || this.encountering || this.doorOpening || this.beatLock) return;
    // 被驱逐出梦域：唯一能做的事就是跟小白说话，然后重新进去。
    if (this.phase === 'expelled') {
      this.startExpelDialogue();
      return;
    }
    if (this.hidden) {
      /**
       * 双击兜底：玩家连按两下 E 会「进藏 → 立刻出藏」，
       * 然后 4 秒窗口到点判负，看起来就像按键失灵。给一个 450ms 保护期。
       */
      if (this.time.now < this.hideCooldownUntil) return;
      audioDirector.action('interact');
      this.exitHide();
      return;
    }
    // 通关后回传膳门态照常可用躲藏点（与普通探索同一套逻辑；剧情躲藏幕由 phase 区分）。
    const hide = this.phase === 'return' ? null : this.findNearHide();
    if (hide) {
      audioDirector.action('interact');
      this.enterHide(hide.id);
      return;
    }
    const item = this.findNearInteractable();
    if (item) {
      audioDirector.action('interact');
      this.handleInteractable(item.id);
      return;
    }
    /**
     * 地面掉落物（仅入包失败兜底）：**主动拾取**重试入包（不是自动吸附）。
     * 地图交互物与躲藏点都排在它前面，与 `updateNear()` 的高亮目标同一条优先级。
     * 正常背刺直接入包、不落地，这里找不到任何兜底掉落。
     */
    // 「躲起来」那一幕掉落物不参与交互（与 `updateNear()` 的 drop 门槛同一个条件）。
    const drop = this.phase === 'hide' ? null : this.findNearGroundDrop();
    if (drop) {
      audioDirector.action('interact');
      this.pickUpGroundDrop(drop);
      return;
    }
    const chest = this.findNearChest();
    if (!chest) return;
    const result = this.bag.openChest(chest.def.id);
    audioDirector.action(result.ok ? 'interact' : 'reject');
    this.flashKitchenNote(result.message);
    if (!result.ok) return;
    chest.opened = true;
    // 提交成功后才播：连续开盖 + 光效 + 开箱音 + 寝室同款「获得物品」卡片
    // （`ChestView.playOpen` 一处统一触发，御膳房与慈宁宫同源；减弱动效只跳视觉位移）。
    chest.view.playOpen(result.rewards, { reduced: this.reduced });
    this.updateNear();
  }

  private findNearChest() {
    const player = this.player;
    if (!player || this.phase !== 'explore' || this.tutorial?.active || this.questPanel?.open) return null;
    return this.chests.find(({ opened, position, view }) => !opened && view.image.visible &&
      canReachKitchenChest(this.room, player.position, position)) ?? null;
  }

  private handleInteractable(id: string): void {
    if (id === 'gate') {
      // 通关后回传膳门（邮件 uid=266）：同一扇门改为「前往慈宁宫」，带着周目回到南门洞落点。
      if (this.postgame) {
        this.returnToCining();
        return;
      }
      if (this.gateOpen) this.startDialogue(KITCHEN_NODES['gate-repeat'].lines);
      else this.beginGate();
      return;
    }
    if (id === 'backdoor') {
      this.startDialogue(KITCHEN_NODES.backdoor.lines);
      return;
    }
    if (id.startsWith('stove.')) {
      // 端菜点复用 `stove.` 这一支，但只在回灶台这一幕有反应；
      // 别的幕走到同一个案台边，仍然是「掀锅盖」的那套翻找台词（`stove-loot`）。
      if (id === KITCHEN_FETCH_FOOD_ID) {
        this.takeFetchFood();
        return;
      }
      this.startDialogue(KITCHEN_NODES['stove-loot'].lines);
    }
  }

  private enterHide(id: string): void {
    const hide = this.room.hides?.find((item) => item.id === id);
    const player = this.player;
    if (!hide || !player) return;
    this.hidden = id;
    this.disguiseBody?.hideNow();
    this.hideCooldownUntil = this.time.now + 450;
    this.haystackReady = false;
    this.backstabAvailable.value = false;
    this.syncHideMarker();
    this.highlightRing?.setVisible(false);
    this.joystick?.setEnabled(false);
    player.moveTo(tileCenter(this.room, hide.at[0], hide.at[1]), player.facing, false, 0);
    player.display?.setAlpha(hide.kind === 'cabinet' ? 0.05 : hide.kind === 'screen' ? 0.22 : 0.18);
    if (hide.kind === 'screen') {
      // 躲在屏风后：蹲下 + 屏风前那张半透明绢面挡在人前面。
      // 只把 alpha 调低不行——俯视图里人照样「站在空地上」（2026-12-06 邮件 242 验收）。
      player.setCrouch(true);
      this.showScreenVeil(hide);
    }
    audioDirector.playSfxAt(CH01_ASSET_KEYS.audio.chapterChime, { volume: 0.12, rate: 1.4 });
    if (this.phase === 'hide' && hide.kind === 'screen') {
      /**
       * 躲进屏风 = 躲过去了，门这时才开（2026-12-06 邮件 242）。
       *
       * 留半秒是让「进去」这一下被看见：金圈消失、人缩进去、然后门轴响。
       * 之后 `openDoorForPair()` 演两人进门，演完接 `pair-enter` 台词。
       */
      this.time.delayedCall(this.reduced ? 200 : 500, () => {
        if (this.phase !== 'hide' || this.hidden !== 'hide.screen' || this.doorOpening) return;
        this.openDoorForPair(() => this.beginPairDialogue());
      });
      return;
    }
    if (this.phase === 'haystack' && hide.kind === 'hay' && !this.stoveSuspectStarted) {
      /**
       * 灶台幕（v1.7）：玩家**先躲好**，老肯才开始起疑走过来。
       *
       * 躲好了就停一拍再起台词，让「缩进草堆」这一下被看见；
       * 兜底计时器（`beginHaystackHide`）负责「玩家死活不躲」的情况。
       */
      this.stoveFallback?.remove();
      this.stoveFallback = null;
      this.time.delayedCall(this.reduced ? 200 : 650, () => {
        if (this.phase !== 'haystack' || this.hidden !== 'hide.hay') return;
        this.beginStoveSuspect();
      });
    }
  }

  private exitHide(): void {
    this.hidden = null;
    this.haystackReady = false;
    this.player?.display?.setAlpha(1);
    this.player?.setCrouch(false);
    this.screenVeil?.setVisible(false);
    this.restoreControl();
  }

  /**
   * 屏风前的半透明绢面：盖在躲藏格上（木框 + 纸面），人被挡在纸后面。
   *
   * 位置取躲藏格本身：屏风面板在它西侧那一列，纸面往东铺一格正好把人物罩住；
   * 深度压在人物之上（同 `characterDepth` 的手感），三个人从旁边走过时才像「躲好了」。
   */
  private showScreenVeil(hide: HideDef): void {
    const veil = this.screenVeil;
    const player = this.player;
    if (!veil || !player) return;
    const at = tileCenter(this.room, hide.at[0], hide.at[1]);
    const tile = this.room.tileSize;
    // 尺寸跟着人物走：主角精灵约 1.5 格宽、蹲下时头顶在脚底上方 1.1 格，
    // 比它窄/矮就会「头露在屏风上面」——那正是 2026-12-06 验收打回的那一版。
    // 左边接着地图里那张屏风，视觉上拼成一扇两折屏。
    const left = at.x - tile * 0.82;
    const right = at.x + tile * 0.82;
    const top = at.y - tile * 2.0;
    const bottom = at.y + tile * 0.46;
    veil.clear();
    veil.setVisible(true);
    veil.setDepth((player.display?.depth ?? 0) + 1);
    // 纸面（半透明：人在后面还是一道看得见的影子）
    veil.fillStyle(0xe9dcbb, 0.78);
    veil.fillRect(left, top, right - left, bottom - top);
    // 底边一层更薄的纸 + 两道横撑：读成「绢面屏风」，不是盖在人身上的玻璃
    veil.fillStyle(0xd6c39c, 0.4);
    veil.fillRect(left, bottom - tile * 0.42, right - left, tile * 0.42);
    veil.fillStyle(0x8a7458, 0.22);
    veil.fillRect(left, top + (bottom - top) * 0.34, right - left, 3);
    veil.fillRect(left, top + (bottom - top) * 0.68, right - left, 3);
    // 木框（上下边 + 两侧立柱）：和地图里那张屏风同一套颜色
    veil.fillStyle(0x4a3728, 0.85);
    veil.fillRect(left - 3, top, 4, bottom - top);
    veil.fillRect(right - 1, top, 4, bottom - top);
    veil.fillRect(left - 3, top - 3, right - left + 6, 4);
    veil.fillRect(left - 3, bottom - 3, right - left + 6, 4);
    // 中缝：折屏的一根竖线
    veil.fillStyle(0x8a7458, 0.4);
    veil.fillRect(at.x - 1, top, 2, bottom - top);
    // 左缘阴影：让纸面「立」起来，别读成盖在人物上的玻璃板
    veil.fillStyle(0x1a120c, 0.28);
    veil.fillRect(left + 1, top, 6, bottom - top);
  }

  /**
   * 攻击键 K 的入口（2026-12-11 邮件 255 第 5 条）。
   *
   * 旧名字 `onBackstab` 保留为薄包装：输入绑定、HUD 回调、旧护栏都还按这个名字接线。
   * 真正的结算在 `onAttack()`，而「这一下是背刺变身还是进战斗、谁先手」的唯一判定是
   * `resolveEngagement()`（`src/map/core/stealth.ts`）。
   */
  private onBackstab(): void {
    this.onAttack();
  }

  private onAttack(): void {
    if (this.mvvm.modal.top !== null) return;
    if (this.exitModal?.open === true || this.answerModal?.open === true || this.flightModal?.open === true) return;
    if (this.menuModal?.open === true || this.mapOpen) return;
    if (this.ended || this.dialogue || this.cardVisible || this.strikePlaying) return;
    if (this.phase === 'expelled') return;
    // 邮件 uid=265：背刺后的 10 秒变身里，同一颗 K / 底部「恢复」键立刻恢复原样并恢复攻击能力。
    // 第四幕剧本善变（disguised）不归这里：`attackSlotMode()` 把它判为 hidden（不可中途恢复）。
    if (attackSlotMode({ backstabDisguise: this.stealthDisguised, scriptDisguise: this.disguised }) === 'restore') {
      this.restoreStealthDisguise();
      return;
    }
    // 草堆偷袭老肯是剧本节拍（秒杀 + 善变），不走普通遭遇战。
    if (this.haystackReady) {
      this.doTakedown();
      return;
    }
    const target = this.attackTarget;
    const player = this.player;
    if (!target || !player) return;
    /**
     * 结算方式：背后 + 未警觉 → stealth；「?」→ 战斗我方先手；「!」→ 按速度；
     * 其余（正面/侧面主动打一个还没发现你的）→ 我方先手。详见 `resolveEngagement()`。
     */
    const engagement = this.engagementFor(target);
    if (!engagement) return;
    const stealth = engagement.mode === 'stealth';
    this.attackTarget = null;
    this.backstabAvailable.value = false;
    this.attackState.value = 'none';
    this.attackLabel.value = interactHint(attackVerbFor('none'), BACKSTAB_KEY);
    this.attackFx?.hide();
    const targetPos = { x: target.position.x, y: target.position.y };
    const from = { x: player.position.x, y: player.position.y };
    this.strikePlaying = true;
    this.joystick?.setEnabled(false);
    this.sneak = false;
    this.sneakOn.value = false;
    player.setCrouch(false);
    /**
     * 冲刺、逐帧刺击（`CH01_Q_BACKSTAB`）、命中反馈（目标红闪/斜斩/冲击环/火花）、
     * 收势复位全在公共控制器 `ExploreAttackController.play()`；本场景只保留上面的
     * 目标选择与下面的结算分支（背袭变身 / 进战斗）。
     */
    this.attackFx?.play({
      player,
      from,
      target: targetPos,
      tileSize: this.room.tileSize,
      targetActor: target,
      onHit: () => {
        /**
         * 只有背刺（stealth）才播「崩解」：人还要进战斗，不能当场化光。
         * 普通攻击只留命中白光/火花，怪照样站着挨打。
         */
        if (stealth) target.dissolve(this.reduced ? 80 : 220);
      },
      onComplete: () => {
        this.strikePlaying = false;
        if (stealth) {
          // 背刺成功 = 敌人从地图消失 + 变成他的样子 10 秒，**不进战斗、不给经验**。
          // 掉落与胜利同表，**得手即直接入包**（2026-12-26 邮件 uid=284）：不再生成地面掉落物，
          // 只有 `bag.collect()` 写盘失败时才由 `grantBackstabDrops` 落一条兜底。
          // 同一只怪只发一次：`clearedEnemies` 先判是否已清，`grantedBackstabDrops` 再兜一层。
          const firstClear = !this.clearedEnemies.has(target.def.id);
          this.removeClearedEnemy(target);
          this.recap.ambushes++;
          // 用命中前抓的 `targetPos`：淡出/摘怪之后 `target.position` 不再可靠。
          if (firstClear) this.grantBackstabDrops(target.battleKind, targetPos, target.def.id);
          this.beginStealthDisguise(target.battleKind);
          return;
        }
        // 普通遭遇战：怪留着打。演出已经有冲刺/命中反馈，转场只接扭曲。
        this.beginEncounter({
          clearedId: target.def.id,
          chasers: 1,
          kinds: [target.battleKind],
          initiative: engagement.initiative,
          // 只有「!」追击中主动攻击才算追击态进战斗；「?」态/正面出手不是。
          chase: engagement.reason === 'chase',
          skipCatchDelay: true,
        });
      },
    });
  }

  /* ------------------------------------------------------------------ *
   * 背刺变身：敌人消失 + 10 秒顶替他的样子（2026-12-11 邮件 255 第 5 条）
   * ------------------------------------------------------------------ */

  /**
   * 背刺成功：把这只怪从地图上摘掉，并记进 `clearedEnemies`（重生/读档不复活）。
   *
   * 淡出是 `target.dissolve()` 已经在命中帧播过的，这里等它淡完再销毁；
   * 先销毁会让演出最后一帧直接消失（手机上很像掉帧）。
   */
  private removeClearedEnemy(target: KitchenEnemy): void {
    this.enemies = this.enemies.filter((enemy) => enemy !== target);
    this.clearedEnemies.add(target.def.id);
    this.time.delayedCall(this.reduced ? 60 : 240, () => {
      if (this.scene.isActive()) target.destroy();
    });
  }

  /* ------------------------------------------------------------------ *
   * 背刺掉落：同一张掉落表，得手即直接入包（2026-12-26 邮件 uid=284）
   * ------------------------------------------------------------------ */

  /**
   * 背刺成功直接发掉落（2026-12-26 邮件 uid=284）：不再落地拾取。
   *
   * 掉落数据走 `dropsForKitchenKind()`（= 胜利结算同一张表），**不发经验**、
   * 不进战斗、不改 `beginStealthDisguise` 的 10 秒伪装。
   * 成功走与原先拾取同一条 `bag.collect()` 入包路径（预览只改本次内存样本、不写盘），
   * 随后在敌人消失处播「获得物品」卡片并给一行 `已获得 …` 反馈。
   * `bag.collect()` 写盘失败时不静默丢奖励：提示失败并生成一条地面掉落兜底（等玩家按 [E] 重试拾取）。
   * 幂等：`grantedBackstabDrops`（以及地面兜底里的 `sourceId`）保证同一只怪只发一次。
   */
  private grantBackstabDrops(kind: KitchenDropKind, at: MapPoint, sourceId: string): void {
    // 策略唯一真值在 `grantDirectDrops()`（src/rpg/drops.ts）：空掉落/已发过不发、入包成功播卡片+提示、
    // 写盘失败落一条地面掉落兜底（`spawnGroundDrop`）并提示失败，不静默丢奖励。
    const outcome = grantDirectDrops(
      dropsForKitchenKind(kind),
      at,
      this.grantedBackstabDrops.has(sourceId) || this.groundDrops.some((drop) => drop.id === sourceId),
      {
        collect: (drops) => this.bag.collect(drops),
        // 背包物品（含识能碎屑）走寝室同款「获得物品」卡片，图标从敌人消失位置升起；碎片由提示承载。
        showCard: (drops, position) => getExplorePickup(this, this.reduced).showDrops(drops, position),
        notify: (text) => this.flashKitchenNote(text),
        fallback: (drops) => {
          this.spawnGroundDrop(drops, at, sourceId);
          audioDirector.action('reject');
        },
      },
    );
    if (outcome === 'granted') this.grantedBackstabDrops.add(sourceId);
  }

  /**
   * 在敌人消失处生成地面掉落物（可见的物件 + 名称提示）——**仅入包失败兜底**（邮件 uid=284）。
   *
   * 正常背刺直接入包、不落地；只有 `bag.collect()` 写盘失败时才会走到这里，
   * 玩家走近按 [E] 重试入包（`pickUpGroundDrop`）。
   * `sourceId` 用怪的 `def.id`：同一只怪只掉一次（`grantedBackstabDrops` 之外再兜一层）。
   */
  private spawnGroundDrop(drops: DropBundle, at: MapPoint, sourceId: string): void {
    if (isEmptyDrops(drops)) return;
    if (this.groundDrops.some((drop) => drop.id === sourceId)) return;
    const summary = dropSummaryText(drops);
    /**
     * 深度取 `markers`：掉落是「地上的东西」，角色走过去应该压住它。
     * 它总出现在玩家刚看过的地方（背刺要求贴到背后 1.2 格），那格已经进探索遮罩，
     * 所以不会被暗幕吃掉。
     */
    const depth = LAYERS.markers + 20;
    // 星晶颜色跟着主要碎片走（同一份 `fragment-colors` 色表）；只有碎屑时是碎屑金。
    const tint = dropBundleTint(drops);
    // 柔和光晕：两层 ADD 椭圆（不用硬边 fillCircle 冒充柔光），压在地面上。
    const glow = [
      this.add.ellipse(at.x, at.y + 2, 136, 58, tint, 0.14).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth),
      this.add.ellipse(at.x, at.y + 2, 88, 36, tint, 0.22).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth + 1),
    ];
    const ring = this.add
      .ellipse(at.x, at.y + 6, 104, 44, tint, 0)
      .setStrokeStyle(2, tint, 0.8)
      .setDepth(depth);
    // 星晶：复用 core 的碎片宝石（不新增图片），按情绪/品格色染色。
    const gem = this.add
      .image(at.x, at.y - 30, GROWTH_UI_ASSET_KEYS.fragmentGem)
      .setDisplaySize(52, 52)
      .setTint(tint)
      .setDepth(depth + 2);
    /**
     * 名称提示挂在**头顶之上**、取 `questMarker` 深度（在角色之上）：
     * 背刺的落点就在玩家脚边，写在脚下会被自己的贴图吃掉一半（实测截图只剩「宁静」两个字），
     * 写在胸口又会撞上跟着飘的小白。250 刚好越过人物头顶、又在头顶电子屏（-300）之下。
     */
    const labelText = makeSceneText(this, at.x, at.y - 250, `◆ ${summary}`, {
      size: 16,
      color: tint,
      alpha: 0.95,
      originX: 0.5,
      originY: 0.5,
      depth: LAYERS.questMarker,
      stroke: 4,
    });
    // 深色圆角底衬：名字压在暗幕/地砖上都能读；比文字低一层、比角色高（同属提示层）。
    const padX = 12;
    const padY = 5;
    const labelPlate = this.add.graphics().setDepth(LAYERS.questMarker - 1);
    labelPlate.fillStyle(AVM_THEME.colors.overlay, 0.72);
    labelPlate.fillRoundedRect(
      at.x - labelText.displayWidth / 2 - padX,
      labelText.y - labelText.displayHeight / 2 - padY,
      labelText.displayWidth + padX * 2,
      labelText.displayHeight + padY * 2,
      8,
    );
    labelPlate.lineStyle(1, tint, 0.45);
    labelPlate.strokeRoundedRect(
      at.x - labelText.displayWidth / 2 - padX,
      labelText.y - labelText.displayHeight / 2 - padY,
      labelText.displayWidth + padX * 2,
      labelText.displayHeight + padY * 2,
      8,
    );
    // 呼吸光：减弱动效下完全不建 tween，只留静态标记。
    const tween = this.reduced
      ? null
      : this.tweens.add({
          targets: [gem, ring, ...glow],
          alpha: { from: 0.95, to: 0.4 },
          duration: 900,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
    this.groundDrops.push({
      id: sourceId,
      position: { x: at.x, y: at.y },
      drops,
      labelText,
      labelPlate,
      ring,
      gem,
      glow,
      tween,
    });
  }

  /** 最近的可拾取掉落物（半径 `DROP_PICK_RADIUS`）；没有就 null。 */
  private findNearGroundDrop(): GroundDrop | null {
    const player = this.player;
    if (!player || this.groundDrops.length === 0) return null;
    let best: GroundDrop | null = null;
    let bestDistance = DROP_PICK_RADIUS;
    for (const drop of this.groundDrops) {
      const distance = Phaser.Math.Distance.Between(
        player.position.x,
        player.position.y,
        drop.position.x,
        drop.position.y,
      );
      if (distance <= bestDistance) {
        best = drop;
        bestDistance = distance;
      }
    }
    return best;
  }

  /**
   * 「获得物品」卡片何时可见并推进：只在自由探索、没有对话/选项/菜单/地图/演出时
   * （与寝室 `DormPickup.sync(available)` 的模态隐藏语义一致）；隐藏时停表不丢进度。
   */
  private pickupAvailable(): boolean {
    return this.phase === 'explore'
      && !this.ended
      && !this.dialogue
      && !this.cardVisible
      && this.tutorial?.active !== true
      && this.questPanel?.open !== true
      && this.menuModal?.open !== true
      && !this.mapOpen
      && this.answerModal?.open !== true
      && this.flightModal?.open !== true
      && this.exitModal?.open !== true
      && !this.strikePlaying
      && !this.warping
      && !this.encountering
      && !this.doorOpening
      && !this.beatLock;
  }

  /**
   * 兜底拾取（仅入包失败时存在的地面掉落）：重试入包（预览只改本次场景样本）、
   * 掉落物消失、交互提示立刻复位。
   *
   * 只发一次：拿到的那一条先从 `groundDrops` 里摘掉，之后的按键找不到它。
   */
  private pickUpGroundDrop(drop: GroundDrop): void {
    const summary = dropSummaryText(drop.drops);
    const collected = this.bag.collect(drop.drops);
    if (!collected.ok) {
      audioDirector.action('reject');
      this.flashKitchenNote(DROP_RETRY_FAILED_NOTE);
      return;
    }
    this.grantedBackstabDrops.add(drop.id);
    // 背包物品（含识能碎屑）走寝室同款「获得物品」卡片，图标从掉落点升起；碎片仍由提示承载。
    getExplorePickup(this, this.reduced).showDrops(drop.drops, drop.position);
    this.removeGroundDrop(drop);
    // 交互目标没了：按钮文案/可用态/金圈立刻复位（下一帧 `updateNear()` 再收敛一次）。
    this.interactAvailable.value = false;
    this.interactLabel.value = interactHint('交互');
    this.highlightRing?.setVisible(false);
    this.flashKitchenNote(grantedDropNote(summary));
  }

  private removeGroundDrop(drop: GroundDrop): void {
    this.groundDrops = this.groundDrops.filter((entry) => entry !== drop);
    drop.tween?.remove();
    for (const glow of drop.glow) glow.destroy();
    drop.ring.destroy();
    drop.gem.destroy();
    drop.labelPlate.destroy();
    drop.labelText.destroy();
  }

  /** 一行临时提示（复用底部那条 note 槽位；到期由 `updateNear()` 清掉）。 */
  private flashKitchenNote(text: string): void {
    this.sneakHint.value = text;
    this.sneakHintUntil = this.time.now + SNEAK_HINT_MS;
  }

  /**
   * 换上被刺者的样子，10 秒内敌人看不见你。
   *
   * `kind` 来自 `KitchenEnemy.battleKind`；`helper`（帮厨）没有独立 cast，
   * 由 `stealthCastFor()` 退回 `cook`（见 `src/map/core/stealth.ts` 的说明）。
   * HUD 不挂第四幕那个「善变」徽章：那是剧本状态（60 秒/疑心），这里只有头顶数字。
   */
  private beginStealthDisguise(kind: KitchenEnemyKind): void {
    if (this.ended) return;
    const cast = stealthCastFor(kind);
    this.stealthDisguised = true;
    this.stealthDisguisedFlag.value = true;
    this.stealthRemainingMs = STEALTH_DISGUISE_MS;
    this.stealthCastKind = cast;
    // 攻击/背刺立刻失效（`findAttackTarget()` 在伪装期返回 null）。
    this.attackTarget = null;
    this.backstabAvailable.value = false;
    this.attackState.value = 'none';
    this.attackLabel.value = interactHint(attackVerbFor('none'), BACKSTAB_KEY);
    this.attackFx?.hide();
    this.ensureDisguiseBody(cast);
    this.syncStealthBadge();
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.transform, { volume: 0.35 });
    this.cameras.main.flash(this.reduced ? 60 : 150, 150, 240, 255);
  }

  /**
   * 伪装倒计时：只随世界推进走（对话/选项/菜单/演出都提前 return，天然暂停）。
   * 归零就恢复原样，来一记短白闪 + 音效。
   */
  private tickStealthDisguise(dt: number): void {
    if (!this.stealthDisguised || this.ended) return;
    this.stealthRemainingMs = Math.max(0, this.stealthRemainingMs - Math.max(0, dt));
    if (this.stealthRemainingMs <= 0) this.endStealthDisguise();
  }

  /**
   * 头顶电子屏：世界坐标跟着玩家脚底往上 `STEALTH_BADGE_OFFSET`。
   *
   * 每帧在 `update()` 最前面及移动后调用：
   * 这样任何暂停分支提前 return 都不会把牌子留在上一个位置。
   */
  private syncStealthBadge(): void {
    const badge = this.stealthBadge;
    const text = this.stealthClockText;
    const player = this.player;
    if (!badge || !text) return;
    const visible = this.stealthDisguised && !this.ended && player !== null;
    const amber = stealthCountdownCritical(this.stealthRemainingMs);
    const x = player?.position.x ?? 0;
    const y = player ? player.position.y - STEALTH_BADGE_OFFSET : 0;
    const key = visible ? `${x.toFixed(1)}|${y.toFixed(1)}|${amber ? 1 : 0}` : 'hidden';
    if (key !== this.stealthBadgeKey) {
      this.stealthBadgeKey = key;
      badge.setVisible(visible);
      text.setVisible(visible);
      if (visible && player) {
        const width = 112;
        const height = 50;
        const rim = amber ? 0xffc35b : 0x35e6ff;
        badge.clear();
        // 暗底 + 双层发光描边：读起来是「一块电子屏」，不是普通白字。
        badge.fillStyle(0x06161c, 0.82);
        badge.fillRoundedRect(x - width / 2, y - height / 2, width, height, 10);
        badge.lineStyle(7, rim, 0.16);
        badge.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 10);
        badge.lineStyle(2, rim, 0.95);
        badge.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 10);
        // 屏内两角的小刻度：数码管/仪表观感（静态，不做闪烁）。
        badge.fillStyle(rim, 0.5);
        badge.fillRect(x - width / 2 + 10, y - height / 2 + 7, 12, 2);
        badge.fillRect(x + width / 2 - 22, y - height / 2 + 7, 12, 2);
        text.setPosition(x, y + 1);
      }
    }
    if (!visible) return;
    // 数字一秒才变一次：每帧 setText/setColor 都会重生成文本纹理，白白吃手机 GPU。
    const clock = formatStealthCountdown(this.stealthRemainingMs);
    if (text.text !== clock) text.setText(clock);
    const color = amber ? '#ffd79a' : '#9ffbff';
    if (text.style.color !== color) text.setColor(color);
  }

  /**
   * 伪装结束：恢复本人的贴图与阴影，短白闪 + 音效。
   *
   * 如果这一刻第四幕的 `disguised` 已经接管同一具替身（理论上不会：探索里才可能背刺），
   * 只清状态、不销毁 body，也不把本体贴图放出来。
   */
  private endStealthDisguise(): void {
    if (!this.stealthDisguised) return;
    this.stealthDisguised = false;
    this.stealthDisguisedFlag.value = false;
    this.stealthRemainingMs = 0;
    this.stealthCastKind = null;
    this.syncStealthBadge();
    if (this.disguised) return;
    this.disguiseBody?.destroy();
    this.disguiseBody = null;
    this.disguiseBodyCast = null;
    this.player?.display?.setVisible(true);
    this.cameras.main.flash(this.reduced ? 40 : 110, 235, 250, 255);
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.transform, {
      volume: 0.3,
      rate: 1.2,
    });
  }

  /**
   * 主动恢复（邮件 uid=265）：与 10 秒到点走同一个 `endStealthDisguise()` 收尾
   * （清状态 / 停表 / 收电子屏 / 销毁替身 / 放出本体 / 白闪 + 音效）。
   * 幂等：不在可恢复的背刺变身态时不做事并返回 false；收起后立刻重算攻击目标，
   * 让底部按钮在同一个点击 / 按键帧就回到「偷袭 / 攻击」。
   */
  private restoreStealthDisguise(): boolean {
    if (attackSlotMode({ backstabDisguise: this.stealthDisguised, scriptDisguise: this.disguised }) !== 'restore') {
      return false;
    }
    this.endStealthDisguise();
    this.updateNear();
    return true;
  }

  private doTakedown(): void {
    if (this.phase !== 'haystack') return;
    this.haystackReady = false;
    this.recap.ambushes++;
    this.backstabAvailable.value = false;
    this.hidden = null;
    this.disguised = true;
    this.disguisedFlag.value = true;
    this.objective.value = KITCHEN_OBJECTIVES.followMai;
    // 真老肯下场：被解离的人不能还站在草堆边（不然画面上有两个老肯）。
    this.pairKen?.hideNow();
    this.joystick?.setEnabled(false);
    this.cameras.main.flash(this.reduced ? 80 : 180, 255, 255, 255);
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.backstab, { volume: 0.85 });
    this.time.delayedCall(160, () => {
      if (!this.scene.isActive()) return;
      audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.transform, { volume: 0.35 });
      // 白光之后立刻顶上老肯的皮（先让那一下闪过去，再「变」）。
      this.ensureDisguiseBody('ken');
    });
    // 白光 / 溶解 / 小白提示 → 老麦**真的**从灶台走过来（旧写法他 10 格外就开始念台词）。
    this.startDialogue(KITCHEN_NODES.takedown.lines, () => this.walkMaiToHay());
  }

  /**
   * 偷袭得手后：老麦从灶台走到草堆边（约 2 秒，玩家看着）。
   *
   * 旁白写的是「边说边踱过来。等他走近……」，所以这里必须真走——
   * 2026-12-06 实测旧实现他全程停在 (15,40)，那句「老肯，找啥呢？」是在屏幕外说的。
   */
  private walkMaiToHay(): void {
    if (this.ended) return;
    this.beatLock = true;
    this.revealAround(7, 45, 4);
    this.updateVision(200);
    this.pairMai?.walk([tileCenter(this.room, 7, 45)], PAIR_SPEED, () => {
      if (this.ended) return;
      this.startDialogue(KITCHEN_NODES['takedown-talk'].lines, () => this.beginReturnToStove());
    });
  }

  /**
   * 两人走回灶台端菜（2026-12-06；2026-12-11 邮件 255 第 2 条改成**交互**）。
   *
   * 「端上你的鸡」原来是在草堆边说的，可盘子还在十来格外的案上。现在先走回去：
   * 老麦走到 (15,40) 站住等；玩家**走到案台边按 [E]** 端起黄金脆皮鸡
   * （`takeFetchFood()`，交互点 `stove.tray`）之后才起 `FOLLOW_START_LINES`，
   * 善变 60 秒也从那一刻开始算。
   *
   * 旧写法是「玩家进老麦 4 格内就自动开端盘旁白」——用户原话「不能只靠旁白描述」：
   * 画面里什么都没发生，只跳出一句「你从案上端起……」。
   */
  private beginReturnToStove(): void {
    if (this.ended) return;
    this.failureStreak = null;
    this.phase = 'return';
    this.beatLock = false;
    this.foodTaken = false;
    this.objective.value = KITCHEN_OBJECTIVES.fetchFood;
    this.pairMai?.setVisible(true);
    this.pairMai?.walk([tileCenter(this.room, 15, 40)], PAIR_SPEED);
    this.restoreControl();
    this.joystick?.setEnabled(true);
  }

  /**
   * 回灶台的跟人判定：
   * 1. 老麦还没站定 / 玩家没跟上 → 头顶挂「跟上来」；
   * 2. 玩家站到案台边按 [E]（`takeFetchFood()`）之前，**一直等**——不会自动开端盘台词；
   * 3. 端起来之后，玩家跟到老麦 4 格内才进第四幕（`startFollow()`）。
   */
  private updateReturnToStove(): void {
    if (this.phase !== 'return' || this.ended || this.dialogue) return;
    const player = this.player;
    const mai = this.pairMai;
    if (!player || !mai) return;
    if (!this.foodTaken) {
      // 端菜是玩家自己的动作：站在案台边按 [E]，不是「走近就自动播旁白」。
      // 界面那边由 `syncHideMarker()` 的端菜金标 + 走近后的 [E] 提示接住。
      this.pairWaitText?.setVisible(false);
      return;
    }
    if (mai.walking) {
      this.pairWaitText?.setVisible(false);
      return;
    }
    const distance = Math.hypot(mai.position.x - player.position.x, mai.position.y - player.position.y);
    if (distance > this.room.tileSize * PAIR_FOLLOW_TILES) {
      this.pairWaitText
        ?.setText('跟上来')
        .setPosition(mai.position.x, mai.position.y - 286)
        .setVisible(true);
      return;
    }
    this.pairWaitText?.setVisible(false);
    this.startFollow();
  }

  /**
   * 端起黄金脆皮鸡（2026-12-11 邮件 255 第 2 条）。
   *
   * 交互点 `stove.tray` 只在 `phase === 'return'` 活着（`interactableActive()`）；
   * 按下之后先播端盘台词（老麦催 + 玩家真的端起来），再等玩家跟到老麦身边进第四幕。
   * 60 秒善变计时**不在这里**起——它挂在 `startFollow()`，保证「端完 + 跟上」才起算。
   */
  private takeFetchFood(): void {
    if (this.phase !== 'return' || this.ended || this.foodTaken) return;
    this.foodTaken = true;
    this.recap.tray = true;
    this.joystick?.setEnabled(false);
    this.highlightRing?.setVisible(false);
    this.syncHideMarker();
    this.startDialogue(FETCH_FOOD_LINES, () => {
      if (this.ended || this.phase !== 'return') return;
      this.restoreControl();
    });
  }

  // ---------------------------------------------------------------- 第四、五幕

  /**
   * 偷袭老肯之后：跟老麦走向传膳门（第四幕）。
   *
   * 这一段和第三幕的「跟路」不同：玩家现在是**老肯的脸**，老麦会回头搭话、
   * 门卫会核验身份。所有判定（答对/答错、疑心、窗口时长）在
   * `src/story/ch01-kitchen-follow.ts` 里；场景只负责走位、弹窗和播台词。
   */
  private startFollow(): void {
    if (this.ended) return;
    this.failureStreak = null;
    this.phase = 'follow';
    this.objective.value = KITCHEN_OBJECTIVES.followMai;
    this.disguised = true;
    this.disguisedFlag.value = true;
    this.disguiseLabel = '老肯';
    this.disguiseRemainingMs = FOLLOW_DISGUISE_MS;
    this.disguiseVisible.value = true;
    this.transformedIntoMai = false;
    this.followSuspicionState = FOLLOW_SUSPICION_INITIAL;
    this.followEarlyTriggered = false;
    this.flightPromptPending = false;
    this.softPortraitSwitch = null;
    this.flightKillPlaying = false;
    this.syncDisguiseHud();
    this.ensureDisguiseBody('ken');
    this.beatLock = false;
    this.pairWalking = false;
    this.pairWaiting = false;
    this.pairWaitText?.setVisible(false);
    this.pairKen?.hideNow();
    this.pairMai?.setVisible(true);
    this.followPlanSteps = this.buildFollowPlan();
    this.followStep = 0;
    this.followPhase = 'walk';
    this.followStop = 'none';
    this.flightAttempt = 0;
    this.answerModal = null;
    this.flightModal = null;
    this.joystick?.setEnabled(false);
    this.revealAround(15, 38, 3);
    this.updateVision(120);
    this.startDialogue(FOLLOW_START_LINES, () => this.advanceFollow());
  }

  /**
   * 善变换皮：世界里的「脸」换成老肯/老麦（2026-12-06）。
   *
   * 旧实现只给玩家贴图 `setTint(0x9be7c8)` 染一层绿光——HUD 写着「善变·老肯」、
   * 立绘是老肯，屏幕上却还是周全，整段「他认不出这张脸」的戏都立不住。
   * 现在用 `PairActor` 的木偶模式顶在玩家脚底坐标上（cast 自带八方向与身高补偿），
   * 玩家本体贴图收起来。换人只换 cast，不重建场景。
   */
  private ensureDisguiseBody(kind: 'ken' | 'mai' | StealthCast): void {
    const player = this.player;
    if (!player) return;
    if (this.disguiseBodyCast === kind && this.disguiseBody) {
      player.display?.setVisible(false);
      return;
    }
    this.disguiseBody?.destroy();
    this.disguiseBody = null;
    this.disguiseBodyCast = kind;
    // 老肯/老麦是剧本伪装；御厨/太监/禁军是背刺变身的「被刺者的样子」。
    // 四套 cast 都来自 `KITCHEN_CAST`（`helper` 没有独立套，已在 `stealthCastFor` 回落 cook）。
    const cast =
      kind === 'ken'
        ? KITCHEN_CAST.oldKen
        : kind === 'mai'
          ? KITCHEN_CAST.oldMai
          : kind === 'eunuch'
            ? KITCHEN_CAST.eunuch
            : kind === 'guard'
              ? KITCHEN_CAST.guard
              : KITCHEN_CAST.cook;
    const name =
      kind === 'ken'
        ? '老肯'
        : kind === 'mai'
          ? '老麦'
          : kind === 'eunuch'
            ? '太监'
            : kind === 'guard'
              ? '禁军'
              : '御厨';
    const body = new PairActor(
      this,
      name,
      0x9be7c8,
      { x: player.position.x, y: player.position.y },
      this.room.size[1] * this.room.tileSize,
      cast,
    );
    body.setPuppetMode(true);
    body.poseAt(player.position, player.facing, false);
    body.updateAnimation(0);
    this.disguiseBody = body;
    // 本体保留（相机跟着它、脚下阴影也归它），只是不画。
    player.display?.setVisible(false);
  }

  /** 每帧把替身钉到玩家脚底（相机/阴影/碰撞仍在玩家本体上）。 */
  private syncDisguiseBody(dt: number): void {
    const body = this.disguiseBody;
    const player = this.player;
    if (!body || !player) return;
    if (this.hidden !== null) {
      // 躲进草堆/屏风时不画身体（旧实现是本体 alpha 变淡，现在本体根本不可见）。
      body.hideNow();
      return;
    }
    const moving = gaitDistance(body.position, player.position) > 0;
    body.poseAt(player.position, player.facing, moving);
    body.updateAnimation(dt);
  }

  /**
   * 老麦从灶台走到传膳门的逐段路点；只有应答/门卫/门前三处会停下来等人。
   *
   * 路点与停点都来自 `FOLLOW_PATH_TILES` / `followStopAt()`（`src/story/`）——
   * 场景不许再手写第二份路径：2026-12-11 邮件 255 第 1 条的「三处应答全被跳过」
   * 就是走位数据和停点数据各写一份的后遗症。
   */
  private buildFollowPlan(): readonly FollowPlanStep[] {
    return FOLLOW_PATH_TILES.map(([col, row]) => ({
      at: tileCenter(this.room, col, row),
      stop: followStopAt(col, row),
    }));
  }

  /**
   * 善变倒计时：只随世界推进走。
   *
   * `update()` 在对话/选项/菜单/地图/演出分支都提前 return，所以把扣时间放在
   * 「真正开始跑世界」的那一段，天然就是「读台词、选按钮时暂停」。
   * 60 秒用完 → 真脸暴露 → 失败卡（重开点 `follow`）。
   */
  private tickDisguise(dt: number): void {
    if (!this.disguised || this.ended) return;
    if (this.phase !== 'follow' && this.phase !== 'flight') return;
    if (this.transformedIntoMai) return;
    if (this.disguiseRemainingMs <= 0) {
      this.disguiseRemainingMs = 0;
      this.syncDisguiseHud();
      this.fail('disguise', 'follow');
      return;
    }
    this.disguiseRemainingMs = Math.max(0, this.disguiseRemainingMs - Math.max(0, dt));
    this.syncDisguiseHud();
    if (this.disguiseRemainingMs <= 0) {
      this.fail('disguise', 'follow');
    }
  }

  private syncDisguiseHud(): void {
    this.disguiseVisible.value = this.disguised;
    this.disguiseName.value = this.disguiseLabel;
    this.disguiseClock.value = formatDisguiseClock(this.disguiseRemainingMs);
    this.disguiseCritical.value =
      this.disguiseRemainingMs > 0 && this.disguiseRemainingMs <= FOLLOW_DISGUISE_RED_MS;
  }

  private advanceFollow(): void {
    if (this.ended || this.phase !== 'follow') return;
    const step = this.followPlanSteps[this.followStep];
    if (!step) {
      this.startFlightArrival();
      return;
    }
    this.followPhase = 'walk';
    this.followStop = step.stop;
    this.pairMai?.walk([step.at], PAIR_SPEED, () => {
      if (this.ended || this.phase !== 'follow') return;
      // 普通拐点不停：老麦走得比玩家慢（158 vs 250），跟得上。
      if (step.stop === 'none') {
        this.followStep += 1;
        this.advanceFollow();
        return;
      }
      // 应答/门卫/门前：站住，等玩家进 4.5 格再触发（头顶挂「跟上来」）。
      this.followPhase = 'wait';
    });
  }

  private updateFollow(dt: number): void {
    if (this.phase !== 'follow') return;
    this.updateFollowSuspicion(dt);
    if (this.phase !== 'follow') return;
    const marker = this.pairWaitText;
    if (this.followPhase !== 'wait') {
      marker?.setVisible(false);
      return;
    }
    const mai = this.pairMai;
    const player = this.player;
    if (!mai || !player) return;
    const distance = Math.hypot(
      mai.position.x - player.position.x,
      mai.position.y - player.position.y,
    );
    if (distance > this.room.tileSize * this.followWaitTiles) {
      marker
        ?.setText('跟上来')
        .setPosition(mai.position.x, mai.position.y - 286)
        .setVisible(true);
      return;
    }
    marker?.setVisible(false);
    // 消费这个停点：同一处不会因为玩家站着不动而反复触发。
    this.followPhase = 'beat';
    this.dispatchFollowStop();
  }

  /**
   * 玩家要跟到多近，老麦才开口。
   *
   * 应答/门卫这些停点 4.5 格就够（他本来就站在原地等人）；
   * **门前那一下要 3 格**——台词是「门还合着」「你变了」这种贴着门的低语，
   * 玩家还在四个格子外就开始念，就成了「隔着距离宣布」（2026-12-06 邮件 242）。
   */
  private get followWaitTiles(): number {
    return this.followStop === 'gate' ? 3 : 4.5;
  }

  /**
   * 疑心（稿本 §4-6）：不显示数字，靠老麦的回头频率/语气/脚步表现。
   *
   * 判定全部在 `nextFollowSuspicion()`（`src/story/ch01-kitchen-follow.ts`）里，
   * 这里只做三件事：喂位置/阶段/帧间隔 → 写回**唯一权威状态** → 满 3 点就提前进第五幕。
   * **不要在场景里加第二条规则**：2026-12-11 邮件 255 第 1 条就是
   * 「贴身跑 +1」「走到前头 +0.75 格就 +1」这两条散在场景里的规则叠加出来的
   * ——正常跟随 7.5 秒疑心就满，老麦还没到第一个应答点就提前进场。
   *
   * 2026-12-14 补修：这里**只**写回 `followSuspicionState`（纯函数的返回值），
   * 不再有第二个可写字段。旧写法把返回值同时写进 `followSuspicion` 字段，
   * 而应答那边只写字段不写状态 —— 状态带着旧的 `suspicion` 回来，
   * 超时的 +1 在恢复世界后的下一帧就被冲掉（A04 记录的那条既有缺陷）。
   */
  private updateFollowSuspicion(dt: number): void {
    const player = this.player;
    const mai = this.pairMai;
    if (!player || !mai || this.ended || this.dialogue || this.followEarlyTriggered) return;
    const previous = this.followSuspicionState.suspicion;
    this.followSuspicionState = nextFollowSuspicion(this.followSuspicionState, {
      player: player.position,
      mai: mai.position,
      tileSize: this.room.tileSize,
      // 他站住等人（应答 / 门卫 / 门前）时一律不涨：那正是这一段设计的「等你」。
      maiWalking: this.followPhase === 'walk',
      dtMs: dt,
    });
    // 数值没变就没有新事件：别每帧都去试一次提前进场（重复触发由纯函数数值变化拦下）。
    if (this.followSuspicionState.suspicion === previous) return;
    if (followTurnsEarly(this.followSuspicionState.suspicion)) this.triggerFollowEarly();
  }

  /**
   * 疑心满：老麦当场停步回头（稿本 §4-6）。
   *
   * 跳过剩余路点与门卫核验，从「你以前从来不这么敷衍我」接；
   * 台词组播完后老麦一路数落到传膳门前（沿途不加新台词），
   * 「看，飞机！」窗口仍照常在门前发生（等他走到、玩家靠近再弹）。
   */
  private triggerFollowEarly(): void {
    if (this.ended || this.phase !== 'follow' || this.followEarlyTriggered) return;
    this.followEarlyTriggered = true;
    // 打断正在走的那段路：把老麦停在当前格。
    this.pairMai?.walk([this.pairMai.position], PAIR_SPEED);
    this.followPhase = 'beat';
    this.followStop = 'none';
    this.followSuspicionState = { ...this.followSuspicionState, lostMs: 0, aheadMs: 0 };
    this.pairWaitText?.setVisible(false);
    this.joystick?.setEnabled(false);
    this.failureStreak = null;
    this.phase = 'flight';
    this.objective.value = KITCHEN_OBJECTIVES.flight;
    this.startDialogue(flightArrivalLines(this.followSuspicion, true), () => {
      if (this.ended) return;
      // 数落到门前才停：门前格是 (15,4)，走完这一步才算「到门口了」。
      this.pairMai?.walk([tileCenter(this.room, 15, 4)], PAIR_SPEED, () => {
        if (this.ended) return;
        this.flightPromptPending = true;
      });
    });
  }

  /** 提前进场后：老麦已停在门前，等玩家跟上来再弹「看，飞机！」。 */
  private updateFlightPromptApproach(): void {
    if (!this.flightPromptPending || this.phase !== 'flight' || this.ended) return;
    if (this.dialogue || this.flightModal?.open === true) return;
    const player = this.player;
    const mai = this.pairMai;
    if (!player || !mai) return;
    const distance = Math.hypot(
      mai.position.x - player.position.x,
      mai.position.y - player.position.y,
    );
    if (distance > this.room.tileSize * 3) {
      // 2026-12-06：这里原来什么提示都没有——老麦杵在门前，玩家不知道要跟上去。
      this.pairWaitText
        ?.setText('跟上来')
        .setPosition(mai.position.x, mai.position.y - 286)
        .setVisible(true);
      return;
    }
    this.pairWaitText?.setVisible(false);
    this.flightPromptPending = false;
    this.openFlightPrompt(FLIGHT_WINDOW_MS);
  }

  private dispatchFollowStop(): void {
    const stop = this.followStop;
    if (stop === 'answer1' || stop === 'answer2' || stop === 'answer3') {
      const beat = FOLLOW_BEATS.find((item) => item.id === stop);
      if (beat) {
        this.askFollowBeat(beat);
        return;
      }
    }
    if (stop === 'guard') {
      this.playGuardBeat();
      return;
    }
    if (stop === 'gate') {
      this.startFlightArrival();
      return;
    }
    this.followStep += 1;
    this.followPhase = 'walk';
    this.advanceFollow();
  }

  private askFollowBeat(beat: FollowBeat): void {
    this.joystick?.setEnabled(false);
    // 先让老麦把问题问完，再弹按钮：玩家读得完，2.5 秒窗口只算「思考时间」。
    this.startDialogue([beat.ask], () => this.openAnswerChoices(beat));
  }

  private openAnswerChoices(beat: FollowBeat): void {
    if (this.ended) return;
    this.joystick?.setEnabled(false);
    this.promptPending = true;
    // 等这一下 keydown/pointerdown 走完再弹窗，否则选项会被「继续对话」的同一个键点掉。
    this.time.delayedCall(120, () => {
      this.promptPending = false;
      if (this.ended || !this.scene.isActive()) return;
      this.showAnswerChoices(beat);
    });
  }

  private showAnswerChoices(beat: FollowBeat): void {
    // 首帧就是满格：先写读数再建选项层，避免第一帧闪一下空条。
    this.choiceRemainingMs.value = FOLLOW_ANSWER_WINDOW_MS;
    this.answerModal = openStoryChoice(this.mvvm, {
      title: '老麦在等你搭话',
      hint: '三个词都算应声，随便应一声。',
      items: FOLLOW_ANSWER_WORDS.map((word) => ({ id: word, label: word })),
      // 倒计时显示（A04）：分母与下面 `delayedCall` 是同一个常量，读数读同一个计时器。
      timeLimit: {
        totalMs: FOLLOW_ANSWER_WINDOW_MS,
        remainingMs: () => this.choiceRemainingMs.value,
        label: '限时应答',
      },
      onPick: (id) => {
        this.answerTimer?.remove();
        this.answerTimer = null;
        // `openStoryChoice` 的 onPick 之前已经关掉了模态，这里不再重复 close。
        this.answerModal = null;
        this.resolveAnswer(beat, id as FollowAnswerWord);
      },
    });
    this.answerTimer?.remove();
    this.answerTimer = this.time.delayedCall(FOLLOW_ANSWER_WINDOW_MS, () => {
      this.answerTimer = null;
      if (!this.answerModal) return;
      this.answerModal.close();
      this.answerModal = null;
      this.resolveAnswer(beat, null);
    });
  }

  /**
   * 应答收尾（稿本 §4-2/3/4）：任一应声都行，只有超时算没接（疑心 +1）。
   * 各段的 `closer`（answer1 按 2026-12-25 邮件 uid=278 为空）在**两条分支都播**，
   * 不是分支专属台词；`closer` 为空时直接播 `reply` / `timeout` 然后继续跟随。
   *
   * 疑心只写**唯一权威状态**：`applyFollowAnswer()` 返回整份新状态
   * （应答 +1 / 应声不加、计时器清零、走位历史保留）。不要退回
   * 「给一个数赋值」的写法——那正是 2026-12-14 之前超时 +1 被逐帧归零的成因。
   */
  private resolveAnswer(beat: FollowBeat, word: FollowAnswerWord | null): void {
    const missed = word === null;
    this.followSuspicionState = applyFollowAnswer(this.followSuspicionState, missed);
    const lines = followAnswerOutcomeLines(beat, word);
    this.startDialogue(lines, () => {
      if (followTurnsEarly(this.followSuspicionState.suspicion)) {
        // 疑心满：老麦当场停步回头，跳过剩余路点。
        this.triggerFollowEarly();
        return;
      }
      this.followStep += 1;
      this.followPhase = 'walk';
      this.advanceFollow();
    });
  }

  private playGuardBeat(): void {
    this.startDialogue(FOLLOW_GUARD_LINES, () => {
      this.followStep += 1;
      this.followPhase = 'walk';
      this.advanceFollow();
    });
  }

  /** 第五幕：门前停步（正常流程）。疑心满的提前进场走 `triggerFollowEarly()`。 */
  /**
   * 第五幕 · 门前停步（正常流程）。
   *
   * 2026-12-06 邮件 242：老麦必须**真的走到门前**再开口。
   * 旧实现是 `setPosition(15,5)` 一下瞬移过去就开始念「门还合着」——
   * 玩家看到的是「他在半条走廊外宣布自己到门口了」。现在：
   * 1. 门前格改成 (15,4)（贴着门）；2. 还没到就先走过去（走完再开台词，不再瞬移）；
   * 3. 门一带先照亮，台词里的「门还合着」玩家看得见。
   */
  private startFlightArrival(): void {
    if (this.ended) return;
    if (this.phase === 'follow') this.failureStreak = null;
    this.phase = 'flight';
    this.followPhase = 'flight';
    this.objective.value = KITCHEN_OBJECTIVES.flight;
    this.flightAttempt = 0;
    this.pairWaitText?.setVisible(false);
    this.joystick?.setEnabled(false);
    this.revealAround(15, 3, 4);
    this.updateVision(120);
    const door = tileCenter(this.room, 15, 4);
    const at = this.pairMai?.position;
    if (!at || Math.hypot(at.x - door.x, at.y - door.y) < 6) {
      this.openFlightArrivalDialogue();
      return;
    }
    // 疑心满提前进场的老麦还站在半路上：让他走完最后几步，站定再开口。
    this.pairMai?.walk([door], PAIR_SPEED, () => {
      if (this.ended || this.phase !== 'flight') return;
      this.pairMai?.setPosition(door);
      this.openFlightArrivalDialogue();
    });
  }

  private openFlightArrivalDialogue(): void {
    this.startDialogue(flightArrivalLines(this.followSuspicion), () =>
      this.openFlightPrompt(FLIGHT_WINDOW_MS),
    );
  }

  private openFlightPrompt(windowMs: number): void {
    if (this.ended) return;
    this.joystick?.setEnabled(false);
    this.promptPending = true;
    this.time.delayedCall(120, () => {
      this.promptPending = false;
      if (this.ended || !this.scene.isActive()) return;
      this.showFlightPrompt(windowMs);
    });
  }

  private showFlightPrompt(windowMs: number): void {
    // 首帧满格（5 秒 / 错过一次后的 3 秒都走这里，`windowMs` 就是进度条分母）。
    this.choiceRemainingMs.value = windowMs;
    this.flightModal = openStoryChoice(this.mvvm, {
      title: '老麦在等你接话',
      hint: '说点什么，别让他起疑。',
      items: [{ id: 'fly', label: '看，飞机！' }],
      timeLimit: {
        totalMs: windowMs,
        remainingMs: () => this.choiceRemainingMs.value,
        label: '限时接话',
      },
      onPick: () => {
        this.flightTimer?.remove();
        this.flightTimer = null;
        this.flightModal = null;
        this.playFlightWin();
      },
    });
    this.flightTimer?.remove();
    this.flightTimer = this.time.delayedCall(windowMs, () => this.onFlightTimeout());
  }

  /**
   * 把限时选项窗的剩余毫秒写进 `choiceRemainingMs`（每帧，由 `update()` 在所有提前 return 之前调用）。
   *
   * **唯一写入点**，读数直接取真正触发超时的 `TimerEvent.getRemaining()`：
   * - 应答窗读 `answerTimer`，看飞机窗读 `flightTimer`；按「哪个模态开着」选，不用 `??`
   *   （两个字段在切换的那一帧可能都不为空）。
   * - 计时器还没建 / 已清掉时写 0，选项层随即显示 0.0 与空条——不会留着上一窗的旧读数。
   * - 放在 `update()` 最前面：`TimerEvent` 不会因为教程 / 任务面板 / 对话而停，
   *   显示也就不能在那几个提前 return 的分支里冻住。
   * 不要在这里用 `time.now - openedAt` 之类的第二条算法。
   */
  private syncChoiceCountdown(): void {
    const timer =
      this.answerModal?.open === true
        ? this.answerTimer
        : this.flightModal?.open === true
          ? this.flightTimer
          : null;
    this.choiceRemainingMs.value = timer ? Math.max(0, timer.getRemaining()) : 0;
  }

  private onFlightTimeout(): void {
    this.flightTimer = null;
    if (!this.flightModal) return;
    this.flightModal.close();
    this.flightModal = null;
    this.flightAttempt += 1;
    if (this.flightAttempt >= 2) {
      this.fail('missed', 'follow');
      return;
    }
    // 第一次错过：老麦起疑，但再给一次更短的窗口。
    this.startDialogue([FLIGHT_MISS_LINE], () => this.openFlightPrompt(FLIGHT_SECOND_WINDOW_MS));
  }

  private playFlightWin(): void {
    this.failureStreak = null;
    this.startDialogue(FLIGHT_WIN_LINES, () => this.playFlightKill());
  }

  private playFlightKill(): void {
    this.flightKillPlaying = true;
    this.cameras.main.flash(this.reduced ? 80 : 160, 255, 255, 255);
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.backstab, { volume: 0.85 });
    // 按下的那一下要「重」：短震屏（reduced 取消）。
    if (!this.reduced) shakeCamera(this.cameras.main, 120, 0.004);
    this.startDialogue(FLIGHT_KILL_LINES, () => {
      // 跳过时「立绘换脸」这句可能没被看见，但身份/时限是状态，必须照样生效。
      this.applyMaiTransform();
      this.softPortraitSwitch = null;
      this.flightKillPlaying = false;
      this.playFlightExit();
    });
  }

  /** 「善变成老麦」的状态部分：收掉真老麦、名牌换人、时限重计（跳过也执行）。 */
  private applyMaiTransform(): void {
    this.pairMai?.hideNow();
    if (this.transformedIntoMai) return;
    this.transformedIntoMai = true;
    this.recap.ambushes++;
    this.disguiseLabel = '老麦';
    this.disguiseRemainingMs = FOLLOW_DISGUISE_MS;
    // 世界里的脸也要跟着换（旧实现只换 HUD 与立绘）。
    this.ensureDisguiseBody('mai');
    this.syncDisguiseHud();
  }

  /** 得手那一拍：黄金脆皮鸡和鳕鱼堡盘子从老麦手里掉到地上（稿本 §5-2）。 */
  private playKillDrop(at: MapPoint): void {
    const ground = at.y + 10;
    const plate = this.add
      .ellipse(at.x + 46, at.y - 92, 54, 16, 0xf2ead6, 0.95)
      .setDepth(LAYERS.effects + 1);
    const chicken = this.add
      .ellipse(at.x + 10, at.y - 88, 40, 22, 0xd99a3a, 1)
      .setDepth(LAYERS.effects + 2);
    const crumbs = this.add.graphics().setDepth(LAYERS.effects + 1);
    crumbs.fillStyle(0xe8c27a, 0.9);
    for (let i = 0; i < 10; i += 1) {
      crumbs.fillCircle(at.x + 30 + ((i * 37) % 90), ground - 8 - ((i * 13) % 22), 1.8);
    }
    const cleanup = (): void => {
      plate.destroy();
      chicken.destroy();
      crumbs.destroy();
    };
    if (this.reduced) {
      plate.setPosition(at.x + 46, ground - 2);
      chicken.setPosition(at.x + 10, ground - 4);
      this.time.delayedCall(900, cleanup);
      return;
    }
    this.tweens.add({ targets: plate, y: ground - 2, duration: 260, ease: 'Quad.easeIn' });
    this.tweens.add({ targets: chicken, y: ground - 4, angle: 24, duration: 280, ease: 'Quad.easeIn' });
    this.time.delayedCall(1400, cleanup);
  }

  private playFlightExit(): void {
    // 真老麦在刺杀那一拍就已经化光了；出门的是顶着老麦脸的玩家。
    this.pairMai?.hideNow();
    this.joystick?.setEnabled(false);
    this.startDialogue(FLIGHT_EXIT_LINES, () => this.finishKitchen());
  }

  private finishKitchen(): void {
    if (this.ended) return;
    this.objective.value = KITCHEN_OBJECTIVES.done;
    this.cameras.main.flash(this.reduced ? 100 : 240, 255, 255, 255);
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.transform, { volume: 0.4 });
    this.time.delayedCall(this.reduced ? 160 : 420, () => {
      if (!this.scene.isActive() || this.ended) return;
      this.showDone();
    });
  }

  /** 第五幕失败重开：不重打草堆，直接落在传膳门前重演「你变了」。 */
  private beginFollowRetry(): void {
    this.phase = 'flight';
    this.followPhase = 'flight';
    this.disguised = true;
    this.disguisedFlag.value = true;
    this.disguiseLabel = '老肯';
    this.disguiseRemainingMs = FOLLOW_DISGUISE_MS;
    this.disguiseVisible.value = true;
    this.transformedIntoMai = false;
    this.followSuspicionState = FOLLOW_SUSPICION_INITIAL;
    this.followEarlyTriggered = false;
    this.flightPromptPending = false;
    this.softPortraitSwitch = null;
    this.flightKillPlaying = false;
    this.syncDisguiseHud();
    this.objective.value = KITCHEN_OBJECTIVES.flight;
    this.flightAttempt = 0;
    this.revealAround(15, 7, 4);
    this.updateVision(200);
    this.player?.moveTo(tileCenter(this.room, 15, 7), 'down', false, 0);
    this.ensureDisguiseBody('ken');
    this.pairMai?.setVisible(true);
    this.pairMai?.setPosition(tileCenter(this.room, 15, 6));
    this.pairKen?.hideNow();
    this.joystick?.setEnabled(false);
    // 重开点同样走「先走到门前再开口」：不再半路瞬移 + 直接念台词。
    this.startFlightArrival();
  }

  private updateXiaobai(): void {
    if (!this.xiaobai || !this.player) return;
    this.xiaobai.setPosition(
      this.player.position.x + 54,
      this.player.position.y - 128 - this.xiaobaiBob,
    );
  }

  private startDialogue(lines: readonly DialogueLine[], onDone?: () => void): void {
    this.largeDialogue.value = settings.largeText;
    this.story.begin(this.sys.settings.key, lines, this.preview, onDone !== undefined);
    this.dialogue = new DialoguePlayer(lines, {
      ...dialogueLayout(this.largeDialogue.value),
      balanceLines: true,
      typeMs: Math.round(DIALOGUE_TYPE_MS * textSpeedFactor(settings.textSpeed)),
    });
    this.dialogueOnDone = onDone ?? null;
    this.highlightRing?.setVisible(false);
    this.pairWaitText?.setVisible(false);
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
    // `this.dialogue` 已经是非空，`restoreControl()` 会按状态收掉摇杆；
    // 不要在这里直接 setEnabled——直接调用会和统一判定打架（2026-11-29 锅盖卡人）。
    this.restoreControl();
    this.attackFx?.hide();
    // 幕标记（「◆ 躲到屏风后」/草堆点）跟着对话一起收：`syncHideMarker()` 自己的条件里就有
    // `!this.dialogue`，但以前没人在这里叫它，门开之后再按 E 看 `gate-repeat` 时金标会留在
    // 对话框背后（2026-12-06 邮件 243 实机截图里能看到）。
    this.syncHideMarker();
    this.releaseUiFocus();
    this.handleDialogueEvents(this.dialogue.start());
  }

  /**
   * 对话一开就把 Compose 的焦点收掉。
   *
   * 2026-12-06 邮件 242 实测：躲进屏风后底部操作条从「离开」换成对话面板，被聚焦的按钮消失，
   * 焦点落回顶栏的「菜单」图标；玩家按 Enter 推进台词时，**同一次 keydown** 被键盘源当成
   * `activate` —— 菜单当场弹出、台词冻在第一句。和 `MODAL_NO_AUTOFOCUS` 是同一个雷，
   * 这里用「对话期间谁都不持焦点」拆掉它（指针点击推进照旧）。
   */
  private releaseUiFocus(): void {
    try {
      const focused = this.mvvm.focus.focusedWidget;
      if (focused) this.mvvm.focus.blur(focused);
    } catch {
      // 焦点系统还没挂上（单测/无 UI 场景）时不用管。
    }
  }

  private handleDialogueEvents(events: readonly DialogueEvent[]): void {
    for (const event of events) {
      if (event.type === 'line') {
        const firstPage = event.pageIndex === 0;
        const tone = speakerToneForLine(event.line);
        this.dialogueRole = event.line.role ?? null;
        this.dialogueTone.value = tone;
        this.dialogueSpeaker.value = speakerLabelForLine(event.line);
        this.dialoguePageIndex.value = event.pageIndex;
        this.dialoguePageCount.value = event.pageCount;
        // 大字档一句分成多页时每页都会重新派发 line；音效、变身和换脸只在本行第一页做一次。
        if (firstPage) {
          // 一次性音效是表现型：只有这一行真的被看见才响（播了不补）。
          if (event.line.sfx !== undefined) {
            audioDirector.playSfxAt(event.line.sfx, { volume: 0.55, rate: 0.95 });
          }
          if (this.flightKillPlaying && event.index === FLIGHT_KILL_TRANSFORM_INDEX) {
            // 得手那一拍：画面还在演变化，立绘停在老肯；同时收掉真老麦的身体、
            // 把 HUD 名牌换成老麦，并按「每次解离+善变成功都重计」刷新时限。
            // 下一句老麦开口时由下面的分支原地 soft 换脸（同一侧，不滑入）。
            const dropAt = this.pairMai?.position;
            if (dropAt) this.playKillDrop(dropAt);
            this.applyMaiTransform();
            this.softPortraitSwitch = '老麦';
          } else if (this.softPortraitSwitch !== null && event.line.speaker === this.softPortraitSwitch) {
            const side = this.portrait?.currentSide ?? 'right';
            this.portrait?.alignForLine(event.line, { soft: true, side });
            this.softPortraitSwitch = null;
          } else {
            // 谁开口谁上脸（老麦/老肯/小白/周全都有立绘；旁白收脸）。
            this.portrait?.alignForLine(event.line);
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
    if (this.story.blocked || this.historyModal?.open) return;
    if (this.reading.pressed) return;
    if (!this.dialogue) return;
    if (this.mvvm.modal.top !== null || this.menuModal?.open === true || this.mapOpen || this.exitModal?.open === true) return;
    this.cancelAutoAdvance();
    this.handleDialogueEvents(this.dialogue.requestAdvance());
  }

  private skipDialogue(): void {
    if (!this.dialogue) return;
    this.cancelAutoAdvance();
    this.finishDialogue();
  }

  private finishDialogue(): void {
    this.cancelAutoAdvance();
    this.dialogue = null;
    this.dialogueVisible.value = false;
    this.dialogueSpeaker.value = '';
    this.dialogueTone.value = 'default';
    this.dialogueText.value = '';
    this.dialogueHint.value = '继续';
    this.dialoguePageIndex.value = 0;
    this.dialoguePageCount.value = 1;
    this.portrait?.hide();
    const done = this.dialogueOnDone;
    this.dialogueOnDone = null;
    done?.();
    // 机制：`startDialogue()` 会借走摇杆，**每一段对话收尾都必须还回来**。
    // 2026-11-29 用户实测「跟锅盖对话之后人被卡住了」：`stove-loot` / `backdoor` /
    // `gate-repeat` 这类没有 onDone 的对话以前只关不开，玩家永远动不了。
    this.restoreControl();
  }

  /**
   * 「现在能不能动」的唯一判定。
   *
   * 对话借走控制权之后由这里统一归还；关闭时只要还有任何东西压着（结束卡/演出/转场/
   * 遭遇战/躲藏/地图/菜单/被驱逐），就继续保持禁用。新增「借走控制权」的状态时
   * 必须同步加进这个列表，否则就会出现「对话结束人卡住」。
   */
  private restoreControl(): void {
    if (!this.joystick) return;
    const blocked =
      this.ended ||
      this.dialogue !== null ||
      this.cardVisible ||
      this.warping ||
      this.strikePlaying ||
      this.encountering ||
      this.hidden !== null ||
      this.doorOpening ||
      this.mapOpen ||
      this.menuModal?.open === true ||
      this.exitModal?.open === true ||
      this.answerModal?.open === true ||
      this.flightModal?.open === true ||
      this.questPanel?.open === true ||
      this.tutorial?.active === true ||
      this.promptPending ||
      this.beatLock ||
      this.phase === 'expelled' ||
      this.phase === 'done' ||
      this.phase === 'failed';
    /**
     * Phaser 会在失焦时 resetKeys；场景内模态不触发 Phaser pause，单独清移动键。
     *
     * `this.keys` 只有 WASD / 方向 / R（移动轮询用）；E / K / Shift / 回车空格走
     * `keydown-*` 事件，不在这张表里，所以每帧 reset 不会吞掉它们的按键事件。
     * 反过来，如果模态期间不 reset，关闭后「按着 W 打开地图、再关地图」会继续滑出去。
     */
    if (blocked) {
      this.running = false;
      this.moveSpeed = 0;
      if (this.keys) {
        for (const key of Object.values(this.keys)) if (key.isDown) key.reset();
      }
    }
    if (blocked || this.phase !== 'explore' || this.mvvm.modal.top !== null) this.look.reset();
    this.joystick.syncEnabled(!blocked);
  }

  private cancelAutoAdvance(): void {
    this.reading.cancel();
    this.autoTimer?.remove();
    this.autoTimer = null;
  }

  private scheduleAutoAdvance(): void {
    this.cancelAutoAdvance();
    if (this.story.fast.value || this.historyModal?.open) return;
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

  /**
   * 追踪段被看见：先播「发现者」的台词，台词收完再弹失败卡（2026-12-11 邮件 255 第 6 条）。
   *
   * 用户原文给了三句话（老肯/老麦、太监、御厨），说话人由
   * `trackingSpotterForKind()` / `trackingSpotterForPair()` 认出来；
   * 重开点由 `trackingCheckpointFor(phase)` 给（pair→`pair`、haystack/return→`stove`、follow→`follow`）。
   *
   * **不在这里进战斗**：剧本幕优先判负。`skipDialogue()` 也会走 `finishDialogue()` →
   * `done()`，所以「跳过」同样会落到失败卡，不会把玩家留在自由活动里。
   */
  private failSpotted(spotter: TrackingSpotter): void {
    if (this.ended || this.dialogue || this.cardVisible) return;
    const phase = this.phase;
    const checkpoint = isTrackingPhase(phase) ? trackingCheckpointFor(phase) : this.retryPhase;
    const line = trackingSpotLine(spotter);
    this.joystick?.setEnabled(false);
    this.attackFx?.hide();
    this.highlightRing?.setVisible(false);
    this.startDialogue([line], () => {
      if (this.ended) return;
      this.fail({ spotter }, checkpoint);
    });
  }

  private fail(cause: KitchenFailure, checkpoint: KitchenCheckpoint): void {
    if (this.ended) return;
    const failure = kitchenFailure(cause, checkpoint, this.phase, this.failureStreak);
    if (discoveredOnFailure(cause)) this.recap.discoveries++;
    this.lastFailReason = failure.reason;
    this.failureStreak = failure.streak;
    this.ended = true;
    this.phase = 'failed';
    this.clearActionHud();
    this.joystick?.setEnabled(false);
    this.dialogue = null;
    this.dialogueVisible.value = false;
    this.syncHideMarker();
    this.pairWaitText?.setVisible(false);
    this.attackFx?.hide();
    this.alertText.value = '';
    this.alertBorder?.clear();
    this.failCard = openKitchenFailCard(this.mvvm, {
      failure,
      hasTexture: key => this.textures.exists(key),
      attackKey: BACKSTAB_KEY,
      onRetry: () => {
        this.failCard = null;
        // 「重生不复活」：把本次运行已经清掉的巡逻一起带回去（逗号分隔）。
        // 不传的话，重开点会把背刺过的怪重新刷出来，玩家得再杀一遍。
        this.scene.restart({
          retry: checkpoint,
          failureStreak: failure.streak,
          kitchenRecap: this.recap,
          preview: this.preview,
          ...(this.postgame ? { postgame: true } : {}),
          ...(this.clearedEnemies.size > 0
            ? { cleared: [...this.clearedEnemies].join(',') }
            : {}),
        });
      },
      onTitle: () => {
        void enterModule(this, 'title');
      },
    });
  }

  /**
   * 结束/失败时把底部按钮条归零。
   *
   * `update()` 在 done/failed 会提前 return，`updateNear()` 不再跑，
   * 于是 `interactAvailable` 会停在最后一帧的值——屏幕上就留下一个还能按的「离开」。
   */
  private clearActionHud(): void {
    this.runOver.value = true;
    this.interactAvailable.value = false;
    this.interactLabel.value = interactHint('交互');
    this.backstabAvailable.value = false;
    this.sneakOn.value = false;
    this.alertText.value = '';
    this.alertBorder?.clear();
    // 结束/失败时把伪装徽章一起收掉，别让倒计时停在屏幕上。
    this.disguiseVisible.value = false;
    this.disguisedFlag.value = false;
    this.stealthDisguisedFlag.value = false;
    this.alertText.value = '';
    this.alertBorder?.clear();
    // 头顶电子屏也收掉（`syncStealthBadge()` 的 `!this.ended` 已经会收，
    // 这里再显式一次：`showDone()` 先把 ended 置真，不会再走 tick）。
    this.stealthDisguised = false;
    this.stealthRemainingMs = 0;
    this.stealthBadge?.setVisible(false);
    this.stealthClockText?.setVisible(false);
  }

  private showDone(): void {
    if (this.ended) return;
    this.ended = true;
    this.phase = 'done';
    if (this.resumePhase !== 'done') saveProgress('kitchen.done', { preview: this.preview, kitchenRecap: this.recap });
    this.clearActionHud();
    this.joystick?.setEnabled(false);
    this.attackFx?.hide();
    this.syncHideMarker();
    this.pairWaitText?.setVisible(false);
    this.alertBorder?.clear();
    this.alertText.value = '';
    this.objective.value = KITCHEN_OBJECTIVES.done;
    // 结算画面背后别是钥匙孔：把玩家周围摊开，结束卡压在一整片看得清的御膳房上。
    const tile = this.player ? worldToTile(this.room, this.player.position) : null;
    if (tile) this.revealAround(tile.col, tile.row, 5);
    // 正式流程：沿用 finishKitchen 的白闪，不弹结束卡，直接进慈宁宫；预览保留原卡。
    if (!this.preview) {
      void enterModule(this, 'ch01Cining', { resume: 'explore' });
      return;
    }
    this.endCard = openKitchenEndCard(this.mvvm, {
      recap: this.missingFinalRecap ? null : this.recap,
      preview: this.preview,
      onRestart: () => {
        this.endCard = null;
        this.scene.restart({ retry: 'explore', preview: this.preview, kitchenRecap: newKitchenRecap() });
      },
      onTitle: () => {
        void enterModule(this, 'title');
      },
    });
  }

  // ---------------------------------------------------------------- 菜单 / 存档

  /** 当前能否存档（唯一判定在 `app/save/save-availability.ts`）。 */
  private saveAvailability(): SaveAvailability {
    return evaluateSaveAvailability({
      preview: this.preview,
      module: 'ch01Kitchen',
      phase: this.phase,
      dialogue: this.dialogue !== null,
      performance: false,
      transition: false,
      cutscene: false,
      card: this.cardVisible,
      ended: this.ended || this.phase === 'done' || this.phase === 'failed',
      modalOpen: this.menuModal?.open === true || this.mapOpen || this.exitModal?.open === true,
    });
  }

  /* ------------------------------------------------------------------ *
   * 区域地图（2026-11-29；2026-12-21 邮件 271 抽到公共 area-map）
   * ------------------------------------------------------------------ */

  /** 区域地图控制器：与慈宁宫共用同一份画布绘制 / 屏幕层覆盖层 / 防误触与关闭逻辑。 */
  private areaMap(): AreaMapController {
    this.areaMapCtl ??= new AreaMapController({
      scene: this,
      keepTextureOnClose: false,
      isPointerCloseBlocked: () => this.tutorial?.active === true,
      onClosed: () => {
        this.actionHidden.value = false;
        this.restoreControl();
      },
    });
    return this.areaMapCtl;
  }

  private get mapOpen(): boolean {
    return this.areaMapCtl?.isOpen === true;
  }

  /**
   * 打开「御膳房 · 地图」：公共 `drawAreaMap` 画完整底图，没去过的整格黑掉。
   *
   * 原生屏幕层（不再用 Compose 模态——真机上只剩空框、关不掉）：夜色遮罩 + 地图图 + 标题 +
   * 「点任意处关闭」，任何 pointerdown 都关，返回键也关。`onLocated` 是首次看地图的教学：
   * 点自己的金点返回。不画敌人/视锥/巡逻；对话/演出/转场期间不允许打开。
   */
  private openMap(onLocated?: () => void): void {
    if (this.mapOpen) return;
    if (this.menuModal?.open === true) return;
    if (this.ended || this.dialogue || this.cardVisible || this.warping || this.strikePlaying) return;
    if (this.phase === 'done' || this.phase === 'failed') return;
    const locatedPlayer = onLocated && this.player ? this.player : null;
    const opened = this.areaMap().open({
      textureKey: Ch01KitchenScene.MAP_PREVIEW_KEY,
      title: `${this.room.title} · 地图`,
      draw: {
        room: this.room,
        tile: Ch01KitchenScene.MAP_TILE,
        explored: this.explored,
        terrain: { single: CH01_KITCHEN_ASSET_KEYS.map.kitchen },
        zones: KITCHEN_ZONES,
        player: this.player ? this.player.position : null,
      },
      ...(locatedPlayer
        ? {
            onOpened: (layout) => {
              layout.hideCloseHint();
              const p = layout.toDesign(locatedPlayer.position.x, locatedPlayer.position.y);
              this.tutorial?.show({
                text: MAP_LOCATE,
                target: () => ({ x: p.x - 48, y: p.y - 48, width: 96, height: 96 }),
                onActivate: () => {
                  onLocated?.();
                  this.closeMap();
                },
              });
            },
          }
        : {}),
    });
    if (!opened) {
      this.flashSneakHint('地图绘制失败');
      return;
    }
    this.actionHidden.value = true;
    this.joystick?.setEnabled(false);
  }

  private closeMap(): void {
    this.areaMapCtl?.close();
  }

  private openMenu(): void {
    this.reading.cancel();
    if (this.mapOpen) this.closeMap();
    if (this.menuModal?.open === true) return;
    this.cancelAutoAdvance();
    this.menuModal = openGameMenu(this.mvvm, {
      preview: this.preview,
      availability: this.saveAvailability(),
      ...(this.canOpenQuests() ? { onQuests: () => this.openQuests() } : {}),
      sceneLabel: '御膳房',
      onSave: (slot) => this.saveToSlot(slot),
      onLoad: (save) => {
        void this.loadSave(save);
      },
      onRequestTitle: () => this.openExitConfirm(),
      run: this.bag.read(),
      allowItemUse: true,
      allowSkillUpgrade: true,
      onUpgradeSkill: (characterId, skillId) => this.bag.upgradeSkill(characterId, skillId),
      // 心图点亮：探索阶段可点，战斗/金殿菜单只读（本场景的菜单只在探索里开）。
      allowHeartUnlock: true,
      onUnlockHeartNode: (characterId, nodeId) => this.bag.unlockHeartNode(characterId, nodeId),
      onViewItem: (id) => this.bag.view(id),
      onUseItem: (id) => this.bag.use(id),
      // 识能碎屑兑换（任务 2）：探索/准备阶段可换，战斗中（本菜单）只读。
      onExchangeChips: () => this.bag.exchangeChips(),
      onClose: () => {
        this.menuModal = null;
        if (this.dialogue) this.scheduleAutoAdvance();
      },
    });
  }

  /**
   * 写一个槽位。
   *
   * `dorm` 字段写 `{ talkedZheng: true, phoneFound: true }`：能进御膳房就说明第一节已经打完，
   * 这叫状态事实而不是占位值；读档时不拿它恢复寝室流程（`flowSnapshotFromSave` 只认寝室档）。
   * 存档不碰 `progress`（检查点仍由既有的 `saveProgress()` 维护）。
   */
  private saveToSlot(slot: SaveSlotId): SaveWriteResult {
    const player = this.player;
    if (!player) return { ok: false, slot, reason: 'serialize' };
    // 预览不得写盘：正常入口已由 saveAvailability() 的 preview 拦住，这里再做一层防御。
    if (this.preview) return { ok: false, slot, reason: 'unavailable' };
    const save = createSaveData({
      ...playClock.snapshot(),
      slot,
      module: 'ch01Kitchen',
      objective: this.objective.value,
      bgmId: bgmManager.currentBgmId,
      player: {
        x: player.position.x - this.room.origin.x,
        y: player.position.y - this.room.origin.y,
        facing: player.facing,
      },
      dorm: { talkedZheng: true, phoneFound: true },
      // 背刺/战斗清掉的巡逻写进 flags（2026-12-11 邮件 255 第 5 条）：
      // 读档不复活它们。`clearedEnemies` 同时也会在失败重开的 retry payload 里带回去。
      // 通关后回传膳门态（邮件 uid=266，2026-12-20 修正）：只记 `kitchen.postgame`，不写清怪记录——
      // 返回御膳房时巡逻敌人全部重置刷新，读档也按正常巡逻配置全员在场（不变成无敌人）。
      flags: {
        ...(this.postgame ? { [KITCHEN_POSTGAME_FLAG]: true } : {}),
        ...(!this.postgame && this.clearedEnemies.size > 0 ? { 'kitchen.cleared': [...this.clearedEnemies].join(',') } : {}),
      },
      // 回走态的故事进度仍在慈宁宫：存档检查点记 `cining.explore`，不回退成 `kitchen.explore`。
      ...(this.postgame ? { checkpoint: KITCHEN_POSTGAME_CHECKPOINT } : {}),
      run: loadRunState(),
      kitchenRecap: this.recap,
      // 已探索格随正式存档 v1 持久化（只存格集合，读档后由暗幕既有重建路径重画）。
      kitchenExplored: collectKitchenExplored(this.explored),
    });
    return writeSlot(save);
  }

  private async loadSave(save: SaveDataV1): Promise<void> {
    this.cancelAutoAdvance();
    audioDirector.stopAllLoops();
    await restoreSaveFromScene(this, save, { preview: this.preview });
  }

  /** 读档：位置/朝向落点（流程与服务入口一律从 explore 起）。 */
  private applyRestoredPlayer(): void {
    const save = this.restore;
    if (!save || !this.player) return;
    const plan = resolvePlayerRestore(this.room, KITCHEN_PLAYER_FOOT, save.player);
    if (!plan.exact) {
      console.info(`[ch01-kitchen] 存档坐标不可用（${plan.reason}），回退出生点`);
    }
    this.player.moveTo(plan.position, plan.facing, false, 0);
    // 相机是 follow 模式，不显式对准会在读档第一帧从出生点滑过来。
    this.cameras.main.centerOn(plan.position.x, plan.position.y);
  }

  private applyRestoredBgm(): void {
    const save = this.restore;
    if (!save || save.module !== 'ch01Kitchen') return;
    const plan = planBgmRestore({
      saved: save.bgmId,
      currentId: bgmManager.currentBgmId,
      playing: bgmManager.currentSound?.isPlaying === true,
    });
    if (plan.action === 'play') {
      // 显式 play：不能只靠场景绑定表（它只知道「御膳房默认放危机曲」）。
      bgmManager.play(plan.id);
    }
  }

  /** 从存档进入自由探索：先照亮存档位置那一圈，再走正常的 `beginExplore()`。 */
  private startFromRestore(): void {
    if (this.player) {
      const tile = worldToTile(this.room, this.player.position);
      if (tile) this.revealAround(tile.col, tile.row, 2);
    }
    this.beginExplore();
  }

  private openExitConfirm(): void {
    if (this.exitModal?.open === true) return;
    this.exitModal = openKitchenExitConfirm(this.mvvm, {
      onTitle: () => {
        void enterModule(this, 'title');
      },
      onClose: () => {
        this.exitModal = null;
      },
    });
  }

  private onShutdown(): void {
    destroyExplorePickup(this);
    this.explorePickup = null;
    for (const chest of this.chests) chest.view.destroy();
    this.chests = [];
    this.story.reset();
    if (import.meta.env.DEV) {
      delete (window as unknown as { __avmKitchen?: () => unknown }).__avmKitchen;
    }
    audioDirector.stopAllLoops();
    this.alarm?.destroy();
    this.alarm = null;
    this.heartbeatOn = false;
    this.cancelAutoAdvance();
    this.cardTimer?.remove();
    this.cardTimer = null;
    this.input.off('pointerdown', this.onScenePointerDown, this);
    this.input.off('pointermove', this.onLookMove, this);
    this.input.off('pointerup', this.onLookUp, this);
    this.input.off('pointerupoutside', this.onLookUp, this);
    this.input.off('gameout', this.onLookMouseOut, this);
    this.game.events.off(Phaser.Core.Events.BLUR, this.look.reset, this.look);
    this.look.reset();
    const keyboard = this.input.keyboard;
    keyboard?.off('keydown-E', this.onInteractKey, this);
    keyboard?.off(`keydown-${BACKSTAB_KEY}`, this.onBackstabKey, this);
    keyboard?.off('keydown-SHIFT', this.onSneakKey, this);
    keyboard?.off('keydown-SPACE', this.onAdvanceKey, this);
    keyboard?.off('keydown-ENTER', this.onAdvanceKey, this);
    this.joystick?.destroy();
    this.joystick = null;
    this.failCard?.close('scene');
    this.failCard = null;
    this.endCard?.close('scene');
    this.endCard = null;
    this.exitModal?.close('scene');
    this.exitModal = null;
    this.historyModal?.close('scene');
    this.historyModal = null;
    this.menuModal?.close('scene');
    this.menuModal = null;
    this.answerModal?.close('scene');
    this.answerModal = null;
    this.answerTimer?.remove();
    this.answerTimer = null;
    this.flightModal?.close('scene');
    this.flightModal = null;
    this.flightTimer?.remove();
    this.flightTimer = null;
    this.choiceRemainingMs.value = 0;
    this.areaMapCtl?.destroy();
    this.areaMapCtl = null;
    for (const enemy of this.enemies) enemy.destroy();
    this.enemies = [];
    this.pairMai?.destroy();
    this.pairKen?.destroy();
    this.pairMai = null;
    this.pairKen = null;
    this.disguiseBody = null;
    this.disguiseBodyCast = null;
    this.view?.destroy();
    this.view = null;
    this.player?.destroy();
    this.player = null;
    this.xiaobai?.destroy();
    this.xiaobai = null;
    this.card?.destroy();
    this.card = null;
    this.atmosphere?.destroy();
    this.atmosphere = null;
    this.fog?.destroy();
    this.fog = null;
    this.fogCanvas = null;
    if (this.textures.exists(this.fogKey)) this.textures.remove(this.fogKey);
    // 先把探索遮罩存进房间记忆，再销毁纹理：战斗换场景回来要原样贴回去。
    if (this.exploredCanvas) {
      try {
        const ctx = this.exploredCanvas.getContext();
        rememberFogMask(
          this.room.id,
          ctx.getImageData(0, 0, this.exploredCanvas.width, this.exploredCanvas.height),
        );
      } catch {
        // 取像素失败（极少数上下文丢失）就退回格集合，场景仍能按格补亮。
      }
    }
    this.exploredCanvas = null;
    if (this.textures.exists(this.exploredKey)) this.textures.remove(this.exploredKey);
    // 预览离开后不把预览里的探索记忆留给正式周目。
    if (this.preview) clearFogMemory(this.room.id);
    this.cones?.destroy();
    this.cones = null;
    this.alertBorder?.destroy();
    this.alertBorder = null;
    this.hideMarkerText?.destroy();
    this.hideMarkerText = null;
    this.hideMarkerRing?.destroy();
    this.hideMarkerRing = null;
    this.screenVeil?.destroy();
    this.screenVeil = null;
    this.hideMarkerTween?.remove();
    this.hideMarkerTween = null;
    this.pairWaitText?.destroy();
    this.pairWaitText = null;
    this.attackFx?.destroy();
    this.attackFx = null;
    this.stealthBadge?.destroy();
    this.stealthBadge = null;
    this.stealthClockText?.destroy();
    this.stealthClockText = null;
    this.highlightRing?.destroy();
    this.highlightRing = null;
    this.tutorial?.destroy();
    this.tutorial = null;
    this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncQuestFeedback, this);
    this.questFeedback?.clear();
    this.questFeedback = null;
    this.questSummary.value = '';
    this.questMarkers?.destroy();
    this.questMarkers = null;
    this.doorLight?.destroy();
    this.doorLight = null;
    if (this.textures.exists(Ch01KitchenScene.DOOR_LIGHT_KEY)) {
      this.textures.remove(Ch01KitchenScene.DOOR_LIGHT_KEY);
    }
    this.warp?.destroy();
    this.warp = null;
    this.warping = false;
    this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncAlerts, this);
    this.expelWarning?.destroy();
    this.expelWarning = null;
    this.alertMeter?.destroy();
    this.alertMeter = null;
    this.alertEye?.destroy();
    this.alertEye = null;
    this.chaseHints?.destroy();
    this.chaseHints = null;
    this.expelVeil?.destroy();
    this.expelVeil = null;
    this.expelHint?.destroy();
    this.expelHint = null;
    this.dialogue = null;
    this.portrait?.destroy();
    this.portrait = null;
    this.keys = null;
  }
}
