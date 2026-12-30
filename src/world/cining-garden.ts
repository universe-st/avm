import type { CiningContext, CiningGardenApi } from '../scenes/cining-context';
import { CINING_ASSET_KEYS } from '../assets/keys';
import { FieldGarden, gardenTerrainBlocksFromGrid, type FieldGardenDef } from '../explore/features/garden';
import { ciningPropDepth } from './cining-garden-reveal';
import {
  CINING_MAP_BLOCKS,
  CINING_MAP_COLS,
  CINING_MAP_OVERHEAD,
  CINING_MAP_PETAL_SOURCES,
  CINING_MAP_ROWS,
  CINING_MAP_SILK,
  CINING_MAP_SILK_ANCHORS,
  CINING_MAP_STANDEES,
  CINING_MAP_TILE,
  CINING_MAP_TREES,
  CINING_MAP_WATER_DECORS,
  CINING_MAP_WATER_RECTS,
  CINING_MAP_ZONES,
} from './cining-map.gen';
import {
  ciningOverheadCells,
  ciningOverheadDepth,
  ciningOverheadReveal,
} from './cining-overhead';
import {
  CINING_KOI_ANIM,
  CINING_KOI_ASPECTS,
  CINING_KOI_PLAN,
  ciningKoiPose,
} from './cining-koi';
import { CINING_WATER_LAYERS, CINING_WATER_SURFACE } from './cining-water';

/**
 * 水纹/落瓣是慢速环境动效：30Hz 重绘在视觉上无差别，却能把
 * 3 池 45 条水纹 + 26 片落瓣的 Graphics 指令重建次数砍掉一半。
 */
export const CINING_GARDEN_FX_INTERVAL_MS = 1000 / 30;

const CINING_MAP_HEIGHT = CINING_MAP_ROWS * CINING_MAP_TILE;

/** 慈宁宫宫苑配置（Phase 3 迁入地图包前的数据真值；表现实现统一在 FieldGarden）。 */
const CINING_GARDEN_DEF: FieldGardenDef = {
  runtime: {
    tileSize: CINING_MAP_TILE,
    cols: CINING_MAP_COLS,
    rows: CINING_MAP_ROWS,
    mapHeight: CINING_MAP_HEIGHT,
    dt: { fallbackMs: 0, maxMs: 120 },
    prePauseSync: ['standees', 'overhead', 'tree-occlusion'],
    onBuild: {
      syncStandees: true,
      syncOverhead: true,
      drawWater: true,
      drawPetals: true,
      skipDrawWhenReduced: false,
    },
    animateFx: true,
    fxIntervalMs: CINING_GARDEN_FX_INTERVAL_MS,
    fxAccumulate: 'remainder',
  },
  terrain: {
    // 生成数据块的 w/h 是源贴图像素（1152×864），不是设计显示尺寸；按 96px 格换算为 2304×1728。
    blocks: gardenTerrainBlocksFromGrid(CINING_MAP_BLOCKS, CINING_MAP_TILE),
    keys: CINING_ASSET_KEYS.map.terrain,
  },
  overhead: {
    entries: ciningOverheadCells(CINING_MAP_OVERHEAD).map((cell) => ({
      key: cell.key,
      frame: cell.frame,
      sx: cell.sx,
      sy: cell.sy,
      sw: cell.sw,
      sh: cell.sh,
      x: cell.x,
      y: cell.y,
      w: cell.w,
      h: cell.h,
      bottomY: cell.bottomY,
      cells: [cell.tileKey],
    })),
    runCount: CINING_MAP_OVERHEAD.length,
    depth: (bottomY) => ciningOverheadDepth(bottomY),
    reveal: ciningOverheadReveal,
    initialAlpha: 0,
  },
  water: {
    rects: CINING_MAP_WATER_RECTS,
    ripples: {
      style: 'streak',
      depth: CINING_WATER_LAYERS.ripples,
      seed: 0x51a7c1,
    },
    surface: {
      color: CINING_WATER_SURFACE.color,
      alpha: CINING_WATER_SURFACE.alpha,
      depth: CINING_WATER_LAYERS.surface,
    },
    decor: {
      blocks: CINING_MAP_WATER_DECORS,
      depth: CINING_WATER_LAYERS.decor,
    },
  },
  koi: {
    specs: CINING_KOI_PLAN,
    textures: CINING_ASSET_KEYS.map.koi,
    aspects: CINING_KOI_ASPECTS,
    anim: CINING_KOI_ANIM,
    depth: CINING_WATER_LAYERS.koi,
    pose: ciningKoiPose,
    frameOffsetStep: 7,
    initialFrame: 'zero',
    fogReveal: false,
    timeMode: 'garden',
    animateWithGardenTime: true,
  },
  petals: {
    style: 'drifting',
    depth: CINING_WATER_LAYERS.ripples,
    sources: CINING_MAP_PETAL_SOURCES,
    skipWhenReduced: true,
  },
  standees: {
    items: CINING_MAP_STANDEES,
    depth: (baseY) => ciningPropDepth(baseY),
  },
  trees: CINING_MAP_TREES,
  silk: {
    keys: CINING_MAP_SILK.keys,
    anchors: CINING_MAP_SILK_ANCHORS,
    frameMs: CINING_MAP_SILK.frameMs,
    frames: CINING_MAP_SILK.frames,
  },
  silhouettes: {
    zones: CINING_MAP_ZONES,
  },
};

/**
 * 慈宁宫 C6 · 宫苑地景（薄包装）：表现全部委托通用 `FieldGarden`，
 * 地图差异（底图/屋檐/水面/锦鲤/落瓣/立物/红绸/剪影）由 `CINING_GARDEN_DEF` 数据驱动。
 */
export class CiningGarden implements CiningGardenApi {
  private readonly field: FieldGarden;
  /** 静态底图是否至少贴上了一块（供 C2 调试/兜底判断，只读）。 */
  readonly hasTerrain: boolean;

  constructor(ctx: CiningContext) {
    this.field = new FieldGarden(ctx, CINING_GARDEN_DEF);
    this.hasTerrain = this.field.hasTerrain;
  }

  update(dtMs: number): void {
    this.field.update(dtMs);
  }

  /** 只读调试快照（预览/测试用；不改变任何状态）。 */
  debug(): unknown {
    return this.field.debug();
  }

  destroy(): void {
    this.field.destroy();
  }
}
