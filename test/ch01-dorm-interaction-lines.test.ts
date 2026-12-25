import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CH01_NODES,
  CH01_OBJECTIVES,
  CH01_WINDOW_LINES_AFTER_ZHENG,
  CH01_WINDOW_LINES_BEFORE_ZHENG,
  dormNodeLines,
  type Ch01NodeId,
  type DormInteractionState,
} from '../src/story/ch01-dorm';
import { Ch01Flow, type Ch01Event } from '../src/story/ch01-flow';
import { reduceStateCues, stateCuesOfLine, type DialogueLine } from '../src/story/dialogue';

/**
 * 寝室交互点选行护栏（2026-12-25 邮件 uid=276）。
 *
 * 用户原话：「开局还没有和郑卿交互过时，和窗户交互不需要这句。因为周全还不知道要叫救护车。
 * 修复一下寝室剧情里有类似情况的交互点。」
 *
 * 守三层：
 * 1. 纯选行 `dormNodeLines()`：`window` 按 flow 状态分流，其余交互点原样；
 * 2. 流程状态机 `Ch01Flow`：开局探索 → 看窗 3 句（无救护车）→ 叫醒郑卿 → 看窗原 4 句；
 *    其余交互点在各自可达状态下没有越界知识；
 * 3. 源码护栏：唯一真值在 `src/story/`，场景只消费事件里的 `lines`，不硬编码台词。
 */

const BEFORE_ZHENG: DormInteractionState = {
  phase: 'explore',
  talkedZheng: false,
  phoneFound: false,
};

const AFTER_ZHENG: DormInteractionState = {
  phase: 'explore',
  talkedZheng: true,
  phoneFound: false,
};

function pickDialogue(events: readonly Ch01Event[]) {
  const event = events.find(
    (entry): entry is Extract<Ch01Event, { type: 'dialogue' }> => entry.type === 'dialogue',
  );
  if (!event) throw new Error(`期望 dialogue 事件，实际：${JSON.stringify(events)}`);
  return event;
}

function texts(lines: readonly DialogueLine[]): string[] {
  return lines.map((line) => line.text);
}

describe('寝室选行纯函数：window 按 talkedZheng / phoneFound 分流', () => {
  it('开局未与郑卿交互（talkedZheng=false）：只播前 3 句，逐句不含救护车/沉睡症', () => {
    const lines = dormNodeLines('window', BEFORE_ZHENG);
    expect(lines).toBe(CH01_WINDOW_LINES_BEFORE_ZHENG);
    expect(texts(lines)).toEqual([
      '窗外是空荡荡的操场。',
      '明明是周六，连个打球的人都没有。',
      '（奶奶也出远门了，家里没人。回去也是一个人，还不如在学校待着。）',
    ]);
    expect(lines.some((line) => line.speaker === '周全' && line.text.includes('救护车'))).toBe(false);
    const joined = texts(lines).join('');
    expect(joined).not.toContain('救护车');
    expect(joined).not.toContain('沉睡症');
    expect(joined).not.toContain('120');
    // 前 3 句是气氛独白，不带任何状态型 cue（不切曲/不改目标）。
    for (const line of lines) expect(stateCuesOfLine(line)).toEqual({});
    expect(reduceStateCues(lines, 0)).toEqual({});
  });

  it('已与郑卿交互但未找到手机：原 4 句与最后一句的情绪 cue 一字不改', () => {
    const lines = dormNodeLines('window', AFTER_ZHENG);
    expect(lines).toBe(CH01_WINDOW_LINES_AFTER_ZHENG);
    expect(texts(lines)).toEqual([
      '窗外是空荡荡的操场。',
      '明明是周六，连个打球的人都没有。',
      '（奶奶也出远门了，家里没人。回去也是一个人，还不如在学校待着。）',
      '……不对，我这是在干什么？赶紧叫救护车啊。',
    ]);
    expect(lines).toHaveLength(4);
    expect(lines[3]).toEqual({
      speaker: '周全',
      text: '……不对，我这是在干什么？赶紧叫救护车啊。',
      emotion: 'surprised',
      portraitEmotion: 'shocked',
    });
    // 前 3 句与开局变体逐项一致（只是多出第 4 句收尾）。
    expect(lines.slice(0, 3)).toEqual(CH01_WINDOW_LINES_BEFORE_ZHENG);
    // 规范节点仍保存完整原稿，旧测试/总览遍历不会漏行。
    expect(CH01_NODES.window.lines).toBe(CH01_WINDOW_LINES_AFTER_ZHENG);
  });

  it('after / prep / complete 等非探索阶段，以及异常组合：都不出现救护车收尾', () => {
    const states: readonly DormInteractionState[] = [
      { phase: 'intro', talkedZheng: false, phoneFound: false },
      { phase: 'dream', talkedZheng: true, phoneFound: true },
      { phase: 'battle', talkedZheng: true, phoneFound: true },
      { phase: 'after', talkedZheng: true, phoneFound: true },
      { phase: 'prep', talkedZheng: true, phoneFound: true },
      { phase: 'complete', talkedZheng: true, phoneFound: true },
      // 防御性分支：正常流程到不了，但纯函数也不能把「已找到手机」当成还在找救护车。
      { phase: 'explore', talkedZheng: true, phoneFound: true },
      { phase: 'explore', talkedZheng: false, phoneFound: true },
    ];
    for (const state of states) {
      const lines = dormNodeLines('window', state);
      expect(lines, `${state.phase} talkedZheng=${state.talkedZheng} phoneFound=${state.phoneFound}`).toEqual(
        CH01_WINDOW_LINES_BEFORE_ZHENG,
      );
      expect(texts(lines).join('')).not.toContain('救护车');
    }
  });

  it('其余交互点在各状态下原样返回节点台词（不误改没问题的文案）', () => {
    const others: readonly Ch01NodeId[] = [
      'intro',
      'zheng',
      'zheng-repeat',
      'phone-locked',
      'phone',
      'dream',
      'after',
      'complete',
      'desk',
      'bed',
      'door',
    ];
    for (const id of others) {
      expect(dormNodeLines(id, BEFORE_ZHENG), id).toBe(CH01_NODES[id].lines);
      expect(dormNodeLines(id, AFTER_ZHENG), id).toBe(CH01_NODES[id].lines);
    }
    // 风味交互的现有文案在两种 explore 状态下都成立，不应提到后面才知道的沉睡症/救护车。
    for (const id of ['desk', 'bed', 'door'] as const) {
      const joined = texts(CH01_NODES[id].lines).join('');
      expect(joined, id).not.toContain('救护车');
      expect(joined, id).not.toContain('沉睡症');
    }
    expect(texts(CH01_NODES['phone-locked'].lines)).toEqual([
      '手机压在桌上那摞书下面。先看看老郑怎么了。',
    ]);
    expect(texts(CH01_NODES['zheng-repeat'].lines)).toEqual([
      '呼噜噜——咯。',
      '万一真是沉睡症可就不妙了，赶紧叫救护车吧。',
    ]);
  });
});

describe('Ch01Flow 状态机：开局看窗不出戏，叫醒郑卿后保留原收尾', () => {
  it('explore 未与郑卿交互：手机锁定/桌/床/门/窗都不提沉睡症或救护车', () => {
    const flow = new Ch01Flow({ previewPhase: 'explore' });
    flow.start();

    const window = pickDialogue(flow.interact('window'));
    expect(window.nodeId).toBe('window');
    expect(window.lines).toEqual(CH01_WINDOW_LINES_BEFORE_ZHENG);
    expect(texts(window.lines).join('')).not.toContain('救护车');
    flow.nodeCompleted();
    expect(flow.state).toMatchObject({
      phase: 'explore',
      talkedZheng: false,
      phoneFound: false,
      objective: CH01_OBJECTIVES.wakeZheng,
    });

    // 手机：只提示先看郑卿（原句原样）。
    const locked = pickDialogue(flow.interact('phone'));
    expect(locked.nodeId).toBe('phone-locked');
    expect(locked.lines).toBe(CH01_NODES['phone-locked'].lines);
    expect(texts(locked.lines).join('')).not.toContain('救护车');
    flow.nodeCompleted();

    // 桌 / 床 / 门：现有风味文案原样，且没有越界知识。
    for (const id of ['desk', 'bed', 'door'] as const) {
      const event = pickDialogue(flow.interact(id));
      expect(event.nodeId).toBe(id);
      expect(event.lines).toBe(CH01_NODES[id].lines);
      expect(texts(event.lines).join('')).not.toMatch(/救护车|沉睡症/);
      flow.nodeCompleted();
      expect(flow.state.talkedZheng).toBe(false);
    }
  });

  it('叫醒郑卿（含新闻回忆）之后再看窗：保留原 4 句与「救护车」收尾', () => {
    const flow = new Ch01Flow({ previewPhase: 'explore' });
    flow.start();
    // 先看一次开局窗（复现场景）。
    pickDialogue(flow.interact('window'));
    flow.nodeCompleted();

    const zheng = pickDialogue(flow.interact('zheng'));
    expect(zheng.nodeId).toBe('zheng');
    expect(zheng.lines).toBe(CH01_NODES.zheng.lines);
    expect(texts(zheng.lines)).toContain('赶紧叫救护车！');
    flow.nodeCompleted();
    expect(flow.state).toMatchObject({
      phase: 'explore',
      talkedZheng: true,
      phoneFound: false,
      objective: CH01_OBJECTIVES.findPhone,
    });

    const window = pickDialogue(flow.interact('window'));
    expect(window.nodeId).toBe('window');
    expect(window.lines).toBe(CH01_WINDOW_LINES_AFTER_ZHENG);
    expect(texts(window.lines).at(-1)).toBe('……不对，我这是在干什么？赶紧叫救护车啊。');
    flow.nodeCompleted();

    // 再次叫郑卿 → zheng-repeat（只在 talkedZheng=true 时可达），原句保留。
    const repeat = pickDialogue(flow.interact('zheng'));
    expect(repeat.nodeId).toBe('zheng-repeat');
    expect(repeat.lines).toBe(CH01_NODES['zheng-repeat'].lines);
    flow.nodeCompleted();

    // 桌/床/门在 talkedZheng=true 时也与开局完全一致（不因状态漂移）。
    for (const id of ['desk', 'bed', 'door'] as const) {
      const event = pickDialogue(flow.interact(id));
      expect(event.lines).toBe(CH01_NODES[id].lines);
      flow.nodeCompleted();
    }
  });

  it('after / prep 不是自由度交互阶段：窗户交互被状态机拒绝，不会播任何台词', () => {
    const after = new Ch01Flow({ resume: 'afterBattle' });
    after.start();
    expect(after.state.phase).toBe('after');
    expect(after.interact('window')).toEqual([]);
    expect(after.state.phase).toBe('after');

    const prep = new Ch01Flow({ resume: 'afterBattle' });
    prep.start();
    prep.beginPrep();
    expect(prep.state.phase).toBe('prep');
    expect(prep.interact('window')).toEqual([]);
    expect(prep.interact('door')).toEqual([]);
    expect(prep.interact('phone')).toEqual([]);
    expect(prep.state.phase).toBe('prep');
  });
});

describe('源码护栏：台词唯一真值在 src/story，场景只消费流程事件', () => {
  const sceneSource = readFileSync('src/scenes/ch01-dorm-scene.ts', 'utf8');
  const flowSource = readFileSync('src/story/ch01-flow.ts', 'utf8');

  it('Ch01Flow 通过 dormNodeLines() 选行，而不是直接塞 node.lines', () => {
    expect(flowSource).toMatch(/lines:\s*dormNodeLines\(nodeId,\s*this\.state\)/);
  });

  it('寝室场景不硬编码窗户/救护车台词，也没有第二套按状态选行的 if', () => {
    expect(sceneSource).not.toContain('赶紧叫救护车');
    expect(sceneSource).not.toContain('……不对，我这是在干什么');
    expect(sceneSource).not.toContain('窗外是空荡荡的操场');
    expect(sceneSource).not.toMatch(/CH01_WINDOW_LINES/);
    // 节点台词一律来自 `flow.interact()` 吐出的事件。
    expect(sceneSource).toContain('const events = this.flow.interact(objectId);');
    expect(sceneSource).toContain('this.startDialogue(event.lines');
  });
});
