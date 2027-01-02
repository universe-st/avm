import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi, type Mock } from 'vitest';
import {
  UI_KEY_CONSUMED,
  isUiKeyConsumed,
  markUiKeyConsumed,
  routeUiAdvanceKey,
  type UiKeyGuardHost,
} from '../src/ui/ui-key-guard';

/**
 * 2027-01-02 审查 P2-4：Space/Enter 场景推进与 MVVM 焦点控件激活必须互斥。
 *
 * 复现 Phaser 的真实事件顺序：同一个原生事件先发 `keydown-SPACE`/`keydown-ENTER`
 * （场景 handler），再发通用 `keydown`（MVVM 的 KeyboardNavSource → 焦点控件激活）。
 * 这里用 EventEmitter 串起两段，focusedWidget 用带 activate 的 fake 按钮代替真实 Button。
 */

interface TestKeyEvent {
  key: string;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  defaultPrevented: boolean;
  preventDefault(): void;
}

function makeKey(key: ' ' | 'Enter' | 'Escape', init: { repeat?: boolean } = {}): KeyboardEvent {
  const event: TestKeyEvent = {
    key,
    repeat: init.repeat ?? false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    defaultPrevented: false,
    preventDefault() {
      event.defaultPrevented = true;
    },
  };
  return event as unknown as KeyboardEvent;
}

interface FakeButton {
  readonly label: string;
  readonly activate: Mock<(source?: string) => boolean>;
}

function fakeButton(label: string): FakeButton {
  return { label, activate: vi.fn<(source?: string) => boolean>(() => true) };
}

interface FakeHost extends UiKeyGuardHost {
  focus: { focusedWidget: FakeButton | null };
  modal: { top: { name: string } | null };
}

function fakeHost(): FakeHost {
  return { focus: { focusedWidget: null }, modal: { top: null } };
}

/** MVVM 通用 `keydown` 侧：消费标志优先；否则 Space/Enter 激活当前焦点控件一次。 */
function attachMvvmKeyboard(keyboard: EventEmitter, host: FakeHost): void {
  keyboard.on('keydown', (event: KeyboardEvent) => {
    if (isUiKeyConsumed(event)) return;
    if (event.key === ' ' || event.key === 'Spacebar' || event.key === 'Enter') {
      host.focus.focusedWidget?.activate('keyboard');
    }
  });
}

/** Prologue / 寝室 / 金殿共用的事件管线：按键专属事件 → 场景路由 → 通用 keydown。 */
function createAdvanceHarness() {
  const keyboard = new EventEmitter();
  const host = fakeHost();
  const calls: string[] = [];
  const advance = vi.fn(() => {
    calls.push('advance');
  });
  const blocked = vi.fn(() => false);
  const sceneHandler = (event: KeyboardEvent) =>
    routeUiAdvanceKey(host, event, advance, { blocked });
  keyboard.on('keydown-SPACE', sceneHandler);
  keyboard.on('keydown-ENTER', sceneHandler);
  attachMvvmKeyboard(keyboard, host);

  const press = (key: ' ' | 'Enter', init: { repeat?: boolean } = {}) => {
    const event = makeKey(key, init);
    keyboard.emit(key === ' ' ? 'keydown-SPACE' : 'keydown-ENTER', event);
    // Phaser 紧接着用同一个事件对象发通用 keydown。
    keyboard.emit('keydown', event);
    return event as KeyboardEvent & { defaultPrevented: boolean };
  };

  return { keyboard, host, calls, advance, blocked, press };
}

describe('P2-4 · Space/Enter 与 MVVM 焦点控件互斥', () => {
  const buttons = ['自动播放', '快进', '跳过剧情', '跳过视频', '开启声音'];

  it('Tab 聚焦自动/快进/跳过等按钮后，Space 与 Enter 只激活目标按钮一次，不调用 advance', () => {
    for (const label of buttons) {
      for (const key of [' ', 'Enter'] as const) {
        const { host, advance, press } = createAdvanceHarness();
        const button = fakeButton(label);
        host.focus.focusedWidget = button;

        const event = press(key);

        expect(button.activate, `${label} + ${key}`).toHaveBeenCalledTimes(1);
        expect(button.activate, `${label} + ${key}`).toHaveBeenCalledWith('keyboard');
        expect(advance, `${label} + ${key}`).not.toHaveBeenCalled();
        expect(event.defaultPrevented, `${label} + ${key} 阻止页面滚动`).toBe(true);
        // 让路给焦点控件时不能打消费标志，否则 MVVM 不会激活按钮。
        expect(isUiKeyConsumed(event)).toBe(false);
      }
    }
  });

  it('未聚焦控件且无模态时，Space/Enter 仍推进一次并由场景消费该事件', () => {
    const { host, advance, calls, press } = createAdvanceHarness();
    host.focus.focusedWidget = null;
    host.modal.top = null;

    const space = press(' ');
    const enter = press('Enter');

    expect(advance).toHaveBeenCalledTimes(2);
    expect(calls).toEqual(['advance', 'advance']);
    expect(isUiKeyConsumed(space)).toBe(true);
    expect(isUiKeyConsumed(enter)).toBe(true);
    expect(space.defaultPrevented).toBe(true);
    expect(enter.defaultPrevented).toBe(true);

    // 同一个事件被后续路由再次看到时，消费标志挡住第二次推进。
    routeUiAdvanceKey(host, space, advance);
    expect(advance).toHaveBeenCalledTimes(2);
  });

  it('场景推进后同步出现焦点控件时，显式消费标志阻止 MVVM 再激活控件', () => {
    const { host, advance, calls, press } = createAdvanceHarness();
    const confirm = fakeButton('确认跳过');
    advance.mockImplementation(() => {
      calls.push('advance');
      // 模拟推进后同步弹出带焦点的确认控件/模态。
      host.focus.focusedWidget = confirm;
    });

    const event = press(' ');

    expect(advance).toHaveBeenCalledTimes(1);
    expect(confirm.activate).not.toHaveBeenCalled();
    expect(calls).toEqual(['advance']);
    expect(isUiKeyConsumed(event)).toBe(true);
  });

  it('模态打开时场景不推进；焦点在模态控件上时只激活模态控件一次', () => {
    const { host, advance, calls, press } = createAdvanceHarness();
    const modalOk = fakeButton('确认退出');
    host.modal.top = { name: '退出确认' };

    // 模态打开但焦点控件尚未建立：流程推进和按钮激活都不发生。
    host.focus.focusedWidget = null;
    press(' ');
    press('Enter');
    expect(advance).not.toHaveBeenCalled();
    expect(calls).toEqual([]);

    // 模态里的焦点控件拿到这一次按键（各按一次 = 各激活一次）。
    host.focus.focusedWidget = modalOk;
    press(' ');
    press('Enter');
    expect(advance).not.toHaveBeenCalled();
    expect(modalOk.activate).toHaveBeenCalledTimes(2);
    expect(calls).toEqual([]);
  });

  it('场景自身 blocked 守卫生效时既不推进也不消费，让 MVVM 仍可处理焦点控件', () => {
    const { advance, blocked, press } = createAdvanceHarness();
    blocked.mockReturnValue(true);

    const event = press(' ');

    expect(advance).not.toHaveBeenCalled();
    expect(isUiKeyConsumed(event)).toBe(false);
  });

  it('长按 repeat 事件保持早退：场景推进只认第一次按下', () => {
    const keyboard = new EventEmitter();
    const host = fakeHost();
    const advance = vi.fn();
    const sceneHandler = (event: KeyboardEvent) => {
      event.preventDefault();
      // 与寝室/金殿 onAdvanceKey 相同的早退顺序。
      if (event.repeat) return;
      routeUiAdvanceKey(host, event, advance);
    };
    keyboard.on('keydown-SPACE', sceneHandler);
    keyboard.on('keydown-ENTER', sceneHandler);
    attachMvvmKeyboard(keyboard, host);

    const press = (key: ' ' | 'Enter', repeat: boolean) => {
      const event = makeKey(key, { repeat });
      keyboard.emit(key === ' ' ? 'keydown-SPACE' : 'keydown-ENTER', event);
      keyboard.emit('keydown', event);
      return event;
    };

    expect(press(' ', true).defaultPrevented).toBe(true);
    expect(press('Enter', true).defaultPrevented).toBe(true);
    expect(advance).not.toHaveBeenCalled();
    press(' ', false);
    press('Enter', false);
    expect(advance).toHaveBeenCalledTimes(2);
  });
});

describe('P2-4 · 开场 skip 与焦点按钮', () => {
  function createOpeningHarness() {
    const keyboard = new EventEmitter();
    const host = fakeHost();
    const playClick = vi.fn();
    const finish = vi.fn();
    let leaving = false;
    const sceneSkip = vi.fn(() => {
      playClick();
      if (leaving) return;
      leaving = true;
      finish('skip');
    });
    const skipButton = fakeButton('跳过视频');
    skipButton.activate.mockImplementation(() => {
      playClick();
      if (!leaving) {
        leaving = true;
        finish('skip');
      }
      return true;
    });
    const soundButton = fakeButton('开启声音');
    const handleSkip = (event: KeyboardEvent) =>
      routeUiAdvanceKey(host, event, sceneSkip, { blocked: () => leaving });
    keyboard.on('keydown-SPACE', handleSkip);
    keyboard.on('keydown-ESC', handleSkip);
    attachMvvmKeyboard(keyboard, host);
    const press = (key: ' ' | 'Enter' | 'Escape') => {
      const event = makeKey(key);
      if (key === ' ') keyboard.emit('keydown-SPACE', event);
      else if (key === 'Escape') keyboard.emit('keydown-ESC', event);
      keyboard.emit('keydown', event);
      return event as KeyboardEvent & { defaultPrevented: boolean };
    };
    return { keyboard, host, playClick, finish, sceneSkip, skipButton, soundButton, press };
  }

  it('聚焦跳过视频后按 Space 只走按钮一次，不越过按钮直接 skip', () => {
    const h = createOpeningHarness();
    h.host.focus.focusedWidget = h.skipButton;

    const event = h.press(' ');

    expect(h.skipButton.activate).toHaveBeenCalledTimes(1);
    expect(h.sceneSkip).not.toHaveBeenCalled();
    expect(h.playClick).toHaveBeenCalledTimes(1);
    expect(h.finish).toHaveBeenCalledTimes(1);
    expect(isUiKeyConsumed(event)).toBe(false);
  });

  it('聚焦开启声音后按 Space 只激活声音按钮，不跳过整个开场', () => {
    const h = createOpeningHarness();
    h.host.focus.focusedWidget = h.soundButton;

    h.press(' ');

    expect(h.soundButton.activate).toHaveBeenCalledTimes(1);
    expect(h.sceneSkip).not.toHaveBeenCalled();
    expect(h.finish).not.toHaveBeenCalled();
  });

  it('开场模态打开时不 skip；未聚焦控件时 Space 仍直接跳过一次', () => {
    const h = createOpeningHarness();
    h.host.modal.top = { name: '退出确认' };
    h.press(' ');
    expect(h.sceneSkip).not.toHaveBeenCalled();
    expect(h.finish).not.toHaveBeenCalled();

    h.host.modal.top = null;
    h.host.focus.focusedWidget = null;
    const event = h.press(' ');
    expect(h.sceneSkip).toHaveBeenCalledTimes(1);
    expect(h.finish).toHaveBeenCalledTimes(1);
    expect(h.playClick).toHaveBeenCalledTimes(1);
    expect(isUiKeyConsumed(event)).toBe(true);

    // 长按/第二次按键被 leaving 挡住，不会重复触发跳过。
    h.press(' ');
    expect(h.finish).toHaveBeenCalledTimes(1);
    expect(h.playClick).toHaveBeenCalledTimes(1);
  });
});

describe('P2-4 · 场景接线', () => {
  const read = (path: string): string => readFileSync(path, 'utf8');

  it('序章/寝室/金殿/开场四个键盘入口都走集中路由 helper', () => {
    const prologue = read('src/scenes/prologue-scene.ts');
    const dorm = read('src/scenes/ch01-dorm-scene.ts');
    const palace = read('src/scenes/ch01-palace-scene.ts');
    const opening = read('src/scenes/ch01-opening-scene.ts');
    for (const source of [prologue, dorm, palace, opening]) {
      expect(source).toContain("from '../ui/ui-key-guard'");
      expect(source).toContain('routeUiAdvanceKey(');
    }
    expect(prologue).toMatch(/onAdvanceKey[\s\S]*?routeUiAdvanceKey\(this\.mvvm, event, \(\) => this\.advance\(\)/);
    const dormAdvance = dorm.slice(dorm.indexOf('private onAdvanceKey'), dorm.indexOf('private onScenePointerDown'));
    expect(dormAdvance).toContain('if (event.repeat) return;');
    expect(dormAdvance.indexOf('routeUiAdvanceKey(')).toBeLessThan(dormAdvance.indexOf('this.advanceDialogue()'));
    const palaceAdvance = palace.slice(palace.indexOf('private onAdvanceKey'), palace.indexOf('private onPointerDown'));
    expect(palaceAdvance).toContain('if (event.repeat) return;');
    expect(palaceAdvance.indexOf('routeUiAdvanceKey(')).toBeLessThan(palaceAdvance.indexOf('this.advance()'));
    const skip = opening.slice(opening.indexOf('private handleSkip'), opening.indexOf('protected content()'));
    expect(skip.indexOf('routeUiAdvanceKey(')).toBeLessThan(skip.indexOf("this.finish('skip')"));
  });

  it('消费标志使用 Symbol.for，vendor 的通用 keydown 路由能读到同一键', () => {
    expect(UI_KEY_CONSUMED).toBe(Symbol.for('avm.uiKeyConsumed'));
    const event = makeKey(' ');
    markUiKeyConsumed(event);
    expect((event as unknown as Record<symbol, unknown>)[Symbol.for('avm.uiKeyConsumed')]).toBe(true);
    expect(isUiKeyConsumed(event)).toBe(true);
  });
});
