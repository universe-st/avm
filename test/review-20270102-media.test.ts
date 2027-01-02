import { EventEmitter } from 'node:events';
import type Phaser from 'phaser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BGM_TRACKS, SCENE_HOLD, sceneTrack } from '../src/audio/bgm-tracks';
import { BgmManager } from '../src/audio/bgm-manager';
import { SCENE_KEYS } from '../src/app/scene-keys';
import { settings } from '../src/app/settings';
import { mountVideoSurface, type VideoSurfaceHandle } from '../src/ui/video-surface';

/**
 * 2027-01-02 审查 P2-5 / P2-8 的回归护栏。
 *
 * - P2-5：video-surface 的背景层（填上下留边的装饰层）出错时只移除背景并记录诊断，
 *   不得调用 `options.onError`（那是前景 fatal 回调）；前景 error 仍照旧走 `onError`。
 *   用最小假 DOM 运行真实挂载逻辑，分别派发 backdrop-only / foreground error。
 * - P2-8：Phaser restart 复用同一个 Scene 对象，旧 fade 记录不能靠 `record.scene === scene` 判断。
 *   用假 Scene（EventEmitter shutdown + 共享 SoundManager + 可手动推进的 Tween）跑真实 BgmManager，
 *   验证同对象多次 restart 切歌、迟到 onComplete、SoundManager 只保留当前曲、fades/volumes 一致。
 */

// ---------------------------------------------------------------- P2-5 假 DOM

class FakeVideoEvent {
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

type FakeListener = (event: FakeVideoEvent) => void;

class FakeDomElement {
  readonly attrs = new Map<string, string>();
  readonly listeners = new Map<string, Set<FakeListener>>();
  readonly children: FakeDomElement[] = [];
  parent: FakeDomElement | null = null;
  style: { cssText: string; visibility: string; opacity: string } = {
    cssText: '',
    visibility: '',
    opacity: '',
  };
  textContent = '';
  type = '';
  playsInline = false;
  preload = '';
  muted = false;
  loop = false;
  paused = true;
  ended = false;
  readyState = 0;
  error: { code: number; message: string } | null = null;
  src = '';
  playCalls = 0;
  pauseCalls = 0;
  loadCalls = 0;
  constructor(readonly tagName: string) {}

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
    if (name === 'src') this.src = value;
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  removeAttribute(name: string): void {
    this.attrs.delete(name);
    if (name === 'src') this.src = '';
  }
  addEventListener(type: string, listener: FakeListener): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }
  removeEventListener(type: string, listener: FakeListener): void {
    this.listeners.get(type)?.delete(listener);
  }
  appendChild(child: FakeDomElement): FakeDomElement {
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
  play(): Promise<void> {
    this.playCalls += 1;
    this.paused = false;
    return Promise.resolve();
  }
  pause(): void {
    this.pauseCalls += 1;
    this.paused = true;
  }
  load(): void {
    this.loadCalls += 1;
  }
  dispatch(type: string): FakeVideoEvent {
    const event = new FakeVideoEvent(type);
    let node: FakeDomElement | null = this;
    while (node) {
      for (const listener of [...(node.listeners.get(type) ?? [])]) listener(event);
      if (event.propagationStopped) break;
      node = node.parent;
    }
    return event;
  }
}

interface FakeDomFixture {
  readonly body: FakeDomElement;
  readonly window: FakeDomElement;
}

function installFakeDom(): FakeDomFixture {
  const window = Object.assign(new FakeDomElement('#window'), {
    setTimeout: vi.fn(() => 1),
    requestAnimationFrame: vi.fn(),
  });
  const body = new FakeDomElement('body');
  window.appendChild(body);
  vi.stubGlobal('window', window);
  vi.stubGlobal('document', {
    body,
    createElement: (tag: string) => new FakeDomElement(tag),
  });
  return { body, window };
}

const asFakeElement = (element: unknown): FakeDomElement => element as FakeDomElement;

function bodyLayerIds(body: FakeDomElement): string[] {
  return body.children.map((element) => element.getAttribute('data-avm') ?? element.tagName);
}

// ---------------------------------------------------------------- P2-8 假 Scene / SoundManager / Tween

interface FakeTweenConfig {
  readonly targets: { volume: number };
  readonly volume: number;
  readonly duration: number;
  readonly ease?: string;
  readonly onUpdate?: () => void;
  readonly onComplete?: () => void;
}

class FakeTween {
  readonly from: number;
  readonly target: number;
  stopped = false;
  destroyed = false;
  completed = false;
  constructor(readonly config: FakeTweenConfig) {
    this.from = config.targets.volume;
    this.target = config.volume;
  }
  /** 推进到淡化的某个比例并触发 onUpdate（模拟真实逐帧更新）。 */
  seek(fraction: number): void {
    if (this.stopped || this.destroyed || this.completed) return;
    this.config.targets.volume = this.from + (this.target - this.from) * fraction;
    this.config.onUpdate?.();
  }
  /** 正常跑完：先走最终 onUpdate，再触发 onComplete。 */
  complete(): void {
    if (this.stopped || this.destroyed || this.completed) return;
    this.completed = true;
    this.config.targets.volume = this.target;
    this.config.onUpdate?.();
    this.config.onComplete?.();
  }
  /** 最坏情况：tween 已被 stop/destroy，但旧回调仍迟到执行（守卫必须忽略它）。 */
  lateComplete(): void {
    this.completed = true;
    this.config.targets.volume = this.target;
    this.config.onUpdate?.();
    this.config.onComplete?.();
  }
  stop(): void {
    this.stopped = true;
  }
  destroy(): void {
    this.destroyed = true;
  }
}

class FakeTweenManager {
  readonly created: FakeTween[] = [];
  add(config: FakeTweenConfig): FakeTween {
    const tween = new FakeTween(config);
    this.created.push(tween);
    return tween;
  }
  /** 模拟 Phaser TweenManager.shutdown → killAll → destroy：不触发 onComplete。 */
  shutdown(): void {
    for (const tween of this.created) {
      if (!tween.completed) tween.destroy();
    }
  }
}

class FakeSound {
  readonly key: string;
  readonly loop: boolean;
  volume: number;
  isPlaying = false;
  isPaused = false;
  destroyed = false;
  playCalls = 0;
  stopCalls = 0;
  private readonly manager: FakeSoundManager;
  constructor(manager: FakeSoundManager, key: string, config: { loop?: boolean; volume?: number }) {
    this.manager = manager;
    this.key = key;
    this.loop = config.loop === true;
    this.volume = config.volume ?? 1;
  }
  play(): boolean {
    this.playCalls += 1;
    this.isPlaying = true;
    this.isPaused = false;
    return true;
  }
  resume(): void {
    this.isPaused = false;
    this.isPlaying = true;
  }
  pause(): void {
    this.isPaused = true;
    this.isPlaying = false;
  }
  stop(): void {
    this.stopCalls += 1;
    this.isPlaying = false;
    this.isPaused = false;
  }
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    // 与 Phaser BaseSound.destroy 一致：destroy 内部先 stop()。
    this.stop();
    const index = this.manager.sounds.indexOf(this);
    if (index >= 0) this.manager.sounds.splice(index, 1);
  }
}

/** game 级 SoundManager：跨 Scene 共享（Phaser 的 scene.sound 就是全局管理器）。 */
class FakeSoundManager {
  readonly sounds: FakeSound[] = [];
  locked = false;
  private readonly events = new EventEmitter();
  add(key: string, config: { loop?: boolean; volume?: number } = {}): FakeSound {
    const sound = new FakeSound(this, key, config);
    this.sounds.push(sound);
    return sound;
  }
  once(event: string, listener: () => void): void {
    this.events.once(event, listener);
  }
  unlock(): void {}
}

class FakeScene {
  readonly scene: { readonly key: string };
  readonly events = new EventEmitter();
  readonly tweens = new FakeTweenManager();
  readonly sound: FakeSoundManager;
  readonly cache: { readonly audio: { exists: (key: string) => boolean } };
  constructor(key: string, sound: FakeSoundManager, audioKeys: ReadonlySet<string>) {
    this.scene = { key };
    this.sound = sound;
    this.cache = { audio: { exists: (audioKey) => audioKeys.has(audioKey) } };
  }
  /**
   * 模拟 Phaser 的 Scene restart：Scene 对象本身复用不变、SoundManager 仍是 game 级同一个，
   * 只有挂在场景上的 TweenManager 在 shutdown 时销毁全部 tween（onComplete 不会跑）。
   */
  restart(): void {
    this.tweens.shutdown();
    this.events.emit('shutdown');
  }
}

interface FadeRecordView {
  readonly tween: FakeTween;
  readonly scene: FakeScene;
  readonly generation: number;
  readonly token: symbol;
}

interface ManagerInternals {
  readonly fades: Map<FakeSound, FadeRecordView>;
  readonly volumes: Map<FakeSound, number>;
  readonly lifecycleGeneration: number;
}

const internalsOf = (manager: BgmManager): ManagerInternals =>
  manager as unknown as ManagerInternals;

const asPhaserScene = (scene: FakeScene): Phaser.Scene => scene as unknown as Phaser.Scene;

const ALL_TRACK_KEYS: ReadonlySet<string> = new Set(
  Object.values(BGM_TRACKS).map((track) => track.key),
);

function completeAllFades(manager: BgmManager): void {
  const internals = internalsOf(manager);
  let guard = 0;
  while (internals.fades.size > 0) {
    guard += 1;
    // 停顿的旧 tween 不会推进记录，说明表里遗留了死记录——直接失败，别死循环。
    if (guard > 100) throw new Error('fades 未能收尾（表里遗留了不会完成的 tween）');
    for (const record of [...internals.fades.values()]) record.tween.complete();
  }
}

const originalBgm = settings.bgm;
const originalMuted = settings.muted;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  settings.bgm = originalBgm;
  settings.muted = originalMuted;
});

describe('P2-5 video-surface 背景层错误隔离', () => {
  it('仅背景层 error：不调用 onError，记录诊断、移除背景，前景仍可播放并照常走 onError', async () => {
    const fixture = installFakeDom();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onError = vi.fn();
    const onEnded = vi.fn();
    let surface: VideoSurfaceHandle | null = null;
    surface = mountVideoSurface({
      src: '/assets/phone.mp4',
      layout: 'fill',
      zIndex: 2,
      autoPlay: false,
      onEnded,
      onError,
    });
    const handle = surface;
    const foreground = asFakeElement(handle.element);
    const backdrop = asFakeElement(handle.backdrop);
    expect(handle.backdrop).not.toBeNull();
    expect(bodyLayerIds(fixture.body)).toEqual([
      'video-shield', 'video', 'video', 'video-input-guard', 'button',
    ]);

    // 只让背景层触发媒体错误（前景没有 error）。
    backdrop.error = { code: 3, message: 'decoder exploded' };
    backdrop.dispatch('error');

    expect(onError).not.toHaveBeenCalled();
    expect(onEnded).not.toHaveBeenCalled();
    // 诊断记录：带模块前缀与可读原因。
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('video-surface');
    expect(warn.mock.calls[0]).toContain('media-error:decode · decoder exploded');
    // 背景被降级移除：暂停、摘 src、load 释放解码器、脱离 DOM，句柄不再暴露背景。
    expect(backdrop.paused).toBe(true);
    expect(backdrop.src).toBe('');
    expect(backdrop.getAttribute('src')).toBeNull();
    expect(backdrop.loadCalls).toBe(1);
    expect(backdrop.parent).toBeNull();
    expect(handle.backdrop).toBeNull();
    // 前景、盾牌、输入隔离层、跳过按钮原样保留。
    expect(bodyLayerIds(fixture.body)).toEqual([
      'video-shield', 'video', 'video-input-guard', 'button',
    ]);
    expect(foreground.parent).toBe(fixture.body);
    expect(foreground.src).toBe('/assets/phone.mp4');

    // 背景移除后 play() 不会再碰背景，前景照常起播。
    await handle.play();
    expect(foreground.paused).toBe(false);
    expect(foreground.playCalls).toBe(1);
    expect(backdrop.playCalls).toBe(0);

    // 之后前景再出错：仍走 onError，且原因不带 backdrop 前缀。
    foreground.error = { code: 3, message: 'foreground broken' };
    foreground.dispatch('error');
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('media-error:decode · foreground broken');

    // destroy 清理剩余节点/监听，且幂等。
    handle.destroy();
    expect(fixture.body.children).toEqual([]);
    expect(foreground.parent).toBeNull();
    expect(foreground.src).toBe('');
    expect(foreground.loadCalls).toBe(1);
    expect(foreground.listeners.get('error')?.size ?? 0).toBe(0);
    expect(foreground.listeners.get('ended')?.size ?? 0).toBe(0);
    expect(backdrop.listeners.get('error')?.size ?? 0).toBe(0);
    handle.destroy();
    expect(foreground.loadCalls).toBe(1);
  });

  it('前景 error：调用 onError 且原因正确、同因去重；不误删背景，destroy 释放两层无泄漏', () => {
    const fixture = installFakeDom();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onError = vi.fn();
    const handle = mountVideoSurface({
      src: '/assets/phone.mp4',
      layout: 'fill',
      zIndex: 1,
      autoPlay: false,
      skipLabel: '跳过视频',
      onError,
    });
    const foreground = asFakeElement(handle.element);
    const backdrop = asFakeElement(handle.backdrop);
    const guard = fixture.body.children.find(
      (element) => element.getAttribute('data-avm') === 'video-input-guard',
    )!;
    const skip = fixture.body.children.find((element) => element.tagName === 'button')!;
    expect(handle.backdrop).toBe(backdrop);
    expect(bodyLayerIds(fixture.body)).toEqual([
      'video-shield', 'video', 'video', 'video-input-guard', 'button',
    ]);

    // 前景 unsupported（MediaError.code = 4）。
    foreground.error = { code: 4, message: '' };
    foreground.dispatch('error');
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('media-error:unsupported');
    // 同一原因连发不刷屏。
    foreground.dispatch('error');
    expect(onError).toHaveBeenCalledTimes(1);
    // 前景错误保留现状：背景不被动掉，由调用方的兜底决定何时收尾。
    expect(warn).not.toHaveBeenCalled();
    expect(handle.backdrop).toBe(backdrop);
    expect(backdrop.parent).toBe(fixture.body);

    handle.destroy();
    expect(fixture.body.children).toEqual([]);
    expect(foreground.parent).toBeNull();
    expect(backdrop.parent).toBeNull();
    expect(foreground.src).toBe('');
    expect(backdrop.src).toBe('');
    expect(foreground.loadCalls).toBe(1);
    expect(backdrop.loadCalls).toBe(1);
    expect(foreground.listeners.get('error')?.size ?? 0).toBe(0);
    expect(foreground.listeners.get('ended')?.size ?? 0).toBe(0);
    expect(backdrop.listeners.get('error')?.size ?? 0).toBe(0);
    expect(guard.listeners.get('mousedown')?.size ?? 0).toBe(0);
    expect(skip.listeners.get('click')?.size ?? 0).toBe(0);
  });

  it('layout:contain 不建背景层：前景 error 仍走 onError', () => {
    installFakeDom();
    const onError = vi.fn();
    const handle = mountVideoSurface({
      src: '/assets/phone.mp4',
      layout: 'contain',
      autoPlay: false,
      onError,
    });
    expect(handle.backdrop).toBeNull();
    const foreground = asFakeElement(handle.element);
    foreground.error = { code: 2, message: 'net down' };
    foreground.dispatch('error');
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('media-error:network · net down');
    handle.destroy();
  });
});

describe('P2-8 BgmManager 场景生命周期代次', () => {
  it('同一 Scene 对象两次 restart 并切歌：SoundManager 只留当前曲，旧 fade 记录/旧声音全部收尾', () => {
    settings.bgm = 0.6;
    settings.muted = false;
    const manager = new BgmManager();
    const soundManager = new FakeSoundManager();
    const scene = new FakeScene(SCENE_KEYS.ch01Kitchen, soundManager, ALL_TRACK_KEYS);
    const phaserScene = asPhaserScene(scene);

    // 生命周期 1：进入御膳房，默认《梁上君子》。
    manager.enterScene(phaserScene);
    const first = soundManager.sounds[0]!;
    expect(soundManager.sounds).toEqual([first]);
    expect(first.key).toBe(BGM_TRACKS.ch01Kitchen.key);
    expect(manager.currentSound).toBe(first);
    expect(manager.currentBgmId).toBe('ch01Kitchen');
    const firstFadeIn = internalsOf(manager).fades.get(first)!;
    expect(firstFadeIn.generation).toBe(1);
    firstFadeIn.tween.seek(0.5); // 淡入未完成就 shutdown
    expect(first.volume).toBeGreaterThan(0);
    expect(first.volume).toBeLessThan(0.6);

    // restart #1：shutdown 销毁 tween（onComplete 不来），旧记录仍留在管理器表里。
    scene.restart();
    expect(manager.currentSceneKey).toBeNull();
    expect(firstFadeIn.tween.destroyed).toBe(true);
    expect(firstFadeIn.tween.completed).toBe(false);
    expect(internalsOf(manager).fades.get(first)).toBe(firstFadeIn);

    // 切追击曲（同一 Scene 对象）：旧曲淡出中，新曲淡入；旧代次记录必须已被替换。
    manager.enterScene(phaserScene, sceneTrack('ch01KitchenChase'));
    const second = soundManager.sounds[1]!;
    expect(second.key).toBe(BGM_TRACKS.ch01KitchenChase.key);
    expect(manager.currentSound).toBe(second);
    expect(manager.currentBgmId).toBe('ch01KitchenChase');
    expect(soundManager.sounds).toEqual([first, second]);
    const firstFadeOut = internalsOf(manager).fades.get(first)!;
    const secondFadeIn = internalsOf(manager).fades.get(second)!;
    expect(firstFadeOut).not.toBe(firstFadeIn);
    expect(firstFadeOut.generation).toBe(2);
    expect(secondFadeIn.generation).toBe(2);
    expect(firstFadeIn.tween.stopped).toBe(true);
    firstFadeOut.tween.seek(0.5);
    secondFadeIn.tween.seek(0.5);
    const secondHalfVolume = second.volume;
    expect(secondHalfVolume).toBeGreaterThan(0);
    expect(secondHalfVolume).toBeLessThan(0.6);

    // restart #2：这次两首都在 fade 中；旧代次记录（first 淡出 + second 淡入）都在表里。
    scene.restart();
    expect(firstFadeOut.tween.destroyed).toBe(true);
    expect(secondFadeIn.tween.destroyed).toBe(true);
    expect(internalsOf(manager).fades.size).toBe(2);

    // 生命周期 3：切到《刺王杀驾》。
    manager.enterScene(phaserScene, sceneTrack('ch01Battle'));
    const third = soundManager.sounds.at(-1)!;
    expect(third.key).toBe(BGM_TRACKS.ch01Battle.key);
    expect(manager.currentSound).toBe(third);
    expect(manager.currentBgmId).toBe('ch01Battle');
    // 上一代淡出中的 first 立刻 stop + destroy 并从 SoundManager 移除；
    // 当前曲 second 停旧 tween/删旧记录后交给本次 start 淡出；third 淡入。
    expect(first.destroyed).toBe(true);
    expect(first.isPlaying).toBe(false);
    expect(first.stopCalls).toBeGreaterThanOrEqual(1);
    expect(soundManager.sounds).toEqual([second, third]);
    const secondFadeOut = internalsOf(manager).fades.get(second)!;
    const thirdFadeIn = internalsOf(manager).fades.get(third)!;
    expect(secondFadeOut).not.toBe(secondFadeIn);
    expect(secondFadeOut.generation).toBe(3);
    expect(thirdFadeIn.generation).toBe(3);
    expect(internalsOf(manager).fades.size).toBe(2);

    // 旧代次 tween 的 onUpdate/onComplete 迟到：不得删掉新代次记录，也不得把音量写回旧目标。
    const secondBeforeLate = second.volume;
    expect(secondBeforeLate).toBeCloseTo(secondHalfVolume);
    firstFadeIn.tween.lateComplete();
    firstFadeOut.tween.lateComplete();
    secondFadeIn.tween.lateComplete(); // 上一代 second 的淡入 tween（与 gen3 的 second 淡出记录同一个 sound）
    expect(internalsOf(manager).fades.get(second)).toBe(secondFadeOut);
    expect(internalsOf(manager).fades.get(third)).toBe(thirdFadeIn);
    expect(secondFadeOut.tween.stopped).toBe(false);
    expect(thirdFadeIn.tween.stopped).toBe(false);
    expect(second.volume).toBeCloseTo(secondBeforeLate);
    expect(soundManager.sounds).toEqual([second, third]);

    // 跑完淡出/淡入后：只保留当前曲，fades 清空、volumes 与调试快照一致。
    completeAllFades(manager);
    expect(soundManager.sounds).toEqual([third]);
    expect(first.destroyed).toBe(true);
    expect(second.destroyed).toBe(true);
    expect(second.isPlaying).toBe(false);
    expect(third.destroyed).toBe(false);
    expect(third.isPlaying).toBe(true);
    expect(third.isPaused).toBe(false);
    expect(third.volume).toBeCloseTo(0.6);
    expect(internalsOf(manager).fades.size).toBe(0);
    expect([...internalsOf(manager).volumes.keys()]).toEqual([third]);
    expect(internalsOf(manager).volumes.get(third)).toBeCloseTo(0.6);
    const snapshot = manager.debugSnapshot();
    expect(snapshot.sceneKey).toBe(SCENE_KEYS.ch01Kitchen);
    expect(snapshot.currentId).toBe('ch01Battle');
    expect(snapshot.isPlaying).toBe(true);
    expect(snapshot.isPaused).toBe(false);
    expect(snapshot.volume).toBeCloseTo(0.6);
    expect(manager.currentSceneKey).toBe(SCENE_KEYS.ch01Kitchen);
  });

  it('旧代次 tween 的 onComplete 迟到，不会误删新代次记录或覆盖新目标音量', () => {
    settings.bgm = 0.8;
    settings.muted = false;
    const manager = new BgmManager();
    const soundManager = new FakeSoundManager();
    const scene = new FakeScene(SCENE_KEYS.ch01Dorm, soundManager, ALL_TRACK_KEYS);
    const phaserScene = asPhaserScene(scene);

    manager.enterScene(phaserScene);
    const sound = soundManager.sounds[0]!;
    const oldRecord = internalsOf(manager).fades.get(sound)!;
    const oldTween = oldRecord.tween;
    oldTween.seek(0.25);
    const partialVolume = sound.volume;
    expect(partialVolume).toBeGreaterThan(0);
    expect(partialVolume).toBeLessThan(0.8);

    // restart 同一 Scene 对象，改用 hold 绑定让同一首声音继续；同时把目标音量改成 0.4。
    scene.restart();
    settings.bgm = 0.4;
    manager.enterScene(phaserScene, SCENE_HOLD);
    const newRecord = internalsOf(manager).fades.get(sound);
    expect(newRecord).toBeDefined();
    expect(newRecord).not.toBe(oldRecord);
    expect(newRecord!.generation).toBe(oldRecord.generation + 1);
    expect(newRecord!.tween).not.toBe(oldTween);
    expect(newRecord!.tween.stopped).toBe(false);
    expect(soundManager.sounds).toEqual([sound]);

    // 旧代次 tween 的 onUpdate/onComplete 迟到（Phaser 已 stop/destroy 仍排进回调队列的最坏情况）。
    oldTween.lateComplete();
    expect(internalsOf(manager).fades.get(sound)).toBe(newRecord);
    expect(newRecord!.tween.stopped).toBe(false);
    expect(sound.volume).toBeCloseTo(partialVolume);
    expect(sound.volume).not.toBeCloseTo(0.8);

    newRecord!.tween.complete();
    expect(sound.volume).toBeCloseTo(0.4);
    expect(internalsOf(manager).fades.has(sound)).toBe(false);
    expect(internalsOf(manager).volumes.get(sound)).toBeCloseTo(0.4);
    expect(manager.currentSound).toBe(sound);
    expect(soundManager.sounds).toEqual([sound]);
  });

  it('跨到不同 Scene 也按代次收尾旧淡出曲，同样只保留当前曲', () => {
    settings.bgm = 0.6;
    settings.muted = false;
    const manager = new BgmManager();
    const soundManager = new FakeSoundManager();
    const sceneA = new FakeScene(SCENE_KEYS.ch01Dorm, soundManager, ALL_TRACK_KEYS);
    const sceneB = new FakeScene(SCENE_KEYS.ch01Kitchen, soundManager, ALL_TRACK_KEYS);
    const sceneC = new FakeScene(SCENE_KEYS.battleCh01, soundManager, ALL_TRACK_KEYS);

    manager.enterScene(asPhaserScene(sceneA));
    const first = soundManager.sounds[0]!;
    sceneA.restart();
    manager.enterScene(asPhaserScene(sceneB));
    const second = soundManager.sounds[1]!;
    expect(manager.currentBgmId).toBe('ch01Kitchen');
    expect(manager.currentSound).toBe(second);
    expect(soundManager.sounds).toEqual([first, second]);
    // 跨场景淡出由新场景的 tween 驱动。
    expect(internalsOf(manager).fades.get(first)!.scene).toBe(asPhaserScene(sceneB));

    // 新场景再次 shutdown（未等淡出结束）后进入第三场景：旧淡出曲必须被收尾。
    sceneB.restart();
    manager.enterScene(asPhaserScene(sceneC));
    const third = soundManager.sounds.at(-1)!;
    expect(third.key).toBe(BGM_TRACKS.ch01Battle.key);
    expect(first.destroyed).toBe(true);
    expect(first.stopCalls).toBeGreaterThanOrEqual(1);
    expect(manager.currentSound).toBe(third);
    completeAllFades(manager);
    expect(soundManager.sounds).toEqual([third]);
    expect(second.destroyed).toBe(true);
    expect(third.destroyed).toBe(false);
    expect(internalsOf(manager).fades.size).toBe(0);
    expect(internalsOf(manager).volumes.size).toBe(1);
  });
});
