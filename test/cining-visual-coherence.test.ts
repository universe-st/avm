import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
import {
  CINING_GATES,
  CINING_PROPS,
  CINING_ROOM_ASCII,
  CINING_TERRAIN,
} from '../src/map/rooms/ch01-cining';
import { CINING_ASSET_KEYS } from '../src/assets/keys';
import { CINING_MAP_STANDEES } from '../src/world/cining-map.gen';
import { CINING_PUZZLE_COLORS } from '../src/world/cining-puzzles-art';

/**
 * 慈宁宫视觉复审护栏（2026-12-19）：
 * 1. 高立物不要长在可走的石面/草格上 —— 玩家不能从芦苇、牡丹里穿过去；
 *    半截檐屋顶拼贴按用户实机反馈整体移除，不留运行时贴图；
 * 2. 机关石材保持暖汉白玉 / 青石色系，避免再次漂回冷灰金属质感。
 *
 * 2026-12-20 邮件 258 追加：
 * 3. 残碑立物整体删除（40 处立物里 4 处），不得再出现在数据/元数据/运行期资源里；
 * 4. 花坛牡丹的花头不得超过主角头宽，整丛不得高过主角肩线太多。
 *
 * 2026-12-20 邮件 259 追加：
 * 5. 东院白石栏/望柱（rail/post）整体删除，原 8 个 `o` 挡路格改回可走 `.`；
 *    西院花障（lowwall 2 格 + hedge-h/hosta）必须保留，运行期不再发布 rail/post 贴图或资源键。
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

  it('不再保留半截檐屋顶拼贴立物与它的运行时贴图', () => {
    expect(CINING_MAP_STANDEES.some((s) => s.name === 'eave')).toBe(false);
    expect(existsSync(join(process.cwd(), 'public/assets/img/map/ch01/cining/standees/eave.webp'))).toBe(false);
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


/**
 * 主角头宽 / 肩线（设计 px）。
 *
 * 站立静态帧 `public/assets/img/character/ch01/q/zhou_q_down.png`（160×400 画布，人物高 371、
 * 底边 394）逐行量 alpha>24 的剪影：头部最宽 125 源 px（y≈71，含头顶发束），肩线在 y≈152–171。
 * 场景 `PLAYER_SCALE = 0.6138`：头宽 125×0.6138 ≈ 76.7 设计 px，肩线离脚底 (394−160)×0.6138 ≈ 143.6。
 */
const PLAYER_HEAD_W = 125 * 0.6138; // ≈ 76.7
const PLAYER_SHOULDER_H = (394 - 160) * 0.6138; // ≈ 143.6

/**
 * 每种牡丹切片「最大单朵花头宽 ÷ 切片画布宽」，由 alpha/色相分割实测（2026-12-20）：
 * peony-main 21/77、peony-pink 29/62、peony-white 26/61（源 2K 切图按 0.55 等比缩后）。
 * 切片若再被缩放，这个比例不变，护栏仍按实际显示宽换算单朵花头。
 */
const PEONY_HEAD_RATIO: Record<string, number> = {
  'peony-main': 21 / 77,
  'peony-pink': 29 / 62,
  'peony-white': 26 / 61,
};

describe('慈宁宫视觉复审 · 残碑不得回归（2026-12-20 邮件 258）', () => {
  it('CINING_PROPS 与生成元数据里不再有 stele 立物', () => {
    expect(CINING_PROPS.some((p) => (p as { kind: string }).kind === 'stele')).toBe(false);
    expect(CINING_MAP_STANDEES.some((s) => s.name === 'stele')).toBe(false);
  });

  it('`o` 挡路格都有可见道具（删石碑后不得留下只有碰撞没有画面的隐形障碍）', () => {
    const propCells = new Set(CINING_PROPS.map((p) => `${p.at[0]},${p.at[1]}`));
    const blockers: string[] = [];
    CINING_ROOM_ASCII.forEach((row, r) => {
      for (let c = 0; c < row.length; c += 1) {
        if (row[c] === 'o' && !propCells.has(`${c},${r}`)) blockers.push(`${c},${r}`);
      }
    });
    expect(blockers, `这些 o 格没有对应道具（隐形障碍）：${blockers.join(' ')}`).toEqual([]);
  });

  it('运行期不再发布 stele 贴图/资源键', () => {
    expect(existsSync(join(process.cwd(), 'public/assets/img/map/ch01/cining/standees/stele.webp'))).toBe(false);
    expect('stele' in CINING_ASSET_KEYS.map.standees).toBe(false);
    for (const file of ['src/assets/keys.ts', 'src/assets/bundles.ts']) {
      const text = readFileSync(join(process.cwd(), file), 'utf8');
      expect(text, `${file} 仍在引用 standee.stele`).not.toMatch(/standee\.stele|standees\/stele\.webp/);
    }
  });
});

describe('慈宁宫视觉复审 · 花坛牡丹不得大过主角头（2026-12-20 邮件 258）', () => {
  it('任何一朵牡丹花头都不超过主角头宽，整丛不高过肩线太多', () => {
    const peonies = CINING_MAP_STANDEES.filter((s) => s.name in PEONY_HEAD_RATIO);
    expect(peonies.length).toBeGreaterThan(0);
    for (const peony of peonies) {
      const ratio = PEONY_HEAD_RATIO[peony.name]!;
      const headW = peony.w * ratio;
      expect(headW, `${peony.name}@${peony.col},${peony.row} 花头 ${headW.toFixed(1)} 设计px`).toBeLessThanOrEqual(PLAYER_HEAD_W);
      // 「不能压过肩线太多」：整丛显示高允许略高于肩线，但不许达到主角站立身高（228）。
      expect(peony.h, `${peony.name}@${peony.col},${peony.row} 整丛高`).toBeLessThanOrEqual(PLAYER_SHOULDER_H + 8);
    }
  });
});

describe('慈宁宫视觉复审 · 东院白石栏/望柱不得回归（2026-12-20 邮件 259）', () => {
  it('东院 8 格改为可走 `.`，CINING_PROPS 只保留西院 2 格 lowwall', () => {
    for (let r = 55; r <= 56; r += 1) {
      for (let c = 36; c <= 39; c += 1) {
        expect(CINING_ROOM_ASCII[r]?.[c], `东院原白石栏 ${c},${r} 应可走`).toBe('.');
      }
    }
    const lowwalls = CINING_PROPS.filter((p) => p.kind === 'lowwall')
      .map((p) => `${p.at[0]},${p.at[1]}`)
      .sort();
    expect(lowwalls).toEqual(['7,48', '7,49']);
    for (const [c, r] of [[7, 48], [7, 49]] as const) {
      expect(CINING_ROOM_ASCII[r]?.[c], `西院花障 ${c},${r} 仍应挡路`).toBe('o');
      expect(CINING_PROPS.some((p) => p.kind === 'lowwall' && p.at[0] === c && p.at[1] === r)).toBe(true);
    }
  });

  it('CINING_PROPS 与 CINING_MAP_STANDEES 不再有 rail/post，西院绿篱保留', () => {
    for (const kind of ['rail', 'post']) {
      expect(CINING_PROPS.some((p) => (p as { kind: string }).kind === kind), `CINING_PROPS 仍有 ${kind}`).toBe(false);
      expect(CINING_MAP_STANDEES.some((s) => s.name === kind), `CINING_MAP_STANDEES 仍有 ${kind}`).toBe(false);
    }
    expect(CINING_MAP_STANDEES.some((s) => s.name === 'hedge-h')).toBe(true);
  });

  it('运行期不再发布 rail/post 贴图、资源键与 catalog 条目', () => {
    for (const name of ['rail', 'post']) {
      expect(existsSync(join(process.cwd(), `public/assets/img/map/ch01/cining/standees/${name}.webp`)), `${name}.webp 仍存在`).toBe(false);
      expect(name in CINING_ASSET_KEYS.map.standees, `keys.ts 仍有 standees.${name}`).toBe(false);
    }
    for (const file of ['src/assets/keys.ts', 'src/assets/bundles.ts']) {
      const text = readFileSync(join(process.cwd(), file), 'utf8');
      expect(text, `${file} 仍在引用 standee.rail/post`).not.toMatch(/standee\.(?:rail|post)\b|standees\/(?:rail|post)\.webp/);
    }
    const catalog = readFileSync(join(process.cwd(), 'src/assets/catalog.gen.json'), 'utf8');
    expect(catalog, 'catalog.gen.json 仍登记 rail/post 贴图').not.toMatch(/standees\/(?:rail|post)\.webp/);
  });
});
