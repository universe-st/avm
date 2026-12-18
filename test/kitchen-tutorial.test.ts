import { describe, expect, it } from 'vitest';
import { kitchenInstruction, kitchenLesson, type KitchenStep } from '../src/story/kitchen-tutorial';

const start = { opening: true, moved: false, nearWall: false, chasing: false, attack: 'none' } as const;
const seen = new Set<KitchenStep>();
const play = (patch: Partial<Parameters<typeof kitchenLesson>[0]>) =>
  kitchenLesson({ ...start, ...patch }, id => seen.has(id));

describe('御膳房：按需引导只消费真实可用动作', () => {
  it('开图、首次移动、靠墙分开触发；学过后不重复', () => {
    seen.clear();
    expect(play({ opening: false })).toBeNull();
    expect(play({})).toBe('kitchen.map');
    seen.add('kitchen.map');
    expect(play({})).toBeNull();
    expect(play({ moved: true })).toBe('kitchen.look');
    seen.add('kitchen.look');
    expect(play({ moved: true })).toBeNull();
    expect(play({ nearWall: true })).toBe('kitchen.sneak');
    seen.add('kitchen.sneak');
    expect(play({ moved: true, nearWall: true })).toBeNull();
  });

  it('危险时只讲眼前的攻击机会，不抢教地图或潜行；背刺与交战独立', () => {
    seen.clear();
    expect(play({ chasing: true, moved: true, nearWall: true })).toBeNull();
    for (const attack of ['attack', 'suspicious', 'chase'] as const) {
      expect(play({ attack, nearWall: true })).toBe('kitchen.attack');
    }
    seen.add('kitchen.attack');
    expect(play({ attack: 'attack', nearWall: true })).toBeNull();
    expect(play({ attack: 'backstab' })).toBe('kitchen.backstab');
  });

  it('触屏不显示键盘操作，镜像和单手扇形使用实际观察区域，确认不代打', () => {
    expect(kitchenInstruction('kitchen.look', false, 'left')).toMatch(/左侧.*拖动鼠标.*R/);
    expect(kitchenInstruction('kitchen.look', true, 'right')).toMatch(/右侧.*滑动.*摇杆/);
    expect(kitchenInstruction('kitchen.look', true, 'both')).toContain('任一侧');
    expect(kitchenInstruction('kitchen.sneak', false, 'left')).toContain('Shift');
    expect(kitchenInstruction('kitchen.sneak', true, 'left')).not.toContain('Shift');
    for (const id of ['kitchen.attack', 'kitchen.backstab'] as const) {
      expect(kitchenInstruction(id, true, 'right')).toContain('本次不出手');
    }
  });
});
