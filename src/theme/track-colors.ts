/**
 * 「追踪」语义色：天蓝。
 *
 * 同一件事有两个呈现：屏幕边界上的荧光三角箭头（Phaser 屏幕层，`src/ui/quest-marker.ts`）与
 * 任务面板里「追踪中」的按钮发光 / 行标记（Compose UI，`src/ui/quest-panel.ts`）。
 * 一个画在画布上、一个画在 UI 树上，没法共用主题令牌对象，就共用这份常量——
 * 手抄两遍迟早会分叉成两种蓝（2026-12-11 邮件 uid=255 第 3 条）。
 *
 * 色值沿用 2026-12-10 用户拍板的指引盘天蓝（「圈要变成天蓝色并且带发光效果且闪烁」）；
 * 2026-12-12 邮件 256 把脚下圆盘换成「屏内黄星 / 屏外蓝箭头」之后，天蓝只留给
 * **出屏的边界箭头**与面板里的「追踪中」，色值不变。
 */

/** 主色：圆环 / 指向三角 / 追踪按钮的发光。 */
export const TRACK_SKY = 0x6fd6ff;

/** 亮色：三角填充、面板里的「追踪中」文字（暗底上更醒目）。 */
export const TRACK_SKY_LIGHT = 0xd9f6ff;

/** 深色：盘面垫底（浅色地砖/干草上，细线也能读出来）。 */
export const TRACK_SKY_DEEP = 0x2b8ec4;

/** 同一个天蓝给 Compose 的 CSS 色串用（`Text({ style: { color } })` 只收字符串）。 */
export function trackSkyCss(color: number = TRACK_SKY): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}