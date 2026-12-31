import type { ControlSettings } from '../app/settings';
import { actionLayout, HUD_EDGE_INSET } from './control-layout';
import { Absolute, Branch, Column, Panel, Row, Spacer, Text } from '@phaser-mvvm/widgets/compose';
import type { Ref } from '@phaser-mvvm/core';
import { bindValue } from '@phaser-mvvm/phaser';
import type { Button as ButtonWidget } from '@phaser-mvvm/widgets';
import type Phaser from 'phaser';
import type { SpeakerTone } from '../story/dialogue';
import { buildDialoguePanel, buildStageHeader } from './hud-kit';
import { iconButton } from './card-kit';
import { UI_ICON_KEYS } from '../assets/keys';
import { isTouchUi } from '../app/input-mode';
import { AVM_THEME } from '../theme/theme';
import { TOUCH } from '../theme/touch-layout';
import { cssColor } from '../theme/avm-tokens';
import type { AttackFeedbackState } from './attack-target';
import { decorateAttackButton } from './attack-button-fx';
import { attackSlotPresentation, type AttackSlotPresentation } from './attack-slot';
import { sneakActionLabel, sneakActionVisible } from './sneak-action';
import { ACTION_KEY_DISABLED_COLOR, keepDisabledActionReadable } from './action-key-style';
import { interactActionVariant } from './interaction-hint';
import { TRACK_ACTION_WIDTH, trackingActionLabel, trackingActionVisible } from './tracking-action';

const KEY_HEIGHT = TOUCH?.action ?? 64;
const KEY_GAP = TOUCH?.gap ?? 8;

export function kitchenSlots(controls: ControlSettings) {
  return actionLayout(controls, KEY_HEIGHT, KEY_GAP, !TOUCH);
}
const KEY_PADDING = { top: 8, bottom: 8, left: 0, right: 0 } as const;

/** 图标颜色跟着按钮的文字色走（图标是纯白烘焙的，按钮不会替它染色）。 */
function keyIconTint(variant: 'primary' | 'secondary', enabled: boolean): number {
  if (!enabled) return ACTION_KEY_DISABLED_COLOR;
  return variant === 'primary' ? AVM_THEME.colors.onPrimary : AVM_THEME.colors.text;
}

/** 一枚底部操作键：固定宽高 + 按钮内图标（随可用/禁用染色）。 */
function actionKey(
  model: KitchenHudModel,
  slot: ReturnType<typeof actionLayout>['attack'],
  label: () => string,
  iconKey: string,
  options: {
    readonly name: string;
    /** 强调档位：常量，或按当前文案实时取（交互键在「返回 / 离开」时要降为 secondary）。 */
    readonly variant: 'primary' | 'secondary' | (() => 'primary' | 'secondary');
    /** 可不可按；省略 = 永远可按。 */
    readonly enabled?: () => boolean;
    /** 显不显示；省略 = 永远显示。 */
    readonly visible?: () => boolean;
    /** 可用时的图标颜色；省略 = 按 variant 取主题文字色。 */
    readonly tint?: () => number;
    /** 颜色跟着这个 ref 变（攻击键的六态）；省略 = 只跟 enabled 变。 */
    readonly tintSource?: Ref<AttackFeedbackState>;
    /** 文字颜色；省略 = 按 variant/disabled 取主题色。 */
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
  // 禁用时一律灰；可用时才让状态色参与（暗红/金色/琥珀/朱红）。
  const readTint = (): number => {
    if (readPresentation) return readPresentation().tint;
    return readEnabled()
      ? (options.tint?.() ?? keyIconTint(readVariant(), true))
      : ACTION_KEY_DISABLED_COLOR;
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
    position: 'absolute', ...slot,
    padding: KEY_PADDING,
    disabled: () => !readEnabled(),
    ...(readLabelColor ? { labelColor: readLabelColor } : {}),
    ...(readVisible ? { visible: readVisible } : {}),
    onClick: options.onClick,
  });
  if (options.enabled || readPresentation) {
    // 文案强调档位与可用态任一变化都要重染图标（交互键从「交互」变「返回御膳房」时图标要由墨色
    // 换成宣纸白；只盯 enabled 会漏掉「可用 → 可用」的换档）。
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

export interface KitchenHudModel {
  readonly controls: ControlSettings;
  readonly objective: Ref<string>;
  readonly dialogueVisible: Ref<boolean>;
  readonly autoRemaining: () => number;
  readonly dialogueSpeaker: Ref<string>;
  readonly dialogueTone: Ref<SpeakerTone>;
  readonly dialogueText: Ref<string>;
  readonly dialogueHint: Ref<string>;
  readonly dialoguePageIndex: Ref<number>;
  readonly largeDialogue: Ref<boolean>;
  readonly dialoguePageCount: Ref<number>;
  readonly interactLabel: Ref<string>;
  readonly interactAvailable: Ref<boolean>;
  /**
   * 攻击键可不可按（历史名字 `backstabAvailable`）。
   *
   * 2026-12-11 邮件 255 第 5 条起语义是「2.2 格内有可攻击目标」，
   * 不只限背后偷袭；键位仍是 K。
   */
  readonly backstabAvailable: Ref<boolean>;
  /** 攻击键文案（含键位，场景写）：桌面 `[K] 偷袭` / `[K] 攻击`，触屏只有动作名。 */
  readonly attackLabel: Ref<string>;
  /**
   * 攻击反馈状态（A08）：none / attack / backstab / suspicious / chase。
   *
   * 按钮文字与图标颜色都由它驱动；颜色只取 `attackToneColor()` 里的主题令牌。
   * 背刺 10 秒变身改由公共 `attackSlotPresentation()` 呈现「恢复」；第四幕 `disguised` 仍隐藏并留占位。
   */
  readonly attackState: Ref<AttackFeedbackState>;
  /** 背刺变身的 10 秒伪装：同一槽位变成「恢复」键（不挂第四幕那个「善变」徽章）。 */
  readonly stealthDisguised: Ref<boolean>;
  /** 伪装期：底部「偷袭」按钮隐藏（稿本 §4-1）。 */
  readonly disguised: Ref<boolean>;
  /** 伪装 HUD：名牌 + 倒计时徽章。 */
  readonly disguiseVisible: Ref<boolean>;
  readonly disguiseName: Ref<string>;
  readonly disguiseClock: Ref<string>;
  readonly disguiseCritical: Ref<boolean>;
  readonly sneakOn: Ref<boolean>;
  /** 现在能不能开始潜行（贴墙时为真）；按钮用来看起来「可点」。 */
  readonly sneakReady: Ref<boolean>;
  /** 「贴着墙才能潜行」这类一次性提示。 */
  readonly sneakHint: Ref<string>;
  /** 偷袭演出 / 扭曲转场期间：底部操作条整块收掉。 */
  readonly actionHidden: Ref<boolean>;
  readonly alertText: Ref<string>;
  readonly cardActive: Ref<boolean>;
  /** 本节结束（结束卡/失败卡）后隐藏底部操作条。 */
  readonly runOver: Ref<boolean>;
  readonly onMenu: () => void;
  /**
   * 造一枚底部操作键的图标：已按设计 px 定好尺寸、已染色、左上原点。
   *
   * 基座图标是纯白烘焙的，按钮不会替它染色；而 primary 键可用时是鎏金底、禁用时是深色底，
   * 一种颜色两头都不对，所以要传现成的 GameObject（做法见 `card-kit` 的 `iconButton` 注释）。
   */
  readonly makeIcon: (key: string, size: number, tint: number) => Phaser.GameObjects.Image;
  /** 左上角目标区点开任务面板（邮件 uid=255 第 3 条）。 */
  readonly onQuests: () => void;
  readonly questSummary: Ref<string>;
  /** 这一刻能不能开任务面板（对话/卡面/演出/转场/失败/结束期间为 false）。 */
  readonly questsAvailable: Ref<boolean>;
  /** 右上角「地图」按钮：打开区域地图（只显示已探索区域）。 */
  readonly onMap: () => void;
  readonly onSkipDialogue: () => void;
  readonly story: import('./story-controls').StoryControls;
  readonly onFast: () => void;
  readonly onAuto: () => void;
  readonly onHistory: () => void;
  readonly onInteract: () => void;
  readonly onBackstab: () => void;
  readonly onSneak: () => void;
  /** 跟踪（邮件 uid=292，仅自由探索幕提供）：跟踪中 / 存在可跟踪目标 / 点击切换。 */
  readonly trackActive?: Ref<boolean>;
  readonly trackAvailable?: Ref<boolean>;
  readonly onTrack?: () => void;
}

/**
 * 第一章第二节（P1 白盒）的 Compose HUD。
 *
 * 顶部沿用 hud-kit；底部是「潜行 / 偷袭 / 交互」三键 + 警戒提示。
 * 摇杆仍是原生 `VirtualJoystick`（屏幕坐标），不在 Compose 树里。
 */
export function buildKitchenHud(model: KitchenHudModel): void {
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
        location: '御膳房 / 梦域', dream: true,
        chapter: '第一章 · 权力之梦',
        objective: model.objective,
        dialogueVisible: model.dialogueVisible,
        onSkip: model.onSkipDialogue,
        story: model.story,
        onFast: model.onFast,
        onAuto: model.onAuto,
        onHistory: model.onHistory,
        onMenu: model.onMenu,
        onMap: model.onMap,
        questSummary: model.questSummary,
        onObjective: model.onQuests,
        objectiveClickable: model.questsAvailable,
      });

      Text(() => model.alertText.value, {
        size: 'sm',
        align: 'center',
        alignSelf: 'center',
        // 颜色只取主题令牌（基座守则）：危险 = 朱红，提示 = 鎏金高亮。
        style: { color: cssColor(AVM_THEME.colors.danger) },
        visible: () => model.alertText.value !== '',
      });

      // 伪装 HUD（稿本 §4-1）：名牌 + 倒计时徽章。数字只在这里出现，角色嘴里不报时间。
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
            : model.runOver.value
              ? 'over'
              : model.cardActive.value
                ? 'card'
                : model.actionHidden.value
                  ? 'hidden'
                  : 'explore',
        {
          over: () => {
            // 结束卡/失败卡盖在上面时，底部操作条整块收掉，
            // 免得「离开」这类按钮还留在屏幕上（update() 在 done/failed 已提前 return）。
            Spacer({ grow: 0 });
          },
          dialogue: () => {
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
            });
          },
          card: () => {
            Spacer({ grow: 0 });
          },
          hidden: () => {
            Spacer({ grow: 0 });
          },
          explore: () => {
            const render = () => {
              const slots = kitchenSlots(model.controls);
              const left = model.controls.hand === 'left';
              Column({ width: 'fill', padding: HUD_EDGE_INSET, gap: KEY_GAP, alignItems: left ? 'start' : 'end' }, () => {
                // 跟踪键（邮件 uid=292）：操作盒上方、与动作手同侧；不可跟踪且未跟踪时整行 collapse。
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
                        name: 'kitchen-key-track',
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
                  size: 'sm', align: left ? 'left' : 'right',
                  style: { color: cssColor(AVM_THEME.colors.focusRing) },
                  visible: () => model.sneakHint.value !== '',
                });
                Absolute({ name: 'kitchen-controls', width: slots.width, height: slots.height }, () => {
                  // 潜行不可用时整键隐藏（留同尺寸占位，另外两键不跳到拇指底下）。
                  actionKey(model, slots.sneak, () => sneakActionLabel(model.sneakOn.value), UI_ICON_KEYS.sneak, {
                    name: 'kitchen-key-sneak',
                    variant: 'secondary',
                    visible: () => sneakActionVisible(model.sneakOn.value, model.sneakReady.value),
                    onClick: model.onSneak,
                  });
                  Spacer({
                    position: 'absolute', ...slots.sneak,
                    visible: () => !sneakActionVisible(model.sneakOn.value, model.sneakReady.value),
                  });
                  /**
                   * 攻击键（A08）：按钮文字是动作名 + 键位（场景写 `[K] 偷袭` / 触屏 `偷袭`），
                   * 颜色与图标表示「这一下会怎样」：灰=没有目标、暗红=普通攻击、金=可偷袭、
                   * 琥珀=先手、朱红=遭遇。目标是谁由头顶徽标与脚底环回答，按钮不重复那一层。
                   *
                   * 邮件 uid=265：背刺后的 10 秒探索变身期间，同一槽位变成「恢复」键
                   * （桌面 `[K] 恢复` / 触屏 `恢复`），点击走 `onBackstab` → 场景同一收尾。
                   * 第四幕剧本「善变」仍整键隐藏并留同尺寸占位（不提供中途恢复）。
                   * 槽位形态只来自公共 `attackSlotPresentation()`，HUD 不另写变身判断。
                   */
                  const attackSlot = (): AttackSlotPresentation => attackSlotPresentation({
                    backstabDisguise: model.stealthDisguised.value,
                    scriptDisguise: model.disguised.value,
                    attackState: model.attackState.value,
                    attackLabel: model.attackLabel.value,
                    attackAvailable: model.backstabAvailable.value,
                    touch: isTouchUi(),
                  });
                  actionKey(model, slots.attack, () => attackSlot().label, UI_ICON_KEYS.attack, {
                    name: 'kitchen-key-attack',
                    variant: 'secondary',
                    presentation: attackSlot,
                    tintSource: model.attackState,
                    onClick: model.onBackstab,
                  });
                  Spacer({
                    position: 'absolute', ...slots.attack,
                    visible: () => attackSlot().mode === 'hidden',
                  });
                  actionKey(model, slots.interact, () => model.interactLabel.value, UI_ICON_KEYS.interact, {
                    name: 'kitchen-key-interact',
                    variant: () => interactActionVariant(model.interactLabel.value),
                    enabled: () => model.interactAvailable.value,
                    onClick: model.onInteract,
                  });
                });
              });
            };
            Branch(() => `${model.controls.hand}-${model.controls.layout}`, {
              'right-column': render, 'left-column': render, 'right-arc': render, 'left-arc': render,
              'right-fan': render, 'left-fan': render,
            });
          },
        },
      );
    },
  );
}
