import type { ExploreMapDef } from '../../explore/types';
import { SCENE_KEYS } from '../../app/scene-keys';
import { YANGXIN_ASSETS } from './assets';
import { YANGXIN_ENEMIES } from './enemies';
import { YANGXIN_FEATURES } from './features';
import { YANGXIN_GARDEN } from './garden';
import { YANGXIN_GUIDE } from './quests';
import { YANGXIN_ROOM, YANGXIN_POINTS } from './room';
import { YANGXIN_STATE_SCHEMA } from './state';
import { YANGXIN_STORY } from './story';

/** 第一章第五节：首张由 DataMapScene 直接运行的正式地图。 */
export const YANGXIN_MAP: ExploreMapDef = {
  id: 'yangxin', sceneKey: SCENE_KEYS.ch01Yangxin,
  title: '第一章 · 第五节 养心殿', checkpoint: 'yangxin.explore', saveModule: 'ch01Yangxin',
  assets: YANGXIN_ASSETS, bgm: 'ch01Outdoor', tags: ['ch01', 'map', 'yangxin'], status: 'ready',
  room: YANGXIN_ROOM, points: YANGXIN_POINTS,
  garden: { ...YANGXIN_GARDEN, fogMode: 'palace-tristate' }, enemies: YANGXIN_ENEMIES,
  features: YANGXIN_FEATURES, story: YANGXIN_STORY, guide: YANGXIN_GUIDE, state: YANGXIN_STATE_SCHEMA,
  ui: { location: '养心殿', chapter: '第一章 · 第五节 养心殿' },
  battles: [{ id: 'chu', battleId: 'battle.ch01.yangxin.chu', module: 'battleYangxin' }],
  entry: {
    point: 'spawn', previewOpening: { field: 'openingSeen', phase: 'opening' },
    previewSpots: { cg: 'courtyard', courtyard: 'courtyard' },
  },
};
