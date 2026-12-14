import { isSlotOccupied, type PlayerAttackPreview } from '../battle/core/battle';
import { adjacentSlots } from '../battle/core/slots';
import { resolveSkill } from '../battle/data/skills';
import type { BattleState, BattleUnit } from '../battle/types';
import { FLOUR_CRIT_DOWN, flourDamage, ITEM_DEFS } from '../rpg/items';

/** 技能预计值沿用未暴击、未闪避的攻击预览。未知目标只展示机制。 */
export function attackHint(
  state: BattleState, target: BattleUnit, preview: PlayerAttackPreview, known: boolean,
): string {
  const skill = resolveSkill(preview.skillId);
  const pierce = preview.backstab && skill.backstabDefensePierce === 0.5;
  const landing = !preview.backstab && skill.postHitMove === 'near-target' &&
    adjacentSlots(target.slot).some(slot => slot !== preview.from && !isSlotOccupied(state, slot));
  const effect = landing ? '命中后可选落点' : '留在原地';
  const bonus = preview.backstab ? (pierce ? '背袭穿半防 · ' : '背袭 · ') : '';
  return `${target.name} · ${bonus}${effect}${known ? ` · 预计 ${preview.amount} 伤害` : ''}`;
}

/** 粉包只扣剩余暴击点，伤害与结算共用平减及防御公式。 */
export function flourHint(actor: BattleUnit, target: BattleUnit, known: boolean): string {
  const amount = known ? ` · 预计 ${flourDamage(actor.atk, target.defense, target.guarding)} 伤害` : '';
  const down = Math.min(target.crit, FLOUR_CRIT_DOWN);
  const effect = down ? `暴击点 −${down}` : '暴击点已为 0';
  return `${ITEM_DEFS.flour.name} → ${target.name} · ${effect}${amount}`;
}
