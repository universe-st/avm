import type { Button as ButtonWidget } from '@phaser-mvvm/widgets';
import { bindValue } from '@phaser-mvvm/phaser';
import { AVM_THEME } from '../theme/theme';
import { cssColor } from '../theme/avm-tokens';

/**
 * 探索底栏操作键的禁用态可读性约定（2026-12-24 美术精修）。
 *
 * 框架 `Button` 的 disabled 态把文字固定成 `textDisabled`（#5b564c），落在 `surfaceAlt`（#171b27）
 * 上对比度只有 2.36:1（WCAG AA 正文要 4.5:1）；在 360/390 的探索截图里「攻击 / 交互」两个键名几乎
 * 读不出来，玩家看不出这块暗板是什么操作。底栏操作键即使不可按，「这里是什么键」也必须读得清：
 * 保留 `surfaceAlt` 底与暗边框来维持「不可按」的语义，只把文字与图标从 `textDisabled` 提到 `textMuted`
 * （对 `surfaceAlt` 5.7:1）。
 */
export const ACTION_KEY_DISABLED_COLOR = AVM_THEME.colors.textMuted;

/**
 * 把禁用态文字色从框架的 `textDisabled` 提到可读的 `textMuted`。
 *
 * 必须挂在 `iconButton` / `Button` **之后**：compose 的 `disabled` 绑定先执行（`setDisabled()` →
 * 框架按 `disabled` 状态把文字重置为 `textDisabled`），这里后执行，所以禁用时覆盖文案颜色；
 * 启用时什么也不做，把颜色交还主题或 `labelColor` 绑定（它们也在本回调之前执行完毕）。
 * 只改 `label` 的颜色，不碰字号 / 文本 / 粗体与按钮基底，因此不改变布局与点击热区。
 */
export function keepDisabledActionReadable(
  button: ButtonWidget,
  enabled: () => boolean,
): void {
  bindValue(button, enabled, (on) => {
    if (on) return;
    button.label.setColor(cssColor(ACTION_KEY_DISABLED_COLOR));
  });
}
