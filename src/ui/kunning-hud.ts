import type { Ref } from '@phaser-mvvm/core';
import type Phaser from 'phaser';
import type { ControlSettings } from '../app/settings';
import type { AttackFeedbackState } from './attack-target';
import type { SpeakerTone } from '../story/dialogue';
import { buildExploreHud, exploreSlots, type ExploreHudModel } from './explore-hud';

/**
 * 坤宁宫底部三键的屏幕槽位（与摇杆命中矩形共用同一份）。
 * 兼容包装：唯一实现在 `explore-hud.ts`。
 */
export function kunningSlots(controls: ControlSettings) {
  return exploreSlots(controls);
}

export interface KunningHudModel {
  readonly controls: ControlSettings;
  /** 顶部地点行；缺省沿用坤宁宫（坤宁宫场景传 '坤宁宫 / 宫苑'）。 */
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
}

/**
 * 坤宁宫探索 HUD 的兼容包装（2026-12-21 邮件 uid=275 起接入了开幕剧情对话面板）。
 *
 * 实现已合并到唯一真值 `buildExploreHud`（`src/ui/explore-hud.ts`）；本包装只保留
 * 原导出名与坤宁宫默认值：地点 '坤宁宫 / 宫苑'、「伪装」档签、`kunning` 控件 name 前缀、
 * 带 `cinematicShot` 提示的 stacked 对话布局、对话中收起菜单图标，
 * 以及 `dialogueBoxVisible` / `attackHidden` 能力字段。
 */
export function buildKunningHud(model: KunningHudModel): void {
  const explore: ExploreHudModel = {
    ...model,
    location: model.location ?? '坤宁宫 / 宫苑',
    disguiseTag: '伪装',
    controlPrefix: 'kunning',
    dialogueLayout: 'stacked',
    menuHiddenInDialogue: true,
  };
  buildExploreHud(explore);
}
