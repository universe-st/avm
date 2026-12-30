import { characterDepth } from '../render/layers';
import { KUNNING_MAP_OVERHEAD, KUNNING_MAP_ROWS, KUNNING_MAP_TILE } from './kunning-map.gen';

/** 每块 overhead 按 1×1 格切块：每格只跟随自己那格的雾态，不串亮雾里其它墙格，底缘深度也最精确。 */
export const KUNNING_OVERHEAD_CHUNK_TILES = 1;
/** overhead 与立物/角色共用同一张 `characterDepth` 表的地图高度（设计 px，与 KunningGarden 的 MAP_HEIGHT 一致）。 */
export const KUNNING_OVERHEAD_MAP_HEIGHT = KUNNING_MAP_ROWS * KUNNING_MAP_TILE;
/** 底图源像素/格（48×48 源 px 显示为 96×96 设计 px，整数 2×）。 */
export const KUNNING_OVERHEAD_SOURCE_TILE = 48;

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
  /** 裁块覆盖的格集（用于雾态三态聚合；1×1 切块时就是该墙格自身）。 */
  readonly cells: readonly string[];
  /** 该块下缘的世界 y（characterDepth 的排序锚点）。 */
  readonly bottomY: number;
}

export function kunningOverheadDepth(
  bottomY: number,
  mapHeight: number = KUNNING_OVERHEAD_MAP_HEIGHT,
): number {
  return characterDepth(bottomY, mapHeight);
}

/**
 * 把 `KUNNING_MAP_OVERHEAD` 的合并段展开为运行期裁帧单元。
 * 帧名按**贴图内源像素坐标**命名（`koh-${sx}-${sy}`）：同一 texture 内每格源坐标唯一，绝不跨段撞帧名
 * （旧实现用 `${run.index}` 块号命名导致同块多段 frame 重名、后段错贴前段大图）。
 */
export function kunningOverheadChunks(): KunningOverheadChunk[] {
  const out: KunningOverheadChunk[] = [];
  let serial = 0;
  for (const run of KUNNING_MAP_OVERHEAD) {
    const colsRun = Math.max(1, run.cols);
    const rowsRun = Math.max(1, run.rows);
    const cellSw = run.sw / colsRun;
    const cellSh = run.sh / rowsRun;
    const dispW = run.w / colsRun;
    const dispH = run.h / rowsRun;
    for (let dr = 0; dr < rowsRun; dr += KUNNING_OVERHEAD_CHUNK_TILES) {
      for (let dc = 0; dc < colsRun; dc += KUNNING_OVERHEAD_CHUNK_TILES) {
        const rows = Math.min(KUNNING_OVERHEAD_CHUNK_TILES, rowsRun - dr);
        const cols = Math.min(KUNNING_OVERHEAD_CHUNK_TILES, colsRun - dc);
        const sx = run.sx + dc * cellSw;
        const sy = run.sy + dr * cellSh;
        const sw = cols * cellSw;
        const sh = rows * cellSh;
        const cells: string[] = [];
        for (let r = run.row + dr; r < run.row + dr + rows; r += 1) {
          for (let c = run.col + dc; c < run.col + dc + cols; c += 1) cells.push(`${c},${r}`);
        }
        const x = run.x + dc * dispW;
        const y = run.y + dr * dispH;
        const h = rows * dispH;
        out.push({
          index: serial++,
          key: run.key,
          frame: `koh-${Math.round(sx)}-${Math.round(sy)}-${cols}-${rows}`,
          sx,
          sy,
          sw,
          sh,
          x,
          y,
          w: cols * dispW,
          h,
          cells,
          bottomY: y + h,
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
