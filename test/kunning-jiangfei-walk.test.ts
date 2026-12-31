/**
 * 蒋妃 8 向行走「姿势端正」素材护栏（2026-12-31）。
 *
 * 用户原话：「蒋妃现在走路摇头晃脑的不好，请重新生成八方向素材，走路姿势要端正。」
 * 8 个成品 `public/assets/img/character/kunning/jiangfei/walk_<dir>.webp` 为 18 帧 × 224×400（总宽 4032≤4096，WebP q92），
 * 来源为 sprite 项目 pmy8qfxxe036485 重新生成的行走视频（up_right 因中途整段漂成右侧脸，成品为新 up_left 逐帧镜像）。
 * 这里调用 `tools/kunning-assets/check_jiangfei_walk.py --json-out` 复跑质检，并锁住：
 *  - 8 向成品格式/尺寸/帧数/高度稳定/底边 394±2/无贴边/无绿边/接缝 ≤ 普通相邻帧差/朝向与静态图一致；
 *  - 「摇头晃脑」量化绝对值上限：头部横向摆动极差 ≤ 3px、标准差 ≤ 0.9px、头顶纵向起伏 ≤ 3px；
 *  - 仍是走路而非滑行：下肢带轮廓运动量 ≥ 0.025、下肢体面积变化 ≥ 500px²、步态帧循环 ≥ 3 个不同帧；
 *  - manifest walk 段的 sha256/bytes/任务 id/镜像说明与磁盘一致。
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KUNNING_WALK_FRAME } from '../src/assets/keys';

const ROOT = process.cwd();
const DIR = join(ROOT, 'public/assets/img/character/kunning/jiangfei');
const TOOL = join(ROOT, 'tools/kunning-assets/check_jiangfei_walk.py');
const MANIFEST = join(ROOT, 'assets-src/kunning/jiangfei-manifest.json');
const DIRS = ['down', 'up', 'left', 'right', 'down_left', 'down_right', 'up_left', 'up_right'] as const;
const VIDEO_KEYS = ['front', 'back', 'left', 'right', 'downLeft', 'downRight', 'upLeft', 'upRight'] as const;

interface DirRow {
  new: {
    bytes: number; sha256: string; frameCount: number; frameWidth: number; frameHeight: number;
    seamRatio: number; headCxRange: number; headCxStd: number; headTopRange: number; headTopStd: number;
    upperLeanRange: number; lowerAreaRange: number; lowerMotion: number; heightMin: number; heightMax: number;
    bottomMin: number; bottomMax: number; minMargin: number; greenDominantPx: number; edgeGreenP95: number;
    topRowOpaqueMax: number;
    qa: Record<string, boolean | number> & { pass: boolean };
  };
}

describe('蒋妃 8 向行走素材（端正步态 v2）', () => {
  it('运行时常量 KUNNING_WALK_FRAME 保持 224×400×18 不变', () => {
    expect(KUNNING_WALK_FRAME).toEqual({ width: 224, height: 400, count: 18 });
  });

  it('8 向成品通过 check_jiangfei_walk.py 全部基础 QA 与摇摆/步态阈值', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'jiangfei-walk-'));
    try {
      const out = join(tmp, 'quality.json');
      execFileSync('python3', [TOOL, '--sheets-dir', DIR, '--static-dir', DIR, '--json-out', out], { cwd: ROOT, stdio: 'pipe' });
      const report = JSON.parse(readFileSync(out, 'utf8')) as { allPass: boolean; dirs: DirRow[] };
      expect(report.allPass).toBe(true);
      expect(report.dirs.map((r) => r.new)).toHaveLength(8);
      for (const row of report.dirs) {
        const n = row.new;
        expect(n.frameCount).toBe(18);
        expect([n.frameWidth, n.frameHeight]).toEqual([224, 400]);
        expect(n.heightMax - n.heightMin).toBeLessThanOrEqual(4);
        expect(Math.abs(n.bottomMin - 394)).toBeLessThanOrEqual(2);
        expect(Math.abs(n.bottomMax - 394)).toBeLessThanOrEqual(2);
        expect(n.minMargin).toBeGreaterThanOrEqual(2);
        // 头顶不得被水平切平：最上面一行不透明像素 ≤32px（正常新素材 8–27px，裁切 bug 时 45–82px）
        expect(n.topRowOpaqueMax).toBeLessThanOrEqual(32);
        expect(n.qa.topNotFlatCutLe32).toBe(true);
        expect(n.greenDominantPx).toBe(0);
        expect(n.edgeGreenP95).toBeLessThanOrEqual(25);
        expect(n.seamRatio).toBeLessThanOrEqual(1.0);
        expect(n.qa.pass).toBe(true);
        // 摇头量化上限（旧版头部横向极差 5.62–15.26px / 标准差 1.84–5.44px / 头顶起伏 5–8px）
        expect(n.headCxRange).toBeLessThanOrEqual(3.0);
        expect(n.headCxStd).toBeLessThanOrEqual(0.9);
        expect(n.headTopRange).toBeLessThanOrEqual(3);
        // 仍正常迈步：下肢带轮廓运动量/面积变化
        expect(n.lowerMotion).toBeGreaterThanOrEqual(0.025);
        expect(n.lowerAreaRange).toBeGreaterThanOrEqual(500);
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('manifest walk 段与磁盘成品一致，7 向真实视频 + up_right 镜像有如实登记', () => {
    const m = JSON.parse(readFileSync(MANIFEST, 'utf8')) as {
      walk: {
        frameCount: number; frameWidth: number; frameHeight: number; sheetWidth: number;
        videoTaskIds: Record<(typeof VIDEO_KEYS)[number], string>; rawVideos: Record<(typeof VIDEO_KEYS)[number], string>;
        directions: Record<(typeof DIRS)[number], {
          file: string; bytes: number; sha256: string; realWalkVideo: boolean; mirroredHorizontally: boolean;
          videoKey: string; mirrorNote: string | null; qaHard: { pass: boolean };
          cells: Array<{ sourceFrame: number }>;
          quality: { swayImproved: boolean; gaitPreserved: boolean; headCxRange: number; headTopRange: number; lowerMotion: number };
        }>;
      };
    };
    const w = m.walk;
    expect([w.frameCount, w.frameWidth, w.frameHeight, w.sheetWidth]).toEqual([18, 224, 400, 4032]);
    expect(Object.keys(w.videoTaskIds).sort()).toEqual([...VIDEO_KEYS].sort());
    for (const key of VIDEO_KEYS) {
      expect(w.videoTaskIds[key]).toMatch(/^video-/);
      expect(existsSync(join(ROOT, w.rawVideos[key]))).toBe(true);
    }
    let realCount = 0;
    for (const d of DIRS) {
      const e = w.directions[d];
      const p = join(DIR, `walk_${d}.webp`);
      expect(existsSync(p)).toBe(true);
      expect(e.file).toBe(`public/assets/img/character/kunning/jiangfei/walk_${d}.webp`);
      expect(e.bytes).toBe(readFileSync(p).byteLength);
      expect(e.sha256).toBe(createHash('sha256').update(readFileSync(p)).digest('hex'));
      expect(e.qaHard.pass).toBe(true);
      expect(e.quality.swayImproved).toBe(true);
      expect(e.quality.gaitPreserved).toBe(true);
      expect(e.quality.headCxRange).toBeLessThanOrEqual(3.0);
      expect(e.quality.headTopRange).toBeLessThanOrEqual(3);
      expect(e.quality.lowerMotion).toBeGreaterThanOrEqual(0.025);
      expect(e.cells).toHaveLength(18);
      expect(e.cells.map((c) => c.sourceFrame)).toEqual([...e.cells.map((c) => c.sourceFrame)].sort((a, b) => a - b));
      if (d === 'up_right') {
        expect(e.realWalkVideo).toBe(false);
        expect(e.mirroredHorizontally).toBe(true);
        expect(e.videoKey).toBe('upLeft');
        expect(e.mirrorNote).toContain('up_left');
      } else {
        realCount += 1;
        expect(e.realWalkVideo).toBe(true);
        expect(e.mirroredHorizontally).toBe(false);
      }
    }
    expect(realCount).toBe(7);
  });
});
