/**
 * 第一章 · 第三节《慈宁宫》地图数据包。
 *
 * 真实数据来源：
 * - 房间/点位/门格/宝箱：`src/map/rooms/ch01-cining.ts`
 * - 地景：`src/world/cining-map.gen.ts`（8 块底图 / overhead / 57 件立物 / 3 片水面）、
 *   `src/world/cining-koi.ts`（8 条锦鲤）
 * - 敌人：`CINING_ROOM.patrols` + `ciningSpecFor` 身份层
 * - 剧本：`ch01-cining-opening.ts`（28 拍）+ `ch01-cining-guide.ts`（17 段）
 * - 引导：`ciningPuzzleStage` 优先级 + `CINING_PUZZLE_OBJECTIVES` / `CINING_QUEST_DEFS`
 * - 状态：`src/app/cining-state.ts`（CiningSnapshotV1 全部字段）
 *
 * 旧模块保留全部原导出；本包只做结构化组合，不改运行期场景行为（场景消费在 Phase 3 后续接入）。
 */
import type { ExploreMapDef } from '../../explore/types';
import { SCENE_KEYS } from '../../app/scene-keys';
import { CINING_ASSETS } from './assets';
import { CINING_ENEMIES } from './enemies';
import { CINING_FEATURES } from './features';
import { CINING_GARDEN } from './garden';
import { CINING_GUIDE } from './quests';
import { CINING_MAP_ROOM, CINING_NAMED_POINTS } from './room';
import { CINING_STATE_SCHEMA } from './state';
import { CINING_STORY } from './story';

export const CINING_MAP_ID = 'cining';

export const CINING_MAP_DEF: ExploreMapDef = {
  id: CINING_MAP_ID,
  sceneKey: SCENE_KEYS.ch01Cining,
  title: '第一章 · 皇城首区 慈宁宫',
  checkpoint: 'cining.explore',
  saveModule: 'ch01Cining',
  assets: CINING_ASSETS,
  bgm: 'ch01Outdoor',
  tags: ['ch01', 'map', 'cining'],
  description:
    '48×72 露天宫苑；西花院 / 东石院双线潜入 + 四狮机关 + 20 个宝箱 + 28 拍开幕；'
    + '8 块底图 / 57 件立物 / 8 条锦鲤；遭遇战 battle.ch01.cining。',
  status: 'ready',
  points: CINING_NAMED_POINTS,
  room: CINING_MAP_ROOM,
  garden: CINING_GARDEN,
  enemies: CINING_ENEMIES,
  features: CINING_FEATURES,
  story: CINING_STORY,
  guide: CINING_GUIDE,
  state: CINING_STATE_SCHEMA,
  ui: {
    location: '慈宁宫',
    chapter: '第一章 · 皇城首区 慈宁宫',
  },
  battles: [
    {
      id: 'cining.encounter',
      battleId: 'battle.ch01.cining',
      returnPoint: 'spawn',
      retryPoint: 'spawn',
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
