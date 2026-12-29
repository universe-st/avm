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
    ruleText: '金吾卫每行动 2 次或倒下 1 人就会补上 1 名增援（最多同时 4 名）；撑到第 2 轮就抽身撤离。',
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
