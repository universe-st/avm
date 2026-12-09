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
  CH01_Q_FRAME,
  CH01_Q_STATIC_SPRITES,
  CH01_Q_WALK_FRAME_COUNT,
  CH01_Q_WALK_SHEETS,
} from '../assets/keys';
import { PlayerActor } from '../actors/player-actor';
import { KitchenEnemy } from '../actors/kitchen-enemy';
import { PairActor } from '../actors/pair-actor';
import { Ch01KitchenRoomView } from '../world/ch01-kitchen-room-view';
import {
  clearFogMemory,
  fogMemoryFor,
  rememberFogMask,
} from '../world/kitchen-fog-memory';
import { buildKitchenHud } from '../ui/ch01-kitchen-hud';
import { interactHint } from '../ui/interaction-hint';
import {
  openKitchenEndCard,
  openKitchenExitConfirm,
  openKitchenFailCard,
} from '../ui/kitchen-modals';
import { LAYERS, SCREEN_LAYERS } from '../render/layers';
import { SCENE_KEYS } from '../app/scene-keys';
import { applyCamera, getViewportPlan } from '../app/viewport';
import { enterModule } from '../app/director';
import { saveProgress } from '../app/progress';
import { loadRunState, saveRunState } from '../app/run-store';
import { previewRun } from '../rpg/run-state';
import { useFieldItem } from '../rpg/run-state';
import { CH01_KITCHEN_BATTLE_ID } from '../battle/data/ch01-kitchen';
import { audioDirector } from '../audio/audio-director';
import { bgmManager } from '../audio/bgm-manager';
import { CH01_KITCHEN_ASSET_KEYS, KITCHEN_CAST } from '../assets/keys';
import { typeVoiceForSpeaker } from '../audio/type-voice';
import { autoAdvanceDelay, resolveReducedMotion, settings, textSpeedFactor } from '../app/settings';
import { isStageLaunchContext, stageBoolParam, stageParam, type StageLaunchContext } from '../dev/stage-types';
import {
  CH01_KITCHEN_ROOM,
  KITCHEN_ZONES,
} from '../map/rooms/ch01-kitchen';
import { canBackstab, contactInitiative } from '../map/core/ambush';
import { canStartSneak, canKeepSneak } from '../map/core/cover';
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
import { frameIndexAt, sequenceDuration } from '../battle/core/frame-sequence';
import { meleeStrikePoint } from '../battle/layout';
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
import { KITCHEN_PLAYER_FOOT } from '../map/player-foot';
import {
  facingFromVector,
  moveWithCollision,
  normalizeDirection,
} from '../map/core/collision';
import type { HideDef, InteractableDef, MapPoint, RoomDef } from '../map/types';
import {
  KITCHEN_CHAPTER_CARD,
  KITCHEN_HIDE_PROMPTS,
  KITCHEN_HIDE_SCREEN_MARKER,
  KITCHEN_HIDE_HAY_MARKER,
  KITCHEN_INTERACTABLE_PROMPTS,
  KITCHEN_NODES,
  KITCHEN_OBJECTIVES,
  type KitchenInteractableId,
} from '../story/ch01-kitchen';
import {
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
  FOLLOW_START_LINES,
  addSuspicion,
  flightArrivalLines,
  followAnswerLine,
  followTurnsEarly,
  formatDisguiseClock,
  nextSuspicion,
  type FollowAnswerWord,
  type FollowBeat,
} from '../story/ch01-kitchen-follow';
import { DialoguePlayer, type DialogueEvent } from '../story/dialogue-player';
import {
  DIALOGUE_PAGE_CHARS,
  DIALOGUE_TYPE_MS,
  speakerLabel,
  speakerTone,
  type DialogueLine,
  type SpeakerTone,
} from '../story/dialogue';
import { DialogueHistory } from '../story/dialogue-history';
import { openDialogueHistory } from '../ui/history-modal';
import { openStoryChoice } from '../ui/story-choice';
import { DialoguePortrait } from '../ui/dialogue-portrait';
import { openGameMenu } from '../ui/game-menu';
import { GOLD, TitleCard, makeSceneText } from '../ui/cinematic';
import { addVignette, impactRing, sparkBurst } from '../ui/fx-kit';
import { playDreamWarp, type DreamWarpHandle } from '../ui/dream-warp';
import type { KitchenEnemyKind } from '../battle/data/kitchen-encounter';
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
import { planBgmRestore, resolvePlayerRestore } from '../app/save/restore-plan';
import { restoreSaveFromScene } from '../app/save/load';
import { kitchenGuideBearing, kitchenGuideTarget, type KitchenGuideTarget } from '../story/ch01-kitchen-guide';
import { KitchenGuideDisc } from '../ui/kitchen-guide-disc';

const PLAYER_SCALE = 0.6138;
const PLAYER_HEAD_OFFSET = 232;
/**
 * 移动速度（2026-11-29 用户「移动太慢」）：
 * 走 250 / 跑 380 / 潜行 130。追击速度下限 265 卡在走与跑之间——
 * 走路甩不掉追兵，必须跑或断视线。
 */
const WALK_SPEED = 250;
const SNEAK_SPEED = 130;
const RUN_SPEED = 380;
/** 驱逐/战斗回来后的宽限：这段时间目光不涨警觉，免得刚落地就被二次盯上。 */
const REENTRY_GRACE_MS = 2500;
/** 「贴着墙才能潜行」提示停留时长。 */
const SNEAK_HINT_MS = 1500;
const BACKSTAB_KEY = 'K';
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

interface MovementKeys {
  readonly W: Phaser.Input.Keyboard.Key;
  readonly A: Phaser.Input.Keyboard.Key;
  readonly S: Phaser.Input.Keyboard.Key;
  readonly D: Phaser.Input.Keyboard.Key;
  readonly UP: Phaser.Input.Keyboard.Key;
  readonly DOWN: Phaser.Input.Keyboard.Key;
  readonly LEFT: Phaser.Input.Keyboard.Key;
  readonly RIGHT: Phaser.Input.Keyboard.Key;
}

type KitchenPhase =
  | 'intro'
  | 'explore'
  | 'gate'
  | 'hide'
  | 'pair'
  | 'haystack'
  /** 得手后跟老麦走回灶台端菜（2026-12-06）。 */
  | 'return'
  | 'follow'
  | 'flight'
  | 'expelled'
  | 'done'
  | 'failed';
type FollowStop = 'none' | FollowBeat['id'] | 'guard' | 'gate';

/**
 * 失败卡的重开检查点。
 *
 * - `pair`（2026-12-06 新增）：第三幕「跟住他们」失败（被看见 / 超到前面）→ 回屏风后重新缀上去，
 *   不再从传膳门闩 + 9 秒躲藏窗口重演一遍；
 * - `stove`（2026-12-06 新增）：灶台到草堆这段失败（没躲好、躲了橱柜）→ 回灶台前重来；
 * - `follow`：第四幕之后。
 */
type KitchenCheckpoint = 'explore' | 'gate' | 'pair' | 'stove' | 'follow';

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
  readonly retry?: KitchenCheckpoint;
  /** 战斗里已经解决掉的巡逻 id：重开时不再生成。 */
  readonly cleared?: string;
  /** 从战斗打回来时保持预览态，不写真实进度。 */
  readonly preview?: boolean;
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
 * 第一章第二节《御膳房》P1 白盒。
 *
 * 一张 32×64 灰盒地图；玩家视野/迷雾、巡逻/警戒、背后偷袭、躲藏、
 * 门开躲屏风、草堆偷袭老肯。第四/五幕只做到结束卡 stub。
 */
export class Ch01KitchenScene extends UIScene {
  private room: RoomDef = CH01_KITCHEN_ROOM;
  /** 已经被战斗清掉的巡逻（本次运行内有效）。 */
  private clearedEnemies = new Set<string>();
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
  private promptText: Phaser.GameObjects.Text | null = null;
  private backstabText: Phaser.GameObjects.Text | null = null;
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
   * 追踪段的脚下指引盘（2026-12-09 邮件 254 第 4 条）。
   *
   * 是**新建的专用元素**（`ui/kitchen-guide-disc.ts`），不是交互金圈：
   * 金圈表示「这里能按 E」，指引盘表示「被追踪的人/草堆在这边」，语义不能混。
   */
  private guideDisc: KitchenGuideDisc | null = null;
  /** 门被拉开时漏进走廊的那束暖光（表现型，一次性；见 `showDoorLight()`）。 */
  private doorLight: Phaser.GameObjects.Graphics | null = null;
  private card: TitleCard | null = null;
  private cardTimer: Phaser.Time.TimerEvent | null = null;
  private cardDone = false;

  private joystick: VirtualJoystick | null = null;
  private keys: MovementKeys | null = null;
  private dialogue: DialoguePlayer | null = null;
  /** 对话立绘：每句按 `src/story/portraits.ts` 换脸；SHUTDOWN 销毁、create 重建。 */
  private portrait: DialoguePortrait | null = null;
  private dialogueOnDone: (() => void) | null = null;
  private readonly history = new DialogueHistory();
  private historyModal: ModalHandle | null = null;
  /** 区域地图：原生屏幕层（打开时暂停世界，和菜单同等待遇）。 */
  private mapOpen = false;
  private mapOverlay: Phaser.GameObjects.Container | null = null;
  /** 打开地图的这一下 pointerdown 不能立刻把它关掉。 */
  private mapIgnorePointerUntil = 0;
  private static readonly MAP_PREVIEW_KEY = 'kitchen-map-preview';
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
  private debug = false;
  private previewSpot: string | null = null;
  /** 预览旋钮：`alert=` 直接设警觉，`chasers=` 让前 N 只怪直接追你。 */
  private previewAlert: number | null = null;
  private previewChasers = 0;
  /** 从检查点恢复时直接跳到哪一幕。 */
  private resumePhase: 'explore' | 'done' | null = null;
  private ended = false;
  private cardVisible = false;
  private tutorialDismissed = false;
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
  /** 善变换皮用的替身（复用老肯/老麦的 cast），世界里的“脸”靠它。 */
  private disguiseBody: PairActor | null = null;
  private disguiseBodyCast: 'ken' | 'mai' | null = null;
  /** 上一帧的脚底坐标，用来判断「这一帧在不在走」。 */
  private disguiseBodyLast: MapPoint | null = null;
  private disguised = false;
  private pairAtStove = false;
  private pairWalking = false;
  /** 老麦这一趟要走的拐点，按段推进。 */
  private pairWaypoints: MapPoint[] = [];
  private pairStep = 0;
  private pairWaiting = false;
  /** 第四幕：老麦走向传膳门的逐段路点与停点。 */
  private followPlanSteps: readonly FollowPlanStep[] = [];
  private followStep = 0;
  private followPhase: 'walk' | 'wait' | 'beat' | 'arrival' | 'flight' = 'walk';
  private followStop: FollowStop = 'none';
  private followSuspicion = 0;
  private answerModal: ModalHandle | null = null;
  private answerTimer: Phaser.Time.TimerEvent | null = null;
  private flightModal: ModalHandle | null = null;
  private flightTimer: Phaser.Time.TimerEvent | null = null;
  private flightAttempt = 0;
  /** 善变剩余毫秒（只在世界推进时扣；对话/选项/演出冻结期间暂停）。 */
  private disguiseRemainingMs = 0;
  /** 伪装期的 HUD 名牌：「老肯」→（得手后）「老麦」。 */
  private disguiseLabel = '老肯';
  /** 已经变成老麦：时限不再判负（出门只剩几秒）。 */
  private transformedIntoMai = false;
  /** 疑心从「偷袭后第一次靠近老麦 4 格内」才开始计。 */
  private suspicionArmed = false;
  /** 跟丢（>4.5 格）累计毫秒，满 2 秒 +1 疑心。 */
  private followLostMs = 0;
  /** 「在老麦 2 格内跑」的加疑心冷却，避免一帧 +1 直接满。 */
  private runSuspicionCooldownUntil = 0;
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
  private backstabTarget: KitchenEnemy | null = null;
  private heartbeatOn = false;
  private lastAlert: 'calm' | 'suspicious' | 'chase' = 'calm';
  private sneak = false;
  private running = false;
  private visionClock = 0;
  private coneClock = 0;
  private stepDistance = 0;
  private stepFlip = false;
  private visible: ReadonlySet<string> = new Set<string>();
  private explored = new Set<string>();

  private readonly objective = ref<string>(KITCHEN_OBJECTIVES.explore);
  private readonly dialogueVisible = ref(false);
  private readonly dialogueSpeaker = ref('');
  private readonly dialogueTone = ref<SpeakerTone>('default');
  private readonly dialogueText = ref('');
  private readonly dialogueHint = ref('继续');
  private readonly dialoguePageIndex = ref(0);
  private readonly dialoguePageCount = ref(1);
  private readonly interactLabel = ref('交互');
  private readonly interactAvailable = ref(false);
  private readonly backstabAvailable = ref(false);
  /** 伪装期：底部「偷袭」按钮隐藏（稿本 §4-1），玩家现在只有「跟住」这一件事。 */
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
  /** 屏幕外正在追你的怪：边缘小箭头（减少「背后被贴」的莫名感）。 */
  private chaseHints: Phaser.GameObjects.Graphics | null = null;
  /** 上一帧是否有怪在追；用来在「刚甩掉」那一刻给一句提示。 */
  private wasChasing = false;
  private lostNoticeUntil = 0;
  /** 追击曲是否在放（进 chase 切过去，甩掉后切回潜行曲）。 */
  private chaseBgmOn = false;
  /** 追击结束到这个时间点再切回潜行曲（1.2s 迟滞，防止视线一闪一闪时来回切）。 */
  private chaseBgmReleaseAt = 0;
  private readonly tutorialVisible = ref(false);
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
    this.debug = false;
    this.previewPhase = 'intro';
    this.retryPhase = 'explore';
    this.retried = false;
    this.previewSpot = null;
    this.previewAlert = null;
    this.previewChasers = 0;
    this.resumePhase = null;
    this.restore = null;
    this.tutorialDismissed = false;
    // 场景实例会被复用：这些「一次运行内有效」的闩必须在每次进入时清零，
    // 否则打完一场回来 `encountering` 永远是 true —— 再遇怪也不触发战斗（2026-11-29 实测）。
    this.encountering = false;
    this.clearedEnemies.clear();
    this.retryPoint = null;
    this.exposure = initialExposure();
    this.gazeGraceUntil = 0;
    this.provoked.clear();
    this.strikePlaying = false;
    this.warping = false;
    this.warp = null;
    this.actionHidden.value = false;
    this.sneakHintUntil = 0;
    if (isStageLaunchContext(data)) {
      const context: StageLaunchContext = data;
      this.preview = true;
      this.debug = stageBoolParam(context, 'debug', false);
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
      return;
    }

    // 从别的场景 enterModule 过来时带的是普通对象：先认 preview 标记，
    // 否则"从预览里的结束卡进第二节"会被当成真实流程、写掉玩家进度。
    if (data !== null && typeof data === 'object' && (data as { preview?: unknown }).preview === true) {
      this.preview = true;
    }
    if (data !== null && typeof data === 'object' && 'resume' in data) {
      const resume = (data as { resume?: unknown }).resume;
      if (resume === 'explore' || resume === 'done') this.resumePhase = resume;
    }

    if (isKitchenRetryData(data)) {
      this.retried = true;
      this.retryPhase = data.retry ?? 'explore';
      if (data.cleared) this.clearedEnemies.add(data.cleared);
      if (data.point) this.retryPoint = data.point;
      // 从战斗打回来仍然是预览会话，别写真实进度。
      if (data.preview === true) this.preview = true;
    }

    // 读档：`{ restore: SaveDataV1 }`（由 `restoreSaveFromScene()` 统一投递）。
    // 存档只写在自由探索，所以恢复目标就是「进入 explore」；位置/BGM 在 create 里落。
    this.restore = readRestorePayload(data);
    // 战斗打回来 / 读档回来都算「已经看过指引」，别把教学面板再弹一遍。
    if (this.retried || this.restore) this.tutorialDismissed = true;

    // 只有「从头进本节」才清空探索记忆；战斗回来（retried）与读档都要保留
    // （用户 2026-11-29：探索过的阴影消失状态要扛过一场战斗）。
    if (!this.retried && !this.restore) clearFogMemory(this.room.id);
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
    // 相机跟随玩家滚动；Compose 页面必须钉在屏幕上，否则 HUD 会跟着地图滚走。
    this.page?.setScrollFactor(0);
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
    // 脚下指引盘也在这里收敛：下面的暂停分支一律提前 return，盘跟着一起收掉。
    this.syncGuideDisc();
    const dt = Math.min(50, Math.max(0, delta));
    this.syncDisguiseBody(dt);
    this.drawAlertMeter(time);
    this.drawChaseHints();
    // 菜单打开 = 游戏暂停：对话逐字/巡逻/视锥全部停住，关闭后从原状态继续。
    if (this.menuModal?.open === true || this.mapOpen) {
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
    this.tickDisguise(dt);
    if (this.ended) return;
    if (!this.hidden) this.updateMovement(dt);
    this.updateVision(dt);
    this.updatePatrols(dt);
    this.updateCones(dt);
    this.updatePair(dt);
    this.updateReturnToStove();
    this.updateFollow(dt);
    this.updateFlightPromptApproach();
    this.updateNear();
    this.updateXiaobai();
    if (this.phase === 'hide' && time > this.hideDeadline) {
      // 窗口到点：门照样开、两人照样进来——玩家没躲就是当着门卫的面站在走廊里。
      this.openDoorForPair(() => {
        if (this.hidden) this.beginPairDialogue();
        else this.fail('门卫的红光扫到了你。', 'gate');
      });
    }
  }

  protected content(): void {
    buildKitchenHud({
      objective: this.objective,
      dialogueVisible: this.dialogueVisible,
      dialogueSpeaker: this.dialogueSpeaker,
      dialogueTone: this.dialogueTone,
      dialogueText: this.dialogueText,
      dialogueHint: this.dialogueHint,
      dialoguePageIndex: this.dialoguePageIndex,
      dialoguePageCount: this.dialoguePageCount,
      interactLabel: this.interactLabel,
      interactAvailable: this.interactAvailable,
      backstabAvailable: this.backstabAvailable,
      disguised: this.disguisedFlag,
      disguiseVisible: this.disguiseVisible,
      disguiseName: this.disguiseName,
      disguiseClock: this.disguiseClock,
      disguiseCritical: this.disguiseCritical,
      sneakOn: this.sneakOn,
      sneakReady: this.sneakReady,
      sneakHint: this.sneakHint,
      expelled: this.expelledFlag,
      actionHidden: this.actionHidden,
      alertText: this.alertText,
      tutorialVisible: this.tutorialVisible,
      cardActive: this.cardActive,
      runOver: this.runOver,
      onMenu: () => {
        audioDirector.playClick();
        this.openMenu();
      },
      onMap: () => {
        audioDirector.playClick();
        if (this.mapOpen) this.closeMap();
        else this.openMap();
      },
      onSkipDialogue: () => {
        audioDirector.playClick();
        this.skipDialogue();
      },
      onAuto: () => {
        audioDirector.playClick();
        settings.autoAdvance = !settings.autoAdvance;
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
    if (this.mapOpen) {
      this.closeMap();
      return true;
    }
    if (this.ended) return true;
    this.openExitConfirm();
    return true;
  }

  private resetState(): void {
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
    this.followPlanSteps = [];
    this.followStep = 0;
    this.followPhase = 'walk';
    this.followStop = 'none';
    this.followSuspicion = 0;
    this.answerModal = null;
    this.answerTimer?.remove();
    this.answerTimer = null;
    this.flightModal = null;
    this.flightTimer?.remove();
    this.flightTimer = null;
    this.promptPending = false;
    this.flightAttempt = 0;
    this.disguiseRemainingMs = 0;
    this.disguiseLabel = '老肯';
    this.transformedIntoMai = false;
    this.suspicionArmed = false;
    this.followLostMs = 0;
    this.runSuspicionCooldownUntil = 0;
    this.followEarlyTriggered = false;
    this.flightPromptPending = false;
    this.softPortraitSwitch = null;
    this.flightKillPlaying = false;
    this.promptPending = false;
    this.beatLock = false;
    this.backstabTarget = null;
    this.sneak = false;
    this.running = false;
    this.visionClock = 0;
    this.coneClock = 0;
    // 场景实例复用：不重置会在重进时先按上一局的方向画一帧视锥，
    // 被偷袭判定也会拿旧朝向（2026-12-02 清理时补上）。
    this.headingRad = -Math.PI / 2;
    this.lastCarve = { x: Number.NaN, y: Number.NaN, heading: Number.NaN };
    this.mapOpen = false;
    this.mapOverlay = null;
    this.input.off('pointerdown', this.onMapPointerDown, this);
    this.stepDistance = 0;
    this.stepFlip = false;
    this.visible = new Set<string>();
    // 已探索区域挂在房间级记忆里：战斗换场景回来仍然亮着（用户 2026-11-29 要求）。
    this.explored = fogMemoryFor(this.room.id).tiles;
    this.enemies = [];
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
    this.promptText = null;
    this.backstabText = null;
    this.hideMarkerText = null;
    this.hideMarkerRing = null;
    this.screenVeil = null;
    this.pairWaitText = null;
    this.highlightRing = null;
    this.guideDisc = null;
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
    this.interactLabel.value = '交互';
    this.interactAvailable.value = false;
    this.backstabAvailable.value = false;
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
    this.wasChasing = false;
    this.lostNoticeUntil = 0;
    this.chaseBgmOn = false;
    this.chaseBgmReleaseAt = 0;
    this.tutorialVisible.value = false;
    this.cardActive.value = false;
    this.runOver.value = false;
    this.objective.value = KITCHEN_OBJECTIVES.explore;
  }

  private createWorld(): void {
    this.room = CH01_KITCHEN_ROOM;
    this.view = new Ch01KitchenRoomView(this, this.room, this.debug);
    const spawnAt: readonly [number, number] = this.resolveSpawnAt();
    this.player = new PlayerActor(this, this.room, {
      staticKeys: CH01_Q_STATIC_SPRITES,
      walkSheets: CH01_Q_WALK_SHEETS,
      frameWidth: CH01_Q_FRAME.width,
      frameHeight: CH01_Q_FRAME.height,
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
    this.alertMeter = this.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(SCREEN_LAYERS.stamp)
      .setVisible(false);
    this.chaseHints = this.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(LAYERS.cinematic - 8);

    this.promptText = makeSceneText(this, 0, 0, '', {
      size: 22,
      color: GOLD,
      depth: LAYERS.effects,
      stroke: 4,
    }).setVisible(false);
    this.backstabText = makeSceneText(this, 0, 0, '', {
      size: 22,
      color: 0xffd166,
      depth: LAYERS.effects + 1,
      stroke: 4,
    }).setVisible(false);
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
    this.guideDisc = new KitchenGuideDisc(this, this.reduced);

    this.enemies = this.room.patrols
      ? this.room.patrols
          .filter((def) => !this.clearedEnemies.has(def.id))
          .map((def) => new KitchenEnemy(this, this.room, def))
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
    const plan = getViewportPlan();
    this.joystick = new VirtualJoystick(
      this,
      { x: 152, y: plan.designHeight - 190 },
      96,
      { screenSpace: true },
    );

    const keyboard = this.input.keyboard;
    if (keyboard) {
      this.keys = keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as unknown as MovementKeys;
      keyboard.on('keydown-E', this.onInteractKey, this);
      keyboard.on(`keydown-${BACKSTAB_KEY}`, this.onBackstabKey, this);
      keyboard.on('keydown-SHIFT', this.onSneakKey, this);
      keyboard.on('keydown-SPACE', this.onAdvanceKey, this);
      keyboard.on('keydown-ENTER', this.onAdvanceKey, this);
    }

    this.installDebugHook();
    this.input.once('pointerdown', () => audioDirector.unlock());
    this.input.on('pointerdown', this.onScenePointerDown, this);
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
    });
    (window as unknown as { __avmKitchen?: typeof hook }).__avmKitchen = hook;
  }

  private debugSnapshot(): unknown {
    const player = this.player;
    return {
      exploredCount: this.explored.size,
      mapOpen: this.mapOpen,
      controlEnabled: this.joystick?.isEnabled ?? null,
      dialogueOpen: this.dialogue !== null,
      cardVisible: this.cardVisible,
      phase: this.phase,
      exposure: this.exposure.value,
      exposureStage: this.exposureStageValue.value,
      grace: Math.max(0, Math.round(this.gazeGraceUntil - this.time.now)),
      sneaking: this.sneak,
      crouching: player?.isCrouching ?? false,
      xiaobaiBob: Math.round(this.xiaobaiBob * 10) / 10,
      nearCover: player ? canStartSneak(this.room, player.position) : false,
      hidden: this.hidden,
      disguised: this.disguised,
      followSuspicion: this.followSuspicion,
      followStep: this.followStep,
      followStop: this.followStop,
      flightAttempt: this.flightAttempt,
      answerOpen: this.answerModal?.open === true,
      flightOpen: this.flightModal?.open === true,
      encountering: this.encountering,
      player: player ? { x: player.position.x, y: player.position.y, facing: player.facing } : null,
      pairMai: this.pairMai ? { x: this.pairMai.position.x, y: this.pairMai.position.y } : null,
      pairKen: this.pairKen ? { x: this.pairKen.position.x, y: this.pairKen.position.y } : null,
      disguiseBody: this.disguiseBody
        ? { cast: this.disguiseBodyCast, x: this.disguiseBody.position.x, y: this.disguiseBody.position.y }
        : null,
      /** 追踪段脚下指引盘（邮件 254 第 4 条）：visible + 箭尖朝向（弧度，隐藏时 null）。 */
      guideDisc: this.guideDisc
        ? {
            visible: this.guideDisc.state.visible,
            bearing: Number.isFinite(this.guideDisc.state.bearing)
              ? Math.round(this.guideDisc.state.bearing * 1000) / 1000
              : null,
          }
        : null,
      /** 当前对话页原文（断言新台词真的上屏，不用 OCR）。 */
      dialogueText: this.dialogue?.pageText ?? '',
      dialogueLine: this.dialogue?.state.lineIndex ?? -1,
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
    };
  }

  private startFromPhase(): void {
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
        this.fail('（白盒失败预览）', 'explore');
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
    saveProgress('kitchen.explore', { preview: this.preview });
    this.objective.value = KITCHEN_OBJECTIVES.explore;
    this.tutorialVisible.value = !this.tutorialDismissed;
    this.joystick?.setEnabled(true);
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
   * `prefers-reduced-motion`：不做淡出，亮 320ms 直接撤（不推拉、不呼吸）。
   */
  private showDoorLight(): void {
    this.doorLight?.destroy();
    const mouth = tileCenter(this.room, 15, 4);
    const halfTop = this.room.tileSize * 1.15;
    const halfBottom = this.room.tileSize * 2.1;
    const g = this.add.graphics().setDepth(LAYERS.props + 6);
    g.fillStyle(0xffe0a8, 0.2);
    g.beginPath();
    g.moveTo(mouth.x - halfTop, mouth.y - this.room.tileSize);
    g.lineTo(mouth.x + halfTop, mouth.y - this.room.tileSize);
    g.lineTo(mouth.x + halfBottom, mouth.y + this.room.tileSize * 1.5);
    g.lineTo(mouth.x - halfBottom, mouth.y + this.room.tileSize * 1.5);
    g.closePath();
    g.fillPath();
    this.doorLight = g;
    const clear = (): void => {
      if (this.doorLight === g) this.doorLight = null;
      g.destroy();
    };
    if (this.reduced) {
      this.time.delayedCall(320, clear);
      return;
    }
    this.tweens.add({
      targets: g,
      alpha: 0,
      duration: 900,
      ease: 'Sine.easeOut',
      onComplete: clear,
    });
  }

  /**
   * 进战斗。
   *
   * 两种入口共用一个出口（2026-11-29 需求）：
   * - 被怪贴上：怪的数量 = 同时追你的怪 × 2（场上最多 4，其余援军），
   *   贴你的那只在你视野外 → 敌方先手；
   * - 玩家偷袭：固定 2 只，我方先手。
   *
   * 两个入口都要先播「梦域扭曲」转场再切场景（用户要求：偷袭/被追上都有这个特效）。
   * `point` 是遇敌点：打完回来落这里，不再被扔回柴房出生点。
   */
  private beginEncounter(options: {
    readonly clearedId?: string;
    readonly chasers: number;
    readonly kinds?: readonly KitchenEnemyKind[];
    readonly initiative?: 'party' | 'enemy' | null;
    /** 偷袭已经有了自己的演出，不要再叠一层红闪。 */
    readonly skipAlertFlash?: boolean;
  }): void {
    if (this.ended || this.encountering || this.warping) return;
    this.encountering = true;
    this.actionHidden.value = true;
    this.joystick?.setEnabled(false);
    this.interactAvailable.value = false;
    audioDirector.stopLoop(CH01_KITCHEN_ASSET_KEYS.audio.heartbeat);
    this.heartbeatOn = false;
    const payload = this.buildBattlePayload(options);
    if (options.skipAlertFlash !== true) {
      // 被抓住：先红闪一下，再进扭曲（给「糟了」的反应窗口）。
      this.cameras.main.flash(this.reduced ? 60 : 140, 180, 20, 20);
      audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.alert, { volume: 0.55 });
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
      },
      returnTo: 'kitchen',
      // 一律回「自由探索」：战斗回来必须落遇敌点。旧实现传 'gate' 会让打完一场
      // 就重播一遍门开/躲屏风（9s 窗口），玩家被卡在一段已经演过的过场里。
      resumeAt: 'explore',
      ...(options.clearedId ? { clearedEnemyId: options.clearedId } : {}),
      ...(point ? { point } : {}),
      preview: this.preview,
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
    this.alertEye?.setVisible(false);
    this.chaseHints?.clear();
    this.alertBorder?.clear();
    this.promptText?.setVisible(false);
    this.backstabText?.setVisible(false);
    this.syncHideMarker();
    this.highlightRing?.setVisible(false);
    this.warp = playDreamWarp(this, {
      reduced: this.reduced,
      onComplete: () => {
        void enterModule(this, 'battleKitchen', payload as unknown).catch((error: unknown) => {
          console.warn('[ch01-kitchen] 进入战斗失败', error);
          this.warping = false;
          this.encountering = false;
          this.page?.setVisible(true);
          this.restoreControl();
        });
      },
    });
  }

  /**
   * 两人进门之后的台词（`pair-enter`）。
   *
   * 进到这里的前提是「玩家已经在屏风后」——门已经由 `openDoorForPair()` 开过、
   * 两人已经走到屏风旁边，所以这段台词里那句「你缩在屏风后」和画面对得上。
   */
  private beginPairDialogue(): void {
    if (this.phase !== 'hide') return;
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
      this.fail('柜子里藏不住。', 'stove');
      return;
    }
    this.fail('老肯看见了你。', 'stove');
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
    // 只在「跟随」这一幕生效：躲藏幕是倒计时（他们在门口还没转身），
    // 草堆幕的发现由脚本判定，不重复判。
    if (this.phase !== 'pair') return;
    if (!player || this.hidden || this.ended || this.encountering) return;
    for (const pair of [this.pairMai, this.pairKen]) {
      if (!pair) continue;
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
      this.fail(
        pair === this.pairKen ? '老肯认出了你——这张脸不该出现在这儿。' : '老麦回头看了你一眼，笑意散了。',
        'pair',
      );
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
      this.fail('你走到了他们前头。', 'pair');
    }
  }

  private updatePair(dt: number): void {
    this.pairSpotsPlayer(dt);
    // 行走帧必须每帧推进：卡在原地等玩家时也要能回到静态图，否则会冻在某一帧上。
    this.pairMai?.updateAnimation(dt);
    this.pairKen?.updateAnimation(dt);
    const busy = this.pairWalking || this.pairMai?.walking || this.pairKen?.walking;
    if (!busy && !this.pairWaiting) return;
    this.pairMai?.update(dt);
    this.pairKen?.update(dt);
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

  private updateMovement(deltaMs: number): void {
    const player = this.player;
    if (!player) return;
    // 演出锁（老麦踱过来这类没有台词的过场）：只锁玩家输入，世界照跑。
    if (this.beatLock) {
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
    if (this.joystick) {
      ix += this.joystick.vector.x;
      iy += this.joystick.vector.y;
      this.running = Math.hypot(this.joystick.vector.x, this.joystick.vector.y) > 0.88;
    }
    const direction = normalizeDirection(ix, iy);
    if (Math.abs(direction.x) < 0.001 && Math.abs(direction.y) < 0.001) {
      player.moveTo(player.position, player.facing, false, 0);
      return;
    }
    // 扇形视野用连续朝向；8 向的 `facing` 只负责选贴图，会每 45° 跳一下。
    this.headingRad = Math.atan2(direction.y, direction.x);

    this.dismissTutorial();
    const speed = this.sneak ? SNEAK_SPEED : this.running ? RUN_SPEED : WALK_SPEED;
    const step = (speed * deltaMs) / 1000;
    const result = moveWithCollision(
      this.room,
      player.position,
      { x: direction.x * step, y: direction.y * step },
      KITCHEN_PLAYER_FOOT,
    );
    const facing = facingFromVector(direction.x, direction.y, player.facing);
    const moved =
      result.position.x !== player.position.x || result.position.y !== player.position.y;
    const distance = Math.hypot(
      result.position.x - player.position.x,
      result.position.y - player.position.y,
    );
    player.moveTo(result.position, facing, moved, deltaMs);
    if (moved) this.advanceFootsteps(distance);
  }

  private advanceFootsteps(distance: number): void {
    if (!Number.isFinite(distance) || distance <= 0) return;
    this.stepDistance += distance;
    if (this.stepDistance < 40) return;
    this.stepDistance = 0;
    this.stepFlip = !this.stepFlip;
    audioDirector.playSfxAt(
      this.stepFlip ? CH01_KITCHEN_ASSET_KEYS.audio.stepB : CH01_KITCHEN_ASSET_KEYS.audio.stepA,
      { volume: 0.18, rate: this.stepFlip ? 1.02 : 0.98 },
    );
  }

  private dismissTutorial(): void {
    if (this.tutorialDismissed) return;
    this.tutorialDismissed = true;
    this.tutorialVisible.value = false;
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
    const polygon = castVisionPolygon(this.room, player.position, this.headingRad, {
      fovDeg: 120,
      range: this.playerVisionRange(),
      ambientRange: 2.5 * this.room.tileSize,
      rays: 96,
    });
    const tiles = tilesInPolygon(this.room, player.position, polygon.points, polygon.wallTiles);
    this.visible = tiles;
    for (const key of tiles) this.explored.add(key);
    this.carveVision(polygon);
  }

  /** 暗幕像素 = 多少设计像素。8 = 8 倍放大，边界自带柔和过渡。 */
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
    this.paintVision(mctx, polygon, '255,255,255');
    mctx.restore();
    mask.refresh();
    this.renderFog(polygon);
  }

  /** 把扇形（含脚下柔光 + 命中的整格墙）画到某个 2D 上下文里；擦除和重绘共用同一套几何。 */
  private paintVision(ctx: CanvasRenderingContext2D, polygon: VisionPolygon, tint = '0,0,0'): void {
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
      this.hidden || this.disguised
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
        inCone &&
        hasLineOfSight(this.room, enemy.position, player.position);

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
      if (enemy.phase === 'suspicious' || enemy.alertValue > 0.1) suspicious = true;
      // 第四、五幕是剧本段（伪装/应答/门前）：巡逻只做视觉，不能把人拽进战斗。
      // 剧本幕（躲屏风/进门/跟随/门前）有各自的失败判定，巡逻只做视觉：
      // 让门卫在第二幕「看见」玩家直接进战斗，会把整个门开段落打断（2026-12-06）。
      if (enemy.caught && !this.isScriptedAct) {
        // 被巡逻（御厨/太监/门卫）发现 = 打一场，不是直接判负。
        const initiative = contactInitiative({
          player: player.position,
          playerHeadingRad: this.headingRad,
          enemy: enemy.position,
          fovDeg: 120,
          blocked: !hasLineOfSight(this.room, player.position, enemy.position),
        });
        // 第一个 kind 必须是贴你的那只（战斗里它当「本体」）。
        const chaserKinds = this.enemies
          .filter((candidate) => candidate.phase === 'chase' || candidate === enemy)
          .sort((a, b) => (a === enemy ? -1 : b === enemy ? 1 : 0))
          .map((candidate) => candidate.battleKind);
        this.beginEncounter({
          clearedId: enemy.def.id,
          chasers,
          kinds: chaserKinds,
          initiative,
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

    this.drawAlertBorder(chasing, suspicious);
    this.updateHeartbeat(chasing || this.exposureStageValue.value === 'critical');
    // 刚甩掉的那一刻给一句「甩掉了」，否则玩家不知道警报解没解。
    if (this.wasChasing && !chasing) this.lostNoticeUntil = this.time.now + 1400;
    this.wasChasing = chasing;
    this.alertText.value = chasing
      ? '被看到了！'
      : suspicious
        ? '有动静'
        : this.time.now < this.lostNoticeUntil
          ? '甩掉了'
          : '';
    const state: 'calm' | 'suspicious' | 'chase' = chasing
      ? 'chase'
      : suspicious
        ? 'suspicious'
        : 'calm';
    if (state !== this.lastAlert) {
      this.lastAlert = state;
      if (state === 'chase') audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.alert, { volume: 0.55 });
    }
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
    let called = 0;
    for (const id of targets) {
      const other = this.enemies.find((enemy) => enemy.def.id === id);
      if (!other || other.phase === 'chase' || other.caught) continue;
      other.unit.provoke(player.position);
      this.provoked.add(id);
      called += 1;
    }
    if (called > 0) {
      audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.alert, { volume: 0.25, rate: 1.15 });
    }
  }

  /**
   * 屏幕外追击者的小箭头（屏幕层边缘）。
   *
   * 只给 `phase === 'chase'` 的怪画，且只画在画面外的那些：
   * 玩家视野是 120° 扇形，背后的追兵不上屏时很容易「莫名其妙被贴上」。
   * `reduced` 也保留（信息层），只是不做呼吸。
   */
  private drawChaseHints(): void {
    const graphics = this.chaseHints;
    if (!graphics) return;
    graphics.clear();
    if (this.cardVisible || this.dialogue || this.ended) return;
    const player = this.player;
    if (!player) return;
    const cam = this.cameras.main;
    const plan = getViewportPlan();
    const margin = 52;
    const centerX = plan.designWidth / 2;
    const centerY = plan.designHeight / 2;
    for (const enemy of this.enemies) {
      if (enemy.phase !== 'chase') continue;
      const sx = enemy.position.x - cam.worldView.x;
      const sy = enemy.position.y - cam.worldView.y;
      const onScreen = sx > 8 && sx < plan.designWidth - 8 && sy > 8 && sy < plan.designHeight - 8;
      if (onScreen) continue;
      const dx = sx - centerX;
      const dy = sy - centerY;
      const scale = Math.min(
        (centerX - margin) / Math.max(1, Math.abs(dx)),
        (centerY - margin) / Math.max(1, Math.abs(dy)),
      );
      const px = centerX + dx * scale;
      const py = centerY + dy * scale;
      const angle = Math.atan2(dy, dx);
      const pulse = this.reduced ? 1 : 0.7 + 0.3 * Math.abs(Math.sin(this.time.now / 200));
      graphics.fillStyle(0xff4d4d, 0.9 * pulse);
      graphics.beginPath();
      graphics.moveTo(px + Math.cos(angle) * 20, py + Math.sin(angle) * 20);
      graphics.lineTo(px + Math.cos(angle + 2.55) * 15, py + Math.sin(angle + 2.55) * 15);
      graphics.lineTo(px + Math.cos(angle - 2.55) * 15, py + Math.sin(angle - 2.55) * 15);
      graphics.closePath();
      graphics.fillPath();
    }
  }

  /**
   * 地图级警觉条（屏幕层，顶部居中）。
   *
   * 分档变色：<25 青、<55 黄、<80 橙、≥80 红并呼吸；`reduced` 不做呼吸。
   * 对话/章节卡/结束态自动隐藏（HUD 的底部条也是同一套判定）。
   */
  private drawAlertMeter(time: number): void {
    const graphics = this.alertMeter;
    const eye = this.alertEye;
    if (!graphics || !eye) return;
    const visible =
      !this.ended &&
      this.phase !== 'done' &&
      this.phase !== 'failed' &&
      !this.cardVisible &&
      !this.dialogue;
    graphics.setVisible(visible);
    eye.setVisible(visible);
    if (!visible) return;

    const plan = getViewportPlan();
    const width = 232;
    const height = 10;
    const x = plan.designWidth / 2 - width / 2;
    const y = 116;
    const ratio = Math.max(0, Math.min(1, this.exposureValue.value / 100));
    const stage = this.exposureStageValue.value;
    const color =
      stage === 'critical' ? 0xff5a4a : stage === 'alert' ? 0xff9d4d : stage === 'nervous' ? 0xffd166 : 0x9be7c8;
    const pulse = stage === 'critical' && !this.reduced ? 0.55 + 0.45 * Math.abs(Math.sin(time / 220)) : 1;

    graphics.clear();
    graphics.fillStyle(0x05060a, 0.62);
    graphics.fillRoundedRect(x - 8, y - 7, width + 16, height + 14, 9);
    graphics.fillStyle(0xffffff, 0.12);
    graphics.fillRoundedRect(x, y, width, height, 5);
    if (ratio > 0) {
      graphics.fillStyle(color, 0.92 * pulse);
      graphics.fillRoundedRect(x, y, Math.max(6, width * ratio), height, 5);
    }
    graphics.lineStyle(1, 0xffffff, 0.18);
    graphics.strokeRoundedRect(x, y, width, height, 5);
    for (const mark of [0.55, 0.8]) {
      graphics.lineStyle(1, 0xffffff, 0.2);
      graphics.lineBetween(x + width * mark, y - 2, x + width * mark, y + height + 2);
    }
    eye
      .setPosition(x - 28, y + height / 2)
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
      // 敌人视锥也画成扇形：玩家视野已经是弧线了，再画格子会明显穿帮。
      const cone = castVisionPolygon(this.room, enemy.position, enemy.facingRad, {
        fovDeg: enemy.def.vision.fovDeg,
        range: enemy.def.vision.rangeTiles * this.room.tileSize,
        rays: 40,
      });
      if (cone.points.length < 3) continue;
      graphics.fillStyle(color, alpha);
      graphics.beginPath();
      graphics.moveTo(enemy.position.x, enemy.position.y);
      for (const point of cone.points) graphics.lineTo(point.x, point.y);
      graphics.closePath();
      graphics.fillPath();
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
   * 追踪段的脚下指引盘（2026-12-09 邮件 254 第 4 条）。
   *
   * 每一帧在 `update()` 的最前面收敛一次（和 `restoreControl()` 同一个位置）：
   * 因为那次之后有一串提前 return（菜单/卡面/对话/演出/转场），
   * 只有放在这里才能保证「任何一种暂停都一定收掉盘」，而不用每处都补一行。
   *
   * 指向谁由纯函数 `kitchenGuideTarget()` 决定（可单测）；这里只负责
   * 「目标 → 世界坐标 → 盘画在哪、箭尖朝哪」。
   */
  private syncGuideDisc(): void {
    const disc = this.guideDisc;
    const player = this.player;
    if (!disc || !player) {
      disc?.hide();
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
      this.phase === 'expelled' ||
      this.phase === 'failed' ||
      this.phase === 'done';
    const target = blocked
      ? null
      : kitchenGuideTarget({
          phase: this.phase,
          hidden: this.hidden,
          suspectStarted: this.stoveSuspectStarted,
          disguised: this.disguised,
        });
    const point = target ? this.guideTargetPoint(target) : null;
    if (!point) {
      disc.hide();
      return;
    }
    disc.showAt(player.position, kitchenGuideBearing(player.position, point));
  }

  /** 指引目标的世界坐标。`ken` 取**队尾的老肯**（AGENTS §44），`hay` 取草堆的躲藏格。 */
  private guideTargetPoint(target: KitchenGuideTarget): MapPoint | null {
    if (target === 'ken') return this.pairKen?.position ?? null;
    const hay = this.room.hides?.find((item) => item.id === 'hide.hay');
    return hay ? tileCenter(this.room, hay.at[0], hay.at[1]) : null;
  }

  private drawAlertBorder(chasing: boolean, suspicious: boolean): void {
    const graphics = this.alertBorder;
    if (!graphics) return;
    graphics.clear();
    if (!chasing && !suspicious) return;
    const plan = getViewportPlan();
    const color = chasing ? 0xff4d4d : 0xffb84d;
    graphics.lineStyle(chasing ? 8 : 5, color, chasing ? 0.28 : 0.14);
    graphics.strokeRect(4, 4, plan.designWidth - 8, plan.designHeight - 8);
  }

  /* ------------------------------------------------------------------ *
   * 警觉满格：被驱逐出梦域（跟小白说话才能重新进去）
   * ------------------------------------------------------------------ */

  /**
   * 警觉度满格 → 被梦域吐出去。
   *
   * 不是失败卡、也不进战斗：屏幕压黑 → 只能「跟小白说话」→ 她把你送回来。
   * 回来的落点是检查点（门口开了就回门前），警觉清零、怪全部复位、给 2.5s 宽限。
   */
  private expel(): void {
    if (this.ended || this.phase !== 'explore') return;
    // 已经在进战斗（红闪 220ms 延迟 + 扭曲 550ms）时不能再插一脚「被驱逐」：
    // 两者都会切场景，撞在一起会留下一个半死的场景（2026-11-29 实测）。
    if (this.encountering || this.warping || this.strikePlaying) return;
    this.phase = 'expelled';
    this.expelledFlag.value = true;
    this.tutorialVisible.value = false;
    this.tutorialDismissed = true;
    this.sneak = false;
    this.sneakOn.value = false;
    this.player?.setCrouch(false);
    this.joystick?.setEnabled(false);
    this.interactAvailable.value = false;
    this.backstabAvailable.value = false;
    this.promptText?.setVisible(false);
    this.backstabText?.setVisible(false);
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
    this.expelHint = makeSceneText(this, 0, 0, '', {
      size: 22,
      color: 0x9be7c8,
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
      .setText(interactHint('跟小白说话'))
      .setPosition(plan.designWidth / 2, plan.designHeight * 0.6)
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
    this.backstabTarget = null;
    this.gazeGraceUntil = this.time.now + REENTRY_GRACE_MS;

    const checkpoint = this.gateOpen ? ([15, 6] as const) : this.room.spawn.at;
    const at = tileCenter(this.room, checkpoint[0], checkpoint[1]);
    this.player?.moveTo(at, 'up', false, 0);
    this.player?.display?.setAlpha(1);
    this.headingRad = -Math.PI / 2;
    this.phase = 'explore';
    this.expelledFlag.value = false;
    this.objective.value = KITCHEN_OBJECTIVES.explore;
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
      this.sneakReady.value = false;
      this.promptText?.setVisible(false);
      this.backstabText?.setVisible(false);
      this.highlightRing?.setVisible(false);
      return;
    }

    if (this.hidden) {
      this.interactLabel.value = '离开';
      this.interactAvailable.value = true;
      this.promptText?.setVisible(false);
      this.backstabText?.setVisible(false);
      this.syncHideMarker();
      this.highlightRing?.setVisible(false);
      return;
    }

    this.syncHideMarker();
    this.sneakReady.value = !this.sneak && !this.hidden && canStartSneak(this.room, this.player.position);

    const hide = this.findNearHide();
    // 躲藏窗口里只提示"躲哪"，别再叠一个"查看传膳门"——两个 [E] 同时挂在屏幕上只会让人犹豫。
    const item = hide || this.phase === 'hide' ? null : this.findNearInteractable();
    this.backstabTarget = this.findBackstabTarget();
    this.backstabAvailable.value = this.backstabTarget !== null || this.haystackReady;

    if (hide) {
      this.interactLabel.value = KITCHEN_HIDE_PROMPTS[hide.id as keyof typeof KITCHEN_HIDE_PROMPTS] ?? '躲藏';
      this.interactAvailable.value = true;
      const marker = hide.marker ?? hide.at;
      const at = tileCenter(this.room, marker[0], marker[1]);
      this.showPrompt(at, this.interactLabel.value);
    } else if (item) {
      this.interactLabel.value =
        item.id in KITCHEN_INTERACTABLE_PROMPTS
          ? KITCHEN_INTERACTABLE_PROMPTS[item.id as KitchenInteractableId]
          : '交互';
      this.interactAvailable.value = true;
      const at = interactableCenter(this.room, item);
      this.showPrompt(at, this.interactLabel.value);
    } else {
      this.interactLabel.value = '交互';
      this.interactAvailable.value = false;
      this.promptText?.setVisible(false);
      this.highlightRing?.setVisible(false);
    }

    if (this.haystackReady && this.pairKen) {
      this.backstabText
        ?.setText(interactHint('偷袭', BACKSTAB_KEY))
        .setPosition(this.pairKen.position.x + 69, this.pairKen.position.y - 144)
        .setVisible(true);
    } else if (this.backstabTarget) {
      this.backstabText
        ?.setText(interactHint('偷袭', BACKSTAB_KEY))
        .setPosition(this.backstabTarget.position.x + 69, this.backstabTarget.position.y - 144)
        .setVisible(true);
    } else {
      this.backstabText?.setVisible(false);
    }
  }

  /**
   * 第二幕的躲藏窗口：门还没开，玩家得在「他们进来」之前钻进屏风后。
   *
   * 只把地形照亮不够——「躲起来」三个字等于没说（2026-12-06 邮件 242 用户原话：
   * 「剧情没有明确提示让他躲哪里去」）。所以这里有**两件东西**：
   * 1. 屏风正面一条常驻的金色标记「◆ 躲到屏风后」（右对齐，不会被屏幕右缘裁掉）；
   * 2. 躲藏格上一圈脉动的金圈——走近了还有 [E] 提示与金圈接管（`showPrompt`）。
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
    if (!screenAct && !hayAct) {
      text.setVisible(false);
      ring.setVisible(false);
      this.hideMarkerTween?.remove();
      this.hideMarkerTween = null;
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

  private showPrompt(at: MapPoint, label: string): void {
    this.promptText
      ?.setText(interactHint(label))
      .setPosition(at.x + 69, at.y - 108)
      .setVisible(true);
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
    return findInteractableNear(this.room, player.position);
  }

  private findBackstabTarget(): KitchenEnemy | null {
    const player = this.player;
    if (!player || this.disguised) return null;
    let best: KitchenEnemy | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const enemy of this.enemies) {
      const eligible = canBackstab({
        enemy: enemy.position,
        enemyFacingRad: enemy.facingRad,
        player: player.position,
        alert: enemy.alertValue,
        phase: enemy.phase,
        tileSize: this.room.tileSize,
      });
      if (!eligible) continue;
      const distance = Math.hypot(
        enemy.position.x - player.position.x,
        enemy.position.y - player.position.y,
      );
      if (distance < bestDistance) {
        best = enemy;
        bestDistance = distance;
      }
    }
    return best;
  }

  private onInteractKey(event: KeyboardEvent): void {
    event.preventDefault();
    if (this.menuModal?.open === true) return;
    this.interact();
  }

  private onBackstabKey(event: KeyboardEvent): void {
    event.preventDefault();
    if (this.menuModal?.open === true) return;
    this.onBackstab();
  }

  private onSneakKey(event: KeyboardEvent): void {
    event.preventDefault();
    if (this.menuModal?.open === true) return;
    this.toggleSneak();
  }

  private onAdvanceKey(event: KeyboardEvent): void {
    event.preventDefault();
    if (this.menuModal?.open === true || this.mapOpen) return;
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
    // Compose 控件（顶栏按钮 / 底栏操作键 / 弹窗）和原生摇杆都不算“点画面推进”。
    if (isPointerOnUiControl(this, pointer) || this.joystick?.containsPointer(pointer) === true) {
      return;
    }
    if (this.dialogueVisible.value) {
      this.advanceDialogue();
      return;
    }
    if (this.cardVisible) this.finishCard();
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
    this.sneakHint.value = text;
    this.sneakHintUntil = this.time.now + SNEAK_HINT_MS;
  }

  private interact(): void {
    if (this.menuModal?.open === true || this.mapOpen) return;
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
      this.exitHide();
      return;
    }
    const hide = this.findNearHide();
    if (hide) {
      this.enterHide(hide.id);
      return;
    }
    const item = this.findNearInteractable();
    if (item) this.handleInteractable(item.id);
  }

  private handleInteractable(id: string): void {
    if (id === 'gate') {
      if (this.gateOpen) this.startDialogue(KITCHEN_NODES['gate-repeat'].lines);
      else this.beginGate();
      return;
    }
    if (id === 'backdoor') {
      this.startDialogue(KITCHEN_NODES.backdoor.lines);
      return;
    }
    if (id.startsWith('stove.')) {
      this.startDialogue(KITCHEN_NODES['stove-loot'].lines);
    }
  }

  private enterHide(id: string): void {
    const hide = this.room.hides?.find((item) => item.id === id);
    const player = this.player;
    if (!hide || !player) return;
    this.hidden = id;
    this.hideCooldownUntil = this.time.now + 450;
    this.haystackReady = false;
    this.backstabAvailable.value = false;
    this.promptText?.setVisible(false);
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

  private onBackstab(): void {
    if (this.ended || this.dialogue || this.cardVisible || this.strikePlaying) return;
    if (this.phase === 'expelled') return;
    // 草堆偷袭老肯是剧本节拍（秒杀 + 善变），不走普通遭遇战。
    if (this.haystackReady) {
      this.doTakedown();
      return;
    }
    const target = this.backstabTarget;
    const player = this.player;
    if (!target || !player) return;
    this.backstabTarget = null;
    this.backstabAvailable.value = false;
    const targetPos = { x: target.position.x, y: target.position.y };
    const from = { x: player.position.x, y: player.position.y };
    const angle = Math.atan2(targetPos.y - from.y, targetPos.x - from.x);
    const facing = facingFromVector(Math.cos(angle), Math.sin(angle), player.facing);
    // 素材朝右；向左冲杀时镜像。
    const mirrored = Math.cos(angle) < 0;
    this.strikePlaying = true;
    this.joystick?.setEnabled(false);
    this.sneak = false;
    this.sneakOn.value = false;
    player.setCrouch(false);
    player.moveTo(from, facing, false, 0);

    const strike = meleeStrikePoint(from, targetPos, this.room.tileSize);
    const dashMs = this.reduced ? 0 : 140;
    const hasStrip = this.textures.exists(CH01_Q_BACKSTAB.key);
    // 刺击音在冲刺起点起播：前 0.25s 是破风、约 0.3s 是刺入+金属泛音，
    // 正好压在命中帧上（这条素材是 2026-11-29 重做的「可闻版」，峰值 −4.9 dBFS）。
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.backstab, { volume: 0.9 });

    const land = (): void => {
      if (!this.scene.isActive()) return;
      if (!hasStrip) {
        // 素材还没生成时也不能断玩法：白光一闪 + 目标淡出，直接进战斗。
        this.flashStrikeHit(targetPos, target);
        target.dissolve(this.reduced ? 60 : 180);
        this.time.delayedCall(this.reduced ? 80 : 260, finish);
        return;
      }
      player.setStrikeOverride(true);
      const total = sequenceDuration(CH01_Q_BACKSTAB.frameCount, CH01_Q_BACKSTAB.frameMs);
      let hit = false;
      const clock = { t: 0 };
      this.tweens.add({
        targets: clock,
        t: total,
        duration: total,
        ease: 'Linear',
        onUpdate: () => {
          const frame = frameIndexAt(clock.t, CH01_Q_BACKSTAB.frameCount, CH01_Q_BACKSTAB.frameMs);
          player.showStrikeFrame(CH01_Q_BACKSTAB.key, frame, mirrored);
          if (!hit && frame >= CH01_Q_BACKSTAB.hitFrame) {
            hit = true;
            this.flashStrikeHit(targetPos, target);
            target.dissolve(this.reduced ? 80 : 220);
          }
        },
        onComplete: () => finish(),
      });
    };

    const finish = (): void => {
      player.setStrikeOverride(false);
      this.enemies = this.enemies.filter((enemy) => enemy !== target);
      this.strikePlaying = false;
      // 偷袭演出已经有冲刺/白光/崩解，转场只接扭曲，不要再叠红闪。
      this.beginEncounter({
        clearedId: target.def.id,
        chasers: 1,
        kinds: [target.battleKind],
        initiative: 'party',
        skipAlertFlash: true,
      });
    };

    const dash = (): void => {
      if (dashMs <= 0) {
        player.moveTo(strike, facing, false, 0);
        land();
        return;
      }
      const clock = { t: 0 };
      this.tweens.add({
        targets: clock,
        t: 1,
        duration: dashMs,
        ease: 'Quad.easeOut',
        onUpdate: () => {
          player.moveTo(
            {
              x: Phaser.Math.Linear(from.x, strike.x, clock.t),
              y: Phaser.Math.Linear(from.y, strike.y, clock.t),
            },
            facing,
            true,
            16,
          );
        },
        onComplete: () => {
          player.moveTo(strike, facing, false, 0);
          land();
        },
      });
    };
    dash();
  }

  /** 偷袭命中：白光斜斩 + 火花 + 红闪（音效在冲刺起点已经起播，这里不再叠）。 */
  private flashStrikeHit(at: MapPoint, target?: KitchenEnemy): void {
    // 用户要求：击中怪物时，怪物身上红色闪过。
    target?.flash(0xff3b30, this.reduced ? 60 : 90);
    this.cameras.main.flash(this.reduced ? 40 : 70, 255, 244, 220);
    const slash = this.add.graphics().setDepth(LAYERS.effects + 3);
    slash.lineStyle(this.reduced ? 8 : 11, 0xffffff, 0.95);
    slash.beginPath();
    slash.moveTo(at.x - 96, at.y - 156);
    slash.lineTo(at.x + 64, at.y - 42);
    slash.strokePath();
    impactRing(this, at.x, at.y - 96, {
      color: 0xfff3d6,
      radius: 74,
      ms: 260,
      reduced: this.reduced,
      depth: LAYERS.effects + 2,
    });
    sparkBurst(this, at.x, at.y - 96, {
      color: 0xeafff6,
      count: 16,
      seed: 7,
      reduced: this.reduced,
      depth: LAYERS.effects + 4,
    });
    this.tweens.add({
      targets: slash,
      alpha: 0,
      duration: this.reduced ? 120 : 260,
      onComplete: () => slash.destroy(),
    });
  }

  private doTakedown(): void {
    if (this.phase !== 'haystack') return;
    this.haystackReady = false;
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
   * 两人走回灶台端菜（2026-12-06）。
   *
   * 「端上你的鸡」原来是在草堆边说的，可盘子还在十来格外的案上。现在先走回去：
   * 老麦走到灶台前站住等玩家，玩家跟上后才起 `FOLLOW_START_LINES`，
   * 善变 60 秒也从那一刻开始算（台词期间世界冻结，实际就是端完盘子起算）。
   */
  private beginReturnToStove(): void {
    if (this.ended) return;
    this.phase = 'return';
    this.beatLock = false;
    this.objective.value = KITCHEN_OBJECTIVES.fetchFood;
    this.pairMai?.setVisible(true);
    this.pairMai?.walk([tileCenter(this.room, 15, 40)], PAIR_SPEED);
    this.restoreControl();
    this.joystick?.setEnabled(true);
  }

  /** 回灶台的跟人判定：老麦站住了、玩家没跟上就挂「跟上来」，跟上就端起盘子。 */
  private updateReturnToStove(): void {
    if (this.phase !== 'return' || this.ended || this.dialogue) return;
    const player = this.player;
    const mai = this.pairMai;
    if (!player || !mai) return;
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
    this.phase = 'follow';
    this.objective.value = KITCHEN_OBJECTIVES.followMai;
    this.disguised = true;
    this.disguisedFlag.value = true;
    this.disguiseLabel = '老肯';
    this.disguiseRemainingMs = FOLLOW_DISGUISE_MS;
    this.disguiseVisible.value = true;
    this.transformedIntoMai = false;
    this.suspicionArmed = false;
    this.followLostMs = 0;
    this.runSuspicionCooldownUntil = 0;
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
    this.followSuspicion = 0;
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
  private ensureDisguiseBody(kind: 'ken' | 'mai'): void {
    const player = this.player;
    if (!player) return;
    if (this.disguiseBodyCast === kind && this.disguiseBody) {
      player.display?.setVisible(false);
      return;
    }
    this.disguiseBody?.destroy();
    this.disguiseBody = null;
    this.disguiseBodyCast = kind;
    const cast = kind === 'ken' ? KITCHEN_CAST.oldKen : KITCHEN_CAST.oldMai;
    const body = new PairActor(
      this,
      kind === 'ken' ? '老肯' : '老麦',
      0x9be7c8,
      { x: player.position.x, y: player.position.y },
      this.room.size[1] * this.room.tileSize,
      cast,
    );
    body.setPuppetMode(true);
    body.poseAt(player.position, player.facing, false);
    body.updateAnimation(0);
    this.disguiseBody = body;
    this.disguiseBodyLast = { x: player.position.x, y: player.position.y };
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
    const last = this.disguiseBodyLast;
    const moving = last
      ? Math.hypot(player.position.x - last.x, player.position.y - last.y) > 0.2
      : false;
    body.poseAt(player.position, player.facing, moving);
    body.updateAnimation(Math.min(50, Math.max(0, dt)));
    this.disguiseBodyLast = { x: player.position.x, y: player.position.y };
  }

  /** 老麦从灶台走到传膳门的逐段路点；只有应答/门卫/门前三处会停下来等人。 */
  private buildFollowPlan(): readonly FollowPlanStep[] {
    const stops = new Map<string, FollowStop>();
    for (const beat of FOLLOW_BEATS) stops.set(`${beat.at[0]},${beat.at[1]}`, beat.id);
    stops.set('15,8', 'guard');
    // 门前是 (15,4)：门画在 rows 0–3，站在 row 4 才是「贴着门」。
    // 旧值 (15,5) 停下的位置离门一格半，台词说「门还合着」时人还在半条走廊外。
    stops.set('15,4', 'gate');
    const path: readonly (readonly [number, number])[] = [
      [15, 36],
      [15, 30],
      [15, 24],
      [15, 20],
      [15, 15],
      [15, 10],
      [15, 8],
      [15, 4],
    ];
    return path.map(([col, row]) => ({
      at: tileCenter(this.room, col, row),
      stop: stops.get(`${col},${row}`) ?? 'none',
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
      this.fail('善变时间耗尽——老麦看见了一张不该出现在这儿的脸。', 'follow');
      return;
    }
    this.disguiseRemainingMs = Math.max(0, this.disguiseRemainingMs - Math.max(0, dt));
    this.syncDisguiseHud();
    if (this.disguiseRemainingMs <= 0) {
      this.fail('善变时间耗尽——老麦看见了一张不该出现在这儿的脸。', 'follow');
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
   * - 从「偷袭后第一次靠近老麦 4 格内」才开始计，避免刚得手就被扣分；
   * - 跟丢（老麦在走、你离他 >4.5 格）每满 2 秒 +1；他站住等你时不算；
   * - 在老麦 2 格内跑 +1（2 秒冷却，避免一帧直接满）。
   */
  private updateFollowSuspicion(dt: number): void {
    const player = this.player;
    const mai = this.pairMai;
    if (!player || !mai || this.ended || this.dialogue || this.followEarlyTriggered) return;
    const distance = Math.hypot(
      mai.position.x - player.position.x,
      mai.position.y - player.position.y,
    );
    if (!this.suspicionArmed) {
      if (distance <= this.room.tileSize * 4) this.suspicionArmed = true;
      return;
    }
    if (this.followPhase === 'walk' && distance > this.room.tileSize * 4.5) {
      this.followLostMs += Math.max(0, dt);
      if (this.followLostMs >= 2000) {
        this.followLostMs = 0;
        this.addFollowSuspicion();
      }
    } else {
      this.followLostMs = 0;
    }
    if (this.running && distance <= this.room.tileSize * 2 && this.time.now >= this.runSuspicionCooldownUntil) {
      this.runSuspicionCooldownUntil = this.time.now + 2500;
      this.addFollowSuspicion();
    }
    /**
     * 超过带路的人（2026-12-06）：这条路一直往北，玩家走到老麦**前头**就是露馅。
     * 旧实现没有这条判定——跑得快的人可以一路领先，老麦还在后面慢慢走。
     */
    const aheadOfMai =
      player.position.y < mai.position.y - this.room.tileSize * 0.75 &&
      Math.abs(player.position.x - mai.position.x) < this.room.tileSize * 3;
    if (aheadOfMai && this.time.now >= this.runSuspicionCooldownUntil) {
      this.runSuspicionCooldownUntil = this.time.now + 2500;
      this.addFollowSuspicion();
    }
  }

  private addFollowSuspicion(amount = 1): void {
    if (this.ended || this.phase !== 'follow') return;
    this.followSuspicion = addSuspicion(this.followSuspicion, amount);
    if (followTurnsEarly(this.followSuspicion)) this.triggerFollowEarly();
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
    this.followLostMs = 0;
    this.pairWaitText?.setVisible(false);
    this.joystick?.setEnabled(false);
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
    this.answerModal = openStoryChoice(this.mvvm, {
      title: '老麦在等你搭话',
      hint: '三个词都算应声，随便应一声。',
      items: FOLLOW_ANSWER_WORDS.map((word) => ({ id: word, label: word })),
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
   * 每段的 `closer` 在**两条分支都播**，不是分支专属台词。
   */
  private resolveAnswer(beat: FollowBeat, word: FollowAnswerWord | null): void {
    const missed = word === null;
    this.followSuspicion = nextSuspicion(this.followSuspicion, missed);
    const lines = missed
      ? [...beat.timeout, ...beat.closer]
      : [followAnswerLine(word), ...beat.reply, ...beat.closer];
    this.startDialogue(lines, () => {
      if (followTurnsEarly(this.followSuspicion)) {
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
    this.flightModal = openStoryChoice(this.mvvm, {
      title: '老麦在等你接话',
      hint: '说点什么，别让他起疑。',
      items: [{ id: 'fly', label: '看，飞机！' }],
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

  private onFlightTimeout(): void {
    this.flightTimer = null;
    if (!this.flightModal) return;
    this.flightModal.close();
    this.flightModal = null;
    this.flightAttempt += 1;
    if (this.flightAttempt >= 2) {
      this.fail('老麦起了疑心。', 'follow');
      return;
    }
    // 第一次错过：老麦起疑，但再给一次更短的窗口。
    this.startDialogue([FLIGHT_MISS_LINE], () => this.openFlightPrompt(FLIGHT_SECOND_WINDOW_MS));
  }

  private playFlightWin(): void {
    this.startDialogue(FLIGHT_WIN_LINES, () => this.playFlightKill());
  }

  private playFlightKill(): void {
    this.flightKillPlaying = true;
    this.cameras.main.flash(this.reduced ? 80 : 160, 255, 255, 255);
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.backstab, { volume: 0.85 });
    // 按下的那一下要「重」：短震屏（reduced 取消）。
    if (!this.reduced) this.cameras.main.shake(120, 0.004);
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
    this.suspicionArmed = false;
    this.followLostMs = 0;
    this.followEarlyTriggered = false;
    this.flightPromptPending = false;
    this.softPortraitSwitch = null;
    this.flightKillPlaying = false;
    this.syncDisguiseHud();
    this.objective.value = KITCHEN_OBJECTIVES.flight;
    this.followSuspicion = 0;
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
    this.dialogue = new DialoguePlayer(lines, {
      pageChars: DIALOGUE_PAGE_CHARS,
      balanceLines: true,
      typeMs: Math.round(DIALOGUE_TYPE_MS * textSpeedFactor(settings.textSpeed)),
    });
    this.dialogueOnDone = onDone ?? null;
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
    this.tutorialVisible.value = false;
    this.promptText?.setVisible(false);
    this.backstabText?.setVisible(false);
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
        const tone = speakerTone(event.speaker, event.line.role);
        this.dialogueRole = event.line.role ?? null;
        this.dialogueTone.value = tone;
        this.dialogueSpeaker.value = speakerLabel(event.speaker);
        this.dialoguePageIndex.value = event.pageIndex;
        this.dialoguePageCount.value = event.pageCount;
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
        this.finishDialogue();
      }
    }
  }

  private recordHistory(event: DialogueEvent & { type: 'line' }): void {
    if (this.historyLineIndex === event.index) return;
    this.historyLineIndex = event.index;
    const narration = speakerTone(event.speaker, event.line.role) === 'narration';
    this.history.push({
      speaker: speakerLabel(event.speaker),
      text: event.line.text,
      narration,
      at: this.time.now,
    });
  }

  private advanceDialogue(): void {
    if (!this.dialogue) return;
    if (this.menuModal?.open === true) return;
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
      this.answerModal?.open === true ||
      this.flightModal?.open === true ||
      this.promptPending ||
      this.beatLock ||
      this.phase === 'expelled' ||
      this.phase === 'done' ||
      this.phase === 'failed';
    this.joystick.syncEnabled(!blocked);
  }

  private cancelAutoAdvance(): void {
    this.autoTimer?.remove();
    this.autoTimer = null;
  }

  private scheduleAutoAdvance(): void {
    this.cancelAutoAdvance();
    if (this.menuModal?.open === true) return;
    if (!settings.autoAdvance || !this.dialogue) return;
    if (this.dialogue.state.phase !== 'waiting') return;
    const chars = Array.from(this.dialogue.pageText).length;
    const delay = autoAdvanceDelay(chars, settings.textSpeed);
    this.autoTimer = this.time.delayedCall(delay, () => {
      this.autoTimer = null;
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

  private fail(reason: string, checkpoint: KitchenCheckpoint): void {
    if (this.ended) return;
    // 调试用：`__AVM__` 里能读到最后一次判负原因，排查"莫名失败"时不用猜。
    (this as unknown as { lastFailReason?: string }).lastFailReason = reason;
    this.ended = true;
    this.phase = 'failed';
    this.clearActionHud();
    this.joystick?.setEnabled(false);
    this.dialogue = null;
    this.dialogueVisible.value = false;
    this.syncHideMarker();
    this.pairWaitText?.setVisible(false);
    this.promptText?.setVisible(false);
    this.backstabText?.setVisible(false);
    this.alertText.value = '';
    this.alertBorder?.clear();
    this.failCard = openKitchenFailCard(this.mvvm, {
      reason,
      onRetry: () => {
        this.failCard = null;
        this.scene.restart({ retry: checkpoint });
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
    this.interactLabel.value = '交互';
    this.backstabAvailable.value = false;
    this.sneakOn.value = false;
    this.tutorialVisible.value = false;
    this.alertText.value = '';
    this.alertBorder?.clear();
    // 结束/失败时把伪装徽章一起收掉，别让倒计时停在屏幕上。
    this.disguiseVisible.value = false;
    this.disguisedFlag.value = false;
  }

  private showDone(): void {
    if (this.ended) return;
    this.ended = true;
    this.phase = 'done';
    saveProgress('kitchen.done', { preview: this.preview });
    this.clearActionHud();
    this.joystick?.setEnabled(false);
    this.promptText?.setVisible(false);
    this.backstabText?.setVisible(false);
    this.syncHideMarker();
    this.pairWaitText?.setVisible(false);
    this.alertBorder?.clear();
    this.alertText.value = '';
    this.objective.value = KITCHEN_OBJECTIVES.done;
    // 结算画面背后别是钥匙孔：把玩家周围摊开，结束卡压在一整片看得清的御膳房上。
    const tile = this.player ? worldToTile(this.room, this.player.position) : null;
    if (tile) this.revealAround(tile.col, tile.row, 5);
    this.endCard = openKitchenEndCard(this.mvvm, {
      onRestart: () => {
        this.endCard = null;
        this.scene.restart({ retry: 'explore' });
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
      modalOpen: this.menuModal?.open === true || this.mapOpen,
    });
  }

  /* ------------------------------------------------------------------ *
   * 区域地图（2026-11-29）
   * ------------------------------------------------------------------ */

  /**
   * 打开「御膳房 · 地图」：只画已探索过的地形，没去过的整格黑掉。
   *
   * 2026-11-29 二改：**不再用 Compose 模态**——真机上那张模态面板会只剩一个空框
   * （运行时 canvas 纹理 + Compose Image 在 WebView 里没渲染出来，连标题/关闭按钮一起丢），
   * 用户点不掉。现在改成**原生屏幕层**：夜色遮罩 + 地图图 + 标题 + 「点任意处关闭」，
   * 任何 pointerdown 都关，返回键也关——保证关得掉。
   *
   * 不画敌人/视锥/巡逻（不做雷达）；对话/演出/转场期间不允许打开。
   */
  private openMap(): void {
    if (this.mapOpen) return;
    if (this.menuModal?.open === true) return;
    if (this.ended || this.dialogue || this.cardVisible || this.warping || this.strikePlaying) return;
    if (this.phase === 'done' || this.phase === 'failed') return;
    const texture = this.buildMapPreview();
    if (!texture) {
      this.flashSneakHint('地图绘制失败');
      return;
    }
    this.mapOpen = true;
    this.actionHidden.value = true;
    this.mapIgnorePointerUntil = this.time.now + 160;
    this.joystick?.setEnabled(false);
    this.input.on('pointerdown', this.onMapPointerDown, this);

    const plan = getViewportPlan();
    const width = plan.designWidth;
    const height = plan.designHeight;
    const container = this.add
      .container(0, 0)
      .setScrollFactor(0)
      .setDepth(SCREEN_LAYERS.stamp + 2);
    const scrim = this.add.rectangle(width / 2, height / 2, width, height, 0x05060a, 0.88);
    const mapHeight = this.room.size[1] * 12;
    const mapY = height / 2 + 18;
    const image = this.add.image(width / 2, mapY, texture);
    const title = makeSceneText(this, width / 2, mapY - mapHeight / 2 - 30, `${this.room.title} · 地图`, {
      size: 26,
      color: 0xf2efe6,
      depth: 0,
      originX: 0.5,
      originY: 0.5,
      bold: true,
      stroke: 4,
    });
    const hint = makeSceneText(this, width / 2, mapY + mapHeight / 2 + 26, '深色 = 还没去过', {
      size: 16,
      color: 0x9aa3b2,
      depth: 0,
      originX: 0.5,
      originY: 0.5,
      stroke: 3,
    });
    const close = makeSceneText(this, width / 2, mapY + mapHeight / 2 + 62, '点任意处关闭', {
      size: 18,
      color: 0xffd166,
      depth: 0,
      originX: 0.5,
      originY: 0.5,
      stroke: 3,
    });
    for (const child of [scrim, image, title, hint, close]) child.setScrollFactor(0);
    container.add([scrim, image, title, hint, close]);
    this.mapOverlay = container;
  }

  private onMapPointerDown(): void {
    if (!this.mapOpen) return;
    if (this.time.now < this.mapIgnorePointerUntil) return;
    this.closeMap();
  }

  private closeMap(): void {
    if (!this.mapOpen) return;
    this.mapOpen = false;
    this.actionHidden.value = false;
    this.restoreControl();
    this.input.off('pointerdown', this.onMapPointerDown, this);
    this.destroyMapOverlay();
    if (this.textures.exists(Ch01KitchenScene.MAP_PREVIEW_KEY)) {
      this.textures.remove(Ch01KitchenScene.MAP_PREVIEW_KEY);
    }
  }

  private destroyMapOverlay(): void {
    this.mapOverlay?.destroy(true);
    this.mapOverlay = null;
    this.input.off('pointerdown', this.onMapPointerDown, this);
  }

  /**
   * 现场画一张缩略地图：地图贴图缩放 → 未探索格涂黑 → 区域名 → 玩家位置。
   *
   * 每格 12px（32×64 → 384×768）；区域名只标「里面至少有一格去过」的分区，
   * 免得还没摸到的库房先被剧透。
   */
  private buildMapPreview(): string | null {
    const key = Ch01KitchenScene.MAP_PREVIEW_KEY;
    const mapKey = CH01_KITCHEN_ASSET_KEYS.map.kitchen;
    if (!this.textures.exists(mapKey)) return null;
    const tile = 12;
    const width = this.room.size[0] * tile;
    const height = this.room.size[1] * tile;
    if (this.textures.exists(key)) this.textures.remove(key);
    const canvas = this.textures.createCanvas(key, width, height);
    if (!canvas) return null;
    const ctx = canvas.getContext();
    ctx.fillStyle = '#05060a';
    ctx.fillRect(0, 0, width, height);
    // ① 底图
    ctx.drawImage(this.textures.get(mapKey).getSourceImage() as CanvasImageSource, 0, 0, width, height);
    // ② 未探索：整格涂黑（和世界里的暗幕同色）+ 极淡网格，让「未知」读起来是地图而不是空面板
    ctx.fillStyle = '#05060a';
    for (let row = 0; row < this.room.size[1]; row += 1) {
      for (let col = 0; col < this.room.size[0]; col += 1) {
        if (this.explored.has(tileKey(col, row))) continue;
        ctx.fillRect(col * tile, row * tile, tile + 0.5, tile + 0.5);
      }
    }
    ctx.strokeStyle = 'rgba(242, 239, 230, 0.06)';
    ctx.lineWidth = 1;
    for (let col = 1; col < this.room.size[0]; col += 1) {
      ctx.beginPath();
      ctx.moveTo(col * tile + 0.5, 0);
      ctx.lineTo(col * tile + 0.5, height);
      ctx.stroke();
    }
    for (let row = 1; row < this.room.size[1]; row += 1) {
      ctx.beginPath();
      ctx.moveTo(0, row * tile + 0.5);
      ctx.lineTo(width, row * tile + 0.5);
      ctx.stroke();
    }
    // ③ 区域名（只标去过的区）
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 13px "Songti SC", "Noto Serif CJK SC", serif';
    for (const zone of KITCHEN_ZONES) {
      const [c0, r0, c1, r1] = zone.rect;
      let seen = false;
      for (let row = r0; row <= r1 && !seen; row += 1) {
        for (let col = c0; col <= c1; col += 1) {
          if (this.explored.has(tileKey(col, row))) {
            seen = true;
            break;
          }
        }
      }
      if (!seen) continue;
      const x = ((c0 + c1 + 1) / 2) * tile;
      const y = ((r0 + r1 + 1) / 2) * tile;
      ctx.fillStyle = 'rgba(5, 6, 10, 0.62)';
      ctx.fillRect(x - 26, y - 10, 52, 20);
      ctx.fillStyle = 'rgba(242, 239, 230, 0.92)';
      ctx.fillText(zone.title, x, y + 1);
    }
    // ④ 玩家：金色圆点 + 外环
    const player = this.player;
    if (player) {
      const px = (player.position.x / this.room.tileSize) * tile;
      const py = (player.position.y / this.room.tileSize) * tile;
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(5, 6, 10, 0.65)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd166';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.75)';
      ctx.beginPath();
      ctx.arc(px, py, 7.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(242, 239, 230, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, width - 2, height - 2);
    canvas.refresh();
    return key;
  }

  private openMenu(): void {
    if (this.mapOpen) this.closeMap();
    if (this.menuModal?.open === true) return;
    this.cancelAutoAdvance();
    this.menuModal = openGameMenu(this.mvvm, {
      availability: this.saveAvailability(),
      sceneLabel: '御膳房',
      onSave: (slot) => this.saveToSlot(slot),
      onLoad: (save) => {
        void this.loadSave(save);
      },
      onRequestTitle: () => this.openExitConfirm(),
      run: this.preview ? previewRun() : loadRunState(),
      allowItemUse: true,
      onUseItem: (itemId) => this.useFieldItemFromMenu(itemId),
      onClose: () => {
        this.menuModal = null;
        if (this.dialogue) this.scheduleAutoAdvance();
      },
    });
  }

  private useFieldItemFromMenu(itemId: string): {
    readonly ok: boolean;
    readonly message: string;
    readonly run?: ReturnType<typeof loadRunState>;
  } {
    const current = this.preview ? previewRun() : loadRunState();
    if (itemId === 'phone') {
      return { ok: true, message: '屏幕裂了一道细纹。梦里没有信号，但时间还在走。' };
    }
    const result = useFieldItem(current, itemId);
    if (!result.ok) {
      const messages: Record<string, string> = {
        'same-buff': '同名效果还没消失，不能再用。',
        'too-many-buffs': '最多同时生效 3 个持续效果。',
        'not-enough': '数量不够。',
        'not-field': '这个道具只能在别的地方使用。',
        'not-consumable': '剧情道具不能使用。',
        'not-found': '没有这个道具。',
      };
      return { ok: false, message: messages[result.reason] ?? '现在不能用。' };
    }
    if (!this.preview) saveRunState(result.run);
    return {
      ok: true,
      message: itemId === 'spicy' ? '使用乃龙辣条：暴击点数 +3，剩余 5 场。' : '使用成功。',
      run: result.run,
    };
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
    const save = createSaveData({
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
      flags: {},
      run: loadRunState(),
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
    if (import.meta.env.DEV) {
      delete (window as unknown as { __avmKitchen?: () => unknown }).__avmKitchen;
    }
    audioDirector.stopAllLoops();
    this.heartbeatOn = false;
    this.cancelAutoAdvance();
    this.cardTimer?.remove();
    this.cardTimer = null;
    this.input.off('pointerdown', this.onScenePointerDown, this);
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
    this.destroyMapOverlay();
    if (this.textures.exists(Ch01KitchenScene.MAP_PREVIEW_KEY)) {
      this.textures.remove(Ch01KitchenScene.MAP_PREVIEW_KEY);
    }
    for (const enemy of this.enemies) enemy.destroy();
    this.enemies = [];
    this.pairMai?.destroy();
    this.pairKen?.destroy();
    this.pairMai = null;
    this.pairKen = null;
    this.disguiseBody = null;
    this.disguiseBodyCast = null;
    this.disguiseBodyLast = null;
    this.view?.destroy();
    this.view = null;
    this.player?.destroy();
    this.player = null;
    this.xiaobai?.destroy();
    this.xiaobai = null;
    this.card?.destroy();
    this.card = null;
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
    this.cones?.destroy();
    this.cones = null;
    this.alertBorder?.destroy();
    this.alertBorder = null;
    this.promptText?.destroy();
    this.promptText = null;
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
    this.backstabText?.destroy();
    this.backstabText = null;
    this.highlightRing?.destroy();
    this.highlightRing = null;
    this.guideDisc?.destroy();
    this.guideDisc = null;
    this.doorLight?.destroy();
    this.doorLight = null;
    this.warp?.destroy();
    this.warp = null;
    this.warping = false;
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
