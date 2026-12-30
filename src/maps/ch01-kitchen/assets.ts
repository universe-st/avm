/**
 * 御膳房地图数据包 · 资源闭包。
 *
 * `stageRequires` 与 `src/app/modules.ts` 的 `ch01Kitchen.requires` 同源；
 * `battleBundles` 是遇敌进 `battle.ch01.kitchen` 时额外需要的包（battleKitchen 模块闭包
 * 已有 `battle.common` / `battle.kitchen`；`ch01.chase` / `ch01.bgm` 已在 stageRequires 里）。
 */
import type { MapAssetsDef } from '../../explore/types';

/** 舞台级 bundle id（`src/assets/bundles.ts`）。 */
export const KITCHEN_BUNDLE_ID = 'ch01.kitchen';

export const KITCHEN_STAGE_REQUIRES: readonly string[] = [
  'core',
  'ui',
  'ch01.portraits',
  'ch01.char',
  'ch01.kitchen',
  'ch01.stealth',
  'ch01.chase',
  'ch01.bgm',
];

/** 遭遇战 `battle.ch01.kitchen` 在舞台资源之外额外需要的 bundle。 */
export const KITCHEN_BATTLE_BUNDLES: readonly string[] = ['battle.common', 'battle.kitchen'];

export const KITCHEN_ASSETS: MapAssetsDef = {
  bundle: KITCHEN_BUNDLE_ID,
  stageRequires: KITCHEN_STAGE_REQUIRES,
  battleBundles: KITCHEN_BATTLE_BUNDLES,
};
