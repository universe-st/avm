import { describe, expect, it } from 'vitest';
import {
  evaluateCondition,
  matchesStageCondition,
  resolveGuidePlan,
  resolveGuideStage,
  type GuideStageDef,
} from '../src/explore/guide-plan';
import type { ConditionExpr } from '../src/explore/types';

const ctx = {
  flags: { ready: true, count: 0 },
  ready: true,
  mode: 'stealth',
  empty: '',
  n: 3,
  computed: {
    double: (c: { n: number }) => c.n * 2,
    label: 'ok',
    broken: () => {
      throw new Error('boom');
    },
  },
};

describe('ConditionExpr 求值器', () => {
  it('field eq/ne/in/truthy 支持直接键与嵌套路径', () => {
    expect(evaluateCondition({ field: 'ready', eq: true }, ctx)).toBe(true);
    expect(evaluateCondition({ field: 'flags.ready', eq: true }, ctx)).toBe(true);
    expect(evaluateCondition({ field: 'ready', ne: false }, ctx)).toBe(true);
    expect(evaluateCondition({ field: 'mode', in: ['stealth', 'fight'] }, ctx)).toBe(true);
    expect(evaluateCondition({ field: 'mode', in: ['fight'] }, ctx)).toBe(false);
    expect(evaluateCondition({ field: 'empty', truthy: false }, ctx)).toBe(true);
    expect(evaluateCondition({ field: 'flags.count', truthy: true }, ctx)).toBe(false);
  });

  it('computed 值比较与 all/any/not 组合', () => {
    expect(evaluateCondition({ computed: 'double', eq: 6 }, ctx)).toBe(true);
    expect(evaluateCondition({ computed: 'label', eq: 'ok' }, ctx)).toBe(true);
    const expr: ConditionExpr = {
      all: [
        { any: [{ field: 'mode', ne: 'stealth' }, { computed: 'double', eq: 6 }] },
        { not: { field: 'ready', eq: false } },
      ],
    };
    expect(evaluateCondition(expr, ctx)).toBe(true);
    expect(evaluateCondition({ all: [] }, ctx)).toBe(true);
    expect(evaluateCondition({ any: [] }, ctx)).toBe(false);
  });

  it('未知字段/缺字段/缺失或抛错的 computed 安全处理，不抛错', () => {
    expect(evaluateCondition({ field: 'missing', eq: true }, ctx)).toBe(false);
    expect(evaluateCondition({ field: 'missing', ne: true }, ctx)).toBe(true);
    expect(evaluateCondition({ field: 'missing', truthy: true }, ctx)).toBe(false);
    expect(evaluateCondition({ field: 'missing', truthy: false }, ctx)).toBe(true);
    expect(evaluateCondition({ computed: 'missing', eq: true }, ctx)).toBe(false);
    expect(evaluateCondition({ computed: 'broken', eq: true }, ctx)).toBe(false);
    expect(evaluateCondition({ field: 'missing', in: [1] }, ctx)).toBe(false);
    expect(evaluateCondition({} as unknown as ConditionExpr, ctx)).toBe(false);
    expect(evaluateCondition({ field: 'ready' }, ctx)).toBe(false);
    expect(evaluateCondition({ field: 'ready', eq: true }, null)).toBe(false);
    expect(evaluateCondition({ field: 'a.b.c', eq: 1 }, {})).toBe(false);
  });
});

describe('resolveGuidePlan 阶段解析', () => {
  type Key = 'first' | 'second' | 'fallback';
  interface Ctx {
    readonly flag: boolean;
    readonly point?: readonly [number, number];
  }
  const stages: readonly GuideStageDef<Ctx, Key>[] = [
    {
      id: 'first',
      when: { all: [{ field: 'flag', eq: true }, { field: 'point', truthy: true }] },
      objective: '第一目标',
      questId: 'q.first',
      questTitle: '第一任务',
      targetPoint: (c) => c.point ?? [0, 0],
      targetLabel: '甲',
    },
    {
      id: 'second',
      when: { field: 'flag', eq: false },
      objective: '第二目标',
      questId: 'q.second',
      questTitle: '第二任务',
      targetPoint: [4, 5],
      targetLabel: '乙',
    },
  ];

  it('按顺序返回第一条命中的阶段，目标点支持固定坐标与上下文函数', () => {
    expect(resolveGuidePlan(stages, { flag: true, point: [7, 8] })).toEqual({
      key: 'first',
      objective: '第一目标',
      questId: 'q.first',
      questTitle: '第一任务',
      targetPoint: [7, 8],
      targetLabel: '甲',
    });
    expect(resolveGuidePlan(stages, { flag: false })).toEqual({
      key: 'second',
      objective: '第二目标',
      questId: 'q.second',
      questTitle: '第二任务',
      targetPoint: [4, 5],
      targetLabel: '乙',
    });
    // 坐标返回副本，不与阶段数据共享引用。
    const resolved = resolvedSecondStage();
    expect(resolved.targetPoint).toEqual([4, 5]);
    expect(resolved.targetPoint).not.toBe(stages[1]!.targetPoint);
  });

  it('都不命中返回 null；matchesStageCondition 与 evaluateCondition 同源', () => {
    expect(resolveGuidePlan(stages, { flag: true })).toBeNull();
    expect(matchesStageCondition(stages[0]!, { flag: true, point: [1, 2] })).toBe(true);
    expect(matchesStageCondition(stages[0]!, { flag: true })).toBe(false);
    expect(resolveGuideStage(stages[1]!, { flag: false }).key).toBe('second');
  });

  it('表尾 always-true 兜底阶段保证永远有阶段', () => {
  const withFallback: readonly GuideStageDef<Ctx, Key>[] = [
      ...stages,
      {
        id: 'fallback',
        when: { all: [] },
        objective: '兜底目标',
        questId: 'q.fallback',
        questTitle: '兜底任务',
        targetPoint: [0, 0],
        targetLabel: '兜底',
      },
    ];
    expect(resolveGuidePlan(withFallback, { flag: true })?.key).toBe('fallback');
  });
});

function resolvedSecondStage() {
  const stage: GuideStageDef<{ readonly flag: boolean }, 'second'> = {
    id: 'second',
    when: { field: 'flag', eq: true },
    objective: '第二目标',
    questId: 'q.second',
    questTitle: '第二任务',
    targetPoint: [4, 5],
    targetLabel: '乙',
  };
  return resolveGuideStage(stage, { flag: true });
}
