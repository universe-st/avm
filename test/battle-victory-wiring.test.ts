import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUNDLES, collectAssets } from '../src/assets/bundles';
import { MODULES } from '../src/app/modules';
import { SCENE_KEYS } from '../src/app/scene-keys';
import { BGM_TRACKS, SCENE_BGM, sceneTrack } from '../src/audio/bgm-tracks';
import { planBgmTransition, type BgmPlaybackState } from '../src/audio/bgm-plan';

/**
 * 胜利结算 / 胜利曲的**源码级护栏**（2026-12-05 邮件 uid=239）。
 *
 * 只测纯逻辑证不了「场景真的调了」——这里直接读源码锁接线：
 * - 胜利时停战斗曲、播《小赢一把》，且不再叠旧的胜利 SFX；
 * - 结算面板拿得到战前/战后两份数据（经验条不是摆设）；
 * - 回御膳房走 `enterModule`，厨房 `create()` 里 `enterScene` 会把胜利曲换掉。
 */

const root = process.cwd();
const read = (path: string): string => readFileSync(join(root, path), 'utf8');

const battleScene = read('src/scenes/battle-ch01-scene.ts');
const kitchenScene = read('src/scenes/ch01-kitchen-scene.ts');
const victoryModal = read('src/ui/battle-ch01-modals.ts');

function playing(id: BgmPlaybackState['currentId']): BgmPlaybackState {
  return { currentId: id, hasInstance: id !== null, playing: id !== null, paused: false };
}

describe('胜利曲接进战斗场景', () => {
  it('场景在胜利时播 ch01Victory（停战斗曲、进结算）', () => {
    expect(battleScene).toContain("bgmManager.play('ch01Victory')");
    // 只起一次：动画分支与预览分支都可能在面板前调用。
    expect(battleScene).toContain('victoryBgmStarted');
    expect(battleScene).toContain('private startVictoryBgm()');
  });

  it('不再叠旧的胜利 SFX（会和新曲双响）', () => {
    expect(battleScene).not.toContain('BATTLE_ASSET_KEYS.sfx.victory');
    expect(battleScene).not.toContain('sfx.victory');
  });

  it('结算面板拿到战前/战后两份数据（经验条/升级高光有依据）', () => {
    expect(battleScene).toContain('this.runBeforeSettlement = before');
    expect(battleScene).toContain('private settlementReport()');
    expect(battleScene).toContain('report: this.settlementReport()');
    expect(victoryModal).toContain('buildVictoryView');
    expect(victoryModal).toContain('expSnapshotAt');
  });

  it('预览只算展示结算，不写 run/存档', () => {
    const settle = battleScene.slice(
      battleScene.indexOf('private settleBattleOnce'),
      battleScene.indexOf('private settlementReport'),
    );
    expect(settle).toContain('if (this.preview) {');
    const previewBranch = settle.slice(settle.indexOf('if (this.preview) {'));
    expect(previewBranch.split('saveRunState').length - 1).toBe(1);
    expect(previewBranch.indexOf('saveRunState')).toBeGreaterThan(
      previewBranch.indexOf('return;'),
    );
  });

  it('回御膳房走 enterModule，厨房 create 里 enterScene 会把胜利曲换掉', () => {
    expect(battleScene).toContain("void enterModule(this, 'ch01Kitchen'");
    const exploreBase = readFileSync('src/explore/explore-scene.ts', 'utf8');
    expect(exploreBase).toContain('bgmManager.enterScene(this)');
    expect(kitchenScene).toContain('this.applyRestoredBgm()');
    // 厨房绑定仍是潜入曲——不是胜利曲。
    expect(SCENE_BGM[SCENE_KEYS.ch01Kitchen]).toEqual(sceneTrack('ch01Kitchen'));
  });
});

describe('胜利曲的 BGM 数据与资源闭包', () => {
  it('曲目登记、时长/淡入淡出合法', () => {
    const track = BGM_TRACKS.ch01Victory;
    expect(track.key).toBe('audio.bgm.ch01_victory');
    expect(track.label).toContain('小赢一把');
    expect(track.fadeInMs).toBeGreaterThanOrEqual(80);
    expect(track.fadeOutMs).toBeGreaterThanOrEqual(80);
  });

  it('音频登记在 battle.common，且两场战斗的 requires 闭包都拿得到', () => {
    const key = BGM_TRACKS.ch01Victory.key;
    const bundleKeys = BUNDLES['battle.common'].assets.map((asset) => asset.key);
    expect(bundleKeys).toContain(key);
    for (const id of ['battleCh01', 'battleKitchen'] as const) {
      expect(collectAssets(MODULES[id].requires).map((asset) => asset.key)).toContain(key);
    }
  });

  it('它只是场景内 cue，不是 battle-ch01 的场景绑定', () => {
    // 写成绑定会让读档/重进战斗也从头放胜利曲。
    expect(SCENE_BGM[SCENE_KEYS.battleCh01]).toEqual(sceneTrack('ch01Battle'));
  });

  it('播放语义：战斗曲 → 胜利曲，回厨房 → 潜入曲且从 0 起播', () => {
    expect(planBgmTransition(playing('ch01Battle'), sceneTrack('ch01Victory'))).toEqual({
      type: 'start',
      id: 'ch01Victory',
    });
    expect(
      planBgmTransition(playing('ch01Victory'), sceneTrack('ch01Kitchen'), { restart: true }),
    ).toEqual({ type: 'start', id: 'ch01Kitchen' });
  });
});

describe('面板动效的 reduced-motion 契约', () => {
  it('reduced 时给 modal 关掉 transition，且不建任何 tween', () => {
    expect(victoryModal).toContain('victoryTimeline(callbacks.reduced)');
    expect(victoryModal).toContain('transition: reduced');
    expect(victoryModal).toContain('? false');
    // 所有 tween 都在 `if (!reduced)` / tween 分支里；reduced 直接写终态。
    expect(victoryModal).toContain('if (reduced || !report || view.expGained <= 0)');
  });
});