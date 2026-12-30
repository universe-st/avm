import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CINING_KEY_FALLBACK_POINT,
  CINING_LIONS_INITIAL,
  CINING_LIONS_SOLUTION,
  ciningTileKey,
  newCiningSnapshot,
  newCiningState,
  parseCiningTileKey,
  readCiningSnapshot,
  readCiningState,
  sanitizeCiningSnapshot,
  setCiningExplored,
  withCiningChestOpened,
  writeCiningState,
} from '../src/app/cining-state';
import { applyCiningReturn } from '../src/scenes/cining-context';
import { FieldBag } from '../src/app/field-bag';
import { loadRunState, saveRunState, serializeRunState } from '../src/app/run-store';
import {
  CINING_LION_INITIAL as PUZZLE_INITIAL,
  CINING_LION_TARGET as PUZZLE_TARGET,
  areCiningLionsAligned,
  rotateCiningLion,
} from '../src/map/core/cining-puzzle';
import { normalizeRunState, starterRun, type RunStateV1 } from '../src/rpg/run-state';
import {
  CINING_FLOWER_PRESENT_MS,
  CINING_FLOWER_RESPAWN_MS,
} from '../src/map/core/cining-enemy-rules';

afterEach(() => vi.unstubAllGlobals());

function memoryLocal(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    keys: () => [...map.keys()],
    map,
  };
}

const roundTrip = (run: RunStateV1): RunStateV1 =>
  normalizeRunState(JSON.parse(serializeRunState(run)))!;

describe('慈宁宫周目状态（C5 契约）', () => {
  it('新周目默认值：门桥/钥匙/完成 false，四狮 [0,3,1,2]，数组为空', () => {
    const state = newCiningState();
    expect(state).toMatchObject({
      westDoor: false,
      eastDoor: false,
      westBridge: false,
      eastBridge: false,
      northOpen: false,
      completed: false,
      hasKey: false,
      keyDrop: null,
    });
    expect(state.lions).toEqual([0, 3, 1, 2]);
    expect(state.cleared).toEqual([]);
    expect(state.explored).toEqual([]);
    // 初始/正解与 C4 纯逻辑模块是同一份常量（别名，不是第二份数值）。
    expect(CINING_LIONS_INITIAL).toBe(PUZZLE_INITIAL);
    expect(CINING_LIONS_SOLUTION).toBe(PUZZLE_TARGET);
    expect(CINING_LIONS_INITIAL).toEqual([0, 3, 1, 2]);
    expect(CINING_LIONS_SOLUTION).toEqual([1, 2, 3, 0]);
    // 每次返回新对象：模块不缓存旧引用。
    expect(newCiningState()).not.toBe(state);
    expect(newCiningState().lions).not.toBe(state.lions);
  });

  it('持久化的四狮数组直接喂给 C4 的转动/正解判定（不另写规则）', () => {
    let run: RunStateV1 = starterRun();
    // 按设计核对表转动 1/3/2/2 次正好全通（转动走 C4 的 rotateCiningLion reducer）。
    for (const [index, presses] of [1, 3, 2, 2].entries()) {
      for (let n = 0; n < presses; n += 1) {
        const state = readCiningState(run);
        expect(rotateCiningLion(state, index).ok).toBe(true);
        run = writeCiningState(run, state);
      }
    }
    const solved = readCiningState(run);
    expect(areCiningLionsAligned(solved.lions)).toBe(true);
    expect(areCiningLionsAligned(newCiningState().lions)).toBe(false);
  });

  it('格键格式与 vision.tileKey 一致，非法键解析为 null', () => {
    expect(ciningTileKey(24, 43)).toBe('24,43');
    expect(parseCiningTileKey('24,43')).toEqual({ col: 24, row: 43 });
    expect(parseCiningTileKey('x,3')).toBeNull();
    expect(parseCiningTileKey('1,2,3')).toBeNull();
    const state = newCiningState();
    setCiningExplored(state, new Set(['1,2', '3,4', '1,2', 'bad']));
    expect(state.explored).toEqual(['1,2', '3,4']);
  });
});

describe('慈宁宫快照白名单（旧档/坏数据不让周目不可读）', () => {
  it('非对象/垃圾字段一律回落默认，绝不抛错', () => {
    for (const raw of [null, undefined, 3, 'x', [], true]) {
      expect(sanitizeCiningSnapshot(raw)).toEqual(newCiningSnapshot());
    }
    const dirty = sanitizeCiningSnapshot({
      westDoor: 'yes',
      eastDoor: 1,
      westBridge: true,
      lions: [9, -3, 1.9, 'north'],
      cleared: ['flower', 'flower', 'bad id'],
      keyDrop: { x: Number.NaN, y: 3 },
      explored: ['1,2', '1,2', 'x,3', '1,2,3'],
      chests: ['ch01.cining.01', 'ch01.cining.99', 'ch01.cining.01'],
      evil: { nested: true },
    });
    expect(dirty).toMatchObject({
      westDoor: false,
      eastDoor: false,
      // 半桥必须建在已开的门后：westDoor 坏值被拒 → westBridge 一并回落，不能凭脏数据跳门。
      westBridge: false,
      northOpen: false,
      keyDrop: null,
      cleared: ['flower'],
      explored: ['1,2'],
      chests: ['ch01.cining.01'],
    });
    expect(dirty.lions).toEqual([3, 0, 1, 2]);
  });

  it('探索格 4096 上限、已清 id 64 上限、越界 keyDrop 视为损坏', () => {
    const explored = Array.from({ length: 5000 }, (_, i) => `${i % 48},${Math.floor(i / 48)}`);
    const snapshot = sanitizeCiningSnapshot({ explored, keyDrop: { x: 9e9, y: -9e9 } });
    expect(snapshot.explored).toHaveLength(4096);
    // 越出慈宁宫世界界（48×96 × 72×96）不再夹到 ±1e6，而是判为无效（持钥者已清时会恢复东院点）。
    expect(snapshot.keyDrop).toBeNull();
    const inside = sanitizeCiningSnapshot({ keyDrop: { x: 3504, y: 4752 } });
    expect(inside.keyDrop).toEqual({ x: 3504, y: 4752 });
    const cleared = sanitizeCiningSnapshot({
      cleared: Array.from({ length: 80 }, (_, i) => `p${i}`),
    });
    expect(cleared.cleared).toHaveLength(64);
  });

  it('掌花太监重刷时钟：默认 -1（在场）；已清除但缺字段/非法 → 30 秒整；合法剩余值夹在 0..30000', () => {
    expect(newCiningState().flowerRespawnMs).toBe(CINING_FLOWER_PRESENT_MS);
    expect(newCiningSnapshot().flowerRespawnMs).toBe(CINING_FLOWER_PRESENT_MS);
    // 旧档没有这个字段：已清 flower → 从 30 秒起算，不至于读档后永远不回来。
    expect(sanitizeCiningSnapshot({ cleared: ['flower'] }).flowerRespawnMs).toBe(30_000);
    // 未清除（不管脏数据写了什么）→ 一律回到在场哨兵。
    expect(sanitizeCiningSnapshot({ flowerRespawnMs: 12_345 }).flowerRespawnMs).toBe(-1);
    expect(sanitizeCiningSnapshot({ cleared: ['key'], flowerRespawnMs: 4000 }).flowerRespawnMs).toBe(-1);
    // 已清除 + 合法剩余值：保留（暂停/存档不清零倒计时）。
    expect(sanitizeCiningSnapshot({ cleared: ['flower'], flowerRespawnMs: 15_000 }).flowerRespawnMs).toBe(15_000);
    expect(sanitizeCiningSnapshot({ cleared: ['flower'], flowerRespawnMs: 0 }).flowerRespawnMs).toBe(0);
    // 超上限夹回 30 秒；负数/NaN/非数字 → 视为缺失，给 30 秒整。
    expect(sanitizeCiningSnapshot({ cleared: ['flower'], flowerRespawnMs: 999_999 }).flowerRespawnMs).toBe(30_000);
    expect(sanitizeCiningSnapshot({ cleared: ['flower'], flowerRespawnMs: -1 }).flowerRespawnMs).toBe(30_000);
    expect(sanitizeCiningSnapshot({ cleared: ['flower'], flowerRespawnMs: Number.NaN }).flowerRespawnMs).toBe(30_000);
    expect(sanitizeCiningSnapshot({ cleared: ['flower'], flowerRespawnMs: 'soon' }).flowerRespawnMs).toBe(30_000);
  });

  it('重刷时钟随周目序列化往返：剩余值、到 0、回到在场哨兵都不丢', () => {
    for (const ms of [CINING_FLOWER_RESPAWN_MS, 18_750, 0, CINING_FLOWER_PRESENT_MS]) {
      const state = newCiningState();
      state.cleared = ms === CINING_FLOWER_PRESENT_MS ? [] : ['flower', 'key'];
      state.flowerRespawnMs = ms;
      const run = roundTrip(writeCiningState(starterRun(), state));
      expect(readCiningState(run).flowerRespawnMs).toBe(ms);
      expect(readCiningSnapshot(run).cleared).toEqual(state.cleared);
    }
  });
});

describe('周目桶往返（run-store）', () => {
  it('写回后经 serialize/normalize 保留门桥、四狮、已清、钥匙与探索', () => {
    const state = newCiningState();
    state.westDoor = true;
    state.westBridge = true;
    state.lions = [1, 2, 3, 0];
    state.cleared = ['cining.flower', 'cining.guard.key'];
    state.keyDrop = { x: 3010.25, y: 4417.5 };
    state.explored = ['24,43', '24,44'];
    state.completed = true;
    const run = roundTrip(writeCiningState(starterRun(), state));
    expect(readCiningState(run)).toEqual(state);
    // 快照本身没有丢失（包括小数坐标）。
    expect(readCiningSnapshot(run).keyDrop).toEqual({ x: 3010.25, y: 4417.5 });
  });

  it('开箱记录存 cining.chests，不占 run.flags；flags 满 64 项仍不丢', () => {
    const flags: Record<string, boolean> = {};
    for (let i = 0; i < 63; i += 1) flags[`f${i}`] = true;
    let run: RunStateV1 = { ...starterRun(), flags };
    for (let i = 1; i <= 20; i += 1) {
      run = withCiningChestOpened(run, `ch01.cining.${String(i).padStart(2, '0')}`);
    }
    expect(Object.keys(run.flags)).toHaveLength(63);
    const kept = roundTrip(run);
    expect(readCiningSnapshot(kept).chests).toHaveLength(20);
    expect(Object.keys(kept.flags)).toHaveLength(63);
    // 未知/重复 id 不写入。
    expect(withCiningChestOpened(kept, 'ch01.cining.99')).toBe(kept);
    expect(withCiningChestOpened(kept, 'ch01.cining.01')).toBe(kept);
  });

  it('旧档顶层 cining 字段被忽略：按没打过处理，角色进度照常可读', () => {
    const raw = JSON.parse(serializeRunState(starterRun())) as Record<string, unknown>;
    raw.cining = {
      ...newCiningSnapshot(),
      westDoor: true,
      westBridge: true,
      cleared: ['cining.flower'],
      chests: ['ch01.cining.01'],
    };
    delete raw.maps;
    raw.party = [
      {
        id: starterRun().party[0]!.id,
        level: 7,
        exp: 3,
        hp: 40,
        skillIds: [],
        skillLevels: {},
        heartNodes: [],
      },
    ];
    const restored = normalizeRunState(raw)!;
    expect(restored.party[0]!.level).toBe(7);
    expect(restored.maps).toEqual({});
    expect(readCiningState(restored)).toEqual(newCiningState());
  });

  it('maps.cining 读不懂时只丢本区进度，不影响等级/背包（字段级兜底）', () => {
    const run = starterRun();
    const raw = JSON.parse(serializeRunState(run)) as Record<string, unknown>;
    raw.maps = { cining: 'corrupt' };
    raw.inventory = { phone: 1, chip: 42 };
    const restored = normalizeRunState(raw)!;
    expect(restored.inventory.chip).toBe(42);
    expect(restored.maps).toEqual({});
    expect(readCiningState(restored)).toEqual(newCiningState());
    // 对象形状但字段脏：交给快照 sanitize 字段级兜底，仍不拖垮周目。
    const dirty = normalizeRunState({
      ...raw,
      maps: { cining: { westDoor: 'yes', eastDoor: 1, chests: 'bad' } },
    })!;
    expect(dirty.inventory.chip).toBe(42);
    expect(readCiningState(dirty)).toEqual(newCiningState());
  });
});

describe('战斗/背刺往返与铜钥（归约唯一真值是场景的 applyCiningReturn）', () => {
  it('胜利累加已清目标；正面战胜直接登记钥匙并清地面掉落', () => {
    const state = newCiningState();
    state.cleared = ['a'];
    state.keyDrop = { x: 100, y: 200 };
    const result = applyCiningReturn(state, {
      retry: 'explore',
      victory: true,
      cleared: ['a', 'b', 'b'],
      keyEarned: true,
    });
    expect(result).toEqual({ cleared: ['a', 'b'], keyEarned: true });
    expect(state.cleared).toEqual(['a', 'b']);
    expect(state.hasKey).toBe(true);
    expect(state.keyDrop).toBeNull();
    // 落盘往返后仍一致。
    const run = roundTrip(writeCiningState(starterRun(), state));
    expect(readCiningState(run)).toEqual(state);
  });

  it('战败不回执任何 cleared/keyEarned，已有名单、铜钥落点与机关全保留', () => {
    const state = newCiningState();
    state.cleared = ['a'];
    state.keyDrop = { x: 100, y: 200 };
    state.westDoor = true;
    const result = applyCiningReturn(state, {
      retry: 'explore',
      victory: false,
      cleared: ['b'],
      keyEarned: true,
    });
    expect(result).toEqual({ cleared: [], keyEarned: false });
    expect(state.cleared).toEqual(['a']);
    expect(state.hasKey).toBe(false);
    expect(state.keyDrop).toEqual({ x: 100, y: 200 });
    expect(state.westDoor).toBe(true);
  });

  it('背刺成功不回执 keyEarned：只把地面落点写进 state.keyDrop', () => {
    const state = newCiningState();
    state.cleared = ['cining.guard.key'];
    state.keyDrop = { x: 2880, y: 4224 };
    expect(state.hasKey).toBe(false);
    const run = writeCiningState(starterRun(), state);
    expect(readCiningState(run).keyDrop).toEqual({ x: 2880, y: 4224 });
    expect(readCiningState(run).hasKey).toBe(false);
  });

  it('退出/读档后未拾取的铜钥不丢（周目 + localStorage 往返）', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    const bag = new FieldBag(false);
    const state = bag.cining();
    state.cleared = ['cining.guard.key'];
    state.keyDrop = { x: 2880, y: 4224 };
    expect(bag.saveCining(state)).toBe(true);
    // 模拟退出重启：新实例从存储读。
    const again = new FieldBag(false);
    expect(again.cining().cleared).toEqual(['cining.guard.key']);
    expect(again.cining().keyDrop).toEqual({ x: 2880, y: 4224 });
    expect(again.cining().hasKey).toBe(false);
    // 读档接管同一份周目快照。
    const adopted = loadRunState();
    expect(readCiningState(adopted).keyDrop).toEqual({ x: 2880, y: 4224 });
    // 手动存档读回后仍可拾取：再次 saveCining 把 hasKey/keyDrop 改为已拾取。
    const picked = again.cining();
    picked.hasKey = true;
    picked.keyDrop = null;
    expect(again.saveCining(picked)).toBe(true);
    expect(new FieldBag(false).cining()).toMatchObject({ hasKey: true, keyDrop: null });
  });

  it('落点失效：越出世界界的 keyDrop 由 sanitize 丢弃；界内（可能压墙）的点原样保留给 C3 修复', () => {
    const state = newCiningState();
    state.keyDrop = { x: -5, y: 999999 };
    const run = roundTrip(writeCiningState(starterRun(), state));
    expect(readCiningState(run).keyDrop).toBeNull();
    expect(readCiningState(run).hasKey).toBe(false);
    // 界内的点原样保存：压墙/不可站的迁移由 C3 的 ciningKeyDropPoint 负责（C5 不写第二份落点规则）。
    const inBounds = newCiningState();
    inBounds.keyDrop = { x: 2880, y: 4224 };
    const kept = roundTrip(writeCiningState(starterRun(), inBounds));
    expect(readCiningState(kept).keyDrop).toEqual({ x: 2880, y: 4224 });
  });
});

describe('sanitize 异常恢复（坏档不跳门 / 钥匙永远可再获取）', () => {
  it('清除持钥者后 hasKey=false 且 keyDrop 丢失/非法 → 恢复到东院固定可达点（C1 keyFallback 格中心）', () => {
    for (const rawDrop of [undefined, null, 'x', { x: 'a', y: 2 }, { x: Number.NaN, y: 1 }, { x: 9e9, y: 0 }, { x: 10 }, []]) {
      const snapshot = sanitizeCiningSnapshot({ cleared: ['flower', 'key'], hasKey: false, keyDrop: rawDrop });
      expect(snapshot.keyDrop).toEqual({ x: 3504, y: 4752 });
      expect(snapshot.cleared).toEqual(['flower', 'key']);
      expect(snapshot.hasKey).toBe(false);
    }
    // 与 C3 的 options.keyFallback（scene 传 tileCenter(CINING_POINTS.keyFallback)）同一点。
    expect(CINING_KEY_FALLBACK_POINT).toEqual({ x: 3504, y: 4752 });
  });

  it('持钥者已清除但 keyDrop 是一个界内合法点 → 保留该点（不覆盖玩家掉落的真实位置）', () => {
    const snapshot = sanitizeCiningSnapshot({ cleared: ['key'], hasKey: false, keyDrop: { x: 3100.5, y: 4800 } });
    expect(snapshot.keyDrop).toEqual({ x: 3100.5, y: 4800 });
  });

  it('持钥者未清除且 hasKey=false、keyDrop 丢失 → 不凭空补钥匙（钥匙还在持钥者身上）', () => {
    for (const cleared of [[], ['flower'], ['guard.east']]) {
      const snapshot = sanitizeCiningSnapshot({ cleared, hasKey: false, keyDrop: null });
      expect(snapshot.keyDrop).toBeNull();
    }
  });

  it('hasKey=true 时地面铜钥一律清空（不残留一枚可重复拾取的掉落）', () => {
    const snapshot = sanitizeCiningSnapshot({ cleared: ['key'], hasKey: true, keyDrop: { x: 3504, y: 4752 } });
    expect(snapshot.keyDrop).toBeNull();
    expect(snapshot.hasKey).toBe(true);
  });

  it('入口坏值不跳门：铃门须有钥匙、半桥须各自的门外开、northOpen 恒等于两桥与', () => {
    // 铃门/东桥在 hasKey=false 时不算数，哪怕存档写 true。
    const noKey = sanitizeCiningSnapshot({ westDoor: true, eastDoor: true, eastBridge: true, northOpen: true });
    expect(noKey).toMatchObject({
      westDoor: true,
      eastDoor: false,
      westBridge: false,
      eastBridge: false,
      northOpen: false,
    });
    // 西桥没有西花门（westDoor=false）也不算数。
    const noWestDoor = sanitizeCiningSnapshot({ westDoor: false, westBridge: true, northOpen: true });
    expect(noWestDoor).toMatchObject({ westDoor: false, westBridge: false, northOpen: false });
    // 双桥有门有钥 → northOpen 自动按两桥与归约（与 C4 syncCiningDoubleBolts 同口径）。
    const both = sanitizeCiningSnapshot({
      westDoor: true,
      eastDoor: true,
      hasKey: true,
      westBridge: true,
      eastBridge: true,
      northOpen: false,
    });
    expect(both).toMatchObject({
      westDoor: true,
      eastDoor: true,
      hasKey: true,
      westBridge: true,
      eastBridge: true,
      northOpen: true,
    });
    // 只有一侧桥 → northOpen 必须为 false（写 true 的坏档被归约掉）。
    const oneSide = sanitizeCiningSnapshot({ westDoor: true, hasKey: false, westBridge: true, northOpen: true });
    expect(oneSide).toMatchObject({ westBridge: true, eastBridge: false, northOpen: false });
  });

  it('坏档恢复后的状态直接喂给 C1 ciningRoom：门/桥/双闩均未跳过', async () => {
    const { ciningRoom } = await import('../src/map/rooms/ch01-cining');
    const { isWalkableTile } = await import('../src/map/core/room');
    const roomBefore = ciningRoom(sanitizeCiningSnapshot({}));
    // 伪造 northOpen/eastDoor/eastBridge 的坏档：按初始档算，所有门格不可走。
    const forged = sanitizeCiningSnapshot({
      westDoor: false, eastDoor: true, eastBridge: true, northOpen: true, hasKey: false,
    });
    const roomAfter = ciningRoom(forged);
    const tileAt = (room: typeof roomBefore, c: number, r: number) => ({
      ch: room.ascii[r]?.[c], walk: isWalkableTile(room, c, r),
    });
    // C1 的东门格 (36,47) 在坏档里仍然不可走（hasKey=false 的 eastDoor 不算数）。
    expect(tileAt(roomAfter, 36, 47)).toEqual(tileAt(roomBefore, 36, 47));
    expect(tileAt(roomAfter, 36, 47).walk).toBe(false);
    // 东半桥 (29,43) 也没有升起。
    expect(tileAt(roomAfter, 29, 43).walk).toBe(false);
    // 双闩门 (24,37) 仍关闭。
    expect(tileAt(roomAfter, 24, 37).walk).toBe(false);
  });
});

describe('预览与正式写盘隔离', () => {
  it('预览 FieldBag 只改内存：不写 localStorage，且状态在本次场景内延续', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    const real = new FieldBag(false);
    real.saveCining({ ...newCiningState(), westDoor: true });
    const before = storage.getItem('avm.run.v1');

    const preview = new FieldBag(true, 99);
    const state = preview.cining();
    state.westDoor = true;
    expect(preview.saveCining(state)).toBe(true);
    expect(preview.cining().westDoor).toBe(true);
    expect(preview.cining().eastDoor).toBe(false); // 预览从样本起步，不读正式周目
    expect(storage.getItem('avm.run.v1')).toBe(before);
  });

  it('正式写入失败返回 false 且内存状态不前进（下次可重试）', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    const bag = new FieldBag(false);
    const setItem = vi.spyOn(storage, 'setItem').mockImplementationOnce(() => {
      throw Error('quota');
    });
    expect(bag.saveCining({ ...newCiningState(), westDoor: true })).toBe(false);
    expect(bag.cining().westDoor).toBe(false);
    setItem.mockRestore();
    expect(bag.saveCining({ ...newCiningState(), westDoor: true })).toBe(true);
    expect(bag.cining().westDoor).toBe(true);
    expect(saveRunState(loadRunState())).toBe(true);
  });
});

describe('战斗往返 carry（整份周目快照随战斗原样带回）', () => {
  it('makeCiningCarry 产出白名单快照；新 FieldBag 用 adoptCiningCarry 整体恢复（含已开箱/机关/钥匙）', async () => {
    const {
      makeCiningCarry,
      readCiningCarry,
    } = await import('../src/app/cining-state');
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    let run: RunStateV1 = { ...starterRun(), chestSeed: 321 };
    run = withCiningChestOpened(run, 'ch01.cining.05');
    const state = readCiningState(run);
    state.westDoor = true;
    state.westBridge = true;
    state.lions = [1, 2, 3, 0];
    state.cleared = ['cining.flower'];
    state.keyDrop = { x: 2880, y: 4224 };
    state.explored = ['24,43', '25,43'];
    run = writeCiningState(run, state);
    const carry = makeCiningCarry(run);
    expect(readCiningCarry(JSON.parse(JSON.stringify(carry)))).toEqual(readCiningSnapshot(run));

    // 模拟战斗场景：清空正式周目后再返场（就像进战时没来得及落盘/换了实例）。
    saveRunState(starterRun());
    expect(new FieldBag(false).cining().westDoor).toBe(false);
    const restored = new FieldBag(false).adoptCiningCarry(carry);
    expect(restored).toEqual(state);
    // 周目里的已开箱集合也随之恢复，关上的门不会重新关上。
    expect(new FieldBag(false).ciningChests()).toEqual(new Set(['ch01.cining.05']));
    expect(new FieldBag(false).cining().westDoor).toBe(true);
    expect(new FieldBag(false).cining().keyDrop).toEqual({ x: 2880, y: 4224 });

    // 垃圾 carry 返回 null，不动周目。
    expect(new FieldBag(false).adoptCiningCarry('bad')).toBeNull();
    expect(new FieldBag(false).adoptCiningCarry({ maps: { cining: 'bad' } })).toBeNull();
    // 旧 `{ cining }` carry 形状不再兼容。
    expect(
      new FieldBag(false).adoptCiningCarry({ cining: { ...newCiningSnapshot(), westDoor: false } }),
    ).toBeNull();
    expect(new FieldBag(false).cining().westDoor).toBe(true);
  });

  it('预览 carry 只写内存样本，不写 localStorage；正式周目保持原样', async () => {
    const { makeCiningCarry } = await import('../src/app/cining-state');
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    const preview = new FieldBag(true, 7);
    const state = preview.cining();
    state.westDoor = true;
    state.lions = [1, 2, 3, 0];
    preview.saveCining(state);
    const carry = makeCiningCarry(preview.read());
    const before = storage.map.size;

    // 返场后的新预览实例（内存样本是新的）：用 carry 恢复。
    const next = new FieldBag(true, 7);
    expect(next.cining().westDoor).toBe(false);
    const restored = next.adoptCiningCarry(carry);
    expect(restored?.westDoor).toBe(true);
    expect(restored?.lions).toEqual([1, 2, 3, 0]);
    expect(next.cining().westDoor).toBe(true);
    expect(storage.map.size).toBe(before);
  });
});
