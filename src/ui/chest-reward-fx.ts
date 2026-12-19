import type Phaser from 'phaser';
import { CH01_KITCHEN_ASSET_KEYS } from '../assets/keys';
import { getViewportPlan } from '../app/viewport';
import { CHIP_ITEM_ID } from '../rpg/items';
import type { ChestReward } from '../rpg/chest-rewards';
import { CHIP_GEM_COLOR } from '../theme/fragment-colors';
import { cssColor } from '../theme/avm-tokens';
import { AVM_THEME } from '../theme/theme';
import { SCREEN_LAYERS } from '../render/layers';
import { ITEM_ICON_KEYS } from './rpg-menu-model';

/**
 * 宝箱奖励 · 真实物品图标飞入收纳徽记（屏幕层纯表现）。
 *
 * - 只消费 `ChestResult.rewards`（已经由纯逻辑发放/落盘）；不改任何数值/背包/存档；
 * - 每个奖励单位都使用背包里同一个真实图标：识能碎屑 = `img.ui.fragment.gem` 暖金 tint，
 *   零食 = `img.item.*` 原色；一次开箱最多 4 枚（碎屑 1–3 枚 + 零食 0/1 枚）；
 * - 固定屏幕位置出现明显的「收纳」金环挎包徽记，图标自箱口依次弹起、沿弧线飞入、
 *   被徽记吸收时轻微脉冲；同一场景并发开多箱也共用一枚徽记并排队，不叠出多个；
 * - 减弱动效不飞入、不显示徽记（由 `ChestView` 直接切全开帧）；
 * - 所有 timer / tween / GameObject 都由本模块登记，`destroyChestRewardFx(scene)` 统一清理。
 */

/** 收纳徽记在屏幕层的固定落点（设计坐标 720×designHeight）。 */
export const CHEST_BADGE_X = 648;

export interface ChestRewardIcon {
  /** 原奖励物品 id。 */
  readonly id: ChestReward['id'];
  /** 真实背包图标 key。 */
  readonly iconKey: string;
  /** 识能碎屑的暖金 tint；其它物品原色（undefined）。 */
  readonly tint?: number;
  /** 全局序号（同一次 show 内从 0 递增，决定起飞错峰）。 */
  readonly serial: number;
}

/** 奖励条目 → 逐枚展示的真实图标（数量按件展开，最多受现行奖励口径 3+1=4 枚）。 */
export function chestRewardIcons(rewards: readonly ChestReward[]): ChestRewardIcon[] {
  const out: ChestRewardIcon[] = [];
  let serial = 0;
  for (const reward of rewards) {
    const count = Math.max(0, Math.floor(reward.count));
    for (let i = 0; i < count; i += 1) {
      out.push({
        id: reward.id,
        iconKey: ITEM_ICON_KEYS[reward.id],
        ...(reward.id === CHIP_ITEM_ID ? { tint: CHIP_GEM_COLOR } : {}),
        serial: serial++,
      });
    }
  }
  return out;
}

/** 开封→飞入→收纳的时间表（ms）；与 `ChestView` 的开盖节奏配套。 */
export const CHEST_REWARD_TIMING = {
  /** 从开盖开始到第一枚奖励弹起的延迟。 */
  startDelayMs: 430,
  /** 相邻两枚起飞的错峰。 */
  staggerMs: 130,
  /** 原地弹起（放大 + 上浮）。 */
  popMs: 150,
  /** 弹起后到飞行的短停顿。 */
  flightDelayMs: 40,
  /** 弧线飞向徽记。 */
  flightMs: 500,
  /** 全部收纳后徽记停留多久再淡出。 */
  lingerMs: 680,
  hideMs: 220,
  /** 奖励图标在屏幕上的显示边长（设计 px）。 */
  iconSize: 48,
  /** 收纳徽记显示边长（设计 px，96×96 原图 × 0.79）。 */
  badgeSize: 76,
  badgeScale: 0.79,
} as const;

export interface ChestRewardShowOptions {
  /** 第一枚奖励的起飞延迟（相对调用时刻，默认 `startDelayMs`）。 */
  readonly startDelayMs?: number;
  /** 测试/换布局时可覆盖徽记落点。 */
  readonly badgeAnchor?: { readonly x: number; readonly y: number };
  /** 减弱动效：直接跳过整个飞行表现。 */
  readonly reduced?: boolean;
}

interface FlightBatch {
  remaining: number;
}

/** 原生屏幕层契约：只取 `SCREEN_LAYERS`，同层按创建顺序（徽记→字→图标→落袋闪光）。 */
const SCREEN_DEPTH = SCREEN_LAYERS.questArrow;
const ICON_SOURCE_SIZE = 256;
/** `Phaser.BlendModes.ADD = 1`；不运行期 import Phaser，避免 Node 单测加载 Phaser 浏览器入口。 */
const BLEND_ADD = 1;

const FX_BY_SCENE = new WeakMap<object, ChestRewardFx>();

export class ChestRewardFx {
  private readonly badgeIconKey = CH01_KITCHEN_ASSET_KEYS.chest.badge;
  private badge: Phaser.GameObjects.Image | null = null;
  private label: Phaser.GameObjects.Text | null = null;
  private readonly icons = new Set<Phaser.GameObjects.Image>();
  private readonly timers = new Set<Phaser.Time.TimerEvent>();
  private readonly tweens = new Set<Phaser.Tweens.Tween>();
  private pending = 0;
  private hideTimer: Phaser.Time.TimerEvent | null = null;
  private fadeTween: Phaser.Tweens.Tween | null = null;
  private destroyed = false;
  /** 测试/验收只读：当前登记在屏上的奖励图标数（含尚未起飞的 timer）。 */
  private inFlight = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  get pendingCount(): number {
    return this.pending;
  }

  get inFlightCount(): number {
    return this.inFlight;
  }

  get hasBadge(): boolean {
    return this.badge !== null && this.badge.visible;
  }

  /**
   * 播一箱奖励飞入：`sourceWorld` 是箱口内胆中心的世界坐标。
   * 每枚奖励的起飞延迟 = startDelay + serial × stagger；同一时刻可叠多箱（调用方按开箱时序调用）。
   */
  show(
    rewards: readonly ChestReward[],
    sourceWorld: { readonly x: number; readonly y: number },
    options: ChestRewardShowOptions = {},
  ): void {
    if (this.destroyed || options.reduced === true) return;
    const icons = chestRewardIcons(rewards);
    if (icons.length === 0) return;
    if (!this.scene?.time || !this.scene?.tweens) return;

    this.cancelHide();
    const anchor = options.badgeAnchor ?? defaultBadgeAnchor();
    this.ensureBadge(anchor);
    const batch: FlightBatch = { remaining: icons.length };
    const startDelay = options.startDelayMs ?? CHEST_REWARD_TIMING.startDelayMs;

    for (const icon of icons) {
      this.pending += 1;
      this.inFlight += 1;
      const delay = startDelay + icon.serial * CHEST_REWARD_TIMING.staggerMs;
      const timer = this.scene.time.delayedCall(delay, () => {
        this.timers.delete(timer);
        if (this.destroyed) return;
        // 相机跟随玩家：起飞那一刻才把世界坐标换算成屏幕坐标，避免用 430ms 前的镜头位置。
        const source = toScreenPoint(this.scene, sourceWorld);
        this.spawnIcon(icon, source, anchor, batch);
      });
      this.timers.add(timer);
    }
  }

  private ensureBadge(anchor: { x: number; y: number }): void {
    if (!this.badge) {
      const badge = this.scene.add
        .image(anchor.x, anchor.y, this.badgeIconKey)
        .setScrollFactor(0)
        .setDepth(SCREEN_DEPTH)
        .setScale(CHEST_REWARD_TIMING.badgeScale)
        .setAlpha(0)
        .setVisible(false);
      this.badge = badge;
    } else {
      this.badge.setPosition(anchor.x, anchor.y);
      this.badge.setVisible(true);
    }
    if (!this.label) {
      this.label = this.scene.add
        .text(anchor.x, anchor.y + 40, '收纳', {
          fontFamily: AVM_THEME.fontFamily,
          fontSize: '22px',
          fontStyle: 'bold',
          color: cssColor(AVM_THEME.colors.focusRing),
          stroke: cssColor(AVM_THEME.colors.background),
          strokeThickness: 5,
          align: 'center',
        })
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setDepth(SCREEN_DEPTH)
        .setAlpha(0)
        .setVisible(false);
    } else {
      this.label.setPosition(anchor.x, anchor.y + 40);
      this.label.setVisible(true);
    }
    if (this.badge.alpha < 1) {
      const badge = this.badge;
      const label = this.label;
      badge.setVisible(true);
      label.setVisible(true);
      this.fadeTween = this.trackTween({
        targets: [badge, label],
        alpha: 1,
        duration: 160,
        ease: 'Quad.easeOut',
        onComplete: () => {
          this.fadeTween = null;
        },
      });
    }
    // 每次开箱都让徽记先轻微放大提示，不打断已有飞行。
    this.trackTween({
      targets: this.badge,
      scale: CHEST_REWARD_TIMING.badgeScale * 1.12,
      duration: 130,
      yoyo: true,
      ease: 'Sine.easeOut',
    });
  }

  private spawnIcon(
    icon: ChestRewardIcon,
    source: { x: number; y: number },
    anchor: { x: number; y: number },
    batch: FlightBatch,
  ): void {
    const size = CHEST_REWARD_TIMING.iconSize;
    const baseScale = size / ICON_SOURCE_SIZE;
    // 起始点围绕箱口略作散开，避免多枚完全重叠。
    const spread = (icon.serial % 3 - 1) * 9;
    const startX = source.x + spread;
    const startY = source.y - 2;
    const img = this.scene.add
      .image(startX, startY + 6, icon.iconKey)
      .setScrollFactor(0)
      .setDepth(SCREEN_DEPTH)
      .setScale(baseScale * 0.4)
      .setAlpha(0);
    if (icon.tint !== undefined) img.setTint(icon.tint);
    this.icons.add(img);

    const liftY = startY - 18;
    this.trackTween({
      targets: img,
      y: liftY,
      alpha: 1,
      scale: baseScale,
      duration: CHEST_REWARD_TIMING.popMs,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (this.destroyed) return;
        this.flyIcon(img, baseScale, anchor, batch);
      },
    });
  }

  private flyIcon(
    img: Phaser.GameObjects.Image,
    baseScale: number,
    anchor: { x: number; y: number },
    batch: FlightBatch,
  ): void {
    const fromX = img.x;
    const fromY = img.y;
    // 二次贝塞尔：先向上方抬起，再收进徽记，弧线不穿到底部按钮。
    const ctrlX = fromX + (anchor.x - fromX) * 0.22;
    const ctrlY = Math.min(fromY, anchor.y) - 86;
    const flight = { t: 0 };
    this.trackTween({
      targets: flight,
      t: 1,
      duration: CHEST_REWARD_TIMING.flightMs,
      delay: CHEST_REWARD_TIMING.flightDelayMs,
      ease: 'Cubic.easeIn',
      onUpdate: () => {
        if (this.destroyed || img.active === false) return;
        const p = flight.t;
        const q = 1 - p;
        img.x = q * q * fromX + 2 * q * p * ctrlX + p * p * anchor.x;
        img.y = q * q * fromY + 2 * q * p * ctrlY + p * p * anchor.y;
        img.setScale(baseScale * (1 - 0.4 * p));
        img.setAlpha(p > 0.82 ? Math.max(0, 1 - (p - 0.82) / 0.18) : 1);
      },
      onComplete: () => {
        this.deposit(img, anchor, batch);
      },
    });
  }

  private deposit(
    img: Phaser.GameObjects.Image,
    anchor: { x: number; y: number },
    batch: FlightBatch,
  ): void {
    this.icons.delete(img);
    if (img.active !== false) img.destroy();
    if (this.destroyed) return;
    this.pending = Math.max(0, this.pending - 1);
    this.inFlight = Math.max(0, this.inFlight - 1);
    batch.remaining = Math.max(0, batch.remaining - 1);
    if (this.badge) {
      this.trackTween({
        targets: this.badge,
        scale: CHEST_REWARD_TIMING.badgeScale * 1.2,
        duration: 95,
        yoyo: true,
        ease: 'Sine.easeOut',
      });
      // 落袋时在徽记周围撒一圈细小金光（用柔光图快速胀缩）。
      const flash = this.scene.add
        .image(anchor.x, anchor.y, CH01_KITCHEN_ASSET_KEYS.chest.glow)
        .setScrollFactor(0)
        .setDepth(SCREEN_DEPTH)
        .setBlendMode(BLEND_ADD)
        .setScale(0.62)
        .setAlpha(0.8);
      this.icons.add(flash);
      this.trackTween({
        targets: flash,
        alpha: 0,
        scale: 0.96,
        duration: 240,
        ease: 'Quad.easeOut',
        onComplete: () => {
          this.icons.delete(flash);
          if (flash.active !== false) flash.destroy();
        },
      });
    }
    if (batch.remaining === 0 && this.pending === 0) this.scheduleHide();
  }

  private trackTween(config: Record<string, unknown>): Phaser.Tweens.Tween | null {
    const tweens = this.scene?.tweens;
    if (this.destroyed || !tweens || typeof tweens.add !== 'function') return null;
    const tween = tweens.add(config as never);
    this.tweens.add(tween);
    const anyTween = tween as unknown as { once?: (event: string, fn: () => void) => void };
    if (typeof anyTween.once === 'function') {
      anyTween.once('complete', () => {
        this.tweens.delete(tween);
      });
    }
    return tween;
  }

  private scheduleHide(): void {
    if (this.destroyed || this.pending > 0) return;
    this.cancelHide();
    const timer = this.scene.time.delayedCall(CHEST_REWARD_TIMING.lingerMs, () => {
      this.timers.delete(timer);
      this.hideTimer = null;
      if (this.destroyed || this.pending > 0) return;
      const targets = [this.badge, this.label].filter(
        (target): target is Phaser.GameObjects.Image | Phaser.GameObjects.Text => target !== null,
      );
      if (targets.length === 0) return;
      this.fadeTween = this.trackTween({
        targets,
        alpha: 0,
        duration: CHEST_REWARD_TIMING.hideMs,
        ease: 'Quad.easeIn',
        onComplete: () => {
          this.fadeTween = null;
          if (!this.badge || !this.label) return;
          if (this.pending === 0) {
            this.badge.setVisible(false);
            this.label.setVisible(false);
          }
        },
      });
    });
    this.hideTimer = timer;
    this.timers.add(timer);
  }

  private cancelHide(): void {
    if (this.hideTimer) {
      this.timers.delete(this.hideTimer);
      this.hideTimer.remove(false);
      this.hideTimer = null;
    }
    // 徽记淡出中又开了一箱：连淡出 tween 一起撤掉，再由 ensureBadge 重新淡入，
    // 否则旧 tween 会把它拉回透明或与淡入互相覆盖造成残影/漂移。
    if (this.fadeTween) {
      this.tweens.delete(this.fadeTween);
      this.fadeTween.remove();
      this.fadeTween = null;
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const timer of this.timers) timer.remove(false);
    this.timers.clear();
    this.hideTimer = null;
    this.fadeTween = null;
    for (const tween of [...this.tweens]) tween.remove();
    this.tweens.clear();
    for (const icon of [...this.icons]) {
      if (icon.active !== false) icon.destroy();
    }
    this.icons.clear();
    if (this.badge && this.badge.active !== false) this.badge.destroy();
    if (this.label && this.label.active !== false) this.label.destroy();
    this.badge = null;
    this.label = null;
    this.pending = 0;
    this.inFlight = 0;
  }
}

function defaultBadgeAnchor(): { x: number; y: number } {
  const height = typeof window === 'undefined' ? 1280 : getViewportPlan().designHeight;
  return { x: CHEST_BADGE_X, y: Math.round(Math.max(250, height * 0.32)) };
}

function toScreenPoint(
  scene: Phaser.Scene,
  world: { readonly x: number; readonly y: number },
): { x: number; y: number } {
  const cam = scene.cameras?.main;
  if (!cam) return { x: world.x, y: world.y };
  const zoom = Number.isFinite(cam.zoom) ? cam.zoom : 1;
  const topLeft =
    typeof cam.getWorldPoint === 'function'
      ? cam.getWorldPoint(0, 0)
      : { x: cam.scrollX ?? 0, y: cam.scrollY ?? 0 };
  return { x: (world.x - topLeft.x) * zoom, y: (world.y - topLeft.y) * zoom };
}

/** 取（或懒建）某场景的收纳表现器；每个探索场景一个，跨箱共用。 */
export function getChestRewardFx(scene: Phaser.Scene): ChestRewardFx {
  let fx = FX_BY_SCENE.get(scene as unknown as object);
  if (!fx) {
    fx = new ChestRewardFx(scene);
    FX_BY_SCENE.set(scene as unknown as object, fx);
  }
  return fx;
}

/** 场景关闭/销毁时清理该场景的徽记、在飞图标、tween 与 timer。幂等。 */
export function destroyChestRewardFx(scene: Phaser.Scene): void {
  const fx = FX_BY_SCENE.get(scene as unknown as object);
  if (!fx) return;
  fx.destroy();
  FX_BY_SCENE.delete(scene as unknown as object);
}
