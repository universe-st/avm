/**
 * 屏幕「区域地图」面板的纯几何 / 配色 / 文案真值（不 import Phaser，单测直接吃）。
 *
 * 御膳房与慈宁宫共用 `area-map.ts` 的同一份画法与打开逻辑；这里只放可测的常量与布局函数。
 */

/** 打开地图后这一下 pointerdown 不立刻关地图的防误触窗口（毫秒）。 */
export const AREA_MAP_IGNORE_POINTER_MS = 160;

/** 统一配色（御膳房夜色底图风格）。 */
export const AREA_MAP_PALETTE = {
  /** 未探索格整格涂黑 + 画布底色（与世界里暗幕同色）。 */
  background: '#05060a',
  /** 极淡网格。 */
  grid: 'rgba(242, 239, 230, 0.06)',
  /** 分区标题：暗底条 + 米黄字（只画去过的区）。 */
  zoneBackdrop: 'rgba(5, 6, 10, 0.62)',
  zoneText: 'rgba(242, 239, 230, 0.92)',
  zoneFont: '600 13px "Songti SC", "Noto Serif CJK SC", serif',
  /** 玩家：金色圆点 + 外环；慈宁宫在圆点下再叠朝向扇形。 */
  playerHalo: 'rgba(5, 6, 10, 0.65)',
  playerDot: '#ffd166',
  playerRing: 'rgba(255, 209, 102, 0.75)',
  playerWedge: 'rgba(255, 209, 102, 0.55)',
  /** 画布外框。 */
  border: 'rgba(242, 239, 230, 0.22)',
  /** 门 / 桥 / 狮 / 出口：开 = 暖金，关 = 冷灰；形状区分不靠颜色。 */
  markerOpen: '#ffd166',
  markerClosed: '#aab3c0',
  markerOutline: 'rgba(5, 6, 10, 0.92)',
} as const;

/** 面板文案（与御膳房一致）。 */
export const AREA_MAP_TEXTS = {
  /** 底部说明：「深色 = 还没去过」。 */
  hint: '深色 = 还没去过',
  /** 底部关闭提示。 */
  close: '点任意处关闭',
  /** 标题后缀：`${地点} · 地图`。 */
  titleSuffix: ' · 地图',
} as const;

/** 屏幕层夜色遮罩。 */
export const AREA_MAP_SCRIM = { color: 0x05060a, alpha: 0.88 } as const;

/** 标题 / 底部提示 / 关闭提示的字号、颜色与描边（御膳房原值）。 */
export const AREA_MAP_TEXT_STYLE = {
  title: { size: 26, color: 0xf2efe6, bold: true, stroke: 4 },
  hint: { size: 16, color: 0x9aa3b2, stroke: 3 },
  close: { size: 18, color: 0xffd166, stroke: 3 },
} as const;

export interface AreaMapLayoutInput {
  readonly designWidth: number;
  readonly designHeight: number;
  readonly cols: number;
  readonly rows: number;
  /** 预览画布每格像素（48×72 @12 → 576×864；32×64 @12 → 384×768）。 */
  readonly tile: number;
}

export interface AreaMapLayoutPlan {
  readonly designWidth: number;
  readonly designHeight: number;
  readonly cols: number;
  readonly rows: number;
  readonly tile: number;
  /** 缩放前的地图纹理尺寸（也是画布尺寸）。 */
  readonly mapWidth: number;
  readonly mapHeight: number;
  /** 屏幕适配倍率：正常竖屏 390×844 下为 1（不放大，只在大图/矮屏时缩）。 */
  readonly fit: number;
  readonly centerX: number;
  readonly centerY: number;
  readonly scaledWidth: number;
  readonly scaledHeight: number;
  readonly mapLeft: number;
  readonly mapTop: number;
  readonly mapRight: number;
  readonly mapBottom: number;
  readonly titleY: number;
  readonly hintY: number;
  readonly closeY: number;
}

/**
 * 面板布局纯函数：标题在图上、提示与关闭提示在图下，整块在 720×设计高内不溢出、文字不叠。
 *
 * 御膳房原实现：居中 x=360，y=height/2+18，标题 mapTop-30，提示 mapBottom+26，关闭 mapBottom+62。
 * 这里对两关用同一份公式；`fit=1` 时与御膳房改前逐像素同坐标。
 */
export function planAreaMapLayout(input: AreaMapLayoutInput): AreaMapLayoutPlan {
  const { designWidth, designHeight, cols, rows, tile } = input;
  const mapWidth = cols * tile;
  const mapHeight = rows * tile;
  const fit = Math.max(0.01, Math.min(1, (designHeight - 260) / mapHeight, (designWidth - 56) / mapWidth));
  const scaledWidth = mapWidth * fit;
  const scaledHeight = mapHeight * fit;
  const centerX = designWidth / 2;
  const centerY = designHeight / 2 + 18;
  const mapLeft = centerX - scaledWidth / 2;
  const mapTop = centerY - scaledHeight / 2;
  const mapRight = mapLeft + scaledWidth;
  const mapBottom = mapTop + scaledHeight;
  return {
    designWidth, designHeight, cols, rows, tile,
    mapWidth, mapHeight, fit,
    centerX, centerY, scaledWidth, scaledHeight,
    mapLeft, mapTop, mapRight, mapBottom,
    titleY: mapTop - 30,
    hintY: mapBottom + 26,
    closeY: mapBottom + 62,
  };
}

/** 世界像素 → 设计像素（面板布局内；用于御膳房首次看地图时聚光指向玩家的金点）。 */
export function areaMapPointToDesign(
  plan: AreaMapLayoutPlan,
  worldX: number,
  worldY: number,
  roomTileSize: number,
): { x: number; y: number } {
  const ratio = (plan.tile * plan.fit) / roomTileSize;
  return { x: plan.mapLeft + worldX * ratio, y: plan.mapTop + worldY * ratio };
}

/** 分区标题是否该画：分区矩形 [c0,r0,c1,r1]（闭区间）内至少有一格去过。 */
export function areaMapZoneSeen(
  explored: ReadonlySet<string>,
  rect: readonly [number, number, number, number],
): boolean {
  const [c0, r0, c1, r1] = rect;
  for (let row = r0; row <= r1; row += 1) {
    for (let col = c0; col <= c1; col += 1) {
      if (explored.has(`${col},${row}`)) return true;
    }
  }
  return false;
}

/**
 * 把分区矩形收敛到地图网格内（闭区间格坐标）。
 *
 * 兜底防呆：调用方一旦把世界像素当格坐标传进来（如 96× 放大），未收敛的
 * `areaMapZoneSeen` 会按百万级 col×row 空转把主线程卡死（2026-12-30 坤宁宫
 * 「点击地图卡死」即此）。完全落在地图外的矩形直接丢弃，部分越界则裁到边界。
 */
export function clampAreaMapZoneRect(
  rect: readonly [number, number, number, number],
  cols: number,
  rows: number,
): readonly [number, number, number, number] | null {
  if (cols <= 0 || rows <= 0) return null;
  if (!rect.every((value) => Number.isFinite(value))) return null;
  const x0 = Math.floor(Math.min(rect[0], rect[2]));
  const x1 = Math.floor(Math.max(rect[0], rect[2]));
  const y0 = Math.floor(Math.min(rect[1], rect[3]));
  const y1 = Math.floor(Math.max(rect[1], rect[3]));
  if (x1 < 0 || y1 < 0 || x0 > cols - 1 || y0 > rows - 1) return null;
  return [
    Math.max(0, x0),
    Math.max(0, y0),
    Math.min(cols - 1, x1),
    Math.min(rows - 1, y1),
  ];
}
