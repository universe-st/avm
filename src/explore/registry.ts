/**
 * 探索框架注册表。
 *
 * - MAP_REGISTRY：地图 id → ExploreMapDef（内置登记 src/maps 的全部真实地图数据包，
 *   顺序即从 BUILTIN_MAPS 派生的 BUILTIN_MAP_IDS）；
 * - FEATURE_CATALOG：能力 id → ExploreFeature（内置来自 `./features/builtin` 的 BUILTIN_FEATURES，
 *   新逻辑只能以 feature 形式注册进来）；
 * - UI_REGISTRY：UI feature id → UiFeatureDef（槽位/extraActions 描述，预留）。
 *
 * 纯数据注册表，不 import 任何 Phaser / 场景实现。
 * 重复注册同一 id 一律抛错；测试可用 `resetExploreRegistry()` 恢复到内置状态（内置地图 + 内置 feature）。
 */

import { BUILTIN_MAPS, BUILTIN_MAP_IDS } from '../maps';
import { BUILTIN_FEATURES } from './features/builtin';
import type { ExploreFeature, ExploreMapDef, UiFeatureDef } from './types';

/** 内置地图 id（单一真值在 src/maps/index.ts，由 BUILTIN_MAPS 派生，顺序即 listMaps 顺序）。 */
export { BUILTIN_MAP_IDS };

// ---------------------------------------------------------------------------
// 内置地图 / 能力（真实数据包，见 src/maps）
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// 注册表存储（保持同一 Map 实例，reset 时清空重填，外部持有的 ReadonlyMap 不会失效）
// ---------------------------------------------------------------------------

const mapRegistry = new Map<string, ExploreMapDef>();
const featureRegistry = new Map<string, ExploreFeature>();
const uiRegistry = new Map<string, UiFeatureDef>();

/** 地图注册表：id → ExploreMapDef。 */
export const MAP_REGISTRY: ReadonlyMap<string, ExploreMapDef> = mapRegistry;

/** 能力目录：id → ExploreFeature。 */
export const FEATURE_CATALOG: ReadonlyMap<string, ExploreFeature> = featureRegistry;

/** UI 能力目录：id → UiFeatureDef。 */
export const UI_REGISTRY: ReadonlyMap<string, UiFeatureDef> = uiRegistry;

function seedBuiltinMaps(): void {
  for (const def of BUILTIN_MAPS) mapRegistry.set(def.id, def);
}

/** 幂等灌入内置能力（已存在同名 id 的条目跳过，不覆盖测试注册的替身）。 */
function seedBuiltinFeatures(): void {
  for (const feature of BUILTIN_FEATURES) {
    if (!featureRegistry.has(feature.id)) {
      featureRegistry.set(feature.id, feature as ExploreFeature);
    }
  }
}

seedBuiltinMaps();
seedBuiltinFeatures();

/** 确保内置地图与内置 feature 都在注册表里（幂等；重复调用不会抛错）。 */
export function ensureBuiltins(): void {
  seedBuiltinMaps();
  seedBuiltinFeatures();
}

// ---------------------------------------------------------------------------
// 地图注册
// ---------------------------------------------------------------------------

/** 注册一张地图；重复 id 抛错。 */
export function registerMap(def: ExploreMapDef): ExploreMapDef {
  if (!def || typeof def.id !== 'string' || def.id.length === 0) {
    throw new Error('registerMap: 地图 id 必须是非空字符串');
  }
  if (mapRegistry.has(def.id)) {
    throw new Error(`registerMap: 重复注册地图 id "${def.id}"`);
  }
  mapRegistry.set(def.id, def);
  return def;
}

/** 按 id 取地图定义；不存在返回 undefined。 */
export function getMap(id: string): ExploreMapDef | undefined {
  return mapRegistry.get(id);
}

/** 列出全部已注册地图（注册顺序：内置三图在前）。 */
export function listMaps(): readonly ExploreMapDef[] {
  return [...mapRegistry.values()];
}

/** 取消注册一张地图（测试/迁移清理用）；返回是否存在。 */
export function unregisterMap(id: string): boolean {
  return mapRegistry.delete(id);
}

// ---------------------------------------------------------------------------
// Feature 注册
// ---------------------------------------------------------------------------

/** 注册一个能力（feature）；重复 id 抛错。 */
export function registerFeature<Config>(feature: ExploreFeature<Config>): ExploreFeature<Config> {
  if (!feature || typeof feature.id !== 'string' || feature.id.length === 0) {
    throw new Error('registerFeature: feature id 必须是非空字符串');
  }
  if (featureRegistry.has(feature.id)) {
    throw new Error(`registerFeature: 重复注册 feature id "${feature.id}"`);
  }
  featureRegistry.set(feature.id, feature as ExploreFeature);
  return feature;
}

/** 按 id 取能力；不存在返回 undefined。 */
export function getFeature(id: string): ExploreFeature | undefined {
  return featureRegistry.get(id);
}

/** 列出全部已注册能力。 */
export function listFeatures(): readonly ExploreFeature[] {
  return [...featureRegistry.values()];
}

/** 取消注册一个能力（测试清理用）；返回是否存在。 */
export function unregisterFeature(id: string): boolean {
  return featureRegistry.delete(id);
}

// ---------------------------------------------------------------------------
// UI feature 注册（预留）
// ---------------------------------------------------------------------------

/** 注册一个 UI feature；重复 id 抛错。 */
export function registerUi(ui: UiFeatureDef): UiFeatureDef {
  if (!ui || typeof ui.id !== 'string' || ui.id.length === 0) {
    throw new Error('registerUi: ui id 必须是非空字符串');
  }
  if (uiRegistry.has(ui.id)) {
    throw new Error(`registerUi: 重复注册 ui id "${ui.id}"`);
  }
  uiRegistry.set(ui.id, ui);
  return ui;
}

export function getUi(id: string): UiFeatureDef | undefined {
  return uiRegistry.get(id);
}

export function listUi(): readonly UiFeatureDef[] {
  return [...uiRegistry.values()];
}

export function unregisterUi(id: string): boolean {
  return uiRegistry.delete(id);
}

// ---------------------------------------------------------------------------
// 测试/重置
// ---------------------------------------------------------------------------

/**
 * 把注册表恢复到初始状态：内置三张真实地图 + `BUILTIN_FEATURES`，UI 注册表清空。
 * 测试在 afterEach 里调用即可完全隔离注册状态。
 */
export function resetExploreRegistry(): void {
  mapRegistry.clear();
  featureRegistry.clear();
  uiRegistry.clear();
  seedBuiltinMaps();
  seedBuiltinFeatures();
}
