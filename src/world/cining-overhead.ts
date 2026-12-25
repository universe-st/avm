import { characterDepth } from '../render/layers';
import { tileKey } from '../map/core/vision';
import { ciningRevealFromState, type CiningReveal } from './cining-garden-reveal';
import { CINING_MAP_ROWS, CINING_MAP_TILE, type CiningMapOverhead } from './cining-map.gen';

/**
 * 慈宁宫「高处屋檐 / 墙体」纵深契约（邮件 uid=277 第 5 条）。
 *
 * 问题：宫墙金琉璃屋檐 / 屋面原本只烘在 8 块平铺底图（`LAYERS.background = 0`）里，
 * 永远在所有立物 / 角色之下——石狮的须弥座只要和南侧屋檐像素重叠，就把屋檐压在下面。
 *
 * 机制：`tools/compose-cining-map.py` 把它实际画到的墙格合并成 `CINING_MAP_OVERHEAD` 矩形；
 * 运行时 `CiningGarden` 从同一张底图纹理裁帧（不新增图片资源），按本文件的共享计算：
 * - 纵深：`ciningOverheadDepth(bottomY)` 直接走 `characterDepth()`（与 `ciningPropDepth` 同一张表）；
 *   谁的底缘 / 脚底 y 更大（更靠南）谁画在前面。立物脚底 < 屋檐底缘 → 被屋檐遮住；
 * - 雾态：`ciningOverheadReveal(keys, visible, explored)` 与立物 / 石狮同源（unknown 隐藏、
 *   explored 按 `1 - ciningFogAlpha('explored')` 淡出、visible 全亮），不会压在雾上透亮；
 * - 以后新增任何高出地面的墙檐 / 屋顶 / 立物，都按同一张 y 表比较，不再各自写魔法 depth。
 */

/** 地图高度（世界设计 px）：`characterDepth` 的有界映射上界。 */
export const CINING_OVERHEAD_MAP_HEIGHT = CINING_MAP_ROWS * CINING_MAP_TILE;

/** 屋檐 / 墙体段的纵深（1000–1900 带）：唯一真值转调 `characterDepth`，与 `ciningPropDepth` 同表。 */
export function ciningOverheadDepth(
  bottomY: number,
  mapHeight: number = CINING_OVERHEAD_MAP_HEIGHT,
): number {
  return characterDepth(bottomY, mapHeight);
}

/** 该段覆盖的格 `col,row` 列表（行优先；供运行时雾态聚合与测试）。 */
export function ciningOverheadTileKeys(
  run: Pick<CiningMapOverhead, 'col' | 'row' | 'cols' | 'h'>,
): string[] {
  const rows = Math.max(1, Math.round(run.h / CINING_MAP_TILE));
  const keys: string[] = [];
  for (let dr = 0; dr < rows; dr += 1) {
    for (let dc = 0; dc < run.cols; dc += 1) keys.push(tileKey(run.col + dc, run.row + dr));
  }
  return keys;
}

/** 雾态聚合：段内任一格进入当前视野 → visible；否则任一已探索 → explored；否则 unknown。 */
export function ciningOverheadReveal(
  tileKeys: readonly string[],
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
): CiningReveal {
  let exploredAny = false;
  for (let i = 0; i < tileKeys.length; i += 1) {
    const key = tileKeys[i]!;
    if (visible.has(key)) return ciningRevealFromState('visible');
    if (explored.has(key)) exploredAny = true;
  }
  return ciningRevealFromState(exploredAny ? 'explored' : 'unknown');
}

/**
 * 纵深比较（同一张 `characterDepth` 表的可读判据）：
 * 立物 / 角色的脚底 y 小于屋檐底缘 y（更靠北）→ 屋檐盖在它上面；更大（更靠南）→ 它立在屋檐前。
 */
export function ciningOverheadCovers(propFootY: number, runBottomY: number): boolean {
  return propFootY < runBottomY;
}

/** 底图源像素/格（48×48 → 游戏内 96×96 设计 px，整数 2×）。 */
export const CINING_OVERHEAD_SOURCE_TILE = 48;

/**
 * 运行期真正绘制的「墙格 spritesheet 单元」：把 `CINING_MAP_OVERHEAD` 合并段（紧凑元数据）展开成
 * 一格一格的裁帧（`overhead-<sx>-<sy>`，48×48 源像素 → 96×96 设计 px）。
 *
 * 为什么要按格而不是整段：白雾三态是按格判定的（`visible` / `explored` 集合）。
 * 若整段 5×2 或 2×11 的墙行共用一张图，任一格被环境光/视锥擦亮就会把整段（包括雾里还没看见的部分）
 * 一起点亮——那是新的穿雾漏光。按格裁帧后，每格只跟随自己那格的雾态，和立物/石狮完全同口径；
 * 未探索格 `visible=false` 不产生绘制调用（只更新雾态变化时的可见格）。
 */
export interface CiningOverheadCell {
  readonly key: string;
  readonly frame: string;
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
  readonly col: number;
  readonly row: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly bottomY: number;
  readonly tileKey: string;
}

export function ciningOverheadCells(runs: readonly CiningMapOverhead[]): CiningOverheadCell[] {
  const cells: CiningOverheadCell[] = [];
  for (const run of runs) {
    const rows = Math.max(1, Math.round(run.h / CINING_MAP_TILE));
    for (let dr = 0; dr < rows; dr += 1) {
      for (let dc = 0; dc < run.cols; dc += 1) {
        const col = run.col + dc;
        const row = run.row + dr;
        const sx = run.sx + dc * CINING_OVERHEAD_SOURCE_TILE;
        const sy = run.sy + dr * CINING_OVERHEAD_SOURCE_TILE;
        cells.push({
          key: run.key,
          frame: `overhead-${sx}-${sy}`,
          sx,
          sy,
          sw: CINING_OVERHEAD_SOURCE_TILE,
          sh: CINING_OVERHEAD_SOURCE_TILE,
          col,
          row,
          x: col * CINING_MAP_TILE,
          y: row * CINING_MAP_TILE,
          w: CINING_MAP_TILE,
          h: CINING_MAP_TILE,
          bottomY: (row + 1) * CINING_MAP_TILE,
          tileKey: tileKey(col, row),
        });
      }
    }
  }
  return cells;
}
