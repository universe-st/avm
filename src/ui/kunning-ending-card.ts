import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { Button, Column, Panel, Row, Text } from '@phaser-mvvm/widgets/compose';
import { cardHeader } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';

/** 第一章第四节 · 完：轻量结束卡（明示养心殿待续；可继续探索、返回慈宁宫，不跳不存在的场景）。 */
export function openKunningEndingCard(
  mvvm: MVVMPlugin,
  callbacks: { onClose?: () => void; onReturnCining?: () => void } = {},
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 560, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader('第一章 · 第四节 完');
        Column({ width: 'fill', padding: 24, gap: 14, alignItems: 'center' }, () => {
          Text('养心殿尚未开放，后续章节待续。', { size: 'lg', align: 'center' });
          Text('坤宁宫已探索完成。你可以继续回走探索、在菜单中随时手动存档，或返回慈宁宫。', {
            size: 'sm',
            tone: 'muted',
            align: 'center',
            wrap: true,
          });
          Row({ width: 'fill', justifyContent: 'center', gap: 16 }, () => {
            Button('继续探索', {
              variant: 'primary',
              size: 'md',
              width: 200,
              onClick: () => {
                modal?.close();
              },
            });
            if (callbacks.onReturnCining) {
              Button('返回慈宁宫', {
                variant: 'secondary',
                size: 'md',
                width: 200,
                onClick: () => {
                  modal?.close();
                  callbacks.onReturnCining?.();
                },
              });
            }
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
