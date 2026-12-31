/**
 * 底部「跟踪 / 取消跟踪」键的文案、显隐与尺寸（探索 HUD / 御膳房 HUD 共用，唯一真值）。
 *
 * 邮件 uid=292：敌人在背后且距离一定范围内时显示「跟踪」；跟踪中同一键变成「取消跟踪」；
 * 取消/丢失/条件不再满足时整键隐藏（不占位，不留死键）。桌面端带 `[T]` 键位提示，
 * 触屏只显示动作名。
 */
import { isTouchUi } from '../app/input-mode';
import { formatKeyHint } from './interaction-hint';

/** 跟踪/取消跟踪的桌面键位。 */
export const TRACK_ACTION_KEY = 'T';
/** 跟踪按钮宽度（设计 px）：放得下桌面 `[T] 取消跟踪` 与触屏「取消跟踪」+ 图标。 */
export const TRACK_ACTION_WIDTH = 232;

export function trackingActionLabel(active: boolean, touch = isTouchUi()): string {
  return formatKeyHint(active ? '取消跟踪' : '跟踪', TRACK_ACTION_KEY, touch);
}

/** 跟踪中始终显示（可取消）；未跟踪时只在条件满足（可跟踪目标存在）时显示。 */
export function trackingActionVisible(active: boolean, available: boolean): boolean {
  return active || available;
}
