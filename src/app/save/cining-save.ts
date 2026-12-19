import type { BgmId } from '../../audio/bgm-tracks';
import type { Facing } from '../../map/types';
import type { RunStateV1 } from '../../rpg/run-state';
import { playClock } from '../play-time';
import { createSaveData, type SaveDataV1, type SaveSlotId } from './schema';
import { writeSlot, type SaveWriteResult } from './save-store';

/**
 * 慈宁宫场景的**手动存档入口**（C5）。
 *
 * 场景 `src/scenes/ch01-cining-scene.ts` 的 `saveToSlot()` 直接调 `saveCiningSlot()` 写槽；
 * 读档走既有的 `restoreSaveFromScene()` → `adoptRunState(save.run)` → 场景 `bag.cining()`，
 * 所以这里只保留「此刻的周目 + 落点 + 目标 + BGM → 一份 v1 存档并写槽」这一条路径，
 * 不再另写一套读档/状态解析（那会和 `cining-state.ts` / `field-bag.ts` 重复）。
 *
 * 与御膳房/寝室的唯一差别：**本区进度不在 `flags` 里**，而在周目快照 `run.cining`。
 * 场景在调用前必须先 `bag.saveCining(state)`（把门桥/四狮/已清/铜钥/探索写进周目）。
 */

export interface CiningSaveInput {
  readonly slot: SaveSlotId;
  /** HUD 那一刻的目标文案。 */
  readonly objective: string;
  /** 写盘那一刻正在播的曲目；静场传 null。 */
  readonly bgmId: BgmId | null;
  /** **房间局部**设计像素坐标（与 `SavePlayerV1` 同口径，不含 `room.origin`）。 */
  readonly player: { readonly x: number; readonly y: number; readonly facing: Facing };
  /** 当前周目快照（应已包含 `cining`）。 */
  readonly run: RunStateV1;
  readonly now?: number;
}

function createCiningSave(input: CiningSaveInput): SaveDataV1 {
  return createSaveData({
    ...playClock.snapshot(),
    slot: input.slot,
    module: 'ch01Cining',
    objective: input.objective,
    bgmId: input.bgmId,
    player: input.player,
    // 能进慈宁宫就说明第一、二节都已完成：这是状态事实，不是占位值。
    dorm: { talkedZheng: true, phoneFound: true },
    run: input.run,
    ...(input.now === undefined ? {} : { now: input.now }),
  });
}

/** 写一个手动槽（单槽原子；失败原因按 `SAVE_WRITE_MESSAGES` 提示，不影响其他槽）。 */
export function saveCiningSlot(input: CiningSaveInput): SaveWriteResult {
  return writeSlot(createCiningSave(input));
}
