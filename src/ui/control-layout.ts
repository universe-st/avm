import type { ControlSettings } from '../app/settings';
import type { MapPoint } from '../map/types';
import type { QuestSafeInsets } from './quest-marker-geometry';

/** HUD 操作区距安全区边缘/底部的统一内缩，手布局与摇杆位置共用。 */
export const HUD_EDGE_INSET = 24;
/** 摇杆 home 中心距操作侧安全边与安全底的距离（单手扇形与旧布局共用）。 */
export const STICK_HOME_EDGE = 152;
export const STICK_HOME_BOTTOM = 190;
/** 扇形按钮矩形到摇杆视觉中心的最近距离：摇杆外半径 114 + 10 间隙。 */
export const FAN_CLEARANCE = 124;
/** 扇形三键相对摇杆中心的角度（右手；+x 向右、逆时针向上量）。左手镜像。 */
export const FAN_ANGLES = { sneak: 77, interact: 140, attack: 177 } as const;

/** 扇形下手布局的摇杆锚点：在操作区盒内距操作侧边/盒底的距离。 */
const FAN_JOY_EDGE = STICK_HOME_EDGE - HUD_EDGE_INSET;
const FAN_JOY_BOTTOM = STICK_HOME_BOTTOM - HUD_EDGE_INSET;

export interface ActionSlot {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** 操作区盒在屏幕设计坐标里的原点：与 HUD 的 24 内缩、左右手对齐共用同一份规则。 */
export function actionBoxOrigin(
  controls: Pick<ControlSettings, 'hand'>,
  boxWidth: number,
  boxHeight: number,
  width: number,
  height: number,
  safe: QuestSafeInsets,
) {
  return {
    left: controls.hand === 'left'
      ? safe.left + HUD_EDGE_INSET
      : width - safe.right - HUD_EDGE_INSET - boxWidth,
    top: height - safe.bottom - HUD_EDGE_INSET - boxHeight,
  };
}

export interface FanButtonSpec {
  readonly width: number;
  readonly height: number;
  readonly angle: number;
}

export interface FanLayout<K extends string> {
  readonly width: number;
  readonly height: number;
  /** 摇杆视觉中心在盒内的坐标（与 `stickArea` 的 home 是同一个点）。 */
  readonly joystick: MapPoint;
  readonly slots: Readonly<Record<K, ActionSlot>>;
}

/** 扇形下摇杆固定；只影响生效值，不覆写用户保存的 stick 偏好。 */
export function effectiveStick(controls: ControlSettings): 'fixed' | 'floating' {
  return controls.layout === 'fan' ? 'fixed' : controls.stick;
}

/** 按钮矩形到摇杆圆心的最近距离。 */
function rectDistance(x: number, y: number, width: number, height: number): number {
  const dx = Math.max(x - width / 2, 0, -(x + width / 2));
  const dy = Math.max(y - height / 2, 0, -(y + height / 2));
  return Math.hypot(dx, dy);
}

/** 找到让按钮矩形与摇杆圆心保持 `clearance` 间隙的最小半径。 */
function fanRadius(spec: FanButtonSpec): number {
  const rad = (spec.angle * Math.PI) / 180;
  const u = Math.cos(rad);
  const v = Math.sin(rad);
  for (let r = FAN_CLEARANCE; r <= FAN_CLEARANCE + 600; r += 0.25) {
    if (rectDistance(r * u, -r * v, spec.width, spec.height) >= FAN_CLEARANCE) return r;
  }
  return FAN_CLEARANCE + 600;
}

/**
 * 围绕摇杆的真实扇形几何，寝室与御膳房共用。
 *
 * 所有按钮中心落在从摇杆中心出发的固定角度射线上，半径取「矩形不压摇杆」的最小值
 * （不同尺寸的按钮因此半径不同，但都贴着轮盘的同一圈安全间隙）。盒子按内容大小定宽高，
 * 摇杆锚点在盒内距操作侧边 / 盒底固定；左手在盒内水平镜像，保证与右手严格对称。
 */
export function fanLayout<K extends string>(
  controls: Pick<ControlSettings, 'hand'>,
  buttons: Readonly<Partial<Record<K, FanButtonSpec>>>,
): FanLayout<K> {
  const entries = Object.entries(buttons) as [K, FanButtonSpec][];
  const right = new Map<K, ActionSlot>();
  let minX = Infinity;
  let minY = Infinity;
  for (const [key, spec] of entries) {
    const rad = (spec.angle * Math.PI) / 180;
    const r = fanRadius(spec);
    const cx = r * Math.cos(rad);
    const cy = -r * Math.sin(rad);
    const left = cx - spec.width / 2;
    const top = cy - spec.height / 2;
    right.set(key, { left, top, width: spec.width, height: spec.height });
    minX = Math.min(minX, left);
    minY = Math.min(minY, top);
  }
  const width = Math.ceil(FAN_JOY_EDGE - minX);
  const height = Math.ceil(FAN_JOY_BOTTOM - minY);
  // 摇杆中心在盒内的位置（右手靠右、左手靠左）。按钮必须落在摇杆外侧的空余里。
  const joystick = { x: controls.hand === 'left' ? FAN_JOY_EDGE : width - FAN_JOY_EDGE, y: height - FAN_JOY_BOTTOM };
  const slots = {} as Record<K, ActionSlot>;
  for (const [key, spec] of entries) {
    const slot = right.get(key)!;
    // `slot` 相对摇杆中心；左手把相对坐标镜像后再加上盒内摇杆锚点。
    const localLeft = controls.hand === 'left' ? -(slot.left + spec.width) : slot.left;
    slots[key] = {
      left: localLeft + joystick.x,
      top: slot.top + joystick.y,
      width: spec.width,
      height: spec.height,
    };
  }
  return { width, height, joystick, slots };
}

/** 局部坐标从操作侧边缘向内量。按钮与隐藏占位共用同一个矩形。 */
export function actionLayout(controls: ControlSettings, minHeight: number, gap: number, keyboard = false) {
  const h = Math.max(minHeight, 80);
  if (controls.layout === 'fan') {
    const fan = fanLayout(controls, {
      sneak: { width: 176, height: h, angle: FAN_ANGLES.sneak },
      interact: { width: keyboard ? 228 : 200, height: h + 8, angle: FAN_ANGLES.interact },
      attack: { width: keyboard ? 168 : 150, height: h + 48, angle: FAN_ANGLES.attack },
    });
    return {
      width: fan.width,
      height: fan.height,
      sneak: fan.slots.sneak,
      attack: fan.slots.attack,
      interact: fan.slots.interact,
    };
  }
  const arc = controls.layout === 'arc';
  const attackHeight = arc ? 168 : h + 24;
  // 桌面为 [E] / [K] 额外留宽，避免 Compose 为了排文字缩掉图标。
  const attackWidth = keyboard ? 168 : 150;
  const interactWidth = keyboard ? 232 : 224;
  const width = arc ? interactWidth + gap + attackWidth : 258;
  function slot(offset: number, top: number, w: number, height: number) {
    return { left: controls.hand === 'left' ? offset : width - offset - w, top, width: w, height };
  }
  return {
    width,
    height: h + gap + attackHeight + (arc ? 0 : gap + h + 8),
    sneak: slot(arc ? 68 : 0, 0, 206, h),
    attack: slot(0, h + gap, arc ? attackWidth : width, attackHeight),
    interact: slot(arc ? attackWidth + gap : 0, h + gap + (arc ? 22 : attackHeight + gap), arc ? interactWidth : 244, h + 8),
  };
}

/** 输入用原始按下点，只有图形向内收。边缘留 16px 给系统，帽子推满也不压动作键。 */
export function stickArea(controls: ControlSettings, width: number, height: number,
  safe: QuestSafeInsets, actionWidth: number, radius: number) {
  // 纵排 / 半环：摇杆在动作手另一侧；单手扇形：摇杆与按键同在动作手一侧。
  const fan = controls.layout === 'fan';
  const left = fan ? controls.hand === 'left' : controls.hand === 'right';
  const edge = left ? safe.left : safe.right;
  const opposite = left ? safe.right : safe.left;
  const bottom = height - safe.bottom;
  // 扇形下按钮区就在摇杆同侧，限制只来自另一侧安全边；否则让出对侧动作区宽度。
  const inner = width - opposite - HUD_EDGE_INSET - (fan ? 0 : actionWidth);
  // 双侧安全边距很大时只缩图形，输入半径及力度曲线不动。
  const rim = Math.min(radius + 44, Math.max(0, (inner - edge) / 2));
  const mirror = (x: number) => left ? x : width - x;
  const visual = (point: MapPoint) => ({
    x: mirror(Math.max(edge + rim, Math.min(inner - rim, mirror(point.x)))),
    y: Math.min(bottom - rim, point.y),
  });
  return {
    scale: rim / (radius + 44),
    home: visual({ x: mirror(edge + STICK_HOME_EDGE), y: bottom - STICK_HOME_BOTTOM }),
    visual,
    accepts: ({ x, y }: MapPoint) => mirror(x) >= edge + 16 && mirror(x) < Math.min(width / 2, inner - 8)
      && y >= Math.max(safe.top + rim, bottom - 490) && y <= bottom - 16,
  };
}
