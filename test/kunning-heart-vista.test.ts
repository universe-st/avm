import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  KUNNING_HEART_HEIGHT_TILES,
  KUNNING_HEART_WIDTH_TILES,
  KUNNING_LION_VISUAL_SCALE,
  kunningHeartArcControl,
  kunningHeartBounds,
  kunningHeartOutline,
  kunningHeartSegment,
  kunningHeartTarget,
} from '../src/world/kunning-heart';

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const puzzles = read('src/world/kunning-puzzles.ts');
const scene = read('src/scenes/ch01-kunning-scene.ts');

describe('坤宁宫泉池心形几何与水心渲染（纯逻辑 + 源码接线）', () => {
  it('大心形 7–9 格宽 × 9–11 格高、居中覆盖泉池，轮廓闭合采样无 NaN', () => {
    const bounds = kunningHeartBounds();
    expect(bounds.width).toBeGreaterThanOrEqual(7);
    expect(bounds.width).toBeLessThanOrEqual(9);
    expect(bounds.height).toBeGreaterThanOrEqual(9);
    expect(bounds.height).toBeLessThanOrEqual(11);
    expect(bounds.width).toBeCloseTo(KUNNING_HEART_WIDTH_TILES, 1);
    expect(bounds.height).toBeCloseTo(KUNNING_HEART_HEIGHT_TILES, 1);
    expect(Math.abs(bounds.minX + bounds.maxX)).toBeLessThan(0.01);
    const outline = kunningHeartOutline(80);
    expect(outline.length).toBe(80);
    expect(outline.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
  });

  it('六狮接点：上排两狮双瓣顶缘、中排左右外缘、下排两狮心尖两侧对喷交汇', () => {
    const [ul, ur, ml, mr, ll, lr] = [0, 1, 2, 3, 4, 5].map(kunningHeartTarget);
    expect(ul!.x).toBeLessThan(-1);
    expect(ul!.y).toBeLessThan(-4.5);
    expect(ur!.x).toBeGreaterThan(1);
    expect(ur!.y).toBeLessThan(-4.5);
    expect(ul!.x).toBeCloseTo(-ur!.x, 2);
    expect(ml!.x).toBeLessThan(-2.5);
    expect(mr!.x).toBeGreaterThan(2.5);
    expect(Math.abs(ml!.y - 0.75)).toBeLessThan(0.2);
    expect(Math.abs(ll!.x)).toBeLessThan(0.15);
    expect(Math.abs(lr!.x)).toBeLessThan(0.15);
    expect(ll!.y).toBeGreaterThan(4.8);
    expect(lr!.y).toBeGreaterThan(4.8);
    expect(ll!.x).toBeLessThan(0);
    expect(lr!.x).toBeGreaterThan(0);
    // 单狮轮廓提示段围绕接点、非空
    for (let i = 0; i < 6; i += 1) {
      const seg = kunningHeartSegment(i);
      expect(seg.length).toBeGreaterThanOrEqual(3);
      expect(Number.isFinite(seg[0]!.x)).toBe(true);
    }
  });

  it('水弧控制点向外鼓：上排向上、中排向左右、下排向下', () => {
    const top = kunningHeartArcControl({ x: -3.6, y: -5.3 }, kunningHeartTarget(0));
    expect(top.y).toBeLessThan(-5.3);
    const midL = kunningHeartArcControl({ x: -3.44, y: 0.82 }, kunningHeartTarget(2));
    expect(midL.x).toBeLessThan(-3.44);
    const midR = kunningHeartArcControl({ x: 3.69, y: -0.47 }, kunningHeartTarget(3));
    expect(midR.x).toBeGreaterThan(3.3);
    const low = kunningHeartArcControl({ x: -2.56, y: 4.53 }, kunningHeartTarget(4));
    expect(low.y).toBeGreaterThan(5.0);
  });

  it('石狮放大 ≥1.1 格宽（只缩放容器，不改碰撞/点位/交互半径）', () => {
    expect(KUNNING_LION_VISUAL_SCALE).toBeGreaterThanOrEqual(1.1);
    expect(puzzles).toContain('container.setScale(KUNNING_LION_VISUAL_SCALE)');
    expect(puzzles).toContain('lion.mouthLocal.x * KUNNING_LION_VISUAL_SCALE');
    expect(puzzles).not.toContain('KUNNING_LION_REACH_TILES = 3');
  });

  it('心形水弧粗发光多层：外发光 + 亮芯 + 暖白/暖金 + 柔光底 + 光点，reduced 静态照样画', () => {
    expect(puzzles).toContain('width: 32');
    expect(puzzles).toContain('width: 17');
    expect(puzzles).toContain('width: 8');
    expect(puzzles).toContain('0xff6f9e');
    expect(puzzles).toContain('0xfff4f7');
    expect(puzzles).toContain('0xffe7b0');
    expect(puzzles).toContain('fillGlowPolygon(g, heartWorld');
    expect(puzzles).toContain('drawHeartSparkles(g, cx, cy');
    expect(puzzles).toContain('kunningHeartOutline(84)');
    expect(puzzles).toContain('const heartPulse = reduced ? 1 :');
    expect(puzzles).toContain('const drops = this.ctx.reduced');
    expect(puzzles).toContain('[0.36, 0.7]');
    expect(puzzles).toContain('const drops = reduced ? [0.38, 0.72]');
    // 单狮已对齐暖金 / 全解粉白 / 错误朝向青蓝散碎
    expect(puzzles).toContain('0xffd58a');
    expect(puzzles).toContain('0xffb8cc');
    expect(puzzles).toContain('0x8fe6ff');
    expect(puzzles).toContain('strokeGlowDashed');
    expect(puzzles).toContain('kunningHeartArcControl');
  });

  it('泉池视野：进入 poolCore 环境光升到 8 格并写 visible/explored；4-A/4-B 强制揭雾含内门', () => {
    expect(scene).toContain("zone.id === 'poolCore'");
    expect(scene).toContain('this.poolCoreKeys.push(tileKey(col, row))');
    expect(scene).toContain('this.innerRevealKeys.push(tileKey(col, row))');
    expect(scene).toContain('const inCore = this.inPoolCore(this.player.position)');
    expect(scene).toContain('const ambientRadius = (inCore || this.poolForceReveal ? 8 : 2.5) * this.room.tileSize');
    expect(scene).toContain('if (inCore || this.poolForceReveal) {');
    expect(scene).toContain('for (const key of this.poolCoreKeys) tiles.add(key)');
    expect(scene).toContain('for (const key of this.innerRevealKeys) tiles.add(key)');
    expect(scene).toContain("if (id === 'fountainIntro' || id === 'fountainSolved')");
    expect(scene).toContain('this.poolForceReveal = true');
    expect(scene).toContain("case 'water-heart':");
    expect(scene).toContain('this.visionMemoPoolMode === revealMode');
    expect(scene).toMatch(/vision: \{[\s\S]{0,700}poolCoreVisible:[\s\S]{0,300}innerRevealVisible:/);
    // 不再有未用的 fromCining 字段
    expect(scene).not.toContain('private fromCining');
  });
});
