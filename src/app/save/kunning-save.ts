import type { BgmId } from '../../audio/bgm-tracks';
import type { Facing } from '../../map/types';
import type { RunStateV1 } from '../../rpg/run-state';
import { playClock } from '../play-time';
import { createSaveData, type SaveDataV1, type SaveSlotId } from './schema';
import { writeSlot, type SaveWriteResult } from './save-store';

/**
 * 坤宁宫场景的手动存档入口（2026-12-29）。
 *
 * 与慈宁宫同一条路径：场景先 `bag.saveKunning(state)` 把坤宁宫进度写进周目，
 * 再把此刻周目 + 落点 + 目标 + BGM 写成一个 v1 存档槽；读档走既有
 * `restoreSaveFromScene()` → 场景 `init(restore)`。
 */
export interface KunningSaveInput {
  readonly slot: SaveSlotId;
  readonly objective: string;
  readonly bgmId: BgmId | null;
  /** 房间局部设计像素坐标（不含 room.origin）。 */
  readonly player: { readonly x: number; readonly y: number; readonly facing: Facing };
  /** 当前周目快照（应已包含 kunning）。 */
  readonly run: RunStateV1;
  readonly now?: number;
}

function createKunningSave(input: KunningSaveInput): SaveDataV1 {
  return createSaveData({
    ...playClock.snapshot(),
    slot: input.slot,
    module: 'ch01Kunning',
    objective: input.objective,
    bgmId: input.bgmId,
    player: input.player,
    // 能进坤宁宫就说明第一至第三节都已完成：状态事实，不是占位值。
    dorm: { talkedZheng: true, phoneFound: true },
    run: input.run,
    ...(input.now === undefined ? {} : { now: input.now }),
  });
}

/** 写一个手动槽（单槽原子；失败原因按 SAVE_WRITE_MESSAGES 提示）。 */
export function saveKunningSlot(input: KunningSaveInput): SaveWriteResult {
  return writeSlot(createKunningSave(input));
}
