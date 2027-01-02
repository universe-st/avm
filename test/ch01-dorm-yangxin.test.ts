import { describe, expect, it } from 'vitest';
import { continueDestination } from '../src/app/progress';
import { flowSnapshotFromSave } from '../src/app/save/restore-plan';
import { evaluateSaveAvailability } from '../src/app/save/save-availability';
import { createSaveData, parseSaveValue } from '../src/app/save/schema';
import { PORTRAIT_ASSET_KEYS } from '../src/assets/keys';
import { canStandAt, tileCenter } from '../src/map/core/room';
import { PLAYER_FOOT } from '../src/map/player-foot';
import { CH01_DORM_ROOM } from '../src/map/rooms/ch01-dorm';
import { dormQuestRows } from '../src/story/ch01-dorm';
import {
  DORM_BEDSIDE, DORM_BEDSIDE_WALK, DORM_DESK_LIGHT, DORM_DESK_SEAT,
  YANGXIN_DORM_BEDSIDE, YANGXIN_DORM_CARD, YANGXIN_DORM_REVIEW,
} from '../src/story/ch01-dorm-yangxin';
import { Ch01Flow, isCh01ResumeData } from '../src/story/ch01-flow';
import { planPerformance } from '../src/story/ch01-performance';
import { portraitForSpeaker } from '../src/story/portraits';

describe('第五节 · 暮色寝室', () => {
  it('小白灯位在桌上方，与床边站姿水平错开至少三格，坐姿垂直错开十格', () => {
    expect(DORM_BEDSIDE[0] - DORM_DESK_LIGHT[0]).toBeGreaterThanOrEqual(3);
    expect(DORM_DESK_SEAT[1] - DORM_DESK_LIGHT[1]).toBeGreaterThanOrEqual(10);
  });
  it.each([{ resume: 'afterYangxin' } as const, { previewPhase: 'afterYangxin' }])(
    '抽离/预览只进入复盘，不进金殿征召或首节结束卡：%o', options => {
      const flow = new Ch01Flow(options);
      expect(flow.start()).toEqual([
        { type: 'objective', text: YANGXIN_DORM_CARD.review },
        { type: 'dialogue', nodeId: 'afterYangxin', lines: YANGXIN_DORM_REVIEW },
      ]);
      expect(flow.start()).toEqual([]);
      expect(flow.beginPrep()).toEqual([]);
      expect(flow.nodeCompleted()).toEqual([{ type: 'objective', text: YANGXIN_DORM_CARD.rest }]);
      expect(flow.nodeCompleted()).toEqual([]);
      expect(flow.state).toMatchObject({ phase: 'yangxinDone', currentNode: null, phoneFound: true, talkedZheng: true });
      for (const id of ['phone', 'zheng', 'bed', 'desk']) expect(flow.interact(id)).toEqual([]);
      expect(dormQuestRows(flow.state.phase, flow.state)).toEqual([{ id: 'q.dorm.rest', status: 'done' }]);
    },
  );

  it('抽离中断重播复盘，已结束继续游戏直接落床边', () => {
    for (const [checkpoint, resume] of [['yangxin.after', 'afterYangxin'], ['yangxin.done', 'yangxinDone']] as const) {
      const route = continueDestination(checkpoint);
      expect(route.module).toBe('ch01Dorm');
      expect(isCh01ResumeData(route.data)).toBe(true);
      expect(route.data.resume).toBe(resume);
      const events = new Ch01Flow({ resume }).start();
      expect(events.some(e => e.type === 'dialogue')).toBe(resume === 'afterYangxin');
    }
  });

  it('现实存档回读保持第五节，不能回到准备或再开首节收集', () => {
    const parsed = parseSaveValue(createSaveData({
      slot: 1, module: 'ch01Dorm', checkpoint: 'yangxin.done', flags: { yangxinDone: true },
      objective: YANGXIN_DORM_CARD.rest, player: { x: 400, y: 360, facing: 'right' },
      dorm: { talkedZheng: true, phoneFound: true }, bgmId: 'ch01Dorm', now: 1,
    }));
    if (!parsed.ok) throw new Error(parsed.reason);
    expect(parsed.save.chapterLabel).toBe('第一章 · 第五节');
    const snapshot = flowSnapshotFromSave(parsed.save);
    if (!snapshot) throw new Error('missing dorm flow');
    const flow = new Ch01Flow({ resume: 'explore', snapshot });
    expect(flow.start()).toEqual([{ type: 'objective', text: YANGXIN_DORM_CARD.rest }]);
    expect(flow.state.phase).toBe('yangxinDone');
    const context = { module: 'ch01Dorm', preview: false, phase: flow.state.phase } as const;
    expect(evaluateSaveAvailability(context).allowed).toBe(true);
    for (const block of [{ preview: true }, { ended: true }, { phase: 'afterYangxin' }]) {
      expect(evaluateSaveAvailability({ ...context, ...block }).allowed).toBe(false);
    }
  });

  it('6-A～6-C 全部有对应立绘，只有梦话使用睡眠差分', () => {
    const lines = [...YANGXIN_DORM_REVIEW, ...YANGXIN_DORM_BEDSIDE];
    expect(lines).toHaveLength(20);
    for (const line of lines) {
      const portrait = portraitForSpeaker(line.speaker, line.role, line.portraitEmotion);
      expect(portrait?.key).toBeTruthy();
      expect(portrait?.key === PORTRAIT_ASSET_KEYS.zhengSleeping).toBe(line.speaker === '郑卿');
    }
    expect(YANGXIN_DORM_REVIEW.at(-1)?.text).toContain('脆皮鸡');
    expect(lines.at(-1)?.text).toContain('规矩');
    expect(lines.map(l => l.text).join('')).not.toMatch(/锚点|梦域重置|三次限制/);
  });

  it.each([false, true])('起身先于迈步，走位脚盒与床边落点可站，减动效=%s', reduced => {
    const steps = planPerformance(DORM_BEDSIDE_WALK, reduced);
    const stand = steps.find(s => s.step.kind === 'frame-sequence');
    const walk = steps.find(s => s.step.kind === 'walk');
    if (!stand || !walk) throw new Error('missing stand/walk');
    expect(stand.startAtMs + stand.durationMs).toBeLessThan(walk.startAtMs);
    expect(walk.step).toMatchObject({ to: DORM_BEDSIDE, facing: 'right' });
    const from = tileCenter(CH01_DORM_ROOM, ...DORM_DESK_SEAT);
    const to = tileCenter(CH01_DORM_ROOM, ...DORM_BEDSIDE);
    for (let i = 0; i <= 32; i++) {
      const point = { x: from.x + (to.x - from.x) * i / 32, y: from.y + (to.y - from.y) * i / 32 };
      expect(canStandAt(CH01_DORM_ROOM, point, PLAYER_FOOT)).toBe(true);
    }
  });
});
