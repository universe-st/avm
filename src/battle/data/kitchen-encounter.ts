import type { BattleEnemySetup, BattleSetup } from '../types';
import { BATTLE_FIELD_CAP, battleGroupFromChasers } from '../../map/core/alarm';
import { CH01_KITCHEN_BATTLE_ID } from './ch01-kitchen';
import { COOK_SKILLS, PLAYER_SKILL_JIE } from './skills';

/**
 * 御膳房遭遇战的「动态编制」。
 *
 * 需求（2026-11-29）：被怪袭击进战斗后，怪的数量 = **刚才同时追你的怪 × 2**；
 * 超过场上上限的部分作为援军，场上死一只就从舞台边缘补一只。
 *
 * 编制（不改数值骨架，只加「残影」当量）：
 * - 第 1 只：御厨·幻影（站桩，本体）；
 * - 第 2 只：帮厨·幻影（追击，本体）；
 * - 第 3 只起：幻影·残影（HP/攻击更低，用来把「人多」表达出来，而不是四个满血御厨）。
 *
 * 为什么不再按来源巡逻类型分「太监/禁军」：御膳房战斗美术目前只有御厨一套
 * （`battle.kitchen` 只带 cook 八向），给一块御厨贴图挂「太监·幻影」的图鉴更误导。
 * 等有了幻影的独立战斗美术再分类型。
 */

export interface KitchenEncounterInput {
  /** 同时追击你的怪数量（至少 1）。 */
  readonly chasers: number;
  /** 先手：玩家偷袭 = `party`；被怪从视野外贴上 = `enemy`；正面撞上 = 省略。 */
  readonly initiative?: 'party' | 'enemy' | null;
  /** 场上同时最多几只；省略 4。 */
  readonly fieldCap?: number;
  /** 玩家 HP；省略 110（多怪场次比原来的双怪场更经打）。 */
  readonly playerHp?: number;
}

type EnemyTemplate = Omit<BattleEnemySetup, 'id' | 'slot' | 'codexId'> & {
  readonly type: string;
};

/** 御厨·幻影：本体，够得着就守点（站桩）。 */
const COOK_PHANTOM: EnemyTemplate = {
  type: 'cook-phantom',
  name: '御厨·幻影',
  hp: 40,
  atk: 10,
  spd: 12,
  defense: 3,
  dodge: 2,
  skills: [COOK_SKILLS[0]!, COOK_SKILLS[1]!],
  art: 'cook',
  behavior: 'stationary',
};

/** 帮厨·幻影：本体，追着你走。 */
const HELPER_PHANTOM: EnemyTemplate = {
  type: 'helper-phantom',
  name: '帮厨·幻影',
  hp: 24,
  atk: 7,
  spd: 10,
  defense: 2,
  skills: [COOK_SKILLS[0]!, COOK_SKILLS[1]!],
  art: 'cook',
  behavior: 'chaser',
};

/** 幻影·残影：人一多的时候顶上来的杂兵，别让 4 个满血御厨把玩家秒了。 */
const SHADE_PHANTOM: EnemyTemplate = {
  type: 'shade-phantom',
  name: '幻影·残影',
  hp: 18,
  atk: 5,
  spd: 11,
  defense: 1,
  skills: [COOK_SKILLS[0]!],
  art: 'cook',
  behavior: 'chaser',
};

const INTRO_LINES = [
  '它是梦里的人，被惊醒时会露出铁皮。',
  '「解」已经在你手里。',
] as const;

const RULE_TEXT =
  '点「攻击」选技能，再点敌人选目标；只打相邻点位。解离突刺：非背袭命中后可选择目标附近点位落地；背袭无视目标一半防御。';

/**
 * 按「同时追击数」生成一场遭遇战。
 *
 * 纯函数（同输入同输出），场景只负责把 `chasers/initiative` 传进来。
 */
export function buildKitchenEncounter(input: KitchenEncounterInput): BattleSetup {
  const fieldCap = Math.max(1, Math.floor(input.fieldCap ?? BATTLE_FIELD_CAP));
  const group = battleGroupFromChasers(Math.max(1, Math.floor(input.chasers)), fieldCap);

  const perType = new Map<string, number>();
  const makeEnemy = (index: number): BattleEnemySetup => {
    const template =
      index === 0 ? COOK_PHANTOM : index === 1 ? HELPER_PHANTOM : SHADE_PHANTOM;
    const seq = (perType.get(template.type) ?? 0) + 1;
    perType.set(template.type, seq);
    return {
      id: `${template.type}#${seq}`,
      codexId: template.type,
      name: template.name,
      hp: template.hp,
      atk: template.atk,
      spd: template.spd,
      ...(template.defense === undefined ? {} : { defense: template.defense }),
      ...(template.dodge === undefined ? {} : { dodge: template.dodge }),
      skills: template.skills,
      art: template.art,
      behavior: template.behavior,
    };
  };

  const all = Array.from({ length: group.total }, (_value, index) => makeEnemy(index));
  const field = all.slice(0, group.field);
  const reserve = all.slice(group.field);

  return {
    id: CH01_KITCHEN_BATTLE_ID,
    title: '御膳房 · 惊动',
    arena: 'kitchen',
    party: [
      {
        id: 'zhou-quan',
        name: '周全',
        hp: Math.max(1, Math.floor(input.playerHp ?? 110)),
        atk: 16,
        spd: 14,
        dodge: 1,
        skills: [PLAYER_SKILL_JIE],
        slot: 'left',
      },
    ],
    enemies: field,
    ...(reserve.length > 0 ? { reserve } : {}),
    ...(input.initiative ? { initiative: input.initiative } : {}),
    intro: {
      badge: 'ENCOUNTER / DREAM',
      title: '御膳房 · 惊动',
      target: field.map((enemy) => enemy.name).join(' / '),
      lines: INTRO_LINES,
      ruleText: RULE_TEXT,
    },
    victory: {
      text: '幻影散尽。',
      lines: ['幻影碎成齑粉，飘回这一夜的梦里。', '灶房重新安静下来。'],
    },
    defeat: {
      text: '你被按进了滚烫的灶台。',
      lines: ['眼前一黑。', '（从最近的落脚处再来一次。）'],
    },
  };
}
