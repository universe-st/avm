import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { Button, Column, Image, Panel, Text } from '@phaser-mvvm/widgets/compose';
import { MODAL_NO_AUTOFOCUS } from './modal-guard';

/**
 * 御膳房「区域地图」面板（2026-11-29 用户要求）。
 *
 * 只展示**已探索**的地形：没去过的地方是纯黑迷雾（和世界里的暗幕同一套语义），
 * 楼上贴着当前角色位置与区域名。**不显示敌人、视锥、巡逻**——设计稿明确不做雷达，
 * 这张图只回答「我去过哪儿、往哪走能接上」。
 *
 * 预览图由场景在打开时用 `img.map.ch01.kitchen` + 已探索集合现场画出来（见
 * `Ch01KitchenScene.buildMapPreview()`），这里只负责把它放进一个可关闭的面板。
 */
export interface KitchenMapModalModel {
  /** 场景生成的预览纹理 key。 */
  readonly texture: string;
  readonly width: number;
  readonly height: number;
  readonly title: string;
  readonly onClose: () => void;
}

export function openKitchenMapModal(
  mvvm: MVVMPlugin,
  model: KitchenMapModalModel,
): ModalHandle {
  let modal: ModalHandle | null = null;
  const close = (): void => {
    modal?.close();
    modal = null;
    model.onClose();
  };
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 436, padding: 18, gap: 10, variant: 'surface' }, () => {
        Text(model.title, { size: 'lg', align: 'center', style: { fontStyle: 'bold' } });
        Image({ texture: model.texture, width: model.width, height: model.height });
        Text('深色 = 还没去过', { size: 'xs', tone: 'muted', align: 'center' });
        Column({ width: 'fill', alignItems: 'center' }, () => {
          Button('关闭', { variant: 'primary', size: 'md', width: 160, onClick: close });
        });
      });
    },
    { ...MODAL_NO_AUTOFOCUS, dismissible: true, name: 'kitchen-map' },
  );
  modal.widget.setScrollFactor(0);
  return modal;
}