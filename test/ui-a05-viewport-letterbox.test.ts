import { describe, expect, it } from 'vitest';
// 直接从 vendor 源文件取：`@phaser-mvvm/phaser` 入口会加载 Phaser，而 Phaser 模块顶层要 window。
import { cssInsetsToDesign, insetsInsideCanvas } from '../vendor/phaser-mvvm/packages/phaser/src/safe-area';
import { DESIGN_WIDTH, MIN_DESIGN_HEIGHT, planViewport, type ViewportPlan } from '../src/app/viewport';

/**
 * A05 · 三档目标视口的画布几何（2026-12-14）。
 *
 * Phaser 用 `Scale.FIT + CENTER_BOTH`：显示倍率 = min(cssW / gameW, cssH / gameH)，
 * 多出来的那一边就是黑边。这里不重复实现 Phaser，只按这个公式对拍**设计框的取舍**：
 *
 * - 390×844 手机：设计高按比例算（1558），画布铺满，无侧边黑边；
 * - 788×1288 平板：理想高只有 1177，但固定镜头寝室要 1309（南墙和门不能被切），
 *   所以设计高被抬到 1309，左右各留 ~39.8px。**这是已知并接受的取舍，不是 bug**；
 *   改成 1100 会让寝室底边溢出（见 `test/viewport-content-fit.test.ts`）；
 * - 1200×648 桌面：竖屏游戏横屏居中，左右留 ~421.8px，HUD 仍按 720 宽设计。
 *
 * 运行时 Playwright 取证见 `.evidence/docs/screenshots/ui-20261213/A05/`。
 */

interface Fit {
  readonly scale: number;
  readonly width: number;
  readonly height: number;
  readonly sideBar: number;
}

function fit(plan: ViewportPlan, cssWidth: number, cssHeight: number): Fit {
  const scale = Math.min(cssWidth / plan.gameWidth, cssHeight / plan.gameHeight);
  return {
    scale,
    width: plan.gameWidth * scale,
    height: plan.gameHeight * scale,
    sideBar: (cssWidth - plan.gameWidth * scale) / 2,
  };
}

describe('A05 视口契约：手机铺满 / 平板侧留白 / 桌面横屏居留边', () => {
  it('390×844 手机：设计高按比例 1558，画布铺满、无侧边黑边', () => {
    const plan = planViewport(390, 844, 2.2);
    expect(plan.designWidth).toBe(DESIGN_WIDTH);
    expect(plan.designHeight).toBe(1558);
    const box = fit(plan, 390, 844);
    expect(box.sideBar).toBeLessThan(0.01);
    // 设计高四舍五入到 1558 后与 390:844 差 0.08px，FIT 按宽度定倍率，底部只剩亚像素级余量。
    expect(box.height).toBeGreaterThan(843.5);
    expect(box.height).toBeLessThanOrEqual(844);
  });

  it('788×1288 平板：设计高抬到 1309，左右各留 39–40px（已知取舍）', () => {
    const plan = planViewport(788, 1288, 2);
    expect(plan.designHeight).toBe(MIN_DESIGN_HEIGHT);
    expect(plan.designHeight).toBe(1309);
    const box = fit(plan, 788, 1288);
    // 708.4×1288：整间寝室（含南墙/门）完整，代价是左右 39.8px 留白。
    expect(box.width).toBeGreaterThan(700);
    expect(box.width).toBeLessThan(710);
    expect(box.sideBar).toBeGreaterThan(35);
    expect(box.sideBar).toBeLessThan(45);
    expect(box.height).toBeCloseTo(1288, 6);
  });

  it('1200×648 桌面：竖屏设计中部画布，左右留 ~421.8px', () => {
    const plan = planViewport(1200, 648, 1);
    expect(plan.designHeight).toBe(MIN_DESIGN_HEIGHT);
    const box = fit(plan, 1200, 648);
    expect(box.width).toBeGreaterThan(350);
    expect(box.width).toBeLessThan(365);
    expect(box.sideBar).toBeGreaterThan(415);
    expect(box.sideBar).toBeLessThan(430);
    expect(box.height).toBeCloseTo(648, 6);
  });

  it('平板侧留白只是画布外区域，安全区不会因此重复内缩', () => {
    const plan = planViewport(788, 1288, 2);
    const box = fit(plan, 788, 1288);
    const canvas = { x: box.sideBar, y: 0, width: box.width, height: box.height };
    // 假设平板左右各有 20px 安全区：它们落在画布外的黑边里，不应再推 Compose UI。
    const inside = insetsInsideCanvas(
      { top: 24, right: 20, bottom: 20, left: 20 },
      canvas,
      { width: 788, height: 1288 },
    );
    expect(inside).toEqual({ top: 24, right: 0, bottom: 20, left: 0 });
    // 画布内 1 CSS px = 720 / 708.4 ≈ 1.016 设计 px；顶部 24 CSS → 24.4 设计。
    expect(cssInsetsToDesign(inside, 720 / box.width).top).toBeCloseTo(24.39, 2);
  });
});
