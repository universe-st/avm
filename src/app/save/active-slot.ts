import { defaultLocalStorage } from '../local-storage';
import { SAVE_SLOT_IDS, type SaveSlotId } from './schema';

/**
 * 「最近使用的存档槽」记录（2026-12-20 邮件 uid=264）。
 *
 * 项目有 3 个手动槽与一份当前周目（`avm.run.v1`），原本没有「当前槽位」概念。
 * 金手指版修改属性时要求「存档当前槽位要同步」：这里记录最近一次保存或读取的槽位，
 * 写入成功/读档成功时更新，新游戏重置周目时清掉。
 *
 * 只是 UI 层的辅助指针，不是存档格式的一部分（不改 `SaveDataV1`，不升版本）；
 * 存储不可用/值非法时一律按「没有最近槽位」处理，不抛异常。
 */

export const ACTIVE_SLOT_KEY = 'avm.activeSlot.v1';

export interface ActiveSlotStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveStore(storage?: ActiveSlotStorage | null): ActiveSlotStorage | null {
  return storage === undefined ? defaultLocalStorage() : storage;
}

/** 最近一次保存/读取的槽位；没有记录或记录损坏返回 null。 */
export function readActiveSlot(storage?: ActiveSlotStorage | null): SaveSlotId | null {
  const store = resolveStore(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(ACTIVE_SLOT_KEY);
    if (raw === null) return null;
    const parsed = Number(raw);
    return (SAVE_SLOT_IDS as readonly number[]).includes(parsed) ? (parsed as SaveSlotId) : null;
  } catch {
    return null;
  }
}

/** 记下最近保存/读取成功的槽位（写失败不抛，返回 false；只影响金手指同步目标）。 */
export function rememberActiveSlot(slot: SaveSlotId, storage?: ActiveSlotStorage | null): boolean {
  const store = resolveStore(storage);
  if (!store) return false;
  try {
    store.setItem(ACTIVE_SLOT_KEY, String(slot));
    return true;
  } catch {
    /* 存储不可用：下次保存/读档成功时再记。 */
    return false;
  }
}

/** 新游戏重置当前周目：旧的手动槽还在，但不再算「当前槽位」。 */
export function forgetActiveSlot(storage?: ActiveSlotStorage | null): boolean {
  const store = resolveStore(storage);
  if (!store) return false;
  try {
    store.removeItem(ACTIVE_SLOT_KEY);
    return true;
  } catch {
    /* ignore */
    return false;
  }
}

/** 新游戏事务失败时回滚辅助指针用的原始值快照。 */
export interface ActiveSlotBackup {
  readonly raw: string | null;
}

export function captureActiveSlotBackup(storage?: ActiveSlotStorage | null): ActiveSlotBackup {
  const store = resolveStore(storage);
  if (!store) return { raw: null };
  try {
    return { raw: store.getItem(ACTIVE_SLOT_KEY) };
  } catch {
    return { raw: null };
  }
}

export function restoreActiveSlotBackup(
  backup: ActiveSlotBackup,
  storage?: ActiveSlotStorage | null,
): void {
  const store = resolveStore(storage);
  if (!store) return;
  try {
    if (backup.raw === null) store.removeItem(ACTIVE_SLOT_KEY);
    else store.setItem(ACTIVE_SLOT_KEY, backup.raw);
  } catch {
    /* 存储不可用：没有可回滚的辅助指针。 */
  }
}
