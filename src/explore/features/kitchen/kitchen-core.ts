import {newlySpotted, newKitchenRecap, type KitchenRecap} from '../../../story/kitchen-recap';
import { interactHint } from '../../../ui/interaction-hint';
import { attackVerbFor, attackStateFromReason, type AttackFeedbackState } from '../../../ui/attack-target';
import {
  KITCHEN_HIDE_PROMPTS,
  KITCHEN_INTERACTABLE_PROMPTS,
  KITCHEN_FETCH_FOOD_ID,
  KITCHEN_FETCH_FOOD_MARKER,
  KITCHEN_HIDE_HAY_MARKER,
  KITCHEN_HIDE_SCREEN_MARKER,
  type KitchenInteractableId,
} from '../../../story/ch01-kitchen';
import { KITCHEN_RETURN_CINING_LABEL } from '../../../story/cining-kitchen-return';
import { findInteractableNear, interactableCenter } from '../../../map/core/room';
import type { HideDef, InteractableDef } from '../../../map/types';
import { findNearestHideSpot } from './hide-spot';
import { ATTACK_RANGE_TILES, type Engagement } from '../../../map/core/stealth';
import { evaluateSaveAvailability, type SaveAvailability } from '../../../app/save/save-availability';
import type { SaveSlotId } from '../../../app/save/schema';
import { restoreSaveFromScene, saveRestoreErrorMessage } from '../../../app/save/load';
import { enterModule } from '../../../app/director';
import { openGameMenu } from '../../../ui/game-menu';
import type { SaveWriteResult } from '../../../app/save/save-store';




import Phaser from 'phaser';
import { ref } from '@phaser-mvvm/core';
import type { ModalHandle } from '@phaser-mvvm/phaser';
import { ExploreScene } from '../../../explore/explore-scene';
import type {ExploreReturnPayload} from '../../../explore/scene-types';

import {FollowNpcRuntime, trailingBehind as followTrailingBehind, type FollowPlanStep} from '../../../explore/features/kitchen/follow-npc';

import { TimedResponseRuntime } from '../../../explore/features/kitchen/timed-response-runtime';
import { HideSpotRuntime } from '../../../explore/features/kitchen/hide-spot-runtime';
import {TutorialStepsRuntime} from '../../../explore/features/kitchen/tutorial-steps';

import { KitchenEnemy } from '../../../actors/kitchen-enemy';
import { PairActor } from '../../../actors/pair-actor';
import { Ch01KitchenRoomView } from '../../../world/ch01-kitchen-room-view';
import { KitchenAtmosphere } from '../../../world/kitchen-atmosphere';
import { ExploreAttackController } from '../../../world/explore-attack-controller';
import {
  clearFogMemory,
  fogMemoryFor,
  rememberFogMask,
} from '../../../world/kitchen-fog-memory';

import { effectiveStick } from '../../../ui/control-layout';


import {type KitchenChest} from '../../../map/rooms/ch01-kitchen-chests';

import { ChestView } from '../../../world/chest-view';
import {LAYERS} from '../../../render/layers';


import { getViewportPlan } from '../../../app/viewport';


import {dropSummaryText, type DropBundle} from '../../../rpg/drops';


import { audioDirector } from '../../../audio/audio-director';
import { bgmManager } from '../../../audio/bgm-manager';
import {CH01_KITCHEN_ASSET_KEYS} from '../../../assets/keys';

import {controlSettings} from '../../../app/settings';
import {formatStealthCountdown, type StealthCast} from '../../../map/core/stealth';
import { attackSlotMode } from '../../../ui/attack-slot';
import { canStartSneak } from '../../../map/core/cover';
import {type StickZone} from '../../../map/core/kitchen-movement';
import { findAlarmTargets } from '../../../map/core/alarm';
import type { TrackEnemyView } from '../../../map/core/tracking';
import {
  EXPOSURE_POSTURE,
  exposureRatio,
  exposureStage,
  initialExposure,
  stepExposure,
  type ExposureStage,
  type ExposureState,
} from '../../../map/core/exposure';
import {castVisionPolygon, facingToRadians, type VisionPolygon, hasLineOfSight, isAngleInCone} from '../../../map/core/vision';
import {tileCenter} from '../../../map/core/room';



import type {MapPoint, RoomDef} from '../../../map/types';
import {KITCHEN_NODES, KITCHEN_OBJECTIVES, KITCHEN_QUEST_IDS, type KitchenRuntimePhase} from '../../../story/ch01-kitchen';
import {type FailureStreak, type KitchenFailure} from '../../../story/ch01-kitchen-failure';
import {trackingSpotterForKind, trackingSpotterForPair, type KitchenCheckpoint, type TrackingSpotter} from '../../../story/ch01-kitchen-detection';
import {type FollowStop, type FollowSuspicionState} from '../../../story/ch01-kitchen-follow';


import {TitleCard} from '../../../ui/cinematic';



import { KitchenLook } from '../../../ui/kitchen-look';


import { kitchenGuideTarget, type KitchenGuideTarget } from '../../../story/ch01-kitchen-guide';
import {primaryQuestId, reconcileTracking, trackedQuest, type QuestDef, type QuestId, type QuestView} from '../../../story/quests';
import { QUEST_STAR_HEAD_PAD, QUEST_STAR_POINT_LIFT } from '../../../ui/quest-marker';
import { QuestFeedback } from '../../../ui/quest-feedback';

import { Spotlight } from '../../../ui/spotlight';



/**
 * 移动速度（2026-11-29 用户「移动太慢」）：
 * 走 250 / 跑 380 / 潜行 130。追击速度下限 265 卡在走与跑之间——
 * 走路甩不掉追兵，必须跑或断视线。
 *
 * 2026-12-14 A06 起三档常量挪进 `kitchen-movement.ts`（摇杆力度分区也要用），
 * 场景只做「潜行 > 跑 > 走 × 力度倍率」这一处映射。
 */
/** 驱逐/战斗回来后的宽限：这段时间目光不涨警觉，免得刚落地就被二次盯上。 */
export const REENTRY_GRACE_MS = 2500;
/** 「贴着墙才能潜行」提示停留时长。 */
export const SNEAK_HINT_MS = 1500;
export const BACKSTAB_KEY = 'K';
/**
 * 背刺掉落物的**主动拾取**半径（设计 px）。
 *
 * 走到东西旁边才亮「拾取」；不做自动吸附（DESIGN-GROWTH §4.2「需要主动拾取」）。
 * 132 ≈ 1.4 格，比交互点的 170/195 紧一点：掉落物是「脚下这一摊」，不该隔着半条走廊就能捡。
 */
export const DROP_PICK_RADIUS = 132;
/**
 * 第二幕「躲起来」的窗口长度。
 *
 * 设计稿写的是 4 秒，实测拿不出来：门一开玩家要同时辨认「进来两个人 + 一个红视锥门卫 +
 * 屏风在哪」，而且屏风在挡路柱 (17,5)-(17,6) 的东侧，得先上到 row 4 再绕过去——
 * 4 秒连方向都定不下来。6.5 秒仍会在最后一段撞线，9 秒是「紧但不冤」的实测值。
 * 催命感由门轴声 + 心跳 + 门卫红视锥提供，不再靠掐秒。
 */
export const HIDE_DEADLINE_MS = 9000;
/**
 * 走速一律按「格/秒」对齐：御膳房 2026-10-31 从 `tileSize 64` 放大到 96，
 * 所有 px 速度 ×1.5，追逐/赛跑的松紧和调校时完全一致。
 * 老麦/老肯仍比玩家步行（210）慢，玩家才追得上。
 */
export const PAIR_SPEED = 158;
/**
 * 老肯第三幕「去草堆看看」的步速。
 *
 * 2026-12-06 起这段不再是「抢跑」：玩家先躲好、老肯才起疑走过来，
 * 所以这个速度只是「慢慢踱过来」的手感，不再承担「玩家能不能赶上」的平衡。
 */
export const KEN_SEARCH_SPEED = 123;
/**
 * 第三幕跟随的两条硬约束（2026-12-06 用户拍板）。
 *
 * - 老肯与老麦固定 2 格间距：两人是一队，不是「一个在队首、一个在队尾」；
 * - 跟随判定看**队尾**（老肯）：玩家的直觉对象是最后一个人，逼人贴到队首
 *   只会让玩家超过老肯往前挤（用户原话「大摇大摆走在老肯前头」）。
 */
export const PAIR_GAP_TILES = 2;
export const PAIR_FOLLOW_TILES = 4;
/**
 * 老麦/老肯的正面视锥（2026-12-09 邮件 254 第 1 条）。
 *
 * **判定与渲染共用这一份**：`pairSpotsPlayer()` 用它判「有没有认出你」，
 * `drawPairCones()` 用同一组数字画扇形——画出来的锥永远等于真的会触发失败的锥，
 * 不许在渲染侧另写一套（旧注释写的「5 格」是错的，判定一直是 2.5 格）。
 */
export const PAIR_VISION_FOV_DEG = 100;
export const PAIR_VISION_RANGE_TILES = 2.5;
/** 画锥的幕：第三幕跟随 / 草堆 / 得手后走回灶台 / 第四幕跟老麦。 */
export const PAIR_CONE_PHASES: ReadonlySet<KitchenPhase> = new Set<KitchenPhase>([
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

export const PAIR_SELF_SPOT_PHASES: ReadonlySet<KitchenPhase> = new Set<KitchenPhase>([
  'pair',
  'haystack',
  'return',
]);

/**
 * 老麦/老肯视锥的颜色：淡青。
 *
 * 不能再用暖金/琥珀——那是巡逻的锥（0xffc96b / 0xff9d4d / 0xff4d4d），
 * 追兵和「被追踪的两个人」在画面上必须一眼分得开。alpha 也比敌人更低：
 * 两条锥常驻在地面上，糊住地板和人物就没法看走位了。
 */
export const PAIR_CONE_COLOR = 0x8fe6ff;
/** 领先队尾多少格算「走到他们前面」，以及容忍多久。 */
export const PAIR_OVERTAKE_TILES = 0.75;
export const PAIR_OVERTAKE_GRACE_MS = 800;

/**
 * 灶台幕兜底：玩家迟迟不躲，老肯也照样起疑走过来（没藏好就判负）。
 * 没有这条，玩家一旦不躲就永远卡在「躲进干草堆」。
 */
export const HAYSTACK_HIDE_FALLBACK_MS = 16_000;


/**
 * 暗幕扇形直边的羽化带宽（设计 px）。2026-12-12 美化 WP4：暗幕 1/8 分辨率下直边是 8px 一级的
 * 台阶，4 倍分辨率实测超预算（见 `FOG_RT_SCALE`），所以改用这条 30px（≈3.75 个暗幕像素）的渐隐带。
 */
export const FOG_EDGE_FEATHER_PX = 30;

/** 羽化带的 alpha 曲线（1 − smoothstep）：贴着直边最实，往扇形里平滑收到 0。 */
export const FOG_EDGE_FEATHER_STOPS: readonly (readonly [number, number])[] = [
  [0, 1],
  [0.25, 0.84],
  [0.5, 0.5],
  [0.75, 0.16],
  [1, 0],
];

export type KitchenPhase = KitchenRuntimePhase;

/**
 * 失败卡的重开检查点（真值在 `src/story/ch01-kitchen-detection.ts` 的
 * `TRACKING_CHECKPOINTS` / `KitchenCheckpoint`，这里只 import 类型）。
 *
 * - `pair`：第三幕「跟住他们」失败（被看见 / 超到前面）→ 回屏风后重新缀上去；
 * - `stove`：灶台到草堆这段失败（没躲好、躲了橱柜、回灶台途中被发现）→ 回灶台前；
 * - `follow`：第四幕之后。
 */


export interface KitchenRetryData {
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

/**
 * 背刺掉落物（**仅入包失败兜底**）：世界层上的那一摊东西 + 它的名称提示。
 *
 * 2026-12-26 邮件 uid=284 起，背刺成功时掉落**在得手那一刻直接入包**（`grantBackstabDrops`），
 * 不再生成任何地面掉落物 / 星晶 / 名称提示 / 「拾取掉落」交互；
 * 只有 `bag.collect()` 写盘失败时才在地面留这一份，让玩家走近按 [E] 重试入包，不静默丢奖励。
 * 掉落数据本身是纯的（`src/rpg/drops.ts`）；这里只持有 Phaser 物件和拾取状态。
 * `id` 用怪的 `def.id`，同一只怪不会掉第二次（`clearedEnemies` / `grantedBackstabDrops` 之外再兜一层）。
 */
export interface GroundDrop {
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

export interface KitchenSceneState {
  explored: string[];
}

export interface KitchenContext {
  room?: RoomDef;
  visionRevision?: number;
}

export interface KitchenReturnPayload extends ExploreReturnPayload {
  readonly retry?: KitchenCheckpoint | 'explore';
  readonly failureStreak?: FailureStreak;
  readonly cleared?: string;
  readonly point?: { readonly x: number; readonly y: number; readonly heading?: number };
  readonly postgame?: boolean;
  readonly fromCining?: true;
  readonly resume?: 'explore' | 'done';
  readonly kitchenRecap?: unknown;
}


export abstract class KitchenSceneCore extends ExploreScene<
  KitchenSceneState,
  KitchenContext,
  Record<string, unknown>,
  Record<string, unknown>,
  KitchenReturnPayload
> {
  protected static readonly EXPLORED_DIM = 0.72;
  protected static readonly DOOR_LIGHT_KEY = 'kitchen-door-light';
  protected static readonly MAP_PREVIEW_KEY = 'kitchen-map-preview';
  protected static readonly MAP_TILE = 12;
  protected missingFinalRecap = false;
  protected recap: KitchenRecap = newKitchenRecap();
  /** 已经被战斗或偷袭清掉的巡逻（本次运行内有效）。 */
  protected clearedEnemies = new Set<string>();
  /** 已经直接发放过背刺掉落的怪 id（邮件 uid=284）。 */
  protected grantedBackstabDrops = new Set<string>();
  /** 背刺失败兜底掉落（仅入包失败时存在）：世界层物件 + 拾取状态。 */
  protected groundDrops: GroundDrop[] = [];
  protected chests: Array<{
    readonly def: KitchenChest;
    readonly position: MapPoint;
    readonly view: ChestView;
    opened: boolean;
  }> = [];
  protected encountering = false;
  protected retryPoint: { readonly x: number; readonly y: number; readonly heading?: number } | null = null;
  protected exposure: ExposureState = initialExposure();
  protected gazeGraceUntil = 0;
  protected readonly provoked = new Set<string>();
  protected expelVeil: Phaser.GameObjects.Rectangle | null = null;
  protected expelHint: Phaser.GameObjects.Text | null = null;
  protected expelReturnTimer: Phaser.Time.TimerEvent | null = null;
  protected strikePlaying = false;
  protected pairSpotClock = 0;
  protected view: Ch01KitchenRoomView | null = null;
  protected xiaobai: Phaser.GameObjects.Image | null = null;
  protected xiaobaiBob = 0;
  protected enemies: KitchenEnemy[] = [];
  protected pairMai: PairActor | null = null;
  protected pairKen: PairActor | null = null;
  protected fogView: Phaser.GameObjects.Image | null = null;
  protected fogCanvas: Phaser.Textures.CanvasTexture | null = null;
  protected fogKey = 'kitchen-fog';
  protected exploredCanvas: Phaser.Textures.CanvasTexture | null = null;
  protected exploredKey = 'kitchen-fog-explored';
  protected lastCarve = { x: Number.NaN, y: Number.NaN, heading: Number.NaN };
  protected cones: Phaser.GameObjects.Graphics | null = null;
  protected atmosphere: KitchenAtmosphere | null = null;
  protected attackFx: ExploreAttackController | null = null;
  protected hideSpotRuntime: HideSpotRuntime | null = null;
  protected timedResponse!: TimedResponseRuntime;
  protected tutorialSteps!: TutorialStepsRuntime;
  protected readonly follow = new FollowNpcRuntime();
  protected doorOpening = false;
  protected pairForced = false;
  protected pairWaitText: Phaser.GameObjects.Text | null = null;
  protected questViewsKey = '';
  protected questViewsCache: readonly QuestView[] = [];
  protected questFeedback: QuestFeedback | null = null;
  protected doorLight: Phaser.GameObjects.Image | null = null;
  protected card: TitleCard | null = null;
  protected cardTimer: Phaser.Time.TimerEvent | null = null;
  protected cardDone = false;
  protected override readonly look = new KitchenLook();
  protected failureStreak: FailureStreak | null = null;
  protected lastFailReason = '';
  protected failCard: ModalHandle | null = null;
  protected endCard: ModalHandle | null = null;
  protected phase: KitchenPhase = 'intro';
  protected retryPhase: KitchenCheckpoint = 'explore';
  protected retried = false;
  protected previewAlert: number | null = null;
  protected previewChasers = 0;
  protected postgame = false;
  protected resumePhase: 'explore' | 'done' | null = null;
  protected ended = false;
  protected cardVisible = false;
  protected tutorial: Spotlight | null = null;
  protected gatePlayed = false;
  protected gateOpen = false;
  protected hideDeadline = 0;
  protected haystackReady = false;
  protected stoveSuspectStarted = false;
  protected stoveFallback: Phaser.Time.TimerEvent | null = null;
  protected pairOvertakeMs = 0;
  protected disguiseBody: PairActor | null = null;
  protected disguiseBodyCast: 'ken' | 'mai' | StealthCast | null = null;
  protected stealthDisguised = false;
  protected stealthRemainingMs = 0;
  protected stealthCastKind: StealthCast | null = null;
  protected stealthBadgeKey = '';
  protected stealthBadge: Phaser.GameObjects.Graphics | null = null;
  protected stealthClockText: Phaser.GameObjects.Text | null = null;
  protected disguised = false;
  protected pairAtStove = false;
  protected pairWalking = false;
  protected pairWaypoints: MapPoint[] = [];
  protected pairStep = 0;
  protected pairWaiting = false;
  protected foodTaken = false;
  protected flightAttempt = 0;
  protected disguiseRemainingMs = 0;
  protected disguiseLabel = '老肯';
  protected transformedIntoMai = false;
  protected softPortraitSwitch: '老麦' | null = null;
  protected flightKillPlaying = false;
  protected promptPending = false;
  protected beatLock = false;
  protected attackTarget: KitchenEnemy | null = null;
  /** 跟踪目标（邮件 uid=292 修正）：跟踪中的攻击锁定/结算优先这一只（由 `syncTrackFocus` 同步）。 */
  protected trackFocusId: string | null = null;
  protected heartbeatOn = false;
  protected alarm: Phaser.Sound.BaseSound | null = null;
  protected stickZone: StickZone = 'none';
  protected coneClock = 0;
  protected readonly stealthDisguisedFlag = ref(false);
  protected readonly disguisedFlag = ref(false);
  protected readonly backstabAvailable = ref(false);
  protected readonly alertText = ref('');
  protected readonly exposureValue = ref(0);
  protected readonly exposureStageValue = ref<ExposureStage>('calm');
  protected chaseHintsKey = '';
  protected chaseHints: Phaser.GameObjects.Graphics | null = null;
  protected wasChasing = false;
  protected lostNoticeUntil = 0;
  protected chaseBgmOn = false;
  protected chaseBgmReleaseAt = 0;
  protected readonly cardActive = ref(false);
  protected readonly runOver = ref(false);


  private static readonly FOG_RT_SCALE = 8;

  protected pairPath(): MapPoint[] {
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

  protected kenSearchPath(): MapPoint[] {
    const points: readonly (readonly [number, number])[] = [
      [15, 40],
      [15, 42],
      [7, 42],
      [6, 42],
      [6, 45],
    ];
    return points.map(([col, row]) => tileCenter(this.room, col, row));
  }

  protected startPairWalk(): void {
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
  protected advancePair(): void {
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
  protected trailingBehind(from: MapPoint, to: MapPoint, gapTiles: number): MapPoint {
    return followTrailingBehind(from, to, this.room.tileSize * gapTiles);
  }

  protected updatePairWaitMarker(): void {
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
  protected get pairShouldAdvance(): boolean {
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
  protected onPairAtStove(): void {
    if (this.pairAtStove) return;
    this.failureStreak = null;
    this.pairAtStove = true;
    this.pairWalking = false;
    this.pairWaitText?.setVisible(false);
    this.joystick?.setEnabled(false);
    this.pairRevealAround(15, 40, 3);
    this.updateVision(1000);
    this.startDialogue(KITCHEN_NODES['stove-arrive'].lines, () => this.beginHaystackHide());
  }

  /** 灶台幕：两人背对着灶房，目标点名干草堆；兜底计时器保证不会软锁。 */
  protected beginHaystackHide(): void {
    if (this.ended) return;
    this.phase = 'haystack';
    this.objective.value = KITCHEN_OBJECTIVES.hideHay;
    this.haystackReady = false;
    this.pairRevealAround(5, 45, 3);
    this.pairRevealAround(15, 40, 2);
    this.updateVision(1000);
    this.pairRestoreControl();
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
  protected beginStoveSuspect(): void {
    if (this.ended || this.stoveSuspectStarted) return;
    this.stoveSuspectStarted = true;
    this.stoveFallback?.remove();
    this.stoveFallback = null;
    this.phase = 'haystack';
    this.objective.value = KITCHEN_OBJECTIVES.ambush;
    this.joystick?.setEnabled(false);
    this.pairRevealAround(5, 45, 3);
    this.updateVision(200);
    this.startDialogue(KITCHEN_NODES.stove.lines, () => this.walkKenToHay());
  }

  /** 老肯朝草堆走（台词已经说完「就是现在」）。 */
  protected walkKenToHay(): void {
    if (this.ended || this.phase !== 'haystack') return;
    this.pairKen?.walk(this.kenSearchPath(), KEN_SEARCH_SPEED, () => this.onKenAtHaystack());
  }

  protected onKenAtHaystack(): void {
    if (this.hidden === 'hide.hay') {
      this.haystackReady = true;
      this.backstabAvailable.value = true;
      return;
    }
    if (this.hidden === 'hide.cabinet') {
      this.pairFail('cabinet', 'stove');
      return;
    }
    this.pairFail('hay', 'stove');
  }

  /**
   * 第三幕失败重开：回屏风后重新缀上去（2026-12-06）。
   *
   * 旧实现一路回 `gate`——要重演门闩、9 秒躲藏窗口和整段进门台词；
   * 只是跟丢/超车而已，不该把前面五分钟再过一遍。
   */
  protected beginPairRetry(): void {
    if (this.ended || !this.player) return;
    this.phase = 'pair';
    this.objective.value = KITCHEN_OBJECTIVES.follow;
    this.gateOpen = true;
    this.gatePlayed = true;
    this.pairAtStove = false;
    this.pairWalking = false;
    this.pairWaiting = false;
    this.hidden = null;
    this.pairExitHide();
    this.player.moveTo(tileCenter(this.room, 18, 6), 'down', false, 0);
    this.pairMai?.setVisible(true);
    this.pairMai?.setPosition(tileCenter(this.room, 15, 7));
    this.pairKen?.setVisible(true);
    this.pairKen?.setPosition(tileCenter(this.room, 16, 7));
    this.pairRevealAround(15, 8, 4);
    this.updateVision(200);
    this.startPairWalk();
  }

  /**
   * 灶台幕失败重开：回到灶台前重来（2026-12-06）。
   *
   * 覆盖「没躲进草堆 / 躲了橱柜」两种失败；两人已经走到灶台，直接从
   * 「灶台前没遮拦，先找地方藏起来」重播，不再从走廊起步。
   */
  protected beginStoveRetry(): void {
    if (this.ended || !this.player) return;
    this.phase = 'haystack';
    this.pairAtStove = true;
    this.pairWalking = false;
    this.pairWaiting = false;
    this.haystackReady = false;
    this.hidden = null;
    this.stoveSuspectStarted = false;
    this.pairExitHide();
    this.player.moveTo(tileCenter(this.room, 13, 40), 'up', false, 0);
    this.pairMai?.setVisible(true);
    this.pairMai?.setPosition(tileCenter(this.room, 15, 40));
    this.pairKen?.setVisible(true);
    this.pairKen?.setPosition(tileCenter(this.room, 15, 38));
    this.pairRevealAround(15, 40, 4);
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
  protected pairSpotsPlayer(dt: number): void {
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
      this.patrolFailSpotted(trackingSpotterForPair(pair === this.pairKen ? 'ken' : 'mai'));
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
  protected pairOvertookPlayer(dt: number): void {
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
      this.pairFail('ahead', 'pair');
    }
  }

  protected updatePair(dt: number): void {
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


  protected playerVisionRange(): number {
    return getViewportPlan().designHeight * 1.2;
  }


  protected createFogLayer(): void {
    const scale = KitchenSceneCore.FOG_RT_SCALE;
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
          const r = (this.room.tileSize * 0.9) / KitchenSceneCore.FOG_RT_SCALE;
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
    this.fogView = image;
  }

  /** 世界坐标 → 暗幕像素。 */
  protected toFogSpace(point: MapPoint): MapPoint {
    const scale = KitchenSceneCore.FOG_RT_SCALE;
    return { x: point.x / scale, y: point.y / scale };
  }

  /**
   * 更新视野：把扇形记进「已探索」遮罩（`destination-out` 累积擦除，边界是历代扇形的并集，
   * 不是 96px 的台阶），然后重画三层暗幕：没探索 = 全黑，探索过但当前看不见 = `EXPLORED_DIM` 压暗，
   * 当前视野 = 全亮。
   */
  protected carveVision(polygonIn?: VisionPolygon): void {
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
  protected paintVision(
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
    const rangeRt = this.playerVisionRange() / KitchenSceneCore.FOG_RT_SCALE;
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
      const size = this.room.tileSize / KitchenSceneCore.FOG_RT_SCALE;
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
      const r = polygon.ambient.radius / KitchenSceneCore.FOG_RT_SCALE;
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
  protected featherVisionEdges(ctx: CanvasRenderingContext2D, polygon: VisionPolygon, origin: MapPoint): void {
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

    const band = FOG_EDGE_FEATHER_PX / KitchenSceneCore.FOG_RT_SCALE;
    const size = this.room.tileSize / KitchenSceneCore.FOG_RT_SCALE;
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
      ctx.globalAlpha = KitchenSceneCore.EXPLORED_DIM;
      ctx.drawImage(mask.getSourceImage() as CanvasImageSource, 0, 0);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /** 用「已探索遮罩 + 当前视野」重画整张暗幕。 */
  protected renderFog(polygon: VisionPolygon): void {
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
    ctx.globalAlpha = KitchenSceneCore.EXPLORED_DIM;
    ctx.drawImage(mask.getSourceImage() as CanvasImageSource, 0, 0);
    // ② 当前视野内全亮
    ctx.globalAlpha = 1;
    this.paintVision(ctx, polygon);
    ctx.restore();
    canvas.refresh();
  }

  /** 剧情要"先让他看见"时，直接在暗幕上挖一个柔边圆。 */
  protected carveCircle(col: number, row: number, radius: number): void {
    const mask = this.exploredCanvas;
    if (!mask) return;
    const center = this.toFogSpace(tileCenter(this.room, col, row));
    const r = ((radius + 0.5) * this.room.tileSize) / KitchenSceneCore.FOG_RT_SCALE;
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

  protected updatePatrols(dt: number): void {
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
      enemy.setBodyVisible(this.patrolNpcSeen(enemy.position));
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
        this.patrolTrackingAct &&
        (enemy.phase === 'suspicious' || enemy.phase === 'chase')
      ) {
        this.patrolFailSpotted(trackingSpotterForKind(enemy.battleKind));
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
      if (enemy.caught && !this.patrolScriptedAct) {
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
        this.patrolBeginEncounter({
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
        this.pairForced || this.patrolNpcSeen(pair.position) || this.patrolInCameraView(pair.position),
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
        this.patrolExpel();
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
  protected updateChaseBgm(chasing: boolean): void {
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
  protected callForHelp(caller: KitchenEnemy): void {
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

  protected updateHeartbeat(chasing: boolean): void {
    if (chasing === this.heartbeatOn) return;
    this.heartbeatOn = chasing;
    if (chasing) {
      audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.heartbeat, { volume: 0.5, loop: true });
    } else {
      audioDirector.stopLoop(CH01_KITCHEN_ASSET_KEYS.audio.heartbeat);
    }
  }

  protected updateCones(dt: number): void {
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
  protected drawPairCones(graphics: Phaser.GameObjects.Graphics): void {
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

  protected questStarAnchor(quest: QuestView, point: MapPoint): MapPoint {
    const headTop = this.questTargetTop(quest);
    if (headTop !== null) return { x: point.x, y: headTop - QUEST_STAR_HEAD_PAD };
    return { x: point.x, y: point.y - QUEST_STAR_POINT_LIFT };
  }

  /** 动态目标的头顶高度；静态目标返回 null。 */
  protected questTargetTop(quest: QuestView): number | null {
    if (quest.targetActor === 'ken') return this.pairKen?.topY ?? null;
    if (quest.targetActor === 'mai') return this.pairMai?.topY ?? null;
    if (quest.targetActor === 'xiaobai' && this.xiaobai) return this.xiaobai.getBounds().top;
    return null;
  }


  protected syncQuestFeedback(): void {
    const ready = this.questCanOpen();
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
  protected syncQuestTracking(): void {
    this.questViews = this.buildQuestViews();
    this.tracking = reconcileTracking(
      this.tracking,
      this.phase,
      this.questViews,
      this.autoTrackQuestId(this.questViews),
    );
  }


  protected autoTrackQuestId(quests: readonly QuestView[]): QuestId | null {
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
  protected resolveQuestTarget(def: QuestDef): MapPoint | null {
    if (def.targetActor === 'ken') return this.questGuidePoint('ken');
    if (def.targetActor === 'mai') return this.pairMai?.position ?? null;
    // 草堆的坐标一直由 `guideTargetPoint()` 从房间数据里取（旧指路规则的同一份口径）。
    if (def.targetRef === 'hide.hay') return this.questGuidePoint('hay');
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

  protected buildKitchenDebug(): unknown {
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
      /** 本次进入落点（内存，邮件 uid=286）：满格送回的目标，验收只读。 */
      entryAnchor: this.entryAnchor ? { ...this.entryAnchor } : null,
      /** 公共顶部警觉条快照（几何/显隐/危急文案，两地图同构，验收只读）。 */
      alertBar: this.alertBar?.debug() ?? null,
      /** 跟踪（邮件 uid=292）：状态/目标/距离/跟随点/结束原因，验收只读。 */
      track: this.trackDebug(),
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
      tracking: this.patrolTrackingAct,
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
      fetchMarkerVisible: this.hideSpotRuntime?.markerVisible === true,
      answerOpen: this.timedResponse.isOpen('answer'),
      flightOpen: this.timedResponse.isOpen('flight'),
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
      tutorialId: this.tutorialSteps.lesson,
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
      nearestChestId: this.debugNearChest()?.def.id ?? null,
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
      nearestGroundDropId: this.debugNearGroundDrop()?.id ?? null,
      /** 零钱 / 识能碎屑（兑换前后对比；预览读的是本次场景样本，不写盘）。 */
      money: this.bag.read().money,
      chips: this.bag.read().inventory['chip'] ?? 0,
    };
  }

  /** 进入流程收敛后记录「本次进入落点」：玩家被放下的初始位置/朝向，之后走动/返场不覆盖。 */

  protected override destroyMapModules(): void {
    for (const chest of this.chests) chest.view.destroy();
    this.chests = [];
    audioDirector.stopAllLoops();
    this.alarm?.destroy();
    this.alarm = null;
    this.heartbeatOn = false;
    this.cardTimer?.remove();
    this.cardTimer = null;
    this.detachCardInput();
    this.failCard?.close('scene');
    this.failCard = null;
    this.endCard?.close('scene');
    this.endCard = null;
    this.timedResponse.destroy();
    for (const enemy of this.enemies) enemy.destroy();
    this.enemies = [];
    this.pairMai?.destroy();
    this.pairKen?.destroy();
    this.pairMai = null;
    this.pairKen = null;
    this.disguiseBody?.destroy();
    this.disguiseBody = null;
    this.disguiseBodyCast = null;
    this.view?.destroy();
    this.view = null;
    this.xiaobai?.destroy();
    this.xiaobai = null;
    this.card?.destroy();
    this.card = null;
    this.atmosphere?.destroy();
    this.atmosphere = null;
    this.fogView?.destroy();
    this.fogView = null;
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
    this.hideSpotRuntime?.destroy();
    this.hideSpotRuntime = null;
    this.pairWaitText?.destroy();
    this.pairWaitText = null;
    this.attackFx?.destroy();
    this.attackFx = null;
    this.stealthBadge?.destroy();
    this.stealthBadge = null;
    this.stealthClockText?.destroy();
    this.stealthClockText = null;
    this.tutorial?.destroy();
    this.tutorial = null;
    this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncQuestFeedback, this);
    this.questFeedback?.clear();
    this.questFeedback = null;
    this.questSummary.value = '';
    this.doorLight?.destroy();
    this.doorLight = null;
    if (this.textures.exists(KitchenSceneCore.DOOR_LIGHT_KEY)) {
      this.textures.remove(KitchenSceneCore.DOOR_LIGHT_KEY);
    }
    this.removeAlertsListener();
    this.chaseHints?.destroy();
    this.chaseHints = null;
    this.expelVeil?.destroy();
    this.expelVeil = null;
    this.expelHint?.destroy();
    this.expelHint = null;
    this.expelReturnTimer?.remove();
    this.expelReturnTimer = null;
  }



  protected get hidden(): string | null {
    return this.hideSpotRuntime?.hidden ?? null;
  }

  protected set hidden(value: string | null) {
    if (this.hideSpotRuntime) this.hideSpotRuntime.hidden = value;
  }

  // ------------------------------------------------------------------ 跟踪（邮件 uid=292）

  /**
   * 跟踪只在常规自由探索幕（`phase === 'explore'`）提供：
   * 躲藏/跟随/应答/看飞机/飞行/被逐/结束等剧本演出阶段与善变/伪装/出招/遇敌时一律返回 null，
   * 不碰第四幕「跟随老麦/老肯」等既有剧本流程。返回各巡逻敌人的只读快照，由公共
   * `ExploreScene` / `TrackingPlanner` 统一筛选与驱动。
   */
  protected override trackEnemies(): readonly TrackEnemyView[] | null {
    if (
      this.phase !== 'explore'
      || this.hidden !== null
      || this.disguised
      || this.stealthDisguised
      || this.encountering
      || this.ended
      || this.cardVisible
      || this.strikePlaying
    ) {
      return null;
    }
    return this.enemies.map((enemy) => ({
      id: enemy.def.id,
      position: { x: enemy.position.x, y: enemy.position.y },
      facingRad: enemy.facingRad,
      phase: enemy.phase,
      alert: enemy.alertValue,
      caught: enemy.caught,
      fovDeg: enemy.def.vision.fovDeg,
      rangeTiles: enemy.def.vision.rangeTiles,
    }));
  }

  /** 与 `updatePatrols()` 的 `visible` 同口径的「看不见玩家」状态。 */
  protected override trackPlayerHidden(): boolean {
    return this.hidden !== null || this.disguised || this.stealthDisguised;
  }

  /** 跟踪目标变化同步（御膳房不走 `enemyHud` 的 `setTrackTarget`，直接写自己的字段）。 */
  protected override syncTrackFocus(): void {
    this.trackFocusId = this.trackTargetId;
  }

  /** 跟踪目标转身后玩家落在其视野内：立刻进入 `!` 追击态（原巡逻/感叹号/追击/进战逻辑不变）。 */
  protected override forceDiscoverTrackTarget(id: string, player: MapPoint): boolean {
    const enemy = this.enemies.find((item) => item.def.id === id);
    if (!enemy) return false;
    enemy.unit.discoverPlayer(player);
    return true;
  }

  protected get followPlanSteps(): readonly FollowPlanStep[] {
    return this.follow.plan;
  }

  protected set followPlanSteps(value: readonly FollowPlanStep[]) {
    this.follow.plan = value;
  }

  protected get followStep(): number {
    return this.follow.step;
  }

  protected set followStep(value: number) {
    this.follow.step = value;
  }

  protected get followPhase(): FollowNpcRuntime['phase'] {
    return this.follow.phase;
  }

  protected set followPhase(value: FollowNpcRuntime['phase']) {
    this.follow.phase = value;
  }

  protected get followStop(): FollowStop {
    return this.follow.stop;
  }

  protected set followStop(value: FollowStop) {
    this.follow.stop = value;
  }

  protected get followSuspicionState(): FollowSuspicionState {
    return this.follow.suspicion;
  }

  protected set followSuspicionState(value: FollowSuspicionState) {
    this.follow.suspicion = value;
  }

  protected get followEarlyTriggered(): boolean {
    return this.follow.earlyTriggered;
  }

  protected set followEarlyTriggered(value: boolean) {
    this.follow.earlyTriggered = value;
  }

  protected get flightPromptPending(): boolean {
    return this.follow.promptPending;
  }

  protected set flightPromptPending(value: boolean) {
    this.follow.promptPending = value;
  }

  protected get followSuspicion(): number {
    return this.followSuspicionState.suspicion;
  }

  protected override updateNear(): void {
    // 基类在 hardPaused 分支也会调 updateNear；御膳房原逻辑在这些分支不更新交互态。
    if (this.hardPaused()) return;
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
    const drop = hide || item || this.phase === 'hide' ? null : this.nearGroundDrop();
    const chest = hide || item || drop ? null : this.nearChest();
    this.attackTarget = this.nearTarget();
    /**
     * 攻击反馈的唯一来源（A08）：先让 `resolveEngagement()` 算出「这一下会怎样」，
     * 再把同一个 `reason` 同时喂给底部按钮（动作 + 颜色）和头顶徽标（目标 + 状态）。
     * 不在 UI 侧重新判背后/警觉/先手，反馈与按下 K 的结算不会分叉。
     */
    const engagement = this.attackTarget ? this.nearEngagement(this.attackTarget) : null;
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

  protected syncHideMarker(): void {
    const runtime = this.hideSpotRuntime;
    if (!runtime) return;
    const blocked = this.hardPaused() || this.ended || this.cardVisible;
    const screenAct = !blocked && this.phase === 'hide' && !this.hidden && !this.doorOpening;
    const hayAct =
      !blocked && this.phase === 'haystack' && !this.hidden && !this.stoveSuspectStarted;
    const fetchAct = !blocked && this.phase === 'return' && !this.foodTaken;
    if (fetchAct) {
      const tray = this.room.interactables.find((item) => item.id === KITCHEN_FETCH_FOOD_ID);
      if (!tray) {
        runtime.syncMarker(null);
        return;
      }
      const at = tileCenter(this.room, tray.at[0], tray.at[1]);
      const player = this.player;
      runtime.syncMarker({
        text: KITCHEN_FETCH_FOOD_MARKER,
        ringAt: at,
        textAt: { x: at.x, y: at.y - 150 },
        originX: 0.5,
        ...(player ? { hideTextNear: { at, player: player.position, radius: tray.radius ?? 0 } } : {}),
      });
      return;
    }
    if (hayAct) {
      const hay = this.room.hides?.find((item) => item.kind === 'hay');
      if (!hay) {
        runtime.syncMarker(null);
        return;
      }
      const at = tileCenter(this.room, hay.at[0], hay.at[1]);
      runtime.syncMarker({
        text: KITCHEN_HIDE_HAY_MARKER,
        ringAt: at,
        textAt: { x: at.x + 96, y: at.y - 190 },
        originX: 0,
      });
      return;
    }
    if (!screenAct) {
      runtime.syncMarker(null);
      return;
    }
    const hide = this.room.hides?.find((item) => item.kind === 'screen');
    if (!hide) {
      runtime.syncMarker(null);
      return;
    }
    const at = tileCenter(this.room, hide.at[0], hide.at[1]);
    runtime.syncMarker({
      text: KITCHEN_HIDE_SCREEN_MARKER,
      ringAt: at,
      textAt: runtime.anchorFor(at),
      originX: 1,
    });
  }

  protected showInteractRing(at: MapPoint): void {
    this.highlightRing
      ?.setPosition(at.x, at.y + 16)
      .setVisible(true);
  }

  protected findNearHide(): HideDef | null {
    const player = this.player;
    if (!player) return null;
    return findNearestHideSpot(this.room, this.room.hides, player.position) as HideDef | null;
  }

  protected findNearInteractable(): InteractableDef | null {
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
  protected interactableActive(id: string): boolean {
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
  protected findAttackTarget(): KitchenEnemy | null {
    const player = this.player;
    if (!player || this.disguised || this.stealthDisguised) return null;
    if (this.phase !== 'explore') return null;
    if (this.trackFocusId !== null) {
      const focused = this.enemies.find((enemy) => enemy.def.id === this.trackFocusId) ?? null;
      if (focused) {
        const focusedDistance = Math.hypot(
          focused.position.x - player.position.x,
          focused.position.y - player.position.y,
        );
        if (focusedDistance <= ATTACK_RANGE_TILES * this.room.tileSize) return focused;
      }
    }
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

  /**
   * Shift / 潜行键唯一入口：贴墙才能进潜行（判定在 `src/map/core/cover.ts`）；
   * 在潜行中再按 = 起身；不能潜行时黄色提示条给人反馈（不弹窗）。
   */

  protected kitchenSaveAvailability(): SaveAvailability {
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

  protected override openMenu(): void {
    this.reading.cancel();
    if (this.mapOpen) this.closeMap();
    if (this.menuModal?.open === true || this.questPanel?.open === true) return;
    if (!this.ready || this.warping || this.encountering || this.timedResponse.isOpen()) return;
    this.look.reset();
    this.commitStateNow();
    this.cancelAutoAdvance();
    this.menuModal = openGameMenu(this.mvvm, {
      preview: this.preview,
      availability: this.kitchenSaveAvailability(),
      ...(this.questCanOpen() ? { onQuests: () => this.openQuests() } : {}),
      sceneLabel: '御膳房',
      onSave: (slot: SaveSlotId) => {
        const player = this.player;
        if (!player) return { ok: false, slot, reason: 'serialize' } as SaveWriteResult;
        if (!this.commitStateNow()) return { ok: false, slot, reason: 'io' } as SaveWriteResult;
        return this.writeSaveSlot(slot, {
          objective: this.objective.value || this.defaultObjective,
          bgmId: bgmManager.currentBgmId,
          player: {
            x: player.position.x - this.room.origin.x,
            y: player.position.y - this.room.origin.y,
            facing: player.facing,
          },
          run: this.bag.read(),
        });
      },
      onLoad: (save) => {
        this.cancelAutoAdvance();
        audioDirector.stopAllLoops();
        void restoreSaveFromScene(this, save, { preview: this.preview }).catch((error: unknown) => {
          console.warn('[kitchen] 读档失败', error);
          this.notify(saveRestoreErrorMessage(error));
        });
      },
      onRequestTitle: () => this.requestExitTitle(),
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
  /** 写一个槽位（基类 saveToSlot 已算好 objective/player/run，这里补御膳房的 flags/进度/探索）。 */

  protected requestExitTitle(): void {
    if (this.exitModal?.open === true) return;
    this.exitModal = this.openExitConfirmModal({
      onTitle: () => {
        void enterModule(this, 'title');
      },
      onClose: () => {
        this.exitModal = null;
      },
    });
  }


  protected override debugPreviewActions(): Record<string, unknown> {
    return {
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
      interact: (id?: unknown) => {
        if (typeof id === 'string' && id !== '') this.debugInteract(id);
        else this.interact();
        return this.debugSnapshot();
      },
      setExposure: (value: number) => {
        const clamped = Math.max(0, Math.min(100, Number(value) || 0));
        this.exposure = { value: clamped, unseenMs: 0 };
        this.exposureValue.value = clamped;
        this.exposureStageValue.value = exposureStage(this.exposure);
        return this.debugSnapshot();
      },
      teleport: (col: number, row: number) => {
        if (!this.player) return null;
        const at = tileCenter(this.room, Number(col), Number(row));
        this.player.moveTo(at, this.player.facing, false, 0);
        this.cameras.main.centerOn(at.x, at.y);
        this.updateVision(16);
        this.updateCones(16);
        return this.debugSnapshot();
      },
    };
  }


  // ---- 场景钩子：保留在 Ch01KitchenScene 的私有方法（包装成 protected，供本类调用） ----
  protected abstract buildQuestViews(): readonly QuestView[];
  protected abstract questCanOpen(): boolean;
  protected abstract questGuidePoint(target: KitchenGuideTarget): MapPoint | null;
  protected abstract pairExitHide(): void;
  protected abstract pairFail(cause: KitchenFailure, checkpoint: KitchenCheckpoint): void;
  protected abstract pairRestoreControl(): void;
  protected abstract pairRevealAround(col: number, row: number, radius?: number): void;
  protected abstract patrolNpcSeen(at: MapPoint, nearTiles?: number): boolean;
  protected abstract patrolInCameraView(at: MapPoint, marginPx?: number): boolean;
  protected abstract patrolFailSpotted(spotter: TrackingSpotter): void;
  protected abstract patrolExpel(): void;
  protected abstract patrolBeginEncounter(options: any): void;
  protected abstract get patrolScriptedAct(): boolean;
  protected abstract get patrolTrackingAct(): boolean;
  protected abstract debugNearChest(): { readonly def: { readonly id: string } } | null;
  protected abstract debugNearGroundDrop(): { readonly id: string } | null;
  protected abstract detachCardInput(): void;
  protected abstract removeAlertsListener(): void;
  protected abstract nearTarget(): KitchenEnemy | null;
  protected abstract nearEngagement(enemy: KitchenEnemy): Engagement | null;
  protected abstract nearChest(): { readonly def: { readonly id: string }; readonly position: MapPoint } | null;
  protected abstract nearGroundDrop(): GroundDrop | null;
  protected abstract debugInteract(id: string): void;
}
