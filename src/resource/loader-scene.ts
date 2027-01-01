import Phaser from 'phaser';
import { SCENE_KEYS } from '../app/scene-keys';
import { applyCamera, getViewportPlan } from '../app/viewport';
import { resolveReducedMotion } from '../app/settings';
import type { LoadState } from '../assets/types';
import { AVM_THEME } from '../theme/theme';
import { MOTION_TOKENS, cssColor } from '../theme/avm-tokens';
import { addSoftGlow } from '../ui/fx-kit';
import { assetService } from './asset-service';
import { loaderVisibility } from './gate';
import { gateOverlay, shouldHideAfterStandby } from './gate-overlay';
import { ProgressMotion, progressPercent } from './progress-motion';

const FONT = '"PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
/** 方舟像素字体的家族名：index.html 的 `@font-face` 声明，boot-scene / theme 按同一个名字引用。 */
const PIXEL_FONT_FAMILY = 'Ark Pixel 12px';
/** 像素字体优先，字体里缺的字回系统字体栈（Ark Pixel 12px 仍在开发，缺少量常用字）。 */
const PIXEL_FONT_STACK = `"${PIXEL_FONT_FAMILY}", ${FONT}`;
/** 加载页的 UI 色一律取主题令牌（鎏金 / 宣纸白 / 灰字 / 轨道 / 墨底）。 */
const GOLD = AVM_THEME.colors.primary;
const PAPER = AVM_THEME.colors.text;
const MUTED = AVM_THEME.colors.textMuted;
const TRACK = AVM_THEME.colors.surfaceHover;
const INK = AVM_THEME.colors.background;
const DANGER = AVM_THEME.colors.danger;
/** 星点与冷光的氛围色（不是 UI 色）：冷白星点、冷蓝柔光。 */
const STAR_COLOR = 0xdfe6ff;
const COOL_GLOW = 0x8ea6ff;

/** 星点数量（一张 Graphics 画完，不逐帧 new 对象）。 */
const STAR_COUNT = 72;
/** 星点漂移 / 闪烁的最小与最大速度（设计 px/s）与周期（ms）。 */
const STAR_DRIFT_X = 3;
const STAR_DRIFT_Y_MIN = 1.5;
const STAR_DRIFT_Y_MAX = 6.5;
const STAR_PERIOD_MIN = 1400;
const STAR_PERIOD_MAX = 3600;

interface LoaderStar {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  period: number;
  alpha: number;
}

/**
 * 常驻加载场景：不参与玩法，只负责在资源批次进行时把进度画出来。
 *
 * 用 Phaser 原生对象而不是 phaser-mvvm 控件——加载 UI 自己不能依赖任何待加载资源，
 * 否则「加载字体/图集才能显示加载条」会变成死锁。
 */
export class LoaderScene extends Phaser.Scene {
  private overlay!: Phaser.GameObjects.Container;
  private backdrop!: Phaser.GameObjects.Rectangle;
  private statusText!: Phaser.GameObjects.Text;
  private percentText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private barTrack!: Phaser.GameObjects.Rectangle;
  private barFill!: Phaser.GameObjects.Rectangle;
  private barWidth = 480;
  private overlayVisible = false;
  private shownAt = 0;
  private pendingShow: Phaser.Time.TimerEvent | null = null;
  private pendingHide: Phaser.Time.TimerEvent | null = null;
  private unsubscribe: (() => void) | null = null;
  /**
   * 「切换场景进行中」的压罩（`AssetService.beginHandoff` / `endHandoff`）。
   *
   * 资源 ready 之后、新场景 `create()` 之前，主线程会被纹理上传/建对象堵住几百毫秒到几秒；
   * 加载页要是按原来的「ready + 120ms」撤掉，这段就是一块**纯黑**（2026-12-05 用户实测：
   * 开场 CG 点跳过之后黑屏很久才进寝室）。所以切换期间压住遮罩，等新场景画完第一帧再淡出。
   */
  private handoffHold = false;
  /** 备用态（没有资源批次在跑，但必须给玩家一个加载页）：呼吸节流。 */
  private standbyPulse: Phaser.Tweens.Tween | null = null;
  /** 加载页自己的几行文本：字体就绪后统一换像素字体（见 `refreshTextsWhenPixelFontReady`）。 */
  private texts: Phaser.GameObjects.Text[] = [];
  /** 星点：一张 Graphics 逐帧重绘（漂移 + 闪烁）；reduced 下只画一次静态构图。 */
  private starfield: Phaser.GameObjects.Graphics | null = null;
  private stars: LoaderStar[] = [];
  private starClock = 0;
  /** 标题背后的两团柔光（canvas 径向渐变贴图）；由本场景在 shutdown 时 destroy。 */
  private glows: Phaser.GameObjects.Image[] = [];
  /** 本次构建时读一次动效偏好（系统 `prefers-reduced-motion` + 游戏内「动效：减弱」）。 */
  private reduced = false;
  /** 进度条渐进/快进动效模型；状态回调 observe，逐帧 sample。 */
  private motion = new ProgressMotion();
  /** 最近一次收到的加载状态（逐帧采样进度动效用）。 */
  private latestState: LoadState | null = null;
  /** 备用态（切场补亮的一页，无真实进度）：期间不让进度模型覆盖 0.12 呼吸占位。 */
  private standby = false;

  constructor() {
    super(SCENE_KEYS.loader);
  }

  create(): void {
    applyCamera(this);
    this.scene.bringToTop();
    assetService.attach(this);
    this.build();
    this.refreshTextsWhenPixelFontReady();
    this.unsubscribe = assetService.onChange((state) => this.apply(state));
    // 过场（开场 CG）首帧没就绪时会 hold 住门禁；release 时立刻补撤（跳过 holdMs/淡出）。
    gateOverlay.setReleaseHandler(() => this.flushHeldHide());
    this.apply(assetService.state.value);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      gateOverlay.setReleaseHandler(null);
      this.unsubscribe?.();
      this.unsubscribe = null;
      // 柔光 / 星点是本场景自己建的（零资源依赖）：销毁责任在这里。
      for (const glow of this.glows) glow.destroy();
      this.glows = [];
      this.starfield?.destroy();
      this.starfield = null;
      this.stars = [];
    });
  }

  /**
   * 星点漂移 + 闪烁：只在遮罩亮着时逐帧重绘一张 Graphics（不新建对象）。
   *
   * reduced（系统 `prefers-reduced-motion` / 游戏内「动效：减弱」）下直接返回：
   * 构图留在 `build()` 画好的那一帧静态星野上。
   */
  override update(_time: number, delta: number): void {
    if (!this.overlayVisible || this.reduced) return;
    this.advanceProgress();
    const plan = getViewportPlan();
    const dt = Math.min(100, Math.max(0, delta)) / 1000;
    this.starClock += dt * 1000;
    for (const star of this.stars) {
      star.x += star.vx * dt;
      star.y += star.vy * dt;
      if (star.x < -4) star.x += plan.designWidth + 8;
      else if (star.x > plan.designWidth + 4) star.x -= plan.designWidth + 8;
      if (star.y < -4) star.y += plan.designHeight + 8;
      else if (star.y > plan.designHeight + 4) star.y -= plan.designHeight + 8;
    }
    this.drawStars();
  }

  private text(
    x: number,
    y: number,
    value: string,
    size: number,
    color: number,
    originX = 0,
    /** 是否在字体就绪后换成像素字体（只有 24 / 36 / 48 三档才该是 true）。 */
    pixel = true,
  ): Phaser.GameObjects.Text {
    const obj = this.add
      .text(x, y, value, {
        fontFamily: FONT,
        fontSize: `${size}px`,
        color: cssColor(color),
      })
      .setOrigin(originX, 0);
    obj.setResolution(getViewportPlan().scale);
    if (pixel) this.texts.push(obj);
    return obj;
  }

  /**
   * 字体就绪后把加载页自己的几行标题 / 提示文本换成方舟像素字体。
   *
   * 字体由页面 CSS 声明（index.html 的 `@font-face`），**不走场景 loader** —— 加载页必须
   * 保持零资源依赖（否则「加载字体才能显示加载条」会变成死锁）。
   * 字体永远不来（没声明 / 加载失败 / API 不可用）就保持系统字体栈，不阻断任何东西。
   */
  private refreshTextsWhenPixelFontReady(): void {
    try {
      if (typeof document === 'undefined' || typeof document.fonts?.load !== 'function') return;
      void document.fonts
        .load(`24px "${PIXEL_FONT_FAMILY}"`, '正在潜入梦域')
        .then((faces) => {
          // 空数组 = 这个家族没声明或没加载成功：保持系统字体。
          if (!faces || faces.length === 0) return;
          if (!this.sys?.isActive()) return;
          for (const obj of this.texts) {
            obj.setFontFamily(PIXEL_FONT_STACK);
            obj.updateText();
          }
        })
        .catch(() => {
          /* 字体加载失败：保持系统字体。 */
        });
    } catch {
      /* 字体 API 不可用：保持系统字体。 */
    }
  }

  private build(): void {
    const plan = getViewportPlan();
    const { designWidth: w, designHeight: h } = plan;
    // 场景实例会复用：重建时把上一轮的文本引用清掉（它们已经随场景销毁了）。
    this.texts = [];
    this.glows = [];
    this.reduced = resolveReducedMotion();
    this.starClock = 0;
    this.motion = new ProgressMotion();
    this.latestState = null;
    this.standby = false;

    this.overlay = this.add.container(0, 0).setDepth(10000);
    this.backdrop = this.add
      .rectangle(0, 0, w, h, INK, 0.97)
      .setOrigin(0, 0)
      .setInteractive();
    this.overlay.add(this.backdrop);

    // 星尘：纯 Graphics，零资源依赖；漂移与闪烁在 `update()` 里重绘这一张。
    this.starfield = this.add.graphics();
    this.overlay.add(this.starfield);
    this.seedStars(w, h);
    this.drawStars();

    /**
     * 标题背后的柔光：canvas 径向渐变贴图（`addSoftGlow`），**不再用 `fillCircle` 硬边圆盘**——
     * 硬边圆叠在墨底上就是一块灰色圆片。两团光错开呼吸周期（960 / 1180），
     * 免得同步成「一起亮一起灭」；reduced 下保持静态。
     */
    this.glows = [
      addSoftGlow(this, {
        x: w / 2,
        y: h * 0.42,
        radius: 340,
        color: COOL_GLOW,
        alpha: 0.2,
        falloff: 2.2,
        breatheMs: MOTION_TOKENS.breathMs,
        reduced: this.reduced,
        depth: 0,
      }),
      addSoftGlow(this, {
        x: w / 2,
        y: h * 0.42,
        radius: 220,
        color: GOLD,
        alpha: 0.16,
        falloff: 2.0,
        breatheMs: MOTION_TOKENS.breathAltMs,
        reduced: this.reduced,
        depth: 0,
      }),
    ];
    this.overlay.add(this.glows);

    // 标题 48px（像素字体只认 24 / 36 / 48 三档）；英文副题与底部提示是正文，留在主题字体。
    const title = this.text(w / 2, h * 0.32, '正在潜入梦域', 48, PAPER, 0.5).setOrigin(0.5, 0);
    this.overlay.add(title);

    const en = this.text(
      w / 2,
      h * 0.32 + 70,
      'D I V I N G   I N T O   T H E   D R E A M',
      18,
      MUTED,
      0.5,
      false,
    ).setOrigin(0.5, 0);
    this.overlay.add(en);

    const barY = h * 0.52;
    this.barWidth = Math.min(480, w - 200);
    const barX = (w - this.barWidth) / 2;
    this.barTrack = this.add
      .rectangle(barX, barY, this.barWidth, 10, TRACK, 1)
      .setOrigin(0, 0.5);
    this.barFill = this.add.rectangle(barX, barY, this.barWidth, 10, GOLD, 1).setOrigin(0, 0.5);
    this.barFill.scaleX = 0;
    this.overlay.add(this.barTrack);
    this.overlay.add(this.barFill);

    this.statusText = this.text(barX, barY + 30, '准备中…', 24, MUTED);
    this.percentText = this.text(barX + this.barWidth, barY + 30, '0%', 24, GOLD, 1).setOrigin(1, 0);
    this.overlay.add(this.statusText);
    this.overlay.add(this.percentText);

    this.hintText = this.text(
      w / 2,
      h - 110,
      '梦域规则由梦主的认知决定 · 矿工的核心是暗红色节点',
      22,
      MUTED,
      0.5,
      false,
    ).setOrigin(0.5, 0);
    this.overlay.add(this.hintText);

    this.overlay.setAlpha(0).setVisible(false);
    this.backdrop.disableInteractive();
  }

  /** 同 seed 同星野（不碰 `Math.random()`）：位置由线性同余发生器决定。 */
  private seedStars(w: number, h: number): void {
    let seed = 20261212;
    const random = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    this.stars = [];
    for (let i = 0; i < STAR_COUNT; i += 1) {
      this.stars.push({
        x: random() * w,
        y: random() * h,
        r: random() > 0.9 ? 1.6 : 1,
        vx: (random() * 2 - 1) * STAR_DRIFT_X,
        vy: -(STAR_DRIFT_Y_MIN + random() * (STAR_DRIFT_Y_MAX - STAR_DRIFT_Y_MIN)),
        phase: random() * Math.PI * 2,
        period: STAR_PERIOD_MIN + random() * (STAR_PERIOD_MAX - STAR_PERIOD_MIN),
        alpha: 0.3 + random() * 0.45,
      });
    }
  }

  private drawStars(): void {
    const graphics = this.starfield;
    if (!graphics) return;
    graphics.clear();
    for (const star of this.stars) {
      // reduced：静态亮度（不闪）。否则按各自周期闪烁，周期互不相同所以不会齐闪。
      const twinkle = this.reduced
        ? 0.8
        : 0.4 + 0.6 * (0.5 + 0.5 * Math.sin((this.starClock / star.period) * Math.PI * 2 + star.phase));
      graphics.fillStyle(STAR_COLOR, star.alpha * twinkle);
      graphics.fillCircle(star.x, star.y, star.r);
    }
  }

  private apply(state: LoadState): void {
    const now = performance.now();
    // 不论是否亮页（含 show:'never' 静默批次）都先喂给动效模型：
    // 中途 `revealLoading()` 亮页时条能按已流逝时间落到正确位置。
    if (state.phase === 'loading' || state.phase === 'ready') {
      this.motion.observe(now, state);
    }
    this.latestState = state;
    const visibility = loaderVisibility(state);
    /**
     * 静默批次（过场期间的预取）：不亮页、不抢文案。
     * `ready` 仍然要过一次 `scheduleHide`，把上一个门禁留下的遮罩按原有节奏收掉。
     */
    if (visibility === 'hidden') {
      if (state.phase === 'ready') this.scheduleHide(state);
      return;
    }
    if (state.phase === 'loading') {
      this.renderProgress(state);
      this.maybeShow(state);
      return;
    }
    if (state.phase === 'error') {
      this.renderProgress(state);
      this.showNow(true);
      this.statusText.setText(state.error ?? '资源加载失败');
      this.statusText.setColor(cssColor(DANGER));
      this.percentText.setText('—');
      return;
    }
    if (state.phase === 'ready') {
      this.renderProgress(state);
      this.scheduleHide(state);
    }
  }

  private renderProgress(state: LoadState): void {
    // 真实批次开始渲染：接管 `beginStandby` 的备用占位（停掉 0.12 呼吸与空百分比）。
    // 注意 `enterModule` 是先 `beginHandoff()` 再 `loadSceneResources()`，所以
    // 占位态与新批次的 loading 状态会先后脚到达，不能一直把它当作“无进度”挡住渐进。
    if (this.standby) {
      this.standby = false;
      this.standbyPulse?.remove();
      this.standbyPulse = null;
      this.barFill.setAlpha(1);
    }
    /**
     * 状态行**只给玩家看得懂的文案，不拼素材名 / bundle id**。
     *
     * `state.label` 是门禁文案（`GameModule.gate.title`，如「正在进入第一章 · 寝室」；
     * 舞台预览是「预览 · …」）——它本来就是写给玩家的，以前被写死的「正在载入…」盖掉了。
     * `state.currentLabel`（当前资源文件名）与 `state.bundles`（bundle id）**一个字都不拼**：
     * 拼上去就是「ch.01 · ch01_dorm_q.png」这种内部标识，玩家看了一头雾水。
     * 进度百分比和进度条已经足够表达「在加载」。
     */
    const label = state.label.trim();
    this.statusText.setText(label !== '' ? label : '正在载入…');
    this.statusText.setColor(cssColor(MUTED));
    // reduced（动效减弱）与 error 直接显示真实进度；其余走渐进/快进模型。
    if (this.reduced || state.phase === 'error') {
      this.paintProgress(state.progress, state);
      return;
    }
    this.paintProgress(this.motion.sample(performance.now(), state), state);
  }

  /** 把 0..1 的显示值画到填充条与百分比文字上（条与数字同源）。 */
  private paintProgress(value: number, state: LoadState): void {
    const shown = Math.min(1, Math.max(0, value));
    this.barFill.scaleX = shown;
    this.percentText.setText(`${progressPercent(shown, state.phase)}%`);
  }

  /** 每帧推进进度条：loading 逼近下一里程碑，ready 快进到 100；备用态/错误态不动。 */
  private advanceProgress(): void {
    if (this.standby) return;
    const state = this.latestState;
    if (!state || (state.phase !== 'loading' && state.phase !== 'ready')) return;
    this.paintProgress(this.motion.sample(performance.now(), state), state);
  }

  private maybeShow(state: LoadState): void {
    // `show: 'never'` 的静默批次在 `apply()` 里就被拦掉了，这里只处理会亮页的两档。
    // 新批次开始时取消「准备淡出」，否则加载页会在加载中途消失。
    this.pendingHide?.remove();
    this.pendingHide = null;
    if (state.show === 'always') {
      // 场景门禁：同步亮起，先盖住旧场景，再让新场景在遮罩后面 create。
      this.showNow(true);
      return;
    }
    if (this.overlayVisible || this.pendingShow) return;
    const delay = 120;
    this.pendingShow = this.time.delayedCall(delay, () => {
      this.pendingShow = null;
      this.showNow(false);
    });
  }

  private showNow(instant: boolean): void {
    this.pendingShow?.remove();
    this.pendingShow = null;
    this.pendingHide?.remove();
    this.pendingHide = null;
    this.tweens.killTweensOf(this.overlay);
    // 遮罩要盖住了：过场场景的「等撤罩」信号必须同步成 false。
    gateOverlay.markShown();

    if (this.overlayVisible) {
      this.overlay.setVisible(true).setAlpha(1);
      return;
    }

    this.overlayVisible = true;
    this.overlay.setVisible(true).setAlpha(instant ? 1 : 0);
    this.backdrop.setInteractive();
    this.shownAt = performance.now();
    if (!instant) this.tweens.add({ targets: this.overlay, alpha: 1, duration: 150 });
  }

  private scheduleHide(state: LoadState): void {
    // 加载在「延迟显示」窗口内就完成了：把待显示的定时器取消，不要闪一下。
    this.pendingShow?.remove();
    this.pendingShow = null;
    if (!this.overlayVisible) return;
    // 切换场景还没落地（新场景没画完第一帧）：先不撤，否则中途那段就是黑屏。
    // 压罩解除时 `endStandby()` 会统一撤掉，这里不需要记「待撤」。
    if (this.handoffHold) return;
    this.pendingHide?.remove();
    const minVisible = state.holdMs > 0 ? state.holdMs : 420;
    const elapsed = performance.now() - this.shownAt;
    const wait = Math.max(0, minVisible - elapsed) + 120;
    this.pendingHide = this.time.delayedCall(wait, () => {
      this.pendingHide = null;
      /**
       * 过场压着不让撤（首帧还没解码）：先不撤，等它 release。
       * 不这么做的话，慢网下遮罩会先走完自己的时间表，露出还没解出首帧的视频（黑一下）。
       */
      if (gateOverlay.isHeld) return;
      this.hideNow();
    });
  }

  /**
   * 切换场景开始：从这一刻起压住遮罩，直到 `endStandby()`。
   *
   * 两条来源共用它：
   * - 门禁批次本来就会亮页（`show:'always'`）→ 只压住不让撤；
   * - 缓存命中的静默切换（CG → 寝室）→ 这里主动把加载页亮起来，让「点跳过」之后
   *   先看到「正在进入…」而不是一块黑（玩家分不清黑屏和卡死）。
   */
  beginStandby(label: string | undefined): void {
    this.handoffHold = true;
    if (this.overlayVisible) return;
    this.standby = true;
    this.showNow(true);
    this.statusText.setText(label && label !== '' ? label : '正在载入…');
    this.statusText.setColor(cssColor(MUTED));
    this.percentText.setText('');
    this.barFill.scaleX = 0.12;
    this.standbyPulse?.remove();
    this.standbyPulse = this.tweens.add({
      targets: this.barFill,
      alpha: 0.35,
      duration: 620,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** 切换场景结束（新场景已画完第一帧）：解压并正常淡出。 */
  endStandby(): void {
    this.standbyPulse?.remove();
    this.standbyPulse = null;
    this.standby = false;
    this.barFill.setAlpha(1);
    this.handoffHold = false;
    // 无论 ready 事件有没有在压罩期间到过，这里都必须撤：备用态是我们自己亮起来的，
    // 不撤就会永远停在加载页上。但 CG 首帧还没就绪时会 hold 门禁，这时由 release 接管撤罩。
    if (shouldHideAfterStandby(this.overlayVisible, gateOverlay.isHeld)) this.hideNow();
  }

  /**
   * 过场 release 后的补撤：首帧已经解码好了，立刻撤罩（不等 holdMs，也不淡出），
   * 否则 CG 会在遮罩后面白白播掉一段。
   */
  private flushHeldHide(): void {
    if (!this.overlayVisible) return;
    this.hideNow(true);
  }

  /**
   * 收起遮罩。`instant` 供开场 CG 用：首帧已经解码时不必再等 200ms 淡出，
   * 否则「等撤罩再起播」会把整条流程拉长一个淡出时长（见 `resource/gate-overlay.ts`）。
   */
  private hideNow(instant = false): void {
    // 提前撤罩时要清掉还排着的「淡出」定时器，否则它以后可能误伤下一个门禁。
    this.pendingHide?.remove();
    this.pendingHide = null;
    if (!this.overlayVisible) {
      gateOverlay.markHidden();
      return;
    }
    this.tweens.killTweensOf(this.overlay);
    const settle = (): void => {
      this.overlay.setVisible(false);
      this.backdrop.disableInteractive();
      this.overlayVisible = false;
      gateOverlay.markHidden();
    };
    if (instant) {
      this.overlay.setAlpha(0);
      settle();
      return;
    }
    this.tweens.add({
      targets: this.overlay,
      alpha: 0,
      duration: 200,
      onComplete: settle,
    });
  }
}
