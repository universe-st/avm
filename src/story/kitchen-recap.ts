import type { PatrolPhase } from '../map/core/patrol';
import type { KitchenFailure } from './ch01-kitchen-failure';

/** 一次御膳房旅程。只在本节与其遭遇战之间传递，入档时复制。 */
export interface KitchenRecap {
  exp: number;
  battles: number;
  ambushes: number;
  discoveries: number;
  exploreMs: number;
  tray: boolean;
  partial: boolean;
}

export function newKitchenRecap(partial = false): KitchenRecap {
  return { exp: 0, battles: 0, ambushes: 0, discoveries: 0, exploreMs: 0, tray: false, partial };
}

/** 只接收完整快照。旧档、损坏快照不影响主进度，也不能把未知历史当成零。 */
export function readKitchenRecap(input: unknown): { kitchenRecap?: KitchenRecap } {
  if (!input || typeof input !== 'object') return {};
  const { exp, battles, ambushes, discoveries, exploreMs, tray, partial } = input as KitchenRecap;
  if (![exp, battles, ambushes, discoveries].every(n => Number.isSafeInteger(n) && n >= 0) ||
      !Number.isFinite(exploreMs) || exploreMs < 0 || exploreMs > Number.MAX_SAFE_INTEGER ||
      typeof tray !== 'boolean' || typeof partial !== 'boolean') return {};
  return { kitchenRecap: { exp, battles, ambushes, discoveries, exploreMs, tray, partial } };
}

/** 接话超时只是起疑。预览失败卡没有实际发现事件。 */
export function discoveredOnFailure(cause: KitchenFailure): boolean {
  return cause !== 'missed' && cause !== 'preview';
}

/** 背包在本节没有发放入口。端盘仅为剧情所得，不把上一节的存货计入。 */
export function recapRows(r: KitchenRecap): readonly (readonly [string, string])[] {
  const seconds = Math.floor(r.exploreMs / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const time = `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
  return [
    ['探索耗时', time], ['获得经验', `+${r.exp}`], ['战斗次数', `${r.battles} 次`],
    ['成功偷袭', `${r.ambushes} 次`], ['被发现', `${r.discoveries} 次`],
    ['获得物品', r.tray ? '黄金脆皮鸡（剧情）' : '无'],
  ];
}

/** 从同一巡逻更新前后的状态边沿计次，不把持续追击按帧相加。 */
export function newlySpotted(before: PatrolPhase, after: PatrolPhase): boolean {
  return before !== 'chase' && after === 'chase';
}
