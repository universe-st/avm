/**
 * 输入形态判定：手机/平板隐藏键盘按键提示。
 *
 * 手机端只有「交互」按钮，没有 E 键；桌面保留「[E] 翻找」这类键位提示。
 * 同时看触摸点、UA 与 pointer 媒体查询：Android WebView 有时 maxTouchPoints 为 0，
 * 但 UA 与 coarse pointer 仍能识别。
 */
let cachedTouchUi: boolean | null = null;
let watchedCoarse = false;

/** `(pointer: coarse)` 变化（平板接键鼠 / 二合一设备切换指针）时让缓存失效。 */
function watchCoarsePointer(): void {
  if (watchedCoarse || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  watchedCoarse = true;
  const query = window.matchMedia('(pointer: coarse)');
  const invalidate = (): void => {
    cachedTouchUi = null;
  };
  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', invalidate);
  } else if (typeof query.addListener === 'function') {
    query.addListener(invalidate);
  }
}

/** 测试 / 例外场景重置缓存。 */
export function resetInputModeCache(): void {
  cachedTouchUi = null;
  watchedCoarse = false;
}

export function isTouchUi(): boolean {
  if (cachedTouchUi !== null) return cachedTouchUi;
  if (typeof window === 'undefined') return false;
  watchCoarsePointer();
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
