import Phaser from 'phaser';
import type { TileChar } from '../map/types';
import { tileKey } from '../map/core/vision';
import { getViewportPlan } from '../app/viewport';
import { SCREEN_LAYERS } from '../render/layers';
import { makeSceneText } from './cinematic';
import {
  CINING_MAP_TILE,
  ciningMapFacingWedge,
  ciningMapMarkers,
  ciningMapTileStyle,
  type CiningMapView,
} from './cining-map-model';

export {
  CINING_MAP_COLORS,
  CINING_MAP_TILE,
  ciningMapFacingWedge,
  ciningMapMarkers,
  ciningMapTileStyle,
} from './cining-map-model';
export type {
  CiningMapGateSet,
  CiningMapMarker,
  CiningMapRect,
  CiningMapTileStyle,
  CiningMapView,
} from './cining-map-model';

/** 屏幕地图的纹理 key（场景建/销同一份）。 */
export const CINING_MAP_TEXTURE_KEY = 'cining-map-preview';

/** 把地图画进一张 canvas 纹理；返回纹理 key（失败返回 null）。 */
export function drawCiningMap(scene: Phaser.Scene, view: CiningMapView, key: string): string | null {
  const room = view.room;
  const tile = CINING_MAP_TILE;
  const width = room.size[0] * tile;
  const height = room.size[1] * tile;
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const canvas = scene.textures.createCanvas(key, width, height);
  if (!canvas) return null;
  const ctx = canvas.getContext();

  ctx.fillStyle = '#efe9dc';
  ctx.fillRect(0, 0, width, height);

  for (let row = 0; row < room.size[1]; row += 1) {
    const line = room.ascii[row] ?? '';
    for (let col = 0; col < room.size[0]; col += 1) {
      const char = (line[col] ?? '#') as TileChar;
      const explored = view.explored.has(tileKey(col, row));
      const visible = view.visible.has(tileKey(col, row));
      const style = ciningMapTileStyle(char, explored, visible);
      ctx.globalAlpha = style.alpha;
      ctx.fillStyle = `#${style.color.toString(16).padStart(6, '0')}`;
      ctx.fillRect(col * tile, row * tile, tile + 0.5, tile + 0.5);
      if (style.veiled && !explored) {
        // 乳白面纱叠一层细网：让「这里还没去过」读起来是雾，不是空白。
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(col * tile + 0.5, row * tile + 0.5, tile - 1, tile - 1);
      }
    }
  }
  ctx.globalAlpha = 1;

  // 已探索区的浅网格（只压在走过的地方，未知区不画格线）。
  ctx.strokeStyle = 'rgba(90, 80, 62, 0.14)';
  ctx.lineWidth = 0.6;
  for (let row = 0; row < room.size[1]; row += 1) {
    for (let col = 0; col < room.size[0]; col += 1) {
      if (!view.explored.has(tileKey(col, row))) continue;
      ctx.strokeRect(col * tile + 0.5, row * tile + 0.5, tile - 1, tile - 1);
    }
  }

  // 分区标题：只标去过的区。
  if (view.zones) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 12px "Songti SC", "Noto Serif CJK SC", serif';
    for (const zone of view.zones) {
      const [c0, r0, c1, r1] = zone.rect;
      let seen = false;
      for (let row = r0; row <= r1 && !seen; row += 1) {
        for (let col = c0; col <= c1; col += 1) {
          if (view.explored.has(tileKey(col, row))) {
            seen = true;
            break;
          }
        }
      }
      if (!seen) continue;
      const x = ((c0 + c1 + 1) / 2) * tile;
      const y = ((r0 + r1 + 1) / 2) * tile;
      ctx.fillStyle = 'rgba(247, 243, 233, 0.82)';
      ctx.fillRect(x - 30, y - 9, 60, 18);
      ctx.fillStyle = 'rgba(52, 44, 32, 0.92)';
      ctx.fillText(zone.title, x, y + 1);
    }
  }

  // 门/桥/狮/出口：形状区分，不靠颜色。
  for (const marker of ciningMapMarkers(view)) {
    const x = (marker.col + 0.5) * tile;
    const y = (marker.row + 0.5) * tile;
    ctx.fillStyle = marker.open ? '#c9a227' : '#5d4a2e';
    ctx.strokeStyle = marker.open ? 'rgba(255, 224, 130, 0.9)' : 'rgba(60, 48, 32, 0.9)';
    ctx.lineWidth = 1.2;
    if (marker.kind === 'door') {
      ctx.fillRect(x - 4, y - 3, 8, 6);
      ctx.strokeRect(x - 4, y - 3, 8, 6);
      if (!marker.open) {
        ctx.beginPath();
        ctx.moveTo(x, y - 3);
        ctx.lineTo(x, y + 3);
        ctx.stroke();
      }
    } else if (marker.kind === 'bridge') {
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
      ctx.beginPath();
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x + 3.4, y);
      ctx.lineTo(x, y + 4);
      ctx.lineTo(x - 3.4, y);
      ctx.closePath();
      ctx.fill();
    } else {
      // 出口：向上的箭头
      ctx.beginPath();
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x + 4.8, y + 2);
      ctx.lineTo(x + 1.6, y + 2);
      ctx.lineTo(x + 1.6, y + 5);
      ctx.lineTo(x - 1.6, y + 5);
      ctx.lineTo(x - 1.6, y + 2);
      ctx.lineTo(x - 4.8, y + 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 玩家：金色圆点 + 朝向扇形。
  const px = (view.player.x / room.tileSize) * tile;
  const py = (view.player.y / room.tileSize) * tile;
  const angle = ciningMapFacingWedge(view.facing);
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.arc(px, py, 11, angle - 0.42, angle + 0.42);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 209, 102, 0.55)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px, py, 7, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(52, 44, 32, 0.75)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px, py, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd166';
  ctx.fill();

  ctx.strokeStyle = 'rgba(52, 44, 32, 0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  canvas.refresh();
  return key;
}

/**
 * 屏幕地图覆盖层：遮罩 + 地图图 + 标题 + 提示。
 *
 * 关闭由场景统一接线（任意 pointerdown / 返回键），这里只负责建与销毁；
 * 这样「点任意处关闭」和地图里的教程高亮可以共用场景的输入。
 */
export class CiningMapOverlay {
  private readonly container: Phaser.GameObjects.Container;

  constructor(
    scene: Phaser.Scene,
    view: CiningMapView,
    textureKey: string,
    options: { readonly onCloseHint?: string } = {},
  ) {
    const plan = getViewportPlan();
    const width = plan.designWidth;
    const height = plan.designHeight;
    const tile = CINING_MAP_TILE;
    const mapWidth = view.room.size[0] * tile;
    const mapHeight = view.room.size[1] * tile;
    const fit = Math.min(1, (height - 260) / mapHeight, (width - 56) / mapWidth);
    const mapY = height / 2 + 8;

    const container = scene.add.container(0, 0).setScrollFactor(0).setDepth(SCREEN_LAYERS.stamp + 2);
    const scrim = scene.add.rectangle(width / 2, height / 2, width, height, 0x2a2418, 0.9);
    const image = scene.add.image(width / 2, mapY, textureKey).setScale(fit);
    const title = makeSceneText(scene, width / 2, mapY - (mapHeight * fit) / 2 - 30, `${view.room.title} · 地图`, {
      size: 26,
      color: 0xf2efe6,
      originX: 0.5,
      originY: 0.5,
      bold: true,
      stroke: 4,
    });
    const hint = makeSceneText(
      scene,
      width / 2,
      mapY + (mapHeight * fit) / 2 + 26,
      '乳白区域未探索 · 浅色区域已探索 · 金点是你的位置',
      { size: 16, color: 0xcfc6b4, originX: 0.5, originY: 0.5, stroke: 3 },
    );
    const close = makeSceneText(
      scene,
      width / 2,
      mapY + (mapHeight * fit) / 2 + 58,
      options.onCloseHint ?? '点任意处关闭',
      { size: 18, color: 0xffd166, originX: 0.5, originY: 0.5, stroke: 3 },
    );
    for (const child of [scrim, image, title, hint, close]) child.setScrollFactor(0);
    container.add([scrim, image, title, hint, close]);
    this.container = container;
  }

  destroy(): void {
    this.container.destroy(true);
  }
}
