import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { Button, Column, Panel, Row, Text } from '@phaser-mvvm/widgets/compose';
import { cardHeader } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';

/** 第一章第四节 · 完：轻量结束卡（可关闭继续探索；不切不存在的养心殿场景）。 */
export function openKunningEndingCard(
  mvvm: MVVMPlugin,
  callbacks: { onClose?: () => void } = {},
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 560, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader('第一章 · 第四节 完');
        Column({ width: 'fill', padding: 24, gap: 14, alignItems: 'center' }, () => {
          Text('养心殿，就在门后。', { size: 'lg', align: 'center' });
          Text('坤宁宫已探索完成。仍可在宫中回走，或回到殿外。', {
            size: 'sm',
            tone: 'muted',
            align: 'center',
            wrap: true,
          });
          Row({ width: 'fill', justifyContent: 'center' }, () => {
            Button('继续探索', {
              variant: 'primary',
              size: 'md',
              width: 200,
              onClick: () => {
                modal?.close();
              },
            });
          });
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      transition: modalTransition(),
      scrim: 0.82,
      dismissible: true,
      name: 'kunning-ending',
      onClose: () => callbacks.onClose?.(),
    },
  );
  modal.widget.setScrollFactor(0);
  return modal;
}
