import { playClock } from '../play-time';
import type Phaser from 'phaser';
import { enterModule } from '../director';
import { MODULES } from '../modules';
import { saveLoadRoute } from './restore-plan';
import {
  adoptRunState,
  captureRunStateBackup,
  restoreRunStateBackup,
} from '../run-store';
import { rememberActiveSlot } from './active-slot';
import type { SaveDataV1 } from './schema';

/**
 * 读档的场景跳转胶水（唯一入口）。
 *
 * - 目标模块与当前场景不同：走 `enterModule()`（资源门禁 + 资源生命周期 + `from.scene.start()`）；
 * - 目标就是当前场景：`scene.restart(data)`，避免「从寝室点读档」先绕一圈加载页。
 *
 * 数据形状恒定是 `{ restore: SaveDataV1 }`：场景 `init()` 用
 * `readRestorePayload()` 认它，认不到就当作普通启动（不写存档也不会崩）。
 * 可选字段（`run`、`kitchenRecap`、`kitchenExplored` 等）随整份 `save` 原样传递，
 * 由目标场景在自己的 `init()` / `create()` 里按模块语义恢复。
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
  const data = {
    ...route.data,
    ...(preview ? { preview: true } : {}),
  };
  if (scene.scene.key === MODULES[route.module].sceneKey) {
    // 同场景 restart 前也要先备份周目：restart 同步抛错时逐字节还原，别把当前周目停在被读档内容上。
    const backup = preview ? null : captureRunStateBackup();
    if (!preview) {
      // 同一场景 restart：先恢复周目再重启，目标场景 create() 直接读到新周目。
      adoptRunState(save.run, { preview });
    }
    try {
      scene.scene.restart(data);
      if (!preview) {
        rememberActiveSlot(save.slot);
        playClock.begin(save);
        scene.events.once('create', playClock.hold());
      }
    } catch (error) {
      if (backup) restoreRunStateBackup(backup);
      throw error;
    }
    return true;
  }
  // 跨场景读档：目标场景 create() 会从当前周目读进度，因此正式模式要先写周目；
  // 但资源加载 / 切场可能失败——保留原始 JSON，失败时逐字节回滚，避免标题还停着、周目已被换掉。
  const backup = preview ? null : captureRunStateBackup();
  if (!preview) adoptRunState(save.run, { preview });
  try {
    await enterModule(scene, route.module, data);
  } catch (error) {
    if (backup) restoreRunStateBackup(backup);
    throw error;
  }
  // 切场成功后再切游玩时钟；失败路径完全不碰它。
  if (!preview) {
    rememberActiveSlot(save.slot);
    playClock.begin(save);
  }
  return true;
}
