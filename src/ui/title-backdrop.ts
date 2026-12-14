import Phaser from 'phaser';
import { TITLE_ART } from '../assets/keys';
import { getViewportPlan } from '../app/viewport';
import { LAYERS } from '../render/layers';
import { addCoverImage } from './background';
import { AVM_THEME } from '../theme/theme';
import { addDustMotes, addEmbers } from './fx-kit';

/** D01 原图坐标。整组只做一次 cover 和推近，近景的原点仍为画心。 */
export function addTitleBackdrop(scene: Phaser.Scene, dream: boolean, reduced: boolean) {
  const cover = addCoverImage(scene, dream ? TITLE_ART.dream : TITLE_ART.background);
  const plan = getViewportPlan();
  // 置于 scrim 之下，切换设置重建后也保持顺序。场景关闭由显示列表自动销毁。
  const root = scene.add.container(0, 0).setDepth(LAYERS.background - 1).setName('title-art');
  const dust = dream ? addDustMotes(scene, {
    x: 40, y: plan.designHeight * 0.33, width: plan.designWidth - 80,
    height: plan.designHeight * 0.3, count: 12, seed: 7, reduced,
    depth: LAYERS.background + 1,
  }) : addEmbers(scene, {
    x: 40, y: plan.designHeight * 0.45, width: plan.designWidth - 80,
    height: plan.designHeight * 0.4, count: 16, seed: 7, reduced,
    color: AVM_THEME.colors.primary, depth: LAYERS.background + 1,
  });
  const result = { reduced, destroy: () => { root.destroy(); dust.destroy(); } };
  if (!cover) return result;
  root.setPosition(cover.x, cover.y).setScale(cover.scale);
  root.add(cover.setPosition(0, 0).setScale(1));
  if (reduced) return result;

  const loop = { yoyo: true, repeat: -1, ease: 'Sine.easeInOut' };
  scene.tweens.add({ ...loop, targets: root, scale: root.scale * 1.025, duration: 14000 });
  root.once(Phaser.GameObjects.Events.DESTROY, () => scene.tweens.killTweensOf(root));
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
