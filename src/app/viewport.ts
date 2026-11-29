import type Phaser from 'phaser';
import { FIXED_CAMERA_ROOMS } from '../map/rooms/fixed-camera';

/** 竖屏设计宽度：所有 UI 坐标按这个宽度写。 */
export const DESIGN_WIDTH = 720;
/**
 * 纯比例下限：比常见竖屏都宽（720:1100 ≈ 0.655），只用来兜住极端窗口，
 * 不要为了凑 9:16 抬到 1280——788×1288 这类窗口的理想高度只有 1177，
 * 钳高之后 Phaser 的 FIT 只能按高度缩放，左右各留一条黑边。
 *
 * 真正生效的下限是它与**内容下限**取大（见 `MIN_DESIGN_HEIGHT`）。
 */
const ASPECT_MIN_DESIGN_HEIGHT = 1100;
export const MAX_DESIGN_HEIGHT = 1700;

/**
 * 固定镜头房间的底边之外，还要留出的舞台框余量（设计 px）。
 *
 * 舞台框角标向外伸 `min(30, 短边 × 8%)` + 2.5 间隙 + 1px 细线 ≈ 33.5，
 * 取 34：房间整张可见，底部的装裱角标也不会被屏幕边缘切掉。
 */
export const ROOM_FRAME_MARGIN = 34;

/**
 * 内容下限：**每一张固定镜头房间都必须整张落在设计框里**。
 *
 * 这类房间（寝室；见 `src/map/rooms/fixed-camera.ts`）没有相机跟随，
 * 设计框比房间矮 = 地图被屏幕边缘切掉。2026-11-29 用户实测「网页端地图显示不全」：
 * 寝室 54 行 × (720/33) ≈ 1178 设计 px，顶边落在 96，底边 1274；横屏/平板窗口
 * 按比例只给人 1100，于是南墙和门被切。下限由房间数据反推（`origin.y + 行数 × tileSize + 34`），
 * 房间长高时下限自动跟着长，不用再手抄一个数。
 */
function fixedCameraContentHeight(): number {
  let floor = 0;
  for (const room of FIXED_CAMERA_ROOMS) {
    const bottom = room.origin.y + room.size[1] * room.tileSize;
    floor = Math.max(floor, Math.ceil(bottom + ROOM_FRAME_MARGIN));
  }
  return floor;
}

/**
 * 设计高度下限 = 比例下限与内容下限取大。
 *
 * 竖屏手机（如 390×844 → 理想 1558）远高于它，行为不变；
 * 只有横屏/平板这类「按比例算出来装不下固定房间」的窗口会被抬到内容下限，
 * 代价是画面整体略小（甚至几 px 侧边留黑），换来地图完整。
 */
export const MIN_DESIGN_HEIGHT = Math.max(ASPECT_MIN_DESIGN_HEIGHT, fixedCameraContentHeight());

export interface ViewportPlan {
  /** 设计空间宽度（布局单位）。 */
  readonly designWidth: number;
  /** 设计空间高度（布局单位），内容下限–1700。 */
  readonly designHeight: number;
  /** 设备像素 / 设计单位。相机用它缩放，画布缓冲 = 设计 × scale。 */
  readonly scale: number;
  /** Phaser gameSize（画布后备缓冲，设备像素）。 */
  readonly gameWidth: number;
  readonly gameHeight: number;
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly dpr: number;
}

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/**
 * 设计宽固定 720；高度按视口比例算，钳制在「内容下限–1700」。
 * 渲染倍率固定 1（见下方 `scale` 的说明）。
 */
export function planViewport(
  cssWidth = window.innerWidth,
  cssHeight = window.innerHeight,
  dpr = window.devicePixelRatio || 1,
): ViewportPlan {
  const width = Math.max(1, cssWidth);
  const height = Math.max(1, cssHeight);
  const devicePixelRatio = Math.max(1, dpr);

  const designHeight = clamp(
    Math.round((DESIGN_WIDTH * height) / width),
    MIN_DESIGN_HEIGHT,
    MAX_DESIGN_HEIGHT,
  );
  /**
   * 渲染倍率钉死 1：**画布缓冲 = 设计尺寸**，由 CSS 放大到屏幕。
   *
   * 曾经按「物理像素 / 720」算设备倍率（dpr 3 的手机会到 2.5），配合
   * `MVVMPlugin.configure({ designResolution })` 想让 UI 走设备分辨率。
   * 实测在 DPR>1 的真机上 UIRoot 没有跟着放大，而相机 `setZoom(scale)` 放大了整页：
   * 对话框左边被切、摇杆直接挤出屏幕（2026-11-02 用户截图复现）。
   * 钉成 1 之后 gameSize === designSize，相机 zoom=1，HUD 与设计坐标 1:1，
   * 所有既有单测/多视口验收也都在这个前提下通过。
   */
  const scale = 1;

  return {
    designWidth: DESIGN_WIDTH,
    designHeight,
    scale,
    gameWidth: Math.round(DESIGN_WIDTH * scale),
    gameHeight: Math.round(designHeight * scale),
    cssWidth: width,
    cssHeight: height,
    dpr: devicePixelRatio,
  };
}

let current: ViewportPlan | null = null;

export function setViewportPlan(plan: ViewportPlan): void {
  current = plan;
}

export function getViewportPlan(): ViewportPlan {
  current ??= planViewport();
  return current;
}

/**
 * 设备分辨率渲染：相机缩放 + 对准设计框中心。
 *
 * 只 setZoom 不 centerOn 的话，gameSize 比设计框大，相机只看得到设计框右下四分之一，
 * 点击也会全部落空（phaser-mvvm PITFALLS §8.73 实测）。
 */
export function applyCamera(scene: Phaser.Scene): void {
  const plan = getViewportPlan();
  const camera = scene.cameras.main;
  camera.setZoom(plan.scale);
  camera.centerOn(plan.designWidth / 2, plan.designHeight / 2);
}


/**
 * 视口变了就重新规划：设计高度、画布缓冲、相机都要跟着走。
 *
 * 真机上 WebView 的 `innerHeight` 常常在启动后变一次（系统栏淡入/全屏切换），
 * 而设计框是启动那一刻算的 → 画布被 FIT 打成四条黑边，
 * HUD 按旧设计框排，于是"对话框偏了、轮盘跑到屏幕外"。
 *
 * @returns 清理函数
 */
export function watchViewport(
  game: Phaser.Game,
  options: { onReplan: (plan: ViewportPlan) => void; threshold?: number },
): () => void {
  const threshold = options.threshold ?? 24;
  let seenWidth = getViewportPlan().cssWidth;
  let seenHeight = getViewportPlan().cssHeight;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const check = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const width = window.innerWidth;
      const height = window.innerHeight;
      if (Math.abs(width - seenWidth) < threshold && Math.abs(height - seenHeight) < threshold) {
        return;
      }
      seenWidth = width;
      seenHeight = height;
      const next = planViewport(width, height);
      const current = getViewportPlan();
      if (next.gameWidth === current.gameWidth && next.gameHeight === current.gameHeight) {
        return;
      }
      setViewportPlan(next);
      game.scale.resize(next.gameWidth, next.gameHeight);
      // resize 只换缓冲。FIT 的 CSS 尺寸在同一帧里 refresh 会用到旧的 baseSize
      // （算出来 428x700 这种"新宽度 × 旧高度"的怪值），推到下一帧再 refresh 才对。
      requestAnimationFrame(() => game.scale.refresh());
      options.onReplan(next);
    }, 260);
  };

  window.addEventListener('resize', check);
  window.addEventListener('orientationchange', check);
  window.visualViewport?.addEventListener('resize', check);
  return () => {
    if (timer !== null) clearTimeout(timer);
    window.removeEventListener('resize', check);
    window.removeEventListener('orientationchange', check);
    window.visualViewport?.removeEventListener('resize', check);
  };
}
