import Phaser from 'phaser';
import { gaitDistance, gaitFrame } from './gait';
import { SpritePose } from './sprite-pose';
import { settings } from '../app/settings';
import { AVM_THEME, ASSIST_COLORS } from '../theme/theme';
import { SEARCH_ICON } from '../ui/kitchen-alert';
import type { MapPoint, RoomDef } from '../map/types';
import { characterDepth } from '../render/layers';
import { makeSceneText } from '../ui/cinematic';
import { EmotionBubble } from '../ui/emotion-bubble';
import { addContactShadow } from '../ui/fx-kit';
import {
  CH01_KITCHEN_FRAME,
  CH01_KITCHEN_WALK_FRAME_COUNT,
  KITCHEN_CAST,
  KITCHEN_CAST_ADULT_BIAS,
  KITCHEN_CAST_BASE_SCALE,
  castDir,
  castScale,
  type KitchenCastKeys,
} from '../assets/keys';
import type { CiningEnemySpec } from '../map/core/cining-enemy-roles';
import type { CiningReveal } from '../map/core/cining-enemy-rules';

/**
 * 慈宁宫敌人的表现层（Phaser）：八向站/走 + 名字牌 + 头顶 `?`/`!` + 脚底阴影。
 *
 * 逻辑在 `PatrolUnit` / `CiningEchoWalker`（无 Phaser）；这里只把位置、朝向、
 * 警戒和「该不该被看见」画出来。
 *
 * 三条来自需求的硬约束：
 * 1. **非可视不得露怪**：`setReveal('hidden')` 时整只（含名字/气泡/阴影）都收掉；
 *    `silhouette` 只留淡剪影 + `?`/`!`（`PLAN-CINING-PALACE.md` §4.3）。
 * 2. **身份目标要能认出来**：掌花太监腰上挂「缺右上角一瓣」的拂尘坠子，
 *    持钥金吾卫腰上挂双齿铜钥；加上名字牌「掌花太监 / 持钥金吾卫」。
 * 3. 重映射影是半透明映影，不挂 `?`/`!`（它不是真的警戒）。
 */

/** 脚底接触阴影：与御膳房同一套「踩在地上」的语言。 */
const SHADOW_WIDTH = 96;
const SHADOW_HEIGHT = 28;
const SHADOW_ALPHA = 0.6;
const SHADOW_CORE = 0.4;
const PINNED_HOLD_MS = 0;

/** 剪影透明度（远处只给轮廓，不给细节）。 */
const SILHOUETTE_ALPHA = 0.34;
/** 映影整体透明度。 */
const GHOST_ALPHA = 0.62;

type AlertBubbleState = 'none' | 'suspect' | 'alert' | 'search';

/**
 * 演员每帧读取的最小接口：`PatrolUnit` 与 `CiningEchoWalker` 都满足它。
 */
export interface CiningEnemyBody {
  readonly position: MapPoint;
  readonly facingRad: number;
  readonly phase?: string;
  readonly alert?: number;
}

export interface CiningEnemyActorOptions {
  readonly reduced?: boolean;
  /** 重映射影：半透明、无 `?`/`!`、名字更淡。 */
  readonly ghost?: boolean;
}

type CastDir =
  | 'down'
  | 'up'
  | 'left'
  | 'right'
  | 'downLeft'
  | 'downRight'
  | 'upLeft'
  | 'upRight';

export class CiningEnemyActor {
  readonly spec: CiningEnemySpec;
  private readonly body: CiningEnemyBody;
  private readonly ghost: boolean;
  private readonly mapHeight: number;
  private readonly container: Phaser.GameObjects.Container;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly pose: SpritePose;
  private readonly label: Phaser.GameObjects.Text;
  private readonly marker: Phaser.GameObjects.Graphics;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly bubble: EmotionBubble;
  private readonly cast: KitchenCastKeys;
  readonly bubbleOffsetY: number;
  private bubbleKind: AlertBubbleState = 'none';
  private revealValue: CiningReveal = 'hidden';
  private visibility = 0;
  private facingKey: CastDir = 'down';
  private walkDistance = 0;
  private lastX = 0;
  private lastY = 0;

  constructor(
    scene: Phaser.Scene,
    room: RoomDef,
    spec: CiningEnemySpec,
    body: CiningEnemyBody,
    options: CiningEnemyActorOptions = {},
  ) {
    this.spec = spec;
    this.body = body;
    this.ghost = options.ghost === true;
    this.mapHeight = room.size[1] * room.tileSize;
    this.cast = castFor(spec);
    const reduced = options.reduced === true;
    this.ensureWalkFrames(scene);
    const start = body.position;
    this.container = scene.add
      .container(start.x, start.y)
      .setDepth(characterDepth(start.y, this.mapHeight))
      .setAlpha(0)
      .setVisible(false);
    const stillKey = scene.textures.exists(this.cast.still.down)
      ? this.cast.still.down
      : '__MISSING';
    this.sprite = scene.add
      .sprite(0, 0, stillKey)
      .setOrigin(0.5, 394 / 400)
      .setScale(castScale(this.cast, castDir(this.cast, this.facingKey)));
    this.pose = new SpritePose(this.sprite);
    if (this.ghost) this.sprite.setTint(0xbfe3ff);
    const bodyScale = (KITCHEN_CAST_BASE_SCALE * KITCHEN_CAST_ADULT_BIAS) / this.cast.heightRatio;
    const labelY = Math.round(-246 * (bodyScale / KITCHEN_CAST_BASE_SCALE));
    this.bubbleOffsetY = labelY - 12 - 34 + 24;
    this.label = makeSceneText(scene, 0, labelY, spec.label, {
      size: 14,
      color: spec.role === 'key' || spec.role === 'flower'
        ? AVM_THEME.colors.focusRing
        : spec.kind === 'guard' ? 0xff9a86 : 0xe8d6b0,
      alpha: this.ghost ? 0.42 : 0.8,
      originX: 0.5,
      originY: 0.5,
      depth: 0,
    });
    this.marker = scene.add.graphics();
    this.drawRoleMarker();
    this.container.add([this.sprite, this.label, this.marker]);
    this.shadow = addContactShadow(scene, {
      x: start.x,
      y: start.y + 2,
      width: SHADOW_WIDTH,
      height: SHADOW_HEIGHT,
      alpha: SHADOW_ALPHA,
      core: SHADOW_CORE,
    }).setVisible(false);
    this.bubble = new EmotionBubble(scene, reduced);
    this.lastX = start.x;
    this.lastY = start.y;
    this.sync();
  }

  get position(): MapPoint {
    return this.body.position;
  }

  get facingRad(): number {
    return this.body.facingRad;
  }

  get displayName(): string {
    return this.spec.label;
  }

  get reveal(): CiningReveal {
    return this.revealValue;
  }

  /** 当前贴图帧号（DEV 验收：证明它在播行走帧，不是在平移）。 */
  get spriteFrame(): string {
    const frame = this.sprite.frame;
    return frame ? String(frame.name) : '0';
  }

  get visibleNow(): boolean {
    return this.visibility > 0.01;
  }

  /** 玩家看见它了吗（只由 reveal 决定，与气泡/名字无关）。 */
  setReveal(reveal: CiningReveal): void {
    this.revealValue = reveal;
  }

  /** 红闪（背刺命中那一拍）。 */
  flash(color = 0xff3b30, ms = 90): void {
    this.sprite.setTint(color);
    this.container.scene.time.delayedCall(Math.max(1, ms), () => {
      if (!this.sprite.active) return;
      if (this.ghost) this.sprite.setTint(0xbfe3ff);
      else this.sprite.clearTint();
    });
  }

  updateVisibility(dtMs: number): void {
    const base = this.ghost ? GHOST_ALPHA : 1;
    const target = this.revealValue === 'hidden'
      ? 0
      : this.revealValue === 'silhouette' ? SILHOUETTE_ALPHA * base : base;
    const step = Math.min(1, Math.max(0, dtMs) / 180);
    this.visibility += (target - this.visibility) * step;
    if (this.visibility < 0.01) {
      this.visibility = 0;
      this.container.setVisible(false);
      this.shadow.setVisible(false);
      return;
    }
    this.container.setVisible(true).setAlpha(this.visibility);
    this.shadow.setVisible(true).setAlpha(SHADOW_ALPHA * this.visibility);
    const full = this.revealValue === 'full';
    this.label.setVisible(full);
    this.marker.setVisible(full);
  }

  sync(): void {
    const position = this.body.position;
    this.container.setPosition(position.x, position.y);
    this.container.setDepth(characterDepth(position.y, this.mapHeight));
    this.shadow.setPosition(position.x, position.y + 2);
    this.facingKey = directionFromRad(this.body.facingRad);
  }

  /**
   * 头顶气泡：`?`（起疑）/ `!`（追击）/ 放大镜（搜索）。
   *
   * 映影永远不挂；`enabled` 由场景的「不该露怪」判定传入。
   * 剪影态仍然显示——`PLAN-CINING-PALACE.md` §4.3 要求 4 格内保留 `?`/`!`。
   */
  syncAlertBubble(enabled: boolean): void {
    const phase = this.body.phase ?? 'patrol';
    const alert = this.body.alert ?? 0;
    const want: AlertBubbleState = !enabled || this.ghost || this.revealValue === 'hidden'
      ? 'none'
      : phase === 'chase' ? 'alert'
        : phase === 'search' ? 'search'
          : phase === 'suspicious' || (phase === 'patrol' && alert > 0.1) ? 'suspect'
            : 'none';
    const position = this.body.position;
    const x = position.x;
    const y = position.y + this.bubbleOffsetY;
    if (want !== this.bubbleKind) {
      this.bubbleKind = want;
      if (want === 'none') {
        this.bubble.hide();
      } else {
        this.bubble.show(want === 'alert' ? 'surprised' : 'confused', x, y, PINNED_HOLD_MS, {
          pinned: true,
          signal: {
            background: AVM_THEME.colors.background,
            accent: want === 'alert'
              ? (settings.colorAssist ? ASSIST_COLORS.critical : 0xff6157)
              : want === 'search' ? ASSIST_COLORS.calm : ASSIST_COLORS.nervous,
            ...(want === 'search' ? { icon: SEARCH_ICON } : {}),
          },
        });
      }
    }
    if (want !== 'none') this.bubble.follow(x, y);
  }

  /** 每帧：脚底位移驱动 20 帧行走；停下回静态八向。 */
  updateAnimation(dtMs: number): void {
    const position = this.body.position;
    const distance = gaitDistance({ x: this.lastX, y: this.lastY }, position);
    const moved = dtMs > 0 && distance > 0;
    this.lastX = position.x;
    this.lastY = position.y;
    if (!moved) {
      this.walkDistance = 0;
      const dir = castDir(this.cast, this.facingKey);
      const key = this.cast.still[dir];
      if (this.container.scene.textures.exists(key)) {
        this.pose.apply(key, undefined, castScale(this.cast, dir));
      }
      return;
    }
    this.walkDistance += distance;
    const dir = castDir(this.cast, this.facingKey);
    const key = this.cast.walk[dir];
    if (!this.container.scene.textures.exists(key)) return;
    const frame = gaitFrame(this.walkDistance, CH01_KITCHEN_WALK_FRAME_COUNT);
    this.pose.apply(key, frame, castScale(this.cast, dir, true));
  }

  /** 背刺得手：淡出（不负责销毁，世界模块在演出结束后 `destroy()`）。 */
  dissolve(ms: number): void {
    this.revealValue = 'hidden';
    this.bubbleKind = 'none';
    this.bubble.hide();
    const duration = Math.max(1, ms);
    this.container.scene.tweens.add({
      targets: this.container,
      alpha: 0,
      duration,
      ease: 'Quad.easeIn',
      onComplete: () => this.container.setVisible(false),
    });
    this.container.scene.tweens.add({
      targets: this.shadow,
      alpha: 0,
      duration,
      ease: 'Quad.easeIn',
      onComplete: () => this.shadow.setVisible(false),
    });
  }

  destroy(): void {
    this.bubble.destroy();
    this.shadow.destroy();
    this.container.destroy(true);
  }

  /**
   * 身份/钥匙标记画在腰侧。
   *
   * 不依赖新素材：缺瓣拂尘坠子 = 五个小圆缺右上角那一个；
   * 双齿铜钥 = 环 + 柄 + 两个齿。两者都用主题金色，剪影态不画。
   */
  private drawRoleMarker(): void {
    const graphics = this.marker;
    graphics.clear();
    if (this.ghost) return;
    const gold = AVM_THEME.colors.focusRing;
    const x = 34;
    const y = -118;
    if (this.spec.role === 'key') {
      graphics.lineStyle(3, gold, 0.95);
      graphics.strokeCircle(x, y - 10, 6);
      graphics.beginPath();
      graphics.moveTo(x, y - 4);
      graphics.lineTo(x, y + 14);
      graphics.moveTo(x, y + 14);
      graphics.lineTo(x - 8, y + 14);
      graphics.moveTo(x, y + 8);
      graphics.lineTo(x - 6, y + 8);
      graphics.strokePath();
      graphics.fillStyle(gold, 0.18).fillCircle(x, y + 2, 16);
    } else if (this.spec.role === 'flower') {
      const petals: readonly (readonly [number, number])[] = [
        [0, -7],
        [7, -2],
        [4, 7],
        [-4, 7],
        [-7, -2],
      ];
      // 右上角那一瓣故意不画：铜镜上缺的就是这一瓣。
      for (const [dx, dy] of petals) {
        graphics.fillStyle(gold, 0.9).fillCircle(x + dx, y + dy, 3.2);
      }
      graphics.lineStyle(1.5, gold, 0.7).strokeCircle(x, y, 5);
    }
  }

  /** 行走 sheet 在 bundle 里没有切帧时补上（与 `KitchenEnemy` 同一套）。 */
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

function castFor(spec: CiningEnemySpec): KitchenCastKeys {
  return spec.kind === 'guard' ? KITCHEN_CAST.guard : KITCHEN_CAST.eunuch;
}

function directionFromRad(rad: number): CastDir {
  let angle = rad;
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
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
  return dirs[index] ?? 'down';
}
