import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('../src/app/director', () => ({
  enterModule: vi.fn(),
  isSceneTransitioning: vi.fn(() => false),
}));

import { enterModule } from '../src/app/director';
import { FieldBag } from '../src/app/field-bag';
import { createSaveData } from '../src/app/save/schema';
import { restoreSaveFromScene } from '../src/app/save/load';
import { RUN_STORAGE_KEY } from '../src/app/run-store';
import { newCiningSnapshot } from '../src/app/cining-state';
import { previewRun } from '../src/rpg/run-state';

const memory = new Map<string, string>();
const localStorageStub = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
  removeItem: (key: string) => void memory.delete(key),
};

function sampleSave() {
  const base = previewRun();
  const run = {
    ...base,
    party: base.party.map((member) => ({ ...member, level: 5, hp: 55 })),
    maps: { cining: { ...newCiningSnapshot(), westDoor: true, westBridge: true } },
  };
  return createSaveData({
    slot: 1,
    module: 'ch01Kitchen',
    objective: '测试读档',
    bgmId: null,
    dorm: { talkedZheng: false, phoneFound: false },
    player: { x: 120, y: 140, facing: 'down' },
    run,
    now: 1_763_000_000_000,
  });
}

function fakeScene() {
  return {
    scene: { key: 'title', start: vi.fn(), restart: vi.fn() },
    events: { once: vi.fn() },
  };
}

beforeEach(() => {
  memory.clear();
  vi.stubGlobal('localStorage', localStorageStub);
  vi.mocked(enterModule).mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('跨场景读档的失败回滚', () => {
  it('enterModule 失败时把当前周目逐字节还原，并继续抛出错误给调用方', async () => {
    memory.set(RUN_STORAGE_KEY, '{"version":1,"original":true}');
    memory.set('avm.playTime.v1', '{"playTimeMs":1234}');
    vi.mocked(enterModule).mockRejectedValueOnce(new Error('network down'));
    const save = sampleSave();
    await expect(restoreSaveFromScene(fakeScene() as never, save)).rejects.toThrow('network down');
    expect(memory.get(RUN_STORAGE_KEY)).toBe('{"version":1,"original":true}');
    expect(memory.get('avm.playTime.v1')).toBe('{"playTimeMs":1234}');
  });

  it('原本没有周目时，失败回滚会移除临时写入的 key', async () => {
    vi.mocked(enterModule).mockRejectedValueOnce(new Error('load failed'));
    await expect(restoreSaveFromScene(fakeScene() as never, sampleSave())).rejects.toThrow('load failed');
    expect(memory.has(RUN_STORAGE_KEY)).toBe(false);
  });

  it('预览读档不写周目/游玩时钟，并把 restore + preview 传给目标场景', async () => {
    memory.set(RUN_STORAGE_KEY, 'ORIGINAL');
    vi.mocked(enterModule).mockResolvedValueOnce({ ok: true, sceneKey: 'ch01Kitchen' });
    const save = sampleSave();
    await expect(restoreSaveFromScene(fakeScene() as never, save, { preview: true })).resolves.toBe(true);
    expect(memory.get(RUN_STORAGE_KEY)).toBe('ORIGINAL');
    expect(memory.has('avm.playTime.v1')).toBe(false);
    const call = vi.mocked(enterModule).mock.calls[0]!;
    expect(call[1]).toBe('ch01Kitchen');
    expect(call[2]).toMatchObject({ preview: true, restore: expect.objectContaining({ slot: 1 }) });
  });

  it('标题页读档必须 catch restoreSaveFromScene，不让 rejection 逃逸', () => {
    const source = readFileSync('src/scenes/title-scene.ts', 'utf8');
    expect(source).toMatch(/void restoreSaveFromScene\(this, save, \{ preview: this\.preview \}\)\.catch\(/);
  });

  it('预览 FieldBag 注入存档周目后，等级/背包/慈宁宫进度都按存档读取', () => {
    const save = sampleSave();
    const bag = new FieldBag(true, 1, save.run);
    expect(bag.read().party[0]?.level).toBe(5);
    expect(bag.cining().westDoor).toBe(true);
    expect(bag.cining().westBridge).toBe(true);
    expect(memory.has(RUN_STORAGE_KEY)).toBe(false);
  });
});
