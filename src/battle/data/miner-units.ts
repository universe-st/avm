import type { BattleBehavior, BattleEnemySetup, EnemyArtId, MinerUnitKind } from '../types';
import { MINER_GUARD_SKILLS, MINER_PATROL_SKILLS, MINER_SKILLS } from './skills';

/**
 * 三种「普通矿工」的战斗模板（遭遇战蚀变的落点）。
 *
 * - `clear` 是**遭遇战版**的矿工·清除单元：按 2026-12-28 用户拍板，
 *   「遭遇战里的矿工·清除单元削弱至和别的普通矿工一个水准」。金殿第一场的剧情战
 *   仍然用它自己的 `CH01_FIRST_BATTLE`（120 HP / 16 攻 / 20 速），不走这张表。
 * - `patrol` / `guard` 是新增的两个普通矿工单位。
 */
export interface MinerUnitTemplate {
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
  readonly art: EnemyArtId;
  readonly behavior: BattleBehavior;
}

export const MINER_UNIT_TEMPLATES: Readonly<Record<MinerUnitKind, MinerUnitTemplate>> = {
  clear: {
    type: 'miner.clear-unit',
    name: '矿工·清除单元',
    hp: 72,
    level: 4,
    crit: 5,
    atk: 12,
    spd: 14,
    defense: 4,
    dodge: 0,
    skills: [...MINER_SKILLS],
    art: 'miner',
    behavior: 'chaser',
  },
  patrol: {
    type: 'miner.patrol-unit',
    name: '矿工·巡逻单元',
    hp: 60,
    level: 4,
    crit: 8,
    atk: 11,
    spd: 16,
    defense: 3,
    dodge: 3,
    skills: [...MINER_PATROL_SKILLS],
    art: 'miner-patrol',
    behavior: 'chaser',
  },
  guard: {
    type: 'miner.guard-unit',
    name: '矿工·守卫单元',
    hp: 78,
    level: 4,
    crit: 5,
    atk: 12,
    spd: 11,
    defense: 5,
    dodge: 0,
    skills: [...MINER_GUARD_SKILLS],
    art: 'miner-guard',
    behavior: 'chaser',
  },
};

/** 等概率抽取顺序（也是「已是矿工」判定的 codexId 真值来源）。 */
export const MINER_UNIT_KINDS: readonly MinerUnitKind[] = ['clear', 'patrol', 'guard'];

export function isMinerSetup(setup: Pick<BattleEnemySetup, 'codexId' | 'id' | 'art'>): boolean {
  if (setup.art === 'miner' || setup.art === 'miner-patrol' || setup.art === 'miner-guard') return true;
  const codex = setup.codexId ?? setup.id;
  return MINER_UNIT_KINDS.some((kind) => MINER_UNIT_TEMPLATES[kind].type === codex);
}
