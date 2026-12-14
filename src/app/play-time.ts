import { defaultLocalStorage, type LocalStorageLike } from './local-storage';

export const PLAY_TIME_KEY = 'avm.playTime.v1';

export interface PlayTime {
  readonly playTimeMs?: number;
  /** 从无时长旧档开始计时，无法补齐之前的历史。 */
  readonly partialPlayTime?: boolean;
}

/** 可选字段单独容错，损坏的时长不影响其它存档内容。 */
export function readPlayTime(value: unknown): PlayTime {
  if (!value || typeof value !== 'object' || !('playTimeMs' in value)) return {};
  const ms = value.playTimeMs;
  if (typeof ms !== 'number' || !Number.isSafeInteger(ms) || ms < 0) return {};
  return 'partialPlayTime' in value && value.partialPlayTime === true
    ? { playTimeMs: ms, partialPlayTime: true }
    : { playTimeMs: ms };
}

/** 正式周目独占一条单调时间线。只有所有阻塞原因都解除才能开始下一段。 */
export class PlayClock {
  private total = 0;
  private partial = true;
  private since: number | null = null;
  private active = false;
  private initialized = false;
  private readonly blockers = new Set<string | symbol>();

  constructor(
    private readonly now = () => performance.now(),
    private readonly storage: LocalStorageLike | null = defaultLocalStorage(),
  ) {}

  private sync(): void {
    const running = this.active && !this.blockers.size;
    if (running && this.since === null) this.since = this.now();
    if (!running && this.since !== null) {
      this.total += Math.max(0, this.now() - this.since);
      this.since = null;
      if (this.active) this.flush();
    }
  }

  /** 新游戏传 0，读档传该槽，继续游戏不传参。调用时等待场景门禁放行。 */
  begin(snapshot?: PlayTime): void {
    this.leave();
    if (snapshot || !this.initialized) {
      let source = snapshot;
      if (!source) {
        try { source = readPlayTime(JSON.parse(this.storage?.getItem(PLAY_TIME_KEY) ?? 'null')); }
        catch { source = {}; }
      }
      this.total = source.playTimeMs ?? 0;
      this.partial = source.playTimeMs === undefined || source.partialPlayTime === true;
      this.initialized = true;
    }
    this.active = true;
    if (snapshot) this.flush();
    this.sync();
  }

  /** 标题和舞台预览不拥有正式计时，保留本次会话内的精度。 */
  leave(): void {
    this.active = false;
    this.sync();
  }

  block(reason: string | symbol, blocked: boolean): void {
    if (blocked) this.blockers.add(reason);
    else this.blockers.delete(reason);
    this.sync();
  }

  /** 旧菜单关闭或旧加载回调只能释放自己的暂停。 */
  hold(): () => void {
    const token = Symbol();
    this.block(token, true);
    return () => this.block(token, false);
  }

  snapshot(): PlayTime {
    const elapsed = this.since === null ? 0 : Math.max(0, this.now() - this.since);
    return { playTimeMs: Math.floor(this.total + elapsed), ...(this.partial && { partialPlayTime: true }) };
  }

  /** 长时间不切场景时的低频备份，暂停期间不重复写。 */
  checkpoint(): void {
    if (this.since !== null) this.flush();
  }

  flush(): void {
    if (!this.active) return;
    try { this.storage?.setItem(PLAY_TIME_KEY, JSON.stringify(this.snapshot())); }
    catch { /* 存储不可用时仍保留内存累计，下一次再尝试。 */ }
  }
}

export const playClock = new PlayClock();

export function installPlayTime(): () => void {
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const visibility = () => playClock.block('hidden', document.hidden);
  visibility();
  document.addEventListener('visibilitychange', visibility, options);
  document.addEventListener('pause', () => playClock.block('cordova', true), options);
  document.addEventListener('resume', () => playClock.block('cordova', false), options);
  window.addEventListener('pagehide', () => playClock.block('page', true), options);
  window.addEventListener('pageshow', () => playClock.block('page', false), options);
  const backup = window.setInterval(() => playClock.checkpoint(), 30_000);
  return () => {
    controller.abort();
    window.clearInterval(backup);
  };
}
