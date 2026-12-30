/**
 * 御膳房地图数据包 · 剧本与触发规则。
 *
 * - scripts：`KITCHEN_NODES` 的 11 个节点 + 跟随/应答/看飞机各段真实台词（全部来自
 *   `src/story/ch01-kitchen.ts` / `ch01-kitchen-follow.ts`，逐句转成 LineBeatDef）；
 * - triggers：以 `event` 字段为入口的代表性规则（场景在 Phase 3 接入时按这些事件名发信号）。
 *
 * 说明：御膳房是线性五幕流程，真正的幕/子阶段判定目前仍是场景运行期状态（`phase`、
 * `hidden`、`suspicion` 等，不落盘）。这里把可声明的触发规则先结构化；持久状态只有
 * `explored`（见 state.ts）。
 */
import type { DialogueLine } from '../../story/dialogue';
import { KITCHEN_NODES } from '../../story/ch01-kitchen';
import {
  FETCH_FOOD_LINES,
  FLIGHT_EXIT_LINES,
  FLIGHT_KILL_LINES,
  FLIGHT_MISS_LINE,
  FLIGHT_WIN_LINES,
  FOLLOW_BEATS,
  FOLLOW_GUARD_LINES,
  FOLLOW_START_LINES,
  flightArrivalLines,
} from '../../story/ch01-kitchen-follow';
import type {
  BeatDef,
  MapStoryDef,
  ScriptDef,
  TriggerRuleDef,
} from '../../explore/types';

function lineBeats(prefix: string, lines: readonly DialogueLine[]): BeatDef[] {
  return lines.map((line, index) => ({
    id: `${prefix}-${index + 1}`,
    line,
  }));
}

function pushScript(
  scripts: Record<string, ScriptDef>,
  id: string,
  beats: readonly BeatDef[],
  once?: boolean,
): void {
  if (beats.length === 0) return;
  scripts[id] = {
    id,
    beats,
    ...(once === undefined ? {} : { once }),
  };
}

const KITCHEN_SCRIPTS: Record<string, ScriptDef> = {};

// 11 个节点（intro / expelled / gate / pair-enter / stove-arrive / stove / takedown /
// takedown-talk / backdoor / stove-loot / gate-repeat）。
for (const node of Object.values(KITCHEN_NODES)) {
  pushScript(KITCHEN_SCRIPTS, node.id, lineBeats(node.id, node.lines), node.id === 'intro');
}

// 跟随老麦：起身 / 端菜 / 到门卫 / 三处应答（问句 + 应声/超时分支）。
pushScript(KITCHEN_SCRIPTS, 'follow-start', lineBeats('follow-start', FOLLOW_START_LINES));
pushScript(KITCHEN_SCRIPTS, 'fetch-food', lineBeats('fetch-food', FETCH_FOOD_LINES));
pushScript(KITCHEN_SCRIPTS, 'follow-guard', lineBeats('follow-guard', FOLLOW_GUARD_LINES));
for (const beat of FOLLOW_BEATS) {
  pushScript(KITCHEN_SCRIPTS, `${beat.id}-ask`, lineBeats(`${beat.id}-ask`, [beat.ask]));
  pushScript(
    KITCHEN_SCRIPTS,
    `${beat.id}-reply`,
    lineBeats(`${beat.id}-reply`, [...beat.reply, ...beat.closer]),
  );
  pushScript(
    KITCHEN_SCRIPTS,
    `${beat.id}-timeout`,
    lineBeats(`${beat.id}-timeout`, [...beat.timeout, ...beat.closer]),
  );
}

// 看飞机（第五幕）：到达（按疑心 0 / 未提前的基准句）/ 失手 / 得手 / 击杀变身 / 离场。
pushScript(KITCHEN_SCRIPTS, 'flight-arrive', lineBeats('flight-arrive', flightArrivalLines(0, false)));
pushScript(KITCHEN_SCRIPTS, 'flight-miss', lineBeats('flight-miss', [FLIGHT_MISS_LINE]));
pushScript(KITCHEN_SCRIPTS, 'flight-win', lineBeats('flight-win', FLIGHT_WIN_LINES));
pushScript(KITCHEN_SCRIPTS, 'flight-kill', lineBeats('flight-kill', FLIGHT_KILL_LINES));
pushScript(KITCHEN_SCRIPTS, 'flight-exit', lineBeats('flight-exit', FLIGHT_EXIT_LINES));

/** 御膳房真实剧本表（key 即 ScriptDef.id）。 */
export const KITCHEN_SCRIPTS_MAP: Readonly<Record<string, ScriptDef>> = KITCHEN_SCRIPTS;

const KITCHEN_TRIGGERS: readonly TriggerRuleDef[] = [
  {
    id: 'kitchen-intro',
    when: { field: 'event', eq: 'kitchen-intro' },
    do: { type: 'play-script', script: 'intro' },
    once: true,
    priority: 100,
  },
  {
    id: 'kitchen-gate',
    when: { field: 'event', eq: 'kitchen-gate' },
    do: { type: 'play-script', script: 'gate' },
    once: true,
  },
  {
    id: 'kitchen-gate-repeat',
    when: { field: 'event', eq: 'kitchen-gate-repeat' },
    do: { type: 'play-script', script: 'gate-repeat' },
  },
  {
    id: 'kitchen-pair-enter',
    when: { field: 'event', eq: 'kitchen-pair-enter' },
    do: { type: 'play-script', script: 'pair-enter' },
    once: true,
  },
  {
    id: 'kitchen-stove-arrive',
    when: { field: 'event', eq: 'kitchen-stove-arrive' },
    do: { type: 'play-script', script: 'stove-arrive' },
    once: true,
  },
  {
    id: 'kitchen-haystack',
    when: { field: 'event', eq: 'kitchen-haystack' },
    do: { type: 'play-script', script: 'stove' },
    once: true,
  },
  {
    id: 'kitchen-takedown',
    when: { field: 'event', eq: 'kitchen-takedown' },
    do: [
      { type: 'play-script', script: 'takedown' },
      { type: 'play-script', script: 'takedown-talk' },
    ],
    once: true,
  },
  {
    id: 'kitchen-fetch-food',
    when: { field: 'event', eq: 'kitchen-fetch-food' },
    do: [
      { type: 'play-script', script: 'fetch-food' },
      { type: 'play-script', script: 'follow-start' },
    ],
    once: true,
  },
  {
    id: 'kitchen-follow-guard',
    when: { field: 'event', eq: 'kitchen-follow-guard' },
    do: { type: 'play-script', script: 'follow-guard' },
    once: true,
  },
  ...FOLLOW_BEATS.map((beat): TriggerRuleDef => ({
    id: `kitchen-${beat.id}-ask`,
    when: { field: 'event', eq: `kitchen-${beat.id}-ask` },
    do: { type: 'play-script', script: `${beat.id}-ask` },
    once: true,
  })),
  ...FOLLOW_BEATS.map((beat): TriggerRuleDef => ({
    id: `kitchen-${beat.id}-timeout`,
    when: { field: 'event', eq: `kitchen-${beat.id}-timeout` },
    do: { type: 'play-script', script: `${beat.id}-timeout` },
    once: true,
  })),
  {
    id: 'kitchen-flight-arrive',
    when: { field: 'event', eq: 'kitchen-flight-arrive' },
    do: { type: 'play-script', script: 'flight-arrive' },
  },
  {
    id: 'kitchen-flight-miss',
    when: { field: 'event', eq: 'kitchen-flight-miss' },
    do: { type: 'play-script', script: 'flight-miss' },
  },
  {
    id: 'kitchen-flight-win',
    when: { field: 'event', eq: 'kitchen-flight-win' },
    do: { type: 'play-script', script: 'flight-win' },
    once: true,
  },
  {
    id: 'kitchen-flight-kill',
    when: { field: 'event', eq: 'kitchen-flight-kill' },
    do: { type: 'play-script', script: 'flight-kill' },
    once: true,
  },
  {
    id: 'kitchen-flight-exit',
    when: { field: 'event', eq: 'kitchen-flight-exit' },
    do: { type: 'play-script', script: 'flight-exit' },
  },
  {
    id: 'kitchen-backdoor',
    when: { field: 'event', eq: 'kitchen-backdoor' },
    do: { type: 'play-script', script: 'backdoor' },
  },
  {
    id: 'kitchen-stove-loot',
    when: { field: 'event', eq: 'kitchen-stove-loot' },
    do: { type: 'play-script', script: 'stove-loot' },
    once: true,
  },
  {
    id: 'kitchen-expelled',
    when: { field: 'event', eq: 'kitchen-expelled' },
    do: { type: 'play-script', script: 'expelled' },
    once: true,
  },
  {
    id: 'kitchen-encounter',
    when: { field: 'event', eq: 'kitchen-caught' },
    do: { type: 'battle', battleId: 'battle.ch01.kitchen', returnPoint: 'spawn' },
  },
];

/** 御膳房 MapStoryDef（剧本 + 代表性触发规则）。 */
export const KITCHEN_STORY: MapStoryDef = {
  scripts: KITCHEN_SCRIPTS_MAP,
  triggers: KITCHEN_TRIGGERS,
};
