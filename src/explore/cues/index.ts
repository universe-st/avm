/**
 * 参数化演出 cue 库（`src/explore/cues/`）。
 *
 * 从探索场景抽出的通用表现 helper：屏幕遮幅/闪光切、世界爆发/光环、脚本镜头推拉。
 * 所有入口都接收 `scene` / `camera` / 目标坐标 / 颜色 / 时长等参数，不引用任何地图字面量，
 * 也不持有全局单例——同一套 helper 可以被任何探索场景直接使用。
 *
 * 纯函数部分（`tilePx`）不依赖 Phaser；其余只需传入 Phaser 场景实例。
 */

import type Phaser from 'phaser';
import { getViewportPlan } from '../../app/viewport';
import { tileCenter } from '../../map/core/room';
import type { MapPoint, RoomDef } from '../../map/types';
import { LAYERS, SCREEN_LAYERS } from '../../render/layers';

export interface ScreenRectParams {
  readonly color: number;
  readonly alpha: number;
  readonly depth?: number;
  readonly designWidth?: number;
  readonly designHeight?: number;
}

/** 屏幕层整屏遮幅（`SCREEN_LAYERS.cut`；不随镜头滚动）。 */
export function screenRect(scene: Phaser.Scene, params: ScreenRectParams): Phaser.GameObjects.Rectangle {
  const plan = getViewportPlan();
  return scene.add
    .rectangle(
      0,
      0,
      params.designWidth ?? plan.designWidth,
      params.designHeight ?? plan.designHeight,
      params.color,
      params.alpha,
    )
    .setOrigin(0, 0)
    .setScrollFactor(0)
    .setDepth(params.depth ?? SCREEN_LAYERS.cut);
}

export interface FlashCutParams {
  readonly color: number;
  readonly alpha: number;
  readonly ms: number;
  /** true 时遮幅直接驻留（由调用方/场景清理），否则淡出后销毁。 */
  readonly hold?: boolean;
  readonly depth?: number;
  readonly reduced?: boolean;
  /** 画面/场景仍存活的判断（迟到的 tween 回调先验这个再销毁）。 */
  readonly isAlive?: () => boolean;
  /** 创建后立即回调（用于把遮幅登记到场景的 cue 产物表）。 */
  readonly onCreated?: (rect: Phaser.GameObjects.Rectangle) => void;
}

/** 全屏闪光切：创建屏幕遮幅，默认按 `ms` 淡出并销毁；`reduced` 降级为最多 80ms。 */
export function flashCut(scene: Phaser.Scene, params: FlashCutParams): Phaser.GameObjects.Rectangle {
  const rect = screenRect(scene, { color: params.color, alpha: params.alpha, depth: params.depth });
  params.onCreated?.(rect);
  if (params.hold === true) return rect;
  const duration = params.reduced === true ? Math.min(80, params.ms) : params.ms;
  scene.tweens.add({
    targets: rect,
    alpha: 0,
    duration,
    onComplete: () => {
      if (params.isAlive && !params.isAlive()) {
        rect.destroy();
        return;
      }
      rect.destroy();
    },
  });
  return rect;
}

export interface WorldBurstParams {
  readonly x: number;
  readonly y: number;
  readonly color: number;
  readonly radius?: number;
  readonly count?: number;
  readonly reduced?: boolean;
  readonly depth?: number;
  readonly isAlive?: () => boolean;
  readonly onCreated?: (graphics: Phaser.GameObjects.Graphics) => void;
}

/** 世界层放射粒子（默认 8 颗，`reduced` 下整段跳过）。 */
export function worldBurst(scene: Phaser.Scene, params: WorldBurstParams): void {
  if (params.reduced === true) return;
  const radius = params.radius ?? 90;
  const count = params.count ?? 8;
  const depth = params.depth ?? LAYERS.effects;
  for (let i = 0; i < count; i += 1) {
    const g = scene.add.graphics().setDepth(depth);
    const a = (i / count) * Math.PI * 2;
    const dx = Math.cos(a) * radius;
    const dy = Math.sin(a) * radius;
    g.fillStyle(params.color, 0.9);
    g.fillCircle(params.x, params.y, 4 + (i % 3));
    params.onCreated?.(g);
    scene.tweens.add({
      targets: g,
      x: dx,
      y: dy,
      alpha: 0,
      duration: 420 + (i % 4) * 60,
      onComplete: () => {
        if (params.isAlive && !params.isAlive()) {
          g.destroy();
          return;
        }
        g.destroy();
      },
    });
  }
}

export interface WorldRingParams {
  readonly x: number;
  readonly y: number;
  readonly color: number;
  readonly radius: number;
  readonly reduced?: boolean;
  readonly depth?: number;
  readonly width?: number;
  readonly alpha?: number;
  readonly onCreated?: (graphics: Phaser.GameObjects.Graphics) => void;
}

/** 世界层扩散光环：从 26px 扩到 `radius` 并淡出（`reduced` 下停在原地）。 */
export function worldRing(scene: Phaser.Scene, params: WorldRingParams): Phaser.GameObjects.Graphics {
  const ring = scene.add.graphics().setDepth(params.depth ?? LAYERS.effects);
  ring.lineStyle(params.width ?? 4, params.color, params.alpha ?? 0.9);
  ring.strokeCircle(params.x, params.y, 26);
  params.onCreated?.(ring);
  if (params.reduced === true) return ring;
  scene.tweens.add({ targets: ring, scale: params.radius / 26, alpha: 0, duration: 520 });
  return ring;
}

/** 格坐标 → 世界设计像素中心点。 */
export function tilePx(room: RoomDef, tile: readonly [number, number]): MapPoint {
  return tileCenter(room, tile[0], tile[1]);
}

// ---------------------------------------------------------------------------
// 脚本镜头（只平移/居中相机，不碰相机缩放，符合规则 15）
// ---------------------------------------------------------------------------

export interface ScriptCameraPlayer {
  readonly position: MapPoint;
  readonly display?: Phaser.GameObjects.GameObject | null;
}

export interface ScriptCameraOptions {
  readonly scene: Phaser.Scene;
  /** 省略时用 `scene.cameras.main`。 */
  readonly camera?: Phaser.Cameras.Scene2D.Camera;
  /** 返回玩家位置/显示对象；不传时 `returnCameraToPlayer` 只恢复标记。 */
  readonly getPlayer?: () => ScriptCameraPlayer | null;
  /** 减弱动效偏好；默认读 `false`。 */
  readonly reduced?: () => boolean;
  /** 镜头交还玩家后的回调（可选）。 */
  readonly onReturn?: () => void;
}

/**
 * 脚本镜头状态机：脱离跟随 → 平滑推拉（twist/pan）→ 回到玩家。
 * 每个探索场景 new 一份，不共享全局状态。
 */
export class ScriptCamera {
  private readonly scene: Phaser.Scene;
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly options: ScriptCameraOptions;
  private tween: Phaser.Tweens.Tween | null = null;
  private pos: { x: number; y: number } | null = null;
  private detached = false;

  constructor(options: ScriptCameraOptions) {
    this.options = options;
    this.scene = options.scene;
    this.camera = options.camera ?? options.scene.cameras.main;
  }

  get isDetached(): boolean {
    return this.detached;
  }

  /** 镜头脱离玩家跟随（由脚本接管位置）。 */
  detachScriptCamera(): void {
    this.camera.stopFollow();
    this.detached = true;
  }

  /** 镜头交还给玩家跟随/居中；`instant` 时直接居中。 */
  returnCameraToPlayer(instant = false): void {
    this.tween?.stop();
    this.tween = null;
    this.pos = null;
    this.detached = false;
    const target = this.options.getPlayer?.() ?? null;
    const display = target?.display ?? null;
    if (target) {
      if (instant) this.camera.centerOn(target.position.x, target.position.y);
      if (display) {
        this.camera.startFollow(display as Phaser.GameObjects.Image, true, 0.12, 0.12);
        this.camera.setDeadzone(180, 270);
      }
    }
    this.options.onReturn?.();
  }

  /** 把镜头平滑推到 (x, y)；`reduced` 或极短时长直接居中。 */
  panCameraTo(x: number, y: number, durationMs: number, onComplete?: () => void): void {
    this.detachScriptCamera();
    this.tween?.stop();
    if (!this.pos) {
      const view = this.camera.worldView;
      this.pos = { x: view.x + view.width / 2, y: view.y + view.height / 2 };
    }
    this.pos.x = this.camera.worldView.centerX;
    this.pos.y = this.camera.worldView.centerY;
    const pos = this.pos;
    if (this.options.reduced?.() === true || durationMs <= 1) {
      this.camera.centerOn(x, y);
      onComplete?.();
      return;
    }
    this.tween = this.scene.tweens.add({
      targets: pos,
      x,
      y,
      duration: durationMs,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        if (this.detached) this.camera.centerOn(pos.x, pos.y);
      },
      onComplete: () => {
        this.tween = null;
        if (this.detached) onComplete?.();
      },
    });
  }

  /** 去目标看一眼再平滑回到玩家位置（总时长在对应 cue 停留时长内走完）。 */
  panCameraRoundTrip(x: number, y: number, totalMs: number): void {
    const leg = Math.max(120, Math.floor(totalMs * 0.46));
    this.panCameraTo(x, y, leg, () => {
      const player = this.options.getPlayer?.() ?? null;
      if (!player) {
        this.returnCameraToPlayer(false);
        return;
      }
      const p = player.position;
      this.panCameraTo(p.x, p.y, leg, () => {
        this.returnCameraToPlayer(false);
      });
    });
  }

  /** 停止当前镜头 tween 并清掉接管位置（不销毁场景）。 */
  stop(): void {
    this.tween?.stop();
    this.tween = null;
    this.pos = null;
  }

  destroy(): void {
    this.stop();
    this.detached = false;
  }
}

/** 独立函数形式（与 `ScriptCamera` 方法同义，方便剧本 cue 直接按名字调用）。 */
export function detachScriptCamera(camera: ScriptCamera): void {
  camera.detachScriptCamera();
}

export function returnCameraToPlayer(camera: ScriptCamera, instant = false): void {
  camera.returnCameraToPlayer(instant);
}

export function panCameraTo(
  camera: ScriptCamera,
  x: number,
  y: number,
  durationMs: number,
  onComplete?: () => void,
): void {
  camera.panCameraTo(x, y, durationMs, onComplete);
}

export function panCameraRoundTrip(camera: ScriptCamera, x: number, y: number, totalMs: number): void {
  camera.panCameraRoundTrip(x, y, totalMs);
}

/** 建立脚本镜头控制器（参数化；每个场景一份）。 */
export function createScriptCamera(options: ScriptCameraOptions): ScriptCamera {
  return new ScriptCamera(options);
}
