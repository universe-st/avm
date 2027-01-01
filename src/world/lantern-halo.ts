import Phaser from 'phaser';

/**
 * 石宫灯呼吸光晕的共享运行时纹理（慈宁宫 / 坤宁宫共用）。
 *
 * 为什么抽到独立小模块：慈宁宫与坤宁宫的立物元数据同为 82×140，石灯要复用同一张
 * 径向渐变柔光纹理；若让 `cining-garden.ts` 直接 import `kunning-garden.ts`，
 * 会把坤宁宫的整份地图配置（生成块、锦鲤、落瓣、描边）一起拉进慈宁宫模块图。
 * 这里只保留「纹理 key + 峰值 alpha + 幂等创建」三件事，两边各自引用。
 */
export const GARDEN_LANTERN_HALO_TEXTURE = 'kunning.garden.lantern.halo';
/** 宫灯光晕中心峰值 alpha（≤0.28 契约），边缘平滑降到 0。 */
export const GARDEN_LANTERN_HALO_PEAK_ALPHA = 0.26;

/**
 * 石宫灯暖光晕纹理（幂等生成一次）：中心暖琥珀金 alpha `0.26`，多段平滑径向衰减到边缘 0，
 * 配 `ADD` 混合不再出现硬边橄榄绿圆斑。
 */
export function ensureGardenLanternHaloTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(GARDEN_LANTERN_HALO_TEXTURE)) return GARDEN_LANTERN_HALO_TEXTURE;
  if (typeof scene.textures.createCanvas !== 'function') return GARDEN_LANTERN_HALO_TEXTURE;
  const size = 128;
  const tex = scene.textures.createCanvas(GARDEN_LANTERN_HALO_TEXTURE, size, size);
  if (!tex) return GARDEN_LANTERN_HALO_TEXTURE;
  const ctx = tex.context;
  const half = size / 2;
  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  // 暖琥珀金（偏橙红通道，叠加在黛蓝瓦面上仍是暖金而不是橄榄绿），中心 alpha 0.26 边缘平滑归 0
  grad.addColorStop(0, `rgba(255,178,78,${GARDEN_LANTERN_HALO_PEAK_ALPHA})`);
  grad.addColorStop(0.2, 'rgba(255,178,78,0.19)');
  grad.addColorStop(0.42, 'rgba(255,174,74,0.088)');
  grad.addColorStop(0.66, 'rgba(255,168,68,0.024)');
  grad.addColorStop(0.88, 'rgba(255,168,68,0.004)');
  grad.addColorStop(1, 'rgba(255,168,68,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  tex.refresh();
  const filterLinear = Phaser.Textures?.FilterMode?.LINEAR;
  if (typeof filterLinear === 'number') scene.textures.get(GARDEN_LANTERN_HALO_TEXTURE).setFilter(filterLinear);
  return GARDEN_LANTERN_HALO_TEXTURE;
}
