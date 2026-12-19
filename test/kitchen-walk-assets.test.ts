import { spawnSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';
import { CH01_KITCHEN_WALK_FRAME_COUNT, KITCHEN_CAST } from '../src/assets/keys';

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
/** 行走帧身高 vs 静态图身高（2026-12-08 邮件 251）：走起来不许比站着矮一截。 */
const HEIGHT_DEV_MAX = 0.02;

/** 老麦的 sheet 帧宽 = 200（`KITCHEN_CAST.oldMai.walkFrameWidth`），不是全局 192。 */
const OLD_MAI_SHEET_WIDTH = KITCHEN_CAST.oldMai.walkFrameWidth * CH01_KITCHEN_WALK_FRAME_COUNT;

interface DirectionReport {
  readonly whiteRim: number;
  readonly greenRim: number;
  readonly faceHole: number;
  readonly faceWhite: number | null;
  readonly faceWhiteMin: number | null;
  readonly bodyWidthDev: number;
  readonly bodyHeightDev: number;
  readonly bodyHeight: number;
  readonly stillHeight: number | null;
  readonly heightDev: number | null;
  readonly minMargin: number | null;
  readonly width: number;
  readonly stillBodyWidth?: number | null;
  readonly stillTorsoWidth?: number | null;
  readonly torsoWidth?: number;
  readonly widthRatio?: number | null;
  readonly torsoRatio?: number | null;
  readonly frameWidthRatioMin?: number | null;
  readonly frameWidthRatioMax?: number | null;
  readonly frameWidthOutOfBand?: number[];
  readonly footBottomMin?: number | null;
  readonly footBottomMax?: number | null;
  readonly footOutOfBand?: number[];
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
  const { stdout, stderr } = runTool(['--check', '--all', '--json']);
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

  it('8 方向都在，整张宽度 = 帧宽(200) × 20 = 4000 且 < 4096', () => {
    const report = oldMai();
    // 200 而不是 192：东北向的并集 184 宽、放到静态图的 371 高要 193px（邮件 251）。
    expect(KITCHEN_CAST.oldMai.walkFrameWidth).toBe(200);
    expect(OLD_MAI_SHEET_WIDTH).toBe(4000);
    for (const direction of DIRECTIONS) {
      const entry = report.directions[direction];
      expect(entry, `${direction} 缺 sheet`).toBeDefined();
      expect(entry!.width, `${direction} sheet 宽`).toBe(OLD_MAI_SHEET_WIDTH);
      expect(entry!.width).toBeLessThan(4096);
    }
  });

  it('(a2) 每个方向的行走帧身高都对齐静态图（偏差 ≤2%，东北向 ≈371）', () => {
    for (const direction of DIRECTIONS) {
      const entry = oldMai().directions[direction]!;
      expect(entry.stillHeight, `${direction} 缺静态图`).not.toBeNull();
      // 旧版 192 帧宽把最宽的那一向卡在 354 ——「朝东北走变瘦」的一半根因（邮件 246/251）。
      // 邮件 252 的朝向校准把这张图换到了 `up`，所以这里只断言身高，不写死方向名。
      expect(
        entry.heightDev,
        `${direction} 走帧高 ${entry.bodyHeight} vs 静态 ${entry.stillHeight}（偏差 ${((entry.heightDev ?? 1) * 100).toFixed(1)}%）`,
      ).toBeLessThanOrEqual(HEIGHT_DEV_MAX);
    }
    // 最宽的那一向也要 ≈371（谁最宽会随素材变动，见 ASSET-PIPELINE「方向校准」）
    for (const direction of DIRECTIONS) {
      expect(oldMai().directions[direction]!.bodyHeight, `${direction} 走帧身高`).toBeGreaterThanOrEqual(364);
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

  it('工具自检：白边 + 帧宽装不下 + 走/站压瘦拉胖 + 单帧异常，各判定都会变红', () => {
    const { stdout } = runTool(['--self-test', '--json']);
    const parsed = JSON.parse(stdout.trim().split('\n').at(-1) ?? '{}') as {
      cleanWhiteRim?: number;
      dirtyWhiteRim?: number;
      detected?: boolean;
      oldGeometryHeight?: number;
      oldGeometryHeightDev?: number;
      detectedHeight?: boolean;
      cleanWidthRatio?: number;
      thinWidthRatio?: number;
      fatWidthRatio?: number;
      oneFrameWidthRatio?: number;
      oneFrameOutOfBand?: number[];
      detectedWidthThin?: boolean;
      detectedWidthFat?: boolean;
      detectedFrameOutlier?: boolean;
    };
    expect(parsed.detected, `干净 ${parsed.cleanWhiteRim} / 坏素材 ${parsed.dirtyWhiteRim}`).toBe(true);
    expect(parsed.dirtyWhiteRim ?? 0).toBeGreaterThan(WHITE_RIM_MAX);
    expect(parsed.cleanWhiteRim ?? 1).toBeLessThanOrEqual(WHITE_RIM_MAX);
    // 反向验证：把同一批帧按**装不下**的帧宽（并集 −20px）重排，高度只能矮一截 → 身高护栏必须报。
    // 不写死 192：邮件 254 之后最宽方向的并集是 174，192 已经装得下，写死就等于没验证。
    expect(
      parsed.detectedHeight,
      `帧宽不够时身高 ${parsed.oldGeometryHeight}、偏差 ${((parsed.oldGeometryHeightDev ?? 0) * 100).toFixed(1)}%`,
    ).toBe(true);
    expect(parsed.oldGeometryHeightDev ?? 0).toBeGreaterThan(HEIGHT_DEV_MAX);
    // 2026-12-19 金吾卫右走变瘦：压瘦/拉胖/只坏一帧 三种负例都必须被同一套 width_violations 抓到。
    expect(parsed.detectedWidthThin, `thin=${parsed.thinWidthRatio}`).toBe(true);
    expect(parsed.detectedWidthFat, `fat=${parsed.fatWidthRatio}`).toBe(true);
    expect(parsed.thinWidthRatio ?? 1).toBeLessThan(0.88);
    expect(parsed.fatWidthRatio ?? 0).toBeGreaterThan(1.25);
    expect(parsed.detectedFrameOutlier, `one=${parsed.oneFrameOutOfBand?.join(',')}`).toBe(true);
    expect(parsed.oneFrameOutOfBand).toContain(1);
  }, 60_000);

  it('全角色（--check --all）：走/站头肩带比、躯干比、逐帧体宽与脚底全部达标', () => {
    const reports = check().reports;
    expect(reports.map((r) => r.slug).sort()).toEqual(['cook', 'eunuch', 'guard', 'old_ken', 'old_mai']);
    for (const report of reports) {
      for (const direction of DIRECTIONS) {
        const entry = report.directions[direction]!;
        expect(entry.widthRatio, `${report.slug}_${direction} widthRatio=${entry.widthRatio}`).toBeGreaterThanOrEqual(0.88);
        expect(entry.widthRatio, `${report.slug}_${direction} widthRatio=${entry.widthRatio}`).toBeLessThanOrEqual(1.25);
        expect(entry.torsoRatio, `${report.slug}_${direction} torsoRatio=${entry.torsoRatio}`).toBeGreaterThanOrEqual(0.76);
        expect(entry.torsoRatio, `${report.slug}_${direction} torsoRatio=${entry.torsoRatio}`).toBeLessThanOrEqual(1.45);
        expect(entry.frameWidthOutOfBand, `${report.slug}_${direction} 逐帧体宽越界`).toEqual([]);
        expect(entry.footOutOfBand, `${report.slug}_${direction} 脚底越界`).toEqual([]);
      }
    }
    expect(check().violations, check().violations.join('\n')).toEqual([]);
  });

  it('--check 整体零违规', () => {
    expect(check().violations, check().violations.join('\n')).toEqual([]);
  });
});