import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { controlSettings, parseSettings, resetSettings, settings } from '../src/app/settings';
import { tutorialTip } from '../src/story/tutorials';
import { actionBoxOrigin, actionLayout, effectiveStick, FAN_ANGLES, stickArea } from '../src/ui/control-layout';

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

describe('单手扇形布局', () => {
  const fanRight = { layout: 'fan', hand: 'right', stick: 'floating', preselectTarget: false, doubleTapAttack: false, sensitivity: 'normal', battleSpeed: 1 } as const;
  const fanLeft = { ...fanRight, hand: 'left' } as const;
  const fanDefault = { ...defaults, layout: 'fan' } as const;
  const HUD_INSET = 24;
  const JOY_EDGE = 152 - HUD_INSET;
  const JOY_BOTTOM = 190 - HUD_INSET;

  it('解析保留 fan，默认与重置仍是纵排固定右手', () => {
    expect(parseSettings(JSON.stringify({ controls: fanRight })).controls).toEqual(fanRight);
    expect(parseSettings(null).controls.layout).toBe('column');
    resetSettings(true);
    expect(controlSettings(true)).toEqual(defaults);
  });

  it('扇形绑定固定摇杆，但不改写保存的浮动偏好', () => {
    expect(effectiveStick({ ...alternative, layout: 'fan' })).toBe('fixed');
    expect(effectiveStick({ ...fanRight, stick: 'floating' })).toBe('fixed');
    expect(effectiveStick(alternative)).toBe('floating');
    expect(fanRight.stick).toBe('floating');
  });

  for (const keyboard of [false, true]) {
    for (const [height, gap] of [[92, 14], [85, 13], [64, 8]] as const) {
      it(`三键按 77/140/177 度真实弧形排列，镜像且不压摇杆（h=${height} k=${keyboard}）`, () => {
        const a = actionLayout(fanDefault, height, gap, keyboard);
        const b = actionLayout({ ...fanLeft }, height, gap, keyboard);
        expect(a.width).toBe(b.width);
        expect(a.height).toBe(b.height);
        const joy = {
          x: a.width - JOY_EDGE,
          y: a.height - JOY_BOTTOM,
        };
        for (const k of ['sneak', 'interact', 'attack'] as const) {
          const slot = a[k];
          expect(slot.height).toBeGreaterThanOrEqual(Math.max(height, 80));
          expect(b[k].left).toBeCloseTo(a.width - slot.left - slot.width, 6);
          expect(b[k].top).toBeCloseTo(slot.top, 6);
          expect(b[k].width).toBe(slot.width);
          expect(b[k].height).toBe(slot.height);
          expect(slot.left).toBeGreaterThanOrEqual(-0.01);
          expect(slot.top).toBeGreaterThanOrEqual(-0.01);
          expect(slot.left + slot.width).toBeLessThanOrEqual(a.width + 0.01);
          expect(slot.top + slot.height).toBeLessThanOrEqual(a.height + 0.01);
          const cx = slot.left + slot.width / 2 - joy.x;
          const cy = slot.top + slot.height / 2 - joy.y;
          const dx = Math.max(slot.left - joy.x, 0, joy.x - (slot.left + slot.width));
          const dy = Math.max(slot.top - joy.y, 0, joy.y - (slot.top + slot.height));
          expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(124 - 0.01);
          const deg = ((Math.atan2(-cy, cx) * 180) / Math.PI + 360) % 360;
          expect(deg).toBeCloseTo(FAN_ANGLES[k], 0);
        }
        const { sneak, interact, attack } = a;
        expect(attack.width * attack.height).toBeGreaterThan(interact.width * interact.height);
        expect(interact.width * interact.height).toBeGreaterThan(sneak.width * sneak.height);
        const overlap = (p: typeof sneak, q: typeof sneak) =>
          !(p.left + p.width + gap <= q.left || q.left + q.width + gap <= p.left
            || p.top + p.height + gap <= q.top || q.top + q.height + gap <= p.top);
        expect(overlap(sneak, interact)).toBe(false);
        expect(overlap(sneak, attack)).toBe(false);
        expect(overlap(interact, attack)).toBe(false);
        // 三个按钮中心都高于摇杆中心，且靠内一侧是攻击。
        expect(attack.left + attack.width / 2).toBeLessThan(sneak.left + sneak.width / 2);
        expect(interact.left + interact.width / 2).toBeLessThan(sneak.left + sneak.width / 2);
      });
    }
  }

  it('扇形下轮盘与按键同在操作手一侧，与 HUD 盒内锚点重合；另一侧留给观察', () => {
    const width = 720;
    const height = 1558;
    for (const controls of [fanDefault, fanLeft]) {
      const slots = actionLayout(controls, 85, 13, false);
      const zone = stickArea(controls, width, height, { top: 0, bottom: 0, left: 0, right: 0 }, slots.width, 96);
      const containerX = controls.hand === 'right' ? width - HUD_INSET - slots.width : HUD_INSET;
      const containerY = height - HUD_INSET - slots.height;
      const expected = controls.hand === 'right'
        ? { x: width - 152, y: height - 190 }
        : { x: 152, y: height - 190 };
      expect(zone.scale).toBe(1);
      expect(zone.home.x).toBeCloseTo(expected.x, 5);
      expect(zone.home.y).toBeCloseTo(expected.y, 5);
      const joy = controls.hand === 'right'
        ? { x: containerX + slots.width - JOY_EDGE, y: containerY + slots.height - JOY_BOTTOM }
        : { x: containerX + JOY_EDGE, y: containerY + slots.height - JOY_BOTTOM };
      expect(joy.x).toBeCloseTo(zone.home.x, 5);
      expect(joy.y).toBeCloseTo(zone.home.y, 5);
      // 固定摇杆的认领区在操作手一侧，观察空白侧不归摇杆。
      const stickX = controls.hand === 'right' ? 688 : 32;
      const lookSideX = controls.hand === 'right' ? 32 : 688;
      expect(zone.accepts({ x: stickX, y: 1480 })).toBe(true);
      expect(zone.accepts({ x: lookSideX, y: 1480 })).toBe(false);
    }
  });

  it('非零安全区下扇形摇杆仍按安全边定位且不偏移图形', () => {
    const safe = { top: 85, bottom: 60, left: 8, right: 12 };
    for (const controls of [fanDefault, fanLeft]) {
      const slots = actionLayout(controls, 92, 14, false);
      const zone = stickArea(controls, 720, 1558, safe, slots.width, 96);
      const expectedX = controls.hand === 'right' ? 720 - safe.right - 152 : safe.left + 152;
      expect(zone.home.x).toBeCloseTo(expectedX, 5);
      expect(zone.home.y).toBeCloseTo(1558 - safe.bottom - 190, 5);
      expect(zone.scale).toBe(1);
    }
  });

  it('扇形教程镜像移动与观察方向', () => {
    expect(tutorialTip('kitchen.controls', true, 'right', 'fan').lines[0]).toContain('右手推摇杆');
    expect(tutorialTip('kitchen.controls', true, 'right', 'fan').lines[1]).toMatch(/两侧空白滑动转向/);
    expect(tutorialTip('kitchen.controls', false, 'right', 'fan').lines[1]).toMatch(/两侧空白拖鼠标转向/);
    expect(tutorialTip('kitchen.controls', true, 'left', 'fan').lines[0]).toContain('左手推摇杆');
    expect(tutorialTip('kitchen.controls', true, 'left', 'fan').lines[1]).toMatch(/两侧空白滑动转向/);
    expect(tutorialTip('kitchen.controls', false, 'left', 'fan').lines[1]).toMatch(/两侧空白拖鼠标转向/);
  });
});

  it('扇形操作盒原点与摇杆锚点共用安全区规则', () => {
    const safe = { top: 85, bottom: 60, left: 8, right: 12 };
    const width = 720;
    const height = 1558;
    const fanDefault = { ...defaults, layout: 'fan' } as const;
    const fanLeft = { ...alternative, layout: 'fan' } as const;
    for (const controls of [fanDefault, fanLeft]) {
      const slots = actionLayout(controls, 92, 14, false);
      const origin = actionBoxOrigin(controls, slots.width, slots.height, width, height, safe);
      const zone = stickArea(controls, width, height, safe, slots.width, 96);
      const expectedWheel = controls.hand === 'right'
        ? { x: width - safe.right - 152, y: height - safe.bottom - 190 }
        : { x: safe.left + 152, y: height - safe.bottom - 190 };
      // 盒原点的锚点：右手 `left + width - 128`，左手 `left + 128`。
      const boxWheel = {
        x: controls.hand === 'left' ? origin.left + 128 : origin.left + slots.width - 128,
        y: origin.top + slots.height - 166,
      };
      expect(boxWheel.x).toBeCloseTo(expectedWheel.x, 5);
      expect(boxWheel.y).toBeCloseTo(expectedWheel.y, 5);
      expect(boxWheel.x).toBeCloseTo(zone.home.x, 5);
      expect(boxWheel.y).toBeCloseTo(zone.home.y, 5);
      expect(origin.left + slots.width).toBeLessThanOrEqual(width - safe.right - 24 + 0.01);
      expect(origin.top + slots.height).toBeLessThanOrEqual(height - safe.bottom - 24 + 0.01);
    }
  });

describe('单手扇形接线（源码级）', () => {
  const settingsUi = readFileSync('src/ui/control-settings.ts', 'utf8');
  const kitchenHud = readFileSync('src/ui/ch01-kitchen-hud.ts', 'utf8');
  const dormHud = readFileSync('src/ui/ch01-hud.ts', 'utf8');
  const kitchen = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
  const exploreBase = readFileSync('src/explore/explore-scene.ts', 'utf8');
  const kitchenAll = `${kitchen}\n${exploreBase}`;
  const dorm = readFileSync('src/scenes/ch01-dorm-scene.ts', 'utf8');
  const joystick = readFileSync('src/ui/joystick.ts', 'utf8');

  it('设置页有三个布局选项，扇形下摇杆显示固定且浮动禁用', () => {
    expect(settingsUi).toContain("['fan', '单手扇形']");
    expect(settingsUi).toContain('name: `control-${value}`');
    expect(settingsUi).toContain("controls.layout === 'fan' && value === 'floating'");
    expect(settingsUi).toContain('单手扇形固定轮盘，切回后恢复原摇杆');
    expect(settingsUi).toContain('单手扇形：轮盘与按键同在操作手一侧');
    expect(settingsUi).toContain('两侧空白观察');
  });

  it('御膳房三键与寝室仅交互共用扇形几何，隐藏攻击保留同矩形占位', () => {
    expect(kitchenHud).toContain("'right-fan': render, 'left-fan': render");
    expect(kitchenHud).toContain('HUD_EDGE_INSET');
    expect(kitchenHud).toContain("position: 'absolute', ...slots.attack");
    expect(dormHud).toContain('export function dormFanLayout');
    expect(dormHud).toContain('buildInteractButton(model, fan.slots.interact)');
    expect(dormHud).toContain("'left-fan': render, 'right-fan': render");
    expect(dorm).toContain('dormFanLayout(controls)?.width ?? INTERACT_BUTTON_WIDTH');
  });

  it('扇形摇杆固定、观察换到另一侧，调试快照暴露生效布局', () => {
    expect(joystick).toContain('effectiveStick(this.controls)');
    expect(kitchen).toContain("if (controls.layout === 'fan') return 'both'");
    expect(kitchen).toContain('layout: controls.layout,');
    expect(kitchen).toContain('stickMode: effectiveStick(controls),');
    expect(kitchen).toContain('lookSide: this.lookSide,');
  });

  it('安全区重排后轮盘跟盒底同心，按钮（含禁用/隐藏占位）优先于摇杆命中', () => {
    expect(joystick).toContain('scene.events.on(Phaser.Scenes.Events.UPDATE, this.syncLayout, this)');
    expect(joystick).toContain('private syncLayout(): void');
    expect(joystick).toContain('private captureLayoutNumbers(): void');
    expect(joystick).not.toMatch(/private syncLayout\(\): void \{[^}]*this\.area\(\)/s);
    expect(joystick).toContain('this.captureLayoutNumbers();');
    expect(joystick).toContain('private onActionRect(point: MapPoint): boolean');
    expect(joystick).toContain('if (this.onActionRect(point)) return false;');
    expect(kitchenAll).toContain('actionBoxOrigin(');
    expect(kitchenAll).toContain('return [slots.sneak, slots.attack, slots.interact].map');
    expect(dorm).toContain('const slot = fan.slots.interact;');
    expect(joystick).toContain('this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.syncLayout, this)');
  });
});
