import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KUNNING_SCRIPT, KUNNING_SCRIPT_IDS } from '../src/story/ch01-kunning';
import { KUNNING_CUES } from '../src/story/ch01-kunning';
import { planKunningSegment } from '../src/world/kunning-script-cues';
import { KUNNING_ACTIONS } from '../src/story/kunning-text';
import { CH01_KUNNING_BATTLE_ID, CH01_KUNNING_GATE_BATTLE_ID, CH01_KUNNING_BOSS_BATTLE_ID } from '../src/battle/data/kunning-battle';
import { KUNNING_POINTS } from '../src/map/rooms/ch01-kunning';

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// 坤宁宫专属实现已拆到 src/world/kunning-scene-core.ts（子类入口仍为 src/scenes/ch01-kunning-scene.ts）。
const scene = read('src/world/kunning-scene-core.ts') + '\n' + read('src/scenes/ch01-kunning-scene.ts');
const baseScene = read('src/explore/explore-scene.ts');
const battleScene = read('src/scenes/battle-ch01-scene.ts');
const battlePlan = read('src/battle/kunning-scene-plan.ts');
const ciningScene = read('src/scenes/ch01-cining-scene.ts');
const ciningGuide = read('src/story/ch01-cining-guide.ts');
const ciningPuzzle = read('src/story/cining-puzzle.ts');

describe('坤宁宫场景接线护栏（源码级）', () => {
  it('场景 key / 模块 / main 注册 / 舞台 catalog', () => {
    expect(read('src/app/scene-keys.ts')).toContain("ch01Kunning: 'ch01-kunning'");
    expect(read('src/app/modules.ts')).toMatch(/ch01Kunning:\s*\{[\s\S]*?sceneKey:\s*SCENE_KEYS\.ch01Kunning/);
    expect(read('src/main.ts')).toContain("import { Ch01KunningScene } from './scenes/ch01-kunning-scene'");
    expect(read('src/main.ts')).toContain('Ch01KunningScene');
    expect(read('src/dev/stage-catalog.ts')).toContain('scene.ch01.kunning');
    expect(read('src/app/progress.ts')).toContain("'kunning.explore'");
    expect(read('src/app/progress.ts')).toContain("'kunning.done'");
  });

  it('场景不直接 this.load.*；资源全部走 ch01.kunning bundle；不写魔法资源 key', () => {
    expect(scene).not.toMatch(/this\.load\./);
    expect(scene).not.toContain("textures.load");
    expect(read('src/app/modules.ts')).toMatch(/ch01Kunning:[\s\S]*?'ch01\.kunning'/);
    expect(scene).toContain('KUNNING_ASSET_KEYS.clue');
    expect(scene).toContain('KUNNING_ASSET_KEYS.sfx.waterChime');
  });

  it('16 段剧本全部有接线：探索场景消费 13 段，1-D / 5-A / 5-B 由战斗场景内播', () => {
    for (const id of KUNNING_SCRIPT_IDS) {
      const exploredHere = scene.includes(`'${id}'`);
      const inBattle = battleScene.includes(id) || battlePlan.includes(id);
      expect(exploredHere || inBattle, `段 ${id} 必须有消费方`).toBe(true);
    }
    // 1-D 撤退 + 5-A/5-B 在战斗内插话（不重复在探索侧播）
    expect(battlePlan).toContain('gateRetreat');
    expect(battlePlan).toContain('bossTalkA');
    expect(battlePlan).toContain('bossTalkB');
    expect(scene).not.toContain("startScript('gateRetreat'");
    expect(scene).not.toContain("startScript('bossTalkA'");
  });

  it('场景不硬编码剧情台词：全部 KUNNING_SCRIPT 长句原文都不出现在场景源码', () => {
    for (const id of KUNNING_SCRIPT_IDS) {
      for (const line of KUNNING_SCRIPT[id].lines) {
        if (Array.from(line.text).length >= 14) {
          expect(scene.includes(line.text), `硬编码台词：${line.text.slice(0, 12)}…`).toBe(false);
        }
      }
    }
  });

  it('cue 计划按 beats 摊平（含 cue-only 拍 / 行前拍 / 收尾拍）', () => {
    const opening = planKunningSegment(KUNNING_SCRIPT.opening);
    expect(opening.cuesBeforeLine.length).toBe(KUNNING_SCRIPT.opening.lines.length);
    expect(opening.cuesBeforeLine[0]).toContain(KUNNING_CUES.openEyes);
    const solved = planKunningSegment(KUNNING_SCRIPT.fountainSolved);
    expect(solved.cuesBeforeLine[0]).toContain(KUNNING_CUES.waterConverge);
    expect(solved.cuesBeforeLine.flat()).toEqual(expect.arrayContaining([
      KUNNING_CUES.barrierShatter,
      KUNNING_CUES.doorOpen,
      KUNNING_CUES.jiangfeiRun,
    ]));
    const gate = planKunningSegment(KUNNING_SCRIPT.gatePass);
    expect(gate.trailingCues.length + gate.cuesBeforeLine.flat().length).toBeGreaterThan(3);
  });

  it('六幕触发：1-A/1-B/1-C/1-D/2-A/2-B/3-A/3-B/3-C/4-A/4-B/5-C/6-A', () => {
    expect(scene).toContain('startOpening');
    expect(scene).toContain("this.startScript('gateUnmasked'");
    expect(scene).toContain("this.startScript('gateInterrogate'");
    expect(scene).toContain("this.startScript('escapeReturn'");
    expect(scene).toContain("this.startScript('barrier'");
    expect(scene).toContain("this.startScript('eavesdrop'");
    expect(scene).toContain("this.startScript('edictPile'");
    expect(scene).toContain("this.startScript('clueFound'");
    expect(scene).toContain("this.startScript('fountainIntro'");
    expect(scene).toContain("this.startScript('fountainSolved'");
    expect(scene).toContain("this.startScript('bossFinish'");
    expect(scene).toContain("this.startScript('gatePass'");
    // 状态字段写盘
    expect(scene).toContain('state.openingSeen = true');
    expect(scene).toContain('state.edictClue = true');
    expect(scene).toContain('state.eavesdropSeen = true');
    expect(scene).toContain('state.lionIntroSeen = true');
    expect(scene).toContain('state.barrierSeen = true');
    expect(scene).toContain('state.breakoutSeen = true');
    expect(scene).toContain('state.gateInterrogated = true');
    expect(scene).toContain('state.jiangfeiForm = true');
    expect(scene).toContain('state.bossDefeated = true');
    expect(scene).toContain('completeKunningGate(state)');
  });

  it('战斗接线：三个 battle id + payload 约定（returnTo/carry/point/clearedIds/allowReturn/encounter）', () => {
    expect(scene).toContain('CH01_KUNNING_BATTLE_ID');
    expect(scene).toContain('CH01_KUNNING_GATE_BATTLE_ID');
    expect(scene).toContain('CH01_KUNNING_BOSS_BATTLE_ID');
    expect(scene).toContain("enterModule(this, 'battleKunning', launch)");
    expect(scene).toContain("returnTo: 'kunning'");
    expect(scene).toContain('resumeAt: \'explore\'');
    expect(scene).toContain('allowReturn: true');
    expect(scene).toContain('clearedIds');
    expect(scene).toContain('carry:');
    expect(scene).toContain('makeKunningCarry(run)');
    expect(scene).toContain('CH01_KUNNING_GATE_BATTLE_ID,');
    expect(scene).toContain('CH01_KUNNING_BOSS_BATTLE_ID,');
    expect(scene).toContain('KUNNING_POINTS.southWestSafe');
    expect(scene).toContain('KUNNING_POINTS.bossDefeatRespawn');
    expect(scene).toContain('outcome');
    expect(scene).toContain('battleId');
    // 与 battle-scene 实际返场字段一致
    expect(battleScene).toContain("enterModule(this, 'ch01Kunning'");
    expect(battleScene).toContain("outcome: 'retreat'");
    expect(battleScene).toContain("outcome: victory ? 'boss-victory' : 'defeat'");
    expect(battleScene).toContain('returnToKunning');
  });

  it('存档：saveKunningSlot / restoreSaveFromScene / 检查点 / 自动提交与节流探索写盘', () => {
    expect(scene).toContain('saveKunningSlot');
    // 读档恢复与 FieldBag 预览隔离已上收 ExploreScene 基类（坤宁宫仅保留 saveKunningSlot / writeSaveSlot）。
    expect(baseScene).toContain('restoreSaveFromScene');
    expect(scene).toContain("saveProgress('kunning.explore'");
    expect(scene).toContain("saveProgress('kunning.done'");
    expect(scene).toContain('commitStateNow');
    expect(scene).toContain('setKunningExplored');
    expect(scene).toContain('EXPLORE_SAVE_DEBOUNCE_MS');
    expect(scene).toContain('applyBattleReturn');
    expect(scene).toContain('clearKunningPatrol');
    // 预览不写盘由 FieldBag(this.preview, ...) 统一把关
    expect(baseScene).toContain('new FieldBag(this.preview, this.seed');
    expect(scene).toContain('saveProgress(\'kunning.done\', { preview: this.preview })');
  });

  it('世界模块接线：KunningGarden / KunningEnemies / KunningPuzzles / KunningChests / CiningFog / HUD / Map', () => {
    expect(scene).toContain('new KunningGarden(this.ctx)');
    expect(scene).toContain('new KunningEnemies(this.ctx');
    expect(scene).toContain('new KunningPuzzles(this.ctx)');
    expect(scene).toContain('new KunningChests(this.ctx)');
    expect(scene).toContain("memoryId: 'ch01.kunning'");
    expect(scene).toContain("location: '坤宁宫 / 宫苑'");
    expect(scene).toContain('this.guidePlan().objective');
    expect(scene).toContain('kunningGuidePlan(');
    expect(scene).toContain('buildKunningHud');
    // 区域地图 / 警觉条 / 背刺提示槽由 ExploreScene 基类统一创建。
    expect(baseScene).toContain('AreaMapController');
    expect(scene).toContain('KUNNING_MAP_TEXTURE_KEY');
    expect(baseScene).toContain('ExploreAlertBar');
    expect(baseScene).toContain('AttackOpportunityCue');
    // 底部操作槽（含背刺提示音）统一由 ExploreScene.syncHud 驱动，坤宁宫不再另写一份。
    expect(baseScene).toContain('backstabCue.sync');
    expect(scene).not.toContain('syncKunningQuests');
    expect(scene).not.toContain('override syncExposureBar');
    expect(scene).toContain('KUNNING_POINTS.ciningReturn');
    expect(scene).toContain('leaveToCining');
  });

  it('DEBUG 快照字段齐备，写操作仅预览/调试暴露', () => {
    expect(scene).toContain('window as unknown as { __avmKunning?: unknown }');
    for (const key of [
      "module: 'ch01Kunning'",
      "sceneKey: 'ch01-kunning'",
      'preview: this.preview',
      'reduced: this.reduced',
      'phase,',
      'ready: this.ready',
      'roomId:',
      'roomSize:',
      'tileSize:',
      'player: {',
      'state: stateSnapshot',
      'objective: this.objective.value',
      'notice: this.notice.value',
      'lastNotice: this.lastNotice',
      'interactLabel:',
      'interactAvailable:',
      'currentAction:',
      'battlePending:',
      'warping: this.warping',
      'expelling: this.expelling',
      'fogRevision:',
      'exploredCount:',
      'visibleCount:',
      'disguiseRemainingMs:',
      'enemies: enemiesDebug',
      'puzzle: puzzleDebug',
      'cgKey: this.cg?.currentKey ?? null',
    ]) {
      expect(scene, `debugSnapshot 缺 ${key}`).toContain(key);
    }
    expect(scene).toContain('waterConverged: this.puzzles.waterConverged');
    expect(scene).toContain('teleport: (col: number, row: number)');
    expect(scene).toContain('interact: (): unknown');
    expect(scene).toContain('attack: (): unknown');
    expect(scene).toContain('advance: (): unknown');
    expect(scene).toContain('skipDialogue: (): unknown');
    expect(scene).toContain('skipScript: (): unknown');
    expect(scene).toContain('openMap: (): unknown');
    expect(scene).toContain('setExposure: (value: number)');
    expect(scene).toContain('setDisguise: (ms = 10_000)');
    expect(scene).toContain('forceState: (partial: unknown)');
    expect(scene).toContain('const canWrite = this.preview || this.debug');
    expect(scene).toContain('if (!import.meta.env.DEV) return');
  });

  it('预览 phase / spot 初始落点与便利状态', () => {
    for (const phase of ['opening', 'explore', 'gate', 'fountain', 'boss', 'form', 'done']) {
      expect(scene).toContain(`'${phase}'`);
    }
    for (const spot of ['entrance', 'southStreet', 'hydrangea', 'westAlley', 'eavesdrop', 'backLane', 'edict', 'yangxin', 'court', 'pool', 'inner', 'return']) {
      expect(scene).toContain(`${spot}:`);
    }
    expect(scene).toContain('beginEunuchDisguise');
    expect(scene).toContain("this.previewPhase === 'gate'");
    expect(scene).toContain('debug');
    expect(scene).toContain('resolvePreviewSpot');
  });

  it('慈宁宫 → 坤宁宫联动：G8 不再「暂未开放」，北出口完成后进坤宁宫', () => {
    expect(ciningScene).toContain('leaveToKunning');
    expect(ciningScene).toContain("enterModule(this, 'ch01Kunning'");
    expect(ciningScene).toContain('fromCining: true');
    expect(ciningScene).toContain('CINING_EXIT_LEAVE_LABEL');
    expect(ciningScene).toContain("if (id === 'g8') this.leaveToKunning()");
    expect(ciningGuide).not.toContain('暂未开放');
    expect(ciningGuide).toContain('便进入坤宁宫');
    expect(ciningPuzzle).not.toContain('暂未开放');
    expect(ciningPuzzle).toContain('前往坤宁宫');
    expect(scene).toContain('fromKunning');
    expect(scene).toContain("enterModule(this, 'ch01Cining'");
    expect(scene).toContain('fromKunning: true');
    expect(ciningScene).toContain("data.fromKunning === true");
    expect(ciningScene).toContain("fromCining: true");
  });

  it('动作名来自 kunning-text 真值，不手写中文动作', () => {
    expect(read('src/world/kunning-puzzles.ts')).toContain('KUNNING_ACTIONS.rotateLion');
    expect(scene).toContain('KUNNING_ACTIONS.readMainEdict');
    expect(scene).toContain('KUNNING_ACTIONS.viewEdict');
    expect(scene).toContain('KUNNING_ACTIONS.reReadDraft');
    expect(scene).toContain('KUNNING_ACTIONS.enterInnerGate');
    expect(scene).toContain('KUNNING_ACTIONS.approachYangxin');
    expect(scene).toContain('KUNNING_ACTIONS.returnCining');
    // 「倾听墙内」交互键已删除（偷听改为靠近自动触发）。
    expect(scene).not.toContain('KUNNING_ACTIONS.listenWall');
    expect(scene).not.toContain('eavesdropAction');
    expect(KUNNING_ACTIONS.returnCining).toBe('返回慈宁宫');
    expect(KUNNING_POINTS.southWestSafe[0]).toBe(10);
    expect(KUNNING_POINTS.bossDefeatRespawn[0]).toBe(32);
    expect(CH01_KUNNING_BATTLE_ID).toBe('battle.ch01.kunning');
    expect(CH01_KUNNING_GATE_BATTLE_ID).toBe('battle.ch01.kunning.gate');
    expect(CH01_KUNNING_BOSS_BATTLE_ID).toBe('battle.ch01.kunning.boss');
  });

  it('坤宁宫底图显式取 __BASE 帧（战斗返场后 Phaser 4 firstFrame 不能落在 overhead 裁块帧上）', () => {
    const garden = read('src/world/kunning-garden.ts');
    const field = read('src/explore/features/garden/field-garden.ts');
    // Phaser 4 Texture.add：firstFrame 会从 __BASE 改成第一张 add 的裁块帧；
    // buildOverhead 给同一张底图加了 kun-oh-* 帧后，二次进入 buildTerrain 若省略 frame，
    // 就会取到小裁块并被 setDisplaySize 放成 8 倍巨幅马赛克（2026-12-29 返场实测）。
    // 唯一实现 FieldGarden 按配置把 frame 传给 add.image；坤宁宫地形/立物配置显式锁 '__BASE'。
    expect(garden).toMatch(/terrain:\s*\{\s*blocks:\s*gardenTerrainBlocksFromGrid\(KUNNING_MAP_BLOCKS,\s*KUNNING_MAP_TILE\),\s*frame:\s*'__BASE'/);
    expect(garden).toMatch(/frame:\s*'__BASE'[\s\S]*?\n\s*standees:\s*\{[\s\S]*?frame:\s*'__BASE'/);
    expect(field).toContain('const frame = block.frame ?? def.frame;');
    expect(field).toMatch(/frame !== undefined\s*\n\s*\? scene\.add\.image\(x, y, block\.key, frame\)/);
  });

  it('四狮莲池与泉脉贯通接线：water-converge → playWaterConverge，旧 water-heart/爱心/六狮文案清零', () => {
    expect(scene).toContain('this.puzzles?.playWaterConverge()');
    expect(scene).toContain("'water-converge'");
    expect(scene).not.toContain("'water-heart'");
    expect(scene).not.toContain('waterHeart');
    expect(scene).not.toMatch(/爱心|六狮|六尊|水心|泉池/);
    expect(scene).toContain("zone.id === 'poolCore'");
    expect(scene).toContain('private poolCoreBounds = kunningPoolCoreBounds()');
    expect(scene).toContain('this.puzzles?.playWaterConverge()');
    // 预览狮子数组一律取 4 项真值，不写 6 元素字面量
    expect(scene).not.toMatch(/lions\s*[:=]\s*\[\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,/);
    expect(scene).toContain('s.lions = [...KUNNING_LION_TARGET]');
  });

  it('全屏闪回 CG 接入与立绘/金圈/清理协同', () => {
    expect(scene).toContain('private cg: CgOverlay | null = null');
    expect(scene).toContain('this.cg = new CgOverlay(this, this.reduced)');
    expect(scene).toContain('this.syncLineCg(event.line)');
    expect(scene).toContain('this.cg?.destroy()');
    expect(scene).not.toContain('flashbackOverlay');
    expect(scene).not.toContain('spawnFlashbackOverlay');
    expect(scene).not.toContain('旧日 · 学堂');
    // 闪回暖光只做轻量边光（duration <450ms），不画相框卡片
    expect(scene).toContain('this.flashbackEdgeGlow(360, 0xffd79a)');
    expect(scene).toContain('this.flashbackEdgeGlow(380, 0xffe6b3)');
    // 对话/开幕/CG 期间每帧收敛隐藏 highlightRing
    expect(scene).toContain('this.dialogue !== null || this.openingActive || this.cg?.currentKey != null');
  });

  it('偷听剪影换真实太监贴图 + 单气泡居中；手谕特写三段分区不压字', () => {
    expect(scene).toContain('KITCHEN_CAST.eunuch');
    expect(scene).toContain('castScale(cast, texDir)');
    expect(scene).toContain('setTint(0x434d61)');
    expect(scene).toContain('characterDepth(spot.y, mapHeight)');
    expect(scene).toContain("this.add.text(0, 0, '……手谕……'");
    expect(scene).toContain('const bw = bubbleText.width + 44');
    expect(scene).not.toContain('fillCircle(-45, -86, 20)');
    // 手谕特写：标题/图/底注顺序相加 + 新文案 + KUNNING_ASSET_KEYS.clue
    expect(scene).toContain('手谕残页 · 引泉图样');
    expect(scene).toContain('背面朱笔：圈旁朱线箭头标示狮口朝向');
    expect(scene).toContain('const imageTop = titleTop + titleH + gap');
    expect(scene).toContain('const footerTop = imageTop + imgH + gap');
    expect(scene).not.toContain('爱心手谕');
    // 任务面板新口径
    expect(scene).toContain('墙内谈到了手谕与东边废纸堆。');
    expect(scene).toContain('手谕引泉图');
    expect(scene).toContain('四狮引水入池');
  });

  it('带废谕去养心殿被拒接线：edictRejectedSeen 只首次触发 + 不占 gateInterrogated', () => {
    expect(scene).toContain("this.startScript('gateEdictRejected')");
    expect(scene).toContain('shouldTriggerKunningEdictRejected');
    expect(scene).toContain('state.edictRejectedSeen = true');
    expect(scene).not.toContain('lastEdictRejectedAt');
    expect(scene).toContain('edictRejectCount');
    expect(scene).toContain("this.startScript('gateInterrogate'");
  });

  it('知识驱动无顺序软闸：三句软闸/needEavesdropFirst/倾听键全部清零；1-B 之后才切借行头引导', () => {
    expect(scene).not.toContain('KUNNING_SEQUENCE_HINTS');
    expect(scene).not.toContain('sequenceBlockArmed');
    expect(scene).not.toContain('trySequenceBlock');
    expect(scene).not.toContain('needEavesdropFirst');
    expect(scene).toContain('state.gateWarned = true');
    // 手谕堆不再要求先偷听（readWastePile 内没有 eavesdropSeen 判断）。
    const readStart = scene.indexOf('private readWastePile(');
    const readEnd = scene.indexOf('private readPaperDraft(', readStart);
    expect(scene.slice(readStart, readEnd)).not.toContain('eavesdropSeen');
    // 靠近西墙自动触发 eavesdrop：flushStoryTriggers 里 eavesdrop 的启动条件不含 barrierSeen。
    const flushStart = scene.indexOf('private flushStoryTriggers(');
    const flushEnd = scene.indexOf('private startFountainSolvedSequence(', flushStart);
    const flushBody = scene.slice(flushStart, flushEnd);
    expect(flushBody).toContain("this.startScript('eavesdrop'");
    expect(flushBody).not.toContain('barrierSeen) {\n          this.trySequenceBlock');
    // 心防不再要求先去过偏门（innerGateAction / flushStoryTriggers 都没有 gateInterrogated 前置）。
    expect(flushBody).not.toContain('gateInterrogated) {\n          this.trySequenceBlock');
  });

  it('地图分区直接提供格坐标（不乘 tileSize），避免点击地图卡死', () => {
    // 分区唯一真值在 kunning-map.ts 的 kunningAreaMapDrawSpec，场景只传房间/探索/玩家/朝向。
    expect(scene).not.toMatch(/zone\.rect\[0\]\s*\*\s*this\.room\.tileSize/);
    expect(scene).not.toMatch(/zones:\s*KUNNING_ZONES\.map/);
    const kunningMap = read('src/ui/kunning-map.ts');
    expect(kunningMap).toContain('zones: KUNNING_ZONES.map((zone) => ({ title: zone.title, rect: zone.rect }))');
  });

  it('1-C 门禁盘问「身上微光闪烁」只作用于替身本体，不闪整屏相机', () => {
    // 用户反馈：变成太监期间在门禁对话时整个画面疯狂闪烁。
    // 根因：disguise-flicker 拍后 updateCueAnimations 每 260ms 调 cameras.main.flash。
    const cueAnimations = scene.slice(
      scene.indexOf('private updateCueAnimations'),
      scene.indexOf('private spawnJiangfeiNpc'),
    );
    expect(cueAnimations).toContain('setDisguiseFlicker');
    expect(cueAnimations).not.toMatch(/cameras\.main\.flash\(/);
    expect(scene).not.toContain('nextFlickerAt');
    // 减少动效（reduced）时熄灭微光。
    expect(scene).toContain('this.disguiseFlickering && !this.reduced');
    // 微光落在 CiningDisguiseBody 的柔光上，关闭即隐藏、销毁即清理。
    const body = read('src/actors/cining-disguise.ts');
    expect(body).toContain('addSoftGlow(scene');
    expect(body).toContain('setFlicker(on: boolean)');
    expect(body).toContain('pulseFlicker(dtMs: number, position: MapPoint)');
    expect(body).toContain('this.flickerGlow.destroy()');
    const enemies = read('src/explore/features/enemies/field-enemies.ts');
    expect(enemies).toContain('setDisguiseFlicker(on: boolean, dtMs = 0)');
    expect(enemies).toContain('this.disguiseBody.pulseFlicker(dtMs, this.ctx.player.position)');
  });
});
