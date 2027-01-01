/**
 * 坤宁宫宫苑运行时元数据 —— 由 `tools/compose-kunning-map.py` 生成，**不要手改**。
 *
 * 源数据来自 `src/map/rooms/ch01-kunning.ts`：KUNNING_ROOM_ASCII + KUNNING_TERRAIN +
 * KUNNING_PROPS / KUNNING_POINTS.lions / KUNNING_ZONES / KUNNING_GATES。
 * 坐标：`col/row` 零基格；`x/y/w/h` 为世界设计像素（96/格，与 RoomDef.tileSize 一致）。
 * 立物本体不进 terrain 底图块：运行时由 KunningGarden 按 `key`（cining 立物来自 ch01.cining 纹理）与 `w/h` 绘制。
 */

export interface KunningMapBlock {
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

/** 立物不透明覆盖格（col/row 零基格，weight=该格被不透明像素覆盖的比例），供白雾三态与树冠遮挡半透明计算。 */
export interface KunningMapStandeeProbe {
  readonly col: number;
  readonly row: number;
  readonly weight: number;
}

/** 立物（契约 13 种：慈宁宫复用立物 + 坤宁宫专属立物；废稿堆复用 edict-pile）：根底锚点世界 px 与显示尺寸 w/h。 */
export interface KunningMapStandee {
  readonly name: string;
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly col: number;
  readonly row: number;
  readonly flip: boolean;
  readonly probes: readonly KunningMapStandeeProbe[];
}

/** 高处屋檐/墙体段：`sx/sy/sw/sh` 是所属底图纹理的源像素矩形；`x/y/w/h` 是世界设计像素矩形；
 *  `bottomY` 是该墙行底缘（世界设计 y），运行时用 characterDepth 与立物/角色同表排序。 */
export interface KunningMapOverhead {
  readonly index: number;
  readonly key: string;
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
  readonly bottomY: number;
}

export const KUNNING_MAP_BLOCKS: readonly KunningMapBlock[] = [
  { index: 0, key: "img.map.ch01.kunning.terrain0", url: "assets/img/map/ch01/kunning/terrain-0.webp", col: 0, row: 0, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 1, key: "img.map.ch01.kunning.terrain1", url: "assets/img/map/ch01/kunning/terrain-1.webp", col: 16, row: 0, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 2, key: "img.map.ch01.kunning.terrain2", url: "assets/img/map/ch01/kunning/terrain-2.webp", col: 32, row: 0, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 3, key: "img.map.ch01.kunning.terrain3", url: "assets/img/map/ch01/kunning/terrain-3.webp", col: 48, row: 0, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 4, key: "img.map.ch01.kunning.terrain4", url: "assets/img/map/ch01/kunning/terrain-4.webp", col: 0, row: 18, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 5, key: "img.map.ch01.kunning.terrain5", url: "assets/img/map/ch01/kunning/terrain-5.webp", col: 16, row: 18, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 6, key: "img.map.ch01.kunning.terrain6", url: "assets/img/map/ch01/kunning/terrain-6.webp", col: 32, row: 18, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", url: "assets/img/map/ch01/kunning/terrain-7.webp", col: 48, row: 18, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 8, key: "img.map.ch01.kunning.terrain8", url: "assets/img/map/ch01/kunning/terrain-8.webp", col: 0, row: 36, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 9, key: "img.map.ch01.kunning.terrain9", url: "assets/img/map/ch01/kunning/terrain-9.webp", col: 16, row: 36, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 10, key: "img.map.ch01.kunning.terrain10", url: "assets/img/map/ch01/kunning/terrain-10.webp", col: 32, row: 36, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", url: "assets/img/map/ch01/kunning/terrain-11.webp", col: 48, row: 36, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", url: "assets/img/map/ch01/kunning/terrain-12.webp", col: 0, row: 54, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", url: "assets/img/map/ch01/kunning/terrain-13.webp", col: 16, row: 54, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 14, key: "img.map.ch01.kunning.terrain14", url: "assets/img/map/ch01/kunning/terrain-14.webp", col: 32, row: 54, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 15, key: "img.map.ch01.kunning.terrain15", url: "assets/img/map/ch01/kunning/terrain-15.webp", col: 48, row: 54, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 16, key: "img.map.ch01.kunning.terrain16", url: "assets/img/map/ch01/kunning/terrain-16.webp", col: 0, row: 72, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 17, key: "img.map.ch01.kunning.terrain17", url: "assets/img/map/ch01/kunning/terrain-17.webp", col: 16, row: 72, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 18, key: "img.map.ch01.kunning.terrain18", url: "assets/img/map/ch01/kunning/terrain-18.webp", col: 32, row: 72, cols: 16, rows: 18, w: 1536, h: 1728 },
  { index: 19, key: "img.map.ch01.kunning.terrain19", url: "assets/img/map/ch01/kunning/terrain-19.webp", col: 48, row: 72, cols: 16, rows: 18, w: 1536, h: 1728 },
];

export const KUNNING_MAP_OVERHEAD: readonly KunningMapOverhead[] = [
  { index: 0, key: "img.map.ch01.kunning.terrain0", sx: 0, sy: 0, sw: 768, sh: 864, x: 0, y: 0, w: 1536, h: 1728, col: 0, row: 0, cols: 16, rows: 18, bottomY: 1728 },
  { index: 1, key: "img.map.ch01.kunning.terrain1", sx: 0, sy: 0, sw: 768, sh: 768, x: 1536, y: 0, w: 1536, h: 1536, col: 16, row: 0, cols: 16, rows: 16, bottomY: 1536 },
  { index: 2, key: "img.map.ch01.kunning.terrain2", sx: 0, sy: 0, sw: 768, sh: 768, x: 3072, y: 0, w: 1536, h: 1536, col: 32, row: 0, cols: 16, rows: 16, bottomY: 1536 },
  { index: 3, key: "img.map.ch01.kunning.terrain3", sx: 0, sy: 0, sw: 768, sh: 864, x: 4608, y: 0, w: 1536, h: 1728, col: 48, row: 0, cols: 16, rows: 18, bottomY: 1728 },
  { index: 1, key: "img.map.ch01.kunning.terrain1", sx: 0, sy: 768, sw: 624, sh: 96, x: 1536, y: 1536, w: 1248, h: 192, col: 16, row: 16, cols: 13, rows: 2, bottomY: 1728 },
  { index: 2, key: "img.map.ch01.kunning.terrain2", sx: 192, sy: 768, sw: 576, sh: 96, x: 3456, y: 1536, w: 1152, h: 192, col: 36, row: 16, cols: 12, rows: 2, bottomY: 1728 },
  { index: 4, key: "img.map.ch01.kunning.terrain4", sx: 0, sy: 0, sw: 768, sh: 768, x: 0, y: 1728, w: 1536, h: 1536, col: 0, row: 18, cols: 16, rows: 16, bottomY: 3264 },
  { index: 5, key: "img.map.ch01.kunning.terrain5", sx: 0, sy: 0, sw: 624, sh: 144, x: 1536, y: 1728, w: 1248, h: 288, col: 16, row: 18, cols: 13, rows: 3, bottomY: 2016 },
  { index: 6, key: "img.map.ch01.kunning.terrain6", sx: 192, sy: 0, sw: 576, sh: 144, x: 3456, y: 1728, w: 1152, h: 288, col: 36, row: 18, cols: 12, rows: 3, bottomY: 2016 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 0, sy: 0, sw: 336, sh: 48, x: 4608, y: 1728, w: 672, h: 96, col: 48, row: 18, cols: 7, rows: 1, bottomY: 1824 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 480, sy: 0, sw: 288, sh: 48, x: 5568, y: 1728, w: 576, h: 96, col: 58, row: 18, cols: 6, rows: 1, bottomY: 1824 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 0, sy: 48, sw: 144, sh: 288, x: 4608, y: 1824, w: 288, h: 576, col: 48, row: 19, cols: 3, rows: 6, bottomY: 2400 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 624, sy: 48, sw: 144, sh: 528, x: 5856, y: 1824, w: 288, h: 1056, col: 61, row: 19, cols: 3, rows: 11, bottomY: 2880 },
  { index: 5, key: "img.map.ch01.kunning.terrain5", sx: 0, sy: 144, sw: 672, sh: 96, x: 1536, y: 2016, w: 1344, h: 192, col: 16, row: 21, cols: 14, rows: 2, bottomY: 2208 },
  { index: 6, key: "img.map.ch01.kunning.terrain6", sx: 144, sy: 144, sw: 624, sh: 96, x: 3360, y: 2016, w: 1248, h: 192, col: 35, row: 21, cols: 13, rows: 2, bottomY: 2208 },
  { index: 5, key: "img.map.ch01.kunning.terrain5", sx: 0, sy: 240, sw: 240, sh: 528, x: 1536, y: 2208, w: 480, h: 1056, col: 16, row: 23, cols: 5, rows: 11, bottomY: 3264 },
  { index: 6, key: "img.map.ch01.kunning.terrain6", sx: 576, sy: 240, sw: 192, sh: 624, x: 4224, y: 2208, w: 384, h: 1248, col: 44, row: 23, cols: 4, rows: 13, bottomY: 3456 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 0, sy: 336, sw: 432, sh: 48, x: 4608, y: 2400, w: 864, h: 96, col: 48, row: 25, cols: 9, rows: 1, bottomY: 2496 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 0, sy: 384, sw: 144, sh: 432, x: 4608, y: 2496, w: 288, h: 864, col: 48, row: 26, cols: 3, rows: 9, bottomY: 3360 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 336, sy: 576, sw: 432, sh: 48, x: 5280, y: 2880, w: 864, h: 96, col: 55, row: 30, cols: 9, rows: 1, bottomY: 2976 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 624, sy: 624, sw: 144, sh: 240, x: 5856, y: 2976, w: 288, h: 480, col: 61, row: 31, cols: 3, rows: 5, bottomY: 3456 },
  { index: 4, key: "img.map.ch01.kunning.terrain4", sx: 0, sy: 768, sw: 336, sh: 96, x: 0, y: 3264, w: 672, h: 192, col: 0, row: 34, cols: 7, rows: 2, bottomY: 3456 },
  { index: 5, key: "img.map.ch01.kunning.terrain5", sx: 144, sy: 768, sw: 96, sh: 96, x: 1824, y: 3264, w: 192, h: 192, col: 19, row: 34, cols: 2, rows: 2, bottomY: 3456 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 0, sy: 816, sw: 192, sh: 48, x: 4608, y: 3360, w: 384, h: 96, col: 48, row: 35, cols: 4, rows: 1, bottomY: 3456 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 384, sy: 816, sw: 96, sh: 48, x: 5376, y: 3360, w: 192, h: 96, col: 56, row: 35, cols: 2, rows: 1, bottomY: 3456 },
  { index: 8, key: "img.map.ch01.kunning.terrain8", sx: 0, sy: 0, sw: 336, sh: 864, x: 0, y: 3456, w: 672, h: 1728, col: 0, row: 36, cols: 7, rows: 18, bottomY: 5184 },
  { index: 9, key: "img.map.ch01.kunning.terrain9", sx: 144, sy: 0, sw: 96, sh: 144, x: 1824, y: 3456, w: 192, h: 288, col: 19, row: 36, cols: 2, rows: 3, bottomY: 3744 },
  { index: 10, key: "img.map.ch01.kunning.terrain10", sx: 576, sy: 0, sw: 96, sh: 144, x: 4224, y: 3456, w: 192, h: 288, col: 44, row: 36, cols: 2, rows: 3, bottomY: 3744 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 624, sy: 0, sw: 144, sh: 864, x: 5856, y: 3456, w: 288, h: 1728, col: 61, row: 36, cols: 3, rows: 18, bottomY: 5184 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 48, sy: 192, sw: 144, sh: 48, x: 4704, y: 3840, w: 288, h: 96, col: 49, row: 40, cols: 3, rows: 1, bottomY: 3936 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 336, sy: 192, sw: 144, sh: 48, x: 5280, y: 3840, w: 288, h: 96, col: 55, row: 40, cols: 3, rows: 1, bottomY: 3936 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 48, sy: 240, sw: 48, sh: 192, x: 4704, y: 3936, w: 96, h: 384, col: 49, row: 41, cols: 1, rows: 4, bottomY: 4320 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 432, sy: 240, sw: 48, sh: 192, x: 5472, y: 3936, w: 96, h: 384, col: 57, row: 41, cols: 1, rows: 4, bottomY: 4320 },
  { index: 9, key: "img.map.ch01.kunning.terrain9", sx: 144, sy: 288, sw: 96, sh: 288, x: 1824, y: 4032, w: 192, h: 576, col: 19, row: 42, cols: 2, rows: 6, bottomY: 4608 },
  { index: 10, key: "img.map.ch01.kunning.terrain10", sx: 576, sy: 288, sw: 96, sh: 576, x: 4224, y: 4032, w: 192, h: 1152, col: 44, row: 42, cols: 2, rows: 12, bottomY: 5184 },
  { index: 8, key: "img.map.ch01.kunning.terrain8", sx: 672, sy: 576, sw: 96, sh: 48, x: 1344, y: 4608, w: 192, h: 96, col: 14, row: 48, cols: 2, rows: 1, bottomY: 4704 },
  { index: 9, key: "img.map.ch01.kunning.terrain9", sx: 0, sy: 576, sw: 240, sh: 48, x: 1536, y: 4608, w: 480, h: 96, col: 16, row: 48, cols: 5, rows: 1, bottomY: 4704 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 48, sy: 576, sw: 48, sh: 240, x: 4704, y: 4608, w: 96, h: 480, col: 49, row: 48, cols: 1, rows: 5, bottomY: 5088 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 432, sy: 576, sw: 48, sh: 240, x: 5472, y: 4608, w: 96, h: 480, col: 57, row: 48, cols: 1, rows: 5, bottomY: 5088 },
  { index: 8, key: "img.map.ch01.kunning.terrain8", sx: 672, sy: 624, sw: 48, sh: 240, x: 1344, y: 4704, w: 96, h: 480, col: 14, row: 49, cols: 1, rows: 5, bottomY: 5184 },
  { index: 9, key: "img.map.ch01.kunning.terrain9", sx: 144, sy: 624, sw: 96, sh: 240, x: 1824, y: 4704, w: 192, h: 480, col: 19, row: 49, cols: 2, rows: 5, bottomY: 5184 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 48, sy: 816, sw: 144, sh: 48, x: 4704, y: 5088, w: 288, h: 96, col: 49, row: 53, cols: 3, rows: 1, bottomY: 5184 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 336, sy: 816, sw: 144, sh: 48, x: 5280, y: 5088, w: 288, h: 96, col: 55, row: 53, cols: 3, rows: 1, bottomY: 5184 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 0, sy: 0, sw: 336, sh: 96, x: 0, y: 5184, w: 672, h: 192, col: 0, row: 54, cols: 7, rows: 2, bottomY: 5376 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 672, sy: 0, sw: 96, sh: 48, x: 1344, y: 5184, w: 192, h: 96, col: 14, row: 54, cols: 2, rows: 1, bottomY: 5280 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 144, sy: 0, sw: 96, sh: 96, x: 1824, y: 5184, w: 192, h: 192, col: 19, row: 54, cols: 2, rows: 2, bottomY: 5376 },
  { index: 14, key: "img.map.ch01.kunning.terrain14", sx: 576, sy: 0, sw: 96, sh: 240, x: 4224, y: 5184, w: 192, h: 480, col: 44, row: 54, cols: 2, rows: 5, bottomY: 5664 },
  { index: 15, key: "img.map.ch01.kunning.terrain15", sx: 624, sy: 0, sw: 144, sh: 864, x: 5856, y: 5184, w: 288, h: 1728, col: 61, row: 54, cols: 3, rows: 18, bottomY: 6912 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 0, sy: 96, sw: 576, sh: 48, x: 0, y: 5376, w: 1152, h: 96, col: 0, row: 56, cols: 12, rows: 1, bottomY: 5472 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 0, sy: 96, sw: 240, sh: 48, x: 1536, y: 5376, w: 480, h: 96, col: 16, row: 56, cols: 5, rows: 1, bottomY: 5472 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 0, sy: 144, sw: 336, sh: 720, x: 0, y: 5472, w: 672, h: 1440, col: 0, row: 57, cols: 7, rows: 15, bottomY: 6912 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 144, sy: 144, sw: 96, sh: 192, x: 1824, y: 5472, w: 192, h: 384, col: 19, row: 57, cols: 2, rows: 4, bottomY: 5856 },
  { index: 14, key: "img.map.ch01.kunning.terrain14", sx: 576, sy: 240, sw: 192, sh: 48, x: 4224, y: 5664, w: 384, h: 96, col: 44, row: 59, cols: 4, rows: 1, bottomY: 5760 },
  { index: 15, key: "img.map.ch01.kunning.terrain15", sx: 0, sy: 240, sw: 96, sh: 48, x: 4608, y: 5664, w: 192, h: 96, col: 48, row: 59, cols: 2, rows: 1, bottomY: 5760 },
  { index: 15, key: "img.map.ch01.kunning.terrain15", sx: 288, sy: 240, sw: 192, sh: 48, x: 5184, y: 5664, w: 384, h: 96, col: 54, row: 59, cols: 4, rows: 1, bottomY: 5760 },
  { index: 14, key: "img.map.ch01.kunning.terrain14", sx: 576, sy: 288, sw: 96, sh: 48, x: 4224, y: 5760, w: 192, h: 96, col: 44, row: 60, cols: 2, rows: 1, bottomY: 5856 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 144, sy: 336, sw: 576, sh: 48, x: 1824, y: 5856, w: 1152, h: 96, col: 19, row: 61, cols: 12, rows: 1, bottomY: 5952 },
  { index: 14, key: "img.map.ch01.kunning.terrain14", sx: 96, sy: 336, sw: 576, sh: 48, x: 3264, y: 5856, w: 1152, h: 96, col: 34, row: 61, cols: 12, rows: 1, bottomY: 5952 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 144, sy: 384, sw: 480, sh: 480, x: 1824, y: 5952, w: 960, h: 960, col: 19, row: 62, cols: 10, rows: 10, bottomY: 6912 },
  { index: 14, key: "img.map.ch01.kunning.terrain14", sx: 192, sy: 384, sw: 480, sh: 480, x: 3456, y: 5952, w: 960, h: 960, col: 36, row: 62, cols: 10, rows: 10, bottomY: 6912 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 384, sy: 480, sw: 48, sh: 144, x: 768, y: 6144, w: 96, h: 288, col: 8, row: 64, cols: 1, rows: 3, bottomY: 6432 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 384, sy: 624, sw: 192, sh: 48, x: 768, y: 6432, w: 384, h: 96, col: 8, row: 67, cols: 4, rows: 1, bottomY: 6528 },
  { index: 16, key: "img.map.ch01.kunning.terrain16", sx: 0, sy: 0, sw: 336, sh: 48, x: 0, y: 6912, w: 672, h: 96, col: 0, row: 72, cols: 7, rows: 1, bottomY: 7008 },
  { index: 17, key: "img.map.ch01.kunning.terrain17", sx: 144, sy: 0, sw: 480, sh: 48, x: 1824, y: 6912, w: 960, h: 96, col: 19, row: 72, cols: 10, rows: 1, bottomY: 7008 },
  { index: 18, key: "img.map.ch01.kunning.terrain18", sx: 192, sy: 0, sw: 480, sh: 48, x: 3456, y: 6912, w: 960, h: 96, col: 36, row: 72, cols: 10, rows: 1, bottomY: 7008 },
  { index: 19, key: "img.map.ch01.kunning.terrain19", sx: 624, sy: 0, sw: 144, sh: 48, x: 5856, y: 6912, w: 288, h: 96, col: 61, row: 72, cols: 3, rows: 1, bottomY: 7008 },
  { index: 16, key: "img.map.ch01.kunning.terrain16", sx: 0, sy: 48, sw: 528, sh: 48, x: 0, y: 7008, w: 1056, h: 96, col: 0, row: 73, cols: 11, rows: 1, bottomY: 7104 },
  { index: 16, key: "img.map.ch01.kunning.terrain16", sx: 720, sy: 48, sw: 48, sh: 48, x: 1440, y: 7008, w: 96, h: 96, col: 15, row: 73, cols: 1, rows: 1, bottomY: 7104 },
  { index: 17, key: "img.map.ch01.kunning.terrain17", sx: 0, sy: 48, sw: 624, sh: 48, x: 1536, y: 7008, w: 1248, h: 96, col: 16, row: 73, cols: 13, rows: 1, bottomY: 7104 },
  { index: 18, key: "img.map.ch01.kunning.terrain18", sx: 192, sy: 48, sw: 576, sh: 48, x: 3456, y: 7008, w: 1152, h: 96, col: 36, row: 73, cols: 12, rows: 1, bottomY: 7104 },
  { index: 19, key: "img.map.ch01.kunning.terrain19", sx: 0, sy: 48, sw: 48, sh: 48, x: 4608, y: 7008, w: 96, h: 96, col: 48, row: 73, cols: 1, rows: 1, bottomY: 7104 },
  { index: 19, key: "img.map.ch01.kunning.terrain19", sx: 240, sy: 48, sw: 528, sh: 48, x: 5088, y: 7008, w: 1056, h: 96, col: 53, row: 73, cols: 11, rows: 1, bottomY: 7104 },
  { index: 16, key: "img.map.ch01.kunning.terrain16", sx: 0, sy: 96, sw: 336, sh: 480, x: 0, y: 7104, w: 672, h: 960, col: 0, row: 74, cols: 7, rows: 10, bottomY: 8064 },
  { index: 19, key: "img.map.ch01.kunning.terrain19", sx: 480, sy: 96, sw: 288, sh: 480, x: 5568, y: 7104, w: 576, h: 960, col: 58, row: 74, cols: 6, rows: 10, bottomY: 8064 },
  { index: 16, key: "img.map.ch01.kunning.terrain16", sx: 0, sy: 576, sw: 768, sh: 192, x: 0, y: 8064, w: 1536, h: 384, col: 0, row: 84, cols: 16, rows: 4, bottomY: 8448 },
  { index: 17, key: "img.map.ch01.kunning.terrain17", sx: 0, sy: 576, sw: 624, sh: 144, x: 1536, y: 8064, w: 1248, h: 288, col: 16, row: 84, cols: 13, rows: 3, bottomY: 8352 },
  { index: 18, key: "img.map.ch01.kunning.terrain18", sx: 192, sy: 576, sw: 576, sh: 144, x: 3456, y: 8064, w: 1152, h: 288, col: 36, row: 84, cols: 12, rows: 3, bottomY: 8352 },
  { index: 19, key: "img.map.ch01.kunning.terrain19", sx: 0, sy: 576, sw: 768, sh: 192, x: 4608, y: 8064, w: 1536, h: 384, col: 48, row: 84, cols: 16, rows: 4, bottomY: 8448 },
  { index: 17, key: "img.map.ch01.kunning.terrain17", sx: 0, sy: 720, sw: 720, sh: 48, x: 1536, y: 8352, w: 1440, h: 96, col: 16, row: 87, cols: 15, rows: 1, bottomY: 8448 },
  { index: 18, key: "img.map.ch01.kunning.terrain18", sx: 96, sy: 720, sw: 672, sh: 48, x: 3264, y: 8352, w: 1344, h: 96, col: 34, row: 87, cols: 14, rows: 1, bottomY: 8448 },
];

export const KUNNING_MAP_TILE = 96;
export const KUNNING_MAP_COLS = 64;
export const KUNNING_MAP_ROWS = 88;

/** 水面连通块的外接格矩形 [c0,r0,c1,r1)（东/西两莲池水面波纹与锦鲤水域自动适配）。 */
export const KUNNING_MAP_WATER_RECTS: readonly (readonly [number, number, number, number])[] = [
  [27, 39, 31, 50],
  [34, 39, 38, 50],
];

/** 10 个分区（世界像素矩形 [x0,y0,x1,y1]）。 */
export const KUNNING_MAP_ZONES: readonly { readonly id: string; readonly title: string; readonly rect: readonly [number, number, number, number] }[] = [
  { id: "southEntrance", title: "南入口 · 承露夹道", rect: [2688, 8064, 3552, 8448] },
  { id: "southStreet", title: "外廓南横街", rect: [672, 7104, 5568, 8064] },
  { id: "hydrangeaCourt", title: "西南海棠影壁院", rect: [672, 5472, 1824, 7104] },
  { id: "westAlley", title: "西宫墙外巷", rect: [672, 3264, 1824, 5376] },
  { id: "backlane", title: "东南值房后巷", rect: [4416, 5760, 5856, 7008] },
  { id: "edictCourt", title: "东宫墙外巷", rect: [4416, 3456, 5856, 5664] },
  { id: "yangxinAlley", title: "养心殿偏门 · 长夹道", rect: [4800, 1728, 5856, 3360] },
  { id: "forecourt", title: "坤宁宫前庭 · 外院 / 东西回廊", rect: [2016, 2208, 4224, 5856] },
  { id: "poolCore", title: "前庭核心 · 四狮莲池", rect: [2400, 3264, 3840, 5280] },
  { id: "innerGate", title: "正殿内门", rect: [2688, 1536, 3552, 2208] },
];

/** 立物清单（按根底 y 由 garden 用 characterDepth 与角色同表排序；探针只落在 # / o 格）。 */
export const KUNNING_MAP_STANDEES: readonly KunningMapStandee[] = [
  { name: "censer", key: "img.map.ch01.kunning.standee.censer", x: 2832, y: 2496, w: 160, h: 167, col: 29, row: 25, flip: false, probes: [{ col: 29, row: 25, weight: 0.405 }] },
  { name: "censer", key: "img.map.ch01.kunning.standee.censer", x: 3408, y: 2496, w: 160, h: 167, col: 35, row: 25, flip: true, probes: [{ col: 35, row: 25, weight: 0.405 }] },
  { name: "crane", key: "img.map.ch01.kunning.standee.crane", x: 2448, y: 2496, w: 120, h: 163, col: 25, row: 25, flip: false, probes: [{ col: 25, row: 25, weight: 0.526 }] },
  { name: "crane", key: "img.map.ch01.kunning.standee.crane", x: 3792, y: 2496, w: 120, h: 163, col: 39, row: 25, flip: true, probes: [{ col: 39, row: 25, weight: 0.526 }] },
  { name: "edict-pile", key: "img.map.ch01.kunning.standee.edictPile", x: 5328, y: 4512, w: 144, h: 94, col: 55, row: 46, flip: false, probes: [{ col: 55, row: 46, weight: 0.8 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 2736, y: 4032, w: 240, h: 240, col: 28, row: 41, flip: false, probes: [{ col: 28, row: 41, weight: 0.835 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 2736, y: 4608, w: 240, h: 240, col: 28, row: 47, flip: false, probes: [{ col: 28, row: 47, weight: 0.835 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 3504, y: 4032, w: 240, h: 240, col: 36, row: 41, flip: false, probes: [{ col: 36, row: 41, weight: 0.835 }] },
  { name: "reeds", key: "img.map.ch01.cining.standee.reeds", x: 3504, y: 4608, w: 240, h: 240, col: 36, row: 47, flip: false, probes: [{ col: 36, row: 47, weight: 0.835 }] },
  { name: "tree-bloom", key: "img.map.ch01.cining.standee.treeBloom", x: 816, y: 6048, w: 672, h: 532, col: 8, row: 62, flip: false, probes: [{ col: 7, row: 59, weight: 1.0 }, { col: 8, row: 59, weight: 1.0 }, { col: 9, row: 59, weight: 1.0 }, { col: 8, row: 58, weight: 0.972 }, { col: 9, row: 58, weight: 0.947 }, { col: 10, row: 59, weight: 0.944 }, { col: 10, row: 60, weight: 0.911 }, { col: 8, row: 62, weight: 0.91 }, { col: 9, row: 60, weight: 0.885 }, { col: 7, row: 60, weight: 0.881 }, { col: 8, row: 60, weight: 0.881 }, { col: 8, row: 61, weight: 0.749 }, { col: 6, row: 60, weight: 0.739 }, { col: 7, row: 58, weight: 0.549 }, { col: 11, row: 60, weight: 0.521 }, { col: 10, row: 58, weight: 0.45 }, { col: 6, row: 59, weight: 0.415 }, { col: 7, row: 62, weight: 0.362 }, { col: 9, row: 62, weight: 0.35 }, { col: 11, row: 59, weight: 0.277 }, { col: 6, row: 58, weight: 0.243 }, { col: 8, row: 57, weight: 0.227 }, { col: 6, row: 61, weight: 0.219 }, { col: 10, row: 61, weight: 0.167 }, { col: 9, row: 61, weight: 0.165 }, { col: 11, row: 58, weight: 0.135 }, { col: 9, row: 57, weight: 0.123 }, { col: 7, row: 61, weight: 0.107 }, { col: 11, row: 61, weight: 0.089 }, { col: 7, row: 57, weight: 0.067 }, { col: 10, row: 57, weight: 0.057 }, { col: 10, row: 62, weight: 0.051 }] },
  { name: "tree-bloom", key: "img.map.ch01.cining.standee.treeBloom", x: 816, y: 4320, w: 576, h: 456, col: 8, row: 44, flip: true, probes: [{ col: 8, row: 41, weight: 1.0 }, { col: 8, row: 42, weight: 0.987 }, { col: 7, row: 41, weight: 0.984 }, { col: 7, row: 42, weight: 0.96 }, { col: 9, row: 42, weight: 0.948 }, { col: 6, row: 42, weight: 0.845 }, { col: 8, row: 44, weight: 0.822 }, { col: 9, row: 41, weight: 0.769 }, { col: 8, row: 43, weight: 0.709 }, { col: 6, row: 41, weight: 0.608 }, { col: 8, row: 40, weight: 0.451 }, { col: 10, row: 42, weight: 0.431 }, { col: 6, row: 43, weight: 0.382 }, { col: 7, row: 40, weight: 0.365 }, { col: 7, row: 43, weight: 0.356 }, { col: 9, row: 43, weight: 0.353 }, { col: 7, row: 44, weight: 0.256 }, { col: 9, row: 44, weight: 0.249 }, { col: 10, row: 41, weight: 0.207 }, { col: 5, row: 42, weight: 0.132 }, { col: 10, row: 43, weight: 0.131 }, { col: 9, row: 40, weight: 0.118 }] },
  { name: "tree-bloom", key: "img.map.ch01.cining.standee.treeBloom", x: 2352, y: 3072, w: 672, h: 532, col: 24, row: 31, flip: false, probes: [{ col: 23, row: 28, weight: 1.0 }, { col: 24, row: 28, weight: 1.0 }, { col: 25, row: 28, weight: 1.0 }, { col: 24, row: 27, weight: 0.972 }, { col: 25, row: 27, weight: 0.947 }, { col: 26, row: 28, weight: 0.944 }, { col: 26, row: 29, weight: 0.911 }, { col: 24, row: 31, weight: 0.91 }, { col: 25, row: 29, weight: 0.885 }, { col: 23, row: 29, weight: 0.881 }, { col: 24, row: 29, weight: 0.881 }, { col: 24, row: 30, weight: 0.749 }, { col: 22, row: 29, weight: 0.739 }, { col: 23, row: 27, weight: 0.549 }, { col: 27, row: 29, weight: 0.521 }, { col: 26, row: 27, weight: 0.45 }, { col: 22, row: 28, weight: 0.415 }, { col: 23, row: 31, weight: 0.362 }, { col: 25, row: 31, weight: 0.35 }, { col: 27, row: 28, weight: 0.277 }, { col: 22, row: 27, weight: 0.243 }, { col: 24, row: 26, weight: 0.227 }, { col: 22, row: 30, weight: 0.219 }, { col: 26, row: 30, weight: 0.167 }, { col: 25, row: 30, weight: 0.165 }, { col: 27, row: 27, weight: 0.135 }, { col: 25, row: 26, weight: 0.123 }, { col: 23, row: 30, weight: 0.107 }, { col: 27, row: 30, weight: 0.089 }, { col: 23, row: 26, weight: 0.067 }, { col: 26, row: 26, weight: 0.057 }, { col: 26, row: 31, weight: 0.051 }] },
  { name: "tree-bloom", key: "img.map.ch01.cining.standee.treeBloom", x: 3888, y: 3072, w: 672, h: 532, col: 40, row: 31, flip: true, probes: [{ col: 39, row: 28, weight: 1.0 }, { col: 40, row: 28, weight: 1.0 }, { col: 41, row: 28, weight: 1.0 }, { col: 40, row: 27, weight: 0.972 }, { col: 39, row: 27, weight: 0.947 }, { col: 38, row: 28, weight: 0.944 }, { col: 38, row: 29, weight: 0.911 }, { col: 40, row: 31, weight: 0.91 }, { col: 39, row: 29, weight: 0.885 }, { col: 40, row: 29, weight: 0.881 }, { col: 41, row: 29, weight: 0.881 }, { col: 40, row: 30, weight: 0.749 }, { col: 42, row: 29, weight: 0.739 }, { col: 41, row: 27, weight: 0.549 }, { col: 37, row: 29, weight: 0.521 }, { col: 38, row: 27, weight: 0.45 }, { col: 42, row: 28, weight: 0.415 }, { col: 41, row: 31, weight: 0.362 }, { col: 39, row: 31, weight: 0.35 }, { col: 37, row: 28, weight: 0.277 }, { col: 42, row: 27, weight: 0.243 }, { col: 40, row: 26, weight: 0.227 }, { col: 42, row: 30, weight: 0.219 }, { col: 38, row: 30, weight: 0.167 }, { col: 39, row: 30, weight: 0.165 }, { col: 37, row: 27, weight: 0.135 }, { col: 39, row: 26, weight: 0.123 }, { col: 41, row: 30, weight: 0.107 }, { col: 37, row: 30, weight: 0.089 }, { col: 41, row: 26, weight: 0.067 }, { col: 38, row: 26, weight: 0.057 }, { col: 38, row: 31, weight: 0.051 }] },
  { name: "tree-bare", key: "img.map.ch01.cining.standee.treeBare", x: 5424, y: 6720, w: 582, h: 456, col: 56, row: 69, flip: false, probes: [{ col: 56, row: 69, weight: 0.822 }, { col: 56, row: 68, weight: 0.652 }, { col: 56, row: 67, weight: 0.588 }, { col: 55, row: 67, weight: 0.467 }, { col: 57, row: 67, weight: 0.464 }, { col: 57, row: 66, weight: 0.424 }, { col: 56, row: 66, weight: 0.413 }, { col: 55, row: 66, weight: 0.297 }, { col: 58, row: 67, weight: 0.231 }, { col: 58, row: 66, weight: 0.219 }, { col: 55, row: 69, weight: 0.217 }, { col: 57, row: 69, weight: 0.215 }, { col: 57, row: 68, weight: 0.185 }, { col: 55, row: 68, weight: 0.142 }, { col: 54, row: 67, weight: 0.139 }, { col: 58, row: 68, weight: 0.124 }, { col: 56, row: 65, weight: 0.095 }, { col: 57, row: 65, weight: 0.092 }] },
  { name: "rockery", key: "img.map.ch01.cining.standee.rockery", x: 1488, y: 6432, w: 448, h: 432, col: 15, row: 66, flip: false, probes: [{ col: 15, row: 66, weight: 0.871 }, { col: 16, row: 66, weight: 0.863 }] },
  { name: "rockery", key: "img.map.ch01.cining.standee.rockery", x: 2352, y: 5568, w: 448, h: 432, col: 24, row: 57, flip: false, probes: [{ col: 24, row: 57, weight: 0.871 }, { col: 25, row: 57, weight: 0.863 }] },
  { name: "rockery", key: "img.map.ch01.cining.standee.rockery", x: 3888, y: 5568, w: 448, h: 432, col: 40, row: 57, flip: true, probes: [{ col: 40, row: 57, weight: 0.871 }, { col: 39, row: 57, weight: 0.867 }] },
  { name: "rockery", key: "img.map.ch01.cining.standee.rockery", x: 5520, y: 6144, w: 448, h: 432, col: 57, row: 63, flip: true, probes: [{ col: 57, row: 63, weight: 0.871 }, { col: 56, row: 63, weight: 0.867 }] },
  { name: "edict-pile", key: "img.map.ch01.kunning.standee.edictPile", x: 4944, y: 4320, w: 144, h: 94, col: 51, row: 44, flip: false, probes: [{ col: 51, row: 44, weight: 0.8 }] },
  { name: "edict-pile", key: "img.map.ch01.kunning.standee.edictPile", x: 4656, y: 4032, w: 144, h: 94, col: 48, row: 41, flip: false, probes: [{ col: 48, row: 41, weight: 0.8 }] },
  { name: "edict-pile", key: "img.map.ch01.kunning.standee.edictPile", x: 4848, y: 5376, w: 144, h: 94, col: 50, row: 55, flip: false, probes: [{ col: 50, row: 55, weight: 0.8 }] },
  { name: "edict-pile", key: "img.map.ch01.kunning.standee.edictPile", x: 5328, y: 5376, w: 144, h: 94, col: 55, row: 55, flip: true, probes: [{ col: 55, row: 55, weight: 0.8 }] },
  { name: "edict-pile", key: "img.map.ch01.kunning.standee.edictPile", x: 5712, y: 4704, w: 144, h: 94, col: 59, row: 48, flip: true, probes: [{ col: 59, row: 48, weight: 0.8 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 2352, y: 2688, w: 160, h: 146, col: 24, row: 27, flip: false, probes: [{ col: 24, row: 27, weight: 0.822 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 3888, y: 2688, w: 160, h: 146, col: 40, row: 27, flip: true, probes: [{ col: 40, row: 27, weight: 0.823 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 2352, y: 3552, w: 160, h: 146, col: 24, row: 36, flip: false, probes: [{ col: 24, row: 36, weight: 0.822 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 3888, y: 3552, w: 160, h: 146, col: 40, row: 36, flip: true, probes: [{ col: 40, row: 36, weight: 0.823 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 2352, y: 4320, w: 160, h: 146, col: 24, row: 44, flip: false, probes: [{ col: 24, row: 44, weight: 0.822 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 3888, y: 4320, w: 160, h: 146, col: 40, row: 44, flip: true, probes: [{ col: 40, row: 44, weight: 0.823 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 2736, y: 5760, w: 160, h: 146, col: 28, row: 59, flip: false, probes: [{ col: 28, row: 59, weight: 0.822 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 3504, y: 5760, w: 160, h: 146, col: 36, row: 59, flip: true, probes: [{ col: 36, row: 59, weight: 0.823 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 2832, y: 8256, w: 160, h: 146, col: 29, row: 85, flip: false, probes: [{ col: 29, row: 85, weight: 0.822 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 3408, y: 8256, w: 160, h: 146, col: 35, row: 85, flip: true, probes: [{ col: 35, row: 85, weight: 0.823 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 1632, y: 7296, w: 192, h: 96, col: 16, row: 75, flip: false, probes: [{ col: 17, row: 75, weight: 0.885 }, { col: 16, row: 75, weight: 0.895 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 4704, y: 7392, w: 192, h: 96, col: 49, row: 76, flip: true, probes: [{ col: 49, row: 76, weight: 0.894 }, { col: 48, row: 76, weight: 0.885 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 1728, y: 3552, w: 192, h: 96, col: 18, row: 36, flip: false, probes: [{ col: 18, row: 36, weight: 0.885 }, { col: 17, row: 36, weight: 0.895 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 4512, y: 3552, w: 192, h: 96, col: 46, row: 36, flip: true, probes: [{ col: 47, row: 36, weight: 0.894 }, { col: 46, row: 36, weight: 0.885 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 1728, y: 4416, w: 192, h: 96, col: 18, row: 45, flip: false, probes: [{ col: 18, row: 45, weight: 0.885 }, { col: 17, row: 45, weight: 0.895 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 4512, y: 4416, w: 192, h: 96, col: 46, row: 45, flip: true, probes: [{ col: 47, row: 45, weight: 0.894 }, { col: 46, row: 45, weight: 0.885 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 4992, y: 2400, w: 192, h: 96, col: 51, row: 24, flip: false, probes: [{ col: 52, row: 24, weight: 0.885 }, { col: 51, row: 24, weight: 0.895 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 5664, y: 2880, w: 192, h: 96, col: 59, row: 29, flip: true, probes: [{ col: 59, row: 29, weight: 0.894 }, { col: 58, row: 29, weight: 0.885 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 2640, y: 7968, w: 82, h: 140, col: 27, row: 82, flip: false, probes: [{ col: 27, row: 82, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 3600, y: 7968, w: 82, h: 140, col: 37, row: 82, flip: true, probes: [{ col: 37, row: 82, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 2832, y: 6816, w: 82, h: 140, col: 29, row: 70, flip: false, probes: [{ col: 29, row: 70, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 3408, y: 6816, w: 82, h: 140, col: 35, row: 70, flip: true, probes: [{ col: 35, row: 70, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 2832, y: 6240, w: 82, h: 140, col: 29, row: 64, flip: false, probes: [{ col: 29, row: 64, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 3408, y: 6240, w: 82, h: 140, col: 35, row: 64, flip: true, probes: [{ col: 35, row: 64, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 1008, y: 3456, w: 82, h: 140, col: 10, row: 35, flip: false, probes: [{ col: 10, row: 35, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 1008, y: 5088, w: 82, h: 140, col: 10, row: 52, flip: true, probes: [{ col: 10, row: 52, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 5040, y: 2208, w: 82, h: 140, col: 52, row: 22, flip: false, probes: [{ col: 52, row: 22, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 5808, y: 2208, w: 82, h: 140, col: 60, row: 22, flip: true, probes: [{ col: 60, row: 22, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 4464, y: 5472, w: 82, h: 140, col: 46, row: 56, flip: false, probes: [{ col: 46, row: 56, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 5808, y: 5568, w: 82, h: 140, col: 60, row: 57, flip: true, probes: [{ col: 60, row: 57, weight: 0.858 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 2544, y: 3264, w: 154, h: 132, col: 26, row: 33, flip: false, probes: [{ col: 26, row: 33, weight: 0.478 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 2448, y: 3264, w: 122, h: 108, col: 25, row: 33, flip: false, probes: [{ col: 25, row: 33, weight: 0.463 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 3696, y: 3264, w: 154, h: 132, col: 38, row: 33, flip: false, probes: [{ col: 38, row: 33, weight: 0.478 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 3792, y: 3264, w: 122, h: 108, col: 39, row: 33, flip: false, probes: [{ col: 39, row: 33, weight: 0.463 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 816, y: 3744, w: 154, h: 132, col: 8, row: 38, flip: false, probes: [{ col: 8, row: 38, weight: 0.478 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 816, y: 4608, w: 154, h: 132, col: 8, row: 47, flip: false, probes: [{ col: 8, row: 47, weight: 0.478 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 816, y: 5184, w: 154, h: 132, col: 8, row: 53, flip: false, probes: [{ col: 8, row: 53, weight: 0.478 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 816, y: 5280, w: 122, h: 108, col: 8, row: 54, flip: false, probes: [{ col: 8, row: 54, weight: 0.463 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1584, y: 5856, w: 122, h: 108, col: 16, row: 60, flip: false, probes: [{ col: 16, row: 60, weight: 0.463 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 4752, y: 6240, w: 154, h: 132, col: 49, row: 64, flip: false, probes: [{ col: 49, row: 64, weight: 0.478 }] },
  { name: "hosta", key: "img.map.ch01.cining.standee.hosta", x: 4752, y: 6336, w: 248, h: 174, col: 49, row: 65, flip: false, probes: [{ col: 49, row: 65, weight: 0.733 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 1680, y: 6912, w: 154, h: 132, col: 17, row: 71, flip: false, probes: [{ col: 17, row: 71, weight: 0.478 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1584, y: 6720, w: 122, h: 108, col: 16, row: 69, flip: false, probes: [{ col: 16, row: 69, weight: 0.463 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 816, y: 6816, w: 154, h: 132, col: 8, row: 70, flip: false, probes: [{ col: 8, row: 70, weight: 0.478 }] },
  { name: "hosta", key: "img.map.ch01.cining.standee.hosta", x: 912, y: 6816, w: 248, h: 174, col: 9, row: 70, flip: false, probes: [{ col: 9, row: 70, weight: 0.733 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 912, y: 7008, w: 122, h: 108, col: 9, row: 72, flip: false, probes: [{ col: 9, row: 72, weight: 0.463 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 1008, y: 7488, w: 154, h: 132, col: 10, row: 77, flip: false, probes: [{ col: 10, row: 77, weight: 0.478 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 912, y: 7680, w: 122, h: 108, col: 9, row: 79, flip: false, probes: [{ col: 9, row: 79, weight: 0.463 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 912, y: 7488, w: 122, h: 108, col: 9, row: 77, flip: false, probes: [{ col: 9, row: 77, weight: 0.463 }] },
  { name: "stone-bench", key: "img.map.ch01.kunning.standee.stoneBench", x: 2064, y: 7200, w: 160, h: 73, col: 21, row: 74, flip: false, probes: [{ col: 21, row: 74, weight: 0.365 }] },
  { name: "stone-bench", key: "img.map.ch01.kunning.standee.stoneBench", x: 4272, y: 7200, w: 160, h: 73, col: 44, row: 74, flip: true, probes: [{ col: 44, row: 74, weight: 0.365 }] },
  { name: "well", key: "img.map.ch01.kunning.standee.well", x: 5040, y: 7776, w: 128, h: 100, col: 52, row: 80, flip: false, probes: [{ col: 52, row: 80, weight: 0.908 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 2352, y: 3360, w: 124, h: 106, col: 24, row: 34, flip: false, probes: [{ col: 24, row: 34, weight: 0.434 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 2640, y: 3360, w: 154, h: 132, col: 27, row: 34, flip: false, probes: [{ col: 27, row: 34, weight: 0.478 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 2352, y: 3168, w: 122, h: 108, col: 24, row: 32, flip: false, probes: [{ col: 24, row: 32, weight: 0.463 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 3600, y: 3360, w: 124, h: 106, col: 37, row: 34, flip: false, probes: [{ col: 37, row: 34, weight: 0.434 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 3888, y: 3360, w: 122, h: 108, col: 40, row: 34, flip: true, probes: [{ col: 40, row: 34, weight: 0.465 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 3888, y: 3168, w: 154, h: 132, col: 40, row: 32, flip: true, probes: [{ col: 40, row: 32, weight: 0.479 }] },
  { name: "hosta", key: "img.map.ch01.cining.standee.hosta", x: 816, y: 3456, w: 248, h: 174, col: 8, row: 35, flip: false, probes: [{ col: 8, row: 35, weight: 0.733 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 720, y: 3552, w: 122, h: 108, col: 7, row: 36, flip: false, probes: [{ col: 7, row: 36, weight: 0.463 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 912, y: 3648, w: 124, h: 106, col: 9, row: 37, flip: true, probes: [{ col: 9, row: 37, weight: 0.421 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 720, y: 3840, w: 154, h: 132, col: 7, row: 39, flip: false, probes: [{ col: 7, row: 39, weight: 0.478 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 720, y: 4416, w: 124, h: 106, col: 7, row: 45, flip: false, probes: [{ col: 7, row: 45, weight: 0.434 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 912, y: 4512, w: 122, h: 108, col: 9, row: 46, flip: true, probes: [{ col: 9, row: 46, weight: 0.465 }] },
  { name: "hosta", key: "img.map.ch01.cining.standee.hosta", x: 912, y: 4704, w: 248, h: 174, col: 9, row: 48, flip: true, probes: [{ col: 9, row: 48, weight: 0.733 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 720, y: 5088, w: 124, h: 106, col: 7, row: 52, flip: false, probes: [{ col: 7, row: 52, weight: 0.434 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 912, y: 5184, w: 122, h: 108, col: 9, row: 53, flip: true, probes: [{ col: 9, row: 53, weight: 0.465 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1680, y: 5760, w: 124, h: 106, col: 17, row: 59, flip: true, probes: [{ col: 17, row: 59, weight: 0.421 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 1680, y: 5952, w: 154, h: 132, col: 17, row: 61, flip: true, probes: [{ col: 17, row: 61, weight: 0.479 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 4656, y: 6144, w: 124, h: 106, col: 48, row: 63, flip: false, probes: [{ col: 48, row: 63, weight: 0.434 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 4848, y: 6432, w: 122, h: 108, col: 50, row: 66, flip: true, probes: [{ col: 50, row: 66, weight: 0.465 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 1488, y: 6624, w: 124, h: 106, col: 15, row: 68, flip: false, probes: [{ col: 15, row: 68, weight: 0.434 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1776, y: 6624, w: 122, h: 108, col: 18, row: 68, flip: true, probes: [{ col: 18, row: 68, weight: 0.465 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 1488, y: 7008, w: 154, h: 132, col: 15, row: 72, flip: false, probes: [{ col: 15, row: 72, weight: 0.478 }] },
  { name: "hosta", key: "img.map.ch01.cining.standee.hosta", x: 1776, y: 7008, w: 248, h: 174, col: 18, row: 72, flip: true, probes: [{ col: 18, row: 72, weight: 0.733 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 720, y: 6912, w: 124, h: 106, col: 7, row: 71, flip: false, probes: [{ col: 7, row: 71, weight: 0.434 }] },
  { name: "peony-white", key: "img.map.ch01.cining.standee.peonyWhite", x: 1008, y: 7008, w: 122, h: 108, col: 10, row: 72, flip: true, probes: [{ col: 10, row: 72, weight: 0.465 }] },
  { name: "peony-pink", key: "img.map.ch01.cining.standee.peonyPink", x: 816, y: 7392, w: 124, h: 106, col: 8, row: 76, flip: false, probes: [{ col: 8, row: 76, weight: 0.434 }] },
  { name: "peony", key: "img.map.ch01.cining.standee.peonyMain", x: 1104, y: 7584, w: 154, h: 132, col: 11, row: 78, flip: true, probes: [{ col: 11, row: 78, weight: 0.479 }] },
  { name: "stone-bench", key: "img.map.ch01.kunning.standee.stoneBench", x: 1776, y: 7200, w: 160, h: 73, col: 18, row: 74, flip: false, probes: [{ col: 18, row: 74, weight: 0.365 }] },
  { name: "stone-bench", key: "img.map.ch01.kunning.standee.stoneBench", x: 4560, y: 7200, w: 160, h: 73, col: 47, row: 74, flip: true, probes: [{ col: 47, row: 74, weight: 0.365 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 2640, y: 7392, w: 82, h: 140, col: 27, row: 76, flip: false, probes: [{ col: 27, row: 76, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 3600, y: 7392, w: 82, h: 140, col: 37, row: 76, flip: true, probes: [{ col: 37, row: 76, weight: 0.858 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 816, y: 7296, w: 160, h: 146, col: 8, row: 75, flip: false, probes: [{ col: 8, row: 75, weight: 0.822 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 5424, y: 7296, w: 160, h: 146, col: 56, row: 75, flip: true, probes: [{ col: 56, row: 75, weight: 0.823 }] },
  { name: "stone-bench", key: "img.map.ch01.kunning.standee.stoneBench", x: 4848, y: 4800, w: 160, h: 73, col: 50, row: 49, flip: false, probes: [{ col: 50, row: 49, weight: 0.365 }] },
  { name: "stone-bench", key: "img.map.ch01.kunning.standee.stoneBench", x: 5424, y: 4800, w: 160, h: 73, col: 56, row: 49, flip: true, probes: [{ col: 56, row: 49, weight: 0.365 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 4464, y: 5088, w: 160, h: 146, col: 46, row: 52, flip: false, probes: [{ col: 46, row: 52, weight: 0.822 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 5808, y: 5376, w: 160, h: 146, col: 60, row: 55, flip: true, probes: [{ col: 60, row: 55, weight: 0.823 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 1776, y: 3648, w: 160, h: 146, col: 18, row: 37, flip: false, probes: [{ col: 18, row: 37, weight: 0.822 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 1776, y: 4320, w: 160, h: 146, col: 18, row: 44, flip: true, probes: [{ col: 18, row: 44, weight: 0.823 }] },
  { name: "stone-bench", key: "img.map.ch01.kunning.standee.stoneBench", x: 4656, y: 5856, w: 160, h: 73, col: 48, row: 60, flip: false, probes: [{ col: 48, row: 60, weight: 0.365 }] },
  { name: "stone-bench", key: "img.map.ch01.kunning.standee.stoneBench", x: 5424, y: 7008, w: 160, h: 73, col: 56, row: 72, flip: true, probes: [{ col: 56, row: 72, weight: 0.365 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 4464, y: 6528, w: 160, h: 146, col: 46, row: 67, flip: false, probes: [{ col: 46, row: 67, weight: 0.822 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 5616, y: 6912, w: 160, h: 146, col: 58, row: 71, flip: true, probes: [{ col: 58, row: 71, weight: 0.823 }] },
  { name: "stone-bench", key: "img.map.ch01.kunning.standee.stoneBench", x: 1008, y: 6144, w: 160, h: 73, col: 10, row: 63, flip: false, probes: [{ col: 10, row: 63, weight: 0.365 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 720, y: 6432, w: 160, h: 146, col: 7, row: 66, flip: false, probes: [{ col: 7, row: 66, weight: 0.822 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 1680, y: 5568, w: 160, h: 146, col: 17, row: 57, flip: true, probes: [{ col: 17, row: 57, weight: 0.823 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 4944, y: 1920, w: 160, h: 146, col: 51, row: 19, flip: false, probes: [{ col: 51, row: 19, weight: 0.822 }] },
  { name: "flowerpot", key: "img.map.ch01.kunning.standee.flowerpot", x: 5808, y: 1920, w: 160, h: 146, col: 60, row: 19, flip: true, probes: [{ col: 60, row: 19, weight: 0.823 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 4944, y: 3360, w: 82, h: 140, col: 51, row: 34, flip: false, probes: [{ col: 51, row: 34, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 5808, y: 3360, w: 82, h: 140, col: 60, row: 34, flip: true, probes: [{ col: 60, row: 34, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 2352, y: 2400, w: 82, h: 140, col: 24, row: 24, flip: false, probes: [{ col: 24, row: 24, weight: 0.858 }] },
  { name: "lantern", key: "img.map.ch01.cining.standee.lantern", x: 3888, y: 2400, w: 82, h: 140, col: 40, row: 24, flip: true, probes: [{ col: 40, row: 24, weight: 0.858 }] },
  { name: "flower-cluster-pink", key: "img.map.ch01.cining.standee.flowerClusterPink", x: 2640, y: 3168, w: 128, h: 100, col: 27, row: 32, flip: false, probes: [{ col: 27, row: 32, weight: 0.603 }] },
  { name: "flower-cluster-iris", key: "img.map.ch01.cining.standee.flowerClusterIris", x: 3600, y: 3168, w: 116, h: 92, col: 37, row: 32, flip: false, probes: [{ col: 37, row: 32, weight: 0.626 }] },
  { name: "flower-cluster-pink", key: "img.map.ch01.cining.standee.flowerClusterPink", x: 912, y: 3840, w: 128, h: 100, col: 9, row: 39, flip: false, probes: [{ col: 9, row: 39, weight: 0.603 }] },
  { name: "flower-cluster-iris", key: "img.map.ch01.cining.standee.flowerClusterIris", x: 816, y: 4416, w: 116, h: 92, col: 8, row: 45, flip: false, probes: [{ col: 8, row: 45, weight: 0.626 }] },
  { name: "flower-cluster-pink", key: "img.map.ch01.cining.standee.flowerClusterPink", x: 720, y: 5280, w: 128, h: 100, col: 7, row: 54, flip: false, probes: [{ col: 7, row: 54, weight: 0.603 }] },
  { name: "flower-cluster-iris", key: "img.map.ch01.cining.standee.flowerClusterIris", x: 1584, y: 5760, w: 116, h: 92, col: 16, row: 59, flip: false, probes: [{ col: 16, row: 59, weight: 0.626 }] },
  { name: "flower-cluster-pink", key: "img.map.ch01.cining.standee.flowerClusterPink", x: 4848, y: 6144, w: 128, h: 100, col: 50, row: 63, flip: false, probes: [{ col: 50, row: 63, weight: 0.603 }] },
  { name: "flower-cluster-iris", key: "img.map.ch01.cining.standee.flowerClusterIris", x: 1584, y: 6816, w: 116, h: 92, col: 16, row: 70, flip: false, probes: [{ col: 16, row: 70, weight: 0.626 }] },
  { name: "flower-cluster-pink", key: "img.map.ch01.cining.standee.flowerClusterPink", x: 720, y: 6720, w: 128, h: 100, col: 7, row: 69, flip: false, probes: [{ col: 7, row: 69, weight: 0.603 }] },
  { name: "flower-cluster-iris", key: "img.map.ch01.cining.standee.flowerClusterIris", x: 816, y: 7680, w: 116, h: 92, col: 8, row: 79, flip: false, probes: [{ col: 8, row: 79, weight: 0.626 }] },
  { name: "stone-table", key: "img.map.ch01.cining.standee.stoneTable", x: 1680, y: 7680, w: 144, h: 108, col: 17, row: 79, flip: false, probes: [{ col: 17, row: 79, weight: 0.401 }] },
  { name: "stone-bench", key: "img.map.ch01.kunning.standee.stoneBench", x: 1488, y: 7680, w: 160, h: 73, col: 15, row: 79, flip: false, probes: [{ col: 15, row: 79, weight: 0.365 }] },
  { name: "stone-bench", key: "img.map.ch01.kunning.standee.stoneBench", x: 1872, y: 7680, w: 160, h: 73, col: 19, row: 79, flip: true, probes: [{ col: 19, row: 79, weight: 0.365 }] },
  { name: "stone-table", key: "img.map.ch01.cining.standee.stoneTable", x: 5136, y: 4800, w: 144, h: 108, col: 53, row: 49, flip: false, probes: [{ col: 53, row: 49, weight: 0.401 }] },
  { name: "stone-table", key: "img.map.ch01.cining.standee.stoneTable", x: 1296, y: 4128, w: 144, h: 108, col: 13, row: 42, flip: false, probes: [{ col: 13, row: 42, weight: 0.401 }] },
  { name: "bronze-vat", key: "img.map.ch01.cining.standee.bronzeVat", x: 2640, y: 2496, w: 156, h: 156, col: 27, row: 25, flip: false, probes: [{ col: 27, row: 25, weight: 0.83 }] },
  { name: "bronze-vat", key: "img.map.ch01.cining.standee.bronzeVat", x: 3600, y: 2496, w: 156, h: 156, col: 37, row: 25, flip: true, probes: [{ col: 37, row: 25, weight: 0.83 }] },
  { name: "stone-spire", key: "img.map.ch01.cining.standee.stoneSpire", x: 2352, y: 5760, w: 92, h: 136, col: 24, row: 59, flip: false, probes: [{ col: 24, row: 59, weight: 0.695 }] },
  { name: "stone-spire", key: "img.map.ch01.cining.standee.stoneSpire", x: 3888, y: 5760, w: 92, h: 136, col: 40, row: 59, flip: true, probes: [{ col: 40, row: 59, weight: 0.695 }] },
  { name: "stone-spire", key: "img.map.ch01.cining.standee.stoneSpire", x: 2448, y: 5856, w: 92, h: 136, col: 25, row: 60, flip: false, probes: [{ col: 25, row: 60, weight: 0.695 }] },
];

