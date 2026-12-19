import Phaser from 'phaser';
import { Absolute, Branch, Column, Image, Panel, Row, Spacer, Text } from '@phaser-mvvm/widgets/compose';
import type { Ref } from '@phaser-mvvm/core';
import { bindValue, type Widget } from '@phaser-mvvm/phaser';
import { buildDialoguePanel, buildStageHeader, type DialoguePanelModel } from './hud-kit';
import { BATTLE_HEAD_KEYS, UI_ICON_KEYS } from '../assets/keys';
import type { BattleUnit } from '../battle/types';
import { buffHudLabel, type ActiveBuff } from '../rpg/items';
import { lifeMeter, willMeter } from './battle-meters';
import { commandWidth } from './battle-command-width';
import { iconButton } from './card-kit';
import { AVM_THEME } from '../theme/theme';
import { TOUCH } from '../theme/touch-layout';
import { BATTLE_LAYOUT } from '../battle/layout';

/** 「确认攻击」的红色高亮/发光。 */
const CONFIRM_RED = 0xff5c4d;

/** 沿用战场底部预算，触屏保留 24 的手势边距，桌面上下各留 24。 */
export const BATTLE_PANEL_MAX_HEIGHT = TOUCH ? BATTLE_LAYOUT.bottomHeight - 24 : 300;
const ACTION_SIZE = { width: 'fill' as const, height: TOUCH?.action ?? AVM_THEME.controlHeight.md };

export interface BattleHudModel {
  /** 场景实例：攻击键的图标要染色（纯白烘焙的图标压在鎏金主按钮上看不清），得自己 `make.image`。 */
  readonly scene: Phaser.Scene;
  /** 顶栏右上角的短信息（行动数 / 敌方数量）。 */
  readonly turnLabel: Ref<string>;
  readonly player: Ref<BattleUnit>;
  /** 活跃持续效果（顶栏单一效果写加成、多个收成「增益 ×N」，明细细看状态窗）。 */
  readonly buffs: readonly ActiveBuff[];
  readonly onStatus: () => void;
  readonly guarding: Ref<boolean>;
  readonly hintText: Ref<string>;
  readonly onLog: () => void;
  readonly logText: Ref<string>;
  readonly cancelIcon: Ref<string | null>;
  readonly attackLabel: Ref<string>;
  /** 已选中有效目标：攻击键变成红色发光的「确认攻击」。 */
  readonly confirming: Ref<boolean>;
  readonly moveLabel: Ref<string>;
  /** 非玩家回合/动画中：五个按钮都灰。 */
  readonly actionsDisabled: Ref<boolean>;
  /** 没有「解」/移动选择中/未选目标：只灰攻击。 */
  readonly attackDisabled: Ref<boolean>;
  /** 移动选择中：灰防御（移动按钮保留为「取消移动」）。 */
  readonly guardDisabled: Ref<boolean>;
  /** 战斗物品按钮（小馒头）是否可用。 */
  readonly itemDisabled: Ref<boolean>;
  /** 待机按钮是否可用（通常和行动禁用一致）。 */
  readonly waitDisabled: Ref<boolean>;
  readonly reduced: boolean;
  readonly onAttack: () => void;
  readonly onMove: () => void;
  readonly onGuard: () => void;
  readonly onItem: () => void;
  readonly onWait: () => void;
  /** 打开小白图鉴（跨战斗持久）。 */
  readonly onCodex: () => void;
  readonly onMenu: () => void;
  readonly location?: string;
  readonly subtitle?: string;
  /** 顶部原生行动表高度（与 planBattleLayout 的 railHeight 同源）。 */
  readonly railHeight: number;
  /**
   * 战斗中插入对话：和剧情对话同一个 `buildDialoguePanel`。
   *
   * 可见时**整块替换**底部指令区（不是叠在上面）：战斗中对话期间按钮本来就全禁用，
   * 留着只会露出灰按钮，破坏「过场对话」的观感。
   */
  readonly dialogue?: DialoguePanelModel;
}

/**
 * 战斗 v3 的 Compose HUD。
 *
 * 分工：
 * - **Compose 负责**顶栏、底部指令区、按钮、提示与日志；
 * - **原生层负责**行动表、角色、伤害数字；战场不再常显点位环/意图/名牌。
 *
 * 中间那段 Spacer 就是留给原生行动表的位置；高度从 layout 传入（v3.1 = 64）。
 *
 * 返回值把**页眉 widget** 交给场景：原生行动表要贴在这块页眉的**实测底边**下面，
 * 否则设备安全区（刘海/状态栏）把页眉推下来时，行动表还钉在设计坐标上就会压住地点行
 * （2026-12-05 邮件 uid=237）。见 `src/battle/layout.ts` 文件头。
 */
export function buildBattleHud(model: BattleHudModel): BattleHudHandle {
  /** 页眉必须在根 Column 的 lambda 里建（它要进同一条纵向流），再从这里带出去。 */
  let header: Widget | undefined;

  Column(
    {
      width: 'fill',
      height: 'fill',
      padding: 0,
      gap: 0,
      alignItems: 'stretch',
    },
    () => {
      header = buildStageHeader({
        location: model.location ?? '梦域 / 金殿',
        chapter: '第一章 · 权力之梦',
        objective: model.turnLabel,
        ...(model.dialogue ? { reading: model.dialogue.visible } : {}),
        subtitle: model.subtitle ?? '战斗 · 十一点位',
        onMenu: model.onMenu,
      }).header;

      // 原生行动表区（标题 + 头像 chip）。
      Spacer({ height: model.railHeight });

      // 战场（原生 sprite / 站位环 / 伤害数字）。
      Spacer({ grow: 1 });

      /**
       * 战斗对话与指令区**同一个槽位**：对话可见时整块换成底部对话面板，
       * 排版/字号/语义色与寝室·御膳房·金殿完全一致（都是 `buildDialoguePanel`）。
       */
      Branch(
        () => (model.dialogue?.visible.value === true ? 'talk' : 'actions'),
        {
          talk: () => {
            const dialogue = model.dialogue;
            if (dialogue) buildDialoguePanel(dialogue);
          },
          actions: () => buildActions(model),
        },
      );
    },
  );

  if (!header) {
    throw new Error('buildBattleHud: 页眉 widget 没建出来——它必须建在根 Column 的 lambda 里');
  }
  return { header };
}

/** `buildBattleHud` 交给场景的把手：只需要页眉，用来量行动表该从哪一行开始。 */
export interface BattleHudHandle {
  /** 页眉（地点 / 目标 / 副标题）的 widget；量底边用。 */
  readonly header: Widget;
}

/** 攻击键的图标：主按钮（鎏金底）上染成 `onPrimary`，确认态（暗底红字）染成同一道红。 */
function attackIcon(model: BattleHudModel): Phaser.GameObjects.Image {
  const tintOf = (confirming: boolean): number =>
    confirming ? CONFIRM_RED : AVM_THEME.colors.onPrimary;
  return new Phaser.GameObjects.Image(model.scene, 0, 0, UI_ICON_KEYS.attack)
    .setOrigin(0, 0)
    .setDisplaySize(30, 30)
    .setTint(tintOf(model.confirming.value));
}

/** 攻击键：图标 tint 跟着「确认」状态走（主按钮鎏金底 → `onPrimary`；确认态暗底红字 → 同一道红）。 */
function buildAttackButton(model: BattleHudModel): void {
  const icon = attackIcon(model);
  const button = iconButton(() => model.attackLabel.value, icon, {
    name: 'battle-attack',
    variant: () => (model.confirming.value ? 'secondary' : 'primary'),
    labelColor: () => (model.confirming.value ? CONFIRM_RED : null),
    glow: () => model.confirming.value && !model.reduced,
    glowColor: CONFIRM_RED,
    size: 'md',
    ...ACTION_SIZE,
    width: () => commandWidth(model.moveLabel.value, 'attack'),
    disabled: () => model.attackDisabled.value,
    onClick: model.onAttack,
  });
  // 普攻卡用双剑。选好普攻后只把双剑留在「取消」，避免同一图标同时表示确认和取消。
  bindValue(button, () => model.cancelIcon.value, key => {
    icon.setTexture(key === UI_ICON_KEYS.attack ? UI_ICON_KEYS.interact : UI_ICON_KEYS.attack);
  });
  // 图标是现成 GameObject（不是纹理 key），框架不会替它染色，所以 tint 得自己跟 `confirming` 走。
  bindValue(button, () => model.confirming.value, (value) => icon.setTint(value ? CONFIRM_RED : AVM_THEME.colors.onPrimary));
}

/** 底部指令区（攻击 / 移动 / 防御 / 物品 / 待机 + 提示 + 日志）。 */
function buildActions(model: BattleHudModel): void {
  Column({ width: 'fill', padding: TOUCH ? [0, 24, 24, 24] : 24 }, () => {
    Panel(
      {
        width: TOUCH ? 'fill' : 672,
        maxHeight: BATTLE_PANEL_MAX_HEIGHT,
        padding: TOUCH ? [6, 8, 6, 8] : [12, 20, 12, 20],
        gap: TOUCH?.gap ?? 8,
        variant: 'surface',
        alignSelf: 'center',
      },
      () => {
        // 折角沿面板上边缘，绝对定位不挤占指令或记录区。
        for (const side of ['left', 'right'] as const) {
          const corner = Absolute({ position: 'absolute', [side]: TOUCH ? -6 : -18,
            top: TOUCH ? -5 : -11, width: 110, height: 18 });
          const edge = corner.scene.add.graphics();
          if (side === 'right') edge.setX(110).setScale(-1, 1);
          edge.fillStyle(AVM_THEME.colors.danger).fillTriangle(0, 18, 0, 0, 18, 0);
          edge.fillStyle(AVM_THEME.colors.primary).fillRect(22, 0, 88, 4);
          corner.add(edge);
        }
        Row({ width: 'fill', gap: TOUCH?.gap ?? 8, alignItems: 'center' }, () => {
          buildStatus(model);
          iconButton('小白', BATTLE_HEAD_KEYS.xiaobai, {
            size: 'sm',
            width: 104,
            onClick: model.onCodex,
          });
        });
        buildCommands(model);
        // 提示和摘要共用一块完整触控区，避免单行文字只有约 12 CSS px 高。
        const log = Panel({
          name: 'battle-log', label: '展开战斗记录', interactive: true,
          width: 'fill', height: Math.max(86, TOUCH?.min ?? 0),
          padding: 0, gap: 2, variant: 'plain', justifyContent: 'center',
        }, () => {
          Text(() => model.hintText.value, { size: 'sm', wrap: true, maxLines: 2 });
          Row({ width: 'fill', gap: 10, alignItems: 'center' }, () => {
            Text(() => model.logText.value, { size: 'sm', tone: 'muted' });
            Spacer({ grow: 1 });
            Text('记录 ›', { size: 'sm', tone: 'primary' });
          });
        });
        log.onActivate = model.onLog;
      },
    );
  });
}

/** 与小白键等高。 */
function buildStatus(model: BattleHudModel): void {
  const player = () => model.player.value;
  const max = player().willMax;
  const height = AVM_THEME.controlHeight.sm;
  const avatar = Math.min(height - 4, 68);
  // 桌面和宽屏触控只有 56 高，两行各占 28。小屏随热区增高，留出行间距。
  const statusIcon = Math.min(34, Math.floor((height - (height > 70 ? 6 : 0)) / 2));
  const buffLabel = buffHudLabel(model.buffs);
  const panel = Panel({
    name: 'battle-status', label: '查看战斗属性', interactive: true,
    width: 'fill', height, direction: 'horizontal', alignItems: 'center',
    variant: 'surfaceAlt', gap: 6, padding: [0, 6, 0, 2],
  }, () => {
    Image({ texture: BATTLE_HEAD_KEYS.zhou, width: avatar, height: avatar });
    Column({ width: 'fill', gap: height > 70 ? 6 : 0 }, () => {
      Row({ width: 'fill', gap: 8, alignItems: 'center' }, () => {
        Text(() => `${player().name}  Lv.${player().level}`, { size: 'sm', tone: 'primary' });
        Panel({
          direction: 'horizontal', alignItems: 'center', gap: 3, padding: 0,
          variant: 'plain', blockPointer: false, visible: () => model.guarding.value,
        }, () => {
          Image({ texture: UI_ICON_KEYS.guard, width: statusIcon, height: statusIcon });
          Text('防御中', { size: 'xs', tone: 'primary' });
        });
        if (buffLabel.length > 0) {
          Image({ texture: UI_ICON_KEYS.buff, width: statusIcon, height: statusIcon });
          Text(buffLabel, { size: 'xs', tone: 'primary' });
        }
        Spacer({ grow: 1 });
        Text('属性 ›', { size: 'xs', tone: 'primary' });
      });
      Row({ width: 'fill', gap: 5, alignItems: 'center' }, () => {
        Text('HP', { size: 'xs' });
        lifeMeter(model.scene, () => player().hp / player().maxHp, max ? Math.min(176, 236 - max * 18) : 240);
        Text(() => `${player().hp}/${player().maxHp}`, { size: 'sm' });
        if (max > 0) {
          Spacer({ grow: 1 });
          Image({ texture: UI_ICON_KEYS.will, width: statusIcon, height: statusIcon });
          Text('意志', { size: 'xs', tone: 'primary' });
          willMeter(model.scene, () => player().will, max);
        }
      });
    });
  });
  panel.onActivate = model.onStatus;
}

/** 单排五键，战场与上下信息行不参与主次切换。 */
function buildCommands(model: BattleHudModel): void {
  Row({ width: 'fill', gap: TOUCH?.gap ?? 6, justifyContent: 'center' }, () => {
    buildAttackButton(model);
    const move = iconButton(() => model.moveLabel.value, UI_ICON_KEYS.move, {
      name: 'battle-move',
      size: 'md',
      ...ACTION_SIZE,
      width: () => commandWidth(model.moveLabel.value, 'move'),
      disabled: () => model.actionsDisabled.value,
      onClick: model.onMove,
    });
    bindValue(move, () => model.cancelIcon.value, key => move.setIcon(key ?? UI_ICON_KEYS.move));
    iconButton('防御', UI_ICON_KEYS.guard, {
      name: 'battle-guard',
      size: 'md',
      ...ACTION_SIZE,
      disabled: () => model.guardDisabled.value,
      onClick: model.onGuard,
    });
    iconButton('物品', UI_ICON_KEYS.item, {
      variant: 'ghost',
      size: 'md',
      ...ACTION_SIZE,
      disabled: () => model.itemDisabled.value,
      onClick: model.onItem,
    });
    iconButton('待机', UI_ICON_KEYS.wait, {
      variant: 'ghost',
      size: 'md',
      ...ACTION_SIZE,
      disabled: () => model.waitDisabled.value,
      onClick: model.onWait,
    });
  });
}
