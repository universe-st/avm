import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUNDLES, collectAssets } from '../src/assets/bundles';
import { MODULES } from '../src/app/modules';
import { SCENE_KEYS } from '../src/app/scene-keys';
import { BGM_TRACKS, SCENE_BGM, sceneTrack } from '../src/audio/bgm-tracks';
import { planBgmTransition, type BgmPlaybackState } from '../src/audio/bgm-plan';
import { findStage } from '../src/dev/stage-catalog';
import { buildKitchenEncounter } from '../src/battle/data/kitchen-encounter';
import { resolveEngagement } from '../src/map/core/stealth';

/**
 * 失败结算（2026-12-12 邮件 uid=257）的**源码级护栏**。
 *
 * 只测纯逻辑证不了「场景真的调了」，所以这里同时锁三件事：
 * - A 规则：战败按本场经验 10% 结算（数值在 `test/rpg-run-state.test.ts`，这里锁面板拿到报告）；
 * - B 失败曲《驱逐》：战败判定那一刻起播、只起一次、不写进场景绑定、资源在两场战斗的闭包里；
 * - C 追击进战斗：御膳房两条入口都带 `chase`、「?」态不带、战斗场景按 chase 选入口 cue。
 */

const root = process.cwd();
const read = (path: string): string => readFileSync(join(root, path), 'utf8');

const battleScene = read('src/scenes/battle-ch01-scene.ts');
const kitchenScene = (read('src/scenes/ch01-kitchen-scene.ts') + '\n' + read('src/explore/features/kitchen/kitchen-core.ts').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
const modals = read('src/ui/battle-ch01-modals.ts');

function playing(id: BgmPlaybackState['currentId']): BgmPlaybackState {
  return { currentId: id, hasInstance: id !== null, playing: id !== null, paused: false };
}

function closureKeys(moduleId: keyof typeof MODULES): readonly string[] {
  return collectAssets(MODULES[moduleId].requires).map((asset) => asset.key);
}

describe('A · 失败结算面板拿到战前/战后报告', () => {
  it('场景把结算报告交给失败卡（与胜利卡同一份 settlementReport）', () => {
    const overlay = battleScene.slice(
      battleScene.indexOf('private showDefeatOverlay'),
      battleScene.indexOf('private openMenu'),
    );
    expect(overlay).toContain('openBattleDefeat(this.mvvm, {');
    expect(overlay).toContain('report: this.settlementReport()');
    expect(overlay).toContain('scene: this,');
    expect(overlay).toContain('reduced: this.reduced,');
    // 按场次与事件分流，剧情台词和去向仍由原路径提供。
    expect(overlay).toContain("presentation: defeatPresentation(this.isFirstBattle(), this.protocolStarted)");
    expect(overlay).toContain('lines: this.setup.defeat.lines,');
    expect(overlay).toContain('wakeLabel:');
    expect(overlay).toContain('onRestart:');
    expect(overlay).toContain('onTitle:');
    expect(overlay).toContain('onWake:');
  });

  it('失败卡用 defeat 视图（经验 +N / 战败 · 仅 10% / 生命已恢复）', () => {
    expect(modals).toContain("buildSettlementView(options.report, presentation.kind)");
    expect(modals).toContain("buildVictoryView(callbacks.report)");
    // 两块共用同一套结算区与节拍，不各写一套公式。
    expect(modals).toContain('function composeSettlementBlock(');
    expect(modals).toContain('function animateSettlementValues(');
    expect(modals).toContain('victoryTimeline(options.reduced)');
    expect(modals).toContain('victoryTimeline(callbacks.reduced)');
  });

  it('开卡前收起页面和原生血条，关闭回调不恢复旧战况', () => {
    const overlays = battleScene.slice(battleScene.indexOf('private hideSettlementHud'), battleScene.indexOf('private openMenu'));
    for (const part of ['page', 'playerHpBar', 'playerHpFill', 'railTitle', 'railTrack', 'protocolText']) {
      expect(overlays).toContain(`this.${part}?.setVisible(false)`);
    }
    expect(overlays).toContain('this.cancelRailTween()');
    expect(overlays).toMatch(/this\.hideSettlementHud\(\);\s*this\.defeatModal = openBattleDefeat/);
    expect(overlays).not.toContain('setVisible(true)');
    expect(modals).toContain("Text('战斗胜利'");
  });

  it('预览 phase=defeat 走同一条 showDefeatOverlay（只算不存盘）', () => {
    const create = battleScene.slice(
      battleScene.indexOf('if (this.preview && this.phaseParam === \'defeat\')'),
      battleScene.indexOf('if (this.preview && this.phaseParam === \'victory\')'),
    );
    expect(create).toContain('this.showDefeatOverlay()');
    const settle = battleScene.slice(
      battleScene.indexOf('private settleBattleOnce'),
      battleScene.indexOf('private settlementReport'),
    );
    expect(settle).toContain('if (this.preview) {');
    const previewBranch = settle.slice(settle.indexOf('if (this.preview) {'));
    expect(previewBranch.indexOf('return;')).toBeLessThan(previewBranch.indexOf('saveRunState'));
  });
});

describe('B · 失败曲《驱逐》', () => {
  it('曲目登记：key / 标签 / 淡入淡出符合约定', () => {
    const track = BGM_TRACKS.ch01Defeat;
    expect(track.key).toBe('audio.bgm.ch01_defeat');
    expect(track.label).toContain('驱逐');
    expect(track.fadeInMs).toBeGreaterThanOrEqual(220);
    expect(track.fadeOutMs).toBeGreaterThanOrEqual(300);
    expect(track.fadeInMs).toBeLessThanOrEqual(3000);
    expect(track.fadeOutMs).toBeLessThanOrEqual(3000);
  });

  it('资源只在 battle.common，两场战斗的 requires 闭包都拿得到', () => {
    const key = BGM_TRACKS.ch01Defeat.key;
    expect(BUNDLES['battle.common'].assets.map((asset) => asset.key)).toContain(key);
    // 不让探索/过场背这 0.83 MB。
    expect(BUNDLES['ch01.bgm'].assets.map((asset) => asset.key)).not.toContain(key);
    for (const id of ['battleCh01', 'battleKitchen'] as const) {
      expect(closureKeys(id), `${id} 缺少失败曲`).toContain(key);
    }
  });

  it('它是场景内 cue，不是 battle-ch01 的场景绑定', () => {
    expect(SCENE_BGM[SCENE_KEYS.battleCh01]).toEqual(sceneTrack('ch01Battle'));
    expect(planBgmTransition(playing('ch01Battle'), sceneTrack('ch01Defeat'))).toEqual({
      type: 'start',
      id: 'ch01Defeat',
    });
    // 回御膳房 / 重开 / 回标题都由下一个场景的 enterScene 收掉：失败曲不会被带进厨房。
    expect(
      planBgmTransition(playing('ch01Defeat'), sceneTrack('ch01Kitchen'), { restart: true }),
    ).toEqual({ type: 'start', id: 'ch01Kitchen' });
    expect(planBgmTransition(playing('ch01Defeat'), sceneTrack('ch01Battle'), { restart: true })).toEqual({
      type: 'start',
      id: 'ch01Battle',
    });
  });

  it('战败判定那一刻起播，且只起一次（倒地演出与面板两条路径都覆盖）', () => {
    expect(battleScene).toContain('private startDefeatBgm()');
    expect(battleScene).toContain("bgmManager.play('ch01Defeat')");
    expect(battleScene).toContain('defeatBgmStarted');
    const animateDefeat = battleScene.slice(
      battleScene.indexOf('private animateDefeat'),
      battleScene.indexOf('// ------------------------------------------------------------------ HUD / 绘制'),
    );
    expect(animateDefeat).toContain('this.startDefeatBgm()');
    const showDefeat = battleScene.slice(
      battleScene.indexOf('private showDefeatOverlay'),
      battleScene.indexOf('private openMenu'),
    );
    expect(showDefeat).toContain('this.startDefeatBgm()');
    // 场景实例复用：重开战斗必须复位闩。
    expect(battleScene).toContain('this.defeatBgmStarted = false;');
  });
});

describe('C · 被追击进入战斗 → 《梁上君子 · 追击》', () => {
  it('御膳房两条入口都带 chase：被追上 / 主动打「!」', () => {
    const caughtStart = kitchenScene.indexOf('if (enemy.caught && !this.isScriptedAct)');
    const caught = kitchenScene.slice(
      caughtStart,
      kitchenScene.indexOf('for (const pair of [this.pairMai, this.pairKen])', caughtStart),
    );
    expect(caught).toContain('chase: true');

    // 出招时间线已收进公共控制器；御膳房的结算分支仍在 onAttack() 的 onComplete 里。
    const attackStart = kitchenScene.indexOf('private onAttack(): void {');
    const attack = kitchenScene.slice(
      attackStart,
      kitchenScene.indexOf('private removeClearedEnemy(', attackStart),
    );
    expect(attack).toContain("chase: engagement.reason === 'chase'");
  });

  it('「?」态与正面主动攻击不算追击（判定仍只在 resolveEngagement）', () => {
    const base = {
      enemy: { x: 200, y: 200 },
      enemyFacingRad: 0, // 朝右
      player: { x: 250, y: 200 }, // 站在它正前方 → 不是背刺
      alert: 0.2,
      phase: 'patrol' as const,
      tileSize: 96,
    };
    const chaseReason = (phase: string) =>
      resolveEngagement({ ...base, phase: phase as never }).reason;
    expect(chaseReason('chase')).toBe('chase');
    expect(chaseReason('suspicious')).toBe('suspicious');
    expect(chaseReason('patrol')).toBe('proactive');
    // 背后偷袭根本不进战斗（站到背后才成立）。
    expect(resolveEngagement({ ...base, player: { x: 150, y: 200 } }).mode).toBe('stealth');
  });

  it('chase 从 payload → buildKitchenEncounter → BattleSetup', () => {
    expect(kitchenScene).toContain('...(options.chase ? { chase: true } : {})');
    const withChase = buildKitchenEncounter({ chasers: 1, chase: true, initiative: 'enemy' });
    expect(withChase.chase).toBe(true);
    expect(withChase.initiative).toBe('enemy');
    const without = buildKitchenEncounter({ chasers: 1 });
    expect(without.chase).toBeUndefined();
  });

  it('战斗场景按 battleEntryBgmId 选入口 cue（不碰 SCENE_BGM / 不 bindScene）', () => {
    expect(battleScene).toContain('const entryId = battleEntryBgmId(this.setup);');
    expect(battleScene).toContain(
      'bgmManager.enterScene(this, entryId === undefined ? undefined : sceneTrack(entryId));',
    );
    expect(battleScene).not.toContain('bgmManager.bindScene(');
    expect(SCENE_BGM[SCENE_KEYS.battleCh01]).toEqual(sceneTrack('ch01Battle'));
  });

  it('追击曲的闭包：battleKitchen / ch01Kitchen 都拿得到，且不再重复登记', () => {
    const key = BGM_TRACKS.ch01KitchenChase.key;
    for (const id of ['ch01Kitchen', 'battleKitchen'] as const) {
      expect(closureKeys(id), `${id} 缺少追击曲`).toContain(key);
    }
    // 从 ch01.stealth 搬出来后，那个包不能再留同一 key（assets:check 禁重复）。
    expect(BUNDLES['ch01.stealth'].assets.map((asset) => asset.key)).not.toContain(key);
    expect(BUNDLES['ch01.chase'].assets.map((asset) => asset.key)).toEqual([key]);
  });

  it('预览旋钮 chase=1 已登记进舞台目录与场景解析', () => {
    const stage = findStage('battle.ch01.kitchen');
    expect(stage?.options?.some((option) => option.name === 'chase')).toBe(true);
    expect(battleScene).toContain("stageBoolParam(context, 'chase', false)");
    expect(battleScene).toContain('chase: this.setup.chase === true,');
  });
});
