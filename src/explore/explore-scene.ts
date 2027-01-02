/**
 * 通用探索场景基类 `ExploreScene`（Phase 3 · docs/PLAN-EXPLORE-FRAMEWORK.md §3/§7）。
 *
 * 把多张探索地图重复的生命周期、输入、移动、视野/雾、对话、HUD、任务、地图、存读档、
 * 战斗转场、驱逐、通知、调试钩子各留一份；地图子类只提供地图专属数据/钩子：
 * 状态读写、房间构造、世界模块、行动选项、目标/任务文案、存档模块、调试快照等。
 *
 * 本文件不引用任何地图字面量，也不持有全局单例。
 */

import Phaser from 'phaser';
import { ref } from '@phaser-mvvm/core';
import { UIScene, type ModalHandle } from '@phaser-mvvm/phaser';
import {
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
import { audioDirector } from '../audio/audio-director';
import { bgmManager } from '../audio/bgm-manager';
import { typeVoiceForSpeaker } from '../audio/type-voice';
import { enterModule } from '../app/director';
import { FieldBag } from '../app/field-bag';
import { SceneLifecycle } from '../app/scene-lifecycle';
import {
  autoAdvanceDelay,
  controlSettings,
  resolveReducedMotion,
  settings,
  textSpeedFactor,
  type ControlSettings,
} from '../app/settings';
import { applyCamera, getViewportPlan } from '../app/viewport';
import { isStageLaunchContext, stageBoolParam, stageParam, type StageLaunchContext } from '../dev/stage-types';
import { canKeepSneak, canStartSneak } from '../map/core/cover';
import { formatStealthCountdown, stealthCountdownCritical } from '../map/core/stealth';
import { facingFromVector, moveWithCollision } from '../map/core/collision';
import { castVisionPolygon, facingToRadians, tileKey, tilesInAmbient, tilesInPolygon } from '../map/core/vision';
import { canStandAt, tileCenter } from '../map/core/room';
import {
  canBackstabTracked,
  enemySeesPlayerAt,
  isBehindTarget,
  TrackingPlanner,
  TRACK_ATTACK_NOT_READY_NOTICE,
  TRACK_LOSE_TILES,
  TRACK_SPEED,
  TRACK_STUCK_CANCEL_MS,
  type TrackContext,
  type TrackEnemyView,
  type TrackFollowPlan,
} from '../map/core/tracking';
import { TRACK_ACTION_KEY, trackingActionLabel } from '../ui/tracking-action';
import type { FootBox, MapPoint, RoomDef } from '../map/types';
import { destroyExplorePickup, getExplorePickup, type ExplorePickup } from '../ui/explore-pickup';
import { AreaMapController } from '../ui/area-map';
import { actionBoxOrigin } from '../ui/control-layout';
import { interactHint } from '../ui/interaction-hint';
import type { AttackFeedbackState } from '../ui/attack-target';
import { AttackOpportunityCue } from '../ui/attack-opportunity';
import { VirtualJoystick } from '../ui/joystick';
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
import { playDreamWarp, type DreamWarpHandle } from '../ui/dream-warp';
import { LAYERS } from '../render/layers';
import { ExploreAlertBar } from '../ui/explore-alert-bar';
import { exploreEntryAnchorAtTile, exploreEntryAnchorTarget, type ExploreEntryAnchor } from '../world/explore-entry-anchor';
import { exposureStage } from '../map/core/exposure';
import { evaluateSaveAvailability, type SaveAvailability } from '../app/save/save-availability';
import { readRestorePayload, type SaveDataV1, type SaveModule, type SaveSlotId } from '../app/save/schema';
import type { SaveWriteResult } from '../app/save/save-store';
import { restoreSaveFromScene, saveRestoreErrorMessage } from '../app/save/load';
import { settleExploreCommit } from './state-commit';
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
import { DialogueReading } from '../ui/dialogue-reading';
import { StoryControls } from '../ui/story-controls';
import { openDialogueHistory } from '../ui/history-modal';
import {
  BACKSTAB_KEY,
  EXPLORE_PLAYER_HEAD_OFFSET,
  EXPLORE_PLAYER_SCALE,
  EXPLORE_SAVE_DEBOUNCE_MS,
  EXPLORE_HIGHLIGHT_RING,
  NOTICE_MS,
  REENTRY_GRACE_MS,
  SNEAK_HINT_MS,
  type ExploreActionEntry,
  type ExploreActionSlots,
  type ExploreContextBase,
  type ExploreEnemyHudView,
  type ExploreFogLike,
  type ExploreLookController,
  type ExploreLookSide,
  type ExploreMovementSample,
  type ExploreReturnPayload,
  type ExploreSaveSlotPayload,
  type PickedExploreAction,
} from './scene-types';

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * 通用探索场景基类。
 *
 * @typeParam S 地图状态快照（必须含 `explored: string[]`）
 * @typeParam C 地图共享上下文（必须含可选 `room` / `visionRevision`）
 * @typeParam B 战斗 launch payload
 * @typeParam R 战斗请求
 * @typeParam Ret 战斗/失败返回 payload
 */
export abstract class ExploreScene<
  S extends { explored: string[] },
  C extends ExploreContextBase,
  B = unknown,
  R = unknown,
  Ret extends ExploreReturnPayload = ExploreReturnPayload,
> extends UIScene {
  // ------------------------------------------------------------------ 进入参数
  protected preview = false;
  protected debug = false;
  protected seed = 1;
  protected previewSpot: string | null = null;
  /** 预览 `phase`：默认 explore；地图可覆盖 normalizePreviewPhase 扩展。 */
  protected previewPhase: string = 'explore';
  protected restore: SaveDataV1 | null = null;
  protected returnData: Ret | null = null;
  protected freshEntry = true;
  /** 战斗返场带回的整份周目快照（`carry`）；开局先恢复它，再建状态/敌人。 */
  protected carry: unknown = null;

  // ------------------------------------------------------------------ 世界
  protected bag!: FieldBag;
  protected room!: RoomDef;
  protected state!: S;
  protected player!: PlayerActor;
  protected ctx!: C;
  protected fog: ExploreFogLike | null = null;
  protected visible = new Set<string>();
  protected explored = new Set<string>();
  protected visionClock = 0;
  /** 视野 memo：站定且朝向/已探索集合不变时复用上次结果（force 调用不受限）。 */
  protected visionMemoRoom: RoomDef | null = null;
  protected visionMemoX = Number.NaN;
  protected visionMemoY = Number.NaN;
  protected visionMemoHeading = Number.NaN;
  protected visionMemoFacing = '';
  protected visionMemoExplored = -1;
  protected exploreDirty = false;
  protected exploreSaveAt = 0;
  private saveFailureNotified = false;
  protected headingRad = -Math.PI / 2;

  // ------------------------------------------------------------------ 生命周期 / 开幕
  /** 每轮 create() 的 runId：防悬挂 tween/delayedCall 打到下一轮（见 scene-lifecycle.ts）。 */
  protected readonly lifecycle = new SceneLifecycle();
  protected openingActive = false;
  protected openingFinished = false;

  // ------------------------------------------------------------------ 对话
  protected dialogue: DialoguePlayer | null = null;
  /** 对话立绘：每句按 `src/story/portraits.ts` 换脸；SHUTDOWN 销毁、create 重建。 */
  protected portrait: DialoguePortrait | null = null;
  protected dialogueOnDone: (() => void) | null = null;
  protected historyModal: ModalHandle | null = null;
  protected autoTimer: Phaser.Time.TimerEvent | null = null;
  protected historyLineIndex = -1;
  protected lastTyped = 0;
  protected dialogueRole: DialogueLine['role'] | null = null;
  protected readonly history = new DialogueHistory();
  protected readonly dialogueVisible = ref(false);
  protected readonly story = new StoryControls();
  protected readonly reading = new DialogueReading(
    this, () => this.dialogueVisible.value, () => this.advanceDialogue(), () => this.autoTimer,
  );
  protected readonly dialogueSpeaker = ref('');
  protected readonly dialogueTone = ref<SpeakerTone>('default');
  protected readonly dialogueText = ref('');
  protected readonly dialogueHint = ref('继续');
  protected readonly dialoguePageIndex = ref(0);
  protected readonly largeDialogue = ref(false);
  protected readonly dialoguePageCount = ref(1);

  // ------------------------------------------------------------------ 输入 / 操作
  protected joystick: VirtualJoystick | null = null;
  protected keys: MovementKeys | null = null;
  protected abstract readonly look: ExploreLookController;
  protected sneak = false;
  protected running = false;
  protected stickRunning = false;
  protected moveSpeed = 0;
  protected stepDistance = 0;
  protected stepFlip = false;
  protected sneakHintUntil = 0;
  protected noticeUntil = 0;
  protected currentAction: ExploreActionEntry | null = null;
  protected lastNotice = '';
  protected lastActionSource: string | null = null;
  /** 探索获得物品：每帧 sync、SHUTDOWN 清理。 */
  protected explorePickup: ExplorePickup | null = null;

  // ------------------------------------------------------------------ 状态 / 模态 / 转场
  protected ready = false;
  protected warping = false;
  protected warp: DreamWarpHandle | null = null;
  protected pendingBattle: B | null = null;
  protected expelling = false;
  /** 区域地图控制器（公共 AreaMapController）：打开时暂停世界，与菜单同等待遇。 */
  protected areaMapCtl: AreaMapController | null = null;
  /** 公共顶部警觉条（屏幕层）。 */
  protected alertBar: ExploreAlertBar | null = null;
  /** 本次进入被放下的落点（内存，不写存档；满格吐出时落这里，走动/传送不覆盖）。 */
  protected entryAnchor: ExploreEntryAnchor | null = null;
  protected menuModal: ModalHandle | null = null;
  protected exitModal: ModalHandle | null = null;
  /** 任务追踪（`src/story/quests.ts` 的三件套：快照、追踪状态、任务面板）。 */
  protected questViews: readonly QuestView[] = [];
  protected tracking: TrackingState = NO_TRACKING;
  protected questPanel: QuestPanelHandle | null = null;

  // ------------------------------------------------------------------ 原生 HUD 标记
  protected questMarkers: QuestMarkers | null = null;
  protected highlightRing: Phaser.GameObjects.Ellipse | null = null;

  // ------------------------------------------------------------------ HUD refs
  protected readonly objective = ref('');
  protected readonly notice = ref('');
  protected readonly interactLabel = ref(interactHint('交互'));
  protected readonly interactAvailable = ref(false);
  protected readonly attackLabel = ref(interactHint('攻击', BACKSTAB_KEY));
  protected readonly attackAvailable = ref(false);
  protected readonly attackState = ref<AttackFeedbackState>('none');
  /** 背刺后的 10 秒探索变身（可主动恢复）：底部攻击槽据此变成「恢复」键。 */
  protected readonly backstabDisguised = ref(false);
  /** 「攻击 → 偷袭」提示音（与御膳房共用同一边沿判定与音效）。 */
  protected readonly backstabCue = new AttackOpportunityCue();
  protected readonly sneakOn = ref(false);
  protected readonly sneakReady = ref(false);
  protected readonly sneakHint = ref('');
  protected readonly disguiseVisible = ref(false);
  protected readonly disguiseName = ref('');
  protected readonly disguiseClock = ref('0:10');
  protected readonly disguiseCritical = ref(false);
  /** 让路形态（如蒋妃样貌）：攻击槽整键隐藏。由通用敌人 HUD 读数 `attackHidden` 驱动。 */
  protected readonly attackHidden = ref(false);
  protected readonly actionHidden = ref(false);
  protected readonly overlayOpen = ref(false);
  protected readonly questSummary = ref('');
  protected readonly questsAvailable = ref(false);
  /** 跟踪（邮件 uid=292）：HUD「跟踪 / 取消跟踪」键的显隐读数。 */
  protected readonly trackActive = ref(false);
  protected readonly trackAvailable = ref(false);
  private readonly trackPlanner = new TrackingPlanner();
  protected trackTargetId: string | null = null;
  private trackTargetView: TrackEnemyView | null = null;
  private trackPlan: TrackFollowPlan | null = null;
  private trackStuckMs = 0;
  private lastTrackEndReason: string | null = null;

  protected constructor(sceneKey: string) {
    super(sceneKey);
  }

  // ------------------------------------------------------------------ 子类钩子（地图注入）

  /** 地图稳定 id（任务追踪/日志用）。 */
  protected abstract get mapId(): string;
  /** 存档模块 id（`SaveModule`）。 */
  protected abstract get saveModule(): SaveModule;
  /** 地点名（菜单/任务面板标题）。 */
  protected abstract get locationLabel(): string;
  /** DEV 调试钩子挂到 window 上的名字。 */
  protected abstract get debugGlobalName(): string;
  /** 相机背景色。 */
  protected get cameraBackground(): string {
    return '#e9e5db';
  }
  /** 存档兜底目标行。 */
  protected get defaultObjective(): string {
    return '';
  }
  /** 玩家脚盒（设计 px）。 */
  protected abstract get playerFoot(): FootBox;
  /** 底部操作区槽位布局。 */
  protected abstract actionSlots(controls: ReturnType<typeof controlSettings>): ExploreActionSlots;
  /** 指针命中豁免的 UI 控件区域名（可选）。 */
  protected get controlRegionName(): string {
    return '';
  }
  /** 每帧同步 HUD 的敌人/伪装读数（可选）。 */
  protected get enemyHud(): ExploreEnemyHudView | null {
    return null;
  }
  protected get worldBusy(): boolean {
    return this.enemyHud?.busy === true;
  }

  /** 从 `bag` / 战斗 carry 初始化 `this.state`。 */
  protected abstract initMapState(): void;
  /** 状态加载后回调（如决定开幕是否播放）。 */
  protected afterStateLoaded(): void {}
  /** 用当前状态构造/重建房间几何。 */
  protected abstract createRoom(): RoomDef;
  /** 创建地图专属世界模块（ctx / 雾 / 敌人 / 机关 / 宝箱 / 场景表现）。 */
  protected createWorldModules(): void {}
  /** 应用实际进入落点（读档 / 战斗返场 / 特殊入口 / 预览 spot / 出生点）。 */
  protected applyEntryPosition(): void {}
  /** 恢复探索记忆（清旧遮罩、取房间记忆、并入 state.explored）。 */
  protected abstract prepareFogMemory(): void;
  /** 离开场景时清掉预览自己的雾记忆。 */
  protected clearPreviewFogMemory(): void {}
  /** 把当前 `explored` 写回 `state`。 */
  protected abstract setExploredInState(): void;
  /** 把 `state` 落盘；失败返回 false。 */
  protected abstract persistState(): boolean;
  /** 进入自由探索的检查点写入（预览由 saveProgress 自己挡）。 */
  protected saveExploreCheckpoint(): void {}
  /** create 全部完成后的回调（如首次进入播开幕）。 */
  protected onExploreReady(): void {}

  /** 当前帧目标行文案（开幕时基类统一置空，不会调用）。 */
  protected objectiveForFrame(): string {
    return this.defaultObjective;
  }
  /** 当前帧任务视图（地图按阶段过滤/组装）。 */
  protected questViewsForState(): readonly QuestView[] {
    return [];
  }
  /** 预览 spot → 格坐标。 */
  protected resolvePreviewSpot(_spot: string): readonly [number, number] | null {
    return null;
  }
  /** 读战斗/失败返回 payload（默认无）。 */
  protected readReturnPayload(_data: unknown): Ret | null {
    return null;
  }
  /** 读档/返场 carry 白名单校验（默认不接收）。 */
  protected readCarry(_value: unknown): unknown | null {
    return null;
  }
  /** 预览 phase 规整（默认原样）。 */
  protected normalizePreviewPhase(raw: string | null | undefined): string {
    return raw ?? 'explore';
  }
  /** 额外入口标记（如从别的地图返回）；设置后 freshEntry 视为非首次。 */
  protected hasAltEntry(): boolean {
    return false;
  }
  /** 读取额外入口标记（如 `fromX`）。 */
  protected readEntryFlags(_data: unknown): void {}
  /** 每次 init 时重置地图专属一次性状态。 */
  protected resetMapEntryState(): void {}
  /** 关停时重置地图专属运行时状态（引导日志/一次性标记等）。 */
  protected resetMapTransientState(): void {}
  /** 关停时逆序销毁地图模块。 */
  protected destroyMapModules(): void {}
  /** 关停时销毁过场对象（默认无）。 */
  protected disposeOpeningObjects(): void {}

  /** 选择当前交互动作（地图专属优先级）。 */
  protected pickAction(): PickedExploreAction | null {
    return null;
  }
  /** 攻击键真正执行（地图专属敌人控制器）。 */
  protected performAttack(): void {}
  /** 隐藏攻击锁定反馈（菜单/地图/转场/演出冻结时）。 */
  protected hideAttackFeedback(): void {}
  /** 位移屏障钩子：返回修正后的落脚点。 */
  protected applyMovementGuard(_from: MapPoint, _next: MapPoint, _delta: { x: number; y: number }): MapPoint {
    return _next;
  }
  /** 松开方向 / 未拦截时重新武装屏障。 */
  protected onMovementStopped(): void {}
  /** 移动采样（地图 movement 实现）。 */
  protected abstract sampleMovement(
    keyX: number,
    keyY: number,
    runHeld: boolean,
    sneak: boolean,
    stick: MapPoint,
    stickRunning: boolean,
    sensitivity: ControlSettings['sensitivity'],
  ): ExploreMovementSample;
  /** 每帧世界推进：敌人/姿态等（在 pendingBattle 消费之前）。 */
  protected updateActorModules(_deltaMs: number): void {}
  /** 每帧世界推进：机关/宝箱/表现等（在 pendingBattle 消费之后）。 */
  protected updateWorldModules(_deltaMs: number): void {}
  /** 引导/剧情触发收敛（自由探索每帧末尾）。 */
  protected flushGuideTriggers(): void {}
  /** 开幕/过场演出推进一帧（`openingActive` 为真时基类调用）。 */
  protected updateOpening(_deltaMs: number): void {}
  /** 一行台词首次显示时的地图回调（地图日志/开幕节拍）。 */
  protected onDialogueLine(_event: DialogueEvent & { type: 'line' }): void {}
  /** 跳过按钮入口：基类通用实现（子类可覆盖）。 */
  protected finishOpening(_reason: 'complete' | 'skip'): void {}
  /** 被驱逐落地后的地图回调。 */
  protected onExpelled(): void {}
  /** 本帧移动发生时的脚步音（地图给音频 key）。 */
  protected abstract playStepSfx(which: 'a' | 'b', options: { volume: number; rate: number }): void;

  /** 创建战斗 launch payload。 */
  protected abstract createBattleLaunch(request: R): B;
  /** 真正切战斗场景。 */
  protected abstract enterBattleScene(launch: B): Promise<unknown>;
  /** 进战斗失败回滚后的地图恢复（宽限/敌人复位）。 */
  protected onWarpFailed(): void {}
  /** 写档：把通用 payload 交给地图的 save 模块。 */
  protected abstract writeSaveSlot(slot: SaveSlotId, payload: ExploreSaveSlotPayload): SaveWriteResult;
  /** 地图的「返回标题」二次确认弹窗实现。 */
  protected abstract openExitConfirmModal(callbacks: { onTitle: () => void; onClose?: () => void }): ModalHandle;
  /** 预览调试动作（如直接设警觉度）。 */
  protected debugPreviewActions(): Record<string, unknown> {
    return {};
  }
  /** DEV 调试快照。 */
  protected abstract debugSnapshot(): unknown;

  protected get reduced(): boolean {
    return resolveReducedMotion();
  }

  /** 观察手势的空白侧（与御膳房同口径：扇形两侧都收，其余在动作手一侧）。 */
  protected get lookSide(): ExploreLookSide {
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
    this.resetMapEntryState();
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
    this.trackTargetId = null;
    this.trackTargetView = null;
    this.trackPlan = null;
    this.trackStuckMs = 0;
    this.lastTrackEndReason = null;
    this.trackActive.value = false;
    this.trackAvailable.value = false;
    this.trackPlanner.reset();
    this.exploreDirty = false;
    this.exploreSaveAt = 0;
    this.saveFailureNotified = false;
    this.syncTrackFocus();
    this.backstabCue.reset();
    this.ready = false;
    this.currentAction = null;
    this.lastActionSource = null;
    this.explorePickup = null;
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
    this.objective.value = this.defaultObjective;
    this.openingActive = false;
    this.openingFinished = false;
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
      this.previewPhase = this.normalizePreviewPhase(stageParam(context, 'phase'));
      return;
    }
    if (isRecord(data) && data.preview === true) this.preview = true;
    this.restore = readRestorePayload(data);
    this.returnData = this.readReturnPayload(data);
    if (this.returnData?.preview === true) this.preview = true;
    if (isRecord(data) && Number.isFinite(data.seed)) this.seed = Number(data.seed);
    // 战斗把进战时拿到的 carry 原样带回；预览/正式同一条路。
    if (this.returnData?.carry) this.carry = this.readCarry(this.returnData.carry);
    this.readEntryFlags(data);
    this.freshEntry = this.restore === null && this.returnData === null && !this.preview && !this.hasAltEntry();
  }

  override create(): void {
    this.lifecycle.beginRun();
    applyCamera(this);
    this.cameras.main.setBackgroundColor(this.cameraBackground);
    this.bag = new FieldBag(this.preview, this.seed, this.restore?.run);
    this.initMapState();
    this.afterStateLoaded();
    this.room = this.createRoom();
    this.visionClock = 0;
    this.visionMemoRoom = null;
    this.visionMemoX = Number.NaN;
    this.visionMemoY = Number.NaN;
    this.visionMemoHeading = Number.NaN;
    this.visionMemoFacing = '';
    this.visionMemoExplored = -1;
    this.cameras.main.setBounds(0, 0, this.room.size[0] * this.room.tileSize, this.room.size[1] * this.room.tileSize);
    this.prepareFogMemory();
    this.createPlayer();
    this.portrait = new DialoguePortrait(this, this.reduced);
    this.createWorldModules();
    this.createGenericModules();
    this.applyEntryPosition();

    super.create();
    this.reading.bind();
    this.page?.setScrollFactor(0);
    audioDirector.attach(this);
    bgmManager.enterScene(this);
    this.installInput();
    this.cameras.main.fadeIn(this.reduced ? 160 : 320, 233, 229, 220);
    this.ready = true;
    this.saveExploreCheckpoint();
    this.updateVision(0, true);
    this.syncHud();
    this.installDebugHook();
    this.onExploreReady();
  }

  private createPlayer(): void {
    const spawnAt = this.spawnTile();
    this.player = new PlayerActor(this, this.room, {
      staticKeys: CH01_Q_STATIC_SPRITES,
      walkSheets: CH01_Q_WALK_SHEETS,
      frameWidth: CH01_Q_WALK_FRAME.width,
      frameHeight: CH01_Q_WALK_FRAME.height,
      walkFrameCount: CH01_Q_WALK_FRAME_COUNT,
      spriteScale: EXPLORE_PLAYER_SCALE,
      headOffset: EXPLORE_PLAYER_HEAD_OFFSET,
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

  private createGenericModules(): void {
    this.explorePickup = getExplorePickup(this, this.reduced);
    this.questMarkers = new QuestMarkers(this, this.reduced);
    this.highlightRing = this.add
      .ellipse(0, 0, EXPLORE_HIGHLIGHT_RING.width, EXPLORE_HIGHLIGHT_RING.height, 0x000000, 0)
      .setStrokeStyle(EXPLORE_HIGHLIGHT_RING.stroke, EXPLORE_HIGHLIGHT_RING.color, EXPLORE_HIGHLIGHT_RING.alpha)
      // 画在角色/立物之上：石狮、纸堆等大立物不会把金圈挡掉（所有地图同一深度）。
      .setDepth(LAYERS.effects + 2)
      .setVisible(false);
    this.alertBar = new ExploreAlertBar(this, { reduced: () => this.reduced });
  }

  protected spawnTile(): readonly [number, number] {
    if (this.preview && this.previewSpot) {
      const spot = this.resolvePreviewSpot(this.previewSpot);
      if (spot) return this.nearestStandable(spot[0], spot[1]);
    }
    return this.room.spawn.at;
  }

  /** 从 (col,row) 出发 BFS 找最近的可站格（只在预览落点/失效返场点时用）。 */
  protected nearestStandable(col: number, row: number): readonly [number, number] {
    const room = this.room;
    const start: readonly [number, number] = [col, row];
    const seen = new Set<string>([tileKey(col, row)]);
    const queue: Array<readonly [number, number]> = [start];
    while (queue.length > 0) {
      const next = queue.shift() as readonly [number, number];
      if (canStandAt(room, tileCenter(room, next[0], next[1]), this.playerFoot)) return next;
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

  override update(_time: number, delta: number): void {
    if (!this.ctx) return;
    this.syncControl();
    if (!this.ready) return;

    // 顶部目标与 HUD 读数：即便世界被菜单/地图冻住，读数也跟着当前状态收敛。
    // 开幕期间不显示探索目标。
    this.objective.value = this.openingActive ? '' : this.objectiveForFrame();
    this.syncNotice();
    this.syncQuests();
    this.syncHud();
    // 跟踪：状态收敛（安全态取消 / 目标消失 / 目标转身丢失与入视野强制发现 / HUD 显隐）。
    // 放在 hardPaused() 早退之前，任何暂停/菜单/对话/战斗交接都能及时取消。
    this.syncTrack();
    // 获得物品卡片每帧推进：模态/转场时隐藏并暂停（同寝室 available 语义），
    // 放在 hardPaused() 早退之前，任何暂停都不会留下悬着的卡片。
    this.explorePickup?.sync(Math.min(50, Math.max(0, delta)), !this.hardPaused(), this.page);

    // 开幕演出：放在 hardPaused() 早退之前，自己不跑巡逻/机关/宝箱。
    // 注意 update() 里的 `syncMarkersAndBar(false)` 计数有既有护栏（恰好 2 处），
    // 这里只推进演出与视野，不另调它。
    if (this.openingActive) {
      this.updateOpening(Math.min(100, Math.max(0, delta)));
      if (this.ready) this.updateVision(delta);
      return;
    }

    // 引导对话进行中：世界冻结，只推进对话本身（与御膳房同一套逐字/自动）。
    if (this.dialogue) {
      this.updateGuideDialogue(Math.min(100, Math.max(0, delta)));
      if (this.ready) this.updateVision(delta);
      // 这一支提前 return、不再走末尾 syncMarkersAndBar；补一次警觉条收敛，
      // 避免进入对话前一刻为「可见」的条在整段对话里僵在屏幕上（2027-01-03 审查 F2）。
      this.syncExposureBar();
      return;
    }

    // pendingBattle 必须在 hardPaused() 早退**之前**消费：玩家在帧间按 K / 点攻击键时
    // `requestBattle()` 已把 pendingBattle 置上，而 `hardPaused()` 包含它——
    // 若先判 hardPaused 就会永远卡在 pendingBattle=true、不切战斗。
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

    if (!this.worldBusy) {
      this.updateMovement(Math.min(delta, 100));
    } else {
      this.moveSpeed = 0;
      // 冻结期间只让贴图跟随当前姿态：出招冲刺由公共控制器的 tween 在 UPDATE 阶段推进
      // （先于 scene.update），这里不能再 `moveTo(..., false, 0)` 把 pose.walking 清掉。
      this.player.sync();
    }
    this.updateVision(delta);
    this.updateActorModules(delta);
    // 帧内触发（被追上 / 警戒中主动攻击）：enemies.update() 里调 ctx.battle() 设上 pending。
    if (this.pendingBattle && !this.warping) {
      const launch = this.pendingBattle;
      this.pendingBattle = null;
      this.enterBattleWithWarp(launch);
      return;
    }
    this.updateWorldModules(delta);
    this.flushExploreSave();
    this.flushGuideTriggers();
    this.updateNear();
    this.syncMarkersAndBar(false);
  }

  // ------------------------------------------------------------------ 上下文回调

  protected notify(text: string): void {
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
   * 只有**真正改变通行几何**（开门/升桥/拱门/完成改写房间 ASCII）时才换 `room` 引用、
   * 重建白雾并重算视野；开宝箱/转狮/重映这类不改碰撞的变更只写盘 + 收敛标记，
   * 避免每次开箱都重建房间与迷雾。
   */
  protected changed(): void {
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

  /** 重算房间；ASCII 完全一致时保留旧 `room` 引用（返回 false = 几何未变）。 */
  private refreshRoom(): boolean {
    if (!this.state || !this.ctx || !this.room) return false;
    const next = this.createRoom();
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
  protected commitStateNow(): boolean {
    if (!this.state || !this.bag || !this.ctx) return false;
    this.setExploredInState();
    const ok = this.persistState();
    const next = settleExploreCommit(ok, this.time.now, {
      dirty: this.exploreDirty,
      saveAt: this.exploreSaveAt,
      notified: this.saveFailureNotified,
    });
    this.exploreDirty = next.dirty;
    this.exploreSaveAt = next.saveAt;
    this.saveFailureNotified = next.notified;
    if (next.notify) this.notify('进度保存失败，请检查存储空间后重试');
    return ok;
  }

  private flushExploreSave(): void {
    if (!this.exploreDirty) return;
    if (this.time.now < this.exploreSaveAt) return;
    this.commitStateNow();
  }

  protected requestBattle(request: R): boolean {
    this.cancelTracking('battle');
    if (this.hardPaused()) return false;
    if (this.pendingBattle || this.warping) return false;
    // 进战前把已探索格一起落盘；预览不写盘。
    if (!this.commitStateNow()) return false;
    this.pendingBattle = this.createBattleLaunch(request);
    return true;
  }

  protected hardPaused(): boolean {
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
    this.playStepSfx('b', { volume: on ? 0.32 : 0.28, rate: on ? 1.15 : 1.05 });
  }

  private flashSneakHint(text: string): void {
    this.sneakHint.value = text;
    this.sneakHintUntil = this.time.now + SNEAK_HINT_MS;
  }

  protected toggleSneak(): void {
    if (this.hardPaused() || this.worldBusy) return;
    this.cancelTracking('sneak');
    if (this.sneak) {
      this.setSneak(false);
      return;
    }
    if (this.sneakSuppressed()) return;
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
    const { direction, moving, running, speedScale, stickRunning } = this.sampleMovement(
      ix,
      iy,
      keys?.R.isDown === true,
      this.sneak,
      this.joystick?.vector ?? { x: 0, y: 0 },
      this.stickRunning,
      settings.controls.sensitivity,
    );
    this.running = running;
    this.stickRunning = stickRunning;
    this.joystick?.setMode(this.sneak ? 'sneak' : running ? 'run' : 'walk');
    const gaze = this.look.sample(moving, this.lookSide);
    if (this.trackTargetId !== null) {
      if (moving || gaze) {
        // 手动方向键 / 摇杆 / 观察手势：立刻取消跟踪，并按原手动输入逻辑走这一帧（不留幽灵输入）。
        this.cancelTracking('manual');
      } else if (this.trackPlan && this.trackTargetView) {
        this.moveByTracking(deltaMs);
        return;
      }
    }
    const aim = gaze ?? direction;
    if (moving || gaze) this.headingRad = Math.atan2(aim.y, aim.x);
    const facing = facingFromVector(aim.x, aim.y, player.facing);
    if (!moving) {
      // 松开方向后重新武装开局分支阻止：按住不放不会连弹，松开再按才会再拦。
      this.onMovementStopped();
      this.moveSpeed = 0;
      player.moveTo(player.position, facing, false, 0);
      return;
    }
    const speed = this.sneak ? 130 : running ? 380 : 250 * speedScale;
    this.moveSpeed = speed;
    const step = (speed * deltaMs) / 1000;
    const from = player.position;
    const delta = { x: direction.x * step, y: direction.y * step };
    const move = moveWithCollision(this.room, from, delta, this.playerFoot);
    let next: MapPoint = move.position;
    next = this.applyMovementGuard(from, next, delta);
    const distance = gaitDistance(from, next);
    const moved = distance > 0;
    player.moveTo(next, facing, moved, deltaMs);
    if (moved) this.advanceFootsteps(distance);
  }

  protected advanceFootsteps(distance: number): void {
    if (!Number.isFinite(distance) || distance <= 0) return;
    this.stepDistance += distance;
    const stride = (this.sneak ? CROUCH_CYCLE : WALK_CYCLE) / 2;
    if (this.stepDistance < stride) return;
    this.stepDistance %= stride;
    this.stepFlip = !this.stepFlip;
    this.playStepSfx(this.stepFlip ? 'b' : 'a', { volume: 0.16, rate: this.stepFlip ? 1.02 : 0.98 });
  }

  /** 与御膳房同一套有限射程：比视口设计高度远一点，屏幕内全亮、一屏外分段揭开。 */
  private visionRange(): number {
    return getViewportPlan().designHeight * 1.2;
  }

  protected updateVision(dt: number, force = false): void {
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
    // 脚下 2.5 格全向环境光同样会把雾擦亮；必须一并并入 `explored`（只增不减）。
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

  protected updateNear(): void {
    if (this.hardPaused() || this.worldBusy) {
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

  protected interact(): void {
    this.cancelTracking('interact');
    if (this.hardPaused() || this.worldBusy) return;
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

  protected attack(): void {
    if (this.hardPaused() || this.worldBusy) return;
    if (this.trackTargetId !== null) {
      const trackedId = this.trackTargetId;
      const tracked = this.trackEnemies()?.find((enemy) => enemy.id === trackedId) ?? null;
      if (
        !tracked
        || !this.player
        || !this.room
        || !canBackstabTracked(tracked, this.player.position, this.room.tileSize)
      ) {
        // 跟踪中按攻击键只出跟踪目标的背刺：还没走到可偷袭的位置（或目标状态刚变化）时
        // 不出手、绝不退化成普通攻击进战斗，保持跟踪继续跟随。
        this.notify(TRACK_ATTACK_NOT_READY_NOTICE);
        return;
      }
      // 跟踪目标已由 syncTrackFocus() 同步给控制器：先出手（锁定跟踪目标），再收跟踪状态。
      this.performAttack();
      this.cancelTracking('attack');
      return;
    }
    this.cancelTracking('attack');
    this.performAttack();
  }

  protected syncHud(): void {
    const enemies = this.enemyHud;
    if (enemies) {
      const state = enemies.attackState;
      this.attackState.value = state;
      this.attackHidden.value = enemies.attackHidden === true;
      this.attackAvailable.value = !this.attackHidden.value
        && enemies.attackLabel !== null && !enemies.busy && !this.hardPaused();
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
    const ready = this.ready && !this.hardPaused() && !this.worldBusy
      && !this.sneakSuppressed() && canStartSneak(this.room, this.player.position);
    this.sneakReady.value = ready;
    if (this.sneakHint.value !== '' && this.time.now > this.sneakHintUntil) this.sneakHint.value = '';
    this.actionHidden.value = this.warping || this.expelling || this.pendingBattle !== null;
    this.overlayOpen.value = this.mapOpen || this.menuModal?.open === true || this.exitModal?.open === true
      || this.questPanel?.open === true || this.extraOverlayOpen();
    // 「可偷袭」提示音只在可操作帧沿消费：菜单/地图/演出/出招中遮住按钮不消耗也不重置，
    // 回到可操作且仍是背袭态时不重播；真正离开背袭条件再回来才再次提示。
    const hudReady = !this.hardPaused() && !this.actionHidden.value && !this.overlayOpen.value
      && !this.worldBusy;
    this.backstabCue.sync(hudReady, this.attackState.value);
  }

  // ------------------------------------------------------------------ 跟踪（邮件 uid=292）

  /**
   * 跟踪的来源：默认读 `enemyHud` 的三个可选成员（通用敌人控制器 FieldEnemies 已实现）；
   * 不走 `enemyHud` 的场景（自定义 HUD 的御膳房）直接覆写下面三个方法。
   */
  private trackSource(): ExploreEnemyHudView | null {
    return this.enemyHud;
  }

  /** 当前存活普通巡逻敌人的只读快照；返回 null = 此时整图不提供跟踪。 */
  protected trackEnemies(): readonly TrackEnemyView[] | null {
    return this.trackSource()?.trackEnemies?.() ?? null;
  }

  /** 该地图原有「看不见玩家」的状态（伪装/藏身/返场保护/姿态 0），转身入视野判定与之同口径。 */
  protected trackPlayerHidden(): boolean {
    return this.trackSource()?.trackPlayerHidden === true;
  }

  /** 目标转身后玩家落在其视野内：立刻让它进入 `!` 追击态（沿用原巡逻/察觉机制）。 */
  protected forceDiscoverTrackTarget(id: string, player: MapPoint): boolean {
    return this.trackSource()?.forceDiscoverTrackTarget?.(id, player) === true;
  }

  private trackContext(): TrackContext {
    return {
      room: this.room,
      foot: this.playerFoot,
      player: this.player.position,
      tileSize: this.room.tileSize,
      playerHidden: this.trackPlayerHidden(),
    };
  }

  /** HUD「跟踪 / 取消跟踪」键：带点击音，点击切换。 */
  protected onTrackAction(): void {
    audioDirector.playClick();
    this.toggleTracking();
  }

  /** 键盘 T / HUD 共用：跟踪中 → 取消；未跟踪时若有可跟踪目标 → 开启。 */
  protected toggleTracking(): void {
    if (!this.ready || this.hardPaused() || this.worldBusy) return;
    if (this.trackTargetId !== null) {
      this.cancelTracking('manual');
      this.syncTrack();
      return;
    }
    const enemies = this.trackEnemies();
    if (!enemies) return;
    const choice = this.trackPlanner.findTarget(enemies, this.trackContext());
    if (!choice) return;
    this.trackTargetId = choice.enemy.id;
    this.trackTargetView = choice.enemy;
    this.trackPlan = choice.plan;
    this.trackStuckMs = 0;
    // 跟踪自动行走按正常步行速度（250）走；潜行会把它拖慢到 130，先起身（潜行逻辑本身不变）。
    if (this.sneak) this.setSneak(false);
    this.running = false;
    this.stickRunning = false;
    this.look.reset();
    this.syncTrack();
  }

  /**
   * 把当前跟踪目标同步给控制器（可选）：HUD 的攻击锁定/反馈与攻击结算都优先锁定跟踪目标，
   * 避免旁边有更近的其它敌人时「跟踪状态下按偷袭」打到别人。
   * 缺省走 `enemyHud`（`FieldEnemies`）；不走 `enemyHud` 的场景（御膳房）覆写本方法。
   */
  protected syncTrackFocus(): void {
    this.trackSource()?.setTrackTarget?.(this.trackTargetId);
  }

  /** 取消跟踪：停在原地、不再自动跟随；清除跟随规划与卡死计时。 */
  protected cancelTracking(reason: string): void {
    this.lastTrackEndReason = reason;
    if (this.trackTargetId === null && !this.trackActive.value && !this.trackAvailable.value) return;
    this.trackTargetId = null;
    this.trackTargetView = null;
    this.trackPlan = null;
    this.trackStuckMs = 0;
    this.trackActive.value = false;
    this.trackAvailable.value = false;
    this.syncTrackFocus();
  }

  /**
   * 每帧跟踪收敛（`update()` 在 `syncHud()` 之后、早退与移动之前调用）：
   * - 硬暂停 / 世界忙 / 控制器不提供跟踪（伪装、藏身、演出、战斗交接）→ 取消；
   * - 目标消失（被清除/离场）→ 取消；
   * - 目标转身（`gradeAmbush != 'back'`）→ 立即丢失；若玩家此刻在其原视野锥/射程/视线内
   *   （且未被伪装/藏身保护）→ 立刻让目标进入 `!` 追击态，沿用原感叹号/警觉条/追击/进战；
   * - 条件满足 → 生成跟随规划；未跟踪时求可跟踪目标供 HUD 显示「跟踪」键。
   */
  protected syncTrack(): void {
    if (!this.ready || !this.player || !this.room) {
      this.trackActive.value = false;
      this.trackAvailable.value = false;
      this.syncTrackFocus();
      return;
    }
    if (this.hardPaused() || this.worldBusy) {
      this.cancelTracking('state');
      this.trackActive.value = false;
      this.trackAvailable.value = false;
      this.syncTrackFocus();
      return;
    }
    const enemies = this.trackEnemies();
    if (!enemies) {
      this.cancelTracking('unavailable');
      this.trackActive.value = false;
      this.trackAvailable.value = false;
      this.syncTrackFocus();
      return;
    }
    const ctx = this.trackContext();
    if (this.trackTargetId !== null) {
      const target = enemies.find((enemy) => enemy.id === this.trackTargetId) ?? null;
      if (!target || target.caught === true) {
        this.cancelTracking('target-lost');
      } else {
        const distance = Math.hypot(ctx.player.x - target.position.x, ctx.player.y - target.position.y);
        if (distance > TRACK_LOSE_TILES * ctx.tileSize) {
          this.cancelTracking('too-far');
        } else if (!isBehindTarget(target, ctx.player, ctx.tileSize)) {
          const sees = enemySeesPlayerAt(target, ctx.player, ctx.room, ctx.tileSize, ctx.playerHidden);
          this.cancelTracking('turned');
          if (sees) this.forceDiscoverTrackTarget(target.id, ctx.player);
        } else {
          const plan = this.trackPlanner.planFollow(target, ctx);
          if (!plan) {
            this.cancelTracking('unreachable');
          } else {
            this.trackTargetView = target;
            this.trackPlan = plan;
          }
        }
      }
    }
    if (this.trackTargetId === null) {
      const choice = this.trackPlanner.findTarget(enemies, ctx);
      this.trackAvailable.value = choice !== null;
      this.trackActive.value = false;
    } else {
      this.trackAvailable.value = false;
      this.trackActive.value = true;
    }
    this.syncTrackFocus();
  }

  /** 跟踪自动迈步（手动输入已在 `updateMovement` 上游拦截）：自动驾驶后仍走 `applyMovementGuard`。 */
  private moveByTracking(deltaMs: number): void {
    const player = this.player;
    const plan = this.trackPlan;
    const target = this.trackTargetView;
    if (!player || !plan || !target) return;
    this.running = false;
    this.stickRunning = false;
    this.joystick?.setMode('walk');
    const result = this.trackPlanner.step(plan, target, this.trackContext(), deltaMs);
    const from = player.position;
    const guarded = this.applyMovementGuard(from, result.next, {
      x: result.next.x - from.x,
      y: result.next.y - from.y,
    });
    const distance = gaitDistance(from, guarded);
    const moved = distance > 0;
    const facing = facingFromVector(Math.cos(result.facingRad), Math.sin(result.facingRad), player.facing);
    this.headingRad = result.facingRad;
    this.moveSpeed = moved ? TRACK_SPEED : 0;
    player.moveTo(guarded, facing, moved, deltaMs);
    if (moved) {
      this.advanceFootsteps(distance);
      this.trackStuckMs = 0;
      return;
    }
    if (result.arrived) {
      this.trackStuckMs = 0;
      this.onMovementStopped();
      return;
    }
    // 被墙/护栏（含各图的软闸/门禁）挡住且没有进展：累计卡死时长，超过阈值自动取消，避免幽灵跟随。
    this.trackStuckMs += deltaMs;
    if (this.trackStuckMs >= TRACK_STUCK_CANCEL_MS) {
      this.cancelTracking('blocked');
      this.syncTrack();
    }
  }

  /** 跟踪调试读数（验收/调试钩子用；不参与玩法）。 */
  protected trackDebug(): unknown {
    const target = this.trackTargetView;
    const player = this.player;
    const tile = this.room?.tileSize ?? 0;
    const distance = target && player && tile > 0
      ? Math.hypot(target.position.x - player.position.x, target.position.y - player.position.y) / tile
      : null;
    return {
      active: this.trackTargetId !== null,
      targetId: this.trackTargetId,
      available: this.trackAvailable.value,
      visible: this.trackActive.value || this.trackAvailable.value,
      label: trackingActionLabel(this.trackTargetId !== null, true),
      distanceTiles: distance === null ? null : Math.round(distance * 100) / 100,
      targetPhase: target?.phase ?? null,
      targetAlert: target ? Math.round(target.alert * 1000) / 1000 : null,
      targetFacing: target ? Math.round(target.facingRad * 1000) / 1000 : null,
      targetPosition: target
        ? { x: Math.round(target.position.x * 10) / 10, y: Math.round(target.position.y * 10) / 10 }
        : null,
      playerPosition: player
        ? { x: Math.round(player.position.x * 10) / 10, y: Math.round(player.position.y * 10) / 10 }
        : null,
      followPoint: this.trackPlan
        ? { x: Math.round(this.trackPlan.followPoint.x * 10) / 10, y: Math.round(this.trackPlan.followPoint.y * 10) / 10 }
        : null,
      stuckMs: Math.round(this.trackStuckMs),
      lastEndReason: this.lastTrackEndReason,
    };
  }

  /** 当前形态是否禁止潜行（例如以蒋妃样貌行走时）；缺省不抑制。 */
  protected sneakSuppressed(): boolean {
    return false;
  }

  /** 地图专属模态（如结束卡）打开时一并收起底栏；缺省无。 */
  protected extraOverlayOpen(): boolean {
    return false;
  }

  private syncControl(): void {
    const blocked = this.hardPaused() || this.worldBusy;
    if (blocked) {
      this.running = false;
      this.moveSpeed = 0;
      if (this.keys) {
        for (const key of Object.values(this.keys)) if (key.isDown) key.reset();
      }
      this.look.reset();
    }
    this.joystick?.syncEnabled(!blocked);
    // setEnabled 会重显摇杆，显隐必须在启用态收敛后统一应用。
    this.setJoystickVisible(!this.warping && !this.expelling && !this.extraOverlayOpen());
  }

  /** 目标星标 / 屏幕边缘箭头 + 交互金圈 + 警觉条（攻击锁定反馈归公共控制器）。 */
  protected syncMarkersAndBar(syncQuests = true): void {
    const player = this.player;
    if (!player) return;
    const blocked = this.hardPaused() || this.worldBusy;
    if (blocked) {
      this.questMarkers?.hide();
      // 攻击锁定反馈（脚底环/角标/徽标）由公共控制器统一收掉（菜单/地图/转场/演出冻结时）。
      this.hideAttackFeedback();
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
   * 公共顶部警觉条：与御膳房同一组件、同一几何/分档/呼吸/辅助色/危急文案。
   * 开幕/对话/菜单/地图/任务面板/转场/驱逐演出（`hardPaused()`）或敌人出招/被追
   * （`worldBusy`）时收起；善变伪装或让路形态下（巡逻已不认你）所有地图一并收起；
   * 其余自由探索时始终显示（含 0 警觉）。
   */
  protected syncExposureBar(): void {
    const bar = this.alertBar;
    if (!bar) return;
    const enemies = this.enemyHud;
    const value = enemies?.exposure ?? 0;
    const stage = exposureStage({ value, unseenMs: 0 });
    // 用 worldBusy 而不是只认 enemies.busy：DataMapScene 的 worldBusy 还包含 stageLocked /
    // departing / retryBattle。过场锁台（CG、剧情序列）里不收起的话，伪装解除后会把探索期的
    // 红眼警觉条亮在过场/对白上（2027-01-03 审查 F2：养心殿 5-B 揭穿后压住郑卿头顶）。
    const blocked = this.hardPaused() || this.worldBusy;
    const unrecognized = enemies?.disguiseId != null || enemies?.attackHidden === true;
    const visible = this.ready && !!enemies && !blocked && !unrecognized;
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

  /**
   * 现在能不能打开任务面板：冻结态（开幕/对话/转场/菜单/地图/任务面板/战斗交接）、
   * 世界忙（敌人演出/过场）或任一模态置顶时都不行。所有地图共用这一份闸门。
   */
  protected canOpenQuests(): boolean {
    return this.ready && !this.hardPaused() && !this.worldBusy
      && (this.mvvm == null || this.mvvm.modal.top === null);
  }

  /**
   * 每帧收敛任务快照与追踪状态（规则在 `src/story/quests.ts`，这里只转调）。
   * - 当前机关阶段只有一条进行中；默认自动追踪它（`primaryQuestId`）；
   * - 玩家点「停止追踪」后保持关闭，直到再次点亮或重进场景；
   * - 当前条完成后自动续追下一条。
   */
  protected syncQuests(): void {
    const views = this.questViewsForState();
    this.questViews = views;
    const autoId = primaryQuestId(views);
    this.tracking = reconcileTracking(this.tracking, this.mapId, views, autoId);
    const available = this.canOpenQuests();
    this.questsAvailable.value = available;
    const current = trackedQuest(views, this.tracking.trackedId) ?? views.find((row) => row.status === 'active') ?? null;
    this.questSummary.value = available ? current?.detail ?? this.objective.value : this.objective.value;
  }

  /** 左上角目标区 → 任务面板（完成项可回看；只读快照，追踪改动交回 `withManualToggle`）。 */
  protected openQuests(): void {
    if (!this.canOpenQuests()) return;
    this.look.reset();
    this.syncQuests();
    this.questPanel = openQuestPanel(this.mvvm, {
      location: this.locationLabel,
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
    this.joystick = new VirtualJoystick(this, controls, () => this.actionSlots(controls).width, 96, () => {
      const slots = this.actionSlots(controls);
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
      keyboard.on(`keydown-${TRACK_ACTION_KEY}`, this.onTrackKey, this);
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

  /** 桌面 T：切换跟踪 / 取消跟踪（与 HUD「跟踪 / 取消跟踪」键同一入口）。 */
  private onTrackKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    if (this.hardPaused() || this.mvvm.modal.top !== null) return;
    event.preventDefault();
    this.toggleTracking();
  }

  private onAdvanceKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    if (this.mapOpen) {
      event.preventDefault();
      this.closeMap();
      return;
    }
    // 对话进行中：回车/空格补全本页 → 翻页 → 推进（与御膳房「看，飞机！」同一套）。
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
    const exempt = this.controlRegionName ? ['stage-header', this.controlRegionName] : ['stage-header'];
    if (isPointerOnUiControl(this, pointer, exempt)) return;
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
  protected areaMap(): AreaMapController {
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

  protected get mapOpen(): boolean {
    return this.areaMapCtl?.isOpen === true;
  }

  protected closeMap(): void {
    this.areaMapCtl?.close();
  }

  // ------------------------------------------------------------------ 菜单 / 存读档

  private saveAvailability(): SaveAvailability {
    return evaluateSaveAvailability({
      preview: this.preview,
      module: this.saveModule,
      // 开幕演出中由 `cutscene`（先于 `dialogue`/`not-free-roam` 命中）挡住存档：不能把半截演出存成可玩局面。
      phase: 'explore',
      dialogue: this.dialogue !== null,
      performance: this.worldBusy,
      transition: this.warping || this.expelling || this.pendingBattle !== null,
      cutscene: this.openingActive,
      card: false,
      ended: false,
      modalOpen: this.menuModal?.open === true || this.mapOpen,
    });
  }

  protected openMenu(): void {
    if (this.mapOpen) this.closeMap();
    if (this.menuModal?.open === true || this.questPanel?.open === true) return;
    if (!this.ready || this.warping || this.expelling || this.pendingBattle !== null) return;
    this.look.reset();
    // 打开存档菜单前把当前周目（含 explored）落一次盘。
    this.commitStateNow();
    this.menuModal = openGameMenu(this.mvvm, {
      preview: this.preview,
      availability: this.saveAvailability(),
      sceneLabel: this.locationLabel,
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
    if (!this.commitStateNow()) return { ok: false, slot, reason: 'io' };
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
  }

  private async loadSave(save: SaveDataV1): Promise<void> {
    audioDirector.stopAllLoops();
    try {
      await restoreSaveFromScene(this, save, { preview: this.preview });
    } catch (error) {
      console.warn('[explore] 读档失败', error);
      this.notify(saveRestoreErrorMessage(error));
    }
  }

  private openExitConfirm(): void {
    if (this.exitModal?.open === true) return;
    this.exitModal = this.openExitConfirmModal({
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

  private enterBattleWithWarp(launch: B): void {
    if (this.warping || this.warp) return;
    this.cancelTracking('battle');
    this.warping = true;
    this.look.reset();
    this.setSneak(false);
    this.actionHidden.value = true;
    this.page?.setVisible(false);
    this.questMarkers?.hide();
    this.hideAttackFeedback();
    this.highlightRing?.setVisible(false);
    this.alertBar?.hide();
    this.setJoystickVisible(false);
    const runId = this.lifecycle.runId;
    this.warp = playDreamWarp(this, {
      reduced: this.reduced,
      onComplete: () => {
        if (!this.lifecycle.isLive(runId)) return;
        void this.enterBattleScene(launch).catch((error: unknown) => {
          if (!this.lifecycle.isLive(runId)) return;
          console.warn(`[${this.mapId}] 进入战斗失败`, error);
          this.warping = false;
          this.warp = null;
          this.page?.setVisible(true);
          this.setJoystickVisible(true);
          this.onWarpFailed();
          this.syncHud();
        });
      },
    });
  }

  protected setJoystickVisible(visible: boolean): void {
    const joystick = this.joystick as unknown as {
      base?: Phaser.GameObjects.Graphics;
      knob?: Phaser.GameObjects.Graphics;
    } | null;
    joystick?.base?.setVisible(visible);
    joystick?.knob?.setVisible(visible);
  }

  /**
   * 警觉满格被梦域吐回**本次进入时被放下的地方**。
   * 无对白、不等待点击：短白闪 + 短提示，期间 `expelling` 冻结世界并收起警觉条。
   */
  protected handleExpel(): void {
    if (this.warping || this.pendingBattle || this.expelling || !this.ready) return;
    this.cancelTracking('expel');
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
      this.onExpelled();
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

  // ------------------------------------------------------------------ 引导对话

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

  // ------------------------------------------------------------------ 对话面板（与寝室/御膳房同一套）

  protected releaseUiFocus(): void {
    try {
      const focused = this.mvvm.focus.focusedWidget;
      if (focused) this.mvvm.focus.blur(focused);
    } catch {
      // 焦点系统还没挂上（单测/无 UI 场景）时不用管。
    }
  }

  protected startDialogue(lines: readonly DialogueLine[], onDone?: () => void, important = true): void {
    this.cancelTracking('dialogue');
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

  protected handleDialogueEvents(events: readonly DialogueEvent[]): void {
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
          this.onDialogueLine(event);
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

  protected advanceDialogue(): void {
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
   * - 开幕：与自然播完走同一个 `finishOpening('skip')`（幂等、清干净、还控制权）；
   * - 后续引导对话：与自然播完走同一个 `finishDialogue()`（onDone 写进度、收脸与面板）。
   */
  protected skipOpening(): void {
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

  protected cancelAutoAdvance(): void {
    this.reading.cancel();
    this.autoTimer?.remove();
    this.autoTimer = null;
  }

  protected scheduleAutoAdvance(): void {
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

  protected openHistory(): void {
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
    this.cancelTracking('shutdown');
    this.lifecycle.close();
    // 过场清理：清替身/气泡/延时器/攻击控制器，取消可能挂着的定时器；
    // 迟到的 tween/delayedCall 回调第一件事都是 lifecycle.isLive(runId)，不会打进下一轮。
    this.disposeOpeningObjects();
    this.resetMapTransientState();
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
      keyboard.off(`keydown-${TRACK_ACTION_KEY}`, this.onTrackKey, this);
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
    // 获得物品卡片/图标/排队统一收尾。
    destroyExplorePickup(this);
    this.explorePickup = null;
    this.portrait?.destroy();
    this.portrait = null;
    // 逆序销毁模块；每个模块只销毁自己的 GameObject。
    this.destroyMapModules();
    this.questMarkers?.destroy();
    this.questMarkers = null;
    this.highlightRing?.destroy();
    this.highlightRing = null;
    this.alertBar?.destroy();
    this.alertBar = null;
    if (this.preview) this.clearPreviewFogMemory();
    audioDirector.stopAllLoops();
    if (import.meta.env.DEV) {
      delete (window as unknown as Record<string, unknown>)[this.debugGlobalName];
    }
  }

  // ------------------------------------------------------------------ DEV / 预览验收

  protected teleportTo(col: number, row: number): void {
    if (!this.preview && !this.debug) return;
    this.cancelTracking('teleport');
    const tile = this.nearestStandable(Math.round(col), Math.round(row));
    const pos = tileCenter(this.room, tile[0], tile[1]);
    this.player.moveTo(pos, this.player.facing, false, 0);
    this.cameras.main.centerOn(pos.x, pos.y);
    this.updateVision(0, true);
    this.syncMarkersAndBar();
  }

  /** 调试钩子里的 openMap 动作（地图可覆盖）。 */
  protected openMapForDebug(): void {}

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
            this.openMapForDebug();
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
          ...this.debugPreviewActions(),
        }
      : {});
    (window as unknown as Record<string, unknown>)[this.debugGlobalName] = hook;
  }
}

/** 供类型检查/测试确认的通用常量重导。 */
export { NOTICE_MS, REENTRY_GRACE_MS, EXPLORE_SAVE_DEBOUNCE_MS, SNEAK_HINT_MS };
