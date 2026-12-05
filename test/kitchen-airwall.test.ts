import { describe, expect, it } from 'vitest';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import { CH01_KITCHEN_VISUAL } from '../src/map/rooms/ch01-kitchen-visual.gen';

/**
 * 「空气墙」返祖护栏（2026-12-06 邮件 uid=241）。
 *
 * 御膳房是**一整张 1536×3072 的图**（`public/assets/img/map/ch01/kitchen.webp`）：
 * 墙砖由 `tools/compose-kitchen-map.py` 按 ASCII 的 `#` 铺，道具按脚本里的
 * `placements` 摆，其余全是地面纹理。碰撞却只认 `src/map/rooms/ch01-kitchen.ts` 的 ASCII。
 * 两边一旦各说各话，玩家就会撞上看不见的东西（本次用户报的就是备膳间行 17–18 的"东西长案"：
 * ASCII 里是 `o`，图里从来没画过）。
 *
 * `ch01-kitchen-visual.gen.ts` 是合成脚本顺手产出的**视觉格**快照：
 * `#` 墙砖 / `P` 道具 / `.` 地面。这里拿它和 ASCII 逐格对拍，两条硬规则：
 *   1. 挡路的格子必须有可见遮挡（墙砖或道具）——否则就是空气墙；
 *   2. 可走的格子不能画成墙砖——否则就是穿墙。
 * 改了 ASCII 却忘了重跑 `python3 tools/compose-kitchen-map.py`，这里立刻变红。
 */

const BLOCKING = new Set(['#', 'o']);
const WALKABLE = new Set(['.', '~', 'P', '=']);

/**
 * 「画着道具但脚下能走」的白名单：**不是空气墙**（不挡人），是 2.5D 道具压到行走格上的既有观感问题。
 * 列出来是为了让它不会悄悄变多：多出来的格会直接让下面的用例失败。
 */
const WALK_OVER_PROPS: readonly string[] = [
  // 灶房顶部靠墙的两件（长案 4×2 + 挂肉架 2×2）：2.5D 正面道具，比 ASCII 的墙带多探出一列。
  '8,26', '9,26', '10,26', '11,26', '18,26', '19,26',
  '8,27', '9,27', '10,27', '11,27', '18,27', '19,27',
  // 6 组灶台探进灶房的那一列（贴墙摆放，只有最靠内的一列整格落在可走区）。
  '6,29', '6,30', '25,29', '25,30',
  '6,35', '6,36', '25,35', '25,36',
  '6,40', '6,41',
  // 干草堆：ASCII 就是 `~`（可走装饰），第三幕要站进去躲。
  '4,44', '5,44', '6,44', '4,45', '5,45', '6,45', '4,46', '5,46', '6,46',
  // 柴房木箱（1×1，紧挨着已成 `o` 的筐）。
  '19,55',
];

function cellAt(grid: readonly string[], col: number, row: number): string {
  return grid[row]?.[col] ?? '?';
}

describe('ch01 kitchen: 碰撞与画面必须一致（不要空气墙）', () => {
  it('视觉格与 ASCII 同尺寸', () => {
    expect(CH01_KITCHEN_VISUAL).toHaveLength(64);
    for (const line of CH01_KITCHEN_VISUAL) expect(line).toHaveLength(32);
  });

  it('每一个挡路格在画面上都有遮挡（墙砖或道具）', () => {
    const airWalls: string[] = [];
    for (let row = 0; row < 64; row += 1) {
      for (let col = 0; col < 32; col += 1) {
        const ascii = cellAt(CH01_KITCHEN_ROOM.ascii, col, row);
        if (!BLOCKING.has(ascii)) continue;
        const visual = cellAt(CH01_KITCHEN_VISUAL, col, row);
        if (visual !== '#' && visual !== 'P') {
          airWalls.push(`(${col},${row}) ascii=${ascii} 画面=${visual}`);
        }
      }
    }
    expect(airWalls, `空气墙：挡路但画的是地面\n${airWalls.join('\n')}`).toEqual([]);
  });

  it('每一个可走格都没有被画成墙砖（不穿墙）', () => {
    const seeThrough: string[] = [];
    for (let row = 0; row < 64; row += 1) {
      for (let col = 0; col < 32; col += 1) {
        const ascii = cellAt(CH01_KITCHEN_ROOM.ascii, col, row);
        if (!WALKABLE.has(ascii)) continue;
        if (cellAt(CH01_KITCHEN_VISUAL, col, row) === '#') seeThrough.push(`(${col},${row})`);
      }
    }
    expect(seeThrough).toEqual([]);
  });

  it('「画着道具但脚下能走」只有已知这些格，不许悄悄变多', () => {
    const found: string[] = [];
    for (let row = 0; row < 64; row += 1) {
      for (let col = 0; col < 32; col += 1) {
        const ascii = cellAt(CH01_KITCHEN_ROOM.ascii, col, row);
        if (!WALKABLE.has(ascii)) continue;
        if (cellAt(CH01_KITCHEN_VISUAL, col, row) === 'P') found.push(`${col},${row}`);
      }
    }
    expect(found.sort()).toEqual([...WALK_OVER_PROPS].sort());
  });
});

describe('ch01 kitchen: 2026-12-06 空气墙修复点（防返祖）', () => {
  it('用户截图那一格（备膳间 7,21）向上是通的', () => {
    // 截图反解：玩家在 (7,21) 面朝上。修复前走两步就撞在行 18 的 `o` 上。
    for (const row of [20, 19, 18, 17, 16]) {
      expect(isWalkable(colRow(7, row)), `(${7},${row}) 应该能走`).toBe(true);
    }
  });

  it('备膳间行 17–18 的"东西长案"整段都不再挡路（图里没有它们）', () => {
    for (const row of [17, 18]) {
      for (const col of [...range(4, 10), ...range(21, 27)]) {
        expect(isWalkable(colRow(col, row)), `(${col},${row})`).toBe(true);
      }
    }
  });

  it('库房行 8–9 的 `oo..oo` 与柴房列 21 的筐不再挡路，但库房货架（列 5–6 行 5–6）仍是墙', () => {
    for (const [col, row] of [[4, 8], [5, 8], [8, 8], [9, 8], [4, 9], [5, 9], [8, 9], [9, 9], [21, 55]] as const) {
      expect(isWalkable(colRow(col, row)), `(${col},${row})`).toBe(true);
    }
    // 真墙不能顺手被改成可走：库房的 7 格宽墙带、传膳门、屏风都还在。
    for (const [col, row] of [[5, 5], [6, 5], [4, 11], [15, 1], [17, 6], [0, 0]] as const) {
      expect(isWalkable(colRow(col, row)), `(${col},${row}) 不该能走`).toBe(false);
    }
  });
});

function colRow(col: number, row: number): { col: number; row: number } {
  return { col, row };
}

function range(from: number, to: number): number[] {
  const out: number[] = [];
  for (let value = from; value <= to; value += 1) out.push(value);
  return out;
}

/** 只读 ASCII 判断可走（避免测试直接依赖 room.ts 的实现细节）。 */
function isWalkable(cell: { col: number; row: number }): boolean {
  const ascii = cellAt(CH01_KITCHEN_ROOM.ascii, cell.col, cell.row);
  return WALKABLE.has(ascii);
}