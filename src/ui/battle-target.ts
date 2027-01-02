import { isSlotOccupied, type PlayerAttackPreview } from '../battle/core/battle';
import { adjacentSlots, slotLabel } from '../battle/core/slots';
import { resolveSkill } from '../battle/data/skills';
import type { BattleState, BattleUnit } from '../battle/types';
import { FLOUR_CRIT_DOWN, flourDamage, ITEM_DEFS } from '../rpg/items';

/** 技能预计值沿用未暴击、未闪避的攻击预览（已按实际承伤者计算）。未知目标只展示机制。 */
export function attackHint(
  state: BattleState, target: BattleUnit, preview: PlayerAttackPreview, known: boolean,
): string {
  const skill = resolveSkill(preview.skillId);
  const pierce = preview.backstab && skill.backstabDefensePierce === 0.5;
  // 帝心所钟代承时，真正受击的是承伤者（preview.targetId / preview.targetSlot），
  // 落点空位必须按承伤者的点位算，不能按所选蒋妃的邻格算。
  const landingSlot = preview.targetSlot ?? target.slot;
  const landing = !preview.backstab && skill.postHitMove === 'near-target' &&
    adjacentSlots(landingSlot).some(slot => slot !== preview.from && !isSlotOccupied(state, slot));
  const effect = landing ? '命中后可选落点' : '留在原地';
  const bonus = preview.backstab ? (pierce ? '背袭穿半防 · ' : '背袭 · ') : '';
  if (preview.guardSwappedFrom !== undefined) {
    // 防御协议：落盘结算的承伤者是换位后的守卫（preview.targetId / targetSlot），
    // 点位/背袭/预计伤害都按守卫算，提示里也要点名真正挨打的那只。
    const receiverId = preview.targetId ?? preview.redirectedTo;
    const receiver = (receiverId ? state.enemies.find(unit => unit.id === receiverId) : undefined) ?? target;
    const receiverSlot = preview.targetSlot ?? receiver.slot;
    return `防御协议：由 ${receiver.name}（${slotLabel(receiverSlot)}）代承 · ${bonus}${effect}${known ? ` · 预计 ${preview.amount} 伤害` : ''}`;
  }
  if (preview.redirectedFrom !== undefined) {
    const receiverId = preview.targetId ?? preview.redirectedTo;
    const receiver = (receiverId ? state.enemies.find(unit => unit.id === receiverId) : undefined) ?? target;
    const receiverSlot = preview.targetSlot ?? receiver.slot;
    return `帝心所钟：由 ${receiver.name}（${slotLabel(receiverSlot)}）代承 · ${bonus}${effect}${known ? ` · 预计 ${preview.amount} 伤害` : ''}`;
  }
  return `${target.name} · ${bonus}${effect}${known ? ` · 预计 ${preview.amount} 伤害` : ''}`;
}

/**
 * 粉包只扣剩余暴击点，伤害与结算共用平减及防御公式。
 * 传入 `redirectFromName`（原目标名，如「蒋妃」）时，`target` 应为代承者：
 * 暴击扣减与预计伤害全部按代承者算，并在提示中点明代承者。
 */
export function flourHint(actor: BattleUnit, target: BattleUnit, known: boolean, redirectFromName?: string): string {
  const amount = known ? ` · 预计 ${flourDamage(actor.atk, target.defense, target.guarding)} 伤害` : '';
  const down = Math.min(target.crit, FLOUR_CRIT_DOWN);
  const effect = down ? `暴击点 −${down}` : '暴击点已为 0';
  if (redirectFromName !== undefined) {
    return `帝心所钟：由 ${target.name} 代承 · ${effect}${amount}`;
  }
  return `${ITEM_DEFS.flour.name} → ${target.name} · ${effect}${amount}`;
}
