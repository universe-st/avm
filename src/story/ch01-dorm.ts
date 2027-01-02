import { CH01_ASSET_KEYS } from '../assets/keys';
import { CH01_AFTER_INTRO } from './ch01-after';
import { YANGXIN_DORM_CARD, YANGXIN_DORM_REVIEW } from './ch01-dorm-yangxin';
import type { Ch01Phase } from './ch01-flow';
import type { DialogueLine } from './dialogue';
import type { QuestDef, QuestId, QuestRow } from './quests';

/**
 * 第一章第一节《寝室》的文案唯一真值。
 *
 * 蓝本：`reference/刺客与矿工/第001章-天子.txt`、`第002章-小白.txt`。
 * 为游戏节奏做了压缩与交互扩写；战斗为原创补充，登记在 `docs/STORY-BIBLE.md` §8.2。
 * 场景里不得再硬编码台词。
 */

export type Ch01NodeId =
  | 'intro'
  | 'zheng'
  | 'zheng-repeat'
  | 'phone-locked'
  | 'phone'
  | 'dream'
  | 'after'
  | 'afterYangxin'
  | 'complete'
  | 'desk'
  | 'bed'
  | 'window'
  | 'door';

export interface Ch01Node {
  readonly id: Ch01NodeId;
  readonly lines: readonly DialogueLine[];
  /** 对话结束后要更新的目标。 */
  readonly objective?: string;
  /** 对话结束后的下一个节点；省略时回到自由探索。 */
  readonly next?: Ch01NodeId;
  /** 对话结束后进入的战斗 id。 */
  readonly battle?: string;
  /** 可选交互可以重复看；必需节点只触发一次。 */
  readonly repeatable?: boolean;
}

export const CH01_BATTLE_ID = 'battle.ch01.first';

export const CH01_OBJECTIVES = {
  wakeZheng: '叫醒郑卿',
  findPhone: '找到手机，叫救护车',
  listen: '听听这个外星小东西怎么说',
  survive: '在梦里活下来',
  afterBattle: '听小白说完',
  prepare: '准备好后，跟小白对话',
  complete: '第一节完成',
} as const;

export const CH01_CHAPTER_CARD = ['第一章 权力之梦', '第一节 · 寝室'] as const;

export const CH01_END_CARD = {
  kicker: '第一章 · 权力之梦',
  title: '第一节 · 寝室',
  subtitle: '第一节 · 完',
  hint: '下一次，小白会给他「解」。',
} as const;

export const CH01_INTERACTABLE_PROMPTS = {
  zheng: '叫醒郑卿',
  phone: '查看手机',
  desk: '翻看小说',
  bed: '看看床铺',
  window: '看向窗外',
  door: '试着开门',
} as const;

/**
 * 准备阶段（命名完的自由活动）走到小白身边时的交互提示。
 *
 * 小白不是地图上的交互物（她是浮空角色、没有房间数据），所以不进
 * `CH01_INTERACTABLE_PROMPTS`（那张表的 key 同时是流程节点 id 的取值域）。
 */
export const CH01_PREP_PROMPT = '跟小白对话';

/**
 * 准备阶段走到郑卿床边时的交互提示。
 *
 * 郑卿在 prep 里还在沉睡（意识正在梦域被采矿），床边只留一段可重复看的短句。
 * 他不是地图上的流程节点：不推进目标、不进 `CH01_INTERACTABLE_NODES`，
 * 探索阶段的「叫醒郑卿」节点不受影响（见 `Ch01Flow.interact` 的 prep 分支）。
 */
export const CH01_PREP_ZHENG_PROMPT = '看看郑卿';

/**
 * 准备阶段床边的短句（可重复看）。
 *
 * 郑卿还在沉睡，**不能给他配会说话的对白**：只让旁白描述、周全开口。
 * 不透露新剧情、不改现有台词；`sfx` 是表现型 cue（一声鼾，不是循环音）。
 */
export const CH01_PREP_ZHENG_LINES: readonly DialogueLine[] = [
  {
    speaker: '旁白',
    text: '郑卿睡得很沉，呼噜声一起一伏，被子跟着胸口慢慢上下。',
    sfx: CH01_ASSET_KEYS.audio.snore,
  },
  { speaker: '周全', text: '睡得可真香啊。' },
  { speaker: '周全', text: '老郑，再睡一会儿吧。我很快就回来。', portraitEmotion: 'frown' },
];

export type Ch01InteractableId = keyof typeof CH01_INTERACTABLE_PROMPTS;

export const CH01_INTERACTABLE_NODES: Readonly<Record<Ch01InteractableId, Ch01NodeId>> = {
  zheng: 'zheng',
  phone: 'phone',
  desk: 'desk',
  bed: 'bed',
  window: 'window',
  door: 'door',
};

/**
 * 「看向窗外」在**还没和郑卿交互过**（`talkedZheng === false`）时的台词。
 *
 * 2026-12-25 邮件 uid=276：开局周全还没和郑卿交互过，也就还没从郑卿那里联想到
 * 「沉睡症」、不知道要叫救护车——旧稿的收尾句「……不对，我这是在干什么？赶紧叫救护车啊。」
 * 属于「知道了还没知道的事」。前 3 句只是看操场、周六和家里的独白，开局同样成立，保留。
 */
export const CH01_WINDOW_LINES_BEFORE_ZHENG: readonly DialogueLine[] = [
  { speaker: '旁白', text: '窗外是空荡荡的操场。' },
  { speaker: '周全', text: '明明是周六，连个打球的人都没有。' },
  // 家里的事挪到窗边再说：开场独白不一次倒完，看窗外时补上「反正回去也是一个人」。
  { speaker: '周全', text: '（奶奶也出远门了，家里没人。回去也是一个人，还不如在学校待着。）' },
];

/**
 * 「已叫醒郑卿、还没找到手机」时看向窗外的台词（原稿完整 4 句）。
 *
 * 看完窗外才回过神：发呆这一会儿老郑还躺着，得赶紧叫救护车。原句/原 cue 原样保留。
 */
export const CH01_WINDOW_LINES_AFTER_ZHENG: readonly DialogueLine[] = [
  ...CH01_WINDOW_LINES_BEFORE_ZHENG,
  { speaker: '周全', text: '……不对，我这是在干什么？赶紧叫救护车啊。', emotion: 'surprised', portraitEmotion: 'shocked' },
];

export const CH01_NODES: Readonly<Record<Ch01NodeId, Ch01Node>> = {
  afterYangxin: { id: 'afterYangxin', lines: YANGXIN_DORM_REVIEW },
  intro: {
    id: 'intro',
    lines: [
      // 开头两句旁白（九月周六下午、郑卿瘫在床上）已经由开场动画演过，这里不再复述。
      { speaker: '周全', text: '老郑，你是猪吗？都睡了一整天了。', emotion: 'annoyed', portraitEmotion: 'frown' },
      { speaker: '周全', text: '奇怪，你平时也没这么能睡啊。' },
      // 2026-10-30 用户改稿：开场补四句内心独白，交代「我 / 老郑 / 为什么周六还在校」。
      { speaker: '周全', text: '（我叫周全，是一名普通的高中生。）' },
      { speaker: '周全', text: '（床上躺着的那个家伙，是我的死党舍友，郑卿。我喊他老郑。）' },
      {
        speaker: '周全',
        text: '（今天是星期六，本来应该回家的。但我爸妈不在家，所以就在学校多住两天。）',
      },
      {
        speaker: '周全',
        text: '（老郑和我一样，家里没人，所以也没回。可是他从昨晚一直睡到今天，是不是太离谱了啊？不行，我得叫醒他。）',
      },
    ],
  },
  zheng: {
    id: 'zheng',
    objective: CH01_OBJECTIVES.findPhone,
    lines: [
      { speaker: '周全', text: '老郑！醒醒！你都睡一天了！' },
      { speaker: '旁白', text: '回应你的只有更响的呼噜。眼皮焊得死死的。' },
      { speaker: '旁白', text: '你扑到床边，抓住郑卿的肩膀拼命摇晃。', fx: 'shake' },
      { speaker: '旁白', text: '郑卿像一条软面条，脑袋左摇右摆，呼噜的节奏却半点没乱。' },
      { speaker: '旁白', text: '嘴角甚至还挂着一丝满足的笑。', emotion: 'happy', emotionBy: 'zheng' },
      { speaker: '周全', text: '……这也能睡得着？', emotion: 'annoyed', portraitEmotion: 'frown' },
      { speaker: '周全', text: '十六个小时了……让我摸摸额头……温度正常。' },
      { speaker: '周全', text: '怎么回事？难不成……', emotion: 'confused', portraitEmotion: 'awkward' },
      // 回忆：这是周全想起来的一段旧新闻（家里的电视），不是寝室里正在播放；
      // BGM 切《危机来临》，并且之后不再切回日常。
      {
        speaker: '旁白',
        text: '你脑海里忽然闪出一段画面。几天前，家里的客厅，电视开着，荧光泛着旧胶片似的灰白。',
        cg: CH01_ASSET_KEYS.cg.news,
        bgm: 'ch01Crisis',
      },
      {
        speaker: '男主持',
        text: '于上月发现的“沉睡症”疫情，当前仍在全球多点蔓延。患者长期陷入沉睡，无法自行苏醒。',
        cg: CH01_ASSET_KEYS.cg.news,
      },
      {
        speaker: '女主持',
        text: '多国专家正在积极研判此次疫情，目前仍未取得实质性进展。华夏科学院院士庄图强在国际医学峰会上发表讲话，呼吁加强国际合作，已获多国响应。',
        cg: CH01_ASSET_KEYS.cg.news,
      },
      {
        speaker: '男主持',
        text: '据世界卫生组织统计，当前全球有记录的“沉睡症”患者共 829 人，尚未发现传染性，爆发规律呈随机分布。',
        cg: CH01_ASSET_KEYS.cg.news,
      },
      {
        speaker: '女主持',
        text: '我国境内已发现病例 86 人，各级医疗部门已启动四级应急响应。请广大民众留意身边的人，若出现一睡不起的情况，请及时拨打 120 上报。',
        cg: CH01_ASSET_KEYS.cg.news,
      },
      { speaker: '旁白', text: '画面暗下去。你回过神来，寝室里只剩郑卿的呼噜声。' },
      { speaker: '周全', text: '靠。不会真中招了吧？', emotion: 'surprised', portraitEmotion: 'shocked' },
      { speaker: '周全', text: '赶紧叫救护车！', portraitEmotion: 'shocked' },
    ],
  },
  'zheng-repeat': {
    id: 'zheng-repeat',
    repeatable: true,
    lines: [
      { speaker: '旁白', text: '呼噜噜——咯。' },
      { speaker: '周全', text: '万一真是沉睡症可就不妙了，赶紧叫救护车吧。' },
    ],
  },
  'phone-locked': {
    id: 'phone-locked',
    lines: [
      { speaker: '周全', text: '手机压在桌上那摞书下面。先看看老郑怎么了。' },
    ],
  },
  phone: {
    id: 'phone',
    objective: CH01_OBJECTIVES.listen,
    next: 'dream',
    lines: [
      // 「摸出手机 → 没反应 → 白光 → 小白成形」这一段交给 CG（drama/剧集/EP002，
      // 游戏内 key `video.ch01.phone`，在 ch01-dorm 场景里于本节点开头播放）。
      // 这里只接 CG 之后的反应，避免同一件事说两遍。
      { speaker: '旁白', text: '你瘫坐在地上，后背抵着床沿，一只手还举在半空。' },
      { speaker: '周全', text: '鬼、鬼啊！', emotion: 'surprised', portraitEmotion: 'shocked' },
      // 名字是慢慢揭出来的：先「？？？」，等他开口问一句才换成临时称呼，最后才定名「小白」。
      { speaker: '？？？', role: 'xiaobai', text: '目标行星：地球。发现基础逻辑碳基生物。命名：ETH-HB-001A。' },
      { speaker: '？？？', role: 'xiaobai', text: 'ETH-HB-001B，状态：意识能量持续萃取中。即所谓，沉睡症。' },
      { speaker: '周全', text: '意识能量？萃取？什么玩意儿？', emotion: 'confused', portraitEmotion: 'awkward' },
      { speaker: '莫名其妙出现的白色小娃娃', role: 'xiaobai', text: '在你们未接触过的维度中，人类的意识普遍具备能量。而这个陷入沉睡的地球个体，他因为意识能量正在被窃取而陷入昏迷状态。' },
      { speaker: '周全', text: '是谁干的？' },
      { speaker: '莫名其妙出现的白色小娃娃', role: 'xiaobai', text: '因泰里文明。' },
      { speaker: '周全', text: '因……泰里？什么意思。', emotion: 'confused', portraitEmotion: 'awkward' },
      { speaker: '莫名其妙出现的白色小娃娃', role: 'xiaobai', text: '……难以解释。我带你看看，就理解了。' },
      { speaker: '旁白', text: '它伸手一指，你的眼前闪过一道白光。你试图尖叫出声，却感到一阵头晕目眩。' },
      { speaker: '周全', text: '什么……情况……', portraitEmotion: 'shocked' },
    ],
  },
  dream: {
    id: 'dream',
    battle: CH01_BATTLE_ID,
    /**
     * 这里不再复述金殿剧情。
     *
     * 2026-10-31 加入了可演出场景 `scene.ch01.palace`：白光、跪地、老郑、护驾、
     * 楚公公、裂皮变矿工都在那里完整演一遍。本节点只负责把流程推进到战斗，
     * 台词留空由金殿接管，避免同一段剧情说两遍。
     */
    lines: [],
  },
  after: {
    id: 'after',
    objective: CH01_OBJECTIVES.afterBattle,
    next: 'complete',
    /**
     * 战后「从宫殿逃出之后」这一段是**多段结构**，不是一条直线：
     * 醒来 → 三个提问（顺序随意）→ 收尾段（黑屏胁迫）→ 衔接段（征召与命名）。
     *
     * 这里只放第一段（醒来与编号之争），让 `Ch01Flow` 的「节点 → 完成」语义保持不变；
     * 剩下的分支与收尾由场景按 `CH01_AFTER_INQUIRY` / `CH01_AFTER_FINALE` 播放。
     * 文案唯一真值在 `src/story/ch01-after.ts`。
     */
    lines: CH01_AFTER_INTRO,
  },
  complete: {
    id: 'complete',
    lines: [],
  },
  desk: {
    id: 'desk',
    repeatable: true,
    lines: [
      { speaker: '旁白', text: '桌上摊着一本旧平装武侠小说，翻到折角那页。' },
      // 2026-11-18 用户改稿：原来吐槽的是小说情节（「主角正被反派按在地上……」），
      // 改成被老郑的呼噜打断读书，和「叫醒郑卿」这个目标咬上。
      { speaker: '周全', text: '老郑呼噜打的震天响，搞得我一个字也看不进去。' },
    ],
  },
  bed: {
    id: 'bed',
    repeatable: true,
    /**
     * 2026-12-03 用户改稿（邮件 uid=228）：开局还不知道「要出发」，
     * 旧稿「（出发前再翻吧。）」说不通。现在改成当场翻一下、但先不吃。
     */
    lines: [
      { speaker: '周全', text: '我昨天买的辣条哪儿去了？' },
      { speaker: '旁白', text: '你在枕头底下摸索。' },
      { speaker: '周全', text: '还在呢。算了，现在不急着吃。' },
    ],
  },
  window: {
    id: 'window',
    repeatable: true,
    lines: CH01_WINDOW_LINES_AFTER_ZHENG,
  },
  door: {
    id: 'door',
    repeatable: true,
    lines: [
      { speaker: '旁白', text: '门没锁。可走廊里安静得让你不想出去。' },
      { speaker: '周全', text: '……算了。先管老郑。' },
    ],
  },
};

/** 寝室交互点选行时需要的流程状态（取自 `Ch01Flow.state`）。 */
export interface DormInteractionState {
  readonly phase: Ch01Phase;
  readonly talkedZheng: boolean;
  readonly phoneFound: boolean;
}

/**
 * 寝室交互点 → 当前流程状态下实际要播的台词（**唯一选行真值**）。
 *
 * 目前只有 `window` 随状态分流：
 * - 开局探索、还没和郑卿交互（`talkedZheng === false`）：只播前 3 句，不出现「救护车」；
 * - 已和郑卿交互、还没找到手机（`explore` 且 `talkedZheng === true`、`phoneFound === false`）：
 *   保留原 4 句与原收尾 cue；
 * - `after` / `prep` / `complete` 等非探索阶段（以及异常组合）：只给前 3 句，不再提救护车——
 *   这些阶段窗户本就不在可交互入口里（`after` 非自由活动、`prep` 只接床/桌/郑卿床边/小白），
 *   纯函数仍给出贴切台词，避免以后误开入口时把旧认知带回来。
 *
 * 场景只消费 `Ch01Flow` 事件里的 `lines`，不得自己按 `talkedZheng` 拼台词。
 * 其余交互点（`zheng` / `zheng-repeat` / `phone-locked` / `desk` / `bed` / `door`）经审计
 * 在各自可达状态下没有同类越界信息，原样返回 `CH01_NODES[nodeId].lines`。
 */
export function dormNodeLines(
  nodeId: Ch01NodeId,
  state: DormInteractionState,
): readonly DialogueLine[] {
  if (nodeId === 'window') {
    const knowsAmbulance = state.phase === 'explore' && state.talkedZheng && !state.phoneFound;
    return knowsAmbulance ? CH01_WINDOW_LINES_AFTER_ZHENG : CH01_WINDOW_LINES_BEFORE_ZHENG;
  }
  return CH01_NODES[nodeId].lines;
}

/** 准备阶段：自己的床 / 桌子一次性战利品。 */
export const CH01_PREP_LOOT_LINES = {
  bed: [
    { speaker: '旁白', text: '你摸了摸自己的床铺。枕头底下硌着什么东西。' },
    { speaker: '周全', text: '……我什么时候藏的？' },
    { speaker: '旁白', text: '三包「乃龙辣条」。包装上印着一条张牙舞爪的龙。' },
  ],
  desk: [
    { speaker: '旁白', text: '桌上除了那本小说，还堆着没吃完的零食。' },
    { speaker: '周全', text: '喵仔小馒头……方便面粉包……正好，梦里说不定用得上。' },
  ],
} as const;

export const CH01_PREP_LOOT_EMPTY = {
  bed: [
    { speaker: '旁白', text: '枕头底下已经空了。' },
    { speaker: '周全', text: '（都装进包里了。）' },
  ],
  desk: [
    { speaker: '旁白', text: '桌肚已经翻干净了。' },
    { speaker: '周全', text: '（就剩那本小说。）' },
  ],
} as const;

/** 战斗场景的战前/战败短句；战斗玩法数据在 `src/battle/`。 */
export const CH01_BATTLE_BANNER = {
  title: '梦域 · 金殿',
  subtitle: '矿工·清除单元',
  intro: [
    '铁皮摩擦声从四面八方逼近。',
    '你还没有「解」。你只有一双拳头。',
  ],
  defeat: [
    '铁臂合拢。你听见自己的心跳，像隔着一层水。',
    '小白：准备脱离梦域。',
  ],
} as const;

/* ------------------------------------------------------------------ *
 * 任务追踪（2026-12-11 邮件 uid=255 第 3 条）
 * ------------------------------------------------------------------ */

/**
 * 寝室这一节的任务 id。
 *
 * 用户原话：「新增“任务追踪”功能。……之前宿舍地图的剧情也如此处理。」
 * 任务列表按**当前进度**给：已经走过的算「已完成」，当前这一条算「进行中」，
 * 还没到的先不列（`QuestStatus` 只有 `active` / `done` 两档，没有「未开始」）。
 */
export const CH01_QUEST_IDS = {
  wake: 'q.dorm.wake',
  findPhone: 'q.dorm.findPhone',
  listen: 'q.dorm.listen',
  survive: 'q.dorm.survive',
  after: 'q.dorm.after',
  prepare: 'q.dorm.prepare',
  complete: 'q.dorm.complete',
  rest: 'q.dorm.rest',
} as const satisfies Readonly<Record<string, QuestId>>;

export type DormQuestId = (typeof CH01_QUEST_IDS)[keyof typeof CH01_QUEST_IDS];

/**
 * 寝室任务表：标题 / 详情 / 目标点。
 *
 * 目标点是**明确的位置**才填：郑卿床边 (21,14)、书桌里的手机 (14,10)、浮在玩家身边的小白（动态）。
 * 「在梦里活下来」是战斗、「第一节完成」是收尾，两者都没有可去的位置——
 * `targetLabel: null`，面板里的追踪按钮置灰（邮件第 3 条：没有明确目标点的任务无法进入追踪）。
 */
export const DORM_QUESTS: Readonly<Record<DormQuestId, QuestDef>> = {
  [CH01_QUEST_IDS.rest]: {
    id: CH01_QUEST_IDS.rest,
    title: YANGXIN_DORM_CARD.title,
    detail: YANGXIN_DORM_CARD.rest,
    targetLabel: null,
  },
  [CH01_QUEST_IDS.wake]: {
    id: CH01_QUEST_IDS.wake,
    title: '叫醒郑卿',
    detail: '老郑从昨晚一直睡到现在，怎么摇都不醒。先去床边看看他。',
    targetLabel: '寝室·郑卿的床',
    targetTile: [21, 14],
  },
  [CH01_QUEST_IDS.findPhone]: {
    id: CH01_QUEST_IDS.findPhone,
    title: '找到手机，叫救护车',
    detail: '郑卿的样子不对劲，八成是新闻里那个「沉睡症」。手机压在书桌那摞书下面。',
    targetLabel: '寝室·书桌',
    targetTile: [14, 10],
  },
  [CH01_QUEST_IDS.listen]: {
    id: CH01_QUEST_IDS.listen,
    title: '听小白说完',
    detail: '白光之后冒出来的白色小东西自称来自别的维度。它说什么「意识能量」——先听它讲完。',
    targetLabel: '寝室·小白',
    targetActor: 'xiaobai',
  },
  [CH01_QUEST_IDS.survive]: {
    id: CH01_QUEST_IDS.survive,
    title: '在梦里活下来',
    detail: '金殿里的铁皮怪物围了上来。你还没有「解」，只能先撑住这一场。',
    targetLabel: null,
  },
  [CH01_QUEST_IDS.after]: {
    id: CH01_QUEST_IDS.after,
    title: '听小白说完',
    detail: '从梦里逃出来了。小白还有话没说完——它说这还不是结束。',
    targetLabel: '寝室·小白',
    targetActor: 'xiaobai',
  },
  [CH01_QUEST_IDS.prepare]: {
    id: CH01_QUEST_IDS.prepare,
    title: '准备好，跟小白出发',
    detail: '走之前可以翻翻床铺和书桌，带上能用的东西。准备好了就跟小白说一声。',
    targetLabel: '寝室·小白',
    targetActor: 'xiaobai',
  },
  [CH01_QUEST_IDS.complete]: {
    id: CH01_QUEST_IDS.complete,
    title: '第一节完成',
    detail: '寝室的这一节到此为止。下一站是御膳房。',
    targetLabel: null,
  },
};

export interface DormQuestFlags {
  /** 已经叫过郑卿（`Ch01FlowState.talkedZheng`）。 */
  readonly talkedZheng: boolean;
  /** 已经在书桌拿到手机（`Ch01FlowState.phoneFound`）。 */
  readonly phoneFound: boolean;
}

/**
 * 当前幕 → 任务列表（已完成的 + 进行中的那一条）。
 *
 * 纯函数：场景只拿它拼 `QuestView`（把格坐标/角色位置换成世界坐标），不在这里判断剧情。
 */
export function dormQuestRows(
  phase: Ch01Phase,
  flags: DormQuestFlags,
): readonly QuestRow<DormQuestId>[] {
  if (phase === 'afterYangxin' || phase === 'yangxinDone') {
    return [{ id: CH01_QUEST_IDS.rest, status: phase === 'yangxinDone' ? 'done' : 'active' }];
  }
  const wake: QuestRow<DormQuestId> = { id: CH01_QUEST_IDS.wake, status: 'done' };
  const findPhone: QuestRow<DormQuestId> = { id: CH01_QUEST_IDS.findPhone, status: 'done' };
  const listen: QuestRow<DormQuestId> = { id: CH01_QUEST_IDS.listen, status: 'done' };
  const survive: QuestRow<DormQuestId> = { id: CH01_QUEST_IDS.survive, status: 'done' };
  const after: QuestRow<DormQuestId> = { id: CH01_QUEST_IDS.after, status: 'done' };
  const prepare: QuestRow<DormQuestId> = { id: CH01_QUEST_IDS.prepare, status: 'done' };

  if (phase === 'intro' || phase === 'explore') {
    if (!flags.talkedZheng) {
      return [{ ...wake, status: 'active' }];
    }
    if (!flags.phoneFound) {
      return [wake, { ...findPhone, status: 'active' }];
    }
    return [wake, findPhone, { ...listen, status: 'active' }];
  }
  if (phase === 'dream' || phase === 'battle') {
    return [wake, findPhone, { ...listen, status: 'active' }];
  }
  if (phase === 'after') {
    return [wake, findPhone, listen, survive, { ...after, status: 'active' }];
  }
  if (phase === 'prep') {
    return [wake, findPhone, listen, survive, after, { ...prepare, status: 'active' }];
  }
  // complete：整节走完，最后一条也标成进行中（面板只在这之后不再打开，仅作收尾留痕）。
  return [
    wake,
    findPhone,
    listen,
    survive,
    after,
    prepare,
    { id: CH01_QUEST_IDS.complete, status: 'active' },
  ];
}
