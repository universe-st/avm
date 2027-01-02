import { normalizeRunState, RUN_VERSION, starterRun, type RunStateV1 } from '../rpg/run-state';
import { defaultLocalStorage } from './local-storage';
import { forgetActiveSlot } from './save/active-slot';
import {
  SAVE_WRITE_MESSAGES,
  classifySaveWriteError,
  type SaveWriteFailure,
} from './save/save-store';
import { clearAllFogMemory } from '../world/kitchen-fog-memory';

/**
 * 当前周目的角色进度（等级 / 经验 / HP / 背包 / 活跃 buff）。
 *
 * 与 3 个手动存档槽分开：
 * - 这个 key 是「现在正在玩的这一周目」；
 * - 手动存档把当时的一份快照写进槽位（`SaveDataV1.run`），读档再覆盖回来。
 *
 * 预览模式（`preview: true`）绝不写盘。
 */

export const RUN_STORAGE_KEY = 'avm.run.v1';

export interface RunStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function serializeRunState(run: RunStateV1): string {
  return JSON.stringify({
    version: RUN_VERSION,
    party: run.party,
    inventory: run.inventory,
    fragments: run.fragments,
    money: run.money,
    flags: run.flags,
    activeBuffs: run.activeBuffs,
    chestSeed: run.chestSeed,
    // 通用地图快照桶（run.maps[mapId]）：旧 cining / kunning 字段删除、不兼容旧档。
    maps: run.maps ?? {},
  });
}

export function loadRunState(storage?: RunStorage | null): RunStateV1 {
  const store = storage === undefined ? defaultLocalStorage() : storage;
  if (!store) return starterRun();
  try {
    const raw = store.getItem(RUN_STORAGE_KEY);
    if (!raw) return starterRun();
    const parsed: unknown = JSON.parse(raw);
    return normalizeRunState(parsed) ?? starterRun();
  } catch {
    return starterRun();
  }
}

export interface SaveRunOptions {
  readonly preview?: boolean;
  readonly storage?: RunStorage | null;
}

/**
 * 周目持久化提交结果。
 *
 * `ok: true + persisted: false` 只用于 `preview: true`（不写盘，但调用方明确知道没有落盘）；
 * 正式写入失败一律 `ok: false` 并带统一失败原因，绝不再用「返回一个 run」假装成功。
 */
export type RunCommitResult =
  | { readonly ok: true; readonly run: RunStateV1; readonly persisted: boolean }
  | { readonly ok: false; readonly run: RunStateV1; readonly reason: SaveWriteFailure };

export class RunStatePersistenceError extends Error {
  readonly reason: SaveWriteFailure;

  constructor(reason: SaveWriteFailure) {
    super(SAVE_WRITE_MESSAGES[reason]);
    this.name = 'RunStatePersistenceError';
    this.reason = reason;
  }
}

/** 一次读档失败后的回滚快照（保留原始 JSON，连「原本没有这个 key」也要能还原）。 */
export interface RunStateBackup {
  readonly raw: string | null;
}

export function captureRunStateBackup(storage?: RunStorage | null): RunStateBackup {
  const store = storage === undefined ? defaultLocalStorage() : storage;
  try {
    return { raw: store?.getItem(RUN_STORAGE_KEY) ?? null };
  } catch {
    return { raw: null };
  }
}

export function restoreRunStateBackup(
  backup: RunStateBackup,
  storage?: RunStorage | null,
): void {
  const store = storage === undefined ? defaultLocalStorage() : storage;
  if (!store) return;
  try {
    if (backup.raw === null) store.removeItem(RUN_STORAGE_KEY);
    else store.setItem(RUN_STORAGE_KEY, backup.raw);
  } catch {
    /* 存储不可用时没有可回滚的落盘状态。 */
  }
}

/** 把指定周目写入 `avm.run.v1`，返回显式提交结果（预览不写盘、不算持久化成功）。 */
export function commitRunState(run: RunStateV1, options: SaveRunOptions = {}): RunCommitResult {
  if (options.preview === true) return { ok: true, run, persisted: false };
  const store = options.storage === undefined ? defaultLocalStorage() : options.storage;
  if (!store) return { ok: false, run, reason: 'unavailable' };
  try {
    store.setItem(RUN_STORAGE_KEY, serializeRunState(run));
    return { ok: true, run, persisted: true };
  } catch (error) {
    return { ok: false, run, reason: classifySaveWriteError(error) };
  }
}

/** 兼容旧调用：返回是否真的写入了（预览/不可用存储/写失败返回 false）。 */
export function saveRunState(run: RunStateV1, options: SaveRunOptions = {}): boolean {
  const result = commitRunState(run, options);
  return result.ok && result.persisted;
}

/** 新游戏时清掉当前周目；手动存档槽不受影响。 */
export function tryResetRunState(options: SaveRunOptions = {}): RunCommitResult {
  const run = options.preview ? starterRun() : { ...starterRun(), chestSeed: Date.now() >>> 0 };
  if (options.preview === true) return { ok: true, run, persisted: false };
  const store = options.storage === undefined ? defaultLocalStorage() : options.storage;
  if (!store) return { ok: false, run, reason: 'unavailable' };
  const backup = captureRunStateBackup(store);
  const written = commitRunState(run, { ...options, storage: store });
  if (!written.ok) {
    restoreRunStateBackup(backup, store);
    return written;
  }
  // 只有新 run 真正落盘后，才清旧周目的房间级探索记忆与最近槽位指针。
  clearAllFogMemory();
  // 新游戏不再属于任何手动槽（旧槽还在，只是最近使用槽位记录清空）。
  forgetActiveSlot(store);
  return { ok: true, run, persisted: true };
}

/** 新游戏时清掉当前周目；写失败抛错且不产生任何清理副作用。 */
export function resetRunState(options: SaveRunOptions = {}): RunStateV1 {
  const result = tryResetRunState(options);
  if (!result.ok) throw new RunStatePersistenceError(result.reason);
  return result.run;
}

/**
 * 读档事务用：把槽位快照规范化并写回当前周目，返回显式提交结果。
 * 写失败不会破坏原 `avm.run.v1`（setItem 本身失败时旧值仍在；这里再回滚一次兜底）。
 */
export function tryAdoptRunState(
  run: RunStateV1 | undefined,
  options: SaveRunOptions = {},
): RunCommitResult {
  const safe = run ? normalizeRunState(run) ?? starterRun() : starterRun();
  if (options.preview === true) return { ok: true, run: safe, persisted: false };
  const store = options.storage === undefined ? defaultLocalStorage() : options.storage;
  if (!store) return { ok: false, run: safe, reason: 'unavailable' };
  const backup = captureRunStateBackup(store);
  const written = commitRunState(safe, { ...options, storage: store });
  if (!written.ok) {
    restoreRunStateBackup(backup, store);
    return written;
  }
  return written;
}

/** 读档：把槽位里的快照写回当前周目；没有 run 的旧档用 starterRun；写失败抛错。 */
export function adoptRunState(run: RunStateV1 | undefined, options: SaveRunOptions = {}): RunStateV1 {
  const result = tryAdoptRunState(run, options);
  if (!result.ok) throw new RunStatePersistenceError(result.reason);
  return result.run;
}
