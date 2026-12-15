import type { ModalCloseReason, ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { currentUiScene } from '@phaser-mvvm/phaser';
import { Button, Column, Image, Panel, Row, Text } from '@phaser-mvvm/widgets/compose';
import { audioDirector } from '../audio/audio-director';
import { isTouchUi } from '../app/input-mode';
import { settings, controlSettings, hasSeenTutorial, markTutorialSeen } from '../app/settings';
import { UI_ICON_KEYS } from '../assets/keys';
import { AVM_THEME } from '../theme/theme';
import {
  closeShowingTutorial,
  EMPTY_TUTORIAL_QUEUE,
  enqueueTutorial,
  tutorialTip,
  type TutorialId,
  type TutorialQueueState,
} from '../story/tutorials';
import { cardHeader } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';

/**
 * 统一的新手指引卡片（Compose 模态，2026-12-11 邮件 uid=255 第 4 + 7 条）。
 *
 * 用户原话（第 7 条）：「新增场景界面都要注意美化和动态效果。」
 *
 * 五条实现约定（和 `quest-panel.ts` 同一套，场景里不再各写一张卡）：
 * - **文案只从 `src/story/tutorials.ts` 来**：这里只排版，id 是唯一入参。
 * - **入场动效交给框架**：`mvvm.modal.open()` 自带 fade + scale（遮罩与卡片一起淡入、只有卡片缩放），
 *   时长取主题 `motion.enter`；`modalTransition()` 把游戏内「动效：减弱」也接进来（压成原地出现）。
 *   **不写 tween**：手写一份就会绕过 reduced-motion，还会和框架的关闭动画抢同一批属性。
 * - **卡头走 `card-kit` 的 `cardHeader`**（2026-12-12「全面美化」）：6px 压边 + 像素字体 36 的鎏金标题
 *   + 副标题 + 2px 金线；卡面零内边距，卡头自己带内边距。图标是**纯白烘焙**的线性图标，
 *   按主题主色 `setTint` 染色后放在正文左上角的 `surfaceAlt` 底衬里。
 * - **颜色只取主题**：金色取 `AVM_THEME.colors.primary`（图标）/ `primaryHover`（正文点号）；
 *   「追踪中」那种天蓝是任务语义色，这里不用。
 * - **关闭只有一条路**：`dismissible: false` + 底部「知道了」。教程是"读一下"的卡，
 *   点遮罩关掉会让玩家以为漏了什么；Esc 同理（模态自己吞掉）。
 */
export interface TutorialTipOptions {
  readonly preview?: boolean;
  readonly id: TutorialId;
  /** 关闭回调（按钮或场景销毁）。场景用它清句柄、恢复控制。 */
  readonly onClose?: () => void;
}

const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

/** 鎏金：图标染色（与卡头压边 / 金线同一档主题金）。 */
const GOLD_LINE = AVM_THEME.colors.primary;
/** 每条正文前面的小圆点（金色亮档，暗底上够亮又不刺眼）。 */
const BULLET_COLOR = css(AVM_THEME.colors.primaryHover);

/** 图标底衬的边长 / 图标显示尺寸（设计 px；图标资源 96px 纯白，按 26–40 显示）。 */
const ICON_TILE = 56;
const ICON_SIZE = 36;

/**
 * 每张教程卡的主题图标（key 的唯一真值是 `UI_ICON_KEYS`）。
 *
 * 语义对应：`dorm.quests` 任务追踪 → 地图；`dorm.menu` 角色与物品 → 物品；
 * `kitchen.controls` 地图 / 偷袭 / 潜行 → 潜行（脚印）；`battle.kitchen` 战斗 → 攻击。
 */
const TUTORIAL_ICONS: Readonly<Record<TutorialId, string>> = {
  'dorm.quests': UI_ICON_KEYS.map,
  'dorm.menu': UI_ICON_KEYS.item,
  'kitchen.controls': UI_ICON_KEYS.sneak,
  'battle.kitchen': UI_ICON_KEYS.attack,
};

/** 正文左上角的图标底衬；图标资源缺失（`required: false`）时整块不画。 */
function buildIconTile(id: TutorialId): void {
  const key = TUTORIAL_ICONS[id];
  if (!currentUiScene().textures.exists(key)) return;
  Panel(
    {
      width: ICON_TILE,
      height: ICON_TILE,
      padding: (ICON_TILE - ICON_SIZE) / 2,
      variant: 'surfaceAlt',
      radius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      blockPointer: false,
      name: 'tutorial-tip-icon',
    },
    () => {
      const icon = Image({ texture: key, width: ICON_SIZE, height: ICON_SIZE });
      icon.image.setTint(GOLD_LINE);
    },
  );
}

/**
 * 打开一张教程卡。
 *
 * 卡片 620 宽（与任务面板/开场卡同宽）：390×844 实机上约 335 CSS px。
 * 正文区 = 620 − 2×22（内边距）− 56（图标底衬）− 14（间距）= 506 设计 px，
 * 去掉圆点列（18 + 10）后每行约 478px ≈ 18.4 em；正文上限由 `tutorials.ts` 守着
 * （≤5 条、每条 ≤19.5em），较大档正文 32px，允许每条折成两行。
 */
export function openTutorialTip(mvvm: MVVMPlugin, options: TutorialTipOptions): ModalHandle {
  // 设备化文案：开卡这一拍判定一次，纯解析函数只认显式入参（不在文案层读设备）。
  const controls = controlSettings(options.preview === true);
  const tip = tutorialTip(options.id, isTouchUi(), controls.hand, controls.layout);
  let modal: ModalHandle | null = null;

  const handle = mvvm.modal.open(
    () => {
      Panel(
        {
          width: 620,
          // 零内边距：卡头的压边与金线要贴卡片边；正文块自己带内边距。
          padding: 0,
          gap: 0,
          variant: 'surface',
          radius: 10,
          elevation: 10,
          name: 'tutorial-tip',
        },
        () => {
          cardHeader('新手指引', { subtitle: tip.title });

          Column({ width: 'fill', padding: 22, gap: 16 }, () => {
            Row({ width: 'fill', gap: 14, alignItems: 'start' }, () => {
              buildIconTile(options.id);
              Column({ width: 'fill', gap: 10, alignItems: 'stretch' }, () => {
                for (const line of tip.lines) {
                  Row({ width: 'fill', gap: 10, alignItems: 'start' }, () => {
                    // 小金点：纯文字标记（框架的主题里没有圆形 shape，`Rect` 是方块）。
                    Text('●', { size: 'xs', style: { color: BULLET_COLOR } });
                    Text(line, { size: settings.largeText ? 32 : 'md', wrap: true, maxLines: 2 });
                  });
                }
              });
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
          });
        },
      );
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      transition: modalTransition(),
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
    const next = enqueueTutorial(this.state, id, (candidate) => hasSeenTutorial(candidate, this.options.preview === true));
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
      preview: this.options.preview === true,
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
