import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { TOUCH } from '../theme/touch-layout';
import { Button, Column, Divider, Panel, Row, Text } from '@phaser-mvvm/widgets/compose';
import { audioDirector } from '../audio/audio-director';
import { progressBar } from './card-kit';
import {
  choiceCountdownRatio,
  choiceCountdownText,
  choiceCountdownTone,
} from './choice-countdown';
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

/**
 * 限时选项的倒计时读数（A04）。
 *
 * 只有**真正带时限**的选项才传这一项（御膳房第四幕的 2.5 秒应答、第五幕的 5/3 秒「看，飞机！」）；
 * 普通分支（寝室 prep 四选项、提问菜单）不传，选项层就**一个计时节点都不建**。
 */
export interface StoryChoiceTimeLimit {
  /** 时限总长（毫秒）：进度条满格 = 这个值，必须与真正起超时的那一次计时用同一个常量/入参。 */
  readonly totalMs: number;
  /**
   * 剩余毫秒的**唯一真值**。
   *
   * 调用方必须读那个真正触发超时的计时器（Phaser `TimerEvent.getRemaining()`），
   * 写进 `ref` 后由这里读取——不要传 `windowMs - 已过毫秒` 的平行算法：
   * 显示和超时判定一旦不共用一个读数，就会出现半帧级的不一致。
   * 传 `ref`（或读 `ref` 的 getter）时进度条与文字会自动跟着刷新。
   */
  readonly remainingMs: () => number;
  /** 倒计时左侧的小字；缺省「限时应答」。 */
  readonly label?: string;
  /** 警示色阈值（毫秒）；缺省 = `totalMs × CHOICE_COUNTDOWN_WARN_RATIO`。 */
  readonly warnAtMs?: number;
}

export interface StoryChoiceOptions {
  /** 面板标题（例如「提问」）。 */
  readonly title: string;
  /** 标题下的一行小字；省略时不画。 */
  readonly hint?: string;
  readonly items: readonly StoryChoiceItem[];
  readonly onPick: (id: string) => void;
  /**
   * 限时选项的倒计时显示（A04）；普通无时限选项**不要传**。
   *
   * 显示值来自调用方传入的 `remainingMs()`，与真正触发超时的计时器同源；
   * 选项层自己不建计时器（`test/beautify-wp5-menus.test.ts` 也断了这条）。
   */
  readonly timeLimit?: StoryChoiceTimeLimit;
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
  // 退场动画期间旧按钮仍留在交互树里：双击/连续触发只认第一次选择。
  let picked = false;
  const pick = (id: string): void => {
    if (picked) return;
    picked = true;
    audioDirector.playClick();
    modal?.close();
    options.onPick(id);
  };
  const timeLimit = options.timeLimit;

  modal = mvvm.modal.open(
    () => {
      Panel({ width: 600, padding: 26, gap: 14, variant: 'surface' }, () => {
        Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
          Text(options.title, { size: 'lg' });
          if (options.items.length > 1) {
            Text(`${options.items.length} 项`, { size: 'xs', tone: 'muted' });
          }
        });
        // 限时选项（A04）：标题下方一条「剩余 2.4 秒」+ 进度条。普通选项不传 `timeLimit`，
        // 这里整块不建节点——没有时限就不该出现任何计时元素。
        if (timeLimit) {
          const remaining = (): number => timeLimit.remainingMs();
          const total = timeLimit.totalMs;
          Column({ width: 'fill', gap: 6 }, () => {
            Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
              Text(timeLimit.label ?? '限时应答', { size: 'xs', tone: 'muted' });
              const value = Text(() => choiceCountdownText(remaining(), total), {
                size: 'sm',
                tone: () => choiceCountdownTone(remaining(), total, timeLimit.warnAtMs),
              });
              // 验收脚本按名字取这个节点（`value` 每秒都在变，截图之外还要能断言读数）。
              value.name = 'choice-countdown-value';
            });
            const bar = progressBar(() => choiceCountdownRatio(remaining(), total), { height: 10 });
            // 填充块的比例就是 `scaleX`：验收脚本读它，不必靠截图量像素。
            bar.fill.name = 'choice-countdown-fill';
            bar.track.name = 'choice-countdown-track';
          });
        }
        Divider({});
        Column({ width: 'fill', gap: TOUCH?.gap ?? 10, alignItems: 'stretch' }, () => {
          for (const item of options.items) {
            Button(item.label, {
              variant: 'secondary',
              size: 'md',
              // 按钮不自动折行；仅剧本明确分行时给每行留足字高，短选项沿用主题。
              ...(item.label.includes('\n') ? { height: 32 + item.label.split('\n').length * 44 } : {}),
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
