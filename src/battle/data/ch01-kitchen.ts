import type { BattleEnemySetup, BattleSetup } from '../types';
import { CH01_FIRST_BATTLE, CH01_FIRST_BATTLE_ID } from './ch01-first';
import { BATTLE_SANDBOX_MULTI, BATTLE_SANDBOX_MULTI_ID } from './sandbox-multi';
import { defaultParty } from './party';
import { CH01_CINING_BATTLE, CH01_CINING_BATTLE_ID } from './ch01-cining';
import {
  CH01_KITCHEN_BATTLE_ID,
  CH01_KITCHEN_BATTLE_TITLE,
  KITCHEN_DEFEAT,
  KITCHEN_ENEMY_TEMPLATES,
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

function staticEnemy(template: KitchenEnemyTemplate, id: string): BattleEnemySetup {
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

export const CH01_KITCHEN_BATTLE: BattleSetup = {
  id: CH01_KITCHEN_BATTLE_ID,
  title: CH01_KITCHEN_BATTLE_TITLE,
  arena: 'kitchen',
  party: defaultParty(),
  // 双怪不写死点位：走「中间七个点位」的 seed 随机池（与动态编制一致，
  // 静态预览 / seed=1,2,3 要看得到不同站位）。2026-12-05 邮件 240。
  enemySpawn: 'middle-seven',
  enemies: [
    staticEnemy(KITCHEN_ENEMY_TEMPLATES.cook, 'cook-phantom-a'),
    staticEnemy(KITCHEN_ENEMY_TEMPLATES.helper, 'cook-phantom-b'),
  ],
  intro: {
    badge: 'ENCOUNTER / DREAM',
    title: CH01_KITCHEN_BATTLE_TITLE,
    target: '御厨·幻影 / 帮厨·幻影',
    // 卡片只留目标：介绍与操作说明按用户要求删掉（2026-12-05）。
    lines: [],
    ruleText: '',
  },
  victory: KITCHEN_VICTORY,
  defeat: KITCHEN_DEFEAT,
};

/** 按 id 取遭遇战配置；未知 id 回退到金殿那场必败仗。 */
export function resolveBattleSetup(encounterId: string | undefined): BattleSetup {
  if (encounterId === CH01_KITCHEN_BATTLE_ID) return CH01_KITCHEN_BATTLE;
  // 慈宁宫遭遇战（2026-12-19 C3）：固定双怪只给舞台预览/单测，正式流程走动态编制
  // （`cining-encounter.ts` 的 `buildCiningEncounter`）。
  if (encounterId === CH01_CINING_BATTLE_ID) return CH01_CINING_BATTLE;
  if (encounterId === BATTLE_SANDBOX_MULTI_ID) return BATTLE_SANDBOX_MULTI;
  return CH01_FIRST_BATTLE;
}

export { CH01_FIRST_BATTLE_ID };
