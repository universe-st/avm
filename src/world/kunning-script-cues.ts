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

// ------------------------------------------------------------------ 废谕门岗被拒（纯逻辑 latch）

export interface KunningEdictRejectInput {
  readonly edictClue: boolean;
  readonly jiangfeiForm: boolean;
  readonly bossDefeated: boolean;
  /** 玩家正顶着太监等伪装身份（伪装者照旧走 `gateInterrogate` 原盘问逻辑）。 */
  readonly disguised: boolean;
  /** 是否已进入养心殿偏门触发区。 */
  readonly inRange: boolean;
  /** 对话 / 菜单 / 地图 / 突围 / 盘问 / 转场等世界冻结态。 */
  readonly busy: boolean;
  /** 该段是否已经播过一次（落盘标志 `edictRejectedSeen`）：只首次触发，之后不再重播。 */
  readonly rejectedSeen: boolean;
}

/**
 * 是否此刻触发 `gateEdictRejected`（纯函数，不修改任何状态）。
 * 通过时由调用方写入 `edictRejectedSeen = true` 并播放该段；**绝不写 `gateInterrogated`**。
 * 只在第一次到访触发一次，之后无论靠近还是按交互都不再重播。
 */
export function shouldTriggerKunningEdictRejected(input: KunningEdictRejectInput): boolean {
  if (!input.edictClue || input.jiangfeiForm || input.bossDefeated) return false;
  if (input.disguised || input.busy || !input.inRange) return false;
  if (input.rejectedSeen) return false;
  return true;
}
