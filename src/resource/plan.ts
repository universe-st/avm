import type { AssetDef } from '../assets/types';

/** 资源权重缺省值：BGM 与 1×1 图片不该同权，否则进度条会卡在 99%。 */
const FALLBACK_BYTES: Record<AssetDef['kind'], number> = {
  image: 192 * 1024,
  audio: 1024 * 1024,
  json: 32 * 1024,
  video: 2 * 1024 * 1024,
};

export interface CatalogEntry {
  readonly bytes: number;
}

export type Catalog = Record<string, CatalogEntry>;

export function assetBytes(asset: AssetDef, catalog: Catalog): number {
  return catalog[asset.url]?.bytes ?? FALLBACK_BYTES[asset.kind];
}

/** 权重 = 字节数 / 1KB，钳制到 [1, 4096]；显式 weight 优先。 */
export function weightOf(asset: AssetDef, catalog: Catalog): number {
  if (typeof asset.weight === 'number' && asset.weight > 0) {
    return Math.min(4096, Math.max(1, Math.round(asset.weight)));
  }
  return Math.min(4096, Math.max(1, Math.round(assetBytes(asset, catalog) / 1024)));
}

export function totalWeight(assets: readonly AssetDef[], catalog: Catalog): number {
  return assets.reduce((sum, asset) => sum + weightOf(asset, catalog), 0);
}

/** 进度永远落在 [0,1]，且 total=0 时视为完成。 */
export function progressOf(done: number, total: number): number {
  if (total <= 0) return 1;
  return Math.min(1, Math.max(0, done / total));
}

export interface MilestoneTask {
  readonly key: string;
  readonly weight: number;
}

/**
 * 加载进度里程碑游标（纯逻辑，无 Phaser 依赖）。
 *
 * 把按权重算的“已完成进度”和“下一里程碑”解耦：
 * - `progress`：已完成权重 / 总权重；
 * - `nextProgress`：当前游标任务完成时会到达的进度；
 * - `seq`：游标任务结算（完成/失败）换到下一件时递增。
 *
 * 资源是并行下载、乱序完成的：非游标项完成只抬高 `doneWeight`，
 * 游标不前进；游标项完成/失败才推进到下一个未结算项。这样 `nextProgress`
 * 始终是“下一件正在盯着的事”完成后真正会到达的进度。
 */
export class MilestoneQueue {
  private readonly tasks: readonly MilestoneTask[];
  private readonly weightByKey = new Map<string, number>();
  private readonly settled = new Set<string>();
  private doneWeight = 0;
  private cursor = 0;
  private milestoneSeq = 0;

  constructor(tasks: readonly MilestoneTask[], private readonly total: number) {
    this.tasks = tasks;
    for (const task of tasks) this.weightByKey.set(task.key, task.weight);
  }

  /** 完成一项并累计权重；未知 key 或重复完成返回 false。 */
  complete(key: string): boolean {
    if (this.settled.has(key)) return false;
    const weight = this.weightByKey.get(key);
    if (weight === undefined) return false;
    this.settled.add(key);
    this.doneWeight += Math.max(0, weight);
    this.advanceIfCursor(key);
    return true;
  }

  /** 失败一项（不计权重）；未知 key 或重复结算返回 false。 */
  fail(key: string): boolean {
    if (this.settled.has(key) || !this.weightByKey.has(key)) return false;
    this.settled.add(key);
    this.advanceIfCursor(key);
    return true;
  }

  private advanceIfCursor(key: string): void {
    if (this.tasks[this.cursor]?.key !== key) return;
    do {
      this.cursor += 1;
    } while (this.cursor < this.tasks.length && this.settled.has(this.tasks[this.cursor]!.key));
    this.milestoneSeq += 1;
  }

  /** 已完成权重占比（与旧的 progressOf(done, total) 口径一致）。 */
  get progress(): number {
    return progressOf(this.doneWeight, this.total);
  }

  /** 当前游标任务完成时将到达的进度；没有剩余任务时为 1。 */
  get nextProgress(): number {
    const task = this.tasks[this.cursor];
    if (!task) return 1;
    return progressOf(this.doneWeight + task.weight, this.total);
  }

  get seq(): number {
    return this.milestoneSeq;
  }

  get cursorKey(): string | null {
    return this.tasks[this.cursor]?.key ?? null;
  }
}

/** 必填资源失败才阻断；可选资源失败由调用方降级。 */
export function requiredFailures(
  assets: readonly AssetDef[],
  failedKeys: readonly string[],
): AssetDef[] {
  const failed = new Set(failedKeys);
  return assets.filter((asset) => failed.has(asset.key) && asset.required !== false);
}

/** 从一组资源里筛掉已经加载过的（按 key）。 */
export function missingAssets(
  assets: readonly AssetDef[],
  isLoaded: (asset: AssetDef) => boolean,
): AssetDef[] {
  return assets.filter((asset) => !isLoaded(asset));
}
