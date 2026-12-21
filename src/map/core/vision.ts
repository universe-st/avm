import type { Facing, MapPoint, RoomDef, TileChar } from '../types';
import { tileAt, tileCenter, worldToTile } from './room';

/**
 * 视野/视线纯逻辑（不 import Phaser）。
 *
 * 本期白盒用 **tile 级视野**：以玩家/敌人脚底为原点，沿朝向 ±fov/2 扫格，
 * 命中 `#` 即遮挡。最终美术版可以在这套接口上加多边形射线，场景不需要改判定。
 */

export interface VisionConfig {
  /** 视锥总角度（度）。 */
  readonly fovDeg: number;
  /** 视距（设计 px）。 */
  readonly range: number;
  /** 脚下全向环境光半径（设计 px）；0 = 无。 */
  readonly ambientRange?: number;
}

export interface VisionResult {
  /** `col,row` 集合；含墙/tile 本身，方便迷雾把墙面也揭开。 */
  readonly tiles: ReadonlySet<string>;
  /** 按距离排序的可见格，供调试/绘制。 */
  readonly ordered: readonly { readonly col: number; readonly row: number; readonly distance: number }[];
}

export function tileKey(col: number, row: number): string {
  return `${col},${row}`;
}

export function normalizeAngle(radians: number): number {
  let angle = Number.isFinite(radians) ? radians : 0;
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export function angleOf(dx: number, dy: number): number {
  return Math.atan2(dy, dx);
}

/** 8 向 → 弧度；世界 y 向下，所以「下」= +π/2。 */
export function facingToRadians(facing: Facing): number {
  switch (facing) {
    case 'right':
      return 0;
    case 'downRight':
      return Math.PI / 4;
    case 'down':
      return Math.PI / 2;
    case 'downLeft':
      return (Math.PI * 3) / 4;
    case 'left':
      return Math.PI;
    case 'upLeft':
      return (-Math.PI * 3) / 4;
    case 'up':
      return -Math.PI / 2;
    case 'upRight':
      return -Math.PI / 4;
  }
}

export function isAngleInCone(angle: number, facingRad: number, fovDeg: number): boolean {
  const half = (Math.max(0, Math.min(360, fovDeg)) * Math.PI) / 360;
  return Math.abs(normalizeAngle(angle - facingRad)) <= half + 1e-9;
}

export function blocksSight(room: RoomDef, char: TileChar): boolean {
  const blockers = room.sightBlockers ?? ['#'];
  return blockers.includes(char);
}

/**
 * 每张 `RoomDef` 的挡视线格栅（按对象引用缓存）。
 *
 * 房间对象在几何变化时整张换引用（见 `ciningRoom()` / `refreshRoom()`），所以
 * 以对象为键不会读到旧几何。建表只做一次，之后 `hasLineOfSight` / `castRayHit`
 * / `isSightBlockedTile` 查一格不再分配 `tileAt()` 的 `{col,row,char}` 对象。
 * 建表口径与 `tileAt() !== null && blocksSight(char)` 完全一致。
 */
const sightGrids = new WeakMap<RoomDef, Uint8Array>();

function sightGrid(room: RoomDef): Uint8Array {
  const cached = sightGrids.get(room);
  if (cached) return cached;
  const cols = room.size[0];
  const rows = room.size[1];
  const grid = new Uint8Array(cols * rows);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const cell = tileAt(room, col, row);
      if (cell !== null && blocksSight(room, cell.char)) grid[row * cols + col] = 1;
    }
  }
  sightGrids.set(room, grid);
  return grid;
}

/**
 * 两点之间是否无遮挡。
 *
 * 起点/终点所在的 tile 不算遮挡（墙面要能被看见；敌人站在墙后时，
 * 墙是中间格，仍会阻断）。4px 采样对 64px tile 足够，不会漏墙。
 *
 * 循环里逐样本的 tile 用局部整数求（与 `worldToTile()` 同式），并且连续落在同一格的
 * 样本只查一次 `tileAt()`（同一格纯查询、无副作用，第一次没挡住则后面必然也没挡住）。
 * 采样位置、越界与起点/终点格的判定口径都不变。
 */
export function hasLineOfSight(
  room: RoomDef,
  from: MapPoint,
  to: MapPoint,
  sampleStep = 4,
): boolean {
  const start = worldToTile(room, from);
  const end = worldToTile(room, to);
  if (!start || !end) return false;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance) || distance <= 0.0001) return true;
  const step = Math.max(2, sampleStep);
  const count = Math.ceil(distance / step);
  const tileSize = room.tileSize;
  const originX = room.origin.x;
  const originY = room.origin.y;
  const cols = room.size[0];
  const rows = room.size[1];
  const grid = sightGrid(room);
  let lastCol = -1;
  let lastRow = -1;
  for (let index = 1; index < count; index += 1) {
    const t = index / count;
    const col = Math.floor((from.x + dx * t - originX) / tileSize);
    const row = Math.floor((from.y + dy * t - originY) / tileSize);
    if (col < 0 || row < 0 || col >= cols || row >= rows) return false;
    if (col === start.col && row === start.row) continue;
    if (col === end.col && row === end.row) continue;
    if (col === lastCol && row === lastRow) continue;
    lastCol = col;
    lastRow = row;
    if (grid[row * cols + col] === 1) return false;
  }
  return true;
}

/** 以脚底为圆心、朝向 fov 的可见格。tile 中心在视距内才算。 */
export function visibleTiles(
  room: RoomDef,
  origin: MapPoint,
  facingRad: number,
  config: VisionConfig,
): VisionResult {
  const range = Math.max(0, config.range);
  const ambient = Math.max(0, config.ambientRange ?? 0);
  const outer = Math.max(range, ambient);
  const tileSize = room.tileSize;
  // 扫描范围按房间局部坐标求（世界坐标先减 room.origin），再交给 tileCenter 还原。
  // 寝室 origin.y=96，漏减会把整段行号扫偏。
  const originX = room.origin.x;
  const originY = room.origin.y;
  const minCol = Math.max(0, Math.floor((origin.x - outer - originX) / tileSize));
  const maxCol = Math.min(room.size[0] - 1, Math.floor((origin.x + outer - originX) / tileSize));
  const minRow = Math.max(0, Math.floor((origin.y - outer - originY) / tileSize));
  const maxRow = Math.min(room.size[1] - 1, Math.floor((origin.y + outer - originY) / tileSize));

  const tiles = new Set<string>();
  const ordered: { col: number; row: number; distance: number }[] = [];

  for (let row = minRow; row <= maxRow; row += 1) {
    for (let col = minCol; col <= maxCol; col += 1) {
      const center = tileCenter(room, col, row);
      const dx = center.x - origin.x;
      const dy = center.y - origin.y;
      const distance = Math.hypot(dx, dy);
      if (distance > outer + tileSize * 0.5) continue;
      const inAmbient = ambient > 0 && distance <= ambient;
      if (!inAmbient) {
        if (distance > range) continue;
        if (!isAngleInCone(angleOf(dx, dy), facingRad, config.fovDeg)) continue;
      }
      if (!hasLineOfSight(room, origin, center)) continue;
      tiles.add(tileKey(col, row));
      ordered.push({ col, row, distance });
    }
  }

  // 玩家自己脚下的格永远算可见。
  const own = worldToTile(room, origin);
  if (own) {
    tiles.add(tileKey(own.col, own.row));
    if (!ordered.some((item) => item.col === own.col && item.row === own.row)) {
      ordered.push({ col: own.col, row: own.row, distance: 0 });
    }
  }

  ordered.sort((a, b) => a.distance - b.distance);
  return { tiles, ordered };
}

/* ------------------------------------------------------------------ *
 * 扇形视野的多边形版（渲染用；判定仍走上面的 tile 版）
 * ------------------------------------------------------------------ */

/** 一格（列/行）。 */
export interface TileRef {
  readonly col: number;
  readonly row: number;
}

/** 一条射线的结果：终点 + 命中的第一层挡视线格（没命中就是 null）。 */
export interface RayHit {
  readonly point: MapPoint;
  /** 射线停在这一格的外沿上（= 本帧被照到的**第一层**墙格）；一路通畅时 null。 */
  readonly wall: TileRef | null;
  /**
   * 射线**进入**那面墙的位置（墙的内缘 = 迎光面）。一路通畅时等于 `point`。
   *
   * 渲染要用两个不同的口径（2026-12-09 邮件 uid=253）：
   * - `point`（外沿）是多边形的**判定**口径，`tilesInPolygon()` 与既有的墙格护栏都按它；
   * - `entry`（内缘）是地面扇形的**填充**口径：扇形只能画到墙的迎光面就收笔，
   *   墙格本体的像素全部交给整格补亮去画。混用就会在墙格上留下「只有一半被扇形扫到」
   *   的三角亮块 —— 就是用户说的「一格一格的黑色锯齿」。
   */
  readonly entry: MapPoint;
}

/**
 * 一条射线打到第一面遮光墙的交点。
 *
 * 用 DDA 逐格步进（不是小步采样）：每一步都正好跨过一条格线，
 * 所以不会像 4px 采样那样在墙角漏一点、也不会在斜向多穿一格。
 * 射程内的格子全空时，返回射程圆弧上的端点。
 *
 * **命中挡视线格时返回的是这面墙的「出口格线」（墙格外沿），不是迎光面。**
 * 2026-12-08 邮件 uid=249（用户：「目光投向墙的时候……墙至少得显示出来」）：
 * 以前停在墙的**内缘**，`castVisionPolygon()` 的多边形就在墙内缘闭口，
 * 而 `paintVision()` 只把多边形覆盖的像素从暗幕里擦掉 —— 墙格本体的像素
 * 大部分在多边形外，于是墙面一直埋在暗幕里，走近才看得见。
 * 现在多推一格到墙的**外沿**，多边形正好盖住整块墙格（墙砖可见），
 * 墙后再怎么画都在多边形外（仍然全黑）。厚度 >1 的墙只推这一层：
 * 出口格线同时也是下一格（第二层墙）的入口，不会打到更远。
 *
 * 只推一层还有副作用（2026-12-08 邮件 uid=250「墙砖四角也全亮」）：
 * 斜射时射线可能从墙格的**侧面**出射，停点落在墙格外沿的中间，
 * 相邻射线之间拉弦就把这格的远角切掉 → 视觉上是一排锯齿。
 * 所以撞墙时同时把「停在哪一格」一起返回（`RayHit.wall`），
 * 由 `castVisionPolygon()` 汇总成 `wallTiles`，场景据此把整格补齐。
 */
export function castRayHit(
  room: RoomDef,
  origin: MapPoint,
  angleRad: number,
  range: number,
): RayHit {
  const tile = room.tileSize;
  const dx = Math.cos(angleRad);
  const dy = Math.sin(angleRad);
  const maxRange = Math.max(0, range);

  // 射线与所有其他地图函数共用一套坐标系：格坐标 = (世界 - room.origin) / tile。
  const originX = room.origin.x;
  const originY = room.origin.y;
  let col = Math.floor((origin.x - originX) / tile);
  let row = Math.floor((origin.y - originY) / tile);
  const stepCol = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stepRow = dy > 0 ? 1 : dy < 0 ? -1 : 0;

  // 到下一条竖直/水平格线的距离（都取绝对值，方向由 step 决定）
  const nextColEdge = stepCol === 0
    ? 0
    : Math.abs(originX + (col + (stepCol > 0 ? 1 : 0)) * tile - origin.x);
  const nextRowEdge = stepRow === 0
    ? 0
    : Math.abs(originY + (row + (stepRow > 0 ? 1 : 0)) * tile - origin.y);
  // t 的单位是「格」：t * tile = 实际走过的像素
  let tCol = stepCol === 0 ? Number.POSITIVE_INFINITY : nextColEdge / (Math.abs(dx) * tile);
  let tRow = stepRow === 0 ? Number.POSITIVE_INFINITY : nextRowEdge / (Math.abs(dy) * tile);
  const tColStep = stepCol === 0 ? Number.POSITIVE_INFINITY : Math.abs(1 / dx);
  const tRowStep = stepRow === 0 ? Number.POSITIVE_INFINITY : Math.abs(1 / dy);

  const cols = room.size[0];
  const rows = room.size[1];
  const grid = sightGrid(room);
  const blocked = (c: number, r: number): boolean => {
    if (c < 0 || r < 0 || c >= cols || r >= rows) return true;
    return grid[r * cols + c] === 1;
  };

  const rangeEnd = (): MapPoint => ({ x: origin.x + dx * maxRange, y: origin.y + dy * maxRange });
  // 起点本身在墙里（极少见）：直接返回原点，别把整片照亮。
  if (blocked(col, row)) {
    const here = { x: origin.x, y: origin.y };
    return { point: here, wall: null, entry: here };
  }

  const maxSteps = Math.ceil((maxRange / tile) * 2) + 2;
  // 参数 t 以「整格」为单位：t * tile = 实际走了多少像素
  for (let i = 0; i < maxSteps; i += 1) {
    const t = Math.min(tCol, tRow);
    if (!Number.isFinite(t) || t * tile > maxRange) {
      const end = rangeEnd();
      return { point: end, wall: null, entry: end };
    }
    if (tCol < tRow) {
      col += stepCol;
      tCol += tColStep;
    } else {
      row += stepRow;
      tRow += tRowStep;
    }
    if (!blocked(col, row)) continue;
    // 进墙了：tCol / tRow 在上一段步进后已经是「当前格到自己两条格线的距离」，
    // 取小者就是这面墙的出口格线（墙格外沿）。只推这一层，第二层墙在出口之外。
    const entryDistance = t * tile;
    const exitT = Math.min(tCol, tRow);
    const exitDistance = exitT * tile;
    if (!Number.isFinite(exitDistance) || exitDistance > maxRange) {
      // 出口已经出了射程：停在射程端点（墙只露出半格，也不会越界）。
      // 这里**不**上报整格：这格墙的整体在射程边缘的柔边里，补满反而会把
      // 「一屏之外」的墙整块点亮（夜视仪效果）。柔边衰减下本来也看不出锯齿。
      const end = rangeEnd();
      return { point: end, wall: null, entry: end };
    }
    return {
      point: { x: origin.x + dx * exitDistance, y: origin.y + dy * exitDistance },
      wall: { col, row },
      entry: { x: origin.x + dx * entryDistance, y: origin.y + dy * entryDistance },
    };
  }
  const end = rangeEnd();
  return { point: end, wall: null, entry: end };
}

/** 一条射线打到第一面遮光墙的**交点**（不要命中格时用这个）。 */
export function castRay(
  room: RoomDef,
  origin: MapPoint,
  angleRad: number,
  range: number,
): MapPoint {
  return castRayHit(room, origin, angleRad, range).point;
}

/** 某格是否挡视线（越界算挡）。 */
export function isSightBlockedTile(room: RoomDef, col: number, row: number): boolean {
  if (col < 0 || row < 0 || col >= room.size[0] || row >= room.size[1]) return true;
  return sightGrid(room)[row * room.size[0] + col] === 1;
}

/**
 * 一面连续墙面上的一段（2026-12-09 邮件 uid=253）。
 *
 * 沿墙面**轴向**（横墙 `horizontal` / 竖墙 `vertical`）连续的若干格，1 格厚。
 * `col,row` 是这段的起始格：
 * - `horizontal`：(col..col+length-1, row)
 * - `vertical`：(col, row..row+length-1)
 *
 * 段内的格子全部进 `wallTiles`、被**整格补亮**（`paintVision()`），所以墙面是
 * **一整条连续直边**，不会出现「一格亮、一格黑」的阶梯；段的两端落在格线上
 * （墙段自然结束处收边）。
 */
export interface WallRun {
  readonly axis: 'horizontal' | 'vertical';
  readonly col: number;
  readonly row: number;
  readonly length: number;
}

export interface VisionPolygon {
  /** 闭合多边形的顶点（世界坐标，首尾不重复）。 */
  readonly points: readonly MapPoint[];
  /** 脚下环境光的圆（没有就 null）。 */
  readonly ambient: { readonly radius: number } | null;
  /**
   * 本帧被射线照到的**第一层**墙格（去重）。= `wallRuns` 里所有格子的并集。
   *
   * 多边形是折线：射线斜着从墙格侧面出射时，停点落在格子的边上而非角上，
   * 相邻两条射线之间一拉弦就把这格的远角切掉 —— 一格格这样切，画面上就是
   * 一排锯齿（2026-12-08 邮件 uid=250，用户：「墙砖四角也全亮，不要那种锯齿样子」）。
   * 场景拿到这份集合后，把这些格子的**整格矩形**补擦 / 补绘一遍（`paintVision()`），
   * 墙砖四角就都亮了。
   *
   * 为什么不会漏光到墙后：补的矩形 == 该墙格自己的占地，一像素都不越界；
   * 而这一格是「射线撞到的第一格」，它的四个像素面就是视线终点 ——
   * 墙后（第二层墙 / 墙后地板）仍在这些矩形之外，依旧全黑。
   * 只在墙格**完整落在射程内**时才上报；射程边缘那圈仍在柔边里。
   */
  readonly wallTiles: readonly TileRef[];
  /**
   * 本帧的墙**段**（2026-12-09 邮件 uid=253，用户：「视野判断上应该把墙视为一个整体
   * 而不是单独的一块块」）。
   *
   * `wallTiles` 只收「射线正好撞到的那几格」：同一条墙线上更远/更近的格子没被撞到
   * 就不补，一串墙砖看过去就是阶梯（邮件 250 只解决了「一格内部的四角」，
   * 没解决「格与格之间」）。这里把命中的第一层墙格沿墙面轴向**归一成段**：
   * 相邻格只要还是同一层的墙、格心能直视、而且方向还在视锥里，就并进来；
   * 撞到非墙 / 被别的墙挡住 / 出了视锥就收边。
   *
   * 所以「可见的墙面」是一整段连续的格子，边界是直线（段的端头落在格线上）。
   * `wallTiles` 就是这些段的并集 —— 场景按整格补亮（`paintVision()`），
   * 一串墙砖之间不会再有「这一格没被撞到」的黑洞。
   */
  readonly wallRuns: readonly WallRun[];
  /**
   * 地面扇形的填充顶点：撞墙的射线在这里退回到**墙的内缘（迎光面）**。
   *
   * `points` 是「判定」口径（停在墙格外沿，`tilesInPolygon()` 与墙格护栏都按它），
   * 但它不能直接拿来填色：斜着看墙时，扇形边缘会把墙格**切一个角**，
   * 而那一格又不在 `wallTiles` 里（射线没撞到它），于是屏幕上就剩一块三角亮斑 ——
   * 就是用户说的「黑色锯齿」。填色只用 `floorPoints`（到墙的迎光面就收笔），
   * 墙格本体的像素全部交给 `wallRuns` 的整格矩形，两边在格线上严格接缝。
   */
  readonly floorPoints: readonly MapPoint[];
}

/**
 * 扇形视野的多边形：在 `fovDeg` 范围内均匀打 `rays` 条射线连起来。
 *
 * 返回两套顶点（同一次采样、同一套遮挡判定，只是「停在哪儿」不同）：
 * - `points`：**判定口径**，撞墙停在墙格外沿，整块第一层墙格落在多边形里，
 *   `tilesInPolygon()` 与墙格护栏都按它（邮件 249）；
 * - `floorPoints`：**填色口径**，撞墙退回到墙的迎光面，地面扇形到墙面就收笔，
 *   墙格像素交给 `wallTiles` 整格补亮（邮件 253）。
 *
 * 墙格不是「靠多边形盖住」的：多边形只负责地板，墙面由 `wallRuns` 归一后整段补齐，
 * 所以斜着看墙时不会再出现「扇形把一格墙切成半个」的三角亮斑。
 */
export function castVisionPolygon(
  room: RoomDef,
  origin: MapPoint,
  headingRad: number,
  config: VisionConfig & { readonly rays?: number },
): VisionPolygon {
  const fov = Math.max(1, Math.min(360, config.fovDeg));
  const range = Math.max(0, config.range);
  const rays = Math.max(8, Math.min(512, config.rays ?? 96));
  const ambientRadius = Math.max(0, config.ambientRange ?? 0);
  const full = fov >= 359.5;
  const points: MapPoint[] = [];
  const floorPoints: MapPoint[] = [];
  const ambient = ambientRadius > 0 ? { radius: ambientRadius } : null;
  if (range <= 0) {
    return { points, floorPoints, ambient, wallTiles: [], wallRuns: [] };
  }
  // 全向（360°）时不重复首尾射线，否则起点/终点重合会画出一道多余的接缝。
  const count = full ? rays : rays + 1;
  const half = (fov * Math.PI) / 360;
  const cast = (
    angle: number,
  ): { point: MapPoint; entry: MapPoint; wall: TileRef | null; distance: number } => {
    const hit = castRayHit(room, origin, angle, range);
    const point = hit.point;
    return {
      point,
      entry: hit.entry,
      wall: hit.wall,
      distance: Math.hypot(point.x - origin.x, point.y - origin.y),
    };
  };
  // 命中的第一层墙格（去重）：多边形只覆盖到墙格子集，场景要按整格补齐。
  //
  // 只收「格心真的能直视到」的格子：一条射线擦到墙角时，命中的那格可能整块都
  // 缩在**另一面墙**后面（只从一条缝里露出来），补满整格就会从近处那面墙的
  // 轮廓里「探」出来一角 —— 那就是又一个偷看墙后的说法。格心看不到 = 这格
  // 大半是被挡着的，不值得为它补整格。（这些格子不会因为扇形而「漏一点亮」：
  // 填色用的是退到迎光面的 `floorPoints`，扇形根本不进墙格。）
  const hitWalls: TileRef[] = [];
  const wallKeys = new Set<string>();
  const noteWall = (wall: TileRef | null): void => {
    if (!wall) return;
    const key = tileKey(wall.col, wall.row);
    if (wallKeys.has(key)) return;
    wallKeys.add(key);
    if (!hasLineOfSight(room, origin, tileCenter(room, wall.col, wall.row))) return;
    hitWalls.push({ col: wall.col, row: wall.row });
  };

  const samples: {
    angle: number;
    point: MapPoint;
    entry: MapPoint;
    wall: TileRef | null;
    distance: number;
  }[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1 || 1);
    const angle = full ? (i / count) * Math.PI * 2 : headingRad - half + t * 2 * half;
    samples.push({ angle, ...cast(angle) });
  }
  for (let i = 0; i < samples.length; i += 1) {
    const current = samples[i]!;
    points.push(current.point);
    // 填色口径：撞墙就退回到墙的迎光面（墙格像素由 wallRuns 整格画）。
    floorPoints.push(current.wall ? current.entry : current.point);
    noteWall(current.wall);
    const next = samples[i + 1];
    if (!next) break;
    // 一条射线打在墙上、旁边那条从墙角缺口穿过去时，两点之间直接拉弦会把
    // 墙后的三角地带也照亮（「墙后透光」）。二分出视线被墙角切断的那个方向，
    // 在那儿补一个顶点，多边形就贴着墙角走。
    const corner = refineShadowEdge(room, origin, range, current, next);
    if (corner) {
      points.push(corner.point);
      floorPoints.push(corner.wall ? corner.entry : corner.point);
      // 墙角顶点也是「撞在这一格上」，整格补齐要带上它（否则阴影边缘那格
      // 只有一个尖角被照亮，锯齿就剩在这里）。
      noteWall(corner.wall);
    }
  }
  const wallRuns = buildWallRuns(room, origin, headingRad, fov, range, ambientRadius, hitWalls);
  const wallTiles: TileRef[] = [];
  for (const run of wallRuns) {
    const horizontal = run.axis === 'horizontal';
    for (let i = 0; i < run.length; i += 1) {
      wallTiles.push({
        col: horizontal ? run.col + i : run.col,
        row: horizontal ? run.row : run.row + i,
      });
    }
  }
  return {
    points,
    floorPoints,
    ambient,
    wallTiles,
    wallRuns,
  };
}

/**
 * 把「射线撞到的第一层墙格」归一成**墙面段**（2026-12-09 邮件 uid=253）。
 *
 * 用户原话：「现在斜着看墙还是有黑色锯齿（左边的墙）。视野判断上应该把墙视为
 * 一个整体而不是单独的一块块。」
 *
 * `seeds` 是射线命中的格子（已经过「格心能直视」过滤）。从这里沿横/纵两个轴向
 * 向两边扩：相邻格必须
 * ① 是同一层的**挡视线墙**（`isSightBlockedTile`）；
 * ② 格心方向还在视锥里（或落在脚下环境光半径内）；
 * ③ 是「这一方向上第一面被撞到的墙」—— 种子格直接放行（射线撞到它就是第一层），
 *    扩展格用 `firstWallTowards()` 按 DDA 复核，隔着另一面墙的格子永远进不来。
 *
 * 扩到非墙 / 不可见 / 出视锥就停。横竖两向取更长的那条当段，避免拐角处重复。
 * **段内没有洞**：相邻格是一格格检查过的，所以墙面渲染出来是一整条直边。
 */
function buildWallRuns(
  room: RoomDef,
  origin: MapPoint,
  headingRad: number,
  fovDeg: number,
  range: number,
  ambientRadius: number,
  seeds: readonly TileRef[],
): WallRun[] {
  if (seeds.length === 0) return [];
  const half = (Math.max(0, Math.min(360, fovDeg)) * Math.PI) / 360;
  const seedKeys = new Set(seeds.map((seed) => tileKey(seed.col, seed.row)));
  const inView = (col: number, row: number): boolean => {
    const center = tileCenter(room, col, row);
    const dx = center.x - origin.x;
    const dy = center.y - origin.y;
    const distance = Math.hypot(dx, dy);
    // 射程之外不补：射线根本走不到那儿，补满就是「夜视仪」（多照半格可以，
    // 被撞那格的格心本来就允许落在射程端点之外一点点）。
    if (distance > range + room.tileSize * 0.5) return false;
    if (ambientRadius > 0 && distance <= ambientRadius) return true;
    return Math.abs(normalizeAngle(angleOf(dx, dy) - headingRad)) <= half + 1e-9;
  };
  const eligible = (col: number, row: number): boolean => {
    if (col < 0 || row < 0 || col >= room.size[0] || row >= room.size[1]) return false;
    if (!isSightBlockedTile(room, col, row)) return false;
    if (!inView(col, row)) return false;
    // 格心看不到 = 这格大半被别的墙挡着，绝不补整格（否则就是「墙后透光」）。
    if (!hasLineOfSight(room, origin, tileCenter(room, col, row))) return false;
    if (seedKeys.has(tileKey(col, row))) return true;
    return firstWallTowards(room, origin, col, row);
  };

  const assigned = new Set<string>();
  const runs: WallRun[] = [];
  for (const seed of seeds) {
    const key = tileKey(seed.col, seed.row);
    if (assigned.has(key)) continue;
    let up = 0;
    while (eligible(seed.col, seed.row - up - 1) && !assigned.has(tileKey(seed.col, seed.row - up - 1))) up += 1;
    let down = 0;
    while (eligible(seed.col, seed.row + down + 1) && !assigned.has(tileKey(seed.col, seed.row + down + 1))) down += 1;
    let left = 0;
    while (eligible(seed.col - left - 1, seed.row) && !assigned.has(tileKey(seed.col - left - 1, seed.row))) left += 1;
    let right = 0;
    while (eligible(seed.col + right + 1, seed.row) && !assigned.has(tileKey(seed.col + right + 1, seed.row))) right += 1;

    const vertical = up + down + 1;
    const horizontal = left + right + 1;
    const run: WallRun =
      horizontal > vertical
        ? { axis: 'horizontal', col: seed.col - left, row: seed.row, length: horizontal }
        : { axis: 'vertical', col: seed.col, row: seed.row - up, length: vertical };
    runs.push(run);
    for (let i = 0; i < run.length; i += 1) {
      assigned.add(
        run.axis === 'horizontal' ? tileKey(run.col + i, run.row) : tileKey(run.col, run.row + i),
      );
    }
  }
  return runs;
}

/**
 * 从 `origin` 看向该格格心时，第一面挡视线的墙是不是**这一格**。
 *
 * 这就是「第一层」的判定口径（DDA，与 `castRayHit()` 同一套步进）：
 * 隔着另一面墙的格子返回 false，永远不会被段扩展进来 —— 墙后照旧全黑。
 */
function firstWallTowards(room: RoomDef, origin: MapPoint, col: number, row: number): boolean {
  const center = tileCenter(room, col, row);
  const dx = center.x - origin.x;
  const dy = center.y - origin.y;
  const distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance) || distance <= 0.0001) return true;
  const hit = castRayHit(room, origin, angleOf(dx, dy), distance + room.tileSize);
  return hit.wall !== null && hit.wall.col === col && hit.wall.row === row;
}

/**
 * 相邻两条射线距离大跳变（近的撞墙、远的一直穿过去）时，二分出「视线被墙角切断」的
 * 那个方向，返回墙角上的落点。
 *
 * 只补在**近**的那一侧：这样多边形的弦从墙角出发，不会越过阴影线。
 * 找不到干净墙角（二分后距离对不上）就不补，宁可留着旧弦也不乱加顶点。
 */
function refineShadowEdge(
  room: RoomDef,
  origin: MapPoint,
  range: number,
  a: { readonly angle: number; readonly distance: number },
  b: { readonly angle: number; readonly distance: number },
  steps = 8,
): RayHit | null {
  const tile = room.tileSize;
  const near = Math.min(a.distance, b.distance);
  const far = Math.max(a.distance, b.distance);
  if (!Number.isFinite(near) || !Number.isFinite(far)) return null;
  if (far - near <= tile * 0.5) return null;
  const threshold = (near + far) / 2;
  const distanceAt = (angle: number): number => {
    const point = castRay(room, origin, angle, range);
    return Math.hypot(point.x - origin.x, point.y - origin.y);
  };
  // 二分区间的一端永远在「近」的那一侧，收敛后停在紧贴墙角的最后一个「近」方向。
  let nearAngle = a.distance <= b.distance ? a.angle : b.angle;
  let farAngle = a.distance <= b.distance ? b.angle : a.angle;
  for (let i = 0; i < steps; i += 1) {
    const mid = (nearAngle + farAngle) / 2;
    if (distanceAt(mid) < threshold) nearAngle = mid;
    else farAngle = mid;
  }
  const hit = castRayHit(room, origin, nearAngle, range);
  const distance = Math.hypot(hit.point.x - origin.x, hit.point.y - origin.y);
  // 二分收敛后必须还落在墙上（贴墙那一侧），否则不补这个顶点。
  if (distance > near + tile * 0.75) return null;
  return hit;
}

/* ------------------------------------------------------------------ *
 * 多边形 → 格子集合（无限射程的视野用它替代 visibleTiles 的逐格采样）
 * ------------------------------------------------------------------ */

/** 多边形的轴对齐包围盒（世界坐标）。 */
export function polygonBounds(points: readonly MapPoint[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

/** 点是否在简单多边形内（射线交叉计数）。 */
export function pointInPolygon(points: readonly MapPoint[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const a = points[i]!;
    const b = points[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * 预处理后的多边形边。
 *
 * `tilesInPolygon()` 会在同一张多边形上查询数百个格心：之前每个格心都把
 * 「圆心 + 全部顶点」抄成一个新数组，再让 `pointInPolygon` / `touchesPolygon`
 * 各自遍历一遍并重复计算边向量。边是循环不变量，这里只算一次，逐格查询只读。
 */
interface PolygonEdge {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  readonly dx: number;
  readonly dy: number;
  readonly len2: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

function buildPolygonEdges(vertices: readonly MapPoint[]): PolygonEdge[] {
  const edges: PolygonEdge[] = [];
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i, i += 1) {
    const a = vertices[i]!;
    const b = vertices[j]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    edges.push({
      ax: a.x,
      ay: a.y,
      bx: b.x,
      by: b.y,
      dx,
      dy,
      len2: dx * dx + dy * dy,
      minX: Math.min(a.x, b.x),
      maxX: Math.max(a.x, b.x),
      minY: Math.min(a.y, b.y),
      maxY: Math.max(a.y, b.y),
    });
  }
  return edges;
}

/** 与导出的 `pointInPolygon()` 同一判定式，只是复用预处理边。 */
function pointInPreparedPolygon(edges: readonly PolygonEdge[], x: number, y: number): boolean {
  let inside = false;
  for (const edge of edges) {
    if (edge.ay > y !== edge.by > y && x < (edge.dx * (y - edge.ay)) / (edge.by - edge.ay) + edge.ax) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * 扇形多边形覆盖到的格子（按格心判定，外加贴着边界的那一圈）。
 *
 * 无限射程时 `visibleTiles` 要做「全房间 × 每格一条 LOS 采样」，代价爆炸；
 * 视图多边形已经把遮挡算过了，直接拿它反推格子集合，一遍过。
 *
 * 2026-12-08 邮件 uid=249：「多边形盖住整块墙格」之后，墙**后**第一格的格心
 * 离多边形边界正好半格，旧的 `half = 48`（= 半格）用 `<=` 会把它也算成「看见」，
 * 于是「格子判定」与渲染反过来了（渲染只擦到墙外沿，格子却说墙后也亮）。
 * 现在：①贴着边界的那一圈只补 **半格以内、且真的能直视到** 的格子；
 * ②加一条 `hasLineOfSight` 兜底，隔着一堵墙的格子永远进不来。
 *
 * 2026-12-08 邮件 uid=250：`wallTiles`（`castVisionPolygon()` 上报的第一层墙格）
 * 整格都要算「看见」—— 渲染是按整格补亮的（`paintVision()`），格子判定不跟上的话
 * 又会出现「画亮了一格、`visible` 里没有」的分裂。这些格子全是撞墙的第一格，
 * 不可能借它们看到墙后（`hasLineOfSight` 的口径没动）。
 */
export function tilesInPolygon(
  room: RoomDef,
  origin: MapPoint,
  points: readonly MapPoint[],
  wallTiles?: readonly TileRef[],
): Set<string> {
  const tiles = new Set<string>();
  const tile = room.tileSize;
  if (wallTiles) {
    for (const wall of wallTiles) tiles.add(tileKey(wall.col, wall.row));
  }
  if (points.length < 3) {
    const own = worldToTile(room, origin);
    if (own) tiles.add(tileKey(own.col, own.row));
    return tiles;
  }
  // 只给了弧上的点：先补上圆心，才是「扇形」而不是「弓形」。
  // 少了这一步，靠近玩家的那块会被判成"外面"（渲染时踩过同一个坑）。
  const box = polygonBounds(points);
  if (origin.x < box.minX) box.minX = origin.x;
  if (origin.y < box.minY) box.minY = origin.y;
  if (origin.x > box.maxX) box.maxX = origin.x;
  if (origin.y > box.maxY) box.maxY = origin.y;
  const vertices: MapPoint[] = [origin, ...points];
  const edges = buildPolygonEdges(vertices);
  const originX = room.origin.x;
  const originY = room.origin.y;
  const minCol = Math.max(0, Math.floor((box.minX - originX) / tile));
  const maxCol = Math.min(room.size[0] - 1, Math.floor((box.maxX - originX) / tile));
  const minRow = Math.max(0, Math.floor((box.minY - originY) / tile));
  const maxRow = Math.min(room.size[1] - 1, Math.floor((box.maxY - originY) / tile));
  const half = tile * 0.45;
  for (let row = minRow; row <= maxRow; row += 1) {
    for (let col = minCol; col <= maxCol; col += 1) {
      // 与 `tileCenter()` 同式（运算顺序保持一致，避免浮点末位漂移）。
      const x = originX + col * tile + tile / 2;
      const y = originY + row * tile + tile / 2;
      if (pointInPreparedPolygon(edges, x, y)) {
        tiles.add(tileKey(col, row));
        continue;
      }
      // 扇形外面那圈墙本身也要算"看见"（否则墙面会一直黑着），
      // 但必须是「贴边且看得见」的第一层，不能借这圈缝隙看到墙后。
      if (!touchesPreparedPolygon(edges, x, y, half)) continue;
      if (!hasLineOfSight(room, origin, { x, y })) continue;
      tiles.add(tileKey(col, row));
    }
  }
  const own = worldToTile(room, origin);
  if (own) tiles.add(tileKey(own.col, own.row));
  return tiles;
}

/**
 * 脚下环境光覆盖的格子（2026-12-21 邮件 uid=273）。
 *
 * `castVisionPolygon()` 的 `ambient` 圆与 `paintVision()` 在雾面上擦的那圈径向柔光是同一份几何：
 * 以脚底为圆心、`radius` 为半径的整圆，**不分朝向、不被墙挡**（它在画面上就是一圈全向提灯）。
 * 这批格不在 120° 视锥的 `tilesInPolygon()` 里，但像素确实被擦开了；场景必须把它们同样并入
 * `explored`，否则玩家一移动、`renderFog()` 只剩「探索遮罩 + 新视野」时，旧位置会被重新盖回
 * 未探索的浓白（邮件 uid=273 的根因）。口径按格心（与 `visibleTiles()` 的 ambient 距离同尺度；
 * 但这里照雾面整圆、不查视线：环境光笔触本来就不被墙挡）。
 */
export function tilesInAmbient(room: RoomDef, origin: MapPoint, radius: number): Set<string> {
  const tiles = new Set<string>();
  const tileSize = room.tileSize;
  if (!(radius > 0) || !Number.isFinite(radius)) return tiles;
  const originX = room.origin.x;
  const originY = room.origin.y;
  const minCol = Math.max(0, Math.floor((origin.x - radius - originX) / tileSize));
  const maxCol = Math.min(room.size[0] - 1, Math.floor((origin.x + radius - originX) / tileSize));
  const minRow = Math.max(0, Math.floor((origin.y - radius - originY) / tileSize));
  const maxRow = Math.min(room.size[1] - 1, Math.floor((origin.y + radius - originY) / tileSize));
  for (let row = minRow; row <= maxRow; row += 1) {
    for (let col = minCol; col <= maxCol; col += 1) {
      const center = tileCenter(room, col, row);
      if (Math.hypot(center.x - origin.x, center.y - origin.y) <= radius + 1e-9) {
        tiles.add(tileKey(col, row));
      }
    }
  }
  return tiles;
}

/**
 * 格心到多边形的最近边距离 ≤ `half` = 这格贴着视野边界，算看见。
 *
 * 先做「边包围盒向外扩 `half`」的严格排除：圆与线段相交必然落在该盒内，
 * 盒外的边无需除法和开方；留下候选仍用原来的 `t` 夹取与 `Math.hypot` 判定。
 */
function touchesPreparedPolygon(
  edges: readonly PolygonEdge[],
  x: number,
  y: number,
  half: number,
): boolean {
  // 只做「绝不漏掉候选」的粗排除：留 1e-7 吸收浮点末位误差，
  // 命中候选仍走原来的夹取与 hypot，判定口径不变。
  const reach = half + 1e-7;
  for (const edge of edges) {
    if (edge.len2 <= 0.0001) continue;
    if (x < edge.minX - reach || x > edge.maxX + reach || y < edge.minY - reach || y > edge.maxY + reach) {
      continue;
    }
    let t = ((x - edge.ax) * edge.dx + (y - edge.ay) * edge.dy) / edge.len2;
    t = Math.max(0, Math.min(1, t));
    const px = edge.ax + edge.dx * t;
    const py = edge.ay + edge.dy * t;
    if (Math.hypot(x - px, y - py) <= half) return true;
  }
  return false;
}
