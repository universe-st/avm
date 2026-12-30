import type { BgmId } from '../audio/bgm-tracks';

/**
 * 地图内对话的纯数据与打字机工具。
 *
 * 不依赖 Phaser：场景只负责把 `DialoguePlayer` 的事件画出来。
 */

/**
 * 台词/镜头的一次性画面特效（表现型 cue，跳过不补播）。
 *
 * - `flash`：白闪（硬切画面、压迫解除）；
 * - `shake`：轻震屏；
 * - `glitch`：故障抖动（CG 上的符号扭曲、记忆闪回）；
 * - `chill`：冷蓝一闪（「一阵冷风从脖颈吹过」这种发毛瞬间，比白闪更冷）；
 * - `naming` / `naming-collapse` / `naming-settle`：命名段光雾运算的三拍
 *   （翻涌凝聚 → 扭曲坍塌 → 平息），表现层是 `src/ui/naming-fx.ts`；
 * - `sparkle`：一小圈星火（「好耶！」这种纯开心的瞬间）；
 * - `rename`：说话人名字从「白色小精灵」换成「小白」——白光划过 + 马赛克数据渐变
 *   （表现层 `src/ui/name-rename-fx.ts`，只改对话面板左上角那行小字）。
 */
export type DialogueFx =
  | 'flash'
  | 'shake'
  | 'glitch'
  | 'chill'
  | 'naming'
  | 'naming-collapse'
  | 'naming-settle'
  | 'sparkle'
  | 'rename';

/**
 * 「黑场胁迫」演出的节拍词汇（见 `ch01-dark-scene.ts` 的强度表）。
 *
 * 放在这里是因为它是**行 cue 的取值域**（和 `DialogueFx` 同级），
 * 具体每一拍多黑/多紧属于章节数据，不进这个通用模块。
 */
export type DarkBeat = 'onset' | 'grip' | 'squeeze' | 'verdict' | 'crush' | 'release';
export type EmotionKind = 'confused' | 'angry' | 'happy' | 'surprised' | 'sad' | 'annoyed';
export type EmotionTarget = 'zhou' | 'zheng' | 'xiaobai';

/**
 * 说话人立绘的情绪差分（2026-11-25）。
 *
 * 和 `EmotionKind`（头顶表情气泡）是两套东西：气泡是**世界层**里角色头上的小图标，
 * 这里是**对话立绘**换成哪张脸。取值由 `src/story/portraits.ts` 的
 * `SPEAKER_PORTRAIT_EMOTIONS` 决定有没有图；没登记的差分自动回落到基础立绘。
 *
 * - `neutral` 平常 / `frown` 皱眉 / `shocked` 震惊 / `happy` 快乐 / `awkward` 尴尬
 * - `thinking` 思索/运算中
 * - `sleeping` 睡着（郑卿在准备阶段的床边：闭眼、头略歪、嘴角带笑）
 */
export type PortraitEmotion =
  | 'neutral'
  | 'frown'
  | 'shocked'
  | 'happy'
  | 'awkward'
  /** 思索/运算中（小白在给自己算名字时的差分，2026-11-27）。 */
  | 'thinking'
  /** 睡着（2026-12-03 邮件 uid=233：准备阶段旁听郑卿说梦话，用「睡着的郑卿」立绘）。 */
  | 'sleeping';

/**
 * 稳定角色 id：显示名会变，身份不变。
 *
 * 小白的名字是剧情里现给的（先是「？？？」，再是「莫名其妙出现的白色小娃娃」，
 * 最后才定成「小白」），但声线、立绘、表情气泡不能跟着改名失效。
 */
export type DialogueRole =
  | 'xiaobai'
  /**
   * 慈宁宫开幕（邮件 uid=275）里那位具体的太监。
   *
   * 全局「太监」在御膳房是巡逻幻影、显式收脸（`SPEAKER_PORTRAITS.太监 = null`）；
   * 本剧本里他是有半身像的角色，用稳定 role 把立绘对到 `img.char.portrait.eunuch`，
   * 显示名仍是剧本原文的「太监」。
   */
  | 'cining-eunuch';

export interface DialogueLine {
  /** 省略时按旁白处理。这是**显示名**，可以随剧情变。 */
  readonly speaker?: string;
  /** 稳定角色 id；省略时按显示名推断。 */
  readonly role?: DialogueRole;
  readonly text: string;
  /** 本句显示的全屏 CG key；没有就隐藏上一张 CG。 */
  readonly cg?: string;
  /** 本句附带的镜头/画面特效。 */
  readonly fx?: DialogueFx;
  /** 本句切换 BGM（`BGM_TRACKS` 的 id）；省略时保持当前曲目。 */
  readonly bgm?: BgmId;
  /** 说话人头顶先冒出的表情气泡，再开始打字。 */
  readonly emotion?: EmotionKind;
  /** 表情气泡挂在谁头上；省略时按说话人推断。 */
  readonly emotionBy?: EmotionTarget;
  /**
   * 这句台词的**对话立绘情绪**（换哪张脸）。
   *
   * 省略 = 用角色默认表情；只对登记过差分的角色生效（周全 / 郑卿）。
   * 属于表现型：跳过不补演——玩家没看见这句，就不该在下一句突然换成震惊脸。
   */
  readonly portraitEmotion?: PortraitEmotion;
  /**
   * 这一行显示时附带的**一次性音效**（Phaser 音频 cache key）。
   *
   * 不做状态：跳过这一行就不该再响（「带鼾声配音」没被听见，就不需要事后补一声呼噜）。
   * 循环音/环境音不要走这里，那些属于场景音频（`audioDirector.playLoop`）。
   */
  readonly sfx?: string;
  /**
   * 切全黑/恢复正常画面：`true` = 世界层压黑（只留角色与特效），`false` = 恢复。
   *
   * 属于**表现型**：只有这一行真的被看见才有意义，跳过时不补演；
   * 但「已经黑掉的画面」必须在对话收尾时无条件恢复（`finishDialogue()`），
   * 否则跳过会把结束卡/下一节压在黑屏上。
   */
  readonly blackout?: boolean;
  /**
   * 黑场胁迫的**演出节拍**（小白压制周全那一段用）。
   *
   * 与 `blackout` 分工：`blackout` 只负责「画面黑不黑」，`dark` 负责这一拍的
   * 光、暗角、夹紧、心跳、灵能丝线与小白放大；数值表在 `ch01-dark-scene.ts`。
   * 属于**表现型**：跳过不补演，但收尾必须把已经起来的压迫演出收干净
   * （`finishDialogue()` → `setBlackout(false)` → 收尾）。
   */
  readonly dark?: DarkBeat;
  /**
   * 这一行说完后，主角从地上站起来（趴地 → 坐起 → 起身序列）。
   *
   * 战后黑场胁迫的收尾：压迫解除后他趴在地上喘气，听完「呼哧……」再起身。
   * 属于**表现型**：跳过不补演；但收尾 `finishDialogue()` 会把趴姿无条件清掉，
   * 否则角色会一直趴着进结束卡。
   */
  readonly getUp?: boolean;
  /**
   * 这一行是**系统提示**（教程/规则说明），不是角色台词。
   *
   * 表现型：不显示说话人名字（`speakerLabel()` 收掉）、正文用系统黄（`SpeakerTone: 'system'`），
   * 跳过时不补演——玩家没看见这句提示，就不该在下一句突然冒一行黄字。
   * 2026-12-03 起用于准备阶段那句「现实中获取的食物，可以带进梦域空间里使用……」。
   */
  readonly systemNote?: boolean;
}

/**
 * 一行台词能携带的 cue key。
 *
 * **新增 cue 字段时先加到这里，再到 `DIALOGUE_CUE_KINDS` 里表态**：新 cue 到底属于
 * 「状态型」还是「表现型」。下面用 `satisfies` 兜住，漏分类直接编译失败。
 */
export type DialogueCueKey =
  | 'cg'
  | 'fx'
  | 'bgm'
  | 'emotion'
  | 'portraitEmotion'
  | 'sfx'
  | 'blackout'
  | 'dark'
  | 'getUp'
  | 'systemNote';

/**
 * 行 cue 的两类语义（这是机制，不是补丁）。
 *
 * - **状态型 stateful**：这行只是「在这里把状态改成 X」。玩家可能永远看不到这行
 *   （点「跳过」、自动播放、节点被其它流程推过去），但状态必须生效。跳过时要**补**。
 * - **表现型 expressive**：这行真的被看到才有意义（CG、镜头特效、表情气泡）。
 *   跳过时不补播，否则跳过会闪一张 CG / 冒一个气泡。
 *
 * 判定标准一句话：**「这行没被看见，世界还该不该变？」** 该变 → 状态型。
 */
export const DIALOGUE_CUE_KINDS = {
  bgm: 'stateful',
  cg: 'expressive',
  fx: 'expressive',
  emotion: 'expressive',
  portraitEmotion: 'expressive',
  sfx: 'expressive',
  blackout: 'expressive',
  dark: 'expressive',
  getUp: 'expressive',
  systemNote: 'expressive',
} as const satisfies Readonly<Record<DialogueCueKey, 'stateful' | 'expressive'>>;

export type DialogueCueKind = (typeof DIALOGUE_CUE_KINDS)[DialogueCueKey];

/** 状态型 cue 的 key 集合（编译期从分类表推出来，不手写第二份）。 */
export type StatefulCueKey = {
  readonly [K in DialogueCueKey]: (typeof DIALOGUE_CUE_KINDS)[K] extends 'stateful' ? K : never;
}[DialogueCueKey];

/** 表现型 cue 的 key 集合（同上）。 */
export type ExpressiveCueKey = {
  readonly [K in DialogueCueKey]: (typeof DIALOGUE_CUE_KINDS)[K] extends 'expressive' ? K : never;
}[DialogueCueKey];

export function cueKeysOfKind(kind: DialogueCueKind): readonly DialogueCueKey[] {
  return (Object.keys(DIALOGUE_CUE_KINDS) as DialogueCueKey[]).filter(
    (key) => DIALOGUE_CUE_KINDS[key] === kind,
  );
}

/** 状态型 cue 的归约结果；以后加 objective/checkpoint 就往这里加字段。 */
export interface DialogueStateCues {
  /** 这段对话结束（跳过也算）后应该生效的 BGM。 */
  readonly bgm?: BgmId;
}

/** 空状态：常量复用，避免每行都建对象。 */
export const EMPTY_STATE_CUES: DialogueStateCues = Object.freeze({});

/** 单独一行携带的状态型 cue。 */
export function stateCuesOfLine(line: DialogueLine): DialogueStateCues {
  return line.bgm === undefined ? EMPTY_STATE_CUES : { bgm: line.bgm };
}

/** 后者覆盖前者：同一状态多行设置时，以更靠后的为准。 */
export function mergeStateCues(
  base: DialogueStateCues,
  next: DialogueStateCues,
): DialogueStateCues {
  if (next.bgm === undefined) return base;
  return { ...base, bgm: next.bgm };
}

/**
 * 「从 `fromIndex`（含）到末尾还没生效的状态型 cue」。
 *
 * - 跳过时从**当前游标**开始归约，补上被跨过的行；
 * - 自然过完时游标已经在末尾，归约结果为空 → 行为与改动前一致；
 * - 纯函数：同样的入参永远同样的结果，多次调用不会累积（幂等）。
 */
export function reduceStateCues(
  lines: readonly DialogueLine[],
  fromIndex = 0,
): DialogueStateCues {
  const start = clampCueIndex(fromIndex, lines.length);
  let cues = EMPTY_STATE_CUES;
  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index];
    if (line !== undefined) cues = mergeStateCues(cues, stateCuesOfLine(line));
  }
  return cues;
}

function clampCueIndex(index: number, length: number): number {
  if (!Number.isFinite(index)) return 0;
  return Math.min(Math.max(0, Math.trunc(index)), length);
}

/** 地图对话比开幕稍快；55ms 在逐句点击时显得拖。 */
export const DIALOGUE_TYPE_MS = 32;

export function charsOf(text: string): readonly string[] {
  return Array.from(text);
}

/**
 * 打字机显示文本：已显示部分保留原文，未显示部分用全角空格占位。
 * 固定文本盒 + 全角占位可以避免逐字时行数/行高变化。
 */
export function maskDialogueText(full: string, revealed: number): string {
  const chars = charsOf(full);
  const count = Number.isFinite(revealed)
    ? Math.min(chars.length, Math.max(0, Math.floor(revealed)))
    : 0;
  return chars
    .map((char, index) => {
      if (index < count) return char;
      return char === '\n' ? '\n' : '\u3000';
    })
    .join('');
}


/**
 * 说话人的语义色档位（不直接给颜色值，UI 层再映射到主题色）。
 *
 * 这样纯逻辑可以单测，也不必让剧情模块 import 主题/Phaser。
 *
 * - `system`：系统提示行（教程/规则说明），黄色、不显示名字。
 */
export type SpeakerTone =
  | 'narration'
  | 'zhou'
  | 'zheng'
  | 'xiaobai'
  | 'miner'
  | 'system'
  | 'default';

/**
 * 小白的显示名（会随剧情变）：刚出场是「？？？」，寝室那轮叫「莫名其妙出现的白色小娃娃」，
 * 金殿过场换成「莫名其妙出现的白色小精灵」，揭示后才是「小白」。
 * 这里的名字只影响**没传 `role` 的老台词**兜底推断；带 `role: 'xiaobai'` 的行不看名字。
 * 加新名字记得同步 `test/speaker-tone.test.ts` 与 `test/type-voice.test.ts`。
 */
const XIAOBAI_NAMES = [
  '小白',
  '？？？',
  '莫名其妙出现的白色小娃娃',
  '莫名其妙出现的白色小精灵',
  '白色小精灵',
  'TEAR-27',
  'TEAR',
];
const MINER_NAMES = ['矿工', '因泰里', '清除单元'];

function includesAny(value: string, needles: readonly string[]): boolean {
  return needles.some((needle) => value.includes(needle));
}

/**
 * 这一句是不是小白在说话（稳定 role 优先，显示名兜底）。
 *
 * 名字会随剧情变（`？？？` → 长名字 → `小白`），但声线/立绘/配色不能跟着失效；
 * 语义色、逐字音、对话立绘三处共用这一个判定，别再各写一套名字表。
 */
export function isXiaobaiSpeaker(speaker?: string, role?: DialogueRole): boolean {
  if (role === 'xiaobai') return true;
  const name = (speaker ?? '').trim();
  return name !== '' && includesAny(name, XIAOBAI_NAMES);
}

/** 矿工/因泰里/清除单元：铁皮机器人阵营（含战斗里的「侍卫机器人」按名字另判）。 */
export function isMinerSpeaker(speaker?: string): boolean {
  const name = (speaker ?? '').trim();
  return name !== '' && includesAny(name, MINER_NAMES);
}

/**
 * 按稳定 role 优先、显示名兜底推断语义色。
 *
 * - 省略 speaker 或「旁白」→ narration（不显示说话人，文字用天蓝）；
 * - 小白的名字会变（？？？ → 长名字 → 小白），靠 role 保持同色；
 * - 矿工/因泰里 → danger。
 */
export function speakerTone(speaker?: string, role?: DialogueRole): SpeakerTone {
  if (isXiaobaiSpeaker(speaker, role)) return 'xiaobai';
  const name = (speaker ?? '').trim();
  if (name === '' || name === '旁白') return 'narration';
  // 系统提示：剧本里写 `speaker: '系统'`，但面板**不显示**「系统」两个字（见 `speakerLabel`）。
  if (name === '系统') return 'system';
  if (isMinerSpeaker(name)) return 'miner';
  if (name.includes('郑卿')) return 'zheng';
  if (name.includes('周全')) return 'zhou';
  return 'default';
}

/**
 * 这一行该怎么配色：系统提示行（`systemNote`）永远走 `system` 黄色。
 *
 * 场景只调这个入口，别再各写一份「先判 cue 再判说话人」——以后加别的提示型 cue
 * 也在这里收口。
 */
export function speakerToneForLine(
  line: Pick<DialogueLine, 'speaker' | 'role' | 'systemNote'>,
): SpeakerTone {
  if (line.systemNote === true) return 'system';
  return speakerTone(line.speaker, line.role);
}

/** 旁白不显示「旁白」两个字；系统提示不显示「系统」两个字；其他角色原样显示。 */
export function speakerLabel(speaker?: string): string {
  const name = (speaker ?? '').trim();
  return name === '旁白' || name === '系统' ? '' : name;
}

/** 这一行该不该画说话人名（系统提示行永远不画）。 */
export function speakerLabelForLine(line: Pick<DialogueLine, 'speaker' | 'systemNote'>): string {
  return line.systemNote === true ? '' : speakerLabel(line.speaker);
}

/**
 * 行首禁则（kinsoku）允许出现在行首的标点：**只有前引号与前书名号**。
 *
 * 中文排版里「，。！？、；：）」』》」这类标点不许出现在行首；换行时要把它们
 * 留在上一行末尾。只放宽「前半边」的引号/书名号——「「『《」后面接的是内容，
 * 从它们开头是自然的断点。
 */
const LINE_START_ALLOWED: ReadonlySet<string> = new Set([
  '「',
  '『',
  '《',
  '〈',
  '“',
  '‘',
]);

const PUNCTUATION = /^\p{P}$/u;

/**
 * 这个字符能不能当一行的第一个字符？
 *
 * 判定标准是**类别**（Unicode `\p{P}`）而不是一张手写清单：中文标点、英文标点、
 * 全角/半角、引号括号书名号都算标点，只有前引号/前书名号例外。
 * 这样以后剧本里出现新标点（`％`、`～`、`·`……）也不会漏掉。
 */
export function isForbiddenLineStart(char: string | undefined): boolean {
  if (char === undefined || char === '') return false;
  return PUNCTUATION.test(char) && !LINE_START_ALLOWED.has(char);
}

/**
 * 不可拆开的 token 字符：数字、英文词、百分号（`32.47%`、`TEAR-27`、`ETH-HB-001B`）。
 *
 * 换行/翻页落在这类字符中间会把一句话读成两句（实测渲染层把「32.47%」切成「32.4 / 7%」）。
 * 与框架 `rewrapOverflowingLines()` 的 `isTokenChar` 必须一致，`test/dialogue-linebreak.test.ts` 对拍。
 */
const TOKEN_CHAR = /^[A-Za-z0-9%‰％._+:/#-]$/u;

export function isTokenChar(char: string | undefined): boolean {
  return char !== undefined && char !== '' && TOKEN_CHAR.test(char);
}

/**
 * 一句台词一页最多几个字（寝室/御膳房/金殿共用）。
 *
 * 面板 300 高、字号 34，68 字约 4 行（第 5 行留给行末标点回拉与行首禁则）。
 */
export const DIALOGUE_PAGE_CHARS = 68;

/**
 * 对话面板正文实际内容宽（设计 px）：与 `src/ui/hud-kit.ts` 的 `DIALOGUE_CONTENT_WIDTH` 同源
 * （面板宽 672 − 两侧 padding 22×2 = 628）。单测直接解析 hud-kit 源码断言两者相等。
 */
export const DIALOGUE_CONTENT_WIDTH = 628;

/**
 * 一行最多放几个汉字：面板内容宽 **628**（见 {@link DIALOGUE_CONTENT_WIDTH}）、字号 34（`lg`），
 * 一行实际放 **18** 个汉字（18×34=612 ≤ 628；19×34=646 > 628 会被渲染层再折一次）。
 *
 * 这个数只用于「尾行会不会太短」的判断，不是硬折行宽度——真正的按宽度折行在
 * `rewrapOverflowingLines()` 里做（框架），它才拿得到真实字宽。
 * （旧值 19 来自面板内容宽 676 的过时注释，导致 19 字整行被渲染层折出 1–2 字短尾孤行。）
 */
export const DIALOGUE_LINE_CHARS = Math.floor(DIALOGUE_CONTENT_WIDTH / 34);

/** 较大档 628px / 40px，每行 15 字（15×40=600 ≤ 628；16×40=640 > 628），给标点、整词和孤行留余量。 */
export function dialogueLayout(large: boolean) {
  return large
    ? { pageChars: 44, lineChars: Math.floor(DIALOGUE_CONTENT_WIDTH / 40), fontSize: 40 }
    : { pageChars: DIALOGUE_PAGE_CHARS, lineChars: DIALOGUE_LINE_CHARS, fontSize: 34 };
}

/** 尾行少于这么多字就算「太短」（只剩「了！」「。」这类），值得提前一个断点。 */
const MIN_WRAP_TAIL = 5;

/** 非纯标点断点时优先断在这些连接词之前、助词之后，尽量不劈开常见双字词。 */
const CONNECT_BEFORE: ReadonlySet<string> = new Set([
  ...'而但可就也都还又再并让把被从到在与和跟对向是像若虽即',
]);
const PARTICLE_AFTER: ReadonlySet<string> = new Set([
  ...'的了着过地得吗呢吧啊里上下中后前时',
]);

/**
 * 本地按宽度折行的精确模拟（与框架 `rewrapOverflowingLines()` + `carryDownForBreak()` 同规则：
 * 行首禁则回拉、不拆 token、回拉过短回退到 kinsoku 边界）。
 *
 * 用整数权重（1 汉字 = 1000 毫 em，空格/数字英文 = 550 毫 em）避免浮点累加误差。
 * `maxUnits` 取真实 628px 对应的毫字宽上限（如 34px 是 `floor(628/34*1000)=18470`，不是 `18*1000`），
 * 这样半角英文/数字较多时也不会把可用宽度算窄、漏判短尾。
 */
type WrapWeight = (ch: string | undefined) => number;
const UNIFORM_WEIGHT: WrapWeight = () => 1000;
const MIXED_WEIGHT: WrapWeight = (ch) => {
  if (ch === undefined) return 0;
  if (ch === '　') return 1000;
  if (ch === ' ' || isTokenChar(ch)) return 550;
  return 1000;
};

function wrapWidthUnits(text: string, maxUnits: number, weightOf: WrapWeight): string[] {
  const chars = charsOf(text);
  if (chars.length === 0) return [''];
  const out: string[] = [];
  let current: string[] = [];
  let currentUnits = 0;
  for (let index = 0; index < chars.length; index += 1) {
    const nextCh = chars[index] as string;
    const nextUnits = weightOf(nextCh);
    if (current.length > 0 && currentUnits + nextUnits > maxUnits) {
      const headChars = [...current];
      const tail: string[] = [nextCh];
      while (headChars.length > 0 && isForbiddenLineStart(tail[0])) {
        tail.unshift(headChars.pop() as string);
      }
      const kinsokuHead = headChars.join('');
      const kinsokuTail = tail.join('');
      if (kinsokuHead === '') {
        current = tail;
        currentUnits = current.reduce((sum, c) => sum + weightOf(c), 0);
        continue;
      }
      while (
        headChars.length > 0 &&
        isTokenChar(headChars[headChars.length - 1]) &&
        isTokenChar(tail[0])
      ) {
        tail.unshift(headChars.pop() as string);
      }
      if (headChars.length < Math.max(2, Math.floor(charsOf(kinsokuHead).length / 3))) {
        if (kinsokuHead.length > 0) out.push(kinsokuHead);
        current = [...charsOf(kinsokuTail)];
        currentUnits = charsOf(kinsokuTail).reduce((sum, c) => sum + weightOf(c), 0);
      } else {
        out.push(headChars.join(''));
        current = tail;
        currentUnits = tail.reduce((sum, c) => sum + weightOf(c), 0);
      }
    } else {
      current.push(nextCh);
      currentUnits += nextUnits;
    }
  }
  if (current.length > 0 || out.length === 0) out.push(current.join(''));
  return out;
}

function joinCutsAt(chars: readonly string[], cuts: readonly number[]): string {
  const parts: string[] = [];
  let prev = 0;
  for (const cut of cuts) {
    parts.push(chars.slice(prev, cut).join(''));
    prev = cut;
  }
  parts.push(chars.slice(prev).join(''));
  return parts.join('\n');
}

/** 一组候选断点的折行评估：必须在两种字宽模型下都无 <5 字尾行、每页 ≤5 行、行首禁则与 token 合规。 */
function evaluateBalanceCuts(
  chars: readonly string[],
  cuts: readonly number[],
  lineChars: number,
): { totalLines: number; minTail: number; minLine: number } | null {
  const segs: string[] = [];
  let prev = 0;
  for (const cut of cuts) {
    segs.push(chars.slice(prev, cut).join(''));
    prev = cut;
  }
  segs.push(chars.slice(prev).join(''));

  const maxUnits =
    lineChars === DIALOGUE_LINE_CHARS
      ? Math.floor((DIALOGUE_CONTENT_WIDTH / 34) * 1000)
      : lineChars === Math.floor(DIALOGUE_CONTENT_WIDTH / 40)
        ? Math.floor((DIALOGUE_CONTENT_WIDTH / 40) * 1000)
        : lineChars * 1000;

  let minTail = Infinity;
  let minLine = Infinity;
  let totalLines = 0;
  for (const weightFn of [UNIFORM_WEIGHT, MIXED_WEIGHT]) {
    let modelLines = 0;
    let modelMinTail = Infinity;
    for (let i = 0; i < segs.length; i += 1) {
      const seg = segs[i] as string;
      const wrapped = wrapWidthUnits(seg, maxUnits, weightFn);
      modelLines += wrapped.length;
      for (let wi = 0; wi < wrapped.length; wi += 1) {
        const w = wrapped[wi] as string;
        minLine = Math.min(minLine, charsOf(w).length);
        // 只有整句第 0 字不是「换行后行首」（内心独白本就可从 `（` 或 `……` 开始）；其余每行都守禁则。
        if ((i > 0 || wi > 0) && isForbiddenLineStart(charsOf(w)[0])) return null;
      }
      const lastLen = charsOf(wrapped[wrapped.length - 1] as string).length;
      modelMinTail = Math.min(modelMinTail, lastLen);
    }
    minTail = Math.min(minTail, modelMinTail);
    totalLines = Math.max(totalLines, modelLines);
  }
  for (let i = 0; i < segs.length; i += 1) {
    const seg = segs[i] as string;
    if (charsOf(seg).length < MIN_WRAP_TAIL) return null;
    if (i > 0) {
      const prevChar = charsOf(segs[i - 1] as string).at(-1);
      const firstChar = charsOf(seg)[0];
      if (isTokenChar(prevChar) && isTokenChar(firstChar)) return null;
    }
  }
  if (totalLines > 5 || minTail < MIN_WRAP_TAIL) return null;
  return { totalLines, minTail, minLine };
}

/**
 * 防孤行（widow）：页内折行平衡。按真实内容宽 628 对应的每行容量（普通 34px 为 18 字、
 * 大字 40px 为 15 字）模拟框架折行，**只在原样折行会产生 <5 字短尾孤行或超 5 行时才插入 `\n`**。
 *
 * 断点分阶段择优（不丢字、不改任何剧本原文）：
 * 1. 单个标点/自然词界断点（句末 `。！？` 优先，其次分句 `，；、` 与自然词界，含修好的 `cut=5` 快路径）；
 * 2. 两个标点/自然词界断点；
 * 3. 单个任意不拆 token、不破行首禁则的断点（无标点长句兜底，优先断在连接词/助词边界，避免「手 / 谕？」
 *    这种把两字词砍在上一行尾、下一行只剩「谕？」的拆法）；
 * 4. 两个任意合法断点兜底。
 * 找不到满足全部约束的断点时原样返回 `text`；`text` 已带 `\n` 时原样返回。
 *
 * `maxChars` 省略时用 {@link DIALOGUE_LINE_CHARS}（18）。
 */
export function balanceDialogueLine(text: string, maxChars = DIALOGUE_LINE_CHARS): string {
  const chars = charsOf(text);
  if (
    !Number.isFinite(maxChars) ||
    chars.length <= maxChars ||
    text.includes('\n') ||
    maxChars < MIN_WRAP_TAIL * 2
  ) {
    return text;
  }
  const lineChars = Math.floor(maxChars);

  if (evaluateBalanceCuts(chars, [], lineChars) !== null) return text;

  const punctCuts: { cut: number; prio: number }[] = [];
  const wordCuts: { cut: number; prio: number }[] = [];
  for (let cut = 1; cut < chars.length; cut += 1) {
    if (isForbiddenLineStart(chars[cut])) continue;
    if (isTokenChar(chars[cut - 1]) && isTokenChar(chars[cut])) continue;
    if (BREAK_AFTER.has(chars[cut - 1] as string)) {
      const prev = chars[cut - 1] as string;
      const prio =
        prev === '。' || prev === '！' || prev === '？'
          ? 5
          : prev === '；'
            ? 4.5
            : prev === '，' || prev === '、' || prev === '：'
              ? 4
              : 3;
      punctCuts.push({ cut, prio });
    } else if (CONNECT_BEFORE.has(chars[cut] as string) || PARTICLE_AFTER.has(chars[cut - 1] as string)) {
      wordCuts.push({ cut, prio: 2 });
    }
  }

  const pickBest = (cands: readonly { cuts: number[]; prio: number }[]): number[] | null => {
    let best: { cuts: number[]; score: number } | null = null;
    for (const cand of cands) {
      const r = evaluateBalanceCuts(chars, cand.cuts, lineChars);
      if (!r) continue;
      const score =
        cand.prio * 1000 -
        r.totalLines * 90 +
        Math.min(12, r.minTail) * 20 +
        Math.min(15, r.minLine) * 15;
      if (!best || score > best.score) best = { cuts: cand.cuts, score };
    }
    return best ? best.cuts : null;
  };

  // 经典快路径：修掉循环边界漏掉的 `index = MIN_WRAP_TAIL`（如 `cut=5` 的「你是何人？」）。
  const quick = lastBreakAtOrBefore(chars, lineChars, lineChars);
  const quickCands =
    quick !== null && quick >= MIN_WRAP_TAIL && chars.length - quick >= MIN_WRAP_TAIL
      ? [{ cuts: [quick], prio: 4.2 }]
      : [];

  const stage1 = pickBest([
    ...quickCands,
    ...punctCuts.map((p) => ({ cuts: [p.cut], prio: p.prio })),
    ...wordCuts.map((p) => ({ cuts: [p.cut], prio: p.prio })),
  ]);
  if (stage1) return joinCutsAt(chars, stage1);

  const pw = [...punctCuts, ...wordCuts];
  const pairCands: { cuts: number[]; prio: number }[] = [];
  for (let i = 0; i < pw.length; i += 1) {
    for (let j = i + 1; j < pw.length; j += 1) {
      const a = (pw[i] as { cut: number }).cut;
      const b = (pw[j] as { cut: number }).cut;
      if (b - a < MIN_WRAP_TAIL) continue;
      const prio = Math.min((pw[i] as { prio: number }).prio, (pw[j] as { prio: number }).prio) * 2;
      pairCands.push({ cuts: [a, b], prio });
    }
  }
  const stage2 = pickBest(pairCands);
  if (stage2) return joinCutsAt(chars, stage2);

  const wordSet = new Set(wordCuts.map((w) => w.cut));
  const allCuts: { cuts: number[]; prio: number }[] = [];
  for (let cut = 1; cut < chars.length; cut += 1) {
    if (isForbiddenLineStart(chars[cut])) continue;
    if (isTokenChar(chars[cut - 1]) && isTokenChar(chars[cut])) continue;
    allCuts.push({ cuts: [cut], prio: wordSet.has(cut) ? 1 : 0 });
  }
  const stage3 = pickBest(allCuts);
  if (stage3) return joinCutsAt(chars, stage3);

  const twoCands: { cuts: number[]; prio: number }[] = [];
  for (let a = MIN_WRAP_TAIL; a <= chars.length - 2 * MIN_WRAP_TAIL; a += 1) {
    for (let b = a + MIN_WRAP_TAIL; b <= chars.length - MIN_WRAP_TAIL; b += 1) {
      if (isForbiddenLineStart(chars[a]) || (isTokenChar(chars[a - 1]) && isTokenChar(chars[a]))) continue;
      if (isForbiddenLineStart(chars[b]) || (isTokenChar(chars[b - 1]) && isTokenChar(chars[b]))) continue;
      twoCands.push({ cuts: [a, b], prio: 0 });
    }
  }
  const stage4 = pickBest(twoCands);
  return stage4 ? joinCutsAt(chars, stage4) : text;
}

/** 允许在它后面断行的标点（含句末与分句）。 */
const BREAK_AFTER: ReadonlySet<string> = new Set(['。', '！', '？', '；', '，', '、', '…', '—', '：']);

/**
 * 在 `[MIN_WRAP_TAIL, limit]` 里找最后一个标点后的断点，并过一遍行首禁则。
 *
 * 要求挪完断点后尾行仍然不少于 {@link MIN_WRAP_TAIL} 字，否则这个断点没有意义；
 * 行首禁则可能把断点往前顶（标点留在上一行），顶过 `limit` 就放弃，宁可保留孤行，
 * 也不让上一行超出 `limit` 又被渲染层再折一次。（`index >= MIN_WRAP_TAIL` 含端点 5，
 * 否则「你是何人？」这类 cut=5 的合法句末断点会被漏掉。）
 */
function lastBreakAtOrBefore(
  chars: readonly string[],
  limit: number,
  maxChars: number,
): number | null {
  for (let index = limit; index >= MIN_WRAP_TAIL; index -= 1) {
    if (!BREAK_AFTER.has(chars[index - 1] as string)) continue;
    let cut = index;
    while (cut < chars.length && isForbiddenLineStart(chars[cut])) cut += 1;
    if (cut > limit) continue;
    const rest = chars.length - cut;
    if (rest < MIN_WRAP_TAIL) continue;
    // 断点之后还要按 `maxChars` 再折行：只看「剩余字数 ≥ 5」不够，
    // 22 字会在下一行折成 19 + 3，尾行照样是孤行。要检查**重折后的最后一行**。
    const tail = rest % maxChars;
    if (tail !== 0 && tail < MIN_WRAP_TAIL) continue;
    return cut;
  }
  return null;
}
