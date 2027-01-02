import type { MapFeatureEntry } from '../../explore/types';
import { YANGXIN_GREETINGS } from '../../story/ch01-yangxin';
import { YANGXIN_CHEST_TILES } from './room';
import { YANGXIN_SEQUENCE } from './story';

/** 剧本 §1.3：逐箱固定，不额外投随机零食。碎片走成长栏，补给与碎屑走背包。 */
const loot = [
  { chips: 2, fixed: { count: 1 } },
  { chips: 0, fixed: { fragment: 'emo.joy.shard', count: 2 } },
  { chips: 0, fixed: { item: 'bun', count: 1 } },
  { chips: 0, fixed: { fragment: 'emo.awkward.shard', count: 2 } },
  { chips: 2, fixed: { count: 1 } },
  { chips: 0, fixed: { fragment: 'emo.calm.shard', count: 2 } },
  { chips: 0, fixed: { fragment: 'emo.happy.shard', count: 2 } },
  { chips: 0, fixed: { fragment: 'emo.angry.shard', count: 2 } },
  { chips: 1, fixed: { item: 'bun', count: 1 } },
  { chips: 2, fixed: { fragment: 'virtue.brave.shard', count: 2 } },
] as const;

export const YANGXIN_CHESTS = loot.map((entry, i) => ({
  id: `yx.chest.${i + 1}`, at: YANGXIN_CHEST_TILES[i]!, ...entry,
}));

export const YANGXIN_FEATURES: readonly MapFeatureEntry[] = [
  { feature: 'garden', config: { renderer: 'field-garden' } },
  { feature: 'enemies', config: {} },
  { feature: 'scrutiny-patrol', config: {
    role: 'scrutiny', thresholdMs: 1400, contactTiles: 0.8, signal: 'scrutiny', safePoint: 'safe',
    label: '查验', notice: '保持蒋妃仪态，不宜在此动手', greetings: YANGXIN_GREETINGS,
  } },
  { feature: 'chests', config: { chests: YANGXIN_CHESTS, openRadius: 144 } },
  { feature: 'exit-gate', config: {
    point: 'exit', radius: 136, label: '返回坤宁宫', destination: 'ch01Kunning', payload: { fromYangxin: true },
  } },
  YANGXIN_SEQUENCE,
];
