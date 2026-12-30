import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: { Textures: { FilterMode: { LINEAR: 1 } } } }));

import { BUNDLES, collectAssets } from '../src/assets/bundles';
import { CINING_ASSET_KEYS } from '../src/assets/keys';
import {
  CINING_BRIDGE_SEAT_ART,
  CINING_PUZZLE_TEXTURES,
} from '../src/world/cining-puzzles-art';

/**
 * 慈宁宫「两座半桥 + 铜铃/石莲桥座」美化素材护栏（2026-12-20）。
 *
 * 来源：Seedream 5.5 原生 Alpha 2K 源图（job 见 docs/ASSET-CREDITS.md §40），
 * `tools/build-cining-puzzle-assets.py` 只做裁边/等比缩放/透明留边/q92 WebP；
 * 运行期 `CiningBridgeVisual` 与 `CiningBridgeSeatVisual` 直接显示这些入库贴图。
 * 之前是运行期 canvas 拉伸的 512×160 平涂石面 + 60px 小铃铛/小石花图标。
 */

const PUBLIC = join(process.cwd(), 'public');
const ART = readFileSync('src/world/cining-puzzles-art.ts', 'utf8');
const FEATURE_BRIDGE = readFileSync('src/explore/features/puzzles/bridge-seat-visual.ts', 'utf8');

function webpInfo(buffer: Buffer): { width: number; height: number; alpha: boolean; lossy: boolean } | null {
  if (buffer.length < 30 || buffer.toString('ascii', 0, 4) !== 'RIFF') return null;
  if (buffer.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buffer.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    const flags = buffer[20] ?? 0;
    const fourcc = buffer.toString('ascii', 16, 20);
    return {
      width: 1 + (buffer.readUIntLE(24, 3) & 0xffffff),
      height: 1 + (buffer.readUIntLE(27, 3) & 0xffffff),
      alpha: (flags & 0x10) !== 0,
      lossy: fourcc === 'VP8 ',
    };
  }
  if (chunk === 'VP8 ') {
    return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff, alpha: false, lossy: true };
  }
  if (chunk === 'VP8L') {
    const bits = buffer.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1, alpha: true, lossy: false };
  }
  return null;
}

const urlOf = (key: string): string | undefined =>
  collectAssets(['ch01.cining']).find((asset) => asset.key === key)?.url;

const SPECS = [
  { name: 'bridge', key: CINING_ASSET_KEYS.map.puzzle.bridge, file: 'bridge.webp', size: [1344, 576], maxBytes: 280_000 },
  { name: 'bellSeat', key: CINING_ASSET_KEYS.map.puzzle.bellSeat, file: 'bell-seat.webp', size: [400, 512], maxBytes: 160_000 },
  { name: 'stoneSeat', key: CINING_ASSET_KEYS.map.puzzle.stoneSeat, file: 'stone-seat.webp', size: [504, 448], maxBytes: 160_000 },
] as const;

describe('慈宁宫机关美化素材 · 资源登记与文件', () => {
  it.each(SPECS)('$name：进 ch01.cining bundle、文件存在、WebP 带透明通道且尺寸/体积受控', (spec) => {
    const own = BUNDLES['ch01.cining'].assets.filter((a) => a.key === spec.key);
    expect(own).toHaveLength(1);
    expect(own[0]?.url).toBe(`assets/img/map/ch01/cining/puzzle/${spec.file}`);
    expect(own[0]?.required).not.toBe(false);
    const url = urlOf(spec.key);
    expect(url).toBeTruthy();
    const abs = join(PUBLIC, url!);
    expect(existsSync(abs)).toBe(true);
    const bytes = readFileSync(abs);
    const info = webpInfo(bytes);
    expect(info, spec.file).toBeTruthy();
    expect([info!.width, info!.height]).toEqual([...spec.size]);
    expect(info!.alpha, `${spec.file} 需要原生 Alpha（透明背景）`).toBe(true);
    expect(Math.max(info!.width, info!.height)).toBeLessThan(2048);
    expect(bytes.length).toBeLessThan(spec.maxBytes);
    // 三个 key 全局唯一（bundle 不允许重复 key）。
    const all = [...BUNDLES['ch01.cining'].assets, ...BUNDLES['battle.cining'].assets];
    expect(new Set(all.map((a) => a.key)).size).toBe(all.length);
  });

  it('石桥贴图 = 7×3 格设计的 2×：1344×576；端头在素材侧拉直成垂直边（不再靠 0.23 格搭接）', () => {
    const url = urlOf(CINING_ASSET_KEYS.map.puzzle.bridge)!;
    const info = webpInfo(readFileSync(join(PUBLIC, url)))!;
    expect(info.width).toBe(1344);
    expect(info.height).toBe(576);
    expect(info.width / info.height).toBeCloseTo(7 / 3, 5);
    // 用户 2026-12-20 反馈「可以用一下变形拉伸工具，把桥的左右两边拉竖直，让桥边和池塘边完美贴合起来」：
    // 构建脚本对桥做 straighten_ends 逐行拉直；运行期按整格 length×deckH 显示，不再向外搭接。
    const script = readFileSync('tools/build-cining-puzzle-assets.py', 'utf8');
    expect(script).toContain('def straighten_ends');
    expect(script).toContain('"warp_ends": True');
    expect(script).toContain('straighten_ends(out)');
    const art = readFileSync('src/world/cining-puzzles-art.ts', 'utf8') + FEATURE_BRIDGE;
    expect(art).not.toContain('CINING_BRIDGE_OVERLAP_RATIO');
    expect(art).toContain('setDisplaySize(length, deckH)');
  });

  it('两座桥座是立物尺寸而不是 60px 小图标：显示高度 1–2 格、宽度约 1 格，比例取自入库贴图', () => {
    const TILE = 96;
    for (const side of ['west', 'east'] as const) {
      const art = CINING_BRIDGE_SEAT_ART[side];
      const url = urlOf(art.key);
      expect(url, `${side} seat url`).toBeTruthy();
      const info = webpInfo(readFileSync(join(PUBLIC, url!)))!;
      expect(art.aspect).toBeCloseTo(info.width / info.height, 4);
      const displayH = TILE * art.heightRatio;
      const displayW = displayH * art.aspect;
      expect(displayH).toBeGreaterThanOrEqual(TILE);
      expect(displayH).toBeLessThanOrEqual(TILE * 2);
      expect(displayW).toBeGreaterThanOrEqual(TILE * 0.9);
      expect(displayW).toBeLessThanOrEqual(TILE * 1.5);
      expect(art.footOffsetRatio).toBeGreaterThanOrEqual(0);
      expect(art.footOffsetRatio).toBeLessThan(0.5);
    }
  });
});

describe('慈宁宫机关美化素材 · 运行期接线（源码护栏）', () => {
  it('CiningBridgeVisual 用 map.puzzle.bridge 单张贴图，不再烘焙/拉伸程序桥面与横条栏杆', () => {
    const start = ART.indexOf('export class CiningBridgeVisual');
    const end = ART.indexOf('export class CiningLionWaterLayout', start);
    // 旧文件只留贴图注入选配；通用视觉主体在 bridge-seat-visual.ts（同一唯一实现）。
    const fStart = FEATURE_BRIDGE.indexOf('export class BridgeVisual');
    const fEnd = FEATURE_BRIDGE.indexOf('export class DoubleBoltsVisual', fStart);
    const body = ART.slice(start, end) + '\n' + FEATURE_BRIDGE.slice(fStart, fEnd);
    expect(body).toContain('CINING_ASSET_KEYS.map.puzzle.bridge');
    expect(body).not.toContain('__avm.cining.c4.bridge.deck');
    expect(body).not.toContain('__avm.cining.c4.bridge.edge');
    expect(body).not.toContain('ensureCanvas');
    // 升起/下沉档位的视觉逻辑仍走同一真值（不因换图而绕过）。
    expect(body).toContain('bridgeVisualState');
    // 桥面按 7×3 格整格显示（端头已在素材侧拉直成垂直边，桥边正好落在池岸边线）。
    expect(body).toContain('setDisplaySize(length, deckH)');
    expect(body).not.toContain('OVERLAP');
  });

  it('CiningBridgeSeatVisual 用 map.puzzle.bellSeat / stoneSeat，旧的 60px 小铃/小石花与椭圆石台已移除', () => {
    const start = ART.indexOf('export class CiningBridgeSeatVisual');
    const end = ART.indexOf('export class CiningEchoWindowVisual', start);
    // 旧文件保留桥座艺术参数并注入；通用立物主体在 bridge-seat-visual.ts。
    const fStart = FEATURE_BRIDGE.indexOf('export class BridgeSeatVisual');
    const body = ART.slice(start, end) + '\n' + FEATURE_BRIDGE.slice(fStart);
    expect(body).toContain('CINING_BRIDGE_SEAT_ART');
    expect(CINING_BRIDGE_SEAT_ART.east.key).toBe(CINING_ASSET_KEYS.map.puzzle.bellSeat);
    expect(CINING_BRIDGE_SEAT_ART.west.key).toBe(CINING_ASSET_KEYS.map.puzzle.stoneSeat);
    expect(body).not.toContain('CINING_PUZZLE_TEXTURES.bell');
    expect(body).not.toContain('CINING_PUZZLE_TEXTURES.stoneFlower');
    expect(body).not.toContain('fillEllipse');
    // 原来的 0.62 倍小图标显示尺寸不许回归。
    expect(body).not.toContain('scale * 0.62');
    // 声响波浪必须画在角色之上（不然站在铃前摇铃时会被自己挡住）。
    expect(body).toContain('setDepth(LAYERS.effects)');
  });

  it('旧程序石花纹理已删除（key + bake 函数 + ensureCanvas 接线），不留死资源', () => {
    expect('stoneFlower' in CINING_PUZZLE_TEXTURES).toBe(false);
    expect(ART).not.toContain('bakeStoneFlower');
    // 小铃图标仍留给铃门上的铜锁视觉（CiningLockVisual），不可误删。
    expect('bell' in CINING_PUZZLE_TEXTURES).toBe(true);
  });

  it('调色：生成物走确定性色调匹配（桥降饱和/压高光/略偏冷白，桥座轻调），脚本登记 GRADE', () => {
    const script = readFileSync('tools/build-cining-puzzle-assets.py', 'utf8');
    expect(script).toContain('def grade_image');
    expect(script).toContain('"bridge": {"desat": 0.58');
    expect(script).toContain('"bell": {"desat": 0.8');
    expect(script).toContain('"stone": {"desat": 0.82');
    expect(script).toMatch(/out = grade_image\(out, GRADE\.get\(name/);
  });

  it('素材生成脚本登记了三个 Seedream job 与 q92 WebP 输出（确定性、不联网、不重绘内容）', () => {
    const script = readFileSync('tools/build-cining-puzzle-assets.py', 'utf8');
    for (const job of ['imxvj6d2if3fc0c', 'imxvj6d2o70233c', 'imxvj6d2u7c5978']) expect(script).toContain(job);
    expect(script).toContain('quality=92');
    expect(script).toContain('Image.LANCZOS');
    expect(script).not.toContain('requests');
    expect(script).not.toContain('urllib');
  });
});
