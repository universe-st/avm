import type { BattlePartySetup, BattleSetup } from '../types';
import { KUNNING_GUARD_TEMPLATE, kunningEnemyFromTemplate } from './kunning-battle';
import { defaultParty } from './party';

export const CH01_YANGXIN_BATTLE_ID = 'battle.ch01.yangxin.chu';
export const ELITE_CHU_ID = 'miner.elite-chu';
const extraction = {
  eliteId: ELITE_CHU_ID, actions: 4, hpPercent: 65,
  counterSkillId: 'chu.counter', finisherSkillId: 'chu.finisher',
} as const;

/** 仅本场回稳至 60%：不提前写回周目，不重置玩家的等级、技能或物品。 */
export function buildYangxinBattle(
  party: readonly BattlePartySetup[] = defaultParty(),
  items: Readonly<Record<string, number>> = {},
): BattleSetup {
  return {
    id: CH01_YANGXIN_BATTLE_ID, arena: 'yangxin', title: '养心殿 · 丹陛玉院',
    noInfiltration: true, extraction, items,
    party: party.map((unit, index) => index > 0 ? unit : {
      ...unit, slot: 'left', hp: Math.max(unit.hp, Math.ceil((unit.maxHp ?? unit.hp) * 0.6)),
    }),
    enemies: [
      {
        id: ELITE_CHU_ID, codexId: ELITE_CHU_ID, art: ELITE_CHU_ID,
        name: '精英矿工·楚公公', slot: 'center', behavior: 'chaser',
        level: 12, hp: 260, atk: 18, defense: 6, spd: 16, dodge: 5, crit: 10,
        skills: [extraction.counterSkillId, 'chu.lunge', 'chu.cleave', extraction.finisherSkillId],
      },
      kunningEnemyFromTemplate(KUNNING_GUARD_TEMPLATE, 'guard-cining#1', 'upperRight'),
    ],
    intro: {
      badge: 'ELITE / DREAM', title: '丹陛玉院', target: '精英矿工·楚公公 / 金吾卫',
      lines: ['双锯封住了退路。'], ruleText: '撑过精英矿工的四次行动，或将其生命压至 65%。',
    },
    victory: { text: '强制抽离', lines: [] }, defeat: { text: '强制抽离', lines: [] },
  };
}

export const CH01_YANGXIN_BATTLE = buildYangxinBattle();
