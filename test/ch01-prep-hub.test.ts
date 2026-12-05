import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUNDLES, expandBundleIds } from '../src/assets/bundles';
import { PORTRAIT_ASSET_KEYS } from '../src/assets/keys';
import { MODULES } from '../src/app/modules';
import { itemCount, previewRun, starterRun } from '../src/rpg/run-state';
import type { DialogueLine } from '../src/story/dialogue';
import {
  CH01_PREP_ALL_LINES,
  CH01_PREP_ASK_LEAD,
  CH01_PREP_CHOICES,
  CH01_PREP_OPENING,
  CH01_PREP_READY_LINES,
  CH01_PREP_SNACK_LINES,
  CH01_PREP_STATUS_LINES,
  CH01_PREP_SYSTEM_NOTE,
  CH01_PREP_XIAOBAI_SPEAKER,
  prepSnackCounts,
  prepSnackLine,
  prepSnackVariant,
  type PrepSnackCounts,
} from '../src/story/ch01-prep';
import {
  initialPrepHubState,
  pickPrepChoice,
  prepAskLines,
  prepHubAfterBranch,
  prepHubMenuItems,
} from '../src/story/prep-hub';
import {
  DIALOGUE_CUE_KINDS,
  cueKeysOfKind,
  reduceStateCues,
  speakerLabel,
  speakerLabelForLine,
  speakerTone,
  speakerToneForLine,
  stateCuesOfLine,
} from '../src/story/dialogue';
import { SPEAKER_PORTRAIT_EMOTIONS, portraitForSpeaker } from '../src/story/portraits';

/**
 * 2026-12-03 邮件 uid=233「在进入御膳房前的自由活动期间，和小白对话时添加剧情」的护栏。
 *
 * 四层：
 * 1. 剧本内容：四选项文案（不写编号）、每条分支台词逐字存在、零食变体只出一条、系统行的 tone；
 * 2. 菜单状态机：1/2 回菜单且不消失、3 才出发、每次只推进一次；
 * 3. 立绘：睡着的郑卿登记在 `ch01.portraits`，且寝室场景的依赖闭包里真的有它；
 * 4. cue：`systemNote` 在分类表里表态（表现型），并把每个 lineIndex 当跳过点不产生状态变化；
 *    外加源码护栏：`interact()` 不再直接 `finishPrep()`、收尾顺序、复位。
 *
 * 同时守住 2026-12-03 上一封邮件（uid=232）的 prep 床边短句不被这次改动带坏。
 */

const SCENE = 'src/scenes/ch01-dorm-scene.ts';

function source(file: string): string {
  return readFileSync(file, 'utf8');
}

/** 取出方法体（签名后第一个位于行尾的 `{` 到配对的 `}`），与 `ch01-prep-zheng.test.ts` 同一套。 */
function bodyOf(text: string, signature: string): string {
  const start = text.indexOf(signature);
  expect(start, `没找到 ${signature}`).toBeGreaterThanOrEqual(0);
  let open = -1;
  for (let cursor = text.indexOf('{', start); cursor >= 0; cursor = text.indexOf('{', cursor + 1)) {
    if (text[cursor + 1] === '\n' || text[cursor + 1] === '\r') {
      open = cursor;
      break;
    }
  }
  expect(open, `${signature} 没有方法体`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let cursor = open; cursor < text.length; cursor += 1) {
    const char = text[cursor];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, cursor + 1);
    }
  }
  throw new Error(`${signature} 的花括号没有闭合`);
}

const texts = (lines: readonly DialogueLine[]): string[] => lines.map((line) => line.text);

// ------------------------------------------------------------------ ① 剧本内容

describe('prep 出发前剧本：四选项 + 两条分支 + 零食变体 + 黄色系统行', () => {
  it('四个选项的文案逐字照原文，且按钮上不写编号', () => {
    expect(CH01_PREP_CHOICES.map((item) => item.id)).toEqual(['ask', 'zheng', 'later', 'ready']);
    expect(CH01_PREP_CHOICES.map((item) => item.label)).toEqual([
      '我可以做什么准备？',
      '郑卿现在怎么样了？',
      '我再去准备一下。',
      '准备好了。',
    ]);
    // 「准备好了。」必须留在最后：它是唯一出发项，别被新选项挤到中间。
    expect(CH01_PREP_CHOICES.at(-1)?.id).toBe('ready');
    for (const item of CH01_PREP_CHOICES) {
      // 现有选项 UI 的规矩：按钮只写文案本身，不许出现「1.」「一、」这类编号。
      expect(item.label, `${item.label} 不要编号`).not.toMatch(/^\s*(?:\d+\s*[.、．:：)]|[一二三四五]\s*[.、．)])/);
    }
  });

  it('开场句与选项 3 的出发句逐字存在', () => {
    expect(texts(CH01_PREP_OPENING)).toEqual(['你可以先准备一下，准备好了就开始任务。']);
    expect(CH01_PREP_OPENING[0]?.speaker).toBe(CH01_PREP_XIAOBAI_SPEAKER);
    expect(texts(CH01_PREP_READY_LINES)).toEqual([
      '我准备好了，出发吧。',
      '好的。正在搜寻梦域空间中的矿工防备薄弱点……搜索完成，准备进入。',
    ]);
  });

  it('选项 1 分支：固定 4 句 + 变体一句 + 系统行，逐句照原文', () => {
    const lines = prepAskLines({ spicy: 1, bun: 3, flour: 3 });
    expect(texts(lines)).toEqual([
      '不过话又说回来了，我能准备点啥啊？',
      '建议：可以吃点东西。',
      '什么？',
      '从碳基生物的特性来看，对美食的回忆会成为你在梦域中活动的助力。',
      '还好留了点零食……',
      '现实中获取的食物，可以带进梦域空间里使用。只要你能回忆起它们的味道。',
    ]);
    expect(lines.length).toBe(CH01_PREP_ASK_LEAD.length + 2);
  });

  it('选项 2 分支：郑卿的梦话与旁白逐句照原文，梦话挂「睡着」差分', () => {
    expect(texts(CH01_PREP_STATUS_LINES)).toEqual([
      '老郑现在还好吗？',
      '探测显示，矿点正在初步建设中。郑卿正处于深度睡眠状态。目前生命体征尚且稳定。',
      '……呼噜噜……朕……好香……呼噜噜……',
      '这皇帝梦可给这小子做美了。',
      '不成，得快点让他醒过来，怎么能就让他一个爽？',
      '……',
      '小白打量着你，露出难以理解的表情。',
      '表达符合人类情绪模型-嫉妒，与“友情”判断出现矛盾，正在更新数据……',
      '呃……我开玩笑的，哈哈。',
    ]);
    const dream = CH01_PREP_STATUS_LINES.find((line) => line.speaker === '郑卿');
    expect(dream?.portraitEmotion).toBe('sleeping');
    // 旁白那一句照规矩收脸（`reducePortraitForLine` 对旁白返回 hide，这里只确认它确实没挂脸）。
    const narration = CH01_PREP_STATUS_LINES.find((line) => line.speaker === '旁白');
    expect(narration?.portraitEmotion).toBeUndefined();
    // 「……」那句小白照常上脸：默认脸（不写差分 → 用 `SPEAKER_PORTRAIT_EMOTIONS.xiaobai.neutral`）。
    expect(portraitForSpeaker('小白')?.key).toBe(PORTRAIT_ASSET_KEYS.xiaobai);
  });

  it('零食变体是同一句的两个版本：三样都有才有「还好留了点零食……」，否则只有「去找找吧」', () => {
    const stocked: PrepSnackCounts = { spicy: 1, bun: 1, flour: 1 };
    const cases: readonly PrepSnackCounts[] = [
      { spicy: 0, bun: 1, flour: 1 },
      { spicy: 1, bun: 0, flour: 1 },
      { spicy: 1, bun: 1, flour: 0 },
      { spicy: 0, bun: 0, flour: 0 },
    ];
    expect(prepSnackVariant(stocked)).toBe('stocked');
    for (const counts of cases) expect(prepSnackVariant(counts)).toBe('empty');

    // 背包判定走 `itemCount()`（不是 loot flag）：previewRun 三样都有 → stocked；新手 run 只有手机。
    expect(prepSnackCounts(previewRun())).toEqual({ spicy: 1, bun: 3, flour: 3 });
    expect(prepSnackVariant(prepSnackCounts(previewRun()))).toBe('stocked');
    expect(prepSnackVariant(prepSnackCounts(starterRun()))).toBe('empty');
    expect(itemCount(starterRun(), 'spicy')).toBe(0);

    // **只出一条**：永远不能两段都播。
    const stockedLines = texts(prepAskLines(stocked));
    const emptyLines = texts(prepAskLines({ spicy: 0, bun: 0, flour: 0 }));
    expect(stockedLines).toContain(CH01_PREP_SNACK_LINES.stocked.text);
    expect(stockedLines).not.toContain(CH01_PREP_SNACK_LINES.empty.text);
    expect(emptyLines).toContain(CH01_PREP_SNACK_LINES.empty.text);
    expect(emptyLines).not.toContain(CH01_PREP_SNACK_LINES.stocked.text);
    // 纯函数：同样的背包永远同一句。
    expect(prepSnackLine(stocked)).toBe(CH01_PREP_SNACK_LINES.stocked);
  });

  it('黄色系统行：不显示「系统」二字，正文 tone 是 system 黄', () => {
    expect(CH01_PREP_SYSTEM_NOTE.speaker).toBe('系统');
    expect(CH01_PREP_SYSTEM_NOTE.systemNote).toBe(true);
    expect(speakerLabel('系统')).toBe('');
    expect(speakerLabelForLine(CH01_PREP_SYSTEM_NOTE)).toBe('');
    expect(speakerTone('系统')).toBe('system');
    expect(speakerToneForLine(CH01_PREP_SYSTEM_NOTE)).toBe('system');
    // 颜色只在 `hud-kit` 里定义一次（node 测试不 import 它：hud-kit 会拉起 Phaser），
    // 所以这里按源码断言：「金色系」「面板 Branch 有 system 分支」「不给名字」。
    const hud = source('src/ui/hud-kit.ts');
    expect(hud).toContain('system: SYSTEM_NOTICE_COLOR');
    expect(hud).toMatch(/SYSTEM_NOTICE_COLOR = cssColor\(AVM_THEME\.colors\.focusRing\)/);
    expect(hud).toContain("if (tone === 'system') return 'system';");
    // `AVM_THEME.colors.focusRing` 是主题里的亮金 #f0d79a（深色面板对比度约 13:1）。
    expect(source('src/theme/theme.ts')).toContain('focusRing: 0xf0d79a');
    // 系统行不挂立绘（对位表里显式写了 null）。
    expect(portraitForSpeaker('系统')).toBeNull();
  });

  it('全部台词都非空、且没有第二个「系统」提示行混进角色台词（文案唯一真值）', () => {
    for (const line of CH01_PREP_ALL_LINES) expect(line.text.trim().length).toBeGreaterThan(0);
    expect(CH01_PREP_ALL_LINES.filter((line) => line.systemNote === true)).toHaveLength(1);
  });
});

// ------------------------------------------------------------------ ② 菜单状态机

describe('出发前菜单状态机：1/2 回菜单且不消失，3 关窗回自由活动，4 才出发', () => {
  const counts = { spicy: 1, bun: 1, flour: 1 };

  it('菜单永远是四项（问过也不消失；不走 inquiry 的「问过就删」语义）', () => {
    expect(prepHubMenuItems().map((item) => item.label)).toEqual(
      CH01_PREP_CHOICES.map((item) => item.label),
    );
    expect(prepHubMenuItems()).toHaveLength(4);
  });

  it('选 1 / 2：进分支，播完回到同一个四选项菜单', () => {
    for (const id of ['ask', 'zheng'] as const) {
      const pick = pickPrepChoice(initialPrepHubState(), id, counts);
      expect(pick?.departs).toBe(false);
      expect(pick?.resumesRoam).toBe(false);
      expect(pick?.state.stage).toBe('branch');
      expect(pick?.lines.length).toBeGreaterThan(0);
      const back = prepHubAfterBranch(pick!.state);
      expect(back.stage).toBe('menu');
      // 回菜单之后还能再问同一题（不消失）。
      expect(pickPrepChoice(back, id, counts)?.lines).toEqual(pick?.lines);
    }
  });

  it('选 3「我再去准备一下。」：关窗回自由活动，没有台词、不出发、不推进流程', () => {
    const pick = pickPrepChoice(initialPrepHubState(), 'later', counts);
    expect(pick).not.toBeNull();
    expect(pick?.state.stage).toBe('roam');
    expect(pick?.lines).toEqual([]);
    expect(pick?.departs).toBe(false);
    expect(pick?.resumesRoam).toBe(true);
    // 自由活动不是「一段剧本」：不会回菜单，也不会被 `prepHubAfterBranch()` 拉回 menu。
    expect(prepHubAfterBranch(pick!.state).stage).toBe('roam');
    // 关了窗之后重复回调不推进第二次（下次开口由 `startPrepHub()` 重新从 menu 开始）。
    expect(pickPrepChoice(pick!.state, 'ready', counts)).toBeNull();
  });

  it('选 4：只有它 departs；播完不回菜单', () => {
    const pick = pickPrepChoice(initialPrepHubState(), 'ready', counts);
    expect(pick?.departs).toBe(true);
    expect(pick?.resumesRoam).toBe(false);
    expect(pick?.state.stage).toBe('departing');
    expect(texts(pick!.lines)).toEqual(texts(CH01_PREP_READY_LINES));
    expect(prepHubAfterBranch(pick!.state).stage).toBe('departing');
  });

  it('非 menu 阶段一律不推进（连点 / 重复回调只算一次）', () => {
    const ask = pickPrepChoice(initialPrepHubState(), 'ask', counts)!;
    expect(pickPrepChoice(ask.state, 'ready', counts)).toBeNull();
    const ready = pickPrepChoice(initialPrepHubState(), 'ready', counts)!;
    expect(pickPrepChoice(ready.state, 'ask', counts)).toBeNull();
    // 不认识的 id（改稿/坏输入）也返回 null，场景据此重开菜单而不是卡死。
    expect(pickPrepChoice(initialPrepHubState(), 'nope', counts)).toBeNull();
  });
});

// ------------------------------------------------------------------ ③ 立绘登记 + bundle 闭包

describe('睡着的郑卿：立绘差分登记与 bundle 闭包', () => {
  it('key 与差分表都对上（`portraitEmotion: sleeping` 能直接换图）', () => {
    expect(PORTRAIT_ASSET_KEYS.zhengSleeping).toBe('img.char.portrait.zheng_sleeping');
    expect(SPEAKER_PORTRAIT_EMOTIONS['郑卿']?.sleeping).toBe(PORTRAIT_ASSET_KEYS.zhengSleeping);
    expect(portraitForSpeaker('郑卿', undefined, 'sleeping')?.key).toBe(
      PORTRAIT_ASSET_KEYS.zhengSleeping,
    );
    // 换表情是同一角色原地换图（soft），不是换人入场。
    expect(
      SPEAKER_PORTRAIT_EMOTIONS['郑卿']?.neutral,
    ).not.toBe(SPEAKER_PORTRAIT_EMOTIONS['郑卿']?.sleeping);
  });

  it('只进 `ch01.portraits`（寝室要加载），不进 6 MB 的金殿包', () => {
    const portraits = BUNDLES['ch01.portraits'].assets;
    const asset = portraits.find((item) => item.key === PORTRAIT_ASSET_KEYS.zhengSleeping);
    expect(asset?.url).toBe('assets/img/character/ch01/portrait_zheng_sleeping.png');
    const palace = BUNDLES['cutscene.ch01palace'].assets;
    expect(palace.some((item) => item.key === PORTRAIT_ASSET_KEYS.zhengSleeping)).toBe(false);
    // 寝室模块的依赖闭包里必须有它（否则实机就是「有字没脸」）。
    const loaded = new Set(expandBundleIds(MODULES.ch01Dorm.requires));
    expect(loaded.has('ch01.portraits')).toBe(true);
  });

  it('文件存在、720×900 RGBA、体积合理（实机规格由 `palace-five-items` 的全量立绘表覆盖）', () => {
    const file = 'public/assets/img/character/ch01/portrait_zheng_sleeping.png';
    expect(existsSync(file)).toBe(true);
    const buffer = readFileSync(file);
    expect(buffer.toString('ascii', 1, 4)).toBe('PNG');
    // IHDR：宽/高/位深/颜色类型（6 = RGBA）。
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    expect([width, height]).toEqual([720, 900]);
    expect(buffer[24]).toBe(8);
    expect(buffer[25]).toBe(6);
    // 体积合理（720×900 透明立绘约 0.6–0.9 MB）；太小说明是空图/占位。
    expect(statSync(file).size).toBeGreaterThan(300 * 1024);
  });
});

// ------------------------------------------------------------------ ④ cue 分类 + 跳过点 + 源码护栏

describe('systemNote 是表现型 cue：跳过不补播，且准备阶段没有任何状态型 cue', () => {
  it('分类表里有它，而且是表现型', () => {
    expect(cueKeysOfKind('expressive')).toContain('systemNote');
    expect(DIALOGUE_CUE_KINDS.systemNote).toBe('expressive');
    // 状态型仍然只有 bgm（别把系统提示做成「跳过也要补一行黄字」）。
    expect(cueKeysOfKind('stateful')).toEqual(['bgm']);
  });

  it('把每个 lineIndex 都当跳过点：准备阶段不产生任何状态变化（不改曲/不改目标）', () => {
    const segments: readonly (readonly DialogueLine[])[] = [
      CH01_PREP_OPENING,
      prepAskLines({ spicy: 1, bun: 1, flour: 1 }),
      prepAskLines({ spicy: 0, bun: 0, flour: 0 }),
      CH01_PREP_STATUS_LINES,
      CH01_PREP_READY_LINES,
    ];
    for (const lines of segments) {
      for (let index = 0; index <= lines.length; index += 1) {
        expect(reduceStateCues(lines, index), `${lines[0]?.text} @${index}`).toEqual({});
      }
      for (const line of lines) expect(stateCuesOfLine(line)).toEqual({});
    }
    // 系统行只带表现型 cue：跳过时不会「补演」一行黄字。
    expect(stateCuesOfLine(CH01_PREP_SYSTEM_NOTE)).toEqual({});
    expect(DIALOGUE_CUE_KINDS.systemNote).toBe('expressive');
  });
});

describe('场景接线护栏：出发前枢纽走多段剧本，只有「准备好了。」推进流程', () => {
  const text = source(SCENE);

  it('interact() 的 prep 分支改成 startPrepHub()，不直接 finishPrep()', () => {
    const body = bodyOf(text, 'private interact(): void');
    const prepStart = body.indexOf("this.flow.state.phase === 'prep'");
    const prep = body.slice(prepStart, body.indexOf("this.flow.state.phase !== 'explore'"));
    expect(prep).toContain('this.startPrepHub()');
    expect(prep).not.toContain('this.finishPrep()');
    // 232 的床边短句还在、而且排在小白之后。
    expect(prep).toContain('this.startPrepZheng()');
    expect(prep.indexOf('this.nearXiaobai')).toBeLessThan(prep.indexOf('this.startPrepZheng()'));
  });

  it('finishDialogue()：prep 枢纽段落先收尾，本轮不推进节点；且顺序在 after 段之前', () => {
    const body = bodyOf(text, 'private finishDialogue(): void');
    expect(body).toContain('this.prepScript');
    expect(body).toContain('this.finishPrepScript(prepScript)');
    const prepIndex = body.indexOf('this.finishPrepScript(prepScript)');
    const nodeIndex = body.indexOf('this.flow.nodeCompleted()');
    expect(prepIndex).toBeGreaterThanOrEqual(0);
    expect(prepIndex).toBeLessThan(nodeIndex);
    // 回菜单的那两条路径必须在 `nodeCompleted()` 之前 return（否则会跳结束卡）。
    const beforeNode = body.slice(0, nodeIndex);
    expect(beforeNode).toContain('return;');
  });

  it('finishPrepScript()：opening/branch 回菜单，只有 ready 调 finishPrep()', () => {
    const body = bodyOf(text, 'private finishPrepScript(');
    expect(body).toContain("if (stage === 'ready')");
    expect(body).toContain('this.finishPrep()');
    expect(body).toContain('this.openPrepHubMenu()');
    expect(body).toContain('prepHubAfterBranch');
    // 只有 ready 分支能进 finishPrep：它必须出现在 ready 判断之后、菜单之前。
    expect(body.indexOf("if (stage === 'ready')")).toBeLessThan(body.indexOf('this.finishPrep()'));
  });

  it('菜单走 prepHubMenuItems()（四选项），不借 after 段的 inquiryMenuItems（问过会消失）', () => {
    const body = bodyOf(text, 'private openPrepHubMenu(');
    expect(body).toContain('prepHubMenuItems()');
    expect(body).toContain('openStoryChoice');
    expect(body).not.toContain('inquiryMenuItems');
    expect(body).not.toContain('markAsked');
  });

  it('台词真值不在场景里：新开场句/选项文案只出现在 src/story/ 里', () => {
    for (const literal of [
      '你可以先准备一下，准备好了就开始任务。',
      '我可以做什么准备？',
      '郑卿现在怎么样了？',
      '我再去准备一下。',
      '准备好了。',
      '现实中获取的食物，可以带进梦域空间里使用。',
    ]) {
      // 只查「真正会渲染的字符串字面量」；注释里引用选项文案不算台词硬编码。
      expect(text.includes(`'${literal}'`), `场景里不该出现台词字面量：${literal}`).toBe(false);
    }
  });

  it('onPrepPicked()：重复回调不重复推进，也不在台词上再叠一层菜单', () => {
    const body = bodyOf(text, 'private onPrepPicked(');
    expect(body).toContain('pickPrepChoice');
    expect(body).toContain("if (this.prepHub.stage === 'menu') this.openPrepHubMenu()");
    // 每个选项只设一次 prepScript；departs 只有「准备好了。」那条路径。
    expect(body).toContain("pick.departs ? 'ready' : 'branch'");
  });

  it('「我再去准备一下。」只关窗还控制权：不播台词、不碰 flow', () => {
    const body = bodyOf(text, 'private onPrepPicked(');
    expect(body).toContain('if (pick.resumesRoam)');
    const roam = body.slice(body.indexOf('if (pick.resumesRoam)'));
    // 这段提前 return，`startDialogue()` 必须在它之后——否则会拿空台词开一段对话。
    expect(roam).toContain('return;');
    expect(roam.indexOf('this.syncControls()')).toBeGreaterThanOrEqual(0);
    expect(body.indexOf('if (pick.resumesRoam)')).toBeLessThan(
      body.indexOf('this.startDialogue([...pick.lines])'),
    );
    // 不推进流程：既不 `finishPrep()`，也不 `flow.*`。
    expect(roam).not.toContain('finishPrep()');
    expect(roam).not.toContain('this.flow.');
  });

  it('resetState() 复位枢纽状态（场景实例会复用，不能把上一局的菜单带进下一局）', () => {
    const body = bodyOf(text, 'private resetState(): void');
    expect(body).toContain('this.prepHub = initialPrepHubState()');
    expect(body).toContain('this.prepScript = null');
  });

  it('选项菜单是模态：世界暂停 / 交互被挡住 / 摇杆关掉 / 提示不探头', () => {
    const update = bodyOf(text, 'override update(');
    expect(update).toContain('this.choiceModal?.open === true');
    const interact = bodyOf(text, 'private interact(): void');
    expect(interact).toContain('this.choiceModal?.open === true');
    const sync = bodyOf(text, 'private syncControls(): void');
    expect(sync).toContain('this.choiceModal?.open !== true');
    // prep 是自由活动：菜单开着时，世界里的交互提示与「◆ 翻找」标记不能从面板背后探出来。
    expect(bodyOf(text, 'private updateNearPrep(): void')).toContain(
      'this.choiceModal?.open !== true',
    );
    expect(bodyOf(text, 'private syncPrepMarkers(): void')).toContain(
      'this.choiceModal?.open !== true',
    );
  });

  it('232 的 prep 床边短句与优先级保留（本次改动不许带坏）', () => {
    // 行为断言在 `ch01-prep-zheng.test.ts`；这里只确认场景里没有把那条分支删掉。
    const update = bodyOf(text, 'private updateNearPrep(): void');
    expect(update).toContain('findPrepZheng');
    const start = bodyOf(text, 'private startPrepZheng(): void');
    expect(start).toContain('CH01_PREP_ZHENG_LINES');
  });

  it('预览阶段表没有被擅自扩值（prep 不是合法预览 phase）', () => {
    const flow = source('src/story/ch01-flow.ts');
    const table = flow.slice(
      flow.indexOf('CH01_PREVIEW_PHASES = ['),
      flow.indexOf('] as const;', flow.indexOf('CH01_PREVIEW_PHASES = [')),
    );
    expect(table).not.toContain("'prep'");
  });
});
