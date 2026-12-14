import { describe, expect, it } from 'vitest';
import { grantPrepLoot, normalizeRunState, previewRun } from '../src/rpg/run-state';
import type { Ch01FlowState } from '../src/story/ch01-flow';
import { dormMark, pickupFrame, pickupRows } from '../src/ui/dorm-feedback-model';

const explore: Ch01FlowState = {
  phase: 'explore', objective: '', currentNode: null, talkedZheng: false, phoneFound: false,
};
const prep: Ch01FlowState = { ...explore, phase: 'prep', talkedZheng: true, phoneFound: true };

describe('C10 寝室调查和拾取反馈', () => {
  it('未查显示静态菱形，近身让给金圈，任务星优先于已查和未查', () => {
    expect(dormMark('desk', explore, false, false, false, false)).toBe('diamond');
    expect(dormMark('desk', explore, false, false, false, true)).toBeNull();
    expect(dormMark('desk', explore, true, false, false, false)).toBe('repeat');
    for (const checked of [false, true]) expect(dormMark('phone', explore, checked, false, true, false)).toBeNull();
  });

  it('已对话的郑卿读档可重复，准备阶段仅床桌重新进入可翻找态', () => {
    expect(dormMark('zheng', { ...explore, talkedZheng: true }, false, false, false, false)).toBe('repeat');
    expect(dormMark('zheng', prep, false, false, false, true)).toBe('repeat');
    for (const id of ['bed', 'desk']) {
      expect(dormMark(id, prep, true, false, false, false)).toBe('diamond');
      expect(dormMark(id, prep, false, true, false, false)).toBeNull();
    }
    for (const id of ['window', 'door', 'phone']) expect(dormMark(id, prep, true, false, false, false)).toBeNull();
  });

  it('仅按实际入包差额生成有序队列，已领的旧档再次翻找不重播', () => {
    const run = previewRun();
    const bed = grantPrepLoot(run, 'bed');
    const desk = grantPrepLoot(bed, 'desk');
    expect(pickupRows(run, bed)).toEqual([{ id: 'spicy', count: 3 }]);
    expect(pickupRows(bed, desk)).toEqual([{ id: 'bun', count: 10 }, { id: 'flour', count: 10 }]);
    const restored = normalizeRunState(JSON.parse(JSON.stringify(desk)))!;
    for (const id of ['bed', 'desk'] as const) expect(pickupRows(restored, grantPrepLoot(restored, id))).toEqual([]);
  });

  it('普通模式浮出、停读、抵达实际菜单后结束，减弱动效只读同样时长', () => {
    expect(pickupFrame(0, false)).toEqual({ phase: 'rise', progress: 0 });
    expect(pickupFrame(360, false)?.phase).toBe('read');
    expect(pickupFrame(2010, false)).toEqual({ phase: 'fly', progress: 0 });
    expect(pickupFrame(2300, false)).toEqual({ phase: 'fly', progress: 1 });
    expect(pickupFrame(2350, false)).toBeNull();
    for (const age of [0, 500, 1649]) expect(pickupFrame(age, true)?.phase).toBe('read');
    expect(pickupFrame(1650, true)).toBeNull();
  });
});
