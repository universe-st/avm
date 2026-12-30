/**
 * 通用「铜铃门」能力（纯规则 + ExploreFeature 定义）。
 *
 * 铃门只在持钥开锁后打开（与钥匙门共用同一持钥真值），保留铜铃/锁芯表现配置；
 * 规则委托 `key-door.ts` 的 `unlockKeyDoor`，不另写第二套判定。
 */
import type { ExploreFeature, FeatureContext, FeatureRuntime } from '../../types';
import {
  parseKeyDoorConfig,
  unlockKeyDoor,
  type KeyDoorFeatureConfig,
  type KeyDoorResult,
  type ResolvedKeyDoorConfig,
} from './key-door';

export type BellGateResult = KeyDoorResult;

export interface BellDoorFeatureConfig extends KeyDoorFeatureConfig {
  /** 可选：铜铃音色/表现标识（地图数据自行消费）。 */
  readonly bellStyle?: 'bronze' | 'jade' | string;
}

export interface ResolvedBellDoorConfig extends ResolvedKeyDoorConfig {
  readonly bellStyle?: string;
}

/** 铃门开锁：与钥匙门同口径（门已开 already-open / 无钥 no-key / 开锁 unlocked）。 */
export function unlockBellGate(
  isOpen: boolean,
  hasKey: boolean,
  open: () => void,
): BellGateResult {
  return unlockKeyDoor(isOpen, hasKey, open);
}

export function parseBellDoorConfig(raw: unknown): ResolvedBellDoorConfig {
  const base = parseKeyDoorConfig(raw, 'bell-door');
  const input = raw as Partial<BellDoorFeatureConfig>;
  return {
    ...base,
    label: input.label ?? '摇铃开锁',
    ...(input.bellStyle === undefined ? {} : { bellStyle: input.bellStyle }),
  };
}

/** 通用能力：铜铃门（持钥开锁；无钥/未达条件不打开）。 */
export const bellDoorFeature: ExploreFeature<ResolvedBellDoorConfig> = {
  id: 'bell-door',
  title: '铜铃门',
  parseConfig: parseBellDoorConfig,
  create(ctx: FeatureContext, cfg: ResolvedBellDoorConfig): FeatureRuntime {
    let destroyed = false;
    const isOpen = (): boolean => ctx.state.get(cfg.doorStateKey) === true;
    const hasKey = (): boolean => ctx.state.get(cfg.keyStateKey) === true;
    return {
      update(): void {},
      destroy(): void {
        destroyed = true;
      },
      actions() {
        return [
          {
            id: cfg.actionId,
            label: cfg.label,
            kind: 'interact' as const,
            ...(cfg.tile === undefined ? {} : { tile: cfg.tile }),
            ...(cfg.radius === undefined ? {} : { radius: cfg.radius }),
            available: !isOpen(),
            invoke: () => {
              if (destroyed) return;
              const result = unlockBellGate(isOpen(), hasKey(), () =>
                ctx.state.set(cfg.doorStateKey, true),
              );
              if (result.ok && result.reason === 'unlocked') {
                ctx.world.setFlag(cfg.doorStateKey, true);
              }
            },
          },
        ];
      },
      markers() {
        return [];
      },
      debug() {
        return {
          mapId: ctx.mapId,
          open: isOpen(),
          hasKey: hasKey(),
          bellStyle: cfg.bellStyle ?? 'bronze',
        };
      },
    };
  },
};
