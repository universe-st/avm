/**
 * 场景级键盘推进（Space/Enter）的唯一路由点，与 `ui-pointer-guard.ts` 对应。
 *
 * 为什么需要它：Phaser 先发按键专属事件（`keydown-SPACE` / `keydown-ENTER`，场景的推进
 * handler 挂在这里），再发通用 `keydown`（phaser-mvvm 的 `KeyboardNavSource` 挂在这里，
 * 聚焦控件时按 Space/Enter 会激活控件）。两边都处理同一个原生事件，若场景 handler 不区分
 * 「这次按键属于谁」，Tab 聚焦「自动 / 快进 / 跳过」后按 Space 会先推进剧情、再激活按钮。
 *
 * 路由规则：
 * - 事件已被场景消费（带 `UI_KEY_CONSUMED`）→ 不再推进，也不再交给 MVVM；
 * - 有 MVVM 模态 → 场景不推进、不消费，交给 MVVM 激活模态里的焦点控件；
 * - 有 MVVM 焦点控件 → 场景不推进、不消费，交给 MVVM 激活焦点控件（只执行按钮动作一次）；
 * - 场景自身处于过场/表演/本地守卫 → 不推进、不消费；
 * - 以上都没有 → 场景消费这次按键：打上消费标志、调用 `advance()`。
 */

/**
 * 跨边界「本次按键已消费」标志。
 *
 * 用 `Symbol.for()` 让 app 侧 helper 与 vendor 的 `MVVMPlugin` 不需要互相 import 也能看见
 * 同一个事件上的标记。不能用 `defaultPrevented`：场景把按键让给焦点控件或模态时也会
 * `preventDefault()` 阻止页面滚动，它无法区分「场景已推进」与「场景只是让路」。
 */
export const UI_KEY_CONSUMED = Symbol.for('avm.uiKeyConsumed');

interface ConsumedKeyEvent extends KeyboardEvent {
  [UI_KEY_CONSUMED]?: boolean;
}

/** 路由只依赖 MVVM 的两个只读探针，测试可以用 fake 对象。 */
export interface UiKeyGuardHost {
  readonly modal?: { readonly top?: unknown | null } | null;
  readonly focus?: { readonly focusedWidget?: unknown | null } | null;
}

export type UiKeyRoute = 'advance' | 'focused-widget' | 'modal' | 'blocked' | 'consumed';

export interface UiKeyRouteOptions {
  /** 场景自身的额外停推门（过场、表演、本地守卫）；返回 true 时既不推进也不消费。 */
  readonly blocked?: () => boolean;
}

/** 原生按键事件是否已经被场景推进 handler 消费。 */
export function isUiKeyConsumed(event: KeyboardEvent): boolean {
  return (event as ConsumedKeyEvent)[UI_KEY_CONSUMED] === true;
}

/** 给原生按键事件打上场景消费标志（vendor 的通用 `keydown` 路由会跳过它）。 */
export function markUiKeyConsumed(event: KeyboardEvent): void {
  (event as ConsumedKeyEvent)[UI_KEY_CONSUMED] = true;
}

/**
 * 决定一次 Space/Enter 推进按键的归属。
 *
 * 返回 `'advance'` 表示场景已推进并消费了该事件；其余返回值表示场景没有动作：
 * `'focused-widget'` / `'modal'` 让 MVVM 接手，`'blocked'` 是场景自身守卫，`'consumed'`
 * 是同一事件再次到达（防止重复推进）。
 */
export function routeUiAdvanceKey(
  host: UiKeyGuardHost | null | undefined,
  event: KeyboardEvent,
  advance: () => void,
  options: UiKeyRouteOptions = {},
): UiKeyRoute {
  if (isUiKeyConsumed(event)) return 'consumed';
  // 和原来的场景 handler 一致：即使把按键让给 MVVM，也阻止 Space 滚动页面。
  event.preventDefault();
  if (host?.modal?.top != null) return 'modal';
  if (host?.focus?.focusedWidget != null) return 'focused-widget';
  if (options.blocked?.() === true) return 'blocked';
  markUiKeyConsumed(event);
  advance();
  return 'advance';
}
