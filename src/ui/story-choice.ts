import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { Button, Column, Divider, Panel, Row, Text } from '@phaser-mvvm/widgets/compose';
import { audioDirector } from '../audio/audio-director';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';

/**
 * 剧情选项菜单（Compose 模态）。
 *
 * 这是「最小可用」的一套选项 UI，供`InquiryScript`（见 `src/story/inquiry.ts`）与以后
 * 的其它分支对话复用：
 * - 只负责画按钮并回调 `onPick`，不保存状态（问没问过由调用方的纯模型决定）；
 * - **不可关闭**：分支必须选一个（返回键/点遮罩都吞掉，不允许把剧情停在半空）；
 * - 遮罩压得很淡（0.22），底下的角色与场景还看得见——这是「选项」，不是「系统弹窗」；
 * - 按钮只写文案本身，**不编号**（用户 2026-11-21：「选项对话框每个选项前面不用加编号」）；
 *   问过的一项由调用方从 `items` 里去掉，剩下的也不重新编号。
 */
export interface StoryChoiceItem {
  /** 回传给 `onPick` 的稳定 id；收尾项用 `'closing'`。 */
  readonly id: string;
  readonly label: string;
}

export interface StoryChoiceOptions {
  /** 面板标题（例如「提问」）。 */
  readonly title: string;
  /** 标题下的一行小字；省略时不画。 */
  readonly hint?: string;
  readonly items: readonly StoryChoiceItem[];
  readonly onPick: (id: string) => void;
  /**
   * 第一项是否自动拿到键盘焦点（缺省 `true`）。
   *
   * - `true`（缺省）：Enter / Space 一键选第一项。御膳房的**限时应答**（2.5 秒窗口）与「看，飞机」
   *   靠它一键应声——窗口里再让玩家先按 Tab 找焦点，超时就白涨一次疑心。
   * - `false`：套 `MODAL_NO_AUTOFOCUS`。寝室 prep 四选项 / 提问菜单用它：玩家推进对话的那一下
   *   Enter 不会被交给刚聚焦的按钮（规则 38 的另一条路）；按 Tab / 方向键进弹窗后照常能选。
   *
   * 2026-12-12：WP5 一度给所有选项层都套了「不自动聚焦」，回归实测御膳房应答变成
   * 「按 Enter 没反应、2.5 秒后超时」（`.evidence/beautify/regress/kitchen-acts.log`），
   * 于是改成按调用点分流。
   */
  readonly autoFocus?: boolean;
}

export function openStoryChoice(mvvm: MVVMPlugin, options: StoryChoiceOptions): ModalHandle {
  let modal: ModalHandle | null = null;
  const pick = (id: string): void => {
    audioDirector.playClick();
    modal?.close();
    options.onPick(id);
  };

  modal = mvvm.modal.open(
    () => {
      Panel({ width: 600, padding: 26, gap: 14, variant: 'surface' }, () => {
        Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
          Text(options.title, { size: 'lg' });
          if (options.items.length > 1) {
            Text(`${options.items.length} 项`, { size: 'xs', tone: 'muted' });
          }
        });
        Divider({});
        Column({ width: 'fill', gap: 10, alignItems: 'stretch' }, () => {
          for (const item of options.items) {
            Button(item.label, {
              variant: 'secondary',
              size: 'md',
              onClick: () => pick(item.id),
            });
          }
        });
        if (options.hint) {
          Text(options.hint, { size: 'xs', tone: 'muted' });
        }
      });
    },
    {
      // 「不自动聚焦」按调用点分流（见 `StoryChoiceOptions.autoFocus`）：
      // 寝室 prep / 提问菜单传 `autoFocus: false`；御膳房限时应答走缺省（一键应声）。
      ...(options.autoFocus === false ? MODAL_NO_AUTOFOCUS : {}),
      transition: modalTransition(),
      dismissible: false,
      scrim: 0.22,
      name: 'story-choice',
    },
  );
  // 剧情选项在**会滚动的场景**里也必须钉在屏幕上：御膳房相机跟随玩家，
  // 漏掉这一行，弹窗会按世界坐标被滚到画面外（2026-12-05 实测：选项「打开了但不显示」，
  // `modal.open === true` 却看不见；寝室相机固定，所以一直没暴露）。
  modal.widget.setScrollFactor(0);
  return modal;
}
