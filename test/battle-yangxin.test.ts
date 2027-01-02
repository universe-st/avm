import { describe, expect, it } from 'vitest';
import { applyBattleAction, createBattle, startNextTurn } from '../src/battle/core/battle';
import { hitElite, planExtremeDodge, settleYangxinExtraction } from '../src/battle/core/extraction';
import { buildPreviewState } from '../src/battle/core/preview';
import { pointDistance, SLOT_ORDER } from '../src/battle/core/slots';
import { buildYangxinBattle, CH01_YANGXIN_BATTLE_ID, ELITE_CHU_ID } from '../src/battle/data/yangxin-battle';
import { resolveBattleSetup } from '../src/battle/data/ch01-kitchen';
import { applyMinerInfiltration } from '../src/battle/data/miner-infiltration';
import { battleEntryBgmId } from '../src/battle/bgm';
import { BATTLE_HEAD_FOR_ART, enemyAttackStripFor } from '../src/assets/keys';
import { buildPartyFromRun } from '../src/battle/data/party';
import { buildBattleCodexEntries, codexVisibleSkills } from '../src/battle/codex-entries';
import { dodgePairsWithAttack } from '../src/ui/battle-dodge-plan';
import { maxHpForCharacter, normalizeRunState, previewRun } from '../src/rpg/run-state';
import type { BattleState, BattleUnit } from '../src/battle/types';

const run = previewRun();
const setup = buildYangxinBattle(buildPartyFromRun(run), run.inventory);
const strike = { kind: 'attack', targetId: ELITE_CHU_ID, skillId: 'player.jielitusi' } as const;

function phase(player: Partial<BattleUnit> = {}, boss: Partial<BattleUnit> = {}): BattleState {
  const fresh = createBattle(setup, 23);
  return {
    ...fresh, phase: 'player', activeId: fresh.party[0]!.id,
    party: [{ ...fresh.party[0]!, dodge: 0, crit: 0, defense: 0, atk: 20, ...player }],
    enemies: [{ ...fresh.enemies[0]!, dodge: 0, crit: 0, ...boss }, fresh.enemies[1]!],
  };
}

describe('养心殿 · 楚公公', () => {
  it('固定十一点位编制，禁援军蚀变，精英曲不受追击覆盖', () => {
    const resolved = resolveBattleSetup(CH01_YANGXIN_BATTLE_ID);
    const fresh = createBattle(resolved);
    expect(resolved.arena).toBe('yangxin');
    expect(battleEntryBgmId({ ...resolved, chase: true })).toBe('ch01EliteChu');
    expect(applyMinerInfiltration(resolved, 1, { rate: 1 })).toBe(resolved);
    expect(fresh.party[0]?.slot).toBe('left');
    expect(fresh.enemies).toMatchObject([
      { id: ELITE_CHU_ID, slot: 'center', facing: 'left', hp: 260, atk: 18, spd: 16, defense: 6, dodge: 5, crit: 10 },
      { codexId: 'guard-cining', slot: 'upperRight', hp: 48, atk: 12, spd: 13, defense: 4, dodge: 1, crit: 8 },
    ]);
  });

  it('入战只托底到 60%，不篡改高血量或背包', () => {
    const unit = setup.party[0]!;
    expect(buildYangxinBattle([{ ...unit, hp: 1, maxHp: 101 }]).party[0]?.hp).toBe(61);
    expect(buildYangxinBattle([{ ...unit, hp: 91, maxHp: 101 }]).party[0]?.hp).toBe(91);
    expect(setup.items).toEqual(run.inventory);
  });

  it('四招均有独立帧条与图鉴说明，命中前隐藏，闪避不记命中', () => {
    const unknown = buildBattleCodexEntries(setup, phase(), new Set()).find(e => e.id === ELITE_CHU_ID)!;
    expect(codexVisibleSkills(unknown)).toHaveLength(0);
    const known = buildBattleCodexEntries(setup, phase(), new Set([ELITE_CHU_ID])).find(e => e.id === ELITE_CHU_ID)!;
    expect(codexVisibleSkills(known).map(skill => skill.name)).toEqual(['死角反制', '跨步突锯', '双锯裂斩', '绝命双锯']);
    expect(BATTLE_HEAD_FOR_ART[ELITE_CHU_ID]).toBe('img.char.battle.head_elite_chu');
    for (const skill of known.skills) {
      const strip = enemyAttackStripFor(ELITE_CHU_ID, skill.id)!;
      expect(strip.frameCount * strip.frameWidth).toBeLessThan(4096);
      expect(strip.hitFrame).toBeLessThan(strip.frameCount);
    }
    const dodge = applyBattleAction(phase({}, { dodge: 1e10, facing: 'right' }), strike, setup);
    expect(hitElite(dodge.events, ELITE_CHU_ID)).toBe(false);
    expect(dodge.events.some(e => e.kind === 'enemy-skill')).toBe(false);
  });

  it('背袭仍穿半防、乘 1.5，触发 0.45 反锯且不占行动或进度', () => {
    const before = phase({}, { facing: 'right', gauge: 630 });
    const result = applyBattleAction(before, strike, setup);
    expect(result.events).toContainEqual(expect.objectContaining({ kind: 'attack', backstab: true, amount: 27 }));
    expect(result.events).toContainEqual(expect.objectContaining({ kind: 'enemy-skill', skillId: 'chu.counter', amount: 8 }));
    expect(hitElite(result.events, ELITE_CHU_ID)).toBe(true);
    expect(result.state).toMatchObject({ seq: 1, enemyActions: 0, eliteActions: 0, pendingMove: null });
    expect(result.state.enemies[0]?.gauge).toBe(630);
    expect(applyBattleAction(before, strike, setup)).toEqual(result);
  });

  it('反锯支持防御减半与确定性闪避', () => {
    const guarded = applyBattleAction(phase({ guarding: true }, { facing: 'right' }), strike, setup);
    expect(guarded.events).toContainEqual(expect.objectContaining({ kind: 'enemy-skill', amount: 4 }));
    const evaded = applyBattleAction(phase({ dodge: 1e10 }, { facing: 'right' }), strike, setup);
    expect(evaded.events).toContainEqual(expect.objectContaining({ kind: 'dodge', skillId: 'chu.counter' }));
    expect(evaded.state.party[0]?.hp).toBe(run.party[0]?.hp);
  });

  it('过载边界 169/260 抢占落点；170/260 不抽离', () => {
    const exact = applyBattleAction(phase({}, { hp: 183 }), strike, setup);
    expect(exact.state.enemies[0]?.hp).toBe(169);
    expect(exact.state).toMatchObject({ phase: 'extract', extractionCause: 'overload', pendingMove: null, activeId: null });
    expect(applyBattleAction(phase({}, { hp: 184 }), strike, setup).state.pendingMove).not.toBeNull();
  });

  it('高练度斩杀和面粉包都不能跳过抽离；过载不再叠反击', () => {
    const before = phase({ atk: 9999 }, { facing: 'right' });
    for (const action of [strike, { kind: 'attack-item', targetId: ELITE_CHU_ID, itemId: 'flour' } as const]) {
      const result = applyBattleAction({ ...before, enemies: [before.enemies[0]!] }, action, setup);
      expect(result.state.phase).toBe('extract');
      expect(result.state.enemies[0]!.hp).toBe(1);
      expect(result.events.some(e => ['victory', 'defeat', 'enemy-skill'].includes(e.kind))).toBe(false);
      expect(hitElite(result.events, ELITE_CHU_ID)).toBe(true);
    }
  });

  it.each(['精英', '金吾卫', '反锯'])('%s 致命一击锁 1 HP，禁止战败与重复发事件', (kind) => {
    const before = phase({ hp: 1, slot: 'right' }, { facing: 'left' });
    const result = kind === '反锯' ? applyBattleAction(before, strike, setup) : applyBattleAction({
      ...before, phase: 'enemy', activeId: before.enemies[kind === '精英' ? 0 : 1]!.id,
    }, { kind: 'enemy-act' }, setup);
    expect(result.state).toMatchObject({ phase: 'extract', extractionCause: 'lethal' });
    expect(result.state.party[0]!.hp).toBe(1);
    expect(result.events).toContainEqual(expect.objectContaining({
      kind: 'enemy-skill', lethalPrevented: true, amount: 0, targetHp: 1,
    }));
    expect(result.events.some(e => e.kind === 'defeat')).toBe(false);
    expect(result.events.filter(e => e.kind === 'extract')).toHaveLength(1);
    expect(startNextTurn(result.state, setup)).toEqual({ state: result.state, events: [] });
    expect(applyBattleAction(result.state, strike, setup)).toEqual({ state: result.state, events: [] });
  });

  it('正常跑条完整撑过四次精英行动，守卫不计、双锯隔一动，突锯附露馅', () => {
    const boosted = buildYangxinBattle([{ ...setup.party[0]!, hp: 999, maxHp: 999, dodge: 0 }]);
    let state = createBattle(boosted, 37);
    const skills: string[] = [];
    for (let i = 0; i < 30 && state.phase !== 'extract'; i++) {
      state = startNextTurn(state, boosted).state;
      const result = applyBattleAction(state, state.phase === 'player' ? { kind: 'guard' } : { kind: 'enemy-act' }, boosted);
      for (const e of result.events) {
        if (e.kind !== 'enemy-skill' || e.actorId !== ELITE_CHU_ID) continue;
        skills.push(e.skillId);
        if (e.skillId === 'chu.lunge') expect(result.state.party[0]?.statuses).toContainEqual(expect.objectContaining({
          id: 'exposed', critDelta: -6, dodgeDelta: -6, remainingTurns: 1,
        }));
      }
      state = result.state;
    }
    expect(skills).toEqual(['chu.cleave', 'chu.lunge', 'chu.cleave', 'chu.lunge']);
    expect(state.enemyActions).toBeGreaterThan(4);
    expect(state).toMatchObject({ eliteActions: 4, extractionCause: 'pressure', phase: 'extract' });
  });

  it('终结技覆盖全场，配对极限闪避；所有玩家落点都能避开双锯且不占怪位', () => {
    const state = buildPreviewState(setup, 'extract', 1);
    expect(state.phase).toBe('extract');
    let checked = 0;
    for (const slot of SLOT_ORDER) for (const boss of SLOT_ORDER) for (const guard of SLOT_ORDER) {
      if (new Set([slot, boss, guard]).size !== 3) continue;
      const enemies = [{ ...state.enemies[0]!, slot: boss }, { ...state.enemies[1]!, slot: guard }];
      const result = planExtremeDodge({ ...state, enemies, party: [{ ...state.party[0]!, slot }] }, setup);
      const [, dodge, attack] = result.events;
      if (dodge?.kind !== 'dodge' || attack?.kind !== 'enemy-skill') throw new Error(`缺失闪避：${slot}`);
      expect(dodgePairsWithAttack(dodge, attack)).toBe(true);
      expect(attack.hitSlots).toEqual(SLOT_ORDER);
      expect(pointDistance(dodge.from, dodge.to)).toBe(2);
      expect(enemies.some(e => e.slot === dodge.to)).toBe(false);
      expect(result.state.seq).toBe(state.seq);
      checked++;
    }
    expect(checked).toBe(990);
  });

  it('抽离仅一次扣道具、满血和奖励；读档保持去重，不增减经验', () => {
    const state = { ...buildPreviewState(setup, 'extract', 8), itemsUsed: { flour: 1 } };
    const settled = settleYangxinExtraction(run, state);
    expect(settled.inventory.flour).toBe(run.inventory.flour! - 1);
    expect(settled.inventory.chip).toBe(run.inventory.chip! + 2);
    expect(settled.fragments['virtue.brave.crystal']).toBe((run.fragments['virtue.brave.crystal'] ?? 0) + 1);
    expect(settled.party[0]?.hp).toBe(maxHpForCharacter(settled, settled.party[0]!));
    expect(settled.party[0]?.exp).toBe(run.party[0]?.exp);
    const loaded = normalizeRunState(JSON.parse(JSON.stringify(settled)))!;
    const replay = settleYangxinExtraction({
      ...loaded, party: loaded.party.map(character => ({ ...character, hp: 1 })),
      activeBuffs: [{ id: 'spicy', itemId: 'spicy', name: '辣条', critBonus: 8, battlesLeft: 2 }],
    }, state);
    expect(replay.inventory.flour).toBe(loaded.inventory.flour! - 1);
    expect(replay.inventory.chip).toBe(loaded.inventory.chip);
    expect(replay.activeBuffs[0]?.battlesLeft).toBe(1);
    expect(replay.fragments).toEqual(loaded.fragments);
    expect(replay.party[0]?.hp).toBe(maxHpForCharacter(replay, replay.party[0]!));
    expect(settleYangxinExtraction(run, createBattle(setup))).toBe(run);
  });
});
