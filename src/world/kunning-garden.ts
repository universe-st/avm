import Phaser from 'phaser';
import { LAYERS } from '../render/layers';
import { tileKey } from '../map/core/vision';
import { characterDepth } from '../render/layers';
import { setPixelTextures } from '../ui/pixel';
import type { KunningContext } from './kunning-context';
import {
  KUNNING_MAP_BLOCKS,
  KUNNING_MAP_COLS,
  KUNNING_MAP_ROWS,
  KUNNING_MAP_STANDEES,
  KUNNING_MAP_TILE,
  KUNNING_MAP_WATER_RECTS,
  KUNNING_MAP_ZONES,
} from './kunning-map.gen';
import {
  kunningOverheadChunks,
  kunningOverheadDepth,
  kunningOverheadReveal,
} from './kunning-overhead';
import {
  ciningRevealForPreparedCanopy,
  prepareCanopyReveal,
  type CiningCanopyActor,
  type PreparedCiningCanopy,
} from './cining-garden-reveal';
import { ciningFogAlpha } from './cining-fog';

const MAP_HEIGHT = KUNNING_MAP_ROWS * KUNNING_MAP_TILE;
const FX_INTERVAL_MS = 50;
const REVEAL_ALPHA = {
  visible: 1 - ciningFogAlpha('visible'),
  explored: 1 - ciningFogAlpha('explored'),
  unknown: 0,
} as const;

interface StandeeEntry {
  readonly meta: (typeof KUNNING_MAP_STANDEES)[number];
  readonly image: Phaser.GameObjects.Image;
  readonly prepared: PreparedCiningCanopy;
  readonly glow: Phaser.GameObjects.Ellipse | null;
  reveal: { readonly state: 'visible' | 'explored' | 'unknown'; readonly alpha: number; readonly visible: boolean } | null;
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
  readonly driftY: number;
  readonly phase: number;
  readonly speed: number;
  readonly color: number;
  readonly size: number;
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

/** 坤宁宫宫苑：20 块底图 + overhead 墙体纵深带 + 立物雾态 + 水面波光/落瓣/宫灯暖光。 */
export class KunningGarden {
  private readonly ctx: KunningContext;
  private readonly scene: Phaser.Scene;
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly standees: StandeeEntry[] = [];
  private readonly overhead: OverheadEntry[] = [];
  private readonly ripples: Ripple[] = [];
  private readonly petals: Petal[] = [];
  private waterGraphics: Phaser.GameObjects.Graphics | null = null;
  private petalGraphics: Phaser.GameObjects.Graphics | null = null;
  private silhouetteGraphics: Phaser.GameObjects.Graphics | null = null;
  private waterRects: readonly (readonly [number, number, number, number])[] = [];
  private time = 0;
  private fxAcc = 0;
  private examinedStamp = '';
  private standeeRevision = -1;
  private standeeExploredRef: ReadonlySet<string> | null = null;
  private standeeExploredSize = -1;
  private standeeActorCol = Number.NaN;
  private standeeActorRow = Number.NaN;
  private overheadRevision = -1;
  private overheadExploredRef: ReadonlySet<string> | null = null;
  private overheadExploredSize = -1;
  private destroyed = false;
  readonly hasTerrain: boolean;

  constructor(ctx: KunningContext) {
    this.ctx = ctx;
    this.scene = ctx.scene;
    this.buildTerrain();
    this.hasTerrain = this.objects.length > 0;
    this.buildOverhead();
    this.buildWater();
    this.buildPetalsData();
    this.buildStandees();
    this.buildSilhouettes();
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
      // 必须显式指定 __BASE：Phaser 4 的 Texture.add 会把第一张裁块帧设为 firstFrame；
      // 战斗返场 / 二次进入场景时省略 frame 会取到 kun-oh-* 裁块帧，再被 setDisplaySize
      // 放大 8 倍铺满屏幕（整幅底图变成巨大马赛克）。底图永远只取整张 __BASE。
      const img = scene.add
        .image(block.col * KUNNING_MAP_TILE, block.row * KUNNING_MAP_TILE, block.key, '__BASE')
        .setOrigin(0, 0)
        .setDisplaySize(block.cols * KUNNING_MAP_TILE, block.rows * KUNNING_MAP_TILE)
        .setDepth(LAYERS.background);
      this.objects.push(img);
    }
  }

  /**
   * overhead 墙段：裁块重绘进角色纵深带（与 `characterDepth` 同表），让屋檐/墙遮住南侧角色，
   * 已探索/可见按白雾三态收敛。每块 ≤4×4 格（`kunningOverheadChunks`），不漏雾也不生成上万张图。
   */
  private buildOverhead(): void {
    const scene = this.scene;
    const chunks = kunningOverheadChunks();
    if (!chunks.length) return;
    const keys = [...new Set(chunks.map((c) => c.key))].filter((key) => scene.textures.exists(key));
    if (!keys.length) return;
    setPixelTextures(scene, keys);
    for (const chunk of chunks) {
      if (!scene.textures.exists(chunk.key)) continue;
      const texture = scene.textures.get(chunk.key);
      if (!texture.has(chunk.frame)) {
        texture.add(chunk.frame, 0, chunk.sx, chunk.sy, chunk.sw, chunk.sh);
      }
      const image = scene.add
        .image(chunk.x, chunk.y, chunk.key, chunk.frame)
        .setOrigin(0, 0)
        .setDisplaySize(chunk.w, chunk.h)
        .setDepth(kunningOverheadDepth(chunk.bottomY))
        .setAlpha(0)
        .setVisible(false);
      this.overhead.push({ image, cells: chunk.cells, reveal: null });
      this.objects.push(image);
    }
    this.syncOverhead(true);
  }

  private syncOverhead(force = false): void {
    if (!this.overhead.length) return;
    const visible = this.ctx.visible;
    const explored = this.ctx.explored;
    const revision = this.ctx.visionRevision ?? 0;
    if (!force
      && this.overheadRevision === revision
      && this.overheadExploredRef === explored
      && this.overheadExploredSize === explored.size) {
      return;
    }
    this.overheadRevision = revision;
    this.overheadExploredRef = explored;
    this.overheadExploredSize = explored.size;
    for (const entry of this.overhead) {
      const reveal = kunningOverheadReveal(entry.cells, visible, explored);
      if (entry.reveal === reveal) continue;
      entry.reveal = reveal;
      const alpha = reveal === 'full' ? REVEAL_ALPHA.visible : reveal === 'explored' ? REVEAL_ALPHA.explored : 0;
      entry.image.setAlpha(alpha).setVisible(reveal !== 'hidden');
    }
  }

  // ------------------------------------------------------------------ 水面/落瓣/宫灯
  private buildWater(): void {
    const scene = this.scene;
    const tile = KUNNING_MAP_TILE;
    this.waterRects = KUNNING_MAP_WATER_RECTS;
    const rand = seeded(0x51f15e);
    for (const [c0, r0, c1, r1] of this.waterRects) {
      const x0 = c0 * tile;
      const y0 = r0 * tile;
      const w = Math.max(1, c1 - c0) * tile;
      const h = Math.max(1, r1 - r0) * tile;
      const count = Math.max(1, Math.round((w / tile) * 1.2));
      for (let i = 0; i < count; i += 1) {
        this.ripples.push({
          x: x0 + (0.2 + 0.6 * rand()) * w,
          y: y0 + (0.2 + 0.6 * rand()) * h,
          rx: 26 + rand() * 30,
          ry: 8 + rand() * 8,
          phase: rand(),
          speed: 0.18 + rand() * 0.14,
        });
      }
    }
    this.waterGraphics = scene.add.graphics().setDepth(LAYERS.background + 3);
    this.objects.push(this.waterGraphics);
  }

  private buildPetalsData(): void {
    const rand = seeded(0x9e3779b1);
    const colors = [0xf7c6d4, 0xf3a9bd, 0xffe1e8, 0xf0d79a];
    // 花瓣主要落在泉池与南横街；数量克制（18 片）。
    for (let i = 0; i < 18; i += 1) {
      const inPool = i < 10;
      this.petals.push({
        x: inPool ? (2580 + rand() * 1000) : (2000 + rand() * 2400),
        y: inPool ? (3660 + rand() * 1260) : (7100 + rand() * 780),
        driftX: 30 + rand() * 46,
        driftY: 12 + rand() * 24,
        phase: rand() * Math.PI * 2,
        speed: 0.35 + rand() * 0.45,
        color: colors[i % colors.length] ?? 0xf7c6d4,
        size: 5 + rand() * 5,
      });
    }
    this.petalGraphics = this.scene.add.graphics().setDepth(LAYERS.background + 4);
    this.objects.push(this.petalGraphics);
  }

  private drawWater(): void {
    const g = this.waterGraphics;
    if (!g) return;
    g.clear();
    const reduced = this.ctx.reduced;
    for (const ripple of this.ripples) {
      const phase = reduced ? 0.35 : (ripple.phase + this.time * ripple.speed) % 1;
      const alpha = Math.sin(Math.PI * phase) * (reduced ? 0.2 : 0.34);
      if (alpha <= 0.01) continue;
      const k = 0.45 + phase * 0.75;
      g.lineStyle(2, 0xd9efff, alpha);
      g.strokeEllipse(ripple.x, ripple.y, ripple.rx * 2 * k, ripple.ry * 2 * k);
      g.lineStyle(1, 0xfff3d0, alpha * 0.55);
      g.strokeEllipse(ripple.x + ripple.rx * 0.25, ripple.y - ripple.ry * 0.15, ripple.rx * k, ripple.ry * k);
    }
  }

  private drawPetals(): void {
    const g = this.petalGraphics;
    if (!g) return;
    g.clear();
    const reduced = this.ctx.reduced;
    for (const petal of this.petals) {
      const t = reduced ? 0 : this.time;
      const x = petal.x + Math.sin(t * petal.speed + petal.phase) * petal.driftX;
      const y = ((petal.y + t * petal.speed * petal.driftY) % (MAP_HEIGHT - 200)) + 100;
      const rotation = reduced ? 0.4 : t * petal.speed * 1.4 + petal.phase;
      g.save();
      g.translateCanvas(x, y);
      g.rotateCanvas(rotation);
      g.fillStyle(petal.color, reduced ? 0.32 : 0.62);
      g.fillEllipse(0, 0, petal.size * 2, petal.size);
      g.restore();
    }
  }

  // ------------------------------------------------------------------ 立物
  private buildStandees(): void {
    const scene = this.scene;
    if (!KUNNING_MAP_STANDEES.length) return;
    const keys = [...new Set(KUNNING_MAP_STANDEES.map((s) => s.key))].filter((key) => scene.textures.exists(key));
    if (!keys.length) return;
    setPixelTextures(scene, keys);
    for (const meta of KUNNING_MAP_STANDEES) {
      if (!scene.textures.exists(meta.key)) continue;
      const image = scene.add
        .image(meta.x, meta.y, meta.key, '__BASE')
        .setOrigin(0.5, 1)
        .setDisplaySize(meta.w, meta.h)
        .setDepth(characterDepth(meta.y, MAP_HEIGHT))
        .setAlpha(0)
        .setVisible(false);
      if (meta.flip) {
        const flippable = image as Phaser.GameObjects.Image & { setFlipX?: (value: boolean) => unknown };
        if (typeof flippable.setFlipX === 'function') flippable.setFlipX(true);
      }
      let glow: Phaser.GameObjects.Ellipse | null = null;
      if (meta.name === 'lantern') {
        glow = scene.add
          .ellipse(meta.x, meta.y - meta.h * 0.55, meta.w * 2.4, meta.w * 2.0, 0xffc873, 0.16)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(characterDepth(meta.y, MAP_HEIGHT) + 1)
          .setVisible(false);
        this.objects.push(glow);
      }
      const prepared = prepareCanopyReveal(meta.col, meta.row, meta.probes);
      this.standees.push({ meta, image, prepared, glow, reveal: null });
      this.objects.push(image);
    }
    this.syncStandees(true);
  }

  private syncStandees(force = false): void {
    if (!this.standees.length) return;
    const visible = this.ctx.visible;
    const explored = this.ctx.explored;
    const revision = this.ctx.visionRevision ?? 0;
    const pos = this.ctx.player?.position;
    const actorCol = pos ? Math.floor(pos.x / KUNNING_MAP_TILE) : -1;
    const actorRow = pos ? Math.floor(pos.y / KUNNING_MAP_TILE) : -1;
    if (!force
      && this.standeeRevision === revision
      && this.standeeExploredRef === explored
      && this.standeeExploredSize === explored.size
      && this.standeeActorCol === actorCol
      && this.standeeActorRow === actorRow) {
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
      const reveal = ciningRevealForPreparedCanopy(standee.prepared, visible, explored, actor);
      if (standee.reveal === reveal) continue;
      standee.reveal = reveal;
      standee.image.setAlpha(reveal.alpha).setVisible(reveal.visible);
      if (standee.glow) {
        const base = reveal.state === 'visible' ? 0.16 : reveal.state === 'explored' ? 0.05 : 0;
        standee.glow.setVisible(reveal.visible && reveal.state !== 'unknown');
        standee.glow.setData('baseAlpha', base);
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
    if (!force && stamp === this.examinedStamp) return;
    this.examinedStamp = stamp;
    g.clear();
    for (const zone of KUNNING_MAP_ZONES) {
      const [x0, y0, x1, y1] = zone.rect;
      const c0 = Math.max(0, Math.floor(x0 / KUNNING_MAP_TILE));
      const r0 = Math.max(0, Math.floor(y0 / KUNNING_MAP_TILE));
      const c1 = Math.min(KUNNING_MAP_COLS - 1, Math.ceil(x1 / KUNNING_MAP_TILE) - 1);
      const r1 = Math.min(KUNNING_MAP_ROWS - 1, Math.ceil(y1 / KUNNING_MAP_TILE) - 1);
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
      const inset = 18;
      const w = x1 - x0 - inset * 2;
      const h = y1 - y0 - inset * 2;
      if (w <= 0 || h <= 0) continue;
      g.lineStyle(3, 0x6a5a3c, 0.3);
      g.strokeRect(x0 + inset, y0 + inset, w, h);
      g.lineStyle(1, 0xe0c27a, 0.2);
      g.strokeRect(x0 + inset + 8, y0 + inset + 8, w - 16, h - 16);
    }
  }

  // ------------------------------------------------------------------ 帧循环
  update(dtMs: number): void {
    if (this.destroyed) return;
    this.syncStandees();
    this.syncOverhead();
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, 120) : 0;
    if (this.ctx.isWorldPaused()) return;
    this.time += dt;
    if (!this.ctx.reduced) {
      this.fxAcc += dt;
      if (this.fxAcc >= FX_INTERVAL_MS) {
        this.fxAcc %= FX_INTERVAL_MS;
        this.drawWater();
        this.drawPetals();
      }
      for (const standee of this.standees) {
        if (!standee.glow || !standee.glow.visible) continue;
        const base = Number(standee.glow.getData('baseAlpha') ?? 0.16);
        standee.glow.setAlpha(base * (0.82 + 0.18 * Math.sin(this.time * 0.0022 + standee.meta.x * 0.01)));
      }
    }
    this.refreshSilhouettes();
  }

  debug(): unknown {
    return {
      terrainBlocks: KUNNING_MAP_BLOCKS.length,
      terrainLoaded: this.objects.filter((o) => (o as Phaser.GameObjects.Image).depth === LAYERS.background).length,
      overheadChunks: this.overhead.length,
      overheadVisible: this.overhead.filter((o) => o.reveal === 'full').length,
      overheadExplored: this.overhead.filter((o) => o.reveal === 'explored').length,
      overheadHidden: this.overhead.filter((o) => o.reveal === 'hidden').length,
      standees: this.standees.length,
      standeesVisible: this.standees.filter((s) => s.reveal?.state === 'visible').length,
      standeesExplored: this.standees.filter((s) => s.reveal?.state === 'explored').length,
      standeesUnknown: this.standees.filter((s) => s.reveal?.state === 'unknown').length,
      waterRects: this.waterRects.length,
      ripples: this.ripples.length,
      petals: this.petals.length,
      hasTerrain: this.hasTerrain,
      time: Math.round(this.time),
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const object of this.objects) object.destroy();
    this.objects.length = 0;
  }
}
