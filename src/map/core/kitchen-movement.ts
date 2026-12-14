import type { ControlSettings } from '../../app/settings';
import type { MapPoint } from '../types';
import { normalizeDirection } from './collision';

/** 探索移动的基础速度（px/s）；潜行与跑步都从这三档派生。 */
export const WALK_SPEED = 250;
export const RUN_SPEED = 380;
export const SNEAK_SPEED = 130;

/**
 * 摇杆力度分区（2026-12-13 A06，用户最初的力度表）：
 *
 * - `0 – 12%` 死区：手指轻搭不产生位移，避免「想停一下却滑出去」；
 * - `12 – 35%` 小步挪动：墙角探头、调整偷袭位时用；
 * - `35 – 75%` 正常行走：与键盘走同速；
 * - `75 – 90%` 逐渐加速：从走过渡到跑；
 * - `90 – 100%` 跑步。
 *
 * 这些是**输入门槛**，不是新的平衡参数：走 / 跑 / 潜行三档速度仍是 250 / 380 / 130。
 */
export const STICK_DEADZONE = 0.12;
export const STICK_FINE_MAX = 0.35;
export const STICK_WALK_MAX = 0.75;

/**
 * 摇杆「跑步」阈值：幅度达到它（90%）就算跑。
 *
 * 触屏摇杆自身没有按键，幅度就是油门。A06 按用户最初规划从旧基线 0.88 调到 0.90：
 * 90% 以上才是跑步，75–90% 走加速段。留在纯函数里当唯一真值。
 */
export const RUN_STICK_THRESHOLD = 0.90;

/**
 * 出跑阈值（迟滞）：已经在跑时，幅度掉到 0.84 以下才退出跑步。
 *
 * 入跑 0.90 / 出跑 0.84 = 6 个百分点的回差，避免手指停在临界值上时
 * 「跑→走→跑」每帧抖（原规划要求「跑步切换加入迟滞」；具体回差按真机手感可调）。
 */
export const RUN_STICK_EXIT_THRESHOLD = 0.84;

/** 摇杆幅度分区（只看摇杆本身，键盘输入不进分区）。 */
export type StickZone = 'none' | 'dead' | 'fine' | 'walk' | 'accelerate' | 'run';

/** 小步挪动的最低速度倍率（相对 WALK_SPEED）：12% 刚出死区时约 50px/s。 */
const FINE_MIN_SCALE = 0.2;
/** 跑步速度相对走路的倍率；只用于把 75–90% 的加速段接到 380。 */
const RUN_SPEED_SCALE = RUN_SPEED / WALK_SPEED;

export interface KitchenMovement {
  /** 归一化后的移动方向；静止时是 `{x:0,y:0}`。 */
  readonly direction: MapPoint;
  /** 合成后是否有位移输入（方向对消也算不动）。 */
  readonly moving: boolean;
  /** 这一帧是否进入跑步暴露（潜行、静止、方向对消都不会跑）。 */
  readonly running: boolean;
  /** 这一帧相对 WALK_SPEED 的速度倍率（0 = 不动，1 = 正常走，1.52 = 跑）。 */
  readonly speedScale: number;
  /** 摇杆幅度所处区段；没推摇杆（纯键盘/静止）时为 `none`。 */
  readonly zone: StickZone;
  /** 传给下一帧的摇杆跑步锁存（迟滞用；松手/回到 0 自动清）。 */
  readonly stickRunning: boolean;
}

/**
 * 御膳房探索的移动输入合成（纯函数，无 Phaser）。
 *
 * 规则（2026-12-13 A02 + A06）：
 * - 键盘方向由 `WASD` / 方向键给出；`R` 是**修饰键**，只放大有效键盘方向，
 *   单按 `R` 不产生方向、也不会进入跑步。
 * - 摇杆按力度分区：死区不产生位移；12–35% 小步；35–75% 走；75–90% 加速；
 *   `>= RUN_STICK_THRESHOLD` 跑步。跑步进入/退出有迟滞（`stickRunning` 锁存）。
 * - 摇杆不受 `R` 影响；键盘方向也不吃摇杆的模拟量（键盘只有走 / 跑两档）。
 * - `Shift` 潜行优先：潜行中即使按住 `R`、摇杆推到底也只按潜行速度走，不算跑步暴露。
 * - 相反方向对消后 `moving === false`，也不能因为按着 `R` 就判跑步。
 */
export function kitchenMovement(
  keyX: number,
  keyY: number,
  runHeld: boolean,
  sneak: boolean,
  stick: MapPoint = { x: 0, y: 0 },
  stickRunning = false,
  sensitivity: ControlSettings['sensitivity'] = 'normal',
): KitchenMovement {
  const safeKeyX = Number.isFinite(keyX) ? keyX : 0;
  const safeKeyY = Number.isFinite(keyY) ? keyY : 0;
  const stickX = Number.isFinite(stick.x) ? stick.x : 0;
  const stickY = Number.isFinite(stick.y) ? stick.y : 0;
  const rawStick = Math.hypot(stickX, stickY);
  const stickActive = rawStick > STICK_DEADZONE;
  // 死区内的轻微偏移不参与方向合成，否则键盘直行会被手指抖动带偏。
  const analog = stickActive ? { x: stickX, y: stickY } : { x: 0, y: 0 };
  const direction = normalizeDirection(safeKeyX + analog.x, safeKeyY + analog.y);
  const moving = direction.x !== 0 || direction.y !== 0;

  const keyboardActive = safeKeyX !== 0 || safeKeyY !== 0;
  const keyboardRun = runHeld && keyboardActive;
  const runThreshold = stickRunning ? RUN_STICK_EXIT_THRESHOLD : RUN_STICK_THRESHOLD;
  const strength = stickResponse(rawStick, sensitivity);
  const nextStickRunning = strength >= runThreshold;
  const running = moving && !sneak && (keyboardRun || nextStickRunning);

  const speedScale = keyboardActive
    ? keyboardRun || nextStickRunning
      ? RUN_SPEED_SCALE
      : 1
    : stickSpeedScale(strength, nextStickRunning);

  return {
    direction,
    moving,
    running,
    speedScale,
    zone: stickZone(strength, nextStickRunning),
    stickRunning: nextStickRunning,
  };
}

/** 以物理死区和满杆为固定端点，单调改变中段的有效力度。 */
export function stickResponse(raw: number, sensitivity: ControlSettings['sensitivity']): number {
  if (raw <= STICK_DEADZONE || raw >= 1 || sensitivity === 'normal') return raw;
  const t = (raw - STICK_DEADZONE) / (1 - STICK_DEADZONE);
  return raw + (sensitivity === 'low' ? -0.65 : 0.65) * t * (1 - raw);
}

/** 摇杆幅度 → 相对 WALK_SPEED 的速度倍率。 */
function stickSpeedScale(magnitude: number, stickRunning: boolean): number {
  if (magnitude <= STICK_DEADZONE) return 0;
  // 已经锁存在跑步：出跑前维持跑步速度（与 running 的迟滞同一口径）。
  if (stickRunning) return RUN_SPEED_SCALE;
  if (magnitude < STICK_FINE_MAX) {
    return lerp(FINE_MIN_SCALE, 1, inverseLerp(magnitude, STICK_DEADZONE, STICK_FINE_MAX));
  }
  if (magnitude < STICK_WALK_MAX) return 1;
  if (magnitude < RUN_STICK_THRESHOLD) {
    return lerp(1, RUN_SPEED_SCALE, inverseLerp(magnitude, STICK_WALK_MAX, RUN_STICK_THRESHOLD));
  }
  return RUN_SPEED_SCALE;
}

/** 摇杆幅度分区；已锁存跑步时按跑步呈现（与迟滞口径一致）。 */
function stickZone(magnitude: number, stickRunning: boolean): StickZone {
  if (magnitude <= 0) return 'none';
  if (magnitude <= STICK_DEADZONE) return 'dead';
  if (stickRunning) return 'run';
  if (magnitude < STICK_FINE_MAX) return 'fine';
  if (magnitude < STICK_WALK_MAX) return 'walk';
  if (magnitude < RUN_STICK_THRESHOLD) return 'accelerate';
  return 'run';
}

function inverseLerp(value: number, from: number, to: number): number {
  if (to <= from) return 0;
  return Math.min(1, Math.max(0, (value - from) / (to - from)));
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}
