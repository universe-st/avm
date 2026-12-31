/**
 * 坤宁宫地图数据包 · 引导阶段表（GuideDef）。
 *
 * 直接由唯一真值 `src/map/core/kunning-guide-plan.ts` 的 `KUNNING_GUIDE_STAGES` 转换：
 * - 条件里的派生字段 `aligned` → 声明式 `computed: 'lionsAligned'`（与 `areKunningLionsAligned` 同义）；
 * - `targetPoint`（格坐标或函数）按阶段 id 映射到本包 `points` 的命名点位
 *   （`borrow-disguise` → `yangxinDisguise` = KUNNING_GUIDE_DEFAULT_DISGUISE_TILE `[56,26]`；
 *   `transform-pending` → `bossDefeatRespawn` `[32,50]`）；
 * - 其余 objective / questId / questTitle / targetLabel 原样保留。
 */
import type { ConditionExpr, GuideDef, StageDef } from '../../explore/types';
import {
  KUNNING_GUIDE_STAGES,
  type KunningGuideKey,
} from '../../map/core/kunning-guide-plan';
import { KUNNING_OBJECTIVES } from '../../story/kunning-text';

/** 阶段 id → 命名点位（全部在 `KUNNING_POINTS` / 默认伪装格里有真值）。 */
export const KUNNING_GUIDE_TARGET_POINTS: Readonly<Record<KunningGuideKey, string>> = {
  completed: 'ciningReturn',
  'pass-yangxin-as-jiangfei': 'yangxinGate',
  'transform-pending': 'bossDefeatRespawn',
  'face-boss': 'innerGate',
  'solve-lions': 'frontPoolCenter',
  'to-edict-pile': 'wastePile',
  'find-clue': 'frontPoolCenter',
  'to-inner-gate': 'innerGate',
  'go-yangxin-disguised': 'yangxinGate',
  'borrow-disguise': 'yangxinDisguise',
  'go-yangxin': 'yangxinGate',
};

function convertCondition(expr: ConditionExpr): ConditionExpr {
  if ('all' in expr) {
    // 最后一阶段 go-yangxin 的 `{ all: [] }` 语义是「兜底、总可匹配」；
    // 校验器不允许空 all，这里落成等价语义「尚未完成」（completed 阶段在前，已匹配即不落到这里）。
    if (expr.all.length === 0) return { field: 'completed', eq: false };
    return { all: expr.all.map(convertCondition) };
  }
  if ('any' in expr) return { any: expr.any.map(convertCondition) };
  if ('not' in expr) return { not: convertCondition(expr.not) };
  if ('computed' in expr) return expr;
  const { field, eq, ne, in: inList, truthy } = expr;
  const subject = field === 'aligned' ? { computed: 'lionsAligned' } : { field };
  return {
    ...subject,
    ...(eq !== undefined ? { eq } : {}),
    ...(ne !== undefined ? { ne } : {}),
    ...(inList !== undefined ? { in: inList } : {}),
    ...(truthy !== undefined ? { truthy } : {}),
  } as ConditionExpr;
}

export const KUNNING_GUIDE: GuideDef = {
  stages: KUNNING_GUIDE_STAGES.map((stage): StageDef => {
    const point = KUNNING_GUIDE_TARGET_POINTS[stage.id];
    return {
      id: stage.id,
      when: convertCondition(stage.when as ConditionExpr),
      objective: stage.objective,
      questId: stage.questId,
      questTitle: stage.questTitle,
      target: { point },
      targetLabel: stage.targetLabel,
    };
  }),
  fallbackObjective: KUNNING_OBJECTIVES.findClue,
  completed: { field: 'completed', eq: true },
};
