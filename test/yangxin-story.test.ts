import { describe, expect, it } from 'vitest';
import { storySequenceFeature as feature, type SequencePresentation } from '../src/explore/features/story-sequence';
import type { FeatureContext, FeatureStage } from '../src/explore/types';
import { YANGXIN_SEQUENCE_CONFIG as data, YANGXIN_STORY } from '../src/maps/ch01-yangxin/story';
import { YANGXIN_LINES } from '../src/story/ch01-yangxin';
import { portraitForSpeaker } from '../src/story/portraits';
import type { DialogueLine } from '../src/story/dialogue';

/** 使用真实 feature 和地图数据，替换 Phaser 表现端；延迟回调保留以模拟重入。 */
function fixture(phase = '') {
  const state = new Map<string, unknown>();
  const sequence: string[] = [];
  const speech: (readonly DialogueLine[])[] = [];
  const choices: string[] = [];
  const battles: string[] = [];
  const position = { x: 20.5 * 96, y: 52.5 * 96 };
  let locked = false;
  let failed = false;
  let form = true;
  let done: (skipped: boolean) => void = () => { throw Error('未对话'); };
  let pick: (id: string) => void = () => { throw Error('无选项'); };
  let movie: () => void = () => { throw Error('未播放'); };
  const view: SequencePresentation = {
    choose(c, cb) { choices.push(c.title); pick = cb; },
    video(v, cb) { sequence.push(v.key); movie = cb; },
    cue(c) { if (c.form !== undefined) form = c.form; },
    finish() { sequence.push('finish'); }, destroy() { sequence.push('destroy'); },
    wait(_ms, cb) { cb(); }, debug() { return null; },
  };
  const stage: Partial<FeatureStage> = {
    presentSequence: () => view, busy: () => locked, isAlive: () => true,
    preview: !!phase, previewPhase: phase,
    dialogue(lines, cb, onLine) {
      if (failed) return false;
      speech.push(lines); done = cb;
      lines.forEach((_, i) => onLine?.(i));
      return true;
    },
    lock(on) { locked = on; }, setForm(on) { form = on; },
    room: { origin: { x: 0, y: 0 }, tileSize: 96 } as FeatureStage['room'],
    player: { position } as FeatureStage['player'],
  };
  const ctx: FeatureContext = {
    mapId: 'test', sceneKey: 'test' as FeatureContext['sceneKey'], stage: stage as FeatureStage,
    points: { eavesdrop: { x: 32.5 * 96, y: 31.5 * 96 } }, actors: {}, state,
    world: { playScript() {}, notify() {}, setFlag() {},
      requestBattle(id) { expect(locked).toBe(false); expect(form).toBe(false); battles.push(id); },
      teleport(id) { sequence.push(id); },
    },
  };
  const runtime = feature.create(ctx, feature.parseConfig(data));
  const update = () => runtime.update!(16);
  function court() { position.y = 19.5 * 96; state.set('openingSeen', true); update(); }
  return { state, sequence, speech, choices, battles, position, runtime, update, court,
    get done() { return done; }, get pick() { return pick; }, get movie() { return movie; },
    get locked() { return locked; }, set fail(value: boolean) { failed = value; } };
}

describe('养心殿 1-A～5-B · 通用剧本链', () => {
  it.each([null, {}, { sequences: [] }, { sequences: [{ id: 'a', steps: [] }] },
    { sequences: [{ id: 'b', steps: [{ lines: [{ text: '假' }], cues: { 2: {} } }] }] },
    { sequences: [{ id: 'a', steps: [{ choice: { title: 'x', items: [] } }] }] },
  ])('拒绝损坏配置 %#', input => { expect(() => feature.parseConfig(input)).toThrow(); });

  it('全说话人有立绘；入庭前不泄露真身，不播导演说明', () => {
    for (const script of Object.values(YANGXIN_STORY.scripts)) for (const beat of script.beats) {
      if (!('line' in beat)) throw Error('台词表混入演出');
      if (beat.line.speaker) expect(portraitForSpeaker(beat.line.speaker)).toBeTruthy();
      expect(beat.line.text).not.toMatch(/无论选哪个|梦域重置|锚点|\*\*/);
      if (script.id !== 'warning' && script.id !== 'fight') expect(beat.line.text).not.toContain('精英');
    }
  });
  it('开场启动失败不标记；下帧可重试，跳过生效且不重复', () => {
    const t = fixture(); t.fail = true; t.update();
    expect(t.state.has('openingSeen')).toBe(false); expect(t.locked).toBe(false);
    t.fail = false; t.update(); t.done(true); t.update();
    expect(t.speech).toEqual([YANGXIN_LINES.opening]); expect(t.state.get('openingSeen')).toBe(true);
  });
  it('偷听仅一次、漏窗回看简版，侧廊不锁主线，查验跳过必回安全点', () => {
    const t = fixture(); t.update(); t.done(true);
    Object.assign(t.position, { x: 32.5 * 96, y: 31.5 * 96 }); t.update(); t.done(false); t.update();
    expect(t.speech.at(-1)).toBe(YANGXIN_LINES.eavesdrop); expect(t.locked).toBe(false);
    for (const id of ['box', 'menu', 'peek', 'peek']) {
      t.runtime.actions!().find(a => a.id === id)!.invoke(); t.done(false);
    }
    expect(t.speech.at(-1)).toBe(YANGXIN_LINES.peekAgain);
    expect(t.runtime.signal!('scrutiny')).toBe(true); t.done(true);
    expect(t.sequence.at(-1)).toBe('safe');
    for (const id of ['eavesdropSeen', 'boxSeen', 'menuSeen', 'peekSeen']) expect(t.state.get(id)).toBe(true);
  });
  it('第 20 行可搜刮，19 行才触发；跳过直接进战一次', () => {
    const t = fixture(); t.state.set('openingSeen', true); t.position.y = 20.1 * 96; t.update();
    expect(t.speech).toHaveLength(0); t.court(); t.done(true); t.done(true);
    expect(t.battles).toEqual(['chu']); expect(t.state.get('courtyardDone')).toBe(true);
    t.update(); expect(t.battles).toEqual(['chu']);
  });
  it('演出结束后切场失败或进程中断，重进直接重试战斗交接', () => {
    const t = fixture(); t.state.set('courtyardDone', true); t.court(); t.update();
    expect(t.speech).toHaveLength(0); expect(t.battles).toEqual(['chu']);
  });
  it.each([['letter', 'burger'], ['letter', 'crispy'], ['grievance', 'burger'], ['grievance', 'crispy']] as const)(
    '两轮 %s + %s、确认、视频和重复回调', (first, second) => {
      const t = fixture(); t.court(); t.done(false);
      const choose = t.pick; choose(first); choose(first);
      expect(t.speech.at(-1)).toBe(YANGXIN_LINES[first]); t.done(false);
      expect(t.speech.at(-1)).toBe(YANGXIN_LINES.promise); t.done(false); t.pick(second);
      expect(t.speech.at(-1)).toBe(YANGXIN_LINES.chicken); t.done(false); t.done(false); t.pick('draw');
      expect(t.choices).toHaveLength(3); t.done(false); t.done(false);
      expect(t.sequence).toEqual(['video.ch01.yangxin']); t.movie(); t.movie();
      expect(t.speech.at(-1)).toBe(YANGXIN_LINES.fight); expect(t.battles).toHaveLength(0);
      t.done(false); expect(t.battles).toEqual(['chu']); expect(t.locked).toBe(false);
    });
  it('预览 CG 无需重新跑剧情；销毁后忽略过期视频回调', () => {
    const t = fixture('cg'); t.court(); t.runtime.destroy!(); t.runtime.destroy!(); t.movie();
    expect(t.sequence).toEqual(['video.ch01.yangxin', 'destroy']);
    expect(t.speech).toHaveLength(0); expect(t.battles).toHaveLength(0);
  });
});
