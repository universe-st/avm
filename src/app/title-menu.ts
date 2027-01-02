import {
  CHECKPOINT_LABELS,
  captureProgressBackup,
  clearProgress,
  restoreProgressBackup,
  type ProgressV1,
} from './progress';
import {
  captureRunStateBackup,
  commitRunState,
  restoreRunStateBackup,
  type RunCommitResult,
  type SaveRunOptions,
} from './run-store';
import {
  captureActiveSlotBackup,
  forgetActiveSlot,
  restoreActiveSlotBackup,
} from './save/active-slot';
import { starterRun } from '../rpg/run-state';
import { defaultLocalStorage } from './local-storage';
import { clearAllFogMemory } from '../world/kitchen-fog-memory';

/**
 * 标题页主菜单的纯逻辑（A03）。
 *
 * 目的：把「有进度时主按钮变成继续游戏、开始游戏降为新的游戏」这条契约从场景里抽出来，
 * 让布局、确认闸和新游戏落盘都能在 Node 里单测；场景只按返回值建按钮。
 *
 * 约束：
 * - **预览模式不写盘**：`startNewGame({ preview: true })` 原样落到 `resetRunState()` 的护栏；
 * - 新游戏只重置当前周目（`avm.run.v1`），**不动 3 个手动存档槽**；
 *   自动进度检查点（`avm.progress.v1`）随确认一起清掉，避免序章退出后「继续游戏」指向旧进度；
 * - 文案集中在这里，场景与测试读同一份，避免「确认了但按钮叫另一个名字」。
 */

export const TITLE_START_LABEL = '开始游戏';
export const TITLE_NEW_GAME_LABEL = '新的游戏';
export const TITLE_CONTINUE_LABEL = '继续游戏';

export type TitleMainAction = 'start' | 'continue';

export interface TitleMenuLayout {
  /** 默认主按钮：无进度是「开始游戏」，有进度是「继续游戏」。 */
  readonly main: TitleMainAction;
  /** 「开始游戏」/「新的游戏」这一格的文案。 */
  readonly startLabel: typeof TITLE_START_LABEL | typeof TITLE_NEW_GAME_LABEL;
  readonly startVariant: 'primary' | 'secondary';
  readonly continueVariant: 'primary' | 'secondary';
  readonly continueDisabled: boolean;
  /** 无进度时才显示的说明行。 */
  readonly showNoProgressHint: boolean;
  /** 有进度时显示在「继续游戏」下面的检查点文案；无进度为 null。 */
  readonly checkpointLabel: string | null;
}

/** 标题主菜单布局：只按「有没有正式进度」分流，不读设备、不读 Phaser。 */
export function titleMenuLayout(progress: ProgressV1 | null): TitleMenuLayout {
  const hasProgress = progress !== null;
  return {
    main: hasProgress ? 'continue' : 'start',
    startLabel: hasProgress ? TITLE_NEW_GAME_LABEL : TITLE_START_LABEL,
    startVariant: hasProgress ? 'secondary' : 'primary',
    continueVariant: hasProgress ? 'primary' : 'secondary',
    continueDisabled: !hasProgress,
    showNoProgressHint: !hasProgress,
    checkpointLabel: progress ? CHECKPOINT_LABELS[progress.checkpoint] : null,
  };
}

/**
 * 新的游戏是否需要先确认。
 *
 * 首次没有进度时直接开始（没有任何东西会被覆盖）；有进度才弹确认，
 * 明确「当前周目重置、手动存档槽保留」。
 */
export function newGameNeedsConfirm(progress: ProgressV1 | null): boolean {
  return progress !== null;
}

/** 确认弹窗的全部文案（场景与测试共用）。 */
export const NEW_GAME_CONFIRM_COPY = {
  title: '开始新的游戏？',
  resetBody: '当前周目的等级、经验、背包和游玩时长会重置。',
  /** 有手动存档时：明确只有手动槽能找回旧进度。 */
  keepBody: '手动存档槽不会被清除，之后仍可在标题「读取存档」里回到之前保存的进度。',
  /** 没有手动存档时：不要暗示还能找回旧进度。 */
  noSaveBody: '当前没有手动存档，之前周目的进度无法找回。',
  confirm: '开始新的游戏',
  cancel: '取消',
} as const;

/** 确认卡第二段说明：只有真的存在手动存档时才承诺「能找回」。 */
export function newGameConfirmBody(hasManualSave: boolean): string {
  return hasManualSave ? NEW_GAME_CONFIRM_COPY.keepBody : NEW_GAME_CONFIRM_COPY.noSaveBody;
}

export type StartNewGameOptions = SaveRunOptions;

/**
 * 新游戏：重置当前周目。
 *
 * 这是标题页唯一的「新游戏」落盘点——场景不要直接调 `resetRunState()`，
 * 否则预览护栏会散在两边。手动存档槽（`avm.save.v1.slot*`）不在这个函数里，天然不受影响。
 *
 * 同时清掉标题「继续游戏」的自动检查点：否则玩家在序章退出后重开，
 * 标题仍会拿旧检查点提供「继续游戏」，但当前周目已经被重置——两个入口自相矛盾。
 * 预览不写盘，也不清；取消走不到这里。
 */
export function startNewGame(options: StartNewGameOptions = {}): RunCommitResult {
  const preview = options.preview === true;
  const run = preview ? starterRun() : { ...starterRun(), chestSeed: Date.now() >>> 0 };
  if (preview) return { ok: true, run, persisted: false };
  const store = options.storage === undefined ? defaultLocalStorage() : options.storage;
  if (!store) return { ok: false, run, reason: 'unavailable' };

  const runBackup = captureRunStateBackup(store);
  const progressBackup = captureProgressBackup(store);
  const activeSlotBackup = captureActiveSlotBackup(store);
  const rollback = (): void => {
    restoreRunStateBackup(runBackup, store);
    restoreProgressBackup(progressBackup, store);
    restoreActiveSlotBackup(activeSlotBackup, store);
  };

  // 先写新 run；在此之前不改旧检查点、最近槽位与雾记忆。
  const written = commitRunState(run, { ...options, storage: store });
  if (!written.ok) {
    rollback();
    return written;
  }
  if (!clearProgress(store)) {
    rollback();
    return { ok: false, run, reason: 'io' };
  }
  if (!forgetActiveSlot(store)) {
    rollback();
    return { ok: false, run, reason: 'io' };
  }
  // 只有 run、检查点、活动槽位全部成功后，才丢弃旧周目的房间级雾记忆。
  clearAllFogMemory();
  return { ok: true, run, persisted: true };
}
