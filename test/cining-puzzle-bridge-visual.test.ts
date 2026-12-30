import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

/**
 * QA-motion F1 回归：慈宁宫半桥「未升起」与「升起」两档必须一眼可辨。
 *
 * - `CiningBridgeVisual` 构造默认 = 未升起：沉在水下 34px、alpha 0.22、无泡沫无光；
 * - `setRaisedInstant(true/false)` 是读档 / 重进 / 预览初始 / 外部回滚的唯一落位口；
 * - `raise(false)` 必须从水下档起步，760ms 上浮到原位并 alpha→1，泡沫环正常播完；
 * - `raise(true)`（减弱动效）不位移不冒泡，直接到原位 alpha 1，只留 260ms 静态水光；
 * - 只有「桥已升起且各自门已开」时 C1 `ciningRoom(state)` 才把桥格变可走（视觉亮档 = 可走档）。
 */

vi.mock('phaser', () => ({
  default: { Textures: { FilterMode: { LINEAR: 1 } } },
}));

import { CiningBridgeVisual } from '../src/world/cining-puzzles-art';
import {
  CINING_BRIDGE_LOWERED_ALPHA,
  CINING_BRIDGE_LOWERED_SINK,
  CINING_LION_TARGET,
  CINING_BRIDGE_RAISED_ALPHA,
  ciningBridgeVisualState,
  type CiningBridgeSpan,
} from '../src/map/core/cining-puzzle';
import { newCiningState, type CiningState } from '../src/app/cining-state';
import {
  CINING_GATES,
  ciningRoom,
  type CiningRoomState,
} from '../src/map/rooms/ch01-cining';
import { isWalkableTile } from '../src/map/core/room';

const TILE = 96;

const WEST_SPAN: CiningBridgeSpan = { from: [16, 43], to: [22, 43], widthCells: 3, center: [19, 43] };
const EAST_SPAN: CiningBridgeSpan = { from: [32, 43], to: [26, 43], widthCells: 3, center: [29, 43] };

class FakeGraphics {
  alpha = 1;
  depth = 0;
  destroyed = false;
  draws: string[] = [];
  calls: { method: string; args: unknown[] }[] = [];

  clear(): this {
    this.draws.length = 0;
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
  lineStyle(...args: unknown[]): this {
    this.calls.push({ method: 'lineStyle', args });
    return this;
  }
  strokeRoundedRect(...args: unknown[]): this {
    this.draws.push('strokeRoundedRect');
    this.calls.push({ method: 'strokeRoundedRect', args });
    return this;
  }
  fillStyle(...args: unknown[]): this {
    this.calls.push({ method: 'fillStyle', args });
    return this;
  }
  fillRect(...args: unknown[]): this {
    this.draws.push('fillRect');
    this.calls.push({ method: 'fillRect', args });
    return this;
  }
  lineBetween(...args: unknown[]): this {
    this.draws.push('lineBetween');
    this.calls.push({ method: 'lineBetween', args });
    return this;
  }
  destroy(): void {
    this.destroyed = true;
  }
}

class FakeContainer {
  x: number;
  y: number;
  alpha = 1;
  depth = 0;
  rotation = 0;
  destroyed = false;
  children: unknown[] = [];

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }
  setDepth(depth: number): this {
    this.depth = depth;
    return this;
  }
  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }
  setAlpha(alpha: number): this {
    this.alpha = alpha;
    return this;
  }
  setRotation(rotation: number): this {
    this.rotation = rotation;
    return this;
  }
  add(...children: unknown[]): this {
    this.children.push(...children);
    return this;
  }
  destroy(): void {
    this.destroyed = true;
  }
}

class FakeImage {
  x: number;
  y: number;
  alpha = 1;
  depth = 0;
  width = 100;
  height = 100;
  displayWidth = 100;
  displayHeight = 100;
  tint = 0xffffff;
  destroyed = false;
  readonly key: string;

  constructor(x: number, y: number, key: string) {
    this.x = x;
    this.y = y;
    this.key = key;
  }
  setOrigin(): this {
    return this;
  }
  setDisplaySize(width: number, height: number): this {
    this.displayWidth = width;
    this.displayHeight = height;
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
  setTint(tint: number): this {
    this.tint = tint;
    return this;
  }
  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }
  setRotation(): this {
    return this;
  }
  destroy(): void {
    this.destroyed = true;
  }
}

interface FakeTween {
  readonly config: {
    targets: unknown;
    y?: number;
    alpha?: number | { from: number; to: number };
    duration?: number;
    ease?: string;
  };
  readonly stop: ReturnType<typeof vi.fn>;
  stopped: boolean;
}

interface FakeTimer {
  readonly ms: number;
  readonly fn: () => void;
  removed: boolean;
  readonly remove: ReturnType<typeof vi.fn>;
}

function createFakeScene() {
  const tweenConfigs: FakeTween[] = [];
  const timers: FakeTimer[] = [];
  const scene = {
    textures: {
      // 本测试只验桥的视觉状态，不让 canvas 烘焙真正执行：纹理视为已存在。
      exists: () => true,
      get: () => ({ setFilter: vi.fn() }),
      createCanvas: () => {
        throw new Error('CiningBridgeVisual 不应在测试里重新烘焙纹理');
      },
    },
    add: {
      container: (x: number, y: number) => new FakeContainer(x, y),
      image: (x: number, y: number, key: string) => new FakeImage(x, y, key),
      graphics: () => new FakeGraphics(),
    },
    tweens: {
      add: (config: FakeTween['config']) => {
        const tween: FakeTween = { config, stop: vi.fn(), stopped: false };
        tween.stop.mockImplementation(() => {
          tween.stopped = true;
        });
        tweenConfigs.push(tween);
        return tween;
      },
    },
    time: {
      delayedCall: (ms: number, fn: () => void) => {
        const timer: FakeTimer = { ms, fn, removed: false, remove: vi.fn() };
        timer.remove.mockImplementation(() => {
          timer.removed = true;
        });
        timers.push(timer);
        return timer;
      },
    },
  };
  return { scene, tweenConfigs, timers };
}

interface BridgeInternals {
  readonly container: FakeContainer;
  readonly foam: FakeGraphics;
  readonly glow: FakeImage;
  raised: boolean;
  readonly tweens: unknown[];
}

function makeBridge(span: CiningBridgeSpan, keySuffix: 'west' | 'east' = 'west') {
  const fake = createFakeScene();
  const visual = new CiningBridgeVisual({
    scene: fake.scene as never,
    bridge: span,
    tileSize: TILE,
    origin: { x: 0, y: 0 },
    surfaceY: 0,
    keySuffix,
  });
  const internals = visual as unknown as BridgeInternals;
  const centerX = span.center[0] * TILE + TILE / 2;
  const centerY = span.center[1] * TILE + TILE / 2;
  return { ...fake, visual, internals, centerX, centerY };
}

describe('慈宁宫 C4 · 半桥视觉档（纯函数）', () => {
  it('未升起 = 沉 34px / alpha 0.22 / 不亮；升起 = 原位 / alpha 1 / 亮', () => {
    expect(CINING_BRIDGE_LOWERED_ALPHA).toBe(0.22);
    expect(CINING_BRIDGE_LOWERED_SINK).toBe(34);
    expect(CINING_BRIDGE_RAISED_ALPHA).toBe(1);
    expect(ciningBridgeVisualState(false)).toEqual({
      raised: false,
      alpha: 0.22,
      sinkPx: 34,
      bright: false,
    });
    expect(ciningBridgeVisualState(true)).toEqual({
      raised: true,
      alpha: 1,
      sinkPx: 0,
      bright: true,
    });
    // 两档在亮度与位置上都必须有可测差异（不是同一个样子换名字）。
    const down = ciningBridgeVisualState(false);
    const up = ciningBridgeVisualState(true);
    expect(up.alpha - down.alpha).toBeGreaterThanOrEqual(0.7);
    expect(down.sinkPx - up.sinkPx).toBe(34);
    expect(down.bright).not.toBe(up.bright);
  });
});

describe('慈宁宫 C4 · 半桥可走性（C1 ciningRoom 同口径）', () => {
  const walkable = (state: CiningRoomState, tiles: readonly (readonly [number, number])[]) =>
    tiles.every(([col, row]) => {
      const tile = ciningRoom(state).ascii[row]?.[col];
      return tile !== undefined && isWalkableTile(ciningRoom(state), col, row);
    });

  it('初始：西/东桥格都是水面（不可走），视觉档应为 lowered', () => {
    const state = newCiningState();
    expect(walkable(state, CINING_GATES.westBridge)).toBe(false);
    expect(walkable(state, CINING_GATES.eastBridge)).toBe(false);
    expect(ciningBridgeVisualState(state.westBridge && state.westDoor)).toEqual(
      ciningBridgeVisualState(false),
    );
    expect(ciningBridgeVisualState(state.eastBridge && state.eastDoor)).toEqual(
      ciningBridgeVisualState(false),
    );
  });

  it('西桥：门开但桥未升 → 仍不可走（视觉仍 lowered）；桥升+门开 → 全部 21 格可走且亮', () => {
    const state: CiningState = newCiningState();
    state.westDoor = true;
    expect(walkable(state, CINING_GATES.westBridge)).toBe(false);
    expect(ciningBridgeVisualState(state.westBridge && state.westDoor).bright).toBe(false);
    state.westBridge = true;
    expect(walkable(state, CINING_GATES.westBridge)).toBe(true);
    expect(walkable(state, CINING_GATES.eastBridge)).toBe(false);
    expect(ciningBridgeVisualState(state.westBridge && state.westDoor).bright).toBe(true);
    // 单侧升起：另一侧与双闩门都不可走。
    expect(walkable(state, CINING_GATES.northGate)).toBe(false);
    expect(ciningBridgeVisualState(state.eastBridge && state.eastDoor).raised).toBe(false);
  });

  it('东桥：同口径单侧可走；两桥都升起后双闩门才可走，四狮全对后北拱门才可走', () => {
    const state: CiningState = newCiningState();
    state.eastDoor = true;
    state.eastBridge = true;
    expect(walkable(state, CINING_GATES.eastBridge)).toBe(true);
    expect(walkable(state, CINING_GATES.westBridge)).toBe(false);
    expect(walkable(state, CINING_GATES.northGate)).toBe(false);
    expect(walkable(state, CINING_GATES.northArch)).toBe(false);
    // 西桥逻辑上升起但门没开：不可走 → 视觉必须仍为 lowered（亮档 = 可走档）。
    state.westBridge = true;
    expect(walkable(state, CINING_GATES.westBridge)).toBe(false);
    expect(ciningBridgeVisualState(state.westBridge && state.westDoor).bright).toBe(false);
    state.westDoor = true;
    expect(walkable(state, CINING_GATES.westBridge)).toBe(true);
    expect(walkable(state, CINING_GATES.northGate)).toBe(true);
    expect(walkable(state, CINING_GATES.northArch)).toBe(false);
    state.lions = [...CINING_LION_TARGET];
    expect(walkable(state, CINING_GATES.northArch)).toBe(true);
  });
});

describe('慈宁宫 C4 · CiningBridgeVisual 行为（伪场景）', () => {
  it.each([
    ['西半桥', WEST_SPAN, 'west' as const],
    ['东半桥', EAST_SPAN, 'east' as const],
  ])('%s：构造默认即未升起（沉 34px / alpha 0.22 / 无泡沫无光）', (_name, span, key) => {
    const b = makeBridge(span, key);
    expect(b.visual.isRaised).toBe(false);
    expect(b.internals.raised).toBe(false);
    expect(b.internals.container.x).toBe(b.centerX);
    expect(b.internals.container.y).toBe(b.centerY + 34);
    expect(b.internals.container.alpha).toBe(0.22);
    expect(b.internals.foam.alpha).toBe(0);
    expect(b.internals.glow.alpha).toBe(0);
    expect(b.tweenConfigs.length).toBe(0);
  });

  it('setRaisedInstant(false) 明确落回水下暗档，并清掉泡沫、光与进行中的 tween', () => {
    const b = makeBridge(WEST_SPAN);
    b.visual.raise(false);
    expect(b.internals.raised).toBe(true);
    expect(b.tweenConfigs.length).toBe(2);
    expect(b.internals.foam.alpha).toBe(1);

    b.visual.setRaisedInstant(false);
    expect(b.visual.isRaised).toBe(false);
    expect(b.internals.container.y).toBe(b.centerY + 34);
    expect(b.internals.container.alpha).toBe(0.22);
    expect(b.internals.foam.alpha).toBe(0);
    expect(b.internals.foam.draws).toEqual([]);
    expect(b.internals.glow.alpha).toBe(0);
    for (const tween of b.tweenConfigs) expect(tween.stopped).toBe(true);
    // 落回后 update 不再画泡沫。
    b.visual.update(200);
    expect(b.internals.foam.draws).toEqual([]);
    expect(b.internals.foam.alpha).toBe(0);
  });

  it('raise(false)：从水下档起步做 760ms 上浮，alpha 0.22→1，泡沫环播完自动收', () => {
    const b = makeBridge(WEST_SPAN);
    b.visual.raise(false);
    expect(b.visual.isRaised).toBe(true);
    // 起步姿势 = 未升起档（防止从亮档直接切动画、看不出位移）。
    expect(b.internals.container.y).toBe(b.centerY + 34);
    expect(b.internals.container.alpha).toBe(0.22);
    expect(b.internals.foam.alpha).toBe(1);
    expect(b.internals.glow.alpha).toBe(0);
    expect(b.tweenConfigs.length).toBe(2);

    const deckTween = b.tweenConfigs.find((tw) => tw.config.targets === b.internals.container);
    expect(deckTween?.config).toMatchObject({
      y: b.centerY,
      alpha: 1,
      duration: 760,
      ease: 'Cubic.Out',
    });
    const glowTween = b.tweenConfigs.find((tw) => tw.config.targets === b.internals.glow);
    expect(glowTween?.config).toMatchObject({ alpha: { from: 0.62, to: 0 }, duration: 900 });

    // 动画中：泡沫环在逐帧画（升起到位前）。
    b.visual.update(120);
    expect(b.internals.foam.draws.length).toBeGreaterThan(0);
    expect(b.internals.foam.alpha).toBe(1);
    // 动画终点（模拟 tween 完成）：原位 alpha 1，与 raised helper 一致。
    const raised = ciningBridgeVisualState(true);
    b.internals.container.setPosition(b.centerX, b.centerY + raised.sinkPx).setAlpha(raised.alpha);
    expect(b.internals.container.y).toBe(b.centerY);
    expect(b.internals.container.alpha).toBe(1);
    // 泡沫 900ms 后收尾清空。
    b.visual.update(900);
    expect(b.internals.foam.alpha).toBe(0);
  });

  it('raise(false) 已升起后再按不重播、不回水下档', () => {
    const b = makeBridge(WEST_SPAN);
    b.visual.raise(false);
    b.internals.container.setPosition(b.centerX, b.centerY).setAlpha(1);
    b.visual.raise(false);
    expect(b.tweenConfigs.length).toBe(2);
    expect(b.internals.container.y).toBe(b.centerY);
    expect(b.internals.container.alpha).toBe(1);
  });

  it.each([
    ['西半桥', WEST_SPAN, 'west' as const],
    ['东半桥', EAST_SPAN, 'east' as const],
  ])('%s：reduced(instant) 直接到原位 alpha 1，不位移不冒泡，只留 260ms 静态水光', (_name, span, key) => {
    const b = makeBridge(span, key);
    b.visual.raise(true);
    expect(b.visual.isRaised).toBe(true);
    expect(b.internals.container.y).toBe(b.centerY);
    expect(b.internals.container.alpha).toBe(1);
    expect(b.internals.foam.alpha).toBe(0);
    expect(b.internals.foam.draws).toEqual([]);
    expect(b.internals.glow.alpha).toBe(0.36);
    expect(b.tweenConfigs.length).toBe(0);
    expect(b.timers.length).toBe(1);
    expect(b.timers[0]?.ms).toBe(260);

    // 读档落到升起档（非动画）：原位亮档，无泡沫无光无 tween。
    b.visual.setRaisedInstant(true);
    expect(b.visual.isRaised).toBe(true);
    expect(b.internals.container.y).toBe(b.centerY);
    expect(b.internals.container.alpha).toBe(1);
    expect(b.internals.glow.alpha).toBe(0);
    expect(b.timers[0]?.removed).toBe(true);
    // 再回落到未升起（外部状态回滚/新周目）：必须重新沉下去变暗。
    b.visual.setRaisedInstant(false);
    expect(b.visual.isRaised).toBe(false);
    expect(b.internals.container.y).toBe(b.centerY + 34);
    expect(b.internals.container.alpha).toBe(0.22);
  });

  it('暂停中的 glow 定时器在 setRaisedInstant 后不再把亮档的水光清掉', () => {
    const b = makeBridge(WEST_SPAN);
    b.visual.raise(true);
    expect(b.internals.glow.alpha).toBe(0.36);
    b.visual.setRaisedInstant(true);
    expect(b.internals.glow.alpha).toBe(0);
    expect(b.timers[0]?.removed).toBe(true);
    // 即使旧定时器回调被外部误触，也不该改变新状态（仅清 glow，无副作用）。
    b.visual.setRaisedInstant(false);
    expect(b.internals.container.alpha).toBe(0.22);
    expect(b.internals.glow.alpha).toBe(0);
  });
});

describe('慈宁宫 C4 · 源码护栏：默认档 / 同步 / 动画接线', () => {
  const FEATURE_BRIDGE = readFileSync('src/explore/features/puzzles/bridge-seat-visual.ts', 'utf8');
  const WORLD = readFileSync('src/world/cining-puzzles.ts', 'utf8');
  const CORE = readFileSync('src/map/core/cining-puzzle.ts', 'utf8');

  it('CiningBridgeVisual 构造最后调用 setRaisedInstant(false)，两档都走 ciningBridgeVisualState', () => {
    // 通用视觉主体在 bridge-seat-visual.ts（旧文件只留贴图注入选配）。
    const fStart = FEATURE_BRIDGE.indexOf('export class BridgeVisual');
    const fEnd = FEATURE_BRIDGE.indexOf('export class DoubleBoltsVisual', fStart);
    const featureBody = FEATURE_BRIDGE.slice(fStart, fEnd);
    const ctor = featureBody.slice(featureBody.indexOf('constructor('), featureBody.indexOf('get isRaised()'));
    expect(ctor).toContain('this.setRaisedInstant(false);');
    const instant = featureBody.slice(featureBody.indexOf('setRaisedInstant(raised: boolean)'), featureBody.indexOf('raise(instant: boolean)'));
    expect(instant).toContain('bridgeVisualState(raised');
    expect(instant).toContain('this.centerY + visual.sinkPx');
    expect(instant).toContain('this.container.setAlpha(visual.alpha)');
    const raise = featureBody.slice(featureBody.indexOf('raise(instant: boolean)'), featureBody.indexOf('update(dtMs: number)'));
    expect(raise).toContain('bridgeVisualState(false');
    expect(raise).toContain('bridgeVisualState(true');
    expect(raise).toContain('this.centerY + lowered.sinkPx');
    expect(raise).toContain('this.container.setAlpha(lowered.alpha)');
    expect(raise).toContain('duration: 760');
    expect(raise).toContain('this.foam.setAlpha(1)');
  });

  it('syncFromState 对两座桥都无条件显式落位（升/未升同一入口，且与 C1 可走同口径）', () => {
    const start = WORLD.indexOf('private syncFromState(');
    const end = WORLD.indexOf('private refreshDerived(', start);
    const body = WORLD.slice(start, end);
    expect(body).toContain('const westRaised = state.westBridge && state.westDoor;');
    expect(body).toContain('const eastRaised = state.eastBridge && state.eastDoor;');
    expect(body).toContain('this.westBridge.setRaisedInstant(westRaised);');
    expect(body).toContain('this.eastBridge.setRaisedInstant(eastRaised);');
    expect(body).not.toContain('if (state.westBridge) {');
    expect(body).not.toContain('if (state.eastBridge) {');
  });

  it('onBridge 仍用 raise(this.reduced) 播真实动画；构造末尾的 load 前 sync 不会吞掉它', () => {
    expect(WORLD).toContain('this.westBridge.raise(this.reduced);');
    expect(WORLD).toContain('this.eastBridge.raise(this.reduced);');
    // 构造里先按 state 落位，再记签名 → 之后 onBridge 改签名，update 的 sync 不会把动画拉回瞬移。
    expect(WORLD).toContain('this.syncFromState(true, reduced);');
    expect(WORLD).toContain('this.stateSignature = this.signature();');
    expect(WORLD).toContain('this.stateSignature = this.signature();\n    this.ctx.changed();');
    // 常量单一真值。
    expect(CORE).toContain('export const CINING_BRIDGE_LOWERED_ALPHA = 0.22;');
    expect(CORE).toContain('export const CINING_BRIDGE_LOWERED_SINK = 34;');
  });
});
