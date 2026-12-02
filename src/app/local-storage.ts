/**
 * `localStorage` 的安全取用（`window.localStorage` 在隐私模式/被策略禁用时会抛异常）。
 *
 * 进度、周目、战斗图鉴三个存储层都要同一套兜底；以前各写一份，
 * 以后换存储（比如 Capacitor 插件）只改这里。
 */
export interface LocalStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function defaultLocalStorage(): LocalStorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
