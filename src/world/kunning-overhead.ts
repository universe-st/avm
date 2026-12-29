import { characterDepth } from '../render/layers';
import { KUNNING_MAP_OVERHEAD } from './kunning-map.gen';

/** 每块 overhead 最多按 4×4 格切块重建，既避免「一格可见整段点亮」，也不生成上万张贴图。 */
export const KUNNING_OVERHEAD_CHUNK_TILES = 4;

export interface KunningOverheadChunk {
  readonly index: number;
  readonly key: string;
  readonly frame: string;
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** 裁块覆盖的格集（用于雾态三态聚合）。 */
  readonly cells: readonly string[];
  /** 该块下缘的世界 y（characterDepth 的排序锚点）。 */
  readonly bottomY: number;
}

export function kunningOverheadDepth(bottomY: number): number {
  return characterDepth(bottomY);
}

/** 把 `KUNNING_MAP_OVERHEAD` 的合并段切成 ≤4×4 格的裁块（像素与格坐标都按源段比例换算）。 */
export function kunningOverheadChunks(): KunningOverheadChunk[] {
  const out: KunningOverheadChunk[] = [];
  let serial = 0;
  for (const run of KUNNING_MAP_OVERHEAD) {
    const cellSw = run.sw / Math.max(1, run.cols);
    const cellSh = run.sh / Math.max(1, run.rows);
    for (let dr = 0; dr < run.rows; dr += KUNNING_OVERHEAD_CHUNK_TILES) {
      for (let dc = 0; dc < run.cols; dc += KUNNING_OVERHEAD_CHUNK_TILES) {
        const rows = Math.min(KUNNING_OVERHEAD_CHUNK_TILES, run.rows - dr);
        const cols = Math.min(KUNNING_OVERHEAD_CHUNK_TILES, run.cols - dc);
        const cells: string[] = [];
        for (let r = run.row + dr; r < run.row + dr + rows; r += 1) {
          for (let c = run.col + dc; c < run.col + dc + cols; c += 1) cells.push(`${c},${r}`);
        }
        const y = run.y + dr * cellSh * 2;
        out.push({
          index: serial++,
          key: run.key,
          frame: `kun-oh-${run.index}-${dc}-${dr}`,
          sx: run.sx + dc * cellSw,
          sy: run.sy + dr * cellSh,
          sw: cols * cellSw,
          sh: rows * cellSh,
          x: run.x + dc * cellSw * 2,
          y,
          w: cols * cellSw * 2,
          h: rows * cellSh * 2,
          cells,
          bottomY: y + rows * cellSh * 2,
        });
      }
    }
  }
  return out;
}

/** 雾三态：只要格集里有一格在 visible → 全亮；已探索 → 弱化；否则隐藏。 */
export function kunningOverheadReveal(
  cells: readonly string[],
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
): 'full' | 'explored' | 'hidden' {
  let known = false;
  for (const key of cells) {
    if (visible.has(key)) return 'full';
    if (explored.has(key)) known = true;
  }
  return known ? 'explored' : 'hidden';
}
