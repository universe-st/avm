/**
 * 坤宁宫地图数据包 · 剧本与触发规则。
 *
 * - scripts：
 *   - `KUNNING_SCRIPT` 的 16 段（opening → gatePass，外加 gateEdictRejected），逐拍原样转换
 *     （台词拍保 `line`，画面拍保 `cue` token）；
 *   - 5 份废稿彩蛋 `draft-1..draft-5`（`KUNNING_DRAFT_DIALOGUES` 每组 2 句）；
 *   - 3 条顺序软门控短提示 `sequence-*`（`KUNNING_SEQUENCE_HINTS`）；
 * - triggers：以 `event` 字段为入口的 16 段播报 + 代表性 set-state 写入（openingSeen / eavesdropSeen /
 *   edictClue / barrierSeen / gateInterrogated / breakoutSeen / fountainSolvedSeen /
 *   hasWitnessedTransformation / completed）与三场战斗（battle.ch01.kunning / .gate / .boss）。
 *
 * 注：运行期的软顺序门控（`kunningGuidePlan` / 追踪箭头 / 交互优先级）仍由场景与
 * `src/map/core/kunning-guide-plan.ts` 判定；本表把「何时播哪段」先结构化，Phase 3 接入时按事件消费。
 */
import type { DialogueLine } from '../../story/dialogue';
import type { BeatDef, MapStoryDef, ScriptDef, TriggerRuleDef } from '../../explore/types';
import {
  KUNNING_DRAFT_DIALOGUES,
  KUNNING_SCRIPT,
  KUNNING_SCRIPT_IDS,
  KUNNING_SEQUENCE_HINTS,
} from '../../story/ch01-kunning';

function lineBeats(prefix: string, lines: readonly DialogueLine[]): BeatDef[] {
  return lines.map((line, index) => ({ id: `${prefix}-${index + 1}`, line }));
}

/**
 * 源剧本 id → 合法剧本 id（`ID_PATTERN` 只允许小写字母/数字/连字符；
 * 源模块的 camelCase id 如 `gateUnmasked` 在这里统一转 kebab-case）。
 */
export const KUNNING_SCRIPT_ID_BY_SOURCE: Readonly<Record<string, string>> = {
  gateUnmasked: 'gate-unmasked',
  gateInterrogate: 'gate-interrogate',
  gateRetreat: 'gate-retreat',
  escapeReturn: 'escape-return',
  edictPile: 'edict-pile',
  clueFound: 'clue-found',
  fountainIntro: 'fountain-intro',
  fountainSolved: 'fountain-solved',
  bossTalkA: 'boss-talk-a',
  bossTalkB: 'boss-talk-b',
  bossFinish: 'boss-finish',
  gatePass: 'gate-pass',
  gateEdictRejected: 'gate-edict-rejected',
};

const KUNNING_SCRIPTS: Record<string, ScriptDef> = {};

for (const sourceId of KUNNING_SCRIPT_IDS) {
  const segment = KUNNING_SCRIPT[sourceId];
  const id = KUNNING_SCRIPT_ID_BY_SOURCE[sourceId] ?? sourceId;
  const beats: BeatDef[] = [];
  for (const beat of segment.beats) {
    if (beat.line !== undefined) beats.push({ id: beat.id, line: beat.line });
    else if (beat.cue !== undefined) beats.push({ id: beat.id, cue: beat.cue });
  }
  if (beats.length === 0) continue;
  KUNNING_SCRIPTS[id] = { id, beats };
}

KUNNING_DRAFT_DIALOGUES.forEach((lines, index) => {
  const id = `draft-${index + 1}`;
  const beats = lineBeats(id, lines);
  if (beats.length > 0) KUNNING_SCRIPTS[id] = { id, beats };
});

const SEQUENCE_HINT_SCRIPTS: readonly [string, readonly DialogueLine[]][] = [
  ['sequence-inner-before-gate', KUNNING_SEQUENCE_HINTS.innerBeforeGate],
  ['sequence-eavesdrop-before-breakout', KUNNING_SEQUENCE_HINTS.eavesdropBeforeBreakout],
  ['sequence-eavesdrop-before-barrier', KUNNING_SEQUENCE_HINTS.eavesdropBeforeBarrier],
];
for (const [id, lines] of SEQUENCE_HINT_SCRIPTS) {
  const beats = lineBeats(id, lines);
  if (beats.length > 0) KUNNING_SCRIPTS[id] = { id, beats };
}

/** 坤宁宫真实剧本表（16 段主剧本 + 5 废稿 + 3 顺序提示）。 */
export const KUNNING_SCRIPTS_MAP: Readonly<Record<string, ScriptDef>> = KUNNING_SCRIPTS;

const KUNNING_TRIGGERS: readonly TriggerRuleDef[] = [
  {
    id: 'kunning-opening',
    when: { field: 'openingSeen', eq: false },
    do: [
      { type: 'play-script', script: 'opening' },
      { type: 'set-state', key: 'openingSeen', value: true },
    ],
    once: true,
    priority: 100,
  },
  {
    id: 'kunning-gate-unmasked',
    when: { field: 'event', eq: 'kunning-gate-unmasked' },
    do: { type: 'play-script', script: 'gate-unmasked' },
    once: true,
  },
  {
    id: 'kunning-gate-interrogate',
    when: { field: 'event', eq: 'kunning-gate-interrogate' },
    do: [
      { type: 'play-script', script: 'gate-interrogate' },
      { type: 'set-state', key: 'gateInterrogated', value: true },
    ],
    once: true,
  },
  {
    id: 'kunning-gate-retreat',
    when: { field: 'event', eq: 'kunning-gate-retreat' },
    do: { type: 'play-script', script: 'gate-retreat' },
    once: true,
  },
  {
    id: 'kunning-escape-return',
    when: { field: 'event', eq: 'kunning-escape-return' },
    do: [
      { type: 'play-script', script: 'escape-return' },
      { type: 'set-state', key: 'breakoutSeen', value: true },
    ],
    once: true,
  },
  {
    id: 'kunning-barrier',
    when: { field: 'event', eq: 'kunning-barrier' },
    do: [
      { type: 'play-script', script: 'barrier' },
      { type: 'set-state', key: 'barrierSeen', value: true },
    ],
    once: true,
  },
  {
    id: 'kunning-eavesdrop',
    when: { field: 'event', eq: 'kunning-eavesdrop' },
    do: [
      { type: 'play-script', script: 'eavesdrop' },
      { type: 'set-state', key: 'eavesdropSeen', value: true },
    ],
    once: true,
  },
  {
    id: 'kunning-edict-pile',
    when: { field: 'event', eq: 'kunning-edict-pile' },
    do: { type: 'play-script', script: 'edict-pile' },
    once: true,
  },
  {
    id: 'kunning-clue-found',
    when: { field: 'event', eq: 'kunning-clue-found' },
    do: [
      { type: 'play-script', script: 'clue-found' },
      { type: 'set-state', key: 'edictClue', value: true },
    ],
    once: true,
  },
  ...KUNNING_DRAFT_DIALOGUES.map((_, index): TriggerRuleDef => ({
    id: `kunning-draft-${index + 1}`,
    when: { field: 'event', eq: `kunning-draft-${index + 1}` },
    do: { type: 'play-script', script: `draft-${index + 1}` },
  })),
  {
    id: 'kunning-fountain-intro',
    when: {
      all: [
        { field: 'edictClue', eq: true },
        { field: 'lionIntroSeen', eq: false },
        { field: 'event', eq: 'kunning-fountain-init' },
      ],
    },
    do: [
      { type: 'play-script', script: 'fountain-intro' },
      { type: 'set-state', key: 'lionIntroSeen', value: true },
    ],
    once: true,
  },
  {
    id: 'kunning-fountain-solved',
    when: {
      all: [
        { field: 'edictClue', eq: true },
        { field: 'fountainSolvedSeen', eq: false },
        { computed: 'lionsAligned', eq: true },
      ],
    },
    do: [
      { type: 'play-script', script: 'fountain-solved' },
      { type: 'set-state', key: 'fountainSolvedSeen', value: true },
    ],
    once: true,
  },
  {
    id: 'kunning-boss-talk-a',
    when: { field: 'event', eq: 'kunning-boss-start' },
    do: { type: 'play-script', script: 'boss-talk-a' },
    once: true,
  },
  {
    id: 'kunning-boss-talk-b',
    when: { field: 'event', eq: 'kunning-boss-turn' },
    do: { type: 'play-script', script: 'boss-talk-b' },
    once: true,
  },
  {
    id: 'kunning-boss-finish',
    when: {
      all: [
        { field: 'bossDefeated', eq: true },
        { field: 'hasWitnessedTransformation', eq: false },
      ],
    },
    do: [
      { type: 'play-script', script: 'boss-finish' },
      { type: 'set-state', key: 'hasWitnessedTransformation', value: true },
    ],
    once: true,
  },
  {
    id: 'kunning-gate-pass',
    when: { field: 'event', eq: 'kunning-yangxin-pass' },
    do: [
      { type: 'play-script', script: 'gate-pass' },
      { type: 'set-state', key: 'completed', value: true },
    ],
    once: true,
  },
  {
    id: 'kunning-gate-edict-rejected',
    when: { field: 'event', eq: 'kunning-gate-edict-rejected' },
    do: { type: 'play-script', script: 'gate-edict-rejected' },
  },
  {
    id: 'kunning-hint-inner-before-gate',
    when: { field: 'event', eq: 'kunning-hint-inner-before-gate' },
    do: { type: 'play-script', script: 'sequence-inner-before-gate' },
  },
  {
    id: 'kunning-hint-eavesdrop-before-breakout',
    when: { field: 'event', eq: 'kunning-hint-eavesdrop-before-breakout' },
    do: { type: 'play-script', script: 'sequence-eavesdrop-before-breakout' },
  },
  {
    id: 'kunning-hint-eavesdrop-before-barrier',
    when: { field: 'event', eq: 'kunning-hint-eavesdrop-before-barrier' },
    do: { type: 'play-script', script: 'sequence-eavesdrop-before-barrier' },
  },
  {
    id: 'kunning-encounter',
    when: { field: 'event', eq: 'kunning-encounter' },
    do: { type: 'battle', battleId: 'battle.ch01.kunning', returnPoint: 'spawn' },
  },
  {
    id: 'kunning-gate-breakout',
    when: { field: 'event', eq: 'kunning-gate-breakout' },
    do: { type: 'battle', battleId: 'battle.ch01.kunning.gate', returnPoint: 'southWestSafe' },
  },
  {
    id: 'kunning-boss-battle',
    when: {
      all: [
        { field: 'event', eq: 'kunning-boss-start' },
        { computed: 'lionsAligned', eq: true },
        { field: 'bossDefeated', eq: false },
      ],
    },
    do: { type: 'battle', battleId: 'battle.ch01.kunning.boss', returnPoint: 'bossDefeatRespawn' },
  },
];

/** 坤宁宫 MapStoryDef（16 段主剧本 + 5 废稿 + 3 提示 + 代表性触发规则）。 */
export const KUNNING_STORY: MapStoryDef = {
  scripts: KUNNING_SCRIPTS_MAP,
  triggers: KUNNING_TRIGGERS,
};
