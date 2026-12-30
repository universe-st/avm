/**
 * 通用「桥座机关」能力：纯规则 + ExploreFeature 定义。
 *
 * - 规则：各自门后（门没开不能升桥）、重复按返回 `already-raised`、两桥都升起时
 *   双闩自动缩回（`bothBridges / boltsOpenedNow`）；
 * - 视觉档：`bridgeVisualState(raised, options)` 统一给出 alpha / sinkPx / bright；
 * - 实际桥面、桥座立物、双闩视觉在 `bridge-seat-visual.ts`。
 */
import type { ExploreFeature, FeatureContext, FeatureRuntime } from '../../types';
import {
  bridgeVisualState,
  type BridgeVisualState,
  type BridgeVisualStateOptions,
} from './gate-geometry';

export type { BridgeVisualState, BridgeVisualStateOptions };

export interface BridgeSeatRuleResult {
  readonly ok: boolean;
  readonly reason: 'raised' | 'already-raised' | 'door-closed';
  /** 两侧桥面是否都已浮出（双闩条件）。 */
  readonly bothBridges: boolean;
  /** 本次是否刚好触发双闩缩回（只在 false→true 的那一次为 true）。 */
  readonly boltsOpenedNow: boolean;
}

export interface SyncDoubleBoltsResult {
  readonly bothBridges: boolean;
  readonly openedNow: boolean;
}

/** 双闩归约：两桥与；只在 false→true 时报告 openedNow。 */
export function syncDoubleBolts(
  wasOpen: boolean,
  leftRaised: boolean,
  rightRaised: boolean,
): SyncDoubleBoltsResult {
  const bothBridges = leftRaised && rightRaised;
  return { bothBridges, openedNow: bothBridges && !wasOpen };
}

export interface RaiseBridgeSeatInput {
  /** 该侧门是否已开（各自门后）。 */
  readonly sideOpen: boolean;
  /** 该侧桥是否已升起。 */
  readonly sideRaised: boolean;
  /** 调用前两侧桥是否都已升起。 */
  readonly bothBridgesBefore: boolean;
  /** 标记该侧桥升起（写状态）。 */
  readonly markRaised: () => void;
  /** 重算双闩（写 northOpen 等）。 */
  readonly syncBolts: () => SyncDoubleBoltsResult;
}

/** 按一次桥座：门未开拒绝、已升起幂等、成功则写状态并同步双闩。 */
export function raiseBridgeSeat(input: RaiseBridgeSeatInput): BridgeSeatRuleResult {
  if (input.sideRaised) {
    return {
      ok: true,
      reason: 'already-raised',
      bothBridges: input.bothBridgesBefore,
      boltsOpenedNow: false,
    };
  }
  if (!input.sideOpen) {
    return {
      ok: false,
      reason: 'door-closed',
      bothBridges: input.bothBridgesBefore,
      boltsOpenedNow: false,
    };
  }
  input.markRaised();
  const bolts = input.syncBolts();
  return {
    ok: true,
    reason: 'raised',
    bothBridges: bolts.bothBridges,
    boltsOpenedNow: bolts.openedNow,
  };
}

export interface BridgeSeatDef {
  readonly id: string;
  readonly doorStateKey: string;
  readonly raisedStateKey: string;
  readonly tile?: readonly [number, number];
  readonly radius?: number;
  readonly label?: string;
}

export interface BridgeSeatFeatureConfig {
  readonly seats: readonly BridgeSeatDef[];
  /** 双闩开关的状态字段名（可选；省略时不写）。 */
  readonly boltsStateKey?: string;
  /** 可选视觉档覆盖（默认 0.22 / 34 / 1 / 0）。 */
  readonly visual?: BridgeVisualStateOptions;
}

export interface ResolvedBridgeSeatConfig extends BridgeSeatFeatureConfig {
  readonly seats: readonly BridgeSeatDef[];
  readonly visual: Required<BridgeVisualStateOptions>;
}

export function parseBridgeSeatConfig(raw: unknown): ResolvedBridgeSeatConfig {
  if (!raw || typeof raw !== 'object') throw new Error('bridge-seat: 配置必须是对象');
  const input = raw as Partial<BridgeSeatFeatureConfig>;
  if (!Array.isArray(input.seats) || input.seats.length === 0) {
    throw new Error('bridge-seat: seats 不能为空');
  }
  const ids = new Set<string>();
  const seats = input.seats.map((seat, index) => {
    if (!seat || typeof seat !== 'object') throw new Error(`bridge-seat: seats[${index}] 必须是对象`);
    if (typeof seat.id !== 'string' || seat.id.length === 0) {
      throw new Error(`bridge-seat: seats[${index}].id 必须是非空字符串`);
    }
    if (ids.has(seat.id)) throw new Error(`bridge-seat: 重复 seat id "${seat.id}"`);
    ids.add(seat.id);
    if (typeof seat.doorStateKey !== 'string' || seat.doorStateKey.length === 0) {
      throw new Error(`bridge-seat: seats[${index}].doorStateKey 必须是非空字符串`);
    }
    if (typeof seat.raisedStateKey !== 'string' || seat.raisedStateKey.length === 0) {
      throw new Error(`bridge-seat: seats[${index}].raisedStateKey 必须是非空字符串`);
    }
    if (seat.tile !== undefined && (!Array.isArray(seat.tile) || seat.tile.length < 2)) {
      throw new Error(`bridge-seat: seats[${index}].tile 必须是 [col,row]`);
    }
    return seat;
  });
  const visual = {
    loweredAlpha: input.visual?.loweredAlpha ?? bridgeVisualState(false).alpha,
    loweredSinkPx: input.visual?.loweredSinkPx ?? bridgeVisualState(false).sinkPx,
    raisedAlpha: input.visual?.raisedAlpha ?? bridgeVisualState(true).alpha,
    raisedSinkPx: input.visual?.raisedSinkPx ?? bridgeVisualState(true).sinkPx,
  };
  return {
    ...input,
    seats,
    ...(input.boltsStateKey === undefined ? {} : { boltsStateKey: input.boltsStateKey }),
    visual,
  };
}

/** 通用能力：桥座机关（门开门后升桥 + 双闩自动缩回）。 */
export const bridgeSeatFeature: ExploreFeature<ResolvedBridgeSeatConfig> = {
  id: 'bridge-seat',
  title: '桥座机关',
  parseConfig: parseBridgeSeatConfig,
  create(ctx: FeatureContext, cfg: ResolvedBridgeSeatConfig): FeatureRuntime {
    let destroyed = false;
    const read = (key: string): boolean => ctx.state.get(key) === true;
    const allRaised = (): boolean => cfg.seats.every((seat) => read(seat.raisedStateKey));
    return {
      update(): void {},
      destroy(): void {
        destroyed = true;
      },
      actions() {
        return cfg.seats.map((seat) => ({
          id: `bridge-seat:${seat.id}`,
          label: seat.label ?? '按下桥座',
          kind: 'interact' as const,
          ...(seat.tile === undefined ? {} : { tile: seat.tile }),
          ...(seat.radius === undefined ? {} : { radius: seat.radius }),
          available: read(seat.doorStateKey) && !read(seat.raisedStateKey),
          invoke: () => {
            if (destroyed) return;
            const before = allRaised();
            const result = raiseBridgeSeat({
              sideOpen: read(seat.doorStateKey),
              sideRaised: read(seat.raisedStateKey),
              bothBridgesBefore: before,
              markRaised: () => ctx.state.set(seat.raisedStateKey, true),
              syncBolts: () => {
                const boltsOpen = cfg.boltsStateKey ? read(cfg.boltsStateKey) : before;
                const synced = syncDoubleBolts(boltsOpen, allRaised(), allRaised());
                if (cfg.boltsStateKey) ctx.state.set(cfg.boltsStateKey, synced.bothBridges);
                return synced;
              },
            });
            if (result.ok && result.reason === 'raised') {
              ctx.world.setFlag(seat.raisedStateKey, true);
              if (result.boltsOpenedNow && cfg.boltsStateKey) {
                ctx.world.setFlag(cfg.boltsStateKey, true);
              }
            }
          },
        }));
      },
      markers() {
        return [];
      },
      debug() {
        return {
          mapId: ctx.mapId,
          seats: cfg.seats.map((seat) => ({
            id: seat.id,
            doorOpen: read(seat.doorStateKey),
            raised: read(seat.raisedStateKey),
            visual: bridgeVisualState(read(seat.raisedStateKey), cfg.visual),
          })),
          bothBridges: allRaised(),
        };
      },
    };
  },
};
