import { currentUiScene } from '@phaser-mvvm/phaser';
import { getViewportPlan } from '../app/viewport';
import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { ref } from '@phaser-mvvm/core';
import { TOUCH } from '../theme/touch-layout';
import { Branch, Button, Column, Image, Panel, Row, Text } from '@phaser-mvvm/widgets/compose';
import type { HistoryEntry } from '../story/dialogue-history';
import { NARRATION_COLOR, TONE_TEXT_COLOR } from './hud-kit';
import { cardHeader, goldRule } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';

/** 先按正文估行，再按高度分页，避免长句把翻页键挤出安全区。 */
const PAGE_SIZE = 8;

function chunk(entries: readonly HistoryEntry[]): HistoryEntry[][] {
  const pages: HistoryEntry[][] = [];
  const budget = getViewportPlan().designHeight - 430;
  let used = 0;
  for (const entry of entries) {
    const lines = entry.text.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(Array.from(line).length / 15)), 0);
    const height = Math.max(88, 52 + 40 * lines);
    if (!pages.length || used + height > budget || pages[pages.length - 1]?.length === PAGE_SIZE) {
      pages.push([]);
      used = 0;
    }
    pages[pages.length - 1]?.push(entry);
    used += height;
  }
  return pages;
}

/** 在当前 bundle 的立绘上登记头肩帧，不创建额外纹理。 */
function avatar(key: string | undefined): void {
  const textures = currentUiScene().textures;
  if (!key || !textures.exists(key)) return;
  const texture = textures.get(key);
  const frame = 'history-head';
  if (!texture.has(frame)) {
    const { width, height } = texture.get();
    const side = Math.min(Math.round(width * 0.7), height);
    texture.add(frame, 0, Math.floor((width - side) / 2), 0, side, side);
  }
  Image({ texture: key, frame, width: 76, height: 76 }).name = frame;
}

/**
 * 对话回看弹窗：分页展示最近 80 句。
 *
 * 不用 ScrollView 的原因：过场/地图对话都可能触发，弹窗生命周期短；
 * 分页只依赖 Branch，输入与焦点行为与现有模态一致，风险更低。
 *
 * **card-kit 的参考实现**：卡头（6px 压边 + 鎏金标题 + 页码副标题 + 2px 金线）→ 底衬里的列表 →
 * 金线 → 按钮行。五个画面包的模态照这个结构抄；内容与行为（分页 / 关闭 / 翻页按钮）一个字没改。
 * 入场 / 退场交给 `mvvm.modal.open()` 的转场（`modalTransition()` 把游戏内「动效：减弱」也接进来），
 * 这里不手写 tween。
 */
export function openDialogueHistory(
  mvvm: MVVMPlugin,
  entries: readonly HistoryEntry[],
  callbacks: { onClose?: () => void } = {},
): ModalHandle {
  const pages = chunk(entries);
  const lastPage = Math.max(0, pages.length - 1);
  const pageRef = ref(lastPage);

  const branches: Record<string, () => void> = {};
  pages.forEach((pageEntries, index) => {
    branches[String(index)] = () => {
      Column({ width: 'fill', gap: 12, alignItems: 'stretch' }, () => {
        for (const entry of pageEntries) {
          Row({ width: 'fill', gap: 14, alignItems: 'start' }, () => {
            if (!entry.narration) avatar(entry.avatar);
            Column({ width: 'fill', gap: 3, alignItems: 'start' }, () => {
              Text(entry.narration ? '旁白' : entry.speaker || '系统', {
                size: 'xs',
                tone: 'muted',
                style: { color: entry.narration ? NARRATION_COLOR : TONE_TEXT_COLOR.zheng },
              });
              Text(entry.text, {
                size: 'sm', width: 'fill',
                wrap: true,
                style: { color: entry.narration ? NARRATION_COLOR : TONE_TEXT_COLOR.default },
              });
            });
          });
        }
      });
    };
  });

  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      // 零内边距：卡头的压边与金线要贴卡片边；正文块自己带内边距。
      Panel({ width: 640, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader('对话记录', {
          ...(pages.length === 0
            ? {}
            : { subtitle: () => `第 ${pageRef.value + 1} / ${pages.length} 页` }),
        });

        Column({ width: 'fill', padding: 22, gap: 12 }, () => {
          // 底衬：列表坐在一块比卡面高一档的 `surfaceAlt` 上，和结算卡的经验块同款。
          Panel(
            {
              width: 'fill',
              padding: 14,
              gap: 10,
              variant: 'surfaceAlt',
              radius: 8,
              blockPointer: false,
            },
            () => {
              if (pages.length === 0) {
                Text('还没有对话记录。', { size: 'md', tone: 'muted' });
              } else {
                Branch(() => String(pageRef.value), branches);
              }
            },
          );

          goldRule('fill');

          Row({ width: 'fill', gap: 10, justifyContent: 'space-between', alignItems: 'center' }, () => {
            Row({ gap: TOUCH?.gap ?? 10 }, () => {
              Button('上一页', {
                variant: 'ghost',
                size: 'md',
                disabled: () => pageRef.value <= 0,
                onClick: () => {
                  if (pageRef.value > 0) pageRef.value -= 1;
                },
              });
              Button('下一页', {
                variant: 'ghost',
                size: 'md',
                disabled: () => pageRef.value >= pages.length - 1,
                onClick: () => {
                  if (pageRef.value < pages.length - 1) pageRef.value += 1;
                },
              });
            });
            Button('关闭', {
              variant: 'primary',
              size: 'md',
              width: 140,
              onClick: () => modal?.close(),
            });
          });
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      transition: modalTransition(),
      dismissible: true,
      name: 'dialogue-history',
      onClose: callbacks.onClose,
    },
  );
  return modal;
}
