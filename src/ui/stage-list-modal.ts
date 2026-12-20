import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { ref } from '@phaser-mvvm/core';
import { TOUCH } from '../theme/touch-layout';
import { Branch, Button, Column, Grid, Panel, Row, Scroll, Spacer, Text } from '@phaser-mvvm/widgets/compose';
import { listStages } from '../dev/stage-catalog';
import { STAGE_KIND_LABEL, type StageDef, type StageKind } from '../dev/stage-types';
import { audioDirector } from '../audio/audio-director';
import { assetService } from '../resource/asset-service';
import { bgmManager } from '../audio/bgm-manager';
import { AVM_THEME } from '../theme/theme';
import { cardHeader, goldRule } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';
import {
  BGM_MENU_IDLE_NOTICE,
  bgmItemLabel,
  bgmMenuItems,
  bgmMusicViewportRows,
  bgmSectionToggleLabel,
  createBgmMenu,
  type BgmMenuView,
} from '../audio/bgm-menu-model';

/**
 * 标题页左下角「测试入口」的场景清单。
 *
 * 规则（docs/STAGE-PREVIEW.md §13）：
 * - 清单**只从 `STAGE_CATALOG` 生成**，这里不许手写第二份列表；
 * - 新增场景/CG/战斗只需要登记 `stage-catalog.ts`，这里自动出现；
 * - `status: 'planned'` 的条目会显示成灰色并禁止点击，用来占位「还没做」的后台页面。
 *
 * 2026-12-07 邮件 248：清单下面加了一个「音乐」区块，列出游戏里出现过的全部 BGM。
 * - 曲目**只从 `BGM_TRACKS` 生成**（`bgmMenuItems()`），加一首曲子自动多一条，不写第二份曲名；
 * - 标题页只加载了 title 曲，点别的曲子前先 `AssetService.ensure()` 它所在的 bundle；
 *   key → bundle 由 `bundlesForTrack()` 从 `BUNDLES` 反查，这里不写 mp3 路径；
 * - 交互与提示的判定全在 `bgm-menu-model.ts`（可单测），本文件只负责渲染与接线；
 * - 这是 dev 面板：不写存档/进度，关掉就回到标题曲。
 *
 * 2026-12-20 邮件 uid=264：音乐不再一次性铺开（12 首两列会把面板挤得很长/遮住下方），
 * 默认折叠成一条「音乐 · 共 N 首 · 展开」按钮；点开后所有曲目在音乐区自己的 Scroll 里，
 * 12 首按 2 列 × 6 行全部落在面板内（390×844 可逐首点击），再点「收起」回到只有按钮。
 */
export interface StageListModalCallbacks {
  readonly onPick: (stage: StageDef) => void;
}

const KIND_ORDER: readonly StageKind[] = ['scene', 'cg', 'battle'];
const STATUS_LABEL: Readonly<Record<string, string>> = {
  ready: '',
  planned: '（未接入）',
};

/**
 * 滚动区里的行高（设计 px）。
 *
 * 滚动视口是定高的：视口高度不落在某条按钮的底边上，最下面那条就会被**切一半**
 * （2026-12-12 实测：场景区第 4 条只露出上半截）。所以视口高度按「分组小标题 + 整数条按钮」
 * 现算，不写死——目录里条目增减之后仍然对齐。
 */
const STAGE_BUTTON_HEIGHT = AVM_THEME.controlHeight.md;
/** 分组小标题那一行的高（比 xs 字号高一档，上下留白）。 */
const STAGE_GROUP_LABEL_HEIGHT = 30;
/** 场景区的行间距（按钮 ↔ 按钮、按钮 ↔ 小标题都是它）。 */
const STAGE_ROW_GAP = 14;
/**
 * 音乐区：默认折叠成按钮（uid=264）；展开后两列 Grid，全部曲目都渲染。
 *
 * 2026-12-20 邮件 uid=262 修过「固定 3/5 行内滚窗让第 9 首《梁上君子 · 变调》不可见」；
 * 现在展开时按 `bgmMusicViewportRows()` 算 Scroll 高度：12 首 × 2 列 = 6 行（上限
 * `MUSIC_MAX_ROWS`）整行对齐全部可见，曲子更多才在音乐区自己的 Scroll 里滚动。
 * 播放/加载前缀与下方状态行共同标出当前曲目；按钮短标题由 `bgmItemLabel(…, { compact: true })` 派生。
 */
const MUSIC_COLUMNS = 2;
const MUSIC_BUTTON_HEIGHT = AVM_THEME.controlHeight.md;
const MUSIC_ROW_GAP = TOUCH?.gap ?? 6;
/** 展开时音乐列表最多露出的整行数；再多就在音乐区自己的 Scroll 里滚。 */
const MUSIC_MAX_ROWS = 6;

/** 场景区一屏最多露几条按钮（第一组不足就只露它有的，下一组的小标题整行被推出去）。 */
const STAGE_VISIBLE_ROWS = TOUCH ? 2 : 4;

/** 「小标题 + n 条按钮」正好贴满的高度：标题 + 间距 + n×(按钮 + 间距) − 最后一条下面的间距。 */
function stageListHeight(firstGroupCount: number): number {
  const rows = Math.max(1, Math.min(STAGE_VISIBLE_ROWS, firstGroupCount));
  return STAGE_GROUP_LABEL_HEIGHT + rows * (STAGE_BUTTON_HEIGHT + STAGE_ROW_GAP);
}

export function openStageListModal(
  mvvm: MVVMPlugin,
  callbacks: StageListModalCallbacks,
): { modal: ModalHandle } {
  let modal: ModalHandle | null = null;
  /** 点条目＝直接跳舞台：关面板时不要先恢复标题曲（新场景会自己 enterScene）。 */
  let jumpingToStage = false;
  const stages = listStages(true);
  const tracks = bgmMenuItems();
  // 第一组（场景）有几条：滚动视口按它对齐，别让第一条之后的按钮被切一半。
  const firstGroupCount = stages.filter((stage) => stage.kind === KIND_ORDER[0]).length;
  const stageViewportHeight = stageListHeight(firstGroupCount);

  // 音乐区块的状态：UI 只镜像 controller 的 view，判定不在这里重写一遍。
  const initialBgm: BgmMenuView = {
    playingId: bgmManager.currentBgmId,
    loadingId: null,
    notice: '',
  };
  const playingId = ref(initialBgm.playingId);
  const loadingId = ref(initialBgm.loadingId);
  const notice = ref(initialBgm.notice);
  /** 音乐区默认折叠；只影响本地 UI，不碰播放状态（收起时试听的曲子继续播）。 */
  const musicOpen = ref(false);
  const musicViewportHeight =
    bgmMusicViewportRows(tracks.length, MUSIC_COLUMNS, MUSIC_MAX_ROWS) *
      (MUSIC_BUTTON_HEIGHT + MUSIC_ROW_GAP) -
    MUSIC_ROW_GAP;

  const bgmMenu = createBgmMenu({
    initialId: initialBgm.playingId,
    ensure: (bundles) => assetService.ensure(bundles, { show: 'never' }),
    play: (id) => {
      bgmManager.play(id);
      return bgmManager.currentBgmId;
    },
    stop: () => bgmManager.stop(),
    // 不硬写 'title'：重新应用当前场景绑定，标题页自然回到标题曲。
    restoreScene: () => bgmManager.applySceneBinding(),
    onChange: (view) => {
      playingId.value = view.playingId;
      loadingId.value = view.loadingId;
      notice.value = view.notice;
    },
  });

  modal = mvvm.modal.open(
    () => {
      // 零内边距：卡头的压边与金线要贴卡片边；正文块自己带内边距。
      Panel({ width: 660, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader('测试入口');

        Column({ width: 'fill', padding: 22, gap: 10 }, () => {
          Text('直接跳到任意章节 / 场景。条目来自舞台目录，新增场景登记后自动出现。', {
            size: 'xs',
            tone: 'muted',
            wrap: true,
          });
          Scroll({ height: stageViewportHeight, width: 'fill' }, () => {
            Column({ width: 'fill', gap: STAGE_ROW_GAP }, () => {
              for (const kind of KIND_ORDER) {
                const group = stages.filter((stage) => stage.kind === kind);
                if (group.length === 0) continue;
                // 小标题给**定高**一行：滚动视口的高度是按它算出来的，不能随字体行高浮动。
                Row({ width: 'fill', height: STAGE_GROUP_LABEL_HEIGHT, alignItems: 'center' }, () => {
                  Text(STAGE_KIND_LABEL[kind], { size: 'sm', tone: 'muted' });
                });
                for (const stage of group) {
                  const ready = stage.status === 'ready';
                  Button(`${stage.title}${STATUS_LABEL[stage.status] ?? ''}`, {
                    variant: ready ? 'secondary' : 'ghost',
                    size: 'md',
                    width: 'fill',
                    height: STAGE_BUTTON_HEIGHT,
                    disabled: !ready,
                    onClick: () => {
                      jumpingToStage = true;
                      modal?.close();
                      callbacks.onPick(stage);
                    },
                  });
                }
              }
            });
          });
          goldRule('fill');
          // 折叠按钮：默认只露这一条（「音乐 · 共 12 首 · 展开」），点开/收起全部曲目。
          Button(() => bgmSectionToggleLabel(tracks.length, musicOpen.value), {
            name: 'stage-music-toggle',
            variant: 'secondary',
            size: 'md',
            width: 'fill',
            height: MUSIC_BUTTON_HEIGHT,
            onClick: () => {
              audioDirector.playClick();
              musicOpen.value = !musicOpen.value;
              // 展开/收起会重建曲目按钮：重建后刷新焦点顺序，收起时焦点不会留在已销毁的条目上。
              mvvm.root.scene.events.once('render', () => mvvm.focus.refresh());
            },
          });
          Branch(() => (musicOpen.value ? 'open' : 'closed'), {
            open: () => {
              Scroll({ height: musicViewportHeight, width: 'fill', name: 'stage-music-list' }, () => {
                Grid(
                  {
                    width: 'fill',
                    columns: MUSIC_COLUMNS,
                    columnGap: MUSIC_ROW_GAP,
                    rowGap: MUSIC_ROW_GAP,
                  },
                  () => {
                    for (const track of tracks) {
                      // 文案来自 BGM_TRACKS（紧凑标题也由 bgmItemLabel 自动派生）；
                      // 播放/加载前缀只挂在对应那条上。
                      Button(
                        () =>
                          bgmItemLabel(
                            track.id,
                            { playingId: playingId.value, loadingId: loadingId.value },
                            { compact: true },
                          ),
                        {
                          variant: () => (playingId.value === track.id ? 'secondary' : 'ghost'),
                          size: 'md',
                          width: 'fill',
                          height: MUSIC_BUTTON_HEIGHT,
                          disabled: () => loadingId.value !== null,
                          onClick: () => {
                            audioDirector.playClick();
                            void bgmMenu.select(track.id);
                          },
                        },
                      );
                    }
                  },
                );
              });
            },
            closed: () => {
              Spacer({ height: 0 });
            },
          });
          Text(() => notice.value || BGM_MENU_IDLE_NOTICE, { size: 'xs', tone: 'muted' });
          goldRule('fill');
          Row({ width: 'fill', justifyContent: 'center' }, () => {
            Button('关闭', {
              variant: 'ghost',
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
      name: 'stage-list',
      onClose: (reason) => {
        // 点条目是「直接跳去舞台」，关面板后新场景自己会 enterScene，不需要先恢复标题曲；
        // 场景销毁（reason='scene'）时同理——此时 bgmManager 的宿主正在关闭，别再去起一首。
        const restore = reason !== 'scene' && !jumpingToStage;
        bgmMenu.close({ restore });
      },
    },
  );
  return { modal };
}
