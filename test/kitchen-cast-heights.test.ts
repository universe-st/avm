import { spawnSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';
import { KITCHEN_CAST, KITCHEN_CAST_DIRS, type KitchenCastDir } from '../src/assets/keys';

/**
 * `KITCHEN_CAST.<slug>.walkHeightByDir` 必须等于行走 sheet 的**实测**身高（2026-12-08 邮件 253）。
 *
 * 为什么要有这条：朝向校准是「换槽位」，`walkHeightByDir` 记的却是「这个槽位里那张图有多高」——
 * 换槽位之后表要是没跟着换，运行时会按错的基准缩放（老肯 `left` 原来记 321，
 * 换进来的是 `right` 那张 371 高的图 → 朝左走会大 15%）。这和「为了凑方向改身高」正相反：
 * 表是**素材的测量结果**，不是调参旋钮。
 *
 * 判定和工具是同一套：跑 `tools/repair-kitchen-walk-assets.py --check --all --json`，
 * 读每个方向的 `bodyHeight`（20 帧里的中位数），和 `walkHeightByDir` 对表。
 * 容差 ±3px：量的是 alpha>128 的内容高度，和当初抄数时的取整差 1–2px 是正常的。
 */

const ROOT = process.cwd();
/** 表 vs 实测的容差（像素）。 */
const HEIGHT_TOLERANCE = 3;

interface DirectionReport {
  readonly bodyHeight: number;
  readonly stillHeight: number | null;
}

interface Report {
  readonly slug: string;
  readonly directions: Record<string, DirectionReport>;
}

interface CheckOutput {
  readonly reports: Report[];
}

const SLUG_TO_CAST: Record<string, keyof typeof KITCHEN_CAST> = {
  old_mai: 'oldMai',
  old_ken: 'oldKen',
  cook: 'cook',
  eunuch: 'eunuch',
  guard: 'guard',
};

let cached: CheckOutput | null = null;
function check(): CheckOutput {
  if (cached) return cached;
  const result = spawnSync('python3', ['tools/repair-kitchen-walk-assets.py', '--check', '--all', '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  if (result.error) {
    throw new Error(`跑不动 python3（pnpm check 的 assets:pass 也依赖它）：${String(result.error)}`);
  }
  const line = (result.stdout ?? '').trim().split('\n').at(-1) ?? '';
  try {
    cached = JSON.parse(line) as CheckOutput;
  } catch {
    throw new Error(`--check --all --json 没吐出 JSON：stdout=${(result.stdout ?? '').slice(0, 400)}`);
  }
  return cached;
}

/** 工具用 snake_case 的方向名，`KITCHEN_CAST_DIRS` 是 camelCase。 */
const SNAKE: Record<KitchenCastDir, string> = {
  down: 'down',
  up: 'up',
  left: 'left',
  right: 'right',
  downLeft: 'down_left',
  downRight: 'down_right',
  upLeft: 'up_left',
  upRight: 'up_right',
};

describe('御膳房行走帧身高表（KITCHEN_CAST.*.walkHeightByDir）', () => {
  beforeAll(() => {
    check();
  }, 180_000);

  it.each(Object.keys(SLUG_TO_CAST))('%s：8 个方向的表 == 实测身高', (slug) => {
    const report = check().reports.find((item) => item.slug === slug);
    expect(report, `--check 没有 ${slug} 的报告`).toBeDefined();
    const cast = KITCHEN_CAST[SLUG_TO_CAST[slug]!];
    for (const dir of KITCHEN_CAST_DIRS) {
      const measured = report!.directions[SNAKE[dir]]?.bodyHeight;
      expect(measured, `${slug}_${SNAKE[dir]} 没有身高数据`).toBeTypeOf('number');
      expect(
        Math.abs(cast.walkHeightByDir[dir] - measured!),
        `${slug} ${dir}: 表 ${cast.walkHeightByDir[dir]} vs 实测 ${measured}（差 > ${HEIGHT_TOLERANCE}px，` +
          '换槽位后忘了同步 keys.ts？）',
      ).toBeLessThanOrEqual(HEIGHT_TOLERANCE);
    }
  });

  it('静态图身高不随校准变动：五个角色八方向都一样高', () => {
    for (const slug of Object.keys(SLUG_TO_CAST)) {
      const cast = KITCHEN_CAST[SLUG_TO_CAST[slug]!];
      const heights = new Set(KITCHEN_CAST_DIRS.map((dir) => cast.heightByDir[dir]));
      expect(heights.size, `${slug} 的 heightByDir 不一致：${[...heights].join('/')}`).toBe(1);
    }
  });
});