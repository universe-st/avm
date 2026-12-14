import { UI_ICON_KEYS } from '../assets/keys';
import { getSkill, PLAYER_SKILL_BASIC, PLAYER_SKILL_JIELITUSI } from '../battle/data/skills';

/** 技能窗只描述招式，不读敌人或预估伤害。费用和禁用共用一份差额。 */
export function battleSkillCard(id: string, will: number) {
  const skill = getSkill(id);
  const cost = skill?.willCost ?? 0;
  const missing = Math.max(0, cost - will);
  const thrust = id === PLAYER_SKILL_JIELITUSI;
  return {
    id,
    name: skill?.name ?? id,
    icon: thrust ? UI_ICON_KEYS.backstab : UI_ICON_KEYS.attack,
    badge: `◆ 意志 ${cost}${missing ? ` · 还缺 ${missing} 点` : ''}`,
    disabled: missing > 0,
    traits: thrust ? '单体 · 相邻 · 位移' : '单体 · 相邻',
    desc: thrust
      ? '非背袭命中后可选落点。\n背袭无视一半防御，留在原地。'
      : id === PLAYER_SKILL_BASIC ? '原地攻击，威力低于解离突刺。' : skill?.desc ?? '',
  };
}

export type BattleSkillCard = ReturnType<typeof battleSkillCard>;
