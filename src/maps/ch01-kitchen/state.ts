/**
 * 御膳房地图数据包 · 状态字段表（StateSchema）。
 *
 * 御膳房落盘的地图状态只有 `explored`（已探索格 → 雾，见 `src/app/save/kitchen-explored.ts`，
 * 上限 4096、按 `col,row` 压缩编码）；宝箱领取记在 `run.flags['chest.<id>']`
 * （`src/rpg/kitchen-chests.ts`），不在本表里重复声明。
 */
import type { StateSchema } from '../../explore/types';
import { KITCHEN_EXPLORED_MAX } from '../../app/save/kitchen-explored';
import { CH01_KITCHEN_ROOM } from '../../map/rooms/ch01-kitchen';

/** 32×64 地图的格 key 形态（0..31, 0..63，无前导零）。 */
export const KITCHEN_EXPLORED_KEY_PATTERN = '^(0|[1-9]|[12]\\d|3[01]),(0|[1-9]|[1-5]\\d|6[0-3])$';

export const KITCHEN_STATE_SCHEMA: StateSchema = {
  fields: {
    explored: {
      type: 'string[]',
      default: [],
      itemType: 'string',
      maxLength: KITCHEN_EXPLORED_MAX,
      label: '已探索格（雾）',
    },
  },
  maxExplored: KITCHEN_EXPLORED_MAX,
  exploredKeyPattern: KITCHEN_EXPLORED_KEY_PATTERN,
};

/** 御膳房房间 id（与 `KITCHEN_FOG_ROOM_ID` 同源）。 */
export const KITCHEN_STATE_ROOM_ID = CH01_KITCHEN_ROOM.id;
