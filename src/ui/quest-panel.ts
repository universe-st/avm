import type { ModalCloseReason, ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { ref } from '@phaser-mvvm/core';
import { TOUCH } from '../theme/touch-layout';
import { Branch, Button, Column, Divider, Panel, Row, Spacer, Text } from '@phaser-mvvm/widgets/compose';
import { audioDirector } from '../audio/audio-director';
import { AVM_THEME } from '../theme/theme';
import { TRACK_SKY, trackSkyCss } from '../theme/track-colors';
import { canTrackQuest, type QuestId, type QuestView } from '../story/quests';
import { cardHeader } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';

/**
 * 任务列表 / 任务详情（Compose 模态，2026-12-11 邮件 uid=255 第 3 条 + 第 7 条）。
 *
 * 用户原话：「左上角任务点击后，弹出任务列表窗口，显示任务详情。任务详情界面有追踪按钮，
 * 追踪按钮点击后亮起，再点熄灭。……任务列表界面适当美化。」「新增场景界面都要注意美化和动态效果。」
 *
 * 四条实现约定：
 * - **只显示、不改状态**：点「追踪」把任务 id 交回场景（`onToggleTrack`），由
 *   `src/story/quests.ts` 的 `toggleTracked()` 决定新状态；面板只把返回值点亮。
 * - **入场动效走框架**：`mvvm.modal.open()` 自带 fade + scale（遮罩与卡片一起淡入、只有卡片缩放），
 *   时长取主题 `motion.enter`，`prefers-reduced-motion` 下自动压成 0ms（`transitionFor()` 里判定）。
 *   这里**不再手写 tween**——手写一份就会绕过 reduced-motion，也会和框架的关闭动画抢同一批属性。
 * - **颜色只取主题与追踪语义色**：金色分隔线/状态点取 `AVM_THEME`；「追踪中」的标记与按钮发光
 *   取 `src/theme/track-colors.ts` 的天蓝（与出屏边界箭头同一份）。
 * - **不引图片**：全部用 Compose 的形状/文字（框架的 ProceduralSkin 也零美术资源）。
 */
export interface QuestPanelOptions {
  /** 打开那一刻的任务列表（世界已暂停，期间不会变）。 */
  readonly location: string;
  readonly quests: readonly QuestView[];
  readonly trackedId: QuestId | null;
  /** 教学只读当前详情，直接完成并返回场景，不改动追踪。 */
  readonly guided?: boolean;
  /**
   * 点「追踪 / 停止追踪」。
   *
   * 返回值是**点完之后**应该追踪的任务 id（`null` = 停止追踪）；面板照它点亮/熄灭，
   * 不自己算「同一时刻只能追一个」那套规则。
   */
  readonly onToggleTrack: (id: QuestId) => QuestId | null;
  /** 面板关闭（任何路径：按钮 / 遮罩 / Esc / 场景销毁）：场景用它清掉句柄。 */
  readonly onClosed?: () => void;
}

/** 面板句柄：多两个只读字段，验收脚本可以断言「现在是不是详情页 / 选的是哪条」。 */
export interface QuestPanelHandle extends ModalHandle {
  readonly openDetail: (id: QuestId) => void;
  readonly view: 'list' | 'detail';
  readonly selectedId: QuestId | null;
  readonly trackedId: QuestId | null;
}

const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

/** 金色分隔线：主题主色（和结束卡、标题卡同一档金）。 */
const GOLD_LINE = AVM_THEME.colors.primary;
/** 「进行中」的状态点：主题金；「已完成」：弱化的灰。 */
const ACTIVE_DOT = css(AVM_THEME.colors.primary);
const DONE_DOT = css(AVM_THEME.colors.textMuted);

export function openQuestPanel(
  mvvm: MVVMPlugin,
  options: QuestPanelOptions,
): QuestPanelHandle {
  const view = ref<'list' | 'detail'>('list');
  const selected = ref<QuestId | null>(null);
  const tracked = ref<QuestId | null>(options.trackedId);

  const questOf = (id: QuestId | null): QuestView | null =>
    id === null ? null : options.quests.find((quest) => quest.id === id) ?? null;

  const openDetail = (id: QuestId): void => {
    audioDirector.playClick();
    // 先写 selected 再切 view：Branch 按帧重建，详情分支读的是最新那条。
    selected.value = id;
    view.value = 'detail';
  };

  const backToList = (): void => {
    audioDirector.playClick();
    view.value = 'list';
  };

  let modal: QuestPanelHandle = null as unknown as QuestPanelHandle;
  const modalHandle = mvvm.modal.open(
    () => {
      // 零内边距：卡头的压边与金线要贴卡片边；正文块自己带内边距。
      Panel({ width: 620, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        BranchHeader(view, selected, questOf, options.location);

        Column({ width: 'fill', padding: 22, gap: 14 }, () => {
          BranchBody(view, selected, tracked, questOf, options, openDetail, backToList, () => modal.close());
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      transition: modalTransition(),
      dismissible: true,
      // 遮罩压到 0.82：场景的原生提示字（跟小白说话 / 交互提示）正好会被面板底边切一半，
      // 淡遮罩下那半行字仍读得出来、像渲染坏了；压暗之后它和世界一起退到背景里。
      scrim: 0.82,
      name: 'quest-panel',
      onClose: (_reason: ModalCloseReason) => {
        // 任何关闭路径（按钮 / 遮罩 / Esc / 场景销毁）都会回到这里：场景据此清句柄。
        options.onClosed?.();
      },
    },
  );

  modal = {
    openDetail,
    id: modalHandle.id,
    widget: modalHandle.widget,
    content: modalHandle.content,
    get open(): boolean {
      return modalHandle.open;
    },
    dismissible: modalHandle.dismissible,
    close: (reason?: ModalCloseReason) => modalHandle.close(reason),
    get view() {
      return view.value;
    },
    get selectedId() {
      return selected.value;
    },
    get trackedId() {
      return tracked.value;
    },
  };
  // 御膳房相机跟随玩家滚动：不钉在屏幕上，弹窗会按世界坐标被滚出画面（story-choice 同款坑）。
  modal.widget.setScrollFactor(0);
  return modal;
}

/* ------------------------------------------------------------------ *
 * 视图（拆成两个函数只为让 `open()` 的主干读起来是「标题 / 线 / 内容」三段）
 * ------------------------------------------------------------------ */

function BranchHeader(
  view: { value: 'list' | 'detail' },
  selected: { value: QuestId | null },
  questOf: (id: QuestId | null) => QuestView | null,
  location: string,
): void {
  // 卡头（card-kit）：6px 压边 + 鎏金像素标题 + 副标题 + 2px 金线；原来的 2px 金线并进卡头。
  // 标题是 getter：像素字体在建卡那一刻按「任务」判定，任务表里的标题都不含缺字。
  cardHeader(
    () => {
      if (view.value === 'list') return '任务卷宗';
      return questOf(selected.value)?.title ?? '任务';
    },
    {
      ornament: 'scroll',
      subtitle: () => (view.value === 'list' ? '点正文查看详情　·　点星标切换追踪' : `第一章 · 权力之梦　 /　${location}`),
    },
  );
}

function BranchBody(
  view: { value: 'list' | 'detail' },
  selected: { value: QuestId | null },
  tracked: { value: QuestId | null },
  questOf: (id: QuestId | null) => QuestView | null,
  options: QuestPanelOptions,
  openDetail: (id: QuestId) => void,
  backToList: () => void,
  close: () => void,
): void {
  Branch(() => view.value, {
    list: () => {
      const active = options.quests.filter((quest) => quest.status === 'active').length;
      const done = options.quests.length - active;
      // 一个根 Column：Branch 会把多个根包一层零间距的盒子，间距要自己给。
      Column({ width: 'fill', gap: 12, alignItems: 'stretch' }, () => {
      Row({ width: 'fill', gap: 10, alignItems: 'center' }, () => {
        Text(`进行中 ${active}`, { size: 'xs', style: { color: ACTIVE_DOT } });
        Text(`已完成 ${done}`, { size: 'xs', tone: 'muted' });
        Spacer({ grow: 1 });
      });
      Column({ width: 'fill', gap: TOUCH?.gap ?? 10, alignItems: 'stretch' }, () => {
        for (const quest of options.quests) {
          const isTracked = (): boolean => tracked.value === quest.id;
          const canTrack = canTrackQuest(quest);
          const current = quest.status === 'active';
          // 两个同级热区，星标不嵌在可点击行内，键盘焦点也相互独立。
          Row({ width: 'fill', gap: TOUCH?.gap ?? 12, alignItems: 'center' }, () => {
            const row = Panel({
              width: 'fill', height: AVM_THEME.controlHeight.md, padding: [0, 14],
              justifyContent: 'center', variant: () => isTracked() ? 'surfaceAlt' : 'plain',
              border: false, radius: 6, interactive: true,
              name: `quest-row:${quest.id}`, label: quest.title,
            }, () => {
              Row({ width: 'fill', alignItems: 'center', gap: 10 }, () => {
                Text(current ? '●' : '✓', { size: 'sm', style: { color: current ? ACTIVE_DOT : DONE_DOT } });
                Text(quest.title, { size: 'md', tone: current ? 'primary' : 'default' });
                Spacer({ grow: 1 });
                Text('›', { size: 'md', tone: 'muted' });
              });
            });
            row.onActivate = () => openDetail(quest.id);
            Button(() => isTracked() ? '★' : '☆', {
              name: `quest-star:${quest.id}`, width: Math.max(92, AVM_THEME.controlHeight.md), size: 'md',
              variant: () => isTracked() ? 'primary' : 'secondary', glow: isTracked, glowColor: TRACK_SKY,
              disabled: !canTrack,
              onClick: () => {
                audioDirector.playClick();
                tracked.value = options.onToggleTrack(quest.id);
              },
            });
          });
        }
      });
      // 2026-12-12 邮件 256 第 2 条：脚下圆盘已退场，改成「屏内黄星 / 屏外蓝箭头」两态。
      Divider({ color: GOLD_LINE, name: 'quest-panel-rule' });
      Text('★ 仅追踪一个目标。屏内看金星，屏外看蓝色箭头。', {
        size: 'xs',
        tone: 'muted',
        wrap: true,
      });
      Row({ width: 'fill', justifyContent: 'end', alignItems: 'center' }, () => {
        Button('关闭', {
          variant: 'ghost',
          size: 'md',
          width: 128,
          name: 'quest-close',
          onClick: close,
        });
      });
      });
    },
    detail: () => {
      const quest = questOf(selected.value);
      if (quest === null) {
        // 理论上进不来（点行时一定先写 selected）；留一行兜底，免得空卡片。
        Text('没有选中任务。', { size: 'md', tone: 'muted' });
        return;
      }
      const canTrack = canTrackQuest(quest);
      const targetAvailable = quest.target !== null;
      const isTracked = (): boolean => tracked.value === quest.id;
      // 一个根 Column：正文 ↔ 分隔线 ↔ 目标状态之间各留 12px——折到第二行时字曾贴死在线上
      // （2026-12-12 实测；多个根被 Branch 包成零间距的盒子，所以间距必须在这里给）。
      Column({ width: 'fill', gap: 12, alignItems: 'stretch' }, () => {
      // 只迭代开窗时已知的快照。查看旧页也能辨认当前步骤和所选条目。
      Panel({ width: 'fill', padding: 16, gap: 8, variant: 'surfaceAlt' }, () => {
        for (const step of options.quests) {
          const current = step.status === 'active';
          Row({ width: 'fill', gap: 14, alignItems: 'center' }, () => {
            Text(current ? '● 当前' : '✓ 完成', { size: 'xs', tone: current ? 'primary' : 'muted' });
            Text(step.title, { size: 'sm', tone: current ? 'primary' : 'default' });
            if (step.id === quest.id) {
              Spacer({ grow: 1 });
              Text('本页', { size: 'xs', style: { color: trackSkyCss(TRACK_SKY) } });
            }
          });
        }
      });
      Text(quest.detail, { size: 'md', wrap: true, maxLines: 4 });
      Divider({ color: GOLD_LINE, name: 'quest-detail-rule' });
      Text(targetLine(quest, canTrack, targetAvailable), {
        size: 'sm',
        style: {
          color: canTrack && targetAvailable ? css(AVM_THEME.colors.text) : css(AVM_THEME.colors.textMuted),
        },
      });
      Text(() => (isTracked() ? '正在追踪这条任务。' : ''), {
        size: 'xs',
        style: { color: trackSkyCss(TRACK_SKY) },
      });
      Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center', gap: 12 }, () => {
        Button(options.guided ? '关闭' : '返回任务列表', {
          variant: 'ghost',
          size: 'md',
          width: 200,
          name: options.guided ? 'quest-close' : 'quest-back-to-list',
          onClick: options.guided ? close : backToList,
        });
        Button(
          () => (isTracked() ? '停止追踪' : '追踪'),
          {
            // 点亮 = 追踪中：主色底（主题金）+ 天蓝发光；再点熄灭。
            variant: () => (isTracked() ? 'primary' : 'secondary'),
            glow: isTracked,
            glowColor: TRACK_SKY,
            size: 'md',
            width: 168,
            disabled: !canTrack,
            name: 'quest-track-toggle',
            onClick: () => {
              audioDirector.playClick();
              tracked.value = options.onToggleTrack(quest.id);
            },
          },
        );
      });
      // 不能追踪时把原因写出来（按钮置灰但不解释，玩家只会以为是 bug）。
      Text(canTrack ? '' : '这条任务没有明确的目标点，不能追踪。', {
        size: 'xs',
        tone: 'muted',
        visible: !canTrack,
      });
      });
    },
  });
}

/** 详情页的目标状态行（邮件第 3 条：「目标：御膳房·传膳门」/「当前地图没有该任务目标点」）。 */
function targetLine(quest: QuestView, canTrack: boolean, available: boolean): string {
  if (!canTrack) return '当前地图没有该任务目标点';
  const label = quest.targetLabel ?? '';
  if (!available) return `目标：${label}（暂时不在场上）`;
  return `目标：${label}`;
}
