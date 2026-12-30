/**
 * hide-spot 的 Phaser 运行时：躲藏点状态 + 世界层标记/金圈/屏风绢面。
 *
 * 场景只给「什么时候显示哪个标记」的剧情条件与后续延迟回调；
 * 躲藏交互、出藏保护期、人物 alpha/蹲姿、屏风遮挡、标记脉动都在这里。
 */
import Phaser from 'phaser';
import { CH01_ASSET_KEYS } from '../../../assets/keys';
import { audioDirector } from '../../../audio/audio-director';
import { LAYERS } from '../../../render/layers';
import { GOLD, makeSceneText } from '../../../ui/cinematic';
import type { RoomDef, MapPoint } from '../../../map/types';
import type { PlayerActor } from '../../../actors/player-actor';
import {
  HIDE_EXIT_COOLDOWN_MS,
  hideBodyAlpha,
  hideMarkerAnchor,
  screenVeilRect,
  type HideSpotLike,
} from './hide-spot';

/** 躲藏标记的显示规格（场景按幕/条件决定传 null 还是哪一条）。 */
export interface HideMarkerSpec {
  readonly text: string;
  readonly ringAt: MapPoint;
  readonly textAt: MapPoint;
  readonly originX: number;
  /** 玩家靠近到该半径内时只留金圈、收起文字（端菜点用）。 */
  readonly hideTextNear?: { readonly at: MapPoint; readonly player: MapPoint; readonly radius: number };
}

export interface HideSpotRuntimeDeps {
  readonly reduced: () => boolean;
  readonly player: () => PlayerActor | null;
  readonly isBlocked: () => boolean;
}

export class HideSpotRuntime {
  hidden: string | null = null;
  private hideCooldownUntil = 0;
  private hideMarkerText: Phaser.GameObjects.Text | null = null;
  private hideMarkerRing: Phaser.GameObjects.Ellipse | null = null;
  private hideMarkerTween: Phaser.Tweens.Tween | null = null;
  private screenVeil: Phaser.GameObjects.Graphics | null = null;
  private readonly scene: Phaser.Scene;
  private readonly room: RoomDef;
  private readonly deps: HideSpotRuntimeDeps;

  constructor(scene: Phaser.Scene, room: RoomDef, deps: HideSpotRuntimeDeps) {
    this.scene = scene;
    this.room = room;
    this.deps = deps;
    this.hideMarkerText = makeSceneText(scene, 0, 0, '', {
      size: 24,
      color: GOLD,
      depth: LAYERS.markers + 12,
      stroke: 4,
      bold: true,
    }).setVisible(false);
    this.hideMarkerRing = scene.add
      .ellipse(0, 0, 190, 84, GOLD, 0)
      .setStrokeStyle(3, GOLD, 0.85)
      .setDepth(LAYERS.markers + 10)
      .setVisible(false);
    this.screenVeil = scene.add.graphics().setVisible(false);
  }

  /** 当前是否处于某个躲藏点里。 */
  get isHidden(): boolean {
    return this.hidden !== null;
  }

  /** 场景可读的标记对象（调试快照 `fetchMarkerVisible` 等）。 */
  get markerVisible(): boolean {
    return this.hideMarkerText?.visible === true;
  }

  /**
   * 标记收敛：传 null 收掉；传规格则摆好文字 + 金圈并开始脉动。
   * `textOrigin` 由调用方给（右对齐 / 左对齐 / 居中）。
   */
  syncMarker(spec: HideMarkerSpec | null): void {
    const text = this.hideMarkerText;
    const ring = this.hideMarkerRing;
    if (!text || !ring) return;
    if (!spec) {
      text.setVisible(false);
      ring.setVisible(false);
      this.hideMarkerTween?.remove();
      this.hideMarkerTween = null;
      return;
    }
    const near = spec.hideTextNear
      ? Math.hypot(
          spec.hideTextNear.player.x - spec.hideTextNear.at.x,
          spec.hideTextNear.player.y - spec.hideTextNear.at.y,
        ) <= spec.hideTextNear.radius
      : false;
    ring.setPosition(spec.ringAt.x, spec.ringAt.y + 18).setVisible(spec.hideTextNear ? true : true);
    text
      .setOrigin(spec.originX, 0.5)
      .setText(spec.text)
      .setPosition(spec.textAt.x, spec.textAt.y)
      .setVisible(!near);
    this.pulse();
  }

  /** 隐藏标记的脉动（reduced-motion 只留静态）。 */
  pulse(): void {
    const text = this.hideMarkerText;
    const ring = this.hideMarkerRing;
    if (!text || !ring || this.deps.reduced() || this.hideMarkerTween) return;
    this.hideMarkerTween = this.scene.tweens.add({
      targets: [text, ring],
      alpha: { from: 1, to: 0.45 },
      duration: 720,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** 屏风标记的锚点（委托纯逻辑）。 */
  anchorFor(at: MapPoint): MapPoint {
    return hideMarkerAnchor(this.room, at);
  }

  /** 重置（场景实例复用 / 每次进入）。 */
  reset(): void {
    this.hidden = null;
    this.hideCooldownUntil = 0;
    this.hideMarkerTween?.remove();
    this.hideMarkerTween = null;
    this.hideMarkerText?.setVisible(false);
    this.hideMarkerRing?.setVisible(false);
    this.screenVeil?.setVisible(false);
  }

  /**
   * 进入躲藏点：写状态、点 alpha/蹲姿/屏风绢面、播音效、开 450ms 出藏保护。
   * 返回是否成功（没找到躲藏点或没有玩家时 false）。
   */
  enter(id: string, resolveHide: (id: string) => HideSpotLike | undefined): boolean {
    const hide = resolveHide(id);
    const player = this.deps.player();
    if (!hide || !player) return false;
    this.hidden = id;
    this.hideCooldownUntil = this.scene.time.now + HIDE_EXIT_COOLDOWN_MS;
    player.moveTo(this.tileCenter(hide.at), player.facing, false, 0);
    player.display?.setAlpha(hideBodyAlpha(hide.kind));
    if (hide.kind === 'screen') {
      player.setCrouch(true);
      this.showScreenVeil(hide);
    }
    audioDirector.playSfxAt(CH01_ASSET_KEYS.audio.chapterChime, { volume: 0.12, rate: 1.4 });
    return true;
  }

  /** 离开躲藏点（恢复 alpha/蹲姿/屏风）。 */
  exit(): void {
    const player = this.deps.player();
    this.hidden = null;
    player?.display?.setAlpha(1);
    player?.setCrouch(false);
    this.screenVeil?.setVisible(false);
  }

  /** 双击兜底：出藏保护期内不响应 [E]。 */
  canExit(now: number): boolean {
    return now >= this.hideCooldownUntil;
  }

  /**
   * 屏风前的半透明绢面：盖在躲藏格上（木框 + 纸面），人被挡在纸后面。
   * 位置取躲藏格本身；深度压在人物之上。
   */
  showScreenVeil(hide: HideSpotLike): void {
    const veil = this.screenVeil;
    const player = this.deps.player();
    if (!veil || !player) return;
    const r = screenVeilRect(this.room, hide);
    const tile = this.room.tileSize;
    veil.clear();
    veil.setVisible(true);
    veil.setDepth((player.display?.depth ?? 0) + 1);
    // 纸面（半透明：人在后面还是一道看得见的影子）
    veil.fillStyle(0xe9dcbb, 0.78);
    veil.fillRect(r.left, r.top, r.right - r.left, r.bottom - r.top);
    // 底边一层更薄的纸 + 两道横撑
    veil.fillStyle(0xd6c39c, 0.4);
    veil.fillRect(r.left, r.bottom - tile * 0.42, r.right - r.left, tile * 0.42);
    veil.fillStyle(0x8a7458, 0.22);
    veil.fillRect(r.left, r.top + (r.bottom - r.top) * 0.34, r.right - r.left, 3);
    veil.fillRect(r.left, r.top + (r.bottom - r.top) * 0.68, r.right - r.left, 3);
    // 木框
    veil.fillStyle(0x4a3728, 0.85);
    veil.fillRect(r.left - 3, r.top, 4, r.bottom - r.top);
    veil.fillRect(r.right - 1, r.top, 4, r.bottom - r.top);
    veil.fillRect(r.left - 3, r.top - 3, r.right - r.left + 6, 4);
    veil.fillRect(r.left - 3, r.bottom - 3, r.right - r.left + 6, 4);
    // 中缝
    veil.fillStyle(0x8a7458, 0.4);
    veil.fillRect(r.centerX - 1, r.top, 2, r.bottom - r.top);
    // 左缘阴影
    veil.fillStyle(0x1a120c, 0.28);
    veil.fillRect(r.left + 1, r.top, 6, r.bottom - r.top);
  }

  private tileCenter(tile: readonly [number, number]): MapPoint {
    return {
      x: this.room.origin.x + tile[0] * this.room.tileSize + this.room.tileSize / 2,
      y: this.room.origin.y + tile[1] * this.room.tileSize + this.room.tileSize / 2,
    };
  }

  destroy(): void {
    this.hideMarkerTween?.remove();
    this.hideMarkerTween = null;
    this.hideMarkerText?.destroy();
    this.hideMarkerText = null;
    this.hideMarkerRing?.destroy();
    this.hideMarkerRing = null;
    this.screenVeil?.destroy();
    this.screenVeil = null;
  }
}
