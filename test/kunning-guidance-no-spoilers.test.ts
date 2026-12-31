import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KUNNING_SCRIPT, KUNNING_SCRIPT_IDS } from '../src/story/ch01-kunning';
import { KUNNING_GUIDE_OBJECTIVES, KUNNING_ACTIONS, KUNNING_NOTICES } from '../src/story/kunning-text';
import { KUNNING_ZONES } from '../src/map/rooms/ch01-kunning';
import { KUNNING_GUIDE_STAGES } from '../src/map/core/kunning-guide-plan';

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
    expect(flushBody).toMatch(/if \(!state\.eavesdropSeen && !state\.edictClue\)[\s\S]{0,260}this\.startScript\('eavesdrop'/);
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
});
