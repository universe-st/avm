import Phaser from 'phaser';
import type { MapPoint, PatrolDef } from '../map/types';
import { CiningEnemyActor } from '../actors/cining-enemy';
import { CiningDisguiseBody } from '../actors/cining-disguise';
import {
  CINING_ROLE_LABELS,
  ciningSpecFor,
  ciningSpecsFrom,
  type CiningEnemySpec,
} from '../map/core/cining-enemy-roles';
import {
  KUNNING_ATTACK_KEY,
  KUNNING_DISGUISE_LABEL,
  KUNNING_EXPOSURE_GRACE_MS,
  KUNNING_RESPAWN_NOTICE,
  kunningBackstabGivesDisguise,
  kunningDisguiseActive,
  kunningDisguiseRemainingMs,
  kunningReveal,
  noKunningDisguise,
  startKunningDisguise,
  tickKunningDisguise,
  type KunningDisguiseState,
  type KunningEnemyKind,
  type KunningReveal,
} from '../map/core/kunning-enemy-rules';
import { KUNNING_STORY_GUARDS, type KunningStoryGuard } from '../map/rooms/ch01-kunning';
import { PatrolUnit } from '../map/core/patrol';
import { CINING_ENEMY_FOOT } from '../map/player-foot';
import {
  ATTACK_RANGE_TILES,
  resolveEngagement,
  stealthCountdownCritical,
  type Engagement,
} from '../map/core/stealth';
import {
  EXPOSURE_POSTURE,
  initialExposure,
  isExposureFull,
  stepExposure,
  type ExposureState,
} from '../map/core/exposure';
import { findAlarmTargets } from '../map/core/alarm';
import {
  angleOf,
  castVisionPolygon,
  facingToRadians,
  hasLineOfSight,
  isAngleInCone,
  tileKey,
} from '../map/core/vision';
import { tileCenter, worldToTile } from '../map/core/room';
import { CH01_KITCHEN_ASSET_KEYS } from '../assets/keys';
import { attackStateFromReason, attackVerbFor, type AttackFeedbackState } from '../ui/attack-target';
import { attackSlotMode, type AttackSlotMode } from '../ui/attack-slot';
import { interactHint } from '../ui/interaction-hint';
import { LAYERS } from '../render/layers';
import { makeSceneText } from '../ui/cinematic';
import { audioDirector } from '../audio/audio-director';
import { ExploreAttackController, exploreStrikeDurationMs } from './explore-attack-controller';
import type { KunningBattleRequest, KunningContext } from './kunning-context';
import {
  clearKunningPatrol,
  tickKunningRespawns,
} from '../app/kunning-state';

const CONE_PATROL = 0xffc96b;
const CONE_SUSPICIOUS = 0xff9d4d;
const CONE_CHASE = 0xff4d4d;
const DISGUISE_BADGE_OFFSET = 300;
const STRIKE_STALE_SLACK_MS = 400;
const BATTLE_HANDOFF_STALE_MS = 1_500;
const RESPAWN_COMMIT_MS = 1_000;

export interface KunningEnemiesOptions {
  readonly onExpel?: () => void;
}

export type KunningEnemyEvent =
  | { readonly type: 'expel' }
  | { readonly type: 'battle'; readonly request: KunningBattleRequest; readonly normal?: Record<string, unknown> };

interface LiveEnemy {
  readonly spec: CiningEnemySpec;
  readonly unit: PatrolUnit;
  readonly actor: CiningEnemyActor;
  mark: Phaser.GameObjects.Text | null;
}

interface StoryGuardRuntime {
  readonly def: KunningStoryGuard;
  readonly actor: CiningEnemyActor;
  readonly position: MapPoint;
  readonly facingRad: number;
  mark: Phaser.GameObjects.Text | null;
}

/**
 * 坤宁宫探索侧敌人总控（12 巡逻 + 2 剧情哨兵）。
 *
 * - 太监·幻影背刺 → 直接得 10 秒太监伪装（不掉落、不进战斗），伪装期间普通巡逻不认破；
 * - 金吾卫背刺 / 正面攻击 / `?` / `!` / 被追上 → 按 `resolveEngagement()` 进普通遭遇战；
 * - 被清除 → `clearKunningPatrol` 写 `cleared` + 30 秒重刷倒计时（`tickKunningRespawns`）；
 * - 蒋妃形态：全部巡逻停步、收枪、垂首让路（不动/不追/不致警觉/不触发战斗）、攻击键隐藏；
 * - 养心殿偏门 2 名剧情哨兵站岗（1-B / 1-C / 6-A 由场景按距离与状态触发）。
 */
export class KunningEnemies {
  private readonly ctx: KunningContext;
  private readonly options: KunningEnemiesOptions;
  private readonly specs: CiningEnemySpec[];
  private readonly specById = new Map<string, CiningEnemySpec>();
  private readonly liveEnemyById = new Map<string, LiveEnemy>();
  private live: LiveEnemy[] = [];
  private roomRef: KunningContext['room'];
  private readonly guards: StoryGuardRuntime[] = [];
  private disguise: KunningDisguiseState = noKunningDisguise();
  private disguiseBody: CiningDisguiseBody | null = null;
  private exposureState: ExposureState = initialExposure();
  private graceMs = 0;
  private posture: number = EXPOSURE_POSTURE.walk;
  private hiddenByScene = false;
  private attackLabelValue: string | null = null;
  private attackStateValue: AttackFeedbackState = 'none';
  private strikeBusy = false;
  private strikeDeadline = 0;
  private strikeResult: (() => void) | null = null;
  private battlePending = false;
  private battlePendingUntil = 0;
  private readonly provoked = new Set<string>();
  private readonly events: KunningEnemyEvent[] = [];
  private readonly coneGraphics: Phaser.GameObjects.Graphics;
  private readonly badge: Phaser.GameObjects.Graphics;
  private readonly badgeText: Phaser.GameObjects.Text;
  private badgeShown = false;
  private badgeDrawnX = Number.NaN;
  private badgeDrawnY = Number.NaN;
  private badgeDrawnAmber = false;
  private readonly attackFx: ExploreAttackController;
  private coneClock = 0;
  private elapsedMs = 0;
  private respawnCommitAt = 0;
  private expelledCount = 0;
  private yieldActive = false;
  private alive = true;

  constructor(ctx: KunningContext, options: KunningEnemiesOptions = {}) {
    this.ctx = ctx;
    this.options = options;
    this.roomRef = ctx.room;
    this.specs = ciningSpecsFrom(ctx.room.patrols ?? []);
    for (const spec of this.specs) this.specById.set(spec.id, spec);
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
      topReserve: () => (this.ctx.safeAreaTop?.() ?? 0) + 258,
    });
    this.rebuildLive();
    this.buildStoryGuards();
  }

  // ------------------------------------------------------------------ 只读
  get disguiseId(): string | null {
    return kunningDisguiseActive(this.disguise) ? this.disguise.enemyId : null;
  }

  get disguiseLabel(): string | null {
    return kunningDisguiseActive(this.disguise) ? KUNNING_DISGUISE_LABEL : null;
  }

  get disguiseKind(): KunningEnemyKind | null {
    return kunningDisguiseActive(this.disguise) ? this.disguise.kind : null;
  }

  get disguiseRemainingMs(): number {
    return kunningDisguiseRemainingMs(this.disguise);
  }

  get disguised(): boolean {
    return kunningDisguiseActive(this.disguise);
  }

  get attackLabel(): string | null {
    return this.attackLabelValue;
  }

  get attackState(): AttackFeedbackState {
    return this.attackStateValue;
  }

  get attackSlot(): AttackSlotMode {
    const jiangfei = this.ctx.state.jiangfeiForm === true;
    if (jiangfei) return 'hidden';
    return attackSlotMode({ backstabDisguise: kunningDisguiseActive(this.disguise) });
  }

  get attackHidden(): boolean {
    return this.ctx.state.jiangfeiForm === true;
  }

  get attackTargetName(): string | null {
    if (!this.canAct()) return null;
    const target = this.resolveTarget();
    return target?.live?.spec.label ?? null;
  }

  get attackTargetPosition(): MapPoint | null {
    if (!this.canAct()) return null;
    return this.resolveTarget()?.live?.unit.position ?? null;
  }

  get busy(): boolean {
    if (this.strikeBusy && this.ctx.now() < this.strikeDeadline) return true;
    if (this.battlePending && this.ctx.now() < this.battlePendingUntil) return true;
    return false;
  }

  get exposure(): number {
    return this.ctx.state.jiangfeiForm === true ? 0 : this.exposureState.value;
  }

  get liveIds(): readonly string[] {
    return this.live.map((entry) => entry.spec.id);
  }

  get underWatch(): boolean {
    if (this.ctx.state.jiangfeiForm === true || kunningDisguiseActive(this.disguise)) return false;
    return this.live.some((entry) => {
      const phase = entry.unit.phase;
      return phase === 'suspicious' || phase === 'chase' || phase === 'search';
    });
  }

  get battlePendingNow(): boolean {
    return this.battlePending;
  }

  hideAttackFeedback(): void {
    this.attackFx.hide();
  }

  setExposureForPreview(value: number): void {
    const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
    this.exposureState = { value: clamped, unseenMs: 0 };
  }

  /** DEV 预览：剩余伪装毫秒（演示临界闪烁）。 */
  setDisguiseRemainingForPreview(ms: number): boolean {
    if (!kunningDisguiseActive(this.disguise)) return false;
    const remain = Math.max(0, Math.min(600_000, Number.isFinite(ms) ? ms : 0));
    if (remain <= 0) {
      this.endDisguise(true);
      return true;
    }
    this.disguise = { enemyId: this.disguise.enemyId, kind: this.disguise.kind, remainingMs: remain };
    return true;
  }

  /** DEV 预览 `forceState(partial)` 后重建场上单位（读 state.cleared 与 current specs）。 */
  resyncFromState(): void {
    if (!this.alive) return;
    this.rebuildLive();
    this.syncYieldState(0);
  }

  setPosture(posture: number): void {
    const value = Number.isFinite(posture) ? posture : EXPOSURE_POSTURE.walk;
    this.posture = Math.max(0, Math.min(2, value));
  }

  setHidden(hidden: boolean): void {
    this.hiddenByScene = hidden === true;
  }

  takeEvents(): KunningEnemyEvent[] {
    if (!this.events.length) return [];
    return this.events.splice(0, this.events.length);
  }

  // ------------------------------------------------------------------ 主循环
  update(dtMs: number): void {
    if (!this.alive) return;
    const dt = Math.max(0, Math.min(200, Number.isFinite(dtMs) ? dtMs : 0));
    this.elapsedMs += dt;
    if (this.ctx.room !== this.roomRef) {
      this.roomRef = this.ctx.room;
      for (const entry of this.live) entry.unit.rebindRoom(this.ctx.room);
    }
    this.syncSharedState();
    this.syncDisguiseVisual(dt);
    this.releaseStaleBattle();
    this.updateBadge();
    this.syncYieldState(dt);

    if (this.strikeBusy) {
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
      this.updateVisibilityOnly(dt);
      return;
    }
    this.tickDisguiseState(dt);
    this.tickRespawns(dt);
    if (this.graceMs > 0) this.graceMs = Math.max(0, this.graceMs - dt);

    const jiangfei = this.ctx.state.jiangfeiForm === true;
    if (jiangfei) {
      // 蒋妃形态：巡逻停步让路，不推进 AI、不致警觉、不抓人。
      this.exposureState = initialExposure();
      this.updateYieldActors(dt);
      this.attackLabelValue = null;
      this.attackStateValue = 'none';
      this.attackFx.hide();
      this.updateGuards(dt);
      this.updateCones(dt);
      return;
    }

    const seen = this.stepPatrols(dt);
    this.stepExposure(dt, seen.seenBy, seen.proximity);
    this.updateAttackLabel();
    this.updateCones(dt);
    this.updateGuards(dt);
  }

  /** 攻击键入口。 */
  attack(): void {
    if (!this.alive || !this.canAct()) return;
    const target = this.resolveTarget();
    const live = target?.live;
    if (!target || !live) return;
    const engagement = target.engagement;
    if (engagement.mode === 'stealth' && kunningBackstabGivesDisguise(live.spec.kind as KunningEnemyKind)) {
      // 背刺太监·幻影：不进战斗、无掉落 → 10 秒太监伪装。
      this.playStrike(live, () => this.finishEunuchBackstab(live));
      return;
    }
    // 主动迎击正在追击自己的怪时，把同批 chase 追击者一起带进战斗与 clearedIds（上限 4，与规则 24 编制一致），
    // 避免只杀当前这 1 只、回探索后其余追兵 2.5s 宽限后继续围堵；非追击巡逻不被无辜拉入。
    const pursuing = this.live
      .filter((entry) => entry.unit.phase === 'chase')
      .sort((a, b) => (a === live ? -1 : b === live ? 1 : 0));
    const combatGroup = (pursuing.length > 0 ? pursuing : [live]).slice(0, 4);
    if (!combatGroup.some((entry) => entry === live)) combatGroup[combatGroup.length - 1] = live;
    const request: KunningBattleRequest = {
      mode: 'normal',
      chasers: combatGroup.length,
      kinds: combatGroup.map((entry) => entry.spec.kind as KunningEnemyKind),
      initiative: engagement.mode === 'stealth' ? 'party' : engagement.initiative,
      chase: engagement.reason === 'chase' || combatGroup.length > 1,
      clearedIds: combatGroup.map((entry) => entry.spec.id),
      point: this.battlePoint(),
    };
    this.playStrike(live, () => this.requestBattle(request));
  }

  /** 「恢复」键：与到点共用 `endDisguise(true)`；幂等。 */
  restoreDisguise(): boolean {
    if (!this.alive || !kunningDisguiseActive(this.disguise)) return false;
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
    if (!this.alive) return false;
    if (this.ctx.state.jiangfeiForm === true) return false;
    this.beginDisguise('preview:eunuch', 'eunuch');
    return true;
  }

  resumeAfterReturn(graceMs = KUNNING_EXPOSURE_GRACE_MS): void {
    this.battlePending = false;
    this.strikeBusy = false;
    this.strikeDeadline = 0;
    this.strikeResult = null;
    this.attackFx.cancel();
    this.graceMs = Math.max(this.graceMs, Math.max(0, graceMs));
    for (const entry of this.live) entry.unit.reset();
    this.syncSharedState();
  }

  resumeAfterExpel(): void {
    this.exposureState = initialExposure();
    this.graceMs = KUNNING_EXPOSURE_GRACE_MS;
    for (const entry of this.live) entry.unit.reset();
  }

  destroy(): void {
    if (!this.alive) return;
    this.alive = false;
    for (const entry of this.live) {
      entry.actor.destroy();
      entry.mark?.destroy();
    }
    this.live = [];
    this.liveEnemyById.clear();
    for (const guard of this.guards) {
      guard.actor.destroy();
      guard.mark?.destroy();
    }
    this.guards.length = 0;
    this.strikeBusy = false;
    this.strikeDeadline = 0;
    this.strikeResult = null;
    this.endDisguise(false);
    this.attackFx.destroy();
    this.coneGraphics.destroy();
    this.badge.destroy();
    this.badgeText.destroy();
  }

  // ------------------------------------------------------------------ 场上构建
  private rebuildLive(): void {
    for (const entry of this.live) {
      entry.actor.destroy();
      entry.mark?.destroy();
    }
    this.live = [];
    this.liveEnemyById.clear();
    for (const spec of this.specs) {
      if (this.ctx.state.cleared.includes(spec.id)) continue;
      this.addLive(spec);
    }
  }

  private addLive(spec: CiningEnemySpec): LiveEnemy {
    const unit = new PatrolUnit(this.ctx.room, spec.def, CINING_ENEMY_FOOT);
    const actor = new CiningEnemyActor(this.ctx.scene, this.ctx.room, spec, unit, {
      reduced: this.ctx.reduced,
    });
    const entry: LiveEnemy = { spec, unit, actor, mark: null };
    this.live.push(entry);
    this.liveEnemyById.set(spec.id, entry);
    return entry;
  }

  private buildStoryGuards(): void {
    const guards = KUNNING_STORY_GUARDS;
    guards.forEach((def, index) => {
      const tile = this.ctx.room.tileSize;
      const position = tileCenter(this.ctx.room, def.at[0], def.at[1]);
      const facingRad = facingToRadians(def.facing);
      const patrolDef: PatrolDef = {
        id: def.id,
        kind: 'guard',
        label: def.label,
        path: [def.at],
        speed: 0,
        pauseMs: 0,
        scanDeg: 0,
        vision: { fovDeg: 80, rangeTiles: 4.5 },
      };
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
      const mark = makeSceneText(this.ctx.scene, position.x, position.y - tile * 2.0, '躬身让路', {
        size: 22,
        color: 0xffe3a3,
        depth: LAYERS.effects + 2,
        originX: 0.5,
        originY: 1,
        stroke: 4,
      }).setVisible(false);
      void index;
      this.guards.push({ def, actor, position, facingRad, mark });
    });
  }

  private syncSharedState(): void {
    const cleared = this.ctx.state.cleared;
    const removed: LiveEnemy[] = [];
    for (const entry of this.live) {
      if (cleared.includes(entry.spec.id)) removed.push(entry);
    }
    if (removed.length) {
      for (const entry of removed) {
        this.live = this.live.filter((candidate) => candidate !== entry);
        this.liveEnemyById.delete(entry.spec.id);
        entry.actor.dissolve(this.ctx.reduced ? 60 : 200);
        entry.mark?.destroy();
        entry.mark = null;
        const actor = entry.actor;
        this.ctx.scene.time.delayedCall(this.ctx.reduced ? 80 : 240, () => {
          if (this.alive) actor.destroy();
        });
      }
      this.updateAttackLabel();
    }
  }

  // ------------------------------------------------------------------ 10 秒伪装
  private beginDisguise(enemyId: string, kind: KunningEnemyKind): void {
    this.disguise = startKunningDisguise(enemyId, kind);
    if (!this.disguiseBody) {
      this.disguiseBody = new CiningDisguiseBody(
        this.ctx.scene,
        kind,
        this.ctx.room.size[1] * this.ctx.room.tileSize,
        null,
      );
    }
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
    if (!kunningDisguiseActive(this.disguise)) return;
    this.disguise = tickKunningDisguise(this.disguise, dt);
    if (kunningDisguiseActive(this.disguise)) return;
    this.endDisguise(true);
  }

  private endDisguise(restoreBody: boolean): void {
    const wasActive = kunningDisguiseActive(this.disguise);
    this.disguise = noKunningDisguise();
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

  private syncDisguiseVisual(dt: number): void {
    if (!kunningDisguiseActive(this.disguise)) return;
    this.disguiseBody?.update(dt, this.ctx.player.position);
  }

  private updateBadge(): void {
    const active = kunningDisguiseActive(this.disguise) && this.alive;
    if (!active) {
      if (this.badgeShown) {
        this.badge.setVisible(false);
        this.badgeText.setVisible(false);
        this.badgeShown = false;
      }
      return;
    }
    if (!this.badgeShown) {
      this.badge.setVisible(true);
      this.badgeText.setVisible(true);
      this.badgeShown = true;
    }
    const x = this.ctx.player.position.x;
    const y = this.ctx.player.position.y - DISGUISE_BADGE_OFFSET;
    const width = 118;
    const height = 50;
    const amber = stealthCountdownCritical(this.disguise.remainingMs);
    if (x !== this.badgeDrawnX || y !== this.badgeDrawnY || amber !== this.badgeDrawnAmber) {
      this.badgeDrawnX = x;
      this.badgeDrawnY = y;
      this.badgeDrawnAmber = amber;
      const rim = amber ? 0xffc35b : 0x35e6ff;
      this.badge.clear();
      this.badge.fillStyle(0x06161c, 0.82);
      this.badge.fillRoundedRect(x - width / 2, y - height / 2, width, height, 10);
      this.badge.lineStyle(2.5, rim, 0.95);
      this.badge.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 10);
    }
    const seconds = Math.max(0, Math.ceil(this.disguise.remainingMs / 1000));
    const label = `太监 ${seconds}s`;
    if (this.badgeText.text !== label) this.badgeText.setText(label);
    this.badgeText.setPosition(x, y + 1);
    this.badgeText.setColor(amber ? '#ffc35b' : '#9ffbff');
  }

  // ------------------------------------------------------------------ 重刷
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
        this.ctx.notify(KUNNING_RESPAWN_NOTICE);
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
    // 使用唯一真值 `tickKunningRespawns`（就地更新 state.cleared / respawnMs）。
    // 直接内联调用避免在纯逻辑里多包一层对象。
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return [...tickKunningRespawns(this.ctx.state, dt).respawned];
  }

  private playRespawnRing(at: MapPoint): void {
    const scene = this.ctx.scene;
    const ring = scene.add.graphics().setDepth(LAYERS.effects);
    ring.lineStyle(4, 0xf0d79a, 0.9);
    ring.strokeCircle(at.x, at.y, 18);
    scene.tweens.add({
      targets: ring,
      alpha: 0,
      duration: this.ctx.reduced ? 120 : 520,
      onComplete: () => ring.destroy(),
    });
  }

  // ------------------------------------------------------------------ 巡逻 AI
  private stepPatrols(dt: number): { seenBy: number; proximity: number } {
    const player = this.ctx.player.position;
    const disguiseOn = kunningDisguiseActive(this.disguise);
    const posture = this.hiddenByScene || disguiseOn ? 0 : this.posture;
    const canSee = posture > 0 && this.graceMs <= 0;
    let seenBy = 0;
    let proximity = 0;
    let caughtBy: LiveEnemy | null = null;

    for (const entry of this.live) {
      const d = Math.hypot(player.x - entry.unit.position.x, player.y - entry.unit.position.y);
      const range = entry.spec.def.vision.rangeTiles * this.ctx.room.tileSize;
      const inCone = d <= range && isAngleInCone(
        angleOf(player.x - entry.unit.position.x, player.y - entry.unit.position.y),
        entry.unit.facingRad,
        entry.spec.def.vision.fovDeg,
      );
      const visible = canSee && inCone && hasLineOfSight(this.ctx.room, entry.unit.position, player);
      entry.unit.update({
        player,
        playerVisible: visible,
        playerPosture: posture,
        dtMs: dt,
      });
      entry.actor.sync();
      entry.actor.setReveal(this.revealFor(entry.unit.position));
      entry.actor.syncAlertBubble(entry.actor.reveal !== 'hidden');
      entry.actor.updateVisibility(dt);
      entry.actor.updateAnimation(dt);
      if (this.yieldActive) entry.mark?.setVisible(false);
      if (visible) {
        seenBy += 1;
        proximity = Math.max(proximity, Math.max(0, Math.min(1, 1 - d / Math.max(1, range))));
      }
      if (entry.unit.phase === 'chase') this.callForHelp(entry);
      if (entry.unit.caught && caughtBy === null) caughtBy = entry;
    }
    if (caughtBy) this.startCatchBattle(caughtBy);
    return { seenBy, proximity };
  }

  private updateVisibilityOnly(dt: number): void {
    for (const entry of this.live) {
      entry.actor.setReveal(this.revealFor(entry.unit.position));
      entry.actor.updateVisibility(dt);
    }
    for (const guard of this.guards) {
      guard.actor.setReveal(this.revealFor(guard.position));
      guard.actor.updateVisibility(dt);
    }
  }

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

  private startCatchBattle(caught: LiveEnemy): void {
    if (this.battlePending || this.strikeBusy) return;
    const chasers = this.live
      .filter((entry) => entry.unit.phase === 'chase')
      .sort((a, b) => (a === caught ? -1 : b === caught ? 1 : 0));
    const ids = chasers.map((entry) => entry.spec.id);
    if (ids.length === 0) ids.push(caught.spec.id);
    const kinds = (chasers.length > 0 ? chasers : [caught]).map((entry) => entry.spec.kind as KunningEnemyKind);
    this.requestBattle({
      mode: 'normal',
      chasers: Math.max(1, chasers.length || 1),
      kinds,
      initiative: 'enemy',
      chase: true,
      clearedIds: ids,
      point: this.battlePoint(),
    });
  }

  private requestBattle(request: KunningBattleRequest): boolean {
    if (this.battlePending) return false;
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

  private releaseStaleBattle(): void {
    if (!this.battlePending) return;
    if (this.ctx.now() < this.battlePendingUntil) return;
    this.battlePending = false;
  }

  private battlePoint(): { x: number; y: number; heading: number } {
    const position = this.ctx.player.position;
    return { x: position.x, y: position.y, heading: facingToRadians(this.ctx.player.facing) };
  }

  private revealFor(position: MapPoint): KunningReveal {
    const tile = worldToTile(this.ctx.room, position);
    const nowVisible = tile !== null && this.ctx.visible.has(tileKey(tile.col, tile.row));
    const distanceTiles = Math.hypot(
      position.x - this.ctx.player.position.x,
      position.y - this.ctx.player.position.y,
    ) / Math.max(1, this.ctx.room.tileSize);
    return kunningReveal({
      inVisibleTile: nowVisible,
      lineOfSight: hasLineOfSight(this.ctx.room, this.ctx.player.position, position),
      distanceTiles,
    });
  }

  // ------------------------------------------------------------------ 曝光 / 驱逐
  private stepExposure(dt: number, seenBy: number, proximity: number): void {
    const posture = this.hiddenByScene || kunningDisguiseActive(this.disguise)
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

  private expel(): void {
    if (this.ctx.isWorldPaused() || this.busy) return;
    this.expelledCount += 1;
    this.exposureState = initialExposure();
    this.graceMs = KUNNING_EXPOSURE_GRACE_MS;
    for (const entry of this.live) entry.unit.reset();
    this.events.push({ type: 'expel' });
    this.options.onExpel?.();
  }

  // ------------------------------------------------------------------ 攻击 / 背刺
  private canAct(): boolean {
    if (!this.alive || this.busy || this.ctx.isWorldPaused()) return false;
    if (this.ctx.state.jiangfeiForm === true) return false;
    if (kunningDisguiseActive(this.disguise)) return false;
    if (this.strikeBusy) return false;
    return true;
  }

  private findLiveTarget(): LiveEnemy | null {
    const player = this.ctx.player.position;
    const limit = ATTACK_RANGE_TILES * this.ctx.room.tileSize;
    let best: LiveEnemy | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const entry of this.live) {
      const d = Math.hypot(entry.unit.position.x - player.x, entry.unit.position.y - player.y);
      if (d > limit || d >= bestDistance) continue;
      if (!this.ctx.player.position) continue;
      if (entry.actor.reveal === 'hidden') continue;
      best = entry;
      bestDistance = d;
    }
    return best;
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

  private resolveTarget(): { live: LiveEnemy; engagement: Engagement } | null {
    if (this.ctx.state.jiangfeiForm === true) return null;
    const live = this.findLiveTarget();
    if (!live) return null;
    return { live, engagement: this.engagementFor(live) };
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
      : interactHint(attackVerbFor(state), KUNNING_ATTACK_KEY);
    this.attackFx.sync(target.live.spec.label, state, target.live.unit.position);
  }

  private playStrike(live: LiveEnemy, onComplete: () => void): void {
    const targetPosition = live.unit.position;
    const player = this.ctx.player;
    this.strikeBusy = true;
    this.strikeDeadline = this.ctx.now() + exploreStrikeDurationMs(this.ctx.reduced) + STRIKE_STALE_SLACK_MS;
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
      targetActor: live.actor,
      volume: 0.85,
      onComplete: () => {
        if (!this.alive) return;
        this.finishStrikeResult();
      },
    });
  }

  private finishStrikeResult(): void {
    this.strikeBusy = false;
    this.strikeDeadline = 0;
    const finish = this.strikeResult;
    this.strikeResult = null;
    finish?.();
  }

  /** 背刺太监·幻影得手：摘怪 → 写 cleared（30 秒重刷）→ 10 秒太监伪装。无掉落无经验。 */
  private finishEunuchBackstab(live: LiveEnemy): void {
    this.removeLive(live);
    clearKunningPatrol(this.ctx.state, live.spec.id);
    this.beginDisguise(live.spec.id, 'eunuch');
    this.ctx.changed();
    this.updateAttackLabel();
  }

  private removeLive(live: LiveEnemy): void {
    this.live = this.live.filter((entry) => entry !== live);
    this.liveEnemyById.delete(live.spec.id);
    live.actor.dissolve(this.ctx.reduced ? 60 : 180);
    live.mark?.destroy();
    live.mark = null;
    const actor = live.actor;
    this.ctx.scene.time.delayedCall(this.ctx.reduced ? 80 : 240, () => {
      if (this.alive) actor.destroy();
    });
  }

  // ------------------------------------------------------------------ 蒋妃让路
  private syncYieldState(dt: number): void {
    const next = this.ctx.state.jiangfeiForm === true;
    if (next === this.yieldActive) return;
    this.yieldActive = next;
    if (next) {
      // 进入蒋妃形态：清警觉/追击，所有人原地停步躬身。
      for (const entry of this.live) entry.unit.reset();
      this.exposureState = initialExposure();
      this.graceMs = 0;
      this.attackLabelValue = null;
      this.attackStateValue = 'none';
      this.attackFx.cancel();
      this.attackFx.hide();
      if (this.disguised) this.endDisguise(false);
      this.ctx.player.display?.setVisible(false);
      this.ctx.notify('巡逻的幻影与金吾卫纷纷停步垂首，让开了路。');
      this.ensureMarks(true, dt);
    } else {
      for (const entry of this.live) {
        entry.mark?.setVisible(false);
      }
      for (const guard of this.guards) guard.mark?.setVisible(false);
    }
  }

  private updateYieldActors(dt: number): void {
    for (const entry of this.live) {
      entry.actor.sync();
      entry.actor.setReveal(this.revealFor(entry.unit.position));
      entry.actor.syncAlertBubble(false);
      entry.actor.updateVisibility(dt);
      entry.actor.updateAnimation(0);
      this.positionMark(entry, '停步让路');
    }
  }

  private ensureMarks(show: boolean, _dt: number): void {
    for (const entry of this.live) {
      if (!show) {
        entry.mark?.setVisible(false);
        continue;
      }
      if (!entry.mark) {
        entry.mark = makeSceneText(
          this.ctx.scene,
          entry.unit.position.x,
          entry.unit.position.y - this.ctx.room.tileSize * 1.9,
          '停步让路',
          {
            size: 22,
            color: 0xffe3a3,
            depth: LAYERS.effects + 2,
            originX: 0.5,
            originY: 1,
            stroke: 4,
          },
        );
      }
      entry.mark.setVisible(true);
      this.positionMark(entry, '停步让路');
    }
    for (const guard of this.guards) {
      if (show && !guard.mark) {
        guard.mark = makeSceneText(
          this.ctx.scene,
          guard.position.x,
          guard.position.y - this.ctx.room.tileSize * 1.9,
          '躬身让路',
          {
            size: 22,
            color: 0xffe3a3,
            depth: LAYERS.effects + 2,
            originX: 0.5,
            originY: 1,
            stroke: 4,
          },
        );
      }
      guard.mark?.setVisible(show);
      if (show && guard.mark) {
        guard.mark.setPosition(guard.position.x, guard.position.y - this.ctx.room.tileSize * 1.9);
      }
    }
  }

  private positionMark(entry: LiveEnemy, text: string): void {
    if (!entry.mark) {
      entry.mark = makeSceneText(
        this.ctx.scene,
        entry.unit.position.x,
        entry.unit.position.y - this.ctx.room.tileSize * 1.9,
        text,
        {
          size: 22,
          color: 0xffe3a3,
          depth: LAYERS.effects + 2,
          originX: 0.5,
          originY: 1,
          stroke: 4,
        },
      );
    }
    entry.mark
      .setVisible(true)
      .setPosition(entry.unit.position.x, entry.unit.position.y - this.ctx.room.tileSize * 1.9);
  }

  // ------------------------------------------------------------------ 剧情哨兵
  private updateGuards(dt: number): void {
    const jiangfei = this.ctx.state.jiangfeiForm === true;
    for (const guard of this.guards) {
      guard.actor.setReveal(this.revealFor(guard.position));
      guard.actor.sync();
      guard.actor.updateVisibility(dt);
      guard.actor.updateAnimation(dt);
      if (guard.mark) {
        guard.mark.setVisible(jiangfei);
        if (jiangfei) {
          guard.mark.setPosition(guard.position.x, guard.position.y - this.ctx.room.tileSize * 1.9);
        }
      }
    }
  }

  private updateCones(dt: number): void {
    this.coneClock += dt;
    if (this.coneClock < 100) return;
    this.coneClock = 0;
    const graphics = this.coneGraphics;
    graphics.clear();
    let drawn = false;
    if (this.ctx.state.jiangfeiForm !== true && !kunningDisguiseActive(this.disguise)) {
      for (const entry of this.live) {
        if (entry.actor.reveal !== 'full') continue;
        const phase = entry.unit.phase;
        const color = phase === 'chase' ? CONE_CHASE
          : phase === 'suspicious' ? CONE_SUSPICIOUS : CONE_PATROL;
        const alpha = phase === 'chase' ? 0.2 : phase === 'suspicious' ? 0.14 : 0.09;
        const edge = phase === 'chase' ? 0.6 : phase === 'suspicious' ? 0.46 : 0.32;
        this.drawCone(
          graphics,
          entry.unit.position,
          entry.unit.facingRad,
          entry.spec.def.vision.fovDeg,
          entry.spec.def.vision.rangeTiles * this.ctx.room.tileSize,
          color,
          alpha,
          edge,
        );
        drawn = true;
      }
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
    const cone = castVisionPolygon(this.ctx.room, origin, facingRad, { fovDeg, range, rays: 40 });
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

  // ------------------------------------------------------------------ 调试
  debug(): unknown {
    const cleared = this.ctx.state.cleared;
    const respawnMs = this.ctx.state.respawnMs;
    const liveEntries = this.live.map((entry) => ({
      id: entry.spec.id,
      kind: entry.spec.kind,
      label: entry.spec.label,
      phase: entry.unit.phase,
      alert: Number(entry.unit.alert.toFixed(3)),
      facing: Math.round(entry.unit.facingRad * 1000) / 1000,
      position: { x: Math.round(entry.unit.position.x), y: Math.round(entry.unit.position.y) },
      reveal: entry.actor.reveal,
      cleared: false,
      respawnMs: -1,
      yielding: this.yieldActive,
    }));
    const clearedEntries = cleared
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
          position: spec ? tileCenter(this.ctx.room, spec.def.path[0]?.[0] ?? 0, spec.def.path[0]?.[1] ?? 0) : { x: 0, y: 0 },
          reveal: 'hidden',
          cleared: true,
          respawnMs: Math.round(respawnMs[id] ?? 0),
          yielding: false,
        };
      });
    return {
      exposure: Math.round(this.exposure),
      exposureRaw: Math.round(this.exposureState.value),
      graceMs: Math.round(this.graceMs),
      busy: this.busy,
      disguiseId: this.disguiseId,
      disguiseLabel: this.disguiseLabel,
      disguiseKind: this.disguiseKind,
      disguiseActive: kunningDisguiseActive(this.disguise),
      disguiseRemainingMs: Math.round(this.disguiseRemainingMs),
      attackLabel: this.attackLabel,
      attackState: this.attackState,
      attackSlot: this.attackSlot,
      attackHidden: this.attackHidden,
      attackFx: this.attackFx.snapshot,
      jiangfeiYield: this.yieldActive,
      jiangfeiForm: this.ctx.state.jiangfeiForm === true,
      expelled: this.expelledCount,
      cleared: [...cleared],
      respawnMs: { ...respawnMs },
      enemies: [...liveEntries, ...clearedEntries],
      guards: this.guards.map((guard) => ({
        id: guard.def.id,
        kind: guard.def.kind,
        label: guard.def.label,
        position: guard.position,
        yielding: this.yieldActive,
      })),
    };
  }
}
