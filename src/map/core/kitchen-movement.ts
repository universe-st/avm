import type { MapPoint } from '../types';
import { normalizeDirection } from './collision';

/**
 * 摇杆「跑步」阈值：幅度必须严格大于它才算跑。
 *
 * 触屏摇杆自身没有按键，幅度就是油门；0.88 是贴着外圈推的实测值，
 * 留在纯函数里当唯一真值（场景只是把 `joystick.vector` 原样喂进来）。
 */
export const RUN_STICK_THRESHOLD = 0.88;

export interface KitchenMovement {
  /** 归一化后的移动方向；静止时是 `{x:0,y:0}`。 */
  readonly direction: MapPoint;
  /** 合成后是否有位移输入（方向对消也算不动）。 */
  readonly moving: boolean;
  /** 这一帧是否进入跑步暴露（潜行、静止、方向对消都不会跑）。 */
  readonly running: boolean;
}

/**
 * 御膳房探索的移动输入合成（纯函数，无 Phaser）。
 *
 * 规则（2026-12-13 A02）：
 * - 键盘方向由 `WASD` / 方向键给出；`R` 是**修饰键**，只放大有效键盘方向，
 *   单按 `R` 不产生方向、也不会进入跑步。
 * - 摇杆独立按幅度判断跑步（`> RUN_STICK_THRESHOLD`），不受 `R` 影响。
 * - `Shift` 潜行优先：潜行中即使按住 `R`、摇杆推到底也只按潜行速度走，不算跑步暴露。
 * - 相反方向对消后 `moving === false`，也不能因为按着 `R` 就判跑步。
 */
export function kitchenMovement(
  keyX: number,
  keyY: number,
  runHeld: boolean,
  sneak: boolean,
  stick: MapPoint = { x: 0, y: 0 },
): KitchenMovement {
  const direction = normalizeDirection(keyX + stick.x, keyY + stick.y);
  const moving = direction.x !== 0 || direction.y !== 0;
  const keyboardRun = runHeld && (keyX !== 0 || keyY !== 0);
  const stickRun = Math.hypot(stick.x, stick.y) > RUN_STICK_THRESHOLD;
  const running = moving && !sneak && (keyboardRun || stickRun);
  return { direction, moving, running };
}