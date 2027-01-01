import type Phaser from 'phaser';
import type {
  CiningCanopyActor,
  CiningCanopyProbe,
  CiningReveal,
  PreparedCiningCanopy,
} from '../../../world/cining-garden-reveal';
import type { CiningKoiSpec } from '../../../world/cining-koi';
import type { CiningPetalSource } from '../../../world/cining-petals';

/**
 * 通用宫苑表现（FieldGarden）的配置契约。
 *
 * 这是 `src/explore/types.ts` 中 `GardenDef` 的运行时等价参数对象：
 * 地图数据包（Phase 3 的 `garden.ts`）按这里的形状描述「有什么、在哪、怎么画」，
 * `FieldGarden` 只保留一份实现，慈宁宫 / 坤宁宫只给配置数据，不再各写一份类。
 */

export interface FieldGardenActor {
  readonly position?: { readonly x: number; readonly y: number };
  readonly display?: {
    readonly displayWidth?: number;
    readonly displayHeight?: number;
    readonly originY?: number;
  } | null;
}

/** FieldGarden 只读的最小上下文：场景、雾三态集合、弱动效、是否暂停、玩家位置。 */
export interface FieldGardenContext {
  readonly scene: Phaser.Scene;
  readonly visible: ReadonlySet<string>;
  readonly explored: ReadonlySet<string>;
  readonly visionRevision?: number;
  readonly reduced: boolean;
  readonly player?: FieldGardenActor | null;
  isWorldPaused?(): boolean;
}

/** 计划文档里的通用名（`FieldGarden(ctx: GardenContext, def)`）。 */
export type GardenContext = FieldGardenContext;

export interface FieldGardenTerrainBlock {
  readonly key: string;
  /** 兼容两种写法：`col/row/cols/rows`（格坐标）或 `x/y/w/h`（世界 px）。 */
  readonly col?: number;
  readonly row?: number;
  readonly cols?: number;
  readonly rows?: number;
  readonly x?: number;
  readonly y?: number;
  readonly w?: number;
  readonly h?: number;
  /** 单块覆盖贴图帧（坤宁宫底图必须显式 `__BASE`，避免 Phaser 4 firstFrame 落在 overhead 裁块帧上）。 */
  readonly frame?: string;
}

export interface FieldGardenTerrainDef {
  readonly blocks: readonly FieldGardenTerrainBlock[];
  /** 可选的底图纹理 key 清单（未进包时按存在性逐块跳过）。缺省取 `blocks` 的唯一 key。 */
  readonly keys?: readonly string[];
  /** 统一的贴图帧（如坤宁宫 `__BASE`）；单块 `frame` 优先级更高。 */
  readonly frame?: string;
}

/** 地图生成数据里的格坐标地形块（`w/h` 往往是源贴图像素尺寸，不能直接当显示尺寸）。 */
export interface GardenTerrainGridBlock {
  readonly key: string;
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
}

/**
 * 把格坐标地形块换算为 `FieldGarden` 的设计像素块（x/y/w/h = 格数 × tileSize）。
 * 地图生成数据里的 `w/h` 是源贴图像素（如 48px/格），而设计画面是 96px/格；
 * 直接把源数据块塞给 `FieldGarden` 会把底图缩成一半，露出大块空白（慈宁宫底图事故）。
 */
export function gardenTerrainBlocksFromGrid(
  blocks: readonly GardenTerrainGridBlock[],
  tileSize: number,
): FieldGardenTerrainBlock[] {
  return blocks.map((block) => ({
    key: block.key,
    x: block.col * tileSize,
    y: block.row * tileSize,
    w: block.cols * tileSize,
    h: block.rows * tileSize,
  }));
}

export interface FieldGardenOverheadEntry {
  readonly key: string;
  readonly frame: string;
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly bottomY: number;
  /** 该块覆盖的格 key 集（白雾三态聚合用）。 */
  readonly cells: readonly string[];
}

export type FieldGardenOverheadRevealFn = (
  cells: readonly string[],
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
) => CiningReveal;

export interface FieldGardenOverheadDef {
  readonly entries: readonly FieldGardenOverheadEntry[];
  /** 可选：预注册像素纹理的 key 清单（坤宁宫沿用底图块 key 全集）；缺省取 entries 的唯一 key。 */
  readonly keys?: readonly string[];
  /** 合并段元数据数量（debug.overheadRuns）；缺省用 entries.length。 */
  readonly runCount?: number;
  readonly depth: (bottomY: number) => number;
  /** 雾态聚合（缺省：任一 visible → visible；任一 explored → explored；否则 unknown）。 */
  readonly reveal?: FieldGardenOverheadRevealFn;
  /** 初始 alpha（慈宁 0 / 坤宁 1，均先隐藏）。缺省 0。 */
  readonly initialAlpha?: number;
}

export type FieldGardenWaterRect = readonly [number, number, number, number];

export interface FieldGardenWaterBlock {
  readonly key: string;
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
}

export interface FieldGardenWaterRipplesDef {
  /** `streak`：慈宁宫横移水光线条；`ellipse`：坤宁宫椭圆涟漪。 */
  readonly style: 'streak' | 'ellipse';
  readonly depth: number;
  readonly seed: number;
  /** `ellipse` 风格每池数量；缺省 14。 */
  readonly perRect?: number;
}

export interface FieldGardenWaterDef {
  readonly rects: readonly FieldGardenWaterRect[];
  readonly ripples: FieldGardenWaterRipplesDef;
  /** 半透明水面罩层（慈宁宫）。 */
  readonly surface?: {
    readonly color: number;
    readonly alpha: number;
    readonly depth: number;
  };
  /** 独立水面装饰层（慈宁宫荷叶分块）。 */
  readonly decor?: {
    readonly blocks: readonly FieldGardenWaterBlock[];
    readonly depth: number;
  };
}

export interface FieldGardenKoiDef {
  readonly specs: readonly CiningKoiSpec[];
  readonly textures: readonly string[];
  readonly aspects: readonly number[];
  readonly anim: {
    readonly frameW: number;
    readonly frameH: number;
    readonly frames: number;
    readonly frameMs: number;
  };
  readonly depth: number;
  readonly pose: (
    spec: CiningKoiSpec,
    tMs: number,
  ) => { readonly x: number; readonly y: number; readonly rotation: number };
  readonly frameOffsetStep: number;
  /** 首帧：慈宁省略帧（默认 0），坤宁显式给 frameOffset。 */
  readonly initialFrame: 'zero' | 'offset';
  /** 按所在格雾态收敛 alpha/visible（坤宁）；慈宁由白雾整层遮罩。 */
  readonly fogReveal?: boolean;
  /** `garden`：用全局 time 在暂停闸门后动画（慈宁）；`own`：syncKoi 自行推进 timeKoi（坤宁）。 */
  readonly timeMode?: 'garden' | 'own';
  /** 是否在 update 的非暂停/非 reduced 段内驱动（慈宁）。 */
  readonly animateWithGardenTime?: boolean;
}

export interface FieldGardenLotusItem {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly flip: boolean;
  readonly col: number;
  readonly row: number;
}

export interface FieldGardenLotusDef {
  readonly texture: string;
  readonly items: readonly FieldGardenLotusItem[];
  readonly depth: number;
}

export interface FieldGardenAmbientPetal {
  readonly x: number;
  readonly y: number;
  readonly driftX: number;
  readonly span: number;
  readonly phase: number;
  readonly speed: number;
  readonly color: number;
  readonly size: number;
}

export type FieldGardenPetalsDef =
  | {
    readonly style: 'drifting';
    readonly depth: number;
    readonly sources: readonly CiningPetalSource[];
    readonly seed?: number;
    readonly skipWhenReduced: boolean;
  }
  | {
    readonly style: 'ambient';
    readonly depth: number;
    readonly items: readonly FieldGardenAmbientPetal[];
    readonly skipWhenReduced: boolean;
  };

/** 花坛上空的环境小飞虫：蝴蝶（低饱和双翅）或蜜蜂（黄黑小点 + 高频叶翅）。 */
export type FieldGardenCritterKind = 'butterfly' | 'bee';

/** 一只环境小飞虫的确定性运动/配色参数（世界 px / 毫秒；运行期不做随机数）。 */
export interface FieldGardenCritterDef {
  readonly kind: FieldGardenCritterKind;
  /** 花坛/花圃锚点（世界 px，= 格坐标 × tileSize）。 */
  readonly x: number;
  readonly y: number;
  /** 轨迹半幅（px）：蝴蝶 Lissajous 漂移，蜜蜂绕锚点小圆飞绕。 */
  readonly radiusX: number;
  readonly radiusY: number;
  /** 轨迹角速度（rad/ms）与初相；`dir` 只翻转绕飞方向。 */
  readonly driftSpeed: number;
  readonly phaseX: number;
  readonly phaseY: number;
  readonly dir: 1 | -1;
  /** 轻微上下起伏（px / rad·ms⁻¹ / rad）。 */
  readonly bobAmp: number;
  readonly bobSpeed: number;
  readonly bobPhase: number;
  /** 扇翅角速度（rad/ms）与初相：`sin` 开合 → 左右翅宽度收缩（蝴蝶慢、蜜蜂高频）。 */
  readonly flapSpeed: number;
  readonly flapPhase: number;
  /** 体型基准（设计 px）与主色/辅色（蝴蝶翅色 / 蜜蜂条纹）。 */
  readonly size: number;
  readonly color: number;
  readonly accent: number;
}

/**
 * 动态氛围（蝴蝶/蜜蜂）配置：纯 Graphics 绘制，不新增贴图/资源 key。
 * 用固定种子一次性生成确定性参数，同 `t` 同位置（暂停/减弱动效不推进）。
 */
export interface FieldGardenCrittersDef {
  readonly depth: number;
  readonly items: readonly FieldGardenCritterDef[];
  /** 减弱动效：整层不建、不绘制、不推进（与落瓣/水纹同口径）。 */
  readonly skipWhenReduced: boolean;
  /**
   * 按所在格 `ctx.visible / ctx.explored` 收敛 alpha（坤宁宫 true：unknown 不画、explored 0.45、visible 0.9）；
   * false 交给整层白雾遮罩（慈宁宫，与 drifting 落瓣同口径）。
   */
  readonly fogReveal?: boolean;
  /** 固定种子（相位/颜色/半径/半径抖动全部由它派生；仅构建期使用，运行期无随机）。 */
  readonly seed?: number;
}

export interface FieldGardenStandeeMeta {
  readonly name: string;
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly col: number;
  readonly row: number;
  readonly flip?: boolean;
  readonly probes: readonly CiningCanopyProbe[];
}

export type FieldGardenStandeeRevealFn = (
  prepared: PreparedCiningCanopy,
  probes: readonly CiningCanopyProbe[],
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
  actor?: CiningCanopyActor,
) => CiningReveal;

export interface FieldGardenLanternDef {
  /** 挂光晕的立物 name（坤宁宫 `lantern`）。 */
  readonly standeeName: string;
  readonly texture: string;
  /** 创建光晕纹理的幂等钩子（如坤宁宫径向渐变 canvas 纹理）。 */
  readonly ensureTexture?: (scene: Phaser.Scene) => unknown;
  /** 光晕中心世界 y（由立物元数据算）。 */
  readonly glowY: (meta: FieldGardenStandeeMeta) => number;
  readonly widthScale: number;
  readonly heightScale: number;
  readonly blendMode: number;
  readonly depthOffset: number;
}

export interface FieldGardenStandeesDef {
  readonly items: readonly FieldGardenStandeeMeta[];
  readonly depth: (baseY: number) => number;
  readonly frame?: string;
  /** 立物雾态显隐（缺省 ciningRevealForPreparedCanopy）。 */
  readonly reveal?: FieldGardenStandeeRevealFn;
  /** 树冠立物的 alpha 只交给 syncTreeOcclusion 每帧叠加（坤宁）；缺省由 syncStandees 先落 reveal.alpha（慈宁）。 */
  readonly deferTreeAlphaToOcclusion?: boolean;
  readonly lantern?: FieldGardenLanternDef;
}

/**
 * 立物描边（**可选、默认关闭**；只有显式给出本配置的花园才派生描边纹理）。
 *
 * 纹理准备阶段从现有源纹理派生一张同尺寸、带 `px` 源像素深色描边的运行时 CanvasTexture
 * （不改源 webp、不新增资源 key、不改 bundles；NEAREST 过滤不变）。
 */
export interface FieldGardenStandeeOutlineDef {
  /** 描边颜色（0xRRGGBB，如 `0x1a1410`）。 */
  readonly color: number;
  /** 描边宽度（源纹理像素，≥1；1 = 1 源 px）。 */
  readonly px: number;
  /**
   * 按立物 `name` 跳过描边（缺省不跳过）。
   * 有机体（树冠 / 花 / 草 / 芦苇 / 绿篱）的外沿是细碎叶尖，硬描边会让它们像贴纸——
   * 2026-12-31 用户反馈「灌木有些出戏」后加入；只跳过派生纹理，源纹理与显隐逻辑不变。
   */
  readonly skipNames?: readonly string[];
}

export interface FieldGardenTreeMeta {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

export interface FieldGardenSilkAnchor {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

export interface FieldGardenSilkDef {
  readonly keys: readonly string[];
  readonly anchors: readonly FieldGardenSilkAnchor[];
  readonly frameMs: number;
  readonly frames: number;
}

export interface FieldGardenSilhouetteZone {
  readonly rect: readonly [number, number, number, number];
}

export interface FieldGardenSilhouettesDef {
  readonly zones: readonly FieldGardenSilhouetteZone[];
}

export type FieldGardenSyncStep = 'standees' | 'overhead' | 'tree-occlusion' | 'koi' | 'lotus';

export interface FieldGardenRuntimeDef {
  readonly tileSize: number;
  readonly cols: number;
  readonly rows: number;
  readonly mapHeight: number;
  /** dt 规范化：非法值回退 `fallbackMs`，若给 `maxMs` 则封顶。 */
  readonly dt: {
    readonly fallbackMs: number;
    readonly maxMs?: number;
  };
  /** 每帧调用顺序（在暂停闸门之前；与 `visionRevision` 等只读收敛同源）。 */
  readonly prePauseSync: readonly FieldGardenSyncStep[];
  readonly onBuild?: {
    readonly syncStandees?: boolean;
    readonly syncOverhead?: boolean;
    readonly syncTreeOcclusion?: boolean;
    readonly syncKoi?: boolean;
    readonly syncLotus?: boolean;
    readonly drawWater?: boolean;
    readonly drawPetals?: boolean;
    readonly drawCritters?: boolean;
    readonly skipDrawWhenReduced?: boolean;
  };
  /** 是否在非暂停/非 reduced 时按 `fxIntervalMs` 节流重绘水纹、落瓣与蝴蝶/蜜蜂。 */
  readonly animateFx?: boolean;
  readonly fxIntervalMs: number;
  readonly fxAccumulate: 'remainder' | 'reset';
}

export interface FieldGardenDef {
  readonly runtime: FieldGardenRuntimeDef;
  readonly terrain: FieldGardenTerrainDef;
  readonly overhead?: FieldGardenOverheadDef;
  readonly water?: FieldGardenWaterDef;
  readonly koi?: FieldGardenKoiDef;
  readonly lotus?: FieldGardenLotusDef;
  readonly petals?: FieldGardenPetalsDef;
  readonly critters?: FieldGardenCrittersDef;
  readonly standees?: FieldGardenStandeesDef;
  /** 立物描边：缺省即关闭（慈宁宫与其它地图完全不受影响）。 */
  readonly standeeOutline?: FieldGardenStandeeOutlineDef;
  /** 树冠遮挡元数据（按立物 x/y 对位；慈宁两株海棠）。 */
  readonly trees?: readonly FieldGardenTreeMeta[];
  /** 按立物 name 进入树冠遮挡（坤宁宫 `tree-bloom`）。 */
  readonly canopyNames?: readonly string[];
  /** 树冠遮挡在 reduced 下是否立即落位（坤宁）；缺省走平滑淡入淡出（慈宁）。 */
  readonly treeOcclusionImmediateInReduced?: boolean;
  readonly silk?: FieldGardenSilkDef;
  readonly silhouettes?: FieldGardenSilhouettesDef;
}
