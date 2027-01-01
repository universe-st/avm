/**
 * 坤宁宫剧本「节拍时间线」（无 Phaser 纯逻辑，AGENTS 规则 11 / 17）。
 *
 * 通用状态机在 `src/story/beat-timeline.ts` 的 `BeatTimeline`；本文件只保留坤宁宫专属数据：
 * - `KUNNING_PARALLEL_CUE_PAIRS`：允许并行的「同构图组合 cue」白名单；
 * - `KUNNING_CUE_TIMING` / `KUNNING_BEAT_HOLD_OVERRIDES`：各 cue / 具体 beat 的停留时长；
 * - `buildKunningTimelineSteps`：按坤宁宫节拍把 `segment.beats` 摊平成时间线步；
 * - `KunningBeatTimeline`：`BeatTimeline<KunningCue>` 的薄包装，构造器接受 segment 或 steps。
 *
 * 原有全部导出（类型与值）保持不变，场景/测试无需改动。
 */

import { KUNNING_CUES, type KunningCue, type KunningScriptSegment } from '../story/ch01-kunning';
import {
  BeatTimeline,
  buildBeatTimelineSteps,
  type BeatTimelineDirective,
  type BeatTimelineOptions,
  type BeatTimelineStep,
} from '../story/beat-timeline';

export { buildLinesOnlySteps } from '../story/beat-timeline';

export type KunningTimelineStep = BeatTimelineStep<KunningCue>;

export type KunningTimelineDirective = BeatTimelineDirective<KunningCue>;

/** 允许前后相邻并行的「同构图组合 cue」白名单（按 `[前一 cue, 后一 cue]` 精确匹配）。 */
export const KUNNING_PARALLEL_CUE_PAIRS: readonly (readonly [KunningCue, KunningCue])[] = [
  [KUNNING_CUES.poolReveal, KUNNING_CUES.lionTurn],
  [KUNNING_CUES.waterMurmur, KUNNING_CUES.poolReveal],
  [KUNNING_CUES.bowYield, KUNNING_CUES.spearsDown],
];

interface CueTiming {
  readonly holdMs: number;
  readonly reducedHoldMs: number;
}

/** 蒋妃步行出场拍的唯一时长真值（正常步行时长 / reduced 短拍），场景走位也从此取。 */
export const KUNNING_JIANGFEI_RUN_TIMING: CueTiming = { holdMs: 4800, reducedHoldMs: 350 };

/** 各 cue 分镜自然停留时长（reduced-motion 缩短停留，但状态和剧情不丢）。 */
export const KUNNING_CUE_TIMING: Readonly<Partial<Record<KunningCue, CueTiming>>> = {
  [KUNNING_CUES.edictCloseup]: { holdMs: 360, reducedHoldMs: 120 },
  [KUNNING_CUES.flashbackWarm]: { holdMs: 260, reducedHoldMs: 100 },
  [KUNNING_CUES.flashbackShatter]: { holdMs: 460, reducedHoldMs: 140 },
  [KUNNING_CUES.clueCloseup]: { holdMs: 160, reducedHoldMs: 60 },
  [KUNNING_CUES.waterMurmur]: { holdMs: 0, reducedHoldMs: 0 },
  [KUNNING_CUES.poolReveal]: { holdMs: 1250, reducedHoldMs: 350 },
  [KUNNING_CUES.lionTurn]: { holdMs: 900, reducedHoldMs: 220 },
  [KUNNING_CUES.openEyes]: { holdMs: 1450, reducedHoldMs: 400 },
  [KUNNING_CUES.waterConverge]: { holdMs: 1350, reducedHoldMs: 400 },
  [KUNNING_CUES.barrierShatter]: { holdMs: 1150, reducedHoldMs: 350 },
  [KUNNING_CUES.doorOpen]: { holdMs: 1250, reducedHoldMs: 380 },
  // 4-B 蒋妃从正殿内门一路走到玩家面前（邮件 uid=296）：正常模式整拍都是连续步行
  // （起步停顿 300ms + 走位 + 拍尾余量 120ms = holdMs，见 `kunning-jiangfei-walk.ts`），
  // reduced 模式不播走位、直接在落点就位，仍保留 350ms 的短拍。
  [KUNNING_CUES.jiangfeiRun]: KUNNING_JIANGFEI_RUN_TIMING,
  [KUNNING_CUES.jiangfeiFreeze]: { holdMs: 750, reducedHoldMs: 220 },
  [KUNNING_CUES.guardsRush]: { holdMs: 1500, reducedHoldMs: 350 },
  [KUNNING_CUES.bossTransform]: { holdMs: 4300, reducedHoldMs: 900 },
  [KUNNING_CUES.bowYield]: { holdMs: 680, reducedHoldMs: 200 },
  [KUNNING_CUES.spearsDown]: { holdMs: 680, reducedHoldMs: 200 },
  [KUNNING_CUES.gateOpenGold]: { holdMs: 950, reducedHoldMs: 280 },
  [KUNNING_CUES.fadeWhite]: { holdMs: 950, reducedHoldMs: 300 },
  [KUNNING_CUES.eavesdropSilhouette]: { holdMs: 720, reducedHoldMs: 220 },
  [KUNNING_CUES.resolveGrip]: { holdMs: 600, reducedHoldMs: 180 },
  [KUNNING_CUES.guardsSurge]: { holdMs: 650, reducedHoldMs: 200 },
  [KUNNING_CUES.retreatSwirl]: { holdMs: 560, reducedHoldMs: 180 },
  [KUNNING_CUES.gateCrossSpear]: { holdMs: 520, reducedHoldMs: 160 },
};

/** 按具体 beat id 覆盖停留时长（例如同 cue token 用在纸堆特写与情书特写两处）。 */
export const KUNNING_BEAT_HOLD_OVERRIDES: Readonly<Record<string, CueTiming>> = {
  'edictPile-cue-pages': { holdMs: 420, reducedHoldMs: 120 },
};

const DEFAULT_CUE_TIMING: CueTiming = { holdMs: 450, reducedHoldMs: 140 };

/** 取某 cue 的停留时长唯一入口（缺失时统一回落默认拍长，不再由调用方各写一份魔法数）。 */
export function kunningCueTiming(cue: KunningCue): CueTiming {
  return KUNNING_CUE_TIMING[cue] ?? DEFAULT_CUE_TIMING;
}

function timingForBeat(cue: KunningCue, beatId: string): CueTiming {
  return (
    KUNNING_BEAT_HOLD_OVERRIDES[beatId] ??
    KUNNING_CUE_TIMING[cue] ?? { holdMs: 450, reducedHoldMs: 140 }
  );
}

function isParallelNext(prevCue: KunningCue, nextCue: KunningCue): boolean {
  return KUNNING_PARALLEL_CUE_PAIRS.some(([a, b]) => a === prevCue && b === nextCue);
}

/**
 * 按 `segment.beats` 原顺序摊平成时间线步序列：
 * 连续台词合为 `lines` 组，纯 cue 拍按白名单决定是否并入上一个紧邻 cue 组。
 */
export function buildKunningTimelineSteps(segment: KunningScriptSegment): readonly KunningTimelineStep[] {
  return buildBeatTimelineSteps<KunningCue>(segment.beats, {
    timingForBeat,
    isParallelNext,
  });
}

export interface KunningBeatTimelineOptions extends BeatTimelineOptions {
  readonly reduced?: boolean;
}

/** 坤宁宫时间线：通用 `BeatTimeline<KunningCue>` 的薄包装（构造器接受 segment 或已摊平的 steps）。 */
export class KunningBeatTimeline extends BeatTimeline<KunningCue> {
  constructor(
    source: KunningScriptSegment | readonly KunningTimelineStep[],
    options: KunningBeatTimelineOptions = {},
  ) {
    super(
      Array.isArray(source)
        ? (source as readonly KunningTimelineStep[])
        : buildKunningTimelineSteps(source as KunningScriptSegment),
      options,
    );
  }
}
