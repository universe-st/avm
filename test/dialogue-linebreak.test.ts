import { CH01_PREP_ALL_LINES } from '../src/story/ch01-prep';
import * as battle from '../src/story/ch01-first-battle';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CH01_NODES } from '../src/story/ch01-dorm';
import {
  CH01_AFTER_CLOSING,
  CH01_AFTER_HANDOFF,
  CH01_AFTER_INQUIRY,
  CH01_AFTER_INTRO,
} from '../src/story/ch01-after';
import { KITCHEN_NODES } from '../src/story/ch01-kitchen';
import {
  FLIGHT_EXIT_LINES,
  FLIGHT_KILL_LINES,
  FLIGHT_MISS_LINE,
  FLIGHT_WIN_LINES,
  FOLLOW_BEATS,
  FOLLOW_GUARD_LINES,
  FOLLOW_START_LINES,
  flightArrivalLines,
  followAnswerLine,
} from '../src/story/ch01-kitchen-follow';
import { PALACE_BEATS } from '../src/story/ch01-palace';
import { CINING_OPENING_LINES } from '../src/story/ch01-cining-opening';
import { CINING_GUIDE_SCRIPTS } from '../src/story/ch01-cining-guide';
import {
  KUNNING_DRAFT_DIALOGUES,
  KUNNING_PREGATE_DEFLECT_LINES,
  KUNNING_SCRIPT,
} from '../src/story/ch01-kunning';
import { PROLOGUE_CUES } from '../src/story/prologue';
import {
  DIALOGUE_CONTENT_WIDTH,
  DIALOGUE_LINE_CHARS,
  dialogueLayout,
  balanceDialogueLine,
  isForbiddenLineStart,
  isTokenChar,
} from '../src/story/dialogue';
import { paginateText } from '../src/story/dialogue-player';
// 框架负责「渲染时按宽度折行」的那一半规则：两边的判定必须一致，否则剧情层合规、画面仍会翻车。
import {
  rewrapOverflowingLines,
  isForbiddenLineStart as isForbiddenLineStartInWidgets,
  isTokenChar as isTokenCharInWidgets,
} from '../vendor/phaser-mvvm/packages/widgets/src/text-truncate';

/**
 * 台词换行规则（需求原话）：
 * 「当一名角色单段对话过长需要翻页时，应该在合适的地方断开。并且任何换行的地方，
 *   新行第一个字符不能是除前引号、前书名号之外的任何标点符号。」
 *
 * 这里守三层：
 * 1. 判定函数本身（Unicode 标点分类 + 前引号/前书名号白名单）；
 * 2. 两个换行来源：`paginateText`（翻页）与 `balanceDialogueLine`（页内折行）；
 * 3. 全部剧本数据:每一页、每一行、每个手写 `\n` 都过一遍，新增台词自动受管。
 */

/** 和场景一致的每页字数（`DIALOGUE_PAGE_CHARS`）。 */
const PAGE_CHARS = 68;

/** 一行对话真正会显示的第一行之前，不允许出现「行首标点」。 */
function expectLegalLines(text: string, label: string): void {
  const chars = Array.from(text);
  chars.forEach((char, index) => {
    if (chars[index - 1] !== '\n' || index === 0) return;
    expect(isForbiddenLineStart(char), `${label} 第 ${index + 1} 字「${char}」不能作为行首`).toBe(false);
  });
}

function allStoryTexts(): { id: string; text: string }[] {
  const texts: { id: string; text: string }[] = [];
  for (const node of Object.values(CH01_NODES)) {
    node.lines.forEach((line, index) => texts.push({ id: `dorm/${node.id}[${index}]`, text: line.text }));
  }
  CH01_AFTER_INTRO.forEach((line, index) => texts.push({ id: `after/intro[${index}]`, text: line.text }));
  for (const question of CH01_AFTER_INQUIRY.questions) {
    question.lines.forEach((line, index) =>
      texts.push({ id: `after/${question.id}[${index}]`, text: line.text }),
    );
  }
  CH01_AFTER_CLOSING.forEach((line, index) => texts.push({ id: `after/closing[${index}]`, text: line.text }));
  CH01_AFTER_HANDOFF.forEach((line, index) => texts.push({ id: `after/handoff[${index}]`, text: line.text }));
  for (const node of Object.values(KITCHEN_NODES)) {
    node.lines.forEach((line, index) => texts.push({ id: `kitchen/${node.id}[${index}]`, text: line.text }));
  }
  for (const beat of FOLLOW_BEATS) {
    texts.push({ id: `kitchen-follow/${beat.id}/ask`, text: beat.ask.text });
    texts.push({ id: `kitchen-follow/${beat.id}/answer`, text: followAnswerLine('嗯').text });
    beat.reply.forEach((line, index) =>
      texts.push({ id: `kitchen-follow/${beat.id}/reply[${index}]`, text: line.text }),
    );
    beat.timeout.forEach((line, index) =>
      texts.push({ id: `kitchen-follow/${beat.id}/timeout[${index}]`, text: line.text }),
    );
    beat.closer.forEach((line, index) =>
      texts.push({ id: `kitchen-follow/${beat.id}/closer[${index}]`, text: line.text }),
    );
  }
  for (const [key, lines] of [
    ['start', FOLLOW_START_LINES],
    ['guard', FOLLOW_GUARD_LINES],
    ['arrival-0', flightArrivalLines(0)],
    ['arrival-1', flightArrivalLines(1)],
    ['arrival-early', flightArrivalLines(3, true)],
    ['win', FLIGHT_WIN_LINES],
    ['kill', FLIGHT_KILL_LINES],
    ['exit', FLIGHT_EXIT_LINES],
    ['miss', [FLIGHT_MISS_LINE]],
  ] as const) {
    lines.forEach((line, index) =>
      texts.push({ id: `kitchen-follow/line-${key}[${index}]`, text: line.text }),
    );
  }
  PALACE_BEATS.forEach((beat, index) => {
    if (beat.kind === 'say') texts.push({ id: `palace/beat[${index}]`, text: beat.text });
  });
  CINING_OPENING_LINES.forEach((line, index) =>
    texts.push({ id: `cining-opening/line[${index}]`, text: line.text }),
  );
  for (const [key, lines] of Object.entries(CINING_GUIDE_SCRIPTS)) {
    (lines as readonly { readonly text: string }[]).forEach((line, index) =>
      texts.push({ id: `cining-guide/${key}[${index}]`, text: line.text }),
    );
  }
  for (const [key, seg] of Object.entries(KUNNING_SCRIPT)) {
    seg.lines.forEach((line, index) =>
      texts.push({ id: `kunning/${key}[${index}]`, text: line.text }),
    );
  }
  KUNNING_DRAFT_DIALOGUES.forEach((group, groupIndex) => {
    group.forEach((line, index) =>
      texts.push({ id: `kunning-draft/draft${groupIndex + 1}[${index}]`, text: line.text }),
    );
  });
  KUNNING_PREGATE_DEFLECT_LINES.forEach((line, index) =>
    texts.push({ id: `kunning-pregate/deflect[${index}]`, text: line.text }),
  );
  const extra = [
    ...CH01_PREP_ALL_LINES, ...battle.FIRST_BATTLE_MOVE_PRE_LINES, ...battle.FIRST_BATTLE_MOVE_POST_LINES,
    ...battle.FIRST_BATTLE_GUARD_PRE_LINES, ...battle.FIRST_BATTLE_GUARD_POST_LINES,
    ...[...battle.FIRST_BATTLE_ENTER_BEATS, ...battle.FIRST_BATTLE_ATTACK_BEATS]
      .flatMap(beat => beat.kind === 'line' ? [beat.line] : []),
  ];
  extra.forEach(({ text }, index) => texts.push({ id: `prep-battle/${index}`, text }));
  return texts;
}

describe('isForbiddenLineStart · 行首禁则判定', () => {
  it('把中文/英文/全角标点都判成「不能起行」', () => {
    for (const char of ['，', '。', '、', '；', '：', '？', '！', '…', '—', '·', '％', '%', ',', '.', '!', '?', ':', ';', ')', '）', ']', '」', '』', '》', '〉', '】', '〕']) {
      expect(isForbiddenLineStart(char), char).toBe(true);
    }
  });

  it('前引号与前书名号可以起行', () => {
    for (const char of ['「', '『', '《', '〈', '“', '‘']) {
      expect(isForbiddenLineStart(char), char).toBe(false);
    }
  });

  it('普通文字/数字/空白不算标点', () => {
    for (const char of ['周', '全', 'A', '7', ' ', '　', '']) {
      expect(isForbiddenLineStart(char), JSON.stringify(char)).toBe(false);
    }
    expect(isForbiddenLineStart(undefined)).toBe(false);
  });

  it('不可拆 token 的判定与框架一致（数字/英文词/百分号）', () => {
    const samples = [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz%‰％._+:/#-，。、；：？！…—·「」（）　 '];
    for (const char of samples) {
      expect(isTokenCharInWidgets(char), JSON.stringify(char)).toBe(isTokenChar(char));
    }
    expect(isTokenChar('3')).toBe(true);
    expect(isTokenChar('%')).toBe(true);
    expect(isTokenChar('A')).toBe(true);
    expect(isTokenChar('-')).toBe(true);
    expect(isTokenChar('。')).toBe(false);
    expect(isTokenChar('周')).toBe(false);
    expect(isTokenChar(undefined)).toBe(false);
  });

  it('与框架渲染折行的判定完全一致（防两边漂移）', () => {
    const samples = [
      ...'，。、；：？！…—·％%.,!?:;)]』》〉】〕「『《〈“‘”’（）【】',
      ...'周全小白7A　 ',
    ];
    for (const char of samples) {
      expect(isForbiddenLineStartInWidgets(char), char).toBe(isForbiddenLineStart(char));
    }
  });
});

describe('paginateText · 翻页断点', () => {
  it('优先在句末标点后断，而不是在句子中间硬切', () => {
    const text = '我是灵能族为抵抗因泰里的扩张，派往各个星球的指引者，编号TEAR-27。灵能族属于能量生命，其生命本质是宇宙空间中以复杂的组合频率振动的谐波。';
    const pages = paginateText(text, PAGE_CHARS);
    expect(pages[0]?.endsWith('。')).toBe(true);
    expect(pages.join('')).toBe(text);
    // 句末断点在一页的中后段，不是「切到 68 字为止」。
    expect(Array.from(pages[0] ?? '').length).toBeLessThan(PAGE_CHARS);
  });

  it('下一页绝不能以标点开头：包括百分号、右引号、句号', () => {
    const text = '另外，如果拖延太久，清除因泰里矿点的难度会指数级上升。40地球日后，目标生命体征开始不可逆恶化。150地球日后，生命终结概率超过99.7%。';
    const pages = paginateText(text, PAGE_CHARS);
    expect(pages).toHaveLength(2);
    for (const page of pages) expect(isForbiddenLineStart(Array.from(page)[0])).toBe(false);
    expect(pages[1]?.startsWith('150')).toBe(true);
    expect(pages.join('')).toBe(text);
  });

  it('句尾的右引号/句号会跟上一页走，不单开一页', () => {
    const text = `${'一'.repeat(66)}他说：「走。」`;
    const pages = paginateText(text, PAGE_CHARS);
    expect(pages.join('')).toBe(text);
    expect(isForbiddenLineStart(Array.from(pages[1] ?? '')[0])).toBe(false);
  });

  it('收尾页太短时把断点往前挪，避免点一下只翻出一两个字', () => {
    // 69 字、上限 68：硬切会把一个「二」留成 1 字的下一页，应改为在「。」后断开（31 / 38）。
    const text = `${'一'.repeat(30)}。${'二'.repeat(38)}`;
    const pages = paginateText(text, PAGE_CHARS);
    expect(pages).toHaveLength(2);
    expect(pages[0]?.endsWith('。')).toBe(true);
    expect(Array.from(pages[1] ?? '').length).toBeGreaterThanOrEqual(6);
    expect(pages.join('')).toBe(text);
  });

  it('挪不动断点、又不值得单开一页时，并回上一页（面板放得下就不硬拆）', () => {
    const text = `${'一'.repeat(68)}好。`;
    const pages = paginateText(text, PAGE_CHARS);
    expect(pages).toHaveLength(1);
    expect(pages[0]).toBe(text);
  });

  it('翻页不拆数字：99.7% 这类 token 整体留在同一页', () => {
    const text = '一二三四五六七八九32.47%后面还有字';
    const pages = paginateText(text, 10);
    expect(pages.join('')).toBe(text);
    expect(pages[0]?.endsWith('32.47%')).toBe(true);
  });

  it('不丢字、不产生空页，短句不分页', () => {
    expect(paginateText('短句。', PAGE_CHARS)).toEqual(['短句。']);
    expect(paginateText('……', 0)).toEqual(['……']);
    const text = '沉睡症全球蔓延，患者莫名长睡不醒，明山县已有十四例，校医院也查不出原因。'.repeat(3);
    const pages = paginateText(text, 20);
    expect(pages.every((page) => page.length > 0)).toBe(true);
    expect(pages.join('')).toBe(text);
  });
});

describe('balanceDialogueLine · 页内折行', () => {
  it('第二行不能以右括号开头（「……？！）」曾把右括号挤到行首）', () => {
    // 20 字：按 19 字折行会把「）」留成 1 字尾行，提前断到「，」后。
    const text = '（……你不是罪该万死吗，饶什么命啊？！）';
    const balanced = balanceDialogueLine(text);
    const lines = balanced.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines.join('')).toBe(text);
    expect(isForbiddenLineStart(Array.from(lines[1] ?? '')[0])).toBe(false);
    expect(lines[1]?.endsWith('）')).toBe(true);
  });

  it('一行放得下（18 字，612px ≤ 628）就不插入换行；19 字（646px > 628）防短尾提前断', () => {
    const orig19 = '（……你不是罪该万死吗，饶什么命啊？）';
    const fits18 = Array.from(orig19).slice(0, 18).join('');
    expect(Array.from(fits18)).toHaveLength(18);
    expect(balanceDialogueLine(fits18)).toBe(fits18);
    // 19 个汉字在 628px 里放不下（646px），渲染层硬折会只剩「？）」2 字尾行；页内折行应在「，」后断。
    const balanced = balanceDialogueLine(orig19);
    const lines = balanced.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines.join('')).toBe(orig19);
    expect(isForbiddenLineStart(Array.from(lines[1] ?? '')[0])).toBe(false);
    const rendered = rewrapOverflowingLines(lines, DIALOGUE_CONTENT_WIDTH, (s) => Array.from(s).length * 34);
    expect(Array.from(rendered[rendered.length - 1] ?? '').length).toBeGreaterThanOrEqual(5);
  });

  it('断点重折后最后一行也不能是孤行（按框架真实 628 宽折行核对）', () => {
    // 10 字 +「，」+ 7 字 +「。」+ 21 字 = 40 字。
    // 若手工在「。」后断会把余下部分折出过短尾行；交给框架真实按 628px / 34px 重折后尾行必须 ≥5 字。
    const text = `${'甲'.repeat(10)}，${'乙'.repeat(7)}。${'丙'.repeat(21)}`;
    const lines = balanceDialogueLine(text).split('\n');
    expect(lines.join('')).toBe(text);
    const rendered = rewrapOverflowingLines(lines, DIALOGUE_CONTENT_WIDTH, (s) => Array.from(s).length * 34);
    expect(Array.from(rendered[rendered.length - 1] ?? '').length).toBeGreaterThanOrEqual(5);
  });

  it('正文宽度常量与 hud-kit 的 628px 同源：普通 18 字、大字 15 字', () => {
    const hudSource = readFileSync('src/ui/hud-kit.ts', 'utf8');
    const match = /const DIALOGUE_CONTENT_WIDTH\s*=\s*(\d+)\s*;/.exec(hudSource);
    expect(match, 'hud-kit.ts 里应定义 const DIALOGUE_CONTENT_WIDTH').not.toBeNull();
    expect(DIALOGUE_CONTENT_WIDTH).toBe(Number(match?.[1]));
    expect(DIALOGUE_CONTENT_WIDTH).toBe(628);
    expect(DIALOGUE_LINE_CHARS).toBe(18);
    expect(dialogueLayout(false)).toEqual({ pageChars: 68, lineChars: 18, fontSize: 34 });
    expect(dialogueLayout(true)).toEqual({ pageChars: 44, lineChars: 15, fontSize: 40 });
    expect(18 * 34).toBeLessThanOrEqual(DIALOGUE_CONTENT_WIDTH);
    expect(19 * 34).toBeGreaterThan(DIALOGUE_CONTENT_WIDTH);
    expect(15 * 40).toBeLessThanOrEqual(DIALOGUE_CONTENT_WIDTH);
    expect(16 * 40).toBeGreaterThan(DIALOGUE_CONTENT_WIDTH);
  });

  it('cut=5 的句末断点不再漏掉；「手谕」不被拆成「手 / 谕？」孤行', () => {
    const { lineChars, fontSize } = dialogueLayout(true);
    // 「你是何人？」正好 5 字（cut=5），旧循环 index > MIN_WRAP_TAIL 把它漏掉。
    const fount = '你是何人？竟敢窥破这坤宁宫的机关？';
    const balancedFount = balanceDialogueLine(fount, lineChars);
    expect(balancedFount).toBe('你是何人？\n竟敢窥破这坤宁宫的机关？');
    const renderedFount = rewrapOverflowingLines(
      balancedFount.split('\n'),
      DIALOGUE_CONTENT_WIDTH,
      (s) => Array.from(s).length * fontSize,
    );
    expect(renderedFount).toEqual(['你是何人？', '竟敢窥破这坤宁宫的机关？']);

    const edict = '通融个鬼！连个御玺印都没有，背面还画着鬼画符——这也配叫手谕？';
    const balancedEdict = balanceDialogueLine(edict, lineChars);
    const renderedEdict = rewrapOverflowingLines(
      balancedEdict.split('\n'),
      DIALOGUE_CONTENT_WIDTH,
      (s) => Array.from(s).length * fontSize,
    );
    expect(renderedEdict.length).toBeLessThanOrEqual(5);
    expect(renderedEdict.join('')).toBe(edict);
    expect(renderedEdict.some((line) => line.includes('手谕'))).toBe(true);
    expect(Array.from(renderedEdict[renderedEdict.length - 1] ?? '').length).toBeGreaterThanOrEqual(5);
  });

  it('第二行不能只剩一个短词（「斩了！」）', () => {
    const text = '……哼，真是不知天高地厚！拖出午门，斩了！';
    const lines = balanceDialogueLine(text).split('\n');
    expect(lines).toHaveLength(2);
    expect(Array.from(lines[1] ?? '').length).toBeGreaterThanOrEqual(4);
  });

  it('任何折行结果都满足行首禁则', () => {
    for (const { text } of allStoryTexts()) {
      for (const page of paginateText(text, PAGE_CHARS)) {
        const balanced = balanceDialogueLine(page);
        expectLegalLines(balanced, text.slice(0, 12));
      }
    }
  });
});

describe('全部剧本数据 · 换行合规', () => {
  it('每一页、每一行都以非标点起行（只有整句话的第一个字不受限）', () => {
    const problems: string[] = [];
    for (const { id, text } of allStoryTexts()) {
      const pages = paginateText(text, PAGE_CHARS).map((page) => balanceDialogueLine(page));
      expect(pages.join('').replace(/\n/g, '')).toBe(text.replace(/\n/g, ''));
      pages.forEach((page, pageIndex) => {
        const lines = page.split('\n');
        lines.forEach((line, lineIndex) => {
          if (pageIndex === 0 && lineIndex === 0) return; // 整句开头不叫「换行」
          const first = Array.from(line)[0];
          if (isForbiddenLineStart(first)) problems.push(`${id} p${pageIndex + 1}l${lineIndex + 1}「${line.slice(0, 16)}」`);
        });
        // 翻页也不能把页撑到面板之外（68 字上限 + 行末标点/token 回拉最多多带几个字）。
        expect(Array.from(page).length, `${id} 第 ${pageIndex + 1} 页`).toBeLessThanOrEqual(PAGE_CHARS + 8);
      });
      // 页与页之间也不能把数字/英文词拆开（按去掉折行符后的页长算偏移）。
      const flatPages = pages.map((page) => page.replace(/\n/g, ''));
      const flat = Array.from(text.replace(/\n/g, ''));
      let offset = 0;
      for (const page of flatPages) {
        offset += Array.from(page).length;
        if (
          offset < flat.length &&
          isTokenChar(flat[offset - 1]) &&
          isTokenChar(flat[offset])
        ) {
          problems.push(`${id} 第 ${offset} 字处把 token 拆到了两页`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('剧本里手写的换行（如果有）同样不能以标点起行', () => {
    for (const { id, text } of allStoryTexts()) expectLegalLines(text, id);
  });

  it('开幕文案的手工断行也合规', () => {
    for (const cue of PROLOGUE_CUES) {
      cue.lines.slice(1).forEach((line, index) => {
        expect(isForbiddenLineStart(Array.from(line)[0]), `${cue.id}[${index + 1}]「${line}」`).toBe(false);
      });
    }
  });
});

it('C07 大字按保守宽度折行，页数可变但不截字、不漏字、不让标点起行', () => {
  const { pageChars, lineChars, fontSize } = dialogueLayout(true);
  for (const { id, text } of allStoryTexts()) {
    const pages = paginateText(text, pageChars);
    const lines = pages.flatMap(page => {
      const balanced = balanceDialogueLine(page, lineChars);
      const rendered = rewrapOverflowingLines(balanced.split('\n'), 628, str => Array.from(str).length * fontSize);
      expect(rendered.length, id).toBeLessThanOrEqual(5);
      return rendered;
    });
    expect(lines.join(''), id).toBe(text.replace(/\n/g, ''));
    expectLegalLines(lines.join('\n'), id);
    for (let i = 1; i < pages.length; i++) {
      expect(isTokenChar(pages[i - 1]?.at(-1)) && isTokenChar(pages[i]?.[0]), id).toBe(false);
    }
  }
});

it('全量剧本（含坤宁宫 KUNNING_SCRIPT）普通 34px 与 628px 真实折行双模式排版合规且无 <5 字短尾孤行', () => {
  const all = allStoryTexts();
  const kunningCount = Object.values(KUNNING_SCRIPT).reduce((sum, seg) => sum + seg.lines.length, 0);
  expect(kunningCount).toBeGreaterThan(50);
  expect(all.filter((t) => t.id.startsWith('kunning/'))).toHaveLength(kunningCount);

  const problems: string[] = [];
  for (const large of [false, true]) {
    const mode = large ? '大字' : '普通';
    const { pageChars, lineChars, fontSize } = dialogueLayout(large);
    for (const { id, text } of all) {
      const pages = paginateText(text, pageChars);
      if (pages.join('') !== text) problems.push(`${mode} ${id} 分页丢字/改字`);
      const flatLen = Array.from(text.replace(/\n/g, '')).length;
      let flatOffset = 0;
      pages.forEach((page, pi) => {
        const balanced = balanceDialogueLine(page, lineChars);
        if (balanced.replace(/\n/g, '') !== page.replace(/\n/g, '')) {
          problems.push(`${mode} ${id} p${pi} balance 丢字/改字`);
        }
        // 手工 \n 边界：行首禁则 + 不拆 token。
        const bchars = Array.from(balanced);
        bchars.forEach((ch, index) => {
          if (ch !== '\n') return;
          if (isForbiddenLineStart(bchars[index + 1])) {
            problems.push(`${mode} ${id} p${pi} 手工换行后标点起行「${bchars[index + 1]}」`);
          }
          if (isTokenChar(bchars[index - 1]) && isTokenChar(bchars[index + 1])) {
            problems.push(`${mode} ${id} p${pi} 手工换行拆开 token（第 ${index} 字后）`);
          }
        });
        const rendered = rewrapOverflowingLines(balanced.split('\n'), DIALOGUE_CONTENT_WIDTH, (s) => Array.from(s).length * fontSize);
        if (rendered.length > 5) {
          problems.push(`${mode} ${id} p${pi} 渲染行数 ${rendered.length} > 5（会被 maxLines:5 截断）：${JSON.stringify(rendered)}`);
        }
        for (const line of rendered) {
          if (flatOffset > 0 && isForbiddenLineStart(Array.from(line)[0])) {
            problems.push(`${mode} ${id} p${pi} 渲染折行标点起行：${JSON.stringify(line)}`);
          }
          flatOffset += Array.from(line).length;
        }
        if (rendered.length >= 2) {
          const lastLen = Array.from(rendered[rendered.length - 1] ?? '').length;
          if (lastLen < 5) {
            problems.push(`${mode} ${id} p${pi} 出现 <5 字短尾孤行（${lastLen} 字）：${JSON.stringify(rendered)}`);
          }
        }
        // 翻页边界不拆 token：按去掉 \n 后的页尾/下页首字判断。
        if (pi + 1 < pages.length) {
          const flatPages = pages.map((p) => Array.from(p.replace(/\n/g, '')));
          const prevLast = flatPages[pi]?.at(-1);
          const nextFirst = flatPages[pi + 1]?.[0];
          if (isTokenChar(prevLast) && isTokenChar(nextFirst)) {
            problems.push(`${mode} ${id} p${pi} 页间拆开 token`);
          }
        }
      });
      expect(flatOffset, `${mode} ${id} 渲染总字数等于原句字数`).toBe(flatLen);
    }
  }
  expect(problems).toEqual([]);
});
