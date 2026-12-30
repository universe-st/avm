import Phaser from 'phaser';
import { audioDirector } from '../audio/audio-director';
import { CH01_KITCHEN_ASSET_KEYS, KUNNING_ASSET_KEYS } from '../assets/keys';
import { tileCenter } from '../map/core/room';
import { hasLineOfSight } from '../map/core/vision';
import {
  KUNNING_LION_COUNT,
  KUNNING_LION_INITIAL,
  KUNNING_LION_ORDER,
  KUNNING_LION_TARGET,
  areKunningLionsAligned,
  isKunningLionAligned,
  kunningLionAlignedCount,
  kunningLionDirection,
  rotateKunningLion,
} from '../map/core/kunning-puzzle';
import { KUNNING_GATES, KUNNING_POINTS } from '../map/rooms/ch01-kunning';
import type { MapPoint } from '../map/types';
import { LAYERS, characterDepth } from '../render/layers';
import { KUNNING_ACTIONS, KUNNING_NOTICES } from '../story/kunning-text';
import { CiningLionVisual } from './cining-lion-art';
import { CINING_PUZZLE_COLORS, ensureCiningPuzzleTextures } from './cining-puzzles-art';
import type { KunningAction, KunningContext } from './kunning-context';
import {
  KUNNING_LION_VISUAL_SCALE,
  kunningWaterworksLayout,
  type KunningWaterworksLayout,
} from './kunning-waterworks';

export const KUNNING_LION_REACH_TILES = 2.2;
export const KUNNING_POOL_REACH_TILES = 2.5;
export const KUNNING_INNER_GATE_REACH_TILES = 2.4;

const TWO_PI = Math.PI * 2;

/**
 * 正殿内门/养心殿偏门专用：「单扇叶」朱漆金钉宫门画布纹理（160×320，宽高比 1:2）。
 * 左缘为外门轴侧粗门轴梃，铺首衔环靠右（u=0.68）靠近中缝；右叶用同一纹理 flipX 镜像后
 * 轴梃落在右外门轴、铜环落在靠中缝处——两扇门环相聚中缝两侧，绝不出现双宝箱分居两端的铜环。
 */
export const KUNNING_GATE_LEAF_TEXTURE = 'kunning.palace.gate.leaf';
export const KUNNING_GATE_LEAF_TEXTURE_W = 160;
export const KUNNING_GATE_LEAF_TEXTURE_H = 320;

/** 铺首铜环中心横向比例（纹理左缘为门轴侧 u=0；0.68 在单叶偏右靠中缝处）。 */
export const KUNNING_GATE_KNOCKER_U = 0.68;
/** 铺首底座中心纵向比例（铜环在正下方悬挂，横坐标同为 `KUNNING_GATE_KNOCKER_U`）。 */
export const KUNNING_GATE_KNOCKER_V = 0.5;
/** 铜环外径占纹理宽度比例（外径 25.6px / 160px = 0.16）。 */
export const KUNNING_GATE_KNOCKER_RING_DIAMETER_RATIO = 0.16;

/** 净门宽 / 门扇高契约（px，与底图门洞对齐）。 */
export const KUNNING_INNER_GATE_NET_WIDTH = 264;
export const KUNNING_INNER_GATE_LEAF_HEIGHT = 276;
export const KUNNING_YANGXIN_GATE_NET_WIDTH = 176;
export const KUNNING_YANGXIN_GATE_LEAF_HEIGHT = 230;

/** 门楣高、落地门柱宽、门柱中心相对净门洞半宽的外扩量。 */
export const KUNNING_GATE_LINTEL_HEIGHT = 22;
export const KUNNING_GATE_PIER_WIDTH = 24;
export const KUNNING_GATE_PIER_OUTSET = 13;
/** 开门时门叶 scaleX 收拢到的最小值（绕外门轴缩到门梃宽度感）。 */
export const KUNNING_GATE_OPEN_MIN_SCALE = 0.1;

export type KunningGateKind = 'inner' | 'yangxin';

export interface KunningGateGeometry {
  readonly kind: KunningGateKind;
  readonly cx: number;
  readonly thresholdY: number;
  readonly netWidth: number;
  readonly leafHeight: number;
  /** 单扇叶显示宽 = netWidth / 2。 */
  readonly leafWidth: number;
  readonly leftAxisX: number;
  readonly rightAxisX: number;
  readonly leafTopY: number;
  readonly lintelTopY: number;
  readonly lintelBottomY: number;
  readonly leftPierX: number;
  readonly rightPierX: number;
  readonly pierWidth: number;
  readonly depth: number;
}

/** 由门格数组纯函数推导宫门几何（`cx` 取门格中心列，`thresholdY` 取门格下缘地面线）。 */
export function kunningGateGeometry(
  kind: KunningGateKind,
  cells: readonly (readonly [number, number])[],
  tile: number,
  mapHeight: number,
): KunningGateGeometry {
  const minC = Math.min(...cells.map(([c]) => c));
  const maxC = Math.max(...cells.map(([c]) => c));
  const maxR = Math.max(...cells.map(([, r]) => r));
  const cx = ((minC + maxC + 1) / 2) * tile;
  const thresholdY = (maxR + 1) * tile;
  const netWidth = kind === 'inner' ? KUNNING_INNER_GATE_NET_WIDTH : KUNNING_YANGXIN_GATE_NET_WIDTH;
  const leafHeight = kind === 'inner' ? KUNNING_INNER_GATE_LEAF_HEIGHT : KUNNING_YANGXIN_GATE_LEAF_HEIGHT;
  const leafWidth = netWidth / 2;
  const lintelBottomY = thresholdY - leafHeight;
  const lintelTopY = lintelBottomY - KUNNING_GATE_LINTEL_HEIGHT;
  return {
    kind,
    cx,
    thresholdY,
    netWidth,
    leafHeight,
    leafWidth,
    leftAxisX: cx - netWidth / 2,
    rightAxisX: cx + netWidth / 2,
    leafTopY: lintelBottomY,
    lintelTopY,
    lintelBottomY,
    leftPierX: cx - (netWidth / 2 + KUNNING_GATE_PIER_OUTSET),
    rightPierX: cx + (netWidth / 2 + KUNNING_GATE_PIER_OUTSET),
    pierWidth: KUNNING_GATE_PIER_WIDTH,
    depth: characterDepth(thresholdY, mapHeight),
  };
}

export interface KunningGateLeafPlacement {
  readonly left: boolean;
  /** 叶容器世界坐标（pivot 恰在各自外门轴，开门 tween/scale 只绕外门轴收拢）。 */
  readonly containerX: number;
  readonly containerY: number;
  /** 叶 sprite 在叶容器内的局部坐标与 origin（统一 origin(0,1)，右叶局部 x=-leafWidth + flipX）。 */
  readonly localX: number;
  readonly localY: number;
  readonly originX: number;
  readonly originY: number;
  readonly displayWidth: number;
  readonly displayHeight: number;
  readonly flipX: boolean;
  /** 关门（scaleX=1）时该叶占据的世界 x 闭区间。 */
  readonly closedLeft: number;
  readonly closedRight: number;
}

/**
 * 两叶拼装参数（按 Phaser 4 `TransformerImage` 矩阵核实：origin(0,1) 时 `flipX` 将纹理 u 按
 * `x_local = -u * displayWidth` 映射进容器局部坐标）：
 * - 左叶：容器在 `(cx - netWidth/2, thresholdY)`，`localX=0` 不翻转 → 占 `[cx-netWidth/2, cx]`，轴梃在左外轴；
 * - 右叶：容器在 `(cx + netWidth/2, thresholdY)`，`localX=-leafWidth` + `flipX=true` → 占 `[cx, cx+netWidth/2]`，
 *   纹理 `u=0` 轴梃映射到容器局部 `0`（即右外门轴 `cx+netWidth/2`），纹理 `u=0.68` 铜环映射到 `cx + 0.32*leafWidth`（靠中缝）。
 */
export function kunningGateLeafPlacement(geom: KunningGateGeometry, left: boolean): KunningGateLeafPlacement {
  return {
    left,
    containerX: left ? geom.leftAxisX : geom.rightAxisX,
    containerY: geom.thresholdY,
    localX: left ? 0 : -geom.leafWidth,
    localY: 0,
    originX: 0,
    originY: 1,
    displayWidth: geom.leafWidth,
    displayHeight: geom.leafHeight,
    flipX: !left,
    closedLeft: left ? geom.cx - geom.netWidth / 2 : geom.cx,
    closedRight: left ? geom.cx : geom.cx + geom.netWidth / 2,
  };
}

/** 把单叶纹理归一化坐标 `(u,v)∈[0,1]²` 映射到世界像素（`containerScaleX` 为叶容器开合收拢比例）。 */
export function kunningGateLeafTextureToWorld(
  placement: KunningGateLeafPlacement,
  u: number,
  v: number,
  containerScaleX = 1,
): MapPoint {
  const localOffset = placement.flipX
    ? (1 - u) * placement.displayWidth
    : u * placement.displayWidth;
  return {
    x: placement.containerX + (placement.localX + localOffset) * containerScaleX,
    y: placement.containerY + placement.localY + (v - placement.originY) * placement.displayHeight,
  };
}

/** 关门状态下两扇门铜环中心的世界坐标（用于单测锁死「两环都在靠中缝区、分居中缝两侧」）。 */
export function kunningGateKnockerWorld(geom: KunningGateGeometry): { left: MapPoint; right: MapPoint } {
  return {
    left: kunningGateLeafTextureToWorld(
      kunningGateLeafPlacement(geom, true),
      KUNNING_GATE_KNOCKER_U,
      KUNNING_GATE_KNOCKER_V,
    ),
    right: kunningGateLeafTextureToWorld(
      kunningGateLeafPlacement(geom, false),
      KUNNING_GATE_KNOCKER_U,
      KUNNING_GATE_KNOCKER_V,
    ),
  };
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

/** 门扇开合比例（0 关 → 1 开）到绕外门轴 `scaleX` 的映射（保留 easeOutCubic 曲线，收到 `0.10`）。 */
export function kunningGateLeafScaleX(openRatio: number): number {
  return 1 - (1 - KUNNING_GATE_OPEN_MIN_SCALE) * easeOutCubic(openRatio);
}

function mixColor(a: number, b: number, t: number): number {
  const k = clamp01(t);
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const bl = Math.round(ab + (bb - ab) * k);
  return (r << 16) | (g << 8) | bl;
}

/**
 * 画一扇宫门「单叶」（160×320）：左缘外门轴梃、右缘合缝边梃、上下抹头、3×5 铜门钉、靠右 0.68 处莲花铺首衔环。
 * 直角/极微内角，干净朱漆渐变与浅竖木纹，无白噪点、无 X 封条、无圆角箱盖。
 */
export function ensureKunningGateLeafTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(KUNNING_GATE_LEAF_TEXTURE)) return;
  const W = KUNNING_GATE_LEAF_TEXTURE_W;
  const H = KUNNING_GATE_LEAF_TEXTURE_H;
  const texture = scene.textures.createCanvas(KUNNING_GATE_LEAF_TEXTURE, W, H);
  if (!texture) return;
  const ctx = texture.context;
  ctx.clearRect(0, 0, W, H);

  // 极薄外沿暗线（直角矩形，非圆角箱盖）
  ctx.fillStyle = '#3d100c';
  ctx.fillRect(0, 0, W, H);

  // 朱漆主面板（竖向漆色深浅渐变，细腻温润）
  const lacquer = ctx.createLinearGradient(0, 0, 0, H);
  lacquer.addColorStop(0, '#b63828');
  lacquer.addColorStop(0.32, '#a72f22');
  lacquer.addColorStop(0.74, '#96261c');
  lacquer.addColorStop(1, '#812019');
  ctx.fillStyle = lacquer;
  ctx.fillRect(2, 2, W - 4, H - 4);

  // 淡淡竖木纹（低对比细线，零噪点雪花）
  for (let i = 0; i < 34; i += 1) {
    const gx = 15 + ((i * 43 + 11) % (W - 30));
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,178,130,0.035)' : 'rgba(64,12,9,0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gx, 12);
    ctx.lineTo(gx, H - 12);
    ctx.stroke();
  }

  // 横向柔和漆面反光（不鼓包、不像红绒床垫）
  const sheen = ctx.createLinearGradient(12, 0, W - 10, 0);
  sheen.addColorStop(0, 'rgba(0,0,0,0.16)');
  sheen.addColorStop(0.22, 'rgba(255,196,148,0.09)');
  sheen.addColorStop(0.55, 'rgba(0,0,0,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = sheen;
  ctx.fillRect(12, 2, W - 14, H - 4);

  // 内凹心板框（朱漆裙板 + 细描金内线）
  ctx.fillStyle = 'rgba(92,20,15,0.24)';
  ctx.fillRect(24, 32, W - 44, H - 64);
  ctx.strokeStyle = 'rgba(54,10,8,0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(24, 32, W - 44, H - 64);
  ctx.strokeStyle = 'rgba(230,176,92,0.32)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(28, 36, W - 52, H - 72);

  // 上下各一道较深朱漆横抹头（高 18px，细金线压边）
  for (const ry of [10, H - 28]) {
    ctx.fillStyle = '#791b14';
    ctx.fillRect(0, ry, W, 18);
    ctx.fillStyle = 'rgba(196,72,50,0.45)';
    ctx.fillRect(0, ry + 3, W, 2);
    ctx.fillStyle = 'rgba(236,190,104,0.80)';
    ctx.fillRect(0, ry, W, 1.8);
    ctx.fillRect(0, ry + 16.2, W, 1.8);
  }

  // 右缘合缝细边梃（深朱红 + 内高光 + 中缝暗影，使两扇合拢时中缝清晰）
  ctx.fillStyle = '#861f17';
  ctx.fillRect(W - 12, 0, 12, H);
  ctx.fillStyle = 'rgba(224,104,74,0.65)';
  ctx.fillRect(W - 12, 0, 1.6, H);
  ctx.fillStyle = 'rgba(32,7,5,0.88)';
  ctx.fillRect(W - 2.6, 0, 2.6, H);

  // 左缘门轴侧粗深色门轴梃（x=0..13 全高贯通）
  ctx.fillStyle = '#4b120e';
  ctx.fillRect(0, 0, 13, H);
  ctx.fillStyle = '#330a07';
  ctx.fillRect(0, 0, 3.5, H);
  ctx.fillStyle = '#9d3529';
  ctx.fillRect(10, 0, 2, H);
  ctx.fillStyle = 'rgba(214,170,88,0.6)';
  ctx.fillRect(12.2, 0, 1, H);
  // 三枚古铜轴箍（带轴销钉）
  for (const hy of [24, H / 2 - 7, H - 38]) {
    ctx.fillStyle = '#593b1c';
    ctx.fillRect(0, hy, 14, 14);
    ctx.fillStyle = 'rgba(230,190,102,0.85)';
    ctx.fillRect(0, hy, 14, 1.5);
    ctx.fillRect(0, hy + 12.5, 14, 1.5);
    ctx.fillStyle = '#8f6428';
    ctx.beginPath();
    ctx.arc(7, hy + 7, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8c46e';
    ctx.beginPath();
    ctx.arc(6.4, hy + 6.3, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3 列 × 5 排鎏金门钉（暗金描边 + 柔和小高光，不大白斑噪点）
  const stud = (cx: number, cy: number, r: number): void => {
    ctx.fillStyle = 'rgba(38,12,8,0.42)';
    ctx.beginPath();
    ctx.arc(cx + 1, cy + 1.6, r + 0.8, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.15, cx, cy, r);
    g.addColorStop(0, '#f5d88e');
    g.addColorStop(0.5, '#d5a347');
    g.addColorStop(1, '#7f541b');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(82,48,13,0.85)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,244,208,0.68)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.28, cy - r * 0.3, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const sy of [58, 108, 158, 208, 258]) {
    for (const sx of [34, 60, 86]) stud(sx, sy, 5.4);
  }

  // 铺首衔环（莲花底座 + 小铜环，中心在 `KUNNING_GATE_KNOCKER_U * W`，环外径 0.16*W）
  const kx = KUNNING_GATE_KNOCKER_U * W;
  const ky = KUNNING_GATE_KNOCKER_V * H;
  ctx.fillStyle = 'rgba(34,12,6,0.36)';
  ctx.beginPath();
  ctx.arc(kx + 1.5, ky + 3, 13, 0, Math.PI * 2);
  ctx.fill();
  // 八瓣莲花铺首底座
  for (let p = 0; p < 8; p += 1) {
    const a = (p * Math.PI) / 4;
    ctx.save();
    ctx.translate(kx + Math.cos(a) * 7.4, ky + Math.sin(a) * 7.4);
    ctx.rotate(a);
    ctx.fillStyle = p % 2 === 0 ? '#d5a247' : '#b98632';
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.2, 3.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(88,54,16,0.85)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#6a4519';
  ctx.beginPath();
  ctx.arc(kx, ky, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9953b';
  ctx.beginPath();
  ctx.arc(kx, ky, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4d582';
  ctx.beginPath();
  ctx.arc(kx - 1.4, ky - 1.5, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // 悬挂铜环（外径 = 2*(11 + 3.6/2) = 25.6 = 0.16*160）
  const ringY = ky + 13;
  const ringR = 11;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(32,14,5,0.52)';
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.arc(kx + 1, ringY + 2, ringR, 0, Math.PI * 2);
  ctx.stroke();
  const ringGrad = ctx.createLinearGradient(kx - ringR, ringY - ringR, kx + ringR, ringY + ringR);
  ringGrad.addColorStop(0, '#f5d582');
  ringGrad.addColorStop(0.45, '#c9973c');
  ringGrad.addColorStop(1, '#7c531b');
  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.arc(kx, ringY, ringR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,242,196,0.8)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(kx, ringY, ringR, Math.PI * 1.08, Math.PI * 1.52);
  ctx.stroke();
  // 环鼻扣
  ctx.fillStyle = '#d9aa4e';
  ctx.beginPath();
  ctx.arc(kx, ky + 6, 3, 0, Math.PI * 2);
  ctx.fill();

  // 门扇下沿踢脚暗部（很窄，不画额外贴花）
  const foot = ctx.createLinearGradient(0, H - 8, 0, H - 1);
  foot.addColorStop(0, 'rgba(24,7,4,0)');
  foot.addColorStop(1, 'rgba(24,7,4,0.3)');
  ctx.fillStyle = foot;
  ctx.fillRect(13, H - 8, W - 15, 7);

  texture.refresh();
  scene.textures.get(KUNNING_GATE_LEAF_TEXTURE).setFilter(Phaser.Textures.FilterMode.LINEAR);
}

interface LionEntry {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly visual: CiningLionVisual;
}

interface DoorLeaf {
  readonly container: Phaser.GameObjects.Container;
  readonly image: Phaser.GameObjects.Image;
  readonly left: boolean;
}

interface GateVisual {
  readonly x: number;
  readonly y: number;
  readonly geom: KunningGateGeometry;
  readonly cellKeys: readonly string[];
  readonly root: Phaser.GameObjects.Container;
  readonly frame: Phaser.GameObjects.Graphics;
  readonly leaves: readonly DoorLeaf[];
  readonly glow: Phaser.GameObjects.Graphics;
  open: number;
  target: number;
  speed: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
}

function tileKeysOf(cells: readonly (readonly [number, number])[]): string[] {
  return cells.map(([c, r]) => `${c},${r}`);
}

function playSfx(scene: Phaser.Scene, key: string, opts: { volume?: number; rate?: number } = {}): void {
  try {
    if (!scene.cache.audio.exists(key)) return;
    audioDirector.playSfxAt(key, opts);
  } catch {
    // 音频未就绪（单测/无音频环境）不影响机关逻辑。
  }
}

/**
 * 坤宁宫「四狮引泉」机关（视觉 + 交互 + 演出入口）。
 *
 * - 石狮：慈宁宫 `CiningLionVisual`（开启 `alwaysSpray` / `streamAboveLion` / `neutralPedestal` / `pointerStyle:'subtle'` 可选项），
 *   常态从狮嘴沿当前视觉朝向喷抛物线水弧：未对齐落在干岸青砖溅白水花，正解且落位（`aligned && settled`）落入对应莲池 `poolPoint`；
 * - 导水：4 条正前方直行浅石砌导水槽（无外圈回字管框、无灰圆石钵），平时干槽，仅该狮 `flowing` 时亮水并在入池点起暖金+白涟漪；
 * - 心防：正殿净门洞居中柔光金紫法阵光膜（depth 在门扇之上，同步 `gateAlpha` 雾态收敛）；
 * - 朱门/偏门：竖高单叶纹理 `KUNNING_GATE_LEAF_TEXTURE`（160×320）双叶拼装，绕外门轴容器 scaleX 收拢，落地朱柱+门楣。
 * 状态唯一真值仍是 `ctx.state.lions` + `rotateKunningLion()`，本模块不另存逻辑进度。
 */
export class KunningPuzzles {
  private readonly ctx: KunningContext;
  private readonly scene: Phaser.Scene;
  private readonly tile: number;
  private readonly mapHeight: number;
  private readonly waterLayout: KunningWaterworksLayout;
  private readonly lions: LionEntry[] = [];
  private readonly lionVisuals: CiningLionVisual[] = [];
  private readonly feederStone: Phaser.GameObjects.Graphics;
  private readonly feederWater: Phaser.GameObjects.Graphics;
  private readonly fxGraphics: Phaser.GameObjects.Graphics;
  private readonly barrier: Phaser.GameObjects.Graphics;
  private readonly poolGlow: Phaser.GameObjects.Graphics;
  private readonly particles: Particle[] = [];
  private readonly innerGate: GateVisual;
  private readonly yangxinGate: GateVisual;
  private time = 0;
  private destroyed = false;
  private clueRevealed = false;
  private poolRevealed = false;
  private waterConvergedFlag = false;
  private soulVisible = false;
  private yangxinOpenFlag = false;
  private gateReveal: 'full' | 'explored' | 'hidden' = 'hidden';
  private barrierRipple = 0;
  private barrierFlash = 0;
  private pulseBoost = 0;
  private lastLionSignature = '';
  private lastDoorStateSig = '';
  private lionTurnCount = 0;
  private barrierBounceCount = 0;
  private daggerStrikeCount = 0;

  constructor(ctx: KunningContext) {
    this.ctx = ctx;
    this.scene = ctx.scene;
    this.tile = ctx.room.tileSize;
    this.mapHeight = ctx.room.size[1] * this.tile;
    this.clueRevealed = ctx.state.edictClue === true || ctx.state.lionIntroSeen === true;
    this.poolRevealed = ctx.state.lionIntroSeen === true || areKunningLionsAligned(ctx.state.lions);
    this.waterConvergedFlag = areKunningLionsAligned(ctx.state.lions);
    this.soulVisible = areKunningLionsAligned(ctx.state.lions);

    ensureCiningPuzzleTextures(this.scene);
    ensureKunningGateLeafTexture(this.scene);
    this.waterLayout = kunningWaterworksLayout(ctx.room, this.tile);

    // 池面暖金涟漪提示（在底图水层/锦鲤/荷叶之上，仍低于雾与角色）。
    this.poolGlow = this.scene.add.graphics().setDepth(LAYERS.background + 6);

    // 4 条浅石砌导水槽：干石槽与通水光分离，均走 LAYERS.props 地面带（低于雾层，雾三态天然遮挡）。
    this.feederStone = this.scene.add.graphics().setDepth(LAYERS.props + 3);
    this.feederWater = this.scene.add.graphics().setDepth(LAYERS.props + 5);
    this.drawFeederStone();

    // 四尊慈宁宫石狮（中性莲瓣石座 + 48 帧转向图集 + 常态喷水抛物线弧）。
    for (let index = 0; index < KUNNING_LION_COUNT; index += 1) {
      const cell = KUNNING_POINTS.lions[index] ?? KUNNING_POINTS.frontPoolCenter;
      const base = tileCenter(ctx.room, cell[0], cell[1]);
      const visual = new CiningLionVisual({
        scene: this.scene,
        base,
        cell: [cell[0], cell[1]],
        visible: ctx.visible,
        explored: ctx.explored,
        nearAndKnown: () => this.lionNearAndKnown(base),
        targetAngle: ((KUNNING_LION_TARGET[index] ?? 0) * Math.PI) / 2,
        tileSize: this.tile,
        mapHeight: this.mapHeight,
        streamAboveLion: true,
        pointerStyle: 'subtle',
        neutralPedestal: true,
        alwaysSpray: true,
        sprayPoolDir: KUNNING_LION_TARGET[index] ?? 2,
      });
      const direction = kunningLionDirection(ctx.state.lions, index);
      visual.setState(direction, isKunningLionAligned(ctx.state.lions, index));
      this.lions.push({ index, x: base.x, y: base.y, visual });
      this.lionVisuals.push(visual);
    }

    // 金粉/火星/水花粒子（视觉层，由 updateVisual 推进，对话/暂停时不悬空定格）。
    this.fxGraphics = this.scene.add.graphics().setDepth(LAYERS.effects);

    // 竖高双扇宫门（统一 root 容器，depth 取门槛线 characterDepth）。
    this.innerGate = this.buildGate(KUNNING_GATES.inner, 'inner');
    this.yangxinGate = this.buildGate(KUNNING_GATES.yangxin, 'yangxin');

    // 心防光膜 depth 在门扇贴图之上（`leafDepth + 2`）。
    this.barrier = this.scene.add.graphics().setDepth(this.innerGate.geom.depth + 2);
    this.barrier.setVisible(false);

    this.syncDoorsFromState(true);
    this.lastLionSignature = this.lionSignature();
    this.lastDoorStateSig = this.doorStateSig();
    this.drawFeederWater();
    this.drawBarrier();
    this.drawPoolGlow();
  }

  // ------------------------------------------------------------------ 只读
  get aligned(): boolean {
    return areKunningLionsAligned(this.ctx.state.lions);
  }

  get barrierVisible(): boolean {
    return !this.aligned && !this.soulVisible && this.gateReveal !== 'hidden';
  }

  /** 水心已成形（兼容旧读法，映射为引泉贯通）。 */
  get waterConverged(): boolean {
    return this.waterConvergedFlag || this.aligned;
  }

  /** 旧爱心标记已废弃：恒 false（保留兼容字段，QA 与场景改读 `waterConverged`）。 */
  get heartVisible(): boolean {
    return false;
  }

  /** 四狮转向动画是否全部落位（CiningLionVisual.settled 的合取）。 */
  get lionsSettled(): boolean {
    return this.lionVisuals.every((lion) => lion.settled);
  }

  get alignedCount(): number {
    return kunningLionAlignedCount(this.ctx.state.lions);
  }

  private lionNearAndKnown(base: MapPoint): boolean {
    const feet = this.ctx.player?.position;
    if (!feet) return false;
    if (Math.hypot(feet.x - base.x, feet.y - base.y) > KUNNING_LION_REACH_TILES * this.tile) return false;
    return hasLineOfSight(this.ctx.room, feet, base);
  }

  // ------------------------------------------------------------------ 门扇构造与开合
  private buildGate(cells: readonly (readonly [number, number])[], kind: KunningGateKind): GateVisual {
    const geom = kunningGateGeometry(kind, cells, this.tile, this.mapHeight);
    const root = this.scene.add.container(0, 0).setDepth(geom.depth);
    const glow = this.scene.add.graphics();
    const frame = this.scene.add.graphics();
    this.drawGateFrame(frame, geom);

    const leaves: DoorLeaf[] = [true, false].map((left) => {
      const p = kunningGateLeafPlacement(geom, left);
      const container = this.scene.add.container(p.containerX, p.containerY);
      const image = this.scene.add
        .image(p.localX, p.localY, KUNNING_GATE_LEAF_TEXTURE)
        .setOrigin(p.originX, p.originY)
        .setDisplaySize(p.displayWidth, p.displayHeight);
      if (p.flipX) image.setFlipX(true);
      container.add(image);
      return { container, image, left };
    });

    root.add([glow, frame, ...leaves.map((leaf) => leaf.container)]);

    return {
      x: geom.cx,
      y: geom.thresholdY,
      geom,
      cellKeys: tileKeysOf(cells),
      root,
      frame,
      leaves,
      glow,
      open: 0,
      target: 0,
      speed: kind === 'inner' ? 1 / 1300 : 1 / 950,
    };
  }

  /** 落地朱红门柱（含白石柱础）+ 横贯两柱描金门楣（宝相花小饰）+ 门洞顶内檐柔影（画在 `(0,0)` root 内的世界坐标）。 */
  private drawGateFrame(g: Phaser.GameObjects.Graphics, geom: KunningGateGeometry): void {
    const { leftPierX, rightPierX, pierWidth, lintelTopY, lintelBottomY, thresholdY, cx } = geom;
    const drawPier = (x: number): void => {
      const w = pierWidth;
      const bodyTop = lintelTopY;
      const bodyBottom = thresholdY - 13;
      // 落地投影
      g.fillStyle(0x1b0b08, 0.24);
      g.fillRect(x - w / 2 + 3, bodyTop + 4, w, bodyBottom - bodyTop + 10);
      // 柱身深朱红 + 左受光面 + 右背光暗面
      g.fillStyle(0x8e241b, 1);
      g.fillRect(x - w / 2, bodyTop, w, bodyBottom - bodyTop);
      g.fillStyle(0xc94a35, 1);
      g.fillRect(x - w / 2 + 2, bodyTop, 5, bodyBottom - bodyTop);
      g.fillStyle(0xdc6850, 0.65);
      g.fillRect(x - w / 2 + 2, bodyTop, 1.6, bodyBottom - bodyTop);
      g.fillStyle(0x5d140f, 1);
      g.fillRect(x + w / 2 - 4, bodyTop, 4, bodyBottom - bodyTop);
      // 柱身细暗金线脚与三道铜箍
      g.lineStyle(1.2, 0xd9ab58, 0.6);
      g.lineBetween(x - w / 2 + 0.8, bodyTop, x - w / 2 + 0.8, bodyBottom);
      g.lineBetween(x + w / 2 - 0.8, bodyTop, x + w / 2 - 0.8, bodyBottom);
      for (const cy of [lintelTopY + 7, bodyTop + (bodyBottom - bodyTop) * 0.52, bodyBottom - 10]) {
        g.fillStyle(0x8b5d23, 0.95);
        g.fillRect(x - w / 2, cy - 2, w, 4.5);
        g.fillStyle(0xe5bd68, 0.85);
        g.fillRect(x - w / 2, cy - 2, w, 1.4);
      }
      // 白石柱础（覆盆鼓墩 + 方础盘，压在 thresholdY 门槛线附近）
      const plinthW = w + 10;
      g.fillStyle(0x8a8576, 1);
      g.fillRoundedRect(x - plinthW / 2, thresholdY - 8, plinthW, 14, 3);
      g.fillStyle(0xdcd7c6, 1);
      g.fillRoundedRect(x - plinthW / 2 + 1, thresholdY - 9, plinthW - 2, 11, 3);
      g.fillStyle(0xefece0, 1);
      g.fillEllipse(x, thresholdY - 10, plinthW - 4, 8);
      g.lineStyle(1.4, 0x8e8979, 0.9);
      g.strokeEllipse(x, thresholdY - 10, plinthW - 4, 8);
      g.lineBetween(x - plinthW / 2 + 2, thresholdY + 2, x + plinthW / 2 - 2, thresholdY + 2);
    };
    drawPier(leftPierX);
    drawPier(rightPierX);

    // 门楣横梁（横贯两柱并略挑檐，朱红底 + 描金线 + 中央宝相花小饰，非四瓣十字封条）
    const beamLeft = leftPierX - pierWidth / 2 - 5;
    const beamRight = rightPierX + pierWidth / 2 + 5;
    const beamW = beamRight - beamLeft;
    const beamH = lintelBottomY - lintelTopY;
    g.fillStyle(0x1c0a07, 0.28);
    g.fillRect(beamLeft + 3, lintelTopY + 4, beamW, beamH);
    g.fillStyle(0x7d1d16, 1);
    g.fillRect(beamLeft, lintelTopY, beamW, beamH);
    g.fillStyle(0xb53c2b, 1);
    g.fillRect(beamLeft, lintelTopY + 2, beamW, 4);
    g.fillStyle(0xdcb062, 0.9);
    g.fillRect(beamLeft, lintelTopY, beamW, 1.8);
    g.fillRect(beamLeft, lintelBottomY - 2.4, beamW, 2.4);
    // 额枋分格细金线（低对比）
    for (let k = 1; k < 6; k += 1) {
      const x = beamLeft + (beamW * k) / 6;
      g.lineStyle(1, 0xd8a958, 0.22);
      g.lineBetween(x, lintelTopY + 4, x, lintelBottomY - 4);
    }
    // 中央宝相花小饰（八瓣小花，非十字）
    const fx = cx;
    const fy = lintelTopY + beamH / 2;
    for (let p = 0; p < 8; p += 1) {
      const a = (p * Math.PI) / 4;
      g.fillStyle(p % 2 === 0 ? 0xe8c26e : 0xc99a3f, 1);
      g.fillEllipse(fx + Math.cos(a) * 4.6, fy + Math.sin(a) * 4.2, 4.2, 2.8);
    }
    g.fillStyle(0xf8dc92, 1);
    g.fillCircle(fx, fy, 2.6);
    g.lineStyle(1.4, 0x8a5a1e, 0.85);
    g.strokeCircle(fx, fy, 6.8);

    // 门洞顶内浅暗内檐投影（紧贴门楣下沿的柔暗过渡，让门洞有纵深）
    for (let band = 0; band < 5; band += 1) {
      g.fillStyle(0x1c0a08, (0.2 - band * 0.036));
      g.fillRect(
        geom.leftAxisX,
        lintelBottomY + band * 3,
        geom.netWidth,
        3.2,
      );
    }
  }

  private doorStateSig(): string {
    const raw = this.ctx.state as KunningContext['state'] & {
      innerGateOpen?: unknown;
      yangxinOpen?: unknown;
    };
    return `${this.innerOpenFromState() ? 1 : 0}|${this.yangxinOpenFromState() ? 1 : 0}|${String(raw.lions?.join(','))}`;
  }

  private innerOpenFromState(): boolean {
    const raw = (this.ctx.state as KunningContext['state'] & { innerGateOpen?: unknown }).innerGateOpen;
    if (typeof raw === 'boolean') return raw;
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw > 0;
    return areKunningLionsAligned(this.ctx.state.lions);
  }

  private yangxinOpenFromState(): boolean {
    const raw = (this.ctx.state as KunningContext['state'] & { yangxinOpen?: unknown }).yangxinOpen;
    if (typeof raw === 'boolean') return raw || this.yangxinOpenFlag || this.ctx.state.completed === true;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return raw > 0 || this.yangxinOpenFlag || this.ctx.state.completed === true;
    }
    return this.yangxinOpenFlag || this.ctx.state.completed === true;
  }

  /**
   * 按 `ctx.state` 真值立即同步门扇开合比例、心防显隐（幂等；`instant=false` 时只更新目标比例平滑过渡）。
   * 场景可直接调 `syncDoorsFromState()`（无参）。
   */
  syncDoorsFromState(instant = true): void {
    const innerOpen = this.innerOpenFromState();
    const yangxinOpen = this.yangxinOpenFromState();
    this.innerGate.target = innerOpen ? 1 : 0;
    this.yangxinGate.target = yangxinOpen ? 1 : 0;
    if (instant) {
      this.innerGate.open = this.innerGate.target;
      this.yangxinGate.open = this.yangxinGate.target;
      if (innerOpen) this.soulVisible = true;
    }
    this.lastDoorStateSig = this.doorStateSig();
    this.syncGatesVisual(0);
    this.drawBarrier();
  }

  // ------------------------------------------------------------------ 外部控制
  setClueRevealed(revealed: boolean): void {
    this.clueRevealed = revealed;
  }

  setPoolRevealed(revealed: boolean): void {
    this.poolRevealed = revealed;
  }

  // ------------------------------------------------------------------ 交互
  nearPool(feet: MapPoint): boolean {
    const reach = KUNNING_POOL_REACH_TILES * this.tile;
    const center = tileCenter(this.ctx.room, KUNNING_POINTS.frontPoolCenter[0], KUNNING_POINTS.frontPoolCenter[1]);
    if (distance(feet, center) <= reach) return true;
    return this.lions.some((lion) => distance(feet, { x: lion.x, y: lion.y }) <= reach);
  }

  nearInnerGate(feet: MapPoint): boolean {
    const center = tileCenter(this.ctx.room, KUNNING_POINTS.innerGate[0], KUNNING_POINTS.innerGate[1]);
    return distance(feet, center) <= KUNNING_INNER_GATE_REACH_TILES * this.tile;
  }

  nearestLion(feet: MapPoint): LionEntry | null {
    const reach = KUNNING_LION_REACH_TILES * this.tile;
    let best: LionEntry | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const lion of this.lions) {
      const d = distance(feet, { x: lion.x, y: lion.y });
      if (d > reach || d >= bestDistance) continue;
      const cell = KUNNING_POINTS.lions[lion.index];
      const key = cell ? `${cell[0]},${cell[1]}` : '';
      const playerKey = `${Math.floor(feet.x / this.tile)},${Math.floor(feet.y / this.tile)}`;
      if (key && !this.ctx.visible.has(key) && key !== playerKey) continue;
      const losTarget = cell
        ? tileCenter(this.ctx.room, cell[0], cell[1])
        : { x: lion.x, y: lion.y };
      if (!hasLineOfSight(this.ctx.room, feet, losTarget)) continue;
      best = lion;
      bestDistance = d;
    }
    return best;
  }

  action(): KunningAction | null {
    if (this.destroyed) return null;
    const player = this.ctx.player;
    if (!player) return null;
    const lion = this.nearestLion(player.position);
    if (!lion) return null;
    const at = { x: lion.x, y: lion.y - this.tile * 0.2 };
    return {
      label: KUNNING_ACTIONS.rotateLion,
      at,
      priority: 10,
      id: `lion:${lion.index}`,
      run: () => this.rotateLion(lion.index),
    };
  }

  private rotateLion(index: number): void {
    const result = rotateKunningLion(this.ctx.state, index);
    if (!result.ok) {
      if (result.reason === 'no-clue') this.ctx.notify(KUNNING_NOTICES.lionNoClue);
      else if (result.reason === 'lions-locked') this.ctx.notify(KUNNING_NOTICES.lionLocked);
      // 未转动（无手谕/已锁死）只发低沉石碰声，不播泉水铃误导「出水了」。
      playSfx(this.scene, CH01_KITCHEN_ASSET_KEYS.audio.latch, { volume: 0.28, rate: 0.65 });
      return;
    }
    const entry = this.lions[index];
    if (entry) {
      const nextDir = kunningLionDirection(this.ctx.state.lions, index);
      entry.visual.rotateTo(nextDir, result.aligned, this.ctx.reduced);
    }
    this.lionTurnCount += 1;
    this.ctx.changed();
    // 真正拨动狮头才播泉水转动声（对准正解时音调略扬）。
    playSfx(this.scene, KUNNING_ASSET_KEYS.sfx.waterChime, {
      volume: 0.5,
      rate: result.aligned ? 1.16 : 0.94,
    });
    if (result.solved) {
      this.waterConvergedFlag = true;
      this.changedToSolved();
      this.ctx.notify(KUNNING_NOTICES.lionsSolved);
    } else if (result.aligned) {
      this.ctx.notify(KUNNING_NOTICES.lionAligned);
    } else {
      this.ctx.notify(KUNNING_NOTICES.lionMisaligned);
    }
    this.lastLionSignature = this.lionSignature();
  }

  private changedToSolved(): void {
    this.poolRevealed = true;
    this.clueRevealed = true;
    this.soulVisible = true;
    this.lastDoorStateSig = this.doorStateSig();
    this.syncDoorTargetsFromState();
  }

  // ------------------------------------------------------------------ 演出入口
  /** 4-B 水脉贯通：入池四处暖金白水花与莲池清波亮起（与入池涟漪同一视觉，无外圈管网）。 */
  playWaterConverge(options: { playSound?: boolean } = {}): void {
    this.waterConvergedFlag = true;
    this.pulseBoost = 1;
    this.poolRevealed = true;
    if (!this.ctx.reduced) this.scene.cameras.main.shake(360, 0.0022);
    for (const feeder of this.waterLayout.feeders) {
      const p = feeder.poolPoint;
      this.burst(p.x, p.y, this.ctx.reduced ? 4 : 14, 0xdff6f3, 110, 0.95);
      this.burst(p.x, p.y, this.ctx.reduced ? 3 : 10, 0xffe4a3, 90, 1.1);
    }
    if (options.playSound !== false) {
      playSfx(this.scene, KUNNING_ASSET_KEYS.sfx.heartForm, { volume: 0.72 });
    }
    this.drawFeederWater();
    this.drawPoolGlow();
  }

  /** @deprecated 兼容别名，统一走 `playWaterConverge`。 */
  playHeartForm(): void {
    this.playWaterConverge();
  }

  /** 2-B 弹退：光膜荡开波纹 + 镜头轻震（reduced 只闪膜）。 */
  playBarrierBounce(): void {
    this.barrierRipple = 1;
    this.barrierBounceCount += 1;
    if (!this.ctx.reduced) this.scene.cameras.main.shake(180, 0.003);
    else this.barrierFlash = Math.max(this.barrierFlash, 0.6);
  }

  /** 2-B「解」刺膜：白光匕首落点火星四溅 + 光膜波荡。 */
  playDaggerStrike(): void {
    this.daggerStrikeCount += 1;
    this.barrierRipple = 1;
    this.barrierFlash = 1;
    const g = this.innerGate.geom;
    this.burst(g.cx, g.leafTopY + g.leafHeight * 0.5, this.ctx.reduced ? 6 : 16, 0xfff2c4, 150, 0.9);
    if (!this.ctx.reduced) this.scene.cameras.main.shake(160, 0.003);
  }

  /**
   * 4-B 心防碎裂：光膜化作金粉消散。
   * 音效去重：唯一发声源为场景 `runCue('barrier-shatter')`（其内部已播一次 `barrierShatter`），
   * 故本方法默认 `playSound` 为 false；独立非 runCue 调用方需要发声时显式传 `{ playSound: true }`。
   */
  shatterBarrier(options: { playSound?: boolean } = {}): void {
    this.soulVisible = true;
    this.barrierRipple = 1;
    this.barrierFlash = 1;
    const g = this.innerGate.geom;
    const cx = g.cx;
    const cy = g.leafTopY + g.leafHeight * 0.5;
    this.burst(cx, cy, this.ctx.reduced ? 10 : 42, 0xffe1a6, 230, 1.25);
    this.burst(cx, cy, this.ctx.reduced ? 4 : 18, 0xcfefff, 170, 0.95);
    if (!this.ctx.reduced) this.scene.cameras.main.shake(300, 0.004);
    else this.scene.cameras.main.flash(60, 255, 240, 200);
    if (options.playSound === true) {
      playSfx(this.scene, KUNNING_ASSET_KEYS.sfx.barrierShatter, { volume: 0.72 });
    }
    this.barrier.setVisible(false);
  }

  /**
   * 4-B 正殿朱门缓缓向内敞开。
   * 音效口径：当前场景 `runCue('door-open')` 本身**不播** `gateOpen`，故 `playSound` 默认 true 由本方法播一次；
   * 若 lead 后续把 `gateOpen` 统一挪到 `runCue('door-open')` 播放，请改为 `openInnerGate(true, { playSound: false })`。
   */
  openInnerGate(animate = true, options: { playSound?: boolean } = {}): void {
    if (animate && !this.ctx.reduced) this.innerGate.target = 1;
    else {
      this.innerGate.open = 1;
      this.innerGate.target = 1;
    }
    if (options.playSound !== false) {
      playSfx(this.scene, KUNNING_ASSET_KEYS.sfx.gateOpen, { volume: 0.66 });
    }
    this.syncGatesVisual(0);
  }

  /**
   * 6-A 养心殿偏门开启：置偏门 puzzle 内部开启标记并把门扇开合驱动到 1（`animate=false` 或 reduced 立即到位）。
   * 碰撞 `refreshRoom()` 由场景在对应剧情节点调用（本方法不写 `state.completed`，避免误触发章节完成）。
   * 音效去重：唯一发声源为场景 `runCue('gate-open-gold')`（已播一次 `gateOpen`），故 `playSound` 默认 false。
   */
  openYangxinGate(animate = true, options: { playSound?: boolean } = {}): void {
    this.yangxinOpenFlag = true;
    if (animate && !this.ctx.reduced) {
      this.yangxinGate.target = 1;
    } else {
      this.yangxinGate.open = 1;
      this.yangxinGate.target = 1;
    }
    this.lastDoorStateSig = this.doorStateSig();
    const g = this.yangxinGate.geom;
    this.burst(g.cx, g.leafTopY + g.leafHeight * 0.55, this.ctx.reduced ? 8 : 26, 0xffe2a8, 190, 1.0);
    if (options.playSound === true) {
      playSfx(this.scene, KUNNING_ASSET_KEYS.sfx.gateOpen, { volume: 0.6, rate: 0.95 });
    }
    this.syncGatesVisual(0);
  }

  private burst(x: number, y: number, count: number, color: number, speed: number, life: number): void {
    if (this.ctx.reduced) return;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * TWO_PI + (i % 3) * 0.35;
      const s = speed * (0.45 + ((i * 37) % 10) / 16);
      this.particles.push({
        x: x + Math.cos(a) * 20,
        y: y + Math.sin(a) * 14,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 26,
        life: life * (0.65 + ((i * 13) % 7) / 12),
        maxLife: life,
        size: 1.8 + (i % 3) * 0.7,
        color,
      });
    }
    if (this.particles.length > 180) this.particles.splice(0, this.particles.length - 180);
  }

  private lionSignature(): string {
    return this.ctx.state.lions.slice(0, KUNNING_LION_COUNT).join('');
  }

  private syncDoorTargetsFromState(instant = false): void {
    const sig = this.doorStateSig();
    if (!instant && sig === this.lastDoorStateSig) return;
    this.lastDoorStateSig = sig;
    const innerOpen = this.innerOpenFromState();
    const yangxinOpen = this.yangxinOpenFromState();
    this.innerGate.target = innerOpen ? 1 : 0;
    this.yangxinGate.target = yangxinOpen ? 1 : 0;
    if (innerOpen) this.soulVisible = true;
  }

  private syncLionsFromState(): void {
    const sig = this.lionSignature();
    if (sig === this.lastLionSignature) return;
    this.lastLionSignature = sig;
    for (const entry of this.lions) {
      const dir = kunningLionDirection(this.ctx.state.lions, entry.index);
      const aligned = isKunningLionAligned(this.ctx.state.lions, entry.index);
      entry.visual.setState(dir, aligned);
    }
    this.syncDoorTargetsFromState();
    this.waterConvergedFlag = this.aligned;
    this.soulVisible = this.aligned;
    if (this.aligned) this.poolRevealed = true;
  }

  /**
   * 立即将四狮视觉朝向、落位与水流状态同步到当前逻辑 `ctx.state.lions`（跳过/读档/状态收尾幂等调用）。
   * 同时把门扇与心防按状态真值落位。
   */
  forceSettleLionsToState(): void {
    if (this.destroyed) return;
    for (const entry of this.lions) {
      const dir = kunningLionDirection(this.ctx.state.lions, entry.index);
      const aligned = isKunningLionAligned(this.ctx.state.lions, entry.index);
      entry.visual.snapToTarget(dir, aligned);
    }
    this.lastLionSignature = this.lionSignature();
    this.waterConvergedFlag = this.aligned;
    this.soulVisible = this.aligned;
    if (this.aligned) {
      this.poolRevealed = true;
      this.clueRevealed = true;
    }
    this.syncDoorsFromState(true);
    this.drawFeederWater();
    this.drawPoolGlow();
    this.drawBarrier();
  }

  // ------------------------------------------------------------------ 帧循环
  /**
   * 只推进视觉（石狮转向、狮嘴水弧、落水水花、导水槽水线与入池涟漪、心防光膜、门扇开合与粒子）。
   * 不改 `state.lions`、不触发 `ctx.changed()`/`notify`/解谜回调；对话/演出冻结世界时应调用本方法保持画面流动。
   */
  updateVisual(dtMs: number): void {
    if (this.destroyed) return;
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, 120) : 0;
    this.syncGateReveal();
    if (dt > 0) {
      this.time += dt;
      if (this.barrierRipple > 0) this.barrierRipple = Math.max(0, this.barrierRipple - dt / 520);
      if (this.barrierFlash > 0) this.barrierFlash = Math.max(0, this.barrierFlash - dt / 240);
      if (this.pulseBoost > 0) this.pulseBoost = Math.max(0, this.pulseBoost - dt / 900);
    }
    for (const lion of this.lionVisuals) lion.update(dt, this.ctx.reduced);
    this.drawFeederWater();
    this.drawBarrier();
    this.drawPoolGlow();
    this.syncGatesVisual(dt);
    this.updateParticles(dt);
  }

  /** 正常世界推进：先做状态→视觉的逻辑同步（外改 lions/门状态时收敛），再复用 `updateVisual(dtMs)`。 */
  update(dtMs: number): void {
    if (this.destroyed) return;
    this.syncLionsFromState();
    this.syncDoorTargetsFromState();
    this.updateVisual(dtMs);
  }

  private syncGateReveal(): void {
    let full = false;
    let explored = false;
    for (const key of this.innerGate.cellKeys) {
      if (this.ctx.visible.has(key)) {
        full = true;
        break;
      }
      if (this.ctx.explored.has(key)) explored = true;
    }
    if (!full) {
      const feet = this.ctx.player?.position;
      if (feet) {
        const c = tileCenter(this.ctx.room, KUNNING_POINTS.innerGate[0], KUNNING_POINTS.innerGate[1]);
        if (distance(feet, c) <= 4.2 * this.tile && hasLineOfSight(this.ctx.room, feet, c)) full = true;
      }
    }
    this.gateReveal = full ? 'full' : explored ? 'explored' : 'hidden';
  }

  // ------------------------------------------------------------------ 导水浅槽与入池水花
  /**
   * 静态浅石砌导水浅槽 / 岸沿石唇：温暖青白石边 + 浅干槽底（平时渠内无青水，不画固定流向水线），
   * 4 条正交直线均在狮座靠池一侧到池岸之间，无石钵、无外圈管网。
   */
  private drawFeederStone(): void {
    const g = this.feederStone;
    g.clear();
    for (const feeder of this.waterLayout.feeders) {
      const { start, end } = feeder;
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      // 地面柔影
      g.lineStyle(24, CINING_PUZZLE_COLORS.shadow, 0.14);
      g.lineBetween(start.x, start.y + 4, end.x, end.y + 4);
      // 青白石槽身外沿与受光石面
      g.lineStyle(22, 0xb8b2a0, 1);
      g.lineBetween(start.x, start.y, end.x, end.y);
      g.lineStyle(19, 0xded8c8, 1);
      g.lineBetween(start.x, start.y, end.x, end.y);
      // 浅槽干底（暖灰褐石底，干爽无青水）
      g.lineStyle(12, 0xb2ac9a, 1);
      g.lineBetween(start.x, start.y, end.x, end.y);
      g.lineStyle(8, 0xa29c8a, 0.95);
      g.lineBetween(start.x, start.y, end.x, end.y);
      // 两侧石唇高光线（读作敞口浅石槽而非双圆管）
      for (const side of [-1, 1]) {
        g.lineStyle(1.6, 0xf4efe2, 0.88);
        g.lineBetween(
          start.x + nx * 8.2 * side,
          start.y + ny * 8.2 * side,
          end.x + nx * 8.2 * side,
          end.y + ny * 8.2 * side,
        );
      }
      // 石缝阴刻（中段一道，细而淡）
      const mx = (start.x + end.x) / 2;
      const my = (start.y + end.y) / 2;
      g.lineStyle(1.4, 0x7f796a, 0.42);
      g.lineBetween(mx - nx * 9, my - ny * 9, mx + nx * 9, my + ny * 9);

      // 靠池一端的岸沿石唇小吐水口（石质方唇，不是灰圆盘井盖）
      const vertical = Math.abs(dy) >= Math.abs(dx);
      g.fillStyle(0xded8c8, 1);
      if (vertical) {
        g.fillRoundedRect(end.x - 12, end.y - 5, 24, 10, 2);
        g.fillStyle(0xf3efe4, 1);
        g.fillRect(end.x - 11, end.y - 5, 22, 2);
        g.fillStyle(0x8e8878, 0.7);
        g.fillRect(end.x - 8, end.y + 2, 16, 2);
      } else {
        g.fillRoundedRect(end.x - 5, end.y - 12, 10, 24, 2);
        g.fillStyle(0xf3efe4, 1);
        g.fillRect(end.x - 5, end.y - 11, 2, 22);
      }
    }
  }

  /**
   * 通水石槽与入池涟漪：仅当该狮 `aligned && settled`（`lion.flowing`）时点亮槽内清水，
   * 并在池面 `poolPoint` 处画暖金+白色扩散涟漪圈与落水微光；四狮全解时叠加全池清波（见 `drawPoolGlow`）。
   */
  private drawFeederWater(): void {
    const g = this.feederWater;
    g.clear();
    const reduced = this.ctx.reduced;
    let anyFlowing = false;
    for (const feeder of this.waterLayout.feeders) {
      const lion = this.lionVisuals[feeder.lionIndex];
      if (!lion?.flowing) continue;
      anyFlowing = true;
      const { start, end, poolPoint } = feeder;
      // 槽内流动清水
      g.lineStyle(8, CINING_PUZZLE_COLORS.water, 0.92);
      g.lineBetween(start.x, start.y, end.x, end.y);
      g.lineStyle(3, CINING_PUZZLE_COLORS.waterLight, 0.95);
      g.lineBetween(start.x, start.y, end.x, end.y);
      // 石唇到池水落点的短水帘衔接
      g.lineStyle(5, CINING_PUZZLE_COLORS.waterLight, 0.48);
      g.lineBetween(end.x, end.y, poolPoint.x, poolPoint.y);

      if (!reduced) {
        for (let k = 0; k < 3; k += 1) {
          const t = (this.time * 0.0011 + k / 3 + feeder.lionIndex * 0.13) % 1;
          const x = start.x + (end.x - start.x) * t;
          const y = start.y + (end.y - start.y) * t;
          g.fillStyle(CINING_PUZZLE_COLORS.waterFoam, 0.86);
          g.fillCircle(x, y, 2.4);
        }
      }

      // 入池点暖金微光 + 暖金外圈 + 白水同心涟漪
      const glowPulse = reduced ? 0.85 : 0.75 + 0.25 * Math.sin(this.time * 0.005 + feeder.lionIndex);
      g.fillStyle(0xffd98a, (0.16 + this.pulseBoost * 0.12) * glowPulse);
      g.fillEllipse(poolPoint.x, poolPoint.y, 66, 28);
      for (let r = 0; r < 3; r += 1) {
        const t = reduced ? (r + 1) / 3 : (this.time * 0.00095 + r / 3 + feeder.lionIndex * 0.17) % 1;
        const rx = 8 + t * 34;
        const ry = 3.5 + t * 14;
        g.lineStyle(2, 0xf7d488, (1 - t) * 0.62);
        g.strokeEllipse(poolPoint.x, poolPoint.y, rx * 2, ry * 2);
        g.lineStyle(1.6, CINING_PUZZLE_COLORS.waterFoam, (1 - t) * 0.88);
        g.strokeEllipse(poolPoint.x, poolPoint.y - 1, rx * 1.5, ry * 1.4);
      }
      if (!reduced) {
        for (let s = 0; s < 4; s += 1) {
          const phase = (this.time / 460 + s * 0.25 + feeder.lionIndex * 0.2) % 1;
          const ox = (s - 1.5) * 8;
          const oy = -Math.sin(phase * Math.PI) * 9;
          g.fillStyle(0xffffff, (1 - phase) * 0.8);
          g.fillCircle(poolPoint.x + ox, poolPoint.y + oy, 1.8);
        }
      }
    }
    g.setVisible(anyFlowing);
  }

  /** 莲池水面柔和暖金微光与清波（全解/汇泉后满池暖金清波；无爱心、无外圈管网）。 */
  private drawPoolGlow(): void {
    const g = this.poolGlow;
    g.clear();
    if (!this.clueRevealed) {
      g.setVisible(false);
      return;
    }
    g.setVisible(true);
    const alpha = this.poolRevealed ? 0.6 : 0.3;
    const reduced = this.ctx.reduced;
    for (let r = 0; r < this.waterLayout.pondRects.length; r += 1) {
      const rect = this.waterLayout.pondRects[r]!;
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      const pulse = reduced ? 0.85 : 0.72 + 0.28 * Math.sin(this.time * 0.0026 + r * 1.7);
      if (this.aligned || this.waterConvergedFlag) {
        g.fillStyle(0xffe3a1, (0.07 + this.pulseBoost * 0.07) * pulse);
        g.fillEllipse(cx, cy, rect.width * 0.96, rect.height * 0.96);
        for (let k = 0; k < 3; k += 1) {
          const t = reduced ? (k + 1) / 4 : (this.time * 0.00035 + k / 3 + r * 0.2) % 1;
          g.lineStyle(2, 0xffe9b8, (1 - t) * 0.34 * alpha);
          g.strokeEllipse(cx, cy, rect.width * (0.25 + t * 0.65), rect.height * (0.2 + t * 0.68));
        }
      } else {
        for (let k = 0; k < 2; k += 1) {
          const ox = (k === 0 ? -0.22 : 0.24) * rect.width;
          const oy = (k === 0 ? 0.24 : -0.2) * rect.height;
          const t = reduced ? 0.5 : (this.time * 0.00042 + k * 0.5 + r * 0.25) % 1;
          g.lineStyle(2, 0xffe2a0, (1 - t) * 0.24 * alpha * pulse);
          g.strokeEllipse(cx + ox, cy + oy, 30 + t * 70, 14 + t * 34);
        }
      }
    }
  }

  /**
   * 心防光膜：精确覆盖净门洞矩形 `[cx-netWidth/2, cx+netWidth/2] × [thresholdY-leafHeight, thresholdY]`，
   * 柔和金紫/朱金法阵光幕（多层柔色带 + 流动丝光纹 + 呼吸柔边 + 小型法印，无硬白斜杠铁丝感），
   * 雾态 `gateAlpha` 与 `gateReveal` 同步收敛透明度，depth 高于门扇贴图。
   */
  private drawBarrier(): void {
    const g = this.barrier;
    g.clear();
    const fogAlpha = this.gateAlpha(this.innerGate.cellKeys);
    const revealAlpha = (this.gateReveal === 'full' ? 1 : 0.4) * fogAlpha;
    if (!this.barrierVisible || revealAlpha <= 0.01) {
      g.setVisible(false);
      return;
    }

    const geom = this.innerGate.geom;
    const w = geom.netWidth;
    const h = geom.leafHeight;
    const left = geom.cx - w / 2;
    const top = geom.thresholdY - h;
    const cx = geom.cx;
    const cy = top + h / 2;
    const reveal = this.gateReveal === 'full' ? 1 : 0.55;
    const masterAlpha = revealAlpha * reveal;
    const pulse = this.ctx.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(this.time * 0.0028);
    const flash = this.barrierFlash;
    const ripple = this.barrierRipple;
    g.setVisible(true);

    // 多层柔和渐变幕帘（24 条平滑色带在金、朱金、柔紫之间缓慢流动，无硬边色阶）
    const bands = 24;
    const bandH = h / bands;
    for (let i = 0; i < bands; i += 1) {
      const k = i / (bands - 1);
      const flow = this.ctx.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(k * Math.PI * 2 - this.time * 0.0018);
      const col = k < 0.5
        ? mixColor(0xf4cd82, 0xc2a0f5, k * 2 * (0.55 + flow * 0.45))
        : mixColor(0xc2a0f5, 0xf2b878, (k - 0.5) * 2 * (0.6 + (1 - flow) * 0.4));
      const wave = this.ctx.reduced ? 0 : Math.sin(k * 9 - this.time * 0.003) * 0.018;
      const alpha = (0.16 + wave + pulse * 0.035 + flash * 0.16) * masterAlpha;
      g.fillStyle(col, Math.max(0.04, alpha));
      g.fillRect(left, top + i * bandH, w, bandH + 0.6);
    }
    // 内芯柔亮层与外晕光层（多层半透明叠加出柔光膜厚度）
    g.fillStyle(0xffe6b3, (0.06 + pulse * 0.03) * masterAlpha);
    g.fillRect(left + 14, top + 14, w - 28, h - 28);
    g.fillStyle(0xd7b9ff, 0.05 * masterAlpha);
    g.fillRect(left - 4, top - 4, w + 8, h + 8);

    // 流动金色丝光波纹（平滑正弦曲线细线，极淡，不挡门钉细节）
    for (let line = 0; line < 4; line += 1) {
      const baseY = top + h * (0.2 + line * 0.2);
      const phase = this.ctx.reduced ? line : (this.time * 0.0014 + line * 1.3) % TWO_PI;
      g.lineStyle(1.5, line % 2 === 0 ? 0xffe4ad : 0xe7d0ff, (0.2 + pulse * 0.08) * masterAlpha);
      g.beginPath();
      for (let s = 0; s <= 24; s += 1) {
        const u = s / 24;
        const px = left + 8 + u * (w - 16);
        const py = baseY + Math.sin(u * Math.PI * 2 + phase) * 5;
        if (s === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.strokePath();
    }

    // 柔和呼吸金边 + 内圈淡紫细线（矩形贴合门洞，圆角很小）
    g.lineStyle(3.2, 0xf2cd7e, (0.66 + pulse * 0.16 + flash * 0.25) * masterAlpha);
    g.strokeRoundedRect(left, top, w, h, 8);
    g.lineStyle(1.8, 0xe4ccff, (0.5 + pulse * 0.12) * masterAlpha);
    g.strokeRoundedRect(left + 6, top + 6, w - 12, h - 12, 5);

    // 中央小型心防法印：双圈 + 八方位刻线 + 小菱印（克制尺寸与透明度）
    const sealR = 32 + pulse * 2;
    g.lineStyle(2, 0xf7d998, (0.42 + flash * 0.2) * masterAlpha);
    g.strokeCircle(cx, cy, sealR);
    g.lineStyle(1.3, 0xe5d2ff, (0.34 + flash * 0.2) * masterAlpha);
    g.strokeCircle(cx, cy, sealR - 7);
    const spin = this.ctx.reduced ? 0 : this.time * 0.00035;
    for (let k = 0; k < 8; k += 1) {
      const a = (k * Math.PI) / 4 + spin;
      g.lineStyle(1.6, 0xf7d998, 0.36 * masterAlpha);
      g.lineBetween(
        cx + Math.cos(a) * (sealR - 6),
        cy + Math.sin(a) * (sealR - 6),
        cx + Math.cos(a) * (sealR + 5),
        cy + Math.sin(a) * (sealR + 5),
      );
    }
    const dr = 12;
    g.lineStyle(2, 0xffe3a6, (0.55 + flash * 0.2) * masterAlpha);
    g.beginPath();
    g.moveTo(cx, cy - dr);
    g.lineTo(cx + dr, cy);
    g.lineTo(cx, cy + dr);
    g.lineTo(cx - dr, cy);
    g.closePath();
    g.strokePath();
    g.fillStyle(0xffe3a6, 0.16 * masterAlpha);
    g.fillCircle(cx, cy, 5);

    // 弹退/刺膜扩散波环
    if (ripple > 0) {
      const rK = 1 - ripple;
      g.lineStyle(3.5, 0xfff0c8, rK * 0.72 * masterAlpha);
      g.strokeRoundedRect(
        left - rK * 36,
        top - rK * 20,
        w + rK * 72,
        h + rK * 40,
        8 + rK * 10,
      );
    }
  }

  private syncGatesVisual(dt: number): void {
    for (const gate of [this.innerGate, this.yangxinGate]) {
      if (dt > 0 && gate.open !== gate.target) {
        const step = gate.speed * dt;
        if (gate.open < gate.target) gate.open = Math.min(gate.target, gate.open + step);
        else gate.open = Math.max(gate.target, gate.open - step);
      }
      const eased = easeOutCubic(gate.open);
      const scaleX = kunningGateLeafScaleX(gate.open);
      for (const leaf of gate.leaves) {
        // 左右叶各自容器 pivot 在外门轴：绕外门轴收拢到 0.10，右叶镜像关系在容器内保持。
        leaf.container.setScale(scaleX, 1);
      }
      const reveal = this.gateAlpha(gate.cellKeys);
      gate.root.setAlpha(reveal).setVisible(reveal > 0.02);

      const g = gate.glow;
      g.clear();
      gate.glow.setVisible(reveal > 0.02);
      if (reveal > 0.02) {
        const gm = gate.geom;
        // 殿内暖暗纵深渐变幕（在门叶/门楣之后：关门时被不透明门扇完全遮盖；开门后看到的是殿内进深而非户外石砖）
        const bands = 28;
        const bandH = gm.leafHeight / bands;
        for (let i = 0; i < bands; i += 1) {
          const k = i / (bands - 1);
          const col = k < 0.7
            ? mixColor(0x24100e, 0x3f1e17, k / 0.7)
            : mixColor(0x3f1e17, 0x7a462c, (k - 0.7) / 0.3);
          g.fillStyle(col, 1);
          g.fillRect(gm.leftAxisX, gm.lintelBottomY + i * bandH, gm.netWidth, bandH + 0.8);
        }
        // 门槛内侧暖金地面柔光（由下往上平滑衰减，无椭圆硬边）
        for (let k = 0; k < 10; k += 1) {
          g.fillStyle(0xffd98e, (0.2 * (1 - k / 10)) * (0.35 + 0.65 * eased));
          g.fillRect(gm.leftAxisX, gm.thresholdY - (k + 1) * 5, gm.netWidth, 5.15);
        }
      }
    }
  }

  private gateAlpha(cells: readonly string[]): number {
    let full = false;
    let explored = false;
    for (const key of cells) {
      if (this.ctx.visible.has(key)) {
        full = true;
        break;
      }
      if (this.ctx.explored.has(key)) explored = true;
    }
    if (full) return 1;
    const feet = this.ctx.player?.position;
    if (feet) {
      for (const cell of cells) {
        const [c, r] = cell.split(',').map((n) => Number(n));
        const center = tileCenter(this.ctx.room, c ?? 32, r ?? 20);
        if (distance(feet, center) <= 4.6 * this.tile && hasLineOfSight(this.ctx.room, feet, center)) return 1;
      }
    }
    return explored ? 0.55 : 0;
  }

  private updateParticles(dt: number): void {
    const g = this.fxGraphics;
    g.clear();
    if (dt > 0) {
      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const p = this.particles[i];
        if (!p) continue;
        p.life -= dt / 1000;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * (dt / 1000);
        p.y += p.vy * (dt / 1000);
        p.vy += 120 * (dt / 1000);
      }
    }
    for (const p of this.particles) {
      const a = Math.max(0, Math.min(1, p.life / p.maxLife));
      g.fillStyle(p.color, a * 0.88);
      g.fillCircle(p.x, p.y, p.size * (0.45 + a * 0.55));
    }
  }

  // ------------------------------------------------------------------ 调试
  debug(): Record<string, unknown> {
    return {
      aligned: this.aligned,
      count: this.alignedCount,
      alignedCount: this.alignedCount,
      lions: this.lions.map((entry) => ({
        index: entry.index,
        name: KUNNING_LION_ORDER[entry.index] ?? `lion${entry.index}`,
        direction: kunningLionDirection(this.ctx.state.lions, entry.index),
        target: KUNNING_LION_TARGET[entry.index] ?? 0,
        aligned: isKunningLionAligned(this.ctx.state.lions, entry.index),
        settled: entry.visual.settled,
        flowing: entry.visual.flowing,
      })),
      clue: this.ctx.state.edictClue === true,
      clueRevealed: this.clueRevealed,
      poolRevealed: this.poolRevealed,
      barrierVisible: this.barrierVisible,
      barrierBounces: this.barrierBounceCount,
      barrierBounceCount: this.barrierBounceCount,
      daggerStrikes: this.daggerStrikeCount,
      daggerStrikeCount: this.daggerStrikeCount,
      turnCount: this.lionTurnCount,
      lionsSettled: this.lionsSettled,
      waterConverged: this.waterConverged,
      heartVisible: this.heartVisible,
      waterwaysFlowing: this.lionVisuals.map((lion) => lion.flowing),
      feederChannels: this.waterLayout.feeders.length,
      spillPaths: this.waterLayout.spillPaths.length,
      bowls: this.waterLayout.bowls.length,
      soulBroken: this.soulVisible,
      innerGateOpen: Math.round(this.innerGate.open * 100) / 100,
      yangxinGateOpen: Math.round(this.yangxinGate.open * 100) / 100,
      particles: this.particles.length,
      visualTimeMs: Math.round(this.time),
      lionVisualScale: KUNNING_LION_VISUAL_SCALE,
      initial: [...KUNNING_LION_INITIAL],
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const entry of this.lions) entry.visual.destroy();
    this.lions.length = 0;
    this.lionVisuals.length = 0;
    this.feederStone.destroy();
    this.feederWater.destroy();
    this.fxGraphics.destroy();
    this.barrier.destroy();
    this.poolGlow.destroy();
    // root 容器 preDestroy 会销毁其全部子节点（frame/glow/两叶容器及 image），不要二次销毁子对象。
    for (const gate of [this.innerGate, this.yangxinGate]) gate.root.destroy();
  }
}

function distance(a: MapPoint, b: MapPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
