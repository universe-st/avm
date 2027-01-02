/**
 * 数据驱动探索地图的纯逻辑装配层（Node 可直接 import，不依赖 Phaser 运行期）。
 *
 * 目标（docs/PLAN-EXPLORE-FRAMEWORK.md §7 Phase 4）：新地图只写 `ExploreMapDef` 数据包，
 * 状态规整/读写、房间与巡逻派生、阶段表解析、触发器上下文、剧本拍拆解、区域地图规格
 * 全部由这里从数据推导，场景类只负责把通用模块（FieldGarden / FieldEnemies / FieldChests）
 * 接起来。本文件不出现任何具体地图 id / 名称分支。
 */

import type { ControlSettings } from '../app/settings';
import { normalizeDirection } from '../map/core/collision';
import type { Facing, MapPoint, PatrolDef, RoomDef } from '../map/types';
import type { ChestResult } from '../rpg/chest-rewards';
import { openFieldChest } from '../rpg/chest-open';
import type { RunStateV1 } from '../rpg/run-state';
import type { DialogueLine } from '../story/dialogue';
import type { QuestId, QuestView } from '../story/quests';
import type { AreaMapDrawSpec, AreaMapMarker, AreaMapTerrainBlock } from '../ui/area-map-draw';
import { buildAreaMapSpec, facingWedgeRad } from './area-map-spec';
import { parseChestsConfig, type ChestDef } from './features/builtin';
import type { FieldGardenDef } from './features/garden/garden-types';
import {
  evaluateCondition,
  resolveGuidePlan,
  type GuideStageDef,
  type ResolvedGuideStage,
} from './guide-plan';
import {
  createMapStateAccessors,
  sanitizeBool,
  sanitizeExploredTiles,
  sanitizeIds,
  sanitizeRespawnClock,
  tileKey,
  type MapStateAccessors,
  type MapStateAdapter,
} from './state';
import { buildTriggerContext, markTriggerFired, type TriggerContext, type TriggerEngine } from './triggers';
import type {
  BeatDef,
  CueBeatDef,
  ExploreMapDef,
  LineBeatDef,
  ScriptDef,
  StageDef,
  StateFieldSchema,
  TriggerActionDef,
  TriggerRuleDef,
  WaitBeatDef,
} from './types';

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function nonNegative(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function clampNumber(value: number, min?: number, max?: number): number {
  let next = value;
  if (typeof min === 'number' && Number.isFinite(min)) next = Math.max(min, next);
  if (typeof max === 'number' && Number.isFinite(max)) next = Math.min(max, next);
  return next;
}

/** 正则字符串 → RegExp；非法/缺省返回 null。 */
function patternFrom(source: unknown): RegExp | null {
  if (typeof source !== 'string' || source.length === 0) return null;
  try {
    return new RegExp(source);
  } catch {
    return null;
  }
}

const DEFAULT_ID_PATTERN = /^[A-Za-z0-9._-]+$/;
const CLEARED_ID_PATTERN = /^[A-Za-z0-9._-]+$/;
const FLAG_KEY_MAX = 64;
const FLAG_KEY_LENGTH_MAX = 120;
const FLAG_TEXT_MAX = 200;
const ARRAY_ITEM_MAX_LENGTH = 120;
const DATA_MAP_RESPAWN_MAX_MS = 120_000;

// ---------------------------------------------------------------------------
// 状态 schema：通用白名单 vs 自定义字段
// ---------------------------------------------------------------------------

/** 场景工作副本（`chests` / 开箱记录只在持久化快照里，由 accessor 单独管理）。 */
export interface DataMapState {
  explored: string[];
  cleared: string[];
  respawnMs: Record<string, number>;
  flags: Record<string, unknown>;
  [key: string]: unknown;
}

/** 持久化快照：`run.maps[mapId]` 里的完整对象。 */
export interface DataMapSnapshot extends DataMapState {
  chests: string[];
}

const RESERVED_STATE_FIELDS = new Set(['explored', 'cleared', 'respawnMs', 'flags', 'chests']);

/** 通用 `flags` 桶：只收标量（boolean / 有限数字 / 短字符串），最多 64 项。 */
export function sanitizeDataMapFlags(value: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!isPlainRecord(value)) return out;
  for (const key of Object.keys(value)) {
    if (Object.keys(out).length >= FLAG_KEY_MAX) break;
    if (key.length === 0 || key.length > FLAG_KEY_LENGTH_MAX) continue;
    const raw = value[key];
    if (typeof raw === 'boolean') out[key] = raw;
    else if (typeof raw === 'number' && Number.isFinite(raw)) out[key] = raw;
    else if (typeof raw === 'string' && raw.length <= FLAG_TEXT_MAX) out[key] = raw;
  }
  return out;
}

function acceptString(raw: unknown, field: StateFieldSchema): string | null {
  if (typeof raw !== 'string') return null;
  let next = raw;
  if (typeof field.maxLength === 'number' && field.maxLength >= 0) {
    next = next.slice(0, Math.floor(field.maxLength));
  }
  if (Array.isArray(field.enum) && !field.enum.some((entry) => typeof entry === 'string' && entry === next)) {
    return null;
  }
  const pattern = patternFrom(field.pattern);
  if (pattern && !pattern.test(next)) return null;
  return next;
}

function sanitizeStringList(raw: readonly unknown[], field: StateFieldSchema): string[] {
  const limitWord = typeof field.maxLength === 'number' && field.maxLength > 0
    ? Math.floor(field.maxLength)
    : 64;
  if (Array.isArray(field.enum)) {
    const allowed = new Set(field.enum.map((entry) => String(entry)));
    const out: string[] = [];
    for (const item of raw) {
      if (out.length >= limitWord) break;
      if (typeof item !== 'string' || !allowed.has(item)) continue;
      if (!out.includes(item)) out.push(item);
    }
    return out;
  }
  const pattern = patternFrom(field.pattern) ?? DEFAULT_ID_PATTERN;
  return sanitizeIds(raw, { limit: limitWord, maxLength: ARRAY_ITEM_MAX_LENGTH, pattern });
}

function sanitizeNumberList(raw: readonly unknown[], field: StateFieldSchema): number[] {
  const limitWord = typeof field.maxLength === 'number' && field.maxLength > 0
    ? Math.floor(field.maxLength)
    : 32;
  const out: number[] = [];
  for (const item of raw) {
    if (out.length >= limitWord) break;
    if (typeof item !== 'number' || !Number.isFinite(item)) continue;
    out.push(clampNumber(item, field.min, field.max));
  }
  return out;
}

function pointFrom(value: unknown): { readonly x: number; readonly y: number } | null {
  if (Array.isArray(value) && value.length >= 2) {
    const x = value[0];
    const y = value[1];
    if (typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)) {
      return { x, y };
    }
    return null;
  }
  if (isPlainRecord(value)) {
    const x = value.x;
    const y = value.y;
    if (typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)) {
      return { x, y };
    }
  }
  return null;
}

function sanitizeFieldValue(raw: unknown, field: StateFieldSchema): unknown {
  switch (field.type) {
    case 'boolean':
      return typeof raw === 'boolean' ? raw : sanitizeBool(field.default);
    case 'number': {
      const candidate = typeof raw === 'number' && Number.isFinite(raw)
        ? raw
        : typeof field.default === 'number' && Number.isFinite(field.default)
          ? field.default
          : 0;
      return clampNumber(candidate, field.min, field.max);
    }
    case 'string': {
      const accepted = acceptString(raw, field);
      if (accepted !== null) return accepted;
      const fallback = acceptString(field.default, field);
      return fallback ?? '';
    }
    case 'string[]': {
      const list = Array.isArray(raw)
        ? raw
        : Array.isArray(field.default)
          ? field.default
          : [];
      return sanitizeStringList(list, field);
    }
    case 'number[]': {
      const list = Array.isArray(raw)
        ? raw
        : Array.isArray(field.default)
          ? field.default
          : [];
      return sanitizeNumberList(list, field);
    }
    case 'point': {
      const resolved = pointFrom(raw) ?? pointFrom(field.default);
      if (resolved) return { x: resolved.x, y: resolved.y };
      return field.nullable === true ? null : { x: 0, y: 0 };
    }
    case 'record':
    case 'flags': {
      const record = isPlainRecord(raw)
        ? raw
        : isPlainRecord(field.default)
          ? field.default
          : {};
      return sanitizeDataMapFlags(record);
    }
    default:
      return undefined;
  }
}

// ---------------------------------------------------------------------------
// 状态模型（schema 驱动，统一走 run.maps[mapId]）
// ---------------------------------------------------------------------------

/** 数据包 `chests` feature 配置里携带的宝箱条目（与 `ChestsFeatureConfig.chests` 同一定义）。 */
export type DataMapChestDef = ChestDef;

export interface DataMapChestConfig {
  readonly chests: readonly DataMapChestDef[];
  /** `chestIds` 声明（未声明时即 `chests` 的 id 序列）；装配前必须与 `chests` 逐项一致。 */
  readonly declaredIds: readonly string[];
  readonly openRadius: number;
}

export interface DataMapStateModel {
  readonly mapId: string;
  readonly accessors: MapStateAccessors<DataMapSnapshot, DataMapState>;
  fresh(): DataMapSnapshot;
  sanitize(raw: unknown): DataMapSnapshot;
  /** 读工作副本（不含 chests；数组/对象已是新副本，可安全原地改）。 */
  readState(run: RunStateV1): DataMapState;
  /** 写回工作副本（保留当前周目里的已开箱记录）。 */
  writeState(run: RunStateV1, state: DataMapState): RunStateV1;
  toSnapshot(state: DataMapState, chests: readonly string[]): DataMapSnapshot;
  setExplored(state: DataMapState, explored: Iterable<string>): void;
  openedChestIds(run: RunStateV1): readonly string[];
  openChest(run: RunStateV1, id: string, chests: readonly DataMapChestDef[]): ChestResult;
}

/** 用 `ExploreMapDef.state` 的 schema 创建该地图的通用状态模型。 */
export function createDataMapStateModel(
  def: Pick<ExploreMapDef, 'id' | 'state'>,
): DataMapStateModel {
  const schema = def.state;
  const fields = schema?.fields ?? {};
  const chestPattern = patternFrom(schema?.chestIdPattern) ?? DEFAULT_ID_PATTERN;

  const sanitize = (raw: unknown): DataMapSnapshot => {
    const src = isPlainRecord(raw) ? raw : {};
    const cleared = sanitizeIds(src.cleared, {
      limit: nonNegative(schema?.maxCleared, 64),
      maxLength: 64,
      pattern: CLEARED_ID_PATTERN,
    });
    const explored = sanitizeExploredTiles(src.explored, {
      limit: nonNegative(schema?.maxExplored, 4096),
    });
    const respawnMs = sanitizeRespawnClock(src.respawnMs, cleared, DATA_MAP_RESPAWN_MAX_MS);
    const flags = sanitizeDataMapFlags(src.flags);
    const chests = sanitizeIds(src.chests, {
      limit: nonNegative(schema?.maxChests, 32),
      maxLength: 64,
      pattern: chestPattern,
    });
    const out: Record<string, unknown> = { explored, cleared, respawnMs, flags, chests };
    for (const [name, field] of Object.entries(fields)) {
      if (RESERVED_STATE_FIELDS.has(name) || !isPlainRecord(field)) continue;
      const value = sanitizeFieldValue(src[name], field);
      if (value !== undefined) out[name] = value;
    }
    return out as unknown as DataMapSnapshot;
  };

  const toSnapshot = (state: DataMapState, chests: readonly string[]): DataMapSnapshot => {
    const { explored, cleared, respawnMs, flags, ...custom } = state;
    return sanitize({
      explored,
      cleared,
      respawnMs,
      flags,
      ...custom,
      chests: [...chests],
    });
  };

  const adapter: MapStateAdapter<DataMapSnapshot, DataMapState> = {
    mapId: def.id,
    fresh: () => sanitize({}),
    sanitize,
    toSnapshot,
    chestsOf: (snapshot) => snapshot.chests,
    withChests: (snapshot, chests) => ({ ...snapshot, chests: [...chests] }),
    chestIdPattern: chestPattern,
  };
  const accessors = createMapStateAccessors<DataMapSnapshot, DataMapState>(adapter);

  const readState = (run: RunStateV1): DataMapState => {
    const snapshot = accessors.read(run);
    const { chests: _chests, ...state } = snapshot;
    return state;
  };

  const writeState = (run: RunStateV1, state: DataMapState): RunStateV1 =>
    accessors.write(run, state);

  const setExplored = (state: DataMapState, explored: Iterable<string>): void => {
    state.explored = sanitizeExploredTiles([...explored], {
      limit: nonNegative(schema?.maxExplored, 4096),
    });
  };

  const openedChestIds = (run: RunStateV1): readonly string[] => [...accessors.openedChests(run)];

  const openChest = (
    run: RunStateV1,
    id: string,
    chests: readonly DataMapChestDef[],
  ): ChestResult =>
    openFieldChest(run, id, chests, {
      isOpened: (target, chestId) => accessors.chestOpened(target, chestId),
      withOpened: (target, chestId) => accessors.withChestOpened(target, chestId),
    });

  return {
    mapId: def.id,
    accessors,
    fresh: adapter.fresh,
    sanitize,
    readState,
    writeState,
    toSnapshot,
    setExplored,
    openedChestIds,
    openChest,
  };
}

// ---------------------------------------------------------------------------
// 宝箱 feature 配置（数据都在 feature config 里：位置 / 碎屑 / 交互半径）
// ---------------------------------------------------------------------------

/**
 * 断言宝箱声明（`chestIds`）与实际实体定义（`chests`）数量与 id 一一对应。
 * DataMap 装配（`dataMapChestConfig` / DataMapScene）遇到不匹配直接抛错，不允许只注册不落地。
 */
export function assertDataMapChestBinding(
  declaredIds: readonly string[],
  chests: readonly DataMapChestDef[],
  mapId?: string,
): void {
  const prefix = mapId ? `[${mapId}] ` : '';
  const declaredSeen = new Set<string>();
  for (const id of declaredIds) {
    if (declaredSeen.has(id)) throw new Error(`${prefix}chests 声明 id 重复 "${id}"`);
    declaredSeen.add(id);
  }
  const entitySeen = new Set<string>();
  for (const chest of chests) {
    if (entitySeen.has(chest.id)) throw new Error(`${prefix}chests 实体 id 重复 "${chest.id}"`);
    entitySeen.add(chest.id);
  }
  if (declaredIds.length !== chests.length) {
    throw new Error(
      `${prefix}chests 声明 ${declaredIds.length} 个宝箱，但实体定义为 ${chests.length} 个（声明与实体必须一一对应）`,
    );
  }
  for (let index = 0; index < declaredIds.length; index += 1) {
    const declared = declaredIds[index]!;
    const entity = chests[index]!;
    if (declared !== entity.id) {
      throw new Error(
        `${prefix}chests 声明与实体 id 不一致：第 ${index + 1} 个声明 "${declared}"，实体为 "${entity.id}"`,
      );
    }
  }
}

/**
 * 读取并严格校验 DataMap 宝箱配置（fail-fast）。
 *
 * - `parseChestsConfig` 负责条目字段校验与 `chestIds`/`chests` 一致性；
 * - 仅有 `chestIds`（旧专用场景配置）在 DataMap 装配时因缺少实体定义而抛错；
 * - 没有 chests feature 的地图视为 0 声明 / 0 实体。
 */
export function dataMapChestConfig(def: ExploreMapDef): DataMapChestConfig {
  const entries = def.features.filter((candidate) => candidate.feature === 'chests');
  if (entries.length > 1) {
    throw new Error(`[${def.id}] chests feature 只能声明一次（当前 ${entries.length} 个）`);
  }
  const entry = entries[0];
  if (!entry) return { chests: [], declaredIds: [], openRadius: 120 };
  let parsed: ReturnType<typeof parseChestsConfig>;
  try {
    parsed = parseChestsConfig(entry.config);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`[${def.id}] ${message}`);
  }
  const chests = parsed.chests ?? [];
  const declaredIds = parsed.chestIds ?? chests.map((chest) => chest.id);
  assertDataMapChestBinding(declaredIds, chests, def.id);
  return {
    chests,
    declaredIds,
    openRadius: parsed.openRadius,
  };
}

// ---------------------------------------------------------------------------
// 房间 / 巡逻派生
// ---------------------------------------------------------------------------

/** 把 `def.enemies.patrols` 转成 RoomDef 的 `PatrolDef[]`（`path` 缺失的站桩怪用 `at` 兜底）。 */
export function dataMapPatrolDefs(def: ExploreMapDef): PatrolDef[] {
  const out: PatrolDef[] = [];
  for (const unit of def.enemies.patrols) {
    const rawPath = unit.path && unit.path.length > 0
      ? unit.path
      : unit.at !== undefined
        ? [unit.at]
        : [];
    const path = rawPath.map(([col, row]) => [Math.floor(col), Math.floor(row)] as const);
    if (path.length === 0) continue;
    out.push({
      id: unit.id,
      kind: unit.kind === 'guard' ? 'guard' : 'phantom',
      path,
      speed: nonNegative(unit.speed, 60),
      ...(unit.chaseSpeed !== undefined ? { chaseSpeed: nonNegative(unit.chaseSpeed, 0) } : {}),
      pauseMs: nonNegative(unit.pauseMs, 500),
      scanDeg: nonNegative(unit.scanDeg, 60),
      vision: unit.vision ?? { fovDeg: 70, rangeTiles: 3.5 },
      ...(unit.label !== undefined ? { label: unit.label } : {}),
    });
  }
  return out;
}

/** 用数据包构造实际运行的房间（把敌人 patrols 挂进 RoomDef）。 */
export function buildDataMapRoom(def: ExploreMapDef): RoomDef {
  const patrols = dataMapPatrolDefs(def);
  if (patrols.length === 0) return def.room;
  return { ...def.room, patrols };
}

/** 数据地图敌人遭遇用的默认 battleId（未声明战斗分组/战斗表时给稳定兜底 id）。 */
export function dataMapEnemyBattleId(def: ExploreMapDef): string {
  return def.enemies.battleGroups?.[0]?.battleId ?? def.battles?.[0]?.battleId ?? `${def.id}.encounter`;
}

// ---------------------------------------------------------------------------
// 点坐标 / 世界与 tile 互转
// ---------------------------------------------------------------------------

/** 世界设计像素 → tile（越界夹回房间范围）。 */
export function dataMapWorldTile(room: RoomDef, point: MapPoint): readonly [number, number] {
  const col = Math.floor((point.x - room.origin.x) / room.tileSize);
  const row = Math.floor((point.y - room.origin.y) / room.tileSize);
  return [
    Math.max(0, Math.min(room.size[0] - 1, col)),
    Math.max(0, Math.min(room.size[1] - 1, row)),
  ];
}

/** tile → 世界设计像素中心点（与 `tileCenter` 同口径）。 */
export function dataMapTileWorld(room: RoomDef, col: number, row: number): MapPoint {
  return {
    x: room.origin.x + col * room.tileSize + room.tileSize / 2,
    y: room.origin.y + row * room.tileSize + room.tileSize / 2,
  };
}

/** 命名点位 → tile；未声明返回 null。 */
export function dataMapPointTile(
  def: ExploreMapDef,
  room: RoomDef,
  pointId: string,
): readonly [number, number] | null {
  const point = def.points?.[pointId];
  if (!point) return null;
  return dataMapWorldTile(room, point);
}

// ---------------------------------------------------------------------------
// 剧本拍
// ---------------------------------------------------------------------------

export function isLineBeat(beat: BeatDef): beat is LineBeatDef {
  return isPlainRecord(beat) && 'line' in beat;
}

export function isCueBeat(beat: BeatDef): beat is CueBeatDef {
  return isPlainRecord(beat) && 'cue' in beat;
}

export function isWaitBeat(beat: BeatDef): beat is WaitBeatDef {
  return isPlainRecord(beat) && 'waitMs' in beat;
}

export function dataMapScript(def: ExploreMapDef, scriptId: string): ScriptDef | null {
  return def.story.scripts[scriptId] ?? null;
}

/** 剧本里的全部台词拍 → DialogueLine[]（保持拍顺序）。 */
export function dataMapScriptLines(script: ScriptDef): DialogueLine[] {
  return script.beats.filter(isLineBeat).map((beat) => beat.line);
}

/** 第一个台词拍之前的 cue 拍（DataMapScene 在执行对话前依次播放）。 */
export function dataMapLeadingCues(script: ScriptDef): readonly CueBeatDef[] {
  const out: CueBeatDef[] = [];
  for (const beat of script.beats) {
    if (isLineBeat(beat)) break;
    if (isCueBeat(beat)) out.push(beat);
  }
  return out;
}

export interface DataMapScriptExecutionIssue {
  readonly index: number;
  readonly message: string;
}

/**
 * DataMapScene 实际支持的剧本拍契约（校验器与运行时共用同一份判定）：
 * - 只允许「若干 cue 拍 → 若干 line 拍」；一旦出现 line 拍，之后不能再出现 cue 拍；
 * - 禁止 waitMs 等待拍（当前执行器忽略等待）；
 * - 每拍必须且只能包含 line / cue / waitMs 之一。
 *
 * 返回第一处违规（含拍下标）；合法（含纯 cue / 纯 line）返回 null。
 */
export function dataMapScriptExecutionIssue(
  beats: readonly unknown[],
): DataMapScriptExecutionIssue | null {
  let seenLine = false;
  for (let index = 0; index < beats.length; index += 1) {
    const beat = beats[index];
    if (!isPlainRecord(beat)) return { index, message: 'beat 必须是对象' };
    const hasLine = 'line' in beat;
    const hasCue = 'cue' in beat;
    const hasWait = 'waitMs' in beat;
    const kinds = [hasLine, hasCue, hasWait].filter(Boolean).length;
    if (kinds !== 1) {
      return { index, message: 'beat 必须且只能包含 line / cue / waitMs 之一' };
    }
    if (hasWait) {
      return {
        index,
        message: 'DataMapScene 不支持 waitMs 等待拍（只支持 cue* → line*）',
      };
    }
    if (hasCue) {
      if (seenLine) {
        return {
          index,
          message: 'cue 拍只能出现在所有 line 拍之前（DataMapScene 只支持 cue* → line*）',
        };
      }
      continue;
    }
    seenLine = true;
  }
  return null;
}

/** 剧本是否满足 DataMapScene 执行契约；不满足时返回带拍下标的错误描述。 */
export function dataMapScriptProblem(script: ScriptDef): string | null {
  const issue = dataMapScriptExecutionIssue(script.beats);
  return issue ? `beats[${issue.index}]: ${issue.message}` : null;
}

/** 剧本是否可交给 DataMapScene 执行（不改数据、不抛异常）。 */
export function isDataMapExecutableScript(script: ScriptDef): boolean {
  return dataMapScriptExecutionIssue(script.beats) === null;
}

// ---------------------------------------------------------------------------
// 引导 / 任务（阶段表唯一真值）
// ---------------------------------------------------------------------------

export interface DataMapConditionContext {
  readonly [key: string]: unknown;
  readonly computed?: Readonly<Record<string, unknown>>;
}

/** 阶段/触发器共用的条件上下文：状态字段平铺 + 派生值。 */
export function dataMapConditionContext(
  state: DataMapState,
  computed: Record<string, unknown> = {},
): DataMapConditionContext {
  return { ...state, flags: state.flags, computed };
}

function stageTargetTile(
  def: ExploreMapDef,
  room: RoomDef,
  target: StageDef['target'],
  actors: Readonly<Record<string, MapPoint>>,
): readonly [number, number] {
  const world = 'point' in target
    ? def.points?.[target.point]
    : actors[target.actor];
  if (world) return dataMapWorldTile(room, world);
  return [room.spawn.at[0], room.spawn.at[1]];
}

/** 数据包 `guide.stages` → 通用引擎的 `GuideStageDef[]`（target 从命名点位/演员解析到格坐标）。 */
export function dataMapGuideStages(
  def: ExploreMapDef,
  room: RoomDef,
  actors: Readonly<Record<string, MapPoint>> = {},
): GuideStageDef<DataMapConditionContext>[] {
  return def.guide.stages.map((stage) => ({
    id: stage.id,
    when: stage.when,
    objective: stage.objective,
    questId: stage.questId,
    questTitle: stage.questTitle,
    targetPoint: stageTargetTile(def, room, stage.target, actors),
    targetLabel: stage.targetLabel,
  }));
}

export interface DataMapGuideResolution {
  readonly stage: ResolvedGuideStage | null;
  readonly index: number;
}

export function resolveDataMapGuide(
  def: ExploreMapDef,
  room: RoomDef,
  ctx: DataMapConditionContext,
  actors: Readonly<Record<string, MapPoint>> = {},
): DataMapGuideResolution {
  const stages = dataMapGuideStages(def, room, actors);
  const stage = resolveGuidePlan(stages, ctx);
  return { stage, index: stage ? stages.findIndex((entry) => entry.id === stage.key) : -1 };
}

/** HUD 顶部目标行：命中阶段的 objective，否则数据包兜底目标。 */
export function dataMapObjective(
  def: ExploreMapDef,
  room: RoomDef,
  ctx: DataMapConditionContext,
  actors: Readonly<Record<string, MapPoint>> = {},
): string {
  const { stage } = resolveDataMapGuide(def, room, ctx, actors);
  return stage?.objective ?? def.guide.fallbackObjective ?? '';
}

/** 当前帧任务面板快照：命中阶段之前为 done、命中阶段为 active；整图完成则全部 done。 */
export function dataMapQuestViews(
  def: ExploreMapDef,
  room: RoomDef,
  ctx: DataMapConditionContext,
  actors: Readonly<Record<string, MapPoint>> = {},
): QuestView[] {
  const stages = dataMapGuideStages(def, room, actors);
  const currentIndex = stages.findIndex((stage) => evaluateCondition(stage.when, ctx));
  const completed = def.guide.completed !== undefined && evaluateCondition(def.guide.completed, ctx);
  const rows: QuestView[] = [];
  const pushRow = (stage: GuideStageDef<DataMapConditionContext>, status: 'active' | 'done'): void => {
    const [col, row] = stage.targetPoint as readonly [number, number];
    rows.push({
      id: `q.${stage.questId}` as QuestId,
      title: stage.questTitle,
      detail: stage.objective,
      status,
      target: dataMapTileWorld(room, col, row),
      targetLabel: stage.targetLabel,
    });
  };
  if (currentIndex >= 0) {
    stages.forEach((stage, index) => {
      if (index < currentIndex) pushRow(stage, 'done');
      else if (index === currentIndex) pushRow(stage, 'active');
    });
  } else if (completed) {
    for (const stage of stages) pushRow(stage, 'done');
  }
  return rows;
}

// ---------------------------------------------------------------------------
// 触发器上下文 / once 标记（持久化到 flags，读档不重播）
// ---------------------------------------------------------------------------

export const DATA_MAP_TRIGGER_FLAG_PREFIX = 'trigger.';

export function dataMapTriggerFlagKey(ruleId: string): string {
  return `${DATA_MAP_TRIGGER_FLAG_PREFIX}${ruleId}`;
}

/** 把状态里已持久化的 once 标记同步进内存引擎（读档/重进不重播）。 */
export function syncDataMapTriggerFired(
  engine: Pick<TriggerEngine, 'state'>,
  def: ExploreMapDef,
  state: DataMapState,
): void {
  for (const rule of def.story.triggers) {
    if (rule.once !== true) continue;
    if (state.flags[dataMapTriggerFlagKey(rule.id)] !== true) continue;
    if (engine.state.fired[rule.id] === undefined) engine.state.fired[rule.id] = 0;
  }
}

export function markDataMapTriggerPersisted(state: DataMapState, ruleId: string): void {
  state.flags[dataMapTriggerFlagKey(ruleId)] = true;
}

export interface DataMapTriggerDispatchEffects {
  /** 当前是否已有对话占用（占用时 play-script 不能启动）。 */
  readonly dialogueBusy?: boolean;
  /** 尝试启动一段剧本；返回 true 表示已成功启动（或纯 cue 剧本已执行完）。 */
  playScript(scriptId: string, done?: () => void): boolean;
  /** 串行动作结束后持久化 once。旧同步动作仍由发起方消费 persistedOnce。 */
  commitOnce?(): void;
  /** 执行非 play-script 动作（set-state / teleport / notify / battle / ending-card）。 */
  executeAction(action: TriggerActionDef): void;
}

export interface DataMapTriggerDispatchResult {
  readonly fired: boolean;
  /** 本规则是否成功启动过至少一段 play-script。 */
  readonly playedScript: boolean;
  /** once 标记是否已写入 `state.flags`（调用方负责落盘）。 */
  readonly persistedOnce: boolean;
  readonly error: string | null;
}

/**
 * 执行一条已由 TriggerEngine 判定到期的触发规则。
 *
 * 与 `TriggerEngine.fire` 的区别：先预检剧本动作，全部动作成功后才写 fired / once 标记；
 * 任何 play-script 启动失败（对话占用 / 未知剧本 / 不符合执行契约 / 回调返回 false）时，
 * 整条规则不执行后续动作、不标 fired、不持久化 once，留待下一帧重试。
 * 运行时同样拒绝同一触发器里的多段 play-script（校验器之外的第二道保护）。
 */
export function dispatchDataMapTrigger(
  rule: TriggerRuleDef,
  def: ExploreMapDef,
  engine: Pick<TriggerEngine, 'state'>,
  state: DataMapState,
  nowMs: number,
  effects: DataMapTriggerDispatchEffects,
): DataMapTriggerDispatchResult {
  const fail = (
    error: string,
    playedScript = false,
  ): DataMapTriggerDispatchResult => ({
    fired: false,
    playedScript,
    persistedOnce: false,
    error,
  });
  const actions = dataMapTriggerActionList(rule);
  const scriptActions = actions.filter(
    (action): action is Extract<TriggerActionDef, { type: 'play-script' }> =>
      action.type === 'play-script',
  );
  if (scriptActions.length > 1) {
    return fail('同一触发器至多允许一个 play-script 动作（DataMapScene 一次只能启动一段对话）');
  }
  const scriptAction = scriptActions[0];
  if (scriptAction) {
    if (effects.dialogueBusy === true) return fail('对话占用中，剧本无法启动');
    const script = dataMapScript(def, scriptAction.script);
    if (!script) return fail(`未知剧本 "${scriptAction.script}"`);
    const problem = dataMapScriptProblem(script);
    if (problem) {
      return fail(`剧本 "${scriptAction.script}" 不符合 DataMap 执行契约：${problem}`);
    }
  }
  let playedScript = false;
  for (const action of actions) {
    if (action.type === 'play-script') {
      if (action.waitForEnd) {
        // 只在完成后写持久化标记：演出中断时重进仍能再次尝试。自然结束与跳过共用回调。
        const remaining = actions.slice(actions.indexOf(action) + 1);
        let finished = false;
        const done = (): void => {
          if (finished) return;
          finished = true;
          for (const step of remaining) effects.executeAction(step);
          if (rule.once) {
            markDataMapTriggerPersisted(state, rule.id);
            effects.commitOnce?.();
          }
        };
        if (!effects.playScript(action.script, done)) return fail(`剧本 "${action.script}" 启动失败`);
        markTriggerFired(rule, engine.state, nowMs);
        return { fired: true, playedScript: true, persistedOnce: false, error: null };
      }
      if (!effects.playScript(action.script)) {
        return fail(`剧本 "${action.script}" 启动失败`, playedScript);
      }
      playedScript = true;
      continue;
    }
    effects.executeAction(action);
  }
  markTriggerFired(rule, engine.state, nowMs);
  let persistedOnce = false;
  if (rule.once === true) {
    markDataMapTriggerPersisted(state, rule.id);
    persistedOnce = true;
  }
  return { fired: true, playedScript, persistedOnce, error: null };
}

export interface DataMapTriggerContextInput {
  readonly state: DataMapState;
  readonly event?: string;
  readonly area?: string;
  readonly worldFree?: boolean;
  readonly dialogue?: boolean;
  readonly modalOpen?: boolean;
  readonly nowMs?: number;
  readonly computed?: Readonly<Record<string, unknown>>;
}

export function buildDataMapTriggerContext(input: DataMapTriggerContextInput): TriggerContext {
  return buildTriggerContext({
    state: input.state,
    ...(input.event === undefined ? {} : { event: input.event }),
    ...(input.area === undefined ? {} : { area: input.area }),
    worldFree: input.worldFree,
    dialogue: input.dialogue ?? false,
    dialogOpen: false,
    modalOpen: input.modalOpen ?? false,
    nowMs: input.nowMs,
    computed: input.computed ?? {},
  });
}

/** 字段读写口径：`flags.x` → flags 桶；已声明的工作字段改顶层；其余写 flags 桶。 */
export function readDataMapField(state: DataMapState, key: string): unknown {
  if (key.startsWith('flags.')) return state.flags[key.slice(6)];
  if (Object.prototype.hasOwnProperty.call(state, key)) return state[key];
  return state.flags[key];
}

export function writeDataMapField(state: DataMapState, key: string, value: unknown): void {
  if (key.startsWith('flags.')) {
    state.flags[key.slice(6)] = value;
    return;
  }
  if (RESERVED_STATE_FIELDS.has(key)) return;
  if (Object.prototype.hasOwnProperty.call(state, key)) {
    state[key] = value;
    return;
  }
  state.flags[key] = value;
}

// ---------------------------------------------------------------------------
// 区域地图规格（地形块 + 出口标记 + 玩家坐标）
// ---------------------------------------------------------------------------

/** 区域地图预览画布每格像素（设计画布内，与房间世界格宽无关）。 */
export const DATA_MAP_AREA_TILE = 16;

export function dataMapTerrainBlocks(
  def: ExploreMapDef,
  room: RoomDef,
): AreaMapTerrainBlock[] {
  const blocks: AreaMapTerrainBlock[] = [];
  for (const tile of def.garden.tiles) {
    if (typeof tile.key !== 'string' || tile.key.length === 0) continue;
    const cols = Math.floor(tile.cols);
    const rows = Math.floor(tile.rows);
    if (!Number.isFinite(cols) || !Number.isFinite(rows) || cols <= 0 || rows <= 0) continue;
    const originX = tile.origin?.x ?? 0;
    const originY = tile.origin?.y ?? 0;
    blocks.push({
      key: tile.key,
      col: Math.floor((originX - room.origin.x) / tile.tileSize),
      row: Math.floor((originY - room.origin.y) / tile.tileSize),
      cols,
      rows,
    });
  }
  return blocks;
}

/** 出口标记：只有踩到（已探索）出口格才出现在区域地图上。 */
export function dataMapExitMarkers(
  def: ExploreMapDef,
  room: RoomDef,
  state: DataMapState,
  explored: ReadonlySet<string>,
): AreaMapMarker[] {
  const markers: AreaMapMarker[] = [];
  for (const entry of def.features) {
    if (entry.feature !== 'exit-gate' || !isPlainRecord(entry.config)) continue;
    const cfg = entry.config;
    const completedKey = typeof cfg.completedStateKey === 'string' && cfg.completedStateKey.length > 0
      ? cfg.completedStateKey
      : 'completed';
    let tile: readonly [number, number] | null = null;
    if (
      Array.isArray(cfg.tile) &&
      cfg.tile.length >= 2 &&
      typeof cfg.tile[0] === 'number' &&
      Number.isFinite(cfg.tile[0]) &&
      typeof cfg.tile[1] === 'number' &&
      Number.isFinite(cfg.tile[1])
    ) {
      tile = [Math.floor(cfg.tile[0]), Math.floor(cfg.tile[1])];
    } else if (typeof cfg.point === 'string') {
      const point = def.points?.[cfg.point];
      if (point) tile = dataMapWorldTile(room, point);
    }
    if (!tile) continue;
    if (!explored.has(tileKey(tile[0], tile[1]))) continue;
    markers.push({
      kind: 'exit',
      col: tile[0],
      row: tile[1],
      open: state[completedKey] === true,
    });
  }
  return markers;
}

export interface DataMapAreaMapView {
  readonly def: ExploreMapDef;
  readonly room: RoomDef;
  readonly explored: ReadonlySet<string>;
  readonly state: DataMapState;
  /** 房间局部像素坐标（世界坐标已减去 `room.origin`；与 `drawAreaMap` 口径一致）。 */
  readonly player: MapPoint | null;
  readonly facing?: Facing;
}

export function buildDataMapAreaMapSpec(view: DataMapAreaMapView): AreaMapDrawSpec {
  const blocks = dataMapTerrainBlocks(view.def, view.room);
  const markers = dataMapExitMarkers(view.def, view.room, view.state, view.explored);
  return buildAreaMapSpec({
    room: view.room,
    tile: DATA_MAP_AREA_TILE,
    explored: view.explored,
    blocks,
    markers,
    player: view.player,
    ...(view.facing === undefined ? {} : { facing: view.facing }),
    facingWedge: facingWedgeRad,
  });
}

export function dataMapAreaMapSignature(view: DataMapAreaMapView): string {
  const markers = dataMapExitMarkers(view.def, view.room, view.state, view.explored);
  return JSON.stringify({
    explored: view.explored.size,
    player: view.player
      ? [Math.round(view.player.x), Math.round(view.player.y)]
      : null,
    facing: view.facing ?? '',
    exits: markers.map((marker) => [marker.kind, marker.col, marker.row, marker.open]),
  });
}

// ---------------------------------------------------------------------------
// FieldGarden 运行时配置（地形块；其余高级表现暂未映射）
// ---------------------------------------------------------------------------

/** 地图只提供景物数据，格网、更新顺序、节流由宿主统一派生。 */
export function buildDataMapFieldGardenDef(def: ExploreMapDef, room: RoomDef): FieldGardenDef {
  const blocks = dataMapTerrainBlocks(def, room).map((block) => ({
    key: block.key,
    col: block.col,
    row: block.row,
    cols: block.cols,
    rows: block.rows,
  }));
  return {
    runtime: {
      tileSize: room.tileSize,
      cols: room.size[0],
      rows: room.size[1],
      mapHeight: room.size[1] * room.tileSize,
      dt: { fallbackMs: 16, maxMs: 100 },
      prePauseSync: def.garden.field ? ['standees', 'overhead', 'tree-occlusion', 'koi', 'lotus'] : [],
      animateFx: def.garden.field !== undefined,
      fxIntervalMs: def.garden.field ? 50 : 1000,
      fxAccumulate: 'reset',
    },
    terrain: { blocks },
    ...def.garden.field,
  };
}

// ---------------------------------------------------------------------------
// 移动采样（与通用探索移动同口径的纯函数）
// ---------------------------------------------------------------------------

export const DATA_MAP_WALK_SPEED = 250;
export const DATA_MAP_RUN_SPEED = 380;
export const DATA_MAP_SNEAK_SPEED = 130;
const STICK_DEADZONE = 0.12;
const STICK_FINE_MAX = 0.35;
const STICK_WALK_MAX = 0.75;
const RUN_STICK_THRESHOLD = 0.9;
const RUN_STICK_EXIT_THRESHOLD = 0.84;
const FINE_MIN_SCALE = 0.2;
const RUN_SPEED_SCALE = DATA_MAP_RUN_SPEED / DATA_MAP_WALK_SPEED;

export interface DataMapMovementSample {
  readonly direction: MapPoint;
  readonly moving: boolean;
  readonly running: boolean;
  readonly speedScale: number;
  readonly stickRunning: boolean;
}

function stickResponse(raw: number, sensitivity: ControlSettings['sensitivity']): number {
  if (raw <= STICK_DEADZONE || raw >= 1 || sensitivity === 'normal') return raw;
  const t = (raw - STICK_DEADZONE) / (1 - STICK_DEADZONE);
  return raw + (sensitivity === 'low' ? -0.65 : 0.65) * t * (1 - raw);
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

function inverseLerp(value: number, from: number, to: number): number {
  if (to <= from) return 0;
  return Math.min(1, Math.max(0, (value - from) / (to - from)));
}

function stickSpeedScale(magnitude: number, stickRunning: boolean): number {
  if (magnitude <= STICK_DEADZONE) return 0;
  if (stickRunning) return RUN_SPEED_SCALE;
  if (magnitude < STICK_FINE_MAX) {
    return lerp(FINE_MIN_SCALE, 1, inverseLerp(magnitude, STICK_DEADZONE, STICK_FINE_MAX));
  }
  if (magnitude < STICK_WALK_MAX) return 1;
  if (magnitude < RUN_STICK_THRESHOLD) {
    return lerp(1, RUN_SPEED_SCALE, inverseLerp(magnitude, STICK_WALK_MAX, RUN_STICK_THRESHOLD));
  }
  return RUN_SPEED_SCALE;
}

/** 通用移动采样：键盘 WASD/方向键 + `runHeld`，摇杆按力度分区（含跑步迟滞）。 */
export function sampleDataMapMovement(
  keyX: number,
  keyY: number,
  runHeld: boolean,
  sneak: boolean,
  stick: MapPoint = { x: 0, y: 0 },
  stickRunning = false,
  sensitivity: ControlSettings['sensitivity'] = 'normal',
): DataMapMovementSample {
  const safeKeyX = Number.isFinite(keyX) ? keyX : 0;
  const safeKeyY = Number.isFinite(keyY) ? keyY : 0;
  const stickX = Number.isFinite(stick.x) ? stick.x : 0;
  const stickY = Number.isFinite(stick.y) ? stick.y : 0;
  const rawStick = Math.hypot(stickX, stickY);
  const stickActive = rawStick > STICK_DEADZONE;
  const analog = stickActive ? { x: stickX, y: stickY } : { x: 0, y: 0 };
  const direction = normalizeDirection(safeKeyX + analog.x, safeKeyY + analog.y);
  const moving = direction.x !== 0 || direction.y !== 0;
  const keyboardActive = safeKeyX !== 0 || safeKeyY !== 0;
  const keyboardRun = runHeld && keyboardActive;
  const runThreshold = stickRunning ? RUN_STICK_EXIT_THRESHOLD : RUN_STICK_THRESHOLD;
  const strength = stickResponse(rawStick, sensitivity);
  const nextStickRunning = strength >= runThreshold;
  const running = moving && !sneak && (keyboardRun || nextStickRunning);
  const speedScale = keyboardActive
    ? keyboardRun || nextStickRunning
      ? RUN_SPEED_SCALE
      : 1
    : stickSpeedScale(strength, nextStickRunning);
  return {
    direction,
    moving,
    running,
    speedScale,
    stickRunning: nextStickRunning,
  };
}

// ---------------------------------------------------------------------------
// 杂项：测试/场景共用的小工具
// ---------------------------------------------------------------------------

/** 导出给场景调试/测试：从特征表取某个 feature 的原始配置对象。 */
export function dataMapFeatureConfig(
  def: ExploreMapDef,
  featureId: string,
): Record<string, unknown> | null {
  const entry = def.features.find((candidate) => candidate.feature === featureId);
  return entry && isPlainRecord(entry.config) ? entry.config : null;
}

/** 触发器动作归一（单动作/数组），供测试与场景共用。 */
export function dataMapTriggerActionList(rule: {
  readonly do: TriggerActionDef | readonly TriggerActionDef[];
}): readonly TriggerActionDef[] {
  return Array.isArray(rule.do) ? (rule.do as readonly TriggerActionDef[]) : [rule.do as TriggerActionDef];
}

export { finiteNumber as dataMapFiniteNumber };
