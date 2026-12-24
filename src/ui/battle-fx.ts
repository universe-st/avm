import { settings } from '../app/settings';
import { ASSIST_COLORS } from '../theme/theme';
import Phaser from 'phaser';
import { enemyTargetSize, slotMarkerSize, type BattlePoint } from '../battle/layout';
import { DANGER, GOLD, INK, PAPER, SUCCESS } from './cinematic';
import { LAYERS } from '../render/layers';
import { impactRing, sparkBurst } from './fx-kit';

/**
 * 战斗表现层特效（原生层，即用即弃）。
 *
 * 与 `fx-kit` 的分工：这里只放**战斗语义**——斩击弧、命中烟尘、
 * 格挡护盾、协议压迫；通用冲击环/火花/震屏继续用 `fx-kit`。
 *
 * 所有坐标是设计坐标，depth 从 `LAYERS` 取；`reduced` 时去掉位移/闪烁，
 * 只保留静态图形与伤害信息。
 */

const DEG = Math.PI / 180;

export function pointOnCircle(
  center: { readonly x: number; readonly y: number },
  radius: number,
  angleDeg: number,
): BattlePoint {
  return {
    x: center.x + Math.cos(angleDeg * DEG) * radius,
    y: center.y - Math.sin(angleDeg * DEG) * radius,
  };
}

/** 采样一段圆弧（屏幕坐标系，0°=右、逆时针为正）。 */
export function arcPoints(
  center: { readonly x: number; readonly y: number },
  radius: number,
  fromDeg: number,
  toDeg: number,
  segments = 20,
): BattlePoint[] {
  const points: BattlePoint[] = [];
  const count = Math.max(2, Math.floor(segments));
  for (let index = 0; index <= count; index += 1) {
    const angle = fromDeg + ((toDeg - fromDeg) * index) / count;
    points.push(pointOnCircle(center, radius, angle));
  }
  return points;
}

/** 选择阶段共用暗色底线，亮砖与暗砖上都能看清轮廓。 */
export function drawEnemyMarker(
  g: Phaser.GameObjects.Graphics, point: BattlePoint, spacing: number,
  kind: 'available' | 'selected' | 'invalid', backstab = false,
): void {
  const { radiusX: rx, radiusY: ry } = enemyTargetSize(spacing);
  const x = point.x;
  const y = point.y + 4;
  const assist = settings.colorAssist;
  const color = assist ? ASSIST_COLORS[kind] : kind === 'invalid' ? 0xff544e : kind === 'selected' ? SUCCESS : 0xffdc54;
  for (const shadow of [true, false]) {
    g.lineStyle((shadow ? 8 : 4) + (assist ? 2 : 0), shadow ? INK : color, 1);
    if (kind === 'invalid') {
      // 偏到脚旁，避免被角色挡住。
      const cx = x + rx - 14;
      g.lineBetween(cx - 15, y - 16, cx + 15, y + 16);
      g.lineBetween(cx + 15, y - 16, cx - 15, y + 16);
      continue;
    }
    if (kind === 'selected') {
      g.strokeEllipse(x, y, rx * 2, ry * 2);
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
        const cx = x + dx * (rx + 5);
        const cy = y + dy * (ry + 3);
        g.beginPath().moveTo(cx - dx * 14, cy).lineTo(cx, cy).lineTo(cx, cy - dy * 12).strokePath();
      }
    } else {
      for (let i = 0; i < 16; i++) {
        const a = (i + 0.18) * Math.PI / 8;
        const b = (i + 0.82) * Math.PI / 8;
        g.lineBetween(x + rx * Math.cos(a), y + ry * Math.sin(a), x + rx * Math.cos(b), y + ry * Math.sin(b));
      }
    }
  }
  if (assist && kind !== 'invalid') {
    const cx = x + rx - 12;
    g.fillStyle(INK, 1).fillCircle(cx, y, 20);
    g.lineStyle(5, color, 1);
    if (kind === 'available') g.strokeCircle(cx, y, 10);
    else g.beginPath().moveTo(cx - 11, y).lineTo(cx - 3, y + 9).lineTo(cx + 12, y - 10).strokePath();
  }
  if (backstab) {
    const cx = x - rx + 12;
    g.fillStyle(INK, 1).fillCircle(cx, y, 20);
    g.lineStyle(4, color, 1);
    for (const dx of [-9, 1]) {
      g.beginPath().moveTo(cx + dx, y - 10).lineTo(cx + dx + 9, y).lineTo(cx + dx, y + 10).strokePath();
    }
  }
}

export {
  HOLD_GHOST_ALPHA,
  PENDING_HIGHLIGHT_DEPTH,
  SLOT_HIGHLIGHT_DEPTH,
  slotHighlightDepth,
} from './battle-highlight-plan';

/** 普通移动为空心环，落点内画从被击点向外的箭头，原位只画白环。 */
export function drawSlotRing(
  g: Phaser.GameObjects.Graphics, point: BattlePoint, spacing: number,
  kind: 'move' | 'stay' | 'land', origin?: BattlePoint,
): void {
  const { radiusX, radiusY, dy, outline, arrowRadius } = slotMarkerSize(spacing);
  const x = point.x;
  const y = point.y + dy;
  const color = kind === 'move' ? 0x539aff : kind === 'stay' ? PAPER : 0x79eaff;
  for (const shadow of [true, false]) {
    g.lineStyle(shadow ? outline : 4, shadow ? INK : color, 1);
    g.strokeEllipse(x, y, 2 * radiusX, 2 * radiusY);
  }
  if (origin) {
    const angle = Math.atan2(point.y - origin.y, x - origin.x);
    g.save().translateCanvas(x, y).rotateCanvas(angle);
    g.fillStyle(INK, 1).fillCircle(0, 0, arrowRadius);
    g.fillStyle(color, 1).fillTriangle(14, 0, -5, -11, -5, 11).fillRect(-14, -4, 10, 8);
    g.restore();
  }
}

/** 斩击弧：一次性的弧形刀光，命中帧播放。 */
export function slashArc(
  scene: Phaser.Scene,
  center: { readonly x: number; readonly y: number },
  facingDeg: number,
  options: {
    readonly radius?: number;
    readonly color?: number;
    readonly ms?: number;
    readonly reduced?: boolean;
    readonly depth?: number;
  } = {},
): void {
  const radius = options.radius ?? 110;
  const color = options.color ?? PAPER;
  const ms = options.ms ?? 260;
  const reduced = options.reduced === true;
  const depth = options.depth ?? LAYERS.effects + 10;

  const graphics = scene.add.graphics().setDepth(depth);
  const points = arcPoints(center, radius, facingDeg - 48, facingDeg + 48, 18);
  graphics.lineStyle(reduced ? 8 : 14, color, reduced ? 0.55 : 0.9);
  graphics.beginPath();
  graphics.moveTo(points[0]!.x, points[0]!.y);
  for (const point of points.slice(1)) graphics.lineTo(point.x, point.y);
  graphics.strokePath();

  if (reduced) {
    graphics.setAlpha(0.7);
    scene.time.delayedCall(120, () => graphics.destroy());
    return;
  }
  graphics.setScale(0.86);
  graphics.setAlpha(1);
  scene.tweens.add({
    targets: graphics,
    alpha: 0,
    scaleX: 1.06,
    scaleY: 1.06,
    duration: ms,
    ease: 'Quad.easeOut',
    onComplete: () => graphics.destroy(),
  });
}

/** 闪现残影：在同一位置放一张半透明贴图，快速淡出。 */
export function afterimage(
  scene: Phaser.Scene,
  textureKey: string,
  x: number,
  y: number,
  options: {
    readonly scale?: number;
    readonly flipX?: boolean;
    readonly alpha?: number;
    readonly ms?: number;
    readonly depth?: number;
    /**
     * 帧内身体中心 / 帧宽。帧动画条（`BattleStrikeStrip.originX`）的身体中心
     * 常常不在帧中心，残影必须跟着用同一个原点，否则会横向错开半个身子。
     */
    readonly originX?: number;
  } = {},
): Phaser.GameObjects.Image | null {
  if (!scene.textures.exists(textureKey)) return null;
  const image = scene.add
    .image(x, y, textureKey)
    .setOrigin(options.originX ?? 0.5, 0.985)
    .setScale(options.scale ?? 1)
    .setAlpha(options.alpha ?? 0.5)
    .setDepth(options.depth ?? LAYERS.effects);
  if (options.flipX === true) image.setFlipX(true);
  scene.tweens.add({
    targets: image,
    alpha: 0,
    duration: options.ms ?? 240,
    ease: 'Quad.easeOut',
    onComplete: () => image.destroy(),
  });
  return image;
}

/** 格挡护盾：胸前一圈冷白弧 + 细环。 */
export function guardShield(
  scene: Phaser.Scene,
  x: number,
  y: number,
  options: { readonly reduced?: boolean; readonly depth?: number } = {},
): void {
  const depth = options.depth ?? LAYERS.effects + 6;
  const graphics = scene.add.graphics().setDepth(depth);
  const center = { x, y };
  const points = arcPoints(center, 62, -62, 62, 14);
  graphics.lineStyle(7, PAPER, 0.82);
  graphics.beginPath();
  graphics.moveTo(points[0]!.x, points[0]!.y);
  for (const point of points.slice(1)) graphics.lineTo(point.x, point.y);
  graphics.strokePath();
  graphics.lineStyle(2, 0x9fc7ff, 0.6);
  graphics.strokeCircle(x, y, 74);
  if (options.reduced === true) {
    graphics.setAlpha(0.6);
    scene.time.delayedCall(160, () => graphics.destroy());
    return;
  }
  graphics.setAlpha(0.95);
  scene.tweens.add({
    targets: graphics,
    alpha: 0,
    scaleX: 1.12,
    scaleY: 1.12,
    duration: 320,
    ease: 'Quad.easeOut',
    onComplete: () => graphics.destroy(),
  });
}

/** 清除协议：红色地面环 + 两段压迫弧，持续到结算。 */
export function protocolPressure(
  scene: Phaser.Scene,
  x: number,
  y: number,
  options: { readonly reduced?: boolean } = {},
): Phaser.GameObjects.Graphics {
  const graphics = scene.add.graphics().setDepth(LAYERS.effects + 8);
  graphics.lineStyle(3, DANGER, 0.72);
  graphics.strokeEllipse(x, y + 4, 360, 110);
  graphics.lineStyle(6, DANGER, 0.5);
  graphics.strokeEllipse(x, y + 4, 260, 76);
  const left = arcPoints({ x, y: y - 70 }, 150, 18, 74, 12);
  const right = arcPoints({ x, y: y - 70 }, 150, 106, 162, 12);
  for (const points of [left, right]) {
    graphics.lineStyle(5, DANGER, 0.8);
    graphics.beginPath();
    graphics.moveTo(points[0]!.x, points[0]!.y);
    for (const point of points.slice(1)) graphics.lineTo(point.x, point.y);
    graphics.strokePath();
  }
  if (options.reduced !== true) {
    scene.tweens.add({
      targets: graphics,
      alpha: { from: 0.5, to: 1 },
      duration: 320,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
  return graphics;
}

/** 一次命中的组合反馈：冲击环 + 火花 + 可选震屏。 */
export function hitBurst(
  scene: Phaser.Scene,
  x: number,
  y: number,
  options: {
    readonly color?: number;
    readonly backstab?: boolean;
    readonly reduced?: boolean;
    readonly seed?: number;
    readonly depth?: number;
  } = {},
): void {
  const color = options.color ?? GOLD;
  impactRing(scene, x, y, {
    color,
    radius: options.backstab === true ? 116 : 82,
    ms: options.backstab === true ? 360 : 260,
    reduced: options.reduced,
    depth: options.depth ?? LAYERS.effects,
  });
  sparkBurst(scene, x, y, {
    color: options.backstab === true ? 0xffe3a8 : color,
    count: options.backstab === true ? 20 : 12,
    ...(options.seed === undefined ? {} : { seed: options.seed }),
    reduced: options.reduced,
    depth: options.depth ?? LAYERS.effects,
  });
}

/** 暗场压屏（协议/战败时用；reduced 时只留一层静态压暗）。 */
export function protocolScrim(scene: Phaser.Scene, reduced: boolean): Phaser.GameObjects.Rectangle {
  const graphics = scene.add
    .rectangle(0, 0, 720, 1700, INK, reduced ? 0.42 : 0.58)
    .setOrigin(0, 0)
    .setDepth(LAYERS.cinematic - 20);
  if (!reduced) {
    graphics.setAlpha(0);
    scene.tweens.add({ targets: graphics, alpha: 1, duration: 260, ease: 'Quad.easeOut' });
  }
  return graphics;
}

/**
 * 解离突刺的「光刃延伸」。
 *
 * 帧动画在突刺峰值时刃尖会冲出帧右缘（源视频的画幅限制），只看得见握柄；
 * 这里从手部向目标画一条冷白光刃，把被裁掉的部分补成「光」而不是「断掉的刀」。
 * 位置由场景按站位/朝向算好传进来，本函数不读战斗数据。
 */
export function bladeTrail(
  scene: Phaser.Scene,
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
  options: { readonly reduced?: boolean; readonly depth?: number } = {},
): void {
  const depth = options.depth ?? LAYERS.effects + 12;
  const graphics = scene.add.graphics().setDepth(depth);
  graphics.lineStyle(20, 0x7fe9ff, 0.16);
  graphics.lineBetween(from.x, from.y, to.x, to.y);
  graphics.lineStyle(10, 0xdff8ff, 0.55);
  graphics.lineBetween(from.x, from.y, to.x, to.y);
  graphics.lineStyle(4, 0xffffff, 0.95);
  graphics.lineBetween(from.x, from.y, to.x, to.y);
  graphics.fillStyle(0xffffff, 0.9);
  graphics.fillCircle(to.x, to.y, 6);

  if (options.reduced === true) {
    graphics.setAlpha(0.8);
    scene.time.delayedCall(120, () => graphics.destroy());
    return;
  }
  scene.tweens.add({
    targets: graphics,
    alpha: 0,
    duration: 320,
    ease: 'Quad.easeOut',
    onComplete: () => graphics.destroy(),
  });
}

/**
 * 舞台斜光束：一张 canvas 渐变贴图（软边、无色带、向下微微散开），用 Image 贴到地面上。
 *
 * 为什么不用 `fx-kit` 的 `addLightShaft`：它是 12 片 Graphics 多边形叠出来的，在 Phaser 4 的
 * WebGL 渲染下每片被填成**三角形**（截图里是一排锯齿），alpha 压到 0.1 才看不出来，一提亮就露馅。
 * 这里换成「逐行画横向渐变」的贴图：边缘是 cos² 软边，纵向从顶到底平滑衰减，同一组颜色全场景只生成一张。
 *
 * `reduced`：静态一帧（不呼吸）。返回的 Image 由调用方 `destroy()`（销毁时顺手停掉呼吸 tween）。
 */
export function lightBeam(
  scene: Phaser.Scene,
  opts: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly angleDeg?: number;
    readonly color?: number;
    readonly alpha?: number;
    readonly reduced?: boolean;
    readonly depth?: number;
  },
): Phaser.GameObjects.Image {
  const color = opts.color ?? PAPER;
  const alpha = Math.min(1, Math.max(0, opts.alpha ?? 0.34));
  const key = `__avm.fx.battle.beam.${color.toString(16)}`;
  if (!scene.textures.exists(key)) {
    const textureW = 96;
    const textureH = 256;
    const texture = scene.textures.createCanvas(key, textureW, textureH);
    if (texture) {
      const context = texture.context;
      const r = (color >> 16) & 0xff;
      const g = (color >> 8) & 0xff;
      const b = color & 0xff;
      // 逐行画：越往下越宽（1 → 1.35），横向上是 cos² 软边；纵向顶上一小段淡入，然后一路衰减到 0。
      for (let row = 0; row < textureH; row += 1) {
        const v = row / (textureH - 1);
        const half = (textureW / 2) * Math.min(1, 0.62 + 0.38 * v) * 1.35;
        const fadeIn = Math.min(1, v / 0.08);
        const fadeOut = Math.pow(1 - v, 1.25);
        const strength = fadeIn * fadeOut;
        if (strength <= 0.002) continue;
        const gradient = context.createLinearGradient(textureW / 2 - half, 0, textureW / 2 + half, 0);
        for (let stop = 0; stop <= 8; stop += 1) {
          const t = stop / 8;
          const bell = Math.pow(Math.cos((t - 0.5) * Math.PI), 2);
          gradient.addColorStop(t, `rgba(${r}, ${g}, ${b}, ${(bell * strength).toFixed(4)})`);
        }
        context.fillStyle = gradient;
        context.fillRect(0, row, textureW, 1);
      }
      texture.refresh();
    }
  }

  const beam = scene.add
    .image(opts.x, opts.y, key)
    .setOrigin(0.5, 0)
    .setDisplaySize(opts.width, opts.height)
    .setRotation(((opts.angleDeg ?? 0) * Math.PI) / 180)
    .setAlpha(alpha)
    .setDepth(opts.depth ?? LAYERS.props + 2);
  if (opts.reduced === true) return beam;
  // 呼吸：很慢的一亮一暗（3.2s 一程）；和行动者脚下那道 960ms 的柔光池不是同一个周期。
  const tween = scene.tweens.add({
    targets: beam,
    alpha: alpha * 0.7,
    duration: 3200,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });
  beam.once(Phaser.GameObjects.Events.DESTROY, () => tween.stop());
  return beam;
}

/**
 * 冲刺速度线：沿「起点 → 目标」方向在人物躯干高度拉几条细白线。
 *
 * 只给**解离突刺**这类长冲刺加码（普通攻击不画）；纯演出层，不参与命中/伤害/回合。
 * 抖动是 hash 决定的（同一个 seed 每次一模一样），预览可复现；`reduced` 只留静态线。
 */
export function speedLines(
  scene: Phaser.Scene,
  from: BattlePoint,
  to: BattlePoint,
  options: { readonly reduced?: boolean; readonly depth?: number; readonly seed?: number } = {},
): void {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < 2) return;
  const ux = dx / length;
  const uy = dy / length;
  const px = -uy;
  const py = ux;
  const seed = options.seed ?? 1;
  // 速度线画在躯干高度，而不是脚底——贴地会被地面纹理吃掉。
  const axisX = from.x;
  const axisY = from.y - 96;

  const graphics = scene.add.graphics().setDepth(options.depth ?? LAYERS.effects + 2);
  const count = 5;
  for (let index = 0; index < count; index += 1) {
    const noise = Math.abs(Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453) % 1;
    const offset = (index - (count - 1) / 2) * 26 + noise * 8;
    const start = 0.1 + noise * 0.25;
    const span = length * (0.55 + noise * 0.3);
    const ax = axisX + ux * length * start + px * offset;
    const ay = axisY + uy * length * start + py * offset;
    const bx = ax + ux * span;
    const by = ay + uy * span;
    graphics.lineStyle(3, 0xffffff, 0.26);
    graphics.lineBetween(ax, ay, bx, by);
    graphics.lineStyle(1.5, 0xdff8ff, 0.72);
    graphics.lineBetween(ax, ay, bx, by);
  }

  if (options.reduced === true) {
    graphics.setAlpha(0.55);
    scene.time.delayedCall(140, () => graphics.destroy());
    return;
  }
  graphics.setAlpha(0.95);
  scene.tweens.add({
    targets: graphics,
    alpha: 0,
    duration: 260,
    ease: 'Quad.easeOut',
    onComplete: () => graphics.destroy(),
  });
}
