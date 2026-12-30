import Phaser from 'phaser';
import { audioDirector } from '../audio/audio-director';
import { KUNNING_ASSET_KEYS } from '../assets/keys';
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
import type { MapPoint } from '../map/types';
import { LAYERS, characterDepth } from '../render/layers';
import { KUNNING_ACTIONS, KUNNING_NOTICES } from '../story/kunning-text';
import { CiningLionVisual } from './cining-lion-art';
import {
  CINING_PUZZLE_COLORS,
  CiningWaterways,
  ensureCiningPuzzleTextures,
} from './cining-puzzles-art';
import type { KunningAction, KunningContext } from './kunning-context';
import {
  KUNNING_LION_VISUAL_SCALE,
  kunningWaterworksLayout,
  samplePolyline,
  type KunningWaterworksLayout,
} from './kunning-waterworks';

export const KUNNING_LION_REACH_TILES = 2.2;
export const KUNNING_POOL_REACH_TILES = 2.5;
export const KUNNING_INNER_GATE_REACH_TILES = 2.4;

const TWO_PI = Math.PI * 2;

/** 正殿内门/养心殿偏门专用：竖向朱漆金钉宫门门扇（2× 贴图 480×384，显示 240×192 设计 px）。 */
export const KUNNING_GATE_LEAF_TEXTURE = 'kunning.palace.gate.leaf';

function roundedLeafPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/**
 * 2026-12-30：慈宁宫 `gateWoodLeaf` 是 320×96 的横置木闩板，复用到 5×2 格的正殿内门时
 * 关着只像一条横在门槛上的红木条。坤宁宫改用专用竖向宫门扇：朱漆门板、描金横枋、鎏金门钉、
 * 中央铜铺首衔环；关闭时两扇填满 5×2 格门洞，开启时绕左右门轴向门梃收拢（scaleX）。
 */
export function ensureKunningGateLeafTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(KUNNING_GATE_LEAF_TEXTURE)) return;
  const W = 480;
  const H = 384;
  const texture = scene.textures.createCanvas(KUNNING_GATE_LEAF_TEXTURE, W, H);
  if (!texture) return;
  const ctx = texture.context;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#3a120f';
  roundedLeafPath(ctx, 2, 2, W - 4, H - 4, 14);
  ctx.fill();
  const lacquer = ctx.createLinearGradient(0, 8, 0, H - 8);
  lacquer.addColorStop(0, '#a83727');
  lacquer.addColorStop(0.45, '#93271c');
  lacquer.addColorStop(1, '#761b15');
  ctx.fillStyle = lacquer;
  roundedLeafPath(ctx, 10, 10, W - 20, H - 20, 8);
  ctx.fill();
  ctx.save();
  roundedLeafPath(ctx, 10, 10, W - 20, H - 20, 8);
  ctx.clip();
  const edge = ctx.createLinearGradient(10, 0, W - 10, 0);
  edge.addColorStop(0, 'rgba(255,205,150,0.10)');
  edge.addColorStop(0.08, 'rgba(0,0,0,0)');
  edge.addColorStop(0.92, 'rgba(0,0,0,0.05)');
  edge.addColorStop(1, 'rgba(0,0,0,0.24)');
  ctx.fillStyle = edge;
  ctx.fillRect(10, 10, W - 20, H - 20);
  ctx.restore();
  for (const x of [168, 312]) {
    ctx.strokeStyle = 'rgba(66,18,14,0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x, H - 16);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(226,120,88,0.20)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 4, 16);
    ctx.lineTo(x + 4, H - 16);
    ctx.stroke();
  }
  for (const y of [94, 280]) {
    ctx.fillStyle = '#5c1712';
    ctx.fillRect(14, y, W - 28, 14);
    ctx.fillStyle = 'rgba(238,196,112,0.58)';
    ctx.fillRect(14, y, W - 28, 2);
    ctx.fillRect(14, y + 12, W - 28, 2);
  }
  ctx.strokeStyle = 'rgba(232,188,104,0.55)';
  ctx.lineWidth = 3;
  roundedLeafPath(ctx, 22, 22, W - 44, H - 44, 5);
  ctx.stroke();
  const stud = (cx: number, cy: number, r: number): void => {
    ctx.fillStyle = 'rgba(40,16,10,0.45)';
    ctx.beginPath();
    ctx.arc(cx + 1.5, cy + 3, r + 1.5, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.15, cx, cy, r);
    g.addColorStop(0, '#fff2c0');
    g.addColorStop(0.45, '#e6b552');
    g.addColorStop(1, '#8f5a1c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(88,52,18,0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,246,214,0.85)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.3, cy - r * 0.35, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const cy of [138, 196, 254]) {
    for (const cx of [74, 166, 314, 406]) stud(cx, cy, 13);
  }
  const kx = 240;
  const ky = 196;
  ctx.fillStyle = 'rgba(36,14,9,0.5)';
  ctx.beginPath();
  ctx.arc(kx + 2, ky + 4, 48, 0, Math.PI * 2);
  ctx.fill();
  const plate = ctx.createRadialGradient(kx - 10, ky - 12, 4, kx, ky, 42);
  plate.addColorStop(0, '#d9a646');
  plate.addColorStop(0.6, '#9a6a26');
  plate.addColorStop(1, '#5c3914');
  ctx.fillStyle = plate;
  ctx.beginPath();
  ctx.arc(kx, ky, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f0c56d';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = '#f6d98f';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(kx, ky + 8, 27, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(72,40,12,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(kx, ky + 8, 31, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(kx, ky + 8, 23, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#b88432';
  ctx.beginPath();
  ctx.arc(kx, ky, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5d487';
  ctx.beginPath();
  ctx.arc(kx - 3, ky - 3, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(232,188,104,0.95)';
  for (let k = 0; k < 4; k += 1) {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.ellipse(240 + Math.cos(a) * 11, 52 + Math.sin(a) * 8, 7, 4, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(240, 52, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,188,104,0.42)';
  ctx.lineWidth = 3;
  roundedLeafPath(ctx, 46, 306, W - 92, 50, 5);
  ctx.stroke();
  const foot = ctx.createLinearGradient(0, H - 40, 0, H - 8);
  foot.addColorStop(0, 'rgba(0,0,0,0)');
  foot.addColorStop(1, 'rgba(20,8,6,0.45)');
  ctx.fillStyle = foot;
  ctx.fillRect(12, H - 40, W - 24, 30);
  texture.refresh();
  scene.textures.get(KUNNING_GATE_LEAF_TEXTURE).setFilter(Phaser.Textures.FilterMode.LINEAR);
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

interface GateVisual {
  readonly x: number;
  readonly y: number;
  readonly hingeY: number;
  readonly tileW: number;
  readonly tileH: number;
  readonly cellKeys: readonly string[];
  readonly frame: Phaser.GameObjects.Graphics;
  readonly leaves: readonly DoorLeaf[];
  readonly glow: Phaser.GameObjects.Graphics;
  open: number;
  target: number;
  speed: number;
  alphaBase: number;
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

function easeOutCubic(t: number): number {
  const u = 1 - Math.max(0, Math.min(1, t));
  return 1 - u * u * u;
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
 * - 石狮：直接复用慈宁宫 `CiningLionVisual`（`lion-turn` 48 帧青石狮转向图集 + 八角莲瓣石座 + 指针 + 狮口水流）；
 * - 石渠：复用慈宁宫 `CiningWaterways`（分节青石槽、八瓣金线石莲盂、流动水线与嵌金莲粟），经 `links` 一一对应；
 * - 溢流入池：石钵经短导水沟溢入东西海棠莲池，通水时入池口起涟漪与白水花，全解时莲池暖金波光贯通；
 * - 心防：正殿内门洞拱形冷金/青白光膜，弹退/刺膜波荡，碎裂时化金粉；
 * - 朱门/偏门：使用 `gateWoodLeaf` 木纹鎏金门钉门扇贴图 + 左右铰链旋转开阖 + 方墩石柱门框（不再是平底椭圆木板）。
 * 状态唯一真值仍是 `ctx.state.lions` + `rotateKunningLion()`，本模块不另存一份进度。
 */
export class KunningPuzzles {
  private readonly ctx: KunningContext;
  private readonly scene: Phaser.Scene;
  private readonly tile: number;
  private readonly mapHeight: number;
  private readonly waterLayout: KunningWaterworksLayout;
  private readonly lions: LionEntry[] = [];
  private readonly lionVisuals: CiningLionVisual[] = [];
  private readonly waterways: CiningWaterways;
  private readonly spillStone: Phaser.GameObjects.Graphics;
  private readonly spillWater: Phaser.GameObjects.Graphics;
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
  private gateReveal: 'full' | 'explored' | 'hidden' = 'hidden';
  private barrierRipple = 0;
  private barrierFlash = 0;
  private pulseBoost = 0;
  private lastLionSignature = '';
  private lionTurnCount = 0;
  private barrierBounceCount = 0;
  private daggerStrikeCount = 0;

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

    // 溢流导水沟：干槽与通水线分离，均走 LAYERS.props 地面带（低于雾层，雾三态天然遮挡）。
    this.spillStone = this.scene.add.graphics().setDepth(LAYERS.props + 3);
    this.spillWater = this.scene.add.graphics().setDepth(LAYERS.props + 5);
    this.drawSpillStone();

    // 四尊慈宁宫石狮（莲瓣石座 + 48 帧转向图集）。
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
      });
      const direction = kunningLionDirection(ctx.state.lions, index);
      visual.setState(direction, isKunningLionAligned(ctx.state.lions, index));
      this.lions.push({ index, x: base.x, y: base.y, visual });
      this.lionVisuals.push(visual);
    }

    // 青石水渠与石莲盂（一一对应渠 i → 钵 i）。
    this.waterways = new CiningWaterways({
      scene: this.scene,
      layout: this.waterLayout,
      tileSize: this.tile,
      links: this.waterLayout.links,
    });
    this.waterways.syncLions(this.lionVisuals);

    // 金粉/火星/水花粒子。
    this.fxGraphics = this.scene.add.graphics().setDepth(LAYERS.effects);
    // 心防光膜（在门洞竖立，由 drawBarrier 管理显隐与 gateReveal alpha）；depth 在门扇之上、门前角色之下。
    this.barrier = this.scene.add.graphics().setDepth(characterDepth(22 * this.tile + this.tile * 0.5, this.mapHeight) + 3);
    this.barrier.setVisible(false);

    this.innerGate = this.buildGate(KUNNING_GATES.inner, 'inner');
    this.yangxinGate = this.buildGate(KUNNING_GATES.yangxin, 'yangxin');
    this.syncDoorsFromState(true);
    this.lastLionSignature = this.lionSignature();
  }

  // ------------------------------------------------------------------ 只读
  get aligned(): boolean {
    return areKunningLionsAligned(this.ctx.state.lions);
  }

  get barrierVisible(): boolean {
    return !this.aligned && !this.soulVisible && this.gateReveal !== 'hidden';
  }

  /** 水心已成形（兼容旧读法，映射为引泉贯通）。 */
  get waterConverged(): boolean {
    return this.waterConvergedFlag || this.aligned;
  }

  /** 旧爱心标记已废弃：恒 false（保留兼容字段，QA 与场景改读 `waterConverged`）。 */
  get heartVisible(): boolean {
    return false;
  }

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
  private buildGate(cells: readonly (readonly [number, number])[], kind: 'inner' | 'yangxin'): GateVisual {
    const tile = this.tile;
    const minC = Math.min(...cells.map(([c]) => c));
    const maxC = Math.max(...cells.map(([c]) => c));
    const minR = Math.min(...cells.map(([, r]) => r));
    const maxR = Math.max(...cells.map(([, r]) => r));
    const cols = maxC - minC + 1;
    const rows = maxR - minR + 1;
    const opening = cols * tile;
    const centerX = (minC + cols / 2) * tile;
    // 2026-12-30：门扇改为竖向双扇宫门，填满整个门洞（内门 5×2 格，偏门 3×1 格）。
    // 铰链轴位于门洞左右门梃、高度方向居中：闭合两扇在中间合缝，开启时绕左右门轴收拢成窄边。
    const hingeY = (minR + rows / 2) * tile;
    const leafHeight = rows * tile;
    const thickness = tile * 0.42;
    // 门扇作为立体物件放进 characterDepth 表（高于雾层），alpha 走 gateAlpha 雾态收敛；
    // 放在雾层下会被近门白雾/已探索薄雾洗掉，导致玩家贴门看不到木门。
    const depth = characterDepth(hingeY + leafHeight * 0.22, this.mapHeight);

    const glow = this.scene.add.graphics().setDepth(depth - 2);
    const frame = this.scene.add.graphics().setDepth(depth - 1);
    this.drawGateFrame(frame, centerX, hingeY, opening, thickness);

    const leafLength = opening / 2;
    const hinges: readonly { x: number; left: boolean }[] = [
      { x: centerX - opening / 2, left: true },
      { x: centerX + opening / 2, left: false },
    ];
    const leaves: DoorLeaf[] = hinges.map((h) => {
      const container = this.scene.add.container(h.x, hingeY).setDepth(depth);
      const image = this.scene.add
        .image(0, 0, KUNNING_GATE_LEAF_TEXTURE)
        .setOrigin(h.left ? 0 : 1, 0.5)
        .setDisplaySize(leafLength, leafHeight);
      if (!h.left) image.setFlipX(true);
      container.add(image);
      return { container, image, left: h.left };
    });

    return {
      x: centerX,
      y: hingeY,
      hingeY,
      tileW: opening,
      tileH: leafHeight,
      cellKeys: tileKeysOf(cells),
      frame,
      leaves,
      glow,
      open: 0,
      target: 0,
      speed: kind === 'inner' ? 1 / 1300 : 1 / 950,
      alphaBase: 1,
    };
  }

  private drawGateFrame(
    g: Phaser.GameObjects.Graphics,
    centerX: number,
    y: number,
    opening: number,
    thickness: number,
  ): void {
    const drawPier = (x: number): void => {
      const w = Math.max(28, thickness * 0.78);
      const h = Math.max(40, thickness * 1.35);
      g.fillStyle(CINING_PUZZLE_COLORS.shadow, 0.28);
      g.fillRoundedRect(x - w / 2 + 2, y - h / 2 + 4, w, h, 6);
      g.fillStyle(CINING_PUZZLE_COLORS.stoneDeep, 1);
      g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 5);
      g.fillStyle(CINING_PUZZLE_COLORS.stone, 1);
      g.fillRoundedRect(x - w / 2 + 2, y - h / 2 + 1, w - 4, h - 5, 4);
      g.fillStyle(CINING_PUZZLE_COLORS.stoneLight, 1);
      g.fillRoundedRect(x - w / 2 + 5, y - h / 2 + 4, w - 10, h - 11, 3);
      g.lineStyle(2, CINING_PUZZLE_COLORS.stoneHigh, 0.78);
      g.strokeRoundedRect(x - w / 2 + 5, y - h / 2 + 4, w - 10, h - 11, 3);
      // 柱头菱形铜方钉
      g.fillStyle(CINING_PUZZLE_COLORS.bronzeDeep, 0.85);
      g.fillTriangle(x, y - 5, x + 5, y, x, y + 5);
      g.fillTriangle(x, y - 5, x - 5, y, x, y + 5);
      g.fillStyle(CINING_PUZZLE_COLORS.gold, 0.96);
      g.fillTriangle(x, y - 2.4, x + 2.4, y, x, y + 2.4);
      g.fillTriangle(x, y - 2.4, x - 2.4, y, x, y + 2.4);
    };
    drawPier(centerX - opening / 2);
    drawPier(centerX + opening / 2);
    // 白石门槛石枕（不横贯挡门洞观感）
    g.fillStyle(CINING_PUZZLE_COLORS.stoneDark, 0.96);
    g.fillRoundedRect(centerX - opening / 2 + 10, y - 5, opening - 20, 10, 4);
    g.fillStyle(CINING_PUZZLE_COLORS.stoneLight, 0.95);
    g.fillRoundedRect(centerX - opening / 2 + 14, y - 2.5, opening - 28, 5, 2.5);
  }

  private syncDoorsFromState(instant: boolean): void {
    const innerOpen = areKunningLionsAligned(this.ctx.state.lions);
    const yangxinOpen = this.ctx.state.completed === true;
    if (instant) {
      this.innerGate.open = innerOpen ? 1 : 0;
      this.innerGate.target = this.innerGate.open;
      this.yangxinGate.open = yangxinOpen ? 1 : 0;
      this.yangxinGate.target = this.yangxinGate.open;
    } else {
      this.innerGate.target = innerOpen ? 1 : 0;
      this.yangxinGate.target = yangxinOpen ? 1 : 0;
    }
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
      playSfx(this.scene, KUNNING_ASSET_KEYS.sfx.waterChime, { volume: 0.16, rate: 0.62 });
      return;
    }
    const entry = this.lions[index];
    if (entry) {
      const nextDir = kunningLionDirection(this.ctx.state.lions, index);
      entry.visual.rotateTo(nextDir, result.aligned, this.ctx.reduced);
    }
    this.lionTurnCount += 1;
    this.ctx.changed();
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
    if (result.solved) this.syncDoorsFromState(false);
  }

  private changedToSolved(): void {
    this.syncDoorsFromState(false);
    this.poolRevealed = true;
    this.clueRevealed = true;
  }

  // ------------------------------------------------------------------ 演出入口
  /** 4-B 水脉贯通：四渠入池水花与莲池暖光一齐亮起（由 `water-converge` cue 调用）。 */
  playWaterConverge(): void {
    this.waterConvergedFlag = true;
    this.pulseBoost = 1;
    if (!this.ctx.reduced) this.scene.cameras.main.shake(360, 0.0022);
    // 四个入池口一齐溅起白水花与暖金珠点。
    for (let i = 0; i < this.waterLayout.spillPaths.length; i += 1) {
      const path = this.waterLayout.spillPaths[i]!;
      const end = path[path.length - 1] ?? this.waterLayout.bowls[i]!;
      this.burst(end.x, end.y, this.ctx.reduced ? 4 : 14, 0xdff6f3, 120, 0.95);
      this.burst(end.x, end.y, this.ctx.reduced ? 3 : 10, 0xffe4a3, 95, 1.1);
    }
    playSfx(this.scene, KUNNING_ASSET_KEYS.sfx.heartForm, { volume: 0.72 });
  }

  /** @deprecated 旧爱心水弧名兼容别名，统一走 `playWaterConverge`。 */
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
    this.burst(
      this.innerGate.x,
      this.innerGate.y - this.tile * 0.3,
      this.ctx.reduced ? 6 : 16,
      0xfff2c4,
      150,
      0.9,
    );
    if (!this.ctx.reduced) this.scene.cameras.main.shake(160, 0.003);
  }

  /** 4-B 心防碎裂：光膜化作金粉消散。 */
  shatterBarrier(): void {
    this.soulVisible = true;
    this.barrierRipple = 1;
    this.barrierFlash = 1;
    this.burst(this.innerGate.x, this.innerGate.y - this.tile * 0.3, this.ctx.reduced ? 10 : 42, 0xffe1a6, 230, 1.25);
    this.burst(this.innerGate.x, this.innerGate.y - this.tile * 0.3, this.ctx.reduced ? 4 : 18, 0xcfefff, 170, 0.95);
    if (!this.ctx.reduced) this.scene.cameras.main.shake(300, 0.004);
    else this.scene.cameras.main.flash(60, 255, 240, 200);
    playSfx(this.scene, KUNNING_ASSET_KEYS.sfx.barrierShatter, { volume: 0.72 });
    this.barrier.setVisible(false);
  }

  /** 4-B 正殿朱门缓缓向内敞开。 */
  openInnerGate(animate = true): void {
    if (animate && !this.ctx.reduced) this.innerGate.target = 1;
    else {
      this.innerGate.open = 1;
      this.innerGate.target = 1;
    }
    playSfx(this.scene, KUNNING_ASSET_KEYS.sfx.gateOpen, { volume: 0.66 });
  }

  /** 6-A 偏门金色光带铺展、门扇开启。 */
  openYangxinGate(): void {
    if (this.ctx.reduced) {
      this.yangxinGate.open = 1;
      this.yangxinGate.target = 1;
    } else {
      this.yangxinGate.target = 1;
    }
    this.burst(this.yangxinGate.x, this.yangxinGate.y, this.ctx.reduced ? 8 : 26, 0xffe2a8, 190, 1.0);
    playSfx(this.scene, KUNNING_ASSET_KEYS.sfx.gateOpen, { volume: 0.6, rate: 0.88 });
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
        size: 3 + (i % 4),
        color,
      });
    }
    if (this.particles.length > 180) this.particles.splice(0, this.particles.length - 180);
  }

  private lionSignature(): string {
    return this.ctx.state.lions.slice(0, KUNNING_LION_COUNT).join('');
  }

  private syncLionsFromState(): void {
    const sig = this.lionSignature();
    if (sig === this.lastLionSignature) return;
    this.lastLionSignature = sig;
    for (const entry of this.lions) {
      const dir = kunningLionDirection(this.ctx.state.lions, entry.index);
      const aligned = isKunningLionAligned(this.ctx.state.lions, entry.index);
      entry.visual.setState(dir, aligned);
    }
    this.syncDoorsFromState(true);
    if (this.aligned) {
      this.waterConvergedFlag = true;
      this.poolRevealed = true;
      this.soulVisible = true;
    } else if (!this.waterConvergedFlag) {
      this.soulVisible = false;
    }
  }

  // ------------------------------------------------------------------ 帧循环
  update(dtMs: number): void {
    if (this.destroyed) return;
    this.syncLionsFromState();
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, 120) : 0;
    this.syncGateReveal();

    for (const lion of this.lionVisuals) lion.update(dt, this.ctx.reduced);
    this.waterways.syncLions(this.lionVisuals);
    this.waterways.update(dt, this.ctx.reduced);

    this.drawSpillWater();
    this.drawBarrier();
    this.drawPoolGlow();
    this.syncGatesVisual(dt);
    this.updateParticles(dt);
    if (dt <= 0 || this.ctx.isWorldPaused()) return;
    this.time += dt;
    if (this.barrierRipple > 0) this.barrierRipple = Math.max(0, this.barrierRipple - dt / 520);
    if (this.barrierFlash > 0) this.barrierFlash = Math.max(0, this.barrierFlash - dt / 240);
    if (this.pulseBoost > 0) this.pulseBoost = Math.max(0, this.pulseBoost - dt / 900);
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
      const feet = this.ctx.player?.position;
      if (feet) {
        const c = tileCenter(this.ctx.room, KUNNING_POINTS.innerGate[0], KUNNING_POINTS.innerGate[1]);
        if (distance(feet, c) <= 4.2 * this.tile && hasLineOfSight(this.ctx.room, feet, c)) full = true;
      }
    }
    this.gateReveal = full ? 'full' : explored ? 'explored' : 'hidden';
  }

  // ------------------------------------------------------------------ 导水沟与入池水花
  private drawSpillStone(): void {
    const g = this.spillStone;
    g.clear();
    for (const path of this.waterLayout.spillPaths) {
      for (let i = 1; i < path.length; i += 1) {
        const a = path[i - 1]!;
        const b = path[i]!;
        g.lineStyle(19, CINING_PUZZLE_COLORS.stoneDeep, 0.88);
        g.lineBetween(a.x, a.y, b.x, b.y);
        g.lineStyle(15, CINING_PUZZLE_COLORS.stoneLight, 1);
        g.lineBetween(a.x, a.y, b.x, b.y);
        g.lineStyle(9, CINING_PUZZLE_COLORS.stoneDark, 0.94);
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
      // 转角圆润衔接
      for (const p of path) {
        g.fillStyle(CINING_PUZZLE_COLORS.stoneLight, 1);
        g.fillCircle(p.x, p.y, 7.5);
        g.fillStyle(CINING_PUZZLE_COLORS.stoneDark, 0.94);
        g.fillCircle(p.x, p.y, 4.5);
      }
    }
  }

  private drawSpillWater(): void {
    const g = this.spillWater;
    g.clear();
    const reduced = this.ctx.reduced;
    const flowingFlags = this.lionVisuals.map((lion) => lion.flowing);
    let anyFlowing = false;
    for (let i = 0; i < this.waterLayout.spillPaths.length; i += 1) {
      if (!flowingFlags[i] && !this.waterConvergedFlag) continue;
      anyFlowing = true;
      const path = this.waterLayout.spillPaths[i]!;
      for (let j = 1; j < path.length; j += 1) {
        const a = path[j - 1]!;
        const b = path[j]!;
        g.lineStyle(7, CINING_PUZZLE_COLORS.water, 0.95);
        g.lineBetween(a.x, a.y, b.x, b.y);
        g.lineStyle(2.5, CINING_PUZZLE_COLORS.waterLight, 0.9);
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
      if (!reduced) {
        for (let k = 0; k < 4; k += 1) {
          const t = (this.time * 0.00075 + i * 0.19 + k * 0.25) % 1;
          const p = samplePolyline(path, t);
          g.fillStyle(CINING_PUZZLE_COLORS.waterFoam, 0.86);
          g.fillCircle(p.x, p.y, 3);
        }
      }
      // 入池口水花圈：细白同心涟漪扩散，绝不画爱心
      const end = path[path.length - 1]!;
      for (let r = 0; r < (reduced ? 2 : 3); r += 1) {
        const t = reduced ? (r + 1) / 3 : (this.time * 0.0009 + r / 3 + i * 0.13) % 1;
        const radius = 6 + t * 26;
        g.lineStyle(2, CINING_PUZZLE_COLORS.waterFoam, (1 - t) * 0.72);
        g.strokeEllipse(end.x, end.y, radius * 2, radius * 1.1);
      }
      if (!reduced && Math.floor(this.time / 180 + i * 2) % 2 === 0) {
        g.fillStyle(0xffffff, 0.55);
        g.fillCircle(end.x - 3, end.y - 2, 2.2);
        g.fillCircle(end.x + 4, end.y + 2, 1.8);
      }
    }
    g.setVisible(anyFlowing || this.waterConvergedFlag);
  }

  /** 莲池水面柔和暖金微光（得到线索后提示「水归莲池」，全解后波光满池；无爱心形状）。 */
  private drawPoolGlow(): void {
    const g = this.poolGlow;
    g.clear();
    if (!this.clueRevealed) {
      g.setVisible(false);
      return;
    }
    g.setVisible(true);
    const alpha = this.poolRevealed ? 0.6 : 0.3;
    const reduced = this.ctx.reduced;
    for (let r = 0; r < this.waterLayout.pondRects.length; r += 1) {
      const rect = this.waterLayout.pondRects[r]!;
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      const pulse = reduced ? 0.85 : 0.72 + 0.28 * Math.sin(this.time * 0.0026 + r * 1.7);
      if (this.aligned || this.waterConvergedFlag) {
        // 全解：池面暖金柔光与多层水波同心纹（椭圆水波，铺在池水上）。
        g.fillStyle(0xffe3a1, (0.06 + this.pulseBoost * 0.06) * pulse);
        g.fillEllipse(cx, cy, rect.width * 0.95, rect.height * 0.95);
        for (let k = 0; k < 3; k += 1) {
          const t = reduced ? (k + 1) / 4 : (this.time * 0.00035 + k / 3 + r * 0.2) % 1;
          g.lineStyle(2, 0xffe9b8, (1 - t) * 0.32 * alpha);
          g.strokeEllipse(cx, cy, rect.width * (0.25 + t * 0.65), rect.height * (0.2 + t * 0.68));
        }
      } else {
        // 未解：靠近莲池的入水方向有淡淡的金色涟漪提示圈，只做视觉引导、不画符号答案。
        for (let k = 0; k < 2; k += 1) {
          const ox = (k === 0 ? -0.22 : 0.24) * rect.width;
          const oy = (k === 0 ? 0.24 : -0.2) * rect.height;
          const t = reduced ? 0.5 : (this.time * 0.00042 + k * 0.5 + r * 0.25) % 1;
          g.lineStyle(2, 0xffe2a0, (1 - t) * 0.26 * alpha * pulse);
          g.strokeEllipse(cx + ox, cy + oy, 30 + t * 70, 14 + t * 34);
        }
      }
    }
  }

  /** 门洞竖立的拱形冷金心防光膜（贴在门扇前方，像一面竖直屏障而不是地上椭圆）。 */
  private drawBarrier(): void {
    const g = this.barrier;
    g.clear();
    if (this.barrierVisible === false) {
      g.setVisible(false);
      return;
    }
    const x = this.innerGate.x;
    const w = this.innerGate.tileW * 0.94;
    const h = this.innerGate.tileH * 0.9;
    const topY = this.innerGate.hingeY - h / 2;
    const revealAlpha = this.gateReveal === 'full' ? 1 : 0.4;
    const pulse = this.ctx.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(this.time * 0.0032);
    const flash = this.barrierFlash;
    const ripple = this.barrierRipple;
    g.setVisible(true);

    // 竖向半透明冷金幕帘（分带填充模拟渐变柔光，避免死黑/死蓝大色块）
    for (let band = 0; band < 6; band += 1) {
      const k = band / 6;
      const bandH = h / 6;
      const by = topY + band * bandH;
      const inset = (band === 0 ? 18 : band === 1 ? 8 : 0) * (w / 460);
      const alpha = (0.07 + 0.06 * Math.sin(k * Math.PI) + pulse * 0.025 + flash * 0.16) * revealAlpha;
      g.fillStyle(0xcfeaf2, alpha);
      g.fillRoundedRect(x - w / 2 + inset, by, w - inset * 2, bandH + 2, band === 0 ? 28 : 4);
    }
    // 外轮廓金线 + 内圈冷青细线（圆角竖匾形光幕）
    g.lineStyle(3.5, 0xf2d28b, (0.55 + pulse * 0.2 + flash * 0.25) * revealAlpha);
    g.strokeRoundedRect(x - w / 2, topY, w, h, 44);
    g.lineStyle(1.8, 0xdff6ff, (0.45 + pulse * 0.2) * revealAlpha);
    g.strokeRoundedRect(x - w / 2 + 12, topY + 12, w - 24, h - 24, 36);

    // 中央心防印结：菱形金印 + 上下细线（符号感，不是爱心也不是文字）
    const cy = topY + h * 0.5;
    const r = 24 + pulse * 3;
    g.lineStyle(2.4, 0xffe3a6, (0.72 + flash * 0.2) * revealAlpha);
    g.beginPath();
    g.moveTo(x, cy - r);
    g.lineTo(x + r, cy);
    g.lineTo(x, cy + r);
    g.lineTo(x - r, cy);
    g.closePath();
    g.strokePath();
    g.fillStyle(0xffe3a6, 0.18 * revealAlpha);
    g.fillCircle(x, cy, r * 0.42);
    g.lineStyle(1.8, 0xffe3a6, 0.4 * revealAlpha);
    g.lineBetween(x - w * 0.34, cy, x - r - 14, cy);
    g.lineBetween(x + r + 14, cy, x + w * 0.34, cy);

    // 弹退/刺膜扩散波纹（沿竖幕横向与竖向同扩的圆角波环）
    if (ripple > 0) {
      const rK = 1 - ripple;
      g.lineStyle(4, 0xfff0c8, rK * 0.82 * revealAlpha);
      g.strokeRoundedRect(
        x - w / 2 - rK * 42,
        topY - rK * 18,
        w + rK * 84,
        h + rK * 36,
        44 + rK * 20,
      );
    }
  }

  private syncGatesVisual(dt: number): void {
    for (const gate of [this.innerGate, this.yangxinGate]) {
      if (gate.open !== gate.target) {
        const step = gate.speed * dt;
        if (gate.open < gate.target) gate.open = Math.min(gate.target, gate.open + step);
        else gate.open = Math.max(gate.target, gate.open - step);
      }
      const eased = easeOutCubic(gate.open);
      for (const leaf of gate.leaves) {
        // 绕左右门轴收拢：关闭填满门洞，开启时门扇宽度按 cos 投影压窄成门梃旁的一条边。
        leaf.container.setScale(Math.max(0.07, 1 - eased * 0.93), 1);
      }
      const reveal = this.gateAlpha(gate.cellKeys);
      for (const leaf of gate.leaves) {
        leaf.container.setAlpha(reveal).setVisible(reveal > 0.02);
      }
      gate.frame.setAlpha(reveal).setVisible(reveal > 0.02);
      gate.glow.clear();
      if (reveal > 0.02 && eased > 0.02) {
        gate.glow.setDepth(characterDepth(gate.hingeY + gate.tileH * 0.22, this.mapHeight) - 4);
        gate.glow.fillStyle(0xffd98e, 0.22 * eased * reveal);
        gate.glow.fillRoundedRect(
          gate.x - gate.tileW * 0.44,
          gate.hingeY - gate.tileH * 0.44,
          gate.tileW * 0.88,
          gate.tileH * 0.88,
          16,
        );
        gate.glow.fillStyle(0xffd98e, 0.20 * eased * reveal);
        gate.glow.fillEllipse(gate.x, gate.hingeY + gate.tileH * 0.28, gate.tileW * 0.8, gate.tileH * 0.34);
      }
      gate.glow.setVisible(reveal > 0.02 && eased > 0.02);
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
    const feet = this.ctx.player?.position;
    if (feet) {
      for (const cell of cells) {
        const [c, r] = cell.split(',').map((n) => Number(n));
        const center = tileCenter(this.ctx.room, c ?? 32, r ?? 20);
        if (distance(feet, center) <= 4.6 * this.tile && hasLineOfSight(this.ctx.room, feet, center)) return 1;
      }
    }
    return explored ? 0.55 : 0;
  }

  private updateParticles(dt: number): void {
    const g = this.fxGraphics;
    g.clear();
    if (!this.particles.length) return;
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
      g.fillStyle(p.color, a * 0.9);
      g.fillCircle(p.x, p.y, p.size * (0.5 + a * 0.5));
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
      soulBroken: this.soulVisible,
      innerGateOpen: Math.round(this.innerGate.open * 100) / 100,
      yangxinGateOpen: Math.round(this.yangxinGate.open * 100) / 100,
      particles: this.particles.length,
      lionVisualScale: KUNNING_LION_VISUAL_SCALE,
      initial: [...KUNNING_LION_INITIAL],
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const entry of this.lions) entry.visual.destroy();
    this.lions.length = 0;
    this.lionVisuals.length = 0;
    this.waterways.destroy();
    this.spillStone.destroy();
    this.spillWater.destroy();
    this.fxGraphics.destroy();
    this.barrier.destroy();
    this.poolGlow.destroy();
    for (const gate of [this.innerGate, this.yangxinGate]) {
      for (const leaf of gate.leaves) leaf.container.destroy(true);
      gate.frame.destroy();
      gate.glow.destroy();
    }
  }
}

function distance(a: MapPoint, b: MapPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
