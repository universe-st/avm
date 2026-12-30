/**
 * 坤宁宫地图数据包 · 资源闭包。
 *
 * `stageRequires` 与 `src/app/modules.ts` 的 `ch01Kunning.requires` 同源；
 * `battleBundles` 是遭遇战 / 偏门突围 / Boss 战（`battle.ch01.kunning` / `.gate` / `.boss`）
 * 在舞台资源之外额外需要的 bundle。
 */
import type { MapAssetsDef } from '../../explore/types';

export const KUNNING_BUNDLE_ID = 'ch01.kunning';

export const KUNNING_STAGE_REQUIRES: readonly string[] = [
  'core',
  'ui',
  'ch01.char',
  'ch01.portraits',
  'cutscene.ch01palace',
  'ch01.kitchen',
  'ch01.stealth',
  'ch01.chase',
  'ch01.outdoor',
  'ch01.bgm',
  'ch01.cining',
  'ch01.kunning',
];

/** 坤宁宫三场战斗在舞台资源之外额外需要的 bundle。 */
export const KUNNING_BATTLE_BUNDLES: readonly string[] = [
  'battle.common',
  'battle.kitchen',
  'battle.kunning',
];

export const KUNNING_ASSETS: MapAssetsDef = {
  bundle: KUNNING_BUNDLE_ID,
  stageRequires: KUNNING_STAGE_REQUIRES,
  battleBundles: KUNNING_BATTLE_BUNDLES,
};
