import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

/**
 * 邮件 uid=283（2026-12-26）「这里石狮子的底座还是把下面屋檐盖住了」护栏。
 *
 * 根因（不是纵深顺序）：`tools/compose-cining-map.py` 的 5a 四狮基座（圆形石台 + 回纹圈）
 * 原本在 draw_walls 之后才烘焙。南侧石狮 [28,27] 的石台（源 px cx±42 / cy-30..cy+34）下缘溢进
 * row 28 墙格 [27,28]/[28,28]，把金瓦屋檐顶缘直接画成石台像素；uid=277 的 overhead 格
 * 从同一张底图裁帧重绘（depth 1363 > 石狮容器 1345、visible/alpha 正常、displayList/renderList
 * 都在石狮之后），只是把「石台压檐」的错像素又画了一遍。修法：石台先于 draw_walls 烘焙，
 * 墙格里是干净屋檐像素，overhead 格才真能把石狮底座下缘盖住。
 *
 * 本文件把三件事写实：
 * 1. 底图像素（PIL 读 webp）：terrain-3.webp 的 row 28 墙格顶部不再有石台浅色石料像素；
 * 2. 生成器顺序：四狮石台烘焙在 A.draw_walls 之前，且墙后不再重画石台；
 * 3. 真实运行时：真 CiningGarden 的 overhead 图 + 真 CiningLionVisual 容器，在 [29,28] 朝上的
 *    真实视野/探索集下，覆盖 SE 石狮底座的 overhead 格 [27,28]/[28,28] 真会显示、
 *    depth 真的大于石狮容器 depth、按 depth 排序真在石狮之后；北侧/同排无墙的另外三尊无冲突；
 *    墙在石狮北侧（row 26）时纵深仍小于石狮 → 石狮仍画在屋檐前。
 */

vi.mock('../src/ui/pixel', () => ({ setPixelTextures: vi.fn() }));
vi.mock('../src/audio/cining-sound', () => ({
  ciningSfx: { startAmbience: vi.fn(() => true), setAmbienceLevel: vi.fn(), stopAmbience: vi.fn() },
}));
vi.mock('phaser', () => ({ default: { Textures: { FilterMode: { LINEAR: 1, NEAREST: 0 } } } }));

import type Phaser from 'phaser';
import { newCiningState } from '../src/app/cining-state';
import { tileCenter } from '../src/map/core/room';
import { castVisionPolygon, facingToRadians, tilesInAmbient, tilesInPolygon } from '../src/map/core/vision';
import { CINING_POINTS, ciningRoom } from '../src/map/rooms/ch01-cining';
import { characterDepth, LAYERS } from '../src/render/layers';
import { CINING_FOG } from '../src/world/cining-fog';
import { CiningGarden } from '../src/world/cining-garden';
import { ciningPropDepth } from '../src/world/cining-garden-reveal';
import { CiningLionVisual } from '../src/world/cining-lion-art';
import {
  CINING_MAP_BLOCKS,
  CINING_MAP_OVERHEAD,
  CINING_MAP_ROWS,
  CINING_MAP_TILE,
  type CiningMapBlock,
} from '../src/world/cining-map.gen';
import { ciningOverheadCells, ciningOverheadDepth } from '../src/world/cining-overhead';

const ROOT = process.cwd();
const read = (path: string): string => readFileSync(resolve(ROOT, path), 'utf8');
const MAP_HEIGHT = CINING_MAP_ROWS * CINING_MAP_TILE;

// ------------------------------------------------------------------ 1. 底图像素（PIL 读 webp）

describe('邮件 283 · 底图墙格像素：row 28 屋檐顶部不再烘进石狮石台', () => {
  const PIXEL_SCRIPT = [
    'import json, sys',
    'from PIL import Image',
    'path, cells_json = sys.argv[1], sys.argv[2]',
    'im = Image.open(path).convert("RGB")',
    'px = im.load()',
    'out = {}',
    'for col, sx, sy in json.loads(cells_json):',
    '    pale = 0',
    '    gold = 0',
    '    for y in range(sy, sy + 14):',
    '        for x in range(sx, sx + 48):',
    '            r, g, b = px[x, y]',
    '            if min(r, g, b) >= 150 and max(r, g, b) - min(r, g, b) <= 50:',
    '                pale += 1',
    '            if r >= 140 and g >= 90 and (r - b) >= 55:',
    '                gold += 1',
    '    out[str(col)] = {"pale": pale, "gold": gold}',
    'print(json.dumps(out))',
  ].join('\n');

  it('terrain-3.webp：墙格 [27,28]/[28,28] 顶部 14 源行无石台浅色石料（旧版 [28,28] 有 208 px），且金瓦屋檐像素仍在', () => {
    const block: CiningMapBlock = CINING_MAP_BLOCKS.find(
      (b) => 28 >= b.col && 28 < b.col + b.cols && 28 >= b.row && 28 < b.row + b.rows,
    )!;
    expect(block.index).toBe(3);
    const cells = [];
    for (const col of [24, 25, 26, 27, 28]) {
      cells.push([col, (col - block.col) * 48, (28 - block.row) * 48]);
    }
    const out = JSON.parse(execFileSync('python3', ['-c', PIXEL_SCRIPT, resolve(ROOT, 'public', block.url), JSON.stringify(cells)], {
      cwd: ROOT,
      encoding: 'utf8',
    })) as Record<string, { pale: number; gold: number }>;
    // 旧版（石台烘在墙檐上）[28,28] 顶部 14 源行：pale=208、gold=77。
    // 修复后：pale ≤ 5（只剩少量抗锯齿混色），gold ≥ 200（屋檐金瓦完整可见）。
    expect(out['28']!.pale, '墙格 [28,28] 顶部仍烘进了石狮石台像素').toBeLessThanOrEqual(5);
    expect(out['28']!.gold, '墙格 [28,28] 顶部必须仍是金瓦屋檐').toBeGreaterThanOrEqual(200);
    for (const col of [24, 25, 26, 27]) {
      expect(out[String(col)]!.pale, `墙格 [${col},28] 顶部烘进了非墙像素`).toBeLessThanOrEqual(5);
    }
  });
});

// ------------------------------------------------------------------ 2. 生成器顺序

describe('邮件 283 · compose 生成器：四狮石台先于 draw_walls 烘焙', () => {
  it('四狮基座循环在 A.draw_walls 之前；draw_walls 之后不再重画石台（防回归）', () => {
    const src = read('tools/compose-cining-map.py');
    const wallCall = src.indexOf('A.draw_walls(img, walls, S, doors=skip_walls, deep=deep_walls)');
    const platformLoop = src.indexOf('for (c, r) in sorted({tuple(p) for p in points.get("lions", [])}):');
    const platformMark = src.indexOf('四狮基座：圆形石台 + 回纹圈');
    expect(wallCall).toBeGreaterThan(0);
    expect(platformMark).toBeGreaterThan(0);
    expect(platformLoop).toBeGreaterThan(0);
    expect(platformLoop).toBeLessThan(wallCall);
    // 全脚本只保留这一处石台烘焙（旧 5a 在 walls 之后的循环已删）。
    expect([...src.matchAll(/cx - 42, cy - 30, cx \+ 42, cy \+ 34/g)].length).toBe(2);
    // walls 之后（门槛石 / 装饰段）不得再出现石台椭圆绘制。
    const afterWalls = src.slice(wallCall);
    expect(afterWalls).not.toContain('cx - 42, cy - 30, cx + 42, cy + 34');
  });
});

// ------------------------------------------------------------------ 3. 真实运行时 depth / 渲染顺序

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
  fillTriangle(...a: unknown[]): void; strokeTriangle(...a: unknown[]): void;
  strokeCircle(...a: unknown[]): void; lineBetween(...a: unknown[]): void;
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
  const target: { depth: number; destroyed: boolean } = { depth: 0, destroyed: false };
  let proxy: FakeGraphics;
  proxy = new Proxy(target, {
    get(t, prop): unknown {
      if (prop === 'setDepth') return (d: number) => { t.depth = d; return proxy; };
      if (prop === 'destroy') return () => { t.destroyed = true; };
      if (prop in t) return (t as Record<string, unknown>)[prop as string];
      return () => proxy;
    },
  }) as unknown as FakeGraphics;
  return proxy;
}

const textureStub = (frames: string[]) => ({
  has: (name: string) => frames.includes(name),
  add: (name: string) => { frames.push(name); },
  setFilter() {},
});

function makeGardenWorld(fog: { visible: Set<string>; explored: Set<string> }) {
  const images: FakeImage[] = [];
  const graphics: FakeGraphics[] = [];
  const frames: Array<{ name: string; x: number; y: number; w: number; h: number }> = [];
  const scene = {
    textures: {
      exists: () => true,
      get: (key: string) => ({
        has: (name: string) => frames.some((f) => f.name === `${key}:${name}`),
        add: (name: string, _source: number, x: number, y: number, w: number, h: number) => {
          frames.push({ name: `${key}:${name}`, x, y, w, h });
        },
        setFilter() {},
      }),
    },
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
    state: { lions: [0, 0, 0, 0], westDoor: true, eastDoor: true, westBridge: true, eastBridge: true, northOpen: true, completed: false, hasKey: false, cleared: [], keyDrop: null, explored: [] },
    visible: fog.visible,
    explored: fog.explored,
    visionRevision: 0,
    player: { position: { x: 29.5 * CINING_MAP_TILE, y: 28.5 * CINING_MAP_TILE } },
    reduced: false,
    preview: true,
    isWorldPaused: () => false,
    notify() {},
    changed() {},
  };
  return { ctx, images, graphics, frames };
}

/** 用真 CiningLionVisual 构造一尊石狮：只替换 Phaser 对象（容器/图像/Graphics），depth 走真代码。 */
function makeLionVisual(tile: readonly [number, number]): { depth: number; x: number; y: number; container: { visible: boolean; alpha: number } } {
  const room = ciningRoom(newCiningState());
  const base = tileCenter(room, tile[0], tile[1]);
  const container = {
    x: base.x, y: base.y, depth: 0, scale: 1, visible: false, alpha: 0, list: [] as unknown[],
    setScale(s: number) { this.scale = s; return this; },
    setDepth(d: number) { this.depth = d; return this; },
    add(children: unknown[]) { this.list.push(...children); return this; },
    setVisible(v: boolean) { this.visible = v; return this; },
    setAlpha(a: number) { this.alpha = a; return this; },
    destroy() {},
  };
  const frameList = ['0'];
  const scene = {
    textures: { get: () => textureStub(frameList) },
    add: {
      container: () => container,
      graphics: () => makeGraphics(),
      image: (_x: number, _y: number, key: string) => makeImage(key, 0, 0),
    },
  } as unknown as Phaser.Scene;
  new CiningLionVisual({
    scene,
    base,
    cell: tile,
    visible: new Set<string>(),
    explored: new Set<string>(),
    nearAndKnown: () => true,
    targetAngle: 0,
    tileSize: room.tileSize,
  } as unknown as ConstructorParameters<typeof CiningLionVisual>[0]);
  return { depth: container.depth, x: base.x, y: base.y, container };
}

/** 与 Phaser DisplayList.depthSort（StableSort by _depth）同口径：depth 升序，等 depth 保持原顺序。 */
function renderOrder(entries: ReadonlyArray<{ id: string; depth: number }>): string[] {
  return entries
    .map((e, i) => ({ ...e, i }))
    .sort((a, b) => a.depth - b.depth || a.i - b.i)
    .map((e) => e.id);
}

describe('邮件 283 · 真实运行时：SE 石狮容器 depth < 覆盖它的 overhead 格 depth，且真会显示、真排在其后', () => {
  const room = ciningRoom(newCiningState());
  const SE = CINING_POINTS.lions[2]!;
  const base = tileCenter(room, SE[0], SE[1]);
  const stand = tileCenter(room, 29, 28);

  // 与场景 updateVision 同一套真实视野函数（朝上；120° 视锥 + 2.5 格环境光）。
  const polygon = castVisionPolygon(room, stand, facingToRadians('up'), {
    fovDeg: 120,
    range: 1800,
    ambientRange: 2.5 * room.tileSize,
    rays: 96,
  });
  const visible = tilesInPolygon(room, stand, polygon.points, polygon.wallTiles);
  const explored = new Set<string>([...visible, ...tilesInAmbient(room, stand, polygon.ambient?.radius ?? 0)]);

  it('站位 [29,28] 朝上：[28,28] 在 visible、[27,28] 在 explored（overhead 两格都该显示）', () => {
    expect(SE).toEqual([28, 27]);
    expect(visible.has('28,28')).toBe(true);
    expect(visible.has('27,28')).toBe(false);
    expect(explored.has('27,28')).toBe(true);
  });

  it('真 CiningGarden + 真 CiningLionVisual：覆盖石狮底座的 [27,28]/[28,28] overhead 格 visible=true、alpha 按雾态（0.961/1）、depth 1363 > 石狮 1345，depth 排序在石狮之后', () => {
    const world = makeGardenWorld({ visible, explored });
    const garden = new CiningGarden(world.ctx as never);
    garden.update(16);
    const cells = ciningOverheadCells(CINING_MAP_OVERHEAD);
    const lion = makeLionVisual(SE);
    // 石狮容器深度 = ciningPropDepth(base.y + footY(12) * scale(1))，与 ciningOverheadDepth 同表。
    expect(lion.depth).toBe(ciningPropDepth(base.y + 12));
    expect(lion.depth).toBe(characterDepth(base.y + 12, MAP_HEIGHT));
    expect(lion.depth).toBeGreaterThanOrEqual(LAYERS.characters);
    // 须弥座 150×150 以 base 为中心：找出与它世界矩形相交的全部 overhead 格。
    const rect = { x0: base.x - 75, x1: base.x + 75, y0: base.y - 75, y1: base.y + 75 };
    const overlap = cells.filter((c) => c.x < rect.x1 && c.x + c.w > rect.x0 && c.y < rect.y1 && c.y + c.h > rect.y0);
    expect(overlap.map((c) => c.tileKey)).toEqual(['27,28', '28,28']);
    const entryAt = (tileKey: string) => {
      const cell = overlap.find((c) => c.tileKey === tileKey)!;
      const img = world.images.find((i) => i.x === cell.x && i.y === cell.y && i.depth === ciningOverheadDepth(cell.bottomY) && i.frame === cell.frame);
      expect(img, `缺真实 overhead 图像 ${tileKey}`).toBeTruthy();
      return { cell, img: img! };
    };
    const a = entryAt('27,28');
    const b = entryAt('28,28');
    for (const { cell, img } of [a, b]) {
      expect(cell.bottomY).toBe(2784);
      expect(img.depth).toBe(ciningOverheadDepth(cell.bottomY));
      expect(img.depth).toBeGreaterThan(lion.depth);
      expect(img.visible, `overhead 格 ${cell.tileKey} 在站位下必须显示`).toBe(true);
      expect(img.depth).toBeGreaterThan(1000);
      expect(img.depth).toBeLessThanOrEqual(1900);
    }
    expect(a.img.alpha).toBeCloseTo(1 - CINING_FOG.exploredAlpha, 6);
    expect(b.img.alpha).toBe(1);
    // 渲染顺序：按真实 depth 排序（Phaser DisplayList.depthSort 同口径）后，两格都在石狮容器之后。
    const order = renderOrder([
      { id: 'terrain', depth: 0 },
      { id: 'lion:SE', depth: lion.depth },
      { id: 'overhead:27,28', depth: a.img.depth },
      { id: 'overhead:28,28', depth: b.img.depth },
      { id: 'player', depth: characterDepth(stand.y, MAP_HEIGHT) },
    ]);
    expect(order.indexOf('overhead:27,28')).toBeGreaterThan(order.indexOf('lion:SE'));
    expect(order.indexOf('overhead:28,28')).toBeGreaterThan(order.indexOf('lion:SE'));
    // 不破坏合法前后关系：墙在石狮北侧（row 26 底缘 2592）时深度小于石狮 → 石狮仍画在屋檐前面。
    expect(ciningOverheadDepth(26 * CINING_MAP_TILE + CINING_MAP_TILE)).toBeLessThan(lion.depth);
    // 与 277 的机制同表：这里不是魔法 depth，差值只来自 characterDepth(bottomY) 的 y 排序。
    expect(a.img.depth).toBe(characterDepth(2784, MAP_HEIGHT));
    garden.destroy();
  });

  it('另外三尊石狮（NW/NE/SW）底座矩形不与任何墙格相交 → 无同类遮挡；只有 SE 石狮存在冲突', () => {
    const cells = ciningOverheadCells(CINING_MAP_OVERHEAD);
    for (const [i, tile] of CINING_POINTS.lions.entries()) {
      const at = tileCenter(room, tile[0], tile[1]);
      const rect = { x0: at.x - 75, x1: at.x + 75, y0: at.y - 75, y1: at.y + 75 };
      const hits = cells.filter((c) => c.x < rect.x1 && c.x + c.w > rect.x0 && c.y < rect.y1 && c.y + c.h > rect.y0);
      if (i === 2) {
        expect(hits.map((c) => c.tileKey)).toEqual(['27,28', '28,28']);
      } else {
        expect(hits.map((c) => c.tileKey), `石狮 #${i} @${tile.join(',')} 不应与墙格相交`).toEqual([]);
      }
    }
  });
});
