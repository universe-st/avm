import { UI_ICON_KEYS } from '../assets/keys';
import { getSkill, PLAYER_SKILL_BASIC, PLAYER_SKILL_JIELITUSI, PLAYER_SKILL_POFU } from '../battle/data/skills';

/**
 * 带位移的玩家突刺：解离突刺与心图解禁的破釜突刺。
 *
 * 两者机制同路（位置判定 / 背袭穿半防 / 非背袭落点），卡片图标与特性行共用一份，
 * 说明文案各用各的（破釜突刺的说明在技能表里，已按玩家语气写好）。
 */
const DASH_SKILLS: ReadonlySet<string> = new Set([PLAYER_SKILL_JIELITUSI, PLAYER_SKILL_POFU]);

/** 技能窗只描述招式，不读敌人或预估伤害。费用和禁用共用一份差额。 */
export function battleSkillCard(id: string, will: number) {
  const skill = getSkill(id);
  const cost = skill?.willCost ?? 0;
  const missing = Math.max(0, cost - will);
  const thrust = id === PLAYER_SKILL_JIELITUSI;
  const dash = DASH_SKILLS.has(id);
  return {
    id,
    name: skill?.name ?? id,
    icon: dash ? UI_ICON_KEYS.thrust : UI_ICON_KEYS.attack,
    badge: `◆ 意志 ${cost}${missing ? ` · 还缺 ${missing} 点` : ''}`,
    disabled: missing > 0,
    traits: dash ? '单体 · 相邻 · 位移' : '单体 · 相邻',
    desc: thrust
      ? '非背袭命中后可选落点。\n背袭无视一半防御，留在原地。'
      : id === PLAYER_SKILL_BASIC ? '原地攻击，威力低于解离突刺。' : skill?.desc ?? '',
  };
}

export type BattleSkillCard = ReturnType<typeof battleSkillCard>;
