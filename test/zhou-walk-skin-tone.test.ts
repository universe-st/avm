/**
 * 邮件 uid=290「主角在移动时，皮肤颜色有明显的变化（颜色变深）」+ 追加「衣服也有些变色」护栏。
 *
 * 主角 Q 版行走帧（普通 8 向 × 20 帧、潜行 8 向 × 8 帧）是独立生成的，皮肤与整套服饰都比对应站立帧更暗/偏色。
 * 调色工具 `tools/calibrate-zhou-walk-skin.py` 以每个朝向的站立图为基准，对行走帧皮肤做
 * CIELAB 亮度/色度分位数曲线匹配（并清理皮肤外缘的绿幕溢色），改前原件备份在
 * `assets-src/character/ch01/q/skin-tone/originals/`，重复 `--apply` 幂等。
 *
 * 这里直接调用工具 `--check --json`（用同一套皮肤掩码读取公共成品），断言：
 *  - 格式/尺寸/帧数/alpha 不变（walk 仍 WEBP 3360×400×20，crouch 仍 PNG 1920×400×8）；
 *  - 每个朝向每一帧的皮肤 RGB 均值与站立图差异 ≤ 3.5，整组平均 ≤ 2.5；
 *  - shirt / trim / pants / shoes / hair 每个朝向每一帧 ≤ 5.0、整组平均 ≤ 2.5，
 *    且鞋子只计白色鞋面主体（鞋蓝饰 `shoeAccent` 为诊断区域，姿态遮挡下样本太少不设硬阈值）；
 *  - 修复前（originals）确实远超阈值（整体最大差 > 10），证明护栏不是空断言；
 *  - manifest 记录的 originals/outputs sha256 与磁盘一致（防止有人只改 PNG 不重跑工具）。
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const TOOL = join(ROOT, 'tools/calibrate-zhou-walk-skin.py');
const MANIFEST = join(ROOT, 'assets-src/character/ch01/q/skin-tone/manifest.json');
const MEAN_TOL = 2.5;
const FRAME_TOL = 3.5;
const CLOTH_MEAN_TOL = 2.5;
const CLOTH_FRAME_TOL = 5.0;
const REQUIRED_REGIONS = ['skin', 'hair', 'shirt', 'trim', 'pants', 'shoes'] as const;
const DIRS = ['down', 'up', 'left', 'right', 'down_left', 'down_right', 'up_left', 'up_right'] as const;

interface FrameRow {
  frame: number;
  skinPixels: number;
  skinRgb: number[] | null;
  delta: number[] | null;
}
interface RegionFrame {
  pixels: number;
  rgb: number[] | null;
  delta: number[] | null;
}
interface RegionStat {
  required: boolean;
  static: { pixels: number; rgb: number[] | null };
  after: {
    frames: RegionFrame[];
    meanDelta: number[] | null;
    maxAbsDelta: number | null;
    ok: boolean;
    reasons: string[];
  };
  before: {
    frames: RegionFrame[];
    meanDelta: number[] | null;
    maxAbsDelta: number | null;
  } | null;
}
interface DirEntry {
  static: { skinPixels: number; skinRgb: number[]; size: number[] };
  file: { format: string; mode: string; width: number; height: number; frames: number; bytes: number };
  frames: FrameRow[];
  meanDelta: number[];
  maxAbsDelta: number;
  alphaMaxDelta: number | null;
  shapePreserved: boolean | null;
  ok: boolean;
  reasons: string[];
  spillYellow: { after: number[] };
  before: { meanDelta: number[]; maxAbsDelta: number; spillYellow: number[] } | null;
  regions: Record<string, RegionStat>;
}
interface GroupEntry {
  frameWidth: number;
  frameHeight: number;
  frames: number;
  dirs: Record<string, DirEntry>;
}
interface CheckReport {
  ok: boolean;
  tolerance: { meanRgb: number; frameRgb: number; clothMeanRgb: number; clothFrameRgb: number };
  regions: string[];
  requiredRegions: string[];
  groups: Record<'walk' | 'crouch', GroupEntry>;
}

function loadReport(): CheckReport {
  const raw = execFileSync('python3', [TOOL, '--check', '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(raw) as CheckReport;
}

const report = loadReport();

describe('主角行走帧肤色一致性（邮件 uid=290）', () => {
  it('工具 --check 全量通过，容差口径写在报告里', () => {
        expect(report.ok).toBe(true);
        expect(report.tolerance).toEqual({
          meanRgb: MEAN_TOL,
          frameRgb: FRAME_TOL,
          clothMeanRgb: CLOTH_MEAN_TOL,
          clothFrameRgb: CLOTH_FRAME_TOL,
        });
        expect(report.requiredRegions).toEqual([...REQUIRED_REGIONS]);
        expect(report.regions).toEqual([...REQUIRED_REGIONS, 'shoeAccent']);
  });

  it('普通行走 8 向：格式 / 尺寸 / 帧数 / alpha 不变，且每帧肤色均值贴近对应站立图', () => {
        const group = report.groups.walk;
        expect(group.frameWidth).toBe(168);
        expect(group.frameHeight).toBe(400);
        expect(group.frames).toBe(20);
        expect(Object.keys(group.dirs).sort()).toEqual([...DIRS].sort());
        for (const direction of DIRS) {
          const entry = group.dirs[direction]!;
          expect(entry.ok, `${direction}: ${entry.reasons.join('; ')}`).toBe(true);
          expect(entry.file.format).toBe('WEBP');
          expect(entry.file.mode).toBe('RGBA');
          expect(entry.file.width).toBe(3360);
          expect(entry.file.height).toBe(400);
          expect(entry.frames.length).toBe(20);
          expect(entry.static.size).toEqual([160, 400]);
          expect(entry.static.skinPixels).toBeGreaterThan(1500);
          expect(entry.alphaMaxDelta).toBe(0);
          expect(entry.shapePreserved).toBe(true);
          // 首 / 中 / 尾帧和所有帧都要在容差内
          expect(entry.frames.length).toBe(20);
          for (const row of entry.frames) {
            expect(row.skinPixels, `${direction}#${row.frame} skin pixels`).toBeGreaterThan(400);
            expect(row.delta, `${direction}#${row.frame} delta`).not.toBeNull();
            expect(Math.max(...(row.delta as number[]).map(Math.abs))).toBeLessThanOrEqual(FRAME_TOL);
          }
          expect(Math.max(...entry.meanDelta.map(Math.abs))).toBeLessThanOrEqual(MEAN_TOL);
          // 修复前确实偏（否则这条护栏没有意义）
          expect(entry.before?.maxAbsDelta ?? 0).toBeGreaterThan(3);
        }
  });

  it('潜行行走 8 向：格式 / 尺寸 / 帧数 / alpha 不变，且每帧肤色均值贴近潜行站立图', () => {
        const group = report.groups.crouch;
        expect(group.frameWidth).toBe(240);
        expect(group.frameHeight).toBe(400);
        expect(group.frames).toBe(8);
        expect(Object.keys(group.dirs).sort()).toEqual([...DIRS].sort());
        for (const direction of DIRS) {
          const entry = group.dirs[direction]!;
          expect(entry.ok, `${direction}: ${entry.reasons.join('; ')}`).toBe(true);
          expect(entry.file.format).toBe('PNG');
          expect(entry.file.mode).toBe('RGBA');
          expect(entry.file.width).toBe(1920);
          expect(entry.file.height).toBe(400);
          expect(entry.frames.length).toBe(8);
          expect(entry.static.size).toEqual([240, 400]);
          expect(entry.static.skinPixels).toBeGreaterThan(1500);
          expect(entry.alphaMaxDelta).toBe(0);
          expect(entry.shapePreserved).toBe(true);
          for (const row of entry.frames) {
            expect(row.skinPixels, `${direction}#${row.frame} skin pixels`).toBeGreaterThan(400);
            expect(row.delta, `${direction}#${row.frame} delta`).not.toBeNull();
            expect(Math.max(...(row.delta as number[]).map(Math.abs))).toBeLessThanOrEqual(FRAME_TOL);
          }
          expect(Math.max(...entry.meanDelta.map(Math.abs))).toBeLessThanOrEqual(MEAN_TOL);
          expect(entry.before?.maxAbsDelta ?? 0).toBeGreaterThan(2);
        }
  });

  it('整体服饰 / 头发 / 描边：16 向每帧都贴近站立图，修复前确实明显偏色', () => {
        let maxAfter = 0;
        let maxBefore = 0;
        for (const [groupName, group] of Object.entries(report.groups)) {
          for (const direction of DIRS) {
            const entry = group.dirs[direction]!;
            for (const regionName of REQUIRED_REGIONS) {
              const region = entry.regions[regionName]!;
              const label = `${groupName}/${direction}/${regionName}`;
              expect(region.required, label).toBe(true);
              expect(region.after.ok, `${label}: ${region.after.reasons.join('; ')}`).toBe(true);
              expect(region.after.reasons, label).toEqual([]);
              expect(region.after.frames.length, label).toBe(group.frames);
              const frameTol = regionName === 'skin' ? FRAME_TOL : CLOTH_FRAME_TOL;
              const meanTol = regionName === 'skin' ? MEAN_TOL : CLOTH_MEAN_TOL;
              for (const row of region.after.frames) {
                expect(row.pixels, `${label} pixels`).toBeGreaterThan(150);
                expect(row.delta, label).not.toBeNull();
                expect(Math.max(...(row.delta as number[]).map(Math.abs)), label).toBeLessThanOrEqual(frameTol);
              }
              expect(region.after.meanDelta, label).not.toBeNull();
              expect(
                Math.max(...(region.after.meanDelta as number[]).map(Math.abs)),
                label,
              ).toBeLessThanOrEqual(meanTol);
              expect(region.after.maxAbsDelta, label).not.toBeNull();
              maxAfter = Math.max(maxAfter, region.after.maxAbsDelta as number);
              expect(region.before, label).not.toBeNull();
              expect(region.before?.maxAbsDelta, label).not.toBeNull();
              if (regionName !== 'hair' && regionName !== 'skin') {
                // 衬衫、蓝领条、裤子、白鞋修复前都明显偏色（每向单帧最大差 >5）
                expect(region.before?.maxAbsDelta ?? 0, label).toBeGreaterThan(5);
                maxBefore = Math.max(maxBefore, region.before?.maxAbsDelta ?? 0);
              }
            }
            // shoeAccent（鞋蓝饰）不是硬护栏：部分行走帧仅有零星蓝饰像素或没有；
            // 存在时只断言是诊断项，颜色变化由 trim/shoes 两组硬护栏 + 实机图共同覆盖。
            const accent = entry.regions.shoeAccent!;
            expect(accent.required).toBe(false);
          }
        }
        expect(maxBefore).toBeGreaterThan(30);
        expect(maxAfter).toBeLessThanOrEqual(3.5);
  });

  it('修复前后对照：普通行走整体最大偏差从 >10 收敛到 ≤2', () => {
        const before: number[] = [];
        const after: number[] = [];
        for (const group of [report.groups.walk, report.groups.crouch]) {
          for (const direction of DIRS) {
            const entry = group.dirs[direction]!;
            before.push(entry.before?.maxAbsDelta ?? 0);
            after.push(entry.maxAbsDelta);
          }
        }
        expect(Math.max(...before)).toBeGreaterThan(10);
        expect(Math.max(...after)).toBeLessThanOrEqual(2);
  });

  it('manifest 记录的 originals / outputs sha256 与磁盘一致', () => {
        expect(existsSync(MANIFEST)).toBe(true);
        const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as {
          version: number;
          originals: Record<string, { sha256: string; bytes: number }>;
          outputs: Record<string, { sha256: string; bytes: number }>;
        };
        const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
        expect(manifest.version).toBe(2);
        expect(Object.keys(manifest.originals).length).toBe(16);
        expect(Object.keys(manifest.outputs).length).toBe(16);
        for (const [relative, info] of Object.entries(manifest.originals)) {
          const path = join(ROOT, 'assets-src/character/ch01/q/skin-tone/originals', relative);
          expect(sha(path), relative).toBe(info.sha256);
        }
        for (const [relative, info] of Object.entries(manifest.outputs)) {
          const path = join(ROOT, 'public', relative);
          expect(sha(path), relative).toBe(info.sha256);
          expect(entryBytes(path)).toBe(info.bytes);
        }
  });
});

function entryBytes(path: string): number {
  return readFileSync(path).byteLength;
}
