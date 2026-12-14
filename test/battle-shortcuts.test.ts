import { describe, expect, it } from 'vitest';
import { controlSettings, parseSettings, resetSettings } from '../src/app/settings';
import { applyBattleAction } from '../src/battle/core/battle';
import { buildPreviewState } from '../src/battle/core/preview';
import { isAdjacentSlot } from '../src/battle/core/slots';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';
import { AttackDoubleTap, initialTarget } from '../src/ui/battle-shortcuts';

const point = (time: number, id = 'cook') => ({ id, time, touch: true, x: 40, y: 50 });
function click(gesture: AttackDoubleTap, time: number, id?: string) {
  gesture.begin(point(time, id));
  return gesture.release(point(time + 30, id));
}

describe('B05 操作偏好', () => {
  it('旧配置保留惯用手，两个开关只接受布尔真', () => {
    const old = parseSettings('{"controls":{"hand":"left"}}');
    expect(old.controls).toMatchObject({ hand: 'left', preselectTarget: false, doubleTapAttack: false });
    const dirty = parseSettings('{"controls":{"doubleTapAttack":1,"preselectTarget":"true"}}');
    expect(dirty.controls).toEqual(parseSettings(null).controls);
    const controls = { ...old.controls, doubleTapAttack: true };
    expect(parseSettings(JSON.stringify({ controls })).controls).toEqual(controls);
  });
  it('预览副本跨场景生效，重置不写正式偏好', () => {
    const formal = { ...controlSettings(false) };
    Object.assign(controlSettings(true), { preselectTarget: true, doubleTapAttack: true });
    expect(controlSettings(true).doubleTapAttack).toBe(true);
    resetSettings(true);
    expect(controlSettings(true).preselectTarget).toBe(false);
    expect(controlSettings(true).doubleTapAttack).toBe(false);
    expect(controlSettings(false)).toEqual(formal);
  });
});

describe('B05 已选目标手势', () => {
  it('两次完整短按只确认一次，第三击不重复', () => {
    const g = new AttackDoubleTap();
    expect([0, 150, 210].map(time => click(g, time))).toEqual([false, true, false]);
  });
  it('换敌、按下松开不同敌、超时、切回合都不拼接', () => {
    const g = new AttackDoubleTap();
    expect(click(g, 0)).toBe(false);
    expect(click(g, 100, 'helper')).toBe(false);
    g.begin(point(150, 'helper'));
    expect(g.release(point(190))).toBe(false);
    expect(click(g, 220)).toBe(false);
    expect(click(g, 571)).toBe(false);
    g.reset();
    expect(click(g, 650)).toBe(false);
  });
  it.each(['长按', '拖回', '多指', '切鼠标', '相距过远'])('%s 中断确认', kind => {
    const g = new AttackDoubleTap();
    click(g, 0);
    const down = { ...point(70), x: kind === '相距过远' ? 72 : 40, touch: kind !== '切鼠标' };
    g.begin(down);
    if (kind === '拖回') g.move(75, 50);
    if (kind === '多指') g.begin(point(80));
    expect(g.release({ ...down, time: kind === '长按' ? 320 : 100 })).toBe(false);
  });
});

const setup = { ...CH01_KITCHEN_BATTLE, items: { flour: 3 } };
describe('B05 与实际战斗预览、扣费及落点集成', () => {
  it.each([[4, 0], [42, 1], [5, 2]] as const)('种子 %i 有 %i 个合法目标', (seed, count) => {
    const state = buildPreviewState(setup, 'mid', seed);
    const legal = state.enemies.filter(e => e.hp > 0 && isAdjacentSlot(state.party[0]!.slot, e.slot)).map(e => e.id);
    expect(legal).toHaveLength(count);
    expect(initialTarget(legal, false)).toBeNull();
    expect(initialTarget(legal, true)).toBe(count === 1 ? legal[0] : null);
  });
  it.each(['attack', 'attack-item'] as const)('%s 双击与确认键结算一致', kind => {
    const initial = buildPreviewState(setup, 'mid', 42);
    const state = { ...initial, enemies: initial.enemies.map(e => ({ ...e, facing: 'right' as const, dodge: 0 })) };
    const targetId = state.enemies[0]!.id;
    const action = kind === 'attack' ? { kind, targetId, skillId: 'player.jielitusi' } : { kind, targetId, itemId: 'flour' };
    const g = new AttackDoubleTap();
    let after = state as typeof initial;
    for (const time of [0, 120, 180]) {
      if (click(g, time, targetId)) after = applyBattleAction(after, action, setup).state;
    }
    expect(after).toEqual(applyBattleAction(state, action, setup).state);
    expect(after.party[0]!.will).toBe(state.party[0]!.will - Number(kind === 'attack'));
    expect(after.items.flour).toBe(kind === 'attack' ? 3 : 2);
    expect(Boolean(after.pendingMove)).toBe(kind === 'attack');
  });
});
