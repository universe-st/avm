import Phaser from 'phaser';
import { LAYERS } from '../../../render/layers';
import { tileKey } from '../../../map/core/vision';
import { setPixelTextures } from '../../../ui/pixel';
import {
  ciningRevealForPreparedCanopy,
  ciningRevealFromState,
  prepareCanopyReveal,
  type CiningCanopyActor,
  type CiningCanopyProbe,
  type CiningReveal,
  type PreparedCiningCanopy,
} from '../../../world/cining-garden-reveal';
import {
  ciningActorBodyRect,
  ciningOcclusionFade,
  ciningTreeAlphaWithOcclusion,
  ciningTreeOccludesActor,
  CINING_ACTOR_BODY_DEFAULT,
  type CiningActorBodyMetrics,
  type CiningOcclusionRect,
} from '../../../world/cining-tree-occlusion';
import { ciningFogAlpha, ciningFogState } from '../../../world/cining-fog';
import {
  ciningPetalPlan,
  ciningPetalPose,
  type CiningPetal,
  type CiningPetalPose,
} from '../../../world/cining-petals';
import type { CiningKoiSpec } from '../../../world/cining-koi';
import { ensureStandeeOutlineTexture } from './standee-outline';
import {
  GARDEN_CRITTER_FOG_ALPHA,
  drawGardenCritter,
  gardenCritterPose,
  type FieldGardenCritterPose,
} from './critters';
import type {
  FieldGardenAmbientPetal,
  FieldGardenContext,
  FieldGardenCritterDef,
  FieldGardenDef,
  FieldGardenKoiDef,
  FieldGardenOverheadEntry,
  FieldGardenStandeeMeta,
  FieldGardenStandeeRevealFn,
  FieldGardenTerrainBlock,
} from './garden-types';

/** 三态显隐：unknown=0、explored/visible=`1 - ciningFogAlpha(state)`（与白雾同源，不写死常量）。 */
const REVEAL_ALPHA = {
  visible: 1 - ciningFogAlpha('visible'),
  explored: 1 - ciningFogAlpha('explored'),
  unknown: 0,
} as const;

/** 为锦鲤 sprite strip（24 帧横排）登记帧切片；同一张贴图只登记一次，重进/重载安全。 */
function prepareKoiFrames(scene: Phaser.Scene, def: FieldGardenKoiDef): void {
  const { frameW, frameH, frames } = def.anim;
  for (const key of def.textures) {
    if (!scene.textures.exists(key)) continue;
    const texture = scene.textures.get(key);
    if (!texture || typeof texture.add !== 'function' || typeof texture.has !== 'function') continue;
    if (texture.has('0')) continue;
    for (let i = 0; i < frames; i += 1) texture.add(i, 0, i * frameW, 0, frameW, frameH);
  }
}

/** 从底图纹理登记一个 overhead 裁切帧（同一 texture 只登记一次；缺 API 的假场景安全跳过）。 */
function prepareOverheadFrame(scene: Phaser.Scene, entry: FieldGardenOverheadEntry): void {
  const texture = scene.textures.get(entry.key) as
    | (Phaser.Textures.Texture & {
      add?: (name: string, sourceIndex: number, x: number, y: number, w: number, h: number) => unknown;
      has?: (name: string) => boolean;
    })
    | undefined;
  if (
    texture
    && typeof texture.has === 'function'
    && typeof texture.add === 'function'
    && !texture.has(entry.frame)
  ) {
    texture.add(entry.frame, 0, entry.sx, entry.sy, entry.sw, entry.sh);
  }
}

/** 缺省立物雾态：公共 `ciningRevealForPreparedCanopy` 口径（兼容探针参数）。 */
function defaultStandeeReveal(
  prepared: PreparedCiningCanopy,
  _probes: readonly CiningCanopyProbe[],
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
  actor?: CiningCanopyActor,
): CiningReveal {
  return ciningRevealForPreparedCanopy(prepared, visible, explored, actor);
}

/** 缺省 overhead 雾态聚合：任一 visible → visible；否则任一 explored → explored；否则 unknown。 */
function defaultOverheadReveal(
  cells: readonly string[],
  visible: ReadonlySet<string>,
  explored: ReadonlySet<string>,
): CiningReveal {
  let exploredAny = false;
  for (let i = 0; i < cells.length; i += 1) {
    const key = cells[i]!;
    if (visible.has(key)) return ciningRevealFromState('visible');
    if (explored.has(key)) exploredAny = true;
  }
  return ciningRevealFromState(exploredAny ? 'explored' : 'unknown');
}

/** mulberry32：固定 seed 的确定性随机（不用 Math.random，预览/重进画面一致）。 */
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface KoiSprite {
  readonly image: Phaser.GameObjects.Image;
  readonly spec: CiningKoiSpec;
  readonly frameOffset: number;
  lastFrame: number;
  appliedAlpha: number;
  appliedVisible: boolean;
}

interface Standee {
  readonly image: Phaser.GameObjects.Image;
  readonly meta: FieldGardenStandeeMeta;
  readonly prepared: PreparedCiningCanopy;
  readonly glow: Phaser.GameObjects.Image | null;
  readonly isTree: boolean;
  reveal: CiningReveal | null;
}

/**
 * 树冠遮挡状态：一棵树（Standee）+ 挂在它身上的红绸（若已建）。
 * occlusion=0 → 树按 reveal.alpha 原样显示；occlusion=1 → reveal.alpha × 0.4。
 */
interface TreeCanopy {
  readonly standee: Standee;
  readonly treeId: string;
  /** 树根脚底 y（`characterDepth` 比较用，与 standee.image 的 depth 同源）。 */
  readonly baseY: number;
  silk: SilkSprite | null;
  occlusion: number;
  target: boolean;
  /** 上次写入贴图的 alpha（-1 = 尚未写过）；只在变化时调 setAlpha。 */
  appliedAlpha: number;
  appliedSilkAlpha: number;
}

interface OverheadSprite {
  readonly image: Phaser.GameObjects.Image;
  readonly entry: FieldGardenOverheadEntry;
  reveal: CiningReveal | null;
  /** 是否挂在场景显示列表里（隐藏的裁块移出显示列表，不再参与排序/渲染遍历）。 */
  inDisplayList: boolean;
}

interface SilkSprite {
  readonly sprite: Phaser.GameObjects.Image;
  readonly anchorIndex: number;
  /** 树上的红绸：跟随该树的立物雾态显隐。 */
  readonly prepared: PreparedCiningCanopy | null;
  reveal: CiningReveal | null;
}

interface StreakRipple {
  readonly kind: 'streak';
  readonly x: number;
  readonly y: number;
  readonly len: number;
  readonly speed: number;
  readonly phase: number;
  readonly period: number;
  readonly wob: number;
  readonly sparkle: boolean;
}

interface EllipseRipple {
  readonly kind: 'ellipse';
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  readonly phase: number;
  readonly speed: number;
}

interface LotusEntry {
  readonly image: Phaser.GameObjects.Image;
  readonly col: number;
  readonly row: number;
  appliedAlpha: number;
  appliedVisible: boolean;
}

/**
 * 通用宫苑表现：静态底图 + overhead 纵深 + 水面/水面罩/装饰 + 锦鲤 + 莲簇 + 落瓣 +
 * 立物（与角色同表纵深 + 白雾三态 + 树冠遮挡半透明 + 可选 1 源 px 深色描边）+ 红绸 + 未探索剪影 + 宫灯光晕。
 *
 * 边界：只画表现、只读 `ctx.visible / ctx.explored / ctx.reduced / ctx.player`，
 * 不写 state/存档、不碰输入；地图差异全部由 `FieldGardenDef` 数据驱动。
 */
export class FieldGarden {
  private readonly ctx: FieldGardenContext;
  private readonly def: FieldGardenDef;
  private readonly scene: Phaser.Scene;
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly silks: SilkSprite[] = [];
  private readonly terrainBlocks: readonly FieldGardenTerrainBlock[];
  private readonly overhead: OverheadSprite[] = [];
  private overheadVisionRevision = -1;
  private overheadExploredRef: ReadonlySet<string> | null = null;
  private overheadExploredSize = -1;
  private overheadPasses = 0;
  private readonly standees: Standee[] = [];
  // 立物雾态收敛闸门：场景视野内容变化时递增 ctx.visionRevision（同大小换格也 +1）；explored 只增。
  private standeeVisionRevision = -1;
  private standeeExploredRef: ReadonlySet<string> | null = null;
  private standeeExploredSize = -1;
  private standeeActorCol = Number.NaN;
  private standeeActorRow = Number.NaN;
  private standeePasses = 0;
  private readonly treeCanopies: TreeCanopy[] = [];
  private treeOcclusionPasses = 0;

  private readonly kois: KoiSprite[] = [];
  private waterGraphics: Phaser.GameObjects.Graphics | null = null;
  private waterSurface: Phaser.GameObjects.Graphics | null = null;
  private readonly waterDecorBlocks: Phaser.GameObjects.Image[] = [];
  private petalGraphics: Phaser.GameObjects.Graphics | null = null;
  private critterGraphics: Phaser.GameObjects.Graphics | null = null;
  private silhouetteGraphics: Phaser.GameObjects.Graphics | null = null;
  /** 蝴蝶/蜜蜂确定性参数表（配置期一次生成，运行期只读遍历，不每帧重建）。 */
  private critters: readonly FieldGardenCritterDef[] = [];
  /** 飞虫姿态 scratch（与落瓣 pose 同法：每帧写它，不分配）。 */
  private readonly critterPose: FieldGardenCritterPose = { x: 0, y: 0, flap: 0, heading: 1 };
  private ripples: (StreakRipple | EllipseRipple)[] = [];
  private petals: CiningPetal[] = [];
  private ambientPetals: readonly FieldGardenAmbientPetal[] = [];
  /** 落花姿态复用对象（每帧写它，不分配）。 */
  private readonly petalPose: CiningPetalPose = { x: 0, y: 0, rotation: 0, width: 0, height: 0, alpha: 0 };
  private readonly lotus: LotusEntry[] = [];

  private time = 0;
  private timeKoi = 0;
  private fxAcc = 0;
  private silkFrame = 0;
  private silkAcc = 0;
  private exploredStamp = '';
  private destroyed = false;
  /** 静态底图是否至少贴上了一块（供调试/兜底判断，只读）。 */
  readonly hasTerrain: boolean;

  constructor(ctx: FieldGardenContext, def: FieldGardenDef) {
    this.ctx = ctx;
    this.def = def;
    this.scene = ctx.scene;
    this.terrainBlocks = def.terrain.blocks;
    this.buildTerrain();
    this.hasTerrain = this.objects.length > 0;
    this.buildOverhead();
    this.buildWater();
    this.buildWaterSurface();
    this.buildKoi();
    this.buildWaterDecor();
    this.buildLotus();
    this.buildPetals();
    this.buildCritters();
    this.buildStandees();
    this.buildSilk();
    this.buildSilhouettes();
    const onBuild = def.runtime.onBuild ?? {};
    if (onBuild.syncStandees) this.syncStandees(true);
    if (onBuild.syncTreeOcclusion) this.syncTreeOcclusion(0);
    if (onBuild.syncOverhead) this.syncOverhead(true);
    if (onBuild.syncKoi) this.syncKoi(0, true);
    if (onBuild.syncLotus) this.syncLotus();
    const skipDraw = onBuild.skipDrawWhenReduced === true && ctx.reduced;
    if (onBuild.drawWater && !skipDraw) this.drawWater();
    if (onBuild.drawPetals && !skipDraw) this.drawPetals();
    if (onBuild.drawCritters && !skipDraw) this.drawCritters();
  }

  // ------------------------------------------------------------------ 静态底图
  private buildTerrain(): void {
    const scene = this.scene;
    const def = this.def.terrain;
    const keyList = def.keys ?? [...new Set(this.terrainBlocks.map((block) => block.key))];
    const keys = keyList.filter((key) => scene.textures.exists(key));
    if (keys.length === 0) return;
    setPixelTextures(scene, keys);
    const T = this.def.runtime.tileSize;
    for (const block of this.terrainBlocks) {
      if (!scene.textures.exists(block.key)) continue;
      // 兼容 col/row/cols/rows（格坐标）与 x/y/w/h（世界 px）两种数据写法。
      const x = block.x ?? (block.col ?? 0) * T;
      const y = block.y ?? (block.row ?? 0) * T;
      const w = block.w ?? (block.cols ?? 0) * T;
      const h = block.h ?? (block.rows ?? 0) * T;
      // 地形默认显式锁 `__BASE`：Phaser 4 的 Texture.add() 会把首个非 `__BASE` 裁帧设为
      // firstFrame，省略 frame 的 Image 在二次进入（同一底图已注册 overhead 裁帧）时会取到小裁块。
      // 仍允许块级 / 地图级 frame 覆盖。
      const frame = block.frame ?? def.frame ?? '__BASE';
      const image = scene.add
        .image(x, y, block.key, frame)
        .setOrigin(0, 0)
        .setDisplaySize(w, h)
        .setDepth(LAYERS.background);
      this.objects.push(image);
    }
  }

  /**
   * 高处屋檐/墙体：按 overhead entries 的裁帧逐块重绘到角色纵深带，
   * 深度走 `def.overhead.depth(bottomY)`（与立物/角色同一张 characterDepth 表）。
   * 每块只跟随自己覆盖格的白雾三态（不穿雾漏光）。
   */
  private buildOverhead(): void {
    const def = this.def.overhead;
    if (!def || !def.entries.length) return;
    const scene = this.scene;
    const keyList = def.keys ?? [...new Set(def.entries.map((entry) => entry.key))];
    const keys = keyList
      .filter((key) => scene.textures.exists(key));
    if (!keys.length) return;
    setPixelTextures(scene, keys);
    for (const entry of def.entries) {
      if (!scene.textures.exists(entry.key)) continue;
      prepareOverheadFrame(scene, entry);
      // 初始全部隐藏：能用 make(add:false) 就在创建阶段直接不挂显示列表（坤宁宫约 2900 个
      // 1×1 裁块、慈宁宫约 1700 个），雾态揭示时再 addToDisplayList；避免先加入再逐个移出
      // （List.remove 是 O(n) 查找，逐个移出是 O(n²)）。测试假场景没有 make API 时退回 add.image。
      const maker = scene as Phaser.Scene & {
        make?: { image?: (config: Record<string, unknown>) => Phaser.GameObjects.Image };
      };
      if (typeof maker.make?.image === 'function') {
        const made = maker.make.image({
          x: entry.x,
          y: entry.y,
          key: entry.key,
          frame: entry.frame,
          add: false,
        });
        const image = made
          .setOrigin(0, 0)
          .setDisplaySize(entry.w, entry.h)
          .setDepth(def.depth(entry.bottomY))
          .setAlpha(def.initialAlpha ?? 0)
          .setVisible(false);
        this.overhead.push({ image, entry, reveal: null, inDisplayList: false });
        this.objects.push(image);
        continue;
      }
      const image = scene.add
        .image(entry.x, entry.y, entry.key, entry.frame)
        .setOrigin(0, 0)
        .setDisplaySize(entry.w, entry.h)
        .setDepth(def.depth(entry.bottomY))
        .setAlpha(def.initialAlpha ?? 0)
        .setVisible(false);
      let inDisplayList = true;
      const api = image as Phaser.GameObjects.Image & { removeFromDisplayList?: () => unknown };
      if (typeof api.removeFromDisplayList === 'function') {
        api.removeFromDisplayList();
        inDisplayList = false;
      }
      this.overhead.push({ image, entry, reveal: null, inDisplayList });
      this.objects.push(image);
    }
  }

  /**
   * overhead 白雾三态收敛：只读 `ctx.visible / ctx.explored`，按
   * `visionRevision` + explored 引用/大小做闸门（静止时零分配、不重画）。
   */
  private syncOverhead(force = false): void {
    if (!this.overhead.length) return;
    const visible = this.ctx.visible;
    const explored = this.ctx.explored;
    const revision = this.ctx.visionRevision ?? 0;
    if (
      !force
      && this.overheadVisionRevision === revision
      && this.overheadExploredRef === explored
      && this.overheadExploredSize === explored.size
    ) {
      return;
    }
    this.overheadVisionRevision = revision;
    this.overheadExploredRef = explored;
    this.overheadExploredSize = explored.size;
    this.overheadPasses += 1;
    const overheadReveal = this.def.overhead?.reveal ?? defaultOverheadReveal;
    for (const entry of this.overhead) {
      const reveal = overheadReveal(entry.entry.cells, visible, explored);
      if (entry.reveal === reveal) continue;
      entry.reveal = reveal;
      if (reveal.visible) {
        const image = entry.image;
        const api = image as Phaser.GameObjects.Image & { addToDisplayList?: () => unknown };
        if (!entry.inDisplayList && typeof api.addToDisplayList === 'function') {
          api.addToDisplayList();
          entry.inDisplayList = true;
        }
        image.setAlpha(reveal.alpha).setVisible(true);
      } else {
        const image = entry.image;
        image.setVisible(false);
        const api = image as Phaser.GameObjects.Image & { removeFromDisplayList?: () => unknown };
        if (entry.inDisplayList && typeof api.removeFromDisplayList === 'function') {
          api.removeFromDisplayList();
          entry.inDisplayList = false;
        }
      }
    }
  }

  /**
   * 锦鲤：在各自水带/池内游动，24 帧序列帧动画；
   * `reduced` 停在 t=0 的静态姿态（构造时据此摆位），不推进移动。
   */
  private buildKoi(): void {
    const def = this.def.koi;
    if (!def) return;
    const scene = this.scene;
    const keys = def.textures;
    const available = keys.map((key) => scene.textures.exists(key));
    if (!available.some(Boolean)) return;
    setPixelTextures(scene, keys.filter((_, i) => available[i]));
    prepareKoiFrames(scene, def);
    const { frames } = def.anim;
    def.specs.forEach((spec, index) => {
      const key = keys[spec.texture];
      if (!key || !available[spec.texture]) return;
      const aspect = def.aspects[spec.texture] ?? 1;
      const pose = def.pose(spec, 0);
      const frameOffset = (index * def.frameOffsetStep) % frames;
      const useOffset = def.initialFrame === 'offset';
      const image = useOffset
        ? scene.add.image(pose.x, pose.y, key, frameOffset)
        : scene.add.image(pose.x, pose.y, key);
      image.setOrigin(0.5, 0.5)
        .setDisplaySize(spec.size * aspect, spec.size)
        .setDepth(def.depth)
        .setRotation(pose.rotation);
      if (useOffset && typeof image.setFrame === 'function') image.setFrame(frameOffset);
      this.kois.push({
        image,
        spec,
        frameOffset,
        lastFrame: useOffset ? frameOffset : 0,
        appliedAlpha: -1,
        appliedVisible: true,
      });
      this.objects.push(image);
    });
  }

  private buildSilk(): void {
    const def = this.def.silk;
    if (!def || !def.anchors.length) return;
    const scene = this.scene;
    const available = def.keys.filter((key) => scene.textures.exists(key));
    if (!available.length) return;
    setPixelTextures(scene, available);
    const firstKey = def.keys[0];
    if (!firstKey || !available.includes(firstKey)) return;
    def.anchors.forEach((anchor, index) => {
      // 红绸挂在实体海棠上：压在立物树之上，并跟随树的雾态显隐。
      const tree = this.def.trees?.find((t) => t.id === anchor.id);
      const host = tree
        ? this.standees.find((s) => s.meta.x === tree.x && s.meta.y === tree.y) ?? null
        : null;
      const hostMeta = host ? host.meta : null;
      const prepared = host?.prepared
        ?? (tree && hostMeta ? prepareCanopyReveal(hostMeta.col, hostMeta.row, hostMeta.probes) : null);
      const depth = prepared && tree && this.def.standees
        ? this.def.standees.depth(tree.y) + 1
        : LAYERS.props + 6;
      const sprite = scene.add
        .image(anchor.x, anchor.y, firstKey)
        .setOrigin(0.5, 0.29)
        .setScale(2) // 36×34 源贴片 → 72×68 设计 px（整数 2×）
        .setDepth(depth);
      if (prepared) sprite.setAlpha(0).setVisible(false);
      const silk: SilkSprite = { sprite, anchorIndex: index, prepared, reveal: null };
      this.silks.push(silk);
      this.objects.push(sprite);
      // 挂在树上的红绸跟随该树的遮挡淡出（否则树半透明后红绸会「悬空」留成不透明）。
      const canopy = tree ? this.treeCanopies.find((c) => c.treeId === tree.id) : undefined;
      if (canopy) canopy.silk = silk;
    });
  }

  private buildWater(): void {
    const def = this.def.water;
    if (!def || !def.rects.length) return;
    const g = this.scene.add.graphics().setDepth(def.ripples.depth);
    this.waterGraphics = g;
    this.objects.push(g);
    const rng = mulberry(def.ripples.seed);
    const T = this.def.runtime.tileSize;
    if (def.ripples.style === 'streak') {
      for (const [c0, r0, c1, r1] of def.rects) {
        const x = c0 * T;
        const y = r0 * T;
        const w = (c1 - c0) * T;
        const h = (r1 - r0) * T;
        const tiles = (c1 - c0) * (r1 - r0);
        const count = Math.max(3, Math.min(18, Math.round(tiles / 3)));
        for (let i = 0; i < count; i += 1) {
          this.ripples.push({
            kind: 'streak',
            x: x + 12 + rng() * Math.max(1, w - 36),
            y: y + 10 + rng() * Math.max(1, h - 20),
            len: 12 + rng() * 18,
            speed: 5 + rng() * 9,
            phase: rng(),
            period: 2400 + rng() * 2000,
            wob: 0.8 + rng() * 1.4,
            sparkle: rng() < 0.28,
          });
        }
      }
      return;
    }
    const perRect = def.ripples.perRect ?? 14;
    for (const [c0, r0, c1, r1] of def.rects) {
      const x0 = c0 * T;
      const y0 = r0 * T;
      const w = (c1 - c0) * T;
      const h = (r1 - r0) * T;
      for (let i = 0; i < perRect; i += 1) {
        this.ripples.push({
          kind: 'ellipse',
          x: x0 + rng() * w,
          y: y0 + rng() * h,
          rx: 14 + rng() * 22,
          ry: 4 + rng() * 6,
          phase: rng() * Math.PI * 2,
          speed: 0.7 + rng() * 0.8,
        });
      }
    }
  }

  /**
   * 半透明水面罩层：按 rects 整矩形铺同一水色/透明度，盖在锦鲤之上、荷叶装饰层与桥面之下。
   * 静态层：减弱动效下同样存在；白雾仍盖在整个水域之上。
   */
  private buildWaterSurface(): void {
    const def = this.def.water;
    if (!def || !def.rects.length || !def.surface) return;
    const g = this.scene.add.graphics().setDepth(def.surface.depth);
    g.fillStyle(def.surface.color, def.surface.alpha);
    const T = this.def.runtime.tileSize;
    for (const [c0, r0, c1, r1] of def.rects) {
      g.fillRect(c0 * T, r0 * T, (c1 - c0) * T, (r1 - r0) * T);
    }
    this.waterSurface = g;
    this.objects.push(g);
  }

  /** 水面装饰独立层：与底图同网格的透明分块，盖住锦鲤与半透明水面、低于桥面/白雾/角色。 */
  private buildWaterDecor(): void {
    const def = this.def.water?.decor;
    if (!def || !def.blocks.length) return;
    const scene = this.scene;
    const keys = def.blocks.map((block) => block.key).filter((key) => scene.textures.exists(key));
    if (!keys.length) return;
    setPixelTextures(scene, keys);
    const T = this.def.runtime.tileSize;
    for (const block of def.blocks) {
      if (!scene.textures.exists(block.key)) continue;
      const img = scene.add
        .image(block.col * T, block.row * T, block.key)
        .setOrigin(0, 0)
        .setDisplaySize(block.cols * T, block.rows * T)
        .setDepth(def.depth);
      this.waterDecorBlocks.push(img);
      this.objects.push(img);
    }
  }

  /** 莲簇（坤宁宫莲池，可选）：贴图不存在时宁缺毋滥，不画兜底 Graphics。 */
  private buildLotus(): void {
    const def = this.def.lotus;
    if (!def) return;
    if (!this.scene.textures.exists(def.texture)) return;
    setPixelTextures(this.scene, [def.texture]);
    for (const item of def.items) {
      const image = this.scene.add
        .image(item.x, item.y, def.texture, '__BASE')
        .setOrigin(0.5, 0.5)
        .setDisplaySize(item.size, item.size)
        .setDepth(def.depth)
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

  private drawWater(): void {
    const g = this.waterGraphics;
    if (!g) return;
    const def = this.def.water;
    if (!def) return;
    g.clear();
    const T = this.def.runtime.tileSize;
    // 视口裁剪（性能优化 2027-01-01）：全图水纹/落瓣 Graphics 原先每帧把整张地图所有指令
    // 交给 GraphicsWebGLRenderer 重新三角化（坤宁宫 2836 条、慈宁宫落瓣 2886 条）。只画
    // 相机视野 + 160px 缓冲内的元素；相机移动 ≤4px/帧，缓冲足够覆盖到下一次 30Hz 重绘。
    const cull = this.viewCullRect();
    if (def.ripples.style === 'streak') {
      const reduced = this.ctx.reduced;
      for (const r of this.ripples) {
        if (r.kind !== 'streak') continue;
        if (!this.rectInView(cull, r.x - 30, r.y - Math.abs(r.wob) - 22, r.len + 70, 44 + Math.abs(r.wob) * 2)) continue;
        if (reduced) {
          // 减弱动效：固定位置的一抹水光（信息：这里是有波光的活水，不是石面）
          g.lineStyle(2, 0xcfe8dc, 0.2);
          g.beginPath();
          g.moveTo(r.x, r.y);
          g.lineTo(r.x + r.len, r.y + r.wob);
          g.strokePath();
          continue;
        }
        const cycle = ((this.time + r.phase * r.period) % r.period) / r.period;
        const alpha = Math.sin(Math.PI * cycle);
        if (alpha <= 0.02) continue;
        const slide = (cycle - 0.5) * 18;
        const px = r.x + slide;
        const py = r.y + Math.sin(cycle * Math.PI * 2 + r.phase * 6) * r.wob;
        g.lineStyle(2, 0xd7eee2, 0.1 + alpha * 0.3);
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + r.len * (0.6 + cycle * 0.4), py + r.wob * 0.6);
        g.strokePath();
        if (r.sparkle) {
          g.fillStyle(0xf4fbf4, alpha * 0.55);
          g.fillRect(Math.round(px + r.len * 0.4), Math.round(py - 2), 4, 2);
        }
      }
      return;
    }
    for (const [c0, r0, c1, r1] of def.rects) {
      const x0 = c0 * T;
      const y0 = r0 * T;
      const w = (c1 - c0) * T;
      const h = (r1 - r0) * T;
      if (!this.rectInView(cull, x0, y0, w, h)) continue;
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
      g.lineStyle(2, 0x8ad4c2, 0.18);
      for (const rp of this.ripples) {
        if (rp.kind !== 'ellipse') continue;
        if (rp.x < x0 || rp.x > x0 + w || rp.y < y0 || rp.y > y0 + h) continue;
        if (!this.rectInView(cull, rp.x - rp.rx * 1.35 - 8, rp.y - rp.ry - 6, rp.rx * 2.7 + 16, rp.ry * 2 + 12)) continue;
        const s = Math.sin(this.time * 0.002 * rp.speed + rp.phase);
        // 小水面涟漪用 16 边形已足够圆滑：Phaser 默认 32 点/椭圆 → 指令数翻倍（性能优化 2027-01-01）。
        g.strokeEllipse(rp.x + s * 6, rp.y, rp.rx * (1 + s * 0.25), rp.ry, 16);
      }
    }
  }

  private buildPetals(): void {
    const def = this.def.petals;
    if (!def) return;
    if (def.skipWhenReduced) {
      if (this.ctx.reduced) return; // 减弱动效：地面烘焙的落瓣已经足够作线索
    }
    if (def.style === 'drifting') {
      if (!def.sources.length) return;
      const g = this.scene.add.graphics().setDepth(def.depth);
      this.petalGraphics = g;
      this.objects.push(g);
      this.petals = ciningPetalPlan(def.sources, def.seed);
      return;
    }
    const g = this.scene.add.graphics().setDepth(def.depth);
    this.petalGraphics = g;
    this.objects.push(g);
    this.ambientPetals = def.items;
  }

  /**
   * 落花：`drifting` 为旋转椭圆花瓣（翻面收窄、首尾淡入淡出，运动学在 ciningPetalPose）；
   * `ambient` 为池面/海棠树下漂移的小椭圆，按所在格雾态显隐。
   */
  private drawPetals(): void {
    const g = this.petalGraphics;
    if (!g) return;
    const def = this.def.petals;
    if (!def) return;
    g.clear();
    const cull = this.viewCullRect();
    if (def.style === 'drifting') {
      for (const petal of this.petals) {
        const pose = ciningPetalPose(petal, this.time, this.petalPose);
        if (pose.alpha <= 0.01) continue;
        if (!this.rectInView(cull, pose.x - 24, pose.y - 24, 48, 48)) continue;
        g.save();
        g.translateCanvas(pose.x, pose.y);
        g.rotateCanvas(pose.rotation);
        g.fillStyle(petal.color, pose.alpha);
        // 小花瓣（约 10px）用 12 点近似椭圆，肉眼无区别，指令/三角化减半（性能优化 2027-01-01）。
        g.fillEllipse(0, 0, pose.width, pose.height, 12);
        g.restore();
      }
      return;
    }
    const t = this.time * 0.001;
    const T = this.def.runtime.tileSize;
    for (const p of this.ambientPetals) {
      const u = ((t * p.speed + p.phase * 40) % p.span) - p.span * 0.5;
      const x = p.x + Math.sin(t * 0.6 + p.phase) * p.driftX;
      const y = p.y + u;
      if (!this.rectInView(cull, x - p.size * 1.5 - 4, y - p.size * 1.5 - 4, p.size * 3 + 8, p.size * 3 + 8)) continue;
      const col = Math.floor(x / T);
      const row = Math.floor(y / T);
      const key = tileKey(col, row);
      if (!this.ctx.explored.has(key) && !this.ctx.visible.has(key)) continue;
      const alpha = this.ctx.visible.has(key) ? 0.85 : 0.45;
      g.fillStyle(p.color, alpha);
      g.fillEllipse(x, y, p.size * 2, p.size * 1.4, 10);
    }
  }

  /**
   * 蝴蝶/蜜蜂环境层：构建期只创建一次 Graphics（与落瓣同节拍重绘，不每帧 clear/重建）；
   * `skipWhenReduced` 时 reduced 直接不建层（与慈宁 drifting 落瓣同口径：静态底图已足够）。
   */
  private buildCritters(): void {
    const def = this.def.critters;
    if (!def || !def.items.length) return;
    if (def.skipWhenReduced && this.ctx.reduced) return;
    const g = this.scene.add.graphics().setDepth(def.depth);
    this.critterGraphics = g;
    this.critters = def.items;
    this.objects.push(g);
  }

  /**
   * 画花坛上空的蝴蝶/蜜蜂（纯 Graphics，每只每帧最多 5 个椭圆，不新增贴图/资源 key）。
   *
   * - 只画视口（`viewCullRect` + 边距）内的；
   * - `fogReveal: true`（坤宁宫）：按所在格雾态收敛——unknown 不画、explored 0.45、visible 0.9
   *   （与 `drawPetals` 的 ambient 分支同口径）；
   * - `fogReveal: false`（慈宁宫）：不逐只判雾，整层白雾遮罩负责（与 drifting 落瓣同口径）；
   * - 运动学是 `gardenCritterPose(critter, this.time)` 纯函数：暂停不推进、reduced 不重绘。
   */
  private drawCritters(): void {
    const g = this.critterGraphics;
    if (!g) return;
    const def = this.def.critters;
    if (!def) return;
    g.clear();
    const cull = this.viewCullRect();
    const T = this.def.runtime.tileSize;
    const fogReveal = def.fogReveal === true;
    for (const critter of this.critters) {
      const pose = gardenCritterPose(critter, this.time, this.critterPose);
      const margin = critter.size * 2.2;
      if (!this.rectInView(cull, pose.x - margin, pose.y - margin, margin * 2, margin * 2)) continue;
      let alpha = 1;
      if (fogReveal) {
        const key = tileKey(Math.floor(pose.x / T), Math.floor(pose.y / T));
        if (!this.ctx.explored.has(key) && !this.ctx.visible.has(key)) continue;
        alpha = this.ctx.visible.has(key) ? GARDEN_CRITTER_FOG_ALPHA.visible : GARDEN_CRITTER_FOG_ALPHA.explored;
      }
      drawGardenCritter(g, critter, pose, alpha);
    }
  }

  /** 相机世界视野 + 160px 缓冲；无相机（单测假场景）返回 null = 不裁剪，行为与旧版一致。 */
  private viewCullRect(): { x0: number; y0: number; x1: number; y1: number } | null {
    const cam = (this.scene as unknown as {
      cameras?: { main?: { worldView?: { x: number; y: number; width: number; height: number } } };
    }).cameras?.main;
    const wv = cam?.worldView;
    if (!wv || !Number.isFinite(wv.x) || !Number.isFinite(wv.y) || !(wv.width > 0) || !(wv.height > 0)) return null;
    const margin = 160;
    return {
      x0: wv.x - margin,
      y0: wv.y - margin,
      x1: wv.x + wv.width + margin,
      y1: wv.y + wv.height + margin,
    };
  }

  private rectInView(
    cull: { x0: number; y0: number; x1: number; y1: number } | null,
    x: number,
    y: number,
    w: number,
    h: number,
  ): boolean {
    if (!cull) return true;
    return x + w >= cull.x0 && x <= cull.x1 && y + h >= cull.y0 && y <= cull.y1;
  }

  // ------------------------------------------------------------------ 立物（与角色同表纵深 + 白雾三态）
  private buildStandees(): void {
    const def = this.def.standees;
    if (!def || !def.items.length) return;
    const scene = this.scene;
    const keys = [...new Set(def.items.map((s) => s.key))]
      .filter((key) => scene.textures.exists(key));
    if (keys.length) setPixelTextures(scene, keys);
    if (def.lantern?.ensureTexture) def.lantern.ensureTexture(scene);
    // 立物描边（可选、默认关闭）：纹理准备阶段从现有源纹理派生带 1 源 px 深色描边的同尺寸纹理；
    // 未开启 / 派生失败一律回落源 key（不新增资源 key、不改源资源，NEAREST 过滤不变）。
    // 派生纹理只有整张 `__BASE` 帧，所以只对「整张当立物」的 def 生效（自定义裁帧名时跳过）。
    const outline = this.def.standeeOutline;
    const outlineKeys = new Map<string, string>();
    if (outline && (def.frame === undefined || def.frame === '__BASE')) {
      // `skipNames`：有机体立物（树冠/花/草/芦苇/绿篱）不派生描边纹理，直接用源 key（2026-12-31 用户反馈「灌木出戏」）。
      const skipped = new Set(outline.skipNames ?? []);
      const outlineCandidates = skipped.size
        ? keys.filter((key) => !def.items.some((item) => item.key === key && skipped.has(item.name)))
        : keys;
      for (const key of outlineCandidates) {
        const derived = ensureStandeeOutlineTexture(scene, key, outline);
        if (derived) outlineKeys.set(key, derived);
      }
      if (outlineKeys.size) setPixelTextures(scene, [...outlineKeys.values()]);
    }
    for (const meta of def.items) {
      if (!scene.textures.exists(meta.key)) continue;
      const derivedKey = outlineKeys.get(meta.key);
      const textureKey = derivedKey ?? meta.key;
      const frame = derivedKey ? '__BASE' : def.frame;
      const image = frame !== undefined
        ? scene.add.image(meta.x, meta.y, textureKey, frame)
        : scene.add.image(meta.x, meta.y, textureKey);
      image
        .setOrigin(0.5, 1)
        .setDisplaySize(meta.w, meta.h)
        .setDepth(def.depth(meta.y))
        .setAlpha(0)
        .setVisible(false);
      if (meta.flip) {
        const flippable = image as Phaser.GameObjects.Image & { setFlipX?: (value: boolean) => unknown };
        if (typeof flippable.setFlipX === 'function') flippable.setFlipX(true);
      }
      // 宫灯光晕放在灯室高度（径向渐变柔光贴图，随灯体同雾态显隐）。
      let glow: Phaser.GameObjects.Image | null = null;
      if (def.lantern && meta.name === def.lantern.standeeName) {
        const glowY = def.lantern.glowY(meta);
        const glowImage = scene.add
          .image(meta.x, glowY, def.lantern.texture)
          .setDisplaySize(meta.w * def.lantern.widthScale, meta.w * def.lantern.heightScale)
          .setDepth(def.depth(meta.y) + def.lantern.depthOffset)
          .setVisible(false);
        // 最小假场景（单测）可能没有 setBlendMode：真 Phaser 一定调用，测试夹具缺 API 时跳过。
        const blendable = glowImage as Phaser.GameObjects.Image & {
          setBlendMode?: (mode: number) => unknown;
        };
        if (typeof blendable.setBlendMode === 'function') blendable.setBlendMode(def.lantern.blendMode);
        glow = glowImage;
        this.objects.push(glow);
      }
      // 预计算一次：覆盖格 tileKey/权重、根脚邻域格与总权重，运行期不再分配。
      const prepared = prepareCanopyReveal(meta.col, meta.row, meta.probes);
      const tree = this.def.trees?.find((t) => t.x === meta.x && t.y === meta.y);
      const isTree = tree !== undefined || (this.def.canopyNames?.includes(meta.name) ?? false);
      const standee: Standee = { image, meta, prepared, glow, isTree, reveal: null };
      this.standees.push(standee);
      this.objects.push(image);
      if (tree) {
        this.treeCanopies.push({
          standee,
          treeId: tree.id,
          baseY: tree.y,
          silk: null,
          occlusion: 0,
          target: false,
          appliedAlpha: -1,
          appliedSilkAlpha: -1,
        });
      } else if (isTree) {
        this.treeCanopies.push({
          standee,
          treeId: meta.name,
          baseY: meta.y,
          silk: null,
          occlusion: 0,
          target: false,
          appliedAlpha: -1,
          appliedSilkAlpha: -1,
        });
      }
    }
  }

  /**
   * 白雾三态 → 立物显隐/透明度：只读 `ctx.visible / ctx.explored / ctx.player`，不改任何状态。
   * 闸门：静止（视野 revision 未变、explored 未增、玩家未跨格）直接返回，不分配、不重画；
   * 玩家跨格单独比较 actorCol/actorRow：即使 visible 恰好相同也要刷新贴树/树冠下 alpha=1。
   * 变化时用预计算数据求值，仅当返回的冻结结果与上次不同才 setAlpha/setVisible。
   */
  private syncStandees(force = false): void {
    if (!this.standees.length) return;
    const visible = this.ctx.visible;
    const explored = this.ctx.explored;
    const revision = this.ctx.visionRevision ?? 0;
    const pos = this.ctx.player?.position;
    const T = this.def.runtime.tileSize;
    const actorCol = pos ? Math.floor(pos.x / T) : -1;
    const actorRow = pos ? Math.floor(pos.y / T) : -1;
    if (!force
      && this.standeeVisionRevision === revision
      && this.standeeExploredRef === explored && this.standeeExploredSize === explored.size
      && this.standeeActorCol === actorCol && this.standeeActorRow === actorRow) {
      return;
    }
    this.standeeVisionRevision = revision;
    this.standeeExploredRef = explored;
    this.standeeExploredSize = explored.size;
    this.standeeActorCol = actorCol;
    this.standeeActorRow = actorRow;
    this.standeePasses += 1;
    const actor: CiningCanopyActor | undefined = pos ? { col: actorCol, row: actorRow, key: tileKey(actorCol, actorRow) } : undefined;
    const revealFn: FieldGardenStandeeRevealFn = this.def.standees?.reveal ?? defaultStandeeReveal;
    for (const standee of this.standees) {
      const reveal = revealFn(standee.prepared, standee.meta.probes, visible, explored, actor);
      if (standee.reveal === reveal) continue;
      standee.reveal = reveal;
      standee.image.setVisible(reveal.visible);
      if (!standee.isTree || this.def.standees?.deferTreeAlphaToOcclusion !== true) {
        standee.image.setAlpha(reveal.alpha);
      }
      if (standee.glow) standee.glow.setVisible(reveal.visible).setAlpha(reveal.alpha);
    }
    for (const silk of this.silks) {
      if (!silk.prepared) continue;
      const reveal = ciningRevealForPreparedCanopy(silk.prepared, visible, explored, actor);
      if (silk.reveal === reveal) continue;
      silk.reveal = reveal;
      silk.sprite.setAlpha(reveal.alpha).setVisible(reveal.visible);
    }
  }

  /**
   * 树冠遮挡 → 树（与挂在树上的红绸）平滑变半透明。
   *
   * - 判定是纯函数 `ciningTreeOccludesActor`：树在角色前面（同一张 characterDepth 表）+ 树冠探针格
   *   盖住角色可见身体 bbox ≥ 25%；每帧只做简单矩形求交，不读像素、不新分配集合。
   * - 不经过 `syncStandees` 的静止跳过闸门：玩家在同一格内连续走位时遮挡也要逐帧跟着变；
   *   雾三态仍只由 `syncStandees` 的 reveal 决定，这里只在 reveal alpha 上乘遮挡系数。
   * - 只在 alpha 真的变化时 setAlpha：静止且不遮挡时每帧只做一次矩形判断，零写入。
   */
  private syncTreeOcclusion(dtMs: number): void {
    if (!this.treeCanopies.length) return;
    const player = this.ctx.player;
    const pos = player?.position;
    let body: CiningOcclusionRect | null = null;
    if (pos) {
      // 角色可见身体 bbox 用当前贴图显示尺寸（站立/下蹲/出招帧不同）；没有 display 的假场景走默认。
      const display = player?.display as
        | (Phaser.GameObjects.Image & { displayWidth?: number; displayHeight?: number })
        | null
        | undefined;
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
        treeBaseY: canopy.baseY,
        actorFeetY: pos.y,
        actorBody: body,
        probes: standee.meta.probes,
        tileSize: this.def.runtime.tileSize,
        mapHeight: this.def.runtime.mapHeight,
      });
      canopy.target = target;
      const immediate = this.def.treeOcclusionImmediateInReduced === true && this.ctx.reduced;
      canopy.occlusion = immediate
        ? (target ? 1 : 0)
        : ciningOcclusionFade(canopy.occlusion, target, dtMs);
      const alpha = visible && reveal ? ciningTreeAlphaWithOcclusion(reveal.alpha, canopy.occlusion) : 0;
      if (alpha !== canopy.appliedAlpha) {
        canopy.appliedAlpha = alpha;
        standee.image.setAlpha(alpha);
      }
      const silk = canopy.silk;
      if (silk) {
        const silkReveal = silk.reveal;
        const silkAlpha = silkReveal?.visible === true
          ? ciningTreeAlphaWithOcclusion(silkReveal.alpha, canopy.occlusion)
          : 0;
        if (silkAlpha !== canopy.appliedSilkAlpha) {
          canopy.appliedSilkAlpha = silkAlpha;
          silk.sprite.setAlpha(silkAlpha);
        }
      }
    }
  }

  // ------------------------------------------------------------------ 每帧锦鲤同步（坤宁宫：自有时间 + 逐鱼雾态）
  private syncKoi(dtMs: number, force = false): void {
    if (!this.kois.length) return;
    const def = this.def.koi;
    if (!def || def.timeMode !== 'own') return;
    const advance = !this.ctx.reduced && !this.ctx.isWorldPaused?.();
    if (advance) this.timeKoi += dtMs;
    const T = this.def.runtime.tileSize;
    for (const koi of this.kois) {
      const pose = def.pose(koi.spec, this.ctx.reduced ? 0 : this.timeKoi);
      if (advance || force || this.ctx.reduced) {
        koi.image.setPosition(pose.x, pose.y).setRotation(pose.rotation);
      }
      const frame = this.ctx.reduced
        ? koi.frameOffset
        : (Math.floor(this.timeKoi / def.anim.frameMs) + koi.frameOffset) % def.anim.frames;
      if (frame !== koi.lastFrame || force) {
        koi.lastFrame = frame;
        if (typeof koi.image.setFrame === 'function') koi.image.setFrame(frame);
      }
      if (def.fogReveal) {
        const col = Math.floor(pose.x / T);
        const row = Math.floor(pose.y / T);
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
  }

  // ------------------------------------------------------------------ 未探索剪影
  private buildSilhouettes(): void {
    if (!this.def.silhouettes) return;
    const g = this.scene.add.graphics().setDepth(LAYERS.fog + 1);
    this.silhouetteGraphics = g;
    this.objects.push(g);
    this.refreshSilhouettes(true);
  }

  private refreshSilhouettes(force = false): void {
    const g = this.silhouetteGraphics;
    if (!g) return;
    const def = this.def.silhouettes;
    if (!def) return;
    const explored = this.ctx.explored;
    const stamp = `${explored.size}`;
    if (!force && stamp === this.exploredStamp) return;
    this.exploredStamp = stamp;
    g.clear();
    const T = this.def.runtime.tileSize;
    const cols = this.def.runtime.cols;
    const rows = this.def.runtime.rows;
    for (const zone of def.zones) {
      const [x0, y0, x1, y1] = zone.rect;
      const c0 = Math.max(0, Math.floor(x0 / T));
      const r0 = Math.max(0, Math.floor(y0 / T));
      const c1 = Math.min(cols - 1, Math.ceil(x1 / T) - 1);
      const r1 = Math.min(rows - 1, Math.ceil(y1 / T) - 1);
      let seen = false;
      for (let r = r0; r <= r1 && !seen; r += 1) {
        for (let c = c0; c <= c1; c += 1) {
          if (explored.has(`${c},${r}`)) {
            seen = true;
            break;
          }
        }
      }
      if (seen) continue;
      // 未探索：双线建筑轮廓（外粗内细，鎏金低透明），让玩家在白雾里仍看得出「那边有院落/宫墙」
      const inset = 18;
      const w = x1 - x0 - inset * 2;
      const h = y1 - y0 - inset * 2;
      if (w <= 0 || h <= 0) continue;
      g.lineStyle(3, 0x6a5a3c, 0.3);
      g.strokeRect(x0 + inset, y0 + inset, w, h);
      g.lineStyle(1, 0xe0c27a, 0.2);
      g.strokeRect(x0 + inset + 8, y0 + inset + 8, w - 16, h - 16);
      // 四角短角标（开放线，不是封闭面板）
      g.lineStyle(3, 0xe0c27a, 0.26);
      const arm = 22;
      for (const [cx, cy, sx, sy] of [
        [x0 + inset, y0 + inset, 1, 1],
        [x1 - inset, y0 + inset, -1, 1],
        [x0 + inset, y1 - inset, 1, -1],
        [x1 - inset, y1 - inset, -1, -1],
      ] as const) {
        g.beginPath();
        g.moveTo(cx + sx * arm, cy);
        g.lineTo(cx, cy);
        g.lineTo(cx, cy + sy * arm);
        g.strokePath();
      }
    }
  }

  // ------------------------------------------------------------------ 帧循环
  update(dtMs: number): void {
    if (this.destroyed) return;
    const dtDef = this.def.runtime.dt;
    const dt = Number.isFinite(dtMs) && dtMs > 0
      ? (dtDef.maxMs !== undefined ? Math.min(dtMs, dtDef.maxMs) : dtMs)
      : dtDef.fallbackMs;
    // 立物/屋檐/树冠/锦鲤/莲簇的只读雾态收敛在暂停闸门之前（静止时各自有闸门）。
    for (const step of this.def.runtime.prePauseSync) {
      switch (step) {
        case 'standees':
          this.syncStandees();
          break;
        case 'overhead':
          this.syncOverhead();
          break;
        case 'tree-occlusion':
          this.syncTreeOcclusion(dt);
          break;
        case 'koi':
          this.syncKoi(dt);
          break;
        case 'lotus':
          this.syncLotus();
          break;
      }
    }
    if (this.ctx.isWorldPaused?.()) return;
    this.time += dt;

    if (!this.ctx.reduced) {
      if (this.def.koi?.animateWithGardenTime) {
        // 锦鲤沿水带缓慢游动（纯函数姿态，位置/朝向/摆尾都随 this.time 走）
        for (const koi of this.kois) {
          const pose = this.def.koi.pose(koi.spec, this.time);
          koi.image.setPosition(pose.x, pose.y);
          koi.image.setRotation(pose.rotation);
          // 游动帧动画：按 frameMs 循环，各条错开相位；帧号不变就不重复 setFrame。
          const frame = Math.floor(this.time / this.def.koi.anim.frameMs + koi.frameOffset) % this.def.koi.anim.frames;
          if (frame !== koi.lastFrame) {
            koi.lastFrame = frame;
            koi.image.setFrame(frame);
          }
        }
      }
      // 红绸帧循环
      const silk = this.def.silk;
      if (silk && this.silks.length && silk.keys.length > 1 && this.scene.textures.exists(silk.keys[1]!)) {
        this.silkAcc += dt;
        if (this.silkAcc >= silk.frameMs) {
          this.silkAcc %= silk.frameMs;
          this.silkFrame = (this.silkFrame + 1) % silk.frames;
          const key: string | undefined = silk.keys[this.silkFrame];
          if (key) {
            for (const silkSprite of this.silks) {
              if (this.scene.textures.exists(key)) silkSprite.sprite.setTexture(key);
            }
          }
        }
      }
      // 水纹/落瓣按 fxIntervalMs 节流重绘（避免每帧 clear + 重建 Graphics）。
      if (this.def.runtime.animateFx !== false) {
        this.fxAcc += dt;
        const interval = this.def.runtime.fxIntervalMs;
        if (this.fxAcc >= interval) {
          if (this.def.runtime.fxAccumulate === 'remainder') this.fxAcc %= interval;
          else this.fxAcc = 0;
          this.drawWater();
          this.drawPetals();
          this.drawCritters();
        }
      }
    }
    if (this.def.silhouettes) this.refreshSilhouettes();
  }

  /** 只读调试快照（预览/测试用；不改变任何状态）。 */
  debug(): Record<string, unknown> {
    const dbg: Record<string, unknown> = {
      terrainBlocks: this.terrainBlocks.length,
      terrain: this.objects.filter((object) => (object as unknown as { type?: string }).type === 'Image').length,
      hasTerrain: this.hasTerrain,
      /** 合并段元数据数量；运行期按格/块裁帧。 */
      overheadRuns: this.def.overhead?.runCount ?? this.overhead.length,
      overheadCells: this.overhead.length,
      overheadVisible: this.overhead.filter((entry) => entry.reveal?.state === 'visible').length,
      overheadExplored: this.overhead.filter((entry) => entry.reveal?.state === 'explored').length,
      overheadUnknown: this.overhead.filter((entry) => entry.reveal?.state === 'unknown').length,
      overheadPasses: this.overheadPasses,
      overhead: this.overhead.length,
      /** 当前仍在场景显示列表里的 overhead 裁块数（隐藏块已移出，降低排序/遍历成本）。 */
      overheadInDisplayList: this.overhead.filter((entry) => entry.inDisplayList).length,
      standees: this.standees.length,
      standeesVisible: this.standees.filter((s) => s.reveal?.state === 'visible').length,
      standeesExplored: this.standees.filter((s) => s.reveal?.state === 'explored').length,
      standeesUnknown: this.standees.filter((s) => s.reveal?.state === 'unknown').length,
      standeePasses: this.standeePasses,
      silkCount: this.silks.length,
      /** 树冠遮挡读数：alpha=当前贴图透明度；occlusion=0..1 平滑系数；occluded=目标判定。 */
      trees: this.treeCanopies.map((c) => ({
        id: c.treeId,
        alpha: Math.round(c.standee.image.alpha * 1000) / 1000,
        baseAlpha: Math.round((c.standee.reveal?.alpha ?? 0) * 1000) / 1000,
        state: c.standee.reveal?.state ?? 'unknown',
        visible: c.standee.reveal?.visible === true,
        occluded: c.target,
        occlusion: Math.round(c.occlusion * 1000) / 1000,
        silkAlpha: c.silk ? Math.round(c.silk.sprite.alpha * 1000) / 1000 : null,
      })),
      treeCanopies: this.treeCanopies.length,
      treeOcclusionPasses: this.treeOcclusionPasses,
      treeOccludedNow: this.treeCanopies.filter((c) => c.target).length,
      treeOcclusionK: this.treeCanopies.map((c) => Number(c.occlusion.toFixed(3))),
      koi: this.kois.length,
      kois: this.kois.length,
      koiDepth: this.def.koi?.depth ?? null,
      waterSurfaceRects: this.waterSurface ? (this.def.water?.rects.length ?? 0) : 0,
      waterDecorBlocks: this.waterDecorBlocks.length,
      ripples: this.ripples.length,
      petals: this.petals.length + this.ambientPetals.length,
      /** 蝴蝶/蜜蜂数量（reduced 且 skipWhenReduced 时不建层 → 0）。 */
      critters: this.critters.length,
      waterRects: (this.def.water?.rects ?? []).map((r) => [...r]),
      time: Math.round(this.time),
      reduced: this.ctx.reduced,
    };
    if (this.def.lotus) {
      dbg.lotus = this.lotus.length;
      dbg.lotusClusters = this.lotus.length;
      dbg.lotusDepth = this.def.lotus.depth;
    }
    if (this.def.silhouettes) dbg.silhouetteZones = this.def.silhouettes.zones.length;
    return dbg;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const object of this.objects) {
      if (object && typeof object.destroy === 'function') {
        try {
          object.destroy();
        } catch {
          // 场景 shutdown 阶段忽略已销毁对象
        }
      }
    }
    this.objects.length = 0;
    this.silks.length = 0;
    this.ripples = [];
    this.petals = [];
    this.ambientPetals = [];
    this.standees.length = 0;
    this.overhead.length = 0;
    this.overheadVisionRevision = -1;
    this.overheadExploredRef = null;
    this.overheadExploredSize = -1;
    this.standeeVisionRevision = -1;
    this.standeeExploredRef = null;
    this.standeeExploredSize = -1;
    this.standeeActorCol = Number.NaN;
    this.standeeActorRow = Number.NaN;
    this.treeCanopies.length = 0;
    this.treeOcclusionPasses = 0;
    this.kois.length = 0;
    this.lotus.length = 0;
    this.waterDecorBlocks.length = 0;
    this.waterGraphics = null;
    this.waterSurface = null;
    this.petalGraphics = null;
    this.critterGraphics = null;
    this.critters = [];
    this.silhouetteGraphics = null;
  }
}
