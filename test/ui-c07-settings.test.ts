import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  autoAdvanceDelay, parseSettings, resetSettings, settings, shakeCamera, usePreviewSettings,
} from '../src/app/settings';
import { kitchenMovement, STICK_DEADZONE, stickResponse } from '../src/map/core/kitchen-movement';

const original = JSON.stringify(settings);
afterEach(() => {
  vi.unstubAllGlobals();
  usePreviewSettings(false);
  Object.assign(settings, parseSettings(original));
});

describe('C07 设置', () => {
  it('旧速度只在读取时迁移，改变打字速度不再改变自动等待', () => {
    const old = parseSettings('{"textSpeed":"instant"}');
    expect(old.autoSpeed).toBe('fast');
    old.textSpeed = 'slow';
    expect(parseSettings(JSON.stringify(old)).autoSpeed).toBe('fast');
    expect(autoAdvanceDelay(19, old.autoSpeed)).toBe(765);
    expect(parseSettings('{"textSpeed":"slow"}').autoSpeed).toBe('slow');
    expect(parseSettings('{"autoSpeed":"instant","largeText":1,"shake":"no","colorAssist":"true","controls":{"sensitivity":3}}'))
      .toEqual(parseSettings(null));
  });

  it('重载保留五项，预览修改和重置保留历史且不写回设备', () => {
    const config = parseSettings('{"largeText":true,"shake":"off","colorAssist":true,"autoSpeed":"slow","controls":{"sensitivity":"high"}}');
    Object.assign(settings, config);
    expect(parseSettings(JSON.stringify(settings))).toEqual(config);
    usePreviewSettings(true);
    settings.seenTutorials = ['dorm.menu'];
    settings.controls.sensitivity = 'low';
    resetSettings(true);
    expect(settings).toEqual({ ...parseSettings(null), seenTutorials: ['dorm.menu'] });
    usePreviewSettings(false);
    expect(settings).toEqual(config);
  });

  it('正常、35% 与关闭震屏，系统减弱高于完整动效', () => {
    const camera = { shake: vi.fn() };
    for (const shake of ['normal', 'reduced', 'off'] as const) {
      settings.shake = shake;
      shakeCamera(camera, 120, 0.004);
    }
    settings.shake = 'normal';
    settings.motion = 'reduced';
    shakeCamera(camera, 120, 0.004);
    settings.motion = 'full';
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    shakeCamera(camera, 120, 0.004);
    expect(camera.shake.mock.calls).toEqual([[120, 0.004], [120, 0.0014]]);
  });

  it.each(['low', 'normal', 'high'] as const)('摇杆 %s 的死区、单调性、键盘和最高速度', sensitivity => {
    const move = (x: number) => kitchenMovement(0, 0, false, false, { x, y: 0 }, false, sensitivity);
    expect(move(STICK_DEADZONE).moving).toBe(false);
    expect(move(1)).toEqual(kitchenMovement(0, 0, false, false, { x: 1, y: 0 }));
    expect(kitchenMovement(1, 0, true, false, undefined, false, sensitivity)).toEqual(kitchenMovement(1, 0, true, false));
    for (let i = 1; i <= 100; i++) {
      expect(stickResponse(i / 100, sensitivity)).toBeGreaterThan(stickResponse((i - 1) / 100, sensitivity));
      expect(move(i / 100).speedScale).toBeGreaterThanOrEqual(move((i - 1) / 100).speedScale);
    }
  });
});
