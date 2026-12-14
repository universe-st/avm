import Phaser from 'phaser';
import { Branch, Column, Panel, Row, Spacer, Text } from '@phaser-mvvm/widgets/compose';
import type { Ref } from '@phaser-mvvm/core';
import { bindValue, type Widget } from '@phaser-mvvm/phaser';
import { buildDialoguePanel, buildStageHeader, type DialoguePanelModel } from './hud-kit';
import { BATTLE_HEAD_KEYS, UI_ICON_KEYS } from '../assets/keys';
import { iconButton } from './card-kit';
import { AVM_THEME } from '../theme/theme';
import { TOUCH } from '../theme/touch-layout';
import { BATTLE_LAYOUT } from '../battle/layout';

/** 「确认攻击」的红色高亮/发光。 */
const CONFIRM_RED = 0xff5c4d;

/**
 * 底部指令面板的高度上限（设计 px）。
 *
 * 旧版把面板钉死 350，内容只占约 240，下半截约 110px 一直是空的。现在面板**跟着内容走**、
 * 封顶 300：一行提示时 274，两行提示时正好 300，底部不再留死空间。
 *
 * 与战场布局的关系：`BATTLE_LAYOUT.bottomHeight`（360）= 24 上边距 + 面板 + 24 下边距，
 * 是 `planBattleLayout` 给战场留的底部预算；300 在这个预算之内（少 12px，战场不会压到面板上）。
 */
// 触屏把上侧留白归还给内容，仍保留 24 的底部手势边距；五键等分安全宽度。
export const BATTLE_PANEL_MAX_HEIGHT = TOUCH ? BATTLE_LAYOUT.bottomHeight - 24 : 300;
const ACTION_SIZE = TOUCH ? { width: 'fill' as const, height: TOUCH.action } : { width: 120 };

/** 提示列宽（设计 px）：面板内容宽 632 − 意志一行 144 − 间距 10。 */
const HINT_COLUMN_WIDTH = 478;

export interface BattleHudModel {
  /** 场景实例：攻击键的图标要染色（纯白烘焙的图标压在鎏金主按钮上看不清），得自己 `make.image`。 */
  readonly scene: Phaser.Scene;
  /** 顶栏右上角的短信息（行动数 / 敌方数量）。 */
  readonly turnLabel: Ref<string>;
  readonly playerLabel: Ref<string>;
  /** 玩家是否处于「防御中」：拆成独立徽标，不再拼进 `playerLabel`（拼进去会把「小白」按钮顶出面板）。 */
  readonly guarding: Ref<boolean>;
  readonly hintText: Ref<string>;
  readonly logText: Ref<string>;
  readonly attackLabel: Ref<string>;
  /** 已选中有效目标：攻击键变成红色发光的「确认攻击」。 */
  readonly confirming: Ref<boolean>;
  readonly moveLabel: Ref<string>;
  /** 非玩家回合/动画中：三个按钮都灰。 */
  readonly actionsDisabled: Ref<boolean>;
  /** 没有「解」/移动选择中/未选目标：只灰攻击。 */
  readonly attackDisabled: Ref<boolean>;
  /** 移动选择中：灰防御（移动按钮保留为「取消移动」）。 */
  readonly guardDisabled: Ref<boolean>;
  /** 意志圆点 / 上限；空字符串 = 不显示（第一场没有技能）。 */
  readonly willText: Ref<string>;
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
   * 留着只会露出三个灰按钮，破坏「过场对话」的观感。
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
    variant: () => (model.confirming.value ? 'secondary' : 'primary'),
    labelColor: () => (model.confirming.value ? CONFIRM_RED : null),
    glow: () => model.confirming.value && !model.reduced,
    glowColor: CONFIRM_RED,
    size: 'md',
    ...ACTION_SIZE,
    disabled: () => model.attackDisabled.value,
    onClick: model.onAttack,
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
        padding: TOUCH ? [6, 8, 6, 8] : 20,
        gap: TOUCH ? 4 : 8,
        variant: 'surface',
        alignSelf: 'center',
      },
      () => {
        Row({ width: 'fill', gap: 8, alignItems: 'center' }, () => {
          // 玩家名字 / 等级 / HP / 闪避：长度恒定，「防御中」不在这一行里。
          Text(() => model.playerLabel.value, { size: 'md', tone: 'primary' });
          // 「防御中」是状态、不是名字的一部分：单独一枚徽标，只在防御时占位。
          Panel(
            {
              padding: [2, 10, 2, 10],
              variant: 'surfaceAlt',
              radius: 999,
              border: true,
              blockPointer: false,
              visible: () => model.guarding.value,
            },
            () => {
              Text('防御中', { size: 'xs', tone: 'primary' });
            },
          );
          Spacer({ grow: 1 });
          iconButton('小白', BATTLE_HEAD_KEYS.xiaobai, {
            size: 'sm',
            width: 104,
            onClick: model.onCodex,
          });
        });
        // 提示与意志同一行：提示吃掉剩余宽度（最多两行），意志圆点靠右。
        Row({ width: 'fill', gap: 10, alignItems: 'start' }, () => {
          // 提示列给固定宽（面板内容宽 632 − 意志 144 − 间距 10 = 478）：只写 `grow: 1` 时
          // 自动宽的折行标签会按整行宽去折，长提示会把右边的意志圆点顶出面板。
          Column({ width: HINT_COLUMN_WIDTH }, () => {
            Text(() => model.hintText.value, {
              size: 'sm',
              tone: 'muted',
              wrap: true,
              maxLines: 2,
            });
          });
          Text(() => model.willText.value, { size: 'sm', tone: 'muted' });
        });
        Row({ width: 'fill', gap: TOUCH?.gap ?? 6, justifyContent: 'center' }, () => {
          buildAttackButton(model);
          iconButton(() => model.moveLabel.value, UI_ICON_KEYS.move, {
            size: 'md',
            ...ACTION_SIZE,
            disabled: () => model.actionsDisabled.value,
            onClick: model.onMove,
          });
          iconButton('防御', UI_ICON_KEYS.guard, {
            size: 'md',
            ...ACTION_SIZE,
            disabled: () => model.guardDisabled.value,
            onClick: model.onGuard,
          });
          iconButton('物品', UI_ICON_KEYS.item, {
            size: 'md',
            ...ACTION_SIZE,
            disabled: () => model.itemDisabled.value,
            onClick: model.onItem,
          });
          iconButton('待机', UI_ICON_KEYS.wait, {
            size: 'md',
            ...ACTION_SIZE,
            disabled: () => model.waitDisabled.value,
            onClick: model.onWait,
          });
        });
        Text(() => model.logText.value, {
          size: 'sm',
          tone: 'muted',
          wrap: true,
          maxLines: 3,
        });
      },
    );
  });
}
