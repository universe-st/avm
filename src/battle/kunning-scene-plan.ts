import type { BattlePhase, BattleSetup, BattleState } from './types';
import { createBattle, startNextTurn } from './core/battle';
import type { FirstBattleTalkLine } from '../story/ch01-first-battle';
import { speakerToneForLine } from '../story/dialogue';
import { KUNNING_SCRIPT, type KunningCue } from '../story/ch01-kunning';
import { planKunningSegment } from '../world/kunning-script-cues';

/**
 * 坤宁宫战斗场景的纯逻辑（2026-12-29）。
 *
 * 这里只放「什么时候播哪段战斗插话 / 撤退是否收尾」这类可单测的判定；
 * 场景负责把结果接到真实动画与转场上。台词真值仍是 `KUNNING_SCRIPT`，
 * 不在这里另抄一份文案。
 */

/** 5-B 触发阈值：蒋妃 HP 首次降到上限的 70%（120 × 0.7 = 84）。 */
export const KUNNING_BOSS_TALK_B_RATIO = 0.7;

/** 战斗内插话使用的三个剧本段。 */
export type KunningBattleTalkSegment = 'gateRetreat' | 'bossTalkA' | 'bossTalkB';

export interface KunningBossTalkInput {
  readonly phase: BattlePhase;
  readonly playerActions: number;
  /**
   * 玩家成功执行的攻击类行动次数（普攻/技能/攻击道具，`BattleState.playerAttackActions`）。
   * 5-A「别打别打！」只在首次真正出手攻击后触发；省略时回退 `playerActions` 兼容旧调用。
   */
  readonly playerAttackActions?: number;
  /**
   * 5-A 开始播放时的 `playerActions` 快照；用于保证 5-B 在 5-A 之后至少隔一次
   * 后续玩家行动再播，绝不 A→B 同一次行动一口气连播 10 句。省略按 0 处理。
   */
  readonly aPlayedAtPlayerActions?: number;
  /** 蒋妃当前 HP；已倒下为 0。 */
  readonly bossHp: number;
  /** 蒋妃最大 HP（正常为 120）。 */
  readonly bossMaxHp: number;
  readonly aPlayed: boolean;
  readonly bPlayed: boolean;
}

/** 5-B 的血量阈值（向下取整，120 → 84）。 */
export function kunningBossTalkBThreshold(maxHp: number): number {
  return Math.floor(Math.max(0, maxHp) * KUNNING_BOSS_TALK_B_RATIO);
}

/** 是否需要为坤宁宫 Boss 战插入下一段对话（5-A 先，5-B 后；各只播一次）。 */
export function nextKunningBossTalk(input: KunningBossTalkInput): 'bossTalkA' | 'bossTalkB' | null {
  if (input.phase === 'victory' || input.phase === 'defeat' || input.phase === 'retreat') {
    return null;
  }
  if (!input.aPlayed) {
    const attacks = input.playerAttackActions ?? input.playerActions;
    return attacks >= 1 ? 'bossTalkA' : null;
  }
  if (input.bPlayed) return null;
  // 同一击把 Boss 打倒也绝不补播 5-B（战斗已经胜利/结束）。
  if (input.bossHp <= 0) return null;
  // 5-A 刚播完的那次行动不能紧接着播 5-B：至少再经过一次玩家行动结算。
  if (input.playerActions < (input.aPlayedAtPlayerActions ?? 0) + 1) return null;
  return input.bossHp <= kunningBossTalkBThreshold(input.bossMaxHp) ? 'bossTalkB' : null;
}

/**
 * Boss 战开场即公开的 Boss 图鉴 id（立绘与名字已在开场卡/屏幕出现，不应因帝心所钟挡刀整场 `？？？`）。
 * 非 Boss 战（无 `bossRules`）返回空数组，普通遭遇仍保持「首次命中才解锁」口径。
 */
export function bossCodexIdsOnSight(setup: BattleSetup): string[] {
  const bossCodexId = setup.bossRules?.bossCodexId;
  if (!bossCodexId) return [];
  const out = new Set<string>();
  for (const enemy of setup.enemies) {
    const key = enemy.codexId ?? enemy.id;
    if (key === bossCodexId) out.add(key);
  }
  return [...out];
}

/** 突围战撤退对白只播一次（`phase='retreat'` 是终态，之后不再接受行动）。 */
export function shouldPlayGateRetreat(phase: BattlePhase, started: boolean): boolean {
  return phase === 'retreat' && !started;
}

/**
 * 坤宁宫 Boss 战 `phase=mid` 舞台预览的中局状态。
 *
 * 通用 `buildPreviewState(setup,'mid')` 会把玩家挪到 `right` 摆「背袭」画面，
 * 但坤宁宫 Boss 的蒋妃本身就站在 `right`（`createBattle` 会报「点位 right 已被占用」）。
 * 这里不挪位：真实 `createBattle` + `startNextTurn` 推进一步，队伍留在 `left`，
 * 既保住蒋妃与随从的既定站位，也仍是真 reducer 算出来的状态。
 */
export function buildKunningBossMidPreview(setup: BattleSetup, seed = 1): BattleState {
  const opening = createBattle(setup, seed);
  return startNextTurn(opening, setup).state;
}

export interface KunningBattleTalkPlan {
  readonly lines: FirstBattleTalkLine[];
  /** 第 i 句对白开始前要播的 cue（来自剧本 beats，与过滤后的对白行对齐）。 */
  readonly cuesBeforeLine: readonly (readonly KunningCue[])[];
  /** 最后一句对白之后、段收尾前要播的 cue。 */
  readonly trailingCues: readonly KunningCue[];
}

/**
 * `KUNNING_SCRIPT` 指定战斗插话段的完整计划：台词 + 逐行前置 cue + 段末 cue。
 * cue 摊平复用公共 `planKunningSegment`（`src/world/kunning-script-cues.ts`），不另抄 cue 顺序。
 */
export function kunningBattleTalkPlan(segment: KunningBattleTalkSegment): KunningBattleTalkPlan {
  const script = KUNNING_SCRIPT[segment];
  const plan = planKunningSegment(script);
  const lines: FirstBattleTalkLine[] = [];
  const originalIndices: number[] = [];
  script.lines.forEach((line, index) => {
    if (line.systemNote === true) return;
    const speaker = line.speaker?.trim() ?? '';
    if (speaker === '' || speaker === '旁白') return;
    originalIndices.push(index);
    lines.push({
      speaker,
      text: line.text,
      tone: speakerToneForLine(line),
      ...(line.portraitEmotion === undefined ? {} : { portraitEmotion: line.portraitEmotion }),
    });
  });
  return {
    lines,
    cuesBeforeLine: originalIndices.map((index) => plan.cuesBeforeLine[index] ?? []),
    trailingCues: plan.trailingCues,
  };
}

/**
 * `KUNNING_SCRIPT` 的 `DialogueLine[]` → 战斗底部对话面板行。
 *
 * 只要角色对白/内心，过滤系统提示与旁白；语义色沿用剧本说话人（周全 / 小白 / 蒋妃 等）。
 * 文本与顺序委托 `kunningBattleTalkPlan(segment).lines`，保证两份接口永不漂移。
 */
export function kunningBattleTalkLines(
  segment: KunningBattleTalkSegment,
): FirstBattleTalkLine[] {
  return kunningBattleTalkPlan(segment).lines;
}
