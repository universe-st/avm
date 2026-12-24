import Phaser from 'phaser';
import { TITLE_ART } from '../assets/keys';
import { getViewportPlan } from '../app/viewport';
import { LAYERS } from '../render/layers';
import { addCoverImage } from './background';
import { AVM_THEME } from '../theme/theme';
import { rgbaColor } from '../theme/avm-tokens';
import { addDustMotes, addEmbers } from './fx-kit';

/** 首进（D02）主视觉喘息层：竖向椭圆柔光贴图 key（只建一次，按设计框拉伸）。 */
const RIFT_GLOW_KEY = '__avm.title.riftglow';
/**
 * 裂隙光晕的构图锚点（按设计框比例）：D02 原图 720×1280 的裂口在画面中上段，
 * cover 到 9:19.5 后仍然落在中轴 43% 高度处。宽度取设计宽的 66%、高度取设计高的 62%，
 * 边缘衰减到 0，所以只托亮裂缝中段，不会把两翼的楼群 / 远山一起洗白。
 */
const RIFT_GLOW_X = 0.5;
const RIFT_GLOW_Y = 0.43;
const RIFT_GLOW_W = 0.66;
const RIFT_GLOW_H = 0.62;

/** D01 原图坐标。整组只做一次 cover 和推近，近景的原点仍为画心。 */
export function addTitleBackdrop(scene: Phaser.Scene, dream: boolean, reduced: boolean) {
  const cover = addCoverImage(scene, dream ? TITLE_ART.dream : TITLE_ART.background);
  const plan = getViewportPlan();
  // 置于 scrim 之下，切换设置重建后也保持顺序。场景关闭由显示列表自动销毁。
  const root = scene.add.container(0, 0).setDepth(LAYERS.background - 1).setName('title-art');
  /**
   * 氛围颗粒：
   * - D01（有进度）：宿舍上方的冷白浮尘；
   * - D02（首进）：原有的底部暖金余烬 + 新增沿裂隙中轴上升的冷白星尘
   *   （首进背景只有 16 颗余烬和 14s 的 1.025 推近，裂缝这一视觉焦点是静态的）。
   */
  const dust = addDustMotes(scene, dream
    ? {
        x: 40, y: plan.designHeight * 0.33, width: plan.designWidth - 80,
        height: plan.designHeight * 0.3, count: 12, seed: 7, reduced,
        depth: LAYERS.background + 1,
      }
    : {
        x: plan.designWidth * 0.34, y: plan.designHeight * 0.16, width: plan.designWidth * 0.32,
        height: plan.designHeight * 0.42, count: 10, seed: 11, reduced,
        color: AVM_THEME.colors.text, alpha: 0.58,
        depth: LAYERS.background + 1,
      });
  const embers = dream ? null : addEmbers(scene, {
    x: 40, y: plan.designHeight * 0.45, width: plan.designWidth - 80,
    height: plan.designHeight * 0.4, count: 16, seed: 7, reduced,
    color: AVM_THEME.colors.primary, depth: LAYERS.background + 1,
  });
  /**
   * 首进（D02）裂隙呼吸光晕：加色混合的椭圆柔光，压在 scrim 之上（0.25）、标题墨带（0.5）之下。
   * 只对光晕本身做 alpha / scale 呼吸（3400ms，与 D01 的裂隙层同档），不额外消耗逐帧对象。
   * reduced 下保留静态光晕（信息层的「裂缝发光」还在），只去掉呼吸。
   */
  let riftGlow: Phaser.GameObjects.Image | null = null;
  if (!dream && cover) {
    if (!scene.textures.exists(RIFT_GLOW_KEY)) {
      const texture = scene.textures.createCanvas(RIFT_GLOW_KEY, 128, 256);
      if (texture) {
        const ctx = texture.context;
        ctx.save();
        ctx.translate(64, 128);
        ctx.scale(0.5, 1);
        const gradient = ctx.createRadialGradient(0, 0, 2, 0, 0, 128);
        gradient.addColorStop(0, rgbaColor(AVM_THEME.colors.text, 0.52));
        gradient.addColorStop(0.45, rgbaColor(AVM_THEME.colors.text, 0.2));
        gradient.addColorStop(1, rgbaColor(AVM_THEME.colors.text, 0));
        ctx.fillStyle = gradient;
        ctx.fillRect(-128, -128, 256, 256);
        ctx.restore();
        texture.refresh();
      }
    }
    if (scene.textures.exists(RIFT_GLOW_KEY)) {
      riftGlow = scene.add
        .image(plan.designWidth * RIFT_GLOW_X, plan.designHeight * RIFT_GLOW_Y, RIFT_GLOW_KEY)
        .setDisplaySize(plan.designWidth * RIFT_GLOW_W, plan.designHeight * RIFT_GLOW_H)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(LAYERS.background + 0.25)
        .setName('title-rift-glow')
        .setAlpha(reduced ? 0.5 : 0.36);
    }
  }
  const result = {
    reduced,
    destroy: () => {
      root.destroy();
      dust.destroy();
      embers?.destroy();
      if (riftGlow) {
        scene.tweens.killTweensOf(riftGlow);
        riftGlow.destroy();
        riftGlow = null;
      }
    },
  };
  if (!cover) return result;
  root.setPosition(cover.x, cover.y).setScale(cover.scale);
  root.add(cover.setPosition(0, 0).setScale(1));
  if (reduced) return result;

  const loop = { yoyo: true, repeat: -1, ease: 'Sine.easeInOut' };
  scene.tweens.add({ ...loop, targets: root, scale: root.scale * 1.025, duration: 14000 });
  root.once(Phaser.GameObjects.Events.DESTROY, () => scene.tweens.killTweensOf(root));
  if (riftGlow) {
    scene.tweens.add({
      ...loop,
      targets: riftGlow,
      alpha: 0.72,
      scaleX: riftGlow.scaleX * 1.05,
      scaleY: riftGlow.scaleY * 1.05,
      duration: 3400,
    });
  }
  if (!dream || !scene.textures.exists(TITLE_ART.layers)) return result;

  const atlas = scene.textures.get(TITLE_ART.layers);
  // 与 tools/compose-title-layers.py 的裁片一一对应，重入时复用帧。
  function layer(name: string, u: number, v: number, w: number, h: number, x: number, y: number) {
    if (!atlas.has(name)) atlas.add(name, 0, u, v, w, h);
    return scene.add.image(x - 540, y - 960, atlas, name).setName(name);
  }
  const rift = layer('rift', 252, 4, 224, 208, 540, 726).setScale(4).setAlpha(0.08);
  const eye = layer('eye', 252, 368, 128, 64, 563, 450).setAlpha(0);
  const near = layer('zhou', 4, 4, 240, 416, 560, 1098);
  const spirit = layer('xiaobai', 252, 220, 112, 144, 604, 1000);
  const foreground = scene.add.container(0, 0, [near, spirit]).setName('near');
  root.add([rift.setBlendMode(Phaser.BlendModes.ADD), eye.setBlendMode(Phaser.BlendModes.ADD), foreground]);

  scene.tweens.add({ ...loop, targets: foreground, x: { from: -3, to: 3 }, duration: 7200 });
  scene.tweens.add({ ...loop, targets: spirit, y: { from: spirit.y + 4, to: spirit.y - 4 }, duration: 2250 });
  scene.tweens.add({ ...loop, targets: rift, alpha: 0.86, duration: 3400 });
  scene.tweens.add({ ...loop, targets: eye, alpha: 0.93, delay: 2200, duration: 780, repeatDelay: 7300 });
  root.once(Phaser.GameObjects.Events.DESTROY, () => scene.tweens.killTweensOf([foreground, spirit, rift, eye]));
  return result;
}
