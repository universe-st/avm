/**
 * 通用「双齿铜锁 / 钥匙门」能力（纯规则 + ExploreFeature 定义）。
 *
 * 规则：门已开 → `already-open`；未持钥 → `no-key`；否则登记开门（`unlocked`）。
 * 只认「是否已持钥」这一份真值；地上未拾取的掉落物不算已持钥。
 */
import type { ExploreFeature, FeatureContext, FeatureRuntime } from '../../types';

export type KeyDoorResult =
  | { readonly ok: true; readonly reason: 'unlocked' | 'already-open' }
  | { readonly ok: false; readonly reason: 'no-key' };

/** 用钥匙开锁门：只在门未开且已持钥时调用 `open`。 */
export function unlockKeyDoor(
  isOpen: boolean,
  hasKey: boolean,
  open: () => void,
): KeyDoorResult {
  if (isOpen) return { ok: true, reason: 'already-open' };
  if (!hasKey) return { ok: false, reason: 'no-key' };
  open();
  return { ok: true, reason: 'unlocked' };
}

export interface KeyDoorFeatureConfig {
  /** 门是否已开的状态字段名（如 `eastDoor`）。 */
  readonly doorStateKey: string;
  /** 是否已持钥的状态字段名（如 `hasKey`）。 */
  readonly keyStateKey: string;
  /** 可选：地上掉落的钥匙点位字段（仅用于失败提示，不视为持钥）。 */
  readonly keyDropStateKey?: string;
  readonly label?: string;
  readonly actionId?: string;
  readonly tile?: readonly [number, number];
  readonly radius?: number;
}

export interface ResolvedKeyDoorConfig extends KeyDoorFeatureConfig {
  readonly doorStateKey: string;
  readonly keyStateKey: string;
  readonly label: string;
  readonly actionId: string;
}

export function parseKeyDoorConfig(raw: unknown, id = 'key-door'): ResolvedKeyDoorConfig {
  if (!raw || typeof raw !== 'object') throw new Error(`${id}: 配置必须是对象`);
  const input = raw as Partial<KeyDoorFeatureConfig>;
  if (typeof input.doorStateKey !== 'string' || input.doorStateKey.length === 0) {
    throw new Error(`${id}: doorStateKey 必须是非空字符串`);
  }
  if (typeof input.keyStateKey !== 'string' || input.keyStateKey.length === 0) {
    throw new Error(`${id}: keyStateKey 必须是非空字符串`);
  }
  if (input.tile !== undefined) {
    if (!Array.isArray(input.tile) || input.tile.length < 2) {
      throw new Error(`${id}: tile 必须是 [col,row]`);
    }
  }
  return {
    ...input,
    doorStateKey: input.doorStateKey,
    keyStateKey: input.keyStateKey,
    label: input.label ?? '用钥匙开锁',
    actionId: input.actionId ?? id,
  };
}

/** 通用能力：双齿铜锁门（持钥后开锁；无钥返回 no-key）。 */
export const keyDoorFeature: ExploreFeature<ResolvedKeyDoorConfig> = {
  id: 'key-door',
  title: '双齿铜锁门',
  parseConfig: (raw) => parseKeyDoorConfig(raw, 'key-door'),
  create(ctx: FeatureContext, cfg: ResolvedKeyDoorConfig): FeatureRuntime {
    let destroyed = false;
    const isOpen = (): boolean => ctx.state.get(cfg.doorStateKey) === true;
    const hasKey = (): boolean => ctx.state.get(cfg.keyStateKey) === true;
    const invoke = (): void => {
      if (destroyed) return;
      const result = unlockKeyDoor(isOpen(), hasKey(), () => ctx.state.set(cfg.doorStateKey, true));
      if (result.ok && result.reason === 'unlocked') {
        ctx.world.setFlag(cfg.doorStateKey, true);
      }
    };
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
            invoke,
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
          keyOnGround:
            cfg.keyDropStateKey === undefined ? false : ctx.state.get(cfg.keyDropStateKey) != null,
        };
      },
    };
  },
};
