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
  FOLLOW_PATH_TILES,
  FOLLOW_START_LINES,
  FOLLOW_SUSPICION_INITIAL,
  FOLLOW_SUSPICION_MAX,
  addSuspicion,
  applyFollowAnswer,
  flightArrivalLines,
  followAnswerLine,
  followAnswerOutcomeLines,
  followStopAt,
  followTurnsEarly,
  formatDisguiseClock,
  nextFollowSuspicion,
  nextSuspicion,
  type FollowSuspicionInputs,
  type FollowSuspicionState,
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

  it('每个节拍都有问题、接话、超时反应；answer1 按 uid=278 无收尾句，answer2/3 收尾句仍在', () => {
    for (const beat of FOLLOW_BEATS) {
      expect(beat.ask.text.length, beat.id).toBeGreaterThan(0);
      expect(beat.reply.length, beat.id).toBeGreaterThan(0);
      expect(beat.timeout.length, beat.id).toBeGreaterThan(0);
    }
    expect(
      Object.fromEntries(FOLLOW_BEATS.map((beat) => [beat.id, beat.closer.length])),
    ).toEqual({ answer1: 0, answer2: 1, answer3: 1 });
  });

  it('收尾句不是分支专属：应答与超时两条分支都接同一段 closer', () => {
    const source = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
    expect(source).toContain('const lines = followAnswerOutcomeLines(beat, word);');
    expect(source).not.toContain('...beat.closer');
    const story = readFileSync('src/story/ch01-kitchen-follow.ts', 'utf8');
    expect(story).toContain('return [...branch, ...beat.closer];');
    for (const beat of FOLLOW_BEATS.filter((item) => item.closer.length > 0)) {
      const answered = followAnswerOutcomeLines(beat, '嗯');
      const missed = followAnswerOutcomeLines(beat, null);
      expect(answered.slice(-beat.closer.length), beat.id).toEqual(beat.closer);
      expect(missed.slice(-beat.closer.length), beat.id).toEqual(beat.closer);
    }
  });

  it('uid=278：answer1 删除收尾句后，应答/超时仍非空且以 reply/timeout 收尾，不补空句不重复', () => {
    const answer1 = FOLLOW_BEATS.find((beat) => beat.id === 'answer1');
    expect(answer1).toBeDefined();
    if (!answer1) return;
    expect(answer1.closer).toEqual([]);
    const answered = followAnswerOutcomeLines(answer1, '嗯');
    const picked = followAnswerOutcomeLines(answer1, '不错');
    const missed = followAnswerOutcomeLines(answer1, null);
    expect(answered.map((line) => line.text)).toEqual([
      '嗯。',
      '是吧！我就说。这新皇上啊，至少懂得吃。',
    ]);
    expect(picked.map((line) => line.text)).toEqual([
      '不错。',
      '是吧！我就说。这新皇上啊，至少懂得吃。',
    ]);
    expect(missed.map((line) => line.text)).toEqual(['老肯？问你话呢。']);
    expect(answered.length).toBeGreaterThan(0);
    expect(missed.length).toBeGreaterThan(0);
    // 不得拿重复上一句充数：末句必须就是 reply / timeout 的末句。
    expect(answered.at(-1)?.text).toBe(answer1.reply.at(-1)?.text);
    expect(missed.at(-1)?.text).toBe(answer1.timeout.at(-1)?.text);
    // 其它应答台词保持原样（answer1 的 closer 为空已在上方逐项钉住）。
    const answer2 = FOLLOW_BEATS.find((beat) => beat.id === 'answer2');
    const answer3 = FOLLOW_BEATS.find((beat) => beat.id === 'answer3');
    expect(answer2?.closer.map((line) => line.text)).toEqual(['你在心里数着时间。']);
    expect(answer3?.closer.map((line) => line.text)).toEqual([
      '提醒：前方三十步有矿工单位。它比对的是梦域身份，不是脸。',
    ]);
  });

  it('uid=278：answer1 无收尾句时场景仍走 startDialogue → 恢复控制并推进下一拍（不卡死）', () => {
    const source = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
    const resolve = source.slice(
      source.indexOf('private resolveAnswer('),
      source.indexOf('private playGuardBeat('),
    );
    expect(resolve).toContain('const lines = followAnswerOutcomeLines(beat, word);');
    expect(resolve).not.toContain('...beat.closer');
    expect(resolve).toContain('this.startDialogue(lines, () => {');
    expect(resolve).toContain('this.followStep += 1;');
    expect(resolve).toContain("this.followPhase = 'walk';");
    expect(resolve).toContain('this.advanceFollow();');
    // reply / timeout 本身就是台词：不需要也不应该有「lines 为空就跳过对话」的旁路。
    expect(resolve).not.toContain('lines.length');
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
    // 2026-12-19 慈宁宫接线：正式通路出门就进慈宁宫，指路文案必须与落点一致；
    // 「养心殿待续」只留在预览结束卡上（下一条用例仍然断言卡面文案没变）。
    expect(texts).toContain('下一站：慈宁宫');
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
  const source = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));

  it('偷袭得手后接第四幕，而不是直接结束卡', () => {
    // 2026-12-06：得手后先让老麦真的走到草堆边，再走回灶台端菜，最后才进第四幕。
    expect(source).toContain('KITCHEN_NODES.takedown.lines, () => this.walkMaiToHay()');
    expect(source).toContain("KITCHEN_NODES['takedown-talk'].lines, () => this.beginReturnToStove()");
    expect(source).not.toContain('KITCHEN_NODES.takedown.lines, () => this.showDone()');
  });

  it('时限耗尽落 follow，第五幕两次错过单独标记接话超时', () => {
    expect(source).toContain(
      "this.fail('disguise', 'follow')",
    );
    expect(source).toContain("this.fail('missed', 'follow')");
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
    expect(source).toContain('const lines = followAnswerOutcomeLines(beat, word);');
    const story = readFileSync('src/story/ch01-kitchen-follow.ts', 'utf8');
    expect(story).toContain('followAnswerLine(word)');
    expect(source).toContain('const missed = word === null');
    // 2026-12-14 A04 补修：应答只写唯一权威状态（`applyFollowAnswer` 返回整份状态）。
    expect(source).toContain('applyFollowAnswer(this.followSuspicionState, missed)');
    expect(source).not.toContain('nextSuspicion(this.followSuspicion');
  });

  it('疑心满提前进场：跳路点、不核验门卫、从「你以前」接', () => {
    expect(source).toContain('this.triggerFollowEarly()');
    expect(source).toContain('flightArrivalLines(this.followSuspicion, true)');
    expect(source).toContain('this.flightPromptPending = true');
  });

  it('疑心不是数字面板：判定全部走纯函数，场景不许再写第二套', () => {
    const suspicion = source.slice(
      source.indexOf('private updateFollowSuspicion('),
      source.indexOf('private triggerFollowEarly('),
    );
    expect(suspicion).toContain('nextFollowSuspicion(this.followSuspicionState');
    expect(suspicion).toContain("maiWalking: this.followPhase === 'walk'");
    // 2026-12-11 邮件 255 第 1 条的两个元凶：不允许再回场景里。
    expect(suspicion).not.toContain('this.running &&');
    expect(suspicion).not.toContain('runSuspicionCooldownUntil');
    expect(source).not.toContain('runSuspicionCooldownUntil');
  });

  it('伪装期「偷袭」按钮隐藏、HUD 出现名牌与倒计时徽章', () => {
    const hud = readFileSync('src/ui/ch01-kitchen-hud.ts', 'utf8');
    // 邮件 265：第四幕剧本善变仍由公共攻击槽映射判为 hidden（不是背刺 10 秒的「恢复」态）。
    expect(hud).toContain('scriptDisguise: model.disguised.value');
    expect(hud).toContain("visible: () => attackSlot().mode === 'hidden'");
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
    // 2026-12-14 起疑心只有一个权威状态：复位就是整份状态归 FOLLOW_SUSPICION_INITIAL，
    // 不再有第二个「= 0」的计数字段（那个字段正是超时 +1 被逐帧冲掉的原因）。
    expect(resetBlock).toContain('this.followSuspicionState = FOLLOW_SUSPICION_INITIAL');
    expect(source).not.toMatch(/this\.followSuspicion\s*=\s*[0-9]/);
    // 端菜是「一次进入内一次性」的动作，也要复位。
    expect(resetBlock).toContain('this.foodTaken = false');
    expect(resetBlock).toContain('this.flightAttempt = 0');
    expect(resetBlock).toContain('this.timedResponse.reset()');
    const timedRuntime = readFileSync('src/explore/features/kitchen/timed-response-runtime.ts', 'utf8');
    expect(timedRuntime).toContain('this.modal = null');
    expect(timedRuntime).toContain('this.timer = null');
    expect(resetBlock).toContain('this.disguiseRemainingMs = 0');
    expect(resetBlock).toContain('this.followEarlyTriggered = false');
  });

  it('两个新模态打开时会冻结世界并压住控制权，否则会出现「边走边选」', () => {
    const hard = source.slice(source.indexOf('protected override hardPaused()'), source.indexOf('protected override get worldBusy()'));
    expect(hard).toContain('this.timedResponse.isOpen()');
    expect(source).not.toContain('this.answerModal?.open');
    const timedRuntime = readFileSync('src/explore/features/kitchen/timed-response-runtime.ts', 'utf8');
    expect(timedRuntime).toMatch(/isOpen\(kind\?: string\): boolean \{\s*if \(this\.modal\?\.open !== true\) return false;/);
  });
});

/* ------------------------------------------------------------------ *
 * 邮件 255 第 1 条：正常跟随绝不涨疑心（纯函数级）
 *
 * 用户原话：「现在变成老肯之后，跟随老麦离开时，只触发了『穿一条开裆裤的时候』
 * 那句和『看，飞机』那两段台词，别的台词都没触发。」
 * 症状 = 疑心在走到第一个应答点之前就满了 3 → `triggerFollowEarly()`。
 * ------------------------------------------------------------------ */
describe('邮件 255 · 走位疑心只认「持续跟丢」与「持续领先」', () => {
  const TILE = 96;
  const MAI = { x: 15.5 * TILE, y: 20.5 * TILE };

  function run(
    playerOffset: { x: number; y: number },
    ms: number,
    overrides: Partial<FollowSuspicionInputs> = {},
    start: FollowSuspicionState = { ...FOLLOW_SUSPICION_INITIAL, armed: true, behindSeen: true },
    stepMs = 50,
  ): FollowSuspicionState {
    let state = start;
    for (let elapsed = 0; elapsed < ms; elapsed += stepMs) {
      state = nextFollowSuspicion(state, {
        player: { x: MAI.x + playerOffset.x, y: MAI.y + playerOffset.y },
        mai: MAI,
        tileSize: TILE,
        maiWalking: true,
        dtMs: stepMs,
        ...overrides,
      });
    }
    return state;
  }

  it('① 紧跟（贴着走、满摇杆跑）永不涨疑心', () => {
    // 摇杆推满 = `running`，旧实现每 2.5 秒 +1；现在连贴到 0.5 格都不涨。
    const hugging = run({ x: 0, y: 0.5 * TILE }, 30_000);
    expect(hugging.suspicion).toBe(0);
    expect(hugging.lostMs).toBe(0);
    expect(hugging.aheadMs).toBe(0);
    // 正常跟在身后 2 格（两人步速差）也不涨。
    expect(run({ x: 0, y: 2 * TILE }, 30_000).suspicion).toBe(0);
    // 稍微落后 4 格（还没到 4.5）也不涨。
    expect(run({ x: 0, y: 4.2 * TILE }, 30_000).suspicion).toBe(0);
  });

  it('② 跟丢满 2 秒才 +1，回到队尾立刻复位、重新计', () => {
    const lost = { x: 0, y: 6 * TILE };
    const after2s = run(lost, 2000);
    expect(after2s.suspicion).toBe(1);
    // 只丢 1.9 秒不涨。
    expect(run(lost, 1900).suspicion).toBe(0);
    // 回到队尾：计时清零。
    const back = run({ x: 0, y: 1.5 * TILE }, 300, {}, after2s);
    expect(back.lostMs).toBe(0);
    expect(back.suspicion).toBe(1);
    // 再丢 1.9 秒仍不加（说明它真的重置了，而不是接着累）。
    expect(run(lost, 1900, {}, back).suspicion).toBe(1);
  });

  it('③ 持续领先才 +1：领先 1.5 格以内、或不到 1.2 秒都不算', () => {
    const ahead = { x: 0, y: -2.5 * TILE };
    expect(run(ahead, 1200).suspicion).toBe(1);
    // 只领先 1.2 格（< 1.5）不算。
    expect(run({ x: 0, y: -1.2 * TILE }, 5000).suspicion).toBe(0);
    // 领先 2.5 格但只持续 1.1 秒不算。
    expect(run(ahead, 1100).suspicion).toBe(0);
    // 横向偏出走廊（> 3 格）= 绕路/抄近道，不算「走到前头」（距离仍在 4.5 格内，所以也不算跟丢）。
    expect(run({ x: 3.5 * TILE, y: -2 * TILE }, 5000).suspicion).toBe(0);
  });

  it('④ 老麦站住等人（wait）时一律不涨，哪怕你站在十格开外', () => {
    const state = run({ x: 0, y: 10 * TILE }, 20_000, { maiWalking: false });
    expect(state.suspicion).toBe(0);
    expect(state.lostMs).toBe(0);
    // 也别把「领先」算进去。
    expect(run({ x: 0, y: -6 * TILE }, 20_000, { maiWalking: false }).suspicion).toBe(0);
  });

  it('⑤ 预览起点（玩家 15,36、老麦 15,40）不会白涨：没跟到位过就不算「走到前头」', () => {
    // `?stage=scene.ch01.kitchen&phase=follow` 的起点：玩家领先 4 格。
    const preview = run(
      { x: 0, y: -4 * TILE },
      5000,
      {},
      { ...FOLLOW_SUSPICION_INITIAL, armed: true, behindSeen: false },
    );
    expect(preview.suspicion).toBe(0);
    // 老麦追过玩家之后（behindSeen 成立），再一路领先才会被抓。
    expect(preview.behindSeen).toBe(false);
  });

  it('⑥ 三个应答点都在这条路上、顺序不乱（被跳过就是这一条红的）', () => {
    const stopIndexes = FOLLOW_BEATS.map((beat) => {
      const index = FOLLOW_PATH_TILES.findIndex(
        ([col, row]) => col === beat.at[0] && row === beat.at[1],
      );
      expect(index, `${beat.id} 不在 FOLLOW_PATH_TILES 上`).toBeGreaterThan(-1);
      expect(followStopAt(beat.at[0], beat.at[1])).toBe(beat.id);
      return index;
    });
    expect([...stopIndexes].sort((a, b) => a - b)).toEqual(stopIndexes);
    expect(followStopAt(15, 8)).toBe('guard');
    expect(followStopAt(15, 4)).toBe('gate');
    expect(followStopAt(15, 30)).toBe('none');
    // 每个应答点都在门卫之前、门卫在门前之前：老麦是往北走的。
    expect(stopIndexes[stopIndexes.length - 1]).toBeLessThan(
      FOLLOW_PATH_TILES.findIndex(([col, row]) => col === 15 && row === 8),
    );
  });
});

/* ------------------------------------------------------------------ *
 * A04 补修（2026-12-14）：疑心只有一个权威状态
 *
 * 缺陷（A04 报告里的既有观察）：`resolveAnswer()` 只写场景的 `followSuspicion`
 * 字段，而每帧 `updateFollowSuspicion()` 又用 `followSuspicionState` 的返回值
 * 回写这个字段 —— 状态里的 `suspicion` 还是旧值，于是超时 +1 在恢复世界后的
 * 第一帧就被冲成 0（`afterTimeout: 1 → afterPickResume: 0`）。
 *
 * 修法：`FollowSuspicionState` 是唯一真值。走位走 `nextFollowSuspicion()`、
 * 应答走 `applyFollowAnswer()`，两者都返回整份状态，场景里没有第二份可写计数。
 * 下面用「真实帧步长」把状态逐帧喂回纯函数，复现并守住这条回归。
 * ------------------------------------------------------------------ */
describe('A04 补修 · 疑心只有一个权威状态', () => {
  const TILE = 96;
  const MAI = { x: 15.5 * TILE, y: 20.5 * TILE };
  const source = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
  const atFollow = (): FollowSuspicionState => ({
    ...FOLLOW_SUSPICION_INITIAL,
    armed: true,
    behindSeen: true,
  });

  /** 逐帧走位（默认 16ms 一帧，模拟世界推进），玩家相对老麦的偏移由 `offset` 给。 */
  function walk(
    state: FollowSuspicionState,
    ms: number,
    offset: { x: number; y: number } = { x: 0, y: 1.5 * TILE },
    overrides: Partial<FollowSuspicionInputs> = {},
    stepMs = 16,
  ): FollowSuspicionState {
    let next = state;
    for (let elapsed = 0; elapsed < ms; elapsed += stepMs) {
      next = nextFollowSuspicion(next, {
        player: { x: MAI.x + offset.x, y: MAI.y + offset.y },
        mai: MAI,
        tileSize: TILE,
        maiWalking: true,
        dtMs: stepMs,
        ...overrides,
      });
    }
    return next;
  }

  it('① 超时 +1 之后逐帧走位不再归零（缺陷本体）', () => {
    const afterTimeout = applyFollowAnswer(atFollow(), true);
    expect(afterTimeout.suspicion).toBe(1);
    // 恢复世界：贴着老麦跟 3 秒（187 帧）——旧实现在这里第 1 帧就回到 0。
    const walked = walk(afterTimeout, 3000);
    expect(walked.suspicion).toBe(1);
    // 再走 5 秒也不掉（疑心只增不减）。
    expect(walk(walked, 5000).suspicion).toBe(1);
  });

  it('② 多轮交叉：超时 / 应声 / 走位来回喂，数值只按规则累加', () => {
    let state = atFollow();
    // 第一处应答超时 → 1。
    state = applyFollowAnswer(state, true);
    expect(state.suspicion).toBe(1);
    // 跟 1.2 秒（正常跟随）不掉。
    state = walk(state, 1200);
    expect(state.suspicion).toBe(1);
    // 第二处应声（任一应声都不加）。
    state = applyFollowAnswer(state, false);
    expect(state.suspicion).toBe(1);
    // 只跟丢 1.9 秒（< 2 秒门槛）不涨，计时器在回到队尾时清零。
    state = walk(state, 1900, { x: 0, y: 6 * TILE });
    expect(state.suspicion).toBe(1);
    state = walk(state, 200);
    expect(state.lostMs).toBe(0);
    // 第三处超时 → 2。
    state = applyFollowAnswer(state, true);
    expect(state.suspicion).toBe(2);
    // 再跟丢累计满 2 秒 → 3（走位规则仍然有效，不被应答覆盖）。
    state = walk(state, 1000, { x: 0, y: 6 * TILE });
    expect(state.suspicion).toBe(2);
    state = walk(state, 1100, { x: 0, y: 6 * TILE });
    expect(state.suspicion).toBe(3);
    expect(followTurnsEarly(state.suspicion)).toBe(true);
  });

  it('③ 应答保持走位历史：armed / behindSeen 不清、只清计时器', () => {
    const overdue = { suspicion: 1, lostMs: 900, aheadMs: 400, armed: true, behindSeen: true };
    expect(applyFollowAnswer(overdue, true)).toEqual({
      suspicion: 2,
      lostMs: 0,
      aheadMs: 0,
      armed: true,
      behindSeen: true,
    });
    // 应声不加值，但同样把累计毫秒清零（应答点就在老麦身边）。
    expect(applyFollowAnswer({ ...overdue, suspicion: 2 }, false)).toEqual({
      suspicion: 2,
      lostMs: 0,
      aheadMs: 0,
      armed: true,
      behindSeen: true,
    });
    // 还没跟到位（armed=false）时也照原样保留，不会因为应答就「重新武装」。
    const fresh = applyFollowAnswer(FOLLOW_SUSPICION_INITIAL, true);
    expect(fresh).toEqual({ ...FOLLOW_SUSPICION_INITIAL, suspicion: 1 });
  });

  it('④ 满 3 封顶：再超时 / 再跟丢都不会超过 3，提前分支只有「满」这一个条件', () => {
    let state = applyFollowAnswer({ ...atFollow(), suspicion: 2 }, true);
    expect(state.suspicion).toBe(FOLLOW_SUSPICION_MAX);
    // 满了以后再超时一次也不变 4。
    state = applyFollowAnswer(state, true);
    expect(state.suspicion).toBe(FOLLOW_SUSPICION_MAX);
    // 满了以后再跟丢 3 秒也不变。
    expect(walk(state, 3000, { x: 0, y: 6 * TILE }).suspicion).toBe(FOLLOW_SUSPICION_MAX);
    expect(followTurnsEarly(FOLLOW_SUSPICION_MAX)).toBe(true);
    expect(followTurnsEarly(FOLLOW_SUSPICION_MAX - 1)).toBe(false);
    // 场景侧的一次性闩：`triggerFollowEarly()` 开头必须早退，`followEarlyTriggered` 才算「只触发一次」。
    const trigger = source.slice(
      source.indexOf('private triggerFollowEarly('),
      source.indexOf('private updateFlightPromptApproach('),
    );
    expect(trigger).toContain('if (this.ended || this.phase !== \'follow\' || this.followEarlyTriggered) return;');
    expect(trigger).toContain('this.followEarlyTriggered = true;');
    // 数值没变就不再去试提前进场（每帧只在「疑心真的涨了」时判一次）。
    const update = source.slice(
      source.indexOf('private updateFollowSuspicion('),
      source.indexOf('private triggerFollowEarly('),
    );
    expect(update).toContain('const previous = this.followSuspicionState.suspicion;');
    expect(update).toContain('if (this.followSuspicionState.suspicion === previous) return;');
  });

  it('⑤ 重开清零：起手 / 失败重开 / resetState 都归整份状态，场景没有第二份计数', () => {
    // 只读视图：`followSuspicion` 是 getter，不是可写字段。
    expect(source).toContain('private get followSuspicion(): number');
    expect(source).toContain('return this.followSuspicionState.suspicion;');
    expect(source).not.toMatch(/private\s+followSuspicion\s*=/);
    expect(source).not.toMatch(/this\.followSuspicion\s*=\s*[^=?]/);

    const blockOf = (marker: string): string => {
      const start = source.indexOf(marker);
      expect(start, `${marker} 不在场景里`).toBeGreaterThan(-1);
      const rest = source.slice(start + marker.length);
      const end = rest.search(/\n  (?:private|protected|override)\s/);
      return end === -1 ? rest : rest.slice(0, end);
    };
    for (const marker of ['private resetState()', 'private startFollow()', 'private beginFollowRetry()']) {
      expect(blockOf(marker), `${marker} 没有复位权威状态`).toContain(
        'this.followSuspicionState = FOLLOW_SUSPICION_INITIAL',
      );
    }
  });

  it('⑥ 走位与应答都从同一状态出发：场景只喂纯函数、只写回它的返回值', () => {
    const update = source.slice(
      source.indexOf('private updateFollowSuspicion('),
      source.indexOf('private triggerFollowEarly('),
    );
    expect(update).toContain('this.followSuspicionState = nextFollowSuspicion(this.followSuspicionState');
    expect(update).not.toContain('this.followSuspicion =');

    const resolve = source.slice(
      source.indexOf('private resolveAnswer('),
      source.indexOf('private playGuardBeat('),
    );
    expect(resolve).toContain('this.followSuspicionState = applyFollowAnswer(this.followSuspicionState, missed);');
    expect(resolve).not.toContain('this.followSuspicion =');
    // 三次应答的判定仍是「满 3 才提前」，台词组一个字没动。
    expect(resolve).toContain('if (followTurnsEarly(this.followSuspicionState.suspicion))');
  });
});
