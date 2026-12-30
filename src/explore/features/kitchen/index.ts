/**
 * 御膳房能力库（通用能力，可供其它地图通过 feature id 直接选配）。
 *
 * - `hide-spot`：躲藏点（屏风/草堆/橱柜）位置交互 + 标记/金圈/屏风绢面
 * - `timed-response`：限时应答 / 限时接话（倒计时读数、超时重试、超时疑心）
 * - `follow-npc`：跟随 NPC（路点/停点/疑心/提前进场）
 * - `tutorial-steps`：教学步骤选择/提示/漏看记忆
 */
export * from './config';
export * from './hide-spot';
export * from './timed-response';
export * from './follow-npc';
export * from './tutorial-steps';
