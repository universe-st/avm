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

/** 「带无玺废谕去养心殿被拒」主动按交互重看的内存冷却（不写存档、不占 `gateInterrogated`）。 */
export const KUNNING_EDICT_REJECT_COOLDOWN_MS = 45_000;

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
  readonly nowMs: number;
  /** 上次播放时间（`init()` 或离开触发区重新武装时复位为 `-1`）。 */
  readonly lastRejectedAtMs: number;
  /** 玩家主动按交互键查看：允许在冷却结束后重看；缺省为自动靠近（本次到访只播一次）。 */
  readonly forceInteract?: boolean;
}

/**
 * 是否此刻触发 `gateEdictRejected`（纯函数，不修改任何状态）。
 * 通过时由调用方记录 `lastRejectedAtMs = nowMs` 并播放该段；**绝不写 `gateInterrogated`**。
 * 自动靠近只在每次到访触发一次，绝不站桩每 15 秒循环重播打断玩家。
 */
export function shouldTriggerKunningEdictRejected(input: KunningEdictRejectInput): boolean {
  if (!input.edictClue || input.jiangfeiForm || input.bossDefeated) return false;
  if (input.disguised || input.busy || !input.inRange) return false;
  if (input.lastRejectedAtMs < 0) return true;
  if (input.forceInteract !== true) return false;
  return input.nowMs - input.lastRejectedAtMs >= KUNNING_EDICT_REJECT_COOLDOWN_MS;
}
