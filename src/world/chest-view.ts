import type Phaser from 'phaser';
import { CH01_KITCHEN_ASSET_KEYS } from '../assets/keys';
import { ciningSfx } from '../audio/cining-sound';
import type { ChestReward } from '../rpg/chest-rewards';
import { getExplorePickup } from '../ui/explore-pickup';

/**
 * 两关共用的宝箱表现组件（御膳房 15 箱 / 慈宁宫 20 箱）。
 *
 * 设计约束：
 * - **常态只有一张合成图**（closed/open）：不增加 35 个静态箱的 draw call；
 * - 开箱成功才 `playOpen()`：同一张 `Image` 依次换 11 帧同一箱身铰链开盖像素画
 *   （`CH01_KITCHEN_ASSET_KEYS.chest.frames[0..10]`），绝不缩放/旋转/拉伸整图；
 * - 盖开到位过程叠加暖金内胆发光遮罩（ADD）与柔光；
 * - 开箱瞬间播一记开箱音（`ciningSfx.chestOpen`，2026-12-20 邮件 uid=263）：两关同源；
 *   减弱动效**仍播**（只跳过视觉位移），`settings.muted` / 零音量时由引擎收成 0；
 * - 奖励表现交给场景级 `ExplorePickup`（寝室 `DormPickup` 同一套「获得物品」卡片：
 *   真实图标从箱口升起 → 落到卡片、数量滚动 → 飞向右上菜单，多件排队）；
 *   减弱动效下仍显示静态卡片（同寝室语义），不再有旧的「飞入收纳徽记」；
 * - 只有纯表现：不读写 `RunState`/存档/奖励；提交成功由场景/`CiningChests` 负责；
 * - `syncState()` 是每帧收敛（显隐/压暗/探索记忆 alpha/已开最终态）的唯一入口；
 *   动画进行中不会被慈宁宫 `sync()` 的“已开即切 open”覆盖成静帧；
 * - 已开、重复 `playOpen`、失败（不调用）、减弱动效、`destroy()` 后调用都是安全幂等；
 * - 本组件拥有的 tween / 光效子图在动画结束或 `destroy()` 时全部清理，不阻塞玩家输入。
 */

export const CHEST_FRAME_COUNT = 11;
export const CHEST_LAST_FRAME = CHEST_FRAME_COUNT - 1;
/** 开盖中间帧 sheet：9 格（第 1..9 帧）横排，每格 112×112；第 0/10 帧直接用闭/开静态图。 */
export const CHEST_SHEET_CELL = 112;
/** 11 帧连续开盖总时长（10 个间隔，平均 66ms/帧；`Sine.easeInOut` 起止略慢）。 */
export const CHEST_OPEN_MS = 660;
export const CHEST_OPEN_EASE = 'Sine.easeInOut';
/** 发光遮罩：延迟 160ms 淡入，随后回落，总时长 880ms（到 1040ms 结束）。 */
export const CHEST_GLOW_DELAY_MS = 160;
export const CHEST_GLOW_MS = 880;
export const CHEST_LINER_MAX_ALPHA = 0.62;
export const CHEST_HALO_MAX_ALPHA = 0.5;
export const CHEST_HALO_SIZE = 190;
/** 奖励图标弹出点：相对脚底锚点（origin 0.5,1）的世界偏移（设计 px）。 */
export const CHEST_REWARD_EMIT = { dx: 0, dy: -48 } as const;
/** `Phaser.BlendModes.ADD = 1`；避免运行期 import Phaser 拖入浏览器入口。 */
const BLEND_ADD = 1;

/** 给定缓动输出值（0..10）→ 帧索引（0..10，单调、夹紧、NaN 安全）。 */
export function chestFrameIndex(value: number, last = CHEST_LAST_FRAME): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(last, Math.floor(value + 1e-4));
}

export function chestSheetFrameName(index: number): string {
  return `f${String(index).padStart(2, '0')}`;
}

/**
 * 惰性把 sheet 切成 9 个命名帧（`f01`..`f09`）挂到 Phaser 纹理上（只 add 一次，不复制像素）。
 * 资源类型目前只有 image，所以 sheet 作为普通图片加载后在这里注册子帧。
 */
export function ensureChestSheetFrames(scene: Phaser.Scene): boolean {
  const textures = scene.textures;
  if (!textures || typeof textures.get !== 'function') return false;
  const texture = textures.get(CH01_KITCHEN_ASSET_KEYS.chest.sheet);
  if (!texture || typeof texture.add !== 'function') return false;
  for (let index = 1; index < CHEST_LAST_FRAME; index += 1) {
    const name = chestSheetFrameName(index);
    if (typeof texture.has === 'function' && texture.has(name)) continue;
    texture.add(
      name,
      0,
      (index - 1) * CHEST_SHEET_CELL,
      0,
      CHEST_SHEET_CELL,
      CHEST_SHEET_CELL,
    );
  }
  return true;
}

/** 发光包络：p∈[0,1] → 0 → 1（p=0.35）→ 0。纯函数供测试。 */
export function chestGlowEnvelope(p: number): number {
  if (!Number.isFinite(p) || p <= 0) return 0;
  if (p >= 1) return 0;
  return p < 0.35 ? p / 0.35 : Math.max(0, 1 - (p - 0.35) / 0.65);
}

export interface ChestRewardPresenter {
  show(
    rewards: readonly ChestReward[],
    sourceWorld: { readonly x: number; readonly y: number },
    options?: { readonly reduced?: boolean; readonly startDelayMs?: number },
  ): void;
}

export interface ChestViewOptions {
  readonly scene: Phaser.Scene;
  /** 世界坐标：箱子中心 x。 */
  readonly x: number;
  /** 世界坐标：脚底锚点 y（`origin 0.5,1`）。 */
  readonly y: number;
  /** `characterDepth(feetY, maxFeetY)`，与角色脚底排序同源。 */
  readonly depth: number;
  /** 读档/重进时已经开过：直接显示 open 合成静帧，不重播动画。 */
  readonly opened?: boolean;
  /** 减弱动效：playOpen 直接切 open 合成静帧（仍可省略传入，由 playOpen 参数决定）。 */
  readonly reduced?: boolean;
  readonly id?: string;
  /** 单测注入奖励表现器；省略则用场景级共享 `ExplorePickup`（寝室同款卡片）。 */
  readonly rewardPresenter?: ChestRewardPresenter | null;
}

export interface ChestVisionState {
  readonly visible: boolean;
  /** 仅探索记忆压暗的 tint（`null` = 当前视野原色）。 */
  readonly tint?: number | null;
  /** 1 或 `CINING_CHEST_EXPLORED_ALPHA`（0.55）。 */
  readonly alpha?: number;
}

interface FrameTweenState {
  value: number;
}

export class ChestView {
  readonly image: Phaser.GameObjects.Image;
  private readonly scene: Phaser.Scene;
  private readonly x: number;
  private readonly y: number;
  private readonly depth: number;
  private readonly reduced: boolean;
  private readonly rewardPresenter: ChestRewardPresenter | null | undefined;
  private overlay: Phaser.GameObjects.Image | null = null;
  private halo: Phaser.GameObjects.Image | null = null;
  private frameTween: Phaser.Tweens.Tween | null = null;
  private effectTween: Phaser.Tweens.Tween | null = null;
  private animating = false;
  private frameDone = false;
  private glowDone = false;
  private frameIndex = 0;
  private openedState: boolean;
  private destroyed = false;
  private visible = false;
  private baseAlpha = 1;
  private tint: number | null = null;
  private linerAlpha = 0;
  private haloAlpha = 0;
  /** 已写入 Phaser 的显隐/透明/染色；相同就跳过每帧重复 setter（20 箱 × 3 次/帧）。 */
  private appliedVisible = false;
  private appliedAlpha = 1;
  private appliedTint: number | null = null;
  /** 光效子图每次重建后重新记录；tween 期间 alpha 连续变化，只在真变时写。 */
  private readonly overlayApplied = new Map<
    Phaser.GameObjects.Image,
    { readonly visible: boolean; readonly alpha: number; readonly tint: number | null }
  >();

  constructor(options: ChestViewOptions) {
    this.scene = options.scene;
    this.x = options.x;
    this.y = options.y;
    this.depth = options.depth;
    this.reduced = options.reduced === true;
    this.rewardPresenter = options.rewardPresenter;
    this.openedState = options.opened === true;
    const textures = CH01_KITCHEN_ASSET_KEYS.chest;
    this.image = this.scene.add
      .image(
        this.x,
        this.y,
        this.openedState ? textures.open : textures.closed,
      )
      .setOrigin(0.5, 1)
      .setDepth(this.depth)
      .setVisible(false);
  }

  get isOpened(): boolean {
    return this.openedState;
  }

  get isAnimating(): boolean {
    return this.animating;
  }

  get isDestroyed(): boolean {
    return this.destroyed;
  }

  /** 当前底图纹理 key（单测/验收观察动画帧）。 */
  get currentKey(): string {
    return this.image.texture.key;
  }

  /** 当前动画帧索引（0..10；非动画态为最终帧 10 或 0）。 */
  get currentFrame(): number {
    return this.frameIndex;
  }

  /**
   * 每帧收敛（慈宁宫 `CiningChests.sync()` 用）：显隐、探索记忆 alpha、当前视野 tint、
   * 以及「已开/未开」的静态贴图。**动画进行中不覆盖连续帧**，只同步显隐/透明/tint。
   */
  syncState(opened: boolean, state: ChestVisionState): void {
    if (this.destroyed) return;
    this.openedState = opened;
    if (!this.animating) this.syncStaticTexture();
    this.applyVision(state);
  }

  /** 厨房 `paintVision()` 用：完全不碰 opened/贴图，只同步探索记忆显隐与压暗。 */
  setVision(visible: boolean, tint: number | null = null, alpha = 1): void {
    if (this.destroyed) return;
    this.applyVision({ visible, tint, alpha });
  }

  /**
   * 成功开箱后调用（调用前状态/奖励已提交）。返回 true 表示本次启动/兑现了开箱表现；
   * 已开或正在动画时返回 false（幂等，不重复播、不发奖）。
   */
  playOpen(rewards: readonly ChestReward[], options: { readonly reduced?: boolean } = {}): boolean {
    if (this.destroyed || this.openedState || this.animating) return false;
    this.openedState = true;
    const reduced = options.reduced ?? this.reduced;
    // 开箱瞬间的音效：两关共用，减弱动效也不禁（只跳视觉位移）；静音/零音量由引擎收成 0。
    // 合成器不可用（HTML5 音频/无音频宿主）时静默降级，不阻断开箱表现。
    try {
      if (!ciningSfx.ready) ciningSfx.attach(this.scene);
      ciningSfx.chestOpen({ volume: 0.5 });
    } catch {
      /* 音效只是表现，失败不阻断开箱 */
    }
    // 奖励表现只消费已发放的 rewards；寝室同款卡片（含减弱动效的静态卡片语义）。
    const presenter =
      this.rewardPresenter === undefined ? getExplorePickup(this.scene, reduced) : this.rewardPresenter;
    presenter?.show(
      rewards,
      { x: this.x + CHEST_REWARD_EMIT.dx, y: this.y + CHEST_REWARD_EMIT.dy },
      { reduced },
    );
    const tweens = this.scene?.tweens;
    const hasTweens = !!tweens && typeof tweens.add === 'function';
    if (reduced || !hasTweens) {
      this.syncStaticTexture();
      this.frameIndex = CHEST_LAST_FRAME;
      this.apply();
      return true;
    }
    this.animating = true;
    this.frameDone = false;
    this.glowDone = false;
    this.frameIndex = 0;
    this.setFrame(0);
    ensureChestSheetFrames(this.scene);
    this.createOverlays();
    this.startFrameTween();
    this.startGlowTween();
    return true;
  }

  /** 动画进行中强制收尾（测试/异常兜底；正常情况时间线自己会完成）。 */
  finishImmediately(): void {
    if (this.destroyed) return;
    this.cancelTweens();
    this.frameDone = true;
    this.glowDone = true;
    this.animating = false;
    this.linerAlpha = 0;
    this.haloAlpha = 0;
    this.destroyOverlays();
    this.frameIndex = this.openedState ? CHEST_LAST_FRAME : 0;
    this.syncStaticTexture();
    this.apply();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.animating = false;
    this.cancelTweens();
    this.destroyOverlays();
    if (this.image.active !== false) this.image.destroy();
  }

  private applyVision(state: ChestVisionState): void {
    this.visible = state.visible;
    this.tint = state.tint ?? null;
    this.baseAlpha = state.alpha ?? 1;
    this.apply();
  }

  private apply(): void {
    if (this.destroyed) return;
    const image = this.image;
    if (image.active === false) return;
    if (this.appliedVisible !== this.visible) {
      image.setVisible(this.visible);
      this.appliedVisible = this.visible;
    }
    if (this.appliedAlpha !== this.baseAlpha) {
      image.setAlpha(this.baseAlpha);
      this.appliedAlpha = this.baseAlpha;
    }
    if (this.appliedTint !== this.tint) {
      if (this.tint === null) image.clearTint();
      else image.setTint(this.tint);
      this.appliedTint = this.tint;
    }
    this.applyOverlay(this.overlay, this.linerAlpha);
    this.applyOverlay(this.halo, this.haloAlpha);
  }

  private applyOverlay(image: Phaser.GameObjects.Image | null, effectAlpha: number): void {
    if (!image) return;
    if (image.active === false) return;
    const alpha = Math.max(0, Math.min(1, effectAlpha * this.baseAlpha));
    const visible = this.visible && alpha > 0.001;
    const applied = this.overlayApplied.get(image);
    if (!applied || applied.alpha !== alpha) image.setAlpha(alpha);
    if (!applied || applied.visible !== visible) image.setVisible(visible);
    if (!applied || applied.tint !== this.tint) {
      if (this.tint === null) image.clearTint();
      else image.setTint(this.tint);
    }
    this.overlayApplied.set(image, { alpha, visible, tint: this.tint });
  }

  private syncStaticTexture(): void {
    const textures = CH01_KITCHEN_ASSET_KEYS.chest;
    const key = this.openedState ? textures.open : textures.closed;
    if (this.image.texture.key !== key) this.image.setTexture(key);
    if (this.destroyed || this.animating) return;
    this.frameIndex = this.openedState ? CHEST_LAST_FRAME : 0;
  }

  private setFrame(index: number): void {
    const textures = CH01_KITCHEN_ASSET_KEYS.chest;
    const next = Math.max(0, Math.min(CHEST_LAST_FRAME, index));
    this.frameIndex = next;
    if (next <= 0) {
      if (this.image.texture.key !== textures.closed || this.image.frame?.name !== '__BASE') {
        this.image.setTexture(textures.closed);
      }
      return;
    }
    if (next >= CHEST_LAST_FRAME) {
      if (this.image.texture.key !== textures.open || this.image.frame?.name !== '__BASE') {
        this.image.setTexture(textures.open);
      }
      return;
    }
    const frame = chestSheetFrameName(next);
    ensureChestSheetFrames(this.scene);
    if (this.image.texture.key !== textures.sheet || this.image.frame?.name !== frame) {
      this.image.setTexture(textures.sheet, frame);
    }
  }

  private createOverlays(): void {
    const textures = CH01_KITCHEN_ASSET_KEYS.chest;
    this.linerAlpha = 0;
    this.haloAlpha = 0;
    this.overlay = this.scene.add
      .image(this.x, this.y, textures.linerGlow)
      .setOrigin(0.5, 1)
      .setDepth(this.depth)
      .setBlendMode(BLEND_ADD)
      .setAlpha(0)
      .setVisible(false);
    this.halo = this.scene.add
      .image(this.x, this.y - 52, textures.glow)
      .setOrigin(0.5, 0.5)
      .setDepth(this.depth)
      .setBlendMode(BLEND_ADD)
      .setDisplaySize(CHEST_HALO_SIZE, CHEST_HALO_SIZE)
      .setAlpha(0)
      .setVisible(false);
    this.applyOverlay(this.overlay, 0);
    this.applyOverlay(this.halo, 0);
  }

  private startFrameTween(): void {
    const state: FrameTweenState = { value: 0 };
    this.frameTween = this.scene.tweens.add({
      targets: state,
      value: CHEST_LAST_FRAME,
      duration: CHEST_OPEN_MS,
      ease: CHEST_OPEN_EASE,
      onUpdate: () => {
        if (this.destroyed) return;
        this.setFrame(chestFrameIndex(state.value));
      },
      onComplete: () => {
        this.frameTween = null;
        if (this.destroyed) return;
        this.setFrame(CHEST_LAST_FRAME);
        this.frameDone = true;
        this.finishIfSettled();
      },
    });
  }

  private startGlowTween(): void {
    const state: FrameTweenState = { value: 0 };
    this.effectTween = this.scene.tweens.add({
      targets: state,
      value: 1,
      duration: CHEST_GLOW_MS,
      delay: CHEST_GLOW_DELAY_MS,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        if (this.destroyed) return;
        const env = chestGlowEnvelope(state.value);
        this.linerAlpha = env * CHEST_LINER_MAX_ALPHA;
        this.haloAlpha = env * CHEST_HALO_MAX_ALPHA;
        this.apply();
      },
      onComplete: () => {
        this.effectTween = null;
        if (this.destroyed) return;
        this.linerAlpha = 0;
        this.haloAlpha = 0;
        this.apply();
        this.glowDone = true;
        this.finishIfSettled();
      },
    });
  }

  private finishIfSettled(): void {
    if (this.destroyed || !this.frameDone || !this.glowDone) return;
    this.animating = false;
    this.syncStaticTexture();
    this.destroyOverlays();
    this.apply();
  }

  private cancelTweens(): void {
    for (const tween of [this.frameTween, this.effectTween]) {
      if (!tween) continue;
      tween.remove();
    }
    this.frameTween = null;
    this.effectTween = null;
  }

  private destroyOverlays(): void {
    if (this.overlay && this.overlay.active !== false) this.overlay.destroy();
    if (this.halo && this.halo.active !== false) this.halo.destroy();
    this.overlay = null;
    this.halo = null;
    this.overlayApplied.clear();
    this.linerAlpha = 0;
    this.haloAlpha = 0;
  }
}
