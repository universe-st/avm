import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * 金吾卫走帧比例护栏（2026-12-19「右走变瘦」）。
 *
 * 用户截图里的金吾卫是背刺善变后的玩家替身（`CiningDisguiseBody`），与慈宁宫 4 个金吾卫敌人、
 * 战斗静态共用 `KITCHEN_CAST.guard`。旧 `normalize-walk-sheet.py` 把行走帧 bbox 宽中位数硬拉成
 * 静态 bbox 宽，侧向迈步的腿/甩臂/红缨撑宽 bbox → 刚性头肩带被压瘦（right 67 vs 86、×0.779），
 * 而 bbox 116.5×371≈静态 117×371，只查总宽高与身高的旧护栏全绿。
 *
 * 本文件只负责 guard 专项（不重复跑全角色 repair 检查与朝向校准）：
 * - `tools/rebuild-guard-walk.py --check/--self-test`（只读入库素材，CI 不读本机视频）；
 * - 四张重建方向（left/right/down_left/down_right）头肩带/躯干/逐帧/脚底/留白/镜像；
 * - 同身份复用接线（善变替身 / 金吾卫敌人 / 战斗 / 御膳房）源码级断言。
 * 全角色 `--check --all`（五角色宽比/躯干/逐帧/脚底）在 `test/kitchen-walk-assets.test.ts`；
 * 朝向校准在 `test/kitchen-dir-facing.test.ts`；身高表在 `test/kitchen-cast-heights.test.ts`。
 */

const ROOT = process.cwd();

interface GuardDirection {
  readonly width: number;
  readonly height: number;
  readonly stillBodyWidth: number;
  readonly walkBodyWidth: number;
  readonly walkHeight: number;
  readonly widthRatio: number;
  readonly torsoRatio: number;
  readonly frameWidthRatioMin: number;
  readonly frameWidthRatioMax: number;
  readonly frameWidthOutOfBand: number[];
  readonly footBottomMin: number;
  readonly footBottomMax: number;
  readonly footOutOfBand: number[];
  readonly minMargin: number;
  readonly marginOutOfBand: number[];
  readonly violations: string[];
}

interface GuardCheck {
  readonly ok: boolean;
  readonly frameWidth: number;
  readonly frameCount: number;
  readonly sheetWidth: number;
  readonly directions: Record<string, GuardDirection>;
  readonly mirrors: { readonly pair: string; readonly meanAbsAlphaDiff: number }[];
  readonly violations: string[];
}

interface GuardSelfTest {
  readonly detected: boolean;
  readonly cleanWidthRatio: number;
  readonly thinWidthRatio: number;
  readonly fatWidthRatio: number;
  readonly oneFrameWidthRatio: number;
  readonly oneFrameOutOfBand: number[];
  readonly shiftFootOutOfBand: number[];
  readonly brokenMirrorDiff: number;
  readonly legacyBboxFactor: number;
  readonly legacyBboxWidthRatio: number;
  readonly detectedThin: boolean;
  readonly detectedFat: boolean;
  readonly detectedFrameOutlier: boolean;
  readonly detectedFootShift: boolean;
  readonly detectedBrokenMirror: boolean;
  readonly detectedLegacyBboxPath: boolean;
  readonly detectedUnmeasurableBand: boolean;
  readonly detectedMissingFrame: boolean;
  readonly unmeasurableBandFrames: number[];
  readonly unmeasurableFrameOutOfBand: number[];
  readonly missingFrameFrames: number[];
  readonly missingFrameOutOfBand: number[];
}

function runTool(args: string[]): { status: number | null; stdout: string } {
  const result = spawnSync('python3', ['tools/rebuild-guard-walk.py', ...args], { cwd: ROOT, encoding: 'utf8', timeout: 120_000 });
  if (result.error) throw new Error(`跑不动 python3：${String(result.error)}`);
  return { status: result.status, stdout: result.stdout ?? '' };
}

function parseLastJson<T>(stdout: string, label: string): T {
  const line = stdout.trim().split('\n').at(-1) ?? '';
  try {
    return JSON.parse(line) as T;
  } catch {
    throw new Error(`${label} 没吐出 JSON：stdout=${stdout.slice(0, 400)}`);
  }
}

const REBUILT = ['left', 'right', 'down_left', 'down_right'] as const;
const OTHER = ['down', 'up', 'up_left', 'up_right'] as const;

let guardCheck: GuardCheck;
let guardSelf: GuardSelfTest;

beforeAll(() => {
  guardCheck = parseLastJson<GuardCheck>(runTool(['--check', '--json']).stdout, '--check');
  guardSelf = parseLastJson<GuardSelfTest>(runTool(['--self-test', '--json']).stdout, '--self-test');
}, 180_000);

describe('金吾卫走帧比例（2026-12-19 右走变瘦修复）', () => {
  it('--check 只读入库素材（不读本机视频）：ok、零违规、8 方向齐全、3840×400', () => {
    expect(guardCheck.ok, guardCheck.violations.join('\n')).toBe(true);
    expect(guardCheck.violations).toEqual([]);
    expect(Object.keys(guardCheck.directions).sort()).toEqual([...REBUILT, ...OTHER].sort());
    expect(guardCheck.frameWidth).toBe(192);
    expect(guardCheck.frameCount).toBe(20);
    expect(guardCheck.sheetWidth).toBe(3840);
    expect(guardCheck.sheetWidth).toBeLessThan(4096);
  });

  it('四张重建方向：头肩带≈静态（ratio≈1）、躯干≥0.88、逐帧无越界、脚底 394、留白≥1', () => {
    for (const dir of REBUILT) {
      const d = guardCheck.directions[dir]!;
      expect(d.width).toBe(3840);
      expect(d.height).toBe(400);
      expect(d.walkHeight, `${dir} 行走身高应≈静态 371`).toBe(371);
      expect(d.widthRatio, `${dir} widthRatio`).toBeGreaterThanOrEqual(0.97);
      expect(d.widthRatio, `${dir} widthRatio`).toBeLessThanOrEqual(1.01);
      expect(Math.abs(d.walkBodyWidth - d.stillBodyWidth), `${dir} 头肩带 vs 静态`).toBeLessThanOrEqual(1.5);
      // 躯干（含腰腹段最大行宽）走/站比：right/left 实测 0.905、down_right/down_left 1.097；
      // 低于 0.88 视为腹部/躯干仍偏瘦（初审独立抽检 right/left 腰段 0.88 的下限）。
      expect(d.torsoRatio, `${dir} 躯干走/站比`).toBeGreaterThanOrEqual(0.88);
      expect(d.torsoRatio, `${dir} 躯干走/站比`).toBeLessThanOrEqual(1.15);
      expect(d.frameWidthOutOfBand, `${dir} 逐帧体宽越界`).toEqual([]);
      expect(d.frameWidthRatioMin).toBeGreaterThanOrEqual(0.95);
      expect(d.frameWidthRatioMax).toBeLessThanOrEqual(1.05);
      expect(d.footOutOfBand, `${dir} 脚底越界`).toEqual([]);
      expect(d.footBottomMin).toBe(394);
      expect(d.footBottomMax).toBe(394);
      expect(d.marginOutOfBand, `${dir} 留白越界`).toEqual([]);
      expect(d.minMargin, `${dir} 最小留白`).toBeGreaterThanOrEqual(1);
    }
  });

  it('其余四向（down/up/up_left/up_right）未被误伤', () => {
    for (const dir of OTHER) {
      const d = guardCheck.directions[dir]!;
      expect(d.widthRatio, `${dir} widthRatio`).toBeGreaterThanOrEqual(0.88);
      expect(d.widthRatio, `${dir} widthRatio`).toBeLessThanOrEqual(1.25);
      expect(d.torsoRatio, `${dir} torsoRatio`).toBeGreaterThanOrEqual(0.88);
      expect(d.torsoRatio, `${dir} torsoRatio`).toBeLessThanOrEqual(1.15);
      expect(d.frameWidthOutOfBand).toEqual([]);
      expect(d.footOutOfBand).toEqual([]);
      expect(d.minMargin).toBeGreaterThanOrEqual(1);
      expect(d.violations).toEqual([]);
    }
  });

  it('三对方向逐帧镜像（left=right、up_left=up_right、down_left=down_right）', () => {
    const byPair = new Map(guardCheck.mirrors.map((m) => [m.pair, m]));
    for (const pair of ['left:right', 'up_left:up_right', 'down_left:down_right']) {
      expect(byPair.get(pair)?.meanAbsAlphaDiff, `${pair} 镜像 alpha 平均差`).toBeLessThanOrEqual(1.0);
    }
  });

  it('自检负例：压瘦/拉胖/只坏第 7 帧/第 3 帧脚底移位/镜像坏/旧 bbox 宽归一化路径 全部变红', () => {
    expect(guardSelf.detected).toBe(true);
    expect(guardSelf.detectedThin, `thin=${guardSelf.thinWidthRatio}`).toBe(true);
    expect(guardSelf.detectedFat, `fat=${guardSelf.fatWidthRatio}`).toBe(true);
    expect(guardSelf.detectedFrameOutlier, `one=${guardSelf.oneFrameOutOfBand?.join(',')}`).toBe(true);
    expect(guardSelf.detectedFootShift).toBe(true);
    expect(guardSelf.detectedBrokenMirror).toBe(true);
    expect(guardSelf.cleanWidthRatio).toBeGreaterThanOrEqual(0.97);
    expect(guardSelf.cleanWidthRatio).toBeLessThanOrEqual(1.01);
    expect(guardSelf.thinWidthRatio).toBeLessThan(0.88);
    expect(guardSelf.fatWidthRatio).toBeGreaterThan(1.25);
    expect(guardSelf.oneFrameWidthRatio).toBeGreaterThanOrEqual(0.97);
    expect(guardSelf.oneFrameOutOfBand).toContain(7);
    expect(guardSelf.shiftFootOutOfBand).toContain(3);
    expect(guardSelf.brokenMirrorDiff).toBeGreaterThan(10);
    // 旧生成端错误基准：对已修好的 right 再套「静态 bbox 宽 / 行走 bbox 宽中位数」→ 会写出瘦帧，必须被同一套检查拒绝
    expect(guardSelf.legacyBboxFactor).toBeLessThan(1);
    expect(guardSelf.legacyBboxWidthRatio).toBeLessThan(0.88);
    expect(guardSelf.detectedLegacyBboxPath).toBe(true);
    // 刚性带/躯干量不到的帧：第 7 帧头部挖空 → 不能被过滤后静默跳过，按原帧号 7 判异常
    expect(guardSelf.detectedUnmeasurableBand).toBe(true);
    expect(guardSelf.unmeasurableBandFrames).toContain(7);
    expect(guardSelf.unmeasurableFrameOutOfBand).toContain(7);
    // 整帧缺失：第 5 帧全透明 → missingFrames=[5] 且逐帧异常列表含 5
    expect(guardSelf.detectedMissingFrame).toBe(true);
    expect(guardSelf.missingFrameFrames).toContain(5);
    expect(guardSelf.missingFrameOutOfBand).toContain(5);
  });
});

describe('同身份复用接线（guard 只此一份贴图）', () => {
  it('善变替身 / 金吾卫敌人 / 御膳房 guard 都取 KITCHEN_CAST.guard 且走等比 castScale，无 scaleX 补偿', () => {
    const disguise = readFileSync('src/actors/cining-disguise.ts', 'utf8');
    expect(disguise).toContain('KITCHEN_CAST.guard');
    expect(disguise).toContain('castScale(this.cast, dir)');
    expect(disguise).toContain('castScale(this.cast, dir, true)');
    expect(disguise).not.toMatch(/\.scaleX\b/);

    const enemy = readFileSync('src/actors/cining-enemy.ts', 'utf8');
    expect(enemy).toContain('KITCHEN_CAST.guard');
    expect(enemy).toContain('castScale(this.cast, dir, true)');
    expect(enemy).not.toMatch(/\.scaleX\b/);

    const kitchen = readFileSync('src/actors/kitchen-enemy.ts', 'utf8');
    expect(kitchen).toContain("if (def.kind === 'guard') return KITCHEN_CAST.guard;");
    expect(kitchen).toContain('castScale(this.cast, dir, true)');
    expect(kitchen).not.toMatch(/\.scaleX\b/);

    const battle = readFileSync('src/scenes/battle-ch01-scene.ts', 'utf8');
    expect(battle).toMatch(/enemy\.art === 'guard'[\s\S]{0,80}KITCHEN_CAST\.guard/);
    expect(battle).toContain('castScale(cast, castDir(cast, value))');
  });
});