import type { BattleEnemySetup, BattleSetup, MinerInfiltration } from '../types';
import { battleRandom } from '../core/rng';
import { enemySetupFromTemplate } from './enemy-template';
import { isMinerSetup, MINER_UNIT_KINDS, MINER_UNIT_TEMPLATES } from './miner-units';

/**
 * 遭遇战开战时的「梦域幻影 → 矿工」蚀变（2026-12-28 用户拍板）。
 *
 * 口径：
 * - 只发生在御膳房 / 慈宁宫遭遇战（`arena: 'kitchen' | 'cining'`），金殿第一场剧情战不变；
 * - **每只梦域幻影独立掷骰**，概率按地图表（当前两图都是 10%，表驱动、以后可单独改）；
 * - 命中后三种普通矿工**等概率** 1/3（`MINER_UNIT_KINDS`）；
 * - 场上与援军都参与（在 `createBattle` 之前统一替换，同 seed 同输入必得同结果）；
 * - 实例 `id` 不变，名字 / codexId / art / 属性 / 技能 / 行为换成矿工模板；
 * - `intro.target` 保持原幻影名（由遭遇战构建器先算好），变化在开场卡关闭后才演出。
 */
export const MINER_INFILTRATION_RATES: Readonly<Record<'kitchen' | 'cining', number>> = {
  kitchen: 0.1,
  cining: 0.1,
};

/** 坤宁宫**普通遭遇**的矿工蚀变概率（突围战/Boss 战 `noInfiltration: true` 不参与）。 */
export const KUNNING_INFILTRATION_RATE = 0.1;

export interface MinerInfiltrationOptions {
  /** 覆盖地图概率（舞台预览用：1 = 强制全部变化，0 = 关闭）。 */
  readonly rate?: number;
}

function transformEnemy(
  setup: BattleSetup,
  enemy: BattleEnemySetup,
  seed: number,
  rate: number,
  infiltrations: MinerInfiltration[],
): BattleEnemySetup {
  if (isMinerSetup(enemy)) return enemy;
  const roll = battleRandom(seed, 0, `miner-infiltration:${setup.id}:${enemy.id}`);
  if (!(roll < rate)) return enemy;
  const kindRoll = battleRandom(seed, 0, `miner-infiltration-kind:${setup.id}:${enemy.id}`);
  const index = Math.min(MINER_UNIT_KINDS.length - 1, Math.floor(kindRoll * MINER_UNIT_KINDS.length));
  const kind = MINER_UNIT_KINDS[Math.max(0, index)]!;
  const template = MINER_UNIT_TEMPLATES[kind];
  const replacement = enemySetupFromTemplate(template, enemy.id);
  infiltrations.push({
    enemyId: enemy.id,
    kind,
    fromName: enemy.name,
    ...(enemy.codexId === undefined ? {} : { fromCodexId: enemy.codexId }),
    ...(enemy.art === undefined ? {} : { fromArt: enemy.art }),
  });
  return {
    ...replacement,
    ...(enemy.slot === undefined ? {} : { slot: enemy.slot }),
  };
}

/**
 * 纯函数：按 seed 在遭遇战 setup 上做蚀变替换。没有变化时原样返回（引用不变）。
 */
export function applyMinerInfiltration(
  setup: BattleSetup,
  seed: number,
  options: MinerInfiltrationOptions = {},
): BattleSetup {
  // 突围战 / 蒋妃 Boss 战明确禁止蚀变（2026-12-29）：原样返回、不产生 infiltrations。
  if (setup.noInfiltration === true) return setup;
  if (setup.arena !== 'kitchen' && setup.arena !== 'cining' && setup.arena !== 'kunning') {
    return setup;
  }
  const rate =
    options.rate ??
    (setup.arena === 'kunning'
      ? KUNNING_INFILTRATION_RATE
      : MINER_INFILTRATION_RATES[setup.arena]);
  if (!(rate > 0)) return setup;
  const infiltrations: MinerInfiltration[] = [];
  const enemies = setup.enemies.map((enemy) =>
    transformEnemy(setup, enemy, seed, rate, infiltrations),
  );
  const reserve = setup.reserve?.map((enemy) =>
    transformEnemy(setup, enemy, seed, rate, infiltrations),
  );
  if (infiltrations.length === 0) return setup;
  return {
    ...setup,
    enemies,
    ...(reserve === undefined ? {} : { reserve }),
    infiltrations: [...(setup.infiltrations ?? []), ...infiltrations],
  };
}
