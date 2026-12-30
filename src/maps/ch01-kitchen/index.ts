/**
 * 第一章 · 第二节《御膳房》地图数据包。
 *
 * 真实数据来源：
 * - 房间/点位/巡逻：`src/map/rooms/ch01-kitchen.ts`、`ch01-kitchen-chests.ts`
 * - 地景：单张烘焙底图 `img.map.ch01.kitchen`（32×64 格 × 96 px）
 * - 剧本：`src/story/ch01-kitchen.ts`、`ch01-kitchen-follow.ts`
 * - 引导：`KITCHEN_OBJECTIVES` / `KITCHEN_QUESTS`
 * - 状态：`src/app/save/kitchen-explored.ts`（explored）
 *
 * 旧模块保留全部原导出；本包只做结构化组合，不改运行期场景行为（场景消费在 Phase 3 后续接入）。
 */
import type { ExploreMapDef } from '../../explore/types';
import { SCENE_KEYS } from '../../app/scene-keys';
import { KITCHEN_ASSETS } from './assets';
import { KITCHEN_ENEMIES } from './enemies';
import { KITCHEN_FEATURES } from './features';
import { KITCHEN_GARDEN } from './garden';
import { KITCHEN_GUIDE } from './quests';
import { KITCHEN_POINTS, KITCHEN_ROOM } from './room';
import { KITCHEN_STATE_SCHEMA } from './state';
import { KITCHEN_STORY } from './story';

export const KITCHEN_MAP_ID = 'kitchen';

export const KITCHEN_MAP_DEF: ExploreMapDef = {
  id: KITCHEN_MAP_ID,
  sceneKey: SCENE_KEYS.ch01Kitchen,
  title: '第一章 · 第二节 御膳房',
  checkpoint: 'kitchen.explore',
  saveModule: 'ch01Kitchen',
  assets: KITCHEN_ASSETS,
  bgm: 'ch01Kitchen',
  tags: ['ch01', 'map', 'kitchen'],
  description:
    '32×64 单张连续地图；五幕探索（躲屏风 / 背刺变老肯 / 限时应答 / 跟老麦 / 看飞机）'
    + '+ 遭遇战 battle.ch01.kitchen；15 个一次性宝箱；单张烘焙底图 + 探索雾。',
  status: 'ready',
  points: KITCHEN_POINTS,
  room: KITCHEN_ROOM,
  garden: KITCHEN_GARDEN,
  enemies: KITCHEN_ENEMIES,
  features: KITCHEN_FEATURES,
  story: KITCHEN_STORY,
  guide: KITCHEN_GUIDE,
  state: KITCHEN_STATE_SCHEMA,
  ui: {
    location: '御膳房',
    chapter: '第一章 · 第二节 御膳房',
  },
  battles: [
    {
      id: 'kitchen.encounter',
      battleId: 'battle.ch01.kitchen',
      returnPoint: 'spawn',
      retryPoint: 'spawn',
    },
  ],
  entry: {
    point: 'spawn',
    spot: 'kitchen',
  },
};

export * from './room';
export * from './garden';
export * from './enemies';
export * from './features';
export * from './story';
export * from './quests';
export * from './state';
export * from './assets';
