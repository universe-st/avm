import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KUNNING_PREGATE_DEFLECT_LINES, KUNNING_SCRIPT, KUNNING_SCRIPT_IDS } from '../src/story/ch01-kunning';
import { KUNNING_GUIDE_OBJECTIVES, KUNNING_ACTIONS, KUNNING_NOTICES } from '../src/story/kunning-text';
import { KUNNING_ZONES } from '../src/map/rooms/ch01-kunning';
import { KUNNING_GUIDE_STAGES, kunningInteriorUnlocked } from '../src/map/core/kunning-guide-plan';
import { newKunningState } from '../src/app/kunning-state';

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const scene = read('src/world/kunning-scene-core.ts') + '\n' + read('src/scenes/ch01-kunning-scene.ts');
const story = read('src/story/ch01-kunning.ts');
const text = read('src/story/kunning-text.ts');
const guide = read('src/map/core/kunning-guide-plan.ts');

/** 玩家可见文案里不允许出现的剧透/说教词。 */
const SPOILER_WORDS = [
  '偷听角',
  '御笔废谕偏院',
  '现在乱翻这些废纸也没用',
  '先在附近寻找线索',
  '被无形的东西锁着',
  '先到前面看看',
] as const;

describe('坤宁宫引导：不露馅 / 不剧透 / 知识驱动 护栏', () => {
  it('剧本、HUD 文案、地图分区、场景源码里不出现剧透/说教词', () => {
    const corpus = [story, text, guide, scene, JSON.stringify(KUNNING_ZONES)].join('\n');
    for (const word of SPOILER_WORDS) {
      expect(corpus.includes(word), `出现剧透/说教词：${word}`).toBe(false);
    }
  });

  it('目标行只说去哪儿/为什么，不报解法（不含偷袭/偷听/朱线/背刺/转动/手谕）', () => {
    const objectives = Object.values(KUNNING_GUIDE_OBJECTIVES);
    expect(objectives.length).toBeGreaterThanOrEqual(11);
    for (const objective of objectives) {
      expect(objective.length).toBeGreaterThan(0);
      expect(objective, objective).not.toMatch(/偷袭|偷听|朱线|背刺|转动|手谕/);
    }
    // 引导阶段表全部引用同一份目标句真值。
    const allStageObjectives = new Set(KUNNING_GUIDE_STAGES.map((stage) => stage.objective));
    for (const objective of allStageObjectives) {
      expect(objectives).toContain(objective);
    }
  });

  it('地图分区名不含设计意图（偷听角 / 御笔废谕偏院），任务标题不含「偷听」', () => {
    for (const zone of KUNNING_ZONES) {
      expect(zone.title).not.toMatch(/偷听|废谕|御笔/);
    }
    expect(KUNNING_ZONES.find((zone) => zone.id === 'westAlley')?.title).toBe('西宫墙外巷');
    expect(KUNNING_ZONES.find((zone) => zone.id === 'edictCourt')?.title).toBe('东宫墙外巷');
    for (const stage of KUNNING_GUIDE_STAGES) {
      expect(stage.questTitle).not.toMatch(/偷听|废谕|手谕/);
    }
  });

  it('顺序软闸整段删除：不再导出 KUNNING_SEQUENCE_HINTS / needEavesdropFirst / listenWall，场景无软闸与倾听键', () => {
    expect(story.includes('KUNNING_SEQUENCE_HINTS')).toBe(false);
    expect(text.includes('needEavesdropFirst')).toBe(false);
    expect(KUNNING_ACTIONS).not.toHaveProperty('listenWall');
    expect(KUNNING_NOTICES).not.toHaveProperty('needEavesdropFirst');
    expect(scene).not.toContain('KUNNING_SEQUENCE_HINTS');
    expect(scene).not.toContain('trySequenceBlock');
    expect(scene).not.toContain('sequenceBlockArmed');
    expect(scene).not.toContain('eavesdropAction');
    expect(scene).not.toContain('KUNNING_ACTIONS.listenWall');
  });

  it('剧本不再有系统黄字行（5 条系统提示瘦身到 0 条）', () => {
    for (const id of KUNNING_SCRIPT_IDS) {
      for (const line of KUNNING_SCRIPT[id].lines) {
        expect(line.systemNote, `${id}: ${line.text}`).toBeUndefined();
        expect(line.speaker, `${id}: ${line.text}`).not.toBe('系统');
      }
    }
  });

  it('偏门 1-B 之后才发「借行头」提示：开场不指挥借行头，gateWarned 在门岗段收尾写入', () => {
    const openingText = KUNNING_SCRIPT.opening.lines.map((line) => line.text).join('\n');
    expect(openingText).not.toMatch(/借.*行头|偷袭|背刺/);
    const gateUnmaskedText = KUNNING_SCRIPT.gateUnmasked.lines.map((line) => line.text).join('\n');
    expect(gateUnmaskedText).toMatch(/行头/);
    const gateStart = scene.indexOf("this.startScript('gateUnmasked'");
    const gateBody = scene.slice(gateStart, gateStart + 600);
    expect(gateBody).toContain('state.gateWarned = true');
  });

  it('知识驱动解耦：手谕堆不再要求先偷听；墙根闲话无心防前置；心防无偏门前置', () => {
    const readStart = scene.indexOf('private readWastePile(');
    const readEnd = scene.indexOf('private readPaperDraft(', readStart);
    expect(readStart).toBeGreaterThan(0);
    expect(scene.slice(readStart, readEnd)).not.toContain('eavesdropSeen');

    const flushStart = scene.indexOf('private flushStoryTriggers(');
    const flushEnd = scene.indexOf('private startFountainSolvedSequence(', flushStart);
    const flushBody = scene.slice(flushStart, flushEnd);
    expect(flushBody).toMatch(/if \(this\.isInteriorUnlocked\(\) && !state\.eavesdropSeen && !state\.edictClue\)[\s\S]{0,260}this\.startScript\('eavesdrop'/);
    expect(flushBody).toMatch(/if \(!state\.barrierSeen\) \{[\s\S]{0,180}this\.startScript\('barrier'/);
    expect(flushBody).not.toContain('trySequenceBlock');
    expect(flushBody).not.toContain('gateInterrogated) {');

    const innerStart = scene.indexOf('private innerGateAction(');
    const innerEnd = scene.indexOf('private yangxinAction(', innerStart);
    const innerBody = scene.slice(innerStart, innerEnd);
    expect(innerBody).not.toContain('trySequenceBlock');
    expect(innerBody).not.toContain('gateInterrogated');
  });

  it('10 秒善变减压：门岗演出/对话期间世界冻结，倒计时不走', () => {
    // hardPaused() 含 scriptPlaying；敌人 update 在 isWorldPaused() 时提前 return，tickDisguiseState 在其后。
    expect(scene).toMatch(/protected override hardPaused\(\): boolean \{[\s\S]{0,260}this\.scriptPlaying/);
    const enemies = read('src/explore/features/enemies/field-enemies.ts');
    const pauseIdx = enemies.indexOf('if (this.ctx.isWorldPaused()) {');
    const tickIdx = enemies.indexOf('this.tickDisguiseState(dt);');
    expect(pauseIdx).toBeGreaterThan(0);
    expect(tickIdx).toBeGreaterThan(pauseIdx);
  });

  it('门禁先行：守卫在 1-C 说出放行规则 / 2-A 撤退回想之前宫内剧情锁定；旧档有宫内进度即视为已解锁', () => {
    const fresh = newKunningState();
    expect(kunningInteriorUnlocked(fresh)).toBe(false);
    // 仅 1-B 门岗拦下（gateWarned）或带废谕被拒（edictRejectedSeen）还不算知道「蒋妃 / 偏门规则」，不解锁。
    expect(kunningInteriorUnlocked({ ...fresh, gateWarned: true })).toBe(false);
    expect(kunningInteriorUnlocked({ ...fresh, gateWarned: true, edictRejectedSeen: true })).toBe(false);
    // 1-C 收尾守卫说出规则 / 2-A 撤退回想之后 → 解锁。
    expect(kunningInteriorUnlocked({ ...fresh, gateInterrogated: true })).toBe(true);
    expect(kunningInteriorUnlocked({ ...fresh, breakoutSeen: true })).toBe(true);
    // 0.1.137 及更早的旧档：只要已有任何宫内剧情进度就解锁（不倒退、不迁移）。
    for (const key of [
      'barrierSeen',
      'eavesdropSeen',
      'edictClue',
      'lionIntroSeen',
      'fountainSolvedSeen',
      'bossDefeated',
      'jiangfeiForm',
      'completed',
    ] as const) {
      expect(kunningInteriorUnlocked({ ...fresh, [key]: true }), key).toBe(true);
    }
  });

  it('门禁前对宫内不感兴趣：纸堆/内门无调查动作，偷听与心防段不触发；只给不含未获知识的短反应', () => {
    const edictStart = scene.indexOf('private edictAction(');
    const innerStart = scene.indexOf('private innerGateAction(');
    expect(edictStart).toBeGreaterThan(0);
    expect(innerStart).toBeGreaterThan(edictStart);
    expect(scene.slice(edictStart, innerStart)).toMatch(/if \(!this\.isInteriorUnlocked\(\)\) return null;/);
    const innerEnd = scene.indexOf('private yangxinAction(', innerStart);
    expect(scene.slice(innerStart, innerEnd)).toMatch(/if \(!this\.isInteriorUnlocked\(\)\) return null;/);
    const readStart = scene.indexOf('private readWastePile(');
    const readEnd = scene.indexOf('private readPaperDraft(', readStart);
    expect(scene.slice(readStart, readEnd)).toContain('if (!this.isInteriorUnlocked()) return;');
    expect(scene.slice(readEnd, readEnd + 300)).toContain('if (!this.isInteriorUnlocked()) return;');
    const pickStart = scene.indexOf('protected override pickAction(');
    const pickEnd = scene.indexOf('private leaveToCining(', pickStart);
    expect(scene.slice(pickStart, pickEnd)).toContain('this.isInteriorUnlocked() ? this.puzzles?.action() ?? null : null');

    const flushStart = scene.indexOf('private flushStoryTriggers(');
    const flushEnd = scene.indexOf('private startFountainSolvedSequence(', flushStart);
    const flushBody = scene.slice(flushStart, flushEnd);
    expect(flushBody).toMatch(/this\.isInteriorUnlocked\(\) && !state\.eavesdropSeen && !state\.edictClue/);
    expect(flushBody).toMatch(/else if \(!this\.isInteriorUnlocked\(\)\) \{[\s\S]{0,160}this\.deflectPreGateInnerGate\(\)/);
    expect(flushBody).toMatch(/this\.isInteriorUnlocked\(\) &&\s*aligned/);
    // 门禁前的撞膜拦截也不报「心防」：改走中性的「门推不开」提示与无震屏分支。
    const guardStart = scene.indexOf('protected override applyMovementGuard(');
    const guardEnd = scene.indexOf('// 通关后继续探索：养心殿尚未实现', guardStart);
    const guardBody = scene.slice(guardStart, guardEnd);
    expect(guardBody).toContain('if (!this.isInteriorUnlocked()) {');
    expect(guardBody).toMatch(/KUNNING_NOTICES\.preGateInnerGate/);
    // 门禁前正殿内门只是一扇关着的普通门：心防光膜不显形。
    const puzzlesSrc = read('src/world/kunning-puzzles.ts');
    expect(puzzlesSrc).toMatch(/get barrierVisible\(\): boolean \{[\s\S]{0,340}kunningInteriorUnlocked\(this\.ctx\.state\)/);

    // 门禁前的内心只用开场已知（养心殿偏门在东北边），不提心防 / 梦主 / 蒋妃 / 手谕 / 偷听。
    expect(KUNNING_PREGATE_DEFLECT_LINES).toHaveLength(1);
    const deflect = KUNNING_PREGATE_DEFLECT_LINES[0]!;
    expect(deflect.speaker).toBe('周全');
    expect(deflect.text).toMatch(/推不开/);
    expect(deflect.text).toMatch(/偏门/);
    expect(deflect.text).not.toMatch(/心防|梦主|蒋妃|手谕|偷听|机关|四狮/);
    expect(KUNNING_NOTICES.preGateInnerGate).not.toMatch(/心防|梦主|蒋妃|手谕|偷听/);
    expect(KUNNING_NOTICES.gateWarnRevisit).not.toMatch(/心防|梦主|蒋妃|手谕|偷听/);
  });

  it('已听过 1-B 后再空手靠近偏门：不重播整段门岗对话，只给轻提示', () => {
    expect(scene).toMatch(/if \(state\.gateWarned\) \{[\s\S]{0,200}KUNNING_NOTICES\.gateWarnRevisit/);
  });
});
