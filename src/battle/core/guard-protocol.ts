import type { BattleSetup, BattleState, BattleUnit } from '../types';
import { resolveSkill } from '../data/skills';
import { battleRandom } from './rng';
import { isAdjacentSlot } from './slots';

/** 矿工·守卫单元的被动：防御协议。 */
export const GUARD_PROTOCOL_SKILL_ID = 'miner.guard.protocol';
/** 身边 1 距离的友方被攻击前，30% 概率与其交换位置。 */
export const GUARD_PROTOCOL_CHANCE = 0.3;

function setupUnitById(setup: BattleSetup, id: string) {
  return setup.enemies.find((unit) => unit.id === id)
    ?? setup.reserve?.find((unit) => unit.id === id)
    ?? setup.party.find((unit) => unit.id === id);
}

/** 该单位是否带着「防御协议」被动（以本场 setup 的 skills 为准）。 */
export function hasGuardProtocol(setup: BattleSetup, unitId: string): boolean {
  const source = setupUnitById(setup, unitId);
  if (!source) return false;
  return source.skills.some((id) => {
    if (id !== GUARD_PROTOCOL_SKILL_ID) return false;
    return resolveSkill(id).kind === 'passive';
  });
}

export interface GuardSwapPlan {
  /** 触发被动的守卫（换位后站到原目标点位）。 */
  readonly guard: BattleUnit;
  /** 原本会被攻击的友方（换位后挪到守卫原点位）。 */
  readonly ally: BattleUnit;
}

/**
 * 防御协议触发判定：在攻击命中判定前，找目标同一个阵营里、身边 1 距离（11 点图相邻）的
 * 存活守卫，按 id 升序各掷一次 30% 确定性骰，先成功的那只与目标交换位置。
 *
 * 全站位 AOE 由调用方排除（换位没有意义）；一次攻击最多触发一次。
 */
export function planGuardProtocolSwap(
  state: BattleState,
  setup: BattleSetup,
  target: BattleUnit,
  context: { readonly attackerId: string; readonly skillId: string },
): GuardSwapPlan | null {
  if (target.hp <= 0) return null;
  const guards = [...state.party, ...state.enemies]
    .filter((unit) =>
      unit.hp > 0 &&
      unit.team === target.team &&
      unit.id !== target.id &&
      hasGuardProtocol(setup, unit.id) &&
      isAdjacentSlot(unit.slot, target.slot))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const guard of guards) {
    const roll = battleRandom(
      state.seed,
      state.seq + 1,
      `guard-protocol:${guard.id}:${target.id}:${context.attackerId}:${context.skillId}`,
    );
    if (roll < GUARD_PROTOCOL_CHANCE) return { guard, ally: target };
  }
  return null;
}

/** 交换两个单位的点位（阵营不变、朝向不变）。 */
export function swapUnitSlots(state: BattleState, aId: string, bId: string): BattleState {
  const all = [...state.party, ...state.enemies];
  const a = all.find((unit) => unit.id === aId);
  const b = all.find((unit) => unit.id === bId);
  if (!a || !b) return state;
  const swap = (units: readonly BattleUnit[]): BattleUnit[] =>
    units.map((unit) => {
      if (unit.id === aId) return { ...unit, slot: b.slot };
      if (unit.id === bId) return { ...unit, slot: a.slot };
      return unit;
    });
  return { ...state, party: swap(state.party), enemies: swap(state.enemies) };
}
