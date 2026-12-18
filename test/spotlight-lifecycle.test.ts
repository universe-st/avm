import type Phaser from 'phaser';
import { afterEach, expect, it, vi } from 'vitest';
import { Spotlight } from '../src/ui/spotlight';

vi.mock('../src/app/settings', () => ({ settings: { largeText: true } }));
vi.mock('../src/theme/theme', () => ({ AVM_THEME: { colors: {} } }));
vi.mock('@phaser-mvvm/widgets', () => ({ Label: class {
  setText() {}
  measureContent() { return { width: 300, height: 32 }; }
  applyRect() {}
} }));

afterEach(() => vi.unstubAllGlobals());

/** 用真实 EventTarget 复现「最后一次按下关闭引导，操作系统还在重复发键」。 */
function fixture() {
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', new EventTarget());
  const listeners = new Map<string, () => void>();
  const add = (name: string, fn: () => void, ctx: Spotlight) => listeners.set(name, fn.bind(ctx));
  const display = {
    add: vi.fn(), destroy: vi.fn(), setVisible: vi.fn(), fillRect: vi.fn(), strokeRect: vi.fn(),
    setName() { return this; }, setDepth() { return this; }, setScrollFactor() { return this; },
    clear() { return this; }, fillStyle() { return this; }, lineStyle() { return this; },
    fillRoundedRect() {}, strokeRoundedRect() {},
  };
  const scene = {
    events: { on: add, once: add, off: (name: string) => listeners.delete(name) },
    scale: { width: 720, height: 1400 }, time: { now: 0 },
    add: { graphics: () => display, container: () => display },
    game: { canvas: { getBoundingClientRect: () => ({ left: 20, top: 10, width: 360, height: 700 }) } },
    input: { manager: { pointers: [] } },
    mvvm: { config: { navigation: true }, configure: vi.fn(),
      root: { safeAreaInsets: { top: 0, bottom: 0, left: 0, right: 0 } } },
  };
  const guide = new Spotlight(scene as unknown as Phaser.Scene);
  return { scene, guide, listeners, display };
}

const target = { x: 100, y: 120, width: 100, height: 100 };
const key = (type: string, repeat = false) => window.dispatchEvent(Object.assign(
  new Event(type, { cancelable: true }), { code: 'Enter', repeat }));

it('确认后吞掉长按尾部，下一次独立输入恢复；关闭后恢复 MVVM 导航', () => {
  const { guide, scene } = fixture();
  guide.show({ target, text: '确认', keys: ['Enter'], onActivate: () => guide.hide() });
  expect(document.dispatchEvent(new Event('backbutton', { cancelable: true }))).toBe(false);
  expect(key('keydown')).toBe(false);
  expect(guide.active).toBe(false);
  expect(key('keydown', true)).toBe(false);
  expect(key('keyup')).toBe(false);
  expect(key('keydown')).toBe(true);
  expect(scene.mvvm.configure.mock.calls).toEqual([[{ navigation: false }], [{ navigation: true }]]);
});

it('拖拽关闭后不漏抬起；缺失目标超时解锁；场景销毁时撤销所有监听', () => {
  const { guide, scene, listeners, display } = fixture();
  const mouse = (type: string, clientX: number) => window.dispatchEvent(Object.assign(
    new Event(type, { cancelable: true }), { clientX, clientY: 85, button: 0 }));
  guide.show({ target, text: '拖动', onDrag: () => guide.hide() });
  expect(mouse('mousedown', 85)).toBe(false);
  expect(mouse('mousemove', 200)).toBe(false);
  expect(guide.active).toBe(false);
  expect(mouse('mouseup', 200)).toBe(false);
  expect(mouse('mousedown', 85)).toBe(true);
  const onMissing = vi.fn();
  guide.show({ target: () => null, text: '未加载', onMissing });
  scene.time.now = 1210;
  listeners.get('postupdate')!();
  expect(onMissing).toHaveBeenCalledOnce();
  expect(guide.active).toBe(false);
  guide.show({ target, text: '未完成' });
  listeners.get('shutdown')!();
  guide.destroy();
  expect(display.destroy).toHaveBeenCalledOnce();
  expect(listeners.size).toBe(0);
  expect(key('keydown')).toBe(true);
  expect(document.dispatchEvent(new Event('backbutton', { cancelable: true }))).toBe(true);
});
