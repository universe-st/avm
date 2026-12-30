import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));

import {
  CINING_KOI_ANIM,
  CINING_KOI_ASPECTS,
  CINING_KOI_BANDS,
  CINING_KOI_MAX_ASPECT,
  CINING_KOI_PLAN,
  ciningKoiEnvelope,
  ciningKoiPose,
} from '../src/world/cining-koi';
import { CINING_ASSET_KEYS } from '../src/assets/keys';
import { collectAssets } from '../src/assets/bundles';
import { CINING_WATER_LAYERS } from '../src/world/cining-water';

/**
 * 慈宁宫断桥池锦鲤护栏（2026-12-20）：
 * 用户原话「这个池子里有树的倒影却没有树，很突兀。把倒影删了换点别的东西。」
 * ——树倒影整套删除（见 cining-garden.test.ts），断桥池改由锦鲤承担池中生气：
 * 四条永久水带（不含桥面 rows 42..44）、8 条利萨如轨迹纯函数、reduced 停 t=0。
 */

const PUBLIC = join(process.cwd(), 'public');
const GARDEN = readFileSync('src/world/cining-garden.ts', 'utf8');
const GARDEN_CODE = GARDEN.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const FIELD_GARDEN = readFileSync('src/explore/features/garden/field-garden.ts', 'utf8');
const FIELD_GARDEN_CODE = FIELD_GARDEN.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

function webpInfo(buffer: Buffer): { width: number; height: number; alpha: boolean } | null {
  if (buffer.length < 30 || buffer.toString('ascii', 0, 4) !== 'RIFF') return null;
  if (buffer.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buffer.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    const flags = buffer[20] ?? 0;
    return { width: 1 + (buffer.readUIntLE(24, 3) & 0xffffff), height: 1 + (buffer.readUIntLE(27, 3) & 0xffffff), alpha: (flags & 0x10) !== 0 };
  }
  if (chunk === 'VP8 ') return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff, alpha: false };
  if (chunk === 'VP8L') {
    const bits = buffer.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1, alpha: true };
  }
  return null;
}

describe('断桥池锦鲤 · 水域与轨迹（纯逻辑）', () => {
  it('四条永久水带与 C1 网格一致：北带 rows 39..41 / 南带 rows 45..47，cols 16..22 与 26..32，不含桥面 rows 42..44', () => {
    expect(CINING_KOI_BANDS).toHaveLength(4);
    const T = 96;
    const expected: Record<string, [number, number, number, number]> = {
      westNorth: [16 * T, 39 * T, 23 * T, 42 * T],
      eastNorth: [26 * T, 39 * T, 33 * T, 42 * T],
      westSouth: [16 * T, 45 * T, 23 * T, 48 * T],
      eastSouth: [26 * T, 45 * T, 33 * T, 48 * T],
    };
    for (const b of CINING_KOI_BANDS) {
      expect([b.x0, b.y0, b.x1, b.y1]).toEqual(expected[b.id]);
      // 桥面带（rows 42..44 → y 4032..4320）与任何水带都不重叠。
      expect(b.y1 <= 42 * T || b.y0 >= 45 * T).toBe(true);
      expect(b.cx).toBeCloseTo((b.x0 + b.x1) / 2, 6);
      expect(b.cy).toBeCloseTo((b.y0 + b.y1) / 2, 6);
    }
  });

  it('8 条锦鲤覆盖 4 种花色与 4 条水带；大小 0.74–0.96 格；周期互不相同', () => {
    expect(CINING_KOI_PLAN).toHaveLength(8);
    expect(new Set(CINING_KOI_PLAN.map((k) => k.texture)).size).toBe(4);
    expect(new Set(CINING_KOI_PLAN.map((k) => k.band)).size).toBe(4);
    for (const b of [0, 1, 2, 3]) expect(CINING_KOI_PLAN.filter((k) => k.band === b)).toHaveLength(2);
    for (const k of CINING_KOI_PLAN) {
      expect(k.size).toBeGreaterThanOrEqual(70);
      expect(k.size).toBeLessThanOrEqual(96);
      expect(k.periodX).toBeGreaterThan(10000);
      expect(k.periodY).toBeGreaterThan(8000);
      expect(k.periodX).not.toBe(k.periodY);
    }
    expect(new Set(CINING_KOI_PLAN.map((k) => k.periodX)).size).toBeGreaterThanOrEqual(6);
  });

  it('整条鱼（含旋转与摆尾包络）任何时刻都在自己那条水带内，且不与水带边缘相切（留 ≥8px）', () => {
    for (const k of CINING_KOI_PLAN) {
      const band = CINING_KOI_BANDS[k.band];
      const env = ciningKoiEnvelope(k);
      expect(env).toBeGreaterThan(k.size / 2);
      for (let t = 0; t <= 120000; t += 333) {
        const p = ciningKoiPose(k, t);
        expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.rotation)).toBe(true);
        expect(p.x - env).toBeGreaterThanOrEqual(band.x0 + 8);
        expect(p.x + env).toBeLessThanOrEqual(band.x1 - 8);
        expect(p.y - env).toBeGreaterThanOrEqual(band.y0 + 8);
        expect(p.y + env).toBeLessThanOrEqual(band.y1 - 8);
      }
    }
  });

  it('纯函数确定性：同一 tMs 恒得同一姿态；t=0 是 reduced 静态落位；周期内确有位移且朝向随速度变化', () => {
    const k = CINING_KOI_PLAN[0]!;
    expect(ciningKoiPose(k, 12345)).toEqual(ciningKoiPose(k, 12345));
    expect(ciningKoiPose(k, 0)).toEqual(ciningKoiPose(k, 0));
    const p0 = ciningKoiPose(k, 0);
    const p1 = ciningKoiPose(k, 4200);
    expect(Math.hypot(p1.x - p0.x, p1.y - p0.y)).toBeGreaterThan(5);
    let minR = Infinity; let maxR = -Infinity;
    for (let t = 0; t < 17000; t += 500) {
      const r = ciningKoiPose(k, t).rotation;
      if (r < minR) minR = r; if (r > maxR) maxR = r;
    }
    expect(maxR - minR).toBeGreaterThan(0.5);
    // 非有限输入按 0 处理，不得产生 NaN。
    expect(ciningKoiPose(k, Number.NaN)).toEqual(p0);
  });

  it('帧动画规格与宽高比表：24 帧、单帧 128×176、90ms/帧；4 张同 cell', () => {
    expect(CINING_KOI_ANIM).toEqual({ frameW: 128, frameH: 176, frames: 24, frameMs: 90 });
    expect(CINING_KOI_ASPECTS).toEqual([128 / 176, 128 / 176, 128 / 176, 128 / 176]);
    expect(CINING_KOI_MAX_ASPECT).toBe(128 / 176);
  });
});

describe('断桥池锦鲤 · 素材与运行期接线', () => {
  it('4 张锦鲤游动 strip 登记在 map.koi / ch01.cining bundle：3072×176（24 帧 ×128×176）、RGBA、体积受控', () => {
    expect(CINING_ASSET_KEYS.map.koi).toHaveLength(4);
    const all = collectAssets(['ch01.cining']);
    CINING_ASSET_KEYS.map.koi.forEach((key, i) => {
      const asset = all.find((a) => a.key === key);
      expect(asset, key).toBeTruthy();
      expect(asset!.url).toBe(`assets/img/map/ch01/cining/koi/koi-swim-${i}.webp`);
      const abs = join(PUBLIC, asset!.url);
      expect(existsSync(abs)).toBe(true);
      const info = webpInfo(readFileSync(abs));
      expect(info, key).toBeTruthy();
      expect([info!.width, info!.height]).toEqual([3072, 176]);
      expect(info!.alpha).toBe(true);
      expect(info!.width).toBeLessThanOrEqual(4096);
      expect(readFileSync(abs).length).toBeLessThan(260_000);
    });
  });

  it('CiningGarden：锦鲤为 24 帧序列帧动画 + 水带轨迹：prepareKoiFrames 切片、koi 契约层、reduced 不推进、update 驱动位置/朝向/帧号', () => {
    expect(GARDEN_CODE).toContain("from './cining-koi'");
    expect(GARDEN_CODE).toContain('CINING_KOI_PLAN');
    expect(GARDEN_CODE).toContain('ciningKoiPose');
    expect(GARDEN_CODE).toContain('CINING_KOI_ANIM');
    // 契约层深度由慈宁宫配置注入；帧切片/游动驱动在唯一实现 FieldGarden。
    expect(GARDEN_CODE).toContain('CINING_WATER_LAYERS.koi');
    expect(FIELD_GARDEN_CODE).toContain('function prepareKoiFrames(scene: Phaser.Scene, def: FieldGardenKoiDef): void');
    expect(FIELD_GARDEN_CODE).toContain('texture.add(i, 0, i * frameW, 0, frameW, frameH)');
    expect(FIELD_GARDEN_CODE).toContain('prepareKoiFrames(scene, def);');
    expect(FIELD_GARDEN_CODE).toContain('private buildKoi(): void');
    expect(FIELD_GARDEN_CODE).toContain('setDepth(def.depth)');
    expect(CINING_WATER_LAYERS.koi).toBe(102);
    expect(FIELD_GARDEN_CODE).toContain('koi.image.setPosition(pose.x, pose.y)');
    expect(FIELD_GARDEN_CODE).toContain('koi.image.setRotation(pose.rotation)');
    expect(FIELD_GARDEN_CODE).toContain('koi.image.setFrame(frame)');
    expect(FIELD_GARDEN_CODE).toMatch(/if \(!this\.ctx\.reduced\) \{[\s\S]*?for \(const koi of this\.kois\)/);
    // 旧倒影在运行期没有任何残留。
    for (const code of [GARDEN_CODE, FIELD_GARDEN_CODE]) {
      expect(code).not.toMatch(/\breflection\b/i);
      expect(code).not.toContain('buildReflection');
      expect(code).not.toContain('CINING_MAP_REFLECTION');
    }
    // 锦鲤不写存档、不发声、不用 Math.random。
    expect(GARDEN_CODE).not.toContain('Math.random');
    expect(FIELD_GARDEN_CODE).not.toContain('Math.random');
  });

  it('锦鲤素材脚本：静图切片登记 Seedream job；游动 strip 登记 4 个 MiniMax-H3 sequence job 与统一缩放/调色（确定性、不联网）', () => {
    const still = readFileSync('tools/build-cining-koi-assets.py', 'utf8');
    expect(still).toContain('imxvkhayp55e7b6');
    expect(still).toContain('def grade_image');
    expect(still).not.toContain('requests');
    expect(still).not.toContain('urllib');
    const anim = readFileSync('tools/build-cining-koi-anim.py', 'utf8');
    for (const job of ['smxvkqehy7e68a6', 'smxvkqei56646fc', 'smxvkqeicffdb3f', 'smxvkqeii490073']) expect(anim).toContain(job);
    expect(anim).toContain('FRAMES = 24');
    expect(anim).toContain('CELL_W, CELL_H = 128, 176');
    expect(anim).toContain('quality=92');
    expect(anim).not.toContain('requests');
    expect(anim).not.toContain('urllib');
  });
});
