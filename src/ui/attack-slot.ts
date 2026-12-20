import { UI_ICON_KEYS } from '../assets/keys';
import { AVM_THEME } from '../theme/theme';
import { attackToneColor, type AttackFeedbackState } from './attack-target';
import { formatKeyHint } from './interaction-hint';

/**
 * 探索底栏「攻击槽」的唯一真值（邮件 uid=265）。
 *
 * 用户的规则：当周全处于（背刺后的 10 秒探索）变身状态时，原来「偷袭 / 攻击」的底部按钮
 * 变成「恢复」；点一下立刻变回原本样子并恢复攻击能力。两套探索场景（御膳房 / 慈宁宫）
 * 共用这里的映射、文案、图标与可点状态，HUD 只按呈现结果渲染，不再各写一份判断。
 *
 * 两套「变身」必须分开：
 * - `backstabDisguise`：背刺得手后的 10 秒探索伪装（御膳房 `stealthDisguised` /
 *   慈宁宫 `disguiseActive(disguise)`）——玩家可以主动恢复原样；
 * - `scriptDisguise`：御膳房第四幕 60 秒剧本「善变」（老麦 / 老肯在场、跟住 / 应答 / 疑心）。
 *   它不是可按「恢复」中断的普通变身（中途变回原样会拆掉跟随 / 过场节拍），所以仍然隐藏按钮、
 *   不提供恢复；两者同时为真（理论分支）时也按剧本善变处理，绝不把剧本替身扯掉。
 */
export type AttackSlotMode = 'attack' | 'restore' | 'hidden';

export interface AttackSlotState {
  /** 背刺后的 10 秒探索变身（可以主动恢复原样）。 */
  readonly backstabDisguise: boolean;
  /** 第四幕 60 秒剧本善变（不提供恢复；同时为真时优先）。 */
  readonly scriptDisguise?: boolean;
}

/** 攻击槽该显示成什么：攻击 / 恢复 / 隐藏。纯函数，无 Phaser / 无 DOM。 */
export function attackSlotMode(state: AttackSlotState): AttackSlotMode {
  if (state.scriptDisguise === true) return 'hidden';
  if (state.backstabDisguise === true) return 'restore';
  return 'attack';
}

/** 与御膳房 / 慈宁宫共用的攻击键位（K）；恢复键沿用同一颗键与同一个槽位。 */
export const ATTACK_SLOT_KEY = 'K';
export const RESTORE_ACTION_LABEL = '恢复';
/** 没有专门的「恢复」图标：沿用常驻图标里的返回箭头（向左）——语义是「恢复原样」。 */
export const RESTORE_ACTION_ICON = UI_ICON_KEYS.back;

export interface AttackSlotPresentation {
  readonly mode: AttackSlotMode;
  readonly visible: boolean;
  readonly enabled: boolean;
  /** 已经按输入形态拼好的按钮文案：桌面 `[K] 恢复` / 触屏 `恢复`。 */
  readonly label: string;
  readonly iconKey: string;
  readonly tint: number;
  readonly labelColor: number;
  /** 只有普通攻击态才算「可偷袭」反馈：恢复 / 隐藏都不触发机会音效与霓虹装饰。 */
  readonly opportunity: boolean;
}

export interface AttackSlotPresentationInput extends AttackSlotState {
  readonly attackState: AttackFeedbackState;
  readonly attackLabel: string;
  /** 普通攻击态能不能按（两场景各自的可攻击目标判定）。 */
  readonly attackAvailable: boolean;
  /** 触屏（`isTouchUi()`）；只用于恢复文案要不要带 `[K]`。 */
  readonly touch: boolean;
}

export function attackSlotPresentation(
  input: AttackSlotPresentationInput,
): AttackSlotPresentation {
  const mode = attackSlotMode(input);
  if (mode === 'restore') {
    return {
      mode,
      visible: true,
      enabled: true,
      label: formatKeyHint(RESTORE_ACTION_LABEL, ATTACK_SLOT_KEY, input.touch),
      iconKey: RESTORE_ACTION_ICON,
      tint: AVM_THEME.colors.focusRing,
      labelColor: AVM_THEME.colors.focusRing,
      opportunity: false,
    };
  }
  if (mode === 'hidden') {
    const disabled = AVM_THEME.colors.textDisabled;
    return {
      mode,
      visible: false,
      enabled: false,
      label: '',
      iconKey: UI_ICON_KEYS.attack,
      tint: disabled,
      labelColor: disabled,
      opportunity: false,
    };
  }
  return {
    mode,
    visible: true,
    enabled: input.attackAvailable,
    label: input.attackLabel,
    iconKey: input.attackState === 'backstab' ? UI_ICON_KEYS.backstab : UI_ICON_KEYS.attack,
    tint: input.attackAvailable ? attackToneColor(input.attackState) : AVM_THEME.colors.textDisabled,
    labelColor: attackToneColor(input.attackState),
    opportunity: true,
  };
}
