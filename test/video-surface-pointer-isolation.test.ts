import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountVideoSurface } from '../src/ui/video-surface';

/**
 * 手机 CG 跳过按钮的指针事件隔离护栏（2026-12-19 用户实机反馈）。
 *
 * Phaser 的 MouseManager / TouchManager 除了 canvas 还在 window 上监听
 * mousedown / mouseup / touchstart / touchend（`input.windowEvents` 默认 true），
 * 对非 canvas 目标也会投进输入流程。手机 CG 的「跳过视频」是 DOM 按钮、
 * 位置正好压在右上角菜单图标上（390×844 下跳过 x≈265–376、菜单 x≈333–377）：
 * 只在 `click` 里 stopPropagation 已经太晚——松手时按钮已销毁、HUD 已恢复，
 * Phaser 收到的同一次 mouseup/touchend 就把底下的菜单点开（暂停界面）。
 *
 * 这里用最小假 DOM 走真实挂载逻辑，断言按下/抬起在按钮与隔离层就被消费，
 * 不冒泡到 window；同时跳过点击仍然能正常结束视频。
 */
class FakeEvent {
  defaultPrevented = false;
  propagationStopped = false;
  constructor(readonly type: string, readonly cancelable = true) {}
  preventDefault(): void {
    if (this.cancelable) this.defaultPrevented = true;
  }
  stopPropagation(): void {
    this.propagationStopped = true;
  }
}

type Listener = (event: FakeEvent) => void;

class FakeElement {
  readonly attrs = new Map<string, string>();
  readonly listeners = new Map<string, Set<Listener>>();
  readonly children: FakeElement[] = [];
  parent: FakeElement | null = null;
  style: Record<string, unknown> & { cssText: string } = {
    cssText: '', visibility: '', opacity: '',
  };
  textContent = '';
  type = '';
  playsInline = false;
  preload = '';
  muted = false;
  loop = false;
  paused = true;
  readyState = 0;
  error: { code: number; message: string } | null = null;
  src = '';
  constructor(readonly tagName: string) {}

  setAttribute(name: string, value: string): void { this.attrs.set(name, value); }
  getAttribute(name: string): string | null { return this.attrs.get(name) ?? null; }
  removeAttribute(name: string): void { this.attrs.delete(name); }
  addEventListener(type: string, listener: Listener): void {
    let set = this.listeners.get(type);
    if (!set) { set = new Set(); this.listeners.set(type, set); }
    set.add(listener);
  }
  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }
  appendChild(child: FakeElement): FakeElement {
    child.parent = this;
    this.children.push(child);
    return child;
  }
  remove(): void {
    if (!this.parent) return;
    const index = this.parent.children.indexOf(this);
    if (index >= 0) this.parent.children.splice(index, 1);
    this.parent = null;
  }
  play(): Promise<void> { this.paused = false; return Promise.resolve(); }
  pause(): void { this.paused = true; }
  load(): void {}
  dispatch(type: string): FakeEvent {
    const event = new FakeEvent(type);
    let node: FakeElement | null = this;
    while (node) {
      for (const listener of [...(node.listeners.get(type) ?? [])]) listener(event);
      if (event.propagationStopped) break;
      node = node.parent;
    }
    return event;
  }
}

interface Fixture {
  body: FakeElement;
  window: FakeElement;
  leaked: string[];
}

function installFakeDom(): Fixture {
  const window = Object.assign(new FakeElement('#window'), {
    setTimeout: vi.fn(() => 1),
    requestAnimationFrame: vi.fn(),
  });
  const body = new FakeElement('body');
  window.appendChild(body);
  const document = {
    body,
    createElement: (tag: string) => new FakeElement(tag),
  };
  vi.stubGlobal('window', window);
  vi.stubGlobal('document', document);
  const leaked: string[] = [];
  // 模拟 Phaser 在 window 上收到的输入（实际挂在 window.top 的冒泡阶段）。
  for (const type of ['mousedown', 'mouseup', 'touchstart', 'touchend', 'pointerdown', 'pointerup']) {
    window.addEventListener(type, () => leaked.push(type));
  }
  return { body, window, leaked };
}

afterEach(() => vi.unstubAllGlobals());

function mount(fixture: Fixture) {
  let surface: ReturnType<typeof mountVideoSurface> | null = null;
  // 与 cutscene-video 同一套时序：onEnded 里立刻 destroy 视频层。
  const onDone = vi.fn(() => surface?.destroy());
  surface = mountVideoSurface({
    src: '/assets/phone.mp4',
    layout: 'fill',
    zIndex: 2,
    skipLabel: '跳过视频',
    onEnded: onDone,
  });
  const guard = fixture.body.children.find((el) => el.getAttribute('data-avm') === 'video-input-guard');
  const skip = fixture.body.children.find((el) => el.tagName === 'button');
  expect(guard, '缺视频输入隔离层').toBeDefined();
  expect(skip, '缺跳过按钮').toBeDefined();
  return { surface: surface!, onDone, guard: guard!, skip: skip! };
}

describe('过场视频覆盖层的指针事件隔离', () => {
  it('隔离层在视频之上、跳过按钮之下', () => {
    const fixture = installFakeDom();
    const { guard, skip } = mount(fixture);
    const ids = fixture.body.children.map((el) => el.getAttribute('data-avm') ?? el.tagName);
    expect(ids).toEqual(['video-shield', 'video', 'video', 'video-input-guard', 'button']);
    expect(guard.style.cssText).toContain('pointer-events:auto');
    expect(guard.style.cssText).toContain('z-index:3;');
    expect(skip.style.cssText).toContain('z-index:4;');
    expect(fixture.body.children.indexOf(guard)).toBeLessThan(fixture.body.children.indexOf(skip));
  });

  it('点跳过：按下/抬起在按钮就被消费，不冒泡到 window', () => {
    const fixture = installFakeDom();
    const { onDone, skip } = mount(fixture);
    for (const type of ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup', 'touchend']) {
      const event = skip.dispatch(type);
      expect(event.propagationStopped, type).toBe(true);
      // 不能 preventDefault：否则移动端不会合成 click。
      expect(event.defaultPrevented, type).toBe(false);
    }
    expect(fixture.leaked).toEqual([]);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('点视频其它位置：隔离层吞掉整个手势，不落到 video 后面的 canvas/HUD', () => {
    const fixture = installFakeDom();
    const { guard } = mount(fixture);
    for (const type of [
      'pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup', 'touchend',
      'click', 'wheel', 'contextmenu',
    ]) {
      const event = guard.dispatch(type);
      expect(event.propagationStopped, type).toBe(true);
      expect(event.defaultPrevented, type).toBe(true);
    }
    expect(fixture.leaked).toEqual([]);
  });

  it('跳过点击仍然结束视频，并摘掉隔离层/按钮/视频层', () => {
    const fixture = installFakeDom();
    const { onDone, guard, skip } = mount(fixture);
    const click = skip.dispatch('click');
    expect(click.propagationStopped).toBe(true);
    expect(click.defaultPrevented).toBe(true);
    expect(onDone).toHaveBeenCalledOnce();
    expect(onDone).toHaveBeenCalledWith();
    expect(fixture.leaked).toEqual([]);
    expect(fixture.body.children).toEqual([]);
    expect(guard.listeners.get('mousedown')?.size ?? 0).toBe(0);
    expect(skip.listeners.get('mousedown')?.size ?? 0).toBe(0);
  });
});