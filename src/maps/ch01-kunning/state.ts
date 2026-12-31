/**
 * 坤宁宫地图数据包 · 状态字段表（StateSchema）。
 *
 * 字段/默认值取自 `src/app/kunning-state.ts` 的 `KunningState` 与 `newKunningSnapshot()`；
 * 边界与 sanitize 同源：`lions` 4 个朝向值 0..3；`draftsRead` 仅 `draft.1..draft.5`；
 * `cleared` ≤64、`explored` ≤4096、`chests` ≤32；`respawnMs` 为 id → 剩余毫秒的记录表。
 */
import type { StateSchema } from '../../explore/types';
import {
  KUNNING_CHEST_ID_PATTERN,
  KUNNING_PUZZLE_RULE_VERSION,
  newKunningSnapshot,
} from '../../app/kunning-state';
import { KUNNING_LION_COUNT } from '../../map/core/kunning-puzzle';

const fresh = newKunningSnapshot();

/** 5 份废稿的合法 id（与场景 `draftsRead` 存档键一致）。 */
export const KUNNING_DRAFT_IDS = ['draft.1', 'draft.2', 'draft.3', 'draft.4', 'draft.5'] as const;

/** 通用格 key 形态（与 `src/explore/state.ts` 的 `parseTileKey` 一致）。 */
const EXPLORED_KEY_PATTERN = '^-?\\d+,-?\\d+$';

export const KUNNING_STATE_SCHEMA: StateSchema = {
  fields: {
    openingSeen: { type: 'boolean', default: fresh.openingSeen, label: '1-A 初抵南夹道已播' },
    eavesdropSeen: { type: 'boolean', default: fresh.eavesdropSeen, label: '3-A 西墙偷听已听' },
    edictClue: { type: 'boolean', default: fresh.edictClue, label: '3-C 已取得手谕引泉图样' },
    draftsRead: {
      type: 'string[]',
      default: [...fresh.draftsRead],
      itemType: 'string',
      maxLength: KUNNING_DRAFT_IDS.length,
      enum: [...KUNNING_DRAFT_IDS],
      label: '已读废稿 id',
    },
    lionIntroSeen: { type: 'boolean', default: fresh.lionIntroSeen, label: '4-A 泉池说明已播' },
    barrierSeen: { type: 'boolean', default: fresh.barrierSeen, label: '2-B 心防受阻演出已播' },
    lions: {
      type: 'number[]',
      default: [...fresh.lions],
      itemType: 'number',
      min: 0,
      max: 3,
      maxLength: KUNNING_LION_COUNT,
      label: '四狮朝向（NW/NE/SE/SW）',
    },
    fountainSolvedSeen: { type: 'boolean', default: fresh.fountainSolvedSeen, label: '4-B 水成演出已播' },
    puzzleRuleVersion: {
      type: 'number',
      default: fresh.puzzleRuleVersion,
      min: 1,
      max: KUNNING_PUZZLE_RULE_VERSION,
      label: '四狮规则版本',
    },
    breakoutSeen: { type: 'boolean', default: fresh.breakoutSeen, label: '偏门突围撤退 2-A 已播' },
    gateInterrogated: { type: 'boolean', default: fresh.gateInterrogated, label: '1-C 首次盘问已完成' },
    gateWarned: { type: 'boolean', default: fresh.gateWarned, label: '1-B 门岗拦下已看过' },
    edictRejectedSeen: { type: 'boolean', default: fresh.edictRejectedSeen, label: '带废谕去偏门被拒已播' },
    bossDefeated: { type: 'boolean', default: fresh.bossDefeated, label: '蒋妃已击败' },
    jiangfeiForm: { type: 'boolean', default: fresh.jiangfeiForm, label: '稳态蒋妃形态' },
    completed: { type: 'boolean', default: fresh.completed, label: '6-A 过门禁完成' },
    hasWitnessedTransformation: {
      type: 'boolean',
      default: fresh.hasWitnessedTransformation,
      label: '5-C 演出已播',
    },
    cleared: {
      type: 'string[]',
      default: [...fresh.cleared],
      itemType: 'string',
      maxLength: 64,
      label: '已清除巡逻 id',
    },
    respawnMs: { type: 'record', default: {}, label: '巡逻重刷剩余毫秒表' },
    explored: {
      type: 'string[]',
      default: [],
      itemType: 'string',
      maxLength: 4096,
      label: '已探索格（雾）',
    },
    chests: {
      type: 'string[]',
      default: [],
      itemType: 'string',
      maxLength: 32,
      label: '已开启宝箱 id',
    },
  },
  maxExplored: 4096,
  maxCleared: 64,
  maxChests: 32,
  chestIdPattern: KUNNING_CHEST_ID_PATTERN.source,
  exploredKeyPattern: EXPLORED_KEY_PATTERN,
};
