import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { Button, Column, Image, Panel, Rect, Row, Text } from '@phaser-mvvm/widgets/compose';
import { KITCHEN_END_CARD } from '../story/ch01-kitchen';
import { UI_CARD_KEYS } from '../assets/keys';
import { CARD_TOKENS, cardAccent, displayFontStyle } from '../theme/avm-tokens';
import { cardHeader, goldRule } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';

/**
 * 第一章第二节（御膳房）的 Compose 模态：失败卡 / 结束卡 / 返回标题确认。
 *
 * 2026-12-12 美化（WP5）：
 * - 两张卡都套 card-kit 的卡头（6px 压边 + 像素 36 标题 + 2px 金线），入场 / 退场交给
 *   `mvvm.modal.open()`（`modalTransition()` 把游戏内「动效：减弱」也接进来），不手写 tween；
 * - 失败卡的标题与压边取主题危险色（`tone: 'danger'`）；结束卡保持鎏金；
 * - 插画用 `core` bundle 里的真实文件（`UI_CARD_KEYS`），**不**用运行时 canvas 纹理
 *   （真机上模态里只剩空框）；文案与回调一个字没动。
 */

/** 卡片插画的显示宽（设计 px）：720×360 的原图按 2:1 缩到 520×260，主体在中央 60%。 */
const CARD_ART_WIDTH = 520;

/**
 * 失败卡的卡头：几何与 card-kit 的 `cardHeader` 完全一致（同一组 `CARD_TOKENS`），
 * 只是压边与标题取**危险色**而不是鎏金——`cardHeader` 的标题固定是主题主色，
 * 失败卡要一眼看出「红」。分隔线仍是卡头那道 2px 金线。
 */
function dangerCardHeader(title: string, subtitle?: string): void {
  Rect({ width: 'fill', height: CARD_TOKENS.pressHeight, color: cardAccent('danger') });
  Column(
    { width: 'fill', padding: [18, 28, 14, 28], gap: 6, alignItems: 'center' },
    () => {
      Text(title, { size: 36, tone: 'danger', align: 'center', style: displayFontStyle(36, title) });
      if (subtitle !== undefined) {
        Text(subtitle, { size: 'xs', tone: 'muted', align: 'center' });
      }
    },
  );
  Rect({ width: 'fill', height: CARD_TOKENS.ruleThickness, color: CARD_TOKENS.gold });
}

/** 卡片插画（2:1，透明底）：居中、contain，不拉伸。 */
function cardArt(texture: string): void {
  Row({ width: 'fill', justifyContent: 'center' }, () => {
    Image({ texture, width: CARD_ART_WIDTH, height: CARD_ART_WIDTH / 2, fit: 'contain' });
  });
}

export function openKitchenFailCard(
  mvvm: MVVMPlugin,
  callbacks: { reason: string; onRetry: () => void; onTitle: () => void },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      // 零内边距：卡头的压边与金线要贴卡片边；正文块自己带内边距。
      Panel({ width: 620, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        dangerCardHeader('行踪暴露');

        Column({ width: 'fill', padding: 22, gap: 12, alignItems: 'stretch' }, () => {
          cardArt(UI_CARD_KEYS.kitchenFail);
          Text(callbacks.reason, { size: 'md', align: 'center', tone: 'muted' });
          Text('从本段检查点重新开始。', { size: 'sm', align: 'center', tone: 'muted' });

          goldRule('fill');

          Column({ width: 'fill', gap: 10, alignItems: 'center' }, () => {
            Row({ width: 'fill', gap: 12, justifyContent: 'center' }, () => {
              Button('重试', {
                variant: 'primary',
                size: 'md',
                width: 190,
                onClick: () => {
                  modal?.close();
                  callbacks.onRetry();
                },
              });
              Button('返回标题', {
                variant: 'secondary',
                size: 'md',
                width: 190,
                onClick: () => {
                  modal?.close();
                  callbacks.onTitle();
                },
              });
            });
          });
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      transition: modalTransition(),
      dismissible: false,
      name: 'kitchen-fail',
    },
  );
  modal.widget.setScrollFactor(0);
  return modal;
}

export function openKitchenEndCard(
  mvvm: MVVMPlugin,
  callbacks: { onRestart: () => void; onTitle: () => void },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      // 零内边距：卡头的压边与金线要贴卡片边；正文块自己带内边距。
      Panel({ width: 640, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader(KITCHEN_END_CARD.title, { subtitle: KITCHEN_END_CARD.kicker, align: 'center' });

        Column({ width: 'fill', padding: 22, gap: 12, alignItems: 'stretch' }, () => {
          cardArt(UI_CARD_KEYS.kitchenEnd);
          Text(KITCHEN_END_CARD.subtitle, { size: 'md', align: 'center' });
          Text(KITCHEN_END_CARD.hint, { size: 'sm', tone: 'muted', align: 'center' });

          goldRule('fill');

          Column({ width: 'fill', gap: 10, alignItems: 'center' }, () => {
            Row({ width: 'fill', gap: 12, justifyContent: 'center' }, () => {
              Button('重开本节', {
                variant: 'secondary',
                size: 'md',
                width: 190,
                onClick: () => {
                  modal?.close();
                  callbacks.onRestart();
                },
              });
              Button('返回标题', {
                variant: 'primary',
                size: 'md',
                width: 190,
                onClick: () => {
                  modal?.close();
                  callbacks.onTitle();
                },
              });
            });
          });
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      transition: modalTransition(),
      dismissible: false,
      name: 'kitchen-end',
    },
  );
  modal.widget.setScrollFactor(0);
  return modal;
}

export function openKitchenExitConfirm(
  mvvm: MVVMPlugin,
  callbacks: { onTitle: () => void; onClose?: () => void },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 580, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader('返回标题？');

        Column({ width: 'fill', padding: 22, gap: 14, alignItems: 'stretch' }, () => {
          Text('返回不会自动存档。「继续游戏」从剧情检查点开始，「读取存档」回到手动保存的位置。', {
            size: 'sm', wrap: true,
            tone: 'muted',
          });
          Row({ width: 'fill', gap: 16, justifyContent: 'end' }, () => {
            Button('继续潜入', {
              variant: 'secondary',
              size: 'md',
              width: 180,
              onClick: () => {
                modal?.close();
              },
            });
            Button('返回标题', {
              variant: 'primary',
              size: 'md',
              width: 180,
              onClick: () => {
                modal?.close();
                callbacks.onTitle();
              },
            });
          });
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      transition: modalTransition(),
      dismissible: true,
      name: 'kitchen-exit',
      onClose: () => callbacks.onClose?.(),
    },
  );
  modal.widget.setScrollFactor(0);
  return modal;
}
