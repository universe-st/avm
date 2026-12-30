import { recapRows, type KitchenRecap } from '../story/kitchen-recap';
import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { Branch, Button, Column, Image, Panel, Rect, Row, Spacer, Text } from '@phaser-mvvm/widgets/compose';
import { ref } from '@phaser-mvvm/core';
import { settings } from '../app/settings';
import { isTouchUi } from '../app/input-mode';
import { failureLesson, type kitchenFailure } from '../story/ch01-kitchen-failure';
import { KITCHEN_END_CARD } from '../story/ch01-kitchen';
import { KITCHEN_FAILURE_KEYS, UI_CARD_KEYS } from '../assets/keys';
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
 * - 插画用章节包与常驻包里的真实文件，**不**用运行时 canvas 纹理
 *   （真机上模态里只剩空框）。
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
  callbacks: {
    failure: ReturnType<typeof kitchenFailure>;
    hasTexture: (key: string) => boolean;
    attackKey: string;
    onRetry: () => void;
    onTitle: () => void;
  },
): ModalHandle {
  const { failure, hasTexture } = callbacks;
  // 教学会合并多个发现者，不能从 lesson 或中文文案反推画面。
  const { cause } = failure;
  const id = typeof cause === 'string' ? cause : cause.spotter;
  const specific = id === 'preview' ? null : KITCHEN_FAILURE_KEYS[id];
  const art = specific && hasTexture(specific) ? specific : UI_CARD_KEYS.kitchenFail;
  const lesson = failure.lesson && failureLesson(failure.lesson, isTouchUi(), callbacks.attackKey);
  const reading = ref(false);
  const size = settings.largeText ? 32 : 28;
  // 保持三个命中区不动，教学只替换插画。盖住推进对白的尾触和转场中重复点击。
  const opened = performance.now();
  let leaving = false;
  let modal: ModalHandle | null = null;
  function act(action: () => void, exit = true): void {
    if (leaving || !modal?.open || performance.now() - opened < 220) return;
    if (exit) {
      leaving = true;
      modal.close();
    }
    action();
  }
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 640, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        dangerCardHeader('行踪暴露');
        Column({ width: 'fill', padding: 22, gap: 18, alignItems: 'stretch' }, () => {
          Column({ width: 'fill', height: CARD_ART_WIDTH / 2, justifyContent: 'center' }, () => {
            Branch(() => reading.value ? 'lesson' : 'art', {
              art: () => {
                if (hasTexture(art)) cardArt(art);
                else Spacer({ height: CARD_ART_WIDTH / 2 }); // Branch 即使双缺图也要有一个根节点。
              },
              lesson: () => {
                Column({ width: 'fill', gap: 14 }, () => {
                  lesson?.forEach((line, i) => Text(`${i + 1}  ${line}`, { size, wrap: true, width: 'fill' }));
                });
              },
            });
          });
          Text(failure.reason, { size, wrap: true, width: 'fill', align: 'center' });
          if (failure.hint) Text(failure.hint, { size, wrap: true, width: 'fill', align: 'center', tone: 'muted' });
          goldRule('fill');
          Text(failure.restart, { size, align: 'center', tone: 'primary' });
          Row({ width: 'fill', gap: 16, justifyContent: 'center' }, () => {
            const button = { width: lesson ? 188 : 260, height: 94, size: 'md' as const };
            Button('重试', { ...button, name: 'fail-retry', variant: 'primary', onClick: () => act(callbacks.onRetry) });
            if (lesson) Button(() => reading.value ? '收起教学' : '操作教学', {
              ...button, name: 'fail-help', variant: 'secondary',
              onClick: () => act(() => { reading.value = !reading.value; }, false),
            });
            Button('返回标题', { ...button, name: 'fail-title', variant: 'secondary', onClick: () => act(callbacks.onTitle) });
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
  callbacks: { recap: KitchenRecap | null; preview: boolean; onRestart: () => void; onTitle: () => void },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      // 零内边距：卡头的压边与金线要贴卡片边；正文块自己带内边距。
      Panel({ width: 640, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader(KITCHEN_END_CARD.title, { subtitle: KITCHEN_END_CARD.kicker, align: 'center' });

        Column({ width: 'fill', padding: 22, gap: 12, alignItems: 'stretch' }, () => {
          cardArt(UI_CARD_KEYS.kitchenEnd);
          const size = settings.largeText ? 32 : 28;
          Text(KITCHEN_END_CARD.hint, { size, align: 'center' });
          goldRule('fill');
          const recap = callbacks.recap;
          if (recap) {
            const note = callbacks.preview ? '预览 · 仅记录本次体验' : recap.partial ? '旧档 · 仅统计恢复后的经历' : '本节回顾';
            Text(note, { size, tone: 'primary', align: 'center' });
            Column({ width: 'fill', padding: [0, 38], gap: 8 }, () => {
              for (const [label, value] of recapRows(recap)) {
                Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
                  Text(label, { size, tone: 'muted' });
                  Text(value, { size, align: 'right' });
                });
              }
            });
          } else {
            Text('旧档未记录本节经历', { size, tone: 'muted', align: 'center' });
          }
          goldRule('fill');
          Text(KITCHEN_END_CARD.subtitle, { size, tone: 'primary', align: 'center' });
          Row({ width: 'fill', gap: 16, justifyContent: 'center' }, () => {
            const button = { width: 260, height: 94, size: 'md' as const };
            Button('重开本节', {
              ...button, variant: 'secondary',
              onClick: () => { modal?.close(); callbacks.onRestart(); },
            });
            Button('返回标题', {
              ...button, variant: 'primary',
              onClick: () => { modal?.close(); callbacks.onTitle(); },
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
  callbacks: { onTitle: () => void; onClose?: () => void; note?: string },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 580, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader('返回标题？');

        Column({ width: 'fill', padding: 22, gap: 14, alignItems: 'stretch' }, () => {
          Text(callbacks.note ?? '返回不会自动存档。「继续游戏」从剧情检查点开始，「读取存档」回到手动保存的位置。', {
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
      // 这张卡常叠在暂停菜单之上：0.82 让下面的菜单退成轮廓，金色主按钮只剩「返回标题」一个。
      scrim: 0.82,
      dismissible: true,
      name: 'kitchen-exit',
      onClose: () => callbacks.onClose?.(),
    },
  );
  modal.widget.setScrollFactor(0);
  return modal;
}
