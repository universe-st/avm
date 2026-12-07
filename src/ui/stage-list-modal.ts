import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { ref } from '@phaser-mvvm/core';
import { Button, Column, Divider, Panel, Row, Scroll, Text } from '@phaser-mvvm/widgets/compose';
import { listStages } from '../dev/stage-catalog';
import { STAGE_KIND_LABEL, type StageDef, type StageKind } from '../dev/stage-types';
import { audioDirector } from '../audio/audio-director';
import { assetService } from '../resource/asset-service';
import { bgmManager } from '../audio/bgm-manager';
import {
  BGM_MENU_IDLE_NOTICE,
  bgmItemLabel,
  bgmMenuItems,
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
 * 两个滚动区的高度（设计 px）。
 *
 * 清单从 560 收窄给音乐让位：两块都滚，面板总高约 990，
 * 在 390×844（设计高 1558）与 1200×648（设计高 1309）里都留得下关闭按钮。
 */
const STAGE_LIST_HEIGHT = 300;
/** 音乐区：一屏能看到 5 首左右，其余滚动。 */
const MUSIC_LIST_HEIGHT = 360;

export function openStageListModal(
  mvvm: MVVMPlugin,
  callbacks: StageListModalCallbacks,
): { modal: ModalHandle } {
  let modal: ModalHandle | null = null;
  /** 点条目＝直接跳舞台：关面板时不要先恢复标题曲（新场景会自己 enterScene）。 */
  let jumpingToStage = false;
  const stages = listStages(true);
  const tracks = bgmMenuItems();

  // 音乐区块的状态：UI 只镜像 controller 的 view，判定不在这里重写一遍。
  const initialBgm: BgmMenuView = {
    playingId: bgmManager.currentBgmId,
    loadingId: null,
    notice: '',
  };
  const playingId = ref(initialBgm.playingId);
  const loadingId = ref(initialBgm.loadingId);
  const notice = ref(initialBgm.notice);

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
      Panel({ width: 660, padding: 26, gap: 10, variant: 'surface' }, () => {
        Text('测试入口', { size: 'lg', style: { fontStyle: 'bold' } });
        Text('直接跳到任意章节 / 场景。条目来自舞台目录，新增场景登记后自动出现。', {
          size: 'xs',
          tone: 'muted',
        });
        Divider({});
        Scroll({ height: STAGE_LIST_HEIGHT, width: 'fill' }, () => {
          Column({ width: 'fill', gap: 14 }, () => {
            for (const kind of KIND_ORDER) {
              const group = stages.filter((stage) => stage.kind === kind);
              if (group.length === 0) continue;
              Text(STAGE_KIND_LABEL[kind], { size: 'sm', tone: 'muted' });
              for (const stage of group) {
                const ready = stage.status === 'ready';
                Button(`${stage.title}${STATUS_LABEL[stage.status] ?? ''}`, {
                  variant: ready ? 'secondary' : 'ghost',
                  size: 'md',
                  width: 'fill',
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
        Divider({});
        Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
          Text('音乐', { size: 'sm', tone: 'muted' });
          Text(`共 ${tracks.length} 首`, { size: 'xs', tone: 'muted' });
        });
        Scroll({ height: MUSIC_LIST_HEIGHT, width: 'fill' }, () => {
          Column({ width: 'fill', gap: 6 }, () => {
            for (const track of tracks) {
              // label 来自 BGM_TRACKS；播放/加载标记只挂在对应那条上（bgmItemLabel 的判定）。
              Button(
                () =>
                  bgmItemLabel(track.id, {
                    playingId: playingId.value,
                    loadingId: loadingId.value,
                  }),
                {
                  variant: () => (playingId.value === track.id ? 'secondary' : 'ghost'),
                  size: 'md',
                  width: 'fill',
                  disabled: () => loadingId.value !== null,
                  onClick: () => {
                    audioDirector.playClick();
                    void bgmMenu.select(track.id);
                  },
                },
              );
            }
          });
        });
        Text(() => notice.value || BGM_MENU_IDLE_NOTICE, { size: 'xs', tone: 'muted' });
        Divider({});
        Row({ width: 'fill', justifyContent: 'center' }, () => {
          Button('关闭', {
            variant: 'ghost',
            size: 'md',
            width: 160,
            onClick: () => modal?.close(),
          });
        });
      });
    },
    {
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