import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
import {
  CINING_GATES,
  CINING_ROOM_ASCII,
  CINING_TERRAIN,
} from '../src/map/rooms/ch01-cining';
import { CINING_MAP_STANDEES } from '../src/world/cining-map.gen';
import { CINING_PUZZLE_COLORS } from '../src/world/cining-puzzles-art';

/**
 * 慈宁宫视觉复审护栏（2026-12-19）：
 * 1. 高立物不要长在可走的石面/草格上 —— 玩家不能从芦苇、牡丹、半截檐里穿过去；
 * 2. 机关石材保持暖汉白玉 / 青石色系，避免再次漂回冷灰金属质感。
 */

const key = (c: number, r: number): string => `${c},${r}`;
const tileAt = (terrain: readonly string[], c: number, r: number): string => terrain[r]?.[c] ?? '?';

const BRIDGE = new Set([...CINING_GATES.westBridge, ...CINING_GATES.eastBridge].map(([c, r]) => key(c, r)));
const GATE = new Set(
  [
    ...CINING_GATES.westDoor,
    ...CINING_GATES.eastDoor,
    ...CINING_GATES.latch,
    ...CINING_GATES.northArch,
  ].map(([c, r]) => key(c, r)),
);

const rgb = (color: number): { r: number; g: number; b: number } => ({
  r: (color >> 16) & 0xff,
  g: (color >> 8) & 0xff,
  b: color & 0xff,
});

describe('慈宁宫视觉复审 · 立物不得占可走格', () => {
  it('芦苇根格必须在水里，且避开桥面与门槛', () => {
    const reeds = CINING_MAP_STANDEES.filter((s) => s.name === 'reeds');
    expect(reeds.length).toBeGreaterThanOrEqual(6);
    for (const reed of reeds) {
      expect(tileAt(CINING_TERRAIN, reed.col, reed.row), `芦苇 ${reed.col},${reed.row} 根格`).toBe('w');
      expect(BRIDGE.has(key(reed.col, reed.row)), `芦苇 ${reed.col},${reed.row} 落在桥面`).toBe(false);
      expect(GATE.has(key(reed.col, reed.row)), `芦苇 ${reed.col},${reed.row} 落在门槛`).toBe(false);
    }
  });

  it('半截檐骑在实体宫墙下沿，不落在可走石径或机关格上', () => {
    const eaves = CINING_MAP_STANDEES.filter((s) => s.name === 'eave');
    expect(eaves.length).toBe(4);
    for (const eave of eaves) {
      const ch = CINING_ROOM_ASCII[eave.row]?.[eave.col];
      expect(ch, `半截檐 ${eave.col},${eave.row} 根格`).toBe('#');
      expect(tileAt(CINING_TERRAIN, eave.col, eave.row), `半截檐 ${eave.col},${eave.row} 地表`).toBe('x');
      expect(GATE.has(key(eave.col, eave.row)), `半截檐 ${eave.col},${eave.row} 压住机关`).toBe(false);
    }
  });

  it('牡丹/玉簪只扎根在花坛、石座或树池（#/o），草格上不再插可穿行的高花', () => {
    const tallFlowers = CINING_MAP_STANDEES.filter((s) =>
      s.name === 'hosta' || s.name === 'peony-main' || s.name === 'peony-white' || s.name === 'peony-pink',
    );
    expect(tallFlowers.length).toBeGreaterThan(0);
    for (const flower of tallFlowers) {
      const ch = CINING_ROOM_ASCII[flower.row]?.[flower.col];
      expect(['#', 'o'], `${flower.name} ${flower.col},${flower.row} 根格=${ch}`).toContain(ch);
    }
  });
});

describe('慈宁宫视觉复审 · 机关石材色系', () => {
  it('石门/石柱/狮座/水槽沿用暖汉白玉与青石，不再使用冷蓝灰金属色', () => {
    const stoneKeys = ['stoneDeep', 'stoneDark', 'stone', 'stoneLight', 'stoneHigh'] as const;
    for (const name of stoneKeys) {
      const { r, g, b } = rgb(CINING_PUZZLE_COLORS[name]);
      expect(r, `${name} 红通道应高于蓝通道`).toBeGreaterThan(b + 12);
      expect(r, `${name} 红通道应不低于绿通道`).toBeGreaterThanOrEqual(g);
    }
    const light = rgb(CINING_PUZZLE_COLORS.stoneLight);
    const high = rgb(CINING_PUZZLE_COLORS.stoneHigh);
    expect(light.r + light.g + light.b).toBeGreaterThan(380);
    expect(high.r + high.g + high.b).toBeGreaterThan(light.r + light.g + light.b);
    const moss = rgb(CINING_PUZZLE_COLORS.stoneMoss);
    expect(moss.g).toBeGreaterThan(moss.b + 12);
  });
});
