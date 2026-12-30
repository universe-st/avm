/**
 * 通用「心防 / 空气墙」能力：纯规则 + 表现绘制 + ExploreFeature 定义。
 *
 * 规则提取自坤宁宫正殿内门心防：一道水平光膜只限制 y 方向越过 `stopY`，不改 x，
 * 在膜前 `gapPx` 处停住、不往回弹；`bandHalfWidthPx` 内才拦截，两侧自由通行。
 */
import type Phaser from 'phaser';
import type { MapPoint } from '../../../map/types';
import type { ExploreFeature, FeatureContext, FeatureRuntime } from '../../types';

/** 光膜前最小脚距（设计 px）：大于脚盒上探 30px 并留 6px 净空。 */
export const DEFAULT_BARRIER_GAP_PX = 36;

export interface BarrierConfig {
  /** 光膜所在世界 y（水平门槛线）。 */
  readonly membraneY: number;
  /** 门洞中心世界 x。 */
  readonly gateX: number;
  /** 拦截带宽半宽（世界 px）。 */
  readonly bandHalfWidthPx: number;
  /** 膜前最小脚距（世界 px；默认 36）。 */
  readonly gapPx?: number;
}

export interface BarrierStepResult {
  readonly position: MapPoint;
  /** 本帧确有朝膜推进且被光膜挡下（供场景做冷却节流后的波纹/音效反馈）。 */
  readonly blocked: boolean;
}

/** 心防/空气墙单步拦截（纯函数）：只钳 y、不改 x、不往回弹。 */
export function resolveBarrierStep(
  from: MapPoint,
  proposed: MapPoint,
  config: BarrierConfig,
): BarrierStepResult {
  const gapPx = config.gapPx ?? DEFAULT_BARRIER_GAP_PX;
  const stopY = config.membraneY + gapPx;
  // 已在膜北侧（异常摆放/读档）不强行拉扯，交还普通碰撞处理。
  if (from.y < config.membraneY) return { position: proposed, blocked: false };
  const withinBand =
    Math.abs(from.x - config.gateX) <= config.bandHalfWidthPx ||
    Math.abs(proposed.x - config.gateX) <= config.bandHalfWidthPx;
  if (!withinBand) return { position: proposed, blocked: false };
  if (proposed.y >= stopY) return { position: proposed, blocked: false };
  return {
    position: { x: proposed.x, y: stopY },
    blocked: proposed.y < from.y - 0.01,
  };
}

/** 十六进制颜色插值（供光膜色带复用）。 */
export function mixColor(a: number, b: number, t: number): number {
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

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

const TWO_PI = Math.PI * 2;

export interface BarrierMembraneGeom {
  readonly cx: number;
  readonly netWidth: number;
  readonly leafHeight: number;
  readonly thresholdY: number;
}

export interface BarrierMembraneDrawOptions {
  readonly geom: BarrierMembraneGeom;
  readonly time: number;
  readonly reduced: boolean;
  readonly masterAlpha: number;
  readonly pulse: number;
  readonly flash: number;
  readonly ripple: number;
}

/**
 * 在门洞矩形上画金紫/朱金法阵光膜（多层柔色带 + 流动丝光纹 + 呼吸柔边 + 法印 + 弹退波环）。
 * 调用方负责可见性与 `masterAlpha` 雾态收敛，并把 graphics 的 depth 放在门扇之上。
 */
export function drawBarrierMembrane(
  g: Phaser.GameObjects.Graphics,
  options: BarrierMembraneDrawOptions,
): void {
  const { geom, time, reduced, masterAlpha, pulse, flash, ripple } = options;
  const w = geom.netWidth;
  const h = geom.leafHeight;
  const left = geom.cx - w / 2;
  const top = geom.thresholdY - h;
  const cx = geom.cx;
  const cy = top + h / 2;

  // 多层柔和渐变幕帘（24 条平滑色带在金、朱金、柔紫之间缓慢流动，无硬边色阶）
  const bands = 24;
  const bandH = h / bands;
  for (let i = 0; i < bands; i += 1) {
    const k = i / (bands - 1);
    const flow = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(k * Math.PI * 2 - time * 0.0018);
    const col = k < 0.5
      ? mixColor(0xf4cd82, 0xc2a0f5, k * 2 * (0.55 + flow * 0.45))
      : mixColor(0xc2a0f5, 0xf2b878, (k - 0.5) * 2 * (0.6 + (1 - flow) * 0.4));
    const wave = reduced ? 0 : Math.sin(k * 9 - time * 0.003) * 0.018;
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
    const phase = reduced ? line : (time * 0.0014 + line * 1.3) % TWO_PI;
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
  const spin = reduced ? 0 : time * 0.00035;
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

/* ------------------------------------------------------------------ *
 * ExploreFeature 定义
 * ------------------------------------------------------------------ */

export type BarrierFeatureConfig = BarrierConfig;

export function parseBarrierConfig(raw: unknown): Required<BarrierConfig> {
  if (!raw || typeof raw !== 'object') throw new Error('barrier: 配置必须是对象');
  const input = raw as Partial<BarrierConfig>;
  const membraneY = Number(input.membraneY);
  const gateX = Number(input.gateX);
  const bandHalfWidthPx = Number(input.bandHalfWidthPx);
  const gapPx = input.gapPx === undefined ? DEFAULT_BARRIER_GAP_PX : Number(input.gapPx);
  if (!Number.isFinite(membraneY)) throw new Error('barrier: membraneY 必须是有限数字');
  if (!Number.isFinite(gateX)) throw new Error('barrier: gateX 必须是有限数字');
  if (!Number.isFinite(bandHalfWidthPx) || bandHalfWidthPx <= 0) {
    throw new Error('barrier: bandHalfWidthPx 必须是正数');
  }
  if (!Number.isFinite(gapPx) || gapPx < 0) throw new Error('barrier: gapPx 必须是非负数字');
  return { membraneY, gateX, bandHalfWidthPx, gapPx };
}

/** 通用能力：心防/空气墙（纯规则 + 门洞光膜表现）。 */
export const barrierFeature: ExploreFeature<Required<BarrierConfig>> = {
  id: 'barrier',
  title: '心防 / 空气墙',
  parseConfig: parseBarrierConfig,
  create(ctx: FeatureContext, cfg: Required<BarrierConfig>): FeatureRuntime {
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
        return [
          {
            id: 'barrier-membrane',
            kind: 'area' as const,
            label: '心防光膜',
            layer: 'world' as const,
          },
        ];
      },
      debug() {
        return { mapId: ctx.mapId, config: cfg };
      },
    };
  },
};
