/**
 * 第一章 · 第四节《坤宁宫》地图数据包。
 *
 * 真实数据来源：
 * - 房间/点位/门格/纸堆/宝箱/巡逻：`src/map/rooms/ch01-kunning.ts`
 * - 地景：`src/world/kunning-map.gen.ts`（20 块底图 / overhead / 72 件立物 / 两方莲池）、
 *   `src/world/kunning-waterworks.ts`（莲池水域契约 / 引泉几何常量）
 * - 敌人：`KUNNING_PATROLS` 13 条 + `KUNNING_STORY_GUARDS` 2 名
 * - 剧本：`src/story/ch01-kunning.ts` 16 段主剧本 + 5 废稿 + 3 顺序提示
 * - 引导：`KUNNING_GUIDE_STAGES` 10 阶段（`src/map/core/kunning-guide-plan.ts`）
 * - 状态：`src/app/kunning-state.ts`（KunningSnapshotV1 全部字段）
 *
 * 旧模块保留全部原导出；本包只做结构化组合，不改运行期场景行为（场景消费在 Phase 3 后续接入）。
 */
import type { ExploreMapDef } from '../../explore/types';
import { SCENE_KEYS } from '../../app/scene-keys';
import { KUNNING_ASSETS } from './assets';
import { KUNNING_ENEMIES } from './enemies';
import { KUNNING_FEATURES } from './features';
import { KUNNING_GARDEN } from './garden';
import { KUNNING_GUIDE } from './quests';
import { KUNNING_MAP_ROOM, KUNNING_NAMED_POINTS } from './room';
import { KUNNING_STATE_SCHEMA } from './state';
import { KUNNING_STORY } from './story';

export const KUNNING_MAP_ID = 'kunning';

export const KUNNING_MAP_DEF: ExploreMapDef = {
  id: KUNNING_MAP_ID,
  sceneKey: SCENE_KEYS.ch01Kunning,
  title: '第一章 · 第四节 坤宁宫',
  checkpoint: 'kunning.explore',
  saveModule: 'ch01Kunning',
  assets: KUNNING_ASSETS,
  bgm: 'ch01Outdoor',
  tags: ['ch01', 'map', 'kunning'],
  description:
    '64×88 坤宁宫宫苑；六幕流程（偷听 / 废谕堆手谕 / 四狮引泉 / 心防 / 蒋妃 Boss / 偏门通行）'
    + '+ 三场战斗；22 个宝箱；20 块底图 / 72 件立物 / 两方莲池 8 条锦鲤。',
  status: 'ready',
  points: KUNNING_NAMED_POINTS,
  room: KUNNING_MAP_ROOM,
  garden: KUNNING_GARDEN,
  enemies: KUNNING_ENEMIES,
  features: KUNNING_FEATURES,
  story: KUNNING_STORY,
  guide: KUNNING_GUIDE,
  state: KUNNING_STATE_SCHEMA,
  ui: {
    location: '坤宁宫',
    chapter: '第一章 · 第四节 坤宁宫',
  },
  battles: [
    {
      id: 'kunning.encounter',
      battleId: 'battle.ch01.kunning',
      returnPoint: 'spawn',
      retryPoint: 'spawn',
    },
    {
      id: 'kunning.gate-breakout',
      battleId: 'battle.ch01.kunning.gate',
      returnPoint: 'southWestSafe',
      retryPoint: 'southWestSafe',
    },
    {
      id: 'kunning.boss',
      battleId: 'battle.ch01.kunning.boss',
      returnPoint: 'bossDefeatRespawn',
      retryPoint: 'bossDefeatRespawn',
    },
  ],
  entry: {
    point: 'spawn',
    spot: 'entrance',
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
