/**
 * 第三幕「追踪」段「剧情该指谁」的选择（2026-12-09 邮件 254 第 4 条；2026-12-12 邮件 256 起
 * 只剩「自动追踪选哪条任务」这一个用途——脚下圆盘已整个退场）。
 *
 * 用户原话（254）：「追踪时，角色脚下出现带指引标的圆盘，指向被追踪者。中途因为剧情目标
 * 改变到草堆时，指引标方向改变。」
 *
 * 这里只做**选目标**这一件事（纯函数、无 Phaser）：场景用它决定「这一幕自动追踪追哪一条」，
 * 再由 `ui/quest-marker.ts` 把任务目标画成星标/边界箭头。放纯函数的原因和 `prep-hub.ts` 一样：
 * 「跟随指谁 / 什么时候改指草堆 / 什么时候该收起来」是可以单测的规则，
 * 不能散在场景的 if 里靠肉眼验收。
 *
 * 两条硬约束（AGENTS §44）：
 * - 跟随段指**队尾的老肯**，不是队首的老麦（跟随判定量的也是老肯）；
 * - 草堆幕一旦躲进去（`hidden` 非空）或老肯已经起疑走过来，就不再有「去某处」的指引。
 */
export type KitchenGuideTarget = 'ken' | 'hay';

export interface KitchenGuideInput {
  /** 当前幕（`KitchenPhase` 的子集语义；这里只关心第三幕那几幕）。 */
  readonly phase: string;
  /** 玩家当前躲藏点 id（`hide.hay` / `hide.cabinet` / `hide.screen`）；没躲是 null。 */
  readonly hidden: string | null;
  /** 老肯已经起疑、正朝草堆走过来（`beginStoveSuspect()` 之后）。 */
  readonly suspectStarted: boolean;
  /** 已经换上老肯/老麦的皮（第四、五幕）——那时没有「被追踪者」可指。 */
  readonly disguised: boolean;
}

/**
 * 现在该自动追踪谁（`null` = 这一幕不额外指定，回落到任务表的第一条进行中任务）。
 *
 * - `pair`（第三幕跟随）→ `'ken'`：队尾的老肯；
 * - `haystack`（灶台幕，还没躲、老肯还没起疑）→ `'hay'`：西南角的干草堆；
 * - 其余（探索/躲屏风/起疑之后/第四五幕/已躲好）→ `null` = 不显示。
 */
export function kitchenGuideTarget(input: KitchenGuideInput): KitchenGuideTarget | null {
  if (input.disguised) return null;
  if (input.hidden !== null) return null;
  if (input.phase === 'pair') return 'ken';
  if (input.phase === 'haystack' && !input.suspectStarted) return 'hay';
  return null;
}
