import { describe, expect, it, vi } from 'vitest';
import { preventCanvasGestures } from '../src/app/canvas-touch';

describe('画布触摸默认行为', () => {
  it('先分发给引擎，再取消浏览器手势，卸载后不再干预', () => {
    const canvas = new EventTarget();
    const engine: boolean[] = [];
    const types = ['touchstart', 'touchmove', 'touchend'];
    for (const type of types) {
      canvas.addEventListener(type, event => engine.push(event.defaultPrevented));
    }
    const dispose = preventCanvasGestures(canvas);
    for (const type of types) {
      expect(canvas.dispatchEvent(new Event(type, { cancelable: true }))).toBe(false);
    }
    expect(engine).toEqual([false, false, false]);
    dispose();
    for (const type of types) {
      expect(canvas.dispatchEvent(new Event(type, { cancelable: true }))).toBe(true);
    }
  });

  it('不可取消的事件不调用 preventDefault，真实鼠标保持可用', () => {
    const canvas = new EventTarget();
    const dispose = preventCanvasGestures(canvas);
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown']) {
      const event = new Event(type, { cancelable: type === 'mousedown' });
      const prevent = vi.spyOn(event, 'preventDefault');
      canvas.dispatchEvent(event);
      expect(prevent).not.toHaveBeenCalled();
    }
    dispose();
  });
});
