import Phaser from 'phaser';
import type { MapPoint, RoomDef } from '../map/types';
import { tileKey } from '../map/core/vision';
import { tileCenter } from '../map/core/room';
import { LAYERS } from '../render/layers';
import type { CiningFogApi, CiningFogView } from '../scenes/cining-context';
import { fogMemoryFor, rememberFogMask } from './kitchen-fog-memory';
import { CINING_MIST, ciningMistBlobs } from './cining-mist';

/**
 * 慈宁宫的**乳白白雾**（C2 / flow，2026-12-19）。
 *
 * 与御膳房的黑色暗幕不是同一套观感，但底层口径必须同源：
 * - 未访问 = 高密度乳白雾，**完全遮住**地面与物件（alpha 1）；
 * - 走过但当前看不见 = 浅雾（`exploredAlpha`），仍读得出走过的路和地标；
 * - 当前视野 = 清楚（alpha 0）。
 *
 * **几何由场景算**（`src/scenes/cining-context.ts` 的 `CiningFogView`）：
 * 场景用 `castVisionPolygon()` + `tilesInPolygon()` 得出多边形、可见格与探索格，
 * 白雾只负责把这三态画出来。这里**绝不再算一套视野/墙后判定** ——
 * 渲染与格判定必须同源，否则又会出现「画亮了但 visible 里没有」的分裂。
 *
 * 两条从御膳房踩出来的坑，这里同样必须守住：
 * ① **探索遮罩只增不减，绝不羽化**。羽化是往画面里「补雾」的表现层动作，
 *    在累积遮罩上做 `destination-out` 会把去过的地方永久挖掉一条楔形缝，
 *    玩家每转一个方向留一条 —— 就是 2026-12-12 御膳房「放射状黑缝」的成因。
 *    白雾里更明显：遮罩被挖掉后，走过的地砖会重新变回乳白。
 * ② **补的雾不能和「视野外」不同色阶**。羽化带补完后，用同一张探索遮罩
 *    把带子提回背景档位（已探索 = 浅雾、未探索 = 全白 1），
 *    直边外侧才和相邻格同一档，不会出现「一条比周围更亮/更暗的线」。
 * ③ **雾面上擦开的每一笔，探索遮罩上都要有一笔**（2026-12-21 邮件 uid=273）。
 *    框内 120° 视锥、第一层墙格、以及脚下的 2.5 格全向环境光 `polygon.ambient` 都会擦雾；
 *    前两者早就在遮罩上写过白，唯独 `ambient` 曾被关在 `surface === 'fog'` 分支里，只擦雾面、
 *    不写遮罩 —— 玩家一离开，`renderFog()` 只剩遮罩可用，这圈亮格就整块退回未探索的浓白。
 *    现在遮罩侧同样画实心白圆（只增不减、不羽化），场景再把同一半径的格子经
 *    `tilesInAmbient()` 并入 `explored`（地图/存档/立物三态与像素遮罩同源）。
 *
 * 性能：暗幕与遮罩都是 1/8 分辨率的 CanvasTexture（48×72 × 96px → 576×864），
 * 只有玩家移动 > 6px / 转向 > 0.02rad / 新增探索格时才重画并上传；
 * 站着不动不占带宽。另外一条全图极淡的「薄雾」TileSprite（alpha ≈ 0.055）
 * 负责漂浮感，只做 GPU 平移，不参与碰撞/判定，减弱动效时静止。
 */

/** 白雾三态。 */
export type CiningFogState = 'unknown' | 'explored' | 'visible';

/** 白雾的唯一数值表（三态系数、分辨率、羽化、漂浮雾）。 */
export const CINING_FOG = {
  /** 乳白偏暖：比纯白柔，压在青灰石砖上仍是「雾」而不是「过曝」。 */
  color: '#e9e5db',
  /** 未访问完全遮盖。 */
  unknownAlpha: 1,
  /**
   * 已探索浅雾：还能读地砖与地标，但明确「不是当前视野」。
   * 2026-12-20 邮件 uid=269「慈宁宫已探索地区的白雾alpha再减少一半」：0.26 → 0.13。
   * 2026-12-25 邮件 uid=277 第 6 条「已探索地区的雾透明度调到原来的30%」：0.13 × 0.30 = 0.039。
   * 2026-12-31 邮件 uid=291「后面两个白天地图……已探索的视野外地区的白色半透明遮罩几乎看不到了」：
   *   0.039 → 0.20 → 0.40（同日追加反馈「调到 0.4，现在还是不太明显」）。0.039 叠在青灰石砖上只差
   *   约 4/255（390×844 DPR2 实测同屏已探索地面与当前视野的 ΔL* 仅 −1.55 / −0.73，几乎无差）；
   *   0.20 实测同屏 ΔL* 仅 +2.74 / +3.48，用户仍觉不明显。最终按用户指定取 0.40（高于历史 0.26）：
   *   已探索区覆盖约四成白色罩层，与当前视野/未知全白三层分界一眼可辨，同时保留 60% 地形对比度
   *   （走过地形与地标仍可辨认）。
   * 派生路径（`ciningFogAlpha()`、探索遮罩 `1 - exploredAlpha`、立物/红绸/石狮淡出）都只读这里。
   */
  exploredAlpha: 0.4,
  /** 暗幕/遮罩像素 = 多少设计像素。与御膳房同一档（4 倍实测超预算）。 */
  scale: 8,
  /** 扇形两条直边的羽化带宽（设计 px）。 */
  featherPx: 26,
  /**
   * 全图薄雾的常态 / 减弱透明度（2026-12-24：0.055 → 近层 0.36 + 远层 0.22）。
   * 旧值 0.055 的白色斑点在 #e9e5db 乳白雾面上亮度差 <1/255，肉眼与像素都不可见，
   * 白雾因此读成一张静止蒙版；现在改成冷暖双色云纹（见 `cining-mist.ts`），静止也看得出云影。
   */
  mistAlpha: CINING_MIST.nearAlpha,
  mistReducedAlpha: CINING_MIST.nearReducedAlpha,
} as const;

/**
 * 一格的白雾状态。`visible` 优先：当前视野内即使探索过也必须「清楚」。
 * 纯函数，供场景地图面板与测试复用，别在别处再写一遍 if。
 */
export function ciningFogState(explored: boolean, visible: boolean): CiningFogState {
  if (visible) return 'visible';
  return explored ? 'explored' : 'unknown';
}

/** 三态对应的白雾不透明度：未知全白 1、已探索浅雾、当前清楚 0。 */
export function ciningFogAlpha(state: CiningFogState): number {
  switch (state) {
    case 'unknown':
      return CINING_FOG.unknownAlpha;
    case 'explored':
      return CINING_FOG.exploredAlpha;
    case 'visible':
      return 0;
  }
}

/** 地图面板里这一格能不能透出地形（只有探索过的格子才画）。 */
export function ciningMapCellVisible(explored: ReadonlySet<string>, col: number, row: number): boolean {
  return explored.has(tileKey(col, row));
}

/** 上次重画的位置/朝向。 */
export interface CiningFogCarveMark {
  readonly x: number;
  readonly y: number;
  readonly heading: number;
}

/** 白雾分块：4×4 张贴图覆盖整图，只重画/上传视野扫过的脏块（性能优化 2027-01-01）。 */
export const CINING_FOG_TILE_GRID = 4;

/** 白雾画布坐标里的轴对齐矩形（x0/y0 含、x1/y1 含）。 */
export interface FogRect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** 雾面画布坐标里的圆（环境光 / 新揭示格柔边圆）。 */
export interface FogCircle {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface FogTileBounds {
  readonly col: number;
  readonly row: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** 与 createLayers 共用的分块布局（纯函数，供脏块命中测试）。 */
export function fogTileBounds(
  width: number,
  height: number,
  grid = CINING_FOG_TILE_GRID,
): FogTileBounds[] {
  const cols = Math.max(1, Math.min(grid, Math.floor(width)));
  const rows = Math.max(1, Math.min(grid, Math.floor(height)));
  const tileW = Math.ceil(width / cols);
  const tileH = Math.ceil(height / rows);
  const out: FogTileBounds[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = col * tileW;
      const y = row * tileH;
      const w = Math.min(tileW, width - x);
      const h = Math.min(tileH, height - y);
      if (w <= 0 || h <= 0) continue;
      out.push({ col, row, x, y, width: w, height: h });
    }
  }
  return out;
}

function pointInPolygon(x: number, y: number, polygon: readonly MapPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function segmentsCross(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): boolean {
  const orient = (px: number, py: number, qx: number, qy: number, rx: number, ry: number): number =>
    (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);
  const eps = 1e-9;
  if (((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps))
    && ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))) return true;
  // 共线相交 / 端点落在对方线段上
  const onSeg = (px: number, py: number, qx: number, qy: number, rx: number, ry: number): boolean =>
    Math.min(px, qx) - eps <= rx && rx <= Math.max(px, qx) + eps
    && Math.min(py, qy) - eps <= ry && ry <= Math.max(py, qy) + eps;
  if (Math.abs(o1) <= eps && onSeg(ax, ay, bx, by, cx, cy)) return true;
  if (Math.abs(o2) <= eps && onSeg(ax, ay, bx, by, dx, dy)) return true;
  if (Math.abs(o3) <= eps && onSeg(cx, cy, dx, dy, ax, ay)) return true;
  if (Math.abs(o4) <= eps && onSeg(cx, cy, dx, dy, bx, by)) return true;
  return false;
}

/** 多边形（顶点按顺序，自动闭合）与矩形是否相交：角点在多边形内 / 顶点在矩形内 / 边相交。 */
export function polygonIntersectsRect(
  polygon: readonly MapPoint[],
  rect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
): boolean {
  if (polygon.length < 3) return false;
  const { x, y, width, height } = rect;
  const x2 = x + width;
  const y2 = y + height;
  for (let i = 0; i < polygon.length; i += 1) {
    const p = polygon[i]!;
    const q = polygon[(i + 1) % polygon.length]!;
    if (segmentsCross(p.x, p.y, q.x, q.y, x, y, x2, y)) return true;
    if (segmentsCross(p.x, p.y, q.x, q.y, x2, y, x2, y2)) return true;
    if (segmentsCross(p.x, p.y, q.x, q.y, x2, y2, x, y2)) return true;
    if (segmentsCross(p.x, p.y, q.x, q.y, x, y2, x, y)) return true;
    if (p.x >= x && p.x <= x2 && p.y >= y && p.y <= y2) return true;
  }
  if (pointInPolygon(x, y, polygon)
    || pointInPolygon(x2, y, polygon)
    || pointInPolygon(x2, y2, polygon)
    || pointInPolygon(x, y2, polygon)) return true;
  return false;
}

/** 圆与矩形是否相交（含边界）。 */
export function circleIntersectsRect(
  circle: FogCircle,
  rect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
): boolean {
  const nx = Math.max(rect.x, Math.min(circle.x, rect.x + rect.width));
  const ny = Math.max(rect.y, Math.min(circle.y, rect.y + rect.height));
  const dx = circle.x - nx;
  const dy = circle.y - ny;
  return dx * dx + dy * dy <= circle.radius * circle.radius;
}

/**
 * 某分块是否会被本帧「视野扇形 / 命中墙格 / 环境光 / 新揭示格」画到。
 * 只有返回 true 的块才重画并上传纹理。
 */
export function fogTileIntersects(
  tile: FogTileBounds,
  polygon: readonly MapPoint[],
  wallRects: readonly FogRect[],
  circles: readonly FogCircle[],
): boolean {
  if (polygon.length >= 3 && polygonIntersectsRect(polygon, tile)) return true;
  for (const wall of wallRects) {
    if (wall.x0 < tile.x + tile.width && wall.x1 > tile.x && wall.y0 < tile.y + tile.height && wall.y1 > tile.y) {
      return true;
    }
  }
  for (const circle of circles) {
    if (circleIntersectsRect(circle, tile)) return true;
  }
  return false;
}

interface FogTile extends FogTileBounds {
  readonly key: string;
  readonly canvas: Phaser.Textures.CanvasTexture;
  readonly image: Phaser.GameObjects.Image;
}

/**
 * 这次是否需要重画暗幕。
 *
 * 站着不动、朝向不变时跳过整张纹理上传（移动端这一下很贵）；
 * 第一次（没有 mark）必须重画，否则永远不开灯。
 */
export function ciningFogNeedsCarve(
  last: CiningFogCarveMark | null,
  next: CiningFogCarveMark,
  movedPx = 6,
  turnedRad = 0.02,
): boolean {
  if (!last) return true;
  if (!Number.isFinite(last.x) || !Number.isFinite(last.heading)) return true;
  if (Math.hypot(next.x - last.x, next.y - last.y) > movedPx) return true;
  return Math.abs(next.heading - last.heading) > turnedRad;
}

export interface CiningFogOptions {
  /** 探索记忆的键；省略 = `room.id`。战斗回来/读档用它续上遮罩。 */
  readonly memoryId?: string;
  /** 减弱动效：薄雾静止、不漂浮。 */
  readonly reduced?: boolean;
  /** 预览会话（与正式同一套渲染；保留字段给验收脚本）。 */
  readonly preview?: boolean;
  /**
   * 是否在进入时清空探索记忆。
   *
   * 与御膳房一致：**只有「从头进本节」才清**；战斗回来（`retried`）与读档必须保留。
   */
  readonly clearMemory?: boolean;
}

/**
 * 慈宁宫白雾渲染器。
 *
 * 场景每 100ms 或视野变化时调 `update(view)`；雾只画三态，不碰输入、不改状态。
 * 探索格仍由场景持有（`ctx.explored`），这里只维护画布上的像素遮罩。
 */
export class CiningFog implements CiningFogApi {
  private readonly scene: Phaser.Scene;
  private room: RoomDef;
  private readonly memoryId: string;
  private readonly reduced: boolean;
  /** 已经写进画布遮罩的格子（用于补画传送/揭示带来的新探索格）。 */
  private readonly recorded = new Set<string>();
  private lastView: CiningFogView | null = null;
  private lastCarve: CiningFogCarveMark | null = null;
  /** 每次重画的序号（验收可读）。 */
  revision = 0;

  /** 白雾分块贴图（4×4）：只刷新与当前/上一帧视野相交的脏块，不再整张 576×864 上传。 */
  private fogTiles: FogTile[] = [];
  /** 上一帧被视野画到的分块下标；下一帧即使不再命中也要重画一次（恢复成探索/未知档）。 */
  private lastPaintedTiles: number[] = [];
  private fogKey = 'cining-fog';
  /**
   * 探索遮罩（性能优化 2027-01-01）：只是 2D 中间画布（给雾面做 destination-out / 羽化带，
   * 以及跨场景记忆），**从不作为贴图显示**。旧实现用 CanvasTexture 并在每次 update 里
   * 刷新遮罩纹理，白白把 576×864 的整张遮罩上传 GPU。现在直接用普通离屏 canvas，
   * 不再产生任何纹理上传。
   */
  private exploredCanvas: HTMLCanvasElement | null = null;
  private mist: Phaser.GameObjects.TileSprite | null = null;
  private mistTween: Phaser.Tweens.Tween | null = null;
  /** 远层薄雾（放大 1.6×、反向更慢）：与近层叠出漂移的云影与视差。 */
  private mistFar: Phaser.GameObjects.TileSprite | null = null;
  private mistFarTween: Phaser.Tweens.Tween | null = null;
  private mistKey = 'cining-fog-mist';
  private destroyed = false;

  constructor(scene: Phaser.Scene, room: RoomDef, options: CiningFogOptions = {}) {
    this.scene = scene;
    this.room = room;
    this.memoryId = options.memoryId ?? room.id;
    this.reduced = options.reduced === true;
    const memory = fogMemoryFor(this.memoryId);
    if (options.clearMemory === true) {
      memory.tiles.clear();
      memory.mask = null;
    }
    // 已有记忆遮罩时把格集一并交进去：遮罩像素原样贴回，且这些格记为「已画」，
    // 首帧不必再逐格补柔边圆（重进/战斗回来不会把已探索边缘再涂厚一圈）。
    this.createLayers(memory.mask, memory.tiles);
  }

  get image(): Phaser.GameObjects.Image | null {
    return this.fogTiles[0]?.image ?? null;
  }

  /** 纯镜头切换不改探索记忆，也不把镜头揭示区域当成玩家走过的格子。 */
  setVisible(visible: boolean): void {
    for (const tile of this.fogTiles) tile.image.setVisible(visible);
    this.mist?.setVisible(visible);
    this.mistFar?.setVisible(visible);
  }

  /**
   * 推进白雾：场景算好的几何直接画。
   *
   * 只有当玩家真的动了 / 转向了 / 新揭开了格子时才重画并上传纹理；
   * 其余帧完全跳过（站着看菜单不烧 GPU）。
   */
  update(view: CiningFogView): void {
    if (this.destroyed) return;
    this.lastView = view;
    const mark = { x: view.at.x, y: view.at.y, heading: view.heading };
    const fresh = this.collectFresh(view.explored);
    const needs = ciningFogNeedsCarve(this.lastCarve, mark);
    if (!needs && fresh.length === 0) return;
    const mask = this.exploredCanvas;
    if (!mask) return;
    const ctx = mask.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    // 先补传送/揭示带来的探索格（柔边圆），再画本帧扇形/墙格。
    for (const key of fresh) this.stampCell(ctx, key);
    this.paintVision(ctx, view.polygon, view.at, 'mask');
    ctx.restore();
    for (const key of view.visible) this.recorded.add(key);
    this.render(view, fresh);
    this.lastCarve = mark;
    this.revision += 1;
  }

  /** 传送 / 读档落点 / 开门后强刷（用最后一次 view 重画，不重新算几何）。 */
  refresh(): void {
    if (this.destroyed) return;
    const view = this.lastView;
    if (!view) return;
    this.renderAllTiles(view.polygon, view.at);
    this.lastPaintedTiles = this.paintedTileIndices(view.polygon, view.at, []);
    this.revision += 1;
  }

  /**
   * 房间 ASCII 变了（开门/升桥）之后重建底图。
   *
   * 房间尺寸不变时原样保留探索像素；尺寸变了就按最后一次 `explored` 重铺柔边圆。
   * `room` 省略 = 沿用上一次的（调用方也可以传新的 `ctx.room`）。
   */
  rebuild(room?: RoomDef): void {
    if (this.destroyed) return;
    if (room) this.room = room;
    const view = this.lastView;
    const oldMask = this.exploredCanvas;
    let snapshot: ImageData | null = null;
    if (oldMask) {
      try {
        const oldCtx = oldMask.getContext('2d');
        snapshot = oldCtx ? oldCtx.getImageData(0, 0, oldMask.width, oldMask.height) : null;
      } catch {
        snapshot = null;
      }
    }
    this.destroyLayers();
    this.recorded.clear();
    this.createLayers(snapshot, view?.explored ?? null);
    this.lastCarve = null;
    if (view) this.update(view);
  }

  /** 把当前遮罩像素记进跨场景记忆（场景 SHUTDOWN 调用；`destroy()` 也会兜底）。 */
  remember(): void {
    const mask = this.exploredCanvas;
    if (!mask) return;
    try {
      const ctx = mask.getContext('2d');
      rememberFogMask(this.memoryId, ctx ? ctx.getImageData(0, 0, mask.width, mask.height) : null);
    } catch {
      // 隐私模式/超大画布拿不到 ImageData：退回「只有格集合」，重进时按格补柔边圆。
      rememberFogMask(this.memoryId, null);
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.remember();
    this.destroyLayers();
  }

  /* ------------------------------------------------------------------ */

  private collectFresh(explored: ReadonlySet<string>): string[] {
    // recorded ⊇ explored 且 recorded 只增（rebuild 时一起清空）：
    // 大小相等 ⇒ 没有新揭格，直接 O(1) 返回，避免移动时每 100ms 扫数千个已探索格。
    if (explored.size === this.recorded.size) return [];
    const fresh: string[] = [];
    for (const key of explored) {
      if (!this.recorded.has(key)) fresh.push(key);
    }
    return fresh;
  }

  private stampCell(ctx: CanvasRenderingContext2D, key: string): void {
    const [colText, rowText] = key.split(',');
    const col = Number(colText);
    const row = Number(rowText);
    if (!Number.isFinite(col) || !Number.isFinite(row)) return;
    this.recorded.add(key);
    const center = this.toFogSpace(tileCenter(this.room, col, row));
    const r = (this.room.tileSize * 0.9) / CINING_FOG.scale;
    const gradient = ctx.createRadialGradient(center.x, center.y, r * 0.45, center.x, center.y, r);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  private toFogSpace(point: MapPoint): MapPoint {
    return { x: point.x / CINING_FOG.scale, y: point.y / CINING_FOG.scale };
  }

  private destroyLayers(): void {
    this.mistTween?.remove();
    this.mistTween = null;
    this.mistFarTween?.remove();
    this.mistFarTween = null;
    this.mist?.destroy();
    this.mist = null;
    this.mistFar?.destroy();
    this.mistFar = null;
    for (const tile of this.fogTiles) {
      tile.image.destroy();
      if (this.scene.textures.exists(tile.key)) this.scene.textures.remove(tile.key);
    }
    this.fogTiles = [];
    this.lastPaintedTiles = [];
    this.exploredCanvas = null;
    if (this.scene.textures.exists(this.mistKey)) this.scene.textures.remove(this.mistKey);
    if (this.scene.textures.exists(this.fogKey)) this.scene.textures.remove(this.fogKey);
  }

  private createLayers(memoryMask: ImageData | null, explored: ReadonlySet<string> | null): void {
    const roomW = this.room.size[0] * this.room.tileSize;
    const roomH = this.room.size[1] * this.room.tileSize;
    const width = Math.ceil(roomW / CINING_FOG.scale);
    const height = Math.ceil(roomH / CINING_FOG.scale);

    const mask = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (mask) {
      mask.width = width;
      mask.height = height;
      const mctx = mask.getContext('2d', { willReadFrequently: true });
      if (mctx) {
      mctx.clearRect(0, 0, width, height);
      if (memoryMask && memoryMask.width === width && memoryMask.height === height) {
        // 战斗回来 / 重进：像素级还原（比按格重画柔边圆更准）。
        mctx.putImageData(memoryMask, 0, 0);
        if (explored) for (const key of explored) this.recorded.add(key);
      } else if (explored && explored.size > 0) {
        // 兜底：房间尺寸变了 / 只有格集合（例如上一轮被强杀），按格补柔边圆。
        for (const key of explored) this.stampCell(mctx, key);
      }
      }
    }
    this.exploredCanvas = mask;

    this.fogTiles = [];
    for (const bounds of fogTileBounds(width, height)) {
      const key = `${this.fogKey}-${bounds.row}-${bounds.col}`;
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
      const canvas = this.scene.textures.createCanvas(key, bounds.width, bounds.height);
      if (!canvas) continue;
      canvas.setFilter(Phaser.Textures.FilterMode.LINEAR);
      const image = this.scene.add
        .image(bounds.x * CINING_FOG.scale, bounds.y * CINING_FOG.scale, key)
        .setOrigin(0, 0)
        .setDepth(LAYERS.fog);
      image.setDisplaySize(bounds.width * CINING_FOG.scale, bounds.height * CINING_FOG.scale);
      this.fogTiles.push({ ...bounds, key, canvas, image });
    }

    this.createMist(roomW, roomH);
    // 初始整张乳白：在场景真正给出第一帧 view 之前，不能透露任何地形。
    this.lastPaintedTiles = [];
    this.renderAllTiles(null, null);
  }

  /**
   * 全图薄雾（「轻薄漂浮感」）：一张 256 像素可平铺云纹，铺满房间、只平移纹理坐标。
   *
   * 它**不参与判定**：未知区本来就全白，薄雾在那边不可见；已探索浅雾与当前视野里
   * 各有一层很淡的流动感（alpha 0.055），不挡读图。减弱动效时静止且更淡。
   */
  private createMist(roomW: number, roomH: number): void {
    if (this.scene.textures.exists(this.mistKey)) this.scene.textures.remove(this.mistKey);
    const size = CINING_MIST.size;
    const texture = this.scene.textures.createCanvas(this.mistKey, size, size);
    if (!texture) return;
    const ctx = texture.getContext();
    ctx.clearRect(0, 0, size, size);
    // 可无缝平铺的冷暖双色云纹（布局是纯函数 `ciningMistBlobs`）：
    // 每个团块画九次（左右/上下各 ±size 环绕），四边接缝天然对上。
    for (const blob of ciningMistBlobs()) {
      const [r, g, b] = blob.dark ? CINING_MIST.shadowRGB : CINING_MIST.lightRGB;
      for (const dx of [-size, 0, size]) {
        for (const dy of [-size, 0, size]) {
          const cx = blob.x + dx;
          const cy = blob.y + dy;
          const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, blob.radius);
          gradient.addColorStop(0, `rgba(${r},${g},${b},${blob.alpha})`);
          gradient.addColorStop(0.55, `rgba(${r},${g},${b},${blob.alpha * 0.45})`);
          gradient.addColorStop(1, `rgba(${r},${g},${b},0)`);
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.arc(cx, cy, blob.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    texture.refresh();
    texture.setFilter(Phaser.Textures.FilterMode.LINEAR);

    // 近层：常态尺度、沿对角线匀速漂移一个整贴图周期（首尾图案完全相同，不会回跳）。
    const near = this.scene.add
      .tileSprite(0, 0, roomW, roomH, this.mistKey)
      .setOrigin(0, 0)
      .setDepth(LAYERS.fog + CINING_MIST.nearDepthOffset)
      .setAlpha(this.reduced ? CINING_FOG.mistReducedAlpha : CINING_FOG.mistAlpha);
    this.mist = near;
    // 远层：放大 1.6×、反向更慢，叠出云影纵深与视差；两层都压在角色（characters=1000）之下。
    const far = this.scene.add
      .tileSprite(0, 0, roomW, roomH, this.mistKey)
      .setOrigin(0, 0)
      .setDepth(LAYERS.fog + CINING_MIST.farDepthOffset)
      .setAlpha(this.reduced ? CINING_MIST.farReducedAlpha : CINING_MIST.farAlpha)
      .setTileScale(CINING_MIST.farScale, CINING_MIST.farScale)
      .setTilePosition(CINING_MIST.farOffsetX, CINING_MIST.farOffsetY);
    this.mistFar = far;
    if (!this.reduced) {
      this.mistTween = this.scene.tweens.add({
        targets: near,
        tilePositionX: size,
        tilePositionY: size,
        duration: CINING_MIST.nearDurationMs,
        repeat: -1,
        ease: 'Linear',
      });
      this.mistFarTween = this.scene.tweens.add({
        targets: far,
        tilePositionX: CINING_MIST.farOffsetX - size,
        tilePositionY: CINING_MIST.farOffsetY + size,
        duration: CINING_MIST.farDurationMs,
        repeat: -1,
        ease: 'Linear',
      });
    }
  }

  /**
   * 把扇形 + 命中的整格墙画到某个 2D 上下文。
   *
   * - `surface === 'mask'`：source-over 白色累积；**不羽化**。
   * - `surface === 'fog'`：destination-out 擦开雾，再沿直边补回背景档位；只在暗幕上做。
   */
  private paintVision(
    ctx: CanvasRenderingContext2D,
    polygon: CiningFogView['polygon'],
    at: MapPoint,
    surface: 'fog' | 'mask',
  ): void {
    const o = this.toFogSpace(at);
    const rangeRt = Math.max(1, this.polygonRange(polygon, at) / CINING_FOG.scale);
    const erase = (alpha: number): string => `rgba(255,255,255,${alpha})`;
    ctx.globalCompositeOperation = surface === 'mask' ? 'source-over' : 'destination-out';

    const falloff = ctx.createRadialGradient(o.x, o.y, rangeRt * 0.55, o.x, o.y, rangeRt);
    falloff.addColorStop(0, erase(1));
    falloff.addColorStop(1, erase(0));
    // 填色用 `floorPoints`（撞墙退回迎光面），墙格像素交给整格补齐：
    // 与御膳房同一套几何，扇形不会把墙格切成三角亮斑。
    if (polygon.floorPoints.length >= 3) {
      ctx.beginPath();
      ctx.moveTo(o.x, o.y);
      for (const point of polygon.floorPoints) {
        const p = this.toFogSpace(point);
        ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.fillStyle = falloff;
      ctx.fill();
    }
    // 命中的第一层墙格整段补齐：墙砖四角全亮，墙后全在矩形之外。
    if (polygon.wallTiles.length > 0) {
      const size = this.room.tileSize / CINING_FOG.scale;
      ctx.fillStyle = falloff;
      for (const wall of polygon.wallTiles) {
        ctx.fillRect(wall.col * size, wall.row * size, size, size);
      }
    }
    if (surface === 'fog') {
      this.featherVisionEdges(ctx, polygon, o);
    }
    // 脚下环境光：全向 2.5 格提灯，两种表面都要记（邮件 uid=273）。
    // - 雾面：最后用径向渐变 destination-out 擦，角色脚下必须清楚；
    // - 探索遮罩：实心白圆 source-over（只增不减、不羽化），离开后这圈就是已探索浅雾。
    if (polygon.ambient) {
      const r = polygon.ambient.radius / CINING_FOG.scale;
      if (surface === 'fog') {
        ctx.globalCompositeOperation = 'destination-out';
        const gradient = ctx.createRadialGradient(o.x, o.y, r * 0.55, o.x, o.y, r);
        gradient.addColorStop(0, erase(1));
        gradient.addColorStop(1, erase(0));
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(o.x, o.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(255,255,255,1)';
        ctx.beginPath();
        ctx.arc(o.x, o.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** 多边形最远顶点到脚底的距离（射程渐隐用；几何只读场景给的那一份）。 */
  private polygonRange(polygon: CiningFogView['polygon'], at: MapPoint): number {
    let max = 0;
    for (const point of polygon.points) {
      const distance = Math.hypot(point.x - at.x, point.y - at.y);
      if (distance > max) max = distance;
    }
    for (const point of polygon.floorPoints) {
      const distance = Math.hypot(point.x - at.x, point.y - at.y);
      if (distance > max) max = distance;
    }
    return max;
  }

  /**
   * 直边羽化（只在暗幕上）：沿扇形两条直边往**内部**铺一条渐变雾带，
   * 把 8 倍放大后的台阶糊成软边。
   *
   * 与御膳房黑幕的差别：这里补的是**白雾**，终点必须等于背景档位
   * （已探索浅雾、未探索全白）。先用满 alpha 的白铺带子，再用探索遮罩
   * 以 `1 - exploredAlpha` 做 `destination-out`：遮罩为 0（未探索）时
   * 完全保留全白，遮罩为 1（已探索）时恰好剩 `exploredAlpha`。几何一个字没动，
   * 带子只往扇形里收，外侧永远比内侧更浓，不存在「转身漏光」。
   */
  private featherVisionEdges(
    ctx: CanvasRenderingContext2D,
    polygon: CiningFogView['polygon'],
    origin: MapPoint,
  ): void {
    const points = polygon.floorPoints;
    const first = points[0];
    const last = points[points.length - 1];
    if (!first || !last || points.length < 3) return;
    const normals: MapPoint[] = [];
    for (const [end, sign] of [
      [first, 1],
      [last, -1],
    ] as const) {
      // 端点是世界坐标，origin 是暗幕像素坐标：先换到同一坐标系再求方向。
      const p = this.toFogSpace(end);
      const ex = p.x - origin.x;
      const ey = p.y - origin.y;
      const length = Math.hypot(ex, ey);
      if (length < 1) continue;
      normals.push({ x: (sign * -ey) / length, y: (sign * ex) / length });
    }
    if (normals.length === 0) return;

    const band = CINING_FOG.featherPx / CINING_FOG.scale;
    const size = this.room.tileSize / CINING_FOG.scale;
    let minX = origin.x;
    let minY = origin.y;
    let maxX = origin.x;
    let maxY = origin.y;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    for (const point of points) {
      const p = this.toFogSpace(point);
      ctx.lineTo(p.x, p.y);
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    ctx.closePath();
    for (const wall of polygon.wallTiles) {
      ctx.rect(wall.col * size, wall.row * size, size, size);
    }
    ctx.clip();
    ctx.globalCompositeOperation = 'source-over';
    for (const normal of normals) {
      const gradient = ctx.createLinearGradient(
        origin.x,
        origin.y,
        origin.x + normal.x * band,
        origin.y + normal.y * band,
      );
      gradient.addColorStop(0, 'rgba(233,229,219,1)');
      gradient.addColorStop(0.45, 'rgba(233,229,219,0.55)');
      gradient.addColorStop(1, 'rgba(233,229,219,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(minX - 1, minY - 1, maxX - minX + 2, maxY - minY + 2);
    }
    // 按探索遮罩把这条带提回背景档位：已探索 = 浅雾，未探索 = 全白。
    const mask = this.exploredCanvas;
    if (mask) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1 - CINING_FOG.exploredAlpha;
      ctx.drawImage(mask as CanvasImageSource, 0, 0);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /**
   * 只重画并上传被本帧「视野扇形 / 命中墙格 / 环境光 / 新揭示格」真正画到的分块（4×4）。
   * 脏块 = 上一帧画过的块 ∪ 本帧画到的块；其余块保持不动、不触发 texImage2D。
   */
  private render(view: CiningFogView, fresh: readonly string[] = []): void {
    if (this.fogTiles.length === 0 || !this.exploredCanvas) return;
    const current = this.paintedTileIndices(view.polygon, view.at, fresh);
    const dirty = new Set<number>(this.lastPaintedTiles);
    for (const index of current) dirty.add(index);
    for (const index of dirty) {
      const tile = this.fogTiles[index];
      if (tile) this.renderTile(tile, view.polygon, view.at);
    }
    this.lastPaintedTiles = current;
  }

  /** 全量重画所有白雾分块（refresh / 初始乳白 / 重建底图时使用）。 */
  private renderAllTiles(polygon: CiningFogView['polygon'] | null, at: MapPoint | null): void {
    for (const tile of this.fogTiles) this.renderTile(tile, polygon, at);
  }

  private renderTile(tile: FogTile, polygon: CiningFogView['polygon'] | null, at: MapPoint | null): void {
    const mask = this.exploredCanvas;
    const ctx = tile.canvas.getContext();
    if (!ctx) return;
    const { x, y, width, height } = tile;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = CINING_FOG.color;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'destination-out';
    // ① 已探索 → 浅雾（从全白里擦掉一部分；只取本块对应的遮罩子矩形）
    ctx.globalAlpha = 1 - CINING_FOG.exploredAlpha;
    if (mask) ctx.drawImage(mask as CanvasImageSource, x, y, width, height, 0, 0, width, height);
    // ② 当前视野 → 清楚（整块擦开）；把视野画布原点平移到分块左上角并裁剪到本块
    ctx.globalAlpha = 1;
    if (polygon && at) {
      ctx.translate(-x, -y);
      ctx.beginPath();
      ctx.rect(x, y, width, height);
      ctx.clip();
      this.paintVision(ctx, polygon, at, 'fog');
    }
    ctx.restore();
    tile.canvas.refresh();
  }

  /** 本帧会画到的分块下标（精确几何相交，不再用视野外包盒）。 */
  private paintedTileIndices(
    polygon: CiningFogView['polygon'] | null,
    at: MapPoint | null,
    fresh: readonly string[],
  ): number[] {
    const circles: FogCircle[] = [];
    for (const key of fresh) {
      const [colText, rowText] = key.split(',');
      const col = Number(colText);
      const row = Number(rowText);
      if (!Number.isFinite(col) || !Number.isFinite(row)) continue;
      const center = this.toFogSpace(tileCenter(this.room, col, row));
      circles.push({ x: center.x, y: center.y, radius: (this.room.tileSize * 0.9) / CINING_FOG.scale + 1 });
    }
    let polygonPoints: MapPoint[] = [];
    let wallRects: FogRect[] = [];
    if (polygon && at) {
      const origin = this.toFogSpace(at);
      if (polygon.floorPoints.length >= 3) {
        polygonPoints = [origin, ...polygon.floorPoints.map((p) => this.toFogSpace(p))];
      }
      const size = this.room.tileSize / CINING_FOG.scale;
      for (const wall of polygon.wallTiles) {
        wallRects.push({
          x0: wall.col * size,
          y0: wall.row * size,
          x1: (wall.col + 1) * size,
          y1: (wall.row + 1) * size,
        });
      }
      if (polygon.ambient) {
        circles.push({ x: origin.x, y: origin.y, radius: polygon.ambient.radius / CINING_FOG.scale + 1 });
      }
    }
    const out: number[] = [];
    for (let i = 0; i < this.fogTiles.length; i += 1) {
      const tile = this.fogTiles[i]!;
      if (fogTileIntersects(tile, polygonPoints, wallRects, circles)) out.push(i);
    }
    return out;
  }
}
