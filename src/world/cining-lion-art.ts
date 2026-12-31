/**
 * 慈宁宫石狮表现（薄包装）：通用实现在
 * `src/explore/features/puzzles/lion-visual.ts`，本文件保留旧导出名，
 * 并注入慈宁宫的转向图集 key、程序狮座/中性狮座、白雾显隐与立物纵深表。
 */
import type { MapPoint } from '../map/types';
import { CINING_ASSET_KEYS } from '../assets/keys';
import {
  ciningPropDepth,
  ciningRevealForCell,
  ciningRevealFromState,
} from './cining-garden-reveal';
import {
  CINING_PUZZLE_TEXTURES,
  ensureKunningNeutralLionBaseTexture,
} from './cining-puzzles-art';
import {
  LionVisual,
  sprayArcPoint,
  sprayLandingLocal,
  spraySpoutLocal,
  type LionVisualOptions,
  type SprayArcSpec,
} from '../explore/features/puzzles/lion-visual';

export type CiningLionOptions = Omit<
  LionVisualOptions,
  'lionTurnKey' | 'ensurePedestalTexture' | 'depthFor' | 'revealFor' | 'nearRevealAlpha'
>;

/**
 * 狮嘴吐水起点（96 尺度局部坐标，按 lion-turn.webp 实测标定：脚底在局部 y=12）。
 * `scale`：狮身放大倍率（默认 1 = 慈宁宫原尺寸；坤宁宫 4/3），嘴位绕脚底锚点同步外移。
 */
export function ciningSpraySpoutLocal(hx: number, hy: number, spoutRadius = 54, scale = 1): MapPoint {
  return spraySpoutLocal(hx, hy, spoutRadius, scale);
}

/** 水弧落水点局部坐标（96 尺度，相对狮座中心）；flowing 时沿朝向 174px，未对齐截短/放远。 */
export function ciningSprayLandingLocal(
  hx: number,
  hy: number,
  flowing: boolean,
  poolDir = 2,
  poolReach = 174,
): MapPoint {
  return sprayLandingLocal(hx, hy, flowing, poolDir, poolReach);
}

export type CiningSprayArcSpec = SprayArcSpec;

/** 抛物线水弧取样（u=0 嘴前吐水点、u=1 落水点，中段抬高 lift）。 */
export function ciningSprayArcPoint(spec: CiningSprayArcSpec, u: number): MapPoint {
  return sprayArcPoint(spec, u);
}

export class CiningLionVisual extends LionVisual {
  constructor(options: CiningLionOptions) {
    super({
      ...options,
      lionTurnKey: CINING_ASSET_KEYS.map.lionTurn,
      ensurePedestalTexture: (scene, neutral) =>
        neutral
          ? ensureKunningNeutralLionBaseTexture(scene)
          : CINING_PUZZLE_TEXTURES.lionBase,
      depthFor: (feetY, mapHeight) => ciningPropDepth(feetY, mapHeight),
      revealFor: (col, row, visible, explored) =>
        ciningRevealForCell(col, row, visible, explored),
      nearRevealAlpha: ciningRevealFromState('visible').alpha,
    });
  }

  override get settled(): boolean {
    return this.turn.settled;
  }
}
