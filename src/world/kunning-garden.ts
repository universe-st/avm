import Phaser from 'phaser';
import { LAYERS, characterDepth } from '../render/layers';
import { tileKey } from '../map/core/vision';
import { CINING_ASSET_KEYS, KUNNING_ASSET_KEYS } from '../assets/keys';
import type { KunningContext } from './kunning-context';
import {
  GARDEN_LANTERN_HALO_PEAK_ALPHA,
  GARDEN_LANTERN_HALO_TEXTURE,
  ensureGardenLanternHaloTexture,
} from './lantern-halo';
import {
  FieldGarden,
  gardenCritterPlan,
  gardenTerrainBlocksFromGrid,
  type FieldGardenAmbientPetal,
  type FieldGardenDef,
  type GardenCritterAnchor,
} from '../explore/features/garden';
import {
  KUNNING_MAP_BLOCKS,
  KUNNING_MAP_COLS,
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
  type CiningCanopyActor,
  type CiningCanopyProbe,
  type CiningReveal,
  type PreparedCiningCanopy,
} from './cining-garden-reveal';
import {
  CINING_KOI_ANIM,
  CINING_KOI_ASPECTS,
  CINING_KOI_BANDS,
  ciningKoiEnvelope,
  ciningKoiPose,
  type CiningKoiSpec,
} from './cining-koi';

const MAP_HEIGHT = KUNNING_MAP_ROWS * KUNNING_MAP_TILE;

/** 锦鲤水域相对水面外接矩形的内缩像素（契约：池内缩 20px 矩形内游动）。 */
export const KUNNING_KOI_WATER_INSET = 20;
/** 锦鲤帧切间隔（沿用慈宁宫 24 帧 128×176 序列帧的 90ms/帧）。 */
export const KUNNING_KOI_FRAME_MS = CINING_KOI_ANIM.frameMs;
/** 荷叶莲花簇数量（12 簇，落在契约 10–14 区间）与显示尺寸区间（80–125 设计 px）。 */
export const KUNNING_LOTUS_COUNT = 12;
export const KUNNING_LOTUS_SIZE_RANGE = [80, 125] as const;
export const KUNNING_LOTUS_SEED = 20261230;

/** 石宫灯柔光晕运行时 canvas 纹理 key（共享模块真值，旧导出名保留供既有调用方/测试）。 */
export const KUNNING_LANTERN_HALO_TEXTURE = GARDEN_LANTERN_HALO_TEXTURE;
/** 宫灯光晕中心峰值 alpha（≤0.28 契约），边缘平滑降到 0。 */
export const KUNNING_LANTERN_HALO_PEAK_ALPHA = GARDEN_LANTERN_HALO_PEAK_ALPHA;
/** 旧导出名保留：与慈宁宫共用 `ensureGardenLanternHaloTexture`（幂等生成一次）。 */
export const ensureKunningLanternHaloTexture = ensureGardenLanternHaloTexture;

/**
 * 坤宁宫立物描边（C3 笔触统一）：1 源 px 深色描边 `#1a1410`。
 * 只坤宁宫花园显式开启；慈宁宫与其它地图不传 `standeeOutline`，完全不受影响。
 *
 * `skipNames`：有机体立物不描边——树冠 / 花 / 草 / 芦苇 / 绿篱的外沿是细碎叶尖，
 * 硬黑描边会让它们像贴纸（2026-12-31 用户真机反馈「这个灌木是不是有些出戏」）。
 * 硬质器物（花缸 / 香炉 / 瑞鹤 / 宫灯 / 石凳 / 井栏 / 假山 / 纸堆）保留描边。
 */
export const KUNNING_STANDEE_OUTLINE = {
  color: 0x1a1410,
  px: 1,
  skipNames: [
    'hedge',
    'tree-bloom',
    'tree-bare',
    'peony',
    'peony-white',
    'peony-pink',
    'hosta',
    'reeds',
    'flower-cluster-pink',
    'flower-cluster-iris',
  ],
} as const;

/**
 * 枯树 `tree-bare` 不参与 0.4 幽灵半透明：只有宽冠活海棠 `tree-bloom` 进树冠遮挡淡化。
 */
export function kunningIsCanopyOcclusionTree(name: string): boolean {
  return name === 'tree-bloom';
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

/** 树冠遮挡条目（保留旧导出的结构形状，供类型引用）。 */
export interface KunningTreeCanopyEntry {
  readonly standee: { readonly meta: (typeof KUNNING_MAP_STANDEES)[number] };
  occlusion: number;
  target: boolean;
  appliedAlpha: number;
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

/** 坤宁宫落瓣数据（旧 KunningGarden.buildPetalsData 等价抽出的纯数据生成）。 */
function buildKunningPetalPlan(): readonly FieldGardenAmbientPetal[] {
  const rnd = seeded(73);
  const colors = [0xf6d9df, 0xf2bcc8, 0xfbe9ec, 0xeeb0bf];
  const bloomTrees = KUNNING_MAP_STANDEES.filter((s) => s.name === 'tree-bloom');
  const waterRects = KUNNING_MAP_WATER_RECTS;
  const total = 32;
  const items: FieldGardenAmbientPetal[] = [];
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
    items.push({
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
  return items;
}

/** 坤宁宫 10 块花圃上空的动态氛围锚点（格坐标；蝴蝶 6 + 蜜蜂 4 = 10，不超过每图 10 只上限）。 */
export const KUNNING_CRITTER_ANCHORS: readonly GardenCritterAnchor[] = [
  { kind: 'butterfly', col: 25.5, row: 33 },
  { kind: 'butterfly', col: 38.5, row: 33 },
  { kind: 'bee', col: 8, row: 37 },
  { kind: 'butterfly', col: 8, row: 46.5 },
  { kind: 'bee', col: 8, row: 53 },
  { kind: 'butterfly', col: 16.5, row: 60 },
  { kind: 'butterfly', col: 49, row: 64.5 },
  { kind: 'bee', col: 16.5, row: 70 },
  { kind: 'butterfly', col: 8.5, row: 70.5 },
  { kind: 'bee', col: 9.5, row: 77.5 },
];
/** 坤宁宫飞虫固定种子（相位/颜色/半径/锚点抖动确定：同 t 同位置，重进画面一致）。 */
export const KUNNING_CRITTER_SEED = 0x4b6e9c31;

/** 坤宁宫宫苑配置（Phase 3 迁入地图包前的数据真值；表现实现统一在 FieldGarden）。 */
export const KUNNING_GARDEN_DEF: FieldGardenDef = {
  runtime: {
    tileSize: KUNNING_MAP_TILE,
    cols: KUNNING_MAP_COLS,
    rows: KUNNING_MAP_ROWS,
    mapHeight: MAP_HEIGHT,
    dt: { fallbackMs: 16.67 },
    prePauseSync: ['standees', 'tree-occlusion', 'overhead', 'koi', 'lotus'],
    onBuild: {
      syncStandees: true,
      syncTreeOcclusion: true,
      syncKoi: true,
      syncLotus: true,
      drawWater: true,
      drawPetals: true,
      drawCritters: true,
      skipDrawWhenReduced: true,
    },
    animateFx: true,
    fxIntervalMs: 50,
    fxAccumulate: 'reset',
  },
  terrain: {
    blocks: gardenTerrainBlocksFromGrid(KUNNING_MAP_BLOCKS, KUNNING_MAP_TILE),
    frame: '__BASE',
  },
  overhead: {
    keys: [...new Set(KUNNING_MAP_BLOCKS.map((block) => block.key))],
    entries: kunningOverheadChunks().map((chunk) => ({
      key: chunk.key,
      frame: chunk.frame,
      sx: chunk.sx,
      sy: chunk.sy,
      sw: chunk.sw,
      sh: chunk.sh,
      x: chunk.x,
      y: chunk.y,
      w: chunk.w,
      h: chunk.h,
      bottomY: chunk.bottomY,
      cells: chunk.cells,
    })),
    depth: (bottomY) => kunningOverheadDepth(bottomY),
    reveal: (cells, visible, explored) => {
      const state = kunningOverheadReveal(cells, visible, explored);
      return ciningRevealFromState(state === 'full' ? 'visible' : state === 'explored' ? 'explored' : 'unknown');
    },
    initialAlpha: 1,
  },
  water: {
    rects: KUNNING_MAP_WATER_RECTS,
    ripples: {
      style: 'ellipse',
      depth: LAYERS.background + 1,
      seed: 17,
      perRect: 14,
    },
  },
  koi: {
    specs: KUNNING_KOI_SPECS,
    textures: CINING_ASSET_KEYS.map.koi,
    aspects: CINING_KOI_ASPECTS,
    anim: CINING_KOI_ANIM,
    depth: LAYERS.background + 2,
    pose: ciningKoiPose,
    frameOffsetStep: 7,
    initialFrame: 'offset',
    fogReveal: true,
    timeMode: 'own',
    animateWithGardenTime: false,
  },
  lotus: {
    texture: KUNNING_ASSET_KEYS.map.lotusCluster,
    items: buildKunningLotusPlan(KUNNING_MAP_WATER_RECTS),
    depth: LAYERS.background + 4,
  },
  petals: {
    style: 'ambient',
    depth: LAYERS.background + 5,
    items: buildKunningPetalPlan(),
    skipWhenReduced: false,
  },
  // 蝴蝶/蜜蜂：花圃上空 6 蝴蝶 + 4 蜜蜂（纯 Graphics，不新增资源 key）。
  // 深度在落瓣之上、白雾(500)/立物/角色之下：逐只按所在格 visible/explored 收敛 alpha（坤宁宫专属口径）。
  critters: {
    depth: LAYERS.background + 6,
    items: gardenCritterPlan(KUNNING_CRITTER_ANCHORS, KUNNING_MAP_TILE, KUNNING_CRITTER_SEED),
    skipWhenReduced: true,
    fogReveal: true,
    seed: KUNNING_CRITTER_SEED,
  },
  standees: {
    items: KUNNING_MAP_STANDEES,
    frame: '__BASE',
    depth: (baseY) => characterDepth(baseY, MAP_HEIGHT),
    reveal: kunningStandeeReveal,
    deferTreeAlphaToOcclusion: true,
    lantern: {
      standeeName: 'lantern',
      texture: KUNNING_LANTERN_HALO_TEXTURE,
      ensureTexture: ensureKunningLanternHaloTexture,
      glowY: (meta) => meta.y - meta.h * 0.66,
      widthScale: 3.2,
      heightScale: 2.8,
      blendMode: Phaser.BlendModes.ADD,
      depthOffset: -1,
    },
  },
  canopyNames: ['tree-bloom'],
  treeOcclusionImmediateInReduced: true,
  // C3：立物 1 源 px 深色描边（运行时从现有源纹理派生，不改源 webp / 不新增资源 key）。
  standeeOutline: KUNNING_STANDEE_OUTLINE,
};

/**
 * 坤宁宫宫苑（薄包装）：表现全部委托通用 `FieldGarden`，地图差异
 * （底图/overhead/双池锦鲤/荷叶莲花/水纹/落瓣/立物/树冠遮挡/宫灯柔光）由 `KUNNING_GARDEN_DEF` 配置驱动。
 * 无未探索金色方框剪影（由配置中不提供 silhouettes 决定）。
 */
export class KunningGarden {
  private readonly field: FieldGarden;
  readonly hasTerrain: boolean;

  constructor(ctx: KunningContext) {
    this.field = new FieldGarden(ctx, KUNNING_GARDEN_DEF);
    this.hasTerrain = this.field.hasTerrain;
  }

  update(dtMs: number): void {
    this.field.update(dtMs);
  }

  debug(): Record<string, unknown> {
    return this.field.debug();
  }

  destroy(): void {
    this.field.destroy();
  }
}
