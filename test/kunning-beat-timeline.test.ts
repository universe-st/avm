import { describe, expect, it } from 'vitest';
import {
  KUNNING_SCRIPT,
  KUNNING_SCRIPT_IDS,
  type KunningScriptSegment,
} from '../src/story/ch01-kunning';
import {
  buildKunningTimelineSteps,
  KunningBeatTimeline,
} from '../src/world/kunning-beat-timeline';

/** 模拟场景消费 directive（不依赖 Phaser）：自然播放所有步，可选在第 N 拍提前快进或整段跳过。 */
function simulate(opts: {
  segment: KunningScriptSegment;
  reduced?: boolean;
  fastForwardAtCueSteps?: ReadonlySet<number>;
  skipAfterDirectives?: number;
}) {
  const timeline = new KunningBeatTimeline(opts.segment, { reduced: opts.reduced });
  const cueOrder: string[] = [];
  const lineOrder: string[] = [];
  const cueBatches: string[][] = [];
  let directiveCount = 0;
  let doneCount = 0;
  let skipped = false;

  const consume = (directives: ReturnType<KunningBeatTimeline['start']>) => {
    for (const d of directives) {
      if (d.type === 'done') {
        doneCount += 1;
        continue;
      }
      directiveCount += 1;
      if (d.type === 'cues') {
        cueBatches.push([...d.cues]);
        for (const c of d.cues) cueOrder.push(c);
      } else {
        for (const l of d.lines) lineOrder.push(l.text);
      }
      if (
        opts.skipAfterDirectives !== undefined &&
        !skipped &&
        directiveCount >= opts.skipAfterDirectives
      ) {
        skipped = true;
        consume(timeline.finishNow());
        return;
      }
    }
  };

  consume(timeline.start());
  let guard = 0;
  while (!timeline.isFinished && guard++ < 500) {
    if (timeline.isCueStep) {
      const idx = cueBatches.length - 1;
      if (opts.fastForwardAtCueSteps?.has(idx)) {
        consume(timeline.fastForwardCue());
        continue;
      }
      consume(timeline.tick(timeline.currentStep?.kind === 'cue-group' ? 10_000 : 16));
    } else {
      // DialoguePlayer 自然播完本组
      consume(timeline.notifyLinesComplete());
    }
  }
  return { cueOrder, cueBatches, lineOrder, doneCount, directiveCount, finished: timeline.isFinished, skipped };
}

describe('坤宁宫剧本节拍时间线（纯逻辑）', () => {
  it('全部 16 段：所有台词与所有 cue 按 beats 原顺序一个不丢、不重复，且只发一次 done', () => {
    for (const id of KUNNING_SCRIPT_IDS) {
      const seg = KUNNING_SCRIPT[id];
      const r = simulate({ segment: seg });
      expect(r.finished, id).toBe(true);
      expect(r.doneCount, id).toBe(1);
      expect(r.lineOrder, `${id} lines`).toEqual(seg.lines.map((l) => l.text));
      expect(r.cueOrder, `${id} cues`).toEqual(seg.cues);
    }
  });

  it('4-B 四个分镜与跑/定身严格串行、分先后进入不同 cue 拍，绝不压在下一行前同帧齐发', () => {
    const steps = buildKunningTimelineSteps(KUNNING_SCRIPT.fountainSolved);
    const cueSteps = steps.filter((s) => s.kind === 'cue-group');
    // waterConverge / barrierShatter / doorOpen 是三个独立 cue 步（不在并行白名单）
    const cueLists = cueSteps.map((s) => (s.kind === 'cue-group' ? s.cues : []));
    expect(cueLists[0]).toEqual(['water-converge']);
    expect(cueLists[1]).toEqual(['barrier-shatter']);
    expect(cueLists[2]).toEqual(['door-open']);
    // jiangfei-run 与 jiangfei-freeze 各自独立成拍，run 步排在 freeze 步之前、且 freeze 在 line2 之前
    const runIdx = steps.findIndex((s) => s.kind === 'cue-group' && s.cues.includes('jiangfei-run' as never));
    const freezeIdx = steps.findIndex((s) => s.kind === 'cue-group' && s.cues.includes('jiangfei-freeze' as never));
    expect(runIdx).toBeGreaterThanOrEqual(0);
    expect(freezeIdx).toBe(runIdx + 1);
    expect(steps[freezeIdx + 1]?.kind).toBe('lines');
    // guardsRush 在全部台词之后（在末尾作为正式 cue 拍播放而不是同步弹完台词直接进战）
    const rushIdx = steps.findIndex((s) => s.kind === 'cue-group' && s.cues.includes('guards-rush' as never));
    expect(rushIdx).toBe(steps.length - 1);
    expect(steps[rushIdx]?.kind === 'cue-group' && steps[rushIdx].holdMs).toBeGreaterThan(800);
  });

  it('并行白名单只合并指定组合（行礼+收枪、显影+狮位），不影响 4-B 的三连分镜', () => {
    const gpSteps = buildKunningTimelineSteps(KUNNING_SCRIPT.gatePass);
    const bowSteps = gpSteps.filter((s) => s.kind === 'cue-group' && s.cues.includes('bow-yield' as never));
    expect(bowSteps.length).toBe(1);
    expect(bowSteps[0]?.kind === 'cue-group' && bowSteps[0].cues.includes('spears-down' as never)).toBe(true);

    const introSteps = buildKunningTimelineSteps(KUNNING_SCRIPT.fountainIntro);
    const first = introSteps[0];
    expect(first?.kind).toBe('cue-group');
    expect(first?.kind === 'cue-group' && first.cues.length).toBe(2);
  });

  it('点击快进只结束当前 cue 拍、后续分镜与台词照常完整走完', () => {
    // 快进第 0、1 个 cue 拍，其余自然计时
    const r = simulate({
      segment: KUNNING_SCRIPT.fountainSolved,
      fastForwardAtCueSteps: new Set([0, 1]),
    });
    expect(r.finished).toBe(true);
    expect(r.cueOrder).toEqual(KUNNING_SCRIPT.fountainSolved.cues);
    expect(r.lineOrder).toEqual(KUNNING_SCRIPT.fountainSolved.lines.map((l) => l.text));
  });

  it('在任意时间点整段跳过：done 只发一次、幂等不继续发后续 cue 或台词、reduced 时长缩短也能走通', () => {
    const total = simulate({ segment: KUNNING_SCRIPT.fountainSolved }).directiveCount;
    expect(total).toBeGreaterThan(4);
    for (let cut = 1; cut <= total; cut += 1) {
      const r = simulate({ segment: KUNNING_SCRIPT.fountainSolved, skipAfterDirectives: cut });
      expect(r.skipped, `cut=${cut}`).toBe(true);
      expect(r.doneCount, `cut=${cut}`).toBe(1);
      expect(r.finished).toBe(true);
    }
    const reduced = simulate({ segment: KUNNING_SCRIPT.bossFinish, reduced: true });
    expect(reduced.finished).toBe(true);
    expect(reduced.cueOrder).toEqual(['boss-transform']);
    expect(reduced.lineOrder).toHaveLength(4);
  });

  it('台词与 beats 的一致性在各段全局行号偏移上正确', () => {
    const steps = buildKunningTimelineSteps(KUNNING_SCRIPT.clueFound);
    const lineSteps = steps.filter((s) => s.kind === 'lines');
    // clueFound 3 句连成一组，之后 waterMurmur+poolReveal 尾部 cue 收尾（系统黄字已删除）
    expect(lineSteps).toHaveLength(1);
    const group = lineSteps[0];
    expect(group?.kind).toBe('lines');
    expect(group?.kind === 'lines' && group.firstScriptLineIndex).toBe(0);
    expect(group?.kind === 'lines' && group.lines.length).toBe(3);
    expect(group?.kind === 'lines' && group.lines.every((line) => line.systemNote !== true)).toBe(true);
    expect(steps[steps.length - 1]?.kind).toBe('cue-group');
  });
});
