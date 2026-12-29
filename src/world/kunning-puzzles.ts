import Phaser from 'phaser';
import { KUNNING_ASSET_KEYS } from '../assets/keys';
import { audioDirector } from '../audio/audio-director';
import {
  KUNNING_LION_ORDER,
  KUNNING_LION_TARGET,
  areKunningLionsAligned,
  isKunningLionAligned,
  kunningLionAlignedCount,
  kunningLionDirection,
  rotateKunningLion,
  type KunningDirection,
} from '../map/core/kunning-puzzle';
import { distance, tileCenter } from '../map/core/room';
import { hasLineOfSight } from '../map/core/vision';
import { KUNNING_GATES, KUNNING_POINTS } from '../map/rooms/ch01-kunning';
import { LAYERS, characterDepth } from '../render/layers';
import { KUNNING_ACTIONS, KUNNING_NOTICES } from '../story/kunning-text';
import type { MapPoint } from '../map/types';
import type { KunningAction, KunningContext } from './kunning-context';
import {
  KUNNING_HEART_HEIGHT_TILES,
  KUNNING_HEART_WIDTH_TILES,
  KUNNING_LION_VISUAL_SCALE,
  kunningHeartArcControl,
  kunningHeartOutline,
  kunningHeartSegment,
  kunningHeartTarget,
  kunningQuadraticPoints,
  type KunningHeartPoint,
} from './kunning-heart';

/** 与石狮/泉池的交互半径（格）。 */
export const KUNNING_LION_REACH_TILES = 2.2;
/** 4-A 触发：靠近泉池或任一石狮（格）。 */
export const KUNNING_POOL_REACH_TILES = 2.5;
/** 正殿内门接近半径（格）：2-B / Boss 触发。 */
export const KUNNING_INNER_GATE_REACH_TILES = 2.2;
/** 石狮顺转 90° 动画时长（ms）。 */
export const KUNNING_LION_TURN_MS = 420;

const TURN_MS = KUNNING_LION_TURN_MS;
const TWO_PI = Math.PI * 2;

interface LionVisual {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  /** 当前朝向 0 北 / 1 东 / 2 南 / 3 西（动画落点）。 */
  direction: KunningDirection;
  /** 当前绘制角度（弧度；东 = 0，顺时针为正）。 */
  angle: number;
  fromAngle: number;
  toAngle: number;
  elapsed: number;
  duration: number;
  aligned: boolean;
  readonly container: Phaser.GameObjects.Container;
  readonly base: Phaser.GameObjects.Graphics;
  readonly body: Phaser.GameObjects.Container;
  readonly ring: Phaser.GameObjects.Graphics;
  readonly mouthLocal: MapPoint;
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

interface DoorLeaf {
  readonly container: Phaser.GameObjects.Container;
  readonly homeX: number;
  readonly dir: -1 | 1;
}

interface GateVisual {
  readonly x: number;
  readonly y: number;
  readonly tileW: number;
  readonly tileH: number;
  readonly cellKeys: readonly string[];
  readonly leaves: readonly DoorLeaf[];
  readonly glow: Phaser.GameObjects.Graphics;
  open: number;
  target: number;
  speed: number;
  alphaBase: number;
}

function tileKeysOf(cells: readonly (readonly [number, number])[]): string[] {
  return cells.map(([c, r]) => `${c},${r}`);
}

function angleForDirection(direction: number): number {
  // 画的是「头朝东」的石狮：东 = 0，顺时针 +90° → 南，西，北。
  return ((direction - 1) * Math.PI) / 2;
}

function clockwiseTarget(from: number, direction: number): number {
  const base = angleForDirection(direction);
  let target = base;
  while (target <= from + 0.0001) target += Math.PI / 2;
  return target;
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
 * 坤宁宫六狮泉池机关（视觉 + 交互 + 演出入口）。
 *
 * - 石狮：程序化青石坐狮（4 朝向，顺时针 90°/420ms，reduced 瞬时落位）；
 * - 水弧：每尊狮口方向持续可见（未对齐冷青散碎，对齐后暖银/淡金）；全对齐合拢成爱心水心；
 * - 心防：正殿内门冷金/青白光膜；未对齐靠近弹退；对齐后 `shatterBarrier()` 碎裂；
 * - 朱门/偏门：门扇由本模块画（门格像素底图只画门槛石），全解/通关时开启动画；
 * - 状态唯一真值仍是 `ctx.state.lions` + `rotateKunningLion()`，本模块不另存一份进度。
 */
export class KunningPuzzles {
  private readonly ctx: KunningContext;
  private readonly scene: Phaser.Scene;
  private readonly tile: number;
  private readonly mapHeight: number;
  private readonly lions: LionVisual[] = [];
  private readonly arcs: Phaser.GameObjects.Graphics;
  private readonly fxGraphics: Phaser.GameObjects.Graphics;
  private readonly barrier: Phaser.GameObjects.Graphics;
  private readonly poolGlow: Phaser.GameObjects.Graphics;
  private readonly particles: Particle[] = [];
  private readonly innerGate: GateVisual;
  private readonly yangxinGate: GateVisual;
  private time = 0;
  private fxAcc = 0;
  private destroyed = false;
  private clueRevealed = false;
  private poolRevealed = false;
  private heartFormed = false;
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

    // 泉池底图淡金水痕（得到手谕后显示，4-A 后更亮）。
    this.poolGlow = this.scene.add.graphics().setDepth(LAYERS.background + 6);

    // 六尊石狮。
    const lions = KUNNING_POINTS.lions;
    for (let index = 0; index < KUNNING_LION_ORDER.length; index += 1) {
      const at = lions[index] ?? KUNNING_POINTS.frontPoolCenter;
      const center = tileCenter(ctx.room, at[0], at[1]);
      const x = center.x;
      const y = center.y + this.tile * 0.18;
      const direction = kunningLionDirection(ctx.state.lions, index);
      const angle = angleForDirection(direction);
      const container = this.scene.add.container(x, y);
      const base = this.scene.add.graphics();
      this.drawLionBase(base);
      const body = this.scene.add.container(0, -4);
      const bodyGraphics = this.scene.add.graphics();
      this.drawLionBody(bodyGraphics);
      body.add(bodyGraphics);
      const ring = this.scene.add.graphics();
      container.add([base, ring, body]);
      // 六狮观感放大到 ~1.22 格宽（更易看清朝向/交互）；碰撞、点位与交互半径不变。
      container.setScale(KUNNING_LION_VISUAL_SCALE);
      container.setDepth(characterDepth(y + 18, this.mapHeight));
      this.lions.push({
        index,
        x,
        y,
        direction,
        angle,
        fromAngle: angle,
        toAngle: angle,
        elapsed: TURN_MS,
        duration: TURN_MS,
        aligned: isKunningLionAligned(ctx.state.lions, index),
        container,
        base,
        body,
        ring,
        mouthLocal: { x: 42, y: -58 },
      });
    }

    // 水弧与心形。
    this.arcs = this.scene.add.graphics().setDepth(LAYERS.props + 20);
    // 金粉/火星/水花粒子。
    this.fxGraphics = this.scene.add.graphics().setDepth(LAYERS.effects);
    // 心防光膜（与内门同纵深带；靠 gateReveal 做雾态）。
    this.barrier = this.scene.add.graphics().setDepth(characterDepth(23 * this.tile, this.mapHeight) + 2);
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
    return !this.aligned && this.gateReveal !== 'hidden';
  }

  get heartVisible(): boolean {
    return this.aligned || this.heartFormed;
  }

  get lionsSettled(): boolean {
    return this.lions.every((lion) => lion.elapsed >= lion.duration);
  }

  get alignedCount(): number {
    return kunningLionAlignedCount(this.ctx.state.lions);
  }

  // ------------------------------------------------------------------ 构造绘制
  private drawLionBase(g: Phaser.GameObjects.Graphics): void {
    // 莲瓣石座（不随狮身转，避免底座跟着转得歪斜）。
    g.fillStyle(0x2b3238, 0.32);
    g.fillEllipse(0, 4, 92, 28);
    g.fillStyle(0x8b8475, 1);
    g.fillEllipse(0, -2, 82, 26);
    g.fillStyle(0xa39b88, 1);
    g.fillEllipse(0, -7, 72, 20);
    g.lineStyle(2, 0x5f584c, 0.8);
    g.strokeEllipse(0, -4, 78, 22);
    g.fillStyle(0x6f6a5d, 1);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * TWO_PI;
      g.fillEllipse(Math.cos(a) * 32, -4 + Math.sin(a) * 8, 16, 8);
    }
  }

  private drawLionBody(g: Phaser.GameObjects.Graphics): void {
    // 青石坐狮（头朝东/右）：臀后腿、胸腹、鬃毛、头口、前爪、尾。
    g.fillStyle(0x5a625f, 1);
    g.fillEllipse(-20, -24, 44, 34);
    g.fillStyle(0x6b746f, 1);
    g.fillEllipse(-6, -34, 48, 44);
    g.fillStyle(0x79837d, 1);
    g.fillEllipse(6, -58, 42, 40);
    g.fillStyle(0x566059, 1);
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * TWO_PI;
      g.fillCircle(4 + Math.cos(a) * 19, -58 + Math.sin(a) * 18, 8);
    }
    g.fillStyle(0x8e978f, 1);
    g.fillCircle(22, -62, 16);
    g.fillStyle(0x9ba59c, 1);
    g.fillEllipse(35, -58, 18, 13);
    g.fillStyle(0x3a4240, 1);
    g.fillCircle(27, -68, 3);
    g.fillCircle(40, -61, 2);
    // 双耳
    g.fillStyle(0x6b746f, 1);
    g.fillTriangle(10, -78, 18, -82, 16, -70);
    g.fillTriangle(26, -80, 34, -82, 30, -71);
    // 前腿/爪
    g.fillStyle(0x69726c, 1);
    g.fillRoundedRect(12, -34, 14, 26, 6);
    g.fillRoundedRect(28, -32, 13, 24, 6);
    // 尾
    g.lineStyle(6, 0x5a625f, 1);
    g.beginPath();
    g.moveTo(-32, -30);
    g.lineTo(-42, -46);
    g.lineTo(-36, -60);
    g.strokePath();
  }

  private buildGate(cells: readonly (readonly [number, number])[], kind: 'inner' | 'yangxin'): GateVisual {
    const tile = this.tile;
    const minC = Math.min(...cells.map(([c]) => c));
    const maxC = Math.max(...cells.map(([c]) => c));
    const minR = Math.min(...cells.map(([, r]) => r));
    const maxR = Math.max(...cells.map(([, r]) => r));
    const cols = maxC - minC + 1;
    const rows = maxR - minR + 1;
    const width = cols * tile;
    const height = rows * tile;
    const centerX = (minC + cols / 2) * tile;
    const centerY = (minR + rows / 2) * tile;
    const bottomY = (maxR + 1) * tile;
    const depth = characterDepth(bottomY, this.mapHeight);
    const glow = this.scene.add.graphics().setDepth(depth - 1);
    const half = width / 2;
    const leaves: DoorLeaf[] = [];
    for (const dir of [-1, 1] as const) {
      const container = this.scene.add.container(centerX + dir * (width / 4), centerY);
      const panel = this.scene.add.graphics();
      const leafW = half;
      const leafH = height;
      panel.fillStyle(kind === 'inner' ? 0x7a1f24 : 0x5f2a1f, 0.96);
      panel.fillRoundedRect(-leafW / 2, -leafH / 2, leafW, leafH, 6);
      panel.lineStyle(4, 0xc9a25a, 0.9);
      panel.strokeRoundedRect(-leafW / 2 + 4, -leafH / 2 + 4, leafW - 8, leafH - 8, 5);
      panel.lineStyle(2, 0x9a713a, 0.85);
      panel.lineBetween(-leafW / 2 + 12, 0, leafW / 2 - 12, 0);
      // 门钉
      const studRows = Math.max(2, Math.round(rows * 2));
      const studCols = Math.max(2, Math.round(cols / 2));
      for (let r = 0; r < studRows; r += 1) {
        for (let c = 0; c < studCols; c += 1) {
          const sx = -leafW / 2 + ((c + 0.5) / studCols) * leafW;
          const sy = -leafH / 2 + ((r + 0.5) / studRows) * leafH;
          panel.fillStyle(0xe7c477, 0.95);
          panel.fillCircle(sx, sy, Math.max(3, tile * 0.055));
        }
      }
      container.add(panel);
      container.setDepth(depth);
      leaves.push({ container, homeX: container.x, dir });
    }
    return {
      x: centerX,
      y: centerY,
      tileW: width,
      tileH: height,
      cellKeys: tileKeysOf(cells),
      leaves,
      glow,
      open: kind === 'inner' ? 0 : 0,
      target: 0,
      speed: kind === 'inner' ? 1 / 1300 : 1 / 900,
      alphaBase: 1,
    };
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

  /** 4-A 播放后 / 得到手谕：池底淡金水痕 + 石狮底座金圈显影。 */
  setClueRevealed(revealed: boolean): void {
    this.clueRevealed = revealed;
  }

  /** 4-A 播完：池底水痕更亮、石狮金圈常亮。 */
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

  nearestLion(feet: MapPoint): LionVisual | null {
    const reach = KUNNING_LION_REACH_TILES * this.tile;
    let best: LionVisual | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const lion of this.lions) {
      const d = distance(feet, { x: lion.x, y: lion.y });
      if (d > reach || d >= bestDistance) continue;
      const key = `${Math.floor(lion.x / this.tile)},${Math.floor(lion.y / this.tile)}`;
      const playerKey = `${Math.floor(feet.x / this.tile)},${Math.floor(feet.y / this.tile)}`;
      if (!this.ctx.visible.has(key) && key !== playerKey) continue;
      const losTarget = tileCenter(this.ctx.room, KUNNING_POINTS.lions[lion.index]?.[0] ?? 32, KUNNING_POINTS.lions[lion.index]?.[1] ?? 44);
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
    const at = { x: lion.x, y: lion.y - 18 };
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
    const lion = this.lions[index];
    if (lion) {
      const nextDir = kunningLionDirection(this.ctx.state.lions, index);
      this.animateLion(lion, nextDir, result.aligned);
    }
    this.lionTurnCount += 1;
    this.ctx.changed();
    playSfx(this.scene, KUNNING_ASSET_KEYS.sfx.waterChime, {
      volume: 0.55,
      rate: result.aligned ? 1.18 : 0.94,
    });
    if (result.solved) {
      this.heartFormed = true;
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
  /** 4-B 水心合拢（全解时由场景在 water-heart cue 调用）。 */
  playHeartForm(): void {
    this.heartFormed = true;
    this.pulseBoost = 1;
    if (!this.ctx.reduced) this.scene.cameras.main.shake(420, 0.0025);
    this.burst(this.innerGate.x, this.innerGate.y + this.tile, 18, 0xffd6de, 160, 1.1);
    playSfx(this.scene, KUNNING_ASSET_KEYS.sfx.heartForm, { volume: 0.72 });
  }

  /** 2-B 弹退：光膜荡开波纹 + 镜头轻震（reduced 只闪膜）。 */
  playBarrierBounce(): void {
    this.barrierRipple = 1;
    this.barrierBounceCount += 1;
    if (!this.ctx.reduced) this.scene.cameras.main.shake(180, 0.003);
    else this.barrierFlash = Math.max(this.barrierFlash, 0.6);
  }

  /** 2-B「解」刺膜：白光匕首 + 火星四溅 + 光膜波荡。 */
  playDaggerStrike(): void {
    this.daggerStrikeCount += 1;
    this.barrierRipple = 1;
    this.barrierFlash = 1;
    this.burst(
      this.innerGate.x,
      this.innerGate.y + this.tile * 0.3,
      this.ctx.reduced ? 6 : 16,
      0xfff2c4,
      150,
      0.9,
    );
    if (!this.ctx.reduced) this.scene.cameras.main.shake(160, 0.003);
  }

  /** 4-B 心防碎裂：光膜化作金粉消散。 */
  shatterBarrier(): void {
    if (this.aligned && !this.soulVisible) {
      // 已经碎了就只补金粉，不重复播大反馈。
    }
    this.soulVisible = true;
    this.barrierRipple = 1;
    this.barrierFlash = 1;
    this.burst(this.innerGate.x, this.innerGate.y, this.ctx.reduced ? 10 : 42, 0xffe1a6, 230, 1.25);
    this.burst(this.innerGate.x, this.innerGate.y, this.ctx.reduced ? 4 : 18, 0xcfefff, 170, 0.95);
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

  /** 6-A 偏门金色光带铺展、门扇左右推开。 */
  openYangxinGate(): void {
    if (this.ctx.reduced) {
      this.yangxinGate.open = 1;
      this.yangxinGate.target = 1;
    } else {
      this.yangxinGate.target = 1;
    }
    this.burst(this.yangxinGate.x, this.yangxinGate.y + this.tile * 0.5, this.ctx.reduced ? 8 : 26, 0xffe2a8, 190, 1.0);
    playSfx(this.scene, KUNNING_ASSET_KEYS.sfx.gateOpen, { volume: 0.6, rate: 0.88 });
  }

  private burst(x: number, y: number, count: number, color: number, speed: number, life: number): void {
    if (this.ctx.reduced) return;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * TWO_PI + (i % 3) * 0.35;
      const s = speed * (0.45 + ((i * 37) % 10) / 16);
      this.particles.push({
        x: x + Math.cos(a) * 24,
        y: y + Math.sin(a) * 16,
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

  // ------------------------------------------------------------------ 石狮动画
  private animateLion(lion: LionVisual, direction: KunningDirection, aligned: boolean): void {
    const nextAligned = aligned;
    if (this.ctx.reduced) {
      lion.direction = direction;
      lion.angle = angleForDirection(direction);
      lion.fromAngle = lion.angle;
      lion.toAngle = lion.angle;
      lion.elapsed = TURN_MS;
      lion.duration = TURN_MS;
      lion.aligned = nextAligned;
      return;
    }
    const target = clockwiseTarget(lion.angle, direction);
    lion.fromAngle = lion.angle;
    lion.toAngle = target;
    lion.elapsed = 0;
    lion.duration = TURN_MS;
    lion.direction = direction;
    lion.aligned = nextAligned;
  }

  private snapLion(lion: LionVisual, direction: KunningDirection, aligned: boolean): void {
    lion.direction = direction;
    lion.angle = angleForDirection(direction);
    lion.fromAngle = lion.angle;
    lion.toAngle = lion.angle;
    lion.elapsed = TURN_MS;
    lion.duration = TURN_MS;
    lion.aligned = aligned;
  }

  private lionSignature(): string {
    return this.ctx.state.lions.slice(0, 6).join('');
  }

  private syncLionsFromState(): void {
    const sig = this.lionSignature();
    if (sig === this.lastLionSignature) return;
    this.lastLionSignature = sig;
    for (const lion of this.lions) {
      const dir = kunningLionDirection(this.ctx.state.lions, lion.index);
      const aligned = isKunningLionAligned(this.ctx.state.lions, lion.index);
      if (lion.direction !== dir || lion.aligned !== aligned) this.snapLion(lion, dir, aligned);
    }
    this.syncDoorsFromState(true);
    if (this.aligned) {
      this.heartFormed = true;
      this.poolRevealed = true;
      this.soulVisible = true;
    } else {
      this.heartFormed = false;
      this.soulVisible = false;
    }
  }

  // ------------------------------------------------------------------ 帧循环
  update(dtMs: number): void {
    if (this.destroyed) return;
    this.syncLionsFromState();
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, 120) : 0;
    this.syncGateReveal();
    // 石狮转向动画与门扇（世界暂停时也收口到当前目标，不推进时间）。
    for (const lion of this.lions) {
      if (lion.elapsed < lion.duration) {
        lion.elapsed = Math.min(lion.duration, lion.elapsed + dt);
        const k = easeOutCubic(lion.elapsed / lion.duration);
        lion.angle = lion.fromAngle + (lion.toAngle - lion.fromAngle) * k;
      }
      lion.body.setRotation(lion.angle);
      this.drawLionRing(lion);
    }
    this.drawArcs();
    this.drawBarrier();
    this.drawPoolGlow();
    this.syncGatesVisual(dt);
    this.updateParticles(dt);
    if (dt <= 0 || this.ctx.isWorldPaused()) return;
    this.time += dt;
    if (this.barrierRipple > 0) this.barrierRipple = Math.max(0, this.barrierRipple - dt / 520);
    if (this.barrierFlash > 0) this.barrierFlash = Math.max(0, this.barrierFlash - dt / 240);
    if (this.pulseBoost > 0) this.pulseBoost = Math.max(0, this.pulseBoost - dt / 700);
    this.fxAcc += dt;
    if (this.fxAcc >= 60) {
      this.fxAcc %= 60;
      // 60ms 重绘已足够；保持与 drawArcs 同帧率。
    }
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
      // 站在门前（如 [32,23]）时门格常常不在 120° 视锥内：3 格内有视线也算全亮。
      const feet = this.ctx.player?.position;
      if (feet) {
        const c = tileCenter(this.ctx.room, KUNNING_POINTS.innerGate[0], KUNNING_POINTS.innerGate[1]);
        if (distance(feet, c) <= 4.2 * this.tile && hasLineOfSight(this.ctx.room, feet, c)) full = true;
      }
    }
    this.gateReveal = full ? 'full' : explored ? 'explored' : 'hidden';
  }

  private drawLionRing(lion: LionVisual): void {
    const g = lion.ring;
    g.clear();
    if (!this.clueRevealed && !this.aligned) return;
    const pulse = this.ctx.reduced ? 0.78 : 0.62 + 0.3 * Math.sin(this.time * 0.004 + lion.index * 1.1);
    const active = lion.aligned;
    const color = active ? 0xffe9b0 : 0xe8b75a;
    const alpha = (active ? 0.95 : 0.68) * Math.max(0.45, pulse);
    g.lineStyle(5, color, alpha * 0.28);
    g.strokeEllipse(0, -2, 104, 38);
    g.lineStyle(2.5, color, alpha);
    g.strokeEllipse(0, -2, 96, 32);
    if (this.poolRevealed || active) {
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * TWO_PI + (this.ctx.reduced ? 0 : this.time * 0.0009);
        g.fillStyle(0xfff3cf, alpha * 0.9);
        g.fillCircle(Math.cos(a) * 46, -2 + Math.sin(a) * 15, 3);
      }
    }
  }

  /** 世界坐标：狮口位置（随当前旋转角）。 */
  private mouthOf(lion: LionVisual): MapPoint {
    const lx = lion.mouthLocal.x * KUNNING_LION_VISUAL_SCALE;
    const ly = (lion.mouthLocal.y - 4) * KUNNING_LION_VISUAL_SCALE;
    const cos = Math.cos(lion.angle);
    const sin = Math.sin(lion.angle);
    return {
      x: lion.x + lx * cos - ly * sin,
      y: lion.y + lx * sin + ly * cos,
    };
  }

  private drawArcs(): void {
    const g = this.arcs;
    g.clear();
    const tile = this.tile;
    const center = tileCenter(this.ctx.room, KUNNING_POINTS.frontPoolCenter[0], KUNNING_POINTS.frontPoolCenter[1]);
    const cx = center.x;
    const cy = center.y;
    const solved = this.aligned;
    const reduced = this.ctx.reduced;
    // reduced：静态同心轮廓、不脉动；普通：柔脉动 + water-heart cue 的 pulseBoost 冲击。
    const heartPulse = reduced ? 1 : 1 + 0.035 * Math.sin(this.time * 0.005) + this.pulseBoost * 0.08;
    const baseAlpha = this.clueRevealed ? 1 : 0.45;
    const heartWorld = kunningHeartOutline(84).map((p) => ({
      x: cx + p.x * tile * heartPulse,
      y: cy + p.y * tile * heartPulse,
    }));

    if (solved) {
      // 池心心形柔光（大心形半透明底 + 内层亮心，白雾揭开后把整颗心从池面托起来）。
      const glowAlpha = reduced ? 0.17 : 0.14 + 0.05 * Math.sin(this.time * 0.004) + this.pulseBoost * 0.12;
      this.fillGlowPolygon(g, heartWorld, 0xff9fbd, glowAlpha * baseAlpha);
      const innerHeart = kunningHeartOutline(84).map((p) => ({
        x: cx + p.x * tile * heartPulse * 0.72,
        y: cy + p.y * tile * heartPulse * 0.72,
      }));
      this.fillGlowPolygon(g, innerHeart, 0xffdbe6, glowAlpha * 0.78 * baseAlpha);
    }

    for (const lion of this.lions) {
      const mouth = this.mouthOf(lion);
      if (lion.aligned) {
        // 正解石狮：水弧汇入心形轮廓对应接点（上排双瓣顶缘 / 中排左右外缘 / 下排心尖两侧）。
        const targetTiles = kunningHeartTarget(lion.index);
        const target = {
          x: cx + targetTiles.x * tile * heartPulse,
          y: cy + targetTiles.y * tile * heartPulse,
        };
        const mouthOff: KunningHeartPoint = { x: (mouth.x - cx) / tile, y: (mouth.y - cy) / tile };
        const controlOff = kunningHeartArcControl(mouthOff, targetTiles, 0.72);
        const control = {
          x: cx + controlOff.x * tile * heartPulse,
          y: cy + controlOff.y * tile * heartPulse,
        };
        const curve = kunningQuadraticPoints(mouth, control, target, solved ? 28 : 20);
        if (solved) {
          // 六狮全对齐：外发光（粉） + 中层（亮粉） + 内芯（暖白），粗线 24/13/5.5。
          this.strokeGlow(g, curve, [
            { color: 0xff6f9e, alpha: 0.24 * baseAlpha, width: 24 },
            { color: 0xffb8cc, alpha: 0.72 * baseAlpha, width: 13 },
            { color: 0xfff7ef, alpha: 0.98 * baseAlpha, width: 5.5 },
          ]);
          this.drawFlowDrops(g, mouth, control, target, 0xfff4fa, baseAlpha, lion.index);
        } else {
          // 单狮已对齐：暖金水弧 + 对应心形轮廓的一小段暖金提示（逐步把心形拼出来）。
          this.strokeGlow(g, curve, [
            { color: 0xffb45c, alpha: 0.24 * baseAlpha, width: 16 },
            { color: 0xffd58a, alpha: 0.75 * baseAlpha, width: 9 },
            { color: 0xfff7df, alpha: 0.95 * baseAlpha, width: 3.6 },
          ]);
          const segment = kunningHeartSegment(lion.index, 0.16, 11).map((p) => ({
            x: cx + p.x * tile * heartPulse,
            y: cy + p.y * tile * heartPulse,
          }));
          this.strokeGlow(g, segment, [
            { color: 0xffb45c, alpha: 0.16 * baseAlpha, width: 14 },
            { color: 0xffdf9e, alpha: 0.62 * baseAlpha, width: 6 },
            { color: 0xfff7df, alpha: 0.85 * baseAlpha, width: 2.6 },
          ]);
          this.drawFlowDrops(g, mouth, control, target, 0xffe6ae, baseAlpha, lion.index);
        }
      } else {
        // 错误朝向：冷青散碎水弧，沿当前朝向自喷（玩家能看清朝向）。
        const dir = { x: Math.cos(lion.angle), y: Math.sin(lion.angle) };
        const length = tile * (1.5 + (lion.index % 3) * 0.16);
        const control = { x: mouth.x + dir.x * length * 0.55, y: mouth.y + dir.y * length * 0.55 };
        const side = lion.index % 2 === 0 ? 1 : -1;
        const end = {
          x: mouth.x + dir.x * length + -dir.y * side * tile * 0.28,
          y: mouth.y + dir.y * length + dir.x * side * tile * 0.28 + tile * 0.32,
        };
        const curve = kunningQuadraticPoints(mouth, control, end, 18);
        this.strokeGlowDashed(g, curve, [
          { color: 0x4fc9ff, alpha: 0.22 * baseAlpha, width: 12 },
          { color: 0x8fe6ff, alpha: 0.72 * baseAlpha, width: 5 },
          { color: 0xd9f7ff, alpha: 0.9 * baseAlpha, width: 2.2 },
        ]);
        const drops = reduced ? [0.38, 0.72] : [0, 1, 2].map((k) => (this.time * 0.0016 + lion.index * 0.17 + k * 0.27) % 1);
        for (const t of drops) {
          const x = quadratic(mouth.x, control.x, end.x, t);
          const y = quadratic(mouth.y, control.y, end.y, t) + t * t * tile * 0.55;
          const a = reduced ? 0.55 : (1 - t) * 0.75;
          g.fillStyle(0x6fdcff, a * 0.26 * baseAlpha);
          g.fillCircle(x, y, 7 - t * 2);
          g.fillStyle(0xd4f6ff, a * baseAlpha);
          g.fillCircle(x, y, 3.2 - t * 1.4);
        }
      }
    }

    if (solved) {
      // 完整大心形轮廓：外发光 32 / 主亮线 17 / 暖白心线 8 / 金边 2.4，
      // 8.4×10.3 格居中覆盖泉池，六狮水弧在轮廓上汇合；reduced 只去掉脉动，轮廓照画。
      this.strokeGlow(g, heartWorld, [
        { color: 0xff6f9e, alpha: 0.22 * baseAlpha, width: 32 },
        { color: 0xffa9c4, alpha: 0.66 * baseAlpha, width: 17 },
        { color: 0xfff4f7, alpha: 0.99 * baseAlpha, width: 8 },
        { color: 0xffe7b0, alpha: 0.58 * baseAlpha, width: 2.4 },
      ]);
      this.drawHeartSparkles(g, cx, cy, tile, heartPulse, baseAlpha, reduced);
    }
  }

  /** 多遍发光描边：按层给 {color, alpha, width}，先外发光再亮芯。 */
  private fillGlowPolygon(
    g: Phaser.GameObjects.Graphics,
    points: readonly KunningHeartPoint[],
    color: number,
    alpha: number,
  ): void {
    if (points.length < 3 || alpha <= 0.002) return;
    g.fillStyle(color, Math.max(0, Math.min(1, alpha)));
    g.beginPath();
    g.moveTo(points[0]!.x, points[0]!.y);
    for (let i = 1; i < points.length; i += 1) g.lineTo(points[i]!.x, points[i]!.y);
    g.closePath();
    g.fillPath();
  }

  /** 多遍发光描边：按层给 {color, alpha, width}，先外发光再亮芯。 */
  private strokeGlow(
    g: Phaser.GameObjects.Graphics,
    points: readonly KunningHeartPoint[],
    layers: readonly { readonly color: number; readonly alpha: number; readonly width: number }[],
  ): void {
    if (points.length < 2) return;
    for (const layer of layers) {
      const alpha = Math.max(0, Math.min(1, layer.alpha));
      if (alpha <= 0.002) continue;
      g.lineStyle(layer.width, layer.color, alpha);
      g.beginPath();
      g.moveTo(points[0]!.x, points[0]!.y);
      for (let i = 1; i < points.length; i += 1) g.lineTo(points[i]!.x, points[i]!.y);
      g.strokePath();
    }
  }

  /** 错误朝向的散碎水弧：每 2 段亮 / 2 段断（保持青蓝残弧可辨认）。 */
  private strokeGlowDashed(
    g: Phaser.GameObjects.Graphics,
    points: readonly KunningHeartPoint[],
    layers: readonly { readonly color: number; readonly alpha: number; readonly width: number }[],
  ): void {
    if (points.length < 2) return;
    for (const layer of layers) {
      const alpha = Math.max(0, Math.min(1, layer.alpha));
      if (alpha <= 0.002) continue;
      g.lineStyle(layer.width, layer.color, alpha);
      for (let i = 0; i < points.length - 1; i += 4) {
        for (let j = 0; j < 2 && i + j < points.length - 1; j += 1) {
          const a = points[i + j]!;
          const b = points[i + j + 1]!;
          g.lineBetween(a.x, a.y, b.x, b.y);
        }
      }
    }
  }

  private drawFlowDrops(
    g: Phaser.GameObjects.Graphics,
    a: MapPoint,
    b: MapPoint,
    c: MapPoint,
    color: number,
    alpha: number,
    index: number,
  ): void {
    // reduced 也保留静态水滴（不闪不流）。
    const drops = this.ctx.reduced
      ? [0.36, 0.7]
      : [0, 1, 2, 3].map((k) => (this.time * 0.0012 + index * 0.17 + k * 0.27) % 1);
    for (const t of drops) {
      const x = quadratic(a.x, b.x, c.x, t);
      const y = quadratic(a.y, b.y, c.y, t);
      const aK = this.ctx.reduced ? 0.62 : Math.sin(Math.PI * t) * 0.95;
      g.fillStyle(color, aK * 0.24 * alpha);
      g.fillCircle(x, y, 9);
      g.fillStyle(color, aK * alpha);
      g.fillCircle(x, y, 4.2);
      g.fillStyle(0xffffff, aK * alpha * 0.85);
      g.fillCircle(x - 1.2, y - 1.2, 1.6);
    }
  }

  /** 心内漂浮光点/水滴（固定种子式分布，无随机；reduced 静态）。 */
  private drawHeartSparkles(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    tile: number,
    heartPulse: number,
    alpha: number,
    reduced: boolean,
  ): void {
    const outline = kunningHeartOutline(16);
    const count = reduced ? 10 : 14;
    for (let i = 0; i < count; i += 1) {
      const p = outline[i % outline.length] ?? { x: 0, y: 0 };
      const k = 0.24 + ((i * 37) % 52) / 100;
      const bob = reduced ? 0 : Math.sin(this.time * 0.003 + i * 1.7) * 0.16;
      const x = cx + p.x * tile * heartPulse * k;
      const y = cy + (p.y * k + 0.08 + bob) * tile * heartPulse;
      const tw = reduced ? 0.66 : 0.45 + 0.45 * Math.abs(Math.sin(this.time * 0.0024 + i * 0.9));
      const r = 2.4 + (i % 3) * 1.1;
      g.fillStyle(0xffb3cb, 0.26 * tw * alpha);
      g.fillCircle(x, y, r * 2.6);
      g.fillStyle(i % 3 === 0 ? 0xffe9b8 : 0xfff4fa, tw * alpha);
      g.fillCircle(x, y, r);
    }
    if (reduced) return;
    // 心尖上方缓缓上浮的水滴/心形光点（每只下排狮口各 3 颗）。
    for (const index of [4, 5]) {
      const lion = this.lions[index];
      if (!lion) continue;
      const mouth = this.mouthOf(lion);
      for (let k = 0; k < 3; k += 1) {
        const t = (this.time * 0.0007 + index * 0.21 + k * 0.33) % 1;
        const x = mouth.x + (index === 4 ? 1 : -1) * (tile * 0.5 + k * tile * 0.26);
        const y = mouth.y - t * tile * 2.1 + Math.sin(t * 6.2 + k) * tile * 0.14;
        const a = Math.sin(Math.PI * t) * 0.82 * alpha;
        g.fillStyle(0xff9fbd, a * 0.25);
        g.fillCircle(x, y, 10);
        g.fillStyle(0xffe3ec, a);
        g.fillCircle(x, y, 4.4 - t * 1.6);
      }
    }
  }

  private drawBarrier(): void {
    const g = this.barrier;
    g.clear();
    if (this.aligned || this.gateReveal === 'hidden') {
      g.setVisible(false);
      return;
    }
    const x = this.innerGate.x;
    const y = this.innerGate.y;
    const w = this.innerGate.tileW * 0.96;
    const h = this.innerGate.tileH * 1.08;
    const revealAlpha = this.gateReveal === 'full' ? 1 : 0.35;
    const pulse = this.ctx.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(this.time * 0.0032);
    const flash = this.barrierFlash;
    const ripple = this.barrierRipple;
    g.setVisible(true);
    // 外层冷金光晕。
    g.fillStyle(0xbfe8ff, (0.1 + pulse * 0.06 + flash * 0.22) * revealAlpha);
    g.fillEllipse(x, y, w * (1 + ripple * 0.16), h * (1 + ripple * 0.1));
    g.lineStyle(4, 0xffe2a0, (0.5 + pulse * 0.25 + flash * 0.3) * revealAlpha);
    g.strokeEllipse(x, y, w, h);
    g.lineStyle(2, 0xcdefff, (0.35 + pulse * 0.3) * revealAlpha);
    g.strokeEllipse(x, y, w * 0.84, h * 0.8);
    // 水波纹脉动：3 圈。
    for (let i = 0; i < 3; i += 1) {
      const t = this.ctx.reduced ? i / 3 : ((this.time * 0.00045 + i / 3) % 1);
      g.lineStyle(2, 0xe9f7ff, (1 - t) * 0.35 * revealAlpha);
      g.strokeEllipse(x, y, w * (0.35 + t * 0.62), h * (0.32 + t * 0.6));
    }
    // 弹退/刺膜扩散波。
    if (ripple > 0) {
      const r = 1 - ripple;
      g.lineStyle(4, 0xfff0c8, r * 0.85 * revealAlpha);
      g.strokeEllipse(x, y, w * (0.7 + r * 0.6), h * (0.7 + r * 0.5));
    }
  }

  private drawPoolGlow(): void {
    const g = this.poolGlow;
    g.clear();
    if (!this.clueRevealed) return;
    const center = tileCenter(this.ctx.room, KUNNING_POINTS.frontPoolCenter[0], KUNNING_POINTS.frontPoolCenter[1]);
    const cx = center.x;
    const cy = center.y;
    const tile = this.tile;
    const alpha = this.poolRevealed ? 0.62 : 0.3;
    const pulse = this.ctx.reduced ? 0.8 : 0.7 + 0.3 * Math.sin(this.time * 0.0028);
    // 池底淡金水痕：与正解心形同一条曲线（略缩小），4-A 显影后清晰可见。
    const hint = kunningHeartOutline(56).map((p) => ({
      x: cx + p.x * tile * 0.86,
      y: cy + p.y * tile * 0.86,
    }));
    this.strokeGlow(g, hint, [
      { color: 0xffd88a, alpha: alpha * 0.2 * pulse, width: 12 },
      { color: 0xffe0a0, alpha: alpha * 0.52 * pulse, width: 4.5 },
      { color: 0xfff2c4, alpha: alpha * 0.78 * pulse, width: 1.8 },
    ]);
    if (this.poolRevealed) {
      for (let i = 0; i < 9; i += 1) {
        const px = cx + (((i * 41) % 100) / 100 - 0.5) * tile * 8;
        const py = cy + (((i * 67) % 100) / 100 - 0.5) * tile * 8;
        const tw = this.ctx.reduced ? 0.6 : 0.4 + 0.5 * Math.abs(Math.sin(this.time * 0.002 + i));
        g.fillStyle(0xfff1c4, tw * 0.75);
        g.fillCircle(px, py, 2.4 + (i % 3));
      }
    }
  }

  private syncGatesVisual(dt: number): void {
    for (const gate of [this.innerGate, this.yangxinGate]) {
      if (gate.open !== gate.target) {
        const step = gate.speed * dt;
        if (gate.open < gate.target) gate.open = Math.min(gate.target, gate.open + step);
        else gate.open = Math.max(gate.target, gate.open - step);
      }
      const reveal = this.gateAlpha(gate.cellKeys);
      const eased = easeOutCubic(gate.open);
      const spread = gate.tileW * 0.52;
      for (const leaf of gate.leaves) {
        leaf.container.x = leaf.homeX + leaf.dir * spread * eased;
        leaf.container.setAlpha(reveal * (1 - eased * 0.55));
        leaf.container.setVisible(reveal > 0.02 && leaf.container.alpha > 0.02);
        leaf.container.setScale(1 - eased * 0.12, 1);
      }
      // 门开后的暖光（铺在门槛/门内）。
      gate.glow.clear();
      if (reveal > 0.02 && eased > 0.02) {
        gate.glow.setDepth(characterDepth((gate.y + gate.tileH / 2) + 1, this.mapHeight) - 0.5);
        gate.glow.fillStyle(0xffd98e, 0.3 * eased * reveal);
        gate.glow.fillRoundedRect(gate.x - gate.tileW * 0.42, gate.y - gate.tileH * 0.4, gate.tileW * 0.84, gate.tileH * 0.95, 12);
        gate.glow.fillStyle(0xfff0c2, 0.24 * eased * reveal);
        gate.glow.fillEllipse(gate.x, gate.y + gate.tileH * 0.28, gate.tileW * 0.9, gate.tileH * 0.62);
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
    // 门前几格有视线也算可见（视锥常不含正北门格）。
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
        p.y += p.vy * (dt / 1000) + 60 * (dt / 1000) * (dt / 1000);
        p.vy += 220 * (dt / 1000);
      }
    }
    for (const p of this.particles) {
      const a = Math.max(0, Math.min(1, p.life / p.maxLife));
      g.fillStyle(p.color, a * 0.9);
      g.fillCircle(p.x, p.y, p.size * (0.5 + a * 0.5));
    }
  }

  // ------------------------------------------------------------------ 调试
  debug(): unknown {
    return {
      aligned: this.aligned,
      count: this.alignedCount,
      lions: this.lions.map((lion) => ({
        index: lion.index,
        name: KUNNING_LION_ORDER[lion.index] ?? `lion${lion.index}`,
        direction: lion.direction,
        target: KUNNING_LION_TARGET[lion.index] ?? 0,
        aligned: isKunningLionAligned(this.ctx.state.lions, lion.index),
        settled: lion.elapsed >= lion.duration,
        angle: Math.round(lion.angle * 100) / 100,
      })),
      clue: this.ctx.state.edictClue === true,
      clueRevealed: this.clueRevealed,
      poolRevealed: this.poolRevealed,
      barrierVisible: this.barrierVisible,
      barrierBounces: this.barrierBounceCount,
      daggerStrikes: this.daggerStrikeCount,
      heartVisible: this.heartVisible,
      heartFormed: this.heartFormed,
      soulBroken: this.soulVisible,
      innerGateOpen: Math.round(this.innerGate.open * 100) / 100,
      yangxinGateOpen: Math.round(this.yangxinGate.open * 100) / 100,
      turnCount: this.lionTurnCount,
      particles: this.particles.length,
      lionVisualScale: KUNNING_LION_VISUAL_SCALE,
      heartWidthTiles: KUNNING_HEART_WIDTH_TILES,
      heartHeightTiles: KUNNING_HEART_HEIGHT_TILES,
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const lion of this.lions) lion.container.destroy(true);
    this.lions.length = 0;
    this.arcs.destroy();
    this.fxGraphics.destroy();
    this.barrier.destroy();
    this.poolGlow.destroy();
    for (const gate of [this.innerGate, this.yangxinGate]) {
      for (const leaf of gate.leaves) leaf.container.destroy(true);
      gate.glow.destroy();
    }
  }
}

function quadratic(a: number, b: number, c: number, t: number): number {
  const u = 1 - t;
  return u * u * a + 2 * u * t * b + t * t * c;
}
