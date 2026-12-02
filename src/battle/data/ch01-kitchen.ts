import type { BattleEnemySetup, BattleSetup } from '../types';
import { CH01_FIRST_BATTLE, CH01_FIRST_BATTLE_ID } from './ch01-first';
import { BATTLE_SANDBOX_MULTI, BATTLE_SANDBOX_MULTI_ID } from './sandbox-multi';
import { defaultParty } from './party';
import {
  CH01_KITCHEN_BATTLE_ID,
  CH01_KITCHEN_BATTLE_TITLE,
  KITCHEN_DEFEAT,
  KITCHEN_ENEMY_TEMPLATES,
  KITCHEN_INTRO_LINES,
  KITCHEN_RULE_TEXT,
  KITCHEN_VICTORY,
  type KitchenEnemyTemplate,
} from './kitchen-battle';

/**
 * 御膳房遭遇战（静态预览 / 测试用的固定双怪）。
 *
 * 与金殿那场「打不赢」的剧情战不同：这是**有「解」之后的第一场完整战斗**。
 * 数值骨架在 `kitchen-battle.ts`，与动态编制共用；这里只补 id / 点位 / 图鉴类型，
 * 不要再抄一份 hp/atk（否则改平衡时必漏一处）。
 */
export { CH01_KITCHEN_BATTLE_ID };

function staticEnemy(
  template: KitchenEnemyTemplate,
  id: string,
  slot: BattleEnemySetup['slot'],
): BattleEnemySetup {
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
    slot,
  };
}

export const CH01_KITCHEN_BATTLE: BattleSetup = {
  id: CH01_KITCHEN_BATTLE_ID,
  title: CH01_KITCHEN_BATTLE_TITLE,
  arena: 'kitchen',
  party: defaultParty(),
  // v3 双怪：御厨·幻影（中心、站桩）+ 帮厨·幻影（右上、追击）。
  enemies: [
    staticEnemy(KITCHEN_ENEMY_TEMPLATES.cook, 'cook-phantom-a', 'center'),
    staticEnemy(KITCHEN_ENEMY_TEMPLATES.helper, 'cook-phantom-b', 'upperRight'),
  ],
  intro: {
    badge: 'ENCOUNTER / DREAM',
    title: CH01_KITCHEN_BATTLE_TITLE,
    target: '御厨·幻影 / 帮厨·幻影',
    lines: KITCHEN_INTRO_LINES,
    ruleText: KITCHEN_RULE_TEXT,
  },
  victory: KITCHEN_VICTORY,
  defeat: KITCHEN_DEFEAT,
};

/** 按 id 取遭遇战配置；未知 id 回退到金殿那场必败仗。 */
export function resolveBattleSetup(encounterId: string | undefined): BattleSetup {
  if (encounterId === CH01_KITCHEN_BATTLE_ID) return CH01_KITCHEN_BATTLE;
  if (encounterId === BATTLE_SANDBOX_MULTI_ID) return BATTLE_SANDBOX_MULTI;
  return CH01_FIRST_BATTLE;
}

export { CH01_FIRST_BATTLE_ID };
