import { CH01_KITCHEN_ASSET_KEYS } from '../assets/keys';
import type { DialogueLine } from './dialogue';

/**
 * 第一章第二节《御膳房》第四、五幕（跟随 / 看，飞机！）的文案与纯逻辑真值。
 *
 * 蓝本：`reference/刺客与矿工/第003章-疯狂的御膳房.txt` 183–221 行。
 * 稿本：`docs/CH01-KITCHEN-SCRIPT.md` v1.5（2026-12-05）——剧本与实现冲突时以稿本为准。
 *
 * 拆成单独文件的原因：`ch01-kitchen.ts` 只装第一至三幕（门开/草堆），
 * 第四、五幕是「伪装 + 应答 + 疑心 + 大按钮」另一套状态，混在一起会两边都难读。
 *
 * 说话人规则（伪装期，稿本 §4.3）：
 * - 玩家说出口的话挂「老肯」/「老麦」——屏幕上就应该是这张脸；
 * - 玩家的内心吐槽走旁白（无 speaker）——绝不挂周全本人的立绘；
 * - 老麦/老肯没有情绪差分，别写 `portraitEmotion`。
 */

/** 敷衍三连：三个按钮永远是这三个词。 */
export type FollowAnswerWord = '嗯' | '不错' | '对头';

export const FOLLOW_ANSWER_WORDS: readonly FollowAnswerWord[] = ['嗯', '不错', '对头'];

/** 疑心满 3 点：老麦提前停步，直接进第五幕。 */
export const FOLLOW_SUSPICION_MAX = 3;

/** 每次应答的思考窗口（毫秒）。超时算没接话，疑心 +1。 */
export const FOLLOW_ANSWER_WINDOW_MS = 2500;

/**
 * 善变时限（稿本第四幕「时限规则」）。
 *
 * 台词一律虚指「一段时间」，不报数字；实机基础 60 秒 + HUD 倒计时徽章。
 * 计时只随世界推进走：对话、选项窗口、演出冻结期间自动暂停（否则读台词的时间会把时限吃掉）。
 * 每次「解离 + 善变」成功都刷新重计：变成老麦后重计 60 秒，出门只需几秒。
 */
export const FOLLOW_DISGUISE_MS = 60_000;
/** 倒计时进入红区的阈值。 */
export const FOLLOW_DISGUISE_RED_MS = 10_000;

/** 第一次「看，飞机！」窗口，以及错过一次后的补问窗口。 */
export const FLIGHT_WINDOW_MS = 5000;
export const FLIGHT_SECOND_WINDOW_MS = 3000;

export interface FollowBeat {
  readonly id: 'answer1' | 'answer2' | 'answer3';
  /** 触发瓦片（老麦走到这里就停下来发问）。 */
  readonly at: readonly [number, number];
  readonly ask: DialogueLine;
  /** 应声之后老麦的接话（玩家点中的那个词由场景补在前面）。 */
  readonly reply: readonly DialogueLine[];
  /** 超时（没接话）时老麦的反应。 */
  readonly timeout: readonly DialogueLine[];
  /**
   * 收尾句：**应答与超时两条分支都播**（稿本 §4-2 的约定）。
   * 不是分支专属台词，别塞进 `reply` / `timeout` 里。
   */
  readonly closer: readonly DialogueLine[];
}

/** 玩家应声：把点中的那个词说出来（老肯的声音、老肯的脸）。 */
export function followAnswerLine(word: FollowAnswerWord): DialogueLine {
  return { speaker: '老肯', text: `${word}。` };
}

/**
 * 三处应答（稿本 §4-2/3/4）。
 *
 * 三个词都算应声，随便点哪个都行；只有超时才算没接（旧实现按三题各一个「正解」，已废弃）。
 */
export const FOLLOW_BEATS: readonly FollowBeat[] = [
  {
    id: 'answer1',
    at: [15, 20],
    ask: { speaker: '老麦', text: '老肯，你说这新皇上，是不是比太上皇强？' },
    reply: [{ speaker: '老麦', text: '是吧！我就说。这新皇上啊，至少懂得吃。' }],
    timeout: [{ speaker: '老麦', text: '老肯？问你话呢。' }],
    closer: [{ text: '你根本没见过那两位。你只见过一个会脸红、会馋炸鸡的郑卿。' }],
  },
  {
    id: 'answer2',
    at: [15, 15],
    ask: { speaker: '老麦', text: '你说咱俩这回，是不是真发达了？' },
    reply: [{ speaker: '老麦', text: '那可不！楚公公都喊咱一声「麦爷」了！' }],
    timeout: [{ speaker: '老麦', text: '老肯，你今天怎么老走神？' }],
    closer: [{ text: '你在心里数着时间。' }],
  },
  {
    id: 'answer3',
    at: [15, 10],
    ask: { speaker: '老麦', text: '楚公公催这么急，是不是又要赏咱？' },
    reply: [{ speaker: '老麦', text: '嘿嘿，我就知道。跟着我，亏不了你。' }],
    timeout: [{ speaker: '老麦', text: '……你以前不这么说话的。' }],
    closer: [
      {
        role: 'xiaobai',
        speaker: '小白',
        text: '提醒：前方三十步有矿工单位。它比对的是梦域身份，不是脸。',
      },
    ],
  },
];

/**
 * 起身：善变刚生效，两人回到灶台端起菜（稿本 §4-1）。
 *
 * 2026-12-06 改：这段台词**在灶台边**播——老麦先在草堆边问完「找啥呢」，
 * 两人走回灶台，玩家真端起盘子之后才起这段；善变 60 秒也从这时开始算。
 * 旧写法是玩家还站在草堆边、老麦在十来格外喊「端上你的鸡」，画面和台词对不上。
 */
export const FOLLOW_START_LINES: readonly DialogueLine[] = [
  {
    role: 'xiaobai',
    speaker: '小白',
    text: '提示：你现在是他的样子。巡逻和门卫不会拦你。别做「老肯」不会做的事。',
  },
  { speaker: '老麦', text: '愣着干嘛？端上你的鸡。' },
  { text: '你差点没绷住。什么叫「老肯」不会做的事？' },
  {
    text: '你从案上端起那盘黄金脆皮鸡；老麦抄起旁边那份鳕鱼堡，掂了掂，转身在前头带路。',
  },
];

/**
 * 门卫核验（稿本 §4-5）：先让红光停两秒吊住紧张，再由小白点破「善变连身份一起变」。
 *
 * 2026-12-06 邮件 244 起门卫**不在场景里出场**（用户原话「禁军突然在这个点出现了，不需要，删除」）：
 * 红光改成从传膳门底缝里扫出来，说话的是门外的门卫——玩家看不见人，只看见光与门。
 */
export const FOLLOW_GUARD_LINES: readonly DialogueLine[] = [
  { text: '传膳门底缝里透出一道红光，扫过来，在「老肯」脸上停了两秒。' },
  { speaker: '矿工', text: '身份核验。御厨·老肯。' },
  { speaker: '矿工', text: '通过。' },
  { speaker: '老麦', text: '走啊，跟它较什么劲。' },
  { text: '……这脸还真好用。' },
  {
    role: 'xiaobai',
    speaker: '小白',
    text: '说明：善变改写的是梦域身份。在它的核验里，你就是御厨·老肯本人。',
  },
];

/**
 * 第五幕停步（稿本 §5-1）。
 *
 * 疑心 0 版是「你今天，怎么这么顺着我？」；应答阶段出现过超时（疑心 ≥ 1）就换成
 * 「你今天，怎么魂不守舍的？」——一个没顺着他的人，被指责「顺着我」不成立。
 * 疑心满提前进场（§4-6）不播这一组，从「你以前从来不这么敷衍我」起。
 */
export function flightArrivalLines(suspicion: number, early = false): readonly DialogueLine[] {
  const lead: readonly DialogueLine[] = [
    { speaker: '老麦', text: '老肯。' },
    { speaker: '老肯', text: '嗯？' },
    {
      speaker: '老麦',
      text:
        suspicion >= 1
          ? '你今天，怎么魂不守舍的？'
          : '你今天，怎么这么顺着我？',
    },
    { speaker: '老麦', text: '你变了。' },
    { speaker: '老肯', text: '啊？什么……' },
  ];
  const tail: readonly DialogueLine[] = [
    {
      speaker: '老麦',
      text: '你以前从来不这么敷衍我。怎么了？受皇上恩宠了，看不上过去弟兄了？',
    },
    { speaker: '老麦', text: '想当初咱俩穿一条开裆裤的时候……' },
    { text: '你差点笑出声。这家伙脑子里是不是缺根弦？' },
    { text: '不如试试？' },
  ];
  // 提前进场：跳过开头那组（老肯。/嗯？/今天怎么……/你变了。/啊？什么……），从「你以前」接。
  if (early) return tail;
  // 正常到门前：先给一个「门还合着」的画面，再让老麦开口。
  return [{ text: '门还合着，门缝里没有光。' }, ...lead, ...tail];
}

/** 错过第一次「看，飞机！」：老麦起疑，但还给一次。 */
export const FLIGHT_MISS_LINE: DialogueLine = { speaker: '老麦', text: '你手抖什么？' };

/** 按下「看，飞机！」之后的接话（稿本 §5-2）。 */
export const FLIGHT_WIN_LINES: readonly DialogueLine[] = [
  { speaker: '老肯', text: '看，飞机！' },
  { speaker: '老麦', text: '飞鸡？什么鸡？' },
];

/**
 * 得手：老麦化光，善变成他（稿本 §5-2）。
 *
 * `FLIGHT_KILL_TRANSFORM_INDEX` 是「立绘从老肯换成老麦」的那一拍：
 * 这句话本身是旁白（画面演变化），**不换脸**；下一句老麦开口时原地 soft 换成老麦，
 * 不播入场滑入（场景按这个下标处理，别在场景里数台词）。
 */
export const FLIGHT_KILL_TRANSFORM_INDEX = 3;

export const FLIGHT_KILL_LINES: readonly DialogueLine[] = [
  { text: '他转头望天的一瞬，你的匕首从他腰侧没入。' },
  { speaker: '老麦', text: '你不是老肯……你是谁……' },
  { speaker: '老肯', text: '我，就是你啊。' },
  { text: '他的全身开始变化：脸变白、鼻子变红、眉毛翘起、头发成红色卷发——活脱脱是老麦。' },
  { speaker: '老麦', text: '蠢货，这种千年老梗也能中。' },
  { speaker: '老麦', text: '刚好，时间快到了。' },
  { text: '你弯腰捡起那块黄金脆皮鸡，用袖子擦了擦，放回盘子。' },
];

/** 出门：门卫放行（稿本 §5-3）。 */
export const FLIGHT_EXIT_LINES: readonly DialogueLine[] = [
  {
    text: '传膳门的门闩响了一声，门从外面被拉开——矿工门卫站在门外，抬手敬礼。',
    sfx: CH01_KITCHEN_ASSET_KEYS.audio.door,
  },
  { speaker: '矿工', text: '御厨·老麦。传膳放行。' },
  { text: '它不点人头。核验里有「老麦」，这趟传膳就算齐了。' },
  { role: 'xiaobai', speaker: '小白', text: '身份替换完成。下一站：养心殿。' },
  { speaker: '老麦', text: '走。' },
  {
    text: '你顺手抄起落在地上的那份鳕鱼堡——左右手各端一个盘子，学着那副看了一路的滑稽步伐，迈进门外白光。',
  },
];

/**
 * 疑心归约：没接话 +1，接上不加，封顶 `FOLLOW_SUSPICION_MAX`。
 *
 * 纯函数，场景只把返回值写回去；不要在场景里写 `if (missed) suspicion++`。
 */
export function nextSuspicion(current: number, missed: boolean): number {
  if (!missed) return Math.max(0, Math.min(FOLLOW_SUSPICION_MAX, current));
  return addSuspicion(current, 1);
}

/** 跟丢 / 在老麦身边跑这类「再加一点疑心」的统一入口。 */
export function addSuspicion(current: number, amount = 1): number {
  return Math.max(0, Math.min(FOLLOW_SUSPICION_MAX, current + Math.max(0, amount)));
}

/** 疑心满了没有：满了就直接跳过剩余路点，进第五幕。 */
export function followTurnsEarly(suspicion: number): boolean {
  return suspicion >= FOLLOW_SUSPICION_MAX;
}

/** 倒计时显示：`0:47`（只在 HUD 里用，角色嘴里不报数字）。 */
export function formatDisguiseClock(remainingMs: number): string {
  const total = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
