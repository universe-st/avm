/**
 * 通用「出口 / 终点门」能力（纯规则 + ExploreFeature 定义）。
 *
 * 只登记完成（`completed=true`），不切场景、不传送；重复触发返回 `already-complete`。
 */
import type { ExploreFeature, FeatureContext, FeatureRuntime } from '../../types';
import type { ModuleId } from '../../../app/modules';

export type ExitGateResult =
  | { readonly ok: true; readonly reason: 'completed' | 'already-complete' };

/** 登记出口完成：幂等，只写一次完成标记。 */
export function completeExitGate(completed: boolean, complete: () => void): ExitGateResult {
  if (completed) return { ok: true, reason: 'already-complete' };
  complete();
  return { ok: true, reason: 'completed' };
}

export interface ExitGateFeatureConfig {
  /** 双向通路不消耗 completed；每次使用都由宿主执行切场事务。 */
  readonly destination?: ModuleId;
  readonly payload?: Readonly<Record<string, unknown>>;
  /** 完成标记的状态字段名（默认 `completed`）。 */
  readonly completedStateKey?: string;
  readonly label?: string;
  readonly actionId?: string;
  readonly point?: string;
  readonly tile?: readonly [number, number];
  readonly radius?: number;
}

export interface ResolvedExitGateConfig extends ExitGateFeatureConfig {
  readonly completedStateKey: string;
  readonly label: string;
  readonly actionId: string;
}

export function parseExitGateConfig(raw: unknown): ResolvedExitGateConfig {
  if (raw !== undefined && (raw === null || typeof raw !== 'object')) {
    throw new Error('exit-gate: 配置必须是对象');
  }
  const input = (raw ?? {}) as Partial<ExitGateFeatureConfig>;
  if (input.destination !== undefined && (typeof input.destination !== 'string' || !input.destination.trim())) {
    throw new Error('exit-gate: destination 必须是非空模块名');
  }
  if (input.payload !== undefined && (!input.payload || typeof input.payload !== 'object' || Array.isArray(input.payload))) {
    throw new Error('exit-gate: payload 必须是对象');
  }
  if (
    input.completedStateKey !== undefined &&
    (typeof input.completedStateKey !== 'string' || input.completedStateKey.length === 0)
  ) {
    throw new Error('exit-gate: completedStateKey 必须是非空字符串');
  }
  if (input.tile !== undefined && (!Array.isArray(input.tile) || input.tile.length < 2)) {
    throw new Error('exit-gate: tile 必须是 [col,row]');
  }
  return {
    ...input,
    completedStateKey: input.completedStateKey ?? 'completed',
    label: input.label ?? '查看出口',
    actionId: input.actionId ?? 'exit-gate',
  };
}

/** 通用能力：出口 / 终点门（幂等记录完成，可由外部监听标记做转场）。 */
export const exitGateFeature: ExploreFeature<ResolvedExitGateConfig> = {
  id: 'exit-gate',
  title: '出口 / 终点门',
  parseConfig: parseExitGateConfig,
  create(ctx: FeatureContext, cfg: ResolvedExitGateConfig): FeatureRuntime {
    let destroyed = false;
    const completed = (): boolean => ctx.state.get(cfg.completedStateKey) === true;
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
            ...(cfg.point === undefined ? {} : { point: cfg.point }),
            ...(cfg.tile === undefined ? {} : { tile: cfg.tile }),
            ...(cfg.radius === undefined ? {} : { radius: cfg.radius }),
            available: true,
            invoke: () => {
              if (destroyed) return;
              if (cfg.destination) {
                ctx.world.leave?.(cfg.destination, cfg.payload);
                return;
              }
              const result = completeExitGate(completed(), () =>
                ctx.state.set(cfg.completedStateKey, true),
              );
              if (result.reason === 'completed') ctx.world.setFlag(cfg.completedStateKey, true);
            },
          },
        ];
      },
      markers() {
        return [];
      },
      debug() {
        return { mapId: ctx.mapId, completed: completed() };
      },
    };
  },
};
