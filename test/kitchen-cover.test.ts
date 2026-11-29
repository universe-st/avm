import { describe, expect, it } from 'vitest';
import {
  SNEAK_COVER_ENTER_TILES,
  SNEAK_COVER_KEEP_TILES,
  canKeepSneak,
  canStartSneak,
  nearestCoverDistanceTiles,
} from '../src/map/core/cover';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import { tileCenter } from '../src/map/core/room';

const room = CH01_KITCHEN_ROOM;
const at = (col: number, row: number) => tileCenter(room, col, row);

describe('贴墙潜行', () => {
  it('空旷走道里不许潜行', () => {
    // 灶房中央走道：左右各有 9 格以上到墙。
    expect(canStartSneak(room, at(15, 30))).toBe(false);
    expect(canStartSneak(room, at(15, 20))).toBe(false);
  });

  it('贴着墙/柜子时可以潜行', () => {
    // 灶房西侧靠墙走道（col 6，左边 col 5 是墙）。
    expect(nearestCoverDistanceTiles(room, at(6, 30))).toBeLessThan(SNEAK_COVER_ENTER_TILES);
    expect(canStartSneak(room, at(6, 30))).toBe(true);
    // 屏风东侧（col 18 row 6，左边 col 17 是屏风/墙）。
    expect(canStartSneak(room, at(18, 6))).toBe(true);
  });

  it('矮案台不算掩体（只认挡视线的 #）', () => {
    // 灶台群中间：row 33 的 col 8-11 是 o，周围没有 #。
    expect(nearestCoverDistanceTiles(room, at(13, 33))).toBeGreaterThan(SNEAK_COVER_KEEP_TILES);
  });

  it('进入阈值严于保持阈值（贴墙转身不会反复切潜行）', () => {
    expect(SNEAK_COVER_ENTER_TILES).toBeLessThan(SNEAK_COVER_KEEP_TILES);
    // 离开墙边（4 格）时，无论是否已经在潜行都必须起身。
    expect(canKeepSneak(room, at(10, 30), true)).toBe(false);
    expect(canKeepSneak(room, at(10, 30), false)).toBe(false);
    // 贴墙时两种阈值都成立。
    expect(canKeepSneak(room, at(6, 30), true)).toBe(true);
    expect(canKeepSneak(room, at(6, 30), false)).toBe(true);
  });
});