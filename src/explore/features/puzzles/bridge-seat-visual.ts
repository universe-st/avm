/**
 * 通用桥座机关表现（Phaser）：半桥浮出、石莲/铜钟桥座、双闩。
 *
 * 从慈宁宫 `CiningBridgeVisual` / `CiningBridgeSeatVisual` / `CiningDoubleBoltsVisual`
 * 抽出的通用实现；贴图 key 与桥座立物艺术参数由配置注入。
 */
import Phaser from 'phaser';
import { LAYERS } from '../../../render/layers';
import type { MapPoint } from '../../../map/types';
import {
  bridgeGeometry,
  bridgeVisualState,
  type BridgeArtSpec,
  type BridgeSpan,
  type BridgeVisualStateOptions,
} from './gate-geometry';
import { PUZZLE_COLORS, PUZZLE_TEXTURES } from './theme';
import {
  bakeGraphics,
  destroyBakedGraphics,
  nextGraphicsBakeKey,
  type BakedGraphics,
} from '../../../render/graphics-bake';

/* ------------------------------------------------------------------ *
 * 半桥（浮出水面）
 * ------------------------------------------------------------------ */

export interface BridgeVisualOptions {
  readonly scene: Phaser.Scene;
  readonly bridge: BridgeSpan;
  readonly tileSize: number;
  readonly origin: { readonly x: number; readonly y: number };
  readonly surfaceY: number;
  readonly keySuffix: 'west' | 'east';
  /** 桥面贴图 key（由地图资源键注入）。 */
  readonly deckTexture: string;
  /** 可选：桥贴图栏杆比例/尺寸契约（默认 1344×576 / 138 / 444）。 */
  readonly bridgeArt?: BridgeArtSpec;
  /** 可选：升起/下沉两档视觉覆盖。 */
  readonly visualState?: BridgeVisualStateOptions;
}

/**
 * 半桥：从 `from`（桥座）铺到 `to`（池心边缘），贴图按 `length × height` 整格铺满；
 * 升起时容器从水下浮到原位并淡入、打波纹圈；`reduced` 直接落位只留静态水光。
 */
export class BridgeVisual {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly foam: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly tileSize: number;
  private readonly centerX: number;
  private readonly centerY: number;
  private readonly length: number;
  private readonly halfWidth: number;
  private readonly visualOptions: BridgeVisualStateOptions;
  private readonly tweens: Phaser.Tweens.Tween[] = [];
  private glowTimer: Phaser.Time.TimerEvent | null = null;
  private raised = false;
  private time = 0;

  constructor(options: BridgeVisualOptions) {
    const { scene, bridge, tileSize, origin } = options;
    this.scene = scene;
    this.tileSize = tileSize;
    this.visualOptions = options.visualState ?? {};

    // 摆放矩形与碰撞禁区读同一份纯几何（gate-geometry.ts）。
    const geometry = bridgeGeometry(bridge, tileSize, origin, options.bridgeArt);
    this.centerX = geometry.center.x;
    this.centerY = geometry.center.y;
    this.length = geometry.length;
    this.halfWidth = geometry.height / 2;
    const length = geometry.length;
    const deckH = geometry.height;

    const container = scene.add.container(this.centerX, this.centerY);
    container.setDepth(LAYERS.props + 3);
    const deck = scene.add
      .image(0, 0, options.deckTexture)
      .setOrigin(0.5, 0.5)
      .setDisplaySize(length, deckH);
    container.add(deck);

    this.container = container;
    this.foam = scene.add.graphics().setDepth(LAYERS.props + 2).setAlpha(0);
    this.glow = scene.add
      .image(this.centerX, this.centerY, PUZZLE_TEXTURES.echoGlow)
      .setDepth(LAYERS.props + 1)
      .setDisplaySize(length + tileSize, deckH + tileSize)
      .setAlpha(0)
      .setTint(0xbfeaf2);

    // 构造默认必须是「未升起」档。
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

  /** 直接落位（构造默认 / 读档 / 重进 / preview 初始 / 外部状态回滚）：不播动画。 */
  setRaisedInstant(raised: boolean): void {
    this.stopMotion();
    const visual = bridgeVisualState(raised, this.visualOptions);
    this.raised = visual.raised;
    this.container.setPosition(this.centerX, this.centerY + visual.sinkPx);
    this.container.setAlpha(visual.alpha);
    this.foam.clear();
    this.foam.setAlpha(0);
    this.glow.setAlpha(0);
  }

  /**
   * 桥座按下：从水下档上浮到水面原位并亮起，同时起泡沫环与金环。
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
    const lowered = bridgeVisualState(false, this.visualOptions);
    const raised = bridgeVisualState(true, this.visualOptions);
    this.raised = true;
    this.stopMotion();
    // 明确从水下档起步：即使容器之前被外部留在亮档，也要完整演一遍上浮。
    this.container.setPosition(this.centerX, this.centerY + lowered.sinkPx);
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
    const cx = this.centerX;
    const halfLen = this.length / 2 + this.tileSize * 0.6;
    for (let i = 0; i < 3; i += 1) {
      const p = Math.max(0, t - i * 0.16);
      if (p <= 0) continue;
      const grow = 1 - p;
      g.lineStyle(4 * grow + 1, PUZZLE_COLORS.waterFoam, 0.7 * grow);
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
 * 双闩
 * ------------------------------------------------------------------ */

/** 双闩：两枚铜闩，分别对应两侧桥；开 = 各自沿轴向缩回。 */
export class DoubleBoltsVisual {
  private readonly scene: Phaser.Scene;
  private readonly bars: { readonly image: Phaser.GameObjects.Image; readonly home: MapPoint; readonly side: 'west' | 'east' }[] = [];
  private readonly sockets: Phaser.GameObjects.Graphics;
  /** 静态闩槽烘焙贴图（性能优化：267 条指令不再每帧重新三角化）。 */
  private readonly socketsBaked: BakedGraphics | null;
  private readonly glint: Phaser.GameObjects.Graphics;
  private west = false;
  private east = false;
  private time = 0;
  private glintKey = '';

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
      this.sockets.fillStyle(PUZZLE_COLORS.woodDeep, 0.95);
      this.sockets.fillRoundedRect(cx - barLength / 2 - 4, center.y - 15, barLength + 8, 30, 9);
      this.sockets.lineStyle(3, PUZZLE_COLORS.goldDeep, 0.9);
      this.sockets.strokeRoundedRect(cx - barLength / 2 - 4, center.y - 15, barLength + 8, 30, 9);
    }
    // 门缝中央的闩扣（两枚闩合拢时压在上面）
    this.sockets.fillStyle(PUZZLE_COLORS.goldDeep, 0.95);
    this.sockets.fillCircle(center.x, center.y, 11);
    this.sockets.fillStyle(PUZZLE_COLORS.bronzeDeep, 1);
    this.sockets.fillCircle(center.x, center.y, 6);
    this.socketsBaked = bakeGraphics(scene, this.sockets, nextGraphicsBakeKey('bolt-sockets'));
    for (const side of ['west', 'east'] as const) {
      const dir = side === 'west' ? 1 : -1;
      const home = { x: center.x + dir * homeOffset, y: center.y };
      const bar = scene.add
        .image(home.x, home.y, PUZZLE_TEXTURES.boltBar)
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
    this.glintKey = '';
  }

  update(dtMs: number, reduced: boolean): void {
    this.time += dtMs;
    const bothOpen = this.west && this.east;
    const key = `${bothOpen ? 1 : 0}|${reduced ? 1 : 0}|${this.west ? 1 : 0}|${this.east ? 1 : 0}`;
    if (!bothOpen) {
      if (this.glintKey !== key) {
        this.glintKey = key;
        this.glint.clear();
      }
      return;
    }
    if (reduced && this.glintKey === key) return;
    this.glintKey = key;
    this.glint.clear();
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
    destroyBakedGraphics(this.scene, this.socketsBaked);
    this.glint.destroy();
  }
}

/* ------------------------------------------------------------------ *
 * 桥座立物（石莲 / 铜钟）
 * ------------------------------------------------------------------ */

export interface BridgeSeatArtSpec {
  /** 运行时贴图 key。 */
  readonly key: string;
  /** 贴图宽 ÷ 高。 */
  readonly aspect: number;
  /** 显示高度 = tileSize × heightRatio。 */
  readonly heightRatio: number;
  /** 底座下沿相对桥座 at.y 的偏移 = tileSize × footOffsetRatio。 */
  readonly footOffsetRatio: number;
  /** 光晕 / 声纹中心：从底座下沿往上数的高度比例（0..1）。 */
  readonly glowHeightRatio: number;
  /** 光晕直径 = 显示高度 × glowSizeRatio。 */
  readonly glowSizeRatio: number;
  readonly tint: number;
}

/** 桥座立物：西 = 石莲（可按下），东 = 铜钟（可摇响）。 */
export class BridgeSeatVisual {
  private readonly scene: Phaser.Scene;
  private readonly image: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly rings: Phaser.GameObjects.Graphics;
  private readonly center: MapPoint;
  private readonly side: 'west' | 'east';
  private readonly restY: number;
  private readonly ringX: number;
  private readonly ringY: number;
  private readonly ringRx: number;
  private readonly ringRy: number;
  private raised = false;
  private time = 0;
  private ringTime = -1;

  constructor(options: {
    readonly scene: Phaser.Scene;
    readonly at: MapPoint;
    readonly side: 'west' | 'east';
    readonly scale: number;
    readonly art: BridgeSeatArtSpec;
  }) {
    const { scene, at, side, scale } = options;
    this.scene = scene;
    this.side = side;
    this.center = at;
    const art = options.art;
    const height = scale * art.heightRatio;
    const width = height * art.aspect;
    const footY = at.y + scale * art.footOffsetRatio;
    const midY = footY - height / 2;
    const glowY = footY - height * art.glowHeightRatio;
    this.restY = midY;
    this.ringX = at.x;
    this.ringY = glowY;
    this.ringRx = width * 0.4;
    this.ringRy = width * 0.12;
    // 接地软影：立物有了底座后需要一点接触阴影，避免像浮在地砖上。
    this.shadow = scene.add
      .image(at.x, footY - 3, PUZZLE_TEXTURES.echoGlow)
      .setDisplaySize(width * 0.98, height * 0.16)
      .setTint(PUZZLE_COLORS.shadow)
      .setAlpha(0.4)
      .setDepth(LAYERS.props + 2);
    this.glow = scene.add
      .image(at.x, glowY, PUZZLE_TEXTURES.echoGlow)
      .setDisplaySize(height * art.glowSizeRatio, height * art.glowSizeRatio)
      .setTint(art.tint)
      .setAlpha(0.22)
      .setDepth(LAYERS.props + 3);
    // 声纹是瞬时世界特效：压在角色之上（否则站在铃前摇铃时声纹会被自己的贴图挡住）。
    this.rings = scene.add.graphics().setDepth(LAYERS.effects);
    this.image = scene.add
      .image(at.x, midY, art.key)
      .setDisplaySize(width, height)
      .setDepth(LAYERS.props + 4);
  }

  setRaised(instant: boolean): void {
    if (this.raised) return;
    this.raised = true;
    this.ringTime = -1;
    this.rings.clear();
    if (instant) {
      this.glow.setAlpha(0.16);
      return;
    }
    if (this.side === 'east') {
      // 铜钟：钟架轻摆回位（2.5px 横摆 + 铜钟声纹一圈圈外扩）。
      this.ringTime = 0;
      this.scene.tweens.add({
        targets: this.image,
        x: { from: this.center.x - 2.5, to: this.center.x },
        duration: 720,
        ease: 'Elastic.Out',
      });
    } else {
      // 石莲：按下沉 5px 再弹回。
      this.scene.tweens.add({
        targets: this.image,
        y: { from: this.restY + 5, to: this.restY },
        duration: 300,
        ease: 'Back.Out',
      });
    }
    this.scene.tweens.add({
      targets: this.glow,
      alpha: { from: 0.85, to: 0.16 },
      duration: 900,
    });
  }

  update(dtMs: number, reduced: boolean): void {
    if (!this.raised) {
      if (reduced) return;
      this.time += dtMs;
      // 未按下的桥座光晕微微呼吸，提示可交互
      this.glow.setAlpha(0.18 + 0.14 * Math.sin(this.time / 520));
      return;
    }
    if (this.ringTime < 0) return;
    if (reduced) {
      this.ringTime = -1;
      this.rings.clear();
      return;
    }
    this.ringTime += dtMs;
    const t = Math.min(1, this.ringTime / 820);
    const g = this.rings;
    g.clear();
    if (this.side === 'east' && t < 1) {
      for (let i = 0; i < 2; i += 1) {
        const p = Math.max(0, t - i * 0.22);
        if (p <= 0) continue;
        const grow = 1 + p * 0.9;
        const fade = (1 - p) * (1 - p);
        g.lineStyle(4 * (0.4 + fade), 0xffe6ad, 0.85 * fade);
        g.strokeEllipse(this.ringX, this.ringY, this.ringRx * 2 * grow, this.ringRy * 2 * grow);
      }
    }
    if (t >= 1) {
      this.ringTime = -1;
      g.clear();
    }
  }

  destroy(): void {
    this.shadow.destroy();
    this.rings.destroy();
    this.glow.destroy();
    this.image.destroy();
  }

  get position(): MapPoint {
    return this.center;
  }
}
