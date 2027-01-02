import { portraitForSpeaker } from '../story/portraits';
import { StoryControls } from '../ui/story-controls';
import { DialogueReading } from '../ui/dialogue-reading';
import { STICK_DEADZONE, STICK_FINE_MAX, stickResponse } from '../map/core/kitchen-movement';
import { playClock } from '../app/play-time';
import Phaser from 'phaser';
import { ref } from '@phaser-mvvm/core';
import type { Label } from '@phaser-mvvm/widgets';
import { UIScene, type ModalHandle } from '@phaser-mvvm/phaser';

import {
  CH01_ASSET_KEYS,
  CH01_Q_WALK_FRAME,
  CH01_Q_STATIC_SPRITES,
  CH01_Q_WALK_FRAME_COUNT,
  CH01_Q_WALK_SHEETS,
  CH01_ZHOU_PRONE,
  CH01_ZHOU_SIT_RIGHT,
  CH01_ZHOU_STAND_FRAME,
  CH01_ZHOU_STAND_UP,
  PALACE_ASSET_KEYS,
  UI_ICON_KEYS,
} from '../assets/keys';
import { gaitDistance, WALK_CYCLE } from '../actors/gait';
import { PlayerActor } from '../actors/player-actor';
import { Ch01DormRoomView } from '../world/ch01-dorm-room-view';
import { CgOverlay } from '../ui/cg-overlay';
import { EmotionBubble } from '../ui/emotion-bubble';
import { buildCh01Hud, dormFanLayout, INTERACT_BUTTON_WIDTH } from '../ui/ch01-hud';
import { interactHint } from '../ui/interaction-hint';
import { openCh01EndCard, openCh01ExitConfirm, openDormEpilogueCard } from '../ui/ch01-modals';
import { LAYERS, SCREEN_LAYERS } from '../render/layers';
import { enterModule } from '../app/director';
import { SCENE_KEYS } from '../app/scene-keys';
import { applyCamera, getViewportPlan } from '../app/viewport';
import { actionBoxOrigin } from '../ui/control-layout';
import { audioDirector, type LoopHandle } from '../audio/audio-director';
import { typeVoiceForSpeaker } from '../audio/type-voice';
import { controlSettings, autoAdvanceDelay, shakeCamera, shakeScale, resolveReducedMotion, settings, textSpeedFactor } from '../app/settings';
import { saveProgress } from '../app/progress';
import { FieldBag } from '../app/field-bag';
import { DormPickup } from '../ui/dorm-pickup';
import { dormMark, pickupRows } from '../ui/dorm-feedback-model';
import { grantPrepLoot, normalizeRunState, type RunStateV1 } from '../rpg/run-state';
import { SceneLifecycle } from '../app/scene-lifecycle';
import { bgmManager } from '../audio/bgm-manager';
import { SCENE_SILENT } from '../audio/bgm-tracks';
import {
  isStageLaunchContext,
  stageBoolParam,
  stageParam,
  type StageLaunchContext,
} from '../dev/stage-types';
import {
  CH01_DORM_ROOM,
} from '../map/rooms/ch01-dorm';
import { interactableCenter, pickInteractableNear, tileCenter } from '../map/core/room';
import { PLAYER_FOOT } from '../map/player-foot';
import {
  facingFromVector,
  moveWithCollision,
  normalizeDirection,
} from '../map/core/collision';
import type { InteractableDef, MapPoint, RoomDef } from '../map/types';
import {
  CH01_CHAPTER_CARD,
  CH01_NODES,
  CH01_INTERACTABLE_PROMPTS,
  CH01_OBJECTIVES,
  CH01_PREP_LOOT_EMPTY,
  CH01_PREP_LOOT_LINES,
  CH01_PREP_PROMPT,
  CH01_PREP_ZHENG_LINES,
  CH01_PREP_ZHENG_PROMPT,
  DORM_QUESTS,
  dormQuestRows,
  type Ch01InteractableId,
} from '../story/ch01-dorm';
import {
  DORM_BEDSIDE, DORM_BEDSIDE_WALK, DORM_DESK_LIGHT, DORM_DESK_SEAT,
  YANGXIN_DORM_BEDSIDE, YANGXIN_DORM_CARD, YANGXIN_DORM_REVIEW,
} from '../story/ch01-dorm-yangxin';
import {
  NO_TRACKING,
  primaryQuestId,
  questView,
  reconcileTracking,
  trackedQuest,
  withManualToggle,
  type QuestDef,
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
import { DormGuide, dormHint, type DormHint } from '../story/dorm-guide';
import { Spotlight } from '../ui/spotlight';
import { hasSeenTutorial, markTutorialSeen } from '../app/settings';
import { isTouchUi } from '../app/input-mode';
import {
  CH01_AFTER_FINALE,
  CH01_AFTER_HANDOFF,
  CH01_AFTER_INQUIRY,
  type Ch01AfterQuestionId,
} from '../story/ch01-after';
import { firstDarkLineIndex, type DarkBeat } from '../story/ch01-dark-scene';
import {
  CH01_PREP_OPENING,
  prepSnackCounts,
  type Ch01PrepChoiceId,
} from '../story/ch01-prep';
import {
  initialPrepHubState,
  pickPrepChoice,
  prepHubAfterBranch,
  prepHubMenuItems,
  type PrepHubState,
} from '../story/prep-hub';
import {
  initialWakeCgHold,
  reduceWakeCgHold,
  type WakeCgHoldPhase,
} from '../story/ch01-wake-cg';
import { DarkPressureRig } from '../ui/dark-pressure';
import { NamingFxRig } from '../ui/naming-fx';
import { NameRenameFxRig } from '../ui/name-rename-fx';
import {
  initialInquiryState,
  inquiryMenuItems,
  markAsked,
  questionById,
  type InquiryState,
} from '../story/inquiry';
import {
  CH01_PREVIEW_PHASES,
  Ch01Flow,
  endCardRestartData,
  isCh01ResumeData,
  normalizeCh01PreviewPhase,
  type Ch01Event,
  type Ch01PreviewPhase,
  type Ch01ResumeData,
} from '../story/ch01-flow';
import {
  CH01_DREAM_ENTRY_PERFORMANCE,
  CH01_DREAM_FLASH_PERFORMANCE,
  CH01_GETUP_PERFORMANCE,
  CH01_SIT_HEAD_OFFSET,
  CH01_SIT_TILE,
  CH01_STAND_HEAD_CENTER_OFFSET,
  CH01_STAND_UP_SEQUENCE,
  CH01_WAKE_PERFORMANCE,
  CH01_XIAOBAI_OFFSET,
  flashInMs,
  flashOutMs,
  planPerformance,
  prepXiaobaiSpot,
  resolveSittingKey,
  sittingScaleFor,
  standUpFrameAt,
  standUpFramesFromLayout,
  standUpToIdleFadeMs,
  stepDurationMs,
  timelineDurationMs,
  xiaobaiHeadAnchorY,
  type FlashStep,
  type FloatActorStep,
  type FrameSequenceStep,
  type MoveActorStep,
  type PerformanceStep,
  type PerformanceTimeline,
  type SitStep,
  type WalkStep,
} from '../story/ch01-performance';
import { DialoguePlayer, type DialogueEvent } from '../story/dialogue-player';
import { playCutsceneVideo, type CutsceneVideoHandle } from '../ui/cutscene-video';
import { mountFlashOverlay, type FlashOverlayHandle } from '../ui/flash-overlay';
import {
  dialogueLayout,
  DIALOGUE_TYPE_MS,
  reduceStateCues,
  speakerLabelForLine,
  speakerToneForLine,
  stateCuesOfLine,
  type DialogueLine,
  type DialogueStateCues,
  type SpeakerTone,
} from '../story/dialogue';
import { DialogueHistory } from '../story/dialogue-history';
import { openDialogueHistory } from '../ui/history-modal';
import { DialoguePortrait } from '../ui/dialogue-portrait';
import { openGameMenu } from '../ui/game-menu';
import { openStoryChoice } from '../ui/story-choice';
import { TitleCard, GOLD, INK, makeSceneText } from '../ui/cinematic';
import {
  addContactShadow,
  addDustMotes,
  addLightShaft,
  addSoftGlow,
  addVignette,
  sparkBurst,
} from '../ui/fx-kit';
import { addStageFrame, type StageFrameHandle } from '../ui/stage-frame';
import { VirtualJoystick } from '../ui/joystick';
import { isPointerOnUiControl } from '../ui/ui-pointer-guard';
import { routeUiAdvanceKey } from '../ui/ui-key-guard';
import { setPixelTexture } from '../ui/pixel';
import { evaluateSaveAvailability, type SaveAvailability } from '../app/save/save-availability';
import {
  createSaveData,
  readRestorePayload,
  type SaveDataV1,
  type SaveSlotId,
} from '../app/save/schema';
import { writeSlot, type SaveWriteResult } from '../app/save/save-store';
import {
  flowSnapshotFromSave,
  planBgmRestore,
  resolvePlayerRestore,
} from '../app/save/restore-plan';
import { restoreSaveFromScene, saveRestoreErrorMessage } from '../app/save/load';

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

const BASE_ROOM = CH01_DORM_ROOM;
const WALK_SPEED = 140;

/**
 * 角色显示缩放：Q 版帧 160×400，人物高 371，取素材声明的 `CH01_ZHOU_STAND_FRAME.displayScale`
 * （= 0.682 × 0.9 = 0.6138，屏显高约 228）。坐姿/起身各用自己的 `displayScale`，
 * 三者底边都是 394，见 `src/assets/keys.ts`。
 * `headOffset` 是头顶到脚底的设计像素，必须跟着一起缩，否则表情气泡会飘在头顶上方。
 * 脚盒 `PLAYER_FOOT` 是碰撞用的，不跟缩放走（缩了会让窄过道更难走）。
 */
const PLAYER_SCALE = CH01_ZHOU_STAND_FRAME.displayScale;
const PLAYER_HEAD_OFFSET = 232;

/**
 * 坐姿图脚底相对脚底坐标的偏移。
 *
 * 椅子占位图自带椅脚，脚底贴地即 offset 0；正式坐地素材若有裙摆/腿的余白再调。
 * （坐姿的**缩放**：正式素材取 `CH01_ZHOU_SIT_RIGHT.displayScale`，其余回退贴图由
 * `sittingScaleFor(贴图源图高)` 按 `CH01_SIT_DISPLAY_HEIGHT` 换算，见 `create()`。）
 */
const ZHOU_SIT_OFFSET_Y = 0;

/**
 * 小白漂浮步骤的锚点 → 目标 y（世界坐标）。
 *
 * 键就是 `FloatActorStep['anchor']`：以后加「贴着肩膀 / 心口」这类锚点，这里少写一个键
 * 会直接 typecheck 失败，不会静默飘到脚底。
 *
 * 头高与 `prepXiaobaiSpot()` 同源（都走 `xiaobaiHeadAnchorY`），别在两边各写一份减法。
 */
const XIAOBAI_FLOAT_ANCHOR_Y: Record<FloatActorStep['anchor'], (feetY: number) => number> = {
  head: (feetY) => xiaobaiHeadAnchorY(feetY),
};

/**
 * 进入 prep 时小白从旧位置滑到锚点的时长（ms）。
 *
 * 只影响「已经在画面里」的那条路；读档/减弱动效是直接落位。
 * 保持短：这段时间里 `startXiaobaiBob()` 会主动让位（见 `prepSettle`）。
 */
const PREP_XIAOBAI_SETTLE_MS = 260;
/**
 * 任务目标点指向小白时，从她的精灵中心下移多少（设计 px）。
 *
 * 小白是浮空的（`img.char.xiaobai` 原点是中心、缩放 0.45），直接指精灵中心等于指她的脸；
 * 追踪标记按目标点定位，往下挪半个身子才像「去她脚下」。
 */
const XIAOBAI_GUIDE_FOOT_OFFSET = 42;

/**
 * 第一章第一节 · 寝室。
 *
 * 世界层用原生 Phaser（房间图 + 角色 + 交互提示）；HUD/对话/按钮用 Compose。
 * 剧情只从 `Ch01Flow` 取事件，场景不写台词。
 */
export class Ch01DormScene extends UIScene {
  private flow!: Ch01Flow;
  private room: RoomDef = BASE_ROOM;
  private roomView: Ch01DormRoomView | null = null;
  private player: PlayerActor | null = null;
  private xiaobai: Phaser.GameObjects.Image | null = null;
  /** 小白的上下漂浮；移动位置前必须停掉，否则两个 tween 会抢同一个 y。 */
  private xiaobaiBob: Phaser.Tweens.Tween | null = null;
  /** 压迫收尾后「恢复常态浮动」的延时器：新一轮压迫/重开必须撤掉，否则会跟 rig 抢位置。 */
  private xiaobaiBobResume: Phaser.Time.TimerEvent | null = null;
  /**
   * 准备阶段「小白滑到锚点」的补间。
   *
   * 它在跑的时候不许起 bob：两条 tween 同时改 y，落点就不确定了。
   * 收尾/重开/切场都要 remove 并置空（场景实例会被 `restart()` 复用）。
   */
  private prepSettle: Phaser.Tweens.Tween | null = null;
  /**
   * 表演走位的 tween。
   *
   * 必须持引用：sit 步骤和 walk tween 在同一 tick 结束（Clock 先于 TweenManager），
   * 进 sit 时要主动停掉它，否则最后一帧还是会 `moveTo()` 挪脚/刷新贴图。
   */
  private walkTween: Phaser.Tweens.Tween | null = null;
  /** 表演进行中：屏蔽移动/交互，也不推进对话逐字。 */
  private performing = false;
  private performanceTimers: Phaser.Time.TimerEvent[] = [];
  /**
   * 起身末帧 → 侧面 idle 之间的**可选**极短过渡图层（当前用不上，见下）。
   *
   * 两张图的朝向和画布基准已完全一致，正常路径是硬切（`standUpToIdleFadeMs()` 返回 0），
   * 不会建这一层。只有真机上硬切仍闪 1 帧、把常量调到 ≤40ms 时才会出现；届时它盖在
   * 起身末帧之上，alpha 到 1 之后主角才切 idle 贴图。淡完立即销毁，退出/重开兜底。
   */
  private standUpCrossFade: Phaser.GameObjects.Image | null = null;
  /** 全屏白光层（DOM，盖住 HUD）；结束后必须移除，不能留白影。 */
  private flashOverlay: FlashOverlayHandle | null = null;
  private flashStep: FlashStep | null = null;
  /**
   * `flash.handoff` 的白场淡出时长：寝室不淡出，`beginPalace` 在切场之后用这个值淡出。
   * 为 0 表示没有交接中的白场。
   */
  private flashHandoffOutMs = 0;
  /** 入梦表演只跑一次（dream 空节点可能被重入）。 */
  private dreamPerformanceDone = false;
  /**
   * 战后醒来 CG 的停帧门（纯逻辑在 `src/story/ch01-wake-cg.ts`）。
   *
   * 2026-12-03 用户要求：CG 要一直停在屏幕上，**直到用户点击**才演坐起。
   * 首句打完只 `arm`（不推进、不排自动播放），下一次点击才 `perform`；
   * 「跳过」走 `release`（清标记、收 CG、坐姿回站立）。自动播放 / reduced-motion 都不能绕过。
   */
  private wakeCgHold: WakeCgHoldPhase = 'idle';
  /** 战后表演开始后不再让 `cg: wake` 把画面盖回去，否则起身动画看不见。 */
  private suppressWakeCg = false;
  /** 靠近可交互物时套在地上的金圈（2026-12-12 起世界里的交互提示只剩这一圈）。 */
  private highlightRing: Phaser.GameObjects.Ellipse | null = null;
  private pickup: DormPickup | null = null;
  private readonly checked = new Set<string>();
  private objectMarks: { id: string; at: MapPoint; diamond: Phaser.GameObjects.Text; repeat: Phaser.GameObjects.Container }[] = [];
  /**
   * 任务追踪 + 两种目标标记（2026-12-11 邮件 uid=255 第 3 条；2026-12-12 邮件 256 第 2 条换成星标/箭头）。
   *
   * 与御膳房同一套：`questViews` 每帧按当前进度重建（文案在 `src/story/ch01-dorm.ts`），
   * `tracking` 是 `src/story/quests.ts` 的状态机，标记只画「正在追踪的任务」的目标。
   */
  private questViews: readonly QuestView[] = [];
  private tracking: TrackingState = NO_TRACKING;
  private questPanel: QuestPanelHandle | null = null;
  private readonly questSummary = ref('');
  private questFeedback: QuestFeedback | null = null;
  /** 这一刻能不能开任务面板（HUD 用它决定左上角目标区是卡片还是普通文字）。 */
  private readonly questsAvailable = ref(false);
  /**
   * 追踪标记（2026-12-12 邮件 256 第 2 条：目标在屏内 → 头顶黄色五角星；出屏 → 边界蓝箭头）。
   *
   * 与御膳房共用 `src/ui/quest-marker.ts`；寝室的星标是世界坐标，箭头自己钉屏幕。
   */
  private questMarkers: QuestMarkers | null = null;
  private guide!: DormGuide;
  private guideStep: DormHint | null = null;
  private missingGuide: DormHint | null = null;
  private spotlight!: Spotlight;
  private prepLootDone = { bed: false, desk: false };
  private cg: CgOverlay | null = null;
  private emotionBubble: EmotionBubble | null = null;
  private emotionHoldUntil = 0;
  /** 郑卿的呼噜：登记在 audioDirector 的循环表里，退出/重开时统一收尾。 */
  private snore: LoopHandle | null = null;
  /**
   * 战后「从宫殿逃出之后」这一段是**多段剧本**，不是一条直线。
   *
   * - `intro`：醒来 + 编号之争，说完进提问菜单；
   * - `branch`：某个提问分支，说完回到菜单；
   * - `closing`：三个都问完后的收尾段（含黑屏胁迫与衔接段），说完才 `nodeCompleted()`。
   *
   * 只有 `closing` 才允许把流程推进到结束卡，其余两段都必须先回到菜单。
   */
  private afterStage: 'intro' | 'branch' | 'closing' = 'intro';
  /** 提问菜单的纯状态（问过哪些）；唯一判定在 `src/story/inquiry.ts`。 */
  private afterInquiry: InquiryState<Ch01AfterQuestionId> = initialInquiryState();
  /**
   * 准备阶段「出发前枢纽」的纯状态（菜单 / 分支 / 出发）。
   *
   * 与战后提问菜单**刻意不同**：三个选项始终都在、问过不消失（`src/story/prep-hub.ts`）。
   * 选项状态不进存档：读档回来再谈一次，菜单从三选项重来。
   */
  private prepHub: PrepHubState = initialPrepHubState();
  /**
   * 当前正在播的 prep 枢纽段落：
   * - `opening`：小白开场句，说完出三选项菜单；
   * - `branch`：选项 1/2 的分支，说完**回同一个菜单**；
   * - `ready`：选项 3 的出发句，说完走白闪 + `finishPrep()`。
   *
   * `null` = 不在枢纽剧本里（例如 prep 里「看看郑卿」的短句、战利品对话），
   * `finishDialogue()` 不能把它们误当成枢纽收尾。
   */
  private prepScript: 'opening' | 'branch' | 'ready' | null = null;
  /** 提问菜单的模态句柄；非空 = 菜单开着。 */
  private choiceModal: ModalHandle | null = null;
  /**
   * 黑屏演出的压黑块（「场景突然变成全黑，只有周全和小白存在」）。
   *
   * 夹在迷雾（500）之上、角色（1000）之下：地板/床/家具全黑，角色与小白仍可见。
   * 表现型 cue，跳过不补演；但收尾时 `finishDialogue()` 会无条件清掉。
   */
  private blackoutRect: Phaser.GameObjects.Rectangle | null = null;
  /**
   * 战后黑场胁迫段的表现层（小白压制周全）：低频、心跳、暗角、夹紧、丝线、符环。
   *
   * 只在台词 cue `dark` 第一次出现时建；`finishDialogue()`（含跳过）与 SHUTDOWN 都收尾。
   */
  private dark: DarkPressureRig | null = null;
  /**
   * 趴地贴图（压迫把人压到地上）；`finishDialogue()` / SHUTDOWN 一律清掉。
   *
   * 素材缺失（`zhou_prone` 没打进包）时整段退回站立，不阻断剧情。
   */
  private proneSprite: Phaser.GameObjects.Image | null = null;
  /** 趴姿的抖动/喘气 tween；切换姿势先 kill，别让两条 tween 抢同一个 y。 */
  private proneTween: Phaser.Tweens.Tween | null = null;
  /** 惨叫拍之后「压趴下」的延时器；跳过/收尾/快进都要能取消，否则它会在结束卡背后补建趴姿。 */
  private collapseTimer: Phaser.Time.TimerEvent | null = null;
  /** 这一轮对话里有没有「说完就起身」的行，以及它的行号。 */
  private getUpPending = false;
  private getUpIndex = -1;
  /** 起身前的 90ms「撑地」窗口到整段起身演出结束前，锁住对话推进。 */
  private getUpLock = false;
  private getUpTimer: Phaser.Time.TimerEvent | null = null;
  /** 预览 `phase=dark`：直接从黑场胁迫那一拍开始，方便单点看这段演出。 */
  private previewDark = false;
  /** 预览 `phase=naming`：直接从「行吧。不过，你得答应我三个条件。」开始。 */
  private previewNaming = false;
  /**
   * 命名段的光雾运算演出（`fx: 'naming' / 'naming-collapse' / 'naming-settle'`）。
   *
   * 表现型：跳过不补演；但**已经建出来的图层**必须收干净，
   * `finishDialogue()` / 跳过 / SHUTDOWN 都 `destroy()`。
   */
  private namingFx: NamingFxRig | null = null;
  /**
   * 说话人名字改名演出（`fx: 'rename'`：白色小精灵 → 小白，白光划过 + 马赛克渐变）。
   *
   * 表现型：跳过不补演；但图层与「藏起来的真字」必须收干净，
   * `clearDialoguePanel()` / `finishDialogue()` / `finishPrep()` / SHUTDOWN 都 `destroy()`。
   */
  private nameFx: NameRenameFxRig | null = null;
  /** 对话面板左上角那个说话人标签（`rename` 演出的锚点，面板重建时会换）。 */
  private speakerNameLabel: Label | null = null;
  /** 准备阶段（命名完的自由活动）：玩家此刻是否站在小白身边。 */
  private nearXiaobai = false;
  /**
   * 准备阶段：玩家是否站在郑卿床边。
   *
   * 优先级固定为「床/桌翻找 > 小白 > 郑卿」：前两者是 prep 的既有交互，
   * 床边的短句只是可重复看的补充，不能把它们挤掉（见 `updateNearPrep`）。
   */
  private nearPrepZheng = false;
  private pendingPrepLoot: 'bed' | 'desk' | null = null;
  private bgmStarted = false;
  private card: TitleCard | null = null;
  private cardTimer: Phaser.Time.TimerEvent | null = null;
  /** 舞台框：寝室上下留白的墨色底板与鎏金界框。 */
  private stageFrame: StageFrameHandle | null = null;
  private ambientFx: Phaser.GameObjects.GameObject[] = [];
  private joystick: VirtualJoystick | null = null;
  private keys: MovementKeys | null = null;
  private dialogue: DialoguePlayer | null = null;
  /**
   * 对话立绘：每句台词按 `src/story/portraits.ts` 的对位表换脸。
   *
   * 场景实例会在 `restart()` 后复用，所以 SHUTDOWN 里必须 `destroy()`、`create()` 里重建，
   * 不能留一个握着已销毁贴图的旧对象。
   */
  private portrait: DialoguePortrait | null = null;
  /**
   * 当前这段对话的完整台词。
   *
   * 「跳过」时玩家从没显示过后面的行，但**状态型 cue**（BGM 等）仍然必须生效，
   * 所以必须留着这份数据，在 `finishDialogue()` 里按游标补算（见 `flushStateCues()`）。
   */
  private dialogueLines: readonly DialogueLine[] = [];
  /**
   * 第一条「状态型 cue 还没生效」的行索引。
   *
   * 每显示一行就前进一步；跳过/自然结束时从这里归约到末尾，补完即置为 `lines.length`。
   * 有了游标，`finishDialogue()` 可以重复调用（幂等），也不会把已经生效的 cue 再补一遍。
   */
  private stateCueCursor = 0;
  /** 手机 CG 的全屏播放句柄；非空时屏蔽场景输入。 */
  private cutscene: CutsceneVideoHandle | null = null;
  /**
   * 手机 CG 本轮流程只播一次（同一节点被重入时不重复播）。
   *
   * 每轮 `create()` 归零：读档/重看本节会重新走过手机节点，那时 CG 必须重新播，
   * 否则会从「CG 之后」的半截台词开始。
   */
  private phoneCutsceneSeen = false;
  /**
   * 场景实例的生命周期闩。
   *
   * **不能在 SHUTDOWN 里裸存一个布尔**：`scene.restart()`（读档）复用同一个场景实例，
   * 字段不会重置，`shuttingDown` 一旦为真就永久吞掉之后所有异步回调
   * （2026-11-18 手机 CG 播完不接小白台词）。这里每轮 `create()` 用 `beginRun()` 换 runId，
   * 异步回调先 `isLive(runId)`。见 `src/app/scene-lifecycle.ts`。
   */
  private readonly lifecycle = new SceneLifecycle();
  private deferred: Ch01Event[] = [];
  private near: InteractableDef | null = null;
  private lastTyped = 0;
  /** 走了多少设计像素播下一次脚步；两只脚交替。 */
  private stepDistance = 0;
  private stepFlip = false;
  private cardVisible = false;
  private transitioning = false;
  private ended = false;
  private preview = false;
  private bag!: FieldBag;
  private previewPhase: Ch01PreviewPhase = 'opening';
  private resumeMode: 'start' | Ch01ResumeData['resume'] = 'start';
  private evening: 'afterYangxin' | 'yangxinDone' | null = null;
  private incomingRun: RunStateV1 | undefined;
  private seed = 1;
  private debug = false;
  private exitModal: ModalHandle | null = null;
  private historyModal: ModalHandle | null = null;
  /** 右上角图标菜单（音量 / 返回标题 / 读档 / 存档）。打开期间暂停对话推进。 */
  private menuModal: ModalHandle | null = null;
  /** 读档进来的存档；null = 普通启动。 */
  private restore: SaveDataV1 | null = null;
  /**
   * BGM 已按存档显式恢复（状态型 cue）。
   *
   * 置位后 `startExploreAudio()` 不能再调 `applySceneBinding()`——场景绑定是「默认曲」，
   * 会把存档里的《危机来临》顶回校园日常（740ec3d/ede0145 的同类坑）。
   */
  private restoredBgm = false;
  /** 自动播放的推进计时器；同一时刻只允许一个。 */
  private autoTimer: Phaser.Time.TimerEvent | null = null;
  /** 已经写进对话记录的行号，避免分页/重绘时重复收录。 */
  private historyLineIndex = -1;
  private readonly history = new DialogueHistory();

  private get reduced(): boolean {
    return resolveReducedMotion();
  }

  private readonly objective = ref<string>(CH01_OBJECTIVES.wakeZheng);
  private readonly dialogueVisible = ref(false);
  private readonly story = new StoryControls();
  private readonly reading = new DialogueReading(
    this, () => this.dialogueVisible.value, () => this.advanceDialogue(), () => this.autoTimer,
  );
  private readonly dialogueSpeaker = ref('');
  /** 当前这句的稳定角色 id（小白的名字会变，声线与立绘认这个）。 */
  private dialogueRole: DialogueLine['role'] | null = null;
  private readonly dialogueTone = ref<SpeakerTone>('default');
  private readonly dialogueText = ref('');
  private readonly dialogueHint = ref('继续');
  private readonly dialoguePageIndex = ref(0);
  private readonly largeDialogue = ref(false);
  private readonly dialoguePageCount = ref(1);
  private readonly interactLabel = ref('交互');
  private readonly interactAvailable = ref(false);
  private readonly cardActive = ref(false);
  /**
   * 表演进行中：HUD 走单独分支，**整块不画**「交互」按钮与提示。
   *
   * 只看 `interactAvailable` 不够——那只是 disabled，灰按钮还会挂在右下角（t27 反馈）。
   */
  private readonly performanceActive = ref(false);
  /** 选项菜单打开中：底部 HUD 留空，不露出「交互」灰按钮。 */
  private readonly choiceActive = ref(false);

  constructor() {
    super(SCENE_KEYS.ch01Dorm);
  }

  init(data: unknown): void {
    const context: StageLaunchContext | null = isStageLaunchContext(data) ? data : null;
    // `scene.restart(data)` / `enterModule` 传的是普通对象时没有 stageId，过不了
    // `isStageLaunchContext` 的校验。这里补认 `preview` / `seed` 标记（与御膳房一致），
    // 否则「重看本节」这类 restart 会把自己当成正式流程、写掉玩家进度。
    const plain =
      context === null && data !== null && typeof data === 'object'
        ? (data as { preview?: unknown; seed?: unknown; run?: unknown })
        : null;
    const plainSeed = typeof plain?.seed === 'number' && Number.isFinite(plain.seed) ? plain.seed : 1;
    this.preview = context?.preview === true || plain?.preview === true;
    this.incomingRun = this.preview ? normalizeRunState(plain?.run) ?? undefined : undefined;
    this.debug = context ? stageBoolParam(context, 'debug', false) : false;
    this.seed = context?.seed ?? plainSeed;
    this.resumeMode = context === null && isCh01ResumeData(data) ? data.resume : 'start';
    /**
     * 读档：`{ restore: SaveDataV1 }` 由 `restoreSaveFromScene()` 统一投递。
     *
     * 读档一定落在自由探索，所以把 `resumeMode` 掰成 `'explore'`：
     * - 不会走「睡觉戏静场 + 呼噜」的开场分支（`isOpening()` 为假）；
     * - 真正的细粒度状态由传给 `Ch01Flow` 的 `snapshot` 恢复（目标/叫醒/手机）。
     */
    this.restore = readRestorePayload(data);
    if (this.restore) this.resumeMode = 'explore';

    const rawPhase = context ? stageParam(context, 'phase') : undefined;
    this.previewPhase = normalizeCh01PreviewPhase(rawPhase);
    this.evening = this.restore?.flags.yangxinDone === true || this.resumeMode === 'yangxinDone'
      ? 'yangxinDone'
      : this.resumeMode === 'afterYangxin' || this.previewPhase === 'afterYangxin' ? 'afterYangxin' : null;
    // `phase=dark` 归一成 after（流程从战后节点放），但场景要记住「直接跳到黑场那一段」。
    this.previewDark = rawPhase === 'dark';
    // `phase=naming` 同理：从「行吧。不过，你得答应我三个条件。」开始。
    this.previewNaming = rawPhase === 'naming';
    if (rawPhase !== undefined && !CH01_PREVIEW_PHASES.includes(rawPhase as Ch01PreviewPhase)) {
      console.warn(`[ch01-dorm] 未知 phase=${rawPhase}，回退 opening`);
    }
  }

  override create(): void {
    this.resetState();
    applyCamera(this);
    this.cameras.main.setBackgroundColor('#05060a');
    this.portrait = new DialoguePortrait(this, this.reduced);

    this.createWorld();
    // 读档的落点在玩家创建之后、第一次 `update()` 之前：不会有「先站在出生点再瞬移」的一帧。
    this.applyRestoredPlayer();
    super.create();
    this.reading.bind(() => !this.cg?.currentKey && !this.blackoutRect && !this.dark?.isActive);
    audioDirector.attach(this);
    // 默认绑定是校园日常《午后小憩》（见 `bgm-tracks.ts` 的 SCENE_BGM）；只有「睡觉戏」开场
    // 明确静场（只有呼噜声），进探索时再由 startExploreAudio 切曲。
    bgmManager.enterScene(this, this.isOpening() ? SCENE_SILENT : undefined);
    // 状态型 cue：`enterScene()` 只还原了「场景默认曲」，存档里的那首必须显式补上。
    this.applyRestoredBgm();
    if (this.isOpening() || this.evening === 'afterYangxin') this.startSnore();
    if (this.evening === 'afterYangxin') {
      this.cameras.main.fadeIn(this.reduced ? 180 : 620, 255, 252, 238);
      audioDirector.playSfxAt(PALACE_ASSET_KEYS.sfx.gasp, { volume: 0.36 });
    } else this.cameras.main.fadeIn(this.reduced ? 220 : 460, 5, 6, 10);

    this.flow = new Ch01Flow({
      resume: this.resumeMode,
      previewPhase: this.previewPhase,
      ...(this.restore ? { snapshot: flowSnapshotFromSave(this.restore) ?? undefined } : {}),
    });

    this.installInput();
    this.installDebugHook();
    this.spotlight = new Spotlight(this);
    this.guide = new DormGuide(
      id => hasSeenTutorial(id, this.preview),
      id => markTutorialSeen(id, { preview: this.preview }),
    );
    if (this.restore && !this.evening) this.guide.loot(this.bag.read());
    this.time.delayedCall(360, () => {
      if (this.transitioning) return;
      this.handleEvents(this.flow.start());
      this.syncControls();
    });
  }

  override update(_time: number, delta: number): void {
    const available = this.canOpenQuests();
    const dt = Math.min(50, Math.max(0, delta));
    const free = !this.evening && available && this.joystick?.isEnabled && settings.dormHints;
    if (!free && !this.questPanel?.open) this.showGuide(null);
    // 任务追踪标记每帧在这里收敛：后面所有暂停分支都提前 return，
    // 只有放在最前面才能保证「任何一种暂停都一定收掉标记」。
    this.syncQuestMarkers();
    this.pickup?.sync(dt, available, this.page, this.player?.position.y ?? 0);
    if (!available) {
      this.highlightRing?.setVisible(false);
      this.syncPrepMarkers();
    }
    // 任务面板是模态：世界整块冻住（对话逐字/表演/移动都不走），关掉后从原状态继续。
    if (this.questPanel?.open === true) {
      this.player?.sync();
      return;
    }
    // 菜单打开 = 游戏暂停：不推进逐字、不跑表演、不吃移动。
    if (this.menuModal?.open === true) {
      this.player?.sync();
      return;
    }
    /**
     * 选项菜单（战后提问 / 准备阶段的出发前枢纽）同样是模态：开着时世界不动。
     *
     * prep 是自由活动阶段，菜单又出现在小白身边——不挡住的话，玩家可以在模态后面
     * 走动、甚至按交互在模态背后开一段战利品对话。
     */
    if (this.choiceModal?.open === true) {
      this.player?.sync();
      return;
    }
    // 表演期间不要 sync：起身/坐下是直接改 sprite 的 y/scale，sync 会把它们重置。
    if (this.performing) return;
    if (this.cardVisible) {
      this.player?.sync();
      return;
    }
    if (this.dialogue) {
      const holdingEmotion = this.time.now < this.emotionHoldUntil;
      if (this.reading.pressed || this.story.blocked || this.historyModal?.open) return;
      if (!holdingEmotion && this.wakeCgHold === 'idle' && this.story.due(dt)) {
        this.advanceDialogue();
        return;
      }
      this.handleDialogueEvents(this.dialogue.tick(holdingEmotion ? 0 : dt));
      return;
    }
    if (this.isFreeRoam() && !this.transitioning && !this.ended && (!this.guideStep || this.guideStep === 'dorm.move')) {
      this.updateMovement(dt);
    }
    this.updateNear();
    if (free) {
      const step = this.guide.next(this.flow.state.phase === 'prep',
        this.near?.id === 'zheng' && !this.flow.state.talkedZheng);
      this.showGuide(step === this.missingGuide ? null : step);
      this.joystick?.showGesture(this.guideStep === 'dorm.move' && isTouchUi()
        ? this.reduced ? 1 : Math.min(1, (this.time.now % 1450) / 1000) : null);
    }
  }

  /** 只有目标接受输入。移动照常走碰撞；任务面板里的两步不依赖已暂停的世界更新。 */
  private showGuide(step: DormHint | null): void {
    if (step === this.guideStep) return;
    this.guideStep = step;
    if (!step) {
      this.spotlight.hide();
      this.joystick?.showGesture(null);
      return;
    }
    const current = primaryQuestId(this.questViews);
    const text = dormHint(step, isTouchUi(), this.tracking.trackedId === current);
    const keys = ['Enter', 'Space'];
    const onMissing = () => {
      // 控件缺失时放行本轮，不把未完成的操作写入设备记录。
      this.missingGuide = step === 'quest.list' || step === 'quest.detail' ? 'dorm.quests' : step;
      this.showGuide(null);
    };
    switch (step) {
      case 'dorm.move': {
        const directions: Record<string, readonly [number, number]> = {
          KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
          KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
        };
        this.spotlight.show({
          target: () => this.joystick?.guideBounds ?? null, text, onMissing,
          onDrag: (dx, dy) => this.joystick?.guideDrag(dx, dy),
          onRelease: () => this.joystick?.guideRelease(),
          keys: Object.keys(directions),
          onKey: (code, down) => {
            const direction = directions[code];
            if (!direction || !down) return;
            this.joystick?.guideDrag(direction[0] * 96, direction[1] * 96);
            this.updateMovement(16);
            this.joystick?.guideRelease();
          },
        });
        break;
      }
      case 'dorm.quests':
        this.spotlight.show({ target: 'stage-header-objective', text, keys, onMissing, onActivate: () => this.openQuests() });
        break;
      case 'quest.list':
        this.spotlight.show({ target: `quest-row:${current}`, text, keys, onMissing, onActivate: () => {
          if (!current || !this.questPanel?.open) return;
          this.questPanel.openDetail(current);
          this.showGuide('quest.detail');
        } });
        break;
      case 'quest.detail':
        this.spotlight.show({ target: 'quest-close', text, keys, onMissing, onActivate: () => {
          if (this.questPanel?.view !== 'detail') return;
          this.guide.complete('quest.detail');
          this.questPanel.close();
        } });
        break;
      case 'dorm.zheng':
        this.spotlight.show({ target: 'explore-interact', text, keys: [...keys, 'KeyE'], onMissing, onActivate: () => this.interact() });
        break;
      case 'dorm.menu':
      case 'dorm.loot':
        this.spotlight.show({ target: 'stage-header-menu', text, keys, onMissing, onActivate: () => this.openMenu() });
        break;
    }
  }

  protected content(): void {
    buildCh01Hud({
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
      cardActive: this.cardActive,
      performanceActive: this.performanceActive,
      choiceActive: this.choiceActive,
      onSpeakerLabel: (label) => {
        this.speakerNameLabel = label;
      },
      onMenu: () => {
        audioDirector.playClick();
        this.openMenu();
      },
      onSkipDialogue: () => {
        audioDirector.playClick();
        if (this.performing) return;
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
      onQuests: () => {
        audioDirector.playClick();
        this.openQuests();
      },
      questSummary: this.questSummary,
      questsAvailable: this.questsAvailable,
    });
  }

  protected override onBack(): boolean {
    if (this.ended) return true;
    this.openExitConfirm();
    return true;
  }

  private resetState(): void {
    this.bag = new FieldBag(this.preview, undefined, this.restore?.run ?? this.incomingRun);
    /**
     * 每轮 `create()` 第一次调这里：先开一轮新的运行。
     *
     * 必须放在最前面——`scene.restart()`（读档/重看本节）复用的是同一个场景实例，
     * 上一轮 SHUTDOWN 的收尾标记不清掉，这一轮的所有异步回调都会被误判成「已关闭」。
     */
    this.lifecycle.beginRun();
    this.flow = null as unknown as Ch01Flow;
    this.room = BASE_ROOM;
    this.dialogue = null;
    this.dialogueLines = [];
    this.stateCueCursor = 0;
    // 本轮还没看过手机 CG：读档/重看本节重走手机节点时要重新播（见字段注释）。
    this.phoneCutsceneSeen = false;
    this.deferred = [];
    this.near = null;
    this.pendingPrepLoot = null;
    this.lastTyped = 0;
    this.cardVisible = false;
    this.transitioning = false;
    this.ended = false;
    this.exitModal = null;
    this.historyModal = null;
    this.menuModal = null;
    // 战后多段剧本 / 提问菜单：每轮重开都要回到第一段，菜单与黑屏不能带进新一轮。
    this.afterStage = 'intro';
    this.afterInquiry = initialInquiryState();
    // 准备阶段枢纽：每轮重开都回到「开场句 → 三选项」，选项状态不跨局（也不进存档）。
    this.prepHub = initialPrepHubState();
    this.prepScript = null;
    this.choiceModal?.close('scene');
    this.choiceModal = null;
    this.choiceActive.value = false;
    // 注意：不要在这里清 `restore`——`init()` 先于 `create()` 读到它，而 `create()` 开头就会
    // 调 `resetState()`；清掉等于读档被静默降级成普通「继续游戏」。
    this.restoredBgm = false;
    this.autoTimer?.remove();
    this.autoTimer = null;
    this.history.clear();
    this.historyLineIndex = -1;
    // 压迫演出（暗角/黑边/丝线/循环音/心跳定时器/角色构图）不能带进下一轮。
    // 必须在 player/xiaobai 置空**之前** destroy：rig 的收尾要同步还原它们。
    this.dark?.destroy();
    this.dark = null;
    this.xiaobaiBobResume?.remove(false);
    this.xiaobaiBobResume = null;
    this.xiaobaiBob?.remove();
    this.xiaobaiBob = null;
    this.roomView = null;
    this.player = null;
    this.xiaobai = null;
    this.prepSettle?.remove();
    this.prepSettle = null;
    this.walkTween = null;
    // 起身过渡层只在极短融合时存在（当前 0ms 不建）；重开本节时兜底清掉，别留一张浮空贴图。
    this.standUpCrossFade?.destroy();
    this.standUpCrossFade = null;
    this.performing = false;
    for (const timer of this.performanceTimers) timer.remove();
    this.performanceTimers = [];
    this.flashOverlay?.remove();
    this.flashOverlay = null;
    this.flashStep = null;
    this.flashHandoffOutMs = 0;
    // 黑屏块是原生对象，重开/退出都要销毁，否则会跟着场景对象留在下一轮。
    this.blackoutRect?.destroy();
    this.blackoutRect = null;
    // 命名段的光雾图层不能带进下一轮（表现型，跳过不补演，但留下的图层要拆干净）。
    this.namingFx?.destroy();
    this.namingFx = null;
    this.nameFx?.destroy();
    this.nameFx = null;
    this.nearXiaobai = false;
    this.nearPrepZheng = false;
    // 趴地贴图与喘气 tween 也不能带进下一轮（此时 player 已置空，只清理对象本身）。
    this.proneTween?.remove();
    this.proneTween = null;
    this.collapseTimer?.remove();
    this.collapseTimer = null;
    this.proneSprite?.destroy();
    this.proneSprite = null;
    this.getUpTimer?.remove();
    this.getUpTimer = null;
    this.getUpLock = false;
    this.getUpPending = false;
    this.getUpIndex = -1;
    // 注意：不要清 `previewDark`——它由 `init()` 从舞台参数读入，而 `create()` 先调 `resetState()`；
    // 在这里清掉等于 `phase=dark` 永远失效（2026-11-21 实测踩过）。
    this.performanceActive.value = false;
    this.dreamPerformanceDone = false;
    this.suppressWakeCg = false;
    // 场景实例复用：上一局的停帧标记不能漏进下一局（否则新的一轮首句打完就演坐起，
    // 或者反过来永远等一个不会来的点击）。
    this.wakeCgHold = initialWakeCgHold(this.isWakeStart());
    this.highlightRing = null;
    this.clearObjectFeedback();
    this.cg = null;
    this.emotionBubble = null;
    this.emotionHoldUntil = 0;
    // 重开本节时若还有一条在响的呼噜，必须先停再丢引用，否则 Sound 会变成没人管的孤儿。
    this.stopSnore();
    this.bgmStarted = false;
    this.card = null;
    this.cardTimer = null;
    this.stageFrame?.destroy();
    this.stageFrame = null;
    for (const fx of this.ambientFx) fx.destroy();
    this.ambientFx = [];
    this.joystick = null;
    this.keys = null;
    this.objective.value = this.evening === 'afterYangxin' ? YANGXIN_DORM_CARD.review
      : this.evening === 'yangxinDone' ? YANGXIN_DORM_CARD.rest : CH01_OBJECTIVES.wakeZheng;
    this.dialogueVisible.value = false;
    this.dialogueSpeaker.value = '';
    this.dialogueRole = null;
    this.dialogueTone.value = 'default';
    this.dialogueText.value = '';
    this.dialogueHint.value = '继续';
    this.dialoguePageIndex.value = 0;
    this.dialoguePageCount.value = 1;
    this.stepDistance = 0;
    this.stepFlip = false;
    this.interactLabel.value = interactHint('交互');
    this.interactAvailable.value = false;
    this.cardActive.value = false;
    this.guideStep = null;
    this.missingGuide = null;
    // 任务追踪/面板不跨轮：`create()` 会重建标记，但状态要回到「还没追」。
    this.questViews = [];
    this.tracking = NO_TRACKING;
    this.questPanel = null;
    this.questMarkers = null;
  }

  private createWorld(): void {
    const plan = getViewportPlan();
    const roomHeight = BASE_ROOM.size[1] * BASE_ROOM.tileSize;
    const playTop = 96;
    const playBottom = plan.designHeight - 200;
    const roomY = Math.max(
      playTop,
      playTop + Math.round((playBottom - playTop - roomHeight) / 2),
    );
    this.room = {
      ...BASE_ROOM,
      origin: { x: BASE_ROOM.origin.x, y: roomY },
    };

    this.roomView = new Ch01DormRoomView(this, this.room, this.debug, this.evening !== null);
    if (this.evening === 'yangxinDone') this.roomView.tuckIn(false);

    // 舞台框 + 午后窗光：地图只占设计高的一部分，上下留白做成有意设计的画框。
    this.stageFrame = addStageFrame(this, {
      x: 0,
      y: roomY,
      width: BASE_ROOM.size[0] * BASE_ROOM.tileSize,
      height: roomHeight,
      variant: 'dorm',
      reduced: this.reduced,
    });
    this.ambientFx.push(
      // 窗光（2026-12-12 加一点）：窗玻璃本身一团暖光 + 斜射下来的光柱比原来实一档。
      // 两层都在 `LAYERS.props + 2`：压在地砖 / 家具之上、角色之下，**不盖 UI**。
      addSoftGlow(this, {
        x: 349,
        y: roomY + 36,
        radius: 112,
        stretchX: 1.25,
        stretchY: 0.6,
        color: this.evening ? 0xff945b : 0xffe2ac,
        alpha: this.evening ? 0.46 : 0.28,
        reduced: this.reduced,
        depth: LAYERS.props + 2,
      }),
      addLightShaft(this, {
        x: 360,
        y: roomY + 18,
        width: 300,
        height: 620,
        angleDeg: 9,
        color: this.evening ? 0xff9251 : 0xffe2ac,
        alpha: this.evening ? 0.27 : 0.18,
        reduced: this.reduced,
        depth: LAYERS.props + 2,
      }),
      addDustMotes(this, {
        x: 110,
        y: roomY + 130,
        width: 500,
        height: 430,
        count: 28,
        seed: this.seed,
        color: 0xffe6b8,
        alpha: 0.62,
        reduced: this.reduced,
        depth: LAYERS.effects,
      }),
      addVignette(this, { alpha: 0.3 }),
    );
    const opening = this.isOpening();
    const wakeStart = this.isWakeStart();
    /**
     * 坐姿贴图走候选回退（缺新素材时用椅子占位，再缺就用朝右立绘，绝不白屏）。
     * 不管是不是战后回来都要带上：入梦表演也要在房间中心坐下。
     */
    const sittingKey = this.evening && this.textures.exists(CH01_ASSET_KEYS.characters.zhouSit)
      ? CH01_ASSET_KEYS.characters.zhouSit : resolveSittingKey((key) => this.textures.exists(key));
    const sittingFallsBackToStanding = sittingKey === CH01_Q_STATIC_SPRITES.right;
    const sittingSource = sittingKey === null ? null : this.textures.get(sittingKey).getSourceImage();
    const sittingHeight =
      sittingSource !== null && 'height' in sittingSource ? Number(sittingSource.height) : 0;
    /**
     * 坐姿缩放：**正式素材按自己声明的缩放**，回退贴图按源图高换算。
     *
     * t28 的 `zhou_sit_right.png` 是「人物高 160 + 画布高 400」——400 只是留给
     * 脚底 y≈394 与站立帧对齐的留白。若照 t29 的「按画布高换算」当成
     * `160/400 = 0.4`，人会被缩成 64px（站立 228px 的三分之一），所以这一档
     * 直接取 `CH01_ZHOU_SIT_RIGHT.displayScale`（1.0）。
     * 回退链的占位图（96×160 椅子坐姿）仍走 `sittingScaleFor(源图高)` → 1.0。
     */
    const sittingScale =
      sittingKey === CH01_ASSET_KEYS.characters.zhouSitRight
        ? CH01_ZHOU_SIT_RIGHT.displayScale
        : sittingScaleFor(sittingHeight);
    this.player = new PlayerActor(this, this.room, {
      staticKeys: CH01_Q_STATIC_SPRITES,
      /**
       * 起身结束后的站立 idle 用正侧面朝右素材（#t41），不再切 3/4 面的 `q.right`。
       * 只在「起身后、玩家还没动」这段生效；一移动/转向就回到八向逻辑（见 PlayerActor.moveTo）。
       */
      sideIdle: { key: CH01_ASSET_KEYS.characters.zhouIdleRight, facing: 'right' },
      walkSheets: CH01_Q_WALK_SHEETS,
      frameWidth: CH01_Q_WALK_FRAME.width,
      frameHeight: CH01_Q_WALK_FRAME.height,
      walkFrameCount: CH01_Q_WALK_FRAME_COUNT,
      spriteScale: PLAYER_SCALE,
      headOffset: PLAYER_HEAD_OFFSET,
      linearTextures: true,
      ...(sittingKey === null
        ? {}
        : {
            sittingKey,
            sittingOffsetY: ZHOU_SIT_OFFSET_Y,
            sittingScale: sittingFallsBackToStanding ? PLAYER_SCALE : sittingScale,
            // 坐地后人物比站立矮一截，表情气泡要跟着降下来。
            sittingHeadOffset: sittingFallsBackToStanding
              ? PLAYER_HEAD_OFFSET
              : CH01_SIT_HEAD_OFFSET,
          }),
      ...(this.evening
        ? { spawn: { at: this.evening === 'afterYangxin' ? DORM_DESK_SEAT : DORM_BEDSIDE, facing: 'right' as const },
            sitting: this.evening === 'afterYangxin' }
        : wakeStart
        ? // 战后回来：进场就坐在房间中心，不是先站着再瞬移坐下。
          { spawn: { at: CH01_SIT_TILE, facing: 'right' as const }, sitting: true }
        : // 开局站在书桌下方、靠左侧床的一侧。
          opening
          ? { spawn: { at: [14, 12] as const, facing: 'down' as const } }
          : this.previewDark || this.previewNaming
            ? { spawn: { at: CH01_SIT_TILE, facing: 'right' as const } }
            : {}),
    });
    this.createPlayerShadow();
    this.cg = new CgOverlay(this, this.reduced);
    this.emotionBubble = new EmotionBubble(this, this.reduced);
    // 追踪标记：星标是世界层（LAYERS.questMarker），出屏箭头自己钉屏幕（setScrollFactor(0)）。
    this.questMarkers = new QuestMarkers(this, this.reduced);
    this.questFeedback = new QuestFeedback(this, this.reduced);
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncQuestFeedback, this);

    const phone = this.room.interactables.find((item) => item.id === 'phone');
    const xiaobaiKey = CH01_ASSET_KEYS.characters.xiaobai;
    if (this.textures.exists(xiaobaiKey) && (wakeStart || this.previewDark || phone)) {
      setPixelTexture(this, xiaobaiKey);
      // 正常开场：小白先在手机上方成形；战后回来：它已经浮在坐在原地的主角右侧。
      const at = wakeStart
        ? this.xiaobaiSpotNearPlayer()
        : interactableCenter(this.room, phone as InteractableDef);
      this.xiaobai = this.add
        .image(wakeStart ? at.x : at.x + 56, wakeStart ? at.y : at.y - 44, xiaobaiKey)
        .setDepth(LAYERS.effects)
        .setScale(0.45)
        .setAlpha(wakeStart ? 1 : 0)
        .setVisible(wakeStart);
      if (wakeStart) this.startXiaobaiBob();
      if (this.evening) {
        const desk = tileCenter(this.room, ...DORM_DESK_LIGHT);
        this.xiaobai.setPosition(desk.x, desk.y).setVisible(true).setAlpha(1);
        this.startXiaobaiBob();
      }
    }

    this.highlightRing = this.add
      .ellipse(0, 0, 120, 52, GOLD, 0)
      .setFillStyle(GOLD, 0.12)
      .setStrokeStyle(3, GOLD, 0.9)
      .setDepth(LAYERS.markers + 10)
      .setVisible(false);
    if (!this.reduced) {
      this.tweens.add({
        targets: this.highlightRing,
        scaleX: 1.12,
        scaleY: 1.12,
        alpha: 0.65,
        duration: 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    this.createObjectMarks();
    this.pickup = new DormPickup(this, this.reduced);
    this.card = new TitleCard(this, { depth: LAYERS.cinematic });
  }

  /**
   * 主角脚影：软接触阴影（`addContactShadow` 的 canvas 径向渐变），跟着脚底走。
   *
   * `PlayerActor` 构造函数里自带一张硬边椭圆（私有字段 `shadow`，depth = `LAYERS.props - 1`）。
   * 硬边椭圆压在像素地板上像贴了个圆片；软阴影和它叠在一起又会露出一圈硬边，所以这里把那张
   * 椭圆关掉。**根治办法是在 `PlayerActor` 里直接换成 `addContactShadow`**（御膳房也共用它），
   * 那不是本包的文件，这里只在寝室场景层处理。
   *
   * 跟随走场景的 `UPDATE` 事件而不是 `update()`：`update()` 在对话 / 演出 / 模态时会提前 return，
   * 而表演里的走位是 tween 推的，事件监听每帧都跑（且排在 tween 之后），不会漏。
   * 每帧只 `setPosition`，不新建对象。
   */
  private createPlayerShadow(): void {
    const player = this.player;
    if (!player) return;
    const shadow = addContactShadow(this, {
      x: player.position.x,
      y: player.position.y + 2,
      width: 96,
      height: 30,
      alpha: 0.5,
    });
    // 放进 `ambientFx`：黑场时跟着光柱 / 浮尘一起收，重开 / 切场时一起销毁。
    this.ambientFx.push(shadow);
    const legacy = (player as unknown as { shadow?: Phaser.GameObjects.Ellipse | null }).shadow;
    if (legacy && legacy.type === 'Ellipse') legacy.setVisible(false);

    const sync = (): void => {
      const actor = this.player;
      if (!actor || !shadow.active) return;
      shadow.setPosition(actor.position.x, actor.position.y + 2);
    };
    sync();
    this.events.on(Phaser.Scenes.Events.UPDATE, sync);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, sync);
    });
  }

  private installInput(): void {
    const controls = controlSettings(this.preview);
    this.joystick = new VirtualJoystick(
      this, controls, () => dormFanLayout(controls)?.width ?? INTERACT_BUTTON_WIDTH, 96, () => {
        const fan = dormFanLayout(controls);
        if (!fan) return [];
        const plan = getViewportPlan();
        const origin = actionBoxOrigin(
          controls, fan.width, fan.height, plan.designWidth, plan.designHeight,
          this.mvvm.root.safeAreaInsets,
        );
        const slot = fan.slots.interact;
        return [{
          left: origin.left + slot.left,
          top: origin.top + slot.top,
          width: slot.width,
          height: slot.height,
        }];
      },
    );
    this.joystick.setEnabled(false);

    const keyboard = this.input.keyboard;
    if (keyboard) {
      this.keys = keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as unknown as MovementKeys;
      keyboard.on('keydown-E', this.onInteractKey, this);
      keyboard.on('keydown-SPACE', this.onAdvanceKey, this);
      keyboard.on('keydown-ENTER', this.onAdvanceKey, this);
    }

    this.input.once('pointerdown', () => audioDirector.unlock());
    this.input.on('pointerdown', this.onScenePointerDown, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
  }

  private updateMovement(deltaMs: number): void {
    const player = this.player;
    if (!player) return;

    const keys = this.keys;
    let ix = 0;
    let iy = 0;
    if (keys) {
      if (keys.A.isDown || keys.LEFT.isDown) ix -= 1;
      if (keys.D.isDown || keys.RIGHT.isDown) ix += 1;
      if (keys.W.isDown || keys.UP.isDown) iy -= 1;
      if (keys.S.isDown || keys.DOWN.isDown) iy += 1;
    }
    let pace = 1;
    if (this.joystick) {
      const { x, y } = this.joystick.vector;
      const magnitude = Math.hypot(x, y);
      if (magnitude > STICK_DEADZONE) {
        // 寝室没有跑步档。只在小步区微调，正常行走仍按原速度。
        const sensitivity = settings.controls.sensitivity;
        if (!ix && !iy) {
          pace = Math.min(1, stickResponse(magnitude, sensitivity) / STICK_FINE_MAX);
        }
        ix += x;
        iy += y;
      }
    }

    const direction = normalizeDirection(ix, iy);
    if (Math.abs(direction.x) < 0.001 && Math.abs(direction.y) < 0.001) {
      player.moveTo(player.position, player.facing, false, 0);
      return;
    }

    const step = (WALK_SPEED * pace * deltaMs) / 1000;
    const result = moveWithCollision(
      this.room,
      player.position,
      { x: direction.x * step, y: direction.y * step },
      PLAYER_FOOT,
    );
    const facing = facingFromVector(direction.x, direction.y, player.facing);
    // 撞墙（这一帧一像素都没挪动）就停在站立帧，别原地踏步。
    const distance = gaitDistance(player.position, result.position);
    const moved = distance > 0;
    player.moveTo(result.position, facing, moved, deltaMs);
    if (moved) {
      this.advanceFootsteps(distance);
      if (this.flow.state.phase === 'explore' && settings.dormHints) this.guide.move();
    }
  }

  /** 一轮步态落两次脚；A/B 交替 + 轻微音高差，避免机械感。 */
  private advanceFootsteps(distance: number): void {
    if (!Number.isFinite(distance) || distance <= 0) return;
    this.stepDistance += distance;
    const stride = WALK_CYCLE / 2;
    if (this.stepDistance < stride) return;
    this.stepDistance %= stride;
    this.playFootstep();
  }

  /** 左右脚交替 + 轻微音高差，避免机械感。 */
  private playFootstep(): void {
    this.stepFlip = !this.stepFlip;
    const key = this.stepFlip
      ? CH01_ASSET_KEYS.audio.stepWoodB
      : CH01_ASSET_KEYS.audio.stepWoodA;
    audioDirector.playSfxAt(key, {
      volume: 0.3,
      rate: this.stepFlip ? 1.03 : 0.97,
    });
  }

  /**
   * 交互点选择：当前目标的交互点只要在半径内就优先，避免「站在书桌下按 E 却只翻到小说」。
   *
   * 目标完成后回落到「最近的可交互物」，书桌/窗/门这些风味交互不受影响。
   * 判定本体在 `pickInteractableNear()`（`src/map/core/room.ts`），便于单测护栏。
   */
  private pickNear(feet: { x: number; y: number }): InteractableDef | null {
    const targetId = this.flow?.state.talkedZheng === false
      ? 'zheng'
      : this.flow?.state.phoneFound === false
        ? 'phone'
        : null;
    return pickInteractableNear(this.room, feet, targetId);
  }

  private clearObjectFeedback(): void {
    this.pickup?.destroy();
    this.pickup = null;
    this.checked.clear();
    this.prepLootDone = { bed: false, desk: false };
    for (const { diamond, repeat } of this.objectMarks) {
      diamond.destroy();
      repeat.destroy();
    }
    this.objectMarks = [];
  }

  private createObjectMarks(): void {
    // 热区集中在床沿和桌沿，徽记挪到物件内侧，避开走道与相邻的目标星。
    const offsets: Record<string, [number, number]> = {
      bed: [-70, 0], desk: [-62, -36], window: [82, -102], phone: [36, -40],
      zheng: [112, 80], door: [0, -46],
    };
    for (const item of this.room.interactables) {
      const at = interactableCenter(this.room, item);
      const [dx, dy] = offsets[item.id] ?? [0, 0];
      const diamond = makeSceneText(this, at.x + dx, at.y + dy, '◆', {
        size: 26, color: GOLD, depth: LAYERS.markers + 12, stroke: 4,
      }).setVisible(false);
      const repeat = this.add.container(diamond.x, diamond.y, [
        this.add.circle(0, 0, 20, INK, 0.68),
        this.add.image(0, 0, UI_ICON_KEYS.interact).setDisplaySize(32, 32),
      ]).setDepth(LAYERS.markers + 12).setVisible(false);
      this.objectMarks.push({ id: item.id, at, diamond, repeat });
    }
  }

  private syncPrepMarkers(): void {
    const active = this.choiceModal?.open !== true && this.canOpenQuests();
    const target = trackedQuest(this.questViews, this.tracking.trackedId)?.target;
    const flow = this.flow.state;
    for (const { id, at, diamond, repeat } of this.objectMarks) {
      const looted = (id === 'bed' || id === 'desk') && this.prepLootDone[id];
      const tracked = target?.x === at.x && target.y === at.y;
      const mark = active && dormMark(id, flow, this.checked.has(id), looted, tracked, this.near?.id === id);
      diamond.setVisible(mark === 'diamond');
      repeat.setVisible(mark === 'repeat');
    }
  }

  private updateNear(): void {
    if (this.flow?.state.phase === 'yangxinDone') {
      const zheng = this.canOpenQuests() && this.player ? this.findPrepZheng(this.player.position) : null;
      this.near = zheng;
      this.interactAvailable.value = !!zheng;
      this.interactLabel.value = interactHint(zheng ? YANGXIN_DORM_CARD.replay : '交互');
      this.highlightRing?.setVisible(!!zheng);
      if (zheng) {
        const at = interactableCenter(this.room, zheng);
        this.highlightRing?.setPosition(at.x, at.y + 18);
      }
      return;
    }
    if (this.flow?.state.phase === 'prep') {
      this.updateNearPrep();
      this.syncPrepMarkers();
      return;
    }
    const active =
      this.flow?.state.phase === 'explore' &&
      !this.dialogue &&
      !this.cardVisible &&
      !this.ended &&
      !this.performing;
    const near = active && this.player ? this.pickNear(this.player.position) : null;
    this.near = near;
    this.syncPrepMarkers();
    this.interactAvailable.value = near !== null;

    const id = near?.id;
    const prompt = id !== undefined && id in CH01_INTERACTABLE_PROMPTS
      ? CH01_INTERACTABLE_PROMPTS[id as Ch01InteractableId]
      : '交互';
    /**
     * 右下按钮是**唯一**的交互提示：桌面带键位（「[E] 翻看小说」），触屏只显示动作名。
     *
     * 2026-12-12 去重：世界里原来还有一条同名文字（`at.x+46, at.y-92`）。实测它既和按钮重复，
     * 又必然压住主角——主角贴图高 228 设计 px，交互点都在墙带 / 床沿，玩家只能站在目标正下方或
     * 左侧，「上移到目标上方」仍然落在主角头 / 胸口。所以世界里的文字整条删掉，只留金圈 + 星标。
     */
    this.interactLabel.value = interactHint(prompt);

    if (near) {
      const at = interactableCenter(this.room, near);
      this.highlightRing
        ?.setPosition(at.x, at.y + 18)
        .setVisible(true);
    } else {
      this.highlightRing?.setVisible(false);
    }
  }

  /**
   * 准备阶段：自己的床 / 桌子（一次性战利品）、小白、郑卿床边都能交互。
   * 走到床/桌判定圈内优先显示「翻找」，其次是「跟小白对话」，最后才是郑卿床边的短句。
   */
  private updateNearPrep(): void {
    const active =
      !this.dialogue &&
      !this.cardVisible &&
      !this.ended &&
      !this.performing &&
      // 选项菜单（出发前枢纽）开着时，交互提示/金圈也从面板背后收掉。
      this.choiceModal?.open !== true;
    const player = this.player;
    const loot = active && player ? this.findPrepLoot(player.position) : null;
    const nearXiaobai = active && !loot && this.isNearXiaobai();
    const nearZheng =
      active && !loot && !nearXiaobai && player !== null
        ? this.findPrepZheng(player.position) !== null
        : false;
    this.near = loot;
    this.nearXiaobai = nearXiaobai;
    this.nearPrepZheng = nearZheng;
    this.interactAvailable.value = loot !== null || nearXiaobai || nearZheng;
    const prompt = loot
      ? loot.id === 'bed'
        ? '翻找自己的床'
        : '翻找桌子'
      : nearXiaobai
        ? CH01_PREP_PROMPT
        : nearZheng
          ? CH01_PREP_ZHENG_PROMPT
          : '交互';
    this.interactLabel.value = interactHint(prompt);

    // 世界里只留金圈：床 / 桌与郑卿床沿各套一个；小白浮空、没有地面落点，不画圈。
    if (loot) {
      const at = interactableCenter(this.room, loot);
      this.highlightRing?.setPosition(at.x, at.y + 18).setVisible(true);
    } else if (nearZheng) {
      // 判定点在枕头左侧的床沿，金圈套住床沿。
      const zheng = this.prepZhengInteractable();
      const at = zheng ? interactableCenter(this.room, zheng) : null;
      if (at) {
        this.highlightRing?.setPosition(at.x, at.y + 18).setVisible(true);
      } else {
        this.highlightRing?.setVisible(false);
      }
    } else {
      this.highlightRing?.setVisible(false);
    }
  }

  private findPrepLoot(feet: { readonly x: number; readonly y: number }): InteractableDef | null {
    let best: InteractableDef | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const item of this.room.interactables) {
      if (item.id !== 'bed' && item.id !== 'desk') continue;
      const at = interactableCenter(this.room, item);
      const distance = Math.hypot(feet.x - at.x, feet.y - at.y);
      if (distance <= (item.radius ?? 100) && distance < bestDistance) {
        best = item;
        bestDistance = distance;
      }
    }
    return best;
  }

  /** prep 里郑卿的交互物（房间数据里的 `zheng`，判定点在枕头左侧床沿）。 */
  private prepZhengInteractable(): InteractableDef | null {
    return this.room.interactables.find((item) => item.id === 'zheng') ?? null;
  }

  /**
   * 准备阶段站在郑卿床边（沉睡中的老郑）。
   *
   * 与 `findPrepLoot` 分开：郑卿不是一次性战利品，也不能走探索阶段的「叫醒郑卿」节点，
   * 这里只负责判断距离。
   */
  private findPrepZheng(feet: { readonly x: number; readonly y: number }): InteractableDef | null {
    const item = this.prepZhengInteractable();
    if (!item) return null;
    const at = interactableCenter(this.room, item);
    return Math.hypot(feet.x - at.x, feet.y - at.y) <= (item.radius ?? 100) ? item : null;
  }

  private isNearXiaobai(): boolean {
    const xiaobai = this.xiaobai;
    const player = this.player;
    if (!xiaobai || !player || !xiaobai.visible) return false;
    const floorY = xiaobai.y + CH01_STAND_HEAD_CENTER_OFFSET;
    return Math.hypot(player.position.x - xiaobai.x, player.position.y - floorY) <= 124;
  }

  /** 自由活动：正常探索 + 命名之后的准备阶段（两段都能走动）。 */
  private isFreeRoam(): boolean {
    const phase = this.flow?.state.phase;
    return phase === 'explore' || phase === 'prep' || phase === 'yangxinDone';
  }

  private onInteractKey(event: KeyboardEvent): void {
    event.preventDefault();
    if (event.repeat) return;
    if (this.menuModal?.open === true) return;
    // 任务面板开着时 E 不能穿透到世界（模态只挡指针，键位要自己挡）。
    if (this.questPanel?.open === true) return;
    // 任意 Compose 模态（退出确认/选项/结束卡等）开着时，世界快捷键一律不响应。
    if (this.mvvm.modal.top !== null || this.exitModal?.open === true) return;
    if (this.cutscene || this.performing) return;
    this.interact();
  }

  private onAdvanceKey(event: KeyboardEvent): void {
    event.preventDefault();
    // 按住回车/空格会按系统重复一路跳过台词与卡面；推进只认第一次按下。
    if (event.repeat) return;
    // 有 MVVM 焦点控件/模态时交给 MVVM（只激活焦点控件）；没有时场景推进并消费这次按键。
    routeUiAdvanceKey(
      this.mvvm,
      event,
      () => {
        if (this.cardVisible) {
          this.hideChapterCard();
          return;
        }
        if (this.dialogue) {
          this.advanceDialogue();
          return;
        }
        if (this.near) this.interact();
      },
      {
        blocked: () =>
          this.menuModal?.open === true ||
          this.questPanel?.open === true ||
          this.mvvm.modal.top !== null || this.exitModal?.open === true ||
          this.cutscene !== null || this.performing,
      },
    );
  }

  /**
   * 全局点击：对话中**点屏幕任意位置**都算「补全 / 继续」。
   *
   * 顶栏按钮与 Compose 弹窗由 `isPointerOnUiControl()` 统一消费（按布局树命中，不再用
   * 右上角矩形估算）；摇杆不在 Compose 树里，单独用 `containsPointer()` 判断。
   * 对话面板正文不是控件，点它仍然推进。
   */
  private onScenePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.cutscene || this.performing) return;
    if (isPointerOnUiControl(this, pointer) || this.joystick?.containsPointer(pointer) === true) {
      return;
    }
    if (this.dialogueVisible.value) {
      this.reading.begin(pointer);
      return;
    }
    if (!this.cardVisible) return;
    this.hideChapterCard();
  }

  /** 「跳过」：整段对话直接结束，后续事件照常发（目标更新、镜头等）。 */
  private skipDialogue(): void {
    // 表演期间「跳过」不该把流程推过正在播放的走位/起身。
    if (!this.dialogue || this.performing) return;
    this.cancelAutoAdvance();
    this.finishDialogue();
  }

  private interact(): void {
    if (this.menuModal?.open === true) return;
    // 任务面板开着时不能穿透到世界交互/推进。
    if (this.questPanel?.open === true) return;
    // 选项菜单是模态：菜单开着时底下的场景不能接着被 E/交互按钮推动（prep 是自由活动，
    // 之前只有 after 段用菜单，那里 phase 不是自由活动所以看不出来；这里必须挡住）。
    if (this.choiceModal?.open === true) return;
    if (this.transitioning || this.ended || this.cutscene || this.performing) return;
    if (this.cardVisible) {
      this.hideChapterCard();
      return;
    }
    if (this.dialogue) {
      this.advanceDialogue();
      return;
    }
    if (this.flow.state.phase === 'yangxinDone' && this.near?.id === 'zheng') {
      this.transitioning = true;
      this.scene.restart({ resume: 'afterYangxin', preview: this.preview, seed: this.seed, run: this.bag.read() });
      return;
    }
    if (this.flow.state.phase === 'prep') {
      if (this.near || this.nearPrepZheng || this.nearXiaobai) audioDirector.action('interact');
      if (this.near) {
        const id = this.near.id;
        this.near = null;
        this.interactAvailable.value = false;
        if (id === 'bed' || id === 'desk') this.startPrepLoot(id);
        return;
      }
      if (!this.nearXiaobai) {
        // 准备阶段走到郑卿床边：短句可重复看，看完把控制权还回来（不进流程节点、不推进目标）。
        if (this.nearPrepZheng) {
          this.nearPrepZheng = false;
          this.interactAvailable.value = false;
            this.startPrepZheng();
        }
        return;
      }
      // 跟小白开口不再直接出发：先播开场句，再出「问准备 / 问郑卿 / 再去准备一下 / 准备好了」四选项菜单。
      // 只有选「准备好了。」并播完出发句，才走白闪 + `finishPrep()`。
      this.nearXiaobai = false;
      this.interactAvailable.value = false;
      this.startPrepHub();
      return;
    }
    if (this.flow.state.phase !== 'explore' || !this.near) return;
    const objectId = this.near.id;
    this.near = null;
    this.interactAvailable.value = false;
    const events = this.flow.interact(objectId);
    if (events.length) {
      if (objectId === 'zheng' && this.guideStep === 'dorm.zheng') {
        this.guide.complete('dorm.zheng');
        this.showGuide(null);
      }
      audioDirector.action('interact');
      this.checked.add(objectId);
    }
    this.handleEvents(events);
    this.syncControls();
  }

  private handleEvents(events: readonly Ch01Event[]): void {
    for (const event of events) {
      if (this.cardVisible && event.type !== 'objective' && event.type !== 'chapter-card') {
        this.deferred.push(event);
        continue;
      }
      switch (event.type) {
        case 'chapter-card':
          this.showChapterCard(event.lines);
          break;
        case 'objective':
          this.objective.value = event.text;
          if (this.flow?.state.phase === 'explore') {
            this.startExploreAudio();
            saveProgress('dorm.explore', { preview: this.preview });
          }
          // 准备阶段：读档回来时小白还停在手机/书桌那边，要放回玩家身边才能交互。
          if (this.flow?.state.phase === 'prep') this.layoutPrep();
          break;
        case 'dialogue':
          // 空台词节点（现在的 `dream`）只用来把流程推进到下一拍。
          if (event.lines.length === 0) {
            // 小白台词段已经整段在**坐姿**下走完，这里只剩「停顿一拍 → 白光 → 切金殿」，
            // 演完再 `finishDialogue()` 让流程发出 battle 事件（beginPalace 接手白场）。
            if (event.nodeId === 'dream' && !this.dreamPerformanceDone) {
              this.dreamPerformanceDone = true;
              this.startPerformance(CH01_DREAM_FLASH_PERFORMANCE, () => this.finishDialogue());
            } else {
              this.finishDialogue();
            }
            break;
          }
          if (event.nodeId === 'phone' && !this.phoneCutsceneSeen) {
            this.phoneCutsceneSeen = true;
            this.startPhoneCutscene(event.lines);
          } else if (event.nodeId === 'after') {
            this.startAfterScript(event.lines);
          } else if (event.nodeId === 'afterYangxin') {
            saveProgress('yangxin.after', { preview: this.preview });
            this.startDialogue(event.lines);
          } else {
            // 手机对白必须在坐姿下说：CG 已经放过的重入路径（或素材缺失）也要先钉构图。
            if (event.nodeId === 'phone') this.applyCompositionNow(CH01_DREAM_ENTRY_PERFORMANCE);
            this.startDialogue(event.lines, !CH01_NODES[event.nodeId].repeatable && event.nodeId !== 'phone-locked');
          }
          break;
        case 'battle':
          this.beginPalace(event.battleId);
          break;
        case 'complete':
          this.showEndCard();
          break;
      }
    }
  }

  private showChapterCard(lines: readonly string[]): void {
    audioDirector.playSfxAt(CH01_ASSET_KEYS.audio.chapterChime, { volume: 0.45 });
    this.cardVisible = true;
    this.cardActive.value = true;
    this.joystick?.setEnabled(false);
    this.card?.show(lines.length > 0 ? lines : CH01_CHAPTER_CARD);
    this.cardTimer?.remove();
    this.cardTimer = this.time.delayedCall(this.reduced ? 1400 : 2300, () => this.hideChapterCard());
  }

  private hideChapterCard(): void {
    if (!this.cardVisible) return;
    this.cardVisible = false;
    this.cardActive.value = false;
    this.cardTimer?.remove();
    this.cardTimer = null;
    this.card?.hide();
    const pending = this.deferred;
    this.deferred = [];
    if (pending.length > 0) this.handleEvents(pending);
    this.syncControls();
  }

  /**
   * 「查看手机」先整段放 CG（EP002），播完或跳过再进对话。
   *
   * 视频是 DOM 直显、盖在 canvas 上；播放期间场景输入由 `cutscene` 句柄屏蔽，
   * 只留右上角的「跳过」。素材缺失时直接进对话，不卡流程。
   */
  private startPhoneCutscene(lines: readonly DialogueLine[]): void {
    /**
     * 记下本轮运行 id：CG 播完时可能已经换了一局（读档 = `scene.restart()`）。
     *
     * 只判 `shuttingDown` 不够——新一轮 `create()` 已经把它复位了，上一局迟到的
     * `ended`/`skipped` 回调会带着旧台词打进新一局。`isLive(run)` 同时挡「收尾中」
     * 和「旧一轮」。
     */
    const run = this.lifecycle.runId;
    this.joystick?.setEnabled(false);
    this.interactAvailable.value = false;
    this.cutscene = playCutsceneVideo(this, CH01_ASSET_KEYS.video.phone, (reason) => {
      this.cutscene = null;
      if (!this.lifecycle.isLive(run)) return;
      if (reason === 'error') console.warn('[ch01-dorm] 手机 CG 不可用，直接进入对话');
      /**
       * t29 关键点：**CG 结束那一帧**画面就已经是「主角坐在房间中心、小白在右侧」。
       *
       * `onDone` 与视频层 `destroy()` 在同一个 JS 任务里（中间不会落一帧），
       * 所以这里同步执行 0 时长构图步骤 —— 玩家看不到任何「还站在书桌边」的中间态，
       * 也不会先播一段走路再坐下。
       */
      this.applyCompositionNow(CH01_DREAM_ENTRY_PERFORMANCE);
      this.startDialogue(lines);
    });
  }

  private startDialogue(lines: readonly DialogueLine[], important = true): void {
    /**
     * 按字号同步调整分页和孤行控制。
     * 超出就分页，点一下翻下一页，避免长句被裁掉。
     * `typeMs` 由设置换算；`instant` 传 0，播放器一次显示整句。
     */
    this.largeDialogue.value = settings.largeText;
    this.story.begin(this.sys.settings.key, lines, this.preview, important);
    this.dialogue = new DialoguePlayer(lines, {
      ...dialogueLayout(this.largeDialogue.value),
      balanceLines: true,
      typeMs: Math.round(DIALOGUE_TYPE_MS * textSpeedFactor(settings.textSpeed)),
    });
    // 记下完整台词与状态型 cue 的游标：跳过时要靠它们补算「被跨过的行」。
    this.dialogueLines = lines;
    this.stateCueCursor = 0;
    // 「呼哧……」这一行说完自动起身；按行 cue 找，不写死行号（预览会切片）。
    this.getUpIndex = lines.findIndex((line) => line.getUp === true);
    this.getUpPending = this.getUpIndex >= 0;
    this.highlightRing?.setVisible(false);
    this.syncPrepMarkers();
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
    this.joystick?.setEnabled(false);
    this.interactAvailable.value = false;
    this.handleDialogueEvents(this.dialogue.start());
  }

  // ------------------------------------------------- 战后「从宫殿逃出之后」（多段剧本）

  /**
   * 进入战后这一段：先放第一段（醒来 + 编号之争），说完由 `finishDialogue()` 接提问菜单。
   *
   * 不能直接 `startDialogue(lines)`——这一段有三段结构，`dialogue` 结束不等于节点结束。
   */
  private startAfterScript(lines: readonly DialogueLine[]): void {
    this.afterStage = 'intro';
    this.afterInquiry = initialInquiryState();
    saveProgress('dorm.after', { preview: this.preview });
    /**
     * 舞台预览 `phase=dark`：跳过前面所有对话，直接从「呃……」那一拍（黑场开始）演。
     *
     * 只跳**显示层**：切片从黑场那一行开始，`startDialogue` 的游标与状态型 cue 都按切片算，
     * 那一行自带《危机来临》的 bgm cue，所以曲子和压迫演出与正式播放完全同源。
     */
    if (this.previewDark) {
      this.previewDark = false;
      this.afterStage = 'closing';
      this.suppressWakeCg = true;
      this.showXiaobai();
      /**
       * 预览直接从黑场开始，但**小白的位置要对齐正式流程此刻的位置**：
       * 正式流程刚经历完起身飘齐，她停在主角头部中线高度、偏右约 3 格；
       * 预览若留在手机/书桌的位置，收尾会从画面顶部飞下来、正好压过周全的头（用户实测反馈）。
       * 坐标只从 `prepXiaobaiSpot()` 取——与 prep 的构图同一个真值，别再手写 +65。
       */
      if (this.xiaobai) {
        const spot = prepXiaobaiSpot(this.prepXiaobaiAnchor(), this.room.tileSize);
        this.xiaobai.setPosition(spot.x, spot.y);
      }
      const start = firstDarkLineIndex(CH01_AFTER_FINALE);
      this.startDialogue(start >= 0 ? CH01_AFTER_FINALE.slice(start) : CH01_AFTER_FINALE);
      return;
    }
    /**
     * 舞台预览 `phase=naming`：跳过前面所有对话，直接从
     * 「行吧。不过，你得答应我三个条件。」开始演三个条件与定名（含光雾运算）。
     *
     * 站位与 `phase=dark` 同一套：主角站在房间中心、小白浮到头部中线偏右；
     * 依然走 `afterStage = 'closing'`，说完交回 prep 自由活动。
     */
    if (this.previewNaming) {
      this.previewNaming = false;
      this.afterStage = 'closing';
      this.suppressWakeCg = true;
      this.showXiaobai();
      if (this.xiaobai) {
        const spot = prepXiaobaiSpot(this.prepXiaobaiAnchor(), this.room.tileSize);
        /**
         * 先把常态浮动停掉再落位：`showXiaobai()` 会在她**原来的位置**（手机/书桌那边）
         * 起步一条 `y → baseY-8` 的循环 tween，这条 tween 每帧都会把 y 拉回去——
         * 2026-11-27 实测：直接 `setPosition` 后她会被那条 bob 一路拽到书桌上方 315，
         * 光雾图标也跟着飘到画面上半屏。
         */
        this.stopXiaobaiBob();
        this.xiaobai.setPosition(spot.x, spot.y);
        this.startXiaobaiBob();
      }
      this.startDialogue(CH01_AFTER_HANDOFF);
      return;
    }
    this.startDialogue(lines);
  }

  /**
   * 命名段播完 → 交回自由活动（`phase === 'prep'`）。
   *
   * 新稿停在「准备完成之后，在这里跟我对话」，紧接周全应下「老郑，你等着，我马上就来救你。」
   * 收尾；这段播完**不进结束卡**：
   * 目标改成「准备好后，跟小白对话」，小白留在原地（就在主角右上方）继续浮动，
   * 玩家自己走过去开口才进第二节。
   */
  private enterPrep(): void {
    // 小白布局在 `handleEvents` 的 objective 分支里统一做（`layoutPrep`），
    // 这样「命名完进入准备」与「读档回到准备」走同一条路。
    this.handleEvents(this.flow.beginPrep());
    /**
     * 收掉战后剧本的游标：`afterStage === 'closing'` 是「命名段 / 战后收尾」的标记，
     * 只在 `phase === 'after'` 时有意义。prep 里还有别的对话（床边短句、战利品、
     * 出发前枢纽），留着它会把这些对话的收尾也当成「命名段结束」再 `enterPrep()` 一次
     * （2026-12-03 实测：床边短句播完会多走一遍 clearDialoguePanel/syncControls）。
     */
    this.afterStage = 'intro';
    this.clearDialoguePanel();
    this.syncControls();
    this.updateNear();
  }

  /**
   * 准备阶段小白的剧情锚点：命名段结束时主角站的位置（房间中心 `CH01_SIT_TILE`）。
   *
   * **不能用玩家当前位置**：读档会把玩家放回存档时的位置，用玩家位置当锚点等于让小白
   * 跟着玩家走（2026-11-29 用户实测：在下方存档再读档，小白跟到下方）。
   */
  private prepXiaobaiAnchor(): MapPoint {
    return tileCenter(this.room, CH01_SIT_TILE[0], CH01_SIT_TILE[1]);
  }

  /**
   * 准备阶段的构图：小白在玩家右上方浮动。
   *
   * 只做「进入 prep 的一次性收口」，落点全部交给 `placeXiaobaiForPrep()`。
   * 幂等：命名刚结束、小白本来就在锚点上时什么都不做，也就没有「小精灵戴在头上」的观感。
   */
  private layoutPrep(): void {
    const xiaobai = this.xiaobai;
    const player = this.player;
    if (!xiaobai || !player) return;
    const run = this.bag.read();
    this.prepLootDone = { bed: run.flags['loot.bed'] === true, desk: run.flags['loot.desk'] === true };
    this.placeXiaobaiForPrep();
    this.syncControls();
    this.syncPrepMarkers();
    this.updateNear();
  }

  /**
   * 把小白摆到准备阶段的唯一构图（`prepXiaobaiSpot`）。**幂等且收敛**。
   *
   * 三条路都走这里，且锚点是**剧情点**（`prepXiaobaiAnchor()`＝房间中心），
   * 所以正常流程（命名段播完）与读档（restore 回 prep）落在同一**世界坐标**，
   * 与「存档时玩家站在哪」无关：
   * - 刚创建/不可见（读档、从手机那边登场）：直接落位再淡入，不从书桌飞过来；
   * - 已经在画面里（命名段刚演完）：短滑行过去，不瞬移；
   * - 已经在锚点上：不动，只恢复浮动。
   *
   * **必须先把挂在她身上的位移 tween 杀掉**：黑场收尾（`DarkPressureRig.restoreActors`）
   * 与起身漂浮都可能在进入 prep 之后才跑完，它们会把刚摆好的构图拉回旧位置。
   * 2026-11-28 用户实测：正常流程停在主角 +100px（趴地收尾点），读档停在 +62px；
   * 而玩家恰好在书桌旁存档时，读档回来她甚至留在手机位置（离锚点「不够远」，旧逻辑不挪）。
   * 2026-11-29 用户实测：上一版把锚点算成「玩家当前位置」，于是读档后小白跟着玩家走。
   * **绝不能把 `player.position` 喂给 `prepXiaobaiSpot()`**——她留在原地等玩家回来对话。
   */
  private placeXiaobaiForPrep(): void {
    const xiaobai = this.xiaobai;
    if (!xiaobai) return;
    const spot = prepXiaobaiSpot(this.prepXiaobaiAnchor(), this.room.tileSize);
    const runId = this.lifecycle.runId;
    this.tweens.killTweensOf(xiaobai);
    this.stopXiaobaiBob();
    const wasVisible = xiaobai.visible;
    // `killTweensOf` 会连「淡入」一起杀掉：可见的人要保证不半透明地停在 prep 里。
    if (wasVisible) xiaobai.setAlpha(1);
    const offX = Math.abs(xiaobai.x - spot.x);
    const offY = Math.abs(xiaobai.y - spot.y);
    // 不可见（读档）/减弱动效/本来就在锚点：直接落位，没有可看的过渡。
    if (!wasVisible) {
      xiaobai.setPosition(spot.x, spot.y);
      this.showXiaobai();
      return;
    }
    if (this.reduced || (offX <= 1 && offY <= 1)) {
      xiaobai.setPosition(spot.x, spot.y);
      this.startXiaobaiBob();
      return;
    }
    this.prepSettle = this.tweens.add({
      targets: xiaobai,
      x: spot.x,
      y: spot.y,
      duration: PREP_XIAOBAI_SETTLE_MS,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.prepSettle = null;
        if (!this.lifecycle.isLive(runId)) return;
        this.startXiaobaiBob();
      },
    });
  }

  /**
   * 准备阶段床边短句：可重复看，不进流程节点。
   *
   * 不碰 `flow`（不推进目标、不进「叫醒郑卿」节点），也不起循环音——
   * 鼾声是台词里的表现型 `sfx` 一声，prep 本来就没有第二条呼噜循环。
   * 对话收尾走 `finishDialogue()` 的通用路径：`syncControls()` 把控制权还回来，
   * `updateNear()` 重新判定，站原地再按一次可以再看。
   */
  private startPrepZheng(): void {
    this.highlightRing?.setVisible(false);
    this.startDialogue([...CH01_PREP_ZHENG_LINES], false);
  }

  // ------------------------------------------------- 准备阶段「出发前枢纽」

  /**
   * 跟小白开口：先播开场句，再出四选项的「出发前」菜单。
   *
   * 2026-12-03 邮件 uid=233：原来这里直接 `finishPrep()`（白闪 → 结束卡），
   * 现在改成「开场句 → 四选项 → 分支回菜单 → 选‘准备好了。’才出发」。
   * 2026-12-05：新增「我再去准备一下。」（关窗回自由活动，不播台词）。
   * 台词真值在 `src/story/ch01-prep.ts`，菜单状态机在 `src/story/prep-hub.ts`。
   */
  private startPrepHub(): void {
    this.prepHub = initialPrepHubState();
    this.prepScript = 'opening';
    this.highlightRing?.setVisible(false);
    this.startDialogue([...CH01_PREP_OPENING]);
  }

  /**
   * 四选项菜单（复用 `openStoryChoice`：不可关闭、按钮不编号、0.22 遮罩）。
   *
   * 菜单内容永远是四项：**问过也不消失**——这是出发前的枢纽，不是 after 段那张
   * 「问过就消失」的提问清单（见 `src/story/prep-hub.ts` 的注释）。
   */
  private openPrepHubMenu(): void {
    if (this.choiceModal?.open === true) return;
    this.choiceActive.value = true;
    this.choiceModal = openStoryChoice(this.mvvm, {
      title: '准备',
      hint: '问过的选项会留着；想出发时随时可以走。',
      // 玩家推进上一句的那一下 Enter 不许选走第一项（规则 38 的「选项层 autoFocus:false」那条路）。
      autoFocus: false,
      items: prepHubMenuItems().map((item) => ({ id: item.id, label: item.label })),
      onPick: (id) => {
        this.choiceModal = null;
        this.choiceActive.value = false;
        this.onPrepPicked(id);
      },
    });
  }

  /**
   * 选了一个选项：1/2 播完回同一个菜单，「我再去准备一下。」关窗回自由活动，
   * 只有「准备好了。」会出发。
   *
   * `pickPrepChoice()` 在非 `menu` 阶段返回 `null`：连点/重复回调不会推进第二次；
   * 不认识的 id 重开菜单，绝不把玩家卡死在空场景里。
   */
  private onPrepPicked(id: string): void {
    const counts = prepSnackCounts(this.bag.read());
    const pick = pickPrepChoice(this.prepHub, id as Ch01PrepChoiceId, counts);
    if (pick === null) {
      // 分支/出发段里重复回调不是「坏 id」：什么都不做（菜单已经关了，再弹一次会叠在台词上）。
      // 只有还在 menu 阶段（真·坏 id，比如改稿后的旧按钮）才重开菜单，不把玩家卡死。
      if (this.prepHub.stage === 'menu') this.openPrepHubMenu();
      return;
    }
    this.prepHub = pick.state;
    if (pick.resumesRoam) {
      // 「我再去准备一下。」：菜单已由 `openStoryChoice` 关掉，这里只把控制权/交互提示还回去。
      // 不调 `startDialogue()`（没有任何台词），也不碰 `flow`（目标仍是「准备好后，跟小白对话」）。
      this.prepScript = null;
      this.syncControls();
      this.updateNear();
      return;
    }
    this.prepScript = pick.departs ? 'ready' : 'branch';
    this.startDialogue([...pick.lines]);
  }

  /**
   * 枢纽段落播完（自然过完或「跳过」）的收尾。
   *
   * - `opening` / `branch`：回同一个四选项菜单，**不推进流程**（目标仍是「准备好后，跟小白对话」）；
   * - `ready`：走既有的白闪 + `finishPrep()`（结束卡 / 第二节），不新写一套出发动画。
   */
  private finishPrepScript(stage: 'opening' | 'branch' | 'ready'): void {
    this.prepScript = null;
    if (stage === 'ready') {
      this.clearDialoguePanel();
      this.finishPrep();
      return;
    }
    if (stage === 'branch') this.prepHub = prepHubAfterBranch(this.prepHub);
    this.clearDialoguePanel();
    this.openPrepHubMenu();
    this.syncControls();
    this.updateNear();
  }

  /** 床/桌的翻找对话：说完由 `finishDialogue()` → `completePrepLoot()` 幂等发战利品。 */
  private startPrepLoot(id: 'bed' | 'desk'): void {
    const run = this.bag.read();
    const flag = id === 'bed' ? 'loot.bed' : 'loot.desk';
    if (run.flags[flag]) {
      this.startDialogue([...CH01_PREP_LOOT_EMPTY[id]], false);
      return;
    }
    this.pendingPrepLoot = id;
    this.startDialogue([...CH01_PREP_LOOT_LINES[id]]);
  }

  private completePrepLoot(): void {
    const id = this.pendingPrepLoot;
    if (!id) return;
    this.pendingPrepLoot = null;
    const before = this.bag.read();
    const run = grantPrepLoot(before, id);
    if (!this.bag.write(run)) {
      audioDirector.action('reject');
      this.showItemToast('保存失败，请重新翻找。');
      this.updateNear();
      this.syncControls();
      return;
    }
    this.guide.loot(run, before);
    this.prepLootDone[id] = true;
    this.syncPrepMarkers();
    const source = this.objectMarks.find(mark => mark.id === id)?.at;
    if (source) this.pickup?.enqueue(source, pickupRows(before, run));
    this.updateNear();
    this.syncControls();
  }

  private showItemToast(text: string): void {
    const plan = getViewportPlan();
    const label = makeSceneText(this, plan.designWidth / 2, plan.designHeight * 0.2, text, {
      size: 28,
      color: GOLD,
      // 屏幕层：压过章节卡/遮幅，又在 Compose UI 之下（不要写裸数字）。
      depth: SCREEN_LAYERS.stamp,
      stroke: 6,
      bold: true,
    });
    const offset = 6 * shakeScale();
    if (offset) this.tweens.add({
      targets: label, x: label.x + offset, duration: 55, yoyo: true, repeat: 1,
    });
    label.setAlpha(0);
    this.tweens.add({
      targets: label,
      alpha: 1,
      duration: 140,
      yoyo: true,
      hold: 1200,
      onComplete: () => label.destroy(),
    });
  }

  private finishPrep(): void {
    this.stopXiaobaiBob();
    this.namingFx?.destroy();
    this.namingFx = null;
    this.nameFx?.destroy();
    this.nameFx = null;
    const events = this.flow.finishPrep();
    const runId = this.lifecycle.runId;
    if (!this.reduced) this.cameras.main.flash(360, 255, 255, 255);
    this.time.delayedCall(this.reduced ? 80 : 360, () => {
      if (!this.lifecycle.isLive(runId)) return;
      this.handleEvents(events);
    });
  }

  /**
   * 打开提问菜单。
   *
   * 还有没问的 → 只列没问的问题（顺序照剧本）；三个都问完 → 只剩收尾那一项。
   * 菜单是**不可关闭**的模态：分支必须选一个，返回键/点遮罩都吞掉（见 `openStoryChoice`）。
   */
  private openInquiryMenu(): void {
    if (this.choiceModal?.open === true) return;
    const items = inquiryMenuItems(CH01_AFTER_INQUIRY, this.afterInquiry);
    const asking = items.some((item) => !item.closing);
    this.choiceActive.value = true;
    this.choiceModal = openStoryChoice(this.mvvm, {
      title: '提问',
      hint: asking ? '问过的问题会从菜单里消失；可以按任意顺序提问。' : '该问的都问完了。',
      autoFocus: false,
      items: items.map((item) => ({ id: item.id, label: item.label })),
      onPick: (id) => {
        this.choiceModal = null;
        this.choiceActive.value = false;
        this.onInquiryPicked(id);
      },
    });
  }

  /** 菜单选项被点：问题 → 播该分支；`closing` → 播收尾段（说完才推进节点）。 */
  private onInquiryPicked(id: string): void {
    if (id === 'closing') {
      this.afterStage = 'closing';
      this.startDialogue(CH01_AFTER_FINALE);
      return;
    }
    const question = questionById(CH01_AFTER_INQUIRY, id as Ch01AfterQuestionId);
    // 不认识的 id（坏存档/改稿）不能把玩家卡死：重新打开菜单。
    if (question === null) {
      this.openInquiryMenu();
      return;
    }
    // 先记「已问」再播：中途点跳过也算问过，菜单不会再把它列出来。
    this.afterStage = 'branch';
    this.afterInquiry = markAsked(CH01_AFTER_INQUIRY, this.afterInquiry, question.id);
    this.startDialogue(question.lines);
  }

  /** 收起对话面板（不动流程，只清显示与非模态状态）。 */
  private clearDialoguePanel(): void {
    this.dialogueVisible.value = false;
    this.dialogueSpeaker.value = '';
    this.dialogueRole = null;
    this.dialogueTone.value = 'default';
    this.dialogueText.value = '';
    this.dialogueHint.value = '继续';
    this.dialoguePageIndex.value = 0;
    this.dialoguePageCount.value = 1;
    // 对话结束/进菜单/回探索：最后一张脸、最后一片光雾都不能继续挂在画面上。
    this.namingFx?.destroy();
    this.namingFx = null;
    this.nameFx?.destroy();
    this.nameFx = null;
    this.portrait?.hide();
    this.cg?.hide();
    this.emotionBubble?.hide();
  }

  /**
   * 黑屏演出：「场景突然变成全黑，只有周全和小白存在」。
   *
   * 用一块夹在 `fog` 与 `characters` 之间的纯黑矩形压住世界层——地板、床、家具、舞台框
   * 都在角色之下，所以全黑；周全（`characterDepth()` ≥ 1000）与小白（`effects`）仍可见。
   * 同时在黑幕之上的只有飘尘与交互提示，一并收掉。
   */
  private setBlackout(on: boolean): void {
    if (on) {
      if (this.blackoutRect) return;
      const plan = getViewportPlan();
      this.blackoutRect = this.add
        .rectangle(0, 0, plan.designWidth, plan.designHeight, 0x05060a, 1)
        .setOrigin(0, 0)
        .setDepth(LAYERS.fog + 10)
        .setAlpha(this.reduced ? 1 : 0);
      // 不是硬切：240ms 把房间「抽走」，眼睛能读出是「光没了」而不是跳帧。
      if (!this.reduced) {
        this.tweens.add({
          targets: this.blackoutRect,
          alpha: 1,
          duration: 240,
          ease: 'Sine.easeIn',
        });
      }
      for (const object of this.ambientFx) this.setObjectVisible(object, false);
      this.highlightRing?.setVisible(false);
      this.cg?.hide();
      this.emotionBubble?.hide();
      return;
    }
    // 「恢复」要幂等：没黑过也照样把该恢复的恢复（跳过时黑屏可能没演过）。
    this.blackoutRect?.destroy();
    this.blackoutRect = null;
    for (const object of this.ambientFx) this.setObjectVisible(object, true);
    // 压迫演出是表现型，但「已经起来的低频/心跳/小白放大」必须收干净：
    // 自然过完、跳过、切场都走这里（幂等）。
    this.releaseDarkPressure();
  }

  /** 演一拍黑场胁迫（第一次自动建 rig）。 */
  private playDarkBeat(beat: DarkBeat): void {
    if (!this.player || !this.xiaobai || !this.xiaobai.visible) return;
    // 小白的常态浮动会和 rig 的位置/缩放 tween 抢，先停，收尾时再起。
    this.cancelXiaobaiBobResume();
    this.stopXiaobaiBob();
    if (!this.dark) {
      this.dark = new DarkPressureRig({
        scene: this,
        player: this.player,
        xiaobai: this.xiaobai,
        reduced: this.reduced,
        // 收尾时人已经趴下：小白落到「趴着的头」旁边，而不是悬在站立头高。
        releaseSpot: () => this.xiaobaiReleaseSpot(),
      });
    }
    this.dark.play(beat);
  }

  /** 收起压迫演出，并把小白恢复正常浮动（回调里要过生命周期闸）。 */
  private releaseDarkPressure(): void {
    const rig = this.dark;
    if (!rig) return;
    rig.release();
    this.cancelXiaobaiBobResume();
    this.stopXiaobaiBob();
    const runId = this.lifecycle.runId;
    this.xiaobaiBobResume = this.time.delayedCall(this.reduced ? 0 : 340, () => {
      this.xiaobaiBobResume = null;
      if (!this.lifecycle.isLive(runId)) return;
      // 340ms 内已经开了新一轮压迫：别让常态浮动去抢 rig 的位置 tween。
      if (this.dark?.isActive === true) return;
      this.startXiaobaiBob();
    });
  }

  private cancelXiaobaiBobResume(): void {
    this.xiaobaiBobResume?.remove(false);
    this.xiaobaiBobResume = null;
  }

  /** 环境氛围对象（容器/Graphics）都支持 setVisible；用鸭子类型避免为三种返回类型各写一份。 */
  private setObjectVisible(object: Phaser.GameObjects.GameObject, visible: boolean): void {
    const target = object as Phaser.GameObjects.GameObject & {
      setVisible?: (value: boolean) => unknown;
    };
    target.setVisible?.(visible);
  }

  private handleDialogueEvents(events: readonly DialogueEvent[]): void {
    for (const event of events) {
      if (event.type === 'line') {
        const firstPage = event.pageIndex === 0;
        // 旁白不显示「旁白」两个字，文字改用天蓝色；说话人变化也要反映在逐字音上。
        // 系统提示行（`systemNote`）走 `speakerToneForLine()`：不画名字、正文用系统黄。
        const tone = speakerToneForLine(event.line);
        this.dialogueRole = event.line.role ?? null;
        this.dialogueTone.value = tone;
        this.dialogueSpeaker.value = speakerLabelForLine(event.line);
        this.dialoguePageIndex.value = event.pageIndex;
        this.dialoguePageCount.value = event.pageCount;
        // 状态型 cue 走游标（跨行也要生效）；表现型 cue 才挂在这一行的显示上。
        this.applyStateCueAt(event.index, event.line);
        // 大字档一句分成多页时每页都会重新派发 line；换脸、一次性音效与画面特效只在本行第一页做一次。
        if (firstPage) {
          // 谁开口谁上脸：旁白保持、没立绘的角色收脸、CG/黑场行不叠立绘。
          this.portrait?.alignForLine(event.line);
          this.applyLineCue(event.line);
        }
        this.recordHistory(event);
        if (this.dialogueRole === 'xiaobai' || event.speaker === '小白') this.showXiaobai();
      } else if (event.type === 'type') {
        this.dialogueText.value = event.text;
        this.dialogueHint.value = event.done ? '继续' : '补全';
        this.dialoguePageIndex.value = event.pageIndex;
        this.dialoguePageCount.value = event.pageCount;
        const gained = event.typedCount - this.lastTyped;
        if (gained > 0 && gained <= 2) {
          const voice = typeVoiceForSpeaker(event.speaker, this.dialogueRole ?? undefined);
          // 黑场里小白的逐字音压低半度：同样一句话，听起来就不像平时的她。
          audioDirector.playTypeBlip(voice, {
            rate: this.dark?.isActive === true && voice === 'xiaobai' ? 0.78 : 1,
          });
        }
        this.lastTyped = event.typedCount;
        // 黑场收尾：喘完这一声就撑起来站好（跳过不补演，收尾会清掉趴姿）。
        if (
          event.done &&
          this.getUpPending &&
          event.index === this.getUpIndex &&
          event.pageIndex === event.pageCount - 1
        ) {
          this.getUpPending = false;
          this.cancelAutoAdvance();
          this.startGetUp();
          return;
        }
        // 战后回来的首句征召旁白打完 → **只武装**醒来 CG 的停帧门（2026-12-03 用户要求）：
        // CG 留在屏幕上、不排自动播放、不推进台词；玩家点一下才 `startWakePerformance()`。
        // 这里**不许**直接调 `startWakePerformance()`——表演的第一件事就是收起 CG，
        // 那样 CG 就又只停留了打字那一下（用户报的「很短暂」）。
        if (
          event.done &&
          event.index === 0 &&
          event.pageIndex === event.pageCount - 1
        ) {
          const hold = reduceWakeCgHold(this.wakeCgHold, 'first-line-typed');
          if (hold.effect === 'arm') {
            this.wakeCgHold = hold.phase;
            this.cancelAutoAdvance();
            return;
          }
        }
        if (event.done) this.scheduleAutoAdvance();
        else this.cancelAutoAdvance();
      } else if (event.type === 'complete') {
        this.story.complete();
        this.cancelAutoAdvance();
        this.finishDialogue();
        return;
      }
    }
  }

  /** 收进对话记录；只在首次看到某一行时写入，分页重绘不重复。 */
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

  private cancelAutoAdvance(): void {
    this.reading.cancel();
    this.autoTimer?.remove();
    this.autoTimer = null;
  }

  /**
   * 自动播放：一句/一页打完后按阅读时长推进。
   *
   * 同一时刻只保留一个计时器；玩家点屏幕会先取消它，再手动推进。
   */
  private scheduleAutoAdvance(): void {
    this.cancelAutoAdvance();
    if (this.story.fast.value || this.historyModal?.open) return;
    if (this.menuModal?.open === true) return;
    // 醒来 CG 停帧期间**禁止**自动继续：自动播放（含中途点「自动」）也不能绕过「点击才走」。
    if (this.wakeCgHold === 'holding') return;
    if (this.performing || !settings.autoAdvance || !this.dialogue) return;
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
    if (this.performing) return;
    if (this.menuModal?.open === true) return;
    if (this.historyModal?.open === true) return;
    this.cancelAutoAdvance();
    this.historyModal = openDialogueHistory(this.mvvm, this.history.entries, {
      onClose: () => {
        this.historyModal = null;
        // 关闭记录后按当前状态恢复自动播放（不重复计时）。
        if (this.dialogue) this.scheduleAutoAdvance();
      },
    });
  }

  private advanceDialogue(): void {
    if (this.story.blocked || this.historyModal?.open) return;
    if (this.reading.pressed) return;
    if (!this.dialogue || this.performing || this.getUpLock) return;
    if (this.menuModal?.open === true) return;
    if (this.mvvm.modal.top !== null || this.exitModal?.open === true) return;
    this.cancelAutoAdvance();
    /**
     * 醒来 CG 停帧：这一下点击是**放行**，不是「推进到下一句」。
     *
     * 点了才收 CG、演坐起；`perform` 分支里**不许**再 `requestAdvance()`，
     * 否则坐起表演会跟「下一句台词已经上屏」叠在一起（台词跑在 CG 后面演）。
     */
    const hold = reduceWakeCgHold(this.wakeCgHold, 'advance');
    if (hold.effect === 'perform') {
      this.wakeCgHold = hold.phase;
      if (!this.startWakePerformance()) {
        // 坐姿素材缺失时表演起不来：CG 不能一直挂着，这一下点击退回「普通继续」。
        this.handleDialogueEvents(this.dialogue.requestAdvance());
      }
      return;
    }
    this.handleDialogueEvents(this.dialogue.requestAdvance());
  }

  /** 梦话播完才演起身。跳过时直接调用同一个收尾，不重放床边台词。 */
  private walkToSleepingZheng(): void {
    this.roomView?.setChairVisible(true);
    this.startPerformance(DORM_BEDSIDE_WALK, () => {
      this.stopWalkTween();
      this.player?.setSitting(false);
      this.player?.moveTo(tileCenter(this.room, ...DORM_BEDSIDE), 'right', false, 0);
      this.roomView?.tuckIn(!this.reduced);
      audioDirector.playSfxAt(PALACE_ASSET_KEYS.sfx.cloth, { volume: 0.32 });
      this.startPerformance({ id: 'bedside', steps: [{ kind: 'wait', ms: 650, reducedMs: 100 }] },
        () => this.startDialogue(YANGXIN_DORM_BEDSIDE));
    });
  }

  private finishEpilogue(): void {
    if (this.flow.state.phase !== 'afterYangxin') return;
    this.stopSnore();
    this.evening = 'yangxinDone';
    this.roomView?.setChairVisible(true);
    this.roomView?.tuckIn(false);
    this.player?.setSitting(false);
    this.player?.moveTo(tileCenter(this.room, ...DORM_BEDSIDE), 'right', false, 0);
    this.ended = true;
    this.cardActive.value = true;
    this.handleEvents(this.flow.nodeCompleted());
    this.syncControls();
    this.openEpilogueCard();
  }

  private openEpilogueCard(): void {
    const saved = this.preview || saveProgress('yangxin.done');
    if (saved) audioDirector.playSfxAt(CH01_ASSET_KEYS.audio.chapterChime, { volume: 0.38 });
    const run = this.lifecycle.runId;
    const stay = () => {
      if (!this.lifecycle.isLive(run)) return;
      this.ended = false;
      this.cardActive.value = false;
      this.syncControls();
    };
    openDormEpilogueCard(this.mvvm, {
      ...(!saved ? { onRetry: () => this.openEpilogueCard() } : {}),
      onStay: stay,
      onTitle: () => {
        void enterModule(this, 'title').then(result => { if (!result.ok) stay(); }).catch(stay);
      },
    });
  }

  private finishDialogue(): void {
    const walkToBed = this.dialogue?.isComplete && this.dialogueLines === YANGXIN_DORM_REVIEW;
    this.cancelAutoAdvance();
    // 光雾运算（表现型）不管自然播完还是跳过，图层都必须收干净。
    this.namingFx?.destroy();
    this.namingFx = null;
    this.nameFx?.destroy();
    this.nameFx = null;
    // 先补状态型 cue（BGM…），再推进节点：
    // - 跳过时那些行从没显示过，但它们改的状态必须生效；
    // - 自然过完时游标已在末尾，这里什么也不做（行为与改动前一致）；
    // - 放在 `nodeCompleted()` 之前，节点完成事件自己再切曲时以后者为准。
    this.flushStateCues();
    if (this.flow.state.phase === 'afterYangxin') {
      this.dialogue = null;
      this.clearDialoguePanel();
      if (walkToBed) this.walkToSleepingZheng();
      else this.finishEpilogue();
      return;
    }
    // 黑屏是表现型（跳过不补演），但「已经黑掉的画面」必须收尾：
    // 否则跳过收尾段会把结束卡/下一节压在黑屏上。
    // 先清趴姿再撤黑屏：`setBlackout(false)` 会让压迫演出收尾（小白落点查 proneSprite），
    // 顺序反了会把她留在「趴着的头」旁边，而人已经站起来了。
    this.clearPronePose();
    this.setBlackout(false);
    // 玩家用「跳过」提前结束征召段时，起身表演还没播过；至少把坐姿切回站立，
    // 别让后面的结束卡背后还坐着一个已经「站起来」说过话的人。
    // 醒来 CG 的停帧门也在这里放掉（`release`）：清标记、收 CG、坐姿回站立，
    // 跳过之后不能留一张 CG 挂在提问菜单/结束卡后面。
    const wakeHold = reduceWakeCgHold(this.wakeCgHold, 'skip');
    this.wakeCgHold = wakeHold.phase;
    if (wakeHold.effect === 'release') {
      this.suppressWakeCg = true;
      this.cg?.hide();
      this.player?.setSitting(false);
    }
    this.dialogue = null;
    if (this.pendingPrepLoot) {
      this.clearDialoguePanel();
      this.completePrepLoot();
      return;
    }
    /**
     * 准备阶段的「出发前枢纽」是多段剧本：开场句与选项 1/2 的分支播完**都不能**推进节点，
     * 要回到同一张四选项菜单；只有选「准备好了。」播完出发句才进结束卡。
     * 「我再去准备一下。」不走台词，收尾在 `onPrepPicked()` 里直接还控制权。
     * 其余 prep 对话（「看看郑卿」短句、战利品）`prepScript === null`，照原路走。
     */
    const prepScript = this.prepScript;
    if (prepScript !== null) {
      this.finishPrepScript(prepScript);
      return;
    }
    /**
     * 战后「从宫殿逃出之后」是多段剧本：intro / 提问分支播完都**不能**推进节点，
     * 要回到提问菜单（问过的从菜单消失），三个都问完再播收尾段。
     */
    if (this.flow.state.currentNode === 'after' && this.afterStage !== 'closing') {
      this.clearDialoguePanel();
      this.openInquiryMenu();
      this.syncControls();
      this.updateNear();
      return;
    }
    /**
     * 命名段（`afterStage === 'closing'`）播完 → 交回自由活动（prep），**不进结束卡**。
     *
     * 新稿最后一句是「准备完成之后，在这里跟我对话，我会带你再次进入郑卿的梦域空间」，
     * 之后还有周全应下的「老郑，你等着，我马上就来救你。」（2026-12-03 加稿，本段最后一句）；
     * 玩家要自己走到小白身边开口，第二节才开（`finishPrep()`）。
     */
    if (this.afterStage === 'closing') {
      this.enterPrep();
      return;
    }
    // 回忆段一旦开始，《危机来临》就保持到离开寝室（梦域战斗会接手切曲）；
    // 即使玩家中途点「跳过」也不切回日常，情绪不能断。
    const next = this.flow.nodeCompleted();
    this.handleEvents(next);
    // 如果 next 又开了对话，startDialogue 会把 visible 保持为 true，避免 Branch 闪一下探索按钮。
    if (!this.dialogue) this.clearDialoguePanel();
    this.syncControls();
    this.updateNear();
  }

  /**
   * 任务追踪标记（2026-12-12 邮件 uid=256 第 2 条）。
   *
   * 用户原话：「现在的蓝色圈加箭头在日常里出现画风太突兀，不要了。追踪改成以下形式：
   * 如果追踪目标在屏幕显示范围，则追踪目标上黄色五角星闪烁。如果追踪目标不在屏幕显示范围内，
   * 主角与追踪目标的连线和屏幕边界的交点上出现醒目的指向目标的蓝色三角荧光箭头并且闪烁。」
   *
   * 所以这里只做两件事：
   * 1. 每帧收敛任务表与追踪状态（规则在 `src/story/quests.ts`）；
   * 2. 把「现在该不该显示、目标是谁、星标锚点在哪」交给 `QuestMarkers`——
   *    「屏幕内还是屏幕外」由 `quest-marker-geometry.ts` 的纯函数按 `camera.worldView` 判定，
   *    场景里不写这条 if。
   *
   * 每帧在 `update()` 最前面收敛：之后的暂停分支（菜单/卡面/对话/表演/转场/任务面板）
   * 全部提前 return，所以标记一定跟着一起收掉（与旧指引盘完全相同的语义）。
   */
  private syncQuestMarkers(): void {
    this.questsAvailable.value = this.canOpenQuests();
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
      this.performing ||
      this.transitioning ||
      this.ended ||
      this.cutscene !== null ||
      this.menuModal?.open === true ||
      this.choiceModal?.open === true ||
      this.questPanel?.open === true ||
      // 只有自由活动（explore / prep）才有「走进目标」这件事：
      // 战后征召、命名、黑场胁迫这些演出段落里收掉标记。
      !this.isFreeRoam();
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
   * 星标钉在哪：动态角色（小白）抬到**头顶上方**，静态点（床/书桌）浮在该点上方一点。
   *
   * 目标点本身是「脚底/物件中心」，星标直接画上去会糊在人物脸上，所以这里只负责把
   * 世界坐标往上抬。**屏幕内/外的判定看星标锚点**（`quest-marker-geometry.ts`：
   * 星被上边缘切掉时改画边界箭头），箭头方向仍指向目标点。
   */
  private questStarAnchor(quest: QuestView, point: MapPoint): MapPoint {
    const headTop = this.questTargetTop(quest);
    if (headTop !== null) return { x: point.x, y: headTop - QUEST_STAR_HEAD_PAD };
    return { x: point.x, y: point.y - QUEST_STAR_POINT_LIFT };
  }

  /** 动态目标的头顶高度；静态目标返回 null。 */
  private questTargetTop(quest: QuestView): number | null {
    if (quest.targetActor === 'xiaobai' && this.xiaobai) {
      return this.xiaobai.getBounds().top;
    }
    return null;
  }

  private syncQuestFeedback(): void {
    const ready = this.canOpenQuests();
    const current = this.questViews.find(row => row.status === 'active');
    this.questSummary.value = ready ? current?.detail ?? this.objective.value : '';
    this.questFeedback?.sync(this.questViews, ready, this.mvvm.root.safeAreaInsets.top);
  }

  /** 每帧收敛任务快照与追踪状态（纯规则在 `src/story/quests.ts`）。 */
  private syncQuestTracking(): void {
    this.questViews = this.buildQuestViews();
    this.tracking = reconcileTracking(
      this.tracking,
      this.flow?.state.phase ?? 'intro',
      this.questViews,
      primaryQuestId(this.questViews),
    );
  }

  /** 当前进度下的任务列表：文案来自 `src/story/ch01-dorm.ts`，坐标在这里解析。 */
  private buildQuestViews(): readonly QuestView[] {
    return dormQuestRows(this.flow?.state.phase ?? 'intro', {
      talkedZheng: this.flow?.state.talkedZheng === true,
      phoneFound: this.flow?.state.phoneFound === true,
    }).map((row) =>
      questView(DORM_QUESTS[row.id], row.status, this.resolveQuestTarget(DORM_QUESTS[row.id])),
    );
  }

  /**
   * 任务目标 → 世界坐标。
   *
   * 寝室只有两种：格坐标（郑卿的床 / 书桌）和动态的小白。
   * 小白没成形/已经收起来时返回 null——面板显示「暂时不在场上」，标记先收起来，
   * 但**追踪状态保留**（与御膳房同一条取舍）。
   */
  private resolveQuestTarget(def: QuestDef): MapPoint | null {
    if (def.targetActor === 'xiaobai') {
      const xiaobai = this.xiaobai;
      if (!xiaobai || !xiaobai.visible) return null;
      return { x: xiaobai.x, y: xiaobai.y + XIAOBAI_GUIDE_FOOT_OFFSET };
    }
    if (def.targetTile) return tileCenter(this.room, def.targetTile[0], def.targetTile[1]);
    return null;
  }

  /** 现在能不能打开任务面板：只有自由活动、且没有任何模态/演出在图上一层时。 */
  private canOpenQuests(): boolean {
    return (
      this.isFreeRoam() &&
      this.dialogue === null &&
      !this.cardVisible &&
      !this.performing &&
      !this.transitioning &&
      !this.ended &&
      this.cutscene === null &&
      this.menuModal?.open !== true &&
      this.choiceModal?.open !== true &&
      this.questPanel?.open !== true
    );
  }

  /**
   * 左上角目标区 → 任务面板。
   *
   * 打开前把任务表再收敛一次（面板拿的是快照）；面板开着时 `update()` 早退，世界不动。
   * 点「追踪/停止追踪」交回 `withManualToggle()`：同一时刻只能追一条、手动停止不被自动追踪
   * 顶回来，两条规则都在 `src/story/quests.ts` 里。
   */
  private openQuests(): void {
    if (!this.canOpenQuests()) return;
    this.syncQuestTracking();
    const guided = this.guideStep === 'dorm.quests';
    this.questPanel = openQuestPanel(this.mvvm, {
      guided,
      location: '寝室',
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
        if (guided) this.showGuide(null);
      },
    });
    if (guided) this.showGuide('quest.list');
  }

  /**
   * DEV 验收后门：`__avmCh01()` 返回寝室当前的任务/追踪/目标标记状态。
   *
   * 寝室此前没有后门（战斗/御膳房各有一个）；任务追踪必须能从读数断言
   * 「追踪的是哪条、目标解析到没有、标记是星还是箭头」，不能只靠截图猜。
   */
  private installDebugHook(): void {
    if (!import.meta.env.DEV) return;
    const hook = () => ({
      phase: this.flow?.state.phase ?? 'intro',
      freeRoam: this.isFreeRoam(),
      objective: this.objective.value,
      dialogueOpen: this.dialogue !== null,
      epilogueCard: this.ended && this.flow?.state.phase === 'yangxinDone',
      dialogueLine: this.dialogue?.currentLine?.text ?? null,
      sitting: this.player?.isSitting ?? false,
      cardVisible: this.cardVisible,
      performing: this.performing,
      quests: this.questViews.map((quest) => ({
        id: quest.id,
        title: quest.title,
        status: quest.status,
        trackable: quest.targetLabel !== null,
        target: quest.target ? { x: Math.round(quest.target.x), y: Math.round(quest.target.y) } : null,
      })),
      trackedId: this.tracking.trackedId,
      manual: this.tracking.manual,
      questsAvailable: this.questsAvailable.value,
      trackedTarget: trackedQuest(this.questViews, this.tracking.trackedId)?.target ?? null,
      questPanelOpen: this.questPanel?.open === true,
      guide: this.guideStep,
      questPanelView: this.questPanel?.view ?? null,
      questPanelSelected: this.questPanel?.selectedId ?? null,
      /**
       * 追踪标记（邮件 256 第 2 条）：`mode` = target（屏内星标）/ edge（屏外箭头）/ hidden。
       * `star` 是世界坐标，`arrow` 是屏幕坐标 + 朝向，验收脚本据此断言两态，不靠截图猜。
       */
      questMarker: this.questMarkers?.state ?? null,
      questMarkerHidden: this.questMarkers?.hiddenReason ?? null,
      player: this.player ? { x: this.player.position.x, y: this.player.position.y } : null,
      xiaobai: this.xiaobai
        ? {
            x: this.xiaobai.x,
            y: this.xiaobai.y,
            scale: this.xiaobai.scale,
            alpha: this.xiaobai.alpha,
            visible: this.xiaobai.visible,
          }
        : null,
      darkActive: this.dark?.isActive === true,
      /** 当前命中的交互点与右下按钮文案（验收「书桌前不是叫醒郑卿」用）。 */
      near: this.near?.id ?? null,
      nearXiaobai: this.nearXiaobai,
      nearPrepZheng: this.nearPrepZheng,
      interactLabel: this.interactLabel.value,
      interactAvailable: this.interactAvailable.value,
    });
    /**
     * DEV：走 `interact()` 的同一条入口，不必真的走到物件旁边。
     *
     * 与御膳房后门的 `interact(id)` 同一套做法：验收「从只有一条任务推进到两条」时，
     * 需要真的把剧情推到「找到手机」前一刻，而不是直接改内部字段。
     */
    const interact = (id: string): unknown => {
      const target = this.room.interactables.find((item) => item.id === id) ?? null;
      if (!target) return null;
      this.near = target;
      this.interact();
      return null;
    };
    (window as unknown as { __avmCh01Interact?: typeof interact }).__avmCh01Interact = interact;
    (window as unknown as { __avmCh01?: typeof hook }).__avmCh01 = hook;
  }

  private syncControls(): void {
    const canExplore =
      this.isFreeRoam() &&
      this.dialogue === null &&
      !this.cardVisible &&
      !this.ended &&
      !this.transitioning &&
      !this.performing &&
      // 选项菜单是模态：摇杆也一并关掉（`update()` 会早退，这里再收一次更直观）。
      this.choiceModal?.open !== true &&
      // 任务面板同理：开着时不能在世界里走动。
      this.questPanel?.open !== true;
    this.joystick?.setEnabled(canExplore);
    if (canExplore && !this.evening) this.startExploreAudio();
    this.updateNear();
  }

  /** 这一行显示出来了：应用它自己的状态型 cue，并把游标推到它之后。 */
  private applyStateCueAt(index: number, line: DialogueLine): void {
    this.applyStateCues(stateCuesOfLine(line));
    this.stateCueCursor = Math.max(this.stateCueCursor, index + 1);
  }

  /**
   * 把「从游标到这段对话末尾」还没生效的状态型 cue 补上（跳过 / 自然结束时调用）。
   *
   * 只补一次：归约完把游标推到末尾，重复调用是空操作。
   */
  private flushStateCues(): void {
    if (!this.dialogue) return;
    const pending = reduceStateCues(this.dialogueLines, this.stateCueCursor);
    this.stateCueCursor = this.dialogueLines.length;
    this.dialogueLines = [];
    this.applyStateCues(pending);
  }

  /**
   * 执行状态型 cue。
   *
   * 同一首正在播就不重复 `play()`：节点完成事件（`handleEvents`）总是后执行、
   * 以它为准，这里不抢。
   */
  private applyStateCues(cues: DialogueStateCues): void {
    if (cues.bgm === undefined) return;
    if (bgmManager.currentBgmId === cues.bgm && bgmManager.currentSound?.isPlaying === true) {
      return;
    }
    bgmManager.play(cues.bgm);
  }

  /**
   * **表现型 cue**：只有这一行真的显示出来才播（跳过不补）。
   *
   * 状态型 cue（`bgm`）**不许**挂在这里——那是「这行被看见」才生效的写法，
   * 跳过就会丢（2026-11-15 寝室「叫醒郑卿」跳过丢《危机来临》）。走
   * `applyStateCueAt()` / `flushStateCues()`，分类见 `DIALOGUE_CUE_KINDS`。
   */
  private applyLineCue(line: DialogueLine): void {
    if (this.flow.state.phase === 'afterYangxin' && line.portraitEmotion === 'sleeping') {
      this.stopSnore();
      this.roomView?.stir(this.reduced);
      audioDirector.playSfxAt(PALACE_ASSET_KEYS.sfx.cloth, { volume: 0.34 });
    }
    // 黑屏与一次性音效都是**表现型**：只有这一行真的被看见才执行，跳过不补播。
    // （黑屏的「恢复」另外由 `finishDialogue()` 无条件兜底，见 `setBlackout`。）
    // 压迫解除这一行：先确保趴姿已建（快点时 480ms 还没到），小白才有力气落到「趴着的头」旁边。
    if (line.dark === 'release') this.settlePronePose();
    // 先演「这一拍」再撤黑屏：`release` 行同时带 `dark:'release'` 与 `blackout:false`，
    // 而 `setBlackout(false)` 会立刻走 `releaseDarkPressure()` → `rig.release()`（active=false）。
    // 顺序反了的话 `dark.play('release')` 看到的就是「已经收过」的 rig，释压音与吐气永远不会响
    // （2026-12-24 运行时音频日志实测：整段没有 `ch01_dark_release` / `gasp`）。
    if (line.dark !== undefined) this.playDarkBeat(line.dark);
    if (line.blackout !== undefined) this.setBlackout(line.blackout);
    // 惨叫拍：过 480ms 把人生生压趴下。
    if (line.dark === 'crush') this.scheduleCollapseToProne();
    if (line.sfx !== undefined) {
      // 目前只有鼾声一条，音量/音高沿用场景默认；以后要按行控音量再把 cue 改成对象。
      audioDirector.playSfxAt(line.sfx, { volume: 0.55, rate: 0.95 });
    }
    // 战后第一句会先盖着醒来 CG（旁白是「坐在寝室地板上」）；起身表演开始后不再让
    // 后续 `cg: wake` 把画面重新盖上，否则坐→站的过程全在 CG 底下，玩家根本看不见。
    const suppressedWakeCg =
      this.suppressWakeCg && line.cg === CH01_ASSET_KEYS.cg.wake;
    if (line.cg !== undefined && !suppressedWakeCg) {
      this.cg?.show(line.cg, line.fx);
    } else if (this.flow?.state.currentNode !== 'after') {
      // 战后整段征召都在同一个画面里（醒来 CG → 坐起 → 起身）；中途切回站着的寝室会穿帮，
      // 所以 after 节点没有显式 cg 时保持上一张醒来 CG，等整段结束再收起。
      this.cg?.hide();
    }

    if (line.emotion !== undefined) {
      this.emotionHoldUntil = this.time.now + 700;
      this.showEmotion(line.emotion, line.emotionBy);
    } else {
      this.emotionHoldUntil = 0;
      this.emotionBubble?.hide();
    }

    // 有 CG 的行由 `CgOverlay` 自己吃 flash/glitch（它知道图什么时候换），
    // 这里只处理「没有 CG」时的画面特效。
    if (line.fx !== undefined && line.cg === undefined) this.playLineFx(line.fx);
  }

  /**
   * 表现型画面特效：只有这一行真的被看见才播，跳过不补。
   *
   * - `flash` / `shake`：原来的白闪与轻震；
   * - `chill`：冷蓝一闪 + 一下轻震（「一阵冷风从脖颈吹过」）；
   * - `naming*`：命名段光雾运算三拍（`src/ui/naming-fx.ts`）；
   * - `sparkle`：主角头顶一小圈星火（「好耶！」）。
   */
  private playLineFx(fx: NonNullable<DialogueLine['fx']>): void {
    const camera = this.cameras.main;
    switch (fx) {
      case 'flash':
        if (!this.reduced) camera.flash(240, 255, 255, 255);
        return;
      case 'shake':
        if (!this.reduced) shakeCamera(camera, 140, 0.004);
        return;
      case 'chill': {
        // 冷风 ≠ 一闪就没的白光：冷蓝闪 + 一下轻震 **再加** 一层冷色暗角脉冲，
        // 亮度只维持 260ms 的闪光很难被眼睛抓住（2026-11-26 实机截图确认只剩「没变化」）。
        const vignette = addVignette(this, {
          color: 0x0a1a33,
          alpha: 0.55,
          depth: LAYERS.cinematic - 10,
        });
        if (this.reduced) {
          vignette.setAlpha(0.26);
          this.time.delayedCall(520, () => vignette.destroy());
          return;
        }
        camera.flash(320, 150, 196, 255);
        shakeCamera(camera, 220, 0.0024);
        vignette.setAlpha(0);
        this.tweens.add({
          targets: vignette,
          alpha: { from: 0, to: 0.55 },
          duration: 260,
          hold: 240,
          yoyo: true,
          ease: 'Sine.easeOut',
          onComplete: () => vignette.destroy(),
        });
        return;
      }
      case 'glitch':
        // 没有 CG 可抖时不抖镜头：屏幕抖动留给更重的拍子（起身/压迫）。
        return;
      case 'naming':
        this.playNamingFx('flourish');
        return;
      case 'naming-collapse':
        this.playNamingFx('collapse');
        return;
      case 'naming-settle':
        this.playNamingFx('settle');
        return;
      case 'rename':
        this.playNameRename();
        return;
      case 'sparkle': {
        const head = this.player?.headPoint;
        if (!head) return;
        // 让开心气泡先冒出来（它挂在同一个头顶），星火晚 140ms 再从四周炸开，
        // 否则星火会被气泡整个盖住（实测只剩气泡）。
        const runId = this.lifecycle.runId;
        this.time.delayedCall(this.reduced ? 0 : 140, () => {
          if (!this.lifecycle.isLive(runId)) return;
          sparkBurst(this, head.x, head.y - 26, {
            color: 0xffe9a8,
            count: 14,
            reduced: this.reduced,
          });
        });
        return;
      }
    }
  }

  /**
   * 名字改名演出：白光划过 + 马赛克数据渐变（`src/ui/name-rename-fx.ts`）。
   *
   * 锚点是对话面板里的说话人标签；面板还没渲染出来（战斗插入对话等）就什么都不演，
   * 名字照旧直接切换——演出是表现型，绝不能因为缺锚点挡住流程。
   */
  private playNameRename(): void {
    if (this.reduced) return;
    const label = this.speakerNameLabel;
    if (!label || !label.scene) return;
    this.nameFx?.destroy();
    this.nameFx = new NameRenameFxRig({
      scene: this,
      label,
      reduced: this.reduced,
      seed: this.seed,
    });
    this.nameFx.play();
  }

  /** 命名段光雾：三拍共用一只 rig；`settle` 之后把小白恢复常态浮动。 */
  private playNamingFx(stage: 'flourish' | 'collapse' | 'settle'): void {
    const xiaobai = this.xiaobai;
    if (stage === 'flourish') {
      if (!xiaobai || !xiaobai.visible) return;
      // 小白常态浮动会和光雾锚点抢构图，运算期间先停。
      this.stopXiaobaiBob();
      if (!this.namingFx) {
        this.namingFx = new NamingFxRig({
          scene: this,
          xiaobai,
          // 小白是浮空的：地面冷光落在她脚下的地面上（与 `isNearXiaobai()` 同一口径）。
          groundY: xiaobai.y + CH01_STAND_HEAD_CENTER_OFFSET,
          reduced: this.reduced,
          seed: this.seed,
        });
      }
      this.namingFx.flourish();
      return;
    }
    if (stage === 'settle') {
      this.namingFx?.settle();
      const runId = this.lifecycle.runId;
      this.time.delayedCall(this.reduced ? 0 : 620, () => {
        if (!this.lifecycle.isLive(runId)) return;
        this.startXiaobaiBob();
      });
      return;
    }
    this.namingFx?.collapse();
  }

  private showEmotion(
    kind: NonNullable<DialogueLine['emotion']>,
    by?: DialogueLine['emotionBy'],
  ): void {
    const target =
      by ??
      (this.dialogueSpeaker.value.includes('郑卿')
        ? 'zheng'
        : this.dialogueRole === 'xiaobai' || this.dialogueSpeaker.value === '小白'
          ? 'xiaobai'
          : 'zhou');

    if (target === 'zheng') {
      const zheng = this.room.interactables.find((item) => item.id === 'zheng');
      if (!zheng) return;
      // 郑卿的判定点在枕头左侧（床沿）；+88 正好落到床上那颗脑袋的中心。
      // 判定点 2026-11-06 从行 13 下移到 14，气泡底部要跟着回抬一格（-62 → -84），
      // 否则尾巴（at.y - 52）会扎进头发里：行 14 时 at.y=412.1，头顶在 y≈340。
      const at = interactableCenter(this.room, zheng);
      this.emotionBubble?.show(kind, at.x + 88, at.y - 84, 900);
      return;
    }

    if (target === 'xiaobai' && this.xiaobai?.visible === true) {
      this.emotionBubble?.show(kind, this.xiaobai.x, this.xiaobai.y - 46, 900);
      return;
    }

    const player = this.player;
    if (!player) return;
    const head = player.headPoint;
    this.emotionBubble?.show(kind, head.x, head.y, 900);
  }

  private startSnore(): void {
    // 走 audioDirector 的循环表（而不是裸 this.sound.add）：场景 shutdown / restart 时
    // 由登记表统一停掉，呼噜不会跟着玩家回到标题页。
    const handle = audioDirector.playLoop(CH01_ASSET_KEYS.audio.snore, { volume: 0 });
    if (!handle) return;
    this.snore = handle;
    this.tweens.add({
      targets: handle.sound,
      volume: settings.muted ? 0 : settings.sfx * 0.6,
      duration: 320,
      ease: 'Sine.easeOut',
    });
  }

  private stopSnore(): void {
    const handle = this.snore;
    if (!handle) return;
    this.snore = null;
    // stop 会一并 kill 指着这条 Sound 的音量 tween（见 AudioDirector.trackLoop）。
    handle.stop();
  }

  /**
   * 本节自持的循环音统一收尾点：呼噜 + 蝉鸣环境音。
   *
   * shutdown / restart / 转场 / 结束卡都走这里，避免以后新增循环音时又漏一条。
   * `audioDirector.attach()` 在 SHUTDOWN 还会兜底 `stopAllLoops()`，这里负责「提前、显式」。
   */
  private stopSceneAudio(): void {
    this.stopSnore();
    this.stopAmbience();
  }

  private startExploreAudio(): void {
    if (this.bgmStarted || this.ended || this.transitioning) return;
    this.bgmStarted = true;
    this.stopSnore();
    this.player?.setSitting(false);
    this.roomView?.setChairVisible(true);
    // 睡觉戏开场是静场的，进探索时切回**场景绑定**里的曲子（不是写死 ch01Dorm：运行时改绑要生效）。
    // 从「继续游戏」直接进探索时绑定曲已经在 create 播过，这里是同一实例的续播判定（不会从头播）。
    // 读档例外：存档里的那首已经由 `applyRestoredBgm()` 显式播起来，不能再被默认绑定顶回去。
    if (!this.restoredBgm) bgmManager.applySceneBinding();
    // 环境音：蝉鸣/操场/吊扇，压得很低，只负责「这个房间是活的」。
    audioDirector.playSfxAt(CH01_ASSET_KEYS.audio.ambienceDay, { volume: 0.22, loop: true });
  }

  private stopAmbience(): void {
    audioDirector.stopLoop(CH01_ASSET_KEYS.audio.ambienceDay);
  }

  private isOpening(): boolean {
    return this.resumeMode === 'start' && this.previewPhase === 'opening';
  }

  /**
   * 是否从「战后回来」进入本节：正式流程传 `resume: 'afterBattle'`；
   * 舞台预览对应 `?stage=scene.ch01.dorm&phase=after`。两条路都要先进坐姿。
   */
  private isWakeStart(): boolean {
    return (
      this.resumeMode === 'afterBattle' ||
      (this.resumeMode === 'start' &&
        this.previewPhase === 'after' &&
        !this.previewDark &&
        !this.previewNaming)
    );
  }

  /** 小白该浮的位置：主角脚底 + 时间线里的 tile 偏移（不写死像素）。 */
  private xiaobaiSpotNearPlayer(): MapPoint {
    const at = this.player?.position ?? tileCenter(this.room, CH01_SIT_TILE[0], CH01_SIT_TILE[1]);
    return {
      x: at.x + CH01_XIAOBAI_OFFSET[0] * this.room.tileSize,
      y: at.y + CH01_XIAOBAI_OFFSET[1] * this.room.tileSize,
    };
  }

  private startXiaobaiBob(): void {
    const xiaobai = this.xiaobai;
    // `prepSettle` 在跑时让位：两条 tween 同时改 y，落点就不确定了。
    if (!xiaobai || this.reduced || this.xiaobaiBob || this.prepSettle) return;
    const baseY = xiaobai.y;
    this.xiaobaiBob = this.tweens.add({
      targets: xiaobai,
      y: baseY - 8,
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private stopXiaobaiBob(): void {
    this.xiaobaiBob?.remove();
    this.xiaobaiBob = null;
  }

  private showXiaobai(): void {
    if (!this.xiaobai || this.xiaobai.visible) return;
    this.xiaobai.setVisible(true).setAlpha(0);
    this.tweens.add({
      targets: this.xiaobai,
      alpha: 1,
      duration: this.reduced ? 120 : 520,
      ease: 'Sine.easeOut',
    });
    this.startXiaobaiBob();
  }

  /**
   * 同步执行一段「构图」时间线（只接受 0 时长步骤）。
   *
   * 用于手机 CG 结束那一帧：`onDone` 与视频层摘除在同一个 JS 任务里，
   * 这里立刻把主角钉在坐点、把小白放到右侧，中间不会落任何「站着」的帧。
   * 不设 `performing`——调用方紧接着就开始对白（对白期间由坐姿独占保证姿态）。
   */
  private applyCompositionNow(timeline: PerformanceTimeline): void {
    if (this.lifecycle.shuttingDown) return;
    for (const step of timeline.steps) {
      if (stepDurationMs(step, this.reduced) !== 0) {
        console.warn('[ch01-dorm] 同步构图步骤必须是 0 时长，已跳过', step.kind);
        continue;
      }
      this.runPerformanceStep(step, 0);
    }
    // 构图直接落地：把可能残留的交互提示按掉，避免和画面抢注意力。
    this.near = null;
    this.highlightRing?.setVisible(false);
    this.interactAvailable.value = false;
    this.interactLabel.value = interactHint('交互');
  }

  /**
   * 按纯数据时间线执行表演。
   *
   * 每一步在自己的开始时间触发，最后一次性收尾（白场淡出 + 恢复输入 + onDone）。
   * 开始时间由 `planPerformance()` 给出：`parallel: true` 的步骤（小白同步升起）与上一步
   * **同一刻**开始，因此不能在这里自己累加时长。
   * 期间 `performing` 为真：不推进对话、不吃输入、不 sync 角色（起身/坐下会直接改 sprite）。
   */
  private startPerformance(timeline: PerformanceTimeline, onDone: () => void): void {
    if (this.performing || this.lifecycle.shuttingDown) return;
    this.performing = true;
    this.performanceActive.value = true;
    this.cancelAutoAdvance();
    this.joystick?.setEnabled(false);
    this.highlightRing?.setVisible(false);
    this.interactAvailable.value = false;

    for (const planned of planPerformance(timeline, this.reduced)) {
      this.performanceTimers.push(
        this.time.delayedCall(planned.startAtMs, () => {
          if (this.lifecycle.shuttingDown) return;
          this.runPerformanceStep(planned.step, planned.durationMs);
        }),
      );
    }

    this.performanceTimers.push(
      this.time.delayedCall(timelineDurationMs(timeline, this.reduced), () => {
        if (this.lifecycle.shuttingDown) return;
        this.finishPerformance();
        onDone();
      }),
    );
  }

  private runPerformanceStep(step: PerformanceStep, duration: number): void {
    switch (step.kind) {
      case 'walk':
        this.performWalk(step, duration);
        break;
      case 'sit':
        this.performSit(step, duration);
        break;
      case 'move-actor':
        this.performMoveActor(step, duration);
        break;
      case 'float-actor':
        this.performFloatActor(step, duration);
        break;
      case 'wait':
        break;
      case 'flash':
        this.performFlash(step);
        break;
      case 'frame-sequence':
        this.performStand(step, duration);
        break;
    }
  }

  /** 走到 tile 中心：边挪脚底边推进行走帧 + 木地板脚步。 */
  private performWalk(step: WalkStep, duration: number): void {
    const player = this.player;
    if (!player) return;
    const target = tileCenter(this.room, step.to[0], step.to[1]);
    const proxy = { x: player.position.x, y: player.position.y };
    /**
     * 表演走位保留原有的剧情音效踩点（约每 500ms 一步）。
     */
    let stepClock = 0;
    this.walkTween = this.tweens.add({
      targets: proxy,
      x: target.x,
      y: target.y,
      duration,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        player.moveTo({ x: proxy.x, y: proxy.y }, step.facing, true, this.game.loop.delta);
        stepClock += this.game.loop.delta;
        if (stepClock >= 500) {
          stepClock -= 500;
          this.playFootstep();
        }
      },
      onComplete: () => {
        this.walkTween = null;
        player.moveTo(target, step.facing, false, 0);
      },
    });
  }

  /** 停掉表演走位；tween 的 onComplete 不会再触发，避免它和 sit 抢贴图。 */
  private stopWalkTween(): void {
    this.walkTween?.stop();
    this.walkTween = null;
  }

  /**
   * 坐下：先停走位 tween、钉到 sit 的落点，再切坐姿贴图。
   *
   * 这里的顺序是 t23 真机回归的修复点：Clock 先于 TweenManager 更新，sit 定时器
   * 会在 walk tween 的最后一帧之前触发；旧实现只 `setSitting(true)`，随后 walk
   * 的最后一帧 `moveTo(walking=true)` 又把贴图刷回行走/站立。
   * 现在走位 tween 在进 sit 时被 stop，且 `PlayerActor` 保证坐姿独占，不会被覆盖。
   * reduced-motion 时省略下沉和尘土。
   */
  private performSit(step: SitStep, duration: number): void {
    const player = this.player;
    if (!player) return;
    const target = tileCenter(this.room, step.to[0], step.to[1]);
    this.stopWalkTween();
    // 先钉回坐下的 tile 中心（走位最后一帧可能还差几像素），再进入坐姿。
    player.moveTo(target, step.facing, false, 0);
    player.setSitting(true);

    if (step.from === 'sit') return; // 已经坐着，这一拍只是让玩家看清构图
    audioDirector.playSfxAt(PALACE_ASSET_KEYS.sfx.kneel, { volume: 0.22, rate: 0.92 });
    if (this.reduced) return;

    const sprite = player.display;
    if (sprite) {
      const baseY = sprite.y;
      sprite.setY(baseY - 6);
      this.tweens.add({
        targets: sprite,
        y: baseY,
        duration: Math.min(duration, 200),
        ease: 'Back.easeOut',
      });
    }
    if (step.dust) this.spawnSitDust(player.position);
  }

  /** 坐下时脚边一圈淡出的浅色尘土（纯 Graphics，不占额外资源）。 */
  private spawnSitDust(at: MapPoint): void {
    for (let i = 0; i < 5; i += 1) {
      const dx = (i - 2) * 10;
      const puff = this.add
        .ellipse(at.x + dx, at.y + 2, 12, 6, 0xd8c9a8, 0.42)
        .setDepth(LAYERS.effects);
      this.tweens.add({
        targets: puff,
        x: puff.x + dx * 0.9,
        y: puff.y - 8,
        alpha: 0,
        scaleX: 1.9,
        scaleY: 1.9,
        duration: 460,
        ease: 'Sine.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
  }

  /** 小白平移到主角右侧；移动前停掉漂浮 bob，落位后从新位置继续 bob。 */
  private performMoveActor(step: MoveActorStep, duration: number): void {
    const xiaobai = this.xiaobai;
    const player = this.player;
    if (!xiaobai || !player) return;
    const target = {
      x: player.position.x + step.offset[0] * this.room.tileSize,
      y: player.position.y + step.offset[1] * this.room.tileSize,
    };
    this.stopXiaobaiBob();
    /**
     * 0 时长 = CG 结束那一帧的构图：**直接落位并可见**（小白在 CG 里已经成形，
     * 这里不需要再淡入一次）。否则按原逻辑平移 + 落位后继续 bob。
     */
    if (duration <= 0) {
      xiaobai.setVisible(true).setAlpha(1).setPosition(target.x, target.y);
      this.startXiaobaiBob();
      return;
    }
    // 玩家跳过手机对话时小白可能还没登场；表演里必须让它出现，否则「在他右边」落空。
    this.showXiaobai();
    this.tweens.add({
      targets: xiaobai,
      x: target.x,
      y: target.y,
      duration,
      ease: 'Sine.easeInOut',
      onComplete: () => this.startXiaobaiBob(),
    });
  }

  /**
   * 小白飘到「与主角头部齐平」。
   *
   * 目标高度 = 主角脚底 − `CH01_STAND_HEAD_CENTER_OFFSET`（站立头部可见轮廓的中线），
   * 不按格数、也不读坐姿 `headPoint`：这条步骤只在起身的同时跑，角色正在从坐变站，
   * 用站立头高才是「站起来之后头部所在的那条水平线」。
   *
   * 与起身帧序列 `parallel`：同一刻开始、同样 520ms（reduced 260ms），起身站直的同时
   * 它正好停在头部高度。移动前必须停掉上下 bob，落位后从新高度继续 bob。
   */
  private performFloatActor(step: FloatActorStep, duration: number): void {
    const xiaobai = this.xiaobai;
    const player = this.player;
    if (!xiaobai || !player) return;
    const anchorY = XIAOBAI_FLOAT_ANCHOR_Y[step.anchor](player.position.y);
    const targetY = anchorY + step.offsetPx;
    this.stopXiaobaiBob();
    // 跳过对话提前进表演时它可能还没淡入完：这一拍是「构图」，直接可见。
    if (!xiaobai.visible) xiaobai.setVisible(true).setAlpha(1);
    if (duration <= 0) {
      xiaobai.setY(targetY);
      this.startXiaobaiBob();
      return;
    }
    this.tweens.add({
      targets: xiaobai,
      y: targetY,
      duration,
      // 漂浮用平滑曲线：起手轻、收尾稳，和起身帧序列的 Linear 不冲突（两者互不影响）。
      ease: 'Sine.easeInOut',
      onComplete: () => {
        if (this.lifecycle.shuttingDown) return;
        this.startXiaobaiBob();
      },
    });
  }

  /**
   * 全屏白场：DOM 层淡入（盖住 HUD 与 canvas）。
   *
   * `handoff: true` 时**这里只淡入、不淡出**：全白保持到 `beginPalace` 切完场景，
   * 再由金殿首帧之上淡出（否则会像 t27 那样先露出约 0.48s 寝室）。
   */
  private performFlash(step: FlashStep): void {
    this.flashStep = step;
    this.flashHandoffOutMs = step.handoff === true ? flashOutMs(step, this.reduced) : 0;
    const fade = flashInMs(step, this.reduced);
    this.flashOverlay = mountFlashOverlay({ color: '#ffffff' });
    this.flashOverlay?.fadeIn(fade);
    if (!this.flashOverlay && !this.reduced) {
      // 没有 DOM（极老 WebView/单测）：退回相机闪白，至少还有一下。
      this.cameras.main.flash(fade, 255, 255, 255);
    }
    audioDirector.playSfxAt(PALACE_ASSET_KEYS.sfx.rumble, { volume: 0.32, rate: 0.85 });
    audioDirector.playSfxAt(PALACE_ASSET_KEYS.sfx.whoosh, { volume: 0.26 });
  }

  /**
   * 起身：播 `zhou_stand_up` 8 帧序列（520ms / Linear）。
   *
   * 帧号只由「已播时长 / 整段时长 × 帧数」决定（`standUpFrameAt`），**不叠 ease**：
   * 任何缓动都会让某些帧停更久、另一些被跳过，看起来像抽帧而不是起身。
   * 播完把贴图交回站立静态图（`player.sync()` 按朝向取 Q 版 `zhou_q_*`），缩放在
   * 三处都取素材声明（坐姿 1.0 / 起身 1.0 / 站立 0.6138），底边同为 394，
   * 因此从头到尾不会出现「缩小的站立图」。
   *
   * 末帧是**正侧面朝右**，起身结束落到同朝向的侧面 idle（`zhou_idle_right`），所以
   * 硬切即可，不再有 110ms 的「转身」交叉；见 `settleToIdle`。
   *
   * 帧序列按贴图**宽度**判定可用性（`standUpFramesFromLayout`）：占位图 96×160
   * 切不出 160 宽的帧 → 0 → 直接落回站立静态图（不做缩小/放大的 tween 假起身）。
   * 播放期间 `performing` 为真，`update()` 不会 `sync()`，贴图不会被坐姿刷回去。
   */
  private performStand(step: FrameSequenceStep, duration: number): void {
    const player = this.player;
    if (!player) return;
    audioDirector.playSfxAt(PALACE_ASSET_KEYS.sfx.cloth, { volume: 0.3 });
    if (this.playStandUpSequence(player, step, duration)) return;
    // 素材不可用：原地落回站立（不缩放、不硬切「小站立图」）。
    // 同样走「站定 + 侧面 idle」：起身序列缺图不该让 idle 退回 3/4 面。
    player.settleStandUp();
  }

  /**
   * 播 `zhou_stand_up` 帧序列；素材不可用时返回 false，由调用方直接落回站立静态图。
   *
   * 素材是横排 strip（8 帧 × 160×400，见 `CH01_STAND_UP_SEQUENCE`）。与行走 sheet
   * 同一套做法：首次使用时按 frameWidth 把帧切进 Phaser 纹理缓存。
   */
  private playStandUpSequence(
    player: PlayerActor,
    step: FrameSequenceStep,
    duration: number,
  ): boolean {
    const sprite = player.display;
    if (!sprite) return false;
    const { key, frameWidth, frameHeight } = CH01_STAND_UP_SEQUENCE;
    if (!this.textures.exists(key)) return false;

    const texture = this.textures.get(key);
    const source = texture.getSourceImage();
    const width = 'width' in source ? Number(source.width) : 0;
    const height = 'height' in source ? Number(source.height) : 0;
    const frames = standUpFramesFromLayout(width, height);
    if (frames < 2) return false;

    for (let index = 0; index < frames; index += 1) {
      if (!texture.has(String(index))) {
        texture.add(index, 0, index * frameWidth, 0, frameWidth, frameHeight);
      }
    }

    const feet = player.position;
    const total = Math.max(1, duration);
    const proxy = { t: 0 };
    // 播放期间不再叠坐姿贴图（performing 冻结 sync）。
    // 缩放取素材声明（1.0）：这张 sheet 与坐姿图同一套 160×400 画布、底边同为 394，
    // 末帧人物高 228 = 站立静态图 371 × 0.6138；再乘 PLAYER_SCALE 会先缩一半再弹回去。
    sprite.setScale(CH01_ZHOU_STAND_UP.displayScale);
    sprite.setPosition(feet.x, feet.y);
    sprite.setTexture(key, 0);
    this.tweens.add({
      targets: proxy,
      t: total,
      duration: total,
      // 帧序列按**均匀时间**推进：ease 只该作用在位移上。
      ease: step.ease,
      onUpdate: () => {
        sprite.setTexture(key, standUpFrameAt(proxy.t, frames, total));
      },
      onComplete: () => {
        // 最后一帧钳住站立姿态，再落到同朝向的侧面 idle（同一底边、同一屏显高，硬切）。
        sprite.setTexture(key, frames - 1);
        this.settleToIdle(player);
        // 站直那一下的落脚声（cloth 在起身开始时已经给过）。
        audioDirector.playSfxAt(CH01_ASSET_KEYS.audio.stepWoodB, { volume: 0.2 });
      },
    });
    return true;
  }

  /**
   * 起身末帧 → 站立 idle：**硬切**到同朝向的侧面 idle（`zhou_idle_right`）。
   *
   * #t41：起身末帧是正侧面朝右，`zhou_idle_right` 也是正侧面朝右、同一套 160×400 画布
   * （人物高 371 / 底边 394 / 水平中心 80），显示缩放同为 0.6138。两张图之间没有姿势
   * 跳变，所以 `standUpToIdleFadeMs()` 现在是 0：直接 `player.settleStandUp()` 换贴图，
   * 不再盖过渡层，也不会再出现那 110ms 的「转身」。
   *
   * 兜底分支：真机上若硬切仍闪 1 帧，把 `STANDUP_TO_IDLE_FADE_MS` 调到 ≤40ms，这里会
   * 自动退回「盖一层侧面 idle、alpha 均匀淡到 1 再切贴图」的做法——临时层与主角同脚底、
   * 同原点、同 depth、同缩放，所以融合期间脚底（y≈782）和大小都不动。
   * 临时层只有在这里和 `resetState` / `onShutdown` 三处碰，淡完立即销毁，不残留。
   */
  private settleToIdle(player: PlayerActor): void {
    const sprite = player.display;
    const fadeMs = standUpToIdleFadeMs(this.reduced);
    const look = player.sideIdleLook;
    if (fadeMs <= 0 || sprite === null || look === null) {
      // 正常路径：0ms 硬切。
      player.settleStandUp();
      return;
    }
    // 兜底：正常时序不会叠加，万一上一次没销毁，先清掉再建。
    this.standUpCrossFade?.destroy();
    const temp = this.add
      .image(sprite.x, sprite.y, look.key)
      .setOrigin(sprite.originX, sprite.originY)
      .setScale(look.scale)
      .setDepth(sprite.depth)
      .setAlpha(0);
    this.standUpCrossFade = temp;
    this.tweens.add({
      targets: temp,
      alpha: 1,
      duration: fadeMs,
      // 融合只要「均匀地把新姿势叠上来」，不需要 ease。
      ease: 'Linear',
      onComplete: () => {
        player.settleStandUp();
        temp.destroy();
        if (this.standUpCrossFade === temp) this.standUpCrossFade = null;
      },
    });
  }

  /** 表演收尾：白场淡出（或交给下一个场景），恢复输入，再交给调用方。 */
  private finishPerformance(): void {
    const flash = this.flashStep;
    const overlay = this.flashOverlay;
    this.flashStep = null;
    if (overlay) {
      if (flash?.handoff === true) {
        /**
         * 交接模式：**保持全白、不淡出**。
         * `beginPalace` 会在切场景之后才在目标场景之上淡出（时长已记在
         * `flashHandoffOutMs`），所以这里什么都不做，连元素都不摘。
         */
      } else if (flash) {
        const out = flashOutMs(flash, this.reduced);
        overlay.fadeOut(out);
        // 淡出结束再摘层；场景 shutdown 也会兜底 remove。
        this.performanceTimers.push(
          this.time.delayedCall(out + 60, () => {
            overlay.remove();
            if (this.flashOverlay === overlay) this.flashOverlay = null;
          }),
        );
      } else {
        overlay.remove();
        this.flashOverlay = null;
      }
    }
    this.performing = false;
    this.performanceActive.value = false;
    this.syncControls();
    this.updateNear();
  }

  /**
   * 战后起身表演：醒来 CG 收起 → 坐一拍 → 起身。
   *
   * **只由「停帧门被点掉」那一拍调用**（`advanceDialogue()` 的 `perform` 分支），
   * 不要在「首句打完」时调它：它会立刻 `cg.hide()`，CG 就又只停留一下。
   *
   * 坐姿图缺失（`PlayerActor` 起不来）时退回 `false`，由调用方按「普通继续」处理，
   * 不能把流程卡在 CG 或表演里。
   */
  private startWakePerformance(): boolean {
    if (this.player?.isSitting !== true) return false;
    this.suppressWakeCg = true;
    this.cg?.hide();
    this.startPerformance(CH01_WAKE_PERFORMANCE, () => {
      // 表演里 `performStand` 收尾已经落到「站定 + 侧面 idle」；这里再调一次只解除坐姿，
      // `poseAfterSetSitting(false)` 会保留侧面 idle 标记，不会把 idle 刷回 3/4 面的 `q.right`。
      this.player?.setSitting(false);
      if (settings.autoAdvance) this.scheduleAutoAdvance();
    });
    return this.performing;
  }

  // ------------------------------------------------- 压趴下 / 喘气 / 撑起

  /** 惨叫拍过一拍：把人生生压趴下（素材缺失就保持站立，不阻断）。 */
  private scheduleCollapseToProne(): void {
    const runId = this.lifecycle.runId;
    this.collapseTimer?.remove();
    this.collapseTimer = this.time.delayedCall(this.reduced ? 140 : 480, () => {
      this.collapseTimer = null;
      if (!this.lifecycle.isLive(runId)) return;
      // 快进到「黑暗结束」之后再触发就不该再趴下（此时该由 `settlePronePose` 决定）。
      if (!this.blackoutRect) return;
      this.collapseToProne();
    });
  }

  /**
   * 趴下：在脚底原位叠一张趴地贴图，把站立的 sprite 藏起来。
   *
   * 不复用 `PlayerActor` 的姿态机：趴只是「一个姿势 + 一段临时表演」，用完销毁，
   * 不污染坐/走/站状态；撑起时再由 `setSitting(true)` 接管。
   */
  private collapseToProne(): void {
    const player = this.player;
    const display = player?.display ?? null;
    if (!player || !display || this.proneSprite) return;
    const key = CH01_ZHOU_PRONE.key;
    if (!this.textures.exists(key)) return;
    setPixelTexture(this, key);

    const feet = player.position;
    const prone = this.add
      .image(feet.x, feet.y, key)
      .setOrigin(
        CH01_ZHOU_PRONE.centerX / CH01_ZHOU_PRONE.canvasWidth,
        CH01_ZHOU_PRONE.bottom / CH01_ZHOU_PRONE.canvasHeight,
      )
      .setScale(CH01_ZHOU_PRONE.displayScale)
      .setDepth(display.depth)
      .setTint(0xffb4b4);
    this.proneSprite = prone;
    display.setVisible(false);
    this.proneTween = this.reduced
      ? null
      : this.tweens.add({
          targets: prone,
          x: feet.x + 1.6,
          duration: 90,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
  }

  /** 黑暗结束：松手，让他趴着喘（清掉黑场里的通红与发抖）。 */
  private settlePronePose(): void {
    // 玩家可能一路快点到黑暗结束、480ms 的「压趴」还没触发：这里补建，再开始喘。
    this.collapseTimer?.remove();
    this.collapseTimer = null;
    if (!this.proneSprite) this.collapseToProne();
    const prone = this.proneSprite;
    if (!prone) return;
    this.proneTween?.remove();
    this.proneTween = null;
    prone.clearTint();
    const feet = this.player?.position;
    if (feet) prone.setX(feet.x);
    if (this.reduced) return;
    this.proneTween = this.tweens.add({
      targets: prone,
      y: prone.y - 1.6,
      duration: 680,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** 小白在「趴着的头」旁边该悬在哪：头在脚底右侧约 100px，抬高 78px。 */
  private xiaobaiReleaseSpot(): { x: number; y: number } | null {
    const player = this.player;
    if (!player || !this.proneSprite) return null;
    return { x: player.position.x + 100, y: player.position.y - 78 };
  }

  /** 把趴姿原样收掉（跳过 / 收尾 / 重开）：人回到站立，贴图销毁。 */
  private clearPronePose(): void {
    this.collapseTimer?.remove();
    this.collapseTimer = null;
    this.getUpTimer?.remove();
    this.getUpTimer = null;
    this.getUpLock = false;
    const prone = this.proneSprite;
    const had = prone !== null || this.getUpPending || this.getUpIndex >= 0;
    // 先把贴图收掉再清引用：跳过黑场段时 `beginFade` 的延时器可能还没跑，
    // 只清引用会把那张趴地图永远留在场上（人物已经站起来了）。
    this.proneSprite = null;
    this.proneTween?.remove();
    this.proneTween = null;
    prone?.destroy();
    this.getUpPending = false;
    this.getUpIndex = -1;
    if (!had) return;
    const display = this.player?.display;
    if (display) {
      display.clearTint();
      display.setVisible(true).setAlpha(1);
    }
    this.player?.setSitting(false);
  }

  /**
   * 从趴地撑起来：趴 → 坐（170ms 交叉淡入）→ 起身 8 帧（小白同步飘回头部中线）。
   *
   * 表演由 `CH01_GETUP_PERFORMANCE` 驱动，首拍是 `wait`，正好给交叉淡入留窗口；
   * `startPerformance` 一进来就置 `performing`，淡入期间也吃不到点击。
   */
  private startGetUp(): void {
    const player = this.player;
    if (!player || this.performing || this.getUpLock) return;
    this.getUpLock = true;
    this.suppressWakeCg = true;
    this.cg?.hide();

    const prone = this.proneSprite;
    this.proneTween?.remove();
    this.proneTween = null;
    const display = player.display;
    /**
     * 趴 → 坐不是一瞬间的「换图」：先把趴姿顶起来一点（撑地的动作），
     * 再在尘土 + 一记很轻的震屏里交叉淡到坐姿，读起来才是「撑起身子」。
     */
    const brace = this.reduced ? 0 : 90;
    const fade = this.reduced ? 0 : 200;
    if (prone && brace > 0) {
      this.tweens.add({ targets: prone, y: prone.y - 5, duration: brace, ease: 'Sine.easeOut' });
    }
    audioDirector.playSfxAt(PALACE_ASSET_KEYS.sfx.cloth, { volume: 0.26 });
    if (!this.reduced) shakeCamera(this.cameras.main, 140, 0.0022);

    const beginFade = (): void => {
      // 先钉成坐姿（站起序列第 0 帧），再用交叉淡入把趴姿换掉。
      player.setSitting(true);
      if (display) {
        display.setVisible(true).setAlpha(this.reduced ? 1 : 0);
        if (fade > 0) {
          this.tweens.add({ targets: display, alpha: 1, duration: fade, ease: 'Sine.easeInOut' });
        }
      }
      this.spawnSitDust(player.position);
      if (prone) {
        prone.setTint(0xffb4b4);
        // 交叉淡入也归 `proneTween` 管：跳过时 `clearPronePose()` 要先停掉它，
        // 否则贴图已经被销毁、tween 还在往上写 alpha。
        this.proneTween?.remove();
        const fadeTween = this.tweens.add({
          targets: prone,
          alpha: 0,
          duration: fade,
          onComplete: () => {
            if (this.proneTween === fadeTween) this.proneTween = null;
            prone.destroy();
            if (this.proneSprite === prone) this.proneSprite = null;
          },
        });
        this.proneTween = fadeTween;
      }
      this.startPerformance(CH01_GETUP_PERFORMANCE, () => {
        this.getUpLock = false;
        this.player?.setSitting(false);
        if (settings.autoAdvance) this.scheduleAutoAdvance();
      });
      if (!this.performing) this.getUpLock = false;
    };
    if (brace > 0) {
      // 这 90ms 里 `performing` 还没置位：玩家点「跳过」会先走 `finishDialogue()`，
      // 收掉趴姿并把流程交回 prep。延时器必须跟着失效，否则会在 prep 里突然坐下、
      // 再播一遍 1.4s 的起身表演。
      const runId = this.lifecycle.runId;
      const dialogue = this.dialogue;
      this.getUpTimer = this.time.delayedCall(brace, () => {
        this.getUpTimer = null;
        if (!this.lifecycle.isLive(runId) || this.dialogue !== dialogue) {
          this.getUpLock = false;
          return;
        }
        beginFade();
      });
    } else beginFade();
  }

  /** 梦域这一段先在金殿里演完（走位/台词），再由宫殿场景自己切战斗。 */
  private beginPalace(battleId: string): void {
    if (this.transitioning) return;
    this.transitioning = true;
    saveProgress('dorm.palace', { preview: this.preview });
    this.dialogue = null;
    this.dialogueVisible.value = false;
    this.performanceActive.value = false;
    this.joystick?.setEnabled(false);
    this.interactAvailable.value = false;
    this.cg?.hide();
    this.emotionBubble?.hide();
    this.stopSceneAudio();

    /**
     * 入梦白场交接（t27 实测：旧实现在寝室里提前淡出，露 0.48s 寝室）。
     *
     * 此时白光已经被 `finishPerformance` 保持在全白；这里把它从寝室手里**接走**：
     * 先清掉 `flashOverlay` 引用（否则 dorm 的 SHUTDOWN 会把 DOM 层删掉），
     * 等 `enterModule` 把金殿摆好之后再在白场之上淡出。全白期间完成切场，
     * 寝室一帧都不会露。
     */
    const handoff = this.flashOverlay;
    // 没记到淡出时长时给一个安全值：宁可白场多停一会儿，也不能 0ms 直接露寝室。
    const handoffOutMs = this.flashHandoffOutMs > 0 ? this.flashHandoffOutMs : 320;
    this.flashOverlay = null;
    this.flashHandoffOutMs = 0;
    if (handoff) {
      this.enterPalaceUnderFlash(battleId, handoff, handoffOutMs);
      return;
    }

    // 兜底（DOM 白场不可用/极老 WebView）：沿用「闪白 → 黑场 → 切场景」。
    if (!this.reduced) this.cameras.main.flash(180, 255, 255, 255);
    this.time.delayedCall(this.reduced ? 80 : 260, () => {
      this.cameras.main.fadeOut(this.reduced ? 160 : 320, 5, 6, 10);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        void enterModule(this, 'ch01Palace', {
          encounterId: battleId,
          seed: this.seed,
          preview: this.preview,
        }).catch((error: unknown) => {
          console.warn('[ch01-dorm] 进入金殿失败', error);
          this.transitioning = false;
        });
      });
    });
  }

  /**
   * 全白期间切金殿：`enterModule` 之后就淡出白场（DOM 层留在 body 上，不随场景销毁）。
   *
   * `enterModule` 在 `scene.start()` 之后 resolve；金殿的 `create()` 会在下一帧跑完。
   * 白场从 100% 开始淡出，等它降到能看见画面时金殿已经画出来了——中间没有任何寝室帧。
   */
  private enterPalaceUnderFlash(
    battleId: string,
    overlay: FlashOverlayHandle,
    outMs: number,
  ): void {
    const finish = (): void => {
      overlay.fadeOut(outMs);
      // 场景已 shutdown，`this.time` 不再可靠；用 window 计时器收尾 DOM 层。
      window.setTimeout(() => overlay.remove(), outMs + 80);
    };
    void enterModule(this, 'ch01Palace', {
      encounterId: battleId,
      seed: this.seed,
      preview: this.preview,
    })
      .then(finish)
      .catch((error: unknown) => {
        console.warn('[ch01-dorm] 进入金殿失败', error);
        // 失败时白场必须撤掉，否则玩家永远停在纯白里。
        overlay.remove();
        this.transitioning = false;
      });
  }

  /**
   * 本节收尾。
   *
   * 2026-12-05 邮件 uid=238：**正式流程不再弹「第一节完成」结束卡**，剧情结束就直进第二节
   * 《御膳房》——只保留章节提示音/白闪，不再要求玩家点「进入第二节」。
   *
   * 预览（`preview === true`，舞台验收）仍然弹原卡：开发时不该被强制切场。
   * 检查点 `ch01.complete` 必须在切场**之前**写，标题「继续游戏」才能直达御膳房。
   */
  private showEndCard(): void {
    audioDirector.playSfxAt(CH01_ASSET_KEYS.audio.chapterChime, { volume: 0.38 });
    this.ended = true;
    // 结束卡/切场都是模态：把 HUD 切到 card 分支，避免右下角「交互」按钮从下面露出来。
    this.cardActive.value = true;
    this.objective.value = CH01_OBJECTIVES.complete;
    this.joystick?.setEnabled(false);
    this.interactAvailable.value = false;
    this.cg?.hide();
    this.emotionBubble?.hide();
    // 兜底：任何路径走到结束卡，黑屏都必须已经撤掉（正常路径在 finishDialogue 里清）。
    this.setBlackout(false);
    this.stopSceneAudio();
    // 先记检查点再切场：切场期间失败也保住「继续游戏」的落点语义。
    saveProgress('ch01.complete', { preview: this.preview });
    if (this.preview) {
      this.openPreviewEndCard();
      return;
    }
    this.enterKitchenDirectly();
  }

  /**
   * 正式流程：不弹结束卡，白闪后直接切进第二节。
   *
   * 切场只走 `enterModule`（AGENTS §42：加载页要撑到新场景第一帧，别自己写计时器撤罩）。
   * 资源/切场失败时退回结束卡，避免停在「本节已结束、却没有任何界面」的死局。
   */
  private enterKitchenDirectly(): void {
    this.transitioning = true;
    if (!this.reduced) this.cameras.main.flash(220, 255, 255, 255);
    void enterModule(this, 'ch01Kitchen', { seed: this.seed }).catch((error: unknown) => {
      console.warn('[ch01-dorm] 进入御膳房失败', error);
      this.transitioning = false;
      this.openPreviewEndCard();
    });
  }

  /**
   * 结束卡（预览专用，兼作直切失败的兜底）。
   *
   * 「重看本节 / 返回标题」只在这个分支里存在；正式流程不再出现这两个入口。
   */
  private openPreviewEndCard(): void {
    openCh01EndCard(this.mvvm, {
      onNext: () => {
        audioDirector.playClick();
        void enterModule(this, 'ch01Kitchen', {
          ...(this.preview ? { preview: true } : {}),
          seed: this.seed,
        });
      },
      onRestart: () => {
        audioDirector.playClick();
        // 「重看本节」= 从本节开头重演：先把检查点退回寝室探索，避免「继续游戏」直接又跳结束卡。
        saveProgress('dorm.explore', { preview: this.preview, force: true });
        // restart 必须显式给 data：不传会沿用上次启动的 `{ resume: 'complete' }`，
        // 于是又回到同一张结束卡（C3 死循环）。`endCardRestartData` 保证它解析成 resume:'start'。
        this.scene.restart(endCardRestartData({ preview: this.preview, seed: this.seed }));
      },
      onTitle: () => {
        audioDirector.playClick();
        void enterModule(this, 'title');
      },
    });
  }

  // ---------------------------------------------------------------- 菜单 / 存档

  /** 当前能否存档（唯一判定在 `app/save/save-availability.ts`，菜单直接显示它的原因）。 */
  private saveAvailability(): SaveAvailability {
    return evaluateSaveAvailability({
      preview: this.preview,
      module: 'ch01Dorm',
      phase: this.flow?.state.phase ?? 'intro',
      dialogue: this.dialogue !== null,
      performance: this.performing,
      transition: this.transitioning,
      cutscene: this.cutscene !== null,
      card: this.cardVisible,
      ended: this.ended,
      modalOpen: this.menuModal?.open === true,
    });
  }

  /**
   * 打开右上角菜单。
   *
   * 打开前 `cancelAutoAdvance()`，关闭后按当前对话状态恢复；
   * 菜单期间 `update()` 早退（逐字停住），SPACE/ENTER 与点屏推进也被挡（见 onAdvanceKey /
   * `isPointerOnUiControl()` 的「有弹窗 = 整块 UI」规则）。这就是 history-modal 的同一套模式。
   */
  private openMenu(): void {
    this.reading.cancel();
    if (this.menuModal?.open === true) return;
    // 表演 / 章节卡 / 切场 / 视频演出各自有独立的延时收尾，不能在这些计时器运行中叠菜单：
    // 菜单挡不住场景 Clock（见 `update()` 早退只停逐字与移动），到点的表演会在菜单背后自动切场。
    if (this.performing || this.cardVisible || this.transitioning || this.cutscene !== null) return;
    this.cancelAutoAdvance();
    const run = this.bag.read();
    const step = this.guideStep;
    const guideItemId = settings.dormHints && !this.evening ? this.guide.item(run) : undefined;
    this.showGuide(null);
    this.menuModal = openGameMenu(this.mvvm, {
      preview: this.preview,
      availability: this.saveAvailability(),
      ...(this.canOpenQuests() ? { onQuests: () => this.openQuests() } : {}),
      sceneLabel: '寝室',
      onSave: (slot) => this.saveToSlot(slot),
      onLoad: (save) => {
        void this.loadSave(save);
      },
      onRequestTitle: () => this.openExitConfirm(),
      run,
      guideCharacter: step === 'dorm.menu',
      ...(guideItemId ? { guideItemId } : {}),
      showRpg: this.flow?.state.phoneFound === true || this.flow?.state.phase === 'prep',
      allowItemUse: this.flow?.state.phoneFound === true || this.flow?.state.phase === 'prep',
      // 技能升级与探索道具同一道门：手机拿到手（角色页出现）之后的自由活动 / 准备阶段。
      allowSkillUpgrade: this.flow?.state.phoneFound === true || this.flow?.state.phase === 'prep',
      onUpgradeSkill: (characterId, skillId) => this.bag.upgradeSkill(characterId, skillId),
      // 心图点亮与技能升级同一道门（手机到手后的自由活动 / 准备阶段）。
      allowHeartUnlock: this.flow?.state.phoneFound === true || this.flow?.state.phase === 'prep',
      onUnlockHeartNode: (characterId, nodeId) => this.bag.unlockHeartNode(characterId, nodeId),
      onViewItem: (id) => this.bag.view(id),
      onUseItem: (id) => this.bag.use(id),
      // 识能碎屑兑换（2026-12-16 任务 2）：与使用道具同一道门（手机到手后的自由活动 / 准备阶段）。
      onExchangeChips: () => this.bag.exchangeChips(),
      onClose: () => {
        this.menuModal = null;
        if (this.dialogue) this.scheduleAutoAdvance();
      },
    });
    if (this.menuModal.open && (step === 'dorm.menu' || step === 'dorm.loot')) this.guide.complete(step);
  }

  /**
   * 写一个槽位。
   *
   * 存档不碰 `progress`（检查点仍由既有的 `saveProgress()` 在流程节点上维护）：
   * 「继续游戏」和「读档」是两条独立的路，不能让存档顺手改掉标题页的检查点。
   */
  private saveToSlot(slot: SaveSlotId): SaveWriteResult {
    const player = this.player;
    const flow = this.flow;
    if (!player || !flow) return { ok: false, slot, reason: 'serialize' };
    const save = createSaveData({
      ...playClock.snapshot(),
      slot,
      module: 'ch01Dorm',
      objective: this.objective.value,
      bgmId: bgmManager.currentBgmId,
      player: {
        // 房间局部坐标：设计高度变了也不会整体偏移（见 `SavePlayerV1`）。
        x: player.position.x - this.room.origin.x,
        y: player.position.y - this.room.origin.y,
        facing: player.facing,
      },
      dorm: {
        talkedZheng: flow.state.talkedZheng,
        phoneFound: flow.state.phoneFound,
      },
      // 准备阶段（命名后、还没跟小白开口）也允许存档：用 flags 记 phase，
      // 检查点落 `dorm.after`，标题「继续游戏」回到战后而不是寝室开头。
      ...(flow.state.phase === 'prep' ? { checkpoint: 'dorm.after' as const } : {}),
      ...(flow.state.phase === 'yangxinDone' ? { checkpoint: 'yangxin.done' as const } : {}),
      flags: flow.state.phase === 'prep' ? { prep: true } : flow.state.phase === 'yangxinDone' ? { yangxinDone: true } : {},
      run: this.bag.read(),
    });
    return writeSlot(save);
  }

  private async loadSave(save: SaveDataV1): Promise<void> {
    this.cancelAutoAdvance();
    this.stopSceneAudio();
    try {
      await restoreSaveFromScene(this, save, { preview: this.preview });
    } catch (error) {
      console.warn('[dorm] 读档失败', error);
      console.warn(saveRestoreErrorMessage(error));
    }
  }

  /** 读档落点：玩家位置/朝向 + 目标文案（流程状态由 `Ch01Flow` 的 snapshot 恢复）。 */
  private applyRestoredPlayer(): void {
    const save = this.restore;
    if (!save || !this.player) return;
    this.objective.value = save.objective;
    const plan = resolvePlayerRestore(this.room, PLAYER_FOOT, save.player);
    if (!plan.exact) {
      console.info(`[ch01-dorm] 存档坐标不可用（${plan.reason}），回退出生点`);
    }
    this.player.moveTo(plan.position, plan.facing, false, 0);
  }

  /**
   * 恢复存档里的 BGM（状态型 cue）。
   *
   * `enterScene()` 之后调用；决策在 `planBgmRestore()` 里（纯函数、有单测）。
   * 恢复成功后置 `restoredBgm`，`startExploreAudio()` 不再用场景绑定把曲子顶回去。
   */
  private applyRestoredBgm(): void {
    const save = this.restore;
    if (!save || save.module !== 'ch01Dorm') return;
    const plan = planBgmRestore({
      saved: save.bgmId,
      currentId: bgmManager.currentBgmId,
      playing: bgmManager.currentSound?.isPlaying === true,
    });
    if (plan.action === 'play') {
      // 显式 play：不能只靠场景绑定表（它只知道「寝室默认放校园日常」）。
      bgmManager.play(plan.id);
    }
    this.restoredBgm = true;
  }

  private openExitConfirm(): void {
    if (this.exitModal?.open === true) return;
    if (this.performing || this.cardVisible || this.transitioning || this.cutscene !== null) return;
    this.exitModal = openCh01ExitConfirm(this.mvvm, {
      onTitle: () => {
        audioDirector.playClick();
        // 先停本节的循环音（呼噜/蝉鸣）再走加载门：不等 SHUTDOWN，标题页一出现就是静的。
        this.stopSceneAudio();
        void enterModule(this, 'title');
      },
      onClose: () => {
        this.exitModal = null;
      },
    });
  }

  private onShutdown(): void {
    this.story.reset();
    this.lifecycle.close();
    this.cancelAutoAdvance();
    // 停帧门复位：场景实例会复用，下一轮 `create()` 的 `resetState()` 会按 `isWakeStart()` 重新初始化；
    // 这里先回到 idle，避免「已关闭的场景还挂着一个等点击」的标记。
    this.wakeCgHold = 'idle';
    // 表演：停掉所有延时步骤，白光层必须现在摘掉（DOM 层不会跟着 Phaser 场景消失）。
    this.performing = false;
    this.performanceActive.value = false;
    for (const timer of this.performanceTimers) timer.remove();
    this.performanceTimers = [];
    // 注意：白场交接时 `beginPalace` 已把 `flashOverlay` 置空并转交给金殿，
    // 这里只会摘掉「还没交接」的白场，不会误删正在淡出的那一层。
    this.flashOverlay?.remove();
    this.flashOverlay = null;
    this.flashStep = null;
    this.flashHandoffOutMs = 0;
    // 黑屏块是原生对象，重开/退出都要销毁，否则会跟着场景对象留在下一轮。
    this.blackoutRect?.destroy();
    this.blackoutRect = null;
    // 压迫演出的循环音/心跳是场景级资源，必须在 SHUTDOWN 前停掉并还原角色构图。
    this.dark?.destroy();
    this.dark = null;
    this.cancelXiaobaiBobResume();
    this.proneTween?.remove();
    this.proneTween = null;
    this.collapseTimer?.remove();
    this.collapseTimer = null;
    this.proneSprite?.destroy();
    this.proneSprite = null;
    this.getUpTimer?.remove();
    this.getUpTimer = null;
    this.getUpLock = false;
    // 光雾运算的原生图层（表现型）不能跟着场景实例留到下一轮。
    this.namingFx?.destroy();
    this.namingFx = null;
    this.nameFx?.destroy();
    this.nameFx = null;
    this.xiaobaiBob?.remove();
    this.xiaobaiBob = null;
    this.prepSettle?.remove();
    this.prepSettle = null;
    this.walkTween?.stop();
    this.walkTween = null;
    // 交叉淡入还在跑就退出/切场：临时层必须现在销毁，不能挂在已关闭的场景上。
    this.standUpCrossFade?.destroy();
    this.standUpCrossFade = null;
    // 循环音必须在 SHUTDOWN 里停：Phaser 的 SoundManager 是 game 级的，场景关闭不会自动停。
    this.stopSceneAudio();
    this.cutscene?.destroy();
    this.cutscene = null;
    this.input.off('pointerdown', this.onScenePointerDown, this);
    const keyboard = this.input.keyboard;
    keyboard?.off('keydown-E', this.onInteractKey, this);
    keyboard?.off('keydown-SPACE', this.onAdvanceKey, this);
    keyboard?.off('keydown-ENTER', this.onAdvanceKey, this);
    this.joystick?.destroy();
    this.joystick = null;
    this.cardTimer?.remove();
    this.cardTimer = null;
    this.exitModal?.close('scene');
    this.exitModal = null;
    this.historyModal?.close('scene');
    this.historyModal = null;
    this.menuModal?.close('scene');
    this.menuModal = null;
    this.choiceModal?.close('scene');
    this.choiceModal = null;
    this.choiceActive.value = false;
    this.questPanel?.close('scene');
    this.questPanel = null;
    this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncQuestFeedback, this);
    this.questFeedback?.clear();
    this.questFeedback = null;
    this.questSummary.value = '';
    this.questMarkers?.destroy();
    this.questMarkers = null;
    delete (window as unknown as { __avmCh01?: () => unknown }).__avmCh01;
    delete (window as unknown as { __avmCh01Interact?: (id: string) => unknown }).__avmCh01Interact;
    this.stageFrame?.destroy();
    this.stageFrame = null;
    for (const fx of this.ambientFx) fx.destroy();
    this.ambientFx = [];
    this.roomView?.destroy();
    this.card?.destroy();
    this.card = null;
    this.dialogue = null;
    this.portrait?.destroy();
    this.portrait = null;
    this.deferred = [];
    this.roomView = null;
    this.player = null;
    this.xiaobai = null;
    this.highlightRing = null;
    this.clearObjectFeedback();
    this.cg = null;
    this.keys = null;
  }
}
