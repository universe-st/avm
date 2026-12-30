import type { BattlePartySetup, BattleSetup } from '../types';
import { defaultParty } from './party';
import {
  CH01_KUNNING_GATE_BATTLE_ID,
  CH01_KUNNING_GATE_BATTLE_TITLE,
  KUNNING_ENEMY_TEMPLATES,
  KUNNING_GATE_DEFEAT,
  KUNNING_GATE_VICTORY,
  KUNNING_GUARD_REINFORCE,
  kunningEnemyFromTemplate,
} from './kunning-battle';

/**
 * 养心殿偏门 · 金吾卫增援突围战（2026-12-29）。
 *
 * 开局：周全 `left` vs 金吾卫 ×2（`center`、`upperRight`；模板 `guard-cining`）。
 * 规则：任一金吾卫被击倒，或累计每满 2 次金吾卫行动，场上 < 4 且有位就立刻补 1 名；
 * 累计 4 次金吾卫行动，或满 4 且已有增援 → `phase='retreat'`（短对白/自动撤离由场景负责，
 * 不判战败、不写经验/掉落）。禁止矿工蚀变。
 */
export { CH01_KUNNING_GATE_BATTLE_ID };

export const CH01_KUNNING_GATE_BATTLE: BattleSetup = {
  id: CH01_KUNNING_GATE_BATTLE_ID,
  title: CH01_KUNNING_GATE_BATTLE_TITLE,
  arena: 'kunning',
  party: defaultParty(),
  noInfiltration: true,
  guardReinforce: KUNNING_GUARD_REINFORCE,
  enemies: [
    kunningEnemyFromTemplate(KUNNING_ENEMY_TEMPLATES.guard, 'guard-cining#1', 'center'),
    kunningEnemyFromTemplate(KUNNING_ENEMY_TEMPLATES.guard, 'guard-cining#2', 'upperRight'),
  ],
  intro: {
    badge: 'ENCOUNTER / DREAM',
    title: CH01_KUNNING_GATE_BATTLE_TITLE,
    target: '金吾卫',
    lines: ['偏门后的甲叶声越来越密——金吾卫越打越多。'],
    ruleText: '目标：牵制金吾卫。金吾卫倒下或每行动 2 次会补员（至多同时 4 人）；金吾卫有效行动满 4 次，或场上满 4 人且增援已至时，借势突围撤退（不判战败、不发经验掉落；已用道具、当前生命与 buff 场次如实结算）。',
  },
  victory: KUNNING_GATE_VICTORY,
  defeat: KUNNING_GATE_DEFEAT,
};

/** 场景用真实队伍/道具覆盖后的突围战 setup（静态常量不变）。 */
export function buildKunningGateBattle(
  party: readonly BattlePartySetup[] = defaultParty(),
  items?: Readonly<Record<string, number>>,
): BattleSetup {
  return {
    ...CH01_KUNNING_GATE_BATTLE,
    party: [...party],
    ...(items === undefined ? {} : { items: { ...items } }),
  };
}
