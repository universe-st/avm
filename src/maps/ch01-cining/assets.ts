/**
 * 慈宁宫地图数据包 · 资源闭包。
 *
 * `stageRequires` 与 `src/app/modules.ts` 的 `ch01Cining.requires` 同源；
 * `battleBundles` 是进 `battle.ch01.cining` 时额外需要的包（battleCining 模块闭包）。
 */
import type { MapAssetsDef } from '../../explore/types';

export const CINING_BUNDLE_ID = 'ch01.cining';

export const CINING_STAGE_REQUIRES: readonly string[] = [
  'core',
  'ui',
  'ch01.char',
  'ch01.portraits',
  'ch01.kitchen',
  'ch01.stealth',
  'ch01.chase',
  'ch01.outdoor',
  'ch01.bgm',
  'ch01.cining',
];

/** 遭遇战 `battle.ch01.cining` 在舞台资源之外额外需要的 bundle。 */
export const CINING_BATTLE_BUNDLES: readonly string[] = [
  'battle.common',
  'battle.kitchen',
  'battle.cining',
];

export const CINING_ASSETS: MapAssetsDef = {
  bundle: CINING_BUNDLE_ID,
  stageRequires: CINING_STAGE_REQUIRES,
  battleBundles: CINING_BATTLE_BUNDLES,
};
