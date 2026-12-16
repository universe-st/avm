import { TOUCH } from '../theme/touch-layout';
import { Button, Column, Image, Panel, Rect, Row, Spacer, Text } from '@phaser-mvvm/widgets/compose';
import { bindValue, currentUiScene } from '@phaser-mvvm/phaser';
import type { Ref } from '@phaser-mvvm/core';
import type { Length } from '@phaser-mvvm/layout';
import type { AttributeKey } from '../rpg/attributes';
import { RPG_UI_ASSET_KEYS } from '../assets/keys';
import type { RunStateV1 } from '../rpg/run-state';
import { CHIP_ITEM_ID, ITEM_DEFS, ITEM_ORDER, type ItemId } from '../rpg/items';
import { isNewItem, itemCount } from '../rpg/run-state';
import { AVM_THEME } from '../theme/theme';
import { CARD_TOKENS, cssColor, displayFontStyle } from '../theme/avm-tokens';
import { goldRule, progressBar } from './card-kit';
import { emotionsForSkill } from '../rpg/skills-upgrade';
import {
  attributeCards,
  characterSummary,
  itemRows,
  itemRoute,
  itemUseState,
  chipExchangeState,
  chipCount,
  moneyText,
  ITEM_ICON_KEYS,
  characterUiInfo,
  skillRows,
  heartRows,
  heartBonusLine,
  heartUnlockedCount,
  HEART_TOTAL_NODES,
  type SkillRow,
  type HeartBranchRow,
  type HeartNodeRow,
  type ItemFilter,
} from './rpg-menu-model';

/**
 * 角色 / 物品菜单的 Compose 页面。
 *
 * 只负责「长什么样 + 点哪里」；属性派生值在 `rpg-menu-model.ts`，RunState 在场景侧。
 * 两页共用顶部 tab；底部「返回 / 关闭」由 game-menu 的全局 footer 统一提供，
 * 页面里不再重复放返回键。
 *
 * 2026-12-12 美化（WP5）：生命 / 经验换成 card-kit 的真进度条（原来是 `█░` 字符块）；
 * 属性卡坐在 `surfaceAlt` 底衬上；物品页左列表右详情都落在底衬 / 竖向细金线两侧。
 */

export type RpgTab = 'character' | 'skills' | 'heart' | 'items';

/** 属性卡两列并排的宽度（设计 px）：菜单卡内容宽 616，扣掉 8 的列间距再对半分。 */
const STAT_PAIR_WIDTH = 304;
/**
 * 页签宽度：按**最终 4 个页签**（角色 / 技能 / 心图 / 物品）分配内容宽 616。
 *
 * 2026-12-16 任务 1 只上三个页签，但先按 4 个算宽度 —— 任务 3 加「心图」时不用再动版式，
 * 也不会出现 4×180 撑出 616 的横向溢出。
 */
const RPG_TAB_COUNT_MAX = 4;
const RPG_TAB_WIDTH = Math.floor(
  (616 - (TOUCH?.gap ?? 8) * (RPG_TAB_COUNT_MAX - 1)) / RPG_TAB_COUNT_MAX,
);

export interface RpgPageBase {
  readonly onGoTab: (tab: RpgTab) => void;
  readonly run: Ref<RunStateV1 | null>;
}

export interface CharacterPageModel extends RpgPageBase {
  readonly selectedCharacterId: Ref<string | null>;
  readonly tooltip: Ref<AttributeKey | null>;
  /** 属性说明里「详细规则」是否展开；切换属性 / 角色 / 页签时必须复位。 */
  readonly detail: Ref<boolean>;
  readonly onSelectCharacter: (id: string) => void;
  readonly onShowTooltip: (key: AttributeKey | null) => void;
  readonly onToggleDetail: (open: boolean) => void;
}

export interface ItemPageModel extends RpgPageBase {
  readonly selectedItemId: Ref<ItemId | null>;
  readonly filter: Ref<ItemFilter>;
  readonly notice: Ref<string>;
  readonly allowItemUse: boolean;
  /** 探索/准备阶段才允许兑换结算晶片；战斗 / 金殿只读。 */
  readonly allowExchange: boolean;
  readonly onSelectItem: (id: ItemId) => void;
  readonly onFilter: (filter: ItemFilter) => void;
  readonly onUseItem: (id: ItemId) => void;
  /** 兑换全部结算晶片 → 零钱（独立于 `onUseItem` 的 use 路径）。 */
  readonly onExchangeChips: () => void;
}

export interface HeartPageModel extends RpgPageBase {
  readonly selectedCharacterId: Ref<string | null>;
  readonly notice: Ref<string>;
  /** 探索/准备阶段才能点亮；战斗/金殿只读。 */
  readonly allowHeartUnlock: boolean;
  readonly onSelectCharacter: (id: string) => void;
  /** 点亮一个节点（扣对应品格碎片，即时刷新属性 / 消耗 / 状态）。 */
  readonly onUnlockHeartNode: (nodeId: string) => void;
}

export interface SkillPageModel extends RpgPageBase {
  readonly selectedCharacterId: Ref<string | null>;
  readonly notice: Ref<string>;
  /** 探索/准备阶段才能升级；战斗/金殿只读。 */
  readonly allowSkillUpgrade: boolean;
  readonly onSelectCharacter: (id: string) => void;
  readonly onUpgradeSkill: (skillId: string) => void;
}

function buildTabs(active: RpgTab, onGo: (tab: RpgTab) => void): void {
  Row({ width: 'fill', gap: TOUCH?.gap ?? 8, justifyContent: 'center' }, () => {
    Button('角色', {
      variant: active === 'character' ? 'primary' : 'secondary',
      size: 'sm',
      width: RPG_TAB_WIDTH,
      onClick: () => onGo('character'),
    });
    Button('技能', {
      variant: active === 'skills' ? 'primary' : 'secondary',
      size: 'sm',
      width: RPG_TAB_WIDTH,
      onClick: () => onGo('skills'),
    });
    Button('心图', {
      variant: active === 'heart' ? 'primary' : 'secondary',
      size: 'sm',
      width: RPG_TAB_WIDTH,
      onClick: () => onGo('heart'),
    });
    Button('物品', {
      variant: active === 'items' ? 'primary' : 'secondary',
      size: 'sm',
      width: RPG_TAB_WIDTH,
      onClick: () => onGo('items'),
    });
  });
}

/**
 * 生命 / 经验条：标签 + 数值一行，下面一条真进度条（card-kit 的 `progressBar`）。
 *
 * 生命用主题危险色、经验用鎏金（`tone: 'gold'`），轨道都是 `surfaceHover`。
 */
function progressLine(
  label: string,
  current: number,
  max: number,
  tone: 'danger' | 'gold',
  valueText: string,
): void {
  const ratio = max <= 0 ? 0 : Math.max(0, Math.min(1, current / max));
  Column({ width: 'fill', gap: 5 }, () => {
    Row({ width: 'fill', justifyContent: 'space-between' }, () => {
      Text(label, { size: 'xs', tone: 'muted' });
      Text(valueText, { size: 'sm', style: displayFontStyle(24, valueText) });
    });
    progressBar(
      ratio,
      tone === 'danger' ? { height: 12, fillColor: AVM_THEME.colors.danger } : { height: 12, tone: 'gold' },
    );
  });
}

/**
 * 一张属性卡：底衬（`surfaceAlt` 卡中卡）+ 一颗透明底的按钮。
 *
 * 说明窗开着的那张卡 = 鎏金（`primary`），其余是 `ghost`（只有 hover 底，不抢底衬的颜色）。
 */
function statCard(
  card: ReturnType<typeof attributeCards>[number],
  width: Length,
  accent: number,
  active: () => boolean,
  onOpen: () => void,
): void {
  Panel({ width, padding: 5, variant: 'surfaceAlt', radius: 8, blockPointer: false }, () => {
    const gain = card.growth > 0 ? `  +${card.growth}` : '';
    const button = Button(`${card.label}  ${card.value}${gain}  ⓘ`, {
      labelColor: () => (gain && !active() ? accent : null),
      // 满级「意识强度  7  +1  ⓘ」也为图标保留完整的 40px。
      padding: [0, gain ? 4 : 8],
      variant: () => (active() ? 'primary' : 'ghost'),
      size: 'md',
      width: 'fill',
      height: Math.max(62, TOUCH?.min ?? 0),
      onClick: onOpen,
    });
    const icon = button.scene.add.image(0, 0, card.iconKey).setOrigin(0).setDisplaySize(40, 40);
    button.setIcon(icon);
    bindValue(button, active, selected => icon.setTint(selected ? AVM_THEME.colors.onPrimary : accent));
  });
}

function buildCharacterBody(run: RunStateV1, characterId: string, model: CharacterPageModel): void {
  const character = run.party.find((entry) => entry.id === characterId);
  if (!character) return;
  const summary = characterSummary(run, character);
  const cards = attributeCards(run, character);

  Column({ width: 'fill', gap: 8 }, () => {
    const accent = summary.accent ?? CARD_TOKENS.gold;
    const ink = { color: cssColor(accent) };
    // 档案图与头像均在 core，档案图缺失时仍能显示原头像。
    const portrait = summary.portraitKey && currentUiScene().textures.exists(summary.portraitKey)
      ? summary.portraitKey : summary.avatarKey;
    Panel({ width: 'fill', direction: 'horizontal', padding: 0, gap: 12, variant: 'surfaceAlt', radius: 8, alignItems: 'center' }, () => {
      Column({ width: 224, gap: 0 }, () => {
        Image({ texture: portrait, width: 224, height: 280, fit: 'contain' });
        Rect({ width: 'fill', height: 4, color: accent });
      });
      Column({ width: 356, gap: 14 }, () => {
        Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
          Text(summary.name, { size: 'xl', style: displayFontStyle(48, summary.name) });
          Panel({ padding: [4, 14], radius: 20, variant: 'primary' }, () => {
            Text(`Lv.${summary.level}`, { style: { ...displayFontStyle(24), color: cssColor(AVM_THEME.colors.onPrimary) } });
          });
        });
        Row({ gap: 8, alignItems: 'center' }, () => {
          Rect({ width: 5, height: 22, color: accent });
          Text(summary.role, { size: 'sm', style: ink });
        });
        progressLine('生命', summary.hp, summary.maxHp, 'danger', `${summary.hp} / ${summary.maxHp}`);
        progressLine('经验', summary.expCurrent, summary.expNext, 'gold', `${summary.expCurrent} / ${summary.expNext}`);
      });
    });
    Row({ width: 'fill', gap: 8, alignItems: 'center' }, () => {
      for (const entry of run.party) {
        Button(() => characterUiInfo(entry.id).name, {
          variant: () => (model.selectedCharacterId.value === entry.id ? 'primary' : 'secondary'),
          size: 'sm',
          width: 150,
          onClick: () => model.onSelectCharacter(entry.id),
        });
      }
      Spacer({ grow: 1 });
      Text(`队伍 ${run.party.length}/4`, { size: 'xs', tone: 'muted' });
    });

    goldRule('fill');

    Row({ width: 'fill', justifyContent: 'space-between' }, () => {
      Text('属性 · 点击查看说明', { size: 'xs', tone: 'muted' });
      if (cards.some((card) => card.growth > 0)) Text('+ 本级成长', { size: 'xs', style: ink });
    });
    const hp = cards.find((card) => card.key === 'hp')!;
    statCard(hp, 'fill', accent, () => model.tooltip.value === 'hp', () =>
      model.onShowTooltip(model.tooltip.value === 'hp' ? null : 'hp'),
    );

    const rows: readonly (readonly [AttributeKey, AttributeKey])[] = [
      ['atk', 'defense'],
      ['dodge', 'crit'],
      ['spd', 'willpower'],
    ];
    for (const pair of rows) {
      Row({ width: 'fill', gap: 8 }, () => {
        for (const key of pair) {
          const card = cards.find((entry) => entry.key === key)!;
          statCard(card, STAT_PAIR_WIDTH, accent, () => model.tooltip.value === key, () =>
            model.onShowTooltip(model.tooltip.value === key ? null : key),
          );
        }
      });
    }

    Panel({ width: 'fill', variant: 'surfaceAlt', padding: [8, 14], gap: 4, radius: 8 }, () => {
      if (run.activeBuffs.length === 0) Text('持续效果：暂无', { size: 'sm', tone: 'muted' });
      for (const buff of run.activeBuffs) {
        Row({ width: 'fill', gap: 10, alignItems: 'center' }, () => {
          Image({ texture: ITEM_ICON_KEYS[buff.itemId], width: 38, height: 38, fit: 'contain' });
          Text(buff.name, { size: 'sm', tone: 'primary' });
          Text(`暴击 +${buff.critBonus}`, { size: 'sm', style: ink });
          Spacer({ grow: 1 });
          Text(`剩余 ${buff.battlesLeft} 场`, { size: 'sm' });
        });
      }
    });
  });

}


/** 当前选中角色的属性卡（说明窗跟着选中角色走，不跟某一份 body 走）。 */
function cardsForSelected(run: RunStateV1, model: CharacterPageModel): ReturnType<typeof attributeCards> {
  const id = model.selectedCharacterId.value ?? run.party[0]?.id;
  const character = run.party.find((entry) => entry.id === id) ?? run.party[0];
  return character ? attributeCards(run, character) : [];
}

export function buildCharacterPage(model: CharacterPageModel): void {
  Column({ width: 'fill', height: 'auto', gap: 8, alignItems: 'stretch' }, () => {
    buildTabs('character', model.onGoTab);
    const run = model.run.value;
    if (!run || run.party.length === 0) {
      Text('没有角色数据。', { size: 'sm', tone: 'muted' });
      return;
    }
    for (const character of run.party) {
      Column(
        { width: 'fill', visible: () => (model.selectedCharacterId.value ?? run.party[0]!.id) === character.id },
        () => buildCharacterBody(run, character.id, model),
      );
    }

    // 说明窗（2026-12-05 邮件 234）：去掉「关闭说明」按钮，点说明窗以外的任意处收起。
    // 顺序很关键：全页不可见点击层在说明窗**之前**（下面），说明窗在最后（上面）。
    // 点任意处 → 命中点击层 → 收起；点说明窗本身 → 命中说明窗，不会穿透到点击层。
    Panel(
      {
        position: 'absolute',
        width: 'fill',
        height: 'fill',
        variant: 'plain',
        border: false,
        visible: () => model.tooltip.value !== null,
        onPointerEvent: () => {
          model.onShowTooltip(null);
          return true;
        },
      },
      () => {},
    );

    // 说明窗顶部一条 2px 金线（和卡头下面那道同款），把浮层和底下的属性卡分开。
    //
    // C02：默认只讲玩家能理解的实际影响 + 真实当前值/派生率；准确公式收进可展开的
    // 「详细规则」。开关是普通 Button（Tab 可聚焦、Enter 可展开，触屏热区走主题 sm 高度），
    // 点它不会穿透到下面的全页点击层，所以说明窗保持打开。
    Panel(
      {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        padding: [0, 14, 14, 14],
        gap: 4,
        variant: 'surfaceAlt',
        visible: () => model.tooltip.value !== null,
      },
      () => {
        Rect({ width: 'fill', height: CARD_TOKENS.ruleThickness, color: CARD_TOKENS.gold });
        Text(() => {
          const key = model.tooltip.value;
          return key ? cardsForSelected(run, model).find((card) => card.key === key)?.label ?? '属性说明' : '';
        }, { size: 'md', tone: 'primary', margin: { top: 8 } });
        Text(() => {
          const key = model.tooltip.value;
          return key ? cardsForSelected(run, model).find((card) => card.key === key)?.effect ?? '' : '';
        }, { size: 'sm', wrap: true, maxLines: 2, width: 'fill' });
        Text(() => {
          const key = model.tooltip.value;
          return key ? cardsForSelected(run, model).find((card) => card.key === key)?.current ?? '' : '';
        }, { size: 'sm', wrap: true, maxLines: 2, width: 'fill' });
        Row({ width: 'fill', gap: 10, alignItems: 'center' }, () => {
          Button(() => (model.detail.value ? '收起详细规则' : '展开详细规则'), {
            variant: 'secondary',
            size: 'sm',
            width: 240,
            labelAlign: 'left',
            onClick: () => model.onToggleDetail(!model.detail.value),
          });
          Spacer({ grow: 1 });
        });
        Text(() => {
          const key = model.tooltip.value;
          return key ? (cardsForSelected(run, model).find((card) => card.key === key)?.detail ?? []).join('\n') : '';
        }, {
          size: 'xs',
          tone: 'muted',
          wrap: true,
          width: 'fill',
          visible: () => model.detail.value,
        });
        Text('点说明窗外收起', { size: 'xs', tone: 'muted', align: 'right' });
      },
    );
  });
}

function itemRow(
  row: ReturnType<typeof itemRows>[number],
  selected: () => boolean,
  onPick: () => void,
  getRun: () => RunStateV1 | null,
  visible: () => boolean,
): void {
  const button = Button(() => {
    const current = getRun();
    const badge = current && isNewItem(current, row.id) ? '  · 新' : '';
    return `${row.def.name}\n×${current ? itemCount(current, row.id) : 0}${badge}`;
  }, {
    visible,
    // 列表坐在底衬上：未选中 = 透明底（只有 hover 底），选中 = 鎏金。
    variant: () => (selected() ? 'primary' : 'ghost'),
    size: 'sm',
    width: 'fill',
    height: Math.max(60, TOUCH?.min ?? 0),
    labelAlign: 'left',
    padding: [4, 10, 4, 8],
    onClick: onPick,
  });
  // Button 的 icon 会按内容高度自动缩放；显式给一个 38×38 的 GameObject，
  // 保证四个道具在列表里的图标框完全一致（透明留白不参与视觉尺寸）。
  const iconKey = RPG_UI_ASSET_KEYS.itemTile[row.id as keyof typeof RPG_UI_ASSET_KEYS.itemTile] ?? row.iconKey;
  const icon = button.scene.add.image(0, 0, iconKey).setOrigin(0, 0).setDisplaySize(38, 38);
  button.setIcon(icon);
  // Button 按「图标 + 文本」整体居中，短名字会让图标右移；固定 label 宽度，
  // 让四个图标从同一个 x 开始。
  // 130 时「梦域结算晶片」会被切掉一个字（实测截图）；150 仍装得下图标 + 两行文本。
  button.label.setFixedSize(150, 0);
}

function itemDetail(id: ItemId, model: ItemPageModel): void {
  const def = ITEM_DEFS[id];
  Column({ width: 'fill', height: 'fill', gap: 6, alignItems: 'stretch' }, () => {
    // 图标底衬：居中一块 `surfaceAlt` 卡中卡（不用 alignSelf：grow 列里的 fill 基准会跑偏）。
    Row({ width: 'fill', justifyContent: 'center' }, () => {
      Panel({ width: 96, height: 96, padding: 6, variant: 'surfaceAlt', radius: 8 }, () => {
        Image({ texture: ITEM_ICON_KEYS[id], width: 'fill', height: 'fill', fit: 'contain' });
      });
    });
    Row({ width: 'fill', gap: 8, alignItems: 'center', justifyContent: 'center' }, () => {
      Text(def.name, { size: 'lg', maxLines: 1, ellipsis: true });
      Text(def.kind === 'story' ? '剧情' : def.kind === 'exchange' ? '兑换' : '消耗', {
        size: 'xs',
        tone: 'primary',
      });
    });
    Text(() => {
      const current = model.run.value;
      return `${def.useLabel} · 持有 ×${current ? itemCount(current, id) : 0}`;
    }, { size: 'xs', tone: 'muted', align: 'center' });
    Text(def.desc, { size: 'sm', tone: 'muted', maxLines: 4, width: 'fill' });
    goldRule('fill');
    Text(itemRoute(id), { size: 'xs', tone: 'primary', width: 'fill', wrap: true });
    Text(def.lore, { size: 'sm', tone: 'muted', maxLines: 4, width: 'fill' });
    Spacer({ grow: 1 });
    if (id === CHIP_ITEM_ID) {
      /**
       * 结算晶片走**独立的兑换动作**：它不是战斗消耗品，也不能借 `planFieldUse`
       * 那条探索 buff 链（DESIGN-GROWTH §4.3）。按钮文案与不可用原因都来自
       * `chipExchangeState()`，与场景侧的 `FieldBag.exchangeChips()` 同一口径。
       */
      Button('兑换为零钱', {
        variant: 'primary',
        size: 'md',
        width: 'fill',
        disabled: () => !chipExchangeState(model.run.value, model.allowExchange).enabled,
        onClick: () => model.onExchangeChips(),
      });
      Text(() => chipExchangeState(model.run.value, model.allowExchange).reason, {
        size: 'xs',
        tone: 'muted',
        align: 'center',
      });
    } else {
      Button(() => (id === 'phone' ? '查看' : def.useLabel), {
        variant: 'primary',
        size: 'md',
        width: 'fill',
        disabled: () => !itemUseState(model.run.value, id, model.allowItemUse).enabled,
        onClick: () => model.onUseItem(id),
      });
      Text(() => {
        const state = itemUseState(model.run.value, id, model.allowItemUse);
        return state.enabled ? '' : state.reason;
      }, {
        size: 'xs',
        tone: 'muted',
        align: 'center',
      });
    }
  });
}

/**
 * 物品页版式（设计 px）：菜单卡 660 宽、正文左右各 22 → 内容 616。
 *
 * 右列必须给**定宽**：布局引擎里 `grow` 列（自动宽）下面的 `width: 'fill'` 会回退到祖父的内容盒
 * （实测详情里的居中元素整体右移、按钮压到卡片右沿），定宽就没有这个歧义。
 */
const ITEM_CONTENT_WIDTH = 616;
const FILTER_WIDTH = Math.max(64, TOUCH?.min ?? 0);
const FILTER_GAP = TOUCH?.gap ?? 4;
const ITEM_LIST_WIDTH = Math.max(236, 16 + 3 * FILTER_WIDTH + 2 * FILTER_GAP);
const ITEM_COLUMN_GAP = 12;
const ITEM_RULE_WIDTH = 1;
const ITEM_DETAIL_WIDTH =
  ITEM_CONTENT_WIDTH - ITEM_LIST_WIDTH - ITEM_COLUMN_GAP * 2 - ITEM_RULE_WIDTH;

export function buildItemPage(model: ItemPageModel): void {
  Column({ width: 'fill', height: 'auto', gap: TOUCH?.gap ?? 8, alignItems: 'stretch' }, () => {
    buildTabs('items', model.onGoTab);
    // 零钱与结算晶片是「本周目的钱」：物品页顶部固定给一行，兑换前后立刻可见。
    Row({ width: 'fill', gap: 12, justifyContent: 'space-between', alignItems: 'center' }, () => {
      Text(() => moneyText(model.run.value), { size: 'sm', tone: 'primary' });
      Text(() => `结算晶片 ×${chipCount(model.run.value)}`, { size: 'xs', tone: 'muted' });
    });
    Row({ width: 'fill', height: 570, gap: ITEM_COLUMN_GAP, alignItems: 'stretch' }, () => {
      // 左：筛选 + 列表，坐在一块底衬上。
      Panel(
        {
          width: ITEM_LIST_WIDTH,
          height: 'fill',
          padding: 8,
          gap: TOUCH?.gap ?? 6,
          variant: 'surfaceAlt',
          radius: 8,
          blockPointer: false,
        },
        () => {
          Row({ width: 'fill', gap: FILTER_GAP, alignItems: 'center', justifyContent: 'center' }, () => {
            const filters: readonly [ItemFilter, string][] = [
              ['all', '全部'],
              ['story', '剧情'],
              ['consumable', '消耗'],
            ];
            for (const [key, label] of filters) {
              Button(label, {
                variant: () => (model.filter.value === key ? 'primary' : 'secondary'),
                size: 'sm',
                width: FILTER_WIDTH,
                onClick: () => model.onFilter(key),
              });
            }
          });
          const run = model.run.value;
          if (!run) {
            Text('没有物品数据。', { size: 'sm', tone: 'muted' });
            return;
          }
          // 菜单内只会消耗。保持按钮实例，筛选或用尽时折叠行并退出键盘导航。
          for (const row of itemRows(run, 'all')) {
            itemRow(
              row,
              () => model.selectedItemId.value === row.id,
              () => model.onSelectItem(row.id),
              () => model.run.value,
              () => !!model.run.value && itemCount(model.run.value, row.id) > 0 &&
                (model.filter.value === 'all' || model.filter.value === row.def.kind),
            );
          }
        },
      );
      // 中缝：一条竖向细金线（比卡头那道 2px 全宽金线轻一档）。
      Rect({ width: ITEM_RULE_WIDTH, height: 'fill', color: CARD_TOKENS.gold, alpha: 0.35 });
      // 右：详情。
      Column({ width: ITEM_DETAIL_WIDTH, height: 'fill', gap: 3 }, () => {
        const run = model.run.value;
        if (!run) {
          Text('没有物品数据。', { size: 'sm', tone: 'muted' });
          return;
        }
        for (const id of ITEM_ORDER) {
          Column(
            { width: 'fill', height: 'fill', visible: () => model.selectedItemId.value === id },
            () => itemDetail(id, model),
          );
        }
        Text('这个分类暂时没有物品。', {
          visible: () => model.selectedItemId.value === null, size: 'sm', tone: 'muted', width: 'fill', wrap: true,
        });
      });
    });
    Text(() => model.notice.value, {
      size: 'sm', tone: 'primary', align: 'center', wrap: true, maxLines: 2, width: 'fill', height: 60,
    });
  });
}

/* ------------------------------------------------------------------ *
 * 技能页（任务 1）
 * ------------------------------------------------------------------ */

/** 每次读取都从当前 RunState 重算：升级写回后等级/消耗/按钮会立刻跟着变。 */
function skillRowOf(model: SkillPageModel, characterId: string, skillId: string): SkillRow | null {
  const run = model.run.value;
  if (!run) return null;
  const character = run.party.find((entry) => entry.id === characterId);
  if (!character) return null;
  return skillRows(run, character).find((row) => row.id === skillId) ?? null;
}

function skillCard(characterId: string, initial: SkillRow, model: SkillPageModel): void {
  const row = (): SkillRow => skillRowOf(model, characterId, initial.id) ?? initial;
  const accent = CARD_TOKENS.gold;
  Panel(
    { width: 'fill', variant: 'surfaceAlt', radius: 8, padding: [10, 14], gap: 6, blockPointer: false },
    () => {
      Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
        Row({ gap: 8, alignItems: 'center' }, () => {
          Rect({ width: 5, height: 22, color: accent });
          Text(() => row().name, { size: 'md', tone: 'primary' });
          Text(() => `Lv.${row().level}`, { size: 'sm', style: displayFontStyle(24) });
          // 不可升级（普通攻击）不写「/ 5」：那会暗示它也能往上升。
          Text(() => (row().upgradable ? `/ ${row().maxLevel}` : ''), { size: 'xs', tone: 'muted' });
        });
        Text(() => row().emissionText, { size: 'xs', tone: 'muted', maxLines: 1 });
      });
      Text(
        () => (row().nextPowerText ? `${row().powerText}　→　${row().nextPowerText}` : row().powerText),
        { size: 'sm', width: 'fill' },
      );
      // 逐情绪一行：`欢欣的残片 1/1`；碎片不足的那项走危险色。
      Row({ width: 'fill', gap: 14, alignItems: 'center' }, () => {
        for (const emotion of emotionsForSkill(initial.id)) {
          Text(
            () => {
              const cost = row().costs.find((entry) => entry.emotion === emotion);
              return cost ? `${cost.name} ${cost.have}/${cost.need}` : '';
            },
            {
              size: 'xs',
              tone: () => {
                const cost = row().costs.find((entry) => entry.emotion === emotion);
                if (!cost) return 'muted';
                return cost.met ? 'primary' : 'danger';
              },
            },
          );
        }
      });
      Row({ width: 'fill', gap: 12, alignItems: 'center' }, () => {
        Button('升级', {
          variant: 'primary',
          size: 'sm',
          width: 180,
          // 不可升级的技能（普通攻击）不放按钮，只留右侧原因——灰按钮看着像可点。
          visible: () => row().upgradable,
          disabled: () => !model.allowSkillUpgrade || !row().canUpgrade,
          onClick: () => model.onUpgradeSkill(initial.id),
        });
        Text(() => {
          const current = row();
          // 「不可升级」优先于只读提示：普通攻击在战斗里也不是「等回探索就能升」。
          if (!current.upgradable) return current.reason || '不可升级';
          if (!model.allowSkillUpgrade) return '探索 / 准备阶段才能升级';
          if (current.canUpgrade) return '';
          if (current.reason) return current.reason;
          return '不可升级';
        }, { size: 'xs', tone: 'muted', wrap: true, maxLines: 2, width: 'fill' });
      });
    },
  );
}

export function buildSkillPage(model: SkillPageModel): void {
  Column({ width: 'fill', height: 'auto', gap: TOUCH?.gap ?? 8, alignItems: 'stretch' }, () => {
    buildTabs('skills', model.onGoTab);
    const run = model.run.value;
    if (!run || run.party.length === 0) {
      Text('没有角色数据。', { size: 'sm', tone: 'muted' });
      return;
    }
    if (run.party.length > 1) {
      Row({ width: 'fill', gap: 8, alignItems: 'center' }, () => {
        for (const entry of run.party) {
          Button(() => characterUiInfo(entry.id).name, {
            variant: () => (model.selectedCharacterId.value === entry.id ? 'primary' : 'secondary'),
            size: 'sm',
            width: 150,
            onClick: () => model.onSelectCharacter(entry.id),
          });
        }
        Spacer({ grow: 1 });
        Text(`队伍 ${run.party.length}/4`, { size: 'xs', tone: 'muted' });
      });
    }
    Text(() => (model.allowSkillUpgrade
      ? '情绪碎片升级技能 · 每级威力 +10%，上限 Lv.5'
      : '战斗中只读 · 回探索或准备阶段才能升级'), { size: 'xs', tone: 'muted' });

    for (const character of run.party) {
      Column(
        {
          width: 'fill',
          gap: TOUCH?.gap ?? 8,
          visible: () => (model.selectedCharacterId.value ?? run.party[0]!.id) === character.id,
        },
        () => {
          for (const entry of skillRows(run, character)) skillCard(character.id, entry, model);
        },
      );
    }

    Text(() => model.notice.value, {
      size: 'sm', tone: 'primary', align: 'center', wrap: true, maxLines: 2, width: 'fill', height: 60,
    });
  });
}

/* ------------------------------------------------------------------ *
 * 心图页（任务 3）
 * ------------------------------------------------------------------ */

/** 心图页版式（设计 px）：菜单内容宽 616，分支卡内左右各 12，四个节点均分。 */
const HEART_CONTENT_WIDTH = 616;
const HEART_PANEL_PADDING_X = 12;
const HEART_NODE_GAP = 6;
const HEART_NODE_WIDTH = Math.floor(
  (HEART_CONTENT_WIDTH - HEART_PANEL_PADDING_X * 2 - HEART_NODE_GAP * 3) / 4,
);
/** 节点按钮统一高：三行小字（档位+加成 / 碎片名 / 持有·状态）在任何状态都装得下。 */
const HEART_NODE_HEIGHT = 84;

/**
 * 心图页只在「菜单打开 — 点亮 — 再渲染」之间读 RunState。
 *
 * 每帧有 28 个节点 × 多段文案要重算，所以按 `(角色, RunState 引用)` 记忆一份分支行；
 * 点亮后 `run.value` 换了新引用，缓存自动失效，属性 / 消耗 / 状态当帧刷新。
 */
function heartRowsMemo(model: HeartPageModel): (characterId: string) => HeartBranchRow[] {
  const cache = new Map<string, { run: RunStateV1; rows: HeartBranchRow[] }>();
  return (characterId) => {
    const run = model.run.value;
    if (!run) return [];
    const hit = cache.get(characterId);
    if (hit && hit.run === run) return hit.rows;
    const rows = heartRows(run, characterId);
    cache.set(characterId, { run, rows });
    return rows;
  };
}

function heartNodeOf(
  rowsFor: (characterId: string) => HeartBranchRow[],
  characterId: string,
  nodeId: string,
): HeartNodeRow | null {
  for (const branch of rowsFor(characterId)) {
    const hit = branch.nodes.find((node) => node.id === nodeId);
    if (hit) return hit;
  }
  return null;
}

/** 一个节点按钮：档位 + 加成 / 消耗碎片 / 持有·状态；可点亮时是金色可点。 */
function heartNodeButton(
  characterId: string,
  initial: HeartNodeRow,
  rowsFor: (characterId: string) => HeartBranchRow[],
  model: HeartPageModel,
): void {
  const current = (): HeartNodeRow =>
    heartNodeOf(rowsFor, characterId, initial.id) ?? initial;
  Button(() => {
    const row = current();
    const head = `${row.tierName} ${row.bonusText}`;
    const mid = row.unlocked ? '已点亮' : row.fragmentName;
    const tail = row.unlocked ? '加成已生效' : `${row.have}/${row.need} · ${row.statusText}`;
    return `${head}\n${mid}\n${tail}`;
  }, {
    // 已点亮 = 常驻（secondary，不再可点）；可点亮 = 金色（唯一可点的状态）；其余 = ghost 灰。
    variant: () => {
      const row = current();
      if (row.unlocked) return 'secondary';
      return row.available && row.canUnlock ? 'primary' : 'ghost';
    },
    size: 'sm',
    width: HEART_NODE_WIDTH,
    height: HEART_NODE_HEIGHT,
    disabled: () => !model.allowHeartUnlock || !current().canUnlock,
    onClick: () => model.onUnlockHeartNode(initial.id),
  });
}

/** 一条分支：品格 + 属性总加成 + 进度，下面四个节点。 */
function heartBranchPanel(
  characterId: string,
  initial: HeartBranchRow,
  rowsFor: (characterId: string) => HeartBranchRow[],
  model: HeartPageModel,
): void {
  const current = (): HeartBranchRow =>
    rowsFor(characterId).find((row) => row.virtue === initial.virtue) ?? initial;
  const grantName = initial.nodes.find((node) => node.grantSkillName)?.grantSkillName ?? null;
  Panel(
    {
      width: 'fill',
      variant: 'surfaceAlt',
      radius: 8,
      padding: [8, HEART_PANEL_PADDING_X],
      gap: 6,
      blockPointer: false,
    },
    () => {
      Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
        Row({ gap: 8, alignItems: 'center' }, () => {
          Rect({ width: 5, height: 22, color: CARD_TOKENS.gold });
          Text(() => current().name, { size: 'md', tone: 'primary' });
          Text(() => current().bonusText, { size: 'sm', style: displayFontStyle(24) });
          if (grantName) {
            Text(`瑰宝解锁「${grantName}」`, { size: 'xs', tone: 'primary', maxLines: 1 });
          }
        });
        Text(() => current().progressText, { size: 'xs', tone: 'muted' });
      });
      Row({ width: 'fill', gap: HEART_NODE_GAP }, () => {
        for (const node of initial.nodes) heartNodeButton(characterId, node, rowsFor, model);
      });
    },
  );
}

export function buildHeartPage(model: HeartPageModel): void {
  Column({ width: 'fill', height: 'auto', gap: TOUCH?.gap ?? 8, alignItems: 'stretch' }, () => {
    buildTabs('heart', model.onGoTab);
    const run = model.run.value;
    if (!run || run.party.length === 0) {
      Text('没有角色数据。', { size: 'sm', tone: 'muted' });
      return;
    }
    const leader = run.party[0]!;
    const characterId = (): string => model.selectedCharacterId.value ?? leader.id;
    const rowsFor = heartRowsMemo(model);

    Row({ width: 'fill', gap: 10, justifyContent: 'space-between', alignItems: 'start' }, () => {
      // 全点亮时这一行会很长（七条属性都 >0）：给两行，别让 maxLines:1 把它截成「心图加成 ·」。
      Text(() => heartBonusLine(model.run.value, characterId()), {
        size: 'xs',
        tone: 'primary',
        maxLines: 2,
        width: 452,
      });
      Text(
        () => `已点亮 ${heartUnlockedCount(model.run.value, characterId())} / ${HEART_TOTAL_NODES}`,
        { size: 'xs', tone: 'muted' },
      );
    });
    Text(
      () => (model.allowHeartUnlock
        ? '品格碎片点亮节点 · 加成直接进入战斗，并同步角色页属性'
        : '战斗中只读 · 回探索或准备阶段才能点亮'),
      { size: 'xs', tone: 'muted', width: 'fill', maxLines: 1 },
    );

    if (run.party.length > 1) {
      Row({ width: 'fill', gap: 8, alignItems: 'center' }, () => {
        for (const entry of run.party) {
          Button(() => characterUiInfo(entry.id).name, {
            variant: () => (model.selectedCharacterId.value === entry.id ? 'primary' : 'secondary'),
            size: 'sm',
            width: 150,
            onClick: () => model.onSelectCharacter(entry.id),
          });
        }
        Spacer({ grow: 1 });
        Text(`队伍 ${run.party.length}/4`, { size: 'xs', tone: 'muted' });
      });
    }

    for (const character of run.party) {
      Column(
        {
          width: 'fill',
          gap: TOUCH?.gap ?? 8,
          visible: () => (model.selectedCharacterId.value ?? leader.id) === character.id,
        },
        () => {
          for (const branch of rowsFor(character.id)) {
            heartBranchPanel(character.id, branch, rowsFor, model);
          }
        },
      );
    }

    Text(() => model.notice.value, {
      size: 'sm', tone: 'primary', align: 'center', wrap: true, maxLines: 2, width: 'fill', height: 40,
    });
  });
}
