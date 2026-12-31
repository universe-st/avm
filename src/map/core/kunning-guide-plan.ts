import { KUNNING_GUIDE_OBJECTIVES } from '../../story/kunning-text';
import { KUNNING_POINTS } from '../rooms/ch01-kunning';
import {
  resolveGuidePlan,
  resolveGuideStage,
  type GuideStageDef,
  type ResolvedGuideStage,
} from '../../explore/guide-plan';

/**
 * 坤宁宫 HUD 目标、任务列表与追踪箭头的**唯一真值**（纯函数、无 Phaser、不碰存档）。
 *
 * 结构：通用的 `GuideStageDef[]` 声明式阶段表 `KUNNING_GUIDE_STAGES` + `resolveGuidePlan`；
 * 数组顺序即优先级（从高到低）。推进只认「玩家知道了什么」（知识驱动，任意顺序可走通）：
 * 1. `completed` → `completed`（自由探索，指向返回慈宁宫，可选）
 * 2. `jiangfeiForm` → `pass-yangxin-as-jiangfei`（以蒋妃的样子去养心殿偏门）
 * 3. `bossDefeated`（未变身）→ `transform-pending`（接过蒋妃样貌的过渡句）
 * 4. `edictClue && aligned` → `face-boss`（四狮引水已成，去正殿内门）
 * 5. `edictClue` → `solve-lions`（回前庭莲池看四尊石狮）
 * 6. `eavesdropSeen && !edictClue` → `to-edict-pile`（去东边墙外看看那些废纸）
 * 7. `barrierSeen && !edictClue && !eavesdropSeen` → `find-clue`（**无追踪箭头**，只给文字）
 * 8. `(breakoutSeen || gateInterrogated)` → `to-inner-gate`（去找坤宁宫的蒋妃娘娘）
 * 9. `disguised` → `go-yangxin-disguised`（趁行头未散，前往养心殿偏门）
 * 10. `gateWarned` → `borrow-disguise`（弄一身太监行头，好混进偏门；箭头只指巷口，不点具体太监）
 * 11. 兜底（初入坤宁宫）→ `go-yangxin`（去东北边的养心殿偏门看看）
 */

export interface KunningGuideInputState {
  readonly eavesdropSeen: boolean;
  readonly edictClue: boolean;
  readonly aligned: boolean;
  readonly bossDefeated: boolean;
  readonly jiangfeiForm: boolean;
  readonly completed: boolean;
  readonly breakoutSeen?: boolean;
  readonly barrierSeen: boolean;
  readonly gateInterrogated: boolean;
  /** 1-B 门岗拦下（已看过守卫盘问）之后置真：引导从「去偏门看看」切到「弄一身行头」。 */
  readonly gateWarned?: boolean;
}

export type KunningGuideKey =
  | 'completed'
  | 'pass-yangxin-as-jiangfei'
  | 'transform-pending'
  | 'face-boss'
  | 'solve-lions'
  | 'to-edict-pile'
  | 'find-clue'
  | 'to-inner-gate'
  | 'go-yangxin-disguised'
  | 'borrow-disguise'
  | 'go-yangxin';

export interface KunningGuidePlan extends ResolvedGuideStage<KunningGuideKey> {
  readonly key: KunningGuideKey;
  /** HUD 顶部目标 + 任务 detail 共用同一句。 */
  readonly objective: string;
  /** 稳定 id，同一阶段内不变。 */
  readonly questId: string;
  /** 任务面板标题。 */
  readonly questTitle: string;
  /** 目标格坐标（场景用 `tileCenter(room, x, y)` 转像素画箭头）。 */
  readonly targetPoint: readonly [number, number];
  /** 任务目标地点名。 */
  readonly targetLabel: string;
  /** 为真时 HUD 与任务面板不画追踪箭头（`find-clue`：找线索阶段只给文字）。 */
  readonly noArrow?: boolean;
}

/**
 * 判断「宫内剧情是否已经对主角开放」所需的最小状态面（结构性接口，不依赖 `KunningState`，避免循环依赖）。
 */
export interface KunningInteriorKnowledge {
  /** 1-B 门岗拦下：只说明「硬闯不行」，还没听到放行规则，**不解锁**。 */
  readonly gateWarned?: boolean;
  /** 带废谕被拒：还没听到完整规则，**不解锁**。 */
  readonly edictRejectedSeen?: boolean;
  readonly gateInterrogated?: boolean;
  readonly breakoutSeen?: boolean;
  readonly barrierSeen?: boolean;
  readonly eavesdropSeen?: boolean;
  readonly edictClue?: boolean;
  readonly lionIntroSeen?: boolean;
  readonly fountainSolvedSeen?: boolean;
  readonly bossDefeated?: boolean;
  readonly jiangfeiForm?: boolean;
  readonly completed?: boolean;
}

/**
 * 宫内剧情是否已解锁（纯函数、不加存档字段）。
 *
 * 开场是「门禁先行」：周全在偏门门岗被拦（1-B）→ 借行头盘问（1-C，守卫第一次说出「只放肯、麦二位御厨和坤宁宫蒋妃娘娘，旁人凭手谕」）
 * → 突围撤退 → 回想（2-A）之后，才有动机与知识去查坤宁宫。因此新档只在
 * `gateInterrogated`（1-C 收尾守卫说过规则）或 `breakoutSeen`（2-A 撤退回想结束）之后解锁；
 * 0.1.137 及更早已经在宫内取得任何剧情进度的旧档，按同样的状态位一律视为已解锁（不倒退、不迁移）。
 */
export function kunningInteriorUnlocked(state: KunningInteriorKnowledge): boolean {
  return (
    state.gateInterrogated === true ||
    state.breakoutSeen === true ||
    state.barrierSeen === true ||
    state.eavesdropSeen === true ||
    state.edictClue === true ||
    state.lionIntroSeen === true ||
    state.fountainSolvedSeen === true ||
    state.bossDefeated === true ||
    state.jiangfeiForm === true ||
    state.completed === true
  );
}

/**
 * `borrow-disguise` 的目标参考格：偏门外长夹道 `[56,26]`（巷口，不指向任何一个巡逻太监）。
 * 位于养心殿偏门 `[56,20]` 南侧巷道内、地图东北象限。
 */
export const KUNNING_GUIDE_DEFAULT_DISGUISE_TILE: readonly [number, number] = [
  KUNNING_POINTS.yangxinGate[0],
  KUNNING_POINTS.yangxinGate[1] + 6,
];

/** `kunningGuidePlan` 解析用的上下文：状态字段 + 场景传入的实时输入。 */
export interface KunningGuideContext extends KunningGuideInputState {
  readonly disguised: boolean;
  readonly disguiseTile: readonly [number, number];
  readonly bossDefeatedResumeTile?: readonly [number, number];
}

const G = KUNNING_GUIDE_OBJECTIVES;

/**
 * 坤宁宫阶段声明表（唯一真值；数组顺序即优先级，先命中先返回）。
 * 最后一条 `go-yangxin` 的 `when` 恒真，作为兜底阶段。
 */
export const KUNNING_GUIDE_STAGES: readonly GuideStageDef<KunningGuideContext, KunningGuideKey>[] = [
  {
    id: 'completed',
    when: { field: 'completed', eq: true },
    objective: G.completed,
    questId: 'q.kunning.free-roam',
    questTitle: '坤宁宫 · 自由探索',
    targetPoint: KUNNING_POINTS.ciningReturn,
    targetLabel: '返回慈宁宫（可选）',
  },
  {
    id: 'pass-yangxin-as-jiangfei',
    when: { field: 'jiangfeiForm', eq: true },
    objective: G.passYangxin,
    questId: 'q.kunning.gate',
    questTitle: '坤宁宫 · 出宫',
    targetPoint: KUNNING_POINTS.yangxinGate,
    targetLabel: '养心殿偏门',
  },
  {
    id: 'transform-pending',
    when: { field: 'bossDefeated', eq: true },
    objective: G.transformPending,
    questId: 'q.kunning.form',
    questTitle: '坤宁宫 · 蒋妃化身',
    targetPoint: (ctx) => ctx.bossDefeatedResumeTile ?? [32, 50],
    targetLabel: '前庭御桥',
  },
  {
    id: 'face-boss',
    when: {
      all: [
        { field: 'edictClue', eq: true },
        { field: 'aligned', eq: true },
      ],
    },
    objective: G.faceBoss,
    questId: 'q.kunning.boss',
    questTitle: '坤宁宫 · 见蒋妃',
    targetPoint: KUNNING_POINTS.innerGate,
    targetLabel: '正殿内门',
  },
  {
    id: 'solve-lions',
    when: { field: 'edictClue', eq: true },
    objective: G.solveLions,
    questId: 'q.kunning.fountain',
    questTitle: '坤宁宫 · 引泉',
    targetPoint: KUNNING_POINTS.frontPoolCenter,
    targetLabel: '前庭莲池',
  },
  {
    id: 'to-edict-pile',
    when: { field: 'eavesdropSeen', eq: true },
    objective: G.toEdictPile,
    questId: 'q.kunning.edict',
    questTitle: '坤宁宫 · 找线索',
    targetPoint: KUNNING_POINTS.wastePile,
    targetLabel: '东墙外废纸堆',
  },
  {
    id: 'find-clue',
    when: { field: 'barrierSeen', eq: true },
    objective: G.findClue,
    questId: 'q.kunning.clue',
    questTitle: '坤宁宫 · 找线索',
    targetPoint: KUNNING_POINTS.frontPoolCenter,
    targetLabel: '宫苑',
  },
  {
    id: 'to-inner-gate',
    when: {
      any: [
        { field: 'breakoutSeen', eq: true },
        { field: 'gateInterrogated', eq: true },
      ],
    },
    objective: G.toInnerGate,
    questId: 'q.kunning.inner-gate',
    questTitle: '坤宁宫 · 见蒋妃',
    targetPoint: KUNNING_POINTS.innerGate,
    targetLabel: '正殿内门',
  },
  {
    id: 'go-yangxin-disguised',
    when: { field: 'disguised', eq: true },
    objective: G.goYangxinDisguised,
    questId: 'q.kunning.disguised-gate',
    questTitle: '坤宁宫 · 混入偏门',
    targetPoint: KUNNING_POINTS.yangxinGate,
    targetLabel: '养心殿偏门',
  },
  {
    id: 'borrow-disguise',
    when: { field: 'gateWarned', eq: true },
    objective: G.borrowDisguise,
    questId: 'q.kunning.borrow',
    questTitle: '坤宁宫 · 混入偏门',
    targetPoint: (ctx) => ctx.disguiseTile,
    targetLabel: '偏门外巷',
  },
  {
    id: 'go-yangxin',
    when: { all: [] },
    objective: G.goYangxin,
    questId: 'q.kunning.yangxin',
    questTitle: '坤宁宫 · 养心殿偏门',
    targetPoint: KUNNING_POINTS.yangxinGate,
    targetLabel: '养心殿偏门',
  },
];

/**
 * 计算当前唯一引导计划（HUD 黄字、任务列表 active 行、追踪箭头目标格共用）。
 */
export function kunningGuidePlan(input: {
  readonly state: KunningGuideInputState;
  readonly disguised: boolean;
  readonly disguiseTile?: readonly [number, number];
  readonly bossDefeatedResumeTile?: readonly [number, number];
}): KunningGuidePlan {
  const ctx: KunningGuideContext = {
    ...input.state,
    disguised: input.disguised,
    disguiseTile: input.disguiseTile ?? KUNNING_GUIDE_DEFAULT_DISGUISE_TILE,
    bossDefeatedResumeTile: input.bossDefeatedResumeTile,
  };
  const resolved = resolveGuidePlan(KUNNING_GUIDE_STAGES, ctx);
  const plan =
    resolved ??
    resolveGuideStage(
      KUNNING_GUIDE_STAGES[KUNNING_GUIDE_STAGES.length - 1]!,
      ctx,
    );
  return plan.key === 'find-clue' ? { ...plan, noArrow: true } : plan;
}

/**
 * 文案方向词与目标格几何的一致性护栏（纯函数，供单测与调试自检）：
 * 文字写「东北 / 东边墙外 / 前庭 / 正殿内门」时，`targetPoint` 必须落在对应地理方位，
 * 杜绝「文字东北、箭头指西」。
 */
export function isKunningGuideDirectionConsistent(plan: KunningGuidePlan): boolean {
  const [x, y] = plan.targetPoint;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;

  const innerX = KUNNING_POINTS.innerGate[0];
  const poolX = KUNNING_POINTS.frontPoolCenter[0];
  const poolY = KUNNING_POINTS.frontPoolCenter[1];
  const gateX = KUNNING_POINTS.yangxinGate[0];
  const gateY = KUNNING_POINTS.yangxinGate[1];

  switch (plan.key) {
    case 'go-yangxin':
      // 文案含「东北」：目标必须是养心殿偏门（东北象限）。
      return (
        plan.objective.includes('东北') && x === gateX && y === gateY && x > innerX && y < poolY
      );
    case 'borrow-disguise':
      // 目标只在巷口参考格（东北象限），绝不会点在某些巡逻太监身上。
      return x > innerX && y < poolY && x === KUNNING_GUIDE_DEFAULT_DISGUISE_TILE[0]
        && y === KUNNING_GUIDE_DEFAULT_DISGUISE_TILE[1];
    case 'go-yangxin-disguised':
    case 'pass-yangxin-as-jiangfei':
      // 目标必须是养心殿偏门（东北象限）。
      return x === gateX && y === gateY && x > innerX && y < poolY;
    case 'find-clue':
      // 找线索阶段不画追踪箭头，只给文字。
      return plan.noArrow === true;
    case 'to-edict-pile':
      // 文案含「东边墙外」：目标必须在正殿中轴以东，且就是废谕堆站位。
      return (
        plan.objective.includes('东') &&
        x > innerX &&
        x === KUNNING_POINTS.wastePile[0] &&
        y === KUNNING_POINTS.wastePile[1]
      );
    case 'solve-lions':
      // 文案含「前庭」：目标必须是前庭莲池中心（poolCore 区内）。
      return (
        plan.objective.includes('前庭') &&
        x === KUNNING_POINTS.frontPoolCenter[0] &&
        y === poolY &&
        x >= 25 &&
        x <= 39 &&
        y >= 34 &&
        y <= 54
      );
    case 'face-boss':
    case 'to-inner-gate':
      // 目标必须是正殿内门交互点（中轴上、莲池以北）。
      return x === KUNNING_POINTS.innerGate[0] && y === KUNNING_POINTS.innerGate[1] && y < poolY;
    case 'transform-pending':
      // 过渡句不含方位词；落点需在前庭中轴附近（默认 [32,50]，可由场景指定续播落点）。
      return Math.abs(x - poolX) <= 4 && y >= poolY - 4 && y <= 60;
    case 'completed':
      // 指向慈宁宫返回口（南端，非 Boss / 偏门）。
      return (
        x === KUNNING_POINTS.ciningReturn[0] &&
        y === KUNNING_POINTS.ciningReturn[1] &&
        y > poolY
      );
    default:
      return false;
  }
}
