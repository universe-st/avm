import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import type { LabelTone } from '@phaser-mvvm/widgets';
import { Button, Column, Image, Panel, Row, Text } from '@phaser-mvvm/widgets/compose';
import { getViewportPlan } from '../app/viewport';
import { cardHeader } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';

/**
 * 探索地图通用模态（确认框 / 卡片 / 看图弹窗）。
 *
 * 原 `kunning-leave-modal.ts`、`kunning-ending-card.ts`、`kunning-edict-modal.ts` 与
 * `kitchen-modals.ts` 的 `openKitchenExitConfirm` 各自手写同一套外壳：
 * `Panel(surface, radius 10/12, elevation 10, padding 0)` + `cardHeader` +
 * `Column` + `Row` 按钮 + `mvvm.modal.open({ ...MODAL_NO_AUTOFOCUS, transition: modalTransition(),
 * scrim, dismissible, name, onClose })` + `modal.widget.setScrollFactor(0)`。
 * 这里把外壳收成一份，文案 / 宽度 / 间距 / 按钮 / 图尺寸仍由调用点传入，视觉逐像素保持不变。
 */

export interface ExploreModalShellOptions {
  readonly name: string;
  readonly scrim: number;
  readonly dismissible: boolean;
  readonly onClose?: () => void;
}

/** 唯一模态外壳：套 MODAL_NO_AUTOFOCUS + modalTransition()，建好后固定屏幕层（setScrollFactor(0)）。 */
function openExploreShell(
  mvvm: MVVMPlugin,
  options: ExploreModalShellOptions,
  build: (close: () => void) => void,
): ModalHandle {
  let modal: ModalHandle | null = null;
  const close = (): void => {
    modal?.close();
  };
  modal = mvvm.modal.open(
    () => {
      build(close);
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      transition: modalTransition(),
      scrim: options.scrim,
      dismissible: options.dismissible,
      name: options.name,
      onClose: () => options.onClose?.(),
    },
  );
  modal.widget.setScrollFactor(0);
  return modal;
}

export interface ConfirmModalOptions {
  /** 卡头标题（cardHeader）。 */
  readonly title: string;
  /** 正文（muted、sm、wrap）。 */
  readonly message: string;
  /** 取消 / 留在原地的按钮文案（secondary，点击只关窗）。 */
  readonly cancelLabel: string;
  /** 确认按钮文案（primary，点击先关窗再执行 onConfirm）。 */
  readonly confirmLabel: string;
  readonly cancelWidth?: number;
  readonly confirmWidth?: number;
  readonly panelWidth?: number;
  /** 正文 Column 的 gap（默认 14）。 */
  readonly bodyGap?: number;
  /** 遮罩透明度（默认 0.82）。 */
  readonly scrim?: number;
  readonly name: string;
  readonly onConfirm: () => void;
  readonly onClose?: () => void;
}

/**
 * 通用确认模态：cardHeader + 一句 muted 正文 + 右下两键（取消 secondary / 确认 primary）。
 * 外壳 `Panel(580, radius 10, elevation 10, padding 0)`。
 */
export function openConfirmModal(mvvm: MVVMPlugin, options: ConfirmModalOptions): ModalHandle {
  return openExploreShell(
    mvvm,
    {
      name: options.name,
      scrim: options.scrim ?? 0.82,
      dismissible: true,
      onClose: options.onClose,
    },
    (close) => {
      Panel(
        { width: options.panelWidth ?? 580, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 },
        () => {
          cardHeader(options.title);
          Column(
            { width: 'fill', padding: 22, gap: options.bodyGap ?? 14, alignItems: 'stretch' },
            () => {
              Text(options.message, {
                size: 'sm',
                wrap: true,
                tone: 'muted',
              });
              Row({ width: 'fill', gap: 16, justifyContent: 'end' }, () => {
                Button(options.cancelLabel, {
                  variant: 'secondary',
                  size: 'md',
                  width: options.cancelWidth ?? 180,
                  onClick: () => {
                    close();
                  },
                });
                Button(options.confirmLabel, {
                  variant: 'primary',
                  size: 'md',
                  width: options.confirmWidth ?? 180,
                  onClick: () => {
                    close();
                    options.onConfirm();
                  },
                });
              });
            },
          );
        },
      );
    },
  );
}

export interface CardModalText {
  readonly text: string;
  readonly size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number;
  readonly tone?: LabelTone;
  readonly align?: 'left' | 'center' | 'right';
  readonly wrap?: boolean;
}

export interface CardModalButton {
  readonly label: string;
  readonly variant?: 'primary' | 'secondary';
  readonly width?: number;
  readonly onClick: () => void;
}

export interface CardModalOptions {
  /** 卡头标题（cardHeader）。 */
  readonly title: string;
  readonly panelWidth: number;
  readonly radius?: number;
  readonly scrim?: number;
  readonly name: string;
  /** 正文 Column 的内边距（数字 = 四边同值）。 */
  readonly bodyPadding: number;
  readonly bodyGap: number;
  readonly align?: 'start' | 'center' | 'stretch';
  /** 正文文字段（按顺序铺进正文 Column）。 */
  readonly texts: readonly CardModalText[];
  /** 底部按钮行（字号 md；点击先关窗再执行 onClick）。 */
  readonly buttons: readonly CardModalButton[];
  readonly buttonRowJustify?: 'start' | 'center' | 'end';
  readonly buttonGap?: number;
  readonly onClose?: () => void;
}

/** 通用卡片模态：cardHeader + 若干文字段 + 底部按钮行。 */
export function openCardModal(mvvm: MVVMPlugin, options: CardModalOptions): ModalHandle {
  return openExploreShell(
    mvvm,
    {
      name: options.name,
      scrim: options.scrim ?? 0.82,
      dismissible: true,
      onClose: options.onClose,
    },
    (close) => {
      Panel(
        {
          width: options.panelWidth,
          padding: 0,
          gap: 0,
          variant: 'surface',
          radius: options.radius ?? 10,
          elevation: 10,
        },
        () => {
          cardHeader(options.title);
          Column(
            {
              width: 'fill',
              padding: options.bodyPadding,
              gap: options.bodyGap,
              alignItems: options.align ?? 'stretch',
            },
            () => {
              for (const text of options.texts) {
                Text(text.text, {
                  size: text.size ?? 'md',
                  ...(text.tone ? { tone: text.tone } : {}),
                  ...(text.align ? { align: text.align } : {}),
                  ...(text.wrap !== undefined ? { wrap: text.wrap } : {}),
                });
              }
              Row(
                {
                  width: 'fill',
                  gap: options.buttonGap ?? 16,
                  justifyContent: options.buttonRowJustify ?? 'end',
                },
                () => {
                  for (const button of options.buttons) {
                    Button(button.label, {
                      variant: button.variant ?? 'secondary',
                      size: 'md',
                      width: button.width ?? 180,
                      onClick: () => {
                        close();
                        button.onClick();
                      },
                    });
                  }
                },
              );
            },
          );
        },
      );
    },
  );
}

export interface ImageReviewModalSize {
  readonly width: number;
  readonly height: number;
  readonly panelWidth: number;
}

/**
 * 纯几何：给定设计画布与图样原图比例，算出弹窗内图样尺寸（保证整体在屏内、不裁切、不变形）。
 * 原 `kunningEdictModalImageSize` 的唯一实现。
 */
export function imageReviewModalSize(
  srcW: number,
  srcH: number,
): ImageReviewModalSize {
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

export interface ImageReviewModalOptions {
  readonly textureKey: string;
  readonly srcWidth: number;
  readonly srcHeight: number;
  readonly title: string;
  readonly caption: string;
  readonly closeLabel: string;
  readonly closeWidth?: number;
  readonly scrim?: number;
  readonly name: string;
  readonly onClose?: () => void;
}

/**
 * 通用看图/手谕回看模态：cardHeader + 说明 + 比例适配的 Image + 居中单键。
 * 外壳 `Panel(panelWidth, radius 12, elevation 10, padding 0)`，正文 Column padding 20 / gap 14 / 居中。
 */
export function openImageReviewModal(mvvm: MVVMPlugin, options: ImageReviewModalOptions): ModalHandle {
  const { width: imgW, height: imgH, panelWidth } = imageReviewModalSize(options.srcWidth, options.srcHeight);
  return openExploreShell(
    mvvm,
    {
      name: options.name,
      scrim: options.scrim ?? 0.82,
      dismissible: true,
      onClose: options.onClose,
    },
    (close) => {
      Panel(
        { width: panelWidth, padding: 0, gap: 0, variant: 'surface', radius: 12, elevation: 10 },
        () => {
          cardHeader(options.title);
          Column({ width: 'fill', padding: 20, gap: 14, alignItems: 'center' }, () => {
            Text(options.caption, {
              size: 'sm',
              tone: 'muted',
              align: 'center',
              wrap: true,
            });
            Image({ texture: options.textureKey, width: imgW, height: imgH });
            Row(
              {
                width: 'fill',
                justifyContent: 'center',
                padding: { top: 4, bottom: 2, left: 0, right: 0 },
              },
              () => {
                Button(options.closeLabel, {
                  variant: 'primary',
                  size: 'md',
                  width: options.closeWidth ?? 220,
                  onClick: () => {
                    close();
                  },
                });
              },
            );
          });
        },
      );
    },
  );
}
