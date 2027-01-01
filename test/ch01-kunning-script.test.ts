import { describe, expect, it } from 'vitest';
import { KUNNING_ASSET_KEYS } from '../src/assets/keys';
import {
  KUNNING_ACTIONS,
  KUNNING_ALL_CUES,
  KUNNING_CUES,
  KUNNING_NOTICES,
  KUNNING_OBJECTIVES,
  KUNNING_DRAFT_DIALOGUES,
  KUNNING_SCRIPT,
  KUNNING_SCRIPT_IDS,
  KUNNING_SCRIPT_META,
  kunningActionLabel,
  kunningObjectiveFor,
  type KunningCue,
  type KunningScriptId,
} from '../src/story/ch01-kunning';
import { SPEAKER_PORTRAITS, portraitForSpeaker } from '../src/story/portraits';
import { isXiaobaiSpeaker, type PortraitEmotion } from '../src/story/dialogue';

/**
 * 坤宁宫剧本逐字护栏（四狮莲池 + 全屏闪回 CG 版，CONTRACT §4）。
 *
 * 骨架保留原 15 段并新增第 16 段 `gateEdictRejected`；旧「爱心/六狮/水心」解谜描述全部清除，
 * 画面/特效只走 `KUNNING_CUES` 与 `DialogueLine.cg`，不写进台词（3-B 两张废稿原文保留为两条 `narration`）。
 */

type LineShape = {
  speaker: string;
  text: string;
  portraitEmotion?: PortraitEmotion;
  systemNote?: true;
  cg?: string;
};

const EXPECTED_LINES: Record<KunningScriptId, LineShape[]> = {
  opening: [
    { speaker: '周全', text: '坤宁宫……按那太监指的路，养心殿应该还在东北边。', portraitEmotion: 'frown' },
    { speaker: '小白', text: '提醒：前方巡逻密集，你这身校服在宫里过于显眼。', portraitEmotion: 'thinking' },
    { speaker: '周全', text: '先往里摸摸看，总能找到混进养心殿的门道。' },
  ],
  gateUnmasked: [
    { speaker: '金吾卫', text: '站住！什么人？穿得奇装异服，也敢往养心殿闯？' },
    { speaker: '周全', text: '（好家伙，枪尖都快怼鼻尖上了……硬闯肯定没戏。）', portraitEmotion: 'awkward' },
    { speaker: '周全', text: '（看来得先弄身太监衣裳，才好混到门前。）', portraitEmotion: 'frown' },
    { speaker: '小白', text: '建议：附近有落单太监巡逻。悄声借一身行头，别惊动旁人。', portraitEmotion: 'thinking' },
  ],
  gateInterrogate: [
    { speaker: '金吾卫', text: '哪宫的小太监？缩手缩脚的，往这儿蹭什么呢？' },
    { speaker: '周全（太监形态）', text: '回军爷，小的奉命来给皇上递个急信……' },
    {
      speaker: '金吾卫',
      text: '养心殿这道门，只放肯、麦二位御厨和坤宁宫蒋妃娘娘。旁人？一律凭皇上手谕放行！',
    },
    { speaker: '金吾卫', text: '手谕呢？拿出来验验！' },
    { speaker: '周全（太监形态）', text: '这个……出门太急，忘、忘带了……', portraitEmotion: 'awkward' },
    { speaker: '金吾卫', text: '妖人假冒内侍！来人——抓刺客！' },
  ],
  gateRetreat: [
    { speaker: '周全', text: '不是吧，这金吾卫怎么越打越多？！', portraitEmotion: 'shocked' },
    { speaker: '小白', text: '警告：增援持续涌入，继续缠斗必遭合围。建议：立刻撤离。' },
    { speaker: '周全', text: '风紧，扯呼！' },
  ],
  escapeReturn: [
    {
      speaker: '周全',
      text: '手谕没有，肯、麦那俩御厨又早甩在后头了……等等，刚才那金吾卫说，还有人能直接进——坤宁宫的蒋妃娘娘。',
      portraitEmotion: 'frown',
    },
    { speaker: '小白', text: '确认。取得她的身份样貌，即可合规通过养心殿门禁。' },
    { speaker: '周全', text: '行，那咱们就去坤宁宫拜会这位娘娘！' },
  ],
  barrier: [
    { speaker: '周全', text: '哎哟——什么玩意儿，跟一头撞在钢化玻璃上似的？！', portraitEmotion: 'shocked' },
    { speaker: '周全', text: '硬的不行，来试试这个——「解」！', portraitEmotion: 'frown' },
    {
      speaker: '小白',
      text: '否定。这是梦域中的「心防」，仅靠「解」很难强行破开。',
      portraitEmotion: 'thinking',
    },
    { speaker: '周全', text: '那怎么办？总不能在这儿干瞪眼吧。' },
    {
      speaker: '小白',
      text: '唯有顺应梦主定下的规矩，心防才会自行撤去。建议：留意宫苑里不合常理的动静。',
    },
    { speaker: '周全', text: '成，那我就在这院里院外好好转一圈。', portraitEmotion: 'frown' },
  ],
  eavesdrop: [
    { speaker: '太监甲', text: '这位蒋妃娘娘整日深居简出，大门不出二门不迈的，咱哥俩这差事倒清闲。' },
    { speaker: '太监乙', text: '皇上心里可惦记着呢，隔三岔五就发道手谕来。只是写了啥，谁也不敢偷瞧。' },
    { speaker: '太监甲', text: '写废了的倒全扔东边墙外去了，如今都堆成小山啦。' },
    { speaker: '周全', text: '（隔三岔五发手谕，写废的还全丢东墙外？老郑在搞什么名堂，去瞧瞧。）', portraitEmotion: 'frown' },
  ],
  edictPile: [
    { speaker: '周全', text: '还真堆成山了！让我翻翻里头藏着什么机密……', portraitEmotion: 'happy' },
    { speaker: '旁白', text: '爱妃亲启……（一团浓墨）太酸，重写！' },
    {
      speaker: '旁白',
      text: '见字如晤，其实从高一分班那会儿……（涂黑）不对，朕怎么能写这个！',
    },
    {
      speaker: '周全',
      text: '这龙飞凤舞的……等等，哪门子密旨啊，全是一摞写一半的情书？！',
      portraitEmotion: 'shocked',
    },
    {
      speaker: '周全（回忆）',
      text: '老郑，盯什么呢，魂儿都飞了？',
      cg: KUNNING_ASSET_KEYS.cg.flashbackA,
    },
    {
      speaker: '郑卿（回忆）',
      text: '没、没什么！看红烧肉呢！',
      portraitEmotion: 'awkward',
      cg: KUNNING_ASSET_KEYS.cg.flashbackB,
    },
    {
      speaker: '周全',
      text: '（写了撕、撕了写，一封都没敢往外送。老郑啊老郑，堂堂皇帝连递张纸条的胆子都没有！）',
      portraitEmotion: 'awkward',
    },
  ],
  clueFound: [
    {
      speaker: '周全',
      text: '正面涂得跟墨团似的，背面倒干净——朱笔画着两方莲池夹着座桥，四角各圈着一个小圆，还带朱线箭头。',
      portraitEmotion: 'frown',
    },
    {
      speaker: '小白',
      text: '两方莲池夹着中轴御桥，与前庭布局一致。圈旁朱线箭头应是指示引水朝向——带回前庭对照便知。',
      portraitEmotion: 'thinking',
    },
    {
      speaker: '周全',
      text: '把开门法子偷偷画在写废的草稿背面，连个玉玺印都不盖……老郑这是怕人看懂，还是压根没敢让人看懂？',
      portraitEmotion: 'frown',
    },
  ],
  fountainIntro: [
    { speaker: '周全', text: '四头狮子喷得倒欢，水全滋岸砖外头去了！水槽干得直冒烟，莲池一滴也没接着。', portraitEmotion: 'frown' },
    { speaker: '周全', text: '拿刚才那张废纸一对照——四个朱圈，可不就是桥边这四尊石狮嘛。' },
    {
      speaker: '小白',
      text: '确认。以中轴御桥为界，东西四狮与图上四圈一一对应。逐尊对准引水入池，机括便会触发。',
      portraitEmotion: 'thinking',
    },
    { speaker: '周全', text: '老郑啊老郑，想请姑娘出来逛园子，偏要折腾这么大一圈机关。正经写封信会累着你吗？', portraitEmotion: 'happy' },
  ],
  fountainSolved: [
    { speaker: '周全', text: '成了！四股水全引进莲池了——咦？正殿内门那边怎么开了？', portraitEmotion: 'happy' },
    { speaker: '蒋妃', text: '陛下，您终于——……不对，你不是陛下。', portraitEmotion: 'shocked' },
    { speaker: '蒋妃', text: '你是何人？竟敢窥破这坤宁宫的机关？', portraitEmotion: 'frown' },
    {
      speaker: '周全',
      text: '（等等……这张脸，不是同年级重点班的蒋玉吗？！老郑你小子……）',
      portraitEmotion: 'shocked',
    },
    {
      speaker: '周全',
      text: '呃……蒋玉同学？不对，蒋妃娘娘！误会误会！我叫周全，是皇上的哥们儿，十万火急要见他，能带我去趟养心殿吗？',
      portraitEmotion: 'awkward',
    },
    {
      speaker: '蒋妃',
      text: '休得胡言！陛下身边何曾有过你这等来历不明之徒？连陛下亲设的引泉机关都被你窥破，分明是图谋不轨的刺客！',
      portraitEmotion: 'frown',
    },
    { speaker: '蒋妃', text: '来人！护驾！', portraitEmotion: 'shocked' },
  ],
  bossTalkA: [
    {
      speaker: '周全',
      text: '先别打！蒋玉，听我说一句！郑卿现在有危险——有人正拿他的梦吸意识能量，再拖下去他就醒不过来了！',
      portraitEmotion: 'frown',
    },
    {
      speaker: '蒋妃',
      text: '放肆！本宫的闺名也是你配直呼的？什么意识能量，尽是一派荒唐妖言！',
      portraitEmotion: 'frown',
    },
    { speaker: '蒋妃', text: '你们几个，速速将这贼子拿下，押去交由陛下发落！', portraitEmotion: 'frown' },
    { speaker: '周全', text: '（坏了，完全油盐不进啊……）', portraitEmotion: 'awkward' },
  ],
  bossTalkB: [
    { speaker: '周全', text: '你睁眼看看我这身校服！真要是皇宫，哪来穿成这样的？', portraitEmotion: 'frown' },
    {
      speaker: '蒋妃',
      text: '妖术幻化的诡谲衣裳罢了！休想动摇本宫分毫，本宫绝不容你近陛下半步！',
      portraitEmotion: 'awkward',
    },
    { speaker: '小白', text: '警告：立即停止无意义的说服尝试。' },
    {
      speaker: '小白',
      text: '不要把梦域幻影当作真实的人类。她没有现实中「蒋玉」的记忆与人格，只是梦主认知里被写进「爱慕」与「守护陛下」规则的投影。',
    },
    { speaker: '周全', text: '……说得对。她不是真的蒋玉。' },
    {
      speaker: '周全',
      text: '老郑，等把你拽出这个梦，回去可得请我喝足一个月快乐水……娘娘，得罪了！',
    },
  ],
  bossFinish: [
    {
      speaker: '周全（蒋妃形态）',
      text: '……这发钗沉得脖子发酸。不过老郑审美倒还行，袖口竟还绣着海棠。',
      portraitEmotion: 'awkward',
    },
    {
      speaker: '小白',
      text: '确认：核心身份节点拟态完成。此形态为稳态结构，进入养心殿前不会自动解除。',
    },
    { speaker: '周全（蒋妃形态）', text: '顶着这身行头虽然怪别扭的，也顾不得那么多了——走，去养心殿！' },
    { speaker: '小白', text: '此形态可通行养心殿偏门。收好言行举止，莫在门前露了破绽。', portraitEmotion: 'thinking' },
  ],
  gatePass: [
    { speaker: '金吾卫甲', text: '蒋妃娘娘万福！今儿您怎么亲自移驾过来了？' },
    { speaker: '周全（蒋妃形态）', text: '咳……本宫有要事求见陛下，把门打开。' },
    {
      speaker: '金吾卫甲',
      text: '遵命！娘娘里边请！开门——蒋妃娘娘到！',
    },
    { speaker: '金吾卫乙', text: '恭送娘娘！' },
    { speaker: '周全（蒋妃形态）', text: '（居然真蒙混过关了……步子得端稳，千万别走成顺拐。）' },
    {
      speaker: '小白',
      text: '提醒：偏门禁制已解除。养心殿深处尚属未知，保持身份行迹，谨慎前行。',
    },
    { speaker: '周全（蒋妃形态）', text: '（老郑，我来了。）' },
  ],
  gateEdictRejected: [
    { speaker: '金吾卫', text: '站住！手里晃什么呢？一张皱巴巴的废纸，也敢往养心殿递？' },
    { speaker: '周全', text: '军爷，这张好歹也是皇上的手谕草稿，您给通融通融？', portraitEmotion: 'awkward' },
    {
      speaker: '金吾卫',
      text: '通融个鬼！连个御玺印都没有，背面还画着鬼画符——这也配叫手谕？门岗只认盖御玺的正本，再不滚连你一块儿拿下！',
    },
    { speaker: '周全', text: '（行吧，糊弄不过去……门岗只认盖了御玺的正本。）', portraitEmotion: 'frown' },
  ],
};

const EXPECTED_CUES: Record<KunningScriptId, KunningCue[]> = {
  opening: ['open-eyes'],
  gateUnmasked: ['gate-cross-spear'],
  gateInterrogate: ['disguise-flicker', 'disguise-burst'],
  gateRetreat: ['guards-surge', 'retreat-swirl'],
  escapeReturn: ['breathe-shake'],
  barrier: ['barrier-bounce', 'dagger-strike'],
  eavesdrop: ['eavesdrop-silhouette'],
  edictPile: ['edict-closeup', 'edict-closeup', 'flashback-warm', 'flashback-shatter'],
  clueFound: ['clue-closeup', 'water-murmur', 'pool-reveal'],
  fountainIntro: ['pool-reveal', 'lion-turn'],
  fountainSolved: [
    'water-converge',
    'barrier-shatter',
    'door-open',
    'jiangfei-run',
    'jiangfei-freeze',
    'guards-rush',
  ],
  bossTalkA: [],
  bossTalkB: ['resolve-grip'],
  bossFinish: ['boss-transform'],
  gatePass: ['bow-yield', 'spears-down', 'gate-open-gold', 'fade-white'],
  gateEdictRejected: ['gate-cross-spear'],
};

const EXPECTED_COUNTS: Record<
  KunningScriptId,
  { lineCount: number; dialogueCount: number; narrationCount: number; systemNoteCount: number; cueCount: number }
> = {
  opening: { lineCount: 3, dialogueCount: 3, narrationCount: 0, systemNoteCount: 0, cueCount: 1 },
  gateUnmasked: { lineCount: 4, dialogueCount: 4, narrationCount: 0, systemNoteCount: 0, cueCount: 1 },
  gateInterrogate: { lineCount: 6, dialogueCount: 6, narrationCount: 0, systemNoteCount: 0, cueCount: 2 },
  gateRetreat: { lineCount: 3, dialogueCount: 3, narrationCount: 0, systemNoteCount: 0, cueCount: 2 },
  escapeReturn: { lineCount: 3, dialogueCount: 3, narrationCount: 0, systemNoteCount: 0, cueCount: 1 },
  barrier: { lineCount: 6, dialogueCount: 6, narrationCount: 0, systemNoteCount: 0, cueCount: 2 },
  eavesdrop: { lineCount: 4, dialogueCount: 4, narrationCount: 0, systemNoteCount: 0, cueCount: 1 },
  edictPile: { lineCount: 7, dialogueCount: 5, narrationCount: 2, systemNoteCount: 0, cueCount: 4 },
  clueFound: { lineCount: 3, dialogueCount: 3, narrationCount: 0, systemNoteCount: 0, cueCount: 3 },
  fountainIntro: { lineCount: 4, dialogueCount: 4, narrationCount: 0, systemNoteCount: 0, cueCount: 2 },
  fountainSolved: { lineCount: 7, dialogueCount: 7, narrationCount: 0, systemNoteCount: 0, cueCount: 6 },
  bossTalkA: { lineCount: 4, dialogueCount: 4, narrationCount: 0, systemNoteCount: 0, cueCount: 0 },
  bossTalkB: { lineCount: 6, dialogueCount: 6, narrationCount: 0, systemNoteCount: 0, cueCount: 1 },
  bossFinish: { lineCount: 4, dialogueCount: 4, narrationCount: 0, systemNoteCount: 0, cueCount: 1 },
  gatePass: { lineCount: 7, dialogueCount: 7, narrationCount: 0, systemNoteCount: 0, cueCount: 4 },
  gateEdictRejected: { lineCount: 4, dialogueCount: 4, narrationCount: 0, systemNoteCount: 0, cueCount: 1 },
};

function beatIndexOfCue(id: KunningScriptId, cue: KunningCue, nth = 0): number {
  const indices = KUNNING_SCRIPT[id].beats
    .map((beat, index) => (beat.cue === cue ? index : -1))
    .filter((index) => index >= 0);
  const found = indices[nth];
  expect(found, `${id} 缺少 cue ${cue}#${nth}`).toBeTypeOf('number');
  return found!;
}

function beatIndexOfLine(id: KunningScriptId, speaker: string, textSubstring: string): number {
  const index = KUNNING_SCRIPT[id].beats.findIndex(
    (beat) => beat.line?.speaker === speaker && beat.line.text.includes(textSubstring),
  );
  expect(index, `${id} 缺少 ${speaker}:${textSubstring}`).toBeGreaterThanOrEqual(0);
  return index;
}

describe('坤宁宫剧本：16 段全量逐字核对', () => {
  it('段 id 列表、对象与句数表一一对应（原 15 个 id 保留且顺序不变 + 第 16 个 gateEdictRejected）', () => {
    expect(KUNNING_SCRIPT_IDS).toEqual([
      'opening',
      'gateUnmasked',
      'gateInterrogate',
      'gateRetreat',
      'escapeReturn',
      'barrier',
      'eavesdrop',
      'edictPile',
      'clueFound',
      'fountainIntro',
      'fountainSolved',
      'bossTalkA',
      'bossTalkB',
      'bossFinish',
      'gatePass',
      'gateEdictRejected',
    ]);
    expect(Object.keys(KUNNING_SCRIPT).sort()).toEqual([...KUNNING_SCRIPT_IDS].sort());
    expect(Object.keys(KUNNING_SCRIPT_META).sort()).toEqual([...KUNNING_SCRIPT_IDS].sort());
  });

  for (const id of KUNNING_SCRIPT_IDS) {
    it(`${id}：全部台词逐字核对，句数与情绪差分/cg 正确`, () => {
      const segment = KUNNING_SCRIPT[id];
      expect(segment.id).toBe(id);
      expect(segment.lines).toEqual(EXPECTED_LINES[id]);
      expect(segment.lineCount).toBe(EXPECTED_LINES[id].length);
      expect(segment.cues).toEqual(EXPECTED_CUES[id]);
      for (const beat of segment.beats) {
        const hasLine = beat.line !== undefined;
        const hasCue = beat.cue !== undefined;
        expect(hasLine !== hasCue, `beat ${id}/${beat.id} 必须恰好带 line 或 cue 之一`).toBe(true);
        if (beat.cue !== undefined) {
          expect((KUNNING_ALL_CUES as readonly string[]).includes(beat.cue)).toBe(true);
        }
      }
      expect(segment.beats.filter((beat) => beat.line !== undefined).map((beat) => beat.line)).toEqual(
        segment.lines,
      );
      expect(segment.beats.filter((beat) => beat.cue !== undefined).map((beat) => beat.cue)).toEqual(
        segment.cues,
      );
      expect(KUNNING_SCRIPT_META[id]).toEqual({
        beatCount: segment.beats.length,
        ...EXPECTED_COUNTS[id],
      });
      expect(segment).toMatchObject(EXPECTED_COUNTS[id]);
      const expected = EXPECTED_COUNTS[id];
      expect(expected.dialogueCount + expected.narrationCount + expected.systemNoteCount).toBe(
        expected.lineCount,
      );
    });
  }

  it('严禁旧「爱心/六狮/水心/六道水弧/泉池」解谜表述；只保留梦域「心防」规则概念', () => {
    const banned = /爱心|画颗心|画颗爱心|拼成心|拼出颗心|拼出颗心|六道水弧|水弧|水心|六狮|六尊|六头狮子|泉池|池底浅痕|朱砂心/;
    for (const id of KUNNING_SCRIPT_IDS) {
      for (const line of KUNNING_SCRIPT[id].lines) {
        expect(banned.test(line.text), `${id}/${line.speaker} 残留旧解谜词：${line.text}`).toBe(false);
        expect(line.text).not.toContain('【画面');
        expect(line.text).not.toContain('【特效');
        expect(line.text).not.toContain('特效】');
      }
    }
    const narrationLines = KUNNING_SCRIPT_IDS.flatMap((id) =>
      KUNNING_SCRIPT[id].lines
        .filter((line) => line.speaker === '旁白')
        .map((line) => line.text),
    );
    expect(narrationLines).toEqual([
      '爱妃亲启……（一团浓墨）太酸，重写！',
      '见字如晤，其实从高一分班那会儿……（涂黑）不对，朕怎么能写这个！',
    ]);
  });

  it('红线：郑卿（回忆）只暗恋从未与蒋玉/蒋妃交流；3-C/4-A 不直报东南西北方位答案', () => {
    for (const line of KUNNING_SCRIPT.edictPile.lines) {
      if (line.speaker?.includes('郑卿')) {
        expect(line.text).not.toContain('蒋玉');
        expect(line.text).not.toContain('蒋妃');
        expect(line.text).not.toContain('姑娘名字');
      }
    }
    for (const id of ['clueFound', 'fountainIntro'] as const) {
      for (const line of KUNNING_SCRIPT[id].lines) {
        expect(line.text).not.toMatch(/朝[北东南西]|向[北东南西]|北朝南|上北下南/);
      }
    }
    expect(KUNNING_SCRIPT.clueFound.lines.some((line) => line.text.includes('把开门法子偷偷画在写废的草稿背面'))).toBe(true);
  });

  it('系统黄字已瘦身：剧本里不再有 systemNote 行，也不再出现「系统」说话人', () => {
    const systemLines = KUNNING_SCRIPT_IDS.flatMap((id) =>
      KUNNING_SCRIPT[id].lines.filter((line) => line.systemNote === true),
    );
    expect(systemLines).toEqual([]);
    for (const id of KUNNING_SCRIPT_IDS) {
      for (const line of KUNNING_SCRIPT[id].lines) {
        expect(line.speaker).not.toBe('系统');
        expect(line.systemNote).toBeUndefined();
      }
    }
  });

  it('关键立意与台词锚点：5-B「幻影不是真实的人」、手谕引泉、认出蒋玉等保留', () => {
    const mustContain: readonly [KunningScriptId, string, string][] = [
      ['opening', '周全', '坤宁宫……按那太监指的路，养心殿应该还在东北边。'],
      ['gateUnmasked', '金吾卫', '站住！什么人？穿得奇装异服，也敢往养心殿闯？'],
      ['gateInterrogate', '金吾卫', '手谕呢？拿出来验验！'],
      ['gateInterrogate', '金吾卫', '妖人假冒内侍！来人——抓刺客！'],
      ['gateRetreat', '周全', '风紧，扯呼！'],
      ['escapeReturn', '周全', '坤宁宫的蒋妃娘娘'],
      ['barrier', '周全', '来试试这个——「解」！'],
      ['barrier', '小白', '唯有顺应梦主定下的规矩，心防才会自行撤去。'],
      ['eavesdrop', '太监乙', '隔三岔五就发道手谕来。'],
      ['edictPile', '周全（回忆）', '老郑，盯什么呢，魂儿都飞了？'],
      ['edictPile', '郑卿（回忆）', '没、没什么！看红烧肉呢！'],
      ['edictPile', '周全', '一封都没敢往外送'],
      ['clueFound', '小白', '圈旁朱线箭头应是指示引水朝向'],
      ['fountainIntro', '周全', '想请姑娘出来逛园子，偏要折腾这么大一圈机关'],
      ['fountainSolved', '蒋妃', '陛下，您终于——……不对，你不是陛下。'],
      ['fountainSolved', '周全', '不是同年级重点班的蒋玉吗？！'],
      ['fountainSolved', '蒋妃', '引泉机关'],
      ['bossTalkA', '周全', '有人正拿他的梦吸意识能量'],
      ['bossTalkB', '小白', '不要把梦域幻影当作真实的人类。'],
      ['bossTalkB', '周全', '她不是真的蒋玉。'],
      ['bossFinish', '小白', '此形态为稳态结构，进入养心殿前不会自动解除。'],
      ['gatePass', '金吾卫甲', '开门——蒋妃娘娘到！'],
      ['gatePass', '周全（蒋妃形态）', '（老郑，我来了。）'],
      ['gateEdictRejected', '金吾卫', '御玺'],
    ];
    for (const [id, speaker, substring] of mustContain) {
      expect(
        KUNNING_SCRIPT[id].lines.some(
          (line) => line.speaker === speaker && line.text.includes(substring),
        ),
        `${id}/${speaker}/${substring}`,
      ).toBe(true);
    }
  });
});

describe('坤宁宫剧本：演出 cue 与拍序', () => {
  it('全部必需 cue 都在 KUNNING_CUES / KUNNING_ALL_CUES 中且脚本至少用了一次', () => {
    const required: readonly KunningCue[] = [
      'open-eyes',
      'gate-cross-spear',
      'disguise-flicker',
      'disguise-burst',
      'retreat-swirl',
      'breathe-shake',
      'barrier-bounce',
      'dagger-strike',
      'eavesdrop-silhouette',
      'edict-closeup',
      'flashback-warm',
      'flashback-shatter',
      'clue-closeup',
      'water-murmur',
      'pool-reveal',
      'lion-turn',
      'water-converge',
      'barrier-shatter',
      'door-open',
      'jiangfei-run',
      'jiangfei-freeze',
      'boss-transform',
      'bow-yield',
      'spears-down',
      'gate-open-gold',
      'fade-white',
    ];
    const values = Object.values(KUNNING_CUES) as string[];
    const used = new Set<string>(KUNNING_SCRIPT_IDS.flatMap((id) => KUNNING_SCRIPT[id].cues));
    for (const cue of required) {
      expect(values, `KUNNING_CUES 缺 ${cue}`).toContain(cue);
      expect(KUNNING_ALL_CUES, `KUNNING_ALL_CUES 缺 ${cue}`).toContain(cue);
      expect(used.has(cue), `没有任何段使用 cue ${cue}`).toBe(true);
    }
    expect(values).not.toContain('water-heart');
    expect(KUNNING_CUES.waterConverge).toBe('water-converge');
    expect(KUNNING_ALL_CUES.length).toBe(Object.keys(KUNNING_CUES).length);
    expect(new Set(values).size).toBe(values.length);
    for (const cue of values) expect(cue).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
    for (const cue of used) expect(values).toContain(cue);
  });

  it('段内 beat id 唯一且非空', () => {
    for (const id of KUNNING_SCRIPT_IDS) {
      const ids = KUNNING_SCRIPT[id].beats.map((beat) => beat.id);
      expect(ids.every((value) => value.length > 0)).toBe(true);
      expect(new Set(ids).size, `${id} beat id 重复`).toBe(ids.length);
    }
  });

  it('1-C：白光炸散（disguise-burst）在「忘、忘带了……」之后、「妖人假冒内侍！」之前', () => {
    const forgot = beatIndexOfLine('gateInterrogate', '周全（太监形态）', '忘、忘带了……');
    const burst = beatIndexOfCue('gateInterrogate', 'disguise-burst');
    const final = beatIndexOfLine('gateInterrogate', '金吾卫', '妖人假冒内侍！来人——抓刺客！');
    expect(forgot).toBe(5);
    expect(burst).toBeGreaterThan(forgot);
    expect(burst).toBeLessThan(final);
    expect(beatIndexOfCue('gateInterrogate', 'disguise-flicker')).toBe(0);
  });

  it('2-B：撞膜（barrier-bounce）在前，「解」刺膜（dagger-strike）在「那试试这个——「解」！」之后、小白否定之前', () => {
    expect(beatIndexOfCue('barrier', 'barrier-bounce')).toBe(0);
    const tryJie = beatIndexOfLine('barrier', '周全', '来试试这个——「解」！');
    const strike = beatIndexOfCue('barrier', 'dagger-strike');
    const deny = beatIndexOfLine(
      'barrier',
      '小白',
      '否定。这是梦域中的「心防」，仅靠「解」很难强行破开。',
    );
    expect(strike).toBeGreaterThan(tryJie);
    expect(strike).toBeLessThan(deny);
  });

  it('3-B：纸页特写 cue 在前，闪回暖转场/碎散包住两句全屏 CG 回忆，第 7 句回现实不带 cg', () => {
    const pageLines = EXPECTED_LINES.edictPile.filter((line) => line.speaker === '旁白');
    for (const narration of pageLines) {
      const lineIdx = beatIndexOfLine('edictPile', '旁白', narration.text);
      expect(beatIndexOfCue('edictPile', 'edict-closeup')).toBeLessThan(lineIdx);
    }
    const warm = beatIndexOfCue('edictPile', 'flashback-warm');
    const memoryLine = beatIndexOfLine('edictPile', '周全（回忆）', '老郑，盯什么呢，魂儿都飞了？');
    const zhengLine = beatIndexOfLine('edictPile', '郑卿（回忆）', '没、没什么！看红烧肉呢！');
    const shatter = beatIndexOfCue('edictPile', 'flashback-shatter');
    const awkward = beatIndexOfLine('edictPile', '周全', '一封都没敢往外送');
    expect(warm).toBeLessThan(memoryLine);
    expect(memoryLine).toBeLessThan(zhengLine);
    expect(zhengLine).toBeLessThan(shatter);
    expect(shatter).toBeLessThan(awkward);
    expect(KUNNING_SCRIPT.edictPile.lines[4]?.cg).toBe(KUNNING_ASSET_KEYS.cg.flashbackA);
    expect(KUNNING_SCRIPT.edictPile.lines[5]?.cg).toBe(KUNNING_ASSET_KEYS.cg.flashbackB);
    expect(KUNNING_SCRIPT.edictPile.lines[6]?.cg).toBeUndefined();
  });

  it('3-C：手谕特写 clue-closeup 在第 1 拍，最后一句之后才起泉声与 pool-reveal', () => {
    const beats = KUNNING_SCRIPT.clueFound.beats;
    expect(beats[0]).toEqual({ id: 'clueFound-cue-closeup', cue: 'clue-closeup' });
    const reveal = beatIndexOfCue('clueFound', 'pool-reveal');
    const water = beatIndexOfCue('clueFound', 'water-murmur');
    const lastTalk = beatIndexOfLine('clueFound', '周全', '把开门法子偷偷画在写废的草稿背面');
    expect(lastTalk).toBeLessThan(water);
    expect(water).toBeLessThan(reveal);
  });

  it('4-B：泉脉贯通(water-converge)/心防碎/开门 → 周全第一句 → 蒋妃小跑/停住 → 蒋妃台词 → 随从冲上', () => {
    const converge = beatIndexOfCue('fountainSolved', 'water-converge');
    const shatter = beatIndexOfCue('fountainSolved', 'barrier-shatter');
    const door = beatIndexOfCue('fountainSolved', 'door-open');
    const cheer = beatIndexOfLine('fountainSolved', '周全', '四股水全引进莲池了');
    const run = beatIndexOfCue('fountainSolved', 'jiangfei-run');
    const freeze = beatIndexOfCue('fountainSolved', 'jiangfei-freeze');
    const firstLine = beatIndexOfLine(
      'fountainSolved',
      '蒋妃',
      '陛下，您终于——……不对，你不是陛下。',
    );
    const guards = beatIndexOfLine('fountainSolved', '蒋妃', '来人！护驾！');
    const rush = beatIndexOfCue('fountainSolved', 'guards-rush');
    expect(converge).toBe(0);
    expect(converge).toBeLessThan(shatter);
    expect(shatter).toBeLessThan(door);
    expect(door).toBeLessThan(cheer);
    expect(cheer).toBeLessThan(run);
    expect(run).toBeLessThan(freeze);
    expect(freeze).toBeLessThan(firstLine);
    expect(guards).toBeLessThan(rush);
    expect(KUNNING_SCRIPT.fountainSolved.lines.filter((line) => line.speaker === '蒋妃')).toHaveLength(4);
  });

  it('5-B：小白第二句之后、周全「……是啊」之前的沉眼握紧「解」cue', () => {
    const secondXiaobai = beatIndexOfLine(
      'bossTalkB',
      '小白',
      '不要把梦域幻影当作真实的人类。她没有现实中「蒋玉」的记忆与人格，只是梦主认知里被写进「爱慕」与「守护陛下」规则的投影。',
    );
    const grip = beatIndexOfCue('bossTalkB', 'resolve-grip');
    const resolve = beatIndexOfLine('bossTalkB', '周全', '……说得对。她不是真的蒋玉。');
    expect(grip).toBeGreaterThan(secondXiaobai);
    expect(grip).toBeLessThan(resolve);
  });

  it('5-C：变身分镜 cue 在段首，之后才是「蒋妃形态」开口', () => {
    expect(KUNNING_SCRIPT.bossFinish.beats[0]).toEqual({
      id: 'bossFinish-cue-transform',
      cue: 'boss-transform',
    });
    expect(KUNNING_SCRIPT.bossFinish.lines.filter((line) => line.speaker === '周全（蒋妃形态）')).toHaveLength(2);
  });

  it('6-A：让路/收枪 → 甲开口 → 「是！娘娘请！」→ 开门金光 → 乙开口 → 内心/小白 → 跨门槛白闪收尾', () => {
    const bow = beatIndexOfCue('gatePass', 'bow-yield');
    const spears = beatIndexOfCue('gatePass', 'spears-down');
    const a1 = beatIndexOfLine('gatePass', '金吾卫甲', '蒋妃娘娘万福！今儿您怎么亲自移驾过来了？');
    const a2 = beatIndexOfLine('gatePass', '金吾卫甲', '遵命！娘娘里边请！开门——蒋妃娘娘到！');
    const gold = beatIndexOfCue('gatePass', 'gate-open-gold');
    const b1 = beatIndexOfLine('gatePass', '金吾卫乙', '恭送娘娘！');
    const lastInner = beatIndexOfLine('gatePass', '周全（蒋妃形态）', '（老郑，我来了。）');
    const fade = beatIndexOfCue('gatePass', 'fade-white');
    expect(bow).toBeLessThan(spears);
    expect(spears).toBeLessThan(a1);
    expect(a1).toBeLessThan(a2);
    expect(a2).toBeLessThan(gold);
    expect(gold).toBeLessThan(b1);
    expect(b1).toBeLessThan(lastInner);
    expect(lastInner).toBeLessThan(fade);
  });
});

describe('坤宁宫剧本：说话人立绘与情绪差分', () => {
  const VALID_EMOTIONS: readonly PortraitEmotion[] = [
    'neutral',
    'frown',
    'shocked',
    'happy',
    'awkward',
    'thinking',
    'sleeping',
  ];
  const speakers = new Set(
    KUNNING_SCRIPT_IDS.flatMap((id) =>
      KUNNING_SCRIPT[id].lines.map((line) => line.speaker ?? ''),
    ),
  );

  it('每个说话人都在 portraits 表里有表态（小白走 role 推断；旁白不挂脸）', () => {
    expect(speakers.size).toBeGreaterThanOrEqual(12);
    for (const name of speakers) {
      if (name === '旁白') {
        expect(portraitForSpeaker(name)).toBeUndefined();
        continue;
      }
      if (name === '系统') {
        expect(portraitForSpeaker(name)).toBeNull();
        expect(Object.prototype.hasOwnProperty.call(SPEAKER_PORTRAITS, name)).toBe(true);
        continue;
      }
      const registered =
        isXiaobaiSpeaker(name) || Object.prototype.hasOwnProperty.call(SPEAKER_PORTRAITS, name);
      expect(registered, `说话人 ${name} 未在 portraits 表登记`).toBe(true);
      const entry = portraitForSpeaker(name);
      if (name === '郑卿（回忆）') {
        expect(entry).toBeNull();
        continue;
      }
      expect(entry, `说话人 ${name} 应该有一张立绘`).not.toBeNull();
      expect(entry).not.toBeUndefined();
    }
    expect([...speakers].sort()).toEqual(
      [
        '周全',
        '周全（太监形态）',
        '周全（蒋妃形态）',
        '周全（回忆）',
        '小白',
        '太监乙',
        '太监甲',
        '旁白',
        '蒋妃',
        '金吾卫',
        '金吾卫乙',
        '金吾卫甲',
        '郑卿（回忆）',
      ].sort(),
    );
  });

  it('所有 portraitEmotion 取值合法，且换到对应差分（周全/郑卿/小白）', () => {
    let count = 0;
    for (const id of KUNNING_SCRIPT_IDS) {
      for (const line of KUNNING_SCRIPT[id].lines) {
        const emo = line.portraitEmotion;
        if (emo === undefined) continue;
        count += 1;
        expect(VALID_EMOTIONS, `${id}/${line.speaker}`).toContain(emo);
        const entry = portraitForSpeaker(line.speaker, line.role, emo);
        if (line.speaker === '郑卿（回忆）') {
          expect(entry).toBeNull();
          continue;
        }
        expect(entry, `${id}/${line.speaker}/${emo}`).not.toBeNull();
        expect(entry?.key).toBeTruthy();
      }
    }
    expect(count).toBeGreaterThanOrEqual(18);
    const zhouEmotions = new Set(
      KUNNING_SCRIPT_IDS.flatMap((id) =>
        KUNNING_SCRIPT[id].lines
          .filter((line) => line.speaker === '周全' && line.portraitEmotion !== undefined)
          .map((line) => line.portraitEmotion!),
      ),
    );
    expect(zhouEmotions).toEqual(new Set(['frown', 'shocked', 'happy', 'awkward']));
    expect(portraitForSpeaker('小白', undefined, 'thinking')?.key).toBe(
      'img.char.portrait.xiaobai_thinking',
    );
    expect(portraitForSpeaker('郑卿（回忆）', undefined, 'awkward')).toBeNull();
    expect(portraitForSpeaker('蒋妃')?.key).toBe('img.char.portrait.jiangfei');
    expect(portraitForSpeaker('周全（蒋妃形态）')?.key).toBe('img.char.portrait.jiangfei');
    expect(portraitForSpeaker('周全（蒋妃形态）', undefined, 'awkward')?.key).toBe(
      'img.char.portrait.jiangfei',
    );
    expect(portraitForSpeaker('周全（太监形态）', undefined, 'awkward')?.key).toBe(
      'img.char.portrait.eunuch',
    );
  });
});

describe('坤宁宫文案表：目标 / 动作 / 通知', () => {
  it('目标行覆盖 8 阶段并与 kunningObjectiveFor 同源（四狮莲池口径）', () => {
    expect(Object.keys(KUNNING_OBJECTIVES).sort()).toEqual(
      ['findClue', 'edict', 'fountain', 'barrier', 'boss', 'form', 'gate', 'done'].sort(),
    );
    for (const stage of Object.keys(KUNNING_OBJECTIVES) as (keyof typeof KUNNING_OBJECTIVES)[]) {
      expect(kunningObjectiveFor(stage)).toBe(KUNNING_OBJECTIVES[stage]);
      expect(KUNNING_OBJECTIVES[stage].length).toBeGreaterThan(0);
    }
    expect(KUNNING_OBJECTIVES.gate).toBe('以蒋妃的模样去养心殿偏门');
    expect(KUNNING_OBJECTIVES.edict).toBe('去东边墙外翻翻那些废纸');
    expect(KUNNING_OBJECTIVES.fountain).toBe('回前庭莲池，瞧瞧那四尊石狮');
    expect(KUNNING_OBJECTIVES.fountain).not.toContain('爱心');
  });

  it('动作名含方案要求的五项（不再有「倾听墙内」），kunningActionLabel 与表一致', () => {
    expect(KUNNING_ACTIONS).toMatchObject({
      rotateLion: '转动石狮',
      readEdict: '翻看废谕',
      viewEdict: '查看手谕',
      viewExit: '查看去向',
      returnCining: '返回慈宁宫',
    });
    expect(KUNNING_ACTIONS).not.toHaveProperty('listenWall');
    for (const [id, label] of Object.entries(KUNNING_ACTIONS)) {
      expect(kunningActionLabel(id as keyof typeof KUNNING_ACTIONS)).toBe(label);
      expect(label.length).toBeGreaterThan(0);
    }
  });

  it('短通知覆盖线索前置/对齐/锁定/心防/门禁等，全部非空且四狮口径', () => {
    expect(KUNNING_NOTICES.lionNoClue).toContain('奉谕引泉');
    expect(KUNNING_NOTICES.lionLocked).toContain('定住');
    expect(KUNNING_NOTICES.lionsSolved).toContain('莲池');
    expect(KUNNING_NOTICES.lionsSolved).toContain('水脉贯通');
    expect(KUNNING_NOTICES.lionsSolved).not.toContain('爱心');
    expect(KUNNING_NOTICES.barrierShort).toContain('心防');
    expect(KUNNING_NOTICES.gatePassed).toBe('养心殿偏门已通过。');
    expect(KUNNING_NOTICES.completedStillExplore).toContain('自由探索');
    expect(Object.keys(KUNNING_NOTICES).length).toBeGreaterThanOrEqual(15);
    for (const value of Object.values(KUNNING_NOTICES)) {
      expect(typeof value).toBe('string');
      expect(value.length).toBeGreaterThan(0);
    }
  });

  it('5 份可选废稿彩蛋每组 2 句：郑卿只暗恋零交流、不提前泄底蒋姓、不直报石狮方向答案', () => {
    expect(KUNNING_DRAFT_DIALOGUES.length).toBe(5);
    for (const group of KUNNING_DRAFT_DIALOGUES) {
      expect(group.length).toBe(2);
      expect(group[0]!.speaker).toBe('旁白');
      expect(group[1]!.speaker).toBe('周全');
      for (const line of group) {
        expect(line.text).not.toContain('蒋');
        expect(line.text).not.toMatch(/回信|退回|回话|转交|捎给她/);
        expect(line.text).not.toMatch(/朝北|朝东|朝南|朝西|顺转|逆时针|顺时针/);
      }
    }
  });
});
