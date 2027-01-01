import type { LoadState } from '../assets/types';

/**
 * 加载页进度条「渐进」动效模型（纯数值、零 Phaser 依赖）。
 *
 * 规则：
 * - 一件加载任务进行期间，显示进度从当前已完成进度 base 持续朝下一里程碑 ceiling
 *   （`LoadState.nextProgress`，即当前游标任务完成时会到达的进度）增长；
 * - 增长由渐近函数 `approachFraction(age) = age / (age + τ)` 控制：age=0 时为 0，
 *   严格递增，任意有限时间都 < 1，时间再长也只能无限接近 ceiling，绝不提前到达；
 * - 任务真正完成时（`progress` 变化/`milestoneSeq` 推进）不硬跳：从事件发生瞬间的
 *   显示值出发，在 `PROGRESS_CATCH_UP_MS` 内按 ease-out 快速追上并越过旧里程碑；
 * - 同一批次内显示值只增不减；`ready` 后快速涨到 1；`error` 返回真实进度（不再渐进）。
 */

/** 渐近逼近的时间常数（ms）：任务段开始后经过这段时间，视觉进度走到该段的一半。 */
export const PROGRESS_APPROACH_TAU_MS = 900;
/** 任务完成后的快速追赶时长（ms），在加载页 120ms 宽限 + 200ms 淡出内完成涨满。 */
export const PROGRESS_CATCH_UP_MS = 180;

/** 渐近函数：0 → 0，严格递增，任意有限 age 都 < 1，age→∞ 才趋近 1。 */
export function approachFraction(ageMs: number): number {
  if (!(ageMs > 0)) return 0;
  return ageMs / (ageMs + PROGRESS_APPROACH_TAU_MS);
}

/** 快速追赶缓动（0..1）。 */
export function easeOutCubic(x: number): number {
  if (!(x > 0)) return 0;
  if (x >= 1) return 1;
  const inv = 1 - x;
  return 1 - inv * inv * inv;
}

function clamp01(value: number): number {
  if (!(value > 0)) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * 进度条百分比：向下取整。loading 阶段封顶 99（不提前显示 100%），
 * 只有 `ready` 才允许到 100；显示值达到 1 时才显示 100%。
 */
export function progressPercent(shown: number, phase: LoadState['phase']): number {
  const value = clamp01(shown);
  const pct = Math.floor(value * 100);
  if (phase === 'loading') return Math.min(99, pct);
  return Math.min(100, pct);
}

/**
 * 有状态的显示进度模型。由 `LoaderScene` 持有：
 * 状态变化时调 `observe(now, state)`，每帧调 `sample(now, state)`。
 * 时钟统一用 `performance.now()` 毫秒；方法内只做数值运算，不分配对象。
 */
export class ProgressMotion {
  /** 当前显示值（0..1，批内单调）。 */
  private shown = 0;
  private batchStartedAt: number | null = null;
  private lastPhase: LoadState['phase'] = 'idle';
  private lastProgress = 0;
  private lastSeq = 0;
  /** 当前游标任务开始逼近的时刻（里程碑推进/换批次时重置）。 */
  private cursorStartedAt = 0;
  /** 完成事件触发的快速追赶起点与起始显示值。 */
  private catchUpFrom = 0;
  private catchUpStart = -Infinity;

  /** 状态变化时调用（真实时间 nowMs，与每帧采样共用同一时钟）。 */
  observe(nowMs: number, state: LoadState): void {
    const now = Number.isFinite(nowMs) ? nowMs : 0;
    const newBatch =
      state.phase === 'loading' &&
      (this.lastPhase !== 'loading' || state.startedAt !== this.batchStartedAt);
    if (newBatch) {
      this.shown = 0;
      this.batchStartedAt = state.startedAt;
      this.lastProgress = state.progress;
      this.lastSeq = state.milestoneSeq;
      this.cursorStartedAt = now;
      this.catchUpFrom = 0;
      // 缓存全命中批次一起步 progress 就已是 1：从 0 快进过去，不硬跳。
      this.catchUpStart = state.progress > 0 ? now : -Infinity;
      this.lastPhase = state.phase;
      return;
    }
    if (state.phase === 'loading') {
      if (state.milestoneSeq !== this.lastSeq) this.cursorStartedAt = now;
      if (state.progress !== this.lastProgress) {
        this.catchUpFrom = this.shown;
        this.catchUpStart = now;
      }
      this.lastProgress = state.progress;
      this.lastSeq = state.milestoneSeq;
      this.lastPhase = state.phase;
      return;
    }
    if (state.phase === 'ready') {
      if (this.lastPhase !== 'ready') {
        this.catchUpFrom = this.shown;
        this.catchUpStart = now;
      }
      this.lastProgress = state.progress;
      this.lastPhase = state.phase;
      return;
    }
    // error / idle：停止渐进；sample 直接返回真实进度。
    this.lastPhase = state.phase;
  }

  /** 采样显示值（0..1）：loading 渐进逼近，ready 快进到 1，error/idle 真实进度。 */
  sample(nowMs: number, state: LoadState): number {
    const now = Number.isFinite(nowMs) ? nowMs : 0;
    if (state.phase === 'idle') return 0;
    if (state.phase === 'error') return clamp01(state.progress);
    if (state.phase === 'ready') {
      const raw = this.blend(now, 1);
      this.shown = Math.max(this.shown, clamp01(raw));
      return this.shown;
    }
    if (this.batchStartedAt === null) return clamp01(state.progress);
    const base = clamp01(state.progress);
    const ceiling = Math.max(base, clamp01(state.nextProgress));
    const age = Math.max(0, now - this.cursorStartedAt);
    const analytic = base + (ceiling - base) * approachFraction(age);
    const raw = this.blend(now, analytic);
    // 批内单调：可选资源失败跳过游标时目标可能低于已显示值，保持平台不回退。
    this.shown = Math.max(this.shown, clamp01(raw));
    return this.shown;
  }

  private blend(now: number, target: number): number {
    const elapsed = now - this.catchUpStart;
    if (!(elapsed < PROGRESS_CATCH_UP_MS)) return target;
    const k = easeOutCubic(Math.max(0, elapsed) / PROGRESS_CATCH_UP_MS);
    return this.catchUpFrom + (target - this.catchUpFrom) * k;
  }
}
