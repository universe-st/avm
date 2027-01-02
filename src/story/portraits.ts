import { PORTRAIT_ASSET_KEYS } from '../assets/keys';
import {
  isMinerSpeaker,
  isXiaobaiSpeaker,
  type DialogueLine,
  type DialogueRole,
  type PortraitEmotion,
} from './dialogue';

/**
 * 对话立绘「说话人 → 脸」的唯一真值（第一章全场景共用）。
 *
 * 2026-11-24 用户要求：**所有对话都要有贴图**，战斗里的插入对话也要和剧情对话一个样式。
 * 之前的立绘对位表只活在金殿（`PALACE_SPEAKER_PORTRAIT`），寝室/御膳房/战斗各自没有，
 * 于是同一个角色在不同场景里「有时有脸、有时没脸」。
 *
 * 现在的契约：
 * 1. 谁开口，屏幕上就只能是那个人的立绘；旁白和系统提示都收脸。
 * 2. 角色明确没有立绘 → `null`，开口时**收脸**，不许顶上一张别人的脸。
 * 3. 未登记的新说话人 → `null`（同样收脸）+ 护栏测试报错：加角色必须在这张表里表态。
 * 4. 这一行带 CG / 黑场 / 压迫演出 / 趴地起身 → 不挂立绘：画面已经由 CG 或暗场承载，
 *    再叠一张半身像会挡住内容（新闻里那两位主持人就是 CG 里的人物）。
 * 5. 这一行写了 `portraitEmotion` → 换成该角色的情绪差分（周全 / 郑卿 / 蒋妃）；
 *    没写或没登记 → 用默认脸。差分只影响「看图」，不改变谁上脸的判定。
 *
 * 判定唯一入口是 {@link reducePortraitForLine}；场景只消费它的结果，不许自己写 if。
 */

export interface SpeakerPortrait {
  readonly key: string;
  readonly side: 'left' | 'right';
}

/**
 * 慈宁宫开幕（邮件 uid=275）里太监的半身像。
 *
 * 用户 2026-12-21 要求「太监立绘请重新生成」后换成专属新图：青白瘦脸、黑色内侍帽双垂带、
 * 深蓝圆领袍（`img.char.portrait.eunuch` → `assets/img/character/ch01/portrait_eunuch.png`，
 * 进 `ch01.portraits`；不再复用金殿侍卫图）。御膳房里的巡逻太监仍显式收脸，只有带
 * `role: 'cining-eunuch'` 的行与说话人名「周全（太监形态）」使用这张脸。
 */
const EUNUCH_PORTRAIT: SpeakerPortrait = { key: PORTRAIT_ASSET_KEYS.eunuch, side: 'right' };

/** 显示名 → 立绘。`null` = 明确没有立绘（比如只在 CG 里出现的主持人）。 */
export const SPEAKER_PORTRAITS: Readonly<Record<string, SpeakerPortrait | null>> = {
  周全: { key: PORTRAIT_ASSET_KEYS.zhou, side: 'left' },
  // 邮件 uid=275 结尾：周全变成太监的样子之后，说话人名/颜色仍是周全，立绘是太监那张脸。
  '周全（太监形态）': EUNUCH_PORTRAIT,
  /**
   * 坤宁宫（第一章第四节，2026-12-29）新增说话人。
   *
   * - `蒋妃` 与 `周全（蒋妃形态）` 基础立绘共用蒋妃半身立绘（`PORTRAIT_ASSET_KEYS.jiangfei`，
   *   在 `ch01.portraits`）；`蒋妃` 本人另有情绪差分表（`SPEAKER_PORTRAIT_EMOTIONS.蒋妃`），
   *   `周全（蒋妃形态）` 是周全内心独白、不套蒋妃本人差分，情绪差分回落默认脸。
   * - `太监甲`/`太监乙` 沿用慈宁宫专属太监立绘（左/右站位）；`金吾卫`/`金吾卫甲`/`金吾卫乙`
   *   复用金殿侍卫立绘（`PORTRAIT_ASSET_KEYS.shiwei`，`cutscene.ch01palace`），站右侧。
   * - `周全（回忆）` / `郑卿（回忆）`：3-B 闪回全程由全屏 CG 承载（开口行带 `cg` cue，
   *   `lineSuppressesPortrait` 自动收立绘），不叠成年皇帝龙袍立绘；`郑卿（回忆）` 表项保持 `null`。
   */
  蒋妃: { key: PORTRAIT_ASSET_KEYS.jiangfei, side: 'right' },
  '周全（蒋妃形态）': { key: PORTRAIT_ASSET_KEYS.jiangfei, side: 'right' },
  太监甲: { key: PORTRAIT_ASSET_KEYS.eunuch, side: 'left' },
  太监乙: { key: PORTRAIT_ASSET_KEYS.eunuch, side: 'right' },
  内廷眼线: { key: PORTRAIT_ASSET_KEYS.scrutiny, side: 'left' },
  '精英矿工·楚公公': null, // 真身由双锯过场和战斗精灵承载，不能沿用公公的脸。
  金吾卫: { key: PORTRAIT_ASSET_KEYS.shiwei, side: 'right' },
  金吾卫甲: { key: PORTRAIT_ASSET_KEYS.shiwei, side: 'right' },
  金吾卫乙: { key: PORTRAIT_ASSET_KEYS.shiwei, side: 'right' },
  '周全（回忆）': { key: PORTRAIT_ASSET_KEYS.zhou, side: 'left' },
  '郑卿（回忆）': null,
  老麦: { key: PORTRAIT_ASSET_KEYS.laomai, side: 'left' },
  老肯: { key: PORTRAIT_ASSET_KEYS.laoken, side: 'right' },
  郑卿: { key: PORTRAIT_ASSET_KEYS.zheng, side: 'right' },
  楚公公: { key: PORTRAIT_ASSET_KEYS.chu, side: 'left' },
  侍卫: { key: PORTRAIT_ASSET_KEYS.shiwei, side: 'left' },
  // 殿前那两个蓝袍壮汉＝后文裂皮的「太监」，共用一张立绘——**但那张脸只属于金殿**
  // （`PALACE_SPEAKER_PORTRAIT` 单独登记了它，bundle 是 `cutscene.ch01palace`）。
  // 御膳房里的太监是巡逻幻影（没有半身立绘，也不该继承金殿侍卫的脸），所以全局表里收脸；
  // 2026-12-11 邮件 255 第 6 条「被太监发现」的台词走这里。
  // 御膳房巡逻幻影：全局名「太监」显式收脸；慈宁宫开幕里那位太监由 `role: 'cining-eunuch'`
  // （以及 `周全（太监形态）`）走 `EUNUCH_PORTRAIT`，不改变御膳房口径。
  太监: null,
  /**
   * 御膳房追踪段「被巡逻发现」的三个说话人（2026-12-11 邮件 uid=255 第 6 条）。
   *
   * 他们只有八方向行走素材，**没有半身立绘**：明确登记 `null` 表示「开口时收脸」，
   * 不是漏登记（`test/dialogue-portrait-registry.test.ts` 会按这张表判）。
   * 台词真值在 `src/story/ch01-kitchen-detection.ts` 的 `TRACKING_SPOT_LINES`。
   */
  御厨: null,
  帮厨: null,
  禁军: null,
  矿工: { key: PORTRAIT_ASSET_KEYS.miner, side: 'left' },
  // 第一场剧情战的敌人：金殿里裂皮后的同一台铁皮机器人。
  侍卫机器人: { key: PORTRAIT_ASSET_KEYS.miner, side: 'left' },
  清除单元: { key: PORTRAIT_ASSET_KEYS.miner, side: 'left' },
  // 沉睡症新闻里的两位主持人是 `cg.news` 里的人物（黑白电视画面），不叠立绘。
  男主持: null,
  女主持: null,
  // 系统提示行（教程/规则说明）：不是角色，不挂脸（正文用系统黄，见 `SpeakerTone: 'system'`）。
  系统: null,
};

/** 小白所有会出现的显示名（名字会随剧情变，脸不变）。 */
const XIAOBAI_PORTRAIT: SpeakerPortrait = {
  key: PORTRAIT_ASSET_KEYS.xiaobai,
  side: 'right',
};

/**
 * 角色 → 情绪 → 立绘 key（2026-11-25「情绪差分立绘」）。
 *
 * 只有登记过差分的角色会换脸；`neutral` 就是该角色的默认立绘（`SPEAKER_PORTRAITS` 那张）。
 * 台词没有 `portraitEmotion` 时用默认脸；写了但这里没登记（或角色没有差分）时同样回落到默认脸，
 * 不会因为数据笔误把别人脸挂上来。
 *
 * 周全的默认脸换成新画的「平常」，2026-11-24 那张皱眉图降级为 `frown` 差分。
 * 金殿的周全用的是「被按跪慌张」特写（`PALACE_SPEAKER_PORTRAIT` 的覆盖），不参与这套差分。
 * 蒋妃本人登记 `frown / shocked / awkward / happy` 四档差分（`neutral` 回落基础脸）；
 * `'周全（蒋妃形态）'` 刻意不登记——它是周全身着蒋妃样貌时的内心独白，不挂蒋妃本人羞恼脸。
 */
export const SPEAKER_PORTRAIT_EMOTIONS: Readonly<
  Record<string, Partial<Record<PortraitEmotion, string>>>
> = {
  蒋妃: {
    frown: PORTRAIT_ASSET_KEYS.jiangfeiFrown,
    shocked: PORTRAIT_ASSET_KEYS.jiangfeiShocked,
    awkward: PORTRAIT_ASSET_KEYS.jiangfeiAwkward,
    happy: PORTRAIT_ASSET_KEYS.jiangfeiHappy,
  },
  周全: {
    neutral: PORTRAIT_ASSET_KEYS.zhou,
    frown: PORTRAIT_ASSET_KEYS.zhouFrown,
    shocked: PORTRAIT_ASSET_KEYS.zhouShocked,
    happy: PORTRAIT_ASSET_KEYS.zhouHappy,
    awkward: PORTRAIT_ASSET_KEYS.zhouAwkward,
  },
  郑卿: {
    neutral: PORTRAIT_ASSET_KEYS.zheng,
    shocked: PORTRAIT_ASSET_KEYS.zhengShocked,
    happy: PORTRAIT_ASSET_KEYS.zhengHappy,
    awkward: PORTRAIT_ASSET_KEYS.zhengAwkward,
    // 2026-12-03：准备阶段那句梦话用「睡着的郑卿」（闭眼/头略歪/嘴角带笑/被子盖到胸口）。
    sleeping: PORTRAIT_ASSET_KEYS.zhengSleeping,
  },
  // 坤宁宫 3-B 闪回：闪回开口行带 cg 由全屏 CG 承载，立绘不显示（差分表仅为兜底登记）。
  '周全（回忆）': {
    neutral: PORTRAIT_ASSET_KEYS.zhou,
    frown: PORTRAIT_ASSET_KEYS.zhouFrown,
    shocked: PORTRAIT_ASSET_KEYS.zhouShocked,
    happy: PORTRAIT_ASSET_KEYS.zhouHappy,
    awkward: PORTRAIT_ASSET_KEYS.zhouAwkward,
  },
  // 小白的显示名会变（？？？ / 白色小精灵 / 小白），这里按「角色 id」登记。
  xiaobai: {
    neutral: PORTRAIT_ASSET_KEYS.xiaobai,
    thinking: PORTRAIT_ASSET_KEYS.xiaobaiThinking,
  },
};

/** 反查一张立绘 key 属于哪个角色（表情差分原地换图用）。 */
export function portraitOwnerOfKey(key: string): string | null {
  for (const [name, entry] of Object.entries(SPEAKER_PORTRAITS)) {
    if (entry?.key === key) return name;
  }
  if (XIAOBAI_PORTRAIT.key === key) return 'xiaobai';
  for (const [name, variants] of Object.entries(SPEAKER_PORTRAIT_EMOTIONS)) {
    if (Object.values(variants).includes(key)) return name;
  }
  return null;
}

/** 这个说话人在这句里的情绪差分 key；没登记/没图返回 null（回落基础立绘）。 */
function emotionPortraitKey(
  speaker: string | undefined,
  role: DialogueRole | undefined,
  emotion: PortraitEmotion | undefined,
): string | null {
  if (emotion === undefined) return null;
  const name = (speaker ?? '').trim();
  const hasOwnEmotions = Object.prototype.hasOwnProperty.call(SPEAKER_PORTRAIT_EMOTIONS, name);
  const exactSpeaker = Object.prototype.hasOwnProperty.call(SPEAKER_PORTRAITS, name);
  const canonical = isXiaobaiSpeaker(speaker, role)
    ? 'xiaobai'
    : hasOwnEmotions
      ? name
      : exactSpeaker
        ? null
        : name.includes('周全')
          ? '周全'
          : name.includes('郑卿')
            ? '郑卿'
            : null;
  if (canonical === null) return null;
  return SPEAKER_PORTRAIT_EMOTIONS[canonical]?.[emotion] ?? null;
}

/**
 * 查表：`undefined` = 旁白/空说话人（保持现状）；`null` = 明确无立绘（收脸）。
 *
 * 名字兜底按「角色身份」判（小白/矿工/周全），因为剧本里的显示名会变：
 * `？？？`、`莫名其妙出现的白色小精灵`、`白色小精灵` 都是小白。
 */
export function portraitForSpeaker(
  speaker?: string,
  role?: DialogueRole,
  emotion?: PortraitEmotion,
): SpeakerPortrait | null | undefined {
  const base = basePortraitForSpeaker(speaker, role);
  if (base === undefined || base === null) return base;
  const variant = emotionPortraitKey(speaker, role, emotion);
  return variant === null ? base : { key: variant, side: base.side };
}

function basePortraitForSpeaker(
  speaker?: string,
  role?: DialogueRole,
): SpeakerPortrait | null | undefined {
  if (isXiaobaiSpeaker(speaker, role)) return XIAOBAI_PORTRAIT;
  if (role === 'cining-eunuch') return EUNUCH_PORTRAIT;
  const name = (speaker ?? '').trim();
  if (name === '' || name === '旁白') return undefined;
  // 精确显示名优先：`周全（太监形态）` 必须在 `includes('周全')` 兜底之前命中自己的表项。
  if (Object.prototype.hasOwnProperty.call(SPEAKER_PORTRAITS, name)) {
    return SPEAKER_PORTRAITS[name] ?? null;
  }
  if (isMinerSpeaker(name) || name.includes('机器人')) {
    return { key: PORTRAIT_ASSET_KEYS.miner, side: 'left' };
  }
  if (name.includes('周全')) return { key: PORTRAIT_ASSET_KEYS.zhou, side: 'left' };
  return null;
}

/** 一句台词对应立绘该怎么处理；场景与单测共用这一个归约。 */
export type PortraitStep =
  | { readonly action: 'keep' }
  | {
      readonly action: 'show';
      readonly key: string;
      readonly side: 'left' | 'right';
      /**
       * 同一个人只是换表情（情绪差分）或同一张立绘换了说话人/站位：原地 soft 淡切，
       * 不播「从画面外滑入」的入场动画，否则每换一句人都要从边上飞进来一次。
       */
      readonly soft?: boolean;
    }
  | { readonly action: 'hide' };

/** 系统行以及由 CG / 黑场 / 压迫演出接管的画面都不叠半身像。 */
function lineSuppressesPortrait(
  line: Pick<DialogueLine, 'cg' | 'blackout' | 'dark' | 'getUp' | 'systemNote'>,
): boolean {
  return (
    line.systemNote === true ||
    line.cg !== undefined ||
    line.blackout !== undefined ||
    line.dark !== undefined ||
    // 趴在地上喘气的那一行：人还没站起来，不能挂一张站姿半身像。
    line.getUp === true
  );
}

/**
 * 台词开口前，把当前立绘对齐到说话人。
 *
 * - 同一个人已经在场 → `keep`：保留显式站位，不要每句都从画面边上滑回来；
 *   （`current` 带 `speaker` 且与 `line.speaker` 规范化后不同，或 `current.side` 与默认站位不同时，
 *   同 key 也不 `keep`——`太监甲`→`太监乙` 都是 eunuch 立绘但是两个人；返回 `show` `soft:true`
 *   移到新说话人 `entry.side` 并原地淡切提示换人；旧调用方只传 `{ key }` 时仍保持 `keep` 兼容。）
 * - 换人 → `show` 该角色的立绘与默认站位；
 * - 说话人明确没有立绘 / 未登记的陌生人 → `hide`（宁可空着，也不挂别人的脸）；
 * - 旁白 → `hide`（旁白不挂立绘，2026-11-25 用户要求）；
 * - CG/黑场行 → `hide`，CG 结束后的旁白也保持收脸，直到下一位有脸的人开口。
 */
export function reducePortraitForLine(
  line: Pick<
    DialogueLine,
    'speaker' | 'role' | 'cg' | 'blackout' | 'dark' | 'getUp' | 'systemNote' | 'portraitEmotion'
  >,
  current: {
    readonly key: string;
    readonly side?: 'left' | 'right';
    readonly speaker?: string;
  } | null,
): PortraitStep {
  if (lineSuppressesPortrait(line)) return current ? { action: 'hide' } : { action: 'keep' };
  const entry = portraitForSpeaker(line.speaker, line.role, line.portraitEmotion);
  // 旁白（undefined）与「明确没立绘」（null）都收脸：2026-11-25 用户明确「旁白时候不需要有立绘」。
  // 下一位说话人会重新入场；同一个人再开口时由 `DialoguePortrait` 走 soft 淡回来（不滑入）。
  if (entry === undefined || entry === null) {
    return current ? { action: 'hide' } : { action: 'keep' };
  }
  if (current?.key === entry.key) {
    const nextSpeaker = (line.speaker ?? '').trim();
    const prevSpeaker = (current.speaker ?? '').trim();
    if (nextSpeaker !== '' && prevSpeaker !== '' && nextSpeaker !== prevSpeaker) {
      // 同一张立绘但不同精确显示名：太监甲/乙（左右换位）、金吾卫甲/乙（同侧软切）、
      // 蒋妃 / 周全（蒋妃形态）等同 key 不同身体状态，都要刷新到当前说话人的站位并 soft 提示。
      return { action: 'show', key: entry.key, side: entry.side, soft: true };
    }
    if (current.side !== undefined && current.side !== entry.side) {
      return { action: 'show', key: entry.key, side: entry.side, soft: true };
    }
    return { action: 'keep' };
  }
  const soft =
    current !== null &&
    portraitOwnerOfKey(current.key) !== null &&
    portraitOwnerOfKey(current.key) === portraitOwnerOfKey(entry.key);
  return soft
    ? { action: 'show', key: entry.key, side: entry.side, soft: true }
    : { action: 'show', key: entry.key, side: entry.side };
}
