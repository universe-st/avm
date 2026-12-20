import { afterEach, describe, expect, it } from 'vitest';
import {
  controlSettings, parseSettings, resetSettings, resolveReducedMotion, settings, usePreviewSettings,
} from '../src/app/settings';

const device = settings;
const original = JSON.stringify(device);

afterEach(() => {
  resetSettings(true);
  usePreviewSettings(false);
  Object.assign(device, parseSettings(original));
});

describe('C06 暂停和标题设置', () => {
  it('旧版三个操作偏好保留，后加的战斗选项各自补默认值', () => {
    const raw = { layout: 'arc', hand: 'left', stick: 'floating' };
    expect(parseSettings(JSON.stringify({ controls: raw })).controls).toEqual({
      ...raw, sensitivity: 'normal', battleSpeed: 1, preselectTarget: false, doubleTapAttack: false,
    });
  });

  it('跨舞台预览共享声音、动效、剧情和操作，回正式标题切回设备原对象', () => {
    usePreviewSettings(true);
    Object.assign(settings, { muted: true, motion: 'reduced', textSpeed: 'fast', autoAdvance: true });
    settings.controls.hand = 'left';
    expect(resolveReducedMotion()).toBe(true);
    expect(controlSettings(true).hand).toBe('left');
    usePreviewSettings(false);
    expect(settings).toBe(device);
    expect(JSON.stringify(settings)).toBe(original);
    usePreviewSettings(true);
    expect(settings).toMatchObject({ muted: true, motion: 'reduced', textSpeed: 'fast', autoAdvance: true });
  });

  it('回到正式界面后修改设备设置，再进预览会读取最新设备值', () => {
    usePreviewSettings(true);
    settings.bgm = 0.2;
    usePreviewSettings(false);
    device.bgm = 0;
    device.muted = true;
    usePreviewSettings(true);
    expect(settings.bgm).toBe(0);
    expect(settings.muted).toBe(true);
  });

  it.each([true, false])('恢复默认保留已读、战斗历史和控制对象，preview=%s', preview => {
    usePreviewSettings(preview);
    const controls = controlSettings(preview);
    controls.battleSpeed = 2;
    settings.bgm = 0;
    settings.seenTutorials = ['dorm.menu'];
    settings.seenBattles = ['battle.kitchen'];
    resetSettings(preview);
    expect(settings.controls).toBe(controls);
    expect(settings).toEqual({ ...parseSettings(null), seenTutorials: ['dorm.menu'], seenBattles: ['battle.kitchen'] });
    if (preview) expect(JSON.stringify(device)).toBe(original);
  });
});
