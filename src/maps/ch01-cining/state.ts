/**
 * 慈宁宫地图数据包 · 状态字段表（StateSchema）。
 *
 * 字段/默认值逐一取自 `src/app/cining-state.ts` 的 `CiningState` 与 `newCiningSnapshot()`；
 * 边界与现有 sanitize 一致：
 * - `lions`：4 个方向值（0..3）；
 * - `flowerRespawnMs`：-1 在场，0..30000 重新刷新倒计时；
 * - `keyDrop`：铜钥落点（Point 或 null）；
 * - `explored` / `guidesSeen` / `chests` / `cleared` 上限与 `sanitize*` 相同。
 */
import type { StateSchema } from '../../explore/types';
import { CINING_CHEST_ID_PATTERN, newCiningSnapshot } from '../../app/cining-state';
import { CINING_FLOWER_RESPAWN_MS, CINING_FLOWER_PRESENT_MS } from '../../map/core/cining-enemy-rules';
import { CINING_LION_COUNT } from '../../map/core/cining-puzzle';
import { CINING_GUIDE_IDS } from '../../story/ch01-cining-guide';

const fresh = newCiningSnapshot();

/** 通用格 key 形态（与 `src/explore/state.ts` 的 `parseTileKey` 一致）。 */
const EXPLORED_KEY_PATTERN = '^-?\\d+,-?\\d+$';

export const CINING_STATE_SCHEMA: StateSchema = {
  fields: {
    openingSeen: { type: 'boolean', default: fresh.openingSeen, label: '慈宁宫开幕已看过' },
    westDoor: { type: 'boolean', default: fresh.westDoor, label: '西花门已开' },
    eastDoor: { type: 'boolean', default: fresh.eastDoor, label: '东院铃门已开' },
    westBridge: { type: 'boolean', default: fresh.westBridge, label: '西半桥已升起' },
    eastBridge: { type: 'boolean', default: fresh.eastBridge, label: '东半桥已升起' },
    northOpen: { type: 'boolean', default: fresh.northOpen, label: '北拱门已开' },
    completed: { type: 'boolean', default: fresh.completed, label: '慈宁宫已探索完成' },
    hasKey: { type: 'boolean', default: fresh.hasKey, label: '已取得双齿铜钥' },
    lions: {
      type: 'number[]',
      default: [...fresh.lions],
      itemType: 'number',
      min: 0,
      max: 3,
      maxLength: CINING_LION_COUNT,
      label: '四狮朝向（NW/NE/SE/SW）',
    },
    cleared: {
      type: 'string[]',
      default: [...fresh.cleared],
      itemType: 'string',
      maxLength: 64,
      label: '已清除敌人 id',
    },
    flowerRespawnMs: {
      type: 'number',
      default: fresh.flowerRespawnMs,
      min: CINING_FLOWER_PRESENT_MS,
      max: CINING_FLOWER_RESPAWN_MS,
      label: '掌花太监重刷倒计时（-1＝在场）',
    },
    keyDrop: { type: 'point', default: fresh.keyDrop, nullable: true, label: '双齿铜钥落点' },
    explored: {
      type: 'string[]',
      default: [],
      itemType: 'string',
      maxLength: 4096,
      label: '已探索格（雾）',
    },
    guidesSeen: {
      type: 'string[]',
      default: [],
      itemType: 'string',
      maxLength: CINING_GUIDE_IDS.length,
      enum: [...CINING_GUIDE_IDS],
      label: '已播放的引导段',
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
  chestIdPattern: CINING_CHEST_ID_PATTERN.source,
  exploredKeyPattern: EXPLORED_KEY_PATTERN,
};
