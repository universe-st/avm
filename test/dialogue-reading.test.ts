import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import type { UIScene } from '@phaser-mvvm/phaser';
import { DialogueReading, PEEK_MS } from '../src/ui/dialogue-reading';
import { reducePortraitForLine } from '../src/story/portraits';

vi.mock('../src/ui/ui-pointer-guard', () => ({
  isPointerOnUiControl: (_scene: unknown, p: { control?: boolean }) => p.control,
}));
vi.mock('../src/theme/theme', () => ({ AVM_THEME: { colors: { overlay: 0 } } }));
vi.mock('../src/app/viewport', () => ({ getViewportPlan: () => ({ designWidth: 720, designHeight: 1280 }) }));

function setup() {
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const events = new EventEmitter();
  const input = new EventEmitter();
  const game = { events: new EventEmitter() };
  const modal = { top: null as object | null };
  const page = { visible: true, setVisible(v: boolean) { this.visible = v; } };
  const shade = { setOrigin: vi.fn().mockReturnThis(), setDepth: vi.fn().mockReturnThis(),
    setName: vi.fn().mockReturnThis(), setScrollFactor: vi.fn().mockReturnThis(), setVisible: vi.fn().mockReturnThis() };
  const scene = { events, input, game, page, mvvm: { modal }, add: { rectangle: () => shade } };
  const advance = vi.fn();
  const timer = { paused: false, getProgress: () => 0.35 };
  const reading = new DialogueReading(scene as unknown as UIScene, () => true, advance,
    () => timer as unknown as Phaser.Time.TimerEvent);
  reading.bind();
  const down = (id = 1) => reading.begin({ id, wasTouch: true } as Phaser.Input.Pointer);
  const frame = (ms: number) => { now += ms; events.emit('postupdate'); };
  return { reading, advance, frame, timer, down, page, events, input, game, modal, shade };
}

afterEach(() => vi.restoreAllMocks());

describe('共用对话阅读', () => {
  it('按下先停，短按只在同指松开时推进一次', () => {
    const s = setup();
    s.down(); s.down(2); s.frame(PEEK_MS - 1);
    s.input.emit('pointerup', { id: 2 });
    expect(s.timer.paused).toBe(true);
    expect(s.page.visible).toBe(true);
    expect(s.advance).not.toHaveBeenCalled();
    s.input.emit('pointerup', { id: 1 }); s.input.emit('pointerup', { id: 1 });
    expect(s.advance).toHaveBeenCalledTimes(1);
    expect(s.timer.paused).toBe(false);
  });
  it('长按只收页面和暗层，恢复同一个计时器', () => {
    const s = setup();
    s.down(); s.frame(PEEK_MS);
    expect(s.page.visible).toBe(false);
    expect(s.shade.setVisible).toHaveBeenLastCalledWith(false);
    expect(s.reading.remaining()).toBeCloseTo(0.65);
    s.input.emit('pointerup', { id: 1 });
    expect(s.page.visible).toBe(true);
    expect(s.timer.paused).toBe(false);
    expect(s.advance).not.toHaveBeenCalled();
  });
  it('移到按钮、系统取消和画布外松手都不翻页', () => {
    const s = setup();
    s.down(); s.input.emit('pointerup', { id: 1, control: true });
    s.down(); s.input.emit('pointerup', { id: 1, wasCanceled: true });
    s.down(); s.input.emit('pointerupoutside', { id: 1 });
    expect(s.advance).not.toHaveBeenCalled();
    expect(s.reading.pressed).toBe(false);
  });
  it('模态、失焦和场景销毁都解除隐藏，切场解绑', () => {
    const s = setup();
    s.down(); s.frame(500); s.modal.top = {}; s.frame(1);
    expect(s.page.visible).toBe(true);
    s.modal.top = null; s.down(); s.frame(500); s.game.events.emit('blur');
    expect(s.page.visible).toBe(true);
    s.down(); s.frame(500); s.events.emit('shutdown');
    expect(s.page.visible).toBe(true);
    expect(s.input.listenerCount('pointerup')).toBe(0);
    expect(s.game.events.listenerCount('blur')).toBe(0);
    expect(s.events.listenerCount('postupdate')).toBe(0);
  });
  it('系统行即使附带角色名也收脸', () => {
    expect(reducePortraitForLine({ speaker: '周全', systemNote: true }, { key: 'before' })).toEqual({ action: 'hide' });
  });
});
