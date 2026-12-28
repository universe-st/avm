/**
 * 强对比模式叠加图形编码，避免只靠红绿区分（语义色表；纯模块，供主题与纯几何单测共用）。
 */
export const ASSIST_COLORS = {
  available: 0xffe875, selected: 0x80faff, invalid: 0xffffff,
  calm: 0x80faff, nervous: 0xffe875, alert: 0xffbb72, critical: 0xffffff,
} as const;
