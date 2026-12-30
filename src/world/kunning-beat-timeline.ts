/**
 * 坤宁宫剧本「节拍时间线」（无 Phaser 纯逻辑，AGENTS 规则 11 / 17）。
 *
 * 解决旧 `planKunningSegment` 把连续纯 cue 压到下一行同帧齐发、导致 `run`/`freeze` 同毫秒、
 * 开场/水汇/碎门/随从全部叠在一瞬间的问题：
 * - **台词连续段**合并为一个 `lines` 步，继续交给 `DialoguePlayer` 打字机/分页/立绘归约；
 * - **纯画面 cue 拍**作为独立步骤按 `segment.beats` 原顺序播放，停留 `holdMs` 后再进下一步；
 *   只有显式白名单的「同构图组合 cue」（如水系显影+狮位提示、行礼+收枪）才并行合并；
 * - 玩家可在某一分镜停留期间点屏/按交互键执行 `fastForwardCue()` **只快进当前这一拍**，
 *   整段「跳过」由场景走 `finishNow()` → 统一收尾（幂等状态归约，表现 cue 不补播）。
 */

import { KUNNING_CUES, type KunningCue, type KunningScriptSegment } from '../story/ch01-kunning';
import type { DialogueLine } from '../story/dialogue';

export type KunningTimelineStep =
  | {
      readonly kind: 'cue-group';
      readonly beatIds: readonly string[];
      readonly cues: readonly KunningCue[];
      readonly holdMs: number;
      readonly reducedHoldMs: number;
    }
  | {
      readonly kind: 'lines';
      readonly beatIds: readonly string[];
      readonly lines: readonly DialogueLine[];
      /** 该组第一句在 `segment.lines` 里的下标（用于 history / scriptLog 对齐全局行号）。 */
      readonly firstScriptLineIndex: number;
    };

export type KunningTimelineDirective =
  | {
      readonly type: 'cues';
      readonly beatIds: readonly string[];
      readonly cues: readonly KunningCue[];
      readonly holdMs: number;
    }
  | {
      readonly type: 'lines';
      readonly beatIds: readonly string[];
      readonly lines: readonly DialogueLine[];
      readonly firstScriptLineIndex: number;
    }
  | { readonly type: 'done' };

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
  [KUNNING_CUES.jiangfeiRun]: { holdMs: 1450, reducedHoldMs: 350 },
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
  const steps: KunningTimelineStep[] = [];
  let pendingLines: { beatIds: string[]; lines: DialogueLine[] } | null = null;
  let globalLineIndex = 0;

  const flushLines = (): void => {
    if (!pendingLines || pendingLines.lines.length === 0) {
      pendingLines = null;
      return;
    }
    steps.push({
      kind: 'lines',
      beatIds: pendingLines.beatIds,
      lines: pendingLines.lines,
      firstScriptLineIndex: globalLineIndex,
    });
    globalLineIndex += pendingLines.lines.length;
    pendingLines = null;
  };

  for (const beat of segment.beats) {
    if (beat.line) {
      if (!pendingLines) pendingLines = { beatIds: [], lines: [] };
      pendingLines.beatIds.push(beat.id);
      pendingLines.lines.push(beat.line);
      continue;
    }
    if (!beat.cue) continue;
    flushLines();
    const cue = beat.cue;
    const timing = timingForBeat(cue, beat.id);
    const prev = steps[steps.length - 1];
    const lastPrevCue = prev && prev.kind === 'cue-group' ? prev.cues[prev.cues.length - 1] : undefined;
    if (prev && prev.kind === 'cue-group' && lastPrevCue !== undefined && isParallelNext(lastPrevCue, cue)) {
      steps[steps.length - 1] = {
        kind: 'cue-group',
        beatIds: [...prev.beatIds, beat.id],
        cues: [...prev.cues, cue],
        holdMs: Math.max(prev.holdMs, timing.holdMs),
        reducedHoldMs: Math.max(prev.reducedHoldMs, timing.reducedHoldMs),
      };
    } else {
      steps.push({
        kind: 'cue-group',
        beatIds: [beat.id],
        cues: [cue],
        holdMs: timing.holdMs,
        reducedHoldMs: timing.reducedHoldMs,
      });
    }
  }
  flushLines();
  return steps;
}

/** 把一段自定义台词包成纯台词步（用于废稿重看/顺序拦截提示等临时短对话，共用同一收尾）。 */
export function buildLinesOnlySteps(lines: readonly DialogueLine[]): readonly KunningTimelineStep[] {
  if (lines.length === 0) return [];
  return [
    {
      kind: 'lines',
      beatIds: [],
      lines: [...lines],
      firstScriptLineIndex: 0,
    },
  ];
}

export interface KunningBeatTimelineOptions {
  readonly reduced?: boolean;
}

/** 纯逻辑时间线状态机：场景只按返回的 directive 列表驱动 `DialoguePlayer` / cue 视觉。 */
export class KunningBeatTimeline {
  readonly steps: readonly KunningTimelineStep[];
  private readonly reduced: boolean;
  private cursor = -1;
  private cueElapsed = 0;
  private doneEmitted = false;

  constructor(source: KunningScriptSegment | readonly KunningTimelineStep[], options: KunningBeatTimelineOptions = {}) {
    this.steps =
      Array.isArray(source)
        ? (source as readonly KunningTimelineStep[])
        : buildKunningTimelineSteps(source as KunningScriptSegment);
    this.reduced = options.reduced === true;
  }

  get currentStep(): KunningTimelineStep | null {
    return this.steps[this.cursor] ?? null;
  }

  get isCueStep(): boolean {
    return this.currentStep?.kind === 'cue-group';
  }

  get isFinished(): boolean {
    return this.doneEmitted;
  }

  /** 当前 cue 拍的播放进度 0..1（供多阶段动作分镜如 5-C 逐阶段演出读取）。 */
  cueProgress(): number {
    const step = this.currentStep;
    if (!step || step.kind !== 'cue-group') return 0;
    const hold = this.effectiveHoldMs(step);
    if (hold <= 0) return 1;
    return Math.min(1, Math.max(0, this.cueElapsed / hold));
  }

  start(): KunningTimelineDirective[] {
    if (this.doneEmitted) return [];
    this.cursor = 0;
    this.cueElapsed = 0;
    return this.enterCurrent();
  }

  /** 世界帧推进：只在纯画面 cue 拍计时，播满自动进下一步。 */
  tick(dtMs: number): KunningTimelineDirective[] {
    if (this.doneEmitted || dtMs <= 0) return [];
    const step = this.currentStep;
    if (!step || step.kind !== 'cue-group') return [];
    const hold = this.effectiveHoldMs(step);
    this.cueElapsed += dtMs;
    if (hold > 0 && this.cueElapsed < hold) return [];
    return this.advanceToNext();
  }

  /** 当前 `lines` 组自然播完（`DialoguePlayer` complete）：进下一个时间线步。 */
  notifyLinesComplete(): KunningTimelineDirective[] {
    if (this.doneEmitted) return [];
    const step = this.currentStep;
    if (!step || step.kind !== 'lines') return [];
    return this.advanceToNext();
  }

  /** 玩家在纯画面 cue 拍点击/按键：只快进当前这一拍进入下一拍，不跳整段。 */
  fastForwardCue(): KunningTimelineDirective[] {
    if (this.doneEmitted || !this.isCueStep) return [];
    return this.advanceToNext();
  }

  /** 整段跳过或收尾：只发一次 `done`，由场景统一幂等收尾（不补播表现 cue）。 */
  finishNow(): KunningTimelineDirective[] {
    if (this.doneEmitted) return [];
    this.doneEmitted = true;
    return [{ type: 'done' }];
  }

  private effectiveHoldMs(step: Extract<KunningTimelineStep, { kind: 'cue-group' }>): number {
    return this.reduced ? step.reducedHoldMs : step.holdMs;
  }

  private advanceToNext(): KunningTimelineDirective[] {
    this.cursor += 1;
    this.cueElapsed = 0;
    return this.enterCurrent();
  }

  private enterCurrent(): KunningTimelineDirective[] {
    if (this.doneEmitted) return [];
    const step = this.steps[this.cursor];
    if (!step) {
      this.doneEmitted = true;
      return [{ type: 'done' }];
    }
    if (step.kind === 'lines') {
      this.cueElapsed = 0;
      return [
        {
          type: 'lines',
          beatIds: step.beatIds,
          lines: step.lines,
          firstScriptLineIndex: step.firstScriptLineIndex,
        },
      ];
    }
    const holdMs = this.effectiveHoldMs(step);
    const directives: KunningTimelineDirective[] = [
      {
        type: 'cues',
        beatIds: step.beatIds,
        cues: step.cues,
        holdMs,
      },
    ];
    this.cueElapsed = 0;
    if (holdMs <= 0) {
      // 零停留 cue 拍：执行完立即同帧链入下一步，避免一帧空画面。
      this.cursor += 1;
      directives.push(...this.enterCurrent());
    }
    return directives;
  }
}
