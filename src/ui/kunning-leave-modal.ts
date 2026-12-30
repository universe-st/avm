import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { openConfirmModal } from './explore-modals';

/**
 * 坤宁宫南门「返回慈宁宫」二次确认弹窗。
 * 防误触（开局站位/推进对话键余波/手机误点黄按钮）；明确告知周目进度已自动保留。
 * 兼容包装：通用实现见 `explore-modals.ts` 的 `openConfirmModal`。
 */
export function openKunningLeaveConfirm(
  mvvm: MVVMPlugin,
  callbacks: { onConfirm: () => void; onClose?: () => void },
): ModalHandle {
  return openConfirmModal(mvvm, {
    title: '返回慈宁宫？',
    message: '周目进度、背包和已开启的宝箱都会自动保留。回到慈宁宫后，可再从北门进入坤宁宫。',
    cancelLabel: '继续留在坤宁宫',
    confirmLabel: '返回慈宁宫',
    cancelWidth: 220,
    confirmWidth: 180,
    bodyGap: 16,
    scrim: 0.78,
    name: 'kunning-leave-confirm',
    onConfirm: callbacks.onConfirm,
    onClose: callbacks.onClose,
  });
}
