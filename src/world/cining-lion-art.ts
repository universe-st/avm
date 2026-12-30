import Phaser from 'phaser';
import { CINING_ASSET_KEYS } from '../assets/keys';
import type { CiningTilePoint } from '../map/core/cining-puzzle';
import type { MapPoint } from '../map/types';
import { ciningPropDepth, ciningRevealForCell, ciningRevealFromState } from './cining-garden-reveal';
import { CiningLionTurn, LION_FRAME_COUNT, LION_TURN, lionHeading } from './cining-lion-turn';
import {
  CINING_PUZZLE_COLORS as colors,
  CINING_PUZZLE_TEXTURES,
  ensureKunningNeutralLionBaseTexture,
} from './cining-puzzles-art';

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

/**
 * 狮嘴吐水起点（96 尺度局部坐标，按 `lion-turn.webp` 实测标定：脚底在局部 y=12）：
 * - 南 `dir=2`（正面朝镜）：张口中心 `(0, -82)`；东/西 `dir=1/3`（侧向张口）：`(±54, -82)`；
 * - 北 `dir=0`（背对镜头）：嘴尖投影在鬃冠前上方 `(0, -112)`（鬃冠上沿约 y=-105，水弧从鼻前吐出、不糊在头顶/背上）。
 * `hx, hy` 为当前视觉帧单位朝向（`lionHeading`），插值角下平滑连续（`hy=0` 处左右极限同为 -82）。
 */
export function ciningSpraySpoutLocal(hx: number, hy: number, spoutRadius = 54): MapPoint {
  return {
    x: hx * spoutRadius,
    y: hy < 0 ? -82 + hy * 26 : -82,
  };
}

/**
 * 水弧落水点局部坐标（96 尺度，相对狮座中心）：
 * - `flowing`（aligned && settled）：沿朝向 `poolReach`（174px，入池水格 `poolPoint`）；
 * - 未对齐：朝自身目标池一侧时截短在池岸干砖上（±120px，距池水面 24px，绝不提前入池）；
 *   背离目标池一侧时沿纵深放到 ±172px（北向落在鬃冠前方开阔干岸 `row 35 t` 格上，溅花清晰可见）。
 */
export function ciningSprayLandingLocal(
  hx: number,
  hy: number,
  flowing: boolean,
  poolDir = 2,
  poolReach = 174,
): MapPoint {
  if (flowing) return { x: hx * poolReach, y: hy * poolReach };
  const poolDirY = poolDir === 2 ? 1 : poolDir === 0 ? -1 : 0;
  const towardPool = hy * poolDirY;
  const y = towardPool > 0 ? Math.max(-120, Math.min(120, hy * 172)) : hy * 172;
  return { x: hx * 130, y };
}

export interface CiningSprayArcSpec {
  readonly sx: number;
  readonly sy: number;
  readonly ex: number;
  readonly ey: number;
  readonly lift: number;
}

/**
 * 抛物线水弧取样（纯函数）：`u=0` 在嘴前吐水点、`u=1` 在落水点，中段抬高 `lift`（屏幕上方为负 y）。
 * 与 `KunningPuzzles` 的入池 `poolPoint` 契约共享同一落点口径。
 */
export function ciningSprayArcPoint(spec: CiningSprayArcSpec, u: number): MapPoint {
  const t = Math.max(0, Math.min(1, u));
  return {
    x: spec.sx + (spec.ex - spec.sx) * t,
    y: spec.sy + (spec.ey - spec.sy) * t - 4 * spec.lift * t * (1 - t),
  };
}

/** 沿 `u∈[0,1]` 画圆头平滑折线（线段 + 节点圆补角，避免多段硬折角）。 */
function strokeRoundPolyline(
  g: Phaser.GameObjects.Graphics,
  points: readonly MapPoint[],
  width: number,
  color: number,
  alpha: number,
): void {
  if (points.length === 0) return;
  g.lineStyle(width, color, alpha);
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    g.lineBetween(a.x, a.y, b.x, b.y);
  }
  g.fillStyle(color, alpha);
  for (const p of points) g.fillCircle(p.x, p.y, width / 2);
}

/**
 * 基座的深槽在建造时定向一次。狮身、指针、槽口水光共用同一脚底深度与雾态。
 * 新增可选参数（`streamAboveLion` / `pointerStyle` / `neutralPedestal` / `alwaysSpray` 等）缺省时，
 * 慈宁宫渲染顺序、指针、石座纹理与水流画法与原版完全一致。
 */
export class CiningLionVisual {
  private readonly turn = new CiningLionTurn();
  private readonly container: Phaser.GameObjects.Container;
  private readonly lionImage: Phaser.GameObjects.Image;
  private readonly stream: Phaser.GameObjects.Graphics;
  private readonly pointer: Phaser.GameObjects.Graphics;
  private time = 0;
  /** reduced 下同一份静水纹只画一次；换姿势/状态才失效重画。 */
  private staticStreamDrawn = false;
  private lastDirection = 0;
  private lastAligned = false;
  private sprayCleared = false;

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
    /** 可选：水流 Graphics 排在狮身立绘之上（默认 false 保持慈宁宫原层级）。 */
    readonly streamAboveLion?: boolean;
    /** 可选：方向提示样式。缺省 `'default'` 原奶白箭头；`'subtle'` 极细半透明刻度；`'none'` 不画。 */
    readonly pointerStyle?: 'default' | 'subtle' | 'none';
    /** 可选：使用四向等浅干槽的中性石座（不提前标出正解方向）；默认 false 用慈宁宫原石座。 */
    readonly neutralPedestal?: boolean;
    /** 可选：狮嘴常态喷水（未对齐也沿当前视觉朝向喷抛物线水弧落岸溅花，aligned&&settled 喷入池远弧）。 */
    readonly alwaysSpray?: boolean;
    /** `alwaysSpray` 专用：嘴前吐水点半径（96 尺度局部 px，默认 50）。 */
    readonly spraySpoutRadius?: number;
    /** `alwaysSpray` 专用：未对齐水弧横向投影距离（默认 130，避开御桥列落在 `t` 干岸）。 */
    readonly sprayDryReach?: number;
    /** `alwaysSpray` 专用：未对齐水弧南北纵深投影距离（默认 126，北向落鬃冠前干岸、南向未落位也落岸砖）。 */
    readonly sprayDryReachY?: number;
    /** `alwaysSpray` 专用：对齐落位后水弧落水距离（默认 174，与坤宁宫入池点一致）。 */
    readonly sprayPoolReach?: number;
    /** `alwaysSpray` 专用：该狮正解朝向（0 北 / 2 南，决定目标池在狮座哪一侧；缺省 2 南）。 */
    readonly sprayPoolDir?: number;
  }) {
    const { scene, base, targetAngle, tileSize } = options;
    prepareFrames(scene);
    const scale = tileSize / 96;
    const footY = 12;
    this.container = scene.add.container(base.x, base.y)
      .setScale(scale)
      .setDepth(ciningPropDepth(base.y + footY * scale, options.mapHeight));
    const pedestal = scene.add.image(0, 0, options.neutralPedestal
      ? ensureKunningNeutralLionBaseTexture(scene)
      : CINING_PUZZLE_TEXTURES.lionBase)
      .setDisplaySize(150, 150)
      .setRotation(options.neutralPedestal ? 0 : targetAngle);
    this.stream = scene.add.graphics();
    this.lionImage = scene.add.image(0, footY, CINING_ASSET_KEYS.map.lionTurn, 0)
      .setOrigin(0.5, LION_TURN.foot / LION_TURN.size);
    this.pointer = scene.add.graphics();
    if (options.streamAboveLion) {
      // 石狮立绘在下、水流在最上：水从嘴前 r≈50 处吐出，不被鬃毛/狮身截断。
      this.container.add([pedestal, this.pointer, this.lionImage, this.stream]);
    } else {
      this.container.add([pedestal, this.stream, this.lionImage, this.pointer]);
    }
    this.reveal();
  }

  get flowing(): boolean {
    return this.turn.flowing;
  }

  /** 转向动画是否完全落位（G7 引导等「石狮完全转好再播」的运行时信号）。 */
  get settled(): boolean {
    return this.turn.settled;
  }

  /** 当前狮嘴水弧的局部落水点（仅 `alwaysSpray` 用；供外部对齐入池涟漪与单测核验）。 */
  sprayLandingLocal(): MapPoint {
    const heading = lionHeading(this.turn.frame / LION_TURN.framesPerStep);
    return ciningSprayLandingLocal(
      heading.x,
      heading.y,
      this.flowing,
      this.options.sprayPoolDir ?? 2,
      this.options.sprayPoolReach ?? 174,
    );
  }

  setState(direction: number, aligned: boolean): void {
    this.lastDirection = direction;
    this.lastAligned = aligned;
    this.turn.setState(direction, aligned);
    this.time = 0;
    this.staticStreamDrawn = false;
    this.drawPose();
    this.drawStream(true);
  }

  rotateTo(direction: number, aligned: boolean, instant: boolean): void {
    this.lastDirection = direction;
    this.lastAligned = aligned;
    this.turn.rotateTo(direction, aligned, instant);
    this.staticStreamDrawn = false;
    this.drawPose();
    this.drawStream(instant);
  }

  /**
   * 立即把转向视觉收敛到目标朝向（跳过/读档/收尾幂等调用；缺省取最近一次 `setState`/`rotateTo` 目标）。
   * 同步 `settled` / `flowing`、帧纹理、指针与水弧；慈宁宫既有调用不触及此方法，行为不变。
   */
  snapToTarget(direction?: number, aligned?: boolean): void {
    const dir = direction ?? this.lastDirection;
    const align = aligned ?? this.lastAligned;
    this.lastDirection = dir;
    this.lastAligned = align;
    this.turn.setState(dir, align);
    this.time = 0;
    this.staticStreamDrawn = false;
    this.drawPose();
    this.drawStream(true);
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
    if (oldFrame !== this.turn.frame || wasFlowing !== this.flowing) {
      this.drawPose();
      this.staticStreamDrawn = false;
    }
    if (!this.options.alwaysSpray && !this.flowing) {
      if (!this.sprayCleared) {
        this.stream.clear();
        this.sprayCleared = true;
      }
      return;
    }
    if (!this.container.visible) return;
    this.sprayCleared = false;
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
    if (this.options.pointerStyle === 'none') {
      this.pointer.clear();
      return;
    }
    if (this.options.pointerStyle === 'subtle') {
      // 极细半透明方向刻度（不抢视觉、不冒充水流）：落在莲座外缘一小段细线。
      const r0 = 76;
      const r1 = 88 + 10 * Math.max(0, -y);
      this.pointer.clear()
        .lineStyle(2, this.flowing ? colors.gold : colors.stoneHigh, this.flowing ? 0.7 : 0.36)
        .lineBetween(x * r0, y * r0, x * r1, y * r1);
      return;
    }
    // 北向须让箭尖露在鬃毛之外；前后移动距离都沿真实朝向，不改变指针角度。
    const r = 82 + 62 * Math.max(0, -y);
    const tip = r + 18;
    const triangle = [x * tip, y * tip, x * r - y * 11, y * r + x * 11, x * r + y * 11, y * r - x * 11] as const;
    this.pointer.clear()
      .fillStyle(this.flowing ? colors.gold : 0xfff3d6, 1).fillTriangle(...triangle)
      .lineStyle(2.5, colors.stoneDeep, 0.96).strokeTriangle(...triangle);
  }

  private drawStream(reduced: boolean): void {
    if (this.options.alwaysSpray) {
      this.drawSprayStream(reduced);
      return;
    }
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

  /** 坤宁宫 `alwaysSpray`：常态狮嘴抛物线水弧 + 流动水珠 + 落点持续溅花（入池暖金圈 / 干岸白水花）。 */
  private drawSprayStream(reduced: boolean): void {
    const g = this.stream.clear();
    const frame = this.turn.frame;
    const { x: hx, y: hy } = lionHeading(frame / LION_TURN.framesPerStep);
    const flowing = this.flowing;
    const spoutR = this.options.spraySpoutRadius ?? 54;
    const spout = ciningSpraySpoutLocal(hx, hy, spoutR);
    const end = this.sprayLandingLocal();
    const spec: CiningSprayArcSpec = {
      sx: spout.x,
      sy: spout.y,
      ex: end.x,
      ey: end.y,
      lift: hy < -0.05 ? (flowing ? 30 : 24) : flowing ? 86 : 38,
    };
    const segments = 18;
    const points: MapPoint[] = [];
    for (let i = 0; i <= segments; i += 1) points.push(ciningSprayArcPoint(spec, i / segments));

    // 主水弧：青水体 + 亮青中层 + 白沫芯（圆头连续线，非生硬单条直线）
    strokeRoundPolyline(g, points, flowing ? 10.5 : 8.5, colors.water, flowing ? 0.88 : 0.84);
    strokeRoundPolyline(g, points, flowing ? 5.5 : 4.4, colors.waterLight, 0.92);
    strokeRoundPolyline(g, points, flowing ? 2.2 : 1.8, colors.waterFoam, 0.86);

    // 沿弧前行的水珠亮点（由 `this.time` 驱动，`updateVisual` 推进即流动）
    for (let k = 0; k < 3; k += 1) {
      const u = reduced ? (k + 1) / 4 : (this.time / 420 + k / 3) % 1;
      const p = ciningSprayArcPoint(spec, u);
      g.fillStyle(0xffffff, flowing ? 0.9 : 0.78);
      g.fillCircle(p.x, p.y, flowing ? 2.6 : 2.2);
    }

    if (flowing) {
      // 入池口：暖金光环 + 三层白水涟漪扩散
      g.lineStyle(2.2, colors.gold, 0.52).strokeEllipse(end.x, end.y, 46, 20);
      for (let r = 0; r < 3; r += 1) {
        const t = reduced ? (r + 1) / 3 : (this.time * 0.0015 + r / 3) % 1;
        g.lineStyle(2, colors.waterFoam, (1 - t) * 0.82);
        g.strokeEllipse(end.x, end.y, 12 + t * 52, 5 + t * 22);
      }
    } else {
      // 未对准：水滋在干岸青砖上——浅湿痕 + 扩散白水圈 + 上蹦白色四溅水珠粒子
      g.fillStyle(colors.water, 0.24).fillEllipse(end.x, end.y, 38, 15);
      for (let r = 0; r < 2; r += 1) {
        const t = reduced ? (r + 1) / 2 : (this.time * 0.0021 + r / 2) % 1;
        g.lineStyle(2.4, colors.waterFoam, (1 - t) * 0.92);
        g.strokeEllipse(end.x, end.y, 10 + t * 44, 5 + t * 18);
      }
      const drops = 10;
      for (let j = 0; j < drops; j += 1) {
        const angle = -Math.PI * (0.06 + 0.88 * (j / (drops - 1)));
        const p = reduced ? ((j % 3) + 1) / 4 : (this.time / 360 + j * 0.31) % 1;
        const dx = Math.cos(angle) * p * 30;
        const dy = -4 * 17 * p * (1 - p) * 1.2;
        g.fillStyle(j % 2 === 0 ? 0xffffff : colors.waterFoam, (1 - p) * 0.96);
        g.fillCircle(end.x + dx, end.y + dy, 2.7 * (1 - p * 0.3));
      }
    }
  }

  destroy(): void {
    this.container.destroy();
  }
}
