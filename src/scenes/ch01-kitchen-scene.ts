import {discoveredOnFailure, newKitchenRecap, readKitchenRecap} from '../story/kitchen-recap';
import {KitchenSceneCore} from '../explore/features/kitchen/kitchen-core';
import type {GroundDrop, KitchenRetryData, KitchenReturnPayload} from '../explore/features/kitchen/kitchen-core';
import { chasePointer } from '../ui/kitchen-alert';
import { portraitForSpeaker } from '../story/portraits';
import { DialoguePortrait } from '../ui/dialogue-portrait';
import { playClock } from '../app/play-time';
import Phaser from 'phaser';

import type { ModalHandle } from '@phaser-mvvm/phaser';

import type {ExploreLookSide, ExploreSaveSlotPayload} from '../explore/scene-types';
import type { ControlSettings } from '../app/settings';
import {FLIGHT_PROMPT_TILES, FOLLOW_SUSPICION_INITIAL, applyFollowAnswer, buildFollowPlan, followTurnsEarly, followWaitTiles, nextFollowSuspicion, withinFollowTiles, type FollowPlanStep} from '../explore/features/kitchen/follow-npc';
import { TimedResponseRuntime } from '../explore/features/kitchen/timed-response-runtime';
import {timedAttemptExhausted} from '../explore/features/kitchen/timed-response';
import { HideSpotRuntime } from '../explore/features/kitchen/hide-spot-runtime';
import { TutorialStepsRuntime, type TutorialStepEdges, type TutorialStepPresenter } from '../explore/features/kitchen/tutorial-steps';
import { CH01_ASSET_KEYS, GROWTH_UI_ASSET_KEYS } from '../assets/keys';
import { gaitDistance } from '../actors/gait';
import { KitchenEnemy } from '../actors/kitchen-enemy';
import { PairActor } from '../actors/pair-actor';
import { Ch01KitchenRoomView } from '../world/ch01-kitchen-room-view';
import { KitchenAtmosphere } from '../world/kitchen-atmosphere';
import { ExploreAttackController } from '../world/explore-attack-controller';
import { EXPLORE_ALERT_ATTACK_TOP_RESERVE, EXPLORE_ALERT_BAR } from '../ui/explore-alert-bar';
import { captureExploreEntryAnchor, exploreEntryAnchorAtTile, exploreEntryAnchorTarget } from '../world/explore-entry-anchor';
import {clearFogMemory, fogMemoryFor} from '../world/kitchen-fog-memory';
import { buildKitchenHud, kitchenSlots } from '../ui/ch01-kitchen-hud';
import { AreaMapController } from '../ui/area-map';

import { getExplorePickup } from '../ui/explore-pickup';
import { interactHint } from '../ui/interaction-hint';
import {
  openKitchenEndCard,
  openKitchenExitConfirm,
  openKitchenFailCard,
} from '../ui/kitchen-modals';
import {KITCHEN_CHESTS, canReachKitchenChest} from '../map/rooms/ch01-kitchen-chests';
import { chestOpened } from '../rpg/kitchen-chests';
import { ChestView } from '../world/chest-view';
import { characterDepth, LAYERS, SCREEN_LAYERS } from '../render/layers';
import { ASSIST_COLORS, AVM_THEME } from '../theme/theme';
import { rgbaColor } from '../theme/avm-tokens';
import { SCENE_KEYS } from '../app/scene-keys';
import { getViewportPlan } from '../app/viewport';
import { enterModule } from '../app/director';
import { saveProgress } from '../app/progress';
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
import { controlSettings, shakeCamera, resolveReducedMotion, settings } from '../app/settings';
import { isStageLaunchContext, stageBoolParam, stageParam, type StageLaunchContext } from '../dev/stage-types';
import {
  CH01_KITCHEN_ROOM,
  KITCHEN_ZONES,
} from '../map/rooms/ch01-kitchen';
import {STEALTH_DISGUISE_MS, formatStealthCountdown, resolveEngagement, stealthCastFor, stealthCountdownCritical, type Engagement, type StealthCast} from '../map/core/stealth';
import {attackVerbFor} from '../ui/attack-target';
import { attackSlotMode } from '../ui/attack-slot';
import { canStartSneak } from '../map/core/cover';
import {kitchenMovement} from '../map/core/kitchen-movement';

import {exposureStage, initialExposure} from '../map/core/exposure';
import {castVisionPolygon, facingToRadians, tilesInPolygon, hasLineOfSight, tileKey} from '../map/core/vision';
import {tileCenter, worldToTile} from '../map/core/room';
import {
  KITCHEN_FROM_CINING_FACING,
  KITCHEN_FROM_CINING_TILE,
  KITCHEN_POSTGAME_CHECKPOINT,
  KITCHEN_POSTGAME_FLAG,
  isKitchenPostgameFlags,
  isKitchenReturnPayload,
} from '../map/core/cining-kitchen-door';
import { KITCHEN_PLAYER_FOOT } from '../map/player-foot';
import { facingFromVector } from '../map/core/collision';
import type {MapPoint, RoomDef} from '../map/types';
import {KITCHEN_CHAPTER_CARD, KITCHEN_FETCH_FOOD_ID, KITCHEN_NODES, KITCHEN_OBJECTIVES, KITCHEN_QUESTS, kitchenQuestRows} from '../story/ch01-kitchen';
import {kitchenFailure, type KitchenFailure} from '../story/ch01-kitchen-failure';
import {isTrackingPhase, trackingCheckpointFor, trackingSpotLine, type KitchenCheckpoint, type TrackingSpotter} from '../story/ch01-kitchen-detection';
import {FETCH_FOOD_LINES, FLIGHT_EXIT_LINES, FLIGHT_KILL_LINES, FLIGHT_KILL_TRANSFORM_INDEX, FLIGHT_MISS_LINE, FLIGHT_SECOND_WINDOW_MS, FLIGHT_WIN_LINES, FLIGHT_WINDOW_MS, FOLLOW_ANSWER_WINDOW_MS, FOLLOW_ANSWER_WORDS, FOLLOW_BEATS, FOLLOW_DISGUISE_MS, FOLLOW_DISGUISE_RED_MS, FOLLOW_GUARD_LINES, FOLLOW_START_LINES, flightArrivalLines, followAnswerOutcomeLines, formatDisguiseClock, type FollowAnswerWord, type FollowBeat} from '../story/ch01-kitchen-follow';
import type { DialogueEvent } from '../story/dialogue-player';
import { speakerLabelForLine, speakerToneForLine, type DialogueLine } from '../story/dialogue';
import { GOLD, TitleCard, makeSceneText } from '../ui/cinematic';
import { addVignette } from '../ui/fx-kit';

import type { KitchenEnemyKind } from '../battle/data/kitchen-encounter';
import {
  kitchenEncounterSourceKey,
  resolveKitchenEncounterSeed,
} from '../battle/core/preview';

import { isPointerOnUiControl } from '../ui/ui-pointer-guard';
import { createSaveData, type SaveSlotId } from '../app/save/schema';
import { writeSlot, type SaveWriteResult } from '../app/save/save-store';
import { kitchenExploredFromSave, planBgmRestore, resolvePlayerRestore } from '../app/save/restore-plan';
import { adoptKitchenFogMemory, collectKitchenExplored } from '../app/save/kitchen-explored';
import {type KitchenGuideTarget} from '../story/ch01-kitchen-guide';
import {questView, trackedQuest, withManualToggle, type QuestView} from '../story/quests';
import { QuestFeedback } from '../ui/quest-feedback';
import { openQuestPanel } from '../ui/quest-panel';
import { Spotlight } from '../ui/spotlight';
import { isTouchUi } from '../app/input-mode';
import { MAP_LOCATE } from '../story/kitchen-tutorial';

/**
 * 移动速度（2026-11-29 用户「移动太慢」）：
 * 走 250 / 跑 380 / 潜行 130。追击速度下限 265 卡在走与跑之间——
 * 走路甩不掉追兵，必须跑或断视线。
 *
 * 2026-12-14 A06 起三档常量挪进 `kitchen-movement.ts`（摇杆力度分区也要用），
 * 场景只做「潜行 > 跑 > 走 × 力度倍率」这一处映射。
 */
/** 驱逐/战斗回来后的宽限：这段时间目光不涨警觉，免得刚落地就被二次盯上。 */
type KitchenPreviewPhase = 'intro' | 'explore' | 'gate' | 'hide' | 'haystack' | 'follow' | 'flight' | 'expelled' | 'done' | 'fail';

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
/**
 * 第三幕跟随的两条硬约束（2026-12-06 用户拍板）。
 *
 * - 老肯与老麦固定 2 格间距：两人是一队，不是「一个在队首、一个在队尾」；
 * - 跟随判定看**队尾**（老肯）：玩家的直觉对象是最后一个人，逼人贴到队首
 *   只会让玩家超过老肯往前挤（用户原话「大摇大摆走在老肯前头」）。
 */
const PAIR_FOLLOW_TILES = 4;
/**
 * 老麦/老肯的正面视锥（2026-12-09 邮件 254 第 1 条）。
 *
 * **判定与渲染共用这一份**：`pairSpotsPlayer()` 用它判「有没有认出你」，
 * `drawPairCones()` 用同一组数字画扇形——画出来的锥永远等于真的会触发失败的锥，
 * 不许在渲染侧另写一套（旧注释写的「5 格」是错的，判定一直是 2.5 格）。
 */
/** 背刺伪装：头顶电子屏离脚底多高（和 `PLAYER_HEAD_OFFSET` 同一量级，略高一点不压头发）。 */
const STEALTH_BADGE_OFFSET = 300;
/**
 * 警觉条的几何/分档/呼吸/辅助色/危急文案统一在 `src/ui/explore-alert-bar.ts`
 * （2026-12-28 邮件 uid=286，御膳房与慈宁宫共用；`EXPLORE_ALERT_BAR.plateTop=196` 压在页眉
 * 161 与状态行 161–189 之下，再留 7px 呼吸）。场景不另抄常量或绘制代码。
 */
/** 警觉满格后的自动送回转场（不等待玩家点击/对话）：黑幕压暗后直接落回本次进入点。 */
const EXPEL_RETURN_MS = 900;
const EXPEL_RETURN_REDUCED_MS = 160;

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
/**
 * 运行期的幕。
 *
 * 类型真值在 `src/story/ch01-kitchen.ts` 的 `KITCHEN_RUNTIME_PHASES`（任务表按同一套幕分组，
 * `kitchenQuestRows()` 吃它）；场景这里只做别名，别两处各写一份联合——漂了以后任务表会静默错档。
 */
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

export class Ch01KitchenScene extends KitchenSceneCore {
  constructor() {
    super(SCENE_KEYS.ch01Kitchen);
    // 不能在构造期捕获 this.mvvm：Phaser 插件要等场景启动后才注入（undefined 会让限时选项窗崩）。
    this.timedResponse = new TimedResponseRuntime(this);
    this.tutorialSteps = new TutorialStepsRuntime(this.tutorialEdges(), this.tutorialPresenter());
  }

  protected override get reduced(): boolean {
    return resolveReducedMotion();
  }

  override init(data: unknown): void {
    super.init(data);
    this.recap = newKitchenRecap();
    this.missingFinalRecap = false;
    this.failureStreak = null;
    this.lastFailReason = '';
    this.retryPhase = 'explore';
    this.retried = false;
    this.previewAlert = null;
    this.previewChasers = 0;
    this.resumePhase = null;
    this.postgame = false;
    this.encountering = false;
    this.clearedEnemies.clear();
    this.grantedBackstabDrops.clear();
    this.retryPoint = null;
    this.exposure = initialExposure();
    this.gazeGraceUntil = 0;
    this.provoked.clear();
    this.strikePlaying = false;
    this.questViewsKey = '';
    this.questViewsCache = [];
    if (isStageLaunchContext(data)) {
      const context: StageLaunchContext = data;
      this.preview = true;
      const rawAlert = Number(stageParam(context, 'alert'));
      this.previewAlert = Number.isFinite(rawAlert) ? Math.max(0, Math.min(100, rawAlert)) : null;
      const rawChasers = Number(stageParam(context, 'chasers'));
      this.previewChasers = Number.isFinite(rawChasers) ? Math.max(0, Math.min(8, Math.floor(rawChasers))) : 0;
      const raw = stageParam(context, 'phase');
      this.previewPhase = normalizePreviewPhase(raw);
      if (stageBoolParam(context, 'fromCining', false)) this.postgame = true;
      if (raw !== undefined && !KITCHEN_PREVIEW_PHASES.includes(raw as KitchenPreviewPhase)) {
        console.warn(`[ch01-kitchen] 未知 phase=${raw}，回退 intro`);
      }
      clearFogMemory(CH01_KITCHEN_ROOM.id);
      return;
    }
    if (data !== null && typeof data === 'object' && (data as { preview?: unknown }).preview === true) {
      this.preview = true;
    }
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
      if (data.postgame === true) this.postgame = true;
      if (data.cleared) {
        for (const id of data.cleared.split(',')) {
          if (id !== '') this.clearedEnemies.add(id);
        }
      }
      if (data.point) this.retryPoint = data.point;
      if (data.preview === true) this.preview = true;
    }
    if (this.restore && isKitchenPostgameFlags(this.restore.flags)) this.postgame = true;
    if (this.restore || this.resumePhase || this.retried) {
      const source = this.restore ?? data;
      const previous = source && typeof source === 'object' && 'kitchenRecap' in source
        ? readKitchenRecap(source.kitchenRecap).kitchenRecap : undefined;
      this.missingFinalRecap = this.resumePhase === 'done' && !previous;
      this.recap = previous ?? newKitchenRecap(true);
    }
    const carried = this.postgame ? undefined : this.restore?.flags['kitchen.cleared'];
    if (typeof carried === 'string') {
      for (const id of carried.split(',')) {
        if (id !== '') this.clearedEnemies.add(id);
      }
    }
    if (!this.retried && !this.restore && !this.postgame) clearFogMemory(CH01_KITCHEN_ROOM.id);
    if (this.restore) adoptKitchenFogMemory(CH01_KITCHEN_ROOM.id, kitchenExploredFromSave(this.restore));
  }

  // ------------------------------------------------------------------ ExploreScene 钩子

  protected override get mapId(): string {
    return 'kitchen';
  }

  protected override get saveModule(): 'ch01Kitchen' {
    return 'ch01Kitchen';
  }

  protected override get locationLabel(): string {
    return '御膳房';
  }

  protected override get debugGlobalName(): string {
    return '__avmKitchen';
  }

  protected override get cameraBackground(): string {
    return '#05060a';
  }

  protected override get defaultObjective(): string {
    return KITCHEN_OBJECTIVES.explore;
  }

  protected override get playerFoot() {
    return KITCHEN_PLAYER_FOOT;
  }

  protected override actionSlots(controls: ReturnType<typeof controlSettings>) {
    return kitchenSlots(controls);
  }

  protected override get controlRegionName(): string {
    return 'kitchen-controls';
  }

  protected override get lookSide(): ExploreLookSide {
    const controls = controlSettings(this.preview);
    if (controls.layout === 'fan') return 'both';
    return controls.hand;
  }

  protected override normalizePreviewPhase(raw: string | null | undefined): string {
    return normalizePreviewPhase(raw ?? undefined);
  }

  protected override readReturnPayload(data: unknown): KitchenReturnPayload | null {
    if (!data || typeof data !== 'object') return null;
    if (isKitchenRetryData(data) || isKitchenReturnPayload(data) || 'resume' in data || 'preview' in data) {
      return data as KitchenReturnPayload;
    }
    return null;
  }

  protected override initMapState(): void {
    this.state = { explored: [] };
    this.resetState();
  }

  protected override createRoom(): RoomDef {
    return CH01_KITCHEN_ROOM;
  }

  protected override prepareFogMemory(): void {
    // 已探索区域挂在房间级记忆里：战斗换场景回来仍然亮着（用户 2026-11-29 要求）。
    this.explored = fogMemoryFor(this.room.id).tiles;
    this.visible = new Set<string>();
  }

  protected override setExploredInState(): void {
    this.state.explored = [...this.explored];
  }

  protected override persistState(): boolean {
    return true;
  }

  protected override clearPreviewFogMemory(): void {
    clearFogMemory(this.room.id);
  }

  protected override spawnTile(): readonly [number, number] {
    return this.resolveSpawnAt();
  }

  protected override applyEntryPosition(): void {
    const player = this.player;
    if (!player) return;
    // 战斗回来落在遇敌点（不是出生点）；同时把朝向恢复成被打断时的方向。
    if (this.retryPoint) {
      player.moveTo(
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
      this.cameras.main.centerOn(player.position.x, player.position.y);
    }
    // 读档落点：在玩家创建之后、第一帧 update 之前，避免「先出生再瞬移」的一帧。
    this.applyRestoredPlayer();
  }

  protected override hardPaused(): boolean {
    return (
      super.hardPaused() ||
      this.tutorial?.active === true ||
      this.cardVisible ||
      this.ended ||
      this.phase === 'done' ||
      this.phase === 'failed' ||
      this.phase === 'expelled' ||
      this.strikePlaying ||
      this.timedResponse.isOpen()
    );
  }

  protected override get worldBusy(): boolean {
    return (
      this.encountering ||
      this.hidden !== null ||
      this.doorOpening ||
      this.promptPending ||
      this.beatLock
    );
  }

  protected override questViewsForState(): readonly QuestView[] {
    return this.buildQuestViews();
  }

  protected override syncHud(): void {
    this.sneakOn.value = this.sneak;
    if (this.sneakHint.value !== '' && this.time.now > this.sneakHintUntil) {
      this.sneakHint.value = '';
      this.sneakHintUntil = 0;
    }
    this.overlayOpen.value =
      this.mapOpen ||
      this.menuModal?.open === true ||
      this.exitModal?.open === true ||
      this.questPanel?.open === true;
  }

  protected override syncMarkersAndBar(_syncQuests = true): void {
    if (this.hardPaused() || this.worldBusy) {
      this.questMarkers?.hide();
      this.attackFx?.hide();
      this.highlightRing?.setVisible(false);
    }
    this.syncQuestMarkers();
  }

  override update(time: number, delta: number): void {
    this.restoreControl();
    this.atmosphere?.update(time, this.player?.position ?? null);
    this.syncQuestMarkers();
    this.timedResponse.syncCountdown();
    if (this.tutorial?.active === true) {
      if (this.gazeGraceUntil > time - delta) this.gazeGraceUntil += delta;
    }
    if (this.ready && !this.hardPaused()) {
      const dt = Math.min(50, Math.max(0, delta));
      if (
        !this.beatLock &&
        !this.promptPending &&
        !this.doorOpening &&
        !this.encountering &&
        this.phase !== 'intro'
      ) {
        this.recap.exploreMs += dt;
      }
      this.tickDisguise(dt);
      this.tickStealthDisguise(dt);
    }
    super.update(time, delta);
    if (!this.ready) return;
    this.syncStealthBadge();
    this.updateXiaobai();
    if (this.phase === 'expelled') this.updateExpelHint();
    if (this.dialogue || this.hardPaused()) this.player?.sync();
    if (!this.hardPaused()) {
      this.offerLesson();
      if (this.phase === 'hide' && time > this.hideDeadline) {
        this.openDoorForPair(() => {
          if (this.hidden) this.beginPairDialogue();
          else this.fail('gate', 'gate');
        });
      }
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
      trackActive: this.trackActive,
      trackAvailable: this.trackAvailable,
      onTrack: () => this.onTrackAction(),
    });
  }

  protected override onBack(): boolean {
    if (this.tutorial?.active) return true;
    if (this.mapOpen) {
      this.closeMap();
      return true;
    }
    if (this.ended) return true;
    this.requestExitTitle();
    return true;
  }

  private resetState(): void {
    this.backstabCue.reset();
    this.look.reset();
    this.phase = 'intro';
    this.ended = false;
    this.cardVisible = false;
    this.cardDone = false;
    this.gatePlayed = false;
    this.gateOpen = false;
    this.hideDeadline = 0;
    this.hideSpotRuntime?.reset();
    this.haystackReady = false;
    this.stoveSuspectStarted = false;
    this.stoveFallback?.remove();
    this.stoveFallback = null;
    this.pairOvertakeMs = 0;
    this.doorOpening = false;
    this.pairForced = false;
    this.disguised = false;
    this.pairAtStove = false;
    this.pairWalking = false;
    this.pairWaypoints = [];
    this.pairStep = 0;
    this.pairWaiting = false;
    this.foodTaken = false;
    this.follow.reset();
    this.followSuspicionState = FOLLOW_SUSPICION_INITIAL;
    this.followEarlyTriggered = false;
    this.timedResponse.reset();
    this.tutorialSteps.reset();
    this.promptPending = false;
    this.flightAttempt = 0;
    this.disguiseRemainingMs = 0;
    this.disguiseLabel = '老肯';
    this.transformedIntoMai = false;
    this.softPortraitSwitch = null;
    this.flightKillPlaying = false;
    this.beatLock = false;
    this.attackTarget = null;
    this.stickRunning = false;
    this.stickZone = 'none';
    this.moveSpeed = 0;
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
    this.visionMemoFacing = '';
    this.visionMemoExplored = -1;
    this.coneClock = 0;
    this.headingRad = -Math.PI / 2;
    this.lastCarve = { x: Number.NaN, y: Number.NaN, heading: Number.NaN };
    this.areaMapCtl?.destroy();
    this.areaMapCtl = null;
    this.stepDistance = 0;
    this.stepFlip = false;
    this.visible = new Set<string>();
    this.enemies = [];
    this.groundDrops = [];
    this.encountering = false;
    this.exposure = initialExposure();
    this.gazeGraceUntil = 0;
    this.provoked.clear();
    this.strikePlaying = false;
    this.expelVeil = null;
    this.expelHint = null;
    this.expelReturnTimer?.remove();
    this.expelReturnTimer = null;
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
    this.xiaobai = null;
    this.xiaobaiBob = 0;
    this.pairMai = null;
    this.pairKen = null;
    this.fogView = null;
    this.cones = null;
    this.attackFx = null;
    this.hideSpotRuntime = null;
    this.pairWaitText = null;
    this.doorLight = null;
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
    this.chaseHints = null;
    this.chaseHintsKey = '';
    this.wasChasing = false;
    this.lostNoticeUntil = 0;
    this.chaseBgmOn = false;
    this.chaseBgmReleaseAt = 0;
    this.tutorial?.destroy();
    this.tutorial = null;
    this.cardActive.value = false;
    this.runOver.value = false;
    this.objective.value = KITCHEN_OBJECTIVES.explore;
  }

  /**
   * 世界模块：底图/宝箱/暗幕/氛围/警觉条/攻击反馈/电子屏/躲藏标记/任务反馈/巡逻/两人/章节卡。
   * 玩家、相机、公共金圈、任务标记、获得物品卡与警觉条由基类创建（见 ExploreScene）。
   */
  protected override createWorldModules(): void {
    // 基类 ExploreScene.update() 以 ctx 作为“世界模块已装配”的闸门，必须在使用前初始化。
    this.ctx = { room: this.room, visionRevision: 0 };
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
    // 寝室同款「获得物品」表现：开箱 / 地面掉落共用基类创建的 ExplorePickup（onExploreReady 里再套 pickupAvailable 闸门）。
    this.xiaobai = this.addXiaobai();
    this.cones = this.add.graphics().setDepth(LAYERS.markers + 20);
    this.createFogLayer();
    // 暗幕之下：壁灯/灶火/传膳门/草堆暖光 + 跟随主角的提灯暖光 + 火星浮尘。
    this.atmosphere = new KitchenAtmosphere(this, this.room, this.reduced);
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncAlerts, this);
    this.chaseHints = this.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(LAYERS.cinematic - 8);

    this.attackFx = new ExploreAttackController(this, {
      reduced: () => this.reduced,
      topReserve: () => this.mvvm.root.safeAreaInsets.top + EXPLORE_ALERT_ATTACK_TOP_RESERVE,
    });
    // 背刺变身的头顶电子屏。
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
    this.hideSpotRuntime = new HideSpotRuntime(this, this.room, {
      reduced: () => this.reduced,
      player: () => this.player,
      isBlocked: () => this.hardPaused(),
    });
    this.questFeedback = new QuestFeedback(this, this.reduced);
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncQuestFeedback, this);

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

  protected override onExploreReady(): void {
    // 基类已在 createGenericModules 创建立绘；这里保留同源兜底（不会重复建）。
    this.portrait ??= new DialoguePortrait(this, this.reduced);
    this.tutorial = new Spotlight(this);
    this.tutorialSteps.attach(this.tutorial);
    // 状态型 cue：存档里那首必须显式补播（场景绑定只知道「御膳房默认放危机曲」）。
    this.applyRestoredBgm();
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.ambience, { volume: 0.22, loop: true });
    this.cameras.main.fadeIn(this.reduced ? 180 : 360, 5, 6, 10);
    // 金圈规格已统一到公共 ExploreScene（180×78、2px 金线、effects+2），不再逐图覆写。
    const pickup = this.explorePickup;
    if (pickup) {
      const original = pickup.sync.bind(pickup);
      pickup.sync = (dt, available, page) => original(dt, available && this.pickupAvailable(), page);
    }
    if (import.meta.env.DEV) {
      const hook = (window as unknown as { __avmKitchen?: object }).__avmKitchen;
      if (hook && typeof hook === 'object') Object.assign(hook, this.debugPreviewActions());
    }
    this.input.keyboard?.on('keydown-ENTER', this.onKitchenAdvanceKey, this);
    this.input.keyboard?.on('keydown-SPACE', this.onKitchenAdvanceKey, this);
    this.input.on('pointerdown', this.onKitchenCardPointer, this);
    this.time.delayedCall(180, () => {
      if (!this.scene.isActive() || !this.ready) return;
      this.enterFromResolvedPhase();
    });
  }

  /** 卡面期间的 Enter/Space 跳过（基类在 hardPaused 下不推进；只在卡面可见时接管）。 */
  private onKitchenAdvanceKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    if (!this.cardVisible) return;
    if (this.tutorial?.active === true) return;
    if (this.mvvm.modal.top !== null) return;
    if (this.menuModal?.open === true || this.mapOpen) return;
    if (this.questPanel?.open === true) return;
    event.preventDefault();
    this.finishCard();
  }

  /** 卡面期间点画面跳过（Compose 控件 / 摇杆 / 教学遮罩不算）。 */
  private onKitchenCardPointer(pointer: Phaser.Input.Pointer): void {
    if (!this.cardVisible) return;
    if (this.tutorial?.active === true) return;
    if (isPointerOnUiControl(this, pointer) || this.joystick?.containsPointer(pointer) === true) return;
    this.finishCard();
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

  private enterFromResolvedPhase(): void {
    this.startFromPhase();
    this.recordEntryAnchor();
  }

  /** 只在本次进入首次记录；内存字段，不写存档（预览也不写盘）。 */
  private recordEntryAnchor(): void {
    if (!this.player || this.entryAnchor) return;
    this.entryAnchor = captureExploreEntryAnchor(
      this.room,
      this.player.position,
      this.player.facing,
      this.headingRad,
    );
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
      if (this.textures.exists(KitchenSceneCore.DOOR_LIGHT_KEY)) {
        this.textures.remove(KitchenSceneCore.DOOR_LIGHT_KEY);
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
    const key = KitchenSceneCore.DOOR_LIGHT_KEY;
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
    const launch = (): void => {
      if (this.ended || !this.scene.isActive()) return;
      if (!this.requestBattle(payload)) {
        this.encountering = false;
        this.restoreControl();
      }
    };
    if (options.skipCatchDelay !== true) {
      // 保留原反应窗口，发现时已响过警报。
      this.time.delayedCall(this.reduced ? 60 : 220, launch);
      return;
    }
    launch();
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
      /**
       * 正式遭遇的确定性 seed：由 `run.maps.kitchen` 里持久化的 encounter serial/source 派生
       * （同一 source 重放稳定、不同遭遇变化，读档回放从已存记录继续不漂移）；
       * 舞台/探索预览直接透传当前预览 seed，不写正式周目。
       */
      seed: this.resolveEncounterSeed(options),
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

  /** 解析本场御膳房遭遇的 seed（正式写 `run.maps.kitchen`；预览透传 `this.seed`）。 */
  private resolveEncounterSeed(options: {
    readonly clearedId?: string;
    readonly chasers: number;
    readonly kinds?: readonly KitchenEnemyKind[];
    readonly initiative?: 'party' | 'enemy' | null;
    readonly chase?: boolean;
  }): number {
    if (this.preview) return this.seed;
    const run = this.bag.read();
    const resolved = resolveKitchenEncounterSeed(this.bag.mapSnapshot('kitchen'), {
      chestSeed: run.chestSeed ?? 0,
      source: kitchenEncounterSourceKey(options),
    });
    if (resolved.changed && !this.bag.saveMapSnapshot('kitchen', resolved.state)) {
      console.warn('[ch01-kitchen] 遭遇种子序列保存失败，本次使用派生种子');
    }
    return resolved.record.seed;
  }

  /**
   * 梦域扭曲 → 切战斗场景。
   *
   * 扭曲期间隐藏 Compose 页面（否则 HUD 会跟着相机一起转），世界冻结；
   * 转场本身在 `ui/dream-warp.ts`，这里只管生命周期与切场景。
   */
  protected override createBattleLaunch(request: Record<string, unknown>): Record<string, unknown> {
    return request;
  }

  protected override enterBattleScene(launch: Record<string, unknown>): Promise<unknown> {
    return enterModule(this, 'battleKitchen', launch as unknown);
  }

  protected override onWarpFailed(): void {
    this.encountering = false;
    this.warp = null;
    this.restoreControl();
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
  protected override playStepSfx(which: 'a' | 'b', options: { volume: number; rate: number }): void {
    audioDirector.playSfxAt(
      which === 'b' ? CH01_KITCHEN_ASSET_KEYS.audio.stepB : CH01_KITCHEN_ASSET_KEYS.audio.stepA,
      options,
    );
  }

  /** 教学「拖动视角」只转朝向（不位移）。 */
  private updateGuidedGaze(dx: number, dy: number): void {
    const player = this.player;
    const len = Math.hypot(dx, dy);
    if (!player || len < 0.001) return;
    this.moveSpeed = 0;
    this.headingRad = Math.atan2(dy, dx);
    player.moveTo(player.position, facingFromVector(dx, dy, player.facing), false, 0);
  }

  protected override sampleMovement(
    keyX: number,
    keyY: number,
    runHeld: boolean,
    sneak: boolean,
    stick: MapPoint,
    stickLatched: boolean,
    sensitivity: ControlSettings['sensitivity'],
  ) {
    const sample = kitchenMovement(keyX, keyY, runHeld, sneak, stick, stickLatched, sensitivity);
    const { zone, stickRunning } = sample;
    this.stickRunning = stickRunning;
    this.stickZone = zone;
    return sample;
  }

  protected override updateVision(dt: number, force = false): void {
    this.visionClock += dt;
    if (!force && this.visionClock < 100) return;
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
    const dim = Math.round(KitchenSceneCore.EXPLORED_DIM * 255) * 0x010101;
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
  private syncAlerts(): void {
    this.drawAlertMeter();
    this.drawChaseHints();
    if (!this.alertBar?.visible || this.phase === 'expelled') this.alertText.value = '';
  }

  private drawChaseHints(): void {
    const graphics = this.chaseHints;
    if (!graphics) return;
    const enabled = !this.warping && this.alertBar?.visible === true && this.phase !== 'expelled';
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
      const belowHeader = y + enemy.bubbleOffsetY
        > EXPLORE_ALERT_BAR.plateTop + safe.top + EXPLORE_ALERT_BAR.plateHeight + 60;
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
   * 地图级警觉条（屏幕层，顶部居中）——统一组件 `ExploreAlertBar`（邮件 uid=286）。
   *
   * 几何/分档颜色/呼吸/colorAssist 斜纹网纹/危急「即将被梦域驱逐」/两侧光带全部在
   * `src/ui/explore-alert-bar.ts`；这里只按御膳房现口径算显隐并把状态喂给组件。
   * 对话/章节卡/结束态/扭曲/战斗交接等隐藏规则与旧实现一致。
   */
  private drawAlertMeter(): void {
    const bar = this.alertBar;
    if (!bar) return;
    const visible =
      !this.ended &&
      this.phase !== 'done' &&
      this.phase !== 'failed' &&
      !this.cardVisible &&
      !this.dialogue &&
      !this.warping && !this.encountering && !this.strikePlaying && !this.mapOpen &&
      !this.menuModal?.open && !this.questPanel?.open && !this.tutorial?.active &&
      !this.timedResponse.isOpen();
    const stage = this.exposureStageValue.value;
    const explore = this.phase === 'explore';
    bar.sync({
      value: this.exposureValue.value,
      stage,
      safeTop: this.mvvm.root.safeAreaInsets.top,
      visible,
      warning: explore && stage === 'critical',
      border: explore && (stage === 'alert' || stage === 'critical'),
    });
  }

  /** 被追时的心跳：只在进入 chase 时开，退出就关。 */
  private syncQuestMarkers(): void {
    // 教学期间保留任务标签，但不允许打开面板。
    this.questsAvailable.value = this.kitchenCanOpenQuests() || this.tutorial?.active === true;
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
      this.timedResponse.isOpen('answer') ||
      this.timedResponse.isOpen('flight') ||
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
  /** 当前幕的任务列表：文案来自 `src/story/ch01-kitchen.ts`，坐标在这里解析。 */
  protected buildQuestViews(): readonly QuestView[] {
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
  private kitchenCanOpenQuests(): boolean {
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
      !this.timedResponse.isOpen('answer') &&
      !this.timedResponse.isOpen('flight') &&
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
  protected override openQuests(): void {
    if (!this.kitchenCanOpenQuests()) return;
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
  /** 教学/引导步骤：选择、提示、漏看记忆全部在 TutorialStepsRuntime；这里只喂状态与展示胶水。 */
  private offerLesson(): void {
    this.tutorialSteps.offer();
  }

  private tutorialEdges(): TutorialStepEdges {
    return {
      hintsEnabled: () => settings.dormHints,
      postgame: () => this.postgame,
      phase: () => this.phase,
      hidden: () => this.hidden !== null,
      stealthDisguised: () => this.stealthDisguisedFlag.value,
      canOpenQuests: () => this.kitchenCanOpenQuests(),
      modalOpen: () => this.mvvm.modal.top !== null,
      opening: () => !this.retried && !this.restore,
      moved: () => this.moveSpeed > 0,
      sneakReady: () => this.sneakReady.value,
      attackState: () => this.attackState.value,
      chasing: () => this.wasChasing,
      preview: () => this.preview,
      touchUi: () => isTouchUi(),
      lookSide: () => this.lookSide,
    };
  }

  /** 每步的 Spotlight 展示胶水（只有这一步的键盘/遮罩交互留在场景）。 */
  private tutorialPresenter(): TutorialStepPresenter {
    return {
      restoreControl: () => this.restoreControl(),
      show: (guide, id, text, finish, onMissing) => {
        if (id === 'kitchen.map') {
          guide.show({
            target: 'stage-header-map',
            text,
            onMissing,
            onActivate: () => {
              this.openMap(finish);
              if (!this.mapOpen) onMissing();
            },
          });
        } else if (id === 'kitchen.look') {
          guide.show({
            text,
            onMissing,
            target: () => {
              const { designWidth, designHeight } = getViewportPlan();
              const side = this.lookSide;
              const half = designWidth / 2;
              return {
                x: side === 'right' ? half + 8 : 24,
                y: designHeight * 0.35,
                width: side === 'both' ? designWidth - 48 : half - 32,
                height: designHeight * 0.25,
              };
            },
            onDrag: (dx, dy) => {
              this.updateGuidedGaze(dx, dy);
              this.updateVision(100);
            },
            onRelease: () => {
              if (guide.active) finish();
            },
          });
        } else if (id === 'kitchen.sneak') {
          guide.show({
            target: 'kitchen-key-sneak',
            text,
            onMissing,
            keys: ['ShiftLeft', 'ShiftRight'],
            onActivate: () => {
              this.toggleSneak();
              if (this.sneak) finish();
            },
          });
        } else {
          // 只确认动作含义，不代玩家开战。保留遮罩吃掉双击，并让敌人继续停在原地。
          let confirmed = false;
          guide.show({
            target: 'kitchen-key-attack',
            text,
            onMissing,
            keys: [`Key${BACKSTAB_KEY}`],
            onActivate: () => {
              if (confirmed) return;
              confirmed = true;
              audioDirector.playClick();
              this.time.delayedCall(450, finish);
            },
          });
        }
      },
    };
  }

  /** 指引目标的世界坐标。`ken` 取**队尾的老肯**（AGENTS §44），`hay` 取草堆的躲藏格。 */
  private guideTargetPoint(target: KitchenGuideTarget): MapPoint | null {
    if (target === 'ken') return this.pairKen?.position ?? null;
    const hay = this.room.hides?.find((item) => item.id === 'hide.hay');
    return hay ? tileCenter(this.room, hay.at[0], hay.at[1]) : null;
  }

  /* ------------------------------------------------------------------ *
   * 警觉满格：被梦域吐出去（短转场后自动送回本次进入点，不再触发对话）
   * ------------------------------------------------------------------ */

  /**
   * 警觉度满格 → 被梦域吐出去（2026-12-28 邮件 uid=286 用户口径）。
   *
   * 不再弹任何对话、不等待点击：黑幕 + 「梦境排斥」短提示压一拍后自动 `reenter()`；
   * 期间 `phase='expelled'` 冻结世界/输入（`restoreControl` 已拦截）。
   * 回来落点是**本次进入该地图时被放下的地方**（`entryAnchor`，如从慈宁宫返回时是 [15,6]），
   * 不是固定 `room.spawn`；警觉清零、怪全部复位、给 2.5s 宽限。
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
    this.actionHidden.value = true;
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
    this.updateExpelHint();
    // 不触发对话、不等玩家输入：短转场结束自动送回本次进入点。
    this.expelReturnTimer?.remove();
    this.expelReturnTimer = this.time.delayedCall(
      this.reduced ? EXPEL_RETURN_REDUCED_MS : EXPEL_RETURN_MS,
      () => {
        this.expelReturnTimer = null;
        this.reenter();
      },
    );
  }

  private updateExpelHint(): void {
    const hint = this.expelHint;
    if (!hint) return;
    const plan = getViewportPlan();
    hint
      .setPosition(plan.designWidth / 2, plan.designHeight / 2)
      .setVisible(true);
  }

  /** 被梦域吐回本次进入点：清警觉、复位怪物、给一段宽限（不弹对话、不等待点击）。 */
  private reenter(): void {
    this.expelReturnTimer?.remove();
    this.expelReturnTimer = null;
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
     * 落点 = **本次进入御膳房时被放下的地方**（邮件 uid=286）：
     * - 首次从寝室进入 → 柴房入口 room.spawn (6,55)；
     * - 从慈宁宫南门洞返回 → 传膳门内侧 [15,6] 朝下；
     * - 战斗返场 → 遇敌点 retryPoint；读档 → 存档落点；预览 spot → spot 落点。
     * 本次进入里走动/传送不覆盖它；暗幕记忆（`explored`）不回退。
     */
    const anchor = this.entryAnchor
      ?? exploreEntryAnchorAtTile(this.room, this.room.spawn.at, this.room.spawn.facing);
    const landing = exploreEntryAnchorTarget(anchor);
    this.player?.moveTo(landing.position, landing.facing, false, 0);
    this.cameras.main.centerOn(landing.position.x, landing.position.y);
    this.player?.display?.setAlpha(1);
    this.headingRad = landing.heading;
    this.phase = 'explore';
    this.actionHidden.value = false;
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

  protected override performAttack(): void {
    this.onAttack();
  }

  /**
   * 草堆偷袭的键盘入口：躲在草堆里时 `worldBusy` 为真（用于拦移动/潜行），
   * 基类 `ExploreScene.attack()` 会因此把 K 键一并拦掉；这里只放行「已在草堆且老肯到位」的剧本背刺。
   * HUD 攻击按钮原本走 `onBackstab() → onAttack()`，两条入口最终都落到 `onAttack()`。
   */
  protected override attack(): void {
    if (this.hidden !== null && this.haystackReady) {
      this.onAttack();
      return;
    }
    super.attack();
  }

  protected override updateActorModules(dt: number): void {
    this.syncDisguiseBody(dt);
    this.syncStealthBadge();
    this.updatePatrols(dt);
    this.updateCones(dt);
    this.updatePair(dt);
  }

  protected override updateWorldModules(deltaMs: number): void {
    this.updateReturnToStove();
    this.updateFollow(deltaMs);
    this.updateFlightPromptApproach();
  }

  protected override hideAttackFeedback(): void {
    this.attackFx?.hide();
    this.chaseHints?.clear();
    this.chaseHintsKey = '';
    this.syncHideMarker();
  }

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
  protected override toggleSneak(): void {
    if (this.hardPaused() || this.worldBusy) return;
    if (this.sneak) {
      this.sneak = false;
      this.sneakOn.value = false;
      this.player.setCrouch(false);
      audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.stepB, { volume: 0.30, rate: 1.05 });
      return;
    }
    if (!canStartSneak(this.room, this.player.position)) {
      audioDirector.action('reject');
      this.hintSneak('贴着墙才能潜行');
      return;
    }
    this.sneak = true;
    this.sneakOn.value = true;
    this.player.setCrouch(true);
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.stepB, { volume: 0.35, rate: 1.15 });
  }

  private hintSneak(text: string): void {
    audioDirector.action('reject');
    this.sneakHint.value = text;
    this.sneakHintUntil = this.time.now + SNEAK_HINT_MS;
  }

  protected override interact(): void {
    if (this.menuModal?.open === true || this.mapOpen) return;
    if (this.exitModal?.open === true || this.timedResponse.isOpen()) return;
    if (this.ended || this.dialogue || this.cardVisible) return;
    // 演出/转场期间世界是冻结的：`restoreControl()` 已经把这些状态算作「压着」，
    // 交互入口也要用同一套闸门，否则串帧/扭曲里还能进藏、开对话。
    if (this.warping || this.strikePlaying || this.encountering || this.doorOpening || this.beatLock) return;
    // 被梦域吐出去：短转场后自动送回本次进入点，期间不接受输入（也不弹对话）。
    if (this.phase === 'expelled') return;
    if (this.hidden) {
      /**
       * 双击兜底：玩家连按两下 E 会「进藏 → 立刻出藏」，
       * 然后 4 秒窗口到点判负，看起来就像按键失灵。给一个 450ms 保护期。
       */
      if (!this.hideSpotRuntime?.canExit(this.time.now)) return;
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
    const runtime = this.hideSpotRuntime;
    const hide = this.room.hides?.find((item) => item.id === id);
    const player = this.player;
    if (!runtime || !hide || !player) return;
    if (!runtime.enter(id, (hideId) => this.room.hides?.find((item) => item.id === hideId))) return;
    this.disguiseBody?.hideNow();
    this.haystackReady = false;
    this.backstabAvailable.value = false;
    this.syncHideMarker();
    this.highlightRing?.setVisible(false);
    this.joystick?.setEnabled(false);
    if (this.phase === 'hide' && hide.kind === 'screen') {
      // 躲进屏风 = 躲过去了，门这时才开（邮件 242）；留半秒让「进去」这一下被看见。
      this.time.delayedCall(this.reduced ? 200 : 500, () => {
        if (this.phase !== 'hide' || this.hidden !== 'hide.screen' || this.doorOpening) return;
        this.openDoorForPair(() => this.beginPairDialogue());
      });
      return;
    }
    if (this.phase === 'haystack' && hide.kind === 'hay' && !this.stoveSuspectStarted) {
      // 灶台幕（v1.7）：玩家先躲好，老肯才开始起疑走过来。
      this.stoveFallback?.remove();
      this.stoveFallback = null;
      this.time.delayedCall(this.reduced ? 200 : 650, () => {
        if (this.phase !== 'haystack' || this.hidden !== 'hide.hay') return;
        this.beginStoveSuspect();
      });
    }
  }

  private exitHide(): void {
    this.haystackReady = false;
    this.hideSpotRuntime?.exit();
    this.joystick?.setEnabled(true);
    this.restoreControl();
  }

  private onBackstab(): void {
    this.onAttack();
  }

  private onAttack(): void {
    if (this.mvvm.modal.top !== null) return;
    if (this.exitModal?.open === true || this.timedResponse.isOpen()) return;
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
      && !this.timedResponse.isOpen('answer')
      && !this.timedResponse.isOpen('flight')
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
    this.follow.reset();
    this.followSuspicionState = FOLLOW_SUSPICION_INITIAL;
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
    this.follow.start(this.buildFollowPlan());
    this.followSuspicionState = FOLLOW_SUSPICION_INITIAL;
    this.flightAttempt = 0;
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
    return buildFollowPlan(this.room);
  }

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
    this.follow.beginWalk(step);
    this.pairMai?.walk([step.at], PAIR_SPEED, () => {
      if (this.ended || this.phase !== 'follow') return;
      // 普通拐点不停：老麦走得比玩家慢（158 vs 250），跟得上。
      if (step.stop === 'none') {
        this.followStep += 1;
        this.advanceFollow();
        return;
      }
      // 应答/门卫/门前：站住，等玩家进 4.5 格再触发（头顶挂「跟上来」）。
      this.follow.markWaiting();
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
    if (!withinFollowTiles(mai.position, player.position, this.room.tileSize, this.followWaitTiles)) {
      marker
        ?.setText('跟上来')
        .setPosition(mai.position.x, mai.position.y - 286)
        .setVisible(true);
      return;
    }
    marker?.setVisible(false);
    // 消费这个停点：同一处不会因为玩家站着不动而反复触发。
    this.follow.consumeStop();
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
    return followWaitTiles(this.followStop);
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
    // 2026-12-14 补修：这里**只**写回 `followSuspicionState`（纯函数的返回值），
    // 不再另外同步一个「suspicion」数字字段——旧缺陷就是两处不同步。
    const previous = this.followSuspicionState.suspicion;
    this.followSuspicionState = nextFollowSuspicion(this.followSuspicionState, {
      player: player.position,
      mai: mai.position,
      tileSize: this.room.tileSize,
      // 他站住等人（应答 / 门卫 / 门前）时一律不涨：那正是这一段设计的「等你」。
      maiWalking: this.followPhase === 'walk',
      dtMs: dt,
    });
    if (this.followSuspicionState.suspicion === previous) return;
    // 满 3（跟着老麦一直跟丢 / 走到他前头）→ 他当场停步回头，进「提前进场」。
    if (followTurnsEarly(this.followSuspicionState.suspicion)) this.triggerFollowEarly();
  }

  private triggerFollowEarly(): void {
    if (this.ended || this.phase !== 'follow' || this.followEarlyTriggered) return;
    this.follow.triggerEarly();
    this.followEarlyTriggered = true;
    // 打断正在走的那段路：把老麦停在当前格。
    this.pairMai?.walk([this.pairMai.position], PAIR_SPEED);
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
    if (this.phase !== 'flight' || !this.flightPromptPending || this.dialogue || this.ended) return;
    const mai = this.pairMai;
    const player = this.player;
    if (!mai || !player) return;
    if (
      !withinFollowTiles(
        mai.position,
        player.position,
        this.room.tileSize,
        FLIGHT_PROMPT_TILES,
      )
    ) {
      return;
    }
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
    this.follow.advanceToNext();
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
    this.timedResponse.open({
      kind: 'answer',
      title: '老麦在等你搭话',
      hint: '三个词都算应声，随便应一声。',
      items: FOLLOW_ANSWER_WORDS.map((word) => ({ id: word, label: word })),
      windowMs: FOLLOW_ANSWER_WINDOW_MS,
      timeLimitLabel: '限时应答',
      onPick: (id) => this.resolveAnswer(beat, id as FollowAnswerWord),
      onTimeout: () => this.resolveAnswer(beat, null),
    });
  }

  private resolveAnswer(beat: FollowBeat, word: FollowAnswerWord | null): void {
    const missed = word === null;
    this.followSuspicionState = applyFollowAnswer(this.followSuspicionState, missed);
    if (!missed) audioDirector.action('interact');
    else audioDirector.action('reject');
    const lines = followAnswerOutcomeLines(beat, word);
    this.startDialogue(lines, () => {
      if (this.ended) return;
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
    this.timedResponse.open({
      kind: 'flight',
      title: '老麦在等你接话',
      hint: '说点什么，别让他起疑。',
      items: [{ id: 'fly', label: '看，飞机！' }],
      windowMs,
      timeLimitLabel: '限时接话',
      onPick: () => this.playFlightWin(),
      onTimeout: () => this.onFlightTimeout(),
    });
  }

  private onFlightTimeout(): void {
    this.flightAttempt += 1;
    if (timedAttemptExhausted(this.flightAttempt)) {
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
    this.follow.reset();
    this.followSuspicionState = FOLLOW_SUSPICION_INITIAL;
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

  protected override startDialogue(
    lines: readonly DialogueLine[],
    onDone?: () => void,
    important = true,
  ): void {
    this.pairWaitText?.setVisible(false);
    super.startDialogue(lines, onDone, onDone !== undefined ? important : important);
    // `this.dialogue` 已经是非空，`restoreControl()` 会按状态收掉摇杆；
    // 不要在这里直接 setEnabled——直接调用会和统一判定打架（2026-11-29 锅盖卡人）。
    this.restoreControl();
    this.attackFx?.hide();
    this.syncHideMarker();
  }

  protected override handleDialogueEvents(events: readonly DialogueEvent[]): void {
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
            // 得手那一拍：画面还在演变化，立绘停在老肯；下一句老麦开口时原地 soft 换脸。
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
        this.recordKitchenHistory(event);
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
        this.finishKitchenDialogue();
      }
    }
  }

  private recordKitchenHistory(event: DialogueEvent & { type: 'line' }): void {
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

  private skipDialogue(): void {
    if (!this.dialogue) return;
    this.cancelAutoAdvance();
    this.finishKitchenDialogue();
  }

  protected override skipOpening(): void {
    if (!this.dialogue) return;
    this.cancelAutoAdvance();
    this.story.reset();
    this.finishKitchenDialogue();
  }

  private finishKitchenDialogue(): void {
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
    this.restoreControl();
  }

  /**
   * 「现在能不能动」的唯一判定。
   *
   * 对话借走控制权之后由这里统一归还；关闭时只要还有任何东西压着（结束卡/演出/转场/
   * 遭遇战/躲藏/地图/菜单/被驱逐），就继续保持禁用。
   */
  private restoreControl(): void {
    if (!this.joystick) return;
    const blocked = this.hardPaused() || this.worldBusy;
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
    this.alertBar?.hide();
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
    this.alertBar?.hide();
    // 结束/失败时把伪装徽章一起收掉，别让倒计时停在屏幕上。
    this.disguiseVisible.value = false;
    this.disguisedFlag.value = false;
    this.stealthDisguisedFlag.value = false;
    this.alertText.value = '';
    this.alertBar?.hide();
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
    this.alertBar?.hide();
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
  /** 菜单存档可用性（与基类同口径 + 御膳房卡片/结局/阶段闸门）。 */
  protected override areaMap(): AreaMapController {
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

  protected override get mapOpen(): boolean {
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
      textureKey: KitchenSceneCore.MAP_PREVIEW_KEY,
      title: `${this.room.title} · 地图`,
      draw: {
        room: this.room,
        tile: KitchenSceneCore.MAP_TILE,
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
      this.hintSneak('地图绘制失败');
      return;
    }
    this.actionHidden.value = true;
    this.joystick?.setEnabled(false);
  }

  protected override closeMap(): void {
    this.areaMapCtl?.close();
  }

  protected override writeSaveSlot(
    slot: SaveSlotId,
    payload: ExploreSaveSlotPayload,
  ): SaveWriteResult {
    // 预览不得写盘：正常入口已由可用性判定拦住，这里再做一层防御。
    if (this.preview) return { ok: false, slot, reason: 'unavailable' };
    const save = createSaveData({
      ...playClock.snapshot(),
      slot,
      module: 'ch01Kitchen',
      objective: payload.objective,
      bgmId: payload.bgmId,
      player: payload.player,
      dorm: { talkedZheng: true, phoneFound: true },
      // 背刺/战斗清掉的巡逻写进 flags（2026-12-11 邮件 255 第 5 条）；
      // 通关后回传膳门态只记 `kitchen.postgame`，不写清怪记录。
      flags: {
        ...(this.postgame ? { [KITCHEN_POSTGAME_FLAG]: true } : {}),
        ...(!this.postgame && this.clearedEnemies.size > 0 ? { 'kitchen.cleared': [...this.clearedEnemies].join(',') } : {}),
      },
      ...(this.postgame ? { checkpoint: KITCHEN_POSTGAME_CHECKPOINT } : {}),
      run: payload.run,
      kitchenRecap: this.recap,
      kitchenExplored: collectKitchenExplored(this.explored),
    });
    return writeSlot(save);
  }

  protected override openExitConfirmModal(callbacks: {
    onTitle: () => void;
    onClose?: () => void;
  }): ModalHandle {
    return openKitchenExitConfirm(this.mvvm, {
      onTitle: callbacks.onTitle,
      onClose: () => callbacks.onClose?.(),
    });
  }

  /** 读档：位置/朝向落点（流程与服务入口一律从 explore 起）。 */
  protected override debugSnapshot(): unknown {
    return this.buildKitchenDebug();
  }

  // ---- KitchenSceneCore 抽象钩子实现（薄包装，保持场景私有方法名/源码断言不变） ----
  protected questCanOpen(): boolean { return this.kitchenCanOpenQuests(); }
  protected questGuidePoint(target: KitchenGuideTarget): MapPoint | null { return this.guideTargetPoint(target); }
  protected pairExitHide(): void { this.exitHide(); }
  protected pairFail(cause: KitchenFailure, checkpoint: KitchenCheckpoint): void { this.fail(cause, checkpoint); }
  protected pairRestoreControl(): void { this.restoreControl(); }
  protected pairRevealAround(col: number, row: number, radius = 2): void { this.revealAround(col, row, radius); }
  protected patrolNpcSeen(at: MapPoint, nearTiles = 2.5): boolean { return this.npcSeen(at, nearTiles); }
  protected patrolInCameraView(at: MapPoint, marginPx = 120): boolean { return this.inCameraView(at, marginPx); }
  protected patrolFailSpotted(spotter: TrackingSpotter): void { this.failSpotted(spotter); }
  protected patrolExpel(): void { this.expel(); }
  protected patrolBeginEncounter(options: any): void { this.beginEncounter(options); }
  protected get patrolScriptedAct(): boolean { return this.isScriptedAct; }
  protected get patrolTrackingAct(): boolean { return this.isTrackingAct; }
  protected nearTarget(): KitchenEnemy | null { return this.findAttackTarget(); }
  protected nearEngagement(enemy: KitchenEnemy): Engagement | null { return this.engagementFor(enemy); }
  protected nearChest(): { readonly def: { readonly id: string }; readonly position: MapPoint } | null { return this.findNearChest(); }
  protected nearGroundDrop(): GroundDrop | null { return this.findNearGroundDrop(); }
  protected debugInteract(id: string): void { this.handleInteractable(id); }
  protected detachCardInput(): void {
    this.input.keyboard?.off('keydown-ENTER', this.onKitchenAdvanceKey, this);
    this.input.keyboard?.off('keydown-SPACE', this.onKitchenAdvanceKey, this);
    this.input.off('pointerdown', this.onKitchenCardPointer, this);
  }
  protected removeAlertsListener(): void {
    this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncAlerts, this);
  }
  protected debugNearChest(): { readonly def: { readonly id: string } } | null { return this.findNearChest(); }
  protected debugNearGroundDrop(): { readonly id: string } | null { return this.findNearGroundDrop(); }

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

  // ------------------------------------------------------------------ 关停 / 调试

  protected override openMapForDebug(): void {
    this.openMap();
  }

  protected override resetMapTransientState(): void {
    this.questMarkers = null;
    this.highlightRing = null;
    this.alertBar = null;
    this.explorePickup = null;
    this.portrait = null;
    this.joystick = null;
    this.keys = null;
    this.warp = null;
    this.warping = false;
    this.dialogue = null;
    this.exitModal = null;
    this.menuModal = null;
    this.historyModal = null;
    this.questPanel = null;
  }
}
