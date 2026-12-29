import { normalizeRunState, RUN_VERSION, starterRun, type RunStateV1 } from '../rpg/run-state';
import { defaultLocalStorage } from './local-storage';
import { newCiningSnapshot } from './cining-state';
import { newKunningSnapshot } from './kunning-state';
import { forgetActiveSlot } from './save/active-slot';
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
    // 慈宁宫进度：宝箱已开集合 / 门桥 / 四狮 / 已清目标 / 地面铜钥 / 探索记忆。
    cining: run.cining ?? newCiningSnapshot(),
    // 坤宁宫进度：宝箱已开集合 / 六狮 / 手谕线索 / 已清巡逻与重刷时钟 / 探索记忆 / Boss 与门禁。
    kunning: run.kunning ?? newKunningSnapshot(),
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

/** 返回是否真的写入了（预览/不可用存储返回 false）。 */
export function saveRunState(run: RunStateV1, options: SaveRunOptions = {}): boolean {
  if (options.preview === true) return false;
  const store = options.storage === undefined ? defaultLocalStorage() : options.storage;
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
  const run = options.preview ? starterRun() : { ...starterRun(), chestSeed: Date.now() >>> 0 };
  // 新周目不继承上一周目的房间级探索记忆（御膳房/慈宁宫）；预览重置不动正式记忆。
  if (options.preview !== true) clearAllFogMemory();
  saveRunState(run, options);
  // 新游戏不再属于任何手动槽（旧槽还在，只是最近使用槽位记录清空）。
  if (!options.preview) forgetActiveSlot(options.storage);
  return run;
}

/** 读档：把槽位里的快照写回当前周目；没有 run 的旧档用 starterRun。 */
export function adoptRunState(run: RunStateV1 | undefined, options: SaveRunOptions = {}): RunStateV1 {
  const safe = run ? normalizeRunState(run) ?? starterRun() : starterRun();
  saveRunState(safe, options);
  return safe;
}
