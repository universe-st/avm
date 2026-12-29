/**
 * 坤宁宫泉池水心几何（纯函数，不依赖 Phaser，供 `KunningPuzzles` 绘制与单测）。
 *
 * 六狮正解后六道水弧在泉池上空合成一颗 8.4×10.3 格的大爱心：
 * - 上排两狮 → 左右两瓣顶缘；
 * - 中排两狮 → 左右外缘；
 * - 下排两狮 → 底部心尖两侧对喷交汇。
 *
 * 坐标为相对 `frontPoolCenter` 的「格偏移」（y 向下为正），世界坐标由调用方乘 `tile`。
 */

/** 石狮容器整体放大（至少 ~1.1 格宽，只影响观感，不改碰撞/点位/交互半径）。 */
export const KUNNING_LION_VISUAL_SCALE = 1.22;

/** 心形外接框尺寸（格）：宽 7.4（整颗心 + 柔光完整落在 720 设计宽屏内）、高约 10.3（目标 7–9 宽 × 9–11 高）。 */
export const KUNNING_HEART_WIDTH_TILES = 7.4;
export const KUNNING_HEART_HEIGHT_TILES = 10.32;

export interface KunningHeartPoint {
  readonly x: number;
  readonly y: number;
}

/** 六狮各自对应的心形轮廓参数 t（π 的倍数；t=0 顶部凹口，t=π 心尖）。 */
export const KUNNING_HEART_TARGET_T_PI: readonly number[] = [
  1.75, // upperLeft  → 左瓣顶缘
  0.25, // upperRight → 右瓣顶缘
  1.35, // middleLeft → 左外缘
  0.65, // middleRight→ 右外缘
  1.04, // lowerLeft  → 心尖左侧
  0.96, // lowerRight → 心尖右侧
] as const;

const HEART_X_TILES = 3.7;
const HEART_Y_SCALE = 0.3566;
const HEART_Y_SHIFT_TILES = -0.9;

/**
 * 经典心形参数曲线：
 * `x = 16 sin³t`，`yUp = 13cos t − 5cos2t − 2cos3t − cos4t`；
 * 这里把 y 取反成屏幕方向（向下为正）并纵向拉长到约 10.3 格高。
 */
export function kunningHeartPoint(t: number): KunningHeartPoint {
  const sin = Math.sin(t);
  const hx = 16 * sin * sin * sin;
  const yUp =
    13 * Math.cos(t)
    - 5 * Math.cos(2 * t)
    - 2 * Math.cos(3 * t)
    - Math.cos(4 * t);
  return {
    x: (hx / 16) * HEART_X_TILES,
    y: -yUp * HEART_Y_SCALE + HEART_Y_SHIFT_TILES,
  };
}

/** 闭合心形轮廓采样点（不含重复首点）。 */
export function kunningHeartOutline(samples = 80): readonly KunningHeartPoint[] {
  const count = Math.max(16, Math.floor(samples));
  const out: KunningHeartPoint[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(kunningHeartPoint((i / count) * Math.PI * 2));
  }
  return out;
}

/** 第 `index` 尊石狮对应的心形接线点（格偏移）。 */
export function kunningHeartTarget(index: number): KunningHeartPoint {
  const tPi = KUNNING_HEART_TARGET_T_PI[index] ?? 0.5;
  return kunningHeartPoint(tPi * Math.PI);
}

/** 轮廓上某一小段的采样（单狮对齐时的暖金水弧落点提示）。 */
export function kunningHeartSegment(index: number, spreadPi = 0.16, samples = 9): readonly KunningHeartPoint[] {
  const tPi = KUNNING_HEART_TARGET_T_PI[index] ?? 0.5;
  const count = Math.max(3, Math.floor(samples));
  const out: KunningHeartPoint[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = (tPi + (i / (count - 1) - 0.5) * 2 * spreadPi) * Math.PI;
    out.push(kunningHeartPoint(t));
  }
  return out;
}

/**
 * 石狮口 → 心形目标点的二次贝塞尔控制点：沿「离开心中心」的方向外鼓，形成贴轮廓的水弧。
 * 参数都是格偏移；返回同为格偏移。
 */
export function kunningHeartArcControl(
  mouth: KunningHeartPoint,
  target: KunningHeartPoint,
  bulgeTiles = 0.72,
): KunningHeartPoint {
  const mx = (mouth.x + target.x) / 2;
  const my = (mouth.y + target.y) / 2;
  const ox = mx;
  const oy = my + 0.35;
  const len = Math.hypot(ox, oy) || 1;
  const bulge = Number.isFinite(bulgeTiles) ? bulgeTiles : 0;
  return {
    x: mx + (ox / len) * bulge,
    y: my + (oy / len) * bulge,
  };
}

/** 采样二次贝塞尔曲线（t∈[0,1]），供粗发光多遍描边使用。 */
export function kunningQuadraticPoints(
  a: KunningHeartPoint,
  b: KunningHeartPoint,
  c: KunningHeartPoint,
  samples = 22,
): readonly KunningHeartPoint[] {
  const count = Math.max(3, Math.floor(samples));
  const out: KunningHeartPoint[] = [];
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const u = 1 - t;
    out.push({
      x: u * u * a.x + 2 * u * t * b.x + t * t * c.x,
      y: u * u * a.y + 2 * u * t * b.y + t * t * c.y,
    });
  }
  return out;
}

/** 外接框（格偏移），测试 & 调试用。 */
export function kunningHeartBounds(): { minX: number; maxX: number; minY: number; maxY: number; width: number; height: number } {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const p of kunningHeartOutline(240)) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };
}
