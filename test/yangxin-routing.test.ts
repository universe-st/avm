import { describe, expect, it } from 'vitest';
import { createSaveData, parseSave, serializeSave } from '../src/app/save/schema';
import { flowSnapshotFromSave, saveLoadRoute } from '../src/app/save/restore-plan';
import { evaluateSaveAvailability } from '../src/app/save/save-availability';
import { continueDestination } from '../src/app/progress';
import { MODULES } from '../src/app/modules';
import { collectAssets } from '../src/assets/bundles';
import { starterRun } from '../src/rpg/run-state';

describe('第五节 · 正式路径和预览隔离', () => {
  const state = { slot: 1, now: 100, objective: '寻找郑卿', bgmId: 'ch01Outdoor',
    player: { x: 1968, y: 5040, facing: 'up' }, dorm: { talkedZheng: true, phoneFound: true } } as const;

  it('探索槽保留见闻、开箱、位置与方向，不把新图当成寝室', () => {
    const snapshot = { eavesdropSeen: true, openedChests: ['yx.chest.1'], explored: ['20,52'] };
    const save = createSaveData({ ...state, module: 'ch01Yangxin', run: { ...starterRun(), maps: { yangxin: snapshot } } });
    const parsed = parseSave(serializeSave(save), 1);
    if (!parsed.ok) throw new Error(parsed.reason);
    expect(saveLoadRoute(parsed.save)).toMatchObject({ module: 'ch01Yangxin', data: { restore: {
      checkpoint: 'yangxin.explore', player: state.player, run: { maps: { yangxin: snapshot } },
    } } });
    expect(flowSnapshotFromSave(parsed.save)).toBeNull();
  });

  it('暮色寝室槽显示第五节，且不会回到命名后的准备阶段', () => {
    const save = createSaveData({ ...state, module: 'ch01Dorm', bgmId: 'ch01Dorm',
      checkpoint: 'yangxin.done', flags: { prep: true, yangxinDone: true } });
    expect(save.chapterLabel).toBe('第一章 · 第五节');
    expect(flowSnapshotFromSave(save)?.phase).toBe('yangxinDone');
    expect(continueDestination(save.checkpoint)).toEqual({ module: 'ch01Dorm', data: { resume: 'yangxinDone' } });
  });

  it('允许探索和节末留念；拒绝预览、过场、抽离和战斗', () => {
    const field = { preview: false, module: 'ch01Yangxin', phase: 'explore' } as const;
    expect(evaluateSaveAvailability(field).allowed).toBe(true);
    expect(evaluateSaveAvailability({ ...field, module: 'ch01Dorm', phase: 'yangxinDone' }).allowed).toBe(true);
    for (const overrides of [{ preview: true }, { cutscene: true }, { performance: true },
      { module: 'battleYangxin' }, { module: 'ch01Dorm', phase: 'afterYangxin' }] as const) {
      expect(evaluateSaveAvailability({ ...field, ...overrides }).allowed).toBe(false);
    }
  });

  it('变形前后共用精英正面图；探索不预载所有技能，战斗不留过场', () => {
    const keys = (id: 'ch01Yangxin' | 'battleYangxin') => collectAssets(MODULES[id].requires).map(a => a.key);
    const field = keys('ch01Yangxin');
    const battle = keys('battleYangxin');
    for (const list of [field, battle]) expect(list).toContain('img.char.battle.elite_chu_down');
    expect(field).toContain('video.ch01.yangxin');
    expect(battle).not.toContain('video.ch01.yangxin');
    expect(field).not.toContain('img.char.battle.elite_chu_attack_cleave');
    expect(battle).toContain('img.char.battle.elite_chu_attack_cleave');
  });
});
