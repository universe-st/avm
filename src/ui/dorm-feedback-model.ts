import { ITEM_ORDER } from '../rpg/items';
import { itemCount, type RunStateV1 } from '../rpg/run-state';
import type { Ch01FlowState } from '../story/ch01-flow';

/** 追踪星与近身金圈由场景原有组件负责。普通调查只记本次在场期间。 */
export function dormMark(id: string, flow: Ch01FlowState, checked: boolean, looted: boolean,
  tracked: boolean, near: boolean): 'diamond' | 'repeat' | null {
  if (tracked) return null;
  if (flow.phase === 'prep') {
    if (id === 'zheng') return 'repeat';
    if (id !== 'bed' && id !== 'desk') return null;
    return looted || near ? null : 'diamond';
  }
  if (flow.phase !== 'explore') return null;
  if (id === 'zheng' ? flow.talkedZheng : checked) return 'repeat';
  return near ? null : 'diamond';
}

/** 只消费已成功入包的增量，不从对话、旧档或「新」徽记反推奖励。 */
export function pickupRows(before: RunStateV1, after: RunStateV1) {
  return ITEM_ORDER.map(id => ({ id, count: itemCount(after, id) - itemCount(before, id) }))
    .filter(row => row.count > 0);
}

const PICKUP_RISE = 360;

/** 图标落卡后 420ms 内滚到真实增量，余下阅读时间保持终值。 */
export function pickupCount(count: number, age: number, reduced: boolean): number {
  return reduced ? count : Math.max(0, Math.min(count, Math.floor((age - PICKUP_RISE) * count / 420)));
}

export function pickupFrame(age: number, reduced: boolean) {
  const rise = reduced ? 0 : PICKUP_RISE;
  const read = 1650;
  const fly = reduced ? 0 : 340;
  if (age < rise) return { phase: 'rise', progress: age / rise } as const;
  if (age < rise + read) return { phase: 'read', progress: 1 } as const;
  if (age < rise + read + fly) return { phase: 'fly', progress: Math.min(1, (age - rise - read) / (fly - 50)) } as const;
  return null;
}
