import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CINING_ASSET_KEYS,
  SAVE_THUMB_KEYS,
} from '../src/assets/keys';
import { BUNDLES, collectAssets } from '../src/assets/bundles';
import { CINING_WATER_LAYERS } from '../src/world/cining-water';
import { LAYERS } from '../src/render/layers';
import { CINING_ROOM_ASCII, CINING_TERRAIN, CINING_TREES, CINING_GATES } from '../src/map/rooms/ch01-cining';
import * as CINING_MAP from '../src/world/cining-map.gen';
import { gardenTerrainBlocksFromGrid } from '../src/explore/features/garden/garden-types';
import {
  CINING_MAP_BLOCKS,
  CINING_MAP_COLS,
  CINING_MAP_PETAL_SOURCES,
  CINING_MAP_ROWS,
  CINING_MAP_SILK,
  CINING_MAP_SILK_ANCHORS,
  CINING_MAP_TERRAIN,
  CINING_MAP_TILE,
  CINING_MAP_TREES,
  CINING_MAP_WATER_RECTS,
} from '../src/world/cining-map.gen';

const ROOT = process.cwd();
const PUBLIC = join(ROOT, 'public');
const GARDEN_SRC = readFileSync(join(ROOT, 'src/world/cining-garden.ts'), 'utf8');
const MAP_SRC = readFileSync(join(ROOT, 'src/world/cining-map.gen.ts'), 'utf8');
/** 去掉注释后的运行时源码：纪律断言只看真实代码，不误伤说明里的文件名/字眼。 */
const GARDEN_CODE = GARDEN_SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const FIELD_GARDEN_SRC = readFileSync(join(ROOT, 'src/explore/features/garden/field-garden.ts'), 'utf8');
const FIELD_GARDEN_CODE = FIELD_GARDEN_SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

function webpSize(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 30 || buffer.toString('ascii', 0, 4) !== 'RIFF') return null;
  if (buffer.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buffer.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return {
      width: 1 + (buffer.readUIntLE(24, 3) & 0xffffff),
      height: 1 + (buffer.readUIntLE(27, 3) & 0xffffff),
    };
  }
  if (chunk === 'VP8 ') {
    return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === 'VP8L') {
    const bits = buffer.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return null;
}

const urlOf = (key: string): string | undefined =>
  collectAssets(['ch01.cining', 'battle.cining']).find((asset) => asset.key === key)?.url;

describe('C6 慈宁宫宫苑底图：生成元数据与 C1 网格同源', () => {
  it('8 块 24×18 格分块，单块源图 1152×864（< 2048 纹理上限），按 96 设计 px/格整数 2× 显示', () => {
    expect(CINING_MAP_BLOCKS.length).toBe(8);
    expect(CINING_MAP_TILE).toBe(96);
    expect(CINING_MAP_COLS).toBe(48);
    expect(CINING_MAP_ROWS).toBe(72);
    const covered = new Set<string>();
    for (const block of CINING_MAP_BLOCKS) {
      expect(block.cols).toBe(24);
      expect(block.rows).toBe(18);
      expect(block.w).toBe(24 * 48);
      expect(block.h).toBe(18 * 48);
      const file = join(PUBLIC, urlOf(block.key) ?? '');
      expect(existsSync(file)).toBe(true);
      const size = webpSize(readFileSync(file));
      expect(size).toEqual({ width: 1152, height: 864 });
      for (let r = block.row; r < block.row + block.rows; r += 1) {
        for (let c = block.col; c < block.col + block.cols; c += 1) covered.add(`${c},${r}`);
      }
    }
    expect(covered.size).toBe(48 * 72);
  });

  it('CINING_MAP_TERRAIN 与 C1 的 CINING_TERRAIN 逐格一致（48×72；13:57 变更后的源网格）', () => {
    expect(CINING_MAP_TERRAIN.length).toBe(72);
    expect(CINING_TERRAIN.length).toBe(72);
    for (let r = 0; r < 72; r += 1) {
      expect(CINING_MAP_TERRAIN[r]).toBe(CINING_TERRAIN[r]);
      expect(CINING_TERRAIN[r]!.length).toBe(48);
      expect(CINING_ROOM_ASCII[r]!.length).toBe(48);
    }
  });

  it('水格（w/b）恰好被 CINING_MAP_WATER_RECTS 覆盖：所有水面动效只落在水里，不越到岸上', () => {
    const water = new Set<string>();
    for (let r = 0; r < 72; r += 1) {
      for (let c = 0; c < 48; c += 1) {
        if (CINING_TERRAIN[r]![c] === 'w' || CINING_TERRAIN[r]![c] === 'b') water.add(`${c},${r}`);
      }
    }
    const fromRects = new Set<string>();
    for (const [c0, r0, c1, r1] of CINING_MAP_WATER_RECTS) {
      for (let r = r0; r < r1; r += 1) for (let c = c0; c < c1; c += 1) fromRects.add(`${c},${r}`);
    }
    expect([...water].sort()).toEqual([...fromRects].sort());
    // 两座桥的 42 格都在水里（静底图只画水 + 断桥桩，桥面交给 C4）
    for (const cell of [...CINING_GATES.westBridge, ...CINING_GATES.eastBridge]) {
      expect(water.has(`${cell[0]},${cell[1]}`)).toBe(true);
    }
  });
});

describe('C6 资源：尺寸预算 / 登记 / 存档缩略图', () => {
  it('锦鲤游动条与红绸贴片全部 ≤ 4096、单边 < 2048；锦鲤 4 张 3072×176、红绸 4 帧独立贴片', () => {
    // 2026-12-20 起锦鲤是 24 帧游动 sprite strip（单帧 128×176 → 整张 3072×176）。
    const koiSizes: readonly [number, number][] = [[3072, 176], [3072, 176], [3072, 176], [3072, 176]];
    expect(CINING_ASSET_KEYS.map.koi.length).toBe(4);
    CINING_ASSET_KEYS.map.koi.forEach((key, i) => {
      const url = urlOf(key);
      expect(url, key).toBeTruthy();
      const size = webpSize(readFileSync(join(PUBLIC, url!)));
      expect(size, key).toEqual({ width: koiSizes[i]![0], height: koiSizes[i]![1] });
      expect(size!.width).toBeLessThanOrEqual(4096); // 24 帧横排 strip：3072×176（单帧 128×176）
      expect(size!.height).toBeLessThanOrEqual(2048);
    });
    // 树倒影贴片整套删除（南池 reflection.webp 也已删）。
    expect('reflection' in CINING_ASSET_KEYS.map).toBe(false);
    expect(existsSync(join(PUBLIC, 'assets/img/map/ch01/cining/reflection.webp'))).toBe(false);
    expect(CINING_MAP_SILK.frames).toBe(4);
    expect(CINING_MAP_SILK.keys.length).toBe(4);
    for (const key of CINING_MAP_SILK.keys) {
      const url = urlOf(key);
      expect(url, key).toBeTruthy();
      expect(webpSize(readFileSync(join(PUBLIC, url!)))).toEqual({ width: 36, height: 34 });
    }
  });

  it('CINING_ASSET_KEYS 全部进了 ch01.cining / battle.cining，文件真实存在、key 不重复', () => {
    const own = [...BUNDLES['ch01.cining'].assets, ...BUNDLES['battle.cining'].assets];
    const ownKeys = own.map((asset) => asset.key);
    expect(new Set(ownKeys).size).toBe(ownKeys.length);
    const all = [...collectAssets(['ch01.cining']), ...collectAssets(['battle.cining'])];
    const keys = [...new Set(all.map((asset) => asset.key))];
    for (const key of [
      ...CINING_ASSET_KEYS.map.terrain,
      ...CINING_ASSET_KEYS.map.waterDecor,
      ...CINING_ASSET_KEYS.map.koi,
      ...CINING_ASSET_KEYS.map.silk,
      CINING_ASSET_KEYS.battle.court,
    ]) {
      expect(keys, key).toContain(key);
      const asset = all.find((a) => a.key === key)!;
      expect(existsSync(join(PUBLIC, asset.url)), asset.url).toBe(true);
    }
    expect(BUNDLES['ch01.cining'].dependsOn).toContain('ch01.kitchen');
    expect(BUNDLES['battle.cining'].dependsOn).toContain('battle.kitchen');
  });

  it('战斗庭院地板 720×1280（battle.cining，required:false 兜底）', () => {
    const asset = collectAssets(['battle.cining']).find((a) => a.key === CINING_ASSET_KEYS.battle.court);
    expect(asset).toBeTruthy();
    expect(asset!.required).toBe(false);
    expect(asset!.url).toBe('assets/img/battle/ch01/cining_court.webp');
    const size = webpSize(readFileSync(join(PUBLIC, asset!.url)));
    expect(size).toEqual({ width: 720, height: 1280 });
  });

  it('存档缩略图：ch01Cining → img.ui.save.cining（core 包 96×96，已登记）', () => {
    expect(SAVE_THUMB_KEYS.ch01Cining).toBe('img.ui.save.cining');
    const core = collectAssets(['core']).find((a) => a.key === 'img.ui.save.cining');
    expect(core, 'core 包缺少 cining 缩略图（C6 负责）').toBeTruthy();
    expect(existsSync(join(PUBLIC, core!.url))).toBe(true);
    expect(webpSize(readFileSync(join(PUBLIC, core!.url)))).toEqual({ width: 96, height: 96 });
  });

  it('不遗留未登记的中间产物（如旧 silk.webp 整条）', () => {
    expect(existsSync(join(PUBLIC, 'assets/img/map/ch01/cining/silk.webp'))).toBe(false);
    expect(MAP_SRC.includes('cining.silk\'')).toBe(false);
  });
});

describe('C6 两株海棠 / 红绸两处 / 锦鲤替代树倒影（2026-12-20）', () => {
  it('C1 只有两株实体海棠：西 bloom、东 bare；底图元数据同源，不得再有 tree.north/reflection', () => {
    const states = Object.fromEntries(CINING_TREES.map((t) => [t.id, t.state]));
    expect(CINING_TREES).toHaveLength(2);
    expect(states['tree.west']).toBe('bloom');
    expect(states['tree.east']).toBe('bare');
    expect(CINING_TREES.some((t) => (t.id as string) === 'tree.north' || (t.state as string) === 'reflection')).toBe(false);
    expect(CINING_MAP_TREES.map((t) => `${t.id}:${t.state}`).sort()).toEqual([
      'tree.east:bare',
      'tree.west:bloom',
    ]);
    expect(CINING_MAP_TREES.some((t) => t.id === 'tree.north' || t.state === 'reflection')).toBe(false);
  });

  it('红绸只剩两处落点：西花树 / 东枯枝（都在世界坐标范围内，无 reflection 状态）', () => {
    expect(CINING_MAP_SILK_ANCHORS.map((a) => a.id).sort()).toEqual(['tree.east', 'tree.west']);
    expect(CINING_MAP_SILK_ANCHORS.map((a) => a.kind).sort()).toEqual(['bare', 'bloom']);
    const maxX = 48 * CINING_MAP_TILE;
    const maxY = 72 * CINING_MAP_TILE;
    for (const anchor of CINING_MAP_SILK_ANCHORS) {
      expect(anchor.x).toBeGreaterThan(0);
      expect(anchor.x).toBeLessThan(maxX);
      expect(anchor.y).toBeGreaterThan(0);
      expect(anchor.y).toBeLessThan(maxY);
    }
    expect(CINING_MAP_SILK_ANCHORS.some((a) => a.id === 'tree.north' || a.kind === 'reflection')).toBe(false);
  });

  it('南北池树倒影整套删除（keys/bundles/catalog/gen/脚本/运行期/发布贴图均无残留），断桥池改用 4 张锦鲤贴图', () => {
    expect(CINING_ASSET_KEYS.map).not.toHaveProperty('reflection');
    expect(CINING_ASSET_KEYS.map).not.toHaveProperty('reflectionNorthHalf');
    expect(CINING_ASSET_KEYS.map).not.toHaveProperty('reflectionNorthWhole');
    expect('CINING_MAP_REFLECTION' in CINING_MAP).toBe(false);
    expect('CINING_MAP_NORTH_REFLECTION' in CINING_MAP).toBe(false);
    const keysSrc = readFileSync(join(ROOT, 'src/assets/keys.ts'), 'utf8');
    const bundlesSrc = readFileSync(join(ROOT, 'src/assets/bundles.ts'), 'utf8');
    const catalog = readFileSync(join(ROOT, 'src/assets/catalog.gen.json'), 'utf8');
    const mapGenSrc = readFileSync(join(ROOT, 'src/world/cining-map.gen.ts'), 'utf8');
    const script = readFileSync(join(ROOT, 'tools/compose-cining-map.py'), 'utf8');
    for (const forbidden of [
      'reflectionNorthHalf',
      'reflectionNorthWhole',
      'reflection-north-half',
      'reflection-north-whole',
    ]) {
      expect(keysSrc, `keys.ts 不得引用 ${forbidden}`).not.toContain(forbidden);
      expect(bundlesSrc, `bundles.ts 不得引用 ${forbidden}`).not.toContain(forbidden);
      expect(catalog, `catalog 不得登记 ${forbidden}`).not.toContain(forbidden);
    }
    // 南池倒影也整套移除：资源键 / bundle / catalog / 生成元数据 / compose 脚本均无倒影。
    expect(keysSrc).not.toContain("'img.map.ch01.cining.reflection'");
    expect(bundlesSrc).not.toContain('img.map.ch01.cining.reflection');
    expect(bundlesSrc).not.toContain('reflection.webp');
    expect(catalog).not.toContain('cining/reflection.webp');
    expect(catalog).not.toContain('reflection-north');
    expect(mapGenSrc).not.toContain('CINING_MAP_REFLECTION');
    expect(mapGenSrc).not.toContain('CINING_MAP_NORTH_REFLECTION');
    for (const forbidden of [
      'CINING_MAP_NORTH_REFLECTION',
      'CINING_MAP_REFLECTION',
      'tree.north',
      'kind: "reflection"',
      'half_parts',
      'whole_parts',
      'north_pond',
      'north_silk',
      'reflection-north-half.webp',
      'reflection-north-whole.webp',
      'draw_reflection',
      'make_reflection',
      'reflection.webp',
    ]) {
      expect(mapGenSrc, `gen 不得含 ${forbidden}`).not.toContain(forbidden);
      expect(script, `compose 不得再生成 ${forbidden}`).not.toContain(forbidden);
    }
    for (const forbidden of ['northHalf', 'northWhole', 'northBlend', 'northBaseY', 'CINING_MAP_NORTH_REFLECTION', 'reflectionNorthHalf', 'reflectionNorthWhole', 'buildReflection', 'reflectionBaseY']) {
      expect(GARDEN_CODE, `garden 运行期不得引用 ${forbidden}`).not.toContain(forbidden);
    }
    expect(GARDEN_CODE).not.toMatch(/\breflection\b/i);
    // 三张旧倒影贴图与南池 reflection.webp 必须从 public 删除。
    expect(existsSync(join(PUBLIC, 'assets/img/map/ch01/cining/reflection-north-half.webp'))).toBe(false);
    expect(existsSync(join(PUBLIC, 'assets/img/map/ch01/cining/reflection-north-whole.webp'))).toBe(false);
    expect(existsSync(join(PUBLIC, 'assets/img/map/ch01/cining/reflection.webp'))).toBe(false);
    // 替代品：断桥池锦鲤 4 张透明贴图在 keys / bundle / public 都齐全。
    expect(CINING_ASSET_KEYS.map.koi).toHaveLength(4);
    for (const key of CINING_ASSET_KEYS.map.koi) {
      expect(urlOf(key), key).toBeTruthy();
      expect(existsSync(join(PUBLIC, urlOf(key)!))).toBe(true);
    }
  });

  it('落瓣源在范围内：花树树冠下 + 花径带（减弱动效靠底图烘焙落瓣，不靠粒子）', () => {
    expect(CINING_MAP_PETAL_SOURCES.length).toBeGreaterThan(0);
    expect(CINING_MAP_PETAL_SOURCES.some((p) => p.kind === 'bloom')).toBe(true);
    expect(CINING_MAP_PETAL_SOURCES.some((p) => p.kind === 'path')).toBe(true);
    for (const p of CINING_MAP_PETAL_SOURCES) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(48 * 96);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(72 * 96);
    }
  });
});

describe('C6 cining-garden.ts 运行时纪律（源码级）', () => {
  it('不写存档 / 不播声音 / 不改 state / 不用 Math.random / 不写魔法 depth', () => {
    for (const code of [GARDEN_CODE, FIELD_GARDEN_CODE]) {
      expect(code).not.toMatch(/Math\.random\s*\(/);
      expect(code).not.toMatch(/localStorage|saveProgress|saveSlot|writeSlot/);
      // 宫苑自己不播任何声音（环境床已按邮件 262 移除；机关短音归 cining-puzzles，BGM 归 bgmManager）
      expect(code).not.toMatch(/\.sound\.|audioDirector|bgmManager|\.play\(/);
      expect(code).not.toMatch(/state\.\w+\s*=|state\.lions\.push/);
      // depth 只从 LAYERS / 配置契约取
      expect(code).not.toMatch(/setDepth\(\s*\d/);
    }
    expect(FIELD_GARDEN_SRC).toContain('LAYERS.background');
    expect(FIELD_GARDEN_SRC).toContain('LAYERS.fog + 1');
    // 水层契约常量由慈宁宫配置注入 FieldGarden（唯一实现不写死地图数值）。
    expect(GARDEN_SRC).toContain('CINING_WATER_LAYERS.koi');
    expect(GARDEN_SRC).toContain('CINING_WATER_LAYERS.surface');
    expect(GARDEN_SRC).toContain('CINING_WATER_LAYERS.decor');
    expect(CINING_WATER_LAYERS.koi).toBe(LAYERS.props + 2);
  });

  it('不启动、不持有「雾气噪声」环境床（2026-12-20 邮件 uid=262）', () => {
    // 慈宁宫宫苑不得再引用环境床 API 或 cining-sound；机关短音仍由 cining-puzzles 走 ciningSfx。
    for (const code of [GARDEN_CODE, FIELD_GARDEN_CODE]) {
      expect(code).not.toContain('startAmbience');
      expect(code).not.toContain('setAmbienceLevel');
      expect(code).not.toContain('stopAmbience');
      expect(code).not.toContain('ciningSfx');
      expect(code).not.toMatch(/audio\/cining-sound/);
    }
  });

  it('暴露 CiningGarden(ctx) / update(dtMs) / destroy()，并有 reduced 降级与非暂停守卫', () => {
    expect(GARDEN_SRC).toMatch(/export class CiningGarden implements CiningGardenApi/);
    expect(GARDEN_SRC).toMatch(/constructor\(ctx: CiningContext\)/);
    expect(GARDEN_SRC).toMatch(/update\(dtMs: number\): void/);
    expect(GARDEN_SRC).toMatch(/destroy\(\): void/);
    // 降级/暂停/销毁守卫在唯一实现 FieldGarden 里。
    expect(FIELD_GARDEN_SRC).toContain('if (this.ctx.reduced) return;');
    expect(FIELD_GARDEN_SRC).toContain('this.ctx.isWorldPaused?.()');
    expect(FIELD_GARDEN_SRC).toContain('if (this.destroyed) return;');
  });

  it('未探索建筑轮廓：双线 + 角标，只在 explored 不含该区时出现，压在白雾上一层、角色之下', () => {
    expect(FIELD_GARDEN_SRC).toContain('const explored = this.ctx.explored;');
    expect(FIELD_GARDEN_SRC).toContain('explored.has(');
    expect(FIELD_GARDEN_SRC).toContain('strokeRect');
    expect(FIELD_GARDEN_SRC).toContain('LAYERS.fog + 1');
    expect(FIELD_GARDEN_SRC).toContain('if (seen) continue;');
    // 不改 explored / visible
    expect(FIELD_GARDEN_SRC).not.toMatch(/explored\.(add|delete|clear)\(/);
    expect(FIELD_GARDEN_SRC).not.toMatch(/visible\.(add|delete|clear)\(/);
  });

  it('底图按格坐标换算为设计像素（不把源贴图 w/h 当显示尺寸，防止整图缩成一半露底）', () => {
    const blocks = gardenTerrainBlocksFromGrid(CINING_MAP_BLOCKS, CINING_MAP_TILE);
    expect(blocks).toHaveLength(8);
    expect(blocks[0]).toMatchObject({
      key: CINING_MAP_BLOCKS[0]?.key,
      x: 0,
      y: 0,
      w: 24 * 96,
      h: 18 * 96,
    });
    expect(blocks[7]).toMatchObject({ x: 24 * 96, y: 54 * 96, w: 24 * 96, h: 18 * 96 });
    const right = Math.max(...blocks.map((b) => (b.x ?? 0) + (b.w ?? 0)));
    const bottom = Math.max(...blocks.map((b) => (b.y ?? 0) + (b.h ?? 0)));
    expect(right).toBe(CINING_MAP_COLS * CINING_MAP_TILE);
    expect(bottom).toBe(CINING_MAP_ROWS * CINING_MAP_TILE);
    // 运行期包装必须走换算（生成数据的 w/h=1152×864 是源图像素，不能直传 FieldGarden）。
    expect(GARDEN_SRC).toContain('blocks: gardenTerrainBlocksFromGrid(CINING_MAP_BLOCKS, CINING_MAP_TILE)');
    expect(GARDEN_SRC).not.toContain('blocks: CINING_MAP_BLOCKS,');
  });
});
