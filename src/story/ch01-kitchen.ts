import { CH01_KITCHEN_ASSET_KEYS } from '../assets/keys';
import type { DialogueLine } from './dialogue';

/**
 * 第一章第二节《御膳房》的文案真值（第一至三幕）。
 *
 * 蓝本：`reference/刺客与矿工/第003章-疯狂的御膳房.txt`。
 * 稿本：`docs/CH01-KITCHEN-SCRIPT.md` v1.5（2026-12-05）——剧本与旧实现冲突时以稿本为准。
 * 设计：`docs/DESIGN-CH01-EXPLORE.md`；地图：`docs/DESIGN-KITCHEN-MAP.md`。
 *
 * 两条写作规则（稿本 §0.1）：
 * - 玩家内心吐槽走**旁白**（无 speaker），不挂周全的脸；
 * - 每句 ≤ 68 字，分页只在句末标点断（`test/dialogue-linebreak.test.ts` 逐页检查）。
 */

export type KitchenNodeId =
  | 'intro'
  | 'expelled'
  | 'gate'
  | 'pair-enter'
  | 'stove-arrive'
  | 'stove'
  | 'takedown'
  | 'takedown-talk'
  | 'backdoor'
  | 'stove-loot'
  | 'gate-repeat';

export interface KitchenNode {
  readonly id: KitchenNodeId;
  readonly lines: readonly DialogueLine[];
  readonly objective?: string;
  readonly next?: KitchenNodeId;
}

export const KITCHEN_OBJECTIVES = {
  explore: '摸清御膳房，找到通往前殿的路',
  // 2026-12-06 邮件 242：目标必须点名**躲哪**。原来两处都只写「先躲起来 / 躲起来」，
  // 玩家站在走廊中间，屏风在别人脚边、草堆隔着半个灶房——只能靠猜。
  gate: '门从外面闩着——躲到屏风后',
  hide: '躲到屏风后，别出声',
  follow: '跟住他们，别被看见',
  /**
   * 第三幕收尾（2026-12-06 用户拍板）：**先躲、后起疑**。
   *
   * 原著里周全早就藏在草堆里，老肯才起疑走过来（「藏在草堆里的周全，听见脚步声越来越近」）；
   * 旧写法反过来——他先怀疑草堆，玩家再跨大半个灶房往里钻，还得用「我要等的恰恰是被发现」圆，
   * 用户原话「玩家观感就是很奇怪」。现在这一句是「趁两人看火先找掩体」，草堆只是唯一的掩体。
   */
  hideHay: '趁他们看火，躲进干草堆',
  ambush: '别出声 —— 他朝干草堆来了',
  fetchFood: '跟老麦回灶台端菜',
  followMai: '跟住老麦，别露馅',
  flight: '看，飞机！',
  expelled: '被梦域吐出来了 —— 跟小白说话',
  // 结束卡就是收尾，HUD 不再挂任何目标（旧值「第二节 · 白盒到此」会露在卡背后）。
  done: '',
} as const;

export const KITCHEN_CHAPTER_CARD = ['第一章 权力之梦', '第二节 · 御膳房'] as const;

export const KITCHEN_END_CARD = {
  kicker: '第一章 · 权力之梦',
  title: '第二节 · 御膳房',
  subtitle: '第三节 · 养心殿 待续',
  hint: '现在，他是老麦了。',
} as const;

export const KITCHEN_INTERACTABLE_PROMPTS = {
  backdoor: '查看后门',
  gate: '查看传膳门',
  'stove.west.1': '掀锅盖',
  'stove.west.2': '掀锅盖',
  'stove.west.3': '掀锅盖',
  'stove.east.1': '掀锅盖',
  'stove.east.2': '掀锅盖',
} as const;

export type KitchenInteractableId = keyof typeof KITCHEN_INTERACTABLE_PROMPTS;

export const KITCHEN_HIDE_PROMPTS = {
  'hide.hay': '躲进干草堆',
  'hide.cabinet': '躲进橱柜',
  'hide.screen': '躲到屏风后',
} as const;

/**
 * 第二幕（躲屏风）的指路文案：金圈旁边的常驻标记。
 *
 * 「躲起来」三个字等于没说——玩家得知道躲到**哪个东西**后面（2026-12-06 邮件 242）。
 */
export const KITCHEN_HIDE_SCREEN_MARKER = '◆ 躲到屏风后';

/**
 * 灶台幕（2026-12-06）：目标写「躲进干草堆」，场景里就得有个东西指着那堆草。
 * 草堆在灶房西南角、离灶台十一格，不标出来玩家只会看见一片黑。
 */
export const KITCHEN_HIDE_HAY_MARKER = '◆ 躲进干草堆';

const STOVE_LINES: readonly DialogueLine[] = [
  { speaker: '周全', text: '吮指原味鸡？' },
  { speaker: '周全', text: '黄金脆皮鸡？劲爆鸡米花？新奥尔良烤翅？', portraitEmotion: 'happy' },
  { speaker: '周全', text: '鳕鱼堡……脆皮甜筒也能放锅里煮？', portraitEmotion: 'awkward' },
  { speaker: '周全', text: '这锅黑乎乎的是……可乐？这合理吗？', portraitEmotion: 'awkward' },
  {
    role: 'xiaobai',
    speaker: '小白',
    text: '梦域空间是现实欲望的投射。推测：碳基个体郑卿对此类食品有深度渴望。',
  },
  {
    speaker: '周全',
    text: '……可怜啊。看给这家伙馋的。等哪天请他吃疯狂星期四吧。',
    portraitEmotion: 'happy',
  },
];

export const KITCHEN_NODES: Readonly<Record<KitchenNodeId, KitchenNode>> = {
  intro: {
    id: 'intro',
    lines: [
      { text: '白光点点消散。你踩在冰凉的青砖上，鼻子里全是油烟和肉香。' },
      { role: 'xiaobai', speaker: '小白', text: '已抵达：八月初六巳时，御膳房。' },
      { speaker: '周全', text: '怎么回事，这里不是刚才的宫殿？老郑呢？' },
      {
        role: 'xiaobai',
        speaker: '小白',
        text: '直接将你送到梦主的身边，不是一件容易的事。刚才是为了让你快速理解情况，并且因为你和他是好友，所以才能准确定位。现在，它们已经加强了防御。',
      },
      { speaker: '周全', text: '所以就挑了这里？那我该怎么找到他？' },
      { role: 'xiaobai', speaker: '小白', text: '依靠你的能力。' },
      { role: 'xiaobai', speaker: '小白', text: '补充：本次授予工具「解」。' },
      { text: '白光在右掌心聚拢，凝成一把没有柄的匕首；你随手一挥，刃锋在空气里拖出一道残影。' },
      { text: '右手发烫。一把没有柄的匕首握在掌心，刃上流转着白光。' },
      {
        role: 'xiaobai',
        speaker: '小白',
        text: '说明：用「解」解离梦域幻影后，你可以变成它的样子，能维持一段时间。梦主、矿工和梦域幻影都分辨不出。',
      },
      { speaker: '周全', text: '梦域幻影……是什么？' },
      {
        role: 'xiaobai',
        speaker: '小白',
        text: '梦主意识投射出的存在，是梦主的思绪的具象化。',
      },
      {
        role: 'xiaobai',
        speaker: '小白',
        text: '提醒：被梦域幻影发现，你会被强制踢出。届时我可以再送你进来。',
      },
      { text: '你只能看见面朝方向的一片扇形视野。墙和柜子会挡住视线；从背后靠近，按「偷袭」。' },
    ],
    objective: KITCHEN_OBJECTIVES.explore,
  },
  /**
   * 警觉度满格被驱逐（2026-11-29）：不进战斗、不出失败卡，只能找小白再进去。
   *
   * 语气照原著那对活宝：小白说数据、周全骂人、最后还是要她送回去。
   */
  expelled: {
    id: 'expelled',
    lines: [
      { text: '眼前的白光散了。灶房、锅气、连那口咕嘟响的汤，全都没了。' },
      {
        role: 'xiaobai',
        speaker: '小白',
        text: '你被梦域吐出来了。检测结果：意识外溢 12.7%，不算严重。',
      },
      { speaker: '周全', text: '……他们就多看了我几眼。', portraitEmotion: 'awkward' },
      {
        role: 'xiaobai',
        speaker: '小白',
        text: '准确地说，是盯着你看了四秒二。梦域的容忍阈值，比碳基生物的社交阈值低得多。',
      },
      { speaker: '周全', text: '行，服了。送我回去。', portraitEmotion: 'frown' },
      {
        role: 'xiaobai',
        speaker: '小白',
        text: '提醒：这次慢一点。贴着墙的时候，可以蹲下走——被看到的速度会慢一半。',
      },
      { text: '白光重新包住你。' },
    ],
  },
  /**
   * 传膳门（v1.5）：不再由旁白直接宣布「门从外面闩着，推不开」。
   * 周全自己推、自己顶，门被外头的东西顶回来「咔」一声——结论是他撞出来的；
   * 小白只警告脚步声，不替玩家做「等有人来开」的决定。
   *
   * v1.6（2026-12-06 邮件 242）：小白这句必须**点明躲哪、为什么**。
   * 原来只说「先躲起来」，玩家站在走廊中间不知道该往哪跑（用户原话：
   * 「剧情没有明确提示让他躲哪里去」）；现在说屏风，也说清门一开走廊就是他们的。
   */
  gate: {
    id: 'gate',
    lines: [
      { text: '你伸手推了推传膳门。门没动。' },
      {
        text: '你换个姿势，用肩膀顶上去。门板闷闷地响了一声，只肯让出一线——随即被外头什么东西顶了回来，「咔」的一响。',
        sfx: CH01_KITCHEN_ASSET_KEYS.audio.latch,
      },
      { speaker: '周全', text: '推不开……外头闩上了？', portraitEmotion: 'awkward' },
      { text: '门缝底下那线光，被人影挡了一下——外面不止一个人。' },
      {
        role: 'xiaobai',
        speaker: '小白',
        text: '警告：门外有脚步声，不止一个。门一开，这条走廊就是他们的——躲到屏风后，别出声。',
      },
    ],
    objective: KITCHEN_OBJECTIVES.gate,
  },
  /**
   * 第二幕（v1.6）：玩家**先躲进屏风**，门才开、两人才进来。
   *
   * 旧写法是门一开就把老麦老肯摆到门口，玩家得当着两个活人的面横穿走廊去屏风后
   * （2026-12-06 邮件 242 用户原话：「在两个大活人面前过去也太离谱了」）。
   * 现在这两句是躲好之后才看的画面：门被拉开、门卫先扫、两人从屏风另一侧走过去。
   */
  'pair-enter': {
    id: 'pair-enter',
    lines: [
      { text: '门从外面被拉开，一线光扫过走廊。你缩在屏风后，隔着绢面往外看。' },
      {
        text: '老麦和老肯一前一后进来，就从屏风另一侧的窄道走过去，谁也没往这边看。',
      },
      /**
       * 2026-12-09 邮件 254 第 2 条（用户原文，逐字）：
       * 「门口，一个身披铠甲的守卫站在那里。看来，你是没办法轻易从这个门通过了。」
       *
       * 只是**旁白**：门卫从头到尾不出场（AGENTS §45 / 邮件 244 已删掉走廊里的禁军），
       * 他只以「门外的人 + 门底缝的红光 + 声音」存在。这句是玩家隔着屏风绢面
       * 看到门被拉开的那一刻瞥见的门口，也是第五幕「门卫核验」的伏笔——
       * 门闩还在外头，人没走。
       */
      {
        text: '门口，一个身披铠甲的守卫站在那里。看来，你是没办法轻易从这个门通过了。',
      },
      { speaker: '老麦', text: '老肯，咱们这回可真发达了。' },
      { speaker: '老麦', text: '太上皇在位那会儿，咱俩在御膳房什么地位？人见狗嫌！' },
      { speaker: '老麦', text: '现在可好，一朝天子一朝臣——这御膳房，就成咱俩的天下了！' },
      { speaker: '老肯', text: '可不是嘛，老麦。' },
      { speaker: '老肯', text: '谁都能说新皇上不好，咱俩要也跟着说，那可真是昧良心。' },
      { speaker: '老肯', text: '太上皇？就让他在大安宫呆着吧。' },
      { speaker: '老肯', text: '还说咱俩是「垃圾食品」？这下看看谁被当垃圾咯。' },
      { text: '怎么着，我是来当荆轲的，结果他是个李世民？' },
      {
        role: 'xiaobai',
        speaker: '小白',
        text: '不建议学习「荆轲」的行为模式。该对象在地球历史上的行动，是刺杀行为的典型失败案例。原因如下，一、',
      },
      { text: '闭嘴！' },
      { role: 'xiaobai', speaker: '小白', text: '保持距离。别让他们看见你的脸。' },
      /**
       * 2026-12-09 邮件 254 第 3 条（用户原文，逐字）：小白的下一句必须给出**动机**。
       * 玩家这时只知道「跟住」，不知道跟到最后要干什么；这句把目标挑明——抢身份出宫。
       */
      { role: 'xiaobai', speaker: '小白', text: '伺机偷袭他们，获得他们的身份，以逃离此地。' },
      { text: '你贴着屏风等脚步声往南去了，才从后头缀上去。' },
    ],
    objective: KITCHEN_OBJECTIVES.follow,
  },
  /**
   * 灶房（v1.7，2026-12-06）：**先找掩体，再起疑**。
   *
   * 两人到灶台就忙自己的（背对灶房）；小白点明西南角的干草堆是唯一掩体，
   * 玩家先躲进去，才轮到老肯发现锅/草——这样「为什么偏往要被搜的地方钻」就不需要理由了，
   * 反而变成「他偏偏来搜你藏的地方」的坏消息。
   */
  'stove-arrive': {
    id: 'stove-arrive',
    lines: [
      { text: '老麦把火拨旺，两只手在围裙上蹭了蹭；老肯蹲下去捅灶膛，火星子噼啪往上跳。' },
      { text: '两个人都背对着灶房。' },
      {
        role: 'xiaobai',
        speaker: '小白',
        text: '灶台前没有遮挡。西南角那堆干草——先去那儿躲着，别站在明处。',
      },
      { text: '你贴着案台往后撤，脚下尽量不出声。' },
    ],
    objective: KITCHEN_OBJECTIVES.hideHay,
  },
  /**
   * 老肯起疑（v1.4/v1.5 台词不变）：等他走到草堆边，玩家**已经在里面**了。
   */
  stove: {
    id: 'stove',
    lines: [
      { speaker: '老肯', text: '老麦，这锅有人动过吧？' },
      { speaker: '老麦', text: '没见人进来啊，难不成是耗子？' },
      { speaker: '老肯', text: '哪来的耗子劲儿这么大，能掀锅盖？' },
      { speaker: '老麦', text: '怕是哪个太监偷吃吧，管他呢。' },
      { text: '老麦掀开锅盖瞥了一眼，白汽扑脸。他摆摆手，转回灶前看自己的火。' },
      { speaker: '老肯', text: '可我看这草也被人动过……' },
      {
        role: 'xiaobai',
        speaker: '小白',
        text: '干草堆被发现概率 52.10%。若改躲橱柜，概率将降至 15.68%。',
      },
      { text: '还用你废话？外星来的小蠢货。' },
      {
        role: 'xiaobai',
        speaker: '小白',
        text: '另，你的智力商值以灵能族标准计算约为 0.025，故「蠢货」称呼不成立。',
      },
      { text: '她怎么知道我在想什么？' },
      { text: '你脸都白了。' },
      {
        role: 'xiaobai',
        speaker: '小白',
        text: '作为特殊观察者，在梦域空间内，你的思维对我透明。另，只有你能看见我。',
      },
      { text: '他一个人往这边走。老麦还蹲在灶台前看火——就是现在。' },
      { text: '草屑被靴子拨开的声音越来越近。' },
    ],
    objective: KITCHEN_OBJECTIVES.ambush,
  },
  takedown: {
    id: 'takedown',
    lines: [
      { text: '老肯探头进草堆的一瞬，你扣住他的手腕，白光没入他的腰侧。' },
      { text: '他的身体像溶解般淡去，消散无形。' },
      { role: 'xiaobai', speaker: '小白', text: '善变已激活。能维持一段时间。' },
      { text: '灶台那头传来老麦的声音。他撂下手里的锅铲，往这边踱过来。' },
    ],
  },
  /** 老麦**真的走到草堆边**之后的对话（旧写法他在 10 格外就开始念）。 */
  'takedown-talk': {
    id: 'takedown-talk',
    lines: [
      {
        text: '等他走近，视线里只有被翻乱的干草堆——草下空荡荡，「老肯」站在堆边，表情有些呆滞。',
      },
      { speaker: '老麦', text: '老肯，找啥呢？' },
      { speaker: '老肯', text: '没……没啥……' },
      { speaker: '老麦', text: '唉呀，你就是疑心病太重。楚公公催得急，咱赶紧传膳去，走吧。' },
    ],
  },
  backdoor: {
    id: 'backdoor',
    lines: [
      { text: '后门从外面闩着。门缝里只有一片白。' },
      { speaker: '周全', text: '得，又是死路。', portraitEmotion: 'awkward' },
    ],
  },
  'stove-loot': {
    id: 'stove-loot',
    lines: STOVE_LINES,
  },
  'gate-repeat': {
    id: 'gate-repeat',
    lines: [{ text: '门还是从外面闩着。推是推不开的。' }],
  },
};
