import { spawnSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';
import { CH01_KITCHEN_FRAME, CH01_KITCHEN_WALK_FRAME_COUNT } from '../src/assets/keys';

/**
 * 老麦行走 sheet 的三条铁律护栏（2026-12-07 邮件 uid=246）。
 *
 * 用户原话：「老麦的图上次脸上的白色被抠了，修复了之后，又变成边上没抠干净。……
 * 并且老麦又出现了向东北方向走的时候变瘦的问题。」
 *
 * 判定和工具是**同一套**：测试直接跑 `tools/repair-kitchen-walk-assets.py --check --json`，
 * 断言 (a) 帧间「人体宽度」（头肩带）波动 ≤12%、(b) 轮廓上近白/高饱和绿像素不超标、
 * (c) 头部带里还有足够的白色不透明像素（脸谱没被抠没）、(d) 头部带没有被包住的透明洞。
 *
 * 为什么走 Python：仓库里没有 JS 的 WebP 解码器（`pnpm assets:pass` 也已经依赖 python3），
 * 而在 TS 里手写 VP8L 解码不划算。断言阈值仍写在这个文件里，改标准必须同时改说明。
 */

const ROOT = process.cwd();
const DIRECTIONS = ['down', 'up', 'left', 'right', 'down_left', 'down_right', 'up_left', 'up_right'] as const;

/** 与 `tools/repair-kitchen-walk-assets.py` 顶部常量保持一致。 */
const WHITE_RIM_MAX = 0.08;
const GREEN_RIM_MAX = 0.03;
const FACE_HOLE_MAX = 400;
const BODY_WIDTH_MAX = 0.12;

interface DirectionReport {
  readonly whiteRim: number;
  readonly greenRim: number;
  readonly faceHole: number;
  readonly faceWhite: number | null;
  readonly faceWhiteMin: number | null;
  readonly bodyWidthDev: number;
  readonly bodyHeightDev: number;
  readonly minMargin: number | null;
  readonly width: number;
}

interface Report {
  readonly slug: string;
  readonly directions: Record<string, DirectionReport>;
  readonly violations?: string[];
  readonly warnings?: string[];
}

interface CheckOutput {
  readonly reports: Report[];
  readonly violations: string[];
  readonly warnings: string[];
}

function runTool(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync('python3', ['tools/repair-kitchen-walk-assets.py', ...args], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  if (result.error) {
    throw new Error(`跑不动 python3（pnpm check 的 assets:pass 也依赖它）：${String(result.error)}`);
  }
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

let cached: CheckOutput | null = null;
function check(): CheckOutput {
  if (cached) return cached;
  const { stdout, stderr } = runTool(['--check', '--json']);
  const line = stdout.trim().split('\n').at(-1) ?? '';
  try {
    cached = JSON.parse(line) as CheckOutput;
  } catch {
    throw new Error(`--check --json 没吐出 JSON：stdout=${stdout.slice(0, 400)} stderr=${stderr.slice(0, 400)}`);
  }
  return cached;
}

function oldMai(): Report {
  const report = check().reports.find((item) => item.slug === 'old_mai');
  if (!report) throw new Error('--check 没有 old_mai 的报告');
  return report;
}

describe('老麦行走 sheet（old_mai_walk_*）', () => {
  // 解码 + 逐帧量 8 个方向要 8–10 秒，放在钩子里只跑一次（默认 10s 的钩子上限不够）。
  beforeAll(() => {
    check();
  }, 120_000);

  it('8 方向都在，整张宽度 = 帧宽 × 20 且 < 4096', () => {
    const report = oldMai();
    for (const direction of DIRECTIONS) {
      const entry = report.directions[direction];
      expect(entry, `${direction} 缺 sheet`).toBeDefined();
      expect(entry!.width, `${direction} sheet 宽`).toBe(
        CH01_KITCHEN_FRAME.width * CH01_KITCHEN_WALK_FRAME_COUNT,
      );
      expect(entry!.width).toBeLessThan(4096);
    }
  });

  it('(a) 帧间人体宽度 / 身高波动 ≤12%（不逐帧按各自 bbox 缩放）', () => {
    for (const direction of DIRECTIONS) {
      const entry = oldMai().directions[direction]!;
      // 「人体宽度」= 头肩带（内容上 5%–30%）逐行宽度的中位数，姿势摆动不动它。
      expect(entry.bodyWidthDev, `${direction} 帧间宽度波动 ${(entry.bodyWidthDev * 100).toFixed(1)}%`).toBeLessThanOrEqual(
        BODY_WIDTH_MAX,
      );
      expect(entry.bodyHeightDev, `${direction} 帧间身高波动 ${(entry.bodyHeightDev * 100).toFixed(1)}%`).toBeLessThanOrEqual(
        BODY_WIDTH_MAX,
      );
    }
  });

  it('(b) 轮廓上没有明显的白边 / 绿边（despill 做过）', () => {
    for (const direction of DIRECTIONS) {
      const entry = oldMai().directions[direction]!;
      expect(entry.whiteRim, `${direction} 白边 ${(entry.whiteRim * 100).toFixed(1)}%`).toBeLessThanOrEqual(
        WHITE_RIM_MAX,
      );
      expect(entry.greenRim, `${direction} 绿边 ${(entry.greenRim * 100).toFixed(1)}%`).toBeLessThanOrEqual(
        GREEN_RIM_MAX,
      );
    }
  });

  it('(c) 脸谱还在：头部带白色不透明像素 ≥ 静态图的 55%，且没有大块空洞', () => {
    let checked = 0;
    for (const direction of DIRECTIONS) {
      const entry = oldMai().directions[direction]!;
      expect(entry.faceHole, `${direction} 头部空洞 ${entry.faceHole}px`).toBeLessThanOrEqual(FACE_HOLE_MAX);
      if (entry.faceWhiteMin === null || entry.faceWhite === null) continue;
      checked += 1;
      expect(entry.faceWhite, `${direction} 脸谱白 ${entry.faceWhite}px（下限 ${entry.faceWhiteMin}）`).toBeGreaterThanOrEqual(
        entry.faceWhiteMin,
      );
    }
    // 背面（up）本来就看不到脸谱；正/斜前向至少要有 5 个方向能验。
    expect(checked).toBeGreaterThanOrEqual(5);
  });

  it('内容不顶到帧边（NEAREST 采样会蹭到隔壁帧）', () => {
    for (const direction of DIRECTIONS) {
      const entry = oldMai().directions[direction]!;
      expect(entry.minMargin, `${direction} 留白`).toBeGreaterThanOrEqual(1);
    }
  });

  it('工具自检：同一套判定在合成坏素材上必须变红', () => {
    const { stdout } = runTool(['--self-test', '--json']);
    const parsed = JSON.parse(stdout.trim().split('\n').at(-1) ?? '{}') as {
      cleanWhiteRim?: number;
      dirtyWhiteRim?: number;
      detected?: boolean;
    };
    expect(parsed.detected, `干净 ${parsed.cleanWhiteRim} / 坏素材 ${parsed.dirtyWhiteRim}`).toBe(true);
    expect(parsed.dirtyWhiteRim ?? 0).toBeGreaterThan(WHITE_RIM_MAX);
    expect(parsed.cleanWhiteRim ?? 1).toBeLessThanOrEqual(WHITE_RIM_MAX);
  }, 60_000);

  it('--check 整体零违规', () => {
    expect(check().violations, check().violations.join('\n')).toEqual([]);
  });
});