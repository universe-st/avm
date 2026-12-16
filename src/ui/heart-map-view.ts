import type { HeartBranchRow, HeartNodeRow } from './rpg-menu-model';

/**
 * 心图页（星盘 / 天赋分支图）的纯几何与纯状态判定。
 *
 * UI（`src/ui/rpg-menu.ts` 的 `buildHeartPage`）与单测（`test/heart-map-view.test.ts`）共用这一份：
 * 画布尺寸、中心、7 条分支的角度、四档半径、28 个节点圆心、分支标签框，全部只在这里算一次。
 *
 * 不依赖 Phaser、不依赖主题、不读存档：颜色与绘制在 UI 层，这里只有数。
 */

/** 星盘画布尺寸（设计 px）：菜单内容宽 616，高度按 7×4 的星盘留白定。 */
export const HEART_MAP_CANVAS = { width: 616, height: 560 } as const;
/** 星盘中心 = 画布正中（「本心」徽记的位置）。 */
export const HEART_MAP_CENTER = { x: 308, y: 280 } as const;

/** 仁义（`heartRows` 第一条）在正上方，其余按顺序顺时针每 360/7 一条。 */
export const HEART_BRANCH_START_DEG = -90;
export const HEART_BRANCH_STEP_DEG = 360 / 7;

/**
 * 四档节点到中心的半径（设计 px）。
 *
 * 相邻两档间距固定 54：比两档的半径和（42 / 46 / 50）大 12 / 8 / 4 px，
 * 所以**同一分支上的圆之间有真的缝**，金色连线能露出来（贴在一起就只剩一串圆饼）。
 * 分支之间（夹角 51.43°）在最小半径 78 处的弦长也有 68，四档处 209，离得很开。
 */
export const HEART_TIER_RADII = [78, 132, 186, 240] as const;

/**
 * 四档节点的**视觉直径**（设计 px）：残片 → 瑰宝逐级变大，最后两档落在 48–52。
 *
 * 这是「档位」的第二重编码（第一重是节点下方的星点数量）：越靠近外圈的节点越大，
 * 一眼能看出这条分支点到了哪一段。靠近中心的残片节点必须更小，否则 80 半径处会压住「本心」徽记。
 */
export const HEART_TIER_DIAMETERS = [40, 44, 48, 52] as const;
export const HEART_TIER_COUNT = HEART_TIER_DIAMETERS.length;

/**
 * 节点触控热区边长（设计 px）。
 *
 * 比视觉直径大（40–52 → 56），保证手指点得中；代价是相邻两档的热区在射线方向上**重叠 4–8px**
 * （档间距 50–52 < 56）。重叠带落在两圆之间的缝里，且后加入的（外圈）节点在上层，
 * 所以只会把「点在缝里」判成外圈那个 —— 比要求「热区 ≥56」而把热区缩到 46 更划算。
 */
export const HEART_NODE_HIT_SIZE = 56;

/** 「本心」徽记的显示边长（设计 px）。 */
export const HEART_CORE_SIZE = 100;

/**
 * 分支标签框（设计 px）：两行字（品格名 + 当前加成）在这个框里居中排。
 *
 * 单测用同一个框判「标签不出界、不压节点、彼此不重叠」；UI 用同一个框摆 Text，
 * 所以测试里绿了就是屏幕上真的没压。
 */
export const HEART_LABEL_BOX = { width: 122, height: 48 } as const;

/** 标签在框内怎么对齐：贴画布左/右边的两条用 left/right，其余居中。 */
export type HeartLabelAlign = 'left' | 'center' | 'right';

/** 星点（装饰用的小亮点）。 */
export interface HeartStar {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly alpha: number;
}

/**
 * 星盘上的零星亮点（40 颗，落在 116–234 半径的环带里）。
 *
 * **确定性生成**：固定种子 + 线性同余，不用 `Math.random()` ——
 * 预览要求「同一 seed 同一画面」，装饰也不能例外（见 AGENTS.md 规则 14）。
 * 落在环带内就不会挤在「本心」徽记上，也不会压到画布边。
 */
export const HEART_STARS: readonly HeartStar[] = buildHeartStars();

function buildHeartStars(): HeartStar[] {
  let seed = 20261216;
  const next = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const stars: HeartStar[] = [];
  for (let index = 0; index < 40; index += 1) {
    const angle = next() * Math.PI * 2;
    const distance = 116 + next() * 118;
    stars.push({
      x: HEART_MAP_CENTER.x + Math.cos(angle) * distance,
      y: HEART_MAP_CENTER.y + Math.sin(angle) * distance,
      radius: 0.6 + next() * 1.2,
      alpha: 0.06 + next() * 0.1,
    });
  }
  return stars;
}

export interface HeartPoint {
  readonly x: number;
  readonly y: number;
}

export interface HeartLabelLayout extends HeartPoint {
  readonly align: HeartLabelAlign;
}

export interface HeartBranchLayout {
  /** 在 `heartRows` 里的顺序（0 = 仁义，正上方）。UI 与单测都靠它对上分支。 */
  readonly index: number;
  /** 从 `heartRows` 透传的品格 key（`kind` / `brave` …），只用于断言顺序一致。 */
  readonly virtue: string;
  /** 这条射线的角度（度，-180..180）。 */
  readonly angleDeg: number;
  /** 四个节点（残片→瑰宝）的圆心，与 `HeartBranchRow.nodes` 一一对应。 */
  readonly nodes: readonly HeartPoint[];
  /** 标签框中心与框内对齐。 */
  readonly label: HeartLabelLayout;
}

/**
 * 分支标签锚点（相对画布中心：dx 向右、dy 向下），逐个调出来的。
 *
 * 为什么不是「沿射线再往外推一格」：画布高 560、中心在 280，正上方那条分支的第四档节点
 * 已经在 y = 46、半径 26，再往上没有 48px 高的两行标签。所以标签统一摆在星盘外缘的空档里：
 * - 正上方（仁义）与下方两条（谦逊 / 理性）摆到分支末端的**侧面**；
 * - 其余四条尽量沿自己的射线方向落在画布边缘内。
 * 这组数字由 `test/heart-map-view.test.ts` 把守（出界 / 压节点 / 互相重叠都会红）。
 */
const HEART_LABEL_ANCHORS: readonly { readonly dx: number; readonly dy: number; readonly align: HeartLabelAlign }[] = [
  { dx: 95, dy: -224, align: 'left' }, // 仁义（正上）：末端右侧
  { dx: 241, dy: -210, align: 'center' }, // 勇敢（右上）
  { dx: 218, dy: -14, align: 'center' }, // 忠诚（右）
  { dx: 196, dy: 206, align: 'center' }, // 谦逊（右下）：末端右侧
  { dx: -196, dy: 206, align: 'center' }, // 理性（左下）：末端左侧
  { dx: -218, dy: -14, align: 'center' }, // 勤奋（左）
  { dx: -241, dy: -210, align: 'center' }, // 节制（左上）
];

/** 第 `index` 条分支的射线角度（度）。越界/非整数一律抛错，避免静默画出第 8 条分支。 */
export function heartBranchAngleDeg(index: number): number {
  if (!Number.isInteger(index) || index < 0 || index > 6) {
    throw new Error(`heartBranchAngleDeg: 分支下标越界 ${index}`);
  }
  return HEART_BRANCH_START_DEG + HEART_BRANCH_STEP_DEG * index;
}

function polar(angleDeg: number, radius: number): HeartPoint {
  const radians = (angleDeg * Math.PI) / 180;
  return {
    x: HEART_MAP_CENTER.x + Math.cos(radians) * radius,
    y: HEART_MAP_CENTER.y + Math.sin(radians) * radius,
  };
}

/** 第 `branch` 条分支、第 `tier` 档（0=残片 … 3=瑰宝）的节点圆心。 */
export function heartNodePoint(branch: number, tier: number): HeartPoint {
  if (!Number.isInteger(tier) || tier < 0 || tier >= HEART_TIER_COUNT) {
    throw new Error(`heartNodePoint: 档位越界 ${tier}`);
  }
  return polar(heartBranchAngleDeg(branch), HEART_TIER_RADII[tier]!);
}

/** 第 `index` 条分支的标签（框中心 + 框内对齐）。 */
export function heartBranchLabel(index: number): HeartLabelLayout {
  heartBranchAngleDeg(index);
  const anchor = HEART_LABEL_ANCHORS[index]!;
  return {
    x: HEART_MAP_CENTER.x + anchor.dx,
    y: HEART_MAP_CENTER.y + anchor.dy,
    align: anchor.align,
  };
}

/** 标签框的左/上/右/下（设计 px，画布坐标系）。UI 摆 Text 与单测判重叠都用它。 */
export function heartLabelBox(label: HeartLabelLayout): {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
} {
  const halfWidth = HEART_LABEL_BOX.width / 2;
  const halfHeight = HEART_LABEL_BOX.height / 2;
  return {
    left: label.x - halfWidth,
    top: label.y - halfHeight,
    right: label.x + halfWidth,
    bottom: label.y + halfHeight,
  };
}

/**
 * 把 `heartRows` 的分支顺序摊成星盘几何。
 *
 * `virtues` 只用来**透传顺序**（单测断言「第 i 条几何 = 第 i 条分支」），几何本身与品格无关；
 * 数量不是 7 时直接抛错 —— 画 8 条分支的星盘只会挤成一团，宁可在开发期炸掉。
 */
export function heartMapLayout(virtues: readonly string[]): HeartBranchLayout[] {
  if (virtues.length !== 7) {
    throw new Error(`heartMapLayout: 需要 7 条分支，收到 ${virtues.length}`);
  }
  return virtues.map((virtue, index) => ({
    index,
    virtue,
    angleDeg: heartBranchAngleDeg(index),
    nodes: [0, 1, 2, 3].map((tier) => heartNodePoint(index, tier)),
    label: heartBranchLabel(index),
  }));
}

/* ------------------------------------------------------------------ *
 * 节点状态 → 视觉档（连线与圆环共用同一套判定）
 * ------------------------------------------------------------------ */

/**
 * 节点的四种视觉状态：
 * - `unlocked` 已点亮（金色常亮）；
 * - `unlockable` 前置满足且碎片够（金色描边 + 呼吸光晕，唯一「现在能点」的样子）；
 * - `short` 前置满足但碎片不足（金色暗描边）；
 * - `locked` 前置没点亮（暗色低透明）。
 */
export type HeartNodeVisualState = 'unlocked' | 'unlockable' | 'short' | 'locked';

/** 只读三个布尔，方便单测直接喂字面量。 */
export interface HeartNodeFlags {
  readonly unlocked: boolean;
  readonly available: boolean;
  readonly canUnlock: boolean;
}

export function heartNodeVisualState(node: HeartNodeFlags): HeartNodeVisualState {
  if (node.unlocked) return 'unlocked';
  if (!node.available) return 'locked';
  return node.canUnlock ? 'unlockable' : 'short';
}

/** 连线样式：亮金实线 / 金色虚线（可点亮）/ 暗金虚线（碎片不足）/ 暗金细线（未解锁）。 */
export type HeartLinkStyle = 'lit' | 'ready' | 'faint' | 'locked';

/**
 * 中心→节点1→…→节点4 每一段怎么画。
 *
 * 只看**子节点**的状态（父节点已点亮才有资格谈「下一段」）：子节点本身已点亮 = 这一段亮着；
 * 子节点可点亮/碎片不足 = 虚线预告；其余 = 暗线。
 */
export function heartLinkStyle(parentUnlocked: boolean, child: HeartNodeVisualState): HeartLinkStyle {
  if (child === 'unlocked') return 'lit';
  if (!parentUnlocked) return 'locked';
  if (child === 'unlockable') return 'ready';
  return 'faint';
}

/** `heartLinkStyle` 的纯数值（线宽 / 透明度 / 是否虚线），UI 只消费这一份，别在页面里再写一套。 */
export interface HeartLinkPaint {
  readonly width: number;
  readonly alpha: number;
  readonly dashed: boolean;
  /** 额外画一条更粗的半透明发光底线（只有点亮段有）。 */
  readonly glow: boolean;
}

export const HEART_LINK_PAINT: Readonly<Record<HeartLinkStyle, HeartLinkPaint>> = {
  lit: { width: 3, alpha: 0.95, dashed: false, glow: true },
  ready: { width: 2.5, alpha: 0.62, dashed: true, glow: false },
  faint: { width: 2, alpha: 0.34, dashed: true, glow: false },
  locked: { width: 1.5, alpha: 0.16, dashed: false, glow: false },
};

/* ------------------------------------------------------------------ *
 * 默认选中 / 详情面板取数
 * ------------------------------------------------------------------ */

/**
 * 打开心图页时先选中谁：第一个「可点亮」的节点（前置满足且碎片够），
 * 一个都没有就退回第一条分支的首节点 —— 保证详情面板永远有内容、按钮有明确对象。
 */
export function defaultHeartNodeId(branches: readonly HeartBranchRow[]): string | null {
  for (const branch of branches) {
    for (const node of branch.nodes) {
      if (!node.unlocked && node.available && node.canUnlock) return node.id;
    }
  }
  return branches[0]?.nodes[0]?.id ?? null;
}

export interface HeartNodeSelection {
  readonly branch: HeartBranchRow;
  readonly node: HeartNodeRow;
  /** 详情面板标题：`勇敢 · 瑰宝`。 */
  readonly title: string;
}

/** 按节点 id 在分支行里找选中项（找不到 = 该节点已不在当前角色的心图上）。 */
export function heartNodeSelection(
  branches: readonly HeartBranchRow[],
  nodeId: string | null,
): HeartNodeSelection | null {
  if (!nodeId) return null;
  for (const branch of branches) {
    const node = branch.nodes.find((entry) => entry.id === nodeId);
    if (node) return { branch, node, title: `${branch.name} · ${node.tierName}` };
  }
  return null;
}

/** 节点视觉直径（档位越靠外越大）。 */
export function heartNodeDiameter(tier: number): number {
  return HEART_TIER_DIAMETERS[tier] ?? HEART_TIER_DIAMETERS[0]!;
}

/**
 * 品格徽记 `Image` 的框（左上角 + 边长）：比节点圆小一圈，四周留出金环的位置。
 *
 * 36 / 40 / 44 / 48 的圆 → 24 / 28 / 32 / 36 的徽记，徽记不压金环、也不挡下方的档位星点。
 */
export function heartNodeIconRect(point: HeartPoint, tier: number): {
  readonly left: number;
  readonly top: number;
  readonly size: number;
} {
  const size = heartNodeDiameter(tier) - 12;
  return { left: point.x - size / 2, top: point.y - size / 2, size };
}