import { isTouchUi } from '../app/input-mode';

/**
 * 交互提示文字：桌面带 `[E]` 键位，手机只显示动作名。
 *
 * 手机端没有实体键，`[E]` 只会让玩家去找一个不存在的按钮。
 */
export function formatInteractHint(label: string, touch = false): string {
  return touch ? label : `[E] ${label}`;
}

export function interactHint(label: string): string {
  return formatInteractHint(label, isTouchUi());
}
