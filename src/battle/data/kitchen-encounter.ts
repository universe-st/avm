import type { BattleEnemySetup, BattleSetup } from '../types';
import { BATTLE_FIELD_CAP, battleGroupFromChasers } from '../../map/core/alarm';
import { CH01_KITCHEN_BATTLE_ID } from './ch01-kitchen';
import { COOK_SKILLS, EUNUCH_SKILLS, GUARD_SKILLS } from './skills';
import { defaultParty } from './party';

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

/**
 * 地图上的怪在战斗里对应哪一种幻影。
 *
 * 用户的验收点：偷袭太监，战斗里的第一只就必须是太监（2026-11-29 实机）。
 */
export type KitchenEnemyKind = 'cook' | 'helper' | 'eunuch' | 'guard';

export interface KitchenEncounterInput {
  /** 同时追击你的怪数量（至少 1）。 */
  readonly chasers: number;
  /**
   * 参战来源的 kinds（第一个 = 你偷袭的那只 / 贴你的那只）。
   * 省略时按老的「御厨 + 帮厨」兜底。
   */
  readonly kinds?: readonly KitchenEnemyKind[];
  /** 先手：玩家偷袭 = `party`；被怪从视野外贴上 = `enemy`；正面撞上 = 省略。 */
  readonly initiative?: 'party' | 'enemy' | null;
  /** 场上同时最多几只；省略 4。 */
  readonly fieldCap?: number;
  /** 玩家队伍；省略 = Lv.1 默认队伍（预览/测试用）。 */
  readonly party?: readonly import('../types').BattlePartySetup[];
}

type EnemyTemplate = Omit<BattleEnemySetup, 'id' | 'slot' | 'codexId'> & {
  readonly type: string;
};

interface KindTemplate {
  readonly type: string;
  readonly name: string;
  readonly hp: number;
  readonly level: number;
  readonly crit: number;
  readonly atk: number;
  readonly spd: number;
  readonly defense?: number;
  readonly dodge?: number;
  readonly skills: readonly string[];
  readonly art: EnemyTemplate['art'];
  readonly behavior: EnemyTemplate['behavior'];
  readonly label: string;
}

/**
 * 四种来源的战斗模板。
 *
 * - 数值：御厨/帮厨沿用原双怪；太监/禁军与厨子同一套数值（只换招式名），不引入新的平衡风险。
 * - `art`：cook/helper 用厨子八向；eunuch/guard 用 `ch01.kitchen` 里同名的八向静态。
 */
const KIND_TEMPLATES: Readonly<Record<KitchenEnemyKind, KindTemplate>> = {
  cook: {
    type: 'cook-phantom',
    name: '御厨·幻影',
    hp: 40,
    level: 2,
    crit: 10,
    atk: 10,
    spd: 12,
    defense: 3,
    dodge: 2,
    skills: [COOK_SKILLS[0]!, COOK_SKILLS[1]!],
    art: 'cook',
    behavior: 'stationary',
    label: '御厨',
  },
  helper: {
    type: 'helper-phantom',
    name: '帮厨·幻影',
    hp: 24,
    level: 1,
    crit: 5,
    atk: 7,
    spd: 10,
    defense: 2,
    skills: [COOK_SKILLS[0]!, COOK_SKILLS[1]!],
    art: 'helper',
    behavior: 'chaser',
    label: '帮厨',
  },
  eunuch: {
    type: 'eunuch-phantom',
    name: '太监·幻影',
    hp: 38,
    level: 3,
    crit: 8,
    atk: 10,
    spd: 12,
    defense: 3,
    dodge: 2,
    skills: [EUNUCH_SKILLS[0]!, EUNUCH_SKILLS[1]!],
    art: 'eunuch',
    behavior: 'chaser',
    label: '太监',
  },
  guard: {
    type: 'guard-phantom',
    name: '禁军·幻影',
    hp: 48,
    level: 4,
    crit: 8,
    atk: 12,
    spd: 13,
    defense: 4,
    dodge: 1,
    skills: [GUARD_SKILLS[0]!, GUARD_SKILLS[1]!],
    art: 'guard',
    behavior: 'chaser',
    label: '禁军',
  },
};

/** 第 3 只起顶上来的人多幻影：数值压低，别让 4 个满血御厨把玩家秒了。 */
const SHADE_PHANTOM: EnemyTemplate = {
  type: 'shade-phantom',
  name: '幻影·残影',
  hp: 18,
  level: 1,
  crit: 3,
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

  const kinds = input.kinds ?? [];
  const perType = new Map<string, number>();
  const makeEnemy = (index: number): BattleEnemySetup => {
    const kind = kinds[index];
    const template: EnemyTemplate | KindTemplate | undefined =
      index >= 2 || kind === undefined
        ? index === 0
          ? KIND_TEMPLATES.cook
          : index === 1
            ? KIND_TEMPLATES.helper
            : SHADE_PHANTOM
        : KIND_TEMPLATES[kind];
    const chosen = template ?? SHADE_PHANTOM;
    const seq = (perType.get(chosen.type) ?? 0) + 1;
    perType.set(template.type, seq);
    return {
      id: `${chosen.type}#${seq}`,
      codexId: chosen.type,
      name: chosen.name,
      hp: chosen.hp,
      level: chosen.level,
      crit: chosen.crit,
      atk: chosen.atk,
      spd: chosen.spd,
      ...(chosen.defense === undefined ? {} : { defense: chosen.defense }),
      ...(chosen.dodge === undefined ? {} : { dodge: chosen.dodge }),
      skills: chosen.skills,
      art: chosen.art,
      behavior: chosen.behavior,
    };
  };

  const all = Array.from({ length: group.total }, (_value, index) => makeEnemy(index));
  const field = all.slice(0, group.field);
  const reserve = all.slice(group.field);

  return {
    id: CH01_KITCHEN_BATTLE_ID,
    title: '御膳房 · 惊动',
    arena: 'kitchen',
    party: input.party ? [...input.party] : defaultParty(),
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
