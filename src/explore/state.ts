import type { RunStateV1 } from '../rpg/run-state';

/**
 * 探索地图通用状态快照（Phase 1 第 3 条 · docs/PLAN-EXPLORE-FRAMEWORK.md §7）。
 *
 * 契约：
 * - 所有地图进度统一存 `RunStateV1.maps[mapId]`，每个 mapId 对应一个 plain object 快照。
 * - 用户拍板「不再兼容旧档」：旧字段 `run.cining` / `run.kunning` 已删除，不读、不迁移；
 *   读档时缺 `maps`（或 `maps[mapId]` 不是 plain object）一律按该图默认快照处理。
 * - 通用快照读写/规整/carry 逻辑只留这一份；地图专属 sanitize（如四狮规则、钥匙落点、
 *   引导推断）留在各自的 state 模块里，通过 `createMapStateAccessors()` 接上公共读写。
 * - 纯逻辑模块：不依赖 Phaser，也不 import 任何地图专属模块。
 */

// ------------------------------------------------------------------ 格键 / 布尔

/** 与雾记忆共用的格键格式：`"列,行"`（零基，整数）。 */
export function tileKey(col: number, row: number): string {
  return `${Math.floor(col)},${Math.floor(row)}`;
}

const TILE_KEY_PATTERN = /^-?\d+,-?\d+$/;
const MAX_TILE_KEY = 16;

/** 解析 `"列,行"` 整数格键；非法/超长/非整数返回 null。 */
export function parseTileKey(key: string): { readonly col: number; readonly row: number } | null {
  if (typeof key !== 'string' || key.length === 0 || key.length > MAX_TILE_KEY) return null;
  if (!TILE_KEY_PATTERN.test(key)) return null;
  const [colText, rowText] = key.split(',');
  const col = Number(colText);
  const row = Number(rowText);
  if (!Number.isInteger(col) || !Number.isInteger(row)) return null;
  return { col, row };
}

/** 布尔白名单：只有字面 `true` 才算真。 */
export function sanitizeBool(value: unknown): boolean {
  return value === true;
}

// ------------------------------------------------------------------ 通用白名单

const DEFAULT_ID_MAX_LENGTH = 40;
const MAX_EXPLORED_TILES = 4096;
const MAX_CLOCK_ENTRIES = 64;

function matchesPattern(pattern: RegExp, value: string): boolean {
  // 带 g/y 标志的正则 test() 会改 lastIndex，逐项测试前先归零，避免结果漂移。
  if (pattern.global || pattern.sticky) pattern.lastIndex = 0;
  return pattern.test(value);
}

export interface SanitizeIdsOptions {
  /** 最多保留多少项（到上限即停）。 */
  readonly limit: number;
  /** 单项最大长度，默认 40（与旧 cining/kunning 白名单同口径）。 */
  readonly maxLength?: number;
  /** id 白名单正则。 */
  readonly pattern: RegExp;
}

/** 字符串 id 数组白名单：非数组 → []，过滤类型/长度/正则不合项，去重，保留首次出现顺序。 */
export function sanitizeIds(value: unknown, options: SanitizeIdsOptions): string[] {
  const { limit, maxLength = DEFAULT_ID_MAX_LENGTH, pattern } = options;
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (out.length >= limit) break;
    if (typeof raw !== 'string') continue;
    if (raw.length === 0 || raw.length > maxLength) continue;
    if (!matchesPattern(pattern, raw)) continue;
    if (seen.has(raw)) continue;
    seen.add(raw);
    out.push(raw);
  }
  return out;
}

export interface SanitizeExploredOptions {
  /** 最多保留多少个已探索格键，默认 4096。 */
  readonly limit?: number;
  /** 单个格键最大长度，默认 16。 */
  readonly maxLength?: number;
}

/**
 * 已探索格键白名单：非数组 → []；只收整数格键（`/^-?\d+,-?\d+$/`，长度 ≤ maxLength）、
 * 去重、到上限即停。与旧 cining/kunning 的 `sanitizeExplored` 校验口径一致。
 */
export function sanitizeExploredTiles(
  value: unknown,
  options: SanitizeExploredOptions = {},
): string[] {
  const limit = options.limit ?? MAX_EXPLORED_TILES;
  const maxLength = options.maxLength ?? MAX_TILE_KEY;
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (out.length >= limit) break;
    if (typeof raw !== 'string' || raw.length === 0 || raw.length > maxLength) continue;
    if (!TILE_KEY_PATTERN.test(raw) || seen.has(raw)) continue;
    if (parseTileKey(raw) === null) continue;
    seen.add(raw);
    out.push(raw);
  }
  return out;
}

/**
 * 重刷时钟白名单：只保留 `cleared` 内 id（前 64 个），值夹到 0..maxMs。
 *
 * 与旧 kunning `sanitizeRespawnMs` 同口径：
 * - 缺失/非法（非数字、NaN、负数）→ 从 `maxMs` 起算；
 * - 合法非负数向下取整并夹到 `maxMs`；0 保留（下一拍重刷）；
 * - 未清除 id 不管脏数据写了什么都丢弃。
 */
export function sanitizeRespawnClock(
  value: unknown,
  cleared: readonly string[],
  maxMs: number,
): Record<string, number> {
  const out: Record<string, number> = {};
  if (cleared.length === 0) return out;
  const raw =
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  for (const id of cleared.slice(0, MAX_CLOCK_ENTRIES)) {
    const entry = raw[id];
    const remaining =
      typeof entry === 'number' && Number.isFinite(entry) && entry >= 0
        ? Math.min(maxMs, Math.floor(entry))
        : maxMs;
    out[id] = remaining;
  }
  return out;
}

// ------------------------------------------------------------------ RunState.maps 通用读写

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** 读周目里某张图的原始快照；没有 `maps` / 该 mapId 时返回 undefined。 */
export function readMapSnapshot(run: RunStateV1, mapId: string): unknown {
  const maps = run.maps;
  if (!isPlainRecord(maps)) return undefined;
  return maps[mapId];
}

/** 不可变写入某张图的快照：返回新周目对象与新 maps 对象，原对象/原 maps 不变。 */
export function writeMapSnapshot(run: RunStateV1, mapId: string, snapshot: unknown): RunStateV1 {
  return {
    ...run,
    maps: { ...(run.maps ?? {}), [mapId]: snapshot },
  };
}

/**
 * 战斗往返 carry 的通用形状：`{ maps: { [mapId]: 快照 } }`。
 *
 * 进战斗时交给战斗场景、返场时原样带回；战斗侧只透传，不解读内容。
 */
export interface MapCarry {
  readonly maps: Readonly<Record<string, unknown>>;
}

/** 用当前周目拼出某张图的 carry（未规整的原始快照；需要白名单请走 state accessor）。 */
export function makeMapCarry(run: RunStateV1, mapId: string): MapCarry {
  return { maps: { [mapId]: readMapSnapshot(run, mapId) } };
}

/**
 * 从 carry 里读出某张图的原始快照。
 *
 * 要求 `value.maps` 是 plain object 且 `value.maps[mapId]` 也是 plain object；
 * 任何坏形状（含旧 `{ cining }` / `{ kunning }` carry）一律返回 null。
 */
export function readMapCarry(value: unknown, mapId: string): unknown | null {
  if (!isPlainRecord(value)) return null;
  const maps = value.maps;
  if (!isPlainRecord(maps)) return null;
  const raw = maps[mapId];
  if (!isPlainRecord(raw)) return null;
  return raw;
}

// ------------------------------------------------------------------ 地图状态 accessor 工厂

/**
 * 一张地图的专属适配器：公共 accessor 只管通用读写/carry，地图模块提供状态规整与开箱记录。
 *
 * - `S` 是持久化快照（如 `CiningSnapshotV1`，含 `chests`），`State` 是场景工作副本（如 `CiningState`）。
 * - `fresh()` 返回默认快照（缺快照时用）。
 * - `sanitize(raw)` 是字段级白名单，永远返回一个对象。
 * - `toSnapshot(state, chests)` 把可变工作副本 + 已开箱记录合成完整快照。
 * - `chestsOf(snapshot)` / `withChests(snapshot, chests)` 读写快照里的开箱记录。
 * - `chestIdPattern` 是可开箱 id 白名单（可选；缺省不校验 id 格式）。
 */
export interface MapStateAdapter<S, State = S> {
  readonly mapId: string;
  fresh(): S;
  sanitize(raw: unknown): S;
  toSnapshot(state: State, chests: readonly string[]): S;
  chestsOf(snapshot: S): readonly string[];
  withChests(snapshot: S, chests: readonly string[]): S;
  readonly chestIdPattern?: RegExp;
}

/** `createMapStateAccessors()` 的返回：全部读写/carry 都走 `RunStateV1.maps[mapId]`。 */
export interface MapStateAccessors<S, State = S> {
  /** 读该图快照：缺 `maps[mapId]` 给默认快照，否则走地图 sanitize（总是返回新对象）。 */
  read(run: RunStateV1): S;
  /** 写入工作副本（保留已开箱记录），不可变写回 `maps[mapId]`。 */
  write(run: RunStateV1, state: State): RunStateV1;
  /** 已开箱 id 集合（只读）。 */
  openedChests(run: RunStateV1): ReadonlySet<string>;
  chestOpened(run: RunStateV1, id: string): boolean;
  /** 登记已开箱；id 不合法或已开过时返回原 run 引用。 */
  withChestOpened(run: RunStateV1, id: string): RunStateV1;
  /** 用当前周目拼出 carry（规整后的白名单快照深拷贝，之后改工作副本不影响它）。 */
  makeCarry(run: RunStateV1): MapCarry;
  /** 从 carry 读回快照（走地图 sanitize）；坏形状返回 null。 */
  readCarry(value: unknown): S | null;
}

/**
 * 用地图专属适配器创建一组状态读写函数。
 *
 * 内部统一调用 `readMapSnapshot` / `writeMapSnapshot` / `makeMapCarry` / `readMapCarry`，
 * 地图模块只保留自己的 sanitize/快照拼装规则；后续新地图只需提供适配器即可复用。
 */
export function createMapStateAccessors<S, State = S>(
  adapter: MapStateAdapter<S, State>,
): MapStateAccessors<S, State> {
  const { mapId } = adapter;

  const read = (run: RunStateV1): S => {
    const raw = readMapSnapshot(run, mapId);
    return raw === undefined ? adapter.fresh() : adapter.sanitize(raw);
  };

  const write = (run: RunStateV1, state: State): RunStateV1 => {
    const chests = adapter.chestsOf(read(run));
    return writeMapSnapshot(run, mapId, adapter.toSnapshot(state, chests));
  };

  const openedChests = (run: RunStateV1): ReadonlySet<string> =>
    new Set(adapter.chestsOf(read(run)));

  const chestOpened = (run: RunStateV1, id: string): boolean =>
    adapter.chestsOf(read(run)).includes(id);

  const withChestOpened = (run: RunStateV1, id: string): RunStateV1 => {
    const snapshot = read(run);
    const chests = adapter.chestsOf(snapshot);
    if (adapter.chestIdPattern && !matchesPattern(adapter.chestIdPattern, id)) return run;
    if (chests.includes(id)) return run;
    return writeMapSnapshot(run, mapId, adapter.withChests(snapshot, [...chests, id]));
  };

  const makeCarry = (run: RunStateV1): MapCarry => {
    const snapshot = read(run);
    // 先规整成白名单快照再包成 carry：与本图 read 口径一致，carry 是独立深拷贝。
    return makeMapCarry(writeMapSnapshot(run, mapId, snapshot), mapId);
  };

  const readCarry = (value: unknown): S | null => {
    const raw = readMapCarry(value, mapId);
    if (raw === null) return null;
    return adapter.sanitize(raw);
  };

  return { read, write, openedChests, chestOpened, withChestOpened, makeCarry, readCarry };
}
