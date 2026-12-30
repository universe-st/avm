import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { imageReviewModalSize, openImageReviewModal } from './explore-modals';

/** 纯几何：给定设计画布与图样原图比例，算出弹窗内图样尺寸（保证整体在屏内、不裁切、不变形）。 */
export function kunningEdictModalImageSize(srcW: number, srcH: number): { width: number; height: number; panelWidth: number } {
  return imageReviewModalSize(srcW, srcH);
}

/**
 * 坤宁宫手谕图样独立回看弹窗（拿到手谕后随时回主纸堆点「查看手谕」打开；
 * 点「收起图样」/ Esc / 返回键关闭即回自由探索，不播台词、不重跑剧情）。
 * 兼容包装：通用实现见 `explore-modals.ts` 的 `openImageReviewModal`。
 */
export function openKunningEdictReviewModal(
  mvvm: MVVMPlugin,
  textureKey: string,
  srcW: number,
  srcH: number,
  callbacks: { onClose?: () => void } = {},
): ModalHandle {
  return openImageReviewModal(mvvm, {
    textureKey,
    srcWidth: srcW,
    srcHeight: srcH,
    title: '手谕残页 · 引泉图样',
    caption: '两方莲池 · 四圈石狮 · 圈旁朱线箭头标示狮口朝向',
    closeLabel: '收起图样',
    scrim: 0.82,
    name: 'kunning-edict-review',
    onClose: callbacks.onClose,
  });
}
