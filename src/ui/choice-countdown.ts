/**
 * 限时选项窗（御膳房「搭话应答」/「看，飞机！」）的倒计时换算。
 *
 * 这里**不持有计时器**：剩余毫秒的唯一真值是调用方那个真正触发超时的 `TimerEvent`
 * （`getRemaining()`）。本模块只把那个读数钳进 `0..总时长`、换算进度条比例、
 * 格式化成「2.4 秒」——显示与实际超时必须同源，不能在这里另起一条
 * `windowMs - elapsed` 的平行计时线（两条线一旦有半帧偏差，就会出现
 * 「进度条见底但还没超时」或「已经超时进度条还差一截」）。
 *
 * 纯函数、无 Phaser：`test/ch01-choice-countdown.test.ts` 直接对比例 / 边界 / 文案逐条断言。
 */

/** 低于总时长的这个比例时，剩余时间转警示色（不闪烁：静态变色，reduced-motion 无需降级）。 */
export const CHOICE_COUNTDOWN_WARN_RATIO = 0.3;

/** 总时长的合法值：非有限数或 ≤0 时按 1ms 处理，避免除零。 */
function safeTotal(totalMs: number): number {
  return Number.isFinite(totalMs) && totalMs > 0 ? totalMs : 1;
}

/**
 * 把剩余毫秒钳进 `0..totalMs`。
 *
 * `NaN` / `-Infinity` 落 0；超过总时长（时钟抖动、`getRemaining()` 在创建那一帧
 * 偶尔读回整个 delay）落满格。`totalMs` 非法时按 1ms 处理（进度条只可能是空或满，
 * 不会炸出 `NaN` 宽度）。
 */
export function clampChoiceRemaining(remainingMs: number, totalMs: number): number {
  const total = safeTotal(totalMs);
  if (!Number.isFinite(remainingMs)) return 0;
  return Math.min(total, Math.max(0, remainingMs));
}

/** 进度条比例（0..1）：满格 = 满时限，见底 = 到点。 */
export function choiceCountdownRatio(remainingMs: number, totalMs: number): number {
  return clampChoiceRemaining(remainingMs, totalMs) / safeTotal(totalMs);
}

/**
 * 剩余时间文案：「2.5 秒」/「0.4 秒」。
 *
 * 用 `ceil` 取到 0.1 秒：还剩 40ms 时显示「0.1 秒」而不是「0.0 秒」——
 * 显示 0.0 却还没触发超时会让玩家以为卡住了。真正到点（0）才是「0.0 秒」。
 */
export function choiceCountdownText(remainingMs: number, totalMs: number): string {
  const clamped = clampChoiceRemaining(remainingMs, totalMs);
  return `${(Math.ceil(clamped / 100) / 10).toFixed(1)} 秒`;
}

/**
 * 剩余时间的文字色档位：`danger` = 进入最后一段（≤ 警示阈值），其余 `default`。
 *
 * 只改颜色、不闪烁 / 不缩放，所以 `prefers-reduced-motion` 下不需要任何额外分支。
 * 缺省阈值 = 总时长 × `CHOICE_COUNTDOWN_WARN_RATIO`。
 */
export function choiceCountdownTone(
  remainingMs: number,
  totalMs: number,
  warnAtMs?: number,
): 'default' | 'danger' {
  const total = safeTotal(totalMs);
  const warn =
    warnAtMs !== undefined && Number.isFinite(warnAtMs)
      ? Math.max(0, warnAtMs)
      : total * CHOICE_COUNTDOWN_WARN_RATIO;
  return clampChoiceRemaining(remainingMs, total) <= warn ? 'danger' : 'default';
}