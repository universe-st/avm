/**
 * 探索场景「提交当前周目」的纯状态机。
 *
 * 只有写入真的成功才清 dirty 与防抖时间；失败保留 dirty 并安排重试，
 * 同一段失败只提醒一次，避免每次 debounce 都刷屏。
 */
export const EXPLORE_COMMIT_RETRY_MS = 1500;

export interface ExploreCommitState {
  readonly dirty: boolean;
  readonly saveAt: number;
  readonly notified: boolean;
}

export interface ExploreCommitSettlement extends ExploreCommitState {
  readonly notify: boolean;
}

export function settleExploreCommit(ok: boolean, now: number, state: ExploreCommitState): ExploreCommitSettlement {
  if (ok) return { dirty: false, saveAt: 0, notified: false, notify: false };
  return {
    dirty: state.dirty,
    saveAt: now + EXPLORE_COMMIT_RETRY_MS,
    notified: true,
    notify: !state.notified,
  };
}
