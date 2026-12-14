import { describe, expect, it } from 'vitest';
import { createSaveData, formatSavedAt, serializeSave, type SaveSlotId } from '../src/app/save/schema';
import { readAllSlots, slotKey } from '../src/app/save/save-store';
import { starterRun } from '../src/rpg/run-state';
import { latestReadableSlot, slotDetails } from '../src/ui/save-slot-model';

function raw(slot: SaveSlotId, now: number, kitchen = false) {
  const run = starterRun();
  return serializeSave(createSaveData({
    slot, now, module: kitchen ? 'ch01Kitchen' : 'ch01Dorm',
    objective: kitchen ? '摸清御膳房，找到通往前殿的路' : '叫醒郑卿',
    player: { x: 100, y: 200, facing: 'down' }, bgmId: null,
    dorm: { talkedZheng: kitchen, phoneFound: kitchen },
    ...(kitchen ? { run: { ...run, party: run.party.map(hero => ({ ...hero, level: 12 })) } } : {}),
  }));
}

function slots(first: string, second: string) {
  return readAllSlots({
    getItem: key => key === slotKey(1) ? first : key === slotKey(2) ? second : null,
    setItem: () => { throw Error('不应写盘'); },
    removeItem: () => { throw Error('不应删除'); },
  });
}

describe('C05 · 存档摘要', () => {
  it('读旧槽不补写 run，另一槽使用自己的等级与完整目标', () => {
    const rows = slots(raw(1, 0), raw(2, 100, true));
    expect(slotDetails(rows[0]!)).toMatchObject({ character: '周全 Lv.1', location: '第一章 · 第一节 · 寝室' });
    expect(rows[0]!.save?.run).toBeUndefined();
    expect(slotDetails(rows[1]!)).toEqual({
      character: '周全 Lv.12', location: '第一章 · 第二节 · 御膳房', module: 'ch01Kitchen',
      time: formatSavedAt(100), duration: '游玩时长未记录', task: '任务：摸清御膳房，找到通往前殿的路',
    });
  });
  it('同一分钟按毫秒分先后，同刻只标较小槽号，不改变顺序', () => {
    const rows = slots(raw(1, 100), raw(2, 101));
    expect(latestReadableSlot(rows)).toBe(2);
    expect(rows.map(row => row.slot)).toEqual([1, 2, 3]);
    expect(latestReadableSlot([...slots(raw(1, 0), raw(2, 0))].reverse())).toBe(1);
  });
  it('坏档、未知版本、空槽无摘要且不参与最近保存', () => {
    const rows = slots('{', '{"version":99,"savedAt":1000}');
    expect(rows.map(row => row.status)).toEqual(['corrupt', 'unsupported-version', 'empty']);
    expect(rows.map(slotDetails)).toEqual([null, null, null]);
    expect(latestReadableSlot(rows)).toBeNull();
    expect(latestReadableSlot(slots('{', raw(2, 0)))).toBe(2);
  });
});
