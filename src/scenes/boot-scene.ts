import Phaser from 'phaser';
import { SCENE_KEYS } from '../app/scene-keys';
import { applyCamera } from '../app/viewport';
import { assetService } from '../resource/asset-service';
import { enterModule } from '../app/director';

/**
 * 启动场景：拉起加载场景、等字体，然后二选一：
 * - 正常启动 → 标题；
 * - 带 `?stage=` → 直接启动对应舞台（验收后门，见 docs/STAGE-PREVIEW.md）。
 *
 * 2026-12-20 邮件 uid=264：`?stage=` 后门只在金手指版编译；发布版里整段分支被
 * `__AVM_GOLDENFINGER__`（构建期常量 false）摇掉，dev/stage-* 不会被打进发布包。
 *
 * 不在这里加载任何游戏资源，资源统一走 AssetService。
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.boot);
  }

  create(): void {
    applyCamera(this);
    this.scene.launch(SCENE_KEYS.loader);
    void this.start();
  }

  private async start(): Promise<void> {
    await assetService.whenReady();
    try {
      await document.fonts.ready;
    } catch {
      // 字体 API 不可用时照常启动，系统字兜底。
    }
    await this.whenPixelFontReady();

    if (__AVM_GOLDENFINGER__) {
      // 动态 import 放在构建期常量后面：发布版不会为这些模块生成 chunk。
      const [queryModule, hudModule, runnerModule] = await Promise.all([
        import('../dev/stage-query'),
        import('../dev/stage-hud'),
        import('../dev/stage-runner'),
      ]);
      const { stageQueryToRunOptions, parseStageQuery } = queryModule;
      const { showStageToast } = hudModule;
      const { launchStage } = runnerModule;
      const query = parseStageQuery(window.location.search);
      if (query.error) {
        console.warn(`[stage] ${query.error}`);
        showStageToast(query.error, 'error');
      }

      if (query.request) {
        try {
          const options = stageQueryToRunOptions(query.request);
          await launchStage(this.game, query.request.stageId, options);
          return;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          console.warn(`[stage] 直接启动失败：${message}`);
          showStageToast(`舞台预览失败：${message}`, 'error');
        }
      }
    }

    await enterModule(this, 'title');
  }

  /**
   * 等方舟像素字体（`"Ark Pixel 12px"`，由 index.html 的 `@font-face` 声明）就绪，最久 1.5s。
   *
   * 进标题 / `launchStage` 之前等一次，避免「先用系统字画一遍、字体到了再跳一下」。
   * 超时、字体没声明、API 不可用都照常启动：Phaser 文本会在字体到位后自己重排，
   * 字体里缺的字由系统字体栈兜底（Ark Pixel 12px 仍在开发中，缺少量常用字）。
   */
  private async whenPixelFontReady(): Promise<void> {
    try {
      if (typeof document === 'undefined' || typeof document.fonts?.load !== 'function') return;
      const loaded = document.fonts.load('24px "Ark Pixel 12px"', '刺客大战矿工');
      const timeout = new Promise<void>((resolve) => {
        window.setTimeout(resolve, 1500);
      });
      await Promise.race([loaded, timeout]);
    } catch {
      // 字体加载失败：照常启动，系统字兜底。
    }
  }
}
