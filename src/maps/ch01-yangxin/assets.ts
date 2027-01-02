import type { MapAssetsDef } from '../../explore/types';

export const YANGXIN_STAGE_REQUIRES = [
  'core', 'ui', 'ch01.char', 'ch01.portraits', 'ch01.kitchen', 'ch01.stealth',
  'cutscene.ch01palace', 'cutscene.ch01palace.walk', 'cutscene.ch01palace.sfx',
  'ch01.outdoor', 'ch01.bgm', 'ch01.cining', 'ch01.kunning', 'ch01.yangxin', 'audio.yangxin',
  'ch01.yangxin.cast',
] as const;

export const YANGXIN_ASSETS: MapAssetsDef = {
  bundle: 'ch01.yangxin', stageRequires: YANGXIN_STAGE_REQUIRES,
  battleBundles: ['battle.common', 'battle.kitchen', 'battle.yangxin'],
};

/** 2×4 块，每块 20×14 格；源图每格 48，世界每格 96。 */
export const YANGXIN_TERRAIN = Array.from({ length: 8 }, (_, i) => ({
  key: `img.map.ch01.yangxin.terrain.${i}`, kind: 'image' as const,
  url: `assets/img/map/ch01/yangxin/terrain-${i}.webp`, label: `养心殿 · 庭院 ${i + 1}`,
}));

const SCENERY = { hall: '养心殿', relief: '海棠瑞兽照壁', gate: '垂花门', menu: '催膳案', box: '御笔海棠匣', screen: '山水屏风', window: '海棠漏窗' };

export const YANGXIN_MAP_ASSETS = [
  ...YANGXIN_TERRAIN,
  ...Object.entries(SCENERY).map(([name, label]) => ({
    key: `img.map.ch01.yangxin.standee.${name}`, kind: 'image' as const,
    url: `assets/img/map/ch01/yangxin/${name}.webp`, label,
  })),
];

export const YANGXIN_ARENA_ASSET = {
  key: 'img.battle.yangxin', kind: 'image', url: 'assets/img/battle/ch01/yangxin_court.webp',
  label: '战斗舞台 · 丹陛玉院', tags: ['battle', 'yangxin'],
} as const;
