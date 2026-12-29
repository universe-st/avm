import type { KunningCue, KunningScriptSegment } from '../story/ch01-kunning';

export interface KunningCuePlan {
  /** 第 i 句台词显示之前要播的 cue（含仅 cue、无台词拍累积下来的）。 */
  readonly cuesBeforeLine: readonly (readonly KunningCue[])[];
  /** 最后一句台词之后、剧本收尾时要播的 cue。 */
  readonly trailingCues: readonly KunningCue[];
}

/**
 * 把 `KUNNING_SCRIPT` 的 beats 流按「台词行」摊平成 cue 计划（纯逻辑）。
 * 唯一真值仍是 `src/story/ch01-kunning.ts`：场景不按段名硬编码 cue 顺序。
 */
export function planKunningSegment(segment: Pick<KunningScriptSegment, 'beats' | 'lines'>): KunningCuePlan {
  const before: KunningCue[][] = segment.lines.map(() => []);
  let pending: KunningCue[] = [];
  let lineIndex = 0;
  for (const beat of segment.beats) {
    if (beat.cue) pending.push(beat.cue);
    if (beat.line) {
      if (lineIndex < before.length) before[lineIndex] = pending.slice();
      pending = [];
      lineIndex += 1;
    }
  }
  return { cuesBeforeLine: before, trailingCues: pending };
}

/** 所有 cue 的去重清单（护栏/调试快照用）。 */
export function kunningCueIds(segment: Pick<KunningScriptSegment, 'beats'>): KunningCue[] {
  const out: KunningCue[] = [];
  for (const beat of segment.beats) {
    if (beat.cue && !out.includes(beat.cue)) out.push(beat.cue);
  }
  return out;
}
