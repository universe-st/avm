import type { UIScene } from '@phaser-mvvm/phaser';
import { watch } from '@phaser-mvvm/core';
import type { ControlSettings } from '../app/settings';
import { isPointerOnUiControl } from './ui-pointer-guard';
import { effectiveStick, stickArea, type ActionSlot } from './control-layout';
import Phaser from 'phaser';
import type { MapPoint } from '../map/types';
import { LAYERS } from '../render/layers';
import { AVM_THEME } from '../theme/theme';
import { CARD_TOKENS } from '../theme/avm-tokens';
import { getViewportPlan } from '../app/viewport';
import { nextGraphicsBakeKey } from '../render/graphics-bake';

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
 * 摇杆反馈状态（A06）：
 * - `walk` 平常走路（鎏金外圈）；
 * - `run` 已进入跑步（更亮的焦点金 + 更粗外圈 + 外扩光圈）；
 * - `sneak` 潜行（苔绿外圈与帽芯，和跑步的暖金一眼分开）。
 */
export type JoystickMode = 'walk' | 'run' | 'sneak';

/**
 * 探索摇杆。固定模式按底座距离激活，浮动模式在移动侧下方按下时记录临时原点。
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
  private center: MapPoint;
  private origin: MapPoint;
  private readonly stopWatching: () => void;
  /**
   * 摇杆底座/帽改为离屏烘焙的 Image（性能优化 2027-01-01）：原实现两块 Graphics 每帧
   * 由 GraphicsWebGLRenderer 重新三角化圆/弧/短刻度（base 77 条 + knob 40 条指令，
   * 实测约 0.45 ms/帧，所有探索场景常驻）。现在按「模式 × 按下态」最多 6 种变体
   * 各烘焙一张小贴图（base ≈236px、knob ≈88px 见方），运行时只切 key/换位置。
   */
  private readonly base: Phaser.GameObjects.Image;
  private readonly knob: Phaser.GameObjects.Image;
  private readonly texturePrefix: string;
  private readonly textures: string[] = [];
  private pointerId: number | null = null;
  private enabled = true;
  /** 当前反馈状态；场景每帧幂等收敛（`setMode` 只在变化时重画）。 */
  private modeValue: JoystickMode = 'walk';
  /** 摇杆帽当前落点（模式切换时要按原位重画，不能把它弹回中心）。 */
  private knobPoint: MapPoint;
  /** 只读：现在摇杆能不能推（DEV 验收 / 场景断言「对话结束控制权还回来了」）。 */
  get isEnabled(): boolean {
    return this.enabled;
  }
  private vectorValue: MapPoint = { x: 0, y: 0 };
  /** 上次对齐安全区所需的最少数字：只比较四边与视口尺寸，不逐帧重算按钮弧几何。 */
  private layoutSafeTop = 0;
  private layoutSafeBottom = 0;
  private layoutSafeLeft = 0;
  private layoutSafeRight = 0;
  private layoutWidth = 0;
  private layoutHeight = 0;

  constructor(
    private readonly scene: UIScene,
    private readonly controls: ControlSettings,
    private readonly actionWidth: () => number,
    private readonly radius = 96,
    /** 屏幕设计坐标里属于按钮（含禁用/隐藏占位）的矩形；落在这里的按下不归摇杆。 */
    private readonly blockedRects: () => readonly ActionSlot[] = () => [],
  ) {
    this.center = this.origin = this.knobPoint = this.area().home;
    this.stopWatching = watch(controls, () => this.reset(), { deep: true });
    scene.scale.on('resize', this.reset, this);
    this.texturePrefix = nextGraphicsBakeKey('joystick');
    this.base = scene.add.image(this.center.x, this.center.y, this.baseTexture(false));
    this.base.setDepth(LAYERS.input);
    this.base.setScrollFactor(0);

    this.knob = scene.add.image(this.center.x, this.center.y, this.knobTexture(false));
    this.knob.setDepth(LAYERS.input + 1);
    this.knob.setScrollFactor(0);
    this.reset();
    // 初始化时记下当前安全区与视口，首个 UPDATE 不会误把持指的摇杆清掉。
    this.captureLayoutNumbers();

    scene.input.on('pointerdown', this.onPointerDown, this);
    scene.input.on('pointermove', this.onPointerMove, this);
    scene.input.on('pointerup', this.onPointerUp, this);
    scene.input.on('pointerupoutside', this.onPointerUp, this);
    scene.input.on('gameout', this.onMouseOut, this);
    scene.game.events.on(Phaser.Core.Events.BLUR, this.reset, this);
    // 安全区在运行中被容器重新排版（不总伴随 `scale.resize`）时，轮盘 home 也要跟着走。
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.syncLayout, this);
  }

  /** 记下当前安全区四边与设计尺寸（只在初始化 / 检测到变化时调用）。 */
  private captureLayoutNumbers(): void {
    const safe = this.scene.mvvm.root.safeAreaInsets;
    const plan = getViewportPlan();
    this.layoutSafeTop = safe.top;
    this.layoutSafeBottom = safe.bottom;
    this.layoutSafeLeft = safe.left;
    this.layoutSafeRight = safe.right;
    this.layoutWidth = plan.designWidth;
    this.layoutHeight = plan.designHeight;
  }

  /**
   * 每帧校验轮盘的锚点是否还和当前安全区 / 视口一致。
   *
   * `UIRoot` 在 resize 时更新 `safeAreaInsets`，但 HUD 盒的排布也可能在其它时机变化；
   * 轮盘缓存了中心点，不校验就会和按钮弧错位（实测底部安全区 63px 时明显）。
   * 这里只比较六个数字（四边 + 设计宽高），不重算 `area()` / 按钮弧；布局切换由
   * `watch(controls)` 的 `reset()` 负责。平时是 6 次数值比较，无逐帧数组/字符串分配。
   */
  private syncLayout(): void {
    const safe = this.scene.mvvm.root.safeAreaInsets;
    const plan = getViewportPlan();
    if (
      safe.top === this.layoutSafeTop
      && safe.bottom === this.layoutSafeBottom
      && safe.left === this.layoutSafeLeft
      && safe.right === this.layoutSafeRight
      && plan.designWidth === this.layoutWidth
      && plan.designHeight === this.layoutHeight
    ) return;
    this.captureLayoutNumbers();
    this.reset();
  }

  /** 这次的按下点是否落在按钮（含禁用 / 隐藏占位）矩形里。 */
  private onActionRect(point: MapPoint): boolean {
    const rects = this.blockedRects();
    for (const rect of rects) {
      if (
        point.x >= rect.left - 0.5 && point.x <= rect.left + rect.width + 0.5
        && point.y >= rect.top - 0.5 && point.y <= rect.top + rect.height + 0.5
      ) return true;
    }
    return false;
  }

  private area() {
    const { designWidth, designHeight } = getViewportPlan();
    return stickArea(this.controls, designWidth, designHeight, this.scene.mvvm.root.safeAreaInsets,
      this.actionWidth(), this.radius);
  }

  private gesture: Phaser.GameObjects.Graphics | undefined;
  private gestureProgress: number | null = null;

  /** 指尖沿箭头拖动，仅绘图。按住时立即让位给真实摇杆。 */
  showGesture(progress: number | null): void {
    if (progress === null || this.active || !this.enabled) {
      if (this.gestureProgress !== null) this.gesture?.clear();
      this.gestureProgress = null;
      return;
    }
    if (this.gestureProgress === progress) return;
    this.gestureProgress = progress;
    const g = this.gesture ??= this.scene.add.graphics().setScrollFactor(0).setDepth(LAYERS.input + 2);
    const { focusRing, background, text } = AVM_THEME.colors;
    g.clear().setPosition(this.center.x, this.center.y).setScale(this.knob.scaleX);
    g.lineStyle(7, background).lineBetween(0, 0, 64, -64);
    g.lineStyle(4, focusRing).lineBetween(0, 0, 64, -64);
    g.fillStyle(focusRing).fillTriangle(76, -76, 47, -69, 69, -47);
    const x = progress * 42;
    g.fillStyle(background).fillCircle(x, -x, 17);
    g.lineStyle(4, text).strokeCircle(x, -x, 15);
    g.fillStyle(text).fillRoundedRect(x - 7, -x - 6, 14, 42, 7);
    g.fillRoundedRect(x - 7, -x + 18, 42, 36, 11);
    g.fillTriangle(x - 21, -x + 23, x + 3, -x + 30, x + 3, -x + 52);
  }

  get vector(): MapPoint {
    return this.vectorValue;
  }

  /** 强引导只接收底座内开始的拖动。复用正常摇杆的限幅、视觉缩放和回中。 */
  get guideBounds() {
    const r = (this.radius + BASE_RIM) * this.knob.scaleX;
    return { x: this.center.x - r, y: this.center.y - r, width: 2 * r, height: 2 * r };
  }

  guideDrag(dx: number, dy: number): void {
    if (!this.enabled) return;
    this.pointerId = -1;
    this.drawBase(true);
    this.updateVector(dx, dy);
  }

  guideRelease(): void {
    if (this.pointerId === -1) this.reset();
  }

  get active(): boolean {
    return this.pointerId !== null;
  }

  get mode(): JoystickMode {
    return this.modeValue;
  }

  /**
   * 收敛摇杆反馈状态（A06）：跑步外圈变化 / 潜行配色。
   *
   * 幂等：只有状态变化才重画，场景可以每帧调用；正在推时按帽子原位重画，
   * 不会因为换色把帽子弹回中心。
   */
  setMode(mode: JoystickMode): void {
    if (this.modeValue === mode) return;
    this.modeValue = mode;
    const active = this.pointerId !== null;
    this.drawBase(active);
    this.drawKnob(this.knobPoint, active);
  }

  /**
   * 这次 `pointerdown` 是否落在摇杆的激活区（固定模式另限底座半径 1.55×radius）。
   *
   * 场景的「点屏幕任意处推进对话」会把摇杆那一下也收进来；探索场景用它区分
   * 「玩家在推摇杆」与「玩家在点画面推进」，避免摇杆按下时顺带触发推进/收卡。
   * 禁用状态下摇杆不消费指针（和 `onPointerDown` 的 `!this.enabled` 一致）。
   */
  containsPointer(pointer: Phaser.Input.Pointer): boolean {
    if (!this.enabled) return false;
    const point = this.pointerPoint(pointer);
    if (!this.area().accepts(point)) return false;
    // 扇形下按钮贴着轮盘、落进 1.55×半径的激活圈：按钮（含禁用/隐藏占位）优先于摇杆。
    if (this.onActionRect(point)) return false;
    if (effectiveStick(this.controls) === 'floating') return true;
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
    this.stopWatching();
    this.scene.scale.off('resize', this.reset, this);
    this.scene.input.off('pointerdown', this.onPointerDown, this);
    this.scene.input.off('pointermove', this.onPointerMove, this);
    this.scene.input.off('pointerup', this.onPointerUp, this);
    this.scene.input.off('pointerupoutside', this.onPointerUp, this);
    this.scene.input.off('gameout', this.onMouseOut, this);
    this.scene.game.events.off(Phaser.Core.Events.BLUR, this.reset, this);
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.syncLayout, this);
    this.base.destroy();
    this.gesture?.destroy();
    this.knob.destroy();
    for (const key of this.textures) {
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    }
    this.textures.length = 0;
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.enabled || this.pointerId !== null) return;
    if (!pointer.wasTouch && pointer.button !== 0) return;
    if (!this.containsPointer(pointer) || isPointerOnUiControl(this.scene, pointer)) return;
    if (effectiveStick(this.controls) === 'floating') {
      this.origin = this.pointerPoint(pointer);
      this.center = this.area().visual(this.origin);
    }
    this.fitGraphics();
    this.pointerId = pointer.id;
    this.drawBase(true);
    this.updateFromPointer(pointer);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.enabled || this.pointerId !== pointer.id) return;
    this.updateFromPointer(pointer);
  }

  private onMouseOut(): void {
    // gameout 首参是时间戳，且鼠标移出不能打断触屏摇杆。
    if (this.pointerId === 0) this.reset();
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.pointerId !== pointer.id) return;
    this.reset();
  }

  private pointerPoint(pointer: Phaser.Input.Pointer): MapPoint {
    const scale = getViewportPlan().scale || 1;
    return { x: pointer.x / scale, y: pointer.y / scale };
  }

  private updateFromPointer(pointer: Phaser.Input.Pointer): void {
    const point = this.pointerPoint(pointer);
    this.updateVector(point.x - this.origin.x, point.y - this.origin.y);
  }

  private updateVector(dx: number, dy: number): void {
    const length = Math.hypot(dx, dy);
    if (length > this.radius) {
      dx = (dx / length) * this.radius;
      dy = (dy / length) * this.radius;
    }
    this.vectorValue = { x: dx / this.radius, y: dy / this.radius };
    this.knobPoint = { x: this.center.x + dx, y: this.center.y + dy };
    this.drawKnob(this.knobPoint, true);
  }

  /** 当前「模式 × 按下态」的底座烘焙贴图 key（首次用到时才生成）。 */
  private baseTexture(active: boolean): string {
    const key = `${this.texturePrefix}-base-${this.modeValue}-${active ? 1 : 0}`;
    if (!this.scene.textures.exists(key)) {
      const half = this.radius + BASE_RIM + 10;
      const size = half * 2;
      // 不加入显示列表的临时 Graphics：只用来 generateTexture，不参与渲染（也不影响可见性语义）。
      const g = new Phaser.GameObjects.Graphics(this.scene);
      this.paintBase(g, half, half, active);
      g.generateTexture(key, size, size);
      g.destroy();
      this.scene.textures.get(key)?.setFilter(Phaser.Textures.FilterMode.LINEAR);
      this.textures.push(key);
    }
    return key;
  }

  /** 当前「模式 × 按下态」的摇杆帽烘焙贴图 key（首次用到时才生成）。 */
  private knobTexture(active: boolean): string {
    const key = `${this.texturePrefix}-knob-${this.modeValue}-${active ? 1 : 0}`;
    if (!this.scene.textures.exists(key)) {
      const half = KNOB_RADIUS + 8;
      const size = half * 2;
      const g = new Phaser.GameObjects.Graphics(this.scene);
      this.paintKnob(g, half, half, active);
      g.generateTexture(key, size, size);
      g.destroy();
      this.scene.textures.get(key)?.setFilter(Phaser.Textures.FilterMode.LINEAR);
      this.textures.push(key);
    }
    return key;
  }

  /**
   * 底座：墨色底盘 + 外环 + 内环 + 四向刻度。
   *
   * 底盘是**实色圆**（这是输入控件的硬边造型，不是柔光）；柔光一律走 `fx-kit` 的 canvas 渐变。
   * `active` = 正在推：外环与刻度再亮一档。
   */
  private drawBase(active: boolean): void {
    const key = this.baseTexture(active);
    if (this.base.texture.key !== key) this.base.setTexture(key);
    const { scale } = this.area();
    this.base.setScale(scale).setPosition(this.center.x, this.center.y);
  }

  /** 底座矢量画法（以 (cx,cy) 为圆心；只用于烘焙贴图，运行期不再每帧三角化）。 */
  private paintBase(base: Phaser.GameObjects.Graphics, cx: number, cy: number, active: boolean): void {
    const { radius } = this;
    const outer = radius + BASE_RIM;
    const running = this.modeValue === 'run';
    const sneaking = this.modeValue === 'sneak';
    const accent = sneaking ? AVM_THEME.colors.success : CARD_TOKENS.gold;
    base.fillStyle(AVM_THEME.colors.background, running ? 0.62 : active ? 0.58 : 0.5);
    base.fillCircle(cx, cy, outer);
    base.lineStyle(running ? 4 : 2, running ? AVM_THEME.colors.focusRing : accent, active ? 0.95 : 0.7);
    base.strokeCircle(cx, cy, outer);
    base.lineStyle(1, accent, active ? 0.5 : 0.34);
    base.strokeCircle(cx, cy, radius);
    // 四向刻度：画在内环与外环之间的带里，四道短金线。
    base.lineStyle(running ? 4 : 3, running ? AVM_THEME.colors.focusRing : accent, active ? 1 : 0.88);
    for (const [dx, dy] of CARDINALS) {
      base.beginPath();
      base.moveTo(cx + dx * (radius + 3), cy + dy * (radius + 3));
      base.lineTo(cx + dx * (outer - 4), cy + dy * (outer - 4));
      base.strokePath();
    }
    // 跑步：外圈再套一道细光圈，和「走」的粗细差拉开一档。
    if (running) {
      base.lineStyle(1, AVM_THEME.colors.focusRing, 0.36);
      base.strokeCircle(cx, cy, outer + 4);
    }
    // 潜行：内圈加一道苔绿细环，颜色与速度都跟走路区分开。
    if (sneaking) {
      base.lineStyle(2, AVM_THEME.colors.success, 0.34);
      base.strokeCircle(cx, cy, radius - 9);
    }
  }

  /** 摇杆帽矢量画法（以 (cx,cy) 为圆心；只用于烘焙贴图）。 */
  private paintKnob(knob: Phaser.GameObjects.Graphics, cx: number, cy: number, active: boolean): void {
    const running = this.modeValue === 'run';
    const sneaking = this.modeValue === 'sneak';
    const accent = sneaking ? AVM_THEME.colors.success : CARD_TOKENS.gold;
    knob.fillStyle(AVM_THEME.colors.text, active ? 0.36 : 0.28);
    knob.fillCircle(cx, cy, KNOB_RADIUS);
    knob.lineStyle(3, accent, 0.95);
    knob.strokeCircle(cx, cy, KNOB_RADIUS);
    knob.fillStyle(sneaking ? AVM_THEME.colors.success : CARD_TOKENS.gold, active ? 0.46 : 0.32);
    knob.fillCircle(cx, cy, KNOB_CORE_RADIUS);
    if (running) {
      knob.lineStyle(2, AVM_THEME.colors.focusRing, 0.5);
      knob.strokeCircle(cx, cy, KNOB_RADIUS + 4);
    }
  }

  private drawKnob(point: MapPoint, active: boolean): void {
    const key = this.knobTexture(active);
    if (this.knob.texture.key !== key) this.knob.setTexture(key);
    const { scale } = this.area();
    this.knob.setScale(scale).setPosition(point.x, point.y);
  }

  private fitGraphics(): void {
    const { scale } = this.area();
    this.base.setScale(scale).setPosition(this.center.x, this.center.y);
    this.knob.setScale(scale).setPosition(this.knobPoint.x, this.knobPoint.y);
  }

  private reset(): void {
    this.showGesture(null);
    this.center = this.origin = this.area().home;
    this.knobPoint = { ...this.center };
    this.fitGraphics();
    this.pointerId = null;
    this.vectorValue = { x: 0, y: 0 };
    this.drawBase(false);
    this.drawKnob(this.knobPoint, false);
  }
}
