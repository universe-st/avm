import Phaser from 'phaser';
import type { MapPoint } from '../map/types';
import { LAYERS, SCREEN_LAYERS } from '../render/layers';
import { AVM_THEME } from '../theme/theme';
import { TRACK_SKY, TRACK_SKY_DEEP, TRACK_SKY_LIGHT } from '../theme/track-colors';
import {
  placeQuestMarker,
  type QuestMarkerPlacement,
  type QuestSafeInsets,
} from './quest-marker-geometry';

/**
 * 任务追踪的两种标记（2026-12-12 邮件 256 第 2 条）。
 *
 * 用户原话：「现在的蓝色圈加箭头在日常里出现画风太突兀，不要了。追踪改成以下形式：
 * 如果追踪目标在屏幕显示范围，则追踪目标上黄色五角星闪烁。如果追踪目标不在屏幕显示范围内，
 * 主角与追踪目标的连线和屏幕边界的交点上出现醒目的指向目标的蓝色三角荧光箭头并且闪烁。」
 *
 * 所以这里**一个组件、两种形态**，由 `quest-marker-geometry.ts` 的纯函数在屏幕空间判定：
 * 1. `QuestStar`：**世界层**（`LAYERS.questMarker`），钉在目标上方的黄色五角星，alpha 呼吸闪烁；
 * 2. `QuestEdgeArrow`：**屏幕层**（`SCREEN_LAYERS.questArrow`、`setScrollFactor(0)`），
 *    出屏时画在安全边界上的天蓝荧光三角，朝向目标。
 *
 * 三条实现约定：
 * - **不引图片素材**：星与三角都是 Graphics 画的（硬规则：新增表现不额外进 bundle）。
 * - **颜色只取令牌**：金色取主题（`AVM_THEME.colors.primary/primaryHover/focusRing`），
 *   蓝色取追踪语义色（`src/theme/track-colors.ts`，与任务面板「追踪中」同一份）。
 * - **`prefers-reduced-motion` 下不呼吸**：静态但保持高对比（形状/颜色不变）；
 *   闪烁是两个错开周期的 alpha 呼吸，不是位移，所以减弱动效只是把它定住。
 */

/** 星标在目标**头顶/物件上方**再留的距离（设计 px）。 */
export const QUEST_STAR_HEAD_PAD = 24;
/** 静态目标（门/屏风/案台）浮在目标点上方多少（设计 px）。 */
export const QUEST_STAR_POINT_LIFT = 42;

/** 五角星外/内半径（设计 px）。 */
const STAR_OUTER = 19;
const STAR_INNER = 8.2;
/** 深色投影的偏移：浅色地面（干草/砖地）上，金星要有轮廓才读得出来。 */
const STAR_SHADOW_DX = 1.5;
const STAR_SHADOW_DY = 3;
const STAR_SHADOW = 0x1a1206;

/** 星标两个错开的呼吸周期（ms，都在 900–1200 这一档）：主体与光晕各一层，才像「灯在一闪一闪」。 */
const STAR_BLINK_MS = 960;
const STAR_GLOW_BLINK_MS = 1180;

/** 边界箭头本体（局部坐标，指向 +x；外面按 bearing 旋转容器）。 */
export const ARROW_TIP = 36;
const ARROW_BACK = 13;
const ARROW_HALF = 17;
/**
 * 最外圈荧光的放大倍数：箭头（含荧光）离锚点最远 `ARROW_TIP × ARROW_GLOW_MAX_SCALE`。
 *
 * `QUEST_EDGE_INSET`（安全边界内缩）必须 ≥ 这个长度，否则目标在正上/正下方时尖端会被屏幕切掉；
 * `test/beautify-wp4-quest-arrow.test.ts` 按这两个常量守住。
 */
export const ARROW_GLOW_MAX_SCALE = 1.85;
/** 箭头两个错开的呼吸周期（ms，同样落在 900–1200 这一档；箭头比星略快一点，更像警示）。 */
const ARROW_BLINK_MS = 900;
const ARROW_GLOW_BLINK_MS = 1140;

/** 五角星路径（默认一个尖角朝正上）。`Graphics` 的 y 轴向下，所以起点是 -π/2。 */
export function starPath(
  graphics: Phaser.GameObjects.Graphics,
  outer: number,
  inner: number,
  offsetX = 0,
  offsetY = 0,
): void {
  const points = 5;
  graphics.beginPath();
  for (let index = 0; index < points * 2; index += 1) {
    const radius = index % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (index * Math.PI) / points;
    const x = offsetX + Math.cos(angle) * radius;
    const y = offsetY + Math.sin(angle) * radius;
    if (index === 0) graphics.moveTo(x, y);
    else graphics.lineTo(x, y);
  }
  graphics.closePath();
}

/** 指向 +x 的三角形路径（边界箭头；缩放用 scale 参数）。 */
function arrowPath(
  graphics: Phaser.GameObjects.Graphics,
  scale = 1,
): void {
  graphics.beginPath();
  graphics.moveTo(ARROW_TIP * scale, 0);
  graphics.lineTo(-ARROW_BACK * scale, ARROW_HALF * scale);
  graphics.lineTo(-ARROW_BACK * scale, -ARROW_HALF * scale);
  graphics.closePath();
}

/** 黄色五角星：世界层，盖过迷雾、在角色之上。 */
class QuestStar {
  private readonly container: Phaser.GameObjects.Container;
  private readonly body: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly pulse: Phaser.Tweens.Tween | null;
  private readonly glowPulse: Phaser.Tweens.Tween | null;
  private visible = false;

  constructor(scene: Phaser.Scene, reduced: boolean) {
    this.glow = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    this.body = scene.add.graphics();
    this.container = scene.add
      .container(0, 0, [this.glow, this.body])
      .setDepth(LAYERS.questMarker)
      .setVisible(false);
    this.draw();

    this.pulse = reduced
      ? null
      : scene.tweens.add({
          targets: this.body,
          alpha: { from: 1, to: 0.62 },
          duration: STAR_BLINK_MS,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
    // 光晕自己再来一层更慢的呼吸：两个周期错开，才是「在闪」而不是整块一起淡出。
    this.glowPulse = reduced
      ? null
      : scene.tweens.add({
          targets: this.glow,
          alpha: { from: 0.4, to: 1 },
          duration: STAR_GLOW_BLINK_MS,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
    this.pulse?.pause();
    this.glowPulse?.pause();
  }

  get state(): { visible: boolean; x: number; y: number } {
    return { visible: this.visible, x: this.container.x, y: this.container.y };
  }

  /** 钉在目标上方；`point` 是世界坐标（锚点已经按头顶/物件抬高）。 */
  showAt(point: MapPoint): void {
    this.container.setPosition(point.x, point.y);
    if (this.visible) return;
    this.visible = true;
    this.container.setVisible(true);
    this.pulse?.resume();
    this.glowPulse?.resume();
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.container.setVisible(false);
    this.pulse?.pause();
    this.glowPulse?.pause();
  }

  destroy(): void {
    this.pulse?.remove();
    this.glowPulse?.remove();
    this.container.destroy(true);
  }

  private draw(): void {
    const g = this.body;
    g.clear();
    // 深色投影：地砖/干草是浅色，金星直接压上去会糊成一块亮斑。
    g.fillStyle(STAR_SHADOW, 0.45);
    starPath(g, STAR_OUTER, STAR_INNER, STAR_SHADOW_DX, STAR_SHADOW_DY);
    g.fillPath();
    // 亮金填充 + 金色描边（只取主题令牌）。
    g.fillStyle(AVM_THEME.colors.focusRing, 1);
    starPath(g, STAR_OUTER, STAR_INNER);
    g.fillPath();
    g.lineStyle(2.5, AVM_THEME.colors.primary, 0.95);
    starPath(g, STAR_OUTER, STAR_INNER);
    g.strokePath();
    // 一点内芯反光，让星有厚度、不是一枚扁平色块。
    g.fillStyle(AVM_THEME.colors.primaryHover, 0.95);
    g.fillCircle(-2.5, -3.5, 3.1);

    // 外发光：ADD 混合的三层放大星形，叠出一圈金色柔光。
    const glow = this.glow;
    glow.clear();
    for (const [scale, alpha] of [
      [1.52, 0.07],
      [1.3, 0.12],
      [1.14, 0.19],
    ] as const) {
      glow.fillStyle(AVM_THEME.colors.focusRing, alpha);
      starPath(glow, STAR_OUTER * scale, STAR_INNER * scale);
      glow.fillPath();
    }
  }
}

/** 蓝色三角荧光箭头：屏幕层，钉在安全边界上、朝向目标。 */
class QuestEdgeArrow {
  private readonly container: Phaser.GameObjects.Container;
  private readonly body: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly pulse: Phaser.Tweens.Tween | null;
  private readonly glowPulse: Phaser.Tweens.Tween | null;
  private visible = false;

  constructor(scene: Phaser.Scene, reduced: boolean) {
    this.glow = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    this.body = scene.add.graphics();
    this.container = scene.add
      .container(0, 0, [this.glow, this.body])
      .setDepth(SCREEN_LAYERS.questArrow)
      // **屏幕层**：御膳房相机会跟着玩家滚，箭头必须钉在屏幕上。
      .setScrollFactor(0)
      .setVisible(false);
    this.draw();

    this.pulse = reduced
      ? null
      : scene.tweens.add({
          targets: this.body,
          alpha: { from: 1, to: 0.55 },
          duration: ARROW_BLINK_MS,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
    this.glowPulse = reduced
      ? null
      : scene.tweens.add({
          targets: this.glow,
          alpha: { from: 0.35, to: 1 },
          duration: ARROW_GLOW_BLINK_MS,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
    this.pulse?.pause();
    this.glowPulse?.pause();
  }

  get state(): { visible: boolean; x: number; y: number; angle: number } {
    return {
      visible: this.visible,
      x: this.container.x,
      y: this.container.y,
      angle: this.container.rotation,
    };
  }

  /** `at` 是屏幕（设计）坐标；`angle` 指向目标（0 = 正右）。 */
  showAt(at: MapPoint, angle: number): void {
    this.container.setPosition(at.x, at.y);
    this.container.setRotation(angle);
    if (this.visible) return;
    this.visible = true;
    this.container.setVisible(true);
    this.pulse?.resume();
    this.glowPulse?.resume();
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.container.setVisible(false);
    this.pulse?.pause();
    this.glowPulse?.pause();
  }

  destroy(): void {
    this.pulse?.remove();
    this.glowPulse?.remove();
    this.container.destroy(true);
  }

  private draw(): void {
    // 荧光：ADD 混合的三层放大三角，外圈最淡，叠出「灯」的扩散。
    const glow = this.glow;
    glow.clear();
    for (const [scale, alpha] of [
      [ARROW_GLOW_MAX_SCALE, 0.08],
      [1.5, 0.13],
      [1.2, 0.2],
    ] as const) {
      glow.fillStyle(TRACK_SKY, alpha);
      arrowPath(glow, scale);
      glow.fillPath();
    }

    const g = this.body;
    g.clear();
    // 深色垫底：箭头会落在浅色地砖/干草上，也落在暗幕上，两条都要读得清。
    g.fillStyle(TRACK_SKY_DEEP, 0.75);
    arrowPath(g, 1.1);
    g.fillPath();
    // 主体 + 亮边：主色填充、亮色描边才像「荧光条」而不是一块蓝色贴纸。
    g.fillStyle(TRACK_SKY, 0.92);
    arrowPath(g);
    g.fillPath();
    g.lineStyle(2.4, TRACK_SKY_LIGHT, 0.95);
    arrowPath(g);
    g.strokePath();
    // 内芯高光（同形状缩小，偏向尖端）。
    g.fillStyle(TRACK_SKY_LIGHT, 0.6);
    g.beginPath();
    g.moveTo(ARROW_TIP * 0.62, 0);
    g.lineTo(-ARROW_BACK * 0.45, ARROW_HALF * 0.42);
    g.lineTo(-ARROW_BACK * 0.45, -ARROW_HALF * 0.42);
    g.closePath();
    g.fillPath();
  }
}

/** 驱动两态标记的一帧输入。 */
export interface QuestMarkerFrame {
  /** 主角世界坐标（连线起点）。 */
  readonly player: MapPoint;
  /** 追踪目标的世界坐标（脚底/物件中心，用来判「在不在屏幕内」与箭头方向）。 */
  readonly target: MapPoint;
  /** 星标的世界锚点（动态角色抬高到头顶、静态点浮在上方一点）。 */
  readonly anchor: MapPoint;
  /** 主相机：只读 `worldView`（不读 window）。 */
  readonly camera: Phaser.Cameras.Scene2D.Camera;
  /**
   * 设备安全区（设计 px，取 `UIRoot.safeAreaInsets`）。
   *
   * 边界箭头是屏幕层，不经过 Compose 的安全区 padding；不传 = 无安全区（浏览器）。
   */
  readonly safeInsets?: QuestSafeInsets;
}

export type QuestMarkerMode = 'target' | 'edge' | 'hidden';

/** 只读状态：DEV 后门用它断言「现在是星还是箭头」，不靠截图猜。 */
export interface QuestMarkerViewState {
  readonly mode: QuestMarkerMode;
  readonly star: { readonly x: number; readonly y: number } | null;
  readonly arrow: { readonly x: number; readonly y: number; readonly angle: number } | null;
}

/**
 * 两态追踪标记的门面：场景每帧喂一次 `sync()`，它自己决定画哪一个。
 *
 * 场景只负责「该不该显示」（对话/菜单/演出/转场时收掉）与「目标是谁」（任务系统），
 * 「屏幕内还是屏幕外」这条判定不散到场景里。
 */
export class QuestMarkers {
  private readonly star: QuestStar;
  private readonly arrow: QuestEdgeArrow;
  private mode: QuestMarkerMode = 'hidden';
  /** 上一帧的 placement 保留着，给 DEV 读数解释「为什么隐藏」。 */
  private placement: QuestMarkerPlacement = { mode: 'hidden', reason: 'invalid-view' };

  constructor(scene: Phaser.Scene, reduced = false) {
    this.star = new QuestStar(scene, reduced);
    this.arrow = new QuestEdgeArrow(scene, reduced);
  }

  sync(frame: QuestMarkerFrame): void {
    const placement = placeQuestMarker({
      player: frame.player,
      target: frame.target,
      anchor: frame.anchor,
      view: frame.camera.worldView,
      ...(frame.safeInsets ? { safeInsets: frame.safeInsets } : {}),
    });
    this.placement = placement;
    if (placement.mode === 'target') {
      this.mode = 'target';
      this.arrow.hide();
      this.star.showAt(frame.anchor);
      return;
    }
    if (placement.mode === 'edge') {
      this.mode = 'edge';
      this.star.hide();
      this.arrow.showAt(placement.at, placement.angle);
      return;
    }
    this.hide();
  }

  /** 收掉两种标记（对话/菜单/演出/转场/结束/非自由活动时由场景调用）。 */
  hide(): void {
    this.mode = 'hidden';
    this.star.hide();
    this.arrow.hide();
  }

  get state(): QuestMarkerViewState {
    const star = this.star.state;
    const arrow = this.arrow.state;
    return {
      mode: this.mode,
      star: star.visible ? { x: Math.round(star.x), y: Math.round(star.y) } : null,
      arrow: arrow.visible
        ? {
            x: Math.round(arrow.x),
            y: Math.round(arrow.y),
            angle: Math.round(arrow.angle * 1000) / 1000,
          }
        : null,
    };
  }

  /** 为什么现在不画（`too-close` 只用于 DEV 排查，不在界面上出现）。 */
  get hiddenReason(): string | null {
    return this.mode === 'hidden' && this.placement.mode === 'hidden'
      ? this.placement.reason
      : null;
  }

  destroy(): void {
    this.star.destroy();
    this.arrow.destroy();
  }
}
