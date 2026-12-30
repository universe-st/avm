/**
 * 通用剧本「节拍时间线」（无 Phaser 纯逻辑，AGENTS 规则 11 / 17）。
 *
 * 地图无关的状态机：把 beat 序列摊平成时间线步序列，场景按返回的 directive 驱动
 * `DialoguePlayer` 与画面 cue。时间线本身不引用任何地图专属常量/类型：
 * - 连续台词合并为一个 `lines` 步，继续交给 `DialoguePlayer` 打字机/分页/立绘归约；
 * - 纯 cue 拍作为独立步骤按原顺序播放，停留时长由调用方给的 `timingForBeat` 决定；
 * - 是否把相邻 cue 合并为同一「同构图组合」由调用方给的 `isParallelNext` 判定；
 * - 零停留 cue 拍执行后同帧链入下一步；
 * - 整段「跳过」走 `finishNow()` → 只发一次 `done`（幂等收尾，表现 cue 不补播），
 *   点击快进 `fastForwardCue()` 只结束当前这一拍。
 *
 * 坤宁宫的 cue 时长表、并行白名单与 beat 覆盖在 `src/world/kunning-beat-timeline.ts` 里作为数据薄包装。
 */

import type { DialogueLine } from './dialogue';

export interface BeatTimelineCueTiming {
  readonly holdMs: number;
  readonly reducedHoldMs: number;
}

/** 一拍：一句台词，或一段纯画面 cue（cue 类型由调用方的 `Cue` 泛型决定）。 */
export interface BeatTimelineBeat<Cue extends string = string> {
  readonly id: string;
  readonly line?: DialogueLine;
  readonly cue?: Cue;
}

export interface BeatTimelineCueGroupStep<Cue extends string = string> {
  readonly kind: 'cue-group';
  readonly beatIds: readonly string[];
  readonly cues: readonly Cue[];
  readonly holdMs: number;
  readonly reducedHoldMs: number;
}

export interface BeatTimelineLinesStep {
  readonly kind: 'lines';
  readonly beatIds: readonly string[];
  readonly lines: readonly DialogueLine[];
  /** 该组第一句在整段 `lines` 里的下标（用于 history / scriptLog 对齐全局行号）。 */
  readonly firstScriptLineIndex: number;
}

export type BeatTimelineStep<Cue extends string = string> =
  | BeatTimelineCueGroupStep<Cue>
  | BeatTimelineLinesStep;

export type BeatTimelineDirective<Cue extends string = string> =
  | {
      readonly type: 'cues';
      readonly beatIds: readonly string[];
      readonly cues: readonly Cue[];
      readonly holdMs: number;
    }
  | {
      readonly type: 'lines';
      readonly beatIds: readonly string[];
      readonly lines: readonly DialogueLine[];
      readonly firstScriptLineIndex: number;
    }
  | { readonly type: 'done' };

export interface BeatTimelineBuildOptions<Cue extends string = string> {
  /** 每个 cue 拍的自然停留时长（reduced-motion 取 `reducedHoldMs`）。 */
  readonly timingForBeat: (cue: Cue, beatId: string) => BeatTimelineCueTiming;
  /** 是否允许 `prevCue` 接着并入包含它的上一个 cue 组（默认不合并）。 */
  readonly isParallelNext?: (prevCue: Cue, nextCue: Cue) => boolean;
}

/**
 * 按 beats 原顺序摊平成时间线步序列：
 * 连续台词合为 `lines` 组，纯 cue 拍按 `isParallelNext` 决定是否并入上一个紧邻 cue 组。
 */
export function buildBeatTimelineSteps<Cue extends string>(
  beats: readonly BeatTimelineBeat<Cue>[],
  options: BeatTimelineBuildOptions<Cue>,
): readonly BeatTimelineStep<Cue>[] {
  const steps: BeatTimelineStep<Cue>[] = [];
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

  for (const beat of beats) {
    if (beat.line) {
      if (!pendingLines) pendingLines = { beatIds: [], lines: [] };
      pendingLines.beatIds.push(beat.id);
      pendingLines.lines.push(beat.line);
      continue;
    }
    if (!beat.cue) continue;
    flushLines();
    const cue = beat.cue;
    const timing = options.timingForBeat(cue, beat.id);
    const prev = steps[steps.length - 1];
    const lastPrevCue = prev && prev.kind === 'cue-group' ? prev.cues[prev.cues.length - 1] : undefined;
    if (
      prev &&
      prev.kind === 'cue-group' &&
      lastPrevCue !== undefined &&
      options.isParallelNext?.(lastPrevCue, cue) === true
    ) {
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

/** 把一段自定义台词包成纯台词步（用于短对话重看/提示，共用同一收尾）。 */
export function buildLinesOnlySteps(lines: readonly DialogueLine[]): readonly BeatTimelineLinesStep[] {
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

export interface BeatTimelineOptions {
  readonly reduced?: boolean;
}

/** 纯逻辑时间线状态机：场景只按返回的 directive 列表驱动 `DialoguePlayer` / cue 视觉。 */
export class BeatTimeline<Cue extends string = string> {
  readonly steps: readonly BeatTimelineStep<Cue>[];
  private readonly reduced: boolean;
  private cursor = -1;
  private cueElapsed = 0;
  private doneEmitted = false;

  constructor(steps: readonly BeatTimelineStep<Cue>[], options: BeatTimelineOptions = {}) {
    this.steps = steps;
    this.reduced = options.reduced === true;
  }

  get currentStep(): BeatTimelineStep<Cue> | null {
    return this.steps[this.cursor] ?? null;
  }

  get isCueStep(): boolean {
    return this.currentStep?.kind === 'cue-group';
  }

  get isFinished(): boolean {
    return this.doneEmitted;
  }

  /** 当前 cue 拍的播放进度 0..1（供多阶段动作分镜逐阶段演出读取）。 */
  cueProgress(): number {
    const step = this.currentStep;
    if (!step || step.kind !== 'cue-group') return 0;
    const hold = this.effectiveHoldMs(step);
    if (hold <= 0) return 1;
    return Math.min(1, Math.max(0, this.cueElapsed / hold));
  }

  start(): BeatTimelineDirective<Cue>[] {
    if (this.doneEmitted) return [];
    this.cursor = 0;
    this.cueElapsed = 0;
    return this.enterCurrent();
  }

  /** 世界帧推进：只在纯画面 cue 拍计时，播满自动进下一步。 */
  tick(dtMs: number): BeatTimelineDirective<Cue>[] {
    if (this.doneEmitted || dtMs <= 0) return [];
    const step = this.currentStep;
    if (!step || step.kind !== 'cue-group') return [];
    const hold = this.effectiveHoldMs(step);
    this.cueElapsed += dtMs;
    if (hold > 0 && this.cueElapsed < hold) return [];
    return this.advanceToNext();
  }

  /** 当前 `lines` 组自然播完（`DialoguePlayer` complete）：进下一个时间线步。 */
  notifyLinesComplete(): BeatTimelineDirective<Cue>[] {
    if (this.doneEmitted) return [];
    const step = this.currentStep;
    if (!step || step.kind !== 'lines') return [];
    return this.advanceToNext();
  }

  /** 玩家在纯画面 cue 拍点击/按键：只快进当前这一拍进入下一拍，不跳整段。 */
  fastForwardCue(): BeatTimelineDirective<Cue>[] {
    if (this.doneEmitted || !this.isCueStep) return [];
    return this.advanceToNext();
  }

  /** 整段跳过或收尾：只发一次 `done`，由场景统一幂等收尾（不补播表现 cue）。 */
  finishNow(): BeatTimelineDirective<Cue>[] {
    if (this.doneEmitted) return [];
    this.doneEmitted = true;
    return [{ type: 'done' }];
  }

  private effectiveHoldMs(step: BeatTimelineCueGroupStep<Cue>): number {
    return this.reduced ? step.reducedHoldMs : step.holdMs;
  }

  private advanceToNext(): BeatTimelineDirective<Cue>[] {
    this.cursor += 1;
    this.cueElapsed = 0;
    return this.enterCurrent();
  }

  private enterCurrent(): BeatTimelineDirective<Cue>[] {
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
    const directives: BeatTimelineDirective<Cue>[] = [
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
