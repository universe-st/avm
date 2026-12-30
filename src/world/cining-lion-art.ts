import Phaser from 'phaser';
import { CINING_ASSET_KEYS } from '../assets/keys';
import type { CiningTilePoint } from '../map/core/cining-puzzle';
import type { MapPoint } from '../map/types';
import { ciningPropDepth, ciningRevealForCell, ciningRevealFromState } from './cining-garden-reveal';
import { CiningLionTurn, LION_FRAME_COUNT, LION_TURN, lionHeading } from './cining-lion-turn';
import { CINING_PUZZLE_COLORS as colors, CINING_PUZZLE_TEXTURES } from './cining-puzzles-art';

/** 素材经 ch01.cining 加载；仅为同一张贴图登记切片，重进/重载均安全。 */
function prepareFrames(scene: Phaser.Scene): void {
  const texture = scene.textures.get(CINING_ASSET_KEYS.map.lionTurn);
  const { columns, size } = LION_TURN;
  if (texture.has('0')) return;
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  for (let frame = 0; frame < LION_FRAME_COUNT; frame += 1) {
    texture.add(frame, 0, (frame % columns) * size, Math.floor(frame / columns) * size, size, size);
  }
}

/** 基座的深槽在建造时定向一次。狮身、指针、槽口水光共用同一脚底深度与雾态。 */
export class CiningLionVisual {
  private readonly turn = new CiningLionTurn();
  private readonly container: Phaser.GameObjects.Container;
  private readonly lionImage: Phaser.GameObjects.Image;
  private readonly stream: Phaser.GameObjects.Graphics;
  private readonly pointer: Phaser.GameObjects.Graphics;
  private time = 0;
  /** reduced 下同一份静水纹只画一次；换姿势/状态才失效重画。 */
  private staticStreamDrawn = false;

  constructor(private readonly options: {
    readonly scene: Phaser.Scene;
    readonly base: MapPoint;
    readonly cell: CiningTilePoint;
    readonly visible: ReadonlySet<string>;
    readonly explored: ReadonlySet<string>;
    readonly nearAndKnown: () => boolean;
    readonly targetAngle: number;
    readonly tileSize: number;
    /** 地图总高（px），缺省沿用慈宁宫；其它宫苑复用时传入自己的地图高，保证与角色同一 depth 表。 */
    readonly mapHeight?: number;
  }) {
    const { scene, base, targetAngle, tileSize } = options;
    prepareFrames(scene);
    const scale = tileSize / 96;
    const footY = 12;
    this.container = scene.add.container(base.x, base.y)
      .setScale(scale)
      .setDepth(ciningPropDepth(base.y + footY * scale, options.mapHeight));
    const pedestal = scene.add.image(0, 0, CINING_PUZZLE_TEXTURES.lionBase)
      .setDisplaySize(150, 150)
      .setRotation(targetAngle);
    this.stream = scene.add.graphics();
    this.lionImage = scene.add.image(0, footY, CINING_ASSET_KEYS.map.lionTurn, 0)
      .setOrigin(0.5, LION_TURN.foot / LION_TURN.size);
    this.pointer = scene.add.graphics();
    this.container.add([pedestal, this.stream, this.lionImage, this.pointer]);
    this.reveal();
  }

  get flowing(): boolean {
    return this.turn.flowing;
  }

  /** 转向动画是否完全落位（G7 引导等「石狮完全转好再播」的运行时信号）。 */
  get settled(): boolean {
    return this.turn.settled;
  }

  setState(direction: number, aligned: boolean): void {
    this.turn.setState(direction, aligned);
    this.time = 0;
    this.staticStreamDrawn = false;
    this.drawPose();
    this.drawStream(true);
  }

  rotateTo(direction: number, aligned: boolean, instant: boolean): void {
    this.turn.rotateTo(direction, aligned, instant);
    this.staticStreamDrawn = false;
    this.drawPose();
    this.drawStream(instant);
  }

  private reveal(): void {
    const { cell, visible, explored } = this.options;
    const fog = ciningRevealForCell(cell[0], cell[1], visible, explored);
    const reveal = fog.state !== 'visible' && this.options.nearAndKnown() ? ciningRevealFromState('visible') : fog;
    this.container.setVisible(reveal.visible).setAlpha(reveal.alpha);
  }

  update(dtMs: number, reduced: boolean): void {
    this.reveal();
    const oldFrame = this.turn.frame;
    const wasFlowing = this.flowing;
    this.turn.update(dtMs, reduced);
    if (oldFrame !== this.turn.frame || wasFlowing !== this.flowing) this.drawPose();
    if (!this.flowing || !this.container.visible) return;
    if (reduced) {
      if (this.staticStreamDrawn) return;
      this.staticStreamDrawn = true;
      this.drawStream(true);
      return;
    }
    this.staticStreamDrawn = false;
    this.time += dtMs;
    this.drawStream(false);
  }

  private drawPose(): void {
    const frame = this.turn.frame;
    this.lionImage.setFrame(frame);
    const { x, y } = lionHeading(frame / LION_TURN.framesPerStep);
    // 北向须让箭尖露在鬃毛之外；前后移动距离都沿真实朝向，不改变指针角度。
    const r = 82 + 62 * Math.max(0, -y);
    const tip = r + 18;
    const triangle = [x * tip, y * tip, x * r - y * 11, y * r + x * 11, x * r + y * 11, y * r - x * 11] as const;
    this.pointer.clear()
      .fillStyle(this.flowing ? colors.gold : 0xfff3d6, 1).fillTriangle(...triangle)
      .lineStyle(2.5, colors.stoneDeep, 0.96).strokeTriangle(...triangle);
  }

  private drawStream(reduced: boolean): void {
    const g = this.stream.clear();
    if (!this.flowing) return;
    const { x, y } = lionHeading(this.turn.frame / LION_TURN.framesPerStep);
    g.lineStyle(4, colors.gold, 0.82).strokeCircle(0, 0, 74);
    g.lineStyle(2, colors.waterLight, 0.6).strokeCircle(0, 0, 68);
    g.lineStyle(7, colors.water, 0.95).lineBetween(x * 46, y * 46, x * 96, y * 96);
    g.lineStyle(2.5, colors.waterFoam, 0.96).lineBetween(x * 46, y * 46, x * 96, y * 96);
    if (reduced) return;
    for (let i = 0; i < 2; i += 1) {
      const p = (this.time / 900 + i * 0.5) % 1;
      const r = 57 + 24 * p;
      g.lineStyle(2.5, colors.waterLight, (1 - p) * 0.8).strokeCircle(x * r, y * r, 5 + p * 11);
    }
  }

  destroy(): void {
    this.container.destroy();
  }
}
