import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/app/viewport', () => ({
  getViewportPlan: () => ({ designWidth: 720, designHeight: 1280, scale: 1 }),
}));
vi.mock('../src/ui/cinematic', () => ({
  INK: 0,
  PAPER: 0xffffff,
  GOLD: 0xffff00,
  DANGER: 0xff0000,
}));

const { CinematicDirector } = await import('../src/ui/cinematic-director');

function fakeScene() {
  const camera = {
    zoom: 1,
    worldView: { x: 0, y: 0, width: 720, height: 1280 },
    setZoom: vi.fn(),
    centerOn: vi.fn(),
    flash: vi.fn(),
  };
  return {
    camera,
    tweens: { timeScale: 1, add: vi.fn(), addCounter: vi.fn() },
    time: { timeScale: 1, delayedCall: vi.fn() },
    add: { rectangle: vi.fn() },
    cameras: { main: camera },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('金殿过场 hitstop', () => {
  it('按真实时间 ms 还原 timeScale 与 tweens.timeScale', () => {
    const scene = fakeScene();
    const director = new CinematicDirector(scene as never, false);
    director.hitstop(90);
    expect(scene.time.timeScale).toBe(0.05);
    expect(scene.tweens.timeScale).toBe(0.05);
    vi.advanceTimersByTime(89);
    expect(scene.time.timeScale).toBe(0.05);
    vi.advanceTimersByTime(1);
    expect(scene.time.timeScale).toBe(1);
    expect(scene.tweens.timeScale).toBe(1);
    // 不再依赖会被缩放 20 倍的场景 Clock 还原。
    expect(scene.time.delayedCall).not.toHaveBeenCalled();
  });

  it('在 hitstop 中途 destroy 会立刻还原，后续重复触发只按最后一次计时', () => {
    const scene = fakeScene();
    const director = new CinematicDirector(scene as never, false);
    director.hitstop(100);
    vi.advanceTimersByTime(50);
    director.hitstop(100);
    vi.advanceTimersByTime(50);
    expect(scene.time.timeScale).toBe(0.05);
    vi.advanceTimersByTime(50);
    expect(scene.time.timeScale).toBe(1);
    expect(scene.tweens.timeScale).toBe(1);

    director.hitstop(100);
    director.destroy();
    expect(scene.time.timeScale).toBe(1);
    expect(scene.tweens.timeScale).toBe(1);
    vi.advanceTimersByTime(100);
    expect(scene.time.timeScale).toBe(1);
  });

  it('reduced 下不改变任何 timeScale、不排计时器', () => {
    const scene = fakeScene();
    const director = new CinematicDirector(scene as never, true);
    director.hitstop(90);
    expect(scene.time.timeScale).toBe(1);
    expect(scene.tweens.timeScale).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
