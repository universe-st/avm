/**
 * hide-spot：躲藏点（屏风 / 草堆 / 橱柜）的通用逻辑与 ExploreFeature 声明。
 *
 * 本文件保持纯 TypeScript（无 Phaser）；Phaser 运行时在 `hide-spot-runtime.ts`。
 * 场景只负责剧情编排（哪一幕显示哪个标记、躲进屏风后延迟多久开门等），
 * 位置判定 / 标记锚点 / 金圈 / 屏风绢面等通用逻辑都在这里。
 */
import type {
  ExploreFeature,
  FeatureContext,
  FeatureRuntime,
  MapAction,
  MapMarker,
} from '../../types';
import type { MapPoint, RoomDef } from '../../../map/types';
import { tileCenter, worldToTile } from '../../../map/core/room';
import {
  configObject,
  minimalRuntime,
  optionalBoolean,
  optionalNonNegativeNumber,
  tilePair,
} from './config';

export type HideSpotKind = 'hay' | 'cabinet' | 'screen';

export interface HideSpotPointConfig {
  readonly id: string;
  readonly tile: readonly [number, number];
  readonly marker?: readonly [number, number];
  readonly kind: HideSpotKind;
  readonly peek: boolean;
  readonly enterMs: number;
  readonly exitMs: number;
  readonly scriptedSearch: boolean;
  readonly label: string;
}

export interface HideSpotFeatureConfig {
  readonly points: readonly HideSpotPointConfig[];
}

export function parseHideSpotConfig(raw: unknown): HideSpotFeatureConfig {
  const input = configObject(raw, 'hide-spot');
  if (!Array.isArray(input.points)) throw new Error('hide-spot: points 必须是数组');
  const seen = new Set<string>();
  const points = input.points.map((item, index): HideSpotPointConfig => {
    const p = `hide-spot: points[${index}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`${p} 必须是对象`);
    }
    const point = item as Record<string, unknown>;
    if (typeof point.id !== 'string' || point.id.trim().length === 0) {
      throw new Error(`${p}.id 必须是非空字符串`);
    }
    if (seen.has(point.id)) throw new Error(`hide-spot: points id 重复 "${point.id}"`);
    seen.add(point.id);
    const kind = point.kind;
    if (kind !== 'hay' && kind !== 'cabinet' && kind !== 'screen') {
      throw new Error(`${p}.kind 只能是 hay / cabinet / screen`);
    }
    const label = point.label ?? '躲藏';
    if (typeof label !== 'string' || label.trim().length === 0) {
      throw new Error(`${p}.label 必须是非空字符串`);
    }
    return {
      id: point.id,
      tile: tilePair(point.tile, `${p}.tile`),
      ...(point.marker === undefined ? {} : { marker: tilePair(point.marker, `${p}.marker`) }),
      kind,
      peek: optionalBoolean(point, 'peek', false, p),
      enterMs: optionalNonNegativeNumber(point, 'enterMs', p) ?? 0,
      exitMs: optionalNonNegativeNumber(point, 'exitMs', p) ?? 0,
      scriptedSearch: optionalBoolean(point, 'scriptedSearch', false, p),
      label,
    };
  });
  return { points };
}

/** 躲藏点的最小结构（RoomDef.hides 的元素满足它）。 */
export interface HideSpotLike {
  readonly id: string;
  readonly at: readonly [number, number];
  readonly marker?: readonly [number, number];
  readonly kind: HideSpotKind;
}

/** 玩家离躲藏格多近可以 [E] 躲进去（设计 px，3 格半多一点）。 */
export const HIDE_SPOT_RADIUS = 165;
/** 出藏保护期（ms）：连按两下 E 不会「进藏 → 立刻出藏」。 */
export const HIDE_EXIT_COOLDOWN_MS = 450;

/** 躲藏点交互所在的世界坐标（有 marker 用 marker，没有用躲藏格本身）。 */
export function hideSpotCenter(room: RoomDef, hide: HideSpotLike): MapPoint {
  const at = hide.marker ?? hide.at;
  return tileCenter(room, at[0], at[1]);
}

/** 玩家附近最近的躲藏点（纯逻辑，不读场景状态）。 */
export function findNearestHideSpot(
  room: RoomDef,
  hides: readonly HideSpotLike[] | undefined,
  position: MapPoint,
  radius = HIDE_SPOT_RADIUS,
): HideSpotLike | null {
  let best: HideSpotLike | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const hide of hides ?? []) {
    const at = tileCenter(room, hide.at[0], hide.at[1]);
    const distance = Math.hypot(position.x - at.x, position.y - at.y);
    if (distance <= radius && distance < bestDistance) {
      best = hide;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * 标记锚点：躲藏格西侧最近的一列墙（屏风）的左沿再收 24px。
 *
 * 标记是右对齐的，所以文字往左长、字尾正好停在屏风边上——既指着屏风，
 * 又不会被屏幕右缘裁掉。不用魔法列号：屏风是 ASCII 里的 `#`，换位置时标记会自己跟过去。
 */
export function hideMarkerAnchor(room: RoomDef, at: MapPoint): MapPoint {
  const tile = worldToTile(room, at);
  if (!tile) return { x: at.x, y: at.y - 150 };
  for (let col = tile.col - 1; col >= 0; col -= 1) {
    const line = room.ascii[tile.row];
    if (line?.[col] === '#') {
      return {
        x: room.origin.x + col * room.tileSize - 24,
        y: at.y - 140,
      };
    }
  }
  return { x: at.x, y: at.y - 140 };
}

/** 屏风绢面的几何（躲藏格相对四边；场景渲染与单测共用）。 */
export interface ScreenVeilRect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly centerX: number;
}

export function screenVeilRect(room: RoomDef, hide: HideSpotLike): ScreenVeilRect {
  const at = tileCenter(room, hide.at[0], hide.at[1]);
  const tile = room.tileSize;
  return {
    left: at.x - tile * 0.82,
    right: at.x + tile * 0.82,
    top: at.y - tile * 2.0,
    bottom: at.y + tile * 0.46,
    centerX: at.x,
  };
}

/** 躲藏时人物 alpha（按躲藏点类型）。 */
export function hideBodyAlpha(kind: HideSpotKind): number {
  return kind === 'cabinet' ? 0.05 : kind === 'screen' ? 0.22 : 0.18;
}

export const hideSpotFeature: ExploreFeature<HideSpotFeatureConfig> = {
  id: 'hide-spot',
  title: '躲藏点（藏入 / 探头 / 被搜）',
  parseConfig: parseHideSpotConfig,
  create(ctx: FeatureContext, cfg: HideSpotFeatureConfig): FeatureRuntime {
    const markers: MapMarker[] = cfg.points.map((p) => {
      const t = p.marker ?? p.tile;
      return {
        id: `hide-spot.${p.id}.marker`,
        kind: 'area',
        rect: [t[0], t[1], t[0], t[1]],
        label: p.label,
        layer: 'world',
      };
    });
    const actions = (): readonly MapAction[] =>
      cfg.points.map((p) => ({
        id: `hide-spot.${p.id}`,
        label: p.label,
        kind: 'interact',
        tile: p.tile,
        radius: HIDE_SPOT_RADIUS,
        available: true,
        invoke: () => {
          ctx.state.set('hidden', p.id);
          ctx.world.setFlag('hidden', p.id);
        },
      }));
    return minimalRuntime(
      ctx,
      'hide-spot',
      () => ({ points: cfg.points.length }),
      () => markers,
      actions,
    );
  },
};
