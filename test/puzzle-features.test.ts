import { describe, expect, it, vi } from 'vitest';

// palace-gate.ts 顶层 import Phaser（只在纹理绘制时调用 FilterMode）；几何/feature 测试不需要真实 Phaser。
vi.mock('phaser', () => ({
  default: {
    Textures: { FilterMode: { LINEAR: 0, NEAREST: 1 } },
  },
}));

import type { ExploreFeature, FeatureContext } from '../src/explore/types';
import {
  PUZZLE_FEATURES,
  PUZZLE_FEATURE_BY_ID,
  barrierFeature,
  bellDoorFeature,
  bridgeSeatFeature,
  computeLionWaterwayLayout,
  createLionRotation,
  exitGateFeature,
  keyDoorFeature,
  lionDirectionName,
  lionRotationFeature,
  lionWaterwayFeature,
  mirrorDoorFeature,
  normalizeLionDirection,
  openMirrorDoor,
  palaceGateFeature,
  palaceGateGeometry,
  palaceGateKnockerWorld,
  palaceGateLeafPlacement,
  palaceGateLeafScaleX,
  palaceGateLeafTextureToWorld,
  parseBarrierConfig,
  parseBridgeSeatConfig,
  parseLionRotationConfig,
  parsePalaceGateConfig,
  resolveBarrierStep,
  rotateLionDirection,
  unlockBellGate,
  unlockKeyDoor,
  buildDirectWaterwayLayout,
  buildFeederChannels,
  buildRingWaterwayLayout,
  type LionRotationConfig,
} from '../src/explore/features/puzzles';

function makeCtx(initial: Record<string, unknown> = {}): {
  ctx: FeatureContext;
  store: Map<string, unknown>;
  flags: Map<string, boolean | number | string>;
} {
  const store = new Map<string, unknown>(Object.entries(initial));
  const flags = new Map<string, boolean | number | string>();
  const ctx: FeatureContext = {
    mapId: 'test-map',
    sceneKey: 'test-scene' as never,
    state: {
      get: (key) => store.get(key),
      set: (key, value) => {
        store.set(key, value);
      },
      has: (key) => store.has(key),
    },
    points: { door: { x: 10, y: 20 } },
    actors: { player: { x: 5, y: 6 } },
    world: {
      playScript: () => undefined,
      notify: () => undefined,
      requestBattle: () => undefined,
      teleport: () => undefined,
      setFlag: (key, value) => {
        flags.set(key, value);
      },
    },
  };
  return { ctx, store, flags };
}

function createRuntime(
  feature: ExploreFeature<unknown>,
  rawConfig: unknown,
  initial: Record<string, unknown> = {},
): { runtime: ReturnType<ExploreFeature['create']>; store: Map<string, unknown>; flags: Map<string, boolean | number | string> } {
  const config = feature.parseConfig(rawConfig);
  const { ctx, store, flags } = makeCtx(initial);
  const runtime = feature.create(ctx, config);
  return { runtime, store, flags };
}

describe('lion-rotation · 通用 N 狮规则（任意数量 / 初值 / 正解）', () => {
  it('任意 N 狮配置都能规范化、逐尊对齐并推导按压次数', () => {
    const config: LionRotationConfig = {
      count: 3,
      initial: [0, 1, 3],
      target: [1, 3, 0],
    };
    const provider = createLionRotation(config);
    expect(provider.presses).toEqual([1, 2, 1]);
    expect(provider.normalize([7, -1, 'bad' as unknown as number])).toEqual([3, 3, 3]);
    expect(provider.alignedFlags([1, 3, 0])).toEqual([true, true, true]);
    expect(provider.alignedFlags([1, 0, 0])).toEqual([true, false, true]);
    expect(provider.alignedCount([1, 0, 0])).toBe(2);
    expect(provider.allAligned([1, 3, 0])).toBe(true);
    expect(provider.allAligned([1, 0, 0])).toBe(false);
    expect(provider.canRotate([1, 3, 0])).toBe(false);
    expect(provider.canRotate([1, 0, 0])).toBe(true);
  });

  it('按 presses 依次转动即可解开；对齐后锁定，未解锁/非法 index 拒绝', () => {
    const provider = createLionRotation({
      count: 3,
      initial: [0, 1, 3],
      target: [1, 3, 0],
      presses: [1, 2, 1],
    });
    let lions = [0, 1, 3];
    lions = [...provider.rotate(lions, 0).lions];
    expect(lions).toEqual([1, 1, 3]);
    lions = [...provider.rotate(lions, 1).lions];
    lions = [...provider.rotate(lions, 1).lions];
    expect(lions).toEqual([1, 3, 3]);
    lions = [...provider.rotate(lions, 2).lions];
    expect(lions).toEqual([1, 3, 0]);
    expect(provider.allAligned(lions)).toBe(true);

    const locked = provider.rotate(lions, 0);
    expect(locked).toMatchObject({ ok: false, reason: 'lions-locked', solved: true, doorOpen: true });

    const invalid = provider.rotate(lions, 4);
    expect(invalid).toMatchObject({ ok: false, reason: 'invalid-lion', from: null, to: null });

    const gated = createLionRotation({ count: 1, initial: [0], target: [1] });
    const blocked = gated.rotate([0], 0, { requireUnlock: true, unlocked: false });
    expect(blocked).toMatchObject({ ok: false, reason: 'no-clue' });
    const allowed = gated.rotate([0], 0, { requireUnlock: true, unlocked: true });
    expect(allowed).toMatchObject({ ok: true, reason: 'rotated', aligned: true, solved: true, justSolved: true });
  });

  it('对象入参就地更新 state.lions（wrap 补缺项 / clamp 截断越界），裸数组不改原数组', () => {
    const provider = createLionRotation({
      count: 3,
      initial: [0, 1, 2],
      target: [1, 2, 3],
      normalizeMode: 'wrap',
    });
    const state: { lions: number[] } = { lions: [] };
    const outcome = provider.rotate(state, 0);
    expect(outcome.ok).toBe(true);
    expect(state.lions).toHaveLength(3);
    expect(state.lions[0]).toBe(1);

    const clampProvider = createLionRotation({
      count: 2,
      initial: [0, 0],
      target: [1, 1],
      normalizeMode: 'clamp',
    });
    const clampState: { lions: number[] } = { lions: [9, -2, 1, 1, 1] };
    const clampOutcome = clampProvider.rotate(clampState, 0);
    expect(clampOutcome.ok).toBe(true);
    // clamp 把 9 夹到 3，顺时针 3→0；多余项被截断。
    expect(clampState.lions).toEqual([0, 0]);

    const original = [0, 1, 2];
    const rotated = provider.rotate(original, 0);
    expect(rotated.ok).toBe(true);
    expect(original).toEqual([0, 1, 2]);
  });

  it('基础方向函数：规范化 / 名称 / 顺时针', () => {
    expect(normalizeLionDirection(4)).toBe(0);
    expect(normalizeLionDirection(-1)).toBe(3);
    expect(normalizeLionDirection(Number.NaN)).toBe(0);
    expect(lionDirectionName(0)).toBe('north');
    expect(lionDirectionName(2)).toBe('south');
    expect(rotateLionDirection(3)).toBe(0);
  });

  it('lionRotationFeature 定义与运行时（动作数量 = N，按正解次数按完 solved）', () => {
    const raw = { count: 2, initial: [0, 0], target: [1, 2] };
    const config = parseLionRotationConfig(raw);
    expect(config).toMatchObject({ count: 2, stateKey: 'lions', actionIdPrefix: 'lion' });
    expect(() => parseLionRotationConfig({ count: 0, initial: [], target: [] })).toThrow();
    expect(() => parseLionRotationConfig({ count: 2, initial: [0], target: [1, 2] })).toThrow();

    const { runtime, store } = createRuntime(lionRotationFeature, raw);
    const actions = runtime.actions?.() ?? [];
    expect(actions).toHaveLength(2);
    actions[0]!.invoke();
    actions[1]!.invoke();
    actions[1]!.invoke();
    expect(store.get('lions')).toEqual([1, 2]);
    expect((runtime.debug?.() as { solved: boolean }).solved).toBe(true);
    runtime.update?.(16);
    runtime.destroy?.();
  });
});

describe('waterway-geometry / lion-waterway · 两种水系模式', () => {
  it('ring 模式：默认 links i→(i+1)%N，石钵在上一尊正解方向反侧，waterworks 可覆盖端点', () => {
    const bases = [
      { x: 100, y: 100 },
      { x: 500, y: 100 },
      { x: 500, y: 400 },
      { x: 100, y: 400 },
    ];
    const ring = buildRingWaterwayLayout({
      bases,
      target: [1, 2, 3, 0],
      tileSize: 100,
    });
    expect(ring.links).toEqual([1, 2, 3, 0]);
    expect(ring.channels).toHaveLength(4);
    expect(ring.channels[0]!.to).toBe(1);
    expect(ring.bowls).toHaveLength(4);
    expect(ring.inlets).toEqual(ring.bowls);

    const overridden = buildRingWaterwayLayout({
      bases,
      target: [1, 2, 3, 0],
      tileSize: 100,
      waterworks: [{ from: 0, to: 1, tiles: [[2, 2], [3, 2]] }],
    });
    expect(overridden.outlets[0]).toEqual({ x: 250, y: 250 });
    expect(overridden.bowls[1]).toEqual({ x: 350, y: 250 });
    expect(overridden.channels[0]).toMatchObject({ from: 0, to: 1, start: { x: 250, y: 250 }, end: { x: 350, y: 250 } });
  });

  it('direct 模式：短石槽、入池点、pondRects/links/bowls/spillPaths 全部配置驱动', () => {
    const input = {
      lionCells: [[2, 2], [6, 2]] as const,
      target: [2, 0],
      tileSize: 32,
      origin: { x: 10, y: 20 },
      pondRects: [{ minCol: 1, maxCol: 3, minRow: 4, maxRow: 5 }],
      waterAt: (_col: number, row: number) => row >= 4 && row <= 5,
      links: [1, 0],
      bowls: [{ x: 1, y: 2 }],
      spillPaths: [[{ x: 1, y: 2 }, { x: 3, y: 4 }]],
    };
    const feeders = buildFeederChannels(input);
    expect(feeders).toHaveLength(2);
    expect(feeders[0]).toMatchObject({ lionIndex: 0, dir: 2 });
    expect(feeders[0]!.start.x).toBeCloseTo(feeders[0]!.poolPoint.x, 6);
    expect(feeders[0]!.start.y).toBeLessThan(feeders[0]!.poolPoint.y);
    expect(feeders[1]!.start.y).toBeGreaterThan(feeders[1]!.poolPoint.y);

    const layout = buildDirectWaterwayLayout(input);
    expect(layout.bases).toHaveLength(2);
    expect(layout.inlets).toEqual(feeders.map((f) => f.poolPoint));
    expect(layout.outlets).toEqual(feeders.map((f) => f.start));
    expect(layout.bowls).toEqual([{ x: 1, y: 2 }]);
    expect(layout.spillPaths).toHaveLength(1);
    expect(layout.links).toEqual([1, 0]);
    expect(layout.pondRects).toEqual([{ x: 42, y: 148, width: 96, height: 64 }]);
  });

  it('lionWaterwayFeature 可按 ring / direct 配置解析并产出布局与标记；非法配置抛错', () => {
    const ringCfg = parseLionWaterwayConfigForTest({
      mode: 'ring',
      tileSize: 100,
      lionCells: [[1, 1], [3, 1], [3, 3], [1, 3]],
      target: [1, 2, 3, 0],
    });
    const ringLayout = computeLionWaterwayLayout(ringCfg);
    expect(ringLayout.channels).toHaveLength(4);
    expect(ringLayout.feeders).toEqual([]);

    const { runtime, store: _store } = createRuntime(lionWaterwayFeature, {
      mode: 'direct',
      tileSize: 32,
      lionCells: [[2, 2], [6, 2]],
      target: [2, 0],
      pondRects: [{ minCol: 1, maxCol: 3, minRow: 4, maxRow: 5 }],
    });
    const debug = runtime.debug?.() as { mode: string; layout: { feeders: unknown[] } };
    expect(debug.mode).toBe('direct');
    expect(debug.layout.feeders).toHaveLength(2);
    expect(runtime.markers?.().length).toBeGreaterThanOrEqual(3);
    expect(() => lionWaterwayFeature.parseConfig({ mode: 'nope', tileSize: 32, lionCells: [[0, 0]], target: [0] })).toThrow();
    expect(() => lionWaterwayFeature.parseConfig({ mode: 'ring', tileSize: 0, lionCells: [[0, 0]], target: [0] })).toThrow();
  });
});

function parseLionWaterwayConfigForTest(raw: unknown) {
  return lionWaterwayFeature.parseConfig(raw);
}

describe('palace-gate · 配置驱动几何 / 开合', () => {
  const config = parsePalaceGateConfig({
    textureKey: 'test.gate.leaf',
    textureWidth: 320,
    textureHeight: 640,
    knobs: { u: 0.7, v: 0.4, ringDiameterRatio: 0.18 },
    openMinScale: 0.2,
    lintelHeight: 30,
    pierWidth: 28,
    pierOutset: 14,
    kinds: {
      inner: { netWidth: 264, leafHeight: 276 },
      small: { netWidth: 120, leafHeight: 180 },
    },
  });

  it('任意门洞宽高/门格都按配置推导几何', () => {
    const geom = palaceGateGeometry(config, 'inner', [[10, 5], [11, 5], [12, 5]], 96, 88 * 96);
    expect(geom).toMatchObject({
      kind: 'inner',
      cx: 1104,
      thresholdY: 576,
      netWidth: 264,
      leafHeight: 276,
      leafWidth: 132,
      leftAxisX: 1104 - 132,
      rightAxisX: 1104 + 132,
      lintelTopY: 576 - 276 - 30,
      pierWidth: 28,
    });
    const small = palaceGateGeometry(config, 'small', [[0, 0]], 96, 1000);
    expect(small).toMatchObject({ netWidth: 120, leafHeight: 180, leafWidth: 60 });
    expect(() => palaceGateGeometry(config, 'missing' as never, [[0, 0]], 96, 1000)).toThrow();
  });

  it('两扇门叶闭合时恰好拼满门洞；铜环分居中缝两侧；开合 scaleX 按配置收拢', () => {
    const geom = palaceGateGeometry(config, 'inner', [[10, 5], [11, 5], [12, 5]], 96, 88 * 96);
    const left = palaceGateLeafPlacement(geom, true);
    const right = palaceGateLeafPlacement(geom, false);
    expect(left.closedLeft).toBe(geom.cx - geom.netWidth / 2);
    expect(left.closedRight).toBe(geom.cx);
    expect(right.closedLeft).toBe(geom.cx);
    expect(right.closedRight).toBe(geom.cx + geom.netWidth / 2);
    expect(left.flipX).toBe(false);
    expect(right.flipX).toBe(true);
    expect(left.displayWidth + right.displayWidth).toBeCloseTo(geom.netWidth, 6);

    const knocker = palaceGateKnockerWorld(geom, config.knobs);
    expect(knocker.left.x).toBeLessThan(geom.cx);
    expect(knocker.right.x).toBeGreaterThan(geom.cx);
    expect(knocker.left.y).toBeCloseTo(knocker.right.y, 6);
    expect(knocker.left.y).toBeCloseTo(geom.thresholdY - geom.leafHeight * (1 - config.knobs.v), 6);

    const world = palaceGateLeafTextureToWorld(left, 0.5, 0.5, 0.5);
    expect(world.x).toBeCloseTo(geom.cx - geom.netWidth / 2 + 0.25 * geom.leafWidth, 6);

    expect(palaceGateLeafScaleX(0, config.openMinScale)).toBe(1);
    expect(palaceGateLeafScaleX(1, config.openMinScale)).toBeCloseTo(0.2, 6);
    expect(palaceGateLeafScaleX(0.5, config.openMinScale)).toBeGreaterThan(0.2);
    expect(palaceGateLeafScaleX(0.5, config.openMinScale)).toBeLessThan(1);
    expect(palaceGateLeafScaleX(1.5, config.openMinScale)).toBeCloseTo(0.2, 6);
  });

  it('palaceGateFeature 配置校验（缺 kinds / 负数尺寸抛错）且可实例化', () => {
    expect(() => parsePalaceGateConfig({})).toThrow();
    expect(() =>
      parsePalaceGateConfig({
        ...config,
        kinds: { inner: { netWidth: -1, leafHeight: 10 } },
      }),
    ).toThrow();
    const { runtime } = createRuntime(palaceGateFeature, config);
    expect((runtime.debug?.() as { kinds: string[] }).kinds).toEqual(['inner', 'small']);
  });
});

describe('barrier / bridge-seat / mirror-door / key-door / bell-door / exit-gate 纯规则与 feature', () => {
  it('barrier：只钳 y、不改 x、不往回弹；带宽之外自由通行；配置校验', () => {
    const cfg = parseBarrierConfig({ membraneY: 1000, gateX: 500, bandHalfWidthPx: 40 });
    expect(cfg.gapPx).toBe(36);
    const blocked = resolveBarrierStep({ x: 500, y: 1040 }, { x: 520, y: 1030 }, cfg);
    expect(blocked).toEqual({ position: { x: 520, y: 1036 }, blocked: true });
    const outside = resolveBarrierStep({ x: 700, y: 1040 }, { x: 700, y: 1020 }, cfg);
    expect(outside).toEqual({ position: { x: 700, y: 1020 }, blocked: false });
    const north = resolveBarrierStep({ x: 500, y: 990 }, { x: 500, y: 980 }, cfg);
    expect(north.blocked).toBe(false);
    expect(() => parseBarrierConfig({ membraneY: 1, gateX: 2, bandHalfWidthPx: 0 })).toThrow();
  });

  it('bridge-seat：门未开拒绝、开门后升桥、两桥齐升自动开双闩；runtime actions 生效', () => {
    const { runtime, store } = createRuntime(
      bridgeSeatFeature,
      {
        seats: [
          { id: 'west', doorStateKey: 'westDoor', raisedStateKey: 'westBridge' },
          { id: 'east', doorStateKey: 'eastDoor', raisedStateKey: 'eastBridge' },
        ],
        boltsStateKey: 'northOpen',
      },
      { westDoor: true, eastDoor: true, westBridge: false, eastBridge: false, northOpen: false },
    );
    const actions = runtime.actions?.() ?? [];
    expect(actions).toHaveLength(2);
    actions[0]!.invoke();
    expect(store.get('westBridge')).toBe(true);
    expect(store.get('northOpen')).toBe(false);
    actions[1]!.invoke();
    expect(store.get('eastBridge')).toBe(true);
    expect(store.get('northOpen')).toBe(true);
    const debug = runtime.debug?.() as { bothBridges: boolean; seats: { visual: { raised: boolean } }[] };
    expect(debug.bothBridges).toBe(true);
    expect(debug.seats.every((seat) => seat.visual.raised)).toBe(true);
    expect(() => parseBridgeSeatConfig({ seats: [] })).toThrow();
    expect(() =>
      parseBridgeSeatConfig({
        seats: [
          { id: 'a', doorStateKey: 'd', raisedStateKey: 'b' },
          { id: 'a', doorStateKey: 'd2', raisedStateKey: 'b2' },
        ],
      }),
    ).toThrow();
  });

  it('mirror-door / key-door / bell-door 规则与 identity/key 前置', () => {
    let opened = false;
    expect(openMirrorDoor(false, false, () => (opened = true))).toEqual({ ok: false, reason: 'identity-mismatch' });
    expect(opened).toBe(false);
    expect(openMirrorDoor(false, true, () => (opened = true))).toEqual({ ok: true, reason: 'opened' });
    expect(opened).toBe(true);
    expect(openMirrorDoor(true, false, () => (opened = false))).toEqual({ ok: true, reason: 'already-open' });

    expect(unlockKeyDoor(false, false, () => undefined)).toEqual({ ok: false, reason: 'no-key' });
    let unlocked = false;
    expect(unlockKeyDoor(false, true, () => (unlocked = true))).toEqual({ ok: true, reason: 'unlocked' });
    expect(unlocked).toBe(true);
    expect(unlockBellGate(true, false, () => undefined)).toEqual({ ok: true, reason: 'already-open' });

    const mirror = createRuntime(
      mirrorDoorFeature,
      {
        doorStateKey: 'westDoor',
        identityStateKey: 'disguiseId',
        expectedIdentity: 'flower',
      },
      { westDoor: false, disguiseId: 'none' },
    );
    mirror.runtime.actions?.()[0]!.invoke();
    expect(mirror.store.get('westDoor')).toBe(false);
    mirror.store.set('disguiseId', 'flower');
    mirror.runtime.actions?.()[0]!.invoke();
    expect(mirror.store.get('westDoor')).toBe(true);
    expect(mirror.flags.get('westDoor')).toBe(true);

    const key = createRuntime(
      keyDoorFeature,
      { doorStateKey: 'eastDoor', keyStateKey: 'hasKey' },
      { eastDoor: false, hasKey: false },
    );
    key.runtime.actions?.()[0]!.invoke();
    expect(key.store.get('eastDoor')).toBe(false);
    key.store.set('hasKey', true);
    key.runtime.actions?.()[0]!.invoke();
    expect(key.store.get('eastDoor')).toBe(true);

    const bell = createRuntime(
      bellDoorFeature,
      { doorStateKey: 'eastDoor', keyStateKey: 'hasKey', bellStyle: 'bronze' },
      { eastDoor: false, hasKey: true },
    );
    bell.runtime.actions?.()[0]!.invoke();
    expect(bell.store.get('eastDoor')).toBe(true);
    expect((bell.runtime.debug?.() as { bellStyle: string }).bellStyle).toBe('bronze');
  });

  it('exit-gate：幂等登记完成并支持自定义 stateKey', () => {
    const { runtime, store, flags } = createRuntime(exitGateFeature, { label: '进入养心殿' });
    const action = runtime.actions?.()[0]!;
    expect(action.label).toBe('进入养心殿');
    action.invoke();
    expect(store.get('completed')).toBe(true);
    expect(flags.get('completed')).toBe(true);
    action.invoke();
    expect(store.get('completed')).toBe(true);
    expect((runtime.debug?.() as { completed: boolean }).completed).toBe(true);
    expect(() => exitGateFeature.parseConfig({ tile: [1] })).toThrow();
  });
});

describe('PUZZLE_FEATURES 注册定义', () => {
  it('9 个 feature id 唯一、按约定顺序导出，并且都能用示例配置 parseConfig + create', () => {
    expect(PUZZLE_FEATURES.map((feature) => feature.id)).toEqual([
      'lion-rotation',
      'lion-waterway',
      'palace-gate',
      'barrier',
      'bridge-seat',
      'mirror-door',
      'key-door',
      'bell-door',
      'exit-gate',
    ]);
    for (const feature of PUZZLE_FEATURES) {
      expect(feature.id.length).toBeGreaterThan(0);
      expect(PUZZLE_FEATURE_BY_ID[feature.id]).toBe(feature);
    }
    expect(PUZZLE_FEATURES.map((feature) => feature.id).length).toBe(
      new Set(PUZZLE_FEATURES.map((feature) => feature.id)).size,
    );
    // 每个定义都可解析配置（最小合法配置）。
    expect(() => barrierFeature.parseConfig({ membraneY: 1, gateX: 2, bandHalfWidthPx: 3 })).not.toThrow();
    expect(() => bellDoorFeature.parseConfig({ doorStateKey: 'd', keyStateKey: 'k' })).not.toThrow();
    expect(() => keyDoorFeature.parseConfig({ doorStateKey: 'd', keyStateKey: 'k' })).not.toThrow();
    expect(() => exitGateFeature.parseConfig({})).not.toThrow();
    expect(() => mirrorDoorFeature.parseConfig({ doorStateKey: 'd', identityStateKey: 'i', expectedIdentity: 'x' })).not.toThrow();
    expect(() => bridgeSeatFeature.parseConfig({ seats: [{ id: 's', doorStateKey: 'd', raisedStateKey: 'r' }] })).not.toThrow();
    expect(() => parseLionRotationConfig({ count: 1, initial: [0], target: [1] })).not.toThrow();
    expect(() => lionWaterwayFeature.parseConfig({ mode: 'ring', tileSize: 96, lionCells: [[0, 0]], target: [0] })).not.toThrow();
    expect(() =>
      palaceGateFeature.parseConfig({
        textureKey: 'k',
        textureWidth: 10,
        textureHeight: 20,
        knobs: { u: 0.5, v: 0.5, ringDiameterRatio: 0.1 },
        openMinScale: 0.1,
        lintelHeight: 1,
        pierWidth: 1,
        pierOutset: 1,
        kinds: { a: { netWidth: 10, leafHeight: 10 } },
      }),
    ).not.toThrow();
  });
});
