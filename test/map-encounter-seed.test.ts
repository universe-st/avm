import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  MAP_ENCOUNTER_MAP_IDS,
  deriveMapEncounterSeed,
  readMapEncounterSeedState,
  resolveMapEncounterSeed,
  settleMapEncounterSeed,
} from '../src/battle/core/encounter-seed';
import {
  buildCiningEncounter,
  ciningEncounterSourceKey,
} from '../src/battle/data/cining-encounter';
import {
  buildKunningEncounter,
  kunningEncounterSourceKey,
} from '../src/battle/data/kunning-encounter';
import {
  applyMinerInfiltration,
  KUNNING_INFILTRATION_RATE,
  MINER_INFILTRATION_RATES,
} from '../src/battle/data/miner-infiltration';
import { normalizeRunState, previewRun } from '../src/rpg/run-state';
import { serializeRunState } from '../src/app/run-store';

/**
 * 邮件 uid=300：慈宁宫 / 坤宁宫普通遭遇的「梦域幻影 → 矿工」蚀变此前恒用
 * `ExploreScene.seed`（正式流程恒为 1），导致常见编制（慈宁宫 1 追击太监 = 2 只
 * `eunuch-phantom#1/#2`，seed=1 的 roll 0.9608 / 0.8158）永远不蚀变。
 *
 * 本护栏锁住修复口径：
 * 1) 正式遭遇 seed 由持久化 serial/source 派生、逐场推进，同 seed 同输入可复现；
 * 2) 同 source 重试（战败 / 读档重触发）复用不重掷，胜利结算后下一场（哪怕同组重刷）分配新 seed；
 * 3) 旧档无字段 / 坏数据从 `{ nextSerial: 1, pending: null }` 起步，不崩；
 * 4) 固定种子序列下每只幻影的蚀变率约 10%（不是恒定全中/全不中）。
 */

const CINING_SCENE = readFileSync('src/scenes/ch01-cining-scene.ts', 'utf8');
const KUNNING_CORE = readFileSync('src/world/kunning-scene-core.ts', 'utf8');

const OLD_RUN = previewRun();
const CHEST_SEED = 0x51a7c0de;

function newState(): unknown {
  return undefined;
}

/** 模拟一场「解析 → 蚀变 → 胜利结算」，返回本场 seed / 蚀变数 / 下一状态。 */
function playEncounter(
  raw: unknown,
  options: {
    readonly scope: 'cining' | 'kunning';
    readonly source: string;
    readonly setup: ReturnType<typeof buildCiningEncounter> | ReturnType<typeof buildKunningEncounter>;
    readonly chestSeed?: number;
  },
): { readonly seed: number; readonly hits: number; readonly serial: number; readonly state: unknown } {
  const resolved = resolveMapEncounterSeed(raw, {
    scope: options.scope,
    chestSeed: options.chestSeed ?? CHEST_SEED,
    source: options.source,
  });
  const changed = applyMinerInfiltration(options.setup, resolved.record.seed);
  const hits = changed.infiltrations?.length ?? 0;
  const settled = settleMapEncounterSeed(resolved.state, true);
  return { seed: resolved.record.seed, hits, serial: resolved.record.serial, state: settled.state };
}

describe('地图遭遇 seed 状态：旧档迁移 / 坏数据 / 确定性', () => {
  it('旧档没有字段 / 坏数据 → { nextSerial: 1, pending: null }，不崩', () => {
    for (const raw of [undefined, null, 0, 42, 'x', [], {}, { nextSerial: 'bad' }, { pending: 'bad' }]) {
      expect(readMapEncounterSeedState(raw)).toEqual({ nextSerial: 1, pending: null });
    }
  });

  it('坏 pending 被丢弃；nextSerial 永远大于合法 pending.serial；非法值回默认起点', () => {
    expect(readMapEncounterSeedState({ pending: { serial: 0, source: 'a', seed: 1 } }).pending).toBeNull();
    expect(readMapEncounterSeedState({ pending: { serial: 1, source: '', seed: 1 } }).pending).toBeNull();
    expect(readMapEncounterSeedState({ pending: { serial: 1, source: '__proto__', seed: 1 } }).pending).toBeNull();
    expect(readMapEncounterSeedState({ pending: { serial: 1, source: 'a', seed: Number.NaN } }).pending).toBeNull();
    expect(readMapEncounterSeedState({ nextSerial: -3 }).nextSerial).toBe(1);
    expect(readMapEncounterSeedState({ nextSerial: 1.9 }).nextSerial).toBe(1);
    const valid = readMapEncounterSeedState({ nextSerial: 2, pending: { serial: 5, source: 'a', seed: 77 } });
    expect(valid).toEqual({ nextSerial: 6, pending: { serial: 5, source: 'a', seed: 77 } });
  });

  it('旧档周目（无 maps / 无该桶）解析：serial 从 1 起步，缺 chestSeed 按 0 派生，seed 不落回固定 1 或 0', () => {
    const old = resolveMapEncounterSeed(undefined, { scope: 'cining', source: 'old-save' });
    expect(old.changed).toBe(true);
    expect(old.record.serial).toBe(1);
    expect(old.record.seed).not.toBe(0);
    expect(old.record.seed).not.toBe(1);
    expect(old.state.nextSerial).toBe(2);
    expect(old.state.pending).toEqual(old.record);

    const zeroChest = resolveMapEncounterSeed(undefined, {
      scope: 'kunning',
      chestSeed: 0,
      source: 'old-save',
    });
    expect(zeroChest.record.seed).not.toBe(0);
    expect(zeroChest.record.seed).not.toBe(1);
    expect(deriveMapEncounterSeed('kunning', 0, 1, 'old-save')).toBe(zeroChest.record.seed);
  });

  it('同 scope + chestSeed + serial + source 恒定；换 scope / serial / source / chestSeed 变', () => {
    const base = deriveMapEncounterSeed('cining', CHEST_SEED, 1, 'src');
    expect(deriveMapEncounterSeed('cining', CHEST_SEED, 1, 'src')).toBe(base);
    expect(deriveMapEncounterSeed('kunning', CHEST_SEED, 1, 'src')).not.toBe(base);
    expect(deriveMapEncounterSeed('cining', CHEST_SEED, 2, 'src')).not.toBe(base);
    expect(deriveMapEncounterSeed('cining', CHEST_SEED, 1, 'src2')).not.toBe(base);
    expect(deriveMapEncounterSeed('cining', CHEST_SEED + 1, 1, 'src')).not.toBe(base);
    expect(deriveMapEncounterSeed('cining', Number.NaN, 1, 'src')).toBe(
      deriveMapEncounterSeed('cining', 0, 1, 'src'),
    );
  });
});

describe('地图遭遇 seed 解析：同 source 重试稳定、胜利后逐场推进', () => {
  const cining = buildCiningEncounter({ chasers: 1, kinds: ['eunuch'] });
  const source = ciningEncounterSourceKey({ chasers: 1, kinds: ['eunuch'], clearedIds: ['guard-west'] });

  it('同 source 未结算（战败重打 / 读档重触发）复用 serial 与 seed，不推进', () => {
    const first = resolveMapEncounterSeed(newState(), { scope: 'cining', chestSeed: CHEST_SEED, source });
    expect(first.changed).toBe(true);
    expect(first.record.serial).toBe(1);

    const defeat = settleMapEncounterSeed(first.state, false);
    expect(defeat.changed).toBe(false);
    expect(defeat.state.pending).toEqual(first.record);

    const retry = resolveMapEncounterSeed(defeat.state, { scope: 'cining', chestSeed: CHEST_SEED, source });
    expect(retry.changed).toBe(false);
    expect(retry.record).toEqual(first.record);
    expect(retry.state).toEqual(first.state);

    // 即使调用方忘了 settle(false) 直接重触发，同 source 也复用。
    const again = resolveMapEncounterSeed(first.state, { scope: 'cining', chestSeed: CHEST_SEED, source });
    expect(again.changed).toBe(false);
    expect(again.record.seed).toBe(first.record.seed);
  });

  it('胜利结算后同一 source 再战分配新 serial → 新 seed（同组巡逻重刷也会重掷）', () => {
    const first = resolveMapEncounterSeed(undefined, { scope: 'cining', chestSeed: CHEST_SEED, source });
    const won = settleMapEncounterSeed(first.state, true);
    expect(won.changed).toBe(true);
    expect(won.state.pending).toBeNull();
    expect(won.state.nextSerial).toBe(2);

    const second = resolveMapEncounterSeed(won.state, { scope: 'cining', chestSeed: CHEST_SEED, source });
    expect(second.changed).toBe(true);
    expect(second.record.serial).toBe(2);
    expect(second.record.seed).not.toBe(first.record.seed);
    expect(second.state.nextSerial).toBe(3);
  });

  it('从没战斗过（无 pending）时 settle 是 no-op，不碰 nextSerial', () => {
    const idle = settleMapEncounterSeed({ nextSerial: 7, pending: null }, true);
    expect(idle.changed).toBe(false);
    expect(idle.state).toEqual({ nextSerial: 7, pending: null });
    const fresh = settleMapEncounterSeed(undefined, true);
    expect(fresh.changed).toBe(false);
    expect(fresh.state).toEqual({ nextSerial: 1, pending: null });
  });

  it('换 source（不同巡逻 / 编制 / 先手 / 追击数）立刻分到新 serial', () => {
    const first = resolveMapEncounterSeed(undefined, { scope: 'cining', chestSeed: CHEST_SEED, source });
    const other = resolveMapEncounterSeed(first.state, {
      scope: 'cining',
      chestSeed: CHEST_SEED,
      source: ciningEncounterSourceKey({ chasers: 1, kinds: ['guard'], clearedIds: ['key'] }),
    });
    expect(other.changed).toBe(true);
    expect(other.record.serial).toBe(2);
    expect(other.record.seed).not.toBe(first.record.seed);
  });

  it('读档不重掷：状态随 serializeRunState / normalizeRunState 往返后，下一场结果与不读档一致', () => {
    let state: unknown = undefined;
    const sources = ['a', 'b', 'a', 'c'];
    const withoutReload: number[] = [];
    for (const src of sources) {
      const step = playEncounter(state, {
        scope: 'cining',
        chestSeed: CHEST_SEED,
        source: src,
        setup: cining,
      });
      withoutReload.push(step.seed);
      state = step.state;
    }

    // 在第 2 场后「存档 → 读档」，继续跑第 3、4 场。
    let state2: unknown = undefined;
    const seedsAfterReload: number[] = [];
    for (const [index, src] of sources.entries()) {
      if (index === 2) {
        const run = {
          ...OLD_RUN,
          chestSeed: CHEST_SEED,
          maps: { [MAP_ENCOUNTER_MAP_IDS.cining]: state2 },
        };
        const reloaded = normalizeRunState(JSON.parse(serializeRunState(run)))!;
        expect(reloaded.chestSeed).toBe(CHEST_SEED);
        state2 = reloaded.maps?.[MAP_ENCOUNTER_MAP_IDS.cining];
      }
      const step = playEncounter(state2, {
        scope: 'cining',
        chestSeed: CHEST_SEED,
        source: src,
        setup: cining,
      });
      seedsAfterReload.push(step.seed);
      state2 = step.state;
    }
    expect(seedsAfterReload).toEqual(withoutReload);
    // serial 记录唯一，不会因重复 source 或读档回退产生同 serial 不同 seed。
    const resolvedSeeds = new Set(withoutReload);
    expect(resolvedSeeds.size).toBeGreaterThanOrEqual(3);
  });

  it('坤宁宫返场 carry.run 带着本场 seed 状态（场景先写 run 再拼 carry，返场不会被旧 run 回滚）', () => {
    const sourceK = kunningEncounterSourceKey({ chasers: 1, kinds: ['eunuch'], clearedIds: ['south.0'] });
    const resolved = resolveMapEncounterSeed(undefined, {
      scope: 'kunning',
      chestSeed: CHEST_SEED,
      source: sourceK,
    });
    const runBeforeReturn = {
      ...OLD_RUN,
      chestSeed: CHEST_SEED,
      maps: { [MAP_ENCOUNTER_MAP_IDS.kunning]: resolved.state },
    };
    const carry = { run: runBeforeReturn, maps: { kunning: {} } };
    const adopted = normalizeRunState(carry.run)!;
    const persisted = readMapEncounterSeedState(adopted.maps?.[MAP_ENCOUNTER_MAP_IDS.kunning]);
    expect(persisted).toEqual(resolved.state);
    // 胜利返场结算：清 pending；下一场同 source 重新分配 serial。
    const settled = settleMapEncounterSeed(persisted, true);
    expect(settled.changed).toBe(true);
    expect(settled.state.pending).toBeNull();
    const next = resolveMapEncounterSeed(settled.state, {
      scope: 'kunning',
      chestSeed: CHEST_SEED,
      source: sourceK,
    });
    expect(next.record.serial).toBe(resolved.record.serial + 1);
    expect(next.record.seed).not.toBe(resolved.record.seed);
  });
});

describe('遭遇 source key：稳定、区分编制', () => {
  const base = { chasers: 1, kinds: ['eunuch'] as const, clearedIds: ['b', 'a'] };

  it('慈宁宫 source：clearedIds 去重 / 排序不影响结果；编制字段任一变化都会换 key', () => {
    const key = ciningEncounterSourceKey(base);
    expect(ciningEncounterSourceKey({ ...base, clearedIds: ['a', 'b', 'b'] })).toBe(key);
    expect(ciningEncounterSourceKey({ ...base, clearedIds: ['a'] })).not.toBe(key);
    expect(ciningEncounterSourceKey({ ...base, kinds: ['guard'] })).not.toBe(key);
    expect(ciningEncounterSourceKey({ ...base, kinds: ['eunuch', 'guard'] })).not.toBe(key);
    expect(ciningEncounterSourceKey({ ...base, initiative: 'party' })).not.toBe(key);
    expect(ciningEncounterSourceKey({ ...base, initiative: 'enemy' })).not.toBe(key);
    expect(ciningEncounterSourceKey({ ...base, chase: true })).not.toBe(key);
    expect(ciningEncounterSourceKey({ ...base, chasers: 2 })).not.toBe(key);
    // 空 clearedIds 归一成 unknown，不和真实巡逻重名。
    expect(ciningEncounterSourceKey({ chasers: 1 })).toContain('unknown');
  });

  it('坤宁宫 source 与慈宁宫同口径（同一场输入两边 key 同形但 seed 由 scope 分开）', () => {
    const k = kunningEncounterSourceKey(base);
    const c = ciningEncounterSourceKey(base);
    expect(k).toBe(c);
    expect(deriveMapEncounterSeed('kunning', CHEST_SEED, 1, k)).not.toBe(
      deriveMapEncounterSeed('cining', CHEST_SEED, 1, c),
    );
  });
});

describe('蚀变概率：固定种子序列下每只独立约 10%，不再恒定结果', () => {
  it('慈宁宫 1 追击太监（2 只）：旧 seed=1 恒不蚀变；逐场推进后约 10% 且每场结果会变', () => {
    const setup = buildCiningEncounter({ chasers: 1, kinds: ['eunuch'] });
    // 旧 bug 现场：正式流程 seed 恒为 1 → 这 2 只的 roll 都 ≥0.1，永远没变化。
    expect(applyMinerInfiltration(setup, 1).infiltrations ?? []).toHaveLength(0);
    expect(MINER_INFILTRATION_RATES.cining).toBe(0.1);

    const source = ciningEncounterSourceKey({ chasers: 1, kinds: ['eunuch'], clearedIds: ['guard-west'] });
    let state: unknown = undefined;
    let hits = 0;
    let total = 0;
    const seeds = new Set<number>();
    const hitCounts = new Set<number>();
    for (let fight = 0; fight < 1500; fight += 1) {
      const played = playEncounter(state, { scope: 'cining', chestSeed: CHEST_SEED, source, setup });
      state = played.state;
      seeds.add(played.seed);
      hitCounts.add(played.hits);
      hits += played.hits;
      total += setup.enemies.length;
    }
    expect(seeds.size).toBe(1500);
    expect(hitCounts.has(0)).toBe(true);
    expect(hitCounts.has(1)).toBe(true);
    expect(hitCounts.has(2)).toBe(true);
    const rate = hits / total;
    expect(rate).toBeGreaterThan(0.075);
    expect(rate).toBeLessThan(0.125);
  });

  it('坤宁宫 1 追击太监（2 只）：旧 seed=1 恒不蚀变；逐场推进后约 10%', () => {
    const setup = buildKunningEncounter({ chasers: 1, kinds: ['eunuch'] });
    // 旧 bug：坤宁宫普通遭遇同样直接传 ExploreScene.seed=1。
    expect(applyMinerInfiltration(setup, 1).infiltrations ?? []).toHaveLength(0);
    expect(KUNNING_INFILTRATION_RATE).toBe(0.1);

    const source = kunningEncounterSourceKey({ chasers: 1, kinds: ['eunuch'], clearedIds: ['patrol-west'] });
    let state: unknown = undefined;
    let hits = 0;
    let total = 0;
    const hitCounts = new Set<number>();
    for (let fight = 0; fight < 1500; fight += 1) {
      const played = playEncounter(state, { scope: 'kunning', chestSeed: CHEST_SEED, source, setup });
      state = played.state;
      hitCounts.add(played.hits);
      hits += played.hits;
      total += setup.enemies.length;
    }
    expect(hitCounts.has(0)).toBe(true);
    expect(hitCounts.has(1)).toBe(true);
    const rate = hits / total;
    expect(rate).toBeGreaterThan(0.075);
    expect(rate).toBeLessThan(0.125);
  });

  it('慈宁宫 2 追击（4 只，含 reserve 时也参与）：不同种子序列下结果不是恒定', () => {
    const setup = buildCiningEncounter({ chasers: 2, kinds: ['eunuch', 'guard'] });
    const source = ciningEncounterSourceKey({
      chasers: 2,
      kinds: ['eunuch', 'guard'],
      clearedIds: ['guard-west', 'guard-east', 'key'],
    });
    let state: unknown = undefined;
    const outcomes = new Set<string>();
    let hits = 0;
    let total = 0;
    for (let fight = 0; fight < 800; fight += 1) {
      const resolved = resolveMapEncounterSeed(state, {
        scope: 'cining',
        chestSeed: CHEST_SEED,
        source,
      });
      const changed = applyMinerInfiltration(setup, resolved.record.seed);
      const count = changed.infiltrations?.length ?? 0;
      outcomes.add(`${resolved.record.seed}:${count}`);
      hits += count;
      total += setup.enemies.length + (setup.reserve?.length ?? 0);
      state = settleMapEncounterSeed(resolved.state, true).state;
    }
    expect(outcomes.size).toBe(800);
    const rate = hits / total;
    expect(rate).toBeGreaterThan(0.075);
    expect(rate).toBeLessThan(0.125);
  });
});

describe('场景接线：正式走持久化 seed、预览透传、胜利结算；坤宁宫突围/Boss 不参与', () => {
  it('慈宁宫：createBattleLaunch 用 resolveEncounterSeed(request)；读写独立桶 maps.ciningEncounter', () => {
    expect(CINING_SCENE).toContain('resolveMapEncounterSeed(this.bag.mapSnapshot(MAP_ENCOUNTER_MAP_IDS.cining)');
    expect(CINING_SCENE).toContain('settleMapEncounterSeed(this.bag.mapSnapshot(MAP_ENCOUNTER_MAP_IDS.cining), victory)');
    expect(CINING_SCENE).toContain('if (this.preview) return this.seed;');
    expect(CINING_SCENE).toContain('seed: this.resolveEncounterSeed(request),');
    expect(CINING_SCENE).toContain('this.settleEncounterSeed(ret.victory === true);');
    expect(CINING_SCENE).toContain('ciningEncounterSourceKey(request)');
    expect(CINING_SCENE).toContain("console.warn('[ch01-cining] 遭遇种子序列保存失败，本次使用派生种子')");
    expect(MAP_ENCOUNTER_MAP_IDS.cining).toBe('ciningEncounter');
  });

  it('坤宁宫：普通遭遇用 resolveEncounterSeed(req)；突围/Boss 分支保持 this.seed；胜利返场结算', () => {
    expect(KUNNING_CORE).toContain('resolveMapEncounterSeed(this.bag.mapSnapshot(MAP_ENCOUNTER_MAP_IDS.kunning)');
    expect(KUNNING_CORE).toContain('settleMapEncounterSeed(this.bag.mapSnapshot(MAP_ENCOUNTER_MAP_IDS.kunning), victory)');
    expect(KUNNING_CORE).toContain('if (this.preview) return this.seed;');
    expect(KUNNING_CORE).toContain('const seed = this.resolveEncounterSeed(req);');
    expect(KUNNING_CORE).toContain('kunningEncounterSourceKey(request)');
    expect(KUNNING_CORE).toContain('this.settleEncounterSeed(victory);');
    // 突围 / Boss 分支仍是 this.seed（setup 带 noInfiltration: true，本来就不蚀变）。
    const gate = KUNNING_CORE.indexOf("if (request.mode === 'gate')");
    const boss = KUNNING_CORE.indexOf("if (request.mode === 'boss')");
    const normal = KUNNING_CORE.indexOf('const req = request;');
    expect(gate).toBeGreaterThan(0);
    expect(boss).toBeGreaterThan(gate);
    expect(normal).toBeGreaterThan(boss);
    expect(KUNNING_CORE.slice(gate, boss)).toContain('seed: this.seed,');
    expect(KUNNING_CORE.slice(boss, normal)).toContain('seed: this.seed,');
    // 普通遭遇必须先把 seed（serial/pending）写进 run，再拼 carry：
    // `battleCarry()` 带整份 run 且返场会被 adopt，顺序反了会把这场写好的 pending 回滚掉。
    const normalBody = KUNNING_CORE.slice(normal);
    const seedAt = normalBody.indexOf('const seed = this.resolveEncounterSeed(req);');
    const carryAt = normalBody.indexOf('const carry = this.battleCarry();');
    expect(seedAt).toBeGreaterThan(0);
    expect(carryAt).toBeGreaterThan(seedAt);
    expect(MAP_ENCOUNTER_MAP_IDS.kunning).toBe('kunningEncounter');
  });

  it('遭遇 seed 桶与进度快照分开：不写坏 maps.cining / maps.kunning 旧字段', () => {
    const buckets = new Set(Object.values(MAP_ENCOUNTER_MAP_IDS));
    expect(buckets.has('cining')).toBe(false);
    expect(buckets.has('kunning')).toBe(false);
    expect(buckets.has('kitchen')).toBe(false);
  });
});
