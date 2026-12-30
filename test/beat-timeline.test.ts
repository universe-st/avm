import { describe, expect, it } from 'vitest';
import {
  BeatTimeline,
  buildBeatTimelineSteps,
  buildLinesOnlySteps,
  type BeatTimelineBeat,
} from '../src/story/beat-timeline';
import type { DialogueLine } from '../src/story/dialogue';

function line(text: string): DialogueLine {
  return { speaker: '旁白', text };
}

type Cue = 'a' | 'b' | 'zero' | 'merged';

describe('BeatTimeline 通用时间线', () => {
  it('buildBeatTimelineSteps 合并连续台词、按 isParallelNext 合并 cue，并记录全局行号与 hold', () => {
    const beats: BeatTimelineBeat<Cue>[] = [
      { id: 'c1', cue: 'a' },
      { id: 'c2', cue: 'merged' },
      { id: 'l1', line: line('一') },
      { id: 'l2', line: line('二') },
      { id: 'c3', cue: 'zero' },
      { id: 'l3', line: line('三') },
    ];
    const steps = buildBeatTimelineSteps(beats, {
      timingForBeat: (cue) => ({
        holdMs: cue === 'a' ? 100 : cue === 'merged' ? 300 : cue === 'zero' ? 0 : 50,
        reducedHoldMs: cue === 'a' ? 30 : cue === 'merged' ? 60 : 10,
      }),
      isParallelNext: (prev, next) => prev === 'a' && next === 'merged',
    });
    expect(steps[0]).toEqual({
      kind: 'cue-group',
      beatIds: ['c1', 'c2'],
      cues: ['a', 'merged'],
      holdMs: 300,
      reducedHoldMs: 60,
    });
    expect(steps[1]).toMatchObject({ kind: 'lines', beatIds: ['l1', 'l2'], firstScriptLineIndex: 0 });
    expect(steps[2]).toEqual({
      kind: 'cue-group',
      beatIds: ['c3'],
      cues: ['zero'],
      holdMs: 0,
      reducedHoldMs: 10,
    });
    expect(steps[3]).toMatchObject({ kind: 'lines', beatIds: ['l3'], firstScriptLineIndex: 2 });
  });

  it('start/tick/fastForwardCue/notifyLinesComplete/finishNow 语义与 done 幂等', () => {
    const steps = buildBeatTimelineSteps<Cue>(
      [{ id: 'c1', cue: 'a' }, { id: 'l1', line: line('一') }, { id: 'c2', cue: 'b' }],
      { timingForBeat: () => ({ holdMs: 100, reducedHoldMs: 20 }) },
    );
    const tl = new BeatTimeline(steps, { reduced: true });
    expect(tl.isFinished).toBe(false);
    expect(tl.start()).toEqual([{ type: 'cues', beatIds: ['c1'], cues: ['a'], holdMs: 20 }]);
    expect(tl.isCueStep).toBe(true);
    expect(tl.cueProgress()).toBe(0);
    expect(tl.tick(10)).toEqual([]);
    expect(tl.cueProgress()).toBe(0.5);
    expect(tl.tick(10)).toEqual([
      { type: 'lines', beatIds: ['l1'], lines: [line('一')], firstScriptLineIndex: 0 },
    ]);
    expect(tl.isCueStep).toBe(false);
    expect(tl.fastForwardCue()).toEqual([]);
    expect(tl.notifyLinesComplete()).toEqual([
      { type: 'cues', beatIds: ['c2'], cues: ['b'], holdMs: 20 },
    ]);
    expect(tl.finishNow()).toEqual([{ type: 'done' }]);
    expect(tl.finishNow()).toEqual([]);
    expect(tl.start()).toEqual([]);
    expect(tl.isFinished).toBe(true);
  });

  it('零停留 cue 同帧链入下一步；buildLinesOnlySteps 产出纯台词步', () => {
    const tl = new BeatTimeline([
      { kind: 'cue-group', beatIds: ['z'], cues: ['zero'], holdMs: 0, reducedHoldMs: 0 },
      ...buildLinesOnlySteps([line('一')]),
    ]);
    expect(tl.start()).toEqual([
      { type: 'cues', beatIds: ['z'], cues: ['zero'], holdMs: 0 },
      { type: 'lines', beatIds: [], lines: [line('一')], firstScriptLineIndex: 0 },
    ]);
    expect(buildLinesOnlySteps([])).toEqual([]);
  });
});
