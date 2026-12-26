import { describe, expect, it, beforeEach } from 'vitest';
import {
  clearAllFogMemory,
  clearFogMemory,
  exploredTilesFor,
  fogMemoryFor,
  rememberFogMask,
} from '../src/world/kitchen-fog-memory';

/**
 * 探索记忆的纯逻辑护栏（2026-11-29 用户要求：战斗回来已探索的阴影不能黑回去）。
 *
 * 这里只测存储语义；「场景 create 时把遮罩贴回去」由场景侧源码护栏 +
 * `__avmKitchen().simulateBattleReturn()` 实机验证。
 */
describe('御膳房探索记忆', () => {
  beforeEach(() => {
    clearFogMemory('room.a');
    clearFogMemory('room.b');
  });

  it('同一房间永远返回同一个 tiles 引用（场景 add 即持久化）', () => {
    const first = fogMemoryFor('room.a');
    const second = fogMemoryFor('room.a');
    expect(second.tiles).toBe(first.tiles);
    first.tiles.add('3,4');
    expect(exploredTilesFor('room.a').has('3,4')).toBe(true);
  });

  it('不同房间互不影响', () => {
    fogMemoryFor('room.a').tiles.add('1,1');
    expect(exploredTilesFor('room.b').size).toBe(0);
  });

  it('clear 清空格集合与遮罩像素', () => {
    const memory = fogMemoryFor('room.a');
    memory.tiles.add('5,5');
    rememberFogMask('room.a', { width: 2, height: 2 } as unknown as ImageData);
    expect(memory.mask).not.toBeNull();
    clearFogMemory('room.a');
    expect(exploredTilesFor('room.a').size).toBe(0);
    expect(fogMemoryFor('room.a').mask).toBeNull();
  });

  it('rememberFogMask 覆盖旧值（每轮 shutdown 都会更新）', () => {
    rememberFogMask('room.a', { width: 1, height: 1 } as unknown as ImageData);
    const next = { width: 3, height: 3 } as unknown as ImageData;
    rememberFogMask('room.a', next);
    expect(fogMemoryFor('room.a').mask).toBe(next);
    // 传 null 可以显式清掉像素（保留格集合）
    rememberFogMask('room.a', null);
    expect(fogMemoryFor('room.a').mask).toBeNull();
  });

  it('clearAllFogMemory 清掉所有房间（新周目不继承上一周目的探索记忆）', () => {
    fogMemoryFor('room.a').tiles.add('3,4');
    fogMemoryFor('room.b').tiles.add('5,6');
    rememberFogMask('room.a', { width: 1, height: 1 } as unknown as ImageData);
    clearAllFogMemory();
    expect(exploredTilesFor('room.a').size).toBe(0);
    expect(exploredTilesFor('room.b').size).toBe(0);
    expect(fogMemoryFor('room.a').mask).toBeNull();
  });
});
