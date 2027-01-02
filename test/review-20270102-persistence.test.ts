import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const h = vi.hoisted(() => ({
  enterModule: vi.fn(),
  isSceneTransitioning: vi.fn(() => false),
  begin: vi.fn(),
  hold: vi.fn(() => vi.fn()),
  leave: vi.fn(),
}));

vi.mock('../src/app/director', () => ({
  enterModule: h.enterModule,
  isSceneTransitioning: h.isSceneTransitioning,
}));
vi.mock('../src/app/play-time', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/app/play-time')>();
  return { ...actual, playClock: { begin: h.begin, hold: h.hold, leave: h.leave } };
});

import { FieldBag } from '../src/app/field-bag';
import {
  ACTIVE_SLOT_KEY,
} from '../src/app/save/active-slot';
import { restoreSaveFromScene } from '../src/app/save/load';
import { createSaveData, type SaveModule, type SaveSlotId } from '../src/app/save/schema';
import { SCENE_KEYS } from '../src/app/scene-keys';
import {
  PROGRESS_KEY,
  serializeProgress,
} from '../src/app/progress';
import {
  RUN_STORAGE_KEY,
  RunStatePersistenceError,
  loadRunState,
  serializeRunState,
} from '../src/app/run-store';
import { startNewGame } from '../src/app/title-menu';
import { newCiningSnapshot } from '../src/app/cining-state';
import { previewRun } from '../src/rpg/run-state';
import { settleExploreCommit } from '../src/explore/state-commit';
import {
  clearAllFogMemory,
  fogMemoryFor,
  fogMemoryGeneration,
} from '../src/world/kitchen-fog-memory';

interface MemoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function quotaError(): Error {
  return Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
}

function makeStorage(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial));
  const fail: {
    setKey: string | null;
    removeKey: string | null;
    setError: Error | null;
    removeError: Error | null;
  } = { setKey: null, removeKey: null, setError: null, removeError: null };
  const storage: MemoryStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      if (fail.setKey === key || fail.setKey === '*') throw fail.setError ?? quotaError();
      data.set(key, value);
    },
    removeItem: (key) => {
      if (fail.removeKey === key || fail.removeKey === '*') throw fail.removeError ?? new Error('remove failed');
      data.delete(key);
    },
  };
  return { data, fail, storage };
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function leveledRun(level: number, withCining = false) {
  const base = previewRun();
  return {
    ...base,
    party: base.party.map((member) => ({ ...member, level, exp: level * 20, hp: 40 + level })),
    maps: withCining ? { cining: { ...newCiningSnapshot(), westDoor: true, westBridge: true } } : {},
  };
}

function sampleSave(slot: SaveSlotId, level: number, module: SaveModule = 'ch01Kitchen') {
  return createSaveData({
    slot,
    module,
    objective: `测试读档 Lv${level}`,
    bgmId: null,
    dorm: { talkedZheng: false, phoneFound: false },
    player: { x: 120, y: 140, facing: 'down' },
    run: leveledRun(level, module === 'ch01Cining'),
    now: 1_763_000_000_000 + level,
  });
}

function crossScene() {
  return {
    scene: {
      key: SCENE_KEYS.title,
      start: vi.fn(),
      restart: vi.fn(),
      manager: { getScene: vi.fn(() => null) },
    },
    events: { once: vi.fn() },
  };
}

function sameScene(module: SaveModule) {
  const sceneKey =
    module === 'ch01Kitchen'
      ? SCENE_KEYS.ch01Kitchen
      : module === 'ch01Cining'
        ? SCENE_KEYS.ch01Cining
        : module === 'ch01Kunning'
          ? SCENE_KEYS.ch01Kunning
          : SCENE_KEYS.ch01Dorm;
  return {
    scene: { key: sceneKey, start: vi.fn(), restart: vi.fn(), manager: { getScene: vi.fn(() => null) } },
    events: { once: vi.fn() },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  clearAllFogMemory();
  h.isSceneTransitioning.mockReturnValue(false);
  h.hold.mockImplementation(() => vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('P1-1 读档事务：并发、首帧、回滚与提交顺序', () => {
  it('并发两份跨场景读档：第二份显式 busy 且不改写第一份；首帧成功后才提交 activity/clock', async () => {
    const originalRun = serializeRunState(leveledRun(1));
    const playTimeRaw = '{"playTimeMs":1111}';
    const store = makeStorage({
      [RUN_STORAGE_KEY]: originalRun,
      'avm.playTime.v1': playTimeRaw,
      [ACTIVE_SLOT_KEY]: '2',
    });
    vi.stubGlobal('localStorage', store.storage);
    const save1 = sampleSave(1, 5);
    const save2 = sampleSave(2, 9);
    const gate = deferred<{ ok: true; sceneKey: string }>();
    h.enterModule.mockReturnValueOnce(gate.promise);
    const scene = crossScene();

    const first = restoreSaveFromScene(scene as never, save1);
    await expect(restoreSaveFromScene(scene as never, save2)).rejects.toMatchObject({ reason: 'busy' });
    expect(h.enterModule).toHaveBeenCalledTimes(1);
    expect(store.data.get(ACTIVE_SLOT_KEY)).toBe('2');
    expect(store.data.get('avm.playTime.v1')).toBe(playTimeRaw);
    expect(h.begin).not.toHaveBeenCalled();

    gate.resolve({ ok: true, sceneKey: SCENE_KEYS.ch01Kitchen });
    await expect(first).resolves.toBe(true);
    expect(loadRunState(store.storage).party[0]?.level).toBe(5);
    expect(store.data.get(ACTIVE_SLOT_KEY)).toBe('1');
    expect(h.begin).toHaveBeenCalledTimes(1);
    expect(h.begin).toHaveBeenCalledWith(save1);
  });

  it('enterModule 返回 busy：回滚周目与新代次雾记忆，旧活动槽/时钟保持不变', async () => {
    const originalRun = serializeRunState(leveledRun(1));
    const playTimeRaw = '{"playTimeMs":2222}';
    const store = makeStorage({
      [RUN_STORAGE_KEY]: originalRun,
      'avm.playTime.v1': playTimeRaw,
      [ACTIVE_SLOT_KEY]: '2',
    });
    vi.stubGlobal('localStorage', store.storage);
    const oldFog = fogMemoryFor('ch01.cining');
    oldFog.tiles.add('1,1');
    const genBefore = fogMemoryGeneration();
    h.enterModule.mockImplementationOnce(async () => {
      // 模拟目标场景 create 往新代次写了探索格；事务失败必须整代丢弃。
      fogMemoryFor('ch01.cining').tiles.add('9,9');
      return { ok: false, reason: 'busy' } as const;
    });
    const save = sampleSave(1, 5, 'ch01Cining');
    await expect(restoreSaveFromScene(crossScene() as never, save)).rejects.toMatchObject({ reason: 'busy' });
    expect(store.data.get(RUN_STORAGE_KEY)).toBe(originalRun);
    expect(store.data.get('avm.playTime.v1')).toBe(playTimeRaw);
    expect(store.data.get(ACTIVE_SLOT_KEY)).toBe('2');
    expect([...fogMemoryFor('ch01.cining').tiles]).toEqual(['1,1']);
    expect(fogMemoryGeneration()).toBe(genBefore);
    expect(h.begin).not.toHaveBeenCalled();
  });

  it('enterModule 抛错：逐字节还原旧周目与旧雾代次，不碰活动槽和时钟', async () => {
    const originalRun = '{"version":1,"original":true}';
    const playTimeRaw = '{"playTimeMs":3333}';
    const store = makeStorage({
      [RUN_STORAGE_KEY]: originalRun,
      'avm.playTime.v1': playTimeRaw,
      [ACTIVE_SLOT_KEY]: '2',
    });
    vi.stubGlobal('localStorage', store.storage);
    fogMemoryFor('ch01.cining').tiles.add('1,1');
    h.enterModule.mockRejectedValueOnce(new Error('network down'));
    await expect(
      restoreSaveFromScene(crossScene() as never, sampleSave(1, 5, 'ch01Cining')),
    ).rejects.toThrow('network down');
    expect(store.data.get(RUN_STORAGE_KEY)).toBe(originalRun);
    expect(store.data.get('avm.playTime.v1')).toBe(playTimeRaw);
    expect(store.data.get(ACTIVE_SLOT_KEY)).toBe('2');
    expect([...fogMemoryFor('ch01.cining').tiles]).toEqual(['1,1']);
    expect(h.begin).not.toHaveBeenCalled();
  });

  it('成功读档后旧雾代次作废，目标场景写入的新代次保留', async () => {
    const store = makeStorage();
    vi.stubGlobal('localStorage', store.storage);
    fogMemoryFor('ch01.cining').tiles.add('1,1');
    const genBefore = fogMemoryGeneration();
    h.enterModule.mockImplementationOnce(async () => {
      fogMemoryFor('ch01.cining').tiles.add('2,2');
      return { ok: true, sceneKey: SCENE_KEYS.ch01Cining } as const;
    });
    const save = sampleSave(1, 5, 'ch01Cining');
    await expect(restoreSaveFromScene(crossScene() as never, save)).resolves.toBe(true);
    expect([...fogMemoryFor('ch01.cining').tiles]).toEqual(['2,2']);
    expect(fogMemoryGeneration()).toBeGreaterThan(genBefore);
    expect(store.data.get(ACTIVE_SLOT_KEY)).toBe('1');
  });

  it('写 avm.run.v1 失败：在切场之前中止，旧周目/雾/活动槽/时钟全部原样', async () => {
    const originalRun = '{"version":1,"original":true}';
    const playTimeRaw = '{"playTimeMs":4444}';
    const store = makeStorage({
      [RUN_STORAGE_KEY]: originalRun,
      'avm.playTime.v1': playTimeRaw,
      [ACTIVE_SLOT_KEY]: '2',
    });
    store.fail.setKey = RUN_STORAGE_KEY;
    store.fail.setError = quotaError();
    vi.stubGlobal('localStorage', store.storage);
    fogMemoryFor('ch01.cining').tiles.add('1,1');
    const genBefore = fogMemoryGeneration();
    const scene = crossScene();
    const error = await restoreSaveFromScene(scene as never, sampleSave(1, 5, 'ch01Cining')).catch(
      (reason: unknown) => reason,
    );
    expect(error).toBeInstanceOf(RunStatePersistenceError);
    expect((error as RunStatePersistenceError).reason).toBe('quota');
    expect(h.enterModule).not.toHaveBeenCalled();
    expect(scene.scene.restart).not.toHaveBeenCalled();
    expect(store.data.get(RUN_STORAGE_KEY)).toBe(originalRun);
    expect(store.data.get('avm.playTime.v1')).toBe(playTimeRaw);
    expect(store.data.get(ACTIVE_SLOT_KEY)).toBe('2');
    expect([...fogMemoryFor('ch01.cining').tiles]).toEqual(['1,1']);
    expect(fogMemoryGeneration()).toBe(genBefore);
    expect(h.begin).not.toHaveBeenCalled();
  });

  it('同场景 restart 并发：只让第一份生效，第二份 busy；不重复 restart', async () => {
    const store = makeStorage({
      [RUN_STORAGE_KEY]: serializeRunState(leveledRun(1)),
      [ACTIVE_SLOT_KEY]: '2',
    });
    vi.stubGlobal('localStorage', store.storage);
    const scene = sameScene('ch01Kitchen');
    const save1 = sampleSave(1, 5);
    const save2 = sampleSave(2, 9);
    const first = restoreSaveFromScene(scene as never, save1);
    const second = restoreSaveFromScene(scene as never, save2);
    await expect(second).rejects.toMatchObject({ reason: 'busy' });
    await expect(first).resolves.toBe(true);
    expect(scene.scene.restart).toHaveBeenCalledTimes(1);
    expect(loadRunState(store.storage).party[0]?.level).toBe(5);
    expect(store.data.get(ACTIVE_SLOT_KEY)).toBe('1');
    expect(h.begin).toHaveBeenCalledTimes(1);
    expect(h.begin).toHaveBeenCalledWith(save1);
  });

  it('同场景 restart 同步抛错：回滚周目与雾代次，活动槽/时钟不变', async () => {
    const originalRun = serializeRunState(leveledRun(1));
    const playTimeRaw = '{"playTimeMs":5555}';
    const store = makeStorage({
      [RUN_STORAGE_KEY]: originalRun,
      'avm.playTime.v1': playTimeRaw,
      [ACTIVE_SLOT_KEY]: '2',
    });
    vi.stubGlobal('localStorage', store.storage);
    fogMemoryFor('ch01.kitchen').tiles.add('1,1');
    const scene = sameScene('ch01Kitchen');
    scene.scene.restart.mockImplementationOnce(() => {
      throw new Error('restart failed');
    });
    await expect(restoreSaveFromScene(scene as never, sampleSave(1, 5))).rejects.toThrow('restart failed');
    expect(store.data.get(RUN_STORAGE_KEY)).toBe(originalRun);
    expect(store.data.get('avm.playTime.v1')).toBe(playTimeRaw);
    expect(store.data.get(ACTIVE_SLOT_KEY)).toBe('2');
    expect([...fogMemoryFor('ch01.kitchen').tiles]).toEqual(['1,1']);
    expect(h.begin).not.toHaveBeenCalled();
  });
});

describe('P1-2 新游戏/探索提交/保存槽失败语义', () => {
  it('新游戏写 run 失败：旧 run/progress/activeSlot/雾全部原样，返回显式失败', () => {
    const oldRun = serializeRunState(leveledRun(7, true));
    const oldProgress = serializeProgress('kitchen.explore', 1234);
    const slotRaw = '{"marker":"manual-slot"}';
    const store = makeStorage({
      [RUN_STORAGE_KEY]: oldRun,
      [PROGRESS_KEY]: oldProgress,
      [ACTIVE_SLOT_KEY]: '2',
      'avm.save.v1.slot1': slotRaw,
    });
    store.fail.setKey = RUN_STORAGE_KEY;
    store.fail.setError = quotaError();
    fogMemoryFor('ch01.cining').tiles.add('1,1');
    const genBefore = fogMemoryGeneration();
    const result = startNewGame({ storage: store.storage });
    expect(result).toMatchObject({ ok: false, reason: 'quota' });
    expect(store.data.get(RUN_STORAGE_KEY)).toBe(oldRun);
    expect(store.data.get(PROGRESS_KEY)).toBe(oldProgress);
    expect(store.data.get(ACTIVE_SLOT_KEY)).toBe('2');
    expect(store.data.get('avm.save.v1.slot1')).toBe(slotRaw);
    expect([...fogMemoryFor('ch01.cining').tiles]).toEqual(['1,1']);
    expect(fogMemoryGeneration()).toBe(genBefore);
  });

  it('新游戏清检查点失败：回滚已写的新 run 与活动槽，不提前清雾', () => {
    const oldRun = serializeRunState(leveledRun(7, true));
    const oldProgress = serializeProgress('kitchen.explore', 1234);
    const store = makeStorage({
      [RUN_STORAGE_KEY]: oldRun,
      [PROGRESS_KEY]: oldProgress,
      [ACTIVE_SLOT_KEY]: '2',
    });
    store.fail.removeKey = PROGRESS_KEY;
    store.fail.removeError = new Error('remove blocked');
    fogMemoryFor('ch01.cining').tiles.add('1,1');
    const result = startNewGame({ storage: store.storage });
    expect(result).toMatchObject({ ok: false, reason: 'io' });
    expect(store.data.get(RUN_STORAGE_KEY)).toBe(oldRun);
    expect(store.data.get(PROGRESS_KEY)).toBe(oldProgress);
    expect(store.data.get(ACTIVE_SLOT_KEY)).toBe('2');
    expect([...fogMemoryFor('ch01.cining').tiles]).toEqual(['1,1']);
  });

  it('新游戏成功：写新周目、清检查点与活动槽、换雾代次，手动槽原样保留', () => {
    const oldRun = serializeRunState(leveledRun(7, true));
    const oldProgress = serializeProgress('kitchen.explore', 1234);
    const slotRaw = '{"marker":"manual-slot"}';
    const store = makeStorage({
      [RUN_STORAGE_KEY]: oldRun,
      [PROGRESS_KEY]: oldProgress,
      [ACTIVE_SLOT_KEY]: '2',
      'avm.save.v1.slot1': slotRaw,
    });
    fogMemoryFor('ch01.cining').tiles.add('1,1');
    const genBefore = fogMemoryGeneration();
    const result = startNewGame({ storage: store.storage });
    expect(result).toMatchObject({ ok: true, persisted: true });
    expect(loadRunState(store.storage).party[0]?.level).toBe(1);
    expect(store.data.has(PROGRESS_KEY)).toBe(false);
    expect(store.data.has(ACTIVE_SLOT_KEY)).toBe(false);
    expect(store.data.get('avm.save.v1.slot1')).toBe(slotRaw);
    expect([...fogMemoryFor('ch01.cining').tiles]).toEqual([]);
    expect(fogMemoryGeneration()).toBeGreaterThan(genBefore);
  });

  it('探索提交状态机：失败保留 dirty/延迟重试且只提醒一次，成功才清 dirty', () => {
    let state = { dirty: true, saveAt: 0, notified: false };
    const firstFail = settleExploreCommit(false, 1000, state);
    expect(firstFail).toEqual({ dirty: true, saveAt: 2500, notified: true, notify: true });
    state = { dirty: firstFail.dirty, saveAt: firstFail.saveAt, notified: firstFail.notified };
    const secondFail = settleExploreCommit(false, 2600, state);
    expect(secondFail).toEqual({ dirty: true, saveAt: 4100, notified: true, notify: false });
    const success = settleExploreCommit(true, 5000, {
      dirty: secondFail.dirty,
      saveAt: secondFail.saveAt,
      notified: secondFail.notified,
    });
    expect(success).toEqual({ dirty: false, saveAt: 0, notified: false, notify: false });
  });

  it('写 run 失败时 FieldBag.saveCining 返回 false 且旧周目不被覆盖；保存槽入口拒绝旧快照', () => {
    const oldRun = serializeRunState(leveledRun(7, true));
    const store = makeStorage({ [RUN_STORAGE_KEY]: oldRun });
    store.fail.setKey = RUN_STORAGE_KEY;
    store.fail.setError = quotaError();
    vi.stubGlobal('localStorage', store.storage);
    const bag = new FieldBag(false);
    const state = bag.cining();
    expect(bag.saveCining({ ...state, westBridge: true })).toBe(false);
    expect(store.data.get(RUN_STORAGE_KEY)).toBe(oldRun);
    expect(bag.cining().westBridge).toBe(true); // fixture itself has westBridge true in oldRun
    const source = readFileSync('src/explore/explore-scene.ts', 'utf8');
    expect(source).toContain('if (!this.commitStateNow()) return { ok: false, slot, reason: \'io\' };');
    expect(source).toContain('const next = settleExploreCommit(ok, this.time.now, {');
  });
});
