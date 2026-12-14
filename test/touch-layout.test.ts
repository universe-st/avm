import { describe, expect, it } from 'vitest';
import { planViewport } from '../src/app/viewport';
import { commandWidth } from '../src/ui/battle-command-width';
import { TOUCH, touchLayout } from '../src/theme/touch-layout';

describe('A05 · 触屏热区使用 FIT 后 CSS 像素，不按 DPR 放缩', () => {
  it('非触屏不启用覆盖', () => expect(TOUCH).toBeNull());

  it.each([[360, 800], [360, 640], [390, 844], [394, 852], [430, 932], [788, 1288]])(
    '%i × %i 下菜单、动作和间隔都留在预算内', (w, h) => {
      const plan = planViewport(w, h, 2.75);
      const layout = touchLayout(plan);
      expect(layout).toEqual(touchLayout(planViewport(w, h, 1)));
      const fit = Math.min(w / 720, h / plan.designHeight);
      expect(layout.min * fit).toBeGreaterThanOrEqual(44);
      expect(layout.action * fit).toBeGreaterThanOrEqual(44);
      expect(layout.action * fit).toBeLessThanOrEqual(48);
      expect(layout.gap * fit).toBeGreaterThanOrEqual(6);
      expect(layout.gap * fit).toBeLessThanOrEqual(10);
      // B01 一键加宽，按左右各 8 CSS px 的额外安全区核算四个均分键。
      const wide = Number(commandWidth('移动', 'attack'));
      const rest = Math.floor((656 - 2 * Math.ceil(8 / fit) - 4 * layout.gap - wide) / 4);
      expect(rest).toBeGreaterThanOrEqual(layout.min);
      expect(rest).toBeGreaterThanOrEqual(56 + 24 + 6 + 12); // 两字、图标、间隔、内缩
      expect(layout.min * 5 + layout.gap * 4 + 16).toBeLessThanOrEqual(575);
    },
  );
});

describe('B01 · 只有一个宽键，四字标签保留图标', () => {
  it.each([
    ['攻击', '移动'], ['攻击', '取消'], ['确认攻击', '取消'], ['确认投掷', '取消'],
    ['攻击', '取消移动'], ['攻击', '留在原地'],
  ])('%s / %s', (attack, move) => {
    const widths = [commandWidth(move, 'attack'), commandWidth(move, 'move')];
    const wideIndex = move.length === 4 ? 1 : 0;
    expect(widths[1 - wideIndex]).toBe('fill');
    // 实测 26px 字号四字含留白 108，图标 30，间隔 6，两边各 6。
    expect(widths[wideIndex]).toBeGreaterThanOrEqual(108 + 30 + 6 + 12);
    expect([attack, move][1 - wideIndex]).toHaveLength(2);
  });
});
