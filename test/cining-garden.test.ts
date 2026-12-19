import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CINING_ASSET_KEYS,
  SAVE_THUMB_KEYS,
} from '../src/assets/keys';
import { BUNDLES, collectAssets } from '../src/assets/bundles';
import { CINING_ROOM_ASCII, CINING_TERRAIN, CINING_TREES, CINING_LION_TARGET, CINING_GATES } from '../src/map/rooms/ch01-cining';
import {
  CINING_MAP_BLOCKS,
  CINING_MAP_COLS,
  CINING_MAP_NORTH_REFLECTION,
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
  it('倒影与红绸贴片全部 ≤ 2048、按整数倍显示；红绸 4 帧独立贴片', () => {
    const sizes: Record<string, [number, number]> = {
      [CINING_ASSET_KEYS.map.reflection]: [912, 528],
      [CINING_ASSET_KEYS.map.reflectionNorthHalf]: [432, 288],
      [CINING_ASSET_KEYS.map.reflectionNorthWhole]: [432, 288],
    };
    for (const [key, [w, h]] of Object.entries(sizes)) {
      const url = urlOf(key);
      expect(url, key).toBeTruthy();
      const size = webpSize(readFileSync(join(PUBLIC, url!)));
      expect(size, key).toEqual({ width: w, height: h });
      expect(size!.width).toBeLessThanOrEqual(2048);
      expect(size!.height).toBeLessThanOrEqual(2048);
    }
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
      CINING_ASSET_KEYS.map.reflection,
      CINING_ASSET_KEYS.map.reflectionNorthHalf,
      CINING_ASSET_KEYS.map.reflectionNorthWhole,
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

describe('C6 海棠三态 / 红绸 / 倒影（含北侧四狮庭合树）', () => {
  it('C1 三株海棠：西 bloom、东 bare、北 reflection；底图元数据同源', () => {
    const states = Object.fromEntries(CINING_TREES.map((t) => [t.id, t.state]));
    expect(states['tree.west']).toBe('bloom');
    expect(states['tree.east']).toBe('bare');
    expect(states['tree.north']).toBe('reflection');
    expect(CINING_MAP_TREES.map((t) => `${t.id}:${t.state}`).sort()).toEqual([
      'tree.east:bare',
      'tree.north:reflection',
      'tree.west:bloom',
    ]);
  });

  it('红绸三处落点：西花树 / 东枯枝 / 北池倒影（都在世界坐标范围内）', () => {
    expect(CINING_MAP_SILK_ANCHORS.map((a) => a.id).sort()).toEqual(['tree.east', 'tree.north', 'tree.west']);
    const maxX = 48 * CINING_MAP_TILE;
    const maxY = 72 * CINING_MAP_TILE;
    for (const anchor of CINING_MAP_SILK_ANCHORS) {
      expect(anchor.x).toBeGreaterThan(0);
      expect(anchor.x).toBeLessThan(maxX);
      expect(anchor.y).toBeGreaterThan(0);
      expect(anchor.y).toBeLessThan(maxY);
    }
    const north = CINING_MAP_SILK_ANCHORS.find((a) => a.id === 'tree.north')!;
    expect(north.kind).toBe('reflection');
    // 北池倒影锚点必须落在狮庭水池矩形里
    expect(north.x).toBeGreaterThanOrEqual(CINING_MAP_NORTH_REFLECTION.x);
    expect(north.x).toBeLessThanOrEqual(CINING_MAP_NORTH_REFLECTION.x + CINING_MAP_NORTH_REFLECTION.w);
    expect(north.y).toBeGreaterThanOrEqual(CINING_MAP_NORTH_REFLECTION.y);
    expect(north.y).toBeLessThanOrEqual(CINING_MAP_NORTH_REFLECTION.y + CINING_MAP_NORTH_REFLECTION.h);
  });

  it('北池倒影两态贴片同矩形且都压在四狮庭水面内（不是只在南池）', () => {
    const meta = CINING_MAP_NORTH_REFLECTION;
    expect(meta.w).toBeGreaterThan(0);
    expect(meta.h).toBeGreaterThan(0);
    // 狮庭水池的包围盒（世界 px）按 C1 terrain 现场算，不写死坐标
    const pool = new Set<string>();
    for (let r = 0; r < 72; r += 1) {
      for (let c = 0; c < 48; c += 1) if (CINING_TERRAIN[r]![c] === 'w' && r < 30) pool.add(`${c},${r}`);
    }
    expect(pool.size).toBeGreaterThan(0);
    const xs = [...pool].map((k) => Number(k.split(',')[0]));
    const ys = [...pool].map((k) => Number(k.split(',')[1]));
    const x0 = Math.min(...xs) * CINING_MAP_TILE;
    const x1 = (Math.max(...xs) + 1) * CINING_MAP_TILE;
    const y0 = Math.min(...ys) * CINING_MAP_TILE;
    const y1 = (Math.max(...ys) + 1) * CINING_MAP_TILE;
    // 贴片含 1 格 padding（每边 96 设计 px）
    expect(meta.x).toBeLessThanOrEqual(x0);
    expect(meta.x + meta.w).toBeGreaterThanOrEqual(x1);
    expect(meta.y).toBeLessThanOrEqual(y0);
    expect(meta.y + meta.h).toBeGreaterThanOrEqual(y1);
    const urlHalf = urlOf(CINING_ASSET_KEYS.map.reflectionNorthHalf)!;
    const urlWhole = urlOf(CINING_ASSET_KEYS.map.reflectionNorthWhole)!;
    expect(webpSize(readFileSync(join(PUBLIC, urlHalf)))).toEqual(webpSize(readFileSync(join(PUBLIC, urlWhole))));
  });

  it('倒影半枯半盛 / 合为整树两态：合成脚本有 half 与 whole 两套 parts，运行时就 CINING_LION_TARGET 切换', () => {
    const script = readFileSync(join(ROOT, 'tools/compose-cining-map.py'), 'utf8');
    expect(script).toContain('half_parts');
    expect(script).toContain('whole_parts');
    expect(script).toContain('reflection-north-half.webp');
    expect(script).toContain('reflection-north-whole.webp');
    // half 是 bloom + bare 各半边；whole 是三团 bloom 合成整树（不再含 bare）
    const halfBlock = script.slice(script.indexOf('half_parts = ['), script.indexOf('whole_parts = ['));
    const wholeBlock = script.slice(script.indexOf('whole_parts = ['), script.indexOf('north_half, north_meta'));
    expect(halfBlock).toContain('"bloom"');
    expect(halfBlock).toContain('"bare"');
    expect(wholeBlock).not.toContain('"bare"');
    expect(wholeBlock.match(/"bloom"/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    // 运行时：按 C4 同一张目标表判全通 + half/whole 两图层 + 减弱动效直接切
    expect(GARDEN_SRC).toContain('CINING_LION_TARGET');
    expect(GARDEN_SRC).toContain('lionsAligned(this.ctx.state.lions)');
    expect(GARDEN_SRC).toContain('reflectionNorthHalf');
    expect(GARDEN_SRC).toContain('reflectionNorthWhole');
    expect(GARDEN_SRC).toContain('northBlend');
    expect(CINING_LION_TARGET).toEqual([1, 2, 3, 0]);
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
    expect(GARDEN_CODE).not.toMatch(/Math\.random\s*\(/);
    expect(GARDEN_CODE).not.toMatch(/localStorage|saveProgress|saveSlot|writeSlot/);
    // 声音只走 ciningSfx 的环境床：不直接碰 Phaser sound / audioDirector / bgmManager
    expect(GARDEN_CODE).not.toMatch(/\.sound\.|audioDirector|bgmManager|\.play\(/);
    expect(GARDEN_CODE).not.toMatch(/state\.\w+\s*=|state\.lions\.push/);
    // depth 只从 LAYERS 取
    expect(GARDEN_CODE).not.toMatch(/setDepth\(\s*\d/);
    expect(GARDEN_SRC).toContain('LAYERS.background');
    expect(GARDEN_SRC).toContain('LAYERS.fog + 1');
    expect(GARDEN_SRC).toContain('LAYERS.props + 2');
  });

  it('暴露 CiningGarden(ctx) / update(dtMs) / destroy()，并有 reduced 降级与非暂停守卫', () => {
    expect(GARDEN_SRC).toMatch(/export class CiningGarden implements CiningGardenApi/);
    expect(GARDEN_SRC).toMatch(/constructor\(ctx: CiningContext\)/);
    expect(GARDEN_SRC).toMatch(/update\(dtMs: number\): void/);
    expect(GARDEN_SRC).toMatch(/destroy\(\): void/);
    expect(GARDEN_SRC).toContain('if (this.ctx.reduced) return;');
    expect(GARDEN_SRC).toContain('this.ctx.isWorldPaused?.()');
    expect(GARDEN_SRC).toContain('if (this.destroyed) return;');
  });

  it('未探索建筑轮廓：双线 + 角标，只在 explored 不含该区时出现，压在白雾上一层、角色之下', () => {
    expect(GARDEN_SRC).toContain('const explored = this.ctx.explored;');
    expect(GARDEN_SRC).toContain('explored.has(');
    expect(GARDEN_SRC).toContain('strokeRect');
    expect(GARDEN_SRC).toContain('LAYERS.fog + 1');
    expect(GARDEN_SRC).toContain('if (seen) continue;');
    // 不改 explored / visible
    expect(GARDEN_SRC).not.toMatch(/explored\.(add|delete|clear)\(/);
    expect(GARDEN_SRC).not.toMatch(/visible\.(add|delete|clear)\(/);
  });
});
