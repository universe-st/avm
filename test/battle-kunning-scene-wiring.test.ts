import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildKunningBossMidPreview,
  kunningBattleTalkLines,
  kunningBossTalkBThreshold,
  nextKunningBossTalk,
  shouldPlayGateRetreat,
} from '../src/battle/kunning-scene-plan';
import { battleEntryBgmId } from '../src/battle/bgm';
import { BGM_TRACKS } from '../src/audio/bgm-tracks';
import { BUNDLES } from '../src/assets/bundles';
import {
  CH01_KUNNING_BATTLE_ID,
  CH01_KUNNING_BOSS_BATTLE_ID,
  CH01_KUNNING_GATE_BATTLE_ID,
} from '../src/battle/data/kunning-battle';
import {
  buildKunningEncounter,
  kunningReturnPayload,
  readKunningCarryRun,
} from '../src/battle/data/kunning-encounter';
import {
  CH01_KUNNING_BOSS_BATTLE,
  buildKunningBossBattle,
  kunningBossVictoryPreviewRun,
} from '../src/battle/data/kunning-boss-battle';
import {
  CH01_KUNNING_GATE_BATTLE,
  buildKunningGateBattle,
} from '../src/battle/data/kunning-gate-battle';
import { buildPartyFromRun } from '../src/battle/data/party';
import { dropsForSetup, isEmptyDrops, dropLines } from '../src/rpg/drops';

/**
 * 坤宁宫战斗场景接线（2026-12-29）的源码级 / 纯函数护栏。
 *
 * 纯逻辑证明不了场景真的接了：这里同时锁：
 * - 三个 Kunning id 的 launch / return payload 与真实 builder；
 * - 坤宁宫舞台 / 蒋妃 fair 与 `summon` / `reinforce` / `redirected` / `retreat` 事件；
 * - Boss 5-A / 5-B 插话阈值与一次语义，1-D 撤退对白与「不判战败、不结算」；
 * - `dropsForSetup` 的 Boss 固定掉落 / 突围空掉落 / 普通遭遇逐敌；
 * - Boss 入口 BGM《小皇帝的心事》。
 */

const root = process.cwd();
const scene = readFileSync(join(root, 'src/scenes/battle-ch01-scene.ts'), 'utf8');
const targetUi = readFileSync(join(root, 'src/ui/battle-target.ts'), 'utf8');
const logUi = readFileSync(join(root, 'src/ui/battle-log.ts'), 'utf8');

describe('坤宁宫战斗插话判定（纯函数）', () => {
  it('5-A：玩家第一次真正攻击（playerAttackActions >= 1）才播，移动/防御不触发，且只播一次', () => {
    const base = { phase: 'player' as const, bossHp: 120, bossMaxHp: 120 };
    expect(nextKunningBossTalk({ ...base, playerActions: 0, playerAttackActions: 0, aPlayed: false, bPlayed: false })).toBeNull();
    expect(nextKunningBossTalk({ ...base, playerActions: 1, playerAttackActions: 0, aPlayed: false, bPlayed: false })).toBeNull();
    expect(nextKunningBossTalk({ ...base, playerActions: 1, playerAttackActions: 1, aPlayed: false, bPlayed: false })).toBe(
      'bossTalkA',
    );
    expect(nextKunningBossTalk({ ...base, playerActions: 2, aPlayed: true, bPlayed: false })).toBeNull();
  });

  it('5-B：蒋妃 HP ≤ 70%（84）且 > 0、5-A 已播、未结束才播；归零同击直接胜利不补播', () => {
    expect(kunningBossTalkBThreshold(120)).toBe(84);
    const base = {
      phase: 'player' as const,
      playerActions: 2,
      bossMaxHp: 120,
      aPlayed: true,
      bPlayed: false,
    };
    expect(nextKunningBossTalk({ ...base, bossHp: 85 })).toBeNull();
    expect(nextKunningBossTalk({ ...base, bossHp: 84 })).toBe('bossTalkB');
    expect(nextKunningBossTalk({ ...base, bossHp: 80, bPlayed: true })).toBeNull();
    // A 还没播时优先补 5-A，不会跳过 5-A 直接放 5-B。
    expect(nextKunningBossTalk({ ...base, bossHp: 80, aPlayed: false })).toBe('bossTalkA');
    expect(
      nextKunningBossTalk({ ...base, bossHp: 80, playerActions: 0, aPlayed: false }),
    ).toBeNull();
    expect(
      nextKunningBossTalk({ ...base, bossHp: 0, phase: 'victory' }),
    ).toBeNull();
    expect(nextKunningBossTalk({ ...base, bossHp: 84, phase: 'defeat' })).toBeNull();
    expect(nextKunningBossTalk({ ...base, bossHp: 84, phase: 'retreat' })).toBeNull();
  });

  it('1-D：retreat 是终态，gateRetreat 只播一次', () => {
    expect(shouldPlayGateRetreat('retreat', false)).toBe(true);
    expect(shouldPlayGateRetreat('retreat', true)).toBe(false);
    expect(shouldPlayGateRetreat('player', false)).toBe(false);
    expect(shouldPlayGateRetreat('victory', false)).toBe(false);
  });

  it('KUNNING_SCRIPT 台词转战斗对话行：5-A 4 行 / 5-B 6 行 / 1-D 3 行，只取角色对白与内心', () => {
    const a = kunningBattleTalkLines('bossTalkA');
    const b = kunningBattleTalkLines('bossTalkB');
    const gate = kunningBattleTalkLines('gateRetreat');
    expect(a).toHaveLength(4);
    expect(b).toHaveLength(6);
    expect(gate).toHaveLength(3);
    expect(a.map((line) => line.speaker)).toEqual(['周全', '蒋妃', '蒋妃', '周全']);
    expect(a[0]!.tone).toBe('zhou');
    expect(gate.map((line) => line.speaker)).toEqual(['周全', '小白', '周全']);
    expect(gate[0]!.text).toBe('不是吧，这金吾卫怎么越打越多？！');
    expect(gate[2]!.text).toBe('风紧，扯呼！');
    for (const line of [...a, ...b, ...gate]) {
      expect(line.text.trim().length).toBeGreaterThan(0);
      expect(['旁白', '系统']).not.toContain(line.speaker);
    }
  });
});

describe('三个 Kunning setup 与抛接契约（真实上游模块）', () => {
  it('三场 id 与 arena=kunning / noInfiltration / builder 对应', () => {
    expect(CH01_KUNNING_BATTLE_ID).toBe('battle.ch01.kunning');
    expect(CH01_KUNNING_GATE_BATTLE_ID).toBe('battle.ch01.kunning.gate');
    expect(CH01_KUNNING_BOSS_BATTLE_ID).toBe('battle.ch01.kunning.boss');
    expect(CH01_KUNNING_GATE_BATTLE.arena).toBe('kunning');
    expect(CH01_KUNNING_BOSS_BATTLE.arena).toBe('kunning');
    expect(CH01_KUNNING_GATE_BATTLE.noInfiltration).toBe(true);
    expect(CH01_KUNNING_BOSS_BATTLE.noInfiltration).toBe(true);
    const party = buildPartyFromRun(kunningBossVictoryPreviewRun(), { slot: 'left' });
    const gate = buildKunningGateBattle(party, {});
    const boss = buildKunningBossBattle(party, {});
    expect(gate.id).toBe(CH01_KUNNING_GATE_BATTLE_ID);
    expect(boss.id).toBe(CH01_KUNNING_BOSS_BATTLE_ID);
    expect(boss.party[0]!.level).toBe(10);
    expect(boss.enemies.find((enemy) => enemy.codexId === 'jiangfei')!.art).toBe('jiangfei');
    const normal = buildKunningEncounter({ chasers: 2, kinds: ['eunuch', 'guard'], initiative: 'enemy' });
    expect(normal.id).toBe(CH01_KUNNING_BATTLE_ID);
    expect(normal.arena).toBe('kunning');
    expect(normal.enemies).toHaveLength(4);
    expect(normal.initiative).toBe('enemy');
  });

  it('掉落：Boss 固定 幸福凝珠×1 + 识能碎屑×3；突围空；普通逐敌', () => {
    const bossDrops = dropsForSetup(CH01_KUNNING_BOSS_BATTLE);
    expect(bossDrops.fragments['emo.happy.bead']).toBe(1);
    expect(bossDrops.items.chip).toBe(3);
    expect(dropLines(bossDrops).map((line) => line.text)).toEqual([
      '幸福的凝珠 ×1',
      '识能碎屑 ×3',
    ]);
    expect(isEmptyDrops(dropsForSetup(CH01_KUNNING_GATE_BATTLE))).toBe(true);
    const normal = buildKunningEncounter({ chasers: 1 });
    expect(isEmptyDrops(dropsForSetup(normal))).toBe(false);
  });

  it('返场：kunningReturnPayload 只对胜利清参战巡逻 id，失败清空；预览标记原样带出', () => {
    const input = { chasers: 2, clearedIds: ['patrol-a', 'patrol-b'] };
    const win = kunningReturnPayload(input, {
      victory: true,
      preview: true,
      point: { x: 120, y: 340 },
      carry: { run: kunningBossVictoryPreviewRun() },
    });
    expect(win.victory).toBe(true);
    expect(win.cleared).toEqual(['patrol-a', 'patrol-b']);
    expect(win.preview).toBe(true);
    expect(win.point).toEqual({ x: 120, y: 340 });
    const lose = kunningReturnPayload(input, { victory: false, preview: true });
    expect(lose.cleared).toEqual([]);
    expect(lose.victory).toBe(false);
    expect(readKunningCarryRun(win.carry)?.party[0]?.level).toBe(10);
  });

  it('Boss 战入口 BGM 是《小皇帝的心事》战斗重制版；突围/普通遭遇仍走场景绑定', () => {
    expect(battleEntryBgmId(CH01_KUNNING_BOSS_BATTLE)).toBe('ch01KunningBoss');
    expect(battleEntryBgmId(CH01_KUNNING_GATE_BATTLE)).toBeUndefined();
    expect(battleEntryBgmId(buildKunningEncounter({ chasers: 1 }))).toBeUndefined();
    expect(BGM_TRACKS.ch01KunningBoss.key).toBe('audio.bgm.ch01_kunning_boss');
    expect(BGM_TRACKS.ch01KunningBoss.label).toBe('坤宁宫 Boss《小皇帝的心事》');
    const bossAsset = Object.values(BUNDLES)
      .flatMap((bundle) => bundle.assets)
      .find((asset) => asset.key === 'audio.bgm.ch01_kunning_boss');
    expect(bossAsset?.url).toBe('assets/audio/bgm/ch01_kunning_boss.mp3');
  });

  it('Boss phase=mid 预览不挪玩家到 right（避开蒋妃的 right 点位），真实 reducer 产出可展示中局', () => {
    const party = buildPartyFromRun(kunningBossVictoryPreviewRun(), { slot: 'left' });
    const setup = buildKunningBossBattle(party, {});
    const state = buildKunningBossMidPreview(setup, 1);
    expect(state.enemies).toHaveLength(4);
    expect(state.enemies.find((enemy) => enemy.codexId === 'jiangfei')?.slot).toBe('right');
    expect(state.party[0]!.slot).toBe('left');
    expect(['player', 'enemy']).toContain(state.phase);
    expect(scene).toContain('buildKunningBossMidPreview(this.setup, this.seed)');
    // 通用 fallback 仍保留原行（慈宁宫/厨房 victory 预览源码形态不被破坏）。
    expect(scene).toContain('private rebuildMidPreviewState');
    expect(scene).toContain("this.state = buildPreviewState(this.setup, 'mid', this.seed);");
  });
});

describe('battle-ch01-scene 源码接线：arena / 美术 / HUD', () => {
  it('arena 识别 kunning（isKunning / isEncounterBattle / 舞台与角色美术）', () => {
    expect(scene).toContain("return this.setup.arena === 'kunning';");
    expect(scene).toContain('if (this.isKunning) return true;');
    expect(scene).toContain("? '梦域 / 坤宁宫'");
    expect(scene).toContain("if (this.isKunningGate) return '突围战 · 十一点位';");
    expect(scene).toContain("if (this.isKunningBoss) return 'Boss 战 · 十一点位';");
    expect(scene).toContain("? '坤宁宫 · 遭遇战'");
    expect(scene).toContain("module: this.isKunning ? 'battleKunning' : legacy.module");
    expect(scene).toContain('BATTLE_ASSET_KEYS.stage.kunningCourt');
    expect(scene).toContain('BATTLE_ASSET_KEYS.jiangfei.dirs');
    expect(scene).toContain('BATTLE_JIANGFEI_ART.displayScale');
    expect(scene).toContain('BATTLE_JIANGFEI_ART.figureHeight');
    expect(scene).toContain('attacks: BATTLE_JIANGFEI_ATTACKS');
    expect(scene).toContain('BATTLE_HEAD_KEYS.jiangfei');
    expect(scene).toContain('0x2c2420');
    expect(scene).toContain('0xffe2c4');
    expect(scene).toContain('0xe8c8b8');
    // 蒋妃缺图回退：guard 八向 / placeholder（不直接崩）。
    expect(scene).toContain("return this.enemyArtFor('guard', facing);");
    expect(scene).toContain('shadowWidth: 104');
  });

  it('init：三场解析 + 真实队伍覆盖 + 预览 carry / boss victory 演示周目', () => {
    expect(scene).toContain('this.kunningLaunch = null;');
    expect(scene).toContain('buildKunningEncounter(input)');
    expect(scene).toContain('buildKunningGateBattle(party, this.run.inventory)');
    expect(scene).toContain('buildKunningBossBattle(party, this.run.inventory)');
    expect(scene).toContain('CH01_KUNNING_GATE_BATTLE');
    expect(scene).toContain('CH01_KUNNING_BOSS_BATTLE');
    expect(scene).toContain('resolveBattleSetup(encounterId)');
    expect(scene).toContain('readKunningCarryRun(launch?.carry)');
    expect(scene).toContain('kunningBossVictoryPreviewRun()');
    expect(scene).toContain("this.isKunning\n        ? 'kunning'");
    // 舞台预览旋钮：enemies / kinds / initiative / chase / infiltrate（applyMinerInfiltration 尊重 noInfiltration）。
    expect(scene).toContain('parseCiningKinds(stageParam(context, \'kinds\'))');
    expect(scene).toContain('previewChaseKnob');
    expect(scene).toContain('applyMinerInfiltration(');
    expect(scene).toContain('launch?.allowReturn === true || (this.preview && launch?.carry !== undefined)');
  });
});

describe('battle-ch01-scene 源码接线：事件 / 插话 / 撤退 / 返场 / 结算', () => {
  it('summon + reinforce 事件：新单位创建 actor、光柱特效与 HUD 刷新', () => {
    expect(scene).toContain("case 'summon':");
    expect(scene).toContain("case 'reinforce':");
    expect(scene).toContain('private animateSummon(');
    expect(scene).toContain('private animateReinforce(');
    expect(scene).toContain('entry.id === event.unitId');
    expect(scene).toContain('this.enemyActors.set(unit.id, actor)');
    expect(scene).toContain('this.ensureTargetZone(unit)');
    expect(scene).toContain("resolveSkill('jiangfei.yizhi').name");
    expect(scene).toContain('pillar.fillStyle');
  });

  it('帝心所钟转移：动画按 event.targetId 打实际承伤友方，并叠金色护持表现与小字', () => {
    const attack = scene.slice(
      scene.indexOf('private animateAttack('),
      scene.indexOf('private playDixinGuardFx('),
    );
    expect(attack).toContain('const targetActor = this.enemyActorFor(event.targetId);');
    expect(attack).toContain('if (event.redirectedFrom) {');
    expect(attack).toContain('this.playDixinGuardFx(sourcePoint, targetPoint);');
    expect(attack).toContain('to: event.redirectedTo ?? event.targetId');
    // 护持表现放在命中闪白之前（即使闪避也演护持），且不再对源目标（蒋妃）做受击。
    expect(attack.indexOf('if (event.redirectedFrom)')).toBeLessThan(
      attack.indexOf('if (event.dodged) {'),
    );
    expect(attack.indexOf('if (event.redirectedFrom)')).toBeLessThan(
      attack.indexOf('targetActor?.flash('),
    );
    expect(scene).toContain('private playDixinGuardFx(');
    expect(scene).toContain("resolveSkill('jiangfei.dixin').name");
    expect(targetUi).toContain('代承');
    expect(targetUi).toContain('preview.targetSlot ?? target.slot');
    expect(scene).toContain('this.markUnitAndSourceKnown(event.targetId, event.redirectedFrom);');
    expect(scene).toContain('if (sourcePoint) this.playDixinGuardFx(sourcePoint, point);');
    expect(logUi).toContain('summarizeDixinRedirect');
    expect(scene).toContain("target.art === 'jiangfei' ? `${baseName} · 帝心所钟` : baseName");
  });

  it('Boss 5-A / 5-B 在行动收尾插入，A 后不立刻连播 B，播放期间冻结输入，播完继续', () => {
    const after = scene.slice(
      scene.indexOf('private afterAction('),
      scene.indexOf('// ------------------------------------------------------------------ 操作'),
    );
    expect(after).toContain('this.maybeStartKunningBossTalk(() => this.beginTurn())');
    expect(scene).toContain('private maybeStartKunningBossTalk(');
    expect(scene).toContain('nextKunningBossTalk({');
    expect(scene).toContain('this.bossTalkAPlayed = true;');
    expect(scene).toContain('this.bossTalkBPlayed = true;');
    expect(scene).toContain('this.bossTalkAAtPlayerActions = this.state.playerActions ?? 0;');
    expect(scene).toContain('playerAttackActions: this.state.playerAttackActions ?? 0,');
    expect(scene).toContain('this.startKunningBattleTalk(segment,');
    const talk = scene.slice(
      scene.indexOf('private maybeStartKunningBossTalk('),
      scene.indexOf('private onAttack('),
    );
    expect(talk).toContain('this.actionsDisabled.value = true;');
    expect(talk).toContain('this.syncHud();');
    expect(talk).toContain('this.busy = false;');
    // 5-A 播完直接继续回合，不再同步递归补播 5-B（5-B 由下一次玩家行动后的 afterAction 触发）。
    expect(talk).not.toContain('if (!this.maybeStartKunningBossTalk(next)) next();');
    expect(talk).toContain('next();');
  });

  it('战斗插话有跳过按钮、跳过与自然收尾共用 finishBattleTalk，并真实播放三个坤宁宫 cue', () => {
    expect(scene).toContain('private showTalkSkipButton(');
    expect(scene).toContain('private skipActiveBattleTalk(');
    expect(scene).toContain("makeSceneText(this, 0, 0, '跳过'");
    expect(scene).toContain('this.skipActiveBattleTalk();');
    const skipFn = scene.slice(
      scene.indexOf('private skipActiveBattleTalk('),
      scene.indexOf('private tapPoint('),
    );
    expect(skipFn).toContain('this.finishBattleTalk();');
    expect(scene).toContain('this.portrait?.hide();');
    expect(scene).toContain('private startKunningBattleTalk(');
    expect(scene).toContain('kunningBattleTalkPlan(segment)');
    expect(scene).toContain('private playKunningBattleCue(');
    expect(scene).toContain('KUNNING_CUES.resolveGrip');
    expect(scene).toContain('KUNNING_CUES.guardsSurge');
    expect(scene).toContain('KUNNING_CUES.retreatSwirl');
  });

  it('Gate 1-D：retreat 事件只播对白 + 白闪淡出返回 ch01Kunning，不走战败结算', () => {
    expect(scene).toContain("case 'retreat':");
    expect(scene).toContain('shouldPlayGateRetreat(this.state.phase, this.gateRetreatStarted)');
    expect(scene).toContain("this.startKunningBattleTalk('gateRetreat'");
    const retreat = scene.slice(
      scene.indexOf('private handleKunningRetreat('),
      scene.indexOf('// ------------------------------------------------------------------ 行动表 chip'),
    );
    expect(retreat).toContain("enterModule(this, 'ch01Kunning'");
    expect(retreat).toContain('retry:');
    expect(retreat).toContain('victory: false');
    expect(retreat).toContain('retreat: true');
    expect(retreat).toContain("outcome: 'retreat'");
    expect(retreat).toContain('battleId: CH01_KUNNING_GATE_BATTLE_ID');
    expect(retreat).toContain('cleared: []');
    expect(retreat).toContain('run: settledRun');
    expect(retreat).toContain('settleBattleRetreatOnce');
    expect(retreat).toContain('preview: this.preview');
    // 撤退不是战败：不走胜负结算卡、不播胜/败曲。
    expect(retreat).not.toContain('settleBattleOnce');
    expect(retreat).not.toContain('startDefeatBgm');
    expect(retreat).not.toContain('startVictoryBgm');
    expect(retreat).not.toContain('showDefeatOverlay');
    expect(retreat).not.toContain('showVictoryOverlay');
    // 终态相位在 beginTurn / refreshTurnState / afterAction 都要被拦住。
    expect(scene).toContain("if (this.state.phase === 'retreat') {");
    expect(scene).toContain('returnFromGateRetreat()');
  });

  it('Boss 结束不走额外对话；normal / gate / boss 分别走 Kunning 返场 payload', () => {
    const ret = scene.slice(
      scene.indexOf('private returnToOrigin('),
      scene.indexOf('private showVictoryOverlay('),
    );
    expect(ret).toContain("if (this.launchReturnTo === 'kunning' || this.isKunning)");
    expect(ret).toContain('kunningReturnPayload(this.kunningLaunch?.encounter ?? null, {');
    expect(ret).toContain('fallbackClearedIds: this.kunningLaunch.clearedIds');
    expect(ret).toContain("outcome: victory ? 'victory' : 'defeat'");
    expect(ret).toContain('outcome: victory ? \'boss-victory\' : \'defeat\'');
    expect(ret).toContain('battleId: CH01_KUNNING_BATTLE_ID');
    expect(ret).toContain('battleId: CH01_KUNNING_GATE_BATTLE_ID');
    expect(ret).toContain('battleId: CH01_KUNNING_BOSS_BATTLE_ID');
    expect(ret).toContain("retry: 'explore'");
    expect(ret).toContain('cleared: []');
    expect(ret).toContain('carry');
    expect(ret).toContain('run: this.run');
  });

  it('结算：Kunning 使用 dropsForSetup；预览内存周目推进；旧三场保持 dropsForEncounter', () => {
    const settle = scene.slice(
      scene.indexOf('private settleBattleOnce'),
      scene.indexOf('private settlementReport'),
    );
    expect(settle).toContain('this.settlementDrops = victory ? dropsForEncounter(enemies) : EMPTY_DROPS;');
    expect(settle).toContain('this.settlementDrops = victory ? dropsForSetup(this.setup) : EMPTY_DROPS;');
    expect(settle).toContain('if (this.isCining) this.run = applyDrops(result.run, this.settlementDrops);');
    expect(settle).toContain('if (this.isKunning) this.run = this.settleKunningPreviewRun(result.run);');
    expect(scene).toContain('private settleKunningPreviewRun(');
    expect(scene).toContain('return applyDrops(run, this.settlementDrops);');
  });

  it('按钮文案：Kunning 三战回坤宁宫；BGM 仍走 battleEntryBgmId(this.setup)', () => {
    expect(scene).toContain("returnLabel: this.isKunning");
    expect(scene).toContain("? '回坤宁宫'");
    expect(scene).toContain("wakeLabel: this.isKunning ? '回坤宁宫' : this.legacyWakeLabel().wakeLabel");
    expect(scene).toContain('const entryId = battleEntryBgmId(this.setup);');
    expect(scene).not.toContain('bgmManager.bindScene(');
    expect(scene).not.toContain("sceneTrack('ch01Dream')");
  });

  it('debug 快照追加 Kunming 字段，不破坏既有字段', () => {
    expect(scene).toContain('setupId: this.setup.id,');
    expect(scene).toContain('arena: this.setup.arena,');
    expect(scene).toContain('returnTo: this.launchReturnTo,');
    expect(scene).toContain('playerActions: state.playerActions ?? 0,');
    expect(scene).toContain('bossSummons: state.bossSummons ?? 0,');
    expect(scene).toContain('guardActions: state.guardActions ?? 0,');
    expect(scene).toContain('reinforcementsSpawned: state.reinforcementsSpawned ?? 0,');
    expect(scene).toContain('bossHp: kunningBoss?.hp ?? null,');
    expect(scene).toContain('redirected: this.lastRedirect,');
    expect(scene).toContain('kunning: this.isKunning');
  });
});
