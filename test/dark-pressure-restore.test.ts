import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DARK_BEATS, DARK_BEAT_ORDER, type DarkBeat } from '../src/story/ch01-dark-scene';

/**
 * 邮件 298 回归护栏：黑场胁迫（小白压制周全）在任意一拍被「跳过」/自然收尾后，
 * 小白的坐标、缩放、透明度必须已经回到常态，而且不能依赖还在飞的 tween。
 *
 * 真实故障：`release()` 用 260ms tween 还原缩放，`finishDialogue()` 紧接着同步进入
 * `enterPrep()` → `placeXiaobaiForPrep()`，那里的 `killTweensOf(xiaobai)` 把恢复 tween
 * 杀掉，小白永久停在 0.9 / 1.35。这里用可推进/可杀掉的 fake tween 复刻这条时序，
 * 不是只断言源码里写了某句话。
 */

vi.mock('phaser', () => ({ default: {} }));
vi.mock('../src/app/settings', () => ({ shakeCamera: vi.fn() }));
vi.mock('../src/app/viewport', () => ({
  getViewportPlan: () => ({ designWidth: 720, designHeight: 1280 }),
}));
vi.mock('../src/render/layers', () => ({
  LAYERS: { fog: 0, effects: 10, cinematic: 20 },
}));
vi.mock('../src/audio/audio-director', () => ({
  audioDirector: {
    playLoop: () => ({ sound: { volume: 0 }, stop() {} }),
    playSfxAt: () => ({ volume: 1, stop() {} }),
    stopLoop() {},
  },
}));

import { shakeCamera } from '../src/app/settings';
import { DarkPressureRig } from '../src/ui/dark-pressure';

const BASE_SCALE = 0.45;

interface FakeTween {
  readonly targets: unknown[];
  readonly config: Record<string, unknown>;
  killed: boolean;
  removed: boolean;
  complete(): void;
  remove(): void;
}

interface FakeTimer {
  readonly ms: number;
  removed: boolean;
  fire(): void;
}

interface FakeObject {
  [key: string]: any;
  x: number;
  y: number;
  scale: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
  rotation: number;
  visible: boolean;
  active: boolean;
  scene: unknown;
  setPosition(x: number, y?: number): FakeObject;
  setX(x: number): FakeObject;
  setY(y: number): FakeObject;
  setScale(x: number, y?: number): FakeObject;
  setAlpha(alpha: number): FakeObject;
  setVisible(visible: boolean): FakeObject;
}

interface FakeScene {
  [key: string]: any;
  tweens: {
    add(config: Record<string, unknown>): FakeTween;
    killTweensOf(target: unknown): void;
  };
  add: {
    image: (x: number, y: number, key: string) => FakeObject;
    container: (x: number, y: number) => FakeObject;
    circle: (x: number, y: number) => FakeObject;
    graphics: () => FakeObject;
    rectangle: (x: number, y: number) => FakeObject;
  };
}

const APPLY_KEYS = new Set([
  'x',
  'y',
  'scale',
  'scaleX',
  'scaleY',
  'alpha',
  'rotation',
  'volume',
]);

function createHarness(reduced = false) {
  const tweens: FakeTween[] = [];
  const timers: FakeTimer[] = [];
  const objects: FakeObject[] = [];
  let scene: FakeScene;

  const targetsOf = (config: Record<string, unknown>): unknown[] =>
    Array.isArray(config.targets) ? [...config.targets] : [config.targets];

  const tweensApi = {
    add(config: Record<string, unknown>) {
      const targets = targetsOf(config);
      const tween: FakeTween = {
        targets,
        config,
        killed: false,
        removed: false,
        complete() {
          // 真实 Phaser 的 tween 是逐帧推进的：这里只在测试显式 complete 时才写目标属性，
          // killTweensOf() 之后被杀的 tween 永远不写值（与 Phaser 一致）。
          if (tween.killed || tween.removed) return;
          for (const target of targets) {
            if (!target || typeof target !== 'object') continue;
            for (const [key, value] of Object.entries(config)) {
              if (!APPLY_KEYS.has(key)) continue;
              if (typeof value === 'number') {
                (target as Record<string, unknown>)[key] = value;
              }
            }
          }
        },
        remove() {
          tween.removed = true;
          tween.killed = true;
        },
      };
      tweens.push(tween);
      return tween;
    },
    killTweensOf(target: unknown) {
      if (!target) return;
      for (const tween of tweens) {
        if (!tween.killed && tween.targets.includes(target)) tween.killed = true;
      }
    },
  };

  const timeApi = {
    delayedCall(ms: number, fn: () => void) {
      const timer: FakeTimer = {
        ms,
        removed: false,
        fire() {
          if (timer.removed) return;
          fn();
        },
      };
      timers.push(timer);
      return {
        remove() {
          timer.removed = true;
        },
        ...timer,
        // 兼容回调里把引用置空后继续调用 remove()
        get removed() {
          return timer.removed;
        },
        set removed(value: boolean) {
          timer.removed = value;
        },
      };
    },
  };

  const makeObject = (extra: Record<string, unknown> = {}): FakeObject => {
    const object = {
      x: 0,
      y: 0,
      scale: 1,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      rotation: 0,
      visible: true,
      active: true,
      scene,
      setPosition(x: number, y?: number) {
        object.x = x;
        if (y !== undefined) object.y = y;
        return object;
      },
      setX(x: number) {
        object.x = x;
        return object;
      },
      setY(y: number) {
        object.y = y;
        return object;
      },
      setScale(x: number, y?: number) {
        object.scale = x;
        object.scaleX = x;
        object.scaleY = y === undefined ? x : y;
        return object;
      },
      setAlpha(alpha: number) {
        object.alpha = alpha;
        return object;
      },
      setVisible(visible: boolean) {
        object.visible = visible;
        return object;
      },
      setDepth: () => object,
      setDisplaySize: () => object,
      setOrigin: () => object,
      setFlipX: () => object,
      setFlipY: () => object,
      setTint: () => object,
      clearTint: () => {
        object.tinted = false;
        return object;
      },
      setRotation(rotation: number) {
        object.rotation = rotation;
        return object;
      },
      setSize: () => object,
      setScrollFactor: () => object,
      setFillStyle: () => object,
      clear: () => object,
      lineStyle: () => object,
      beginPath: () => object,
      moveTo: () => object,
      lineTo: () => object,
      strokePath: () => object,
      strokeCircle: () => object,
      add(child: unknown) {
        object.list = object.list ?? [];
        object.list.push(child);
        return object;
      },
      destroy() {
        object.active = false;
        object.destroyed = true;
        object.scene = null;
      },
    } as FakeObject;
    Object.assign(object, extra);
    objects.push(object);
    return object;
  };

  scene = {
    add: {
      image: (x: number, y: number, key: string) => makeObject({ x, y, key }),
      container: (x: number, y: number) => makeObject({ x, y }),
      circle: (x: number, y: number) => makeObject({ x, y }),
      graphics: () => makeObject(),
      rectangle: (x: number, y: number) => makeObject({ x, y }),
    },
    textures: {
      exists: () => true,
      createCanvas: () => ({
        context: {
          createRadialGradient: () => ({ addColorStop() {} }),
          createLinearGradient: () => ({ addColorStop() {} }),
          fillRect() {},
          clearRect() {},
          fillStyle: '',
        },
        refresh() {},
      }),
    },
    tweens: tweensApi,
    time: timeApi,
    cameras: { main: { flash() {} } },
  };

  const xiaobai = makeObject({
    x: 500,
    y: 500,
    scale: BASE_SCALE,
    scaleX: BASE_SCALE,
    scaleY: BASE_SCALE,
    alpha: 1,
    visible: true,
  });
  const playerDisplay = makeObject({ x: 360, y: 760, scaleX: 0.55, scaleY: 0.55 });
  const player = {
    headPoint: { x: 360, y: 640 },
    position: { x: 360, y: 760 },
    display: playerDisplay,
  };

  const rig = new DarkPressureRig({
    scene: scene as unknown as ConstructorParameters<typeof DarkPressureRig>[0]['scene'],
    player: player as unknown as ConstructorParameters<typeof DarkPressureRig>[0]['player'],
    xiaobai: xiaobai as unknown as ConstructorParameters<typeof DarkPressureRig>[0]['xiaobai'],
    reduced,
  });

  const completeTweensOf = (target: unknown): void => {
    for (const tween of tweens) {
      if (!tween.killed && tween.removed && tween.targets.includes(target)) continue;
      if (!tween.killed && tween.targets.includes(target)) {
        // 只完成「目标属性」的 tween：场景里还有大量目标不是小白的演出 tween，不用管。
        tween.complete();
      }
    }
  };
  const liveTweensOf = (target: unknown): FakeTween[] =>
    tweens.filter((tween) => !tween.killed && !tween.removed && tween.targets.includes(target));

  return {
    scene,
    xiaobai,
    player,
    playerDisplay,
    rig,
    tweens,
    timers,
    objects,
    completeTweensOf,
    liveTweensOf,
  };
}

type Harness = ReturnType<typeof createHarness>;

function playUpTo(harness: Harness, lastBeat: DarkBeat): void {
  const index = DARK_BEAT_ORDER.indexOf(lastBeat);
  for (let i = 0; i <= index; i += 1) {
    const beat = DARK_BEAT_ORDER[i] as DarkBeat;
    harness.rig.play(beat);
    // 真实流程里 tween 在 480ms 内走完：这里手动把小白的位置/缩放推到该拍终值。
    harness.completeTweensOf(harness.xiaobai);
  }
}

/** 复刻 `finishDialogue()` → `setBlackout(false)` → `releaseDarkPressure()` → `placeXiaobaiForPrep()`。 */
function skipAndComposePrep(harness: Harness): void {
  harness.rig.release();
  // placeXiaobaiForPrep() 开头就是 killTweensOf(xiaobai)，然后只设坐标（不碰缩放）。
  harness.scene.tweens.killTweensOf(harness.xiaobai);
  harness.xiaobai.setPosition(222, 333);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('DarkPressureRig 跳过/收尾必须同步还原小白构图', () => {
  it.each(DARK_BEAT_ORDER)('在 %s 拍跳过：缩放/透明度/位置立即回常态，且不被 prep 的 killTweensOf 打断', (beat) => {
    const h = createHarness();
    playUpTo(h, beat);
    expect(h.xiaobai.scale).toBeCloseTo(BASE_SCALE * DARK_BEATS[beat].xiaobaiScale);
    expect(h.rig.isActive).toBe(true);

    skipAndComposePrep(h);

    // 回归点：修复前这里停在 0.9 / 1.35（恢复 tween 被 killTweensOf 杀掉）。
    expect(h.xiaobai.scale).toBeCloseTo(BASE_SCALE);
    expect(h.xiaobai.alpha).toBe(1);
    expect(h.liveTweensOf(h.xiaobai)).toHaveLength(0);
    expect(h.rig.isActive).toBe(false);
    expect(h.rig.beat).toBeNull();
  });

  it.each(DARK_BEAT_ORDER)('reduced-motion 下在 %s 拍跳过同样回常态', (beat) => {
    const h = createHarness(true);
    playUpTo(h, beat);
    skipAndComposePrep(h);
    expect(h.xiaobai.scale).toBeCloseTo(BASE_SCALE);
    expect(h.xiaobai.alpha).toBe(1);
    expect(h.liveTweensOf(h.xiaobai)).toHaveLength(0);
  });

  it('自然播到 release 拍：缩放立即还原（不靠 260ms 的恢复 tween）', () => {
    const h = createHarness();
    playUpTo(h, 'crush');
    expect(h.xiaobai.scale).toBeCloseTo(BASE_SCALE * 3);

    h.rig.play('release');

    expect(h.rig.isActive).toBe(false);
    expect(h.xiaobai.scale).toBeCloseTo(BASE_SCALE);
    expect(h.xiaobai.alpha).toBe(1);
    expect(h.liveTweensOf(h.xiaobai)).toHaveLength(0);
  });

  it('release() 幂等：重复调用不会抛错，也不会把小白的正常构图改坏', () => {
    const h = createHarness();
    playUpTo(h, 'verdict');
    h.rig.release();
    h.rig.release();
    h.rig.release();
    expect(h.xiaobai.scale).toBeCloseTo(BASE_SCALE);
    expect(h.xiaobai.alpha).toBe(1);
    expect(h.liveTweensOf(h.xiaobai)).toHaveLength(0);
  });

  it('destroy() 幂等：进行中直接拆场也同步还原，图层全部销毁', () => {
    const h = createHarness();
    playUpTo(h, 'crush');
    h.rig.destroy();
    h.rig.destroy();
    expect(h.xiaobai.scale).toBeCloseTo(BASE_SCALE);
    expect(h.xiaobai.alpha).toBe(1);
    expect(h.liveTweensOf(h.xiaobai)).toHaveLength(0);
    // 前两个对象是场景常驻的 xiaobai / playerDisplay（不是 rig 建的，不能销毁）。
    expect(h.objects.slice(2).every((object) => object.active === false)).toBe(true);
  });

  it('release 时撤掉光晕/震屏的一次性延时器，不让它们打到已拆图层上', () => {
    const h = createHarness();
    h.rig.play('crush');
    h.completeTweensOf(h.xiaobai);
    const shakeCallsAfterPlay = vi.mocked(shakeCamera).mock.calls.length;
    h.rig.release();
    const tweenCountAfterRelease = h.tweens.length;
    h.timers.forEach((timer) => timer.fire());
    expect(vi.mocked(shakeCamera).mock.calls.length).toBe(shakeCallsAfterPlay);
    // 被撤掉的延时器（光晕抖动/三下震屏）不再追加任何 tween。
    expect(h.tweens.length).toBe(tweenCountAfterRelease);
  });

  it('复用同一 rig：按本轮开始时的常态重新捕获 base，而不是第一次构造时的旧坐标', () => {
    const h = createHarness();
    playUpTo(h, 'onset');
    h.rig.release();
    expect(h.xiaobai.scale).toBeCloseTo(BASE_SCALE);

    // 场景在中间重摆了小白（例如 prep 构图）；新一轮黑场开始前她已是新常态。
    h.xiaobai.setPosition(111, 222);
    h.rig.play('grip');
    h.completeTweensOf(h.xiaobai);
    expect(h.xiaobai.scale).toBeCloseTo(BASE_SCALE * 2);
    h.rig.release();
    expect(h.xiaobai.scale).toBeCloseTo(BASE_SCALE);
    expect(h.xiaobai.x).toBe(111);
    expect(h.xiaobai.y).toBe(222);
  });

  it('destroy 后复用：按当前舞台重建图层，收尾仍回常态', () => {
    const h = createHarness();
    playUpTo(h, 'verdict');
    h.rig.destroy();
    h.xiaobai.setPosition(150, 250);
    h.rig.play('onset');
    h.completeTweensOf(h.xiaobai);
    expect(h.xiaobai.scale).toBeCloseTo(BASE_SCALE * 2);
    h.rig.release();
    expect(h.xiaobai.scale).toBeCloseTo(BASE_SCALE);
    expect(h.xiaobai.x).toBe(150);
    expect(h.xiaobai.y).toBe(250);
  });

  it('进场时小白还在淡入（alpha 0.3）：收尾也恢复为完整可见 alpha 1', () => {
    const h = createHarness();
    h.xiaobai.setAlpha(0.3);
    // 用当前 xiaobai 重新构造一个 rig，模拟「showXiaobai 淡入被 moveXiaobai 打断」的进场。
    const rig = new DarkPressureRig({
      scene: h.scene as unknown as ConstructorParameters<typeof DarkPressureRig>[0]['scene'],
      player: h.player as unknown as ConstructorParameters<typeof DarkPressureRig>[0]['player'],
      xiaobai: h.xiaobai as unknown as ConstructorParameters<typeof DarkPressureRig>[0]['xiaobai'],
      reduced: false,
    });
    rig.play('grip');
    expect(h.xiaobai.alpha).toBe(1);
    rig.release();
    expect(h.xiaobai.scale).toBeCloseTo(BASE_SCALE);
    expect(h.xiaobai.alpha).toBe(1);
  });
});

describe('寝室场景生命周期接线（源码护栏）', () => {
  const sceneSource = readFileSync('src/scenes/ch01-dorm-scene.ts', 'utf8');
  const darkSource = readFileSync('src/ui/dark-pressure.ts', 'utf8');

  it('resetState 先 destroy 旧 rig 再置空 player/xiaobai（否则旧 rig 还原的是被丢弃的引用）', () => {
    const start = sceneSource.indexOf('private resetState(): void');
    const body = sceneSource.slice(start, sceneSource.indexOf('// 注意：不要清 `previewDark`', start));
    const destroyAt = body.indexOf('this.dark?.destroy();');
    const playerNullAt = body.indexOf('this.player = null;');
    const xiaobaiNullAt = body.indexOf('this.xiaobai = null;');
    expect(destroyAt).toBeGreaterThanOrEqual(0);
    expect(playerNullAt).toBeGreaterThan(destroyAt);
    expect(xiaobaiNullAt).toBeGreaterThan(destroyAt);
  });

  it('finishDialogue 的顺序：先清趴姿，再 setBlackout(false) 触发释放', () => {
    const start = sceneSource.indexOf('private finishDialogue(): void');
    const body = sceneSource.slice(start, sceneSource.indexOf('const wakeHold = reduceWakeCgHold', start));
    expect(body).toContain('this.clearPronePose();');
    expect(body).toContain('this.setBlackout(false);');
    expect(body.indexOf('this.clearPronePose();')).toBeLessThan(body.indexOf('this.setBlackout(false);'));
  });

  it('release()/destroy() 都无条件同步 restoreActors()，不再传 duration 走恢复 tween', () => {
    expect(darkSource).toContain('private restoreActors(): void');
    expect(darkSource).not.toContain('restoreActors(this.reduced');
    const releaseStart = darkSource.indexOf('release(): void');
    const releaseBody = darkSource.slice(releaseStart, darkSource.indexOf('/** 立刻拆干净', releaseStart));
    expect(releaseBody).toContain('this.restoreActors();');
    expect(releaseBody.indexOf('const wasActive = this.activeValue;')).toBeGreaterThanOrEqual(0);
    expect(releaseBody.indexOf('this.restoreActors();')).toBeLessThan(releaseBody.indexOf('if (!wasActive) return;'));
  });
});
