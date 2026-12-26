import Phaser from 'phaser';
import type { CiningContext, CiningGardenApi } from '../scenes/cining-context';
import { LAYERS } from '../render/layers';
import { CINING_ASSET_KEYS } from '../assets/keys';
import { setPixelTextures } from '../ui/pixel';
import { tileKey } from '../map/core/vision';
import {
  ciningPropDepth,
  ciningRevealForPreparedCanopy,
  prepareCanopyReveal,
  type CiningCanopyActor,
  type CiningReveal,
  type PreparedCiningCanopy,
} from './cining-garden-reveal';
import {
  ciningActorBodyRect,
  ciningOcclusionFade,
  ciningTreeAlphaWithOcclusion,
  ciningTreeOccludesActor,
  CINING_ACTOR_BODY_DEFAULT,
  type CiningActorBodyMetrics,
  type CiningOcclusionRect,
} from './cining-tree-occlusion';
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
  type CiningMapStandee,
} from './cining-map.gen';
import {
  ciningOverheadCells,
  ciningOverheadDepth,
  ciningOverheadReveal,
  type CiningOverheadCell,
} from './cining-overhead';
import {
  CINING_KOI_ANIM,
  CINING_KOI_ASPECTS,
  CINING_KOI_PLAN,
  ciningKoiPose,
  type CiningKoiSpec,
} from './cining-koi';
import { CINING_WATER_LAYERS, CINING_WATER_SURFACE } from './cining-water';
import { ciningPetalPlan, ciningPetalPose, type CiningPetal, type CiningPetalPose } from './cining-petals';

/** 为 4 张锦鲤 sprite strip（24 帧横排、单帧 128×176）登记帧切片；同一张贴图只登记一次，重进/重载安全。 */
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

/** 从底图纹理登记一个墙格（48×48 源像素）的裁切帧（同一 texture 只登记一次；缺 API 的假场景安全跳过）。 */
function prepareOverheadFrame(scene: Phaser.Scene, cell: CiningOverheadCell): string {
  const name = cell.frame;
  const texture = scene.textures.get(cell.key);
  if (
    texture
    && typeof (texture as { has?: unknown }).has === 'function'
    && typeof (texture as { add?: unknown }).add === 'function'
    && !texture.has(name)
  ) {
    texture.add(name, 0, cell.sx, cell.sy, cell.sw, cell.sh);
  }
  return name;
}

/**
 * 水纹/落瓣是慢速环境动效：30Hz 重绘在视觉上无差别，却能把
 * 3 池 45 条水纹 + 26 片落瓣的 Graphics 指令重建次数砍掉一半。
 */
export const CINING_GARDEN_FX_INTERVAL_MS = 1000 / 30;

/**
 * 慈宁宫 C6 · 宫苑地景（静态底图 + 独立装饰动效）。
 *
 * 边界（与 C4 `cining-puzzles` 对齐）
 * ----------------------------------
 * - 我画：正交地面（48×72、96 设计 px/格、源图 48px/格 2× 显示）、朱墙金琉璃檐、池底/池岸/水面基底、
 *   断桥残桩、桥座与四狮基座的石台基底、门洞门槛、两株实体海棠（西院盛花 / 东院枯枝）、
 *   牡丹/假山/盆栽/石灯、未探索建筑双线剪影；以及**不改变通行与状态**的局部动效：
 *   水面微光、断桥池锦鲤游动（24 帧序列帧动画 + 水带轨迹）、红绸 4 帧摆尾、花树与花径的落瓣。2026-12-20 起南/北池的树倒影均已删除。
 * - C4 画：门扇/门框、桥面栏杆与浮桥动画、四狮与旋转、水槽槽体与水流、漏窗灯影。本文件从不画它们。
 * - 不碰输入、不写存档、不持可变 state；只读 `ctx.explored`（剪影显隐）与 `ctx.reduced`（减弱动效）。
 * - 声音：**不放任何环境底噪**。2026-12-20 邮件 uid=262「慈宁宫的雾气噪声去掉」后，宫苑不再启动
 *   `ciningSfx.startAmbience`（原「风过树叶」合成床）；机关短音仍由 `cining-puzzles` 走 `ciningSfx`，
 *   BGM 归 `bgmManager`（`ch01Outdoor`）、脚步归 C2。`cining-sound.ts` 的环境床 API 保留给其它场景复用。
 *
 * 纹理与预算
 * ----------
 * - 8 块 1152×864 底图（单边 < 2048 纹理上限，整数 2× 显示 NEAREST），合计约 1.2–2 MB WebP。
 * - 锦鲤贴片：4 张 sprite strip（3072×176 = 24 帧 × 128×176，红白/橙金/三色/墨鲤，MiniMax-H3 原生游动序列）；红绸 4×(36×34) 挂西院花树与东院枯枝；都是 RGBA 独立贴片。
 * - 水面波纹与落瓣用 Phaser Graphics 运行时绘制（对象预算：8 底图 + 8 锦鲤 + ≤4 红绸 + 3 Graphics）。
 *
 * 层级（全部取 `LAYERS` / `CINING_WATER_LAYERS`，压在 `fog` 之下、角色之下）
 * -------------------------------------------------------------------------
 * - 底图块 `LAYERS.background`；水纹/落瓣 `CINING_WATER_LAYERS.ripples`(101)；
 * - 高处屋檐/墙体段（邮件 uid=277 第 5 条，`CINING_MAP_OVERHEAD`）：从底图纹理裁帧重绘到
 *   角色纵深带，深度 `ciningOverheadDepth(段底缘 y)`（与立物/角色同一张 `characterDepth` 表），
 *   雾态与立物同源（unknown 隐藏 / explored 淡出 / visible 全亮）——石狮/树/角色在它北侧会被屋檐遮住；
 * - 锦鲤 `CINING_WATER_LAYERS.koi`(102) < 半透明水面罩层 `surface`(102.2) < 拆出的荷叶水面装饰层 `decor`(102.4)
 *   < C4 桥面(103) < 白雾(500) < 角色/立物(1000–1900)（2026-12-20 邮件 268，唯一真值 `cining-water.ts`）；
 * - 未探索剪影 `LAYERS.fog + 1`（只有墙/院落双线轮廓，不含敌人/箱子/金圈）。
 *
 * 美化分层（2026-12-19）
 * ----------------------
 * - ground 底图仍烘在 8 块 terrain（雾下、角色下）：地砖/水面基底/墙檐/地面落瓣等。
 * - standees：树、牡丹、叠石、石灯、绿篱、芦苇等独立立物；深度走
 *   `ciningPropDepth(根底 y)`（与玩家/敌人/宝箱同一 `characterDepth` 表），能正确前后遮挡；显隐/透明度走
 *   `ciningRevealForCanopy`（`1 - ciningFogAlpha(state)` 同源）：未知全隐、已探索按雾常量淡出、
 *   可见/人在树冠下时 alpha=1（整件不透明，绝不把身后角色漏出来）。**两株海棠例外（邮件 uid=281）**：
 *   树在角色前面且树冠不透明像素覆盖角色可见身体 ≥25% 时，树与挂在树上的红绸在 reveal.alpha 上再乘
 *   遮挡系数（1 → 0.4，160ms 淡入 / 280ms 淡出），让玩家能看见被树冠盖住的自己（`syncTreeOcclusion`）。
 * - 水纹/落瓣运行时 Graphics 调至 `props + 1`：在锦鲤（102）与半透明水面/荷叶（102.2/102.4）、C4 桥面/水槽/门扇之下。
 * - 2026-12-20 邮件 268：荷叶不再烘在地形底图里，拆成 `CINING_MAP_WATER_DECORS`（透明 RGBA、与底图同块坐标）
 *   叠在鱼与水面之上；8 丛芦苇仍是独立 standee（`ciningPropDepth(y)` ≥1000），天然在鱼/水面/荷叶之上。
 *
 * 减弱动效（`ctx.reduced`）
 * ------------------------
 * 全部动效退化为静态：红绸停第 0 帧、锦鲤停在第 0 帧+t=0 静态姿态、水纹只留固定微光、落瓣只靠地面已烘焙的落花
 * （树冠落瓣/花径落瓣都在底图里）。「同一截红绸」「锦鲤仍在池中」「花径落瓣」这些线索不丢。
 *
 * 资源缺失兜底
 * ------------
 * 素材没进包 / 加载失败时，构造不会抛错：缺哪块跳过哪块（C2 的 ASCII 灰盒仍能跑）。
 */
export class CiningGarden implements CiningGardenApi {
  private readonly ctx: CiningContext;
  private readonly scene: Phaser.Scene;
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly silks: SilkSprite[] = [];
  private readonly terrainKeys: readonly string[] = CINING_ASSET_KEYS.map.terrain;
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
  /** 两株实体海棠（tree.west / tree.east）的树冠遮挡 → 半透明状态（邮件 uid=281）。 */
  private readonly treeCanopies: TreeCanopy[] = [];
  private treeOcclusionPasses = 0;

  private readonly kois: KoiSprite[] = [];
  private waterGraphics: Phaser.GameObjects.Graphics | null = null;
  private waterSurface: Phaser.GameObjects.Graphics | null = null;
  private readonly waterDecorBlocks: Phaser.GameObjects.Image[] = [];
  private petalGraphics: Phaser.GameObjects.Graphics | null = null;
  private silhouetteGraphics: Phaser.GameObjects.Graphics | null = null;
  private ripples: Ripple[] = [];
  private petals: CiningPetal[] = [];
  /** 落花姿态复用对象（每帧写它，不分配）。 */
  private readonly petalPose: CiningPetalPose = { x: 0, y: 0, rotation: 0, width: 0, height: 0, alpha: 0 };

  private time = 0;
  private fxAcc = 0;
  private silkFrame = 0;
  private silkAcc = 0;
  private exploredStamp = '';
  private destroyed = false;
  /** 静态底图是否至少贴上了一块（供 C2 调试/兜底判断，只读）。 */
  readonly hasTerrain: boolean;

  constructor(ctx: CiningContext) {
    this.ctx = ctx;
    this.scene = ctx.scene;
    this.buildTerrain();
    this.hasTerrain = this.objects.length > 0;
    this.buildOverhead();
    this.buildWater();
    this.buildWaterSurface();
    this.buildKoi();
    this.buildWaterDecor();
    this.buildPetals();
    this.buildStandees();
    this.buildSilk();
    this.buildSilhouettes();
  }

  // ------------------------------------------------------------------ 静态底图
  private buildTerrain(): void {
    const scene = this.scene;
    const keys = this.terrainKeys.filter((key) => scene.textures.exists(key));
    if (keys.length === 0) return;
    setPixelTextures(scene, keys);
    for (const block of CINING_MAP_BLOCKS) {
      if (!scene.textures.exists(block.key)) continue;
      const x = block.col * CINING_MAP_TILE;
      const y = block.row * CINING_MAP_TILE;
      const w = block.cols * CINING_MAP_TILE;
      const h = block.rows * CINING_MAP_TILE;
      const img = scene.add
        .image(x, y, block.key)
        .setOrigin(0, 0)
        .setDisplaySize(w, h)
        .setDepth(LAYERS.background);
      this.objects.push(img);
    }
  }

  /**
   * 高处屋檐/墙体（邮件 uid=277 第 5 条）：把 `CINING_MAP_OVERHEAD` 合并段展开成**一格一格**的
   * 墙格裁帧（`ciningOverheadCells`，48×48 源像素 → 96×96 设计 px），按 `ciningOverheadDepth(bottomY)`
   * 放进角色纵深带重绘，与立物/角色按同一张 `characterDepth` 表比较：
   * 立物底缘在墙行底缘以北 → 被屋檐遮住（石狮底座不再压住屋檐）；以南 → 立物画在屋檐前面。
   * 为什么按格而不是整段：白雾三态按格判定，整段共用一张图会被一格可见/已探索点亮整段（穿雾漏光）。
   * 不新增图片资源；未探索格隐藏（不产生绘制），显隐/透明度走 `syncOverhead`（雾三态同立物，不写死雾常量）。
   */
  private buildOverhead(): void {
    const scene = this.scene;
    if (!CINING_MAP_OVERHEAD.length) return;
    const keys = [...new Set(CINING_MAP_OVERHEAD.map((run) => run.key))].filter((key) => scene.textures.exists(key));
    if (!keys.length) return;
    setPixelTextures(scene, keys);
    for (const cell of ciningOverheadCells(CINING_MAP_OVERHEAD)) {
      if (!scene.textures.exists(cell.key)) continue;
      const frame = prepareOverheadFrame(scene, cell);
      const image = scene.add
        .image(cell.x, cell.y, cell.key, frame)
        .setOrigin(0, 0)
        .setDisplaySize(cell.w, cell.h)
        .setDepth(ciningOverheadDepth(cell.bottomY))
        .setAlpha(0)
        .setVisible(false);
      this.overhead.push({ image, cell, reveal: null });
      this.objects.push(image);
    }
    this.syncOverhead(true);
  }

  /**
   * 屋檐/墙体段的白雾三态收敛：只读 `ctx.visible / ctx.explored`，与 `syncStandees` 同样按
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
    for (const entry of this.overhead) {
      const reveal = ciningOverheadReveal([entry.cell.tileKey], visible, explored);
      if (entry.reveal === reveal) continue;
      entry.reveal = reveal;
      entry.image.setAlpha(reveal.alpha).setVisible(reveal.visible);
    }
  }

  /**
   * 断桥池锦鲤（2026-12-20，替代已删除的南池树倒影）。
   * 八条鱼只在 CINING_KOI_BANDS 四条永久水带里游（不进桥面/中轴/岸边），
   * 位置/朝向来自纯函数 ciningKoiPose；深度 `CINING_WATER_LAYERS.koi`(102)：
   * 在水纹(101)之上、半透明水面(102.2)与荷叶装饰(102.4)之下，仍低于桥面(103)/白雾(500)/角色。
   * `reduced` 时停在 t=0 的静态姿态（构造时据此摆位），不推进移动。
   */
  private buildKoi(): void {
    const scene = this.scene;
    const keys = CINING_ASSET_KEYS.map.koi;
    const available = keys.map((key) => scene.textures.exists(key));
    if (!available.some(Boolean)) return;
    setPixelTextures(scene, keys.filter((_, i) => available[i]));
    prepareKoiFrames(scene);
    CINING_KOI_PLAN.forEach((spec, index) => {
      const key = keys[spec.texture];
      if (!key || !available[spec.texture]) return;
      const aspect = CINING_KOI_ASPECTS[spec.texture];
      const pose = ciningKoiPose(spec, 0);
      const image = scene.add
        .image(pose.x, pose.y, key)
        .setOrigin(0.5, 0.5)
        .setDisplaySize(spec.size * aspect, spec.size)
        .setDepth(CINING_WATER_LAYERS.koi)
        .setRotation(pose.rotation);
      this.kois.push({
        image, spec,
        frameOffset: (index * 7) % CINING_KOI_ANIM.frames,
        lastFrame: 0,
      });
      this.objects.push(image);
    });
  }

  private buildSilk(): void {
    const scene = this.scene;
    if (!CINING_MAP_SILK_ANCHORS.length) return;
    const available = CINING_MAP_SILK.keys.filter((key) => scene.textures.exists(key));
    if (!available.length) return;
    setPixelTextures(scene, available);
    CINING_MAP_SILK_ANCHORS.forEach((anchor, index) => {
      if (!available.includes(CINING_MAP_SILK.keys[0])) return;
      // 两处红绸都挂在实体海棠上：要压在立物树之上（否则在 props+6 会被 1000–1900 的树冠盖住），
      // 并跟随树的雾态显隐。北庭无树，不再有池中倒影红绸。
      const tree = CINING_MAP_TREES.find((t) => t.id === anchor.id);
      const host = tree
        ? this.standees.find((s) => s.meta.x === tree.x && s.meta.y === tree.y) ?? null
        : null;
      const hostMeta = host ? host.meta : null;
      const prepared = host?.prepared
        ?? (tree && hostMeta ? prepareCanopyReveal(hostMeta.col, hostMeta.row, hostMeta.probes) : null);
      const depth = prepared && tree ? ciningPropDepth(tree.y) + 1 : LAYERS.props + 6;
      const sprite = scene.add
        .image(anchor.x, anchor.y, CINING_MAP_SILK.keys[0])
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
    if (!CINING_MAP_WATER_RECTS.length) return;
    // 水纹在锦鲤与半透明水面/C4 桥面/水槽之下（ripples=101），不再画到浮桥/机关上面。
    const g = this.scene.add.graphics().setDepth(CINING_WATER_LAYERS.ripples);
    this.waterGraphics = g;
    this.objects.push(g);
    const rng = mulberry(0x51a7c1);
    const T = CINING_MAP_TILE;
    for (const [c0, r0, c1, r1] of CINING_MAP_WATER_RECTS) {
      const x = c0 * T;
      const y = r0 * T;
      const w = (c1 - c0) * T;
      const h = (r1 - r0) * T;
      const tiles = (c1 - c0) * (r1 - r0);
      const count = Math.max(3, Math.min(18, Math.round(tiles / 3)));
      for (let i = 0; i < count; i += 1) {
        this.ripples.push({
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
    this.drawWater();
  }

  /**
   * 半透明水面罩层（2026-12-20 邮件 uid=268）：按 `CINING_MAP_WATER_RECTS` 给三处水池整矩形铺同一水色/透明度，
   * 盖在 8 条锦鲤之上、荷叶装饰层与 C4 桥面之下——鱼看起来沉在水色之下，而不是把鱼本体调淡。
   * 静态层：减弱动效下同样存在，不改变水下遮挡关系；不单独接白雾三态（白雾 500 仍盖在整个水域之上）。
   */
  private buildWaterSurface(): void {
    if (!CINING_MAP_WATER_RECTS.length) return;
    const g = this.scene.add.graphics().setDepth(CINING_WATER_LAYERS.surface);
    g.fillStyle(CINING_WATER_SURFACE.color, CINING_WATER_SURFACE.alpha);
    const T = CINING_MAP_TILE;
    for (const [c0, r0, c1, r1] of CINING_MAP_WATER_RECTS) {
      g.fillRect(c0 * T, r0 * T, (c1 - c0) * T, (r1 - r0) * T);
    }
    this.waterSurface = g;
    this.objects.push(g);
  }

  /**
   * 水面装饰独立层（2026-12-20 邮件 uid=268）：荷叶/莲苞原先烘焙在地形底图（background=0）里，
   * 永远在锦鲤之下；现由 `tools/compose-cining-map.py` 烘进与底图同尺寸/同网格的透明 RGBA 分块，
   * 运行期按 `CINING_MAP_WATER_DECORS` 铺在 `CINING_WATER_LAYERS.decor`(102.4)：盖住锦鲤与半透明水面，
   * 仍低于 C4 桥面(103)、白雾(500)与角色/芦苇立物(1000+)。显隐跟底图一样由白雾层统一遮罩。
   */
  private buildWaterDecor(): void {
    const scene = this.scene;
    if (!CINING_MAP_WATER_DECORS.length) return;
    const keys = CINING_MAP_WATER_DECORS.map((b) => b.key).filter((key) => scene.textures.exists(key));
    if (!keys.length) return;
    setPixelTextures(scene, keys);
    const T = CINING_MAP_TILE;
    for (const block of CINING_MAP_WATER_DECORS) {
      if (!scene.textures.exists(block.key)) continue;
      const img = scene.add
        .image(block.col * T, block.row * T, block.key)
        .setOrigin(0, 0)
        .setDisplaySize(block.cols * T, block.rows * T)
        .setDepth(CINING_WATER_LAYERS.decor);
      this.waterDecorBlocks.push(img);
      this.objects.push(img);
    }
  }

  private drawWater(): void {
    const g = this.waterGraphics;
    if (!g) return;
    g.clear();
    const reduced = this.ctx.reduced;
    for (const r of this.ripples) {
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
  }

  private buildPetals(): void {
    if (this.ctx.reduced) return; // 减弱动效：地面烘焙的落瓣已经足够作线索
    if (!CINING_MAP_PETAL_SOURCES.length) return;
    const g = this.scene.add.graphics().setDepth(CINING_WATER_LAYERS.ripples);
    this.petalGraphics = g;
    this.objects.push(g);
    // 落花规格由纯函数生成（确定性、不用 Math.random）：数量与旧实现一致（bloom 11 + path 15）。
    this.petals = ciningPetalPlan(CINING_MAP_PETAL_SOURCES);
    this.drawPetals();
  }

  /**
   * 落花（2026-12-24 重写）：旧实现是 4–6px 轴对齐方块 + 0.20↔0.90 的周期 alpha 闪烁 + 落到
   * 底边瞬间消失。现在每片是旋转椭圆花瓣，翻面时宽度按 |cos| 收窄，首尾淡入淡出（接缝 alpha=0），
   * 运动学全在纯函数 `ciningPetalPose()` 里（见 `cining-petals.ts`）。
   */
  private drawPetals(): void {
    const g = this.petalGraphics;
    if (!g) return;
    g.clear();
    for (const petal of this.petals) {
      const pose = ciningPetalPose(petal, this.time, this.petalPose);
      if (pose.alpha <= 0.01) continue;
      g.save();
      g.translateCanvas(pose.x, pose.y);
      g.rotateCanvas(pose.rotation);
      g.fillStyle(petal.color, pose.alpha);
      g.fillEllipse(0, 0, pose.width, pose.height);
      g.restore();
    }
  }

  // ------------------------------------------------------------------ 立物（与角色同表纵深 + 白雾三态）
  private buildStandees(): void {
    const scene = this.scene;
    if (!CINING_MAP_STANDEES.length) return;
    const keys = [...new Set(CINING_MAP_STANDEES.map((s) => s.key))].filter((key) => scene.textures.exists(key));
    if (!keys.length) return;
    setPixelTextures(scene, keys);
    for (const meta of CINING_MAP_STANDEES) {
      if (!scene.textures.exists(meta.key)) continue;
      const image = scene.add
        .image(meta.x, meta.y, meta.key)
        .setOrigin(0.5, 1)
        .setDisplaySize(meta.w, meta.h)
        .setDepth(ciningPropDepth(meta.y))
        .setAlpha(0)
        .setVisible(false);
      if (meta.flip) {
        const flippable = image as Phaser.GameObjects.Image & { setFlipX?: (value: boolean) => unknown };
        if (typeof flippable.setFlipX === 'function') flippable.setFlipX(true);
      }
      // 预计算一次：覆盖格 tileKey/权重、根脚邻域格与总权重，运行期不再分配。
      const prepared = prepareCanopyReveal(meta.col, meta.row, meta.probes);
      const standee: Standee = { image, meta, prepared, reveal: null };
      this.standees.push(standee);
      this.objects.push(image);
      // 只有两株海棠（CINING_MAP_TREES：tree.west 盛花 / tree.east 枯枝）参与树冠遮挡 → 半透明。
      const tree = CINING_MAP_TREES.find((t) => t.x === meta.x && t.y === meta.y);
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
      }
    }
    this.syncStandees(true);
  }

  /**
   * 白雾三态 → 立物显隐/透明度：只读 `ctx.visible / ctx.explored / ctx.player`，不改任何状态。
   * 闸门：静止（视野 revision 未变、explored 未增、玩家未跨格）直接返回，不分配、不重画；
   * `ctx.visionRevision` 由场景在 visible 内容变化（含同大小集合换内容）时递增，故不会过期。
   * 玩家跨格单独比较 actorCol/actorRow：即使 visible 恰好相同也要刷新贴树/树冠下 alpha=1。
   * 变化时用预计算数据求值，仅当返回的冻结结果与上次不同才 setAlpha/setVisible。
   */
  private syncStandees(force = false): void {
    if (!this.standees.length) return;
    const visible = this.ctx.visible;
    const explored = this.ctx.explored;
    const revision = this.ctx.visionRevision ?? 0;
    const pos = this.ctx.player?.position;
    const actorCol = pos ? Math.floor(pos.x / CINING_MAP_TILE) : -1;
    const actorRow = pos ? Math.floor(pos.y / CINING_MAP_TILE) : -1;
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
    for (const standee of this.standees) {
      const reveal = ciningRevealForPreparedCanopy(standee.prepared, visible, explored, actor);
      if (standee.reveal === reveal) continue;
      standee.reveal = reveal;
      standee.image.setAlpha(reveal.alpha).setVisible(reveal.visible);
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
   * 海棠树冠遮挡 → 树（与挂在树上的红绸）平滑变半透明（邮件 uid=281）。
   *
   * - 判定是纯函数 `ciningTreeOccludesActor`：树在角色前面（同一张 characterDepth 表）+ 树冠不透明探针格
   *   盖住角色可见身体 bbox ≥ 25%；每帧只做简单矩形求交，不读像素、不新分配集合。
   * - **不经过 `syncStandees` 的「静止跳过」闸门**（visionRevision / explored / actorCol,actorRow）：玩家在同一格内
   *   连续走位时遮挡也要逐帧跟着变；雾三态仍只由 `syncStandees` 的 reveal 决定，这里只在 reveal alpha 上乘遮挡
   *   系数（unknown → visible=false → 恒隐藏，半透明绝不会把未知树显形；explored/visible 的 reveal alpha 是上限）。
   * - 只在 alpha 真的变化时 setAlpha：静止且不遮挡时每帧只做一次矩形判断，零写入。
   */
  private syncTreeOcclusion(dtMs: number): void {
    if (!this.treeCanopies.length) return;
    const player = this.ctx.player;
    const pos = player?.position;
    let body: CiningOcclusionRect | null = null;
    if (pos) {
      // 角色可见身体 bbox 用当前贴图显示尺寸（站立/下蹲/出招帧不同）；没有 display 的假场景走默认 98×246。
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
        tileSize: CINING_MAP_TILE,
      });
      canopy.target = target;
      canopy.occlusion = ciningOcclusionFade(canopy.occlusion, target, dtMs);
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

  // ------------------------------------------------------------------ 未探索剪影
  private buildSilhouettes(): void {
    const g = this.scene.add.graphics().setDepth(LAYERS.fog + 1);
    this.silhouetteGraphics = g;
    this.objects.push(g);
    this.refreshSilhouettes(true);
  }

  private refreshSilhouettes(force = false): void {
    const g = this.silhouetteGraphics;
    if (!g) return;
    const explored = this.ctx.explored;
    const stamp = `${explored.size}`;
    if (!force && stamp === this.exploredStamp) return;
    this.exploredStamp = stamp;
    g.clear();
    for (const zone of CINING_MAP_ZONES) {
      const [x0, y0, x1, y1] = zone.rect;
      const c0 = Math.max(0, Math.floor(x0 / CINING_MAP_TILE));
      const r0 = Math.max(0, Math.floor(y0 / CINING_MAP_TILE));
      const c1 = Math.min(CINING_MAP_COLS - 1, Math.ceil(x1 / CINING_MAP_TILE) - 1);
      const r1 = Math.min(CINING_MAP_ROWS - 1, Math.ceil(y1 / CINING_MAP_TILE) - 1);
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
    // 立物雾态只需只读比较，世界暂停时也保持收敛；动画时间下面才推进。
    this.syncStandees();
    this.syncOverhead();
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, 120) : 0;
    // 树冠遮挡 → 半透明要在静止闸门之外逐帧收敛（世界暂停时 dt=0，只保持当前档位）。
    this.syncTreeOcclusion(dt);
    if (this.ctx.isWorldPaused?.()) return;
    this.time += dt;

    if (!this.ctx.reduced) {
      // 锦鲤沿四条水带缓慢游动（纯函数 ciningKoiPose，位置/朝向/摆尾都随 this.time 走）
      for (const koi of this.kois) {
        const pose = ciningKoiPose(koi.spec, this.time);
        koi.image.setPosition(pose.x, pose.y);
        koi.image.setRotation(pose.rotation);
        // 游动帧动画：24 帧按 frameMs 循环，各条错开相位；帧号不变就不重复 setFrame。
        const frame = Math.floor(this.time / CINING_KOI_ANIM.frameMs + koi.frameOffset) % CINING_KOI_ANIM.frames;
        if (frame !== koi.lastFrame) {
          koi.lastFrame = frame;
          koi.image.setFrame(frame);
        }
      }
      // 红绸 4 帧循环（420ms/帧）
      if (this.silks.length && this.ctx.scene.textures.exists(CINING_MAP_SILK.keys[1])) {
        this.silkAcc += dt;
        if (this.silkAcc >= CINING_MAP_SILK.frameMs) {
          this.silkAcc %= CINING_MAP_SILK.frameMs;
          this.silkFrame = (this.silkFrame + 1) % CINING_MAP_SILK.frames;
          const key: string | undefined = CINING_MAP_SILK.keys[this.silkFrame];
          if (key) {
            for (const silk of this.silks) {
              if (this.ctx.scene.textures.exists(key)) silk.sprite.setTexture(key);
            }
          }
        }
      }
      // 水纹/落瓣只需要 30Hz：每帧 clear + 重建 71 个 Graphics 图元是无谓的 Canvas 压力。
      this.fxAcc += dt;
      if (this.fxAcc >= CINING_GARDEN_FX_INTERVAL_MS) {
        this.fxAcc %= CINING_GARDEN_FX_INTERVAL_MS;
        this.drawWater();
        this.drawPetals();
      }
    }
    this.refreshSilhouettes();
  }

  /** 只读调试快照（预览/测试用；不改变任何状态）。 */
  debug(): unknown {
    return {
      terrainBlocks: CINING_MAP_BLOCKS.length,
      /** 合并段元数据 55 段（`CINING_MAP_OVERHEAD`）；运行期按格裁帧（`overheadCells` 张墙格图）。 */
      overheadRuns: CINING_MAP_OVERHEAD.length,
      overheadCells: this.overhead.length,
      overheadVisible: this.overhead.filter((entry) => entry.reveal?.state === 'visible').length,
      overheadExplored: this.overhead.filter((entry) => entry.reveal?.state === 'explored').length,
      overheadUnknown: this.overhead.filter((entry) => entry.reveal?.state === 'unknown').length,
      overheadPasses: this.overheadPasses,
      standees: this.standees.length,
      standeesVisible: this.standees.filter((s) => s.reveal?.state === 'visible').length,
      standeesExplored: this.standees.filter((s) => s.reveal?.state === 'explored').length,
      standeesUnknown: this.standees.filter((s) => s.reveal?.state === 'unknown').length,
      standeePasses: this.standeePasses,
      silkCount: this.silks.length,
      /** 两株海棠的遮挡读数（邮件 uid=281）：alpha=当前贴图透明度；occlusion=0..1 平滑系数；occluded=目标判定。 */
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
      treeOcclusionPasses: this.treeOcclusionPasses,
      koi: this.kois.length,
      waterSurfaceRects: this.waterSurface ? CINING_MAP_WATER_RECTS.length : 0,
      waterDecorBlocks: this.waterDecorBlocks.length,
      ripples: this.ripples.length,
      petals: this.petals.length,
      time: Math.round(this.time),
      reduced: this.ctx.reduced,
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const object of this.objects) {
      if (object && typeof object.destroy === 'function') object.destroy();
    }
    this.objects.length = 0;
    this.silks.length = 0;
    this.ripples = [];
    this.petals = [];
    this.standees.length = 0;
    this.overhead.length = 0;
    this.overheadVisionRevision = -1;
    this.overheadExploredRef = null;
    this.overheadExploredSize = -1;
    this.standeeVisionRevision = -1;
    this.standeeExploredRef = null;
    this.standeeActorCol = Number.NaN;
    this.standeeActorRow = Number.NaN;
    this.treeCanopies.length = 0;
    this.treeOcclusionPasses = 0;
    this.kois.length = 0;
    this.waterDecorBlocks.length = 0;
    this.waterGraphics = null;
    this.waterSurface = null;
    this.petalGraphics = null;
    this.silhouetteGraphics = null;
  }
}

// ------------------------------------------------------------------ 内部工具（确定性）

interface KoiSprite {
  readonly image: Phaser.GameObjects.Image;
  readonly spec: CiningKoiSpec;
  readonly frameOffset: number;
  lastFrame: number;
}

interface Standee {
  readonly image: Phaser.GameObjects.Image;
  readonly meta: CiningMapStandee;
  readonly prepared: PreparedCiningCanopy;
  reveal: CiningReveal | null;
}

/**
 * 海棠树冠遮挡状态（邮件 uid=281）：一棵树（Standee）+ 挂在它身上的红绸（若已建）。
 * occlusion=0 → 树按 reveal.alpha 原样显示；occlusion=1 → reveal.alpha × CINING_TREE_OCCLUDED_ALPHA(0.4)。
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
  readonly cell: CiningOverheadCell;
  reveal: CiningReveal | null;
}

interface SilkSprite {
  readonly sprite: Phaser.GameObjects.Image;
  readonly anchorIndex: number;
  /** 树上的红绸：跟随该树的立物雾态显隐。 */
  readonly prepared: PreparedCiningCanopy | null;
  reveal: CiningReveal | null;
}

interface Ripple {
  readonly x: number;
  readonly y: number;
  readonly len: number;
  readonly speed: number;
  readonly phase: number;
  readonly period: number;
  readonly wob: number;
  readonly sparkle: boolean;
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
