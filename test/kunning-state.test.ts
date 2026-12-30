import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  KUNNING_CHEST_ID_PATTERN,
  KUNNING_LIONS_INITIAL,
  KUNNING_LIONS_SOLUTION,
  KUNNING_RESPAWN_MS,
  clearKunningPatrol,
  kunningChestOpened,
  kunningRoomState,
  kunningTileKey,
  makeKunningCarry,
  newKunningSnapshot,
  newKunningState,
  openedKunningChests,
  parseKunningTileKey,
  readKunningCarry,
  readKunningSnapshot,
  readKunningState,
  sanitizeKunningSnapshot,
  setKunningExplored,
  tickKunningRespawns,
  withKunningChestOpened,
  writeKunningState,
} from '../src/app/kunning-state';
import { FieldBag } from '../src/app/field-bag';
import { loadRunState, resetRunState, serializeRunState } from '../src/app/run-store';
import {
  CHECKPOINTS,
  CHECKPOINT_LABELS,
  continueDestination,
  parseProgress,
  serializeProgress,
} from '../src/app/progress';
import { openKunningChest, type KunningChestDef } from '../src/rpg/kunning-chests';
import {
  areKunningLionsAligned,
  KUNNING_LION_INITIAL as PUZZLE_INITIAL,
  KUNNING_LION_TARGET as PUZZLE_TARGET,
  rotateKunningLion,
} from '../src/map/core/kunning-puzzle';
import {
  isNewItem,
  itemCount,
  normalizeRunState,
  starterRun,
  type RunStateV1,
} from '../src/rpg/run-state';

afterEach(() => vi.unstubAllGlobals());

/** 与 `KUNNING_CHESTS` 同构的 22 箱（坐标/碎屑最终以地图数据为准）。 */
const CHESTS: readonly KunningChestDef[] = Array.from({ length: 22 }, (_, index) => ({
  id: `ch01.kunning.${String(index + 1).padStart(2, '0')}`,
  at: [6 + (index % 10), 20 + Math.floor(index / 10)] as const,
  chips: index % 3 === 0 ? 3 : index % 2 === 0 ? 2 : 1,
}));

const first = CHESTS[0]!.id;

function open(run: RunStateV1, id: string): RunStateV1 {
  const result = openKunningChest(run, id, CHESTS);
  if (!result.ok) throw Error(result.message);
  return result.run;
}

function memoryLocal(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const setItem = vi.fn((key: string, value: string) => {
    map.set(key, value);
  });
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem,
    removeItem: (key: string) => {
      map.delete(key);
    },
    map,
  };
}

describe('坤宁宫周目状态 · 新周目默认值', () => {
  it('布尔全 false、四狮初始 [1,2,0,3,2,0]、集合与时钟为空', () => {
    const state = newKunningState();
    expect(state).toEqual({
      openingSeen: false,
      eavesdropSeen: false,
      edictClue: false,
      draftsRead: [],
      lionIntroSeen: false,
      barrierSeen: false,
      lions: [...PUZZLE_INITIAL],
      breakoutSeen: false,
      gateInterrogated: false,
      bossDefeated: false,
      jiangfeiForm: false,
      completed: false,
      hasWitnessedTransformation: false,
      cleared: [],
      respawnMs: {},
      explored: [],
    });
    expect(newKunningSnapshot()).toEqual({ ...state, chests: [] });
    expect(KUNNING_RESPAWN_MS).toBe(30_000);
    expect(state.lions).not.toBe(KUNNING_LIONS_INITIAL);
    expect(state.cleared).not.toBe(newKunningState().cleared);
    expect(newKunningState()).not.toBe(state);
    expect(KUNNING_LIONS_INITIAL).toBe(PUZZLE_INITIAL);
    expect(KUNNING_LIONS_SOLUTION).toBe(PUZZLE_TARGET);
    expect(KUNNING_LIONS_SOLUTION).toEqual([0, 1, 2, 3]);
  });

  it('宝箱 id 白名单 01..22', () => {
    for (let i = 1; i <= 22; i += 1) {
      expect(KUNNING_CHEST_ID_PATTERN.test(`ch01.kunning.${String(i).padStart(2, '0')}`)).toBe(true);
    }
    for (const bad of [
      'ch01.kunning.00',
      'ch01.kunning.23',
      'ch01.kunning.1',
      'ch01.kunning.001',
      'ch01.cining.01',
      'ch01.kunning.01 ',
      'evil',
    ]) {
      expect(KUNNING_CHEST_ID_PATTERN.test(bad)).toBe(false);
    }
  });

  it('新周目 starterRun 自带 kunning 快照，序列化时写入', () => {
    const run = starterRun();
    expect(run.kunning).toEqual(newKunningSnapshot());
    const parsed = JSON.parse(serializeRunState(run)) as { kunning?: unknown };
    expect(parsed.kunning).toEqual(newKunningSnapshot());
  });

  it('持久化的四狮数组直接喂给纯逻辑转动（不另写规则），按 PRESSES 次全解', () => {
    let run: RunStateV1 = starterRun();
    for (const [index, presses] of [3, 2, 2, 1].entries()) {
      for (let n = 0; n < presses; n += 1) {
        const state = readKunningState(run);
        state.edictClue = true;
        expect(rotateKunningLion(state, index).ok).toBe(true);
        run = writeKunningState(run, state);
      }
    }
    const solved = readKunningState(run);
    expect(solved.lions).toEqual([...PUZZLE_TARGET]);
    expect(areKunningLionsAligned(solved.lions)).toBe(true);
    expect(solved.edictClue).toBe(true);
    expect(kunningRoomState(solved)).toEqual({ innerOpen: true, yangxinOpen: false });
    expect(solved.cleared).toEqual([]);
  });
});

describe('坤宁宫快照白名单（旧档/坏数据不让周目不可读）', () => {
  it('非对象/垃圾字段一律回落默认，绝不抛错', () => {
    for (const raw of [null, undefined, 3, 'x', [], true]) {
      expect(sanitizeKunningSnapshot(raw)).toEqual(newKunningSnapshot());
    }
    const dirty = sanitizeKunningSnapshot({
      openingSeen: 'yes',
      eavesdropSeen: 1,
      edictClue: true,
      draftsRead: ['draft.2', 'draft.9', 'draft.2', 'draft.1', 7],
      lionIntroSeen: true,
      barrierSeen: 1,
      lions: [9, -3, 1.9, 'north'],
      breakoutSeen: true,
      gateInterrogated: 1,
      bossDefeated: 1,
      jiangfeiForm: true,
      completed: 'yes',
      hasWitnessedTransformation: 1,
      cleared: ['south.0', 'south.0', 'bad id', 'west.alley', 'x'.repeat(41)],
      respawnMs: {
        'south.0': 12_345.9,
        'west.alley': 999_999,
        unknown: 4000,
        'bad id': 1,
      },
      explored: ['1,2', '1,2', 'x,3', '1,2,3', '-1,4', '', 42],
      chests: ['ch01.kunning.01', 'ch01.kunning.99', 'ch01.kunning.01', 'ch01.kunning.22'],
      evil: { nested: true },
    });
    expect(dirty).toEqual({
      openingSeen: false,
      eavesdropSeen: false,
      edictClue: true,
      draftsRead: ['draft.1', 'draft.2'],
      lionIntroSeen: true,
      barrierSeen: false,
      lions: [...PUZZLE_TARGET],
      breakoutSeen: true,
      gateInterrogated: false,
      bossDefeated: true,
      jiangfeiForm: true,
      completed: false,
      hasWitnessedTransformation: false,
      cleared: ['south.0', 'west.alley'],
      respawnMs: { 'south.0': 12_345, 'west.alley': 30_000 },
      explored: ['1,2', '-1,4'],
      chests: ['ch01.kunning.01', 'ch01.kunning.22'],
    });
    // 未知字段不会泄进快照。
    expect(Object.keys(dirty)).not.toContain('evil');
  });

  it('布尔字段只认 === true；draftsRead 仅 draft.1..3 且固定顺序', () => {
    expect(
      sanitizeKunningSnapshot({
        openingSeen: true,
        eavesdropSeen: true,
        lip: true,
        lionIntroSeen: true,
        barrierSeen: true,
        breakoutSeen: true,
        gateInterrogated: true,
        hasWitnessedTransformation: true,
        draftsRead: ['draft.3', 'draft.3', 'draft.1'],
      }),
    ).toMatchObject({
      openingSeen: true,
      eavesdropSeen: true,
      lionIntroSeen: true,
      barrierSeen: true,
      breakoutSeen: true,
      gateInterrogated: true,
      hasWitnessedTransformation: true,
      draftsRead: ['draft.1', 'draft.3'],
    });
    expect(sanitizeKunningSnapshot({ draftsRead: 'draft.1' }).draftsRead).toEqual([]);
    expect(sanitizeKunningSnapshot({ draftsRead: ['draft.0', 'draft.4', 'x'] }).draftsRead).toEqual([]);
  });

  it('lions 规整 4 个 0..3：负数夹 0、过大夹 3、小数向下取整、非数字回落初始；旧 6 项档截前 4', () => {
    expect(sanitizeKunningSnapshot({ lions: [9, -3, 1.9, 'north', Number.NaN, 2.7] }).lions).toEqual([
      3, 0, 1, 2,
    ]);
    expect(sanitizeKunningSnapshot({ lions: [0] }).lions).toEqual([0, 3, 0, 2]);
    expect(sanitizeKunningSnapshot({ lions: 'north' }).lions).toEqual([...PUZZLE_INITIAL]);
    expect(
      sanitizeKunningSnapshot({ lions: [0, 1, 2, 3, 3, 3, 3] }).lions,
    ).toEqual([...PUZZLE_TARGET]);
    // 旧 6 狮档若未完成 Boss，截取前 4 项并规整；若已 bossDefeated/completed，强制正解保持内门开启。
    expect(sanitizeKunningSnapshot({ lions: [1, 2, 0, 3, 2, 0] }).lions).toEqual([1, 2, 0, 3]);
    expect(sanitizeKunningSnapshot({ lions: [1, 3, 0, 2, 2, 0], bossDefeated: true }).lions).toEqual([...PUZZLE_TARGET]);
  });

  it('jiangfeiForm ⇒ bossDefeated；completed ⇒ bossDefeated + jiangfeiForm；edictClue 原样保留', () => {
    const form = sanitizeKunningSnapshot({ jiangfeiForm: true });
    expect(form.bossDefeated).toBe(true);
    expect(form.jiangfeiForm).toBe(true);
    expect(form.completed).toBe(false);

    // bossDefeated 单独存在（等到 5-C 变身的中间态）不被强推成蒋妃形态。
    const defeated = sanitizeKunningSnapshot({ bossDefeated: true });
    expect(defeated.bossDefeated).toBe(true);
    expect(defeated.jiangfeiForm).toBe(false);

    const done = sanitizeKunningSnapshot({ completed: true });
    expect(done.completed).toBe(true);
    expect(done.bossDefeated).toBe(true);
    expect(done.jiangfeiForm).toBe(true);

    // edictClue 不强绑四狮对齐：true 不因初始朝向被清，false 不因全对齐被补发。
    expect(
      sanitizeKunningSnapshot({ edictClue: true, lions: [...PUZZLE_INITIAL] }).edictClue,
    ).toBe(true);
    expect(
      sanitizeKunningSnapshot({ edictClue: false, lions: [...PUZZLE_TARGET] }).edictClue,
    ).toBe(false);
    expect(sanitizeKunningSnapshot({ edictClue: 'yes' }).edictClue).toBe(false);
  });

  it('cleared 白名单 ≤64、explored 校验 ≤4096、chests 白名单、respawnMs 只留已清除 id', () => {
    const explored = Array.from({ length: 5000 }, (_, i) => `${i % 64},${Math.floor(i / 64)}`);
    const big = sanitizeKunningSnapshot({
      explored,
      cleared: Array.from({ length: 80 }, (_, i) => `patrol.${i}`),
      respawnMs: Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`patrol.${i}`, 20_000])),
      chests: [
        ...Array.from({ length: 22 }, (_, i) => `ch01.kunning.${String(i + 1).padStart(2, '0')}`),
        'ch01.kunning.23',
        'ch01.cining.01',
      ],
    });
    expect(big.explored).toHaveLength(4096);
    expect(big.cleared).toHaveLength(64);
    expect(big.cleared[0]).toBe('patrol.0');
    expect(big.cleared[63]).toBe('patrol.63');
    expect(Object.keys(big.respawnMs)).toHaveLength(64);
    expect(big.chests).toHaveLength(22);
    expect(big.chests[0]).toBe('ch01.kunning.01');
    expect(big.chests[21]).toBe('ch01.kunning.22');

    // explored 去重且非法键剔掉。
    expect(
      sanitizeKunningSnapshot({
        explored: ['10,20', '10,20', 'x,3', '1,2,3', ' 1,2', '1, 2', 'a,b,1', '-3,-4'],
      }).explored,
    ).toEqual(['10,20', '-3,-4']);
  });

  it('重刷时钟：缺失/非法 → 30 秒；合法 0..30000 保留并向下取整；>30000 夹回；未清除条目丢弃', () => {
    expect(sanitizeKunningSnapshot({ cleared: ['south.0'] }).respawnMs).toEqual({
      'south.0': 30_000,
    });
    expect(
      sanitizeKunningSnapshot({ cleared: ['south.0'], respawnMs: { 'south.0': 15_000 } }).respawnMs,
    ).toEqual({ 'south.0': 15_000 });
    expect(
      sanitizeKunningSnapshot({ cleared: ['south.0'], respawnMs: { 'south.0': 0 } }).respawnMs,
    ).toEqual({ 'south.0': 0 });
    expect(
      sanitizeKunningSnapshot({ cleared: ['south.0'], respawnMs: { 'south.0': 999_999 } }).respawnMs,
    ).toEqual({ 'south.0': 30_000 });
    for (const bad of [-1, -0.5, Number.NaN, Number.POSITIVE_INFINITY, 'soon', null, {}]) {
      expect(
        sanitizeKunningSnapshot({
          cleared: ['south.0'],
          respawnMs: { 'south.0': bad },
        }).respawnMs,
      ).toEqual({ 'south.0': 30_000 });
    }
    expect(
      sanitizeKunningSnapshot({ cleared: ['south.0'], respawnMs: { 'south.0': 1234.9 } }).respawnMs,
    ).toEqual({ 'south.0': 1234 });
    // 未清除的 id 不论写了什么都不保留。
    expect(
      sanitizeKunningSnapshot({
        cleared: ['south.0'],
        respawnMs: { 'south.0': 500, 'west.alley': 4000 },
      }).respawnMs,
    ).toEqual({ 'south.0': 500 });
    expect(
      sanitizeKunningSnapshot({ cleared: [], respawnMs: { 'south.0': 4000 } }).respawnMs,
    ).toEqual({});
    expect(sanitizeKunningSnapshot({ respawnMs: 'x' }).respawnMs).toEqual({});
  });
});

describe('坤宁宫格键与探索集合', () => {
  it('格键格式与雾记忆一致，非法键解析为 null', () => {
    expect(kunningTileKey(12, 51)).toBe('12,51');
    expect(kunningTileKey(3.9, -0.2)).toBe('3,-1');
    expect(parseKunningTileKey('12,51')).toEqual({ col: 12, row: 51 });
    expect(parseKunningTileKey('-1,-2')).toEqual({ col: -1, row: -2 });
    for (const bad of ['x,3', '1,2,3', '', '1,2 ', '1.5,2', '1,']) {
      expect(parseKunningTileKey(bad), bad).toBeNull();
    }
    for (const bad of ['', ' ', '999999999999999999,1']) {
      expect(parseKunningTileKey(bad), bad).toBeNull();
    }
    const state = newKunningState();
    setKunningExplored(state, new Set(['1,2', '3,4', '1,2', 'bad']));
    expect(state.explored).toEqual(['1,2', '3,4']);
    expect(setKunningExplored(state, ['5,6'])).toBe(state);
    expect(state.explored).toEqual(['5,6']);
  });
});

describe('坤宁宫 reducer：清除巡逻与 30 秒重刷', () => {
  it('clearKunningPatrol 写 cleared 并把 respawnMs 置 30000；非法 id 忽略', () => {
    const state = newKunningState();
    const returned = clearKunningPatrol(state, 'south.0');
    expect(returned).toBe(state);
    expect(state.cleared).toEqual(['south.0']);
    expect(state.respawnMs).toEqual({ 'south.0': 30_000 });
    // 重复清除不产生重复项，计时重置为整 30 秒（幂等）。
    state.respawnMs['south.0'] = 12_000;
    clearKunningPatrol(state, 'south.0');
    expect(state.cleared).toEqual(['south.0']);
    expect(state.respawnMs['south.0']).toBe(30_000);
    clearKunningPatrol(state, 'west.alley', 123456);
    expect(state.cleared).toEqual(['south.0', 'west.alley']);
    expect(state.respawnMs).toEqual({ 'south.0': 30_000, 'west.alley': 30_000 });
    // 非法 id 不写进数组/记录。
    for (const bad of ['', 'bad id', 'x'.repeat(41), 'a/b']) {
      clearKunningPatrol(state, bad);
    }
    expect(state.cleared).toEqual(['south.0', 'west.alley']);
    expect(Object.keys(state.respawnMs)).toEqual(['south.0', 'west.alley']);
  });

  it('tickKunningRespawns 递减剩余时间；归零从 cleared 移除并报告 respawned', () => {
    const state = newKunningState();
    clearKunningPatrol(state, 'south.0');
    clearKunningPatrol(state, 'west.alley');
    state.respawnMs['west.alley'] = 5_000;

    const t1 = tickKunningRespawns(state, 1_000);
    expect(t1.state).toBe(state);
    expect(t1.respawned).toEqual([]);
    expect(state.cleared).toEqual(['south.0', 'west.alley']);
    expect(state.respawnMs).toEqual({ 'south.0': 29_000, 'west.alley': 4_000 });

    const t2 = tickKunningRespawns(state, 4_000);
    expect(t2.respawned).toEqual(['west.alley']);
    expect(state.cleared).toEqual(['south.0']);
    expect(state.respawnMs).toEqual({ 'south.0': 25_000 });

    // 剩余 25 秒：先迈 24.5 秒仍有 0.5 秒，再 0.5 秒归零重刷。
    const t3 = tickKunningRespawns(state, 24_500);
    expect(t3.respawned).toEqual([]);
    expect(state.respawnMs['south.0']).toBe(500);
    const t4 = tickKunningRespawns(state, 500);
    expect(t4.respawned).toEqual(['south.0']);
    expect(state.cleared).toEqual([]);
    expect(state.respawnMs).toEqual({});
    // 清空后再 tick 无事发生。
    expect(tickKunningRespawns(state, 10_000).respawned).toEqual([]);
  });

  it('tick 对 dtMs <= 0 / 非有限数不推进；缺失时钟按 30000 起算', () => {
    const state = newKunningState();
    state.cleared = ['south.0'];
    state.respawnMs = {};
    for (const dt of [0, -1, -500, Number.NaN, Number.POSITIVE_INFINITY]) {
      const tick = tickKunningRespawns(state, dt);
      expect(tick.respawned).toEqual([]);
      expect(state.cleared).toEqual(['south.0']);
      expect(state.respawnMs).toEqual({});
    }
    const firstTick = tickKunningRespawns(state, 29_999);
    expect(firstTick.respawned).toEqual([]);
    expect(state.cleared).toEqual(['south.0']);
    expect(state.respawnMs).toEqual({ 'south.0': 1 });
    const finalTick = tickKunningRespawns(state, 1);
    expect(finalTick.respawned).toEqual(['south.0']);
    expect(state.cleared).toEqual([]);
    expect(state.respawnMs).toEqual({});
  });

  it('一次大 dt 同时结算多只巡逻；未在 cleared 的陈旧时钟被清掉', () => {
    const state = newKunningState();
    clearKunningPatrol(state, 'edict.eunuch');
    clearKunningPatrol(state, 'edict.guard.0');
    state.respawnMs['edict.eunuch'] = 3_000;
    state.respawnMs['ghost.id'] = 10_000;
    const tick = tickKunningRespawns(state, 30_000);
    expect(tick.respawned).toEqual(['edict.eunuch', 'edict.guard.0']);
    expect(state.cleared).toEqual([]);
    expect(state.respawnMs).toEqual({});
  });

  it('清除/计时可随 writeKunningState 持久化并在读档后继续倒数', () => {
    let run: RunStateV1 = starterRun();
    const state = readKunningState(run);
    state.edictClue = true;
    state.eavesdropSeen = true;
    state.lions = [...PUZZLE_TARGET];
    clearKunningPatrol(state, 'south.0');
    run = writeKunningState(run, state);
    expect(readKunningSnapshot(run).cleared).toEqual(['south.0']);
    expect(readKunningSnapshot(run).respawnMs).toEqual({ 'south.0': 30_000 });
    tickKunningRespawns(state, 10_000);
    run = writeKunningState(run, state);
    expect(readKunningSnapshot(run).respawnMs).toEqual({ 'south.0': 20_000 });
    const reloaded = readKunningState(run);
    expect(reloaded.lions).toEqual([...PUZZLE_TARGET]);
    expect(reloaded.respawnMs).toEqual({ 'south.0': 20_000 });
    const tick = tickKunningRespawns(reloaded, 20_000);
    expect(tick.respawned).toEqual(['south.0']);
    expect(reloaded.cleared).toEqual([]);
    expect(reloaded.respawnMs).toEqual({});
  });
});

describe('坤宁宫周目读写、宝箱与 carry', () => {
  it('readKunningState 返回独立工作副本；writeKunningState 保留已开箱记录并做白名单规整', () => {
    let run: RunStateV1 = starterRun();
    run = withKunningChestOpened(run, 'ch01.kunning.07');
    const state = readKunningState(run);
    state.lions[0] = 3;
    state.explored.push('1,2');
    state.openingSeen = true;
    state.jiangfeiForm = true; // 写回时 sanitize 会补 bossDefeated
    expect(readKunningSnapshot(run).lions).toEqual([...PUZZLE_INITIAL]);
    const written = writeKunningState(run, state);
    expect(written).not.toBe(run);
    const snapshot = readKunningSnapshot(written);
    expect(snapshot.chests).toEqual(['ch01.kunning.07']);
    expect(snapshot.openingSeen).toBe(true);
    expect(snapshot.jiangfeiForm).toBe(true);
    expect(snapshot.bossDefeated).toBe(true);
    expect(snapshot.lions).toEqual([...PUZZLE_TARGET]);
    expect(snapshot.explored).toEqual(['1,2']);
    // 写回后再改工作副本不影响周目里的快照。
    state.lions[0] = 0;
    expect(readKunningSnapshot(written).lions[0]).toBe(0);
  });

  it('withKunningChestOpened 只接受白名单新 id；重复/非法返回原引用', () => {
    const run = starterRun();
    expect(withKunningChestOpened(run, 'ch01.kunning.01')).not.toBe(run);
    expect(withKunningChestOpened(run, 'ch01.kunning.23')).toBe(run);
    expect(withKunningChestOpened(run, 'ch01.cining.01')).toBe(run);
    expect(withKunningChestOpened(run, '')).toBe(run);
    const opened = withKunningChestOpened(run, 'ch01.kunning.01');
    expect(withKunningChestOpened(opened, 'ch01.kunning.01')).toBe(opened);
    expect(kunningChestOpened(opened, 'ch01.kunning.01')).toBe(true);
    expect(kunningChestOpened(opened, 'ch01.kunning.02')).toBe(false);
    expect([...openedKunningChests(opened)]).toEqual(['ch01.kunning.01']);
  });

  it('22 个宝箱：只认表内未开过的 id，成功发奖并登记；失败不改周目', () => {
    const run = starterRun();
    expect(openKunningChest(run, 'ch01.kunning.99', CHESTS)).toEqual({
      ok: false,
      message: '宝箱不可开启',
    });
    expect(openKunningChest(run, 'unknown', CHESTS).ok).toBe(false);
    const box = CHESTS[0]!;
    const result = openKunningChest(run, box.id, CHESTS);
    expect(result.ok).toBe(true);
    if (!result.ok) throw Error('unreachable');
    expect(kunningChestOpened(result.run, box.id)).toBe(true);
    expect(readKunningSnapshot(result.run).chests).toEqual([box.id]);
    expect(result.rewards?.[0]).toEqual({ id: 'chip', count: box.chips });
    expect(itemCount(result.run, 'chip')).toBe(box.chips);
    expect(isNewItem(result.run, 'chip')).toBe(true);
    expect(result.run.flags[`chest.${box.id}`]).toBeUndefined();
    // 同一箱第二次失败且周目不变。
    const again = openKunningChest(result.run, box.id, CHESTS);
    expect(again).toEqual({ ok: false, message: '宝箱不可开启' });
    expect(openKunningChest(run, box.id, [])).toEqual({ ok: false, message: '宝箱不可开启' });
  });

  it('种子 + 稳定 id：开箱顺序不影响奖励；序列化往返保留宝箱记录', () => {
    const forward = CHESTS.reduce<RunStateV1>(
      (run, chest) => open(run, chest.id),
      { ...starterRun(), chestSeed: 4242 },
    );
    const reverse = [...CHESTS]
      .reverse()
      .reduce<RunStateV1>((run, chest) => open(run, chest.id), {
        ...starterRun(),
        chestSeed: 4242,
      });
    expect(forward.inventory).toEqual(reverse.inventory);
    expect([...readKunningSnapshot(forward).chests].sort()).toEqual(
      [...readKunningSnapshot(reverse).chests].sort(),
    );
    expect(readKunningSnapshot(forward).chests).toHaveLength(22);
    const kept = normalizeRunState(JSON.parse(serializeRunState(forward)))!;
    expect(kept.inventory).toEqual(forward.inventory);
    expect(readKunningSnapshot(kept).chests).toEqual(readKunningSnapshot(forward).chests);
    // 旧档缺种子按 0 复现。
    const legacyA = open({ ...starterRun(), chestSeed: undefined }, first);
    const legacyB = open({ ...starterRun() }, first);
    expect(legacyA.inventory).toEqual(legacyB.inventory);
  });

  it('容量 99：超量整箱失败且不登记；装得下时整箱领取', () => {
    const box = CHESTS[0]!;
    const overflow = { ...starterRun(), inventory: { chip: 99 } };
    const failed = openKunningChest(overflow, box.id, CHESTS);
    expect(failed.ok).toBe(false);
    expect('rewards' in failed).toBe(false);
    expect(kunningChestOpened(overflow, box.id)).toBe(false);
    expect(overflow.inventory).toEqual({ chip: 99 });
    const fits = open({ ...starterRun(), chestSeed: 0, inventory: { chip: 99 - box.chips } }, box.id);
    expect(itemCount(fits, 'chip')).toBe(99);
    expect(kunningChestOpened(fits, box.id)).toBe(true);
  });

  it('makeKunningCarry / readKunningCarry 往返；独立深拷贝，坏形状返回 null', () => {
    let run = starterRun();
    run = withKunningChestOpened(run, 'ch01.kunning.05');
    const state = readKunningState(run);
    state.edictClue = true;
    state.cleared = ['south.0'];
    state.respawnMs = { 'south.0': 12_000 };
    run = writeKunningState(run, state);

    const carry = makeKunningCarry(run);
    expect(carry).toEqual({ kunning: readKunningSnapshot(run) });
    expect(carry.kunning.chests).toEqual(['ch01.kunning.05']);
    // carry 与周目快照是不同对象/数组。
    carry.kunning.lions[0] = 3;
    expect(readKunningSnapshot(run).lions[0]).toBe(1);
    const read = readKunningCarry(carry)!;
    expect(read).toEqual({ ...readKunningSnapshot(run), lions: [3, 3, 0, 2] });
    expect(readKunningCarry(null)).toBeNull();
    expect(readKunningCarry(undefined)).toBeNull();
    expect(readKunningCarry('x')).toBeNull();
    expect(readKunningCarry({})).toBeNull();
    expect(readKunningCarry({ kunning: null })).toBeNull();
    expect(readKunningCarry({ kunning: [] })).toBeNull();
    // 形状对但内容脏 → 走同一支 sanitize。
    const dirty = readKunningCarry({
      kunning: {
        lions: [9],
        cleared: ['south.0', 'south.0'],
        respawnMs: { 'south.0': 999_999 },
        chests: ['ch01.kunning.01', 'ch01.kunning.99'],
        edictClue: true,
        completed: true,
      },
    })!;
    expect(dirty.lions).toEqual([...PUZZLE_TARGET]);
    expect(dirty.cleared).toEqual(['south.0']);
    expect(dirty.respawnMs).toEqual({ 'south.0': 30_000 });
    expect(dirty.chests).toEqual(['ch01.kunning.01']);
    expect(dirty.edictClue).toBe(true);
    expect(dirty.bossDefeated).toBe(true);
    expect(dirty.jiangfeiForm).toBe(true);
  });

  it('normalizeRunState / run-store 保留 kunning，旧档缺省回落默认快照', () => {
    const run = starterRun();
    const state = readKunningState(run);
    state.openingSeen = true;
    state.eavesdropSeen = true;
    state.edictClue = true;
    state.lions = [...PUZZLE_TARGET];
    state.gateInterrogated = true;
    state.breakoutSeen = true;
    state.barrierSeen = true;
    state.bossDefeated = true;
    state.jiangfeiForm = true;
    state.completed = true;
    state.hasWitnessedTransformation = true;
    state.explored = ['1,2'];
    state.draftsRead = ['draft.1', 'draft.3'];
    clearKunningPatrol(state, 'south.0');
    const updated = withKunningChestOpened(writeKunningState(run, state), 'ch01.kunning.09');

    // 序列化 → JSON 往返 → normalizeRunState 不丢任何字段。
    const roundTripped = normalizeRunState(JSON.parse(serializeRunState(updated)))!;
    expect(roundTripped.kunning).toEqual(readKunningSnapshot(updated));
    expect(readKunningSnapshot(roundTripped)).toMatchObject({
      openingSeen: true,
      eavesdropSeen: true,
      edictClue: true,
      lions: [...PUZZLE_TARGET],
      gateInterrogated: true,
      breakoutSeen: true,
      barrierSeen: true,
      bossDefeated: true,
      jiangfeiForm: true,
      completed: true,
      hasWitnessedTransformation: true,
      explored: ['1,2'],
      draftsRead: ['draft.1', 'draft.3'],
      cleared: ['south.0'],
      respawnMs: { 'south.0': 30_000 },
      chests: ['ch01.kunning.09'],
    });

    // 旧档无 kunning 字段 → 默认新快照。
    const legacy = { ...starterRun() } as Record<string, unknown>;
    delete legacy.kunning;
    const normalizedLegacy = normalizeRunState(legacy)!;
    expect(normalizedLegacy.kunning).toEqual(newKunningSnapshot());

    // 坏 kunning 字段 → 字段级白名单，不让整份周目不可读。
    const tainted = normalizeRunState({
      ...starterRun(),
      kunning: {
        lions: [9],
        completed: true,
        chests: ['ch01.kunning.99', 'ch01.kunning.02'],
      },
    })!;
    expect(tainted.kunning).toMatchObject({
      completed: true,
      bossDefeated: true,
      jiangfeiForm: true,
      lions: [...PUZZLE_TARGET],
      chests: ['ch01.kunning.02'],
    });

    // storage 读写路径。
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    resetRunState();
    const bag = new FieldBag(false);
    const working = bag.kunning();
    working.eavesdropSeen = true;
    working.edictClue = true;
    expect(bag.saveKunning(working)).toBe(true);
    const reloaded = loadRunState();
    expect(readKunningSnapshot(reloaded).eavesdropSeen).toBe(true);
    expect(readKunningSnapshot(reloaded).edictClue).toBe(true);
  });
});

describe('坤宁宫 FieldBag 集成', () => {
  it('kunning()/saveKunning()/kunningChests()/openKunningChest()/adoptKunningCarry()', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    resetRunState();
    const bag = new FieldBag(false);
    expect(bag.kunning()).toEqual(newKunningState());
    expect(bag.kunningChests()).toEqual(new Set());
    expect(bag.kunningChestOpened(first)).toBe(false);

    const state = bag.kunning();
    state.edictClue = true;
    state.eavesdropSeen = true;
    state.draftsRead = ['draft.1'];
    clearKunningPatrol(state, 'south.1');
    expect(bag.saveKunning(state)).toBe(true);
    expect(bag.kunning()).toMatchObject({
      edictClue: true,
      eavesdropSeen: true,
      draftsRead: ['draft.1'],
      cleared: ['south.1'],
      respawnMs: { 'south.1': 30_000 },
    });

    storage.setItem.mockClear();
    const opened = bag.openKunningChest(first, CHESTS);
    expect(opened.ok).toBe(true);
    if (!opened.ok) throw Error('unreachable');
    expect(bag.kunningChestOpened(first)).toBe(true);
    expect(bag.kunningChests().has(first)).toBe(true);
    expect(readKunningSnapshot(bag.read()).chests).toEqual([first]);
    expect(itemCount(bag.read(), 'chip')).toBe(CHESTS[0]!.chips);
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    // 同一箱不会第二次开启（换新 FieldBag 读存储也一样）。
    expect(new FieldBag(false).openKunningChest(first, CHESTS).ok).toBe(false);
    // 开箱不会把 e.g. 探索/线索状态覆盖掉。
    expect(bag.kunning().edictClue).toBe(true);
    expect(bag.kunning().cleared).toEqual(['south.1']);

    // carry 接回：先把周目重置，再用 carry 恢复（含宝箱集合）。
    const carry = makeKunningCarry(bag.read());
    resetRunState();
    expect(bag.kunning().edictClue).toBe(false);
    const adopted = bag.adoptKunningCarry(carry);
    expect(adopted).toMatchObject({
      edictClue: true,
      eavesdropSeen: true,
      draftsRead: ['draft.1'],
      cleared: ['south.1'],
      respawnMs: { 'south.1': 30_000 },
    });
    expect(bag.kunningChestOpened(first)).toBe(true);
    expect(readKunningSnapshot(bag.read()).chests).toEqual([first]);
    // 读不懂的 carry 返回 null 且不改周目。
    const before = bag.read();
    expect(bag.adoptKunningCarry({})).toBeNull();
    expect(bag.adoptKunningCarry(null)).toBeNull();
    expect(bag.read()).toEqual(before);
  });

  it('预览模式只改内存样本，不写 localStorage；开箱失败保持整箱未开', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    resetRunState();
    const formal = new FieldBag(false);
    storage.setItem.mockClear();

    const preview = new FieldBag(true, 9);
    const pstate = preview.kunning();
    pstate.edictClue = true;
    expect(preview.saveKunning(pstate)).toBe(true);
    expect(preview.openKunningChest(first, CHESTS).ok).toBe(true);
    expect(preview.kunningChestOpened(first)).toBe(true);
    expect(preview.kunning().edictClue).toBe(true);
    // 预览不落盘。
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(formal.kunningChestOpened(first)).toBe(false);
    expect(formal.kunning().edictClue).toBe(false);

    // 正式写盘失败（存储抛错）：整箱未开、奖励未发。
    storage.setItem.mockImplementationOnce(() => {
      throw Error('full');
    });
    const failed = formal.openKunningChest(first, CHESTS);
    expect(failed.ok).toBe(false);
    expect(formal.kunningChestOpened(first)).toBe(false);
    expect(itemCount(formal.read(), 'chip')).toBe(0);
    // 恢复后同箱可重试。
    expect(formal.openKunningChest(first, CHESTS).ok).toBe(true);
    expect(formal.kunningChestOpened(first)).toBe(true);
  });
});

describe('坤宁宫检查点（progress）', () => {
  it('CHECKPOINTS 追加 kunning.explore / kunning.done，标签与目标模块正确', () => {
    expect(CHECKPOINTS).toContain('kunning.explore');
    expect(CHECKPOINTS).toContain('kunning.done');
    expect(CHECKPOINTS.indexOf('cining.explore')).toBeLessThan(
      CHECKPOINTS.indexOf('kunning.explore'),
    );
    expect(CHECKPOINTS.indexOf('kunning.explore')).toBeLessThan(
      CHECKPOINTS.indexOf('kunning.done'),
    );
    expect(CHECKPOINT_LABELS['kunning.explore']).toBe('坤宁宫 · 探索宫苑');
    expect(CHECKPOINT_LABELS['kunning.done']).toBe('第一章 · 第四节 完');
    for (const checkpoint of ['kunning.explore', 'kunning.done'] as const) {
      expect(continueDestination(checkpoint)).toEqual({
        module: 'ch01Kunning',
        data: { resume: 'explore' },
      });
      const parsed = parseProgress(serializeProgress(checkpoint, 1234));
      expect(parsed).toEqual({
        version: 1,
        chapter: 'ch01',
        checkpoint,
        updatedAt: 1234,
      });
    }
  });
});
