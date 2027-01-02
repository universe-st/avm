import Phaser from 'phaser';
import { MVVMPlugin, installFactories } from '@phaser-mvvm/phaser';
import { resolveReducedMotion, shakeScale } from './app/settings';
import { Button, installWidgetFactories } from '@phaser-mvvm/widgets';
import { applyCamera, planViewport, setViewportPlan, watchViewport, type ViewportPlan } from './app/viewport';
import { SCENE_KEYS } from './app/scene-keys';
import { installPlayTime } from './app/play-time';
import { preventCanvasGestures } from './app/canvas-touch';
import { applyTheme } from './theme/theme';
import { UI_ROOT_DEPTH } from './render/layers';
import { BootScene } from './scenes/boot-scene';
import { BattleCh01Scene } from './scenes/battle-ch01-scene';
import { Ch01DormScene } from './scenes/ch01-dorm-scene';
import { Ch01KitchenScene } from './scenes/ch01-kitchen-scene';
import { Ch01CiningScene } from './scenes/ch01-cining-scene';
import { Ch01KunningScene } from './scenes/ch01-kunning-scene';
import { DataMapScene } from './explore/data-map-scene';
import { YANGXIN_MAP } from './maps/ch01-yangxin';
import { Ch01PalaceScene } from './scenes/ch01-palace-scene';
import { PlaceholderScene } from './scenes/placeholder-scene';
import { PrologueScene } from './scenes/prologue-scene';
import { Ch01OpeningScene } from './scenes/ch01-opening-scene';
import { TitleScene } from './scenes/title-scene';
import { LoaderScene } from './resource/loader-scene';
import { assetService } from './resource/asset-service';
import { audioDirector } from './audio/audio-director';
import type { StageConsoleApi } from './dev/stage-runner';
import { bgmManager, type BgmDebugApi } from './audio/bgm-manager';

const plan = planViewport();
setViewportPlan(plan);

// 主题、工厂、插件默认值都要在 new Phaser.Game 之前配好。
applyTheme();
Button.feedback = {
  reduced: resolveReducedMotion,
  shakeScale,
  activate: run => audioDirector.button(run),
};
installFactories();
installWidgetFactories();
MVVMPlugin.configure({
  designResolution: { width: plan.designWidth, height: plan.designHeight },
  textResolution: plan.scale,
  safeArea: true,
  themeBackground: false,
  depth: UI_ROOT_DEPTH,
  transition: { enter: 220, exit: 160 },
});

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  /**
   * canvas 必须透明：开场 CG 走的是「DOM `<video>` 直接合成 + canvas 只画 UI」，
   * 不透明的话 canvas 会整块盖住视频。各内容场景自己的 camera 背景色照旧画满，
   * 只有 `ch01-opening` 显式设成 `rgba(0,0,0,0)` 把视频露出来。
   */
  transparent: true,
  backgroundColor: '#05060a',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: plan.gameWidth,
    height: plan.gameHeight,
  },
  render: {
    antialias: true,
    roundPixels: true,
    powerPreference: 'high-performance',
  },
  loader: {
    maxParallelDownloads: 8,
  },
  input: {
    activePointers: 2,
    // Phaser 的 capture 对不可取消的 touchcancel 也会调用 preventDefault。
    touch: { capture: false },
    gamepad: true,
    // 网页端关闭滚轮操作（2026-12-05 邮件 236）：滚轮落在 canvas 上不再触发
    // 浏览器默认行为（页面滚动/触控板缩放），避免游玩时画面被滚走。
    mouse: { preventDefaultWheel: true },
  },
  callbacks: {
    postBoot(game) {
      // Phaser 会跳过 defaultPrevented 的输入，必须让引擎先收到事件。
      game.events.once(Phaser.Core.Events.DESTROY, preventCanvasGestures(game.canvas));
      game.events.once(Phaser.Core.Events.DESTROY, installPlayTime());
    },
  },
  dom: {
    createContainer: true,
  },
  plugins: {
    scene: [
      {
        key: 'MVVMPlugin',
        plugin: MVVMPlugin,
        mapping: 'mvvm',
        start: true,
      },
    ],
  },
  // 新增内容场景时三处同步：本列表、`scene-keys.ts`、`dev/stage-catalog.ts`；
  // 舞台目录单测会检查「内容 scene key 必须有入口」。
  scene: [
    BootScene,
    LoaderScene,
    TitleScene,
    PrologueScene,
    Ch01OpeningScene,
    PlaceholderScene,
    Ch01DormScene,
    Ch01KitchenScene,
    Ch01CiningScene,
    Ch01KunningScene,
    new DataMapScene(YANGXIN_MAP.sceneKey, YANGXIN_MAP),
    Ch01PalaceScene,
    BattleCh01Scene,
    // CG 查看器与契约沙盒只服务舞台预览（仅金手指版），由 `dev/stage-runner`
    // 在首次启动对应舞台时动态 import + `game.scene.add`，不静态拖进任何一版的启动包。
  ],
});

// 真机上 innerHeight 常在启动后变一次（系统栏淡入/退出全屏）。设计框是启动那刻算的，
// 不重算就会留黑边、HUD 按旧框排（对话框偏移、轮盘跑出屏幕）。
watchViewport(game, {
  onReplan: (next) => {
    // 改了 gameSize 之后 Phaser 的 FIT 不会重算 CSS 尺寸（实测 refresh() 也不动），
    // 只改缓冲会留下"新宽度 × 旧高度"的怪画布。最稳的是按新视口重新加载一次：
    // 设计框、缓冲、Compose 页全部从干净状态重建。
    // 每个尺寸只重载一次，避免尺寸抖动时来回刷。
    const key = `avm.viewportReload.${next.cssWidth}x${next.cssHeight}`;
    try {
      if (sessionStorage.getItem(key) === '1') return;
      sessionStorage.setItem(key, '1');
    } catch {
      // 隐私模式下 sessionStorage 可能不可用，退化成"只重排相机"。
      for (const scene of game.scene.getScenes(true)) applyCamera(scene as Phaser.Scene);
      return;
    }
    window.location.reload();
  },
});

// Cordova：隐藏状态栏 + 硬件返回键接入框架的 back 链。
// 注意：监听必须在 cordova.js 执行之后注册，否则 Cordova 不知道有订阅者，会直接退出应用。
const cordovaGlobal = (window as unknown as {
  cordova?: { exec?: (...args: unknown[]) => void; platformId?: string };
}).cordova;

const hideStatusBar = (): void => {
  cordovaGlobal?.exec?.(() => undefined, () => undefined, 'SystemBarPlugin', 'setStatusBarVisible', [false]);
};

let backInstalled = false;
const installBackButton = (): void => {
  if (backInstalled || !cordovaGlobal) return;
  backInstalled = true;
  document.addEventListener(
    'backbutton',
    (event) => {
      const active = game.scene
        .getScenes(true)
        .find((scene) => scene.scene.key !== SCENE_KEYS.loader) as
        | (Phaser.Scene & { mvvm?: MVVMPlugin })
        | undefined;
      if (!active?.mvvm) return;
      event.preventDefault();
      active.mvvm.requestBack();
    },
    false,
  );
};

if (cordovaGlobal) {
  installBackButton();
  hideStatusBar();
}
document.addEventListener('deviceready', () => {
  installBackButton();
  hideStatusBar();
});

// 调试/自动化后门：真实 game 实例、本次视口计划、舞台预览 API。
// 用法见 docs/STAGE-PREVIEW.md，例如 __AVM__.stages.go('cg.prologue.disaster')。
export interface AvmDebugApi {
  readonly game: Phaser.Game;
  readonly plan: ViewportPlan;
  /**
   * 舞台预览 / 测试入口 API。
   *
   * 2026-12-20 邮件 uid=264：只在金手指版安装；发布版构建里舞台控制台模块不会进产物，
   * 这里恒为 null（`?stage=` 与 `__AVM__.stages` 在发布版都不可达）。
   */
  readonly stages: StageConsoleApi | null;
  /** 资源验收：当前场景持有的 bundle 与真实存在的 cache key。 */
  readonly assets: {
    readonly bundles: () => readonly string[];
    readonly keys: () => readonly string[];
  };
  /** 音频验收：当前登记的循环音（标题页应当为空，寝室唤醒后应当有 snore）。 */
  readonly audio: {
    readonly loops: () => readonly string[];
  };
}

let stageConsole: StageConsoleApi | null = null;
const debugApi: AvmDebugApi = {
  game,
  plan,
  get stages() {
    return stageConsole;
  },
  assets: {
    bundles: () => assetService.loadedBundleIds(),
    keys: () => assetService.loadedAssetKeys(),
  },
  audio: {
    loops: () => audioDirector.activeLoopKeys,
  },
};
if (__AVM_GOLDENFINGER__) {
  // 金手指版：等舞台控制台装好再把完整 __AVM__ 挂出去（脚本等到它时 stages 一定可用）。
  void import('./dev/stage-runner')
    .then(({ installStageConsole }) => {
      stageConsole = installStageConsole(game);
      (window as unknown as { __AVM__: AvmDebugApi }).__AVM__ = debugApi;
    })
    .catch((error: unknown) => {
      console.warn('[stage] 安装舞台控制台失败', error);
      (window as unknown as { __AVM__: AvmDebugApi }).__AVM__ = debugApi;
    });
} else {
  // 发布版：只有只读诊断 API；没有舞台目录、没有 ?stage=、没有测试面板。
  (window as unknown as { __AVM__: AvmDebugApi }).__AVM__ = debugApi;
}

// BGM 验收后门（只读）：当前曲目 / 实例编号（同曲续播时不变）/ 播放进度。
// Playwright 里用 `window.__avmBgm.snapshot()` 一行读全。只在 DEV 构建里挂。
if (import.meta.env.DEV) {
  (window as unknown as { __avmBgm: BgmDebugApi }).__avmBgm = bgmManager.debugApi();
}

export { game, debugApi };
