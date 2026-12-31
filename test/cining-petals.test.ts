import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CINING_PETAL_PALETTE,
  CINING_PETAL_RULES,
  ciningPetalCycle,
  ciningPetalEnvelope,
  ciningPetalPlan,
  ciningPetalPose,
  ciningPetalPoseAt,
} from '../src/world/cining-petals';
import { CINING_MAP_PETAL_SOURCES } from '../src/world/cining-map.gen';

const source = readFileSync(new URL('../src/world/cining-petals.ts', import.meta.url), 'utf8');
const gardenSource = readFileSync(new URL('../src/explore/features/garden/field-garden.ts', import.meta.url), 'utf8');
const gardenWrapperSource = readFileSync(new URL('../src/world/cining-garden.ts', import.meta.url), 'utf8');

describe('慈宁宫落花运动学（2026-12-24 重写：旋转椭圆 + 无闪烁 + 首尾淡出）', () => {
  it('规划确定性：真实源 11 + 15 = 26 片、同 seed 同结果、颜色来自旧调色板', () => {
    const a = ciningPetalPlan(CINING_MAP_PETAL_SOURCES);
    const b = ciningPetalPlan(CINING_MAP_PETAL_SOURCES);
    expect(CINING_MAP_PETAL_SOURCES.map((s) => s.kind)).toEqual(['bloom', 'path']);
    expect(a).toEqual(b);
    expect(a).toHaveLength(CINING_PETAL_RULES.bloom.count + CINING_PETAL_RULES.path.count);
    expect(a).toHaveLength(26);
    expect(a.filter((p) => p.source === 0)).toHaveLength(11);
    expect(a.filter((p) => p.source === 1)).toHaveLength(15);
    for (const petal of a) {
      expect(CINING_PETAL_PALETTE).toContain(petal.color);
      expect(petal.size).toBeGreaterThanOrEqual(CINING_PETAL_RULES.sizeMin);
      expect(petal.size).toBeLessThanOrEqual(CINING_PETAL_RULES.sizeMax);
      expect(petal.lifetimeMs).toBeGreaterThan(1500);
      expect(petal.lifetimeMs).toBeLessThan(30000);
      expect(petal.tumbleCycles).toBeGreaterThanOrEqual(1);
      expect(petal.tumbleCycles).toBeLessThanOrEqual(3);
    }
    expect(ciningPetalPlan(CINING_MAP_PETAL_SOURCES, 1)).not.toEqual(ciningPetalPlan(CINING_MAP_PETAL_SOURCES, 2));
    expect(source).not.toContain('Math.random');
  });

  it('每片落花都从源区上 70% 出发、落出源区底边之外（不会半途消失）', () => {
    const plan = ciningPetalPlan(CINING_MAP_PETAL_SOURCES);
    for (const petal of plan) {
      const src = CINING_MAP_PETAL_SOURCES[petal.source]!;
      expect(petal.y0).toBeGreaterThanOrEqual(src.y - src.ry - 1e-9);
      expect(petal.y0).toBeLessThanOrEqual(src.y + src.ry * 0.4 + 1e-9);
      const bottom = src.y + src.ry + CINING_PETAL_RULES.overshoot;
      expect(petal.y0 + petal.travel).toBeCloseTo(bottom, 6);
      expect(petal.y0 + petal.travel).toBeGreaterThan(src.y + src.ry);
      expect(petal.x0).toBeGreaterThanOrEqual(src.x - src.rx);
      expect(petal.x0).toBeLessThanOrEqual(src.x + src.rx);
    }
  });

  it('淡入淡出包络：首尾为 0、中段为 1、无周期振荡（旧实现是 0.20↔0.90 的 3.14s 闪烁）', () => {
    expect(ciningPetalEnvelope(0)).toBe(0);
    expect(ciningPetalEnvelope(1)).toBe(0);
    expect(ciningPetalEnvelope(-0.2)).toBe(0);
    expect(ciningPetalEnvelope(1.2)).toBe(0);
    expect(ciningPetalEnvelope(0.5)).toBe(1);
    expect(ciningPetalEnvelope(CINING_PETAL_RULES.fadeIn)).toBeCloseTo(1, 6);
    expect(ciningPetalEnvelope(1 - CINING_PETAL_RULES.fadeOut)).toBeCloseTo(1, 6);
    // 包络在 (0, fadeIn) 单调升、(1-fadeOut, 1) 单调降，中间恒 1：不可能出现闪烁。
    let prev = -1;
    for (let u = 0; u <= 0.08; u += 0.005) {
      const v = ciningPetalEnvelope(u);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
    prev = 2;
    for (let u = 0.8; u <= 1; u += 0.005) {
      const v = ciningPetalEnvelope(u);
      expect(v).toBeLessThanOrEqual(prev);
      prev = v;
    }
    expect(ciningPetalEnvelope(0.3)).toBe(1);
    expect(ciningPetalEnvelope(0.79)).toBe(1);
  });

  it('姿态：alpha 无振荡（只升→平台→降）、位置连续、椭圆宽高/旋转合法', () => {
    const plan = ciningPetalPlan(CINING_MAP_PETAL_SOURCES);
    for (const petal of plan.slice(0, 10)) {
      const step = petal.lifetimeMs / 160;
      let prevAlpha = -1;
      let rising = true;
      let peaks = 0;
      let lastX = 0, lastY = 0, first = true;
      let prevAlphaBefore = 0;
      // 从 u=0 起采样整整一个周期（不在窗口内回卷）：alpha 只能升一次、降一次。
      const start = ((1 - petal.phase) % 1) * petal.lifetimeMs + 0.5;
      for (let i = 0; i < 160; i += 1) {
        const t = start + i * step;
        const pose = ciningPetalPoseAt(petal, t);
        expect(Number.isFinite(pose.x)).toBe(true);
        expect(Number.isFinite(pose.y)).toBe(true);
        expect(Number.isFinite(pose.rotation)).toBe(true);
        expect(pose.alpha).toBeGreaterThanOrEqual(0);
        expect(pose.alpha).toBeLessThanOrEqual(0.88 + 1e-9);
        expect(pose.height).toBe(petal.size);
        expect(pose.width).toBeGreaterThanOrEqual(petal.size * CINING_PETAL_RULES.aspect * 0.28 - 1e-9);
        expect(pose.width).toBeLessThanOrEqual(petal.size * CINING_PETAL_RULES.aspect + 1e-9);
        if (prevAlpha >= 0) {
          const delta = pose.alpha - prevAlpha;
          if (rising && delta < -1e-9) { rising = false; peaks += 1; }
          if (!rising && delta > 1e-9) { peaks += 1; }
        }
        prevAlpha = pose.alpha;
        if (!first && pose.alpha > 0.01 && prevAlphaBefore > 0.01) {
          // 连续：相邻 1/160 生命周期位移不超过 12px，不跳变（循环接缝处 alpha=0，不可见时才回卷）。
          expect(Math.abs(pose.x - lastX)).toBeLessThan(12);
          expect(Math.abs(pose.y - lastY)).toBeLessThan(12);
        }
        prevAlphaBefore = pose.alpha;
        first = false;
        lastX = pose.x; lastY = pose.y;
      }
      expect(peaks).toBeLessThanOrEqual(1);
    }
  });

  it('循环接缝：u→0 与 u→1 处 alpha→0（回卷发生在不可见时），淡入后位置从源区顶部平滑接上', () => {
    const petal = ciningPetalPlan(CINING_MAP_PETAL_SOURCES)[0]!;
    const seam = ((1 - petal.phase) % 1) * petal.lifetimeMs; // u 从 0 开始的时刻
    const before = ciningPetalPoseAt(petal, seam - 1);
    const at = ciningPetalPoseAt(petal, seam);
    const after = ciningPetalPoseAt(petal, seam + 1);
    expect(at.alpha).toBeLessThan(0.02);
    expect(before.alpha).toBeLessThan(0.03);
    expect(after.alpha).toBeLessThan(0.03);
    // 回卷前在生命周期末端（源区底部之外），回卷后回到出生点 y0；
    expect(before.y).toBeCloseTo(petal.y0 + petal.travel, -1);
    expect(at.y).toBeCloseTo(petal.y0, 6);
    expect(after.y - at.y).toBeLessThan(0.5);
    // 生命周期最后 1ms 也在淡出区间（alpha 很小）。
    const end = ciningPetalPoseAt(petal, seam + petal.lifetimeMs - 1);
    expect(end.alpha).toBeLessThan(0.02);
    // 接缝后 5% 生命周期处已明显可见（淡入够快，但连续）。
    const risen = ciningPetalPoseAt(petal, seam + petal.lifetimeMs * 0.05);
    expect(risen.alpha).toBeGreaterThan(0.4);
  });

  it('写入复用 scratch（热循环零分配）且 NaN 时间安全', () => {
    const petal = ciningPetalPlan(CINING_MAP_PETAL_SOURCES)[0]!;
    const out = { x: 0, y: 0, rotation: 0, width: 0, height: 0, alpha: 0 };
    expect(ciningPetalPose(petal, 1234, out)).toBe(out);
    expect(out.height).toBe(petal.size);
    expect(ciningPetalCycle(petal, Number.NaN)).toBeGreaterThanOrEqual(0);
    expect(ciningPetalCycle(petal, -5000)).toBeGreaterThanOrEqual(0);
    expect(ciningPetalCycle(petal, -5000)).toBeLessThan(1);
  });

  it('接线：garden 用纯函数 + rotateCanvas/fillEllipse，不再画轴对齐方块、不再 alpha 周期振荡', () => {
    expect(gardenSource).toContain("from '../../../world/cining-petals'");
    expect(gardenWrapperSource).toContain('CINING_MAP_PETAL_SOURCES');
    expect(gardenSource).toContain('this.petals = ciningPetalPlan(def.sources, def.seed);');
    expect(gardenSource).toContain('ciningPetalPose(petal, this.time, this.petalPose)');
    expect(gardenSource).toContain('g.rotateCanvas(pose.rotation)');
    // 2027-01-01 性能优化：小花瓣椭圆细分数从 Phaser 默认 32 降为 12（指令/三角化减半）
    expect(gardenSource).toContain('g.fillEllipse(0, 0, pose.width, pose.height, 12)');
    expect(gardenSource).not.toContain('0.55 + 0.35 * Math.sin');
    expect(gardenSource).not.toContain('const span = 260;');
    // 减弱动效：仍不建运行期落花（只留底图烘焙的落瓣）。
    expect(gardenSource).toContain('if (this.ctx.reduced) return; // 减弱动效：地面烘焙的落瓣已经足够作线索');
  });
});
