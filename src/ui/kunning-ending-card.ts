import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { openCardModal, type CardModalButton } from './explore-modals';

/** 第四节单场预览结束卡；正式流程直接进入养心殿。 */
export function openKunningEndingCard(
  mvvm: MVVMPlugin,
  callbacks: { onClose?: () => void; onReturnCining?: () => void } = {},
): ModalHandle {
  const buttons: CardModalButton[] = [
    {
      label: '继续探索',
      variant: 'primary',
      width: 200,
      onClick: () => {},
    },
  ];
  if (callbacks.onReturnCining) {
    buttons.push({
      label: '返回慈宁宫',
      variant: 'secondary',
      width: 200,
      onClick: () => {
        callbacks.onReturnCining?.();
      },
    });
  }
  return openCardModal(mvvm, {
    title: '第一章 · 第四节 完',
    panelWidth: 560,
    radius: 10,
    scrim: 0.82,
    name: 'kunning-ending',
    bodyPadding: 24,
    bodyGap: 14,
    align: 'center',
    texts: [
      { text: '偏门已开，第四节预览结束。', size: 'lg', align: 'center' },
      {
        text: '正式剧情将进入养心殿。预览不保存进度，可继续探索坤宁宫或返回慈宁宫。',
        size: 'sm',
        tone: 'muted',
        align: 'center',
        wrap: true,
      },
    ],
    buttons,
    buttonRowJustify: 'center',
    onClose: callbacks.onClose,
  });
}
