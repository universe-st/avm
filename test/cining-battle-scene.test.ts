import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BattleArena } from '../src/battle/types';
import { BUNDLES, collectAssets } from '../src/assets/bundles';
import { BATTLE_ASSET_KEYS } from '../src/assets/keys';
import { buildCiningEncounter } from '../src/battle/data/cining-encounter';
import { buildKitchenEncounter } from '../src/battle/data/kitchen-encounter';

/**
 * 慈宁宫战斗的**场景接线**（2026-12-19 C3，源码级）。
 *
 * 纯逻辑证明不了「场景真的这么接」——这里锁三件事：
 * - 同一个战斗场景按 `arena` 分三路（金殿 / 御膳房 / 慈宁宫），返场走同一条 `returnToOrigin`；
 * - 慈宁宫返场发 `ch01Cining` + `ciningReturnPayload`（不手写第二套清怪/钥匙判定）；
 * - 庭院底图 key 只登记一次，且在 `battle.cining` 闭包里（换了模块名也不会静默变黑底）。
 */

const root = process.cwd();
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const scene = read('src/scenes/battle-ch01-scene.ts');
const previewSource = read('src/battle/core/preview.ts');
const carrySource = read('src/battle/data/cining-encounter.ts');
const modalsSource = read('src/ui/battle-ch01-modals.ts');

function closureKeys(moduleId: keyof typeof BUNDLES): readonly string[] {
  return collectAssets(BUNDLES[moduleId].dependsOn ?? []).map((asset) => asset.key);
}

describe('场景路由 · 三个 arena 共用一个战斗场景', () => {
  it('BattleArena 认 cining（类型层，写错字编译就红）', () => {
    const arena: BattleArena = 'cining';
    expect(arena).toBe('cining');
  });

  it('场景有 isCining / isEncounterBattle，且底图按 arena 分三路', () => {
    expect(scene).toContain("return this.setup.arena === 'cining';");
    expect(scene).toContain('return this.isKitchen || this.isCining;');
    expect(scene).toContain('this.isCining');
    expect(scene).toContain('BATTLE_ASSET_KEYS.stage.ciningCourt');
  });

  it('HUD 地点/副标题、战斗速度、引导文案、敌人节奏都走共用口径', () => {
    expect(scene).toContain("? '梦域 / 慈宁宫'");
    expect(scene).toContain("subtitle: this.isEncounterBattle ? '遭遇战 · 十一点位' : '剧情战 · 十一点位'");
    expect(scene).toContain('return this.isEncounterBattle ? controlSettings(this.preview).battleSpeed : 1;');
    expect(scene).toContain('kitchen: this.isEncounterBattle, pending: !!this.state.pendingMove');
    expect(scene).toContain('this.isEncounterBattle && this.previousEnemy');
  });

  it('没给旋钮的静态舞台仍走 resolveBattleSetup（太监 + 金吾卫对照双怪）', () => {
    // `hasPreviewKnobs` 为假时不能拿 buildCiningEncounter 顶掉静态双怪——否则
    // `?stage=battle.ch01.cining` 会静默变成「两只太监」，图鉴/掉落验收就对不上了。
    expect(scene).toContain('const hasPreviewKnobs =');
    expect(scene).toContain('this.setup = input ? buildCiningEncounter(input) : resolveBattleSetup(encounterId);');
  });

  it('慈宁宫编制只走 buildCiningEncounter（不套御膳房的模板）', () => {
    expect(scene).toContain('buildCiningEncounter(input)');
    expect(scene).toContain("encounterId === CH01_CINING_BATTLE_ID");
    // 预览旋钮 enemies=4|8 对慈宁宫同样生效（4→2 追→场上 4；8→4 追→场上 4+援军 4）。
    expect(scene).toContain('Math.max(1, Math.ceil(previewEnemies / 2))');
  });

  it('两类敌人不会串场：慈宁宫不引用 KITCHEN_ENEMY_TEMPLATES', () => {
    expect(scene).not.toContain('KITCHEN_ENEMY_TEMPLATES');
  });
});

describe('返场 · 胜利与失败同一条路由', () => {
  it('胜利与失败都只调 returnToOrigin，不在模态里各写一遍', () => {
    const victory = scene.slice(scene.indexOf('private showVictoryOverlay'), scene.indexOf('private showDefeatOverlay'));
    const defeat = scene.slice(scene.indexOf('private showDefeatOverlay'), scene.indexOf('private openMenu'));
    expect(victory).toContain('this.returnToOrigin(true);');
    expect(defeat).toContain('this.returnToOrigin(false);');
    // 旧的两份手写 payload 已经收进 returnToOrigin：模态里不该再各拼一次。
    expect(victory).not.toContain("enterModule(this, 'ch01Kitchen'");
    expect(defeat).not.toContain("enterModule(this, 'ch01Kitchen'");
  });

  it('慈宁宫返场发 ch01Cining + ciningReturnPayload', () => {
    const helper = scene.slice(scene.indexOf('private returnToOrigin'), scene.indexOf('private showVictoryOverlay'));
    expect(helper).toContain("enterModule(");
    expect(helper).toContain("'ch01Cining'");
    expect(helper).toContain('ciningReturnPayload(this.ciningLaunch?.encounter ?? null, {');
    // 落点（含 heading）原样带回。
    expect(helper).toContain('...(this.launchPoint ? { point: this.launchPoint } : {})');
  });

  it('返场把整份周目快照原样带回（机关/箱子/已清怪不因 new FieldBag() 丢失）', () => {
    const helper = scene.slice(scene.indexOf('private returnToOrigin'), scene.indexOf('private showVictoryOverlay'));
    // 快照原样带回；预览额外把 `run` 换成战后内存周目（见「carry.run」那组）。
    expect(helper).toContain('...this.ciningLaunch.carry,');
    expect(helper).toContain("...(this.preview && this.battleSettled ? { run: this.run } : {})");
    // 进战时就把它存进 ciningLaunch，返场才有东西可还。
    expect(scene).toContain('...(launch?.carry ? { carry: launch.carry } : {})');
  });

  it('御膳房返场语义没被改写：战败不带 cleared', () => {
    const helper = scene.slice(scene.indexOf('private returnToOrigin'), scene.indexOf('private showVictoryOverlay'));
    expect(helper).toContain('...(victory && this.launchClearedEnemyId ? { cleared: this.launchClearedEnemyId } : {})');
  });

  it('菜单的存档可用性/场景名认 battleCining', () => {
    expect(scene).toContain("module: this.isCining ? 'battleCining' : this.isKitchen ? 'battleKitchen' : 'battleCh01'");
    expect(scene).toContain("? '慈宁宫 · 遭遇战'");
  });

  it('开启验收后门回显 arena / returnTo / cining 事实（截图之外的机器证据）', () => {
    expect(scene).toContain('arena: this.setup.arena,');
    expect(scene).toContain('returnTo: this.launchReturnTo,');
    expect(scene).toContain('keyHolder: this.ciningLaunch?.encounter.keyHolder === true,');
  });
});

describe('终局路径 · 预览 victory 必须真打赢（不再伪造胜利）', () => {
  it('演示等级队伍经正常 reducer 实打获胜（Lv.6 × 标准双怪）', async () => {
    const { buildPreviewState } = await import('../src/battle/core/preview');
    const { ciningVictoryPreviewRun, CINING_VICTORY_PREVIEW_LEVEL } = await import(
      '../src/battle/data/cining-encounter'
    );
    const { CH01_CINING_BATTLE } = await import('../src/battle/data/ch01-cining');
    const { buildPartyFromRun } = await import('../src/battle/data/party');
    const run = ciningVictoryPreviewRun();
    expect(run.party[0]!.level).toBe(CINING_VICTORY_PREVIEW_LEVEL);
    const setup = { ...CH01_CINING_BATTLE, party: buildPartyFromRun(run, { slot: 'left' }) };
    // 种子 1–12 全胜：不是挑出来的一个幸运种子。
    for (let seed = 1; seed <= 12; seed += 1) {
      const state = buildPreviewState(setup, 'victory', seed);
      expect(state.phase, `seed=${seed}`).toBe('victory');
      expect(state.enemies.every((enemy) => enemy.hp === 0)).toBe(true);
    }
  });

  it('Lv.1 标准预览队伍打不赢（证明演示等级是「真打」，不是把对方血量清零）', async () => {
    const { buildPreviewState } = await import('../src/battle/core/preview');
    const { CH01_CINING_BATTLE } = await import('../src/battle/data/ch01-cining');
    const { previewRun } = await import('../src/rpg/run-state');
    const { buildPartyFromRun } = await import('../src/battle/data/party');
    const setup = { ...CH01_CINING_BATTLE, party: buildPartyFromRun(previewRun(), { slot: 'left' }) };
    const state = buildPreviewState(setup, 'victory', 7);
    expect(state.phase).not.toBe('victory');
  });

  it('没有 forceVictoryFrame 这条伪造路径（源码级，防回归）', () => {
    expect(scene).not.toContain('forceVictoryFrame');
    expect(previewSource).not.toContain('forceVictoryFrame');
  });

  it('victory 预览打输时退回**重算的 mid**，不把失败画成胜利', () => {
    expect(scene).toContain('this.phaseParam = \'mid\';');
    expect(scene).toContain('this.state = buildPreviewState(this.setup, \'mid\', this.seed);');
    // 演示周目只给「显式 victory 预览 + 慈宁宫」，正式与其它 phase 一字不改。
    expect(scene).toContain("this.preview && this.phaseParam === 'victory' && isCiningEncounter");
    expect(scene).toContain('carriedRun ?? (wantsCiningVictoryPreview ? ciningVictoryPreviewRun() : previewRun())');
  });

  it('beginTurn / refreshTurnState 有终局护栏（旧写法会 beginTurn ↔ refreshTurnState 无限递归）', () => {
    const begin = scene.slice(scene.indexOf('private beginTurn'), scene.indexOf('private refreshTurnState'));
    expect(begin).toContain("if (this.state.phase === 'victory') {");
    expect(begin).toContain("if (this.state.phase === 'defeat') {");
    expect(begin.indexOf("if (this.state.phase === 'victory') {")).toBeLessThan(
      begin.indexOf('const turn = startNextTurn(this.state, this.setup);'),
    );
    const refresh = scene.slice(
      scene.indexOf('private refreshTurnState'),
      scene.indexOf('private runEnemyTurn'),
    );
    expect(refresh).toContain("if (!active && this.state.phase === 'victory') {");
    expect(refresh).toContain("if (!active && this.state.phase === 'defeat') {");
  });
});

describe('预览周目 · carry.run 能读能回，不覆盖正式进度', () => {
  it('进战读 carry.run（坏数据退回 Lv.1 样本）', () => {
    expect(scene).toContain('const carriedRun = this.preview ? readCiningCarryRun(launch?.carry) : null;');
    expect(carrySource).toContain('return normalizeRunState(carry.run);');
    expect(scene).toContain('this.run = this.preview');
  });

  it('预览结算把这份内存周目推进到战后，但一次也不 saveRunState', () => {
    const settle = scene.slice(
      scene.indexOf('private settleBattleOnce'),
      scene.indexOf('private settlementReport'),
    );
    expect(settle).toContain('if (this.isCining) this.run = applyDrops(result.run, this.settlementDrops);');
    // 预览分支在写盘之前 return。
    const previewBranch = settle.slice(settle.indexOf('if (this.preview)'));
    expect(previewBranch.indexOf('return;')).toBeGreaterThanOrEqual(0);
    expect(settle).toContain('saveRunState(nextRun);');
  });

  it('返场 payload 的 carry 带上战后 run（仅预览 + 已结算）', () => {
    const helper = scene.slice(scene.indexOf('private returnToOrigin'), scene.indexOf('private showVictoryOverlay'));
    expect(helper).toContain('...(this.preview && this.battleSettled ? { run: this.run } : {})');
  });
});

describe('预览返场 · 探索预览能回慈宁宫，standalone 预览不变', () => {
  it('按钮组按 allowReturn 分流，预览仍不写盘', () => {
    expect(modalsSource).toContain('callbacks.preview && callbacks.allowReturn !== true');
    expect(modalsSource).toContain('options.preview && options.allowReturn !== true');
    // 允许返场的分支走 onReturn / onWake（正式结算同一入口），没有另起一套写盘路径。
    const victory = modalsSource.slice(
      modalsSource.indexOf('export function openBattleVictory'),
      modalsSource.indexOf('export function ', modalsSource.indexOf('export function openBattleVictory') + 10),
    );
    expect(victory).toContain('callbacks.onReturn()');
    const defeat = modalsSource.slice(
      modalsSource.indexOf('export function openBattleDefeat'),
      modalsSource.indexOf('export function openBattleVictory'),
    );
    expect(defeat).toContain('options.onWake()');
  });

  it('场景：显式 allowReturn 或「带 carry 的预览」都能返场；不靠 preview=false', () => {
    expect(scene).toContain(
      'this.launchAllowReturn = launch?.allowReturn === true || (this.preview && launch?.carry !== undefined);',
    );
    // 胜利卡、失败卡 + 验收快照回显，共三处（前两处是 UI 行为，第三处只读）。
    expect(scene.split('allowReturn: this.launchAllowReturn,').length - 1).toBe(3);
    // 预览开关本身没有被「可返场」改写。
    expect(scene).not.toContain('this.preview = false');
  });

  it('慈宁宫战败按钮写「回慈宁宫」，不写会误导成重打的「重来」', () => {
    expect(scene).toContain("wakeLabel: this.isCining ? '回慈宁宫' : this.isEncounterBattle ? '重来' : '醒来',");
    // 御膳房/金殿的标签没被改动。
    expect(scene).toContain("this.isEncounterBattle ? '重来' : '醒来'");
  });

  it('返场仍走 returnToOrigin：预览带 carry.run，正式不带预览 run', () => {
    expect(scene).toContain('this.returnToOrigin(true);');
    expect(scene).toContain('this.returnToOrigin(false);');
    const helper = scene.slice(scene.indexOf('private returnToOrigin'), scene.indexOf('private showVictoryOverlay'));
    expect(helper).toContain('...(this.preview && this.battleSettled ? { run: this.run } : {})');
  });
});

describe('庭院底图 · key 只登记一次', () => {
  it('battle.cining 闭包里带庭院底图，且 key 与场景常量同源', () => {
    const bundle = BUNDLES['battle.cining'];
    expect(bundle).toBeTruthy();
    const keys = collectAssets(['battle.cining']).map((asset) => asset.key);
    expect(keys).toContain(BATTLE_ASSET_KEYS.stage.ciningCourt);
    // 这个包自己的 assets 只该有「庭院底图」一张；其余素材靠 `dependsOn: ['battle.kitchen']` 复用。
    expect(BUNDLES['battle.cining'].assets.map((asset) => asset.key)).toEqual([
      BATTLE_ASSET_KEYS.stage.ciningCourt,
    ]);
    // 复用太监/禁军八向：底图包不重复登记它们，只依赖 battle.kitchen。
    expect(bundle.dependsOn).toEqual(['battle.kitchen']);
    expect(closureKeys('battle.kitchen')).toContain(BATTLE_ASSET_KEYS.player.idleRight);
  });

  it('全仓只登记一次这个 key（重复登记 assets:check 会红，这里提前拦）', () => {
    const raw = read('src/assets/bundles.ts');
    const hits = raw.split(`'${BATTLE_ASSET_KEYS.stage.ciningCourt}'`).length - 1;
    expect(hits).toBe(1);
  });
});

describe('编制两侧互不污染', () => {
  it('慈宁宫的怪不会混进御膳房模板，反之亦然', () => {
    const cining = buildCiningEncounter({ chasers: 2, kinds: ['eunuch', 'guard'] });
    const kitchen = buildKitchenEncounter({ chasers: 2, kinds: ['cook', 'helper'] });
    const ciningCodex = [...cining.enemies, ...(cining.reserve ?? [])].map((enemy) => enemy.codexId);
    const kitchenCodex = [...kitchen.enemies, ...(kitchen.reserve ?? [])].map((enemy) => enemy.codexId);
    expect(ciningCodex).not.toContain('cook-phantom');
    expect(ciningCodex).not.toContain('helper-phantom');
    expect(kitchenCodex).not.toContain('guard-forged');
    expect(cining.arena).not.toBe(kitchen.arena);
  });
});
