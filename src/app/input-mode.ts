/**
 * 输入形态判定：手机/平板隐藏键盘按键提示。
 *
 * 手机端只有「交互」按钮，没有 E 键；桌面保留「[E] 翻找」这类键位提示。
 * 同时看触摸点、UA 与 pointer 媒体查询：Android WebView 有时 maxTouchPoints 为 0，
 * 但 UA 与 coarse pointer 仍能识别。
 */
let cachedTouchUi: boolean | null = null;

export function isTouchUi(): boolean {
  if (cachedTouchUi !== null) return cachedTouchUi;
  if (typeof window === 'undefined') return false;
  const navigatorLike = window.navigator;
  const ua = navigatorLike.userAgent ?? '';
  const touch = (navigatorLike.maxTouchPoints ?? 0) > 0;
  const mobileUa = /Android|iPhone|iPad|iPod/i.test(ua);
  const coarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  cachedTouchUi = touch || mobileUa || coarse;
  return cachedTouchUi;
}
