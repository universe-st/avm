import Phaser from 'phaser';
import { gaitDistance, gaitFrame } from './gait';
import { SpritePose } from './sprite-pose';
import type { MapPoint } from '../map/types';
import { characterDepth, setDepthIfChanged } from '../render/layers';
import { addContactShadow, addSoftGlow } from '../ui/fx-kit';
import { drawCiningRoleMarker } from './cining-role-marker';
import {
  CH01_KITCHEN_FRAME,
  CH01_KITCHEN_WALK_FRAME_COUNT,
  KITCHEN_CAST,
  castDir,
  castScale,
  type KitchenCastKeys,
} from '../assets/keys';
import type { CiningEnemyKind } from '../map/core/cining-enemy-roles';

/**
 * 背刺善变用的「替身」：顶在玩家脚底的被刺者样子。
 *
 * 御膳房用的是 `PairActor` 的木偶模式（那里正好有老麦/老肯两套木偶）；
 * 慈宁宫没有这一对，所以单独做一层薄的表现：
 * - 只跟着 `player.position` 走，不参与碰撞/输入；
 * - 脚底阴影 + 20 帧行走（复用 `ch01.kitchen` 的太监/禁军素材，不新增图片）；
 * - 伪装结束由世界模块 `destroy()`，同时把玩家本体贴图放回来。
 */
const SHADOW_WIDTH = 92;
const SHADOW_HEIGHT = 26;
const SHADOW_ALPHA = 0.55;
const SHADOW_CORE = 0.4;
/** 善变微光：替身胸口高度的柔光（半径 / 纵向位置 / 亮度呼吸周期）。
 *  只作用在替身本体上，绝不闪整个镜头（玩家反馈过整屏疯狂闪烁）。 */
const FLICKER_RADIUS = 108;
const FLICKER_CENTER_Y = 88;
const FLICKER_PERIOD_MS = 620;
const FLICKER_ALPHA_MIN = 0.12;
const FLICKER_ALPHA_MAX = 0.42;

type CastDir =
  | 'down'
  | 'up'
  | 'left'
  | 'right'
  | 'downLeft'
  | 'downRight'
  | 'upLeft'
  | 'upRight';

export class CiningDisguiseBody {
  private readonly scene: Phaser.Scene;
  private readonly cast: KitchenCastKeys;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly pose: SpritePose;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly flickerGlow: Phaser.GameObjects.Image;
  /** 冒充掌花太监时帽上别同一枚缺瓣金花（冒充普通太监/金吾卫时为 null）。 */
  private readonly roleMarker: Phaser.GameObjects.Graphics | null;
  private readonly mapHeight: number;
  private facingKey: CastDir = 'down';
  private walkDistance = 0;
  private lastX = 0;
  private lastY = 0;
  /** 拍背 / 受击的瞬时位移（叠在脚底坐标上，不和 update 的位置写入互抢）。 */
  private bumpX = 0;
  private bumpY = 0;
  private bumpTween: Phaser.Tweens.Tween | null = null;
  private hitTween: Phaser.Tweens.Tween | null = null;
  private flashTimer: Phaser.Time.TimerEvent | null = null;
  private flicker = false;
  private flickerClockMs = 0;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    kind: CiningEnemyKind | 'oldMai',
    mapHeight: number,
    markerRole: 'flower' | null = null,
  ) {
    this.scene = scene;
    this.cast =
      kind === 'guard'
        ? KITCHEN_CAST.guard
        : kind === 'oldMai'
          ? KITCHEN_CAST.oldMai
          : KITCHEN_CAST.eunuch;
    this.mapHeight = Math.max(1, mapHeight);
    this.ensureWalkFrames(scene);
    const still = scene.textures.exists(this.cast.still.down)
      ? this.cast.still.down
      : '__MISSING';
    this.sprite = scene.add
      .sprite(0, 0, still)
      .setOrigin(0.5, 394 / 400)
      .setScale(castScale(this.cast, castDir(this.cast, this.facingKey)))
      .setDepth(characterDepth(0, this.mapHeight));
    this.pose = new SpritePose(this.sprite);
    this.shadow = addContactShadow(scene, {
      x: 0,
      y: 2,
      width: SHADOW_WIDTH,
      height: SHADOW_HEIGHT,
      alpha: SHADOW_ALPHA,
      core: SHADOW_CORE,
    });
    this.flickerGlow = addSoftGlow(scene, {
      x: 0,
      y: 0,
      radius: FLICKER_RADIUS,
      stretchY: 1.3,
      color: 0xbfefff,
      alpha: 0,
      falloff: 2.3,
      depth: characterDepth(0, this.mapHeight) - 1,
    }).setVisible(false);
    if (markerRole === 'flower') {
      this.roleMarker = scene.add.graphics().setDepth(characterDepth(0, this.mapHeight));
      drawCiningRoleMarker(this.roleMarker, 'flower');
    } else {
      this.roleMarker = null;
    }
  }

  setVisible(visible: boolean): void {
    this.sprite.setVisible(visible);
    this.shadow.setVisible(visible);
    this.flickerGlow.setVisible(visible && this.flicker);
    this.roleMarker?.setVisible(visible);
  }

  /**
   * 1-C 门禁盘问对话期间的「身上微光闪烁」：只点亮替身胸口的柔光，不动相机、不盖全屏。
   * 关掉（破伪装 / 跳过 / 对话收尾 / `reduced`）立即熄灭，幂等。
   */
  setFlicker(on: boolean): void {
    if (this.destroyed || this.flicker === on) return;
    this.flicker = on;
    this.flickerClockMs = 0;
    if (!on) {
      this.flickerGlow.setVisible(false).setAlpha(0);
    } else {
      this.flickerGlow.setVisible(this.sprite.visible);
    }
  }

  /**
   * 由场景在对话帧里逐帧驱动（对话冻结时 `update()` 不跑）：让替身胸口柔光柔和呼吸。
   * 只做本体微光，没有相机闪白，也没有全屏遮罩。
   */
  pulseFlicker(dtMs: number, position: MapPoint): void {
    if (this.destroyed || !this.flicker) return;
    this.flickerClockMs += Math.max(0, Math.min(100, dtMs));
    const wave = 0.5 + 0.5 * Math.sin((this.flickerClockMs / FLICKER_PERIOD_MS) * Math.PI * 2);
    const alpha = FLICKER_ALPHA_MIN + (FLICKER_ALPHA_MAX - FLICKER_ALPHA_MIN) * wave * wave;
    const depth = characterDepth(position.y, this.mapHeight);
    this.flickerGlow
      .setPosition(position.x + this.bumpX, position.y + this.bumpY - FLICKER_CENTER_Y)
      .setDepth(depth - 1)
      .setAlpha(alpha)
      .setVisible(this.sprite.visible);
  }

  /** 当前朝向（验收快照只读）。 */
  get facing(): CastDir {
    return this.facingKey;
  }

  get visible(): boolean {
    return this.sprite.visible;
  }

  /**
   * 强制一个朝向（对话/转身/开场站定用）：站姿立刻换到该方向的静态图。
   *
   * 正常行走时 `update()` 仍按位移方向更新朝向；这里只在需要「停下转身」的节拍调用。
   */
  setFacing(dir: CastDir): void {
    this.facingKey = dir;
    const key = this.cast.still[castDir(this.cast, dir)];
    if (!this.scene.textures.exists(key)) return;
    this.walkDistance = 0;
    this.pose.apply(key, undefined, castScale(this.cast, castDir(this.cast, dir)));
  }

  /** 每帧：跟着玩家脚底，按位移播行走帧。 */
  update(dtMs: number, position: MapPoint): void {
    if (this.destroyed) return;
    const distance = gaitDistance({ x: this.lastX, y: this.lastY }, position);
    const moved = dtMs > 0 && distance > 0.0001;
    if (moved) {
      const dx = position.x - this.lastX;
      const dy = position.y - this.lastY;
      this.facingKey = directionFromVector(dx, dy, this.facingKey);
    }
    this.lastX = position.x;
    this.lastY = position.y;
    this.sprite.setPosition(position.x + this.bumpX, position.y + this.bumpY);
    const depth = characterDepth(position.y, this.mapHeight);
    setDepthIfChanged(this.sprite, depth);
    this.shadow.setPosition(position.x, position.y + 2);
    this.flickerGlow.setPosition(position.x + this.bumpX, position.y + this.bumpY - FLICKER_CENTER_Y);
    setDepthIfChanged(this.flickerGlow, depth - 1);
    if (this.roleMarker) {
      this.roleMarker.setPosition(position.x, position.y);
      setDepthIfChanged(this.roleMarker, depth);
    }
    const dir = castDir(this.cast, this.facingKey);
    if (!moved) {
      this.walkDistance = 0;
      const key = this.cast.still[dir];
      if (this.sprite.scene.textures.exists(key)) {
        this.pose.apply(key, undefined, castScale(this.cast, dir));
      }
      return;
    }
    this.walkDistance += distance;
    const key = this.cast.walk[dir];
    if (!this.sprite.scene.textures.exists(key)) return;
    const frame = gaitFrame(this.walkDistance, CH01_KITCHEN_WALK_FRAME_COUNT);
    this.pose.apply(key, frame, castScale(this.cast, dir, true));
  }

  /** 受击红闪（满足 `ExploreAttackTargetActor` 接口）：到时自动清掉染色。 */
  flash(color: number, ms: number): void {
    if (this.destroyed) return;
    this.flashTimer?.remove(false);
    this.flashTimer = null;
    this.sprite.setTint(color);
    this.flashTimer = this.scene.time.delayedCall(Math.max(1, ms), () => {
      this.flashTimer = null;
      if (!this.destroyed) this.sprite.clearTint();
    });
  }

  /**
   * 受击：身体向前一倾再收回（角度 tween，不会和 `update()` 的位置写入打架）。
   *
   * `reduced` 时不做摆动；染色与受击状态仍由调用方/控制器照常给出。
   */
  playHit(reduced = false): void {
    if (this.destroyed) return;
    this.hitTween?.stop();
    this.hitTween = null;
    this.sprite.setAngle(0);
    if (reduced) return;
    const lean = this.facingKey === 'left' ? 15 : -15;
    this.hitTween = this.scene.tweens.add({
      targets: this.sprite,
      angle: lean,
      duration: 110,
      hold: 70,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.hitTween = null;
        if (!this.destroyed) this.sprite.setAngle(0);
      },
    });
  }

  /**
   * 拍背 / 靠近的短促前探（正弦位移，叠在 `update()` 的脚底位置上）。
   *
   * `reduced` 时只记节拍、不做位移。
   */
  playBump(dx: number, dy: number, ms: number, reduced = false): void {
    if (this.destroyed) return;
    this.bumpTween?.stop();
    this.bumpTween = null;
    this.bumpX = 0;
    this.bumpY = 0;
    if (reduced) return;
    const clock = { t: 0 };
    this.bumpTween = this.scene.tweens.add({
      targets: clock,
      t: 1,
      duration: Math.max(40, ms),
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        if (this.destroyed) return;
        const wave = Math.sin(clock.t * Math.PI);
        this.bumpX = dx * wave;
        this.bumpY = dy * wave;
      },
      onComplete: () => {
        this.bumpTween = null;
        this.bumpX = 0;
        this.bumpY = 0;
        if (!this.destroyed) this.sprite.setAngle(0);
      },
    });
  }

  destroy(): void {
    this.destroyed = true;
    this.bumpTween?.stop();
    this.bumpTween = null;
    this.hitTween?.stop();
    this.hitTween = null;
    this.flashTimer?.remove(false);
    this.flashTimer = null;
    this.sprite.destroy();
    this.shadow.destroy();
    this.flickerGlow.destroy();
    this.roleMarker?.destroy();
  }

  private ensureWalkFrames(scene: Phaser.Scene): void {
    for (const key of Object.values(this.cast.walk)) {
      if (!scene.textures.exists(key)) continue;
      const texture = scene.textures.get(key);
      for (let index = 0; index < CH01_KITCHEN_WALK_FRAME_COUNT; index += 1) {
        if (texture.has(String(index))) continue;
        texture.add(
          index,
          0,
          index * this.cast.walkFrameWidth,
          0,
          this.cast.walkFrameWidth,
          CH01_KITCHEN_FRAME.height,
        );
      }
    }
  }
}

function directionFromVector(dx: number, dy: number, fallback: CastDir): CastDir {
  if (Math.hypot(dx, dy) <= 0.0001) return fallback;
  const angle = Math.atan2(dy, dx);
  const dirs: CastDir[] = [
    'right',
    'downRight',
    'down',
    'downLeft',
    'left',
    'upLeft',
    'up',
    'upRight',
  ];
  const index = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  return dirs[index] ?? fallback;
}
