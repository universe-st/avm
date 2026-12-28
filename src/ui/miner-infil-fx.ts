import Phaser from 'phaser';
import { LAYERS } from '../render/layers';
import { impactRing, screenRumble, shardBurst, sparkBurst } from './fx-kit';

/**
 * 梦域幻影 → 矿工「蚀变」变身的表现层特效（2026-12-28 用户：「幻影变成矿工时候也要有特效和音效」）。
 *
 * 两段式：
 * - 侵蚀蓄力（换贴图前）：暗红地环 + 胸口红环 + 横向故障扫描条 + 红色火星 + 轻震；
 * - 蚀变显形（换贴图瞬间）：白金核心环 + 暗红大环 + 竖向光柱 + 金属碎屑/火花 + 收势震动。
 * 纯表现层，不参与蚀变概率/换装判定；全部自毁；reduced 只留静态短促图形。
 * 全屏闪白已刻意不用（命中瞬间会遮住新造型）；旧服务器/新造型交叉淡化由 BattleActor 的 alpha/scale 补间负责。
 */

export interface InfiltrationFxInput {
  /** 敌人站位脚底（设计坐标）。 */
  readonly x: number;
  readonly y: number;
  readonly reduced?: boolean;
  readonly speed?: number;
  readonly seed?: number;
}

const EFFECTS = LAYERS.effects;

export const INFILTRATION_FX_COLORS = {
  crimson: 0xd0425a,
  ember: 0xff6b4a,
  gold: 0xffd36a,
  white: 0xfff6e0,
  glitch: 0x7fe7ff,
  steel: 0xbfc7cf,
} as const;

function speedOf(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : 1;
}

function hash01(seed: number, index: number): number {
  return Math.abs(Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453) % 1;
}

/** 故障扫描条：角色躯干高度上几条细长横条（红/青交替），闪两下就消失，不遮整屏。 */
function glitchBars(
  scene: Phaser.Scene,
  x: number,
  centerY: number,
  reduced: boolean,
  speed: number,
  seed: number,
  depth: number,
): void {
  const g = scene.add.graphics().setDepth(depth);
  const count = 7;
  for (let i = 0; i < count; i += 1) {
    const yy = centerY - 78 + i * 22 + (hash01(seed, i) - 0.5) * 10;
    const width = 70 + hash01(seed + 4, i) * 72;
    const xx = x + (hash01(seed + 8, i) - 0.5) * 36;
    const thick = i % 3 === 0 ? 4 : 2;
    const color =
      i % 3 === 0
        ? INFILTRATION_FX_COLORS.white
        : i % 3 === 1
          ? INFILTRATION_FX_COLORS.crimson
          : INFILTRATION_FX_COLORS.glitch;
    g.fillStyle(color, i % 3 === 0 ? 0.72 : 0.55);
    g.fillRect(xx - width / 2, yy, width, thick);
  }
  if (reduced) {
    g.setAlpha(0.65);
    scene.time.delayedCall(110, () => g.destroy());
    return;
  }
  g.setAlpha(0.9);
  scene.tweens.add({
    targets: g,
    alpha: 0.12,
    x: 8,
    duration: Math.round(110 / speedOf(speed)),
    yoyo: true,
    repeat: 1,
    onComplete: () => g.destroy(),
  });
}

/** 竖向显形光柱：从脚底升到头顶上方的细光柱（红晕外包 + 白芯），淡出。 */
function revealBeam(
  scene: Phaser.Scene,
  x: number,
  y: number,
  reduced: boolean,
  speed: number,
  depth: number,
): void {
  const g = scene.add.graphics().setDepth(depth);
  g.lineStyle(22, INFILTRATION_FX_COLORS.crimson, 0.22).lineBetween(x, y - 18, x, y - 178);
  g.lineStyle(9, INFILTRATION_FX_COLORS.ember, 0.55).lineBetween(x, y - 18, x, y - 178);
  g.lineStyle(3, INFILTRATION_FX_COLORS.white, 0.95).lineBetween(x, y - 18, x, y - 172);
  g.fillStyle(INFILTRATION_FX_COLORS.white, 0.9).fillCircle(x, y - 92, 13);
  g.fillStyle(INFILTRATION_FX_COLORS.crimson, 0.45).fillCircle(x, y - 92, 25);
  if (reduced) {
    g.setAlpha(0.6);
    scene.time.delayedCall(150, () => g.destroy());
    return;
  }
  g.setScale(1, 0.55);
  scene.tweens.add({
    targets: g,
    alpha: 0,
    scaleY: 1.08,
    duration: Math.round(260 / speedOf(speed)),
    ease: 'Quad.easeOut',
    onComplete: () => g.destroy(),
  });
}

/**
 * 侵蚀蓄力阶段（换贴图前调用）：幻影抖动、泛红，身上冒出红/青故障条与暗红环。
 * 与 `animateInfiltration` 的 360ms 蓄力窗口对齐；不影响旧幻影本体和后续换装。
 */
export function playInfiltrationChargeFx(scene: Phaser.Scene, input: InfiltrationFxInput): void {
  const { x, y, reduced = false, seed = 1 } = input;
  const speed = speedOf(input.speed);
  impactRing(scene, x, y - 6, {
    color: INFILTRATION_FX_COLORS.crimson,
    radius: 92,
    ms: Math.round(250 / speed),
    reduced,
    depth: EFFECTS + 2,
  });
  impactRing(scene, x, y - 96, {
    color: INFILTRATION_FX_COLORS.ember,
    radius: 62,
    ms: Math.round(210 / speed),
    reduced,
    depth: EFFECTS + 5,
  });
  glitchBars(scene, x, y - 100, reduced, speed, seed, EFFECTS + 9);
  sparkBurst(scene, x, y - 96, {
    color: INFILTRATION_FX_COLORS.crimson,
    count: 12,
    seed,
    reduced,
    depth: EFFECTS + 7,
  });
  screenRumble(scene, { ms: Math.round(140 / speed), intensity: 0.006, reduced });
}

/**
 * 蚀变显形阶段（replaceEnemyActor 之后调用）：白/金/暗红三色爆发 + 竖向光柱 + 故障条 + 碎屑火星。
 * 新手造型由场景的 alpha/scale 补间交叉进入；这里只负责爆发帧。
 */
export function playInfiltrationRevealFx(scene: Phaser.Scene, input: InfiltrationFxInput): void {
  const { x, y, reduced = false, seed = 1 } = input;
  const speed = speedOf(input.speed);
  revealBeam(scene, x, y, reduced, speed, EFFECTS + 10);
  impactRing(scene, x, y - 92, {
    color: INFILTRATION_FX_COLORS.white,
    radius: 148,
    ms: Math.round(320 / speed),
    reduced,
    depth: EFFECTS + 8,
  });
  scene.time.delayedCall(Math.round(45 / speed), () => {
    if (!scene.sys.isActive()) return;
    impactRing(scene, x, y - 92, {
      color: INFILTRATION_FX_COLORS.crimson,
      radius: 205,
      ms: Math.round(420 / speed),
      reduced,
      depth: EFFECTS + 6,
    });
  });
  impactRing(scene, x, y - 6, {
    color: INFILTRATION_FX_COLORS.gold,
    radius: 112,
    ms: Math.round(340 / speed),
    reduced,
    depth: EFFECTS + 4,
  });
  impactRing(scene, x, y - 92, {
    color: INFILTRATION_FX_COLORS.gold,
    radius: 78,
    ms: Math.round(270 / speed),
    reduced,
    depth: EFFECTS + 7,
  });
  glitchBars(scene, x, y - 100, reduced, speed, seed + 3, EFFECTS + 11);
  sparkBurst(scene, x, y - 96, {
    color: INFILTRATION_FX_COLORS.gold,
    count: 18,
    seed,
    reduced,
    depth: EFFECTS + 12,
  });
  sparkBurst(scene, x, y - 96, {
    color: INFILTRATION_FX_COLORS.white,
    count: 10,
    seed: seed + 2,
    reduced,
    depth: EFFECTS + 13,
  });
  sparkBurst(scene, x, y - 92, {
    color: INFILTRATION_FX_COLORS.crimson,
    count: 14,
    seed: seed + 5,
    reduced,
    depth: EFFECTS + 9,
  });
  shardBurst(scene, x, y - 90, {
    color: INFILTRATION_FX_COLORS.steel,
    count: 10,
    seed: seed + 7,
    reduced,
    depth: EFFECTS + 8,
  });
  screenRumble(scene, { ms: Math.round(230 / speed), intensity: 0.009, reduced });
}
