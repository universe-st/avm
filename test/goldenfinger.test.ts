import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  itemCount,
  maxHpForCharacter,
  normalizeRunState,
  statsForRun,
  starterRun,
  type RunStateV1,
} from '../src/rpg/run-state';
import { LEVEL_CAP, expToNext, maxHpForLevel } from '../src/rpg/level';
import {
  GOLDENFINGER_MONEY_MAX,
  setRunExp,
  setRunHp,
  setRunItemCount,
  setRunLevel,
  setRunMoney,
} from '../src/rpg/goldenfinger';
import {
  RUN_STORAGE_KEY,
  loadRunState,
  resetRunState,
  serializeRunState,
} from '../src/app/run-store';
import {
  GOLDENFINGER_PREVIEW_NOTICE,
  persistGoldenFingerRun,
} from '../src/app/goldenfinger-store';
import {
  ACTIVE_SLOT_KEY,
  forgetActiveSlot,
  readActiveSlot,
  rememberActiveSlot,
} from '../src/app/save/active-slot';
import { readSlot, slotKey, writeSlot, type SaveStorage } from '../src/app/save/save-store';
import { createSaveData, type SaveDataV1 } from '../src/app/save/schema';

/**
 * 金手指版属性修改（2026-12-20 邮件 uid=264）的纯逻辑护栏。
 *
 * 守：等级/经验/HP/零钱/背包的修改都保持 RunState 不可变；
 * 派生属性（最大生命/攻击/防御等）由等级表与心图现算，等级变化按游戏升级规则调整当前生命；
 * 修改会写当前周目 + 同步最近使用的可读存档槽；预览模式绝不写任何存储。
 */

function memoryStorage(initial: Record<string, string> = {}) {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
    removeItem: (key: string) => {
      delete data[key];
    },
  };
}

function leader(run: RunStateV1) {
  const character = run.party[0];
  if (!character) throw new Error('run 里没有角色');
  return character;
}

function sampleSave(slot: 1 | 2 | 3, run?: RunStateV1): SaveDataV1 {
  return createSaveData({
    slot,
    module: 'ch01Dorm',
    objective: '叫醒郑卿',
    bgmId: 'ch01Dorm',
    player: { x: 120, y: 260, facing: 'down' },
    dorm: { talkedZheng: false, phoneFound: false },
    now: 1_763_000_000_000,
    ...(run ? { run } : {}),
  });
}

describe('金手指 · 等级 / 经验', () => {
  it('升级：等级由 1 → 5，最大生命按等级表现算，当前 HP 按升级规则加上上限差', () => {
    const base = starterRun();
    expect(leader(base).level).toBe(1);
    expect(leader(base).hp).toBe(100);

    const next = setRunLevel(base, leader(base).id, 5);
    const c = leader(next);
    expect(c.level).toBe(5);
    expect(c.hp).toBe(100 + (maxHpForLevel(5) - maxHpForLevel(1)));
    expect(c.hp).toBe(148);
    // 派生属性不落盘、不写死：全部从等级表现算。
    expect(maxHpForCharacter(next, c)).toBe(148);
    expect(statsForRun(next, c).atk).toBe(24);
    expect(statsForRun(next, c).defense).toBe(6);
    // 不可变：原 run 不受影响。
    expect(leader(base).level).toBe(1);
    expect(leader(base).hp).toBe(100);
    expect('maxHp' in c).toBe(false);
    expect('atk' in c).toBe(false);
  });

  it('等级夹在 1..LEVEL_CAP；降级同幅回退当前 HP 并至少保留 1', () => {
    const base = starterRun();
    const id = leader(base).id;
    expect(leader(setRunLevel(base, id, 999)).level).toBe(LEVEL_CAP);
    expect(leader(setRunLevel(base, id, -5)).level).toBe(1);

    const high = setRunLevel(base, id, 10);
    expect(leader(high).hp).toBe(maxHpForLevel(10));
    const lowered = setRunLevel(high, id, 2);
    expect(leader(lowered).hp).toBe(maxHpForLevel(2));

    // 残血降级：夹在 1..新上限，不会变 0 或负数。
    const hurt = setRunHp(high, id, 1);
    const hurtLowered = setRunLevel(hurt, id, 2);
    expect(leader(hurtLowered).hp).toBe(1);
  });

  it('改等级时经验夹到新等级上限以内；同级再设是幂等（返回原对象）', () => {
    const base = starterRun();
    const id = leader(base).id;
    // Lv.1 升到 Lv.2 再拉满当前级经验，然后降回 Lv.1：经验不得超过 Lv.1 的上限。
    const level2 = setRunLevel(base, id, 2);
    const fullExp = setRunExp(level2, id, expToNext(2) - 1);
    expect(leader(fullExp).exp).toBe(expToNext(2) - 1);
    const back = setRunLevel(fullExp, id, 1);
    expect(leader(back).exp).toBe(expToNext(1) - 1);
    expect(setRunLevel(back, id, 1)).toBe(back);
    expect(setRunLevel(back, '不存在的角色', 9)).toBe(back);
  });

  it('心图生命节点计入最大生命：升级差值按含心图的有效上限计算', () => {
    const base = starterRun();
    const withHeart = {
      ...base,
      party: base.party.map((c) => ({ ...c, heartNodes: ['heart.kind.shard'], hp: 110 })),
    };
    expect(maxHpForCharacter(withHeart, leader(withHeart))).toBe(110);
    const up = setRunLevel(withHeart, leader(withHeart).id, 3);
    expect(leader(up).hp).toBe(110 + 2 * 12);
    expect(maxHpForCharacter(up, leader(up))).toBe(100 + 2 * 12 + 10);
  });

  it('经验是当前等级内进度：夹在 0..expToNext(level)-1，不会偷改等级', () => {
    const base = starterRun();
    const id = leader(base).id;
    const max = expToNext(1) - 1;
    expect(leader(setRunExp(base, id, -3)).exp).toBe(0);
    expect(leader(setRunExp(base, id, 99999)).exp).toBe(max);
    const partial = setRunExp(base, id, 17);
    expect(leader(partial).exp).toBe(17);
    expect(leader(partial).level).toBe(1);
    expect(leader(setRunExp(base, id, Number.NaN)).exp).toBe(0);
  });
});

describe('金手指 · 当前 HP / 零钱 / 背包', () => {
  it('当前 HP 夹在 1..有效最大生命（心图加成也算）', () => {
    const base = starterRun();
    const id = leader(base).id;
    expect(leader(setRunHp(base, id, 0)).hp).toBe(1);
    expect(leader(setRunHp(base, id, -99)).hp).toBe(1);
    expect(leader(setRunHp(base, id, 99999)).hp).toBe(100);
    expect(leader(setRunHp(base, id, 37)).hp).toBe(37);

    const withHeart = {
      ...base,
      party: base.party.map((c) => ({ ...c, heartNodes: ['heart.kind.shard'] })),
    };
    expect(leader(setRunHp(withHeart, id, 99999)).hp).toBe(110);
  });

  it('零钱夹在 0..99_999_999，与存档规整口径一致，小数向下取整', () => {
    const base = starterRun();
    expect(setRunMoney(base, 1234).money).toBe(1234);
    expect(setRunMoney(base, -1).money).toBe(0);
    expect(setRunMoney(base, GOLDENFINGER_MONEY_MAX + 5).money).toBe(GOLDENFINGER_MONEY_MAX);
    expect(setRunMoney(base, 12.9).money).toBe(12);
    expect(setRunMoney(base, 0)).toBe(base);
  });

  it('背包数量走 addItem/removeItem 语义：0..99、新物品标记、0 时清键、非法 id 不动', () => {
    const base = starterRun();
    expect(itemCount(base, 'spicy')).toBe(0);
    const five = setRunItemCount(base, 'spicy', 5);
    expect(itemCount(five, 'spicy')).toBe(5);
    expect(five.flags['new.spicy']).toBe(true);
    const two = setRunItemCount(five, 'spicy', 2);
    expect(itemCount(two, 'spicy')).toBe(2);
    const zero = setRunItemCount(two, 'spicy', 0);
    expect(itemCount(zero, 'spicy')).toBe(0);
    expect('spicy' in zero.inventory).toBe(false);
    expect(zero.flags['new.spicy']).toBeUndefined();

    expect(itemCount(setRunItemCount(base, 'chip', 1000), 'chip')).toBe(99);
    expect(itemCount(setRunItemCount(base, 'chip', -4), 'chip')).toBe(0);
    expect(setRunItemCount(base, 'not-an-item', 3)).toBe(base);
    // 手机可以先清零（金手指允许任意改；正式流程的剧情需求不受影响）。
    expect(itemCount(setRunItemCount(base, 'phone', 0), 'phone')).toBe(0);
  });

  it('修改后的 RunState 能通过存档规整/序列化往返，派生值不被写进存档', () => {
    const base = starterRun();
    const id = leader(base).id;
    let run = setRunLevel(base, id, 12);
    run = setRunExp(run, id, 55);
    run = setRunHp(run, id, 33);
    run = setRunMoney(run, 8888);
    run = setRunItemCount(run, 'bun', 7);

    const raw = serializeRunState(run);
    const parsed = normalizeRunState(JSON.parse(raw)) as RunStateV1;
    expect(parsed).not.toBeNull();
    expect(leader(parsed).level).toBe(12);
    expect(leader(parsed).exp).toBe(55);
    expect(leader(parsed).hp).toBe(33);
    expect(parsed.money).toBe(8888);
    expect(itemCount(parsed, 'bun')).toBe(7);
    expect(maxHpForCharacter(parsed, leader(parsed))).toBe(maxHpForLevel(12));
    expect(raw).not.toContain('"maxHp"');
    expect(raw).not.toContain('"atk"');
    // 从周目存储里读回来也是同一份数值。
    const storage = memoryStorage({ [RUN_STORAGE_KEY]: raw });
    expect(leader(loadRunState(storage)).level).toBe(12);
  });
});

describe('金手指落盘 · 当前周目 + 当前/最近存档槽同步', () => {
  it('预览模式：不写当前周目、不碰手动槽，直接返回停用提示', () => {
    const run = setRunMoney(starterRun(), 5000);
    const saveStorage = memoryStorage();
    const runStorage = memoryStorage();
    rememberActiveSlot(1, saveStorage);
    const slotBefore = slotKey(1);
    const result = persistGoldenFingerRun(run, {
      preview: true,
      runStorage,
      saveStorage,
      slot: 1,
    });
    expect(result).toEqual({
      ok: false,
      runSaved: false,
      slot: null,
      slotSynced: false,
      message: GOLDENFINGER_PREVIEW_NOTICE,
    });
    expect(runStorage.data[RUN_STORAGE_KEY]).toBeUndefined();
    expect(saveStorage.data[slotBefore]).toBeUndefined();
  });

  it('没有最近槽位：只写当前周目，并在提示里说明没有同步任何手动存档', () => {
    const run = setRunMoney(starterRun(), 123);
    const runStorage = memoryStorage();
    const saveStorage = memoryStorage();
    const result = persistGoldenFingerRun(run, { runStorage, saveStorage });
    expect(result).toMatchObject({ ok: true, runSaved: true, slot: null, slotSynced: false });
    expect(result.message).toContain('尚无最近使用的存档槽');
    expect(loadRunState(runStorage).money).toBe(123);
    expect(Object.keys(saveStorage.data)).toEqual([]);
  });

  it('同步最近使用的可读槽位：只替换该槽的 run，其它槽与场景字段原样保留', () => {
    const runStorage = memoryStorage();
    const saveStorage = memoryStorage();
    const oldRun = starterRun();
    const slot1 = sampleSave(1, oldRun);
    const slot2 = sampleSave(2, oldRun);
    writeSlot(slot1, { storage: saveStorage });
    writeSlot(slot2, { storage: saveStorage });
    expect(readActiveSlot(saveStorage)).toBe(2);
    const slot1Before = saveStorage.data[slotKey(1)];

    const edited = setRunMoney(setRunLevel(oldRun, leader(oldRun).id, 6), 4321);
    const result = persistGoldenFingerRun(edited, { runStorage, saveStorage });
    expect(result).toMatchObject({ ok: true, runSaved: true, slot: 2, slotSynced: true });
    expect(result.message).toContain('第 2 槽');
    expect(loadRunState(runStorage).money).toBe(4321);

    const synced = readSlot(2, saveStorage);
    expect(synced.status).toBe('ok');
    expect(leader(synced.save!.run!).level).toBe(6);
    expect(synced.save!.run!.money).toBe(4321);
    // 场景/落点/目标不变，未选中的第 1 槽原样。
    expect(synced.save!.player).toEqual(slot2.player);
    expect(synced.save!.objective).toBe(slot2.objective);
    expect(synced.save!.savedAt).toBe(slot2.savedAt);
    expect(saveStorage.data[slotKey(1)]).toBe(slot1Before);
  });

  it('最近槽位为空 / 损坏：当前周目照写，提示不同步，不伪造存档', () => {
    const emptyStorage = memoryStorage();
    rememberActiveSlot(3, emptyStorage);
    const emptyResult = persistGoldenFingerRun(setRunMoney(starterRun(), 1), {
      runStorage: memoryStorage(),
      saveStorage: emptyStorage,
    });
    expect(emptyResult).toMatchObject({ ok: true, runSaved: true, slot: 3, slotSynced: false });
    expect(emptyResult.message).toContain('为空');
    expect(emptyStorage.data[slotKey(3)]).toBeUndefined();

    const corruptStorage = memoryStorage({ [slotKey(1)]: '{ broken' });
    rememberActiveSlot(1, corruptStorage);
    const corruptResult = persistGoldenFingerRun(setRunMoney(starterRun(), 1), {
      runStorage: memoryStorage(),
      saveStorage: corruptStorage,
    });
    expect(corruptResult).toMatchObject({ ok: true, runSaved: true, slot: 1, slotSynced: false });
    expect(corruptResult.message).toContain('不可读');
    expect(corruptStorage.data[slotKey(1)]).toBe('{ broken');
  });

  it('当前周目写入失败（存储不可用）时明确失败；slot:null 可显式不同步任何槽', () => {
    const failed = persistGoldenFingerRun(starterRun(), { runStorage: null, saveStorage: memoryStorage() });
    expect(failed).toMatchObject({ ok: false, runSaved: false, slot: null, slotSynced: false });
    expect(failed.message).toContain('写入当前周目失败');

    const saveStorage = memoryStorage();
    writeSlot(sampleSave(1), { storage: saveStorage });
    const slotBefore = saveStorage.data[slotKey(1)];
    const skipped = persistGoldenFingerRun(setRunMoney(starterRun(), 9), {
      runStorage: memoryStorage(),
      saveStorage,
      slot: null,
    });
    expect(skipped).toMatchObject({ ok: true, runSaved: true, slot: null, slotSynced: false });
    expect(saveStorage.data[slotKey(1)]).toBe(slotBefore);
  });
});

describe('最近使用槽位记录', () => {
  it('writeSlot 成功时记录；读/写/清除的非法值回退 null', () => {
    const storage = memoryStorage();
    expect(readActiveSlot(storage)).toBeNull();
    const result = writeSlot(sampleSave(2), { storage: storage as SaveStorage });
    expect(result).toEqual({ ok: true, slot: 2 });
    expect(readActiveSlot(storage)).toBe(2);
    expect(storage.data[ACTIVE_SLOT_KEY]).toBe('2');
    storage.data[ACTIVE_SLOT_KEY] = '9';
    expect(readActiveSlot(storage)).toBeNull();
    storage.data[ACTIVE_SLOT_KEY] = 'garbage';
    expect(readActiveSlot(storage)).toBeNull();
    forgetActiveSlot(storage);
    expect(readActiveSlot(storage)).toBeNull();
  });

  it('新游戏 resetRunState 清掉最近槽位（旧手动槽保留），预览重置不写任何东西', () => {
    const storage = memoryStorage();
    writeSlot(sampleSave(1), { storage });
    const slotRaw = storage.data[slotKey(1)];
    resetRunState({ storage });
    expect(readActiveSlot(storage)).toBeNull();
    expect(storage.data[slotKey(1)]).toBe(slotRaw);

    const previewStorage = memoryStorage();
    rememberActiveSlot(2, previewStorage);
    resetRunState({ storage: previewStorage, preview: true });
    expect(readActiveSlot(previewStorage)).toBe(2);
    expect(previewStorage.data[RUN_STORAGE_KEY]).toBeUndefined();
  });
});

describe('金手指 UI / 规则护栏', () => {
  const panel = readFileSync('src/ui/goldenfinger-panel.ts', 'utf8');
  const code = panel.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

  it('走主题控件与主题令牌，不写十六进制颜色/魔法 depth/随机数/tween', () => {
    expect(code).toContain('Slider({');
    expect(code).toContain('Button(');
    expect(code).not.toMatch(/#[0-9a-fA-F]{6}/);
    expect(code).not.toContain('0x');
    expect(code).not.toMatch(/setDepth\(|\bdepth:/);
    expect(code).not.toContain('Math.random');
    expect(code).not.toContain('tweens.add');
    expect(code).toContain('AVM_THEME.controlHeight');
  });

  it('每次修改都经 persistGoldenFingerRun；预览禁用控件且提示不写存档', () => {
    expect(code).toContain('persistGoldenFingerRun(next, { preview })');
    expect(code).toContain('GOLDENFINGER_PREVIEW_NOTICE');
    expect(code.match(/disabled: preview/g)?.length ?? 0).toBeGreaterThanOrEqual(8);
    expect(code).toContain('setRunLevel(');
    expect(code).toContain('setRunExp(');
    expect(code).toContain('setRunHp(');
    expect(code).toContain('setRunMoney(');
    expect(code).toContain('setRunItemCount(');
    // 不从面板里直接写 localStorage / 直接改 party。
    expect(code).not.toContain('localStorage');
    expect(code).not.toContain('saveRunState(');
    expect(code).not.toContain('writeSlot(');
  });
});
