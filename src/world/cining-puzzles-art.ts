/**
 * 慈宁宫 C4 机关的程序美术（程序纹理烘焙 + 旧类名薄包装）。
 *
 * 通用机关能力已抽到 `src/explore/features/puzzles/`：
 * - 配色/纹理键：`theme.ts`（本文件继续 re-export `CINING_PUZZLE_COLORS` 等旧名）；
 * - 门/桥/桥座/双闩/铜镜/铜铃锁/漏窗/出口表现：`gate-visual.ts`、`bridge-seat-visual.ts`、
 *   `mirror-door-visual.ts`、`key-door-visual.ts`、`waterway-visual.ts`；
 * - 本文件只保留慈宁宫专用程序纹理的 canvas 烘焙（门叶/铜镜/锁/铜铃/漏窗/狮座/闩/石匾），
 *   并保留全部旧导出名与构造签名（桥面/桥座贴图 key 由本文件注入）。
 */
import Phaser from 'phaser';
import type { MapPoint } from '../map/types';
import { CINING_ASSET_KEYS } from '../assets/keys';
import {
  NEUTRAL_LION_BASE_TEXTURE as KUNNING_NEUTRAL_LION_BASE_TEXTURE,
  PUZZLE_COLORS as CINING_PUZZLE_COLORS,
  PUZZLE_TEXTURES as CINING_PUZZLE_TEXTURES,
} from '../explore/features/puzzles/theme';
import {
  BridgeSeatVisual,
  type BridgeSeatArtSpec,
} from '../explore/features/puzzles/bridge-seat-visual';
import {
  BridgeVisual,
  type BridgeVisualOptions,
} from '../explore/features/puzzles/bridge-seat-visual';
import type { BridgeSpan } from '../explore/features/puzzles/gate-geometry';
import {
  CINING_FLOWER_MISSING_PETAL,
  CINING_FLOWER_PETAL_ANGLES,
} from '../map/core/cining-role-marker';

export {
  CINING_PUZZLE_COLORS,
  CINING_PUZZLE_TEXTURES,
  KUNNING_NEUTRAL_LION_BASE_TEXTURE,
};

/* ------------------------------------------------------------------ *
 * 配色与纹理键（唯一真值在 explore/features/puzzles/theme.ts）
 * ------------------------------------------------------------------ */

type Ctx2D = CanvasRenderingContext2D;

function cssColor(color: number, alpha = 1): string {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function ensureCanvas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (context: Ctx2D, width: number, height: number) => void,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return;
  draw(texture.context, width, height);
  texture.refresh();
  scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
}

function roundRect(
  context: Ctx2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

/* ------------------------------------------------------------------ *
 * 纹理烘焙
 * ------------------------------------------------------------------ */

/** 木门扇：长轴水平、左端是铰点；显示时按门洞长度缩放。 */
function bakeWoodLeaf(context: Ctx2D, width: number, height: number): void {
  context.clearRect(0, 0, width, height);
  const hinge = 34;
  const face = width - hinge - 6;

  // 落在地面上的暗边（不是矩形边框，只是门扇自身的厚度）
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.woodDeep, 0.9);
  roundRect(context, hinge - 4, 6, face + 4, height - 12, 7);
  context.fill();

  const wood = context.createLinearGradient(0, 0, 0, height);
  wood.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.woodLight, 1));
  wood.addColorStop(0.24, cssColor(CINING_PUZZLE_COLORS.wood, 1));
  wood.addColorStop(0.78, cssColor(CINING_PUZZLE_COLORS.woodDark, 1));
  wood.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.woodDeep, 1));
  context.fillStyle = wood;
  roundRect(context, hinge + 2, 8, face, height - 16, 5);
  context.fill();

  // 木纹：几条略弯的深线
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.woodDeep, 0.4);
  context.lineWidth = 2;
  for (let i = 1; i <= 4; i += 1) {
    const y = 8 + ((height - 16) * i) / 5;
    context.beginPath();
    context.moveTo(hinge + 10, y);
    context.bezierCurveTo(width * 0.4, y - 4, width * 0.72, y + 5, width - 10, y - 1);
    context.stroke();
  }

  // 门板分缝
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.woodDeep, 0.62);
  context.lineWidth = 2;
  for (const ratio of [0.33, 0.66]) {
    const x = hinge + face * ratio;
    context.beginPath();
    context.moveTo(x, 10);
    context.lineTo(x, height - 10);
    context.stroke();
  }

  // 鎏金门钉：两排
  for (let row = 0; row < 2; row += 1) {
    const y = 24 + row * (height - 48);
    for (let col = 0; col < 4; col += 1) {
      const x = hinge + 26 + col * ((face - 52) / 3);
      context.fillStyle = cssColor(CINING_PUZZLE_COLORS.goldDeep, 0.95);
      context.beginPath();
      context.arc(x, y + 2.5, 7, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = cssColor(CINING_PUZZLE_COLORS.gold, 1);
      context.beginPath();
      context.arc(x, y, 6, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = cssColor(0xfff0c8, 0.8);
      context.beginPath();
      context.arc(x - 1.5, y - 1.5, 2, 0, Math.PI * 2);
      context.fill();
    }
  }

  // 中部雕花板：只刻线，不写字
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.goldDeep, 0.75);
  context.lineWidth = 2;
  roundRect(context, hinge + face * 0.46, height * 0.28, face * 0.34, height * 0.44, 4);
  context.stroke();
  context.beginPath();
  context.arc(hinge + face * 0.63, height / 2, height * 0.14, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.arc(hinge + face * 0.63, height / 2, height * 0.07, 0, Math.PI * 2);
  context.stroke();

  // 铰链与门轴
  const metal = context.createLinearGradient(hinge - 12, 0, hinge + 18, 0);
  metal.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 1));
  metal.addColorStop(0.5, cssColor(CINING_PUZZLE_COLORS.bronze, 1));
  metal.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 1));
  context.fillStyle = metal;
  roundRect(context, hinge - 14, height * 0.16, 24, height * 0.68, 5);
  context.fill();
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.bronzeLight, 0.9);
  for (const y of [height * 0.26, height * 0.5, height * 0.74]) {
    context.beginPath();
    context.arc(hinge - 2, y, 3, 0, Math.PI * 2);
    context.fill();
  }

  // 左上受光、右下压暗
  context.strokeStyle = cssColor(0xfff4dc, 0.28);
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(hinge + 8, 12);
  context.lineTo(width - 12, 12);
  context.stroke();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.woodDeep, 0.65);
  context.beginPath();
  context.moveTo(hinge + 8, height - 12);
  context.lineTo(width - 12, height - 12);
  context.stroke();
}

/** 石门扇（北拱门/坤宁宫门）：灰石面、云纹刻线、缺角。 */
function bakeStoneLeaf(context: Ctx2D, width: number, height: number): void {
  context.clearRect(0, 0, width, height);
  const hinge = 34;
  const face = width - hinge - 6;
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.9);
  roundRect(context, hinge - 4, 6, face + 4, height - 12, 6);
  context.fill();

  const stone = context.createLinearGradient(0, 0, 0, height);
  stone.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.stoneHigh, 1));
  stone.addColorStop(0.35, cssColor(CINING_PUZZLE_COLORS.stoneLight, 1));
  stone.addColorStop(0.78, cssColor(CINING_PUZZLE_COLORS.stone, 1));
  stone.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.stoneDark, 1));
  context.fillStyle = stone;
  roundRect(context, hinge + 2, 8, face, height - 16, 4);
  context.fill();

  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.5);
  context.lineWidth = 2;
  for (const ratio of [0.3, 0.62]) {
    const x = hinge + face * ratio;
    context.beginPath();
    context.moveTo(x, 10);
    context.lineTo(x + 4, height - 10);
    context.stroke();
  }

  // 云纹：三组卷线
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneHigh, 0.5);
  context.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    const x = hinge + face * (0.22 + i * 0.24);
    context.beginPath();
    context.arc(x, height * 0.5, height * 0.16, -Math.PI * 0.7, Math.PI * 0.7);
    context.stroke();
    context.beginPath();
    context.arc(x + 8, height * 0.5, height * 0.09, Math.PI * 0.4, Math.PI * 1.8);
    context.stroke();
  }

  // 裂纹
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.5);
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(hinge + face * 0.5, 14);
  context.lineTo(hinge + face * 0.56, height * 0.4);
  context.lineTo(hinge + face * 0.48, height * 0.62);
  context.lineTo(hinge + face * 0.55, height - 14);
  context.stroke();
}

function bakeMirror(context: Ctx2D, size: number): void {
  context.clearRect(0, 0, size, size);
  const c = size / 2;
  const outer = size * 0.46;

  // 外圈铜框
  const bronze = context.createLinearGradient(0, 0, size, size);
  bronze.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.bronzeLight, 1));
  bronze.addColorStop(0.42, cssColor(CINING_PUZZLE_COLORS.bronze, 1));
  bronze.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 1));
  context.fillStyle = bronze;
  context.beginPath();
  context.arc(c, c, outer, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.patina, 0.55);
  context.beginPath();
  context.arc(c, c, outer * 0.92, Math.PI * 0.1, Math.PI * 0.72);
  context.arc(c, c, outer * 0.86, Math.PI * 0.72, Math.PI * 0.1, true);
  context.closePath();
  context.fill();

  // 镜面（偏青的暗铜）
  const glass = context.createRadialGradient(c * 0.8, c * 0.72, 8, c, c, outer * 0.82);
  glass.addColorStop(0, cssColor(0x9fb9b4, 0.95));
  glass.addColorStop(0.55, cssColor(0x6d8f8b, 0.95));
  glass.addColorStop(1, cssColor(0x2d4646, 1));
  context.fillStyle = glass;
  context.beginPath();
  context.arc(c, c, outer * 0.8, 0, Math.PI * 2);
  context.fill();

  // 五瓣花刻纹：右上缺一瓣（只留很淡的刻线）。
  // 角度表与缺口索引和掌花太监腰侧坠子是同一份（`map/core/cining-role-marker.ts`），
  // 改任何一边都会同时改到镜上的花纹与敌人身上的记号。
  const petalRadius = outer * 0.46;
  const petalW = outer * 0.28;
  const petalH = outer * 0.4;
  CINING_FLOWER_PETAL_ANGLES.forEach((angle, index) => {
    const px = c + Math.cos(angle) * petalRadius;
    const py = c + Math.sin(angle) * petalRadius;
    context.save();
    context.translate(px, py);
    context.rotate(angle + Math.PI / 2);
    context.beginPath();
    context.ellipse(0, 0, petalW * 0.5, petalH * 0.5, 0, 0, Math.PI * 2);
    if (index === CINING_FLOWER_MISSING_PETAL) {
      context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeLight, 0.42);
      context.lineWidth = 2;
      context.stroke();
    } else {
      context.fillStyle = cssColor(CINING_PUZZLE_COLORS.patina, 0.65);
      context.fill();
      context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.8);
      context.lineWidth = 2;
      context.stroke();
      context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeLight, 0.55);
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(0, -petalH * 0.3);
      context.lineTo(0, petalH * 0.3);
      context.stroke();
    }
    context.restore();
  });

  // 花心
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.9);
  context.beginPath();
  context.arc(c, c, outer * 0.14, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeLight, 0.8);
  context.lineWidth = 2;
  context.beginPath();
  context.arc(c, c, outer * 0.1, 0, Math.PI * 2);
  context.stroke();

  // 外圈刻线
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeLight, 0.72);
  context.lineWidth = 3;
  context.beginPath();
  context.arc(c, c, outer * 0.89, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.8);
  context.lineWidth = 2;
  context.beginPath();
  context.arc(c, c, outer * 0.97, 0, Math.PI * 2);
  context.stroke();
}

function bakeMirrorPetal(context: Ctx2D, width: number, height: number): void {
  context.clearRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height / 2;
  const grad = context.createLinearGradient(cx, 0, cx, height);
  grad.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.bronzeLight, 1));
  grad.addColorStop(0.55, cssColor(CINING_PUZZLE_COLORS.bronze, 1));
  grad.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 1));
  context.fillStyle = grad;
  context.beginPath();
  context.ellipse(cx, cy, width * 0.34, height * 0.46, 0, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeLight, 0.95);
  context.lineWidth = 2.5;
  context.beginPath();
  context.ellipse(cx, cy, width * 0.34, height * 0.46, 0, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.5);
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(cx, height * 0.12);
  context.lineTo(cx, height * 0.88);
  context.stroke();
}

function bakeLock(context: Ctx2D, width: number, height: number): void {
  context.clearRect(0, 0, width, height);
  const pad = width * 0.08;
  const bronze = context.createLinearGradient(0, 0, width, height);
  bronze.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.bronzeLight, 1));
  bronze.addColorStop(0.45, cssColor(CINING_PUZZLE_COLORS.bronze, 1));
  bronze.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 1));
  context.fillStyle = bronze;
  roundRect(context, pad, pad, width - pad * 2, height - pad * 2, 12);
  context.fill();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.9);
  context.lineWidth = 3;
  roundRect(context, pad + 3, pad + 3, width - pad * 2 - 6, height - pad * 2 - 6, 10);
  context.stroke();

  // 铆钉
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.9);
  const rivets: readonly (readonly [number, number])[] = [
    [pad + 12, pad + 12],
    [width - pad - 12, pad + 12],
    [pad + 12, height - pad - 12],
    [width - pad - 12, height - pad - 12],
  ];
  for (const [x, y] of rivets) {
    context.beginPath();
    context.arc(x, y, 4, 0, Math.PI * 2);
    context.fill();
  }

  // 双齿锁孔：上圆 + 下竖槽 + 两道齿
  const kx = width / 2;
  const ky = height * 0.4;
  context.fillStyle = cssColor(0x101314, 0.95);
  context.beginPath();
  context.arc(kx, ky, width * 0.12, 0, Math.PI * 2);
  context.fill();
  context.fillRect(kx - width * 0.045, ky, width * 0.09, height * 0.24);
  context.fillRect(kx - width * 0.045, ky + height * 0.1, width * 0.18, height * 0.052);
  context.fillRect(kx - width * 0.045, ky + height * 0.17, width * 0.18, height * 0.052);
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeLight, 0.8);
  context.lineWidth = 2;
  context.beginPath();
  context.arc(kx, ky, width * 0.12, 0, Math.PI * 2);
  context.stroke();
}

function bakeKey(context: Ctx2D, width: number, height: number): void {
  context.clearRect(0, 0, width, height);
  const cy = height / 2;
  const bronze = context.createLinearGradient(0, 0, 0, height);
  bronze.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.bronzeLight, 1));
  bronze.addColorStop(0.6, cssColor(CINING_PUZZLE_COLORS.bronze, 1));
  bronze.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 1));
  context.strokeStyle = bronze;
  context.lineWidth = 8;
  context.beginPath();
  context.moveTo(width * 0.22, cy);
  context.lineTo(width * 0.88, cy);
  context.stroke();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.85);
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(width * 0.28, cy - 2);
  context.lineTo(width * 0.86, cy - 2);
  context.stroke();
  // 双齿
  context.fillStyle = bronze;
  context.fillRect(width * 0.76, cy, width * 0.08, height * 0.22);
  context.fillRect(width * 0.66, cy, width * 0.08, height * 0.17);
  // 钥匙环
  context.strokeStyle = bronze;
  context.lineWidth = 7;
  context.beginPath();
  context.arc(width * 0.17, cy, height * 0.2, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.8);
  context.lineWidth = 2;
  context.beginPath();
  context.arc(width * 0.17, cy, height * 0.2, 0, Math.PI * 2);
  context.stroke();
}

function bakeBell(context: Ctx2D, size: number): void {
  context.clearRect(0, 0, size, size);
  const cx = size / 2;
  const top = size * 0.16;
  const bottom = size * 0.82;
  const bronze = context.createLinearGradient(size * 0.2, 0, size * 0.8, size);
  bronze.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.bronzeLight, 1));
  bronze.addColorStop(0.48, cssColor(CINING_PUZZLE_COLORS.bronze, 1));
  bronze.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 1));
  context.fillStyle = bronze;
  context.beginPath();
  context.moveTo(cx - size * 0.12, top);
  context.bezierCurveTo(cx - size * 0.34, top + size * 0.18, cx - size * 0.36, bottom - size * 0.1, cx - size * 0.4, bottom);
  context.quadraticCurveTo(cx, bottom + size * 0.08, cx + size * 0.4, bottom);
  context.bezierCurveTo(cx + size * 0.36, bottom - size * 0.1, cx + size * 0.34, top + size * 0.18, cx + size * 0.12, top);
  context.closePath();
  context.fill();
  // 钟腰与钟口的两道箍
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.8);
  context.lineWidth = 3;
  context.beginPath();
  context.ellipse(cx, bottom - size * 0.02, size * 0.4, size * 0.06, 0, 0, Math.PI);
  context.stroke();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeLight, 0.7);
  context.lineWidth = 2;
  context.beginPath();
  context.ellipse(cx, top + size * 0.1, size * 0.15, size * 0.04, 0, 0, Math.PI * 2);
  context.stroke();
  // 钟纽
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.95);
  context.lineWidth = 5;
  context.beginPath();
  context.arc(cx, top - size * 0.02, size * 0.09, Math.PI, Math.PI * 2);
  context.stroke();
  // 钟舌
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.95);
  context.beginPath();
  context.arc(cx, bottom - size * 0.03, size * 0.05, 0, Math.PI * 2);
  context.fill();
}

function bakeEchoWindow(context: Ctx2D, size: number): void {
  context.clearRect(0, 0, size, size);
  const pad = size * 0.08;
  // 石框
  const frame = context.createLinearGradient(0, 0, size, size);
  frame.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.stoneHigh, 1));
  frame.addColorStop(0.5, cssColor(CINING_PUZZLE_COLORS.stone, 1));
  frame.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.stoneDeep, 1));
  context.fillStyle = frame;
  roundRect(context, pad, pad, size - pad * 2, size - pad * 2, 10);
  context.fill();
  context.fillStyle = cssColor(0x1c2729, 0.94);
  roundRect(context, pad + size * 0.08, pad + size * 0.08, size - pad * 2 - size * 0.16, size - pad * 2 - size * 0.16, 4);
  context.fill();
  // 菱形漏窗格
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneLight, 0.9);
  context.lineWidth = 4;
  const inner = size - pad * 2 - size * 0.16;
  const left = pad + size * 0.08;
  const top = pad + size * 0.08;
  for (let i = 0; i <= 4; i += 1) {
    const t = i / 4;
    context.beginPath();
    context.moveTo(left + inner * t, top);
    context.lineTo(left + inner * (1 - t), top + inner);
    context.moveTo(left + inner * t, top + inner);
    context.lineTo(left + inner * (1 - t), top);
    context.stroke();
  }
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.7);
  context.lineWidth = 2;
  roundRect(context, left, top, inner, inner, 4);
  context.stroke();
}

function bakeEchoGlow(context: Ctx2D, size: number): void {
  context.clearRect(0, 0, size, size);
  const c = size / 2;
  const glow = context.createRadialGradient(c, c, 2, c, c, c);
  glow.addColorStop(0, 'rgba(255, 236, 190, 1)');
  glow.addColorStop(0.28, 'rgba(255, 219, 150, 0.72)');
  glow.addColorStop(0.62, 'rgba(255, 201, 120, 0.26)');
  glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, size, size);
}

/**
 * 狮座：暖汉白玉八角须弥座。
 * 旧版是冷灰分级八角台 + 粗金属感水槽，实机看像机械底座；现改为
 * 石质倒角、交叠八角星、十六瓣莲纹、青铜嵌线与莲子水槽。
 * 朝北仍画「正解深槽」，运行时按目标方向旋转整张图。
 */
function bakeLionBase(context: Ctx2D, size: number, neutralGrooves = false): void {
  context.clearRect(0, 0, size, size);
  const c = size / 2;
  const octPath = (radius: number, offset = Math.PI / 8): void => {
    context.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const angle = (Math.PI / 4) * i + offset;
      const x = c + Math.cos(angle) * radius;
      const y = c + Math.sin(angle) * radius;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
  };
  const discPath = (radius: number): void => {
    context.beginPath();
    context.arc(c, c, radius, 0, Math.PI * 2);
  };

  // 落影、暗边、受光石盘
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.shadow, 0.26);
  octPath(size * 0.49);
  context.fill();
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 1);
  octPath(size * 0.468);
  context.fill();
  const rim = context.createLinearGradient(0, size * 0.04, size * 0.42, size * 0.98);
  rim.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.stoneHigh, 1));
  rim.addColorStop(0.46, cssColor(CINING_PUZZLE_COLORS.stoneLight, 1));
  rim.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.stone, 1));
  context.fillStyle = rim;
  octPath(size * 0.445);
  context.fill();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneHigh, 0.72);
  context.lineWidth = 4;
  octPath(size * 0.445);
  context.stroke();

  // 反向八角形成压叠星纹；金线只做细嵌边，不做黑色粗槽
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneDark, 0.7);
  octPath(size * 0.402, 0);
  context.fill();
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneLight, 0.98);
  octPath(size * 0.376);
  context.fill();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.goldDeep, 0.58);
  context.lineWidth = 3;
  octPath(size * 0.402);
  context.stroke();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.gold, 0.46);
  context.lineWidth = 1.5;
  octPath(size * 0.392);
  context.stroke();

  // 内盘
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.stone, 1);
  octPath(size * 0.34);
  context.fill();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.56);
  context.lineWidth = 3;
  octPath(size * 0.34);
  context.stroke();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.32);
  context.lineWidth = 2;
  for (let i = 0; i < 8; i += 1) {
    const angle = (Math.PI / 4) * i + Math.PI / 8;
    context.beginPath();
    context.moveTo(c + Math.cos(angle) * size * 0.34, c + Math.sin(angle) * size * 0.34);
    context.lineTo(c + Math.cos(angle) * size * 0.376, c + Math.sin(angle) * size * 0.376);
    context.stroke();
  }

  // 莲瓣一圈：16 瓣，瓣内有叶脉高光
  for (let i = 0; i < 16; i += 1) {
    const angle = (Math.PI * 2 * i) / 16 - Math.PI / 2;
    context.save();
    context.translate(c + Math.cos(angle) * size * 0.274, c + Math.sin(angle) * size * 0.274);
    context.rotate(angle + Math.PI / 2);
    context.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneHigh, 0.78);
    context.beginPath();
    context.ellipse(0, 0, size * 0.037, size * 0.073, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.44);
    context.lineWidth = 2;
    context.stroke();
    context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneHigh, 0.86);
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(0, -size * 0.046);
    context.lineTo(0, size * 0.028);
    context.stroke();
    context.restore();
  }

  // 中心石鼓
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneLight, 1);
  discPath(size * 0.155);
  context.fill();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.6);
  context.lineWidth = 3;
  discPath(size * 0.155);
  context.stroke();
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.stone, 0.86);
  discPath(size * 0.124);
  context.fill();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneHigh, 0.6);
  context.lineWidth = 2;
  discPath(size * 0.12);
  context.stroke();

  // 四向石槽：北向为正解深槽（青水、金边、三枚金莲子），其余为浅干槽
  // `neutralGrooves=true`（坤宁宫可选）：四向全画同一种浅干石槽，90° 旋转对称、不泄正解方向。
  for (let k = 0; k < 4; k += 1) {
    const deep = k === 0 && !neutralGrooves;
    context.save();
    context.translate(c, c);
    context.rotate((k * Math.PI) / 2);
    if (deep) {
      context.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneHigh, 0.98);
      roundRect(context, -size * 0.09, -size * 0.47, size * 0.18, size * 0.345, 11);
      context.fill();
      context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.7);
      context.lineWidth = 3;
      roundRect(context, -size * 0.09, -size * 0.47, size * 0.18, size * 0.345, 11);
      context.stroke();
      context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.gold, 0.74);
      context.lineWidth = 2;
      roundRect(context, -size * 0.068, -size * 0.45, size * 0.136, size * 0.304, 9);
      context.stroke();
      context.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.96);
      roundRect(context, -size * 0.048, -size * 0.434, size * 0.096, size * 0.28, 7);
      context.fill();
      const groove = context.createLinearGradient(0, -size * 0.43, 0, -size * 0.15);
      groove.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.waterLight, 1));
      groove.addColorStop(0.55, cssColor(CINING_PUZZLE_COLORS.water, 1));
      groove.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.waterDeep, 1));
      context.fillStyle = groove;
      roundRect(context, -size * 0.034, -size * 0.423, size * 0.068, size * 0.254, 6);
      context.fill();
      for (let i = 0; i < 3; i += 1) {
        const y = -size * (0.392 - i * 0.078);
        context.fillStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.92);
        context.beginPath();
        context.arc(0, y + 1.4, size * 0.02, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = cssColor(CINING_PUZZLE_COLORS.bronzeLight, 1);
        context.beginPath();
        context.arc(0, y, size * 0.016, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = cssColor(CINING_PUZZLE_COLORS.gold, 0.96);
      context.beginPath();
      context.moveTo(0, -size * 0.488);
      context.lineTo(-size * 0.032, -size * 0.462);
      context.lineTo(size * 0.032, -size * 0.462);
      context.closePath();
      context.fill();
      context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.82);
      context.lineWidth = 2;
      context.stroke();
    } else {
      context.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.7);
      roundRect(context, -size * 0.058, -size * 0.402, size * 0.116, size * 0.18, 9);
      context.fill();
      context.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneDark, 0.92);
      roundRect(context, -size * 0.034, -size * 0.386, size * 0.068, size * 0.148, 7);
      context.fill();
      context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneHigh, 0.46);
      context.lineWidth = 1.5;
      roundRect(context, -size * 0.058, -size * 0.402, size * 0.116, size * 0.18, 9);
      context.stroke();
    }
    context.restore();
  }

  // 低对比苔脚与两道细石裂；不再用青灰大块渐变压成金属底
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneMoss, 0.24);
  context.beginPath();
  context.ellipse(c + size * 0.3, c + size * 0.255, size * 0.072, size * 0.03, 0.7, 0, Math.PI * 2);
  context.ellipse(c - size * 0.305, c + size * 0.285, size * 0.048, size * 0.024, -0.5, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.45);
  context.lineWidth = 2.5;
  context.beginPath();
  context.moveTo(c - size * 0.33, c + size * 0.12);
  context.lineTo(c - size * 0.24, c + size * 0.2);
  context.lineTo(c - size * 0.28, c + size * 0.31);
  context.stroke();
}

function bakeBoltBar(context: Ctx2D, width: number, height: number): void {
  context.clearRect(0, 0, width, height);
  const bronze = context.createLinearGradient(0, 0, 0, height);
  bronze.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.bronzeLight, 1));
  bronze.addColorStop(0.48, cssColor(CINING_PUZZLE_COLORS.bronze, 1));
  bronze.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 1));
  context.fillStyle = bronze;
  roundRect(context, 3, height * 0.2, width - 6, height * 0.6, height * 0.22);
  context.fill();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.9);
  context.lineWidth = 2;
  roundRect(context, 3, height * 0.2, width - 6, height * 0.6, height * 0.22);
  context.stroke();
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.bronzeDeep, 0.8);
  for (let i = 1; i <= 3; i += 1) {
    context.beginPath();
    context.arc((width * i) / 4, height / 2, height * 0.09, 0, Math.PI * 2);
    context.fill();
  }
}

function bakePlaque(context: Ctx2D, width: number, height: number): void {
  context.clearRect(0, 0, width, height);
  const wood = context.createLinearGradient(0, 0, 0, height);
  wood.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.wood, 1));
  wood.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.woodDeep, 1));
  context.fillStyle = wood;
  roundRect(context, 3, 3, width - 6, height - 6, 6);
  context.fill();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.gold, 0.9);
  context.lineWidth = 3;
  roundRect(context, 9, 9, width - 18, height - 18, 4);
  context.stroke();
  // 凹刻的框，不写字
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.goldDeep, 0.8);
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(width * 0.2, height * 0.3);
  context.lineTo(width * 0.8, height * 0.3);
  context.moveTo(width * 0.2, height * 0.5);
  context.lineTo(width * 0.8, height * 0.5);
  context.stroke();
}

/** 一次性把所有程序纹理烘进 Phaser 缓存（重复调用安全）。 */
export function ensureCiningPuzzleTextures(scene: Phaser.Scene): void {
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.gateWoodLeaf, 320, 96, bakeWoodLeaf);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.gateStoneLeaf, 320, 96, bakeStoneLeaf);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.mirror, 256, 256, bakeMirror);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.mirrorPetal, 72, 96, bakeMirrorPetal);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.lock, 180, 220, bakeLock);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.key, 160, 72, bakeKey);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.bell, 128, 128, bakeBell);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.echoWindow, 220, 220, bakeEchoWindow);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.echoGlow, 256, 256, bakeEchoGlow);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.lionBase, 300, 300, (context, w) => bakeLionBase(context, w));
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.boltBar, 256, 56, bakeBoltBar);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.plaque, 240, 92, bakePlaque);
}

/** 生成（幂等）并返回坤宁宫中性狮座纹理 key；不触碰慈宁宫 `lionBase` 纹理。 */
export function ensureKunningNeutralLionBaseTexture(scene: Phaser.Scene): string {
  ensureCanvas(scene, KUNNING_NEUTRAL_LION_BASE_TEXTURE, 300, 300, (context, w) => bakeLionBase(context, w, true));
  return KUNNING_NEUTRAL_LION_BASE_TEXTURE;
}


/* ------------------------------------------------------------------ *
 * 旧视觉类名（通用实现在 explore/features/puzzles/*-visual.ts）
 * ------------------------------------------------------------------ */

export {
  GateVisual as CiningGateVisual,
  ExitGateVisual as CiningExitVisual,
} from '../explore/features/puzzles/gate-visual';
export type { GateVisualOptions as CiningGateOptions } from '../explore/features/puzzles/gate-visual';
export {
  DoubleBoltsVisual as CiningDoubleBoltsVisual,
} from '../explore/features/puzzles/bridge-seat-visual';
export {
  MirrorVisual as CiningMirrorVisual,
  EchoWindowVisual as CiningEchoWindowVisual,
} from '../explore/features/puzzles/mirror-door-visual';
export {
  LockVisual as CiningLockVisual,
} from '../explore/features/puzzles/key-door-visual';
export {
  WaterwayVisual as CiningWaterways,
} from '../explore/features/puzzles/waterway-visual';
export type { WaterwayLayoutLike as CiningLionWaterLayout } from '../explore/features/puzzles/waterway-visual';

/** 慈宁宫半桥视觉：桥面贴图固定走 `CINING_ASSET_KEYS.map.puzzle.bridge`（1344×576 = 7×3 格 2×）。 */
export interface CiningBridgeVisualOptions {
  readonly scene: Phaser.Scene;
  readonly bridge: BridgeSpan;
  readonly tileSize: number;
  readonly origin: MapPoint;
  readonly surfaceY: number;
  readonly keySuffix: 'west' | 'east';
}

export class CiningBridgeVisual extends BridgeVisual {
  constructor(options: CiningBridgeVisualOptions) {
    super({
      ...(options as Omit<BridgeVisualOptions, 'deckTexture'>),
      deckTexture: CINING_ASSET_KEYS.map.puzzle.bridge,
    });
  }
}

/**
 * 桥座饰件的素材与摆放参数（2026-12-20 机关美化，Seedream 5.5 原生 Alpha 入库贴图）。
 * 西 = 汉白玉须弥座 + 石雕莲花按键（`stoneSeat`）；东 = 须弥座 + 朱漆钟架青铜古钟（`bellSeat`）。
 */
export type CiningBridgeSeatArt = BridgeSeatArtSpec;

export const CINING_BRIDGE_SEAT_ART: Record<'west' | 'east', CiningBridgeSeatArt> = {
  west: {
    key: CINING_ASSET_KEYS.map.puzzle.stoneSeat,
    aspect: 504 / 448,
    heightRatio: 1.06,
    footOffsetRatio: 0.3,
    glowHeightRatio: 0.52,
    glowSizeRatio: 1.22,
    tint: 0xdff4ff,
  },
  east: {
    key: CINING_ASSET_KEYS.map.puzzle.bellSeat,
    aspect: 400 / 512,
    heightRatio: 1.72,
    footOffsetRatio: 0.36,
    glowHeightRatio: 0.58,
    glowSizeRatio: 1.05,
    tint: 0xffe6ad,
  },
};

/** 桥座立物：西 = 石莲（可按下），东 = 铜钟（可摇响）；艺术参数见 CINING_BRIDGE_SEAT_ART。 */
export class CiningBridgeSeatVisual extends BridgeSeatVisual {
  constructor(options: {
    readonly scene: Phaser.Scene;
    readonly at: MapPoint;
    readonly side: 'west' | 'east';
    readonly scale: number;
  }) {
    super({ ...options, art: CINING_BRIDGE_SEAT_ART[options.side] });
  }
}
