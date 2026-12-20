/**
 * 慈宁宫身份目标的「身上记号」几何唯一真值（纯逻辑、无 Phaser）。
 *
 * - 掌花太监：**帽上别一枚五瓣金花**（簪花），**缺右上角一瓣**，下面垂一小绺红穗。
 *   它与花门铜镜上的缺瓣刻纹是同一组角度、同一个缺口（`cining-puzzles-art.ts`
 *   直接 import 这里的常量画铜镜），玩家在敌人身上看到的和镜上看到的是同一件事。
 * - 持钥金吾卫：双齿铜钥（图形在 `actors/cining-role-marker.ts` 里画）。
 *
 * 演员、伪装替身都只消费这里的几何/配色，不要在场景或素材脚本里再写第二份。
 */

/** 五瓣花的角度（弧度；屏幕坐标 -π/2 向上、顺时针增大）。顺序与铜镜刻纹一致。 */
export const CINING_FLOWER_PETAL_ANGLES: readonly number[] = [
  Math.PI * 1.5,
  Math.PI * 1.9,
  Math.PI * 0.3,
  Math.PI * 0.7,
  Math.PI * 1.1,
];

/** 缺的是右上角那一瓣（角度 1.9π ≈ -18°）。 */
export const CINING_FLOWER_MISSING_PETAL = 1;

/** 缺口方位（弧度）：落在右上象限。 */
export const CINING_FLOWER_MISSING_ANGLE = CINING_FLOWER_PETAL_ANGLES[CINING_FLOWER_MISSING_PETAL]!;

/**
 * 帽上金花的几何（相对角色脚底中心，设计 px）。
 *
 * 2026-12-20 需求：记号必须「方便辨认」。放在腰侧时，掌花太监在落花砖 (8,50) 停步的
 * 位置正好被南侧海棠树冠挡住下半身（z 轴按脚底 y 排，树冠压住他腰线以下），
 * 只剩帽子和脸露在花冠上方 —— 所以记号改别在**帽檐右侧**（角色图里帽顶 y≈32–78/400 →
 * 设计坐标约 -231..-202），与头一起完整露在树冠之上；尺寸也按帽子放大：
 * 深色圆底半径 14 + 金色外圈、四片亮金花瓣伸到约 24、下方三缕短红穗。
 * 在 390 宽的实机上约 13 CSS px 宽、通体亮金 + 深底金环，蓝袍/黑帽/粉白花冠前都读得清。
 */
export const CINING_FLOWER_MARKER = {
  x: 14,
  y: -214,
  backingRadius: 14,
  petalDistance: 10,
  petalHalfWidth: 4.6,
  petalHalfHeight: 6.6,
  centerRadius: 3.8,
  /** 别针头伸出圆底的量（顶在帽冠上）。 */
  pinLength: 4,
  /** 红穗长度（从圆底往下）。 */
  tasselLength: 22,
  /** 三缕红穗左右张开量。 */
  tasselSpread: 4,
} as const;

/**
 * 配色：亮金花瓣 + 深色底盘 + 朱红花心与红穗。
 * 不用珊瑚红/粉——西花院满树海棠就是粉白+珊瑚色，粉花瓣会混进花冠里认不出；
 * 金瓣 + 深底金环在蓝袍和海棠花冠前都读得出来，与花门铜镜的金色刻纹也是同一套色。
 */
export const CINING_ROLE_MARKER_COLORS = {
  backing: 0x141b2d,
  gold: 0xf0d79a,
  goldDeep: 0xa97b36,
  petal: 0xffd76a,
  petalHilite: 0xfff3c2,
  center: 0xe2533f,
  tassel: 0xd6453d,
} as const;

export interface CiningFlowerPetalGeometry {
  readonly index: number;
  /** 花瓣朝向（弧度，从花心指向瓣尖）。 */
  readonly angle: number;
  /** 花瓣中心（与角色脚底中心同一坐标系的设计 px）。 */
  readonly x: number;
  readonly y: number;
  /** true = 缺口那一瓣：只画空轮廓，不填色。 */
  readonly missing: boolean;
}

/** 五瓣在坠子上的落点（绝对坐标，圆心 = CINING_FLOWER_MARKER.x/y）。 */
export function ciningFlowerMarkerPetals(): readonly CiningFlowerPetalGeometry[] {
  const { x, y, petalDistance } = CINING_FLOWER_MARKER;
  return CINING_FLOWER_PETAL_ANGLES.map((angle, index) => ({
    index,
    angle,
    x: x + Math.cos(angle) * petalDistance,
    y: y + Math.sin(angle) * petalDistance,
    missing: index === CINING_FLOWER_MISSING_PETAL,
  }));
}

export interface CiningMarkerPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * 一片花瓣的轮廓（旋转椭圆，12 个点）。
 * 角度是花瓣从花心指向瓣尖的方向：长轴沿它，短轴垂直。
 */
export function ciningPetalOutline(
  cx: number,
  cy: number,
  angle: number,
  halfWidth: number,
  halfHeight: number,
  segments = 12,
): readonly CiningMarkerPoint[] {
  const count = Math.max(8, Math.floor(segments));
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const points: CiningMarkerPoint[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = (Math.PI * 2 * i) / count;
    const along = Math.cos(t) * halfHeight;
    const across = Math.sin(t) * halfWidth;
    points.push({
      x: cx + cosA * along - sinA * across,
      y: cy + sinA * along + cosA * across,
    });
  }
  return points;
}

/** 记号整体外接范围（相对角色脚底中心）：验收/测试用来断言「不是一个小点」。 */
export function ciningFlowerMarkerBounds(): {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
} {
  const M = CINING_FLOWER_MARKER;
  const reach = M.backingRadius + 4;
  const left = M.x - reach;
  const right = M.x + reach;
  const top = M.y - M.backingRadius - M.pinLength;
  const bottom = M.y + M.backingRadius + M.tasselLength;
  return { left, right, top, bottom, width: right - left, height: bottom - top };
}
