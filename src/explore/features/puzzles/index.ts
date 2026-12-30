/**
 * 探索机关 features 统一出口（供 lead 注册进 `src/explore/registry.ts` 的 FEATURE_CATALOG）。
 *
 * - 纯逻辑/几何模块可直接 import（无 Phaser）；`palace-gate.ts` 含纹理绘制，会在
 *   `PUZZLE_FEATURES` 的 `create` 时才触碰场景，定义本身可在普通环境解析。
 * - `PUZZLE_FEATURES` 顺序稳定：lion-rotation → lion-waterway → palace-gate → barrier →
 *   bridge-seat → mirror-door → key-door → bell-door → exit-gate。
 * - 旧地图文件（`src/world/kunning-puzzles.ts`、`cining-puzzles*.ts`、`src/map/core/*-puzzle.ts`）
 *   保留全部旧导出名并委托这里的唯一实现；表现层类在 `*-visual.ts` / `lion-visual.ts`。
 */
import type { ExploreFeature } from '../../types';
import { lionRotationFeature } from './lion-rotation';
import { lionWaterwayFeature } from './lion-waterway';
import { palaceGateFeature } from './palace-gate';
import { barrierFeature } from './barrier';
import { bridgeSeatFeature } from './bridge-seat';
import { mirrorDoorFeature } from './mirror-door';
import { keyDoorFeature } from './key-door';
import { bellDoorFeature } from './bell-door';
import { exitGateFeature } from './exit-gate';

export * from './lion-rotation';
export * from './waterway-geometry';
export {
  computeLionWaterwayLayout,
  parseLionWaterwayConfig,
  lionWaterwayFeature,
  buildLionFeederChannels,
  type LionWaterwayMode,
  type LionWaterwayLayout,
  type LionWaterwayFeatureConfig,
  type ResolvedLionWaterwayConfig,
} from './lion-waterway';
export * from './gate-geometry';
export * from './barrier';
export { syncDoubleBolts, raiseBridgeSeat, parseBridgeSeatConfig, bridgeSeatFeature } from './bridge-seat';
export type {
  BridgeSeatRuleResult,
  SyncDoubleBoltsResult,
  RaiseBridgeSeatInput,
  BridgeSeatDef,
  BridgeSeatFeatureConfig,
  ResolvedBridgeSeatConfig,
} from './bridge-seat';
export * from './mirror-door';
export * from './key-door';
export * from './bell-door';
export * from './exit-gate';
export {
  parsePalaceGateConfig,
  palaceGateFeature,
  palaceGateGeometry,
  palaceGateLeafPlacement,
  palaceGateLeafTextureToWorld,
  palaceGateKnockerWorld,
  palaceGateLeafScaleX,
  ensurePalaceGateLeafTexture,
  drawPalaceGateFrame,
  DEFAULT_PALACE_GATE_TEXTURE,
  type PalaceGateKindSpec,
  type PalaceGateConfig,
  type PalaceGateGeometry,
  type PalaceGateLeafPlacement,
} from './palace-gate';

/** 全部机关类 ExploreFeature（顺序稳定；lead 可展开进 FEATURE_CATALOG）。 */
export const PUZZLE_FEATURES: readonly ExploreFeature<any>[] = [
  lionRotationFeature,
  lionWaterwayFeature,
  palaceGateFeature,
  barrierFeature,
  bridgeSeatFeature,
  mirrorDoorFeature,
  keyDoorFeature,
  bellDoorFeature,
  exitGateFeature,
] as const;

/** 按 id 建索引（重复 id 会抛错；供注册表/测试使用）。 */
export const PUZZLE_FEATURE_BY_ID: Readonly<Record<string, ExploreFeature<any>>> = Object.freeze(
  Object.fromEntries(PUZZLE_FEATURES.map((feature) => [feature.id, feature])),
);
