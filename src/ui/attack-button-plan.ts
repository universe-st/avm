import { ATTACK_NEON_COLORS } from '../theme/attack-neon-colors';

/**
 * 「可偷袭」攻击键的视觉参数（纯函数，Node 可单测；Phaser 绘制在 `attack-button-fx.ts`）。
 *
 * 两套探索 HUD（御膳房 / 慈宁宫）共用同一份几何与动效口径：
 * - 阴影：按钮下方一组渐淡的圆角矩形（Phaser Graphics 没有模糊，用多层低透明度叠出来）；
 * - 霓虹边缘：沿按钮圆角矩形周长等距排一圈彩灯，相位推进时颜色与亮度波峰一起绕边流转；
 * - 减弱动效：只保留静态彩灯环 + 静态阴影，不推进相位、不做入场淡入。
 *
 * 这里的坐标都是「按钮局部坐标」（Button 容器内部），按钮换布局/换手/换视觉尺寸时
 * 由装饰层每帧读 `button.appliedRect` 重新计算，不写死 258×104。
 */

/** 灯带离按钮外缘的内缩（设计 px）；描边以路径为中心，仍会露一点到按钮外侧做发光。 */
export const ATTACK_BUTTON_NEON_INSET = 2.5;
/** 相邻彩灯的目标弧长间距（设计 px）；实际数量按周长取整后均匀分布。 */
export const ATTACK_BUTTON_NEON_SPACING = 15;
/** 一圈流光走完的周期（ms）。 */
export const ATTACK_BUTTON_NEON_FLOW_MS = 1800;
/** 进入偷袭态时的入场淡入（ms）；reduced 下为 0。 */
export const ATTACK_BUTTON_INTRO_MS = 240;
/** 阴影整体向下偏移（设计 px）。 */
export const ATTACK_BUTTON_SHADOW_OFFSET_Y = 9;
/** 阴影最外层向外扩散的量（设计 px）。 */
export const ATTACK_BUTTON_SHADOW_SPREAD = 16;
/** 柔边阴影层数（另有一条紧贴按钮下沿的深影层）。 */
export const ATTACK_BUTTON_SHADOW_LAYERS = 7;

export interface AttackButtonBorderGeometry {
  /** 圆角矩形左上角（按钮局部坐标）。 */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly radius: number;
  /** 圆角矩形周长（设计 px）。 */
  readonly perimeter: number;
}

export interface AttackButtonBorderPoint {
  readonly x: number;
  readonly y: number;
  /** 沿周长的归一化位置 0..1（从左上角右侧开始，顺时针）。 */
  readonly t: number;
}

export interface AttackButtonNeonLamp {
  readonly x: number;
  readonly y: number;
  readonly color: number;
  readonly alpha: number;
  readonly radius: number;
  readonly glowAlpha: number;
  readonly glowRadius: number;
}

export interface AttackButtonNeonFrame {
  readonly glowColor: number;
  readonly glowWidth: number;
  readonly glowAlpha: number;
  readonly rimColor: number;
  readonly rimWidth: number;
  readonly rimAlpha: number;
  readonly lamps: readonly AttackButtonNeonLamp[];
}

export interface AttackButtonShadowLayer {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly radius: number;
  readonly alpha: number;
}

const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

function normalizePhase(phase: number): number {
  if (!Number.isFinite(phase)) return 0;
  return ((phase % 1) + 1) % 1;
}

/** 圆角矩形灯带路径（内缩后）；尺寸非法时周长 0、彩灯数组为空。 */
export function attackButtonBorderGeometry(
  width: number,
  height: number,
  radius: number,
): AttackButtonBorderGeometry {
  const safeW = Number.isFinite(width) ? Math.max(0, width) : 0;
  const safeH = Number.isFinite(height) ? Math.max(0, height) : 0;
  const inset = ATTACK_BUTTON_NEON_INSET;
  const w = Math.max(0, safeW - inset * 2);
  const h = Math.max(0, safeH - inset * 2);
  const r = Math.max(0, Math.min(Number.isFinite(radius) ? radius - inset : 0, Math.min(w, h) / 2));
  const straightW = Math.max(0, w - 2 * r);
  const straightH = Math.max(0, h - 2 * r);
  const perimeter = 2 * (straightW + straightH) + 2 * Math.PI * r;
  return { x: inset, y: inset, width: w, height: h, radius: r, perimeter };
}

/** 沿周长均匀排布的彩灯数量；小按钮也至少一圈 8 颗，避免只剩一个光点。 */
export function attackButtonNeonLampCount(perimeter: number): number {
  if (!Number.isFinite(perimeter) || perimeter <= 0) return 0;
  return Math.max(8, Math.round(perimeter / ATTACK_BUTTON_NEON_SPACING));
}

/**
 * 圆角矩形周界上按弧长 `s`（0..perimeter，顺时针从左上角右侧起）取点。
 * 路径顺序：上直边 → 右上角 → 右直边 → 右下角 → 下直边 → 左下角 → 左直边 → 左上角。
 * 退化尺寸（周长 0）返回左上角点。
 */
export function attackButtonBorderPointAt(
  geometry: AttackButtonBorderGeometry,
  s: number,
): { x: number; y: number } {
  const { x, y, width: w, height: h, radius: r, perimeter } = geometry;
  if (!(perimeter > 0)) return { x, y };
  let d = ((Number.isFinite(s) ? s : 0) % perimeter + perimeter) % perimeter;
  const straightW = Math.max(0, w - 2 * r);
  const straightH = Math.max(0, h - 2 * r);
  const arc = (Math.PI * r) / 2;
  /** 当前段是否装得下剩余弧长：装得下返回段内 0..1 位置，否则扣掉整段返回 null。 */
  const consume = (length: number): number | null => {
    if (d <= length + 1e-9) return length > 0 ? Math.min(1, d / length) : 0;
    d -= length;
    return null;
  };

  // 上直边：从 (x+r, y) 向右
  let u = consume(straightW);
  if (u !== null) return { x: x + r + straightW * u, y };
  // 右上角：圆心 (x+w-r, y+r)，角度 -π/2 → 0
  u = consume(arc);
  if (u !== null) {
    const a = -Math.PI / 2 + u * (Math.PI / 2);
    return { x: x + w - r + Math.cos(a) * r, y: y + r + Math.sin(a) * r };
  }
  // 右直边：向下
  u = consume(straightH);
  if (u !== null) return { x: x + w, y: y + r + straightH * u };
  // 右下角：圆心 (x+w-r, y+h-r)，角度 0 → π/2
  u = consume(arc);
  if (u !== null) {
    const a = u * (Math.PI / 2);
    return { x: x + w - r + Math.cos(a) * r, y: y + h - r + Math.sin(a) * r };
  }
  // 下直边：从右向左
  u = consume(straightW);
  if (u !== null) return { x: x + w - r - straightW * u, y: y + h };
  // 左下角：圆心 (x+r, y+h-r)，角度 π/2 → π
  u = consume(arc);
  if (u !== null) {
    const a = Math.PI / 2 + u * (Math.PI / 2);
    return { x: x + r + Math.cos(a) * r, y: y + h - r + Math.sin(a) * r };
  }
  // 左直边：向上
  u = consume(straightH);
  if (u !== null) return { x, y: y + h - r - straightH * u };
  // 左上角：圆心 (x+r, y+r)，角度 π → 3π/2
  u = consume(arc);
  if (u !== null) {
    const a = Math.PI + u * (Math.PI / 2);
    return { x: x + r + Math.cos(a) * r, y: y + r + Math.sin(a) * r };
  }
  return { x: x + r, y };
}

/** 沿周界等弧长排布一圈彩灯（取每段中点，首尾不会在同一个角上重叠）。 */
export function attackButtonNeonLamps(
  geometry: AttackButtonBorderGeometry,
): readonly AttackButtonBorderPoint[] {
  const count = attackButtonNeonLampCount(geometry.perimeter);
  if (count === 0) return [];
  const lamps: AttackButtonBorderPoint[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = (i + 0.5) / count;
    const p = attackButtonBorderPointAt(geometry, t * geometry.perimeter);
    lamps.push({ x: p.x, y: p.y, t });
  }
  return lamps;
}

/**
 * 一帧霓虹灯带：相位 `phase` 0..1 对应一圈流光；`reduced` 下相位被冻结在 0
 * （静态多色彩灯 + 静态描边，任何不同 phase 都给出同一帧）。
 */
export function attackButtonNeonFrame(
  geometry: AttackButtonBorderGeometry,
  phase: number,
  reduced: boolean,
): AttackButtonNeonFrame {
  const palette = ATTACK_NEON_COLORS;
  const count = palette.length;
  const p = reduced ? 0 : normalizePhase(phase);
  const pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(p * Math.PI * 2);
  const base = attackButtonNeonLamps(geometry);
  const lamps: AttackButtonNeonLamp[] = base.map((lamp) => {
    const colorIndex = reduced
      ? Math.floor(lamp.t * count) % count
      : Math.floor(lamp.t * count + p * count) % count;
    let wave = 0.25;
    if (!reduced) {
      const head = (offset: number): number => {
        const c = 0.5 + 0.5 * Math.cos(2 * Math.PI * (lamp.t - p - offset));
        return c * c * c;
      };
      // 两段对称的亮头（相隔半圈）沿边跑，亮度波峰就是「光在流」的那一层。
      wave = Math.max(head(0), head(0.5));
    }
    return {
      x: lamp.x,
      y: lamp.y,
      color: palette[colorIndex]!,
      alpha: clamp01(0.5 + 0.5 * wave),
      radius: 2 + 1.1 * wave,
      glowAlpha: clamp01(0.1 + 0.42 * wave),
      glowRadius: 5.5 + 3.5 * wave,
    };
  });
  return {
    glowColor: reduced ? palette[0]! : palette[Math.floor(p * count) % count]!,
    glowWidth: reduced ? 11 : 11 + 4 * pulse,
    glowAlpha: reduced ? 0.26 : 0.2 + 0.12 * pulse,
    rimColor: palette[0]!,
    rimWidth: 3,
    rimAlpha: reduced ? 0.86 : 0.7 + 0.28 * pulse,
    lamps,
  };
}

/**
 * 按钮阴影层：最外层最淡最大（在按钮四周都露出一点柔边），越往内越紧；另有一条紧贴按钮水平位置的
 * 深影压在下沿，看起来像按钮被托起来。`opacity` 用于入场淡入。
 */
export function attackButtonShadowLayers(
  width: number,
  height: number,
  radius: number,
  opacity = 1,
): readonly AttackButtonShadowLayer[] {
  const o = clamp01(opacity);
  if (!(width > 0 && height > 0) || o <= 0) return [];
  const layers: AttackButtonShadowLayer[] = [];
  for (let layer = ATTACK_BUTTON_SHADOW_LAYERS; layer >= 1; layer -= 1) {
    const spread = (layer / ATTACK_BUTTON_SHADOW_LAYERS) * ATTACK_BUTTON_SHADOW_SPREAD;
    layers.push({
      x: -spread,
      y: ATTACK_BUTTON_SHADOW_OFFSET_Y - spread * 0.35,
      width: width + spread * 2,
      height: height + spread * 1.7,
      radius: radius + spread * 0.45,
      alpha: 0.075 * o,
    });
  }
  layers.push({
    x: 0,
    y: ATTACK_BUTTON_SHADOW_OFFSET_Y,
    width,
    height,
    radius,
    alpha: 0.5 * o,
  });
  return layers;
}

/** 入场淡入（smoothstep）；reduced 直接给终值。 */
export function attackButtonIntroOpacity(elapsedMs: number, reduced: boolean): number {
  if (reduced) return 1;
  const t = clamp01(elapsedMs / ATTACK_BUTTON_INTRO_MS);
  return t * t * (3 - 2 * t);
}

/** 流光相位；reduced 下恒为 0（静态彩灯）。 */
export function attackButtonFlowPhase(elapsedMs: number, reduced: boolean): number {
  if (reduced) return 0;
  const t = Number.isFinite(elapsedMs) ? elapsedMs : 0;
  return normalizePhase(t / ATTACK_BUTTON_NEON_FLOW_MS);
}
