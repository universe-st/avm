import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { Button, Column, Image, Panel, Row, Text } from '@phaser-mvvm/widgets/compose';
import { getViewportPlan } from '../app/viewport';
import { cardHeader } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';

/** 纯几何：给定设计画布与图样原图比例，算出弹窗内图样尺寸（保证整体在屏内、不裁切、不变形）。 */
export function kunningEdictModalImageSize(srcW: number, srcH: number): { width: number; height: number; panelWidth: number } {
  const plan = getViewportPlan();
  const sw = Math.max(1, srcW || 640);
  const sh = Math.max(1, srcH || 800);
  const panelWidth = Math.min(580, plan.designWidth - 64);
  let width = Math.min(panelWidth - 48, 468);
  let height = (width * sh) / sw;
  const maxImageH = Math.max(200, Math.min(720, plan.designHeight * 0.54));
  if (height > maxImageH) {
    const k = maxImageH / height;
    height *= k;
    width *= k;
  }
  return { width: Math.round(width), height: Math.round(height), panelWidth };
}

/**
 * 坤宁宫手谕图样独立回看弹窗（拿到手谕后随时回主纸堆点「查看手谕」打开；
 * 点「收起图样」/ Esc / 返回键关闭即回自由探索，不播台词、不重跑剧情）。
 */
export function openKunningEdictReviewModal(
  mvvm: MVVMPlugin,
  textureKey: string,
  srcW: number,
  srcH: number,
  callbacks: { onClose?: () => void } = {},
): ModalHandle {
  const { width: imgW, height: imgH, panelWidth } = kunningEdictModalImageSize(srcW, srcH);
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: panelWidth, padding: 0, gap: 0, variant: 'surface', radius: 12, elevation: 10 }, () => {
        cardHeader('手谕残页 · 引泉图样');
        Column({ width: 'fill', padding: 20, gap: 14, alignItems: 'center' }, () => {
          Text('两方莲池 · 四圈石狮 · 圈旁朱线箭头标示狮口朝向', {
            size: 'sm',
            tone: 'muted',
            align: 'center',
            wrap: true,
          });
          Image({ texture: textureKey, width: imgW, height: imgH });
          Row({ width: 'fill', justifyContent: 'center', padding: { top: 4, bottom: 2, left: 0, right: 0 } }, () => {
            Button('收起图样', {
              variant: 'primary',
              size: 'md',
              width: 220,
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
      name: 'kunning-edict-review',
      onClose: () => callbacks.onClose?.(),
    },
  );
  modal.widget.setScrollFactor(0);
  return modal;
}
