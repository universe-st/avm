/**
 * 页眉衬底的纯数值表（无 Phaser 依赖，单测直接吃）。
 *
 * 2026-12-31 用户反馈「人物移动的时候，右上角『地图』两个字会微微颤动」：
 * 页眉文字直接画在页眉衬底上，而衬底原来是 0.86 → 0 的半透明渐变、深度还是 `LAYERS.fog + 1`，
 * 被世界薄雾（`LAYERS.fog + 1 / + 1.6` 两层全图 TileSprite，随相机滚动并逐帧漂移）盖在上面。
 * 角色一走动，地砖和薄雾就从文字笔画下面滑过，字形边缘的抗锯齿像素每帧混入不同亮度，
 * 「地图」二字看着就在发颤。
 *
 * 契约：衬底在页眉内容带（页眉顶边 0 → HEADER_SCRIM_SOLID）内必须 **alpha = 1**，
 * 只在内容带以下收渐变。深度分两口：
 * - 内容带以下渐隐的 `headerScrim`(502) 高于全部世界雾/薄雾、低于角色（2026-12-31 规则 41n）；
 * - 内容带内那块不透明黑底由同数值表驱动的 `headerMask`(2400) 画在**全部世界物件之上**
 *   （高于 `characterDepth()` 上限 1900，低于任务星标 2600 / 出屏箭头 6900 / Compose UI 10000；
 *   2027-01-02 邮件 uid=299「屏幕最上面的黑色区域不要显示任何宝箱之类的物件」）。
 */

/** 衬底向上多画的一截：盖住设备安全区（刘海 / 状态栏把页眉往下推的那一段）。 */
export const HEADER_SCRIM_BLEED = 120;

/**
 * 页眉内容带底边（设计 px）。
 *
 * 最坏排法：地点行 + 两行目标 + 副标题 + 任务徽标 ≈ 190（见 `hud-kit` 的页眉布局），
 * 取 200 留 10px 余量；页眉之下的短提示 / 善变名牌也落在这一段内。
 */
export const HEADER_SCRIM_SOLID = 200;

/** 从页眉顶边往下的衬底总高度：内容带之后再留 100px 把渐变收完。 */
export const HEADER_SCRIM_HEIGHT = 300;

/**
 * 页眉遮罩（`LAYERS.headerMask`）覆盖的纵向高度：安全区出血 + 内容带。
 *
 * 只铺 `headerScrimAlphaAt` 恒为 1 的不透明段（-HEADER_SCRIM_BLEED → HEADER_SCRIM_SOLID），
 * 不含内容带以下的渐隐——那一段由 `headerScrim`(502) 在世界物件之下收尾，不会压暗角色/宝箱。
 */
export const HEADER_MASK_HEIGHT = HEADER_SCRIM_BLEED + HEADER_SCRIM_SOLID;

/**
 * 衬底的不透明度曲线：`[距页眉顶边的设计 px, alpha]`。
 *
 * 内容带内一律 1（文字下面不能透出任何会动的像素），之后才渐变到 0。
 */
export const HEADER_SCRIM_STOPS: readonly (readonly [number, number])[] = [
  [-HEADER_SCRIM_BLEED, 1],
  [0, 1],
  [HEADER_SCRIM_SOLID, 1],
  [HEADER_SCRIM_SOLID + 24, 0.68],
  [HEADER_SCRIM_SOLID + 56, 0.28],
  [HEADER_SCRIM_HEIGHT, 0],
];

/** 距页眉顶边 `offset` 设计 px 处的衬底 alpha（按 STOPS 线性插值，夹在 [0,1]）。 */
export function headerScrimAlphaAt(offset: number): number {
  const stops = HEADER_SCRIM_STOPS;
  let prevX = stops[0]?.[0] ?? 0;
  let prevA = stops[0]?.[1] ?? 1;
  if (offset <= prevX) return prevA;
  for (let i = 1; i < stops.length; i += 1) {
    const stop = stops[i];
    if (!stop) continue;
    const [x1, a1] = stop;
    if (offset <= x1) {
      const t = x1 === prevX ? 1 : (offset - prevX) / (x1 - prevX);
      return prevA + (a1 - prevA) * t;
    }
    prevX = x1;
    prevA = a1;
  }
  return prevA;
}
