import { isTouchUi } from '../app/input-mode';

/**
 * 交互提示文字：桌面带 `[键位]`，手机只显示动作名。
 *
 * 手机端没有实体键，`[E]`/`[K]` 只会让玩家去找一个不存在的按钮。
 * 偷袭用 K、交互用 E，潜行用 Shift；键位由调用方传入，别在场景里再手写一份 `[K] ...`。
 */
export function formatKeyHint(label: string, key: string, touch = false): string {
  return touch ? label : `[${key}] ${label}`;
}

export function formatInteractHint(label: string, touch = false): string {
  return formatKeyHint(label, 'E', touch);
}

export function interactHint(label: string, key = 'E'): string {
  return formatKeyHint(label, key, isTouchUi());
}
