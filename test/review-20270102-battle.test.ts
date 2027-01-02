import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildPreviewState,
  deriveKitchenEncounterSeed,
  kitchenEncounterSourceKey,
  readKitchenEncounterSeedState,
  resolveKitchenEncounterSeed,
} from '../src/battle/core/preview';
import { applyMinerInfiltration } from '../src/battle/data/miner-infiltration';
import { buildKitchenEncounter } from '../src/battle/data/kitchen-encounter';
import { CH01_FIRST_BATTLE } from '../src/battle/data/ch01-first';
import { buildPartyFromRun } from '../src/battle/data/party';
import { CH01_KUNNING_GATE_BATTLE, buildKunningGateBattle } from '../src/battle/data/kunning-gate-battle';
import {
  CH01_KUNNING_BOSS_BATTLE,
  kunningBossVictoryPreviewRun,
} from '../src/battle/data/kunning-boss-battle';
import { serializeRunState } from '../src/app/run-store';
import {
  isKunningBossDefeated,
  makeKunningCarry,
  readKunningCarry,
  readKunningSnapshot,
  withKunningBossVictory,
  withKunningChestOpened,
} from '../src/app/kunning-state';
import { EMPTY_DROPS, applyDrops, dropsForSetup } from '../src/rpg/drops';
import { normalizeRunState, previewRun, starterRun } from '../src/rpg/run-state';

/**
 * 2027-01-02 审查 P1-2 / P1-3 / P2-2 / P2-3 的回归护栏。
 *
 * 场景本身依赖 Phaser，Node 测试里不能直接实例化；这里同时锁：
 * - 源码接线（写失败分支、重试顺序、原子提交、返场 carry、预览回退）；
 * - 纯逻辑（Boss 胜利归约幂等、持久化往返、御膳房遭遇种子稳定/变化/读档不漂移、突围预览终态）。
 */

const root = process.cwd();
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const battleScene = read('src/scenes/battle-ch01-scene.ts');
const kitchenScene = read('src/scenes/ch01-kitchen-scene.ts');
const kunningCore = read('src/world/kunning-scene-core.ts');
const previewSource = read('src/battle/core/preview.ts');

function sliceBetween(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  expect(from, `找不到起点：${start}`).toBeGreaterThanOrEqual(0);
  expect(to, `找不到终点：${end}`).toBeGreaterThan(from);
  return source.slice(from, to);
}

describe('P1-2 战斗结算写盘失败不更新 run、不显示正常结算卡，可显式重试', () => {
  const settle = sliceBetween(battleScene, 'private settleBattleOnce', 'private settlementReport');

  it('预览分支继续只写内存：先 return，不出现 saveRunState', () => {
    const previewAt = settle.indexOf('if (this.preview) {');
    expect(previewAt).toBeGreaterThanOrEqual(0);
    const previewBlock = settle.slice(
      previewAt,
      settle.indexOf('}', settle.indexOf('return;', previewAt)),
    );
    expect(previewBlock).toContain('return;');
    expect(previewBlock).not.toContain('saveRunState');
    expect(previewBlock).toContain('if (this.isCining) this.run = applyDrops(result.run, this.settlementDrops);');
    expect(previewBlock).toContain('if (this.isKunning) this.run = this.settleKunningPreviewRun(result.run);');
    // 预览也先 commit 展示态（不写盘）。
    expect(previewBlock).toContain('this.commitSettlement(before, result);');
  });

  it('正式分支：只有 saveRunState(nextRun) 成功后才更新 this.run / battleSettled；失败暂存同一份 nextRun', () => {
    const saveAt = settle.indexOf('saveRunState(nextRun);');
    expect(saveAt).toBeGreaterThan(settle.indexOf('if (this.preview) {'));
    expect(settle.split('saveRunState').length - 1).toBe(1);
    const success = settle.slice(saveAt, settle.indexOf('this.pendingSettlement =', saveAt));
    expect(success).toContain('this.run = nextRun;');
    expect(success).toContain('this.commitSettlement(before, result);');
    expect(success).toContain('this.battleSettled = true;');
    const failure = settle.slice(settle.indexOf('this.pendingSettlement =', saveAt));
    expect(failure).toContain('this.pendingSettlement = { victory, before, result, drops, nextRun };');
    expect(failure).not.toContain('this.run =');
    expect(failure).not.toContain('this.battleSettled = true');
    expect(settle).toContain('if (this.battleSettled) return;');
    expect(settle).toContain('if (this.pendingSettlement) return;');
  });

  it('重试只重写同一份 pending.nextRun，写成功后才落 this.run / 正常结算', () => {
    const retry = sliceBetween(
      battleScene,
      'private retrySettlementAfterSaveFailure',
      'private openMenu',
    );
    const saveFailCheck = retry.indexOf('if (!saveRunState(pending.nextRun))');
    const commit = retry.indexOf('this.run = pending.nextRun;');
    expect(saveFailCheck).toBeGreaterThanOrEqual(0);
    expect(commit).toBeGreaterThan(saveFailCheck);
    expect(retry.slice(saveFailCheck, commit)).toContain('return;');
    expect(retry.indexOf('this.pendingSettlement = null;')).toBeGreaterThan(saveFailCheck);
    expect(retry.indexOf('this.battleSettled = true;')).toBeGreaterThan(commit);
    // 成功后回到正常结算/返场入口。
    expect(retry).toContain('if (victory) this.showVictoryOverlay();');
    expect(retry).toContain('else this.showDefeatOverlay();');
  });

  it('胜负卡都在写盘成功之后才播正常结算；失败走清楚的失败模态（非 dismissible，含重试）', () => {
    const victory = sliceBetween(
      battleScene,
      'private showVictoryOverlay',
      'private showDefeatOverlay',
    );
    const victoryGuard = victory.indexOf('if (!this.battleSettled)');
    expect(victoryGuard).toBeGreaterThan(victory.indexOf('this.settleBattleOnce(true);'));
    expect(victoryGuard).toBeLessThan(victory.indexOf('this.startVictoryBgm();'));
    expect(victoryGuard).toBeLessThan(victory.indexOf('openBattleVictory('));

    const defeat = sliceBetween(
      battleScene,
      'private showDefeatOverlay',
      'private presentSettlementSaveFailure',
    );
    const defeatGuard = defeat.indexOf('if (!this.battleSettled)');
    expect(defeatGuard).toBeGreaterThan(defeat.indexOf('this.settleBattleOnce(false);'));
    expect(defeatGuard).toBeLessThan(defeat.indexOf('this.startDefeatBgm();'));
    expect(defeatGuard).toBeLessThan(defeat.indexOf('openBattleDefeat('));
    expect(defeatGuard).toBeLessThan(defeat.indexOf("saveProgress('dorm.after'"));

    const failureModal = sliceBetween(
      battleScene,
      'private presentSettlementSaveFailure',
      'private retrySettlementAfterSaveFailure',
    );
    expect(failureModal).toContain("retreating ? '撤退未保存' : '结算未保存'");
    expect(failureModal).toContain("retreating || kind === 'extract' ? '重试返回' : '重试保存'");
    expect(failureModal).toContain('dismissible: false');
    expect(failureModal).toContain('this.retrySettlementAfterSaveFailure(kind)');
    expect(failureModal).toContain('尚未写入存档');
  });

  it('突围撤退：写失败返回 null，不带未保存 run 返场；重试只重写同一份结算', () => {
    const retreat = sliceBetween(
      battleScene,
      'private retreatRunForReturn',
      'private finishGateRetreatReturn',
    );
    const saveCheck = retreat.indexOf('if (!saveRunState(this.retreatSettledRun)) return null;');
    expect(saveCheck).toBeGreaterThanOrEqual(0);
    expect(retreat.indexOf('this.run = this.retreatSettledRun;')).toBeGreaterThan(saveCheck);
    expect(battleScene).toContain('if (!this.preview && !this.retreatSaveCommitted)');

    const returnFn = sliceBetween(
      battleScene,
      'private returnFromGateRetreat',
      '// ------------------------------------------------------------------ 行动表 chip',
    );
    const fail = returnFn.indexOf("this.presentSettlementSaveFailure('retreat');");
    const enter = returnFn.indexOf("void enterModule(this, 'ch01Kunning'");
    expect(fail).toBeGreaterThanOrEqual(0);
    expect(enter).toBeGreaterThan(fail);
    expect(returnFn.slice(fail, enter)).toContain('return;');
  });
});

describe('P1-3 蒋妃 Boss 胜利：掉落与 bossDefeated 同一次提交、幂等、返场不被旧 carry 覆盖', () => {
  it('withKunningBossVictory + applyDrops 合成同一个 run：胜利事实/掉落/已开箱/其它地图都保留', () => {
    const base = withKunningChestOpened(
      { ...starterRun(), maps: { cining: { marker: true } } },
      'ch01.kunning.03',
    );
    expect(isKunningBossDefeated(base)).toBe(false);
    const drops = dropsForSetup(CH01_KUNNING_BOSS_BATTLE);
    const next = applyDrops(withKunningBossVictory(base), drops);
    const snapshot = readKunningSnapshot(next);
    expect(snapshot.bossDefeated).toBe(true);
    expect(snapshot.lionIntroSeen).toBe(true);
    expect(snapshot.fountainSolvedSeen).toBe(true);
    expect(snapshot.lions).toEqual([2, 2, 0, 0]);
    expect(snapshot.puzzleRuleVersion).toBe(2);
    // 5-C 尚未播：不提前把形态/通关写死。
    expect(snapshot.jiangfeiForm).toBe(false);
    expect(snapshot.completed).toBe(false);
    expect(snapshot.chests).toContain('ch01.kunning.03');
    expect(next.maps?.cining).toEqual({ marker: true });
    expect(next.fragments['emo.happy.bead']).toBe(1);
    expect(next.inventory.chip).toBe(3);
    expect(JSON.stringify(next)).toContain('bossDefeated');

    // 单次 JSON 落盘/读档往返：奖励与 Boss 事实一起存在。
    const reloaded = normalizeRunState(JSON.parse(serializeRunState(next)))!;
    expect(isKunningBossDefeated(reloaded)).toBe(true);
    const reloadedSnapshot = readKunningSnapshot(reloaded);
    expect(reloadedSnapshot.bossDefeated).toBe(true);
    expect(reloadedSnapshot.lionIntroSeen).toBe(true);
    expect(reloadedSnapshot.fountainSolvedSeen).toBe(true);
    expect(reloadedSnapshot.lions).toEqual([2, 2, 0, 0]);
    expect(reloadedSnapshot.chests).toContain('ch01.kunning.03');
    expect(reloaded.fragments['emo.happy.bead']).toBe(1);
    expect(reloaded.inventory.chip).toBe(3);

    // 重复 return / 预览 / 5-C 补播：已击败时不再归约、不再发奖。
    const again = applyDrops(
      withKunningBossVictory(reloaded),
      isKunningBossDefeated(reloaded) ? EMPTY_DROPS : drops,
    );
    expect(again).toEqual(reloaded);
    expect(again.fragments['emo.happy.bead']).toBe(1);
    expect(again.inventory.chip).toBe(3);

    // 返场 carry 从战后 run 生成，maps.kunning 已是胜利状态。
    const carry = { run: reloaded, ...makeKunningCarry(reloaded) };
    expect(readKunningCarry(carry)?.bossDefeated).toBe(true);
    expect(readKunningCarry(carry)?.lions).toEqual([2, 2, 0, 0]);
  });

  it('只击败过一次的旧状态才会应用胜利归约；已变身/已通关不倒退', () => {
    const form = {
      ...starterRun(),
      maps: { kunning: { bossDefeated: true, jiangfeiForm: true } },
    };
    expect(withKunningBossVictory(form)).toBe(form);
    const done = {
      ...starterRun(),
      maps: { kunning: { bossDefeated: true, jiangfeiForm: true, completed: true } },
    };
    expect(withKunningBossVictory(done)).toBe(done);
    // 旧档缺少 bossDefeated 字段时 sanitize 默认 false，可正常归约。
    const old = { ...starterRun(), maps: { kunning: { openingSeen: true } } };
    const next = withKunningBossVictory(old);
    expect(readKunningSnapshot(next).bossDefeated).toBe(true);
    expect(readKunningSnapshot(next).openingSeen).toBe(true);
  });

  it('战斗场景：Boss 胜利的 map 事实在 applyDrops/保存之前并入 result.run，落盘只有一次', () => {
    const settle = sliceBetween(battleScene, 'private settleBattleOnce', 'private settlementReport');
    const bossIdx = settle.indexOf('const result: BattleSettlement = this.isKunningBoss && victory');
    const nextRunIdx = settle.indexOf('const nextRun = applyDrops(result.run, this.settlementDrops);');
    expect(bossIdx).toBeGreaterThanOrEqual(0);
    expect(settle).toContain('{ ...settled, run: withKunningBossVictory(settled.run) }');
    expect(nextRunIdx).toBeGreaterThan(bossIdx);
    expect(settle.indexOf('saveRunState(nextRun);')).toBeGreaterThan(nextRunIdx);
    expect(settle.split('saveRunState').length - 1).toBe(1);
    // 已败时固定掉落清空，避免重复发奖。
    expect(settle).toContain('this.isKunningBoss && victory && isKunningBossDefeated(before)');
    expect(settle).toContain('this.settlementDrops = EMPTY_DROPS;');
  });

  it('返场 carry 以战后 this.run 为准（不再拼旧 kunningLaunch.carry）', () => {
    const ret = sliceBetween(battleScene, 'private returnToKunning', 'private showVictoryOverlay');
    expect(ret).toContain('const carry = { run: this.run, ...makeKunningCarry(this.run) };');
    expect(ret).not.toContain('this.kunningLaunch?.carry');
    expect(ret).toContain('run: this.run');
    expect(ret).toContain('outcome: victory ? \'boss-victory\' : \'defeat\'');
  });

  it('坤宁宫 initMapState：有 carry.run 时以该 run 为准，不再让旧 returnData.carry.maps 覆盖', () => {
    const init = sliceBetween(
      kunningCore,
      'protected override initMapState(): void {',
      'protected override createRoom(): RoomDef {',
    );
    expect(init).toContain('const carryRun = this.returnCarryRun();');
    expect(init).toContain('tryAdoptRunState(carryRun, { preview: false })');
    expect(init).toContain(
      '!carryRun && this.returnData?.carry ? this.bag.adoptKunningCarry(this.returnData.carry) : null',
    );
    expect(init.indexOf('!carryRun && this.returnData?.carry')).toBeGreaterThan(
      init.indexOf('tryAdoptRunState(carryRun'),
    );
    // 预览仍只写内存样本。
    expect(init).toContain('if (this.preview) {');
    expect(init).toContain('this.bag.write(carryRun);');
  });

  it('applyBattleReturn 只做返场表现/兜底，不成为发奖入口', () => {
    const applyReturn = sliceBetween(
      kunningCore,
      'private applyBattleReturn(',
      'private placeAtReturnPoint(',
    );
    expect(applyReturn).toContain('state.bossDefeated = true;');
    expect(applyReturn).not.toContain('applyDrops');
    expect(applyReturn).not.toContain('dropsForSetup');
    expect(applyReturn).not.toContain('dropsForEncounter');
  });
});

describe('P2-2 御膳房正式遭遇 seed：稳定 encounter serial/source、随存读档重播、预览透传', () => {
  const chestSeed = 0x1234abcd;
  const westChase = kitchenEncounterSourceKey({
    clearedId: 'patrol.west',
    chasers: 2,
    initiative: 'enemy',
    chase: true,
  });
  const eastChase = kitchenEncounterSourceKey({
    clearedId: 'patrol.east',
    chasers: 2,
    initiative: 'enemy',
    chase: true,
  });

  it('同一 encounter 重放稳定（同 source 复用 serial/seed，不推进序号）', () => {
    const first = resolveKitchenEncounterSeed(undefined, { chestSeed, source: westChase });
    expect(first.changed).toBe(true);
    expect(first.record.serial).toBe(1);
    expect(first.record.source).toBe(westChase);
    expect(first.record.seed).not.toBe(1);
    expect(first.state.nextSerial).toBe(2);

    const replay = resolveKitchenEncounterSeed(first.state, { chestSeed, source: westChase });
    expect(replay.changed).toBe(false);
    expect(replay.record).toEqual(first.record);
    expect(replay.state).toEqual(first.state);
    expect(deriveKitchenEncounterSeed(chestSeed, 1, westChase)).toBe(first.record.seed);
  });

  it('不同战次变化：不同 source（敌人/进入方式/先手/追击数）得到新 serial 与新 seed', () => {
    const first = resolveKitchenEncounterSeed(undefined, { chestSeed, source: westChase });
    const second = resolveKitchenEncounterSeed(first.state, { chestSeed, source: eastChase });
    expect(second.changed).toBe(true);
    expect(second.record.serial).toBe(2);
    expect(second.record.seed).not.toBe(first.record.seed);
    expect(second.state.nextSerial).toBe(3);

    const direct = resolveKitchenEncounterSeed(second.state, {
      chestSeed,
      source: kitchenEncounterSourceKey({ clearedId: 'patrol.west', chasers: 2, initiative: 'party' }),
    });
    expect(direct.record.serial).toBe(3);
    expect(direct.record.seed).not.toBe(first.record.seed);

    const newRun = resolveKitchenEncounterSeed(undefined, { chestSeed: chestSeed + 1, source: westChase });
    expect(newRun.record.seed).not.toBe(first.record.seed);
  });

  it('读档回放不漂移：run.maps.kitchen 随 serializeRunState/normalizeRunState 往返后同 source 同 seed、下一战同序', () => {
    const first = resolveKitchenEncounterSeed(undefined, { chestSeed, source: westChase });
    const second = resolveKitchenEncounterSeed(first.state, { chestSeed, source: eastChase });
    const run = { ...previewRun(), chestSeed, maps: { kitchen: second.state } };
    const reloaded = normalizeRunState(JSON.parse(serializeRunState(run)))!;
    expect(reloaded.chestSeed).toBe(chestSeed);
    const persisted = reloaded.maps?.kitchen;
    expect(readKitchenEncounterSeedState(persisted)).toEqual(second.state);

    const replay = resolveKitchenEncounterSeed(persisted, { chestSeed: reloaded.chestSeed, source: westChase });
    expect(replay.changed).toBe(false);
    expect(replay.record.seed).toBe(first.record.seed);
    expect(replay.record.serial).toBe(first.record.serial);

    const nextSource = kitchenEncounterSourceKey({
      clearedId: 'patrol.pantry',
      chasers: 1,
      initiative: 'party',
    });
    const withoutLoad = resolveKitchenEncounterSeed(second.state, { chestSeed, source: nextSource });
    const afterLoad = resolveKitchenEncounterSeed(persisted, { chestSeed: reloaded.chestSeed, source: nextSource });
    expect(afterLoad.record).toEqual(withoutLoad.record);
    expect(afterLoad.state).toEqual(withoutLoad.state);
    // 已有记录不被重复写入；坏数据回默认起点。
    expect(readKitchenEncounterSeedState(null).nextSerial).toBe(1);
    expect(resolveKitchenEncounterSeed(null, { chestSeed, source: westChase }).record.seed).toBe(first.record.seed);
  });

  it('seed 真正进入战斗创建：同 seed 同开局，不同 seed 改变蚀变/站位（不再固定 1）', () => {
    const base = buildKitchenEncounter({
      chasers: 2,
      kinds: ['cook', 'helper'],
      initiative: 'party',
    });
    const signature = (seed: number): string => {
      const setup = applyMinerInfiltration(base, seed, { rate: 1 });
      const state = buildPreviewState(setup, 'opening', seed);
      return JSON.stringify({
        setup: setup.enemies.map((enemy) => [enemy.art, enemy.codexId]),
        slots: state.enemies.map((enemy) => enemy.slot),
      });
    };
    const first = resolveKitchenEncounterSeed(undefined, { chestSeed, source: westChase });
    const second = resolveKitchenEncounterSeed(first.state, { chestSeed, source: eastChase });
    expect(signature(first.record.seed)).toBe(signature(first.record.seed));
    expect(signature(first.record.seed)).not.toBe(signature(second.record.seed));
    expect(first.record.seed).not.toBe(1);
    expect(second.record.seed).not.toBe(1);
    // 新周目/旧档缺 chestSeed（0）时，实际巡逻 source 也不会落回固定 1。
    const actual = resolveKitchenEncounterSeed(undefined, {
      chestSeed: 0,
      source: kitchenEncounterSourceKey({ clearedId: 'patrol.west', chasers: 1, initiative: 'party' }),
    });
    expect(actual.record.seed).not.toBe(1);
  });

  it('御膳房场景：payload 带 seed（正式走持久化派生，预览透传 this.seed）', () => {
    const payload = sliceBetween(kitchenScene, 'private buildBattlePayload(', 'private resolveEncounterSeed(');
    expect(payload).toContain('seed: this.resolveEncounterSeed(options),');
    const resolver = sliceBetween(
      kitchenScene,
      'private resolveEncounterSeed(',
      'protected override createBattleLaunch(',
    );
    expect(resolver).toContain('if (this.preview) return this.seed;');
    expect(resolver).toContain("this.bag.mapSnapshot('kitchen')");
    expect(resolver).toContain('resolveKitchenEncounterSeed(');
    expect(resolver).toContain("this.bag.saveMapSnapshot('kitchen', resolved.state)");
    expect(resolver).toContain('chestSeed: run.chestSeed ?? 0');
  });

  it('战斗场景读取 launch.seed，并用于蚀变、开局与预览（不是只写死 1）', () => {
    expect(battleScene).toContain('const rawSeed = context?.seed ?? launch?.seed;');
    expect(battleScene).toContain('this.seed = typeof rawSeed === \'number\' && Number.isFinite(rawSeed)');
    expect(battleScene).toContain('applyMinerInfiltration(\n        this.setup,\n        this.seed,');
    expect(battleScene).toContain('buildPreviewState(this.setup, this.phaseParam, this.seed)');
    expect(battleScene).toContain('createBattle(this.setup, this.seed)');
    expect(battleScene).toContain('buildPreviewState(this.setup, \'mid\', this.seed)');
    const kitchenReturn = sliceBetween(
      battleScene,
      "if (this.launchReturnTo === 'kitchen' || this.isKitchen) {",
      "void enterModule(this, 'ch01Dorm'",
    );
    expect(kitchenReturn).toContain('...(this.preview ? { seed: this.seed } : {})');
  });
});

describe('P2-3 突围战 phase=defeat 预览：非 defeat 终态回退重算 mid，不播假死亡/失败卡', () => {
  const gateParty = buildPartyFromRun(kunningBossVictoryPreviewRun(), { slot: 'left' });
  const gateSetup = buildKunningGateBattle(gateParty, {});

  it('seed 1–10 的突围战防御推演不会得到假 defeat 或 retreat；回退到可操作中局', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const state = buildPreviewState(gateSetup, 'defeat', seed);
      expect(state.phase, `seed=${seed}`).not.toBe('defeat');
      expect(state.phase, `seed=${seed}`).not.toBe('retreat');
      expect(['player', 'enemy'], `seed=${seed}`).toContain(state.phase);
      expect(state.activeId, `seed=${seed}`).not.toBeNull();
      // 回退必须是重算的 mid：与显式 mid 完全一致（不是伪造的失败终态）。
      const mid = buildPreviewState(gateSetup, 'mid', seed);
      expect(state.phase, `seed=${seed}`).toBe(mid.phase);
      expect(state.activeId, `seed=${seed}`).toBe(mid.activeId);
      expect(state.enemies.map((enemy) => enemy.slot), `seed=${seed}`).toEqual(
        mid.enemies.map((enemy) => enemy.slot),
      );
    }
  });

  it('静态突围 setup 同样回退（无 skills 的队伍走 driveToPlayerTurn 也能落回中局）', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const state = buildPreviewState(CH01_KUNNING_GATE_BATTLE, 'defeat', seed);
      expect(state.phase, `seed=${seed}`).not.toBe('defeat');
      expect(state.phase, `seed=${seed}`).not.toBe('retreat');
      expect(state.activeId, `seed=${seed}`).not.toBeNull();
    }
  });

  it('合法 defeat 预览仍保留（真实战败的 setup 不会被吞掉）', () => {
    const state = buildPreviewState(CH01_FIRST_BATTLE, 'defeat', 1);
    expect(state.phase).toBe('defeat');
    expect(state.party[0]!.hp).toBe(0);
  });

  it('场景源码：defeat 预览非 defeat 终态时把 phaseParam 改回 mid 并重建；预览死法只在 defeat 下走', () => {
    expect(previewSource).toContain("if (driven.phase === 'defeat') return driven;");
    expect(previewSource).toContain("return buildPreviewState(setup, 'mid', seed);");
    const initBlock = sliceBetween(
      battleScene,
      "if (this.preview && this.phaseParam !== 'opening') {",
      '/** victory 预览打输后的通用 mid 重算',
    );
    expect(initBlock).toContain("if (this.phaseParam === 'defeat' && this.state.phase !== 'defeat') {");
    expect(initBlock).toContain("this.phaseParam = 'mid';");
    expect(initBlock).toContain('this.rebuildMidPreviewState();');
    // 预览死亡演出（playerActor.die + showDefeatOverlay）只在 phaseParam 仍是 defeat 的分支里。
    const deathBlock = sliceBetween(
      battleScene,
      "if (this.preview && this.phaseParam === 'defeat') {",
      "if (this.preview && this.phaseParam === 'victory') {",
    );
    expect(deathBlock).toContain('this.playerActor?.die(');
    expect(deathBlock).toContain('this.showDefeatOverlay()');
  });
});
