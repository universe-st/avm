import type { BattleEnemySetup } from '../types';
import { COOK_SKILLS, EUNUCH_SKILLS, GUARD_SKILLS } from './skills';

/**
 * 御膳房遭遇战的共享配置：id、敌人模板、开场/胜负文案。
 *
 * 静态预览（`ch01-kitchen.ts`，舞台 `?stage=battle.ch01.kitchen`）与
 * 动态编制（`kitchen-encounter.ts`，按追击数生成怪）必须用同一份数值/文案，
 * 否则「预览里打的是御厨、正式流程里打的是太监」这类偏差会悄悄出现。
 */

export const CH01_KITCHEN_BATTLE_ID = 'battle.ch01.kitchen';
export const CH01_KITCHEN_BATTLE_TITLE = '御膳房 · 惊动';

export type KitchenEnemyKind = 'cook' | 'helper' | 'eunuch' | 'guard';

/** 敌人模板：不含 id / slot / codexId，由使用方补齐。 */
export interface KitchenEnemyTemplate {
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
  readonly art: BattleEnemySetup['art'];
  readonly behavior: BattleEnemySetup['behavior'];
}

/**
 * 四种来源的战斗模板。
 *
 * - 数值：御厨/帮厨沿用原双怪；太监/禁军与厨子同一套数值（只换招式名），不引入新的平衡风险。
 * - `art`：cook/helper 用厨子八向；eunuch/guard 用 `ch01.kitchen` 里同名的八向静态。
 */
export const KITCHEN_ENEMY_TEMPLATES: Readonly<Record<KitchenEnemyKind, KitchenEnemyTemplate>> = {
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
  },
};

/** 第 3 只起顶上来的人多幻影：数值压低，别让 4 个满血御厨把玩家秒了。 */
export const KITCHEN_SHADE_PHANTOM: KitchenEnemyTemplate = {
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

/**
 * 御膳房遭遇战开场卡的目标行（2026-12-05 用户要求）。
 *
 * 原来这里还有一段世界观介绍（「它是梦里的人，被惊醒时会露出铁皮」）和一段操作说明
 * （「点攻击选技能……背袭无视一半防御」）。用户要求：介绍与操作说明都删掉，
 * 只留「目标」一行；同名幻影**去重**（两只御厨只写一个，别写成「御厨·幻影 / 御厨·幻影」）。
 *
 * 规则说明改在屏幕上教（按钮上的文字 + 面板里的目标标红），卡片不再背课文。
 */
export function uniqueEnemyNames(names: readonly string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of names) {
    const key = name.trim();
    if (key === '' || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out.join(' / ');
}

export const KITCHEN_VICTORY = {
  text: '幻影散尽。',
  lines: ['幻影碎成齑粉，飘回这一夜的梦里。', '灶房重新安静下来。'],
} as const;

export const KITCHEN_DEFEAT = {
  text: '你被按进了滚烫的灶台。',
  lines: ['眼前一黑。', '（从最近的落脚处再来一次。）'],
} as const;
