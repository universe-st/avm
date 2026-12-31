/**
 * 通用门/出口表现（Phaser）：双扇门绕铰点旋转 90° + 出口石匾/门缝灯。
 * 从慈宁宫 `CiningGateVisual` / `CiningExitVisual` 抽出，贴图 key 可配置。
 */
import Phaser from 'phaser';
import { LAYERS } from '../../../render/layers';
import type { MapPoint } from '../../../map/types';
import type { GateOpening } from './gate-geometry';
import { PUZZLE_COLORS, PUZZLE_TEXTURES } from './theme';
import {
  bakeGraphics,
  destroyBakedGraphics,
  nextGraphicsBakeKey,
  type BakedGraphics,
} from '../../../render/graphics-bake';

export interface GateVisualOptions {
  readonly scene: Phaser.Scene;
  readonly gate: GateOpening;
  readonly center: MapPoint;
  readonly tileSize: number;
  readonly leafTexture: string;
  /** 开门时门扇往哪边倒：竖门用 east/west，横门用 north。 */
  readonly openDirection: 'east' | 'west' | 'north';
  readonly depth?: number;
}

/** 双扇门：门框、门槛、门扇；开 = 两扇绕铰点转 90°。 */
export class GateVisual {
  private readonly scene: Phaser.Scene;
  private readonly leaves: Phaser.GameObjects.Container[] = [];
  private readonly closedAngles: number[] = [];
  private readonly openAngles: number[] = [];
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly shadow: Phaser.GameObjects.Graphics;
  /** 门框烘焙贴图（性能优化：静态 725 条指令不再每帧重新三角化；失败则为 null 走原 Graphics）。 */
  private readonly frameBaked: BakedGraphics | null;
  private readonly tweens: Phaser.Tweens.Tween[] = [];
  private open = false;

  constructor(options: GateVisualOptions) {
    const { scene, gate, center, tileSize, leafTexture } = options;
    this.scene = scene;
    const depth = options.depth ?? LAYERS.props + 2;
    const opening = gate.widthCells * tileSize;
    const leafLength = opening / 2;
    const thickness = Math.max(30, tileSize * 0.4);
    const vertical = gate.axis === 'vertical';

    this.shadow = scene.add
      .graphics()
      .setDepth(LAYERS.props)
      .fillStyle(PUZZLE_COLORS.shadow, 0.28)
      .fillRect(
        vertical ? center.x - thickness * 0.7 : center.x - opening / 2,
        vertical ? center.y - opening / 2 : center.y - thickness * 0.7,
        vertical ? thickness * 1.4 : opening,
        vertical ? opening : thickness * 1.4,
      );

    this.frame = scene.add.graphics().setDepth(LAYERS.props + 1);
    this.drawFrame(center, gate, tileSize, thickness);
    this.frameBaked = bakeGraphics(scene, this.frame, nextGraphicsBakeKey('gate-frame'));

    const hinges: readonly [MapPoint, number, number][] = vertical
      ? [
          [{ x: center.x, y: center.y - opening / 2 }, Math.PI / 2, 0],
          [{ x: center.x, y: center.y + opening / 2 }, (Math.PI * 3) / 2, 0],
        ]
      : [
          [{ x: center.x - opening / 2, y: center.y }, 0, Math.PI],
          [{ x: center.x + opening / 2, y: center.y }, Math.PI, Math.PI],
        ];

    hinges.forEach(([hinge, closed], index) => {
      const container = scene.add.container(hinge.x, hinge.y).setDepth(depth);
      const image = scene.add
        .image(leafLength / 2, 0, leafTexture)
        .setOrigin(0, 0.5)
        .setDisplaySize(leafLength, thickness);
      if (index === 1 && !vertical) image.setFlipY(true);
      container.add(image);
      container.setRotation(closed);
      this.leaves.push(container);
      this.closedAngles.push(closed);
    });

    if (vertical) {
      const eastOpen = options.openDirection === 'east';
      // 上铰：闭合朝南（π/2）；往东倒 = 0，往西倒 = π。
      this.openAngles.push(eastOpen ? 0 : Math.PI);
      // 下铰：闭合朝北（3π/2）；往东倒 = 2π（多转 90°），往西倒 = π。
      this.openAngles.push(eastOpen ? Math.PI * 2 : Math.PI);
    } else {
      // 横门：左铰闭合朝东（0），右铰闭合朝西（π）；往北倒 = -π/2 与 3π/2。
      this.openAngles.push(-Math.PI / 2);
      this.openAngles.push((Math.PI * 3) / 2);
    }
  }

  private drawFrame(center: MapPoint, gate: GateOpening, tileSize: number, thickness: number): void {
    const g = this.frame;
    const opening = gate.widthCells * tileSize;
    const vertical = gate.axis === 'vertical';
    // 方墩石柱 + 金线方钉：不再用金属圆盘/圆钮，避免门框像杠铃或阀门。
    const drawPier = (x: number, y: number, alongX: boolean): void => {
      const w = alongX ? Math.max(28, thickness * 0.78) : Math.max(34, thickness * 0.94);
      const h = alongX ? Math.max(34, thickness * 0.94) : Math.max(26, thickness * 0.72);
      g.fillStyle(PUZZLE_COLORS.shadow, 0.28);
      g.fillRoundedRect(x - w / 2 + 2, y - h / 2 + 4, w, h, 6);
      g.fillStyle(PUZZLE_COLORS.stoneDeep, 1);
      g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 5);
      g.fillStyle(PUZZLE_COLORS.stone, 1);
      g.fillRoundedRect(x - w / 2 + 2, y - h / 2 + 1, w - 4, h - 5, 4);
      g.fillStyle(PUZZLE_COLORS.stoneLight, 1);
      g.fillRoundedRect(x - w / 2 + 5, y - h / 2 + 4, w - 10, h - 11, 3);
      g.lineStyle(2, PUZZLE_COLORS.stoneHigh, 0.78);
      g.strokeRoundedRect(x - w / 2 + 5, y - h / 2 + 4, w - 10, h - 11, 3);
      // 柱头中心嵌一枚菱形铜钉（方钉，与门扇的鎏金门钉同一语汇）
      g.fillStyle(PUZZLE_COLORS.bronzeDeep, 0.82);
      g.fillTriangle(x, y - 4.5, x + 4.5, y, x, y + 4.5);
      g.fillTriangle(x, y - 4.5, x - 4.5, y, x, y + 4.5);
      g.fillStyle(PUZZLE_COLORS.gold, 0.95);
      g.fillTriangle(x, y - 2.2, x + 2.2, y, x, y + 2.2);
      g.fillTriangle(x, y - 2.2, x - 2.2, y, x, y + 2.2);
    };
    if (vertical) {
      drawPier(center.x, center.y - opening / 2, false);
      drawPier(center.x, center.y + opening / 2, false);
      // 白石门槛：一条低矮石枕，取代贯穿门洞的细金属杆
      g.fillStyle(PUZZLE_COLORS.stoneDark, 0.96);
      g.fillRoundedRect(center.x - 6, center.y - opening / 2 + 8, 12, opening - 16, 4);
      g.fillStyle(PUZZLE_COLORS.stoneLight, 0.95);
      g.fillRoundedRect(center.x - 3, center.y - opening / 2 + 12, 6, opening - 24, 3);
    } else {
      drawPier(center.x - opening / 2, center.y, true);
      drawPier(center.x + opening / 2, center.y, true);
      g.fillStyle(PUZZLE_COLORS.stoneDark, 0.96);
      g.fillRoundedRect(center.x - opening / 2 + 8, center.y - 6, opening - 16, 12, 4);
      g.fillStyle(PUZZLE_COLORS.stoneLight, 0.95);
      g.fillRoundedRect(center.x - opening / 2 + 12, center.y - 3, opening - 24, 6, 3);
    }
  }

  get isOpen(): boolean {
    return this.open;
  }

  setOpen(open: boolean, instant = true): void {
    if (this.open === open && !instant) return;
    this.open = open;
    this.leaves.forEach((leaf, index) => {
      const target = open ? this.openAngles[index] ?? 0 : this.closedAngles[index] ?? 0;
      if (instant) {
        leaf.setRotation(target);
        return;
      }
      this.tweens.push(
        this.scene.tweens.add({
          targets: leaf,
          rotation: target,
          duration: 620,
          delay: index * 70,
          ease: 'Cubic.InOut',
        }),
      );
    });
  }

  destroy(): void {
    for (const tween of this.tweens) tween.stop();
    this.tweens.length = 0;
    for (const leaf of this.leaves) leaf.destroy();
    this.leaves.length = 0;
    this.frame.destroy();
    destroyBakedGraphics(this.scene, this.frameBaked);
    this.shadow.destroy();
  }
}

/* ------------------------------------------------------------------ *
 * 出口（石匾 + 门缝灯）
 * ------------------------------------------------------------------ */

export interface ExitGateVisualOptions {
  readonly scene: Phaser.Scene;
  readonly gate: GateOpening;
  readonly center: MapPoint;
  readonly tileSize: number;
  readonly leafTexture?: string;
  readonly plaqueTexture?: string;
}

/** 出口：门扇 + 石匾 + 门槛；查看后门缝亮一次仍不打开。 */
export class ExitGateVisual {
  private readonly scene: Phaser.Scene;
  private readonly gate: GateVisual;
  private readonly plaque: Phaser.GameObjects.Image;
  private readonly seal: Phaser.GameObjects.Graphics;
  private readonly center: MapPoint;
  private readonly tileSize: number;
  private completed = false;

  constructor(options: ExitGateVisualOptions) {
    const { scene, gate, center, tileSize } = options;
    this.scene = scene;
    this.center = center;
    this.tileSize = tileSize;
    this.gate = new GateVisual({
      scene,
      gate,
      center,
      tileSize,
      leafTexture: options.leafTexture ?? PUZZLE_TEXTURES.gateStoneLeaf,
      openDirection: 'north',
      depth: LAYERS.props + 4,
    });
    this.plaque = scene.add
      .image(center.x, center.y + tileSize * 0.62, options.plaqueTexture ?? PUZZLE_TEXTURES.plaque)
      .setDisplaySize(tileSize * 1.15, tileSize * 0.44)
      .setDepth(LAYERS.props + 6);
    this.seal = scene.add.graphics().setDepth(LAYERS.props + 7);
  }

  /** 查看出口：石匾轻震、门缝透一次冷光；门始终不开。 */
  look(instant: boolean): void {
    const repeat = this.completed;
    this.completed = true;
    this.drawSeal(true);
    if (!instant && !repeat) {
      this.scene.tweens.add({
        targets: this.plaque,
        y: this.plaque.y - 4,
        duration: 120,
        yoyo: true,
      });
    }
    if (!instant && repeat) {
      this.scene.tweens.add({
        targets: this.plaque,
        angle: { from: -2, to: 0 },
        duration: 160,
        yoyo: true,
      });
    }
  }

  private drawSeal(lit: boolean): void {
    this.seal.clear();
    if (!lit) return;
    // 门缝里点一盏「尚未开启」的灯：贴着门扇厚度的一线暖光 + 锁扣
    const half = this.tileSize * 0.2;
    this.seal.lineStyle(4, 0xffe9b0, 0.85);
    this.seal.lineBetween(this.center.x, this.center.y - half, this.center.x, this.center.y + half);
    this.seal.fillStyle(PUZZLE_COLORS.bronzeDeep, 1);
    this.seal.fillCircle(this.center.x, this.center.y, 7);
    this.seal.fillStyle(PUZZLE_COLORS.bronzeLight, 0.95);
    this.seal.fillCircle(this.center.x, this.center.y, 3.5);
  }

  destroy(): void {
    this.gate.destroy();
    this.plaque.destroy();
    this.seal.destroy();
  }
}
