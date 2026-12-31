/**
 * 通用石狮水系表现（Phaser Graphics / Image，视觉无判定）。
 *
 * - `WaterwayVisual`（原 CiningWaterways）：环形接龙的长槽 + 石钵 + 逐段流水/水光，
 *   支持任意 N 段，`links` 缺省按 i→(i+1)%N 接龙；
 * - `drawFeederStone / drawFeederWater / drawPoolGlow`：直入池模式的短石槽、槽内清水与入池涟漪、
 *   莲池暖金清波（原 KunningPuzzles 的绘制循环）；
 * - `syncLionVisuals`：状态 → 石狮视觉朝向/对齐的公共同步循环。
 */
import Phaser from 'phaser';
import { LAYERS } from '../../../render/layers';
import type { MapPoint } from '../../../map/types';
import { PUZZLE_COLORS, PUZZLE_TEXTURES } from './theme';
import type { FeederChannel, PondWorldRect } from './waterway-geometry';
import {
  bakeGraphics,
  destroyBakedGraphics,
  nextGraphicsBakeKey,
  type BakedGraphics,
} from '../../../render/graphics-bake';

export interface WaterwayLayoutLike {
  readonly bases: readonly MapPoint[];
  readonly inlets: readonly MapPoint[];
  readonly outlets: readonly MapPoint[];
  readonly bowls: readonly MapPoint[];
  readonly links?: readonly number[];
}

/**
 * 石狮水槽与水流：长槽 + 石钵 + 逐段流动的水线。
 *
 * 槽体始终可见（石质），只有对准的那一段才亮水；`reduced` 时水线静止。
 * 水槽不是判定的一部分（判定只看石狮朝向），它是把判定画出来的唯一视觉。
 */
export class WaterwayVisual {
  private readonly scene: Phaser.Scene;
  private readonly channels: Phaser.GameObjects.Graphics;
  private readonly flow: Phaser.GameObjects.Graphics;
  /** 静态石槽烘焙贴图（性能优化：2640 条指令不再每帧重新三角化；失败则为 null 走原 Graphics）。 */
  private channelsBaked: BakedGraphics | null = null;
  private readonly channelsKey: string;
  private readonly sparkles: Phaser.GameObjects.Image[] = [];
  private readonly layout: WaterwayLayoutLike;
  /** 第 i 段水槽通往第几个石钵（缺省按环形 i→(i+1)%N 连接）。 */
  private readonly links?: readonly number[];
  private aligned: readonly boolean[];
  private time = 0;
  private staticFlowKey = '';

  constructor(options: {
    readonly scene: Phaser.Scene;
    readonly layout: WaterwayLayoutLike;
    readonly tileSize: number;
    readonly links?: readonly number[];
  }) {
    const linkSource = options.links ?? options.layout.links;
    this.scene = options.scene;
    this.channelsKey = nextGraphicsBakeKey('waterway-channels');
    this.layout = options.layout;
    this.links = linkSource ? [...linkSource] : undefined;
    this.aligned = Array.from({ length: this.segmentCount() }, () => false);
    this.channels = options.scene.add.graphics().setDepth(LAYERS.props + 4);
    this.flow = options.scene.add.graphics().setDepth(LAYERS.props + 5);
    this.drawChannels();
    for (const bowl of this.layout.bowls) {
      this.sparkles.push(
        options.scene.add
          .image(bowl.x, bowl.y, PUZZLE_TEXTURES.echoGlow)
          .setDisplaySize(118, 118)
          .setTint(0xc8f2f4)
          .setAlpha(0)
          .setDepth(LAYERS.props + 3),
      );
    }
  }

  private segmentCount(): number {
    return Math.max(this.layout.outlets.length, this.layout.bowls.length);
  }

  /** 第 i 尊出口水槽的终点（未传 links 时取第 (i+1)%N 入口）。 */
  private channelTarget(i: number): MapPoint {
    const link = this.links?.[i];
    if (link !== undefined) {
      const bowl = this.layout.bowls[link];
      if (bowl) return bowl;
    }
    return this.layout.inlets[(i + 1) % this.layout.inlets.length] ?? this.layout.outlets[i]!;
  }

  /** 某个石钵是否已接水（未传 links 时仍是第 (i+3)%N 段来水）。 */
  private isBowlFilled(bowlIndex: number): boolean {
    if (!this.links) return this.aligned[(bowlIndex + 3) % 4] ?? false;
    return this.links.some((target, lionIndex) => target === bowlIndex && this.aligned[lionIndex] === true);
  }

  /** 静态槽体：每尊出口 → 下一尊入口的长槽（嵌莲子的石槽）+ 石钵。 */
  private drawChannels(): void {
    const g = this.channels;
    g.clear();
    const count = this.segmentCount();
    for (let i = 0; i < count; i += 1) {
      const from = this.layout.outlets[i]!;
      const to = this.channelTarget(i);
      const horizontal = Math.abs(to.x - from.x) >= Math.abs(to.y - from.y);
      const x0 = Math.min(from.x, to.x);
      const y0 = Math.min(from.y, to.y);
      const span = horizontal ? Math.abs(to.x - from.x) : Math.abs(to.y - from.y);

      // 地面柔影（偏移 4px），让浅色石槽离开地砖
      g.fillStyle(PUZZLE_COLORS.shadow, 0.15);
      if (horizontal) g.fillRoundedRect(x0 - 4, y0 - 12 + 4, span + 8, 24, 11);
      else g.fillRoundedRect(x0 - 12 + 4, y0 - 4, 24, span + 8, 11);

      // 石槽厚边与受光面：暖白石槽身、磨圆边、窄阴槽
      g.lineStyle(26, PUZZLE_COLORS.stoneDeep, 0.9);
      g.lineBetween(from.x, from.y, to.x, to.y);
      g.lineStyle(21, PUZZLE_COLORS.stoneLight, 1);
      g.lineBetween(from.x, from.y, to.x, to.y);
      g.lineStyle(2, PUZZLE_COLORS.stoneHigh, 0.82);
      if (horizontal) g.lineBetween(from.x, from.y - 7.5, to.x, to.y - 7.5);
      else g.lineBetween(from.x - 7.5, from.y, to.x - 7.5, to.y);
      // 凹槽内壁：浅槽肩 + 干槽底
      g.lineStyle(12, PUZZLE_COLORS.stone, 1);
      g.lineBetween(from.x, from.y, to.x, to.y);
      g.lineStyle(8, PUZZLE_COLORS.stoneDark, 0.92);
      g.lineBetween(from.x, from.y, to.x, to.y);
      // 嵌莲子：低对比金粟，与莲座、金线呼应；不再像白铆钉
      const steps = 6;
      for (let s = 1; s < steps; s += 1) {
        const t = s / steps;
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t;
        g.fillStyle(PUZZLE_COLORS.bronzeDeep, 0.75);
        g.fillCircle(x + 0.8, y + 1.3, 2.8);
        g.fillStyle(PUZZLE_COLORS.gold, 0.86);
        g.fillCircle(x, y, 2.1);
      }
      // 石槽分节缝：横跨石沿的短阴刻 + 受光边，打断统一的管状外形
      const seams = Math.max(2, Math.round(span / 58));
      for (let s = 1; s < seams; s += 1) {
        const t = s / seams;
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t;
        if (horizontal) {
          g.lineStyle(1.8, PUZZLE_COLORS.stoneDeep, 0.46).lineBetween(x, y - 10.5, x + 2, y + 10.5);
          g.lineStyle(1.2, PUZZLE_COLORS.stoneHigh, 0.46).lineBetween(x + 3, y - 10.5, x + 5, y + 10.5);
        } else {
          g.lineStyle(1.8, PUZZLE_COLORS.stoneDeep, 0.46).lineBetween(x - 10.5, y, x + 10.5, y + 2);
          g.lineStyle(1.2, PUZZLE_COLORS.stoneHigh, 0.46).lineBetween(x - 10.5, y + 3, x + 10.5, y + 5);
        }
      }
    }
    // 石钵：暖石圆钵 + 金线口沿；通水时内里变青水色，干时只留石阴
    for (let i = 0; i < this.layout.bowls.length; i += 1) {
      const bowl = this.layout.bowls[i]!;
      g.fillStyle(PUZZLE_COLORS.stoneDeep, 0.28);
      g.fillCircle(bowl.x + 2, bowl.y + 4, 29);
      g.fillStyle(PUZZLE_COLORS.stoneDeep, 1);
      g.fillCircle(bowl.x, bowl.y, 27);
      g.fillStyle(PUZZLE_COLORS.stoneLight, 1);
      g.fillCircle(bowl.x, bowl.y, 24);
      g.lineStyle(2, PUZZLE_COLORS.stoneHigh, 0.82);
      g.strokeCircle(bowl.x, bowl.y, 23);
      // 钵沿八瓣浅刻：与狮座的十六瓣莲纹同一种石刻语言
      for (let p = 0; p < 8; p += 1) {
        const angle = (Math.PI * 2 * p) / 8 + Math.PI / 8;
        g.lineStyle(1.6, PUZZLE_COLORS.stoneDeep, 0.46).lineBetween(
          bowl.x + Math.cos(angle) * 22,
          bowl.y + Math.sin(angle) * 22,
          bowl.x + Math.cos(angle) * 14,
          bowl.y + Math.sin(angle) * 14,
        );
      }
      g.fillStyle(PUZZLE_COLORS.stone, 1);
      g.fillCircle(bowl.x, bowl.y, 19);
      g.fillStyle(PUZZLE_COLORS.stoneDeep, 0.9);
      g.fillCircle(bowl.x, bowl.y + 1, 15.5);
      g.fillStyle(this.isBowlFilled(i) ? PUZZLE_COLORS.water : PUZZLE_COLORS.stoneDark, 1);
      g.fillCircle(bowl.x, bowl.y, 13);
      g.lineStyle(2, PUZZLE_COLORS.gold, 0.58);
      g.strokeCircle(bowl.x, bowl.y + 1, 17.5);
    }
    this.bakeChannels();
  }

  /** 石槽/石钵是静态矢量层：画完立即烘焙成贴图；后续对准状态变化时原地重烘同一张纹理。 */
  private bakeChannels(): void {
    if (this.channelsBaked) {
      const rebaked = bakeGraphics(this.scene, this.channels, this.channelsKey, this.channelsBaked.image);
      if (rebaked) {
        this.channelsBaked = rebaked;
        return;
      }
      destroyBakedGraphics(this.scene, this.channelsBaked);
      this.channelsBaked = null;
    }
    const baked = bakeGraphics(this.scene, this.channels, this.channelsKey);
    if (baked) {
      this.channelsBaked = baked;
      return;
    }
    // 烘焙不可用（假场景/超尺寸）：保留原 Graphics 可见，行为与改动前一致。
    this.channels.setVisible(true);
  }

  /** 由狮身实际落位驱动，而非一按交互就把尚未转到的槽点亮。 */
  syncLions(lions: readonly { readonly flowing: boolean }[]): void {
    if (
      lions.length === this.aligned.length &&
      lions.every((lion, index) => lion.flowing === this.aligned[index])
    ) {
      return;
    }
    this.aligned = lions.map((lion) => lion.flowing);
    this.drawChannels();
  }

  update(dtMs: number, reduced: boolean): void {
    this.time += dtMs;
    if (reduced) {
      const key = `${this.aligned.join(',')}|${this.sparkles.length}`;
      if (key === this.staticFlowKey) return;
      this.staticFlowKey = key;
    } else {
      this.staticFlowKey = '';
    }
    const g = this.flow;
    g.clear();
    const count = this.segmentCount();
    for (let i = 0; i < count; i += 1) {
      if (!this.aligned[i]) continue;
      const from = this.layout.outlets[i]!;
      const to = this.channelTarget(i);
      // 水线主体
      g.lineStyle(7, PUZZLE_COLORS.water, 0.95);
      g.lineBetween(from.x, from.y, to.x, to.y);
      g.lineStyle(2.5, PUZZLE_COLORS.waterLight, 0.9);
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
          g.fillStyle(PUZZLE_COLORS.waterFoam, 0.82);
          g.fillCircle(x, y, 3.2);
        }
      }
    }
    // 石钵水光：该段通水时亮
    for (let i = 0; i < this.layout.bowls.length; i += 1) {
      const filled = this.isBowlFilled(i);
      const pulse = reduced ? 1 : 0.72 + 0.28 * Math.sin(this.time / 420 + i);
      this.sparkles[i]?.setAlpha(filled ? 0.42 * pulse : 0);
    }
  }

  destroy(): void {
    this.channels.destroy();
    destroyBakedGraphics(this.scene, this.channelsBaked);
    this.channelsBaked = null;
    this.flow.destroy();
    for (const sparkle of this.sparkles) sparkle.destroy();
    this.sparkles.length = 0;
  }
}

/* ------------------------------------------------------------------ *
 * 直入池短石槽 / 清水 / 莲池清波
 * ------------------------------------------------------------------ */

/** 静态浅石砌导水浅槽 / 岸沿石唇（温暖青白石边 + 浅干槽底）。 */
export function drawFeederStone(g: Phaser.GameObjects.Graphics, feeders: readonly FeederChannel[]): void {
  g.clear();
  for (const feeder of feeders) {
    const { start, end } = feeder;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    // 地面柔影
    g.lineStyle(24, PUZZLE_COLORS.shadow, 0.14);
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

export interface FeederWaterDrawOptions {
  readonly feeders: readonly FeederChannel[];
  readonly flowing: (feeder: FeederChannel, index: number) => boolean;
  readonly time: number;
  readonly reduced: boolean;
  readonly pulseBoost: number;
}

/**
 * 通水石槽与入池涟漪：仅当该狮 `flowing` 时点亮槽内清水，并在 `poolPoint` 画暖金+白色扩散涟漪圈。
 * 返回是否有任意一条在通水（调用方据此 setVisible）。
 */
export function drawFeederWater(
  g: Phaser.GameObjects.Graphics,
  options: FeederWaterDrawOptions,
): boolean {
  const { feeders, time, reduced, pulseBoost } = options;
  g.clear();
  let anyFlowing = false;
  for (let index = 0; index < feeders.length; index += 1) {
    const feeder = feeders[index]!;
    if (!options.flowing(feeder, index)) continue;
    anyFlowing = true;
    const { start, end, poolPoint } = feeder;
    // 槽内流动清水
    g.lineStyle(8, PUZZLE_COLORS.water, 0.92);
    g.lineBetween(start.x, start.y, end.x, end.y);
    g.lineStyle(3, PUZZLE_COLORS.waterLight, 0.95);
    g.lineBetween(start.x, start.y, end.x, end.y);
    // 石唇到池水落点的短水帘衔接
    g.lineStyle(5, PUZZLE_COLORS.waterLight, 0.48);
    g.lineBetween(end.x, end.y, poolPoint.x, poolPoint.y);

    if (!reduced) {
      for (let k = 0; k < 3; k += 1) {
        const t = (time * 0.0011 + k / 3 + feeder.lionIndex * 0.13) % 1;
        const x = start.x + (end.x - start.x) * t;
        const y = start.y + (end.y - start.y) * t;
        g.fillStyle(PUZZLE_COLORS.waterFoam, 0.86);
        g.fillCircle(x, y, 2.4);
      }
    }

    // 入池点暖金微光 + 暖金外圈 + 白水同心涟漪
    const glowPulse = reduced ? 0.85 : 0.75 + 0.25 * Math.sin(time * 0.005 + feeder.lionIndex);
    g.fillStyle(0xffd98a, (0.16 + pulseBoost * 0.12) * glowPulse);
    g.fillEllipse(poolPoint.x, poolPoint.y, 66, 28);
    for (let r = 0; r < 3; r += 1) {
      const t = reduced ? (r + 1) / 3 : (time * 0.00095 + r / 3 + feeder.lionIndex * 0.17) % 1;
      const rx = 8 + t * 34;
      const ry = 3.5 + t * 14;
      g.lineStyle(2, 0xf7d488, (1 - t) * 0.62);
      g.strokeEllipse(poolPoint.x, poolPoint.y, rx * 2, ry * 2);
      g.lineStyle(1.6, PUZZLE_COLORS.waterFoam, (1 - t) * 0.88);
      g.strokeEllipse(poolPoint.x, poolPoint.y - 1, rx * 1.5, ry * 1.4);
    }
    if (!reduced) {
      for (let s = 0; s < 4; s += 1) {
        const phase = (time / 460 + s * 0.25 + feeder.lionIndex * 0.2) % 1;
        const ox = (s - 1.5) * 8;
        const oy = -Math.sin(phase * Math.PI) * 9;
        g.fillStyle(0xffffff, (1 - phase) * 0.8);
        g.fillCircle(poolPoint.x + ox, poolPoint.y + oy, 1.8);
      }
    }
  }
  return anyFlowing;
}

export interface PoolGlowDrawOptions {
  readonly pondRects: readonly PondWorldRect[];
  readonly clueRevealed: boolean;
  readonly poolRevealed: boolean;
  readonly aligned: boolean;
  readonly converged: boolean;
  readonly time: number;
  readonly reduced: boolean;
  readonly pulseBoost: number;
}

/** 莲池水面柔和暖金微光与清波（全解/汇泉后满池暖金清波）。 */
export function drawPoolGlow(
  g: Phaser.GameObjects.Graphics,
  options: PoolGlowDrawOptions,
): void {
  const { pondRects, reduced, time, pulseBoost } = options;
  g.clear();
  if (!options.clueRevealed) {
    g.setVisible(false);
    return;
  }
  g.setVisible(true);
  const alpha = options.poolRevealed ? 0.6 : 0.3;
  for (let r = 0; r < pondRects.length; r += 1) {
    const rect = pondRects[r]!;
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    const pulse = reduced ? 0.85 : 0.72 + 0.28 * Math.sin(time * 0.0026 + r * 1.7);
    if (options.aligned || options.converged) {
      g.fillStyle(0xffe3a1, (0.07 + pulseBoost * 0.07) * pulse);
      g.fillEllipse(cx, cy, rect.width * 0.96, rect.height * 0.96);
      for (let k = 0; k < 3; k += 1) {
        const t = reduced ? (k + 1) / 4 : (time * 0.00035 + k / 3 + r * 0.2) % 1;
        g.lineStyle(2, 0xffe9b8, (1 - t) * 0.34 * alpha);
        g.strokeEllipse(cx, cy, rect.width * (0.25 + t * 0.65), rect.height * (0.2 + t * 0.68));
      }
    } else {
      for (let k = 0; k < 2; k += 1) {
        const ox = (k === 0 ? -0.22 : 0.24) * rect.width;
        const oy = (k === 0 ? 0.24 : -0.2) * rect.height;
        const t = reduced ? 0.5 : (time * 0.00042 + k * 0.5 + r * 0.25) % 1;
        g.lineStyle(2, 0xffe2a0, (1 - t) * 0.24 * alpha * pulse);
        g.strokeEllipse(cx + ox, cy + oy, 30 + t * 70, 14 + t * 34);
      }
    }
  }
}

/* ------------------------------------------------------------------ *
 * 状态 → 石狮视觉同步循环
 * ------------------------------------------------------------------ */

export interface LionVisualLike {
  setState(direction: number, aligned: boolean): void;
  rotateTo?(direction: number, aligned: boolean, instant: boolean): void;
  snapToTarget?(direction: number, aligned: boolean): void;
}

/** 把朝向/对齐数组同步到一组石狮视觉（瞬间落位或普通 setState）。 */
export function syncLionVisuals(
  visuals: readonly LionVisualLike[],
  directions: readonly number[],
  flags: readonly boolean[],
  instant = false,
): void {
  for (let index = 0; index < visuals.length; index += 1) {
    const visual = visuals[index];
    if (!visual) continue;
    const direction = directions[index] ?? 0;
    const aligned = flags[index] === true;
    if (instant && visual.snapToTarget) visual.snapToTarget(direction, aligned);
    else visual.setState(direction, aligned);
  }
}
