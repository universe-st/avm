import { spawnSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * 老麦八方向「比例」护栏（2026-12-09 邮件 uid=254）。
 *
 * 用户原话（两张实机截图）：「这两个场景里明显老麦还是瘦的变形了，图片素材拉伸有问题。」
 *
 * 根因不是运行时缩放：`pair-actor.ts` 的 `castScale()` 是**等比**的（只按身高补偿）。
 * 是素材本身的宽高比对不上 —— 252 的朝向校准把 `down_left/down_right` 换成了「侧面图」，
 * 静态 bbox 只剩 109/371 = 0.294（比纯侧面 0.307 还窄）；`up_left/up_right` 只有 0.332。
 * 45° 的正面不可能比纯侧面窄，45° 的背面也不该只有正背的 78%。
 *
 * 判定与工具同一份：测试跑 `tools/fix-oldmai-proportions.py --check --json`，断言
 * (a) 8 方向静态宽高比在期望带里、前斜向不比侧面窄；
 * (b) 归一化过的 5 个方向：帧宽摆动 ≤10%、头部带摆动 ≤6%（头不许被一起拉宽）、
 *     帧宽中位数 ≈ 静态宽度（0.95–1.05）；
 * (c) 三对方向是镜像（静态 + 行走逐帧）、脚底仍在 394、身高仍是 371、内容不顶帧边；
 * (d) 工具自检：把「压扁的静态图 / 没归一化的 sheet / 整帧缩放（含头）」喂进去必须变红。
 *
 * 为什么走 Python：仓库里没有 JS 的 WebP 解码器（`test/kitchen-walk-assets.test.ts` 同理）。
 * 阈值写在这里 —— 改标准必须同时改 `tools/fix-oldmai-proportions.py` 与
 * `docs/ASSET-PIPELINE.md`「老麦比例」。
 */

const ROOT = process.cwd();

/** 与 `tools/fix-oldmai-proportions.py` 顶部常量保持一致。 */
const MAX_FRAME_WIDTH_DEV = 0.1;
const MAX_HEAD_BAND_DEV = 0.06;
const MEDIAN_TO_STILL = [0.95, 1.05] as const;
const CLAMP = [0.85, 1.2] as const;
const NORMALIZED = ['up', 'up_left', 'up_right', 'down_left', 'down_right'] as const;
const DIRECTIONS = ['down', 'up', 'left', 'right', 'down_left', 'down_right', 'up_left', 'up_right'] as const;

interface DirectionEntry {
  readonly direction: string;
  readonly stillWidth: number;
  readonly stillHeight: number;
  readonly stillRatio: number;
  readonly ratioBand: readonly [number, number];
  readonly stillFaceDx: number;
  readonly frameWidthMedian: number;
  readonly frameWidthMin: number;
  readonly frameWidthMax: number;
  readonly frameWidthDev: number;
  readonly headWidthDev: number;
  readonly frameHeightMedian: number;
  readonly medianToStill: number | null;
  readonly footBottomMin: number;
  readonly footBottomMax: number;
  readonly minMargin: number;
}

interface CheckOutput {
  readonly slug: string;
  readonly frameWidth: number;
  readonly directions: Record<string, DirectionEntry>;
  readonly normalized: readonly string[];
  readonly thresholds: {
    readonly frameWidthDev: number;
    readonly headWidthDev: number;
    readonly clamp: readonly [number, number];
    readonly medianToStill: readonly [number, number];
  };
  readonly violations: readonly string[];
}

interface SelfTestCase {
  readonly case: string;
  readonly description: string;
  readonly detected: boolean;
  readonly problems?: readonly string[];
  readonly frameWidthDev?: number;
  readonly headWidthDev?: number;
}

function runTool(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync('python3', ['tools/fix-oldmai-proportions.py', ...args], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  if (result.error) {
    throw new Error(`跑不动 python3（pnpm check 的 assets:pass 也依赖它）：${String(result.error)}`);
  }
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

function lastJson<T>(stdout: string, stderr: string): T {
  const line = stdout.trim().split('\n').at(-1) ?? '';
  try {
    return JSON.parse(line) as T;
  } catch {
    throw new Error(`没吐出 JSON：stdout=${stdout.slice(0, 400)} stderr=${stderr.slice(0, 400)}`);
  }
}

let cached: CheckOutput | null = null;
function check(): CheckOutput {
  if (cached) return cached;
  const { stdout, stderr } = runTool(['--check', '--json']);
  cached = lastJson<CheckOutput>(stdout, stderr);
  return cached;
}

describe('老麦八方向比例（邮件 254：前斜向不是侧面图）', () => {
  // 解码 + 逐帧量 8 个方向要 8–12 秒
  beforeAll(() => {
    check();
  }, 180_000);

  it('工具阈值与本测试一致（改标准别只改一边）', () => {
    const thresholds = check().thresholds;
    expect(thresholds.frameWidthDev).toBe(MAX_FRAME_WIDTH_DEV);
    expect(thresholds.headWidthDev).toBe(MAX_HEAD_BAND_DEV);
    expect(thresholds.clamp).toEqual([...CLAMP]);
    expect(thresholds.medianToStill).toEqual([...MEDIAN_TO_STILL]);
    expect([...check().normalized]).toEqual([...NORMALIZED]);
  });

  it('(a) 8 方向静态宽高比落在期望带里（down 0.44–0.48 / 斜向 0.36–0.42 / 侧面 0.30–0.34 / up 0.41–0.45）', () => {
    for (const direction of DIRECTIONS) {
      const entry = check().directions[direction]!;
      const [lo, hi] = entry.ratioBand;
      expect(
        entry.stillRatio,
        `${direction} 静态 ${entry.stillWidth}×${entry.stillHeight} = ${entry.stillRatio}，期望 ${lo}–${hi}`,
      ).toBeGreaterThanOrEqual(lo);
      expect(entry.stillRatio, `${direction} 静态宽高比`).toBeLessThanOrEqual(hi);
    }
  });

  it('(a2) 前斜向不许比侧面还窄（254 的病根：down_left 0.294 < left 0.307）', () => {
    const left = check().directions.left!;
    const right = check().directions.right!;
    for (const [diagonal, side] of [
      ['down_left', left],
      ['down_right', right],
    ] as const) {
      expect(
        check().directions[diagonal]!.stillRatio,
        `${diagonal} ${check().directions[diagonal]!.stillRatio} vs ${side.direction} ${side.stillRatio}`,
      ).toBeGreaterThan(side.stillRatio + 0.02);
    }
  });

  it('(b) 归一化过的 5 个方向：帧宽摆动 ≤10%、头部带摆动 ≤6%、中位≈静态（0.95–1.05）', () => {
    for (const direction of NORMALIZED) {
      const entry = check().directions[direction]!;
      expect(
        entry.frameWidthDev,
        `${direction} 帧宽 ${entry.frameWidthMin}–${entry.frameWidthMax}（中位 ${entry.frameWidthMedian}）摆动 ${(
          entry.frameWidthDev * 100
        ).toFixed(1)}%`,
      ).toBeLessThanOrEqual(MAX_FRAME_WIDTH_DEV);
      expect(
        entry.headWidthDev,
        `${direction} 头部带摆动 ${(entry.headWidthDev * 100).toFixed(1)}%（头被一起拉宽了）`,
      ).toBeLessThanOrEqual(MAX_HEAD_BAND_DEV);
      expect(entry.medianToStill, `${direction} 行走帧宽中位数 / 静态宽度`).not.toBeNull();
      expect(entry.medianToStill!).toBeGreaterThanOrEqual(MEDIAN_TO_STILL[0]);
      expect(entry.medianToStill!).toBeLessThanOrEqual(MEDIAN_TO_STILL[1]);
    }
  });

  it('(c) 脚底仍在 394、身高 371、内容不顶帧边（归一化只改宽度）', () => {
    for (const direction of DIRECTIONS) {
      const entry = check().directions[direction]!;
      expect(entry.frameHeightMedian, `${direction} 行走帧身高`).toBeGreaterThanOrEqual(364);
      expect(entry.stillHeight, `${direction} 静态身高`).toBe(371);
      expect(entry.footBottomMin, `${direction} 脚底`).toBe(394);
      expect(entry.footBottomMax, `${direction} 脚底`).toBe(394);
      expect(entry.minMargin, `${direction} 留白`).toBeGreaterThanOrEqual(1);
    }
  });

  it('(c2) 三对方向是镜像（静态 + 行走逐帧；WebP 有损，用平均差容差）', () => {
    // 镜像比对写在 python 侧（要解码 webp），这里只断言它没有报。
    expect(check().violations, check().violations.join('\n')).toEqual([]);
  });

  it('(d) 工具自检：压扁的静态图 / 未归一化 sheet / 整帧缩放（含头）都必须变红', () => {
    const { stdout, stderr } = runTool(['--self-test', '--json']);
    const parsed = lastJson<{ cases: SelfTestCase[]; detected: boolean }>(stdout, stderr);
    expect(parsed.detected, JSON.stringify(parsed.cases)).toBe(true);
    const byCase = new Map(parsed.cases.map((item) => [item.case, item]));
    const squashed = byCase.get('squashedStill');
    expect(squashed?.detected, '静态图压到 0.294 必须被比例护栏抓住').toBe(true);
    expect(squashed?.problems?.join('\n') ?? '').toContain('down_left');
    const noNormalize = byCase.get('noNormalize');
    expect(noNormalize?.detected, '帧宽摆动 26% 的 sheet 必须被抓住').toBe(true);
    expect(noNormalize?.frameWidthDev ?? 0).toBeGreaterThan(MAX_FRAME_WIDTH_DEV);
    const headStretched = byCase.get('headStretched');
    expect(headStretched?.detected, '整帧缩放把头的宽度也拉了，必须被头部带护栏抓住').toBe(true);
    expect(headStretched?.headWidthDev ?? 0).toBeGreaterThan(MAX_HEAD_BAND_DEV);
  }, 120_000);
});