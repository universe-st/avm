import { describe, expect, it } from 'vitest';
import {
  EXPOSURE_DECAY,
  EXPOSURE_GRACE_MS,
  EXPOSURE_MAX,
  EXPOSURE_POSTURE,
  EXPOSURE_RATE_CAP,
  exposureGainRate,
  exposureRatio,
  exposureStage,
  initialExposure,
  isExposureFull,
  stepExposure,
} from '../src/map/core/exposure';

const tick = (state: ReturnType<typeof initialExposure>, input: { seenBy: number; proximity?: number; posture?: number }, times = 1, dtMs = 100) => {
  let next = state;
  for (let i = 0; i < times; i += 1) {
    next = stepExposure(next, {
      seenBy: input.seenBy,
      proximity: input.proximity,
      posture: input.posture ?? EXPOSURE_POSTURE.walk,
      dtMs,
    });
  }
  return next;
};

describe('地图级警觉度', () => {
  it('被一只怪盯住时按距离涨，不会一步到顶', () => {
    const near = exposureGainRate({ seenBy: 1, proximity: 1, posture: 1 });
    const far = exposureGainRate({ seenBy: 1, proximity: 0, posture: 1 });
    expect(near).toBeGreaterThan(far);
    const afterOneSecond = tick(initialExposure(), { seenBy: 1, proximity: 1 }, 10);
    expect(afterOneSecond.value).toBeCloseTo(near, 5);
    expect(afterOneSecond.value).toBeLessThan(EXPOSURE_MAX);
  });

  it('多只怪同时盯有总速上限，不会瞬满', () => {
    expect(exposureGainRate({ seenBy: 9, proximity: 1, posture: 1 })).toBe(EXPOSURE_RATE_CAP);
    const full = tick(initialExposure(), { seenBy: 9, proximity: 1 }, 10);
    expect(full.value).toBeCloseTo(EXPOSURE_RATE_CAP, 5);
  });

  it('潜行只是减半，躲藏/伪装完全不涨', () => {
    const walk = exposureGainRate({ seenBy: 1, proximity: 1, posture: EXPOSURE_POSTURE.walk });
    const sneak = exposureGainRate({ seenBy: 1, proximity: 1, posture: EXPOSURE_POSTURE.sneak });
    expect(sneak).toBeCloseTo(walk * EXPOSURE_POSTURE.sneak, 6);
    expect(exposureGainRate({ seenBy: 3, proximity: 1, posture: EXPOSURE_POSTURE.hidden })).toBe(0);
    const hidden = tick(initialExposure(), { seenBy: 3, posture: EXPOSURE_POSTURE.hidden }, 10);
    expect(hidden.value).toBe(0);
  });

  it('脱视线先走宽限再按固定速度衰减', () => {
    const raised = tick(initialExposure(), { seenBy: 1, proximity: 1 }, 20);
    expect(raised.value).toBeGreaterThan(0);
    const graceTicks = Math.ceil(EXPOSURE_GRACE_MS / 100) - 1;
    const inGrace = tick(raised, { seenBy: 0 }, graceTicks);
    expect(inGrace.value).toBeCloseTo(raised.value, 6);
    const afterDecay = tick(inGrace, { seenBy: 0 }, 10);
    expect(afterDecay.value).toBeCloseTo(
      Math.max(0, raised.value - EXPOSURE_DECAY),
      5,
    );
  });

  it('满格只由 value 决定，分档/进度条给 HUD 用', () => {
    const state = tick(initialExposure(), { seenBy: 4, proximity: 1 }, 40);
    expect(state.value).toBe(EXPOSURE_MAX);
    expect(isExposureFull(state)).toBe(true);
    expect(exposureRatio(state)).toBe(1);
    expect(exposureStage(state)).toBe('critical');
    expect(exposureStage({ value: 0, unseenMs: 0 })).toBe('calm');
    expect(exposureStage({ value: 30, unseenMs: 0 })).toBe('nervous');
    expect(exposureStage({ value: 60, unseenMs: 0 })).toBe('alert');
  });
});