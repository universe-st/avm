import { spawnSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * 八方向素材的「朝向正确性」护栏（2026-12-08 邮件 uid=252）。
 *
 * 用户原话：「你这里明显人物的姿态是往左上走而不是右上走的。」
 * —— 指的是东北向（`old_mai_walk_up_right`）：白脸量最小（最背）却偏在左边（朝左），
 *    两个判据互相矛盾，所以那张图其实是「往左上走」。
 *
 * 判定和工具是**同一套**：测试跑 `tools/calibrate-kitchen-dirs.py --check --json`，
 * 断言 (a) 白脸量「越转越背」单调、(b) 白脸偏置的符号 = 朝向侧、(c) 左右/斜向是镜像对。
 * 为什么走 Python：仓库里没有 JS 的 WebP 解码器（`test/kitchen-walk-assets.test.ts` 同理）。
 * 阈值写在这里，改标准必须同时改 `tools/calibrate-kitchen-dirs.py` 与
 * `docs/ASSET-PIPELINE.md`「方向校准」。
 */

const ROOT = process.cwd();

/** 相邻两档白脸量至少要差这么多倍，否则两个方向其实是同一张图。 */
const FACE_STEP = 1.12;
/** 白脸偏置的「确实偏这一侧」下限（按头宽归一化）。 */
const FACE_DX_MIN = 0.02;
/** 镜像对必须比「直接相关」高这么多，才算真的左右翻转。 */
const MIRROR_MARGIN = 0.02;

interface DirectionEntry {
  readonly facePx: number;
  readonly faceDx: number;
  readonly walkFacePx: number;
  readonly walkFaceDx: number;
}

interface Report {
  readonly slug: string;
  readonly directions: Record<string, DirectionEntry>;
  readonly mirrors: Record<string, { direct: number; mirror: number }>;
  readonly problems: string[];
}

interface CheckOutput {
  readonly reports: Report[];
  readonly violations: string[];
}

interface SelfTestOutput {
  readonly problems: string[];
  readonly detected: boolean;
}

function runTool(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync('python3', ['tools/calibrate-kitchen-dirs.py', ...args], {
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

let cachedSelfTest: SelfTestOutput | null = null;
function selfTest(): SelfTestOutput {
  if (cachedSelfTest) return cachedSelfTest;
  const { stdout, stderr } = runTool(['--self-test', '--json']);
  cachedSelfTest = lastJson<SelfTestOutput>(stdout, stderr);
  return cachedSelfTest;
}

function oldMai(): Report {
  const report = check().reports.find((item) => item.slug === 'old_mai');
  if (!report) throw new Error('--check 没有 old_mai 的报告');
  return report;
}

/** 「越转越背」的阶梯：左列到右列，白脸量必须单步变大。 */
const LADDER: readonly (readonly [string, readonly string[]])[] = [
  ['up', ['up']],
  ['upLeft/upRight', ['up_left', 'up_right']],
  ['left/right', ['left', 'right']],
  ['downLeft/downRight', ['down_left', 'down_right']],
  ['down', ['down']],
];

describe('老麦八方向朝向（old_mai_<dir>.png / old_mai_walk_<dir>.webp）', () => {
  beforeAll(() => {
    check();
  }, 120_000);

  it('8 个方向都在，且没有「违规」', () => {
    const report = oldMai();
    for (const direction of ['down', 'up', 'left', 'right', 'down_left', 'down_right', 'up_left', 'up_right']) {
      expect(report.directions[direction], `${direction} 缺数据`).toBeDefined();
    }
    expect(check().violations, check().violations.join('\n')).toEqual([]);
  });

  it.each([['站立', 'facePx'], ['行走', 'walkFacePx']] as const)(
    '%s：白脸量「越转越背」单调（up 最少、down 最多）',
    (_label, key) => {
      const directions = oldMai().directions;
      const value = (direction: string) => directions[direction]![key];
      for (let index = 1; index < LADDER.length; index += 1) {
        const previous = LADDER[index - 1]!;
        const current = LADDER[index]!;
        const previousMax = Math.max(...previous[1].map(value));
        const currentMin = Math.min(...current[1].map(value));
        expect(
          currentMin,
          `${previous[0]} ${previousMax}px → ${current[0]} ${currentMin}px（应 ≥ ${(previousMax * FACE_STEP).toFixed(0)}）`,
        ).toBeGreaterThanOrEqual(previousMax * FACE_STEP);
      }
      // 镜像对的两张图应当几乎一样（同一张图的正反）
      for (const [a, b] of [
        ['left', 'right'],
        ['up_left', 'up_right'],
        ['down_left', 'down_right'],
      ] as const) {
        expect(Math.abs(value(a) - value(b)), `${a}/${b} 不像镜像对`).toBeLessThanOrEqual(
          Math.max(Math.min(value(a), value(b)), 1) * 0.25 + 40,
        );
      }
    },
  );

  it('东北向（up_right）是「背偏右」：白脸偏右，不再是往左上', () => {
    // 邮件 252 的原始症状：up_right 白脸量最小（最背）但偏置为负（朝左）。
    const upRight = oldMai().directions.up_right!;
    expect(upRight.faceDx).toBeGreaterThan(FACE_DX_MIN);
    expect(upRight.walkFaceDx).toBeGreaterThan(FACE_DX_MIN);
    // 而且它必须比「正上」看到更多脸（back 3/4 该露一点脸颊），但不是正面
    const up = oldMai().directions.up!;
    expect(upRight.facePx).toBeGreaterThan(up.facePx);
    expect(upRight.facePx).toBeLessThan(oldMai().directions.left!.facePx);
  });

  it('左右与四个斜向的偏置符号 = 朝向侧', () => {
    const directions = oldMai().directions;
    for (const direction of ['left', 'down_left', 'up_left']) {
      expect(directions[direction]!.faceDx, `${direction} 应偏左`).toBeLessThan(-FACE_DX_MIN);
      expect(directions[direction]!.walkFaceDx, `${direction} 走帧应偏左`).toBeLessThan(-FACE_DX_MIN);
    }
    for (const direction of ['right', 'down_right', 'up_right']) {
      expect(directions[direction]!.faceDx, `${direction} 应偏右`).toBeGreaterThan(FACE_DX_MIN);
      expect(directions[direction]!.walkFaceDx, `${direction} 走帧应偏右`).toBeGreaterThan(FACE_DX_MIN);
    }
  });

  it('left/right 与 up_left/up_right 是水平镜像关系', () => {
    for (const pair of ['left:right', 'up_left:up_right'] as const) {
      const value = oldMai().mirrors[pair];
      expect(value, `缺 ${pair} 的镜像度量`).toBeDefined();
      expect(
        value!.mirror,
        `${pair}：direct ${value!.direct} vs mirror ${value!.mirror}`,
      ).toBeGreaterThan(value!.direct + MIRROR_MARGIN);
    }
  });

  it('把错位素材塞回去时判定必须变红（反向验证）', () => {
    const result = selfTest();
    expect(result.detected, `错位素材没被检出：${result.problems.join(' / ')}`).toBe(true);
    expect(result.problems.length).toBeGreaterThan(0);
    // 至少要把「东北向偏左」这件事抓住
    expect(result.problems.some((item) => item.includes('up_right'))).toBe(true);
  }, 60_000);
});