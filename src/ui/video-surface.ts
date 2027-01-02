/**
 * 全屏过场视频的 DOM 挂载层（纯 DOM，不依赖 Phaser）。
 *
 * ## 2026-12-03：首帧就绪前不许露「播放器界面」（用户报「查看手机 CG 播放前闪一下」）
 *
 * Android WebView 里**还没有首帧的 `<video>` 不是透明的**：Chromium 会画一张自带的占位图
 * （灰底 + 一个大播放按钮），而且它**不是完全不透明**——底下 canvas 里的寝室房间、左上角 HUD
 * 会隐约透出来。两个 `<video>`（背景模糊 + 前景）各自解码，还会出现「前景已经是 CG、背景仍是
 * 占位图」的混合帧，正是用户截图里「CG + 角落透出 HUD」的样子。
 *
 * 现在两层一起被一块**不透明墨黑盾牌**（`VIDEO_SHIELD_COLOR`）压住，视频层先 `opacity: 0`，
 * 等首帧真的被合成器呈现（`requestVideoFrameCallback` / 两次 rAF）再淡入。跳过按钮不在盾牌下面，
 * 全程可点。
 *
 * ## 要解决的问题
 *
 * CG 是 9:16（720×1280），手机视口常常是 9:19.4～20:9，`object-fit: contain` 会在上下留出
 * 约 75px 的黑边。直接 `cover` 又会把靠近画面边缘的构图裁掉（床、窗、字幕都可能在边上）。
 * 这里用两层同源 `<video>`：
 * - **背景层**：`cover` + `VIDEO_BACKDROP_FILTER`（近墨色）+ `scale(VIDEO_BACKDROP_SCALE)`，永远 muted + loop；
 * - **前景层**：`contain`，保持完整构图。
 * 露出来的边被「同一段画面压到近墨色的模糊放大」填满，看起来是有意的电影画框，而不是没铺满。
 *
 * 2026-12-12 美化：背景层原来是 `brightness(.55)`，暖色画面下上下两条带读起来是**发灰的橄榄色污带**。
 * 现在压到近墨色（`brightness(.1)`），画框感交给调用方在画面边缘补的那条 1px 鎏金线
 * （开场动画用 `drawFrameRule()`；见 `src/scenes/ch01-opening-scene.ts`）。
 * `pixel-transition.ts` 的过渡层**直接 import 这两个常量**，所以两条带在转场前后同色。
 *
 * ## 层叠契约（本模块只负责视频层）
 *
 * - 背景层 `z-index = zIndex`，前景层 / 输入隔离层 `zIndex + 1`，跳过按钮 `zIndex + 2`（默认 0/1/2）。
 * - **不碰 canvas 的 `position` / `z-index`**：canvas 是普通文档流元素，`<video>` 是 `fixed`，
 *   想让视频盖住 canvas / 想让 Compose 的关卡按钮挂在视频之上，由调用方自己抬 canvas 或传更大的
 *   `zIndex`（例如 canvas 设 `position: relative; z-index: 1` 时，这里传 `zIndex: 2`）。
 * - 两层都是 `pointer-events: none`，只有跳过按钮可点。Phaser 的 Mouse/TouchManager 在 window 上
 *   监听按下/抬起，对非 canvas 目标也会投进输入流程（`inputWindowEvents` 默认开），所以**只拦 click 太晚**：
 *   松手那一刻按钮已销毁、HUD 已恢复，同一坐标会命中底下的控件。
 *   现在由输入隔离层吃掉视频上的其它指针事件，跳过按钮自己也拦住按下/抬起/点击的冒泡；
 *   打开场动画时 canvas 的 z-index（2）高于隔离层（`zIndex + 1` = 1），不受影响。
 *
 * ## 生命周期
 *
 * - `mountVideoSurface()` 默认立刻尝试自动播放（先带声音，被拦就静音重试并回调 `onMutedChange(true)`）；
 *   传 `autoPlay: false` 时只预载、等调用方 `play()`。
 * - `onEnded` 只触发一次：自然播完或点跳过。**触发后不自动销毁**——调用方可能还要做溶解/淡出，
 *   由调用方在合适的时机 `destroy()`。
 * - `destroy()` 幂等：暂停、清 `src`、`load()`、移除两层元素与按钮；**不会**再触发 `onEnded`。
 * - 背景层只是填补上下留边的装饰层：它出错时只移除背景并 `console.warn` 记录诊断，
 *   绝不调用 `options.onError`（那是前景的 fatal 回调）；前景出错仍照旧走 `onError`。
 * - Node/单测环境没有 DOM：本模块在模块顶层不碰 `document`，只有 `mountVideoSurface()` 被调用时才
 *   检查环境并抛错，所以可以安全地被导入。
 */

export type VideoSurfaceLayout = 'fill' | 'contain';

export interface VideoSurfaceOptions {
  readonly src: string;
  /** `fill` = 前景 contain + 背景模糊铺满；`contain` = 只建前景层。默认 `fill`。 */
  readonly layout?: VideoSurfaceLayout;
  /** 底层元素的 z-index；前景是 +1、跳过按钮 +2。默认 0。 */
  readonly zIndex?: number;
  /** 前景是否静音。默认 false（先尝试带声音自动播放）。 */
  readonly muted?: boolean;
  /** 前景是否循环。默认 false。 */
  readonly loop?: boolean;
  /** 跳过按钮文案；传 `null` 不显示按钮。默认「跳过」。 */
  readonly skipLabel?: string | null;
  /**
   * 挂载后是否立刻尝试起播。默认 `true`（手机 CG 等过场）。
   * 开场 CG 传 `false`：先只解码首帧并保持 paused，等加载页撤罩后由调用方 `play()`
   * （见 `app/cg-reveal.ts`），否则玩家会看到「中途切入」的 CG。
   */
  readonly autoPlay?: boolean;
  readonly onEnded?: () => void;
  /**
   * 前景层致命失败原因（例如 `media-error:decode · ...`、`play-rejected`、`missing-src`）。
   * 只有前景错误会触发；背景层错误只移除背景并 `console.warn` 诊断，不走这个回调。
   */
  readonly onError?: (reason: string) => void;
  /** 静音状态被动变化时通知（目前只有「自动播放被拦 → 改静音重试成功」这一条路径）。 */
  readonly onMutedChange?: (muted: boolean) => void;
}

export interface VideoSurfaceHandle {
  readonly element: HTMLVideoElement;
  /** `layout: 'contain'` 或背景层出错被移除后为 null。 */
  readonly backdrop: HTMLVideoElement | null;
  readonly muted: boolean;
  setMuted(muted: boolean): void;
  /**
   * 把两层视频一起藏起来（`visibility:hidden`，不摘 DOM、不动解码器）。
   *
   * 跳过 CG 时用：先把当前帧抓到过渡层上盖住，再藏视频——这样无论淡出快慢、
   * 无论场景何时 shutdown，`<video>` 的最后一帧都不会从半透明的过渡层底下露出来。
   */
  hide(): void;
  play(): Promise<void>;
  destroy(): void;
}

const BASE_LAYER_STYLE =
  'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;';

/** 前景：严格构图，宁可留边也不裁画面。 */
const FOREGROUND_STYLE = `${BASE_LAYER_STYLE}object-fit:contain;`;

/**
 * 背景层的视觉：模糊 + 压到近墨色 + 微放大，填掉上下黑边。
 *
 * **唯一真值**：`pixel-transition.ts` 的过渡层 import 的就是这两个常量（不许在那边另写一份字面量），
 * 否则「视频 → 马赛克」那一拍上下两条带会换颜色。
 */
export const VIDEO_BACKDROP_FILTER = 'blur(28px) brightness(.1) saturate(.6)';
export const VIDEO_BACKDROP_SCALE = 1.18;

/**
 * 视频层下面那块墨黑底的颜色（= `cordova/config.xml` 的 `BackgroundColor`、游戏本体底色）。
 *
 * 它的唯一职责是**盖住 canvas**：首帧解码前视频层是透明的（或只是浏览器的占位图），
 * 没有它就会把上一场景的房间和 HUD 露出来。
 */
export const VIDEO_SHIELD_COLOR = '#05060a';

/** 盾牌：铺满全屏、不吃事件、与视频底层同 z-index（DOM 在前 → 画在视频下面）。 */
const SHIELD_STYLE =
  `position:fixed;inset:0;width:100%;height:100%;pointer-events:none;` +
  `background:${VIDEO_SHIELD_COLOR};`;

/**
 * 视频层上的透明输入隔离层：盖在视频之上、跳过按钮之下。
 *
 * 手机 CG 是视频压在 canvas 之上：视频自身 `pointer-events:none`，不隔离的话点在视频上的事件
 * 会落到 canvas，并被 Phaser 的 window 级监听（`inputWindowEvents`）当成游戏输入。
 */
const INPUT_GUARD_STYLE =
  'position:fixed;inset:0;width:100%;height:100%;pointer-events:auto;' +
  'background:transparent;touch-action:none;';

/** 隔离层要消费的完整手势：按下 / 移动 / 抬起 / 点击 / 滚轮 / 右键。 */
const INPUT_GUARD_EVENTS = [
  'pointerdown', 'pointerup', 'pointermove',
  'mousedown', 'mouseup', 'mousemove',
  'touchstart', 'touchmove', 'touchend', 'touchcancel',
  'click', 'wheel', 'contextmenu',
] as const;

/**
 * 跳过按钮必须自己拦住的「按下/抬起」事件。
 *
 * 不能 preventDefault（会阻止移动端合成 click），但必须 stopPropagation：
 * Phaser 在 window（冒泡阶段）上收到同一次 mousedown/mouseup/touchstart/touchend。
 */
const SKIP_POINTER_EVENTS = [
  'pointerdown', 'pointerup', 'pointermove',
  'mousedown', 'mouseup', 'mousemove',
  'touchstart', 'touchmove', 'touchend', 'touchcancel',
  'wheel', 'contextmenu',
] as const;

/**
 * 首帧就绪前视频层保持不可见。
 *
 * 只靠「不加 poster」是不够的：Chromium 会自己画占位图（灰底 + 播放按钮），还会半透明地
 * 透出 canvas。这里先 `opacity: 0`，首帧呈现后再淡入（具体时机见 `revealOnFirstFrame`）。
 */
const PENDING_FRAME_STYLE = 'opacity:0;transition:opacity 160ms linear;';

/**
 * 首帧**已经解码**之后，再等合成器呈现一帧的上限；到点仍显形（页面被遮挡时 rAF 不跑）。
 *
 * 注意它只在 `readyState >= HAVE_CURRENT_DATA` 之后才开始计时，所以「首帧解码比它慢」不会
 * 导致露出浏览器的占位图——这正是 2026-12-03 那个闪。别再调回 250ms 量级。
 */
export const REVEAL_FALLBACK_MS = 1500;

/** 背景：同一段画面铺满 + 模糊压到近墨色，填掉上下黑边；放大一点让模糊边缘不露白。 */
const BACKDROP_STYLE =
  `${BASE_LAYER_STYLE}object-fit:cover;` +
  `filter:${VIDEO_BACKDROP_FILTER};transform:scale(${VIDEO_BACKDROP_SCALE});`;

/** 跳过按钮：墨黑半透明底 + 1px 鎏金边框 + 宣纸白字，和游戏内 secondary 按钮同一套观感。 */
const SKIP_BUTTON_STYLE = [
  'position:fixed',
  'top:calc(env(safe-area-inset-top, 0px) + 14px)',
  'right:calc(env(safe-area-inset-right, 0px) + 14px)',
  'display:inline-flex',
  'align-items:center',
  'justify-content:center',
  'min-width:56px',
  'min-height:56px',
  'padding:0 20px',
  'border-radius:999px',
  'border:1px solid rgba(216, 183, 106, .65)',
  'background:rgba(5, 6, 10, .55)',
  'color:#f2efe6',
  'font:600 16px/1 system-ui, -apple-system, "PingFang SC", "Noto Sans CJK SC", sans-serif',
  'letter-spacing:.08em',
  'cursor:pointer',
  'touch-action:manipulation',
  '-webkit-tap-highlight-color:transparent',
  'backdrop-filter:blur(6px)',
  '-webkit-backdrop-filter:blur(6px)',
].join(';');

/** `MediaError.code` → 可读原因。 */
const MEDIA_ERROR_LABELS: Record<number, string> = {
  1: 'aborted',
  2: 'network',
  3: 'decode',
  4: 'unsupported',
};

function finiteOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

/** 把 `MediaError` 压成一行短原因；WebView 的 message 常常很长，截断到 64 字。 */
function mediaErrorReason(error: MediaError | null): string {
  if (!error) return 'media-error';
  const label = MEDIA_ERROR_LABELS[error.code] ?? `code-${error.code}`;
  const detail = typeof error.message === 'string' ? error.message.trim() : '';
  const short = detail.length > 64 ? `${detail.slice(0, 64)}…` : detail;
  return short === '' ? `media-error:${label}` : `media-error:${label} · ${short}`;
}

/**
 * 建一个视频元素。`src` 为空时**不赋值**——`video.src = ''` 会被解析成"当前页面 URL"，
 * 触发一次假的媒体错误，反而掩盖真正的问题。
 */
function createVideoElement(
  src: string,
  muted: boolean,
  loop: boolean,
  style: string,
  zIndex: number,
): HTMLVideoElement {
  const element = document.createElement('video');
  // iOS：三个都写。`playsinline` 属性 + 属性名本身缺一不可，否则 iPhone 会强行全屏播放。
  element.playsInline = true;
  element.setAttribute('playsinline', '');
  element.setAttribute('webkit-playsinline', '');
  element.removeAttribute('controls');
  element.preload = 'auto';
  element.muted = muted;
  element.loop = loop;
  if (src !== '') element.src = src;
  element.style.cssText = `${PENDING_FRAME_STYLE}${style}z-index:${zIndex};`;
  return element;
}

/**
 * 等首帧真的被合成器呈现之后再让这一层显形。
 *
 * **显形的前置条件只有一个：`readyState >= HAVE_CURRENT_DATA`（首帧已经解码）。**
 * 浏览器的占位图只在「没有帧可画」的时候出现，所以只要严格等这个条件，就不会再露占位图。
 * 顺序：
 * 1. 已经就绪就立刻排（先查状态，事件可能早就发过了）；否则等 `loadeddata` / `canplay`；
 * 2. 就绪后优先用 `requestVideoFrameCallback`——它保证「真的有一帧被呈现」；
 * 3. 没有这个 API（或暂停中不回调）就退到两次 rAF；
 * 4. 两条路都不来（页面被遮挡 / rAF 被节流）时才在 **1.5s 后**兜底显形。
 *
 * ⚠️ 兜底计时器必须**在首帧就绪之后**才开始算。放在挂载时就开始（早期版本是 250ms）会在
 * 低端机上首帧解码比它慢时把占位图放出来——那正是要修的闪。首帧一直不来时不要去「硬显形」，
 * 交给调用方的兜底（`cutscene-video` 6s 判卡死、`cg-reveal` 3s 放行）收场。
 */
function revealOnFirstFrame(element: HTMLVideoElement): void {
  let revealed = false;
  const reveal = (): void => {
    if (revealed) return;
    revealed = true;
    element.style.opacity = '1';
  };
  const afterFrameReady = (): void => {
    const video = element as HTMLVideoElement & {
      requestVideoFrameCallback?: (callback: (now: number, metadata: unknown) => void) => number;
    };
    if (typeof video.requestVideoFrameCallback === 'function') {
      try {
        video.requestVideoFrameCallback(() => reveal());
      } catch {
        // 个别实现会在 readyState 不足时抛：交给下面的 rAF / 定时器。
      }
    }
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => window.requestAnimationFrame(reveal));
    }
    // 只有走到这里（首帧已解码）才允许计时兜底；长度取 1500ms，别再把占位图放出来。
    window.setTimeout(reveal, REVEAL_FALLBACK_MS);
  };
  if (element.readyState >= 2) {
    afterFrameReady();
    return;
  }
  const onReady = (): void => {
    element.removeEventListener('loadeddata', onReady);
    element.removeEventListener('canplay', onReady);
    afterFrameReady();
  };
  element.addEventListener('loadeddata', onReady);
  element.addEventListener('canplay', onReady);
}

/** 暂停 → 清 src → load() → 移除。顺序不能反：先摘 src 再 load 才会真正释放解码器。 */
function releaseVideoElement(element: HTMLVideoElement): void {
  try {
    element.pause();
  } catch {
    // 某些 WebView 对已脱离文档的元素调用 pause 会抛，忽略即可。
  }
  element.removeAttribute('src');
  try {
    element.load();
  } catch {
    // 同上：释放失败不影响 DOM 清理。
  }
  element.remove();
}

/**
 * 挂一层全屏过场视频。
 *
 * 调用方负责：给 canvas 设好 `position` / `z-index`（或传更大的 `zIndex`）、在场景 shutdown 里
 * 调 `destroy()`。本函数只创建/清理视频层与跳过按钮，不碰 Phaser。
 */
export function mountVideoSurface(options: VideoSurfaceOptions): VideoSurfaceHandle {
  if (typeof document === 'undefined') {
    throw new Error('mountVideoSurface：需要浏览器 DOM 环境（Node/SSR 下不可用）');
  }

  const src = options.src.trim();
  const layout = options.layout ?? 'fill';
  const baseZIndex = finiteOr(options.zIndex, 0);
  const skipLabel = options.skipLabel === undefined ? '跳过' : options.skipLabel;

  let destroyed = false;
  /** `onEnded` 的一次性闸门：自然播完 / 点跳过，只放行一次。 */
  let settled = false;
  let muted = options.muted === true;
  let playAttempt: Promise<void> | null = null;
  /** 同一条错误只报一次，避免 `error` 事件连发刷屏。 */
  const reported = new Set<string>();

  const report = (reason: string): void => {
    if (destroyed || reported.has(reason)) return;
    reported.add(reason);
    options.onError?.(reason);
  };

  const finish = (): void => {
    if (settled || destroyed) return;
    settled = true;
    options.onEnded?.();
  };

  // ---------------------------------------------------------------- 元素

  /**
   * 墨黑盾牌先挂上去，再挂视频：DOM 里在前 + 同 z-index ⇒ 画在两层视频下面。
   * 首帧解码前玩家看到的是这块纯净底色，而不是浏览器的占位图 + 透出来的寝室 HUD。
   */
  const shield = document.createElement('div');
  shield.setAttribute('data-avm', 'video-shield');
  shield.style.cssText = `${SHIELD_STYLE}z-index:${baseZIndex};`;
  document.body.appendChild(shield);

  // 先建背景、再建前景：DOM 顺序与 z-index 一致，读代码时不会误以为前景在下。
  const backdrop =
    layout === 'fill'
      ? createVideoElement(src, true, true, BACKDROP_STYLE, baseZIndex)
      : null;
  const foreground = createVideoElement(
    src,
    muted,
    options.loop === true,
    FOREGROUND_STYLE,
    baseZIndex + 1,
  );

  const handleEnded = (): void => finish();
  const handleError = (): void => report(mediaErrorReason(foreground.error));
  /** 背景层是否还在：error 后置 false，降级成「盾牌 + 前景」两层。 */
  let backdropActive = backdrop !== null;
  const handleBackdropError = (): void => {
    if (destroyed || !backdrop || !backdropActive) return;
    backdropActive = false;
    const reason = mediaErrorReason(backdrop.error);
    // 背景只是装饰层：只移除背景并记录诊断，绝不走 options.onError——
    // 那是前景的 fatal 回调（开场 CG 会据此取消 reveal、手机 CG 会直接收尾）。
    console.warn('[video-surface] 背景层视频错误，已移除背景并降级为仅前景层', reason);
    backdrop.removeEventListener('error', handleBackdropError);
    releaseVideoElement(backdrop);
  };

  foreground.addEventListener('ended', handleEnded);
  foreground.addEventListener('error', handleError);
  if (backdrop) {
    backdrop.addEventListener('error', handleBackdropError);
    document.body.appendChild(backdrop);
  }
  document.body.appendChild(foreground);

  // 两层各自等自己的首帧：前景与背景是两条解码流水线，谁先好谁先显形。
  revealOnFirstFrame(foreground);
  if (backdrop) revealOnFirstFrame(backdrop);

  // ---------------------------------------------------------------- 输入隔离

  /**
   * 非跳过按钮的指针事件一律在这里吃掉，绝不冒泡到 window 交给 Phaser。
   * 与前景同 z-index、DOM 在后 ⇒ 画在前景之上；跳过按钮 z-index +2 仍在它之上。
   */
  const guard = document.createElement('div');
  guard.setAttribute('data-avm', 'video-input-guard');
  guard.style.cssText = `${INPUT_GUARD_STYLE}z-index:${baseZIndex + 1};`;
  const handleGuardEvent = (event: Event): void => {
    if (event.cancelable) event.preventDefault();
    event.stopPropagation();
  };
  for (const type of INPUT_GUARD_EVENTS) {
    guard.addEventListener(type, handleGuardEvent, { passive: false });
  }
  document.body.appendChild(guard);

  // ---------------------------------------------------------------- 播放

  const playForeground = (): Promise<void> => {
    if (destroyed || src === '') return Promise.resolve();
    if (!foreground.paused) return Promise.resolve();
    if (playAttempt) return playAttempt;

    const attempt = (async (): Promise<void> => {
      try {
        await foreground.play();
        return;
      } catch {
        // 带声音被自动播放策略拦下：静音再试（这是唯一允许的降级路径）。
        if (destroyed) return;
      }
      if (!muted) {
        muted = true;
        foreground.muted = true;
        options.onMutedChange?.(true);
      }
      try {
        await foreground.play();
      } catch {
        report('play-rejected');
      }
    })();

    playAttempt = attempt.finally(() => {
      playAttempt = null;
    });
    return playAttempt;
  };

  const playBackdrop = (): void => {
    if (destroyed || !backdrop || !backdropActive || src === '') return;
    // 背景层永远 muted，正常情况下不会被策略拦；失败也不该影响前景。
    void backdrop.play().catch(() => undefined);
  };

  // ---------------------------------------------------------------- 跳过按钮

  let skipButton: HTMLButtonElement | null = null;
  const handleSkipClick = (event: MouseEvent): void => {
    // 别让这一次点击冒泡给游戏（场景层可能挂了「继续/点击推进」）。
    event.preventDefault();
    event.stopPropagation();
    finish();
  };
  const stopSkipPointer = (event: Event): void => {
    // 只拦冒泡，不 preventDefault：保留按钮的焦点/移动端 click 合成。
    event.stopPropagation();
  };

  if (skipLabel !== null) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = skipLabel;
    button.setAttribute('aria-label', skipLabel === '' ? '跳过' : skipLabel);
    button.style.cssText = `${SKIP_BUTTON_STYLE};z-index:${baseZIndex + 2};`;
    for (const type of SKIP_POINTER_EVENTS) {
      button.addEventListener(type, stopSkipPointer);
    }
    button.addEventListener('click', handleSkipClick);
    document.body.appendChild(button);
    skipButton = button;
  }

  // ---------------------------------------------------------------- 句柄

  const handle: VideoSurfaceHandle = {
    element: foreground,
    get backdrop(): HTMLVideoElement | null {
      return backdropActive ? backdrop : null;
    },
    get muted(): boolean {
      return muted;
    },
    /**
     * 手动切换静音。只改状态并通知，不自动开始播放——**静音后想重新起播请再调 `play()`**
     * （自动播放被拦时，播放器状态由调用方掌握更稳妥）。
     */
    setMuted(next: boolean): void {
      if (destroyed) return;
      const value = next === true;
      if (value === muted) return;
      muted = value;
      foreground.muted = value;
      options.onMutedChange?.(value);
    },
    play(): Promise<void> {
      playBackdrop();
      return playForeground();
    },
    hide(): void {
      if (destroyed) return;
      foreground.style.visibility = 'hidden';
      if (backdrop && backdropActive) backdrop.style.visibility = 'hidden';
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      // 销毁不是"播完"：闸门关掉，任何迟到的 ended 都不再回调。
      settled = true;
      playAttempt = null;

      foreground.removeEventListener('ended', handleEnded);
      foreground.removeEventListener('error', handleError);
      if (backdrop) backdrop.removeEventListener('error', handleBackdropError);
      skipButton?.removeEventListener('click', handleSkipClick);
      if (skipButton) {
        for (const type of SKIP_POINTER_EVENTS) {
          skipButton.removeEventListener(type, stopSkipPointer);
        }
      }
      for (const type of INPUT_GUARD_EVENTS) {
        guard.removeEventListener(type, handleGuardEvent);
      }

      releaseVideoElement(foreground);
      if (backdrop && backdropActive) releaseVideoElement(backdrop);
      backdropActive = false;
      skipButton?.remove();
      skipButton = null;
      guard.remove();
      // 盾牌最后摘：视频层先消失，别在这一拍把 canvas 露出来。
      shield.remove();
    },
  };

  // ---------------------------------------------------------------- 自动播放

  if (src === '') {
    report('missing-src');
  } else if (options.autoPlay !== false) {
    void handle.play();
  }

  return handle;
}

/**
 * 等视频解出首帧（`readyState >= HAVE_CURRENT_DATA`，即 `loadeddata`）后 resolve。
 *
 * 开场 CG 用它决定「什么时候可以撤加载页」：首帧没好就撤罩会黑一下。
 * 已经是就绪状态时同步 resolve（先查 `readyState`，避免事件早就发过）。
 */
export function whenFirstFrameDecoded(element: HTMLVideoElement): Promise<void> {
  if (element.readyState >= 2) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const done = (): void => {
      element.removeEventListener('loadeddata', done);
      element.removeEventListener('canplay', done);
      resolve();
    };
    element.addEventListener('loadeddata', done);
    element.addEventListener('canplay', done);
  });
}
