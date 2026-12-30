import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { Button, Column, Panel, Row, Text } from '@phaser-mvvm/widgets/compose';
import { cardHeader } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';

/**
 * 坤宁宫南门「返回慈宁宫」二次确认弹窗。
 * 防误触（开局站位/推进对话键余波/手机误点黄按钮）；明确告知周目进度已自动保留。
 */
export function openKunningLeaveConfirm(
  mvvm: MVVMPlugin,
  callbacks: { onConfirm: () => void; onClose?: () => void },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 580, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader('返回慈宁宫？');
        Column({ width: 'fill', padding: 22, gap: 16, alignItems: 'stretch' }, () => {
          Text('周目进度、背包和已开启的宝箱都会自动保留。回到慈宁宫后，可再从北门进入坤宁宫。', {
            size: 'sm',
            tone: 'muted',
            wrap: true,
          });
          Row({ width: 'fill', gap: 16, justifyContent: 'end' }, () => {
            Button('继续留在坤宁宫', {
              variant: 'secondary',
              size: 'md',
              width: 220,
              onClick: () => {
                modal?.close();
              },
            });
            Button('返回慈宁宫', {
              variant: 'primary',
              size: 'md',
              width: 180,
              onClick: () => {
                modal?.close();
                callbacks.onConfirm();
              },
            });
          });
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      transition: modalTransition(),
      scrim: 0.78,
      dismissible: true,
      name: 'kunning-leave-confirm',
      onClose: () => callbacks.onClose?.(),
    },
  );
  modal.widget.setScrollFactor(0);
  return modal;
}
