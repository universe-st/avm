import { describe, expect, it } from 'vitest';
import { controlSettings, parseSettings, rememberBattle, resetSettings, seenBattles, settings } from '../src/app/settings';
import { actionPlayback, BATTLE_SPEEDS, enemyPauseMs } from '../src/battle/playback';
import { applyBattleAction, startNextTurn } from '../src/battle/core/battle';
import { buildPreviewState } from '../src/battle/core/preview';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';

const setup = { ...CH01_KITCHEN_BATTLE, items: { flour: 3 } };
const initial = buildPreviewState(setup, 'mid', 42);
const targetId = initial.enemies[0]!.id;

describe('B07 遭遇战演出', () => {
  it('旧配置、非法倍率和未知历史按字段回退', () => {
    for (const battleSpeed of [undefined, 0, '2', true, 3, ...BATTLE_SPEEDS]) {
      const parsed = parseSettings(JSON.stringify({ controls: { battleSpeed, hand: 'left' },
        seenBattles: ['opening', 'opening', 'defeat', 'cook.oil', 4, 'other', '__proto__'] }));
      expect(parsed.controls.hand).toBe('left');
      expect(parsed.controls.battleSpeed).toBe(battleSpeed === 2 || battleSpeed === 1.5 ? battleSpeed : 1);
      expect(parsed.seenBattles).toEqual(['opening', 'defeat', 'cook.oil']);
    }
  });

  it('预览修改、重置和已看标记与正式历史隔离', () => {
    const before = JSON.stringify(settings);
    controlSettings(true).battleSpeed = 2;
    rememberBattle(true, 'opening', 'victory', 'opening');
    expect(controlSettings(true).battleSpeed).toBe(2);
    resetSettings(true);
    expect(controlSettings(true).battleSpeed).toBe(1);
    expect(seenBattles(true)).toEqual(['opening', 'victory']);
    expect(JSON.stringify(settings)).toBe(before);
    rememberBattle(false, 'defeat');
    expect(seenBattles(false)).toEqual(['defeat']);
    expect(seenBattles(true)).not.toContain('defeat');
  });

  it.each(['player.jielitusi', 'player.basic', 'item:flour'])('%s 第一整次行动用原速，只认自己的记录', id => {
    const result = applyBattleAction(initial, id === 'item:flour'
      ? { kind: 'attack-item', targetId, itemId: 'flour' }
      : { kind: 'attack', targetId, skillId: id }, setup);
    const before = JSON.stringify(result);
    for (const speed of BATTLE_SPEEDS) {
      expect(actionPlayback(result.events, speed, ['cook.oil'])).toEqual({ speed: 1, first: [id] });
      expect(actionPlayback(result.events, speed, [id])).toEqual({ speed, first: [] });
    }
    expect(JSON.stringify(result)).toBe(before);
  });

  it('敌方首次出招也完整播放，连续行动只压缩空等', () => {
    const wait = applyBattleAction(initial, { kind: 'wait' }, setup);
    const turn = startNextTurn(wait.state, setup);
    const result = applyBattleAction(turn.state, { kind: 'enemy-act' }, setup);
    const skill = result.events.find(e => e.kind === 'enemy-skill');
    expect(skill).toBeDefined();
    expect(actionPlayback(result.events, 2, [])).toEqual({ speed: 1, first: [skill!.skillId] });
    expect(actionPlayback(result.events, 2, [skill!.skillId]).speed).toBe(2);
    for (const speed of BATTLE_SPEEDS) {
      expect(enemyPauseMs(false, false, speed)).toBe(420 / speed);
      expect(enemyPauseMs(false, true, speed)).toBe(160 / speed);
      expect(enemyPauseMs(true, true, speed)).toBe(70 / speed);
    }
  });
});
