import Phaser from 'phaser';
import { ref } from '@phaser-mvvm/core';
import { UIScene } from '@phaser-mvvm/phaser';
import { TOUCH } from '../theme/touch-layout';
import { Branch, Button, Column, Row, Text } from '@phaser-mvvm/widgets/compose';
import { SCENE_KEYS } from '../app/scene-keys';
import { enterModule } from '../app/director';
import { planCgExit, runCgHandoff, type CgExitReason } from '../app/cg-handoff';
import { MODULES } from '../app/modules';
import { applyCamera, getViewportPlan } from '../app/viewport';
import { resolveReducedMotion } from '../app/settings';
import { audioDirector } from '../audio/audio-director';
import { isPointerOnUiControl } from '../ui/ui-pointer-guard';
import { routeUiAdvanceKey } from '../ui/ui-key-guard';
import { bgmManager } from '../audio/bgm-manager';
import { assetService } from '../resource/asset-service';
import { gateOverlay } from '../resource/gate-overlay';
import { startCgWhenRevealed, type CgRevealHandle } from '../app/cg-reveal';
import { SCREEN_LAYERS } from '../render/layers';
import { AVM_THEME } from '../theme/theme';
import { cssColor, displayFontStyle } from '../theme/avm-tokens';
import { CH01_END_CARD } from '../story/ch01-dorm';
import { addTextBacking } from '../ui/cinematic';
import { drawFrameRule } from '../ui/stage-frame';
import {
  canCaptureFrame,
  mountPixelTransition,
  type PixelTransitionHandle,
} from '../ui/pixel-transition';
import { mountVideoSurface, whenFirstFrameDecoded, type VideoSurfaceHandle } from '../ui/video-surface';

const VIDEO_KEY = 'video.ch01.opening';
const CANVAS_Z = '2';
/** 视频「卡住」判定：连续这么多次（每次 1.5s）时间不走，就当它播不动了。 */
const STALL_CHECKS = 3;
/** 被系统暂停后最多尝试续播几次，还不行就直接进寝室，别把人锁在最后一帧。 */
const RESUME_ATTEMPTS = 2;

/** 成片是 9:16（720×1280）；前景层 `object-fit: contain` 之后，上下露出来的就是画框带。 */
const VIDEO_ASPECT = 9 / 16;
/** 进度细线：粗 2px，贴在画面下沿往下的画框带里（带子太矮时贴屏幕底）。 */
const PROGRESS_THICKNESS = 2;
/** 章节字卡：像素字体 36（24 / 36 / 48 三档之一）。 */
const CHAPTER_CARD_SIZE = 36;
/**
 * 字卡时间线（**视频时间**，秒）：0.3 起淡入、停留到 3.3、3.74 淡完。
 *
 * 按 `video.currentTime` 算，不挂 tween：tween 走 Phaser 的平滑帧时钟，主线程被截图 / 解码卡一下
 * 就会比视频慢半拍，字卡会拖到片子后半段才消失。跟着视频时间走，暂停 / 卡顿时字卡也停在同一帧上。
 */
const CHAPTER_CARD_IN_START = 0.3;
const CHAPTER_CARD_IN_END = 0.72;
const CHAPTER_CARD_OUT_START = 3.32;
const CHAPTER_CARD_OUT_END = 3.74;
const CHAPTER_CARD_RULE_WIDTH = 320;

/** 前景视频在设计框里的矩形（contain 几何）：画框线、章节字卡、进度细线都按它定位。 */
function videoFrameRect(): { x: number; y: number; width: number; height: number } {
  const plan = getViewportPlan();
  const height = Math.min(plan.designHeight, plan.designWidth / VIDEO_ASPECT);
  const width = height * VIDEO_ASPECT;
  return { x: (plan.designWidth - width) / 2, y: (plan.designHeight - height) / 2, width, height };
}

/**
 * 开场动画（EP001）：开幕剧情之后、第一章寝室之前的竖屏 CG。
 *
 * 成片来自短剧工程 `drama/剧集/EP001`：蝉与窗 → 溶进寝室 → 周全看书 → 郑卿打呼 → 放下书起身。
 * 视频自带同轨声音（蝉声、鼾声、椅子），所以这里不叠 BGM；播完或点「跳过」都进第一章。
 *
 * ## 为什么不用 `this.add.video()`
 *
 * 用 Phaser 的 Video GameObject 时，每一帧都要把 720×1280 的画面**上传成 GPU 纹理**再重绘 canvas。
 * 桌面无所谓，手机上（尤其中低端 Android WebView）就是稳定掉帧：解码器跟得上，
 * 时间全花在 `texImage2D` 和整屏重绘上。
 *
 * 现在改成**让浏览器自己合成 `<video>`**：画面直接由合成器硬解输出；Phaser 的 canvas 设成透明、
 * 盖在它上面，只画 UI（状态文案 / 跳过 / 开启声音）。视频帧**不再经过 canvas**，纹理上传成本归零。
 *
 * 视频是 9:16，而手机视口常见 9:19.5；`video-surface` 用「前景 contain + 背景同源模糊 cover」
 * 填掉上下黑边，不裁掉靠边的床和窗。
 *
 * ## 起播时机（2026-11-03 修「开头近 1 秒被加载页吞掉」）
 *
 * 门禁遮罩（`show:'always'`，520ms hold + 120ms 排队 + 200ms 淡出）在场景 `create` 时还盖着，
 * 旧实现一起跑就把前 0.84~0.96s 藏进了遮罩后面，玩家看到的是「中途切入」。
 * 现在视频只预载 + 解码首帧（`readyState >= 2`）并保持 paused；首帧就绪时请门禁立刻撤罩
 * （跳过 hold/淡出，见 `resource/gate-overlay.ts`），遮罩完全撤掉后才 `play()`
 * （纯逻辑在 `app/cg-reveal.ts`）。没有遮罩的路径保持旧行为：立刻起播。
 *
 * ## 收尾时间线（2026-11-03 修「播完马赛克定格很久」）
 *
 * 旧实现把「马赛克淡出」绑在 `enterModule()` resolve 上，而马赛克是 `z-index:9` 的全屏层，
 * 把加载页和寝室首帧全盖住了：冷启动要真下载 `ch01Dorm` 的 14.5 MB，玩家就对着像素块干等。
 * 现在：
 * 1. **播放期间预取**寝室资源（`show:'never'`，绝不把加载页弹到 CG 上）；
 * 2. **收尾只由定时器驱动**（`app/cg-handoff.ts`）：120ms 定格 → 320ms 溶解 → 移除，
 *    `enterModule` 慢也好、失败也好，都不会让过渡层无限挂住；
 * 3. 预取命中时 `enterModule` 静默切换（`skipGateWhenReady`），像素画直接溶进寝室首帧；
 *    预取没命中就在溶解前把加载页亮起来，保证任何时刻都有进度可看。
 *
 * ## 两种退出意图（2026-11-06 修「点跳过时先闪一下马赛克」）
 *
 * 旧实现 `finish()` 不区分「播完」和「跳过」，一律抓当前帧像素化：跳过时抓的是随机一帧，
 * 表现成「突然变像素块 → 定住 120ms → 再溶 320ms」，想快点走的人反而被 440ms 转场绊住。
 *
 * 现在由 `planCgExit({ reason, frameReady })`（`app/cg-handoff.ts`，纯函数、有单测）决定：
 * - `ended` + 抓得到末帧 → 马赛克定格 120ms + 溶解 320ms（**原样保留**，这是有意设计的衔接）；
 * - `skip`（跳过按钮 / SPACE / ESC / 返回键 / 素材缺失 / 卡住兜底）→ 不做像素化：
 *   整帧原样盖住（抓不到帧就纯黑 `#05060a`），立刻开始 120ms 淡出。
 *
 * 跳过路径的三条硬约束：
 * 1. **不出现马赛克层**：连 `mountPixelTransition` 都传 `mode:'frame'`；
 * 2. **不露 `<video>` 最后一帧**：过渡层挂上之后立刻 `surface.hide()`，并把相机底色
 *    换成不透明墨黑，半透明阶段底下永远是干净画面；
 * 3. **额外延迟 ≤200ms**：定格 0 + 淡出 120 + 「隔一帧再切场景」，装配时间是固定的，
 *    `enterModule` 慢只会让加载页多亮一会儿（`runCgHandoff` 的 `reveal`），不会拉长这段。
 */
export class Ch01OpeningScene extends UIScene {
  private surface: VideoSurfaceHandle | null = null;
  private leaving = false;
  private tapTimer: Phaser.Time.TimerEvent | null = null;
  /**
   * 收尾时间线持有的过渡层：播完 = 马赛克层，跳过 = 整帧层（抓不到帧时是纯黑）。
   * 不跟着场景 shutdown 一起销毁——它要活过场景切换，由 `runCgHandoff` 的定时器移除。
   */
  private transition: PixelTransitionHandle | null = null;
  /** 视频「播不动/被暂停」看门狗：ended 事件在个别 WebView 会丢。 */
  private stallTimer: Phaser.Time.TimerEvent | null = null;
  /** 「等加载页撤罩再起播」的流程；shutdown / 跳过时取消，避免遮罩后面偷偷起播。 */
  private reveal: CgRevealHandle | null = null;
  private hasStarted = false;
  private lastVideoTime = -1;
  private stalledChecks = 0;
  private resumeAttempts = 0;
  /** 画框：画面外沿的 1px 鎏金线（原生 Graphics，画在透明 canvas 上、盖在 `<video>` 之上）。 */
  private frameRule: Phaser.GameObjects.Graphics | null = null;
  /** 章节字卡「第一章 · 权力之梦」：容器（文字 + 金线）+ 衬底带；起播后出现一次。 */
  private chapterCard: Phaser.GameObjects.Container | null = null;
  private chapterBacking: Phaser.GameObjects.Image | null = null;
  private chapterRule: Phaser.GameObjects.Rectangle | null = null;
  /** 字卡时间线只走一次（起播后由 `update()` 按视频时间驱动）。 */
  private chapterShown = false;
  /** 进度细线：轨道 + 填充（一个 Rectangle 的 scaleX），`update()` 里按 `currentTime / duration` 写。 */
  private progressTrack: Phaser.GameObjects.Rectangle | null = null;
  private progressFill: Phaser.GameObjects.Rectangle | null = null;
  /** 系统 `prefers-reduced-motion` 与游戏内「动效：减弱」的合成结果。 */
  private reduced = false;
  private readonly needsTap = ref(false);
  private readonly muted = ref(false);
  private readonly statusText = ref('正在载入开场动画…');

  constructor() {
    super(SCENE_KEYS.ch01Opening);
  }

  private preview = false;

  init(data?: { preview?: boolean }): void {
    this.preview = data?.preview === true;
    // 场景实例会复用：每次进入必须把上一轮的收尾/看门狗/音频 UI 状态清干净，
    // 否则第二次进入时 leaving 仍为 true，startPlayback() 与 finish() 全部早退，页面停在黑场。
    this.leaving = false;
    this.hasStarted = false;
    this.lastVideoTime = -1;
    this.stalledChecks = 0;
    this.resumeAttempts = 0;
    this.chapterShown = false;
    this.needsTap.value = false;
    this.muted.value = false;
    this.statusText.value = '正在载入开场动画…';
    // 若上一轮的过渡层尚未被旧 handoff 的定时器收走，重新进入时先移除，避免全屏遮挡。
    this.transition?.remove();
    this.transition = null;
  }

  override create(): void {
    applyCamera(this);
    // 透明：画面交给底下的 <video>，canvas 只留 UI。
    this.cameras.main.setBackgroundColor('rgba(0,0,0,0)');
    this.reduced = resolveReducedMotion();
    this.buildFrame();

    const missing = !this.cache.video.exists(VIDEO_KEY);
    if (!missing) this.mountVideo();

    super.create();
    audioDirector.attach(this);
    bgmManager.enterScene(this);

    this.input.keyboard?.on('keydown-SPACE', this.handleSkip);
    this.input.keyboard?.on('keydown-ESC', this.handleSkip);
    this.input.on('pointerdown', this.handlePointer);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);

    if (missing) {
      console.warn('[ch01-opening] 缺少开场动画素材，直接进入第一章');
      this.finish('skip');
      return;
    }
    if (!this.leaving) this.prefetchDormAssets();
    this.cameras.main.fadeIn(260, 5, 6, 10);
  }

  /**
   * 画框：1px 鎏金线 + 章节字卡 + 进度细线（全部是原生层，画在透明 canvas 上、盖在 `<video>` 之上）。
   *
   * 上下两条带现在由 `video-surface` 的近墨色背景填（`VIDEO_BACKDROP_FILTER`），这里只补三样东西：
   * - **鎏金线**：前景画面外沿那一圈（`drawFrameRule`，造型同舞台框），把「没铺满」读成「装裱画框」；
   * - **章节字卡**：起播后在上画框带里亮一次「第一章 · 权力之梦」（文案取剧情真值 `CH01_END_CARD.kicker`）；
   * - **进度细线**：画面下沿往下 8px 的 2px 细线，按 `currentTime / duration` 填充。
   *
   * 都是静态构图 / 信息层：reduced 下字卡只淡入淡出（不滑入、金线不展开），进度线照常走。
   */
  private buildFrame(): void {
    this.clearFrame();
    const plan = getViewportPlan();
    const rect = videoFrameRect();
    const bottomBand = plan.designHeight - (rect.y + rect.height);

    this.frameRule = drawFrameRule(this, rect, {
      depth: SCREEN_LAYERS.letterbox,
      scrollFactor: 0,
      lineAlpha: 0.62,
      cornerAlpha: 0.85,
    });

    const progressY = bottomBand >= 16 ? rect.y + rect.height + 8 : plan.designHeight - 6;
    this.progressTrack = this.add
      .rectangle(rect.x, progressY, rect.width, PROGRESS_THICKNESS, AVM_THEME.colors.surfaceHover, 0.9)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(SCREEN_LAYERS.stamp);
    this.progressFill = this.add
      .rectangle(rect.x, progressY, rect.width, PROGRESS_THICKNESS, AVM_THEME.colors.primary, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(SCREEN_LAYERS.stamp);
    this.progressFill.scaleX = 0;

    // 字卡落在上画框带的中线；带子太矮（横屏 / 平板窗口）就压在画面上沿，下面垫一条渐隐衬底。
    const overPicture = rect.y < 110;
    const cardY = overPicture ? 96 : rect.y / 2;
    if (overPicture) {
      this.chapterBacking = addTextBacking(this, { top: cardY - 78, bottom: cardY + 78, peak: 0.58 });
    }
    const title = CH01_END_CARD.kicker;
    const text = this.add
      .text(0, -10, title, {
        ...displayFontStyle(CHAPTER_CARD_SIZE, title, {
          color: cssColor(AVM_THEME.colors.primary),
          stroke: cssColor(AVM_THEME.colors.background),
          strokeThickness: 4,
        }),
        align: 'center',
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0);
    text.setResolution(plan.scale);
    this.chapterRule = this.add
      .rectangle(0, 30, CHAPTER_CARD_RULE_WIDTH, 2, AVM_THEME.colors.primary, 0.85)
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0);
    this.chapterCard = this.add
      .container(plan.designWidth / 2, cardY, [this.chapterRule, text])
      .setScrollFactor(0)
      .setDepth(SCREEN_LAYERS.stamp)
      .setAlpha(0);
  }

  /** 收掉画框三件套（shutdown / 重建时）。 */
  private clearFrame(): void {
    this.chapterShown = false;
    this.frameRule?.destroy();
    this.frameRule = null;
    this.chapterCard?.destroy(true);
    this.chapterCard = null;
    this.chapterRule = null;
    this.chapterBacking?.destroy();
    this.chapterBacking = null;
    this.progressTrack?.destroy();
    this.progressTrack = null;
    this.progressFill?.destroy();
    this.progressFill = null;
  }

  /**
   * 章节字卡时间线（视频时间）：淡入 → 停留 → 淡出；金线同时从中间展开。
   *
   * reduced：只淡入淡出，金线不展开（保持静态构图）。只在 `chapterShown`（真的起播过）之后写，
   * 起播之前字卡始终是 `alpha 0`。
   */
  private syncChapterCard(time: number): void {
    const card = this.chapterCard;
    const rule = this.chapterRule;
    if (!card || !rule || !this.chapterShown) return;
    const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
    const fadeIn = clamp01((time - CHAPTER_CARD_IN_START) / (CHAPTER_CARD_IN_END - CHAPTER_CARD_IN_START));
    const fadeOut = clamp01((time - CHAPTER_CARD_OUT_START) / (CHAPTER_CARD_OUT_END - CHAPTER_CARD_OUT_START));
    // 淡入用 easeOut、淡出用 easeIn，和原来 tween 的 Sine.easeInOut 同一档手感。
    const eased = (t: number): number => 0.5 - 0.5 * Math.cos(Math.PI * t);
    card.setAlpha(eased(fadeIn) * (1 - eased(fadeOut)));
    if (this.reduced) {
      rule.setScale(1, 1);
      return;
    }
    const grow = clamp01((time - CHAPTER_CARD_IN_START) / 0.52);
    rule.setScale(1 - Math.pow(1 - grow, 3), 1);
  }

  /**
   * 进度细线 + 章节字卡：每帧只改现有对象的 `scaleX` / `alpha`，不新建对象。
   */
  override update(): void {
    const video = this.surface?.element;
    if (!video || this.leaving) return;
    const duration = video.duration;
    const time = video.currentTime;
    const fill = this.progressFill;
    if (fill) {
      const ratio = Number.isFinite(duration) && duration > 0 ? time / duration : 0;
      fill.scaleX = Math.min(1, Math.max(0, ratio));
    }
    this.syncChapterCard(time);
  }

  /**
   * 视频播放期间预取寝室资源。
   *
   * `ch01Dorm.requires` 冷启动约 14.5 MB（`ch.01` 7.0 + `ch01.char` 3.2 + 手机 CG 4.2），
   * 正好是整个 CG 的时长能覆盖的量。`show:'never'` 保证这次预取不会把加载页弹到视频上；
   * 失败也不阻塞——真正进寝室时门禁会重试，并把错误页亮出来。
   */
  private prefetchDormAssets(): void {
    const module = MODULES.ch01Dorm;
    void assetService
      .prefetch(module.requires)
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`[ch01-opening] 预取寝室资源失败，进入寝室时重试：${message}`);
      });
  }

  private mountVideo(): void {
    // Phaser 4 的 video 缓存只存 `{ url, noAudio, crossOrigin }`，不是 <video> 元素。
    const entry = this.cache.video.get(VIDEO_KEY) as { url?: string } | undefined;
    const src = entry?.url;
    if (!src) {
      console.warn('[ch01-opening] 视频缓存里没有可用地址，直接进入第一章');
      this.finish('skip');
      return;
    }

    /**
     * 层叠：视频是 `position: fixed`，canvas 是普通文档流。必须显式给 canvas
     * `position: relative; z-index: 2`，让「视频 → 透明 canvas（Compose UI）」的层级确定。
     * 其他场景的 canvas 不透明，所以这段样式只在开场生效、shutdown 还原。
     */
    const canvas = this.game.canvas;
    canvas.style.position = 'relative';
    canvas.style.zIndex = CANVAS_Z;

    /**
     * `autoPlay: false`：先只预载 + 解码首帧并保持 paused。起播交给下面的
     * `startCgWhenRevealed()`——**遮罩完全撤掉那一刻**才 play，玩家看到的是第 0 秒构图。
     */
    this.surface = mountVideoSurface({
      src,
      layout: 'fill',
      zIndex: 0,
      autoPlay: false,
      skipLabel: null,
      onEnded: () => this.handleEnded(),
      onError: (reason) => this.handleVideoError(reason),
      onMutedChange: (muted) => {
        this.muted.value = muted;
      },
    });

    const video = this.surface.element;
    video.addEventListener('playing', this.handlePlaying);

    this.reveal = startCgWhenRevealed({
      isGateHidden: () => !gateOverlay.isVisible,
      whenGateHidden: () => gateOverlay.whenHidden(),
      isFirstFrameReady: () => video.readyState >= 2,
      whenFirstFrameReady: () => whenFirstFrameDecoded(video),
      // 首帧没解码之前压住门禁（慢网下就停在加载页上，不黑屏）；
      // 首帧就绪再放行，门禁立刻撤罩（不等 holdMs / 淡出），CG 才不会在遮罩后面偷播。
      holdGate: () => gateOverlay.hold(),
      releaseGate: () => gateOverlay.release(),
      play: () => this.startPlayback(),
      onWarn: (message) => console.warn(`[ch01-opening] ${message}`),
    });

    this.watchVideoProgress();
  }

  /**
   * 遮罩撤掉之后才走到这里：起播，并在 1.6s 后确认它真的动了。
   *
   * 浏览器可能连静音自动播放都拦（iOS 低电量模式），那就退化成「轻触屏幕开始播放」——
   * 和旧实现同一条降级路径，只是计时的起点从「场景创建」改成「遮罩撤掉」。
   */
  private async startPlayback(): Promise<void> {
    if (this.leaving) return;
    const surface = this.surface;
    if (!surface) return;

    this.statusText.value = '';
    this.needsTap.value = false;
    await surface.play();
    if (this.leaving) return;

    this.tapTimer?.remove();
    this.tapTimer = this.time.delayedCall(1600, () => {
      this.tapTimer = null;
      if (this.leaving) return;
      if (!this.surface || !this.surface.element.paused) return;
      this.needsTap.value = true;
      this.statusText.value = '轻触屏幕开始播放';
    });
  }

  /**
   * 兜底看门狗：`ended` 事件在个别 WebView 上会丢，视频也可能被系统/播放策略悄悄暂停。
   * 每 1.5s 看一眼：时间不走了就先尝试续播，连续几次都走不动就直接进寝室。
   */
  private watchVideoProgress(): void {
    this.stallTimer?.remove();
    this.lastVideoTime = -1;
    this.stalledChecks = 0;
    this.resumeAttempts = 0;
    this.stallTimer = this.time.addEvent({
      delay: 1500,
      loop: true,
      callback: this.checkVideoProgress,
      callbackScope: this,
    });
  }

  private checkVideoProgress = (): void => {
    if (this.leaving) return;
    const video = this.surface?.element;
    if (!video || !this.hasStarted) return;
    // 「轻触屏幕开始播放」挂着时是等玩家，不是卡住。
    if (this.needsTap.value) return;
    if (video.ended) {
      this.finish('ended');
      return;
    }
    if (video.paused) {
      this.resumeAttempts += 1;
      if (this.resumeAttempts > RESUME_ATTEMPTS) {
        console.warn('[ch01-opening] 视频被暂停且无法续播，直接进入第一章');
        this.finish('skip');
        return;
      }
      void this.surface?.play();
      return;
    }
    if (video.currentTime > this.lastVideoTime + 0.05) {
      this.lastVideoTime = video.currentTime;
      this.stalledChecks = 0;
      return;
    }
    this.stalledChecks += 1;
    if (this.stalledChecks < STALL_CHECKS) return;
    console.warn('[ch01-opening] 视频画面停住超过 4.5s，直接进入第一章');
    this.finish('skip');
  };

  private handlePlaying = (): void => {
    this.hasStarted = true;
    this.chapterShown = true;
  };

  private handleEnded = (): void => {
    this.finish('ended');
  };

  private handleVideoError = (reason: string): void => {
    /**
     * `play-rejected` 不是加载失败，只是自动播放被策略拦了：交给 `startPlayback` 的
     * 1.6s 「轻触屏幕开始播放」降级，**不能**在这里放行门禁/取消流程。
     */
    if (reason.startsWith('play-rejected')) return;
    console.warn('[ch01-opening] 视频加载失败', reason);
    this.statusText.value = '开场动画加载失败，可以直接跳过';
    this.needsTap.value = false;
    // 真失败：别把玩家锁在 hold 住的加载页上（Compose 的跳过按钮在遮罩下面点不到）。
    this.reveal?.cancel();
    this.reveal = null;
  };

  private handlePointer = (pointer: Phaser.Input.Pointer): void => {
    if (!this.needsTap.value || !this.surface) return;
    // 点「开启声音 / 跳过」是 UI 操作：按钮自己会处理，不能顺带当成“点画面起播”。
    if (isPointerOnUiControl(this, pointer)) return;
    this.surface.setMuted(false);
    this.muted.value = this.surface.muted;
    this.needsTap.value = false;
    this.statusText.value = '';
    void this.surface.play();
  };

  private handleSkip = (event: KeyboardEvent): void => {
    // Space/ESC 与 MVVM 焦点激活共用原生事件：焦点在「跳过视频 / 开启声音」或模态里时交给 MVVM，
    // 不能越过焦点控件直接跳过整个开场；没有焦点控件/模态时才由场景跳过并消费。
    routeUiAdvanceKey(
      this.mvvm,
      event,
      () => {
        audioDirector.playClick();
        this.finish('skip');
      },
      { blocked: () => this.leaving },
    );
  };

  protected content(): void {
    Column(
      {
        width: 'fill',
        height: 'fill',
        padding: 20,
        gap: 12,
        justifyContent: 'space-between',
        alignItems: 'stretch',
      },
      () => {
        Branch(
          () => (this.statusText.value !== '' ? 'status' : 'none'),
          {
            status: () => {
              Text(() => this.statusText.value, { size: 'sm', tone: 'muted' });
            },
            none: () => {
              // 首帧已出：留一个空文本占位，Branch 的每个分支都必须产出 widget。
              Text('');
            },
          },
        );

        Row({ width: 'fill', justifyContent: 'end', gap: TOUCH?.gap ?? 10, alignItems: 'end' }, () => {
          if (this.muted.value) {
            Button('开启声音', {
              variant: 'secondary',
              size: 'sm',
              onClick: () => {
                const surface = this.surface;
                if (!surface) return;
                audioDirector.playClick();
                surface.setMuted(false);
                this.muted.value = surface.muted;
                void surface.play();
              },
            });
          }
          Button('跳过视频', {
            minWidth: TOUCH?.min ?? 0,
            variant: 'secondary',
            size: 'sm',
            onClick: () => {
              audioDirector.playClick();
              this.finish('skip');
            },
          });
        });
      },
    );
  }

  /**
   * 收尾：`reason` 决定这次走哪种转场（见 `app/cg-handoff.ts` 的 `planCgExit()`）。
   *
   * - `ended`：末帧 → 马赛克定格 120ms → 溶解 320ms（原手感，别动）；
   * - `skip`：整帧原样盖住（抓不到就纯黑）→ **立刻**开始 120ms 淡出，全程不出现像素块。
   *
   * 两条路径共用的不变量：
   * 1. 抓帧/挂层**早于** `pause()` 与 `hide()`——暂停之后的帧不一定已经画进 video 元素；
   * 2. 过渡层一挂上，`<video>` 就被藏起来（跳过）或停在原地（播完），
   *    半透明阶段底下不会露出「另一个版本」的画面；
   * 3. 收尾只由 `runCgHandoff` 的定时器驱动，过渡层最终一定被 `remove()`。
   */
  private finish(reason: CgExitReason): void {
    if (this.leaving) return;
    this.leaving = true;
    this.tapTimer?.remove();
    this.tapTimer = null;
    this.stallTimer?.remove();
    this.stallTimer = null;
    this.reveal?.cancel();
    this.reveal = null;
    this.statusText.value = '';

    const surface = this.surface;
    const video = surface?.element ?? null;
    const plan = planCgExit({ reason, frameReady: canCaptureFrame(video) });

    // 抓帧必须早于 pause / hide：暂停之后的帧不一定已经画进 video 元素。
    const transition = mountPixelTransition(video, {
      mode: plan.mosaic ? 'mosaic' : 'frame',
      fadeMs: plan.fadeMs,
    });
    this.transition = transition;

    if (!plan.mosaic) {
      /**
       * 跳过：让 canvas 底色变成不透明墨黑，再把 `<video>` 藏起来。
       *
       * 过渡层底下从此是一块稳定的黑：淡出过程中不会透出 body 的径向渐变、
       * 也不会在寝室首帧（`create` 实测 160~200ms）还没跟上时露出视频最后一帧。
       * 预取没命中时 `runCgHandoff` 会在淡出前把加载页亮起来，玩家看到的是
       * 「定格帧 → 加载页 → 寝室」，而不是一块不动的像素画。
       */
      this.cameras.main.setBackgroundColor('#05060a');
      surface?.hide();
    }
    surface?.element.pause();
    this.cameras.main.fadeOut(240, 5, 6, 10);

    if (!transition) {
      /**
       * 连过渡层都建不出来（DOM 缺失 / 极端 WebView）：直接进寝室，不为了转场多等。
       * 但预取可能还在跑——把进行中的批次亮成加载页，否则玩家会盯着黑屏干等，
       * 直到排队中的寝室门禁开跑才有反馈（慢网下能等好几秒）。
       */
      assetService.revealLoading();
      void enterModule(this, 'ch01Dorm', this.preview ? { preview: true } : undefined, { skipGateWhenReady: true }).catch(
        (error: unknown) => {
          console.warn('[ch01-opening] 进入寝室失败', error);
        },
      );
      return;
    }

    const oldTransition = transition;
    void runCgHandoff({
      holdMs: plan.holdMs,
      fadeMs: plan.fadeMs,
      enter: () => enterModule(this, 'ch01Dorm', this.preview ? { preview: true } : undefined, { skipGateWhenReady: true }),
      afterPaint: (fn) => this.afterPaint(fn),
      isReady: () => assetService.isReady(MODULES.ch01Dorm.requires),
      reveal: () => {
        assetService.revealLoading();
      },
      fadeOut: () => transition.fadeOut(),
      remove: () => {
        oldTransition.remove();
        if (this.transition === oldTransition) this.transition = null;
      },
      // 场景 shutdown 之后 this.time 会停，收尾必须用窗口计时器。
      schedule: (fn, ms) => {
        window.setTimeout(fn, ms);
      },
      onError: (error) => {
        console.warn('[ch01-opening] 进入寝室失败', error);
      },
    });
  }

  /**
   * 等浏览器把上一帧提交掉（过渡层的 opacity transition 已经进合成器）再起跑场景切换。
   *
   * 寝室首帧 `create()` 实测会堵主线程 160~200ms；如果同一帧里既改样式又切场景，
   * 样式还没提交就被卡住，溶解会被一起推迟。后台标签页 rAF 不跑，用定时器兜底。
   */
  private afterPaint(fn: () => void): void {
    let ran = false;
    const run = (): void => {
      if (ran) return;
      ran = true;
      fn();
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        requestAnimationFrame(run);
      });
    }
    window.setTimeout(run, 140);
  }

  private onShutdown(): void {
    this.clearFrame();
    this.input.off('pointerdown', this.handlePointer);
    this.input.keyboard?.off('keydown-SPACE', this.handleSkip);
    this.input.keyboard?.off('keydown-ESC', this.handleSkip);
    this.tapTimer?.remove();
    this.tapTimer = null;
    this.stallTimer?.remove();
    this.stallTimer = null;
    this.reveal?.cancel();
    this.reveal = null;

    const canvas = this.game.canvas;
    canvas.style.position = '';
    canvas.style.zIndex = '';

    this.surface?.element.removeEventListener('playing', this.handlePlaying);
    this.surface?.destroy();
    this.surface = null;

    /**
     * 正常收尾（`finish()` 已经交给 `runCgHandoff`）时**不能**在这里删过渡层：
     * 场景会在 `enterModule` resolve 的那一刻 shutdown，而马赛克还要继续溶解。
     * 只有非收尾路径（例如被外部强制停场景）才顺手清掉，避免全屏残影。
     */
    if (!this.leaving) {
      this.transition?.remove();
      this.transition = null;
    }
  }

  protected override onBack(): boolean {
    this.finish('skip');
    return true;
  }
}
