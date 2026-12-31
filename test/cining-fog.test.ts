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
import { ciningRoom } from '../src/map/rooms/ch01-cining';
import { newCiningState } from '../src/app/cining-state';
import { tileCenter } from '../src/map/core/room';
import { castVisionPolygon, tilesInAmbient, tilesInPolygon } from '../src/map/core/vision';
import { CINING_MIST } from '../src/world/cining-mist';
import { LAYERS } from '../src/render/layers';

const source = readFileSync(new URL('../src/world/cining-fog.ts', import.meta.url), 'utf8');
const revealSource = readFileSync(new URL('../src/world/cining-garden-reveal.ts', import.meta.url), 'utf8');
const lionSource = readFileSync(new URL('../src/world/cining-lion-art.ts', import.meta.url), 'utf8');
const lionVisualSource = readFileSync(new URL('../src/explore/features/puzzles/lion-visual.ts', import.meta.url), 'utf8');
const gardenSource = readFileSync(new URL('../src/explore/features/garden/field-garden.ts', import.meta.url), 'utf8');
/** 去掉块注释与行注释后的代码（注释里会提到几何函数名，护栏只看真实调用）。 */
const stripComments = (text: string): string => text
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');
const code = stripComments(source);
const revealCode = stripComments(revealSource);
const lionCode = stripComments(lionSource);
const lionVisualCode = stripComments(lionVisualSource);
const gardenCode = stripComments(gardenSource);

describe('慈宁宫白雾三态（未知完全遮盖 / 已探索浅雾 / 当前清楚）', () => {
  it('visible 优先于 explored：当前视野内永远清楚', () => {
    expect(ciningFogState(true, true)).toBe('visible');
    expect(ciningFogState(false, true)).toBe('visible');
    expect(ciningFogState(true, false)).toBe('explored');
    expect(ciningFogState(false, false)).toBe('unknown');
  });

  it('邮件 291：白雾不透明度未知 1、已探索 0.40（按用户追加反馈取 0.4）、当前 0', () => {
    expect(ciningFogAlpha('unknown')).toBe(1);
    expect(ciningFogAlpha('explored')).toBe(0.4);
    expect(ciningFogAlpha('visible')).toBe(0);
    // 0.039 几乎看不见 → 0.20 仍不够明显 → 用户追加要求取 0.40；未探索 1 / 当前 0 不变，仍保留 60% 地形对比度。
    expect(CINING_FOG.exploredAlpha).toBeCloseTo(0.4, 12);
    expect(1 - CINING_FOG.exploredAlpha).toBeCloseTo(0.6, 12);
    expect(CINING_FOG.exploredAlpha).toBeGreaterThan(0.26);
    expect(CINING_FOG.exploredAlpha).toBeLessThan(1);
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
    expect(CINING_FOG.exploredAlpha).toBe(0.4);
    expect(code).toContain("case 'explored':\n      return CINING_FOG.exploredAlpha;");
    expect((code.match(/ctx\.globalAlpha = 1 - CINING_FOG\.exploredAlpha;/g) ?? []).length).toBe(2);
    expect(code).not.toMatch(/\b0\.26\b/);
    expect(code).not.toMatch(/\b0\.74\b/);
    expect(code).not.toMatch(/\b0\.13\b/);
    expect(code).not.toMatch(/\b0\.039\b/);
    expect(code).not.toMatch(/\b0\.961\b/);
  });

  it('立物/红绸/石狮的已探索淡出统一经 ciningFogAlpha(state)，不另存一份浅雾数值', () => {
    expect(revealCode).toContain("import { ciningFogAlpha, ciningFogState");
    expect(revealCode).toContain("Math.max(0, 1 - ciningFogAlpha('unknown'))");
    expect(revealCode).toContain("Math.max(0, 1 - ciningFogAlpha('explored'))");
    expect(revealCode).toContain("Math.max(0, 1 - ciningFogAlpha('visible'))");
    expect(revealCode).not.toMatch(/\b0\.(?:13|26|74|87)\b/);
    expect(lionCode).toContain('ciningRevealForCell');
    expect(lionCode).not.toContain('CINING_FOG');
    // 通用石狮 fallback 也从同一真值派生，不准再写死 1 − 0.039 = 0.961。
    expect(lionVisualCode).toContain("1 - ciningFogAlpha('explored')");
    expect(lionVisualCode).not.toMatch(/\b0\.961\b/);
    expect(lionVisualCode).not.toMatch(/\b0\.039\b/);
    expect(gardenCode).toContain('ciningRevealForPreparedCanopy');
    expect(gardenCode).not.toMatch(/CINING_FOG\.exploredAlpha/);
  });

  it('白雾在角色之下、薄雾在白雾之上（不盖人物）', () => {
    expect(source).toContain('.setDepth(LAYERS.fog)');
    // 2026-12-24：两层薄雾（近 fog+1 / 远 fog+1.6）都取 cining-mist 的常量深度，仍低于 characters。
    expect(source).toContain('.setDepth(LAYERS.fog + CINING_MIST.nearDepthOffset)');
    expect(source).toContain('.setDepth(LAYERS.fog + CINING_MIST.farDepthOffset)');
    expect(LAYERS.fog + CINING_MIST.nearDepthOffset).toBe(LAYERS.fog + 1);
    expect(LAYERS.fog + CINING_MIST.farDepthOffset).toBeLessThan(LAYERS.characters);
  });

  it('邮件 273：脚下环境光也必须写进探索遮罩（不能只擦雾面）', () => {
    const paint = code.slice(
      code.indexOf('private paintVision('),
      code.indexOf('private polygonRange('),
    );
    // ambient 是独立于 surface==='fog' 羽化分支的：两种表面都处理。
    expect(paint).toMatch(
      /if \(polygon\.ambient\) \{[\s\S]*?if \(surface === 'fog'\) \{[\s\S]*?destination-out[\s\S]*?\} else \{[\s\S]*?source-over[\s\S]*?ctx\.fillStyle = 'rgba\(255,255,255,1\)'/,
    );
    // 遮罩侧是实心白圆（只增不减、不羽化），不是雾面那支径向渐隐笔。
    const ambientAt = paint.indexOf('if (polygon.ambient) {');
    const ambientBlock = paint.slice(ambientAt);
    expect(ambientBlock).toContain('ctx.arc(o.x, o.y, r, 0, Math.PI * 2)');
    expect(ambientBlock).toContain("ctx.fillStyle = 'rgba(255,255,255,1)'");
    expect(ambientBlock).toContain("ctx.globalCompositeOperation = 'source-over'");
    expect(ambientBlock).toContain("ctx.globalCompositeOperation = 'destination-out'");
    // 羽化分支里不含 ambient：它不再被关在 `if (surface === 'fog')` 的语句体里。
    const featherIf = paint.slice(paint.indexOf("if (surface === 'fog') {"), ambientAt);
    expect(featherIf).not.toContain('polygon.ambient');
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

describe('邮件 273 回归：走过并擦开的区域离开后仍是已探索浅雾，不变回浓白', () => {
  // 真实慈宁宫地图（初始门桥态，与正式首进同一份 ciningRoom）+ 真实视锥几何，复现西花院铜镜旁：
  // 站 [12,48] 朝正上 → 向右走到 [15,48] 朝右。旧位置脚边（背后/侧面）的格子只会被 2.5 格
  // 全向环境光擦亮，不在 120° 视锥的 tilesInPolygon() 里。
  const room = ciningRoom(newCiningState());
  const T = room.tileSize;
  const ambientRadius = 2.5 * T;
  const config = { fovDeg: 120, range: 1558 * 1.2, ambientRange: ambientRadius, rays: 96 };

  it('tilesInAmbient 与雾面环境光同源：按格心圆半径、不分朝向、不被墙挡', () => {
    const at = tileCenter(room, 12, 48);
    const ambient = tilesInAmbient(room, at, ambientRadius);
    // 正后方一格、两侧一格都在这圈提灯里
    expect(ambient.has('12,49')).toBe(true);
    expect(ambient.has('11,48')).toBe(true);
    expect(ambient.has('13,48')).toBe(true);
    // 隔墙也照（雾面的环境光是整圆 destination-out，不看墙）
    expect(ambient.has('12,46')).toBe(true);
    // 3 格远（中心距离 288 > 240）不在圈内
    expect(ambient.has('12,51')).toBe(false);
    // 半径为 0 时为空集；非法半径同理
    expect(tilesInAmbient(room, at, 0).size).toBe(0);
    expect(tilesInAmbient(room, at, Number.NaN).size).toBe(0);
  });

  it('站 [12,48] 朝上 → 走到 [15,48] 朝右：旧位置的环境光格在 explored 里，离开后是浅雾 0.40 而非未知 1', () => {
    const atStand = tileCenter(room, 12, 48);
    const polyStand = castVisionPolygon(room, atStand, -Math.PI / 2, config);
    expect(polyStand.ambient?.radius).toBe(ambientRadius);
    const visibleStand = tilesInPolygon(room, atStand, polyStand.points, polyStand.wallTiles);
    const ambientStand = tilesInAmbient(room, atStand, polyStand.ambient!.radius);
    // 背后/侧面的格不在视锥里（tilesInPolygon 不会收），但被环境光擦亮。
    for (const key of ['12,49', '11,48', '13,48', '12,50']) {
      expect(visibleStand.has(key), `视锥不应包含背后的 ${key}`).toBe(false);
      expect(ambientStand.has(key), `环境光应覆盖 ${key}`).toBe(true);
    }
    // 场景口径：explored = tilesInPolygon 视锥格 ∪ tilesInAmbient 环境光格（只增不减）。
    const explored = new Set<string>([...visibleStand, ...ambientStand]);
    expect(explored.has('12,49')).toBe(true);
    expect(explored.has('11,48')).toBe(true);
    expect(explored.has('12,46')).toBe(true);

    // 向右走到 [15,48]，朝右。
    const atLeft = tileCenter(room, 15, 48);
    const polyLeft = castVisionPolygon(room, atLeft, 0, config);
    const visibleLeft = tilesInPolygon(room, atLeft, polyLeft.points, polyLeft.wallTiles);
    const ambientLeft = tilesInAmbient(room, atLeft, polyLeft.ambient!.radius);
    for (const key of ['12,49', '11,48', '12,50']) {
      // 已离开新视野（既不在新视锥里，也不在新环境光圈里）。
      expect(visibleLeft.has(key), `新视锥不应包含旧格 ${key}`).toBe(false);
      expect(ambientLeft.has(key), `新环境光不应覆盖旧格 ${key}`).toBe(false);
      // 旧代码 explored 只收视锥格 → 这里会是 false → unknown(1.0) 全白，即用户报的「又变回去」。
      expect(explored.has(key), `旧格 ${key} 必须留在 explored`).toBe(true);
      const state = ciningFogState(explored.has(key), visibleLeft.has(key));
      expect(state).toBe('explored');
      expect(ciningFogAlpha(state)).toBe(CINING_FOG.exploredAlpha);
      expect(ciningFogAlpha(state)).toBeCloseTo(0.4, 12);
      expect(ciningFogAlpha(state)).toBeLessThan(ciningFogAlpha('unknown'));
    }
    // 对照：真正没去过的远处格仍是 unknown 浓白（不是把未探索区也放亮了）。
    expect(explored.has('30,30')).toBe(false);
    expect(ciningFogState(explored.has('30,30'), visibleLeft.has('30,30'))).toBe('unknown');
    expect(ciningFogAlpha('unknown')).toBe(1);
    // 对照：站定时视锥内已探索的第一层墙格（12,47，关闭的西花门）离开后同样是浅雾。
    expect(visibleStand.has('12,47')).toBe(true);
    expect(visibleLeft.has('12,47')).toBe(false);
    expect(ciningFogState(explored.has('12,47'), visibleLeft.has('12,47'))).toBe('explored');
  });
});
