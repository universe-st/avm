import { dormHint, type DormHint } from '../story/dorm-guide';
import { isTouchUi } from '../app/input-mode';
import { settings, type ControlSettings } from '../app/settings';
import Phaser from 'phaser';
import {
  Absolute,
  Branch,
  Button,
  Column,
  Panel,
  Rect,
  Spacer,
  Text,
} from '@phaser-mvvm/widgets/compose';
import { bindValue, currentUiScene } from '@phaser-mvvm/phaser';
import type { Ref } from '@phaser-mvvm/core';
import type { Label } from '@phaser-mvvm/widgets';
import type { SpeakerTone } from '../story/dialogue';
import { UI_ICON_KEYS } from '../assets/keys';
import { TOUCH } from '../theme/touch-layout';
import { AVM_THEME } from '../theme/theme';
import { CARD_TOKENS } from '../theme/avm-tokens';
import { buildDialoguePanel, buildStageHeader } from './hud-kit';
import { iconButton } from './card-kit';
import { FAN_ANGLES, fanLayout, HUD_EDGE_INSET, type ActionSlot } from './control-layout';

export interface Ch01HudModel {
  readonly controls: ControlSettings;
  readonly objective: Ref<string>;
  readonly dialogueVisible: Ref<boolean>;
  readonly autoRemaining: () => number;
  readonly dialogueSpeaker: Ref<string>;
  /** 当前句的语义色档位（旁白 / 小白 / 矿工 / 普通）。 */
  readonly dialogueTone: Ref<SpeakerTone>;
  readonly dialogueText: Ref<string>;
  readonly dialogueHint: Ref<string>;
  readonly dialoguePageIndex: Ref<number>;
  readonly largeDialogue: Ref<boolean>;
  readonly dialoguePageCount: Ref<number>;
  /**
   * 右下交互按钮的文案。
   *
   * 场景按 `interactHint()` 写：桌面带键位（「[E] 翻看小说」），触屏只显示动作名。
   */
  readonly interactLabel: Ref<string>;
  readonly interactAvailable: Ref<boolean>;
  readonly cardActive: Ref<boolean>;
  /**
   * 表演进行中（坐定/白光/起身）。
   *
   * 表演期间 `interactAvailable` 一定是 false，但「disabled 的按钮」仍会画出来——
   * 玩家会看到右下角挂着一个灰按钮。这里单独开一条分支，整块不渲染。
   */
  readonly performanceActive: Ref<boolean>;
  /**
   * 选项菜单打开中（`openStoryChoice` 的模态）。
   *
   * 此时对话面板已收起，但底部也不该露出「交互」灰按钮——整块留空，
   * 让视线落在模态里的选项上。
   */
  readonly choiceActive: Ref<boolean>;
  readonly guide: Ref<DormHint | null>;
  readonly onMenu: () => void;
  /** 左上角目标区点开任务面板（邮件 uid=255 第 3 条：只有寝室 / 御膳房有任务表）。 */
  readonly onQuests: () => void;
  readonly questSummary: Ref<string>;
  /** 这一刻能不能开任务面板（对话/卡面/演出/转场期间为 false）。 */
  readonly questsAvailable: Ref<boolean>;
  /** 跳过当前整段对话。 */
  readonly onSkipDialogue: () => void;
  readonly story: import('./story-controls').StoryControls;
  readonly onFast: () => void;
  readonly onAuto: () => void;
  readonly onHistory: () => void;
  readonly onInteract: () => void;
  /**
   * 说话人标签实体：给「名字从白色小精灵变成小白」的 `rename` 演出当锚点
   * （特效是 Label 的子对象，见 `src/ui/name-rename-fx.ts`）。
   */
  readonly onSpeakerLabel?: (label: Label) => void;
}

/**
 * 右下交互按钮的宽（设计 px）。
 *
 * 2026-12-12「全面美化」：原来 168×84 的实心金块太重，改成**描边金 + 图标**；
 * 桌面文案带键位后最长是「[E] 翻找自己的床」，实测文字 203px，加上 36px 图标、6px 间距与
 * 两侧各 6px 的图标内缩 = 257，所以定 258（250 时图标会被挤到 29px，再宽的字体就掉出 26–40 的显示档）。
 * 720 宽里摇杆占左下约 40–266，按钮从右侧起算（x≈438–696），两者不重叠。
 */
export const INTERACT_BUTTON_WIDTH = 258;
/** 交互图标显示尺寸（设计 px；图标资源 96px 纯白，按 26–40 显示）。 */
const INTERACT_ICON_SIZE = 36;
/** 描边粗细（设计 px）。 */
const INTERACT_FRAME = 2;
/** 没有可交互物时描边与图标的亮度（按钮本体走 disabled 态，文字自动变灰）。 */
const INTERACT_DIM_ALPHA = 0.38;

/** 寝室在单手扇形下只保留交互键，弧位与御膳房的交互键共用同一套极角与间隙规则。 */
export function dormFanLayout(controls: ControlSettings) {
  if (controls.layout !== 'fan') return null;
  return fanLayout(controls, {
    interact: {
      width: INTERACT_BUTTON_WIDTH,
      height: TOUCH?.action ?? AVM_THEME.controlHeight.lg,
      angle: FAN_ANGLES.interact,
    },
  });
}

/**
 * 右下交互按钮：`ghost` 透明底 + 鎏金文字 + 鎏金图标，外面套一圈 2px 描边金。
 *
 * 框架的 `Button` 只有主题色的实心底 / 描边（`buttonSkinStyles`），没有「鎏金描边」这档，
 * 所以描边用四条绝对定位的 `Rect` 叠在按钮上（颜色取 `CARD_TOKENS.gold`）。
 * 描边与图标跟着 `interactAvailable` 变暗——和按钮本体的 disabled 态一起读作「现在按不动」。
 */
function buildInteractButton(model: Ch01HudModel, slot?: ActionSlot): void {
  const scene = currentUiScene();
  const iconKey = UI_ICON_KEYS.interact;
  // 图标是纯白烘焙的：要鎏金就传现成 GameObject（`setTint`），颜色仍只取主题令牌。
  // 不进场景显示列表（`new` 出来不 add），由按钮接管（按钮销毁时一起销毁）。
  const icon = scene.textures.exists(iconKey)
    ? new Phaser.GameObjects.Image(scene, 0, 0, iconKey)
        .setOrigin(0, 0)
        .setDisplaySize(INTERACT_ICON_SIZE, INTERACT_ICON_SIZE)
        .setTint(AVM_THEME.colors.primary)
    : null;
  const options = {
    variant: 'ghost' as const,
    size: 'lg' as const,
    labelColor: AVM_THEME.colors.primary,
    disabled: () => !model.interactAvailable.value,
    onClick: model.onInteract,
    name: 'explore-interact',
    // `Absolute` 只排绝对定位的子节点：按钮自己也要声明 `position: 'absolute'`。
    position: 'absolute' as const,
    left: 0,
    top: 0,
    width: 'fill' as const,
    height: 'fill' as const,
  };
  const label = () => model.interactLabel.value;

  Absolute(
    {
      width: INTERACT_BUTTON_WIDTH,
      height: TOUCH?.action ?? AVM_THEME.controlHeight.lg,
      name: 'explore-interact-box',
      ...(slot ? { position: 'absolute' as const, left: slot.left, top: slot.top } : {}),
    },
    () => {
      Rect({ position: 'absolute', left: 0, top: 0, width: 'fill', height: 'fill',
        color: CARD_TOKENS.gold, alpha: 0.32, visible: () => model.guide.value === 'dorm.zheng' });
      // 缺图标资源时退回纯文字按钮（`required: false` 的资源不该让按钮变成绿框）。
      const button = icon === null ? Button(label, options) : iconButton(label, icon, options);

      const frames: ReturnType<typeof Rect>[] = [];
      const edges: readonly { left?: number; right?: number; top?: number; bottom?: number; width: number | 'fill'; height: number | 'fill' }[] = [
        { left: 0, top: 0, width: 'fill', height: INTERACT_FRAME },
        { left: 0, bottom: 0, width: 'fill', height: INTERACT_FRAME },
        { left: 0, top: 0, width: INTERACT_FRAME, height: 'fill' },
        { right: 0, top: 0, width: INTERACT_FRAME, height: 'fill' },
      ];
      for (const edge of edges) {
        frames.push(Rect({ position: 'absolute', color: CARD_TOKENS.gold, ...edge }));
      }

      const sync = (available: boolean): void => {
        const alpha = available ? 1 : INTERACT_DIM_ALPHA;
        for (const frame of frames) frame.setAlpha(alpha);
        icon?.setAlpha(alpha);
      };
      sync(model.interactAvailable.value);
      // 绑定挂在按钮（Widget）上：描边与图标不是 Widget，不能直接当绑定宿主。
      bindValue(button, () => model.interactAvailable.value, (available) => sync(available));
    },
  );
}

/**
 * 第一章寝室的 Compose HUD（UI 层）。
 *
 * 只画顶部信息条、新手指引、对话面板与交互按钮；不读剧情、不碰原生世界。
 * 顶部与对话面板走 `hud-kit`，与金殿/战斗保持同一套排版。
 */
export function buildCh01Hud(model: Ch01HudModel): void {
  Column(
    {
      width: 'fill',
      height: 'fill',
      padding: 0,
      gap: 0,
      alignItems: 'stretch',
    },
    () => {
      buildStageHeader({
        location: '寝室 / 群英高中',
        chapter: '第一章 · 权力之梦',
        objective: model.objective,
        dialogueVisible: model.dialogueVisible,
        onSkip: model.onSkipDialogue,
        story: model.story,
        onFast: model.onFast,
        onAuto: model.onAuto,
        onHistory: model.onHistory,
        onMenu: model.onMenu,
        menuHint: () => model.guide.value === 'dorm.loot',
        questSummary: model.questSummary,
        onObjective: model.onQuests,
        objectiveClickable: model.questsAvailable,
      });

      Spacer({ grow: 1 });

      Branch(
        () =>
          model.dialogueVisible.value
            ? 'dialogue'
            : model.cardActive.value
              ? 'card'
              : model.performanceActive.value
                ? 'performance'
                : model.choiceActive.value
                  ? 'choice'
                  : 'explore',
        {
          dialogue: () => {
            /**
             * 面板只展示：**点屏幕任意位置**都算「补全 / 继续」，
             * 由场景的全局指针处理（`onScenePointerDown`）统一推进，
             * 这样摇杆区、面板、空白处都能点，不用玩家对准。
             */
            buildDialoguePanel({
              speaker: model.dialogueSpeaker,
              tone: model.dialogueTone,
              text: model.dialogueText,
              hint: model.dialogueHint,
              pageIndex: model.dialoguePageIndex,
              largeDialogue: model.largeDialogue,
              pageCount: model.dialoguePageCount,
              visible: model.dialogueVisible,
              autoRemaining: model.autoRemaining,
              ...(model.onSpeakerLabel ? { onSpeakerLabel: model.onSpeakerLabel } : {}),
            });
          },
          card: () => {
            Spacer({ grow: 0 });
          },
          // 表演期间整块留空：不画按钮、不画提示，避免灰按钮挂在画面上。
          performance: () => {
            Spacer({ grow: 0 });
          },
          // 选项菜单打开时同理：底部留空，视线交给模态。
          choice: () => {
            Spacer({ grow: 0 });
          },
          explore: () => {
            const render = () => {
              const fan = dormFanLayout(model.controls);
              return Column({
                width: 'fill', padding: HUD_EDGE_INSET, alignItems: model.controls.hand === 'left' ? 'start' : 'end',
                gap: TOUCH?.gap ?? 12,
              }, () => {
                Panel({ width: 340, padding: 10, variant: 'surface', blockPointer: false,
                  name: 'dorm-hint', visible: () => model.guide.value !== null }, () => {
                  Text(() => dormHint(model.guide.value, isTouchUi()), {
                    width: 'fill', size: settings.largeText ? 28 : 26, align: 'center',
                    tone: 'primary', wrap: true, maxLines: 3,
                  });
                });
                if (fan) {
                  Absolute({ name: 'dorm-controls', width: fan.width, height: fan.height }, () => {
                    buildInteractButton(model, fan.slots.interact);
                  });
                } else {
                  buildInteractButton(model);
                }
              });
            };
            Branch(() => `${model.controls.hand}-${model.controls.layout}`, {
              'left-column': render, 'right-column': render, 'left-arc': render, 'right-arc': render,
              'left-fan': render, 'right-fan': render,
            });
          },
        },
      );
    },
  );
}
