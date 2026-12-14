import { describe, expect, it, vi } from 'vitest';
import type { MVVMPlugin } from '@phaser-mvvm/phaser';
import { hasReadStory, markStoryRead, parseSettings, settings } from '../src/app/settings';
import { storyId } from '../src/story/story-playback';
import { StoryControls } from '../src/ui/story-controls';

const actions = new Map<string, () => void>();
vi.mock('../src/theme/touch-layout', () => ({ TOUCH: null }));
vi.mock('../src/ui/card-kit', () => ({ cardHeader: vi.fn() }));
vi.mock('@phaser-mvvm/widgets/compose', () => {
  const build = (_: unknown, body: () => void) => body();
  return { Panel: build, Column: build, Row: build, Text: vi.fn(),
    Button: (name: string, button: { onClick: () => void }) => actions.set(name, button.onClick) };
});

function setup() {
  const open = vi.fn((build: () => void, options: { onClose: (reason?: string) => void }) => {
    build();
    return { close: options.onClose, widget: { setScrollFactor: vi.fn() } };
  });
  const mvvm = { modal: { top: null, open }, focus: {} } as unknown as MVVMPlugin;
  const story = new StoryControls();
  const skip = vi.fn();
  const resume = vi.fn();
  return { story, open, request: () => story.request(mvvm, skip, resume), skip, resume };
}

describe('C08b 剧情段控件', () => {
  it('已读跟随内容、场景和完整分支，旧设备设置兼容、去重、限长', () => {
    const id = storyId('ch01-dorm', ['甲', '乙']);
    expect(storyId('ch01-dorm', ['乙'])).not.toBe(id);
    expect(storyId('ch01-dorm', ['甲', '丙'])).not.toBe(id);
    expect(storyId('ch01-kitchen', ['甲', '乙'])).not.toBe(id);
    const data = (readStory: unknown) => parseSettings(JSON.stringify({ readStory })).readStory;
    expect(data([id, null, false, 'bad', id])).toEqual([id]);
    expect(data({})).toEqual([]);
    expect(data(Array.from({ length: 515 }, (_, i) => storyId('p', [i])))).toHaveLength(512);
  });
  it('确认只开一份，取消恢复，确认只收尾一次，跳过不登记已读', () => {
    const s = setup();
    s.story.begin('d', [1], true);
    s.story.toggle();
    expect(s.story.fast.value).toBe(false);
    s.request(); s.request();
    expect(s.open).toHaveBeenCalledTimes(1);
    expect(s.open.mock.calls[0]?.[1]).toMatchObject({ autoFocus: false, dismissible: true });
    expect(s.story.blocked).toBe(true);
    actions.get('继续阅读')?.();
    expect(s.resume).toHaveBeenCalledOnce();
    expect(s.skip).not.toHaveBeenCalled();
    s.request(); actions.get('确认跳过')?.(); actions.get('确认跳过')?.();
    s.story.complete(); // PalacePlayer.skip() 也会发 complete
    expect(s.skip).toHaveBeenCalledOnce();
    expect(hasReadStory(storyId('d', [1]), true)).toBe(false);
  });
  it('自然读完只记在预览副本，重读段可快进或直接跳过，换段复位', () => {
    const s = setup();
    const before = [...settings.readStory];
    s.story.begin('p', [2], true); s.story.complete();
    s.story.begin('p', [2], true); s.story.toggle();
    expect(s.story.due(159)).toBe(false);
    s.story.skipButton = { pressed: true };
    expect(s.story.due(1000)).toBe(false);
    s.story.skipButton = { pressed: false };
    expect(s.story.due(1)).toBe(true);
    s.request(); expect(s.skip).toHaveBeenCalledOnce();
    expect(s.open).not.toHaveBeenCalled();
    s.story.begin('p', [3], true);
    expect(s.story.read.value || s.story.fast.value).toBe(false);
    expect(settings.readStory).toEqual(before);
  });
  it('普通交互直接收尾，旧确认在重入后失效', () => {
    const s = setup();
    s.story.begin('k', [1], true); s.request();
    s.story.begin('k', [2], true, false);
    actions.get('确认跳过')?.();
    expect(s.skip).not.toHaveBeenCalled();
    expect(s.resume).not.toHaveBeenCalled();
    s.request(); expect(s.skip).toHaveBeenCalledOnce();
  });
  it('设备读完后再次加载仍可辨认，不改变 C07 的速度', () => {
    const id = storyId('ch01-dorm', [3]);
    const before = { ...settings };
    try {
      markStoryRead(id, false); markStoryRead(id, false);
      expect(parseSettings(JSON.stringify(settings))).toEqual({ ...before, readStory: [...before.readStory, id] });
    } finally { settings.readStory = before.readStory; }
  });
});
