import { describe, expect, it } from 'vitest';
import { DormGuide, DORM_STEPS, dormHint, guideItem, type DormStep } from '../src/story/dorm-guide';
import { addItem, grantPrepLoot, markItemSeen, previewRun } from '../src/rpg/run-state';
import { parseSettings, resetSettings, settings, usePreviewSettings } from '../src/app/settings';

function setup() {
  const seen = new Set<DormStep>();
  const create = () => new DormGuide(id => seen.has(id), id => seen.add(id));
  return { guide: create(), create, seen };
}

describe('C09 寝室操作引导', () => {
  it('移动引导按设备区分，实际移动后让位给任务，靠近郑卿后让位给交互', () => {
    const { guide, create } = setup();
    const move = guide.tick(16, false, false);
    expect(dormHint(move, true)).toContain('摇杆');
    expect(dormHint(move, false)).toContain('WASD');
    guide.move();
    expect(guide.tick(16, false, false)).toBe('dorm.quests');
    expect(guide.tick(16, false, true)).toBe('dorm.zheng');
    expect(guide.tick(16, false, false)).toBeNull();
    expect(guide.tick(16, false, true)).toBeNull();
    expect(create().tick(16, false, false)).toBeNull();
  });
  it('准备提示可自然消失，空背包与初始库存不消耗拾取教学', () => {
    const { guide, seen } = setup();
    expect(guide.tick(16, true, false)).toBe('dorm.menu');
    expect(guide.tick(8100, true, false)).toBeNull();
    expect(guide.inspect(previewRun())).toBe('');
    expect([...seen]).toEqual(['dorm.menu']);
  });
  it('首次打开物品提示最近新增行，未代看代用，旧档和重复领取无差量', () => {
    const { guide } = setup();
    const old = grantPrepLoot(previewRun(), 'bed');
    const run = grantPrepLoot(old, 'desk');
    guide.loot(run, old);
    expect(guide.tick(16, true, false)).toBe('dorm.loot');
    expect(guide.item(run)).toBe('bun');
    expect(guide.inspect(run)).toContain('喵仔小馒头');
    expect(guide.inspect(run)).toBe('');
    expect(run.flags['new.bun']).toBe(true);
    expect(guideItem(run, run)).toBeUndefined();
    expect(guideItem(markItemSeen(old, 'spicy'))).toBeUndefined();
    expect(guideItem(addItem(old, 'flour'), old)).toBe('flour');
  });
  it('可跳过和重开，预览和重置保留已学记录，重开只提示未学项', () => {
    const saved = JSON.stringify(settings);
    try {
      settings.dormHints = false;
      settings.seenTutorials = ['dorm.move'];
      expect(parseSettings(JSON.stringify(settings)).dormHints).toBe(false);
      usePreviewSettings(true);
      settings.dormHints = true;
      const guide = new DormGuide(id => settings.seenTutorials.includes(id), () => {});
      expect(guide.tick(16, false, false)).toBeNull();
      guide.move();
      expect(guide.tick(16, false, false)).toBe('dorm.quests');
      usePreviewSettings(false);
      expect(settings.dormHints).toBe(false);
      resetSettings();
      expect(settings.dormHints).toBe(true);
      expect(settings.seenTutorials).toEqual(['dorm.move']);
    } finally {
      usePreviewSettings(false);
      Object.assign(settings, parseSettings(saved));
    }
  });
  it('设备记录含短提示和回看，保留旧档并清洗无效项', () => {
    const ids = [...DORM_STEPS, 'battle.kitchen'];
    expect(parseSettings(JSON.stringify({ seenTutorials: [...ids, ...ids, 'dorm.invalid'] })).seenTutorials).toEqual(ids);
  });
});
