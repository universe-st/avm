import { describe, expect, it } from 'vitest';
import type { BattleSetup, BattleState, SlotId } from '../src/battle/types';
import {
  applyBattleAction,
  createBattle,
  previewPlayerAttack,
  startNextTurn,
} from '../src/battle/core/battle';
import { planEnemyIntents } from '../src/battle/core/ai';
import { GUARD_PROTOCOL_CHANCE, GUARD_PROTOCOL_SKILL_ID } from '../src/battle/core/guard-protocol';
import { buildPreviewState } from '../src/battle/core/preview';
import { battleRandom } from '../src/battle/core/rng';
import { adjacentSlots, isAdjacentSlot } from '../src/battle/core/slots';
import { buildCiningEncounter } from '../src/battle/data/cining-encounter';
import { buildKitchenEncounter } from '../src/battle/data/kitchen-encounter';
import { applyMinerInfiltration } from '../src/battle/data/miner-infiltration';
import { defaultParty } from '../src/battle/data/party';
import { PLAYER_SKILL_BASIC, PLAYER_SKILL_JIELITUSI } from '../src/battle/data/skills';
import { attackHint } from '../src/ui/battle-target';

/**
 * 邮件 uid=301：防御协议在**真实遭遇 / 真实 id / 真实 applyBattleAction 路径**上的回归。
 *
 * 1. 真实编制（`${type}#${seq}` + 玩家 `zhou-quan` + `player.basic/jielitusi`）：
 *    慈宁宫固定 seed=1 的金吾卫遭遇里 `guard-cining#2` 蚀变成矿工·守卫单元；
 *    普通攻击的 5 次机会掷骰恰好全部 ≥ 0.3 → 永不可见（固定 seed 属 #300 范围）；
 *    换成解离突刺（不同 skillId 进 key）同场就会触发。
 * 2. 真实 `previewPlayerAttack` 与 `applyBattleAction` 单一真值：
 *    会触发防御协议时，预计伤害 / 背袭 / 承伤者 / 落点必须按换位后的守卫算。
 * 3. 换位后 `state.intents` 同步到新站位（不再残留旧点位的命中/指向）。
 * 4. 真实遭遇大样本统计：机会触发率在 30% 附近；一次攻击最多一次换位。
 */

interface AttackRecord {
  readonly seq: number;
  readonly actorSlot: SlotId;
  readonly targetId: string;
  readonly targetSlot: SlotId;
  readonly guardId: string | null;
  readonly roll: number | null;
  /** 本次攻击是否应触发（按 guard id 升序逐只掷骰，首只 < 0.3 者换位）。 */
  readonly expectedSwap: boolean;
  readonly swapped: boolean;
  readonly attackTargetId: string | null;
  readonly attackTargetSlot: SlotId | null;
  readonly attackAmount: number | null;
  readonly attackBackstab: boolean | null;
}

interface BattleTrace {
  readonly phase: string;
  readonly attacks: readonly AttackRecord[];
  readonly opportunities: number;
  readonly swaps: number;
}

/** 目标身边 1 距离的存活守卫，按 id 升序（与 planGuardProtocolSwap 的掷骰顺序一致）。 */
function guardsOf(target: BattleState['enemies'][number], state: BattleState) {
  return state.enemies
    .filter(
      (unit) =>
        unit.hp > 0 &&
        unit.id !== target.id &&
        (unit.skillIds ?? []).includes(GUARD_PROTOCOL_SKILL_ID) &&
        isAdjacentSlot(unit.slot, target.slot),
    )
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function guardOf(target: BattleState['enemies'][number], state: BattleState) {
  return guardsOf(target, state)[0];
}

/** 真实还原核心流程：按速度跑条 → 玩家走位/攻击 → 敌方行动，走到底。 */
function runBattle(
  setup: BattleSetup,
  seed: number,
  skillId: string,
  options: { readonly durable?: boolean } = {},
): BattleTrace {
  let state = createBattle(setup, seed);
  if (options.durable) {
    // 统计用：不让任何一方中途倒下，换取更多真实攻击机会（判定逻辑不变）。
    state = {
      ...state,
      party: state.party.map((unit) => ({ ...unit, hp: 9999, maxHp: 9999, will: 99, willMax: 99 })),
      enemies: state.enemies.map((unit) => ({ ...unit, hp: 9999, maxHp: 9999 })),
    };
  }
  const attacks: AttackRecord[] = [];
  let opportunities = 0;
  let swaps = 0;
  let acted = 0;
  const maxActions = options.durable ? 120 : 240;
  while (acted < maxActions) {
    state = startNextTurn(state, setup).state;
    if (state.phase !== 'player' && state.phase !== 'enemy') break;
    const active = [...state.party, ...state.enemies].find((unit) => unit.id === state.activeId);
    if (!active) break;
    if (active.team === 'enemy') {
      const res = applyBattleAction(state, { kind: 'enemy-act' }, setup);
      state = res.state;
      acted += 1;
      continue;
    }
    const player = active;
    if (state.pendingMove) {
      const res = applyBattleAction(state, { kind: 'post-move', slot: player.slot }, setup);
      state = res.state;
      acted += 1;
      continue;
    }
    const attackable = state.enemies.filter(
      (unit) => unit.hp > 0 && isAdjacentSlot(player.slot, unit.slot),
    );
    if (attackable.length === 0) {
      const free = adjacentSlots(player.slot).filter(
        (slot) =>
          !state.party.some((unit) => unit.slot === slot) &&
          !state.enemies.some((unit) => unit.hp > 0 && unit.slot === slot),
      );
      if (free.length === 0) break;
      const best = free
        .map((slot) => ({
          slot,
          count: state.enemies.filter((unit) => isAdjacentSlot(slot, unit.slot)).length,
        }))
        .sort((a, b) => b.count - a.count || (a.slot < b.slot ? -1 : 1))[0]!;
      const res = applyBattleAction(state, { kind: 'move', slot: best.slot }, setup);
      if (res.events.length === 0) break;
      state = res.state;
      acted += 1;
      continue;
    }
    const guarded = attackable.filter((unit) => guardsOf(unit, state).length > 0);
    const target = guarded[0] ?? attackable[0]!;
    const guards = guardsOf(target, state);
    const guard = guards[0];
    const chosen = skillId === PLAYER_SKILL_JIELITUSI && player.will >= 1 ? skillId : PLAYER_SKILL_BASIC;
    const rolls = guards.map((unit) => ({
      id: unit.id,
      roll: battleRandom(
        state.seed,
        state.seq + 1,
        `guard-protocol:${unit.id}:${target.id}:${player.id}:${chosen}`,
      ),
    }));
    const roll = guard ? rolls[0]!.roll : null;
    const expectedSwap = rolls.some((entry) => entry.roll < GUARD_PROTOCOL_CHANCE);
    const preview = guard
      ? previewPlayerAttack(state, setup, chosen, target.id)
      : null;
    const res = applyBattleAction(
      state,
      { kind: 'attack', skillId: chosen, targetId: target.id },
      setup,
    );
    if (res.events.length === 0) break;
    const swapped = res.events.some((event) => event.kind === 'guard-swap');
    const attackEvent = res.events.find((event) => event.kind === 'attack');
    // 预览 vs 落地一致（只对存在相邻守卫的机会做严格比对，单源真值核心不变量）。
    if (guard && preview && attackEvent && attackEvent.kind === 'attack') {
      expect(preview.guardSwappedFrom !== undefined).toBe(swapped);
      expect(swapped).toBe(expectedSwap);
      expect(preview.targetId ?? target.id).toBe(attackEvent.targetId);
      expect(preview.targetSlot ?? target.slot).toBe(attackEvent.targetSlot);
      expect(preview.backstab).toBe(attackEvent.backstab);
      // 预览不预测暴击/闪避（既有口径）；未暴击未闪避时预计伤害必须与落地分毫不差。
      if (!attackEvent.dodged && attackEvent.crit !== true) {
        expect(preview.amount).toBe(attackEvent.amount);
      }
    }
    if (guard) opportunities += 1;
    if (swapped) swaps += 1;
    attacks.push({
      seq: state.seq + 1,
      actorSlot: player.slot,
      targetId: target.id,
      targetSlot: target.slot,
      guardId: guard?.id ?? null,
      roll,
      expectedSwap,
      swapped,
      attackTargetId: attackEvent?.kind === 'attack' ? attackEvent.targetId : null,
      attackTargetSlot: attackEvent?.kind === 'attack' ? attackEvent.targetSlot : null,
      attackAmount: attackEvent?.kind === 'attack' ? attackEvent.amount : null,
      attackBackstab: attackEvent?.kind === 'attack' ? attackEvent.backstab : null,
    });
    state = res.state;
    acted += 1;
  }
  return { phase: state.phase, attacks, opportunities, swaps };
}

describe('防御协议 · 真实遭遇链路（uid=301）', () => {
  const ciningGuardBase = () =>
    buildCiningEncounter({ chasers: 1, party: defaultParty('left'), kinds: ['guard'] });

  it('慈宁宫金吾卫遭遇（seed=1）：guard-cining#2 蚀变成矿工·守卫单元，且真实 id 带被动', () => {
    const setup = applyMinerInfiltration(ciningGuardBase(), 1, {});
    expect(setup.enemies.map((enemy) => enemy.id)).toEqual(['guard-cining#1', 'guard-cining#2']);
    expect(setup.enemies.map((enemy) => enemy.name)).toEqual(['金吾卫', '矿工·守卫单元']);
    expect(setup.enemies[1]!.skills).toContain(GUARD_PROTOCOL_SKILL_ID);
    const state = createBattle(setup, 1);
    expect(state.party[0]!.id).toBe('zhou-quan');
    expect(state.enemies.map((enemy) => `${enemy.id}@${enemy.slot}`)).toEqual([
      'guard-cining#1@upperRight',
      'guard-cining#2@right',
    ]);
    // 初始玩家与两只都不相邻（必须先走一步），两只相邻。
    expect(isAdjacentSlot(state.party[0]!.slot, 'upperRight')).toBe(false);
    expect(isAdjacentSlot(state.party[0]!.slot, 'right')).toBe(false);
    expect(isAdjacentSlot('upperRight', 'right')).toBe(true);
  });

  it('固定 seed=1 + 普通攻击：5 次机会掷骰全部 ≥ 0.3（0.7833/0.3172/0.7746/0.3595/0.7487）→ 永不触发', () => {
    const setup = applyMinerInfiltration(ciningGuardBase(), 1, {});
    const trace = runBattle(setup, 1, PLAYER_SKILL_BASIC);
    const attempts = trace.attacks.filter((attack) => attack.guardId !== null);
    expect(attempts.map((attack) => attack.seq)).toEqual([4, 7, 10, 12, 15]);
    expect(attempts.map((attack) => attack.roll === null ? null : Number(attack.roll.toFixed(4)))).toEqual([
      0.7833, 0.3172, 0.7746, 0.3595, 0.7487,
    ]);
    for (const attack of attempts) {
      expect(attack.roll!).toBeGreaterThanOrEqual(GUARD_PROTOCOL_CHANCE);
      expect(attack.swapped).toBe(false);
      expect(attack.attackTargetId).toBe('guard-cining#1');
    }
    // 第 16 步玩家阵亡，等不到会中（如 seq 17 = 0.0740）的那一下。
    expect(trace.phase).toBe('defeat');
    expect(trace.opportunities).toBe(5);
    expect(trace.swaps).toBe(0);
    // 换成解离突刺（skillId 进 key）：同场同 seed 在 seq 17 / 20 触发。
    const withSpecial = runBattle(setup, 1, PLAYER_SKILL_JIELITUSI);
    const triggered = withSpecial.attacks.filter((attack) => attack.swapped);
    expect(triggered.map((attack) => attack.seq)).toEqual([17, 20]);
    expect(withSpecial.swaps).toBeGreaterThanOrEqual(2);
    for (const attack of triggered) {
      expect(attack.roll!).toBeLessThan(GUARD_PROTOCOL_CHANCE);
      expect(attack.attackTargetId).toBe('guard-cining#2');
      expect(attack.attackBackstab).not.toBeNull();
    }
  });

  it('真实战斗动作触发换位：守卫承伤、原目标不掉血、点位交换、日志/事件用真实 id', () => {
    const setup = applyMinerInfiltration(ciningGuardBase(), 1, {});
    const trace = runBattle(setup, 1, PLAYER_SKILL_JIELITUSI);
    const hit = trace.attacks.find((attack) => attack.swapped)!;
    expect(hit.seq).toBe(17);
    expect(hit.guardId).toBe('guard-cining#2');
    expect(hit.attackTargetId).toBe('guard-cining#2');
    expect(hit.attackTargetSlot).toBe(hit.targetSlot);
    // 单独再把那一步打一遍，核对事件与状态。
    // 用同一策略推到该步之前的同一状态。
    let state = createBattle(setup, 1);
    let acted = 0;
    let swapEvent: ReturnType<typeof findSwap>;
    let attackEvent: ReturnType<typeof findAttack>;
    while (acted < 60) {
      state = startNextTurn(state, setup).state;
      const active = [...state.party, ...state.enemies].find((unit) => unit.id === state.activeId);
      if (!active) break;
      if (active.team === 'enemy') {
        state = applyBattleAction(state, { kind: 'enemy-act' }, setup).state;
        acted += 1;
        continue;
      }
      if (state.pendingMove) {
        state = applyBattleAction(state, { kind: 'post-move', slot: active.slot }, setup).state;
        acted += 1;
        continue;
      }
      const attackable = state.enemies.filter(
        (unit) => unit.hp > 0 && isAdjacentSlot(active.slot, unit.slot),
      );
      if (attackable.length === 0) {
        const free = adjacentSlots(active.slot).filter(
          (slot) =>
            !state.party.some((unit) => unit.slot === slot) &&
            !state.enemies.some((unit) => unit.hp > 0 && unit.slot === slot),
        );
        const best = free
          .map((slot) => ({
            slot,
            count: state.enemies.filter((unit) => isAdjacentSlot(slot, unit.slot)).length,
          }))
          .sort((a, b) => b.count - a.count || (a.slot < b.slot ? -1 : 1))[0]!;
        state = applyBattleAction(state, { kind: 'move', slot: best.slot }, setup).state;
        acted += 1;
        continue;
      }
      const guarded = attackable.filter((unit) => guardOf(unit, state) !== undefined);
      const target = guarded[0] ?? attackable[0]!;
      // 与 runBattle(setup, 1, PLAYER_SKILL_JIELITUSI) 同一策略，才能复现到同一 seq。
      const chosenSkill = active.will >= 1 ? PLAYER_SKILL_JIELITUSI : PLAYER_SKILL_BASIC;
      if (target.id === 'guard-cining#1' && guardOf(target, state)?.id === 'guard-cining#2') {
        const guardBefore = state.enemies.find((unit) => unit.id === 'guard-cining#2')!;
        const allyBefore = state.enemies.find((unit) => unit.id === 'guard-cining#1')!;
        const res = applyBattleAction(
          state,
          { kind: 'attack', skillId: chosenSkill, targetId: target.id },
          setup,
        );
        if (res.events.some((event) => event.kind === 'guard-swap')) {
          swapEvent = findSwap(res.events);
          attackEvent = findAttack(res.events);
          const guardAfter = res.state.enemies.find((unit) => unit.id === 'guard-cining#2')!;
          const allyAfter = res.state.enemies.find((unit) => unit.id === 'guard-cining#1')!;
          expect(guardAfter.slot).toBe(allyBefore.slot);
          expect(allyAfter.slot).toBe(guardBefore.slot);
          expect(allyAfter.hp).toBe(allyBefore.hp);
          expect(guardAfter.hp).toBeLessThan(guardBefore.hp);
          expect(res.state.log.some((entry) => entry.text.includes('防御协议发动——矿工·守卫单元挡在金吾卫身前！'))).toBe(true);
          // 换位后意图按新站位重排（不再残留旧点位）。
          expect(res.state.intents).toEqual(planEnemyIntents(res.state, setup));
          break;
        }
        state = res.state;
        acted += 1;
        continue;
      }
      state = applyBattleAction(
        state,
        { kind: 'attack', skillId: chosenSkill, targetId: target.id },
        setup,
      ).state;
      acted += 1;
    }
    expect(swapEvent).toMatchObject({
      kind: 'guard-swap',
      guardId: 'guard-cining#2',
      allyId: 'guard-cining#1',
      attackerId: 'zhou-quan',
    });
    expect(attackEvent).toMatchObject({ kind: 'attack', targetId: 'guard-cining#2' });
    expect(swapEvent?.kind === 'guard-swap' && attackEvent?.kind === 'attack'
      ? attackEvent.targetSlot === swapEvent.allyFrom && swapEvent.guardFrom !== swapEvent.allyFrom
      : false).toBe(true);
  });

  it('厨房验收场景（真实 id）：首次普通攻击即触发；预览的背袭/伤害/承伤者与落地一致', () => {
    const base = buildKitchenEncounter({
      chasers: 4,
      party: defaultParty('left'),
      initiative: 'party',
    });
    const setup = applyMinerInfiltration(base, 1, { rate: 1 });
    const state = buildPreviewState(setup, 'mid', 1);
    const player = state.party[0]!;
    const target = state.enemies.find((enemy) => enemy.id === 'cook-phantom#1')!;
    const guard = state.enemies.find((enemy) => enemy.id === 'shade-phantom#2')!;
    expect(player.id).toBe('zhou-quan');
    expect(player.slot).toBe('right');
    expect(target.slot).toBe('center');
    expect(guard.slot).toBe('lowerRight');
    expect(guard.name).toBe('矿工·守卫单元');

    const preview = previewPlayerAttack(state, setup, PLAYER_SKILL_BASIC, target.id)!;
    // 换位后守卫从正面接招（原目标朝左本可背袭），预览必须按守卫重算。
    expect(preview).toMatchObject({
      targetId: 'shade-phantom#2',
      targetSlot: 'center',
      guardSwappedFrom: 'cook-phantom#1',
      backstab: false,
      zone: 'front',
    });
    expect(attackHint(state, target, preview, true)).toBe(
      `防御协议：由 矿工·守卫单元（中）代承 · 留在原地 · 预计 ${preview.amount} 伤害`,
    );

    const acted = applyBattleAction(
      state,
      { kind: 'attack', skillId: PLAYER_SKILL_BASIC, targetId: target.id },
      setup,
    );
    const swap = acted.events.find((event) => event.kind === 'guard-swap');
    const attack = acted.events.find((event) => event.kind === 'attack');
    expect(swap).toMatchObject({
      guardId: 'shade-phantom#2',
      allyId: 'cook-phantom#1',
      attackerId: 'zhou-quan',
      skillId: PLAYER_SKILL_BASIC,
      guardFrom: 'lowerRight',
      allyFrom: 'center',
    });
    expect(acted.events[0]!.kind).toBe('guard-swap');
    expect(attack).toMatchObject({
      targetId: 'shade-phantom#2',
      targetSlot: 'center',
      amount: preview.amount,
      backstab: preview.backstab,
    });
    const guardAfter = acted.state.enemies.find((enemy) => enemy.id === 'shade-phantom#2')!;
    const allyAfter = acted.state.enemies.find((enemy) => enemy.id === 'cook-phantom#1')!;
    expect(guardAfter).toMatchObject({ slot: 'center', hp: guard.hp - preview.amount });
    expect(allyAfter).toMatchObject({ slot: 'lowerRight', hp: target.hp });
    expect(acted.state.log.some((entry) => entry.text === '防御协议发动——矿工·守卫单元挡在矿工·清除单元身前！')).toBe(true);
    expect((acted.state.log.filter((entry) => entry.text.includes('防御协议发动'))).length).toBe(1);
    // 换位后敌人意图按新站位（守卫在 center、清除单元在 lowerRight）重排。
    expect(acted.state.intents).toEqual(planEnemyIntents(acted.state, setup));
    const guardIntent = acted.state.intents['shade-phantom#2'];
    expect(guardIntent).toMatchObject({ kind: 'skill', origin: 'center', targetSlot: 'right' });
    const allyIntent = acted.state.intents['cook-phantom#1'];
    expect(allyIntent).toMatchObject({ kind: 'skill', origin: 'lowerRight' });
    const patrol = acted.state.intents['shade-phantom#1'];
    expect(patrol).toMatchObject({ kind: 'buff', targetId: 'cook-phantom#1', targetSlot: 'lowerRight' });
    expect(acted.events.filter((event) => event.kind === 'guard-swap')).toHaveLength(1);
  });

  it('真实 id 下不触发的边界：打守卫自己不换位、不相邻守卫不换位、粉包不触发', () => {
    const base = buildKitchenEncounter({
      chasers: 4,
      party: defaultParty('left'),
      initiative: 'party',
    });
    const setup = applyMinerInfiltration(base, 1, { rate: 1 });
    const state = buildPreviewState(setup, 'mid', 1);
    const guard = state.enemies.find((enemy) => enemy.id === 'shade-phantom#2')!;

    // 1) 直接打守卫自己（守卫在 lowerRight，玩家 right 相邻吗？不相邻则换到相邻站位再试）
    const adjacentToGuard = {
      ...state,
      party: state.party.map((unit) => ({ ...unit, slot: 'center' as SlotId })),
      enemies: state.enemies.map((enemy) => (enemy.id === guard.id ? { ...enemy, slot: 'lowerRight' as SlotId } : enemy)),
    };
    const guardPreview = previewPlayerAttack(adjacentToGuard, setup, PLAYER_SKILL_BASIC, guard.id)!;
    expect(guardPreview.guardSwappedFrom).toBeUndefined();
    const guardActed = applyBattleAction(
      adjacentToGuard,
      { kind: 'attack', skillId: PLAYER_SKILL_BASIC, targetId: guard.id },
      setup,
    );
    expect(guardActed.events.some((event) => event.kind === 'guard-swap')).toBe(false);

    // 2) 相邻友方但守卫不相邻：把守卫挪到右上端（与 center 不相邻? 先确认）
    const farGuardSlot: SlotId = 'upperFarLeft';
    expect(isAdjacentSlot('center', farGuardSlot)).toBe(false);
    const farState = {
      ...state,
      enemies: state.enemies.map((enemy) => (enemy.id === guard.id ? { ...enemy, slot: farGuardSlot } : enemy)),
    };
    const farPreview = previewPlayerAttack(farState, setup, PLAYER_SKILL_BASIC, 'cook-phantom#1')!;
    expect(farPreview.guardSwappedFrom).toBeUndefined();
    const farActed = applyBattleAction(
      farState,
      { kind: 'attack', skillId: PLAYER_SKILL_BASIC, targetId: 'cook-phantom#1' },
      setup,
    );
    expect(farActed.events.some((event) => event.kind === 'guard-swap')).toBe(false);

    // 3) 粉包（attack-item）不触发防御协议，即使会触发换位的同一局面。
    const withFlour: BattleSetup = { ...setup, items: { flour: 1 } };
    const flourState: BattleState = { ...state, items: { flour: 1 } };
    const flourActed = applyBattleAction(
      flourState,
      { kind: 'attack-item', itemId: 'flour', targetId: 'cook-phantom#1' },
      withFlour,
    );
    expect(flourActed.events.some((event) => event.kind === 'guard-swap')).toBe(false);
    expect(flourActed.events.find((event) => event.kind === 'item-attack')).toMatchObject({
      targetId: 'cook-phantom#1',
    });
  });

  it('大样本统计：真实遭遇下机会触发率贴近 30%，一次攻击至多一次换位', () => {
    const kitchenBase = buildKitchenEncounter({ chasers: 4, party: defaultParty('left') });
    const ciningBase = buildCiningEncounter({ chasers: 4, party: defaultParty('left') });
    for (const [name, base] of [['kitchen', kitchenBase], ['cining', ciningBase]] as const) {
      let opportunities = 0;
      let swaps = 0;
      let guardEncounters = 0;
      for (let seed = 1; seed <= 40; seed += 1) {
        const setup = applyMinerInfiltration(base, seed, { rate: 1 });
        const hasGuard = [...setup.enemies, ...(setup.reserve ?? [])].some((enemy) =>
          enemy.skills.includes(GUARD_PROTOCOL_SKILL_ID),
        );
        if (!hasGuard) continue;
        guardEncounters += 1;
        const trace = runBattle(setup, seed, PLAYER_SKILL_BASIC, { durable: true });
        opportunities += trace.opportunities;
        swaps += trace.swaps;
        for (const attack of trace.attacks) {
          expect(attack.swapped).toBe(attack.expectedSwap);
        }
      }
      expect(guardEncounters).toBeGreaterThan(30);
      expect(opportunities).toBeGreaterThan(400);
      const rate = swaps / opportunities;
      expect(rate, `${name} opportunities=${opportunities} swaps=${swaps}`).toBeGreaterThan(0.25);
      expect(rate, `${name} opportunities=${opportunities} swaps=${swaps}`).toBeLessThan(0.35);
    }
  });
});

function findSwap(events: readonly { readonly kind: string }[]) {
  return events.find((event) => event.kind === 'guard-swap') as
    | Extract<import('../src/battle/types').BattleEvent, { kind: 'guard-swap' }>
    | undefined;
}
function findAttack(events: readonly { readonly kind: string }[]) {
  return events.find((event) => event.kind === 'attack') as
    | Extract<import('../src/battle/types').BattleEvent, { kind: 'attack' }>
    | undefined;
}
