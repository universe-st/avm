/**
 * 慈宁宫白雾的「流动薄雾」层参数与可平铺云纹布局（2026-12-24 美术·动效精修轮，纯逻辑、无 Phaser）。
 *
 * 审查实测（BEFORE）：`CINING_FOG.mistAlpha = 0.055` 的白色薄雾铺在 `#e9e5db` 乳白雾面上时，
 * 峰值亮度差只有 (255-233)×0.55×0.055 ≈ 0.7/255 —— 肉眼与像素都不可见；且 tween 96s 走 256px
 * （≈2.7 设计 px/s），4 秒静置帧在雾区几乎 0 像素变化。结果整张白雾读成一块静止的灰白蒙版。
 *
 * 这里给出一张 **可无缝平铺的云纹贴图**的纯数据布局：同时含「冷灰暗影团」与「暖白亮雾团」两类
 * 径向渐变斑（由 `CiningFog` 画进 CanvasTexture，并三次环绕绘制保证接缝连续），再由 `CiningFog`
 * 铺两层 TileSprite：
 *   - 近层 `mist`（fog + 1）：稍快、正常尺度，带着云影与亮雾整张缓缓斜移；
 *   - 远层 `mistFar`（fog + 1.6）：放大 1.6×、反向更慢，叠出薄雾的纵深与视差。
 * 两层都压在角色（`LAYERS.characters` = 1000）之下、雾层之上；底色 `CINING_FOG.color` 与三态
 * 透明度（未知 1 / 已探索 0.40（邮件 uid=291 最终按用户要求取 0.40；原 0.039 = 0.13 × 0.30）/ 当前 0）只读 `CINING_FOG` 真值；
 * 流动的只是雾**表面**的明暗云纹。
 *
 * `reduced`（prefers-reduced-motion 或游戏内「动效：减弱」）：tween 不建、两层位置静止、
 * 不透明度取 `reducedAlpha`（比常态更淡）——薄雾仍在，只是不流动。
 */

export interface CiningMistBlob {
  /** 贴图内中心（px，0..size）。 */
  readonly x: number;
  readonly y: number;
  /** 径向渐变半径（px）。 */
  readonly radius: number;
  /** true = 冷灰暗影团（压暗雾面），false = 暖白亮雾团（提亮并让清景区起雾）。 */
  readonly dark: boolean;
  /** 团块自身峰值不透明度（0..1），最终还要乘 TileSprite 的层 alpha。 */
  readonly alpha: number;
}

export const CINING_MIST = {
  /** 云纹贴图边长（px，正方形、四向可无缝平铺）。 */
  size: 384,
  /** 团块数（约 60% 暗影 / 40% 亮雾）。 */
  blobCount: 36,
  seed: 0x51f09e,
  /** 画进贴图的两种墨色（sRGB）：暖灰影 / 暖白亮。 */
  shadowRGB: [140, 135, 121] as const,
  lightRGB: [255, 253, 246] as const,
  /** 近层（fog + 1）：常态与减弱动效透明度、漂移一整张所需时长（ms，位移 = 贴图边长，首尾无缝）。 */
  nearAlpha: 0.36,
  nearReducedAlpha: 0.23,
  nearDurationMs: 46000,
  /** 远层（fog + 1.6）：放大倍数、起始纹理偏移（px）、透明度与时长。 */
  farScale: 1.6,
  farOffsetX: 137,
  farOffsetY: 83,
  farAlpha: 0.22,
  farReducedAlpha: 0.14,
  farDurationMs: 71000,
  /** 层深度（都低于 `LAYERS.characters`；场景从这里取，不写魔法数）。 */
  nearDepthOffset: 1,
  farDepthOffset: 1.6,
} as const;

/** mulberry32：固定 seed 的确定性随机。 */
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 生成云纹团块布局（确定性、纯函数）。
 *
 * 团块半径 48–118px（在 384px 贴图上放 36 个，相互交叠成连续云带，不是一个个孤立的圆点）；
 * 暗影团峰值 alpha 0.30–0.48、亮雾团 0.34–0.50 —— 乘上 nearAlpha 0.36 后在 `#e9e5db` 雾面上
 * 暗影约 −16/255、亮雾约 +4/255，静止帧就能看出云影（BEFORE 的 0.055 峰值只有 0.7/255）。
 */
export function ciningMistBlobs(
  count: number = CINING_MIST.blobCount,
  seed: number = CINING_MIST.seed,
  size: number = CINING_MIST.size,
): CiningMistBlob[] {
  const rng = mulberry(seed);
  const blobs: CiningMistBlob[] = [];
  const n = Math.max(0, Math.floor(count));
  for (let i = 0; i < n; i += 1) {
    const dark = rng() < 0.6;
    blobs.push({
      x: rng() * size,
      y: rng() * size,
      radius: 48 + rng() * 70,
      dark,
      alpha: dark ? 0.3 + rng() * 0.18 : 0.34 + rng() * 0.16,
    });
  }
  return blobs;
}

/**
 * 一层薄雾在雾面上造成的亮度变化（相对 `CINING_FOG.color` 的 sRGB 通道均值，纯函数、供单测/取证）。
 * `blob` 为团块峰值（中心），`layerAlpha` 为 TileSprite 透明度。
 */
export function ciningMistContrast(dark: boolean, blobAlpha: number, layerAlpha: number, base = 233): number {
  const ink = dark ? 140 : 255;
  return (ink - base) * blobAlpha * layerAlpha;
}
