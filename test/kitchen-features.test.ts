import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import { tileCenter } from '../src/map/core/room';
import type { FeatureContext } from '../src/explore/types';
import {
  followWaitTiles,
  withinFollowTiles,
  trailingBehind,
  buildFollowPlan,
  parseFollowNpcConfig,
  followNpcFeature,
  FollowNpcRuntime,
  stepFollowSuspicion,
  FOLLOW_SUSPICION_INITIAL,
  FOLLOW_WAIT_TILES,
  FOLLOW_GATE_WAIT_TILES,
  FLIGHT_PROMPT_TILES,
} from '../src/explore/features/kitchen/follow-npc';
import {
  findNearestHideSpot,
  hideSpotCenter,
  hideMarkerAnchor,
  screenVeilRect,
  hideBodyAlpha,
  parseHideSpotConfig,
  hideSpotFeature,
  HIDE_SPOT_RADIUS,
  type HideSpotLike,
} from '../src/explore/features/kitchen/hide-spot';
import {
  parseTimedResponseConfig,
  countdownRemainingMs,
  timedAttemptExhausted,
  applyResponseSuspicion,
  responseTriggersEarly,
  timedResponseFeature,
} from '../src/explore/features/kitchen/timed-response';
import {
  parseTutorialStepsConfig,
  tutorialStepsFeature,
} from '../src/explore/features/kitchen/tutorial-steps';

function mockContext(): FeatureContext {
  const values = new Map<string, unknown>();
  const flags: Record<string, unknown> = {};
  return {
    mapId: 'kitchen',
    sceneKey: 'ch01Kitchen' as FeatureContext['sceneKey'],
    state: {
      get: (key) => values.get(key),
      set: (key, value) => { values.set(key, value); },
      has: (key) => values.has(key),
    },
    points: {},
    actors: {},
    world: {
      playScript: () => undefined,
      notify: () => undefined,
      requestBattle: () => undefined,
      teleport: () => undefined,
      setFlag: (key, value) => { flags[key] = value; },
    },
  };
}

const ROOM = CH01_KITCHEN_ROOM;
const TILE = ROOM.tileSize;

describe('hide-spot · 解析/位置/feature 外壳', () => {
  it('parseConfig 归一化缺省字段并校验重复 id / kind / tile', () => {
    const cfg = parseHideSpotConfig({
      points: [
        { id: 'hide.screen', kind: 'screen', tile: [15, 5], label: '躲到屏风后' },
        { id: 'hide.hay', kind: 'hay', tile: [8, 12], peek: true, enterMs: 120 },
      ],
    });
    expect(cfg.points).toHaveLength(2);
    expect(cfg.points[0]).toMatchObject({
      id: 'hide.screen', kind: 'screen', peek: false, enterMs: 0, exitMs: 0, scriptedSearch: false,
    });
    expect(cfg.points[1]).toMatchObject({ peek: true, enterMs: 120, label: '躲藏' });

    expect(() => parseHideSpotConfig(null)).toThrow(/配置必须是对象/);
    expect(() => parseHideSpotConfig({ points: 'x' })).toThrow(/points 必须是数组/);
    expect(() => parseHideSpotConfig({ points: [{ id: 'a', kind: 'screen', tile: [1, 2] }, { id: 'a', kind: 'hay', tile: [1, 3] }] }))
      .toThrow(/id 重复/);
    expect(() => parseHideSpotConfig({ points: [{ id: 'a', kind: 'bed', tile: [1, 2] }] }))
      .toThrow(/kind 只能是/);
    expect(() => parseHideSpotConfig({ points: [{ id: 'a', kind: 'hay', tile: [1] }] }))
      .toThrow(/必须是 \[列, 行\] 数字对/);
  });

  it('feature.create 暴露 marker 与 interact 动作，invoke 写 hide 状态（不依赖 Phaser）', () => {
    const ctx = mockContext();
    const cfg = parseHideSpotConfig({
      points: [{ id: 'hide.screen', kind: 'screen', tile: [15, 5], label: '躲到屏风后' }],
    });
    const rt = hideSpotFeature.create(ctx, cfg);
    expect(rt.markers?.()).toEqual([
      { id: 'hide-spot.hide.screen.marker', kind: 'area', rect: [15, 5, 15, 5], label: '躲到屏风后', layer: 'world' },
    ]);
    const actions = rt.actions?.() ?? [];
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({ id: 'hide-spot.hide.screen', kind: 'interact', tile: [15, 5], radius: HIDE_SPOT_RADIUS });
    actions[0]?.invoke?.();
    expect(ctx.state.get('hidden')).toBe('hide.screen');
    expect(rt.debug?.()).toMatchObject({ feature: 'hide-spot', mapId: 'kitchen', points: 1 });
    rt.destroy?.();
    expect(rt.actions?.()).toEqual([]);
    expect(rt.markers?.()).toEqual([]);
  });

  it('世界坐标/半径/屏风遮罩几何纯函数', () => {
    const hides: HideSpotLike[] = [
      { id: 'hide.screen', at: [15, 5], kind: 'screen', marker: [15, 6] },
      { id: 'hide.hay', at: [8, 12], kind: 'hay' },
    ];
    const nearScreen = tileCenter(ROOM, 15, 5);
    expect(findNearestHideSpot(ROOM, hides, nearScreen)?.id).toBe('hide.screen');
    expect(findNearestHideSpot(ROOM, hides, tileCenter(ROOM, 40, 40))).toBeNull();
    expect(findNearestHideSpot(ROOM, undefined, nearScreen)).toBeNull();
    expect(findNearestHideSpot(ROOM, hides, tileCenter(ROOM, 8, 12), TILE * 0.1)?.id).toBe('hide.hay');
    expect(hideSpotCenter(ROOM, hides[0]!)).toEqual(tileCenter(ROOM, 15, 6));
    expect(hideSpotCenter(ROOM, hides[1]!)).toEqual(tileCenter(ROOM, 8, 12));

    const anchor = hideMarkerAnchor(ROOM, nearScreen);
    expect(anchor.y).toBe(nearScreen.y - 140);
    const veil = screenVeilRect(ROOM, hides[0]!);
    const hideCenter = tileCenter(ROOM, 15, 5);
    expect(veil.left).toBeCloseTo(hideCenter.x - TILE * 0.82);
    expect(veil.top).toBeCloseTo(hideCenter.y - TILE * 2.0);
    expect(veil.right).toBeCloseTo(hideCenter.x + TILE * 0.82);
    expect(veil.bottom).toBeCloseTo(hideCenter.y + TILE * 0.46);
    expect(veil.centerX).toBeCloseTo(hideCenter.x);
    expect(hideBodyAlpha('screen')).toBeCloseTo(0.22);
    expect(hideBodyAlpha('hay')).toBeCloseTo(0.18);
    expect(hideBodyAlpha('cabinet')).toBeCloseTo(0.05);
  });
});

describe('follow-npc · 解析/路点/疑心/feature 外壳', () => {
  const valid = {
    actor: 'oldMai',
    path: [[15, 36], [15, 8]],
    stops: [{ id: 'answer.1', at: [15, 30], script: 'follow.answer.1' }],
    guardTile: [15, 8],
    lostTiles: 6,
    lostMs: 12000,
    aheadTiles: 0.75,
    aheadMs: 800,
    armTiles: 4,
    disguiseMs: 60000,
    suspicionMax: 3,
  };

  it('parseConfig 校验并把停点/路径规整为数字对；错误信息可定位', () => {
    const cfg = parseFollowNpcConfig(valid);
    expect(cfg).toMatchObject({ actor: 'oldMai', path: [[15, 36], [15, 8]], guardTile: [15, 8], suspicionMax: 3 });
    expect(cfg.stops).toEqual([{ id: 'answer.1', at: [15, 30], script: 'follow.answer.1' }]);
    const { guardTile: _guard, ...withoutGuard } = valid;
    expect(parseFollowNpcConfig({ ...withoutGuard, path: [[1, 2]] }).guardTile).toBeUndefined();

    expect(() => parseFollowNpcConfig({ ...valid, actor: '' })).toThrow(/actor 必须是非空字符串/);
    expect(() => parseFollowNpcConfig({ ...valid, path: [] })).toThrow(/path 必须是非空/);
    expect(() => parseFollowNpcConfig({ ...valid, stops: [{ id: 'a', at: [1, 2] }, { id: 'a', at: [1, 3] }] }))
      .toThrow(/stops id 重复/);
    expect(() => parseFollowNpcConfig({ ...valid, lostTiles: -1 })).toThrow(/lostTiles 必须是非负数/);
    expect(() => parseFollowNpcConfig({ ...valid, stops: 'x' })).toThrow(/stops 必须是数组/);
  });

  it('trailingBehind / withinFollowTiles / followWaitTiles / buildFollowPlan 纯函数', () => {
    expect(trailingBehind({ x: 0, y: 0 }, { x: 100, y: 0 }, 20)).toEqual({ x: 80, y: 0 });
    expect(trailingBehind({ x: 0, y: 0 }, { x: 10, y: 0 }, 20)).toEqual({ x: 0, y: 0 });
    expect(trailingBehind({ x: 5, y: 5 }, { x: 5, y: 5 }, 20)).toEqual({ x: 5, y: 5 });

    expect(withinFollowTiles({ x: 0, y: 0 }, { x: 300, y: 0 }, 100, 3)).toBe(true);
    expect(withinFollowTiles({ x: 0, y: 0 }, { x: 301, y: 0 }, 100, 3)).toBe(false);
    expect(followWaitTiles('gate')).toBe(FOLLOW_GATE_WAIT_TILES);
    expect(followWaitTiles('none')).toBe(FOLLOW_WAIT_TILES);
    expect(FLIGHT_PROMPT_TILES).toBe(3);

    const plan = buildFollowPlan(ROOM, [[15, 36], [15, 15]]);
    expect(plan).toHaveLength(2);
    expect(plan[0]).toEqual({ at: tileCenter(ROOM, 15, 36), stop: 'none' });
  });

  it('疑心：应答不发火、超时 +1，累计满格触发提前进场；状态机复位干净', () => {
    let state = FOLLOW_SUSPICION_INITIAL;
    state = applyResponseSuspicion(state, false);
    expect(state.suspicion).toBe(FOLLOW_SUSPICION_INITIAL.suspicion);
    state = applyResponseSuspicion(state, true);
    state = applyResponseSuspicion(state, true);
    expect(state.suspicion).toBe(2);
    expect(responseTriggersEarly(state.suspicion)).toBe(false);
    state = applyResponseSuspicion(state, true);
    expect(state.suspicion).toBe(3);
    expect(responseTriggersEarly(state.suspicion)).toBe(true);

    const result = stepFollowSuspicion(FOLLOW_SUSPICION_INITIAL, {
      player: { x: 0, y: 0 },
      mai: { x: 100, y: 0 },
      tileSize: TILE,
      maiWalking: true,
      dtMs: 16,
    });
    expect(result.state.suspicion).toBe(FOLLOW_SUSPICION_INITIAL.suspicion);
    expect(result.triggered).toBe(false);

    const rt = new FollowNpcRuntime();
    rt.start(buildFollowPlan(ROOM, [[15, 36], [15, 15]]));
    expect(rt.snapshot()).toMatchObject({ step: 0, phase: 'walk', stop: 'none', earlyTriggered: false });
    rt.beginWalk(rt.current()!);
    rt.markWaiting();
    expect(rt.phase).toBe('wait');
    rt.consumeStop();
    expect(rt.phase).toBe('beat');
    rt.advanceToNext();
    expect(rt.snapshot()).toMatchObject({ step: 1, phase: 'walk', stop: 'none' });
    rt.applyAnswer(true);
    rt.triggerEarly();
    expect(rt.snapshot()).toMatchObject({ phase: 'beat', earlyTriggered: true, promptPending: false });
    expect(rt.suspicion.lostMs).toBe(0);
    rt.reset();
    expect(rt.snapshot()).toEqual({
      step: 0, phase: 'walk', stop: 'none', suspicion: FOLLOW_SUSPICION_INITIAL,
      earlyTriggered: false, promptPending: false,
    });
  });

  it('feature.create 最小 runtime 的 debug 摘要与销毁', () => {
    const ctx = mockContext();
    const rt = followNpcFeature.create(ctx, parseFollowNpcConfig(valid));
    expect(rt.debug?.()).toMatchObject({
      feature: 'follow-npc', mapId: 'kitchen', actor: 'oldMai', path: 2, stops: ['answer.1'],
      disguiseMs: 60000, suspicionMax: 3,
    });
    rt.destroy?.();
  });
});

describe('timed-response · 解析/计时读数/feature 外壳', () => {
  it('parseConfig 校验正数窗口与词表', () => {
    const cfg = parseTimedResponseConfig({
      windowMs: 2500, maxSuspicion: 3, words: ['嗯', '不错', '知道了'], secondWindowMs: 1500, flightWindowMs: 3500,
    });
    expect(cfg).toEqual({
      windowMs: 2500, maxSuspicion: 3, words: ['嗯', '不错', '知道了'], secondWindowMs: 1500, flightWindowMs: 3500,
    });
    expect(() => parseTimedResponseConfig({ windowMs: 0, maxSuspicion: 3, words: ['嗯'] })).toThrow(/windowMs 必须是正数/);
    expect(() => parseTimedResponseConfig({ windowMs: 10, maxSuspicion: 0, words: ['嗯'] })).toThrow(/maxSuspicion 必须是正数/);
    expect(() => parseTimedResponseConfig({ windowMs: 10, maxSuspicion: 1, words: [] })).toThrow(/words 必须是非空/);
    expect(() => parseTimedResponseConfig({ windowMs: 10, maxSuspicion: 1, words: [' '] })).toThrow(/非空字符串/);
    expect(() => parseTimedResponseConfig({ windowMs: 10, maxSuspicion: 1, words: ['嗯'], secondWindowMs: -1 }))
      .toThrow(/secondWindowMs 必须是非负数/);
  });

  it('读数唯一来源：TimerEvent.getRemaining；缺失/负值归零', () => {
    expect(countdownRemainingMs({ getRemaining: () => 1234.5 })).toBeCloseTo(1234.5);
    expect(countdownRemainingMs({ getRemaining: () => -5 })).toBe(0);
    expect(countdownRemainingMs(null)).toBe(0);
    expect(timedAttemptExhausted(0)).toBe(false);
    expect(timedAttemptExhausted(1)).toBe(false);
    expect(timedAttemptExhausted(2)).toBe(true);
    expect(timedAttemptExhausted(3, 4)).toBe(false);
  });

  it('feature.create 汇总词表数量/可选取值', () => {
    const rt = timedResponseFeature.create(mockContext(), parseTimedResponseConfig({
      windowMs: 2500, maxSuspicion: 3, words: ['嗯', '不错'],
    }));
    expect(rt.debug?.()).toMatchObject({
      feature: 'timed-response', mapId: 'kitchen', windowMs: 2500, maxSuspicion: 3,
      words: 2, secondWindowMs: null, flightWindowMs: null,
    });
    rt.destroy?.();
  });
});

describe('tutorial-steps · 解析/feature 外壳', () => {
  it('parseConfig 校验非空且不重复的步骤', () => {
    expect(parseTutorialStepsConfig({ steps: ['kitchen.move', 'kitchen.look'] })).toEqual({
      steps: ['kitchen.move', 'kitchen.look'],
    });
    expect(() => parseTutorialStepsConfig({ steps: [] })).toThrow(/steps 必须是非空字符串数组/);
    expect(() => parseTutorialStepsConfig({ steps: ['a', 'a'] })).toThrow(/steps 重复/);
    expect(() => parseTutorialStepsConfig({ steps: [''] })).toThrow(/元素必须是非空字符串/);
  });

  it('feature.create 暴露步骤摘要；destroy 后为空', () => {
    const rt = tutorialStepsFeature.create(mockContext(), parseTutorialStepsConfig({ steps: ['a', 'b'] }));
    expect(rt.debug?.()).toMatchObject({ feature: 'tutorial-steps', mapId: 'kitchen', steps: ['a', 'b'] });
    rt.destroy?.();
    expect(rt.actions?.()).toEqual([]);
  });
});

describe('探索基类装配回归护栏', () => {
  it('御膳房在用基类 update 前初始化 ExploreScene.ctx（缺失会让基类整帧早退）', () => {
    const scene = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');
    const at = scene.indexOf('protected override createWorldModules(): void {');
    expect(at).toBeGreaterThanOrEqual(0);
    const body = scene.slice(at, at + 600);
    expect(body).toContain('this.ctx = { room: this.room, visionRevision: 0 };');
    expect(body.indexOf('this.ctx = { room: this.room, visionRevision: 0 };'))
      .toBeLessThan(body.indexOf('new Ch01KitchenRoomView'));
  });

  it('草堆偷袭 K 键在 hidden/worldBusy 下仍能进入 onAttack（不被基类 attack 闸门拦死）', () => {
    const scene = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');
    const at = scene.indexOf('protected override attack(): void {');
    expect(at).toBeGreaterThanOrEqual(0);
    const body = scene.slice(at, scene.indexOf('protected override updateActorModules', at));
    expect(body).toContain('if (this.hidden !== null && this.haystackReady) {');
    expect(body).toContain('this.onAttack();');
    expect(body.indexOf('this.onAttack();')).toBeLessThan(body.indexOf('super.attack();'));
    expect(scene).toContain('private doTakedown(): void {');
    expect(scene).toContain('private onBackstab(): void {\n    this.onAttack();\n  }');
  });

  it('限时应答 runtime 延迟取 scene.mvvm：构造期不得捕获尚未注入的 this.mvvm', () => {
    const scene = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');
    expect(scene).toContain('this.timedResponse = new TimedResponseRuntime(this);');
    expect(scene).not.toContain('new TimedResponseRuntime(this, this.mvvm)');
    const runtime = readFileSync('src/explore/features/kitchen/timed-response-runtime.ts', 'utf8');
    expect(runtime).toContain('constructor(scene: Phaser.Scene, host?: TimedChoiceHost)');
    expect(runtime).toContain('const host = this.host ?? (this.scene as unknown as { mvvm?: TimedChoiceHost }).mvvm;');
    expect(runtime).toContain('if (!host || !host.modal) {');
    expect(runtime).toContain('openStoryChoice(host as never, {');
  });
});
