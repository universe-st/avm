import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KITCHEN_END_CARD, KITCHEN_OBJECTIVES } from '../src/story/ch01-kitchen';
import {
  FLIGHT_EXIT_LINES,
  FLIGHT_KILL_LINES,
  FLIGHT_KILL_TRANSFORM_INDEX,
  FLIGHT_MISS_LINE,
  FLIGHT_WIN_LINES,
  FOLLOW_ANSWER_WORDS,
  FOLLOW_ANSWER_WINDOW_MS,
  FOLLOW_BEATS,
  FOLLOW_DISGUISE_MS,
  FOLLOW_DISGUISE_RED_MS,
  FOLLOW_GUARD_LINES,
  FOLLOW_START_LINES,
  FOLLOW_SUSPICION_MAX,
  addSuspicion,
  flightArrivalLines,
  followAnswerLine,
  followTurnsEarly,
  formatDisguiseClock,
  nextSuspicion,
} from '../src/story/ch01-kitchen-follow';
import type { DialogueLine } from '../src/story/dialogue';

/**
 * 第四、五幕的纯逻辑与「接线」护栏（稿本 v1.5）。
 *
 * 演出（走位/弹窗/白闪）只能实机验；这里守的是会悄悄退化的部分：
 * 「任一应声都行、只有超时 +1」的语义、疑心封顶、时限与红区、
 * 第五幕两次窗口后的重开点，以及场景还连着这些数据。
 */

function allLines(): { id: string; line: DialogueLine }[] {
  const out: { id: string; line: DialogueLine }[] = [];
  const push = (id: string, lines: readonly DialogueLine[]): void => {
    lines.forEach((line, index) => out.push({ id: `${id}[${index}]`, line }));
  };
  push('follow/start', FOLLOW_START_LINES);
  push('follow/guard', FOLLOW_GUARD_LINES);
  push('flight/arrival-0', flightArrivalLines(0));
  push('flight/arrival-1', flightArrivalLines(1));
  push('flight/arrival-early', flightArrivalLines(3, true));
  push('flight/win', FLIGHT_WIN_LINES);
  push('flight/miss', [FLIGHT_MISS_LINE]);
  push('flight/kill', FLIGHT_KILL_LINES);
  push('flight/exit', FLIGHT_EXIT_LINES);
  for (const beat of FOLLOW_BEATS) {
    push(`follow/${beat.id}/ask`, [beat.ask]);
    push(`follow/${beat.id}/answer`, [followAnswerLine('嗯')]);
    push(`follow/${beat.id}/reply`, beat.reply);
    push(`follow/${beat.id}/timeout`, beat.timeout);
    push(`follow/${beat.id}/closer`, beat.closer);
  }
  return out;
}

describe('御膳房第四幕 · 应答与疑心（v1.5）', () => {
  it('应答按钮永远是「嗯 / 不错 / 对头」，没有各题专属正解', () => {
    expect(FOLLOW_ANSWER_WORDS).toEqual(['嗯', '不错', '对头']);
    for (const beat of FOLLOW_BEATS) {
      expect('correct' in beat, `${beat.id} 不应再有 correct`).toBe(false);
      expect('right' in beat, `${beat.id} 不应再有 right`).toBe(false);
      expect('wrong' in beat, `${beat.id} 不应再有 wrong`).toBe(false);
    }
  });

  it('三个词都是应声：接了不加疑心，只有超时 +1，封顶 3', () => {
    for (const word of FOLLOW_ANSWER_WORDS) {
      expect(followAnswerLine(word).speaker).toBe('老肯');
      expect(followAnswerLine(word).text).toBe(`${word}。`);
      expect(nextSuspicion(0, false)).toBe(0);
    }
    expect(nextSuspicion(0, true)).toBe(1);
    expect(nextSuspicion(2, true)).toBe(3);
    expect(nextSuspicion(3, true)).toBe(FOLLOW_SUSPICION_MAX);
    expect(addSuspicion(2, 1)).toBe(3);
    expect(addSuspicion(3, 1)).toBe(FOLLOW_SUSPICION_MAX);
    expect(followTurnsEarly(2)).toBe(false);
    expect(followTurnsEarly(3)).toBe(true);
  });

  it('三处应答分别发生在备膳间 (15,20)/(15,15) 与传膳廊 (15,10)', () => {
    expect(FOLLOW_BEATS.map((beat) => beat.at)).toEqual([
      [15, 20],
      [15, 15],
      [15, 10],
    ]);
  });

  it('每个节拍都有问题、接话、超时反应和收尾句（缺一段就会静默跳过）', () => {
    for (const beat of FOLLOW_BEATS) {
      expect(beat.ask.text.length, beat.id).toBeGreaterThan(0);
      expect(beat.reply.length, beat.id).toBeGreaterThan(0);
      expect(beat.timeout.length, beat.id).toBeGreaterThan(0);
      expect(beat.closer.length, beat.id).toBeGreaterThan(0);
    }
  });

  it('收尾句不是分支专属：应答与超时两条分支都接同一段 closer', () => {
    const source = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');
    expect(source).toContain('[followAnswerLine(word), ...beat.reply, ...beat.closer]');
    expect(source).toContain('[...beat.timeout, ...beat.closer]');
  });

  it('应答窗口是 2.5 秒，不是 0（0 会让玩家连问题都没读完就被判错）', () => {
    expect(FOLLOW_ANSWER_WINDOW_MS).toBe(2500);
  });

  it('善变时限是 60 秒、红区 10 秒，显示成 mm:ss', () => {
    expect(FOLLOW_DISGUISE_MS).toBe(60_000);
    expect(FOLLOW_DISGUISE_RED_MS).toBe(10_000);
    expect(formatDisguiseClock(60_000)).toBe('1:00');
    expect(formatDisguiseClock(9_400)).toBe('0:10');
    expect(formatDisguiseClock(0)).toBe('0:00');
  });
});

describe('御膳房第五幕 · 台词与收束（v1.5）', () => {
  it('每句台词都有正文，且不出现禁用词', () => {
    const banned = ['锚点', '时空裂缝', '存档', '读档', '高维', '胶片'];
    for (const { id, line } of allLines()) {
      expect(line.text.length, id).toBeGreaterThan(0);
      for (const word of banned) expect(line.text.includes(word), `${id} 含禁用词 ${word}`).toBe(false);
    }
  });

  it('伪装期不出现周全的立绘：内心句走旁白，说出口的话挂当前那张脸', () => {
    // 玩家顶着老肯/老麦的脸，挂「周全」会变成「老肯的身体配周全的脸」。
    for (const { id, line } of allLines()) {
      expect(line.speaker, `${id} 不应挂周全`).not.toBe('周全');
    }
    const speakers = new Set(allLines().map(({ line }) => line.speaker).filter(Boolean));
    expect([...speakers].sort()).toEqual(['小白', '老肯', '老麦', '矿工'].sort());
  });

  it('第五幕停步句随疑心变体：0 是「顺着我」，≥1 是「魂不守舍」', () => {
    const calm = flightArrivalLines(0).map((line) => line.text);
    const wary = flightArrivalLines(1).map((line) => line.text);
    expect(calm.some((text) => text.includes('怎么这么顺着我'))).toBe(true);
    expect(calm.some((text) => text.includes('魂不守舍'))).toBe(false);
    expect(wary.some((text) => text.includes('魂不守舍'))).toBe(true);
    expect(wary.some((text) => text.includes('怎么这么顺着我'))).toBe(false);
  });

  it('疑心满提前进场从「你以前从来不这么敷衍我」接，不重播开头那组', () => {
    const early = flightArrivalLines(3, true).map((line) => line.text);
    expect(early[0]).toContain('你以前从来不这么敷衍我');
    expect(early.some((text) => text === '老肯。' || text === '嗯？' || text === '你变了。')).toBe(false);
    expect(early.length).toBeLessThan(flightArrivalLines(0).length);
  });

  it('得手后善变成老麦：立绘换脸下标落在「全身开始变化」那一句', () => {
    expect(FLIGHT_KILL_LINES[FLIGHT_KILL_TRANSFORM_INDEX]?.text).toContain('全身开始变化');
    expect(FLIGHT_KILL_LINES[FLIGHT_KILL_TRANSFORM_INDEX + 1]?.speaker).toBe('老麦');
    expect(FLIGHT_KILL_LINES.some((line) => line.text.includes('刚好，时间快到了。'))).toBe(true);
    expect(FLIGHT_KILL_LINES.some((line) => line.text.includes('十分钟'))).toBe(false);
  });

  it('出门画面忠实原著：门卫放行、不点人头、左右手各端一个盘子', () => {
    const texts = FLIGHT_EXIT_LINES.map((line) => line.text).join('\n');
    expect(texts).toContain('御厨·老麦。传膳放行。');
    expect(texts).toContain('它不点人头');
    expect(texts).toContain('下一站：养心殿');
    expect(texts).toContain('左右手各端一个盘子');
  });

  it('结束卡改成「养心殿待续 / 现在，他是老麦了」', () => {
    expect(KITCHEN_END_CARD.subtitle).toContain('养心殿');
    expect(KITCHEN_END_CARD.hint).toBe('现在，他是老麦了。');
    expect(KITCHEN_OBJECTIVES.flight).toBe('看，飞机！');
    expect(KITCHEN_OBJECTIVES.followMai).toBe('跟住老麦，别露馅');
  });
});

describe('御膳房第四、五幕 · 场景接线（源码级）', () => {
  const source = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');

  it('偷袭得手后接第四幕，而不是直接结束卡', () => {
    // 2026-12-06：得手后先让老麦真的走到草堆边，再走回灶台端菜，最后才进第四幕。
    expect(source).toContain('KITCHEN_NODES.takedown.lines, () => this.walkMaiToHay()');
    expect(source).toContain("KITCHEN_NODES['takedown-talk'].lines, () => this.beginReturnToStove()");
    expect(source).not.toContain('KITCHEN_NODES.takedown.lines, () => this.showDone()');
  });

  it('时限耗尽落 follow，第五幕两次错过仍是「老麦起了疑心」', () => {
    expect(source).toContain(
      "this.fail('善变时间耗尽——老麦看见了一张不该出现在这儿的脸。', 'follow')",
    );
    expect(source).toContain("this.fail('老麦起了疑心。', 'follow')");
    expect(source).toContain("this.retryPhase === 'follow'");
  });

  it('倒计时在对话/选项/演出冻结时暂停：扣时间只放在世界推进段', () => {
    // update() 的对话/选项/菜单/地图/卡面分支都在 tickDisguise 之前 return。
    expect(source).toContain('this.tickDisguise(dt)');
    const updateBlock = source.slice(source.indexOf('override update('), source.indexOf('protected content()'));
    const tickAt = updateBlock.indexOf('this.tickDisguise(dt)');
    const dialogueBranch = updateBlock.indexOf('if (this.dialogue)');
    expect(tickAt).toBeGreaterThan(dialogueBranch);
  });

  it('起手/变成老麦/失败重开都会重计时限，并在 HUD 显示名牌与倒计时', () => {
    const startBlock = source.slice(source.indexOf('private startFollow()'), source.indexOf('private buildFollowPlan()'));
    expect(startBlock).toContain('this.disguiseRemainingMs = FOLLOW_DISGUISE_MS');
    expect(startBlock).toContain('this.disguiseVisible.value = true');
    const transformBlock = source.slice(source.indexOf('FLIGHT_KILL_TRANSFORM_INDEX'), source.indexOf('private recordHistory'));
    expect(transformBlock).toContain('this.disguiseLabel = \'老麦\'');
    expect(transformBlock).toContain('this.disguiseRemainingMs = FOLLOW_DISGUISE_MS');
    expect(source).toContain('this.syncDisguiseHud()');
  });

  it('三个词都算应声、只有超时算没接；点中的词由老肯说出来', () => {
    expect(source).toContain('FOLLOW_ANSWER_WORDS.map');
    expect(source).toContain('followAnswerLine(word)');
    expect(source).toContain('const missed = word === null');
    expect(source).toContain('nextSuspicion(this.followSuspicion, missed)');
  });

  it('疑心满提前进场：跳路点、不核验门卫、从「你以前」接', () => {
    expect(source).toContain('this.triggerFollowEarly()');
    expect(source).toContain('flightArrivalLines(this.followSuspicion, true)');
    expect(source).toContain('this.flightPromptPending = true');
  });

  it('疑心不是数字面板：跟丢 2 秒 +1、老麦 2 格内跑 +1、第一次靠近 4 格才开始计', () => {
    expect(source).toContain('this.followLostMs >= 2000');
    expect(source).toContain('this.room.tileSize * 2');
    expect(source).toContain('this.room.tileSize * 4');
    expect(source).toContain('this.suspicionArmed = true');
  });

  it('伪装期「偷袭」按钮隐藏、HUD 出现名牌与倒计时徽章', () => {
    const hud = readFileSync('src/ui/ch01-kitchen-hud.ts', 'utf8');
    expect(hud).toContain('visible: () => !model.disguised.value');
    expect(hud).toContain('model.disguiseName.value');
    expect(hud).toContain('model.disguiseClock.value');
    expect(hud).toContain('model.disguiseCritical.value');
  });

  it('立绘从老肯原地 soft 换成老麦（同一侧，不播入场滑入）', () => {
    expect(source).toContain('this.softPortraitSwitch = \'老麦\'');
    expect(source).toContain('{ soft: true, side }');
    const portrait = readFileSync('src/ui/dialogue-portrait.ts', 'utf8');
    expect(portrait).toContain('options.soft === true');
    expect(portrait).toContain('options.side ?? step.side');
  });

  it('场景实例复用：疑心/窗口/两处模态/时限必须在 resetState 里复位', () => {
    const resetBlock = source.slice(source.indexOf('private resetState()'), source.indexOf('private clearActionHud'));
    expect(resetBlock).toContain('this.followSuspicion = 0');
    expect(resetBlock).toContain('this.flightAttempt = 0');
    expect(resetBlock).toContain('this.answerModal = null');
    expect(resetBlock).toContain('this.flightModal = null');
    expect(resetBlock).toContain('this.disguiseRemainingMs = 0');
    expect(resetBlock).toContain('this.followEarlyTriggered = false');
  });

  it('两个新模态打开时会冻结世界并压住控制权，否则会出现「边走边选」', () => {
    expect(source).toContain('this.answerModal?.open === true || this.flightModal?.open === true');
    expect(source).toContain('this.answerModal?.open === true ||');
  });
});
