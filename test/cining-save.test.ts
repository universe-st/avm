import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FieldBag } from '../src/app/field-bag';
import {
  CINING_LIONS_SOLUTION,
  newCiningState,
  readCiningState,
  readCiningSnapshot,
  withCiningChestOpened,
} from '../src/app/cining-state';
import {
  CHECKPOINT_LABELS,
  CHECKPOINTS,
  continueDestination,
  loadProgress,
  parseProgress,
  saveProgress,
  serializeProgress,
  type CheckpointId,
} from '../src/app/progress';
import { saveCiningSlot } from '../src/app/save/cining-save';
import { saveLoadRoute } from '../src/app/save/restore-plan';
import { evaluateSaveAvailability } from '../src/app/save/save-availability';
import {
  SAVE_SCENES,
  createSaveData,
  parseSave,
  readRestorePayload,
  serializeSave,
  type SaveDataV1,
  type SaveSlotId,
} from '../src/app/save/schema';
import { readAllSlots, slotKey, writeSlot } from '../src/app/save/save-store';
import { adoptRunState, serializeRunState } from '../src/app/run-store';
import { normalizeRunState, starterRun, type RunStateV1 } from '../src/rpg/run-state';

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
    map,
  };
}

const FACE = 'down' as const;

function ciningRun(): RunStateV1 {
  let run: RunStateV1 = { ...starterRun(), chestSeed: 1234 };
  run = withCiningChestOpened(run, 'ch01.cining.01');
  run = withCiningChestOpened(run, 'ch01.cining.20');
  const snapshot = readCiningSnapshot(run);
  return {
    ...run,
    maps: {
      ...(run.maps ?? {}),
      cining: {
        ...snapshot,
        westDoor: true,
        westBridge: true,
        lions: [...CINING_LIONS_SOLUTION],
        cleared: ['cining.flower'],
        keyDrop: { x: 2880, y: 4224 },
        explored: ['24,43', '24,44'],
        chests: ['ch01.cining.01', 'ch01.cining.20'],
      },
    },
  };
}

function sampleSave(module: 'ch01Kitchen' | 'ch01Dorm', slot: SaveSlotId): SaveDataV1 {
  return createSaveData({
    ...{ playTimeMs: 1000, partialPlayTime: false },
    slot,
    module,
    objective: module === 'ch01Kitchen' ? '传膳门' : '叫醒郑卿',
    bgmId: null,
    player: { x: 300, y: 400, facing: FACE },
    dorm: { talkedZheng: true, phoneFound: true },
    run: starterRun(),
    now: 1_700_000_000_000,
  });
}

describe('慈宁宫手动三槽', () => {
  it('写第 1 槽带完整本区状态，其他槽字节不变', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    expect(writeSlot(sampleSave('ch01Kitchen', 2)).ok).toBe(true);
    storage.setItem(slotKey(3), 'not json');
    const slot2Before = storage.getItem(slotKey(2));
    const slot3Before = storage.getItem(slotKey(3));

    const result = saveCiningSlot({
      slot: 1,
      objective: '寻找入宫的路',
      bgmId: 'ch01Outdoor',
      player: { x: 720, y: 6336, facing: FACE },
      run: ciningRun(),
      now: 1_700_000_100_000,
    });
    expect(result.ok).toBe(true);

    expect(storage.getItem(slotKey(2))).toBe(slot2Before);
    expect(storage.getItem(slotKey(3))).toBe(slot3Before);
    const slots = readAllSlots(storage);
    expect(slots[0]!.status).toBe('ok');
    expect(slots[1]!.status).toBe('ok');
    expect(slots[2]!.status).toBe('corrupt');

    const save = slots[0]!.save!;
    expect(save.module).toBe('ch01Cining');
    expect(save.checkpoint).toBe('cining.explore');
    expect(save.sceneLabel).toBe('慈宁宫');
    expect(save.chapterLabel).toBe('第一章 · 第三节');
    expect(save.objective).toBe('寻找入宫的路');
    const state = readCiningState(save.run!);
    expect(state.westDoor).toBe(true);
    expect(state.lions).toEqual([1, 2, 3, 0]);
    expect(state.cleared).toEqual(['cining.flower']);
    expect(state.keyDrop).toEqual({ x: 2880, y: 4224 });
    // 再次解析（模拟重启）也一致。
    const reparsed = parseSave(serializeSave(save), 1);
    expect(reparsed.ok && readCiningSnapshot(reparsed.save.run!).keyDrop).toEqual({ x: 2880, y: 4224 });
  });

  it('存档 → 读档：周目接管后本区进度与未取铜钥都在', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    saveCiningSlot({
      slot: 3,
      objective: '寻找入宫的路',
      bgmId: null,
      player: { x: 720, y: 6336, facing: FACE },
      run: ciningRun(),
    });
    const save = readAllSlots(storage)[2]!.save!;
    const payload = readRestorePayload({ restore: JSON.parse(serializeSave(save)) });
    expect(payload?.module).toBe('ch01Cining');
    expect(saveLoadRoute(payload!)?.module).toBe('ch01Cining');

    // 实际读档入口：restoreSaveFromScene → adoptRunState(save.run) → 场景 create() 的 bag.cining()。
    adoptRunState(payload!.run, { preview: false });
    expect(new FieldBag(false).cining()).toEqual(readCiningState(ciningRun()));
    expect(new FieldBag(false).cining().keyDrop).toEqual({ x: 2880, y: 4224 });
    expect(new FieldBag(false).ciningChests()).toEqual(new Set(['ch01.cining.01', 'ch01.cining.20']));
  });

  it('旧档顶层 cining 字段被忽略：照样读档，本区按新周目默认值', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    const raw = JSON.parse(serializeRunState(starterRun())) as Record<string, unknown>;
    // 旧结构：进度写在顶层 `cining`，没有新 `maps` 桶（用户拍板不兼容旧档，不迁移）。
    raw.cining = {
      ...readCiningSnapshot(starterRun()),
      westDoor: true,
      westBridge: true,
      cleared: ['cining.flower'],
    };
    delete raw.maps;
    const oldRun = normalizeRunState(raw)!;
    expect(oldRun.maps).toEqual({});
    expect(readCiningSnapshot(oldRun)).toEqual(readCiningSnapshot(starterRun()));
    const save = createSaveData({
      ...{ playTimeMs: 0, partialPlayTime: false },
      slot: 1,
      module: 'ch01Cining',
      objective: '寻找入宫的路',
      bgmId: null,
      player: { x: 100, y: 100, facing: FACE },
      dorm: { talkedZheng: true, phoneFound: true },
      run: oldRun,
      now: 1,
    });
    expect(writeSlot(save).ok).toBe(true);
    const restored = readAllSlots(storage)[0]!.save!;
    // 实际读档入口：接管旧档的 run（只有旧 cining 字段）→ bag.cining() 给新周目默认值。
    adoptRunState(restored.run, { preview: false });
    expect(new FieldBag(false).cining()).toEqual(newCiningState());
  });

  it('预览/不可写环境不落盘，也不影响已有槽', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    expect(writeSlot(sampleSave('ch01Kitchen', 1)).ok).toBe(true);
    const before = [...storage.map.entries()];

    expect(saveProgress('cining.explore', { preview: true })).toBe(false);
    expect(loadProgress()).toBeNull();
    const bag = new FieldBag(true, 5);
    expect(bag.saveCining({ ...newCiningState(), westDoor: true })).toBe(true);
    expect([...storage.map.entries()]).toEqual(before);

    // 存储不可用：写槽返回 unavailable，而不是抛错。
    vi.stubGlobal('localStorage', null);
    const failed = saveCiningSlot({
      slot: 1,
      objective: '寻找入宫的路',
      bgmId: null,
      player: { x: 0, y: 0, facing: FACE },
      run: ciningRun(),
    });
    expect(failed).toMatchObject({ ok: false, reason: 'unavailable' });
  });
});

describe('标题继续与检查点', () => {
  it('cining.explore 是合法检查点，标题继续进慈宁宫', () => {
    expect(CHECKPOINTS).toContain('cining.explore');
    expect(CHECKPOINT_LABELS['cining.explore']).toContain('慈宁宫');
    expect(continueDestination('cining.explore')).toEqual({
      module: 'ch01Cining',
      data: { resume: 'explore' },
    });
    expect(SAVE_SCENES.ch01Cining.checkpoint).toBe('cining.explore');
  });

  it('旧 kitchen.done 直达慈宁宫，但回顾快照仍保留（不删数据）', () => {
    const recap = { exp: 12, battles: 2, ambushes: 1, discoveries: 0, exploreMs: 90_000, tray: true, partial: false };
    const raw = serializeProgress('kitchen.done', 1_700_000_000_000, recap);
    const parsed = parseProgress(raw)!;
    expect(parsed.checkpoint).toBe('kitchen.done');
    expect(parsed.kitchenRecap).toEqual(recap);
    expect(continueDestination(parsed.checkpoint)).toEqual({
      module: 'ch01Cining',
      data: { resume: 'explore' },
    });
    // 老档 kitchen.explore 仍回御膳房原检查点。
    expect(continueDestination('kitchen.explore')).toEqual({
      module: 'ch01Kitchen',
      data: { resume: 'explore' },
    });
  });

  it('每个检查点都能映射到一个模块（没有漏配）', () => {
    for (const checkpoint of CHECKPOINTS) {
      const id: CheckpointId = checkpoint;
      expect(continueDestination(id).module.length).toBeGreaterThan(0);
    }
  });
});

describe('慈宁宫存档可用性', () => {
  it('自由探索可存；预览/战斗/非自由相位不可存', () => {
    expect(
      evaluateSaveAvailability({ preview: false, module: 'ch01Cining', phase: 'explore' }).allowed,
    ).toBe(true);
    expect(
      evaluateSaveAvailability({ preview: true, module: 'ch01Cining', phase: 'explore' }),
    ).toMatchObject({ allowed: false, reason: 'preview' });
    expect(
      evaluateSaveAvailability({ preview: false, module: 'ch01Cining', phase: 'battle' }),
    ).toMatchObject({ allowed: false, reason: 'not-free-roam' });
    expect(
      evaluateSaveAvailability({ preview: false, module: 'battleCining', phase: 'explore' }),
    ).toMatchObject({ allowed: false, reason: 'unsupported-module' });
    expect(
      evaluateSaveAvailability({
        preview: false,
        module: 'ch01Cining',
        phase: 'explore',
        dialogue: true,
      }),
    ).toMatchObject({ allowed: false, reason: 'dialogue' });
  });

  it('存档入口 saveCiningSlot：目标/落点取整/标签/检查点与场景写盘一致', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    const result = saveCiningSlot({
      slot: 2,
      objective: '目标',
      bgmId: 'ch01Outdoor',
      player: { x: 12.345, y: 67.891, facing: 'upLeft' },
      run: starterRun(),
    });
    expect(result.ok).toBe(true);
    const save = readAllSlots(storage)[1]!.save!;
    expect(save.player).toEqual({ x: 12.35, y: 67.89, facing: 'upLeft' });
    expect(save.dorm).toEqual({ talkedZheng: true, phoneFound: true });
    expect(save.checkpoint).toBe('cining.explore');
    expect(save.module).toBe('ch01Cining');
    expect(save.bgmId).toBe('ch01Outdoor');
    // 落盘字节与 parseSave 往返一致。
    expect(parseSave(storage.getItem(slotKey(2))!, 2)).toEqual({ ok: true, save });
  });

  it('场景实际调用的就是 saveCiningSlot（防回归成死代码 / 另起一份 createSaveData 分支）', () => {
    const scene = readFileSync(new URL('../src/scenes/ch01-cining-scene.ts', import.meta.url), 'utf8');
    const base = readFileSync(new URL('../src/explore/explore-scene.ts', import.meta.url), 'utf8');
    expect(scene).toMatch(/import \{ saveCiningSlot \} from '\.\.\/app\/save\/cining-save'/);
    expect(scene).toMatch(/return saveCiningSlot\(\{/);
    // 场景的 saveToSlot 不再直接 createSaveData 拼 ch01Cining 存档（唯一入口 = saveCiningSlot）。
    const write = scene.slice(scene.indexOf('protected override writeSaveSlot('), scene.indexOf('// ------------------------------------------------------------------ 地图'));
    expect(write).toContain('saveCiningSlot({');
    const saveToSlot = base.slice(base.indexOf('private saveToSlot('), base.indexOf('private async loadSave('));
    expect(saveToSlot).toContain('this.writeSaveSlot(slot, {');
    expect(saveToSlot).not.toContain('createSaveData');
    expect(saveToSlot).not.toContain('writeSlot(');
  });
});
