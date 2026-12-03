/**
 * 战后醒来 CG 的**停帧门**状态机（纯逻辑，无 Phaser）。
 *
 * 2026-12-03 用户要求（邮件「avm-问题修复」）：
 * 「这句台词前面还有个CG画面，停留很短暂。把那张画面镜像。并且直到用户点击才继续。」
 *
 * 旧实现是「首句打完 → 立刻 `startWakePerformance()`」，而表演的第一件事就是
 * `suppressWakeCg = true; cg.hide()`——所以那张醒来 CG 只停留了打字的那一秒左右。
 * 现在首句打完只**武装**停帧：CG 留在屏幕上，不排自动播放、不推进台词；
 * 玩家下一次点击（点屏 / 交互键 / 补全本页之后再点）才消费标记，收起 CG 并演坐起。
 *
 * 为什么抽成纯函数：这是「什么时候允许演坐起」的唯一判定，场景只按返回的 effect 接线。
 * 护栏 `test/dorm-wake-cg-hold.test.ts` 逐条走这张表，防止哪天又有人把
 * `startWakePerformance()` 塞回「打字完成」分支里。
 */

/**
 * 停帧状态。
 *
 * - `idle`：这一轮没有醒来 CG（或已经放行过）——所有事件都是空操作；
 * - `pending`：战后醒来，首句还在打字；打完才进 `holding`；
 * - `holding`：首句已经打完、CG 停在屏幕上，等玩家点一下才演坐起。
 */
export type WakeCgHoldPhase = 'idle' | 'pending' | 'holding';

/** 能改变停帧状态的三件事，**只有**这三个入口（自动播放不算）。 */
export type WakeCgHoldEvent =
  /** 首句（最后一页）打字完成。 */
  | 'first-line-typed'
  /** 玩家点击 / 交互键 / 回车，即 `advanceDialogue()`。 */
  | 'advance'
  /** 「跳过」或整段收尾，即 `finishDialogue()`。 */
  | 'skip';

/** 场景该做的事（判定与副作用分离，方便单测）。 */
export type WakeCgHoldEffect =
  /** 什么都不做。 */
  | 'none'
  /** 武装停帧：不推进台词、不排自动播放，CG 保持显示。 */
  | 'arm'
  /** 消费停帧：收起 CG 并演坐起，**不要**先推进到下一句。 */
  | 'perform'
  /** 收尾（跳过）：清标记、收 CG、坐姿回站立，然后照常走 `finishDialogue()` 的后续。 */
  | 'release';

export interface WakeCgHoldStep {
  readonly phase: WakeCgHoldPhase;
  readonly effect: WakeCgHoldEffect;
}

/**
 * 这一轮要不要进「等首句打完」：只有战后回来（`isWakeStart()`）才进 `pending`。
 *
 * 预览 `phase=dark` / `phase=naming` 虽然也从寝室这一节进来，但它们的首行不是醒来那一句，
 * `isWakeStart()` 已经是 false，这里不需要再判一次。
 */
export function initialWakeCgHold(wakeStart: boolean): WakeCgHoldPhase {
  return wakeStart ? 'pending' : 'idle';
}

/**
 * 停帧门的唯一判定。
 *
 * 关键的两条：
 * 1. `pending` + `advance` 是「补全本页」，**不是**放行（补全后由打字完成事件进 `holding`）；
 * 2. `holding` + `advance` 才是放行，而且返回 `perform`——场景不许再 `requestAdvance()`。
 */
export function reduceWakeCgHold(
  phase: WakeCgHoldPhase,
  event: WakeCgHoldEvent,
): WakeCgHoldStep {
  switch (phase) {
    case 'pending':
      if (event === 'first-line-typed') return { phase: 'holding', effect: 'arm' };
      if (event === 'skip') return { phase: 'idle', effect: 'release' };
      return { phase, effect: 'none' };
    case 'holding':
      if (event === 'advance') return { phase: 'idle', effect: 'perform' };
      if (event === 'skip') return { phase: 'idle', effect: 'release' };
      return { phase, effect: 'none' };
    default:
      return { phase: 'idle', effect: 'none' };
  }
}
