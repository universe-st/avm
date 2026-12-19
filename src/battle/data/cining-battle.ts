import type { BattleEnemySetup } from '../types';
import { KITCHEN_ENEMY_TEMPLATES, uniqueEnemyNames } from './kitchen-battle';

/**
 * 慈宁宫遭遇战的共享配置（2026-12-19 C3）。
 *
 * 与御膳房的分工相同：**静态舞台预览**（`ch01-cining.ts`，`?stage=battle.ch01.cining`）
 * 与**动态编制**（`cining-encounter.ts`，按追击数生成怪）必须用同一份数值/文案，
 * 否则「预览里打的是禁军、正式流程里打的是别的」这类偏差会悄悄出现。
 *
 * 两条只属于慈宁宫的规矩：
 * 1. **场上只允许两种敌人**：`eunuch`（太监·幻影）与 `guard`（金吾卫·矿工伪造）。
 *    不许出现厨子 / 帮厨 / 残影——那些是御膳房幻影的编制，带进慈宁宫就是串味。
 * 2. **金吾卫是独立身份**：八向与数值沿用禁军（`KITCHEN_ENEMY_TEMPLATES.guard`），
 *    但 `codexId` / 名字 / 掉落各是各的（`guard-forged`）。它同时是本区**首次可获得的品格碎片来源**
 *    （矿工伪造的“人”留下的是勤奋），所以档位按普通怪降到**残片**，而不是矿工本体的结晶。
 */

export const CH01_CINING_BATTLE_ID = 'battle.ch01.cining';
export const CH01_CINING_BATTLE_TITLE = '慈宁宫 · 惊动';

/** 慈宁宫战斗里允许出现的敌人种类（探索侧 `battleKind` 同一套字面量）。 */
export type CiningEnemyKind = 'eunuch' | 'guard';

/**
 * 持钥金吾卫在地图上的**稳定巡逻 id**（C1 的 `PatrolDef.id`）。
 *
 * 钥匙归属按 id 判，不按 kind 判：东院两只金吾卫只有挂双齿铜钥的那只算持有者，
 * 打倒另一只**不给**钥匙（`docs/PLAN-CINING-PALACE.md` §4.1）。
 */
export const CINING_KEY_HOLDER_ID = 'key';

/** 金吾卫（矿工伪造）的图鉴 / 掉落类型 id：与 `guard-phantom`（禁军·幻影）刻意分开。 */
export const CINING_GUARD_CODEX_ID = 'guard-forged';

/** 敌人模板：不含 id / slot / codexId，由使用方补齐。 */
export interface CiningEnemyTemplate {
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

const EUNUCH_BASE = KITCHEN_ENEMY_TEMPLATES.eunuch;
const GUARD_BASE = KITCHEN_ENEMY_TEMPLATES.guard;

/**
 * 两种敌人的战斗模板。
 *
 * - 太监：**整份沿用**御膳房 `eunuch-phantom`（同一个敌人，图鉴与掉落都该并成一条）；
 * - 金吾卫：数值与八向沿用禁军，但换独立的 `type`（图鉴）/ 名字；体力、攻击、速度、防御、
 *   闪避、招式一个字都没改——「沿用原始数值」是数据保证，不是靠人记住。
 */
export const CINING_ENEMY_TEMPLATES: Readonly<Record<CiningEnemyKind, CiningEnemyTemplate>> = {
  eunuch: { ...EUNUCH_BASE },
  guard: { ...GUARD_BASE, type: CINING_GUARD_CODEX_ID, name: '金吾卫（矿工伪造）' },
};

/**
 * 开场卡目标行（与御膳房同一条规矩：只留目标，同名幻影去重）。
 *
 * 正式战斗是动态编制（2×追击数），所以目标行由 `cining-encounter.ts` 用 `uniqueEnemyNames()`
 * 从**场上**敌人算；这里只导出同一个函数引用，避免两边各写一份去重。
 */
export { uniqueEnemyNames };

/**
 * 胜负文案。
 *
 * 本区**没有新剧情**（`docs/PLAN-CINING-PALACE.md` 开篇）：这里只写状态，不写对白、不写旁白
 * 推进。文案保持「一句结果 + 一句环境」，与御膳房同构，不在战斗卡里塞故事。
 */
export const CINING_VICTORY = {
  text: '庭院重归寂静。',
  lines: ['幻影散尽，青砖上只剩一圈没化开的白。'],
} as const;

export const CINING_DEFEAT = {
  text: '你被按倒在青砖上。',
  lines: ['眼前一黑。', '（从最近的落脚处再来一次。）'],
} as const;
