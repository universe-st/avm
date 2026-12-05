import { itemCount, type RunStateV1 } from '../rpg/run-state';
import type { DialogueLine } from './dialogue';

/**
 * 第一章第一节 · 准备阶段（prep）在小白身边的「出发前剧情」剧本（唯一真值）。
 *
 * 时间点：命名段播完、交回自由活动之后，玩家走到小白身边开口。
 * 这一段不是「问完就消失」的提问清单，而是**出发前的枢纽菜单**：
 *
 * ```
 * 开场句 → 四个选项（始终都在）
 *   ├─ 选项 1「我可以做什么准备？」→ 分支 → 回到同一菜单
 *   ├─ 选项 2「郑卿现在怎么样了？」→ 分支 → 回到同一菜单
 *   ├─ 选项 3「我再去准备一下。」→ 关窗、回自由活动（不播台词、不推进流程）
 *   └─ 选项 4「准备好了。」→ 出发句 →（白闪）→ 结束卡 / 第二节
 * ```
 *
 * 与战后提问菜单（`src/story/inquiry.ts`）的区别：那边问过的问题会从菜单里消失，
 * 这边**问过也还在**（玩家可以反复问，直到自己选「准备好了」）。
 * 状态机在 `src/story/prep-hub.ts`，UI 复用 `src/ui/story-choice.ts`（按钮不写编号）。
 *
 * 台词来自 2026-12-03 用户邮件（uid=233「avm-剧情添加」），逐字落地，不做改写/精简。
 */

/** 这一段里小白的显示名（已经定名，不再是「白色小精灵」）。 */
export const CH01_PREP_XIAOBAI_SPEAKER = '小白';

const xiaobai = (text: string): DialogueLine => ({
  speaker: CH01_PREP_XIAOBAI_SPEAKER,
  role: 'xiaobai',
  text,
});

/** 走到小白身边开口后的开场句（出三选项菜单之前）。 */
export const CH01_PREP_OPENING: readonly DialogueLine[] = [
  xiaobai('你可以先准备一下，准备好了就开始任务。'),
];

/**
 * 四个选项的文案与顺序（2026-12-05 用户要求新增第 3 项「我再去准备一下。」）。
 *
 * 「我再去准备一下。」= 关窗回自由活动，**不带任何台词**、也不推进流程：
 * 玩家想回去翻床/桌，再走回来跟小白开口即可。
 * 「准备好了。」保持在最后——它是唯一会出发的选项，位置不该被夹在中间。
 *
 * 按钮上**不写编号**（沿用 `src/ui/story-choice.ts` 的既有规矩）；
 * `label` 是唯一真值，场景只把这张表交给 `openStoryChoice()`。
 */
export const CH01_PREP_CHOICES = [
  { id: 'ask', label: '我可以做什么准备？' },
  { id: 'zheng', label: '郑卿现在怎么样了？' },
  { id: 'later', label: '我再去准备一下。' },
  { id: 'ready', label: '准备好了。' },
] as const satisfies readonly { readonly id: Ch01PrepChoiceId; readonly label: string }[];

/** 选项 id；与 `CH01_PREP_CHOICES` 一一对应。 */
export type Ch01PrepChoiceId = 'ask' | 'zheng' | 'later' | 'ready';

/**
 * 选项 1 的固定台词（变体那句与黄色系统行由 `prep-hub.ts` 按背包拼在中段/结尾）。
 *
 * 「建议：可以吃点东西。」里的双冒号是原文，不要改成「：」以外的写法。
 */
export const CH01_PREP_ASK_LEAD: readonly DialogueLine[] = [
  { speaker: '周全', text: '不过话又说回来了，我能准备点啥啊？' },
  xiaobai('建议：可以吃点东西。'),
  { speaker: '周全', text: '什么？' },
  xiaobai('从碳基生物的特性来看，对美食的回忆会成为你在梦域中活动的助力。'),
];

/**
 * 选项 1 里「还好留了点零食……」/「我记得宿舍里有些零食……」是**同一条台词的两个变体**。
 *
 * 判定按背包三样（辣条 / 小馒头 / 方便面粉包）是否都拿过——不是看床/桌的 `loot.*` flag：
 * 玩家可能只翻了一处，或者用掉了其中一样。
 */
export const CH01_PREP_SNACK_LINES = {
  stocked: { speaker: '周全', text: '还好留了点零食……' },
  empty: { speaker: '周全', text: '我记得宿舍里有些零食……去找找吧……' },
} as const satisfies Readonly<Record<PrepSnackVariant, DialogueLine>>;

/**
 * 黄色系统提示行（出现在对话框正文，**不显示「系统」二字**）。
 *
 * `systemNote` 是表现型行 cue（见 `DIALOGUE_CUE_KINDS`）：只有这一行真的被看见才按系统黄渲染，
 * 跳过时不补一个「凭空出现的系统提示」。说话人名字由 `speakerLabel()` 收掉，正文色由
 * `TONE_TEXT_COLOR.system` 给。
 */
export const CH01_PREP_SYSTEM_NOTE: DialogueLine = {
  speaker: '系统',
  text: '现实中获取的食物，可以带进梦域空间里使用。只要你能回忆起它们的味道。',
  systemNote: true,
};

/** 选项 2 分支：郑卿的近况（含他睡着的那句，立绘走 `portraitEmotion: 'sleeping'`）。 */
export const CH01_PREP_STATUS_LINES: readonly DialogueLine[] = [
  { speaker: '周全', text: '老郑现在还好吗？' },
  xiaobai('探测显示，矿点正在初步建设中。郑卿正处于深度睡眠状态。目前生命体征尚且稳定。'),
  // 用「睡着的郑卿」立绘（`SPEAKER_PORTRAIT_EMOTIONS.郑卿.sleeping`）：闭眼、头略歪、嘴角带笑。
  { speaker: '郑卿', text: '……呼噜噜……朕……好香……呼噜噜……', portraitEmotion: 'sleeping' },
  { speaker: '周全', text: '这皇帝梦可给这小子做美了。' },
  { speaker: '周全', text: '不成，得快点让他醒过来，怎么能就让他一个爽？' },
  xiaobai('……'),
  { speaker: '旁白', text: '小白打量着你，露出难以理解的表情。' },
  xiaobai('表达符合人类情绪模型-嫉妒，与“友情”判断出现矛盾，正在更新数据……'),
  { speaker: '周全', text: '呃……我开玩笑的，哈哈。' },
];

/** 选项 3 分支：出发。播完这一句就白闪、进结束卡（第二节入口）。 */
export const CH01_PREP_READY_LINES: readonly DialogueLine[] = [
  { speaker: '周全', text: '我准备好了，出发吧。' },
  xiaobai('好的。正在搜寻梦域空间中的矿工防备薄弱点……搜索完成，准备进入。'),
];

/** 三样零食在背包里的数量（`prep` 里由 run 现算，不写进存档）。 */
export interface PrepSnackCounts {
  readonly spicy: number;
  readonly bun: number;
  readonly flour: number;
}

export function prepSnackCounts(run: RunStateV1): PrepSnackCounts {
  return {
    spicy: itemCount(run, 'spicy'),
    bun: itemCount(run, 'bun'),
    flour: itemCount(run, 'flour'),
  };
}

/** 三样都拿过才算「有零食」：只翻了一处、或者用掉了某一样都走「没有」那版。 */
export function hasAllPrepSnacks(counts: PrepSnackCounts): boolean {
  return counts.spicy > 0 && counts.bun > 0 && counts.flour > 0;
}

export type PrepSnackVariant = 'stocked' | 'empty';

export function prepSnackVariant(counts: PrepSnackCounts): PrepSnackVariant {
  return hasAllPrepSnacks(counts) ? 'stocked' : 'empty';
}

/** 选项 1 里那句台词的具体变体（纯函数：同样的背包永远同一句）。 */
export function prepSnackLine(counts: PrepSnackCounts): DialogueLine {
  return CH01_PREP_SNACK_LINES[prepSnackVariant(counts)];
}

/** 全部台词（按播放顺序），供「每句都逐字存在」「每个跳过点」这类测试遍历。 */
export const CH01_PREP_ALL_LINES: readonly DialogueLine[] = [
  ...CH01_PREP_OPENING,
  ...CH01_PREP_ASK_LEAD,
  CH01_PREP_SNACK_LINES.stocked,
  CH01_PREP_SNACK_LINES.empty,
  CH01_PREP_SYSTEM_NOTE,
  ...CH01_PREP_STATUS_LINES,
  ...CH01_PREP_READY_LINES,
];
