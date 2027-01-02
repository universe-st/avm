import type { DialogueLine } from './dialogue';
import { CH01_STAND_UP_SEQUENCE, type PerformanceTimeline } from './ch01-performance';

/** 第五节 6-A～6-C。梦话结束后留出一拍无 UI 的走位和盖被，再接最后两句。 */
export const YANGXIN_DORM_REVIEW: readonly DialogueLine[] = [
  { speaker: '小白', text: '潜入失败。' },
  { speaker: '小白', text: '失败原因分析：任务执行单元周全未能准确执行指令——在目标防备归零、应当优先解离梦主的情况下，先进行了冗长且低效的言语戏弄，继而在警报响起后错误攻击精英级矿工。' },
  { speaker: '小白', portraitEmotion: 'thinking', text: '修正建议：下调对地球灵长类碳基生物的临场决策能力评级。' },
  { speaker: '周全', portraitEmotion: 'awkward', emotion: 'annoyed', text: '喂！！菜的是我一个人，别连累全人类好不好！！' },
  { speaker: '周全', portraitEmotion: 'frown', text: '（……其实不是没听懂指示。）' },
  { speaker: '周全', portraitEmotion: 'frown', text: '（是真拿刀对着老郑的时候……就算知道那是梦、是为了救他，手还是犹豫了半秒。要不是我贪玩又迟疑，说不定这会儿已经把他拽醒了。）' },

  { speaker: '周全', portraitEmotion: 'frown', text: '不对，先别顾着骂我——小白，楚公公是精英矿工，你为什么不早说？上次在金殿里，他明明还跪在地上磕头求饶来着！' },
  { speaker: '小白', portraitEmotion: 'thinking', text: '解释：你首次进入梦域金殿时，「楚公公」仅为普通梦域幻影。但在本次潜入中，该关键身份已被因泰里替换为精英级矿工。' },
  { speaker: '小白', text: '推测是你上次的闯入迫使敌方修改了布防策略——我需要近距扫描才能确认其内部结构。' },
  { speaker: '周全', portraitEmotion: 'frown', text: '……难怪他这次压根不跪了，还拿「太上皇」压得老郑大气不敢喘。更诡异的是，他都变成双锯机器人了，老郑居然一点也没吓着。' },
  { speaker: '小白', text: '解答：梦域认知操控。这是因泰里的科技，矿工即便暴露真身，在梦主眼中仍是原本的伪装形态。' },
  { speaker: '周全', portraitEmotion: 'awkward', text: '这外星科技也太赖皮了……对了，还有一件事。刚才躲那一锯的时候，我怎么感觉自己反应和弹跳快了好多？平时体育课立定跳远我可跳不了那么远。' },
  { speaker: '小白', text: '解释：在梦域中高频调用「解」与应对高危压迫，虽会消耗精神力，但同步会强化你的神经反应与梦域行动体能。' },
  { speaker: '小白', text: '检测到你当前精神负荷已达阈值，继续强行潜入极易引发意识反噬。建议：立刻休整，待精神恢复后再拟定新方案。' },
  { speaker: '周全', portraitEmotion: 'frown', text: '可明天就是周一上课了啊……老郑要是再醒不过来，楚老师一问就瞒不住了。真被送去医院，我还能进他的梦吗？' },
  { speaker: '小白', text: '否定。现实中你与梦主的物理距离必须保持在一百五十米以内，否则无法建立潜入连接。' },
  { speaker: '周全', portraitEmotion: 'frown', text: '一百五十米……也就是说，明天之前必须想出法子把他弄醒！养心殿肯定已经被那个精英矿工盯死了，硬闯行不通……' },

  { speaker: '郑卿', portraitEmotion: 'sleeping', text: '唔……爱妃……别走……妖人……楚公公别抢朕的脆皮鸡……' },
];

export const YANGXIN_DORM_BEDSIDE: readonly DialogueLine[] = [
  { speaker: '周全', portraitEmotion: 'happy', text: '都这样了还惦记着脆皮鸡呢……算了，今晚先缓一口气。' },
  { speaker: '周全', text: '既然养心殿里那个「楚公公」总拿什么「太上皇」压你……下回，咱们就从这皇宫的规矩里，找找能治得住他的破绽！' },
];

export const YANGXIN_DORM_CARD = {
  kicker: '第一章 · 权力之梦',
  title: '第五节 · 养心殿',
  subtitle: '第一章第五节《养心殿》完。',
  hint: '下节待续（清醒梦 · 大安宫）。',
  stay: '留在寝室',
  replay: '重看尾声',
  rest: '今晚先休息，明天前得想出办法。',
  review: '听小白复盘',
  saveFailed: '章节进度未能保存，请重试。',
} as const;

export const DORM_DESK_SEAT = [14, 17] as const;
export const DORM_BEDSIDE = [18, 16] as const;
// 灯位要与站姿头部错开；不能与床边落点同列。
export const DORM_DESK_LIGHT = [15, 7] as const;

/** 起身、迈步、停稳分段，保证两张 sheet 不会在同一帧抢贴图。 */
export const DORM_BEDSIDE_WALK: PerformanceTimeline = {
  id: 'bedside',
  steps: [
    {
      kind: 'frame-sequence', actor: 'zhou', sequence: 'standUp',
      frameCount: CH01_STAND_UP_SEQUENCE.frameCount, frameMs: CH01_STAND_UP_SEQUENCE.frameMs,
      ease: CH01_STAND_UP_SEQUENCE.ease, ms: CH01_STAND_UP_SEQUENCE.durationMs,
    },
    { kind: 'wait', ms: 140 },
    { kind: 'walk', actor: 'zhou', to: DORM_BEDSIDE, facing: 'right', ms: 690, reducedMs: 260 },
    { kind: 'wait', ms: 100 },
  ],
};
