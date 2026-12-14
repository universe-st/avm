import { isTouchUi } from '../app/input-mode';
import { getViewportPlan, type ViewportPlan } from '../app/viewport';

/** Compose、Phaser 命中和场景守卫都使用布局矩形。按 FIT 后的 CSS 比例换算，不乘 DPR。 */
export function touchLayout(plan: ViewportPlan) {
  const scale = Math.min(plan.cssWidth / plan.designWidth, plan.cssHeight / plan.designHeight);
  // 为 FIT 的小数像素舍入留余量。极小窗口也不能挤掉同排其它控件。
  const units = (css: number) => Math.ceil(css / Math.max(0.48, scale));
  return { min: units(44.1), action: units(46), gap: units(7) };
}

/** 与启动时的设计框同生命周期；桌面沿用原布局。 */
export const TOUCH = isTouchUi() ? touchLayout(getViewportPlan()) : null;
