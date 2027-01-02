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
import { kunningInteriorUnlocked } from '../map/core/kunning-guide-plan';
import type { MapPoint } from '../map/types';
import { LAYERS } from '../render/layers';
import { KUNNING_ACTIONS, KUNNING_NOTICES } from '../story/kunning-text';
import { CiningLionVisual } from './cining-lion-art';
import { ensureCiningPuzzleTextures } from './cining-puzzles-art';
import type { KunningAction, KunningContext } from './kunning-context';
import {
  KUNNING_LION_VISUAL_SCALE,
  KUNNING_LION_PEDESTAL_SIZE,
  KUNNING_LION_SCALE,
  KUNNING_FEEDER_START_TILES,
  kunningWaterworksLayout,
  type KunningWaterworksLayout,
} from './kunning-waterworks';
import {
  drawPalaceGateFrame,
  ensurePalaceGateLeafTexture,
  palaceGateGeometry,
  palaceGateKnockerWorld,
  palaceGateLeafPlacement,
  palaceGateLeafScaleX,
  palaceGateLeafTextureToWorld,
  type PalaceGateConfig,
  type PalaceGateGeometry,
  type PalaceGateLeafPlacement,
} from '../explore/features/puzzles/palace-gate';
import { drawBarrierMembrane, mixColor } from '../explore/features/puzzles/barrier';
import {
  bakeGraphics,
  destroyBakedGraphics,
  nextGraphicsBakeKey,
  type BakedGraphics,
} from '../render/graphics-bake';
import {
  drawFeederStone as drawFeederStoneFeature,
  drawFeederWater as drawFeederWaterFeature,
  drawPoolGlow as drawPoolGlowFeature,
  syncLionVisuals,
} from '../explore/features/puzzles/waterway-visual';

export const KUNNING_LION_REACH_TILES = 2.2;
export const KUNNING_POOL_REACH_TILES = 2.5;
export const KUNNING_INNER_GATE_REACH_TILES = 2.4;

const TWO_PI = Math.PI * 2;

/**
 * 正殿内门/养心殿偏门专用竖向双扇宫门（配置驱动通用实现在
 * `src/explore/features/puzzles/palace-gate.ts`）。常量保留旧导出名：
 * 160×320 单叶画布，左缘门轴梃，铺首铜环靠中缝（u=0.68），右叶 flipX 镜像。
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

export interface KunningGateGeometry extends PalaceGateGeometry {
  readonly kind: KunningGateKind;
}

export type KunningGateLeafPlacement = PalaceGateLeafPlacement;

/** 坤宁宫宫门唯一配置：尺寸/铺首/收拢比例/两门洞规格全部在这里，几何与纹理从它派生。 */
export const KUNNING_PALACE_GATE_CONFIG: PalaceGateConfig = {
  textureKey: KUNNING_GATE_LEAF_TEXTURE,
  textureWidth: KUNNING_GATE_LEAF_TEXTURE_W,
  textureHeight: KUNNING_GATE_LEAF_TEXTURE_H,
  knobs: {
    u: KUNNING_GATE_KNOCKER_U,
    v: KUNNING_GATE_KNOCKER_V,
    ringDiameterRatio: KUNNING_GATE_KNOCKER_RING_DIAMETER_RATIO,
  },
  openMinScale: KUNNING_GATE_OPEN_MIN_SCALE,
  lintelHeight: KUNNING_GATE_LINTEL_HEIGHT,
  pierWidth: KUNNING_GATE_PIER_WIDTH,
  pierOutset: KUNNING_GATE_PIER_OUTSET,
  kinds: {
    inner: {
      netWidth: KUNNING_INNER_GATE_NET_WIDTH,
      leafHeight: KUNNING_INNER_GATE_LEAF_HEIGHT,
    },
    yangxin: {
      netWidth: KUNNING_YANGXIN_GATE_NET_WIDTH,
      leafHeight: KUNNING_YANGXIN_GATE_LEAF_HEIGHT,
    },
  },
};

/** 由门格数组纯函数推导宫门几何（`cx` 取门格中心列，`thresholdY` 取门格下缘地面线）。 */
export function kunningGateGeometry(
  kind: KunningGateKind,
  cells: readonly (readonly [number, number])[],
  tile: number,
  mapHeight: number,
): KunningGateGeometry {
  return palaceGateGeometry(KUNNING_PALACE_GATE_CONFIG, kind, cells, tile, mapHeight) as KunningGateGeometry;
}

/** 两叶拼装参数（左叶轴梃在外左、右叶 flipX 镜像后轴梃在外右、铜环靠中缝）。 */
export function kunningGateLeafPlacement(geom: KunningGateGeometry, left: boolean): KunningGateLeafPlacement {
  return palaceGateLeafPlacement(geom, left);
}

/** 把单叶纹理归一化坐标 `(u,v)∈[0,1]²` 映射到世界像素。 */
export function kunningGateLeafTextureToWorld(
  placement: KunningGateLeafPlacement,
  u: number,
  v: number,
  containerScaleX = 1,
): MapPoint {
  return palaceGateLeafTextureToWorld(placement, u, v, containerScaleX);
}

/** 关门状态下两扇门铜环中心的世界坐标（两环都在靠中缝区、分居中缝两侧）。 */
export function kunningGateKnockerWorld(geom: KunningGateGeometry): { left: MapPoint; right: MapPoint } {
  return palaceGateKnockerWorld(geom, { u: KUNNING_GATE_KNOCKER_U, v: KUNNING_GATE_KNOCKER_V });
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
  return palaceGateLeafScaleX(openRatio, KUNNING_GATE_OPEN_MIN_SCALE);
}

/** 画/取竖向双扇宫门单叶纹理（配置驱动，见 palace-gate.ts 的 ensurePalaceGateLeafTexture）。 */
export function ensureKunningGateLeafTexture(scene: Phaser.Scene): void {
  ensurePalaceGateLeafTexture(scene, KUNNING_PALACE_GATE_CONFIG);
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

/** 门内景暖暗纵深渐变带数量（静态层；旧实现每帧重画 28 条）。 */
export const KUNNING_GATE_INTERIOR_BANDS = 28;
/** 门槛内侧暖金地面柔光带数量（只在显隐 / 开合比例 / 几何变化时重画）。 */
export const KUNNING_GATE_THRESHOLD_BANDS = 10;

/** 门内景 / 门槛静态层绘制所需的最小几何（`KunningGateGeometry` 可直接满足）。 */
export interface KunningGateBackdropGeometry {
  readonly leftAxisX: number;
  readonly lintelBottomY: number;
  readonly thresholdY: number;
  readonly netWidth: number;
  readonly leafHeight: number;
}

/**
 * 门内景：门洞内 28 道自上而下由暖暗到殿内暖光的渐变带（只依赖几何的静态内容）。
 * 与旧 `syncGatesVisual` 内联循环逐项一致，供独立静态 Graphics 重绘与 golden 回归共用。
 */
export function drawKunningGateInteriorBands(
  g: Phaser.GameObjects.Graphics,
  geom: KunningGateBackdropGeometry,
): void {
  const bands = KUNNING_GATE_INTERIOR_BANDS;
  const bandH = geom.leafHeight / bands;
  for (let i = 0; i < bands; i += 1) {
    const k = i / (bands - 1);
    const col = k < 0.7
      ? mixColor(0x24100e, 0x3f1e17, k / 0.7)
      : mixColor(0x3f1e17, 0x7a462c, (k - 0.7) / 0.3);
    g.fillStyle(col, 1);
    g.fillRect(geom.leftAxisX, geom.lintelBottomY + i * bandH, geom.netWidth, bandH + 0.8);
  }
}

/**
 * 门槛内侧暖金地面柔光：10 条由下往上平滑衰减的横带，alpha 随门扇 `eased` 开合比例提亮。
 * 公式、位置、尺寸与旧 `syncGatesVisual` 内联循环逐项一致。
 */
export function drawKunningGateThresholdBands(
  g: Phaser.GameObjects.Graphics,
  geom: KunningGateBackdropGeometry,
  eased: number,
): void {
  for (let k = 0; k < KUNNING_GATE_THRESHOLD_BANDS; k += 1) {
    g.fillStyle(0xffd98e, (0.2 * (1 - k / KUNNING_GATE_THRESHOLD_BANDS)) * (0.35 + 0.65 * eased));
    g.fillRect(geom.leftAxisX, geom.thresholdY - (k + 1) * 5, geom.netWidth, 5.15);
  }
}

interface GateVisual {
  readonly kind: KunningGateKind;
  readonly cells: readonly (readonly [number, number])[];
  x: number;
  y: number;
  geom: KunningGateGeometry;
  readonly cellKeys: readonly string[];
  readonly root: Phaser.GameObjects.Container;
  readonly frame: Phaser.GameObjects.Graphics;
  frameBaked: BakedGraphics | null;
  readonly leaves: readonly DoorLeaf[];
  /** 门内景 28 道静态渐变带（在门槛柔光之下；仅显隐 / 几何变化时重画）。 */
  readonly interior: Phaser.GameObjects.Graphics;
  /** 门槛内侧暖金柔光 10 条（开合动画中按 eased 重画；静止后不再重画）。 */
  readonly glow: Phaser.GameObjects.Graphics;
  /** 静态层缓存：上次绘制时的可见性 / eased / 几何代次；全等时零命令。 */
  staticVisible: boolean;
  staticEased: number;
  staticGeometryVersion: number;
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
 *   美术层级修正（C1）：`lionScale` 4/3 —— 石座 150→200 设计 px、狮身等比放大，碰撞仍 1 格；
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
  private readonly feederStoneBaked: BakedGraphics | null;
  /** 两座宫门的静态门柱/门楣烘焙贴图（随 root 一起销毁）。 */
  private readonly gateFrameBaked: BakedGraphics[] = [];
  /** 宫门几何代次：`refreshGateGeometry()` 检测到几何变化时自增，驱动静态门层重绘。 */
  private gateGeometryVersion = 0;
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
  /**
   * 宫门「附近且有视线」判定缓存（性能优化 2027-01-01）：旧实现每帧对正殿内门/偏门各做
   * 多次 `hasLineOfSight` raycast（syncGateReveal 1 次 + gateAlpha 3 次）。门格与几何固定，
   * 只在玩家移动 ≥10px 或换房间时重算；visible/explored 的廉价检查仍每帧做，雾态即时响应。
   */
  private readonly gateLosCache = new Map<string, {
    readonly room: object;
    readonly px: number;
    readonly py: number;
    readonly seen: boolean;
  }>();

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
    this.feederStoneBaked = bakeGraphics(this.scene, this.feederStone, nextGraphicsBakeKey('kunning-feeder-stone'));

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
        // C1 层级修正：石座 200 设计 px、狮身 ×4/3（喷水口/方向刻度按同倍率绕脚底外移，落水点不变）。
        lionScale: KUNNING_LION_SCALE,
        pedestalSize: KUNNING_LION_PEDESTAL_SIZE,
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
    // 门禁前（守卫还没说出规则）正殿内门只是关着的普通门：心防光膜不显形，避免未学先知。
    return (
      !this.aligned &&
      !this.soulVisible &&
      this.gateReveal !== 'hidden' &&
      kunningInteriorUnlocked(this.ctx.state)
    );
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
    // 静态门内景（28 带）与门槛柔光（10 带）拆成两层独立 Graphics：
    // 顺序保持「内景 → 门槛暖光 → 门框 → 门叶」，与旧单层 glow 内先画内景再画门槛的合成顺序一致。
    const interior = this.scene.add.graphics().setVisible(false);
    const glow = this.scene.add.graphics().setVisible(false);
    const frame = this.scene.add.graphics();
    this.drawGateFrame(frame, geom);
    const frameBaked = bakeGraphics(this.scene, frame, nextGraphicsBakeKey('kunning-gate-frame'));
    if (frameBaked) this.gateFrameBaked.push(frameBaked);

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

    root.add([
      interior,
      glow,
      frameBaked ? frameBaked.image : frame,
      ...leaves.map((leaf) => leaf.container),
    ]);

    return {
      kind,
      cells,
      x: geom.cx,
      y: geom.thresholdY,
      geom,
      cellKeys: tileKeysOf(cells),
      root,
      frame,
      frameBaked,
      leaves,
      interior,
      glow,
      staticVisible: false,
      staticEased: Number.NaN,
      staticGeometryVersion: -1,
      open: 0,
      target: 0,
      speed: kind === 'inner' ? 1 / 1300 : 1 / 950,
    };
  }

  /** 落地朱红门柱（含白石柱础）+ 横贯两柱描金门楣（宝相花小饰）+ 门洞顶内檐柔影（画在 `(0,0)` root 内的世界坐标）。 */
  /** 落地朱红门柱 + 描金门楣 + 门洞顶内檐影（通用绘制在 palace-gate.ts 的 drawPalaceGateFrame）。 */
  private drawGateFrame(g: Phaser.GameObjects.Graphics, geom: KunningGateGeometry): void {
    drawPalaceGateFrame(g, geom);
  }

  /** 几何变化后同步门扇 / 门框摆位（含烘焙门框重建）；静态门层随后由几何代次驱动重绘。 */
  private applyGateGeometry(gate: GateVisual, geom: KunningGateGeometry): void {
    gate.geom = geom;
    gate.x = geom.cx;
    gate.y = geom.thresholdY;
    gate.root.setDepth(geom.depth);
    for (const leaf of gate.leaves) {
      const p = kunningGateLeafPlacement(geom, leaf.left);
      leaf.container.setPosition(p.containerX, p.containerY);
      leaf.image
        .setPosition(p.localX, p.localY)
        .setOrigin(p.originX, p.originY)
        .setDisplaySize(p.displayWidth, p.displayHeight);
      leaf.image.setFlipX(p.flipX);
    }
    if (gate.frameBaked) {
      const index = this.gateFrameBaked.indexOf(gate.frameBaked);
      if (index >= 0) this.gateFrameBaked.splice(index, 1);
      destroyBakedGraphics(this.scene, gate.frameBaked);
      gate.frameBaked = null;
    }
    gate.frame.clear();
    this.drawGateFrame(gate.frame, geom);
    gate.frame.setVisible(true);
    const frameBaked = bakeGraphics(this.scene, gate.frame, nextGraphicsBakeKey('kunning-gate-frame'));
    if (frameBaked) {
      gate.frameBaked = frameBaked;
      this.gateFrameBaked.push(frameBaked);
    }
    gate.root.removeAll();
    gate.root.add([
      gate.interior,
      gate.glow,
      gate.frameBaked ? gate.frameBaked.image : gate.frame,
      ...gate.leaves.map((leaf) => leaf.container),
    ]);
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

  /**
   * 宫门几何脏刷新入口（画布 / 房间尺寸变化后调用）：按当前 `ctx.room.tileSize` 与 `size[1]`
   * 重算两座宫门几何，并同步 root 深度、门叶摆位、门框与静态门层。
   * 只有几何确实变化才提升几何代次并触发静态层按新坐标 / 尺寸重绘一次；几何未变时幂等零重绘。
   */
  refreshGateGeometry(): void {
    if (this.destroyed) return;
    const tile = this.ctx.room.tileSize;
    const mapHeight = this.ctx.room.size[1] * tile;
    let changed = false;
    for (const gate of [this.innerGate, this.yangxinGate]) {
      const geom = kunningGateGeometry(gate.kind, gate.cells, tile, mapHeight);
      if (sameGateGeometry(gate.geom, geom)) continue;
      changed = true;
      this.applyGateGeometry(gate, geom);
    }
    if (changed) {
      this.gateGeometryVersion += 1;
      this.barrier.setDepth(this.innerGate.geom.depth + 2);
    }
    this.syncGatesVisual(0);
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
    const directions = this.lions.map((entry) => kunningLionDirection(this.ctx.state.lions, entry.index));
    const flags = this.lions.map((entry) => isKunningLionAligned(this.ctx.state.lions, entry.index));
    syncLionVisuals(this.lions.map((entry) => entry.visual), directions, flags, false);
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
    const directions = this.lions.map((entry) => kunningLionDirection(this.ctx.state.lions, entry.index));
    const flags = this.lions.map((entry) => isKunningLionAligned(this.ctx.state.lions, entry.index));
    syncLionVisuals(this.lions.map((entry) => entry.visual), directions, flags, true);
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
      if (this.gateNearAndSeen(this.innerGate.cellKeys, 4.2)) full = true;
    }
    this.gateReveal = full ? 'full' : explored ? 'explored' : 'hidden';
  }

  /** 玩家是否在门的 maxTiles 格内且有视线（按「门格 + 玩家位置量化 10px + 房间」缓存 LOS）。 */
  private gateNearAndSeen(cells: readonly string[], maxTiles: number): boolean {
    const feet = this.ctx.player?.position;
    if (!feet) return false;
    const key = `${cells.join('|')}@${maxTiles}`;
    const hit = this.gateLosCache.get(key);
    if (hit && hit.room === this.ctx.room && Math.abs(hit.px - feet.x) < 10 && Math.abs(hit.py - feet.y) < 10) {
      return hit.seen;
    }
    let seen = false;
    for (const cell of cells) {
      const [c, r] = cell.split(',').map((n) => Number(n));
      const center = tileCenter(this.ctx.room, c ?? 32, r ?? 20);
      if (distance(feet, center) <= maxTiles * this.tile && hasLineOfSight(this.ctx.room, feet, center)) {
        seen = true;
        break;
      }
    }
    this.gateLosCache.set(key, { room: this.ctx.room, px: feet.x, py: feet.y, seen });
    return seen;
  }

  // ------------------------------------------------------------------ 导水浅槽与入池水花
  /**
   * 静态浅石砌导水浅槽 / 岸沿石唇：温暖青白石边 + 浅干槽底（平时渠内无青水，不画固定流向水线），
   * 4 条正交直线均在狮座靠池一侧到池岸之间，无石钵、无外圈管网。
   */
  private drawFeederStone(): void {
    drawFeederStoneFeature(this.feederStone, this.waterLayout.feeders);
  }

  /**
   * 通水石槽与入池涟漪：仅当该狮 `aligned && settled`（`lion.flowing`）时点亮槽内清水，
   * 并在池面 `poolPoint` 处画暖金+白色扩散涟漪圈与落水微光；四狮全解时叠加全池清波（见 `drawPoolGlow`）。
   */
  private drawFeederWater(): void {
    const anyFlowing = drawFeederWaterFeature(this.feederWater, {
      feeders: this.waterLayout.feeders,
      flowing: (feeder) => this.lionVisuals[feeder.lionIndex]?.flowing === true,
      time: this.time,
      reduced: this.ctx.reduced,
      pulseBoost: this.pulseBoost,
    });
    this.feederWater.setVisible(anyFlowing);
  }

  /** 莲池水面柔和暖金微光与清波（全解/汇泉后满池暖金清波；无爱心、无外圈管网）。 */
  private drawPoolGlow(): void {
    drawPoolGlowFeature(this.poolGlow, {
      pondRects: this.waterLayout.pondRects,
      clueRevealed: this.clueRevealed,
      poolRevealed: this.poolRevealed,
      aligned: this.aligned,
      converged: this.waterConvergedFlag,
      time: this.time,
      reduced: this.ctx.reduced,
      pulseBoost: this.pulseBoost,
    });
  }

  /**
   * 心防光膜：精确覆盖净门洞矩形 `[cx-netWidth/2, cx+netWidth/2] × [thresholdY-leafHeight, thresholdY]`，
   * 柔和金紫/朱金法阵光幕（多层柔色带 + 流动丝光纹 + 呼吸柔边 + 小型法印，无硬白斜杠铁丝感），
   * 雾态 `gateAlpha` 与 `gateReveal` 同步收敛透明度，depth 高于门扇贴图。
   */
  private drawBarrier(): void {
    const g = this.barrier;
    g.clear();
    if (!this.barrierVisible) {
      g.setVisible(false);
      return;
    }
    const fogAlpha = this.gateAlpha(this.innerGate.cellKeys);
    const revealAlpha = (this.gateReveal === 'full' ? 1 : 0.4) * fogAlpha;
    if (!this.barrierVisible || revealAlpha <= 0.01) {
      g.setVisible(false);
      return;
    }
    const geom = this.innerGate.geom;
    const reveal = this.gateReveal === 'full' ? 1 : 0.55;
    const masterAlpha = revealAlpha * reveal;
    const pulse = this.ctx.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(this.time * 0.0028);
    g.setVisible(true);
    drawBarrierMembrane(g, {
      geom,
      time: this.time,
      reduced: this.ctx.reduced,
      masterAlpha,
      pulse,
      flash: this.barrierFlash,
      ripple: this.barrierRipple,
    });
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
      const visible = reveal > 0.02;
      gate.root.setAlpha(reveal).setVisible(visible);
      this.syncGateStaticLayers(gate, eased, visible);
    }
  }

  /**
   * 静态门层按脏标记重绘（2027-01-02 性能优化）：
   * - 不可见：仅在由可见转隐藏时清空 / 隐藏一次，之后每帧零命令；
   * - 可见且（首次显形 / 几何代次变化）：重画内景 28 带 + 门槛 10 带；
   * - 可见且仅开合比例变化（开门 / 关门动画中）：只重画门槛 10 带（内景不重画）；
   * - 三者都没变（静止 / 仅脉冲推进）：零 clear、零 fillStyle、零 fillRect。
   */
  private syncGateStaticLayers(gate: GateVisual, eased: number, visible: boolean): void {
    if (!visible) {
      if (gate.staticVisible) {
        gate.interior.clear();
        gate.glow.clear();
        gate.interior.setVisible(false);
        gate.glow.setVisible(false);
        gate.staticVisible = false;
      }
      return;
    }
    const geometryDirty = gate.staticGeometryVersion !== this.gateGeometryVersion;
    if (!gate.staticVisible || geometryDirty) {
      // 殿内暖暗纵深渐变幕（在门叶/门楣之后：关门时被不透明门扇完全遮盖；开门后看到的是殿内进深而非户外石砖）
      gate.interior.clear();
      drawKunningGateInteriorBands(gate.interior, gate.geom);
      gate.interior.setVisible(true);
      // 门槛内侧暖金地面柔光（由下往上平滑衰减，无椭圆硬边；alpha 随开合 eased 提亮）
      gate.glow.clear();
      drawKunningGateThresholdBands(gate.glow, gate.geom, eased);
      gate.glow.setVisible(true);
      gate.staticVisible = true;
      gate.staticEased = eased;
      gate.staticGeometryVersion = this.gateGeometryVersion;
      return;
    }
    if (gate.staticEased !== eased) {
      gate.glow.clear();
      drawKunningGateThresholdBands(gate.glow, gate.geom, eased);
      gate.glow.setVisible(true);
      gate.staticEased = eased;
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
    if (this.gateNearAndSeen(cells, 4.6)) return 1;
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
      lionArtScale: KUNNING_LION_SCALE,
      lionPedestalSize: KUNNING_LION_PEDESTAL_SIZE,
      feederStartTiles: KUNNING_FEEDER_START_TILES,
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
    destroyBakedGraphics(this.scene, this.feederStoneBaked);
    this.feederWater.destroy();
    this.fxGraphics.destroy();
    this.barrier.destroy();
    this.poolGlow.destroy();
    // root 容器 preDestroy 会销毁其全部子节点（frame/glow/两叶容器及 image），不要二次销毁子对象。
    for (const baked of this.gateFrameBaked) destroyBakedGraphics(this.scene, baked);
    this.gateFrameBaked.length = 0;
    for (const gate of [this.innerGate, this.yangxinGate]) gate.root.destroy();
  }
}

function distance(a: MapPoint, b: MapPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 宫门几何等价判断（所有字段均由 cx / thresholdY / netWidth / leafHeight / 配置派生）。 */
function sameGateGeometry(a: KunningGateGeometry, b: KunningGateGeometry): boolean {
  return (
    a.kind === b.kind &&
    a.cx === b.cx &&
    a.thresholdY === b.thresholdY &&
    a.netWidth === b.netWidth &&
    a.leafHeight === b.leafHeight &&
    a.depth === b.depth
  );
}
