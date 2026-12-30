/**
 * 探索框架注册表（Phase 0）。
 *
 * - MAP_REGISTRY：地图 id → ExploreMapDef（内置登记 kitchen / cining / kunning 的元数据）；
 * - FEATURE_CATALOG：能力 id → ExploreFeature（新逻辑只能以 feature 形式注册进来）；
 * - UI_REGISTRY：UI feature id → UiFeatureDef（槽位/extraActions 描述）。
 *
 * 纯数据注册表，不 import 任何 Phaser / 场景实现。
 * 重复注册同一 id 一律抛错；测试可用 `resetExploreRegistry()` 恢复到内置状态。
 */

import { SCENE_KEYS } from '../app/scene-keys';
import type { RoomDef } from '../map/types';
import type {
  ExploreFeature,
  ExploreMapDef,
  MapAssetsDef,
  UiFeatureDef,
} from './types';

// ---------------------------------------------------------------------------
// 内置地图元数据
// ---------------------------------------------------------------------------

/** 内置登记的三张地图 id（顺序即 listMaps 顺序）。 */
export const BUILTIN_MAP_IDS = ['kitchen', 'cining', 'kunning'] as const;

/**
 * Phase 0 的最小合法占位房间：3×3 全墙 + 中央 P。
 * 元数据阶段不承载真实地形；`status: 'metadata'` 标记待 Phase 1–3 替换。
 */
function placeholderRoom(id: string, tileSize: number): RoomDef {
  return {
    id: `${id}-placeholder`,
    chapter: 'ch01',
    title: `${id}（元数据占位）`,
    size: [3, 3],
    tileSize,
    origin: { x: 0, y: 0 },
    ascii: ['###', '#P#', '###'],
    spawn: { at: [1, 1], facing: 'down' },
    interactables: [],
  };
}

interface MetadataInput {
  readonly id: string;
  readonly sceneKey: ExploreMapDef['sceneKey'];
  readonly title: string;
  readonly checkpoint: ExploreMapDef['checkpoint'];
  readonly saveModule: ExploreMapDef['saveModule'];
  readonly assets: MapAssetsDef;
  readonly bgm: ExploreMapDef['bgm'];
  readonly tags: readonly string[];
  readonly description: string;
  readonly tileSize: number;
}

/** 构造 `status: 'metadata'` 的最小合法 ExploreMapDef（只含真实元数据 + 空骨架）。 */
function metadataMapDef(input: MetadataInput): ExploreMapDef {
  return {
    id: input.id,
    sceneKey: input.sceneKey,
    title: input.title,
    checkpoint: input.checkpoint,
    saveModule: input.saveModule,
    assets: input.assets,
    bgm: input.bgm,
    tags: input.tags,
    description: input.description,
    status: 'metadata',
    room: placeholderRoom(input.id, input.tileSize),
    garden: { tiles: [], overhead: [], props: [] },
    enemies: { patrols: [] },
    features: [],
    story: { scripts: {}, triggers: [] },
    guide: { stages: [] },
  };
}

const BUILTIN_MAPS: readonly ExploreMapDef[] = [
  metadataMapDef({
    id: 'kitchen',
    sceneKey: SCENE_KEYS.ch01Kitchen,
    title: '第一章 · 第二节 御膳房',
    checkpoint: 'kitchen.explore',
    saveModule: 'ch01Kitchen',
    assets: {
      bundle: 'ch01.kitchen',
      stageRequires: [
        'core',
        'ui',
        'ch01.portraits',
        'ch01.char',
        'ch01.kitchen',
        'ch01.stealth',
        'ch01.chase',
        'ch01.bgm',
      ],
    },
    bgm: 'ch01Kitchen',
    tags: ['ch01', 'map', 'kitchen'],
    description: '32×64 单张连续地图；五幕探索 + 遭遇战（Phase 0 仅登记元数据）。',
    tileSize: 64,
  }),
  metadataMapDef({
    id: 'cining',
    sceneKey: SCENE_KEYS.ch01Cining,
    title: '第一章 · 皇城首区 慈宁宫',
    checkpoint: 'cining.explore',
    saveModule: 'ch01Cining',
    assets: {
      bundle: 'ch01.cining',
      stageRequires: [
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
      ],
    },
    bgm: 'ch01Outdoor',
    tags: ['ch01', 'map', 'cining'],
    description: '48×72 露天宫苑；西花院/东石院双线潜入 + 四狮机关（Phase 0 仅登记元数据）。',
    tileSize: 96,
  }),
  metadataMapDef({
    id: 'kunning',
    sceneKey: SCENE_KEYS.ch01Kunning,
    title: '第一章 · 第四节 坤宁宫',
    checkpoint: 'kunning.explore',
    saveModule: 'ch01Kunning',
    assets: {
      bundle: 'ch01.kunning',
      stageRequires: [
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
      ],
    },
    bgm: 'ch01Outdoor',
    tags: ['ch01', 'map', 'kunning'],
    description: '64×88 坤宁宫宫苑；六幕流程 + 蒋妃 Boss（Phase 0 仅登记元数据）。',
    tileSize: 96,
  }),
];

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

seedBuiltinMaps();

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
 * 把注册表恢复到「仅内置三张地图、无 feature / 无 UI」的初始状态。
 * 测试在 afterEach 里调用即可完全隔离注册状态。
 */
export function resetExploreRegistry(): void {
  mapRegistry.clear();
  featureRegistry.clear();
  uiRegistry.clear();
  seedBuiltinMaps();
}
