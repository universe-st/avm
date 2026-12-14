import { describe, expect, it, vi } from 'vitest';
import { PLAY_TIME_KEY, PlayClock } from '../src/app/play-time';
import { createSaveData, parseSave, serializeSave } from '../src/app/save/schema';
import { writeSlot } from '../src/app/save/save-store';
import { formatPlayTime } from '../src/ui/save-slot-model';

function fixture() {
  let now = 0;
  const disk = new Map<string, string>();
  const storage = {
    getItem: (key: string) => disk.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => { disk.set(key, value); }),
    removeItem: (key: string) => { disk.delete(key); },
  };
  const create = () => new PlayClock(() => now, storage);
  return { create, clock: create(), storage, disk, advance: (ms: number) => { now += ms; } };
}

const base = createSaveData({
  module: 'ch01Dorm', slot: 1, objective: '叫醒郑卿', player: { x: 12, y: 34, facing: 'down' },
  dorm: { talkedZheng: false, phoneFound: false }, bgmId: null, now: 123456789,
});

describe('C05 周目时长', () => {
  it('多层加载、菜单、后台交叠，只在全部解除后计时，分段不丢小数', () => {
    const { clock, advance, storage } = fixture();
    clock.begin({ playTimeMs: 0 });
    advance(100.75);
    const gate = clock.hold(), menu = clock.hold();
    clock.block('hidden', true);
    clock.block('cordova', true);
    advance(2000);
    gate(); gate(); menu();
    clock.block('hidden', false);
    advance(3000);
    clock.block('cordova', false);
    advance(0.75);
    expect(clock.snapshot()).toEqual({ playTimeMs: 101 });
    for (let i = 0; i < 120; i++) { advance(10); clock.snapshot(); }
    expect(clock.snapshot().playTimeMs).toBe(1301);
    expect(storage.setItem).toHaveBeenCalledTimes(2);
    clock.checkpoint();
    expect(storage.setItem).toHaveBeenCalledTimes(3);
  });

  it('标题、舞台预览和旧回调不增加时长，不写盘，继续与重启沿用周目', () => {
    const { clock, advance, create, storage } = fixture();
    clock.begin({ playTimeMs: 1200 });
    advance(900);
    const release = clock.hold();
    clock.leave(); release();
    storage.setItem.mockClear();
    const previewMenu = clock.hold();
    advance(60000); previewMenu(); clock.checkpoint(); clock.flush();
    expect(storage.setItem).not.toHaveBeenCalled();
    clock.begin(); advance(500);
    expect(clock.snapshot().playTimeMs).toBe(2600);
    clock.block('page', true);
    const next = create(); next.begin();
    expect(next.snapshot()).toEqual({ playTimeMs: 2600 });
    next.begin({ playTimeMs: 0 });
    expect(next.snapshot()).toEqual({ playTimeMs: 0 });
  });

  it('真实三槽独立冻结，恢复较早槽再存，写失败不改变旧槽或周目', () => {
    const { clock, advance, disk, storage } = fixture();
    clock.begin({ playTimeMs: 0 });
    for (const slot of [1, 2, 3] as const) {
      advance(1300);
      expect(writeSlot({ ...base, slot, ...clock.snapshot() }, { storage }).ok).toBe(true);
    }
    const rows = [1, 2, 3].map(i => parseSave(disk.get(`avm.save.v1.slot${i}`)!));
    expect(rows.map(row => row.ok && row.save.playTimeMs)).toEqual([1300, 2600, 3900]);
    const row = rows[0]!;
    if (!row.ok) throw Error(row.reason);
    clock.begin(row.save); advance(17);
    const before = new Map(disk);
    storage.setItem.mockImplementation(() => { throw { name: 'QuotaExceededError' }; });
    const result = writeSlot({ ...base, ...clock.snapshot() }, { storage });
    expect(result).toMatchObject({ ok: false, reason: 'quota' });
    clock.flush(); advance(10);
    expect(clock.snapshot().playTimeMs).toBe(1327);
    expect(disk).toEqual(before);
  });

  it('未知、非法时长不破坏 v1，后续保存保留历史不完整标记', () => {
    const { clock, disk, advance } = fixture();
    disk.set(PLAY_TIME_KEY, '{'); clock.begin();
    expect(formatPlayTime(base)).toBe('游玩时长未记录');
    for (const playTimeMs of [undefined, null, '123', -1, 1.2, 1e25]) {
      const parsed = parseSave(JSON.stringify({ ...base, playTimeMs, partialPlayTime: true }));
      expect(parsed).toEqual({ ok: true, save: base });
    }
    clock.begin(base); advance(3723999);
    const parsed = parseSave(serializeSave({ ...base, ...clock.snapshot() }));
    expect(parsed.ok && formatPlayTime(parsed.save)).toBe('计时以来 01:02:03');
    expect(formatPlayTime({ playTimeMs: 360001000 })).toBe('累计游玩 100:00:01');
  });
});
