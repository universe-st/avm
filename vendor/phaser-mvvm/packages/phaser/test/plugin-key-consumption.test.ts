/**
 * P2-4：场景键盘推进已消费的事件，不能再触发 MVVM 焦点控件激活。
 *
 * Phaser 先发 `keydown-SPACE`/`keydown-ENTER`（场景 handler），再发通用 `keydown`
 * （`KeyboardNavSource` → `MVVMPlugin.handleKeyEvent`）。场景推进后会打上 `Symbol.for('avm.uiKeyConsumed')`；
 * `handleKeyEvent` 必须跳过它，且不能用 `defaultPrevented` 代替（场景让路给焦点控件时也会
 * `preventDefault()` 阻止页面滚动）。
 */

import { beforeAll, describe, expect, it, vi } from 'vitest';
import { installDomStub } from './support/fake-renderer';

installDomStub();

type PluginModule = typeof import('../src/plugin');

const CONSUMED_KEY = Symbol.for('avm.uiKeyConsumed');

let pluginModule: PluginModule;

beforeAll(async () => {
  // 首次 import 会加载整个 Phaser（并行跑全包测试时可超过 Vitest 默认 5s）。
  pluginModule = await import('../src/plugin');
}, 30_000);

function keyEvent(init: { consumed?: boolean; defaultPrevented?: boolean } = {}) {
  const preventDefault = vi.fn();
  const event: Record<string | symbol, unknown> = {
    key: ' ',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    preventDefault,
  };
  if (init.consumed === true) event[CONSUMED_KEY] = true;
  return { event: event as unknown as KeyboardEvent, preventDefault };
}

/** Minimal MVVMPlugin instance: only the fields `handleKeyEvent` reads are populated. */
function pluginFor(pluginModule: PluginModule) {
  const activate = vi.fn(() => true);
  const focused = { onAction: null, activate };
  const handleAction = vi.fn((action: string) =>
    action === 'activate' ? focused.activate() : false,
  );
  const focusManager = { focusedWidget: focused, noteInput: vi.fn(), handleAction };
  const plugin = Object.create(pluginModule.MVVMPlugin.prototype) as unknown as {
    handledKeyEvents: Set<KeyboardEvent>;
    focusManager: typeof focusManager;
    handleKeyEvent(event: KeyboardEvent, action: 'activate' | null): boolean;
  };
  plugin.handledKeyEvents = new Set();
  plugin.focusManager = focusManager;
  return { plugin, focused, activate, handleAction, focusManager };
}

describe('MVVMPlugin scene-key consumption', () => {
  it('skips a key event already consumed by a scene handler', () => {
    const { plugin, focused, activate, handleAction, focusManager } = pluginFor(pluginModule);
    const { event, preventDefault } = keyEvent({ consumed: true });

    expect(pluginModule.isSceneConsumedKey(event)).toBe(true);
    expect(plugin.handleKeyEvent(event, 'activate')).toBe(false);
    expect(focused.onAction).toBeNull();
    expect(activate).not.toHaveBeenCalled();
    expect(handleAction).not.toHaveBeenCalled();
    expect(focusManager.noteInput).not.toHaveBeenCalled();
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it('defaultPrevented alone does not mean consumed: a focused widget still activates once', () => {
    const { plugin, focused, activate, handleAction, focusManager } = pluginFor(pluginModule);
    const { event, preventDefault } = keyEvent({ defaultPrevented: true });

    expect(pluginModule.isSceneConsumedKey(event)).toBe(false);
    expect(plugin.handleKeyEvent(event, 'activate')).toBe(true);
    expect(focusManager.noteInput).toHaveBeenCalledWith('keyboard');
    expect(handleAction).toHaveBeenCalledWith('activate', 'keyboard');
    expect(activate).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(focused.onAction).toBeNull();
  });

  it('continues to de-duplicate the same event object within one frame', () => {
    const { plugin, activate, handleAction } = pluginFor(pluginModule);
    const { event } = keyEvent();

    expect(plugin.handleKeyEvent(event, 'activate')).toBe(true);
    expect(plugin.handleKeyEvent(event, 'activate')).toBe(false);
    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(activate).toHaveBeenCalledTimes(1);
  });
});
