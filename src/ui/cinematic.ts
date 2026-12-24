import { resolveReducedMotion, shakeCamera } from '../app/settings';
import type Phaser from 'phaser';
import { getTheme, prefersReducedMotion } from '@phaser-mvvm/phaser';
import { getViewportPlan } from '../app/viewport';
import { SCREEN_LAYERS } from '../render/layers';
import { rgbaColor } from '../theme/avm-tokens';

export const INK = 0x05060a;
export const PAPER = 0xf2efe6;
export const GOLD = 0xd8b76a;
export const MUTED = 0x9b9486;
export const DANGER = 0xc0392b;
/** 战斗里「当前选中目标」的冷绿：比主题 success 亮一档，暗底更醒目。 */
export const SUCCESS = 0x4ade80;

const colorCss = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

export interface SceneTextOptions {
  readonly size: number;
  readonly color?: number;
  readonly align?: 'left' | 'center' | 'right';
  readonly originX?: number;
  readonly originY?: number;
  readonly stroke?: number;
  readonly alpha?: number;
  readonly depth?: number;
  readonly fixedWidth?: number;
  readonly fixedHeight?: number;
  readonly lineSpacing?: number;
  readonly letterSpacing?: number;
  readonly bold?: boolean;
}

/**
 * 开幕剧情里的原生文字。
 *
 * 不把长句烘焙进图片，也不走 Compose 的逐字重排；固定文本盒 + `setResolution`
 * 保证逐字变化时只改字形、不跳版。
 */
export function makeSceneText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  value: string,
  options: SceneTextOptions,
): Phaser.GameObjects.Text {
  const theme = getTheme();
  const style: Phaser.Types.GameObjects.Text.TextStyle = {
    fontFamily: theme.fontFamily,
    fontSize: `${options.size}px`,
    color: colorCss(options.color ?? PAPER),
    align: options.align ?? 'center',
    lineSpacing: options.lineSpacing ?? Math.round(options.size * 0.32),
    stroke: colorCss(INK),
    strokeThickness: options.stroke ?? Math.max(2, Math.round(options.size * 0.09)),
    shadow: {
      offsetX: 0,
      offsetY: 3,
      color: '#000000',
      blur: 10,
      fill: true,
    },
  };
  if (options.bold === true) style.fontStyle = 'bold';

  const obj = scene.add
    .text(x, y, value, style)
    .setOrigin(options.originX ?? 0.5, options.originY ?? 0.5);
  obj.setResolution(getViewportPlan().scale);
  if (options.fixedWidth !== undefined && options.fixedHeight !== undefined) {
    obj.setFixedSize(options.fixedWidth, options.fixedHeight);
  }
  if (options.letterSpacing !== undefined) obj.setLetterSpacing(options.letterSpacing);
  obj.setAlpha(options.alpha ?? 1);
  obj.setDepth(options.depth ?? 10);
  return obj;
}

/**
 * 背景层：双缓冲交叉淡化 + 缓慢 Ken Burns。
 * 同 key 不重复切换；找不到纹理时保留上一张（首张则露出场景底色与静态星野）。
 */
export class CinematicBackdrop {
  private readonly scene: Phaser.Scene;
  private readonly reduced: boolean;
  private layers: Phaser.GameObjects.Image[] = [];
  private currentKey: string | null = null;
  private readonly drift = new Map<Phaser.GameObjects.Image, Phaser.Tweens.Tween>();

  constructor(scene: Phaser.Scene, reduced = prefersReducedMotion()) {
    this.scene = scene;
    this.reduced = reduced;
  }

  show(key: string, fadeMs = 900): void {
    if (this.currentKey === key) return;

    if (!this.scene.textures.exists(key)) {
      // 本地包缺图属于打包错误；这里只保证剧情还能继续读下去。
      console.warn(`[prologue] 缺少背景纹理：${key}`);
      return;
    }
    // 先确认纹理存在再更新 currentKey：否则缺图后补建纹理再 show(key) 会被同 key 早退挡住。
    this.currentKey = key;

    const plan = getViewportPlan();
    const image = this.scene.add
      .image(plan.designWidth / 2, plan.designHeight / 2, key)
      .setOrigin(0.5)
      .setDepth(2)
      .setAlpha(0);
    image.setScale(this.coverScale(image) * 1.06);

    const previous = this.layers;
    this.layers = [image];

    for (const old of previous) {
      this.scene.tweens.add({
        targets: old,
        alpha: 0,
        duration: Math.max(120, fadeMs),
        ease: 'Sine.easeInOut',
        onComplete: () => {
          this.drift.get(old)?.stop();
          this.drift.delete(old);
          old.destroy();
        },
      });
    }

    this.scene.tweens.add({
      targets: image,
      alpha: 1,
      duration: this.reduced ? Math.min(220, fadeMs) : Math.max(120, fadeMs),
      ease: 'Sine.easeInOut',
    });

    if (this.reduced) return;
    const from = image.scaleX;
    const to = from * 1.045;
    const drift = this.scene.tweens.add({
      targets: image,
      scaleX: to,
      scaleY: to,
      duration: 9000,
      ease: 'Sine.easeInOut',
    });
    this.drift.set(image, drift);
  }

  destroy(): void {
    for (const tween of this.drift.values()) tween.stop();
    this.drift.clear();
    for (const layer of this.layers) layer.destroy();
    this.layers = [];
    this.currentKey = null;
  }

  private coverScale(image: Phaser.GameObjects.Image): number {
    const plan = getViewportPlan();
    return Math.max(plan.designWidth / image.width, plan.designHeight / image.height);
  }
}

/** 画面很暗时也能看见的底纹；同时作为缺图兜底。 */
export function addStaticStarfield(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const plan = getViewportPlan();
  const graphics = scene.add.graphics().setDepth(0);
  let seed = 20260907;
  const random = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  graphics.fillStyle(0xdfe6ff, 0.42);
  for (let i = 0; i < 110; i += 1) {
    const x = random() * plan.designWidth;
    const y = random() * plan.designHeight;
    const r = random() > 0.9 ? 1.5 : 0.9;
    graphics.fillCircle(x, y, r);
  }
  return graphics;
}

/**
 * 上下轻压 + 暗角。用 Canvas 纹理，避免硬边矩形。
 *
 * 2026-12-12 美化：下半屏原来压到 0.86–0.97（再叠暗角几乎全黑），夜空那张的**城市剪影根本看不见**。
 * 现在只做轻压（底部 0.34），把「白字可读」交给主文字自己的衬底带（`addTextBacking`）与遮幅
 * （`addLetterbox`）：亮色校园图上白字坐在衬底带里，夜空剪影在带子下面照常透出来。
 */
export function addCinematicScrim(scene: Phaser.Scene): void {
  const plan = getViewportPlan();
  const { designWidth: w, designHeight: h } = plan;
  const scrimKey = `__avm.cine.scrim.${h}`;

  if (!scene.textures.exists(scrimKey)) {
    const texture = scene.textures.createCanvas(scrimKey, 8, h);
    if (texture) {
      const ctx = texture.context;
      const gradient = ctx.createLinearGradient(0, 0, 0, h);
      for (const [stop, alpha] of SCRIM_STOPS) gradient.addColorStop(stop, rgbaColor(INK, alpha));
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 8, h);
      texture.refresh();
    }
  }

  if (scene.textures.exists(scrimKey)) {
    scene.add
      .image(0, 0, scrimKey)
      .setOrigin(0, 0)
      .setDisplaySize(w, h)
      .setDepth(4);
  }

  const vignetteKey = '__avm.cine.vignette';
  if (!scene.textures.exists(vignetteKey)) {
    const texture = scene.textures.createCanvas(vignetteKey, 256, 256);
    if (texture) {
      const ctx = texture.context;
      const gradient = ctx.createRadialGradient(128, 128, 32, 128, 128, 128);
      for (const [stop, alpha] of VIGNETTE_STOPS) gradient.addColorStop(stop, rgbaColor(INK, alpha));
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 256, 256);
      texture.refresh();
    }
  }

  if (scene.textures.exists(vignetteKey)) {
    scene.add
      .image(w / 2, h / 2, vignetteKey)
      .setDisplaySize(w, h)
      .setDepth(5)
      .setAlpha(0.9);
  }
}

/** 纵向轻压的色标（归一化位置 → 墨色不透明度）：中段几乎不压，底部只压到 0.34。 */
const SCRIM_STOPS: readonly (readonly [number, number])[] = [
  [0, 0.46],
  [0.14, 0.05],
  [0.5, 0],
  [0.66, 0.1],
  [0.82, 0.22],
  [1, 0.34],
];

/** 暗角的色标：只压四角与边缘（原来边缘 0.78，底边中心叠上去把剪影吃掉了）。 */
const VIGNETTE_STOPS: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.7, 0.03],
  [1, 0.5],
];

export interface LetterboxOptions {
  /** 上遮幅高（设计 px）；0 = 不画。默认 84（正好托住右上角两个图标按钮）。 */
  readonly top?: number;
  /** 下遮幅高（设计 px）；0 = 不画。默认 72（「点击继续」坐在里面）。 */
  readonly bottom?: number;
  /** 遮幅朝画面内那条羽化带的高度；默认 56。 */
  readonly feather?: number;
  /** 深度；默认 `SCREEN_LAYERS.letterbox`。 */
  readonly depth?: number;
}

/**
 * 上下遮幅（电影画幅）：两条墨色边 + 朝画面内的一条渐隐羽化。
 *
 * 屏幕层：`setScrollFactor(0)`，depth 默认 `SCREEN_LAYERS.letterbox`（压在世界 / 立绘之上、Compose UI 之下）。
 * 纯静态构图，reduced 与非 reduced 一致。返回 Container（最多 4 个子对象），由调用方 `destroy()`。
 */
export function addLetterbox(
  scene: Phaser.Scene,
  options: LetterboxOptions = {},
): Phaser.GameObjects.Container {
  const plan = getViewportPlan();
  const { designWidth: w, designHeight: h } = plan;
  const top = Math.max(0, Math.round(options.top ?? 84));
  const bottom = Math.max(0, Math.round(options.bottom ?? 72));
  const feather = Math.max(0, Math.round(options.feather ?? 56));
  const depth = options.depth ?? SCREEN_LAYERS.letterbox;
  const children: Phaser.GameObjects.GameObject[] = [];

  const fadeKey = (down: boolean): string => `__avm.cine.letterbox.${down ? 'down' : 'up'}`;
  const ensureFade = (down: boolean): string | null => {
    const key = fadeKey(down);
    if (scene.textures.exists(key)) return key;
    const texture = scene.textures.createCanvas(key, 4, 64);
    if (!texture) return null;
    const ctx = texture.context;
    const gradient = ctx.createLinearGradient(0, 0, 0, 64);
    // down：顶边不透明 → 底边透明（上遮幅朝下羽化）；up 相反（下遮幅朝上羽化）。
    for (let i = 0; i <= 8; i += 1) {
      const t = i / 8;
      const alpha = 0.6 * Math.pow(down ? 1 - t : t, 1.4);
      gradient.addColorStop(t, rgbaColor(INK, alpha));
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 4, 64);
    texture.refresh();
    return key;
  };

  if (top > 0) {
    children.push(scene.add.rectangle(0, 0, w, top, INK, 0.94).setOrigin(0, 0));
    const key = feather > 0 ? ensureFade(true) : null;
    if (key) {
      children.push(scene.add.image(0, top, key).setOrigin(0, 0).setDisplaySize(w, feather));
    }
  }
  if (bottom > 0) {
    children.push(scene.add.rectangle(0, h - bottom, w, bottom, INK, 0.94).setOrigin(0, 0));
    const key = feather > 0 ? ensureFade(false) : null;
    if (key) {
      children.push(
        scene.add.image(0, h - bottom - feather, key).setOrigin(0, 0).setDisplaySize(w, feather),
      );
    }
  }

  return scene.add.container(0, 0, children).setDepth(depth).setScrollFactor(0);
}

export interface TextBackingOptions {
  /** 衬底带的上沿 / 下沿（设计 y）。 */
  readonly top: number;
  readonly bottom: number;
  /** 带中段的峰值不透明度；默认 0.62。 */
  readonly peak?: number;
  /** 深度；默认 `SCREEN_LAYERS.letterbox - 1`（夹在速度线层与遮幅之间）。 */
  readonly depth?: number;
}

/**
 * 主文字的衬底带：一条上下都渐隐的墨底带，只托住文字那一段。
 *
 * 以前白字直接压在画面上，靠整屏下半部压黑保证可读；现在衬底带**只盖文字这一段**，
 * 带子下面（城市剪影、地面）照常透出来。屏幕层（`setScrollFactor(0)`），静态。
 * 返回的 Image 由调用方 `destroy()`。
 */
export function addTextBacking(
  scene: Phaser.Scene,
  options: TextBackingOptions,
): Phaser.GameObjects.Image | null {
  const plan = getViewportPlan();
  const peak = Math.min(1, Math.max(0, options.peak ?? 0.62));
  const key = `__avm.cine.backing.${peak.toFixed(2)}`;
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, 8, 128);
    if (texture) {
      const ctx = texture.context;
      const gradient = ctx.createLinearGradient(0, 0, 0, 128);
      gradient.addColorStop(0, rgbaColor(INK, 0));
      gradient.addColorStop(0.24, rgbaColor(INK, peak));
      gradient.addColorStop(0.76, rgbaColor(INK, peak));
      gradient.addColorStop(1, rgbaColor(INK, 0));
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 8, 128);
      texture.refresh();
    }
  }
  if (!scene.textures.exists(key)) return null;
  const height = Math.max(1, options.bottom - options.top);
  return scene.add
    .image(0, options.top, key)
    .setOrigin(0, 0)
    .setDisplaySize(plan.designWidth, height)
    .setScrollFactor(0)
    .setDepth(options.depth ?? SCREEN_LAYERS.letterbox - 1);
}

export interface SparkOptions {
  readonly count?: number;
  readonly color?: number;
  readonly depth?: number;
  readonly speed?: number;
  readonly alpha?: number;
  readonly reduced?: boolean;
}

/** 梦境/星尘浮点：一张 Graphics 逐帧重绘，不占额外纹理。 */
export class SparkField {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly dots: { x: number; y: number; r: number; speed: number; phase: number }[] = [];
  private readonly reduced: boolean;
  private readonly color: number;
  private readonly alpha: number;
  private elapsed = 0;

  constructor(scene: Phaser.Scene, options: SparkOptions = {}) {
    const plan = getViewportPlan();
    const count = options.count ?? 38;
    this.reduced = options.reduced ?? prefersReducedMotion();
    this.color = options.color ?? 0xdfe6ff;
    this.alpha = options.alpha ?? 0.48;

    let seed = 7241;
    const random = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i += 1) {
      this.dots.push({
        x: random() * plan.designWidth,
        y: random() * plan.designHeight,
        r: 0.8 + random() * 1.8,
        speed: 5 + random() * 16,
        phase: random() * Math.PI * 2,
      });
    }

    this.graphics = scene.add.graphics().setDepth(options.depth ?? 6);
    this.draw();
  }

  update(deltaMs: number): void {
    if (this.reduced) return;
    const plan = getViewportPlan();
    this.elapsed += deltaMs;
    for (const dot of this.dots) {
      dot.y -= (dot.speed * deltaMs) / 1000;
      if (dot.y < -4) {
        dot.y = plan.designHeight + 4;
        dot.x = (dot.x + 137.3) % plan.designWidth;
      }
    }
    this.draw();
  }

  setAlpha(alpha: number): void {
    this.graphics.setAlpha(alpha);
  }

  destroy(): void {
    this.graphics.destroy();
  }

  private draw(): void {
    this.graphics.clear();
    for (const dot of this.dots) {
      const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.elapsed / 900 + dot.phase));
      this.graphics.fillStyle(this.color, this.alpha * twinkle);
      this.graphics.fillCircle(dot.x, dot.y, dot.r);
    }
  }
}

/** 开场流星：局部拖尾 + 头点，沿对角线掠过。 */
export class MeteorSweep {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly reduced: boolean;

  constructor(scene: Phaser.Scene, reduced = prefersReducedMotion()) {
    this.scene = scene;
    this.reduced = reduced;
    const plan = getViewportPlan();
    const graphics = scene.add.graphics();
    for (let i = 0; i < 7; i += 1) {
      const reach = 18 + i * 15;
      graphics.lineStyle(Math.max(1, 5 - i * 0.6), PAPER, 0.18 - i * 0.02);
      graphics.beginPath();
      graphics.moveTo(0, 0);
      graphics.lineTo(-reach, -reach * 0.42);
      graphics.strokePath();
    }
    graphics.fillStyle(PAPER, 0.96);
    graphics.fillCircle(0, 0, 3.2);
    graphics.fillStyle(PAPER, 0.18);
    graphics.fillCircle(0, 0, 10);

    this.container = scene.add
      .container(plan.designWidth * 0.12, plan.designHeight * 0.1, [graphics])
      .setDepth(8)
      .setAlpha(0);
  }

  play(): void {
    const plan = getViewportPlan();
    if (this.reduced) {
      this.container.setPosition(plan.designWidth * 0.54, plan.designHeight * 0.2).setAlpha(0);
      this.scene.tweens.add({
        targets: this.container,
        alpha: 0.55,
        duration: 500,
        yoyo: true,
        hold: 700,
      });
      return;
    }

    this.scene.tweens.add({
      targets: this.container,
      x: plan.designWidth * 0.86,
      y: plan.designHeight * 0.36,
      alpha: 1,
      duration: 1300,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        this.scene.tweens.add({
          targets: this.container,
          alpha: 0,
          duration: 420,
          ease: 'Sine.easeOut',
        });
      },
    });
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.container);
    this.container.destroy(true);
  }
}

/** 白闪：换图/灾难段落的电影切点。 */
export function flashScreen(
  scene: Phaser.Scene,
  options: { color?: number; alpha?: number; duration?: number; reduced?: boolean } = {},
): void {
  const reduced = options.reduced ?? prefersReducedMotion();
  if (reduced) return;
  const plan = getViewportPlan();
  const rect = scene.add
    .rectangle(0, 0, plan.designWidth, plan.designHeight, options.color ?? PAPER, 1)
    .setOrigin(0, 0)
    .setDepth(20)
    .setAlpha(0);
  scene.tweens.add({
    targets: rect,
    alpha: options.alpha ?? 0.42,
    duration: Math.max(80, (options.duration ?? 460) * 0.35),
    yoyo: true,
    ease: 'Sine.easeOut',
    onComplete: () => rect.destroy(),
  });
}

export function shakeScreen(scene: Phaser.Scene, reduced = prefersReducedMotion()): void {
  if (reduced) return;
  shakeCamera(scene.cameras.main, 420, 0.0035);
}

/** 「无声的战争」叠加：红脉冲 + 扫描线 + 逐个亮起的电子眼。 */
export class WarOverlay {
  private readonly scene: Phaser.Scene;
  private readonly reduced: boolean;
  private readonly pulse: Phaser.GameObjects.Rectangle;
  private readonly scanline: Phaser.GameObjects.Rectangle;
  private readonly eyes: Phaser.GameObjects.Graphics;
  private readonly eyePositions: { x: number; y: number; r: number }[] = [];
  private readonly tweens: Phaser.Tweens.Tween[] = [];
  private eyeTimer: Phaser.Time.TimerEvent | null = null;
  private litEyes = 0;

  constructor(scene: Phaser.Scene, reduced = resolveReducedMotion()) {
    this.scene = scene;
    this.reduced = reduced;
    const plan = getViewportPlan();
    const { designWidth: w, designHeight: h } = plan;

    this.pulse = scene.add
      .rectangle(0, 0, w, h, DANGER, 1)
      .setOrigin(0, 0)
      .setDepth(6)
      .setAlpha(0);
    this.scanline = scene.add
      .rectangle(0, -4, w, 3, DANGER, 0.22)
      .setOrigin(0, 0)
      .setDepth(7);
    this.eyes = scene.add.graphics().setDepth(7);

    const points: readonly [number, number, number][] = [
      [0.19, 0.34, 3.2],
      [0.3, 0.28, 2.4],
      [0.72, 0.31, 3.6],
      [0.81, 0.45, 2.8],
      [0.64, 0.56, 2.2],
      [0.38, 0.49, 2.6],
    ];
    for (const [x, y, r] of points) {
      this.eyePositions.push({ x: x * w, y: y * h, r });
    }
    this.stop();
  }

  start(): void {
    this.stop();
    if (this.reduced) {
      /**
       * 减弱动效：保留信息层——六只电子眼一次静态点亮；关掉红脉冲、扫描线与逐只亮起的计时器。
       * 否则 reduced 下仍有循环 alpha 闪烁 + 6.2s 循环位移，违背「只留淡入淡出与文案」。
       */
      this.pulse.setVisible(false);
      this.scanline.setVisible(false);
      this.eyes.setVisible(true);
      this.litEyes = this.eyePositions.length;
      this.drawEyes();
      return;
    }
    this.pulse.setVisible(true).setAlpha(0);
    this.scanline.setVisible(true).setPosition(0, -4);
    this.eyes.setVisible(true);
    this.litEyes = 0;
    this.drawEyes();

    this.tweens.push(
      this.scene.tweens.add({
        targets: this.pulse,
        alpha: 0.11,
        duration: 1100,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      }),
    );
    this.tweens.push(
      this.scene.tweens.add({
        targets: this.scanline,
        y: getViewportPlan().designHeight + 4,
        duration: 6200,
        repeat: -1,
        ease: 'Linear',
      }),
    );

    this.eyeTimer = this.scene.time.addEvent({
      delay: 320,
      repeat: this.eyePositions.length - 1,
      callback: () => {
        this.litEyes = Math.min(this.eyePositions.length, this.litEyes + 1);
        this.drawEyes();
      },
    });
  }

  stop(): void {
    this.eyeTimer?.remove();
    this.eyeTimer = null;
    for (const tween of this.tweens) tween.stop();
    this.tweens.length = 0;
    this.pulse.setVisible(false).setAlpha(0);
    this.scanline.setVisible(false);
    this.eyes.setVisible(false);
  }

  destroy(): void {
    this.stop();
    this.pulse.destroy();
    this.scanline.destroy();
    this.eyes.destroy();
  }

  private drawEyes(): void {
    this.eyes.clear();
    for (const [index, eye] of this.eyePositions.entries()) {
      if (index >= this.litEyes) break;
      this.eyes.fillStyle(DANGER, 0.12);
      this.eyes.fillCircle(eye.x, eye.y, eye.r * 3.2);
      this.eyes.fillStyle(0xf26b5e, 0.82);
      this.eyes.fillCircle(eye.x, eye.y, eye.r);
    }
  }
}

/** 最后的日期/校名卡：金线展开 + 两行错峰淡入（+ 可选副标题）。 */
export class TitleCard {
  private readonly scene: Phaser.Scene;
  private readonly reduced: boolean;
  private readonly container: Phaser.GameObjects.Container;
  private readonly rule: Phaser.GameObjects.Rectangle;
  private readonly date: Phaser.GameObjects.Text;
  private readonly school: Phaser.GameObjects.Text;
  /** 副标题（可选）：不传就不显示——寝室 / 御膳房的章节卡不带副标题，行为不变。 */
  private readonly subtitle: Phaser.GameObjects.Text;
  private readonly subtitleText: string;

  constructor(
    scene: Phaser.Scene,
    options: {
      depth?: number;
      screenSpace?: boolean;
      subtitle?: string;
      y?: number;
      reduced?: boolean;
    } = {},
  ) {
    this.scene = scene;
    this.reduced = options.reduced ?? resolveReducedMotion();
    const plan = getViewportPlan();
    this.subtitleText = options.subtitle ?? '';
    this.container = scene.add
      .container(plan.designWidth / 2, options.y ?? plan.designHeight * 0.7)
      .setDepth(options.depth ?? 12)
      .setAlpha(0)
      .setVisible(false);
    if (options.screenSpace === true) this.container.setScrollFactor(0);

    this.rule = scene.add
      .rectangle(0, 0, 520, 3, GOLD, 1)
      .setOrigin(0.5, 0.5)
      .setScale(0, 1);
    this.date = makeSceneText(scene, 0, 52, '', {
      size: 34,
      color: GOLD,
      letterSpacing: 4,
      originX: 0.5,
      originY: 0.5,
      depth: 0,
      alpha: 0,
    });
    this.school = makeSceneText(scene, 0, 122, '', {
      size: 44,
      color: PAPER,
      letterSpacing: 2,
      originX: 0.5,
      originY: 0.5,
      depth: 0,
      alpha: 0,
    });
    // 副标题：24px 鎏金、字距拉开，压在校名下面（卡片件的「标题 + 副标题」同一种关系）。
    this.subtitle = makeSceneText(scene, 0, 184, '', {
      size: 24,
      color: GOLD,
      letterSpacing: 6,
      originX: 0.5,
      originY: 0.5,
      depth: 0,
      alpha: 0,
    });
    this.container.add([this.rule, this.date, this.school, this.subtitle]);
    if (options.screenSpace === true) {
      this.rule.setScrollFactor(0);
      this.date.setScrollFactor(0);
      this.school.setScrollFactor(0);
      this.subtitle.setScrollFactor(0);
    }
  }

  show(lines: readonly string[]): void {
    this.date.setText(lines[0] ?? '');
    this.school.setText(lines[1] ?? '');
    this.subtitle.setText(this.subtitleText);
    this.container.setVisible(true).setAlpha(1);
    if (this.reduced) {
      /**
       * 减弱动效：只淡入——金线直接是一整条、三行字直接落在终位，不做 scaleX 展开与 y 上浮。
       * （旧实现把位移与展开一起播，reduced 下实测 dateY 62→52、ruleScaleX 0.64→1。）
       */
      this.rule.setScale(1, 1).setAlpha(0);
      this.date.setAlpha(0).setY(52);
      this.school.setAlpha(0).setY(122);
      this.subtitle.setAlpha(0).setY(184);
      this.scene.tweens.add({ targets: this.rule, alpha: 1, duration: 260, ease: 'Sine.easeOut' });
      this.scene.tweens.add({
        targets: this.date,
        alpha: 1,
        delay: 80,
        duration: 260,
        ease: 'Sine.easeOut',
      });
      this.scene.tweens.add({
        targets: this.school,
        alpha: 1,
        delay: 160,
        duration: 260,
        ease: 'Sine.easeOut',
      });
      if (this.subtitleText !== '') {
        this.scene.tweens.add({
          targets: this.subtitle,
          alpha: 0.92,
          delay: 240,
          duration: 260,
          ease: 'Sine.easeOut',
        });
      }
      return;
    }
    this.date.setAlpha(0).setY(62);
    this.school.setAlpha(0).setY(132);
    this.subtitle.setAlpha(0).setY(194);
    this.rule.setScale(0, 1);

    this.scene.tweens.add({
      targets: this.rule,
      scaleX: 1,
      duration: 700,
      ease: 'Cubic.easeOut',
    });
    this.scene.tweens.add({
      targets: this.date,
      alpha: 1,
      y: 52,
      delay: 220,
      duration: 520,
      ease: 'Sine.easeOut',
    });
    this.scene.tweens.add({
      targets: this.school,
      alpha: 1,
      y: 122,
      delay: 420,
      duration: 560,
      ease: 'Sine.easeOut',
    });
    if (this.subtitleText !== '') {
      this.scene.tweens.add({
        targets: this.subtitle,
        alpha: 0.92,
        y: 184,
        delay: 620,
        duration: 560,
        ease: 'Sine.easeOut',
      });
    }
  }

  hide(): void {
    this.scene.tweens.add({
      targets: this.container,
      alpha: 0,
      duration: this.reduced ? 140 : 260,
      ease: 'Sine.easeInOut',
      onComplete: () => this.container.setVisible(false),
    });
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.killTweensOf(this.rule);
    this.scene.tweens.killTweensOf(this.date);
    this.scene.tweens.killTweensOf(this.school);
    this.scene.tweens.killTweensOf(this.subtitle);
    this.container.destroy(true);
  }
}
