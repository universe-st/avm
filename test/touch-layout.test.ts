import { describe, expect, it } from 'vitest';
import { planViewport } from '../src/app/viewport';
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
      expect((656 - 4 * layout.gap) / 5).toBeGreaterThanOrEqual(layout.min);
      expect(layout.min * 5 + layout.gap * 4 + 16).toBeLessThanOrEqual(575);
    },
  );
});
