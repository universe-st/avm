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
  { id: "tree.west", x: 904, y: 5071, kind: "bloom" },
  { id: "tree.east", x: 4264, y: 5263, kind: "bare" },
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
