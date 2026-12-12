import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  QUEST_EDGE_INSET,
  placeQuestMarker,
  type QuestMarkerInput,
} from '../src/ui/quest-marker-geometry';

/**
 * WP4 任务 1：屏外箭头不能被屏幕上沿裁掉（2026-12-12「全面美化」）。
 *
 * 病根：`QUEST_EDGE_INSET` 原来只有 28，而箭头（含最外圈荧光）从锚点沿朝向还要伸出
 * `ARROW_TIP × ARROW_GLOW_MAX_SCALE` ≈ 66.6 设计 px —— 目标在正上方时尖端被屏幕上沿切掉一截。
 *
 * 这里守两件事：
 * 1. 内缩量 ≥ 箭头自己伸出去的长度（两个常量都从源码里读，别在测试里抄一份数字）；
 * 2. 八个方向出屏时，箭头**尖端与尾角**（含荧光放大）都落在屏幕内。
 *
 * 判定口径一个字没动：仍然只看 `camera.worldView`（`quest-marker-geometry.ts` 不读 `window`）。
 */

const marker = readFileSync('src/ui/quest-marker.ts', 'utf8');

function exportedConst(name: string): number {
  const match = marker.match(new RegExp(`export const ${name} = ([\\d.]+);`));
  if (!match?.[1]) throw new Error(`quest-marker.ts 里找不到 export const ${name}`);
  return Number(match[1]);
}

const ARROW_TIP = exportedConst('ARROW_TIP');
const ARROW_GLOW_MAX_SCALE = exportedConst('ARROW_GLOW_MAX_SCALE');
/** 箭头尾部的两个角（局部坐标；朝 +x）。 */
const ARROW_BACK = Number(marker.match(/const ARROW_BACK = ([\d.]+);/)?.[1]);
const ARROW_HALF = Number(marker.match(/const ARROW_HALF = ([\d.]+);/)?.[1]);
const REACH = ARROW_TIP * ARROW_GLOW_MAX_SCALE;

const VIEW = { x: 0, y: 0, width: 720, height: 1558 };
const PLAYER = { x: 360, y: 779 };

const place = (input: Partial<QuestMarkerInput>) =>
  placeQuestMarker({ player: PLAYER, target: PLAYER, anchor: PLAYER, view: VIEW, ...input });

/** 箭头的三个角（含最外圈荧光）换算到屏幕坐标。 */
function arrowCorners(at: { x: number; y: number }, angle: number): { x: number; y: number }[] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const local: [number, number][] = [
    [ARROW_TIP * ARROW_GLOW_MAX_SCALE, 0],
    [-ARROW_BACK * ARROW_GLOW_MAX_SCALE, ARROW_HALF * ARROW_GLOW_MAX_SCALE],
    [-ARROW_BACK * ARROW_GLOW_MAX_SCALE, -ARROW_HALF * ARROW_GLOW_MAX_SCALE],
  ];
  return local.map(([lx, ly]) => ({ x: at.x + lx * cos - ly * sin, y: at.y + lx * sin + ly * cos }));
}

describe('屏外箭头 · 不被屏幕边缘裁掉', () => {
  it('安全边界内缩 ≥ 箭头（含最外圈荧光）伸出去的长度', () => {
    expect(ARROW_TIP).toBe(36);
    expect(ARROW_GLOW_MAX_SCALE).toBe(1.85);
    expect(QUEST_EDGE_INSET).toBeGreaterThanOrEqual(REACH);
    // 旧的 28 就是被裁掉的原因：别退回任何小于箭头长度的值。
    expect(QUEST_EDGE_INSET).toBeGreaterThan(28);
  });

  it('八个方向出屏：箭头的尖端与两个尾角都完整落在屏幕内', () => {
    const targets = [
      { x: -900, y: 779 },
      { x: 1700, y: 779 },
      { x: 360, y: -900 },
      { x: 360, y: 2700 },
      { x: -900, y: -900 },
      { x: 1700, y: -900 },
      { x: -900, y: 2700 },
      { x: 1700, y: 2700 },
    ];
    for (const target of targets) {
      const result = place({ target, anchor: target });
      expect(result.mode, JSON.stringify(target)).toBe('edge');
      if (result.mode !== 'edge') continue;
      for (const corner of arrowCorners(result.at, result.angle)) {
        expect(corner.x, `x ${JSON.stringify(target)}`).toBeGreaterThanOrEqual(0);
        expect(corner.x, `x ${JSON.stringify(target)}`).toBeLessThanOrEqual(VIEW.width);
        expect(corner.y, `y ${JSON.stringify(target)}`).toBeGreaterThanOrEqual(0);
        expect(corner.y, `y ${JSON.stringify(target)}`).toBeLessThanOrEqual(VIEW.height);
      }
    }
  });

  it('目标在正上方（最容易被上沿裁掉的那个方向）：尖端离屏幕上沿还有余量', () => {
    const result = place({ target: { x: 360, y: -900 }, anchor: { x: 360, y: -900 } });
    expect(result.mode).toBe('edge');
    if (result.mode !== 'edge') return;
    expect(result.at.y).toBeCloseTo(QUEST_EDGE_INSET, 6);
    const tip = arrowCorners(result.at, result.angle)[0];
    if (!tip) throw new Error('箭头缺尖端');
    expect(tip.y).toBeGreaterThan(0);
    expect(tip.y).toBeCloseTo(QUEST_EDGE_INSET - REACH, 6);
  });

  it('判定仍只用 camera.worldView：几何文件不读 window，层级与闪烁契约没动', () => {
    // 注释里会提「不读 window.innerWidth」，所以先把注释去掉再查代码。
    const geometry = readFileSync('src/ui/quest-marker-geometry.ts', 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    expect(geometry).not.toContain('window.');
    expect(geometry).toContain('view: QuestViewport');
    // 箭头仍是屏幕层（`SCREEN_LAYERS.questArrow` + `setScrollFactor(0)`），闪烁常量与 reduced 分支原样。
    expect(marker).toContain('SCREEN_LAYERS.questArrow');
    expect(marker).toContain('.setScrollFactor(0)');
    expect(marker).toMatch(/const ARROW_BLINK_MS = 9\d\d;/);
    expect(marker).toMatch(/const ARROW_GLOW_BLINK_MS = 1[01]\d\d;/);
    expect(marker.match(/\? null\s*\n\s*: scene\.tweens\.add\(/g)?.length).toBe(4);
    expect(marker).not.toContain('.image(');
  });
});
