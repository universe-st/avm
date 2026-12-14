import { playClock } from '../play-time';
import type Phaser from 'phaser';
import { enterModule } from '../director';
import { MODULES } from '../modules';
import { saveLoadRoute } from './restore-plan';
import { adoptRunState } from '../run-store';
import type { SaveDataV1 } from './schema';

/**
 * 读档的场景跳转胶水（唯一入口）。
 *
 * - 目标模块与当前场景不同：走 `enterModule()`（资源门禁 + 资源生命周期 + `from.scene.start()`）；
 * - 目标就是当前场景：`scene.restart(data)`，避免「从寝室点读档」先绕一圈加载页。
 *
 * 数据形状恒定是 `{ restore: SaveDataV1 }`：场景 `init()` 用
 * `readRestorePayload()` 认它，认不到就当作普通启动（不写存档也不会崩）。
 */
export interface RestoreSaveOptions {
  /** 预览模式：不写当前周目，并把 preview 继续传给目标场景。 */
  readonly preview?: boolean;
}

export async function restoreSaveFromScene(
  scene: Phaser.Scene,
  save: SaveDataV1,
  options: RestoreSaveOptions = {},
): Promise<boolean> {
  const route = saveLoadRoute(save);
  if (!route) {
    console.warn(`[save] 存档模块不可读档：${String(save.module)}`);
    return false;
  }
  const preview = options.preview === true;
  // 读档同时恢复当前周目；旧档没有 run 时回到 Lv.1 新周目。预览只读内存。
  adoptRunState(save.run, { preview });
  if (!preview) playClock.begin(save);
  const data = {
    ...route.data,
    ...(preview ? { preview: true } : {}),
  };
  if (scene.scene.key === MODULES[route.module].sceneKey) {
    if (!preview) scene.events.once('create', playClock.hold());
    scene.scene.restart(data);
    return true;
  }
  await enterModule(scene, route.module, data);
  return true;
}
