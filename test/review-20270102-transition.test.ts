import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  ensure: vi.fn(),
  beginHandoff: vi.fn(),
  endHandoff: vi.fn(),
  isReady: vi.fn(() => false),
  loadSceneResources: vi.fn(),
  releaseSceneResourcesAfterCreate: vi.fn(),
  whenHidden: vi.fn(),
  hold: vi.fn(),
  leave: vi.fn(),
}));

vi.mock('../src/resource/asset-service', () => ({
  assetService: {
    ensure: h.ensure,
    beginHandoff: h.beginHandoff,
    endHandoff: h.endHandoff,
    isReady: h.isReady,
  },
}));
vi.mock('../src/resource/scene-resources', () => ({
  loadSceneResources: h.loadSceneResources,
  releaseSceneResourcesAfterCreate: h.releaseSceneResourcesAfterCreate,
}));
vi.mock('../src/resource/gate-overlay', () => ({
  gateOverlay: { whenHidden: h.whenHidden },
}));
vi.mock('../src/app/play-time', () => ({
  playClock: { hold: h.hold, leave: h.leave },
}));

import { enterModule, isSceneTransitioning } from '../src/app/director';
import { MODULES, type ModuleId } from '../src/app/modules';

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
}

let rafQueue: FrameRequestCallback[] = [];

async function flushPaintedFrames(): Promise<void> {
  for (let round = 0; round < 4; round += 1) {
    const callbacks = rafQueue.splice(0);
    for (const callback of callbacks) callback(0);
    await flushMicrotasks();
  }
}

function fakeSourceScene() {
  const target = { events: { once: vi.fn() } };
  return {
    scene: {
      key: MODULES.title.sceneKey,
      manager: { getScene: vi.fn(() => target) },
      start: vi.fn(),
    },
  };
}

beforeEach(() => {
  rafQueue = [];
  vi.clearAllMocks();
  h.isReady.mockReturnValue(false);
  h.loadSceneResources.mockResolvedValue(undefined);
  h.ensure.mockResolvedValue(undefined);
  h.whenHidden.mockResolvedValue(undefined);
  h.hold.mockImplementation(() => vi.fn());
  vi.stubGlobal('window', {
    requestAnimationFrame: (callback: FrameRequestCallback): number => {
      rafQueue.push(callback);
      return rafQueue.length;
    },
    setTimeout: vi.fn(() => 1),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('P1-1 切场令牌与冲突失败', () => {
  it('资源门禁与目标首帧期间都在令牌内；并发请求显式 busy，画完首帧才释放', async () => {
    const gate = deferred<void>();
    h.loadSceneResources.mockReturnValueOnce(gate.promise);
    const from = fakeSourceScene();

    const first = enterModule(from as never, 'ch01Dorm');
    expect(isSceneTransitioning()).toBe(true);
    await expect(enterModule(from as never, 'ch01Cining')).resolves.toEqual({
      ok: false,
      reason: 'busy',
    });
    expect(from.scene.start).not.toHaveBeenCalled();

    gate.resolve();
    await flushMicrotasks();
    expect(from.scene.start).toHaveBeenCalledTimes(1);
    expect(from.scene.start).toHaveBeenCalledWith(MODULES.ch01Dorm.sceneKey, undefined);
    expect(h.releaseSceneResourcesAfterCreate).toHaveBeenCalledTimes(1);

    // `scene.start()` 只是排队：目标场景还没画首帧，令牌必须继续被占用。
    expect(isSceneTransitioning()).toBe(true);
    await expect(enterModule(from as never, 'ch01Cining')).resolves.toEqual({
      ok: false,
      reason: 'busy',
    });

    await flushPaintedFrames();
    await expect(first).resolves.toEqual({ ok: true, sceneKey: MODULES.ch01Dorm.sceneKey });
    expect(isSceneTransitioning()).toBe(false);
    expect(h.endHandoff).toHaveBeenCalledTimes(1);
    await flushMicrotasks();
    const releaseClock = h.hold.mock.results[0]?.value as ReturnType<typeof vi.fn>;
    expect(releaseClock).toHaveBeenCalledTimes(1);
  });

  it('资源门禁拒绝：压罩与时钟都恢复、锁释放、异常抛出，下一请求可正常进行', async () => {
    h.loadSceneResources.mockRejectedValueOnce(new Error('gate denied'));
    const from = fakeSourceScene();
    await expect(enterModule(from as never, 'ch01Dorm')).rejects.toThrow('gate denied');
    expect(isSceneTransitioning()).toBe(false);
    expect(h.beginHandoff).toHaveBeenCalledTimes(1);
    expect(h.endHandoff).toHaveBeenCalledTimes(1);
    expect(from.scene.start).not.toHaveBeenCalled();
    const releaseClock = h.hold.mock.results[0]?.value as ReturnType<typeof vi.fn>;
    expect(releaseClock).toHaveBeenCalledTimes(1);

    const next = enterModule(from as never, 'ch01Kitchen', { resume: 'explore' });
    await flushMicrotasks();
    expect(from.scene.start).toHaveBeenCalledWith(MODULES.ch01Kitchen.sceneKey, { resume: 'explore' });
    await flushPaintedFrames();
    await expect(next).resolves.toEqual({ ok: true, sceneKey: MODULES.ch01Kitchen.sceneKey });
  });

  it('scene.start 同步抛错也释放令牌、撤罩并释放时钟', async () => {
    const from = fakeSourceScene();
    from.scene.start.mockImplementationOnce(() => {
      throw new Error('start failed');
    });
    await expect(enterModule(from as never, 'ch01Dorm')).rejects.toThrow('start failed');
    expect(isSceneTransitioning()).toBe(false);
    expect(h.endHandoff).toHaveBeenCalledTimes(1);
    const releaseClock = h.hold.mock.results[0]?.value as ReturnType<typeof vi.fn>;
    expect(releaseClock).toHaveBeenCalledTimes(1);
  });

  it('连续切两个不同目标时只有第一份启动新场景（防止忽略请求被当成功）', async () => {
    const from = fakeSourceScene();
    const first = enterModule(from as never, 'ch01Dorm' satisfies ModuleId);
    const second = await enterModule(from as never, 'ch01Cining' satisfies ModuleId);
    expect(second.ok).toBe(false);
    await flushMicrotasks();
    await flushPaintedFrames();
    await expect(first).resolves.toMatchObject({ ok: true });
    expect(from.scene.start).toHaveBeenCalledTimes(1);
    expect(from.scene.start).toHaveBeenCalledWith(MODULES.ch01Dorm.sceneKey, undefined);
  });
});
