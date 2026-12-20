import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * 「切场景时加载页必须撑到新场景画完第一帧」（2026-12-05 用户实机反馈）。
 *
 * 现象：开场 CG 点「跳过」之后黑屏很久才进寝室。
 * 根因：资源 `ready` 只说明**下载**完了；新场景 `create()` 还要上传纹理/建对象，
 * 这一步会把主线程堵住几百毫秒到几秒。加载页在 `ready + 120ms` 就撤掉，
 * 这段就是纯黑；CG 跳过走静默 `ensure()` 时更是一页都不亮。
 *
 * 机制：`AssetService.beginHandoff()` / `endHandoff()` 压住遮罩，
 * `enterModule()` 在 `scene.start()` 之后等两帧再解压，并且给静默切换补亮一页。
 */
describe('场景切换期间加载页不提前撤', () => {
  const loader = readFileSync('src/resource/loader-scene.ts', 'utf8');
  const service = readFileSync('src/resource/asset-service.ts', 'utf8');
  const director = readFileSync('src/app/director.ts', 'utf8');

  it('LoaderScene 有「切换中压罩」，并在压罩期间拒绝撤页', () => {
    expect(loader).toContain('private handoffHold = false');
    expect(loader).toContain('beginStandby(');
    expect(loader).toContain('endStandby(');
    const scheduleHide = loader.slice(loader.indexOf('private scheduleHide'), loader.indexOf('beginStandby('));
    expect(scheduleHide, 'scheduleHide 必须先看压罩').toContain('if (this.handoffHold) return;');
  });

  it('备用态一定撤得掉（否则会永远停在加载页）', () => {
    const body = loader.slice(loader.indexOf('endStandby('), loader.indexOf('private flushHeldHide'));
    expect(body).toContain('if (shouldHideAfterStandby(this.overlayVisible, gateOverlay.isHeld)) this.hideNow();');
    // 不能只在「压罩期间到过 ready」时才撤：静默切换根本没有 ready→hide 这条路。
    expect(body).not.toContain('hideWhileHeld');
  });

  it('AssetService 暴露 beginHandoff / endHandoff，并转给 LoaderScene', () => {
    expect(service).toContain('beginHandoff(label?: string): void');
    expect(service).toContain('endHandoff(): void');
    expect(service).toContain('host?.beginStandby?.(label)');
    expect(service).toContain('host?.endStandby?.()');
  });

  it('enterModule 起手压罩、切完等两帧再解压；失败也要解压', () => {
    expect(director).toContain('assetService.beginHandoff(');
    expect(director).toMatch(/afterScenePainted\(\(\) => \{\s*assetService\.endHandoff\(\);\s*void gateOverlay\.whenHidden\(\)\.then\(releaseClock\);/);
    expect(director).toContain('function afterScenePainted');
    // 两帧：第一帧 create+渲染，第二帧才是「已进合成器」。
    expect(director).toContain('requestAnimationFrame(() => window.requestAnimationFrame(run))');
    // 异常路径：不能把加载页压死不撤。
    const catchBlock = director.slice(director.indexOf('} catch (error) {'), director.indexOf('} finally {'));
    expect(catchBlock).toContain('assetService.endHandoff()');
  });

  it('静默切换（CG → 场景）必须补亮一页，不能只压不亮', () => {
    expect(director).toContain("options.skipGateWhenReady === true ? '正在进入…' : undefined");
  });
});
