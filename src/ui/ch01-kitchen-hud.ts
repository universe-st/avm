import { Branch, Button, Column, Image, Panel, Row, Spacer, Text } from '@phaser-mvvm/widgets/compose';
import type { Ref } from '@phaser-mvvm/core';
import type { SpeakerTone } from '../story/dialogue';
import { buildDialoguePanel, buildStageHeader } from './hud-kit';
import { CH01_KITCHEN_ASSET_KEYS } from '../assets/keys';

export interface KitchenHudModel {
  readonly objective: Ref<string>;
  readonly dialogueVisible: Ref<boolean>;
  readonly dialogueSpeaker: Ref<string>;
  readonly dialogueTone: Ref<SpeakerTone>;
  readonly dialogueText: Ref<string>;
  readonly dialogueHint: Ref<string>;
  readonly dialoguePageIndex: Ref<number>;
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
  /** 攻击键文案：「偷袭」（可背刺）或「攻击」（其余情况）。 */
  readonly attackLabel: Ref<string>;
  /** 背刺变身的 10 秒伪装：底部攻击键隐藏（不挂第四幕那个「善变」徽章）。 */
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
  /** 被梦域驱逐：底部只留「跟小白说话」。 */
  readonly expelled: Ref<boolean>;
  /** 偷袭演出 / 扭曲转场期间：底部操作条整块收掉。 */
  readonly actionHidden: Ref<boolean>;
  readonly alertText: Ref<string>;
  readonly cardActive: Ref<boolean>;
  /** 本节结束（结束卡/失败卡）后隐藏底部操作条。 */
  readonly runOver: Ref<boolean>;
  readonly onMenu: () => void;
  /** 左上角目标区点开任务面板（邮件 uid=255 第 3 条）。 */
  readonly onQuests: () => void;
  /** 这一刻能不能开任务面板（对话/卡面/演出/转场/失败/结束期间为 false）。 */
  readonly questsAvailable: Ref<boolean>;
  /** 右上角「地图」按钮：打开区域地图（只显示已探索区域）。 */
  readonly onMap: () => void;
  readonly onSkipDialogue: () => void;
  readonly onAuto: () => void;
  readonly onHistory: () => void;
  readonly onInteract: () => void;
  readonly onBackstab: () => void;
  readonly onSneak: () => void;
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
        location: '御膳房 / 梦域',
        chapter: '第一章 · 权力之梦',
        objective: model.objective,
        dialogueVisible: model.dialogueVisible,
        onSkip: model.onSkipDialogue,
        onAuto: model.onAuto,
        onHistory: model.onHistory,
        onMenu: model.onMenu,
        onMap: model.onMap,
        onObjective: model.onQuests,
        objectiveClickable: model.questsAvailable,
      });

      Text(() => model.alertText.value, {
        size: 'sm',
        align: 'center',
        alignSelf: 'center',
        style: { color: '#ff6b5b' },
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
                style: { color: '#ff5b5b' },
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
                : model.expelled.value
                  ? 'expelled'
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
              pageCount: model.dialoguePageCount,
              visible: model.dialogueVisible,
            });
          },
          card: () => {
            Spacer({ grow: 0 });
          },
          hidden: () => {
            Spacer({ grow: 0 });
          },
          expelled: () => {
            Column({ width: 'fill', padding: 24, gap: 8, alignItems: 'center' }, () => {
              Text('被梦域吐出来了', { size: 'sm', tone: 'muted', align: 'center' });
              Button('跟小白说话', {
                variant: 'primary',
                size: 'lg',
                width: 240,
                onClick: model.onInteract,
              });
            });
          },
          explore: () => {
            Column({ width: 'fill', padding: 24, gap: 10 }, () => {
              Text(() => model.sneakHint.value, {
                size: 'sm',
                align: 'center',
                alignSelf: 'center',
                style: { color: '#ffd166' },
                visible: () => model.sneakHint.value !== '',
              });
              Row({ width: 'fill', justifyContent: 'end', alignItems: 'center', gap: 8 }, () => {
                Image({ texture: CH01_KITCHEN_ASSET_KEYS.ui.footprints, width: 20, height: 20 });
                Button(
                  () =>
                    model.sneakOn.value ? '潜行·开' : model.sneakReady.value ? '潜行' : '潜行 (需贴墙)',
                  {
                    variant: 'secondary',
                    size: 'sm',
                    width: 148,
                    onClick: model.onSneak,
                  },
                );
                Image({
                  texture: CH01_KITCHEN_ASSET_KEYS.ui.dagger,
                  width: 20,
                  height: 20,
                  visible: () => !model.disguised.value && !model.stealthDisguised.value,
                });
                Button(() => model.attackLabel.value, {
                  variant: 'primary',
                  size: 'sm',
                  width: 116,
                  disabled: () => !model.backstabAvailable.value,
                  visible: () => !model.disguised.value && !model.stealthDisguised.value,
                  onClick: model.onBackstab,
                });
              });
              Row({ width: 'fill', justifyContent: 'end', alignItems: 'center', gap: 8 }, () => {
                Image({ texture: CH01_KITCHEN_ASSET_KEYS.ui.screen, width: 20, height: 20 });
                Button(() => model.interactLabel.value, {
                  variant: 'primary',
                  size: 'lg',
                  width: 168,
                  disabled: () => !model.interactAvailable.value,
                  onClick: model.onInteract,
                });
              });
            });
          },
        },
      );
    },
  );
}
