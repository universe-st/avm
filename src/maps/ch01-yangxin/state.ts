import type { StateSchema } from '../../explore/types';

const seen = { type: 'boolean', default: false } as const;
/** 探索与开箱由统一快照持有。形态由入场和高潮演出决定，不落盘镜头中间态。 */
export const YANGXIN_STATE_SCHEMA: StateSchema = {
  fields: {
    openingSeen: seen, eavesdropSeen: seen, menuSeen: seen, peekSeen: seen,
    boxSeen: seen, courtyardDone: seen,
  },
  maxExplored: 40 * 56, maxCleared: 0, maxChests: 10,
  chestIdPattern: '^yx\\.chest\\.([1-9]|10)$',
};
