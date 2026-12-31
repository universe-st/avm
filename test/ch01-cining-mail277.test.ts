import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

/**
 * 邮件 uid=277（2026-12-25）慈宁宫六项修改护栏：
 * 1. G2 沉桥可见区触发（纯函数在 ch01-cining-guide.test.ts 同测）；
 * 2. 开幕剧情刺杀后 10 秒玩法层太监善变（非花身份、不落盘、HUD 名牌「太监」）；
 * 3. 金吾卫善变中 mirror-rejected 放行 G3-W（场景源码护栏在 ch01-cining-guide.test.ts）；
 * 4. G7 等四狮转向动画完全落位（CiningLionTurn.settled / CiningPuzzles.lionsSettled）；
 * 5. 屋檐/墙体 overhead 纵深机制与问题位置回归；
 * 6. 已探索雾 exploredAlpha 曾按本邮件降为 0.039；2026-12-31 邮件 uid=291 先恢复 0.20，再按用户追加反馈调到 0.40（见 cining-fog.test.ts）。
 */

vi.mock('../src/ui/pixel', () => ({ setPixelTextures: vi.fn() }));
vi.mock('../src/audio/cining-sound', () => ({
  ciningSfx: { startAmbience: vi.fn(() => true), setAmbienceLevel: vi.fn(), stopAmbience: vi.fn() },
}));
vi.mock('phaser', () => ({ default: { Textures: { FilterMode: { LINEAR: 1, NEAREST: 0 } } } }));

import { CiningGarden } from '../src/world/cining-garden';
import {
  CINING_MAP_BLOCKS,
  CINING_MAP_OVERHEAD,
  CINING_MAP_TILE,
  type CiningMapOverhead,
} from '../src/world/cining-map.gen';
import {
  CINING_GATES,
  CINING_POINTS,
  CINING_ROOM,
  CINING_ROOM_ASCII,
  CINING_TERRAIN,
  ciningRoom,
} from '../src/map/rooms/ch01-cining';
import { newCiningState } from '../src/app/cining-state';
import { tileCenter } from '../src/map/core/room';
import {
  CINING_FLOWER_ID,
  CINING_STORY_EUNUCH_ID,
  ciningDisguiseDisplayLabel,
} from '../src/map/core/cining-enemy-roles';
import { disguiseActive, disguiseIsFlower, startDisguise, tickDisguise } from '../src/map/core/cining-enemy-rules';
import { nextCiningGuide } from '../src/story/ch01-cining-guide';
import { CINING_FOG, ciningFogAlpha } from '../src/world/cining-fog';
import { ciningPropDepth } from '../src/world/cining-garden-reveal';
import { characterDepth, LAYERS } from '../src/render/layers';
import {
  CINING_OVERHEAD_MAP_HEIGHT,
  ciningOverheadCovers,
  ciningOverheadCells,
  ciningOverheadDepth,
  ciningOverheadReveal,
  ciningOverheadTileKeys,
} from '../src/world/cining-overhead';
import { CiningLionTurn, LION_TURN } from '../src/world/cining-lion-turn';

const ROOT = process.cwd();
const read = (path: string): string => readFileSync(resolve(ROOT, path), 'utf8');
const strip = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

function block(source: string, start: string, end: string): string {
  const at = source.indexOf(start);
  expect(at, `missing block start: ${start}`).toBeGreaterThanOrEqual(0);
  const stop = source.indexOf(end, at);
  expect(stop, `missing block end: ${end}`).toBeGreaterThan(at);
  return source.slice(at, stop);
}

const GARDEN_SRC = read('src/world/cining-garden.ts');
const FIELD_GARDEN_SRC = read('src/explore/features/garden/field-garden.ts');
const OVERHEAD_SRC = read('src/world/cining-overhead.ts');
const ENEMIES_SRC = read('src/explore/features/enemies/field-enemies.ts');
const SCENE_ONLY = read('src/scenes/ch01-cining-scene.ts');
const SCENE_BASE = read('src/explore/explore-scene.ts');
// 公共 HUD/对话 plumbing 已迁入 ExploreScene；护栏跨两份文件断言。
const SCENE_SRC = `${SCENE_ONLY}\n${SCENE_BASE}`;
const PUZZLES_SRC = read('src/world/cining-puzzles.ts');
const LION_ART_SRC = read('src/world/cining-lion-art.ts');

// ------------------------------------------------------------------ 第 5 条 · overhead 契约

describe('邮件 277 第 5 条 · 慈宁宫屋檐/墙体 overhead 纵深契约', () => {
  it('CINING_MAP_OVERHEAD：源矩形/世界矩形/底缘一致、互不重叠、都在底图块内，且只覆盖真实墙格', () => {
    // 合并成 55 段（同一列范围的连续墙行段向下合并、跨底图块切开），够小以常驻运行期。
    expect(CINING_MAP_OVERHEAD.length).toBeGreaterThan(40);
    expect(CINING_MAP_OVERHEAD.length).toBeLessThanOrEqual(80);
    const covered = new Map<string, CiningMapOverhead>();
    for (const run of CINING_MAP_OVERHEAD) {
      const blockMeta = CINING_MAP_BLOCKS[run.index]!;
      expect(run.key, `run ${run.index} key`).toBe(blockMeta.key);
      // 底图块源图 48px/格（1152×864），世界设计像素 96px/格。
      expect(run.sx).toBeGreaterThanOrEqual(0);
      expect(run.sy).toBeGreaterThanOrEqual(0);
      expect(run.sx + run.sw).toBeLessThanOrEqual(blockMeta.w);
      expect(run.sy + run.sh).toBeLessThanOrEqual(blockMeta.h);
      expect(run.sw).toBe(run.cols * 48);
      expect(run.w).toBe(run.cols * CINING_MAP_TILE);
      expect(run.h % CINING_MAP_TILE).toBe(0);
      expect(run.sh).toBe(run.h / 2);
      expect(run.x).toBe(run.col * CINING_MAP_TILE);
      expect(run.y).toBe(run.row * CINING_MAP_TILE);
      expect(run.bottomY).toBe(run.y + run.h);
      // 块归属与源偏移对拍：块 24 列 × 18 行，索引 = 块行*2 + 块列。
      const blockRow = Math.floor(run.row / 18);
      const blockCol = Math.floor(run.col / 24);
      expect(run.index).toBe(blockRow * 2 + blockCol);
      expect(run.cols).toBeLessThanOrEqual(24);
      expect(run.row + run.h / CINING_MAP_TILE).toBeLessThanOrEqual((blockRow + 1) * 18);
      expect(run.sx).toBe((run.col - blockCol * 24) * 48);
      expect(run.sy).toBe((run.row - blockRow * 18) * 48);
      // 不跨出门/桥/拱门等动态空格，只覆盖底图里真的画成墙的格。
      const rows = run.h / CINING_MAP_TILE;
      for (let dr = 0; dr < rows; dr += 1) {
        for (let dc = 0; dc < run.cols; dc += 1) {
          const col = run.col + dc;
          const row = run.row + dr;
          const key = `${col},${row}`;
          expect(covered.has(key), `overhead 重叠覆盖 ${key}`).toBe(false);
          covered.set(key, run);
          const isWall = CINING_TERRAIN[row]?.[col] === 'x' || CINING_ROOM_ASCII[row]?.[col] === '#';
          expect(isWall, `overhead 覆盖了非墙格 ${key}（terrain=${CINING_TERRAIN[row]?.[col]} ascii=${CINING_ROOM_ASCII[row]?.[col]}）`).toBe(true);
        }
      }
    }
    for (const key of ['latch', 'northArch', 'westDoor', 'eastDoor', 'westBridge', 'eastBridge'] as const) {
      for (const [col, row] of CINING_GATES[key]) {
        expect(covered.has(`${col},${row}`), `门/桥格 ${key} ${col},${row} 不应有 overhead`).toBe(false);
      }
    }
    expect(covered.size).toBeGreaterThan(1000);
    // 问题位置附近的墙格确实在 overhead 里。
    for (const [col, row] of [[24, 28], [28, 28], [20, 29], [30, 29], [16, 29]] as const) {
      expect(covered.has(`${col},${row}`), `墙格 ${col},${row} 未被 overhead 覆盖`).toBe(true);
    }
  });

  it('ciningOverheadDepth 与 ciningPropDepth / characterDepth 同一张表；越靠南（y 越大）越晚画', () => {
    expect(CINING_OVERHEAD_MAP_HEIGHT).toBe(72 * 96);
    for (const y of [0, 384, 1345, 2640, 2652, 2784, 2900, 2976, 5000, 6912]) {
      expect(ciningOverheadDepth(y)).toBe(characterDepth(y, CINING_OVERHEAD_MAP_HEIGHT));
      expect(ciningOverheadDepth(y)).toBe(ciningPropDepth(y));
      expect(ciningOverheadDepth(y)).toBeGreaterThanOrEqual(LAYERS.characters);
      expect(ciningOverheadDepth(y)).toBeLessThanOrEqual(1900);
    }
    expect(ciningOverheadDepth(2640)).toBeLessThan(ciningOverheadDepth(2784));
    expect(ciningOverheadCovers(2652, 2784)).toBe(true);
    expect(ciningOverheadCovers(2900, 2784)).toBe(false);
  });

  it('问题位置回归：SE 石狮 [28,27] 底座与墙行 28 屋檐像素重叠 → 屋檐按同表纵深盖住底座；SW 石狮 [20,27] 南侧墙行同理', () => {
    const room = ciningRoom(newCiningState());
    const lionDepth = (tile: readonly [number, number]): number => {
      const at = tileCenter(room, tile[0], tile[1]);
      // CiningLionVisual：容器在 base，footY=12，深度 ciningPropDepth(base.y + footY)。
      return ciningPropDepth(at.y + 12);
    };
    expect(CINING_POINTS.lions[2]).toEqual([28, 27]);
    expect(CINING_POINTS.lions[3]).toEqual([20, 27]);
    // 须弥座 150×150（CiningLionVisual pedestal.setDisplaySize(150,150)）以 base 为中心。
    const seCenter = tileCenter(room, 28, 27);
    const seRect = { x0: seCenter.x - 75, x1: seCenter.x + 75, y0: seCenter.y - 75, y1: seCenter.y + 75 };
    const seOverlaps = CINING_MAP_OVERHEAD.filter(
      (run) => run.x < seRect.x1 && run.x + run.w > seRect.x0 && run.y < seRect.y1 && run.y + run.h > seRect.y0,
    );
    expect(seOverlaps.length, 'SE 石狮底座必须与墙行 28 的屋檐像素重叠（问题复现前提）').toBeGreaterThan(0);
    expect(seOverlaps.some((run) => run.row === 28 && run.col <= 28 && run.col + run.cols > 28)).toBe(true);
    for (const run of seOverlaps) {
      expect(ciningOverheadDepth(run.bottomY), `SE 石狮 vs overhead run @${run.col},${run.row}`).toBeGreaterThan(lionDepth([28, 27]));
      expect(ciningOverheadCovers(seCenter.y + 12, run.bottomY)).toBe(true);
    }
    // SW 石狮 [20,27] 正南墙行（row 29，col 20 是墙）：石狮深度小于屋檐底缘，底座溢出像素被屋檐遮住。
    const swRun = CINING_MAP_OVERHEAD.find(
      (run) => run.row <= 29 && run.row + run.h / CINING_MAP_TILE > 29 && run.col <= 20 && run.col + run.cols > 20,
    );
    expect(swRun, 'SW 石狮南侧 row 29 墙行应被 overhead 覆盖').toBeTruthy();
    expect(ciningOverheadDepth(swRun!.bottomY)).toBeGreaterThan(lionDepth([20, 27]));
  });

  it('overhead 雾三态与立物/石狮同源：unknown 隐藏、explored = 1 − fog alpha、visible 全亮', () => {
    const run = { col: 24, row: 28, cols: 5, h: CINING_MAP_TILE };
    const keys = ciningOverheadTileKeys(run);
    expect(keys).toEqual(['24,28', '25,28', '26,28', '27,28', '28,28']);
    const unknown = ciningOverheadReveal(keys, new Set(), new Set());
    expect(unknown).toMatchObject({ state: 'unknown', alpha: 0, visible: false });
    const explored = ciningOverheadReveal(keys, new Set(), new Set(['27,28']));
    expect(explored.state).toBe('explored');
    expect(explored.visible).toBe(true);
    expect(explored.alpha).toBeCloseTo(1 - ciningFogAlpha('explored'), 12);
    expect(explored.alpha).toBeCloseTo(1 - CINING_FOG.exploredAlpha, 12);
    expect(explored.alpha).toBeCloseTo(0.6, 12);
    const visible = ciningOverheadReveal(keys, new Set(['28,28']), new Set(['27,28']));
    expect(visible).toMatchObject({ state: 'visible', alpha: 1, visible: true });
    // 合并成多行的段也要能把整段格列出来（每行 cols 个 key）。
    const tall = ciningOverheadTileKeys({ col: 0, row: 0, cols: 2, h: 2 * CINING_MAP_TILE });
    expect(tall).toEqual(['0,0', '1,0', '0,1', '1,1']);
  });
});

// ------------------------------------------------------------------ 第 5 条 · CiningGarden 运行时（假场景）

interface FakeImage {
  x: number; y: number; key: string; frame: unknown; alpha: number; visible: boolean; depth: number; scale: number;
  originX: number; originY: number; displayW: number; displayH: number; destroyed: boolean;
  setOrigin(x: number, y: number): FakeImage;
  setDisplaySize(w: number, h: number): FakeImage;
  setDepth(d: number): FakeImage;
  setAlpha(a: number): FakeImage;
  setVisible(v: boolean): FakeImage;
  setScale(s: number): FakeImage;
  setTexture(k: string): FakeImage;
  setY(y: number): FakeImage;
  setPosition(x: number, y: number): FakeImage;
  setRotation(r: number): FakeImage;
  setFrame(f: number): FakeImage;
  setFlipX(v: boolean): FakeImage;
  destroy(): void;
}
interface FakeGraphics {
  depth: number; destroyed: boolean;
  setDepth(d: number): FakeGraphics;
  clear(): void; lineStyle(...a: unknown[]): void; fillStyle(...a: unknown[]): void;
  beginPath(): void; moveTo(...a: unknown[]): void; lineTo(...a: unknown[]): void; strokePath(): void;
  strokeRect(...a: unknown[]): void; fillRect(...a: unknown[]): void;
  save(): void; restore(): void; translateCanvas(...a: unknown[]): void; rotateCanvas(...a: unknown[]): void; fillEllipse(...a: unknown[]): void;
  destroy(): void;
}
function makeImage(key: string, x: number, y: number, frame?: unknown): FakeImage {
  const img: FakeImage = {
    x, y, key, frame, alpha: 1, visible: true, depth: 0, scale: 1, originX: 0.5, originY: 0.5, displayW: 0, displayH: 0, destroyed: false,
    setOrigin(ox, oy) { img.originX = ox; img.originY = oy; return img; },
    setDisplaySize(w, h) { img.displayW = w; img.displayH = h; return img; },
    setDepth(d) { img.depth = d; return img; },
    setAlpha(a) { img.alpha = a; return img; },
    setVisible(v) { img.visible = v; return img; },
    setScale(s) { img.scale = s; return img; },
    setTexture(k) { img.key = k; return img; },
    setY(yy) { img.y = yy; return img; },
    setPosition(xx, yy) { img.x = xx; img.y = yy; return img; },
    setRotation(r) { (img as unknown as { rotation: number }).rotation = r; return img; },
    setFrame(f) { (img as unknown as { frame: number }).frame = f; return img; },
    setFlipX(v) { (img as unknown as { flipped: boolean }).flipped = v; return img; },
    destroy() { img.destroyed = true; },
  };
  return img;
}
function makeGraphics(): FakeGraphics {
  const g: FakeGraphics = {
    depth: 0, destroyed: false,
    setDepth(d) { g.depth = d; return g; },
    clear() {}, lineStyle() {}, fillStyle() {}, beginPath() {}, moveTo() {}, lineTo() {}, strokePath() {}, strokeRect() {}, fillRect() {}, save() {}, restore() {}, translateCanvas() {}, rotateCanvas() {}, fillEllipse() {},
    destroy() { g.destroyed = true; },
  };
  return g;
}
function makeGardenWorld() {
  const images: FakeImage[] = [];
  const graphics: FakeGraphics[] = [];
  const frames: Array<{ name: string; x: number; y: number; w: number; h: number }> = [];
  const textureName = (key: string): { has(n: string): boolean; add(n: string, source: number, x: number, y: number, w: number, h: number): void; setFilter(): void } => ({
    has: (name: string) => frames.some((f) => f.name === `${key}:${name}`),
    add: (name, _source, x, y, w, h) => { frames.push({ name: `${key}:${name}`, x, y, w, h }); },
    setFilter() {},
  });
  const scene = {
    textures: { exists: () => true, get: (key: string) => textureName(key) },
    add: {
      image: (x: number, y: number, key: string, frame?: unknown) => {
        const i = makeImage(key, x, y, frame);
        images.push(i);
        return i;
      },
      graphics: () => { const g = makeGraphics(); graphics.push(g); return g; },
    },
  };
  const ctx = {
    scene,
    state: { lions: [0, 0, 0, 0], westDoor: false, eastDoor: false, westBridge: false, eastBridge: false, northOpen: false, completed: false, hasKey: false, cleared: [], keyDrop: null, explored: [] },
    visible: new Set<string>(),
    explored: new Set<string>(),
    visionRevision: 0,
    player: { position: { x: 24.5 * CINING_MAP_TILE, y: 66.5 * CINING_MAP_TILE } },
    reduced: false,
    preview: true,
    isWorldPaused: () => false,
    notify() {},
    changed() {},
  };
  return { ctx, images, graphics, frames };
}

describe('邮件 277 第 5 条 · CiningGarden overhead 层落地', () => {
  it('CINING_MAP_OVERHEAD 展开为逐墙格裁帧（不新增资源）并按 ciningOverheadDepth 进入角色纵深带；初始全隐', () => {
    const { ctx, images, frames } = makeGardenWorld();
    const garden = new CiningGarden(ctx as never);
    const cells = ciningOverheadCells(CINING_MAP_OVERHEAD);
    expect(cells.length).toBe(1652);
    expect(new Set(cells.map((c) => c.tileKey)).size).toBe(cells.length);
    // 合并段元数据仍是 55 段；运行期一格一张（48×48 源像素 → 96×96 设计 px）。
    expect(CINING_MAP_OVERHEAD.length).toBe(55);
    const overheadKeys = new Set(CINING_MAP_OVERHEAD.map((run) => run.key));
    const overheadImages = images.filter((img) => img.depth >= LAYERS.characters && overheadKeys.has(img.key));
    expect(overheadImages.length).toBe(cells.length);
    // 每格都登记了 48×48 裁切帧，且帧矩形与元数据一致（不依赖新增图片资源）。
    for (const cell of cells) {
      const frame = frames.find((f) => f.name === `${cell.key}:${cell.frame}`);
      expect(frame, `缺裁切帧 ${cell.key} ${cell.frame}`).toBeTruthy();
      expect(frame).toMatchObject({ x: cell.sx, y: cell.sy, w: 48, h: 48 });
      expect(cell.frame).toBe(`overhead-${cell.sx}-${cell.sy}`);
    }
    for (const cell of cells) {
      const img = overheadImages.find((i) => i.x === cell.x && i.y === cell.y);
      expect(img, `缺 overhead 图像 @${cell.col},${cell.row}`).toBeTruthy();
      expect(img!.depth).toBe(ciningOverheadDepth(cell.bottomY));
      expect(img!.displayW).toBe(96);
      expect(img!.displayH).toBe(96);
      expect(img!.originX).toBe(0);
      expect(img!.originY).toBe(0);
      expect(img!.visible).toBe(false);
      expect(img!.alpha).toBe(0);
    }
    const dbg = garden.debug() as Record<string, number>;
    expect(dbg.overheadRuns).toBe(55);
    expect(dbg.overheadCells).toBe(cells.length);
    expect(dbg.overheadUnknown).toBe(cells.length);
    expect(dbg.overheadPasses).toBe(1);
  });

  it('雾三态按格收敛：只探索 [27,28] 只点亮这一格（不点亮同段 5 格墙，不穿雾）；进入视野 → alpha 1；静止不重算；destroy 清理', () => {
    const { ctx, images } = makeGardenWorld();
    const garden = new CiningGarden(ctx as never);
    const overheadKeys = new Set(CINING_MAP_OVERHEAD.map((run) => run.key));
    const overheadImages = images.filter((img) => img.depth >= LAYERS.characters && overheadKeys.has(img.key));
    const cellAt = (col: number, row: number) => overheadImages.find((i) => i.x === col * CINING_MAP_TILE && i.y === row * CINING_MAP_TILE)!;
    // 同一合并段 row 28 cols 24–28 的墙格（[24,28] 与 [27,28] 同段）。
    expect(CINING_MAP_OVERHEAD.some((run) => run.row === 28 && run.col <= 24 && run.col + run.cols > 28)).toBe(true);
    const img24 = cellAt(24, 28);
    const img28 = cellAt(27, 28);
    const img29 = cellAt(28, 28);
    expect(img28).toBeTruthy();
    expect(img24).toBeTruthy();
    // 只探索 (27,28)：只有这一格墙可见（explored 淡出），同段 [24,28] 与其余墙格仍隐藏（按格雾态，不穿雾）。
    ctx.explored.add('27,28');
    ctx.visionRevision += 1;
    garden.update(16);
    expect(img28.visible).toBe(true);
    expect(img28.alpha).toBeCloseTo(1 - CINING_FOG.exploredAlpha, 6);
    expect(img28.alpha).toBeCloseTo(0.6, 6);
    expect(overheadImages.filter((i) => i.visible).length).toBe(1);
    expect(img24.visible).toBe(false);
    expect(img29.visible).toBe(false);
    // 当前视野内含 (28,28) → 这一格 alpha 1，前一格仍 explored 0.6。
    ctx.visible.add('28,28');
    ctx.visionRevision += 1;
    garden.update(16);
    expect(img28.visible).toBe(true);
    expect(img28.alpha).toBeCloseTo(0.6, 6);
    expect(img29.visible).toBe(true);
    expect(img29.alpha).toBe(1);
    expect(overheadImages.filter((i) => i.visible).length).toBe(2);
    // 静止：revision/explored/玩家格不变时不再重算。
    const passes = (garden.debug() as Record<string, number>).overheadPasses;
    for (let i = 0; i < 20; i += 1) garden.update(16);
    expect((garden.debug() as Record<string, number>).overheadPasses).toBe(passes);
    garden.destroy();
    garden.destroy();
    expect(overheadImages.every((i) => i.destroyed)).toBe(true);
    expect((garden.debug() as Record<string, number>).overheadCells).toBe(0);
    expect((garden.debug() as Record<string, number>).overheadUnknown).toBe(0);
  });

  it('源码护栏：构造期 buildOverhead、每帧 syncOverhead；overhead 模块不写死雾数值/魔法 depth', () => {
    const gardenCode = strip(GARDEN_SRC);
    expect(gardenCode).toContain('ciningOverheadCells(CINING_MAP_OVERHEAD)');
    expect(gardenCode).toContain('ciningOverheadDepth(');
    expect(gardenCode).toContain('ciningOverheadReveal');
    // 唯一实现 FieldGarden：构造期 buildOverhead、每帧 syncOverhead，按 entry.bottomY 取纵深、按 cells 聚合雾态。
    const fieldCode = strip(FIELD_GARDEN_SRC);
    expect(fieldCode).toContain('this.buildOverhead();');
    expect(fieldCode).toContain('this.syncOverhead();');
    expect(fieldCode).toContain('def.depth(entry.bottomY)');
    expect(fieldCode).toContain('overheadReveal(entry.entry.cells, visible, explored)');
    const overheadCode = strip(OVERHEAD_SRC);
    expect(overheadCode).toContain('characterDepth(bottomY, mapHeight)');
    expect(overheadCode).toContain('ciningRevealFromState');
    expect(overheadCode).not.toMatch(/0\.(?:13|26|39|87|961)\b/);
    expect(overheadCode).not.toMatch(/setDepth\(\s*\d/);
  });
});

// ------------------------------------------------------------------ 第 2/4 条 · 纯逻辑 + 源码护栏

describe('邮件 277 第 2 条 · 开幕剧情 10 秒太监善变', () => {
  it('身份是 story:eunuch（不是花身份），HUD 显示「太监」，运行时状态不进存档字段', () => {
    expect(CINING_STORY_EUNUCH_ID).toBe('story:eunuch');
    expect(CINING_STORY_EUNUCH_ID).not.toBe(CINING_FLOWER_ID);
    const state = startDisguise(CINING_STORY_EUNUCH_ID, 'eunuch');
    expect(disguiseIsFlower(state, CINING_FLOWER_ID)).toBe(false);
    expect(state.remainingMs).toBe(10_000);
    expect(ciningDisguiseDisplayLabel(CINING_STORY_EUNUCH_ID, CINING_ROOM.patrols ?? [])).toBe('太监');
    // 存档快照没有 disguise 字段（变身纯运行时；读档/返场/重进不恢复、不重复触发）。
    expect(newCiningState()).not.toHaveProperty('disguise');
    expect(newCiningState()).not.toHaveProperty('disguiseId');
  });

  it('enemies 暴露 beginStoryEunuchDisguise（不带掌花标记）；只有 finishOpening 调它一次', () => {
    const enemiesCode = strip(ENEMIES_SRC);
    expect(enemiesCode).toContain('beginStoryEunuchDisguise(): boolean {');
    expect(enemiesCode).toContain('this.beginDisguiseIdentity(CINING_STORY_EUNUCH_ID, \'eunuch\', null);');
    expect(enemiesCode).toContain('private beginDisguiseIdentity(id: string, kind: CiningEnemyKind, markerRole: \'flower\' | null): void {');
    // flowerIdentity 只认 CINING_FLOWER_ID（story:eunuch 为 false）。
    expect(enemiesCode).toContain('return disguiseIsFlower(this.disguise, CINING_FLOWER_ID);');
    const finish = block(SCENE_SRC, '  protected override finishOpening(reason:', '  /** 销毁全部过场对象与延时器');
    expect(finish).toContain('this.enemies?.beginStoryEunuchDisguise();');
    // 全场景唯一调用点：读档/战斗返场/预览 explore 不走 finishOpening，不会重复赐予。
    expect([...SCENE_SRC.matchAll(/beginStoryEunuchDisguise\(/g)].length).toBe(1);
    expect(finish.indexOf('resumeAfterReturn(REENTRY_GRACE_MS)')).toBeLessThan(finish.indexOf('beginStoryEunuchDisguise()'));
    // HUD 仍只消费 enemies.disguiseLabel（不写内部 id）与 restore 入口。
    expect(SCENE_SRC).toContain('this.disguiseName.value = enemies.disguiseLabel ?? \'\';');
    expect(SCENE_SRC).toContain('if (this.enemies.restoreDisguise()) return;');
    expect(ENEMIES_SRC).toContain('get attackSlot(): AttackSlotMode {');
  });
});

describe('邮件 277 第 4 条 · CiningLionTurn.settled / CiningPuzzles.lionsSettled', () => {
  const stepMs = LION_TURN.stepMs;

  it('转向途中 settled=false、到点落位 settled=true；reduced 瞬间落位；flowing 仍要求对齐', () => {
    const turn = new CiningLionTurn();
    turn.setState(0, false);
    expect(turn.settled).toBe(true);
    turn.rotateTo(1, true, false);
    expect(turn.settled).toBe(false);
    expect(turn.flowing).toBe(false);
    turn.update(stepMs / 2, false);
    expect(turn.settled).toBe(false);
    expect(turn.flowing).toBe(false);
    turn.update(stepMs / 2, false);
    expect(turn.settled).toBe(true);
    expect(turn.flowing).toBe(true);
    // 错位方向转完：settled=true 但 flowing=false。
    turn.rotateTo(2, false, false);
    expect(turn.settled).toBe(false);
    turn.update(stepMs, false);
    expect(turn.settled).toBe(true);
    expect(turn.flowing).toBe(false);
    // reduced / 读档瞬时落位：同拍即可触发。
    turn.rotateTo(3, true, true);
    expect(turn.settled).toBe(true);
    expect(turn.flowing).toBe(true);
    // setState（读档/进场景恢复）直接落位。
    turn.setState(1, true);
    expect(turn.settled).toBe(true);
    expect(turn.flowing).toBe(true);
  });

  it('CiningLionVisual / CiningPuzzles 暴露 settled/lionsSettled（四狮全部落位才为真）', () => {
    expect(strip(LION_ART_SRC)).toContain('get settled(): boolean {\n    return this.turn.settled;\n  }');
    const puzzlesCode = strip(PUZZLES_SRC);
    expect(puzzlesCode).toContain('get lionsSettled(): boolean {');
    expect(puzzlesCode).toContain('return this.lions.every((lion) => lion.settled);');
    const flush = block(SCENE_SRC, '  protected override flushGuideTriggers(): void {', '  /**\n   * 播一段引导对话');
    expect(flush).toContain('lionsSettled: this.puzzles?.lionsSettled ?? true');
  });
});

// 防未使用变量告警：Puzzles 源码里注入的符号均已在上面断言使用。
void ENEMIES_SRC;

// ------------------------------------------------------------------ 邮件 280 · 善变不再阻塞引导触发

describe('邮件 280 · 善变状态不再阻塞引导触发（开局 story:eunuch 善变中 G1 立即触发）', () => {
  it('纯逻辑：story:eunuch 善变中走到 row<=66 立即给出 G1；未 tick（对话冻结世界）不扣秒、恢复后从剩余继续倒数', () => {
    const started = startDisguise(CINING_STORY_EUNUCH_ID, 'eunuch');
    expect(started.remainingMs).toBe(10_000);
    // 善变计时只在 tickDisguise（世界推进段）里扣；对话期间不调用 → 剩余毫秒冻结不动。
    expect(started.remainingMs).toBe(10_000);
    const afterWalk = tickDisguise(started, 1200);
    expect(afterWalk.remainingMs).toBe(8_800);
    // 剩余 8.8 秒（仍在善变）走到 G1 触发区 row 66：立即给出 G1，不等变回本体。
    expect(nextCiningGuide(newCiningState(), { col: 24, row: 66 }, CINING_STORY_EUNUCH_ID)?.id).toBe('g1');
    expect(disguiseActive(afterWalk)).toBe(true);
    // 对话结束后继续倒数：8799ms 后剩 1ms 仍在善变，再 1ms 到点回到无善变。
    const almost = tickDisguise(afterWalk, 8_799);
    expect(almost.remainingMs).toBe(1);
    expect(disguiseActive(almost)).toBe(true);
    const expired = tickDisguise(almost, 1);
    expect(disguiseActive(expired)).toBe(false);
    expect(expired.enemyId).toBeNull();
    // 其它善变（金吾卫 / 掌花太监身份）同样不阻塞 G1 起步提示。
    expect(nextCiningGuide(newCiningState(), { col: 24, row: 66 }, 'guard.west')?.id).toBe('g1');
    expect(nextCiningGuide(newCiningState(), { col: 24, row: 66 }, CINING_FLOWER_ID)?.id).toBe('g1');
  });

  it('场景源码护栏：canPlayGuide 不读 disguiseId / 无 allowDisguise；观景与瞬时被拒事件同口径；对话分支早于 enemies.update', () => {
    const can = block(SCENE_SRC, '  private canPlayGuide(', '  /**\n   * 引导触发收敛');
    expect(can).not.toContain('disguiseId');
    expect(can).not.toContain('allowDisguise');
    expect(can).toContain('enemies.busy || enemies.underWatch');
    const flush = block(SCENE_SRC, '  protected override flushGuideTriggers(): void {', '  /**\n   * 播一段引导对话');
    expect(flush).not.toContain('canPlayGuide(true)');
    expect(flush).not.toContain('allowDisguise');
    expect(flush).toContain('if (!this.canPlayGuide()) return;');
    const play = block(SCENE_SRC, '  private playObservation(): void {', '  // ------------------------------------------------------------------ 对话面板');
    expect(play).toContain('if (!this.canPlayGuide()) return;');
    expect(play).not.toContain('allowDisguise');
    // 对话打开时 update() 在 `if (this.dialogue)` 分支提前 return，到不了 `enemies.update(delta)` → 变身倒计时冻结。
    const update = block(SCENE_SRC, '  override update(_time: number, delta: number): void {', '  // ------------------------------------------------------------------ 上下文回调');
    expect(update.indexOf('if (this.dialogue) {')).toBeGreaterThan(0);
    expect(update.indexOf('if (this.dialogue) {')).toBeLessThan(update.indexOf('this.updateActorModules(delta);'));
    const actors = block(SCENE_SRC, '  protected override updateActorModules(delta: number): void {', '  protected override updateWorldModules(');
    expect(actors).toContain('this.enemies?.update(delta);');
  });
});
