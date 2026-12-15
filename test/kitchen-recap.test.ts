import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseProgress, saveProgress, serializeProgress } from '../src/app/progress';
import { createSaveData, parseSave, serializeSave } from '../src/app/save/schema';
import {
  discoveredOnFailure, newlySpotted, newKitchenRecap, readKitchenRecap, recapRows,
} from '../src/story/kitchen-recap';

const sample = () => ({ ...newKitchenRecap(), exp: 92, battles: 2, ambushes: 3, tray: true,
  discoveries: 1, exploreMs: 60_001.75 });

describe('D07 御膳房本节回顾', () => {
  it('新的旅程无所得，端盘只作剧情记录，显示六项且不评分', () => {
    expect(recapRows(newKitchenRecap()).at(-1)).toEqual(['获得物品', '无']);
    expect(recapRows(sample())).toEqual([
      ['探索耗时', '01:00'], ['获得经验', '+92'], ['战斗次数', '2 次'],
      ['成功偷袭', '3 次'], ['被发现', '1 次'], ['获得物品', '黄金脆皮鸡（剧情）'],
    ]);
    expect(recapRows({ ...sample(), exploreMs: 3_601_999 })[0]).toEqual(['探索耗时', '60:01']);
  });

  it('不把连续的疑心、追击、被喊来的追兵算作重复发现', () => {
    expect(newlySpotted('patrol', 'suspicious')).toBe(false);
    expect(newlySpotted('suspicious', 'patrol')).toBe(false);
    expect(newlySpotted('patrol', 'chase')).toBe(true);
    expect(newlySpotted('suspicious', 'chase')).toBe(true);
    expect(newlySpotted('chase', 'chase')).toBe(false);
    expect(newlySpotted('suspicious', 'suspicious')).toBe(false);
    expect(newlySpotted('search', 'chase')).toBe(true);
    expect(newlySpotted('return', 'patrol')).toBe(false);
  });

  it('追踪暴露计次，预览失败和两次接话超时不算', () => {
    expect(discoveredOnFailure({ spotter: 'oldKen' })).toBe(true);
    expect(discoveredOnFailure('gate')).toBe(true);
    expect(discoveredOnFailure('disguise')).toBe(true);
    expect(discoveredOnFailure('missed')).toBe(false);
    expect(discoveredOnFailure('preview')).toBe(false);
  });

  it('手动档保留小数毫秒与部分记录标记，读档不会引用存档对象', () => {
    const recap = { ...sample(), partial: true };
    const save = createSaveData({ slot: 1, module: 'ch01Kitchen', objective: '传膳门', bgmId: null,
      dorm: { talkedZheng: true, phoneFound: true }, player: { x: 450, y: 600, facing: 'up' },
      kitchenRecap: recap, now: 123 });
    recap.battles++;
    const result = parseSave(serializeSave(save), 1);
    expect(result.ok && result.save.kitchenRecap).toEqual({ ...sample(), partial: true });
    const old = parseSave(JSON.stringify({ ...save, kitchenRecap: { exp: -3 } }), 1);
    expect(old.ok && old.save.kitchenRecap).toBeUndefined();
  });

  it('继续回放完成快照，旧档不捏造历史，寝室不带上一本节记录', () => {
    expect(parseProgress(serializeProgress('kitchen.done', 100, sample()))?.kitchenRecap).toEqual(sample());
    expect(parseProgress(serializeProgress('kitchen.done', 100))?.kitchenRecap).toBeUndefined();
    expect(parseProgress(serializeProgress('dorm.explore', 100, sample()))?.kitchenRecap).toBeUndefined();
    expect(readKitchenRecap({ ...sample(), exp: 0.5 })).toEqual({});
    expect(readKitchenRecap({ ...sample(), exploreMs: Infinity })).toEqual({});
    expect(readKitchenRecap({ ...sample(), tray: 'true' })).toEqual({});
  });

  it('预览回顾不覆盖正式检查点', () => {
    let writes = 0;
    const storage = { getItem: () => null, removeItem: () => {}, setItem: () => { writes++; } };
    expect(saveProgress('kitchen.done', { preview: true, storage, kitchenRecap: sample() })).toBe(false);
    expect(writes).toBe(0);
  });

  it('结算与变身只在各自幂等闩之后计数，失败续接与重开分离', () => {
    const kitchen = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');
    const battle = readFileSync('src/scenes/battle-ch01-scene.ts', 'utf8');
    expect(battle).toMatch(/if \(this.battleSettled\) return;[\s\S]*?this.kitchenRecap.battles\+\+;\s*this.kitchenRecap.exp \+= result.expGained/);
    expect(kitchen).toMatch(/this.transformedIntoMai = true;\s*this.recap.ambushes\+\+/);
    expect(kitchen).toMatch(/this.removeClearedEnemy\(target\);\s*this.recap.ambushes\+\+/);
    expect(kitchen).toMatch(/this.haystackReady = false;\s*this.recap.ambushes\+\+/);
    expect(kitchen).toMatch(/failureStreak: failure.streak,\s*kitchenRecap: this.recap/);
    expect(kitchen).toContain("retry: 'explore', preview: this.preview, kitchenRecap: newKitchenRecap()");
  });
});
