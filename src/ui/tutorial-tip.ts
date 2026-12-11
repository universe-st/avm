import type { ModalCloseReason, ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { Button, Column, Divider, Panel, Row, Text } from '@phaser-mvvm/widgets/compose';
import { audioDirector } from '../audio/audio-director';
import { hasSeenTutorial, markTutorialSeen } from '../app/settings';
import { AVM_THEME } from '../theme/theme';
import {
  closeShowingTutorial,
  EMPTY_TUTORIAL_QUEUE,
  enqueueTutorial,
  tutorialTip,
  type TutorialId,
  type TutorialQueueState,
} from '../story/tutorials';
import { MODAL_NO_AUTOFOCUS } from './modal-guard';

/**
 * 统一的新手指引卡片（Compose 模态，2026-12-11 邮件 uid=255 第 4 + 7 条）。
 *
 * 用户原话（第 7 条）：「新增场景界面都要注意美化和动态效果。」
 *
 * 五条实现约定（和 `quest-panel.ts` 同一套，场景里不再各写一张卡）：
 * - **文案只从 `src/story/tutorials.ts` 来**：这里只排版，id 是唯一入参。
 * - **入场动效交给框架**：`mvvm.modal.open()` 自带 fade + scale（遮罩与卡片一起淡入、只有卡片缩放），
 *   时长取主题 `motion.enter`，`prefers-reduced-motion` 下自动压成 0ms。
 *   **不写 tween**：手写一份就会绕过 reduced-motion，还会和框架的关闭动画抢同一批属性。
 * - **颜色只取主题**：金色标题与分隔线取 `AVM_THEME.colors.primary` / `focusRing`；
 *   正文点号取 `primaryHover`。「追踪中」那种天蓝是任务语义色，这里不用。
 * - **关闭只有一条路**：`dismissible: false` + 底部「知道了」。教程是"读一下"的卡，
 *   点遮罩关掉会让玩家以为漏了什么；Esc 同理（模态自己吞掉）。
 * - **不引图片**：全部是 Compose 的形状/文字，零美术资源（框架的 ProceduralSkin 也是）。
 */
export interface TutorialTipOptions {
  readonly id: TutorialId;
  /** 关闭回调（按钮或场景销毁）。场景用它清句柄、恢复控制。 */
  readonly onClose?: () => void;
}

const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

/** 金色分隔线：与任务面板/结束卡同一档主题金。 */
const GOLD_LINE = AVM_THEME.colors.primary;
/** 每条正文前面的小圆点（金色亮档，暗底上够亮又不刺眼）。 */
const BULLET_COLOR = css(AVM_THEME.colors.primaryHover);

/**
 * 打开一张教程卡。
 *
 * 卡片 620 宽（与任务面板/开场卡同宽）：390×844 实机上约 335 CSS px，
 * 正文 `md` 一行约 20 个汉字，每条最多 2 行 → 不会顶出屏幕（正文上限由 `tutorials.ts` 守着）。
 */
export function openTutorialTip(mvvm: MVVMPlugin, options: TutorialTipOptions): ModalHandle {
  const tip = tutorialTip(options.id);
  let modal: ModalHandle | null = null;

  const handle = mvvm.modal.open(
    () => {
      Panel(
        {
          width: 620,
          padding: 26,
          gap: 14,
          variant: 'surface',
          name: 'tutorial-tip',
        },
        () => {
          Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
            Text('新手指引', { size: 'lg', tone: 'primary' });
            Text(tip.title, { size: 'xs', tone: 'muted', maxLines: 1, ellipsis: true });
          });
          Divider({ color: GOLD_LINE, thickness: 2, name: 'tutorial-tip-rule' });
          Column({ width: 'fill', gap: 10, alignItems: 'stretch' }, () => {
            for (const line of tip.lines) {
              Row({ width: 'fill', gap: 10, alignItems: 'start' }, () => {
                // 小金点：纯文字标记（框架的主题里没有圆形 shape，`Rect` 是方块）。
                Text('●', { size: 'xs', style: { color: BULLET_COLOR } });
                Text(line, { size: 'md', wrap: true, maxLines: 2 });
              });
            }
          });
          Row({ width: 'fill', justifyContent: 'end', alignItems: 'center' }, () => {
            Button('知道了', {
              variant: 'primary',
              size: 'md',
              width: 168,
              name: 'tutorial-dismiss',
              onClick: () => {
                audioDirector.playClick();
                modal?.close();
              },
            });
          });
        },
      );
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      dismissible: false,
      scrim: 0.5,
      name: 'tutorial-tip',
      onClose: (_reason: ModalCloseReason) => {
        // 任何路径（按钮 / 场景销毁）都会回到这里：场景据此清句柄、恢复控制。
        options.onClose?.();
      },
    },
  );

  // 御膳房相机跟随玩家滚动、战斗相机固定；弹窗必须钉在屏幕上（story-choice / quest-panel 同款坑）。
  handle.widget.setScrollFactor(0);
  modal = handle;
  return handle;
}

/** 队列驱动的呈现器：一次只显示一条，两条同时满足时串行。 */
export interface TutorialPresenterOptions {
  /** 预览模式：只写内存的"已读"，不碰 localStorage（硬规则 14）。 */
  readonly preview?: boolean;
  /** 每张卡关闭时回调（参数是刚关掉的那条）。 */
  readonly onClosed?: (id: TutorialId) => void;
  /** 队列排空时回调一次（战斗用它接回"第一回合"）。 */
  readonly onEmpty?: () => void;
}

/**
 * 把 `TutorialQueueState` 接到真实模态上。
 *
 * 三个场景（寝室 / 御膳房 / 战斗）各持有一个实例：`enqueue(id)` 之后由这里决定
 * "现在开、排队等、还是根本不开（看过）"。**场景不要自己判断已读**——那会把
 * 「一次一条」「看过不弹」拆成三份各不相同的 if。
 */
export class TutorialPresenter {
  private state: TutorialQueueState = EMPTY_TUTORIAL_QUEUE;
  private modal: ModalHandle | null = null;
  private destroyed = false;

  constructor(
    private readonly mvvm: MVVMPlugin,
    private readonly options: TutorialPresenterOptions = {},
  ) {}

  /** 界面上有没有教程卡（场景用它冻结世界 / 关摇杆 / 挡键位）。 */
  get open(): boolean {
    return this.modal?.open === true;
  }

  /** 正在显示/马上要显示的 id；`null` = 队列空了。 */
  get currentId(): TutorialId | null {
    return this.state.showing;
  }

  /** 队列长度（含正在显示的）；验收脚本用它断言"没有重复排队"。 */
  get queueLength(): number {
    return this.state.pending.length + (this.state.showing === null ? 0 : 1);
  }

  /**
   * 请求显示一条教程。
   *
   * 已看过 / 已在队列里都是空操作；没有卡片在显示时会同步打开，所以调用方
   * 在同一个 tick 里接着读 `open` 就是对的。
   */
  enqueue(id: TutorialId): void {
    if (this.destroyed) return;
    const next = enqueueTutorial(this.state, id, (candidate) => hasSeenTutorial(candidate));
    if (next === this.state) return;
    this.state = next;
    this.pump();
  }

  /** 主动关掉正在显示的那条（例如玩家在教程里按了某个全局返回键）。 */
  close(reason: ModalCloseReason = 'api'): void {
    this.modal?.close(reason);
  }

  /** 场景 SHUTDOWN：拆掉模态并把队列清空（场景实例会复用）。 */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.state = EMPTY_TUTORIAL_QUEUE;
    const modal = this.modal;
    this.modal = null;
    modal?.close('scene');
  }

  private pump(): void {
    if (this.destroyed || this.modal !== null) return;
    const id = this.state.showing;
    if (id === null) {
      this.options.onEmpty?.();
      return;
    }
    // 打开的同一拍就记"看过"：玩家立刻关掉/切场景也算看过，不会下次再挡一次。
    markTutorialSeen(id, { preview: this.options.preview === true });
    this.modal = openTutorialTip(this.mvvm, {
      id,
      onClose: () => this.handleClosed(id),
    });
  }

  private handleClosed(id: TutorialId): void {
    this.modal = null;
    this.options.onClosed?.(id);
    if (this.destroyed) return;
    this.state = closeShowingTutorial(this.state);
    this.pump();
  }
}