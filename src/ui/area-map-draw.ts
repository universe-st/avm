import type Phaser from 'phaser';
import type { RoomDef } from '../map/types';
import { tileKey } from '../map/core/vision';
import {
  AREA_MAP_PALETTE,
  areaMapZoneSeen,
  clampAreaMapZoneRect,
} from './area-map-model';

/**
 * 区域地图「带完整贴图」的画布绘制（御膳房与慈宁宫共用同一份）。
 *
 * 单独拆出是为了不 import Phaser 运行期（只用 type）：单测可直接用假 canvas 逐条断言绘制调用。
 * 屏幕层覆盖层与打开/关闭控制器在 `area-map.ts`。
 */

export interface AreaMapTerrainBlock {
  readonly key: string;
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
}

export interface AreaMapTerrainSource {
  /** 单张整图贴图 key（御膳房）。 */
  readonly single?: string;
  /** 分块贴图（慈宁宫 8 块 terrain-0..7，每块按格坐标拼进画布）。 */
  readonly blocks?: readonly AreaMapTerrainBlock[];
}

export interface AreaMapZone {
  readonly title: string;
  readonly rect: readonly [number, number, number, number];
}

export interface AreaMapMarker {
  readonly kind: 'door' | 'bridge' | 'lion' | 'exit';
  readonly col: number;
  readonly row: number;
  readonly open: boolean;
}

export interface AreaMapDrawSpec {
  readonly room: RoomDef;
  /** 预览画布每格像素（不是房间世界格宽）。 */
  readonly tile: number;
  readonly explored: ReadonlySet<string>;
  readonly terrain: AreaMapTerrainSource;
  /** 分区标题；只画「矩形里至少去过一格」的区。 */
  readonly zones?: readonly AreaMapZone[];
  /** 慈宁宫额外标记（门/桥/狮/出口）；调用方只传已探索范围内的。 */
  readonly markers?: readonly AreaMapMarker[];
  /** 玩家世界坐标（px）。 */
  readonly player?: { readonly x: number; readonly y: number } | null;
  /** 朝向弧度（慈宁宫朝向扇形）；缺省不画扇形。 */
  readonly facingRad?: number;
}

/**
 * 把地图画进一张 canvas 纹理：地形贴图 → 未探索整格涂黑 → 极淡网格 → 已去分区名 →
 * 可选标记 → 玩家金点/外环（+朝向扇形） → 外框。返回纹理 key；缺贴图/建 canvas 失败返回 null。
 */
export function drawAreaMap(scene: Phaser.Scene, spec: AreaMapDrawSpec, key: string): string | null {
  const { room, tile, explored, terrain } = spec;
  const cols = room.size[0];
  const rows = room.size[1];
  const width = cols * tile;
  const height = rows * tile;
  // 贴图必须已随场景 bundle 载入：缺任何一块都视为失败，不做静默空白/占位。
  if (terrain.single !== undefined) {
    if (!scene.textures.exists(terrain.single)) return null;
  } else if (terrain.blocks && terrain.blocks.length > 0) {
    for (const block of terrain.blocks) {
      if (!scene.textures.exists(block.key)) return null;
    }
  } else {
    return null;
  }
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const canvas = scene.textures.createCanvas(key, width, height);
  if (!canvas) return null;
  const ctx = canvas.getContext();

  // ① 底色 + 完整地形贴图（整图或逐块按格坐标拼）。
  ctx.fillStyle = AREA_MAP_PALETTE.background;
  ctx.fillRect(0, 0, width, height);
  if (terrain.single !== undefined) {
    const source = scene.textures.get(terrain.single).getSourceImage() as CanvasImageSource;
    ctx.drawImage(source, 0, 0, width, height);
  } else if (terrain.blocks) {
    for (const block of terrain.blocks) {
      const source = scene.textures.get(block.key).getSourceImage() as CanvasImageSource;
      ctx.drawImage(source, block.col * tile, block.row * tile, block.cols * tile, block.rows * tile);
    }
  }

  // ② 未探索：整格涂黑（和世界里暗幕同色）+ 极淡网格，让「未知」读起来是地图而不是空面板。
  ctx.fillStyle = AREA_MAP_PALETTE.background;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (explored.has(tileKey(col, row))) continue;
      ctx.fillRect(col * tile, row * tile, tile + 0.5, tile + 0.5);
    }
  }
  ctx.strokeStyle = AREA_MAP_PALETTE.grid;
  ctx.lineWidth = 1;
  for (let col = 1; col < cols; col += 1) {
    ctx.beginPath();
    ctx.moveTo(col * tile + 0.5, 0);
    ctx.lineTo(col * tile + 0.5, height);
    ctx.stroke();
  }
  for (let row = 1; row < rows; row += 1) {
    ctx.beginPath();
    ctx.moveTo(0, row * tile + 0.5);
    ctx.lineTo(width, row * tile + 0.5);
    ctx.stroke();
  }

  // ③ 区域名（只标去过的区；暗底条 + 米黄字）。
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = AREA_MAP_PALETTE.zoneFont;
  for (const zone of spec.zones ?? []) {
    // 先收敛到网格内：分区矩形写错坐标单位时最多扫一遍整张图，绝不空转卡死主线程。
    const rect = clampAreaMapZoneRect(zone.rect, cols, rows);
    if (!rect) continue;
    if (!areaMapZoneSeen(explored, rect)) continue;
    const [c0, r0, c1, r1] = rect;
    const x = ((c0 + c1 + 1) / 2) * tile;
    const y = ((r0 + r1 + 1) / 2) * tile;
    const boxWidth = Math.max(52, Math.ceil(ctx.measureText(zone.title).width) + 16);
    ctx.fillStyle = AREA_MAP_PALETTE.zoneBackdrop;
    ctx.fillRect(x - boxWidth / 2, y - 10, boxWidth, 20);
    ctx.fillStyle = AREA_MAP_PALETTE.zoneText;
    ctx.fillText(zone.title, x, y + 1);
  }

  // ④ 额外标记（慈宁宫）：形状区分 open/closed，暗描边保证在带贴图的暗色地图上也清晰。
  for (const marker of spec.markers ?? []) drawAreaMapMarker(ctx, marker, tile);

  // ⑤ 玩家：金色圆点 + 外环；有朝向时先画扇形（在圆点之下）。
  const player = spec.player ?? null;
  if (player) {
    const px = (player.x / room.tileSize) * tile;
    const py = (player.y / room.tileSize) * tile;
    if (spec.facingRad !== undefined) {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, 11, spec.facingRad - 0.42, spec.facingRad + 0.42);
      ctx.closePath();
      ctx.fillStyle = AREA_MAP_PALETTE.playerWedge;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.fillStyle = AREA_MAP_PALETTE.playerHalo;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = AREA_MAP_PALETTE.playerDot;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = AREA_MAP_PALETTE.playerRing;
    ctx.beginPath();
    ctx.arc(px, py, 7.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // ⑥ 外框。
  ctx.strokeStyle = AREA_MAP_PALETTE.border;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);
  canvas.refresh();
  return key;
}

function drawAreaMapMarker(ctx: CanvasRenderingContext2D, marker: AreaMapMarker, tile: number): void {
  const x = (marker.col + 0.5) * tile;
  const y = (marker.row + 0.5) * tile;
  const color = marker.open ? AREA_MAP_PALETTE.markerOpen : AREA_MAP_PALETTE.markerClosed;
  const outline = AREA_MAP_PALETTE.markerOutline;
  if (marker.kind === 'door') {
    // 关：中间多一道竖闩；开：整块亮金无闩。
    ctx.lineWidth = 3;
    ctx.strokeStyle = outline;
    ctx.strokeRect(x - 4, y - 3, 8, 6);
    ctx.fillStyle = color;
    ctx.fillRect(x - 4, y - 3, 8, 6);
    if (!marker.open) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y - 3);
      ctx.lineTo(x, y + 3);
      ctx.stroke();
    }
  } else if (marker.kind === 'bridge') {
    // 桥：中间一条桥面线 + 上下两条栏杆线；关时栏杆虚线、冷灰，开时实线暖金。
    ctx.lineCap = 'butt';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.lineTo(x + 5, y);
    ctx.moveTo(x - 4, y - 2.5);
    ctx.lineTo(x + 4, y - 2.5);
    ctx.moveTo(x - 4, y + 2.5);
    ctx.lineTo(x + 4, y + 2.5);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.lineTo(x + 5, y);
    ctx.stroke();
    if (!marker.open) ctx.setLineDash([1.6, 2.2]);
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 2.5);
    ctx.lineTo(x + 4, y - 2.5);
    ctx.moveTo(x - 4, y + 2.5);
    ctx.lineTo(x + 4, y + 2.5);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (marker.kind === 'lion') {
    // 石狮基座：菱形。
    ctx.beginPath();
    ctx.moveTo(x, y - 4);
    ctx.lineTo(x + 3.4, y);
    ctx.lineTo(x, y + 4);
    ctx.lineTo(x - 3.4, y);
    ctx.closePath();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    // 出口：向上的箭头。
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x + 4.8, y + 2);
    ctx.lineTo(x + 1.6, y + 2);
    ctx.lineTo(x + 1.6, y + 5);
    ctx.lineTo(x - 1.6, y + 5);
    ctx.lineTo(x - 1.6, y + 2);
    ctx.lineTo(x - 4.8, y + 2);
    ctx.closePath();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fill();
  }
}
