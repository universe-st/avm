import { describe, expect, it } from 'vitest';
import {
  autoAdvanceDelay,
  hasSeenTutorial,
  markTutorialSeen,
  parseSettings,
  resetPreviewSeenTutorials,
  settings,
  textSpeedFactor,
  type GameSettings,
} from '../src/app/settings';

describe('设置解析（旧存档兼容）', () => {
  it('空/损坏数据回退默认值', () => {
    const defaults = parseSettings(null);
    expect(defaults).toEqual({
      haptics: false, largeText: false, colorAssist: false, dormHints: true, shake: 'normal', autoSpeed: 'normal',
      controls: { layout: 'column', hand: 'right', stick: 'fixed', preselectTarget: false, doubleTapAttack: false, sensitivity: 'normal', battleSpeed: 1 },
      bgm: 0.6,
      sfx: 0.8,
      muted: false,
      textSpeed: 'normal',
      autoAdvance: false,
      motion: 'system',
      seenBattles: [],
      readStory: [],
      seenTutorials: [],
    });
    expect(parseSettings('not json')).toEqual(defaults);
    expect(parseSettings('null')).toEqual(defaults);
    expect(parseSettings('[]')).toEqual(defaults);
  });

  it('旧版只有音量字段时补齐新字段', () => {
    const parsed = parseSettings(JSON.stringify({ bgm: 0.2, sfx: 0.4, muted: true }));
    expect(parsed).toEqual({
      haptics: false, largeText: false, colorAssist: false, dormHints: true, shake: 'normal', autoSpeed: 'normal',
      controls: { layout: 'column', hand: 'right', stick: 'fixed', preselectTarget: false, doubleTapAttack: false, sensitivity: 'normal', battleSpeed: 1 },
      bgm: 0.2,
      sfx: 0.4,
      muted: true,
      textSpeed: 'normal',
      autoAdvance: false,
      motion: 'system',
      seenBattles: [],
      readStory: [],
      seenTutorials: [],
    });
  });

  it('非法枚举/越界数值被归一化', () => {
    const parsed = parseSettings(
      JSON.stringify({
        bgm: 3,
        sfx: -2,
        muted: 'yes',
        textSpeed: 'turbo',
        autoAdvance: 1,
        motion: 'less',
      }),
    );
    expect(parsed.bgm).toBe(1);
    expect(parsed.sfx).toBe(0);
    expect(parsed.muted).toBe(false);
    expect(parsed.textSpeed).toBe('normal');
    expect(parsed.autoAdvance).toBe(false);
    expect(parsed.motion).toBe('system');
  });

  it('保留合法的新字段', () => {
    const settings: GameSettings = {
      haptics: true, largeText: false, colorAssist: false, dormHints: true, shake: 'normal', autoSpeed: 'normal',
      controls: { layout: 'column', hand: 'right', stick: 'fixed', preselectTarget: false, doubleTapAttack: false, sensitivity: 'normal', battleSpeed: 1 },
      bgm: 0.1,
      sfx: 0.9,
      muted: false,
      textSpeed: 'instant',
      autoAdvance: true,
      motion: 'reduced',
      seenBattles: [],
      readStory: [],
      seenTutorials: ['dorm.quests', 'kitchen.controls'],
    };
    expect(parseSettings(JSON.stringify(settings))).toEqual(settings);
  });

  it('已读教程表只留已知 id、去重（旧版没有这个字段时是空数组）', () => {
    const parsed = parseSettings(
      JSON.stringify({
        seenTutorials: ['dorm.quests', 'dorm.quests', 'not-a-tutorial', 42, null, 'battle.kitchen'],
      }),
    );
    expect(parsed.seenTutorials).toEqual(['dorm.quests', 'battle.kitchen']);
    expect(parseSettings(JSON.stringify({ seenTutorials: 'dorm.quests' })).seenTutorials).toEqual([]);
  });
});

describe('新手指引已读表', () => {
  it('旧设备的说明卡不算操作完成，保留其余偏好；新版完成记录可跨会话恢复', () => {
    const old = { seenTutorials: ['dorm.move', 'kitchen.controls'], muted: true, dormHints: false };
    expect(parseSettings(JSON.stringify(old), 'device')).toMatchObject({ muted: true, dormHints: false, seenTutorials: [] });
    const done = ['dorm.move', 'kitchen.look', 'menu.skills'];
    const raw = JSON.stringify({ guideVersion: 2, seenTutorials: [...done, 'menu.invalid', ...done] });
    expect(parseSettings(raw, 'device').seenTutorials).toEqual(done);
  });

  it('写盘路径：mark 之后 has 为真，且不重复堆同一条', () => {
    resetPreviewSeenTutorials();
    const before = settings.seenTutorials.length;
    expect(hasSeenTutorial('dorm.menu')).toBe(false);
    markTutorialSeen('dorm.menu');
    expect(hasSeenTutorial('dorm.menu')).toBe(true);
    markTutorialSeen('dorm.menu');
    expect(settings.seenTutorials.filter((id) => id === 'dorm.menu')).toHaveLength(1);
    expect(settings.seenTutorials.length).toBe(before + 1);
    // 收尾：别把这条留给其它用例。
    settings.seenTutorials = settings.seenTutorials.filter((id) => id !== 'dorm.menu');
  });

  it('预览模式只写内存：设置里的已读表一个字不动', () => {
    resetPreviewSeenTutorials();
    const before = [...settings.seenTutorials];
    markTutorialSeen('battle.kitchen', { preview: true });
    expect(hasSeenTutorial('battle.kitchen', true)).toBe(true);
    expect(hasSeenTutorial('battle.kitchen')).toBe(false);
    expect(settings.seenTutorials).toEqual(before);
    resetPreviewSeenTutorials();
    expect(hasSeenTutorial('battle.kitchen')).toBe(false);
  });

  it('battle.minerInfiltration 是合法设备级引导：跨会话保留、预览只进内存、旧档不丢', () => {
    const raw = JSON.stringify({ guideVersion: 2, seenTutorials: ['battle.minerInfiltration'] });
    expect(parseSettings(raw, 'device').seenTutorials).toEqual(['battle.minerInfiltration']);
    resetPreviewSeenTutorials();
    const before = [...settings.seenTutorials];
    markTutorialSeen('battle.minerInfiltration', { preview: true });
    expect(hasSeenTutorial('battle.minerInfiltration', true)).toBe(true);
    expect(settings.seenTutorials).toEqual(before);
    resetPreviewSeenTutorials();
    // 设备级记录（非预览）：写入后 has 为真且只留一条，最后收尾恢复。
    markTutorialSeen('battle.minerInfiltration');
    markTutorialSeen('battle.minerInfiltration');
    expect(settings.seenTutorials.filter((id) => id === 'battle.minerInfiltration')).toHaveLength(1);
    settings.seenTutorials = settings.seenTutorials.filter((id) => id !== 'battle.minerInfiltration');
  });
});

describe('逐字与自动播放节奏', () => {
  it('速度倍率单调递增', () => {
    expect(textSpeedFactor('slow')).toBeGreaterThan(textSpeedFactor('normal'));
    expect(textSpeedFactor('normal')).toBeGreaterThan(textSpeedFactor('fast'));
    expect(textSpeedFactor('fast')).toBeGreaterThan(textSpeedFactor('instant'));
    expect(textSpeedFactor('instant')).toBe(0);
  });

  it('自动播放停留随字数增长但夹在区间内', () => {
    const short = autoAdvanceDelay(2, 'normal');
    const medium = autoAdvanceDelay(30, 'normal');
    const long = autoAdvanceDelay(400, 'normal');
    expect(short).toBeGreaterThanOrEqual(950);
    expect(medium).toBeGreaterThan(short);
    expect(long).toBeLessThanOrEqual(2900);
    expect(autoAdvanceDelay(30, 'slow')).toBeGreaterThan(medium);
    expect(autoAdvanceDelay(30, 'fast')).toBeLessThan(medium);
    // 立即显示时也要留出阅读时间，不能是 0
    expect(autoAdvanceDelay(30, 'instant')).toBeGreaterThan(400);
  });
});
