import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { TOUCH } from '../theme/touch-layout';
import { Button, Column, Panel, Row, Text } from '@phaser-mvvm/widgets/compose';
import { CH01_END_CARD } from '../story/ch01-dorm';
import { YANGXIN_DORM_CARD } from '../story/ch01-dorm-yangxin';
import { cardHeader, goldRule } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';

/**
 * 第一章寝室的 Compose 模态（UI 层）。
 *
 * 只负责面板/按钮；重开、返回标题等动作由场景回调。
 * 结束卡从「普通弹窗」改成章节卡：金线、章节号、下一节预告，和标题/章节卡同一套语言。
 *
 * 2026-12-12 美化（WP5）：两张卡都套 card-kit 的卡头（6px 压边 + 像素 36 标题 + 2px 金线），
 * 入场 / 退场交给 `mvvm.modal.open()`（`modalTransition()` 把游戏内「动效：减弱」也接进来）。
 * 文案、按钮与回调一个字没动。
 */
export function openCh01EndCard(
  mvvm: MVVMPlugin,
  callbacks: { onRestart: () => void; onTitle: () => void; onNext?: () => void },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      // 零内边距：卡头的压边与金线要贴卡片边；正文块自己带内边距。
      Panel({ width: 640, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader(CH01_END_CARD.title, { subtitle: CH01_END_CARD.kicker, align: 'center' });

        Column({ width: 'fill', padding: 22, gap: 12, alignItems: 'stretch' }, () => {
          Text(CH01_END_CARD.subtitle, { size: 'md', align: 'center' });
          Text(CH01_END_CARD.hint, { size: 'sm', tone: 'muted', align: 'center' });

          goldRule('fill');

          Column({ width: 'fill', gap: TOUCH?.gap ?? 10, alignItems: 'center' }, () => {
            // 第二节接好了：主按钮变成「进入第二节」，重看/返回降级为次要操作。
            if (callbacks.onNext) {
              Button('进入第二节 · 御膳房', {
                variant: 'primary',
                size: 'lg',
                width: 300,
                onClick: () => {
                  modal?.close();
                  callbacks.onNext?.();
                },
              });
            }
            Row({ width: 'fill', gap: 12, justifyContent: 'center' }, () => {
              Button('重看本节', {
                variant: 'secondary',
                size: 'md',
                width: callbacks.onNext ? 144 : 200,
                onClick: () => {
                  modal?.close();
                  callbacks.onRestart();
                },
              });
              Button('返回标题', {
                variant: callbacks.onNext ? 'ghost' : 'primary',
                size: 'md',
                width: callbacks.onNext ? 144 : 200,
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
      name: 'ch01-end',
    },
  );
  return modal;
}

/** 章节检查点未写成就提示重试，不展示正常结束卡。 */
export function openDormEpilogueCard(
  mvvm: MVVMPlugin,
  callbacks: { onStay: () => void; onTitle: () => void; onRetry?: () => void },
): ModalHandle {
  const card = YANGXIN_DORM_CARD;
  let picked: (() => void) | null = null;
  const choose = (callback: () => void) => {
    if (picked) return;
    picked = callback;
    modal.close();
  };
  const modal = mvvm.modal.open(() => {
    Panel({ width: 620, padding: 0, gap: 0, variant: 'surface', radius: 10 }, () => {
      cardHeader(card.title, { subtitle: card.kicker, align: 'center' });
      Column({ width: 'fill', padding: 22, gap: 16, alignItems: 'stretch' }, () => {
        const retry = callbacks.onRetry;
        if (retry) {
          Text(card.saveFailed, { size: 'md', align: 'center' });
          Button('重试保存', { variant: 'primary', onClick: () => choose(retry) });
        } else {
          Text(card.subtitle, { size: 'md', align: 'center' });
          Text(card.hint, { size: 'sm', align: 'center', tone: 'muted' });
          goldRule('fill');
        }
        Row({ width: 'fill', gap: 16, justifyContent: 'center' }, () => {
          Button(card.stay, { width: 220, variant: 'primary', onClick: () => choose(callbacks.onStay) });
          Button('返回标题', { width: 220, variant: 'secondary', onClick: () => choose(callbacks.onTitle) });
        });
      });
    });
  }, {
    ...MODAL_NO_AUTOFOCUS, transition: modalTransition(), dismissible: false, name: 'dorm-epilogue',
    onClose: reason => { if (reason !== 'scene') picked?.(); },
  });
  return modal;
}

export function openCh01ExitConfirm(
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
            Button('继续本节', {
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
      // 以前这张确认窗没有套 MODAL_NO_AUTOFOCUS：打开时第一个按钮会被自动聚焦，
      // 玩家按 Enter / Space 推进对话的那一下会被键盘源交给它（失败卡 / 结束卡是同一个雷）。
      ...MODAL_NO_AUTOFOCUS,
      transition: modalTransition(),
      // 这张卡常叠在暂停菜单之上：0.82 让下面的菜单退成轮廓，金色主按钮只剩「返回标题」一个。
      scrim: 0.82,
      dismissible: true,
      name: 'ch01-exit',
      onClose: () => {
        callbacks.onClose?.();
      },
    },
  );
  return modal;
}
