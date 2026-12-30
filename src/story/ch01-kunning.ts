import { KUNNING_ASSET_KEYS } from '../assets/keys';
import type { DialogueLine, PortraitEmotion } from './dialogue';

/**
 * 第一章第四节《坤宁宫》六幕剧本 + 演出节拍（CONTRACT §4、`PLAN-KUNNING-PALACE.md` §4 骨架）。
 *
 * 唯一真值：本文件的 `KUNNING_SCRIPT`（16 个触发段：`opening` → `gatePass`，外加 `gateEdictRejected`）。
 * - 每个触发段是 `{ id, beats, lines, cues, lineCount, ... }`：
 *   - `beats` 按播放顺序排列，元素要么带 `line`（一句台词/内心/系统提示/特写字幕），
 *     要么带 `cue`（一段纯画面演出）；`cue` 在所在拍**开始时**触发，若同一拍也有台词则先演 cue 再显示该句。
 *   - 画面/特效描述已全部转成 `KUNNING_CUES` 里的 cue 字符串，不写进旁白长句。
 *     （3-B 两张废稿引文按计划保留为两条短字幕 `narration`。）
 * - 3-B 闪回两句由全屏 CG（`line.cg` = `flashbackA` / `flashbackB`）承载，不叠半身立绘；
 *   回到现实那一行不带 `cg`，场景行同步自动收 CG、恢复立绘。
 * - `【系统提示】` → `systemNote: true` + `speaker: '系统'`（表现层走黄色系统行、不挂立绘）。
 * - 情绪括号 → `portraitEmotion`（周全 frown/shocked/happy/awkward；小白 thinking）；
 *   `周全（回忆）` / `周全（蒋妃形态）` 等显示名沿用既有登记表。
 * - 纯数据 + 纯函数，不依赖 Phaser；场景按 `beats` 顺序消费 `cue` / `line` 即可。
 */

/** 场景按字符串消费的演出 cue（每个值都是稳定的 kebab-case token）。 */
export const KUNNING_CUES = {
  /** 1-A 朱门推开，镜头拉远展开南横街与远处坤宁宫匾额。 */
  openEyes: 'open-eyes',
  /** 1-B 两支长枪在门前交叉拦下，枪尖寒光 + 顿地声。 */
  gateCrossSpear: 'gate-cross-spear',
  /** 1-C 白光善变收束成太监替身，对话期间身上微光闪烁。 */
  disguiseFlicker: 'disguise-flicker',
  /** 1-C 白光爆散 + 变身解除音效，露出蓝白校服，金吾卫举枪。 */
  disguiseBurst: 'disguise-burst',
  /** 1-D 偏门后多名金吾卫剪影涌入，甲叶声渐密，场上增至 4 人。 */
  guardsSurge: 'guards-surge',
  /** 1-D 白闪 + 镜头旋转转场，落回南横街西侧安全角落。 */
  retreatSwirl: 'retreat-swirl',
  /** 2-A 周全扶膝喘气（屏幕轻震 + 喘息短音效），巡逻灯笼光扫过墙角。 */
  breatheShake: 'breathe-shake',
  /** 2-B 跨步上前被空气墙弹退，半透明冷金光膜荡开波纹。 */
  barrierBounce: 'barrier-bounce',
  /** 2-B 白光匕首「解」刺膜，火星四溅、被弹回，光膜只荡起细碎火星。 */
  daggerStrike: 'dagger-strike',
  /** 3-A 贴墙潜行至绿篱拐角，墙内两名太监真实人形剪影与一个窃语气泡。 */
  eavesdropSilhouette: 'eavesdrop-silhouette',
  /** 3-B 墙根废谕堆特写：明黄卷轴、朱漆废匣、墨团与涂黑纸页。 */
  edictCloseup: 'edict-closeup',
  /** 3-B 闪回开启：极轻暖色屏幕边光一闪即散（不盖全屏 CG、不拼相框）。 */
  flashbackWarm: 'flashback-warm',
  /** 3-B 闪回收尾：柔和暖金边光散去，随后 CG 由下一行无 cg 字段自动收起。 */
  flashbackShatter: 'flashback-shatter',
  /** 3-C 从纸堆抽出一张皱纸展开特写：正面墨团涂黑 + 背面朱笔方池四圈图样。 */
  clueCloseup: 'clue-closeup',
  /** 3-C 远处前庭泉水叮咚声。 */
  waterMurmur: 'water-murmur',
  /** 3-C 镜头轻推向坤宁宫前庭方向，目标标记更新。 */
  poolReveal: 'pool-reveal',
  /** 4-A 回到前庭：莲池与石渠显出，桥畔四尊石狮亮起可转动提示。 */
  lionTurn: 'lion-turn',
  /** 4-B 石狮落位，四条石渠同时通水汇入莲池，泉脉贯通。 */
  waterConverge: 'water-converge',
  /** 4-B 青砖低震 + 心防碎裂清响，光膜化作金粉消散。 */
  barrierShatter: 'barrier-shatter',
  /** 4-B 朱红内门缓缓向内敞开，暖光铺过门槛。 */
  doorOpen: 'door-open',
  /** 4-B 绣鞋先跨出门槛，蒋妃扶裙小跑向莲池（带惊喜红晕）。 */
  jiangfeiRun: 'jiangfei-run',
  /** 4-B 蒋妃看清蓝白校服，笑容僵住、后退半步、眼中光彩暗下，音乐骤停。 */
  jiangfeiFreeze: 'jiangfei-freeze',
  /** 4-B 两名太监和一名金吾卫从殿门两侧与门后冲上，护住蒋妃布阵开战。 */
  guardsRush: 'guards-rush',
  /** 5-B 周全沉默半秒，眼神沉下来，缓缓握紧手中白光「解」。 */
  resolveGrip: 'resolve-grip',
  /** 5-C 蒋妃踉跄；周全瞬身背刺爆闪；随从化光屑；暖白光团裹住周全渐变为贵妃宫装。 */
  bossTransform: 'boss-transform',
  /** 6-A 巡逻金吾卫与太监停步、收枪、垂首躬身让路；门前两名金吾卫收枪行礼。 */
  bowYield: 'bow-yield',
  /** 6-A 哨兵收枪（与让路分开一拍）。 */
  spearsDown: 'spears-down',
  /** 6-A 两扇偏门被左右推开，金色光带铺展到脚边，镜头随裙摆推近门内。 */
  gateOpenGold: 'gate-open-gold',
  /** 6-A 周全跨过门槛，门内白光渐亮转场。 */
  fadeWhite: 'fade-white',
} as const;

export type KunningCue = (typeof KUNNING_CUES)[keyof typeof KUNNING_CUES];

/** 一拍的台词构造：说话人 + 可选表情差分。 */
function zhou(text: string, emo?: PortraitEmotion): DialogueLine {
  return emo === undefined
    ? { speaker: '周全', text }
    : { speaker: '周全', text, portraitEmotion: emo };
}

function xiaobai(text: string, emo?: PortraitEmotion): DialogueLine {
  return emo === undefined
    ? { speaker: '小白', text }
    : { speaker: '小白', text, portraitEmotion: emo };
}

function jiangfei(text: string, emo?: PortraitEmotion): DialogueLine {
  return emo === undefined
    ? { speaker: '蒋妃', text }
    : { speaker: '蒋妃', text, portraitEmotion: emo };
}

function jiangfeiForm(text: string, emo?: PortraitEmotion): DialogueLine {
  return emo === undefined
    ? { speaker: '周全（蒋妃形态）', text }
    : { speaker: '周全（蒋妃形态）', text, portraitEmotion: emo };
}

function zhouEunuch(text: string, emo?: PortraitEmotion): DialogueLine {
  return emo === undefined
    ? { speaker: '周全（太监形态）', text }
    : { speaker: '周全（太监形态）', text, portraitEmotion: emo };
}

function jinwu(text: string): DialogueLine {
  return { speaker: '金吾卫', text };
}

function jinwuA(text: string): DialogueLine {
  return { speaker: '金吾卫甲', text };
}

function jinwuB(text: string): DialogueLine {
  return { speaker: '金吾卫乙', text };
}

function eunuchA(text: string): DialogueLine {
  return { speaker: '太监甲', text };
}

function eunuchB(text: string): DialogueLine {
  return { speaker: '太监乙', text };
}

/** 3-B 闪回里的周全（全屏 CG 承载，半身立绘由 cg cue 自动收起）。 */
function zhouMemory(text: string): DialogueLine {
  return { speaker: '周全（回忆）', text };
}

/** 3-B 闪回里的郑卿（全屏 CG 承载，台词带尴尬差分标记但不开半身立绘）。 */
function zhengMemory(text: string, emo?: PortraitEmotion): DialogueLine {
  return emo === undefined
    ? { speaker: '郑卿（回忆）', text }
    : { speaker: '郑卿（回忆）', text, portraitEmotion: emo };
}

/** 黄色系统提示行：不显示说话人、不挂立绘。 */
function systemNote(text: string): DialogueLine {
  return { speaker: '系统', text, systemNote: true };
}

/** 特写字幕/旁白行（不挂立绘）。 */
function narration(text: string): DialogueLine {
  return { speaker: '旁白', text };
}

/** 一拍：一句台词，或一段纯画面 cue（cue 在拍开始时触发）。 */
export interface KunningBeat {
  readonly id: string;
  readonly line?: DialogueLine;
  readonly cue?: KunningCue;
}

export interface KunningScriptMeta {
  readonly beatCount: number;
  /** 全部 `DialogueLine`（对白 + 内心 + 旁白/特写字幕 + 系统提示）。 */
  readonly lineCount: number;
  /** 角色对白/内心句数（不含旁白与系统提示）。 */
  readonly dialogueCount: number;
  readonly narrationCount: number;
  readonly systemNoteCount: number;
  readonly cueCount: number;
}

export interface KunningScriptSegment extends KunningScriptMeta {
  readonly id: KunningScriptId;
  readonly beats: readonly KunningBeat[];
  /** 仅台词行（按 beats 顺序过滤），方便逐句测试/台词回放。 */
  readonly lines: readonly DialogueLine[];
  /** 仅 cue（按 beats 顺序过滤，可能重复出现同一 token）。 */
  readonly cues: readonly KunningCue[];
}

export const KUNNING_SCRIPT_IDS = [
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
] as const;

export type KunningScriptId = (typeof KUNNING_SCRIPT_IDS)[number];

function cueBeat(id: string, cue: KunningCue): KunningBeat {
  return { id, cue };
}

function say(id: string, line: DialogueLine): KunningBeat {
  return { id, line };
}

function buildSegment(id: KunningScriptId, beats: readonly KunningBeat[]): KunningScriptSegment {
  const lines = beats.flatMap((beat) => (beat.line === undefined ? [] : [beat.line]));
  const cues = beats.flatMap((beat) => (beat.cue === undefined ? [] : [beat.cue]));
  const systemNoteCount = lines.filter((line) => line.systemNote === true).length;
  const narrationCount = lines.filter(
    (line) => line.speaker === '旁白' && line.systemNote !== true,
  ).length;
  return {
    id,
    beats,
    lines,
    cues,
    beatCount: beats.length,
    lineCount: lines.length,
    dialogueCount: lines.length - systemNoteCount - narrationCount,
    narrationCount,
    systemNoteCount,
    cueCount: cues.length,
  };
}

/**
 * 六幕核心 15 段 + 门岗废谕被拒小段共 16 段的完整剧本节拍。
 *
 * 句数口径（`lineCount` 含系统提示与特写字幕；`dialogueCount` 只算角色对白/内心）：
 * - 1-A `opening` 4 行（3 对白 + 1 系统提示）
 * - 1-B `gateUnmasked` 2 行（2 对白）
 * - 1-C `gateInterrogate` 6 行（6 对白；`disguise-burst` 在「忘、忘带了……」之后、「妖人假冒内侍！」之前）
 * - 1-D `gateRetreat` 3 行（3 对白；画面描述是 `guards-surge` + `retreat-swirl` 两个 cue，不写成旁白）
 * - 2-A `escapeReturn` 3 行（3 对白）
 * - 2-B `barrier` 6 行（6 对白）
 * - 3-A `eavesdrop` 5 行（4 对白/内心 + 1 系统提示）
 * - 3-B `edictPile` 7 行（5 对白/内心 + 2 条废稿特写字幕；回忆两句带全屏 CG）
 * - 3-C `clueFound` 4 行（3 对白 + 1 系统提示；朱笔引泉图样只讲读图规则不报方位答案）
 * - 4-A `fountainIntro` 4 行（4 对白）
 * - 4-B `fountainSolved` 7 行（7 对白：周全 happy + 蒋妃 4 句 + 周全 shocked/awkward）
 * - 5-A `bossTalkA` 4 行（4 对白）
 * - 5-B `bossTalkB` 6 行（6 对白；中间 `resolve-grip` cue）
 * - 5-C `bossFinish` 4 行（3 对白 + 1 系统提示）
 * - 6-A `gatePass` 8 行（7 对白/内心 + 1 系统提示）
 * - 补充 `gateEdictRejected` 4 行（4 对白：拿无玺废谕去养心殿门岗被怼，不写 `gateInterrogated`）
 */
export const KUNNING_SCRIPT: Readonly<Record<KunningScriptId, KunningScriptSegment>> = {
  // ---------------------------------------------------------------- 第 1 幕
  opening: buildSegment('opening', [
    cueBeat('opening-cue-open', KUNNING_CUES.openEyes),
    say('opening-1', zhou('坤宁宫……养心殿还得往东绕。', 'frown')),
    say('opening-2', xiaobai('提醒：附近有巡逻幻影，你这身校服太扎眼。', 'thinking')),
    say('opening-3', zhou('先找个落单太监借身行头，再去瞧瞧老郑。')),
    say(
      'opening-4',
      systemNote('提示：太监行头只能维持 10 秒。去东北偏门外巷背刺落单太监借衣，趁伪装未散去偏门。'),
    ),
  ]),

  gateUnmasked: buildSegment('gateUnmasked', [
    cueBeat('gateUnmasked-cue-spear', KUNNING_CUES.gateCrossSpear),
    say('gateUnmasked-1', jinwu('站住！什么人？穿成这样也敢往养心殿闯？')),
    say('gateUnmasked-2', zhou('（好凶……得先换身太监衣裳才过得去。）', 'awkward')),
  ]),

  gateInterrogate: buildSegment('gateInterrogate', [
    cueBeat('gateInterrogate-cue-flicker', KUNNING_CUES.disguiseFlicker),
    say('gateInterrogate-1', jinwu('哪个宫的小太监？鬼鬼祟祟的。')),
    say('gateInterrogate-2', zhouEunuch('回军爷，小的有急事禀报皇上……')),
    say(
      'gateInterrogate-3',
      jinwu('养心殿的门只放肯、麦二位御厨和坤宁宫蒋妃娘娘。旁人？一律凭皇上手谕放行！'),
    ),
    say('gateInterrogate-4', jinwu('手谕呢？拿出来验验！')),
    say('gateInterrogate-5', zhouEunuch('这个……忘、忘带了……', 'awkward')),
    cueBeat('gateInterrogate-cue-burst', KUNNING_CUES.disguiseBurst),
    say('gateInterrogate-6', jinwu('妖人假冒内侍！来人——抓刺客！')),
  ]),

  gateRetreat: buildSegment('gateRetreat', [
    cueBeat('gateRetreat-cue-surge', KUNNING_CUES.guardsSurge),
    say('gateRetreat-1', zhou('不是吧，怎么越打越多？！', 'shocked')),
    say('gateRetreat-2', xiaobai('警告：增援持续涌入，继续缠斗必被合围。建议：立刻撤离。')),
    say('gateRetreat-3', zhou('风紧，扯呼！')),
    cueBeat('gateRetreat-cue-swirl', KUNNING_CUES.retreatSwirl),
  ]),

  // ---------------------------------------------------------------- 第 2 幕
  escapeReturn: buildSegment('escapeReturn', [
    cueBeat('escapeReturn-cue-breathe', KUNNING_CUES.breatheShake),
    say(
      'escapeReturn-1',
      zhou(
        '手谕没有，御厨也进不去……等等，刚才那金吾卫说，还有一个人能进——坤宁宫的蒋妃娘娘。',
        'frown',
      ),
    ),
    say('escapeReturn-2', xiaobai('确认。取得她的样貌，就能合法通过养心殿门禁。')),
    say('escapeReturn-3', zhou('那就去坤宁宫找人！')),
  ]),

  barrier: buildSegment('barrier', [
    cueBeat('barrier-cue-bounce', KUNNING_CUES.barrierBounce),
    say(
      'barrier-1',
      zhou('哎哟——什么鬼东西，跟撞了钢化玻璃似的？！', 'shocked'),
    ),
    say('barrier-2', zhou('那试试这个——「解」！', 'frown')),
    cueBeat('barrier-cue-dagger', KUNNING_CUES.daggerStrike),
    say(
      'barrier-3',
      xiaobai('否定。这是梦域中的「心防」，很难靠「解」的力量强行突破。', 'thinking'),
    ),
    say('barrier-4', zhou('那怎么才能过去？')),
    say(
      'barrier-5',
      xiaobai('顺应梦主给这道门定下的规则，它才会自己打开。建议：在附近寻找线索。'),
    ),
    say('barrier-6', zhou('行，墙外转转。', 'frown')),
  ]),

  // ---------------------------------------------------------------- 第 3 幕
  eavesdrop: buildSegment('eavesdrop', [
    cueBeat('eavesdrop-cue-silhouette', KUNNING_CUES.eavesdropSilhouette),
    say('eavesdrop-1', eunuchA('那位蒋妃娘娘整日深居简出，连宫门都不出，咱这差事倒清闲。')),
    say(
      'eavesdrop-2',
      eunuchB('皇上可惦记着，隔几天就发道手谕来。写了啥，谁也不敢瞧。'),
    ),
    say('eavesdrop-3', eunuchA('写废了的就扔到东边墙外，都堆成小山了。')),
    say('eavesdrop-4', zhou('（隔几天一道手谕……写废的还扔在东墙外？）', 'frown')),
    say('eavesdrop-5', systemNote('前往东宫墙外巷的废谕堆查看。')),
  ]),

  edictPile: buildSegment('edictPile', [
    cueBeat('edictPile-cue-pile', KUNNING_CUES.edictCloseup),
    say('edictPile-1', zhou('真堆成山了！让我找找有没有有用的……', 'happy')),
    cueBeat('edictPile-cue-pages', KUNNING_CUES.edictCloseup),
    say('edictPile-2', narration('爱妃亲启……（一团浓墨）太酸，重写！')),
    say(
      'edictPile-3',
      narration('见字如晤，其实从高一分班那会儿……（涂黑）不对，朕怎么能写这个！'),
    ),
    say(
      'edictPile-4',
      zhou('这鬼画符……等等，这哪是什么密旨，全是写一半的情书啊？！', 'shocked'),
    ),
    cueBeat('edictPile-cue-flashback', KUNNING_CUES.flashbackWarm),
    say('edictPile-5', {
      ...zhouMemory('老郑，看什么呢，魂儿都没了？'),
      cg: KUNNING_ASSET_KEYS.cg.flashbackA,
    }),
    say('edictPile-6', {
      ...zhengMemory('没、没什么！看红烧肉呢！', 'awkward'),
      cg: KUNNING_ASSET_KEYS.cg.flashbackB,
    }),
    cueBeat('edictPile-cue-shatter', KUNNING_CUES.flashbackShatter),
    say(
      'edictPile-7',
      zhou(
        '（情书写了撕、撕了写，连一封都不敢往外送。老郑啊老郑，你这皇帝当得连递张纸条的胆子都没有！）',
        'awkward',
      ),
    ),
  ]),

  clueFound: buildSegment('clueFound', [
    cueBeat('clueFound-cue-closeup', KUNNING_CUES.clueCloseup),
    say(
      'clueFound-1',
      zhou('正面是涂成一团的情书，背面倒干净——朱笔画着两方莲池，中间隔着座桥，四边各一个小圈，圈旁各一道朱线箭头。', 'frown'),
    ),
    say(
      'clueFound-2',
      xiaobai(
        '两方竖池夹着中轴御桥，四个小圈就是池畔四尊石狮。圈旁朱线箭头指向哪边，狮口就往哪边喷水——把水引进莲池，内门自然就开了。',
        'thinking',
      ),
    ),
    say(
      'clueFound-3',
      zhou(
        '老郑把开门法子画在写废的草稿背面，连个玉玺大印都没有——怪不得那帮太监天天被废纸糊弄！门岗根本不认这玩意儿，可前庭那几头狮子认！',
        'happy',
      ),
    ),
    cueBeat('clueFound-cue-water', KUNNING_CUES.waterMurmur),
    cueBeat('clueFound-cue-pool', KUNNING_CUES.poolReveal),
    say('clueFound-4', systemNote('回到坤宁宫前庭莲池，按手谕上的朱线箭头转动四尊石狮，引水入池。')),
  ]),

  // ---------------------------------------------------------------- 第 4 幕
  fountainIntro: buildSegment('fountainIntro', [
    cueBeat('fountainIntro-cue-pool', KUNNING_CUES.poolReveal),
    cueBeat('fountainIntro-cue-lions', KUNNING_CUES.lionTurn),
    say('fountainIntro-1', zhou('四头狮子喷是喷得挺欢，水全滋在岸石外头了！渠里干得冒烟，莲池一滴水也接不到。', 'frown')),
    say(
      'fountainIntro-2',
      zhou('手谕画的就是前庭俯瞰：两方莲池并排，中间那座桥就是眼前的御桥。四个圈对应四只石狮，圈旁箭头指着水该去的方向。'),
    ),
    say(
      'fountainIntro-3',
      xiaobai('把中轴御桥当作图样正中：西池上下两圈对应西边两只石狮，东池上下两圈对应东边两只石狮。逐尊让箭头对准莲池，水就能进池。', 'thinking'),
    ),
    say('fountainIntro-4', zhou('老郑啊老郑，想请姑娘出来看园子，偏要绕这么大一圈机关。写封信递过去会累着你吗？', 'happy')),
  ]),

  fountainSolved: buildSegment('fountainSolved', [
    cueBeat('fountainSolved-cue-converge', KUNNING_CUES.waterConverge),
    cueBeat('fountainSolved-cue-shatter', KUNNING_CUES.barrierShatter),
    cueBeat('fountainSolved-cue-door', KUNNING_CUES.doorOpen),
    say('fountainSolved-1', zhou('成了！四股水全引进莲池了——咦？正殿内门那边怎么有动静？', 'happy')),
    cueBeat('fountainSolved-cue-run', KUNNING_CUES.jiangfeiRun),
    cueBeat('fountainSolved-cue-freeze', KUNNING_CUES.jiangfeiFreeze),
    say('fountainSolved-2', jiangfei('……陛下？怎么会是你……不，你不是陛下。', 'shocked')),
    say('fountainSolved-3', jiangfei('你是何人？竟敢窥破这坤宁宫的机关？', 'frown')),
    say(
      'fountainSolved-4',
      zhou(
        '（等等……这脸，这不是同年级重点班的蒋玉吗？！老郑这家伙……）',
        'shocked',
      ),
    ),
    say(
      'fountainSolved-5',
      zhou(
        '呃……蒋玉同学？不对，蒋妃娘娘！误会！我叫周全，是皇上的哥们儿，有十万火急的事要见他，能请你带我去趟养心殿吗？',
        'awkward',
      ),
    ),
    say(
      'fountainSolved-6',
      jiangfei(
        '休得胡言！陛下身边何曾有过你这等来历不明的人？连陛下亲手设下的引泉机关都被你破开，分明是居心叵测的危险刺客！',
        'frown',
      ),
    ),
    say('fountainSolved-7', jiangfei('来人！护驾！', 'shocked')),
    cueBeat('fountainSolved-cue-rush', KUNNING_CUES.guardsRush),
  ]),

  // ---------------------------------------------------------------- 第 5 幕
  bossTalkA: buildSegment('bossTalkA', [
    say(
      'bossTalkA-1',
      zhou(
        '别打别打！蒋玉，你听我说！郑卿现在有危险——有人在用他的梦吸意识能量，再拖下去他就醒不过来了！',
        'frown',
      ),
    ),
    say('bossTalkA-2', jiangfei('住口！本宫的名讳也是你能叫的？什么意识能量，全是一派荒唐妖言！', 'frown')),
    say('bossTalkA-3', jiangfei('你们几个，给本宫擒住这贼子，交由陛下发落！', 'frown')),
    say('bossTalkA-4', zhou('（怎么油盐不进啊……）', 'awkward')),
  ]),

  bossTalkB: buildSegment('bossTalkB', [
    say('bossTalkB-1', zhou('这儿要真是什么皇宫，哪来穿我这身衣服的？', 'frown')),
    say(
      'bossTalkB-2',
      jiangfei('妖术幻化出来的衣裳罢了！休想动摇本宫分毫，本宫绝不会让你靠近陛下！', 'awkward'),
    ),
    say('bossTalkB-3', xiaobai('警告：停止无意义的说服尝试。')),
    say(
      'bossTalkB-4',
      xiaobai(
        '不要把梦域幻影当作真实的人类看待。她没有现实中「蒋玉」的记忆与人格，只是梦主认知里被赋予「守护陛下」与「爱慕」规则的投影。',
      ),
    ),
    cueBeat('bossTalkB-cue-grip', KUNNING_CUES.resolveGrip),
    say('bossTalkB-5', zhou('……是啊，她不是真的蒋玉。')),
    say(
      'bossTalkB-6',
      zhou('老郑，等把你拉出这个梦，回去记得请我喝一个月的快乐水……娘娘，得罪了！'),
    ),
  ]),

  bossFinish: buildSegment('bossFinish', [
    cueBeat('bossFinish-cue-transform', KUNNING_CUES.bossTransform),
    say(
      'bossFinish-1',
      jiangfeiForm('……这发钗好沉。老郑审美倒挺讲究，袖口还绣着海棠呢。', 'awkward'),
    ),
    say(
      'bossFinish-2',
      xiaobai('确认：核心身份节点拟态完成。此形态为稳态结构，进入养心殿前不会自动解除。'),
    ),
    say('bossFinish-3', jiangfeiForm('那还等什么？走，去养心殿！')),
    say(
      'bossFinish-4',
      systemNote('已获得蒋妃的稳态样貌。以「蒋妃」身份前往东北方向的养心殿偏门。'),
    ),
  ]),

  // ---------------------------------------------------------------- 第 6 幕
  gatePass: buildSegment('gatePass', [
    cueBeat('gatePass-cue-bow', KUNNING_CUES.bowYield),
    cueBeat('gatePass-cue-spears', KUNNING_CUES.spearsDown),
    say('gatePass-1', jinwuA('蒋妃娘娘万福！您怎么亲自来了？')),
    say('gatePass-2', jiangfeiForm('咳……本宫有要事求见陛下。把门打开。')),
    say('gatePass-3', jinwuA('是！娘娘请！开门——蒋妃娘娘到！')),
    cueBeat('gatePass-cue-gate', KUNNING_CUES.gateOpenGold),
    say('gatePass-4', jinwuB('娘娘慢走！')),
    say('gatePass-5', jiangfeiForm('（这就混进来了？步子得稳，嗓子也得端住……）')),
    say(
      'gatePass-6',
      xiaobai('提醒：偏门禁制已解除。前方养心殿深处尚未探明，保持身份行迹，谨慎前行。'),
    ),
    say('gatePass-7', jiangfeiForm('（老郑，我来了。）')),
    say('gatePass-8', systemNote('养心殿偏门已通过。前方养心殿尚未开放，可继续探索坤宁宫或返回慈宁宫。')),
    cueBeat('gatePass-cue-fade', KUNNING_CUES.fadeWhite),
  ]),

  // ---------------------------------------------------------------- 补充：带废谕去门岗被拒
  gateEdictRejected: buildSegment('gateEdictRejected', [
    cueBeat('gateEdictRejected-cue-spear', KUNNING_CUES.gateCrossSpear),
    say('gateEdictRejected-1', jinwu('站住！手里晃什么呢？一张皱巴巴的废纸也敢往养心殿递？')),
    say('gateEdictRejected-2', zhou('这张……也是手谕草稿，您给通融通融？', 'awkward')),
    say(
      'gateEdictRejected-3',
      jinwu('通融个鬼！连个御玺印都没有，背面还画着鬼画符——这也配叫手谕？门岗只认盖御玺的正本，再不滚连你一块儿拿下！'),
    ),
    say('gateEdictRejected-4', zhou('（白搭，门岗只认正本。看来直接递废纸敲门这条路是走不通了。）', 'frown')),
  ]),
};

/** 每段句数/拍数速查表（与 `KUNNING_SCRIPT` 同源派生，测试逐段钉死）。 */
/** 5 份可选废稿彩蛋的短对话（每组 2 句：纸面引文 narration + 周全吐槽）。
 * 只写郑卿单向暗恋「想送又不敢送/作罢」，郑卿与蒋玉零交流，不提蒋姓提前泄底、不直报石狮方向答案。
 * 文案唯一真值在本文件（AGENTS 规则 11），场景只按纸堆下标取数组播放。
 */
export const KUNNING_DRAFT_DIALOGUES: readonly (readonly DialogueLine[])[] = [
  [
    narration('草稿：想折一枝宫花命人送去……她若问是谁送的，朕该怎么答？'),
    zhou('连送枝花都不敢留名。老郑，你这胆子比豆粒大不了多少。', 'happy'),
  ],
  [
    narration('草稿：昨夜梦见与你同游御花园，风光无限好……下一句怎么接？'),
    zhou('写诗都憋不出下一句，平时背书的本事哪去了？', 'happy'),
  ],
  [
    narration('草稿：今日天凉，不知她那边的炭火够不够暖……写这个像话吗？'),
    zhou('人家宫里还能缺炭火？你这心思全用在操闲心上了。', 'frown'),
  ],
  [
    narration('草稿：想问问御膳房她爱吃什么，又怕传出去被人笑话……作罢。'),
    zhou('想问又不敢问，生怕别人看出来。你这暗恋藏得可真累。', 'awkward'),
  ],
  [
    narration('草稿：若有一天她肯来御花园走走，朕就把这满院的花都指给她看。'),
    zhou('满院的花都指给她看……老郑，你也就只敢在纸上想想。', 'frown'),
  ],
] as const;

/**
 * 六幕顺序软门控短提示（仿慈宁宫 `forwardBlock`：运行时段、不写任何进度 flag、离开触发圈重新武装，站着不连弹）。
 * 用周全内心独白一句说清「为什么现在先去别处」，视野与白雾不写进台词。
 */
export const KUNNING_SEQUENCE_HINTS = {
  innerBeforeGate: [
    zhou('（内门那道心防邪门得很，先别硬撞——去东北养心殿偏门看看守卫怎么放行的。）', 'frown'),
  ],
  eavesdropBeforeBreakout: [
    zhou('（墙那边有动静……先记着地方。去东北偏门摸清门禁回来，再听不迟。）', 'frown'),
  ],
  eavesdropBeforeBarrier: [
    zhou('（刚甩开偏门守卫，先去看看坤宁宫正殿内门怎么回事，再来听这处墙角。）', 'frown'),
  ],
} as const;

export const KUNNING_SCRIPT_META: Readonly<Record<KunningScriptId, KunningScriptMeta>> =
  Object.fromEntries(
    KUNNING_SCRIPT_IDS.map((id) => {
      const segment = KUNNING_SCRIPT[id];
      return [
        id,
        {
          beatCount: segment.beatCount,
          lineCount: segment.lineCount,
          dialogueCount: segment.dialogueCount,
          narrationCount: segment.narrationCount,
          systemNoteCount: segment.systemNoteCount,
          cueCount: segment.cueCount,
        },
      ];
    }),
  ) as Record<KunningScriptId, KunningScriptMeta>;

/** 所有段里出现过的 cue（去重、按枚举声明顺序）——验收可断言场景已消费全部演出 token。 */
export const KUNNING_ALL_CUES: readonly KunningCue[] = Object.values(KUNNING_CUES);

// 目标 / 动作 / 通知文案的唯一真值在 `kunning-text.ts`，这里再导出供场景统一从剧本模块取。
export {
  KUNNING_ACTIONS,
  KUNNING_NOTICES,
  KUNNING_OBJECTIVES,
  kunningActionLabel,
  kunningObjectiveFor,
  type KunningActionId,
  type KunningNoticeId,
} from './kunning-text';
