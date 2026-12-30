/**
 * 通用探索阶段解析引擎（HUD 目标、任务列表、追踪箭头同源）。
 *
 * 地图只声明 `StageDef[]` 数据表：每阶段带 `when: ConditionExpr` 与文案/目标点；
 * `resolveGuidePlan(stages, ctx)` 按表顺序返回**第一条**命中的阶段（顺序即优先级），
 * 全部不命中返回 `null`；调用方需要兜底时在表尾放一条永远为真的阶段（如 `{ all: [] }`）。
 *
 * 条件表达式（`ConditionExpr`）：
 * - 比较：`{ field, eq | ne | in | truthy }` 或 `{ computed, eq | ne | in | truthy }`，
 *   同一节点给多个算子时全部满足才算真；不给任何算子视为非法 → `false`。
 * - 组合：`{ all: [...] }`（空数组为真）、`{ any: [...] }`（空数组为假）、`{ not: expr }`。
 * - 未知字段 / 缺字段 / 计算值缺失：安全返回 `undefined`，绝不抛错——
 *   因此 `eq: true`/`truthy: true` 为假，`ne: true`/`truthy: false` 为真（与 `!== true` 语义一致）。
 * - `computed` 从 `ctx.computed[name]` 取值；若该项是函数则调用 `fn(ctx)`（异常/缺省同样安全为 undefined）。
 * - `field` 支持 `ctx` 的直接键与 `'a.b'` 嵌套路径（优先直接键）。
 *
 * 纯逻辑、无 Phaser、不碰存档。
 */

import type { ConditionExpr } from './types';

/** 阶段目标格坐标。 */
export type GuidePlanPoint = readonly [number, number];

/** 目标点可以是固定坐标，也可以从上下文计算（例如调用方传入的动态落点）。 */
export type GuideTargetPointSpec<Ctx> = GuidePlanPoint | ((ctx: Ctx) => GuidePlanPoint);

/** 阶段声明（`id` 即解析结果的 `key`；优先级由数组顺序决定）。 */
export interface GuideStageDef<Ctx = unknown, Id extends string = string> {
  readonly id: Id;
  readonly when: ConditionExpr;
  /** HUD 顶部目标 + 任务 detail 共用同一句。 */
  readonly objective: string;
  /** 稳定 id，同一阶段内不变。 */
  readonly questId: string;
  /** 任务面板标题。 */
  readonly questTitle: string;
  /** 目标格坐标（固定元组或上下文解析函数）。 */
  readonly targetPoint: GuideTargetPointSpec<Ctx>;
  /** 任务目标地点名。 */
  readonly targetLabel: string;
}

/** `resolveGuidePlan` / `resolveGuideStage` 的解析结果（与 `GuideStageDef` 一一对应）。 */
export interface ResolvedGuideStage<Id extends string = string> {
  readonly key: Id;
  readonly objective: string;
  readonly questId: string;
  readonly questTitle: string;
  readonly targetPoint: GuidePlanPoint;
  readonly targetLabel: string;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null;
}

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/** 按字段名读上下文（优先直接键，否则按 `.` 分段走嵌套对象）；缺失返回 undefined。 */
function readPath(root: unknown, path: string): unknown {
  if (!isRecord(root)) return undefined;
  if (hasOwn(root, path)) return root[path];
  if (!path.includes('.')) return root[path];
  let current: unknown = root;
  for (const segment of path.split('.')) {
    if (!isRecord(current) || !hasOwn(current, segment)) return undefined;
    current = current[segment];
  }
  return current;
}

function resolveComputed(ctx: unknown, computed: string): unknown {
  if (!isRecord(ctx)) return undefined;
  const computedMap = ctx.computed;
  if (!isRecord(computedMap)) return undefined;
  const entry = readPath(computedMap, computed);
  if (typeof entry === 'function') {
    try {
      return (entry as (ctx: unknown) => unknown)(ctx);
    } catch {
      return undefined;
    }
  }
  return entry;
}

/**
 * 求值一个条件表达式（未知字段/缺失计算值绝不抛错，按 undefined 参与比较）。
 */
export function evaluateCondition(expr: ConditionExpr, ctx: unknown): boolean {
  if (!isRecord(expr)) return false;

  if (hasOwn(expr, 'all')) {
    const list = expr['all'];
    if (!Array.isArray(list)) return false;
    return list.every((item) => evaluateCondition(item as ConditionExpr, ctx));
  }
  if (hasOwn(expr, 'any')) {
    const list = expr['any'];
    if (!Array.isArray(list)) return false;
    return list.some((item) => evaluateCondition(item as ConditionExpr, ctx));
  }
  if (hasOwn(expr, 'not')) {
    const inner = expr['not'];
    if (inner === undefined) return false;
    return !evaluateCondition(inner as ConditionExpr, ctx);
  }

  const cmp = expr as {
    readonly field?: string;
    readonly computed?: string;
    readonly eq?: unknown;
    readonly ne?: unknown;
    readonly in?: readonly unknown[];
    readonly truthy?: boolean;
  };
  const hasField = typeof cmp.field === 'string' && cmp.field.length > 0;
  const hasComputed = typeof cmp.computed === 'string' && cmp.computed.length > 0;
  if (!hasField && !hasComputed) return false;
  const value = hasField
    ? readPath(ctx, cmp.field!)
    : resolveComputed(ctx, cmp.computed!);

  let compared = false;
  if (hasOwn(cmp, 'eq')) {
    compared = true;
    if (value !== cmp.eq) return false;
  }
  if (hasOwn(cmp, 'ne')) {
    compared = true;
    if (value === cmp.ne) return false;
  }
  if (hasOwn(cmp, 'in')) {
    compared = true;
    if (!Array.isArray(cmp.in) || !cmp.in.includes(value)) return false;
  }
  if (hasOwn(cmp, 'truthy')) {
    compared = true;
    if (typeof cmp.truthy !== 'boolean' || Boolean(value) !== cmp.truthy) return false;
  }
  // 只给了 field/computed、没给任何算子的节点是非法条件（安全返回 false）。
  return compared;
}

/** 阶段是否命中当前上下文（即 `stage.when` 的求值结果）。 */
export function matchesStageCondition<Ctx, Id extends string>(stage: GuideStageDef<Ctx, Id>, ctx: Ctx): boolean {
  return evaluateCondition(stage.when, ctx);
}

/** 把单个阶段按当前上下文解析成结果（不检查 `when`）。 */
export function resolveGuideStage<Ctx, Id extends string>(
  stage: GuideStageDef<Ctx, Id>,
  ctx: Ctx,
): ResolvedGuideStage<Id> {
  const rawPoint = typeof stage.targetPoint === 'function' ? stage.targetPoint(ctx) : stage.targetPoint;
  return {
    key: stage.id,
    objective: stage.objective,
    questId: stage.questId,
    questTitle: stage.questTitle,
    targetPoint: [rawPoint[0], rawPoint[1]],
    targetLabel: stage.targetLabel,
  };
}

/**
 * 按表顺序返回第一条命中的阶段；全部不命中返回 `null`（调用方自行决定兜底阶段）。
 */
export function resolveGuidePlan<Ctx, Id extends string>(
  stages: readonly GuideStageDef<Ctx, Id>[],
  ctx: Ctx,
): ResolvedGuideStage<Id> | null {
  for (const stage of stages) {
    if (matchesStageCondition(stage, ctx)) return resolveGuideStage(stage, ctx);
  }
  return null;
}
