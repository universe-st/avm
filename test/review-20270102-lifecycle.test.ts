import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settings } from '../src/app/settings';
import { TYPE_BLIP_KEYS } from '../src/assets/keys';

/**
 * 2027-01-02 审查 §6「假绿」整改：真实运行的生命周期护栏。
 *
 * 不再用 readFileSync + toContain 判断「源码里有这行」，而是用 fake scene / EventEmitter /
 * fake TextureManager / fake AudioContext / fake timer 真实触发 show / destroy / shutdown /
 * finish / dispose / UPDATE，断言调用确实发生、顺序正确、重复调用幂等、旧宿主回调不误杀新宿主。
 */

const phaserMock = vi.hoisted(() => {
  class FakeGraphics {
    static instances: FakeGraphics[] = [];
    readonly scene: unknown;
    name = '';
    visible = true;
    blendMode = 0;
    clearCalls = 0;
    fillRoundedRectCalls = 0;
    strokeRoundedRectCalls = 0;
    fillCircleCalls = 0;

    constructor(scene: unknown) {
      this.scene = scene;
      FakeGraphics.instances.push(this);
    }

    setName(name: string): this {
      this.name = name;
      return this;
    }

    setBlendMode(mode: number): this {
      this.blendMode = mode;
      return this;
    }

    setVisible(visible: boolean): this {
      this.visible = visible;
      return this;
    }

    clear(): this {
      this.clearCalls += 1;
      return this;
    }

    fillStyle(): this {
      return this;
    }

    fillRoundedRect(): this {
      this.fillRoundedRectCalls += 1;
      return this;
    }

    lineStyle(): this {
      return this;
    }

    strokeRoundedRect(): this {
      this.strokeRoundedRectCalls += 1;
      return this;
    }

    fillCircle(): this {
      this.fillCircleCalls += 1;
      return this;
    }
  }
  return {
    FakeGraphics,
    phaser: {
      default: {
        GameObjects: { Graphics: FakeGraphics, Events: { DESTROY: 'destroy' } },
        BlendModes: { ADD: 1 },
        Scenes: { Events: { SHUTDOWN: 'shutdown', UPDATE: 'update' } },
      },
    },
  };
});

vi.mock('phaser', () => phaserMock.phaser);

vi.mock('@phaser-mvvm/phaser', () => {
  const DARK_THEME = {
    name: 'dark',
    colors: { background: 0x0d1117, overlay: 0x000000, primary: 0x2f6feb },
    radius: { sm: 4, md: 8, lg: 12, pill: 999 },
  };
  return {
    DARK_THEME,
    setTheme: () => DARK_THEME,
    prefersReducedMotion: () => false,
    bindValue: (
      host: { __applyState?: (value: unknown) => void },
      read: () => unknown,
      apply: (value: unknown) => void,
    ) => {
      host.__applyState = (value) => apply(value);
      apply(read());
      return () => {};
    },
  };
});

const surfaceMock = vi.hoisted(() => {
  interface MountedSurface {
    options: {
      src: string;
      layout?: string;
      zIndex?: number;
      skipLabel?: string;
      onEnded?: () => void;
      onError?: (reason: string) => void;
    };
    handle: {
      element: { paused: boolean; ended: boolean };
      backdrop: null;
      muted: boolean;
      playCalls: number;
      destroyCalls: number;
      setMuted(): void;
      hide(): void;
      play(): Promise<void>;
      destroy(): void;
    };
  }
  const mounts: MountedSurface[] = [];
  return { mounts };
});

vi.mock('../src/ui/video-surface', () => ({
  mountVideoSurface: (options: {
    src: string;
    layout?: string;
    zIndex?: number;
    skipLabel?: string;
    onEnded?: () => void;
    onError?: (reason: string) => void;
  }) => {
    const handle = {
      element: { paused: true, ended: false },
      backdrop: null,
      muted: false,
      playCalls: 0,
      destroyCalls: 0,
      setMuted(): void {},
      hide(): void {},
      play(): Promise<void> {
        handle.playCalls += 1;
        return Promise.resolve();
      },
      destroy(): void {
        handle.destroyCalls += 1;
      },
    };
    surfaceMock.mounts.push({ options, handle });
    return handle;
  },
}));

import { AudioDirector } from '../src/audio/audio-director';
import { CiningSoundEngine, type CiningSoundHost } from '../src/audio/cining-sound';
import { decorateAttackButton } from '../src/ui/attack-button-fx';
import { playCutsceneVideo } from '../src/ui/cutscene-video';
import { FadedTextureRefs, PortraitLayer, fadedTextureRefs } from '../src/ui/portrait-layer';

const DEFAULT_SETTINGS = {
  sfx: settings.sfx,
  muted: settings.muted,
  motion: settings.motion,
};

beforeEach(() => {
  settings.sfx = 1;
  settings.muted = false;
  settings.motion = DEFAULT_SETTINGS.motion;
  vi.stubGlobal('document', {
    hidden: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal('window', {});
});

afterEach(() => {
  settings.sfx = DEFAULT_SETTINGS.sfx;
  settings.muted = DEFAULT_SETTINGS.muted;
  settings.motion = DEFAULT_SETTINGS.motion;
  vi.unstubAllGlobals();
});

// ---------------------------------------------------------------------------
// 1) portrait-layer：渐隐贴图引用计数
// ---------------------------------------------------------------------------

class FakePortraitImage {
  x: number;
  y: number;
  textureKey: string;
  alpha = 1;
  depth = 0;
  destroyed = false;

  constructor(x: number, y: number, key: string) {
    this.x = x;
    this.y = y;
    this.textureKey = key;
  }

  setOrigin(): this {
    return this;
  }

  setScrollFactor(): this {
    return this;
  }

  setDepth(depth: number): this {
    this.depth = depth;
    return this;
  }

  setAlpha(alpha: number): this {
    this.alpha = alpha;
    return this;
  }

  setDisplaySize(): this {
    return this;
  }

  setFlipX(): this {
    return this;
  }

  setX(x: number): this {
    this.x = x;
    return this;
  }

  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }

  setTexture(key: string): this {
    this.textureKey = key;
    return this;
  }

  destroy(): void {
    this.destroyed = true;
  }
}

function makePortraitScene(seedKeys: readonly string[]) {
  const keys = new Set(seedKeys);
  const created: string[] = [];
  const removed: string[] = [];
  const images: FakePortraitImage[] = [];
  const gradient = { addColorStop() {} };
  const textures = {
    exists: (key: string) => keys.has(key),
    get: (key: string) => ({ getSourceImage: () => ({ key }) }),
    createCanvas: (key: string) => {
      keys.add(key);
      created.push(key);
      return {
        context: {
          globalCompositeOperation: 'source-over',
          imageSmoothingEnabled: false,
          imageSmoothingQuality: 'low',
          fillStyle: null as unknown,
          clearRect() {},
          drawImage() {},
          createLinearGradient: () => gradient,
          createRadialGradient: () => gradient,
          fillRect() {},
        },
        refresh() {},
      };
    },
    remove: (key: string) => {
      removed.push(key);
      keys.delete(key);
    },
  };
  const tweens = {
    add() {
      return { remove() {} };
    },
    killTweensOf() {},
  };
  const scene = {
    textures,
    tweens,
    add: {
      image: (x: number, y: number, key: string) => {
        const image = new FakePortraitImage(x, y, key);
        images.push(image);
        return image;
      },
    },
  };
  return { scene, keys, created, removed, images };
}

describe('portrait-layer 渐隐贴图引用计数（真实运行）', () => {
  const layers: PortraitLayer[] = [];

  beforeEach(() => {
    vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844, devicePixelRatio: 2 });
  });

  afterEach(() => {
    for (const layer of layers) layer.destroy();
    layers.length = 0;
    expect(fadedTextureRefs.size, '用例结束后共享引用计数应归零').toBe(0);
  });

  function createLayer(scene: unknown): PortraitLayer {
    const layer = new PortraitLayer(scene as never, true);
    layers.push(layer);
    return layer;
  }

  it('纯 refcount seam：第二个持有者仍存活时不移除贴图，最后一个释放才移除，重复释放安全', () => {
    const refs = new FadedTextureRefs();
    const live = new Set(['derived']);
    const removed: string[] = [];
    const host = {
      textures: {
        exists: (key: string) => live.has(key),
        remove: (key: string) => {
          removed.push(key);
          live.delete(key);
        },
      },
    };
    expect(refs.retain('derived')).toBe(1);
    expect(refs.retain('derived')).toBe(2);
    expect(refs.count('derived')).toBe(2);

    expect(refs.release(host, 'derived')).toBe(1);
    expect(removed).toEqual([]);
    expect(live.has('derived')).toBe(true);
    expect(refs.count('derived')).toBe(1);

    expect(refs.release(host, 'derived')).toBe(0);
    expect(removed).toEqual(['derived']);
    expect(live.has('derived')).toBe(false);
    expect(refs.count('derived')).toBe(0);
    expect(refs.size).toBe(0);

    // 贴图已不在 / 计数已清空：再次 release 不会重复 remove，也不会抛错。
    expect(refs.release(host, 'derived')).toBe(0);
    expect(removed).toEqual(['derived']);
  });

  it('两个 PortraitLayer 共用同一张渐隐贴图：只烘焙一次，逐个 destroy 才移除，重复 destroy 不重复释放', () => {
    const sourceKey = 'img.char.portrait.ref_a';
    const env = makePortraitScene([sourceKey]);
    const layerA = createLayer(env.scene);
    const layerB = createLayer(env.scene);

    layerA.show(sourceKey, 'right');
    const derivedKeys = env.created.filter((key) => key.startsWith('__avm.portrait.fade.'));
    expect(derivedKeys).toHaveLength(1);
    const derived = derivedKeys[0]!;
    expect(fadedTextureRefs.count(derived)).toBe(1);

    layerB.show(sourceKey, 'right');
    expect(env.created.filter((key) => key.startsWith('__avm.portrait.fade.'))).toHaveLength(1);
    expect(fadedTextureRefs.count(derived)).toBe(2);
    expect(env.removed).toEqual([]);

    // 同层重复 show 同一 key：不再重复 retain。
    layerA.show(sourceKey, 'right');
    expect(fadedTextureRefs.count(derived)).toBe(2);

    layerA.destroy();
    expect(fadedTextureRefs.count(derived)).toBe(1);
    expect(env.keys.has(derived)).toBe(true);
    expect(env.removed).toEqual([]);
    expect(env.images.some((image) => image.destroyed)).toBe(true);

    // destroy 幂等：不重复释放引用，也不重复 remove。
    layerA.destroy();
    expect(fadedTextureRefs.count(derived)).toBe(1);
    expect(env.removed).toEqual([]);

    layerB.destroy();
    expect(fadedTextureRefs.count(derived)).toBe(0);
    expect(env.removed).toEqual([derived]);
    expect(env.keys.has(derived)).toBe(false);
  });

  it('soft 换图保留旧图引用，destroy 时一次性释放本层用过的全部渐隐贴图', () => {
    const keyA = 'img.char.portrait.ref_soft_a';
    const keyB = 'img.char.portrait.ref_soft_b';
    const env = makePortraitScene([keyA, keyB]);
    const layer = createLayer(env.scene);

    layer.show(keyA, 'right');
    layer.show(keyB, 'right', { soft: true });
    const derivedKeys = env.created.filter((key) => key.startsWith('__avm.portrait.fade.'));
    expect(derivedKeys).toHaveLength(2);
    for (const key of derivedKeys) expect(fadedTextureRefs.count(key)).toBe(1);

    // 再切回旧图：Set 已记录，不重复 retain。
    layer.show(keyA, 'right', { soft: true });
    for (const key of derivedKeys) expect(fadedTextureRefs.count(key)).toBe(1);

    layer.destroy();
    for (const key of derivedKeys) expect(fadedTextureRefs.count(key)).toBe(0);
    expect([...env.removed].sort()).toEqual([...derivedKeys].sort());
  });
});

// ---------------------------------------------------------------------------
// 2) audio-director：shutdown 清 blips / loops
// ---------------------------------------------------------------------------

class FakeSound {
  readonly id: string;
  playCalls = 0;
  stopCalls = 0;
  destroyCalls = 0;
  onceCalls = 0;
  volume = 1;
  rate = 1;

  constructor(
    readonly key: string,
    index: number,
    private readonly log: string[],
  ) {
    this.id = `${key}#${index}`;
  }

  play(): void {
    this.playCalls += 1;
  }

  stop(): void {
    this.stopCalls += 1;
    this.log.push(`${this.id}:stop`);
  }

  destroy(): void {
    this.destroyCalls += 1;
    this.log.push(`${this.id}:destroy`);
  }

  once(_event: string, _listener: () => void): this {
    this.onceCalls += 1;
    return this;
  }
}

function makeAudioScene(keys: readonly string[], log: string[]) {
  const events = new EventEmitter();
  const sounds: FakeSound[] = [];
  let index = 0;
  const scene = {
    events,
    cache: { audio: { exists: (key: string) => keys.includes(key) } },
    tweens: {
      killTweensOf: () => {
        log.push('tweens:kill');
      },
    },
    sound: {
      locked: false,
      add: (key: string) => {
        const sound = new FakeSound(key, index, log);
        index += 1;
        sounds.push(sound);
        log.push(`add:${sound.id}`);
        return sound;
      },
      pauseAll() {},
      resumeAll() {},
      unlock() {},
    },
  };
  return { scene, sounds, events };
}

describe('audio-director shutdown 释放（真实 EventEmitter/假 Sound）', () => {
  it('shutdown：先 blips(stop→destroy) 再 loops(stop→destroy)，清空登记表并脱离宿主；重复触发幂等', () => {
    const log: string[] = [];
    const env = makeAudioScene(
      [TYPE_BLIP_KEYS.narrator, 'audio.test.loop_a', 'audio.test.loop_b'],
      log,
    );
    const director = new AudioDirector();
    director.attach(env.scene as never);
    director.playTypeBlip('narrator');
    const blip = env.sounds.find((sound) => sound.key === TYPE_BLIP_KEYS.narrator)!;
    expect(blip.playCalls).toBe(1);
    expect(director.playLoop('audio.test.loop_a')).not.toBeNull();
    expect(director.playSfxAt('audio.test.loop_b', { loop: true })).not.toBeNull();
    const loopA = env.sounds.find((sound) => sound.key === 'audio.test.loop_a')!;
    const loopB = env.sounds.find((sound) => sound.key === 'audio.test.loop_b')!;
    expect(director.activeLoopKeys).toEqual(['audio.test.loop_a', 'audio.test.loop_b']);

    log.length = 0;
    env.events.emit('shutdown');
    expect(log).toEqual([
      `${blip.id}:stop`,
      `${blip.id}:destroy`,
      'tweens:kill',
      `${loopA.id}:stop`,
      `${loopA.id}:destroy`,
      'tweens:kill',
      `${loopB.id}:stop`,
      `${loopB.id}:destroy`,
    ]);
    expect(director.activeLoopKeys).toEqual([]);
    expect(blip.destroyCalls).toBe(1);
    expect(loopA.destroyCalls).toBe(1);
    expect(loopB.destroyCalls).toBe(1);

    // 宿主已脱离：之后不会再向旧场景 sound.add 建音。
    const addedBefore = env.sounds.length;
    expect(director.playSfxAt('audio.test.loop_a')).toBeNull();
    expect(env.sounds.length).toBe(addedBefore);

    // 再次触发 / 再次 stopAllLoops 幂等，不会二次 stop/destroy。
    env.events.emit('shutdown');
    director.stopAllLoops();
    expect(blip.stopCalls).toBe(1);
    expect(blip.destroyCalls).toBe(1);
    expect(loopA.stopCalls).toBe(1);
    expect(loopA.destroyCalls).toBe(1);
    expect(loopB.stopCalls).toBe(1);
    expect(loopB.destroyCalls).toBe(1);
  });

  it('同一场景重复 attach 注册多个 once 回调：shutdown 时仍只释放一次', () => {
    const log: string[] = [];
    const env = makeAudioScene([TYPE_BLIP_KEYS.narrator, 'audio.test.loop_a'], log);
    const director = new AudioDirector();
    director.attach(env.scene as never);
    director.attach(env.scene as never);
    director.playTypeBlip('narrator');
    director.playLoop('audio.test.loop_a');
    const blip = env.sounds.find((sound) => sound.key === TYPE_BLIP_KEYS.narrator)!;
    const loop = env.sounds.find((sound) => sound.key === 'audio.test.loop_a')!;

    env.events.emit('shutdown');
    expect(blip.stopCalls).toBe(1);
    expect(blip.destroyCalls).toBe(1);
    expect(loop.stopCalls).toBe(1);
    expect(loop.destroyCalls).toBe(1);
    expect(director.activeLoopKeys).toEqual([]);
  });

  it('旧宿主迟到的 shutdown 不误杀新宿主循环音；attach 新宿主时旧 blips 立即释放', () => {
    const log: string[] = [];
    const sceneA = makeAudioScene([TYPE_BLIP_KEYS.narrator, 'audio.test.loop_a'], log);
    const sceneB = makeAudioScene(['audio.test.loop_b'], log);
    const director = new AudioDirector();
    director.attach(sceneA.scene as never);
    director.playTypeBlip('narrator');
    const blipA = sceneA.sounds.find((sound) => sound.key === TYPE_BLIP_KEYS.narrator)!;
    director.playLoop('audio.test.loop_a');
    const loopA = sceneA.sounds.find((sound) => sound.key === 'audio.test.loop_a')!;

    director.attach(sceneB.scene as never);
    expect(blipA.stopCalls).toBe(1);
    expect(blipA.destroyCalls).toBe(1);

    director.playLoop('audio.test.loop_b');
    const loopB = sceneB.sounds.find((sound) => sound.key === 'audio.test.loop_b')!;

    // A 的 shutdown 迟到：当前宿主已是 B，不得收掉 B 的循环音（也不得清空登记表）。
    sceneA.events.emit('shutdown');
    expect(loopB.stopCalls).toBe(0);
    expect(loopB.destroyCalls).toBe(0);
    expect(director.activeLoopKeys).toEqual(['audio.test.loop_a', 'audio.test.loop_b']);

    // B 的 shutdown 才真正收尾：登记表里所有循环音（含旧场景遗留）统一停掉。
    sceneB.events.emit('shutdown');
    expect(loopA.stopCalls).toBe(1);
    expect(loopA.destroyCalls).toBe(1);
    expect(loopB.stopCalls).toBe(1);
    expect(loopB.destroyCalls).toBe(1);
    expect(director.activeLoopKeys).toEqual([]);
  });

  it('playLoop 旧句柄不误杀同名新实例；句柄 stop 幂等', () => {
    const log: string[] = [];
    const env = makeAudioScene(['audio.test.loop_same'], log);
    const director = new AudioDirector();
    director.attach(env.scene as never);
    const first = director.playLoop('audio.test.loop_same');
    expect(first).not.toBeNull();
    const firstSound = env.sounds[0]!;

    const second = director.playLoop('audio.test.loop_same');
    expect(second).not.toBeNull();
    const secondSound = env.sounds[1]!;
    // 同名重复登记会先释放旧实例。
    expect(firstSound.stopCalls).toBe(1);
    expect(firstSound.destroyCalls).toBe(1);

    // 旧句柄的 stop 不能停掉新实例。
    first!.stop();
    expect(secondSound.stopCalls).toBe(0);
    expect(director.activeLoopKeys).toEqual(['audio.test.loop_same']);

    second!.stop();
    expect(secondSound.stopCalls).toBe(1);
    expect(secondSound.destroyCalls).toBe(1);
    expect(director.activeLoopKeys).toEqual([]);
    // 幂等：已停过的句柄再 stop 不会二次释放。
    second!.stop();
    expect(secondSound.stopCalls).toBe(1);
    expect(secondSound.destroyCalls).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// 3) cining-sound：bedStopTimers / clearTimeout / 宿主切换
// ---------------------------------------------------------------------------

class FakeParam {
  value = 0;
  readonly calls: string[] = [];

  setValueAtTime(value: number, time: number): this {
    this.value = value;
    this.calls.push(`set:${value}@${time}`);
    return this;
  }

  linearRampToValueAtTime(value: number, time: number): this {
    this.value = value;
    this.calls.push(`linear:${value}@${time}`);
    return this;
  }

  exponentialRampToValueAtTime(value: number, time: number): this {
    this.value = value;
    this.calls.push(`exp:${value}@${time}`);
    return this;
  }

  setTargetAtTime(value: number, time: number, constant: number): this {
    this.value = value;
    this.calls.push(`target:${value}@${time}/${constant}`);
    return this;
  }

  cancelScheduledValues(time: number): this {
    this.calls.push(`cancel@${time}`);
    return this;
  }
}

class FakeAudioNode {
  readonly outputs: FakeAudioNode[] = [];
  disconnected = false;

  constructor(
    readonly id: string,
    protected readonly log: string[],
  ) {}

  connect<T extends FakeAudioNode>(destination: T): T {
    this.outputs.push(destination);
    return destination;
  }

  disconnect(): void {
    this.disconnected = true;
    this.log.push(`${this.id}:disconnect`);
  }
}

class FakeGain extends FakeAudioNode {
  readonly gain = new FakeParam();
}

class FakeFilter extends FakeAudioNode {
  type: BiquadFilterType = 'lowpass';
  readonly frequency = new FakeParam();
  readonly Q = new FakeParam();
  readonly detune = new FakeParam();
}

class FakeSource extends FakeAudioNode {
  buffer: unknown = null;
  loop = false;
  stopped = false;
  stopCalls = 0;
  startCalls = 0;
  readonly frequency = new FakeParam();
  readonly detune = new FakeParam();
  type = 'sine';
  private readonly listeners = new Set<() => void>();

  start(): void {
    this.startCalls += 1;
  }

  stop(time?: number): void {
    if (time !== undefined) return;
    this.stopCalls += 1;
    this.log.push(`${this.id}:stop`);
    if (this.stopped) return;
    this.stopped = true;
    for (const listener of this.listeners) listener();
  }

  addEventListener(event: string, listener: () => void): void {
    if (event === 'ended') this.listeners.add(listener);
  }
}

class FakeAnalyser extends FakeAudioNode {
  fftSize = 2048;

  getFloatTimeDomainData(target: Float32Array): void {
    target.fill(0);
  }
}

class FakeAudioContext {
  readonly sampleRate = 48000;
  currentTime = 1;
  state: AudioContextState = 'running';
  readonly log: string[] = [];
  readonly destination: FakeAudioNode;
  readonly gains: FakeGain[] = [];
  readonly sources: FakeSource[] = [];
  private sequence = 0;

  constructor() {
    this.destination = new FakeAudioNode('dest', this.log);
  }

  private nextId(prefix: string): string {
    const id = `${prefix}${this.sequence}`;
    this.sequence += 1;
    return id;
  }

  createGain(): FakeGain {
    const node = new FakeGain(this.nextId('gain'), this.log);
    this.gains.push(node);
    return node;
  }

  createBiquadFilter(): FakeFilter {
    return new FakeFilter(this.nextId('filter'), this.log);
  }

  createOscillator(): FakeSource {
    const node = new FakeSource(this.nextId('osc'), this.log);
    this.sources.push(node);
    return node;
  }

  createBufferSource(): FakeSource {
    const node = new FakeSource(this.nextId('buf'), this.log);
    this.sources.push(node);
    return node;
  }

  createBuffer(_channels: number, length: number): { length: number; getChannelData: () => Float32Array } {
    return { length, getChannelData: () => new Float32Array(length) };
  }

  createAnalyser(): FakeAnalyser {
    return new FakeAnalyser(this.nextId('analyser'), this.log);
  }

  resume(): Promise<void> {
    return Promise.resolve();
  }
}

function makeCiningHost(context: FakeAudioContext | null) {
  const listeners: Array<() => void> = [];
  let registrations = 0;
  const host: CiningSoundHost = {
    sound: context
      ? { context: context as unknown as AudioContext, destination: context.destination }
      : {},
    events: {
      once(_event: string, listener: () => void) {
        registrations += 1;
        listeners.push(listener);
        return undefined;
      },
    },
  };
  return {
    host,
    registrations: () => registrations,
    emitShutdown() {
      for (const listener of [...listeners]) listener();
    },
  };
}

describe('cining-sound bedStopTimers / clearTimeout / 宿主切换（真实假 AudioContext + fake timers）', () => {
  let engine: CiningSoundEngine;

  beforeEach(() => {
    vi.useFakeTimers();
    engine = new CiningSoundEngine();
  });

  afterEach(() => {
    engine.destroy();
    vi.useRealTimers();
  });

  it('stopAmbience 淡出窗口内 destroy：clearTimeout 清掉挂起定时器并立即补停旧床，且不重复 stop', () => {
    const context = new FakeAudioContext();
    const fake = makeCiningHost(context);
    engine.attach(fake.host);
    expect(engine.startAmbience(fake.host, { level: 0.6 })).toBe(true);
    const bedSources = [...context.sources];
    const bedOut = context.gains[0]!;
    expect(bedSources).toHaveLength(4);

    engine.stopAmbience();
    expect(engine.ambientActive).toBe(false);
    // 180ms 淡出窗口内：源还没停，定时器挂起中。
    expect(bedSources.every((source) => source.stopCalls === 0)).toBe(true);
    expect(vi.getTimerCount()).toBe(1);

    engine.destroy();
    expect(bedSources.every((source) => source.stopped)).toBe(true);
    expect(bedSources.map((source) => source.stopCalls)).toEqual([1, 1, 1, 1]);
    expect(bedOut.disconnected).toBe(true);
    expect(vi.getTimerCount()).toBe(0);

    // 时间推进后挂起的旧定时器不会复活再 stop 一次。
    vi.advanceTimersByTime(500);
    expect(bedSources.map((source) => source.stopCalls)).toEqual([1, 1, 1, 1]);
    expect(() => engine.destroy()).not.toThrow();
    expect(bedSources.map((source) => source.stopCalls)).toEqual([1, 1, 1, 1]);
  });

  it('destroy 顺序：先停一次性 voice，再停环境床；所有定时器清空', () => {
    const context = new FakeAudioContext();
    const fake = makeCiningHost(context);
    engine.attach(fake.host);
    engine.startAmbience(fake.host, { level: 0.6 });
    const bedSources = context.sources.slice(0, 4);
    expect(bedSources).toHaveLength(4);
    expect(engine.stoneTenon()).toBe(true);
    const voiceSources = context.sources.slice(4);
    expect(voiceSources.length).toBeGreaterThan(3);

    const logStart = context.log.length;
    engine.destroy();
    const disposeLog = context.log.slice(logStart);

    const lastVoiceStop = Math.max(
      ...voiceSources.map((source) => disposeLog.indexOf(`${source.id}:stop`)),
    );
    const firstBedStop = Math.min(
      ...bedSources.map((source) => disposeLog.indexOf(`${source.id}:stop`)),
    );
    expect(lastVoiceStop).toBeGreaterThanOrEqual(0);
    expect(firstBedStop).toBeGreaterThan(lastVoiceStop);
    expect(voiceSources.every((source) => source.stopped)).toBe(true);
    expect(bedSources.every((source) => source.stopped)).toBe(true);
    expect(bedSources.map((source) => source.stopCalls)).toEqual([1, 1, 1, 1]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('换宿主时补停旧床并清掉旧定时器；旧宿主迟到的 shutdown 不误杀新宿主，新宿主收尾幂等', () => {
    const contextA = new FakeAudioContext();
    const contextB = new FakeAudioContext();
    const hostA = makeCiningHost(contextA);
    const hostB = makeCiningHost(contextB);
    engine.attach(hostA.host);
    engine.startAmbience(hostA.host, { level: 0.6 });
    const sourcesA = [...contextA.sources];
    expect(sourcesA).toHaveLength(4);

    engine.stopAmbience();
    expect(vi.getTimerCount()).toBe(1);
    engine.attach(hostB.host);
    // 旧图 dispose 必须补停淡出窗口里的旧床并清掉旧定时器。
    expect(sourcesA.every((source) => source.stopped)).toBe(true);
    expect(sourcesA.map((source) => source.stopCalls)).toEqual([1, 1, 1, 1]);
    expect(vi.getTimerCount()).toBe(0);
    expect(engine.ready).toBe(true);

    expect(engine.startAmbience(hostB.host, { level: 0.4 })).toBe(true);
    expect(hostB.registrations()).toBe(1);
    const sourcesB = [...contextB.sources];
    expect(sourcesB).toHaveLength(4);
    expect(engine.ambientActive).toBe(true);

    // 旧宿主迟到的 shutdown：当前宿主已是 B，不得停掉 B 的床/销毁图。
    hostA.emitShutdown();
    expect(engine.ready).toBe(true);
    expect(engine.ambientActive).toBe(true);
    expect(sourcesB.every((source) => source.stopCalls === 0)).toBe(true);

    // 新宿主 shutdown：停床、断开图、脱离宿主；repeat 调用幂等。
    hostB.emitShutdown();
    expect(engine.ready).toBe(false);
    expect(engine.ambientActive).toBe(false);
    expect(sourcesB.every((source) => source.stopped)).toBe(true);
    expect(sourcesB.map((source) => source.stopCalls)).toEqual([1, 1, 1, 1]);
    expect(vi.getTimerCount()).toBe(0);

    hostB.emitShutdown();
    hostA.emitShutdown();
    expect(sourcesB.map((source) => source.stopCalls)).toEqual([1, 1, 1, 1]);
    expect(sourcesA.map((source) => source.stopCalls)).toEqual([1, 1, 1, 1]);
  });
});

// ---------------------------------------------------------------------------
// 4) cutscene-video：stallTimer.remove / finish 幂等 / 旧实例隔离
// ---------------------------------------------------------------------------

interface FakeDelayedTimer {
  readonly ms: number;
  readonly callback: () => void;
  removed: number;
  fired: boolean;
  remove(): void;
}

function makeCutsceneScene(url?: string) {
  const log: string[] = [];
  const timers: FakeDelayedTimer[] = [];
  const canvas = { style: { position: 'static', zIndex: '0' } };
  const scene = {
    cache: { video: { get: () => (url === undefined ? undefined : { url }) } },
    game: { canvas },
    time: {
      delayedCall(ms: number, callback: () => void): FakeDelayedTimer {
        const timer: FakeDelayedTimer = {
          ms,
          callback,
          removed: 0,
          fired: false,
          remove() {
            timer.removed += 1;
            log.push(`timer:remove:${ms}`);
          },
        };
        timers.push(timer);
        return timer;
      },
    },
  };
  return { scene, timers, log, canvas };
}

describe('cutscene-video finish/destroy 生命周期（假挂载层 + 手动定时器）', () => {
  beforeEach(() => {
    surfaceMock.mounts.length = 0;
  });

  it('正常结束：先 remove 兜底/卡死定时器，再销毁 surface，最后回调；canvas 还原；重复 destroy/迟到回调幂等', () => {
    const env = makeCutsceneScene('assets/cg/test.mp4');
    const done: string[] = [];
    const handle = playCutsceneVideo(
      env.scene as never,
      'cg.test',
      (reason) => {
        done.push(reason);
        env.log.push(`done:${reason}`);
      },
      { skipLabel: '跳过视频' },
    );
    expect(surfaceMock.mounts).toHaveLength(1);
    const mounted = surfaceMock.mounts[0]!;
    expect(mounted.options.src).toBe('assets/cg/test.mp4');
    expect(mounted.options.layout).toBe('fill');
    expect(mounted.options.zIndex).toBe(2);
    expect(mounted.options.skipLabel).toBe('跳过视频');
    expect(mounted.handle.playCalls).toBe(1);
    expect(env.timers.map((timer) => timer.ms)).toEqual([400]);
    expect(env.canvas.style).toEqual({ position: 'relative', zIndex: '1' });

    const mountDestroy = mounted.handle.destroy.bind(mounted.handle);
    mounted.handle.destroy = () => {
      env.log.push('surface:destroy');
      mountDestroy();
    };

    // 400ms 时仍暂停 → 挂 6s 卡死定时器。
    mounted.handle.element.paused = true;
    env.timers[0]!.callback();
    expect(env.timers.map((timer) => timer.ms)).toEqual([400, 6000]);
    const fallbackTimer = env.timers[0]!;
    const stallTimer = env.timers[1]!;

    // 之后自然播完：finish('ended')。
    mounted.handle.element.ended = true;
    mounted.options.onEnded?.();
    expect(done).toEqual(['ended']);
    expect(fallbackTimer.removed).toBe(1);
    expect(stallTimer.removed).toBe(1);
    expect(mounted.handle.destroyCalls).toBe(1);
    expect(env.canvas.style).toEqual({ position: 'static', zIndex: '0' });
    expect(env.log).toEqual([
      'timer:remove:400',
      'timer:remove:6000',
      'surface:destroy',
      'done:ended',
    ]);

    // 幂等：重复 destroy、迟到的 ended、已 remove 的旧 stall 回调都不再触发 finish。
    handle.destroy();
    mounted.options.onEnded?.();
    stallTimer.callback();
    expect(done).toEqual(['ended']);
    expect(mounted.handle.destroyCalls).toBe(1);
    expect(stallTimer.removed).toBe(1);
  });

  it('视频卡死：400ms 仍暂停挂 6s 定时器，6 秒仍暂停 → finish(error) 一次', () => {
    const env = makeCutsceneScene('assets/cg/stall.mp4');
    const done: string[] = [];
    playCutsceneVideo(env.scene as never, 'cg.stall', (reason) => {
      done.push(reason);
      env.log.push(`done:${reason}`);
    });
    const mounted = surfaceMock.mounts[0]!;
    mounted.handle.element.paused = true;
    env.timers[0]!.callback();
    const stallTimer = env.timers[1]!;
    expect(stallTimer.ms).toBe(6000);
    expect(done).toEqual([]);

    stallTimer.callback();
    expect(done).toEqual(['error']);
    expect(mounted.handle.destroyCalls).toBe(1);
    expect(env.canvas.style).toEqual({ position: 'static', zIndex: '0' });

    stallTimer.callback();
    expect(done).toEqual(['error']);
  });

  it('已起播不建卡死定时器；卡死窗口内恢复播放也不判错；destroy 仍能收尾', () => {
    const env = makeCutsceneScene('assets/cg/playing.mp4');
    const done: string[] = [];
    const handle = playCutsceneVideo(env.scene as never, 'cg.playing', (reason) => {
      done.push(reason);
    });
    const mounted = surfaceMock.mounts[0]!;

    // 400ms 时已经在播 → 不挂 stall 定时器。
    mounted.handle.element.paused = false;
    env.timers[0]!.callback();
    expect(env.timers.map((timer) => timer.ms)).toEqual([400]);
    expect(done).toEqual([]);
    handle.destroy();
    expect(done).toEqual(['skipped']);
    expect(mounted.handle.destroyCalls).toBe(1);

    // 第二次：400ms 时暂停挂上 6s，但 6s 前恢复播放 → stall 回调不判错。
    const env2 = makeCutsceneScene('assets/cg/recovered.mp4');
    const done2: string[] = [];
    const handle2 = playCutsceneVideo(env2.scene as never, 'cg.recovered', (reason) => {
      done2.push(reason);
    });
    const mounted2 = surfaceMock.mounts[1]!;
    mounted2.handle.element.paused = true;
    env2.timers[0]!.callback();
    const stall = env2.timers[1]!;
    mounted2.handle.element.paused = false;
    stall.callback();
    expect(done2).toEqual([]);
    expect(mounted2.handle.destroyCalls).toBe(0);
    handle2.destroy();
    expect(done2).toEqual(['skipped']);
    expect(mounted2.handle.destroyCalls).toBe(1);
  });

  it('无视频缓存地址：不挂载 surface、不改 canvas，0ms 后 finish(error) 且 destroy 幂等', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const env = makeCutsceneScene(undefined);
    const done: string[] = [];
    const handle = playCutsceneVideo(env.scene as never, 'cg.missing', (reason) => done.push(reason));
    expect(surfaceMock.mounts).toHaveLength(0);
    expect(env.timers.map((timer) => timer.ms)).toEqual([0]);
    expect(env.canvas.style).toEqual({ position: 'static', zIndex: '0' });
    env.timers[0]!.callback();
    expect(done).toEqual(['error']);
    handle.destroy();
    expect(done).toEqual(['error']);
    warn.mockRestore();
  });

  it('旧实例迟到的 onEnded / stall 回调不影响新实例', () => {
    const env = makeCutsceneScene('assets/cg/overlap.mp4');
    const done: string[] = [];
    const handle1 = playCutsceneVideo(env.scene as never, 'cg', (reason) => {
      done.push(`1:${reason}`);
    });
    const mounted1 = surfaceMock.mounts[0]!;
    mounted1.handle.element.paused = true;
    env.timers[0]!.callback();
    const stall1 = env.timers[1]!;
    handle1.destroy();
    expect(done).toEqual(['1:skipped']);
    expect(stall1.removed).toBe(1);

    const handle2 = playCutsceneVideo(env.scene as never, 'cg', (reason) => {
      done.push(`2:${reason}`);
    });
    const mounted2 = surfaceMock.mounts[1]!;
    const fallback2 = env.timers[2]!;
    expect(env.canvas.style).toEqual({ position: 'relative', zIndex: '1' });

    // 旧实例的回调/旧定时器此刻才触发：finished 守卫 + 已 remove，不得动到新实例。
    mounted1.options.onEnded?.();
    stall1.callback();
    expect(done).toEqual(['1:skipped']);
    expect(mounted2.handle.destroyCalls).toBe(0);
    expect(env.canvas.style).toEqual({ position: 'relative', zIndex: '1' });

    handle2.destroy();
    expect(done).toEqual(['1:skipped', '2:skipped']);
    expect(mounted2.handle.destroyCalls).toBe(1);
    expect(fallback2.removed).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// 5) attack-button-fx：相同绘制输入跳过重画（真实事件/假 Graphics）
// ---------------------------------------------------------------------------

function makeAttackScene() {
  const events = new EventEmitter();
  const scene = { events, time: { now: 1000 } };
  return scene;
}

function makeFakeAttackButton(scene: unknown) {
  const children: unknown[] = [];
  const data = new Map<string, unknown>();
  const destroyListeners: Array<() => void> = [];
  const button = {
    scene,
    appliedRect: { x: 0, y: 0, width: 258, height: 104 },
    children,
    __applyState: undefined as ((value: unknown) => void) | undefined,
    addAt(child: unknown, index: number) {
      children.splice(index, 0, child);
    },
    add(child: unknown) {
      children.push(child);
    },
    setData(key: string, value: unknown) {
      data.set(key, value);
    },
    getData(key: string) {
      return data.get(key);
    },
    once(event: string, listener: () => void) {
      if (event === 'destroy') destroyListeners.push(listener);
      return button;
    },
    emitDestroy() {
      for (const listener of destroyListeners.splice(0)) listener();
    },
  };
  return button;
}

describe('attack-button-fx 绘制跳过（真实 UPDATE/DESTROY 事件 + 假 Graphics）', () => {
  beforeEach(() => {
    phaserMock.FakeGraphics.instances.length = 0;
  });

  it('reduced：同尺寸/同相位每帧 UPDATE 不 clear 不重画；尺寸变化才重画；离态/销毁停止监听', () => {
    settings.motion = 'reduced';
    const scene = makeAttackScene();
    const button = makeFakeAttackButton(scene);
    const stateRef = { value: 'backstab' };
    decorateAttackButton(button as never, stateRef as never);

    expect(phaserMock.FakeGraphics.instances).toHaveLength(3);
    const [shadow, glow, neon] = phaserMock.FakeGraphics.instances;
    expect(button.children).toEqual([shadow, glow, neon]);
    expect(shadow!.name).toBe('attack-fx-shadow');
    expect(glow!.name).toBe('attack-fx-glow');
    expect(glow!.blendMode).toBe(1);
    expect(neon!.name).toBe('attack-fx-neon');

    // 初始 backstab 立即绘制一次。
    const initialShadowClears = shadow!.clearCalls;
    const initialGlowClears = glow!.clearCalls;
    const initialNeonClears = neon!.clearCalls;
    expect([initialShadowClears, initialGlowClears, initialNeonClears]).toEqual([1, 1, 1]);
    expect(shadow!.fillRoundedRectCalls).toBeGreaterThan(0);
    expect(glow!.strokeRoundedRectCalls).toBe(2);
    expect(neon!.strokeRoundedRectCalls).toBe(1);
    expect(glow!.fillCircleCalls).toBe(neon!.fillCircleCalls);
    expect(glow!.fillCircleCalls).toBeGreaterThan(0);
    const firstSnapshot = button.getData('attackFx') as Record<string, unknown>;
    expect(firstSnapshot).toMatchObject({
      active: true,
      reduced: true,
      shadowVisible: true,
      glowVisible: true,
      neonVisible: true,
    });
    expect(firstSnapshot.lampCount as number).toBeGreaterThan(0);

    // 同尺寸同相位：连续 UPDATE 全部跳过（不 clear、不重建快照）。
    scene.events.emit('update');
    scene.time.now = 1500;
    scene.events.emit('update');
    expect([shadow!.clearCalls, glow!.clearCalls, neon!.clearCalls]).toEqual([1, 1, 1]);
    expect(button.getData('attackFx')).toBe(firstSnapshot);

    // 尺寸变化 → 重新绘制一次并更新快照。
    button.appliedRect = { x: 0, y: 0, width: 300, height: 104 };
    scene.events.emit('update');
    expect([shadow!.clearCalls, glow!.clearCalls, neon!.clearCalls]).toEqual([2, 2, 2]);
    expect(button.getData('attackFx')).not.toBe(firstSnapshot);

    // 离开偷袭态：清屏隐藏；之后 UPDATE 不再重画。
    button.__applyState?.('attack');
    expect([shadow!.clearCalls, glow!.clearCalls, neon!.clearCalls]).toEqual([3, 3, 3]);
    expect(shadow!.visible).toBe(false);
    expect(glow!.visible).toBe(false);
    expect(neon!.visible).toBe(false);
    expect(button.getData('attackFx')).toMatchObject({ active: false, lampCount: 0 });
    scene.events.emit('update');
    expect([shadow!.clearCalls, glow!.clearCalls, neon!.clearCalls]).toEqual([3, 3, 3]);

    // 回到偷袭态：重置签名后重新绘制。
    scene.time.now = 2000;
    button.__applyState?.('backstab');
    expect([shadow!.clearCalls, glow!.clearCalls, neon!.clearCalls]).toEqual([4, 4, 4]);
    expect(button.getData('attackFx')).toMatchObject({ active: true });

    // 按钮销毁：解绑 UPDATE；之后再发 UPDATE / 改尺寸也不再绘制。
    expect(scene.events.listenerCount('update')).toBe(1);
    button.emitDestroy();
    expect(scene.events.listenerCount('update')).toBe(0);
    scene.time.now = 2500;
    button.appliedRect = { x: 0, y: 0, width: 400, height: 104 };
    scene.events.emit('update');
    expect([shadow!.clearCalls, glow!.clearCalls, neon!.clearCalls]).toEqual([4, 4, 4]);
  });

  it('非 reduced：同一帧重复 UPDATE 跳过，时间推进相位变化后照常重画', () => {
    settings.motion = 'full';
    const scene = makeAttackScene();
    const button = makeFakeAttackButton(scene);
    decorateAttackButton(button as never, { value: 'backstab' } as never);
    const [shadow, glow, neon] = phaserMock.FakeGraphics.instances;

    // 初始绘制 + 同一时间戳重复 UPDATE 不重画。
    const clears = [shadow!.clearCalls, glow!.clearCalls, neon!.clearCalls];
    expect(clears).toEqual([1, 1, 1]);
    scene.events.emit('update');
    expect([shadow!.clearCalls, glow!.clearCalls, neon!.clearCalls]).toEqual([1, 1, 1]);

    // 时间推进：相位改变 → 必须重画，流光不会被跳过逻辑冻住。
    scene.time.now += 16;
    scene.events.emit('update');
    expect([shadow!.clearCalls, glow!.clearCalls, neon!.clearCalls]).toEqual([2, 2, 2]);
    button.emitDestroy();
  });
});

// ---------------------------------------------------------------------------
// 6) vendor 四包：去掉 --passWithNoTests + 0 测试故障注入
// ---------------------------------------------------------------------------

describe('vendor 四包 test 脚本不再吞掉 0 测试（配置断言 + 故障注入）', () => {
  const packages = [
    ['core', 'vendor/phaser-mvvm/packages/core/package.json'],
    ['layout', 'vendor/phaser-mvvm/packages/layout/package.json'],
    ['phaser', 'vendor/phaser-mvvm/packages/phaser/package.json'],
    ['widgets', 'vendor/phaser-mvvm/packages/widgets/package.json'],
  ] as const;

  it('四包 test 脚本都精确等于 vitest run（无 --passWithNoTests 等吞 0 测试旗标）', () => {
    for (const [name, file] of packages) {
      const pkg = JSON.parse(readFileSync(resolve(process.cwd(), file), 'utf8')) as {
        scripts?: Record<string, string>;
      };
      expect(pkg.scripts?.test, `${name} 的 test 脚本`).toBe('vitest run');
      expect(pkg.scripts?.test ?? '').not.toContain('--passWithNoTests');
    }
  });

  it('根 vendor:test 显式依次执行四包', () => {
    const root = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>;
    };
    const script = root.scripts?.['vendor:test'] ?? '';
    for (const [name] of packages) {
      expect(script, `vendor:test 应包含 ${name} 包`).toContain(`packages/${name} test`);
    }
  });

  it('故障注入：空临时目录直接 vitest run 必须非零退出；旧旗标才会返回 0', () => {
    const vitestEntry = resolve(process.cwd(), 'node_modules/vitest/vitest.mjs');
    const tempDir = mkdtempSync(join(tmpdir(), 'avm-vendor-zero-tests-'));
    try {
      const strict = spawnSync(process.execPath, [vitestEntry, 'run', '--root', tempDir], {
        encoding: 'utf8',
        timeout: 30000,
      });
      expect(strict.error, String(strict.error)).toBeUndefined();
      expect(
        strict.status,
        `空目录 run 输出:\n${strict.stdout}\n${strict.stderr}`,
      ).not.toBe(0);
      expect(`${strict.stdout}\n${strict.stderr}`).toMatch(/No test files found/);

      // 对照证明：加上旧的 --passWithNoTests 后，同样 0 个测试会假绿（exit 0）。
      const lenient = spawnSync(
        process.execPath,
        [vitestEntry, 'run', '--root', tempDir, '--passWithNoTests'],
        { encoding: 'utf8', timeout: 30000 },
      );
      expect(lenient.error, String(lenient.error)).toBeUndefined();
      expect(
        lenient.status,
        `--passWithNoTests 对照输出:\n${lenient.stdout}\n${lenient.stderr}`,
      ).toBe(0);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
