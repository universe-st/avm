/**
 * timed-response：限时应答 / 限时接话窗口的纯逻辑与 ExploreFeature 声明。
 *
 * 通用部分：窗口读数唯一来源（TimerEvent.getRemaining）、超时重试次数、超时 +1 疑心；
 * Phaser 模态/计时器运行时在 `timed-response-runtime.ts`。
 */
import type { ExploreFeature, FeatureContext, FeatureRuntime } from '../../types';
import {
  applyFollowAnswer,
  followTurnsEarly,
  type FollowSuspicionState,
} from '../../../story/ch01-kitchen-follow';
import {
  configObject,
  minimalRuntime,
  optionalNonNegativeNumber,
} from './config';

export interface TimedResponseFeatureConfig {
  readonly windowMs: number;
  readonly maxSuspicion: number;
  readonly words: readonly string[];
  readonly secondWindowMs?: number;
  readonly flightWindowMs?: number;
}

export function parseTimedResponseConfig(raw: unknown): TimedResponseFeatureConfig {
  const input = configObject(raw, 'timed-response');
  const windowMs = input.windowMs;
  if (typeof windowMs !== 'number' || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new Error('timed-response: windowMs 必须是正数');
  }
  const maxSuspicion = input.maxSuspicion;
  if (typeof maxSuspicion !== 'number' || !Number.isFinite(maxSuspicion) || maxSuspicion <= 0) {
    throw new Error('timed-response: maxSuspicion 必须是正数');
  }
  if (!Array.isArray(input.words) || input.words.length === 0) {
    throw new Error('timed-response: words 必须是非空字符串数组');
  }
  const words: string[] = [];
  for (const word of input.words) {
    if (typeof word !== 'string' || word.trim().length === 0) {
      throw new Error('timed-response: words 元素必须是非空字符串');
    }
    words.push(word);
  }
  const secondWindowMs = optionalNonNegativeNumber(input, 'secondWindowMs', 'timed-response');
  const flightWindowMs = optionalNonNegativeNumber(input, 'flightWindowMs', 'timed-response');
  return {
    windowMs,
    maxSuspicion,
    words,
    ...(secondWindowMs === undefined ? {} : { secondWindowMs }),
    ...(flightWindowMs === undefined ? {} : { flightWindowMs }),
  };
}

/** 计时器读数 → 进度条剩余毫秒（唯一来源，不另算 elapsed）。 */
export function countdownRemainingMs(timer: { getRemaining(): number } | null): number {
  return timer ? Math.max(0, timer.getRemaining()) : 0;
}

/** 限时窗口超时后的重试决策：最后一次没接住才算失败。 */
export function timedAttemptExhausted(attempt: number, maxAttempts = 2): boolean {
  return attempt >= maxAttempts;
}

/** 超时/应答统一走同一份疑心状态（任一应声都行，超时 +1）。 */
export function applyResponseSuspicion(
  state: FollowSuspicionState,
  missed: boolean,
): FollowSuspicionState {
  return applyFollowAnswer(state, missed);
}

/** 疑心是否已经推到提前进场阈值。 */
export function responseTriggersEarly(suspicion: number): boolean {
  return followTurnsEarly(suspicion);
}

export const timedResponseFeature: ExploreFeature<TimedResponseFeatureConfig> = {
  id: 'timed-response',
  title: '限时应答窗口',
  parseConfig: parseTimedResponseConfig,
  create(ctx: FeatureContext, cfg: TimedResponseFeatureConfig): FeatureRuntime {
    return minimalRuntime(ctx, 'timed-response', () => ({
      windowMs: cfg.windowMs,
      maxSuspicion: cfg.maxSuspicion,
      words: cfg.words.length,
      secondWindowMs: cfg.secondWindowMs ?? null,
      flightWindowMs: cfg.flightWindowMs ?? null,
    }));
  },
};
