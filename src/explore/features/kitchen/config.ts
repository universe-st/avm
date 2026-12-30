/**
 * 御膳房能力模块共用的配置解析小工具。
 *
 * 纯 TypeScript、无 Phaser 依赖（`features/builtin.ts` 会被纯数据注册表 `registry.ts`
 * 在 Node 单测里直接 import）。
 */
import type { FeatureContext, FeatureRuntime, MapAction, MapMarker } from '../../types';

export function configObject(raw: unknown, feature: string): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${feature}: 配置必须是对象`);
  }
  return raw as Record<string, unknown>;
}

export function optionalBoolean(
  input: Record<string, unknown>,
  key: string,
  fallback: boolean,
  label: string,
): boolean {
  const value = input[key];
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') throw new Error(`${label}.${key} 必须是布尔值`);
  return value;
}

export function optionalNonNegativeNumber(
  input: Record<string, unknown>,
  key: string,
  label: string,
): number | undefined {
  const value = input[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${label}.${key} 必须是非负数`);
  }
  return value;
}

export function requiredNonNegativeNumber(
  input: Record<string, unknown>,
  key: string,
  label: string,
): number {
  const value = input[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${label}: ${key} 必须是非负数`);
  }
  return value;
}

export function tilePair(value: unknown, label: string): readonly [number, number] {
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    !Number.isFinite(value[0]) ||
    !Number.isFinite(value[1])
  ) {
    throw new Error(`${label} 必须是 [列, 行] 数字对`);
  }
  return [Number(value[0]), Number(value[1])];
}

export function minimalRuntime(
  ctx: FeatureContext,
  feature: string,
  debug: () => unknown,
  markers: () => readonly MapMarker[] = () => [],
  actions: () => readonly MapAction[] = () => [],
): FeatureRuntime {
  let destroyed = false;
  return {
    update() {
      // 最小 runtime：场景接入前不推进任何表现状态。
    },
    destroy() {
      destroyed = true;
    },
    actions() {
      return destroyed ? [] : actions();
    },
    markers() {
      return destroyed ? [] : markers();
    },
    debug() {
      return { feature, mapId: ctx.mapId, destroyed, ...(debug() as Record<string, unknown>) };
    },
  };
}
