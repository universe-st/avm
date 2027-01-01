import Phaser from 'phaser';
import type { Facing8 } from '../battle/types';
import { frameIndexAt } from '../battle/core/frame-sequence';
import { LAYERS, characterDepth, setDepthIfChanged } from '../render/layers';
import { addContactShadow, addSoftGlow } from '../ui/fx-kit';
import { MOTION_TOKENS } from '../theme/avm-tokens';
import { GOLD } from '../ui/cinematic';

/**
 * 战斗角色表现层（玩家 / 怪物共用）。
 *
 * 只负责：贴图、镜像、朝向、待机呼吸、攻击帧序列、受击闪白、倒地/消散。
 * 不负责判定、不读战斗数据；场景把「现在该做哪个动作」传进来。
 *
 * 基准约定与地图角色一致：160×400 画布、人物高 371、底边 394，
 * 所以 `setOrigin(0.5, 0.985)` 之后脚底正好落在传入的 feet 坐标上。
 *
 * 脚下的两层光影（2026-12-12「全面美化」WP3）：
 * - **接触阴影** `addContactShadow`：软边暗斑，中心留一点实心核心，让角色「踩」在地上
 *   （旧版是硬边 `Ellipse`，在像素美术上像贴了个圆片）。
 * - **当前行动者柔光池** `addSoftGlow`：**不是环**——硬边圈会变成第四种地面圈，
 *   战场守则只允许选目标黄 / 绿 / 红圈。柔光池默认隐藏，场景在 `setActive(true)` 时点亮。
 */

export interface BattleStrikeStrip {
  readonly key: string;
  readonly frameCount: number;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly frameMs: number;
  readonly hitFrame: number;
  /** 命中后冻结帧时钟的毫秒数（打击感）；0 = 不冻结。 */
  readonly hitFreezeMs?: number;
  /** 帧内内容中心 x / 帧宽；宽帧（突刺）要设，否则脚底中心会横跳。省略 0.5。 */
  readonly originX?: number;
  /**
   * 相对角色站姿基准的额外显示倍率（默认 1）。
   * AI 序列把大动作+特效塞进 340×400 帧时整段会缩小，首帧站立高低于 371；
   * 用 scale 把出招帧的站立高拉回与站姿一致（baseScale × scale），收势后恢复 baseScale。
   */
  readonly scale?: number;
}

export interface BattleActorArt {
  readonly idleKey: string;
  readonly guardKey?: string;
  readonly attack?: BattleStrikeStrip;
  /** 怪物每个技能一条左向帧动画，右键位由 playStrike 的 flip 参数镜像。 */
  readonly attacks?: Readonly<Record<string, BattleStrikeStrip>>;
  readonly dirKeys?: Readonly<Record<Facing8, string>>;
  readonly facing?: Facing8;
  readonly displayScale: number;
  readonly figureHeight: number;
  readonly scaleForFacing?: (facing: Facing8) => number;
  readonly shadowWidth: number;
  readonly placeholder: 'player' | 'enemy';
}

/** 在动作进度达到 `fraction`（0..1）时触发一次的回调（闪避 65% 时序用）。 */
export interface BattleStrikeAtFraction {
  readonly fraction: number;
  readonly fire: () => void;
}

export interface BattleStrikeOptions {
  readonly reduced: boolean;
  readonly speed?: number;
  /**
   * 帧动画进度触发器：正常路径按 `attackElapsed`（命中卡肉期间不走）首次 >= total×fraction 触发一次；
   * reduced / 缺帧兜底路径按动作总时长（80/speed 或 160/speed）的同一 fraction 触发一次；destroyed 后不触发。
   */
  readonly atFraction?: BattleStrikeAtFraction;
}

const PLACEHOLDER_PLAYER = 'battle.placeholder.player';
const PLACEHOLDER_ENEMY = 'battle.placeholder.enemy';

/**
 * 素材没生成完时的占位剪影。
 *
 * 只在 `textures.exists(key) === false` 时创建；正式素材到位后不会再走这里。
 * 做成「一眼能看出是个人/是台铁皮机器」，方便白盒阶段验站位与朝向。
 */
export function ensureBattlePlaceholderTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists(PLACEHOLDER_PLAYER)) {
    const canvas = scene.textures.createCanvas(PLACEHOLDER_PLAYER, 160, 400);
    if (canvas) {
      const ctx = canvas.context;
      ctx.clearRect(0, 0, 160, 400);
      ctx.fillStyle = 'rgba(242,239,230,0.88)';
      ctx.beginPath();
      ctx.arc(80, 108, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(54, 146, 52, 126);
      ctx.fillRect(60, 272, 16, 116);
      ctx.fillRect(84, 272, 16, 116);
      ctx.fillStyle = 'rgba(5,6,10,0.85)';
      ctx.beginPath();
      ctx.arc(70, 104, 4, 0, Math.PI * 2);
      ctx.arc(90, 104, 4, 0, Math.PI * 2);
      ctx.fill();
      canvas.refresh();
    }
  }

  if (!scene.textures.exists(PLACEHOLDER_ENEMY)) {
    const canvas = scene.textures.createCanvas(PLACEHOLDER_ENEMY, 240, 400);
    if (canvas) {
      const ctx = canvas.context;
      ctx.clearRect(0, 0, 240, 400);
      ctx.fillStyle = 'rgba(58,62,70,0.95)';
      ctx.beginPath();
      ctx.arc(120, 112, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(62, 150, 116, 150);
      ctx.fillRect(72, 300, 34, 92);
      ctx.fillRect(134, 300, 34, 92);
      ctx.fillStyle = 'rgba(192,57,43,0.95)';
      ctx.beginPath();
      ctx.arc(103, 106, 9, 0, Math.PI * 2);
      ctx.arc(137, 106, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(216,183,106,0.65)';
      ctx.lineWidth = 3;
      ctx.strokeRect(63, 151, 114, 148);
      canvas.refresh();
    }
  }
}

export class BattleActor {
  private readonly scene: Phaser.Scene;
  private readonly art: BattleActorArt;
  private readonly sprite: Phaser.GameObjects.Image;
  /** 脚底接触阴影（fx-kit 的软边暗斑）。 */
  private readonly shadow: Phaser.GameObjects.Image;
  /** 当前行动者脚下的柔光池（不是环）；默认隐藏。 */
  private readonly glow: Phaser.GameObjects.Image;
  private readonly maxFeetY: number;
  private feet: { x: number; y: number };
  private baseScale: number;
  private readonly reduced: boolean;
  private facing: Facing8;
  private textureKey: string;
  private mirror = false;
  private pose: 'idle' | 'guard' = 'idle';
  private active = false;
  private dead = false;
  private idleTween: Phaser.Tweens.Tween | null = null;
  private attackTimer: Phaser.Time.TimerEvent | null = null;
  private attackElapsed = 0;
  private attackFrame = -1;
  private attackHit = false;
  private attackFrozenUntil = 0;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    art: BattleActorArt,
    feet: { readonly x: number; readonly y: number },
    options: { readonly reduced: boolean; readonly maxFeetY: number },
  ) {
    this.scene = scene;
    this.art = art;
    this.reduced = options.reduced;
    this.facing = art.facing ?? 'left';
    this.feet = { x: feet.x, y: feet.y };
    this.maxFeetY = options.maxFeetY;
    ensureBattlePlaceholderTextures(scene);

    this.baseScale = art.displayScale;
    const textureKey = this.resolveIdleKey();
    this.baseScale = this.resolveScale();
    this.textureKey = textureKey;

    // 接触阴影：软边暗斑（`core` 留一点实心核心），压在地面之上、角色与地面圈之下。
    this.shadow = addContactShadow(scene, {
      x: this.feet.x,
      y: this.feet.y + 2,
      width: art.shadowWidth * 1.2,
      height: Math.max(20, art.shadowWidth * 0.27),
      alpha: 0.52,
      core: 0.36,
      falloff: 1.25,
      reduced: options.reduced,
      depth: LAYERS.props + 4,
    });

    // 当前行动者脚下的柔光池：压扁的暖光，不是环；`reduced` 下 `addSoftGlow` 自己保持静态。
    this.glow = addSoftGlow(scene, {
      x: this.feet.x,
      y: this.feet.y + 2,
      radius: art.shadowWidth * 0.9,
      stretchX: 1,
      stretchY: 0.44,
      color: GOLD,
      alpha: 0.5,
      falloff: 1.5,
      breatheMs: MOTION_TOKENS.breathMs,
      reduced: options.reduced,
      depth: LAYERS.props + 5,
    }).setVisible(false);

    this.sprite = scene.add
      .image(this.feet.x, this.feet.y, textureKey)
      .setOrigin(0.5, 0.985)
      .setScale(this.baseScale)
      .setDepth(characterDepth(this.feet.y, this.maxFeetY));

    this.setPose('idle');
    this.restartIdle();
  }

  get display(): Phaser.GameObjects.Image {
    return this.sprite;
  }

  get headPoint(): { readonly x: number; readonly y: number } {
    const height = this.art.figureHeight * Math.abs(this.baseScale);
    return { x: this.feet.x, y: this.feet.y - height };
  }

  get position(): { readonly x: number; readonly y: number } {
    return { x: this.feet.x, y: this.feet.y };
  }

  setPosition(x: number, y: number): void {
    this.feet = { x, y };
    this.sprite.setPosition(x, y);
    setDepthIfChanged(this.sprite, characterDepth(y, this.maxFeetY));
    this.shadow.setPosition(x, y + 2);
    this.glow.setPosition(x, y + 2);
  }

  /**
   * 是不是当前行动者：点亮 / 收起脚下的柔光池（纯表现，不参与判定）。
   *
   * 场景在每次 `syncHud()` 里按 `state.activeId` 喂一遍；胜负之后全部收掉。
   */
  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    this.glow.setVisible(active);
  }

  setMirror(flip: boolean): void {
    this.mirror = flip;
    this.sprite.setFlipX(flip);
  }

  setFacing(facing: Facing8): void {
    if (!this.art.dirKeys) return;
    const previousFacing = this.facing;
    const previousScale = this.baseScale;
    this.facing = facing;
    const key = this.art.dirKeys[facing] ?? this.resolveIdleKey();
    this.baseScale = this.resolveScale(facing);
    const textureChanged = this.applyIdleTexture(key);
    this.sprite.setScale(this.baseScale);
    if (textureChanged || previousFacing !== facing || previousScale !== this.baseScale) {
      this.restartIdle();
    }
  }

  setPose(pose: 'idle' | 'guard'): void {
    const previousPose = this.pose;
    this.pose = pose;
    const key =
      pose === 'guard' && this.art.guardKey && this.scene.textures.exists(this.art.guardKey)
        ? this.art.guardKey
        : this.resolveIdleKey();
    const textureChanged = this.applyIdleTexture(key);
    this.sprite.setScale(this.baseScale);
    if (textureChanged || previousPose !== pose) this.restartIdle();
  }

  /** 播解离突刺帧序列；`onHit` 在命中帧触发，`onDone` 在整段结束触发。 */
  playAttack(
    options: BattleStrikeOptions,
    onHit: () => void,
    onDone: () => void,
  ): void {
    this.playTrack(this.art.attack, options, onHit, onDone);
  }

  /**
   * 播**指定**的一条帧动画（玩家按所选技能分条：普通攻击 / 解离突刺）。
   *
   * 与 `playAttack` 的唯一区别是帧条由调用方给；镜像沿用角色当前朝向
   * （`playStrike` 的 `flip`），不会把 8 向静态图翻转。
   */
  playTrack(
    strip: BattleStrikeStrip | undefined,
    options: BattleStrikeOptions,
    onHit: () => void,
    onDone: () => void,
  ): void {
    this.playStrike(strip, options, onHit, onDone, this.mirror);
  }

  /**
   * 播任意一条帧动画（玩家突刺 / 怪物技能）。
   *
   * `flip` 只作用于这条 strip；播完恢复 `this.mirror`，不会把 8 向静态图翻转。
   */
  playStrike(
    strip: BattleStrikeStrip | undefined,
    options: BattleStrikeOptions,
    onHit: () => void,
    onDone: () => void,
    flip = false,
  ): void {
    this.stopAttackTimer();
    const speed = options.speed ?? 1;
    const atFraction = options.atFraction;
    let fractionFired = false;
    const fireFraction = (): void => {
      if (fractionFired || this.destroyed) return;
      fractionFired = true;
      atFraction?.fire();
    };
    if (!strip || options.reduced || !this.scene.textures.exists(strip.key)) {
      onHit();
      const total = (options.reduced ? 80 : 160) / speed;
      if (atFraction) {
        const raw = Number.isFinite(atFraction.fraction) ? atFraction.fraction : 0;
        const fraction = Math.max(0, Math.min(1, raw));
        const fireAt = Math.round(total * fraction);
        if (fireAt <= 0) {
          fireFraction();
        } else {
          this.attackTimer = this.scene.time.delayedCall(fireAt, () => {
            this.attackTimer = null;
            fireFraction();
          });
        }
      }
      this.scene.time.delayedCall(total, onDone);
      return;
    }

    this.ensureAttackFrames(strip);
    this.sprite.setTexture(strip.key, 0);
    this.textureKey = strip.key;
    // 镜像时 origin 也要镜像：setFlipX 是绕 origin 翻，1-originX 才能让身体中心不横跳。
    const originX = strip.originX ?? 0.5;
    this.sprite.setOrigin(flip ? 1 - originX : originX, 0.985);
    // AI 技能条整段可能为容纳大动作/特效而缩小；缩放乘回基准，避免出招瞬间人物变矮。
    this.sprite.setScale(this.baseScale * (strip.scale ?? 1));
    this.sprite.setFlipX(flip);
    this.attackElapsed = 0;
    this.attackFrame = 0;
    this.attackHit = false;
    this.attackFrozenUntil = 0;
    this.stopBreathing();

    const total = strip.frameCount * strip.frameMs;
    const rawFraction = atFraction && Number.isFinite(atFraction.fraction) ? atFraction.fraction : 0;
    const fractionThreshold = total * Math.max(0, Math.min(1, rawFraction));
    const lastTick = { at: 0 };

    this.attackTimer = this.scene.time.addEvent({
      delay: 16,
      loop: true,
      callback: () => {
        if (this.destroyed) return;
        const now = this.scene.time.now;
        const previous = lastTick.at;
        lastTick.at = now;
        const delta = previous === 0 ? 16 : Math.min(48, now - previous);

        // 命中后的「卡肉」：帧时钟暂停一小段，视觉上像真的打实了。
        if (this.attackFrozenUntil > 0) {
          if (now < this.attackFrozenUntil) return;
          this.attackFrozenUntil = 0;
        }

        this.attackElapsed += delta * speed;
        const index = frameIndexAt(this.attackElapsed, strip.frameCount, strip.frameMs);
        if (index !== this.attackFrame) {
          this.attackFrame = index;
          this.sprite.setFrame(index);
        }
        if (!this.attackHit && index >= strip.hitFrame) {
          this.attackHit = true;
          if ((strip.hitFreezeMs ?? 0) > 0) {
            this.attackFrozenUntil = now + (strip.hitFreezeMs ?? 0) / speed;
          }
          onHit();
        }
        if (atFraction && !fractionFired && this.attackElapsed >= fractionThreshold) {
          fireFraction();
        }
        if (this.attackElapsed >= total) {
          this.stopAttackTimer();
          this.finishAttack();
          onDone();
        }
      },
    });
  }

  /** 受击闪白。 */
  flash(color = 0xffffff, ms = 80): void {
    if (!this.scene.textures.exists(this.sprite.texture.key)) return;
    this.sprite.setTint(color).setTintMode(Phaser.TintModes.FILL);
    this.scene.time.delayedCall(ms, () => {
      if (!this.destroyed) this.sprite.clearTint();
    });
  }

  /** 小幅前冲再回位（玩家突刺/怪物攻击的「发力」）。 */
  nudge(dx: number, dy: number, ms: number): void {
    const homeX = this.feet.x;
    const homeY = this.feet.y;
    this.scene.tweens.add({
      targets: this.sprite,
      x: homeX + dx,
      y: homeY + dy,
      duration: ms,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  /** 被打退：位移后不回位（由场景在结算后重新摆位）。 */
  knockback(dx: number, dy: number, ms: number): void {
    this.scene.tweens.add({
      targets: this.sprite,
      x: this.sprite.x + dx,
      y: this.sprite.y + dy,
      duration: ms,
      ease: 'Quad.easeOut',
    });
  }

  die(options: { readonly reduced: boolean; readonly player: boolean; readonly speed?: number }): void {
    this.dead = true;
    this.stopAttackTimer();
    this.stopBreathing();
    this.setActive(false);
    if (options.reduced) {
      this.sprite.setAlpha(0.15);
      this.shadow.setAlpha(0.1);
      return;
    }
    this.scene.tweens.add({
      targets: this.sprite,
      alpha: 0,
      angle: options.player ? 82 : 0,
      scaleX: this.baseScale * (options.player ? 1 : 0.92),
      scaleY: this.baseScale * (options.player ? 1 : 0.92),
      y: this.feet.y + (options.player ? 34 : 0),
      duration: (options.player ? 420 : 520) / (options.speed ?? 1),
      ease: 'Quad.easeIn',
    });
    this.scene.tweens.add({
      targets: this.shadow,
      alpha: 0,
      duration: (options.player ? 420 : 520) / (options.speed ?? 1),
    });
  }

  destroy(): void {
    this.destroyed = true;
    this.stopAttackTimer();
    this.stopBreathing();
    this.scene.tweens.killTweensOf(this.sprite);
    this.scene.tweens.killTweensOf(this.shadow);
    this.sprite.destroy();
    this.shadow.destroy();
    this.glow.destroy();
  }

  private resolveIdleKey(): string {
    if (this.art.dirKeys) {
      const dirKey = this.art.dirKeys[this.facing];
      if (dirKey && this.scene.textures.exists(dirKey)) return dirKey;
    }
    if (this.scene.textures.exists(this.art.idleKey)) return this.art.idleKey;
    return this.art.placeholder === 'player' ? PLACEHOLDER_PLAYER : PLACEHOLDER_ENEMY;
  }

  private resolveScale(facing?: Facing8): number {
    if (facing && this.art.scaleForFacing) return this.art.scaleForFacing(facing);
    if (this.art.dirKeys) {
      const key = this.art.dirKeys[facing ?? this.facing];
      if (!key || !this.scene.textures.exists(key)) {
        // 八向缺图时退回旧单面图的放大比例。
        return this.art.displayScale;
      }
    }
    return this.art.displayScale;
  }

  /** 只在贴图 key 真正变化且资源存在时写回；返回是否换了图。 */
  private applyIdleTexture(key: string): boolean {
    if (this.textureKey === key || !this.scene.textures.exists(key)) return false;
    this.sprite.setTexture(key);
    this.textureKey = key;
    return true;
  }

  private ensureAttackFrames(strip: BattleStrikeStrip): void {
    const texture = this.scene.textures.get(strip.key);
    for (let index = 0; index < strip.frameCount; index += 1) {
      if (!texture.has(String(index))) {
        texture.add(
          index,
          0,
          index * strip.frameWidth,
          0,
          strip.frameWidth,
          strip.frameHeight,
        );
      }
    }
  }

  private finishAttack(): void {
    this.attackFrame = -1;
    this.sprite.setOrigin(0.5, 0.985);
    this.sprite.setScale(this.baseScale);
    this.sprite.setFlipX(this.mirror);
    this.setPose(this.pose);
  }

  private stopAttackTimer(): void {
    if (this.attackTimer) {
      this.attackTimer.remove(false);
      this.attackTimer = null;
    }
    this.attackElapsed = 0;
    this.attackFrame = -1;
    this.attackHit = false;
    this.attackFrozenUntil = 0;
  }

  private startBreathing(): void {
    if (this.destroyed || this.dead || this.reduced || this.idleTween) return;
    this.stopBreathing();
    this.idleTween = this.scene.tweens.add({
      targets: this.sprite,
      scaleY: this.baseScale * 1.015,
      duration: 1500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private stopBreathing(): void {
    if (this.idleTween) {
      this.idleTween.remove();
      this.idleTween = null;
    }
  }

  private restartIdle(): void {
    this.stopBreathing();
    this.sprite.setScale(this.baseScale);
    if (!this.reduced && !this.dead && !this.destroyed) this.startBreathing();
  }
}
