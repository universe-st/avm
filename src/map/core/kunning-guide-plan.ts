import { KUNNING_OBJECTIVES } from '../../story/kunning-text';
import { KUNNING_POINTS } from '../rooms/ch01-kunning';

/**
 * 坤宁宫 HUD 目标、任务列表与追踪箭头的**唯一真值**（纯函数、无 Phaser、不碰存档）。
 *
 * 解决三类实机 bug：
 * 1. 「顶部黄字写去东北偏门，蓝箭头却指西墙」——`objective` 与 `targetPoint` 在同一分支产出；
 * 2. 「走完突围战后目标还停在去偏门」——`(breakoutSeen || gateInterrogated)` 分支排在
 *    Act 1 借行头 / 伪装去偏门之前；
 * 3. 「老存档已偷听玩家被新门控卡回第一幕」——`eavesdropSeen` / `edictClue` 等中后期里程碑
 *    按从高到低优先级先判，绝不掉回 `borrow-disguise`。
 *
 * 阶段优先级（从高到低，顺序即唯一规则）：
 * 1. `completed` → `completed`（自由探索，指向返回慈宁宫，可选）
 * 2. `jiangfeiForm` → `pass-yangxin-as-jiangfei`（以蒋妃身份前往东北养心殿偏门）
 * 3. `bossDefeated`（未变身）→ `transform-pending`（接过蒋妃样貌的过渡句）
 * 4. `edictClue && aligned` → `face-boss`（四狮引水已成，去正殿内门迎战蒋妃）
 * 5. `edictClue && !aligned` → `solve-lions`（回前庭莲池按朱线箭头转四狮）
 * 6. `eavesdropSeen && !edictClue` → `to-edict-pile`（去东宫墙外巷废谕堆翻手谕）
 * 7. `barrierSeen && !eavesdropSeen` → `to-eavesdrop`（去西墙拐角偷听）
 * 8. `(breakoutSeen || gateInterrogated) && !barrierSeen` → `to-inner-gate`（去正殿内门看看）
 * 9. 初始 Act 1（未突围、未撞心防）：`!disguised` → `borrow-disguise`；`disguised` → `go-yangxin-disguised`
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
}

export type KunningGuideKey =
  | 'borrow-disguise'
  | 'go-yangxin-disguised'
  | 'to-inner-gate'
  | 'to-eavesdrop'
  | 'to-edict-pile'
  | 'solve-lions'
  | 'face-boss'
  | 'transform-pending'
  | 'pass-yangxin-as-jiangfei'
  | 'completed';

export interface KunningGuidePlan {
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
}

/**
 * `kunningAutoObjective` 未显式传 `disguiseTile` 时的参考格：偏门外长夹道 `[56,26]`，
 * 位于养心殿偏门 `[56,20]` 南侧巷道内、地图东北象限。
 */
export const KUNNING_GUIDE_DEFAULT_DISGUISE_TILE: readonly [number, number] = [
  KUNNING_POINTS.yangxinGate[0],
  KUNNING_POINTS.yangxinGate[1] + 6,
];

function tilePoint(point: readonly [number, number]): [number, number] {
  return [point[0], point[1]];
}

/**
 * 计算当前唯一引导计划（HUD 黄字、任务列表 active 行、追踪箭头目标格共用）。
 */
export function kunningGuidePlan(input: {
  readonly state: KunningGuideInputState;
  readonly disguised: boolean;
  readonly disguiseTile: readonly [number, number];
  readonly bossDefeatedResumeTile?: readonly [number, number];
}): KunningGuidePlan {
  const s = input.state;

  if (s.completed === true) {
    return {
      key: 'completed',
      objective: KUNNING_OBJECTIVES.done,
      questId: 'q.kunning.free-roam',
      questTitle: '坤宁宫 · 自由探索',
      targetPoint: tilePoint(KUNNING_POINTS.ciningReturn),
      targetLabel: '返回慈宁宫（可选）',
    };
  }

  if (s.jiangfeiForm === true) {
    return {
      key: 'pass-yangxin-as-jiangfei',
      objective: KUNNING_OBJECTIVES.gate,
      questId: 'q.kunning.gate',
      questTitle: '坤宁宫 · 蒋妃通行',
      targetPoint: tilePoint(KUNNING_POINTS.yangxinGate),
      targetLabel: '养心殿偏门',
    };
  }

  if (s.bossDefeated === true) {
    return {
      key: 'transform-pending',
      objective: KUNNING_OBJECTIVES.form,
      questId: 'q.kunning.form',
      questTitle: '坤宁宫 · 蒋妃化身',
      targetPoint:
        input.bossDefeatedResumeTile !== undefined
          ? tilePoint(input.bossDefeatedResumeTile)
          : [32, 50],
      targetLabel: '前庭御桥',
    };
  }

  const aligned = s.aligned === true;
  if (s.edictClue === true && aligned) {
    return {
      key: 'face-boss',
      objective: '四狮引水已成，前往正殿内门迎战蒋妃',
      questId: 'q.kunning.boss',
      questTitle: '坤宁宫 · 迎战蒋妃',
      targetPoint: tilePoint(KUNNING_POINTS.innerGate),
      targetLabel: '正殿内门',
    };
  }

  if (s.edictClue === true) {
    return {
      key: 'solve-lions',
      objective: KUNNING_OBJECTIVES.fountain,
      questId: 'q.kunning.fountain',
      questTitle: '坤宁宫 · 四狮引水',
      targetPoint: tilePoint(KUNNING_POINTS.frontPoolCenter),
      targetLabel: '前庭莲池',
    };
  }

  if (s.eavesdropSeen === true) {
    return {
      key: 'to-edict-pile',
      objective: KUNNING_OBJECTIVES.edict,
      questId: 'q.kunning.edict',
      questTitle: '坤宁宫 · 翻看手谕',
      targetPoint: tilePoint(KUNNING_POINTS.wastePile),
      targetLabel: '废谕堆',
    };
  }

  if (s.barrierSeen === true) {
    return {
      key: 'to-eavesdrop',
      objective: '去西墙拐角偷听太监的动静，寻找开门的线索',
      questId: 'q.kunning.eavesdrop',
      questTitle: '坤宁宫 · 西墙偷听',
      targetPoint: tilePoint(KUNNING_POINTS.eavesdrop),
      targetLabel: '西墙拐角',
    };
  }

  if (s.breakoutSeen === true || s.gateInterrogated === true) {
    return {
      key: 'to-inner-gate',
      objective: '去坤宁宫正殿内门看看（寻找蒋妃的踪迹）',
      questId: 'q.kunning.inner-gate',
      questTitle: '坤宁宫 · 正殿内门',
      targetPoint: tilePoint(KUNNING_POINTS.innerGate),
      targetLabel: '正殿内门',
    };
  }

  if (input.disguised === true) {
    return {
      key: 'go-yangxin-disguised',
      objective: '趁太监行头未散（10 秒），前往东北方向的养心殿偏门',
      questId: 'q.kunning.disguised-gate',
      questTitle: '坤宁宫 · 潜入偏门',
      targetPoint: tilePoint(KUNNING_POINTS.yangxinGate),
      targetLabel: '养心殿偏门',
    };
  }

  return {
    key: 'borrow-disguise',
    objective: '前往东北养心殿偏门外的巷道，从背后偷袭落单太监借行头',
    questId: 'q.kunning.borrow',
    questTitle: '坤宁宫 · 借行头',
    targetPoint: tilePoint(input.disguiseTile),
    targetLabel: '偏门外太监',
  };
}

/**
 * 文案方向词与目标格几何的一致性护栏（纯函数，供单测与调试自检）：
 * 文字写「东北 / 西墙 / 东宫墙 / 前庭 / 正殿内门」时，`targetPoint` 必须落在对应地理方位，
 * 杜绝「文字东北、箭头指西」。
 *
 * 注意 `borrow-disguise` 的 `targetPoint` 取自调用方传入的 `disguiseTile`：若调用方误传
 * 非东北方位的坐标，本函数会返回 `false` 暴露调用方传参错误。
 */
export function isKunningGuideDirectionConsistent(plan: KunningGuidePlan): boolean {
  const [x, y] = plan.targetPoint;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;

  const innerX = KUNNING_POINTS.innerGate[0];
  const poolX = KUNNING_POINTS.frontPoolCenter[0];
  const poolY = KUNNING_POINTS.frontPoolCenter[1];

  switch (plan.key) {
    case 'borrow-disguise':
    case 'go-yangxin-disguised':
    case 'pass-yangxin-as-jiangfei':
      // 文案含「东北」：目标必须在中央御路以东、前庭莲池以北的东北象限。
      return plan.objective.includes('东北') && x > innerX && y < poolY;
    case 'to-eavesdrop':
      // 文案含「西墙」：目标必须在正殿中轴以西，且就是西墙偷听点。
      return (
        plan.objective.includes('西') &&
        x < innerX &&
        x === KUNNING_POINTS.eavesdrop[0] &&
        y === KUNNING_POINTS.eavesdrop[1]
      );
    case 'to-edict-pile':
      // 文案含「东宫墙」：目标必须在正殿中轴以东，且就是废谕堆站位。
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
      // 文案含「正殿内门」：目标必须是正殿内门交互点（中轴上、莲池以北）。
      return (
        plan.objective.includes('正殿内门') &&
        x === KUNNING_POINTS.innerGate[0] &&
        y === KUNNING_POINTS.innerGate[1] &&
        y < poolY
      );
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
