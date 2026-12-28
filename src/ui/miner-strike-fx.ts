import Phaser from 'phaser';
import { LAYERS } from '../render/layers';
import { bladeTrail, slashArc, speedLines } from './battle-fx';
import { impactRing, screenRumble, shardBurst, sparkBurst } from './fx-kit';

/**
 * 三种普通矿工的技能表现层特效（2026-12-28 晚「全面美化攻击动作和特效」）。
 *
 * 帧条本身已经由游戏素材大师 AI 序列画出「角色动作 + 随身的弧光/火焰/扫描锥」；
 * 本模块只做**叠加在命中点的世界层演出**：方向性冲击弧、扩散地环、火星/金属碎片、
 * 镜头轻震，以及信息优势的雷达环 + 施法连线。纯表现，不参与判定。
 *
 * - 坐标全部是设计坐标（720 宽），depth 只取 `LAYERS.effects` 系；
 * - 随机量由 `seed` 决定，同一场战斗可复现；不使用 `Math.random()`；
 * - `reduced` 下只留静态短促图形，不缩放/不位移/不震屏（沿用 fx-kit 约定）；
 * - 一次性对象全部自毁，不需要调用方清理。
 */

export interface FxPoint {
  readonly x: number;
  readonly y: number;
}

export interface MinerStrikeFxInput {
  readonly skillId: string;
  /** 施法者原站位脚底（quake 的地环就落在它脚下）。 */
  readonly from: FxPoint;
  /** 受击目标脚底（命中弧/火星/碎片落在它躯干高度 ≈ -96）。 */
  readonly target: FxPoint;
  readonly reduced?: boolean;
  readonly speed?: number;
  readonly seed?: number;
}

export interface MinerInfoCastFxInput {
  /** 施法者头部中心。 */
  readonly caster: FxPoint;
  /** 受益目标头部中心（给自己时与 caster 基本重合）。 */
  readonly target: FxPoint;
  readonly reduced?: boolean;
  readonly speed?: number;
  readonly seed?: number;
}

const DEG = Math.PI / 180;
const EFFECTS = LAYERS.effects;

/** 三种单位的特效主色：清除=钻头橙金、巡逻=扫描黄绿、守卫=重拳赤金。 */
export const MINER_FX_COLORS = {
  clearGold: 0xffc45a,
  clearEmber: 0xff8a3d,
  clearCream: 0xfff1c8,
  patrolLime: 0xd8f26a,
  patrolYellow: 0xffe066,
  patrolRed: 0xff6b5a,
  guardGold: 0xffd166,
  guardRed: 0xff7a4a,
  guardSteel: 0xbfc7cf,
  quakeDust: 0xb79b7a,
  crackCore: 0x2a211c,
} as const;

function facingDeg(from: FxPoint, to: FxPoint): number {
  return Math.atan2(-(to.y - from.y), to.x - from.x) / DEG;
}

function normSpeed(speed: number | undefined): number {
  const value = speed ?? 1;
  return Number.isFinite(value) && value > 0 ? value : 1;
}

function later(scene: Phaser.Scene, ms: number, speed: number, fire: () => void): void {
  scene.time.delayedCall(Math.max(0, Math.round(ms / normSpeed(speed))), fire);
}

function ringAt(
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: number,
  radius: number,
  ms: number,
  reduced: boolean,
  speed: number,
  delayMs = 0,
  depth: number = EFFECTS,
): void {
  const fire = (): void => {
    impactRing(scene, x, y, { color, radius, ms: Math.round(ms / normSpeed(speed)), reduced, depth });
  };
  if (delayMs > 0) later(scene, delayMs, speed, fire);
  else fire();
}

function hash01(seed: number, index: number): number {
  return Math.abs(Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453) % 1;
}

/** 方向性冲击弧：以命中点为中心、朝目标方向展开的三层弧线（不是整圆，读作拳风/冲击锥）。 */
function shockCone(
  scene: Phaser.Scene,
  x: number,
  y: number,
  facing: number,
  color: number,
  reduced: boolean,
  speed: number,
  depth: number,
): void {
  const g = scene.add.graphics().setDepth(depth).setPosition(x, y).setRotation(-facing * DEG);
  for (let layer = 0; layer < 3; layer += 1) {
    const radius = 56 + layer * 27;
    const span = 44 - layer * 5;
    const points: Array<{ x: number; y: number }> = [];
    for (let step = -5; step <= 5; step += 1) {
      const angle = (span * step) / 5 * DEG;
      points.push({ x: Math.cos(angle) * radius, y: -Math.sin(angle) * radius });
    }
    g.lineStyle(layer === 0 ? 9 : 5, color, layer === 0 ? 0.34 : layer === 1 ? 0.72 : 0.95);
    g.beginPath();
    g.moveTo(points[0]!.x, points[0]!.y);
    for (const point of points.slice(1)) g.lineTo(point.x, point.y);
    g.strokePath();
  }
  if (reduced) {
    g.setAlpha(0.65);
    scene.time.delayedCall(180, () => g.destroy());
    return;
  }
  g.setScale(0.72);
  scene.tweens.add({
    targets: g,
    scaleX: 1.24,
    scaleY: 1.24,
    alpha: 0,
    duration: Math.round(310 / normSpeed(speed)),
    ease: 'Quad.easeOut',
    onComplete: () => g.destroy(),
  });
}

/** 砸地裂纹：从落地点向外放射的锯齿地裂，深色裂芯 + 余烬高光，淡出后自毁。 */
function groundCracks(
  scene: Phaser.Scene,
  x: number,
  y: number,
  reduced: boolean,
  speed: number,
  seed: number,
  depth: number,
): void {
  const g = scene.add.graphics().setDepth(depth);
  const count = 7;
  for (let branch = 0; branch < count; branch += 1) {
    const base = (branch / count) * Math.PI * 2 + hash01(seed, branch) * 0.35;
    const length = 76 + hash01(seed + 3, branch) * 74;
    let px = x + Math.cos(base) * 10;
    let py = y + Math.sin(base) * 5;
    const steps = 3;
    for (let step = 1; step <= steps; step += 1) {
      const wobble = (hash01(seed + 11 + step, branch) - 0.5) * 18;
      const nx = x + Math.cos(base) * (length * step) / steps + Math.cos(base + Math.PI / 2) * wobble;
      const ny = y + Math.sin(base) * (length * step) / steps * 0.42 + Math.sin(base + Math.PI / 2) * wobble * 0.45;
      g.lineStyle(step === 1 ? 7 : 3, MINER_FX_COLORS.crackCore, step === 1 ? 0.86 : 0.5);
      g.lineBetween(px, py, nx, ny);
      g.lineStyle(2, MINER_FX_COLORS.clearGold, step === 1 ? 0.9 : 0.55);
      g.lineBetween(px, py, nx, ny);
      px = nx;
      py = ny;
    }
  }
  if (reduced) {
    g.setAlpha(0.7);
    scene.time.delayedCall(220, () => g.destroy());
    return;
  }
  scene.tweens.add({
    targets: g,
    alpha: 0,
    duration: Math.round(460 / normSpeed(speed)),
    delay: 120,
    ease: 'Quad.easeOut',
    onComplete: () => g.destroy(),
  });
}

/** 施法连线：从雷达施法者头部连向受益目标的柔光信标线。 */
function linkBeam(
  scene: Phaser.Scene,
  from: FxPoint,
  to: FxPoint,
  color: number,
  reduced: boolean,
  speed: number,
  depth: number,
): void {
  const g = scene.add.graphics().setDepth(depth);
  g.lineStyle(18, color, 0.12).lineBetween(from.x, from.y, to.x, to.y);
  g.lineStyle(9, color, 0.34).lineBetween(from.x, from.y, to.x, to.y);
  g.lineStyle(3, 0xffffff, 0.88).lineBetween(from.x, from.y, to.x, to.y);
  const hotspot = scene.add.graphics().setDepth(depth + 1);
  hotspot.fillStyle(0xffffff, 0.92).fillCircle(from.x, from.y, 7);
  hotspot.fillStyle(color, 0.7).fillCircle(to.x, to.y, 11);
  hotspot.fillStyle(0xffffff, 0.95).fillCircle(to.x, to.y, 4);
  const finish = (): void => {
    g.destroy();
    hotspot.destroy();
  };
  if (reduced) {
    g.setAlpha(0.75);
    scene.time.delayedCall(140, finish);
    return;
  }
  scene.tweens.add({
    targets: [g, hotspot],
    alpha: 0,
    duration: Math.round(360 / normSpeed(speed)),
    ease: 'Quad.easeOut',
    onComplete: finish,
  });
}

/**
 * 敌方矿工技能命中时的世界层叠加特效（在 BattleActor 命中帧回调里调用）。
 * 未知 skillId 直接返回，不阻断回合。
 */
export function playMinerSkillImpactFx(scene: Phaser.Scene, input: MinerStrikeFxInput): void {
  const { skillId, from, target, reduced = false, seed = 1 } = input;
  const speed = normSpeed(input.speed);
  const facing = facingDeg(from, target);
  const tx = target.x;
  const ty = target.y - 96;

  switch (skillId) {
    case 'miner.sweep': {
      // 钻臂横扫：两道金橙弧光叠在目标前，火星与金属碎屑沿受击点爆开。
      slashArc(scene, { x: tx, y: ty }, facing, { radius: 172, color: MINER_FX_COLORS.clearGold, ms: 330, reduced, depth: EFFECTS + 12 });
      later(scene, 35, speed, () =>
        slashArc(scene, { x: tx, y: ty }, facing, { radius: 126, color: MINER_FX_COLORS.clearCream, ms: 260, reduced, depth: EFFECTS + 13 }),
      );
      ringAt(scene, tx, ty, MINER_FX_COLORS.clearGold, 126, 400, reduced, speed, 0, EFFECTS + 6);
      sparkBurst(scene, tx, ty, { color: MINER_FX_COLORS.clearGold, count: 20, seed, reduced, depth: EFFECTS + 8 });
      shardBurst(scene, tx, ty, { color: MINER_FX_COLORS.guardSteel, count: 8, seed: seed + 1, reduced, depth: EFFECTS + 7 });
      screenRumble(scene, { ms: 220, intensity: 0.008, reduced });
      return;
    }
    case 'miner.thrust': {
      // 钻头突进：从原位到目标的冷白钻痕 + 冲击环 + 金橙火星，略微震屏。
      bladeTrail(scene, { x: from.x, y: from.y - 96 }, { x: tx, y: ty }, { reduced, depth: EFFECTS + 12 });
      speedLines(scene, { x: from.x, y: from.y }, { x: target.x, y: target.y }, { reduced, seed, depth: EFFECTS + 2 });
      ringAt(scene, tx, ty, MINER_FX_COLORS.clearGold, 114, 360, reduced, speed, 0, EFFECTS + 6);
      sparkBurst(scene, tx, ty, { color: MINER_FX_COLORS.clearGold, count: 22, seed, reduced, depth: EFFECTS + 8 });
      sparkBurst(scene, tx, ty, { color: MINER_FX_COLORS.clearCream, count: 10, seed: seed + 5, reduced, depth: EFFECTS + 9 });
      shardBurst(scene, tx, ty, { color: MINER_FX_COLORS.guardSteel, count: 9, seed: seed + 7, reduced, depth: EFFECTS + 7 });
      screenRumble(scene, { ms: 200, intensity: 0.009, reduced });
      return;
    }
    case 'miner.quake': {
      // 核心脉冲砸地：以施法者脚下为圆心扩散三层地环 + 裂纹 + 余烬/尘土/碎屑，重震屏。
      const cx = from.x;
      const cy = from.y;
      ringAt(scene, cx, cy - 8, MINER_FX_COLORS.clearEmber, 220, 470, reduced, speed, 0, EFFECTS);
      ringAt(scene, cx, cy - 8, MINER_FX_COLORS.clearGold, 320, 540, reduced, speed, 70, EFFECTS - 2);
      ringAt(scene, cx, cy - 8, MINER_FX_COLORS.clearCream, 425, 620, reduced, speed, 140, EFFECTS - 4);
      groundCracks(scene, cx, cy - 4, reduced, speed, seed, EFFECTS + 1);
      sparkBurst(scene, cx, cy - 30, { color: MINER_FX_COLORS.clearGold, count: 22, seed, reduced, depth: EFFECTS + 8 });
      sparkBurst(scene, cx, cy - 24, { color: MINER_FX_COLORS.quakeDust, count: 16, seed: seed + 11, reduced, depth: EFFECTS + 5 });
      shardBurst(scene, cx, cy - 24, { color: 0x9aa7ae, count: 12, seed: seed + 3, reduced, depth: EFFECTS + 7 });
      screenRumble(scene, { ms: 360, intensity: 0.015, reduced });
      return;
    }
    case 'miner.patrol.scout': {
      // 侦查攻击：黄/红双弧 + 黄色冲击环 + 速度线 + 少量火星与金属碎片。
      slashArc(scene, { x: tx, y: ty }, facing, { radius: 132, color: MINER_FX_COLORS.patrolYellow, ms: 290, reduced, depth: EFFECTS + 12 });
      later(scene, 28, speed, () =>
        slashArc(scene, { x: tx, y: ty }, facing, { radius: 104, color: MINER_FX_COLORS.patrolRed, ms: 230, reduced, depth: EFFECTS + 13 }),
      );
      speedLines(scene, { x: from.x, y: from.y }, { x: target.x, y: target.y }, { reduced, seed, depth: EFFECTS + 2 });
      ringAt(scene, tx, ty, MINER_FX_COLORS.patrolYellow, 100, 330, reduced, speed, 0, EFFECTS + 6);
      sparkBurst(scene, tx, ty, { color: MINER_FX_COLORS.patrolYellow, count: 16, seed, reduced, depth: EFFECTS + 8 });
      shardBurst(scene, tx, ty, { color: MINER_FX_COLORS.patrolLime, count: 7, seed: seed + 2, reduced, depth: EFFECTS + 7 });
      screenRumble(scene, { ms: 140, intensity: 0.005, reduced });
      return;
    }
    case 'miner.guard.fist': {
      // 铁拳进攻：单臂重拳的拳风冲击锥 + 金红双环 + 火星/金属碎片，重震屏。
      shockCone(scene, tx, ty, facing, MINER_FX_COLORS.guardGold, reduced, speed, EFFECTS + 13);
      speedLines(scene, { x: from.x, y: from.y }, { x: target.x, y: target.y }, { reduced, seed, depth: EFFECTS + 2 });
      ringAt(scene, tx, ty, MINER_FX_COLORS.guardGold, 148, 420, reduced, speed, 0, EFFECTS + 6);
      ringAt(scene, tx, ty, MINER_FX_COLORS.guardRed, 206, 480, reduced, speed, 70, EFFECTS + 4);
      sparkBurst(scene, tx, ty, { color: MINER_FX_COLORS.guardGold, count: 22, seed, reduced, depth: EFFECTS + 8 });
      shardBurst(scene, tx, ty, { color: MINER_FX_COLORS.guardSteel, count: 12, seed: seed + 4, reduced, depth: EFFECTS + 7 });
      screenRumble(scene, { ms: 300, intensity: 0.013, reduced });
      return;
    }
    default:
      return;
  }
}

/**
 * 巡逻·信息优势的原地施法特效：施法者头部雷达环 + 到受益者的信标连线 + 目标处双环/星火。
 * 对应 strip 的 f04 扫描峰值；不改变施法时长与 buff 结算。
 */
export function playMinerInfoCastFx(scene: Phaser.Scene, input: MinerInfoCastFxInput): void {
  const { caster, target, reduced = false, seed = 1 } = input;
  const speed = normSpeed(input.speed);
  ringAt(scene, caster.x, caster.y, MINER_FX_COLORS.patrolYellow, 78, 360, reduced, speed, 0, EFFECTS + 6);
  ringAt(scene, caster.x, caster.y, MINER_FX_COLORS.patrolLime, 118, 460, reduced, speed, 70, EFFECTS + 4);
  sparkBurst(scene, caster.x, caster.y, { color: MINER_FX_COLORS.patrolYellow, count: 14, seed, reduced, depth: EFFECTS + 8 });
  sparkBurst(scene, caster.x, caster.y, { color: MINER_FX_COLORS.patrolLime, count: 10, seed: seed + 5, reduced, depth: EFFECTS + 7 });
  const distance = Math.hypot(target.x - caster.x, target.y - caster.y);
  if (distance > 8) {
    linkBeam(scene, caster, target, MINER_FX_COLORS.patrolLime, reduced, speed, EFFECTS + 9);
    ringAt(scene, target.x, target.y, MINER_FX_COLORS.patrolLime, 68, 320, reduced, speed, 120, EFFECTS + 5);
    ringAt(scene, target.x, target.y, MINER_FX_COLORS.patrolYellow, 96, 380, reduced, speed, 160, EFFECTS + 3);
    sparkBurst(scene, target.x, target.y, { color: MINER_FX_COLORS.patrolYellow, count: 12, seed: seed + 2, reduced, depth: EFFECTS + 8 });
  } else {
    ringAt(scene, caster.x, caster.y, MINER_FX_COLORS.patrolYellow, 96, 400, reduced, speed, 120, EFFECTS + 3);
  }
  screenRumble(scene, { ms: 120, intensity: 0.0035, reduced });
}
