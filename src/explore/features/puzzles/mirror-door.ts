/**
 * 通用「铜镜身份门」能力（纯规则 + ExploreFeature 定义）。
 *
 * 规则：门已开 → `already-open`；身份判定不通过 → `identity-mismatch`；
 * 否则登记开门（`opened`）。身份判定由调用方/状态的单一身份真值给出，这里不另算一套。
 */
import type { ExploreFeature, FeatureContext, FeatureRuntime } from '../../types';

export type MirrorDoorResult =
  | { readonly ok: true; readonly reason: 'opened' | 'already-open' }
  | { readonly ok: false; readonly reason: 'identity-mismatch' };

/** 照镜验身后开门：只在门未开且身份正确时调用 `open`。 */
export function openMirrorDoor(
  isOpen: boolean,
  identityOk: boolean,
  open: () => void,
): MirrorDoorResult {
  if (isOpen) return { ok: true, reason: 'already-open' };
  if (!identityOk) return { ok: false, reason: 'identity-mismatch' };
  open();
  return { ok: true, reason: 'opened' };
}

export interface MirrorDoorFeatureConfig {
  /** 门是否已开的状态字段名（如 `westDoor`）。 */
  readonly doorStateKey: string;
  /** 当前身份字段名（如 `disguiseId`）或布尔身份字段（如 `flowerIdentity`）。 */
  readonly identityStateKey: string;
  /** 身份字段需要等于的值（如 `flower`）；`identityStateKey` 为布尔字段时省略并设 `identityTruthy: true`。 */
  readonly expectedIdentity?: string;
  readonly identityTruthy?: boolean;
  readonly label?: string;
  readonly actionId?: string;
  readonly tile?: readonly [number, number];
  readonly radius?: number;
}

export interface ResolvedMirrorDoorConfig extends MirrorDoorFeatureConfig {
  readonly doorStateKey: string;
  readonly identityStateKey: string;
  readonly label: string;
  readonly actionId: string;
}

export function parseMirrorDoorConfig(raw: unknown): ResolvedMirrorDoorConfig {
  if (!raw || typeof raw !== 'object') throw new Error('mirror-door: 配置必须是对象');
  const input = raw as Partial<MirrorDoorFeatureConfig>;
  if (typeof input.doorStateKey !== 'string' || input.doorStateKey.length === 0) {
    throw new Error('mirror-door: doorStateKey 必须是非空字符串');
  }
  if (typeof input.identityStateKey !== 'string' || input.identityStateKey.length === 0) {
    throw new Error('mirror-door: identityStateKey 必须是非空字符串');
  }
  if (input.expectedIdentity === undefined && input.identityTruthy !== true) {
    throw new Error('mirror-door: 需要 expectedIdentity 或 identityTruthy:true');
  }
  if (input.tile !== undefined) {
    if (!Array.isArray(input.tile) || input.tile.length < 2) {
      throw new Error('mirror-door: tile 必须是 [col,row]');
    }
  }
  return {
    ...input,
    doorStateKey: input.doorStateKey,
    identityStateKey: input.identityStateKey,
    label: input.label ?? '照镜验身',
    actionId: input.actionId ?? 'mirror-door',
  };
}

/** 通用能力：铜镜身份门（身份字段匹配后开门，未匹配返回 identity-mismatch）。 */
export const mirrorDoorFeature: ExploreFeature<ResolvedMirrorDoorConfig> = {
  id: 'mirror-door',
  title: '铜镜身份门',
  parseConfig: parseMirrorDoorConfig,
  create(ctx: FeatureContext, cfg: ResolvedMirrorDoorConfig): FeatureRuntime {
    let destroyed = false;
    const identityOk = (): boolean => {
      const value = ctx.state.get(cfg.identityStateKey);
      if (cfg.identityTruthy === true) return value === true;
      return value === cfg.expectedIdentity;
    };
    const isOpen = (): boolean => ctx.state.get(cfg.doorStateKey) === true;
    const invoke = (): void => {
      if (destroyed) return;
      const result = openMirrorDoor(isOpen(), identityOk(), () => ctx.state.set(cfg.doorStateKey, true));
      if (result.ok && result.reason === 'opened') {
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
        return { mapId: ctx.mapId, open: isOpen(), identityOk: identityOk() };
      },
    };
  },
};
