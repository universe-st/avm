/**
 * 通用竖向双扇宫门能力（配置驱动，纹理尺寸 / 门洞宽高 / 铺首位置 / 开启收拢比例均可配）。
 *
 * 提取自坤宁宫正殿内门与养心殿偏门：
 * - 单扇门叶纹理（左缘为外门轴、铺首靠中缝；右叶 flipX 镜像）由画布程序生成，
 *   尺寸与铺首/门钉位置全部按配置相对比例缩放（默认 160×320 与旧像素一致）；
 * - `palaceGateGeometry / LeafPlacement / LeafTextureToWorld / KnockerWorld / LeafScaleX`
 *   是纯几何；`drawPalaceGateFrame` 画落地朱柱 + 描金门楣 + 门洞顶内檐影。
 * - 坤宁宫 `kunning-puzzles.ts` 保留全部旧导出名并委托到这里。
 */
import Phaser from 'phaser';
import { characterDepth } from '../../../render/layers';
import type { MapPoint } from '../../../map/types';
import type { ExploreFeature, FeatureContext, FeatureRuntime } from '../../types';

/* ------------------------------------------------------------------ *
 * 配置
 * ------------------------------------------------------------------ */

export interface PalaceGateKindSpec {
  /** 净门宽（px）。 */
  readonly netWidth: number;
  /** 门扇高（px）。 */
  readonly leafHeight: number;
  /** 门扇开合速度（每秒比例；默认 1/1100）。 */
  readonly speed?: number;
}

export interface PalaceGateConfig {
  readonly textureKey: string;
  readonly textureWidth: number;
  readonly textureHeight: number;
  /** 铺首铜环中心在单叶纹理里的归一化位置与铜环外径占纹理宽比例。 */
  readonly knobs: {
    readonly u: number;
    readonly v: number;
    readonly ringDiameterRatio: number;
  };
  /** 开门时门叶 scaleX 收拢到的最小值。 */
  readonly openMinScale: number;
  readonly lintelHeight: number;
  readonly pierWidth: number;
  readonly pierOutset: number;
  /** 每种宫门的净宽/门扇高（key 如 'inner' / 'yangxin'）。 */
  readonly kinds: Readonly<Record<string, PalaceGateKindSpec>>;
}

export interface PalaceGateGeometry {
  readonly kind: string;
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

export interface PalaceGateLeafPlacement {
  readonly left: boolean;
  /** 叶容器世界坐标（pivot 恰在各自外门轴，开门 tween/scale 只绕外门轴收拢）。 */
  readonly containerX: number;
  readonly containerY: number;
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

/** 由门格数组推导宫门几何（`cx` 取门格中心列，`thresholdY` 取门格下缘地面线）。 */
export function palaceGateGeometry(
  config: Pick<PalaceGateConfig, 'kinds' | 'lintelHeight' | 'pierWidth' | 'pierOutset'>,
  kind: string,
  cells: readonly (readonly [number, number])[],
  tile: number,
  mapHeight: number,
): PalaceGateGeometry {
  const spec = config.kinds[kind];
  if (!spec) throw new Error(`palace-gate: 未配置宫门 kind "${kind}"`);
  const minC = Math.min(...cells.map(([c]) => c));
  const maxC = Math.max(...cells.map(([c]) => c));
  const maxR = Math.max(...cells.map(([, r]) => r));
  const cx = ((minC + maxC + 1) / 2) * tile;
  const thresholdY = (maxR + 1) * tile;
  const netWidth = spec.netWidth;
  const leafHeight = spec.leafHeight;
  const leafWidth = netWidth / 2;
  const lintelBottomY = thresholdY - leafHeight;
  const lintelTopY = lintelBottomY - config.lintelHeight;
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
    leftPierX: cx - (netWidth / 2 + config.pierOutset),
    rightPierX: cx + (netWidth / 2 + config.pierOutset),
    pierWidth: config.pierWidth,
    depth: characterDepth(thresholdY, mapHeight),
  };
}

/**
 * 两叶拼装参数（按 Phaser 4 `TransformerImage` 矩阵核实：origin(0,1) 时 `flipX` 将纹理 u 按
 * `x_local = -u * displayWidth` 映射进容器局部坐标）：
 * - 左叶：容器在 `(cx - netWidth/2, thresholdY)`，`localX=0` 不翻转 → 占 `[cx-netWidth/2, cx]`；
 * - 右叶：容器在 `(cx + netWidth/2, thresholdY)`，`localX=-leafWidth` + `flipX=true` → 占 `[cx, cx+netWidth/2]`。
 */
export function palaceGateLeafPlacement(geom: PalaceGateGeometry, left: boolean): PalaceGateLeafPlacement {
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
export function palaceGateLeafTextureToWorld(
  placement: PalaceGateLeafPlacement,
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

/** 关门状态下两扇门铜环中心的世界坐标（两环都在靠中缝区、分居中缝两侧）。 */
export function palaceGateKnockerWorld(
  geom: PalaceGateGeometry,
  knobs: { readonly u: number; readonly v: number } = { u: 0.68, v: 0.5 },
): { left: MapPoint; right: MapPoint } {
  return {
    left: palaceGateLeafTextureToWorld(palaceGateLeafPlacement(geom, true), knobs.u, knobs.v),
    right: palaceGateLeafTextureToWorld(palaceGateLeafPlacement(geom, false), knobs.u, knobs.v),
  };
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

/** 门扇开合比例（0 关 → 1 开）到绕外门轴 `scaleX` 的映射（easeOutCubic，收到 `openMinScale`）。 */
export function palaceGateLeafScaleX(openRatio: number, openMinScale: number): number {
  return 1 - (1 - openMinScale) * easeOutCubic(openRatio);
}

/* ------------------------------------------------------------------ *
 * 单叶纹理绘制（配置驱动；默认 160×320 与旧像素一致）
 * ------------------------------------------------------------------ */

export const DEFAULT_PALACE_GATE_TEXTURE = {
  width: 160,
  height: 320,
  baseWidth: 160,
  baseHeight: 320,
} as const;

/**
 * 画一扇宫门「单叶」：左缘外门轴梃、右缘合缝边梃、上下抹头、3×5 铜门钉、
 * 靠 `knobs.u` 处莲花铺首衔环。纹理尺寸/铺首位置按配置缩放。
 */
export function ensurePalaceGateLeafTexture(scene: Phaser.Scene, config: PalaceGateConfig): void {
  const key = config.textureKey;
  if (scene.textures.exists(key)) return;
  const W = config.textureWidth;
  const H = config.textureHeight;
  const sx = W / DEFAULT_PALACE_GATE_TEXTURE.baseWidth;
  const sy = H / DEFAULT_PALACE_GATE_TEXTURE.baseHeight;
  const sr = Math.min(sx, sy);
  const texture = scene.textures.createCanvas(key, W, H);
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
  ctx.fillRect(2 * sx, 2 * sy, W - 4 * sx, H - 4 * sy);

  // 淡淡竖木纹（低对比细线，零噪点雪花）
  for (let i = 0; i < 34; i += 1) {
    const gx = 15 * sx + ((i * 43 + 11) % Math.max(1, W - 30 * sx));
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,178,130,0.035)' : 'rgba(64,12,9,0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gx, 12 * sy);
    ctx.lineTo(gx, H - 12 * sy);
    ctx.stroke();
  }

  // 横向柔和漆面反光（不鼓包、不像红绒床垫）
  const sheen = ctx.createLinearGradient(12 * sx, 0, W - 10 * sx, 0);
  sheen.addColorStop(0, 'rgba(0,0,0,0.16)');
  sheen.addColorStop(0.22, 'rgba(255,196,148,0.09)');
  sheen.addColorStop(0.55, 'rgba(0,0,0,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = sheen;
  ctx.fillRect(12 * sx, 2 * sy, W - 14 * sx, H - 4 * sy);

  // 内凹心板框（朱漆裙板 + 细描金内线）
  ctx.fillStyle = 'rgba(92,20,15,0.24)';
  ctx.fillRect(24 * sx, 32 * sy, W - 44 * sx, H - 64 * sy);
  ctx.strokeStyle = 'rgba(54,10,8,0.45)';
  ctx.lineWidth = 1.5 * sr;
  ctx.strokeRect(24 * sx, 32 * sy, W - 44 * sx, H - 64 * sy);
  ctx.strokeStyle = 'rgba(230,176,92,0.32)';
  ctx.lineWidth = 1.2 * sr;
  ctx.strokeRect(28 * sx, 36 * sy, W - 52 * sx, H - 72 * sy);

  // 上下各一道较深朱漆横抹头（高 18px，细金线压边）
  for (const ry of [10 * sy, H - 28 * sy]) {
    ctx.fillStyle = '#791b14';
    ctx.fillRect(0, ry, W, 18 * sy);
    ctx.fillStyle = 'rgba(196,72,50,0.45)';
    ctx.fillRect(0, ry + 3 * sy, W, 2 * sy);
    ctx.fillStyle = 'rgba(236,190,104,0.80)';
    ctx.fillRect(0, ry, W, 1.8 * sy);
    ctx.fillRect(0, ry + 16.2 * sy, W, 1.8 * sy);
  }

  // 右缘合缝细边梃（深朱红 + 内高光 + 中缝暗影，使两扇合拢时中缝清晰）
  ctx.fillStyle = '#861f17';
  ctx.fillRect(W - 12 * sx, 0, 12 * sx, H);
  ctx.fillStyle = 'rgba(224,104,74,0.65)';
  ctx.fillRect(W - 12 * sx, 0, 1.6 * sx, H);
  ctx.fillStyle = 'rgba(32,7,5,0.88)';
  ctx.fillRect(W - 2.6 * sx, 0, 2.6 * sx, H);

  // 左缘门轴侧粗深色门轴梃（全高贯通）
  ctx.fillStyle = '#4b120e';
  ctx.fillRect(0, 0, 13 * sx, H);
  ctx.fillStyle = '#330a07';
  ctx.fillRect(0, 0, 3.5 * sx, H);
  ctx.fillStyle = '#9d3529';
  ctx.fillRect(10 * sx, 0, 2 * sx, H);
  ctx.fillStyle = 'rgba(214,170,88,0.6)';
  ctx.fillRect(12.2 * sx, 0, 1 * sx, H);
  // 三枚古铜轴箍（带轴销钉）
  for (const hy of [24 * sy, H / 2 - 7 * sy, H - 38 * sy]) {
    ctx.fillStyle = '#593b1c';
    ctx.fillRect(0, hy, 14 * sx, 14 * sy);
    ctx.fillStyle = 'rgba(230,190,102,0.85)';
    ctx.fillRect(0, hy, 14 * sx, 1.5 * sy);
    ctx.fillRect(0, hy + 12.5 * sy, 14 * sx, 1.5 * sy);
    ctx.fillStyle = '#8f6428';
    ctx.beginPath();
    ctx.arc(7 * sx, hy + 7 * sy, 3 * sr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8c46e';
    ctx.beginPath();
    ctx.arc(6.4 * sx, hy + 6.3 * sy, 1.3 * sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3 列 × 5 排鎏金门钉（暗金描边 + 柔和小高光，不大白斑噪点）
  const stud = (cx: number, cy: number, r: number): void => {
    ctx.fillStyle = 'rgba(38,12,8,0.42)';
    ctx.beginPath();
    ctx.arc(cx + 1 * sx, cy + 1.6 * sy, r + 0.8 * sr, 0, Math.PI * 2);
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
    ctx.lineWidth = 1.2 * sr;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,244,208,0.68)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.28, cy - r * 0.3, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const syBase of [58, 108, 158, 208, 258]) {
    for (const sxBase of [34, 60, 86]) stud(sxBase * sx, syBase * sy, 5.4 * sr);
  }

  // 铺首衔环（莲花底座 + 小铜环，中心在 knobs.u * W / knobs.v * H，环外径 = ratio * W）
  const kx = config.knobs.u * W;
  const ky = config.knobs.v * H;
  ctx.fillStyle = 'rgba(34,12,6,0.36)';
  ctx.beginPath();
  ctx.arc(kx + 1.5 * sx, ky + 3 * sy, 13 * sr, 0, Math.PI * 2);
  ctx.fill();
  // 八瓣莲花铺首底座
  for (let p = 0; p < 8; p += 1) {
    const a = (p * Math.PI) / 4;
    ctx.save();
    ctx.translate(kx + Math.cos(a) * 7.4 * sr, ky + Math.sin(a) * 7.4 * sr);
    ctx.rotate(a);
    ctx.fillStyle = p % 2 === 0 ? '#d5a247' : '#b98632';
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.2 * sr, 3.1 * sr, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(88,54,16,0.85)';
    ctx.lineWidth = 0.9 * sr;
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#6a4519';
  ctx.beginPath();
  ctx.arc(kx, ky, 6 * sr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9953b';
  ctx.beginPath();
  ctx.arc(kx, ky, 4.6 * sr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4d582';
  ctx.beginPath();
  ctx.arc(kx - 1.4 * sr, ky - 1.5 * sr, 1.5 * sr, 0, Math.PI * 2);
  ctx.fill();

  // 悬挂铜环（外径 = ringDiameterRatio * W）
  const ringLine = 3.6 * sr;
  const ringR = Math.max(1, (config.knobs.ringDiameterRatio * W) / 2 - ringLine / 2);
  const ringY = ky + 13 * sr;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(32,14,5,0.52)';
  ctx.lineWidth = 4.4 * sr;
  ctx.beginPath();
  ctx.arc(kx + 1 * sx, ringY + 2 * sy, ringR, 0, Math.PI * 2);
  ctx.stroke();
  const ringGrad = ctx.createLinearGradient(kx - ringR, ringY - ringR, kx + ringR, ringY + ringR);
  ringGrad.addColorStop(0, '#f5d582');
  ringGrad.addColorStop(0.45, '#c9973c');
  ringGrad.addColorStop(1, '#7c531b');
  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = ringLine;
  ctx.beginPath();
  ctx.arc(kx, ringY, ringR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,242,196,0.8)';
  ctx.lineWidth = 1.2 * sr;
  ctx.beginPath();
  ctx.arc(kx, ringY, ringR, Math.PI * 1.08, Math.PI * 1.52);
  ctx.stroke();
  // 环鼻扣
  ctx.fillStyle = '#d9aa4e';
  ctx.beginPath();
  ctx.arc(kx, ky + 6 * sy, 3 * sr, 0, Math.PI * 2);
  ctx.fill();

  // 门扇下沿踢脚暗部（很窄，不画额外贴花）
  const foot = ctx.createLinearGradient(0, H - 8 * sy, 0, H - 1 * sy);
  foot.addColorStop(0, 'rgba(24,7,4,0)');
  foot.addColorStop(1, 'rgba(24,7,4,0.3)');
  ctx.fillStyle = foot;
  ctx.fillRect(13 * sx, H - 8 * sy, W - 15 * sx, 7 * sy);

  texture.refresh();
  scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
}

/* ------------------------------------------------------------------ *
 * 门框绘制（落地朱柱 + 描金门楣 + 门洞顶内檐影）
 * ------------------------------------------------------------------ */

/** 画落地朱红门柱（含白石柱础）+ 横贯两柱描金门楣（宝相花小饰）+ 门洞顶内檐柔影。 */
export function drawPalaceGateFrame(g: Phaser.GameObjects.Graphics, geom: PalaceGateGeometry): void {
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
    g.fillStyle(0x1c0a08, 0.2 - band * 0.036);
    g.fillRect(geom.leftAxisX, geom.lintelBottomY + band * 3, geom.netWidth, 3.2);
  }
}

/* ------------------------------------------------------------------ *
 * ExploreFeature 定义
 * ------------------------------------------------------------------ */

export function parsePalaceGateConfig(raw: unknown): PalaceGateConfig {
  if (!raw || typeof raw !== 'object') throw new Error('palace-gate: 配置必须是对象');
  const input = raw as Partial<PalaceGateConfig>;
  if (typeof input.textureKey !== 'string' || input.textureKey.length === 0) {
    throw new Error('palace-gate: textureKey 必须是非空字符串');
  }
  const textureWidth = Number(input.textureWidth);
  const textureHeight = Number(input.textureHeight);
  if (!Number.isFinite(textureWidth) || textureWidth <= 0) throw new Error('palace-gate: textureWidth 必须是正数');
  if (!Number.isFinite(textureHeight) || textureHeight <= 0) throw new Error('palace-gate: textureHeight 必须是正数');
  const knobs = input.knobs;
  if (!knobs || typeof knobs !== 'object') throw new Error('palace-gate: 缺少 knobs');
  for (const [key, value] of Object.entries({ u: knobs.u, v: knobs.v, ringDiameterRatio: knobs.ringDiameterRatio })) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      throw new Error(`palace-gate: knobs.${key} 必须是正数`);
    }
  }
  if (knobs.u > 1 || knobs.v > 1) throw new Error('palace-gate: knobs.u/v 必须在 0..1');
  const openMinScale = Number(input.openMinScale);
  if (!Number.isFinite(openMinScale) || openMinScale <= 0 || openMinScale > 1) {
    throw new Error('palace-gate: openMinScale 必须在 (0,1]');
  }
  const lintelHeight = Number(input.lintelHeight);
  const pierWidth = Number(input.pierWidth);
  const pierOutset = Number(input.pierOutset);
  for (const [key, value] of Object.entries({ lintelHeight, pierWidth, pierOutset })) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new Error(`palace-gate: ${key} 必须是非负数`);
    }
  }
  if (!input.kinds || typeof input.kinds !== 'object' || Object.keys(input.kinds).length === 0) {
    throw new Error('palace-gate: kinds 不能为空');
  }
  const kinds: Record<string, PalaceGateKindSpec> = {};
  for (const [kind, spec] of Object.entries(input.kinds)) {
    if (!spec || typeof spec !== 'object') throw new Error(`palace-gate: kinds.${kind} 必须是对象`);
    const netWidth = Number(spec.netWidth);
    const leafHeight = Number(spec.leafHeight);
    if (!Number.isFinite(netWidth) || netWidth <= 0) throw new Error(`palace-gate: kinds.${kind}.netWidth 必须是正数`);
    if (!Number.isFinite(leafHeight) || leafHeight <= 0) throw new Error(`palace-gate: kinds.${kind}.leafHeight 必须是正数`);
    kinds[kind] = {
      netWidth,
      leafHeight,
      ...(spec.speed === undefined ? {} : { speed: spec.speed }),
    };
  }
  return {
    textureKey: input.textureKey,
    textureWidth,
    textureHeight,
    knobs: { u: knobs.u, v: knobs.v, ringDiameterRatio: knobs.ringDiameterRatio },
    openMinScale,
    lintelHeight,
    pierWidth,
    pierOutset,
    kinds,
  };
}

/** 通用能力：竖向双扇宫门（纹理 + 几何/开合参数，全部配置驱动）。 */
export const palaceGateFeature: ExploreFeature<PalaceGateConfig> = {
  id: 'palace-gate',
  title: '竖向双扇宫门',
  parseConfig: parsePalaceGateConfig,
  create(ctx: FeatureContext, cfg: PalaceGateConfig): FeatureRuntime {
    let destroyed = false;
    return {
      update(): void {},
      destroy(): void {
        destroyed = true;
      },
      actions(): readonly [] {
        return [];
      },
      markers() {
        if (destroyed) return [];
        return [];
      },
      debug() {
        return {
          mapId: ctx.mapId,
          textureKey: cfg.textureKey,
          textureSize: { width: cfg.textureWidth, height: cfg.textureHeight },
          openMinScale: cfg.openMinScale,
          kinds: Object.keys(cfg.kinds),
        };
      },
    };
  },
};
