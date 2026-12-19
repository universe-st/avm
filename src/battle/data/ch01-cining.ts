import type { BattleEnemySetup, BattleSetup } from '../types';
import {
  CH01_CINING_BATTLE_ID,
  CH01_CINING_BATTLE_TITLE,
  CINING_DEFEAT,
  CINING_ENEMY_TEMPLATES,
  CINING_VICTORY,
  type CiningEnemyTemplate,
} from './cining-battle';
import { defaultParty } from './party';

/**
 * 慈宁宫遭遇战（静态舞台预览 / 单测用的固定双怪）。
 *
 * 与动态编制的分工和御膳房完全一致：数值/文案都来自 `cining-battle.ts`，
 * 这里只补 id / 点位 / 图鉴类型，**不要**再抄一份 hp/atk（改平衡时必漏一处）。
 *
 * 预览固定「太监·幻影 + 金吾卫（矿工伪造）」各一只：这是两种敌人的对照，
 * 用 `?stage=battle.ch01.cining&phase=mid` 能一次看到两套八向、两个图鉴条目与两条掉落。
 */
export { CH01_CINING_BATTLE_ID };

function staticEnemy(template: CiningEnemyTemplate, id: string): BattleEnemySetup {
  return {
    id,
    codexId: template.type,
    name: template.name,
    hp: template.hp,
    level: template.level,
    crit: template.crit,
    atk: template.atk,
    spd: template.spd,
    ...(template.defense === undefined ? {} : { defense: template.defense }),
    ...(template.dodge === undefined ? {} : { dodge: template.dodge }),
    skills: template.skills,
    art: template.art,
    behavior: template.behavior,
  };
}

export const CH01_CINING_BATTLE: BattleSetup = {
  id: CH01_CINING_BATTLE_ID,
  title: CH01_CINING_BATTLE_TITLE,
  arena: 'cining',
  party: defaultParty(),
  // 双怪不写死点位：与动态编制共用「中间七个点位」的 seed 随机池（2026-12-05 邮件 240）。
  enemySpawn: 'middle-seven',
  enemies: [
    staticEnemy(CINING_ENEMY_TEMPLATES.eunuch, 'eunuch-phantom#1'),
    staticEnemy(CINING_ENEMY_TEMPLATES.guard, 'guard-forged#1'),
  ],
  intro: {
    badge: 'ENCOUNTER / DREAM',
    title: CH01_CINING_BATTLE_TITLE,
    target: '太监·幻影 / 金吾卫（矿工伪造）',
    // 卡片只留目标：无新剧情，无介绍、无操作说明。
    lines: [],
    ruleText: '',
  },
  victory: CINING_VICTORY,
  defeat: CINING_DEFEAT,
};
