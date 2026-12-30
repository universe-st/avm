/**
 * 双齿铜锁 / 铜铃门表现（Phaser）：无钥 = 锁芯暗；开锁 = 双齿归位、铜铃轻摆、铜钥挂门框。
 * 从慈宁宫 `CiningLockVisual` 抽出，纹理/调色共用 `theme.ts`。
 */
import Phaser from 'phaser';
import { LAYERS } from '../../../render/layers';
import type { MapPoint } from '../../../map/types';
import { PUZZLE_TEXTURES } from './theme';

export class LockVisual {
  private readonly scene: Phaser.Scene;
  private readonly lock: Phaser.GameObjects.Image;
  private readonly bell: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly center: MapPoint;
  private readonly lockTexture: string;
  private readonly keyTexture: string;
  private readonly bellTexture: string;
  private opened = false;

  constructor(options: {
    readonly scene: Phaser.Scene;
    readonly at: MapPoint;
    readonly scale: number;
    readonly lockTexture?: string;
    readonly keyTexture?: string;
    readonly bellTexture?: string;
  }) {
    const { scene, at, scale } = options;
    this.scene = scene;
    this.center = at;
    this.lockTexture = options.lockTexture ?? PUZZLE_TEXTURES.lock;
    this.keyTexture = options.keyTexture ?? PUZZLE_TEXTURES.key;
    this.bellTexture = options.bellTexture ?? PUZZLE_TEXTURES.bell;
    this.glow = scene.add
      .image(at.x, at.y, PUZZLE_TEXTURES.echoGlow)
      .setDisplaySize(scale * 1.5, scale * 1.5)
      .setTint(0xffe0a0)
      .setAlpha(0)
      .setDepth(LAYERS.props + 3);
    this.bell = scene.add
      .image(at.x, at.y - scale * 0.42, this.bellTexture)
      .setDisplaySize(scale * 0.36, scale * 0.36)
      .setDepth(LAYERS.props + 4);
    this.lock = scene.add
      .image(at.x, at.y + scale * 0.1, this.lockTexture)
      .setDisplaySize(scale * 0.46, scale * 0.56)
      .setDepth(LAYERS.props + 5);
  }

  setOpened(instant: boolean): void {
    if (this.opened) return;
    this.opened = true;
    // 开锁后双齿铜钥挂到门框右上角，门洞中央让出来给通行。
    const scale = this.lock.displayHeight / 0.56;
    this.lock.setTexture(this.keyTexture);
    this.lock.setDisplaySize(scale * 0.62, scale * 0.28);
    this.lock.setPosition(this.center.x + scale * 0.78, this.center.y - scale * 0.62);
    this.lock.setTint(0xffe9b8);
    this.bell.setAlpha(0.42);
    if (!instant) {
      this.scene.tweens.add({
        targets: this.bell,
        angle: { from: -16, to: 0 },
        duration: 620,
        ease: 'Elastic.Out',
      });
      this.scene.tweens.add({
        targets: this.glow,
        alpha: { from: 0.8, to: 0 },
        duration: 800,
      });
      this.scene.tweens.add({
        targets: this.lock,
        x: this.center.x + scale * 0.78,
        y: this.center.y - scale * 0.62,
        duration: 420,
        ease: 'Cubic.Out',
      });
    }
  }

  /** 无钥试开：锁头晃一下。 */
  rattle(): void {
    this.scene.tweens.add({
      targets: this.lock,
      angle: { from: -6, to: 0 },
      duration: 90,
      yoyo: true,
      repeat: 2,
    });
  }

  destroy(): void {
    this.glow.destroy();
    this.bell.destroy();
    this.lock.destroy();
  }
}
