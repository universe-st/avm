/**
 * 慈宁宫地图数据包 · 引导阶段表（GuideDef）。
 *
 * 条件/目标严格对齐 `ciningPuzzleStage`（`src/map/core/cining-puzzle.ts`）的优先级：
 * 完成 → 东院先开（东桥早于西线）→ 西花门 → 西半桥 → 东铃门 → 东半桥 → 四狮 → 北出口；
 * 前面再插「先到前面看看」`g2go` 阶段（`ciningForwardGuidePending` 为真时 HUD 固定目标，
 * 由 `ciningGuideObjective` 强制覆盖，见 `src/story/ch01-cining-guide.ts`）。
 *
 * 文案全部来自 `CINING_PUZZLE_OBJECTIVES` / `CINING_QUEST_DEFS` / `CINING_FORWARD_OBJECTIVE`。
 */
import type { GuideDef, StageDef } from '../../explore/types';
import { CINING_FORWARD_OBJECTIVE } from '../../story/ch01-cining-guide';
import {
  CINING_PUZZLE_OBJECTIVES,
  CINING_QUEST_DEFS,
  CINING_QUEST_IDS,
} from '../../story/cining-puzzle';

const q = CINING_QUEST_DEFS;

export const CINING_GUIDE: GuideDef = {
  stages: [
    {
      id: 'completed',
      when: { field: 'completed', eq: true },
      objective: CINING_PUZZLE_OBJECTIVES.done,
      questId: CINING_QUEST_IDS.done,
      questTitle: q[CINING_QUEST_IDS.done].title,
      target: { point: 'exit' },
      targetLabel: q[CINING_QUEST_IDS.exit].targetLabel as string,
    },
    {
      id: 'forward',
      when: { computed: 'forwardGuidePending', truthy: true },
      objective: CINING_FORWARD_OBJECTIVE,
      questId: 'q.cining.forward',
      questTitle: '慈宁宫 · 先到前面看看',
      target: { point: 'bridgeApproach' },
      targetLabel: '慈宁宫·断桥池',
    },
    {
      id: 'east-bridge',
      when: {
        any: [
          {
            all: [
              { field: 'westDoor', eq: false },
              { field: 'eastDoor', eq: true },
              { field: 'eastBridge', eq: false },
            ],
          },
          {
            all: [
              { field: 'westDoor', eq: true },
              { field: 'westBridge', eq: true },
              { field: 'eastDoor', eq: true },
              { field: 'eastBridge', eq: false },
            ],
          },
        ],
      },
      objective: CINING_PUZZLE_OBJECTIVES.eastBridge,
      questId: CINING_QUEST_IDS.eastBridge,
      questTitle: q[CINING_QUEST_IDS.eastBridge].title,
      target: { point: 'eastBridge' },
      targetLabel: q[CINING_QUEST_IDS.eastBridge].targetLabel as string,
    },
    {
      id: 'west-door',
      when: { field: 'westDoor', eq: false },
      objective: CINING_PUZZLE_OBJECTIVES.westDoor,
      questId: CINING_QUEST_IDS.westDoor,
      questTitle: q[CINING_QUEST_IDS.westDoor].title,
      target: { point: 'mirror' },
      targetLabel: q[CINING_QUEST_IDS.westDoor].targetLabel as string,
    },
    {
      id: 'west-bridge',
      when: { field: 'westBridge', eq: false },
      objective: CINING_PUZZLE_OBJECTIVES.westBridge,
      questId: CINING_QUEST_IDS.westBridge,
      questTitle: q[CINING_QUEST_IDS.westBridge].title,
      target: { point: 'westBridge' },
      targetLabel: q[CINING_QUEST_IDS.westBridge].targetLabel as string,
    },
    {
      id: 'east-door',
      when: { field: 'eastDoor', eq: false },
      objective: CINING_PUZZLE_OBJECTIVES.eastDoor,
      questId: CINING_QUEST_IDS.eastDoor,
      questTitle: q[CINING_QUEST_IDS.eastDoor].title,
      target: { point: 'lock' },
      targetLabel: q[CINING_QUEST_IDS.eastDoor].targetLabel as string,
    },
    {
      id: 'lions',
      when: {
        all: [
          { field: 'westDoor', eq: true },
          { field: 'westBridge', eq: true },
          { field: 'eastDoor', eq: true },
          { field: 'eastBridge', eq: true },
          { computed: 'ciningLionsAligned', eq: false },
        ],
      },
      objective: CINING_PUZZLE_OBJECTIVES.lions,
      questId: CINING_QUEST_IDS.lions,
      questTitle: q[CINING_QUEST_IDS.lions].title,
      target: { point: 'lions' },
      targetLabel: q[CINING_QUEST_IDS.lions].targetLabel as string,
    },
    {
      id: 'exit',
      when: {
        all: [
          { field: 'westDoor', eq: true },
          { field: 'westBridge', eq: true },
          { field: 'eastDoor', eq: true },
          { field: 'eastBridge', eq: true },
          { computed: 'ciningLionsAligned', eq: true },
        ],
      },
      objective: CINING_PUZZLE_OBJECTIVES.exit,
      questId: CINING_QUEST_IDS.exit,
      questTitle: q[CINING_QUEST_IDS.exit].title,
      target: { point: 'exit' },
      targetLabel: q[CINING_QUEST_IDS.exit].targetLabel as string,
    },
  ] satisfies readonly StageDef[],
  fallbackObjective: CINING_PUZZLE_OBJECTIVES.westDoor,
  completed: { field: 'completed', eq: true },
};
