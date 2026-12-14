import { describe, expect, it } from 'vitest';
import { controlSettings, parseSettings, resetSettings, settings } from '../src/app/settings';
import { tutorialTip } from '../src/story/tutorials';
import { actionLayout, stickArea } from '../src/ui/control-layout';

const defaults = { layout: 'column', hand: 'right', stick: 'fixed', preselectTarget: false, doubleTapAttack: false, sensitivity: 'normal', battleSpeed: 1 } as const;
const alternative = { layout: 'arc', hand: 'left', stick: 'floating', preselectTarget: false, doubleTapAttack: false, sensitivity: 'normal', battleSpeed: 1 } as const;

describe('A10 探索操作偏好', () => {
  it('按字段归一化，缺字段与非法值不会影响其它设置', () => {
    expect(parseSettings('{"controls":null}').controls).toEqual(defaults);
    expect(parseSettings('{"controls":{"hand":"left","stick":true}}').controls)
      .toEqual({ ...defaults, hand: 'left' });
    expect(parseSettings(JSON.stringify({ controls: alternative })).controls).toEqual(alternative);
  });

  it('预览在舞台间共享，修改及重置不会污染正式设置', () => {
    const saved = JSON.stringify(settings);
    Object.assign(controlSettings(true), alternative);
    expect(controlSettings(true)).toEqual(alternative);
    expect(controlSettings(false)).toEqual(defaults);
    resetSettings(true);
    expect(controlSettings(true)).toEqual(defaults);
    expect(JSON.stringify(settings)).toBe(saved);
  });

  it('教程只镜像操作手，地图按钮仍在右上', () => {
    expect(tutorialTip('kitchen.controls', true, 'left').lines[0]).toContain('右手推摇杆');
    for (const touch of [true, false]) {
      expect(tutorialTip('kitchen.controls', touch, 'left').lines[1]).toMatch(/左侧空白.*右上看地图/);
    }
  });

  for (const layout of ['column', 'arc'] as const) {
    it(`${layout} 三键镜像、热区不降档、间隔和主次明确`, () => {
      for (const [height, gap] of [[92, 14], [85, 13], [64, 8]] as const) {
        const a = actionLayout({ ...defaults, layout }, height, gap);
        const b = actionLayout({ ...alternative, layout }, height, gap);
        for (const k of ['sneak', 'interact', 'attack'] as const) {
          expect(a[k].height).toBeGreaterThanOrEqual(height);
          expect(b[k]).toEqual({ ...a[k], left: a.width - a[k].left - a[k].width });
          expect(a[k].top + a[k].height).toBeLessThanOrEqual(a.height);
        }
        const { sneak, attack, interact } = a;
        expect(attack.top - sneak.height).toBeGreaterThanOrEqual(gap);
        expect(Math.max(attack.left - interact.left - interact.width, interact.top - attack.top - attack.height)).toBeGreaterThanOrEqual(gap);
        expect(attack.height * attack.width).toBeGreaterThan(interact.height * interact.width);
        expect(interact.height * interact.width).toBeGreaterThan(sneak.height * sneak.width);
      }
    });
  }

  it('落点限制在移动侧下方，画出的帽子避让系统边缘与操作区', () => {
    const safe = { top: 85, bottom: 60, left: 8, right: 12 };
    for (const controls of [defaults, alternative]) {
      const w = actionLayout(controls, 92, 14).width;
      const zone = stickArea(controls, 720, 1558, safe, w, 96);
      const x = controls.hand === 'right' ? 32 : 688;
      expect(zone.accepts({ x, y: 1480 })).toBe(true);
      expect(zone.accepts({ x, y: 1499 })).toBe(false);
      expect(zone.accepts({ x, y: 750 })).toBe(false);
      expect(zone.accepts({ x: 720 - x, y: 1480 })).toBe(false);
      const draw = zone.visual({ x, y: 1480 });
      expect(draw.y + 140).toBeLessThanOrEqual(1558 - safe.bottom);
      expect(draw.x - 140).toBeGreaterThanOrEqual(safe.left);
      expect(draw.x + 140).toBeLessThanOrEqual(720 - safe.right);
      expect(controls.hand === 'right' ? draw.x + 140 + w + safe.right : 720 - draw.x + 140 + w + safe.left).toBeLessThanOrEqual(696);
    }
  });
});
