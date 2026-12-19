import Phaser from 'phaser';
import type { CiningContext, CiningGardenApi } from '../scenes/cining-context';
import { LAYERS } from '../render/layers';
import { CINING_ASSET_KEYS } from '../assets/keys';
import { setPixelTextures } from '../ui/pixel';
import { ciningSfx } from '../audio/cining-sound';
import { CINING_LION_TARGET } from '../map/core/cining-puzzle';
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
  CINING_MAP_BLOCKS,
  CINING_MAP_COLS,
  CINING_MAP_NORTH_REFLECTION,
  CINING_MAP_PETAL_SOURCES,
  CINING_MAP_REFLECTION,
  CINING_MAP_ROWS,
  CINING_MAP_SILK,
  CINING_MAP_SILK_ANCHORS,
  CINING_MAP_STANDEES,
  CINING_MAP_TILE,
  CINING_MAP_TREES,
  CINING_MAP_WATER_RECTS,
  CINING_MAP_ZONES,
  type CiningMapStandee,
} from './cining-map.gen';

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
 *   断桥残桩、桥座与四狮基座的石台基底、门洞门槛、海棠三态（西盛花 / 东枯枝 / 池中倒影）、
 *   牡丹/假山/盆栽/残碑/石灯、未探索建筑双线剪影；以及**不改变通行与状态**的局部动效：
 *   水面微光、池面倒影轻摆、红绸 4 帧摆尾、花树与花径的落瓣。
 * - C4 画：门扇/门框、桥面栏杆与浮桥动画、四狮与旋转、水槽槽体与水流、漏窗灯影。本文件从不画它们。
 * - 不碰输入、不写存档、不持可变 state；只读 `ctx.explored`（剪影显隐）与 `ctx.state.lions`（北池倒影两态）。
 * - 声音：只通过 `ciningSfx.startAmbience/stopAmbience` 持有露天环境床（audio 的 `src/audio/cining-sound.ts`，程序 WebAudio、零新增资源）；BGM/脚步仍归 C2。
 *
 * 纹理与预算
 * ----------
 * - 8 块 1152×864 底图（单边 < 2048 纹理上限，整数 2× 显示 NEAREST），合计约 1.2–2 MB WebP。
 * - 倒影贴片：南池 912×528、北池 half/whole 各 432×288、红绸 4×(36×34)，都是 RGBA 独立贴片（NEAREST）。
 * - 水面波纹与落瓣用 Phaser Graphics 运行时绘制（对象预算：8 底图 + 1 倒影 + ≤4 红绸 + 3 Graphics）。
 *
 * 层级（全部取 `LAYERS`，压在 `fog` 之下、角色之下）
 * ------------------------------------------------
 * - 底图块 `LAYERS.background`；倒影/水纹/红绸/落瓣 `LAYERS.props + 2..+40`；
 * - 未探索剪影 `LAYERS.fog + 1`（只有墙/院落双线轮廓，不含敌人/箱子/金圈）。
 *
 * 美化分层（2026-12-19）
 * ----------------------
 * - ground 底图仍烘在 8 块 terrain（雾下、角色下）：地砖/水面基底/墙檐/地面落瓣等。
 * - standees：树、牡丹、叠石、石灯、残碑、绿篱/白石栏、芦苇等独立立物；深度走
 *   `ciningPropDepth(根底 y)`（与玩家/敌人/宝箱同一 `characterDepth` 表），能正确前后遮挡；显隐/透明度走
 *   `ciningRevealForCanopy`（`1 - ciningFogAlpha(state)` 同源）：未知全隐、已探索按雾常量淡出、
 *   可见/人在树冠下时 alpha=1（整件不透明，绝不把身后角色漏出来）。
 * - 水纹/落瓣运行时 Graphics 调至 `props + 1`：在倒影与 C4 桥面/水槽/门扇之下，不再压住机关。
 *
 * 减弱动效（`ctx.reduced`）
 * ------------------------
 * 全部动效退化为静态：红绸停第 0 帧、倒影不摆、水纹只留固定微光、落瓣只靠地面已烘焙的落花
 * （树冠落瓣/花径落瓣都在底图里）。「同一截红绸」「半繁花半枯枝」「花径落瓣」这些线索不丢。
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
  private readonly standees: Standee[] = [];
  // 立物雾态收敛闸门：场景视野内容变化时递增 ctx.visionRevision（同大小换格也 +1）；explored 只增。
  private standeeVisionRevision = -1;
  private standeeExploredRef: ReadonlySet<string> | null = null;
  private standeeExploredSize = -1;
  private standeeActorCol = Number.NaN;
  private standeeActorRow = Number.NaN;
  private standeePasses = 0;

  private reflection: Phaser.GameObjects.Image | null = null;
  private reflectionBaseY = 0;
  /** 北侧四狮庭水池倒影两态：初始半繁花半枯枝（half），四狮全对后合为整树（whole）。 */
  private northHalf: Phaser.GameObjects.Image | null = null;
  private northWhole: Phaser.GameObjects.Image | null = null;
  private northBaseY = 0;
  private northWholeShown = false;
  private northBlend = 0;
  private waterGraphics: Phaser.GameObjects.Graphics | null = null;
  private petalGraphics: Phaser.GameObjects.Graphics | null = null;
  private silhouetteGraphics: Phaser.GameObjects.Graphics | null = null;
  private ripples: Ripple[] = [];
  private petals: Petal[] = [];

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
    this.buildReflection();
    this.buildNorthReflection();
    this.buildWater();
    this.buildPetals();
    this.buildStandees();
    this.buildSilk();
    this.buildSilhouettes();
    // 露天环境床（风过树叶的柔和底噪，程序 WebAudio、无新资源）：由 garden 持有生命周期，
    // `ciningSfx` 自己乘 settings.sfx / 静音 / 页面隐藏，并自挂 SHUTDOWN 兜底；失败静默不阻断画面。
    try {
      ciningSfx.startAmbience(this.scene, { level: 0.55 });
    } catch {
      /* 环境音只是氛围，WebAudio 不可用时静默 */
    }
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

  private buildReflection(): void {
    const scene = this.scene;
    const key = CINING_ASSET_KEYS.map.reflection;
    if (!scene.textures.exists(key)) return;
    const meta = CINING_MAP_REFLECTION;
    if (meta.w <= 0 || meta.h <= 0) return;
    setPixelTextures(scene, [key]);
    const img = scene.add
      .image(meta.x, meta.y, key)
      .setOrigin(0, 0)
      .setDisplaySize(meta.w, meta.h)
      .setDepth(LAYERS.props + 2)
      .setAlpha(this.ctx.reduced ? 0.94 : 0.88);
    this.reflection = img;
    this.reflectionBaseY = meta.y;
    this.objects.push(img);
  }

  /**
   * 北侧四狮庭水池倒影：两态同矩形叠放。`state.lions` 全对（== CINING_LION_TARGET）时
   * 由 `half` 淡成 `whole`（合为整树）；减弱动效直接切换；不写 state、不碰机关逻辑。
   */
  private buildNorthReflection(): void {
    const scene = this.scene;
    const meta = CINING_MAP_NORTH_REFLECTION;
    if (meta.w <= 0 || meta.h <= 0) return;
    const halfKey = CINING_ASSET_KEYS.map.reflectionNorthHalf;
    const wholeKey = CINING_ASSET_KEYS.map.reflectionNorthWhole;
    const haveHalf = scene.textures.exists(halfKey);
    const haveWhole = scene.textures.exists(wholeKey);
    if (!haveHalf && !haveWhole) return;
    const keys = [halfKey, wholeKey].filter((k) => scene.textures.exists(k));
    setPixelTextures(scene, keys);
    this.northBaseY = meta.y;
    if (haveHalf) {
      this.northHalf = scene.add
        .image(meta.x, meta.y, halfKey)
        .setOrigin(0, 0)
        .setDisplaySize(meta.w, meta.h)
        .setDepth(LAYERS.props + 3)
        .setAlpha(0.92);
      this.objects.push(this.northHalf);
    }
    if (haveWhole) {
      this.northWhole = scene.add
        .image(meta.x, meta.y, wholeKey)
        .setOrigin(0, 0)
        .setDisplaySize(meta.w, meta.h)
        .setDepth(LAYERS.props + 3)
        .setAlpha(0)
        .setVisible(false);
      this.objects.push(this.northWhole);
    }
    // 进入时按当前周目状态收敛（读档回来狮谜已解的，直接显示整树）
    this.northWholeShown = lionsAligned(this.ctx.state.lions);
    this.northBlend = this.northWholeShown ? 1 : 0;
    this.applyNorthReflection();
  }

  private applyNorthReflection(): void {
    const b = this.ctx.reduced ? (this.northWholeShown ? 1 : 0) : this.northBlend;
    if (this.northHalf) {
      const a = 0.92 * (1 - b);
      this.northHalf.setAlpha(a);
      this.northHalf.setVisible(a > 0.01);
    }
    if (this.northWhole) {
      const a = 0.96 * b;
      this.northWhole.setAlpha(a);
      this.northWhole.setVisible(a > 0.01);
    }
  }

  private buildSilk(): void {
    const scene = this.scene;
    if (!CINING_MAP_SILK_ANCHORS.length) return;
    const available = CINING_MAP_SILK.keys.filter((key) => scene.textures.exists(key));
    if (!available.length) return;
    setPixelTextures(scene, available);
    CINING_MAP_SILK_ANCHORS.forEach((anchor, index) => {
      if (!available.includes(CINING_MAP_SILK.keys[0])) return;
      // 树上的红绸要压在立物树之上（否则在 props+6 会被 1000–1900 的树冠盖住），并跟随树的雾态显隐；
      // 北池倒影上的红绸仍留在雾下的 props+6（跟着水面/倒影）。
      const tree = CINING_MAP_TREES.find((t) => t.id === anchor.id);
      const host = anchor.kind === 'reflection' || !tree
        ? null
        : this.standees.find((s) => s.meta.x === tree.x && s.meta.y === tree.y) ?? null;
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
      this.silks.push({ sprite, anchorIndex: index, prepared, reveal: null });
      this.objects.push(sprite);
    });
  }

  private buildWater(): void {
    if (!CINING_MAP_WATER_RECTS.length) return;
    // 水纹在倒影与 C4 桥面/水槽之下（props+1），不再画到浮桥/机关上面。
    const g = this.scene.add.graphics().setDepth(LAYERS.props + 1);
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
    const g = this.scene.add.graphics().setDepth(LAYERS.props + 1);
    this.petalGraphics = g;
    this.objects.push(g);
    const rng = mulberry(0x9e3779b1);
    const palette = [0xf3c2ce, 0xe6a6b8, 0xfbe2e2, 0xd88aa0];
    CINING_MAP_PETAL_SOURCES.forEach((source) => {
      const count = source.kind === 'bloom' ? 11 : 15;
      for (let i = 0; i < count; i += 1) {
        this.petals.push({
          ox: (rng() * 2 - 1) * source.rx,
          oy: (rng() * 2 - 1) * source.ry,
          fall: 9 + rng() * 14,
          sway: 8 + rng() * 16,
          swaySpeed: 0.0009 + rng() * 0.0012,
          phase: rng() * Math.PI * 2,
          size: 4 + Math.floor(rng() * 3),
          color: palette[Math.floor(rng() * palette.length)] ?? 0xf3c2ce,
          rx: source.rx,
          ry: source.ry,
          cx: source.x,
          cy: source.y,
        });
      }
    });
    this.drawPetals();
  }

  private drawPetals(): void {
    const g = this.petalGraphics;
    if (!g) return;
    g.clear();
    const span = 260;
    for (const p of this.petals) {
      const fall = (this.time * p.fall * 0.001 + (p.oy + p.ry) * 0.02) % span;
      const y = p.cy + p.oy + fall - p.ry * 0.9;
      if (y > p.cy + p.ry + 30) continue;
      const x = p.cx + p.ox + Math.sin(this.time * p.swaySpeed + p.phase) * p.sway;
      const a = 0.55 + 0.35 * Math.sin(this.time * 0.002 + p.phase);
      g.fillStyle(p.color, Math.max(0.15, a));
      g.fillRect(Math.round(x), Math.round(y), p.size, Math.max(2, p.size - 2));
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
      this.standees.push({ image, meta, prepared, reveal: null });
      this.objects.push(image);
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
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, 120) : 0;
    if (this.ctx.isWorldPaused?.()) return;
    this.time += dt;

    if (!this.ctx.reduced) {
      // 倒影轻摆：竖向 ±3px + 极轻透明度呼吸（不会让红绸/花枝方向读错）
      if (this.reflection) {
        this.reflection.y = this.reflectionBaseY + Math.sin(this.time / 1650) * 3;
        this.reflection.setAlpha(0.86 + 0.06 * Math.sin(this.time / 2100 + 0.8));
      }
      // 北池倒影：狮谜全通后 half → whole 淡合（约 480ms）；未全通时保持半繁花半枯枝
      const wantWhole = lionsAligned(this.ctx.state.lions);
      if (wantWhole !== this.northWholeShown) this.northWholeShown = wantWhole;
      const target = this.northWholeShown ? 1 : 0;
      if (this.northBlend !== target) {
        const step = dt / 480;
        this.northBlend = target > this.northBlend ? Math.min(1, this.northBlend + step) : Math.max(0, this.northBlend - step);
        this.applyNorthReflection();
      }
      if (this.northHalf || this.northWhole) {
        const ny = this.northBaseY + Math.sin(this.time / 1500 + 0.6) * 2;
        this.northHalf?.setY(ny);
        this.northWhole?.setY(ny);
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
    } else {
      // 减弱动效：两态直接切（保留解谜信息），不淡合、不轻摆
      const wantWhole = lionsAligned(this.ctx.state.lions);
      if (wantWhole !== this.northWholeShown || this.northBlend !== (wantWhole ? 1 : 0)) {
        this.northWholeShown = wantWhole;
        this.northBlend = wantWhole ? 1 : 0;
        this.applyNorthReflection();
      }
    }
    this.refreshSilhouettes();
  }

  /** 只读调试快照（预览/测试用；不改变任何状态）。 */
  debug(): unknown {
    return {
      terrainBlocks: CINING_MAP_BLOCKS.length,
      standees: this.standees.length,
      standeesVisible: this.standees.filter((s) => s.reveal?.state === 'visible').length,
      standeesExplored: this.standees.filter((s) => s.reveal?.state === 'explored').length,
      standeesUnknown: this.standees.filter((s) => s.reveal?.state === 'unknown').length,
      standeePasses: this.standeePasses,
      silkCount: this.silks.length,
      ripples: this.ripples.length,
      petals: this.petals.length,
      northReflectionWhole: this.northWholeShown,
      northReflectionBlend: Number(this.northBlend.toFixed(2)),
      time: Math.round(this.time),
      reduced: this.ctx.reduced,
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    try {
      ciningSfx.stopAmbience();
    } catch {
      /* 幂等：已停/未启动都安全 */
    }
    for (const object of this.objects) {
      if (object && typeof object.destroy === 'function') object.destroy();
    }
    this.objects.length = 0;
    this.silks.length = 0;
    this.ripples = [];
    this.petals = [];
    this.standees.length = 0;
    this.standeeVisionRevision = -1;
    this.standeeExploredRef = null;
    this.standeeActorCol = Number.NaN;
    this.standeeActorRow = Number.NaN;
    this.reflection = null;
    this.northHalf = null;
    this.northWhole = null;
    this.waterGraphics = null;
    this.petalGraphics = null;
    this.silhouetteGraphics = null;
  }
}

// ------------------------------------------------------------------ 内部工具（确定性）

interface Standee {
  readonly image: Phaser.GameObjects.Image;
  readonly meta: CiningMapStandee;
  readonly prepared: PreparedCiningCanopy;
  reveal: CiningReveal | null;
}

interface SilkSprite {
  readonly sprite: Phaser.GameObjects.Image;
  readonly anchorIndex: number;
  /** 树上的红绸：# 跟随该树的立物雾态；北池倒影红绸为 null（留在雾下）。 */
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

interface Petal {
  readonly ox: number;
  readonly oy: number;
  readonly fall: number;
  readonly sway: number;
  readonly swaySpeed: number;
  readonly phase: number;
  readonly size: number;
  readonly color: number;
  readonly rx: number;
  readonly ry: number;
  readonly cx: number;
  readonly cy: number;
}

/** 四狮是否全对：与 C4 的解谜判据同表（CINING_LION_TARGET，顺序 NW/NE/SE/SW）。 */
function lionsAligned(lions: readonly number[]): boolean {
  if (!Array.isArray(lions) || lions.length !== CINING_LION_TARGET.length) return false;
  return CINING_LION_TARGET.every((want, index) => lions[index] === want);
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
