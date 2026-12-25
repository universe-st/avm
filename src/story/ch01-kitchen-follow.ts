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
   * 2026-12-25 邮件 uid=278：answer1 的收尾旁白已按用户要求删除，`closer` 为空数组；
   * answer2 / answer3 的收尾句照旧保留。
   */
  readonly closer: readonly DialogueLine[];
}

/** 玩家应声：把点中的那个词说出来（老肯的声音、老肯的脸）。 */
export function followAnswerLine(word: FollowAnswerWord): DialogueLine {
  return { speaker: '老肯', text: `${word}。` };
}

/**
 * 一次应答（应声或超时）要播的整段台词：分支台词 + 该段的 `closer`。
 *
 * `closer` 为空时（2026-12-25 邮件 uid=278 删除 answer1 的收尾旁白后）只播该分支
 * 本身的 `reply` / `timeout`，不补空句、不重复上一句；场景只调这一处拼台词。
 */
export function followAnswerOutcomeLines(
  beat: FollowBeat,
  word: FollowAnswerWord | null,
): readonly DialogueLine[] {
  const branch =
    word === null ? beat.timeout : [followAnswerLine(word), ...beat.reply];
  return [...branch, ...beat.closer];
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
    // 2026-12-25 邮件 uid=278：用户要求删除这句收尾旁白，answer1 不再有 closer。
    closer: [],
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
 * 起身：善变刚生效，两人回灶台端起菜（稿本 §4-1）。
 *
 * 2026-12-06 改：这段台词**在灶台边**播——老麦先在草堆边问完「找啥呢」，
 * 两人走回灶台，玩家真端起盘子之后才起这段；善变 60 秒也从这时开始算。
 * 旧写法是玩家还站在草堆边、老麦在十来格外喊「端上你的鸡」，画面和台词对不上。
 *
 * 2026-12-11 邮件 255 第 2 条：「端起盘子」这件事本身不再靠旁白，改成**交互**。
 * 端盘动作与老麦那句「愣着干嘛？端上你的鸡。」都在 `FETCH_FOOD_LINES`（玩家在案台边
 * 按 [E] 时播），这里只剩「端起之后」的话——不然玩家手里已经端着鸡，
 * 老麦还在催他端鸡，台词和画面对不上。
 */
export const FOLLOW_START_LINES: readonly DialogueLine[] = [
  {
    role: 'xiaobai',
    speaker: '小白',
    text: '提示：你现在是他的样子。巡逻和门卫不会拦你。别做「老肯」不会做的事。',
  },
  { text: '你差点没绷住。什么叫「老肯」不会做的事？' },
  {
    text: '老麦抄起旁边那份鳕鱼堡，掂了掂，转身在前头带路。',
  },
];

/**
 * 端菜（2026-12-11 邮件 255 第 2 条）：玩家在案台边按 [E] 端起黄金脆皮鸡时播。
 *
 * 用户原话「在被老麦要求端上鸡时，应该先有一个去灶台那边交互的步骤。不能只靠旁白描述。」
 * 顺序是「老麦催 → 玩家真的端起」，所以催促那句放在这里（端盘之前），
 * 不能留在 `FOLLOW_START_LINES` 里——那时盘子已经在玩家手上。
 */
export const FETCH_FOOD_LINES: readonly DialogueLine[] = [
  { speaker: '老麦', text: '愣着干嘛？端上你的鸡。' },
  { text: '你从案上端起那盘黄金脆皮鸡。油光还在往下滴。' },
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
  // 传膳门外接慈宁宫（指路与落点一致）；预览结束卡的「养心殿待续」不变。
  { role: 'xiaobai', speaker: '小白', text: '身份替换完成。下一站：慈宁宫。' },
  { speaker: '老麦', text: '走。' },
  {
    text: '你顺手抄起落在地上的那份鳕鱼堡——左右手各端一个盘子，学着那副看了一路的滑稽步伐，迈进门外白光。',
  },
];

/**
 * 第四幕老麦走向传膳门的整条路（格坐标，真值在这里）。
 *
 * 场景只把它换成世界坐标（`tileCenter`），**不要在场景里再手写一份路点**：
 * 三个应答点 `(15,20)/(15,15)/(15,10)`、门卫 `(15,8)`、门前 `(15,4)` 都由
 * `followStopAt()` 从这份数据里认出来。2026-12-11 邮件 255 第 1 条的症状
 * （只播了「穿一条开裆裤的时候」「看，飞机」，三处应答全被跳过）就出在
 * 「走位与停点各写一份」的结构上，现在数据合并成一份，`test/ch01-kitchen-follow.test.ts`
 * 逐点断言「每个应答点都在这条路上且顺序不乱」。
 */
export const FOLLOW_PATH_TILES: readonly (readonly [number, number])[] = [
  [15, 36],
  [15, 30],
  [15, 24],
  [15, 20],
  [15, 15],
  [15, 10],
  [15, 8],
  [15, 4],
];

/** 门卫核验的停点（稿本 §4-5）。 */
export const FOLLOW_GUARD_TILE = [15, 8] as const;
/** 门前停步的格子：门画在 rows 0–3，站在 row 4 才是「贴着门」（稿本 §5-1）。 */
export const FOLLOW_GATE_TILE = [15, 4] as const;

/** 老麦在哪个路点上停下来等人（`none` = 直接走过去）。 */
export type FollowStop = 'none' | FollowBeat['id'] | 'guard' | 'gate';

/** 这一格是不是停点——唯一判定，场景只调它，别再自己拼 Map。 */
export function followStopAt(col: number, row: number): FollowStop {
  const beat = FOLLOW_BEATS.find((item) => item.at[0] === col && item.at[1] === row);
  if (beat) return beat.id;
  if (col === FOLLOW_GUARD_TILE[0] && row === FOLLOW_GUARD_TILE[1]) return 'guard';
  if (col === FOLLOW_GATE_TILE[0] && row === FOLLOW_GATE_TILE[1]) return 'gate';
  return 'none';
}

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

/* ------------------------------------------------------------------ *
 * 走位疑心（2026-12-11 邮件 255 第 1 条）
 *
 * 用户原话：「现在变成老肯之后，跟随老麦离开时，只触发了『穿一条开裆裤的时候』
 * 那句和『看，飞机』那两段台词，别的台词都没触发。」
 *
 * 根因是旧判定的三条规则里，有两条会在**正常跟随**时一直加疑心：
 *   ① 「在老麦 2 格内跑」每 2.5 秒 +1 —— 摇杆推满（`running`）就是正常跟随，
 *      玩家越认真贴着他走，疑心涨得越快；
 *   ② 「走到老麦前头 0.75 格」只判瞬时位置、没有持续时间、也没有复位。
 * 两者叠加：正常跟随 7.5 秒疑心就满 3，老麦还没走到第一个应答点 (15,20)
 * 就 `triggerFollowEarly()`，剩下的应答/门卫全被跳过，直接从「你以前从来不这么敷衍我」接。
 *
 * 现在只保留两条**持续型**规则，且都能复位：
 *   - 跟丢：他还在走、你离他 > `FOLLOW_LOST_TILES` 持续 `FOLLOW_LOST_MS`；
 *   - 走到前头：你领先他 > `FOLLOW_AHEAD_TILES` 持续 `FOLLOW_AHEAD_MS`（且横向没偏出这条路）。
 * 老麦站住等人（`wait`）时一律不涨——「他让你跟上来」正是这一段的设计。
 * 贴着走、满摇杆跑、被卡一下绕个路都不再涨疑心。
 * ------------------------------------------------------------------ */

/** 跟丢：离老麦超过这么多格（且他还在走）才开始计时。 */
export const FOLLOW_LOST_TILES = 4.5;
/** 跟丢持续这么久才 +1 疑心（短暂绕路/被怪卡一下不算）。 */
export const FOLLOW_LOST_MS = 2000;
/** 走到老麦前头：领先超过这么多格才开始计时。 */
export const FOLLOW_AHEAD_TILES = 1.5;
/** 领先持续这么久才 +1 疑心（擦过去一下不算）。 */
export const FOLLOW_AHEAD_MS = 1200;
/** 领先还必须在这条走廊的宽度内：横向偏出去 = 绕路/抄近道，不算「走到前头」。 */
export const FOLLOW_AHEAD_LATERAL_TILES = 3;
/**
 * 先「跟到位」过（领先量回到这个值以内）才启用「走到前头」这条规则。
 *
 * 没有这一条，`phase=follow` 预览的起点（玩家 15,36、老麦 15,40）本身就领先 4 格，
 * 老麦一开始走就会白涨 1 点。真实流程里玩家也是先站到队尾、再超过去的。
 */
export const FOLLOW_AHEAD_ARM_TILES = 0.5;
/** 偷袭得手后第一次靠近到这个距离，疑心才开始计（避免刚得手就扣分）。 */
export const FOLLOW_ARM_TILES = 4;

export interface FollowSuspicionState {
  readonly suspicion: number;
  /** 跟丢累计毫秒。 */
  readonly lostMs: number;
  /** 领先累计毫秒。 */
  readonly aheadMs: number;
  /** 已经跟到位过一次（偷袭后第一次进入 4 格内）。 */
  readonly armed: boolean;
  /** 已经站到过队尾（领先量回到 0.5 格以内），「走到前头」才开始计。 */
  readonly behindSeen: boolean;
}

export interface FollowSuspicionInputs {
  /** 玩家脚底（世界像素）。 */
  readonly player: { readonly x: number; readonly y: number };
  /** 老麦脚底（世界像素）。 */
  readonly mai: { readonly x: number; readonly y: number };
  readonly tileSize: number;
  /** 老麦在走（`followPhase === 'walk'`）；他站住等人（`wait`）时疑心一律不涨。 */
  readonly maiWalking: boolean;
  readonly dtMs: number;
}

export const FOLLOW_SUSPICION_INITIAL: FollowSuspicionState = {
  suspicion: 0,
  lostMs: 0,
  aheadMs: 0,
  armed: false,
  behindSeen: false,
};

/**
 * 每帧的疑心归约：场景只喂「玩家在哪、老麦在哪、老麦在不在走、过了多久」。
 *
 * 纯函数（无 Phaser、无计时器），所以「紧跟不涨 / 跟丢 2 秒涨 1 / 回到队尾复位 /
 * 站住等人不涨 / 持续领先才涨」这些规则全部可以单测。
 */
export function nextFollowSuspicion(
  state: FollowSuspicionState,
  inputs: FollowSuspicionInputs,
): FollowSuspicionState {
  const suspicion = Math.max(0, Math.min(FOLLOW_SUSPICION_MAX, state.suspicion));
  const dt = Math.max(0, inputs.dtMs);
  const tile = Math.max(1, inputs.tileSize);
  const distanceTiles = Math.hypot(inputs.player.x - inputs.mai.x, inputs.player.y - inputs.mai.y) / tile;
  // 地图的「前」是 -y：领先量 > 0 = 玩家在老麦北边（更靠近传膳门）。
  const leadTiles = (inputs.mai.y - inputs.player.y) / tile;
  const lateralTiles = Math.abs(inputs.player.x - inputs.mai.x) / tile;

  // 第一次靠近到 4 格内才开始计（刚得手时玩家可能还在草堆边）。
  const armed = state.armed || distanceTiles <= FOLLOW_ARM_TILES;
  const behindSeen = state.behindSeen || leadTiles <= FOLLOW_AHEAD_ARM_TILES;
  if (!armed) return { suspicion, lostMs: 0, aheadMs: 0, armed, behindSeen };
  // 他站住等人：这条路上「停下来等你」是设计的一部分，不算露馅。
  if (!inputs.maiWalking) return { suspicion, lostMs: 0, aheadMs: 0, armed, behindSeen };

  const lost = distanceTiles > FOLLOW_LOST_TILES;
  const ahead =
    !lost &&
    behindSeen &&
    leadTiles > FOLLOW_AHEAD_TILES &&
    lateralTiles <= FOLLOW_AHEAD_LATERAL_TILES;

  let lostMs = lost ? state.lostMs + dt : 0;
  let aheadMs = ahead ? state.aheadMs + dt : 0;
  let next = suspicion;
  if (lostMs >= FOLLOW_LOST_MS) {
    next = addSuspicion(next, 1);
    lostMs = 0;
    aheadMs = 0;
  } else if (aheadMs >= FOLLOW_AHEAD_MS) {
    next = addSuspicion(next, 1);
    aheadMs = 0;
    lostMs = 0;
  }
  return { suspicion: next, lostMs, aheadMs, armed, behindSeen };
}

/**
 * 应答收尾的疑心归约（2026-12-14 A04 补修）。
 *
 * **唯一权威状态 `FollowSuspicionState` 的唯一写入口之一**：应答走这里，
 * 走位走 `nextFollowSuspicion()`，两者都返回新的整份状态。
 *
 * 2026-12-14 之前场景里除了这份状态还有一个独立的 `followSuspicion` 字段：
 * 应答超时只写那个字段，而每帧 `nextFollowSuspicion(state)` 又用状态回写字段
 * ——状态里的 `suspicion` 还是旧值，世界恢复的下一帧就把超时的 +1 冲成 0。
 * 现在不再存在第二份可写计数，所以这里**必须**返回整份状态（含计时器复位），
 * 不要退回「只算一个数字」的写法。
 *
 * 应答点都在停步处（玩家就在老麦身边），所以跟丢/领先的累计毫秒清零；
 * `armed` / `behindSeen` 这类**走位历史保留**——应答不该让玩家重新「再跟到位一次」。
 */
export function applyFollowAnswer(
  state: FollowSuspicionState,
  missed: boolean,
): FollowSuspicionState {
  return {
    ...state,
    suspicion: nextSuspicion(state.suspicion, missed),
    lostMs: 0,
    aheadMs: 0,
  };
}

/** 倒计时显示：`0:47`（只在 HUD 里用，角色嘴里不报数字）。 */
export function formatDisguiseClock(remainingMs: number): string {
  const total = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
