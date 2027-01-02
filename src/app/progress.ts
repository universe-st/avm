/**
 * 单章节进度检查点（不是完整存档）。
 *
 * 记录第一章检查点，御膳房额外保留一份回顾快照，供标题「继续游戏」使用。
 * 不记录战斗内状态、道具、选项；战斗重进就从该段的开头开始。
 *
 * 设计约束：
 * - 预览模式（`StageLaunchContext.preview`）**一律不写盘**；
 * - **防检查点回退**：默认不允许用更靠前的检查点覆盖已达成、更靠后的检查点
 *   （跨图返回慈宁宫写回 `cining.explore`、坤宁宫已通关重进被 `kunning.explore` 覆盖）；
 *   新游戏由 `startNewGame()` 先 `clearProgress()`，显式重开可走 `force: true`；
 * - 损坏/旧版本数据当作没有进度，不抛错；
 * - 存储读写与纯解析分离，解析函数可在 Node 里单测。
 */

import { readKitchenRecap, type KitchenRecap } from '../story/kitchen-recap';
import { defaultLocalStorage } from './local-storage';

export const PROGRESS_KEY = 'avm.progress.v1';

export const CHECKPOINTS = [
  'dorm.explore',
  'dorm.palace',
  'dorm.after',
  'ch01.complete',
  'kitchen.explore',
  'kitchen.done',
  'cining.explore',
  'kunning.explore',
  'kunning.done',
  'yangxin.explore',
  'yangxin.after',
  'yangxin.done',
] as const;

export type CheckpointId = (typeof CHECKPOINTS)[number];

/** 检查点在主线推进顺序中的等级（`CHECKPOINTS` 下标）：越大表示进度越靠后。 */
export function checkpointRank(checkpoint: CheckpointId): number {
  return CHECKPOINTS.indexOf(checkpoint);
}

export interface ProgressV1 {
  readonly version: 1;
  readonly chapter: 'ch01';
  readonly checkpoint: CheckpointId;
  readonly updatedAt: number;
  readonly kitchenRecap?: KitchenRecap;
}

/** 标题「继续游戏」下面那行小字。 */
export const CHECKPOINT_LABELS: Readonly<Record<CheckpointId, string>> = {
  'dorm.explore': '寝室 · 正在叫醒郑卿',
  'dorm.palace': '梦域 · 金殿',
  'dorm.after': '战后 · 小白的征召',
  'ch01.complete': '第一章 · 第一节 完',
  'kitchen.explore': '御膳房 · 摸清通往传膳门的路',
  'kitchen.done': '第一章 · 第二节 完',
  'cining.explore': '慈宁宫 · 寻找入宫的路',
  'kunning.explore': '坤宁宫 · 探索宫苑',
  'kunning.done': '第一章 · 第四节 完',
  'yangxin.explore': '养心殿 · 寻找郑卿',
  'yangxin.after': '寝室 · 暮色复盘',
  'yangxin.done': '第一章 · 第五节 完',
};

function isCheckpoint(value: unknown): value is CheckpointId {
  return typeof value === 'string' && (CHECKPOINTS as readonly string[]).includes(value);
}

/** 解析存储字符串；任何异常/旧版本都返回 null。 */
export function parseProgress(raw: string | null): ProgressV1 | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== 'object') return null;
  const value = parsed as Partial<ProgressV1>;
  if (value.version !== 1) return null;
  if (value.chapter !== 'ch01') return null;
  if (!isCheckpoint(value.checkpoint)) return null;
  if (typeof value.updatedAt !== 'number' || !Number.isFinite(value.updatedAt)) return null;
  return {
    version: 1,
    chapter: 'ch01',
    checkpoint: value.checkpoint,
    updatedAt: value.updatedAt,
    ...(value.checkpoint.startsWith('kitchen.') ? readKitchenRecap(value.kitchenRecap) : {}),
  };
}

export function serializeProgress(checkpoint: CheckpointId, now = Date.now(), kitchenRecap?: KitchenRecap): string {
  const value: ProgressV1 = {
    version: 1,
    chapter: 'ch01',
    checkpoint,
    ...(checkpoint.startsWith('kitchen.') ? readKitchenRecap(kitchenRecap) : {}),
    updatedAt: Number.isFinite(now) ? Math.floor(now) : Date.now(),
  };
  return JSON.stringify(value);
}

export interface ContinueDestination {
  readonly module: 'ch01Dorm' | 'ch01Palace' | 'ch01Kitchen' | 'ch01Cining' | 'ch01Kunning' | 'ch01Yangxin';
  readonly data: Record<string, unknown>;
}

/** 检查点 → 进入哪个模块、带什么恢复参数。纯函数，单测覆盖。 */
export function continueDestination(checkpoint: CheckpointId): ContinueDestination {
  switch (checkpoint) {
    case 'dorm.palace':
      return { module: 'ch01Palace', data: {} };
    case 'dorm.after':
      return { module: 'ch01Dorm', data: { resume: 'afterBattle' } };
    case 'ch01.complete':
      return { module: 'ch01Dorm', data: { resume: 'complete' } };
    case 'kitchen.explore':
      return { module: 'ch01Kitchen', data: { resume: 'explore' } };
    case 'kitchen.done':
      /**
       * 旧档的「第一节 · 第二节 完」现在**直达慈宁宫**（2026-12-19 用户批准的慈宁宫计划：
       * 正式通路不再有「养心殿待续」中断）。`kitchenRecap` 数据仍然照旧保存，
       * 只是标题「继续游戏」不再回御膳房回放收尾卡。
       */
      return { module: 'ch01Cining', data: { resume: 'explore' } };
    case 'cining.explore':
      return { module: 'ch01Cining', data: { resume: 'explore' } };
    case 'kunning.explore':
      return { module: 'ch01Kunning', data: { resume: 'explore' } };
    case 'kunning.done':
    case 'yangxin.explore':
      return { module: 'ch01Yangxin', data: { resume: 'explore' } };
    case 'yangxin.after':
      return { module: 'ch01Dorm', data: { resume: 'afterYangxin' } };
    case 'yangxin.done':
      return { module: 'ch01Dorm', data: { resume: 'yangxinDone' } };
    default:
      return { module: 'ch01Dorm', data: { resume: 'explore' } };
  }
}

/** 存储实现可注入，便于单测；默认用 localStorage。 */
export interface ProgressStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function loadProgress(storage?: ProgressStorage | null): ProgressV1 | null {
  const store = storage === undefined ? defaultLocalStorage() : storage;
  if (!store) return null;
  try {
    return parseProgress(store.getItem(PROGRESS_KEY));
  } catch {
    return null;
  }
}

export interface SaveProgressOptions {
  /** 舞台预览：不写盘，返回 false。 */
  readonly preview?: boolean;
  /**
   * 显式允许回退覆盖更低的检查点（如「重看本节」入口，默认 false 防回退）。
   * 新游戏不需要传：标题 `startNewGame()` 已经先调 `clearProgress()` 清空旧检查点。
   */
  readonly force?: boolean;
  readonly now?: number;
  readonly kitchenRecap?: KitchenRecap;
  readonly storage?: ProgressStorage | null;
}

/** 返回是否真的写入了（预览/存储不可用/被防回退拦截时 false）。 */
export function saveProgress(checkpoint: CheckpointId, options: SaveProgressOptions = {}): boolean {
  if (options.preview === true) return false;
  const store = options.storage === undefined ? defaultLocalStorage() : options.storage;
  if (!store) return false;
  if (options.force !== true) {
    const existing = loadProgress(store);
    if (existing !== null && checkpointRank(existing.checkpoint) > checkpointRank(checkpoint)) {
      // 保留更靠后的检查点与既有 kitchenRecap，不写回退值。
      return false;
    }
  }
  try {
    store.setItem(PROGRESS_KEY, serializeProgress(checkpoint, options.now, options.kitchenRecap));
    return true;
  } catch {
    return false;
  }
}

/** 清空检查点；返回是否真的清成功（存储不可用/移除失败返回 false）。 */
export function clearProgress(storage?: ProgressStorage | null): boolean {
  const store = storage === undefined ? defaultLocalStorage() : storage;
  if (!store) return false;
  try {
    store.removeItem(PROGRESS_KEY);
    return true;
  } catch {
    return false;
  }
}

/** 新游戏事务失败时回滚检查点用的原始 JSON 快照。 */
export interface ProgressBackup {
  readonly raw: string | null;
}

export function captureProgressBackup(storage?: ProgressStorage | null): ProgressBackup {
  const store = storage === undefined ? defaultLocalStorage() : storage;
  if (!store) return { raw: null };
  try {
    return { raw: store.getItem(PROGRESS_KEY) };
  } catch {
    return { raw: null };
  }
}

export function restoreProgressBackup(
  backup: ProgressBackup,
  storage?: ProgressStorage | null,
): void {
  const store = storage === undefined ? defaultLocalStorage() : storage;
  if (!store) return;
  try {
    if (backup.raw === null) store.removeItem(PROGRESS_KEY);
    else store.setItem(PROGRESS_KEY, backup.raw);
  } catch {
    /* 存储不可用：没有可回滚的检查点。 */
  }
}
