import Phaser from 'phaser';
import type { MapPoint } from '../map/types';
import { LAYERS } from '../render/layers';
import { AVM_THEME } from '../theme/theme';
import { CARD_TOKENS } from '../theme/avm-tokens';
import { getViewportPlan } from '../app/viewport';

/** 按下点多远以内算“推摇杆”：1.55×半径（底座外圈 18px 再留一点余量）。 */
const JOYSTICK_ACTIVATION_FACTOR = 1.55;

/** 底座外圈比活动半径多出来的这一圈（设计 px）：外环与四向刻度都画在这条带里。 */
const BASE_RIM = 18;
/** 摇杆帽半径 / 帽心圆半径（设计 px）。 */
const KNOB_RADIUS = 38;
const KNOB_CORE_RADIUS = 20;

/** 四向刻度：上 / 右 / 下 / 左。 */
const CARDINALS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/**
 * 触屏浮动摇杆；只在按下点附近激活，不占用整块屏幕。
 *
 * 2026-12-12「全面美化」：原来启用态也淡得像禁用态（底座墨色 0.34、外环金 0.28、内环 0.16、
 * 帽面纸白 0.22），压在暖色木地板上几乎看不见。现在：
 * - 底座垫一层更实的墨色，外环 / 内环 / 帽描边都提了一档对比；
 * - 外圈带里加**四向刻度**（上右下左四道短金线），一眼看出「能往哪推」；
 * - 推着的时候底座与帽再亮一档（松手回落），按下有反馈；
 * - **禁用仍然只是变暗、不消失**（`setEnabled` 的语义一个字没改）。
 *
 * 颜色只取主题令牌：`AVM_THEME.colors.background`（墨）/ `CARD_TOKENS.gold`（鎏金）/
 * `AVM_THEME.colors.text`（宣纸白）——与旧版 `cinematic.ts` 的 `INK` / `GOLD` / `PAPER` 数值相同，
 * 御膳房共用的这只摇杆观感只有对比度变化。
 */
export class VirtualJoystick {
  private readonly scene: Phaser.Scene;
  private readonly center: MapPoint;
  private readonly radius: number;
  private readonly screenSpace: boolean;
  private readonly base: Phaser.GameObjects.Graphics;
  private readonly knob: Phaser.GameObjects.Graphics;
  private pointerId: number | null = null;
  private enabled = true;
  /** 只读：现在摇杆能不能推（DEV 验收 / 场景断言「对话结束控制权还回来了」）。 */
  get isEnabled(): boolean {
    return this.enabled;
  }
  private vectorValue: MapPoint = { x: 0, y: 0 };

  constructor(
    scene: Phaser.Scene,
    center: MapPoint,
    radius = 96,
    options: { screenSpace?: boolean } = {},
  ) {
    this.scene = scene;
    this.center = center;
    this.radius = radius;
    this.screenSpace = options.screenSpace === true;

    this.base = scene.add.graphics().setDepth(LAYERS.input);
    if (this.screenSpace) this.base.setScrollFactor(0);
    this.drawBase(false);

    this.knob = scene.add.graphics().setDepth(LAYERS.input + 1);
    if (this.screenSpace) this.knob.setScrollFactor(0);
    this.drawKnob(center, false);

    scene.input.on('pointerdown', this.onPointerDown, this);
    scene.input.on('pointermove', this.onPointerMove, this);
    scene.input.on('pointerup', this.onPointerUp, this);
    scene.input.on('gameout', this.onPointerUp, this);
  }

  get vector(): MapPoint {
    return this.vectorValue;
  }

  get active(): boolean {
    return this.pointerId !== null;
  }

  /**
   * 这次 `pointerdown` 是否落在摇杆的激活区（按下点半径 1.55×radius）。
   *
   * 场景的「点屏幕任意处推进对话」会把摇杆那一下也收进来；探索场景用它区分
   * 「玩家在推摇杆」与「玩家在点画面推进」，避免摇杆按下时顺带触发推进/收卡。
   * 禁用状态下摇杆不消费指针（和 `onPointerDown` 的 `!this.enabled` 一致）。
   */
  containsPointer(pointer: Phaser.Input.Pointer): boolean {
    if (!this.enabled) return false;
    const point = this.pointerPoint(pointer);
    const limit = this.radius * JOYSTICK_ACTIVATION_FACTOR;
    return (
      Phaser.Math.Distance.Between(point.x, point.y, this.center.x, this.center.y) <= limit
    );
  }

  /**
   * 开关摇杆。
   *
   * **禁用只是变暗、不是消失**：原来直接 setVisible(false)，于是每一次对话、每一段过场，
   * 左下角那块操作区就整个没了——手机上看起来像「UI 没加载出来」。
   * 玩家需要始终看到「移动控制在这儿」，只是现在按不动。
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.base.setVisible(true).setAlpha(enabled ? 1 : 0.4);
    this.knob.setVisible(true).setAlpha(enabled ? 1 : 0.32);
    if (!enabled) this.reset();
  }

  /**
   * 幂等开关：状态没变就什么都不做。
   *
   * 场景每帧把「能不能动」收敛到当前状态（`Ch01KitchenScene.restoreControl()`）时用这个，
   * 不用在场景里另存一份缓存——缓存一旦和直接 `setEnabled(false)` 的调用点失同步，
   * 就会出现「对话结束摇杆还是灰的」（2026-11-29 锅盖卡人就是这么来的）。
   */
  syncEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.setEnabled(enabled);
  }

  destroy(): void {
    this.scene.input.off('pointerdown', this.onPointerDown, this);
    this.scene.input.off('pointermove', this.onPointerMove, this);
    this.scene.input.off('pointerup', this.onPointerUp, this);
    this.scene.input.off('gameout', this.onPointerUp, this);
    this.base.destroy();
    this.knob.destroy();
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.enabled || this.pointerId !== null) return;
    const point = this.pointerPoint(pointer);
    const distance = Phaser.Math.Distance.Between(
      point.x,
      point.y,
      this.center.x,
      this.center.y,
    );
    if (distance > this.radius * JOYSTICK_ACTIVATION_FACTOR) return;
    this.pointerId = pointer.id;
    this.drawBase(true);
    this.updateFromPointer(pointer);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.enabled || this.pointerId !== pointer.id) return;
    this.updateFromPointer(pointer);
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.pointerId !== pointer.id) return;
    this.reset();
  }

  private pointerPoint(pointer: Phaser.Input.Pointer): MapPoint {
    if (!this.screenSpace) return { x: pointer.worldX, y: pointer.worldY };
    const scale = getViewportPlan().scale || 1;
    return { x: pointer.x / scale, y: pointer.y / scale };
  }

  private updateFromPointer(pointer: Phaser.Input.Pointer): void {
    const point = this.pointerPoint(pointer);
    let dx = point.x - this.center.x;
    let dy = point.y - this.center.y;
    const length = Math.hypot(dx, dy);
    if (length > this.radius) {
      dx = (dx / length) * this.radius;
      dy = (dy / length) * this.radius;
    }
    this.vectorValue = { x: dx / this.radius, y: dy / this.radius };
    this.drawKnob({ x: this.center.x + dx, y: this.center.y + dy }, true);
  }

  /**
   * 底座：墨色底盘 + 外环 + 内环 + 四向刻度。
   *
   * 底盘是**实色圆**（这是输入控件的硬边造型，不是柔光）；柔光一律走 `fx-kit` 的 canvas 渐变。
   * `active` = 正在推：外环与刻度再亮一档。
   */
  private drawBase(active: boolean): void {
    const { center, radius } = this;
    const outer = radius + BASE_RIM;
    const base = this.base;
    base.clear();
    base.fillStyle(AVM_THEME.colors.background, active ? 0.58 : 0.5);
    base.fillCircle(center.x, center.y, outer);
    base.lineStyle(2, CARD_TOKENS.gold, active ? 0.95 : 0.7);
    base.strokeCircle(center.x, center.y, outer);
    base.lineStyle(1, CARD_TOKENS.gold, active ? 0.5 : 0.34);
    base.strokeCircle(center.x, center.y, radius);
    // 四向刻度：画在内环与外环之间的带里，四道短金线。
    base.lineStyle(3, CARD_TOKENS.gold, active ? 1 : 0.88);
    for (const [dx, dy] of CARDINALS) {
      base.beginPath();
      base.moveTo(center.x + dx * (radius + 3), center.y + dy * (radius + 3));
      base.lineTo(center.x + dx * (outer - 4), center.y + dy * (outer - 4));
      base.strokePath();
    }
  }

  private drawKnob(point: MapPoint, active: boolean): void {
    const knob = this.knob;
    knob.clear();
    knob.fillStyle(AVM_THEME.colors.text, active ? 0.36 : 0.28);
    knob.fillCircle(point.x, point.y, KNOB_RADIUS);
    knob.lineStyle(3, CARD_TOKENS.gold, 0.95);
    knob.strokeCircle(point.x, point.y, KNOB_RADIUS);
    knob.fillStyle(CARD_TOKENS.gold, active ? 0.46 : 0.32);
    knob.fillCircle(point.x, point.y, KNOB_CORE_RADIUS);
  }

  private reset(): void {
    const wasActive = this.pointerId !== null;
    this.pointerId = null;
    this.vectorValue = { x: 0, y: 0 };
    if (wasActive) this.drawBase(false);
    this.drawKnob(this.center, false);
  }
}
