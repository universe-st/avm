import type { Ref } from '@phaser-mvvm/core';
import type { Button as ButtonWidget } from '@phaser-mvvm/widgets';
import { Absolute, Branch, Column, Panel, Row, Spacer, Text } from '@phaser-mvvm/widgets/compose';
import { bindValue } from '@phaser-mvvm/phaser';
import type Phaser from 'phaser';
import type { ControlSettings } from '../app/settings';
import { isTouchUi } from '../app/input-mode';
import { UI_ICON_KEYS } from '../assets/keys';
import { AVM_THEME } from '../theme/theme';
import { cssColor } from '../theme/avm-tokens';
import { TOUCH } from '../theme/touch-layout';
import type { AttackFeedbackState } from './attack-target';
import { decorateAttackButton } from './attack-button-fx';
import { attackSlotPresentation, type AttackSlotPresentation } from './attack-slot';
import { sneakActionLabel, sneakActionVisible } from './sneak-action';
import { actionLayout, HUD_EDGE_INSET } from './control-layout';
import { buildDialoguePanel, buildStageHeader } from './hud-kit';
import { iconButton } from './card-kit';
import type { SpeakerTone } from '../story/dialogue';
import { ACTION_KEY_DISABLED_COLOR, keepDisabledActionReadable } from './action-key-style';
import { interactActionVariant } from './interaction-hint';
import { TRACK_ACTION_WIDTH, trackingActionLabel, trackingActionVisible } from './tracking-action';

const KEY_HEIGHT = TOUCH?.action ?? 64;
const KEY_GAP = TOUCH?.gap ?? 8;
const KEY_PADDING = { top: 8, bottom: 8, left: 0, right: 0 } as const;

/** 探索地图底部三键的屏幕槽位（与摇杆命中矩形共用同一份；各地图兼容槽位函数的唯一实现）。 */
export function exploreSlots(controls: ControlSettings) {
  return actionLayout(controls, KEY_HEIGHT, KEY_GAP, !TOUCH);
}

function keyIconTint(variant: 'primary' | 'secondary', enabled: boolean): number {
  if (!enabled) return ACTION_KEY_DISABLED_COLOR;
  return variant === 'primary' ? AVM_THEME.colors.onPrimary : AVM_THEME.colors.text;
}

/** 一枚底部操作键；`enabled/visible/tint` 都按帧读 ref。 */
export function actionKey(
  model: ExploreHudModel,
  slot: ReturnType<typeof actionLayout>['attack'],
  label: () => string,
  iconKey: string,
  options: {
    readonly name: string;
    /** 强调档位：常量，或按当前文案实时取（交互键在「返回御膳房」时要降为 secondary）。 */
    readonly variant: 'primary' | 'secondary' | (() => 'primary' | 'secondary');
    readonly enabled?: () => boolean;
    readonly visible?: () => boolean;
    readonly tint?: () => number;
    readonly tintSource?: Ref<AttackFeedbackState>;
    readonly labelColor?: () => number;
    /** 攻击槽完整呈现（攻击 / 恢复 / 隐藏）：提供后文案、图标、可用态、显隐都以它为准。 */
    readonly presentation?: () => AttackSlotPresentation;
    readonly onClick: () => void;
  },
): ButtonWidget {
  const readPresentation = options.presentation;
  const readVariant = (): 'primary' | 'secondary' =>
    typeof options.variant === 'function' ? options.variant() : options.variant;
  const readEnabled = readPresentation
    ? (): boolean => readPresentation().enabled
    : (options.enabled ?? ((): boolean => true));
  const readTint = (): number => {
    if (readPresentation) return readPresentation().tint;
    return readEnabled() ? (options.tint?.() ?? keyIconTint(readVariant(), true)) : ACTION_KEY_DISABLED_COLOR;
  };
  const readLabel = readPresentation ? (): string => readPresentation().label : label;
  const readVisible = readPresentation ? (): boolean => readPresentation().visible : options.visible;
  const readLabelColor = readPresentation ? (): number => readPresentation().labelColor : options.labelColor;
  const icon = model.makeIcon(
    readPresentation ? readPresentation().iconKey : iconKey,
    options.tintSource || readPresentation ? 48 : 36,
    readTint(),
  );
  const button = iconButton(readLabel, icon, {
    name: options.name,
    variant: readVariant,
    size: 'md',
    position: 'absolute',
    ...slot,
    padding: KEY_PADDING,
    disabled: () => !readEnabled(),
    ...(readLabelColor ? { labelColor: readLabelColor } : {}),
    ...(readVisible ? { visible: readVisible } : {}),
    onClick: options.onClick,
  });
  if (options.enabled || readPresentation) {
    // 文案强调档位与可用态任一变化都要重染图标（「交互」→「返回御膳房」是从可用到可用的换档）。
    bindValue(button, () => `${options.enabled ? readVariant() : ''}|${readEnabled()}`, () => {
      icon.setTint(readTint());
    });
  }
  if (readPresentation) {
    // 图标也由攻击槽呈现决定：普通攻击/偷袭两枚匕首，恢复态换成返回箭头。
    bindValue(button, () => {
      const view = readPresentation();
      return `${view.iconKey}|${view.tint}`;
    }, () => {
      const view = readPresentation();
      icon.setTexture(view.iconKey);
      icon.setTint(view.tint);
    });
  }
  if (options.tintSource) {
    const readState = options.tintSource;
    if (!readPresentation) {
      bindValue(button, () => readState.value, state => {
        icon.setTexture(state === 'backstab' ? UI_ICON_KEYS.backstab : UI_ICON_KEYS.attack);
        icon.setTint(readTint());
      });
    }
    // 攻击键从「攻击」变「偷袭」时：按钮下方出现阴影、边缘彩灯流光（两套 HUD 共用同一份装饰）。
    decorateAttackButton(button, readState);
  }
  // 禁用态的可读文案（框架 disabled 文字只有 2.36:1）：放在按钮建好、disabled 绑定之后。
  keepDisabledActionReadable(button, readEnabled);
  return button;
}

export interface ExploreHudModel {
  readonly controls: ControlSettings;
  /** 顶部地点行；缺省 '慈宁宫 / 宫苑'（坤宁宫包装传 '坤宁宫 / 宫苑'）。 */
  readonly location?: string;
  /** 顶部章节行；缺省沿用「第一章 · 权力之梦」。 */
  readonly chapter?: string;
  /** 顶部目标行（C4 的 `objective()`）。 */
  readonly objective: Ref<string>;
  /** 开幕对话面板（邮件 uid=275，与寝室/御膳房/金殿共用 `buildDialoguePanel`）。 */
  readonly dialogueVisible: Ref<boolean>;
  /** 纯画面分镜拍时隐藏底部对话文本框、保留右上「跳过」；缺省沿用 `dialogueVisible`。 */
  readonly dialogueBoxVisible?: Ref<boolean>;
  /** 纯画面分镜拍为真时在底部显示非交互的「点击继续演出」小提示。 */
  readonly cinematicShot?: Ref<boolean>;
  readonly autoRemaining: () => number;
  readonly dialogueSpeaker: Ref<string>;
  readonly dialogueTone: Ref<SpeakerTone>;
  readonly dialogueText: Ref<string>;
  readonly dialogueHint: Ref<string>;
  readonly dialoguePageIndex: Ref<number>;
  readonly largeDialogue: Ref<boolean>;
  readonly dialoguePageCount: Ref<number>;
  readonly onSkipDialogue: () => void;
  readonly story: import('./story-controls').StoryControls;
  readonly onFast: () => void;
  readonly onAuto: () => void;
  readonly onHistory: () => void;
  /** 短提示（取得钥匙、门开了……）；空字符串表示不显示。 */
  readonly notice: Ref<string>;
  /** 左上角任务区：可点开任务面板；`questSummary` 是展开后的当前任务说明。 */
  readonly questSummary: Ref<string>;
  readonly questsAvailable: Ref<boolean>;
  readonly onQuests: () => void;
  readonly interactLabel: Ref<string>;
  readonly interactAvailable: Ref<boolean>;
  readonly attackLabel: Ref<string>;
  readonly attackAvailable: Ref<boolean>;
  readonly attackState: Ref<AttackFeedbackState>;
  /** 背刺后的 10 秒探索变身（可以主动恢复）：底部攻击槽变成「恢复」键。 */
  readonly backstabDisguised: Ref<boolean>;
  /** 蒋妃形态：攻击键隐藏（不占位、不参与偷袭霓虹/机会音效）。 */
  readonly attackHidden?: Ref<boolean>;
  readonly sneakOn: Ref<boolean>;
  readonly sneakReady: Ref<boolean>;
  readonly sneakHint: Ref<string>;
  /** 善变伪装：名牌 + 电子屏倒计时。 */
  readonly disguiseVisible: Ref<boolean>;
  readonly disguiseName: Ref<string>;
  readonly disguiseClock: Ref<string>;
  readonly disguiseCritical: Ref<boolean>;
  /** 演出/转场/战斗交接：底部操作条整块收掉。 */
  readonly actionHidden: Ref<boolean>;
  /** 菜单/地图打开：底部也收掉（覆盖层自己有关闭方式）。 */
  readonly overlayOpen: Ref<boolean>;
  readonly onMenu: () => void;
  readonly onMap: () => void;
  readonly onInteract: () => void;
  readonly onAttack: () => void;
  readonly onSneak: () => void;
  readonly makeIcon: (key: string, size: number, tint: number) => Phaser.GameObjects.Image;
  /** 底部控制组/按键的 name 前缀（缺省 'explore'；各地图包装传入自己的前缀）。 */
  readonly controlPrefix?: string;
  /** 额外动作槽位：feature / 地图可在此追加自定义动作键（缺省不渲染）。 */
  readonly extraActions?: () => void;
  /** 跟踪（邮件 uid=292）：跟踪中 / 当前存在可跟踪目标（底部「跟踪 / 取消跟踪」键显隐）。 */
  readonly trackActive?: Ref<boolean>;
  readonly trackAvailable?: Ref<boolean>;
  readonly onTrack?: () => void;
}

/**
 * 探索地图唯一 HUD 实现（慈宁宫 / 坤宁宫共用，原两套地图 HUD 合并而来）。
 *
 * 布局复用御膳房的基座：顶部 `buildStageHeader`（地点 / 目标 / 地图 / 菜单），
 * 底部「潜行 / 攻击 / 交互」三键，摇杆仍是原生 `VirtualJoystick`。
 * 对话中底部换成与寝室/御膳房/金殿同一套 `buildDialoguePanel`，探索三键整块让位；
 * 仍然没有结束卡分支（本区探索没有结束卡）。
 *
 * 地图之间只允许数据差异（地点文案、按键 name 前缀、状态读数）；
 * **样式不开放逐图开关**：对话框统一为贴底贴边的 `buildDialoguePanel`，菜单图标在对话中不隐藏，
 * 善变档签统一写「善变」。`dialogueBoxVisible` / `cinematicShot` 只服务纯画面分镜拍。
 */
export function buildExploreHud(model: ExploreHudModel): void {
  const controlPrefix = model.controlPrefix ?? 'explore';
  const dialogueBoxVisible = model.dialogueBoxVisible ?? model.dialogueVisible;
  Column(
    { width: 'fill', height: 'fill', padding: 0, gap: 0, alignItems: 'stretch' },
    () => {
      buildStageHeader({
        location: model.location ?? '探索地图',
        chapter: model.chapter ?? '第一章 · 权力之梦',
        dream: true,
        objective: model.objective,
        dialogueVisible: model.dialogueVisible,
        onSkip: model.onSkipDialogue,
        story: model.story,
        onFast: model.onFast,
        onAuto: model.onAuto,
        onHistory: model.onHistory,
        questSummary: model.questSummary,
        onObjective: model.onQuests,
        objectiveClickable: model.questsAvailable,
        onMenu: model.onMenu,
        onMap: model.onMap,
      });

      // 短提示（取得钥匙 / 门开了）：金色一行，压在目标行下面。
      Text(() => model.notice.value, {
        size: 'sm',
        align: 'center',
        alignSelf: 'center',
        style: { color: cssColor(AVM_THEME.colors.focusRing) },
        visible: () => model.notice.value !== '',
      });

      // 善变 HUD：名字 + 10 秒倒计时（数字只在 HUD 出现）。
      Row(
        {
          width: 'fill',
          padding: { left: 24, right: 24, top: 8 },
          justifyContent: 'start',
          visible: () => model.disguiseVisible.value,
        },
        () => {
          Panel({ variant: 'surfaceAlt', padding: [6, 12, 6, 12], radius: 10 }, () => {
            Row({ gap: 10, alignItems: 'center' }, () => {
              Text('善变', { size: 'xs', tone: 'muted' });
              Text(() => model.disguiseName.value, { size: 'sm', tone: 'primary' });
              Text(() => model.disguiseClock.value, {
                size: 'sm',
                visible: () => !model.disguiseCritical.value,
              });
              Text(() => model.disguiseClock.value, {
                size: 'sm',
                style: { color: cssColor(AVM_THEME.colors.danger) },
                visible: () => model.disguiseCritical.value,
              });
            });
          });
        },
      );

      Spacer({ grow: 1 });

      Branch(
        () =>
          model.dialogueVisible.value
            ? 'dialogue'
            : model.overlayOpen.value
              ? 'overlay'
              : model.actionHidden.value
                ? 'hidden'
                : 'explore',
        {
          dialogue: () => {
            buildDialoguePanel({
              speaker: model.dialogueSpeaker,
              tone: model.dialogueTone,
              text: model.dialogueText,
              hint: model.dialogueHint,
              pageIndex: model.dialoguePageIndex,
              largeDialogue: model.largeDialogue,
              pageCount: model.dialoguePageCount,
              visible: dialogueBoxVisible,
              autoRemaining: model.autoRemaining,
            });
            // 纯画面分镜拍：隐藏文本框时在画面底部提示「点击继续演出」。
            // 绝对定位，不占对话框排版，也不改对话框的贴底贴边样式。
            if (model.cinematicShot) {
              Text('▸ 点击画面继续演出', {
                position: 'absolute',
                left: 0,
                width: 720,
                bottom: 36,
                size: 'sm',
                tone: 'primary',
                align: 'center',
                visible: () => model.cinematicShot?.value === true,
              });
            }
          },
          overlay: () => {
            Spacer({ grow: 0 });
          },
          hidden: () => {
            Spacer({ grow: 0 });
          },
          explore: () => {
            const render = () => {
              const slots = exploreSlots(model.controls);
              const left = model.controls.hand === 'left';
              Column(
                { width: 'fill', padding: HUD_EDGE_INSET, gap: KEY_GAP, alignItems: left ? 'start' : 'end' },
                () => {
                  // 跟踪键（邮件 uid=292）：藏在操作盒上方、与动作手同侧；不可跟踪且未跟踪时
                  // 整行 collapse（不占位、不改变三键与摇杆的位置）。
                  Row(
                    {
                      width: 'fill',
                      justifyContent: left ? 'start' : 'end',
                      visible: () => trackingActionVisible(
                        model.trackActive?.value === true,
                        model.trackAvailable?.value === true,
                      ),
                    },
                    () => {
                      const trackActive = (): boolean => model.trackActive?.value === true;
                      const trackIcon = model.makeIcon(
                        trackActive() ? UI_ICON_KEYS.back : UI_ICON_KEYS.move,
                        36,
                        keyIconTint('secondary', true),
                      );
                      const trackButton = iconButton(
                        () => trackingActionLabel(trackActive(), isTouchUi()),
                        trackIcon,
                        {
                          name: `${controlPrefix}-key-track`,
                          variant: 'secondary',
                          size: 'md',
                          width: TRACK_ACTION_WIDTH,
                          height: slots.sneak.height,
                          padding: KEY_PADDING,
                          onClick: () => model.onTrack?.(),
                        },
                      );
                      bindValue(trackButton, trackActive, (active) => {
                        trackIcon.setTexture(active ? UI_ICON_KEYS.back : UI_ICON_KEYS.move);
                      });
                    },
                  );
                  Text(() => model.sneakHint.value, {
                    size: 'sm',
                    align: left ? 'left' : 'right',
                    style: { color: cssColor(AVM_THEME.colors.focusRing) },
                    visible: () => model.sneakHint.value !== '',
                  });
                  Absolute({ name: `${controlPrefix}-controls`, width: slots.width, height: slots.height }, () => {
                    // 潜行不可用时整键隐藏（留同尺寸占位，另外两键不跳到拇指底下）。
                    actionKey(model, slots.sneak, () => sneakActionLabel(model.sneakOn.value), UI_ICON_KEYS.sneak, {
                      name: `${controlPrefix}-key-sneak`,
                      variant: 'secondary',
                      visible: () => sneakActionVisible(model.sneakOn.value, model.sneakReady.value),
                      onClick: model.onSneak,
                    });
                    Spacer({
                      position: 'absolute', ...slots.sneak,
                      visible: () => !sneakActionVisible(model.sneakOn.value, model.sneakReady.value),
                    });
                    const attackSlot = (): AttackSlotPresentation => attackSlotPresentation({
                      backstabDisguise: model.backstabDisguised.value,
                      scriptDisguise: model.attackHidden?.value === true,
                      attackState: model.attackState.value,
                      attackLabel: model.attackLabel.value,
                      attackAvailable: model.attackAvailable.value,
                      touch: isTouchUi(),
                    });
                    actionKey(model, slots.attack, () => attackSlot().label, UI_ICON_KEYS.attack, {
                      name: `${controlPrefix}-key-attack`,
                      variant: 'secondary',
                      presentation: attackSlot,
                      tintSource: model.attackState,
                      onClick: model.onAttack,
                    });
                    actionKey(model, slots.interact, () => model.interactLabel.value, UI_ICON_KEYS.interact, {
                      name: `${controlPrefix}-key-interact`,
                      variant: () => interactActionVariant(model.interactLabel.value),
                      enabled: () => model.interactAvailable.value,
                      onClick: model.onInteract,
                    });
                    // 额外动作槽位（feature / 新地图能力可在此追加；缺省不渲染任何节点）。
                    model.extraActions?.();
                  });
                },
              );
            };
            Branch(() => `${model.controls.hand}-${model.controls.layout}`, {
              'right-column': render,
              'left-column': render,
              'right-arc': render,
              'left-arc': render,
              'right-fan': render,
              'left-fan': render,
            });
          },
        },
      );
    },
  );
}
