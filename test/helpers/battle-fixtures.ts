import type { BattleSetup, SlotId } from '../../src/battle/types';
import { CH01_KITCHEN_BATTLE } from '../../src/battle/data/ch01-kitchen';

/**
 * 把御膳房双怪钉回固定站位（御厨 = `center`、帮厨 = `upperRight`）。
 *
 * 2026-12-05 邮件 240 起，静态 `battle.ch01.kitchen` 不再写死点位，改走
 * `enemySpawn: 'middle-seven'` 的 seed 随机池；所以**几何/伤害/落点**类用例
 * （相对方位、相邻够不够、非背袭落点…）必须自己钉点位，否则断言会随 seed 漂。
 * 随机池本身由 `test/battle-placement-middle-seven.test.ts` 守，这里只负责「已知站位」。
 */
export function pinnedKitchenBattle(
  setup: BattleSetup = CH01_KITCHEN_BATTLE,
): BattleSetup {
  const slots: readonly SlotId[] = ['center', 'upperRight'];
  return {
    ...setup,
    enemies: setup.enemies.map((enemy, index) => ({
      ...enemy,
      slot: slots[index] ?? 'lowerLeft',
    })),
  };
}