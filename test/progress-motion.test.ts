import { describe, expect, it } from 'vitest';
import type { LoadState } from '../src/assets/types';
import {
  PROGRESS_APPROACH_TAU_MS,
  PROGRESS_CATCH_UP_MS,
  ProgressMotion,
  approachFraction,
  easeOutCubic,
  progressPercent,
} from '../src/resource/progress-motion';

const state = (patch: Partial<LoadState> = {}): LoadState => ({
  phase: 'loading',
  bundles: [],
  progress: 0,
  nextProgress: 0.25,
  milestoneSeq: 0,
  currentKey: null,
  currentLabel: '',
  label: '',
  loaded: 0,
  total: 1,
  bytesLoaded: 0,
  bytesTotal: 0,
  startedAt: 1000,
  show: 'always',
  holdMs: 520,
  error: null,
  ...patch,
});

describe('渐进逼近函数', () => {
  it('age=0 为 0，严格递增且任意有限时间都小于 1', () => {
    expect(approachFraction(0)).toBe(0);
    expect(approachFraction(-100)).toBe(0);
    expect(approachFraction(Number.NaN)).toBe(0);
    expect(approachFraction(PROGRESS_APPROACH_TAU_MS)).toBeCloseTo(0.5, 10);
    let prev = 0;
    for (const age of [1, 10, 100, 900, 5000, 60_000, 3_600_000, 1_000_000_000]) {
      const value = approachFraction(age);
      expect(value).toBeGreaterThan(prev);
      expect(value).toBeLessThan(1);
      prev = value;
    }
  });

  it('easeOutCubic 端点与单调性', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(0.5)).toBeCloseTo(0.875, 10);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(2)).toBe(1);
  });

  it('百分比 floor，loading 阶段封顶 99，只有 ready 才显示 100', () => {
    expect(progressPercent(0.5, 'loading')).toBe(50);
    expect(progressPercent(0.999, 'loading')).toBe(99);
    expect(progressPercent(1, 'loading')).toBe(99);
    expect(progressPercent(0.999, 'ready')).toBe(99);
    expect(progressPercent(1, 'ready')).toBe(100);
  });
});

describe('ProgressMotion · 任务进行中无限逼近', () => {
  it('固定任务期间严格递增、始终小于下一里程碑，时间再长也不抵达', () => {
    const motion = new ProgressMotion();
    const s = state({ progress: 0, nextProgress: 0.25 });
    motion.observe(1000, s);
    expect(motion.sample(1000, s)).toBe(0);

    let prev = 0;
    for (const age of [10, 300, 900, 2500, 10_000, 600_000, 3_600_000]) {
      const shown = motion.sample(1000 + age, s);
      expect(shown).toBeGreaterThan(prev);
      expect(shown).toBeLessThan(0.25);
      // age=900 → 半程：0.25 × 0.5。
      if (age === 900) expect(shown).toBeCloseTo(0.125, 6);
      prev = shown;
    }
    const veryLong = motion.sample(1000 + 1_000_000_000, s);
    expect(veryLong).toBeLessThan(0.25);
    expect(veryLong).toBeGreaterThan(0.2499);
  });

  it('完成事件瞬间不硬跳，随后在一段快速追赶内越过旧里程碑', () => {
    const motion = new ProgressMotion();
    const before = state({ progress: 0, nextProgress: 0.25, milestoneSeq: 0 });
    motion.observe(1000, before);
    const shownBefore = motion.sample(3000, before);
    expect(shownBefore).toBeLessThan(0.25);
    expect(shownBefore).toBeGreaterThan(0.17);

    const after = state({ progress: 0.25, nextProgress: 0.6, milestoneSeq: 1, loaded: 1 });
    motion.observe(3000, after);
    const atEvent = motion.sample(3000, after);
    expect(atEvent).toBeCloseTo(shownBefore, 10);

    const mid = motion.sample(3000 + PROGRESS_CATCH_UP_MS / 2, after);
    expect(mid).toBeGreaterThan(atEvent);
    expect(mid).toBeLessThan(0.6);

    const caught = motion.sample(3000 + PROGRESS_CATCH_UP_MS + 1, after);
    expect(caught).toBeGreaterThan(0.25);
    expect(caught).toBeLessThan(0.6);
    // 追赶结束后按解析曲线继续渐进：0.25 + 0.35 × approachFraction(age)。
    expect(caught).toBeCloseTo(0.25 + 0.35 * approachFraction(PROGRESS_CATCH_UP_MS + 1), 8);
  });

  it('非游标项完成（progress 涨、seq 不变）同样快速追踪且单调', () => {
    const motion = new ProgressMotion();
    const s0 = state({ progress: 0, nextProgress: 0.2, milestoneSeq: 0 });
    motion.observe(1000, s0);
    const shownBefore = motion.sample(2000, s0);

    // 另一个权重 0.1 的资源完成：done 0→0.1，游标不变（cursor 仍占 0.2）。
    const s1 = state({ progress: 0.1, nextProgress: 0.3, milestoneSeq: 0, loaded: 1 });
    motion.observe(2000, s1);
    expect(motion.sample(2000, s1)).toBeCloseTo(shownBefore, 10);
    const mid = motion.sample(2000 + PROGRESS_CATCH_UP_MS / 2, s1);
    expect(mid).toBeGreaterThan(shownBefore);
    const caught = motion.sample(2000 + PROGRESS_CATCH_UP_MS + 1, s1);
    expect(caught).toBeGreaterThan(0.1);
    expect(caught).toBeLessThan(0.3);
  });

  it('同一 tick 连续多个完成事件不回退、不越过最终下一里程碑', () => {
    const motion = new ProgressMotion();
    const s0 = state({ progress: 0, nextProgress: 0.2, milestoneSeq: 0 });
    motion.observe(1000, s0);
    const v0 = motion.sample(1500, s0);
    const s1 = state({ progress: 0.2, nextProgress: 0.5, milestoneSeq: 1, loaded: 1 });
    motion.observe(1500, s1);
    const s2 = state({ progress: 0.5, nextProgress: 0.75, milestoneSeq: 2, loaded: 2 });
    motion.observe(1500, s2);
    let prev = motion.sample(1500, s2);
    expect(prev).toBeCloseTo(v0, 10);
    for (let dt = 16; dt <= 300; dt += 16) {
      const shown = motion.sample(1500 + dt, s2);
      expect(shown).toBeGreaterThanOrEqual(prev);
      expect(shown).toBeLessThan(0.75);
      prev = shown;
    }
    expect(prev).toBeGreaterThan(0.5);
  });
});

describe('ProgressMotion · 完成/就绪/重置/异常', () => {
  it('ready 后快速涨到 1（之后显示 100%）', () => {
    const motion = new ProgressMotion();
    const s0 = state({ progress: 0.5, nextProgress: 0.75, milestoneSeq: 1, loaded: 2 });
    motion.observe(1000, s0);
    const before = motion.sample(2000, s0);
    const ready = state({ phase: 'ready', progress: 1, nextProgress: 1, loaded: 3 });
    motion.observe(2000, ready);
    expect(motion.sample(2000, ready)).toBeCloseTo(before, 10);
    expect(motion.sample(2000 + PROGRESS_CATCH_UP_MS / 2, ready)).toBeLessThan(1);
    const done = motion.sample(2000 + PROGRESS_CATCH_UP_MS, ready);
    expect(done).toBe(1);
    expect(progressPercent(done, 'ready')).toBe(100);
  });

  it('新批次重置为 0；缓存命中批次（起始 progress=1）180ms 内快进 0→1', () => {
    const motion = new ProgressMotion();
    const first = state({ progress: 0.4, nextProgress: 0.6, milestoneSeq: 1 });
    motion.observe(1000, first);
    motion.sample(1500, first);
    expect(motion.sample(1500, first)).toBeGreaterThan(0);

    const cacheHit = state({ progress: 1, nextProgress: 1, milestoneSeq: 0, startedAt: 5000 });
    motion.observe(5000, cacheHit);
    expect(motion.sample(5000, cacheHit)).toBe(0);
    const mid = motion.sample(5000 + PROGRESS_CATCH_UP_MS / 2, cacheHit);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(motion.sample(5000 + PROGRESS_CATCH_UP_MS, cacheHit)).toBe(1);

    const nextBatch = state({ progress: 0, nextProgress: 0.1, milestoneSeq: 0, startedAt: 9000 });
    motion.observe(9000, nextBatch);
    expect(motion.sample(9000, nextBatch)).toBe(0);
  });

  it('可选资源失败跳过游标时保持平台不回退', () => {
    const motion = new ProgressMotion();
    const s0 = state({ progress: 0, nextProgress: 0.2, milestoneSeq: 0 });
    motion.observe(1000, s0);
    const before = motion.sample(100_000, s0);
    expect(before).toBeGreaterThan(0.19);
    const failed = state({ progress: 0, nextProgress: 0.1, milestoneSeq: 1 });
    motion.observe(100_000, failed);
    expect(motion.sample(100_000, failed)).toBe(before);
    expect(motion.sample(100_000 + PROGRESS_CATCH_UP_MS + 1, failed)).toBeGreaterThanOrEqual(before);
  });

  it('error 返回真实进度（停止渐进），idle 返回 0', () => {
    const motion = new ProgressMotion();
    expect(motion.sample(1000, state({ phase: 'idle' }))).toBe(0);
    const err = state({ phase: 'error', progress: 0.42, error: 'boom' });
    expect(motion.sample(5000, err)).toBe(0.42);
  });
});
