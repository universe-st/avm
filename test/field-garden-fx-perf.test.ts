import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const code = readFileSync('src/explore/features/garden/field-garden.ts', 'utf8');

describe('FieldGarden 水纹/落瓣性能护栏（2027-01-01）', () => {
  it('水纹/落瓣按相机视野裁剪，无相机（测试假场景）回退不裁剪', () => {
    expect(code).toContain('private viewCullRect(): { x0: number; y0: number; x1: number; y1: number } | null {');
    expect(code).toContain('private rectInView(');
    expect(code).toContain('if (!cull) return true;');
    expect(code).toContain('const cull = this.viewCullRect();');
    // streak 水纹、椭圆涟漪、漂移落瓣、环境落瓣四处都有裁剪判断
    expect(code.match(/rectInView\(cull/g)?.length ?? 0).toBeGreaterThanOrEqual(5);
    // 水池整块在视野外时在扫描 explored 之前就跳过
    const water = code.slice(code.indexOf('private drawWater(): void {'), code.indexOf('private buildPetals(): void {'));
    const rectSkip = water.indexOf('if (!this.rectInView(cull, x0, y0, w, h)) continue;');
    const exploredScan = water.indexOf('let anyExplored = false;');
    expect(rectSkip).toBeGreaterThanOrEqual(0);
    expect(exploredScan).toBeGreaterThan(rectSkip);
  });

  it('小椭圆降低细分数（默认 32 点 → 16/12/10），显著减少指令与三角化', () => {
    expect(code).toContain('g.strokeEllipse(rp.x + s * 6, rp.y, rp.rx * (1 + s * 0.25), rp.ry, 16);');
    expect(code).toContain('g.fillEllipse(0, 0, pose.width, pose.height, 12);');
    expect(code).toContain('g.fillEllipse(x, y, p.size * 2, p.size * 1.4, 10);');
  });
});
