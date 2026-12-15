import { settings } from './settings';

/** 设备偏好独立于静音和屏幕震动。WebView 可能没有马达或被系统策略拒绝。 */
export function pulse(ms: number): void {
  if (!settings.haptics || typeof navigator === 'undefined') return;
  try { navigator.vibrate?.(ms); } catch { /* 可选能力 */ }
}

/** 同一次同步激活内，业务反馈替换默认点击；不同手指不共享时间防抖。 */
export type ActionCue = 'click' | 'interact' | 'reject' | 'custom';
let pending: ActionCue | undefined;
export function cueAction(cue: ActionCue, emit: (cue: ActionCue) => void): void {
  if (!pending) emit(cue);
  else if (cue !== 'click') pending = cue;
}

export function buttonAction(run: () => void, emit: (cue: ActionCue) => void): ActionCue {
  const previous = pending;
  pending = 'click';
  try {
    run();
    emit(pending);
    return pending;
  } finally { pending = previous; }
}

/** 仅可操作帧可以改变可偷袭提示的边沿，遮挡时保留上一帧。 */
export class OpportunityCue {
  private active = false;

  reset(): void { this.active = false; }

  update(ready: boolean, available: boolean): boolean {
    if (!ready) return false;
    const entered = available && !this.active;
    this.active = available;
    return entered;
  }
}
