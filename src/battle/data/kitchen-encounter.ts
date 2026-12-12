import type { BattleEnemySetup, BattleSetup } from '../types';
import { BATTLE_FIELD_CAP, battleGroupFromChasers } from '../../map/core/alarm';
import {
  CH01_KITCHEN_BATTLE_ID,
  CH01_KITCHEN_BATTLE_TITLE,
  KITCHEN_DEFEAT,
  KITCHEN_ENEMY_TEMPLATES,
  uniqueEnemyNames,
  KITCHEN_SHADE_PHANTOM,
  KITCHEN_VICTORY,
  type KitchenEnemyKind,
  type KitchenEnemyTemplate,
} from './kitchen-battle';
import { defaultParty } from './party';

export type { KitchenEnemyKind } from './kitchen-battle';

export interface KitchenEncounterInput {
  /** 同时追击你的怪数量（至少 1）。 */
  readonly chasers: number;
  /**
   * 参战来源的 kinds（第一个 = 你主动攻击的那只 / 贴你的那只）。
   * 省略时按老的「御厨 + 帮厨」兜底。
   */
  readonly kinds?: readonly KitchenEnemyKind[];
  /**
   * 先手（判定真值 `src/map/core/stealth.ts` 的 `resolveEngagement()`）：
   * 「?」或正面主动攻击 = `party`；「!」追击中主动攻击 = `null`（按速度）；
   * 被追到 = `enemy`；背刺成功根本不进战斗（不存在这个字段）。
   */
  readonly initiative?: 'party' | 'enemy' | null;
  /**
   * 这场是不是「被追击进入」的（2026-12-12 邮件 uid=257）；
   * 只影响战斗曲（《梁上君子 · 追击》），与先手 `initiative` 无关。
   */
  readonly chase?: boolean;
  /** 场上同时最多几只；省略 4。 */
  readonly fieldCap?: number;
  /** 玩家队伍；省略 = Lv.1 默认队伍（预览/测试用）。 */
  readonly party?: readonly import('../types').BattlePartySetup[];
}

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
    const template: KitchenEnemyTemplate | undefined =
      index >= 2 || kind === undefined
        ? index === 0
          ? KITCHEN_ENEMY_TEMPLATES.cook
          : index === 1
            ? KITCHEN_ENEMY_TEMPLATES.helper
            : KITCHEN_SHADE_PHANTOM
        : KITCHEN_ENEMY_TEMPLATES[kind];
    const chosen = template ?? KITCHEN_SHADE_PHANTOM;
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
    title: CH01_KITCHEN_BATTLE_TITLE,
    arena: 'kitchen',
    party: input.party ? [...input.party] : defaultParty(),
    // 敌人初始站位只在「中间七个点位」内随机（`MIDDLE_SEVEN_SLOTS`），
    // 四角排除——2026-12-05 邮件 240：怪被撒到四角时开局会变成角落罚站。
    enemySpawn: 'middle-seven',
    enemies: field,
    ...(reserve.length > 0 ? { reserve } : {}),
    ...(input.initiative ? { initiative: input.initiative } : {}),
    ...(input.chase ? { chase: true } : {}),
    intro: {
      badge: 'ENCOUNTER / DREAM',
      title: CH01_KITCHEN_BATTLE_TITLE,
      // 同名幻影去重：两只御厨只写一次（用户 2026-12-05：「目标里重复的删掉」）。
      target: uniqueEnemyNames(field.map((enemy) => enemy.name)),
      // 卡片只留目标：介绍与操作说明按用户要求删掉（2026-12-05）。
      lines: [],
      ruleText: '',
    },
    victory: KITCHEN_VICTORY,
    defeat: KITCHEN_DEFEAT,
  };
}
