import Phaser from 'phaser';
import { getViewportPlan } from '../app/viewport';
import { SCREEN_LAYERS } from '../render/layers';
import { addContactShadow } from './fx-kit';
import { portraitMetrics, type PortraitMetrics, type PortraitSide } from './portrait-metrics';

export type { PortraitSide } from './portrait-metrics';

/** 渐隐立绘贴图的前缀：`__avm.portrait.fade.<原 key>`（按需生成一张，全项目复用）。 */
const FADE_TEXTURE_PREFIX = '__avm.portrait.fade.';

/** `FadedTextureRefs` 只需要宿主提供的最小 TextureManager 接口（Phaser.Scene 结构上满足）。 */
export interface FadedTextureHost {
  readonly textures: {
    exists(key: string): boolean;
    remove(key: string): void;
  };
}

/**
 * 渐隐贴图引用计数（纯逻辑，可注入假 Textures 单测）。
 *
 * 同一张渐隐贴图可被多个存活的 PortraitLayer 复用；全部释放后从 TextureManager 移除。
 */
export class FadedTextureRefs {
  private readonly counts = new Map<string, number>();

  retain(derived: string): number {
    const next = (this.counts.get(derived) ?? 0) + 1;
    this.counts.set(derived, next);
    return next;
  }

  release(host: FadedTextureHost, derived: string): number {
    const next = (this.counts.get(derived) ?? 1) - 1;
    if (next > 0) {
      this.counts.set(derived, next);
      return next;
    }
    this.counts.delete(derived);
    if (host.textures.exists(derived)) host.textures.remove(derived);
    return 0;
  }

  count(derived: string): number {
    return this.counts.get(derived) ?? 0;
  }

  get size(): number {
    return this.counts.size;
  }
}

/** 全项目共享的渐隐贴图引用计数。 */
export const fadedTextureRefs = new FadedTextureRefs();

function retainFadedTexture(derived: string): void {
  fadedTextureRefs.retain(derived);
}

function releaseFadedTexture(scene: Phaser.Scene, derived: string): void {
  fadedTextureRefs.release(scene, derived);
}

/**
 * 底边向上渐隐的高度占比（源图高的下面这一截；再往下完全透明）。
 *
 * 立绘是屏幕层贴图、底边落在 `designHeight - 210`：对话面板矮（1–2 行）时底边会露在地图上，
 * 原来是一条硬切的水平线，像贴纸被剪了一刀。渐隐以后人物是「从底部化进去」的。
 */
const FADE_RATIO = 0.26;

/** 脚下投影：宽 = 立绘显示宽 × 该系数；高 = 宽 × 0.26；浓度。 */
const SHADOW_WIDTH_RATIO = 0.72;
const SHADOW_HEIGHT_RATIO = 0.26;
const SHADOW_ALPHA = 0.5;

/**
 * 给一张立绘贴图生成「底边向上渐隐」的版本（canvas 贴图，按 key + 显示尺寸缓存）。
 *
 * 为什么烘进贴图而不是用蒙版：Phaser 4 只剩 `GeometryMask`（二值模板，做不出渐变），
 * 烘一张带 alpha 渐变的贴图在任何渲染器下都成立。alpha 渐变只是一条遮罩（黑 = 只取 alpha），
 * 不往画面上画任何颜色。
 *
 * **按显示尺寸烘**（不是源图 720×900）：画布缓冲固定 720 宽（`plan.scale` = 1），立绘在缓冲里只有
 * 241–313 px 宽，源图那 720 px 本来就是被缩小采样掉的。按显示尺寸烘每张只要约 0.4 MB
 * （canvas + GPU 两份），按源图尺寸则要 2.6 MB ×2——一章里十几张差分就是几十 MB 的差别。
 * 贴图尺寸进 key：换视口（显示尺寸变了）不会拿错。
 */
function ensureFadedTexture(
  scene: Phaser.Scene,
  key: string,
  displayWidth: number,
  displayHeight: number,
): string {
  const width = Math.max(1, Math.round(displayWidth));
  const height = Math.max(1, Math.round(displayHeight));
  const derived = `${FADE_TEXTURE_PREFIX}${key}.${width}x${height}`;
  if (scene.textures.exists(derived)) return derived;
  const source = scene.textures.get(key).getSourceImage() as CanvasImageSource;
  const texture = scene.textures.createCanvas(derived, width, height);
  if (!texture) return key;
  const context = texture.context;
  context.clearRect(0, 0, width, height);
  context.globalCompositeOperation = 'source-over';
  // 2.5× 缩小：用浏览器的 high 质量重采样，别让 bilinear 抽出锯齿。
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, width, height);
  // destination-in：只保留「渐变 alpha」那么浓的像素——上段不透明，往下逐渐化掉。
  context.globalCompositeOperation = 'destination-in';
  const gradient = context.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 1)');
  gradient.addColorStop(1 - FADE_RATIO, 'rgba(0, 0, 0, 1)');
  gradient.addColorStop(1 - FADE_RATIO * 0.5, 'rgba(0, 0, 0, 0.6)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = 'source-over';
  texture.refresh();
  return derived;
}

/**
 * 半身立绘 cut-in。
 *
 * 只在"有人开口"时出场，旁白不出现——这样「有人说话 / 无人说话」在画面上能分得开。
 * 尺寸与站位全部由 `portraitMetrics()` 算（纯逻辑、可单测）：720×900 的透明 PNG
 * 宽度**是改版前的一半**，比例不变，底部对齐、不抢对话面板的位置。
 * 本类只负责建 image、播入场 tween 和呼吸。
 *
 * 2026-12-12「全面美化」：立绘贴在屏幕层、和地图不是同一层，所以补两件让它「站住」的东西：
 * - **底边向上渐隐蒙版**（烘进贴图，见 `ensureFadedTexture`）；
 * - **脚下投影**（`fx-kit` 的 `addContactShadow`，屏幕层、夹在立绘之下），跟着入场 / 收脸一起淡入淡出。
 * 对位、旁白收脸、soft 原地换图、720:900 比例与宽度减半一个字没改。
 */
export class PortraitLayer {
  private readonly scene: Phaser.Scene;
  private readonly reduced: boolean;
  private image: Phaser.GameObjects.Image | null = null;
  /** 脚下投影（屏幕层，depth = `SCREEN_LAYERS.portrait - 1`）。 */
  private shadow: Phaser.GameObjects.Image | null = null;
  private key: string | null = null;
  private breathTween: Phaser.Tweens.Tween | null = null;
  /** 本层引用过的派生渐隐贴图（destroy 时逐一释放引用，避免每换一个说话人/尺寸就永久多一张 0.4MB 画布）。 */
  private readonly fadeTextures = new Set<string>();

  constructor(scene: Phaser.Scene, reduced: boolean) {
    this.scene = scene;
    this.reduced = reduced;
  }

  get currentKey(): string | null {
    return this.key;
  }

  private fadedTexture(key: string, width: number, height: number): string {
    const derived = ensureFadedTexture(this.scene, key, width, height);
    if (derived.startsWith(FADE_TEXTURE_PREFIX) && !this.fadeTextures.has(derived)) {
      this.fadeTextures.add(derived);
      retainFadedTexture(derived);
    }
    return derived;
  }

  /**
   * 显示（同一张已经在场就只做一次呼吸，不重复入场）。
   *
   * `soft` = 同一个人换表情（情绪差分）：原地换贴图，不滑入、不重建、不打断呼吸。
   * 否则每换一次表情，人都要从画面外飞进来一次。
   */
  show(key: string, side: PortraitSide = 'right', options: { soft?: boolean } = {}): void {
    if (!this.scene.textures.exists(key)) return;
    const plan = getViewportPlan();
    const metrics = portraitMetrics(plan, side);

    if (this.key === key && this.image) {
      this.image.setPosition(metrics.anchorX, metrics.baseY);
      this.placeShadow(metrics);
      return;
    }

    if (options.soft === true && this.image) {
      const image = this.image;
      image.setTexture(this.fadedTexture(key, metrics.width, metrics.height));
      image.setDisplaySize(metrics.width, metrics.height);
      image.setPosition(metrics.anchorX, metrics.baseY);
      image.setFlipX(side === 'left');
      this.key = key;
      this.scene.tweens.killTweensOf(image);
      this.placeShadow(metrics);
      if (this.reduced) {
        image.setAlpha(1);
        this.shadow?.setAlpha(SHADOW_ALPHA);
      } else {
        this.scene.tweens.add({
          targets: image,
          alpha: 1,
          y: metrics.baseY,
          duration: 160,
          ease: 'Sine.easeOut',
          onComplete: () => this.startBreath(),
        });
        this.fadeShadow(SHADOW_ALPHA, 160);
        return;
      }
      this.startBreath();
      return;
    }

    if (this.image) this.image.destroy();
    this.stopBreath();
    this.rebuildShadow(metrics);

    const image = this.scene.add
      .image(
        metrics.anchorX,
        metrics.baseY,
        this.fadedTexture(key, metrics.width, metrics.height),
      )
      .setOrigin(0.5, 1)
      // 屏幕层：**不随相机滚动**。御膳房的相机会跟着玩家走，没这行立绘会被滚出画面
      // （2026-11-24 实测：寝室/金殿固定镜头正常，御膳房只剩一条黑边）。
      .setScrollFactor(0)
      .setDepth(SCREEN_LAYERS.portrait)
      .setAlpha(this.reduced ? 1 : 0);
    image.setDisplaySize(metrics.width, metrics.height);
    if (side === 'left') image.setFlipX(true);

    this.image = image;
    this.key = key;

    if (this.reduced) {
      this.startBreath();
      return;
    }

    image.setX(metrics.fromX);
    this.scene.tweens.add({
      targets: image,
      x: metrics.anchorX,
      alpha: 1,
      duration: 220,
      ease: 'Expo.easeOut',
      onComplete: () => this.startBreath(),
    });
    // 投影和立绘一起从画面外滑进来（只淡 alpha 会把它留在 fromX，实测 x 停在 -174）。
    this.fadeShadow(SHADOW_ALPHA, 220, metrics);
  }

  /**
   * 收脸：淡出但**保留 image 对象**（alpha=0、key 置空）。
   *
   * 保留的理由是旁白：2026-11-25 起旁白不挂立绘，旁白结束同一个人再开口时要原地淡回来
   * （`soft`），不能每次从画面外滑进来。换人时 `show()` 会把旧 image 销毁重建。
   */
  hide(ms = 180): void {
    const image = this.image;
    if (!image) return;
    this.stopBreath();
    this.key = null;
    // 入场 / 淡回还没跑完就收脸：先停掉旧 tween，别让两条 tween 抢同一批属性。
    this.scene.tweens.killTweensOf(image);
    if (this.reduced) {
      image.setAlpha(0);
      this.shadow?.setAlpha(0);
      return;
    }
    this.scene.tweens.add({
      targets: image,
      alpha: 0,
      y: image.y + 26,
      duration: ms,
    });
    this.fadeShadow(0, ms);
  }

  destroy(): void {
    this.stopBreath();
    this.image?.destroy();
    this.image = null;
    if (this.shadow) {
      this.scene.tweens.killTweensOf(this.shadow);
      this.shadow.destroy();
      this.shadow = null;
    }
    this.key = null;
    for (const derived of this.fadeTextures) releaseFadedTexture(this.scene, derived);
    this.fadeTextures.clear();
  }

  /** 站立时的呼吸：2px 上下，避免人物像一张贴纸。 */
  private startBreath(): void {
    if (this.reduced || !this.image) return;
    this.stopBreath();
    this.breathTween = this.scene.tweens.add({
      targets: this.image,
      y: this.image.y - 4,
      duration: 1600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private stopBreath(): void {
    this.breathTween?.remove();
    this.breathTween = null;
  }

  /** 投影换人时重建（换了站位那一侧，尺寸跟着新 metrics 走）。 */
  private rebuildShadow(metrics: PortraitMetrics): void {
    if (this.shadow) {
      this.scene.tweens.killTweensOf(this.shadow);
      this.shadow.destroy();
      this.shadow = null;
    }
    const width = metrics.width * SHADOW_WIDTH_RATIO;
    this.shadow = addContactShadow(this.scene, {
      x: metrics.anchorX,
      y: metrics.baseY,
      width,
      height: width * SHADOW_HEIGHT_RATIO,
      alpha: this.reduced ? SHADOW_ALPHA : 0,
      // 夹在出屏箭头（questArrow）之上、立绘之下：投影压在地图上，但永远在立绘脚后面。
      depth: SCREEN_LAYERS.portrait - 1,
    }).setScrollFactor(0);
  }

  /** 投影对齐到当前 metrics（尺寸 + 落点），不动 alpha。 */
  private placeShadow(metrics: PortraitMetrics): void {
    const shadow = this.shadow;
    if (!shadow) return;
    const width = metrics.width * SHADOW_WIDTH_RATIO;
    shadow.setDisplaySize(width, width * SHADOW_HEIGHT_RATIO);
    shadow.setPosition(metrics.anchorX, metrics.baseY);
  }

  /**
   * 投影淡入 / 淡出；传了 `slideTo` 就同时从入场起点滑到落点（与立绘同一条 tween 参数）。
   */
  private fadeShadow(alpha: number, ms: number, slideTo?: PortraitMetrics): void {
    const shadow = this.shadow;
    if (!shadow) return;
    this.scene.tweens.killTweensOf(shadow);
    if (slideTo) {
      shadow.setPosition(slideTo.fromX, slideTo.baseY);
      this.scene.tweens.add({
        targets: shadow,
        x: slideTo.anchorX,
        alpha,
        duration: ms,
        ease: 'Expo.easeOut',
      });
      return;
    }
    this.scene.tweens.add({
      targets: shadow,
      alpha,
      duration: ms,
      ease: 'Sine.easeOut',
    });
  }
}
