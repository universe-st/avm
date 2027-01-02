import { gateOverlay } from '../resource/gate-overlay';
import { playClock } from './play-time';
import type Phaser from 'phaser';
import {
  loadSceneResources,
  releaseSceneResourcesAfterCreate,
} from '../resource/scene-resources';
import { assetService } from '../resource/asset-service';
import { MODULES, type ModuleId } from './modules';

/** 防止双击/连续剧情事件在同一帧里发起两次跳转。 */
let transitioning = false;

export type EnterModuleResult =
  | { readonly ok: true; readonly sceneKey: string }
  | { readonly ok: false; readonly reason: 'busy' };

/** 场景切换锁是否仍被占用（读档等事务在改持久化状态前必须先查它）。 */
export function isSceneTransitioning(): boolean {
  return transitioning;
}

export interface EnterModuleOptions {
  /**
   * 目标 bundle **已经预取就绪**时跳过加载页（不亮页、不 hold），直接切场景。
   *
   * 只给「CG → 场景」这种自带转场的时间线用：马赛克层正在溶解，
   * 加载页要是插进来，玩家看到的就是「马赛克 → 加载页 → 场景」三段，
   * 而不是一次连续的画风切换。资源没就绪时**原样走默认门禁**（加载页 + 进度），
   * 所以其他场景的观感不变。
   */
  readonly skipGateWhenReady?: boolean;
}

/**
 * 场景门禁：先保证资源就绪并显示加载页，再切场景，最后回收旧场景的资源。
 *
 * 调用方必须传当前场景，用 `scene.start()` 让 Phaser 正确停掉旧场景；
 * 全局 `game.scene.start()` 不会停旧场景，容易留下重叠的 UIRoot。
 *
 * 资源生命周期：
 * 1. `loadSceneResources()` 加载目标 bundle 闭包（常驻包自动带上）；
 * 2. `from.scene.start()` 切场景；
 * 3. 目标场景 `create` 后释放不属于它的非常驻 bundle。
 *
 * `data` 会原样传给目标场景的 `init()`：地图 → 战斗、战斗 → 地图的剧情状态
 * 都走这里，不另开一套 `scene.start`。
 */
export async function enterModule(
  from: Phaser.Scene,
  id: ModuleId,
  data?: unknown,
  options: EnterModuleOptions = {},
): Promise<EnterModuleResult> {
  if (transitioning) {
    console.warn(`[director] 场景切换进行中，忽略重复请求：${id}`);
    return { ok: false, reason: 'busy' };
  }
  transitioning = true;
  const releaseClock = playClock.hold();

  try {
    const module = MODULES[id];
    /**
     * 从这一刻起压住加载页，直到目标场景画完第一帧（2026-12-05 修「点跳过之后黑屏很久」）。
     *
     * 只在 `skipGateWhenReady`（CG → 场景）时补亮一页：那条路资源命中会走静默 `ensure()`，
     * 本来就没有遮罩，而寝室 `create()` 在手机上要几百毫秒，中途就是黑屏。
     * 其余路径门禁自己会亮页，这里只需要「别提前撤」。
     */
    assetService.beginHandoff(options.skipGateWhenReady === true ? '正在进入…' : undefined);
    if (options.skipGateWhenReady === true && assetService.isReady(module.requires)) {
      /**
       * 预取命中：资源都在 cache 里，门禁只剩「排队 + 亮页 + 520ms hold」。
       * 这里仍然走 `ensure()`（资源生命周期与释放规则一致），只是静默、不 hold。
       */
      await assetService.ensure(module.requires, { show: 'never' });
    } else {
      await loadSceneResources(module.requires, {
        label: module.gate.title,
        ...(module.gate.holdMs === undefined ? {} : { holdMs: module.gate.holdMs }),
      });
    }

    const target = from.scene.manager.getScene(module.sceneKey);
    if (target) {
      releaseSceneResourcesAfterCreate(target, module.requires);
    } else {
      console.warn(`[director] 找不到目标场景：${module.sceneKey}，跳过资源回收`);
    }

    from.scene.start(module.sceneKey, data as object | undefined);
    // 等新场景真的画出一帧再撤罩：`scene.start()` 只是排队，`create()` 会在下一帧把主线程堵住。
    if (id === 'title') playClock.leave();
    await new Promise<void>((resolve) => {
      afterScenePainted(() => {
        assetService.endHandoff();
        void gateOverlay.whenHidden().then(releaseClock);
        resolve();
      });
    });
    return { ok: true, sceneKey: module.sceneKey };
  } catch (error) {
    assetService.endHandoff();
    if (from.scene.key === MODULES.title.sceneKey) playClock.leave();
    releaseClock();
    throw error;
  } finally {
    transitioning = false;
  }
}

/**
 * 等目标场景把第一帧提交掉（两次 rAF）再调 `fn`。
 *
 * 只等一次不够：`scene.start()` 把创建排进队列，第一次 rAF 里场景才 `create()` 并渲染，
 * 第二次 rAF 才是「这一帧已经进合成器」。后台标签页不跑 rAF，用定时器兜底。
 */
function afterScenePainted(fn: () => void): void {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    fn();
    return;
  }
  let done = false;
  const run = (): void => {
    if (done) return;
    done = true;
    fn();
  };
  window.requestAnimationFrame(() => window.requestAnimationFrame(run));
  window.setTimeout(run, 600);
}
