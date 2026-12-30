import Phaser from 'phaser';
import { LAYERS, characterDepth } from '../render/layers';
import { tileKey } from '../map/core/vision';
import { setPixelTextures } from '../ui/pixel';
import { CINING_ASSET_KEYS, KUNNING_ASSET_KEYS } from '../assets/keys';
import type { KunningContext } from './kunning-context';
import {
  KUNNING_MAP_BLOCKS,
  KUNNING_MAP_ROWS,
  KUNNING_MAP_STANDEES,
  KUNNING_MAP_TILE,
  KUNNING_MAP_WATER_RECTS,
} from './kunning-map.gen';
import {
  kunningOverheadChunks,
  kunningOverheadDepth,
  kunningOverheadReveal,
} from './kunning-overhead';
import {
  ciningRevealFromState,
  ciningRevealForPreparedCanopy,
  prepareCanopyReveal,
  type CiningCanopyActor,
  type CiningCanopyProbe,
  type CiningReveal,
  type PreparedCiningCanopy,
} from './cining-garden-reveal';
import { ciningFogAlpha, ciningFogState } from './cining-fog';
import {
  CINING_ACTOR_BODY_DEFAULT,
  ciningActorBodyRect,
  ciningOcclusionFade,
  ciningTreeAlphaWithOcclusion,
  ciningTreeOccludesActor,
  type CiningActorBodyMetrics,
  type CiningOcclusionRect,
} from './cining-tree-occlusion';
import {
  CINING_KOI_ANIM,
  CINING_KOI_ASPECTS,
  CINING_KOI_BANDS,
  ciningKoiEnvelope,
  ciningKoiPose,
  type CiningKoiSpec,
} from './cining-koi';

const MAP_HEIGHT = KUNNING_MAP_ROWS * KUNNING_MAP_TILE;
const FX_INTERVAL_MS = 50;
const REVEAL_ALPHA = {
  visible: 1 - ciningFogAlpha('visible'),
  explored: 1 - ciningFogAlpha('explored'),
  unknown: 0,
} as const;

/** 锦鲤水域相对水面外接矩形的内缩像素（契约：池内缩 20px 矩形内游动）。 */
export const KUNNING_KOI_WATER_INSET = 20;
/** 锦鲤帧切间隔（沿用慈宁宫 24 帧 128×176 序列帧的 90ms/帧）。 */
export const KUNNING_KOI_FRAME_MS = CINING_KOI_ANIM.frameMs;
/** 荷叶莲花簇数量（12 簇，落在契约 10–14 区间）与显示尺寸区间（80–125 设计 px）。 */
export const KUNNING_LOTUS_COUNT = 12;
export const KUNNING_LOTUS_SIZE_RANGE = [80, 125] as const;
export const KUNNING_LOTUS_SEED = 20261230;

/** 石宫灯柔光晕运行时 canvas 纹理 key（程序生成径向渐变，不新增资源包 key）。 */
export const KUNNING_LANTERN_HALO_TEXTURE = 'kunning.garden.lantern.halo';
/** 宫灯光晕中心峰值 alpha（≤0.28 契约），边缘平滑降到 0。 */
export const KUNNING_LANTERN_HALO_PEAK_ALPHA = 0.26;

/**
 * 枯树 `tree-bare` 不参与 0.4 幽灵半透明：只有宽冠活海棠 `tree-bloom` 进 `treeCanopies` 做遮挡淡化。
 */
export function kunningIsCanopyOcclusionTree(name: string): boolean {
  return name === 'tree-bloom';
}

/**
 * 石宫灯暖光晕纹理（幂等生成一次）：中心暖琥珀金 alpha `0.26`，多段平滑径向衰减到边缘 0，
 * 配 `ADD` 混合不再出现硬边橄榄绿圆斑。
 */
export function ensureKunningLanternHaloTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(KUNNING_LANTERN_HALO_TEXTURE)) return KUNNING_LANTERN_HALO_TEXTURE;
  if (typeof scene.textures.createCanvas !== 'function') return KUNNING_LANTERN_HALO_TEXTURE;
  const size = 128;
  const tex = scene.textures.createCanvas(KUNNING_LANTERN_HALO_TEXTURE, size, size);
  if (!tex) return KUNNING_LANTERN_HALO_TEXTURE;
  const ctx = tex.context;
  const half = size / 2;
  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  // 暖琥珀金（偏橙红通道，叠加在黛蓝瓦面上仍是暖金而不是橄榄绿），中心 alpha 0.26 边缘平滑归 0
  grad.addColorStop(0, `rgba(255,178,78,${KUNNING_LANTERN_HALO_PEAK_ALPHA})`);
  grad.addColorStop(0.2, 'rgba(255,178,78,0.19)');
  grad.addColorStop(0.42, 'rgba(255,174,74,0.088)');
  grad.addColorStop(0.66, 'rgba(255,168,68,0.024)');
  grad.addColorStop(0.88, 'rgba(255,168,68,0.004)');
  grad.addColorStop(1, 'rgba(255,168,68,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  tex.refresh();
  const filterLinear = Phaser.Textures?.FilterMode?.LINEAR;
  if (typeof filterLinear === 'number') scene.textures.get(KUNNING_LANTERN_HALO_TEXTURE).setFilter(filterLinear);
  return KUNNING_LANTERN_HALO_TEXTURE;
}

/**
 * 立物雾态显隐（兼容 `probes` 缩减到 1–3 个探针）：
 * 先走公共 `ciningRevealForPreparedCanopy`（锚点格/周围 1 格/角色格优先）；若公共口径因「探针命中数 ≥2」
 * 在少探针时漏判，则补「任一有效探针 visible → visible；探针探索权重占比 ≥25% → explored/nearActor visible」。
 * 返回 `ciningRevealFromState` 的冻结单例，保留 `standee.reveal === reveal` 引用缓存。
 */
export function kunningStandeeReveal(
  prepared: PreparedCiningCanopy,
  probes: readonly CiningCanopyProbe[],
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
  actor?: CiningCanopyActor,
): CiningReveal {
  const base = ciningRevealForPreparedCanopy(prepared, visible, explored, actor);
  if (base.visible || probes.length === 0) return base;
  let totalWeight = 0;
  let exploredWeight = 0;
  for (const probe of probes) {
    const w = Math.max(0, probe.weight);
    if (w <= 0) continue;
    totalWeight += w;
    const key = tileKey(probe.col, probe.row);
    if (visible.has(key)) return ciningRevealFromState('visible');
    if (explored.has(key)) exploredWeight += w;
  }
  if (totalWeight > 0 && exploredWeight / totalWeight >= 0.25) {
    const nearActor = actor !== undefined
      && Math.max(Math.abs(actor.col - prepared.anchorCol), Math.abs(actor.row - prepared.anchorRow)) <= 4;
    return ciningRevealFromState(nearActor ? 'visible' : 'explored');
  }
  return base;
}

export type KunningWaterRect = readonly [number, number, number, number];

export interface KunningLotusItem {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly flip: boolean;
  readonly col: number;
  readonly row: number;
}

/**
 * 为坤宁宫东西两池生成 8 条锦鲤轨迹（每池 4 条，纯函数、可单测）。
 *
 * `ciningKoiPose` 内部公式为 `band.cx + spec.dx + ax*sin(...)`、`band.cy + spec.dy + ay*sin(...)`，
 * 这里保持 `spec.band` 在 0..3 合法值，并用 `dx = targetCx - band.cx`、`dy = targetCy - band.cy`
 * 把轨迹中心精确平移到坤宁宫池中心，无需修改慈宁宫真值文件。
 *
 * 半包络 `env = ciningKoiEnvelope(spec)` 计入旋转后鱼身对角线：保证整条鱼在任意时刻的 x/y 都落在
 * 所在池水面矩形**内缩 20px** 的范围内（绝不上御桥、绝不上岸）。
 */
export function buildKunningKoiSpecs(
  waterRects: readonly KunningWaterRect[] = KUNNING_MAP_WATER_RECTS,
): readonly CiningKoiSpec[] {
  const sorted = [...waterRects].sort((a, b) => a[0] - b[0]);
  const specs: CiningKoiSpec[] = [];
  sorted.forEach((rect, poolIdx) => {
    const [c0, r0, c1, r1] = rect;
    const wx0 = c0 * KUNNING_MAP_TILE + KUNNING_KOI_WATER_INSET;
    const wx1 = c1 * KUNNING_MAP_TILE - KUNNING_KOI_WATER_INSET;
    const wy0 = r0 * KUNNING_MAP_TILE + KUNNING_KOI_WATER_INSET;
    const wy1 = r1 * KUNNING_MAP_TILE - KUNNING_KOI_WATER_INSET;
    const innerW = wx1 - wx0;
    const innerH = wy1 - wy0;
    const cx = (wx0 + wx1) / 2;
    const cy = (wy0 + wy1) / 2;
    // 四条竖向水道的中心偏移比例（-0.32, -0.11, 0.11, 0.32）与横向振幅（相对内宽比例）
    const laneRatio = [-0.32, -0.11, 0.11, 0.32];
    const axRatio = [0.15, 0.2, 0.19, 0.14];
    const ayRatio = [0.048, 0.055, 0.05, 0.045];
    const sizes = [74, 66, 80, 70];
    for (let j = 0; j < 4; j += 1) {
      const band = (j % 4) as 0 | 1 | 2 | 3;
      const ref = CINING_KOI_BANDS[band];
      const size = sizes[j] ?? 72;
      const targetCx = cx + (j % 2 === 0 ? -8 : 8);
      const targetCy = cy + laneRatio[j]! * innerH;
      const baseSpec: CiningKoiSpec = {
        texture: ((j + poolIdx) % 4) as 0 | 1 | 2 | 3,
        band,
        dx: targetCx - ref.cx,
        dy: targetCy - ref.cy,
        ax: 0,
        ay: 0,
        periodX: 16000 + poolIdx * 2300 + j * 1700,
        periodY: 10500 + poolIdx * 1700 + j * 1300,
        phaseX: 0.5 + poolIdx * 1.7 + j * 1.3,
        phaseY: 1.1 + poolIdx * 0.9 + j * 1.1,
        size,
        swayPhase: 0.4 + poolIdx * 1.9 + j * 0.8,
      };
      // 直接用 ciningKoiEnvelope 求旋转包络，收缩 ax/ay 保证整条鱼包络严格在水面内缩 20px 矩形内
      const envelope = ciningKoiEnvelope(baseSpec);
      const maxAx = Math.max(8, innerW / 2 - Math.abs(targetCx - cx) - envelope - 4);
      const maxAy = Math.max(8, innerH / 2 - Math.abs(targetCy - cy) - envelope - 4);
      const ax = Math.min(axRatio[j]! * innerW, maxAx);
      const ay = Math.min(ayRatio[j]! * innerH, maxAy);
      specs.push({ ...baseSpec, ax, ay });
    }
  });
  return specs;
}

/** 运行时唯一真值：东西两池共 8 条锦鲤轨迹规格（直接喂 `ciningKoiPose`）。 */
export const KUNNING_KOI_SPECS: readonly CiningKoiSpec[] = buildKunningKoiSpecs();

/**
 * 荷叶莲花簇固定 seed 布点（东西池各 6 簇 = 12 簇）。
 * 每簇显示尺寸为 `size × size`（80–125 设计 px），中心距池水面边界留足 `maxHalf + 8px` 余量，
 * 确保整个荷叶贴图都落在本池水面格内、绝不压御桥（cols 31–33）或池岸；部分 `flipX` 增加变化。
 */
export function buildKunningLotusPlan(
  waterRects: readonly KunningWaterRect[] = KUNNING_MAP_WATER_RECTS,
  seed: number = KUNNING_LOTUS_SEED,
): readonly KunningLotusItem[] {
  const rnd = seeded(seed);
  const sorted = [...waterRects].sort((a, b) => a[0] - b[0]);
  const items: KunningLotusItem[] = [];
  sorted.forEach((rect, poolIdx) => {
    const [c0, r0, c1, r1] = rect;
    const wx0 = c0 * KUNNING_MAP_TILE;
    const wy0 = r0 * KUNNING_MAP_TILE;
    const wx1 = c1 * KUNNING_MAP_TILE;
    const wy1 = r1 * KUNNING_MAP_TILE;
    const margin = KUNNING_LOTUS_SIZE_RANGE[1] / 2 + 8; // 70.5px：最大簇半边 62.5 + 8px 余量
    const sx0 = wx0 + margin;
    const sx1 = wx1 - margin;
    const sy0 = wy0 + margin;
    const sy1 = wy1 - margin;
    const poolItems: KunningLotusItem[] = [];
    // 2 列 × 3 行确定性网格槽 + 有界抖动（保证两两不重叠成团）
    for (let slot = 0; slot < KUNNING_LOTUS_COUNT / Math.max(1, sorted.length); slot += 1) {
      const colSlot = slot % 2;
      const rowSlot = Math.floor(slot / 2);
      let chosen: { x: number; y: number; size: number } | null = null;
      for (let attempt = 0; attempt < 24; attempt += 1) {
        const fx = (colSlot + 0.5) / 2 + (rnd() - 0.5) * 0.22;
        const fy = (rowSlot + 0.5) / 3 + (rnd() - 0.5) * 0.14;
        const x = sx0 + (sx1 - sx0) * Math.min(1, Math.max(0, fx));
        const y = sy0 + (sy1 - sy0) * Math.min(1, Math.max(0, fy));
        const size = KUNNING_LOTUS_SIZE_RANGE[0] + rnd() * (KUNNING_LOTUS_SIZE_RANGE[1] - KUNNING_LOTUS_SIZE_RANGE[0]);
        if (poolItems.every((p) => Math.hypot(p.x - x, p.y - y) >= (p.size + size) * 0.46)) {
          chosen = { x, y, size };
          break;
        }
      }
      if (!chosen) {
        chosen = {
          x: sx0 + (sx1 - sx0) * ((colSlot + 0.5) / 2),
          y: sy0 + (sy1 - sy0) * ((rowSlot + 0.5) / 3),
          size: 88,
        };
      }
      poolItems.push({
        x: chosen.x,
        y: chosen.y,
        size: chosen.size,
        flip: (slot + poolIdx) % 3 === 0 || rnd() < 0.3,
        col: Math.floor(chosen.x / KUNNING_MAP_TILE),
        row: Math.floor(chosen.y / KUNNING_MAP_TILE),
      });
    }
    items.push(...poolItems);
  });
  return items;
}

/** 为锦鲤 4 张 sprite strip（24 帧横排、单帧 128×176）登记帧切片（与 CiningGarden 幂等兼容）。 */
function prepareKoiFrames(scene: Phaser.Scene): void {
  const { frameW, frameH, frames } = CINING_KOI_ANIM;
  for (const key of CINING_ASSET_KEYS.map.koi) {
    if (!scene.textures.exists(key)) continue;
    const texture = scene.textures.get(key);
    if (!texture || typeof texture.add !== 'function' || typeof texture.has !== 'function') continue;
    if (texture.has('0')) continue;
    for (let i = 0; i < frames; i += 1) texture.add(i, 0, i * frameW, 0, frameW, frameH);
  }
}

interface StandeeEntry {
  readonly meta: (typeof KUNNING_MAP_STANDEES)[number];
  readonly image: Phaser.GameObjects.Image;
  readonly prepared: PreparedCiningCanopy;
  readonly glow: Phaser.GameObjects.Image | null;
  readonly isTree: boolean;
  reveal: CiningReveal | null;
}

/** 树冠遮挡条目：只跟踪被遮挡系数 k 与已写入 alpha（与 CiningGarden 同结构）。 */
export interface KunningTreeCanopyEntry {
  readonly standee: StandeeEntry;
  occlusion: number;
  target: boolean;
  appliedAlpha: number;
}

interface OverheadEntry {
  readonly image: Phaser.GameObjects.Image;
  readonly cells: readonly string[];
  reveal: 'full' | 'explored' | 'hidden' | null;
}

interface Ripple {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  readonly phase: number;
  readonly speed: number;
}

interface Petal {
  readonly x: number;
  readonly y: number;
  readonly driftX: number;
  readonly span: number;
  readonly phase: number;
  readonly speed: number;
  readonly color: number;
  readonly size: number;
}

interface KoiEntry {
  readonly image: Phaser.GameObjects.Image;
  readonly spec: CiningKoiSpec;
  readonly frameOffset: number;
  lastFrame: number;
  appliedAlpha: number;
  appliedVisible: boolean;
}

interface LotusEntry {
  readonly image: Phaser.GameObjects.Image;
  readonly col: number;
  readonly row: number;
  appliedAlpha: number;
  appliedVisible: boolean;
}

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 坤宁宫宫苑：20 块宫阙底图 + overhead 墙体纵深带 + 立物白雾三态 + 树冠遮挡半透明 +
 * 双池锦鲤/荷叶莲花/水纹 + 海棠花瓣 + 石宫灯暖光。
 * 无未探索金色方框剪影（已彻底移除）。
 */
export class KunningGarden {
  private readonly ctx: KunningContext;
  private readonly scene: Phaser.Scene;
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly standees: StandeeEntry[] = [];
  private readonly treeCanopies: KunningTreeCanopyEntry[] = [];
  private readonly overhead: OverheadEntry[] = [];
  private readonly ripples: Ripple[] = [];
  private readonly petals: Petal[] = [];
  private readonly kois: KoiEntry[] = [];
  private readonly lotus: LotusEntry[] = [];
  private waterGraphics: Phaser.GameObjects.Graphics | null = null;
  private petalGraphics: Phaser.GameObjects.Graphics | null = null;
  private waterRects: readonly KunningWaterRect[] = [];
  private time = 0;
  private fxAcc = 0;
  private standeeRevision = -1;
  private standeeExploredRef: ReadonlySet<string> | null = null;
  private standeeExploredSize = -1;
  private standeeActorCol = Number.NaN;
  private standeeActorRow = Number.NaN;
  private overheadRevision = -1;
  private overheadExploredRef: ReadonlySet<string> | null = null;
  private overheadExploredSize = -1;
  private treeOcclusionPasses = 0;
  private destroyed = false;
  readonly hasTerrain: boolean;

  constructor(ctx: KunningContext) {
    this.ctx = ctx;
    this.scene = ctx.scene;
    this.buildTerrain();
    this.hasTerrain = this.objects.length > 0;
    this.buildOverhead();
    this.buildWater();
    this.buildKoi();
    this.buildLotus();
    this.buildPetalsData();
    this.buildStandees();
    this.syncStandees();
    this.syncTreeOcclusion(0);
    this.syncKoi(0, true);
    this.syncLotus();
    if (!ctx.reduced) {
      this.drawWater();
      this.drawPetals();
    }
  }

  // ------------------------------------------------------------------ 底图
  private buildTerrain(): void {
    const scene = this.scene;
    const keys = [...new Set(KUNNING_MAP_BLOCKS.map((b) => b.key))].filter((key) => scene.textures.exists(key));
    if (!keys.length) return;
    setPixelTextures(scene, keys);
    for (const block of KUNNING_MAP_BLOCKS) {
      if (!scene.textures.exists(block.key)) continue;
      // 显式 __BASE：避免二次进入时取到 overhead 裁块 firstFrame
      const image = scene.add
        .image(block.col * KUNNING_MAP_TILE, block.row * KUNNING_MAP_TILE, block.key, '__BASE')
        .setOrigin(0, 0)
        .setDisplaySize(block.w, block.h)
        .setDepth(LAYERS.background);
      this.objects.push(image);
    }
  }

  // ------------------------------------------------------------------ overhead
  private buildOverhead(): void {
    const scene = this.scene;
    const keys = [...new Set(KUNNING_MAP_BLOCKS.map((b) => b.key))].filter((key) => scene.textures.exists(key));
    setPixelTextures(scene, keys);
    for (const chunk of kunningOverheadChunks()) {
      const texture = scene.textures.get(chunk.key);
      if (!texture || !scene.textures.exists(chunk.key)) continue;
      if (typeof texture.add === 'function' && typeof texture.has === 'function' && !texture.has(chunk.frame)) {
        texture.add(chunk.frame, 0, chunk.sx, chunk.sy, chunk.sw, chunk.sh);
      }
      const image = scene.add
        .image(chunk.x, chunk.y, chunk.key, chunk.frame)
        .setOrigin(0, 0)
        .setDisplaySize(chunk.w, chunk.h)
        .setDepth(kunningOverheadDepth(chunk.bottomY))
        .setVisible(false);
      this.overhead.push({ image, cells: chunk.cells, reveal: null });
      this.objects.push(image);
    }
  }

  // ------------------------------------------------------------------ 水面与锦鲤、荷叶
  private buildWater(): void {
    this.waterRects = KUNNING_MAP_WATER_RECTS;
    const rnd = seeded(17);
    for (const [c0, r0, c1, r1] of this.waterRects) {
      const x0 = c0 * KUNNING_MAP_TILE;
      const y0 = r0 * KUNNING_MAP_TILE;
      const w = (c1 - c0) * KUNNING_MAP_TILE;
      const h = (r1 - r0) * KUNNING_MAP_TILE;
      for (let i = 0; i < 14; i += 1) {
        this.ripples.push({
          x: x0 + rnd() * w,
          y: y0 + rnd() * h,
          rx: 14 + rnd() * 22,
          ry: 4 + rnd() * 6,
          phase: rnd() * Math.PI * 2,
          speed: 0.7 + rnd() * 0.8,
        });
      }
    }
    if (!this.waterRects.length) return;
    this.waterGraphics = this.scene.add.graphics().setDepth(LAYERS.background + 1);
    this.objects.push(this.waterGraphics);
  }

  private drawWater(): void {
    const g = this.waterGraphics;
    if (!g) return;
    g.clear();
    for (const [c0, r0, c1, r1] of this.waterRects) {
      // 池格有任一可见格才画高光水纹（unexplored 全暗时省指令；轻量 Graphics 叠在薄雾下）
      let anyExplored = false;
      for (let r = r0; r < r1 && !anyExplored; r += 1) {
        for (let c = c0; c < c1; c += 1) {
          if (this.ctx.explored.has(tileKey(c, r))) {
            anyExplored = true;
            break;
          }
        }
      }
      if (!anyExplored) continue;
      const x0 = c0 * KUNNING_MAP_TILE;
      const y0 = r0 * KUNNING_MAP_TILE;
      const w = (c1 - c0) * KUNNING_MAP_TILE;
      const h = (r1 - r0) * KUNNING_MAP_TILE;
      g.lineStyle(2, 0x8ad4c2, 0.18);
      for (const rp of this.ripples) {
        if (rp.x < x0 || rp.x > x0 + w || rp.y < y0 || rp.y > y0 + h) continue;
        const s = Math.sin(this.time * 0.002 * rp.speed + rp.phase);
        g.strokeEllipse(rp.x + s * 6, rp.y, rp.rx * (1 + s * 0.25), rp.ry);
      }
    }
  }

  private buildKoi(): void {
    const scene = this.scene;
    const keys = CINING_ASSET_KEYS.map.koi;
    const available = keys.map((key) => scene.textures.exists(key));
    if (!available.some(Boolean)) return;
    setPixelTextures(scene, keys.filter((_, i) => available[i]));
    prepareKoiFrames(scene);
    KUNNING_KOI_SPECS.forEach((spec, index) => {
      const key = keys[spec.texture];
      if (!key || !available[spec.texture]) return;
      const aspect = CINING_KOI_ASPECTS[spec.texture];
      const pose = ciningKoiPose(spec, 0);
      const frameOffset = (index * 7) % CINING_KOI_ANIM.frames;
      // 显式给首帧（绝不落回 __BASE 整条 sprite strip）
      const image = scene.add
        .image(pose.x, pose.y, key, frameOffset)
        .setOrigin(0.5, 0.5)
        .setDisplaySize(spec.size * aspect, spec.size)
        .setDepth(LAYERS.background + 2)
        .setRotation(pose.rotation);
      if (typeof image.setFrame === 'function') image.setFrame(frameOffset);
      this.kois.push({
        image,
        spec,
        frameOffset,
        lastFrame: frameOffset,
        appliedAlpha: -1,
        appliedVisible: true,
      });
      this.objects.push(image);
    });
  }

  /**
   * 锦鲤同步：位置/帧推进只在世界运行且非 reduced 时进行；雾态 alpha 每帧按所在池格收敛
   * （unknown 隐藏、explored 按 `1 - ciningFogAlpha('explored')`、visible 清晰），depth 固定 `LAYERS.background + 2`。
   */
  private syncKoi(dtMs: number, force = false): void {
    if (!this.kois.length) return;
    const advance = !this.ctx.reduced && !this.ctx.isWorldPaused();
    if (advance) this.timeKoi += dtMs;
    for (const koi of this.kois) {
      const pose = ciningKoiPose(koi.spec, this.ctx.reduced ? 0 : this.timeKoi);
      if (advance || force || this.ctx.reduced) {
        koi.image.setPosition(pose.x, pose.y).setRotation(pose.rotation);
      }
      const frame = this.ctx.reduced
        ? koi.frameOffset
        : (Math.floor(this.timeKoi / KUNNING_KOI_FRAME_MS) + koi.frameOffset) % CINING_KOI_ANIM.frames;
      if (frame !== koi.lastFrame || force) {
        koi.lastFrame = frame;
        if (typeof koi.image.setFrame === 'function') koi.image.setFrame(frame);
      }
      const col = Math.floor(pose.x / KUNNING_MAP_TILE);
      const row = Math.floor(pose.y / KUNNING_MAP_TILE);
      const key = tileKey(col, row);
      const state = ciningFogState(this.ctx.explored.has(key), this.ctx.visible.has(key));
      const visible = state !== 'unknown';
      const alpha = state === 'unknown' ? 0 : REVEAL_ALPHA[state];
      if (visible !== koi.appliedVisible || force) {
        koi.appliedVisible = visible;
        koi.image.setVisible(visible);
      }
      if (Math.abs(alpha - koi.appliedAlpha) > 1e-4 || force) {
        koi.appliedAlpha = alpha;
        koi.image.setAlpha(alpha);
      }
    }
  }
  private timeKoi = 0;

  private buildLotus(): void {
    const key = KUNNING_ASSET_KEYS.map.lotusCluster;
    // 贴图不存在时不画兜底 Graphics 椭圆，宁缺毋滥
    if (!this.scene.textures.exists(key)) return;
    setPixelTextures(this.scene, [key]);
    for (const item of buildKunningLotusPlan(KUNNING_MAP_WATER_RECTS)) {
      const image = this.scene.add
        .image(item.x, item.y, key, '__BASE')
        .setOrigin(0.5, 0.5)
        .setDisplaySize(item.size, item.size)
        .setDepth(LAYERS.background + 4)
        .setFlipX(item.flip);
      this.lotus.push({
        image,
        col: item.col,
        row: item.row,
        appliedAlpha: -1,
        appliedVisible: true,
      });
      this.objects.push(image);
    }
  }

  private syncLotus(): void {
    if (!this.lotus.length) return;
    for (const lotus of this.lotus) {
      const key = tileKey(lotus.col, lotus.row);
      const state = ciningFogState(this.ctx.explored.has(key), this.ctx.visible.has(key));
      const visible = state !== 'unknown';
      const alpha = state === 'unknown' ? 0 : REVEAL_ALPHA[state];
      if (visible !== lotus.appliedVisible) {
        lotus.appliedVisible = visible;
        lotus.image.setVisible(visible);
      }
      if (Math.abs(alpha - lotus.appliedAlpha) > 1e-4) {
        lotus.appliedAlpha = alpha;
        lotus.image.setAlpha(alpha);
      }
    }
  }

  // ------------------------------------------------------------------ 花瓣（基于新池水面与海棠树池 tile 计算）
  private buildPetalsData(): void {
    const rnd = seeded(73);
    const colors = [0xf6d9df, 0xf2bcc8, 0xfbe9ec, 0xeeb0bf];
    const bloomTrees = KUNNING_MAP_STANDEES.filter((s) => s.name === 'tree-bloom');
    const waterRects = this.waterRects;
    const total = 32;
    for (let i = 0; i < total; i += 1) {
      let x: number;
      let y: number;
      if (i % 2 === 0 && waterRects.length) {
        // 一半花瓣落在东西莲池水面附近（读 KUNNING_MAP_WATER_RECTS 自动适配新池）
        const rect = waterRects[Math.floor(i / 2) % waterRects.length]!;
        const [c0, r0, c1, r1] = rect;
        x = (c0 + rnd() * (c1 - c0)) * KUNNING_MAP_TILE;
        y = (r0 + rnd() * (r1 - r0)) * KUNNING_MAP_TILE;
      } else if (bloomTrees.length) {
        // 另一半花瓣飘在粉白海棠树下/冠幅下缘
        const tree = bloomTrees[i % bloomTrees.length]!;
        x = tree.x + (rnd() - 0.5) * tree.w * 0.62;
        y = tree.y - tree.h * 0.18 + (rnd() - 0.5) * 110;
      } else {
        x = 32 * KUNNING_MAP_TILE + (rnd() - 0.5) * 400;
        y = 44 * KUNNING_MAP_TILE + (rnd() - 0.5) * 400;
      }
      this.petals.push({
        x,
        y,
        driftX: 18 + rnd() * 26,
        span: 70 + rnd() * 70,
        phase: rnd() * Math.PI * 2,
        speed: 8 + rnd() * 10,
        color: colors[i % colors.length]!,
        size: 3.5 + rnd() * 2.5,
      });
    }
    this.petalGraphics = this.scene.add.graphics().setDepth(LAYERS.background + 5);
    this.objects.push(this.petalGraphics);
  }

  private drawPetals(): void {
    const g = this.petalGraphics;
    if (!g) return;
    g.clear();
    const t = this.time * 0.001;
    for (const p of this.petals) {
      const u = ((t * p.speed + p.phase * 40) % p.span) - p.span * 0.5;
      const x = p.x + Math.sin(t * 0.6 + p.phase) * p.driftX;
      const y = p.y + u;
      const col = Math.floor(x / KUNNING_MAP_TILE);
      const row = Math.floor(y / KUNNING_MAP_TILE);
      const key = tileKey(col, row);
      if (!this.ctx.explored.has(key) && !this.ctx.visible.has(key)) continue;
      const alpha = this.ctx.visible.has(key) ? 0.85 : 0.45;
      g.fillStyle(p.color, alpha);
      g.fillEllipse(x, y, p.size * 2, p.size * 1.4);
    }
  }

  // ------------------------------------------------------------------ 立物与树冠遮挡
  private buildStandees(): void {
    if (!KUNNING_MAP_STANDEES.length) return;
    const keys = [...new Set(KUNNING_MAP_STANDEES.map((s) => s.key))].filter((key) => this.scene.textures.exists(key));
    setPixelTextures(this.scene, keys);
    ensureKunningLanternHaloTexture(this.scene);
    for (const meta of KUNNING_MAP_STANDEES) {
      if (!this.scene.textures.exists(meta.key)) continue;
      const isTree = kunningIsCanopyOcclusionTree(meta.name);
      const image = this.scene.add
        .image(meta.x, meta.y, meta.key, '__BASE')
        .setOrigin(0.5, 1)
        .setDisplaySize(meta.w, meta.h)
        .setFlipX(meta.flip)
        .setDepth(characterDepth(meta.y, MAP_HEIGHT))
        .setAlpha(0)
        .setVisible(false);
      // 石宫灯暖光晕放灯室高度 meta.y - meta.h * 0.66（径向渐变柔光贴图，随灯体同雾态显隐）
      let glow: Phaser.GameObjects.Image | null = null;
      if (meta.name === 'lantern') {
        // 石宫灯暖光晕位置：灯室高度 meta.y - meta.h * 0.66
        glow = this.scene.add
          .image(meta.x, meta.y - meta.h * 0.66, KUNNING_LANTERN_HALO_TEXTURE)
          .setDisplaySize(meta.w * 3.2, meta.w * 2.8)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(characterDepth(meta.y, MAP_HEIGHT) - 1)
          .setVisible(false);
        this.objects.push(glow);
      }
      const prepared = prepareCanopyReveal(meta.col, meta.row, meta.probes);
      const standee: StandeeEntry = { meta, image, prepared, glow, isTree, reveal: null };
      this.standees.push(standee);
      this.objects.push(image);
      if (isTree) {
        this.treeCanopies.push({
          standee,
          occlusion: 0,
          target: false,
          appliedAlpha: -1,
        });
      }
    }
  }

  /**
   * 立物雾态显隐：非树冠立物直接按 reveal.alpha 落位；树冠立物的 alpha 统一交给 `syncTreeOcclusion`
   * 叠加遮挡系数（unknown 仍由 `reveal.visible=false` 隐藏，半透明绝不会把未知树显形）。
   */
  private syncStandees(): void {
    if (!this.standees.length) return;
    const visible = this.ctx.visible;
    const explored = this.ctx.explored;
    const revision = this.ctx.visionRevision ?? 0;
    const pos = this.ctx.player?.position;
    const actorCol = pos ? Math.floor(pos.x / KUNNING_MAP_TILE) : -1;
    const actorRow = pos ? Math.floor(pos.y / KUNNING_MAP_TILE) : -1;
    if (
      this.standeeRevision === revision
      && this.standeeExploredRef === explored
      && this.standeeExploredSize === explored.size
      && this.standeeActorCol === actorCol
      && this.standeeActorRow === actorRow
    ) {
      return;
    }
    this.standeeRevision = revision;
    this.standeeExploredRef = explored;
    this.standeeExploredSize = explored.size;
    this.standeeActorCol = actorCol;
    this.standeeActorRow = actorRow;
    const actor: CiningCanopyActor | undefined = pos
      ? { col: actorCol, row: actorRow, key: tileKey(actorCol, actorRow) }
      : undefined;
    for (const standee of this.standees) {
      const reveal = kunningStandeeReveal(standee.prepared, standee.meta.probes, visible, explored, actor);
      if (standee.reveal === reveal) continue;
      standee.reveal = reveal;
      standee.image.setVisible(reveal.visible);
      if (!standee.isTree) standee.image.setAlpha(reveal.alpha);
      if (standee.glow) standee.glow.setVisible(reveal.visible).setAlpha(reveal.alpha);
    }
  }

  /**
   * 海棠树冠遮挡半透明（契约 §2、邮件 281 同款）：
   * - 纯函数 `ciningTreeOccludesActor`：树在角色前面（同一 `characterDepth` 表，`mapHeight` 传坤宁宫 `MAP_HEIGHT`）
   *   且树冠探针覆盖角色可见身体 bbox ≥ 25%；
   * - alpha = `reveal.alpha × (1 - k×0.6)`（被遮挡 k=1 时 = `reveal.alpha × 0.4`）；
   * - **每帧在 `update` 推进，不走 `syncStandees` 的静止缓存闸门**（玩家在同一格内连续走位也实时收敛）；
   * - `reduced` 下遮挡仍生效并直接落位（k=1/0，不播过渡动画）；unknown（reveal.visible=false）恒隐藏。
   */
  private syncTreeOcclusion(dtMs: number): void {
    if (!this.treeCanopies.length) return;
    const pos = this.ctx.player?.position;
    let body: CiningOcclusionRect | null = null;
    if (pos) {
      const player = this.ctx.player as unknown as { display?: Phaser.GameObjects.Image | null } | undefined;
      const display = player?.display;
      const dw = display?.displayWidth;
      const dh = display?.displayHeight;
      const metrics: CiningActorBodyMetrics = typeof dw === 'number' && dw > 0 && typeof dh === 'number' && dh > 0
        ? {
            width: dw,
            height: dh,
            originY: Number.isFinite(display?.originY) ? Number(display?.originY) : CINING_ACTOR_BODY_DEFAULT.originY,
          }
        : CINING_ACTOR_BODY_DEFAULT;
      body = ciningActorBodyRect(pos, metrics);
    }
    this.treeOcclusionPasses += 1;
    for (const canopy of this.treeCanopies) {
      const standee = canopy.standee;
      const reveal = standee.reveal;
      const visible = reveal?.visible === true;
      const target = visible && pos !== undefined && body !== null && ciningTreeOccludesActor({
        treeBaseY: standee.meta.y,
        actorFeetY: pos.y,
        actorBody: body,
        probes: standee.meta.probes,
        tileSize: KUNNING_MAP_TILE,
        mapHeight: MAP_HEIGHT,
      });
      canopy.target = target;
      canopy.occlusion = this.ctx.reduced
        ? (target ? 1 : 0)
        : ciningOcclusionFade(canopy.occlusion, target, dtMs);
      const alpha = visible && reveal ? ciningTreeAlphaWithOcclusion(reveal.alpha, canopy.occlusion) : 0;
      if (Math.abs(alpha - canopy.appliedAlpha) > 1e-4) {
        canopy.appliedAlpha = alpha;
        standee.image.setAlpha(alpha);
      }
    }
  }

  // ------------------------------------------------------------------ 每帧同步
  private syncOverhead(): void {
    if (!this.overhead.length) return;
    const visible = this.ctx.visible;
    const explored = this.ctx.explored;
    const revision = this.ctx.visionRevision ?? 0;
    if (
      this.overheadRevision === revision
      && this.overheadExploredRef === explored
      && this.overheadExploredSize === explored.size
    ) {
      return;
    }
    this.overheadRevision = revision;
    this.overheadExploredRef = explored;
    this.overheadExploredSize = explored.size;
    for (const o of this.overhead) {
      const state = kunningOverheadReveal(o.cells, visible, explored);
      if (state === o.reveal) continue;
      o.reveal = state;
      if (state === 'hidden') {
        o.image.setVisible(false);
      } else {
        o.image.setVisible(true).setAlpha(state === 'full' ? REVEAL_ALPHA.visible : REVEAL_ALPHA.explored);
      }
    }
  }

  update(dtMs: number): void {
    if (this.destroyed) return;
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 16.67;
    // 立物雾态、树冠遮挡、锦鲤雾态与荷叶雾态都在暂停/静止闸门之前每帧同步（邮件 281 教训）
    this.syncStandees();
    this.syncTreeOcclusion(dt);
    this.syncOverhead();
    this.syncKoi(dt);
    this.syncLotus();
    if (this.ctx.isWorldPaused()) return;
    this.time += dt;
    if (!this.ctx.reduced) {
      this.fxAcc += dt;
      if (this.fxAcc >= FX_INTERVAL_MS) {
        this.fxAcc = 0;
        this.drawWater();
        this.drawPetals();
      }
    }
  }

  debug(): Record<string, unknown> {
    return {
      terrain: this.objects.filter((o) => o.type === 'Image').length,
      hasTerrain: this.hasTerrain,
      standees: this.standees.length,
      treeCanopies: this.treeCanopies.length,
      treeOcclusionPasses: this.treeOcclusionPasses,
      treeOccludedNow: this.treeCanopies.filter((c) => c.target).length,
      treeOcclusionK: this.treeCanopies.map((c) => Number(c.occlusion.toFixed(3))),
      overhead: this.overhead.length,
      ripples: this.ripples.length,
      petals: this.petals.length,
      kois: this.kois.length,
      koiDepth: LAYERS.background + 2,
      lotus: this.lotus.length,
      lotusClusters: this.lotus.length,
      lotusDepth: LAYERS.background + 4,
      waterRects: this.waterRects.map((r) => [...r]),
      time: Math.round(this.time),
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const o of this.objects) {
      try {
        o.destroy();
      } catch {
        // 场景 shutdown 阶段忽略已销毁对象
      }
    }
    this.objects.length = 0;
    this.standees.length = 0;
    this.treeCanopies.length = 0;
    this.overhead.length = 0;
    this.ripples.length = 0;
    this.petals.length = 0;
    this.kois.length = 0;
    this.lotus.length = 0;
  }
}
