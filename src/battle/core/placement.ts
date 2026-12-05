import type { BattleSetup, EnemySpawnPool, SlotId } from '../types';
import { hashSeed, mulberry32 } from '../../dev/random';
import { MIDDLE_SEVEN_SLOTS, PARTY_FILL_ORDER, SLOT_ORDER } from './slots';

/**
 * 初始点位：剧情指定优先，未指定的怪物用 seed 从**池子**里不放回抽取。
 *
 * 池子由 `BattleSetup.enemySpawn` 决定（唯一真值在 `slots.ts`）：
 * - `'middle-seven'`（默认）：`MIDDLE_SEVEN_SLOTS`，四三四去掉四个角；
 * - `'any'`：全部 11 个空点位。
 *
 * 规则：
 * - 只有**没有显式 `slot`** 的敌人走池子；剧情写死的点位（金殿 `center` 等）不变。
 * - 池子先扣掉已被占用的点（我方 + 显式点位的敌人）；玩家默认 `left`，所以中七点只剩 6 个。
 * - 同 seed + 同 setup 必定同一布置；不允许 Math.random。
 * - 池子放不下时**直接抛出明确的数据错误**，不退化成「全空点位」：
 *   悄悄撒到四角正是 2026-12-05 邮件 240 要修掉的表现，静默回退只在数据出错时
 *   重新制造同一个 bug，而且界面上看不出来。正常编制（场上 ≤4、我方 1 人）不会触发。
 */
export interface BattlePlacement {
  readonly partySlots: readonly SlotId[];
  readonly enemySlots: readonly SlotId[];
}

export function placeUnits(setup: BattleSetup, seed = 1): BattlePlacement {
  const ids = new Set<string>();
  for (const unit of [...setup.party, ...setup.enemies]) {
    if (ids.has(unit.id)) {
      throw new Error(`[battle] 单位 id 重复：${unit.id}`);
    }
    ids.add(unit.id);
  }

  const used = new Set<SlotId>();
  const take = (slot: SlotId, who: string): void => {
    if (used.has(slot)) {
      throw new Error(`[battle] ${who} 的点位 ${slot} 已被占用`);
    }
    used.add(slot);
  };

  // 显式点位先占座，避免“未写点位的玩家默认 left”抢走剧情指定的 enemy 点位。
  for (const unit of setup.party) {
    if (unit.slot) take(unit.slot, `party:${unit.id}`);
  }
  for (const unit of setup.enemies) {
    if (unit.slot) take(unit.slot, `enemy:${unit.id}`);
  }

  const partySlots: SlotId[] = setup.party.map((unit) => {
    const slot = unit.slot ?? defaultPartySlot(used);
    if (!unit.slot) {
      used.add(slot);
    }
    return slot;
  });

  const spawnPool: EnemySpawnPool = setup.enemySpawn ?? 'middle-seven';
  const candidates = spawnPool === 'any' ? SLOT_ORDER : MIDDLE_SEVEN_SLOTS;
  const pool = candidates.filter((slot) => !used.has(slot));

  const explicitEnemies: (SlotId | undefined)[] = setup.enemies.map((unit) => unit.slot);
  const unplaced = explicitEnemies.filter((slot) => slot === undefined).length;
  if (unplaced > pool.length) {
    throw new Error(
      `[battle] 点位不足：${poolLabel(spawnPool)}只剩 ${pool.length} 个空位，` +
        `却有 ${unplaced} 只未指定点位的敌人（${labelOf(spawnPool)}）`,
    );
  }

  const random = mulberry32((seed ^ hashSeed(setup.id)) >>> 0);
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const pick = Math.floor(random() * (index + 1));
    [pool[index], pool[pick]] = [pool[pick]!, pool[index]!];
  }

  const enemySlots = explicitEnemies.map((slot) => {
    if (slot) return slot;
    const next = pool.shift();
    if (!next) throw new Error(`[battle] 点位不足：${poolLabel(spawnPool)}已无空位`);
    used.add(next);
    return next;
  });

  return { partySlots, enemySlots };
}

function poolLabel(pool: EnemySpawnPool): string {
  return pool === 'any' ? '全部 11 个点位' : '中间七个点位（四三四去掉四个角）';
}

function labelOf(pool: EnemySpawnPool): string {
  return pool === 'any' ? "enemySpawn: 'any'" : "enemySpawn: 'middle-seven'";
}

function defaultPartySlot(used: ReadonlySet<SlotId>): SlotId {
  for (const slot of PARTY_FILL_ORDER) {
    if (!used.has(slot)) return slot;
  }
  throw new Error('[battle] 点位不足：最多只能放 11 个单位');
}