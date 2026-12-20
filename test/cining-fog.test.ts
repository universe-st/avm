import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

// 白雾模块在真实运行时依赖 Phaser（CanvasTexture / TileSprite），但本测试只吃纯函数与源码护栏；
// node 环境没有 window，这里把 phaser 的默认导出换成空壳，避免模块求值时初始化浏览器 API。
vi.mock('phaser', () => ({
  default: { Textures: { FilterMode: { LINEAR: 1 } } },
}));

import {
  CINING_FOG,
  ciningFogAlpha,
  ciningFogNeedsCarve,
  ciningFogState,
  ciningMapCellVisible,
} from '../src/world/cining-fog';

const source = readFileSync(new URL('../src/world/cining-fog.ts', import.meta.url), 'utf8');
const revealSource = readFileSync(new URL('../src/world/cining-garden-reveal.ts', import.meta.url), 'utf8');
const lionSource = readFileSync(new URL('../src/world/cining-lion-art.ts', import.meta.url), 'utf8');
const gardenSource = readFileSync(new URL('../src/world/cining-garden.ts', import.meta.url), 'utf8');
/** 去掉块注释与行注释后的代码（注释里会提到几何函数名，护栏只看真实调用）。 */
const stripComments = (text: string): string => text
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');
const code = stripComments(source);
const revealCode = stripComments(revealSource);
const lionCode = stripComments(lionSource);
const gardenCode = stripComments(gardenSource);

describe('慈宁宫白雾三态（未知完全遮盖 / 已探索浅雾 / 当前清楚）', () => {
  it('visible 优先于 explored：当前视野内永远清楚', () => {
    expect(ciningFogState(true, true)).toBe('visible');
    expect(ciningFogState(false, true)).toBe('visible');
    expect(ciningFogState(true, false)).toBe('explored');
    expect(ciningFogState(false, false)).toBe('unknown');
  });

  it('邮件 269：白雾不透明度未知 1、已探索 0.13（旧 0.26 减半）、当前 0', () => {
    expect(ciningFogAlpha('unknown')).toBe(1);
    expect(ciningFogAlpha('explored')).toBe(0.13);
    expect(ciningFogAlpha('visible')).toBe(0);
    expect(CINING_FOG.exploredAlpha * 2).toBeCloseTo(0.26, 12);
  });

  it('画布使用同一档浅雾，未知区仍由乳白雾完全遮盖', () => {
    expect(CINING_FOG.exploredAlpha).toBe(ciningFogAlpha('explored'));
    expect(CINING_FOG.unknownAlpha).toBe(1);
    expect(CINING_FOG.color.toLowerCase()).toBe('#e9e5db');
  });

  it('地图面板只透探索过的格（未探索格不画地形）', () => {
    const explored = new Set(['3,4']);
    expect(ciningMapCellVisible(explored, 3, 4)).toBe(true);
    expect(ciningMapCellVisible(explored, 4, 3)).toBe(false);
  });
});

describe('白雾重画节流（性能）', () => {
  it('首次必画，站着不动不画，移动/转向才画', () => {
    expect(ciningFogNeedsCarve(null, { x: 0, y: 0, heading: 0 })).toBe(true);
    const last = { x: 100, y: 100, heading: 0.5 };
    expect(ciningFogNeedsCarve(last, { x: 101, y: 101, heading: 0.5 })).toBe(false);
    expect(ciningFogNeedsCarve(last, { x: 108, y: 100, heading: 0.5 })).toBe(true);
    expect(ciningFogNeedsCarve(last, { x: 100, y: 100, heading: 0.53 })).toBe(true);
  });

  it('NaN 位置（未初始化）当作必画', () => {
    expect(ciningFogNeedsCarve({ x: Number.NaN, y: 0, heading: 0 }, { x: 1, y: 1, heading: 0 })).toBe(true);
  });

  it('保持 1/8 分辨率结论（4 倍实测超预算，不要改）', () => {
    expect(CINING_FOG.scale).toBe(8);
  });
});

describe('白雾与视野几何同源（源码级护栏）', () => {
  it('不在雾里另算一套视野/墙后判定：几何由场景的 CiningFogView 提供', () => {
    expect(code).not.toMatch(/castVisionPolygon\s*\(/);
    expect(code).not.toMatch(/tilesInPolygon\s*\(/);
    expect(code).toContain("import type { CiningFogApi, CiningFogView }");
    expect(code).toContain('implements CiningFogApi');
  });

  it('命中的第一层墙格按整格补（wallTiles 逐个 fillRect）', () => {
    expect(source).toContain('for (const wall of polygon.wallTiles)');
    expect(source).toContain('ctx.fillRect(wall.col * size, wall.row * size, size, size)');
  });

  it('探索遮罩绝不羽化：羽化只在 fog 面做', () => {
    expect(code).toContain("if (surface === 'fog') {");
    expect(code).toContain("this.paintVision(ctx, view.polygon, view.at, 'mask')");
    // 全模块只有一处羽化调用，且在 `if (surface === 'fog')` 分支之内。
    const maskPaint = code.slice(
      code.indexOf('private paintVision('),
      code.indexOf('private polygonRange('),
    );
    expect((maskPaint.match(/featherVisionEdges\s*\(/g) ?? []).length).toBe(1);
    expect(maskPaint.indexOf("if (surface === 'fog') {")).toBeGreaterThanOrEqual(0);
    expect(maskPaint.indexOf("if (surface === 'fog') {")).toBeLessThan(
      maskPaint.indexOf('this.featherVisionEdges('),
    );
  });

  it('浅雾派生只有唯一真值：探索遮罩与羽化带都取 1 − CINING_FOG.exploredAlpha', () => {
    expect(CINING_FOG.exploredAlpha).toBe(0.13);
    expect(code).toContain("case 'explored':\n      return CINING_FOG.exploredAlpha;");
    expect((code.match(/ctx\.globalAlpha = 1 - CINING_FOG\.exploredAlpha;/g) ?? []).length).toBe(2);
    expect(code).not.toMatch(/\b0\.26\b/);
    expect(code).not.toMatch(/\b0\.74\b/);
  });

  it('立物/红绸/石狮的已探索淡出统一经 ciningFogAlpha(state)，不另存一份浅雾数值', () => {
    expect(revealCode).toContain("import { ciningFogAlpha, ciningFogState");
    expect(revealCode).toContain("Math.max(0, 1 - ciningFogAlpha('unknown'))");
    expect(revealCode).toContain("Math.max(0, 1 - ciningFogAlpha('explored'))");
    expect(revealCode).toContain("Math.max(0, 1 - ciningFogAlpha('visible'))");
    expect(revealCode).not.toMatch(/\b0\.(?:13|26|74|87)\b/);
    expect(lionCode).toContain('ciningRevealForCell');
    expect(lionCode).not.toContain('CINING_FOG');
    expect(gardenCode).toContain('ciningRevealForPreparedCanopy');
    expect(gardenCode).not.toMatch(/CINING_FOG\.exploredAlpha/);
  });

  it('白雾在角色之下、薄雾在白雾之上（不盖人物）', () => {
    expect(source).toContain('.setDepth(LAYERS.fog)');
    expect(source).toContain('.setDepth(LAYERS.fog + 1)');
  });

  it('减弱动效时不播漂浮 tween，且薄雾更淡', () => {
    expect(source).toContain('if (!this.reduced) {');
    expect(CINING_FOG.mistReducedAlpha).toBeLessThan(CINING_FOG.mistAlpha);
  });

  it('不写存档/进度、不使用 Math.random（确定性）', () => {
    expect(source).not.toContain('Math.random');
    expect(source).not.toContain('saveProgress');
    expect(source).not.toContain('localStorage');
  });
});
