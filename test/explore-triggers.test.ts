import { describe, expect, it } from 'vitest';
import {
  TriggerEngine,
  buildTriggerContext,
  collectDueTriggers,
  createTriggerState,
  evaluateTriggerRule,
  fireDueTriggers,
  isTriggerContextSafe,
  isTriggerFired,
  markTriggerFired,
  nextTrigger,
  orderTriggerRules,
  resetTriggerState,
  triggerActions,
  triggerPriority,
} from '../src/explore/triggers';
import type { TriggerRuleDef } from '../src/explore/types';

const ACT_TRUE = { field: 'event', eq: 'touch' } as const;

function rule(partial: Partial<TriggerRuleDef> & Pick<TriggerRuleDef, 'id'>): TriggerRuleDef {
  return {
    when: ACT_TRUE,
    do: { type: 'notify', text: partial.id },
    ...partial,
  };
}

describe('explore triggers：上下文与条件安全求值', () => {
  it('buildTriggerContext 平铺状态并合并事件/安全态/computed；缺失字段安全为 false', () => {
    const ctx = buildTriggerContext({
      state: { flags: { edictClue: true }, phase: 'mid' },
      event: 'touch',
      area: 'pool',
      worldFree: true,
      nowMs: 123,
      computed: { ready: (c: unknown) => (c as { phase?: string }).phase === 'mid' },
      extra: { extraField: 7 },
    });
    expect(ctx.phase).toBe('mid');
    expect(ctx.flags).toEqual({ edictClue: true });
    expect(ctx.event).toBe('touch');
    expect(ctx.area).toBe('pool');
    expect(ctx.extraField).toBe(7);
    expect(evaluateTriggerRule(rule({ id: 'a', when: { field: 'flags.edictClue', eq: true } }), ctx)).toBe(true);
    expect(evaluateTriggerRule(rule({ id: 'b', when: { field: 'flags.missing', eq: true } }), ctx)).toBe(false);
    expect(evaluateTriggerRule(rule({ id: 'c', when: { computed: 'ready', eq: true } }), ctx)).toBe(true);
    expect(evaluateTriggerRule(rule({ id: 'd', when: { field: 'noSuchField', truthy: true } }), ctx)).toBe(false);
    // 未知 computed / 抛错的 computed 都不抛异常，按 false 处理。
    expect(evaluateTriggerRule(rule({ id: 'e', when: { computed: 'unknownComputed', eq: 1 } }), ctx)).toBe(false);
    const throwing = buildTriggerContext({
      computed: { boom: () => { throw new Error('boom'); } },
    });
    expect(evaluateTriggerRule(rule({ id: 'f', when: { computed: 'boom', eq: 1 } }), throwing)).toBe(false);
  });

  it('支持 all / any / not 组合与 event / area 命名字段', () => {
    const ctx = buildTriggerContext({ state: { opened: true }, event: 'interact', area: 'mirror', worldFree: true });
    expect(
      evaluateTriggerRule(
        rule({
          id: 'combo',
          when: {
            all: [
              { field: 'event', eq: 'interact' },
              { field: 'area', eq: 'mirror' },
              { not: { field: 'opened', eq: true } },
            ],
          },
        }),
        ctx,
      ),
    ).toBe(false);
    expect(
      evaluateTriggerRule(
        rule({
          id: 'any',
          when: { any: [{ field: 'opened', eq: true }, { field: 'area', eq: 'nope' }] },
        }),
        ctx,
      ),
    ).toBe(true);
  });

  it('安全上下文门控：worldFree=false / 对话/弹窗期间一律不触发；缺省或空值放行', () => {
    const safe = rule({ id: 'safe', when: { field: 'flag', eq: true } });
    const base = { flag: true } as const;
    expect(isTriggerContextSafe(buildTriggerContext({ state: base }))).toBe(true);
    expect(evaluateTriggerRule(safe, buildTriggerContext({ state: base }))).toBe(true);
    expect(isTriggerContextSafe(buildTriggerContext({ state: base, worldFree: true }))).toBe(true);
    expect(evaluateTriggerRule(safe, buildTriggerContext({ state: base, worldFree: false }))).toBe(false);
    expect(evaluateTriggerRule(safe, buildTriggerContext({ state: base, dialogue: true }))).toBe(false);
    expect(evaluateTriggerRule(safe, buildTriggerContext({ state: base, dialogue: 'g1' }))).toBe(false);
    expect(evaluateTriggerRule(safe, buildTriggerContext({ state: base, dialog: true }))).toBe(false);
    expect(evaluateTriggerRule(safe, buildTriggerContext({ state: base, dialogOpen: true }))).toBe(false);
    expect(evaluateTriggerRule(safe, buildTriggerContext({ state: base, modalOpen: true }))).toBe(false);
    // 显式 null / false / 空串不算阻塞。
    for (const value of [false, null, ''] as const) {
      expect(evaluateTriggerRule(safe, buildTriggerContext({ state: base, dialogue: value }))).toBe(true);
    }
    expect(isTriggerContextSafe(null)).toBe(false);
    expect(isTriggerContextSafe(undefined)).toBe(false);
  });
});

describe('explore triggers：优先级排序与 once / cooldown 状态机', () => {
  it('orderTriggerRules 按 priority 从高到低稳定排序（同优先级保持输入顺序）', () => {
    const rules = [
      rule({ id: 'r0', priority: 0 }),
      rule({ id: 'r1', priority: 5 }),
      rule({ id: 'r2', priority: 0 }),
      rule({ id: 'r3', priority: 10 }),
      rule({ id: 'r4', priority: 5 }),
      rule({ id: 'r5' }),
    ];
    expect(orderTriggerRules(rules).map((item) => item.id)).toEqual(['r3', 'r1', 'r4', 'r0', 'r2', 'r5']);
    expect(triggerPriority(rule({ id: 'nan', priority: Number.NaN }))).toBe(0);
    // 不改输入数组。
    expect(rules.map((item) => item.id)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4', 'r5']);
  });

  it('collectDueTriggers / nextTrigger 返回到期规则（按优先级）且不改状态', () => {
    const state = createTriggerState();
    const ctx = buildTriggerContext({ event: 'touch', worldFree: true });
    const rules = [
      rule({ id: 'low', priority: 1 }),
      rule({ id: 'high', priority: 9 }),
      rule({ id: 'other', priority: 20, when: { field: 'event', eq: 'other' } }),
    ];
    expect(collectDueTriggers(rules, ctx, state).map((item) => item.id)).toEqual(['high', 'low']);
    expect(nextTrigger(rules, ctx, state)?.id).toBe('high');
    expect(state.fired).toEqual({});
    expect(state.lastFiredAt).toEqual({});
  });

  it('once：fireDueTriggers 只触发一次并写入 fired / lastFiredAt；resetTriggerState 可复位', () => {
    const state = createTriggerState();
    const ctx = buildTriggerContext({ event: 'touch', worldFree: true });
    const rules = [
      rule({ id: 'one', once: true }),
      rule({ id: 'repeat' }),
    ];
    const first = fireDueTriggers(rules, ctx, state, 100);
    expect(first.map((item) => item.id)).toEqual(['one', 'repeat']);
    expect(isTriggerFired(state, 'one')).toBe(true);
    expect(state.fired['one']).toBe(100);
    expect(state.lastFiredAt['one']).toBe(100);
    expect(state.fired['repeat']).toBeUndefined();
    expect(state.lastFiredAt['repeat']).toBe(100);
    // 第二次：once 规则已跳过，非 once 规则可再次触发。
    const second = fireDueTriggers(rules, ctx, state, 200);
    expect(second.map((item) => item.id)).toEqual(['repeat']);
    expect(state.lastFiredAt['repeat']).toBe(200);
    expect(evaluateTriggerRule(rules[0]!, ctx, state, 999)).toBe(false);
    // 没有 state 时 once/cooldown 不参与判定（纯条件求值）。
    expect(evaluateTriggerRule(rules[0]!, ctx)).toBe(true);
    resetTriggerState(state);
    expect(state.fired).toEqual({});
    expect(state.lastFiredAt).toEqual({});
    expect(fireDueTriggers(rules, ctx, state, 300).map((item) => item.id)).toEqual(['one', 'repeat']);
  });

  it('cooldown：冷却窗口内跳过；到期后可再次触发并刷新 lastFiredAt', () => {
    const state = createTriggerState();
    const ctx = buildTriggerContext({ event: 'touch', worldFree: true });
    const cool = rule({ id: 'cool', cooldownMs: 1000 });
    expect(fireDueTriggers([cool], ctx, state, 0).map((item) => item.id)).toEqual(['cool']);
    expect(evaluateTriggerRule(cool, ctx, state, 0)).toBe(false);
    expect(evaluateTriggerRule(cool, ctx, state, 999)).toBe(false);
    expect(fireDueTriggers([cool], ctx, state, 999)).toEqual([]);
    expect(evaluateTriggerRule(cool, ctx, state, 1000)).toBe(true);
    expect(fireDueTriggers([cool], ctx, state, 1000).map((item) => item.id)).toEqual(['cool']);
    expect(state.lastFiredAt['cool']).toBe(1000);
    // nowMs 省略时读 ctx.nowMs；两者都没有按 0 算。
    const timed = buildTriggerContext({ event: 'touch', worldFree: true, nowMs: 2000 });
    expect(evaluateTriggerRule(cool, timed, state)).toBe(true);
    expect(evaluateTriggerRule(cool, timed, state, 1500)).toBe(false);
    // cooldown 与 once 可叠加：once 永远只触发一次。
    const both = rule({ id: 'both', once: true, cooldownMs: 500 });
    const s2 = createTriggerState();
    expect(fireDueTriggers([both], ctx, s2, 0)).toHaveLength(1);
    expect(fireDueTriggers([both], ctx, s2, 10_000)).toEqual([]);
  });

  it('markTriggerFired 写状态；triggerActions 规范化单个/多个动作', () => {
    const state = createTriggerState();
    const single = rule({ id: 's', do: { type: 'notify', text: 'hello' } });
    markTriggerFired(single, state, 42);
    expect(state.lastFiredAt['s']).toBe(42);
    expect(state.fired['s']).toBeUndefined();
    const once = rule({ id: 'o', once: true, do: [{ type: 'notify', text: 'a' }, { type: 'teleport', point: 'p' }] });
    markTriggerFired(once, state, 43);
    expect(state.fired['o']).toBe(43);
    expect(triggerActions(single)).toEqual([{ type: 'notify', text: 'hello' }]);
    expect(triggerActions(once)).toEqual([
      { type: 'notify', text: 'a' },
      { type: 'teleport', point: 'p' },
    ]);
  });

  it('fireDueTriggers 按优先级执行每个动作并返回触发顺序', () => {
    const state = createTriggerState();
    const ctx = buildTriggerContext({ event: 'touch', worldFree: true });
    const rules = [
      rule({ id: 'low', priority: 1, do: { type: 'notify', text: 'low' } }),
      rule({
        id: 'high',
        priority: 8,
        once: true,
        do: [{ type: 'notify', text: 'high1' }, { type: 'set-state', key: 'k', value: 1 }],
      }),
    ];
    const calls: string[] = [];
    const fired = fireDueTriggers(rules, ctx, state, 5, (r, action) => {
      calls.push(`${r.id}:${action.type}`);
    });
    expect(fired.map((item) => item.id)).toEqual(['high', 'low']);
    expect(calls).toEqual(['high:notify', 'high:set-state', 'low:notify']);
  });

  it('TriggerEngine 封装状态：due / next / evaluate / fire / reset', () => {
    const engine = new TriggerEngine();
    const ctx = buildTriggerContext({ event: 'touch', worldFree: true });
    const rules = [
      rule({ id: 'a', priority: 3, once: true }),
      rule({ id: 'b', priority: 1 }),
    ];
    expect(engine.due(rules, ctx).map((item) => item.id)).toEqual(['a', 'b']);
    expect(engine.next(rules, ctx)?.id).toBe('a');
    expect(engine.evaluate(rules[0]!, ctx)).toBe(true);
    expect(engine.fire(rules, ctx, 10).map((item) => item.id)).toEqual(['a', 'b']);
    expect(engine.fire(rules, ctx, 20).map((item) => item.id)).toEqual(['b']);
    expect(engine.due(rules, ctx).map((item) => item.id)).toEqual(['b']);
    engine.reset();
    expect(engine.fire(rules, ctx, 30).map((item) => item.id)).toEqual(['a', 'b']);
    // 不安全上下文时 due/fire 都为空。
    const blocked = buildTriggerContext({ event: 'touch', worldFree: false });
    expect(engine.due(rules, blocked)).toEqual([]);
    expect(engine.fire(rules, blocked, 40)).toEqual([]);
  });
});
