import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newKitchenRecap } from '../src/story/kitchen-recap';
import {
  CHECKPOINTS,
  PROGRESS_KEY,
  checkpointRank,
  clearProgress,
  continueDestination,
  loadProgress,
  parseProgress,
  saveProgress,
  serializeProgress,
  type CheckpointId,
  type ProgressStorage,
} from '../src/app/progress';

function memoryStorage(initial: Record<string, string> = {}): ProgressStorage & {
  readonly data: Record<string, string>;
} {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

describe('进度检查点 · 解析', () => {
  it('往返序列化', () => {
    const raw = serializeProgress('dorm.palace', 1234);
    expect(parseProgress(raw)).toEqual({
      version: 1,
      chapter: 'ch01',
      checkpoint: 'dorm.palace',
      updatedAt: 1234,
    });
  });

  it('损坏/旧版本/未知检查点一律视为无进度', () => {
    expect(parseProgress(null)).toBeNull();
    expect(parseProgress('')).toBeNull();
    expect(parseProgress('{')).toBeNull();
    expect(parseProgress('{}')).toBeNull();
    expect(parseProgress(JSON.stringify({ version: 2, chapter: 'ch01', checkpoint: 'dorm.explore', updatedAt: 1 }))).toBeNull();
    expect(parseProgress(JSON.stringify({ version: 1, chapter: 'ch02', checkpoint: 'dorm.explore', updatedAt: 1 }))).toBeNull();
    expect(parseProgress(JSON.stringify({ version: 1, chapter: 'ch01', checkpoint: 'dorm.nowhere', updatedAt: 1 }))).toBeNull();
    expect(parseProgress(JSON.stringify({ version: 1, chapter: 'ch01', checkpoint: 'dorm.explore' }))).toBeNull();
  });
});

describe('进度检查点 · 读写', () => {
  it('预览模式绝不写盘', () => {
    const storage = memoryStorage();
    expect(saveProgress('dorm.explore', { preview: true, storage })).toBe(false);
    expect(storage.data[PROGRESS_KEY]).toBeUndefined();
    expect(loadProgress(storage)).toBeNull();
  });

  it('正常写入后可读回，清除后为 null', () => {
    const storage = memoryStorage();
    expect(saveProgress('dorm.after', { storage, now: 99 })).toBe(true);
    expect(loadProgress(storage)).toMatchObject({ checkpoint: 'dorm.after', updatedAt: 99 });
    clearProgress(storage);
    expect(loadProgress(storage)).toBeNull();
  });

  it('存储不可用时返回 false 而不是抛错', () => {
    expect(saveProgress('dorm.explore', { storage: null })).toBe(false);
    expect(loadProgress(null)).toBeNull();
  });

  it('防检查点回退：默认不把更靠后的检查点写回较早检查点（S-03 / S-10），同级重存仍允许', () => {
    const storage = memoryStorage();
    expect(checkpointRank('dorm.explore')).toBeLessThan(checkpointRank('kitchen.explore'));
    expect(checkpointRank('kitchen.explore')).toBeLessThan(checkpointRank('cining.explore'));
    expect(checkpointRank('cining.explore')).toBeLessThan(checkpointRank('kunning.explore'));
    expect(checkpointRank('kunning.explore')).toBeLessThan(checkpointRank('kunning.done'));

    // S-03：已到坤宁宫，回慈宁宫不得把「继续游戏」写回 cining.explore。
    expect(saveProgress('cining.explore', { storage, now: 100 })).toBe(true);
    expect(saveProgress('kunning.explore', { storage, now: 200 })).toBe(true);
    expect(saveProgress('cining.explore', { storage, now: 300 })).toBe(false);
    expect(loadProgress(storage)).toMatchObject({ checkpoint: 'kunning.explore', updatedAt: 200 });

    // S-10：kunning.done 后重进坤宁宫探索 / Boss 胜利回调不得覆盖 kunning.done。
    expect(saveProgress('kunning.done', { storage, now: 400 })).toBe(true);
    expect(saveProgress('kunning.explore', { storage, now: 500 })).toBe(false);
    expect(loadProgress(storage)).toMatchObject({ checkpoint: 'kunning.done', updatedAt: 400 });

    // 同级重复保存同一检查点不拦（可刷新 updatedAt / kitchenRecap）。
    expect(saveProgress('kunning.done', { storage, now: 600 })).toBe(true);
    expect(loadProgress(storage)).toMatchObject({ checkpoint: 'kunning.done', updatedAt: 600 });
  });

  it('防回退保留既有 kitchenRecap；force:true 与新游戏 clearProgress 后可显式重开', () => {
    const recap = {
      ...newKitchenRecap(),
      exp: 10,
      battles: 1,
      exploreMs: 1000,
    };
    const storage = memoryStorage();
    expect(saveProgress('kitchen.done', { storage, now: 100, kitchenRecap: recap })).toBe(true);
    // 被防回退拦截的低检查点写入不覆盖原检查点，也不覆盖原 kitchenRecap。
    expect(saveProgress('kitchen.explore', { storage, now: 200, kitchenRecap: { ...recap, exp: 99 } })).toBe(false);
    expect(loadProgress(storage)).toMatchObject({
      checkpoint: 'kitchen.done',
      kitchenRecap: expect.objectContaining({ exp: 10 }),
    });

    // 显式 force（如寝室「重看本节」重看流程）允许回退覆盖。
    expect(saveProgress('dorm.explore', { storage, now: 300, force: true })).toBe(true);
    expect(loadProgress(storage)?.checkpoint).toBe('dorm.explore');

    // 标题「开始新的游戏」先 clearProgress，随后写 dorm.explore 正常落盘（不需要 force）。
    expect(saveProgress('kunning.done', { storage, now: 400 })).toBe(true);
    clearProgress(storage);
    expect(saveProgress('dorm.explore', { storage, now: 500 })).toBe(true);
    expect(loadProgress(storage)).toMatchObject({ checkpoint: 'dorm.explore', updatedAt: 500 });

    // 已损坏的进度内容按无进度处理并自愈覆盖，不抛错。
    storage.data[PROGRESS_KEY] = '{broken json';
    expect(saveProgress('cining.explore', { storage, now: 600 })).toBe(true);
    expect(loadProgress(storage)?.checkpoint).toBe('cining.explore');
  });

  it('慈宁宫 create 在 fromKunning 返回时不回写 cining.explore，保留原调用字面量契约', () => {
    const source = readFileSync('src/scenes/ch01-cining-scene.ts', 'utf8');
    const create = source.slice(source.indexOf('  protected override saveExploreCheckpoint(): void {'), source.indexOf('  protected override onExploreReady(): void {'));
    expect(create).toContain("if (!this.fromKunning) saveProgress('cining.explore', { preview: this.preview });");
  });
});

describe('继续游戏的目标映射', () => {
  it('覆盖所有检查点', () => {
    const expected: Record<CheckpointId, { module: string; resume?: string }> = {
      'dorm.explore': { module: 'ch01Dorm', resume: 'explore' },
      'dorm.palace': { module: 'ch01Palace' },
      'dorm.after': { module: 'ch01Dorm', resume: 'afterBattle' },
      'ch01.complete': { module: 'ch01Dorm', resume: 'complete' },
      'kitchen.explore': { module: 'ch01Kitchen', resume: 'explore' },
      // 2026-12-19 慈宁宫计划：旧档的「第二节 完」标题继续直达慈宁宫，不再回御膳房回放收尾卡。
      'kitchen.done': { module: 'ch01Cining', resume: 'explore' },
      'cining.explore': { module: 'ch01Cining', resume: 'explore' },
      'kunning.explore': { module: 'ch01Kunning', resume: 'explore' },
      'kunning.done': { module: 'ch01Yangxin', resume: 'explore' },
      'yangxin.explore': { module: 'ch01Yangxin', resume: 'explore' },
      'yangxin.after': { module: 'ch01Dorm', resume: 'afterYangxin' },
      'yangxin.done': { module: 'ch01Dorm', resume: 'yangxinDone' },
    };
    for (const checkpoint of CHECKPOINTS) {
      const destination = continueDestination(checkpoint);
      expect(destination.module).toBe(expected[checkpoint].module);
      expect(destination.data.resume).toBe(expected[checkpoint].resume);
    }
  });
});
