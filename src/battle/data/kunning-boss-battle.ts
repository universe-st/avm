import type { BattlePartySetup, BattleSetup } from '../types';
import { defaultParty } from './party';
import {
  CH01_KUNNING_BOSS_BATTLE_ID,
  CH01_KUNNING_BOSS_BATTLE_TITLE,
  JIANGFEI_CODEX_ID,
  JIANGFEI_ENEMY_TEMPLATE,
  KUNNING_BOSS_DEFEAT,
  KUNNING_BOSS_FIXED_DROPS,
  KUNNING_BOSS_RULES,
  KUNNING_BOSS_VICTORY,
  KUNNING_ENEMY_TEMPLATES,
  kunningEnemyFromTemplate,
} from './kunning-battle';
import { maxHpForLevel } from '../../rpg/level';
import { previewRun, type RunStateV1 } from '../../rpg/run-state';

/**
 * 坤宁宫 · 蒋妃 Boss 战（2026-12-29）。
 *
 * 开局满编 4 敌（全部显式点位）：
 * - 蒋妃 `right`（stationary，朝左；默认玩家在 `left`，`createBattle` 会算出 facing 'left'）；
 * - 金吾卫 `center`；
 * - 太监·幻影 `upperRight` / `lowerRight`。
 *
 * 规则：`bossRules`（帝心所钟在核心按技能被动判定；爱妃懿旨由 AI/执行分支召唤；凤袖斥退）；
 * 蒋妃 HP 归零立即胜利（残余随从不必清完）；固定掉落 幸福的凝珠 ×1 + 识能碎屑 ×3；
 * 禁矿工蚀变。
 */
export { CH01_KUNNING_BOSS_BATTLE_ID };

export const CH01_KUNNING_BOSS_BATTLE: BattleSetup = {
  id: CH01_KUNNING_BOSS_BATTLE_ID,
  title: CH01_KUNNING_BOSS_BATTLE_TITLE,
  arena: 'kunning',
  party: defaultParty(),
  noInfiltration: true,
  bossRules: KUNNING_BOSS_RULES,
  fixedDrops: KUNNING_BOSS_FIXED_DROPS,
  enemies: [
    kunningEnemyFromTemplate(JIANGFEI_ENEMY_TEMPLATE, JIANGFEI_CODEX_ID, 'right'),
    kunningEnemyFromTemplate(KUNNING_ENEMY_TEMPLATES.guard, 'guard-cining#1', 'center'),
    kunningEnemyFromTemplate(KUNNING_ENEMY_TEMPLATES.eunuch, 'eunuch-phantom#1', 'upperRight'),
    kunningEnemyFromTemplate(KUNNING_ENEMY_TEMPLATES.eunuch, 'eunuch-phantom#2', 'lowerRight'),
  ],
  intro: {
    badge: 'BOSS / DREAM',
    title: CH01_KUNNING_BOSS_BATTLE_TITLE,
    target: '蒋妃 / 金吾卫 / 太监·幻影',
    lines: ['帝心所钟——蒋妃身边的存活友方，会替她挡下单体攻击。'],
    ruleText: '先引开或击倒随从，再趁「爱妃懿旨」的空档集火蒋妃；蒋妃倒下即胜。',
  },
  victory: KUNNING_BOSS_VICTORY,
  defeat: KUNNING_BOSS_DEFEAT,
};

/** 场景用真实队伍/道具覆盖后的 Boss setup（静态常量不变）。 */
export function buildKunningBossBattle(
  party: readonly BattlePartySetup[] = defaultParty(),
  items?: Readonly<Record<string, number>>,
): BattleSetup {
  return {
    ...CH01_KUNNING_BOSS_BATTLE,
    party: [...party],
    ...(items === undefined ? {} : { items: { ...items } }),
  };
}

/**
 * 显式 `phase=victory` 舞台预览用的演示等级（2026-12-29）。
 *
 * 与慈宁宫同口径：只给 victory 预览换一套「真打能赢」的演示周目，仍走正常 reducer 实打，
 * 不许直接改敌人 HP 伪造胜利。正式流程与 mid/opening/defeat 预览不受影响。
 */
export const KUNNING_BOSS_VICTORY_PREVIEW_LEVEL = 10;

export function kunningBossVictoryPreviewRun(): RunStateV1 {
  const base = previewRun();
  const hp = maxHpForLevel(KUNNING_BOSS_VICTORY_PREVIEW_LEVEL);
  return {
    ...base,
    party: base.party.map((character) => ({
      ...character,
      level: KUNNING_BOSS_VICTORY_PREVIEW_LEVEL,
      exp: 0,
      hp,
    })),
  };
}
