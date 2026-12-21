import Phaser from 'phaser';
import { LAYERS } from '../render/layers';
import { DANGER, GOLD, PAPER, makeSceneText } from './cinematic';
import {
  CRIT_FX_TIMING,
  CRIT_LABEL_STYLE,
  CRIT_LABEL_TEXT,
  planCritLayout,
  type CritLabelPlan,
  type CritPoint,
} from './battle-crit-plan';
import { sparkBurst } from './fx-kit';

/**
 * 战斗「暴击」强化表现（纯表现，玩家 / 敌人共用）。
 *
 * - `playCritBanner`：三层艺术字「暴击！」——朱红墨描边外圈 + 鎏金中圈 + 宣纸白芯，
 *   身后斜切红金刀光底衬；弹入 0.35→1.22（Back.easeOut）→ 回弹 1.0 → 停留 → 斜向飞出淡出。
 *   背袭 + 暴击时在下方加二级小标签「背袭 ×1.5」，不再叠旧「背袭 · 暴击」badge。
 *   `reduced` 只保留静态三层大字（+ 二级小标签），停留后淡出，不缩放/不飞出。
 * - `playCritDamageNumber`：64px 三层暴击伤害数字（朱红外圈 + 鎏金中圈 + 白芯），
 *   文本仍是 `-amount`；弹入放大回弹、停留更久、上浮淡出；reduced 静态停留后淡出。
 * - `playCritImpact`（仅非 reduced）：红金双冲击波、X 形锐利斩痕、12+8 放射爆闪、
 *   长十字星芒与三簇火花（朱红/鎏金/白）。全部一次性 tween 自毁，不挂 update、不改判定。
 *
 * 命名 `crit-*` 供 DEV 验收读取；场景销毁时随 displayList/tween 自动清理。
 */

export interface CritBannerOptions {
  readonly head: CritPoint;
  /** `-amount` 文本（与 `floatDamage` 共用同一伤害文本，保证布局对齐）。 */
  readonly damageText: string;
  readonly fieldTop: number;
  readonly fieldBottom: number;
  readonly designWidth?: number;
  readonly reduced: boolean;
  readonly backstab?: boolean;
  readonly backstabMultiplier?: number;
  readonly speed?: number;
}

export interface CritBannerHandle {
  readonly container: Phaser.GameObjects.Container;
  readonly plan: CritLabelPlan;
}

const speedOf = (speed: number | undefined): number =>
  speed !== undefined && Number.isFinite(speed) && speed > 0 ? speed : 1;

export function playCritBanner(scene: Phaser.Scene, options: CritBannerOptions): CritBannerHandle {
  const speed = speedOf(options.speed);
  const ms = (base: number): number => Math.max(1, Math.round(base / speed));
  const plan = planCritLayout({
    x: options.head.x,
    headY: options.head.y,
    fieldTop: options.fieldTop,
    fieldBottom: options.fieldBottom,
    ...(options.designWidth === undefined ? {} : { designWidth: options.designWidth }),
    damageText: options.damageText,
    hasBackstab: options.backstab === true,
    ...(options.backstabMultiplier === undefined ? {} : { backstabMultiplier: options.backstabMultiplier }),
  });
  const children: Phaser.GameObjects.GameObject[] = [];
  const width = plan.width;

  if (!options.reduced) {
    // 斜切红金刀光底衬（在文字之下、同一容器里随弹入一起缩放）。
    const plate = scene.add.graphics().setName('crit-label-slash');
    plate.fillStyle(DANGER, 0.5);
    plate.fillTriangle(-width / 2 - 24, 20, width / 2 + 24, -18, width / 2 + 8, 4);
    plate.lineStyle(5, GOLD, 0.78);
    plate.lineBetween(-width / 2 - 14, 26, width / 2 + 12, -10);
    children.push(plate);
  }

  const rim = makeSceneText(scene, 0, 0, CRIT_LABEL_TEXT, {
    size: CRIT_LABEL_STYLE.rimSize,
    color: DANGER,
    depth: LAYERS.effects + 82,
    stroke: CRIT_LABEL_STYLE.rimStroke,
    bold: true,
  }).setName('crit-label-rim');
  const mid = makeSceneText(scene, 0, 0, CRIT_LABEL_TEXT, {
    size: CRIT_LABEL_STYLE.midSize,
    color: GOLD,
    depth: LAYERS.effects + 83,
    stroke: CRIT_LABEL_STYLE.midStroke,
    bold: true,
  }).setName('crit-label-mid');
  const main = makeSceneText(scene, 0, 0, CRIT_LABEL_TEXT, {
    size: CRIT_LABEL_STYLE.mainSize,
    color: PAPER,
    depth: LAYERS.effects + 84,
    stroke: CRIT_LABEL_STYLE.mainStroke,
    bold: true,
  }).setName('crit-label-main');
  children.push(rim, mid, main);
  if (plan.sub) {
    children.push(
      makeSceneText(scene, 0, plan.sub.offsetY, plan.sub.text, {
        size: CRIT_LABEL_STYLE.subSize,
        color: GOLD,
        depth: LAYERS.effects + 84,
        stroke: CRIT_LABEL_STYLE.subStroke,
        bold: true,
      }).setName('crit-label-sub'),
    );
  }

  const container = scene.add
    .container(plan.x, plan.y, children)
    .setDepth(LAYERS.effects + 84)
    .setName('crit-label');
  container.setData('critPlan', plan);

  if (options.reduced) {
    container.setScale(1).setAlpha(1);
    scene.tweens.add({
      targets: container,
      alpha: 0,
      delay: ms(CRIT_FX_TIMING.reducedHoldMs),
      duration: ms(CRIT_FX_TIMING.reducedFadeMs),
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (container.scene) container.destroy();
      },
    });
    return { container, plan };
  }

  const side = plan.x >= options.head.x ? 1 : -1;
  container.setScale(0.35).setAlpha(0).setRotation(-0.12 * side);
  scene.tweens.add({
    targets: container,
    scaleX: plan.peakScale,
    scaleY: plan.peakScale,
    alpha: 1,
    rotation: 0.03 * side,
    duration: ms(CRIT_FX_TIMING.enterMs),
    ease: 'Back.easeOut',
    onComplete: () => {
      if (!container.scene) return;
      scene.tweens.add({
        targets: container,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        duration: ms(CRIT_FX_TIMING.settleMs),
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!container.scene) return;
          scene.time.delayedCall(ms(CRIT_FX_TIMING.holdMs), () => {
            if (!container.scene) return;
            scene.tweens.add({
              targets: container,
              x: plan.x + side * 26,
              y: plan.y - 15,
              scaleX: 1.06,
              scaleY: 1.06,
              rotation: side * 0.06,
              alpha: 0,
              duration: ms(CRIT_FX_TIMING.exitMs),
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

export interface CritNumberOptions {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly reduced: boolean;
  readonly speed?: number;
  readonly depth?: number;
}

/** 暴击伤害数字（64px 三层强化版，文本仍为 `-amount`）。 */
export function playCritDamageNumber(
  scene: Phaser.Scene,
  options: CritNumberOptions,
): Phaser.GameObjects.Container {
  const speed = speedOf(options.speed);
  const ms = (base: number): number => Math.max(1, Math.round(base / speed));
  const depth = options.depth ?? LAYERS.effects + 68;
  const rim = makeSceneText(scene, 0, 0, options.text, {
    size: CRIT_LABEL_STYLE.damageFontSize + 6,
    color: DANGER,
    depth,
    stroke: CRIT_LABEL_STYLE.damageStroke,
    bold: true,
  }).setName('crit-number-rim');
  const mid = makeSceneText(scene, 0, 0, options.text, {
    size: CRIT_LABEL_STYLE.damageFontSize + 3,
    color: GOLD,
    depth: depth + 1,
    stroke: 6,
    bold: true,
  }).setName('crit-number-mid');
  const main = makeSceneText(scene, 0, 0, options.text, {
    size: CRIT_LABEL_STYLE.damageFontSize,
    color: PAPER,
    depth: depth + 2,
    stroke: CRIT_LABEL_STYLE.mainStroke,
    bold: true,
  }).setName('crit-number-main');
  const container = scene.add
    .container(options.x, options.y, [rim, mid, main])
    .setDepth(depth)
    .setName('crit-number');

  if (options.reduced) {
    container.setScale(1).setAlpha(1);
    scene.tweens.add({
      targets: container,
      alpha: 0,
      delay: ms(CRIT_FX_TIMING.reducedNumberHoldMs),
      duration: ms(CRIT_FX_TIMING.reducedNumberFadeMs),
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (container.scene) container.destroy();
      },
    });
    return container;
  }

  container.setScale(0.45).setAlpha(0);
  scene.tweens.add({
    targets: container,
    scaleX: 1.36,
    scaleY: 1.36,
    alpha: 1,
    duration: ms(CRIT_FX_TIMING.numberEnterMs),
    ease: 'Back.easeOut',
    onComplete: () => {
      if (!container.scene) return;
      scene.tweens.add({
        targets: container,
        scaleX: 1,
        scaleY: 1,
        duration: ms(CRIT_FX_TIMING.numberSettleMs),
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!container.scene) return;
          scene.time.delayedCall(ms(CRIT_FX_TIMING.numberHoldMs), () => {
            if (!container.scene) return;
            scene.tweens.add({
              targets: container,
              y: options.y - 42,
              scaleX: 1.06,
              scaleY: 1.06,
              alpha: 0,
              duration: ms(CRIT_FX_TIMING.numberExitMs),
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
  return container;
}

export interface CritImpactOptions {
  readonly x: number;
  readonly y: number;
  readonly reduced: boolean;
  readonly seed?: number;
  readonly depth?: number;
  readonly speed?: number;
}

/** 暴击命中的红金特效层；`reduced` 时整段跳过（仍保留大字与 64px 伤害数字）。 */
export function playCritImpact(scene: Phaser.Scene, options: CritImpactOptions): void {
  if (options.reduced) return;
  const speed = speedOf(options.speed);
  const ms = (base: number): number => Math.max(1, Math.round(base / speed));
  const depth = options.depth ?? LAYERS.effects + 10;
  const seed = options.seed ?? 1;
  const cx = options.x;
  const cy = options.y;

  // 1) 红/金双冲击波。
  const wave = (
    color: number,
    radius: number,
    lineWidth: number,
    name: string,
    delayMs: number,
  ): void => {
    const ring = scene.add
      .graphics()
      .setDepth(depth + 5)
      .setName(name)
      .setPosition(cx, cy);
    ring.lineStyle(lineWidth, color, 0.9);
    ring.strokeCircle(0, 0, radius);
    ring.setBlendMode(Phaser.BlendModes.ADD);
    ring.setScale(0.24).setAlpha(0.95);
    scene.tweens.add({
      targets: ring,
      scaleX: 1.42,
      scaleY: 1.42,
      alpha: 0,
      delay: ms(delayMs),
      duration: ms(CRIT_FX_TIMING.shockwaveMs),
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  };
  wave(DANGER, 116, 8, 'crit-shockwave-red', 0);
  wave(GOLD, 78, 5, 'crit-shockwave-gold', 24);

  // 2) X 形锐利斩痕（外发光 ADD + 内白芯）。
  const glow = scene.add.graphics().setDepth(depth + 6).setName('crit-slash-glow').setPosition(cx, cy);
  glow.setBlendMode(Phaser.BlendModes.ADD);
  glow.lineStyle(22, DANGER, 0.3);
  glow.lineBetween(-108, -52, 108, 52);
  glow.lineStyle(12, GOLD, 0.46);
  glow.lineBetween(-94, -45, 94, 45);
  glow.lineStyle(14, DANGER, 0.24);
  glow.lineBetween(-76, 55, 76, -55);
  glow.lineStyle(8, GOLD, 0.4);
  glow.lineBetween(-66, 47, 66, -47);
  const core = scene.add.graphics().setDepth(depth + 7).setName('crit-slash').setPosition(cx, cy);
  core.lineStyle(4, PAPER, 0.95);
  core.lineBetween(-98, -47, 98, 47);
  core.lineStyle(2, PAPER, 0.85);
  core.lineBetween(-68, 49, 68, -49);
  scene.tweens.add({
    targets: glow,
    scaleX: 1.36,
    scaleY: 1.36,
    rotation: 0.16,
    alpha: 0,
    duration: ms(CRIT_FX_TIMING.slashMs),
    ease: 'Cubic.easeOut',
    onComplete: () => glow.destroy(),
  });
  scene.tweens.add({
    targets: core,
    scaleX: 1.3,
    scaleY: 1.3,
    rotation: 0.12,
    alpha: 0,
    duration: ms(CRIT_FX_TIMING.slashMs),
    ease: 'Cubic.easeOut',
    onComplete: () => core.destroy(),
  });
  // 3) 12 条红金放射爆闪 + 8 条白色内爆闪（ADD）。
  const rays = scene.add.graphics().setDepth(depth + 8).setName('crit-rays').setPosition(cx, cy);
  rays.setBlendMode(Phaser.BlendModes.ADD);
  for (let index = 0; index < 12; index += 1) {
    const angle = (index / 12) * Math.PI * 2 + (index % 2 === 0 ? 0 : 0.08);
    const outer = index % 2 === 0 ? 152 : 112;
    const inner = 24;
    const halfBase = index % 2 === 0 ? 12 : 8;
    const px = Math.cos(angle + Math.PI / 2) * halfBase;
    const py = Math.sin(angle + Math.PI / 2) * halfBase;
    rays.fillStyle(index % 2 === 0 ? GOLD : DANGER, 0.8);
    rays.fillTriangle(
      Math.cos(angle) * outer, Math.sin(angle) * outer,
      Math.cos(angle) * inner + px, Math.sin(angle) * inner + py,
      Math.cos(angle) * inner - px, Math.sin(angle) * inner - py,
    );
  }
  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2 + 0.2;
    rays.fillStyle(PAPER, 0.85);
    rays.fillTriangle(
      Math.cos(angle) * 78, Math.sin(angle) * 78,
      Math.cos(angle) * 14 + Math.cos(angle + Math.PI / 2) * 5,
      Math.sin(angle) * 14 + Math.sin(angle + Math.PI / 2) * 5,
      Math.cos(angle) * 14 - Math.cos(angle + Math.PI / 2) * 5,
      Math.sin(angle) * 14 - Math.sin(angle + Math.PI / 2) * 5,
    );
  }
  rays.setScale(0.35).setAlpha(1);
  scene.tweens.add({
    targets: rays,
    scaleX: 1.4,
    scaleY: 1.4,
    rotation: 0.18,
    alpha: 0,
    duration: ms(CRIT_FX_TIMING.raysMs),
    ease: 'Cubic.easeOut',
    onComplete: () => rays.destroy(),
  });

  // 4) 长十字星芒（红金外芒 + 白芯）。
  const star = scene.add.graphics().setDepth(depth + 9).setName('crit-starburst').setPosition(cx, cy);
  star.setBlendMode(Phaser.BlendModes.ADD);
  const cross = (length: number, color: number, width: number, alpha: number): void => {
    star.lineStyle(width, color, alpha);
    star.lineBetween(-length, 0, length, 0);
    star.lineBetween(0, -length, 0, length);
    const diagonal = length * 0.62;
    star.lineBetween(-diagonal, -diagonal, diagonal, diagonal);
    star.lineBetween(-diagonal, diagonal, diagonal, -diagonal);
  };
  cross(94, DANGER, 18, 0.46);
  cross(78, GOLD, 10, 0.8);
  cross(50, PAPER, 4, 0.95);
  star.fillStyle(GOLD, 0.95).fillCircle(0, 0, 11);
  star.fillStyle(PAPER, 0.98).fillCircle(0, 0, 5.5);
  star.setScale(0.2).setRotation(-0.2).setAlpha(0.98);
  scene.tweens.add({
    targets: star,
    scaleX: 1.3,
    scaleY: 1.3,
    rotation: 0.25,
    alpha: 0,
    duration: ms(CRIT_FX_TIMING.starburstMs),
    ease: 'Cubic.easeOut',
    onComplete: () => star.destroy(),
  });

  // 5) 三簇密集火花：朱红 16 + 鎏金 20 + 纸白 8。
  sparkBurst(scene, cx, cy, {
    color: DANGER,
    count: 16,
    seed,
    reduced: false,
    depth: depth + 12,
  });
  sparkBurst(scene, cx, cy, {
    color: GOLD,
    count: 20,
    seed: seed + 17,
    reduced: false,
    depth: depth + 12,
  });
  sparkBurst(scene, cx, cy, {
    color: PAPER,
    count: 8,
    seed: seed + 31,
    reduced: false,
    depth: depth + 12,
  });
}
