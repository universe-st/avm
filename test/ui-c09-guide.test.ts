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
  it('等待与中断不记已学：真实移动 → 读完任务 → 靠近并交互', () => {
    const { guide, create, seen } = setup();
    expect(guide.next(false, false)).toBe('dorm.move');
    expect(dormHint('dorm.move', true)).toContain('摇杆');
    expect(dormHint('dorm.move', false)).toContain('WASD');
    expect(seen.size).toBe(0);
    guide.move();
    expect(guide.next(false, true)).toBe('dorm.quests');
    expect(create().next(false, false)).toBe('dorm.quests');
    expect([...seen]).toEqual(['dorm.move']);
    expect(dormHint('quest.detail', false, false)).not.toContain('已自动追踪');
    guide.complete('quest.detail');
    expect(guide.next(false, false)).toBeNull();
    expect(guide.next(false, true)).toBe('dorm.zheng');
    expect(create().next(false, true)).toBe('dorm.zheng');
    guide.complete('dorm.zheng');
    expect(create().next(false, true)).toBeNull();
  });
  it('确认打开准备菜单才完成，空背包与初始库存不消耗拾取教学', () => {
    const { guide, seen } = setup();
    expect(guide.next(true, false)).toBe('dorm.menu');
    expect(guide.item(previewRun())).toBeUndefined();
    expect(seen.size).toBe(0);
    guide.complete('dorm.menu');
    expect(guide.next(true, false)).toBeNull();
    expect([...seen]).toEqual(['dorm.menu']);
  });
  it('首次打开物品提示最近新增行，未代看代用，旧档和重复领取无差量', () => {
    const { guide, seen } = setup();
    const old = grantPrepLoot(previewRun(), 'bed');
    const run = grantPrepLoot(old, 'desk');
    guide.loot(run, old);
    expect(guide.next(true, false)).toBe('dorm.loot');
    expect(guide.item(run)).toBe('bun');
    guide.complete('dorm.loot');
    expect(guide.next(true, false)).toBeNull();
    expect(guide.item(run)).toBe('bun');
    expect(guide.item(markItemSeen(run, 'bun'))).toBeUndefined();
    seen.add('dorm.inspect');
    expect(guide.item(run)).toBeUndefined();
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
      expect(guide.next(false, false)).toBe('dorm.quests');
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
