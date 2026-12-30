import { shakeCamera } from '../app/settings';
import Phaser from 'phaser';
import { getViewportPlan } from '../app/viewport';
import { LAYERS } from '../render/layers';
import { hashSeed, mulberry32 } from '../dev/random';
import { AVM_THEME } from '../theme/theme';
import { CARD_TOKENS, rgbaColor } from '../theme/avm-tokens';
import type { DialogueFx } from '../story/dialogue';

/**
 * 全屏剧情 CG 层。
 *
 * 职责：只负责「显示/隐藏一张 CG + 轻量镜头特效」。
 * 不读剧情、不判断对话，场景在 line cue 里调用 `show()` / `hide()`。
 * depth 固定取 `LAYERS.cg`，保证盖住地图与角色；Compose UI 在它之上。
 *
 * 2026-12-12「全面美化」——**A 级插画与 B 级游戏内要分得开**（`docs/ART-STYLE.md` §1.1：
 * 「CG 用扫描线/颗粒与游戏内区分」）。`show()` 现在在 CG 图之上再叠一层「分级层」：
 * - **扫描线**：每 4 设计 px 一道墨色细线，缓慢下滚；
 * - **颗粒**：seed 固定的噪点贴图，按步进跳动（胶片感）；
 * - **上下遮幅**：墨色画框 + 2px 鎏金细线，和探索的「舞台框」同一套语言（不是黑边）。
 *
 * 守则：分级层全部夹在 `LAYERS.cg` 之上、屏幕层（`SCREEN_LAYERS.*`）与 Compose UI 之下；
 * 不碰 `cameras.main.zoom`；reduced（`prefers-reduced-motion` / 游戏内「动效：减弱」）下
 * 扫描线不滚、颗粒不跳、镜头不推拉，**只留淡入淡出**。
 * 对象预算：CG 图 1 + 分级容器 1 + 容器内 6 = 8 个 GameObject（`FX_MAX_OBJECTS` 40 以内）。
 */

/** 扫描线贴图：周期 4 设计 px（1 道墨线 + 3 行透明）。 */
const SCANLINE_TEXTURE = '__avm.cg.scanlines';
const SCANLINE_PERIOD = 4;
const SCANLINE_ALPHA = 0.2;
const SCANLINE_ROLL_MS = 900;

/** 颗粒贴图：128×128 的 seed 固定噪点；按步进跳动。 */
const GRAIN_TEXTURE = '__avm.cg.grain';
const GRAIN_SIZE = 128;
const GRAIN_DARK_ALPHA = 0.16;
const GRAIN_LIGHT_ALPHA = 0.09;
const GRAIN_JITTER_MS = 640;
const GRAIN_JITTER_STEPS = 8;

/** 上下遮幅占设计高的比例；金线粗细（设计 px）。 */
const LETTERBOX_RATIO = 0.085;
const LETTERBOX_ALPHA = 0.94;
const LETTERBOX_RULE = 2;
const LETTERBOX_RULE_ALPHA = 0.6;

/** 分级层 depth：夹在 CG 图（`LAYERS.cg`）之上、屏幕层与 Compose UI 之下。 */
const GRADE_DEPTH = LAYERS.cg + 1;

function channels(color: number): readonly [number, number, number] {
  return [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff];
}

/** 扫描线贴图（1×4 的小画布，由 TileSprite 平铺满屏）。 */
function ensureScanlineTexture(scene: Phaser.Scene): string | null {
  if (scene.textures.exists(SCANLINE_TEXTURE)) return SCANLINE_TEXTURE;
  const texture = scene.textures.createCanvas(SCANLINE_TEXTURE, 1, SCANLINE_PERIOD);
  if (!texture) return null;
  const context = texture.context;
  context.clearRect(0, 0, 1, SCANLINE_PERIOD);
  context.fillStyle = rgbaColor(AVM_THEME.colors.background, SCANLINE_ALPHA);
  context.fillRect(0, 0, 1, 1);
  texture.refresh();
  return SCANLINE_TEXTURE;
}

/**
 * 颗粒贴图：逐像素噪点（暗点压一点、亮点提一点），随机走固定 seed（`src/dev/random.ts`），
 * 同一局重播 / 同一张截图颗粒一致，不碰 `Math.random()`。颜色只取主题的墨色 / 宣纸白。
 */
function ensureGrainTexture(scene: Phaser.Scene): string | null {
  if (scene.textures.exists(GRAIN_TEXTURE)) return GRAIN_TEXTURE;
  const texture = scene.textures.createCanvas(GRAIN_TEXTURE, GRAIN_SIZE, GRAIN_SIZE);
  if (!texture) return null;
  const context = texture.context;
  const image = context.createImageData(GRAIN_SIZE, GRAIN_SIZE);
  const random = mulberry32(hashSeed('avm.cg.grain'));
  const dark = channels(AVM_THEME.colors.background);
  const light = channels(AVM_THEME.colors.text);
  for (let index = 0; index < GRAIN_SIZE * GRAIN_SIZE; index += 1) {
    const value = random();
    const isDark = value < 0.5;
    const [r, g, b] = isDark ? dark : light;
    const strength = isDark ? (0.5 - value) * 2 : (value - 0.5) * 2;
    const offset = index * 4;
    image.data[offset] = r;
    image.data[offset + 1] = g;
    image.data[offset + 2] = b;
    image.data[offset + 3] = Math.round(255 * strength * (isDark ? GRAIN_DARK_ALPHA : GRAIN_LIGHT_ALPHA));
  }
  context.putImageData(image, 0, 0);
  texture.refresh();
  return GRAIN_TEXTURE;
}

export class CgOverlay {
  private readonly scene: Phaser.Scene;
  private readonly reduced: boolean;
  private image: Phaser.GameObjects.Image | null = null;
  private key: string | null = null;
  /** 分级层（扫描线 / 颗粒 / 上下遮幅）装在一个容器里，一起淡入淡出。 */
  private grade: Phaser.GameObjects.Container | null = null;
  /** 分级层里带循环 tween 的子对象（收脸 / 销毁时要一并 kill）。 */
  private gradeTweens: Phaser.GameObjects.GameObject[] = [];

  constructor(scene: Phaser.Scene, reduced = false) {
    this.scene = scene;
    this.reduced = reduced;
  }

  get currentKey(): string | null {
    return this.key;
  }

  show(key: string, fx?: DialogueFx): void {
    if (this.key !== key) {
      if (!this.scene.textures.exists(key)) {
        console.warn(`[cg] 缺少纹理：${key}`);
        // 目标 CG 缺图时不能把上一张继续挂在屏幕上（会当成新 CG 演完）；收掉旧图并复位 key，
        // 这样纹理补建后再 show(key) 仍能重试成功。
        if (this.image) this.hide();
        return;
      }
      const plan = getViewportPlan();
      const image = this.scene.add
        .image(plan.designWidth / 2, plan.designHeight / 2, key)
        .setDepth(LAYERS.cg)
        .setScrollFactor(0)
        .setAlpha(0);
      const cover = Math.max(plan.designWidth / image.width, plan.designHeight / image.height);
      image.setScale(cover * 1.02);

      const previous = this.image;
      this.image = image;
      this.key = key;

      if (previous && previous !== image) {
        this.scene.tweens.add({
          targets: previous,
          alpha: 0,
          duration: this.reduced ? 80 : 260,
          onComplete: () => previous.destroy(),
        });
      }
      this.scene.tweens.add({
        targets: image,
        alpha: 1,
        duration: this.reduced ? 80 : 420,
        ease: 'Sine.easeOut',
      });
      if (!this.reduced) {
        this.scene.tweens.add({
          targets: image,
          scaleX: cover * 1.06,
          scaleY: cover * 1.06,
          duration: 6200,
          ease: 'Sine.easeInOut',
        });
      }
      this.showGrade();
    }

    this.applyFx(fx);
  }

  hide(): void {
    const image = this.image;
    if (!image) return;
    this.image = null;
    this.key = null;
    const ms = this.reduced ? 80 : 240;
    this.scene.tweens.add({
      targets: image,
      alpha: 0,
      duration: ms,
      onComplete: () => image.destroy(),
    });
    this.fadeOutGrade(ms);
  }

  destroy(): void {
    if (this.image) {
      this.scene.tweens.killTweensOf(this.image);
      this.image.destroy();
    }
    this.image = null;
    this.key = null;
    if (this.grade) {
      this.scene.tweens.killTweensOf([this.grade, ...this.gradeTweens]);
      this.grade.destroy(true);
    }
    this.grade = null;
    this.gradeTweens = [];
  }

  /**
   * 分级层出现：第一次 `show()` 时建，之后换图不重建（分级层钉在屏幕上，CG 图自己在下面推拉）。
   * 正在淡出（`hide()` 还没跑完）就又 `show()`：停掉淡出、原地淡回来。
   */
  private showGrade(): void {
    const plan = getViewportPlan();
    const { designWidth: width, designHeight: height } = plan;
    const fadeMs = this.reduced ? 80 : 420;
    if (this.grade === null) {
      const children: Phaser.GameObjects.GameObject[] = [];
      const tiles: Phaser.GameObjects.GameObject[] = [];
      const centerX = width / 2;
      const centerY = height / 2;

      const grainKey = ensureGrainTexture(this.scene);
      if (grainKey !== null) {
        const grain = this.scene.add.tileSprite(centerX, centerY, width, height, grainKey);
        children.push(grain);
        tiles.push(grain);
      }
      const scanKey = ensureScanlineTexture(this.scene);
      if (scanKey !== null) {
        const scanlines = this.scene.add.tileSprite(centerX, centerY, width, height, scanKey);
        children.push(scanlines);
        tiles.push(scanlines);
      }

      // 上下遮幅：墨色画框 + 贴内侧的鎏金细线（探索的「舞台框」同一套语言）。
      const bar = Math.round(height * LETTERBOX_RATIO);
      const ink = AVM_THEME.colors.background;
      children.push(
        this.scene.add.rectangle(0, 0, width, bar, ink, LETTERBOX_ALPHA).setOrigin(0, 0),
        this.scene.add.rectangle(0, height - bar, width, bar, ink, LETTERBOX_ALPHA).setOrigin(0, 0),
        this.scene.add
          .rectangle(0, bar, width, LETTERBOX_RULE, CARD_TOKENS.gold, LETTERBOX_RULE_ALPHA)
          .setOrigin(0, 0),
        this.scene.add
          .rectangle(
            0,
            height - bar - LETTERBOX_RULE,
            width,
            LETTERBOX_RULE,
            CARD_TOKENS.gold,
            LETTERBOX_RULE_ALPHA,
          )
          .setOrigin(0, 0),
      );

      this.grade = this.scene.add
        .container(0, 0, children)
        .setDepth(GRADE_DEPTH)
        .setScrollFactor(0)
        .setAlpha(0);
      this.gradeTweens = tiles;
    }

    this.scene.tweens.killTweensOf([this.grade, ...this.gradeTweens]);
    this.scene.tweens.add({
      targets: this.grade,
      alpha: 1,
      duration: fadeMs,
      ease: 'Sine.easeOut',
    });
    if (this.reduced) return;

    const [grain, scanlines] = this.gradeTweens;
    if (grain) {
      // 颗粒按步进跳：一个周期正好是贴图边长（128），跳回 0 时画面与起点一致，无缝。
      this.scene.tweens.add({
        targets: grain,
        tilePositionX: { from: 0, to: GRAIN_SIZE },
        tilePositionY: { from: 0, to: GRAIN_SIZE },
        duration: GRAIN_JITTER_MS,
        ease: 'Stepped',
        easeParams: [GRAIN_JITTER_STEPS],
        repeat: -1,
      });
    }
    if (scanlines) {
      this.scene.tweens.add({
        targets: scanlines,
        tilePositionY: { from: 0, to: SCANLINE_PERIOD },
        duration: SCANLINE_ROLL_MS,
        ease: 'Linear',
        repeat: -1,
      });
    }
  }

  /** 分级层跟着 CG 一起淡出并销毁。 */
  private fadeOutGrade(ms: number): void {
    const grade = this.grade;
    if (!grade) return;
    this.grade = null;
    const tiles = this.gradeTweens;
    this.gradeTweens = [];
    this.scene.tweens.killTweensOf([grade, ...tiles]);
    this.scene.tweens.add({
      targets: grade,
      alpha: 0,
      duration: ms,
      onComplete: () => grade.destroy(true),
    });
  }

  private applyFx(fx: DialogueFx | undefined): void {
    if (fx === undefined) return;
    if (fx === 'flash') {
      if (!this.reduced) this.scene.cameras.main.flash(240, 255, 255, 255);
      return;
    }
    if (fx === 'shake') {
      if (!this.reduced) shakeCamera(this.scene.cameras.main, 140, 0.004);
      return;
    }
    if (fx === 'glitch') this.glitch();
  }

  private glitch(): void {
    const image = this.image;
    if (!image || this.reduced) return;
    this.scene.tweens.add({
      targets: image,
      x: image.x + 5,
      alpha: 0.72,
      duration: 55,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        image.setX(getViewportPlan().designWidth / 2);
        image.setAlpha(1);
      },
    });
  }
}
