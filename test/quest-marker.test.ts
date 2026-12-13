import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAYERS, SCREEN_LAYERS, UI_ROOT_DEPTH } from '../src/render/layers';
import {
  QUEST_EDGE_INSET,
  QUEST_MARKER_MARGIN,
  QUEST_MIN_PLAYER_DISTANCE,
  isTargetOnScreen,
  placeQuestMarker,
  worldToScreen,
  type QuestMarkerInput,
} from '../src/ui/quest-marker-geometry';

/**
 * 2026-12-12 邮件 uid=256 第 2 条：追踪标记的两态。
 *
 * 用户原话：「如果追踪目标在屏幕显示范围，则追踪目标上黄色五角星闪烁。如果追踪目标不在
 * 屏幕显示范围内，主角与追踪目标的连线和屏幕边界的交点上出现醒目的指向目标的蓝色三角
 * 荧光箭头并且闪烁。」
 *
 * 这里守的是**判定**（屏内/屏外、交点、朝向、抖动保护），画面靠 `test/quests.test.ts`
 * 的源码接线与 `.evidence/email/256/` 的实机截图验收。
 */

const VIEW = { x: 0, y: 0, width: 720, height: 1558 };
const PLAYER = { x: 360, y: 779 };

/** 默认锚点 = 目标点（静态标记）；动态角色的锚点由用例单独给。 */
const place = (input: Partial<QuestMarkerInput>) =>
  placeQuestMarker({ player: PLAYER, target: PLAYER, anchor: PLAYER, view: VIEW, ...input });

describe('追踪标记 · 屏幕空间判定', () => {
  it('目标在屏幕内 → 画星标（不看会不会被 HUD 挡住）', () => {
    // 顶部 HUD 那一带：目标仍然“在屏幕显示范围”，按需求不出边界箭头。
    expect(place({ target: { x: 360, y: 40 }, anchor: { x: 360, y: 40 } })).toEqual({ mode: 'target' });
    expect(place({ target: { x: 60, y: 1500 }, anchor: { x: 60, y: 1500 } })).toEqual({ mode: 'target' });
  });

  it('目标在右侧屏幕外 → 箭头落在右边界、朝右', () => {
    const result = place({
      target: { x: 1200, y: 779 },
      anchor: { x: 1200, y: 779 },
    });
    expect(result.mode).toBe('edge');
    if (result.mode !== 'edge') return;
    expect(result.at.x).toBeCloseTo(VIEW.width - QUEST_EDGE_INSET, 6);
    expect(result.at.y).toBeCloseTo(PLAYER.y, 6);
    expect(result.angle).toBeCloseTo(0, 6);
  });

  it('四个方向都落在安全边界内（内缩量一致）', () => {
    const cases = [
      { target: { x: -400, y: 779 }, angle: Math.PI },
      { target: { x: 1400, y: 779 }, angle: 0 },
      { target: { x: 360, y: -400 }, angle: -Math.PI / 2 },
      { target: { x: 360, y: 2600 }, angle: Math.PI / 2 },
    ] as const;
    for (const { target, angle } of cases) {
      const result = place({ target, anchor: target });
      expect(result.mode, JSON.stringify(target)).toBe('edge');
      if (result.mode !== 'edge') continue;
      expect(result.at.x).toBeGreaterThanOrEqual(QUEST_EDGE_INSET - 1e-6);
      expect(result.at.x).toBeLessThanOrEqual(VIEW.width - QUEST_EDGE_INSET + 1e-6);
      expect(result.at.y).toBeGreaterThanOrEqual(QUEST_EDGE_INSET - 1e-6);
      expect(result.at.y).toBeLessThanOrEqual(VIEW.height - QUEST_EDGE_INSET + 1e-6);
      // 箭头落在边界上：至少有一个轴正好压在内缩线上。
      const onEdge =
        Math.abs(result.at.x - QUEST_EDGE_INSET) < 1e-6 ||
        Math.abs(result.at.x - (VIEW.width - QUEST_EDGE_INSET)) < 1e-6 ||
        Math.abs(result.at.y - QUEST_EDGE_INSET) < 1e-6 ||
        Math.abs(result.at.y - (VIEW.height - QUEST_EDGE_INSET)) < 1e-6;
      expect(onEdge, JSON.stringify(result)).toBe(true);
      expect(result.angle).toBeCloseTo(angle, 6);
    }
  });

  it('斜向出屏：正对右上角出去时交点在角上、朝向是真 atan2', () => {
    // 让「主角 → 目标」正好穿过安全矩形的右上角（连成一线的三个点）。
    const corner = { x: VIEW.width - QUEST_EDGE_INSET, y: QUEST_EDGE_INSET };
    const target = {
      x: PLAYER.x + (corner.x - PLAYER.x) * 3,
      y: PLAYER.y + (corner.y - PLAYER.y) * 3,
    };
    const result = place({ target, anchor: target });
    expect(result.mode).toBe('edge');
    if (result.mode !== 'edge') return;
    expect(result.at.x).toBeCloseTo(corner.x, 4);
    expect(result.at.y).toBeCloseTo(corner.y, 4);
    expect(result.angle).toBeCloseTo(Math.atan2(corner.y - PLAYER.y, corner.x - PLAYER.x), 6);
  });

  it('主角贴着边缘（在安全矩形外）时先钳进安全矩形，箭头不会反向', () => {
    const player = { x: 710, y: 779 };
    const result = place({ player, target: { x: 1400, y: 779 }, anchor: { x: 1400, y: 779 } });
    expect(result.mode).toBe('edge');
    if (result.mode !== 'edge') return;
    expect(result.at.x).toBeCloseTo(VIEW.width - QUEST_EDGE_INSET, 6);
    expect(result.angle).toBeCloseTo(0, 6);
  });

  it('设备安全区逐边推进边界箭头（顶部刘海 / 底部手势条 / 左右）', () => {
    // 390×844 DPR2.2 的顶部刘海约 47 CSS → 87 设计 px；底部手势条约 34 CSS → 63。
    const safeInsets = { top: 87, right: 20, bottom: 63, left: 12 };
    const cases = [
      { target: { x: 360, y: -400 }, axis: 'y' as const, expected: QUEST_EDGE_INSET + safeInsets.top, angle: -Math.PI / 2 },
      { target: { x: 1400, y: 779 }, axis: 'x' as const, expected: VIEW.width - QUEST_EDGE_INSET - safeInsets.right, angle: 0 },
      { target: { x: 360, y: 2600 }, axis: 'y' as const, expected: VIEW.height - QUEST_EDGE_INSET - safeInsets.bottom, angle: Math.PI / 2 },
      { target: { x: -400, y: 779 }, axis: 'x' as const, expected: QUEST_EDGE_INSET + safeInsets.left, angle: Math.PI },
    ] as const;
    for (const { target, axis, expected, angle } of cases) {
      const result = place({ target, anchor: target, safeInsets });
      expect(result.mode, JSON.stringify(target)).toBe('edge');
      if (result.mode !== 'edge') continue;
      expect(result.at[axis], JSON.stringify(target)).toBeCloseTo(expected, 6);
      expect(result.angle).toBeCloseTo(angle, 6);
    }
  });

  it('安全区把箭头推进去之后，箭头本体（含荧光）仍整支落在安全边内', () => {
    // 与 `test/beautify-wp4-quest-arrow.test.ts` 同一条不变量：内缩 ≥ 尖端伸出长度。
    const arrowReach = 36 * 1.85;
    const safeTop = 87;
    const result = place({
      target: { x: 360, y: -400 },
      anchor: { x: 360, y: -400 },
      safeInsets: { top: safeTop, right: 0, bottom: 0, left: 0 },
    });
    expect(result.mode).toBe('edge');
    if (result.mode !== 'edge') return;
    expect(result.at.y - safeTop).toBeGreaterThanOrEqual(QUEST_EDGE_INSET);
    expect(result.at.y - arrowReach).toBeGreaterThanOrEqual(safeTop);
  });

  it('安全区大到安全矩形反转时不画（不让箭头翻到另一侧）', () => {
    expect(
      place({
        target: { x: 360, y: -400 },
        anchor: { x: 360, y: -400 },
        safeInsets: { top: 800, right: 0, bottom: 800, left: 0 },
      }),
    ).toEqual({ mode: 'hidden', reason: 'invalid-view' });
  });

  it('目标刚出屏、玩家就站在旁边 → 不出箭头（防方向乱抖）', () => {
    const player = { x: 715, y: 779 };
    const close = { x: 760, y: 779 };
    expect(
      Math.hypot(close.x - player.x, close.y - player.y),
    ).toBeLessThan(QUEST_MIN_PLAYER_DISTANCE);
    expect(place({ player, target: close, anchor: close }))
      .toEqual({ mode: 'hidden', reason: 'too-close' });
    // 拉开距离之后同一个方向又能画了。
    const far = { x: 1100, y: 779 };
    expect(place({ player, target: far, anchor: far }).mode).toBe('edge');
  });

  it('可视区还没算出来（0 宽/0 高）→ 不画', () => {
    expect(
      place({ view: { x: 0, y: 0, width: 0, height: 0 } }),
    ).toEqual({ mode: 'hidden', reason: 'invalid-view' });
  });

  it('星标会被上边缘切掉时（目标点还在屏内）也改画箭头', () => {
    // 目标点 y = 40 在屏内，但星标抬到头顶上方 42px 之后已经被切；留 20px 余量。
    expect(place({ target: { x: 360, y: 40 }, anchor: { x: 360, y: -2 } }))
      .toMatchObject({ mode: 'edge' });
    expect(QUEST_MARKER_MARGIN).toBeGreaterThan(0);
    // 星标完整在屏内（离边 ≥ margin）→ 星标。
    expect(place({ target: { x: 360, y: 200 }, anchor: { x: 360, y: 158 } }))
      .toEqual({ mode: 'target' });
  });

  it('worldToScreen 只减相机可视区原点（zoom 固定 1，不读 window）', () => {
    const view = { x: 1440, y: 3072, width: 720, height: 1558 };
    expect(worldToScreen(view, { x: 1500, y: 3100 })).toEqual({ x: 60, y: 28 });
    expect(isTargetOnScreen(view, { x: 1440, y: 3072 })).toBe(true);
    expect(isTargetOnScreen(view, { x: 1439.9, y: 3072 })).toBe(false);
  });
});

describe('追踪标记 · 层级与实现契约（源码级）', () => {
  const marker = readFileSync('src/ui/quest-marker.ts', 'utf8');

  it('星标盖过迷雾、在角色之上、仍低于世界特效与 Compose UI', () => {
    expect(LAYERS.questMarker).toBeGreaterThan(LAYERS.fog);
    expect(LAYERS.questMarker).toBeGreaterThan(LAYERS.characters + 900);
    expect(LAYERS.questMarker).toBeLessThan(LAYERS.effects);
    expect(LAYERS.questMarker).toBeLessThan(UI_ROOT_DEPTH);
  });

  it('边界箭头是屏幕层：高于世界、低于过场立绘与 Compose UI', () => {
    expect(SCREEN_LAYERS.questArrow).toBeGreaterThan(LAYERS.debug);
    expect(SCREEN_LAYERS.questArrow).toBeGreaterThan(LAYERS.questMarker);
    expect(SCREEN_LAYERS.questArrow).toBeLessThan(SCREEN_LAYERS.portrait);
    expect(SCREEN_LAYERS.questArrow).toBeLessThan(UI_ROOT_DEPTH);
    expect(marker).toContain('SCREEN_LAYERS.questArrow');
    expect(marker).toContain('.setScrollFactor(0)');
  });

  it('五角星与三角都是 Graphics 画的，不新增图片素材', () => {
    expect(marker).toContain('function starPath(');
    expect(marker).toContain('function arrowPath(');
    expect(marker).not.toContain('.image(');
    expect(marker).not.toContain('this.load.');
  });

  it('闪烁是两层错开的 alpha 呼吸；reduced-motion 下全静态', () => {
    expect(marker).toMatch(/const STAR_BLINK_MS = 9\d\d;/);
    expect(marker).toMatch(/const STAR_GLOW_BLINK_MS = 1[01]\d\d;/);
    expect(marker).toMatch(/const ARROW_BLINK_MS = 9\d\d;/);
    expect(marker).toMatch(/const ARROW_GLOW_BLINK_MS = 1[01]\d\d;/);
    // 两个组件、每个两条呼吸 tween：reduced 时都不建（`? null`），并且首次显示前 pause。
    expect(marker.match(/\? null\s*\n\s*: scene\.tweens\.add\(/g)?.length).toBe(4);
    expect(marker).toContain('this.pulse?.pause();');
    expect(marker).toContain('this.glowPulse?.pause();');
    expect(marker).toContain('prefers-reduced-motion');
  });
});
