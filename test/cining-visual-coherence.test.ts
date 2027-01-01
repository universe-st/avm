import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
import {
  CINING_GATES,
  CINING_PROPS,
  CINING_ROOM_ASCII,
  CINING_TERRAIN,
  CINING_TREES,
} from '../src/map/rooms/ch01-cining';
import { CINING_ASSET_KEYS } from '../src/assets/keys';
import { CINING_MAP_SILK_ANCHORS, CINING_MAP_STANDEES, CINING_MAP_TREES } from '../src/world/cining-map.gen';
import { ciningPropDepth } from '../src/world/cining-garden-reveal';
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
      // 2026-12-29：坤宁宫设计需要「残碑」立物（key `img.map.ch01.kunning.standee.stele`，
      // 文件在 `map/ch01/kunning/standees/stele.webp`），本护栏只针对慈宁宫资源。
      expect(text, `${file} 仍在引用慈宁宫 standee.stele`).not.toMatch(
        /cining\.standee\.stele|cining\/standees\/stele\.webp/,
      );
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
  it('东院 8 格改为可走 `.`，CINING_PROPS 只保留西院 1 格 lowwall（[7,49]；[7,48] 按邮件 uid=281 打开）', () => {
    for (let r = 55; r <= 56; r += 1) {
      for (let c = 36; c <= 39; c += 1) {
        expect(CINING_ROOM_ASCII[r]?.[c], `东院原白石栏 ${c},${r} 应可走`).toBe('.');
      }
    }
    const lowwalls = CINING_PROPS.filter((p) => p.kind === 'lowwall')
      .map((p) => `${p.at[0]},${p.at[1]}`)
      .sort();
    // 邮件 uid=281：绿篱/玉簪贴图锚在下方、只覆盖 row 49（及 row 48 底部）；[7,48] 的 `o` 是看不见的空气墙，已删。
    expect(lowwalls).toEqual(['7,49']);
    expect(CINING_ROOM_ASCII[48]?.[7], '西院原空气墙 [7,48] 应可走').toBe('.');
    expect(CINING_ROOM_ASCII[49]?.[7], '西院花障 [7,49] 仍应挡路').toBe('o');
    expect(CINING_PROPS.some((p) => p.kind === 'lowwall' && p.at[0] === 7 && p.at[1] === 48)).toBe(false);
    expect(CINING_PROPS.some((p) => p.kind === 'lowwall' && p.at[0] === 7 && p.at[1] === 49)).toBe(true);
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

/**
 * 2026-12-20 邮件 270：石灯显示宽高减半（164×280 → 82×140 设计 px）。
 * 根底锚点 x/y、锚定格 col/row 与按 y 的深度必须保持；石灯仍是 ASCII `o` 挡路格，不改通行。
 * 探针按半尺寸 alpha 预计算（每座只剩锚定格 3 行 3 格），白雾三态逻辑不变。
 */
const LANTERN_EXPECTED = [
  { x: 528, y: 2996, col: 5, row: 31, prop: [5, 30] },
  { x: 1008, y: 5972, col: 10, row: 62, prop: [10, 61] },
  { x: 1008, y: 6644, col: 10, row: 69, prop: [10, 68] },
  { x: 1296, y: 2132, col: 13, row: 22, prop: [13, 21] },
  { x: 3408, y: 2132, col: 35, row: 22, prop: [35, 21] },
  { x: 3696, y: 5972, col: 38, row: 62, prop: [38, 61] },
  { x: 3696, y: 6644, col: 38, row: 69, prop: [38, 68] },
  { x: 3888, y: 3092, col: 40, row: 32, prop: [40, 31] },
  // 2027-01-01 两宫补景轮：北庭院后夹道 +2（中轴两侧墙垛）、北夹道 +2（北拱门两侧）→ 共 12 座。
  { x: 1872, y: 1172, col: 19, row: 12, prop: [19, 11] },
  { x: 2064, y: 596, col: 21, row: 6, prop: [21, 5] },
  { x: 2256, y: 1172, col: 23, row: 12, prop: [23, 11] },
  { x: 2544, y: 596, col: 26, row: 6, prop: [26, 5] },
] as const;
/** 82×140 显示时的石灯 alpha 探针（相对锚定格行偏移；8 座同图同锚点小数位，权重一致）。 */
const LANTERN_PROBES = [
  { dRow: -1, weight: 0.533 },
  { dRow: 0, weight: 0.12 },
  { dRow: -2, weight: 0.053 },
] as const;

describe('慈宁宫视觉复审 · 石灯显示宽高减半（2026-12-20 邮件 270）', () => {
  it('12 座石灯全部 w=82 h=140、key 一致且不翻转；根底锚点/锚定格/深度逐处不变', () => {
    const lanterns = CINING_MAP_STANDEES.filter((s) => s.name === 'lantern');
    expect(lanterns).toHaveLength(12);
    expect(lanterns.every((s) => s.key === CINING_ASSET_KEYS.map.standees.lantern)).toBe(true);
    expect(lanterns.every((s) => s.flip === false)).toBe(true);
    const actual = lanterns
      .map((s) => ({ x: s.x, y: s.y, col: s.col, row: s.row, w: s.w, h: s.h, depth: ciningPropDepth(s.y) }))
      .sort((a, b) => a.x - b.x || a.y - b.y);
    const expected = LANTERN_EXPECTED
      .map((e) => ({ x: e.x, y: e.y, col: e.col, row: e.row, w: 82, h: 140, depth: ciningPropDepth(e.y) }))
      .sort((a, b) => a.x - b.x || a.y - b.y);
    expect(actual).toEqual(expected);
    expect(new Set(lanterns.map((s) => `${s.w}x${s.h}`))).toEqual(new Set(['82x140']));
    // 深度固定值（1000 + round(y/6912*900)）：与减半前逐座一致。
    expect([...new Set(lanterns.map((s) => ciningPropDepth(s.y)))].sort((a, b) => a - b)).toEqual([1078, 1153, 1278, 1390, 1403, 1778, 1865]);
  });

  it('探针按半尺寸 alpha 重算：每座仅锚定格（同列）3 行 3 格，不再越到左右列/更远行', () => {
    const lanterns = CINING_MAP_STANDEES.filter((s) => s.name === 'lantern');
    for (const lantern of lanterns) {
      expect(lantern.probes, `石灯@${lantern.x},${lantern.y}`).toHaveLength(LANTERN_PROBES.length);
      for (const want of LANTERN_PROBES) {
        const hit = lantern.probes.find((p) => p.col === lantern.col && p.row === lantern.row + want.dRow);
        expect(hit, `石灯@${lantern.col},${lantern.row} 缺探针 (${lantern.col},${lantern.row + want.dRow})`).toBeTruthy();
        expect(hit!.weight).toBeCloseTo(want.weight, 3);
      }
      // 旧 164×280 的 9 格探针包含左右列（col±1）与更远行（row-3）；缩小后不得残留。
      expect(lantern.probes.every((p) => p.col === lantern.col)).toBe(true);
      expect(lantern.probes.every((p) => p.row >= lantern.row - 2 && p.row <= lantern.row)).toBe(true);
      expect(lantern.probes.some((p) => p.col !== lantern.col || p.row < lantern.row - 2 || p.row > lantern.row)).toBe(false);
    }
  });

  it('石灯不是碰撞体、只靠 o 格挡路：12 个道具格仍为 o，CINING_PROPS 与立物数量一一对应', () => {
    const propCells = CINING_PROPS.filter((p) => p.kind === 'lantern').map((p) => `${p.at[0]},${p.at[1]}`).sort();
    expect(propCells).toEqual(LANTERN_EXPECTED.map((e) => `${e.prop[0]},${e.prop[1]}`).sort());
    expect(propCells).toHaveLength(12);
    for (const [c, r] of LANTERN_EXPECTED.map((e) => e.prop)) {
      expect(CINING_ROOM_ASCII[r]?.[c], `石灯格 ${c},${r} 应保持 o（挡路不挡视线）`).toBe('o');
    }
    expect(CINING_MAP_STANDEES.filter((s) => s.name === 'lantern')).toHaveLength(propCells.length);
    // 立物元数据里不出现碰撞字段；通行/碰撞相关源码只读 ASCII / CINING_PROPS，不读 standee.w/h。
    const gardenSrc = readFileSync(join(process.cwd(), 'src/explore/features/garden/field-garden.ts'), 'utf8');
    expect(gardenSrc).toContain('.setDisplaySize(meta.w, meta.h)');
    expect(gardenSrc).not.toMatch(/canStandAt|passable|collision|blocked/i);
  });

  it('唯一真值生成器：lantern 0.5 显示倍率、探针按倍率缩 alpha、底图接触影同比缩小；素材保持 82×140', () => {
    const script = readFileSync(join(process.cwd(), 'tools/compose-cining-map.py'), 'utf8');
    expect(script).toMatch(/STANDEE_DISPLAY_FACTOR\s*=\s*\{\s*"lantern":\s*0\.5,\s*\}/);
    expect(script).toContain('alpha_src = alpha_src.resize((aw, ah), Image.LANCZOS)');
    expect(script).toContain('A.draw_contact_shadow(img, cx + 4 * lantern_factor, cy + 34, 26 * lantern_factor, 10 * lantern_factor, alpha=88)');
    // 2027-01-01 补景轮：显式显示尺寸表 PROP_DISPLAY_SIZE + 默认「源图 ×2」两条路径都写入唯一 w_disp/h_disp。
    expect(script).toContain('w_disp, h_disp = aw * 2, ah * 2');
    expect(script).toContain('PROP_DISPLAY_SIZE');
    // 不重切、不重生成石灯素材：public 下 webp 仍是 82×140（显示 1× 源图）。
    const asset = readFileSync(join(process.cwd(), 'public/assets/img/map/ch01/cining/standees/lantern.webp'));
    expect(asset.toString('ascii', 0, 4)).toBe('RIFF');
    expect(asset.toString('ascii', 8, 12)).toBe('WEBP');
    const chunk = asset.toString('ascii', 12, 16);
    let dims: { width: number; height: number } | null = null;
    if (chunk === 'VP8L') {
      const bits = asset.readUInt32LE(21);
      dims = { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    } else if (chunk === 'VP8X') {
      dims = { width: 1 + (asset.readUIntLE(24, 3) & 0xffffff), height: 1 + (asset.readUIntLE(27, 3) & 0xffffff) };
    } else if (chunk === 'VP8 ') {
      dims = { width: asset.readUInt16LE(26) & 0x3fff, height: asset.readUInt16LE(28) & 0x3fff };
    }
    expect(dims).toEqual({ width: 82, height: 140 });
    // 生成物注释与数值同步（防止只手改生成物被重跑覆盖）。
    const gen = readFileSync(join(process.cwd(), 'src/world/cining-map.gen.ts'), 'utf8');
    expect(gen).toContain('STANDEE_DISPLAY_FACTOR 0.5 倍率 = 1× 源图 82×140');
    expect((gen.match(/name: "lantern",[^\n]+?w: 82, h: 140/g) ?? []).length).toBe(12);
  });
});

/**
 * 2026-12-20 邮件 272：海棠树（西院盛花 tree-bloom、东院枯枝 tree-bare）右侧树冠被旧切片窗口
 * （宽 940、cx 466/424 → 右界 936/894）裁成一条竖直切边。
 * 现按「真实根脚中心 460/452 + 完整 bbox + 两侧透明余量」宽窗 1080 重切：
 * tree-bloom 384×304（显示 768×608）、tree-bare 388×304（显示 776×608）——两株显示高仍 608、
 * 右缘最外 alpha>16 内容列距边界 11/12px（≥9 整列 alpha==0）；重跑 compose 只改两株树的
 * w/h 与探针（地形/水面/红绸/存档缩略图字节不变）。
 * 判定唯一源：`python3 tools/slice-cining-materials.py --check [--selftest] --json`（只读不写）。
 */
const ROOT = process.cwd();
const TREE_SLICE_TOOL = join(ROOT, 'tools/slice-cining-materials.py');
const TREE_SOURCE_CANDIDATES = [
  join(process.env.HOME ?? '', '.dsh', 'game-material-master', 'image-jobs', 'imxublcu3c851eb', 'out', 'img-00.png'),
  join(ROOT, '.evidence', 'cining-polish', 'garden', 'assets-src', 'sheet-B-standees.png'),
];
const treeSourceAvailable = TREE_SOURCE_CANDIDATES.some((p) => existsSync(p));

interface TreeSliceCheck {
  ok: boolean;
  sourceChecked: boolean;
  failures: string[];
  selftest: Record<string, { oldEdgeMargin: { left: number; right: number }; flaggedByGuard: boolean }> | null;
  trees: Record<string, {
    sliceSize: [number, number];
    runtimeSize: [number, number];
    outputBbox16: [number, number, number, number];
    edgeMargin: { left: number; right: number; top: number; rightAlpha16: number };
    runtimeEdgeMargin: { left: number; right: number; rightAlpha16: number };
    sourceAlphaMatch?: boolean;
    source?: {
      bbox16: number[]; rootCx: number; crop: number[];
      marginL: number; marginR: number; marginTop: number;
      oldRight: number; oldRightColAlpha16: number; recoveredAlpha16: number;
      belowBaselineAlpha16: number; expectedOutputSize: number[];
    };
    probes: { col: number; row: number; weight: number }[];
    probeCoverage: { solidPixels: number; coveredByProbes: number; all: number; rightQuarterPixels: number; rightQuarterCovered: number; rightQuarter: number };
  }>;
}

let cachedTreeCheck: TreeSliceCheck | null = null;
function treeSliceCheck(): TreeSliceCheck {
  if (!cachedTreeCheck) {
    let out = '';
    try {
      out = execFileSync('python3', [TREE_SLICE_TOOL, '--check', ...(treeSourceAvailable ? ['--selftest'] : []), '--json'], { cwd: ROOT, encoding: 'utf8' });
    } catch (error) {
      // 非 0 退出时 stdout 仍有 JSON 体检结果；交给下面的断言逐条报红
      out = String((error as { stdout?: string })?.stdout ?? '');
    }
    cachedTreeCheck = JSON.parse(out.trim().split('\n').at(-1) ?? '{}') as TreeSliceCheck;
  }
  return cachedTreeCheck;
}

describe('慈宁宫视觉复审 · 海棠树右侧树冠不得被裁断（2026-12-20 邮件 272）', () => {
  it('两株树切片/运行时 webp 右缘留透明余量，完整树冠与源图逐像素 alpha 一致；旧窄窗会被护栏判红', () => {
    const check = treeSliceCheck();
    expect(check.failures).toEqual([]);
    expect(check.ok).toBe(true);
    const bloom = check.trees['tree-bloom']!;
    const bare = check.trees['tree-bare']!;
    expect(bloom.sliceSize).toEqual([384, 304]);
    expect(bare.sliceSize).toEqual([388, 304]);
    expect(bloom.runtimeSize).toEqual(bloom.sliceSize);
    expect(bare.runtimeSize).toEqual(bare.sliceSize);
    for (const [name, tree] of [['tree-bloom', bloom], ['tree-bare', bare]] as const) {
      // 右缘：最右 ≥8 整列 alpha==0；alpha>16 内容列距右边界 ≥10px（旧切片为 0 列、切边在最后一列）
      expect(tree.edgeMargin.right, `${name} 透明列数`).toBeGreaterThanOrEqual(8);
      expect(tree.edgeMargin.rightAlpha16, `${name} alpha>16 右缘余量`).toBeGreaterThanOrEqual(10);
      expect(tree.runtimeEdgeMargin.right, `${name} 运行时 webp 透明列数`).toBeGreaterThanOrEqual(8);
      expect(tree.outputBbox16[2], `${name} 主体右缘`).toBeLessThanOrEqual(tree.sliceSize[0] - 1 - 8);
      expect(tree.outputBbox16[3], `${name} 底部仍切在原基线`).toBe(tree.sliceSize[1] - 1);
      expect(tree.outputBbox16[1], `${name} 顶部不触边`).toBeGreaterThanOrEqual(4);
      expect(tree.probes.length).toBeGreaterThan(0);
      expect(tree.probeCoverage.all, `${name} 探针覆盖全冠`).toBeGreaterThanOrEqual(0.97);
    }
    expect(bloom.edgeMargin.rightAlpha16).toBe(11);
    expect(bare.edgeMargin.rightAlpha16).toBe(12);
    expect(bloom.probeCoverage.rightQuarter).toBe(1);
    expect(bare.probeCoverage.rightQuarter).toBeGreaterThanOrEqual(0.97);
    if (treeSourceAvailable) {
      expect(check.sourceChecked).toBe(true);
      const sb = bloom.source!;
      const sb2 = bare.source!;
      // 源图 sheet-B 左上/右上格完整树冠 bbox（alpha>16）与真实根脚中心
      expect(sb.bbox16).toEqual([56, 99, 967, 950]);
      expect(sb2.bbox16).toEqual([60, 110, 959, 945]);
      expect(sb.rootCx).toBe(460);
      expect(sb2.rootCx).toBe(452);
      expect(sb.crop).toEqual([-80, 82, 1000, 938]);
      expect(sb2.crop).toEqual([-88, 92, 992, 938]);
      expect(sb.marginR).toBe(32);
      expect(sb2.marginR).toBe(32);
      expect(sb.marginL).toBeGreaterThanOrEqual(24);
      expect(sb2.marginL).toBeGreaterThanOrEqual(24);
      expect(sb.belowBaselineAlpha16).toBe(737);
      expect(sb2.belowBaselineAlpha16).toBe(335);
      // 旧窗口右界之外的右侧树冠/花枝：盛花 1736 个、枯枝 803 个 alpha>16 像素被旧脚本裁掉，现已完整收回
      expect(sb.oldRight).toBe(936);
      expect(sb2.oldRight).toBe(894);
      expect(sb.oldRightColAlpha16).toBe(92);
      expect(sb2.oldRightColAlpha16).toBe(36);
      expect(sb.recoveredAlpha16).toBe(1736);
      expect(sb2.recoveredAlpha16).toBe(803);
      expect(bloom.sourceAlphaMatch).toBe(true);
      expect(bare.sourceAlphaMatch).toBe(true);
      // 反向自检：旧窗口（cx 466/424、宽 940）输出的右缘透明列数为 0，会被护栏判红
      expect(check.selftest!['tree-bloom']!.oldEdgeMargin.right).toBe(0);
      expect(check.selftest!['tree-bare']!.oldEdgeMargin.right).toBe(0);
      expect(check.selftest!['tree-bloom']!.flaggedByGuard).toBe(true);
      expect(check.selftest!['tree-bare']!.flaggedByGuard).toBe(true);
    }
  });

  it('gen 两株树 w/h、锚点、翻转、深度与探针同切片重算一致，右侧新增树冠格被探针覆盖', () => {
    const check = treeSliceCheck();
    const expected = {
      'tree-bloom': { w: 768, h: 608, x: 816, y: 5253, col: 8, row: 54, flip: false, depth: 1684, maxCol: 12 },
      'tree-bare': { w: 776, h: 608, x: 4176, y: 5445, col: 43, row: 56, flip: true, depth: 1709, maxCol: 46 },
    } as const;
    for (const name of ['tree-bloom', 'tree-bare'] as const) {
      const meta = CINING_MAP_STANDEES.find((s) => s.name === name)!;
      const exp = expected[name];
      expect(meta, `缺 ${name} 立物`).toBeTruthy();
      expect(meta.key).toBe(CINING_ASSET_KEYS.map.standees[name === 'tree-bloom' ? 'treeBloom' : 'treeBare']);
      expect({ w: meta.w, h: meta.h, x: meta.x, y: meta.y, col: meta.col, row: meta.row, flip: meta.flip })
        .toEqual({ w: exp.w, h: exp.h, x: exp.x, y: exp.y, col: exp.col, row: exp.row, flip: exp.flip });
      expect(ciningPropDepth(meta.y)).toBe(exp.depth);
      // 显示高仍 = fit_height 304 源px × 2；显示宽 = 切片宽 × 2；显示包围盒不越出 48×72 地图
      expect(meta.h).toBe(304 * 2);
      expect(meta.w).toBe(check.trees[name]!.sliceSize[0] * 2);
      expect(meta.x - meta.w / 2).toBeGreaterThanOrEqual(0);
      expect(meta.x + meta.w / 2).toBeLessThanOrEqual(48 * 96);
      expect(meta.y - meta.h).toBeGreaterThanOrEqual(0);
      expect(meta.y).toBeLessThanOrEqual(72 * 96);
      // 探针逐格等于切片重算（与 compose add_standee 同一口径）
      expect(meta.probes).toEqual(check.trees[name]!.probes);
      expect(Math.max(...meta.probes.map((p) => p.col))).toBe(exp.maxCol);
    }
    const bloom = CINING_MAP_STANDEES.find((s) => s.name === 'tree-bloom')!;
    const bare = CINING_MAP_STANDEES.find((s) => s.name === 'tree-bare')!;
    // 新增的右侧树冠探针（旧窗口切掉的区域）
    expect(bloom.probes.find((p) => p.col === 12 && p.row === 51)?.weight).toBeCloseTo(0.123, 3);
    expect(bloom.probes.find((p) => p.col === 11 && p.row === 51)?.weight).toBeCloseTo(0.831, 3);
    expect(bloom.probes.find((p) => p.col === 11 && p.row === 50)?.weight).toBeCloseTo(0.57, 3);
    expect(bare.probes.find((p) => p.col === 46 && p.row === 53)?.weight).toBeCloseTo(0.096, 3);
    expect(bare.probes.find((p) => p.col === 45 && p.row === 53)?.weight).toBeCloseTo(0.273, 3);
    // 最多 36 格、按权重降序
    expect(bloom.probes.length).toBe(36);
    expect(bare.probes.length).toBe(28);
    for (const list of [bloom.probes, bare.probes]) {
      for (let i = 1; i < list.length; i += 1) expect(list[i - 1]!.weight).toBeGreaterThanOrEqual(list[i]!.weight);
    }
  });

  it('两株树设计定位/红绸锚点不变，生成器与切片脚本保留宽窗与不触边断言（不得退回窄窗）', () => {
    expect(CINING_TREES.map((t) => `${t.id}:${t.at.join(',')}:${t.state}`)).toEqual(['tree.west:8,54:bloom', 'tree.east:43,56:bare']);
    expect(CINING_MAP_TREES.map((t) => `${t.id}:${t.col},${t.row}:${t.x},${t.y}`)).toEqual(['tree.west:8,54:816,5253', 'tree.east:43,56:4176,5445']);
    expect(CINING_MAP_SILK_ANCHORS.map((a) => `${a.id}:${a.x},${a.y}:${a.kind}`)).toEqual(['tree.west:968,4941:bloom', 'tree.east:4020,5153:bare']);
    const sliceScript = readFileSync(join(ROOT, 'tools/slice-cining-materials.py'), 'utf8');
    expect(sliceScript).toContain('TREE_CROP_WIDTH = 1080');
    expect(sliceScript).toContain('TREE_MIN_SIDE_MARGIN_SRC = 24');
    expect(sliceScript).toContain('TREE_MIN_EDGE_MARGIN_OUT = 8');
    expect(sliceScript).toContain('assert margin_r >= TREE_MIN_SIDE_MARGIN_SRC');
    expect(sliceScript).toContain('assert right_clear >= TREE_MIN_EDGE_MARGIN_OUT');
    expect(sliceScript).not.toMatch(/crop_centered_x\(tl, 466, 82, 938, 940\)/);
    expect(sliceScript).not.toMatch(/crop_centered_x\(tr, 424, 92, 938, 940\)/);
    const compose = readFileSync(join(ROOT, 'tools/compose-cining-map.py'), 'utf8');
    expect(compose).toContain('add_standee("tree-bloom" if state == "bloom" else "tree-bare", cx, cy, flip=flip_tree)');
    const gen = readFileSync(join(ROOT, 'src/world/cining-map.gen.ts'), 'utf8');
    expect(gen).toMatch(/name: "tree-bloom",[^\n]*w: 768, h: 608/);
    expect(gen).toMatch(/name: "tree-bare",[^\n]*w: 776, h: 608/);
  });
});
