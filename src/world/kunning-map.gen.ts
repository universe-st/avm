/**
 * 坤宁宫宫苑运行时元数据 —— 由 `tools/compose-kunning-map.py` 生成，**不要手改**。
 *
 * 源数据来自 `src/map/rooms/ch01-kunning.ts`：KUNNING_ROOM_ASCII + KUNNING_TERRAIN +
 * KUNNING_PROPS / KUNNING_POINTS.lions / KUNNING_ZONES / KUNNING_GATES。
 * 坐标：`col/row` 零基格；`x/y/w/h` 为世界设计像素（96/格，与 RoomDef.tileSize 一致；源 px ×2）。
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

/** 立物不透明覆盖格（col/row 零基格，weight=该格被不透明像素覆盖的比例），供白雾/遮挡收敛。 */
export interface KunningMapStandeeProbe {
  readonly col: number;
  readonly row: number;
  readonly weight: number;
}

/** 立物（9 种 56 件：8 种 AI 生成 webp + draft-box 复用旧地图宝箱）：根底锚点世界 px；默认源像素 ×2 整数显示。 */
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
  { index: 4, key: "img.map.ch01.kunning.terrain4", sx: 0, sy: 0, sw: 768, sh: 816, x: 0, y: 1728, w: 1536, h: 1632, col: 0, row: 18, cols: 16, rows: 17, bottomY: 3360 },
  { index: 5, key: "img.map.ch01.kunning.terrain5", sx: 0, sy: 0, sw: 624, sh: 144, x: 1536, y: 1728, w: 1248, h: 288, col: 16, row: 18, cols: 13, rows: 3, bottomY: 2016 },
  { index: 6, key: "img.map.ch01.kunning.terrain6", sx: 192, sy: 0, sw: 576, sh: 144, x: 3456, y: 1728, w: 1152, h: 288, col: 36, row: 18, cols: 12, rows: 3, bottomY: 2016 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 0, sy: 0, sw: 336, sh: 48, x: 4608, y: 1728, w: 672, h: 96, col: 48, row: 18, cols: 7, rows: 1, bottomY: 1824 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 480, sy: 0, sw: 288, sh: 48, x: 5568, y: 1728, w: 576, h: 96, col: 58, row: 18, cols: 6, rows: 1, bottomY: 1824 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 0, sy: 48, sw: 144, sh: 192, x: 4608, y: 1824, w: 288, h: 384, col: 48, row: 19, cols: 3, rows: 4, bottomY: 2208 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 720, sy: 48, sw: 48, sh: 384, x: 6048, y: 1824, w: 96, h: 768, col: 63, row: 19, cols: 1, rows: 8, bottomY: 2592 },
  { index: 5, key: "img.map.ch01.kunning.terrain5", sx: 0, sy: 144, sw: 672, sh: 96, x: 1536, y: 2016, w: 1344, h: 192, col: 16, row: 21, cols: 14, rows: 2, bottomY: 2208 },
  { index: 6, key: "img.map.ch01.kunning.terrain6", sx: 144, sy: 144, sw: 624, sh: 96, x: 3360, y: 2016, w: 1248, h: 192, col: 35, row: 21, cols: 13, rows: 2, bottomY: 2208 },
  { index: 5, key: "img.map.ch01.kunning.terrain5", sx: 0, sy: 240, sw: 288, sh: 48, x: 1536, y: 2208, w: 576, h: 96, col: 16, row: 23, cols: 6, rows: 1, bottomY: 2304 },
  { index: 6, key: "img.map.ch01.kunning.terrain6", sx: 528, sy: 240, sw: 240, sh: 48, x: 4128, y: 2208, w: 480, h: 96, col: 43, row: 23, cols: 5, rows: 1, bottomY: 2304 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 0, sy: 240, sw: 384, sh: 48, x: 4608, y: 2208, w: 768, h: 96, col: 48, row: 23, cols: 8, rows: 1, bottomY: 2304 },
  { index: 5, key: "img.map.ch01.kunning.terrain5", sx: 0, sy: 288, sw: 240, sh: 528, x: 1536, y: 2304, w: 480, h: 1056, col: 16, row: 24, cols: 5, rows: 11, bottomY: 3360 },
  { index: 6, key: "img.map.ch01.kunning.terrain6", sx: 576, sy: 288, sw: 192, sh: 576, x: 4224, y: 2304, w: 384, h: 1152, col: 44, row: 24, cols: 4, rows: 12, bottomY: 3456 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 0, sy: 288, sw: 144, sh: 480, x: 4608, y: 2304, w: 288, h: 960, col: 48, row: 24, cols: 3, rows: 10, bottomY: 3264 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 480, sy: 432, sw: 288, sh: 48, x: 5568, y: 2592, w: 576, h: 96, col: 58, row: 27, cols: 6, rows: 1, bottomY: 2688 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 720, sy: 480, sw: 48, sh: 384, x: 6048, y: 2688, w: 96, h: 768, col: 63, row: 28, cols: 1, rows: 8, bottomY: 3456 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 0, sy: 768, sw: 240, sh: 96, x: 4608, y: 3264, w: 480, h: 192, col: 48, row: 34, cols: 5, rows: 2, bottomY: 3456 },
  { index: 7, key: "img.map.ch01.kunning.terrain7", sx: 384, sy: 768, sw: 192, sh: 96, x: 5376, y: 3264, w: 384, h: 192, col: 56, row: 34, cols: 4, rows: 2, bottomY: 3456 },
  { index: 4, key: "img.map.ch01.kunning.terrain4", sx: 0, sy: 816, sw: 480, sh: 48, x: 0, y: 3360, w: 960, h: 96, col: 0, row: 35, cols: 10, rows: 1, bottomY: 3456 },
  { index: 5, key: "img.map.ch01.kunning.terrain5", sx: 144, sy: 816, sw: 96, sh: 48, x: 1824, y: 3360, w: 192, h: 96, col: 19, row: 35, cols: 2, rows: 1, bottomY: 3456 },
  { index: 8, key: "img.map.ch01.kunning.terrain8", sx: 0, sy: 0, sw: 480, sh: 864, x: 0, y: 3456, w: 960, h: 1728, col: 0, row: 36, cols: 10, rows: 18, bottomY: 5184 },
  { index: 9, key: "img.map.ch01.kunning.terrain9", sx: 144, sy: 0, sw: 96, sh: 144, x: 1824, y: 3456, w: 192, h: 288, col: 19, row: 36, cols: 2, rows: 3, bottomY: 3744 },
  { index: 10, key: "img.map.ch01.kunning.terrain10", sx: 576, sy: 0, sw: 192, sh: 48, x: 4224, y: 3456, w: 384, h: 96, col: 44, row: 36, cols: 4, rows: 1, bottomY: 3552 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 0, sy: 0, sw: 240, sh: 48, x: 4608, y: 3456, w: 480, h: 96, col: 48, row: 36, cols: 5, rows: 1, bottomY: 3552 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 384, sy: 0, sw: 192, sh: 48, x: 5376, y: 3456, w: 384, h: 96, col: 56, row: 36, cols: 4, rows: 1, bottomY: 3552 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 720, sy: 0, sw: 48, sh: 864, x: 6048, y: 3456, w: 96, h: 1728, col: 63, row: 36, cols: 1, rows: 18, bottomY: 5184 },
  { index: 10, key: "img.map.ch01.kunning.terrain10", sx: 576, sy: 48, sw: 96, sh: 96, x: 4224, y: 3552, w: 192, h: 192, col: 44, row: 37, cols: 2, rows: 2, bottomY: 3744 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 528, sy: 48, sw: 48, sh: 816, x: 5664, y: 3552, w: 96, h: 1632, col: 59, row: 37, cols: 1, rows: 17, bottomY: 5184 },
  { index: 9, key: "img.map.ch01.kunning.terrain9", sx: 144, sy: 288, sw: 96, sh: 576, x: 1824, y: 4032, w: 192, h: 1152, col: 19, row: 42, cols: 2, rows: 12, bottomY: 5184 },
  { index: 10, key: "img.map.ch01.kunning.terrain10", sx: 576, sy: 288, sw: 96, sh: 576, x: 4224, y: 4032, w: 192, h: 1152, col: 44, row: 42, cols: 2, rows: 12, bottomY: 5184 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 48, sy: 288, sw: 144, sh: 48, x: 4704, y: 4032, w: 288, h: 96, col: 49, row: 42, cols: 3, rows: 1, bottomY: 4128 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 288, sy: 288, sw: 192, sh: 48, x: 5184, y: 4032, w: 384, h: 96, col: 54, row: 42, cols: 4, rows: 1, bottomY: 4128 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 48, sy: 336, sw: 48, sh: 144, x: 4704, y: 4128, w: 96, h: 288, col: 49, row: 43, cols: 1, rows: 3, bottomY: 4416 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 432, sy: 336, sw: 48, sh: 336, x: 5472, y: 4128, w: 96, h: 672, col: 57, row: 43, cols: 1, rows: 7, bottomY: 4800 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 48, sy: 576, sw: 48, sh: 288, x: 4704, y: 4608, w: 96, h: 576, col: 49, row: 48, cols: 1, rows: 6, bottomY: 5184 },
  { index: 8, key: "img.map.ch01.kunning.terrain8", sx: 672, sy: 672, sw: 48, sh: 144, x: 1344, y: 4800, w: 96, h: 288, col: 14, row: 50, cols: 1, rows: 3, bottomY: 5088 },
  { index: 11, key: "img.map.ch01.kunning.terrain11", sx: 432, sy: 768, sw: 48, sh: 96, x: 5472, y: 4992, w: 96, h: 192, col: 57, row: 52, cols: 1, rows: 2, bottomY: 5184 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 0, sy: 0, sw: 480, sh: 96, x: 0, y: 5184, w: 960, h: 192, col: 0, row: 54, cols: 10, rows: 2, bottomY: 5376 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 144, sy: 0, sw: 96, sh: 96, x: 1824, y: 5184, w: 192, h: 192, col: 19, row: 54, cols: 2, rows: 2, bottomY: 5376 },
  { index: 14, key: "img.map.ch01.kunning.terrain14", sx: 576, sy: 0, sw: 96, sh: 240, x: 4224, y: 5184, w: 192, h: 480, col: 44, row: 54, cols: 2, rows: 5, bottomY: 5664 },
  { index: 15, key: "img.map.ch01.kunning.terrain15", sx: 48, sy: 0, sw: 144, sh: 48, x: 4704, y: 5184, w: 288, h: 96, col: 49, row: 54, cols: 3, rows: 1, bottomY: 5280 },
  { index: 15, key: "img.map.ch01.kunning.terrain15", sx: 288, sy: 0, sw: 192, sh: 48, x: 5184, y: 5184, w: 384, h: 96, col: 54, row: 54, cols: 4, rows: 1, bottomY: 5280 },
  { index: 15, key: "img.map.ch01.kunning.terrain15", sx: 528, sy: 0, sw: 48, sh: 240, x: 5664, y: 5184, w: 96, h: 480, col: 59, row: 54, cols: 1, rows: 5, bottomY: 5664 },
  { index: 15, key: "img.map.ch01.kunning.terrain15", sx: 720, sy: 0, sw: 48, sh: 432, x: 6048, y: 5184, w: 96, h: 864, col: 63, row: 54, cols: 1, rows: 9, bottomY: 6048 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 0, sy: 96, sw: 576, sh: 48, x: 0, y: 5376, w: 1152, h: 96, col: 0, row: 56, cols: 12, rows: 1, bottomY: 5472 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 0, sy: 96, sw: 240, sh: 48, x: 1536, y: 5376, w: 480, h: 96, col: 16, row: 56, cols: 5, rows: 1, bottomY: 5472 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 0, sy: 144, sw: 336, sh: 240, x: 0, y: 5472, w: 672, h: 480, col: 0, row: 57, cols: 7, rows: 5, bottomY: 5952 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 528, sy: 144, sw: 48, sh: 192, x: 1056, y: 5472, w: 96, h: 384, col: 11, row: 57, cols: 1, rows: 4, bottomY: 5856 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 720, sy: 144, sw: 48, sh: 192, x: 1440, y: 5472, w: 96, h: 384, col: 15, row: 57, cols: 1, rows: 4, bottomY: 5856 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 192, sy: 144, sw: 48, sh: 192, x: 1920, y: 5472, w: 96, h: 384, col: 20, row: 57, cols: 1, rows: 4, bottomY: 5856 },
  { index: 14, key: "img.map.ch01.kunning.terrain14", sx: 576, sy: 240, sw: 192, sh: 48, x: 4224, y: 5664, w: 384, h: 96, col: 44, row: 59, cols: 4, rows: 1, bottomY: 5760 },
  { index: 15, key: "img.map.ch01.kunning.terrain15", sx: 0, sy: 240, sw: 96, sh: 48, x: 4608, y: 5664, w: 192, h: 96, col: 48, row: 59, cols: 2, rows: 1, bottomY: 5760 },
  { index: 15, key: "img.map.ch01.kunning.terrain15", sx: 240, sy: 240, sw: 288, sh: 48, x: 5088, y: 5664, w: 576, h: 96, col: 53, row: 59, cols: 6, rows: 1, bottomY: 5760 },
  { index: 14, key: "img.map.ch01.kunning.terrain14", sx: 576, sy: 288, sw: 48, sh: 48, x: 4224, y: 5760, w: 96, h: 96, col: 44, row: 60, cols: 1, rows: 1, bottomY: 5856 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 192, sy: 336, sw: 528, sh: 48, x: 1920, y: 5856, w: 1056, h: 96, col: 20, row: 61, cols: 11, rows: 1, bottomY: 5952 },
  { index: 14, key: "img.map.ch01.kunning.terrain14", sx: 96, sy: 336, sw: 528, sh: 48, x: 3264, y: 5856, w: 1056, h: 96, col: 34, row: 61, cols: 11, rows: 1, bottomY: 5952 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 0, sy: 384, sw: 528, sh: 48, x: 0, y: 5952, w: 1056, h: 96, col: 0, row: 62, cols: 11, rows: 1, bottomY: 6048 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 0, sy: 384, sw: 624, sh: 48, x: 1536, y: 5952, w: 1248, h: 96, col: 16, row: 62, cols: 13, rows: 1, bottomY: 6048 },
  { index: 14, key: "img.map.ch01.kunning.terrain14", sx: 192, sy: 384, sw: 432, sh: 480, x: 3456, y: 5952, w: 864, h: 960, col: 36, row: 62, cols: 9, rows: 10, bottomY: 6912 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 0, sy: 432, sw: 336, sh: 240, x: 0, y: 6048, w: 672, h: 480, col: 0, row: 63, cols: 7, rows: 5, bottomY: 6528 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 192, sy: 432, sw: 432, sh: 240, x: 1920, y: 6048, w: 864, h: 480, col: 20, row: 63, cols: 9, rows: 5, bottomY: 6528 },
  { index: 15, key: "img.map.ch01.kunning.terrain15", sx: 480, sy: 432, sw: 288, sh: 432, x: 5568, y: 6048, w: 576, h: 864, col: 58, row: 63, cols: 6, rows: 9, bottomY: 6912 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 480, sy: 528, sw: 48, sh: 144, x: 960, y: 6240, w: 96, h: 288, col: 10, row: 65, cols: 1, rows: 3, bottomY: 6528 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 0, sy: 528, sw: 48, sh: 144, x: 1536, y: 6240, w: 96, h: 288, col: 16, row: 65, cols: 1, rows: 3, bottomY: 6528 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 0, sy: 672, sw: 528, sh: 48, x: 0, y: 6528, w: 1056, h: 96, col: 0, row: 68, cols: 11, rows: 1, bottomY: 6624 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 0, sy: 672, sw: 624, sh: 48, x: 1536, y: 6528, w: 1248, h: 96, col: 16, row: 68, cols: 13, rows: 1, bottomY: 6624 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 0, sy: 720, sw: 336, sh: 144, x: 0, y: 6624, w: 672, h: 288, col: 0, row: 69, cols: 7, rows: 3, bottomY: 6912 },
  { index: 12, key: "img.map.ch01.kunning.terrain12", sx: 480, sy: 720, sw: 48, sh: 144, x: 960, y: 6624, w: 96, h: 288, col: 10, row: 69, cols: 1, rows: 3, bottomY: 6912 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 0, sy: 720, sw: 48, sh: 144, x: 1536, y: 6624, w: 96, h: 288, col: 16, row: 69, cols: 1, rows: 3, bottomY: 6912 },
  { index: 13, key: "img.map.ch01.kunning.terrain13", sx: 192, sy: 720, sw: 432, sh: 144, x: 1920, y: 6624, w: 864, h: 288, col: 20, row: 69, cols: 9, rows: 3, bottomY: 6912 },
  { index: 16, key: "img.map.ch01.kunning.terrain16", sx: 0, sy: 0, sw: 336, sh: 48, x: 0, y: 6912, w: 672, h: 96, col: 0, row: 72, cols: 7, rows: 1, bottomY: 7008 },
  { index: 17, key: "img.map.ch01.kunning.terrain17", sx: 192, sy: 0, sw: 432, sh: 48, x: 1920, y: 6912, w: 864, h: 96, col: 20, row: 72, cols: 9, rows: 1, bottomY: 7008 },
  { index: 18, key: "img.map.ch01.kunning.terrain18", sx: 192, sy: 0, sw: 432, sh: 96, x: 3456, y: 6912, w: 864, h: 192, col: 36, row: 72, cols: 9, rows: 2, bottomY: 7104 },
  { index: 19, key: "img.map.ch01.kunning.terrain19", sx: 480, sy: 0, sw: 288, sh: 96, x: 5568, y: 6912, w: 576, h: 192, col: 58, row: 72, cols: 6, rows: 2, bottomY: 7104 },
  { index: 16, key: "img.map.ch01.kunning.terrain16", sx: 0, sy: 48, sw: 480, sh: 96, x: 0, y: 7008, w: 960, h: 192, col: 0, row: 73, cols: 10, rows: 2, bottomY: 7200 },
  { index: 16, key: "img.map.ch01.kunning.terrain16", sx: 720, sy: 48, sw: 48, sh: 96, x: 1440, y: 7008, w: 96, h: 192, col: 15, row: 73, cols: 1, rows: 2, bottomY: 7200 },
  { index: 17, key: "img.map.ch01.kunning.terrain17", sx: 0, sy: 48, sw: 624, sh: 96, x: 1536, y: 7008, w: 1248, h: 192, col: 16, row: 73, cols: 13, rows: 2, bottomY: 7200 },
  { index: 18, key: "img.map.ch01.kunning.terrain18", sx: 192, sy: 96, sw: 576, sh: 48, x: 3456, y: 7104, w: 1152, h: 96, col: 36, row: 74, cols: 12, rows: 1, bottomY: 7200 },
  { index: 19, key: "img.map.ch01.kunning.terrain19", sx: 240, sy: 96, sw: 528, sh: 48, x: 5088, y: 7104, w: 1056, h: 96, col: 53, row: 74, cols: 11, rows: 1, bottomY: 7200 },
  { index: 16, key: "img.map.ch01.kunning.terrain16", sx: 0, sy: 144, sw: 336, sh: 384, x: 0, y: 7200, w: 672, h: 768, col: 0, row: 75, cols: 7, rows: 8, bottomY: 7968 },
  { index: 19, key: "img.map.ch01.kunning.terrain19", sx: 480, sy: 144, sw: 288, sh: 384, x: 5568, y: 7200, w: 576, h: 768, col: 58, row: 75, cols: 6, rows: 8, bottomY: 7968 },
  { index: 16, key: "img.map.ch01.kunning.terrain16", sx: 0, sy: 528, sw: 768, sh: 240, x: 0, y: 7968, w: 1536, h: 480, col: 0, row: 83, cols: 16, rows: 5, bottomY: 8448 },
  { index: 17, key: "img.map.ch01.kunning.terrain17", sx: 0, sy: 528, sw: 624, sh: 192, x: 1536, y: 7968, w: 1248, h: 384, col: 16, row: 83, cols: 13, rows: 4, bottomY: 8352 },
  { index: 18, key: "img.map.ch01.kunning.terrain18", sx: 192, sy: 528, sw: 576, sh: 192, x: 3456, y: 7968, w: 1152, h: 384, col: 36, row: 83, cols: 12, rows: 4, bottomY: 8352 },
  { index: 19, key: "img.map.ch01.kunning.terrain19", sx: 0, sy: 528, sw: 768, sh: 240, x: 4608, y: 7968, w: 1536, h: 480, col: 48, row: 83, cols: 16, rows: 5, bottomY: 8448 },
  { index: 17, key: "img.map.ch01.kunning.terrain17", sx: 0, sy: 720, sw: 720, sh: 48, x: 1536, y: 8352, w: 1440, h: 96, col: 16, row: 87, cols: 15, rows: 1, bottomY: 8448 },
  { index: 18, key: "img.map.ch01.kunning.terrain18", sx: 96, sy: 720, sw: 672, sh: 48, x: 3264, y: 8352, w: 1344, h: 96, col: 34, row: 87, cols: 14, rows: 1, bottomY: 8448 },
];

export const KUNNING_MAP_TILE = 96;
export const KUNNING_MAP_COLS = 64;
export const KUNNING_MAP_ROWS = 88;

/** 水面连通块的外接格矩形 [c0,r0,c1,r1)（运行时画水纹动效用；池外无水体）。 */
export const KUNNING_MAP_WATER_RECTS: readonly (readonly [number, number, number, number])[] = [
  [26, 38, 28, 41],
  [26, 43, 28, 46],
  [26, 48, 28, 51],
  [31, 38, 32, 41],
  [31, 43, 32, 46],
  [31, 48, 32, 51],
  [33, 38, 34, 41],
  [33, 43, 34, 46],
  [33, 48, 34, 51],
  [37, 38, 39, 41],
  [37, 43, 39, 46],
  [37, 48, 39, 51],
];

/** 10 个分区（世界像素矩形 [x0,y0,x1,y1]；未探索剪影按它画双线轮廓）。 */
export const KUNNING_MAP_ZONES: readonly { readonly id: string; readonly title: string; readonly rect: readonly [number, number, number, number] }[] = [
  { id: "southEntrance", title: "南入口 · 承露夹道", rect: [2688, 8064, 3552, 8448] },
  { id: "southStreet", title: "外廓南横街", rect: [576, 7104, 5664, 8064] },
  { id: "hydrangeaCourt", title: "西南海棠影壁院", rect: [576, 5376, 2016, 7008] },
  { id: "westAlley", title: "西宫墙外巷 · 偷听角", rect: [960, 3264, 1920, 5472] },
  { id: "backlane", title: "东南值房后巷", rect: [4224, 5760, 5664, 7104] },
  { id: "edictCourt", title: "东宫墙外巷 · 御笔废谕偏院", rect: [4224, 3456, 6048, 5664] },
  { id: "yangxinAlley", title: "养心殿偏门 · 长夹道", rect: [4800, 1728, 6144, 3360] },
  { id: "forecourt", title: "坤宁宫前庭 · 外院 / 东西回廊", rect: [1920, 2112, 4320, 5952] },
  { id: "poolCore", title: "前庭核心 · 六狮泉池", rect: [2304, 3456, 3936, 5088] },
  { id: "innerGate", title: "正殿内门", rect: [2688, 1536, 3552, 2208] },
];

/** 立物清单（按根底 y 由 garden 用 characterDepth 与角色同表排序；源像素 ×2 显示；探针只落在 # / o 格）。 */
export const KUNNING_MAP_STANDEES: readonly KunningMapStandee[] = [
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 2832, y: 8256, w: 88, h: 184, col: 29, row: 85, flip: false, probes: [{ col: 29, row: 85, weight: 0.485 }, { col: 29, row: 84, weight: 0.423 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 3408, y: 8256, w: 88, h: 184, col: 35, row: 85, flip: false, probes: [{ col: 35, row: 85, weight: 0.485 }, { col: 35, row: 84, weight: 0.423 }] },
  { name: "stele", key: "img.map.ch01.kunning.standee.stele", x: 1824, y: 7872, w: 192, h: 280, col: 19, row: 81, flip: false, probes: [{ col: 19, row: 81, weight: 0.596 }, { col: 18, row: 80, weight: 0.533 }, { col: 19, row: 80, weight: 0.521 }, { col: 18, row: 81, weight: 0.472 }, { col: 18, row: 79, weight: 0.445 }, { col: 19, row: 79, weight: 0.357 }] },
  { name: "stele", key: "img.map.ch01.kunning.standee.stele", x: 3264, y: 7776, w: 192, h: 280, col: 34, row: 80, flip: false, probes: [{ col: 34, row: 80, weight: 0.596 }, { col: 33, row: 79, weight: 0.533 }, { col: 34, row: 79, weight: 0.521 }, { col: 33, row: 80, weight: 0.472 }, { col: 33, row: 78, weight: 0.445 }, { col: 34, row: 78, weight: 0.357 }] },
  { name: "stele", key: "img.map.ch01.kunning.standee.stele", x: 4224, y: 7968, w: 192, h: 280, col: 44, row: 82, flip: false, probes: [{ col: 44, row: 82, weight: 0.596 }, { col: 43, row: 81, weight: 0.533 }, { col: 44, row: 81, weight: 0.521 }, { col: 43, row: 82, weight: 0.472 }, { col: 43, row: 80, weight: 0.445 }, { col: 44, row: 80, weight: 0.357 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 912, y: 7488, w: 288, h: 92, col: 9, row: 77, flip: false, probes: [{ col: 9, row: 77, weight: 0.612 }, { col: 8, row: 77, weight: 0.248 }, { col: 10, row: 77, weight: 0.227 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 1008, y: 7776, w: 288, h: 92, col: 10, row: 80, flip: false, probes: [{ col: 10, row: 80, weight: 0.612 }, { col: 9, row: 80, weight: 0.248 }, { col: 11, row: 80, weight: 0.227 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 1776, y: 7392, w: 288, h: 92, col: 18, row: 76, flip: false, probes: [{ col: 18, row: 76, weight: 0.612 }, { col: 17, row: 76, weight: 0.248 }, { col: 19, row: 76, weight: 0.227 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 3024, y: 7776, w: 288, h: 92, col: 31, row: 80, flip: false, probes: [{ col: 31, row: 80, weight: 0.612 }, { col: 30, row: 80, weight: 0.248 }, { col: 32, row: 80, weight: 0.227 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 4560, y: 7488, w: 288, h: 92, col: 47, row: 77, flip: false, probes: [{ col: 47, row: 77, weight: 0.612 }, { col: 46, row: 77, weight: 0.248 }, { col: 48, row: 77, weight: 0.227 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 816, y: 7392, w: 88, h: 184, col: 8, row: 76, flip: false, probes: [{ col: 8, row: 76, weight: 0.485 }, { col: 8, row: 75, weight: 0.423 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 2160, y: 7392, w: 88, h: 184, col: 22, row: 76, flip: false, probes: [{ col: 22, row: 76, weight: 0.485 }, { col: 22, row: 75, weight: 0.423 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 3504, y: 7392, w: 88, h: 184, col: 36, row: 76, flip: false, probes: [{ col: 36, row: 76, weight: 0.485 }, { col: 36, row: 75, weight: 0.423 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 5424, y: 7584, w: 88, h: 184, col: 56, row: 78, flip: false, probes: [{ col: 56, row: 78, weight: 0.485 }, { col: 56, row: 77, weight: 0.423 }] },
  { name: "tree-bloom", key: "img.map.ch01.kunning.standee.treeBloom", x: 1296, y: 6816, w: 288, h: 376, col: 13, row: 70, flip: false, probes: [{ col: 13, row: 68, weight: 0.993 }, { col: 13, row: 69, weight: 0.844 }, { col: 14, row: 68, weight: 0.646 }, { col: 12, row: 69, weight: 0.609 }, { col: 14, row: 69, weight: 0.563 }, { col: 12, row: 68, weight: 0.521 }, { col: 13, row: 70, weight: 0.312 }, { col: 13, row: 67, weight: 0.149 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 1200, y: 5568, w: 88, h: 184, col: 12, row: 57, flip: false, probes: [{ col: 12, row: 57, weight: 0.485 }, { col: 12, row: 56, weight: 0.423 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 1392, y: 5952, w: 88, h: 184, col: 14, row: 61, flip: false, probes: [{ col: 14, row: 61, weight: 0.485 }, { col: 14, row: 60, weight: 0.423 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 1392, y: 3744, w: 288, h: 92, col: 14, row: 38, flip: false, probes: [{ col: 14, row: 38, weight: 0.612 }, { col: 13, row: 38, weight: 0.248 }, { col: 15, row: 38, weight: 0.227 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 1104, y: 4896, w: 288, h: 92, col: 11, row: 50, flip: false, probes: [{ col: 11, row: 50, weight: 0.612 }, { col: 10, row: 50, weight: 0.248 }, { col: 12, row: 50, weight: 0.227 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 1488, y: 4416, w: 288, h: 92, col: 15, row: 45, flip: false, probes: [{ col: 15, row: 45, weight: 0.612 }, { col: 14, row: 45, weight: 0.248 }, { col: 16, row: 45, weight: 0.227 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 1008, y: 3648, w: 88, h: 184, col: 10, row: 37, flip: false, probes: [{ col: 10, row: 37, weight: 0.485 }, { col: 10, row: 36, weight: 0.423 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 1776, y: 4224, w: 88, h: 184, col: 18, row: 43, flip: false, probes: [{ col: 18, row: 43, weight: 0.485 }, { col: 18, row: 42, weight: 0.423 }] },
  { name: "draft-box", key: "img.ui.ch01.kitchen.chest.closed", x: 4608, y: 6336, w: 188, h: 184, col: 48, row: 65, flip: false, probes: [{ col: 47, row: 65, weight: 0.662 }, { col: 48, row: 65, weight: 0.417 }, { col: 47, row: 64, weight: 0.247 }, { col: 48, row: 64, weight: 0.074 }] },
  { name: "draft-box", key: "img.ui.ch01.kitchen.chest.closed", x: 5184, y: 6720, w: 188, h: 184, col: 54, row: 69, flip: false, probes: [{ col: 53, row: 69, weight: 0.662 }, { col: 54, row: 69, weight: 0.417 }, { col: 53, row: 68, weight: 0.247 }, { col: 54, row: 68, weight: 0.074 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 4752, y: 6624, w: 288, h: 92, col: 49, row: 68, flip: false, probes: [{ col: 49, row: 68, weight: 0.612 }, { col: 48, row: 68, weight: 0.248 }, { col: 50, row: 68, weight: 0.227 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 5424, y: 5952, w: 88, h: 184, col: 56, row: 61, flip: false, probes: [{ col: 56, row: 61, weight: 0.485 }, { col: 56, row: 60, weight: 0.423 }] },
  { name: "draft-box", key: "img.ui.ch01.kitchen.chest.closed", x: 4896, y: 4320, w: 188, h: 184, col: 51, row: 44, flip: false, probes: [{ col: 50, row: 44, weight: 0.662 }, { col: 51, row: 44, weight: 0.417 }, { col: 50, row: 43, weight: 0.247 }, { col: 51, row: 43, weight: 0.074 }] },
  { name: "draft-box", key: "img.ui.ch01.kitchen.chest.closed", x: 4512, y: 4032, w: 188, h: 184, col: 47, row: 41, flip: false, probes: [{ col: 46, row: 41, weight: 0.662 }, { col: 47, row: 41, weight: 0.417 }, { col: 46, row: 40, weight: 0.247 }, { col: 47, row: 40, weight: 0.074 }] },
  { name: "draft-box", key: "img.ui.ch01.kitchen.chest.closed", x: 4800, y: 5472, w: 188, h: 184, col: 50, row: 56, flip: false, probes: [{ col: 49, row: 56, weight: 0.662 }, { col: 50, row: 56, weight: 0.417 }, { col: 49, row: 55, weight: 0.247 }, { col: 50, row: 55, weight: 0.074 }] },
  { name: "edict-pile", key: "img.map.ch01.kunning.standee.edictPile", x: 5328, y: 4512, w: 288, h: 188, col: 55, row: 46, flip: false, probes: [{ col: 55, row: 46, weight: 0.852 }, { col: 55, row: 45, weight: 0.77 }, { col: 56, row: 46, weight: 0.418 }, { col: 54, row: 46, weight: 0.403 }, { col: 56, row: 45, weight: 0.318 }, { col: 54, row: 45, weight: 0.312 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 5136, y: 5472, w: 288, h: 92, col: 53, row: 56, flip: false, probes: [{ col: 53, row: 56, weight: 0.612 }, { col: 52, row: 56, weight: 0.248 }, { col: 54, row: 56, weight: 0.227 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 5232, y: 5088, w: 88, h: 184, col: 54, row: 52, flip: false, probes: [{ col: 54, row: 52, weight: 0.485 }, { col: 54, row: 51, weight: 0.423 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 4560, y: 5376, w: 88, h: 184, col: 47, row: 55, flip: false, probes: [{ col: 47, row: 55, weight: 0.485 }, { col: 47, row: 54, weight: 0.423 }] },
  { name: "rockery", key: "img.map.ch01.kunning.standee.rockery", x: 5904, y: 2208, w: 288, h: 280, col: 61, row: 22, flip: false, probes: [{ col: 61, row: 21, weight: 0.991 }, { col: 61, row: 22, weight: 0.903 }, { col: 61, row: 20, weight: 0.653 }, { col: 62, row: 22, weight: 0.496 }, { col: 60, row: 21, weight: 0.451 }, { col: 60, row: 22, weight: 0.377 }, { col: 62, row: 21, weight: 0.289 }] },
  { name: "rockery", key: "img.map.ch01.kunning.standee.rockery", x: 5136, y: 3072, w: 288, h: 280, col: 53, row: 31, flip: false, probes: [{ col: 53, row: 30, weight: 0.991 }, { col: 53, row: 31, weight: 0.903 }, { col: 53, row: 29, weight: 0.653 }, { col: 54, row: 31, weight: 0.496 }, { col: 52, row: 30, weight: 0.451 }, { col: 52, row: 31, weight: 0.377 }, { col: 54, row: 30, weight: 0.289 }] },
  { name: "hedge", key: "img.map.ch01.kunning.standee.hedge", x: 5712, y: 2496, w: 288, h: 92, col: 59, row: 25, flip: false, probes: [{ col: 59, row: 25, weight: 0.612 }, { col: 58, row: 25, weight: 0.248 }, { col: 60, row: 25, weight: 0.227 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 4944, y: 2016, w: 88, h: 184, col: 51, row: 20, flip: false, probes: [{ col: 51, row: 20, weight: 0.485 }, { col: 51, row: 19, weight: 0.423 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 6000, y: 3168, w: 88, h: 184, col: 62, row: 32, flip: false, probes: [{ col: 62, row: 32, weight: 0.485 }, { col: 62, row: 31, weight: 0.423 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 5424, y: 3072, w: 88, h: 184, col: 56, row: 31, flip: false, probes: [{ col: 56, row: 31, weight: 0.485 }, { col: 56, row: 30, weight: 0.423 }] },
  { name: "tree-bloom", key: "img.map.ch01.kunning.standee.treeBloom", x: 2160, y: 2592, w: 288, h: 376, col: 22, row: 26, flip: false, probes: [{ col: 22, row: 24, weight: 0.993 }, { col: 22, row: 25, weight: 0.844 }, { col: 23, row: 24, weight: 0.646 }, { col: 21, row: 25, weight: 0.609 }, { col: 23, row: 25, weight: 0.563 }, { col: 21, row: 24, weight: 0.521 }, { col: 22, row: 26, weight: 0.312 }, { col: 22, row: 23, weight: 0.149 }] },
  { name: "rockery", key: "img.map.ch01.kunning.standee.rockery", x: 4080, y: 2496, w: 288, h: 280, col: 42, row: 25, flip: false, probes: [{ col: 42, row: 24, weight: 0.991 }, { col: 42, row: 25, weight: 0.903 }, { col: 42, row: 23, weight: 0.653 }, { col: 43, row: 25, weight: 0.496 }, { col: 41, row: 24, weight: 0.451 }, { col: 41, row: 25, weight: 0.377 }, { col: 43, row: 24, weight: 0.289 }] },
  { name: "flowerbed", key: "img.map.ch01.kunning.standee.flowerbed", x: 2544, y: 2688, w: 288, h: 184, col: 26, row: 27, flip: false, probes: [{ col: 26, row: 27, weight: 0.808 }, { col: 26, row: 26, weight: 0.725 }, { col: 27, row: 27, weight: 0.551 }, { col: 25, row: 26, weight: 0.438 }, { col: 25, row: 27, weight: 0.388 }, { col: 27, row: 26, weight: 0.357 }] },
  { name: "flowerbed", key: "img.map.ch01.kunning.standee.flowerbed", x: 3696, y: 2688, w: 288, h: 184, col: 38, row: 27, flip: false, probes: [{ col: 38, row: 27, weight: 0.808 }, { col: 38, row: 26, weight: 0.725 }, { col: 39, row: 27, weight: 0.551 }, { col: 37, row: 26, weight: 0.438 }, { col: 37, row: 27, weight: 0.388 }, { col: 39, row: 26, weight: 0.357 }] },
  { name: "stele", key: "img.map.ch01.kunning.standee.stele", x: 2112, y: 2976, w: 192, h: 280, col: 22, row: 30, flip: false, probes: [{ col: 22, row: 30, weight: 0.596 }, { col: 21, row: 29, weight: 0.533 }, { col: 22, row: 29, weight: 0.521 }, { col: 21, row: 30, weight: 0.472 }, { col: 21, row: 28, weight: 0.445 }, { col: 22, row: 28, weight: 0.357 }] },
  { name: "stele", key: "img.map.ch01.kunning.standee.stele", x: 2112, y: 3456, w: 192, h: 280, col: 22, row: 35, flip: false, probes: [{ col: 22, row: 35, weight: 0.596 }, { col: 21, row: 34, weight: 0.533 }, { col: 22, row: 34, weight: 0.521 }, { col: 21, row: 35, weight: 0.472 }, { col: 21, row: 33, weight: 0.445 }, { col: 22, row: 33, weight: 0.357 }] },
  { name: "stele", key: "img.map.ch01.kunning.standee.stele", x: 4128, y: 2976, w: 192, h: 280, col: 43, row: 30, flip: false, probes: [{ col: 43, row: 30, weight: 0.596 }, { col: 42, row: 29, weight: 0.533 }, { col: 43, row: 29, weight: 0.521 }, { col: 42, row: 30, weight: 0.472 }, { col: 42, row: 28, weight: 0.445 }, { col: 43, row: 28, weight: 0.357 }] },
  { name: "stele", key: "img.map.ch01.kunning.standee.stele", x: 4128, y: 3456, w: 192, h: 280, col: 43, row: 35, flip: false, probes: [{ col: 43, row: 35, weight: 0.596 }, { col: 42, row: 34, weight: 0.533 }, { col: 43, row: 34, weight: 0.521 }, { col: 42, row: 35, weight: 0.472 }, { col: 42, row: 33, weight: 0.445 }, { col: 43, row: 33, weight: 0.357 }] },
  { name: "tree-bare", key: "img.map.ch01.kunning.standee.treeBare", x: 2640, y: 3456, w: 288, h: 376, col: 27, row: 35, flip: false, probes: [{ col: 27, row: 34, weight: 0.49 }, { col: 27, row: 33, weight: 0.478 }, { col: 27, row: 35, weight: 0.336 }, { col: 28, row: 33, weight: 0.259 }, { col: 26, row: 34, weight: 0.223 }, { col: 26, row: 33, weight: 0.214 }, { col: 28, row: 34, weight: 0.196 }] },
  { name: "flowerbed", key: "img.map.ch01.kunning.standee.flowerbed", x: 2544, y: 5472, w: 288, h: 184, col: 26, row: 56, flip: false, probes: [{ col: 26, row: 56, weight: 0.808 }, { col: 26, row: 55, weight: 0.725 }, { col: 27, row: 56, weight: 0.551 }, { col: 25, row: 55, weight: 0.438 }, { col: 25, row: 56, weight: 0.388 }, { col: 27, row: 55, weight: 0.357 }] },
  { name: "flowerbed", key: "img.map.ch01.kunning.standee.flowerbed", x: 3696, y: 5472, w: 288, h: 184, col: 38, row: 56, flip: false, probes: [{ col: 38, row: 56, weight: 0.808 }, { col: 38, row: 55, weight: 0.725 }, { col: 39, row: 56, weight: 0.551 }, { col: 37, row: 55, weight: 0.438 }, { col: 37, row: 56, weight: 0.388 }, { col: 39, row: 55, weight: 0.357 }] },
  { name: "rockery", key: "img.map.ch01.kunning.standee.rockery", x: 2160, y: 5760, w: 288, h: 280, col: 22, row: 59, flip: false, probes: [{ col: 22, row: 58, weight: 0.991 }, { col: 22, row: 59, weight: 0.903 }, { col: 22, row: 57, weight: 0.653 }, { col: 23, row: 59, weight: 0.496 }, { col: 21, row: 58, weight: 0.451 }, { col: 21, row: 59, weight: 0.377 }, { col: 23, row: 58, weight: 0.289 }] },
  { name: "rockery", key: "img.map.ch01.kunning.standee.rockery", x: 4080, y: 5760, w: 288, h: 280, col: 42, row: 59, flip: false, probes: [{ col: 42, row: 58, weight: 0.991 }, { col: 42, row: 59, weight: 0.903 }, { col: 42, row: 57, weight: 0.653 }, { col: 43, row: 59, weight: 0.496 }, { col: 41, row: 58, weight: 0.451 }, { col: 41, row: 59, weight: 0.377 }, { col: 43, row: 58, weight: 0.289 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 2832, y: 6528, w: 88, h: 184, col: 29, row: 67, flip: false, probes: [{ col: 29, row: 67, weight: 0.485 }, { col: 29, row: 66, weight: 0.423 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 3408, y: 6528, w: 88, h: 184, col: 35, row: 67, flip: false, probes: [{ col: 35, row: 67, weight: 0.485 }, { col: 35, row: 66, weight: 0.423 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 2832, y: 7008, w: 88, h: 184, col: 29, row: 72, flip: false, probes: [{ col: 29, row: 72, weight: 0.485 }, { col: 29, row: 71, weight: 0.423 }] },
  { name: "lantern", key: "img.map.ch01.kunning.standee.lantern", x: 3408, y: 7008, w: 88, h: 184, col: 35, row: 72, flip: false, probes: [{ col: 35, row: 72, weight: 0.485 }, { col: 35, row: 71, weight: 0.423 }] },
];

