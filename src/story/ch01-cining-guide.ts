import { areCiningLionsAligned } from '../map/core/cining-puzzle';
import { CINING_FLOWER_ID } from '../map/core/cining-enemy-roles';
import { CINING_POINTS } from '../map/rooms/ch01-cining';
import type { MapPoint } from '../map/types';
import type { DialogueLine, PortraitEmotion } from './dialogue';

/**
 * 第一章第三节《慈宁宫》· 后续解谜引导剧本的唯一真值（2026-12-25 定稿）。
 *
 * 稿本：`docs/CH01-CINING-PUZZLE-SCRIPT.md`（G1 → G2-GO → G2–G8 + 西线补救 + 桥上观景 G4-V
 * + 开局左右分支阻止短句）。
 * 接在现行 28 句开幕（`src/story/ch01-cining-opening.ts`）之后，开幕不动。
 *
 * 口径：
 * - 白雾/扇形视野只是视野表现，不是剧情设定：涉及视野、记忆、警觉等规则说明一律写
 *   `systemNote: true` 的黄色系统行（G1 全段、G8 末句），不写进旁白或角色台词；
 * - 每段自动触发的引导只播一次（`CiningState.guidesSeen`，随周目/存档/战斗 carry 持久化）；
 * - G4-V 桥上观景是可重复的彩蛋交互，不写 `guidesSeen`，不改任何机关状态；
 * - 开局顺序（邮件 uid=282）：G1 之后先在 `g2go` 让玩家「到前面看看」，G2 播完之前左右分支
 *   由场景拦回并用 `forwardBlock` 逐字说「先到前面看看吧。」（每次重新尝试都会再拦，不写
 *   `guidesSeen`）；到达池心石堤入口（CINING_G2_VIEW）才播 G2，播完（或旧档已有左右线进度）
 *   才放行左右两院；
 * - 本文件只放纯数据与纯函数（无 Phaser、无存档），场景只消费选段结果。
 */

/** 可持久化的引导节点 id（每段只播一次；G4-V 观景不在此列）。 */
export const CINING_GUIDE_IDS = [
  'g1',
  'g2go',
  'g2',
  'g3w',
  'g3wr',
  'g4w',
  'g3e',
  'g3eKey',
  'g4e',
  'g5',
  'g6',
  'g7',
  'g8',
] as const;

export type CiningGuideId = (typeof CINING_GUIDE_IDS)[number];

/** 运行时段落标签：持久化节点 + 可重复的观景彩蛋 + 不写进度的开局分支阻止短句。 */
export type CiningGuideRuntimeTag = CiningGuideId | 'observe' | 'forwardBlock';

/** 桥上「观景」交互（G4-V）：动作名、桥面中段锚点格、触发半径（格）。 */
export const CINING_OBSERVE_LABEL = '观景';
export const CINING_OBSERVE_TILES = {
  west: [19, 43],
  east: [29, 43],
} as const satisfies Readonly<Record<'west' | 'east', readonly [number, number]>>;
export const CINING_OBSERVE_RADIUS_TILES = 1.2;

/** 观景所需机关状态子集（只读）。 */
export type CiningObserveState = Readonly<{
  westDoor: boolean;
  eastDoor: boolean;
  westBridge: boolean;
  eastBridge: boolean;
}>;

/**
 * 当前位置是否在可用的「观景」交互点上：对应半桥已浮起可走（门开 + 桥升），
 * 且脚底距该桥桥面中段 ≤ 1.2 格。西桥优先，其次东桥。
 */
export function ciningObservationSpot(
  feet: MapPoint,
  tileSize: number,
  origin: MapPoint,
  state: CiningObserveState,
): { readonly side: 'west' | 'east'; readonly at: MapPoint } | null {
  const center = (tile: readonly [number, number]): MapPoint => ({
    x: origin.x + (tile[0] + 0.5) * tileSize,
    y: origin.y + (tile[1] + 0.5) * tileSize,
  });
  const radius = tileSize * CINING_OBSERVE_RADIUS_TILES;
  if (state.westDoor && state.westBridge) {
    const at = center(CINING_OBSERVE_TILES.west);
    if (Math.hypot(at.x - feet.x, at.y - feet.y) <= radius) return { side: 'west', at };
  }
  if (state.eastDoor && state.eastBridge) {
    const at = center(CINING_OBSERVE_TILES.east);
    if (Math.hypot(at.x - feet.x, at.y - feet.y) <= radius) return { side: 'east', at };
  }
  return null;
}

function narration(text: string): DialogueLine {
  return { speaker: '旁白', text };
}

function zhou(text: string, portraitEmotion?: PortraitEmotion): DialogueLine {
  return portraitEmotion === undefined
    ? { speaker: '周全', text }
    : { speaker: '周全', text, portraitEmotion };
}

function xiaobai(text: string, portraitEmotion?: PortraitEmotion): DialogueLine {
  return portraitEmotion === undefined
    ? { speaker: '小白', role: 'xiaobai', text }
    : { speaker: '小白', role: 'xiaobai', text, portraitEmotion };
}

/** 黄色系统提示行（`systemNote` 表现型行 cue：不显示名字、系统黄、不挂立绘）。 */
function systemNote(text: string): DialogueLine {
  return { speaker: '系统', systemNote: true, text };
}

/**
 * 开局「先到前面看看」阶段（邮件 uid=282）：
 * - G2 尚未播完且没有任何左右线进度时，HUD 目标行固定显示 `CINING_FORWARD_OBJECTIVE`；
 * - 玩家试图拐进西/东分支时，周全的阻止台词逐字为 `CINING_FORWARD_LINE`（只有这一句）；
 * - 到达桥前（`CINING_G2_VIEW`）播 G2，播完放行左右两院。
 */
export const CINING_FORWARD_OBJECTIVE = '到前面看看';
export const CINING_FORWARD_LINE = '先到前面看看吧。';

/** 各段台词。键名与稿本 G 编号一一对应；桥段分「先完成 / 后完成」两套变体。 */
export const CINING_GUIDE_SCRIPTS = {
  /** G1 · 南夹道起步（全段黄色系统提示，2026-12-25 用户拍板：白雾是视野表现，不是剧情）。 */
  g1: [
    systemNote('你只能看清面朝方向的扇形视野；走过的地方会留在探索记忆里，回头仍可辨认。'),
    systemNote('前方有梦域幻影与伪装矿工巡逻。被目光盯满警觉会被逐出梦域——贴近墙体潜行，或从背后用「解」，可以避开视线。'),
    systemNote('靠近可交互物时，底部交互键会亮起；潜行键只在墙边或潜行中显示。'),
  ],
  /**
   * G2-GO · 南岸岔口 · 先到前面看看（邮件 uid=282 新增，2026-12-26）：
   * G1 之后、走出南夹道踏入南岸三岔（row <= 57）即播；只指路、不剧透池子后面是什么。
   * 播完之后 HUD 目标行仍是「到前面看看」，直到 G2 在桥前触发。
   */
  g2go: [
    zhou('可算走出夹道了。前面一片水光……先到前面看看。', 'frown'),
    xiaobai('建议：先沿中央青砖路直行，确认前方的情况。左右两侧的岔路，等看清前面再作打算。', 'thinking'),
  ],
  /** G2 · 断桥池与双闩门。 */
  g2: [
    zhou('啧，刚才那一下变身散得也太快了……行吧，先按那太监说的往北摸摸看。', 'awkward'),
    narration('青砖路笔直延伸到池心石台，到头却撞上两扇紧闭的朱门，门上横着两道沉甸甸的门闩。'),
    narration('池心台左右两截石桥断在水边，几尾锦鲤贴着水面游过；往水底细看，水面下竟隐约沉着两段完整的白玉桥身。'),
    zhou('等等——桥怎么沉水里了？这皇宫里的人平时都怎么过这池子的，憋气游过去？', 'shocked'),
    xiaobai('否定。桥体与双闩的梦域结构相连，只是被左右两院的机关压在了水面之下。'),
    zhou('左右两院？我看看地砖……', 'frown'),
    narration('你低头扫过南岸三岔的地面——花瓣一路朝西边月门飘去，东边青砖上则连着细碎的铜钉纹路。'),
    xiaobai('结论：想推开北面这道双闩门，必须先从西、东两院把两段桥都升起来。先去哪一边，由你决定。', 'thinking'),
    zhou('两边都得跑一趟啊……行，那我就挑一边先钻进去瞧瞧。'),
  ],
  /** G3-W · 西花院 · 缺角金花与铜镜（首次照镜验身被拒）。 */
  g3w: [
    narration('花门紧闭，门扇正中嵌着一面铜镜，镜框上浮雕着一朵五瓣花——唯独右上角那一瓣是空的。'),
    zhou('怪了，门上没锁眼，倒镶了面镜子……照一下就想让我过？', 'frown'),
    xiaobai('分析：这面镜子检验的是「身份」，不是钥匙。看镜面上的五瓣花纹——右上角缺了一瓣。'),
    zhou('缺一瓣的花……（院子里来回晃悠的太监不止一个，莫非有人身上带着这个记号？）'),
    xiaobai('提示：找到与镜纹对应的目标，趁其背身用「解」取得身份，在伪装消散前回到镜前照镜。'),
    zhou('十秒钟冲回门前照镜子？行，我先瞅清楚哪位公公帽子上别着那朵缺角金花，再找个死角下手。'),
  ],
  /** G3-W-R · 西线补救 · 漏窗重映与重刷（掌花太监已清除、花门仍关且未在伪装）。 */
  g3wr: [
    zhou('坏了，变身时间没赶上……人也让我给捅没了，这下门岂不是卡死了？', 'awkward'),
    xiaobai('不必惊慌。这个身份节点在梦域里很快会重新凝实——大约半分钟，他就会重新回到西花院巡逻。'),
    xiaobai('补充：等不及的话，落花砖旁那扇漏窗还留着他的残影。靠近漏窗可以重映他最后那几步，一样能从背后取到身份。'),
    zhou('还能「回放」再捅一次？行啊老郑，你这梦还挺人性化。', 'happy'),
  ],
  /** G4-W · 西岸石花 · 浮桥初现（先完成西院）。 */
  g4wFirst: [
    narration('石雕莲花应声下沉半寸。水面咕嘟冒泡，那截沉在水底的汉白玉石桥缓缓浮出水面，正好搭回池心石台。'),
    narration('远处传来「咔嗒」一声闷响——北面双闩门的左侧门闩缩进了门框。'),
    zhou('成了！桥真浮上来了，左边的门闩也松了。', 'happy'),
    xiaobai('确认：西侧通道已接通。北门还有右侧一道门闩未开，接下来需要前往东石院。'),
    zhou('抄新浮起来的桥回池心，正好省得绕远路。走，去东边看看。'),
  ],
  /** G4-W · 后完成西院（东半桥已升起）：只有一句旁白，紧接 G5。 */
  g4wSecond: [
    narration('石雕莲花应声下沉，西侧石桥破水而出，与对岸的半桥隔着池心石台遥遥连成一线。'),
  ],
  /** G3-E · 东石院 · 枯海棠与双齿锁（首次无钥开锁）。 */
  g3e: [
    narration('铃门上挂着一只沉甸甸的铜锁，锁孔里刻着两道对称的缺齿；门旁不远处，一名金吾卫正冷冷盯着这边。'),
    zhou('西边讲刷脸，东边倒老实，直接上锁。两道齿的铜锁……钥匙肯定在院里谁身上揣着吧？', 'frown'),
    xiaobai('检测结果：东石院巡逻的金吾卫不止一人，但只有一名腰间挂着双齿铜钥——其余守卫只有普通腰牌。'),
    zhou('那我可得认准了再下手。要么绕到叠石后面偷袭，要么干脆硬碰硬把他放倒抢过来。'),
    xiaobai('提醒：若从背后解离他，铜钥会落在地上，别忘了拾取；若正面交战获胜，我会直接替你收进机关记录。'),
    zhou('行，顺便还能借他这身金吾卫的皮，大摇大摆走到门前开锁。'),
  ],
  /** G3-E 分支 B · 未查门就先拿到双齿铜钥（兜底短段）。 */
  g3eKey: [
    narration('一只带着两道齿纹的青铜钥匙落入手心，沉甸甸的，还连着半枚哑掉的小铜铃。'),
    zhou('哟，这金吾卫身上还真藏着好东西——双齿铜钥？', 'happy'),
    xiaobai('匹配成功：此钥匙对应东院北侧铃门的双齿锁孔。带上它去开门即可。'),
    zhou('得嘞，省了半天猜谜，直奔铃门。'),
  ],
  /** G4-E · 东岸古钟 · 摇铃起桥（先完成东院）。 */
  g4eFirst: [
    narration('古钟轻荡，浑厚的钟声贴着水面荡开。水底的东半石桥缓缓浮起，稳稳接在了池心石台东侧。'),
    narration('池心北面传来一声沉闷的机括响，双闩门的右侧门闩向里缩了回去。'),
    zhou('摇一下钟桥就起来了，右边门闩也开了。', 'happy'),
    xiaobai('确认：东侧通道已接通。北门左侧门闩仍锁着，接下来需要前往西花院。'),
    zhou('直接踩新桥回池心，去西边会会那群太监。'),
  ],
  /** G4-E · 后完成东院（西半桥已升起）：只有一句旁白，紧接 G5。 */
  g4eSecond: [
    narration('浑厚的钟声掠过水面，东侧石桥破水升起，东西两半汉白玉桥终于接成了完整一线。'),
  ],
  /** G4-V · 桥上观景（可重复的彩蛋交互，不写进度）。 */
  observe: [
    zhou('瞧这池里的鱼，游来游去，多快活啊。', 'happy'),
    xiaobai('否定。无论在梦域还是现实，你都无法共享鱼的主观体验，因此不能判定鱼是否具备「快乐」的情感。建议：专注于任务，不要偷懒。'),
    zhou('喂……我就摸会儿鱼，你至于吗？再说了，你又不是我，你怎么知道我不知道？', 'awkward'),
    xiaobai('地球历史与哲学资料库中，对此问题有标准回答。', 'thinking'),
    zhou('算了……不跟这家伙计较。', 'frown'),
  ],
  /**
   * 开局左右分支阻止短句（运行时段落 `forwardBlock`，可重复、不写 `guidesSeen`）：
   * 玩家在 G2 之前试图拐进西/东分支时，周全逐字只说这一句。
   */
  forwardBlock: [zhou(CINING_FORWARD_LINE, 'frown')],
  /** G5 · 双桥合拢 · 双闩缩回。 */
  g5: [
    narration('两声厚重的门闩滑响先后落地。池心石台北侧那两扇朱门缓缓向内敞开，露出门后空阔的露台。'),
    zhou('两边凑齐了，双闩门自己开了！', 'happy'),
    xiaobai('确认：前方为慈宁宫前庭。巡逻强度尚未清空，通过露台时注意两侧视线。'),
    zhou('行，离走出这慈宁宫又近一步。老郑，再撑一会儿，我马上就过去。'),
  ],
  /** G6 · 四狮水庭 · 折墙与引水。 */
  g6: [
    narration('绕过一道错开的折墙，外头的巡逻脚步声顿时隔远了。四方露台正中围着一口水池，四角各蹲着一尊石狮。'),
    narration('每座狮座底下都刻着水槽，西北角那尊石狮嘴里还挂着细水，却偏偏滴在截断槽上，白白断了流。'),
    zhou('前面那道折墙倒是清净，巡逻绕不进来。可北面拱门又关着……难道得摆弄这四头狮子？', 'frown'),
    xiaobai('观察基座。每尊石狮都可以顺时针转动九十度，底座伸出的长水槽通向下一尊石狮脚下的石钵。', 'thinking'),
    zhou('懂了——让四头狮子排着队互相喂水，绕着水池连成一个整圈对吧？'),
    xiaobai('比喻不够严谨，但方向正确。水路首尾接通时，北拱门的机括应当就会松开。'),
    zhou('这回总算不用躲着人干活了，慢慢转就是。'),
  ],
  /** G7 · 水路贯通 · 北拱门开（四狮全对齐）。 */
  g7: [
    narration('最后一股清流汇入石钵，四段水槽瞬间贯通，四尊石狮发出低沉的机括咬合声，稳稳定住不动。'),
    narration('庭北那座紧闭的石拱门随之轰然敞开，门后露出一道幽深的殿后夹道。'),
    zhou('开了开了！四头狮子都锁死了，总算能往北出去了。', 'happy'),
    xiaobai('路径已通。穿过北拱门，顺着殿后夹道即可抵达出口。'),
    zhou('赶紧走，别让老郑在养心殿里又整出什么幺蛾子。'),
  ],
  /** G8 · 殿后夹道 · 坤宁宫门前（终局收尾，首查北出口时触发）。 */
  g8: [
    narration('你走到夹道尽头的宫门前，抬头望去，匾额上赫然写着三个金字——「坤宁宫」。'),
    zhou('等等……坤宁宫？！不对啊，门口那太监明明说往北走就能绕去养心殿，怎么绕进皇后娘娘的院子门口了？', 'shocked'),
    xiaobai('核对完毕。梦主的宫廷认知本就是碎片拼接的，慈宁宫往北先接上了坤宁宫，养心殿还在更里头。', 'thinking'),
    zhou('合着老郑平时历史课也没好好听，故宫地图全靠自己瞎拼的……', 'frown'),
    zhou('不过话说回来，刚进门那太监阴阳怪气提了一嘴「大安宫那位爷」。大安宫，不是唐高祖李渊在玄武门之变后退居的地方吗？这老郑真拿着唐太宗的剧本？', 'frown'),
    xiaobai('梦域里会出现梦主与梦域核心相关的记忆，无论这记忆来自经历、见闻还是知识。'),
    zhou('梦域核心？那是什么？'),
    xiaobai('梦域的核心，是人类盘踞于脑海中的追求。例如这个梦境，它的核心是「权力」。'),
    zhou('权……权力？他……年纪跟我差不多大，怎么会追求这种东西？', 'shocked'),
    xiaobai('不知道。'),
    systemNote('坤宁宫暂未开放。慈宁宫已探索完成，你仍可在宫苑中自由折返，或从南门洞返回御膳房。'),
  ],
} as const satisfies Readonly<Record<string, readonly DialogueLine[]>>;

/** 触发判定只看这些字段（结构类型；`CiningState` 直接满足）。 */
export interface CiningGuideState {
  readonly westDoor: boolean;
  readonly eastDoor: boolean;
  readonly westBridge: boolean;
  readonly eastBridge: boolean;
  readonly northOpen: boolean;
  readonly completed: boolean;
  readonly hasKey: boolean;
  readonly lions: readonly number[];
  readonly cleared: readonly string[];
  readonly guidesSeen: readonly string[];
}

/** 玩家所在格（零基 `[列,行]` 的具名对象）。 */
export interface CiningGuideTile {
  readonly col: number;
  readonly row: number;
}

/** 一段可播放的引导：主 id、播完要写入 `guidesSeen` 的标记、逐句台词。 */
export interface CiningGuidePlan {
  readonly id: CiningGuideId;
  readonly marks: readonly CiningGuideId[];
  readonly lines: readonly DialogueLine[];
}

export function hasCiningGuideSeen(
  state: Pick<CiningGuideState, 'guidesSeen'>,
  id: CiningGuideId,
): boolean {
  return state.guidesSeen.includes(id);
}

/**
 * 桥座升起后的引导选段（G4-W / G4-E，含第二座桥顺带播 G5）。
 *
 * - 先完成的一侧（另一侧桥未升起）：播「先完成」变体；
 * - 后完成的一侧（另一侧已升起）：播「后完成」变体并紧接 G5（若 G5 尚未播过）；
 * - 同一侧只播一次；已是 `guidesSeen` 的直接返回 null。
 */
export function ciningBridgeRaisePlan(
  side: 'west' | 'east',
  state: CiningGuideState,
): CiningGuidePlan | null {
  const seen = (id: CiningGuideId): boolean => state.guidesSeen.includes(id);
  const west = side === 'west';
  const ownId: CiningGuideId = west ? 'g4w' : 'g4e';
  if (seen(ownId)) return null;
  const ownRaised = west ? state.westDoor && state.westBridge : state.eastDoor && state.eastBridge;
  if (!ownRaised) return null;
  const otherRaised = west ? state.eastDoor && state.eastBridge : state.westDoor && state.westBridge;
  const first = west ? CINING_GUIDE_SCRIPTS.g4wFirst : CINING_GUIDE_SCRIPTS.g4eFirst;
  const second = west ? CINING_GUIDE_SCRIPTS.g4wSecond : CINING_GUIDE_SCRIPTS.g4eSecond;
  if (!otherRaised) return { id: ownId, marks: [ownId], lines: first };
  if (seen('g5')) return { id: ownId, marks: [ownId], lines: second };
  return { id: ownId, marks: [ownId, 'g5'], lines: [...second, ...CINING_GUIDE_SCRIPTS.g5] };
}

/** 四狮水庭的内庭范围（稿本 G6：`cols 17..31, rows 17..28`）。 */
function inLionCourt(tile: CiningGuideTile): boolean {
  return tile.col >= 17 && tile.col <= 31 && tile.row >= 17 && tile.row <= 28;
}

/** 西线补救：玩家是否在漏窗或花门铜镜附近（格距离）。 */
export function nearCiningEchoSpot(tile: CiningGuideTile): boolean {
  const echo = CINING_POINTS.echo;
  const mirror = CINING_POINTS.mirror;
  const d = (p: readonly [number, number]): number => Math.hypot(tile.col - p[0], tile.row - p[1]);
  return d(echo) <= 2.5 || d(mirror) <= 2.0;
}

/**
 * G2 · 断桥池与双闩门的触发区（2026-12-26 邮件 uid=282 改版）：
 * 旧口径（uid=277）是 `cols 16..32 × rows 42..46`，玩家可以绕过池子先去西/东院解谜，
 * 回来走到这里才补播 G2，顺序颠倒。现在 G2 是「沿中央通道一路往前、踏上池心石堤入口」的
 * 到达触发：**闭区间 `cols 23..25 × rows 45..47`**——南岸三岔往上只能从 cols 23–25 的
 * 石堤口进入池心，一脚踏上 `[23..25, 47]` 就播；两侧沉桥与水面的其它格不再触发。
 *
 * 只改触发位置；仍是每帧收敛、只播一次、写 `guidesSeen` 的常驻触发口径。
 */
export const CINING_G2_VIEW = {
  colMin: 23,
  colMax: 25,
  rowMin: 45,
  rowMax: 47,
} as const;

/** 玩家所在格是否已走到池心石堤入口 / 桥前（G2 触发判定，纯函数）。 */
export function atCiningBridgeApproach(tile: CiningGuideTile): boolean {
  return tile.col >= CINING_G2_VIEW.colMin
    && tile.col <= CINING_G2_VIEW.colMax
    && tile.row >= CINING_G2_VIEW.rowMin
    && tile.row <= CINING_G2_VIEW.rowMax;
}

/**
 * uid=277 的旧名，保留为 `atCiningBridgeApproach` 的别名（调用方与旧测试不必改名）。
 * 注意 uid=282 起它的区间已是桥前石堤入口 `cols 23..25 × rows 45..47`，不再是两侧沉桥入画区。
 */
export const atCiningSunkenBridgeView = atCiningBridgeApproach;

/** 左右线是否已有任何进度（结构类型；`CiningState` 直接满足）。 */
export interface CiningSideProgressState {
  readonly westDoor: boolean;
  readonly eastDoor: boolean;
  readonly westBridge: boolean;
  readonly eastBridge: boolean;
  readonly hasKey: boolean;
  readonly northOpen: boolean;
  readonly completed: boolean;
}

/** 左右线是否已经开始（任一进度字段为真）。 */
export function ciningSideProgressStarted(state: CiningSideProgressState): boolean {
  return state.westDoor || state.eastDoor || state.westBridge || state.eastBridge
    || state.hasKey || state.northOpen || state.completed;
}

/**
 * 是否仍处于开局「先到前面看看」阶段：G2 尚未看过，且没有任何左右线进度。
 *
 * - G2 播完（`guidesSeen` 含 `g2`）→ false：解除左右拦截、HUD 恢复阶段目标；
 * - 旧档 / 异常存档已有左右线进度（`westDoor / eastDoor / westBridge / eastBridge / hasKey /
 *   northOpen / completed`）→ false：视为已过开局引导，不再拦人、不补播 G2。
 */
export function ciningForwardGuidePending(
  state: Pick<CiningGuideState, 'guidesSeen'> & CiningSideProgressState,
): boolean {
  return !state.guidesSeen.includes('g2') && !ciningSideProgressStarted(state);
}

/** 顶部目标行：开局「先到前面看看」阶段固定显示 `CINING_FORWARD_OBJECTIVE`，之后恢复阶段目标。 */
export function ciningGuideObjective(
  state: Pick<CiningGuideState, 'guidesSeen'> & CiningSideProgressState,
  stageObjective: string,
): string {
  return ciningForwardGuidePending(state) ? CINING_FORWARD_OBJECTIVE : stageObjective;
}

/**
 * 开局「先到前面看看」阶段可被拦回的左右分支（按现行 48×72 ASCII 实测）：
 * - 西支路：rows 41–57 的 cols ≤15（西花院/西门/西侧走廊）＋ rows 52–54 的咽喉 cols 16–17；
 * - 东支路：rows 41–57 的 cols ≥33（东石院/东门/东侧）＋ rows 52–54 的咽喉 cols 31–32；
 * - 中央通道不在其中：rows 48–51 的 cols 18–30、rows 52–53 的 cols 18–19 / 22–26 / 29–30、
 *   row 54 的 cols 18–30、rows 55–57 的 cols 18–30，以及上石堤的 row 47 cols 23–25。
 */
export const CINING_FORWARD_BRANCH = {
  rowMin: 41,
  rowMax: 57,
  westColMax: 15,
  eastColMin: 33,
  throatRowMin: 52,
  throatRowMax: 54,
  westThroatColMax: 17,
  eastThroatColMin: 31,
} as const;

/** 这一格属于左侧还是右侧分支（中央通道/石堤/南夹道/北庭都返回 null）。 */
export function ciningForwardBranchSide(tile: CiningGuideTile): 'west' | 'east' | null {
  const b = CINING_FORWARD_BRANCH;
  if (tile.row < b.rowMin || tile.row > b.rowMax) return null;
  if (tile.col <= b.westColMax) return 'west';
  if (tile.col >= b.eastColMin) return 'east';
  if (tile.row >= b.throatRowMin && tile.row <= b.throatRowMax) {
    if (tile.col <= b.westThroatColMax) return 'west';
    if (tile.col >= b.eastThroatColMin) return 'east';
  }
  return null;
}

/**
 * 这一步是否是从中央通道首次跨进西/东分支（「先到前面看看」阶段要被场景拦回并播阻止短句）。
 * 只拦「从非分支格 → 分支格」的入口：已在分支内的旧档/异常摆位放行，不强行传回。
 */
export function ciningForwardEntryBlocked(
  state: Pick<CiningGuideState, 'guidesSeen'> & CiningSideProgressState,
  from: CiningGuideTile,
  to: CiningGuideTile,
): boolean {
  if (!ciningForwardGuidePending(state)) return false;
  return ciningForwardBranchSide(from) === null && ciningForwardBranchSide(to) !== null;
}

/** 运行时信号（非存档字段）：G7 需要等四尊石狮的转向动画完全落位。 */
export interface CiningGuideRuntime {
  /** `CiningPuzzles.lionsSettled`；缺省 true（读档/旧调用/无动画时保持可触发）。 */
  readonly lionsSettled?: boolean;
}

/**
 * 每帧收敛的纯函数：根据当前状态/所在格返回下一段该播的常驻触发引导（没有则 null）。
 *
 * 覆盖：G1 起步 → G2-GO 南岸指路（先到前面看看）→ G2 桥前断桥池 → G3-W-R 补救 → G4-W / G4-E / G5 桥段 →
 * G3-E 先拾钥兜底 → G6 四狮水庭 → G7 北拱门 → G8 坤宁宫门前。
 * 交互被拒触发（G3-W 照镜被拒、G3-E 无钥开锁）是瞬时事件，由场景在 `guideEvent` 里入队后先行判定。
 * 开局顺序（邮件 uid=282）：G1 之后在 `g2go` 指路；G2 播完（或旧档已有左右线进度）才解除
 * 左右分支拦截并恢复阶段目标；G2 不会在完成左/右线解谜之后才补播（有左右线进度时直接跳过）。
 *
 * 善变状态不阻塞任何常驻引导（邮件 uid=280）：`disguiseId` 只用于 G3-W-R 的语义判定——
 * 正顶着掌花太监身份（`flower`）时还能过铜镜，不算「没赶上」，不播补救段；其余善变
 * （开局太监善变 `story:eunuch`、金吾卫善变等）一律照常触发。
 */
export function nextCiningGuide(
  state: CiningGuideState,
  tile: CiningGuideTile | null,
  disguiseId: string | null,
  runtime: CiningGuideRuntime = {},
): CiningGuidePlan | null {
  const seen = (id: CiningGuideId): boolean => state.guidesSeen.includes(id);

  // G1 · 南夹道起步：开幕后走到 row <= 66（只播一次，全段 systemNote）。
  if (!seen('g1') && tile !== null && tile.row <= 66) {
    return { id: 'g1', marks: ['g1'], lines: CINING_GUIDE_SCRIPTS.g1 };
  }

  // G2-GO · 南岸岔口指路（邮件 uid=282）：G1 之后走出南夹道、进入南岸三岔（row <= 57），
  // G2 尚未看过且没有任何左右线进度 → 周全/小白「先到前面看看」；只播一次。
  if (
    !seen('g2go')
    && seen('g1')
    && ciningForwardGuidePending(state)
    && tile !== null
    && tile.row <= 57
  ) {
    return { id: 'g2go', marks: ['g2go'], lines: CINING_GUIDE_SCRIPTS.g2go };
  }

  // G2 · 断桥池与双闩门（邮件 uid=282）：沿中央通道走到桥前石堤入口（CINING_G2_VIEW），
  // 且仍处于开局「先到前面看看」阶段（G2 未看、没有任何左右线进度）才播。
  if (
    ciningForwardGuidePending(state)
    && tile !== null
    && atCiningBridgeApproach(tile)
  ) {
    return { id: 'g2', marks: ['g2'], lines: CINING_GUIDE_SCRIPTS.g2 };
  }

  // G3-W-R · 西线补救：掌花太监已被清除、花门仍关、当前没有顶着掌花太监身份（其它善变不阻塞，
  // 邮件 uid=280），靠近漏窗或镜前。
  if (
    !seen('g3wr')
    && !state.westDoor
    && state.cleared.includes('flower')
    && disguiseId !== CINING_FLOWER_ID
    && tile !== null
    && nearCiningEchoSpot(tile)
  ) {
    return { id: 'g3wr', marks: ['g3wr'], lines: CINING_GUIDE_SCRIPTS.g3wr };
  }

  // G4-W / G4-E / G5 · 桥座升起与双闩（西在前，一旦触发就返回）。
  const west = ciningBridgeRaisePlan('west', state);
  if (west) return west;

  // G3-E 分支 B：先拿到双齿铜钥（含正面战胜登记与地面拾取），铃门尚未打开。
  if (!seen('g3e') && state.hasKey && !state.eastDoor) {
    return {
      id: 'g3eKey',
      marks: ['g3e', 'g3eKey'],
      lines: CINING_GUIDE_SCRIPTS.g3eKey,
    };
  }

  const east = ciningBridgeRaisePlan('east', state);
  if (east) return east;

  // G5 兜底：两座桥都升起但前一段没带出 G5（例如异常读档）。
  if (!seen('g5') && state.westBridge && state.eastBridge) {
    return { id: 'g5', marks: ['g5'], lines: CINING_GUIDE_SCRIPTS.g5 };
  }

  // G6 · 四狮水庭：双闩已开、四狮尚未全解、首次踏入内庭。
  if (
    !seen('g6')
    && state.northOpen
    && state.westBridge
    && state.eastBridge
    && !areCiningLionsAligned(state.lions)
    && tile !== null
    && inLionCourt(tile)
  ) {
    return { id: 'g6', marks: ['g6'], lines: CINING_GUIDE_SCRIPTS.g6 };
  }

  // G7 · 四狮全对齐、北拱门机括松开，且四尊石狮的转向动画已完全落位（邮件 uid=277 第 4 条）。
  if (
    !seen('g7')
    && state.northOpen
    && areCiningLionsAligned(state.lions)
    && runtime.lionsSettled !== false
  ) {
    return { id: 'g7', marks: ['g7'], lines: CINING_GUIDE_SCRIPTS.g7 };
  }

  // G8 · 首次在北出口按下「查看去向」完成本区。
  if (!seen('g8') && state.completed) {
    return { id: 'g8', marks: ['g8'], lines: CINING_GUIDE_SCRIPTS.g8 };
  }

  return null;
}

/** G3-W / G3-E 的瞬时交互被拒事件（由 CiningPuzzles 抛出，场景入队后按优先级先行判定）。 */
export type CiningGuideEvent = 'mirror-rejected' | 'lock-rejected';

/**
 * 瞬时交互被拒 → 该播哪段（没有或已播过返回 null）。
 * - 照镜被拒（未伪装 / 错身份）且花门未开 → G3-W；
 * - 无钥开锁且铃门未开 → G3-E（分支 A：去找持钥金吾卫）。
 */
export function ciningRejectedGuidePlan(
  event: CiningGuideEvent,
  state: CiningGuideState,
): CiningGuidePlan | null {
  if (event === 'mirror-rejected') {
    if (state.westDoor || state.guidesSeen.includes('g3w')) return null;
    return { id: 'g3w', marks: ['g3w'], lines: CINING_GUIDE_SCRIPTS.g3w };
  }
  if (event === 'lock-rejected') {
    if (state.eastDoor || state.guidesSeen.includes('g3e')) return null;
    return { id: 'g3e', marks: ['g3e'], lines: CINING_GUIDE_SCRIPTS.g3e };
  }
  return null;
}

/** 旧档（没有 `guidesSeen` 字段但有本区进度）推断已看过的段，避免读档后回头补播。 */
export interface CiningGuideLegacyFlags {
  readonly explored: boolean;
  readonly westDoor: boolean;
  readonly eastDoor: boolean;
  readonly westBridge: boolean;
  readonly eastBridge: boolean;
  readonly northOpen: boolean;
  readonly completed: boolean;
  readonly hasKey: boolean;
  readonly aligned: boolean;
}

export function legacyCiningGuideIds(flags: CiningGuideLegacyFlags): CiningGuideId[] {
  const seen = new Set<CiningGuideId>();
  const progressed = flags.westDoor || flags.eastDoor || flags.westBridge || flags.eastBridge
    || flags.hasKey || flags.northOpen || flags.completed;
  if (!flags.explored && !progressed) return [];
  // 已经迈入过慈宁宫且探索过：起步与南岸两段视为已看过。
  seen.add('g1');
  seen.add('g2go');
  seen.add('g2');
  if (flags.westDoor) {
    seen.add('g3w');
    seen.add('g3wr');
  }
  if (flags.westBridge) {
    seen.add('g3w');
    seen.add('g3wr');
    seen.add('g4w');
  }
  if (flags.eastDoor) seen.add('g3e');
  if (flags.eastBridge) {
    seen.add('g3e');
    seen.add('g4e');
  }
  if (flags.hasKey) {
    seen.add('g3e');
    seen.add('g3eKey');
  }
  if (flags.westBridge && flags.eastBridge) seen.add('g5');
  if (flags.northOpen) seen.add('g6');
  if (flags.northOpen && flags.aligned) seen.add('g7');
  if (flags.completed) seen.add('g8');
  return CINING_GUIDE_IDS.filter((id) => seen.has(id));
}
