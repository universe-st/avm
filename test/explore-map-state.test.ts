import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createMapStateAccessors,
  makeMapCarry,
  parseTileKey,
  readMapCarry,
  readMapSnapshot,
  sanitizeBool,
  sanitizeExploredTiles,
  sanitizeIds,
  sanitizeRespawnClock,
  tileKey,
  writeMapSnapshot,
} from '../src/explore/state';
import {
  newCiningSnapshot,
  newCiningState,
  readCiningState,
  writeCiningState,
} from '../src/app/cining-state';
import {
  newKunningState,
  readKunningState,
  writeKunningState,
} from '../src/app/kunning-state';
import { FieldBag } from '../src/app/field-bag';
import { loadRunState, resetRunState, serializeRunState } from '../src/app/run-store';
import { normalizeRunState, starterRun, type RunStateV1 } from '../src/rpg/run-state';

afterEach(() => vi.unstubAllGlobals());

function memoryLocal() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    map,
  };
}

describe('通用格键与布尔规整', () => {
  it('tileKey 取整格坐标，parseTileKey 解析整数格键、非法返回 null', () => {
    expect(tileKey(24, 43)).toBe('24,43');
    expect(tileKey(3.9, -0.2)).toBe('3,-1');
    expect(parseTileKey('24,43')).toEqual({ col: 24, row: 43 });
    expect(parseTileKey('-1,-2')).toEqual({ col: -1, row: -2 });
    for (const bad of [
      '',
      'x,3',
      '1,2,3',
      '1.5,2',
      ' 1,2',
      '1,2 ',
      '1,',
      ',2',
      '1;2',
      '12345678901234567,1',
    ]) {
      expect(parseTileKey(bad), bad).toBeNull();
    }
  });

  it('sanitizeBool 只认字面 true', () => {
    expect(sanitizeBool(true)).toBe(true);
    for (const value of [false, 1, 'true', {}, [], null, undefined]) {
      expect(sanitizeBool(value)).toBe(false);
    }
  });
});

describe('通用白名单规整（sanitizeIds / sanitizeExploredTiles / sanitizeRespawnClock）', () => {
  it('sanitizeIds：非数组空；过滤类型/空串/超长/正则不合；去重；到 limit 即停', () => {
    expect(sanitizeIds('nope', { limit: 2, pattern: /^[a-z]+$/ })).toEqual([]);
    expect(
      sanitizeIds(['a', 'b', 'a', 'A', 'toolong', '', 3, null, 'c'], {
        limit: 2,
        maxLength: 3,
        pattern: /^[a-z]+$/,
      }),
    ).toEqual(['a', 'b']);
    expect(
      sanitizeIds(['abcd', 'abc'], { limit: 5, maxLength: 3, pattern: /^[a-z]+$/ }),
    ).toEqual(['abc']);
    expect(
      sanitizeIds(['x1', 'x2', 'x3', 'x1'], { limit: 2, pattern: /^x\d$/ }),
    ).toEqual(['x1', 'x2']);
    // 带 g 标志的正则也要稳定（逐项 test 前归零 lastIndex）。
    const globalPattern = /^ok$/g;
    expect(
      sanitizeIds(['ok', 'no', 'ok'], { limit: 5, pattern: globalPattern }),
    ).toEqual(['ok']);
  });

  it('sanitizeExploredTiles：只留整数格键、去重、上限（默认 4096）', () => {
    expect(sanitizeExploredTiles(null)).toEqual([]);
    expect(
      sanitizeExploredTiles([
        '1,2',
        '-1,-2',
        '1,2',
        'x,3',
        '1,2,3',
        '1.5,2',
        '',
        ' 1,2',
        3,
        null,
      ]),
    ).toEqual(['1,2', '-1,-2']);
    expect(sanitizeExploredTiles(['1,2', '3,4', '5,6'], { limit: 2 })).toEqual(['1,2', '3,4']);
    expect(
      sanitizeExploredTiles(['11111111111111111,1', '1,2'], { maxLength: 16 }),
    ).toEqual(['1,2']);
    const big = Array.from({ length: 5000 }, (_, i) => `${i % 48},${Math.floor(i / 48)}`);
    expect(sanitizeExploredTiles(big)).toHaveLength(4096);
  });

  it('sanitizeRespawnClock：只留 cleared 内 id；非负有限数夹到 0..maxMs；缺失/非法按 maxMs 起算', () => {
    expect(sanitizeRespawnClock({ a: 5000 }, [], 30_000)).toEqual({});
    expect(
      sanitizeRespawnClock(
        {
          a: 5000,
          b: 'x',
          stale: 1,
          c: 0,
          d: 999_999,
          e: -5,
          f: 12.9,
          g: Number.NaN,
          h: Number.POSITIVE_INFINITY,
        },
        ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'],
        30_000,
      ),
    ).toEqual({
      a: 5000,
      b: 30_000,
      c: 0,
      d: 30_000,
      e: 30_000,
      f: 12,
      g: 30_000,
      h: 30_000,
    });
    expect(sanitizeRespawnClock('bad', ['a'], 1000)).toEqual({ a: 1000 });
    expect(sanitizeRespawnClock(null, ['a'], 1000)).toEqual({ a: 1000 });
    // 只保留 cleared 里前 64 个（与旧 kunning sanitizeRespawnMs 同口径）。
    const many = Array.from({ length: 80 }, (_, i) => `p${i}`);
    const clock = sanitizeRespawnClock({}, many, 30_000);
    expect(Object.keys(clock)).toHaveLength(64);
    expect(clock.p64).toBeUndefined();
  });
});

describe('RunState.maps 通用读写与 MapCarry', () => {
  it('readMapSnapshot 未知/缺失 mapId 返回 undefined', () => {
    expect(readMapSnapshot(starterRun(), 'unknown')).toBeUndefined();
    const noMaps = { ...starterRun(), maps: undefined } as RunStateV1;
    expect(readMapSnapshot(noMaps, 'cining')).toBeUndefined();
  });

  it('writeMapSnapshot 不可变：返回新 run 与新 maps，原对象/其他 mapId 不受影响', () => {
    const base = starterRun();
    const snapshotA = { cleared: ['a'] };
    const withA = writeMapSnapshot(base, 'alpha', snapshotA);
    expect(withA).not.toBe(base);
    expect(base.maps).toEqual({});
    expect(withA.maps).toEqual({ alpha: snapshotA });
    expect(withA.maps).not.toBe(base.maps);
    expect(readMapSnapshot(withA, 'alpha')).toBe(snapshotA);

    const snapshotB = { cleared: ['b'] };
    const withB = writeMapSnapshot(withA, 'beta', snapshotB);
    expect(withB).not.toBe(withA);
    expect(withB.maps).not.toBe(withA.maps);
    expect(withA.maps).toEqual({ alpha: snapshotA });
    expect(withB.maps).toEqual({ alpha: snapshotA, beta: snapshotB });

    const replaced = writeMapSnapshot(withA, 'alpha', snapshotB);
    expect(readMapSnapshot(replaced, 'alpha')).toBe(snapshotB);
    expect(readMapSnapshot(withA, 'alpha')).toBe(snapshotA);
    expect(base.maps).toEqual({});

    // 缺 maps 的 run 也能写。
    const noMaps = { ...base, maps: undefined } as RunStateV1;
    expect(writeMapSnapshot(noMaps, 'alpha', snapshotA).maps).toEqual({ alpha: snapshotA });
  });

  it('makeMapCarry / readMapCarry 往返；缺 mapId 或坏形状返回 null', () => {
    const run = writeMapSnapshot(starterRun(), 'alpha', {
      cleared: ['a'],
      chests: ['c1'],
    });
    const carry = makeMapCarry(run, 'alpha');
    expect(carry).toEqual({ maps: { alpha: { cleared: ['a'], chests: ['c1'] } } });
    expect(carry.maps).not.toBe(run.maps);
    expect(readMapCarry(carry, 'alpha')).toEqual({ cleared: ['a'], chests: ['c1'] });
    expect(readMapCarry(carry, 'beta')).toBeNull();

    for (const bad of [
      null,
      undefined,
      'x',
      3,
      [],
      {},
      { maps: null },
      { maps: [] },
      { maps: 'x' },
      { maps: { alpha: null } },
      { maps: { alpha: [] } },
      { maps: { alpha: 'x' } },
      { maps: { alpha: 3 } },
      // 旧顶层 carry 形状不再兼容。
      { alpha: { cleared: ['a'] } },
    ]) {
      expect(readMapCarry(bad, 'alpha')).toBeNull();
    }
    // 其他键坏不影响目标 mapId；目标值必须是 plain object。
    expect(
      readMapCarry({ maps: { alpha: { cleared: ['a'] }, beta: [] } }, 'alpha'),
    ).toEqual({ cleared: ['a'] });
  });
});

describe('createMapStateAccessors 通用 accessor 工厂', () => {
  interface FakeState {
    readonly seen: boolean;
    readonly explored: string[];
  }
  interface FakeSnapshot extends FakeState {
    readonly chests: string[];
  }

  const fresh = (): FakeSnapshot => ({ seen: false, explored: [], chests: [] });
  const sanitize = (raw: unknown): FakeSnapshot => {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return fresh();
    const value = raw as Record<string, unknown>;
    return {
      seen: sanitizeBool(value.seen),
      explored: sanitizeExploredTiles(value.explored),
      chests: sanitizeIds(value.chests, { limit: 4, pattern: /^chest\.\d+$/ }),
    };
  };

  const accessors = createMapStateAccessors<FakeSnapshot, FakeState>({
    mapId: 'demo',
    fresh,
    sanitize,
    toSnapshot: (state, chests) =>
      sanitize({ seen: state.seen, explored: state.explored, chests }),
    chestsOf: (snapshot) => snapshot.chests,
    withChests: (snapshot, chests) => ({ ...snapshot, chests: [...chests] }),
    chestIdPattern: /^chest\.\d+$/,
  });

  it('read 缺快照给 fresh 新对象，脏快照走 sanitize', () => {
    const base = starterRun();
    const first = accessors.read(base);
    expect(first).toEqual({ seen: false, explored: [], chests: [] });
    expect(first).not.toBe(accessors.read(base));
    const corrupt = writeMapSnapshot(base, 'demo', {
      seen: 'yes',
      explored: ['bad', '1,2'],
      chests: ['bad'],
    });
    expect(accessors.read(corrupt)).toEqual({ seen: false, explored: ['1,2'], chests: [] });
  });

  it('write 不可变写回 maps.demo 且保留其他 mapId 与已开箱记录', () => {
    const base = writeMapSnapshot(starterRun(), 'other', { keep: true });
    const written = accessors.write(base, { seen: true, explored: ['1,2', 'bad'] });
    expect(written).not.toBe(base);
    expect(readMapSnapshot(written, 'other')).toEqual({ keep: true });
    expect(readMapSnapshot(written, 'demo')).toEqual({
      seen: true,
      explored: ['1,2'],
      chests: [],
    });

    const opened = accessors.withChestOpened(written, 'chest.1');
    expect(opened).not.toBe(written);
    expect(accessors.chestOpened(opened, 'chest.1')).toBe(true);
    expect(accessors.chestOpened(opened, 'chest.2')).toBe(false);
    expect([...accessors.openedChests(opened)]).toEqual(['chest.1']);

    const rewrote = accessors.write(opened, { seen: false, explored: ['3,4'] });
    expect(readMapSnapshot(rewrote, 'demo')).toEqual({
      seen: false,
      explored: ['3,4'],
      chests: ['chest.1'],
    });
  });

  it('withChestOpened 非法 id / 重复开箱返回原 run 引用', () => {
    const opened = accessors.withChestOpened(starterRun(), 'chest.1');
    expect(accessors.withChestOpened(opened, 'chest.1')).toBe(opened);
    expect(accessors.withChestOpened(opened, 'bad')).toBe(opened);
    expect(accessors.withChestOpened(opened, '')).toBe(opened);
    expect(accessors.chestOpened(opened, 'bad')).toBe(false);
  });

  it('makeCarry 产出白名单快照且是深拷贝；readCarry 往返并拒绝坏形状', () => {
    const opened = accessors.withChestOpened(starterRun(), 'chest.1');
    const state = accessors.read(opened);
    const written = accessors.write(opened, { ...state, seen: true });
    const carry = accessors.makeCarry(written);
    expect(carry).toEqual({ maps: { demo: readMapSnapshot(written, 'demo') } });
    const carried = accessors.readCarry(carry);
    expect(carried).toEqual(readMapSnapshot(written, 'demo'));
    // carry 与周目快照是不同对象/数组。
    (carry.maps.demo as { explored: string[] }).explored.push('9,9');
    expect(accessors.read(written).explored).toEqual([]);
    expect(accessors.readCarry({ maps: { demo: 'bad' } })).toBeNull();
    expect(accessors.readCarry({ maps: { demo: [] } })).toBeNull();
    expect(accessors.readCarry({ demo: { seen: true } })).toBeNull();
    expect(accessors.readCarry(null)).toBeNull();
  });
});

describe('RunStateV1.maps 与旧 cining/kunning 字段', () => {
  it('starterRun 自带空 maps 桶，旧顶层 cining / kunning 字段已移除', () => {
    const run = starterRun();
    expect(run.maps).toEqual({});
    expect(Object.prototype.hasOwnProperty.call(run, 'cining')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(run, 'kunning')).toBe(false);
    const serialized = JSON.parse(serializeRunState(run)) as Record<string, unknown>;
    expect(serialized.maps).toEqual({});
    expect(serialized.cining).toBeUndefined();
    expect(serialized.kunning).toBeUndefined();
  });

  it('normalizeRunState 丢弃旧顶层 cining / kunning 字段（不迁移，读出新默认值）', () => {
    const raw = {
      ...starterRun(),
      maps: undefined,
      cining: { westDoor: true, westBridge: true, hasKey: true, chests: ['ch01.cining.01'] },
      kunning: { completed: true, bossDefeated: true, jiangfeiForm: true },
    };
    const normalized = normalizeRunState(raw)!;
    expect(normalized).not.toBeNull();
    expect(normalized.maps).toEqual({});
    expect(Object.prototype.hasOwnProperty.call(normalized, 'cining')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(normalized, 'kunning')).toBe(false);
    expect(readCiningState(normalized)).toEqual(newCiningState());
    expect(readKunningState(normalized)).toEqual(newKunningState());
  });

  it('normalizeRunState 保留 maps 的 plain object 快照，丢弃非 plain object 条目', () => {
    const cining = {
      ...newCiningSnapshot(),
      westDoor: true,
      westBridge: true,
      explored: ['24,43'],
    };
    const raw = {
      ...starterRun(),
      maps: {
        cining,
        kunning: { edictClue: true, explored: ['1,2'] },
        futureMap: { any: 'shape', nested: { ok: true }, list: [1, 2] },
        badNumber: 3,
        badNull: null,
        badArray: [],
        badString: 'x',
      },
    };
    const normalized = normalizeRunState(raw)!;
    expect(normalized.maps).toEqual({
      cining,
      kunning: { edictClue: true, explored: ['1,2'] },
      futureMap: { any: 'shape', nested: { ok: true }, list: [1, 2] },
    });
    expect(readCiningState(normalized)).toMatchObject({
      westDoor: true,
      westBridge: true,
      explored: ['24,43'],
    });
    expect(readKunningState(normalized)).toMatchObject({
      edictClue: true,
      explored: ['1,2'],
    });
  });

  it('serializeRunState → normalizeRunState 往返保留 maps 新结构，不写旧 cining/kunning', () => {
    let run = starterRun();
    const ciningState = newCiningState();
    ciningState.westDoor = true;
    ciningState.explored = ['24,43'];
    run = writeCiningState(run, ciningState);
    const kunningState = newKunningState();
    kunningState.edictClue = true;
    run = writeKunningState(run, kunningState);

    const serialized = JSON.parse(serializeRunState(run)) as Record<string, unknown>;
    expect(serialized.cining).toBeUndefined();
    expect(serialized.kunning).toBeUndefined();
    expect(serialized.maps).toMatchObject({
      cining: { westDoor: true, explored: ['24,43'] },
      kunning: { edictClue: true },
    });
    const roundTripped = normalizeRunState(serialized)!;
    expect(readCiningState(roundTripped)).toEqual(readCiningState(run));
    expect(readKunningState(roundTripped)).toEqual(readKunningState(run));
  });
});

describe('FieldBag 通用地图快照入口', () => {
  it('mapSnapshot / saveMapSnapshot 正式写入 run.maps；预览只写内存样本不落盘', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    resetRunState();
    const bag = new FieldBag(false);
    expect(bag.mapSnapshot('demo')).toBeUndefined();
    expect(bag.saveMapSnapshot('demo', { seen: true, explored: ['1,2'] })).toBe(true);
    expect(bag.mapSnapshot('demo')).toEqual({ seen: true, explored: ['1,2'] });
    expect(loadRunState().maps?.demo).toEqual({ seen: true, explored: ['1,2'] });
    // 写另一张图不覆盖旧图。
    expect(bag.saveMapSnapshot('other', { ok: true })).toBe(true);
    expect(bag.mapSnapshot('demo')).toEqual({ seen: true, explored: ['1,2'] });
    expect(bag.mapSnapshot('other')).toEqual({ ok: true });

    const previewStorage = memoryLocal();
    vi.stubGlobal('localStorage', previewStorage);
    const preview = new FieldBag(true, 5);
    expect(preview.mapSnapshot('demo')).toBeUndefined();
    expect(preview.saveMapSnapshot('demo', { seen: true })).toBe(true);
    expect(preview.mapSnapshot('demo')).toEqual({ seen: true });
    expect(previewStorage.map.size).toBe(0);
  });

  it('saveMapSnapshot 写盘失败返回 false 且不改周目', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    resetRunState();
    const bag = new FieldBag(false);
    const setItem = vi
      .spyOn(storage, 'setItem')
      .mockImplementationOnce(() => {
        throw Error('quota');
      });
    expect(bag.saveMapSnapshot('demo', { seen: true })).toBe(false);
    setItem.mockRestore();
    expect(bag.mapSnapshot('demo')).toBeUndefined();
  });
});
