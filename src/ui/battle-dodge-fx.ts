import Phaser from 'phaser';
import { getViewportPlan } from '../app/viewport';
import { LAYERS } from '../render/layers';
import { GOLD, INK, PAPER, makeSceneText } from './cinematic';
import {
  DODGE_FX_TIMING,
  DODGE_LABEL_STYLE,
  DODGE_LABEL_TEXT,
  normalizeDodgeDirection,
  planDodgeLabel,
  type DodgeLabelPlan,
  type DodgePoint,
} from './battle-dodge-plan';
import { afterimage, arcPoints, speedLines } from './battle-fx';
import { impactRing, sparkBurst } from './fx-kit';

/**
 * 战斗「闪避」演出（纯表现，邮件 uid=274）。
 *
 * - `playDodgeLabel`：醒目的「闪避」大字——鎏金外圈 + 宣纸白主字 + 墨色描边（2026-12-21 用户要求整体缩为原宽高的一半），
 *   弹入放大（0.28 → 1.24）→ 回弹到 1.0 → 停留 → 斜向飞出淡出；非 reduced 附带
 *   两层文字拖尾。`reduced` 下保留同一位置、同一配色的静态大字，只停留淡出。
 * - `playDodgeBurst`：非 reduced 的层次特效——起点三层斜向拖影 + 落点余像、
 *   路径速度线、弧形刀光、双冲击环、金/白星芒与两簇微粒高光。
 *
 * 对象全部是一次性的：tween `onComplete` 自毁（Phaser 场景关闭时随 displayList/tween 清理），
 * 不挂 update 轮询、不修改任何战斗判定/数值。命名 `dodge-*` 供 DEV 验收读取。
 */

export interface DodgeLabelOptions {
  readonly from: DodgePoint;
  readonly to: DodgePoint;
  /** 闪避者落点的头顶 y（`actor.headPoint.y`）。 */
  readonly headY: number;
  readonly reduced: boolean;
  readonly designWidth?: number;
  readonly fieldTop?: number;
  readonly fieldBottom?: number;
  /** 演出倍率（与 `actionSpeed` 一致；缺省 1）。 */
  readonly speed?: number;
}

export interface DodgeLabelHandle {
  readonly container: Phaser.GameObjects.Container;
  readonly plan: DodgeLabelPlan;
}

const speedOf = (speed: number | undefined): number =>
  speed !== undefined && Number.isFinite(speed) && speed > 0 ? speed : 1;

/** 大字「闪避」。无论 reduced 与否都会调用，且始终先于特效/位移。 */
export function playDodgeLabel(
  scene: Phaser.Scene,
  options: DodgeLabelOptions,
): DodgeLabelHandle {
  const speed = speedOf(options.speed);
  const ms = (base: number): number => Math.max(1, Math.round(base / speed));
  const plan = planDodgeLabel({
    x: options.to.x,
    headY: options.headY,
    designWidth: options.designWidth ?? getViewportPlan().designWidth,
    ...(options.fieldTop === undefined ? {} : { fieldTop: options.fieldTop }),
    ...(options.fieldBottom === undefined ? {} : { fieldBottom: options.fieldBottom }),
  });
  const dir = normalizeDodgeDirection(options.from, options.to);
  const children: Phaser.GameObjects.GameObject[] = [];

  if (!options.reduced) {
    // 两层文字拖尾：逆着闪避方向错开，像字被闪身甩在身后（随字号减半：22/12）。
    [22, 12].forEach((distance, index) => {
      const echo = makeSceneText(scene, 0, 0, DODGE_LABEL_TEXT, {
        size: DODGE_LABEL_STYLE.mainSize,
        color: GOLD,
        depth: LAYERS.effects + 78,
        stroke: DODGE_LABEL_STYLE.mainStroke,
        bold: true,
      })
        .setAlpha(index === 0 ? 0.34 : 0.2)
        .setScale(index === 0 ? 0.92 : 0.84)
        .setPosition(-dir.x * distance, -dir.y * distance)
        .setName(`dodge-label-echo-${index + 1}`);
      children.push(echo);
    });
  }

  // 外圈鎏金大字（带墨色粗描边），主字宣纸白压在上面，形成「金边 + 墨描边 + 白字芯」。
  const rim = makeSceneText(scene, 0, 0, DODGE_LABEL_TEXT, {
    size: DODGE_LABEL_STYLE.rimSize,
    color: GOLD,
    depth: LAYERS.effects + 79,
    stroke: DODGE_LABEL_STYLE.rimStroke,
    bold: true,
  }).setName('dodge-label-rim');
  const main = makeSceneText(scene, 0, 0, DODGE_LABEL_TEXT, {
    size: DODGE_LABEL_STYLE.mainSize,
    color: PAPER,
    depth: LAYERS.effects + 80,
    stroke: DODGE_LABEL_STYLE.mainStroke,
    bold: true,
  }).setName('dodge-label-main');
  children.push(rim, main);

  const container = scene.add
    .container(plan.x, plan.y, children)
    .setDepth(LAYERS.effects + 80)
    .setName('dodge-label');
  container.setData('dodgePlan', plan);

  if (options.reduced) {
    // 减弱动效：不缩放、不飞、不闪，静态大字停一下再淡出。
    container.setScale(1).setAlpha(1);
    scene.tweens.add({
      targets: container,
      alpha: 0,
      delay: ms(DODGE_FX_TIMING.reducedHoldMs),
      duration: ms(DODGE_FX_TIMING.reducedFadeMs),
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (container.scene) container.destroy();
      },
    });
    return { container, plan };
  }

  const tilt = dir.x >= 0 ? -0.09 : 0.09;
  container.setScale(0.28).setAlpha(0).setRotation(tilt);
  scene.tweens.add({
    targets: container,
    scaleX: 1.16,
    scaleY: 1.16,
    alpha: 1,
    rotation: tilt * 0.32,
    duration: ms(DODGE_FX_TIMING.enterMs),
    ease: 'Back.easeOut',
    onComplete: () => {
      if (!container.scene) return;
      scene.tweens.add({
        targets: container,
        scaleX: 1,
        scaleY: 1,
        duration: ms(DODGE_FX_TIMING.settleMs),
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!container.scene) return;
          scene.time.delayedCall(ms(DODGE_FX_TIMING.holdMs), () => {
            if (!container.scene) return;
            const side = dir.x >= 0 ? 1 : -1;
            scene.tweens.add({
              targets: container,
              x: plan.x + side * 22,
              y: plan.y - 23,
              rotation: side * 0.12,
              alpha: 0,
              scaleX: 0.86,
              scaleY: 0.86,
              duration: ms(DODGE_FX_TIMING.exitMs),
              ease: 'Quad.easeIn',
              onComplete: () => {
                if (container.scene) container.destroy();
              },
            });
          });
        },
      });
    },
  });
  return { container, plan };
}

export interface DodgeBurstOptions {
  readonly textureKey: string;
  readonly from: DodgePoint;
  readonly to: DodgePoint;
  readonly headY: number;
  readonly scale: number;
  readonly flipX: boolean;
  readonly originX?: number;
  readonly reduced: boolean;
  readonly seed?: number;
  readonly depth?: number;
  readonly speed?: number;
}

/** 闪避的非位移特效层；`reduced` 时整段跳过（只保留大字与音效）。 */
export function playDodgeBurst(scene: Phaser.Scene, options: DodgeBurstOptions): void {
  if (options.reduced) return;
  const speed = speedOf(options.speed);
  const ms = (base: number): number => Math.max(1, Math.round(base / speed));
  const depth = options.depth ?? LAYERS.effects;
  const from = options.from;
  const to = options.to;
  const dir = normalizeDodgeDirection(from, to);
  const length = Math.max(1, Math.hypot(to.x - from.x, to.y - from.y));
  const seed = options.seed ?? 1;
  // 躯干高度：取角色身高的一半左右（贴地会被地面纹理吃掉）。
  const torsoLift = Math.max(70, Math.min(130, (to.y - options.headY) * 0.52));
  const torso = { x: to.x, y: to.y - torsoLift };

  // 1) 起点多重斜向拖影 + 落点余像（沿闪避方向拖出、渐隐）。
  for (let index = 0; index < 3; index += 1) {
    const t = index * 0.24;
    const gx = Phaser.Math.Linear(from.x, to.x, t);
    const gy = Phaser.Math.Linear(from.y, to.y, t);
    const ghost = afterimage(scene, options.textureKey, gx, gy, {
      scale: options.scale,
      flipX: options.flipX,
      alpha: 0.44 - index * 0.12,
      ms: ms(DODGE_FX_TIMING.ghostMs + index * 40),
      depth: depth + 4 + index,
      ...(options.originX === undefined ? {} : { originX: options.originX }),
    });
    if (!ghost) continue;
    ghost.setName(`dodge-ghost-${index}`);
    scene.tweens.add({
      targets: ghost,
      x: gx + dir.x * (18 + index * 8),
      y: gy + dir.y * (18 + index * 8) - 6 - index * 2,
      duration: ms(DODGE_FX_TIMING.ghostMs),
      ease: 'Quad.easeOut',
    });
  }
  const landingGhost = afterimage(scene, options.textureKey, to.x, to.y, {
    scale: options.scale,
    flipX: options.flipX,
    alpha: 0.24,
    ms: ms(220),
    depth: depth + 3,
    ...(options.originX === undefined ? {} : { originX: options.originX }),
  });
  if (landingGhost) {
    landingGhost.setName('dodge-ghost-landing');
    scene.tweens.add({
      targets: landingGhost,
      x: to.x + dir.x * 10,
      y: to.y - 8,
      duration: ms(220),
      ease: 'Quad.easeOut',
    });
  }

  // 2) 路径速度线：沿用 battle-fx 的 5 线速度线，再叠一层更亮更长的流线。
  speedLines(scene, from, to, {
    reduced: false,
    depth: depth + 2,
    seed,
  });
  const streak = scene.add.graphics().setDepth(depth + 3).setName('dodge-streaks');
  const perp = { x: -dir.y, y: dir.x };
  for (let index = 0; index < 7; index += 1) {
    const row = index - 3;
    const offset = row * 12 + ((index * 7) % 5 - 2) * 2;
    const startT = 0.08 + ((index * 17) % 7) / 30;
    const span = Math.min(length * 0.9, length * (0.45 + ((index * 5) % 4) * 0.09));
    const ax = from.x + dir.x * length * startT + perp.x * offset;
    const ay = from.y - torsoLift + dir.y * length * startT + perp.y * offset;
    const bx = ax + dir.x * span;
    const by = ay + dir.y * span;
    streak.lineStyle(5, GOLD, 0.16);
    streak.lineBetween(ax, ay, bx, by);
    streak.lineStyle(2, PAPER, 0.78);
    streak.lineBetween(ax, ay, bx, by);
  }
  streak.setBlendMode(Phaser.BlendModes.ADD);
  scene.tweens.add({
    targets: streak,
    alpha: 0,
    x: dir.x * 10,
    duration: ms(DODGE_FX_TIMING.streakMs),
    ease: 'Quad.easeOut',
    onComplete: () => streak.destroy(),
  });

  // 3) 弧形刀光：贴着闪避方向甩出的一弯双色月牙。
  const arc = scene.add.graphics().setDepth(depth + 5).setName('dodge-arc').setPosition(torso.x, torso.y);
  const baseDeg = (Math.atan2(-dir.y, dir.x) * 180) / Math.PI;
  const outer = arcPoints({ x: 0, y: 0 }, 98, baseDeg - 105, baseDeg - 15, 22);
  const inner = arcPoints({ x: 0, y: 0 }, 82, baseDeg - 92, baseDeg - 28, 18);
  const stroke = (points: readonly DodgePoint[], width: number, color: number, alpha: number): void => {
    arc.lineStyle(width, color, alpha);
    arc.beginPath();
    arc.moveTo(points[0]!.x, points[0]!.y);
    for (const point of points.slice(1)) arc.lineTo(point.x, point.y);
    arc.strokePath();
  };
  stroke(outer, 11, GOLD, 0.46);
  stroke(inner, 4, PAPER, 0.92);
  arc.setBlendMode(Phaser.BlendModes.ADD);
  arc.setScale(0.7).setAlpha(0.96).setRotation(0);
  scene.tweens.add({
    targets: arc,
    scaleX: 1.16,
    scaleY: 1.16,
    rotation: (dir.x >= 0 ? 1 : -1) * 0.26,
    alpha: 0,
    duration: ms(DODGE_FX_TIMING.arcMs),
    ease: 'Cubic.easeOut',
    onComplete: () => arc.destroy(),
  });

  // 4) 落点冲击环 ×2 + 金/白两簇微粒。
  impactRing(scene, torso.x, torso.y, {
    color: GOLD,
    radius: 76,
    ms: ms(DODGE_FX_TIMING.ringMs),
    reduced: false,
    depth: depth + 6,
  });
  impactRing(scene, torso.x, torso.y, {
    color: PAPER,
    radius: 46,
    ms: ms(DODGE_FX_TIMING.ringMs - 80),
    reduced: false,
    depth: depth + 7,
  });
  sparkBurst(scene, torso.x, torso.y, {
    color: GOLD,
    count: 12,
    seed,
    reduced: false,
    depth: depth + 8,
  });
  sparkBurst(scene, torso.x, torso.y, {
    color: PAPER,
    count: 8,
    seed: seed + 31,
    reduced: false,
    depth: depth + 8,
  });

  // 5) 落点星芒高光：四长四短十字闪光，ADD 混合。
  const star = scene.add.graphics().setDepth(depth + 9).setName('dodge-starburst').setPosition(torso.x, torso.y);
  star.setBlendMode(Phaser.BlendModes.ADD);
  const drawStar = (radius: number, color: number, width: number, alpha: number): void => {
    star.lineStyle(width, color, alpha);
    star.lineBetween(-radius, 0, radius, 0);
    star.lineBetween(0, -radius, 0, radius);
    const diag = radius * 0.46;
    star.lineBetween(-diag, -diag, diag, diag);
    star.lineBetween(-diag, diag, diag, -diag);
  };
  drawStar(64, GOLD, 10, 0.55);
  drawStar(48, PAPER, 4, 0.95);
  star.fillStyle(INK, 0.85).fillCircle(0, 0, 7);
  star.fillStyle(PAPER, 0.95).fillCircle(0, 0, 3.5);
  star.setScale(0.3).setAlpha(0.95).setRotation(-0.2);
  scene.tweens.add({
    targets: star,
    scaleX: 1.22,
    scaleY: 1.22,
    rotation: 0.24,
    alpha: 0,
    duration: ms(DODGE_FX_TIMING.starburstMs),
    ease: 'Cubic.easeOut',
    onComplete: () => star.destroy(),
  });
}
