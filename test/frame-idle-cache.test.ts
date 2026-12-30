import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: { Textures: { FilterMode: { LINEAR: 0, NEAREST: 1 } } },
}));

const { CiningEchoWindowVisual } = await import('../src/world/cining-puzzles-art');

const read = (path: string): string => readFileSync(path, 'utf8');

describe('逐帧 Graphics 幂等缓存接线', () => {
  it('御膳房伪装屏：位置/危急档未变时不 clear、不重画、不重设文本位置', () => {
    const source = read('src/scenes/ch01-kitchen-scene.ts');
    const body = source.slice(
      source.indexOf('  private syncStealthBadge(): void {'),
      source.indexOf('  /**\n   * 伪装结束：'),
    );
    expect(body).toContain("const key = visible ? `${x.toFixed(1)}|${y.toFixed(1)}|${amber ? 1 : 0}` : 'hidden';");
    expect(body).toContain('if (key !== this.stealthBadgeKey) {');
    expect(body.indexOf('badge.clear()')).toBeGreaterThan(body.indexOf('if (key !== this.stealthBadgeKey) {'));
    expect(body.indexOf('text.setPosition(x, y + 1)')).toBeGreaterThan(body.indexOf('if (key !== this.stealthBadgeKey) {'));
    expect(source).toMatch(/this\.stealthBadgeKey = '';/);
  });

  it('慈宁宫警觉条：走公共 ExploreAlertBar 的隐藏态/签名缓存（不在场景里逐帧 clear）', () => {
    const source = `${read('src/scenes/ch01-cining-scene.ts')}\n${read('src/explore/explore-scene.ts')}`;
    const body = source.slice(
      source.indexOf('  protected syncExposureBar(): void {'),
      source.indexOf('  // ------------------------------------------------------------------ 任务追踪'),
    );
    expect(body).toContain('bar.sync({');
    expect(body).not.toContain('exposureBarKey');
    const shared = read('src/ui/explore-alert-bar.ts');
    expect(shared).toContain("if (this.key !== 'hidden') {");
    expect(shared).toContain('if (!pulseOn && !borderOn && graphics.visible && key === this.key) {');
  });

  it('C4 reduced 下的石狮水流/水槽/双闩只在状态变化时重画，空 Glint 不再逐帧 clear', () => {
    // 通用视觉主体已迁到 explore/features/puzzles（唯一实现）。
    const lion =
      read('src/world/cining-lion-art.ts') + read('src/explore/features/puzzles/lion-visual.ts');
    expect(lion).toContain('if (this.staticStreamDrawn) return;');
    expect(lion).toContain('this.staticStreamDrawn = true;');
    expect(lion).toContain('this.staticStreamDrawn = false;');
    const waterway = read('src/explore/features/puzzles/waterway-visual.ts');
    const waterways = waterway.slice(waterway.indexOf('export class WaterwayVisual'));
    expect(waterways).toContain('if (key === this.staticFlowKey) return;');
    const bridge = read('src/explore/features/puzzles/bridge-seat-visual.ts');
    const bolts = bridge.slice(bridge.indexOf('export class DoubleBoltsVisual'), bridge.indexOf('export class BridgeSeatVisual'));
    expect(bolts).toContain('if (this.glintKey !== key) {');
    expect(bolts).toContain('if (reduced && this.glintKey === key) return;');
    expect(bolts.indexOf('this.glint.clear()')).toBeGreaterThan(bolts.indexOf('if (!bothOpen) {'));
  });

  it('漏窗重映强化闪光在 pulse 之后合成，700ms 内先亮后回落', () => {
    const images: Array<{ alpha: number }> = [];
    const makeImage = () => {
      const image = {
        alpha: 0,
        setDisplaySize() {
          return image;
        },
        setAlpha(value: number) {
          image.alpha = value;
          return image;
        },
        setDepth() {
          return image;
        },
        destroy() {},
      };
      images.push(image);
      return image;
    };
    const scene = { add: { image: makeImage } };
    const visual = new CiningEchoWindowVisual({ scene: scene as never, at: { x: 0, y: 0 }, scale: 100 });
    const glow = images[0]!;
    visual.setAvailable(true);
    visual.flash();
    expect(glow.alpha).toBe(0.95);
    visual.update(16, false);
    expect(glow.alpha).toBeGreaterThan(0.54);
    // 正常动效下用多帧累计 700ms，最终由基础脉冲接管（≤0.54）。
    for (let index = 0; index < 43; index += 1) visual.update(16, false);
    expect(glow.alpha).toBeLessThanOrEqual(0.5400001);
    visual.flash();
    visual.update(16, true);
    expect(glow.alpha).toBeGreaterThan(0.4);
    visual.update(700, true);
    expect(glow.alpha).toBeCloseTo(0.4, 5);
  });
});
