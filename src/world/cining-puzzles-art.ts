/**
 * 慈宁宫 C4 机关的程序美术（门扇 / 铜镜 / 锁 / 桥 / 石狮 / 水流 / 漏窗）。
 *
 * 本文件只画「会随机关状态变化」的物件，静态池水、岸线、宫墙与地面由 C6 的
 * `cining-garden.ts` 负责。石狮基座与水路留在这里；`cining-lion-art.ts`
 * 用转圈图集表现狮身朝向。其余图形由 canvas 纹理 + Graphics 生成，不写文字贴图。
 *
 * 约定：
 * - 设计尺寸都从 `tileSize`（慈宁宫 96）派生，桥/门/狮按格取中心，换地图不用改常量；
 * - 门的「开」是门扇绕铰点旋转 90°，不是把门扇藏起来；
 * - `reduced` 时所有 tween 直接落终值，水流保留静态水线（解谜信息不丢）。
 */
import Phaser from 'phaser';
import type { MapPoint } from '../map/types';
import { LAYERS } from '../render/layers';
import {
  ciningBridgeVisualState,
  type CiningBridgeSpan,
  type CiningGateOpening,
} from '../map/core/cining-puzzle';
import {
  CINING_FLOWER_MISSING_PETAL,
  CINING_FLOWER_PETAL_ANGLES,
} from '../map/core/cining-role-marker';

/* ------------------------------------------------------------------ *
 * 配色与纹理键
 * ------------------------------------------------------------------ */

export const CINING_PUZZLE_COLORS = {
  // 暖汉白玉 / 青石：与宫苑地砖、白石池沿同一色系，避免冷灰金属感
  stoneDeep: 0x4b4337,
  stoneDark: 0x6d604e,
  stone: 0x998a71,
  stoneLight: 0xbeaf94,
  stoneHigh: 0xdfd1b2,
  stoneMoss: 0x74815d,
  woodDeep: 0x4d1e1b,
  woodDark: 0x6f2a24,
  wood: 0x8f3a30,
  woodLight: 0xb65b45,
  gold: 0xd8b26a,
  goldDeep: 0x8f6b2f,
  bronzeDeep: 0x5f441f,
  bronze: 0xa47c38,
  bronzeLight: 0xe2c17c,
  patina: 0x5d8274,
  waterDeep: 0x2d6873,
  water: 0x4f9aa0,
  waterLight: 0x9ed7d6,
  waterFoam: 0xe6f6f3,
  lotus: 0xe4b6c4,
  shadow: 0x10151a,
} as const;

export const CINING_PUZZLE_TEXTURES = {
  gateWoodLeaf: '__avm.cining.c4.gate.wood',
  gateStoneLeaf: '__avm.cining.c4.gate.stone',
  mirror: '__avm.cining.c4.mirror',
  mirrorPetal: '__avm.cining.c4.mirror.petal',
  lock: '__avm.cining.c4.lock',
  key: '__avm.cining.c4.key',
  bell: '__avm.cining.c4.bell',
  stoneFlower: '__avm.cining.c4.stone.flower',
  echoWindow: '__avm.cining.c4.echo.window',
  echoGlow: '__avm.cining.c4.echo.glow',
  lionBase: '__avm.cining.c4.lion.base',
  boltBar: '__avm.cining.c4.bolt.bar',
  plaque: '__avm.cining.c4.plaque',
} as const;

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

function bakeStoneFlower(context: Ctx2D, size: number): void {
  context.clearRect(0, 0, size, size);
  const c = size / 2;
  const stone = context.createLinearGradient(0, 0, size, size);
  stone.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.stoneHigh, 1));
  stone.addColorStop(0.5, cssColor(CINING_PUZZLE_COLORS.stoneLight, 1));
  stone.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.stoneDark, 1));
  const petals = 5;
  for (let i = 0; i < petals; i += 1) {
    const angle = (Math.PI * 2 * i) / petals - Math.PI / 2;
    context.save();
    context.translate(c + Math.cos(angle) * size * 0.19, c + Math.sin(angle) * size * 0.19);
    context.rotate(angle + Math.PI / 2);
    context.fillStyle = stone;
    context.beginPath();
    context.ellipse(0, 0, size * 0.15, size * 0.22, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.7);
    context.lineWidth = 2;
    context.stroke();
    context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneHigh, 0.8);
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(0, -size * 0.1);
    context.lineTo(0, size * 0.12);
    context.stroke();
    context.restore();
  }
  context.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneDark, 1);
  context.beginPath();
  context.arc(c, c, size * 0.13, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneHigh, 0.8);
  context.lineWidth = 2;
  context.beginPath();
  context.arc(c, c, size * 0.13, 0, Math.PI * 2);
  context.stroke();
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
function bakeLionBase(context: Ctx2D, size: number): void {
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
  for (let k = 0; k < 4; k += 1) {
    const deep = k === 0;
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
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.stoneFlower, 160, 160, bakeStoneFlower);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.echoWindow, 220, 220, bakeEchoWindow);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.echoGlow, 256, 256, bakeEchoGlow);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.lionBase, 300, 300, bakeLionBase);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.boltBar, 256, 56, bakeBoltBar);
  ensureCanvas(scene, CINING_PUZZLE_TEXTURES.plaque, 240, 92, bakePlaque);
}

/* ------------------------------------------------------------------ *
 * 视觉件：门
 * ------------------------------------------------------------------ */

export interface CiningGateOptions {
  readonly scene: Phaser.Scene;
  readonly gate: CiningGateOpening;
  readonly center: MapPoint;
  readonly tileSize: number;
  readonly leafTexture: string;
  /** 开门时门扇往哪边倒：竖门用 east/west，横门用 north。 */
  readonly openDirection: 'east' | 'west' | 'north';
  readonly depth?: number;
}

/** 双扇门：门框、门槛、门扇；开 = 两扇绕铰点转 90°。 */
export class CiningGateVisual {
  private readonly scene: Phaser.Scene;
  private readonly leaves: Phaser.GameObjects.Container[] = [];
  private readonly closedAngles: number[] = [];
  private readonly openAngles: number[] = [];
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly shadow: Phaser.GameObjects.Graphics;
  private readonly tweens: Phaser.Tweens.Tween[] = [];
  private open = false;

  constructor(options: CiningGateOptions) {
    const { scene, gate, center, tileSize, leafTexture } = options;
    this.scene = scene;
    const depth = options.depth ?? LAYERS.props + 2;
    const opening = gate.widthCells * tileSize;
    const leafLength = opening / 2;
    const thickness = Math.max(30, tileSize * 0.4);
    const vertical = gate.axis === 'vertical';

    this.shadow = scene.add
      .graphics()
      .setDepth(LAYERS.props)
      .fillStyle(CINING_PUZZLE_COLORS.shadow, 0.28)
      .fillRect(
        vertical ? center.x - thickness * 0.7 : center.x - opening / 2,
        vertical ? center.y - opening / 2 : center.y - thickness * 0.7,
        vertical ? thickness * 1.4 : opening,
        vertical ? opening : thickness * 1.4,
      );

    this.frame = scene.add.graphics().setDepth(LAYERS.props + 1);
    this.drawFrame(center, gate, tileSize, thickness);

    const hinges: readonly [MapPoint, number, number][] = vertical
      ? [
          [{ x: center.x, y: center.y - opening / 2 }, Math.PI / 2, 0],
          [{ x: center.x, y: center.y + opening / 2 }, (Math.PI * 3) / 2, 0],
        ]
      : [
          [{ x: center.x - opening / 2, y: center.y }, 0, Math.PI],
          [{ x: center.x + opening / 2, y: center.y }, Math.PI, Math.PI],
        ];

    hinges.forEach(([hinge, closed], index) => {
      const container = scene.add.container(hinge.x, hinge.y).setDepth(depth);
      const image = scene.add
        .image(leafLength / 2, 0, leafTexture)
        .setOrigin(0, 0.5)
        .setDisplaySize(leafLength, thickness);
      if (index === 1 && !vertical) image.setFlipY(true);
      container.add(image);
      container.setRotation(closed);
      this.leaves.push(container);
      this.closedAngles.push(closed);
    });

    if (vertical) {
      const eastOpen = options.openDirection === 'east';
      // 上铰：闭合朝南（π/2）；往东倒 = 0，往西倒 = π。
      this.openAngles.push(eastOpen ? 0 : Math.PI);
      // 下铰：闭合朝北（3π/2）；往东倒 = 2π（多转 90°），往西倒 = π。
      this.openAngles.push(eastOpen ? Math.PI * 2 : Math.PI);
    } else {
      // 横门：左铰闭合朝东（0），右铰闭合朝西（π）；往北倒 = -π/2 与 3π/2。
      this.openAngles.push(-Math.PI / 2);
      this.openAngles.push((Math.PI * 3) / 2);
    }
  }

  private drawFrame(center: MapPoint, gate: CiningGateOpening, tileSize: number, thickness: number): void {
    const g = this.frame;
    const opening = gate.widthCells * tileSize;
    const vertical = gate.axis === 'vertical';
    // 方墩石柱 + 金线方钉：不再用金属圆盘/圆钮，避免门框像杠铃或阀门。
    // alongX=true 表示门洞沿东西展开，两侧的柱墩沿南北略长。
    const drawPier = (x: number, y: number, alongX: boolean): void => {
      const w = alongX ? Math.max(28, thickness * 0.78) : Math.max(34, thickness * 0.94);
      const h = alongX ? Math.max(34, thickness * 0.94) : Math.max(26, thickness * 0.72);
      g.fillStyle(CINING_PUZZLE_COLORS.shadow, 0.28);
      g.fillRoundedRect(x - w / 2 + 2, y - h / 2 + 4, w, h, 6);
      g.fillStyle(CINING_PUZZLE_COLORS.stoneDeep, 1);
      g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 5);
      g.fillStyle(CINING_PUZZLE_COLORS.stone, 1);
      g.fillRoundedRect(x - w / 2 + 2, y - h / 2 + 1, w - 4, h - 5, 4);
      g.fillStyle(CINING_PUZZLE_COLORS.stoneLight, 1);
      g.fillRoundedRect(x - w / 2 + 5, y - h / 2 + 4, w - 10, h - 11, 3);
      g.lineStyle(2, CINING_PUZZLE_COLORS.stoneHigh, 0.78);
      g.strokeRoundedRect(x - w / 2 + 5, y - h / 2 + 4, w - 10, h - 11, 3);
      // 柱头中心嵌一枚菱形铜钉（方钉，与门扇的鎏金门钉同一语汇）
      g.fillStyle(CINING_PUZZLE_COLORS.bronzeDeep, 0.82);
      g.fillTriangle(x, y - 4.5, x + 4.5, y, x, y + 4.5);
      g.fillTriangle(x, y - 4.5, x - 4.5, y, x, y + 4.5);
      g.fillStyle(CINING_PUZZLE_COLORS.gold, 0.95);
      g.fillTriangle(x, y - 2.2, x + 2.2, y, x, y + 2.2);
      g.fillTriangle(x, y - 2.2, x - 2.2, y, x, y + 2.2);
    };
    if (vertical) {
      drawPier(center.x, center.y - opening / 2, false);
      drawPier(center.x, center.y + opening / 2, false);
      // 白石门槛：一条低矮石枕，取代贯穿门洞的细金属杆
      g.fillStyle(CINING_PUZZLE_COLORS.stoneDark, 0.96);
      g.fillRoundedRect(center.x - 6, center.y - opening / 2 + 8, 12, opening - 16, 4);
      g.fillStyle(CINING_PUZZLE_COLORS.stoneLight, 0.95);
      g.fillRoundedRect(center.x - 3, center.y - opening / 2 + 12, 6, opening - 24, 3);
    } else {
      drawPier(center.x - opening / 2, center.y, true);
      drawPier(center.x + opening / 2, center.y, true);
      g.fillStyle(CINING_PUZZLE_COLORS.stoneDark, 0.96);
      g.fillRoundedRect(center.x - opening / 2 + 8, center.y - 6, opening - 16, 12, 4);
      g.fillStyle(CINING_PUZZLE_COLORS.stoneLight, 0.95);
      g.fillRoundedRect(center.x - opening / 2 + 12, center.y - 3, opening - 24, 6, 3);
    }
  }

  get isOpen(): boolean {
    return this.open;
  }

  setOpen(open: boolean, instant = true): void {
    if (this.open === open && !instant) return;
    this.open = open;
    this.leaves.forEach((leaf, index) => {
      const target = open ? this.openAngles[index] ?? 0 : this.closedAngles[index] ?? 0;
      if (instant) {
        leaf.setRotation(target);
        return;
      }
      this.tweens.push(
        this.scene.tweens.add({
          targets: leaf,
          rotation: target,
          duration: 620,
          delay: index * 70,
          ease: 'Cubic.InOut',
        }),
      );
    });
  }

  destroy(): void {
    for (const tween of this.tweens) tween.stop();
    this.tweens.length = 0;
    for (const leaf of this.leaves) leaf.destroy();
    this.leaves.length = 0;
    this.frame.destroy();
    this.shadow.destroy();
  }
}

/* ------------------------------------------------------------------ *
 * 视觉件：半桥（浮出水面）
 * ------------------------------------------------------------------ */

export interface CiningBridgeVisualOptions {
  readonly scene: Phaser.Scene;
  readonly bridge: CiningBridgeSpan;
  readonly tileSize: number;
  readonly origin: { readonly x: number; readonly y: number };
  /** 桥面的「水位」基准 y（设计坐标）；桥板从水下一点点升到这里。 */
  readonly surfaceY: number;
  /** 纹理键后缀（west/east）：同一场景重进时复用缓存，不重复烘焙。 */
  readonly keySuffix: 'west' | 'east';
}

/**
 * 半桥：从 `from`（桥座）铺到 `to`（池心边缘）。
 *
 * 每块桥板独立一张小纹理（石面、边沿、苔线），连同栏杆柱一起装在容器里；
 * 升起时容器从水面下 y+30 浮到 y 并淡入，同时打一层波纹圈；
 * `reduced` 时直接落位，只留静态水面亮边。
 */
export class CiningBridgeVisual {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly foam: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly tileSize: number;
  private readonly fromX: number;
  private readonly toX: number;
  private readonly centerY: number;
  private readonly halfWidth: number;
  private readonly tweens: Phaser.Tweens.Tween[] = [];
  private glowTimer: Phaser.Time.TimerEvent | null = null;
  private raised = false;
  private time = 0;

  constructor(options: CiningBridgeVisualOptions) {
    const { scene, bridge, tileSize, origin } = options;
    this.scene = scene;
    this.tileSize = tileSize;
    const deckKey = `__avm.cining.c4.bridge.deck.${options.keySuffix}`;
    const edgeKey = `__avm.cining.c4.bridge.edge.${options.keySuffix}`;

    const half = bridge.widthCells / 2;
    const a = { x: origin.x + (bridge.from[0] + 0.5) * tileSize, y: origin.y + (bridge.from[1] + 0.5) * tileSize };
    const b = { x: origin.x + (bridge.to[0] + 0.5) * tileSize, y: origin.y + (bridge.to[1] + 0.5) * tileSize };
    this.fromX = a.x;
    this.toX = b.x;
    this.centerY = (a.y + b.y) / 2;
    this.halfWidth = half * tileSize;
    const length = Math.abs(this.toX - this.fromX) + tileSize;
    const deckH = this.halfWidth * 2;

    ensureCanvas(scene, deckKey, 512, 160, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      // 石板桥面（俯视略带侧边）：上亮下暗的灰石
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.stoneHigh, 1));
      grad.addColorStop(0.25, cssColor(CINING_PUZZLE_COLORS.stoneLight, 1));
      grad.addColorStop(0.7, cssColor(CINING_PUZZLE_COLORS.stone, 1));
      grad.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.stoneDark, 1));
      ctx.fillStyle = grad;
      roundRect(ctx, 4, 26, w - 8, h - 44, 6);
      ctx.fill();
      // 石板分缝（纵向）
      ctx.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.55);
      ctx.lineWidth = 2;
      for (let i = 1; i < 10; i += 1) {
        const x = (w * i) / 10;
        ctx.beginPath();
        ctx.moveTo(x, 28);
        ctx.lineTo(x + 2, h - 20);
        ctx.stroke();
      }
      // 横向石缝
      for (const ratio of [0.42, 0.7]) {
        ctx.beginPath();
        ctx.moveTo(6, 26 + (h - 44) * ratio);
        ctx.lineTo(w - 6, 26 + (h - 44) * ratio);
        ctx.stroke();
      }
      // 石纹
      ctx.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneHigh, 0.35);
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 8; i += 1) {
        const x = (w * (i + 0.5)) / 8;
        ctx.beginPath();
        ctx.moveTo(x - 14, h * 0.42);
        ctx.lineTo(x + 12, h * 0.46);
        ctx.stroke();
      }
      // 苔痕
      ctx.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneMoss, 0.25);
      ctx.beginPath();
      ctx.ellipse(w * 0.22, h * 0.78, 36, 8, 0.1, 0, Math.PI * 2);
      ctx.ellipse(w * 0.68, h * 0.34, 28, 6, -0.1, 0, Math.PI * 2);
      ctx.fill();
      // 水渍暗边
      ctx.fillStyle = cssColor(CINING_PUZZLE_COLORS.waterDeep, 0.32);
      roundRect(ctx, 4, h - 30, w - 8, 22, 6);
      ctx.fill();
    });

    ensureCanvas(scene, edgeKey, 320, 48, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      // 栏板：石条 + 望柱
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, cssColor(CINING_PUZZLE_COLORS.stoneHigh, 1));
      grad.addColorStop(0.5, cssColor(CINING_PUZZLE_COLORS.stoneLight, 1));
      grad.addColorStop(1, cssColor(CINING_PUZZLE_COLORS.stoneDark, 1));
      ctx.fillStyle = grad;
      roundRect(ctx, 3, 10, w - 6, h * 0.62, 5);
      ctx.fill();
      ctx.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.75);
      ctx.lineWidth = 2;
      roundRect(ctx, 3, 10, w - 6, h * 0.62, 5);
      ctx.stroke();
      // 镂空栏眼
      ctx.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.72);
      for (let i = 1; i <= 9; i += 1) {
        const x = (w * i) / 10;
        roundRect(ctx, x - 8, 19, 16, 10, 4);
        ctx.fill();
      }
      // 望柱
      for (let i = 0; i <= 2; i += 1) {
        const x = i === 0 ? 12 : i === 1 ? w / 2 : w - 12;
        ctx.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneDark, 1);
        roundRect(ctx, x - 9, 2, 18, h - 6, 5);
        ctx.fill();
        ctx.fillStyle = cssColor(CINING_PUZZLE_COLORS.stoneHigh, 1);
        ctx.beginPath();
        ctx.arc(x, 8, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = cssColor(CINING_PUZZLE_COLORS.stoneDeep, 0.7);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, 8, 8, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    const container = scene.add.container((this.fromX + this.toX) / 2, this.centerY);
    container.setDepth(LAYERS.props + 3);
    const deck = scene.add.image(0, 0, deckKey).setOrigin(0.5, 0.5).setDisplaySize(length, deckH);
    container.add(deck);
    // 两侧栏杆（沿桥长方向铺）
    for (const side of [-1, 1]) {
      const rail = scene.add
        .image(0, side * (deckH / 2 - 10), edgeKey)
        .setOrigin(0.5, 0.5)
        .setDisplaySize(length, 46);
      container.add(rail);
    }
    // 桥头石阶：靠桥座一侧略宽
    const whichLeft = this.fromX < this.toX ? -1 : 1;
    const steps = scene.add.graphics();
    steps.fillStyle(CINING_PUZZLE_COLORS.stoneDark, 0.9);
    steps.fillRect(whichLeft * (length / 2 - 26) - 26, -deckH / 2 - 4, 52, deckH + 8);
    steps.fillStyle(CINING_PUZZLE_COLORS.stoneLight, 0.95);
    steps.fillRect(whichLeft * (length / 2 - 26) - 20, -deckH / 2 + 2, 40, deckH - 4);
    steps.lineStyle(2, CINING_PUZZLE_COLORS.stoneDeep, 0.6);
    for (let i = 1; i < 4; i += 1) {
      const y = -deckH / 2 + (deckH * i) / 4;
      steps.lineBetween(whichLeft * (length / 2 - 26) - 18, y, whichLeft * (length / 2 - 26) + 18, y);
    }
    container.add(steps);

    this.container = container;
    this.foam = scene.add.graphics().setDepth(LAYERS.props + 2).setAlpha(0);
    this.glow = scene.add
      .image((this.fromX + this.toX) / 2, this.centerY, CINING_PUZZLE_TEXTURES.echoGlow)
      .setDepth(LAYERS.props + 1)
      .setDisplaySize(length + tileSize, deckH + tileSize)
      .setAlpha(0)
      .setTint(0xbfeaf2);

    // 构造默认必须是「未升起」档：沉在水下 34px、alpha 0.22，不是亮着的桥面。
    this.setRaisedInstant(false);
  }

  get isRaised(): boolean {
    return this.raised;
  }

  private stopMotion(): void {
    for (const tween of this.tweens) tween.stop();
    this.tweens.length = 0;
    this.glowTimer?.remove(false);
    this.glowTimer = null;
  }

  /**
   * 直接落位（构造默认 / 读档 / 重进 / preview 初始 / 外部状态回滚）：不播动画。
   *
   * `false` = 沉在水下 34px、alpha 0.22、无泡沫无光；`true` = 原位、alpha 1。
   * 取值统一来自 `ciningBridgeVisualState()`，与静态 helper、行为测试同一份真值。
   */
  setRaisedInstant(raised: boolean): void {
    this.stopMotion();
    const visual = ciningBridgeVisualState(raised);
    this.raised = visual.raised;
    this.container.setPosition((this.fromX + this.toX) / 2, this.centerY + visual.sinkPx);
    this.container.setAlpha(visual.alpha);
    this.foam.clear();
    this.foam.setAlpha(0);
    this.glow.setAlpha(0);
  }

  /**
   * 桥座按下：从水下档（沉 34px / alpha 0.22）上浮到水面原位并亮起，同时起泡沫环与金环。
   * `instant`（减弱动效）不位移、不冒泡，直接到升起终态，只留 260ms 的短促静态水光。
   */
  raise(instant: boolean): void {
    if (this.raised) return;
    if (instant) {
      this.setRaisedInstant(true);
      this.glow.setAlpha(0.36);
      this.glowTimer = this.scene.time.delayedCall(260, () => {
        this.glowTimer = null;
        this.glow.setAlpha(0);
      });
      return;
    }
    const lowered = ciningBridgeVisualState(false);
    const raised = ciningBridgeVisualState(true);
    this.raised = true;
    this.stopMotion();
    // 明确从水下档起步：即使容器之前被外部留在亮档，也要完整演一遍上浮。
    this.container.setPosition((this.fromX + this.toX) / 2, this.centerY + lowered.sinkPx);
    this.container.setAlpha(lowered.alpha);
    this.glow.setAlpha(0);
    this.foam.clear();
    this.foam.setAlpha(1);
    this.time = 0;
    this.tweens.push(
      this.scene.tweens.add({
        targets: this.container,
        y: this.centerY + raised.sinkPx,
        alpha: raised.alpha,
        duration: 760,
        ease: 'Cubic.Out',
      }),
    );
    this.tweens.push(
      this.scene.tweens.add({
        targets: this.glow,
        alpha: { from: 0.62, to: 0 },
        duration: 900,
        ease: 'Quad.Out',
      }),
    );
  }

  update(dtMs: number): void {
    if (!this.raised || this.foam.alpha <= 0) return;
    this.time += dtMs;
    const t = Math.min(1, this.time / 900);
    const g = this.foam;
    g.clear();
    const cx = (this.fromX + this.toX) / 2;
    const halfLen = Math.abs(this.toX - this.fromX) / 2 + this.tileSize * 0.6;
    for (let i = 0; i < 3; i += 1) {
      const p = Math.max(0, t - i * 0.16);
      if (p <= 0) continue;
      const grow = 1 - p;
      g.lineStyle(4 * grow + 1, CINING_PUZZLE_COLORS.waterFoam, 0.7 * grow);
      g.strokeRoundedRect(
        cx - halfLen - p * 26,
        this.centerY - this.halfWidth - p * 18,
        (halfLen + p * 26) * 2,
        (this.halfWidth + p * 18) * 2,
        30,
      );
    }
    if (t >= 1) g.setAlpha(0);
  }

  destroy(): void {
    this.stopMotion();
    this.container.destroy();
    this.foam.destroy();
    this.glow.destroy();
  }
}

/* ------------------------------------------------------------------ *
 * 视觉件：石狮（旋转）+ 水槽 + 水流
 * ------------------------------------------------------------------ */

export interface CiningLionWaterLayout {
  /** 四尊基座中心（世界坐标），顺序 NW/NE/SE/SW。 */
  readonly bases: readonly [MapPoint, MapPoint, MapPoint, MapPoint];
  /** 每尊入口槽的起点（从上一尊流来的水落点/石钵），沿基座外侧。 */
  readonly inlets: readonly [MapPoint, MapPoint, MapPoint, MapPoint];
  /** 每尊出口槽的终点（流向下一尊的石钵）。 */
  readonly outlets: readonly [MapPoint, MapPoint, MapPoint, MapPoint];
  /** 每尊石钵（圆槽）的世界坐标。 */
  readonly bowls: readonly [MapPoint, MapPoint, MapPoint, MapPoint];
}

/**
 * 四狮水槽与水流：四段长槽 + 四个石钵 + 逐段流动的水线。
 *
 * 槽体始终可见（石质），只有对准的那一段才亮水；`reduced` 时水线静止。
 * 水槽不是判定的一部分（判定只看 `lions`），它是把判定画出来的唯一视觉。
 */
export class CiningWaterways {
  private readonly channels: Phaser.GameObjects.Graphics;
  private readonly flow: Phaser.GameObjects.Graphics;
  private readonly sparkles: Phaser.GameObjects.Image[] = [];
  private readonly layout: CiningLionWaterLayout;
  private aligned: readonly boolean[] = [false, false, false, false];
  private time = 0;

  constructor(options: {
    readonly scene: Phaser.Scene;
    readonly layout: CiningLionWaterLayout;
    readonly tileSize: number;
  }) {
    this.layout = options.layout;
    this.channels = options.scene.add.graphics().setDepth(LAYERS.props + 4);
    this.flow = options.scene.add.graphics().setDepth(LAYERS.props + 5);
    this.drawChannels();
    for (let i = 0; i < 4; i += 1) {
      const bowl = this.layout.bowls[i]!;
      this.sparkles.push(
        options.scene.add
          .image(bowl.x, bowl.y, CINING_PUZZLE_TEXTURES.echoGlow)
          .setDisplaySize(118, 118)
          .setTint(0xc8f2f4)
          .setAlpha(0)
          .setDepth(LAYERS.props + 3),
      );
    }
  }

  /** 静态槽体：每尊出口 → 下一尊入口的长槽（嵌莲子的石槽）+ 四个石钵。 */
  private drawChannels(): void {
    const g = this.channels;
    g.clear();
    for (let i = 0; i < 4; i += 1) {
      const from = this.layout.outlets[i]!;
      const to = this.layout.inlets[(i + 1) % 4]!;
      const horizontal = Math.abs(to.x - from.x) >= Math.abs(to.y - from.y);
      const x0 = Math.min(from.x, to.x);
      const y0 = Math.min(from.y, to.y);
      const span = horizontal ? Math.abs(to.x - from.x) : Math.abs(to.y - from.y);

      // 地面柔影（偏移 4px），让浅色石槽离开地砖
      g.fillStyle(CINING_PUZZLE_COLORS.shadow, 0.15);
      if (horizontal) g.fillRoundedRect(x0 - 4, y0 - 12 + 4, span + 8, 24, 11);
      else g.fillRoundedRect(x0 - 12 + 4, y0 - 4, 24, span + 8, 11);

      // 石槽厚边与受光面：暖白石槽身、磨圆边、窄阴槽
      g.lineStyle(26, CINING_PUZZLE_COLORS.stoneDeep, 0.9);
      g.lineBetween(from.x, from.y, to.x, to.y);
      g.lineStyle(21, CINING_PUZZLE_COLORS.stoneLight, 1);
      g.lineBetween(from.x, from.y, to.x, to.y);
      g.lineStyle(2, CINING_PUZZLE_COLORS.stoneHigh, 0.82);
      if (horizontal) g.lineBetween(from.x, from.y - 7.5, to.x, to.y - 7.5);
      else g.lineBetween(from.x - 7.5, from.y, to.x - 7.5, to.y);
      // 凹槽内壁：浅槽肩 + 干槽底
      g.lineStyle(12, CINING_PUZZLE_COLORS.stone, 1);
      g.lineBetween(from.x, from.y, to.x, to.y);
      g.lineStyle(8, CINING_PUZZLE_COLORS.stoneDark, 0.92);
      g.lineBetween(from.x, from.y, to.x, to.y);
      // 嵌莲子：低对比金粟，与莲座、金线呼应；不再像白铆钉
      const steps = 6;
      for (let s = 1; s < steps; s += 1) {
        const t = s / steps;
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t;
        g.fillStyle(CINING_PUZZLE_COLORS.bronzeDeep, 0.75);
        g.fillCircle(x + 0.8, y + 1.3, 2.8);
        g.fillStyle(CINING_PUZZLE_COLORS.gold, 0.86);
        g.fillCircle(x, y, 2.1);
      }
      // 石槽分节缝：横跨石沿的短阴刻 + 受光边，打断统一的管状外形
      const seams = Math.max(2, Math.round(span / 58));
      for (let s = 1; s < seams; s += 1) {
        const t = s / seams;
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t;
        if (horizontal) {
          g.lineStyle(1.8, CINING_PUZZLE_COLORS.stoneDeep, 0.46).lineBetween(x, y - 10.5, x + 2, y + 10.5);
          g.lineStyle(1.2, CINING_PUZZLE_COLORS.stoneHigh, 0.46).lineBetween(x + 3, y - 10.5, x + 5, y + 10.5);
        } else {
          g.lineStyle(1.8, CINING_PUZZLE_COLORS.stoneDeep, 0.46).lineBetween(x - 10.5, y, x + 10.5, y + 2);
          g.lineStyle(1.2, CINING_PUZZLE_COLORS.stoneHigh, 0.46).lineBetween(x - 10.5, y + 3, x + 10.5, y + 5);
        }
      }
    }
    // 四个石钵：暖石圆钵 + 金线口沿；通水时内里变青水色，干时只留石阴
    for (let i = 0; i < 4; i += 1) {
      const bowl = this.layout.bowls[i]!;
      g.fillStyle(CINING_PUZZLE_COLORS.stoneDeep, 0.28);
      g.fillCircle(bowl.x + 2, bowl.y + 4, 29);
      g.fillStyle(CINING_PUZZLE_COLORS.stoneDeep, 1);
      g.fillCircle(bowl.x, bowl.y, 27);
      g.fillStyle(CINING_PUZZLE_COLORS.stoneLight, 1);
      g.fillCircle(bowl.x, bowl.y, 24);
      g.lineStyle(2, CINING_PUZZLE_COLORS.stoneHigh, 0.82);
      g.strokeCircle(bowl.x, bowl.y, 23);
      // 钵沿八瓣浅刻：与狮座的十六瓣莲纹同一种石刻语言
      for (let p = 0; p < 8; p += 1) {
        const angle = (Math.PI * 2 * p) / 8 + Math.PI / 8;
        g.lineStyle(1.6, CINING_PUZZLE_COLORS.stoneDeep, 0.46).lineBetween(
          bowl.x + Math.cos(angle) * 22,
          bowl.y + Math.sin(angle) * 22,
          bowl.x + Math.cos(angle) * 14,
          bowl.y + Math.sin(angle) * 14,
        );
      }
      g.fillStyle(CINING_PUZZLE_COLORS.stone, 1);
      g.fillCircle(bowl.x, bowl.y, 19);
      g.fillStyle(CINING_PUZZLE_COLORS.stoneDeep, 0.9);
      g.fillCircle(bowl.x, bowl.y + 1, 15.5);
      g.fillStyle(this.aligned[(i + 3) % 4] ? CINING_PUZZLE_COLORS.water : CINING_PUZZLE_COLORS.stoneDark, 1);
      g.fillCircle(bowl.x, bowl.y, 13);
      g.lineStyle(2, CINING_PUZZLE_COLORS.gold, 0.58);
      g.strokeCircle(bowl.x, bowl.y + 1, 17.5);
    }
  }

  /** 由狮身实际落位驱动，而非一按交互就把尚未转到的槽点亮。 */
  syncLions(lions: readonly { readonly flowing: boolean }[]): void {
    if (lions.every((lion, index) => lion.flowing === this.aligned[index])) return;
    this.aligned = lions.map((lion) => lion.flowing);
    this.drawChannels();
  }

  update(dtMs: number, reduced: boolean): void {
    this.time += dtMs;
    const g = this.flow;
    g.clear();
    for (let i = 0; i < 4; i += 1) {
      if (!this.aligned[i]) continue;
      const from = this.layout.outlets[i]!;
      const to = this.layout.inlets[(i + 1) % 4]!;
      // 水线主体
      g.lineStyle(7, CINING_PUZZLE_COLORS.water, 0.95);
      g.lineBetween(from.x, from.y, to.x, to.y);
      g.lineStyle(2.5, CINING_PUZZLE_COLORS.waterLight, 0.9);
      g.lineBetween(from.x, from.y, to.x, to.y);
      if (reduced) {
        // 减弱动效：只保留上面已画好的静态水线（亮青槽线），不画流动亮段。
      } else {
        // 沿槽流动的短亮段
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        const segments = Math.max(2, Math.round(length / 44));
        const phase = (this.time / 1400) % 1;
        for (let s = 0; s < segments; s += 1) {
          const t = (s / segments + phase) % 1;
          const x = from.x + (to.x - from.x) * t;
          const y = from.y + (to.y - from.y) * t;
          g.fillStyle(CINING_PUZZLE_COLORS.waterFoam, 0.82);
          g.fillCircle(x, y, 3.2);
        }
      }
    }
    // 石钵水光：该段通水时亮
    for (let i = 0; i < 4; i += 1) {
      const filled = this.aligned[(i + 3) % 4];
      const pulse = reduced ? 1 : 0.72 + 0.28 * Math.sin(this.time / 420 + i);
      this.sparkles[i]?.setAlpha(filled ? 0.42 * pulse : 0);
    }
  }

  destroy(): void {
    this.channels.destroy();
    this.flow.destroy();
    for (const sparkle of this.sparkles) sparkle.destroy();
    this.sparkles.length = 0;
  }
}

/* ------------------------------------------------------------------ *
 * 视觉件：双闩 / 镜子 / 锁 / 桥座饰件 / 漏窗 / 出口
 * ------------------------------------------------------------------ */

/** 双闩：两枚铜闩，分别对应西桥/东桥；开 = 各自沿轴向缩回。 */
export class CiningDoubleBoltsVisual {
  private readonly scene: Phaser.Scene;
  private readonly bars: { readonly image: Phaser.GameObjects.Image; readonly home: MapPoint; readonly side: 'west' | 'east' }[] = [];
  private readonly sockets: Phaser.GameObjects.Graphics;
  private readonly glint: Phaser.GameObjects.Graphics;
  private west = false;
  private east = false;
  private time = 0;

  constructor(options: {
    readonly scene: Phaser.Scene;
    readonly center: MapPoint;
    readonly tileSize: number;
  }) {
    const { scene, center, tileSize } = options;
    this.scene = scene;
    // 两枚铜闩各挂在左右门扇上，闭时在门缝中央相抵，开时各自向门轴一侧缩回。
    const barLength = tileSize * 0.86;
    const homeOffset = tileSize * 0.5;
    this.sockets = scene.add.graphics().setDepth(LAYERS.props + 3);
    for (const side of [-1, 1]) {
      const cx = center.x + side * homeOffset;
      this.sockets.fillStyle(CINING_PUZZLE_COLORS.woodDeep, 0.95);
      this.sockets.fillRoundedRect(cx - barLength / 2 - 4, center.y - 15, barLength + 8, 30, 9);
      this.sockets.lineStyle(3, CINING_PUZZLE_COLORS.goldDeep, 0.9);
      this.sockets.strokeRoundedRect(cx - barLength / 2 - 4, center.y - 15, barLength + 8, 30, 9);
    }
    // 门缝中央的闩扣（两枚闩合拢时压在上面）
    this.sockets.fillStyle(CINING_PUZZLE_COLORS.goldDeep, 0.95);
    this.sockets.fillCircle(center.x, center.y, 11);
    this.sockets.fillStyle(CINING_PUZZLE_COLORS.bronzeDeep, 1);
    this.sockets.fillCircle(center.x, center.y, 6);
    for (const side of ['west', 'east'] as const) {
      const dir = side === 'west' ? 1 : -1;
      const home = { x: center.x + dir * homeOffset, y: center.y };
      const bar = scene.add
        .image(home.x, home.y, CINING_PUZZLE_TEXTURES.boltBar)
        .setDisplaySize(barLength, 22)
        .setDepth(LAYERS.props + 4);
      this.bars.push({ image: bar, home, side });
    }
    this.glint = scene.add.graphics().setDepth(LAYERS.props + 5);
  }

  setState(west: boolean, east: boolean, instant: boolean): void {
    const was = { west: this.west, east: this.east };
    this.west = west;
    this.east = east;
    for (const bar of this.bars) {
      const open = bar.side === 'west' ? west : east;
      const dir = bar.side === 'west' ? -1 : 1;
      const targetX = bar.home.x + (open ? dir * 40 : 0);
      if (instant) {
        bar.image.setPosition(targetX, bar.home.y).setAlpha(open ? 0.42 : 1);
      } else if (open && !was[bar.side]) {
        this.scene.tweens.add({
          targets: bar.image,
          x: targetX,
          alpha: 0.42,
          duration: 520,
          ease: 'Cubic.Out',
        });
      } else if (!open && was[bar.side]) {
        bar.image.setPosition(targetX, bar.home.y).setAlpha(1);
      }
    }
    this.time = 0;
  }

  update(dtMs: number, reduced: boolean): void {
    this.time += dtMs;
    this.glint.clear();
    const bothOpen = this.west && this.east;
    if (!bothOpen) return;
    // 双闩都退开，门缝中央透出一线冷光
    const pulse = reduced ? 0.85 : 0.7 + 0.3 * Math.sin(this.time / 360);
    const home = this.bars[0]?.home;
    if (home) {
      this.glint.fillStyle(0xe8f7ff, 0.5 * pulse);
      this.glint.fillRoundedRect(home.x + 40 - 3, home.y - 34, 6, 68, 3);
    }
  }

  destroy(): void {
    for (const bar of this.bars) bar.image.destroy();
    this.bars.length = 0;
    this.sockets.destroy();
    this.glint.destroy();
  }
}

/** 花门上的缺瓣铜镜：未验身 = 缺口空着；验身成功 = 缺瓣飞回并亮起。 */
export class CiningMirrorVisual {
  private readonly scene: Phaser.Scene;
  private readonly glass: Phaser.GameObjects.Image;
  private readonly petal: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly petalHome: MapPoint;
  private readonly petalGap: MapPoint;
  private restored = false;

  constructor(options: { readonly scene: Phaser.Scene; readonly at: MapPoint; readonly scale: number }) {
    const { scene, at, scale } = options;
    this.scene = scene;
    this.glow = scene.add
      .image(at.x, at.y, CINING_PUZZLE_TEXTURES.echoGlow)
      .setDisplaySize(scale * 1.5, scale * 1.5)
      .setAlpha(0)
      .setDepth(LAYERS.props + 3);
    this.glass = scene.add
      .image(at.x, at.y, CINING_PUZZLE_TEXTURES.mirror)
      .setDisplaySize(scale, scale)
      .setDepth(LAYERS.props + 4);
    // 缺瓣在右上（45° 方向）：缺着时它悬在镜外，验身时飞回缺口
    this.petalGap = { x: at.x + scale * 0.2, y: at.y - scale * 0.2 };
    this.petalHome = { x: at.x + scale * 0.46, y: at.y - scale * 0.5 };
    this.petal = scene.add
      .image(this.petalHome.x, this.petalHome.y, CINING_PUZZLE_TEXTURES.mirrorPetal)
      .setDisplaySize(scale * 0.2, scale * 0.26)
      .setDepth(LAYERS.props + 5)
      .setAlpha(0.88);
  }

  setRestored(instant: boolean, onDone?: () => void): void {
    if (this.restored) return;
    this.restored = true;
    if (instant) {
      this.petal.setPosition(this.petalGap.x, this.petalGap.y).setAlpha(1);
      this.glow.setAlpha(0.5);
      this.glass.setTint(0xfff2cf);
      onDone?.();
      return;
    }
    this.scene.tweens.add({
      targets: this.petal,
      x: this.petalGap.x,
      y: this.petalGap.y,
      scaleX: '+=0.08',
      scaleY: '+=0.08',
      duration: 520,
      ease: 'Back.Out',
      onComplete: () => {
        this.scene.tweens.add({ targets: this.petal, scaleX: '-=0.08', scaleY: '-=0.08', duration: 140 });
        onDone?.();
      },
    });
    this.glass.setTint(0xfff2cf);
    this.scene.tweens.add({
      targets: this.glow,
      alpha: { from: 0.85, to: 0 },
      duration: 900,
      ease: 'Quad.Out',
    });
  }

  /** 验身失败时镜面轻颤一下（不改变状态）。 */
  shake(): void {
    this.scene.tweens.add({
      targets: this.glass,
      x: this.glass.x + 3,
      duration: 50,
      yoyo: true,
      repeat: 3,
    });
  }

  destroy(): void {
    this.glow.destroy();
    this.glass.destroy();
    this.petal.destroy();
  }
}

/** 铃门上的双齿铜锁：无钥 = 锁芯暗；开锁 = 两道齿依次归位、锁芯转亮。 */
export class CiningLockVisual {
  private readonly scene: Phaser.Scene;
  private readonly lock: Phaser.GameObjects.Image;
  private readonly bell: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly center: MapPoint;
  private opened = false;

  constructor(options: { readonly scene: Phaser.Scene; readonly at: MapPoint; readonly scale: number }) {
    const { scene, at, scale } = options;
    this.scene = scene;
    this.center = at;
    this.glow = scene.add
      .image(at.x, at.y, CINING_PUZZLE_TEXTURES.echoGlow)
      .setDisplaySize(scale * 1.5, scale * 1.5)
      .setTint(0xffe0a0)
      .setAlpha(0)
      .setDepth(LAYERS.props + 3);
    this.bell = scene.add
      .image(at.x, at.y - scale * 0.42, CINING_PUZZLE_TEXTURES.bell)
      .setDisplaySize(scale * 0.36, scale * 0.36)
      .setDepth(LAYERS.props + 4);
    this.lock = scene.add
      .image(at.x, at.y + scale * 0.1, CINING_PUZZLE_TEXTURES.lock)
      .setDisplaySize(scale * 0.46, scale * 0.56)
      .setDepth(LAYERS.props + 5);
  }

  setOpened(instant: boolean): void {
    if (this.opened) return;
    this.opened = true;
    // 开锁后双齿铜钥挂到门框右上角，门洞中央让出来给通行。
    const scale = this.lock.displayHeight / 0.56;
    this.lock.setTexture(CINING_PUZZLE_TEXTURES.key);
    this.lock.setDisplaySize(scale * 0.62, scale * 0.28);
    this.lock.setPosition(this.center.x + scale * 0.78, this.center.y - scale * 0.62);
    this.lock.setTint(0xffe9b8);
    this.bell.setAlpha(0.42);
    if (!instant) {
      this.scene.tweens.add({
        targets: this.bell,
        angle: { from: -16, to: 0 },
        duration: 620,
        ease: 'Elastic.Out',
      });
      this.scene.tweens.add({
        targets: this.glow,
        alpha: { from: 0.8, to: 0 },
        duration: 800,
      });
      this.scene.tweens.add({
        targets: this.lock,
        x: this.center.x + scale * 0.78,
        y: this.center.y - scale * 0.62,
        duration: 420,
        ease: 'Cubic.Out',
      });
    }
  }

  /** 无钥试开：锁头晃一下。 */
  rattle(): void {
    this.scene.tweens.add({
      targets: this.lock,
      angle: { from: -6, to: 0 },
      duration: 90,
      yoyo: true,
      repeat: 2,
    });
  }

  destroy(): void {
    this.glow.destroy();
    this.bell.destroy();
    this.lock.destroy();
  }
}

/** 桥座饰件：西 = 石花（可按下），东 = 铜铃（可摇响）。 */
export class CiningBridgeSeatVisual {
  private readonly scene: Phaser.Scene;
  private readonly image: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly center: MapPoint;
  private raised = false;
  private time = 0;

  constructor(options: {
    readonly scene: Phaser.Scene;
    readonly at: MapPoint;
    readonly side: 'west' | 'east';
    readonly scale: number;
  }) {
    const { scene, at, side, scale } = options;
    this.scene = scene;
    this.center = at;
    this.glow = scene.add
      .image(at.x, at.y, CINING_PUZZLE_TEXTURES.echoGlow)
      .setDisplaySize(scale * 1.5, scale * 1.5)
      .setTint(side === 'west' ? 0xdff4ff : 0xffe3a6)
      .setAlpha(0.22)
      .setDepth(LAYERS.props + 3);
    this.image = scene.add
      .image(at.x, at.y, side === 'west' ? CINING_PUZZLE_TEXTURES.stoneFlower : CINING_PUZZLE_TEXTURES.bell)
      .setDisplaySize(scale * 0.62, scale * 0.62)
      .setDepth(LAYERS.props + 4);
    // 桥座石台：低矮的圆石，饰件压在上面
    const seat = scene.add.graphics().setDepth(LAYERS.props + 2);
    seat.fillStyle(CINING_PUZZLE_COLORS.stoneDeep, 0.95);
    seat.fillEllipse(at.x, at.y + 4, scale * 0.82, scale * 0.62);
    seat.fillStyle(CINING_PUZZLE_COLORS.stone, 1);
    seat.fillEllipse(at.x, at.y, scale * 0.76, scale * 0.56);
    seat.lineStyle(3, CINING_PUZZLE_COLORS.stoneHigh, 0.55);
    seat.strokeEllipse(at.x, at.y, scale * 0.76, scale * 0.56);
    this.image.setData('seat', seat);
  }

  setRaised(instant: boolean): void {
    if (this.raised) return;
    this.raised = true;
    if (instant) {
      this.glow.setAlpha(0.18);
      return;
    }
    // 石花/铜铃按下：沉一下再弹回；铜铃左右摇
    this.scene.tweens.add({
      targets: this.image,
      scaleX: '*=0.9',
      scaleY: '*=0.9',
      duration: 110,
      yoyo: true,
    });
    if (this.image.texture.key === CINING_PUZZLE_TEXTURES.bell) {
      this.scene.tweens.add({
        targets: this.image,
        angle: { from: -18, to: 0 },
        duration: 620,
        ease: 'Elastic.Out',
      });
    }
    this.scene.tweens.add({
      targets: this.glow,
      alpha: { from: 0.85, to: 0.18 },
      duration: 900,
    });
  }

  update(dtMs: number, reduced: boolean): void {
    if (this.raised || reduced) return;
    this.time += dtMs;
    // 未按下的桥座微微呼吸，提示可交互
    this.glow.setAlpha(0.18 + 0.16 * Math.sin(this.time / 520));
  }

  destroy(): void {
    const seat = this.image.getData('seat') as Phaser.GameObjects.Graphics | undefined;
    seat?.destroy();
    this.glow.destroy();
    this.image.destroy();
  }

  get position(): MapPoint {
    return this.center;
  }
}

/** 漏窗：石框菱格窗；可重映时窗里泛暖光，花门开了就熄。 */
export class CiningEchoWindowVisual {
  private readonly scene: Phaser.Scene;
  private readonly frame: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private available = false;
  private time = 0;

  constructor(options: { readonly scene: Phaser.Scene; readonly at: MapPoint; readonly scale: number }) {
    const { scene, at, scale } = options;
    this.scene = scene;
    this.glow = scene.add
      .image(at.x, at.y, CINING_PUZZLE_TEXTURES.echoGlow)
      .setDisplaySize(scale * 1.6, scale * 1.6)
      .setAlpha(0)
      .setDepth(LAYERS.props + 3);
    this.frame = scene.add
      .image(at.x, at.y, CINING_PUZZLE_TEXTURES.echoWindow)
      .setDisplaySize(scale * 0.86, scale * 0.86)
      .setDepth(LAYERS.props + 4);
  }

  setAvailable(available: boolean): void {
    if (this.available === available) return;
    this.available = available;
    if (!available) this.glow.setAlpha(0);
  }

  /** 重映触发：窗里亮一下（表现型）。 */
  flash(): void {
    this.scene.tweens.add({
      targets: this.glow,
      alpha: { from: 0.95, to: 0.35 },
      duration: 700,
      ease: 'Quad.Out',
    });
  }

  update(dtMs: number, reduced: boolean): void {
    if (!this.available) return;
    this.time += dtMs;
    const pulse = reduced ? 0.4 : 0.3 + 0.24 * Math.sin(this.time / 430);
    this.glow.setAlpha(pulse);
  }

  destroy(): void {
    this.frame.destroy();
    this.glow.destroy();
  }
}

/** 出口（坤宁宫门前）：门扇 + 石匾 + 门槛；查看后门缝亮一次仍不打开。 */
export class CiningExitVisual {
  private readonly scene: Phaser.Scene;
  private readonly gate: CiningGateVisual;
  private readonly plaque: Phaser.GameObjects.Image;
  private readonly seal: Phaser.GameObjects.Graphics;
  private readonly center: MapPoint;
  private readonly tileSize: number;
  private completed = false;

  constructor(options: {
    readonly scene: Phaser.Scene;
    readonly gate: CiningGateOpening;
    readonly center: MapPoint;
    readonly tileSize: number;
  }) {
    const { scene, gate, center, tileSize } = options;
    this.scene = scene;
    this.center = center;
    this.tileSize = tileSize;
    this.gate = new CiningGateVisual({
      scene,
      gate,
      center,
      tileSize,
      leafTexture: CINING_PUZZLE_TEXTURES.gateStoneLeaf,
      openDirection: 'north',
      depth: LAYERS.props + 4,
    });
    this.plaque = scene.add
      .image(center.x, center.y + tileSize * 0.62, CINING_PUZZLE_TEXTURES.plaque)
      .setDisplaySize(tileSize * 1.15, tileSize * 0.44)
      .setDepth(LAYERS.props + 6);
    this.seal = scene.add.graphics().setDepth(LAYERS.props + 7);
  }

  /** 查看出口：石匾轻震、门缝透一次冷光；门始终不开。 */
  look(instant: boolean): void {
    const repeat = this.completed;
    this.completed = true;
    this.drawSeal(true);
    if (!instant && !repeat) {
      this.scene.tweens.add({
        targets: this.plaque,
        y: this.plaque.y - 4,
        duration: 120,
        yoyo: true,
      });
    }
    if (!instant && repeat) {
      this.scene.tweens.add({
        targets: this.plaque,
        angle: { from: -2, to: 0 },
        duration: 160,
        yoyo: true,
      });
    }
  }

  private drawSeal(lit: boolean): void {
    this.seal.clear();
    if (!lit) return;
    // 门缝里点一盏「尚未开启」的灯：贴着门扇厚度的一线暖光 + 锁扣
    const half = this.tileSize * 0.2;
    this.seal.lineStyle(4, 0xffe9b0, 0.85);
    this.seal.lineBetween(this.center.x, this.center.y - half, this.center.x, this.center.y + half);
    this.seal.fillStyle(CINING_PUZZLE_COLORS.bronzeDeep, 1);
    this.seal.fillCircle(this.center.x, this.center.y, 7);
    this.seal.fillStyle(CINING_PUZZLE_COLORS.bronzeLight, 0.95);
    this.seal.fillCircle(this.center.x, this.center.y, 3.5);
  }

  destroy(): void {
    this.gate.destroy();
    this.plaque.destroy();
    this.seal.destroy();
  }
}
