import { playClock } from '../app/play-time';
import { hasSeenTutorial, markTutorialSeen, settings } from '../app/settings';
import { menuPlan, type MenuAnchors } from './menu-guide';
import { Spotlight } from './spotlight';
import { buildSettings } from './settings-panel';
import Phaser from 'phaser';
import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { ref } from '@phaser-mvvm/core';
import { TOUCH } from '../theme/touch-layout';
import { Branch, Button, Column, Image, Panel, Rect, Row, Text } from '@phaser-mvvm/widgets/compose';
import {
  SAVE_WRITE_MESSAGES,
  readAllSlots,
  readSlot,
  type SaveWriteResult,
} from '../app/save/save-store';
import type { SaveDataV1, SaveSlotId } from '../app/save/schema';
import type { SaveAvailability } from '../app/save/save-availability';
import type { RunStateV1 } from '../rpg/run-state';
import type { ItemId } from '../rpg/items';
import type { AttributeKey } from '../rpg/attributes';
import { buildCharacterPage, buildHeartPage, buildItemPage, buildSkillPage } from './rpg-menu';
import { characterUiInfo, itemSelection, type ItemFilter } from './rpg-menu-model';
import { audioDirector } from '../audio/audio-director';
import { GROWTH_UI_ASSET_KEYS, RPG_UI_ASSET_KEYS, UI_ICON_KEYS } from '../assets/keys';
import { AVM_THEME } from '../theme/theme';
import { CARD_TOKENS } from '../theme/avm-tokens';
import { cardHeader, goldRule, iconButton } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';
import { renderSaveSlotList, renderSlotHead } from './save-slots';

/**
 * 右上角图标菜单（Compose 模态，四个阶段场景共用）。
 *
 * 页面用 `Branch` 切换（而不是叠第二层模态）：
 * 音量 / 存读档 / 二次确认都在同一个 660 宽的卡片里换内容，遮罩、焦点与
 * `isPointerOnUiControl()` 的「有弹窗 = 整块 UI」判定只需要管一层。
 *
 * 菜单**不碰场景状态**：存盘、读档、返回标题都通过回调交回场景，
 * 暂停对话自动播放/逐字推进也在场景侧完成（`cancelAutoAdvance()` + update 早退）。
 */

type MenuView =
  | 'root'
  | 'controls'
  | 'volume'
  | 'save'
  | 'load'
  | 'save-confirm'
  | 'load-confirm'
  | 'done'
  | 'character'
  | 'skills'
  | 'heart'
  | 'items';

const MENU_TITLES: Readonly<Record<MenuView, string>> = {
  root: '暂停',
  controls: '设置',
  volume: '设置',
  save: '保存存档',
  load: '读取存档',
  'save-confirm': '覆盖存档',
  'load-confirm': '读取存档',
  done: '保存存档',
  character: '角色档案',
  skills: '技能',
  heart: '心图',
  items: '物品',
};

/** 菜单图标的显示尺寸（设计 px）：图标是 96px 纯白烘焙，按 26–40 显示才不糊在按钮里。 */
const MENU_ICON_SIZE = 36;

/**
 * 预先缩好的图标：按钮按「图标自然尺寸」取显示大小，直接传 96px 的纹理 key 会被撑到按钮内容盒
 * 那么大（56px）。先 `setDisplaySize` 再交给 `iconButton`（`naturalIconSize` 读 `displayWidth`）。
 */
function sizedIcon(scene: Phaser.Scene, key: string, size: number = MENU_ICON_SIZE): Phaser.GameObjects.Image {
  return scene.add.image(0, 0, key).setOrigin(0, 0).setDisplaySize(size, size);
}

/**
 * 「角色」用的程序化人形图标（图标集里没有人物；标记/图标类不引图片，程序化绘制）。
 *
 * 造型照图标集的规格：96×96、线宽 6、四周留 8、纯白（取主题 `colors.text`）——
 * 圆头端点用小圆补出来（WebGL 的 Graphics 没有圆头线帽）。
 */
function personIcon(scene: Phaser.Scene): Phaser.GameObjects.Container {
  const color = AVM_THEME.colors.text;
  const glyph = scene.add.graphics();
  glyph.lineStyle(6, color, 1);
  glyph.strokeCircle(48, 30, 17);
  glyph.beginPath();
  glyph.moveTo(18, 80);
  glyph.lineTo(18, 68);
  glyph.arc(48, 68, 30, Math.PI, 0, false);
  glyph.lineTo(78, 80);
  glyph.strokePath();
  glyph.fillStyle(color, 1);
  glyph.fillCircle(18, 80, 3);
  glyph.fillCircle(78, 80, 3);
  const box = scene.add.container(0, 0, [glyph]);
  box.setSize(96, 96);
  return box;
}

/** 分组小标题：一行小字 + 一条细金线拉到右边（卡内最轻的一档金）。 */
function menuGroupLabel(label: string): void {
  Row({ width: 'fill', gap: 10, alignItems: 'center' }, () => {
    Text(label, { size: 'xs', tone: 'muted' });
    Rect({ grow: 1, height: 1, color: CARD_TOKENS.gold, alpha: 0.35 });
  });
}

export interface GameMenuOptions {
  readonly preview: boolean;
  /** 打开菜单那一刻的存档可用性（菜单期间游戏是暂停的，状态不会变）。 */
  readonly availability: SaveAvailability;
  /** 场景侧写盘；返回值决定成功/失败提示。 */
  readonly onSave: (slot: SaveSlotId) => SaveWriteResult;
  /** 场景侧读档（已二次确认；调用方负责关菜单并切场景）。 */
  readonly onLoad: (save: SaveDataV1) => void;
  /** 场景允许查看任务时才提供入口。 */
  readonly onQuests?: () => void;
  /** 「返回标题」：沿用各场景既有的二次确认弹窗。 */
  readonly onRequestTitle: () => void;
  /** 菜单关闭后（任何原因）回调场景恢复自动播放。 */
  readonly onClose?: () => void;
  /** 这行小字显示当前场景，让玩家知道自己存的是哪一节。 */
  readonly sceneLabel?: string;
  /** 由拾取现场指定，不能用物品列表默认选中行代替。 */
  readonly guideItemId?: ItemId;
  readonly guideCharacter?: boolean;
  /** 是否显示「角色 / 物品」页（手机剧情之前隐藏）。 */
  readonly showRpg?: boolean;
  /** 探索/准备阶段才允许升级技能；省略 = 只读（战斗 / 金殿）。 */
  readonly allowSkillUpgrade?: boolean;
  readonly onUpgradeSkill?: (characterId: string, skillId: string) => {
    readonly ok: boolean;
    readonly message: string;
    readonly run?: RunStateV1;
  };
  /** 探索/准备阶段才允许点亮心图节点；省略 = 只读（战斗 / 金殿）。 */
  readonly allowHeartUnlock?: boolean;
  readonly onUnlockHeartNode?: (characterId: string, nodeId: string) => {
    readonly ok: boolean;
    readonly message: string;
    readonly run?: RunStateV1;
  };
  /** 当前周目；菜单打开时传一份，使用道具后由 `onUseItem` 返回更新。 */
  readonly run?: RunStateV1;
  /** 只有自由探索允许从菜单使用探索道具；战斗里的角色/物品页只读。 */
  readonly allowItemUse?: boolean;
  readonly onViewItem?: (id: ItemId) => RunStateV1;
  /** 使用探索道具；返回新 run 与提示。 */
  readonly onUseItem?: (itemId: ItemId) => {
    readonly ok: boolean;
    readonly message: string;
    readonly run?: RunStateV1;
  };
  /**
   * 兑换全部识能碎屑 → 零钱（2026-12-16 任务 2）。
   *
   * 独立于 `onUseItem`：识能碎屑不是消耗品，别有任何人把它塞进 `planFieldUse` 那条链。
   * 省略 = 物品页的兑换按钮只读。
   */
  readonly onExchangeChips?: () => {
    readonly ok: boolean;
    readonly message: string;
    readonly run?: RunStateV1;
  };
}

export function openGameMenu(mvvm: MVVMPlugin, options: GameMenuOptions): ModalHandle {
  // 图标是现建现挂的 GameObject：场景从 UI 根节点拿（`scene` 在 vendor 里是 protected）。
  const scene = mvvm.root.scene;
  const resumeClock = playClock.hold();
  scene.events.once('shutdown', resumeClock);
  const view = ref<MenuView>('root');
  const selected = ref<SaveSlotId | null>(null);
  const notice = ref('');
  const run = ref<RunStateV1 | null>(options.run ?? null);
  const selectedCharacterId = ref<string | null>(options.run?.party[0]?.id ?? null);
  const attributeTooltip = ref<AttributeKey | null>(null);
  const attributeDetail = ref(false);
  const itemNotice = ref('');
  const skillNotice = ref('');
  const heartNotice = ref('');
  const selectedItemId = ref<ItemId | null>(itemSelection(run.value, 'all', null));
  const itemFilter = ref<ItemFilter>('all');
  let showQuests = false;
  let modal: ModalHandle | null = null;
  const anchors: MenuAnchors = new Map();
  const guide = new Spotlight(scene);
  const guidePage = (): void => {
    if (!settings.dormHints || guide.active) return;
    const plan = menuPlan(view.value, run.value, selectedCharacterId.value, options,
      id => hasSeenTutorial(id, options.preview));
    if (!plan) return;
    const show = (index: number): void => {
      const step = plan.steps[index];
      if (!step) {
        guide.hide();
        markTutorialSeen(plan.lesson, { preview: options.preview });
        return;
      }
      guide.show({
        target: () => anchors.get(step.target) ?? null,
        text: step.text,
        keys: ['Enter', 'Space'],
        onActivate: () => {
          // 复用原控件的激活逻辑，不把穿透点击交给正在重排的页面。
          if (step.activate && !anchors.get(step.target)?.activate()) return;
          show(index + 1);
        },
      });
    };
    show(0);
  };

  // 等到显隐和禁用绑定生效，再更新 Tab 顺序。
  const refreshFocus = (): void => {
    mvvm.root.scene.events.once(Phaser.Scenes.Events.RENDER, () => mvvm.focus.refresh());
  };

  const go = (next: MenuView): void => {
    if (next !== 'character') {
      attributeTooltip.value = null;
      attributeDetail.value = false;
    }
    if (next !== 'items') itemNotice.value = '';
    if (next !== 'skills') skillNotice.value = '';
    if (next !== 'heart') heartNotice.value = '';
    view.value = next;
    refreshFocus();
    guidePage();
  };

  const pickSlotForSave = (slot: SaveSlotId): void => {
    const summary = readSlot(slot);
    selected.value = slot;
    if (summary.status !== 'empty') {
      go('save-confirm');
      return;
    }
    // 仅空槽直接写，避免误覆盖无法读取的旧版本。
    commitSave(slot);
  };

  const commitSave = (slot: SaveSlotId): void => {
    const result = options.onSave(slot);
    if (result.ok) {
      audioDirector.action('custom');
      audioDirector.playConfirm();
    } else {
      audioDirector.action('reject');
    }
    notice.value = result.ok
      ? `已保存到第 ${slot} 槽。`
      : `保存失败：${SAVE_WRITE_MESSAGES[result.reason]}`;
    go('done');
  };

  const pickSlotForLoad = (slot: SaveSlotId): void => {
    const summary = readSlot(slot);
    if (summary.status !== 'ok' || !summary.save) return;
    selected.value = slot;
    go('load-confirm');
  };

  const confirmLoad = (): void => {
    const slot = selected.value;
    if (slot === null) return;
    const summary = readSlot(slot);
    if (summary.status !== 'ok' || !summary.save) return;
    const save = summary.save;
    modal?.close();
    options.onLoad(save);
  };

  modal = mvvm.modal.open(
    () => {
      // 零内边距：卡头的压边与金线要贴卡片边；正文块自己带内边距。
      Panel({ width: 660, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        // 卡头标题跟着页面换（`view`）；像素字体在建卡那一刻按「暂停」判定，别的标题都不含缺字。
        cardHeader(
          () => MENU_TITLES[view.value],
          { ornament: 'bookmark', subtitle: options.sceneLabel },
        );

        Column({ width: 'fill', padding: 22, gap: 14 }, () => {
          Branch(() => view.value, {
            // ---------------------------------------------------------- 根菜单
            root: () => {
              Column({ width: 'fill', gap: TOUCH?.gap ?? 10, alignItems: 'stretch' }, () => {
                const leader = run.value?.party[0];
                if (leader) {
                  const info = characterUiInfo(leader.id);
                  Row({ width: 'fill', gap: 18, alignItems: 'center' }, () => {
                    Image({ texture: info.avatarKey, width: 96, height: 96, fit: 'contain' });
                    Text(`${info.name}　Lv.${leader.level}`, { size: 'lg' });
                  });
                }
                if (options.showRpg !== false || options.onQuests) {
                  /**
                   * 养成四入口一行（2026-12-16 任务 3 加「心图」）：616 内容宽按 4 等分，
                   * 与菜单页签的 4 等分同宽，所以在 390×844 上不会挤成一团。
                   */
                  Row({ width: 'fill', gap: TOUCH?.gap ?? 10 }, () => {
                    if (options.showRpg !== false) {
                      const character = iconButton('角色', personIcon(scene), {
                        width: 'fill', onClick: () => { audioDirector.playClick(); go('character'); },
                      });
                      anchors.set('character', character);
                      iconButton('技能', sizedIcon(scene, UI_ICON_KEYS.thrust), {
                        width: 'fill', onClick: () => { audioDirector.playClick(); go('skills'); },
                      });
                      // 心图入口用「本心」徽记（256×256 新素材）：`sizedIcon` 直接按显示尺寸缩放，
                      // 不假设源图是 96px 图标集，36px 下也不糊。
                      iconButton('心图', sizedIcon(scene, GROWTH_UI_ASSET_KEYS.heartCore), {
                        width: 'fill', onClick: () => { audioDirector.playClick(); go('heart'); },
                      });
                      const items = iconButton('物品', sizedIcon(scene, UI_ICON_KEYS.item), {
                        width: 'fill', onClick: () => { audioDirector.playClick(); go('items'); },
                      });
                      anchors.set('items', items);
                    }
                  });
                  // 任务不是养成页签：单独占一行，但不留半行空洞——半宽那版（303 + Spacer）在
                  // 390/360 上右半行空着，像缺了一个按钮；占满与外层同宽（616），也不把 5 个入口挤进一行。
                  if (options.onQuests) {
                    iconButton('任务', sizedIcon(scene, UI_ICON_KEYS.map), {
                      width: 'fill', onClick: () => {
                        audioDirector.playClick();
                        showQuests = true;
                        modal?.close();
                      },
                    });
                  }
                }
                menuGroupLabel('系统');
                Row({ width: 'fill', gap: TOUCH?.gap ?? 10 }, () => {
                  iconButton('音量设置', sizedIcon(scene, UI_ICON_KEYS.volume), {
                    variant: 'secondary', size: 'md', width: 'fill',
                    onClick: () => { audioDirector.playClick(); go('volume'); },
                  });
                  Button('操作设置', {
                    variant: 'secondary', size: 'md', width: 'fill',
                    onClick: () => { audioDirector.playClick(); go('controls'); },
                  });
                });
                Row({ width: 'fill', gap: TOUCH?.gap ?? 10 }, () => {
                  const saveIcon = sizedIcon(scene, UI_ICON_KEYS.save);
                  if (!options.availability.allowed) saveIcon.setTint(AVM_THEME.colors.textDisabled);
                  iconButton('保存存档', saveIcon, {
                    width: 'fill', disabled: !options.availability.allowed,
                    onClick: () => { audioDirector.playClick(); go('save'); },
                  });
                  iconButton('读取存档', sizedIcon(scene, UI_ICON_KEYS.load), {
                    width: 'fill', onClick: () => { audioDirector.playClick(); go('load'); },
                  });
                });
                // 不能存档时把原因直接写在按钮下面：玩家不需要点一下才知道为什么。
                Text(options.availability.allowed ? '自由探索时可随时存档' : options.availability.message, {
                  size: 'xs',
                  tone: 'muted',
                });
                Button('继续游戏', {
                  variant: 'primary', size: 'lg', width: 'fill',
                  onClick: () => { audioDirector.playClick(); modal?.close(); },
                });
                iconButton('返回标题', sizedIcon(scene, UI_ICON_KEYS.back), {
                  variant: 'ghost',
                  size: 'md',
                  onClick: () => {
                    audioDirector.playClick();
                    // 场景自己弹「返回标题？」二次确认；菜单留在下面，取消后还能继续操作。
                    options.onRequestTitle();
                  },
                });
              });
            },

          // ---------------------------------------------------------- 角色
          character: () => {
            buildCharacterPage({
              anchors,
              run,
              selectedCharacterId,
              tooltip: attributeTooltip,
              detail: attributeDetail,
              onSelectCharacter: (id) => {
                audioDirector.playClick();
                attributeTooltip.value = null;
                attributeDetail.value = false;
                selectedCharacterId.value = id;
              },
              onShowTooltip: (key) => {
                audioDirector.playClick();
                // 每次打开（或收起）都从收起态开始：换了属性不会沿用上一条的展开状态。
                attributeDetail.value = false;
                attributeTooltip.value = key;
                // 说明窗是绝对定位的浮层：初次收集焦点时它还是隐藏的，直接刷新会赶在
                // 可见性绑定生效之前，按钮仍然进不了 Tab 顺序（2026-12-15 C02 实测）。
                // 等这一帧画完再重收焦点，开关才和属性卡一起可 Tab。
                refreshFocus();
              },
              onToggleDetail: (open) => {
                audioDirector.playClick();
                attributeDetail.value = open;
              },
              onGoTab: (tab) => {
                audioDirector.playClick();
                go(tab);
              },
            });
          },

          // ---------------------------------------------------------- 技能（任务 1）
          skills: () => {
            buildSkillPage({
              anchors,
              run,
              selectedCharacterId,
              notice: skillNotice,
              allowSkillUpgrade: options.allowSkillUpgrade === true,
              onSelectCharacter: (id) => {
                audioDirector.playClick();
                skillNotice.value = '';
                selectedCharacterId.value = id;
                refreshFocus();
              },
              onUpgradeSkill: (skillId) => {
                const characterId = selectedCharacterId.value ?? run.value?.party[0]?.id;
                if (!characterId || !options.onUpgradeSkill) return;
                const result = options.onUpgradeSkill(characterId, skillId);
                skillNotice.value = result.message;
                if (result.run) {
                  run.value = result.run;
                  refreshFocus();
                }
                if (result.ok) {
                  audioDirector.action('custom');
                  audioDirector.playConfirm();
                } else audioDirector.action('reject');
              },
              onGoTab: (tab) => {
                audioDirector.playClick();
                go(tab);
              },
            });
          },

          // ---------------------------------------------------------- 心图（任务 3）
          heart: () => {
            buildHeartPage({
              anchors,
              run,
              selectedCharacterId,
              notice: heartNotice,
              allowHeartUnlock: options.allowHeartUnlock === true,
              onSelectCharacter: (id) => {
                audioDirector.playClick();
                heartNotice.value = '';
                selectedCharacterId.value = id;
                refreshFocus();
              },
              onUnlockHeartNode: (nodeId) => {
                const characterId = selectedCharacterId.value ?? run.value?.party[0]?.id;
                if (!characterId || !options.onUnlockHeartNode) return;
                const result = options.onUnlockHeartNode(characterId, nodeId);
                heartNotice.value = result.message;
                if (result.run) {
                  run.value = result.run;
                  refreshFocus();
                }
                if (result.ok) {
                  audioDirector.action('custom');
                  audioDirector.playConfirm();
                } else audioDirector.action('reject');
              },
              onGoTab: (tab) => {
                audioDirector.playClick();
                go(tab);
              },
            });
          },

          // ---------------------------------------------------------- 物品
          items: () => {
            buildItemPage({
              anchors,
              run,
              selectedItemId,
              filter: itemFilter,
              notice: itemNotice,
              allowItemUse: options.allowItemUse === true,
              allowExchange: options.allowItemUse === true && options.onExchangeChips !== undefined,
              onSelectItem: (id) => {
                audioDirector.playClick();
                itemNotice.value = '';
                selectedItemId.value = id;
                refreshFocus();
                if (options.allowItemUse && options.onViewItem) run.value = options.onViewItem(id);
              },
              onFilter: (filter) => {
                audioDirector.playClick();
                itemFilter.value = filter;
                refreshFocus();
                itemNotice.value = '';
                selectedItemId.value = itemSelection(run.value, filter, selectedItemId.value);
              },
              onUseItem: (id) => {
                if (!options.onUseItem) return;
                const result = options.onUseItem(id);
                itemNotice.value = result.message;
                if (result.run) {
                  selectedItemId.value = itemSelection(result.run, itemFilter.value, id, run.value);
                  run.value = result.run;
                  refreshFocus();
                }
                if (!result.ok) audioDirector.action('reject');
                if (result.ok && id !== 'phone') {
                  audioDirector.action('custom');
                  audioDirector.playSfxAt(RPG_UI_ASSET_KEYS.sfx.itemUse, { volume: 0.7 });
                }
              },
              onExchangeChips: () => {
                if (!options.onExchangeChips) return;
                const result = options.onExchangeChips();
                itemNotice.value = result.message;
                if (result.run) {
                  run.value = result.run;
                  selectedItemId.value = itemSelection(result.run, itemFilter.value, selectedItemId.value);
                  refreshFocus();
                }
                if (result.ok) {
                  audioDirector.action('custom');
                  audioDirector.playSfxAt(RPG_UI_ASSET_KEYS.sfx.itemUse, { volume: 0.7 });
                } else {
                  audioDirector.action('reject');
                }
              },
              onGoTab: (tab) => {
                audioDirector.playClick();
                go(tab);
              },
            });
          },

          // ---------------------------------------------------------- 设置
          controls: () => buildSettings(mvvm, options.preview, 'controls'),
          volume: () => buildSettings(mvvm, options.preview, 'sound'),

          // ---------------------------------------------------------- 存档位（保存）
          save: () => {
            renderSaveSlotList({
              scene,
              mode: 'save',
              slots: readAllSlots(),
              blockedMessage: options.availability.allowed
                ? null
                : `现在不能存档：${options.availability.message}`,
              onPick: pickSlotForSave,
            });
          },

          // ---------------------------------------------------------- 存档位（读取）
          load: () => {
            renderSaveSlotList({
              scene,
              mode: 'load',
              slots: readAllSlots(),
              onPick: pickSlotForLoad,
            });
          },

          // ---------------------------------------------------------- 覆盖确认
          'save-confirm': () => {
            const slot = selected.value;
            const summary = slot === null ? null : readSlot(slot);
            Column({ width: 'fill', gap: 10, alignItems: 'stretch' }, () => {
              Text(`覆盖第 ${slot ?? '?'} 槽？`, { size: 'md' });
              if (summary) renderSlotHead(scene, summary);
              Text('这一槽原来的存档会被替换。', { size: 'xs', tone: 'muted' });
              Row({ width: 'fill', gap: 12, justifyContent: 'end' }, () => {
                Button('取消', {
                  variant: 'ghost',
                  size: 'md',
                  width: 150,
                  onClick: () => go('save'),
                });
                Button('覆盖', {
                  variant: 'primary',
                  size: 'md',
                  width: 150,
                  onClick: () => {
                    audioDirector.playClick();
                    if (slot !== null) commitSave(slot);
                  },
                });
              });
            });
          },

          // ---------------------------------------------------------- 读取确认
          'load-confirm': () => {
            const slot = selected.value;
            const summary = slot === null ? null : readSlot(slot);
            Column({ width: 'fill', gap: 10, alignItems: 'stretch' }, () => {
              Text(`读取第 ${slot ?? '?'} 槽？`, { size: 'md' });
              if (summary) renderSlotHead(scene, summary);
              Text('读档会离开当前场景，未保存的进度会丢失。', { size: 'xs', tone: 'muted' });
              Row({ width: 'fill', gap: 12, justifyContent: 'end' }, () => {
                Button('取消', {
                  variant: 'ghost',
                  size: 'md',
                  width: 150,
                  onClick: () => go('load'),
                });
                Button('读取', {
                  variant: 'primary',
                  size: 'md',
                  width: 150,
                  onClick: () => {
                    audioDirector.playClick();
                    confirmLoad();
                  },
                });
              });
            });
          },

          // ---------------------------------------------------------- 结果
          done: () => {
            Column({ width: 'fill', gap: 12, alignItems: 'stretch' }, () => {
              Text(() => notice.value, { size: 'md' });
              Row({ width: 'fill', gap: 12, justifyContent: 'end' }, () => {
                Button('返回菜单', {
                  variant: 'ghost',
                  size: 'md',
                  width: 170,
                  onClick: () => go('root'),
                });
                Button('完成', {
                  variant: 'primary',
                  size: 'md',
                  width: 150,
                  onClick: () => modal?.close(),
                });
              });
            });
          },
        });

          Column({ width: 'fill', gap: 14, visible: () => view.value !== 'root' }, () => {
            goldRule('fill');
            Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
              iconButton('返回', sizedIcon(scene, UI_ICON_KEYS.back, 30), {
                variant: 'ghost', size: 'sm', width: 150,
                onClick: () => { audioDirector.playClick(); go('root'); },
              });
              Button('关闭', {
                variant: 'secondary', size: 'sm', width: 150,
                onClick: () => { audioDirector.playClick(); modal?.close(); },
              });
            });
          });
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      transition: modalTransition(),
      // 暂停菜单背后是世界 + 页眉 HUD + 摇杆：默认 0.5 遮罩下它们仍亮着却不可点（模态层捕获输入），
      // 像坏掉的按钮；压到 0.82（与任务卷宗同档）只留世界轮廓，788×1288 上心图卡也不会切到页眉字。
      scrim: 0.82,
      dismissible: true,
      name: 'stage-menu',
      onClose: () => {
        guide.destroy();
        anchors.clear();
        scene.events.off('shutdown', resumeClock);
        resumeClock();
        options.onClose?.();
        // 任务页和暂停菜单互斥，先让场景清掉菜单句柄再走原入口。
        if (showQuests) options.onQuests?.();
      },
    },
  );
  // 地图场景（御膳房）的相机跟随玩家滚动，而模态层默认走 world 空间：
  // 不钉在屏幕上，菜单会画在屏幕外（玩家点开像「没反应」）。与 `kitchen-modals.ts` 同一处理。
  modal.widget.setScrollFactor(0);
  guidePage();
  return modal;
}
