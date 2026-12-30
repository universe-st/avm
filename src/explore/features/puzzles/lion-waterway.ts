/**
 * 通用「石狮引水」能力（配置驱动，纯逻辑 + ExploreFeature 定义）。
 *
 * - 几何构建全部在 `waterway-geometry.ts`；本文件提供统一配置解析与
 *   `lion-waterway` feature（map 数据里写 `{ feature: 'lion-waterway', config: {...} }` 即可复用）。
 * - 表现层（水槽/石钵/短槽水线与涟漪）在 `waterway-visual.ts`。
 * - 慈宁宫环形接龙与坤宁宫直入池都只是这里的两种配置：
 *   `mode:'ring'`（links 默认 i→(i+1)%N，可带 bowls/waterworks）
 *   与 `mode:'direct'`（一狮一槽 feeders、可按需给 pondRects/bowls/spillPaths/links）。
 */
import type { MapPoint } from '../../../map/types';
import type { ExploreFeature, FeatureContext, FeatureRuntime } from '../../types';
import {
  buildDirectWaterwayLayout,
  buildFeederChannels,
  buildRingWaterwayLayout,
  tileCenterWorld,
  type DirectWaterwayInput,
  type DirectWaterwayLayout,
  type FeederChannel,
  type PondTileRect,
  type PondWorldRect,
  type RingWaterwayLayout,
  type WaterChannel,
  type WaterworkSource,
} from './waterway-geometry';

export * from './waterway-geometry';

export type LionWaterwayMode = 'ring' | 'direct';

export interface LionWaterwayLayout {
  readonly bases: readonly MapPoint[];
  readonly inlets: readonly MapPoint[];
  readonly outlets: readonly MapPoint[];
  readonly bowls: readonly MapPoint[];
  readonly spillPaths: readonly (readonly MapPoint[])[];
  readonly pondRects: readonly PondWorldRect[];
  readonly links: readonly number[];
  readonly channels: readonly WaterChannel[];
  readonly feeders: readonly FeederChannel[];
}

export interface LionWaterwayFeatureConfig {
  readonly mode: LionWaterwayMode;
  readonly tileSize: number;
  readonly origin?: { readonly x: number; readonly y: number };
  readonly lionCells: readonly (readonly [number, number])[];
  readonly target: readonly number[];
  readonly links?: readonly number[];
  readonly pondRects?: readonly PondTileRect[];
  /** 可选的格级水格清单（`[col,row]`）；省略时 pondRects 内全部按水格处理。 */
  readonly waterTiles?: readonly (readonly [number, number])[];
  readonly bowls?: readonly MapPoint[];
  readonly spillPaths?: readonly (readonly MapPoint[])[];
  /** ring 模式：地图给定的长槽格子（覆盖自动出口/石钵）。 */
  readonly waterworks?: readonly WaterworkSource[];
  readonly outletDistanceTiles?: number;
  readonly bowlOffsetTiles?: number;
  /** direct 模式：短石槽几何参数。 */
  readonly feederStartTiles?: number;
  readonly feederBankEndTiles?: number;
  readonly sprayPoolReachPx?: number;
  readonly fallbackCell?: readonly [number, number];
}

export interface ResolvedLionWaterwayConfig extends LionWaterwayFeatureConfig {
  readonly mode: LionWaterwayMode;
  readonly tileSize: number;
  readonly origin: { readonly x: number; readonly y: number };
  readonly lionCells: readonly (readonly [number, number])[];
  readonly target: readonly number[];
}

function validateTilePair(value: unknown, name: string): readonly [number, number] {
  if (!Array.isArray(value) || value.length < 2) throw new Error(`lion-waterway: ${name} 必须是 [col,row]`);
  const col = value[0];
  const row = value[1];
  if (typeof col !== 'number' || typeof row !== 'number' || !Number.isFinite(col) || !Number.isFinite(row)) {
    throw new Error(`lion-waterway: ${name} 必须是数字格坐标`);
  }
  return [Math.trunc(col), Math.trunc(row)];
}

/** 解析并校验 `lion-waterway` feature 配置；非法配置抛错。 */
export function parseLionWaterwayConfig(raw: unknown): ResolvedLionWaterwayConfig {
  if (!raw || typeof raw !== 'object') throw new Error('lion-waterway: 配置必须是对象');
  const input = raw as Partial<LionWaterwayFeatureConfig>;
  const mode = input.mode ?? 'ring';
  if (mode !== 'ring' && mode !== 'direct') {
    throw new Error('lion-waterway: mode 只能是 ring 或 direct');
  }
  const tileSize = Number(input.tileSize);
  if (!Number.isFinite(tileSize) || tileSize <= 0) {
    throw new Error('lion-waterway: tileSize 必须是正数');
  }
  if (!Array.isArray(input.lionCells) || input.lionCells.length === 0) {
    throw new Error('lion-waterway: lionCells 不能为空');
  }
  const lionCells = input.lionCells.map((cell, index) => validateTilePair(cell, `lionCells[${index}]`));
  if (!Array.isArray(input.target) || input.target.length < lionCells.length) {
    throw new Error('lion-waterway: target 长度必须 >= lionCells 长度');
  }
  const target = Array.from({ length: lionCells.length }, (_, index) => {
    const dir = input.target![index];
    if (typeof dir !== 'number' || !Number.isFinite(dir)) {
      throw new Error(`lion-waterway: target[${index}] 必须是数字`);
    }
    return ((Math.round(dir) % 4) + 4) % 4;
  });
  const origin = {
    x: Number.isFinite(input.origin?.x) ? input.origin!.x : 0,
    y: Number.isFinite(input.origin?.y) ? input.origin!.y : 0,
  };
  return {
    ...input,
    mode,
    tileSize,
    origin,
    lionCells,
    target,
  };
}

/** 按配置计算完整水系布局（ring / direct 共用同一返回结构）。 */
export function computeLionWaterwayLayout(config: LionWaterwayFeatureConfig): LionWaterwayLayout {
  const tileSize = config.tileSize;
  const origin = config.origin ?? { x: 0, y: 0 };
  if (config.mode === 'direct') {
    const waterSet = config.waterTiles ? new Set(config.waterTiles.map(([c, r]) => `${c},${r}`)) : null;
    const direct: DirectWaterwayLayout = buildDirectWaterwayLayout({
      lionCells: config.lionCells,
      target: config.target,
      tileSize,
      origin,
      ...(config.fallbackCell === undefined ? {} : { fallbackCell: config.fallbackCell }),
      ...(config.feederStartTiles === undefined ? {} : { feederStartTiles: config.feederStartTiles }),
      ...(config.feederBankEndTiles === undefined ? {} : { feederBankEndTiles: config.feederBankEndTiles }),
      ...(config.sprayPoolReachPx === undefined ? {} : { sprayPoolReachPx: config.sprayPoolReachPx }),
      ...(config.pondRects === undefined ? {} : { pondRects: config.pondRects }),
      ...(waterSet === null
        ? {}
        : { waterAt: (col: number, row: number) => waterSet.has(`${col},${row}`) }),
      ...(config.links === undefined ? {} : { links: config.links }),
      ...(config.bowls === undefined ? {} : { bowls: config.bowls }),
      ...(config.spillPaths === undefined ? {} : { spillPaths: config.spillPaths }),
    });
    const channels: WaterChannel[] = direct.feeders.map((feeder, index) => ({
      index,
      from: feeder.lionIndex,
      to: config.links?.[feeder.lionIndex] ?? feeder.lionIndex,
      start: feeder.start,
      end: feeder.poolPoint,
    }));
    return {
      bases: direct.bases,
      inlets: direct.inlets,
      outlets: direct.outlets,
      bowls: direct.bowls,
      spillPaths: direct.spillPaths,
      pondRects: direct.pondRects,
      links: direct.links,
      channels,
      feeders: direct.feeders,
    };
  }
  const bases = config.lionCells.map((cell) =>
    tileCenterWorld(cell[0], cell[1], tileSize, origin),
  );
  const ring: RingWaterwayLayout = buildRingWaterwayLayout({
    bases,
    target: config.target,
    tileSize,
    origin,
    ...(config.outletDistanceTiles === undefined ? {} : { outletDistanceTiles: config.outletDistanceTiles }),
    ...(config.bowlOffsetTiles === undefined ? {} : { bowlOffsetTiles: config.bowlOffsetTiles }),
    ...(config.waterworks === undefined ? {} : { waterworks: config.waterworks }),
    ...(config.links === undefined ? {} : { links: config.links }),
    ...(config.spillPaths === undefined ? {} : { spillPaths: config.spillPaths }),
  });
  return {
    bases: ring.bases,
    inlets: ring.inlets,
    outlets: ring.outlets,
    bowls: ring.bowls,
    spillPaths: ring.spillPaths,
    pondRects: (config.pondRects ?? []).map((r) => ({
      x: r.minCol * tileSize + origin.x,
      y: r.minRow * tileSize + origin.y,
      width: (r.maxCol - r.minCol + 1) * tileSize,
      height: (r.maxRow - r.minRow + 1) * tileSize,
    })),
    links: ring.links,
    channels: ring.channels,
    feeders: [],
  };
}

/** 只构建 feeders（direct 模式；给旧 `kunningFeederChannels` 薄包装用）。 */
export function buildLionFeederChannels(config: DirectWaterwayInput): FeederChannel[] {
  return buildFeederChannels(config);
}

/** 通用能力：石狮水系（棋局数据只描述模式/石狮格/正解/池/槽位，表现走 waterway-visual）。 */
export const lionWaterwayFeature: ExploreFeature<ResolvedLionWaterwayConfig> = {
  id: 'lion-waterway',
  title: '石狮引水水系',
  parseConfig: parseLionWaterwayConfig,
  create(ctx: FeatureContext, cfg: ResolvedLionWaterwayConfig): FeatureRuntime {
    const layout = computeLionWaterwayLayout(cfg);
    let destroyed = false;
    return {
      update(): void {},
      destroy(): void {
        destroyed = true;
      },
      actions(): readonly [] {
        return [];
      },
      markers() {
        if (destroyed) return [];
        const markers = (cfg.pondRects ?? []).map((rect, index) => ({
          id: `waterway-pond-${index}`,
          kind: 'area' as const,
          rect: [rect.minCol, rect.minRow, rect.maxCol, rect.maxRow] as const,
          label: `莲池 ${index + 1}`,
          layer: 'world' as const,
        }));
        const poolMarkers = layout.feeders.map((feeder) => ({
          id: `waterway-inlet-${feeder.lionIndex}`,
          kind: 'point' as const,
          at: feeder.poolPoint,
          label: `入池点 ${feeder.lionIndex}`,
          layer: 'world' as const,
        }));
        return [...markers, ...poolMarkers];
      },
      debug() {
        return {
          mapId: ctx.mapId,
          mode: cfg.mode,
          layout,
        };
      },
    };
  },
};
