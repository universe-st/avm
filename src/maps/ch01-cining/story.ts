/**
 * 慈宁宫地图数据包 · 剧本与触发规则。
 *
 * - scripts：
 *   - `opening`：`CINING_OPENING_BEATS` 28 拍（含每拍 cues，逐拍转成 cue + line 拍）；
 *   - 引导段：`CINING_GUIDE_SCRIPTS` 的 17 段（g1 / g2go / g2 / g3w / g3wr / g4wFirst / g4wSecond /
 *     g3e / g3eKey / g4eFirst / g4eSecond / observe / forwardBlock / g5 / g6 / g7 / g8），逐句转 beat；
 * - triggers：以 `event` 字段为入口的代表性规则（G 系列由 `nextCiningGuide` 在运行期判定，
 *   Phase 3 场景接入后按事件名发信号）；事件名与播报段一一对应。
 */
import type { DialogueLine } from '../../story/dialogue';
import type { BeatDef, MapStoryDef, ScriptDef, TriggerRuleDef } from '../../explore/types';
import { CINING_OPENING_BEATS } from '../../story/ch01-cining-opening';
import { CINING_GUIDE_SCRIPTS } from '../../story/ch01-cining-guide';

function lineBeats(prefix: string, lines: readonly DialogueLine[]): BeatDef[] {
  return lines.map((line, index) => ({ id: `${prefix}-${index + 1}`, line }));
}

function openingBeats(): BeatDef[] {
  const beats: BeatDef[] = [];
  for (const beat of CINING_OPENING_BEATS) {
    beat.cues.forEach((cue, index) => {
      beats.push({ id: `${beat.id}-cue-${index + 1}`, cue });
    });
    beats.push({ id: beat.id, line: beat.line });
  }
  return beats;
}

/** 引导段 key → 合法剧本 id（`ID_PATTERN` 只允许小写字母/数字/连字符）。 */
const CINING_SCRIPT_ID_BY_KEY: Readonly<Record<string, string>> = {
  g4wFirst: 'g4w-first',
  g4wSecond: 'g4w-second',
  g3eKey: 'g3e-key',
  g4eFirst: 'g4e-first',
  g4eSecond: 'g4e-second',
  forwardBlock: 'forward-block',
};

const CINING_SCRIPTS: Record<string, ScriptDef> = {
  opening: { id: 'opening', beats: openingBeats(), once: true },
};

for (const [key, lines] of Object.entries(CINING_GUIDE_SCRIPTS)) {
  const id = CINING_SCRIPT_ID_BY_KEY[key] ?? key;
  const beats = lineBeats(id, lines);
  if (beats.length === 0) continue;
  CINING_SCRIPTS[id] = { id, beats };
}

/** 引导段 key → 剧本 id（供场景/测试按 `CINING_GUIDE_SCRIPTS` 的 key 取规范化后的 id）。 */
export { CINING_SCRIPT_ID_BY_KEY };

/** 慈宁宫真实剧本表（opening + 引导 17 段）。 */
export const CINING_SCRIPTS_MAP: Readonly<Record<string, ScriptDef>> = CINING_SCRIPTS;

const CINING_TRIGGERS: readonly TriggerRuleDef[] = [
  {
    id: 'cining-opening',
    when: { field: 'openingSeen', eq: false },
    do: [
      { type: 'play-script', script: 'opening' },
      { type: 'set-state', key: 'openingSeen', value: true },
    ],
    once: true,
    priority: 100,
  },
  {
    id: 'cining-g1',
    when: { field: 'event', eq: 'cining-g1' },
    do: { type: 'play-script', script: 'g1' },
    once: true,
  },
  {
    id: 'cining-g2go',
    when: { field: 'event', eq: 'cining-g2go' },
    do: { type: 'play-script', script: 'g2go' },
    once: true,
  },
  {
    id: 'cining-g2',
    when: { field: 'event', eq: 'cining-g2' },
    do: { type: 'play-script', script: 'g2' },
    once: true,
  },
  {
    id: 'cining-g3w',
    when: { field: 'event', eq: 'mirror-rejected' },
    do: { type: 'play-script', script: 'g3w' },
    once: true,
  },
  {
    id: 'cining-g3wr',
    when: { field: 'event', eq: 'cining-g3wr' },
    do: { type: 'play-script', script: 'g3wr' },
    once: true,
  },
  {
    id: 'cining-g3e',
    when: { field: 'event', eq: 'lock-rejected' },
    do: { type: 'play-script', script: 'g3e' },
    once: true,
  },
  {
    id: 'cining-g3e-key',
    when: { field: 'event', eq: 'cining-g3e-key' },
    do: { type: 'play-script', script: 'g3e-key' },
    once: true,
  },
  {
    id: 'cining-g4w-first',
    when: {
      all: [
        { field: 'event', eq: 'cining-g4w' },
        { field: 'westDoor', eq: true },
        { field: 'westBridge', eq: true },
        { field: 'eastBridge', eq: false },
      ],
    },
    do: { type: 'play-script', script: 'g4w-first' },
    once: true,
    priority: 10,
  },
  {
    id: 'cining-g4w-second',
    when: {
      all: [
        { field: 'event', eq: 'cining-g4w' },
        { field: 'westDoor', eq: true },
        { field: 'westBridge', eq: true },
        { field: 'eastBridge', eq: true },
      ],
    },
    do: { type: 'play-script', script: 'g4w-second' },
    once: true,
    priority: 10,
  },
  {
    id: 'cining-g4e-first',
    when: {
      all: [
        { field: 'event', eq: 'cining-g4e' },
        { field: 'eastDoor', eq: true },
        { field: 'eastBridge', eq: true },
        { field: 'westBridge', eq: false },
      ],
    },
    do: { type: 'play-script', script: 'g4e-first' },
    once: true,
    priority: 10,
  },
  {
    id: 'cining-g4e-second',
    when: {
      all: [
        { field: 'event', eq: 'cining-g4e' },
        { field: 'eastDoor', eq: true },
        { field: 'eastBridge', eq: true },
        { field: 'westBridge', eq: true },
      ],
    },
    do: { type: 'play-script', script: 'g4e-second' },
    once: true,
    priority: 10,
  },
  {
    id: 'cining-g5',
    when: { field: 'event', eq: 'cining-g5' },
    do: { type: 'play-script', script: 'g5' },
    once: true,
  },
  {
    id: 'cining-g6',
    when: { field: 'event', eq: 'cining-g6' },
    do: { type: 'play-script', script: 'g6' },
    once: true,
  },
  {
    id: 'cining-g7',
    when: { field: 'event', eq: 'cining-g7' },
    do: { type: 'play-script', script: 'g7' },
    once: true,
  },
  {
    id: 'cining-g8',
    when: { field: 'event', eq: 'cining-g8' },
    do: [
      { type: 'play-script', script: 'g8' },
      { type: 'set-state', key: 'completed', value: true },
    ],
    once: true,
  },
  {
    id: 'cining-observe',
    when: { field: 'event', eq: 'cining-observe' },
    do: { type: 'play-script', script: 'observe' },
  },
  {
    id: 'cining-forward-block',
    when: { field: 'event', eq: 'cining-forward-block' },
    do: { type: 'play-script', script: 'forward-block' },
  },
  {
    id: 'cining-encounter',
    when: { field: 'event', eq: 'cining-encounter' },
    do: { type: 'battle', battleId: 'battle.ch01.cining', returnPoint: 'spawn' },
  },
];

/** 慈宁宫 MapStoryDef（opening + 引导 17 段 + 代表性触发规则）。 */
export const CINING_STORY: MapStoryDef = {
  scripts: CINING_SCRIPTS_MAP,
  triggers: CINING_TRIGGERS,
};
