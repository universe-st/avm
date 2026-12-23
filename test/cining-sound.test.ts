import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settings } from '../src/app/settings';
import {
  CiningSoundEngine,
  allowCiningSfx,
  ciningSfxGain,
  clampCiningLevel,
  type CiningSoundHost,
} from '../src/audio/cining-sound';

/**
 * 慈宁宫音效（C6）护栏。
 *
 * 这里不启动 Phaser：用一个最小的假 AudioContext 观察合成图的行为，重点断言的是
 * 「不新建 context / 不叠第二张环境床 / 静音不占节流 / 场景 shutdown 一定收尾 /
 * 短音节点播完就断开」这几条硬约束 —— 它们才是资源泄漏与重复播放的来源。
 */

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

class FakeNode {
  readonly outputs: FakeNode[] = [];
  disconnected = false;

  connect<T extends FakeNode>(destination: T): T {
    this.outputs.push(destination);
    return destination;
  }

  disconnect(): void {
    this.disconnected = true;
  }
}

class FakeGain extends FakeNode {
  readonly gain = new FakeParam();
}

class FakeFilter extends FakeNode {
  type: BiquadFilterType = 'lowpass';
  readonly frequency = new FakeParam();
  readonly Q = new FakeParam();
  readonly detune = new FakeParam();
}

class FakeSource extends FakeNode {
  buffer: unknown = null;
  loop = false;
  stopped = false;
  started = 0;
  readonly frequency = new FakeParam();
  readonly detune = new FakeParam();
  type = 'sine';
  private readonly listeners = new Set<() => void>();

  start(): void {
    this.started += 1;
  }

  stop(time?: number): void {
    // WebAudio 的 stop(时刻) 只是预约在未来结束；假源直接用无参 stop() 模拟「已经播完」。
    if (time !== undefined) return;
    if (this.stopped) return;
    this.stopped = true;
    for (const listener of this.listeners) listener();
  }

  addEventListener(event: string, listener: () => void): void {
    if (event === 'ended') this.listeners.add(listener);
  }
}

class FakeAnalyser extends FakeNode {
  fftSize = 2048;
  level = 0;

  getFloatTimeDomainData(target: Float32Array): void {
    target.fill(this.level);
  }
}

class FakeContext {
  readonly sampleRate = 48000;
  currentTime = 1;
  state: AudioContextState = 'running';
  readonly destination = new FakeNode();
  readonly gains: FakeGain[] = [];
  readonly sources: FakeSource[] = [];
  readonly buffers: { length: number; getChannelData: () => Float32Array }[] = [];
  readonly analysers: FakeAnalyser[] = [];
  resumeCalls = 0;

  createGain(): FakeGain {
    const node = new FakeGain();
    this.gains.push(node);
    return node;
  }

  createBiquadFilter(): FakeFilter {
    return new FakeFilter();
  }

  createOscillator(): FakeSource {
    const node = new FakeSource();
    this.sources.push(node);
    return node;
  }

  createBufferSource(): FakeSource {
    const node = new FakeSource();
    this.sources.push(node);
    return node;
  }

  createBuffer(_channels: number, length: number): { length: number; getChannelData: () => Float32Array } {
    const buffer = { length, getChannelData: () => new Float32Array(length) };
    this.buffers.push(buffer);
    return buffer;
  }

  createAnalyser(): FakeAnalyser {
    const node = new FakeAnalyser();
    this.analysers.push(node);
    return node;
  }

  resume(): Promise<void> {
    this.resumeCalls += 1;
    return Promise.resolve();
  }
}

interface FakeHost {
  host: CiningSoundHost;
  shutdown: () => void;
  shutdownRegistrations: number;
}

function makeHost(context: FakeContext | null): FakeHost {
  let onShutdown: (() => void) | null = null;
  let registered = 0;
  const sound = context
    ? { context: context as unknown as AudioContext, destination: context.destination }
    : {};
  const host: CiningSoundHost = {
    sound,
    events: {
      once(_event: string, listener: () => void) {
        registered += 1;
        onShutdown = listener;
        return undefined;
      },
    },
  };
  return {
    host,
    shutdown: () => onShutdown?.(),
    get shutdownRegistrations() {
      return registered;
    },
  };
}

const engine = new CiningSoundEngine();

beforeEach(() => {
  vi.useFakeTimers();
  settings.sfx = 1;
  settings.muted = false;
});

afterEach(() => {
  engine.destroy();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  settings.sfx = 1;
  settings.muted = false;
});

describe('慈宁宫音效 · 纯函数', () => {
  it('音量 = sfx × 相对量，muted 直接 0，越界夹取', () => {
    expect(ciningSfxGain(1, false, 0.5)).toBe(0.5);
    expect(ciningSfxGain(0.5, false, 0.5)).toBe(0.25);
    expect(ciningSfxGain(1, true, 0.5)).toBe(0);
    expect(ciningSfxGain(2, false, 2)).toBe(1);
    expect(ciningSfxGain(Number.NaN, false, 1)).toBe(0);
    expect(ciningSfxGain(1, false, Number.NaN)).toBe(0);
  });

  it('同 slot 节流：间隔不足丢弃，够长放行，时钟倒退不锁死', () => {
    expect(allowCiningSfx(1000, undefined)).toBe(true);
    expect(allowCiningSfx(1050, 1000)).toBe(false);
    expect(allowCiningSfx(1090, 1000)).toBe(true);
    expect(allowCiningSfx(1000, 5000)).toBe(true);
    expect(allowCiningSfx(1000, 1000, 0)).toBe(true);
  });

  it('环境电平夹在 0–1，NaN 记 0', () => {
    expect(clampCiningLevel(0.55)).toBe(0.55);
    expect(clampCiningLevel(-1)).toBe(0);
    expect(clampCiningLevel(3)).toBe(1);
    expect(clampCiningLevel(Number.NaN)).toBe(0);
  });
});

describe('慈宁宫音效 · 环境床', () => {
  it('复用宿主 AudioContext，不自己新建；重复 start 只叠一张床', () => {
    const context = new FakeContext();
    const fake = makeHost(context);
    engine.attach(fake.host);
    expect(engine.ready).toBe(true);

    expect(engine.startAmbience(fake.host)).toBe(true);
    const sourcesAfterFirst = context.sources.length;
    expect(sourcesAfterFirst).toBe(4); // 风主体 + 树叶 + 两条 LFO

    expect(engine.startAmbience(fake.host)).toBe(true);
    expect(context.sources.length).toBe(sourcesAfterFirst);
    expect(engine.ambientActive).toBe(true);
    // 噪声缓冲只造一次（2s 单声道），第二次 start 不重建。
    expect(context.buffers.length).toBe(1);
  });

  it('startAmbience 支持 (scene, {level}) 形状，且按 settings.sfx 归一', () => {
    const context = new FakeContext();
    const fake = makeHost(context);
    settings.sfx = 0.5;
    engine.startAmbience(fake.host, { level: 0.55 });
    const bedOut = context.gains[0];
    expect(bedOut?.gain.value).toBeCloseTo(0.11 * 0.55 * 0.5, 5);
  });

  it('stopAmbience 淡出后断开节点；重复 stop 安全', () => {
    const context = new FakeContext();
    const fake = makeHost(context);
    engine.startAmbience(fake.host, { level: 0.6 });
    const bedOut = context.gains[0];
    engine.stopAmbience();
    expect(engine.ambientActive).toBe(false);
    expect(bedOut?.gain.calls.some((call) => call.startsWith('target:0'))).toBe(true);

    vi.advanceTimersByTime(300);
    expect(context.sources.every((source) => source.stopped)).toBe(true);
    expect(bedOut?.disconnected).toBe(true);

    engine.stopAmbience();
    expect(engine.ambientActive).toBe(false);
  });

  it('静音时目标电平收到 0，解除后回到原强度', () => {
    const context = new FakeContext();
    const fake = makeHost(context);
    engine.startAmbience(fake.host, { level: 0.6 });
    const bedOut = context.gains[0];
    settings.muted = true;
    engine.setAmbienceLevel(0.6);
    expect(bedOut?.gain.value).toBe(0);
    settings.muted = false;
    engine.setAmbienceLevel(0.6);
    expect(bedOut?.gain.value).toBeCloseTo(0.11 * 0.6, 5);
  });

  it('场景 shutdown 自己收尾：床停、图断开，不需要场景记得写 stop', () => {
    const context = new FakeContext();
    const fake = makeHost(context);
    engine.attach(fake.host);
    engine.startAmbience(fake.host, { level: 0.6 });
    expect(fake.shutdownRegistrations).toBe(1);

    fake.shutdown();
    expect(engine.ambientActive).toBe(false);
    expect(engine.ready).toBe(false);
    vi.advanceTimersByTime(300);
  });
});

describe('慈宁宫音效 · 短音', () => {
  it('石榫/铜铃/接水各建一组节点，并在寿命结束后断开', () => {
    const context = new FakeContext();
    const fake = makeHost(context);
    engine.attach(fake.host);

    expect(engine.stoneTenon({ aligned: true })).toBe(true);
    const afterStone = context.sources.length;
    expect(afterStone).toBeGreaterThan(3);

    vi.advanceTimersByTime(100);
    expect(engine.bronzeBell()).toBe(true);
    expect(context.sources.length).toBeGreaterThan(afterStone);

    vi.advanceTimersByTime(100);
    expect(engine.waterIntake()).toBe(true);
    expect(context.sources.length).toBeGreaterThan(afterStone + 5);

    vi.advanceTimersByTime(3000);
    expect(context.sources.every((source) => source.stopped)).toBe(true);
  });

  it('收尾等全部音源都结束，不把长尾分音提前掐断；dispose 立即停掉正在响的 voice', () => {
    const context = new FakeContext();
    const fake = makeHost(context);
    engine.attach(fake.host);
    expect(engine.stoneTenon()).toBe(true);
    const sources = [...context.sources];
    expect(sources.length).toBeGreaterThan(2);
    // 只结束除第一个之外的所有音源：仍有一个在响，名额不能提前归还。
    for (const source of sources.slice(1)) source.stop();
    expect(engine.probe().voices).toBe(1);
    expect(sources[0]?.stopped).toBe(false);
    sources[0]!.stop();
    expect(engine.probe().voices).toBe(0);

    // 再触发一次后立刻 destroy：不等 620ms 兜底定时器，所有源立即停止。
    vi.advanceTimersByTime(120);
    expect(engine.chestOpen()).toBe(true);
    const beforeDestroy = context.sources.length;
    const chestSources = context.sources.slice(0, beforeDestroy);
    engine.destroy();
    expect(chestSources.every((source) => source.stopped)).toBe(true);
    expect(engine.probe().voices).toBe(0);
  });

  it('共享 AudioContext 被关闭后重新 attach 会重建合成图（不早退复用 closed 图）', () => {
    const source = readFileSync('src/audio/cining-sound.ts', 'utf8');
    expect(source).toMatch(/if \(this\.host === host && this\.graph && this\.context && this\.context\.state !== 'closed'\) return;/);
    const context = new FakeContext();
    const fake = makeHost(context);
    engine.attach(fake.host);
    context.state = 'closed';
    engine.attach(fake.host);
    context.state = 'running';
    vi.advanceTimersByTime(120);
    expect(engine.stoneTenon()).toBe(true);
  });

  it('同一类音在 SFX_GAP_MS 内只响一次（机关连点不叠音）', () => {
    const context = new FakeContext();
    const fake = makeHost(context);
    engine.attach(fake.host);

    expect(engine.stoneTenon()).toBe(true);
    const created = context.sources.length;
    expect(engine.stoneTenon()).toBe(false);
    expect(context.sources.length).toBe(created);

    vi.advanceTimersByTime(120);
    expect(engine.stoneTenon()).toBe(true);
    expect(context.sources.length).toBeGreaterThan(created);
  });

  it('静音/零音量时不建节点，也不吃掉节流名额', () => {
    const context = new FakeContext();
    const fake = makeHost(context);
    engine.attach(fake.host);
    settings.muted = true;
    expect(engine.stoneTenon()).toBe(false);
    expect(context.sources.length).toBe(0);

    settings.muted = false;
    expect(engine.stoneTenon()).toBe(true);
    expect(context.sources.length).toBeGreaterThan(0);
  });

  it('非 WebAudio 宿主（HTML5 / 无音频）静默降级，不抛错也不建图', () => {
    const fake = makeHost(null);
    expect(() => engine.attach(fake.host)).not.toThrow();
    expect(engine.ready).toBe(false);
    expect(engine.startAmbience(fake.host, { level: 0.5 })).toBe(false);
    expect(engine.stoneTenon()).toBe(false);
    expect(engine.bronzeBell()).toBe(false);
    expect(engine.waterIntake()).toBe(false);
    expect(engine.probe().state).toBe('none');
  });

  it('石榫增强可听度：至少 4 个源（撞击/闷响/石磨/砂砾），对位再加 2 个（空腔/清响）', () => {
    const context = new FakeContext();
    const fake = makeHost(context);
    engine.attach(fake.host);
    expect(engine.stoneTenon()).toBe(true);
    expect(context.sources.length).toBeGreaterThanOrEqual(4);
    const plain = context.sources.length;
    vi.advanceTimersByTime(120);
    expect(engine.stoneTenon({ aligned: true })).toBe(true);
    expect(context.sources.length - plain).toBeGreaterThanOrEqual(6);
  });

  it('chestOpen：建盖板/锁扣/三颗提示音节点，播完断开；与石狮/铃/水各自节流互不抢占', () => {
    const context = new FakeContext();
    const fake = makeHost(context);
    engine.attach(fake.host);
    expect(engine.chestOpen()).toBe(true);
    const afterChest = context.sources.length;
    // 三颗提示音各 2 个振荡器 + 盖板噪声 + 锁扣噪声 + 托底正弦 = 9 个源。
    expect(afterChest).toBeGreaterThanOrEqual(9);
    // 同一时刻石狮仍可响（独立 slot），但 chest 自身 90ms 内连点被闸住。
    expect(engine.chestOpen()).toBe(false);
    expect(engine.stoneTenon()).toBe(true);
    expect(context.sources.length).toBeGreaterThan(afterChest);
    vi.advanceTimersByTime(120);
    expect(engine.chestOpen()).toBe(true);
    vi.advanceTimersByTime(1200);
    expect(context.sources.every((source) => source.stopped)).toBe(true);
  });

  it('chestOpen 静音/零音量不建节点也不吃节流名额；解除静音后第一下就响', () => {
    const context = new FakeContext();
    const fake = makeHost(context);
    engine.attach(fake.host);
    settings.muted = true;
    expect(engine.chestOpen()).toBe(false);
    expect(context.sources.length).toBe(0);
    settings.muted = false;
    expect(engine.chestOpen()).toBe(true);
    expect(context.sources.length).toBeGreaterThan(0);
    // 音量按 settings.sfx × relative 归一：0.5 相对量 → 总线增益 0.25@sfx 0.5。
    settings.sfx = 0.5;
    vi.advanceTimersByTime(120);
    const before = context.gains.length;
    expect(engine.chestOpen({ volume: 0.5 })).toBe(true);
    expect(context.gains[before]?.gain.value).toBeCloseTo(0.25, 5);
  });

  it('DEV 验收后门记录 chest 触发（__avmCiningSfx.last=chest）', () => {
    const context = new FakeContext();
    const fake = makeHost(context);
    engine.attach(fake.host);
    vi.stubGlobal('window', {});
    expect(engine.stoneTenon()).toBe(true);
    expect(engine.chestOpen()).toBe(true);
    const trace = (globalThis as unknown as { window: { __avmCiningSfx: { last: string; count: number } } }).window.__avmCiningSfx;
    expect(trace.last).toBe('chest');
    expect(trace.count).toBe(2);
  });

  it('probe 读得到输出峰值（DEV 验收后门）', () => {
    const context = new FakeContext();
    const fake = makeHost(context);
    engine.attach(fake.host);
    engine.startAmbience(fake.host, { level: 0.6 });
    const analyser = context.analysers[0];
    expect(analyser).toBeDefined();
    analyser!.level = 0.25;
    const sample = engine.probe();
    expect(sample.peak).toBeCloseTo(0.25, 5);
    expect(sample.ambient).toBe(true);
    expect(sample.state).toBe('running');
  });
});
/**
 * 接线护栏（源码级）：机关音色的合成分支必须留在 `CiningPuzzles.play()` 里，
 * 并且资源键兜底不能被删掉 —— 否则「合成不可用就静默」会变成「合成不可用就完全没声音」。
 */
describe('慈宁宫音效 · puzzles 接线', () => {
  const source = readFileSync(join(process.cwd(), 'src/world/cining-puzzles.ts'), 'utf8');

  function playBody(): string {
    const start = source.indexOf('private play(slot: SoundSlot');
    expect(start).toBeGreaterThan(-1);
    const end = source.indexOf('private after(', start);
    expect(end).toBeGreaterThan(start);
    return source.slice(start, end);
  }

  it('三类机关音走 ciningSfx，且保留 SOUND_KEYS 兜底', () => {
    const body = playBody();
    expect(body).toContain('ciningSfx.stoneTenon(');
    expect(body).toContain('ciningSfx.waterIntake(');
    expect(body).toContain('ciningSfx.bronzeBell(');
    expect(body).toContain('audioDirector.playSfxAt(key, options)');
    expect(body).toContain('SOUND_KEYS[slot]');
    // 合成路径必须被 try/catch 包住：异常不许抛到机关流程。
    expect(body).toMatch(/try\s*\{[\s\S]*ciningSfx[\s\S]*\}\s*catch/);
  });

  it('onLion 的 rate 约定与 aligned 判定一致（0.82 对位 / 0.62 错位）', () => {
    const body = playBody();
    expect(body).toContain('>= 0.8');
    const onLion = source.slice(source.indexOf('private onLion('), source.indexOf('private onExit('));
    expect(onLion).toContain('rate: rotation.aligned ? 0.82 : 0.62');
    // 邮件 263：提高石狮转动可听度（对位 0.6 / 错位 0.46），且仍在 rotateTo 同一拍触发。
    expect(onLion).toContain('volume: rotation.aligned ? 0.6 : 0.46');
    expect(onLion.indexOf("this.play('stoneTurn'")).toBeLessThan(onLion.indexOf("this.play('water'"));
  });
});

/**
 * 2026-12-20 邮件 uid=262「慈宁宫的雾气噪声去掉」：
 * 环境床合成能力保留（上面的单测仍证明它能起/能停/能复用），但生产代码里**不许任何场景**
 * 再自动启动它；慈宁宫宫苑只保留机关短音走 `ciningSfx`。
 */
describe('慈宁宫音效 · 环境床不再被场景启动（邮件 262）', () => {
  const root = join(process.cwd(), 'src');
  const sources: { path: string; body: string }[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.ts')) {
        sources.push({ path, body: readFileSync(path, 'utf8') });
      }
    }
  };
  walk(root);

  it('生产代码没有 ciningSfx.startAmbience / setAmbienceLevel / stopAmbience 调用点', () => {
    const callers = sources
      .filter(({ path }) => !path.endsWith(join('src', 'audio', 'cining-sound.ts')))
      .filter(({ body }) => /ciningSfx\s*\.\s*(startAmbience|setAmbienceLevel|stopAmbience)\s*\(/.test(body))
      .map(({ path }) => path);
    expect(callers).toEqual([]);
  });

  it('慈宁宫宫苑不再 import cining-sound，也不出现任何环境床字样', () => {
    const garden = readFileSync(join(root, 'world', 'cining-garden.ts'), 'utf8');
    const code = garden.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toContain('cining-sound');
    expect(code).not.toContain('ciningSfx');
    expect(code).not.toMatch(/startAmbience|setAmbienceLevel|stopAmbience/);
  });

  it('环境床 API 保留给其它场景复用（start/stop 仍是 CiningSoundEngine 的方法）', () => {
    const engine = readFileSync(join(root, 'audio', 'cining-sound.ts'), 'utf8');
    expect(engine).toContain('startAmbience(levelOrHost');
    expect(engine).toContain('setAmbienceLevel(level: number)');
    expect(engine).toContain('stopAmbience(): void');
    expect(engine).toContain('startBed(level: number)');
  });
});
