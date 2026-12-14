import { describe, expect, it } from 'vitest';
import { failureLesson, kitchenFailure } from '../src/story/ch01-kitchen-failure';
import { TRACKING_SPOT_LINES, type TrackingSpotter } from '../src/story/ch01-kitchen-detection';

describe('C12 御膳房失败原因与渐进帮助', () => {
  it('同一挑战换原因继续计数，只给当前原因的提示，第三次起才提供教学', () => {
    const a = kitchenFailure('ahead', 'pair', 'pair', null);
    expect(a).toMatchObject({ hint: null, lesson: null, streak: { count: 1 } });
    expect(a.reason).toContain('老肯前面');
    expect(a.restart).toContain('屏风后');
    const b = kitchenFailure({ spotter: 'guard' }, 'pair', 'pair', a.streak);
    expect(b.hint).toContain('巡逻');
    expect(b.lesson).toBeNull();
    const c = kitchenFailure({ spotter: 'oldMai' }, 'pair', 'pair', b.streak);
    expect(c.lesson).toBe('ahead');
    const d = kitchenFailure({ spotter: 'helper' }, 'pair', 'pair', c.streak);
    expect(d.lesson).toBe('patrol');
    expect(d.streak.count).toBe(4);
    expect(kitchenFailure('ahead', 'pair', 'pair', null)).toEqual(a);
  });

  it('共享落点不混算，善变耗尽和两次超时分别解释', () => {
    const a = kitchenFailure('disguise', 'follow', 'follow', null);
    const b = kitchenFailure('missed', 'follow', 'flight', a.streak);
    expect(a.reason).toContain('善变时间耗尽');
    expect(b.reason).toContain('两次接话');
    expect(a.restart).toBe(b.restart);
    expect(b.restart).toContain('传膳门前');
    expect(b.hint).toBeNull();
    const c = kitchenFailure('cabinet', 'stove', 'haystack', null);
    expect(c.reason).toContain('橱柜');
    expect(c.restart).toContain('灶台前');
    expect(kitchenFailure({ spotter: 'cook' }, 'stove', 'return', c.streak).hint).toBeNull();
  });

  it('发现者取说话人，不能把共用台词当作原因', () => {
    for (const spotter of Object.keys(TRACKING_SPOT_LINES) as TrackingSpotter[]) {
      const failure = kitchenFailure({ spotter }, 'pair', 'pair', null);
      expect(failure.reason).toBe(`${TRACKING_SPOT_LINES[spotter].speaker}发现了你。`);
    }
  });

  it('躲藏与预览区分门前和入口，操作说明按设备切换', () => {
    expect(kitchenFailure('preview', 'explore', 'intro', null).restart).toContain('入口');
    const gate = kitchenFailure('gate', 'gate', 'hide', null);
    expect(gate.restart).toContain('传膳门前');
    expect(gate.reason).toContain('红光');
    expect(failureLesson('gate', false, 'K').join('')).toContain('按 E');
    expect(failureLesson('hay', false, 'K').join('')).toContain('按 K');
    expect(failureLesson('missed', false, 'K').join('')).toContain('回车');
    for (const id of ['gate','cabinet','hay','patrol','ahead','disguise','missed'] as const) {
      expect(failureLesson(id, true, 'K').join('')).not.toMatch(/回车|方向键|按 [EK]/);
    }
  });
});
