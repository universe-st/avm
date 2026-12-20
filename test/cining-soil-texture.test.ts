import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 慈宁宫花坛土面纹理护栏（2026-12-20 邮件 261）。
 *
 * 用户原话「花坛的泥土太单调了，想办法用生成素材或者别的方法让它更真实一点」。
 * 底图由 `tools/compose-cining-map.py` 纯 Pillow 合成；土面改由 `tools/cining_soil.py`
 * 铺无缝程序土纹（腐殖土干湿色块 / 团粒 / 砂砾 / 卵石 / 碎叶 / 细枝 / 沿边遮蔽湿痕苔点 / 高斯软植被影）。
 * 这里锁定三件事：
 *   1. 合成脚本不再往土面里填平涂色 `P["soil"]`，5c/5d/5g 三处都走纹理；
 *   2. 已生成的 8 块底图里，14 块花坛的内圈实测「不是平涂」（标准差 / 相邻像素梯度 / 颜色数）；
 *   3. 程序纹理可无缝平铺（四边环绕差与内部相邻行列同量级），且自检能反向识别旧平涂。
 */

const ROOT = process.cwd();
const COMPOSE = readFileSync(join(ROOT, 'tools/compose-cining-map.py'), 'utf8');
const SOIL_TOOL = join(ROOT, 'tools/cining_soil.py');

interface SoilBed {
  index: number;
  kind: '5c' | '5d';
  cells: [number, number, number, number];
  size: [number, number];
  std: number;
  hgrad: number;
  vgrad: number;
  unique: number;
  minUnique: number;
  mean: [number, number, number];
}

interface SoilReport {
  ok: boolean;
  beds: SoilBed[];
  seam: {
    wrap_col: number;
    wrap_row: number;
    median_col: number;
    median_row: number;
    max_col: number;
    max_row: number;
    tile_std: number;
  };
  failures: string[];
}

interface SoilSelfTest {
  ok: boolean;
  flatFlagged: boolean;
  texturedPass: boolean;
  flat: { std: number; hgrad: number; vgrad: number; uniq: number };
  textured: { std: number; hgrad: number; vgrad: number; uniq: number };
}

function soilCheck(): SoilReport {
  const out = execFileSync('python3', [SOIL_TOOL, '--check', '--json'], { cwd: ROOT, encoding: 'utf8' });
  return JSON.parse(out.trim().split('\n').at(-1) ?? '{}') as SoilReport;
}

function soilSelfTest(): SoilSelfTest {
  const out = execFileSync('python3', [SOIL_TOOL, '--selftest', '--json'], { cwd: ROOT, encoding: 'utf8' });
  return JSON.parse(out.trim().split('\n').at(-1) ?? '{}') as SoilSelfTest;
}

// 改前（2026-12-20 12:40 快照，实测 14 块花坛内圈）：亮度 std 2.78–6.92、相邻像素梯度 0.08–0.37、颜色数 96–314。
const FLAT_STD_MAX = 6.92;
const FLAT_GRAD_MAX = 0.37;

describe('慈宁宫花坛土面不得退回平涂（2026-12-20 邮件 261）', () => {
  it('合成脚本用 cining_soil 铺 5c/5d 花坛与 5g 树池土面，不再填平涂 P["soil"] / 不透明深绿椭圆', () => {
    expect(existsSync(SOIL_TOOL), 'tools/cining_soil.py 缺失').toBe(true);
    expect(COMPOSE).toMatch(/import cining_soil as SO/);
    expect(COMPOSE).not.toMatch(/fill=rgba\(P\["soil"\]\)/);
    // 旧版植被暗影：在 RGBA 画布上直接填 (36,52,40)/(34,50,38) 的两块椭圆（把土面盖成纯色）
    expect(COMPOSE).not.toMatch(/fill=rgba\(\(36,\s*52,\s*40\),\s*78\)/);
    expect(COMPOSE).not.toMatch(/fill=rgba\(\(34,\s*50,\s*38\),\s*80\)/);
    // 两条摆花路径（5c 花池/树池 + 5d 其余 planter）各一次圆角矩形土面，5g 树池一次椭圆土面
    const bedCalls = COMPOSE.match(/SO\.paint_soil_bed\(/g) ?? [];
    expect(bedCalls.length, '5c/5d 两条土面路径都要铺纹').toBe(2);
    expect(COMPOSE.match(/SO\.paint_soil_ellipse\(/g)?.length ?? 0).toBe(1);
    // 石沿内侧的圆角矩形范围不变（不碰石沿、摆花与碰撞）
    expect(COMPOSE).toMatch(/soil_rect = \(bx0 \+ 8, by0 \+ 9, bx1 - 8, by1 - 8\)/);
    expect(COMPOSE).toMatch(/soil_rect = \(bx0 \+ 7, by0 \+ 7, bx0 \+ bw - 8, by0 \+ bh - 8\)/);
    // 纹理生成是确定性的纯程序绘制，不依赖任何外部/AI 生成文件
    const src = readFileSync(SOIL_TOOL, 'utf8');
    expect(src).toMatch(/np\.random\.default_rng\(seed\)/);
    expect(src).not.toMatch(/import\s+requests|from\s+urllib|http:\/\/|https:\/\//);
  });

  it('14 块花坛（5c 7 块 + 5d 7 块）内圈实测不是单调平涂：标准差 / 相邻像素梯度 / 颜色数全部达标', () => {
    const report = soilCheck();
    expect(report.failures, `土面纹理自检失败：${report.failures.join('；')}`).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.beds.length).toBe(14);
    expect(report.beds.filter((b) => b.kind === '5c').length).toBe(7);
    expect(report.beds.filter((b) => b.kind === '5d').length).toBe(7);
    for (const bed of report.beds) {
      const label = `${bed.kind}@${bed.cells.join(',')}`;
      expect(bed.std, `${label} 亮度标准差仍接近平涂（改前上限 ${FLAT_STD_MAX}）`).toBeGreaterThanOrEqual(9);
      expect(bed.std, `${label} 应明显高于改前平涂上限`).toBeGreaterThan(FLAT_STD_MAX * 1.4);
      expect(Math.max(bed.hgrad, bed.vgrad), `${label} 相邻像素梯度仍接近平涂（改前上限 ${FLAT_GRAD_MAX}）`)
        .toBeGreaterThanOrEqual(1.2);
      expect(Math.max(bed.hgrad, bed.vgrad), `${label} 应明显高于改前平涂上限`).toBeGreaterThan(FLAT_GRAD_MAX * 3);
      expect(bed.unique, `${label} 内圈颜色数过少`).toBeGreaterThanOrEqual(bed.minUnique);
      expect(bed.unique, `${label} 内圈颜色数应明显多于改前`).toBeGreaterThan(350);
    }
    const avgStd = report.beds.reduce((sum, b) => sum + b.std, 0) / report.beds.length;
    const avgGrad = report.beds.reduce((sum, b) => sum + Math.max(b.hgrad, b.vgrad), 0) / report.beds.length;
    expect(avgStd).toBeGreaterThan(12);
    expect(avgGrad).toBeGreaterThan(3.5);
  });

  it('程序纹理可无缝平铺：四边环绕差与内部相邻行 / 列同量级，纹理本身有层次', () => {
    const { seam } = soilCheck();
    expect(seam.tile_std).toBeGreaterThanOrEqual(12);
    expect(seam.wrap_col).toBeLessThanOrEqual(Math.max(seam.median_col * 1.6, seam.median_col + 1.2));
    expect(seam.wrap_row).toBeLessThanOrEqual(Math.max(seam.median_row * 1.6, seam.median_row + 1.2));
    // 接缝处的跳变不应比整张图里最陡的内部相邻列更夸张
    expect(seam.wrap_col).toBeLessThanOrEqual(seam.max_col + 1.0);
    expect(seam.wrap_row).toBeLessThanOrEqual(seam.max_row + 1.0);
  });

  it('自检能反向识别旧式「平涂土色 + 深绿椭圆」，同一尺寸铺纹后通过', () => {
    const res = soilSelfTest();
    expect(res.ok).toBe(true);
    expect(res.flatFlagged, `平涂对照样本未被判负：${JSON.stringify(res.flat)}`).toBe(true);
    expect(res.flat.uniq).toBeLessThanOrEqual(8);
    expect(Math.max(res.flat.hgrad, res.flat.vgrad)).toBeLessThan(1.2);
    expect(res.texturedPass).toBe(true);
    expect(res.textured.std).toBeGreaterThanOrEqual(9);
    expect(res.textured.uniq).toBeGreaterThan(600);
  });
});
