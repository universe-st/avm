import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUNDLES, collectAssets } from '../src/assets/bundles';
import { MODULES } from '../src/app/modules';
import { SCENE_KEYS } from '../src/app/scene-keys';
import { BGM_TRACKS, SCENE_BGM, sceneTrack } from '../src/audio/bgm-tracks';
import { planBgmTransition, type BgmPlaybackState } from '../src/audio/bgm-plan';
import { battleEntryBgmId } from '../src/battle/bgm';
import { CH01_FIRST_BATTLE, CH01_FIRST_BATTLE_ID } from '../src/battle/data/ch01-first';
import { findStage } from '../src/dev/stage-catalog';

/**
 * 战斗入口曲（2026-12-28 用户：「选A，并且用作第一场和矿工战斗的bgm。」）。
 *
 * 第一场「梦域 · 金殿」对矿工·清除单元，开场卡关闭 / 跳过开场后放重做的《清除协议》
 * （`ch01Dream`，候选 A），其它战斗仍走场景绑定《刺王杀驾》或追击入口曲。
 */

const root = process.cwd();
const battleScene = readFileSync(join(root, 'src/scenes/battle-ch01-scene.ts'), 'utf8');

function playing(id: BgmPlaybackState['currentId']): BgmPlaybackState {
  return { currentId: id, hasInstance: id !== null, playing: id !== null, paused: false };
}

function moduleClosureKeys(moduleId: keyof typeof MODULES): readonly string[] {
  return collectAssets(MODULES[moduleId].requires).map((asset) => asset.key);
}

describe('战斗入口曲：第一场矿工战用《清除协议》', () => {
  it('第一场 → ch01Dream；御膳房追击 → ch01KitchenChase；其余战斗 → 走场景绑定', () => {
    expect(CH01_FIRST_BATTLE.id).toBe(CH01_FIRST_BATTLE_ID);
    expect(battleEntryBgmId(CH01_FIRST_BATTLE)).toBe('ch01Dream');
    expect(battleEntryBgmId({ id: 'battle.ch01.kitchen', chase: true })).toBe('ch01KitchenChase');
    expect(battleEntryBgmId({ id: 'battle.ch01.kitchen' })).toBeUndefined();
    expect(battleEntryBgmId({ id: 'battle.ch01.cining' })).toBeUndefined();
    expect(battleEntryBgmId({ id: 'battle.sandbox.multi' })).toBeUndefined();
  });

  it('只是入口 cue：battle-ch01 的场景绑定仍是《刺王杀驾》', () => {
    expect(SCENE_BGM[SCENE_KEYS.battleCh01]).toEqual(sceneTrack('ch01Battle'));
    // 入场重播：无论当前在放什么，第一场的入口 cue 都从 0 起《清除协议》。
    for (const current of ['ch01Battle', 'ch01Dream', 'ch01KitchenChase'] as const) {
      expect(planBgmTransition(playing(current), sceneTrack('ch01Dream'), { restart: true })).toEqual({
        type: 'start',
        id: 'ch01Dream',
      });
    }
  });

  it('《清除协议》在 ch01.bgm 里，battleCh01 与第一场舞台的 requires 闭包都拿得到', () => {
    const key = BGM_TRACKS.ch01Dream.key;
    expect(key).toBe('audio.bgm.ch01_dream');
    expect(BUNDLES['ch01.bgm'].assets.map((asset) => asset.key)).toContain(key);
    expect(moduleClosureKeys('battleCh01')).toContain(key);
    const stage = findStage(CH01_FIRST_BATTLE_ID);
    expect(stage).toBeDefined();
    expect(collectAssets(stage!.requires).map((asset) => asset.key)).toContain(key);
  });

  it('战斗场景经 battleEntryBgmId 选入口曲；不 bindScene、不写死曲名分支', () => {
    expect(battleScene).toContain('const entryId = battleEntryBgmId(this.setup);');
    expect(battleScene).toContain(
      'bgmManager.enterScene(this, entryId === undefined ? undefined : sceneTrack(entryId));',
    );
    expect(battleScene).not.toContain('bgmManager.bindScene(');
    expect(battleScene).not.toContain("sceneTrack('ch01Dream')");
  });
});
