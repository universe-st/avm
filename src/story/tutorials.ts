/**
 * 新手指引的文案与「一次只显示一条」的队列（2026-12-11 邮件 uid=255 第 4、7 条）。
 *
 * 用户原话（第 4 条）：「游戏开始时新手教程增加任务列表指引。进入御膳房前的宿舍自由活动期间
 * 增加物品栏、角色栏打开指引。御膳房探索新手教程增加地图指引、偷袭指引、潜伏指引。
 * 御膳房第一场战斗增加战斗新手指引。」
 *
 * 两条设计判断（交付报告里也写了）：
 * - **文案只在这里**：场景只引用 `TutorialId`，卡片长什么样（`src/ui/tutorial-tip.ts`）不碰文字。
 *   台词/系统提示的既有约定见硬规则 11（`src/story/` 是文案唯一真值）。
 * - **"一次只显示一条"是纯状态机**：两个条件同时满足时排队串行，不叠两张卡。
 *   队列在 `TutorialQueueState` 里，UI 只负责"开/关模态"，所以能单测（`test/tutorials.test.ts`）。
 *
 * 触发时机（场景里各一处）：
 * - `dorm.quests`：寝室首次移动后出现短提示，完整说明仅供回看；
 * - `dorm.menu`：命名段结束、进入准备阶段时出现短提示，完整说明仅供回看；
 * - `kitchen.controls`：御膳房正式流程第一次 `beginExplore()`（读档/重打回来不弹）；
 * - `battle.kitchen`：御膳房遭遇战开场卡关闭、玩家第一次可操作之前
 *   （金殿剧情战 `battle.ch01.first` 与沙盒不弹）。
 */

/** 教程 id：`<场景>.<主题>`。真值只有这一处，场景/设置/测试都引用它。 */
export type TutorialId = 'dorm.quests' | 'dorm.menu' | 'kitchen.controls' | 'battle.kitchen';

/** 一张卡片的数据：标题是二级说明（「任务追踪」），正文逐条渲染。 */
export interface TutorialTip {
  readonly id: TutorialId;
  /** 二级标题：卡片右上角的小字，说明"这一课讲什么"。 */
  readonly title: string;
  /**
   * 正文条目。
   *
   * 排版上限（390×844 实机、卡片 620 宽）：**最多 5 条、每条一行装得下**。
   * 620 − 2×26 内边距 − 圆点列 ≈ 540 设计 px，`md`（26px）一行约 20 个汉字。
   * **每条控制在 19.5 em 以内**是硬要求：Label 的 `maxLines: 2` 是"超了就截断"而不是加省略号，
   * 一段没有空格的 20+ 字长句会被硬拆成「20 字 + 剩 2 字」两行，再把后面的话挤到第三行直接切掉
   * （2026-12-11 实测：「…等级、属性、当前 HP 都能查」就被切成了「…属性、当前」）。
   * `test/tutorials.test.ts` 按 em 宽度逐条守着。
   */
  readonly lines: readonly string[];
}

/**
 * 全部教程的固定顺序（设置里的已读表、测试遍历、按钮调试都用它，别再手写第二份）。
 */
export const TUTORIAL_IDS: readonly TutorialId[] = [
  'dorm.quests',
  'dorm.menu',
  'kitchen.controls',
  'battle.kitchen',
];

/**
 * 教程文案。
 *
 * **必须与现行规则一致**：2026-12-11 邮件第 5 条把「偷袭」改成了
 * 「背刺成功不进战斗 + 变成对方的样子 10 秒；被发现时按 K 攻击」，
 * 文案里不要再写「偷袭进入战斗」这类旧规则。
 */
export const TUTORIAL_TIPS: Readonly<Record<TutorialId, TutorialTip>> = {
  'dorm.quests': {
    id: 'dorm.quests',
    title: '任务追踪',
    lines: [
      '方向键或 WASD 移动，靠近郑卿按 E。',
      '点左上角「任务」，打开任务列表。',
      '详情里点「追踪」，这条就点亮。',
      '目标头上有黄色五角星；出屏看蓝色箭头。',
      '一次只能追一条；没目标的不能追。',
    ],
  },
  'dorm.menu': {
    id: 'dorm.menu',
    title: '菜单 · 角色与物品',
    lines: [
      '右上角「菜单」里有「角色」和「物品」。',
      '「角色」页看等级、属性和当前 HP。',
      '「物品」页是背包：查看、使用道具。',
      '点标有「新」的物品查看详情。',
      '继续翻找床和桌子，或找小白出发。',
    ],
  },
  'kitchen.controls': {
    id: 'kitchen.controls',
    title: '探索 · 地图 / 偷袭 / 潜行',
    lines: [
      '移动时按住 R 跑步；视锥会被墙挡住。',
      '右侧空白拖鼠标转向，右上看地图。',
      '背后按 K 偷袭：不进战斗，变身 10 秒。',
      '被发现时按 K 攻击；? 先手，! 按速度。',
      '贴墙按 Shift 潜行：更慢更隐蔽。',
    ],
  },
  'battle.kitchen': {
    id: 'battle.kitchen',
    title: '战斗 · 御膳房遭遇战',
    lines: [
      '攻击：先选技能，再点敌人。',
      '顶部跑条决定行动顺序，速度快的先动。',
      '技能耗意志点；普攻和待机是保底动作。',
      '防御可以减伤，顶不住就先防一下。',
    ],
  },
};

/**
 * 触屏设备上替换的正文条目（寝室移动与交互、御膳房操作）。
 *
 * 手机没有实体键盘：`K` / `Shift` 会让玩家去找不存在的键。这里只把「按什么键」
 * 换成底部操作条上真实存在的按钮名（「偷袭」「攻击」「潜行」），
 * 规则信息（不进战斗、变身 10 秒、? 先手、! 按速度、贴墙）一个字都不删。
 * 键是行下标：移动与观察分别提示当前设备的操作。
 */
const TOUCH_LINE_OVERRIDES: Readonly<
  Partial<Record<TutorialId, Readonly<Record<number, string>>>>
> = {
  'dorm.quests': { 0: '拖动摇杆，靠近郑卿点交互按钮。' },
  'kitchen.controls': {
    0: '左手推摇杆移动，墙会挡住视线。',
    1: '右侧空白滑动转向，右上看地图。',
    2: '背后点「偷袭」：不进战斗，变身 10 秒。',
    3: '被发现时点「攻击」；? 先手，! 按速度。',
    4: '贴墙点「潜行」：更慢更隐蔽。',
  },
};

/**
 * 按 id 取文案；未知 id 由类型系统挡住（运行期只可能是被外部数据污染）。
 *
 * `touch` 是**显式入参**（不在这个纯函数里读设备）：调用方在开卡那一拍
 * 用 `isTouchUi()` 判定后传进来，文案层因此仍可单测两端。
 * 默认右手布局下，桌面原样返回 `TUTORIAL_TIPS[id]`。左手布局替换移动和观察方向；
 * 单手扇形右手镜像移动、两侧空白都能观察。
 */
export function tutorialTip(
  id: TutorialId,
  touch = false,
  hand: 'left' | 'right' = 'right',
  layout: 'column' | 'arc' | 'fan' = 'column',
): TutorialTip {
  const tip = TUTORIAL_TIPS[id];
  const overrides = touch ? TOUCH_LINE_OVERRIDES[id] : undefined;
  // 右手扇形把轮盘放到右侧（移动提示镜像）；单手扇形两侧空白都能观察，不写死某一侧。
  const moveMirror = layout === 'fan' ? hand === 'right' : hand === 'left';
  const blankSide = layout === 'fan' ? '两侧空白' : hand === 'left' ? '左侧空白' : null;
  if (!overrides && id !== 'kitchen.controls') return tip;
  if (!overrides && id === 'kitchen.controls' && !moveMirror && blankSide === null) return tip;
  return {
    ...tip,
    lines: tip.lines.map((line, index) => {
      let text = overrides?.[index] ?? line;
      if (moveMirror) text = text.replace('左手推', '右手推');
      if (blankSide !== null) text = text.replace('右侧空白', blankSide);
      return text;
    }),
  };
}

/** 是不是已知教程 id（`parseSettings()` 用它清洗 localStorage 里的脏值）。 */
export function isTutorialId(value: unknown): value is TutorialId {
  return typeof value === 'string' && (TUTORIAL_IDS as readonly string[]).includes(value);
}

/* ------------------------------------------------------------------ *
 * 「一次只显示一条」的队列（纯状态机，UI 只照它开/关模态）
 * ------------------------------------------------------------------ */

export interface TutorialQueueState {
  /** 排队等待显示的 id（不含正在显示的那条）。 */
  readonly pending: readonly TutorialId[];
  /** 现在正在显示的 id；`null` = 界面上没有教程卡。 */
  readonly showing: TutorialId | null;
}

export const EMPTY_TUTORIAL_QUEUE: TutorialQueueState = { pending: [], showing: null };

/**
 * 请求显示一条教程。
 *
 * 三种情况原样返回（不产生"再弹一次"的副作用）：
 * - 已经看过（`hasSeen`）——全局「见过就不再弹」，新周目也不重复；
 * - 已经在排队或正在显示——同一帧里多次触发只算一次。
 *
 * 没有卡片在显示时立即出队（`showing` 变成它），否则排在队尾等前一条关掉。
 */
export function enqueueTutorial(
  state: TutorialQueueState,
  id: TutorialId,
  hasSeen: (id: TutorialId) => boolean,
): TutorialQueueState {
  if (hasSeen(id) || state.showing === id || state.pending.includes(id)) return state;
  if (state.showing === null) return { pending: state.pending, showing: id };
  return { pending: [...state.pending, id], showing: state.showing };
}

/**
 * 关掉正在显示的那条：队首补位（`showing` 变成下一条，没有就 `null`）。
 *
 * 幂等：没有卡片在显示时原样返回，所以"场景销毁时兜底关一次"不会把队列推进两次。
 */
export function closeShowingTutorial(state: TutorialQueueState): TutorialQueueState {
  if (state.showing === null) return state;
  const [next, ...rest] = state.pending;
  return { pending: rest, showing: next ?? null };
}

/** 队列里还剩多少条要显示（含正在显示的）。验收脚本用它断言"同一次会话不重复弹"。 */
export function tutorialQueueLength(state: TutorialQueueState): number {
  return state.pending.length + (state.showing === null ? 0 : 1);
}
