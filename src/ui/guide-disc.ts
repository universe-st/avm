import Phaser from 'phaser';
import { TRACK_SKY as SKY, TRACK_SKY_DEEP as SKY_DEEP, TRACK_SKY_LIGHT as SKY_LIGHT } from '../theme/track-colors';
import type { MapPoint } from '../map/types';
import { LAYERS } from '../render/layers';

/**
 * 追踪任务脚下的「指引盘」（2026-12-09 邮件 254 第 4 条；2026-12-10 改版；
 * 2026-12-11 邮件 255 第 3 条并入任务系统）。
 *
 * 用户原话（254）：「追踪时，角色脚下出现带指引标的圆盘，指向被追踪者。中途因为剧情目标
 * 改变到草堆时，指引标方向改变。」
 * 用户原话（255 第 3 条）：「之前的蓝圈箭头逻辑并入此逻辑。之前宿舍地图的剧情也如此处理。」
 * → 这个盘不再只属于御膳房第三幕：寝室与御膳房共用它，指向的目标由**正在追踪的任务**
 *   的 `target` 给出（`src/story/quests.ts` 的 `questBearing()` 算朝向）。
 *
 * 2026-12-10 用户原话：「把脚底下这个箭头美化一下，改成圈边缘的小三角形就可以，
 * 圈要变成天蓝色并且带发光效果且闪烁。」
 *
 * 所以现在的形态是：**天蓝发光的圈 + 圈边缘的一圈小三角形**。
 * - 圈：天蓝主环 + ADD 混合的外发光（四层由粗到细的描边叠出灯圈光晕）；
 *   两个周期错开的 alpha 呼吸（780ms / 1240ms）叠在一起，看上去是「灯在一闪一闪」；
 * - 三角形：一圈 12 枚小三角沿环边**等弧长**排开（尖端朝外），另有一枚更大的指向三角
 *   落在**真实朝向**上——比原来那根又长又粗的双线大箭头轻得多；
 * - 朝向仍然是**真方向**（`atan2(target - feet)`），不是八方向之一；三角落点在椭圆上、
 *   按椭圆法线朝外，所以斜向时也真的对着目标。
 *
 * 三条设计约束（来自邮件与 AGENTS §15）不变：
 * - 是**地面**上的盘：depth 取 `LAYERS.guide`（迷雾之上、角色之下）。压在迷雾之上是
 *   必须的——指针经常指向还没探索的黑处，放 `markers` 里箭尖会被暗幕吃掉；
 *   压在角色之下则是为了「踩在脚下」，不挡人物。
 * - 盘面是扁椭圆（和交互金圈同一套地面透视），小三角的宽窄也跟着椭圆走，不会像
 *   硬贴一个圆环那样「立起来」。
 * - `prefers-reduced-motion` 下不呼吸（静态 alpha 1），形状与颜色照旧。
 */
const DISC_RADIUS_X = 76;
const DISC_RADIUS_Y = 38;
/**
 * 天蓝三档取自 `src/theme/track-colors.ts`（与任务面板「追踪中」同一份颜色）：
 * 主环 / 亮三角 / 盘面垫底各一档，这里只留本地别名，别再手写十六进制。
 */
const DARK = 0x04121a;

/** 圈边缘那枚小三角：尖端朝外的长度、底线半宽。 */
const TIP_LENGTH = 23;
const TIP_HALF_WIDTH = 10;

/** 方向三角两侧空出多少（弧度）：刻度在它附近留出豁口。 */
const TICK_GAP = 0.5;

/** 椭圆上参数 t 的点（屏幕坐标与 t 同一套：y 向下）。 */
function ellipsePoint(t: number): { x: number; y: number } {
  return { x: Math.cos(t) * DISC_RADIUS_X, y: Math.sin(t) * DISC_RADIUS_Y };
}

/** 圈边缘小刻度：绕一圈的个数、长度与半宽（比指向三角小一号）。 */
const TICK_COUNT = 12;
const TICK_LENGTH = 12;
const TICK_HALF_WIDTH = 5;

/**
 * 沿椭圆按**弧长**均匀取参数角。
 *
 * 按 t 等分会在左右两个尖端挤成一堆、上下反而很稀（椭圆参数角不是弧长角），
 * 刻度环看着就歪了；这里用 360 段折线当尺子反查。
 */
function evenEllipseAngles(count: number): number[] {
  const steps = 360;
  const cumulative: number[] = [0];
  let total = 0;
  for (let i = 1; i <= steps; i += 1) {
    const t = (i / steps) * Math.PI * 2;
    // |d/dt (RX cos t, RY sin t)|
    total += Math.hypot(DISC_RADIUS_X * Math.sin(t), DISC_RADIUS_Y * Math.cos(t)) * (Math.PI * 2 / steps);
    cumulative.push(total);
  }
  const result: number[] = [];
  let cursor = 0;
  for (let k = 0; k < count; k += 1) {
    const target = (k / count) * total;
    while (cursor < steps && (cumulative[cursor + 1] ?? total) < target) cursor += 1;
    const from = cumulative[cursor] ?? 0;
    const to = cumulative[cursor + 1] ?? total;
    const span = to - from || 1;
    result.push(((cursor + (target - from) / span) / steps) * Math.PI * 2);
  }
  return result;
}

/** 刻度的参数角只跟几何有关，算一次就够（bearing 变化只需跳过豁口附近那几枚）。 */
const TICK_ANGLES = evenEllipseAngles(TICK_COUNT);

/** 椭圆在 t 处的外法线（按半径归一后的梯度）。 */
function ellipseNormal(t: number): { x: number; y: number } {
  const gx = Math.cos(t) / DISC_RADIUS_X;
  const gy = Math.sin(t) / DISC_RADIUS_Y;
  const len = Math.hypot(gx, gy) || 1;
  return { x: gx / len, y: gy / len };
}

export class GuideDisc {
  private readonly container: Phaser.GameObjects.Container;
  /** 静态部分：天蓝主环（只画一次；bearing 变化时只重画刻度与三角）。 */
  private readonly ring: Phaser.GameObjects.Graphics;
  /** 外发光：ADD 混合的粗描边，单独一层才能只让光晕闪。 */
  private readonly glow: Phaser.GameObjects.Graphics;
  /** 动态部分：圈边缘的小三角（跟着 bearing 重画）。 */
  private readonly tips: Phaser.GameObjects.Graphics;
  /** 小三角的柔光：ADD 混合，跟三角一起重画。 */
  private readonly tipsGlow: Phaser.GameObjects.Graphics;
  private readonly pulse: Phaser.Tweens.Tween | null;
  private readonly glowPulse: Phaser.Tweens.Tween | null;
  private bearing = Number.NaN;
  private visible = false;

  constructor(scene: Phaser.Scene, reduced = false) {
    this.glow = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    this.ring = scene.add.graphics();
    this.tipsGlow = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    this.tips = scene.add.graphics();
    this.container = scene.add
      .container(0, 0, [this.glow, this.ring, this.tipsGlow, this.tips])
      .setDepth(LAYERS.guide)
      .setVisible(false);
    this.drawRing();

    this.pulse = reduced
      ? null
      : scene.tweens.add({
          targets: this.container,
          alpha: { from: 1, to: 0.7 },
          duration: 780,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
    // 光晕自己再来一层更慢的呼吸：两个周期错开，看上去像「灯在一闪一闪」，
    // 而不是整块贴图一起淡入淡出。
    this.glowPulse = reduced
      ? null
      : scene.tweens.add({
          targets: [this.glow, this.tipsGlow],
          alpha: { from: 0.45, to: 1 },
          duration: 1240,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
    // 还没显示过之前别让它在后台空转。
    this.pulse?.pause();
    this.glowPulse?.pause();
  }

  /** 只读状态：DEV 后门用它断言「盘在不在、指向三角朝哪」，不靠截图猜。 */
  get state(): { visible: boolean; bearing: number } {
    return { visible: this.visible, bearing: this.bearing };
  }

  /**
   * 把盘钉在脚下、指向三角朝向目标。
   *
   * `bearing` 与目标同一个坐标系（世界像素），由 `questBearing()`（`src/story/quests.ts`）算好传进来；
   * 朝向变化很小时不重画（玩家绕着目标走会每帧抖一点，重画是白费）。
   */
  showAt(feet: MapPoint, bearing: number, force = false): void {
    this.container.setPosition(feet.x, feet.y + 10);
    if (!this.visible) {
      this.visible = true;
      this.container.setVisible(true);
      this.pulse?.resume();
      this.glowPulse?.resume();
      force = true;
    }
    if (force || Number.isNaN(this.bearing) || Math.abs(Phaser.Math.Angle.Wrap(bearing - this.bearing)) > 0.02) {
      this.bearing = bearing;
      this.drawTips(bearing);
    }
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.bearing = Number.NaN;
    this.container.setVisible(false);
    this.pulse?.pause();
    this.glowPulse?.pause();
  }

  destroy(): void {
    this.pulse?.remove();
    this.glowPulse?.remove();
    this.container.destroy(true);
  }

  /** 天蓝的圈：深色垫底（浅色地面也读得清）+ 半透明盘面 + 双线主环。只画一次。 */
  private drawRing(): void {
    const g = this.glow;
    g.clear();
    // 外发光：由粗到细四层，ADD 叠出「灯圈」的柔光。
    for (const [width, alpha] of [
      [48, 0.03],
      [34, 0.05],
      [22, 0.09],
      [12, 0.16],
    ] as const) {
      g.lineStyle(width, SKY, alpha);
      g.strokeEllipse(0, 0, DISC_RADIUS_X * 2, DISC_RADIUS_Y * 2);
    }
    // 盘面上再铺一层极淡的冷光，让「盘」本身也发亮，不是只有一圈线。
    g.fillStyle(SKY, 0.05);
    g.fillEllipse(0, 0, DISC_RADIUS_X * 2 - 6, DISC_RADIUS_Y * 2 - 6);

    const r = this.ring;
    r.clear();
    // 深色垫底：干草/砖地这类浅色地面上，天蓝细线才不会糊掉。
    r.lineStyle(8, DARK, 0.3);
    r.strokeEllipse(0, 0, DISC_RADIUS_X * 2 + 2, DISC_RADIUS_Y * 2 + 2);
    r.fillStyle(SKY_DEEP, 0.12);
    r.fillEllipse(0, 0, DISC_RADIUS_X * 2, DISC_RADIUS_Y * 2);
    r.fillStyle(SKY, 0.06);
    r.fillEllipse(0, 0, DISC_RADIUS_X * 1.1, DISC_RADIUS_Y * 1.1);
    // 主环 + 内侧细线（双线像仪表盘，单线会显得像随手画的圈）。
    r.lineStyle(3, SKY, 0.95);
    r.strokeEllipse(0, 0, DISC_RADIUS_X * 2, DISC_RADIUS_Y * 2);
    r.lineStyle(1.5, SKY_LIGHT, 0.42);
    r.strokeEllipse(0, 0, DISC_RADIUS_X * 2 - 12, DISC_RADIUS_Y * 2 - 12);
    // 盘心一个小点：让「从这里出发」有一眼可辨的原点。
    r.fillStyle(SKY_LIGHT, 0.7);
    r.fillCircle(0, 0, 3.5);
  }

  /**
   * 圈边缘的小三角：一圈刻度（等弧长）+ 一枚更大的指向三角。
   *
   * 指向三角底边压在圈线上、尖端沿**椭圆法线**朝外——用「沿 bearing 拉一条直线」的画法
   * 在斜向上会浮出/陷进圈里，看起来像贴歪了。刻度在指向那一侧留出豁口（`TICK_GAP`），
   * 方向三角才不会混进一排锯齿里。
   */
  private drawTips(bearing: number): void {
    const g = this.tips;
    const glow = this.tipsGlow;
    g.clear();
    glow.clear();
    // 圈边刻度：整圈小三角，但**指向那一侧留出一个豁口**，让方向三角单独站住。
    // （刻度与方向一起按 bearing 重画；tick 计算量很小，换的是「方向一眼可读」。）
    g.fillStyle(SKY, 0.42);
    for (const t of TICK_ANGLES) {
      const delta = Math.abs(Phaser.Math.Angle.Wrap(t - bearing));
      if (delta < TICK_GAP) continue;
      this.fillEdgeTriangle(g, t, TICK_LENGTH, TICK_HALF_WIDTH, 4);
    }
    // 柔光层（ADD）只填不描边：一圈放大 1.22 倍的淡蓝垫在三角后面，
    // 三角才和圆环是同一盏灯，而不是贴上去的一枚亮片。
    this.glowTip(glow, bearing, TIP_LENGTH * 1.22, TIP_HALF_WIDTH * 1.22, 0.5);
    this.solidTip(g, bearing, TIP_LENGTH, TIP_HALF_WIDTH, 1);
  }

  /** 三角的三个顶点：底边中心在圈线上（法线抬 1.5px），尖端沿法线伸出。 */
  private tipVertices(
    t: number,
    length: number,
    halfWidth: number,
    lift = 1.5,
  ): { tip: MapPoint; left: MapPoint; right: MapPoint } {
    const point = ellipsePoint(t);
    const normal = ellipseNormal(t);
    const tangent = { x: -normal.y, y: normal.x };
    const base = { x: point.x + normal.x * lift, y: point.y + normal.y * lift };
    return {
      tip: { x: point.x + normal.x * length, y: point.y + normal.y * length },
      left: { x: base.x + tangent.x * halfWidth, y: base.y + tangent.y * halfWidth },
      right: { x: base.x - tangent.x * halfWidth, y: base.y - tangent.y * halfWidth },
    };
  }

  /** 只填不描边的三角（刻度与柔光层共用）。 */
  private fillEdgeTriangle(
    g: Phaser.GameObjects.Graphics,
    t: number,
    length: number,
    halfWidth: number,
    lift = 1.5,
  ): void {
    const v = this.tipVertices(t, length, halfWidth, lift);
    g.beginPath();
    g.moveTo(v.tip.x, v.tip.y);
    g.lineTo(v.left.x, v.left.y);
    g.lineTo(v.right.x, v.right.y);
    g.closePath();
    g.fillPath();
  }

  /** ADD 层的柔光三角：只有填充，没有描边。 */
  private glowTip(
    g: Phaser.GameObjects.Graphics,
    t: number,
    length: number,
    halfWidth: number,
    alpha: number,
  ): void {
    g.fillStyle(SKY, alpha);
    this.fillEdgeTriangle(g, t, length, halfWidth);
  }

  /** 实心三角：深色垫底描边救浅色地面的可读性，再填亮蓝。 */
  private solidTip(
    g: Phaser.GameObjects.Graphics,
    t: number,
    length: number,
    halfWidth: number,
    alpha: number,
  ): void {
    const v = this.tipVertices(t, length, halfWidth);
    g.lineStyle(3, DARK, 0.3 * alpha);
    g.beginPath();
    g.moveTo(v.tip.x, v.tip.y);
    g.lineTo(v.left.x, v.left.y);
    g.lineTo(v.right.x, v.right.y);
    g.closePath();
    g.strokePath();

    g.fillStyle(SKY_LIGHT, 0.95 * alpha);
    g.beginPath();
    g.moveTo(v.tip.x, v.tip.y);
    g.lineTo(v.left.x, v.left.y);
    g.lineTo(v.right.x, v.right.y);
    g.closePath();
    g.fillPath();
  }
}
