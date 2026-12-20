import Phaser from 'phaser';
import type { PlayerActor } from '../actors/player-actor';
import { CH01_KITCHEN_ASSET_KEYS, CH01_Q_BACKSTAB } from '../assets/keys';
import { audioDirector } from '../audio/audio-director';
import { frameIndexAt } from '../battle/core/frame-sequence';
import type { MapPoint } from '../map/types';
import { LAYERS } from '../render/layers';
import { AVM_THEME } from '../theme/theme';
import { rgbaColor } from '../theme/avm-tokens';
import {
  attackTargetHint,
  attackToneAlpha,
  attackToneColor,
  type AttackFeedbackState,
} from '../ui/attack-target';
import { makeSceneText } from '../ui/cinematic';
import { impactRing, sparkBurst } from '../ui/fx-kit';
import {
  EXPLORE_ATTACK_DASH_MS,
  EXPLORE_ATTACK_HIT_COLOR,
  EXPLORE_ATTACK_RING_HEIGHT,
  EXPLORE_ATTACK_RING_WIDTH,
  EXPLORE_ATTACK_STRIP_MS,
  exploreAttackBadgeLayout,
  exploreAttackRingPose,
  exploreAttackSwitchMotion,
  planExploreStrike,
  type ExploreStrikePlan,
} from './explore-attack-plan';

export * from './explore-attack-plan';

/**
 * 探索层「攻击反馈 / 演出」的唯一真值（2026-12-20 邮件 260-A）。
 *
 * 用户原话：「先回答我一下，为啥会出现御膳房偷袭有动画但是慈宁宫偷袭无动画的情况，
 * 两个场景间代码和逻辑没有复用吗？并且慈宁宫接近怪的时候，也没有跟在御膳房一样怪脚下
 * 出现提示。难道就没抽公共逻辑，一个场景一个实现？这样不太好吧。」
 * 「那就这么修吧，确保别的地方没这个问题，该交给公共的逻辑交给公共。」
 *
 * 这里只收**表现层**，不碰任何玩法判定：
 * - 锁定反馈（`sync()` / `hide()`）：目标脚底椭圆环（尺寸/颜色/透明度/可偷袭呼吸与
 *   减弱动效静态）、环下沿锁定角标、头顶 `◆ 目标名 · 状态` 徽标，以及相机边缘收拢与
 *   顶部页眉避让。**状态词与颜色仍只来自 `src/ui/attack-target.ts`**（它再由
 *   `resolveEngagement()` 的 reason 驱动），所以反馈与结算依旧同源，控制器不重新判定。
 * - 出招时间线（`play()`）：玩家到目标的冲刺（`reduced` 下 0ms）、朝向/镜像、临时串帧
 *   `PlayerActor.setStrikeOverride()` + 逐帧 `showStrikeFrame(CH01_Q_BACKSTAB)`、
 *   命中帧（`hitFrame`）目标红闪 + 相机白闪 + 斜斩 + 冲击环 + 火花、收势复位。
 *   背刺音效也只在这里起播一次（`CH01_KITCHEN_ASSET_KEYS.audio.backstab`）。
 *
 * 使用约束（护栏 `test/explore-attack-shared.test.ts`）：
 * - 御膳房 `ch01-kitchen-scene.ts` 与慈宁宫 `world/cining-enemies.ts` 都只通过本控制器
 *   驱动上述表现，不得再各自建脚环/徽标/斩击/帧条时间线；
 * - 场景/模块只保留各自的「目标选择 + 结算分支」（背袭变身/进战斗/映影散场、掉钥匙/战利品…）；
 * - 新增探索场景必须复用本控制器。
 *
 * 屏幕坐标口径：徽标收拢只读当前相机 `cameras.main.worldView` 与安全区（`topReserve()`），
 * 不读 `window.innerWidth`；世界布局仍是 720 设计宽。
 */

/** 目标受击红闪的最小接口：`KitchenEnemy` / `CiningEnemyActor` 都满足。 */
export interface ExploreAttackTargetActor {
  flash(color: number, ms: number): void;
}

export interface ExploreAttackControllerOptions {
  /** 系统减弱动效（每帧读取，与场景的 `reduced` 口径一致）。 */
  readonly reduced: () => boolean;
  /**
   * 徽标顶部避让距离（相对相机 `worldView.top` 的设计 px，含安全区）：
   * 御膳房传 `safeAreaInsets.top + ALERT_PLATE_TOP + ALERT_PLATE_HEIGHT + 22`（现状逐字保持）。
   */
  readonly topReserve: () => number;
  /** 背刺音效音量；御膳房现状 0.9（慈宁宫旧值 0.85 可覆写，但调用点只在这里一处）。 */
  readonly sfxVolume?: number;
}

export interface ExploreAttackRequest {
  readonly player: PlayerActor;
  /** 出招起点（玩家脚底，世界设计像素）。 */
  readonly from: MapPoint;
  /** 目标位置（命中反馈的中心）。 */
  readonly target: MapPoint;
  readonly tileSize: number;
  /** 命中时红闪的目标演员；省略 = 只播通用命中特效。 */
  readonly targetActor?: ExploreAttackTargetActor | null;
  /**
   * 命中帧（红闪/斜斩/冲击环/火花之后）回调：例如背刺 stealth 才播的「崩解」，
   * 或场景自己的一次性处理。不参与通用命中反馈。
   */
  readonly onHit?: (target: MapPoint) => void;
  /** 收势回调：**在 `setStrikeOverride(false)` 之后**调用；只由自然播完触发。 */
  readonly onComplete: () => void;
  /** 速度倍率（默认 1）：冲刺、帧条、淡出一起缩放。 */
  readonly speed?: number;
  /** 本次背刺音效音量；省略用控制器选项（默认 0.9）。 */
  readonly volume?: number;
}

const DEFAULT_SFX_VOLUME = 0.9;

interface StrikeSession {
  readonly request: ExploreAttackRequest;
  readonly player: PlayerActor;
  readonly plan: ExploreStrikePlan;
  readonly reduced: boolean;
  readonly speed: number;
  hit: boolean;
  /** 最近一次写进 `showStrikeFrame()` 的帧号（验收/调试只读，-1 = 还没播到帧条）。 */
  frame: number;
}

/**
 * 探索攻击反馈 / 演出控制器。
 *
 * 一个场景（或场景的敌人模块）只建一个实例；`sync()` 每帧喂「当前锁定谁、什么状态、
 * 在哪」，`play()` 发起一次出招，`hide()`/`destroy()` 收掉所有表现。
 */
export class ExploreAttackController {
  private readonly scene: Phaser.Scene;
  private readonly options: ExploreAttackControllerOptions;
  private badgeText: Phaser.GameObjects.Text | null = null;
  private lock: Phaser.GameObjects.Graphics | null = null;
  private ring: Phaser.GameObjects.Ellipse | null = null;
  /** 当前徽标签名（名字 + 状态），只在切换目标/状态时播一次短促放大。 */
  private badgeKey = '';
  private badgeTween: Phaser.Tweens.Tween | null = null;
  private ringTween: Phaser.Tweens.Tween | null = null;
  private strike: StrikeSession | null = null;
  private strikeTween: Phaser.Tweens.Tween | null = null;
  private strikeTimer: Phaser.Time.TimerEvent | null = null;
  private destroyed = false;
  private readonly onSceneShutdown: () => void;

  constructor(scene: Phaser.Scene, options: ExploreAttackControllerOptions) {
    this.scene = scene;
    this.options = options;
    this.lock = scene.add.graphics().setDepth(LAYERS.effects).setVisible(false);
    this.ring = scene.add
      .ellipse(0, 0, EXPLORE_ATTACK_RING_WIDTH, EXPLORE_ATTACK_RING_HEIGHT, 0x000000, 0)
      .setStrokeStyle(2, attackToneColor('attack'), attackToneAlpha('attack'))
      .setDepth(LAYERS.markers + 9)
      .setVisible(false);
    this.badgeText = makeSceneText(scene, 0, 0, '', {
      size: 20,
      color: attackToneColor('backstab'),
      depth: LAYERS.effects + 1,
      stroke: 5,
    })
      .setOrigin(0, 0.5)
      .setVisible(false);
    // 场景停用/销毁时无论演出走到哪一步都复位玩家串帧（不留「永远停在出招帧」）。
    this.onSceneShutdown = () => this.cancel();
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onSceneShutdown);
  }

  /** 出招时间线是否在播（含冲刺、帧条、缺帧条时的短等待）。 */
  get playing(): boolean {
    return this.strike !== null;
  }

  /** 只读快照（验收/调试，不参与任何判定）。 */
  get snapshot(): {
    readonly badgeText: string;
    readonly badgeVisible: boolean;
    readonly badgeScale: number | null;
    readonly ringVisible: boolean;
    readonly ringAlpha: number | null;
    readonly lockVisible: boolean;
    readonly strikePlaying: boolean;
    readonly strikeFrame: number;
  } {
    return {
      badgeText: this.badgeText?.visible === true ? this.badgeText.text : '',
      badgeVisible: this.badgeText?.visible === true,
      badgeScale: this.badgeText?.scaleX ?? null,
      ringVisible: this.ring?.visible === true,
      ringAlpha: this.ring?.alpha ?? null,
      lockVisible: this.lock?.visible === true,
      strikePlaying: this.strike !== null,
      strikeFrame: this.strike?.frame ?? -1,
    };
  }

  /**
   * 同步（或收掉）锁定反馈：`name === null` / `state === 'none'` / 无锚点 = `hide()`。
   *
   * 只在状态或目标切换时重建描边/重绘角标/播一次切换动效，逐帧只更新位置与显隐。
   */
  sync(name: string | null, state: AttackFeedbackState, anchor: MapPoint | null): void {
    if (this.destroyed) return;
    const text = this.badgeText;
    const ring = this.ring;
    if (!name || state === 'none' || !anchor || !text || !ring) {
      this.hide();
      return;
    }
    const label = attackTargetHint(name, state);
    const key = `${name}|${state}`;
    const changed = key !== this.badgeKey;

    if (text.text !== label) text.setText(label);
    const view = this.scene.cameras.main.worldView;
    const layout = exploreAttackBadgeLayout(
      anchor,
      text.width,
      { left: view.left, right: view.right, top: view.top },
      this.options.topReserve(),
    );
    text
      .setOrigin(layout.originX, 0.5)
      .setColor(rgbaColor(attackToneColor(state), 1))
      .setPosition(layout.x, layout.y)
      .setVisible(true);

    const pose = exploreAttackRingPose(anchor);
    const lock = this.lock;
    if (lock) {
      lock.setPosition(pose.lockX, pose.lockY).setVisible(true);
      if (changed) {
        const color = attackToneColor(state);
        lock.clear().fillStyle(AVM_THEME.colors.background, 0.95).fillCircle(0, 0, 23);
        lock.fillStyle(color).fillCircle(0, 0, 6).lineStyle(4, color);
        for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
          lock.beginPath().moveTo(dx * 5, dy * 14).lineTo(dx * 14, dy * 14)
            .lineTo(dx * 14, dy * 5).strokePath();
        }
      }
    }
    ring.setPosition(pose.ringX, pose.ringY).setVisible(true);
    if (changed) {
      // `setStrokeStyle` 会重建描边几何，只在状态/目标切换时调，不逐帧调。
      ring.setStrokeStyle(2, attackToneColor(state), attackToneAlpha(state));
    }

    if (changed) this.playSwitch(state);
    this.badgeKey = key;
  }

  /** 收掉头顶徽标、锁定角标与脚底环：对话/卡面/转场/结束/失去目标时都走这里。 */
  hide(): void {
    this.badgeTween?.stop();
    this.ringTween?.stop();
    this.badgeTween = null;
    this.ringTween = null;
    this.badgeText?.setVisible(false).setScale(1);
    this.lock?.setVisible(false);
    this.ring?.setVisible(false).setAlpha(1);
    this.badgeKey = '';
  }

  /** 目标/状态切换的一次性反馈：徽标短促放大；可偷袭时脚底环呼吸。 */
  private playSwitch(state: AttackFeedbackState): void {
    const text = this.badgeText;
    const ring = this.ring;
    this.badgeTween?.stop();
    this.ringTween?.stop();
    this.badgeTween = null;
    this.ringTween = null;
    text?.setScale(1);
    ring?.setAlpha(1);
    if (!text) return;
    const motion = exploreAttackSwitchMotion(this.options.reduced(), state);
    // 减弱动效：只换色/换字，不放大、不呼吸、不建 tween。
    if (motion.badgeScaleMs <= 0) return;
    text.setScale(motion.badgeScaleFrom);
    this.badgeTween = this.scene.tweens.add({
      targets: text,
      scale: 1,
      duration: motion.badgeScaleMs,
      ease: 'Quad.easeOut',
    });
    if (ring && motion.ringPulse) {
      ring.setAlpha(0.55);
      this.ringTween = this.scene.tweens.add({
        targets: ring,
        alpha: { from: 0.55, to: 1 },
        duration: motion.ringPulseMs,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  /**
   * 发起一次出招演出（冲刺 → 逐帧刺击 → 命中反馈 → 收势）。
   *
   * 同一时刻只播一段：重复调用会先取消上一段（不触发其 `onComplete`）。
   * 无论自然播完、缺帧条兜底、场景 SHUTDOWN 还是 `destroy()`，
   * 玩家串帧都会复位（`setStrikeOverride(false)`）；只有自然播完才调用 `onComplete`。
   */
  play(request: ExploreAttackRequest): void {
    if (this.destroyed) return;
    this.cancel();
    const scene = this.scene;
    const player = request.player;
    const reduced = this.options.reduced();
    const speed = Number.isFinite(request.speed) && (request.speed ?? 0) > 0 ? (request.speed as number) : 1;
    const plan = planExploreStrike(request.from, request.target, request.tileSize, player.facing);
    const session: StrikeSession = { request, player, plan, reduced, speed, hit: false, frame: -1 };
    this.strike = session;
    player.moveTo(plan.from, plan.facing, false, 0);
    // 刺击音在冲刺起点起播：前 0.25s 是破风、约 0.3s 是刺入+金属泛音，正好压在命中帧上
    // （这条素材是 2026-11-29 重做的「可闻版」，峰值 −4.9 dBFS）。
    audioDirector.playSfxAt(CH01_KITCHEN_ASSET_KEYS.audio.backstab, {
      volume: request.volume ?? this.options.sfxVolume ?? DEFAULT_SFX_VOLUME,
    });

    const land = (): void => {
      if (this.strike !== session || this.destroyed) return;
      const hasStrip = scene.textures.exists(CH01_Q_BACKSTAB.key);
      if (!hasStrip) {
        // 素材还没生成时也不能断玩法：命中特效 + 短等待 + 结算。
        this.strikeHit(session);
        this.strikeTimer = scene.time.delayedCall(reduced ? 80 : 260, () => {
          this.strikeTimer = null;
          if (this.strike === session) this.finishStrike(true);
        });
        return;
      }
      player.setStrikeOverride(true);
      const total = EXPLORE_ATTACK_STRIP_MS;
      const clock = { t: 0 };
      this.strikeTween = scene.tweens.add({
        targets: clock,
        t: total,
        duration: total / speed,
        ease: 'Linear',
        onUpdate: () => {
          if (this.strike !== session || this.destroyed) return;
          const frame = frameIndexAt(clock.t, CH01_Q_BACKSTAB.frameCount, CH01_Q_BACKSTAB.frameMs);
          if (session.frame === frame) return;
          session.frame = frame;
          player.showStrikeFrame(CH01_Q_BACKSTAB.key, frame, plan.mirrored);
          if (!session.hit && frame >= CH01_Q_BACKSTAB.hitFrame) {
            session.hit = true;
            this.strikeHit(session);
          }
        },
        onComplete: () => {
          if (this.strike === session) this.finishStrike(true);
        },
      });
    };

    const dashMs = reduced ? 0 : EXPLORE_ATTACK_DASH_MS / speed;
    if (dashMs <= 0) {
      player.moveTo(plan.strike, plan.facing, false, 0);
      land();
      return;
    }
    const clock = { t: 0 };
    this.strikeTween = scene.tweens.add({
      targets: clock,
      t: 1,
      duration: dashMs,
      ease: 'Quad.easeOut',
      onUpdate: () => {
        if (this.strike !== session || this.destroyed) return;
        player.moveTo(
          {
            x: Phaser.Math.Linear(plan.from.x, plan.strike.x, clock.t),
            y: Phaser.Math.Linear(plan.from.y, plan.strike.y, clock.t),
          },
          plan.facing,
          true,
          16,
        );
      },
      onComplete: () => {
        if (this.strike !== session || this.destroyed) return;
        player.moveTo(plan.strike, plan.facing, false, 0);
        land();
      },
    });
  }

  /** 命中帧：目标红闪 + 相机白闪 + 斜斩 + 冲击环 + 火花（御膳房 A08 既有全套）。 */
  private strikeHit(session: StrikeSession): void {
    const request = session.request;
    const at = session.plan.target;
    const reduced = session.reduced;
    // 击中怪物时，怪物身上红色闪过。
    request.targetActor?.flash(EXPLORE_ATTACK_HIT_COLOR, reduced ? 60 : 90);
    this.scene.cameras.main.flash(reduced ? 40 : 70, 255, 244, 220);
    const slash = this.scene.add.graphics().setDepth(LAYERS.effects + 3);
    slash.lineStyle(reduced ? 8 : 11, 0xffffff, 0.95);
    slash.beginPath();
    slash.moveTo(at.x - 96, at.y - 156);
    slash.lineTo(at.x + 64, at.y - 42);
    slash.strokePath();
    impactRing(this.scene, at.x, at.y - 96, {
      color: 0xfff3d6,
      radius: 74,
      ms: 260,
      reduced,
      depth: LAYERS.effects + 2,
    });
    sparkBurst(this.scene, at.x, at.y - 96, {
      color: 0xeafff6,
      count: 16,
      seed: 7,
      reduced,
      depth: LAYERS.effects + 4,
    });
    this.scene.tweens.add({
      targets: slash,
      alpha: 0,
      duration: reduced ? 120 : 260,
      onComplete: () => slash.destroy(),
    });
    request.onHit?.(at);
  }

  private finishStrike(runComplete: boolean): void {
    const session = this.strike;
    if (!session) return;
    this.strike = null;
    this.strikeTween?.stop();
    this.strikeTween = null;
    this.strikeTimer?.remove(false);
    this.strikeTimer = null;
    try {
      // 收势复位：任何分支都先放开串帧，再交给场景做结算分支。
      session.player.setStrikeOverride(false);
    } catch {
      // 演员已随场景销毁时忽略（复位只影响表现层）。
    }
    if (runComplete && !this.destroyed) session.request.onComplete();
  }

  /** 中止当前出招（不触发 `onComplete`）并复位玩家串帧。 */
  cancel(): void {
    this.finishStrike(false);
  }

  /** 销毁控制器：停掉所有缓动/定时器、复位玩家、销毁三件世界层对象。 */
  destroy(): void {
    if (this.destroyed) return;
    this.cancel();
    this.destroyed = true;
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.onSceneShutdown);
    this.badgeTween?.stop();
    this.ringTween?.stop();
    this.badgeTween = null;
    this.ringTween = null;
    this.badgeText?.destroy();
    this.lock?.destroy();
    this.ring?.destroy();
    this.badgeText = null;
    this.lock = null;
    this.ring = null;
    this.badgeKey = '';
  }
}
