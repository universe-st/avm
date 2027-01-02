import Phaser from 'phaser';
import type { EnemyFieldDef } from '../../types';
import type { MapPoint, RoomDef } from '../../../map/types';
import { CiningEnemyActor } from '../../../actors/cining-enemy';
import { CiningDisguiseBody } from '../../../actors/cining-disguise';
import {
  CINING_FLOWER_ID,
  CINING_KEY_ID,
  CINING_ROLE_LABELS,
  CINING_STORY_EUNUCH_ID,
  ciningEchoSpec,
  ciningPatrolDefSignature,
  ciningSpecById,
  ciningSpecFor,
  ciningSpecsFrom,
  planCiningRoomReconcile,
  type CiningEnemyKind,
  type CiningEnemySpec,
} from './cining-roles';
import {
  CINING_ATTACK_KEY,
  CINING_ECHO_COOLDOWN_MS,
  CINING_ECHO_END_TEXT,
  CINING_ECHO_MAX_MS,
  CINING_ECHO_SILHOUETTE_TILES,
  CINING_ECHO_VISION_SCALE,
  CINING_EXPOSURE_GRACE_MS,
  CINING_FLOWER_RESPAWN_NOTICE,
  CINING_FLOWER_PRESENT_MS,
  CINING_PICKUP_TILES,
  ciningEchoAvailability,
  ciningKeyDropPoint,
  ciningReveal,
  disguiseActive,
  disguiseIsFlower,
  ensureFlowerRespawnClock,
  isFlowerRespawnReady,
  isCiningCleared,
  noDisguise,
  pickCiningPickup,
  startDisguise,
  tickFlowerRespawn,
  tickDisguise,
  type CiningDisguiseState,
  type CiningEchoBlock,
  type CiningEchoEndReason,
  type CiningReveal,
} from '../../../map/core/cining-enemy-rules';
import { CiningEchoWalker } from '../../../map/core/cining-enemy-echo';
import { getExplorePickup } from '../../../ui/explore-pickup';
import { attackSlotMode, type AttackSlotMode } from '../../../ui/attack-slot';
import { PatrolUnit, type PatrolPhase } from '../../../map/core/patrol';
import { CINING_ENEMY_FOOT } from '../../../map/player-foot';
import {
  ATTACK_RANGE_TILES,
  backstabEntersBattle,
  resolveEngagement,
  stealthCountdownCritical,
  type Engagement,
} from '../../../map/core/stealth';
import { gradeAmbush } from '../../../map/core/ambush';
import type { TrackEnemyView } from '../../../map/core/tracking';
import {
  EXPOSURE_POSTURE,
  initialExposure,
  isExposureFull,
  stepExposure,
  type ExposureState,
} from '../../../map/core/exposure';
import { findAlarmTargets } from '../../../map/core/alarm';
import {
  angleOf,
  castVisionPolygon,
  facingToRadians,
  hasLineOfSight,
  isAngleInCone,
  tileKey,
} from '../../../map/core/vision';
import { tileCenter, worldToTile } from '../../../map/core/room';
import {
  DROP_RETRY_FAILED_NOTE,
  dropsForCiningKind,
  dropSummaryText,
  grantDirectDrops,
  grantedDropNote,
  isEmptyDrops,
  type DropBundle,
} from '../../../rpg/drops';
import { CH01_KITCHEN_ASSET_KEYS, GROWTH_UI_ASSET_KEYS } from '../../../assets/keys';
import { dropBundleTint } from '../../../ui/growth-icons';
import { attackStateFromReason, attackVerbFor, type AttackFeedbackState } from '../../../ui/attack-target';
import { interactHint } from '../../../ui/interaction-hint';
import { LAYERS } from '../../../render/layers';
import { AVM_THEME } from '../../../theme/theme';
import { makeSceneText } from '../../../ui/cinematic';
import { audioDirector } from '../../../audio/audio-director';
import { ExploreAttackController, exploreStrikeDurationMs } from '../../../world/explore-attack-controller';
import { EXPLORE_ALERT_ATTACK_TOP_RESERVE } from '../../../ui/explore-alert-bar';
import { DISGUISE_BADGE, drawDisguiseBadge, type DisguiseConfig } from './disguise';
import type { RespawnConfig } from './respawn';
import { storyGuardPatrolDef, type StoryGuardDef, type StoryGuardsConfig } from './story-guards';
import {
  YIELD_REACTION,
  YIELD_REACTION_IDLE,
  stepYieldReaction,
  yieldFaceRad,
  yieldGreetingFor,
  type YieldConfig,
  type YieldNpcKind,
  type YieldReactionState,
} from './yield';
import { YieldBubble } from '../../../ui/yield-bubble';
import { stepScrutiny, type ScrutinyConfig } from './scrutiny';
import { yieldGreetingHash } from './yield';
import type { FlowerIdentityConfig } from './flower-identity';
import type { KeyCarrierConfig } from './key-carrier';
import type { EchoConfig } from './echo';
import { resolveEnemyCapabilities, type FieldEnemyCapabilityFlags } from './capabilities';
import { spawnEnemyBody } from './spawn';
import type {
  FieldBattleDraft,
  FieldEnemiesContext,
  FieldEnemyAction,
  FieldEnemyEvent,
  FieldLiveEnemy,
} from './types';

export type {
  FieldBattleDraft,
  FieldEnemiesContext,
  FieldEnemyAction,
  FieldEnemyEvent,
  FieldLiveEnemy,
} from './types';

/**
 * 通用探索敌人控制器（`FieldEnemies`）。
 *
 * 两图共用的主体：巡逻 / 视野 / 警觉 / 追击（`PatrolUnit` / `resolveEngagement` / `stealth`）、
 * 地图级暴露槽（`exposure`）、攻击锁定与背刺出招（`ExploreAttackController`）、遭遇战请求与
 * 被追上抓人、事件队列、视锥/标记/徽章绘制、可见性收敛、房间切换 rebind、update/debug/destroy、
 * suspend/resumeAfterExpel/resumeAfterReturn。
 *
 * 差异全部由配置与能力开关注入（`FieldEnemiesConfig`）：
 * - `disguise`：10 秒伪装（标签 / 徽章样式 / 哪些背刺得伪装）；
 * - `respawn`：清怪重刷（`all` 全巡逻 30 秒 vs `single` 只有掌花太监 30 秒）；
 * - `story-guards`：坤宁宫养心殿偏门 2 名剧情哨兵；
 * - `yield`：坤宁宫蒋妃形态巡逻让路 / 攻击隐藏；
 * - `flower-identity` / `key-carrier` / `echo`：慈宁宫掌花身份、持钥铜钥掉落、漏窗重映；
 * - `battle`：进战请求构造与攻击策略（单挑 vs 带追击同伙、是否含 keyHolder / initiator）。
 *
 * 慈宁宫（`src/world/cining-enemies.ts`）与坤宁宫（`src/world/kunning-enemies.ts`）都是它的
 * 薄包装：保留原构造签名、getter/方法与事件类型，不再各自实现主体逻辑。
 */

/** 视野内视锥颜色（与御膳房同一套暖色；起疑/追击逐级变实）。 */
const CONE_PATROL = 0xffc96b;
const CONE_SUSPICIOUS = 0xff9d4d;
const CONE_CHASE = 0xff4d4d;
/** 映影的视锥用冷色，避免和真巡逻混在一起（它只展示、不会真的抓你）。 */
const CONE_ECHO = 0xbfe3ff;

/** 头顶电子屏位置（与御膳房同一口径：脚底往上 300）。 */
const DISGUISE_BADGE_OFFSET = 300;

/** 地面标记的可见判定距离（格）：当前视野外，已探索 + 有视线 + 这个距离内仍可辨认。 */
const MARKER_READ_TILES = 6;
/** 出招演出墙钟兜底的余量（毫秒）：超过公共时间线时长 + 余量还没收势就强制收尾。 */
const STRIKE_STALE_SLACK_MS = 400;
/**
 * 锁定徽标顶部避让（设计 px，不含安全区）：与御膳房共用公共警觉条的
 * `EXPLORE_ALERT_ATTACK_TOP_RESERVE`（胶囊顶 196 + 高 40 + 22 = 258，邮件 uid=286）。
 */
const ATTACK_BADGE_TOP_RESERVE = EXPLORE_ALERT_ATTACK_TOP_RESERVE;
/** 战斗交接的墙钟超时（毫秒）：场景没接走（转场失败/被取消）时自动解除 busy。 */
const BATTLE_HANDOFF_STALE_MS = 1_500;
/** 清怪重刷期间（state.cleared 非空）落盘收敛节流。 */
const RESPAWN_COMMIT_MS = 1_000;

type LiveEnemy = FieldLiveEnemy;

interface EchoRuntime {
  readonly spec: CiningEnemySpec;
  readonly walker: CiningEchoWalker;
  readonly actor: CiningEnemyActor;
  elapsedMs: number;
}

interface GroundMarker {
  readonly id: string;
  readonly kind: 'key' | 'loot';
  at: MapPoint;
  readonly drops: DropBundle;
  readonly container: Phaser.GameObjects.Container;
}

interface AttackTarget {
  readonly live: LiveEnemy | null;
  readonly echo: EchoRuntime | null;
  readonly engagement: Engagement;
}

interface StoryGuardRuntime {
  readonly def: StoryGuardDef;
  readonly actor: CiningEnemyActor;
  readonly position: MapPoint;
  readonly facingRad: number;
}

/** 一只让路 NPC 的漫画气泡 + 跪迎状态（邮件 uid=297；按 `live:<id>` / `guard:<id>` 索引）。 */
interface YieldFxRuntime {
  readonly bubble: YieldBubble;
  readonly greeting: string;
  state: YieldReactionState;
  distanceTiles: number;
}

export interface BattleConfig<R> {
  /** `single` = 慈宁宫单挑（主动攻击只报当前一只）；`group` = 坤宁宫带追击同伙。 */
  readonly attackStyle?: 'single' | 'group';
  /** 草稿 → 地图战斗请求（慈宁宫无 mode；坤宁宫补 `mode: 'normal'` 并剔除 keyHolder）。 */
  readonly buildRequest: (draft: FieldBattleDraft) => R;
}

export interface FieldEnemiesConfig<R> {
  readonly battle: BattleConfig<R>;
  readonly onExpel?: () => void;
  /** 钥匙落点失效时固定可达点（慈宁宫 `CINING_POINTS.keyFallback`）。 */
  readonly keyFallback?: MapPoint;
  /** 地图数据包能力声明（与显式 abilities 配置二选一或叠加）。 */
  readonly field?: EnemyFieldDef;
  readonly disguise?: DisguiseConfig;
  readonly respawn?: RespawnConfig;
  readonly storyGuards?: StoryGuardsConfig;
  readonly yield?: YieldConfig;
  readonly scrutiny?: { readonly config: ScrutinyConfig; readonly onCaught: () => void };
  readonly flowerIdentity?: FlowerIdentityConfig;
  readonly keyCarrier?: KeyCarrierConfig;
  readonly echo?: EchoConfig;
  /** 换房时按全房间签名归约/rebind 阵容（慈宁宫门桥开关）。 */
  readonly reconcileRoomChange?: boolean;
  /** 锁定目标时跳过隐藏演员（坤宁宫）。 */
  readonly skipHiddenTargets?: boolean;
  /** 世界暂停时仍收敛演员可见性（坤宁宫）。 */
  readonly visibilityWhilePaused?: boolean;
  /** 伪装状态不算 underWatch（坤宁宫）。 */
  readonly underWatchIgnoresDisguise?: boolean;
  /** 让路/伪装期间不画真巡逻视锥（坤宁宫）。 */
  readonly hideConesWhileYieldingOrDisguised?: boolean;
}

export class FieldEnemies<R> {
  private readonly ctx: FieldEnemiesContext<R>;
  private readonly options: FieldEnemiesConfig<R>;
  private readonly capabilities: FieldEnemyCapabilityFlags;
  private alive = true;
  private roomRef: RoomDef;
  private roomSignatureValue = '';
  private readonly specCache = new Map<string, CiningEnemySpec>();
  private readonly specById = new Map<string, CiningEnemySpec>();
  private specs: CiningEnemySpec[] = [];
  private live: LiveEnemy[] = [];
  private readonly liveEnemyById = new Map<string, LiveEnemy>();
  private echo: EchoRuntime | null = null;
  /**
   * 探索攻击反馈 / 演出（2026-12-20 邮件 260-A）：公共控制器唯一实例。
   *
   * 脚底环、锁定角标、头顶 `◆ 目标名 · 状态` 徽标与出招时间线（冲刺/帧条/命中特效/收势）
   * 都在 `ExploreAttackController`；本模块只保留「目标选择 + 结算分支」（背袭变身 /
   * 映影散场 / 进战斗 / 掉钥匙与战利品）。
   */
  private readonly attackFx: ExploreAttackController;
  /** 当前出招的收势回调（自然收势或被墙钟兜底取消时执行一次；用于复原下蹲与结算分支）。 */
  private strikeResult: (() => void) | null = null;
  private disguise: CiningDisguiseState = noDisguise();
  private disguiseBody: CiningDisguiseBody | null = null;
  private disguiseBodyKind: CiningEnemyKind | null = null;
  private disguiseMarker: 'flower' | null = null;
  private exposureState: ExposureState = initialExposure();
  private graceMs = 0;
  private strikeBusy = false;
  private battlePending = false;
  private elapsedMs = 0;
  private posture: number = EXPOSURE_POSTURE.walk;
  private hiddenByScene = false;
  private attackLabelValue: string | null = null;
  private attackStateValue: AttackFeedbackState = 'none';
  /**
   * 跟踪目标（邮件 uid=292 修正）：由场景 `ExploreScene.syncTrackFocus()` 每帧同步。
   * 非 null 时 `resolveTarget()` 优先选它（仍在攻击距离内），HUD 锁定反馈与按攻击键的结算
   * 都落在跟踪目标上，不会被旁边更近的其它敌人抢走。
   */
  private trackFocusId: string | null = null;
  private lastEchoEndAt = Number.NEGATIVE_INFINITY;
  private expelledCount = 0;
  private readonly coneGraphics: Phaser.GameObjects.Graphics;
  private readonly badge: Phaser.GameObjects.Graphics;
  private readonly badgeText: Phaser.GameObjects.Text;
  /** 电子屏当前是否显示；常态不每帧重复 setVisible(false)。 */
  private badgeShown = false;
  /** 已画进 Graphics 的位置/临界色；没变就不 clear+重画。 */
  private badgeDrawnX = Number.NaN;
  private badgeDrawnY = Number.NaN;
  private badgeDrawnAmber: boolean | null = null;
  private readonly markers: GroundMarker[] = [];
  private coneClock = 0;
  private readonly fallbackPoint: MapPoint;
  private keyDropRepaired = false;
  /** 一次性内存补偿闩：已清持钥者但 keyDrop 丢失/为空时只补一次并落盘（C5 sanitize 同点）。 */
  private keyDropCompensated = false;
  /**
   * 地面铜钥落点的缓存：`ciningKeyDropPoint()` 会遍历与 fallback 连通的整片区域，
   * 输入只有房间引用与当前落点，几何不变时结果恒定。只在落点/房间变化时重算，
   * 其余帧直接复用，避免落地期间每帧重跑整图 BFS。
   */
  private keyDropCache: {
    readonly room: FieldEnemiesContext<R>['room'];
    readonly at: MapPoint;
    readonly position: MapPoint;
  } | null = null;
  private strikeDeadline = 0;
  private battlePendingUntil = 0;
  private readonly provoked = new Set<string>();
  private readonly events: FieldEnemyEvent<R>[] = [];
  private readonly guards: StoryGuardRuntime[] = [];
  private yieldActive = false;
  private readonly scrutinyMs = new Map<string, number>();
  private readonly yieldFx = new Map<string, YieldFxRuntime>();
  private respawnCommitAt = 0;
  /**
   * 雾态可见性缓存（性能优化 2027-01-01）：`revealFor()` 每帧对 13+ 个巡逻/守卫做
   * `hasLineOfSight` raycast（约 90µs/帧 idle，mobile 上 ×几倍）。
   * 只在视野版本号 / 可见集大小 / 玩家移动超过 10px / 实体移动超过 4px / 换房间时重算；
   * 结果只有 full/silhouette/hidden 三档，量化移动不影响可观察语义（与 100ms 雾更新同节拍）。
   */
  private readonly revealCache = new Map<string, {
    readonly room: object;
    readonly revision: number;
    readonly visibleSize: number;
    readonly px: number;
    readonly py: number;
    readonly ex: number;
    readonly ey: number;
    readonly value: CiningReveal;
  }>();

  constructor(ctx: FieldEnemiesContext<R>, config: FieldEnemiesConfig<R>) {
    this.ctx = ctx;
    this.options = config;
    if (config.scrutiny) {
      for (const unit of config.field?.patrols ?? []) {
        if (unit.role === config.scrutiny.config.role) this.scrutinyMs.set(unit.id, 0);
      }
    }
    this.capabilities = resolveEnemyCapabilities(config.field, config);
    this.roomRef = ctx.room;
    this.roomSignatureValue = ciningRoomSignature(ctx.room);
    this.specs = this.collectSpecs(ciningSpecsFrom(ctx.room.patrols));
    this.rememberSpecs();
    this.fallbackPoint = config.keyFallback ?? this.defaultKeyFallback();
    this.coneGraphics = ctx.scene.add.graphics().setDepth(LAYERS.markers + 20).setVisible(false);
    this.badge = ctx.scene.add.graphics().setDepth(LAYERS.effects).setVisible(false);
    this.badgeText = makeSceneText(ctx.scene, 0, 0, '10', {
      size: 26,
      color: 0x9ffbff,
      depth: LAYERS.effects + 1,
      originX: 0.5,
      originY: 0.5,
      stroke: 3,
    }).setVisible(false);
    this.attackFx = new ExploreAttackController(ctx.scene, {
      reduced: () => this.ctx.reduced,
      topReserve: () => (this.ctx.safeAreaTop?.() ?? 0) + ATTACK_BADGE_TOP_RESERVE,
    });
    this.rebuildLive();
    if (this.capabilities.keyCarrier) this.restoreKeyDrop();
    this.buildStoryGuards();
  }

  // ------------------------------------------------------------------ 只读接口（C2 / C4）

  /** 10 秒善变伪装中的身份（被冒充的巡逻 id）；不在伪装期返回 null。 */
  get disguiseId(): string | null {
    return disguiseActive(this.disguise) ? this.disguise.enemyId : null;
  }

  /**
   * 善变 HUD 的显示名：地图配置给解析器（慈宁宫查 `patrols` label，坤宁宫固定「太监」）。
   * 没有标签返回 null —— 不把内部 id（flower / key / echo:flower）显示给玩家。
   */
  get disguiseLabel(): string | null {
    if (!this.capabilities.disguise) return null;
    return this.options.disguise?.labelFor(this.disguiseId, this.disguise.kind) ?? null;
  }

  /** 当前伪装种类（坤宁宫验收读它）。 */
  get disguiseKind(): CiningEnemyKind | null {
    return disguiseActive(this.disguise) ? this.disguise.kind : null;
  }

  /** 是否处于背刺伪装期（坤宁宫场景读它）。 */
  get disguised(): boolean {
    return disguiseActive(this.disguise);
  }

  /** 铜镜身份判定：当前伪装是不是「掌花太监」这一只。 */
  get flowerIdentity(): boolean {
    if (!this.capabilities.flowerIdentity) return false;
    return disguiseIsFlower(this.disguise, CINING_FLOWER_ID);
  }

  /** 伪装剩余毫秒（HUD/验收用；不在伪装为 0）。 */
  get disguiseRemainingMs(): number {
    return disguiseActive(this.disguise) ? this.disguise.remainingMs : 0;
  }

  /** 重映能不能再开（C4 的漏窗只读它 + `startEcho()`）。 */
  get echoAvailable(): boolean {
    if (!this.capabilities.echo) return false;
    return ciningEchoAvailability({
      flowerCleared: isCiningCleared(this.ctx.state.cleared, CINING_FLOWER_ID),
      westDoorOpen: (this.ctx.state as { westDoor?: boolean }).westDoor === true,
      echoRunning: this.echo !== null,
      disguised: disguiseActive(this.disguise),
    }).available && ciningSpecById(this.specs, CINING_FLOWER_ID) !== null;
  }

  /** 当前重映为什么开不了（提示文案/验收用）。 */
  get echoBlock(): CiningEchoBlock | null {
    if (!this.capabilities.echo) return null;
    return ciningEchoAvailability({
      flowerCleared: isCiningCleared(this.ctx.state.cleared, CINING_FLOWER_ID),
      westDoorOpen: (this.ctx.state as { westDoor?: boolean }).westDoor === true,
      echoRunning: this.echo !== null,
      disguised: disguiseActive(this.disguise),
    }).reason;
  }

  /** 底部攻击键文案：没有目标/伪装/演出中返回 null。 */
  get attackLabel(): string | null {
    return this.attackLabelValue;
  }

  /** 底部攻击槽形态（邮件 uid=265）：背刺 10 秒变身 → restore；否则 attack；让路形态隐藏。 */
  get attackSlot(): AttackSlotMode {
    if (this.capabilities.yield && this.options.yield?.isActive(this.ctx.state) === true) return 'hidden';
    return attackSlotMode({ backstabDisguise: disguiseActive(this.disguise) });
  }

  /** 蒋妃形态下攻击键隐藏（不占位）。 */
  get attackHidden(): boolean {
    return this.capabilities.yield && this.options.yield?.isActive(this.ctx.state) === true;
  }

  /**
   * 跟踪（邮件 uid=292）：当前可跟踪的敌人视图列表。
   *
   * 返回 `null` = 此时整张图不提供跟踪（未就绪/出招演出/战斗交接/世界暂停/让路或伪装形态）；
   * 返回数组 = 各存活巡逻单元的只读快照（含 phase/alert/朝向/视野参数），由公共
   * `TrackingPlanner` 按「背后 120° + 4 格 + 视线 + 路径可达」筛选。
   */
  trackEnemies(): readonly TrackEnemyView[] | null {
    if (!this.alive || this.busy || this.ctx.isWorldPaused()) return null;
    if (this.yieldActive || disguiseActive(this.disguise)) return null;
    return this.live.map((entry) => ({
      id: entry.spec.id,
      position: { x: entry.unit.position.x, y: entry.unit.position.y },
      facingRad: entry.unit.facingRad,
      phase: entry.unit.phase,
      alert: entry.unit.alert,
      caught: entry.unit.caught,
      fovDeg: entry.spec.def.vision.fovDeg,
      rangeTiles: entry.spec.def.vision.rangeTiles,
    }));
  }

  /**
   * 该地图原有「看不见玩家」的状态：藏身/伪装/返场保护（graceMs）/姿态 0。
   * 跟踪目标转身后的「是否落在其视野内」必须与 `stepPatrols` 的 `canSee` 完全同口径。
   */
  get trackPlayerHidden(): boolean {
    return this.hiddenByScene
      || disguiseActive(this.disguise)
      || this.graceMs > 0
      || this.posture <= 0;
  }

  /**
   * 跟踪目标转身后玩家落在其视野内：立刻让它进入 `!` 追击态（与原 `update()` 连续累积
   * 到 CHASE_AT 的终态一致）；是否进战斗仍由原追击/近身判定自然决定。
   */
  forceDiscoverTrackTarget(id: string, player: MapPoint): boolean {
    const entry = this.liveEnemyById.get(id);
    if (!entry) return false;
    entry.unit.discoverPlayer(player);
    return true;
  }

  /** 场景同步当前跟踪目标（null = 未跟踪）：攻击锁定/结算优先这一只。 */
  setTrackTarget(id: string | null): void {
    this.trackFocusId = id;
  }

  /** 攻击反馈状态（`attack-target.ts` 同一套词）；场景若自己画徽标可直接读。 */
  get attackState(): AttackFeedbackState {
    return this.attackStateValue;
  }

  /** 当前瞄着的目标名（没有目标为 null）。 */
  get attackTargetName(): string | null {
    if (!this.canAct()) return null;
    const target = this.resolveTarget();
    if (!target) return null;
    return target.live?.spec.label ?? target.echo?.spec.label ?? null;
  }

  /**
   * 演出/战斗交接期间为真（C2 冻结世界与控制）。
   *
   * 自带超时：即使场景在 `busy` 时**不再调用 `update()`**，也不会把控制永久冻住
   * （背刺演出按 `ctx.now()` 的墙钟到点自动失效、战斗交接 1.5s 无进展自动放手）。
   * 场景仍应在 explore 每帧都调 `update(dtMs)`，让命中帧/变形真正播出来。
   */
  get busy(): boolean {
    if (this.strikeBusy && this.ctx.now() < this.strikeDeadline) return true;
    if (this.battlePending && this.ctx.now() < this.battlePendingUntil) return true;
    return false;
  }

  /** 当前瞄着的目标位置（场景画脚底锁定环用）；没有目标为 null。 */
  get attackTargetPosition(): MapPoint | null {
    if (!this.canAct()) return null;
    const target = this.resolveTarget();
    if (!target) return null;
    return target.live?.unit.position ?? target.echo?.walker.position ?? null;
  }

  /** 场景在菜单/地图/转场等硬暂停时收掉世界层锁定反馈（由公共控制器 `hide()` 统一收）。 */
  hideAttackFeedback(): void {
    this.attackFx.hide();
  }

  /** 地图级警觉度 0–100（`map/core/exposure` 同源）。 */
  get exposure(): number {
    if (this.capabilities.yield && this.options.yield?.isActive(this.ctx.state) === true) return 0;
    return this.exposureState.value;
  }

  /** DEV 预览验收：直接设置地图警觉度（只由 `__avmCining().setExposure` 后门调用，不参与正式逻辑）。 */
  setExposureForPreview(value: number): void {
    const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
    this.exposureState = { value: clamped, unseenMs: 0 };
  }

  /** DEV 预览：剩余伪装毫秒（演示临界闪烁）。 */
  setDisguiseRemainingForPreview(ms: number): boolean {
    if (!disguiseActive(this.disguise)) return false;
    const remain = Math.max(0, Math.min(600_000, Number.isFinite(ms) ? ms : 0));
    if (remain <= 0) {
      this.endDisguise(true);
      return true;
    }
    this.disguise = { enemyId: this.disguise.enemyId, kind: this.disguise.kind, remainingMs: remain };
    return true;
  }

  /** 只读：当前还活着的巡逻 id（验收/调试用）。 */
  get liveIds(): readonly string[] {
    return this.live.map((entry) => entry.spec.id);
  }

  /** 只读：重映是否正在播。 */
  get echoRunning(): boolean {
    return this.echo !== null;
  }

  /**
   * 只读：是否有存活敌人正处于起疑 / 追击 / 搜寻（引导提示在这些状态下延后，不打断节奏）。
   * 判定只读 `PatrolUnit.phase`（`patrol` / `return` 以外的三种紧张相位）。
   */
  get underWatch(): boolean {
    if (this.capabilities.yield && this.options.yield?.isActive(this.ctx.state) === true) return false;
    if (this.options.underWatchIgnoresDisguise === true && disguiseActive(this.disguise)) return false;
    return this.live.some((entry) => {
      const phase = entry.unit.phase;
      return phase === 'suspicious' || phase === 'chase' || phase === 'search';
    });
  }

  /** 是否已发出战斗请求但场景尚未接走（坤宁宫调试/验收读它）。 */
  get battlePendingNow(): boolean {
    return this.battlePending;
  }

  // ------------------------------------------------------------------ 场景输入

  /**
   * 玩家姿态（`EXPOSURE_POSTURE`）：走 1 / 潜行 0.55 / 跑 1.35。
   *
   * 躲藏与伪装由本模块自己判断（伪装期自动 0），场景不必再传。
   */
  setPosture(posture: number): void {
    const value = Number.isFinite(posture) ? posture : EXPOSURE_POSTURE.walk;
    this.posture = Math.max(0, Math.min(2, value));
  }

  /** 躲藏点/演出里玩家不该被看见。 */
  setHidden(hidden: boolean): void {
    this.hiddenByScene = hidden === true;
  }

  // ------------------------------------------------------------------ 主循环

  update(dtMs: number): void {
    if (!this.alive) return;
    const dt = Math.max(0, Math.min(200, Number.isFinite(dtMs) ? dtMs : 0));
    this.elapsedMs += dt;
    if (this.ctx.room !== this.roomRef) this.handleRoomChange();
    this.syncSharedState();
    this.syncDisguiseVisual(dt);
    this.releaseStaleBattle();
    this.updateBadge();
    this.syncYieldState();

    if (this.strikeBusy) {
      // 出招时间线由公共控制器的场景 tween 推进（冲刺/帧条/命中/收势）；
      // 这里只做墙钟兜底：场景停步导致缓动没跑完时，到点强制收势并执行结算分支。
      if (this.ctx.now() >= this.strikeDeadline) {
        this.attackFx.cancel();
        this.finishStrikeResult();
      }
      return;
    }
    if (this.battlePending) {
      this.attackFx.hide();
      this.updateCones(0);
      return;
    }
    if (this.ctx.isWorldPaused()) {
      this.attackFx.hide();
      if (this.options.visibilityWhilePaused === true) {
        // 蒋妃形态的对话/演出期间世界冻结：跪姿与漫画气泡仍要按距离开合（用户截图就是
        // 在门禁对话中看让路表现），所以让路路径照常推进，其余图仍只收敛可见性。
        if (this.yieldActive) {
          this.updateYieldActors(dt);
          this.updateGuards(dt);
        } else {
          this.updateVisibilityOnly(dt);
        }
      }
      return;
    }
    // 伪装倒计时只在世界推进段扣（菜单/地图/暂停不扣秒）。
    this.tickDisguiseState(dt);
    // 掌花太监重刷时钟同样只在世界推进段扣（到点后若还在冒充他，就等伪装结束再刷）。
    this.tickFlowerRespawn(dt);
    if (this.options.respawn?.mode === 'all') this.tickRespawns(dt);

    if (this.graceMs > 0) this.graceMs = Math.max(0, this.graceMs - dt);

    if (this.yieldActive) {
      // 普通单位原地让路；只有点名的查验者仍巡逻，不进入敌对战斗。
      this.exposureState = initialExposure();
      this.stepScrutinyPatrols(dt);
      this.updateYieldActors(dt);
      this.attackLabelValue = null;
      this.attackStateValue = 'none';
      this.attackFx.hide();
      this.updateGuards(dt);
      this.updateCones(dt);
      return;
    }

    const seen = this.stepPatrols(dt);
    this.updateEcho(dt);
    this.stepExposure(dt, seen.seenBy, seen.proximity);
    this.updateMarkers(dt);
    this.updateAttackLabel();
    this.updateCones(dt);
    this.updateGuards(dt);
  }

  /**
   * 对话 / 剧本 / 过场等冻结帧里仍推进让路表现（跪姿 + 漫画气泡敬语）。
   *
   * 坤宁宫 `ExploreScene.update()` 在 `hardPaused()` 时不会调 `updateActorModules()`，
   * 但用户截图正是「门禁对话打开、金吾卫与太监在旁边跪迎」的场景——所以场景暂停帧
   * 显式调本方法，只动表现层，不动 AI / 曝光 / 倒计时 / 存档。
   */
  updateYieldPresentation(dtMs: number): void {
    if (!this.alive || !this.yieldActive) return;
    const dt = Math.max(0, Math.min(200, Number.isFinite(dtMs) ? dtMs : 0));
    this.updateYieldActors(dt);
    this.updateGuards(dt);
  }

  /**
   * 攻击键入口。判定唯一真值 `resolveEngagement()`：
   * - 背后 + 未警觉 → 背刺变身（不进战斗、不发经验）；
   * - `?` → 战斗我方先手；`!` → 战斗按速度；正面主动 → 我方先手；
   * - 被追上（`PatrolUnit.caught`）由 `stepPatrols()` 直接发起，敌方先手。
   *
   * 映影不吃战斗：正面碰它只散场（设计：正面不触发战斗，也不给身份）。
   */
  attack(): void {
    if (!this.alive || !this.canAct()) return;
    const target = this.resolveTarget();
    if (!target) return;
    if (this.options.battle.attackStyle === 'group') {
      this.attackWithGroupPolicy(target);
      return;
    }
    if (target.echo) {
      if (target.engagement.mode !== 'stealth') {
        const grade = gradeAmbush({
          enemy: target.echo.walker.position,
          enemyFacingRad: target.echo.walker.facingRad,
          player: this.ctx.player.position,
          alert: 0,
          phase: 'patrol',
          tileSize: this.ctx.room.tileSize,
        });
        if (grade === 'back') {
          this.ctx.notify('还差半步——贴到背后再动手。');
          return;
        }
        // 正面/侧面：映影散场，不进战斗、不给身份。同样先播公共出招演出，收势后再散场。
        const echo = target.echo;
        this.playStrike(null, echo, () => this.endEcho('spotted'));
        return;
      }
      const echo = target.echo;
      this.playStrike(null, echo, () => this.finishBackstabEcho(echo));
      return;
    }
    const live = target.live;
    if (!live) return;
    const backstab = target.engagement.mode === 'stealth';
    if (backstab && !backstabEntersBattle(live.spec.kind)) {
      // 软目标（太监·幻影等）背刺直接得手：摘怪 / 直接入包 / 10 秒伪装，不进战斗。
      this.playStrike(live, null, () => this.finishBackstabLive(live));
      return;
    }
    // 普通/先手/遭遇攻击，以及金吾卫（guard）背刺进战：
    // 先播冲刺 + 刺击帧条（命中帧红闪/火花），收势后再请求进战斗。
    // 战况在出手这一刻按原位置/朝向算好（与旧同步实现逐字一致）：冲刺会把玩家挪到目标身旁，
    // 若收势后才取 `battlePoint()`，战败返场落点会被冲刺位置带偏。
    // 金吾卫背刺仍算偷袭：我方先手（party），chase 只认原追击原因。
    const request = this.options.battle.buildRequest({
      chasers: 1,
      kinds: [live.spec.kind],
      initiative: backstab ? 'party' : target.engagement.initiative,
      chase: target.engagement.reason === 'chase',
      keyHolder: live.spec.keyCarrier,
      clearedIds: [live.spec.id],
      point: this.battlePoint(),
    });
    this.playStrike(live, null, () => {
      this.requestBattle(request);
    });
  }

  /**
   * 主动「恢复」（邮件 uid=265）：与倒计时到点走同一个 `endDisguise(true)` 收尾
   * （白闪 + 音效、恢复本体贴图、销毁替身、收电子屏、重算攻击键）。
   * 幂等：不在背刺变身态返回 false，不闪不响。
   */
  restoreDisguise(): boolean {
    if (!this.alive || !disguiseActive(this.disguise)) return false;
    this.endDisguise(true);
    return true;
  }

  /**
   * 1-C 门禁对话期间让太监替身「身上微光闪烁」：由场景在对话帧逐帧调用。
   * 只驱动 `CiningDisguiseBody` 本体柔光，不允许再拿 `cameras.main.flash` 闪整屏。
   */
  setDisguiseFlicker(on: boolean, dtMs = 0): void {
    if (!this.alive || !this.disguiseBody) return;
    this.disguiseBody.setFlicker(on);
    if (on) this.disguiseBody.pulseFlicker(dtMs, this.ctx.player.position);
  }

  /** 预览/QA 直接给 10 秒太监伪装（正式流程仍由背刺或剧情触发）。 */
  beginEunuchDisguise(): boolean {
    if (!this.alive || !this.capabilities.disguise) return false;
    if (this.capabilities.yield && this.options.yield?.isActive(this.ctx.state) === true) return false;
    this.beginDisguiseIdentity('preview:eunuch', 'eunuch', null);
    return true;
  }

  /**
   * 开幕剧情赐予的 10 秒太监善变（邮件 uid=277 第 2 条）：
   * 按剧情刺杀太监后以太监形态进入自由探索。身份 id 是 `story:eunuch`（不是巡逻表里的
   * 掌花太监）——不带缺角金花标记、`flowerIdentity` 为 false，不能通过花门铜镜验身；
   * 运行时状态，不进存档。到点 / 按「恢复」走同一个 `endDisguise(true)`。
   */
  beginStoryEunuchDisguise(): boolean {
    if (!this.alive) return false;
    this.beginDisguiseIdentity(CINING_STORY_EUNUCH_ID, 'eunuch', null);
    return true;
  }

  /**
   * 地面拾取（契约优先级：机关 10 < 地面拾取 20 < 宝箱 30）。
   *
   * 常态下地面只剩**双齿铜钥**（背刺持钥者后需主动拾取）；
   * 普通战利品自 2026-12-26 邮件 uid=284 起背刺即直接入包，只有 `bag.collect()` 写盘失败时
   * 才会留一枚兜底 `loot` 标记在这里等待重试拾取（`collectLoot`）。
   * 双齿铜钥优先于普通战利品；都只在这件东西脚下 1.15 格内**且与玩家之间无遮挡**
   * （`pickCiningPickup` 带房间跑 `hasLineOfSight`，隔墙/隔墙角拿不到）才给动作。
   */
  pickup(): FieldEnemyAction | null {
    if (!this.alive || this.busy) return null;
    if (!this.capabilities.keyCarrier) return null;
    const candidates: { kind: 'key' | 'loot'; at: MapPoint; ref: GroundMarker }[] = [];
    for (const marker of this.markers) {
      candidates.push({ kind: marker.kind, at: marker.at, ref: marker });
    }
    if (candidates.length === 0) return null;
    const pick = pickCiningPickup(
      candidates,
      this.ctx.player.position,
      this.ctx.room.tileSize,
      CINING_PICKUP_TILES,
      this.ctx.room,
    );
    if (!pick) return null;
    const marker = pick.ref;
    if (pick.kind === 'key') {
      return {
        label: '拾取双齿铜钥',
        at: marker.at,
        priority: 20,
        run: () => this.collectKey(marker),
      };
    }
    return {
      label: '拾取掉落',
      at: marker.at,
      priority: 20,
      run: () => this.collectLoot(marker),
    };
  }

  /**
   * 重映（C4 漏窗交互触发）。
   *
   * 可用条件与非可用原因都走 `ciningEchoAvailability()`；这里只负责生成映影、
   * 播它走一圈。没有新敌人、没有经验、没有掉落、不写 `state.cleared`。
   */
  startEcho(): void {
    if (!this.alive || !this.capabilities.echo || this.echo !== null) return;
    const flower = ciningSpecById(this.specs, CINING_FLOWER_ID);
    if (!flower) {
      this.ctx.notify('漏窗里没有可映出的人影。');
      return;
    }
    const availability = ciningEchoAvailability({
      flowerCleared: isCiningCleared(this.ctx.state.cleared, CINING_FLOWER_ID),
      westDoorOpen: (this.ctx.state as { westDoor?: boolean }).westDoor === true,
      echoRunning: false,
      disguised: disguiseActive(this.disguise),
    });
    if (!availability.available) {
      this.ctx.notify(echoBlockText(availability.reason));
      return;
    }
    if (this.elapsedMs - this.lastEchoEndAt < CINING_ECHO_COOLDOWN_MS) return;
    const walker = new CiningEchoWalker(this.ctx.room, flower.def, { foot: CINING_ENEMY_FOOT });
    const spec = ciningEchoSpec(flower);
    const actor = new CiningEnemyActor(this.ctx.scene, this.ctx.room, spec, walker, {
      reduced: this.ctx.reduced,
      ghost: true,
    });
    this.echo = { spec, walker, actor, elapsedMs: 0 };
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.transform, { volume: 0.22, rate: 0.85 });
    this.ctx.notify('漏窗里，他又走了一遍。');
  }

  /**
   * 战斗/驱逐返回后的复位（场景在返场落点后调用一次）。
   *
   * 清掉「在等战斗」的闩、把没被清掉的巡逻复位、给一段不涨警觉的宽限。
   * `state.cleared` 不在这里改：它已经是唯一真值，`syncSharedState()` 会按它收敛。
   */
  resumeAfterReturn(graceMs = CINING_EXPOSURE_GRACE_MS): void {
    this.battlePending = false;
    this.strikeBusy = false;
    this.strikeDeadline = 0;
    this.strikeResult = null;
    this.attackFx.cancel();
    this.graceMs = Math.max(this.graceMs, Math.max(0, graceMs));
    for (const entry of this.live) entry.unit.reset();
    this.syncSharedState();
    this.restoreKeyDrop();
  }

  /** 曝光满格被送回入口后调用：警觉清零、怪复位、宽限重给。 */
  resumeAfterExpel(): void {
    this.exposureState = initialExposure();
    this.graceMs = CINING_EXPOSURE_GRACE_MS;
    for (const entry of this.live) entry.unit.reset();
  }

  /**
   * DEV 预览 `forceState(partial)` 后重建场上单位（读 state.cleared 与 current specs）。
   */
  resyncFromState(): void {
    if (!this.alive) return;
    this.rebuildLive();
    this.syncYieldState();
  }

  /**
   * 取走一次性事件（场景每帧 `update()` 之后调用）。
   *
   * `expel` = 曝光满格，场景负责黑幕/送回入口并调 `resumeAfterExpel()`；
   * `battle` = 需要切战斗（其实 `attack()` / 被追上时已经调过 `ctx.battle()`，
   * 这里只是给不想用回调的调用方一份记录）。
   */
  takeEvents(): FieldEnemyEvent<R>[] {
    if (this.events.length === 0) return [];
    return this.events.splice(0, this.events.length);
  }

  destroy(): void {
    if (!this.alive) return;
    this.alive = false;
    for (const entry of this.live) {
      entry.actor.destroy();
    }
    this.live = [];
    this.liveEnemyById.clear();
    for (const guard of this.guards) {
      guard.actor.destroy();
    }
    this.guards.length = 0;
    this.disposeAllYieldFx();
    this.echo?.actor.destroy();
    this.echo = null;
    this.strikeBusy = false;
    this.strikeDeadline = 0;
    this.strikeResult = null;
    this.endDisguise(false);
    this.attackFx.destroy();
    for (const marker of [...this.markers]) this.destroyMarker(marker);
    this.coneGraphics.destroy();
    this.badge.destroy();
    this.badgeText.destroy();
  }

  /** `__avmCining()` / `__AVM__.kunning` 的调试快照（只读，不参与判定）。 */
  debug(): unknown {
    const cleared = this.ctx.state.cleared;
    const respawnMs = this.ctx.state.respawnMs ?? {};
    const liveEntries = this.live.map((entry) => ({
      id: entry.spec.id,
      kind: entry.spec.kind,
      role: entry.spec.role,
      label: entry.spec.label,
      phase: entry.unit.phase,
      alert: Number(entry.unit.alert.toFixed(3)),
      facing: Math.round(entry.unit.facingRad * 1000) / 1000,
      position: { x: Math.round(entry.unit.position.x), y: Math.round(entry.unit.position.y) },
      reveal: entry.actor.reveal,
      cleared: false,
      respawnMs: -1,
      yielding: this.yieldActive && !this.scrutinyMs.has(entry.spec.id),
      scrutinyMs: this.scrutinyMs.get(entry.spec.id),
      frame: entry.actor.spriteFrame,
      texture: entry.actor.textureKey,
      kneeling: entry.actor.isKneeling,
      kneelFacing: entry.actor.kneelFacing,
      bubble: this.yieldFxDebug(`live:${entry.spec.id}`),
    }));
    const clearedEntries = this.options.respawn?.mode === 'all'
      ? cleared
        .filter((id) => !this.liveEnemyById.has(id))
        .map((id) => {
          const spec = this.specById.get(id);
          return {
            id,
            kind: spec?.kind ?? 'eunuch',
            label: spec?.label ?? CINING_ROLE_LABELS.patrol,
            phase: 'cleared' as const,
            alert: 0,
            facing: 0,
            position: spec
              ? tileCenter(this.ctx.room, spec.def.path[0]?.[0] ?? 0, spec.def.path[0]?.[1] ?? 0)
              : { x: 0, y: 0 },
            reveal: 'hidden',
            cleared: true,
            respawnMs: Math.round(respawnMs[id] ?? 0),
            yielding: false,
            texture: null,
            kneeling: false,
            bubble: null,
          };
        })
      : [];
    return {
      exposure: Math.round(this.exposure),
      exposureRaw: Math.round(this.exposureState.value),
      graceMs: Math.round(this.graceMs),
      busy: this.busy,
      disguiseId: this.disguiseId,
      disguiseLabel: this.disguiseLabel,
      disguiseKind: this.disguiseKind,
      disguiseActive: disguiseActive(this.disguise),
      flowerIdentity: this.flowerIdentity,
      disguiseRemainingMs: Math.round(this.disguiseRemainingMs),
      attackLabel: this.attackLabel,
      attackState: this.attackState,
      attackSlot: this.attackSlot,
      attackHidden: this.attackHidden,
      /** 公共控制器的锁定反馈 / 出招快照（验收用；不参与判定）。 */
      attackFx: this.attackFx.snapshot,
      echoAvailable: this.echoAvailable,
      echoBlock: this.echoBlock,
      echoRunning: this.echo !== null,
      flowerRespawnMs: this.ctx.state.flowerRespawnMs,
      flowerAlive: this.live.some((entry) => entry.spec.id === CINING_FLOWER_ID),
      jiangfeiYield: this.yieldActive,
      jiangfeiForm: this.ctx.state.jiangfeiForm === true,
      yieldReaction: {
        nearTiles: YIELD_REACTION.nearTiles,
        farTiles: YIELD_REACTION.farTiles,
        fadeMs: YIELD_REACTION.fadeMs,
      },
      expelled: this.expelledCount,
      cleared: [...cleared],
      respawnMs: { ...respawnMs },
      keyDrop: this.ctx.state.keyDrop ?? null,
      hasKey: this.ctx.state.hasKey === true,
      markers: this.markers.map((marker) => ({ id: marker.id, kind: marker.kind, at: marker.at })),
      enemies: [...liveEntries, ...clearedEntries],
      guards: this.guards.map((guard) => ({
        id: guard.def.id,
        kind: guard.def.kind,
        label: guard.def.label,
        position: guard.position,
        yielding: this.yieldActive,
        texture: guard.actor.textureKey,
        kneeling: guard.actor.isKneeling,
        kneelFacing: guard.actor.kneelFacing,
        bubble: this.yieldFxDebug(`guard:${guard.def.id}`),
      })),
    };
  }

  // ------------------------------------------------------------------ 场上构建 / 状态收敛

  private rebuildLive(): void {
    for (const entry of this.live) {
      entry.actor.destroy();
      this.disposeYieldFx(`live:${entry.spec.id}`);
    }
    this.live = [];
    this.liveEnemyById.clear();
    const cleared = this.ctx.state.cleared;
    for (const spec of this.specs) {
      if (isCiningCleared(cleared, spec.id)) continue;
      const unit = new PatrolUnit(this.ctx.room, spec.def, CINING_ENEMY_FOOT);
      const actor = new CiningEnemyActor(this.ctx.scene, this.ctx.room, spec, unit, {
        reduced: this.ctx.reduced,
      });
      const entry: LiveEnemy = { spec, unit, actor };
      this.live.push(entry);
      this.liveEnemyById.set(spec.id, entry);
    }
  }

  private addLive(spec: CiningEnemySpec): LiveEnemy {
    const { unit, actor } = spawnEnemyBody(this.ctx.scene, this.ctx.room, spec, this.ctx.reduced);
    const entry: LiveEnemy = { spec, unit, actor };
    this.live.push(entry);
    this.liveEnemyById.set(spec.id, entry);
    return entry;
  }

  /**
   * 场景可能因为任何 `changed()`（开箱/拾钥匙/开门）都替换 `ctx.room` 对象：
   * 只有**几何/巡逻数据真的变了**（开门、升桥这类通行变化）才处理，单纯换个同内容引用什么都不做。
   *
   * **动态换房不重建场上单位（P1 复核）**：`ciningRoom(state)` 只改 ascii 通行格，巡逻 `path`
   * 的格中心一个都没变 —— 对定义未变的每个 `PatrolUnit` 只调 `rebindRoom(next)`（换内部 room 引用，
   * 位置 / 阶段 / 警觉 / 朝向 / 追击目标全部保留），正在追你的怪不会因为开一扇门被「洗掉」。
   * 只有定义变了 / 被移除 / 新出现 / 已清除的 id 才增删单位，且旧演员一律销毁（不悬挂）。
   * 映影走位器同样 `rebindRoom(next)`（保留当前位置/朝向/进度，演员不孤儿、不幽灵）。
   * 正在演出/战斗交接时延后到空闲再处理（strike 目标引用不能被换掉）。
   */
  private handleRoomChange(): void {
    const next = this.ctx.room;
    if (this.options.reconcileRoomChange !== true) {
      this.roomRef = next;
      for (const entry of this.live) entry.unit.rebindRoom(next);
      return;
    }
    const signature = ciningRoomSignature(next);
    if (signature === this.roomSignatureValue) {
      this.roomRef = next;
      return;
    }
    if (this.strikeBusy || this.battlePending) return;
    this.roomRef = next;
    this.roomSignatureValue = signature;
    const freshSpecs = ciningSpecsFrom(next.patrols);
    this.specs = this.collectSpecs(freshSpecs);
    this.rememberSpecs();
    this.echo?.walker.rebindRoom(next);
    // 阵容归约吃**新房间实际的巡逻表**（freshSpecs）：被移出地图的巡逻要移除，
    // 而 `this.specs` 缓存只用于重映 / 钥匙回退点查找（旧的掌花/持钥定义仍可用）。
    this.reconcileLive(next, freshSpecs);
    this.restoreKeyDrop();
  }

  /**
   * 换房后的阵容收敛（纯计划由 `planCiningRoomReconcile()` 给出，可单测）：
   * - `keep`：`unit.rebindRoom(room)`，保留同一 `LiveEnemy`（同一个 unit + 同一个 actor，不重建、不闪回）；
   * - `remove`：演员淡出后销毁（与清怪同款收尾）；
   * - `rebuild`：旧演员立即销毁（定义已变，不能留双影），随后按 `add` 新建；
   * - `add`：新建 `PatrolUnit` + `CiningEnemyActor`；
   * - `provoked`：只保留仍被 `keep` 的 id（被移除/被清/被重建的 id 放掉）。
   */
  private reconcileLive(
    room: FieldEnemiesContext<R>['room'],
    nextSpecs: readonly CiningEnemySpec[],
  ): void {
    const plan = planCiningRoomReconcile(
      this.live,
      nextSpecs,
      this.ctx.state.cleared,
      this.provoked,
    );
    const keptById = new Map<string, LiveEnemy>();
    for (const { entry, spec } of plan.keep) {
      entry.unit.rebindRoom(room);
      keptById.set(spec.id, { spec, unit: entry.unit, actor: entry.actor });
    }
    const removedIds = new Set(plan.remove);
    for (const entry of this.live) {
      if (keptById.has(entry.spec.id)) continue;
      if (removedIds.has(entry.spec.id)) {
        // 被移除/被清：与清怪同款淡出收尾，随后真正 destroy（不留悬挂演员）。
        entry.actor.dissolve(this.ctx.reduced ? 60 : 200);
        const actor = entry.actor;
        this.ctx.scene.time.delayedCall(this.ctx.reduced ? 80 : 240, () => {
          if (this.alive) actor.destroy();
        });
      } else {
        // 定义已变要重建：旧演员立即销毁，避免旧贴图/旧名字留成幽灵。
        entry.actor.destroy();
      }
    }
    const order = new Map(this.specs.map((spec, index) => [spec.id, index]));
    const nextLive: LiveEnemy[] = [...keptById.values()];
    for (const spec of plan.add) {
      const unit = new PatrolUnit(room, spec.def, CINING_ENEMY_FOOT);
      const actor = new CiningEnemyActor(this.ctx.scene, room, spec, unit, {
        reduced: this.ctx.reduced,
      });
      nextLive.push({ spec, unit, actor });
    }
    nextLive.sort((a, b) => (order.get(a.spec.id) ?? Number.MAX_SAFE_INTEGER)
      - (order.get(b.spec.id) ?? Number.MAX_SAFE_INTEGER));
    this.live = nextLive;
    this.liveEnemyById.clear();
    for (const entry of nextLive) this.liveEnemyById.set(entry.spec.id, entry);
    const keepProvoked = new Set(plan.provokedKeep);
    for (const id of [...this.provoked]) if (!keepProvoked.has(id)) this.provoked.delete(id);
  }

  /** 巡逻规格只增不减：即使 C1 的 `ciningRoom()` 把已清怪从 patrols 里过滤掉，
   *  掌花太监/持钥者的定义也还留着（重映、钥匙回退点都靠它）。 */
  private collectSpecs(next: readonly CiningEnemySpec[]): CiningEnemySpec[] {
    for (const spec of next) {
      if (!this.specCache.has(spec.id)) this.specCache.set(spec.id, spec);
    }
    return [...this.specCache.values()];
  }

  private rememberSpecs(): void {
    for (const spec of this.specs) {
      if (!this.specById.has(spec.id)) this.specById.set(spec.id, spec);
    }
  }

  /**
   * `state` 是唯一真值：战斗胜利（场景累加 `cleared`）、读档、钥匙被登记，
   * 都在这里收敛到场上表现。场景不需要额外通知本模块。
   */
  private syncSharedState(): void {
    const cleared = this.ctx.state.cleared;
    // 掌花太监的重刷时钟：已清除但没时钟（背刺首帧/战斗返场/旧档）从 30 秒起算；在场则回到 -1。
    if (this.capabilities.flowerIdentity) {
      const clock = ensureFlowerRespawnClock(
        isCiningCleared(cleared, CINING_FLOWER_ID),
        this.ctx.state.flowerRespawnMs,
      );
      if (clock !== this.ctx.state.flowerRespawnMs) {
        this.ctx.state.flowerRespawnMs = clock;
        this.ctx.changed();
      }
    }
    let removed = false;
    // 常态没有已清除的敌人：先 some 判断，避免每帧展开数组。
    if (this.live.some((entry) => isCiningCleared(cleared, entry.spec.id))) {
      for (const entry of [...this.live]) {
        if (!isCiningCleared(cleared, entry.spec.id)) continue;
        removed = true;
        this.live = this.live.filter((candidate) => candidate !== entry);
        this.liveEnemyById.delete(entry.spec.id);
        entry.actor.dissolve(this.ctx.reduced ? 60 : 200);
        this.disposeYieldFx(`live:${entry.spec.id}`);
        const actor = entry.actor;
        this.ctx.scene.time.delayedCall(this.ctx.reduced ? 80 : 240, () => {
          if (this.alive) actor.destroy();
        });
      }
    }
    if (removed) this.updateAttackLabel();
    if (!this.capabilities.keyCarrier) return;
    // 钥匙：已登记就不再留地面物；掉落点被改（读档/换图）就重建在地面。
    if (this.ctx.state.hasKey) {
      this.keyDropCache = null;
      for (let marker = this.markers.find((entry) => entry.kind === 'key');
        marker;
        marker = this.markers.find((entry) => entry.kind === 'key')) {
        this.destroyMarker(marker);
      }
      if (this.ctx.state.keyDrop !== null) {
        this.ctx.state.keyDrop = null;
        this.ctx.changed();
      }
      return;
    }
    if (this.ctx.state.keyDrop !== null) {
      const position = this.keyDropPosition(this.ctx.state.keyDrop);
      if (!samePoint(position, this.ctx.state.keyDrop)) {
        this.ctx.state.keyDrop = position;
        if (!this.keyDropRepaired) {
          this.keyDropRepaired = true;
          this.ctx.changed();
        }
      }
      this.ensureKeyMarker(position);
      return;
    }
    // 一次性内存补偿（C5 复核整改，与 `sanitizeCiningSnapshot()` 同点）：已清持钥者但没人持有、
    // 落点也丢了（读档/坏档/旧档）→ 在东院固定可达点补一份地面铜钥并落盘一次。
    // 用独立闩只触发一次；`ciningKeyDropPoint` 会再校验「真实可站 + 与固定点连通」。
    if (!this.keyDropCompensated && isCiningCleared(cleared, CINING_KEY_ID)) {
      this.keyDropCompensated = true;
      const plan = ciningKeyDropPoint(this.ctx.room, this.fallbackPoint, this.fallbackPoint);
      this.ctx.state.keyDrop = plan.position;
      this.ensureKeyMarker(plan.position);
      this.ctx.changed();
      return;
    }
    for (let marker = this.markers.find((entry) => entry.kind === 'key');
      marker;
      marker = this.markers.find((entry) => entry.kind === 'key')) {
      this.destroyMarker(marker);
    }
  }

  /**
   * 取地面铜钥的合法落点（带缓存）。key 相同且房间引用未变时不重跑连通区 BFS；
   * 房间几何变化会换 `ctx.room` 引用，自动失效；落点被外部读档改写会换坐标，也失效。
   */
  private keyDropPosition(at: MapPoint): MapPoint {
    const room = this.ctx.room;
    const cache = this.keyDropCache;
    if (cache && cache.room === room
      && ((cache.at.x === at.x && cache.at.y === at.y)
        || (cache.position.x === at.x && cache.position.y === at.y))) {
      return cache.position;
    }
    const plan = ciningKeyDropPoint(room, at, this.fallbackPoint);
    this.keyDropCache = {
      room,
      at: { x: at.x, y: at.y },
      position: plan.position,
    };
    return plan.position;
  }

  private restoreKeyDrop(): void {
    if (!this.capabilities.keyCarrier) return;
    if (this.ctx.state.hasKey || this.ctx.state.keyDrop === null) return;
    const plan = ciningKeyDropPoint(this.ctx.room, this.ctx.state.keyDrop, this.fallbackPoint);
    this.keyDropCache = {
      room: this.ctx.room,
      at: { x: this.ctx.state.keyDrop.x, y: this.ctx.state.keyDrop.y },
      position: plan.position,
    };
    this.ensureKeyMarker(plan.position);
  }

  // ------------------------------------------------------------------ 掌花太监 30 秒重刷

  /**
   * 每帧（世界推进段）推进重刷时钟；到点且没在冒充「掌花太监」时把本体刷回场上。
   * 只在 `update()` 过了 `isWorldPaused()` 闸门后调用：菜单/地图/暂停/对话/出招/战斗交接都不扣秒。
   */
  private tickFlowerRespawn(dt: number): void {
    if (!this.capabilities.flowerIdentity) return;
    const cleared = isCiningCleared(this.ctx.state.cleared, CINING_FLOWER_ID);
    if (!cleared) return;
    const remaining = tickFlowerRespawn(true, this.ctx.state.flowerRespawnMs, dt);
    if (remaining !== this.ctx.state.flowerRespawnMs) this.ctx.state.flowerRespawnMs = remaining;
    if (!isFlowerRespawnReady(true, remaining, this.flowerIdentity)) return;
    this.respawnFlower();
  }

  /**
   * 掌花太监到点重刷：收掉还挂着的映影 → 清掉 `cleared` 里的 flower → 按原巡逻定义重建一只。
   * 经验/掉落不补发；下一次再背刺/战胜他仍照常结算；花门已开也照常回场（世界状态不回流）。
   */
  private respawnFlower(): void {
    const spec = ciningSpecById(this.specs, CINING_FLOWER_ID);
    if (!spec) return;
    // 映影不是本体：到点先让它散场，避免屏幕上同时出现两个「掌花太监」。
    if (this.echo) this.clearEcho(false);
    this.ctx.state.cleared = this.ctx.state.cleared.filter((id) => id !== CINING_FLOWER_ID);
    this.ctx.state.flowerRespawnMs = CINING_FLOWER_PRESENT_MS;
    this.provoked.delete(CINING_FLOWER_ID);
    if (!this.live.some((entry) => entry.spec.id === CINING_FLOWER_ID)) {
      const unit = new PatrolUnit(this.ctx.room, spec.def, CINING_ENEMY_FOOT);
      const actor = new CiningEnemyActor(this.ctx.scene, this.ctx.room, spec, unit, {
        reduced: this.ctx.reduced,
      });
      const entry: LiveEnemy = { spec, unit, actor };
      this.live.push(entry);
      this.liveEnemyById.set(spec.id, entry);
      this.sortLive();
      this.playRespawnRing(unit.position);
    }
    this.updateAttackLabel();
    this.ctx.changed();
    this.ctx.notify(CINING_FLOWER_RESPAWN_NOTICE);
  }

  /** 阵容顺序与副本规格表一致（flower 在第二位），不在列表尾追加。 */
  private sortLive(): void {
    const order = new Map(this.specs.map((spec, index) => [spec.id, index]));
    this.live.sort((a, b) => (order.get(a.spec.id) ?? Number.MAX_SAFE_INTEGER)
      - (order.get(b.spec.id) ?? Number.MAX_SAFE_INTEGER));
  }

  /** 重刷登场的一圈淡金扩散环（纯表现，不写盘、不参与判定）。 */
  private playRespawnRing(at: MapPoint): void {
    const scene = this.ctx.scene;
    if (this.options.respawn?.mode === 'all') {
      const ring = scene.add.graphics().setDepth(LAYERS.effects);
      ring.lineStyle(4, 0xf0d79a, 0.9);
      ring.strokeCircle(at.x, at.y, 18);
      scene.tweens.add({
        targets: ring,
        alpha: 0,
        duration: this.ctx.reduced ? 120 : 520,
        onComplete: () => ring.destroy(),
      });
      return;
    }
    const ring = scene.add.graphics().setDepth(LAYERS.markers + 21);
    ring.lineStyle(4, 0xf0d79a, 0.9);
    ring.strokeCircle(0, 0, 26);
    ring.setPosition(at.x, at.y - 46);
    scene.tweens.add({
      targets: ring,
      scaleX: 1.9,
      scaleY: 1.9,
      alpha: 0,
      duration: this.ctx.reduced ? 120 : 420,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  private defaultKeyFallback(): MapPoint {
    const key = ciningSpecById(this.specs, CINING_KEY_ID);
    const first = key?.def.path[0];
    if (first) return tileCenter(this.ctx.room, first[0], first[1]);
    return { x: this.ctx.room.origin.x, y: this.ctx.room.origin.y };
  }

  // ------------------------------------------------------------------ 清怪重刷（全巡逻 30 秒）

  private tickRespawns(dt: number): void {
    if (dt <= 0) return;
    const clearedBefore = this.ctx.state.cleared.length;
    if (clearedBefore === 0) return;
    const tick = this.tickRespawnsPure(dt);
    if (tick.length > 0) {
      for (const id of tick) {
        const spec = this.specById.get(id);
        if (!spec) continue;
        const existing = this.liveEnemyById.get(id);
        if (existing) continue;
        const entry = this.addLive(spec);
        this.ctx.notify(this.options.respawn?.mode === 'all' ? this.options.respawn.notice : '');
        this.playRespawnRing(entry.unit.position);
      }
      this.ctx.changed();
      this.respawnCommitAt = this.elapsedMs + RESPAWN_COMMIT_MS;
    } else if (this.ctx.state.cleared.length > 0 && this.elapsedMs >= this.respawnCommitAt) {
      this.respawnCommitAt = this.elapsedMs + RESPAWN_COMMIT_MS;
      this.ctx.changed();
    } else if (this.ctx.state.cleared.length === 0 && clearedBefore > 0) {
      this.ctx.changed();
    }
  }

  private tickRespawnsPure(dt: number): string[] {
    if (this.options.respawn?.mode !== 'all') return [];
    return [...this.options.respawn.tick(this.ctx.state, dt)];
  }

  // ------------------------------------------------------------------ 巡逻 AI / 视锥

  /**
   * 巡逻/守卫推进 + 看见判定。
   *
   * 与御膳房同一套：`isAngleInCone` + `hasLineOfSight()` 判「真的看见」，
   * `PatrolUnit` 自己积警戒；伪装期姿态 0（看不见你）。
   * 被追上的那一下 → 直接发起「敌方先手」的战斗。
   */
  private stepPatrols(dt: number): { seenBy: number; proximity: number } {
    const player = this.ctx.player.position;
    const disguiseOn = disguiseActive(this.disguise);
    const posture = this.hiddenByScene || disguiseOn ? 0 : this.posture;
    const canSee = posture > 0 && this.graceMs <= 0;
    let seenBy = 0;
    let proximity = 0;
    let caughtBy: LiveEnemy | null = null;

    for (const entry of this.live) {
      const distance = Math.hypot(
        player.x - entry.unit.position.x,
        player.y - entry.unit.position.y,
      );
      const range = entry.spec.def.vision.rangeTiles * this.ctx.room.tileSize;
      const inCone = distance <= range && isAngleInCone(
        angleOf(player.x - entry.unit.position.x, player.y - entry.unit.position.y),
        entry.unit.facingRad,
        entry.spec.def.vision.fovDeg,
      );
      const visible = canSee && inCone &&
        hasLineOfSight(this.ctx.room, entry.unit.position, player);
      entry.unit.update({
        player,
        playerVisible: visible,
        playerPosture: posture,
        dtMs: dt,
      });
      entry.actor.sync();
      entry.actor.setReveal(this.revealFor(entry.spec.id, entry.unit.position));
      entry.actor.syncAlertBubble(entry.actor.reveal !== 'hidden');
      entry.actor.updateVisibility(dt);
      entry.actor.updateAnimation(dt);
      if (visible) {
        seenBy += 1;
        proximity = Math.max(proximity, Math.max(0, Math.min(1, 1 - distance / Math.max(1, range))));
      }
      if (entry.unit.phase === 'chase') this.callForHelp(entry);
      if (entry.unit.caught && caughtBy === null) caughtBy = entry;
    }

    if (caughtBy) this.startCatchBattle(caughtBy);
    return { seenBy, proximity };
  }

  private updateVisibilityOnly(dt: number): void {
    for (const entry of this.live) {
      entry.actor.setReveal(this.revealFor(entry.spec.id, entry.unit.position));
      entry.actor.updateVisibility(dt);
    }
    for (let i = 0; i < this.guards.length; i += 1) {
      const guard = this.guards[i]!;
      guard.actor.setReveal(this.revealFor(`guard:${i}`, guard.position));
      guard.actor.updateVisibility(dt);
    }
  }

  /** 一只怪喊人：7.5 格内同伴（不判视线），同一只只喊一次（回到巡逻后可再喊）。 */
  private callForHelp(caller: LiveEnemy): void {
    if (caller.unit.phase !== 'chase') {
      this.provoked.delete(caller.spec.id);
      return;
    }
    if (this.provoked.has(caller.spec.id)) return;
    this.provoked.add(caller.spec.id);
    const player = this.ctx.player.position;
    const targets = findAlarmTargets(
      this.live.map((entry) => ({ id: entry.spec.id, position: entry.unit.position })),
      caller.spec.id,
      caller.unit.position,
    );
    for (const id of targets) {
      const other = this.liveEnemyById.get(id);
      if (!other || other.unit.phase === 'chase' || other.unit.caught) continue;
      other.unit.provoke(player);
      this.provoked.add(id);
    }
  }

  /** 被追到 = 被动进战斗，敌方全体先手（与御膳房同一口径）。 */
  private startCatchBattle(caught: LiveEnemy): void {
    if (this.battlePending || this.strikeBusy || !this.alive) return;
    const chasers = this.live
      .filter((entry) => entry.unit.phase === 'chase')
      .sort((a, b) => (a === caught ? -1 : b === caught ? 1 : 0));
    const ids = chasers.map((entry) => entry.spec.id);
    if (ids.length === 0) ids.push(caught.spec.id);
    this.requestBattle(this.options.battle.buildRequest({
      chasers: Math.max(1, chasers.length || 1),
      kinds: chasers.length > 0
        ? chasers.map((entry) => entry.spec.kind)
        : [caught.spec.kind],
      initiative: 'enemy',
      chase: true,
      keyHolder: ids.includes(CINING_KEY_ID),
      clearedIds: ids,
      point: this.battlePoint(),
    }));
  }

  private requestBattle(request: R): boolean {
    if (this.battlePending) return false;
    // 先交请求再置 busy：C2 的 `ctx.battle()` 在途期间若读 `enemies.busy`，不能把自己挡在门外。
    const ok = this.ctx.battle(request);
    if (!ok) {
      this.ctx.notify('现在还不能进入战斗。');
      return false;
    }
    this.battlePending = true;
    this.battlePendingUntil = this.ctx.now() + BATTLE_HANDOFF_STALE_MS;
    this.events.push({ type: 'battle', request });
    this.updateAttackLabel();
    return true;
  }

  /** 场景如果在忙（菜单/转场）没接走战斗请求，别把模块永久卡在 busy。 */
  private releaseStaleBattle(): void {
    if (!this.battlePending) return;
    if (this.ctx.now() < this.battlePendingUntil) return;
    this.battlePending = false;
  }

  private battlePoint(): { x: number; y: number; heading: number } {
    const position = this.ctx.player.position;
    return {
      x: position.x,
      y: position.y,
      heading: facingToRadians(this.ctx.player.facing),
    };
  }

  /** 它在当前帧该怎么被画（非可视不得露怪的唯一判定）。 */
  private revealFor(key: string, position: MapPoint, silhouetteTiles?: number): CiningReveal {
    const ctx = this.ctx;
    const player = ctx.player.position;
    const revision = ctx.visionRevision;
    if (revision !== undefined) {
      const hit = this.revealCache.get(key);
      if (hit
        && hit.room === ctx.room
        && hit.revision === revision
        && hit.visibleSize === ctx.visible.size
        && Math.abs(hit.px - player.x) < 10
        && Math.abs(hit.py - player.y) < 10
        && Math.abs(hit.ex - position.x) < 4
        && Math.abs(hit.ey - position.y) < 4) {
        return hit.value;
      }
    }
    const tile = worldToTile(ctx.room, position);
    const nowVisible = tile !== null && ctx.visible.has(tileKey(tile.col, tile.row));
    const distanceTiles = Math.hypot(
      position.x - player.x,
      position.y - player.y,
    ) / Math.max(1, ctx.room.tileSize);
    const value = ciningReveal({
      inVisibleTile: nowVisible,
      lineOfSight: hasLineOfSight(ctx.room, player, position),
      distanceTiles,
      silhouetteTiles,
    });
    if (revision !== undefined) {
      this.revealCache.set(key, {
        room: ctx.room,
        revision,
        visibleSize: ctx.visible.size,
        px: player.x,
        py: player.y,
        ex: position.x,
        ey: position.y,
        value,
      });
    }
    return value;
  }

  /** 地面标记的可读度：视野内 1，走过且近处有视线 0.45，其余 0。 */
  private markerAlpha(at: MapPoint): number {
    const tile = worldToTile(this.ctx.room, at);
    if (tile && this.ctx.visible.has(tileKey(tile.col, tile.row))) return 1;
    const distanceTiles = Math.hypot(
      at.x - this.ctx.player.position.x,
      at.y - this.ctx.player.position.y,
    ) / Math.max(1, this.ctx.room.tileSize);
    if (distanceTiles > MARKER_READ_TILES) return 0;
    if (!hasLineOfSight(this.ctx.room, this.ctx.player.position, at)) return 0;
    return 0.45;
  }

  // ------------------------------------------------------------------ 曝光 / 驱逐

  private stepExposure(dt: number, seenBy: number, proximity: number): void {
    const posture = this.hiddenByScene || disguiseActive(this.disguise)
      ? EXPOSURE_POSTURE.hidden
      : this.posture;
    this.exposureState = stepExposure(this.exposureState, {
      seenBy: this.graceMs > 0 ? 0 : seenBy,
      proximity,
      posture,
      dtMs: dt,
    });
    if (isExposureFull(this.exposureState)) this.expel();
  }

  /**
   * 曝光满格：送回本次进入点（不是失败卡、也不进战斗）。
   *
   * 场景负责黑幕/短提示/落点与提示文案（`onExpel`）；这里只复位自己的怪与警觉。
   * 不再在模块里另发一条落点文案（场景按「本次进入点」给准确提示）。
   */
  private expel(): void {
    if (this.ctx.isWorldPaused() || this.busy) return;
    this.expelledCount += 1;
    this.exposureState = initialExposure();
    this.graceMs = CINING_EXPOSURE_GRACE_MS;
    for (const entry of this.live) entry.unit.reset();
    this.clearEcho(false);
    this.events.push({ type: 'expel' });
    this.options.onExpel?.();
  }

  // ------------------------------------------------------------------ 攻击 / 背刺

  private canAct(): boolean {
    if (!this.alive || this.busy || this.ctx.isWorldPaused()) return false;
    if (this.capabilities.yield && this.options.yield?.isActive(this.ctx.state) === true) return false;
    if (disguiseActive(this.disguise)) return false;
    // 出招演出/收势还没完成时不放行攻击：下一帧 update 会补完（或墙钟兜底收势）。
    if (this.strikeBusy) return false;
    return true;
  }

  private findLiveTarget(): LiveEnemy | null {
    const player = this.ctx.player.position;
    const limit = ATTACK_RANGE_TILES * this.ctx.room.tileSize;
    let best: LiveEnemy | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const entry of this.live) {
      const distance = Math.hypot(
        entry.unit.position.x - player.x,
        entry.unit.position.y - player.y,
      );
      if (distance > limit || distance >= bestDistance) continue;
      if (this.options.skipHiddenTargets === true && entry.actor.reveal === 'hidden') continue;
      best = entry;
      bestDistance = distance;
    }
    return best;
  }

  private findEchoTarget(): EchoRuntime | null {
    if (!this.echo) return null;
    const player = this.ctx.player.position;
    const limit = ATTACK_RANGE_TILES * this.ctx.room.tileSize;
    const distance = Math.hypot(
      this.echo.walker.position.x - player.x,
      this.echo.walker.position.y - player.y,
    );
    return distance <= limit ? this.echo : null;
  }

  /**
   * 当前攻击目标（真实巡逻或映影），并给出 `resolveEngagement()` 的结算。
   * 跟踪中（已同步的 `trackFocusId`）优先锁定跟踪目标——它必须仍在
   * `ATTACK_RANGE_TILES` 内；不在范围内才回落到原来的「最近目标」选择。
   */
  private resolveTarget(): AttackTarget | null {
    if (this.trackFocusId !== null) {
      const focused = this.liveEnemyById.get(this.trackFocusId) ?? null;
      if (focused) {
        const limit = ATTACK_RANGE_TILES * this.ctx.room.tileSize;
        if (distanceTo(focused.unit.position, this.ctx.player.position) <= limit) {
          return { live: focused, echo: null, engagement: this.engagementFor(focused) };
        }
      }
    }
    const live = this.findLiveTarget();
    const echo = this.findEchoTarget();
    if (live && echo) {
      const liveDistance = distanceTo(live.unit.position, this.ctx.player.position);
      const echoDistance = distanceTo(echo.walker.position, this.ctx.player.position);
      if (echoDistance < liveDistance) {
        return { live: null, echo, engagement: this.engagementForEcho(echo) };
      }
    }
    if (live) return { live, echo: null, engagement: this.engagementFor(live) };
    if (echo) return { live: null, echo, engagement: this.engagementForEcho(echo) };
    return null;
  }

  private engagementFor(entry: LiveEnemy): Engagement {
    return resolveEngagement({
      enemy: entry.unit.position,
      enemyFacingRad: entry.unit.facingRad,
      player: this.ctx.player.position,
      alert: entry.unit.alert,
      phase: entry.unit.phase,
      tileSize: this.ctx.room.tileSize,
    });
  }

  private engagementForEcho(echo: EchoRuntime): Engagement {
    return resolveEngagement({
      enemy: echo.walker.position,
      enemyFacingRad: echo.walker.facingRad,
      player: this.ctx.player.position,
      alert: 0,
      phase: 'patrol',
      tileSize: this.ctx.room.tileSize,
    });
  }

  private updateAttackLabel(): void {
    if (!this.canAct()) {
      this.attackLabelValue = null;
      this.attackStateValue = 'none';
      this.attackFx.hide();
      return;
    }
    const target = this.resolveTarget();
    if (!target) {
      this.attackLabelValue = null;
      this.attackStateValue = 'none';
      this.attackFx.hide();
      return;
    }
    const state = attackStateFromReason(target.engagement.reason);
    this.attackStateValue = state;
    this.attackLabelValue = state === 'none'
      ? null
      : interactHint(attackVerbFor(state), CINING_ATTACK_KEY);
    // 锁定反馈（脚底环 + 锁定角标 + 头顶徽标）走公共控制器；目标/状态的唯一来源仍是
    // `resolveTarget()` 的 `resolveEngagement()` 结果，与按下攻击键的结算同源。
    const anchor = target.live?.unit.position ?? target.echo?.walker.position ?? null;
    const name = target.live?.spec.label ?? target.echo?.spec.label ?? null;
    this.attackFx.sync(name, state, anchor);
  }

  /**
   * 发起一次出招演出：冲刺 / 逐帧刺击 / 命中帧红闪+斜斩+冲击环+火花 / 收势复位，
   * 全部交给公共控制器 `ExploreAttackController.play()`（与御膳房同一份时间线）。
   *
   * 本模块只传「玩家、目标、目标演员」与收势后的结算分支（`onComplete`）；
   * `reduced` 下冲刺 0ms、命中特效缩短，帧条仍按 `CH01_Q_BACKSTAB` 逐帧播完。
   */
  private playStrike(live: LiveEnemy | null, echo: EchoRuntime | null, onComplete: () => void): void {
    const targetPosition = live?.unit.position ?? echo?.walker.position;
    if (!targetPosition) return;
    const player = this.ctx.player;
    this.strikeBusy = true;
    this.strikeDeadline = this.ctx.now() + exploreStrikeDurationMs(this.ctx.reduced) + STRIKE_STALE_SLACK_MS;
    // 下蹲只是贴图姿态（潜行判定/曝光姿态由场景与 stepExposure 管）：出招时先切回站姿
    // 让冲刺/刺击帧条正常显示（与御膳房一致），收势后恢复。
    const wasCrouching = player.isCrouching;
    player.setCrouch(false);
    this.strikeResult = () => {
      player.setCrouch(wasCrouching);
      onComplete();
    };
    this.attackLabelValue = null;
    this.attackStateValue = 'none';
    this.attackFx.hide();
    this.attackFx.play({
      player,
      from: { x: player.position.x, y: player.position.y },
      target: { x: targetPosition.x, y: targetPosition.y },
      tileSize: this.ctx.room.tileSize,
      targetActor: live?.actor ?? null,
      volume: 0.85,
      onComplete: () => {
        if (!this.alive) return;
        this.finishStrikeResult();
      },
    });
  }

  /** 收势：清掉出招状态，执行一次事先存好的结算分支。 */
  private finishStrikeResult(): void {
    this.strikeBusy = false;
    this.strikeDeadline = 0;
    const finish = this.strikeResult;
    this.strikeResult = null;
    finish?.();
  }

  /** 映影背刺得手：映影散场 → 变成掌花太监 10 秒（不进战斗、不写 cleared）。 */
  private finishBackstabEcho(echo: EchoRuntime): void {
    const spec = echo.spec;
    this.clearEcho(true);
    this.beginDisguise({ ...spec, id: CINING_FLOWER_ID, kind: 'eunuch' });
    this.ctx.notify(CINING_ECHO_END_TEXT.backstabbed);
  }

  /**
   * 活怪背刺得手：摘怪 → 持钥者铜钥落地 → 普通战利品**直接入包**（写盘失败才落兜底；
   * 在写 cleared 之前调用，以便用 `state.cleared` 做幂等）→ 写 cleared → 10 秒变身（不进战斗、不给经验）。
   */
  private finishBackstabLive(live: LiveEnemy): void {
    const position = { x: live.unit.position.x, y: live.unit.position.y };
    this.live = this.live.filter((entry) => entry !== live);
    this.liveEnemyById.delete(live.spec.id);
    live.actor.dissolve(this.ctx.reduced ? 60 : 180);
    this.disposeYieldFx(`live:${live.spec.id}`);
    const actor = live.actor;
    this.ctx.scene.time.delayedCall(this.ctx.reduced ? 80 : 240, () => {
      if (this.alive) actor.destroy();
    });
    // 双齿铜钥是机关关键物、不属于「掉落物」：保持原有地面主动拾取不变（邮件 uid=284 判断）。
    if (live.spec.keyCarrier) this.placeKeyDrop(position);
    // 普通战利品得手即直接入包（`grantBackstabDrops` 内部先判 `state.cleared` 防重——
    // 同一只怪已清过就不再发，重进 / 重播都不会重复发）。
    this.grantBackstabDrops(live.spec, position);
    this.addCleared([live.spec.id]);
    this.beginDisguise(live.spec);
    this.updateAttackLabel();
  }

  private addCleared(ids: readonly string[]): void {
    for (const id of ids) {
      if (id.length === 0 || isCiningCleared(this.ctx.state.cleared, id)) continue;
      this.ctx.state.cleared.push(id);
    }
    this.ctx.changed();
  }

  // ------------------------------------------------------------------ 善变伪装（10 秒）

  private beginDisguise(source: CiningEnemySpec): void {
    this.beginDisguiseIdentity(source.id, source.kind, source.role === 'flower' ? 'flower' : null);
  }

  /** 善变唯一落地：替身贴图（按 kind + 可选的掌花标记）、隐藏本体、清攻击态、白闪 + 变形音效。 */
  private beginDisguiseIdentity(id: string, kind: CiningEnemyKind, markerRole: 'flower' | null): void {
    if (!this.capabilities.disguise) return;
    this.disguise = startDisguise(id, kind);
    if (this.disguiseBody
      && (this.disguiseBodyKind !== kind || this.disguiseMarker !== markerRole)) {
      this.disguiseBody.destroy();
      this.disguiseBody = null;
    }
    if (!this.disguiseBody) {
      this.disguiseBody = new CiningDisguiseBody(
        this.ctx.scene,
        kind,
        this.ctx.room.size[1] * this.ctx.room.tileSize,
        markerRole,
      );
    }
    this.disguiseBodyKind = kind;
    this.disguiseMarker = markerRole;
    this.disguiseBody.setVisible(true);
    this.disguiseBody.update(0, this.ctx.player.position);
    this.ctx.player.display?.setVisible(false);
    this.attackLabelValue = null;
    this.attackStateValue = 'none';
    this.attackFx.hide();
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.transform, { volume: 0.32 });
    this.ctx.scene.cameras.main.flash(this.ctx.reduced ? 60 : 140, 150, 240, 255);
  }

  private tickDisguiseState(dt: number): void {
    if (!disguiseActive(this.disguise)) return;
    this.disguise = tickDisguise(this.disguise, dt);
    if (disguiseActive(this.disguise)) return;
    this.endDisguise(true);
  }

  private endDisguise(restoreBody: boolean): void {
    const wasActive = disguiseActive(this.disguise);
    this.disguise = noDisguise();
    this.disguiseBodyKind = null;
    this.disguiseMarker = null;
    this.disguiseBody?.destroy();
    this.disguiseBody = null;
    if (restoreBody && this.alive) this.ctx.player.display?.setVisible(true);
    this.badge.setVisible(false);
    this.badgeText.setVisible(false);
    this.badgeShown = false;
    if (wasActive && restoreBody && this.alive) {
      this.ctx.scene.cameras.main.flash(this.ctx.reduced ? 40 : 110, 235, 250, 255);
      audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.transform, { volume: 0.28, rate: 1.2 });
      this.updateAttackLabel();
    }
  }

  /** 替身跟脚 + 头顶电子屏倒计时（最后 3 秒转琥珀）。 */
  private syncDisguiseVisual(dt: number): void {
    if (!disguiseActive(this.disguise)) return;
    const position = this.ctx.player.position;
    this.disguiseBody?.update(dt, position);
  }

  private updateBadge(): void {
    const active = disguiseActive(this.disguise) && this.alive;
    if (!active) {
      if (!this.badgeShown) return;
      this.badge.setVisible(false);
      this.badgeText.setVisible(false);
      this.badgeShown = false;
      return;
    }
    if (!this.badgeShown) {
      this.badge.setVisible(true);
      this.badgeText.setVisible(true);
      this.badgeShown = true;
    }
    const x = this.ctx.player.position.x;
    const y = this.ctx.player.position.y - DISGUISE_BADGE_OFFSET;
    const width = DISGUISE_BADGE.width;
    const height = DISGUISE_BADGE.height;
    const amber = stealthCountdownCritical(this.disguise.remainingMs);
    if (x !== this.badgeDrawnX || y !== this.badgeDrawnY || amber !== this.badgeDrawnAmber) {
      this.badgeDrawnX = x;
      this.badgeDrawnY = y;
      this.badgeDrawnAmber = amber;
      const rim = amber ? 0xffc35b : 0x35e6ff;
      this.badge.clear();
      drawDisguiseBadge(
        this.badge,
        x,
        y,
        width,
        height,
        rim,
      );
    }
    const clock = DISGUISE_BADGE.label(this.disguise.remainingMs);
    if (this.badgeText.text !== clock) this.badgeText.setText(clock);
    const color = amber ? DISGUISE_BADGE.criticalTextColor : DISGUISE_BADGE.normalTextColor;
    if (this.badgeText.style.color !== color) this.badgeText.setColor(color);
    if (this.badgeText.x !== x || this.badgeText.y !== y + 1) this.badgeText.setPosition(x, y + 1);
  }

  // ------------------------------------------------------------------ 重映

  private updateEcho(dt: number): void {
    const echo = this.echo;
    if (!echo) return;
    echo.elapsedMs += dt;
    echo.walker.update(dt);
    echo.actor.sync();
    echo.actor.setReveal(this.revealForEcho(echo.walker.position));
    echo.actor.syncAlertBubble(false);
    echo.actor.updateVisibility(dt);
    echo.actor.updateAnimation(dt);

    if (echo.elapsedMs > CINING_ECHO_MAX_MS || echo.walker.finished) {
      this.endEcho('finished');
      return;
    }
    if (disguiseActive(this.disguise) || this.hiddenByScene) return;
    const player = this.ctx.player.position;
    const range = echo.spec.def.vision.rangeTiles * CINING_ECHO_VISION_SCALE *
      this.ctx.room.tileSize;
    const distance = distanceTo(echo.walker.position, player);
    if (distance > range) return;
    const inCone = isAngleInCone(
      angleOf(player.x - echo.walker.position.x, player.y - echo.walker.position.y),
      echo.walker.facingRad,
      echo.spec.def.vision.fovDeg,
    );
    if (!inCone) return;
    if (!hasLineOfSight(this.ctx.room, echo.walker.position, player)) return;
    this.endEcho('spotted');
  }

  private revealForEcho(position: MapPoint): CiningReveal {
    return this.revealFor('echo', position, CINING_ECHO_SILHOUETTE_TILES);
  }

  private endEcho(reason: CiningEchoEndReason): void {
    const echo = this.echo;
    if (!echo) return;
    this.echo = null;
    this.lastEchoEndAt = this.elapsedMs;
    echo.actor.dissolve(this.ctx.reduced ? 80 : 220);
    const actor = echo.actor;
    this.ctx.scene.time.delayedCall(this.ctx.reduced ? 100 : 260, () => {
      if (this.alive) actor.destroy();
    });
    this.ctx.notify(CINING_ECHO_END_TEXT[reason]);
  }

  private clearEcho(keepActor: boolean): void {
    const echo = this.echo;
    if (!echo) return;
    this.echo = null;
    this.lastEchoEndAt = this.elapsedMs;
    if (keepActor) echo.actor.dissolve(this.ctx.reduced ? 60 : 160);
    const actor = echo.actor;
    this.ctx.scene.time.delayedCall(this.ctx.reduced ? 80 : 220, () => {
      if (this.alive) actor.destroy();
    });
  }

  // ------------------------------------------------------------------ 掉落 / 钥匙

  /**
   * 背刺普通战利品直接入包（2026-12-26 邮件 uid=284）：不再在地面生成 loot 标记。
   *
   * 走 `dropsForCiningKind(spec.kind)`（与战斗胜利同一张表）；`bag.collect()` 成功后
   * 在敌人消失处播「获得物品」卡片并通知 `已获得 …`；预览只改本次内存样本、不写盘。
   * 写盘失败时不静默丢奖励：通知失败并落一条可拾取的地面掉落兜底（`spawnLoot`），
   * 玩家走近按 [E] 重试入包（`collectLoot`）。
   */
  private grantBackstabDrops(spec: CiningEnemySpec, at: MapPoint): void {
    // 策略唯一真值在 `grantDirectDrops()`（src/rpg/drops.ts）：空掉落/已清过不发、入包成功播卡片+提示、
    // 写盘失败留一条地面 loot 兜底（`spawnLoot`）并提示失败，不静默丢奖励。
    grantDirectDrops(
      dropsForCiningKind(spec.kind),
      at,
      isCiningCleared(this.ctx.state.cleared, spec.id),
      {
        collect: (drops) => this.ctx.bag.collect(drops),
        // 背包物品（含识能碎屑）走寝室同款「获得物品」卡片；碎片由通知承载。
        showCard: (drops, position) => getExplorePickup(this.ctx.scene, this.ctx.reduced).showDrops(drops, position),
        notify: (text) => this.ctx.notify(text),
        fallback: (drops) => this.spawnLoot(spec, at, drops),
      },
    );
  }

  /**
   * 生成地面战利品标记——**仅入包失败兜底**（邮件 uid=284）。
   *
   * 正常背刺直接入包、不生成任何 loot 标记；只有 `bag.collect()` 写盘失败时才走到这里，
   * 玩家走近按 [E] 重试入包（`collectLoot`）。同 id 只生成一次。
   */
  private spawnLoot(spec: CiningEnemySpec, at: MapPoint, drops: DropBundle = dropsForCiningKind(spec.kind)): void {
    if (isEmptyDrops(drops)) return;
    const id = `loot:${spec.id}`;
    if (this.markers.some((marker) => marker.id === id)) return;
    const container = this.buildMarkerContainer('loot', at, drops, dropSummaryText(drops));
    this.markers.push({ id, kind: 'loot', at: { x: at.x, y: at.y }, drops, container });
  }

  /**
   * 背刺持钥者：双齿铜钥留在脚边，必须**主动拾取**。
   *
   * 落点走 `ciningKeyDropPoint()`（可站格 → 最近可站格 → 东院固定点），
   * 并立刻写进 `state.keyDrop` 由 C5 持久化（存档不丢）。
   */
  private placeKeyDrop(at: MapPoint): void {
    if (this.ctx.state.hasKey) return;
    const plan = ciningKeyDropPoint(this.ctx.room, at, this.fallbackPoint);
    this.keyDropCache = {
      room: this.ctx.room,
      at: { x: at.x, y: at.y },
      position: plan.position,
    };
    this.ctx.state.keyDrop = plan.position;
    this.ctx.changed();
    this.ensureKeyMarker(plan.position);
    this.ctx.notify(plan.fallback
      ? '双齿铜钥掉在了东院，得走回去捡。'
      : '双齿铜钥掉在了地上。');
  }

  private ensureKeyMarker(at: MapPoint): void {
    const existing = this.markers.find((marker) => marker.kind === 'key');
    if (existing) {
      existing.at = { x: at.x, y: at.y };
      existing.container.setPosition(at.x, at.y);
      return;
    }
    const container = this.buildMarkerContainer('key', at, {
      fragments: {},
      items: {},
    }, '双齿铜钥');
    this.markers.push({
      id: 'key',
      kind: 'key',
      at: { x: at.x, y: at.y },
      drops: { fragments: {}, items: {} },
      container,
    });
  }

  private collectKey(marker: GroundMarker): void {
    if (this.ctx.state.hasKey) {
      this.destroyMarker(marker);
      return;
    }
    this.ctx.state.hasKey = true;
    this.ctx.state.keyDrop = null;
    this.destroyMarker(marker);
    this.ctx.changed();
    this.ctx.notify('已取得双齿铜钥。');
  }

  /** 兜底重试：把残留地面的战利品再次 `bag.collect()`，成功后才移除标记。 */
  private collectLoot(marker: GroundMarker): void {
    const summary = dropSummaryText(marker.drops);
    const result = this.ctx.bag.collect(marker.drops);
    if (!result.ok) {
      this.ctx.notify(DROP_RETRY_FAILED_NOTE);
      return;
    }
    // 探索获得物品（2026-12-20 邮件 uid=263）：背包物品走寝室同款「获得物品」卡片
    // （图标从掉落点升起 → 落到卡片、数量滚动 → 飞向右上菜单）；碎片不是背包物品，
    // 仍由原有通知承载。提交成功后才入队，纯表现不改数值/存档。
    getExplorePickup(this.ctx.scene, this.ctx.reduced).showDrops(marker.drops, marker.at);
    this.destroyMarker(marker);
    this.ctx.notify(grantedDropNote(summary));
  }

  private destroyMarker(marker: GroundMarker): void {
    this.markers.splice(this.markers.indexOf(marker), 1);
    marker.container.destroy(true);
  }

  /**
   * 地面标记的表现：柔光 + 环 + 宝石（仅入包失败兜底的普通掉落）/ 钥匙线稿（关键物）+ 名称。
   * 全部塞进一个 Container，按 `markerAlpha()` 统一淡出（未知区不露标记）。
   */
  private buildMarkerContainer(
    kind: 'key' | 'loot',
    at: MapPoint,
    drops: DropBundle,
    label: string,
  ): Phaser.GameObjects.Container {
    const scene = this.ctx.scene;
    const tint = kind === 'key'
      ? AVM_THEME.colors.focusRing
      : dropBundleTint(drops);
    const container = scene.add.container(at.x, at.y).setDepth(LAYERS.markers + 20);
    const glow = scene.add.ellipse(0, 2, 136, 58, tint, 0.14)
      .setBlendMode(Phaser.BlendModes.ADD);
    const inner = scene.add.ellipse(0, 2, 88, 36, tint, 0.22)
      .setBlendMode(Phaser.BlendModes.ADD);
    const ring = scene.add.ellipse(0, 6, 104, 44, tint, 0).setStrokeStyle(2, tint, 0.8);
    container.add([glow, inner, ring]);
    if (kind === 'key') {
      const glyph = scene.add.graphics();
      glyph.lineStyle(3, tint, 0.95);
      glyph.strokeCircle(0, -38, 9);
      glyph.beginPath();
      glyph.moveTo(0, -29);
      glyph.lineTo(0, -4);
      glyph.moveTo(0, -4);
      glyph.lineTo(-11, -4);
      glyph.moveTo(0, -11);
      glyph.lineTo(-8, -11);
      glyph.strokePath();
      container.add(glyph);
    } else if (scene.textures.exists(GROWTH_UI_ASSET_KEYS.fragmentGem)) {
      const gem = scene.add.image(0, -30, GROWTH_UI_ASSET_KEYS.fragmentGem)
        .setDisplaySize(52, 52)
        .setTint(tint);
      container.add(gem);
    }
    const text = makeSceneText(scene, 0, -92, label, {
      size: 13,
      color: tint,
      alpha: 0.92,
      originX: 0.5,
      originY: 0.5,
      depth: LAYERS.questMarker,
    });
    container.add(text);
    container.setAlpha(this.markerAlpha(at));
    return container;
  }

  private updateMarkers(dt: number): void {
    void dt;
    for (const marker of this.markers) {
      const target = this.markerAlpha(marker.at);
      marker.container.setAlpha(target);
      marker.container.setVisible(target > 0.01);
    }
  }

  // ------------------------------------------------------------------ 视锥绘制

  /**
   * 视锥：只画「当前视野内」的怪（未知区不露锥）。
   *
   * 与判定同一套 `castVisionPolygon`（几何）与 `def.vision.fovDeg/rangeTiles`（参数）；
   * 颜色/描边沿用御膳房：巡逻 0.09/0.32、起疑 0.14/0.46、追击 0.2/0.6。
   * 映影用冷色、略放大的视锥（只展示它「要是真的会看见哪」，不会抓人）。
   */
  private updateCones(dt: number): void {
    this.coneClock += dt;
    if (this.coneClock < 100) return;
    this.coneClock = 0;
    const graphics = this.coneGraphics;
    graphics.clear();
    let drawn = false;
    const hideLive = this.options.hideConesWhileYieldingOrDisguised === true
      && (this.yieldActive || disguiseActive(this.disguise));
    if (this.yieldActive && this.options.scrutiny) {
      for (const entry of this.live) {
        const ms = this.scrutinyMs.get(entry.spec.id);
        if (ms === undefined || entry.actor.reveal !== 'full') continue;
        const fraction = ms / this.options.scrutiny.config.thresholdMs;
        this.drawCone(graphics, entry.unit.position, entry.unit.facingRad,
          entry.spec.def.vision.fovDeg, entry.spec.def.vision.rangeTiles * this.ctx.room.tileSize,
          fraction >= 1 ? 0xff2020 : fraction > 0 ? 0xf34621 : 0xc44424,
          0.18 + fraction * 0.24, 0.75);
        drawn = true;
      }
    }
    if (!hideLive) {
      for (const entry of this.live) {
        if (entry.actor.reveal !== 'full') continue;
        const phase: PatrolPhase = entry.unit.phase;
        const color = phase === 'chase' ? CONE_CHASE
          : phase === 'suspicious' ? CONE_SUSPICIOUS : CONE_PATROL;
        const alpha = phase === 'chase' ? 0.2 : phase === 'suspicious' ? 0.14 : 0.09;
        const edge = phase === 'chase' ? 0.6 : phase === 'suspicious' ? 0.46 : 0.32;
        this.drawCone(graphics, entry.unit.position, entry.unit.facingRad,
          entry.spec.def.vision.fovDeg,
          entry.spec.def.vision.rangeTiles * this.ctx.room.tileSize,
          color, alpha, edge);
        drawn = true;
      }
    }
    const echo = this.echo;
    if (echo && echo.actor.reveal !== 'hidden') {
      this.drawCone(graphics, echo.walker.position, echo.walker.facingRad,
        echo.spec.def.vision.fovDeg,
        echo.spec.def.vision.rangeTiles * CINING_ECHO_VISION_SCALE * this.ctx.room.tileSize,
        CONE_ECHO, 0.12, 0.38);
      drawn = true;
    }
    graphics.setVisible(drawn);
  }

  private drawCone(
    graphics: Phaser.GameObjects.Graphics,
    origin: MapPoint,
    facingRad: number,
    fovDeg: number,
    range: number,
    color: number,
    alpha: number,
    edgeAlpha: number,
  ): void {
    // 用多边形顶点（`points`）画扇形：与判定同一套射线，画出来的锥就是真会认出你的范围。
    const cone = castVisionPolygon(this.ctx.room, origin, facingRad, {
      fovDeg,
      range,
      rays: 40,
    });
    if (cone.points.length < 3) return;
    graphics.fillStyle(color, alpha);
    graphics.lineStyle(2, color, edgeAlpha);
    graphics.beginPath();
    graphics.moveTo(origin.x, origin.y);
    for (const point of cone.points) graphics.lineTo(point.x, point.y);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();
  }

  /** 坤宁宫式群攻/背刺策略：追击同伙一起入战（上限 4），太监背刺直接得伪装。 */
  private attackWithGroupPolicy(target: AttackTarget): void {
    const live = target.live;
    if (!live) return;
    if (target.engagement.mode === 'stealth'
      && !backstabEntersBattle(live.spec.kind)
      && this.options.disguise?.backstabGivesDisguise?.(live.spec.kind) === true) {
      this.playStrike(live, null, () => this.finishEunuchBackstab(live));
      return;
    }
    const pursuing = this.live
      .filter((entry) => entry.unit.phase === 'chase')
      .sort((a, b) => (a === live ? -1 : b === live ? 1 : 0));
    const combatGroup = (pursuing.length > 0 ? pursuing : [live]).slice(0, 4);
    if (!combatGroup.some((entry) => entry === live)) combatGroup[combatGroup.length - 1] = live;
    const request = this.options.battle.buildRequest({
      chasers: combatGroup.length,
      kinds: combatGroup.map((entry) => entry.spec.kind),
      initiative: target.engagement.mode === 'stealth' ? 'party' : target.engagement.initiative,
      chase: target.engagement.reason === 'chase' || combatGroup.length > 1,
      clearedIds: combatGroup.map((entry) => entry.spec.id),
      point: this.battlePoint(),
    });
    this.playStrike(live, null, () => {
      this.requestBattle(request);
    });
  }

  /** 背刺太监·幻影得手（坤宁宫）：摘怪 → 写 cleared + 30 秒重刷 → 10 秒太监伪装。无掉落无经验。 */
  private finishEunuchBackstab(live: LiveEnemy): void {
    this.removeLive(live);
    if (this.options.respawn?.mode === 'all') {
      this.options.respawn.clear(this.ctx.state, live.spec.id);
    }
    this.beginDisguise(live.spec);
    this.ctx.changed();
    this.updateAttackLabel();
  }

  // ------------------------------------------------------------------ 剧情哨兵（坤宁宫）

  private buildStoryGuards(): void {
    const config = this.options.storyGuards;
    if (!config) return;
    const guards = config.guards;
    guards.forEach((def) => {
      const position = tileCenter(this.ctx.room, def.at[0], def.at[1]);
      const facingRad = facingToRadians(def.facing);
      const patrolDef = storyGuardPatrolDef(def);
      const spec = ciningSpecFor(patrolDef);
      const dummy = {
        position,
        facingRad,
        phase: 'patrol',
        alert: 0,
        caught: false,
      };
      const actor = new CiningEnemyActor(
        this.ctx.scene,
        this.ctx.room,
        spec,
        dummy as unknown as PatrolUnit,
        { reduced: this.ctx.reduced },
      );
      actor.sync();
      this.guards.push({ def, actor, position, facingRad });
    });
  }

  private updateGuards(dt: number): void {
    for (let i = 0; i < this.guards.length; i += 1) {
      const guard = this.guards[i]!;
      guard.actor.setReveal(this.revealFor(`guard:${i}`, guard.position));
      guard.actor.sync();
      const key = `guard:${guard.def.id}`;
      const reaction = this.tickYieldNpc(key, guard.def.id, guard.def.kind, guard.position, dt);
      guard.actor.setKneeling(reaction.near, yieldFaceRad(guard.position, this.ctx.player.position));
      guard.actor.updateVisibility(dt);
      guard.actor.updateAnimation(dt);
      this.syncYieldBubble(key, guard.position, guard.actor.reveal);
    }
  }

  // ------------------------------------------------------------------ 蒋妃让路（坤宁宫）

  private syncYieldState(): void {
    const yieldCfg = this.options.yield;
    if (!yieldCfg || !this.capabilities.yield) {
      this.yieldActive = false;
      return;
    }
    const next = yieldCfg.isActive(this.ctx.state) === true;
    if (next === this.yieldActive) return;
    this.yieldActive = next;
    if (next) {
      // 进入蒋妃形态：清警觉/追击，所有人原地停步；接近者由 updateYieldActors 切跪姿 + 气泡。
      for (const entry of this.live) entry.unit.reset();
      this.exposureState = initialExposure();
      this.graceMs = 0;
      this.attackLabelValue = null;
      this.attackStateValue = 'none';
      this.attackFx.cancel();
      this.attackFx.hide();
      if (this.disguised) this.endDisguise(false);
      this.ctx.player.display?.setVisible(false);
      if (yieldCfg.notice) this.ctx.notify(yieldCfg.notice);
    } else {
      // 退出蒋妃形态：立即起身、收起气泡，恢复正常巡逻（不再显示任何让路文字）。
      for (const entry of this.live) entry.actor.setKneeling(false);
      for (const guard of this.guards) guard.actor.setKneeling(false);
      for (const fx of this.yieldFx.values()) {
        fx.state = YIELD_REACTION_IDLE;
        fx.bubble.hide();
      }
    }
  }

  private stepScrutinyPatrols(dt: number): void {
    const scrutiny = this.options.scrutiny;
    if (!scrutiny) return;
    const target = this.ctx.player.position;
    let caught = false;
    for (const entry of this.live) {
      const previous = this.scrutinyMs.get(entry.spec.id);
      if (previous === undefined) continue;
      // PatrolUnit 仅驱动原路线与停顿，不累计普通敌人的警觉、追击或碰撞抓人。
      entry.unit.update({ player: target, playerVisible: false, playerPosture: 0, dtMs: dt });
      const ms = this.graceMs > 0 ? 0 : stepScrutiny(previous, {
        room: this.ctx.room, origin: entry.unit.position, facing: entry.unit.facingRad,
        vision: entry.spec.def.vision, target, deltaMs: dt,
      }, scrutiny.config);
      this.scrutinyMs.set(entry.spec.id, ms);
      if (ms >= scrutiny.config.thresholdMs) caught = true;
    }
    if (caught) {
      this.coneClock = 100;
      this.graceMs = 800;
      scrutiny.onCaught();
    }
  }

  private updateYieldActors(dt: number): void {
    for (const entry of this.live) {
      entry.actor.sync();
      entry.actor.setReveal(this.revealFor(entry.spec.id, entry.unit.position));
      entry.actor.syncAlertBubble(false);
      const ms = this.scrutinyMs.get(entry.spec.id);
      if (ms !== undefined && this.options.scrutiny) {
        const cfg = this.options.scrutiny.config;
        entry.actor.setScrutiny(cfg.label, ms / cfg.thresholdMs);
        entry.actor.updateVisibility(dt);
        entry.actor.updateAnimation(dt);
        continue;
      }
      const key = `live:${entry.spec.id}`;
      const reaction = this.tickYieldNpc(key, entry.spec.id, entry.spec.kind, entry.unit.position, dt);
      entry.actor.setKneeling(reaction.near, yieldFaceRad(entry.unit.position, this.ctx.player.position));
      entry.actor.updateVisibility(dt);
      entry.actor.updateAnimation(dt);
      this.syncYieldBubble(key, entry.unit.position, entry.actor.reveal);
    }
  }

  /** 让路 NPC 的纯状态推进（惰性创建气泡；非蒋妃形态且没有气泡时不做任何事）。 */
  private tickYieldNpc(
    key: string,
    id: string,
    kind: YieldNpcKind,
    position: MapPoint,
    dt: number,
  ): YieldReactionState {
    let fx = this.yieldFx.get(key);
    if (!fx && !this.yieldActive) return YIELD_REACTION_IDLE;
    if (!fx) {
      const bubble = new YieldBubble(this.ctx.scene);
      const pool = this.options.scrutiny?.config.greetings[kind];
      const greeting = pool?.[yieldGreetingHash(id) % pool.length] ?? yieldGreetingFor(id, kind);
      bubble.setGreeting(greeting);
      fx = { bubble, greeting, state: YIELD_REACTION_IDLE, distanceTiles: Number.POSITIVE_INFINITY };
      this.yieldFx.set(key, fx);
    }
    const player = this.ctx.player.position;
    const distanceTiles = Math.hypot(position.x - player.x, position.y - player.y)
      / Math.max(1, this.ctx.room.tileSize);
    fx.distanceTiles = distanceTiles;
    fx.state = stepYieldReaction(fx.state, {
      active: this.yieldActive,
      distanceTiles,
      dtMs: dt,
      fadeMs: this.ctx.reduced ? 0 : YIELD_REACTION.fadeMs,
    });
    return fx.state;
  }

  /** 气泡跟随角色：只在「蒋妃形态 + 已淡入 + 角色已探索可见（reveal=full）」时显示。 */
  private syncYieldBubble(key: string, position: MapPoint, reveal: CiningReveal): void {
    const fx = this.yieldFx.get(key);
    if (!fx) return;
    const visible = this.yieldActive && reveal === 'full';
    const offset = this.ctx.room.tileSize * YIELD_REACTION.bubbleOffsetTiles;
    const y = position.y - offset;
    fx.bubble.setGreeting(fx.greeting);
    fx.bubble.apply(position.x, y, fx.state.bubbleAlpha, visible);
  }

  private yieldFxDebug(key: string): {
    readonly text: string;
    readonly visible: boolean;
    readonly alpha: number;
    readonly near: boolean;
    readonly distanceTiles: number;
  } | null {
    const fx = this.yieldFx.get(key);
    if (!fx) return null;
    return {
      text: fx.bubble.textValue,
      visible: fx.bubble.visibleNow,
      alpha: Math.round(fx.state.bubbleAlpha * 100) / 100,
      near: fx.state.near,
      distanceTiles: Number.isFinite(fx.distanceTiles)
        ? Math.round(fx.distanceTiles * 100) / 100
        : -1,
    };
  }

  private disposeYieldFx(key: string): void {
    const fx = this.yieldFx.get(key);
    if (!fx) return;
    fx.bubble.destroy();
    this.yieldFx.delete(key);
  }

  private disposeAllYieldFx(): void {
    for (const fx of this.yieldFx.values()) fx.bubble.destroy();
    this.yieldFx.clear();
  }

  /** 摘掉一只活怪（演员淡出后销毁；坤宁宫太监背刺用）。 */
  private removeLive(live: LiveEnemy): void {
    this.live = this.live.filter((entry) => entry !== live);
    this.liveEnemyById.delete(live.spec.id);
    live.actor.dissolve(this.ctx.reduced ? 60 : 180);
    this.disposeYieldFx(`live:${live.spec.id}`);
    const actor = live.actor;
    this.ctx.scene.time.delayedCall(this.ctx.reduced ? 80 : 240, () => {
      if (this.alive) actor.destroy();
    });
  }
}

/** 房间的「通行 + 巡逻」签名：只有它变了才重建场上单位。 */
function ciningRoomSignature(room: RoomDef): string {
  const patrols = (room.patrols ?? []).map((def) => ciningPatrolDefSignature(def)).join(';');
  return [
    room.id,
    room.tileSize,
    room.size.join('x'),
    `${room.origin.x},${room.origin.y}`,
    room.ascii.join('/'),
    patrols,
  ].join('#');
}

function samePoint(a: MapPoint, b: MapPoint): boolean {
  return Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1;
}

function distanceTo(a: MapPoint, b: MapPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function echoBlockText(reason: CiningEchoBlock | null): string {
  switch (reason) {
    case 'alive':
      return '漏窗里还没有可映出的影子。';
    case 'door-open':
      return '花门已经开了，漏窗不再映人。';
    case 'running':
      return '映影还在走。';
    case 'disguised':
      return '你现在顶着他的样子，不必再看。';
    default:
      return '漏窗里没有动静。';
  }
}
