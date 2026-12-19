import { characterDepth } from '../render/layers';
import { tileKey } from '../map/core/vision';
import { ciningFogAlpha, ciningFogState, type CiningFogState } from './cining-fog';
import { CINING_MAP_ROWS, CINING_MAP_TILE } from './cining-map.gen';

/**
 * 慈宁宫立物（树、花池、叠石、石灯等）与角色同表的纵深 + 白雾三态收敛。
 *
 * 契约（garden / lion 共用，纯函数、只读）：
 * - 深度：`ciningPropDepth(baseY)` 直接转调 `characterDepth(baseY, 地图高)`，与玩家/敌人/宝箱同一张表；
 *   脚底 y 更大（更靠南）者绘制在前，因此能从树后走到树前、从前走到后都得到正确遮挡。
 * - 雾态：立物层在 `LAYERS.fog` 之上才能遮住角色，但必须服从雾的三态：
 *     unknown → 隐藏（alpha 0）；explored/visible → `1 - ciningFogAlpha(state)`（不写死雾常量）；
 *     角色在树冠下或贴近立物时 → visible（alpha 1，整件不透明，绝不把身后角色漏出来）。
 * - 大体积立物用 `prepareCanopyReveal` 预计算探针/邻域字符串与总权重，热路径
 *   `ciningRevealForPreparedCanopy` 不再分配 Set/数组、不重复拼 tileKey；只返回三个冻结结果之一。
 */

export interface CiningReveal {
  readonly state: CiningFogState;
  /** 立物本层透明度：unknown=0、explored/visible=`1 - ciningFogAlpha(state)`。 */
  readonly alpha: number;
  readonly visible: boolean;
}

const UNKNOWN_REVEAL: CiningReveal = Object.freeze({ state: 'unknown', alpha: Math.max(0, 1 - ciningFogAlpha('unknown')), visible: false });
const EXPLORED_REVEAL: CiningReveal = Object.freeze({ state: 'explored', alpha: Math.max(0, 1 - ciningFogAlpha('explored')), visible: true });
const VISIBLE_REVEAL: CiningReveal = Object.freeze({ state: 'visible', alpha: Math.max(0, 1 - ciningFogAlpha('visible')), visible: true });

const MAP_HEIGHT = CINING_MAP_ROWS * CINING_MAP_TILE;

/** 世界脚底 y → 与角色同一口径的 Phaser depth（1000–1900）。 */
export function ciningPropDepth(baseY: number, mapHeight: number = MAP_HEIGHT): number {
  return characterDepth(baseY, mapHeight);
}

/** 已知雾态 → 立物显隐结构（返回冻结常量，不产生新对象）。 */
export function ciningRevealFromState(state: CiningFogState): CiningReveal {
  if (state === 'unknown') return UNKNOWN_REVEAL;
  return state === 'explored' ? EXPLORED_REVEAL : VISIBLE_REVEAL;
}

/** 单格判定：与 `ciningFogState` / `tileKey` 完全同源；石狮等单格机关用。 */
export function ciningRevealForCell(
  col: number,
  row: number,
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
): CiningReveal {
  const key = tileKey(col, row);
  return ciningRevealFromState(ciningFogState(explored.has(key), visible.has(key)));
}

/** 立物不透明覆盖格：`weight` 为该格在立物 alpha 遮罩中的覆盖（0..1，合成时预计算）。 */
export interface CiningCanopyProbe {
  readonly col: number;
  readonly row: number;
  readonly weight: number;
}

/** 预计算后的立物雾态数据：热路径只做字符串 has 与数值比较。 */
export interface PreparedCiningCanopy {
  readonly anchorCol: number;
  readonly anchorRow: number;
  readonly anchorKey: string;
  readonly probeKeys: readonly string[];
  readonly probeWeights: readonly number[];
  readonly totalWeight: number;
  /** 根脚周围 (2r+1)² 格的 tileKey 列表（r=1 默认），只看树根附近地面可见性。 */
  readonly vicinity: readonly string[];
}

export interface CiningCanopyPrepareOptions {
  readonly vicinityRadius?: number;
}

/** 预计算：在构建立物时调用一次；之后每帧/每次视界变化不再新建数组或拼字符串。 */
export function prepareCanopyReveal(
  anchorCol: number,
  anchorRow: number,
  probes: readonly CiningCanopyProbe[],
  options: CiningCanopyPrepareOptions = {},
): PreparedCiningCanopy {
  const radius = Math.max(0, Math.min(3, options.vicinityRadius ?? 1));
  const probeKeys: string[] = [];
  const probeWeights: number[] = [];
  let totalWeight = 0;
  for (const p of probes) {
    const w = Math.max(0, p.weight);
    if (w <= 0) continue;
    probeKeys.push(tileKey(p.col, p.row));
    probeWeights.push(w);
    totalWeight += w;
  }
  const vicinity: string[] = [];
  for (let dr = -radius; dr <= radius; dr += 1) {
    for (let dc = -radius; dc <= radius; dc += 1) {
      vicinity.push(tileKey(anchorCol + dc, anchorRow + dr));
    }
  }
  return {
    anchorCol,
    anchorRow,
    anchorKey: tileKey(anchorCol, anchorRow),
    probeKeys,
    probeWeights,
    totalWeight,
    vicinity,
  };
}

/** 热路径输入：角色所在格（由 garden 每帧只解析一次，角色不跨格时连 sync 都不进入）。 */
export interface CiningCanopyActor {
  readonly col: number;
  readonly row: number;
  readonly key: string;
}

/**
 * 预计算立物的三态收敛（零分配；返回三种冻结结果之一）：
 * 1. 根脚格可见 → visible；角色格落在不透明覆盖内（人在树冠下/根脚未探索）→ visible，
 *    不要求角色脚底格在 visible 集里（2.5 格环境光与背向视野可能不包含脚底格）；
 * 2. 根脚周围 1 格（邻近可见地面）任一可见 → visible；任一已探索 → explored（角色贴近 4 格内则 visible）；
 * 3. 锚点已探索 → explored/visible；覆盖探针 ≥2 格且权重 ≥25% 已探索 → explored/visible；
 * 4. 其余 unknown（完全陌生的树不会因为远处一片叶子/地面格进入视野而被点亮）。
 */
export function ciningRevealForPreparedCanopy(
  prepared: PreparedCiningCanopy,
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
  actor?: CiningCanopyActor,
): CiningReveal {
  if (visible.has(prepared.anchorKey)) return VISIBLE_REVEAL;
  const nearActor = actor !== undefined
    && Math.max(Math.abs(actor.col - prepared.anchorCol), Math.abs(actor.row - prepared.anchorRow)) <= 4;
  // 角色压在不透明覆盖格内（树冠下）：无论朝向/脚底格是否进入 visible，整件 alpha=1 正常遮挡。
  if (actor !== undefined) {
    for (let i = 0; i < prepared.probeKeys.length; i += 1) {
      if (prepared.probeKeys[i] === actor.key) return VISIBLE_REVEAL;
    }
  }
  let vicinityVisible = false;
  let vicinityExplored = false;
  for (let i = 0; i < prepared.vicinity.length; i += 1) {
    const key = prepared.vicinity[i]!;
    if (visible.has(key)) {
      vicinityVisible = true;
      break;
    }
    if (explored.has(key)) vicinityExplored = true;
  }
  if (vicinityVisible) return VISIBLE_REVEAL;
  if (explored.has(prepared.anchorKey)) return nearActor ? VISIBLE_REVEAL : EXPLORED_REVEAL;
  if (vicinityExplored) return nearActor ? VISIBLE_REVEAL : EXPLORED_REVEAL;
  let hits = 0;
  let weight = 0;
  for (let i = 0; i < prepared.probeKeys.length; i += 1) {
    if (explored.has(prepared.probeKeys[i]!)) {
      hits += 1;
      weight += prepared.probeWeights[i]!;
    }
  }
  if (hits >= 2 && prepared.totalWeight > 0 && weight / prepared.totalWeight >= 0.25) {
    return nearActor ? VISIBLE_REVEAL : EXPLORED_REVEAL;
  }
  return UNKNOWN_REVEAL;
}

/** 便捷包装（测试/非热路径）：一次性预计算再求值。 */
export function ciningRevealForCanopy(
  anchorCol: number,
  anchorRow: number,
  probes: readonly CiningCanopyProbe[],
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
  options: { readonly occupied?: readonly string[]; readonly vicinityRadius?: number } = {},
): CiningReveal {
  const prepared = prepareCanopyReveal(anchorCol, anchorRow, probes, { vicinityRadius: options.vicinityRadius });
  const occupied = options.occupied?.[0];
  let actor: CiningCanopyActor | undefined;
  if (occupied) {
    const parts = occupied.split(',');
    const col = Number(parts[0]);
    const row = Number(parts[1]);
    if (Number.isFinite(col) && Number.isFinite(row)) actor = { col, row, key: occupied };
  }
  return ciningRevealForPreparedCanopy(prepared, visible, explored, actor);
}
