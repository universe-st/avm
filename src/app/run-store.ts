import { normalizeRunState, RUN_VERSION, starterRun, type RunStateV1 } from '../rpg/run-state';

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

function defaultStorage(): RunStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function serializeRunState(run: RunStateV1): string {
  return JSON.stringify({
    version: RUN_VERSION,
    party: run.party,
    inventory: run.inventory,
    flags: run.flags,
    activeBuffs: run.activeBuffs,
  });
}

export function loadRunState(storage?: RunStorage | null): RunStateV1 {
  const store = storage === undefined ? defaultStorage() : storage;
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

/** 返回是否真的写入了（预览/不可用存储返回 false）。 */
export function saveRunState(run: RunStateV1, options: SaveRunOptions = {}): boolean {
  if (options.preview === true) return false;
  const store = options.storage === undefined ? defaultStorage() : options.storage;
  if (!store) return false;
  try {
    store.setItem(RUN_STORAGE_KEY, serializeRunState(run));
    return true;
  } catch {
    return false;
  }
}

/** 新游戏时清掉当前周目；手动存档槽不受影响。 */
export function resetRunState(options: SaveRunOptions = {}): RunStateV1 {
  const run = starterRun();
  saveRunState(run, options);
  return run;
}

/** 读档：把槽位里的快照写回当前周目；没有 run 的旧档用 starterRun。 */
export function adoptRunState(run: RunStateV1 | undefined, options: SaveRunOptions = {}): RunStateV1 {
  const safe = run ? normalizeRunState(run) ?? starterRun() : starterRun();
  saveRunState(safe, options);
  return safe;
}
