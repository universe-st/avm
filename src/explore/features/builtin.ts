/**
 * 内置探索能力（ExploreFeature 描述）目录。
 *
 * - 聚合 9 个机关能力（lion-rotation / lion-waterway / palace-gate / barrier / bridge-seat /
 *   mirror-door / key-door / bell-door / exit-gate）；
 * - 为已经抽出的通用能力补 ExploreFeature 描述：garden / enemies / chests / story-interact，
 *   以及御膳房用到的 hide-spot / follow-npc / timed-response / tutorial-steps；
 * - `create()` 先返回最小 runtime（空 actions / markers + debug 描述），场景接入由 Phase 3 后续完成。
 *
 * 重要：本文件**必须保持无 Phaser 顶层依赖**——`src/explore/registry.ts` 在模块加载时把
 * `BUILTIN_FEATURES` 灌进 `FEATURE_CATALOG`，而 registry 是纯数据注册表（Node 单测可直接 import）。
 * 因此：
 * - 8 个纯机关模块直接从各自文件 import（不经过 `./puzzles/index.ts`，那个 barrel 会带出 Phaser）；
 * - `palace-gate` 的真正实现 `./puzzles/palace-gate.ts` 顶层 import Phaser（仅用于纹理绘制），
 *   这里用等口径的配置解析 + 最小 runtime 壳代替（`parsePalaceGateConfig` 的校验规则逐条对齐，
 *   单测对拍）；Phase 3 场景接入时直接使用 `PUZZLE_FEATURE_BY_ID['palace-gate']` 的实现。
 * - garden / enemies / chests 的运行时类（FieldGarden / FieldEnemies / FieldChests）同样在后续
 *   场景接入时使用；这里只做配置校验/归一。
 */
import type {
  ExploreFeature,
  FeatureContext,
  FeatureRuntime,
  MapAction,
  MapMarker,
} from '../types';
import type { PalaceGateConfig, PalaceGateKindSpec } from './puzzles/palace-gate';
import { hideSpotFeature } from './kitchen/hide-spot';
import { followNpcFeature } from './kitchen/follow-npc';
import { timedResponseFeature } from './kitchen/timed-response';
import { tutorialStepsFeature } from './kitchen/tutorial-steps';
import { barrierFeature } from './puzzles/barrier';
import { bellDoorFeature } from './puzzles/bell-door';
import { bridgeSeatFeature } from './puzzles/bridge-seat';
import { exitGateFeature } from './puzzles/exit-gate';
import { keyDoorFeature } from './puzzles/key-door';
import { lionRotationFeature } from './puzzles/lion-rotation';
import { lionWaterwayFeature } from './puzzles/lion-waterway';
import { mirrorDoorFeature } from './puzzles/mirror-door';
import { scrutinyPatrolFeature } from './enemies/scrutiny';
import { storySequenceFeature } from './story-sequence';
import type { FixedChestLoot } from '../../rpg/chest-rewards';
import { isItemId } from '../../rpg/items';
import { isFragmentId } from '../../rpg/fragments';

// ---------------------------------------------------------------------------
// 配置解析小工具
// ---------------------------------------------------------------------------

function configObject(raw: unknown, feature: string): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${feature}: 配置必须是对象`);
  }
  return raw as Record<string, unknown>;
}

function optionalBoolean(
  input: Record<string, unknown>,
  key: string,
  fallback: boolean,
  feature: string,
): boolean {
  const value = input[key];
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') throw new Error(`${feature}: ${key} 必须是布尔值`);
  return value;
}

function optionalNonNegativeNumber(
  input: Record<string, unknown>,
  key: string,
  feature: string,
): number | undefined {
  const value = input[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${feature}: ${key} 必须是非负数字`);
  }
  return value;
}


function optionalNonEmptyString(
  input: Record<string, unknown>,
  key: string,
  feature: string,
): string | undefined {
  const value = input[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${feature}: ${key} 必须是非空字符串`);
  }
  return value;
}

function isTilePair(value: unknown): value is readonly [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'number' &&
    Number.isFinite(value[0]) &&
    typeof value[1] === 'number' &&
    Number.isFinite(value[1])
  );
}

function tilePair(value: unknown, label: string): readonly [number, number] {
  if (!isTilePair(value)) throw new Error(`${label} 必须是 [列, 行] 数字对`);
  return [value[0], value[1]];
}

function minimalRuntime(
  ctx: FeatureContext,
  feature: string,
  debug: () => unknown,
  markers: () => readonly MapMarker[] = () => [],
  actions: () => readonly MapAction[] = () => [],
): FeatureRuntime {
  let destroyed = false;
  return {
    update() {
      // 最小 runtime：场景接入前不推进任何表现状态。
    },
    destroy() {
      destroyed = true;
    },
    actions() {
      return destroyed ? [] : actions();
    },
    markers() {
      return destroyed ? [] : markers();
    },
    debug() {
      return { feature, mapId: ctx.mapId, destroyed, ...(debug() as Record<string, unknown>) };
    },
  };
}

// ---------------------------------------------------------------------------
// palace-gate（配置解析与 ./puzzles/palace-gate.ts 的 parsePalaceGateConfig 同口径）
// ---------------------------------------------------------------------------

export function parseBuiltinPalaceGateConfig(raw: unknown): PalaceGateConfig {
  if (!raw || typeof raw !== 'object') throw new Error('palace-gate: 配置必须是对象');
  const input = raw as Partial<PalaceGateConfig>;
  if (typeof input.textureKey !== 'string' || input.textureKey.length === 0) {
    throw new Error('palace-gate: textureKey 必须是非空字符串');
  }
  const textureWidth = Number(input.textureWidth);
  const textureHeight = Number(input.textureHeight);
  if (!Number.isFinite(textureWidth) || textureWidth <= 0) {
    throw new Error('palace-gate: textureWidth 必须是正数');
  }
  if (!Number.isFinite(textureHeight) || textureHeight <= 0) {
    throw new Error('palace-gate: textureHeight 必须是正数');
  }
  const knobs = input.knobs;
  if (!knobs || typeof knobs !== 'object') throw new Error('palace-gate: 缺少 knobs');
  for (const [key, value] of Object.entries({
    u: knobs.u,
    v: knobs.v,
    ringDiameterRatio: knobs.ringDiameterRatio,
  })) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      throw new Error(`palace-gate: knobs.${key} 必须是正数`);
    }
  }
  if (knobs.u > 1 || knobs.v > 1) throw new Error('palace-gate: knobs.u/v 必须在 0..1');
  const openMinScale = Number(input.openMinScale);
  if (!Number.isFinite(openMinScale) || openMinScale <= 0 || openMinScale > 1) {
    throw new Error('palace-gate: openMinScale 必须在 (0,1]');
  }
  const lintelHeight = Number(input.lintelHeight);
  const pierWidth = Number(input.pierWidth);
  const pierOutset = Number(input.pierOutset);
  for (const [key, value] of Object.entries({ lintelHeight, pierWidth, pierOutset })) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new Error(`palace-gate: ${key} 必须是非负数`);
    }
  }
  if (!input.kinds || typeof input.kinds !== 'object' || Object.keys(input.kinds).length === 0) {
    throw new Error('palace-gate: kinds 不能为空');
  }
  const kinds: Record<string, PalaceGateKindSpec> = {};
  for (const [kind, spec] of Object.entries(input.kinds)) {
    if (!spec || typeof spec !== 'object') throw new Error(`palace-gate: kinds.${kind} 必须是对象`);
    const netWidth = Number(spec.netWidth);
    const leafHeight = Number(spec.leafHeight);
    if (!Number.isFinite(netWidth) || netWidth <= 0) {
      throw new Error(`palace-gate: kinds.${kind}.netWidth 必须是正数`);
    }
    if (!Number.isFinite(leafHeight) || leafHeight <= 0) {
      throw new Error(`palace-gate: kinds.${kind}.leafHeight 必须是正数`);
    }
    kinds[kind] = {
      netWidth,
      leafHeight,
      ...(spec.speed === undefined ? {} : { speed: spec.speed }),
    };
  }
  return {
    textureKey: input.textureKey,
    textureWidth,
    textureHeight,
    knobs: { u: knobs.u, v: knobs.v, ringDiameterRatio: knobs.ringDiameterRatio },
    openMinScale,
    lintelHeight,
    pierWidth,
    pierOutset,
    kinds,
  };
}

export const palaceGateFeatureShell: ExploreFeature<PalaceGateConfig> = {
  id: 'palace-gate',
  title: '竖向双扇宫门',
  parseConfig: parseBuiltinPalaceGateConfig,
  create(ctx: FeatureContext, cfg: PalaceGateConfig): FeatureRuntime {
    return minimalRuntime(ctx, 'palace-gate', () => ({
      textureKey: cfg.textureKey,
      textureSize: { width: cfg.textureWidth, height: cfg.textureHeight },
      openMinScale: cfg.openMinScale,
      kinds: Object.keys(cfg.kinds),
    }));
  },
};

// ---------------------------------------------------------------------------
// garden
// ---------------------------------------------------------------------------

export interface GardenFeatureConfig {
  /** `field-garden` = 走通用宫苑绘制器；`static` = 单张烘焙底图（御膳房）。 */
  readonly renderer: 'field-garden' | 'static';
  readonly fogReveal: boolean;
  readonly treeOcclusion: boolean;
  readonly ambientFx: boolean;
}

export function parseGardenConfig(raw: unknown): GardenFeatureConfig {
  const input = configObject(raw, 'garden');
  const renderer = input.renderer ?? 'field-garden';
  if (renderer !== 'field-garden' && renderer !== 'static') {
    throw new Error('garden: renderer 只能是 "field-garden" 或 "static"');
  }
  return {
    renderer,
    fogReveal: optionalBoolean(input, 'fogReveal', true, 'garden'),
    treeOcclusion: optionalBoolean(input, 'treeOcclusion', renderer === 'field-garden', 'garden'),
    ambientFx: optionalBoolean(input, 'ambientFx', renderer === 'field-garden', 'garden'),
  };
}

export const gardenFeature: ExploreFeature<GardenFeatureConfig> = {
  id: 'garden',
  title: '宫苑地景（底图 / 立物 / 水面）',
  parseConfig: parseGardenConfig,
  create(ctx: FeatureContext, cfg: GardenFeatureConfig): FeatureRuntime {
    return minimalRuntime(ctx, 'garden', () => ({
      renderer: cfg.renderer,
      fogReveal: cfg.fogReveal,
      treeOcclusion: cfg.treeOcclusion,
      ambientFx: cfg.ambientFx,
    }));
  },
};

// ---------------------------------------------------------------------------
// enemies
// ---------------------------------------------------------------------------

export interface EnemiesFeatureConfig {
  readonly handler: 'field-enemies';
  readonly defaultRespawnMs: number;
  readonly flowerRespawnMs?: number;
  readonly disguiseMs?: number;
  /** 让路条件字段（坤宁宫 `jiangfeiForm`）。 */
  readonly yieldWhen?: string;
  readonly storyGuards: boolean;
  readonly flowerIdentity: boolean;
  readonly keyCarrier: boolean;
  readonly echo: boolean;
}

export function parseEnemiesConfig(raw: unknown): EnemiesFeatureConfig {
  const input = configObject(raw, 'enemies');
  const handler = input.handler ?? 'field-enemies';
  if (handler !== 'field-enemies') throw new Error('enemies: handler 只能是 "field-enemies"');
  const defaultRespawnMs = optionalNonNegativeNumber(input, 'defaultRespawnMs', 'enemies') ?? 30000;
  const flowerRespawnMs = optionalNonNegativeNumber(input, 'flowerRespawnMs', 'enemies');
  const disguiseMs = optionalNonNegativeNumber(input, 'disguiseMs', 'enemies');
  const yieldWhen = optionalNonEmptyString(input, 'yieldWhen', 'enemies');
  return {
    handler,
    defaultRespawnMs,
    ...(flowerRespawnMs === undefined ? {} : { flowerRespawnMs }),
    ...(disguiseMs === undefined ? {} : { disguiseMs }),
    ...(yieldWhen === undefined ? {} : { yieldWhen }),
    storyGuards: optionalBoolean(input, 'storyGuards', false, 'enemies'),
    flowerIdentity: optionalBoolean(input, 'flowerIdentity', false, 'enemies'),
    keyCarrier: optionalBoolean(input, 'keyCarrier', false, 'enemies'),
    echo: optionalBoolean(input, 'echo', false, 'enemies'),
  };
}

export const enemiesFeature: ExploreFeature<EnemiesFeatureConfig> = {
  id: 'enemies',
  title: '巡逻敌人（视野 / 追击 / 遭遇战）',
  parseConfig: parseEnemiesConfig,
  create(ctx: FeatureContext, cfg: EnemiesFeatureConfig): FeatureRuntime {
    return minimalRuntime(ctx, 'enemies', () => ({
      handler: cfg.handler,
      defaultRespawnMs: cfg.defaultRespawnMs,
      flowerRespawnMs: cfg.flowerRespawnMs ?? null,
      disguiseMs: cfg.disguiseMs ?? null,
      yieldWhen: cfg.yieldWhen ?? null,
      storyGuards: cfg.storyGuards,
      flowerIdentity: cfg.flowerIdentity,
      keyCarrier: cfg.keyCarrier,
      echo: cfg.echo,
    }));
  },
};

// ---------------------------------------------------------------------------
// chests
// ---------------------------------------------------------------------------

/**
 * 宝箱实体定义（单一类型化定义）。
 *
 * DataMapScene 的 `dataMapChestConfig` 与 `parseChestsConfig` 共用此形状：
 * `id` 非空唯一、`at` 是 tile 坐标的 [列, 行] 两个有限数、`chips` 是非负有限数、`label` 可选非空字符串。
 */
export interface ChestDef {
  readonly fixed?: FixedChestLoot;
  readonly id: string;
  readonly at: readonly [number, number];
  readonly chips: number;
  readonly label?: string;
}

export interface ChestsFeatureConfig {
  readonly handler: 'field-chests';
  readonly openRadius: number;
  /** `flags` = 写 `run.flags['chest.<id>']`（御膳房）；`map-state` = 写地图状态 `chests`（慈宁宫/坤宁宫）。 */
  readonly store: 'flags' | 'map-state';
  /**
   * 宝箱 id 声明。旧专用场景（慈宁宫/坤宁宫/御膳房）可以只声明 chestIds，实体由场景自带；
   * DataMap 地图必须同时提供一一对应的 `chests` 实体定义。
   */
  readonly chestIds?: readonly string[];
  /** 数据驱动宝箱实体（位置 / 碎屑 / 可选标签）；与 `chestIds` 同时出现时必须逐项完全一致。 */
  readonly chests?: readonly ChestDef[];
}

function parseChestDefs(raw: unknown): readonly ChestDef[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('chests: chests 必须是非空数组');
  }
  const seen = new Set<string>();
  return raw.map((item, index): ChestDef => {
    const p = `chests[${index}]`;
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new Error(`${p}: 必须是对象`);
    }
    const entry = item as Record<string, unknown>;
    const id = entry.id;
    if (typeof id !== 'string' || id.trim().length === 0) {
      throw new Error(`${p}.id: 必须是非空字符串`);
    }
    if (seen.has(id)) throw new Error(`${p}.id: 重复的宝箱 id "${id}"`);
    seen.add(id);
    const at = tilePair(entry.at, `${p}.at`);
    const chips = entry.chips;
    if (typeof chips !== 'number' || !Number.isFinite(chips) || chips < 0) {
      throw new Error(`${p}.chips: 必须是非负有限数字`);
    }
    let label: string | undefined;
    if (entry.label !== undefined) {
      if (typeof entry.label !== 'string' || entry.label.trim().length === 0) {
        throw new Error(`${p}.label: 必须是非空字符串`);
      }
      label = entry.label;
    }
    let fixed: FixedChestLoot | undefined;
    if (entry.fixed !== undefined) {
      const { item, fragment, count } = configObject(entry.fixed, `${p}.fixed`);
      if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > 99 || !Number.isInteger(chips)) {
        throw new Error(`${p}.fixed: 数量必须为 1–99 整数，碎屑必须为整数`);
      }
      if (item !== undefined && (!isItemId(String(item)) || typeof item !== 'string' || item === 'chip' || item === 'phone')) {
        throw new Error(`${p}.fixed: 非法补给`);
      }
      if (fragment !== undefined && (typeof fragment !== 'string' || !isFragmentId(fragment))) {
        throw new Error(`${p}.fixed: 非法碎片`);
      }
      if (item === undefined && fragment === undefined && chips === 0) throw new Error(`${p}.fixed: 不得为空箱`);
      fixed = { count, ...(item === undefined ? {} : { item }), ...(fragment === undefined ? {} : { fragment }) } as FixedChestLoot;
    }
    return { id, at, chips, ...(label === undefined ? {} : { label }), ...(fixed ? { fixed } : {}) };
  });
}

export function parseChestsConfig(raw: unknown): ChestsFeatureConfig {
  const input = configObject(raw, 'chests');
  const handler = input.handler ?? 'field-chests';
  if (handler !== 'field-chests') throw new Error('chests: handler 只能是 "field-chests"');
  const openRadius = input.openRadius ?? 120;
  if (typeof openRadius !== 'number' || !Number.isFinite(openRadius) || openRadius <= 0) {
    throw new Error('chests: openRadius 必须是正数');
  }
  const store = input.store ?? 'map-state';
  if (store !== 'flags' && store !== 'map-state') {
    throw new Error('chests: store 只能是 "flags" 或 "map-state"');
  }
  let chestIds: readonly string[] | undefined;
  if (input.chestIds !== undefined) {
    if (!Array.isArray(input.chestIds) || input.chestIds.length === 0) {
      throw new Error('chests: chestIds 必须是非空字符串数组');
    }
    const seen = new Set<string>();
    for (const id of input.chestIds) {
      if (typeof id !== 'string' || id.trim().length === 0) {
        throw new Error('chests: chestIds 元素必须是非空字符串');
      }
      if (seen.has(id)) throw new Error(`chests: chestIds 重复 "${id}"`);
      seen.add(id);
    }
    chestIds = [...input.chestIds] as string[];
  }
  let chests: readonly ChestDef[] | undefined;
  if (input.chests !== undefined) {
    chests = parseChestDefs(input.chests);
  }
  if (chestIds !== undefined && chests !== undefined) {
    const ids = chests.map((chest) => chest.id);
    if (chestIds.length !== ids.length) {
      throw new Error(
        `chests: chestIds 与 chests 数量不一致（chestIds ${chestIds.length} 个，chests ${ids.length} 个）`,
      );
    }
    for (let index = 0; index < ids.length; index += 1) {
      if (chestIds[index] !== ids[index]) {
        throw new Error(
          `chests: chestIds 与 chests ids 不一致（第 ${index + 1} 个：chestIds "${chestIds[index]}"，chests "${ids[index]}"）`,
        );
      }
    }
  }
  return {
    handler,
    openRadius,
    store,
    ...(chestIds === undefined ? {} : { chestIds }),
    ...(chests === undefined ? {} : { chests }),
  };
}

export const chestsFeature: ExploreFeature<ChestsFeatureConfig> = {
  id: 'chests',
  title: '一次性宝箱',
  parseConfig: parseChestsConfig,
  create(ctx: FeatureContext, cfg: ChestsFeatureConfig): FeatureRuntime {
    return minimalRuntime(ctx, 'chests', () => ({
      handler: cfg.handler,
      openRadius: cfg.openRadius,
      store: cfg.store,
      chestIds: cfg.chestIds ?? [],
      chests: cfg.chests ?? [],
    }));
  },
};

// ---------------------------------------------------------------------------
// story-interact
// ---------------------------------------------------------------------------

export interface StoryInteractPointConfig {
  readonly id: string;
  readonly point?: string;
  readonly tile?: readonly [number, number];
  readonly radius?: number;
  readonly label: string;
  readonly script?: string;
  readonly once?: boolean;
  readonly requiresFlag?: string;
  readonly kind?: 'interact' | 'trigger';
}

export interface StoryInteractFeatureConfig {
  readonly points: readonly StoryInteractPointConfig[];
}

export function parseStoryInteractConfig(raw: unknown): StoryInteractFeatureConfig {
  const input = configObject(raw, 'story-interact');
  if (!Array.isArray(input.points)) throw new Error('story-interact: points 必须是数组');
  const seen = new Set<string>();
  const points = input.points.map((item, index): StoryInteractPointConfig => {
    const p = `story-interact: points[${index}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`${p} 必须是对象`);
    }
    const point = item as Record<string, unknown>;
    if (typeof point.id !== 'string' || point.id.trim().length === 0) {
      throw new Error(`${p}.id 必须是非空字符串`);
    }
    if (seen.has(point.id)) throw new Error(`story-interact: points id 重复 "${point.id}"`);
    seen.add(point.id);
    if (typeof point.label !== 'string' || point.label.trim().length === 0) {
      throw new Error(`${p}.label 必须是非空字符串`);
    }
    if (point.point === undefined && point.tile === undefined) {
      throw new Error(`${p} 必须至少提供 point 或 tile`);
    }
    if (point.point !== undefined && (typeof point.point !== 'string' || point.point.trim().length === 0)) {
      throw new Error(`${p}.point 必须是非空字符串`);
    }
    const tile = point.tile === undefined ? undefined : tilePair(point.tile, `${p}.tile`);
    const radius = point.radius;
    if (radius !== undefined && (typeof radius !== 'number' || !Number.isFinite(radius) || radius <= 0)) {
      throw new Error(`${p}.radius 必须是正数`);
    }
    const script = point.script;
    if (script !== undefined && (typeof script !== 'string' || script.trim().length === 0)) {
      throw new Error(`${p}.script 必须是非空字符串`);
    }
    const requiresFlag = point.requiresFlag;
    if (
      requiresFlag !== undefined &&
      (typeof requiresFlag !== 'string' || requiresFlag.trim().length === 0)
    ) {
      throw new Error(`${p}.requiresFlag 必须是非空字符串`);
    }
    const kind = point.kind ?? 'interact';
    if (kind !== 'interact' && kind !== 'trigger') {
      throw new Error(`${p}.kind 只能是 "interact" 或 "trigger"`);
    }
    const once = optionalBoolean(point, 'once', false, p);
    return {
      id: point.id,
      ...(point.point === undefined ? {} : { point: point.point as string }),
      ...(tile === undefined ? {} : { tile }),
      ...(radius === undefined ? {} : { radius: radius as number }),
      label: point.label,
      ...(script === undefined ? {} : { script: script as string }),
      ...(requiresFlag === undefined ? {} : { requiresFlag: requiresFlag as string }),
      kind,
      once,
    };
  });
  return { points };
}

export const storyInteractFeature: ExploreFeature<StoryInteractFeatureConfig> = {
  id: 'story-interact',
  title: '剧情交互点',
  parseConfig: parseStoryInteractConfig,
  create(ctx: FeatureContext, cfg: StoryInteractFeatureConfig): FeatureRuntime {
    const markers: MapMarker[] = cfg.points
      .filter((p) => p.point !== undefined)
      .map((p) => ({
        id: `story-interact.${p.id}.marker`,
        kind: 'point',
        target: p.point as string,
        label: p.label,
        layer: 'world',
      }));
    const actions = (): readonly MapAction[] =>
      cfg.points.map((p) => {
        const at = p.point === undefined ? undefined : ctx.points[p.point];
        return {
          id: `story-interact.${p.id}`,
          label: p.label,
          kind: p.kind ?? 'interact',
          ...(p.point === undefined ? {} : { point: p.point }),
          ...(at === undefined ? {} : { at }),
          ...(p.tile === undefined ? {} : { tile: p.tile }),
          ...(p.radius === undefined ? {} : { radius: p.radius }),
          available: p.requiresFlag === undefined || ctx.state.get(p.requiresFlag) === true,
          invoke: () => {
            if (p.requiresFlag !== undefined && ctx.state.get(p.requiresFlag) !== true) return;
            if (p.once === true && ctx.state.get(`story-interact.${p.id}.done`) === true) return;
            if (p.once === true) ctx.state.set(`story-interact.${p.id}.done`, true);
            if (p.script !== undefined) ctx.world.playScript(p.script);
          },
        } satisfies MapAction;
      });
    return minimalRuntime(
      ctx,
      'story-interact',
      () => ({ points: cfg.points.length }),
      () => markers,
      actions,
    );
  },
};

// ---------------------------------------------------------------------------
// 御膳房通用能力（hide-spot / follow-npc / timed-response / tutorial-steps）
//
// 真实实现已抽到 `./kitchen/*`（纯逻辑 + ExploreFeature 定义 + Phaser 运行时），
// 这里只做重导出，保持 builtin 的导出面不变；其它地图可直接按 feature id 选配。
// ---------------------------------------------------------------------------

export {
  hideSpotFeature,
  parseHideSpotConfig,
  type HideSpotFeatureConfig,
  type HideSpotKind,
  type HideSpotPointConfig,
} from './kitchen/hide-spot';
export {
  followNpcFeature,
  parseFollowNpcConfig,
  type FollowNpcFeatureConfig,
  type FollowNpcStopConfig,
} from './kitchen/follow-npc';
export {
  timedResponseFeature,
  parseTimedResponseConfig,
  type TimedResponseFeatureConfig,
} from './kitchen/timed-response';
export {
  tutorialStepsFeature,
  parseTutorialStepsConfig,
  type TutorialStepsFeatureConfig,
} from './kitchen/tutorial-steps';
// ---------------------------------------------------------------------------
// 聚合目录
// ---------------------------------------------------------------------------

/**
 * 全部内置 feature（顺序：先 9 个机关，再通用能力）。
 *
 * 注意 `palace-gate` 在这一层是 shell（见文件头注释）；其余 8 个机关是 `./puzzles/*` 的真实对象。
 */
export const BUILTIN_FEATURES: readonly ExploreFeature<any>[] = [
  lionRotationFeature,
  lionWaterwayFeature,
  palaceGateFeatureShell,
  barrierFeature,
  bridgeSeatFeature,
  mirrorDoorFeature,
  keyDoorFeature,
  bellDoorFeature,
  exitGateFeature,
  gardenFeature,
  enemiesFeature,
  chestsFeature,
  storyInteractFeature,
  hideSpotFeature,
  followNpcFeature,
  timedResponseFeature,
  tutorialStepsFeature,
  scrutinyPatrolFeature,
  storySequenceFeature,
];

/** 内置 feature id 列表（顺序同 `BUILTIN_FEATURES`）。 */
export const BUILTIN_FEATURE_IDS: readonly string[] = BUILTIN_FEATURES.map((feature) => feature.id);

/** 内置 feature 按 id 的查找表（静态快照；运行时请用 registry 的 `getFeature`）。 */
export const BUILTIN_FEATURE_BY_ID: Readonly<Record<string, ExploreFeature<any>>> = Object.freeze(
  Object.fromEntries(BUILTIN_FEATURES.map((feature) => [feature.id, feature])),
);
