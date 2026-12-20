/**
 * 底部「潜行」键的显隐与文案（御膳房 / 慈宁宫共用，唯一真值）。
 *
 * 潜行只能在墙边开始：**不可用时整键不显示**，不留一个「潜行·贴墙」的死键
 * （2026-12-20 用户要求：「潜行不可用时，按钮应该不显示。」）。
 * 潜行中则始终显示，玩家可以用同一键起身。
 *
 * 场景只负责把 `sneakOn` / `sneakReady` 的 ref 写对：
 * - `sneakOn`：当前是否正在潜行；
 * - `sneakReady`：此刻（可操作时）能不能开始潜行，即 `canStartSneak()` 为真。
 */
export function sneakActionVisible(sneakOn: boolean, sneakReady: boolean): boolean {
  return sneakOn || sneakReady;
}

/** 只有可见的两种状态：潜行中显示「开」；墙边可潜行时只写动作名。 */
export function sneakActionLabel(sneakOn: boolean): string {
  return sneakOn ? '潜行·开' : '潜行';
}
