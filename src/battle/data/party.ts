import type { BattlePartySetup } from '../types';
import { activeCritBonus } from '../../rpg/items';
import { effectiveSkillIds, statsForRun, starterRun, type RunStateV1 } from '../../rpg/run-state';
import { PLAYER_SKILL_BASIC } from './skills';
import { templateFor } from '../../rpg/characters';

/**
 * RunState → 战斗队伍。
 *
 * 玩家战斗数值只从这里来：等级换属性、当前 HP 延续、活跃 buff 加暴击。
 * 场景不得再手写 hp/atk/crit。
 */
export function buildPartyFromRun(
  run: RunStateV1,
  options: { readonly slot?: BattlePartySetup['slot']; readonly includeBasic?: boolean } = {},
): BattlePartySetup[] {
  const critBonus = activeCritBonus(run.activeBuffs);
  return run.party.map((character, index) => {
    const stats = statsForRun(run, character);
    // 存档技能 + 心图解禁技能（例如「破釜突刺」）：去重、保持顺序；普通攻击仍由这里补最前。
    const skills = [...new Set([
      ...(options.includeBasic === false ? [] : [PLAYER_SKILL_BASIC]),
      ...effectiveSkillIds(character).filter(
        (id) => options.includeBasic !== false || id !== PLAYER_SKILL_BASIC,
      ),
    ])];
    return {
      id: character.id,
      name: templateFor(character.id)?.name ?? character.id,
      hp: Math.max(1, Math.min(stats.hp, character.hp)),
      maxHp: stats.hp,
      level: character.level,
      atk: stats.atk,
      defense: stats.defense,
      dodge: stats.dodge,
      crit: stats.crit + critBonus,
      spd: stats.spd,
      willMax: stats.willpower,
      skills,
      skillLevels: character.skillLevels,
      ...(options.slot !== undefined && index === 0 ? { slot: options.slot } : {}),
    };
  });
}

/** 预览 / 静态数据用：Lv.1 新周目。 */
export function defaultParty(slot: BattlePartySetup['slot'] = 'left'): BattlePartySetup[] {
  return buildPartyFromRun(starterRun(), { slot });
}

/** 第一场剧情战：没有「解」，连普通攻击也不能用。 */
export function firstBattleParty(): BattlePartySetup[] {
  return buildPartyFromRun(starterRun(), { slot: 'left', includeBasic: false }).map((unit) => ({
    ...unit,
    skills: [],
    willMax: 0,
  }));
}
