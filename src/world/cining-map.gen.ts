/**
 * 慈宁宫宫苑运行时元数据 —— 由 `tools/compose-cining-map.py` 生成，**不要手改**。
 *
 * 源数据来自 `src/map/rooms/ch01-cining.ts`（C1）：ASCII 碰撞 + CINING_TERRAIN 地表 +
 * CINING_TREES / CINING_GATES / CINING_POINTS / CINING_ZONES。重新合成会重写本文件。
 * 坐标：`col/row` 零基格；`x/y/w/h` 为世界设计像素（96/格，与 RoomDef.tileSize 一致）。
 */

export interface CiningMapBlock {
  readonly index: number;
  readonly key: string;
  readonly url: string;
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
  readonly w: number;
  readonly h: number;
}

/** 立物不透明覆盖格（col/row 零基格，weight=该格被不透明像素覆盖的比例），供白雾/遮挡收敛。 */
export interface CiningMapStandeeProbe {
  readonly col: number;
  readonly row: number;
  readonly weight: number;
}

/** 宫苑立物（树/牡丹/叠石/石灯/绿篱/白石栏/芦苇等）：根底锚点世界 px。 */
export interface CiningMapStandee {
  readonly name: string;
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly col: number;
  readonly row: number;
  readonly flip: boolean;
  readonly probes: readonly CiningMapStandeeProbe[];
}

export const CINING_MAP_BLOCKS: readonly CiningMapBlock[] = [
  { index: 0, key: "img.map.ch01.cining.terrain0", url: "assets/img/map/ch01/cining/terrain-0.webp", col: 0, row: 0, cols: 24, rows: 18, w: 1152, h: 864 },
  { index: 1, key: "img.map.ch01.cining.terrain1", url: "assets/img/map/ch01/cining/terrain-1.webp", col: 24, row: 0, cols: 24, rows: 18, w: 1152, h: 864 },
  { index: 2, key: "img.map.ch01.cining.terrain2", url: "assets/img/map/ch01/cining/terrain-2.webp", col: 0, row: 18, cols: 24, rows: 18, w: 1152, h: 864 },
  { index: 3, key: "img.map.ch01.cining.terrain3", url: "assets/img/map/ch01/cining/terrain-3.webp", col: 24, row: 18, cols: 24, rows: 18, w: 1152, h: 864 },
  { index: 4, key: "img.map.ch01.cining.terrain4", url: "assets/img/map/ch01/cining/terrain-4.webp", col: 0, row: 36, cols: 24, rows: 18, w: 1152, h: 864 },
  { index: 5, key: "img.map.ch01.cining.terrain5", url: "assets/img/map/ch01/cining/terrain-5.webp", col: 24, row: 36, cols: 24, rows: 18, w: 1152, h: 864 },
  { index: 6, key: "img.map.ch01.cining.terrain6", url: "assets/img/map/ch01/cining/terrain-6.webp", col: 0, row: 54, cols: 24, rows: 18, w: 1152, h: 864 },
  { index: 7, key: "img.map.ch01.cining.terrain7", url: "assets/img/map/ch01/cining/terrain-7.webp", col: 24, row: 54, cols: 24, rows: 18, w: 1152, h: 864 },
];

export const CINING_MAP_TILE = 96;
export const CINING_MAP_COLS = 48;
export const CINING_MAP_ROWS = 72;

/** 水面连通块的外接格矩形 [c0,r0,c1,r1)（运行时画水纹用）。 */
export const CINING_MAP_WATER_RECTS: readonly (readonly [number, number, number, number])[] = [
  [16, 39, 23, 48],
  [21, 22, 28, 26],
  [26, 39, 33, 48],
];

/** 南池（断桥池）海棠倒影贴片（RGBA，世界像素矩形；左半繁花右半枯枝）。 */
export const CINING_MAP_REFLECTION = {"x": 1440, "y": 3648, "w": 1824, "h": 1056} as const;

/** 北侧四狮庭水池倒影：`half` = 半繁花半枯枝（初始）；`whole` = 狮谜全通后合为整树。同一矩形。 */
export const CINING_MAP_NORTH_REFLECTION = { ...{"x": 1920, "y": 2016, "w": 864, "h": 576}, silk: { x: 2506, y: 2328 } } as const;

/** 红绸 4 帧独立贴片：每帧 36×34，4 帧循环（减弱动效停第 0 帧）。 */
export const CINING_MAP_SILK = { keys: ['img.map.ch01.cining.silk0', 'img.map.ch01.cining.silk1', 'img.map.ch01.cining.silk2', 'img.map.ch01.cining.silk3'] as const, frameW: 36, frameH: 34, frames: 4, frameMs: 420 } as const;

/** 分区（世界像素矩形；未探索剪影按它画双线轮廓）。 */
export const CINING_MAP_ZONES: readonly { readonly id: string; readonly title: string; readonly rect: readonly [number, number, number, number] }[] = [
  { id: "southAlley", title: "\u5357\u5939\u9053", rect: [768, 5760, 3936, 6720] },
  { id: "southBank", title: "\u5357\u5cb8\u4e09\u5c94", rect: [1728, 4608, 2976, 5568] },
  { id: "brokenPool", title: "\u65ad\u6865\u6c60", rect: [1536, 3744, 3168, 4608] },
  { id: "westGarden", title: "\u897f\u82b1\u9662", rect: [384, 4608, 1536, 5568] },
  { id: "eastGarden", title: "\u4e1c\u77f3\u9662", rect: [3168, 4608, 4224, 5568] },
  { id: "westSeat", title: "\u77f3\u82b1\u6865\u5ea7", rect: [1056, 3936, 1536, 4512] },
  { id: "eastSeat", title: "\u94dc\u94c3\u6865\u5ea7", rect: [3168, 3936, 3648, 4512] },
  { id: "forecourt", title: "\u5357\u9732\u53f0", rect: [384, 2976, 4224, 3456] },
  { id: "westStele", title: "\u897f\u5eca", rect: [384, 1632, 1440, 2976] },
  { id: "eastStele", title: "\u4e1c\u5eca", rect: [3264, 1632, 4224, 2976] },
  { id: "lionCourt", title: "\u56db\u72ee\u6c34\u5ead", rect: [1632, 1632, 3072, 2976] },
  { id: "northLane", title: "\u5317\u5939\u9053", rect: [1344, 1056, 3360, 1344] },
  { id: "backLane", title: "\u6bbf\u540e\u5939\u9053", rect: [576, 480, 3936, 960] },
  { id: "exit", title: "\u5f80\u5764\u5b81\u5bab", rect: [2592, 384, 2880, 480] },
];

/** 红绸锚点（世界像素；含北庭池中倒影的落点）。 */
export const CINING_MAP_SILK_ANCHORS: readonly { readonly id: string; readonly x: number; readonly y: number; readonly kind: string }[] = [
  { id: "tree.west", x: 968, y: 4941, kind: "bloom" },
  { id: "tree.east", x: 4020, y: 5153, kind: "bare" },
  { x: 2506, y: 2328, kind: "reflection", id: "tree.north" },
];

/** 海棠树世界坐标（x/y = 树根脚底）；北庭只有倒影无实体树。 */
export const CINING_MAP_TREES: readonly { readonly id: string; readonly state: string; readonly col: number; readonly row: number; readonly x: number; readonly y: number }[] = [
  { id: "tree.west", state: "bloom", col: 8, row: 54, x: 816, y: 5253 },
  { id: "tree.east", state: "bare", col: 43, row: 56, x: 4176, y: 5445 },
  { id: "tree.north", state: "reflection", col: 24, row: 23, x: 2352, y: 2277 },
];

/** 落瓣源（bloom=花树冠下，path=花径带）。 */
export const CINING_MAP_PETAL_SOURCES: readonly { readonly x: number; readonly y: number; readonly rx: number; readonly ry: number; readonly kind: string }[] = [
  { x: 816, y: 5203, rx: 150, ry: 60, kind: "bloom" },
  { x: 960, y: 5088, rx: 490, ry: 408, kind: "path" },
];

/** 立物清单（按根底 y 由 garden 用 characterDepth 与角色同表排序；贴图源像素 = w/2 × h/2，整数 2× 显示）。 */
export const CINING_MAP_STANDEES: readonly CiningMapStandee[] = [
  { name: "rockery", key: "img.map.ch01.cining.standee.rockery", x: 3692, y: 5156, w: 448, h: 432, col: 38, row: 53, flip: false, probes: [{ col: 38, row: 52, weight: 1.0 }, { col: 38, row: 51, weight: 0.999 }, { col: 38, row: 50, weight: 0.99 }, { col: 39, row: 52, weight: 0.981 }, { col: 37, row: 50, weight: 0.938 }, { col: 39, row: 51, weight: 0.898 }, { col: 37, row: 51, weight: 0.871 }, { col: 37, row: 52, weight: 0.834 }, { col: 38, row: 53, weight: 0.606 }, { col: 39, row: 53, weight: 0.586 }, { col: 38, row: 49, weight: 0.584 }, { col: 37, row: 53, weight: 0.493 }, { col: 37, row: 49, weight: 0.273 }, { col: 39, row: 50, weight: 0.273 }, { col: 36, row: 50, weight: 0.221 }, { col: 36, row: 53, weight: 0.208 }, { col: 40, row: 53, weight: 0.204 }, { col: 36, row: 52, weight: 0.194 }, { col: 40, row: 52, weight: 0.183 }, { col: 36, row: 51, weight: 0.134 }, { col: 40, row: 51, weight: 0.132 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1092, y: 755, w: 154, h: 132, col: 11, row: 7, flip: false, probes: [{ col: 11, row: 7, weight: 0.658 }, { col: 11, row: 6, weight: 0.286 }, { col: 10, row: 7, weight: 0.125 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1168, y: 755, w: 122, h: 108, col: 12, row: 7, flip: false, probes: [{ col: 12, row: 7, weight: 0.472 }, { col: 11, row: 7, weight: 0.243 }, { col: 12, row: 6, weight: 0.118 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1252, y: 755, w: 124, h: 106, col: 13, row: 7, flip: false, probes: [{ col: 13, row: 7, weight: 0.365 }, { col: 12, row: 7, weight: 0.324 }, { col: 13, row: 6, weight: 0.073 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1319, y: 760, w: 154, h: 132, col: 13, row: 7, flip: false, probes: [{ col: 13, row: 7, weight: 0.672 }, { col: 13, row: 6, weight: 0.21 }, { col: 14, row: 7, weight: 0.198 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1409, y: 764, w: 122, h: 108, col: 14, row: 7, flip: false, probes: [{ col: 14, row: 7, weight: 0.655 }, { col: 15, row: 7, weight: 0.132 }, { col: 14, row: 6, weight: 0.064 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1473, y: 756, w: 124, h: 106, col: 15, row: 7, flip: false, probes: [{ col: 15, row: 7, weight: 0.588 }, { col: 14, row: 7, weight: 0.102 }, { col: 15, row: 6, weight: 0.094 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1545, y: 762, w: 154, h: 132, col: 16, row: 7, flip: false, probes: [{ col: 16, row: 7, weight: 0.517 }, { col: 15, row: 7, weight: 0.378 }, { col: 16, row: 6, weight: 0.151 }, { col: 15, row: 6, weight: 0.083 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1631, y: 764, w: 122, h: 108, col: 16, row: 7, flip: false, probes: [{ col: 16, row: 7, weight: 0.411 }, { col: 17, row: 7, weight: 0.376 }, { col: 17, row: 6, weight: 0.057 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1713, y: 755, w: 124, h: 106, col: 17, row: 7, flip: false, probes: [{ col: 17, row: 7, weight: 0.45 }, { col: 18, row: 7, weight: 0.222 }, { col: 18, row: 6, weight: 0.061 }, { col: 17, row: 6, weight: 0.056 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1792, y: 756, w: 154, h: 132, col: 18, row: 7, flip: false, probes: [{ col: 18, row: 7, weight: 0.684 }, { col: 18, row: 6, weight: 0.263 }, { col: 19, row: 7, weight: 0.13 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1382, y: 4602, w: 154, h: 132, col: 14, row: 47, flip: false, probes: [{ col: 14, row: 47, weight: 0.747 }, { col: 14, row: 46, weight: 0.206 }, { col: 13, row: 47, weight: 0.121 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1497, y: 4599, w: 122, h: 108, col: 15, row: 47, flip: false, probes: [{ col: 15, row: 47, weight: 0.686 }, { col: 15, row: 46, weight: 0.105 }, { col: 16, row: 47, weight: 0.066 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1635, y: 4649, w: 122, h: 108, col: 17, row: 48, flip: false, probes: [{ col: 17, row: 47, weight: 0.326 }, { col: 16, row: 47, weight: 0.272 }, { col: 17, row: 48, weight: 0.143 }, { col: 16, row: 48, weight: 0.121 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1638, y: 4726, w: 124, h: 106, col: 17, row: 49, flip: false, probes: [{ col: 17, row: 48, weight: 0.414 }, { col: 16, row: 48, weight: 0.289 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1634, y: 4805, w: 154, h: 132, col: 17, row: 50, flip: false, probes: [{ col: 16, row: 49, weight: 0.495 }, { col: 17, row: 49, weight: 0.483 }, { col: 17, row: 48, weight: 0.078 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1638, y: 4877, w: 122, h: 108, col: 17, row: 50, flip: false, probes: [{ col: 17, row: 50, weight: 0.344 }, { col: 16, row: 50, weight: 0.284 }, { col: 17, row: 49, weight: 0.145 }, { col: 16, row: 49, weight: 0.089 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1633, y: 4958, w: 124, h: 106, col: 17, row: 51, flip: false, probes: [{ col: 17, row: 51, weight: 0.252 }, { col: 16, row: 51, weight: 0.232 }, { col: 17, row: 50, weight: 0.169 }, { col: 16, row: 50, weight: 0.136 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 3069, y: 4650, w: 122, h: 108, col: 31, row: 48, flip: false, probes: [{ col: 31, row: 47, weight: 0.306 }, { col: 32, row: 47, weight: 0.292 }, { col: 31, row: 48, weight: 0.141 }, { col: 32, row: 48, weight: 0.123 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 3070, y: 4724, w: 124, h: 106, col: 31, row: 49, flip: false, probes: [{ col: 32, row: 48, weight: 0.37 }, { col: 31, row: 48, weight: 0.349 }, { col: 31, row: 49, weight: 0.052 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 3075, y: 4807, w: 154, h: 132, col: 32, row: 50, flip: false, probes: [{ col: 32, row: 49, weight: 0.5 }, { col: 31, row: 49, weight: 0.475 }, { col: 32, row: 48, weight: 0.069 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 3072, y: 4879, w: 122, h: 108, col: 32, row: 50, flip: false, probes: [{ col: 31, row: 50, weight: 0.326 }, { col: 32, row: 50, weight: 0.325 }, { col: 32, row: 49, weight: 0.126 }, { col: 31, row: 49, weight: 0.086 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 3077, y: 4960, w: 124, h: 106, col: 32, row: 51, flip: false, probes: [{ col: 32, row: 51, weight: 0.276 }, { col: 31, row: 51, weight: 0.23 }, { col: 32, row: 50, weight: 0.162 }, { col: 31, row: 50, weight: 0.12 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 3222, y: 4600, w: 154, h: 132, col: 33, row: 47, flip: false, probes: [{ col: 33, row: 47, weight: 0.75 }, { col: 33, row: 46, weight: 0.24 }, { col: 34, row: 47, weight: 0.081 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 3320, y: 4600, w: 122, h: 108, col: 34, row: 47, flip: false, probes: [{ col: 34, row: 47, weight: 0.686 }, { col: 34, row: 46, weight: 0.105 }, { col: 35, row: 47, weight: 0.066 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 3303, y: 763, w: 154, h: 132, col: 34, row: 7, flip: false, probes: [{ col: 34, row: 7, weight: 0.747 }, { col: 34, row: 6, weight: 0.206 }, { col: 33, row: 7, weight: 0.121 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 3373, y: 763, w: 122, h: 108, col: 35, row: 7, flip: false, probes: [{ col: 35, row: 7, weight: 0.507 }, { col: 34, row: 7, weight: 0.28 }, { col: 35, row: 6, weight: 0.065 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 3446, y: 757, w: 124, h: 106, col: 35, row: 7, flip: false, probes: [{ col: 35, row: 7, weight: 0.434 }, { col: 36, row: 7, weight: 0.256 }, { col: 36, row: 6, weight: 0.061 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 3530, y: 760, w: 154, h: 132, col: 36, row: 7, flip: false, probes: [{ col: 36, row: 7, weight: 0.643 }, { col: 37, row: 7, weight: 0.229 }, { col: 36, row: 6, weight: 0.195 }, { col: 37, row: 6, weight: 0.062 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 3618, y: 764, w: 122, h: 108, col: 37, row: 7, flip: false, probes: [{ col: 37, row: 7, weight: 0.639 }, { col: 38, row: 7, weight: 0.148 }, { col: 37, row: 6, weight: 0.061 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 622, y: 4976, w: 154, h: 132, col: 6, row: 51, flip: false, probes: [{ col: 6, row: 51, weight: 0.662 }, { col: 6, row: 50, weight: 0.319 }, { col: 5, row: 51, weight: 0.079 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 716, y: 4984, w: 124, h: 106, col: 7, row: 51, flip: false, probes: [{ col: 7, row: 51, weight: 0.672 }, { col: 7, row: 50, weight: 0.07 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1109, y: 3344, w: 122, h: 108, col: 11, row: 34, flip: false, probes: [{ col: 11, row: 34, weight: 0.629 }, { col: 11, row: 33, weight: 0.183 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1201, y: 3350, w: 154, h: 132, col: 12, row: 34, flip: false, probes: [{ col: 12, row: 34, weight: 0.733 }, { col: 12, row: 33, weight: 0.26 }, { col: 11, row: 34, weight: 0.059 }, { col: 13, row: 34, weight: 0.057 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1387, y: 6319, w: 122, h: 108, col: 14, row: 65, flip: false, probes: [{ col: 14, row: 65, weight: 0.623 }, { col: 14, row: 64, weight: 0.183 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1460, y: 6331, w: 154, h: 132, col: 15, row: 65, flip: false, probes: [{ col: 15, row: 65, weight: 0.613 }, { col: 14, row: 65, weight: 0.283 }, { col: 15, row: 64, weight: 0.17 }, { col: 14, row: 64, weight: 0.064 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1452, y: 6206, w: 122, h: 108, col: 15, row: 64, flip: false, probes: [{ col: 15, row: 64, weight: 0.326 }, { col: 15, row: 63, weight: 0.246 }, { col: 14, row: 64, weight: 0.164 }, { col: 14, row: 63, weight: 0.126 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1525, y: 6316, w: 124, h: 106, col: 15, row: 65, flip: false, probes: [{ col: 15, row: 65, weight: 0.399 }, { col: 16, row: 65, weight: 0.219 }, { col: 15, row: 64, weight: 0.09 }, { col: 16, row: 64, weight: 0.082 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1602, y: 6323, w: 122, h: 108, col: 16, row: 65, flip: false, probes: [{ col: 16, row: 65, weight: 0.597 }, { col: 16, row: 64, weight: 0.122 }, { col: 17, row: 65, weight: 0.118 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1590, y: 6206, w: 124, h: 106, col: 16, row: 64, flip: false, probes: [{ col: 16, row: 64, weight: 0.444 }, { col: 16, row: 63, weight: 0.296 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1663, y: 6320, w: 154, h: 132, col: 17, row: 65, flip: false, probes: [{ col: 17, row: 65, weight: 0.614 }, { col: 17, row: 64, weight: 0.29 }, { col: 16, row: 65, weight: 0.158 }, { col: 16, row: 64, weight: 0.059 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1734, y: 6326, w: 124, h: 106, col: 18, row: 65, flip: false, probes: [{ col: 18, row: 65, weight: 0.391 }, { col: 17, row: 65, weight: 0.314 }, { col: 18, row: 64, weight: 0.065 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1728, y: 6206, w: 154, h: 132, col: 17, row: 64, flip: false, probes: [{ col: 18, row: 63, weight: 0.31 }, { col: 17, row: 64, weight: 0.296 }, { col: 17, row: 63, weight: 0.286 }, { col: 18, row: 64, weight: 0.237 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1803, y: 6315, w: 122, h: 108, col: 18, row: 65, flip: false, probes: [{ col: 18, row: 65, weight: 0.459 }, { col: 19, row: 65, weight: 0.169 }, { col: 18, row: 64, weight: 0.161 }, { col: 19, row: 64, weight: 0.072 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1874, y: 6332, w: 154, h: 132, col: 19, row: 65, flip: false, probes: [{ col: 19, row: 65, weight: 0.793 }, { col: 19, row: 64, weight: 0.2 }, { col: 20, row: 65, weight: 0.076 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1861, y: 6206, w: 122, h: 108, col: 19, row: 64, flip: false, probes: [{ col: 19, row: 64, weight: 0.435 }, { col: 19, row: 63, weight: 0.334 }, { col: 18, row: 64, weight: 0.053 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1974, y: 5165, w: 122, h: 108, col: 20, row: 53, flip: false, probes: [{ col: 20, row: 53, weight: 0.602 }, { col: 20, row: 52, weight: 0.202 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 2054, y: 5179, w: 154, h: 132, col: 21, row: 53, flip: false, probes: [{ col: 21, row: 53, weight: 0.747 }, { col: 21, row: 52, weight: 0.206 }, { col: 20, row: 53, weight: 0.121 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 2642, y: 5168, w: 154, h: 132, col: 27, row: 53, flip: false, probes: [{ col: 27, row: 53, weight: 0.671 }, { col: 27, row: 52, weight: 0.321 }, { col: 26, row: 53, weight: 0.059 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 2729, y: 5172, w: 124, h: 106, col: 28, row: 53, flip: false, probes: [{ col: 28, row: 53, weight: 0.628 }, { col: 28, row: 52, weight: 0.099 }, { col: 27, row: 53, weight: 0.058 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 2815, y: 6321, w: 122, h: 108, col: 29, row: 65, flip: false, probes: [{ col: 29, row: 65, weight: 0.568 }, { col: 29, row: 64, weight: 0.158 }, { col: 28, row: 65, weight: 0.126 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 2887, y: 6327, w: 154, h: 132, col: 30, row: 65, flip: false, probes: [{ col: 30, row: 65, weight: 0.47 }, { col: 29, row: 65, weight: 0.38 }, { col: 30, row: 64, weight: 0.175 }, { col: 29, row: 64, weight: 0.105 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 2890, y: 6206, w: 122, h: 108, col: 30, row: 64, flip: false, probes: [{ col: 30, row: 64, weight: 0.313 }, { col: 30, row: 63, weight: 0.239 }, { col: 29, row: 64, weight: 0.176 }, { col: 29, row: 63, weight: 0.134 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 2956, y: 6317, w: 124, h: 106, col: 30, row: 65, flip: false, probes: [{ col: 30, row: 65, weight: 0.452 }, { col: 31, row: 65, weight: 0.166 }, { col: 30, row: 64, weight: 0.113 }, { col: 31, row: 64, weight: 0.058 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 3037, y: 6328, w: 122, h: 108, col: 31, row: 65, flip: false, probes: [{ col: 31, row: 65, weight: 0.658 }, { col: 31, row: 64, weight: 0.099 }, { col: 32, row: 65, weight: 0.097 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 3030, y: 6206, w: 124, h: 106, col: 31, row: 64, flip: false, probes: [{ col: 31, row: 64, weight: 0.444 }, { col: 31, row: 63, weight: 0.296 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 3112, y: 6317, w: 154, h: 132, col: 32, row: 65, flip: false, probes: [{ col: 32, row: 65, weight: 0.608 }, { col: 32, row: 64, weight: 0.355 }, { col: 31, row: 65, weight: 0.093 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 3189, y: 6326, w: 124, h: 106, col: 33, row: 65, flip: false, probes: [{ col: 33, row: 65, weight: 0.503 }, { col: 32, row: 65, weight: 0.202 }, { col: 33, row: 64, weight: 0.071 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 3169, y: 6206, w: 154, h: 132, col: 33, row: 64, flip: false, probes: [{ col: 33, row: 63, weight: 0.321 }, { col: 32, row: 64, weight: 0.282 }, { col: 32, row: 63, weight: 0.275 }, { col: 33, row: 64, weight: 0.251 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 3244, y: 6322, w: 122, h: 108, col: 33, row: 65, flip: false, probes: [{ col: 33, row: 65, weight: 0.509 }, { col: 34, row: 65, weight: 0.185 }, { col: 33, row: 64, weight: 0.112 }, { col: 34, row: 64, weight: 0.056 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 3327, y: 6329, w: 154, h: 132, col: 34, row: 65, flip: false, probes: [{ col: 34, row: 65, weight: 0.737 }, { col: 34, row: 64, weight: 0.211 }, { col: 35, row: 65, weight: 0.147 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 3345, y: 6206, w: 122, h: 108, col: 34, row: 64, flip: false, probes: [{ col: 34, row: 64, weight: 0.322 }, { col: 34, row: 63, weight: 0.24 }, { col: 35, row: 64, weight: 0.168 }, { col: 35, row: 63, weight: 0.132 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 3499, y: 3345, w: 154, h: 132, col: 36, row: 34, flip: false, probes: [{ col: 36, row: 34, weight: 0.655 }, { col: 36, row: 33, weight: 0.316 }, { col: 35, row: 34, weight: 0.089 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 3604, y: 3355, w: 124, h: 106, col: 37, row: 34, flip: false, probes: [{ col: 37, row: 34, weight: 0.701 }] },
  { name: "hedge-h", key: "img.map.ch01.cining.standee.hedgeH", x: 712, y: 4808, w: 296, h: 144, col: 7, row: 50, flip: false, probes: [{ col: 7, row: 49, weight: 0.957 }, { col: 8, row: 49, weight: 0.86 }, { col: 6, row: 49, weight: 0.812 }, { col: 6, row: 48, weight: 0.336 }, { col: 7, row: 48, weight: 0.315 }, { col: 8, row: 48, weight: 0.214 }] },
  { name: "hosta", key: "img.map.ch01.cining.standee.hosta", x: 752, y: 4796, w: 248, h: 174, col: 7, row: 49, flip: false, probes: [{ col: 7, row: 49, weight: 0.84 }, { col: 7, row: 48, weight: 0.684 }, { col: 8, row: 49, weight: 0.684 }, { col: 8, row: 48, weight: 0.551 }, { col: 6, row: 49, weight: 0.242 }, { col: 6, row: 48, weight: 0.089 }] },
  { name: "rail", key: "img.map.ch01.cining.standee.rail", x: 3648, y: 5468, w: 384, h: 270, col: 38, row: 56, flip: false, probes: [{ col: 39, row: 55, weight: 0.859 }, { col: 39, row: 56, weight: 0.852 }, { col: 36, row: 55, weight: 0.848 }, { col: 37, row: 55, weight: 0.831 }, { col: 38, row: 56, weight: 0.789 }, { col: 38, row: 55, weight: 0.764 }, { col: 37, row: 56, weight: 0.648 }, { col: 36, row: 56, weight: 0.504 }, { col: 36, row: 54, weight: 0.398 }, { col: 39, row: 54, weight: 0.304 }] },
  { name: "post", key: "img.map.ch01.cining.standee.post", x: 3860, y: 5468, w: 120, h: 280, col: 40, row: 56, flip: false, probes: [{ col: 40, row: 56, weight: 0.664 }, { col: 40, row: 55, weight: 0.625 }, { col: 40, row: 54, weight: 0.467 }, { col: 39, row: 56, weight: 0.254 }, { col: 39, row: 55, weight: 0.167 }, { col: 39, row: 54, weight: 0.054 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 528, y: 2996, w: 164, h: 280, col: 5, row: 31, flip: false, probes: [{ col: 5, row: 29, weight: 1.0 }, { col: 5, row: 30, weight: 0.798 }, { col: 5, row: 28, weight: 0.405 }, { col: 5, row: 31, weight: 0.148 }, { col: 6, row: 29, weight: 0.069 }, { col: 4, row: 29, weight: 0.067 }, { col: 6, row: 30, weight: 0.059 }, { col: 4, row: 30, weight: 0.057 }, { col: 6, row: 28, weight: 0.053 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 1008, y: 5972, w: 164, h: 280, col: 10, row: 62, flip: false, probes: [{ col: 10, row: 60, weight: 1.0 }, { col: 10, row: 61, weight: 0.798 }, { col: 10, row: 59, weight: 0.405 }, { col: 10, row: 62, weight: 0.148 }, { col: 11, row: 60, weight: 0.069 }, { col: 9, row: 60, weight: 0.067 }, { col: 11, row: 61, weight: 0.059 }, { col: 9, row: 61, weight: 0.057 }, { col: 11, row: 59, weight: 0.053 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 1008, y: 6644, w: 164, h: 280, col: 10, row: 69, flip: false, probes: [{ col: 10, row: 67, weight: 1.0 }, { col: 10, row: 68, weight: 0.798 }, { col: 10, row: 66, weight: 0.405 }, { col: 10, row: 69, weight: 0.148 }, { col: 11, row: 67, weight: 0.069 }, { col: 9, row: 67, weight: 0.067 }, { col: 11, row: 68, weight: 0.059 }, { col: 9, row: 68, weight: 0.057 }, { col: 11, row: 66, weight: 0.053 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 1296, y: 2132, w: 164, h: 280, col: 13, row: 22, flip: false, probes: [{ col: 13, row: 20, weight: 1.0 }, { col: 13, row: 21, weight: 0.798 }, { col: 13, row: 19, weight: 0.405 }, { col: 13, row: 22, weight: 0.148 }, { col: 14, row: 20, weight: 0.069 }, { col: 12, row: 20, weight: 0.067 }, { col: 14, row: 21, weight: 0.059 }, { col: 12, row: 21, weight: 0.057 }, { col: 14, row: 19, weight: 0.053 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 3408, y: 2132, w: 164, h: 280, col: 35, row: 22, flip: false, probes: [{ col: 35, row: 20, weight: 1.0 }, { col: 35, row: 21, weight: 0.798 }, { col: 35, row: 19, weight: 0.405 }, { col: 35, row: 22, weight: 0.148 }, { col: 36, row: 20, weight: 0.069 }, { col: 34, row: 20, weight: 0.067 }, { col: 36, row: 21, weight: 0.059 }, { col: 34, row: 21, weight: 0.057 }, { col: 36, row: 19, weight: 0.053 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 3696, y: 5972, w: 164, h: 280, col: 38, row: 62, flip: false, probes: [{ col: 38, row: 60, weight: 1.0 }, { col: 38, row: 61, weight: 0.798 }, { col: 38, row: 59, weight: 0.405 }, { col: 38, row: 62, weight: 0.148 }, { col: 39, row: 60, weight: 0.069 }, { col: 37, row: 60, weight: 0.067 }, { col: 39, row: 61, weight: 0.059 }, { col: 37, row: 61, weight: 0.057 }, { col: 39, row: 59, weight: 0.053 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 3696, y: 6644, w: 164, h: 280, col: 38, row: 69, flip: false, probes: [{ col: 38, row: 67, weight: 1.0 }, { col: 38, row: 68, weight: 0.798 }, { col: 38, row: 66, weight: 0.405 }, { col: 38, row: 69, weight: 0.148 }, { col: 39, row: 67, weight: 0.069 }, { col: 37, row: 67, weight: 0.067 }, { col: 39, row: 68, weight: 0.059 }, { col: 37, row: 68, weight: 0.057 }, { col: 39, row: 66, weight: 0.053 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 3888, y: 3092, w: 164, h: 280, col: 40, row: 32, flip: false, probes: [{ col: 40, row: 30, weight: 1.0 }, { col: 40, row: 31, weight: 0.798 }, { col: 40, row: 29, weight: 0.405 }, { col: 40, row: 32, weight: 0.148 }, { col: 41, row: 30, weight: 0.069 }, { col: 39, row: 30, weight: 0.067 }, { col: 41, row: 31, weight: 0.059 }, { col: 39, row: 31, weight: 0.057 }, { col: 41, row: 29, weight: 0.053 }] },
  { name: "tree-bloom", key: "img.map.ch01.cining.standee.treeBloom", x: 816, y: 5253, w: 668, h: 608, col: 8, row: 54, flip: false, probes: [{ col: 7, row: 50, weight: 1.0 }, { col: 8, row: 50, weight: 1.0 }, { col: 9, row: 50, weight: 1.0 }, { col: 8, row: 51, weight: 0.99 }, { col: 7, row: 51, weight: 0.988 }, { col: 10, row: 50, weight: 0.979 }, { col: 10, row: 51, weight: 0.975 }, { col: 8, row: 49, weight: 0.963 }, { col: 9, row: 51, weight: 0.963 }, { col: 9, row: 49, weight: 0.93 }, { col: 6, row: 51, weight: 0.874 }, { col: 8, row: 53, weight: 0.863 }, { col: 11, row: 51, weight: 0.799 }, { col: 6, row: 50, weight: 0.737 }, { col: 8, row: 54, weight: 0.72 }, { col: 8, row: 52, weight: 0.715 }, { col: 6, row: 52, weight: 0.624 }, { col: 7, row: 49, weight: 0.59 }, { col: 10, row: 52, weight: 0.558 }, { col: 10, row: 49, weight: 0.536 }, { col: 11, row: 50, weight: 0.522 }, { col: 9, row: 52, weight: 0.515 }, { col: 7, row: 54, weight: 0.494 }, { col: 11, row: 52, weight: 0.481 }, { col: 9, row: 54, weight: 0.432 }, { col: 7, row: 52, weight: 0.383 }, { col: 5, row: 51, weight: 0.341 }, { col: 8, row: 48, weight: 0.257 }, { col: 6, row: 49, weight: 0.245 }, { col: 11, row: 49, weight: 0.145 }, { col: 10, row: 48, weight: 0.113 }, { col: 9, row: 48, weight: 0.101 }, { col: 10, row: 54, weight: 0.099 }, { col: 7, row: 48, weight: 0.089 }, { col: 6, row: 54, weight: 0.057 }] },
  { name: "tree-bare", key: "img.map.ch01.cining.standee.treeBare", x: 4176, y: 5445, w: 676, h: 608, col: 43, row: 56, flip: true, probes: [{ col: 43, row: 56, weight: 0.693 }, { col: 42, row: 54, weight: 0.662 }, { col: 43, row: 55, weight: 0.657 }, { col: 44, row: 52, weight: 0.58 }, { col: 42, row: 52, weight: 0.559 }, { col: 43, row: 53, weight: 0.552 }, { col: 42, row: 53, weight: 0.543 }, { col: 42, row: 56, weight: 0.522 }, { col: 43, row: 52, weight: 0.476 }, { col: 43, row: 54, weight: 0.463 }, { col: 44, row: 53, weight: 0.407 }, { col: 41, row: 53, weight: 0.351 }, { col: 44, row: 56, weight: 0.315 }, { col: 41, row: 52, weight: 0.305 }, { col: 43, row: 51, weight: 0.3 }, { col: 45, row: 53, weight: 0.266 }, { col: 42, row: 51, weight: 0.263 }, { col: 40, row: 53, weight: 0.251 }, { col: 42, row: 55, weight: 0.233 }, { col: 40, row: 52, weight: 0.23 }, { col: 41, row: 51, weight: 0.213 }, { col: 44, row: 54, weight: 0.18 }, { col: 41, row: 54, weight: 0.173 }, { col: 40, row: 54, weight: 0.125 }, { col: 45, row: 52, weight: 0.119 }, { col: 45, row: 54, weight: 0.116 }, { col: 41, row: 56, weight: 0.106 }, { col: 44, row: 51, weight: 0.062 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 1651, y: 3917, w: 240, h: 240, col: 17, row: 40, flip: false, probes: [{ col: 17, row: 39, weight: 0.711 }, { col: 17, row: 40, weight: 0.674 }, { col: 16, row: 39, weight: 0.425 }, { col: 16, row: 40, weight: 0.384 }, { col: 17, row: 38, weight: 0.142 }, { col: 18, row: 39, weight: 0.094 }, { col: 16, row: 38, weight: 0.056 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 1997, y: 4426, w: 240, h: 240, col: 20, row: 46, flip: false, probes: [{ col: 20, row: 45, weight: 0.923 }, { col: 21, row: 45, weight: 0.605 }, { col: 20, row: 44, weight: 0.474 }, { col: 21, row: 44, weight: 0.308 }, { col: 19, row: 45, weight: 0.067 }, { col: 20, row: 43, weight: 0.062 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 1622, y: 4387, w: 240, h: 240, col: 16, row: 45, flip: false, probes: [{ col: 16, row: 44, weight: 0.699 }, { col: 17, row: 44, weight: 0.592 }, { col: 16, row: 45, weight: 0.531 }, { col: 17, row: 45, weight: 0.417 }, { col: 17, row: 43, weight: 0.121 }, { col: 16, row: 43, weight: 0.112 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 2957, y: 3917, w: 240, h: 240, col: 30, row: 40, flip: false, probes: [{ col: 30, row: 39, weight: 0.695 }, { col: 30, row: 40, weight: 0.668 }, { col: 31, row: 39, weight: 0.467 }, { col: 31, row: 40, weight: 0.4 }, { col: 30, row: 38, weight: 0.131 }, { col: 31, row: 38, weight: 0.069 }, { col: 29, row: 39, weight: 0.067 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 2707, y: 4435, w: 240, h: 240, col: 28, row: 46, flip: false, probes: [{ col: 28, row: 45, weight: 0.952 }, { col: 27, row: 45, weight: 0.583 }, { col: 28, row: 44, weight: 0.422 }, { col: 27, row: 44, weight: 0.233 }, { col: 28, row: 46, weight: 0.112 }, { col: 29, row: 45, weight: 0.096 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 3062, y: 4387, w: 240, h: 240, col: 31, row: 45, flip: false, probes: [{ col: 31, row: 44, weight: 0.699 }, { col: 32, row: 44, weight: 0.592 }, { col: 31, row: 45, weight: 0.531 }, { col: 32, row: 45, weight: 0.417 }, { col: 32, row: 43, weight: 0.121 }, { col: 31, row: 43, weight: 0.112 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 2083, y: 2218, w: 240, h: 240, col: 21, row: 23, flip: false, probes: [{ col: 21, row: 22, weight: 0.96 }, { col: 22, row: 22, weight: 0.523 }, { col: 21, row: 21, weight: 0.504 }, { col: 22, row: 21, weight: 0.261 }, { col: 20, row: 22, weight: 0.113 }, { col: 21, row: 20, weight: 0.07 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 2515, y: 2333, w: 240, h: 240, col: 26, row: 24, flip: false, probes: [{ col: 26, row: 23, weight: 0.947 }, { col: 25, row: 23, weight: 0.577 }, { col: 26, row: 22, weight: 0.362 }, { col: 25, row: 22, weight: 0.2 }, { col: 26, row: 24, weight: 0.191 }, { col: 27, row: 23, weight: 0.094 }, { col: 25, row: 24, weight: 0.088 }] },
];

/** 每格地表码（与 CINING_TERRAIN 同源，写进生成物方便测试对拍）。 */
export const CINING_MAP_TERRAIN: readonly string[] = [
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxoooxxxxxxxxxxxxxxxxoooxxxxxxxoooxxxxxxxx',
  'xxxxxxxxooooooooooooooxxxxooooooooooooooxxxxxxxx',
  'xxxxxxxxooooooooooooooxxxxooooooooooooooxxxxxxxx',
  'xxxxxxxxoooxxxxxxxxoooxxxxxxxxxoooxxxxoooxxxxxxx',
  'xxxxxxoooooooooooooooooooooooooooooooooooxxxxxxx',
  'xxxxxxoooooooooooooooooooooooooooooooooooxxxxxxx',
  'xxxxxxxxxxxxxxxxoooxxxxxxxxxxxoooxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxooooooxxxooooooooooooxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxooooooxxxooooooooooooxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxoooooooooooooooooooooxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxdddxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxtttxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxtttxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxmmmmmmmmmmmxxtttttttttttttttxxmmmmmmmmmmxxxx',
  'xxxxmmmmmmmmmmmxxtttttttttttttttxxmmmmmmmmmmxxxx',
  'xxxxmmmmmmmmmmmxxtttttttttttttttxxmmmmmmmmmmxxxx',
  'xxxxmmmmmmmmmmmxxtttttttttttttttxxmmmmmmmmmmxxxx',
  'xxxxmmmmmmmmmmmxxtttttttttttttttxxmmmmmmmmmmxxxx',
  'xxxxmmmxxxxmmmmxxttttwwwwwwwttttxxmmmxxxxmmmxxxx',
  'xxxxmmmxxxxmmmmxxttttwwwwwwwttttxxmmmxxxxmmmxxxx',
  'xxxxmmmxxxxmmmmxxttttwwwwwwwttttxxmmmxxxxmmmxxxx',
  'xxxxmmmxxxxmmmmxxttttwwwwwwwttttxxmmmxxxxmmmxxxx',
  'xxxxmmmxxxxmmmmxxtttttttttttttttxxmmmxxxxmmmxxxx',
  'xxxxmmmxxxxmmmmxxtttttttttttttttxxmmmxxxxmmmxxxx',
  'xxxxmmmxxxxmmmmxxtttttttxxxxxtttxxmmmxxxxmmmxxxx',
  'xxxxmmmxxxxmmmmxxxxxxttttttxxxxxxxmmmxxxxmmmxxxx',
  'xxxxmmmmmmmmmmmxxxxxxxxxtttxxxxxxxmmmmmmmmmmxxxx',
  'xxxxttttttttttttttttttttttttttttttttttttttttxxxx',
  'xxxxttttttttttttttttttttttttttttttttttttttttxxxx',
  'xxxxttttttttttttttttttttttttttttttttttttttttxxxx',
  'xxxxttttttttttttttttttttttttttttttttttttttttxxxx',
  'xxxxttttttttttttttttttttttttttttttttttttttttxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxdddxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxdddxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxdddxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxwwwwwwwssswwwwwwwxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxwwwwwwwssswwwwwwwxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxtttttwwwwwwwssswwwwwwwtttttxxxxxxxxxx',
  'xxxxxxxxxxxtttttbbbbbbbsssbbbbbbbtttttxxxxxxxxxx',
  'xxxxxxxxxxxtttttbbbbbbbsssbbbbbbbtttttxxxxxxxxxx',
  'xxxxxxxxxxxtttttbbbbbbbsssbbbbbbbtttttxxxxxxxxxx',
  'xxxxxxxxxxxtttttwwwwwwwssswwwwwwwtttttxxxxxxxxxx',
  'xxxxxxxxxxxtttttwwwwwwwssswwwwwwwtttttxxxxxxxxxx',
  'xxxxxxxxxxxdddxxwwwwwwwssswwwwwwwxxdddxxxxxxxxxx',
  'xxxxgggfffffffffxxsssssssssssssxxoooooooooooxxxx',
  'xxxxffffffffffffxxsssssssssssssxxoooooooooooxxxx',
  'xxxxffffffffffffxxsssssssssssssxxooooxxxooooxxxx',
  'xxxxffggffffffffxxsssssssssssssxxooooxxxooooxxxx',
  'xxxxffffffffffffsssssssssssssssssooooxxxooooxxxx',
  'xxxxffxxxxxfffffsssssssssssssssssooooxxxooooxxxx',
  'xxxxffxgggxfffffsssssssssssssssssoooooooooooxxxx',
  'xxxxffxxxxxfffffxxsssssssssssssxxoooooooooooxxxx',
  'xxxxggffffffffffxxsssssssssssssxxoooooooooooxxxx',
  'xxxxggffffffffffxxsssssssssssssxxoooooooooooxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxsssxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxsssxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxsssssssssssssssssssssssssssssssssxxxxxxx',
  'xxxxxxxxsssssssssssssssssssssssssssssssssxxxxxxx',
  'xxxxxxxxsssssssssssssssssssssssssssssssssxxxxxxx',
  'xxxxxxxxssssssggggggsssssssssggggggssssssxxxxxxx',
  'xxxxxxxxssssssggggggsssssssssggggggssssssxxxxxxx',
  'xxxxxxxxssssssggggggsssssssssggggggssssssxxxxxxx',
  'xxxxxxxxsssssssssssssssssssssssssssssssssxxxxxxx',
  'xxxxxxxxsssssssssssssssssssssssssssssssssxxxxxxx',
  'xxxxxxxxsssssssssssssssssssssssssssssssssxxxxxxx',
  'xxxxxxxxsssssssssssssssssssssssssssssssssxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxsssxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
];
