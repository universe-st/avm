/**
 * 铜镜身份门 / 漏窗重映表现（Phaser）。
 * 从慈宁宫 `CiningMirrorVisual` 与 `CiningEchoWindowVisual` 抽出，共用调色与程序纹理。
 */
import Phaser from 'phaser';
import { LAYERS } from '../../../render/layers';
import type { MapPoint } from '../../../map/types';
import { PUZZLE_TEXTURES } from './theme';

/** 花门上的缺瓣铜镜：未验身 = 缺口空着；验身成功 = 缺瓣飞回并亮起。 */
export class MirrorVisual {
  private readonly scene: Phaser.Scene;
  private readonly glass: Phaser.GameObjects.Image;
  private readonly petal: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly petalHome: MapPoint;
  private readonly petalGap: MapPoint;
  private restored = false;

  constructor(options: {
    readonly scene: Phaser.Scene;
    readonly at: MapPoint;
    readonly scale: number;
    readonly mirrorTexture?: string;
    readonly petalTexture?: string;
    readonly glowTexture?: string;
  }) {
    const { scene, at, scale } = options;
    this.scene = scene;
    this.glow = scene.add
      .image(at.x, at.y, options.glowTexture ?? PUZZLE_TEXTURES.echoGlow)
      .setDisplaySize(scale * 1.5, scale * 1.5)
      .setAlpha(0)
      .setDepth(LAYERS.props + 3);
    this.glass = scene.add
      .image(at.x, at.y, options.mirrorTexture ?? PUZZLE_TEXTURES.mirror)
      .setDisplaySize(scale, scale)
      .setDepth(LAYERS.props + 4);
    // 缺瓣在右上（45° 方向）：缺着时它悬在镜外，验身时飞回缺口
    this.petalGap = { x: at.x + scale * 0.2, y: at.y - scale * 0.2 };
    this.petalHome = { x: at.x + scale * 0.46, y: at.y - scale * 0.5 };
    this.petal = scene.add
      .image(this.petalHome.x, this.petalHome.y, options.petalTexture ?? PUZZLE_TEXTURES.mirrorPetal)
      .setDisplaySize(scale * 0.2, scale * 0.26)
      .setDepth(LAYERS.props + 5)
      .setAlpha(0.88);
  }

  setRestored(instant: boolean, onDone?: () => void): void {
    if (this.restored) return;
    this.restored = true;
    if (instant) {
      this.petal.setPosition(this.petalGap.x, this.petalGap.y).setAlpha(1);
      this.glow.setAlpha(0.5);
      this.glass.setTint(0xfff2cf);
      onDone?.();
      return;
    }
    this.scene.tweens.add({
      targets: this.petal,
      x: this.petalGap.x,
      y: this.petalGap.y,
      scaleX: '+=0.08',
      scaleY: '+=0.08',
      duration: 520,
      ease: 'Back.Out',
      onComplete: () => {
        this.scene.tweens.add({ targets: this.petal, scaleX: '-=0.08', scaleY: '-=0.08', duration: 140 });
        onDone?.();
      },
    });
    this.glass.setTint(0xfff2cf);
    this.scene.tweens.add({
      targets: this.glow,
      alpha: { from: 0.85, to: 0 },
      duration: 900,
      ease: 'Quad.Out',
    });
  }

  /** 验身失败时镜面轻颤一下（不改变状态）。 */
  shake(): void {
    this.scene.tweens.add({
      targets: this.glass,
      x: this.glass.x + 3,
      duration: 50,
      yoyo: true,
      repeat: 3,
    });
  }

  destroy(): void {
    this.glow.destroy();
    this.glass.destroy();
    this.petal.destroy();
  }
}

/** 漏窗：石框菱格窗；可重映时窗里泛暖光，花门开了就熄。 */
export class EchoWindowVisual {
  private readonly frame: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private available = false;
  private time = 0;
  /** 重映触发后的真实时间包络（毫秒）；由 update 与基础脉冲合成，不能被每帧脉冲覆盖。 */
  private flashRemainingMs = 0;

  constructor(options: {
    readonly scene: Phaser.Scene;
    readonly at: MapPoint;
    readonly scale: number;
    readonly windowTexture?: string;
    readonly glowTexture?: string;
  }) {
    const { scene, at, scale } = options;
    this.glow = scene.add
      .image(at.x, at.y, options.glowTexture ?? PUZZLE_TEXTURES.echoGlow)
      .setDisplaySize(scale * 1.6, scale * 1.6)
      .setAlpha(0)
      .setDepth(LAYERS.props + 3);
    this.frame = scene.add
      .image(at.x, at.y, options.windowTexture ?? PUZZLE_TEXTURES.echoWindow)
      .setDisplaySize(scale * 0.86, scale * 0.86)
      .setDepth(LAYERS.props + 4);
  }

  setAvailable(available: boolean): void {
    if (this.available === available) return;
    this.available = available;
    if (!available) {
      this.flashRemainingMs = 0;
      this.glow.setAlpha(0);
    }
  }

  /** 重映触发：窗里亮一下（表现型）。 */
  flash(): void {
    this.flashRemainingMs = 700;
    this.glow.setAlpha(0.95);
  }

  update(dtMs: number, reduced: boolean): void {
    if (!this.available) return;
    this.time += dtMs;
    const pulse = reduced ? 0.4 : 0.3 + 0.24 * Math.sin(this.time / 430);
    let alpha = pulse;
    if (this.flashRemainingMs > 0) {
      this.flashRemainingMs = Math.max(0, this.flashRemainingMs - dtMs);
      const progress = 1 - this.flashRemainingMs / 700;
      alpha = Math.max(alpha, 0.95 - 0.6 * Math.min(1, Math.max(0, progress)));
    }
    this.glow.setAlpha(alpha);
  }

  destroy(): void {
    this.frame.destroy();
    this.glow.destroy();
  }
}
