import { playClock } from '../play-time';
import type Phaser from 'phaser';
import { enterModule, isSceneTransitioning } from '../director';
import { MODULES } from '../modules';
import { saveLoadRoute } from './restore-plan';
import {
  RunStatePersistenceError,
  captureRunStateBackup,
  restoreRunStateBackup,
  tryAdoptRunState,
} from '../run-store';
import { rememberActiveSlot } from './active-slot';
import type { SaveDataV1 } from './schema';
import {
  beginFogMemoryTransaction,
  commitFogMemoryTransaction,
  rollbackFogMemoryTransaction,
  type FogMemoryTransaction,
} from '../../world/kitchen-fog-memory';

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

export type SaveRestoreFailureReason = 'busy' | 'storage';

export class SaveRestoreError extends Error {
  readonly reason: SaveRestoreFailureReason;

  constructor(reason: SaveRestoreFailureReason, message: string) {
    super(message);
    this.name = 'SaveRestoreError';
    this.reason = reason;
  }
}

/** 读档失败给玩家看的短文案（标题/场景通知共用）。 */
export function saveRestoreErrorMessage(error: unknown): string {
  if (error instanceof SaveRestoreError) return error.message;
  if (error instanceof RunStatePersistenceError) {
    return `读档失败：${error.message}。旧进度未被改动，请重试。`;
  }
  return '读档失败，请重试。';
}

/**
 * 同一时刻只允许一个读档事务（含同场景 restart 与跨场景切场）。
 * 切场锁覆盖目标场景创建/首帧，本锁覆盖读档备份→提交的完整窗口；
 * 并发第二次请求显式失败，绝不静默当作成功。
 */
let restoreInFlight = false;

interface SceneEventSource {
  once?: (event: string, fn: () => void) => void;
  off?: (event: string, fn: () => void) => void;
  listenerCount?: (event: string) => number;
}

/**
 * 同场景 `restart` 的 create 事件在下一帧才触发；真实 Phaser Scene 的 EventEmitter
 * 有 `listenerCount`，在这里等 create 后再提交 slot/clock 并释放读档锁。
 * 单测里的假 scene 没有 EventEmitter，退化为等一个微任务，仍能挡住同一 tick 的并发读档。
 */
function waitForSceneCreate(scene: Phaser.Scene): Promise<void> {
  const events = (scene as unknown as { events?: SceneEventSource }).events;
  if (
    !events
    || typeof events.once !== 'function'
    || typeof events.off !== 'function'
    || typeof events.listenerCount !== 'function'
  ) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finish = (): void => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimeout(timer);
      events.off?.('create', finish);
      resolve();
    };
    events.once?.('create', finish);
    timer = setTimeout(finish, 600);
  });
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
  const transitioningNow =
    typeof isSceneTransitioning === 'function' ? isSceneTransitioning() : false;
  if (restoreInFlight || transitioningNow) {
    throw new SaveRestoreError('busy', '场景正在切换，请稍后再试。');
  }
  restoreInFlight = true;
  const preview = options.preview === true;
  const data = {
    ...route.data,
    ...(preview ? { preview: true } : {}),
  };
  let backup: ReturnType<typeof captureRunStateBackup> | null = null;
  let fogTx: FogMemoryTransaction | null = null;
  try {
    if (!preview) {
      backup = captureRunStateBackup();
      // 读档/开新周目必须换雾记忆代次；目标场景 create() 期间写入新代次，失败整体回滚旧代次。
      fogTx = beginFogMemoryTransaction();
      const adopted = tryAdoptRunState(save.run, { preview: false });
      if (!adopted.ok) {
        rollbackFogMemoryTransaction(fogTx);
        fogTx = null;
        throw new RunStatePersistenceError(adopted.reason);
      }
    }

    if (scene.scene.key === MODULES[route.module].sceneKey) {
      // 同场景 restart：先恢复周目再重启，目标场景 create() 直接读到新周目。
      scene.scene.restart(data);
      await waitForSceneCreate(scene);
      if (!preview) {
        commitFogMemoryTransaction(fogTx!);
        fogTx = null;
        rememberActiveSlot(save.slot);
        playClock.begin(save);
      }
      return true;
    }

    // 跨场景读档：目标场景 create() 会从当前周目读进度，因此正式模式要先写周目；
    // 但资源加载 / 切场可能失败——保留原始 JSON，失败时逐字节回滚，避免标题还停着、周目已被换掉。
    const entered = await enterModule(scene, route.module, data);
    if (entered && entered.ok === false) {
      throw new SaveRestoreError('busy', '场景正在切换，请稍后再试。');
    }
    // 切场真的画完首帧后再提交雾记忆代次、活动槽与游玩时钟；失败路径完全不碰它们。
    if (!preview) {
      commitFogMemoryTransaction(fogTx!);
      fogTx = null;
      rememberActiveSlot(save.slot);
      playClock.begin(save);
    }
    return true;
  } catch (error) {
    if (fogTx) {
      rollbackFogMemoryTransaction(fogTx);
      fogTx = null;
    }
    if (backup) restoreRunStateBackup(backup);
    throw error;
  } finally {
    restoreInFlight = false;
  }
}
