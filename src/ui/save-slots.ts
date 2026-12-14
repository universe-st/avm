import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { Button, Column, Image, Panel, Rect, Row, Text } from '@phaser-mvvm/widgets/compose';
import { readAllSlots, slotLabel, type SaveSlotSummary } from '../app/save/save-store';
import type { SaveSlotId } from '../app/save/schema';
import { AVM_THEME } from '../theme/theme';
import { SAVE_THUMB_KEYS } from '../assets/keys';
import { latestReadableSlot, slotDetails } from './save-slot-model';
import { CARD_TOKENS, cssColor } from '../theme/avm-tokens';
import { cardHeader, goldRule } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';

/**
 * 存档位列表（UI 层）：标题页读档与场景内菜单共用这一份渲染。
 *
 * 只负责「把槽位画成三行 + 报告玩家点了哪一槽」；写盘/读档/二次确认由调用方决定，
 * 这样标题页（直接读）和场景内菜单（先确认再读）能复用同一张列表。
 */

export type SaveSlotMode = 'save' | 'load';

export interface SaveSlotListOptions {
  readonly scene: Phaser.Scene;
  readonly mode: SaveSlotMode;
  readonly slots: readonly SaveSlotSummary[];
  readonly onPick: (slot: SaveSlotId) => void;
  /**
   * 保存模式下「现在不能存档」的原因；非空时三行全部禁用并显示提示。
   * 读取模式传 null（空槽/坏槽自己会禁用）。
   */
  readonly blockedMessage?: string | null;
}

/** 列表与确认页共用。图片和标记都不参与键盘焦点。 */
export function renderSlotHead(scene: Phaser.Scene, summary: SaveSlotSummary, latest = false): void {
  const details = slotDetails(summary);
  if (!details) {
    Text(slotLabel(summary), { size: 'sm' });
    if (summary.status !== 'empty') {
      Text(summary.status === 'unsupported-version'
        ? '存档版本不兼容，可用新存档覆盖'
        : '存档损坏，可用新存档覆盖', { size: 'xs', tone: 'muted' });
    }
    return;
  }
  Row({ width: 'fill', gap: 10, alignItems: 'center' }, () => {
    const texture = SAVE_THUMB_KEYS[details.module];
    if (scene.textures.exists(texture)) {
      Image({ texture, width: 96, height: 96, fit: 'contain' });
    }
    Column({ grow: 1, shrink: 1, gap: 3, alignItems: 'stretch' }, () => {
      Text(`第 ${summary.slot} 槽 · ${details.time}`, { size: 'xs', tone: 'muted' });
      Text(details.location, { size: 'sm' });
      Row({ gap: 16, alignItems: 'center' }, () => {
        Text(details.character, { size: 'xs' });
        if (latest) Text('最近保存', { size: 'xs', style: { color: cssColor(CARD_TOKENS.gold) } });
      });
      Text(details.duration, { size: 'xs' });
      Text(details.task, { size: 'xs', tone: 'muted' });
    });
  });
}

/**
 * 三行槽位列表（Column 根，可直接放进 Branch 分支）。
 *
 * `mode === 'save'` 时空槽显示「存入」、已有存档显示「覆盖」；
 * `mode === 'load'` 时只有可读槽位能按。
 */
export function renderSaveSlotList(options: SaveSlotListOptions): void {
  const { mode, slots, onPick } = options;
  const latest = latestReadableSlot(slots);
  const blocked = options.blockedMessage ?? null;
  Column({ width: 'fill', gap: 10, alignItems: 'stretch' }, () => {
    if (mode === 'load') {
      Text('读取存档回到保存位置，继续游戏从剧情检查点开始。', { size: 'xs', tone: 'muted' });
    }
    if (blocked !== null) {
      Text(blocked, { size: 'sm', tone: 'muted' });
    }
    for (const summary of slots) {
      const readable = summary.status === 'ok';
      const disabled = mode === 'load' ? !readable : blocked !== null;
      // 按钮名带槽位号：三个「存入」在无障碍镜像/读屏里分不出来，也没法被脚本按名字点。
      const label =
        mode === 'load'
          ? `读取第 ${summary.slot} 槽`
          : summary.status !== 'empty'
            ? `覆盖第 ${summary.slot} 槽`
            : `存入第 ${summary.slot} 槽`;
      Panel(
        {
          width: 'fill',
          padding: [14, 14, 14, 0],
          gap: 4,
          // 底衬：每一槽坐在一块比卡面高一档的 `surfaceAlt` 上（卡中卡），空槽 / 坏槽也看得出是一行。
          variant: 'surfaceAlt',
          radius: 8,
        },
        () => {
          // 槽位状态条：有存档 = 鎏金，空 / 坏 = 暗边色（只取主题令牌）。
          // 绝对定位 + `height: 'fill'`：跟这一行等高，又不参与行高（流内 `fill` 会把行撑到祖先的高度）。
          Rect({
            position: 'absolute',
            left: 0,
            top: 0,
            width: 4,
            height: 'fill',
            color: readable ? CARD_TOKENS.gold : AVM_THEME.colors.border,
            alpha: readable ? 0.9 : 0.8,
          });
          Row({ width: 'fill', gap: 12, alignItems: 'center', margin: { left: 12 } }, () => {
            // `shrink` 必须给：目标摘要可能比剩余宽度长，不给就会把行撑出面板（按钮压到边框上）。
            Column({ grow: 1, shrink: 1, gap: 3, alignItems: 'stretch' }, () => {
              renderSlotHead(options.scene, summary, latest === summary.slot);
            });
            Button(label, {
              variant: readable && mode === 'load' ? 'primary' : 'secondary',
              size: 'sm',
              // 按钮名带槽位号（5 个汉字）后 112 宽会把字截掉，实测 390 宽下要 160。
              width: 160,
              disabled,
              onClick: () => onPick(summary.slot),
            });
          });
        },
      );
    }
  });
}

export interface LoadSlotsModalOptions {
  readonly title?: string;
  readonly onPick: (save: NonNullable<SaveSlotSummary['save']>) => void;
  readonly onClose?: () => void;
}

/**
 * 独立的读档弹窗（标题页用）。
 *
 * 场景内读档走 `game-menu.ts` 的分支页面（要先二次确认），这里只负责「标题 → 选一槽 → 进场景」，
 * 与 `继续游戏` 是同一层入口。
 */
export function openLoadSlotsModal(
  mvvm: MVVMPlugin,
  options: LoadSlotsModalOptions,
): ModalHandle {
  const slots = readAllSlots();
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      // 零内边距：卡头的压边与金线要贴卡片边；正文块自己带内边距。
      // 与菜单同宽，留给御膳房完整目标 312px，三槽操作列在两处对齐。
      Panel({ width: 660, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader(options.title ?? '读取存档');

        Column({ width: 'fill', padding: 22, gap: 14 }, () => {
          renderSaveSlotList({
            scene: mvvm.root.scene,
            mode: 'load',
            slots,
            onPick: (slotId) => {
              const picked = slots.find((slot) => slot.slot === slotId);
              if (!picked || picked.status !== 'ok' || !picked.save) return;
              modal?.close();
              options.onPick(picked.save);
            },
          });

          goldRule('fill');

          Row({ width: 'fill', justifyContent: 'end' }, () => {
            Button('关闭', {
              variant: 'secondary',
              size: 'md',
              width: 160,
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
      name: 'load-slots',
      onClose: () => options.onClose?.(),
    },
  );
  // 标题页相机不滚动，但保持与场景内菜单一致：模态永远钉在屏幕上。
  modal.widget.setScrollFactor(0);
  return modal;
}
