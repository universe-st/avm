import { spawnSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * 八方向素材的「朝向正确性」护栏（2026-12-08 邮件 uid=252 / 253）。
 *
 * 用户原话（252）：「你这里明显人物的姿态是往左上走而不是右上走的。」
 * —— 指的是东北向（`old_mai_walk_up_right`）：白脸量最小（最背）却偏在左边（朝左），
 *    两个判据互相矛盾，所以那张图其实是「往左上走」。
 *
 * uid=253 把这套护栏从「只查老麦」扩到**御膳房全部五个角色**（老麦/老肯/御厨/太监/禁军）。
 * 判定和工具是**同一套**：测试跑 `tools/calibrate-kitchen-dirs.py --check --json`，
 * 断言 (a) 静图「越转越背」的档位单调（up 最少 → down 最多）、
 *      (b) 脸偏置的符号 = 朝向侧（掩码按角色声明，测试从 `dxSpec` 读，不在 TS 里抄第二份）、
 *      (c) 三对方向是**逐像素镜像**、(d) 没有两个方向是同一张图。
 * 行走侧只查 (b)(c)：行走 sheet 是另一次生成，摆臂/长袖会盖住前斜向的脸
 * （实测老肯 walk 的 side 4028 > down_diag 3389），在行走帧上量档位量的是姿势不是朝向。
 *
 * 为什么走 Python：仓库里没有 JS 的 WebP 解码器（`test/kitchen-walk-assets.test.ts` 同理）。
 * 阈值写在这里 —— 改标准必须同时改 `tools/calibrate-kitchen-dirs.py` 与
 * `docs/ASSET-PIPELINE.md`「方向校准」。
 */

const ROOT = process.cwd();

/** 相邻档位脸面积的下限倍数（1 = 只要不倒退；最浅的一档是御厨 down_diag→down 1.02）。 */
const LADDER_STEP = 1.0;
/** 「偏在朝向那一侧」的下限（按头宽归一化）。 */
const FACE_DX_MIN = 0.02;
/** 镜像对的相关性下限：校准后是逐像素镜像 ≈1.0，错位素材实测 0.65–0.97。 */
const MIRROR_MIN = 0.98;

const SLUGS = ['old_mai', 'old_ken', 'cook', 'guard', 'eunuch'] as const;

const DIRECTIONS = ['down', 'up', 'left', 'right', 'down_left', 'down_right', 'up_left', 'up_right'] as const;

/** 工具吐出来的档位名与「越转越背」的顺序（back 最少脸 → down 最多脸）。 */
const RUNG_ORDER = ['back', 'side', 'down_diag', 'down'] as const;

const MIRROR_PAIRS = [
  ['left', 'right'],
  ['up_left', 'up_right'],
  ['down_left', 'down_right'],
] as const;

interface DirectionEntry {
  readonly facePx: number;
  readonly faceDx: number;
  readonly walkFacePx: number;
  readonly walkFaceDx: number;
  readonly frontness: number;
  readonly walkFrontness: number;
  readonly dx: Record<string, number>;
  readonly walkDx: Record<string, number>;
}

interface Report {
  readonly slug: string;
  readonly frameWidth: number;
  readonly mask: string;
  readonly dxSpec: readonly { direction: string; mask: string; sign: number }[];
  readonly directions: Record<string, DirectionEntry>;
  readonly rungs: {
    readonly still: Record<string, number>;
    readonly walk: Record<string, number>;
  };
  readonly mirrors: Record<string, { direct: number; mirror: number }>;
  readonly duplicates: readonly { pair: string; meanDiff: number; changedPx: number }[];
  readonly problems: string[];
}

interface CheckOutput {
  readonly reports: Report[];
  readonly violations: string[];
}

interface SelfTestRegression {
  readonly regression: string;
  readonly description: string;
  readonly problems: string[];
  readonly detected: boolean;
}

interface SelfTestSlugResult {
  readonly slug: string;
  readonly regressions: SelfTestRegression[];
  readonly detected: boolean;
}

interface SelfTestOutput {
  readonly selfTest: SelfTestSlugResult[];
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

function reportFor(slug: string): Report {
  const report = check().reports.find((item) => item.slug === slug);
  if (!report) throw new Error(`--check 没有 ${slug} 的报告（只给了 ${check().reports.map((r) => r.slug).join(',')}）`);
  return report;
}

describe('御膳房八方向朝向（old_mai / old_ken / cook / guard / eunuch）', () => {
  beforeAll(() => {
    check();
  }, 180_000);

  it('五个角色 × 8 个方向都在，且工具判定零违规', () => {
    for (const slug of SLUGS) {
      const report = reportFor(slug);
      for (const direction of DIRECTIONS) {
        expect(report.directions[direction], `${slug} 缺 ${direction}`).toBeDefined();
      }
      expect(report.problems, `${slug}: ${report.problems.join('\n')}`).toEqual([]);
    }
    expect(check().violations, check().violations.join('\n')).toEqual([]);
  });

  it.each(SLUGS)('%s：静图脸面积「越转越背」单调（up 最少、down 最多）', (slug) => {
    const rungs = reportFor(slug).rungs.still;
    const order = RUNG_ORDER;
    for (let index = 1; index < order.length; index += 1) {
      const previous = rungs[order[index - 1]!]!;
      const current = rungs[order[index]!]!;
      expect(
        current,
        `${slug}: ${order[index - 1]} ${previous}px → ${order[index]} ${current}px（应 ≥ ${(previous * LADDER_STEP).toFixed(0)}）`,
      ).toBeGreaterThanOrEqual(previous * LADDER_STEP);
    }
    // 正面 vs 背面必须真的分得开（不然「档位单调」只是几个接近的噪声）
    expect(rungs.down!, `${slug}: 正面与背面脸面积几乎一样`).toBeGreaterThan(rungs.back! * 1.2);
    expect(
      rungs.down! - rungs.back!,
      `${slug}: 档位阶梯太窄（${rungs.back} → ${rungs.down}）`,
    ).toBeGreaterThan(0);
    // 每档里两张（或三张）必须同档：镜像对的脸面积应当相等
    const directions = reportFor(slug).directions;
    for (const [a, b] of MIRROR_PAIRS) {
      expect(
        Math.abs(directions[a]!.facePx - directions[b]!.facePx),
        `${slug}: ${a}/${b} 脸面积差太多（${directions[a]!.facePx} vs ${directions[b]!.facePx}）`,
      ).toBeLessThanOrEqual(Math.max(directions[a]!.facePx, 1) * 0.1 + 8);
    }
  });

  it.each(SLUGS)('%s：三对方向是逐像素镜像（站 + 走）', (slug) => {
    const report = reportFor(slug);
    for (const [a, b] of MIRROR_PAIRS) {
      const value = report.mirrors[`${a}:${b}`];
      expect(value, `${slug} 缺 ${a}:${b} 的镜像度量`).toBeDefined();
      expect(value!.mirror, `${slug} ${a}:${b}: direct ${value!.direct} vs mirror ${value!.mirror}`).toBeGreaterThanOrEqual(
        MIRROR_MIN,
      );
      expect(value!.mirror, `${slug} ${a}:${b}: 镜像相关没有高于直接相关`).toBeGreaterThan(value!.direct + 0.02);
    }
    expect(report.duplicates, `${slug}: 有两个方向是同一张图`).toEqual([]);
  });

  it.each(SLUGS)('%s：脸偏置符号 = 朝向侧（站 + 走）', (slug) => {
    const report = reportFor(slug);
    expect(report.dxSpec.length, `${slug} 没有声明要断言的偏置方向`).toBeGreaterThanOrEqual(4);
    for (const spec of report.dxSpec) {
      const entry = report.directions[spec.direction]!;
      for (const [label, table] of [
        ['站', entry.dx],
        ['走', entry.walkDx],
      ] as const) {
        const value = table[spec.mask];
        expect(value, `${slug}_${spec.direction} 缺 ${spec.mask} 的偏置`).toBeDefined();
        expect(
          value! * spec.sign,
          `${slug}_${spec.direction}（${label}，${spec.mask}）偏置 ${value} 符号不对（期望 ${spec.sign}）`,
        ).toBeGreaterThanOrEqual(FACE_DX_MIN);
      }
    }
  });

  it('把错位素材塞回去时判定必须变红（反向验证：四类故障 × 五个角色）', () => {
    const result = selfTest();
    expect(result.selfTest.map((item) => item.slug)).toEqual([...SLUGS]);
    expect(result.detected, `有角色没被检出：${JSON.stringify(result.selfTest)}`).toBe(true);

    const bySlug = new Map(result.selfTest.map((item) => [item.slug, item]));
    for (const slug of SLUGS) {
      const entry = bySlug.get(slug);
      expect(entry, `${slug} 没有反向验证`).toBeDefined();
      expect(entry!.detected, `${slug}: 有故障类型没被检出`).toBe(true);
      // 四类故障每一条都必须红
      expect(entry!.regressions.map((item) => item.regression).sort()).toEqual([
        'front_diagonal_flat',
        'left_is_back',
        'rear_diagonal_duplicate',
        'swap_sides',
      ]);
      for (const regression of entry!.regressions) {
        expect(regression.detected, `${slug}/${regression.regression} 没被检出（${regression.description}）`).toBe(true);
        expect(regression.problems.length, `${slug}/${regression.regression} 没给出原因`).toBeGreaterThan(0);
      }
    }

    // 邮件 253 的两条具体故障要被**点名**抓住：
    // 太监 `left` 目视是背面、老肯/太监的后斜向是同一张图。
    const eunuchBack = bySlug.get('eunuch')!.regressions.find((item) => item.regression === 'left_is_back')!;
    expect(eunuchBack.problems.join(' ')).toMatch(/镜像|同一张/);
    const kenRear = bySlug.get('old_ken')!.regressions.find((item) => item.regression === 'rear_diagonal_duplicate')!;
    expect(kenRear.problems.join(' ')).toMatch(/镜像|同一张/);
  }, 240_000);
});