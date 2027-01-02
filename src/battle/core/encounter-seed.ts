import { hashSeed } from '../../dev/random';

/**
 * 慈宁宫 / 坤宁宫**普通遭遇**的确定性 seed（2027-01-02 邮件 uid=300 修复）。
 *
 * 背景：这两个探索场景的普通遭遇此前把 `ExploreScene.seed`（正式流程恒为 1）直接交给战斗，
 * 导致 `applyMinerInfiltration(setup, 1)` 对常见编制恒定不出矿工（慈宁宫 1 只太监追击 =
 * `eunuch-phantom#1/#2` 在 seed=1 的 roll 是 0.9608 / 0.8158，永远 ≥0.1）。
 *
 * 口径（对齐御膳房 `resolveKitchenEncounterSeed`，但按「每场推进」）：
 * - 持久化在周目通用快照桶 `run.maps[mapId]`（慈宁宫 `maps.ciningEncounter`、坤宁宫
 *   `maps.kunningEncounter`），不动两张图的进度快照 schema / carry；
 * - **同一场重试稳定**：`pending` 记录本场尚未结算的 `{ serial, source, seed }`；同 source
 *   再次解析（战败重打 / 读档重触发 / 战斗场景重开）直接复用，不推进 serial、不重掷；
 * - **每场是真新的一场**：victory 后 `settleMapEncounterSeed(..., true)` 清掉 `pending`，
 *   下一场（哪怕同组巡逻 30 秒后重刷）分配下一个 serial → 新 seed；
 * - 战败保留 `pending`（重打同 seed，不给败退刷结果的机会）；
 * - seed 由 `chestSeed + serial + source + scope` 确定性派生，同输入同 seed；
 * - 旧档 / 坏数据无该字段时从 `{ nextSerial: 1, pending: null }` 起步（chestSeed 缺省按 0），
 *   不崩、不覆盖也不依赖已存旧档里的新字段。
 */

/** 参与蚀变的两张地图。 */
export type MapEncounterScope = 'cining' | 'kunning';

/** 一场普通遭遇的稳定种子记录。 */
export interface MapEncounterSeedRecord {
  /** 本场分配到的递增序号（同一场重试复用，不重复推进）。 */
  readonly serial: number;
  /** 本场遭遇的 source（参战巡逻 / 编制 / 先手 / 追击数）。 */
  readonly source: string;
  /** 由 scope + chestSeed + serial + source 派生的确定性 seed。 */
  readonly seed: number;
}

/** `run.maps[<mapId>]` 里的遭遇 seed 持久化状态。 */
export interface MapEncounterSeedState {
  /** 下一场新遭遇分配的序号（至少 1）。 */
  readonly nextSerial: number;
  /** 最近一场尚未结算的遭遇；null = 下一场分配新 serial。 */
  readonly pending: MapEncounterSeedRecord | null;
}

/** 两张地图在 `run.maps` 里的桶名（与各自进度快照分开，互不覆盖）。 */
export const MAP_ENCOUNTER_MAP_IDS: Readonly<Record<MapEncounterScope, string>> = {
  cining: 'ciningEncounter',
  kunning: 'kunningEncounter',
};

const UINT32_MAX = 0xffffffff;
const SOURCE_MAX = 160;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeSerial(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const serial = Math.floor(value);
  if (serial < 1) return null;
  return Math.min(UINT32_MAX, serial);
}

function sanitizeSeed(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.floor(value) >>> 0;
}

/** 规整 source 文本（空串 → unknown，截断到 SOURCE_MAX）。 */
export function normalizeMapEncounterSource(value: string): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return (trimmed === '' ? 'unknown' : trimmed).slice(0, SOURCE_MAX);
}

/** 从 `run.maps[mapId]` 的原始值规整出遭遇 seed 状态（坏数据回默认起点，永不抛错）。 */
export function readMapEncounterSeedState(raw: unknown): MapEncounterSeedState {
  if (!isRecord(raw)) return { nextSerial: 1, pending: null };
  let pending: MapEncounterSeedRecord | null = null;
  const rawPending = raw.pending;
  if (isRecord(rawPending) && typeof rawPending.source === 'string') {
    const source = rawPending.source.trim();
    const serial = sanitizeSerial(rawPending.serial);
    const seed = sanitizeSeed(rawPending.seed);
    if (
      source.length > 0
      && source.length <= SOURCE_MAX
      && !FORBIDDEN_KEYS.has(source)
      && serial !== null
      && seed !== null
    ) {
      pending = { serial, source, seed };
    }
  }
  const minNext = pending === null ? 1 : Math.min(UINT32_MAX, pending.serial + 1);
  const rawNext = sanitizeSerial(raw.nextSerial);
  const nextSerial = Math.min(UINT32_MAX, Math.max(minNext, rawNext ?? minNext));
  return { nextSerial, pending };
}

/** 确定性 seed 派生：同 scope + chestSeed + serial + source 恒等；不同场次高概率不同。 */
export function deriveMapEncounterSeed(
  scope: MapEncounterScope,
  chestSeed: number,
  serial: number,
  source: string,
): number {
  const base = (Number.isFinite(chestSeed) ? Math.floor(chestSeed) : 0) >>> 0;
  const seq = Math.max(1, Math.min(UINT32_MAX, Number.isFinite(serial) ? Math.floor(serial) : 1));
  const key = normalizeMapEncounterSource(source);
  const mixed = (base ^ Math.imul(seq, 0x9e3779b1) ^ hashSeed(`${scope}.encounter:${key}`)) >>> 0;
  const seed = hashSeed(`${scope}.seed:${mixed}:${seq}:${key}`) >>> 0;
  return seed === 0 ? 0x9e3779b1 : seed;
}

/**
 * 解析本场普通遭遇的 seed：
 * - `pending.source === source`（战败重打 / 读档重触发）→ 直接复用，`changed: false`；
 * - 否则分配下一个 serial 并写入 `pending`（`changed: true`，调用方负责持久化）。
 */
export function resolveMapEncounterSeed(
  raw: unknown,
  options: { readonly scope: MapEncounterScope; readonly chestSeed?: number; readonly source: string },
): {
  readonly record: MapEncounterSeedRecord;
  readonly state: MapEncounterSeedState;
  readonly changed: boolean;
} {
  const state = readMapEncounterSeedState(raw);
  const source = normalizeMapEncounterSource(options.source);
  if (state.pending !== null && state.pending.source === source) {
    return { record: state.pending, state, changed: false };
  }
  const serial = state.nextSerial;
  const record: MapEncounterSeedRecord = {
    serial,
    source,
    seed: deriveMapEncounterSeed(options.scope, options.chestSeed ?? 0, serial, source),
  };
  return {
    record,
    state: {
      nextSerial: serial >= UINT32_MAX ? UINT32_MAX : serial + 1,
      pending: record,
    },
    changed: true,
  };
}

/**
 * 一场遭遇结算：胜利清掉 `pending`（下一场分配新 serial → 同组巡逻重刷后再战也会重掷）；
 * 战败保留 `pending`（重打同 seed）。不改变 `nextSerial`。
 */
export function settleMapEncounterSeed(
  raw: unknown,
  victory: boolean,
): { readonly state: MapEncounterSeedState; readonly changed: boolean } {
  const state = readMapEncounterSeedState(raw);
  if (!victory || state.pending === null) return { state, changed: false };
  return { state: { nextSerial: state.nextSerial, pending: null }, changed: true };
}
