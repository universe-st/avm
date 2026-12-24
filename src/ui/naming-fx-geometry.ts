/**
 * 命名段「光雾运算」符号环的纯几何（不依赖 Phaser，可直接单测）。
 *
 * 为什么单独抽出来：小白的可见本体只有约 42px（96px 源图 × 场景定下的 0.45 缩放），
 * 而符号字号是 28–40px。旧环心只比她的中心高 48px、半径 36–92，椭圆下沿的符号
 * 落在 y = -48 + (0.74 × 60..92) ≈ -4..+20 —— 正好盖在她的脸和身上
 * （2026-12-24 实测：'∂' 压住整张脸，'∞' 压住头顶）。「不盖住本体」不该靠肉眼调，
 * 所以把环心高度/椭圆/摆动写成常量 + 判定函数，`test/story-polish.test.ts` 扫全参数区间验证不相交。
 */

export const NAMING_GLYPH_RING = {
  /** 符号离环心的椭圆横向半径区间（设计 px）。 */
  minRadius: 44,
  maxRadius: 80,
  /** 椭圆纵向压扁系数：环是横躺的椭圆，半高 = 半径 × squash。 */
  squash: 0.64,
  /**
   * 环心在小白精灵中心上方多少（设计 px）。
   *
   * 抬到 118 后，环的下沿（最大半径的符号）离她头顶还有 15px 以上；
   * 环体落在整根雾柱（锚点上方 50–290px）的下半段，仍读作「光雾在头顶凝聚成符号环」，
   * 而且顶部符号落在书桌下沿之下、不会悬到桌面上，也不会压到郑卿的床位。
   */
  lift: 118,
  /**
   * 符号外框的保守半高：字号上限 40 的一半（20）+ 3px 描边 + 阴影/呼吸余量。
   * 吸收 `buildGlyphs` 的 1.12 呼吸缩放之后再留一点。
   */
  glyphHalf: 28,
  /** 小白可见本体的保守半尺寸（94px 不透明区 × 0.45 ≈ 42px 的一半）。 */
  spriteHalf: 22,
  /** 符号环容器整体摆动的最大角度（度）——`buildGlyphs` 的 yoyo tween 就是 ±26°。 */
  swingDeg: 26,
} as const;

export interface NamingGlyphOffset {
  readonly x: number;
  readonly y: number;
}

/** 某个符号相对**环心**的落点（容器局部坐标，未叠加容器摆动）。 */
export function namingGlyphLocal(angle: number, radius: number): NamingGlyphOffset {
  return {
    x: Math.cos(angle) * radius,
    y: Math.sin(angle) * radius * NAMING_GLYPH_RING.squash,
  };
}

/**
 * 环容器整体转了 `swingRad`（弧度，正 = 屏幕顺时针）之后，符号相对**小白精灵中心**的落点。
 * 与 Phaser 的 `container.angle` 同向（屏幕 y 向下）。
 */
export function namingGlyphOffset(angle: number, radius: number, swingRad = 0): NamingGlyphOffset {
  const local = namingGlyphLocal(angle, radius);
  const cos = Math.cos(swingRad);
  const sin = Math.sin(swingRad);
  return {
    x: local.x * cos - local.y * sin,
    y: local.x * sin + local.y * cos - NAMING_GLYPH_RING.lift,
  };
}

/** 这个落点的符号外框是否压到小白本体（两个方向的区间都重叠才算压住）。 */
export function namingGlyphCoversSprite(offset: NamingGlyphOffset): boolean {
  const reach = NAMING_GLYPH_RING.glyphHalf + NAMING_GLYPH_RING.spriteHalf;
  return Math.abs(offset.x) < reach && Math.abs(offset.y) < reach;
}
