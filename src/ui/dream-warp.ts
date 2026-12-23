import Phaser from 'phaser';
import { getViewportPlan } from '../app/viewport';
import { SCREEN_LAYERS } from '../render/layers';
import { audioDirector } from '../audio/audio-director';
import { CH01_KITCHEN_ASSET_KEYS } from '../assets/keys';
import { addEdgeLight } from './fx-kit';

/**
 * 「梦域扭曲」转场（偷袭得手 / 被怪追上时进战斗）。
 *
 * 用户的验收口径（2026-11-29）：画面暂停 → 主角播偷袭动画 → 怪物红闪 → 场景音效 →
 * **画面发生扭曲旋转特效** → 切到战斗。这里只负责最后那一下转场，前面的停顿/红闪在场景里。
 *
 * 做法（不碰世界层容器，也不用后处理管线）：
 * - 屏幕层一张程序化旋涡（CanvasTexture，螺旋臂 + 冷光），旋转 540°、从 0.5 倍涨到 2.4 倍；
 * - 相机 `rotateTo(±7°)`——**Compose 页面由调用方先隐藏**，否则 HUD 会跟着歪；
 * - 两圈错开的扩散环 + 四条冷白压边光（`addEdgeLight`；不用黑色压边——黑压黑等于没画，§2.20）；
 * - 收尾白闪 → `onComplete()`（切场景）。`reduced` 只留白闪。
 *
 * 清理：返回 handle，`destroy()` 幂等；场景 SHUTDOWN 必须调（否则相机会留在旋转状态）。
 */

export interface DreamWarpOptions {
  readonly reduced?: boolean;
  /** 总时长（不含收尾白闪）。默认 550ms。 */
  readonly ms?: number;
  /** 相机最终旋转角度（度）；正负只影响方向。默认 7。 */
  readonly angleDeg?: number;
  /** 转场音效 key；缺省用厨房的 `transform` 兜底。 */
  readonly sfxKey?: string;
  readonly onComplete: () => void;
}

export interface DreamWarpHandle {
  destroy(): void;
}

const SWIRL_SIZE = 512;
const SWIRL_TEXTURE = 'fx.dream-warp.swirl';
/** 四条压边的冷光（与扩散环同色）、带宽（设计 px）与峰值不透明度。 */
const WARP_EDGE_COLOR = 0xdff2ff;
const WARP_EDGE_SIZE = 260;
const WARP_EDGE_ALPHA = 0.6;

function ensureSwirlTexture(scene: Phaser.Scene): string | null {
  if (scene.textures.exists(SWIRL_TEXTURE)) return SWIRL_TEXTURE;
  const canvas = scene.textures.createCanvas(SWIRL_TEXTURE, SWIRL_SIZE, SWIRL_SIZE);
  if (!canvas) return null;
  const ctx = canvas.getContext();
  const center = SWIRL_SIZE / 2;
  ctx.clearRect(0, 0, SWIRL_SIZE, SWIRL_SIZE);
  ctx.translate(center, center);
  // 三条螺旋臂：连续描边（不是一串圆点），越靠外越细越淡，像被卷进梦里。
  for (let arm = 0; arm < 3; arm += 1) {
    const offset = (arm * Math.PI * 2) / 3;
    // 用多遍描边把「由粗到细」做出来（canvas 没有变宽描边）。
    for (let pass = 0; pass < 3; pass += 1) {
      const width = 26 - pass * 8;
      const alpha = 0.18 + pass * 0.14;
      ctx.beginPath();
      for (let step = 0; step <= 90; step += 1) {
        const t = step / 90;
        const radius = 18 + t * (center - 26);
        const angle = offset + t * Math.PI * 2.05;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (step === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(214, 238, 255, ${alpha})`;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }
  // 中心一点亮核，转起来不会显得中间空。
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 60);
  core.addColorStop(0, 'rgba(240, 250, 255, 0.85)');
  core.addColorStop(1, 'rgba(150, 200, 255, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  canvas.refresh();
  return SWIRL_TEXTURE;
}

export function playDreamWarp(scene: Phaser.Scene, options: DreamWarpOptions): DreamWarpHandle {
  const reduced = options.reduced === true;
  const duration = Math.max(80, options.ms ?? 550);
  const camera = scene.cameras.main;
  const plan = getViewportPlan();
  const depth = SCREEN_LAYERS.stamp;
  let done = false;
  let destroyed = false;
  const objects: Phaser.GameObjects.GameObject[] = [];

  const finish = (): void => {
    if (done || destroyed) return;
    done = true;
    camera.setRotation(0);
    options.onComplete();
  };

  // 场景音效：梦境被撕开（缺素材时用厨房的善变音兜底）。
  const sfxKey = options.sfxKey ?? CH01_KITCHEN_ASSET_KEYS.audio.warp;
  audioDirector.playSfxAt(
    scene.cache.audio.exists(sfxKey) ? sfxKey : CH01_KITCHEN_ASSET_KEYS.audio.transform,
    // 过场刮风：峰值 −4.6 dBFS（2026-11-29 重做），0.9 音量下手机外放能听清。
    { volume: 0.9, rate: 1 },
  );

  if (reduced) {
    camera.flash(160, 245, 248, 255);
    const timer = scene.time.delayedCall(160, finish);
    objects.push({ destroy: () => timer.remove(false) } as unknown as Phaser.GameObjects.GameObject);
    return {
      destroy: () => {
        destroyed = true;
        timer.remove(false);
        camera.setRotation(0);
      },
    };
  }

  const swirlKey = ensureSwirlTexture(scene);
  if (swirlKey) {
    const swirl = scene.add
      .image(plan.designWidth / 2, plan.designHeight / 2, swirlKey)
      .setScrollFactor(0)
      .setDepth(depth)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0)
      .setScale(0.5)
      .setRotation(0);
    objects.push(swirl);
    scene.tweens.add({
      targets: swirl,
      alpha: { from: 0, to: 0.92 },
      scale: { from: 0.5, to: 2.4 },
      rotation: Math.PI * 3 * (options.angleDeg !== undefined && options.angleDeg < 0 ? -1 : 1),
      duration,
      ease: 'Quad.easeIn',
    });
  }

  // 两圈错开的扩散环（屏幕层，冷白）。
  for (let index = 0; index < 2; index += 1) {
    const ring = scene.add
      .circle(plan.designWidth / 2, plan.designHeight / 2, 40)
      .setStrokeStyle(3, 0xdff2ff, 0.9)
      .setScrollFactor(0)
      .setDepth(depth - 1)
      .setAlpha(0);
    objects.push(ring);
    scene.tweens.add({
      targets: ring,
      radius: plan.designHeight * 0.9,
      alpha: { from: 0.55, to: 0 },
      delay: 90 * index,
      duration: duration * 0.85,
      ease: 'Quad.easeOut',
    });
  }

  // 冷白压边：把画面往中心挤（2026-12-12 美化 WP4）。
  // 旧实现是一块纯黑的矩形（`0x03060c`）——世界层本来就是黑的，黑压黑等于没画（AGENTS §2.20），
  // 注释写的「冷白压边」和代码对不上。现在用基座的 `addEdgeLight` 四条边各一条冷光软边。
  for (const edge of ['top', 'bottom', 'left', 'right'] as const) {
    const light = addEdgeLight(scene, {
      edge,
      color: WARP_EDGE_COLOR,
      alpha: 0,
      size: WARP_EDGE_SIZE,
      reduced: false,
      depth: depth - 2,
    }).setBlendMode(Phaser.BlendModes.ADD);
    objects.push(light);
    scene.tweens.add({
      targets: light,
      alpha: { from: 0, to: WARP_EDGE_ALPHA },
      duration,
      ease: 'Quad.easeIn',
    });
  }

  // 相机拧一下（Compose 页面由场景先隐藏）。
  camera.rotateTo(
    Phaser.Math.DegToRad(options.angleDeg ?? 7),
    false,
    duration,
    'Sine.easeInOut',
  );

  const flashTimer = scene.time.delayedCall(duration * 0.72, () => {
    if (!destroyed) camera.flash(170, 250, 252, 255);
  });
  const endTimer = scene.time.delayedCall(duration, finish);
  objects.push({
    destroy: () => {
      flashTimer.remove(false);
      endTimer.remove(false);
    },
  } as unknown as Phaser.GameObjects.GameObject);

  return {
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      endTimer.remove(false);
      camera.setRotation(0);
      for (const object of objects) {
        const target = object as { destroy?: () => void };
        if (typeof target.destroy === 'function') target.destroy();
      }
      objects.length = 0;
    },
  };
}
