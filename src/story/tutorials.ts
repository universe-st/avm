/** 设置中的手动回看资料。操作引导由各场景按玩法条件触发，回看不写完成记录。 */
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
