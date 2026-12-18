import { describe, expect, it, vi } from 'vitest';
import { shadeRects, SpotlightInput } from '../src/ui/spotlight-input';

const targets = [{ x: 10, y: 10, width: 100, height: 100 }, { x: 140, y: 10, width: 100, height: 100, index: 3 }];

describe('共享强引导', () => {
  it('黑幕不盖住任一目标，重叠洞周围只画一层', () => {
    const holes = [{ x: 2, y: 3, width: 4, height: 5 }, { x: 5, y: 1, width: 3, height: 6 }];
    const strips = shadeRects(10, 10, holes);
    for (let x = 0; x < 10; x++) for (let y = 0; y < 10; y++) {
      const inside = (r: typeof holes[number]) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height;
      expect(strips.filter(inside)).toHaveLength(holes.some(inside) ? 0 : 1);
    }
  });

  it('目标外起按、移到另一目标抬起、多指、取消均不触发；保留原始业务索引', () => {
    const onActivate = vi.fn();
    const gate = new SpotlightInput({ onActivate });
    gate.pointer('down', 1, 0, 0, targets);
    gate.pointer('up', 1, 12, 12, targets);
    gate.pointer('down', 1, 14, 14, targets);
    gate.pointer('down', 2, 145, 14, targets);
    gate.pointer('up', 2, 145, 14, targets);
    gate.pointer('up', 1, 145, 14, targets);
    gate.pointer('down', 1, 14, 14, targets);
    gate.pointer('cancel', 1, 14, 14, targets);
    expect(onActivate).not.toHaveBeenCalled();
    gate.pointer('down', 1, 145, 14, targets);
    gate.pointer('up', 1, 145, 14, targets);
    expect(onActivate).toHaveBeenCalledExactlyOnceWith(145, 14, 3);
  });

  it('摇杆允许拖出洞，按下点累计，切步或失焦只复位一次，抬起不穿透', () => {
    const onActivate = vi.fn(), onDrag = vi.fn(), onRelease = vi.fn();
    const gate = new SpotlightInput({ onActivate, onDrag, onRelease });
    gate.pointer('down', 1, 50, 50, targets);
    gate.pointer('move', 1, 53, 56, targets);
    expect(onDrag).not.toHaveBeenCalled();
    gate.pointer('move', 1, 130, 170, targets);
    expect(onDrag).toHaveBeenCalledExactlyOnceWith(80, 120, 130, 170);
    gate.release();
    gate.release();
    const next = new SpotlightInput({ onActivate });
    next.pointer('up', 1, 50, 50, targets);
    expect(onRelease).toHaveBeenCalledTimes(1);
    expect(onActivate).not.toHaveBeenCalled();
  });

  it('仅白名单按键可触发；没有有效目标时禁止确认；长按不连发', () => {
    const onActivate = vi.fn();
    const gate = new SpotlightInput({ onActivate, keys: ['Enter'] });
    gate.key('Escape', true, targets);
    gate.key('Enter', true, []);
    expect(onActivate).not.toHaveBeenCalled();
    gate.key('Enter', true, targets);
    gate.key('Enter', true, targets);
    expect(onActivate).toHaveBeenCalledExactlyOnceWith(60, 60, 0);
    gate.key('Enter', false, targets);
    gate.key('Enter', true, targets);
    expect(onActivate).toHaveBeenCalledTimes(2);
  });

  it('方向键松开、失焦与销毁都归还按住的状态', () => {
    const onKey = vi.fn();
    const gate = new SpotlightInput({ onKey, keys: ['KeyW', 'KeyA'] });
    gate.key('KeyW', true, targets);
    gate.key('KeyA', true, targets);
    gate.key('KeyW', false, []);
    gate.release();
    gate.release();
    expect(onKey.mock.calls).toEqual([['KeyW', true], ['KeyA', true], ['KeyW', false], ['KeyA', false]]);
  });
});
