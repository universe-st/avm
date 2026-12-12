import type { ModalOptions } from '@phaser-mvvm/phaser';
import { resolveReducedMotion } from '../app/settings';

/**
 * 剧情卡 / 结算卡 / 暂停确认这类「弹出即等玩家选」的弹窗统一选项：**不要自动聚焦第一个按钮**。
 *
 * 起因（2026-10-31 御膳房实测）：Compose 的键盘导航把 `Space` / `Enter` 映射成 `activate`
 * （`vendor/phaser-mvvm/packages/phaser/src/nav.ts` 的 `keyboardActionOf`）。而玩家推进对话用的
 * 正是 Space——`finishDialogue()` 在同一个 keydown 里弹出结束卡，UI 场景的键盘源随后把这一次
 * Space 交给刚被 `focusFirst` 聚焦的「重开本节」，于是结束卡一出现就被点掉、本节直接重开。
 * 失败卡的「再进去」、退出确认的「返回标题」是同一个雷。
 *
 * 关掉 `autoFocus` 之后：弹窗里没有任何控件持有焦点，`activate` 直接返回 false；指针点击照常，
 * 键盘也能用 Tab 主动进入弹窗再操作。`dismissible` 的关闭逻辑不受影响。
 */
export const MODAL_NO_AUTOFOCUS: Pick<ModalOptions, 'autoFocus'> = { autoFocus: false };

/**
 * 模态转场的 reduced 闸：游戏内「动效：减弱」也管得到入场 / 退场。
 *
 * vendor 的模态转场只读**系统** `prefers-reduced-motion`（`plugin.transitionFor()`），
 * 设置里选了「减弱」而系统没选时，卡片照样会 fade + scale 弹出来。
 * 所以每个 `mvvm.modal.open()` 都套这一句：
 *
 * ```ts
 * mvvm.modal.open(content, { ...MODAL_NO_AUTOFOCUS, transition: modalTransition(), … });
 * ```
 *
 * 返回 `false` = 原地出现 / 消失（框架语义），返回 `undefined` = 走插件默认策略（系统 reduced 时
 * 框架自己会压成 0ms）。**入场转场只交给 `mvvm.modal.open()`，不要手写 tween**——
 * 手写一份就绕过了这道闸，还会和框架的关闭动画抢同一批属性。
 *
 * 已经在自己文件里传了显式转场规格的模态（结算卡的 `enter/exit`）照旧，
 * 只把它们的 `reduced ? false : {…}` 换成 `modalTransition() ? false : {…}` 即可。
 */
export function modalTransition(): false | undefined {
  return resolveReducedMotion() ? false : undefined;
}
