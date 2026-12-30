import type { BattleEnemySetup } from '../types';
import { CINING_ENEMY_TEMPLATES, type CiningEnemyTemplate } from './cining-battle';
import { JIANGFEI_SKILLS } from './skills';

/**
 * 坤宁宫战斗的共享配置（2026-12-29）。
 *
 * 分工与慈宁宫/御膳房一致：数值模板、id、文案只在这里写一份，静态预览 setup 与动态编制
 * （`kunning-encounter.ts`）、Boss/Gate setup 全部引用这里，不在场景另抄。
 *
 * 三条只属于坤宁宫的规矩：
 * 1. 普通遭遇只用 `eunuch`（太监·幻影）/ `guard`（金吾卫，codexId `guard-cining`）两类；
 * 2. 养心殿偏门突围战与蒋妃 Boss 战禁止矿工蚀变（`noInfiltration: true`）；
 * 3. 蒋妃 `codexId = 'jiangfei'`，固定 `right` 点位端坐，数值 120/10/4/7/0/5。
 */

export const CH01_KUNNING_BATTLE_ID = 'battle.ch01.kunning';
export const CH01_KUNNING_GATE_BATTLE_ID = 'battle.ch01.kunning.gate';
export const CH01_KUNNING_BOSS_BATTLE_ID = 'battle.ch01.kunning.boss';

export const CH01_KUNNING_BATTLE_TITLE = '坤宁宫 · 惊动';
export const CH01_KUNNING_GATE_BATTLE_TITLE = '养心殿偏门 · 突围';
export const CH01_KUNNING_BOSS_BATTLE_TITLE = '坤宁宫 · 心防';

/** 坤宁宫普通遭遇允许出现的敌人种类（探索侧 `battleKind` 同一套字面量）。 */
export type KunningEnemyKind = 'eunuch' | 'guard';

/** 金吾卫的图鉴 / 掉落类型 id（沿用慈宁宫，独立于御膳房禁军 `guard-phantom`）。 */
export const KUNNING_GUARD_CODEX_ID = 'guard-cining';
/** 太监·幻影的图鉴 / 掉落类型 id（沿用御膳房/慈宁宫）。 */
export const KUNNING_EUNUCH_CODEX_ID = 'eunuch-phantom';
/** 蒋妃（Boss）的图鉴类型 id。 */
export const JIANGFEI_CODEX_ID = 'jiangfei';

/** 金吾卫模板（48 HP / 12 ATK / 4 DEF / 13 SPD / 1 DODGE / 8 CRIT，chaser）。 */
export const KUNNING_GUARD_TEMPLATE: CiningEnemyTemplate = CINING_ENEMY_TEMPLATES.guard;
/** 太监·幻影模板（38 HP / 10 ATK / 3 DEF / 12 SPD / 2 DODGE / 8 CRIT，chaser）。 */
export const KUNNING_EUNUCH_TEMPLATE: CiningEnemyTemplate = CINING_ENEMY_TEMPLATES.eunuch;

export const KUNNING_ENEMY_TEMPLATES: Readonly<Record<KunningEnemyKind, CiningEnemyTemplate>> = {
  eunuch: KUNNING_EUNUCH_TEMPLATE,
  guard: KUNNING_GUARD_TEMPLATE,
};

/**
 * 蒋妃模板：120 HP / ATK 10 / DEF 4 / SPD 7 / DODGE 0 / CRIT 5，stationary，art `jiangfei`。
 * 三个技能：帝心所钟（被动）/ 爱妃懿旨（召唤）/ 凤袖斥退（自卫）。
 */
export const JIANGFEI_ENEMY_TEMPLATE: CiningEnemyTemplate = {
  type: JIANGFEI_CODEX_ID,
  name: '蒋妃',
  hp: 120,
  level: 6,
  crit: 5,
  atk: 10,
  spd: 7,
  defense: 4,
  dodge: 0,
  skills: [...JIANGFEI_SKILLS],
  art: 'jiangfei',
  behavior: 'stationary',
};

/** 蒋妃 Boss 规则（`BattleSetup.bossRules`）。 */
export const KUNNING_BOSS_RULES = {
  bossCodexId: 'jiangfei',
  summonSkillId: 'jiangfei.yizhi',
  summonThreshold: 3,
  summonCooldown: 2,
} as const;

/** 突围战「重重护驾」规则（`BattleSetup.guardReinforce`）。 */
export const KUNNING_GUARD_REINFORCE = {
  templateCodexId: 'guard-cining',
  cap: 4,
  everyActions: 2,
  retreatAfterActions: 4,
  retreatWhenFull: true,
} as const;

/** Boss 固定掉落：幸福的凝珠 ×1 + 识能碎屑 ×3（`dropsForEnemy('jiangfei')` 同口径）。 */
export const KUNNING_BOSS_FIXED_DROPS = {
  fragmentId: 'emo.happy.bead',
  fragmentCount: 1,
  chips: 3,
} as const;

/** 突围战撤退提示（`phase='retreat'` 时写入日志与 `retreat` 事件）。 */
export const KUNNING_GATE_RETREAT_TEXT = '增援越聚越多——周全见好就收，抽身撤离。';
/** 突围战清空金吾卫缺口撤退提示（场上无存活金吾卫、尚未补回时触发）。 */
export const KUNNING_GATE_GAP_RETREAT_TEXT = '缺口出现，趁现在撤！';

/** 普通遭遇胜负文案。 */
export const KUNNING_VICTORY = {
  text: '前庭重归寂静。',
  lines: ['幻影散尽，池边的水声又清晰起来。'],
} as const;

export const KUNNING_DEFEAT = {
  text: '你被按倒在青砖上。',
  lines: ['眼前一黑。', '（从最近的落脚处再来一次。）'],
} as const;

/** 突围战（不判战败、撤退不走 defeat 结算）的兜底文案。 */
export const KUNNING_GATE_VICTORY = {
  text: '借势撤出偏门。',
  lines: [],
} as const;

export const KUNNING_GATE_DEFEAT = {
  text: '被金吾卫按倒在地。',
  lines: ['眼前一黑。', '（退回南横街西侧，再来一次。）'],
} as const;

/** 蒋妃 Boss 胜负文案（契约指定）。 */
export const KUNNING_BOSS_VICTORY = {
  text: '心防散尽。',
  lines: ['朱门洞开，四道引泉清流正汇入莲池。'],
} as const;

export const KUNNING_BOSS_DEFEAT = {
  text: '被凤袖扫落在地。',
  lines: ['眼前一黑。', '（回到前庭泉池旁，再来一次。）'],
} as const;

/** 静态场景配置里把模板扩成显式点位的 `BattleEnemySetup`（保留模板全部数值字段）。 */
export function kunningEnemyFromTemplate(
  template: CiningEnemyTemplate,
  id: string,
  slot?: BattleEnemySetup['slot'],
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
    skills: [...template.skills],
    art: template.art,
    behavior: template.behavior,
    ...(slot === undefined ? {} : { slot }),
  };
}

export { uniqueEnemyNames } from './kitchen-battle';
