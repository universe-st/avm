import { maxHpForCharacter, type RunStateV1 } from '../../rpg/run-state';
import { CHIP_ITEM_ID } from '../../rpg/items';
import { applyDrops } from '../../rpg/drops';
import type { BattleActionResult, BattleEvent, BattleSetup, BattleState } from '../types';
import { settleBattleRetreat } from './retreat-settlement';
import { facingFromPoints, pointDistance, SLOT_ORDER } from './slots';
import { resolveSkill } from '../data/skills';

/** 记录的是这一场真正命中了精英，不读跨档图鉴的已知标志。 */
export function hitElite(events: readonly BattleEvent[], eliteId: string): boolean {
  return events.some((event) =>
    (event.kind === 'item-attack' || (event.kind === 'attack' && !event.dodged)) && event.targetId === eliteId,
  );
}

/** 终结技是剧情动作，不改变行动次数；复用正常 dodge + enemy-skill 配对与 65% 出手时机。 */
export function planExtremeDodge(state: BattleState, setup: BattleSetup): BattleActionResult {
  const rules = setup.extraction;
  const player = state.party[0];
  const boss = state.enemies.find(unit => unit.id === rules?.eliteId);
  if (!rules || !player || !boss || state.phase !== 'extract') return { state, events: [] };
  const occupied = new Set([...state.party, ...state.enemies].filter(unit => unit.hp > 0).map(unit => unit.slot));
  const landing = SLOT_ORDER.filter(slot => !occupied.has(slot) && pointDistance(player.slot, slot) === 2)
    .sort((a, b) => pointDistance(boss.slot, b) - pointDistance(boss.slot, a))[0];
  if (!landing) return { state, events: [] };
  const skill = resolveSkill(rules.finisherSkillId);
  const facing = facingFromPoints(boss.slot, player.slot);
  return {
    state: {
      ...state,
      party: state.party.map(unit => unit.id === player.id ? { ...unit, slot: landing, guarding: false } : unit),
      enemies: state.enemies.map(unit => unit.id === boss.id ? { ...unit, facing } : unit),
    },
    events: [
      { kind: 'enemy-face', actorId: boss.id, facing, reason: 'aim', text: '双锯锁定周全。' },
      {
        kind: 'dodge', actorId: player.id, attackerId: boss.id, skillId: skill.id,
        from: player.slot, to: landing, aoe: true, text: '本能极限闪避！',
      },
      {
        kind: 'enemy-skill', actorId: boss.id, targetId: player.id, targetSlot: player.slot,
        skillId: skill.id, skillName: skill.name, from: boss.slot, aim: player.slot, facing,
        hitSlots: SLOT_ORDER, hit: false, amount: 0, targetHp: player.hp, aoe: true, dodged: true,
        text: '绝命双锯落空！',
      },
    ],
  };
}

/** 每场均结算消耗和满血，只有奖励跨场次去重；同场保存重试由场景复用该结果。 */
export function settleYangxinExtraction(run: RunStateV1, state: BattleState): RunStateV1 {
  if (state.phase !== 'extract') return run;
  const record = run.maps?.yangxinExtraction;
  const rewarded = record && typeof record === 'object' && 'rewarded' in record && record.rewarded === true;
  const settled = settleBattleRetreat(run, state);
  const recovered = {
    ...settled,
    maps: { ...settled.maps, yangxinExtraction: { rewarded: true } },
    party: settled.party.map(character => ({ ...character, hp: maxHpForCharacter(settled, character) })),
  };
  return rewarded ? recovered : applyDrops(recovered, {
    fragments: { 'virtue.brave.crystal': 1 }, items: { [CHIP_ITEM_ID]: 2 },
  });
}
