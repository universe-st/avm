/**
 * 探索地图数据包聚合出口（第一章三张地图：kitchen / cining / kunning）。
 *
 * 地图包只 import `src/explore/types` 与只读数据模块，**不 import registry**（避免循环依赖）；
 * 注册由 `src/explore/registry.ts` 在模块加载时读取 `BUILTIN_MAPS` 完成，
 * `registerBuiltinMaps` 供其他入口（如测试/工具）按同样顺序显式注册。
 */
import type { ExploreMapDef } from '../explore/types';
import { CINING_MAP_DEF } from './ch01-cining';
import { KITCHEN_MAP_DEF } from './ch01-kitchen';
import { KUNNING_MAP_DEF } from './ch01-kunning';

export { KITCHEN_MAP_DEF, KITCHEN_MAP_ID } from './ch01-kitchen';
export { CINING_MAP_DEF, CINING_MAP_ID } from './ch01-cining';
export { KUNNING_MAP_DEF, KUNNING_MAP_ID } from './ch01-kunning';

/** 内置三张地图数据包（顺序 = registry 的 BUILTIN_MAP_IDS：kitchen → cining → kunning）。 */
export const BUILTIN_MAPS: readonly ExploreMapDef[] = [
  KITCHEN_MAP_DEF,
  CINING_MAP_DEF,
  KUNNING_MAP_DEF,
];

/** 内置地图 id（从 BUILTIN_MAPS 派生，顺序一致；registry 复用这一份，不再硬编码第二份）。 */
export const BUILTIN_MAP_IDS: readonly string[] = Object.freeze(
  BUILTIN_MAPS.map((def) => def.id),
);

/** 按 id 取内置地图数据包（静态，不经过注册表）。 */
export const BUILTIN_MAP_BY_ID: Readonly<Record<string, ExploreMapDef>> = Object.freeze(
  Object.fromEntries(BUILTIN_MAPS.map((def) => [def.id, def])),
);

/** 把内置三张地图按顺序交给给定注册函数（幂等性由调用方的注册表决定）。 */
export function registerBuiltinMaps(
  register: (def: ExploreMapDef) => void,
): readonly ExploreMapDef[] {
  for (const def of BUILTIN_MAPS) register(def);
  return BUILTIN_MAPS;
}
