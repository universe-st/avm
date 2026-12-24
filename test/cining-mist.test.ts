import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: { Textures: { FilterMode: { LINEAR: 1 } } },
}));
import { CINING_MIST, ciningMistBlobs, ciningMistContrast } from '../src/world/cining-mist';
import { CINING_FOG } from '../src/world/cining-fog';
import { LAYERS } from '../src/render/layers';

const fogSource = readFileSync(new URL('../src/world/cining-fog.ts', import.meta.url), 'utf8');
const mistSource = readFileSync(new URL('../src/world/cining-mist.ts', import.meta.url), 'utf8');

describe('慈宁宫流动薄雾层（2026-12-24）', () => {
  it('两层薄雾深度：近层 fog+1、远层 fog+1.6，均高于白雾、低于角色', () => {
    expect(CINING_MIST.nearDepthOffset).toBe(1);
    expect(CINING_MIST.farDepthOffset).toBeGreaterThan(CINING_MIST.nearDepthOffset);
    expect(LAYERS.fog + CINING_MIST.nearDepthOffset).toBe(LAYERS.fog + 1);
    expect(LAYERS.fog + CINING_MIST.farDepthOffset).toBeGreaterThan(LAYERS.fog);
    expect(LAYERS.fog + CINING_MIST.farDepthOffset).toBeLessThan(LAYERS.characters);
  });

  it('不再使用不可见的 0.055：近层/远层常态 alpha 足以在 #e9e5db 上读出云影，减弱动效更淡', () => {
    expect(CINING_FOG.mistAlpha).toBe(CINING_MIST.nearAlpha);
    expect(CINING_FOG.mistReducedAlpha).toBe(CINING_MIST.nearReducedAlpha);
    // 旧值 0.055 在雾面上亮度差 < 1/255（不可见）。
    expect(ciningMistContrast(true, 0.55, 0.055)).toBeGreaterThan(-3);
    // 新值：暗影团在雾面上峰值压暗 ≥ 5/255，肉眼可辨。
    expect(ciningMistContrast(true, 0.48, CINING_MIST.nearAlpha)).toBeLessThanOrEqual(-5);
    // 亮雾团在雾面上只轻微提亮（不会把 #e9e5db 顶成纯白过曝）。
    const light = ciningMistContrast(false, 0.5, CINING_MIST.nearAlpha);
    expect(light).toBeGreaterThan(1);
    expect(light).toBeLessThan(8);
    // 减弱动效下两层都更淡，但薄雾仍存在（alpha > 0）。
    expect(CINING_MIST.nearReducedAlpha).toBeLessThan(CINING_MIST.nearAlpha);
    expect(CINING_MIST.farReducedAlpha).toBeLessThan(CINING_MIST.farAlpha);
    expect(CINING_MIST.nearReducedAlpha).toBeGreaterThan(0.1);
    expect(CINING_MIST.farReducedAlpha).toBeGreaterThan(0.05);
  });

  it('云纹布局确定性：同 seed 同结果、冷暖两类团块都有、半径/位置有界', () => {
    const a = ciningMistBlobs();
    const b = ciningMistBlobs();
    expect(a).toEqual(b);
    expect(a).toHaveLength(CINING_MIST.blobCount);
    expect(CINING_MIST.blobCount).toBeGreaterThanOrEqual(30);
    const dark = a.filter((blob) => blob.dark);
    const light = a.filter((blob) => !blob.dark);
    expect(dark.length).toBeGreaterThanOrEqual(14);
    expect(light.length).toBeGreaterThanOrEqual(8);
    for (const blob of a) {
      expect(blob.x).toBeGreaterThanOrEqual(0);
      expect(blob.x).toBeLessThan(CINING_MIST.size);
      expect(blob.y).toBeGreaterThanOrEqual(0);
      expect(blob.y).toBeLessThan(CINING_MIST.size);
      expect(blob.radius).toBeGreaterThanOrEqual(44);
      expect(blob.radius).toBeLessThanOrEqual(120);
      expect(blob.alpha).toBeGreaterThan(0.25);
      expect(blob.alpha).toBeLessThanOrEqual(0.52);
    }
    expect(ciningMistBlobs(10, 1)).not.toEqual(ciningMistBlobs(10, 2));
    expect(ciningMistBlobs(0)).toHaveLength(0);
    expect(mistSource).not.toContain('Math.random');
  });

  it('无缝平铺：每个团块三次环绕绘制（±size），且漂移位移 = 整张贴图边长（tilePositionX/Y 都等于 size）', () => {
    const createMist = fogSource.slice(fogSource.indexOf('private createMist('), fogSource.indexOf('private paintVision('));
    expect(createMist).toContain('for (const dx of [-size, 0, size])');
    expect(createMist).toContain('for (const dy of [-size, 0, size])');
    expect(createMist).toContain('for (const blob of ciningMistBlobs())');
    expect(createMist).toMatch(/tilePositionX:\s*size,\s*\n\s*tilePositionY:\s*size,/);
    expect(createMist).toMatch(/tilePositionX:\s*CINING_MIST\.farOffsetX - size,\s*\n\s*tilePositionY:\s*CINING_MIST\.farOffsetY \+ size,/);
    // 两层 TileSprite：近层 fog+1、远层 fog+1.6；远层放大 1.6×。
    expect(createMist).toContain('.setDepth(LAYERS.fog + CINING_MIST.nearDepthOffset)');
    expect(createMist).toContain('.setDepth(LAYERS.fog + CINING_MIST.farDepthOffset)');
    expect(createMist).toContain('.setTileScale(CINING_MIST.farScale, CINING_MIST.farScale)');
    // 减弱动效：不建 tween（if (!this.reduced) 包住两段 tweens.add）。
    const tweenBlock = createMist.slice(createMist.indexOf('if (!this.reduced) {'));
    expect(tweenBlock.match(/this\.scene\.tweens\.add\(/g)?.length).toBe(2);
    const beforeTween = createMist.slice(0, createMist.indexOf('if (!this.reduced) {'));
    expect(beforeTween).not.toContain('tweens.add');
  });

  it('生命周期：destroyLayers 收掉两层薄雾与两条 tween（场景复用不泄漏）', () => {
    const destroy = fogSource.slice(fogSource.indexOf('private destroyLayers('), fogSource.indexOf('private createLayers('));
    expect(destroy).toContain('this.mistTween?.remove()');
    expect(destroy).toContain('this.mistFarTween?.remove()');
    expect(destroy).toContain('this.mist?.destroy()');
    expect(destroy).toContain('this.mistFar?.destroy()');
    expect(fogSource).not.toContain('Math.random');
  });
});
