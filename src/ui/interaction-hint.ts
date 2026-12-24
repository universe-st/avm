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

/**
 * 退出 / 离开当前区域的交互动作名（与桌面 `[E] ` 前缀剥离后比较）。
 *
 * 「返回御膳房」「离开」是从当前探索区退出的动作，不是关卡主推进目标；慈宁宫出生点就在南门洞
 * 1.5 格内，右下交互键常驻这两种文案时会一直顶着鎏金 primary 实心块，比潜行 / 攻击更抢眼。
 */
const EXIT_INTERACTION_LABELS: ReadonlySet<string> = new Set(['返回御膳房', '离开']);

/**
 * 交互键的强调档位：普通场景交互（开宝箱 / 机关 / 传膳门等）保持鎏金 `primary`；
 * 退出 / 返回类交互降到 `secondary`，与潜行 / 攻击并列，不再冒充主操作。
 *
 * 入参是 `interactHint()` 拼好的按钮文案（桌面 `[E] 返回御膳房`、触屏 `返回御膳房`）：
 * 先剥掉键位前缀再比较，两端得到同一个结论。
 */
export function interactActionVariant(label: string): 'primary' | 'secondary' {
  const action = label.replace(/^\[[^\]]+\]\s*/, '').trim();
  return EXIT_INTERACTION_LABELS.has(action) ? 'secondary' : 'primary';
}
