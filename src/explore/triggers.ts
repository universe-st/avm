/**
 * 纯逻辑触发引擎（替代场景里手写的 if 链）。
 *
 * 规则形状见 `src/explore/types.ts` 的 `TriggerRuleDef`：`when` 用 `ConditionExpr`，
 * 求值复用 `guide-plan.ts` 的 `evaluateCondition()`（未知字段/缺字段安全为 `undefined`，绝不抛错）。
 *
 * 在条件之外，引擎还做一层「安全上下文」门控：`worldFree === false` 或正在对话/弹窗
 * （`dialogue` / `dialog` / `dialogOpen` / `modalOpen` 为真）时一律不触发，保证触发不会
 * 打断世界冻结/剧本播放。规则排序按 `priority` 从高到低（缺省 0，同优先级保持输入顺序），
 * `once` 写入状态标记只触发一次，`cooldownMs` 用 `nowMs` 控制两次触发间隔。
 *
 * 纯逻辑、无 Phaser、不碰存档；`TriggerEngine` 只持有内存状态（不进存档，除非调用方另存）。
 */

import { evaluateCondition } from './guide-plan';
import type { ConditionExpr, TriggerActionDef, TriggerRuleDef } from './types';

/** 触发器求值上下文：状态字段平铺 + 事件/区域 + 世界安全态字段 + computed。 */
export interface TriggerContext {
  readonly [key: string]: unknown;
  readonly event?: string;
  readonly area?: string;
  /** 世界是否空闲可推进（false = 菜单/地图/演出冻结世界）。缺省视为不阻塞。 */
  readonly worldFree?: boolean;
  /** 对话是否在进行（boolean 或当前对话段 id 字符串）。 */
  readonly dialogue?: boolean | string | null;
  /** 其它对话框/剧本状态（boolean 或名称字符串）。 */
  readonly dialog?: boolean | string | null;
  readonly dialogOpen?: boolean;
  readonly modalOpen?: boolean;
  /** 当前逻辑时钟（毫秒）；也可作为函数参数传入 `nowMs`。 */
  readonly nowMs?: number;
  /** 派生条件函数/值（与 `evaluateCondition` 的 computed 约定一致）。 */
  readonly computed?: Readonly<Record<string, unknown>>;
}

/** 触发引擎可变状态：`fired` 记录 once 规则（值为触发时 nowMs），`lastFiredAt` 记录冷却起点。 */
export interface TriggerState {
  fired: Record<string, number>;
  lastFiredAt: Record<string, number>;
}

export interface TriggerContextInput {
  /** 状态快照（平铺进上下文；其 `flags` / `lions` 等字段可被 `field: 'flags.x'` 读到）。 */
  readonly state?: unknown;
  readonly event?: string;
  readonly area?: string;
  readonly worldFree?: boolean;
  readonly dialogue?: boolean | string | null;
  readonly dialog?: boolean | string | null;
  readonly dialogOpen?: boolean;
  readonly modalOpen?: boolean;
  readonly nowMs?: number;
  readonly computed?: Readonly<Record<string, unknown>>;
  /** 额外字段（覆盖 state / 保留字）。 */
  readonly extra?: Readonly<Record<string, unknown>>;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 一个值是否表示「正在阻塞世界」：true / 非空字符串 / 对象 / 非零数字。 */
function isBlockingValue(value: unknown): boolean {
  if (value === undefined || value === null || value === false) return false;
  if (typeof value === 'string') return value.length > 0;
  if (typeof value === 'number') return value !== 0;
  return Boolean(value);
}

/** 由状态/事件/安全态拼出触发器上下文（state 字段平铺，flags 等嵌套路径可用）。 */
export function buildTriggerContext(input: TriggerContextInput = {}): TriggerContext {
  const state = isRecord(input.state) ? input.state : {};
  return {
    ...state,
    ...(input.extra ?? {}),
    event: input.event,
    area: input.area,
    worldFree: input.worldFree,
    dialogue: input.dialogue,
    dialog: input.dialog,
    dialogOpen: input.dialogOpen,
    modalOpen: input.modalOpen,
    nowMs: input.nowMs,
    computed: input.computed ?? {},
  };
}

/** 安全上下文门控：世界冻结/对话/弹窗期间不触发任何规则。 */
export function isTriggerContextSafe(ctx: TriggerContext | null | undefined): boolean {
  if (!ctx) return false;
  if (ctx.worldFree === false) return false;
  if (isBlockingValue(ctx.dialogue)) return false;
  if (isBlockingValue(ctx.dialog)) return false;
  if (isBlockingValue(ctx.dialogOpen)) return false;
  if (isBlockingValue(ctx.modalOpen)) return false;
  return true;
}

/** 新建一份空的触发状态。 */
export function createTriggerState(): TriggerState {
  return { fired: {}, lastFiredAt: {} };
}

/** 清空触发状态（所有 once/cooldown 记忆一起复位；保留状态对象引用）。 */
export function resetTriggerState(state: TriggerState): void {
  for (const key of Object.keys(state.fired)) delete state.fired[key];
  for (const key of Object.keys(state.lastFiredAt)) delete state.lastFiredAt[key];
}

/** 该规则是否已经触发过（once 用）。 */
export function isTriggerFired(state: TriggerState, id: string): boolean {
  return Object.prototype.hasOwnProperty.call(state.fired, id);
}

/** 规则的 `priority` 数值：缺省 0。 */
export function triggerPriority(rule: TriggerRuleDef): number {
  return typeof rule.priority === 'number' && Number.isFinite(rule.priority) ? rule.priority : 0;
}

/**
 * 稳定排序：`priority` 越大越先；同优先级保持输入数组顺序。
 * 返回新数组，不改输入。
 */
export function orderTriggerRules(rules: readonly TriggerRuleDef[]): TriggerRuleDef[] {
  return rules
    .map((rule, index) => ({ rule, index }))
    .sort((a, b) => triggerPriority(b.rule) - triggerPriority(a.rule) || a.index - b.index)
    .map((entry) => entry.rule);
}

/** 规则动作规范化为数组（单个动作也返回单元素数组）。 */
export function triggerActions(rule: TriggerRuleDef): readonly TriggerActionDef[] {
  return Array.isArray(rule.do) ? (rule.do as readonly TriggerActionDef[]) : [rule.do as TriggerActionDef];
}

function resolveNowMs(ctx: TriggerContext, nowMs?: number): number {
  if (typeof nowMs === 'number' && Number.isFinite(nowMs)) return nowMs;
  return typeof ctx.nowMs === 'number' && Number.isFinite(ctx.nowMs) ? ctx.nowMs : 0;
}

/**
 * 单条规则求值：安全上下文门控 → once/cooldown 状态 → `when` 条件表达式（安全求值）。
 * 不修改 `state`；真正触发后请调用 `markTriggerFired()` / `fireDueTriggers()`。
 */
export function evaluateTriggerRule(
  rule: TriggerRuleDef,
  ctx: TriggerContext,
  state?: TriggerState,
  nowMs?: number,
): boolean {
  if (!isTriggerContextSafe(ctx)) return false;
  if (state) {
    if (rule.once === true && isTriggerFired(state, rule.id)) return false;
    if (rule.cooldownMs !== undefined && rule.cooldownMs > 0) {
      const last = state.lastFiredAt[rule.id];
      if (typeof last === 'number') {
        const now = resolveNowMs(ctx, nowMs);
        if (now - last < rule.cooldownMs) return false;
      }
    }
  }
  const when: ConditionExpr = rule.when;
  return evaluateCondition(when, ctx);
}

/** 当前满足条件（且未 once/未冷却）的全部规则，按优先级稳定排序。 */
export function collectDueTriggers(
  rules: readonly TriggerRuleDef[],
  ctx: TriggerContext,
  state: TriggerState,
  nowMs?: number,
): TriggerRuleDef[] {
  return orderTriggerRules(rules).filter((rule) => evaluateTriggerRule(rule, ctx, state, nowMs));
}

/** 当前最高优先级的可触发规则（没有返回 null）。 */
export function nextTrigger(
  rules: readonly TriggerRuleDef[],
  ctx: TriggerContext,
  state: TriggerState,
  nowMs?: number,
): TriggerRuleDef | null {
  for (const rule of orderTriggerRules(rules)) {
    if (evaluateTriggerRule(rule, ctx, state, nowMs)) return rule;
  }
  return null;
}

/** 标记一条规则已触发：写 lastFiredAt；`once` 同时写入 fired 标记。 */
export function markTriggerFired(rule: TriggerRuleDef, state: TriggerState, nowMs?: number): void {
  const now = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : 0;
  state.lastFiredAt[rule.id] = now;
  if (rule.once === true) state.fired[rule.id] = now;
}

export type TriggerExecutor = (rule: TriggerRuleDef, action: TriggerActionDef) => void;

/**
 * 依次触发当前所有到期的规则（按优先级顺序），逐条标记 once/cooldown 并可选执行每个动作。
 * 返回本次实际触发的规则列表（稳定顺序）。
 */
export function fireDueTriggers(
  rules: readonly TriggerRuleDef[],
  ctx: TriggerContext,
  state: TriggerState,
  nowMs?: number,
  execute?: TriggerExecutor,
): TriggerRuleDef[] {
  const now = resolveNowMs(ctx, nowMs);
  const fired: TriggerRuleDef[] = [];
  for (const rule of orderTriggerRules(rules)) {
    if (!evaluateTriggerRule(rule, ctx, state, now)) continue;
    markTriggerFired(rule, state, now);
    fired.push(rule);
    if (execute) {
      for (const action of triggerActions(rule)) execute(rule, action);
    }
  }
  return fired;
}

/** 有状态触发器运行器：把 `TriggerState` 包起来，场景每帧/每事件调用 `fire()`。 */
export class TriggerEngine {
  readonly state: TriggerState = createTriggerState();

  reset(): void {
    resetTriggerState(this.state);
  }

  due(rules: readonly TriggerRuleDef[], ctx: TriggerContext, nowMs?: number): TriggerRuleDef[] {
    return collectDueTriggers(rules, ctx, this.state, nowMs);
  }

  next(rules: readonly TriggerRuleDef[], ctx: TriggerContext, nowMs?: number): TriggerRuleDef | null {
    return nextTrigger(rules, ctx, this.state, nowMs);
  }

  evaluate(rule: TriggerRuleDef, ctx: TriggerContext, nowMs?: number): boolean {
    return evaluateTriggerRule(rule, ctx, this.state, nowMs);
  }

  fire(
    rules: readonly TriggerRuleDef[],
    ctx: TriggerContext,
    nowMs?: number,
    execute?: TriggerExecutor,
  ): TriggerRuleDef[] {
    return fireDueTriggers(rules, ctx, this.state, nowMs, execute);
  }
}
