import { CH01_KITCHEN_ASSET_KEYS } from '../assets/keys';
import type { DialogueLine } from './dialogue';

/**
 * 第一章第三节《慈宁宫》开幕剧本（邮件 uid=275，2026-12-21）。
 *
 * 唯一真值：本文件的 `CINING_OPENING_BEATS`（= `CINING_OPENING_LINES` + 演出节拍）。
 * 初稿原文在 `.evidence/email/275/body.txt`；2026-12-21 用户拍板润色：
 * - 旁白统一第二人称「你」（不再在旁白里用第三人称「周全」）；
 * - 台词按审校建议润色（错字、指路与地图一致、词语与称呼统一、接戏补动机）；
 * - 新增周全内心独白「（不成，我这变身坚持不了太久，一会儿就露馅了。）」解释为何拒绝太监带路，
 *   由此多出 1 句（共 28 句）。
 * 舞台指示（「（此时周全为老麦形象）」「（惊叹号气泡）（转身）」「（冷笑，嘲讽）」）不进台词正文，
 * 映射成 `CINING_OPENING_BEATS` 的 actor / cues：
 * - `eunuch-cross`：太监从前方走过；
 * - `approach-pat`：周全自动走上前、轻轻拍背；
 * - `eunuch-turn`：太监头顶惊叹号气泡 + 转身面向主角；
 * - `eunuch-sneer`：冷笑嘲讽的表情气泡；
 * - `revert-stab`：主角变回周全原样、掏出匕首向前一戳（太监受击）；
 * - `transform-eunuch`：白光/善变音效，主角变成太监样子。
 *
 * 纯数据 + 纯函数，不依赖 Phaser：场景只消费 `CINING_OPENING_LINES` / 本文件的节拍选择器。
 * 旁白/动作行（「此时，一个太监从前方走过。」等）走旁白，不挂任何角色立绘，不被误念成角色台词。
 */

/** 主角在开幕各拍的**世界外观**（不是说话人显示名）。 */
export type CiningOpeningActor = 'oldMai' | 'zhou' | 'eunuch';

/** 开幕的六个演出节拍 token（顺序见 `CINING_OPENING_CUE_SEQUENCE`）。 */
export type CiningOpeningCue =
  | 'eunuch-cross'
  | 'approach-pat'
  | 'eunuch-turn'
  | 'eunuch-sneer'
  | 'revert-stab'
  | 'transform-eunuch';

/** 开幕太监 NPC 的状态机（只用于验收快照与测试断言）。 */
export type CiningOpeningNpcState =
  | 'offstage'
  | 'walking'
  | 'stopped'
  | 'approached'
  | 'turned'
  | 'struck'
  | 'gone';

export interface CiningOpeningBeat {
  readonly id: string;
  /** 这一句开始时主角应有的世界外观。 */
  readonly actor: CiningOpeningActor;
  /** 这一句开始时太监 NPC 的状态（节拍 cue 执行后到位）。 */
  readonly npc: CiningOpeningNpcState;
  /** 这一句开始时触发的演出节拍（无台词动作，只演一次）。 */
  readonly cues: readonly CiningOpeningCue[];
  readonly line: DialogueLine;
}

/** 旁白/动作行显式写「旁白」：面板不显示名字、正文走旁白配色、不挂立绘。 */
function narration(text: string, sfx?: string): DialogueLine {
  return sfx === undefined ? { speaker: '旁白', text } : { speaker: '旁白', text, sfx };
}

function zhou(text: string): DialogueLine {
  return { speaker: '周全', text };
}

/**
 * 太监的台词：显示名就是原文的「太监」，但带稳定 `role: 'cining-eunuch'`。
 *
 * 御膳房的巡逻太监显示名也叫「太监」（全局表里显式收脸）；这个 role 让本剧本里的
 * 太监对到 `img.char.portrait.eunuch`（慈宁宫太监专属新立绘，见 ASSET-CREDITS §46），
 * 不破坏御膳房口径。
 */
function eunuch(text: string): DialogueLine {
  return { role: 'cining-eunuch', speaker: '太监', text };
}

/**
 * 开幕演出走位（格坐标，零基；只用于南夹道 [24,70] 开场落点附近）。
 *
 * - 太监沿 row 68 由西向东从主角正前方（北面）走过，停在 [26,68] 面朝东；
 * - 周全从出生点 [24,70] 经 [24,69] 走到 [25,68]（太监背后），面朝东拍背；
 * - 被拍后太监转成面朝西（对着主角）并冒惊叹号气泡。
 * `test/ch01-cining-opening.test.ts` 会逐格核对它们都在真实地图里可站。
 */
export const CINING_OPENING_STAGE = {
  eunuchFrom: [20, 68],
  eunuchStop: [26, 68],
  playerPatSpot: [25, 68],
  playerApproachPath: [
    [24, 69],
    [25, 68],
  ],
  eunuchWalkFacing: 'right',
  eunuchTurnFacing: 'left',
  playerStartFacing: 'up',
  playerPatFacing: 'right',
  /** 太监横穿南夹道（6 格）的时长（毫秒）。 */
  eunuchWalkMs: 1500,
  /** 周全自动走上前（2 格）的时长（毫秒）。 */
  playerApproachMs: 620,
  /** 拍背动作一次起伏的时长（毫秒）。 */
  patMs: 170,
} as const;

/**
 * 28 句 / 拍的完整时间线（顺序即用户剧本顺序，2026-12-21 润色后在拒绝带路前插入 1 句内心独白）。
 *
 * `actor` 在关键拍的变化：0–23（台词进入前）oldMai → 第 24 句（动作行「变回原本模样」）zhou
 * → 第 26 句（「变成太监的样子」）eunuch → 播完收尾恢复 zhou 本体进入自由探索。
 */
export const CINING_OPENING_BEATS: readonly CiningOpeningBeat[] = [
  {
    id: 'arrive',
    actor: 'oldMai',
    npc: 'offstage',
    cues: [],
    line: zhou('得赶紧找到老郑。刚才那两个厨子说得明白——楚公公让他们把膳送到养心殿，老郑就在那儿。可这养心殿……怎么走来着？'),
  },
  {
    id: 'eunuch-cross',
    actor: 'oldMai',
    npc: 'walking',
    cues: ['eunuch-cross'],
    line: narration('这时，一个太监从你前方走过。'),
  },
  {
    id: 'ask-way',
    actor: 'oldMai',
    npc: 'stopped',
    cues: [],
    line: zhou('不如，问问路？'),
  },
  {
    id: 'approach-pat',
    actor: 'oldMai',
    npc: 'approached',
    cues: ['approach-pat'],
    line: narration('你走上前，轻轻拍了拍太监的后背。'),
  },
  {
    id: 'eunuch-ack',
    actor: 'oldMai',
    npc: 'turned',
    cues: ['eunuch-turn'],
    line: eunuch('欸？麦御厨？咱家正要去御膳房寻您，倒在这儿碰上了——省得再跑一趟腿了。'),
  },
  {
    id: 'who-me',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: zhou('找我？'),
  },
  {
    id: 'burger-cola',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: eunuch('可不是嘛。皇上啊，刚啃了俩香辣鸡腿堡，嘴里又干又辣，拍着桌子打发咱家来找您，劳驾您呐，再带两杯快乐水来。'),
  },
  {
    id: 'still-there',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: zhou('那皇上还是在养心殿吗？'),
  },
  {
    id: 'always-there',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: eunuch('是啊。皇上除了上朝，哪天不在那儿？'),
  },
  {
    id: 'forgot-way',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: zhou('那个……这位公公，今儿养心殿那条道，怎么走来着？我这一急，叫御膳房的油烟给熏忘了。您给指个路？'),
  },
  {
    id: 'you-forgot',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: eunuch('您忘了？您一天往养心殿跑十几趟，闭着眼都该摸得着道儿啊。'),
  },
  {
    id: 'busy-memory',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: zhou('我这不是贵人多忘事嘛。'),
  },
  {
    id: 'silence-eunuch',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: eunuch('贵人？哟——麦御厨如今，真拿自个儿当贵人了。'),
  },
  {
    id: 'silence-narration',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: narration('太监直勾勾地盯着你，半晌没吭声。你这才意识到自己说错了话。'),
  },
  {
    id: 'silence-zhou',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: zhou('…………'),
  },
  {
    id: 'noble-forget',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: eunuch('也是。您现在是贵人了，可不得多忘事嘛。走，咱家带您去吧。'),
  },
  {
    id: 'timer-worry',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: zhou('（不成，我这变身坚持不了太久，一会儿就露馅了。）'),
  },
  {
    id: 'cola-cook',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: zhou('不用不用。我这快乐水还得现熬，总不能叫您干等着。您先回去复命，我随后就到。先跟我说说，怎么走吧？'),
  },
  {
    id: 'route-and-hint',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: eunuch('那养心殿啊，打这儿往北，顺着宫墙再往东一绕就到了。不过麦御厨，有句话不知咱家当讲不当讲。'),
  },
  {
    id: 'please-say',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: zhou('您说。'),
  },
  {
    id: 'sneer',
    actor: 'oldMai',
    npc: 'turned',
    cues: ['eunuch-sneer'],
    line: eunuch('这人呐，最怕一朝得宠，就忘了自己几斤几两。大安宫那位爷，可还康健着呢——心里可得掂量掂量，别到时候吃不了兜着走。'),
  },
  {
    id: 'inner-thought',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: zhou('（啥情况？怎么突然阴阳怪气起来了。合着这老麦平时得有多招人恨啊？不对，他这话里有话啊……）'),
  },
  {
    id: 'emperor-father',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: zhou('大安宫那位爷？您说的，可是太上皇吗？'),
  },
  {
    id: 'go-prepare',
    actor: 'oldMai',
    npc: 'turned',
    cues: [],
    line: eunuch('哟——看来您心里门儿清啊，咱家还当您得了新主子的宠，连这茬儿都忘了呢。得了，赶紧去准备那什么……快乐水吧，皇上可得等急了。'),
  },
  {
    id: 'revert-stab',
    actor: 'zhou',
    npc: 'struck',
    cues: ['revert-stab'],
    line: narration('太监哼了一声，转身就要走。你突然变回了原本的模样，掏出匕首狠狠向前一戳。'),
  },
  {
    id: 'eunuch-cry',
    actor: 'zhou',
    npc: 'struck',
    cues: [],
    line: eunuch('哎……哟……喂……'),
  },
  {
    id: 'transform-eunuch',
    actor: 'eunuch',
    npc: 'gone',
    cues: ['transform-eunuch'],
    line: narration('白光一闪，站在原地的已是那太监的模样。', CH01_KITCHEN_ASSET_KEYS.audio.transform),
  },
  {
    id: 'final',
    actor: 'eunuch',
    npc: 'gone',
    cues: [],
    line: { speaker: '周全（太监形态）', text: '养心殿……先得出了这慈宁宫。老郑，你可别出事。' },
  },
];

/** 供 `DialoguePlayer` 直接消费的 28 句台词（文本/说话人/role/sfx 全来自 beats）。 */
export const CINING_OPENING_LINES: readonly DialogueLine[] = CINING_OPENING_BEATS.map(
  (beat) => beat.line,
);

/** 六个演出节拍在整段时间线里的出现顺序（测试守序用）。 */
export const CINING_OPENING_CUE_SEQUENCE: readonly CiningOpeningCue[] = CINING_OPENING_BEATS.flatMap(
  (beat) => beat.cues,
);

/** 某一拍（0 起）的完整数据；越界返回 null。 */
export function openingBeatAt(index: number): CiningOpeningBeat | null {
  if (!Number.isInteger(index) || index < 0 || index >= CINING_OPENING_BEATS.length) return null;
  return CINING_OPENING_BEATS[index] ?? null;
}

/** 这一句开始时主角应有的世界外观（越界 = 收尾后恢复周全本体）。 */
export function openingActorAt(index: number): CiningOpeningActor {
  if (index < 0) return CINING_OPENING_BEATS[0]?.actor ?? 'oldMai';
  if (index >= CINING_OPENING_BEATS.length) return 'zhou';
  return openingBeatAt(index)?.actor ?? 'zhou';
}

/** 这一句开始时触发的演出节拍（没有就是空数组）。 */
export function openingCuesAt(index: number): readonly CiningOpeningCue[] {
  return openingBeatAt(index)?.cues ?? [];
}

/** 这一句开始时太监 NPC 的状态（越界 = 收尾后不在场）。 */
export function openingNpcAt(index: number): CiningOpeningNpcState {
  if (index >= CINING_OPENING_BEATS.length) return 'gone';
  return openingBeatAt(index)?.npc ?? 'offstage';
}

/**
 * 关键句在 `CINING_OPENING_LINES` 里的下标（场景只认这些常量，不手数台词）。
 *
 * - `EUNUCH_CROSS_INDEX`：太监从前方走过；
 * - `APPROACH_PAT_INDEX`：周全走上前拍背；
 * - `EUNUCH_TURN_INDEX`：惊叹号气泡 + 转身；
 * - `EUNUCH_SNEER_INDEX`：冷笑嘲讽表情；
 * - `REVERT_STAB_INDEX`：变回周全 + 匕首刺击；
 * - `TRANSFORM_INDEX`：变成太监样子；
 * - `FINAL_LINE_INDEX`：太监形态的最后一句。
 */
export const CINING_OPENING_INDEXES = {
  eunuchCross: CINING_OPENING_BEATS.findIndex((beat) => beat.cues.includes('eunuch-cross')),
  approachPat: CINING_OPENING_BEATS.findIndex((beat) => beat.cues.includes('approach-pat')),
  eunuchTurn: CINING_OPENING_BEATS.findIndex((beat) => beat.cues.includes('eunuch-turn')),
  eunuchSneer: CINING_OPENING_BEATS.findIndex((beat) => beat.cues.includes('eunuch-sneer')),
  revertStab: CINING_OPENING_BEATS.findIndex((beat) => beat.cues.includes('revert-stab')),
  transform: CINING_OPENING_BEATS.findIndex((beat) => beat.cues.includes('transform-eunuch')),
  finalLine: CINING_OPENING_BEATS.length - 1,
} as const;

// ------------------------------------------------------------------ 进入 / 预览口径

export type CiningOpeningPreviewPhase = 'explore' | 'opening';

/** 预览 `phase` 归一：只认 `opening`，其余（含缺省/未知）仍是原来的自由探索。 */
export function normalizeCiningPreviewPhase(raw: string | null | undefined): CiningOpeningPreviewPhase {
  return raw === 'opening' ? 'opening' : 'explore';
}

export interface CiningOpeningEntryInput {
  /** 舞台预览（`launchStage` / `?stage=`）——绝不写盘。 */
  readonly preview: boolean;
  /** 仅预览有效：`phase=opening` 可反复看开幕。 */
  readonly previewPhase: CiningOpeningPreviewPhase;
  /** 读档进入（`restore` payload）。 */
  readonly restored: boolean;
  /** 战斗返场（`returnData` payload）。 */
  readonly battleReturn: boolean;
  /** 快照里的「已看过开幕」标记。 */
  readonly openingSeen: boolean;
}

/**
 * 是否播放开幕的唯一判定（纯函数）。
 *
 * - 预览：只有 `phase=opening` 才播（可反复看、不写盘）；
 * - 读档 / 战斗返场：一律不播；旧档若 `openingSeen=false`，顺手置真（`skip-mark-seen`），
 *   避免之后从御膳房回程再误触；
 * - 正式首次进入（御膳房 `showDone()` 白闪转入、或旧档停在 `kitchen.done` 且快照无进度）：
 *   `openingSeen=false` 才播；
 * - 任何「再次进入」（已看过、从御膳房回程、标题继续已看过档）：不重播。
 */
export type CiningOpeningEntry = 'play' | 'skip' | 'skip-mark-seen';

export function decideCiningOpeningEntry(input: CiningOpeningEntryInput): CiningOpeningEntry {
  if (input.preview) return input.previewPhase === 'opening' ? 'play' : 'skip';
  if (input.restored || input.battleReturn) return input.openingSeen ? 'skip' : 'skip-mark-seen';
  return input.openingSeen ? 'skip' : 'play';
}
