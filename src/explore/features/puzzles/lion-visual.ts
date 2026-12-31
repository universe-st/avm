/**
 * 通用石狮表现（Phaser）：竖轴 48 帧转向图集 + 指向/水流/常态喷水抛物线。
 *
 * 从慈宁宫 `CiningLionVisual` 抽出的通用实现：
 * - 默认参数与原版完全一致（图集 176px、脚底 y=12、底座 150×150、渐显雾态）；
 * - 新地图通过 `lionTurnKey` / `ensurePedestalTexture` / `revealFor` / `depthFor`
 *   注入自己的图集、石座纹理与雾态/纵深表；`alwaysSpray` 等可选行为由配置开启。
 * - `cining-lion-art.ts` 保留 `CiningLionVisual` 旧名并只注入慈宁宫的图集/雾态回调。
 */
import Phaser from 'phaser';
import type { MapPoint } from '../../../map/types';
import { characterDepth } from '../../../render/layers';
import { ciningFogAlpha } from '../../../world/cining-fog';
import { PUZZLE_COLORS as colors, PUZZLE_TEXTURES } from './theme';
import {
  DEFAULT_LION_TURN as LION_TURN,
  LionTurnClock,
  lionHeading,
} from './lion-rotation';

/* ------------------------------------------------------------------ *
 * 喷水弧纯公式
 * ------------------------------------------------------------------ */

/** 狮身图集的脚底锚点 y（96 尺度局部 px，按 `lion-turn.webp` 实测标定）。 */
const LION_FOOT_Y = 12;

/**
 * 狮嘴吐水起点（96 尺度局部坐标，按 `lion-turn.webp` 实测标定：脚底在局部 y=12）：
 * - 南 `dir=2`（正面朝镜）：张口中心 `(0, -82)`；东/西 `dir=1/3`（侧向张口）：`(±54, -82)`；
 * - 北 `dir=0`（背对镜头）：嘴尖投影在鬃冠前上方 `(0, -112)`。
 *
 * `scale`（默认 1 = 慈宁宫原尺寸）：狮身绕脚底锚点等比放大时的同步量——嘴位先按 96 尺度取值，
 * 再绕脚底 `(0, footY)` 缩放，所以放大后的狮身不会把水弧起点留在嘴里。
 */
export function spraySpoutLocal(hx: number, hy: number, spoutRadius = 54, scale = 1): MapPoint {
  const mouthY = hy < 0 ? -82 + hy * 26 : -82;
  return {
    x: hx * spoutRadius * scale,
    // 绕脚底锚点 (0, footY) 缩放：y' = footY + (y - footY) × scale。
    y: LION_FOOT_Y + (mouthY - LION_FOOT_Y) * scale,
  };
}

/**
 * 水弧落水点局部坐标（96 尺度，相对狮座中心）：
 * - `flowing`（aligned && settled）：沿朝向 `poolReach`（默认 174px）；
 * - 未对齐：朝目标池一侧时截短在池岸（±120px），背离时沿纵深放到 ±172px。
 */
export function sprayLandingLocal(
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

export interface SprayArcSpec {
  readonly sx: number;
  readonly sy: number;
  readonly ex: number;
  readonly ey: number;
  readonly lift: number;
}

/** 抛物线水弧取样（纯函数）：u=0 嘴前吐水点、u=1 落水点，中段抬高 lift。 */
export function sprayArcPoint(spec: SprayArcSpec, u: number): MapPoint {
  const t = Math.max(0, Math.min(1, u));
  return {
    x: spec.sx + (spec.ex - spec.sx) * t,
    y: spec.sy + (spec.ey - spec.sy) * t - 4 * spec.lift * t * (1 - t),
  };
}

function strokeRoundPolyline(
  g: Phaser.GameObjects.Graphics,
  points: readonly MapPoint[],
  width: number,
  color: number,
  alpha: number,
): void {
  if (points.length === 0) return;
  // 性能优化（2027-01-01）：旧实现逐段 lineBetween + 每个节点 fillCircle 模拟圆角，
  // 18 段 × 3 层会生成约 1500 条 Graphics 指令，而 Phaser 4 每帧都要重新三角化这串指令
  // （坤宁宫四狮常态喷水是常驻热点，约 0.8 ms/帧）。改用一条 strokePath 连续路径
  // （Phaser 的 StrokePath 节点自带相邻线段连接四边形），仅两端补圆帽，视觉一致、
  // 指令数 ~25 条/层。
  if (points.length === 1) {
    g.fillStyle(color, alpha).fillCircle(points[0]!.x, points[0]!.y, width / 2);
    return;
  }
  g.lineStyle(width, color, alpha);
  g.beginPath();
  g.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length; i += 1) {
    g.lineTo(points[i]!.x, points[i]!.y);
  }
  g.strokePath();
  g.fillStyle(color, alpha);
  const last = points[points.length - 1]!;
  g.fillCircle(points[0]!.x, points[0]!.y, width / 2);
  g.fillCircle(last.x, last.y, width / 2);
}

/* ------------------------------------------------------------------ *
 * 石狮视觉
 * ------------------------------------------------------------------ */

export interface LionRevealLike {
  readonly visible: boolean;
  readonly alpha: number;
  readonly state?: string;
}

export interface LionVisualOptions {
  readonly scene: Phaser.Scene;
  readonly base: MapPoint;
  readonly cell: readonly [number, number];
  readonly visible: ReadonlySet<string>;
  readonly explored: ReadonlySet<string>;
  readonly nearAndKnown: () => boolean;
  readonly targetAngle: number;
  readonly tileSize: number;
  /** 地图总高（px），用于与角色同一 depth 表。 */
  readonly mapHeight?: number;
  /** 可选：水流 Graphics 排在狮身立绘之上（默认 false）。 */
  readonly streamAboveLion?: boolean;
  /** 可选：方向提示样式。缺省 `'default'` 奶白箭头；`'subtle'` 极细半透明刻度；`'none'` 不画。 */
  readonly pointerStyle?: 'default' | 'subtle' | 'none';
  /** 可选：使用四向等浅干槽的中性石座（不提前标出正解方向）。 */
  readonly neutralPedestal?: boolean;
  /** 可选：狮嘴常态喷水（未对齐也沿当前朝向喷弧落岸，aligned&&settled 喷入池远弧）。 */
  readonly alwaysSpray?: boolean;
  readonly spraySpoutRadius?: number;
  readonly sprayDryReach?: number;
  readonly sprayDryReachY?: number;
  readonly sprayPoolReach?: number;
  readonly sprayPoolDir?: number;
  /**
   * 可选：狮身与石座整体放大倍率（默认 1 = 慈宁宫原尺寸）。
   * 坤宁宫传 4/3（石座 150→200 设计 px、狮身图集等比放大）：喷水口、方向刻度与槽内水圈按同倍率绕脚底外移，
   * 落水点（`sprayPoolReach` 等）仍是世界锚定的池内/干岸坐标，不随倍率变。
   */
  readonly lionScale?: number;
  /** 可选：石座显示边长（96 尺度局部 px；默认 `LION_ART_DEFAULTS.pedestalSize × lionScale`）。 */
  readonly pedestalSize?: number;
  /** 通用扩展：石狮转向图集 key（默认与旧资源一致的 `img.map.ch01.cining.lionTurn`）。 */
  readonly lionTurnKey?: string;
  /** 通用扩展：图集切片/单步时长（默认 176px / 8 列 / 12 帧 / 420ms）。 */
  readonly lionTurn?: {
    readonly size: number;
    readonly foot: number;
    readonly columns: number;
    readonly framesPerStep: number;
    readonly stepMs: number;
  };
  /** 通用扩展：石座纹理获取（默认使用已烘焙的程序狮座 `PUZZLE_TEXTURES.lionBase`）。 */
  readonly ensurePedestalTexture?: (scene: Phaser.Scene, neutral: boolean) => string;
  /** 通用扩展：脚底 y → 纵深表（默认 characterDepth）。 */
  readonly depthFor?: (feetY: number, mapHeight?: number) => number;
  /** 通用扩展：单格雾态显隐（默认 visible/explored 两态；可注入地图自己的白雾）。 */
  readonly revealFor?: (
    col: number,
    row: number,
    visible: ReadonlySet<string>,
    explored: ReadonlySet<string>,
  ) => LionRevealLike;
  readonly nearRevealAlpha?: number;
}

const DEFAULT_LION_TURN_KEY = 'img.map.ch01.cining.lionTurn';

function defaultReveal(
  col: number,
  row: number,
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
): LionRevealLike {
  const key = `${col},${row}`;
  if (visible.has(key)) return { visible: true, alpha: 1, state: 'visible' };
  // 探索淡出档只从白雾唯一真值派生，不另存一份 1 − exploredAlpha 的魔法数。
  if (explored.has(key)) return { visible: true, alpha: 1 - ciningFogAlpha('explored'), state: 'explored' };
  return { visible: false, alpha: 0, state: 'unknown' };
}

export class LionVisual {
  protected readonly turn: LionTurnClock;
  private readonly turnSpec: {
    readonly size: number;
    readonly foot: number;
    readonly columns: number;
    readonly framesPerStep: number;
    readonly stepMs: number;
  };
  private readonly container: Phaser.GameObjects.Container;
  private readonly lionImage: Phaser.GameObjects.Image;
  private readonly stream: Phaser.GameObjects.Graphics;
  private readonly pointer: Phaser.GameObjects.Graphics;
  /** 狮身/石座放大倍率（1 = 原尺寸）。 */
  private readonly lionScale: number;
  private time = 0;
  /** reduced 下同一份静水纹只画一次；换姿势/状态才失效重画。 */
  private staticStreamDrawn = false;
  private lastDirection = 0;
  private lastAligned = false;
  private sprayCleared = false;

  constructor(protected readonly options: LionVisualOptions) {
    const { scene, base, targetAngle, tileSize } = options;
    this.turnSpec = options.lionTurn ?? LION_TURN;
    this.lionScale = options.lionScale ?? LION_ART_DEFAULTS.lionScale;
    const pedestalSize = options.pedestalSize ?? LION_ART_DEFAULTS.pedestalSize * this.lionScale;
    this.turn = new LionTurnClock({
      framesPerStep: this.turnSpec.framesPerStep,
      stepMs: this.turnSpec.stepMs,
      frameCount: 4 * this.turnSpec.framesPerStep,
    });
    prepareFrames(scene, options.lionTurnKey ?? DEFAULT_LION_TURN_KEY, this.turnSpec);
    const scale = tileSize / LION_ART_DEFAULTS.spriteScaleBase;
    const footY = LION_FOOT_Y;
    const depthFor = options.depthFor ?? ((feetY: number, mapHeight?: number) => characterDepth(feetY, mapHeight ?? 72 * 96));
    this.container = scene.add.container(base.x, base.y)
      .setScale(scale)
      .setDepth(depthFor(base.y + footY * scale, options.mapHeight));
    const pedestalTexture = options.neutralPedestal
      ? options.ensurePedestalTexture
        ? options.ensurePedestalTexture(scene, true)
        : PUZZLE_TEXTURES.lionBase
      : options.ensurePedestalTexture
        ? options.ensurePedestalTexture(scene, false)
        : PUZZLE_TEXTURES.lionBase;
    const pedestal = scene.add.image(0, 0, pedestalTexture)
      .setDisplaySize(pedestalSize, pedestalSize)
      .setRotation(options.neutralPedestal ? 0 : targetAngle);
    this.stream = scene.add.graphics();
    this.lionImage = scene.add.image(0, footY, options.lionTurnKey ?? DEFAULT_LION_TURN_KEY, 0)
      .setOrigin(0.5, this.turnSpec.foot / this.turnSpec.size);
    // 只在显式放大时才改显示尺寸：原尺寸（倍率 1）不写，缺 API 的旧假场景/测试替身行为不变。
    if (this.lionScale !== 1) {
      this.lionImage.setDisplaySize(this.turnSpec.size * this.lionScale, this.turnSpec.size * this.lionScale);
    }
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

  /** 转向动画是否完全落位（运行时信号）。 */
  get settled(): boolean {
    return this.turn.settled;
  }

  /** 当前狮嘴水弧的局部落水点（仅 `alwaysSpray` 用；供外部对齐入池涟漪与单测核验）。 */
  sprayLandingLocal(): MapPoint {
    const heading = this.headingAt(this.turn.frame);
    return sprayLandingLocal(
      heading.x,
      heading.y,
      this.flowing,
      this.options.sprayPoolDir ?? 2,
      this.options.sprayPoolReach ?? 174,
    );
  }

  private headingAt(frame: number): MapPoint {
    if (this.turnSpec.framesPerStep === LION_TURN.framesPerStep) {
      return lionHeading(frame / LION_TURN.framesPerStep);
    }
    return lionHeading(frame / this.turnSpec.framesPerStep);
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

  /** 立即把转向视觉收敛到目标朝向（跳过/读档/收尾幂等调用）。 */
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
    const revealFn = this.options.revealFor ?? defaultReveal;
    const fog = revealFn(cell[0], cell[1], visible, explored);
    const nearAlpha = this.options.nearRevealAlpha ?? 1;
    const show = fog.state !== 'visible' && this.options.nearAndKnown();
    this.container
      .setVisible(show ? true : fog.visible)
      .setAlpha(show ? nearAlpha : fog.alpha);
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
    const { x, y } = this.headingAt(frame);
    const s = this.lionScale;
    if (this.options.pointerStyle === 'none') {
      this.pointer.clear();
      return;
    }
    if (this.options.pointerStyle === 'subtle') {
      // 极细半透明方向刻度（不抢视觉、不冒充水流）：落在莲座外缘一小段细线。
      const r0 = 76 * s;
      const r1 = (88 + 10 * Math.max(0, -y)) * s;
      this.pointer.clear()
        .lineStyle(2, this.flowing ? colors.gold : colors.stoneHigh, this.flowing ? 0.7 : 0.36)
        .lineBetween(x * r0, y * r0, x * r1, y * r1);
      return;
    }
    // 北向须让箭尖露在鬃毛之外；前后移动距离都沿真实朝向，不改变指针角度。
    const r = (82 + 62 * Math.max(0, -y)) * s;
    const tip = r + 18 * s;
    const half = 11 * s;
    const triangle = [x * tip, y * tip, x * r - y * half, y * r + x * half, x * r + y * half, y * r - x * half] as const;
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
    const { x, y } = this.headingAt(this.turn.frame);
    const s = this.lionScale;
    g.lineStyle(4, colors.gold, 0.82).strokeCircle(0, 0, 74 * s);
    g.lineStyle(2, colors.waterLight, 0.6).strokeCircle(0, 0, 68 * s);
    g.lineStyle(7, colors.water, 0.95).lineBetween(x * 46 * s, y * 46 * s, x * 96 * s, y * 96 * s);
    g.lineStyle(2.5, colors.waterFoam, 0.96).lineBetween(x * 46 * s, y * 46 * s, x * 96 * s, y * 96 * s);
    if (reduced) return;
    for (let i = 0; i < 2; i += 1) {
      const p = (this.time / 900 + i * 0.5) % 1;
      const r = (57 + 24 * p) * s;
      g.lineStyle(2.5, colors.waterLight, (1 - p) * 0.8).strokeCircle(x * r, y * r, 5 + p * 11);
    }
  }

  /** `alwaysSpray`：常态狮嘴抛物线水弧 + 流动水珠 + 落点持续溅花（入池暖金圈 / 干岸白水花）。 */
  private drawSprayStream(reduced: boolean): void {
    const g = this.stream.clear();
    const frame = this.turn.frame;
    const { x: hx, y: hy } = this.headingAt(frame);
    const flowing = this.flowing;
    const spoutR = this.options.spraySpoutRadius ?? 54;
    const spout = spraySpoutLocal(hx, hy, spoutR, this.lionScale);
    const end = this.sprayLandingLocal();
    const spec: SprayArcSpec = {
      sx: spout.x,
      sy: spout.y,
      ex: end.x,
      ey: end.y,
      lift: hy < -0.05 ? (flowing ? 30 : 24) : flowing ? 86 : 38,
    };
    const segments = 18;
    const points: MapPoint[] = [];
    for (let i = 0; i <= segments; i += 1) points.push(sprayArcPoint(spec, i / segments));

    // 主水弧：青水体 + 亮青中层 + 白沫芯（圆头连续线，非生硬单条直线）
    strokeRoundPolyline(g, points, flowing ? 10.5 : 8.5, colors.water, flowing ? 0.88 : 0.84);
    strokeRoundPolyline(g, points, flowing ? 5.5 : 4.4, colors.waterLight, 0.92);
    strokeRoundPolyline(g, points, flowing ? 2.2 : 1.8, colors.waterFoam, 0.86);

    // 沿弧前行的水珠亮点（由 `this.time` 驱动，`updateVisual` 推进即流动）
    for (let k = 0; k < 3; k += 1) {
      const u = reduced ? (k + 1) / 4 : (this.time / 420 + k / 3) % 1;
      const p = sprayArcPoint(spec, u);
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

/** 为一组石狮图集登记帧切片（幂等；重进/重载安全）。 */
export function prepareLionFrames(
  scene: Phaser.Scene,
  textureKey: string,
  spec: { readonly size: number; readonly columns: number; readonly framesPerStep: number },
): void {
  const texture = scene.textures.get(textureKey);
  if (texture.has('0')) return;
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  const frameCount = 4 * spec.framesPerStep;
  for (let frame = 0; frame < frameCount; frame += 1) {
    texture.add(
      frame,
      0,
      (frame % spec.columns) * spec.size,
      Math.floor(frame / spec.columns) * spec.size,
      spec.size,
      spec.size,
    );
  }
}

function prepareFrames(
  scene: Phaser.Scene,
  textureKey: string,
  spec: { readonly size: number; readonly columns: number; readonly framesPerStep: number },
): void {
  prepareLionFrames(scene, textureKey, spec);
}

export const LION_ART_DEFAULTS = {
  lionTurnKey: DEFAULT_LION_TURN_KEY,
  turn: LION_TURN,
  footY: LION_FOOT_Y,
  pedestalSize: 150,
  /** 狮身/石座整体放大倍率（1 = 原尺寸；坤宁宫 4/3）。 */
  lionScale: 1,
  spriteScaleBase: 96,
} as const;
