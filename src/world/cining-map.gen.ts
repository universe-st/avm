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

/** 宫苑立物（树/牡丹/叠石/石灯/残碑/半截檐/绿篱/白石栏/芦苇等）：根底锚点世界 px。 */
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
  { id: "westStele", title: "\u897f\u7891\u5eca", rect: [384, 1632, 1440, 2976] },
  { id: "eastStele", title: "\u4e1c\u7891\u5eca", rect: [3264, 1632, 4224, 2976] },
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
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1118, y: 755, w: 280, h: 240, col: 11, row: 7, flip: false, probes: [{ col: 11, row: 6, weight: 0.99 }, { col: 11, row: 7, weight: 0.714 }, { col: 12, row: 6, weight: 0.684 }, { col: 10, row: 6, weight: 0.369 }, { col: 11, row: 5, weight: 0.273 }, { col: 12, row: 7, weight: 0.195 }, { col: 10, row: 7, weight: 0.125 }, { col: 12, row: 5, weight: 0.098 }, { col: 10, row: 5, weight: 0.065 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1245, y: 755, w: 222, h: 196, col: 12, row: 7, flip: false, probes: [{ col: 12, row: 6, weight: 0.834 }, { col: 13, row: 6, weight: 0.799 }, { col: 12, row: 7, weight: 0.499 }, { col: 13, row: 7, weight: 0.465 }, { col: 13, row: 5, weight: 0.082 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1380, y: 755, w: 226, h: 192, col: 14, row: 7, flip: false, probes: [{ col: 14, row: 6, weight: 0.852 }, { col: 14, row: 7, weight: 0.586 }, { col: 13, row: 6, weight: 0.405 }, { col: 13, row: 7, weight: 0.284 }, { col: 15, row: 6, weight: 0.196 }, { col: 15, row: 7, weight: 0.125 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1498, y: 760, w: 280, h: 240, col: 15, row: 7, flip: false, probes: [{ col: 15, row: 6, weight: 0.98 }, { col: 15, row: 7, weight: 0.782 }, { col: 16, row: 6, weight: 0.648 }, { col: 14, row: 6, weight: 0.412 }, { col: 15, row: 5, weight: 0.233 }, { col: 16, row: 7, weight: 0.185 }, { col: 14, row: 7, weight: 0.165 }, { col: 16, row: 5, weight: 0.062 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1639, y: 764, w: 222, h: 196, col: 17, row: 7, flip: false, probes: [{ col: 17, row: 6, weight: 0.839 }, { col: 16, row: 6, weight: 0.694 }, { col: 17, row: 7, weight: 0.605 }, { col: 16, row: 7, weight: 0.513 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1754, y: 756, w: 226, h: 192, col: 18, row: 7, flip: false, probes: [{ col: 18, row: 6, weight: 0.837 }, { col: 18, row: 7, weight: 0.586 }, { col: 17, row: 6, weight: 0.477 }, { col: 17, row: 7, weight: 0.334 }, { col: 19, row: 6, weight: 0.138 }, { col: 19, row: 7, weight: 0.076 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1430, y: 4602, w: 280, h: 240, col: 14, row: 47, flip: false, probes: [{ col: 14, row: 46, weight: 0.955 }, { col: 15, row: 46, weight: 0.859 }, { col: 14, row: 47, weight: 0.694 }, { col: 15, row: 47, weight: 0.41 }, { col: 15, row: 45, weight: 0.181 }, { col: 13, row: 46, weight: 0.155 }, { col: 14, row: 45, weight: 0.125 }, { col: 16, row: 46, weight: 0.065 }, { col: 13, row: 47, weight: 0.06 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1640, y: 4678, w: 222, h: 196, col: 17, row: 48, flip: false, probes: [{ col: 17, row: 47, weight: 0.888 }, { col: 16, row: 47, weight: 0.827 }, { col: 17, row: 48, weight: 0.395 }, { col: 16, row: 48, weight: 0.324 }, { col: 17, row: 46, weight: 0.193 }, { col: 16, row: 46, weight: 0.056 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1626, y: 4808, w: 226, h: 192, col: 16, row: 50, flip: false, probes: [{ col: 16, row: 49, weight: 0.714 }, { col: 17, row: 49, weight: 0.609 }, { col: 17, row: 48, weight: 0.566 }, { col: 16, row: 48, weight: 0.534 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1626, y: 4937, w: 280, h: 240, col: 16, row: 51, flip: false, probes: [{ col: 16, row: 50, weight: 0.829 }, { col: 17, row: 50, weight: 0.716 }, { col: 17, row: 49, weight: 0.644 }, { col: 16, row: 49, weight: 0.606 }, { col: 16, row: 51, weight: 0.287 }, { col: 15, row: 50, weight: 0.155 }, { col: 17, row: 51, weight: 0.153 }, { col: 18, row: 50, weight: 0.074 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 3077, y: 4675, w: 222, h: 196, col: 32, row: 48, flip: false, probes: [{ col: 32, row: 47, weight: 0.881 }, { col: 31, row: 47, weight: 0.841 }, { col: 32, row: 48, weight: 0.347 }, { col: 31, row: 48, weight: 0.312 }, { col: 32, row: 46, weight: 0.225 }, { col: 31, row: 46, weight: 0.083 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 3073, y: 4810, w: 226, h: 192, col: 32, row: 50, flip: false, probes: [{ col: 32, row: 49, weight: 0.692 }, { col: 31, row: 49, weight: 0.673 }, { col: 32, row: 48, weight: 0.585 }, { col: 31, row: 48, weight: 0.486 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 3075, y: 4933, w: 280, h: 240, col: 32, row: 51, flip: false, probes: [{ col: 31, row: 50, weight: 0.791 }, { col: 32, row: 50, weight: 0.76 }, { col: 32, row: 49, weight: 0.681 }, { col: 31, row: 49, weight: 0.591 }, { col: 31, row: 51, weight: 0.249 }, { col: 32, row: 51, weight: 0.18 }, { col: 33, row: 50, weight: 0.097 }, { col: 30, row: 50, weight: 0.095 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 3262, y: 4603, w: 280, h: 240, col: 33, row: 47, flip: false, probes: [{ col: 33, row: 46, weight: 0.918 }, { col: 34, row: 46, weight: 0.875 }, { col: 33, row: 47, weight: 0.667 }, { col: 34, row: 47, weight: 0.499 }, { col: 34, row: 45, weight: 0.2 }, { col: 35, row: 46, weight: 0.118 }, { col: 32, row: 46, weight: 0.112 }, { col: 33, row: 45, weight: 0.093 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 3331, y: 760, w: 280, h: 240, col: 34, row: 7, flip: false, probes: [{ col: 34, row: 6, weight: 0.983 }, { col: 34, row: 7, weight: 0.759 }, { col: 35, row: 6, weight: 0.721 }, { col: 33, row: 6, weight: 0.329 }, { col: 35, row: 7, weight: 0.24 }, { col: 34, row: 5, weight: 0.201 }, { col: 33, row: 7, weight: 0.133 }, { col: 35, row: 5, weight: 0.101 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 3447, y: 763, w: 222, h: 196, col: 35, row: 7, flip: false, probes: [{ col: 35, row: 6, weight: 0.803 }, { col: 36, row: 6, weight: 0.736 }, { col: 35, row: 7, weight: 0.588 }, { col: 36, row: 7, weight: 0.481 }, { col: 34, row: 6, weight: 0.05 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 3586, y: 760, w: 226, h: 192, col: 37, row: 7, flip: false, probes: [{ col: 37, row: 6, weight: 0.831 }, { col: 37, row: 7, weight: 0.627 }, { col: 36, row: 6, weight: 0.396 }, { col: 36, row: 7, weight: 0.323 }, { col: 38, row: 6, weight: 0.166 }, { col: 38, row: 7, weight: 0.127 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 672, y: 749, w: 280, h: 240, col: 6, row: 7, flip: false, probes: [{ col: 6, row: 6, weight: 0.908 }, { col: 7, row: 6, weight: 0.906 }, { col: 6, row: 7, weight: 0.506 }, { col: 7, row: 7, weight: 0.399 }, { col: 7, row: 5, weight: 0.296 }, { col: 6, row: 5, weight: 0.243 }, { col: 8, row: 6, weight: 0.132 }, { col: 5, row: 6, weight: 0.103 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1145, y: 750, w: 222, h: 196, col: 11, row: 7, flip: false, probes: [{ col: 11, row: 6, weight: 0.89 }, { col: 12, row: 6, weight: 0.771 }, { col: 11, row: 7, weight: 0.463 }, { col: 12, row: 7, weight: 0.395 }, { col: 12, row: 5, weight: 0.124 }, { col: 10, row: 6, weight: 0.064 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1425, y: 753, w: 222, h: 196, col: 14, row: 7, flip: false, probes: [{ col: 14, row: 6, weight: 0.91 }, { col: 15, row: 6, weight: 0.698 }, { col: 14, row: 7, weight: 0.524 }, { col: 15, row: 7, weight: 0.365 }, { col: 13, row: 6, weight: 0.107 }, { col: 15, row: 5, weight: 0.101 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 1555, y: 759, w: 280, h: 240, col: 16, row: 7, flip: false, probes: [{ col: 16, row: 6, weight: 0.934 }, { col: 15, row: 6, weight: 0.774 }, { col: 16, row: 7, weight: 0.646 }, { col: 15, row: 7, weight: 0.464 }, { col: 17, row: 6, weight: 0.301 }, { col: 16, row: 5, weight: 0.251 }, { col: 15, row: 5, weight: 0.092 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1568, y: 6206, w: 222, h: 196, col: 16, row: 64, flip: false, probes: [{ col: 16, row: 63, weight: 0.971 }, { col: 15, row: 63, weight: 0.556 }, { col: 16, row: 64, weight: 0.375 }, { col: 16, row: 62, weight: 0.282 }, { col: 17, row: 63, weight: 0.233 }, { col: 15, row: 64, weight: 0.163 }, { col: 17, row: 64, weight: 0.064 }, { col: 15, row: 62, weight: 0.051 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1710, y: 754, w: 226, h: 192, col: 17, row: 7, flip: false, probes: [{ col: 17, row: 6, weight: 0.773 }, { col: 18, row: 6, weight: 0.618 }, { col: 17, row: 7, weight: 0.571 }, { col: 18, row: 7, weight: 0.33 }, { col: 16, row: 6, weight: 0.091 }, { col: 16, row: 7, weight: 0.053 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1850, y: 763, w: 222, h: 196, col: 19, row: 7, flip: false, probes: [{ col: 19, row: 6, weight: 0.91 }, { col: 19, row: 7, weight: 0.7 }, { col: 18, row: 6, weight: 0.509 }, { col: 18, row: 7, weight: 0.346 }, { col: 20, row: 6, weight: 0.145 }, { col: 20, row: 7, weight: 0.089 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1854, y: 6206, w: 226, h: 192, col: 19, row: 64, flip: false, probes: [{ col: 19, row: 63, weight: 0.934 }, { col: 18, row: 63, weight: 0.554 }, { col: 19, row: 64, weight: 0.359 }, { col: 20, row: 63, weight: 0.195 }, { col: 19, row: 62, weight: 0.187 }, { col: 18, row: 64, weight: 0.158 }, { col: 20, row: 64, weight: 0.066 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 2016, y: 755, w: 222, h: 196, col: 21, row: 7, flip: false, probes: [{ col: 21, row: 6, weight: 0.832 }, { col: 20, row: 6, weight: 0.831 }, { col: 21, row: 7, weight: 0.472 }, { col: 20, row: 7, weight: 0.457 }, { col: 21, row: 5, weight: 0.097 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 2682, y: 755, w: 280, h: 240, col: 27, row: 7, flip: false, probes: [{ col: 27, row: 6, weight: 0.941 }, { col: 28, row: 6, weight: 0.878 }, { col: 27, row: 7, weight: 0.615 }, { col: 28, row: 7, weight: 0.411 }, { col: 28, row: 5, weight: 0.227 }, { col: 27, row: 5, weight: 0.167 }, { col: 26, row: 6, weight: 0.132 }, { col: 29, row: 6, weight: 0.091 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 2846, y: 749, w: 222, h: 196, col: 29, row: 7, flip: false, probes: [{ col: 29, row: 6, weight: 0.96 }, { col: 30, row: 6, weight: 0.52 }, { col: 29, row: 7, weight: 0.501 }, { col: 28, row: 6, weight: 0.261 }, { col: 30, row: 7, weight: 0.25 }, { col: 30, row: 5, weight: 0.084 }, { col: 29, row: 5, weight: 0.082 }, { col: 28, row: 7, weight: 0.073 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 2998, y: 760, w: 280, h: 240, col: 31, row: 7, flip: false, probes: [{ col: 31, row: 6, weight: 0.94 }, { col: 30, row: 6, weight: 0.76 }, { col: 31, row: 7, weight: 0.657 }, { col: 30, row: 7, weight: 0.446 }, { col: 32, row: 6, weight: 0.316 }, { col: 31, row: 5, weight: 0.253 }, { col: 30, row: 5, weight: 0.091 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 3018, y: 6206, w: 222, h: 196, col: 31, row: 64, flip: false, probes: [{ col: 31, row: 63, weight: 0.977 }, { col: 30, row: 63, weight: 0.456 }, { col: 31, row: 64, weight: 0.369 }, { col: 32, row: 63, weight: 0.328 }, { col: 31, row: 62, weight: 0.268 }, { col: 30, row: 64, weight: 0.131 }, { col: 32, row: 64, weight: 0.102 }, { col: 32, row: 62, weight: 0.072 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 3154, y: 750, w: 226, h: 192, col: 32, row: 7, flip: false, probes: [{ col: 32, row: 6, weight: 0.799 }, { col: 33, row: 6, weight: 0.666 }, { col: 32, row: 7, weight: 0.518 }, { col: 33, row: 7, weight: 0.317 }, { col: 31, row: 6, weight: 0.077 }, { col: 33, row: 5, weight: 0.07 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 3290, y: 757, w: 222, h: 196, col: 34, row: 7, flip: false, probes: [{ col: 34, row: 6, weight: 0.935 }, { col: 34, row: 7, weight: 0.638 }, { col: 33, row: 6, weight: 0.553 }, { col: 33, row: 7, weight: 0.302 }, { col: 35, row: 6, weight: 0.159 }, { col: 35, row: 7, weight: 0.076 }, { col: 34, row: 5, weight: 0.069 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 3296, y: 6206, w: 226, h: 192, col: 34, row: 64, flip: false, probes: [{ col: 34, row: 63, weight: 0.934 }, { col: 33, row: 63, weight: 0.554 }, { col: 34, row: 64, weight: 0.359 }, { col: 35, row: 63, weight: 0.195 }, { col: 34, row: 62, weight: 0.187 }, { col: 33, row: 64, weight: 0.158 }, { col: 35, row: 64, weight: 0.066 }] },
  { name: "peony-main", key: "img.map.ch01.cining.standee.peonyMain", x: 3557, y: 752, w: 280, h: 240, col: 37, row: 7, flip: false, probes: [{ col: 37, row: 6, weight: 0.919 }, { col: 36, row: 6, weight: 0.887 }, { col: 36, row: 7, weight: 0.521 }, { col: 37, row: 7, weight: 0.465 }, { col: 37, row: 5, weight: 0.276 }, { col: 36, row: 5, weight: 0.192 }, { col: 38, row: 6, weight: 0.16 }, { col: 35, row: 6, weight: 0.084 }] },
  { name: "hedge-h", key: "img.map.ch01.cining.standee.hedgeH", x: 712, y: 4808, w: 296, h: 144, col: 7, row: 50, flip: false, probes: [{ col: 7, row: 49, weight: 0.957 }, { col: 8, row: 49, weight: 0.86 }, { col: 6, row: 49, weight: 0.812 }, { col: 6, row: 48, weight: 0.336 }, { col: 7, row: 48, weight: 0.315 }, { col: 8, row: 48, weight: 0.214 }] },
  { name: "hosta", key: "img.map.ch01.cining.standee.hosta", x: 752, y: 4796, w: 248, h: 174, col: 7, row: 49, flip: false, probes: [{ col: 7, row: 49, weight: 0.84 }, { col: 7, row: 48, weight: 0.684 }, { col: 8, row: 49, weight: 0.684 }, { col: 8, row: 48, weight: 0.551 }, { col: 6, row: 49, weight: 0.242 }, { col: 6, row: 48, weight: 0.089 }] },
  { name: "rail", key: "img.map.ch01.cining.standee.rail", x: 3648, y: 5468, w: 384, h: 270, col: 38, row: 56, flip: false, probes: [{ col: 39, row: 55, weight: 0.859 }, { col: 39, row: 56, weight: 0.852 }, { col: 36, row: 55, weight: 0.848 }, { col: 37, row: 55, weight: 0.831 }, { col: 38, row: 56, weight: 0.789 }, { col: 38, row: 55, weight: 0.764 }, { col: 37, row: 56, weight: 0.648 }, { col: 36, row: 56, weight: 0.504 }, { col: 36, row: 54, weight: 0.398 }, { col: 39, row: 54, weight: 0.304 }] },
  { name: "post", key: "img.map.ch01.cining.standee.post", x: 3860, y: 5468, w: 120, h: 280, col: 40, row: 56, flip: false, probes: [{ col: 40, row: 56, weight: 0.664 }, { col: 40, row: 55, weight: 0.625 }, { col: 40, row: 54, weight: 0.467 }, { col: 39, row: 56, weight: 0.254 }, { col: 39, row: 55, weight: 0.167 }, { col: 39, row: 54, weight: 0.054 }] },
  { name: "stele", key: "img.map.ch01.cining.standee.stele", x: 912, y: 500, w: 208, h: 312, col: 9, row: 5, flip: false, probes: [{ col: 9, row: 3, weight: 1.0 }, { col: 9, row: 4, weight: 1.0 }, { col: 9, row: 2, weight: 0.936 }, { col: 10, row: 4, weight: 0.44 }, { col: 8, row: 4, weight: 0.4 }, { col: 10, row: 3, weight: 0.337 }, { col: 10, row: 2, weight: 0.325 }, { col: 8, row: 3, weight: 0.152 }, { col: 9, row: 5, weight: 0.11 }, { col: 8, row: 2, weight: 0.069 }, { col: 10, row: 5, weight: 0.052 }] },
  { name: "stele", key: "img.map.ch01.cining.standee.stele", x: 1488, y: 1172, w: 208, h: 312, col: 15, row: 12, flip: false, probes: [{ col: 15, row: 10, weight: 1.0 }, { col: 15, row: 11, weight: 1.0 }, { col: 15, row: 9, weight: 0.936 }, { col: 16, row: 11, weight: 0.44 }, { col: 14, row: 11, weight: 0.4 }, { col: 16, row: 10, weight: 0.337 }, { col: 16, row: 9, weight: 0.325 }, { col: 14, row: 10, weight: 0.152 }, { col: 15, row: 12, weight: 0.11 }, { col: 14, row: 9, weight: 0.069 }, { col: 16, row: 12, weight: 0.052 }] },
  { name: "stele", key: "img.map.ch01.cining.standee.stele", x: 3216, y: 1268, w: 208, h: 312, col: 33, row: 13, flip: false, probes: [{ col: 33, row: 11, weight: 1.0 }, { col: 33, row: 12, weight: 1.0 }, { col: 33, row: 10, weight: 0.936 }, { col: 34, row: 12, weight: 0.44 }, { col: 32, row: 12, weight: 0.4 }, { col: 34, row: 11, weight: 0.337 }, { col: 34, row: 10, weight: 0.325 }, { col: 32, row: 11, weight: 0.152 }, { col: 33, row: 13, weight: 0.11 }, { col: 32, row: 10, weight: 0.069 }, { col: 34, row: 13, weight: 0.052 }] },
  { name: "stele", key: "img.map.ch01.cining.standee.stele", x: 3696, y: 500, w: 208, h: 312, col: 38, row: 5, flip: false, probes: [{ col: 38, row: 3, weight: 1.0 }, { col: 38, row: 4, weight: 1.0 }, { col: 38, row: 2, weight: 0.936 }, { col: 39, row: 4, weight: 0.44 }, { col: 37, row: 4, weight: 0.4 }, { col: 39, row: 3, weight: 0.337 }, { col: 39, row: 2, weight: 0.325 }, { col: 37, row: 3, weight: 0.152 }, { col: 38, row: 5, weight: 0.11 }, { col: 37, row: 2, weight: 0.069 }, { col: 39, row: 5, weight: 0.052 }] },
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
  { name: "eave", key: "img.map.ch01.cining.standee.eave", x: 1392, y: 5460, w: 440, h: 350, col: 14, row: 56, flip: false, probes: [{ col: 14, row: 54, weight: 1.0 }, { col: 15, row: 54, weight: 1.0 }, { col: 13, row: 55, weight: 1.0 }, { col: 14, row: 55, weight: 1.0 }, { col: 15, row: 55, weight: 1.0 }, { col: 15, row: 56, weight: 0.736 }, { col: 13, row: 54, weight: 0.721 }, { col: 16, row: 54, weight: 0.678 }, { col: 12, row: 55, weight: 0.677 }, { col: 16, row: 55, weight: 0.604 }, { col: 14, row: 56, weight: 0.487 }, { col: 15, row: 53, weight: 0.471 }, { col: 13, row: 56, weight: 0.393 }, { col: 16, row: 53, weight: 0.382 }, { col: 14, row: 53, weight: 0.184 }, { col: 16, row: 56, weight: 0.179 }, { col: 12, row: 54, weight: 0.105 }, { col: 12, row: 56, weight: 0.097 }] },
  { name: "eave", key: "img.map.ch01.cining.standee.eave", x: 3984, y: 4788, w: 440, h: 350, col: 41, row: 49, flip: true, probes: [{ col: 40, row: 47, weight: 1.0 }, { col: 41, row: 47, weight: 1.0 }, { col: 40, row: 48, weight: 1.0 }, { col: 41, row: 48, weight: 1.0 }, { col: 42, row: 48, weight: 1.0 }, { col: 40, row: 49, weight: 0.736 }, { col: 42, row: 47, weight: 0.721 }, { col: 39, row: 47, weight: 0.678 }, { col: 43, row: 48, weight: 0.677 }, { col: 39, row: 48, weight: 0.604 }, { col: 41, row: 49, weight: 0.487 }, { col: 40, row: 46, weight: 0.471 }, { col: 42, row: 49, weight: 0.393 }, { col: 39, row: 46, weight: 0.382 }, { col: 41, row: 46, weight: 0.184 }, { col: 39, row: 49, weight: 0.179 }, { col: 43, row: 47, weight: 0.105 }, { col: 43, row: 49, weight: 0.097 }] },
  { name: "eave", key: "img.map.ch01.cining.standee.eave", x: 624, y: 3444, w: 440, h: 350, col: 6, row: 35, flip: false, probes: [{ col: 6, row: 33, weight: 1.0 }, { col: 7, row: 33, weight: 1.0 }, { col: 5, row: 34, weight: 1.0 }, { col: 6, row: 34, weight: 1.0 }, { col: 7, row: 34, weight: 1.0 }, { col: 7, row: 35, weight: 0.736 }, { col: 5, row: 33, weight: 0.721 }, { col: 8, row: 33, weight: 0.678 }, { col: 4, row: 34, weight: 0.677 }, { col: 8, row: 34, weight: 0.604 }, { col: 6, row: 35, weight: 0.487 }, { col: 7, row: 32, weight: 0.471 }, { col: 5, row: 35, weight: 0.393 }, { col: 8, row: 32, weight: 0.382 }, { col: 6, row: 32, weight: 0.184 }, { col: 8, row: 35, weight: 0.179 }, { col: 4, row: 33, weight: 0.105 }, { col: 4, row: 35, weight: 0.097 }] },
  { name: "eave", key: "img.map.ch01.cining.standee.eave", x: 3216, y: 1332, w: 440, h: 350, col: 33, row: 13, flip: true, probes: [{ col: 32, row: 11, weight: 1.0 }, { col: 33, row: 11, weight: 1.0 }, { col: 32, row: 12, weight: 1.0 }, { col: 33, row: 12, weight: 1.0 }, { col: 34, row: 12, weight: 1.0 }, { col: 32, row: 13, weight: 0.736 }, { col: 34, row: 11, weight: 0.721 }, { col: 31, row: 11, weight: 0.678 }, { col: 35, row: 12, weight: 0.677 }, { col: 31, row: 12, weight: 0.604 }, { col: 33, row: 13, weight: 0.487 }, { col: 32, row: 10, weight: 0.471 }, { col: 34, row: 13, weight: 0.393 }, { col: 31, row: 10, weight: 0.382 }, { col: 33, row: 10, weight: 0.184 }, { col: 31, row: 13, weight: 0.179 }, { col: 35, row: 11, weight: 0.105 }, { col: 35, row: 13, weight: 0.097 }] },
  { name: "hosta", key: "img.map.ch01.cining.standee.hosta", x: 447, y: 5453, w: 248, h: 174, col: 4, row: 56, flip: false, probes: [{ col: 4, row: 55, weight: 0.868 }, { col: 4, row: 56, weight: 0.703 }, { col: 5, row: 55, weight: 0.536 }, { col: 5, row: 56, weight: 0.449 }, { col: 3, row: 56, weight: 0.302 }, { col: 3, row: 55, weight: 0.257 }] },
  { name: "hosta", key: "img.map.ch01.cining.standee.hosta", x: 449, y: 5552, w: 248, h: 174, col: 4, row: 57, flip: false, probes: [{ col: 4, row: 56, weight: 0.847 }, { col: 4, row: 57, weight: 0.724 }, { col: 5, row: 56, weight: 0.522 }, { col: 5, row: 57, weight: 0.463 }, { col: 3, row: 57, weight: 0.306 }, { col: 3, row: 56, weight: 0.253 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 526, y: 4702, w: 222, h: 196, col: 5, row: 48, flip: false, probes: [{ col: 5, row: 47, weight: 0.886 }, { col: 5, row: 48, weight: 0.702 }, { col: 6, row: 47, weight: 0.333 }, { col: 4, row: 47, weight: 0.316 }, { col: 6, row: 48, weight: 0.237 }, { col: 4, row: 48, weight: 0.236 }] },
  { name: "hosta", key: "img.map.ch01.cining.standee.hosta", x: 520, y: 5550, w: 248, h: 174, col: 5, row: 57, flip: false, probes: [{ col: 5, row: 56, weight: 0.847 }, { col: 5, row: 57, weight: 0.682 }, { col: 4, row: 57, weight: 0.474 }, { col: 4, row: 56, weight: 0.47 }, { col: 6, row: 56, weight: 0.344 }, { col: 6, row: 57, weight: 0.298 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 640, y: 4694, w: 226, h: 192, col: 6, row: 48, flip: false, probes: [{ col: 6, row: 47, weight: 0.789 }, { col: 6, row: 48, weight: 0.657 }, { col: 7, row: 47, weight: 0.464 }, { col: 7, row: 48, weight: 0.283 }, { col: 5, row: 47, weight: 0.17 }, { col: 5, row: 48, weight: 0.097 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 1872, y: 4620, w: 240, h: 240, col: 19, row: 48, flip: false, probes: [{ col: 19, row: 47, weight: 0.994 }, { col: 19, row: 46, weight: 0.484 }, { col: 20, row: 47, weight: 0.327 }, { col: 18, row: 47, weight: 0.292 }, { col: 20, row: 46, weight: 0.174 }, { col: 18, row: 46, weight: 0.128 }, { col: 19, row: 48, weight: 0.057 }, { col: 19, row: 45, weight: 0.054 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 2094, y: 2100, w: 240, h: 240, col: 21, row: 21, flip: false, probes: [{ col: 21, row: 21, weight: 0.74 }, { col: 21, row: 20, weight: 0.622 }, { col: 22, row: 21, weight: 0.47 }, { col: 22, row: 20, weight: 0.444 }, { col: 21, row: 19, weight: 0.105 }, { col: 22, row: 19, weight: 0.059 }, { col: 20, row: 20, weight: 0.055 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 2004, y: 2434, w: 240, h: 240, col: 20, row: 25, flip: false, probes: [{ col: 20, row: 24, weight: 0.866 }, { col: 21, row: 24, weight: 0.693 }, { col: 20, row: 23, weight: 0.28 }, { col: 21, row: 23, weight: 0.233 }, { col: 20, row: 25, weight: 0.227 }, { col: 21, row: 25, weight: 0.15 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 2216, y: 4388, w: 240, h: 240, col: 23, row: 45, flip: false, probes: [{ col: 23, row: 44, weight: 0.714 }, { col: 22, row: 44, weight: 0.559 }, { col: 23, row: 45, weight: 0.536 }, { col: 22, row: 45, weight: 0.414 }, { col: 23, row: 43, weight: 0.158 }, { col: 22, row: 43, weight: 0.074 }, { col: 24, row: 44, weight: 0.056 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 2352, y: 2508, w: 240, h: 240, col: 24, row: 26, flip: false, probes: [{ col: 24, row: 25, weight: 0.994 }, { col: 24, row: 24, weight: 0.484 }, { col: 25, row: 25, weight: 0.327 }, { col: 23, row: 25, weight: 0.292 }, { col: 25, row: 24, weight: 0.174 }, { col: 23, row: 24, weight: 0.128 }, { col: 24, row: 26, weight: 0.057 }, { col: 24, row: 23, weight: 0.054 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 2548, y: 2508, w: 240, h: 240, col: 26, row: 26, flip: false, probes: [{ col: 26, row: 25, weight: 0.996 }, { col: 26, row: 24, weight: 0.495 }, { col: 27, row: 25, weight: 0.367 }, { col: 25, row: 25, weight: 0.25 }, { col: 27, row: 24, weight: 0.19 }, { col: 25, row: 24, weight: 0.103 }, { col: 26, row: 26, weight: 0.057 }, { col: 26, row: 23, weight: 0.054 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 2484, y: 4164, w: 240, h: 240, col: 25, row: 43, flip: false, probes: [{ col: 25, row: 42, weight: 0.863 }, { col: 26, row: 42, weight: 0.689 }, { col: 25, row: 41, weight: 0.266 }, { col: 25, row: 43, weight: 0.244 }, { col: 26, row: 41, weight: 0.225 }, { col: 26, row: 43, weight: 0.164 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 2900, y: 4620, w: 240, h: 240, col: 30, row: 48, flip: false, probes: [{ col: 30, row: 47, weight: 0.944 }, { col: 29, row: 47, weight: 0.58 }, { col: 30, row: 46, weight: 0.478 }, { col: 29, row: 46, weight: 0.263 }, { col: 31, row: 47, weight: 0.088 }, { col: 30, row: 45, weight: 0.059 }] },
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
