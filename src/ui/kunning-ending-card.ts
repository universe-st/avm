import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { openCardModal, type CardModalButton } from './explore-modals';

/** 第一章第四节 · 完：轻量结束卡（明示养心殿待续；可继续探索、返回慈宁宫，不跳不存在的场景）。 */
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
      { text: '养心殿尚未开放，后续章节待续。', size: 'lg', align: 'center' },
      {
        text: '坤宁宫已探索完成。你可以继续回走探索、在菜单中随时手动存档，或返回慈宁宫。',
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
