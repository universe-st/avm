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
 * 一行最多放几个汉字：面板内容宽 676、字号 34（`lg`），实测一行 19 个汉字。
 *
 * 这个数只用于「尾行会不会太短」的判断，不是硬折行宽度——真正的按宽度折行在
 * `rewrapOverflowingLines()` 里做（框架），它才拿得到真实字宽。
 */
export const DIALOGUE_LINE_CHARS = 19;

/** 较大档 628px / 40px，每行 15 字，给标点、整词和孤行留余量。 */
export function dialogueLayout(large: boolean) {
  return large ? { pageChars: 44, lineChars: 15, fontSize: 40 }
    : { pageChars: DIALOGUE_PAGE_CHARS, lineChars: DIALOGUE_LINE_CHARS, fontSize: 34 };
}

/** 尾行少于这么多字就算「太短」（只剩「了！」「。」这类），值得提前一个断点。 */
const MIN_WRAP_TAIL = 5;

/**
 * 防孤行（widow）：若按 19 字折行后最后一行只剩几个字，就把断点前移到一个标点、
 * 让尾行多带几个字。
 *
 * **不负责**普通长句的首个断点：那由渲染层按真实字宽折行，硬插 `\n` 反而会把一行切成
 * 「19 + 5」这种半截行（实测：44 字的旁白被插在第 23 字，屏幕上出现 5 字的孤行）。
 * 所以只有「尾行太短」时才动手，且断点必须满足行首禁则（见 `isForbiddenLineStart`）。
 *
 * `maxChars` 省略时用 {@link DIALOGUE_LINE_CHARS}；`text` 已经带 `\n` 时原样返回。
 */
export function balanceDialogueLine(text: string, maxChars = DIALOGUE_LINE_CHARS): string {
  const chars = charsOf(text);
  if (chars.length <= maxChars || text.includes('\n')) return text;
  const tailStart = Math.floor((chars.length - 1) / maxChars) * maxChars;
  if (chars.length - tailStart >= MIN_WRAP_TAIL) return text;
  // 尾行太短：在 [MIN_WRAP_TAIL, maxChars] 里找最后一个标点，把断点挪到它后面。
  const cut = lastBreakAtOrBefore(chars, maxChars, Math.max(1, Math.floor(maxChars)));
  if (cut === null) return text;
  return `${chars.slice(0, cut).join('')}\n${chars.slice(cut).join('')}`;
}

/** 允许在它后面断行的标点（含句末与分句）。 */
const BREAK_AFTER: ReadonlySet<string> = new Set(['。', '！', '？', '；', '，', '、', '…', '—', '：']);

/**
 * 在 `(MIN_WRAP_TAIL, limit]` 里找最后一个标点后的断点，并过一遍行首禁则。
 *
 * 要求挪完断点后尾行仍然不少于 {@link MIN_WRAP_TAIL} 字，否则这个断点没有意义；
 * 行首禁则可能把断点往前顶（标点留在上一行），顶过 `limit` 就放弃，宁可保留孤行，
 * 也不让上一行超出 19 字又被渲染层再折一次。
 */
function lastBreakAtOrBefore(
  chars: readonly string[],
  limit: number,
  maxChars: number,
): number | null {
  for (let index = limit; index > MIN_WRAP_TAIL; index -= 1) {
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
