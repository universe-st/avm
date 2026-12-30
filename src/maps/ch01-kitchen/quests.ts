/**
 * 御膳房地图数据包 · 引导阶段表（GuideDef）。
 *
 * 文案真值全部来自 `src/story/ch01-kitchen.ts` 的 `KITCHEN_OBJECTIVES` / `KITCHEN_QUESTS`；
 * 条件用运行期字段 `phase`（`KITCHEN_RUNTIME_PHASES`）、`hidden`（当前躲藏点 id 或 null）、
 * `postgame`（从慈宁宫返回后的自由回走态）。
 *
 * 说明：旧任务系统里 `gate / hide` 共用 `q.kitchen.hide`、`hay` 覆盖了「躲草堆 / 起疑」两段、
 * `expelled / failed` 共用 `q.kitchen.expelled`；StageDef 要求 questId 全局唯一，因此：
 * - 旧任务 id 能一一对应的一律沿用；
 * - 拆出来的两段用稳定新 id `q.kitchen.ambush` / `q.kitchen.failed` / `q.kitchen.postgame`。
 */
import type { GuideDef, StageDef } from '../../explore/types';
import {
  KITCHEN_OBJECTIVES,
  KITCHEN_QUEST_IDS,
  KITCHEN_QUESTS,
} from '../../story/ch01-kitchen';

const q = KITCHEN_QUESTS;

export const KITCHEN_GUIDE: GuideDef = {
  stages: [
    {
      id: 'postgame',
      when: { field: 'postgame', eq: true },
      objective: KITCHEN_OBJECTIVES.postgame,
      questId: 'q.kitchen.postgame',
      questTitle: '御膳房 · 自由探索',
      target: { point: 'gate' },
      targetLabel: q[KITCHEN_QUEST_IDS.explore].targetLabel as string,
    },
    {
      id: 'explore',
      when: {
        any: [
          { field: 'phase', eq: 'intro' },
          { field: 'phase', eq: 'explore' },
        ],
      },
      objective: KITCHEN_OBJECTIVES.explore,
      questId: KITCHEN_QUEST_IDS.explore,
      questTitle: q[KITCHEN_QUEST_IDS.explore].title,
      target: { point: 'gate' },
      targetLabel: q[KITCHEN_QUEST_IDS.explore].targetLabel as string,
    },
    {
      id: 'gate',
      when: { field: 'phase', eq: 'gate' },
      objective: KITCHEN_OBJECTIVES.gate,
      questId: KITCHEN_QUEST_IDS.gate,
      questTitle: q[KITCHEN_QUEST_IDS.gate].title,
      target: { point: 'hide.screen' },
      targetLabel: q[KITCHEN_QUEST_IDS.gate].targetLabel as string,
    },
    {
      id: 'hide',
      when: { field: 'phase', eq: 'hide' },
      objective: KITCHEN_OBJECTIVES.hide,
      questId: KITCHEN_QUEST_IDS.hide,
      questTitle: q[KITCHEN_QUEST_IDS.hide].title,
      target: { point: 'hide.screen' },
      targetLabel: q[KITCHEN_QUEST_IDS.hide].targetLabel as string,
    },
    {
      id: 'pair',
      when: { field: 'phase', eq: 'pair' },
      objective: KITCHEN_OBJECTIVES.follow,
      questId: KITCHEN_QUEST_IDS.follow,
      questTitle: q[KITCHEN_QUEST_IDS.follow].title,
      target: { actor: 'ken' },
      targetLabel: q[KITCHEN_QUEST_IDS.follow].targetLabel as string,
    },
    {
      id: 'haystack-hide',
      when: {
        all: [
          { field: 'phase', eq: 'haystack' },
          { field: 'hidden', truthy: false },
        ],
      },
      objective: KITCHEN_OBJECTIVES.hideHay,
      questId: KITCHEN_QUEST_IDS.hay,
      questTitle: q[KITCHEN_QUEST_IDS.hay].title,
      target: { point: 'hide.hay' },
      targetLabel: q[KITCHEN_QUEST_IDS.hay].targetLabel as string,
    },
    {
      id: 'haystack-ambush',
      when: {
        all: [
          { field: 'phase', eq: 'haystack' },
          { field: 'hidden', truthy: true },
        ],
      },
      objective: KITCHEN_OBJECTIVES.ambush,
      questId: 'q.kitchen.ambush',
      questTitle: q[KITCHEN_QUEST_IDS.hay].title,
      target: { point: 'hide.hay' },
      targetLabel: q[KITCHEN_QUEST_IDS.hay].targetLabel as string,
    },
    {
      id: 'return',
      when: { field: 'phase', eq: 'return' },
      objective: KITCHEN_OBJECTIVES.fetchFood,
      questId: KITCHEN_QUEST_IDS.return,
      questTitle: q[KITCHEN_QUEST_IDS.return].title,
      target: { point: 'stove.tray' },
      targetLabel: q[KITCHEN_QUEST_IDS.return].targetLabel as string,
    },
    {
      id: 'follow',
      when: { field: 'phase', eq: 'follow' },
      objective: KITCHEN_OBJECTIVES.followMai,
      questId: KITCHEN_QUEST_IDS.followMai,
      questTitle: q[KITCHEN_QUEST_IDS.followMai].title,
      target: { actor: 'mai' },
      targetLabel: q[KITCHEN_QUEST_IDS.followMai].targetLabel as string,
    },
    {
      id: 'flight',
      when: { field: 'phase', eq: 'flight' },
      objective: KITCHEN_OBJECTIVES.flight,
      questId: KITCHEN_QUEST_IDS.flight,
      questTitle: q[KITCHEN_QUEST_IDS.flight].title,
      target: { point: 'gateFront' },
      targetLabel: q[KITCHEN_QUEST_IDS.flight].targetLabel as string,
    },
    {
      id: 'expelled',
      when: { field: 'phase', eq: 'expelled' },
      objective: KITCHEN_OBJECTIVES.expelled,
      questId: KITCHEN_QUEST_IDS.expelled,
      questTitle: q[KITCHEN_QUEST_IDS.expelled].title,
      target: { actor: 'xiaobai' },
      targetLabel: '御膳房·小白',
    },
    {
      id: 'failed',
      when: { field: 'phase', eq: 'failed' },
      objective: KITCHEN_OBJECTIVES.expelled,
      questId: 'q.kitchen.failed',
      questTitle: q[KITCHEN_QUEST_IDS.expelled].title,
      target: { actor: 'xiaobai' },
      targetLabel: '御膳房·小白',
    },
    {
      id: 'done',
      when: { field: 'phase', eq: 'done' },
      objective: KITCHEN_OBJECTIVES.postgame,
      questId: KITCHEN_QUEST_IDS.done,
      questTitle: q[KITCHEN_QUEST_IDS.done].title,
      title: q[KITCHEN_QUEST_IDS.done].title,
      target: { point: 'gate' },
      targetLabel: '御膳房·传膳门',
    },
  ] satisfies readonly StageDef[],
  fallbackObjective: KITCHEN_OBJECTIVES.explore,
  completed: {
    any: [
      { field: 'phase', eq: 'done' },
      { field: 'postgame', eq: true },
    ],
  },
};
