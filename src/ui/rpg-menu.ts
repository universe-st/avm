import { TOUCH } from '../theme/touch-layout';
import type { MenuAnchors } from './menu-guide';
import { Absolute, Button, Column, Image, Panel, Rect, Row, Scroll, Spacer, Text } from '@phaser-mvvm/widgets/compose';
import { WIDGET_EVENTS, bindValue, currentUiScene } from '@phaser-mvvm/phaser';
import { ref, type Ref } from '@phaser-mvvm/core';
import type Phaser from 'phaser';
import type { Length } from '@phaser-mvvm/layout';
import type { AttributeKey } from '../rpg/attributes';
import { GROWTH_UI_ASSET_KEYS, RPG_UI_ASSET_KEYS, UI_ICON_KEYS } from '../assets/keys';
import type { RunStateV1 } from '../rpg/run-state';
import {
  CHIP_EXCHANGE_VALUE,
  CHIP_ITEM_ID,
  ITEM_DEFS,
  ITEM_ORDER,
  buffBonusText,
  type ItemId,
} from '../rpg/items';
import { isNewItem, itemCount } from '../rpg/run-state';
import { AVM_THEME } from '../theme/theme';
import { CARD_TOKENS, cssColor, displayFontStyle } from '../theme/avm-tokens';
import { CHIP_GEM_COLOR } from '../theme/fragment-colors';
import { audioDirector } from '../audio/audio-director';
import { goldRule, progressBar } from './card-kit';
import {
  HEART_CORE_SIZE,
  HEART_LABEL_BOX,
  HEART_LINK_PAINT,
  HEART_MAP_CANVAS,
  HEART_MAP_CENTER,
  HEART_NODE_HIT_SIZE,
  HEART_STARS,
  HEART_TIER_COUNT,
  HEART_TIER_RADII,
  defaultHeartNodeId,
  heartLinkStyle,
  heartMapLayout,
  heartNodeDiameter,
  heartNodeIconRect,
  heartNodePoint,
  heartNodeSelection,
  heartNodeVisualState,
  type HeartBranchLayout,
  type HeartNodeSelection,
  type HeartNodeVisualState,
} from './heart-map-view';
import { emotionsForSkill } from '../rpg/skills-upgrade';
import {
  attributeCards,
  characterSummary,
  itemRows,
  itemRoute,
  itemUseState,
  chipExchangeState,
  chipExchangePreview,
  chipCount,
  moneyAmountText,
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
  readonly anchors: MenuAnchors;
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
  /** 探索/准备阶段才允许兑换识能碎屑；战斗 / 金殿只读。 */
  readonly allowExchange: boolean;
  readonly onSelectItem: (id: ItemId) => void;
  readonly onFilter: (filter: ItemFilter) => void;
  readonly onUseItem: (id: ItemId) => void;
  /** 兑换全部识能碎屑 → 零钱（独立于 `onUseItem` 的 use 路径）。 */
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
  register?: (button: ReturnType<typeof Button>) => void,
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
    register?.(button);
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
      button => model.anchors.set(`hp:${characterId}`, button),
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
          Text(buffBonusText(buff), { size: 'sm', style: ink });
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
          const detail = Button(() => (model.detail.value ? '收起详细规则' : '展开详细规则'), {
            variant: 'secondary',
            size: 'sm',
            width: 240,
            labelAlign: 'left',
            onClick: () => model.onToggleDetail(!model.detail.value),
          });
          model.anchors.set('detail', detail);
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
): ReturnType<typeof Button> {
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
  // 识能碎屑与详情页同一枚宝石、同一个金色（列表/详情不能一金一白）。
  if (row.tint !== undefined) icon.setTint(row.tint);
  button.setIcon(icon);
  // Button 按「图标 + 文本」整体居中，短名字会让图标右移；固定 label 宽度，
  // 让四个图标从同一个 x 开始。
  // 150 仍装得下图标 + 两行文本。
  button.label.setFixedSize(150, 0);
  return button;
}

function itemDetail(id: ItemId, model: ItemPageModel): void {
  const def = ITEM_DEFS[id];
  Column({ width: 'fill', height: 'fill', gap: 6, alignItems: 'stretch' }, () => {
    // 图标底衬：居中一块 `surfaceAlt` 卡中卡（不用 alignSelf：grow 列里的 fill 基准会跑偏）。
    Row({ width: 'fill', justifyContent: 'center' }, () => {
      Panel({ width: 96, height: 96, padding: 6, variant: 'surfaceAlt', radius: 8 }, () => {
        const icon = Image({ texture: ITEM_ICON_KEYS[id], width: 'fill', height: 'fill', fit: 'contain' });
        // 识能碎屑走碎屑金，与掉落块 / 列表行保持同一个色。
        if (id === CHIP_ITEM_ID) icon.image.setTint(CHIP_GEM_COLOR);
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
       * 识能碎屑走**独立的兑换动作**：它不是战斗消耗品，也不能借 `planFieldUse`
       * 那条探索 buff 链（DESIGN-GROWTH §4.3）。按钮文案与不可用原因都来自
       * `chipExchangeState()`，与场景侧的 `FieldBag.exchangeChips()` 同一口径。
       */
      // 兑换预览：1 枚 = 5 零钱，先把「现在能换多少」写在按钮上面。
      Text(
        () => {
          const preview = chipExchangePreview(model.run.value);
          return preview.chips > 0 ? `${preview.text} · 1 枚 = ¥${CHIP_EXCHANGE_VALUE}` : preview.text;
        },
        { size: 'xs', tone: 'primary', align: 'center', width: 'fill' },
      );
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
/** 物品页左列总高（与右列详情、中缝拉齐）。 */
const ITEM_LIST_HEIGHT = 570;
/**
 * 列表滚动视口高度 = 左列总高 − 上下内边距 − 筛选行 − 与列表的间距。
 *
 * 七个物品（手机 / 辣条 / 麦乐鸡 / 可乐 / 馒头 / 面粉 / 碎屑）在触屏行的最小高度下
 * 会比 570 高，必须滚动；桌面七行仍能一屏放下。
 */
const ITEM_LIST_VIEWPORT_HEIGHT =
  ITEM_LIST_HEIGHT - 16 - AVM_THEME.controlHeight.sm - (TOUCH?.gap ?? 6);
const ITEM_COLUMN_GAP = 12;
const ITEM_RULE_WIDTH = 1;
const ITEM_DETAIL_WIDTH =
  ITEM_CONTENT_WIDTH - ITEM_LIST_WIDTH - ITEM_COLUMN_GAP * 2 - ITEM_RULE_WIDTH;

export function buildItemPage(model: ItemPageModel): void {
  Column({ width: 'fill', height: 'auto', gap: TOUCH?.gap ?? 8, alignItems: 'stretch' }, () => {
    buildTabs('items', model.onGoTab);
    // 零钱与识能碎屑是「本周目的钱」：顶部一条带底衬的「钱袋条」，兑换前后立刻可见。
    // 左 = 零钱（菱形核心图标 + 大字），右 = 识能碎屑（碎片宝石 + 金标），中间留白。
    Panel(
      {
        width: 'fill',
        direction: 'horizontal',
        alignItems: 'center',
        gap: 12,
        padding: [8, 14],
        variant: 'surfaceAlt',
        radius: 8,
        blockPointer: false,
      },
      () => {
        const moneyIcon = Image({ texture: UI_ICON_KEYS.crit, width: 30, height: 30 });
        moneyIcon.image.setTint(CARD_TOKENS.gold);
        Column({ gap: 0 }, () => {
          Text('零钱', { size: 'xs', tone: 'muted' });
          Text(() => moneyAmountText(model.run.value), { size: 'md', tone: 'primary' });
        });
        Spacer({ grow: 1 });
        const chipIcon = Image({ texture: GROWTH_UI_ASSET_KEYS.fragmentGem, width: 26, height: 26 });
        chipIcon.image.setTint(CHIP_GEM_COLOR);
        Column({ gap: 0, alignItems: 'end' }, () => {
          Text(ITEM_DEFS[CHIP_ITEM_ID].name, { size: 'xs', tone: 'muted' });
          Text(() => `×${chipCount(model.run.value)}`, { size: 'md', style: displayFontStyle(24) });
        });
      },
    );
    Row({ width: 'fill', height: ITEM_LIST_HEIGHT, gap: ITEM_COLUMN_GAP, alignItems: 'stretch' }, () => {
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
          // 七个物品在触屏行高下超过左列高度：列表放进滚动视口，筛选行保持固定。
          Scroll({ width: 'fill', height: ITEM_LIST_VIEWPORT_HEIGHT }, () => {
            Column({ width: 'fill', gap: TOUCH?.gap ?? 6 }, () => {
              // 菜单内只会消耗。保持按钮实例，筛选或用尽时折叠行并退出键盘导航。
              for (const row of itemRows(run, 'all')) {
                const button = itemRow(
                  row,
                  () => model.selectedItemId.value === row.id,
                  () => model.onSelectItem(row.id),
                  () => model.run.value,
                  () => !!model.run.value && itemCount(model.run.value, row.id) > 0 &&
                    (model.filter.value === 'all' || model.filter.value === row.def.kind),
                );
                model.anchors.set(`item:${row.id}`, button);
              }
            });
          });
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
    { width: 'fill', variant: 'surfaceAlt', radius: 8, padding: [12, 14], gap: 8, blockPointer: false },
    () => {
      // 纹章 + 文本两栏：图标进圆形底衬，右侧是名称 / 刻痕 / 描述 / 威力。
      const level = Row({ width: 'fill', gap: 12, alignItems: 'center' }, () => {
        // 圆形纹章底衬：底色取 surface（比卡片高一档），图标按主题鎏金染色。
        Panel(
          { width: 62, height: 62, radius: 31, variant: 'surface', padding: 7, border: true, blockPointer: false },
          () => {
            const icon = Image({ texture: row().iconKey, width: 'fill', height: 'fill', fit: 'contain' });
            // `icon_pofu` 本身就是鎏金成品图，再乘一层金会发暗，所以只染纯白线稿。
            if (row().iconKey !== GROWTH_UI_ASSET_KEYS.pofu) icon.image.setTint(accent);
          },
        );
        Column({ width: 'fill', gap: 4 }, () => {
          Row({ width: 'fill', gap: 8, alignItems: 'center' }, () => {
            Rect({ width: 5, height: 22, color: accent });
            Text(() => row().name, { size: 'md', tone: 'primary' });
            Text(() => `Lv.${row().level}`, { size: 'sm', style: displayFontStyle(24) });
            // 不可升级不写「/ 5」（那会暗示它也能往上升）：破釜突刺标心图出处，普通攻击靠底部「不可升级」。
            Text(() => (row().upgradable ? `/ ${row().maxLevel}` : (row().unlockNote ?? '')), {
              size: 'xs',
              tone: 'muted',
            });
            Spacer({ grow: 1 });
            Text(() => row().emissionText, { size: 'xs', tone: 'muted', maxLines: 1 });
          });
          // 等级刻痕：5 颗 ◆，点亮到当前 Lv；不可升级的技能没有档位可爬，不画刻痕。
          Row({
            gap: 3,
            alignItems: 'center',
            visible: () => row().upgradable,
          }, () => {
            for (const [index] of initial.levelPips.entries()) {
              Text('◆', {
                size: 'xs',
                tone: () => (row().levelPips[index] ? 'primary' : 'muted'),
              });
            }
          });
        });
      });
      Text(() => row().desc, { size: 'xs', tone: 'muted', width: 'fill', maxLines: 2 });
      const costs = Column({ width: 'fill', gap: 8 }, () => {
        Text(
          () => (row().nextPowerText ? `${row().powerText}　→　${row().nextPowerText}` : row().powerText),
          { size: 'sm', width: 'fill' },
        );
        // 逐情绪一颗「碎片 chip」：小宝石（按情绪上色）+ 碎片名 + 持有/需要；
        // 不够的那颗整行走危险色。窄屏放不下时自动换行。
        Row({ width: 'fill', gap: 6, alignItems: 'center', wrap: true }, () => {
          for (const emotion of emotionsForSkill(initial.id)) {
            const paint = initial.costs.find((entry) => entry.emotion === emotion);
            Panel(
              {
                padding: [2, 9],
                radius: 999,
                variant: 'surface',
                border: true,
                direction: 'horizontal',
                gap: 6,
                alignItems: 'center',
                blockPointer: false,
                visible: () => row().costs.some((entry) => entry.emotion === emotion),
              },
              () => {
                const gem = Image({ texture: GROWTH_UI_ASSET_KEYS.fragmentGem, width: 18, height: 18 });
                gem.image.setTint(paint?.color ?? CHIP_GEM_COLOR);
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
              },
            );
          }
        });
      });
      model.anchors.set(`level:${characterId}:${initial.id}`, level);
      model.anchors.set(`costs:${characterId}:${initial.id}`, costs);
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
 * 心图页（2026-12-16 重做：星盘 / 天赋分支图）
 * ------------------------------------------------------------------ */

/**
 * 心图页 = 一张 616×560 的星盘 + 一块固定高的选中详情面板。
 *
 * 版式与坐标全部来自 `heart-map-view.ts`（纯函数、有 `test/heart-map-view.test.ts` 把守），
 * 这里只负责「画成什么样」：极淡的轨道与星点、从「本心」放射的 7 条分支、28 个节点徽章、
 * 按状态分档的金色连线，以及底部详情面板的文案与「点亮」按钮。
 * **不碰数值、不碰解锁规则**（真值在 `src/rpg/heart-map.ts`），选中节点也不扣碎片。
 */

/** 详情面板固定高（设计 px）：切换选中节点时整页不跳动。 */
const HEART_DETAIL_HEIGHT = 160;

/**
 * 品格 key → 星盘上的徽记 texture。
 *
 * 只用 `GROWTH_UI_ASSET_KEYS.virtue`（唯一登记处），缺 key 时退回碎片宝石 ——
 * 绝不让 `Image` 拿到 undefined（那会在运行时抛「texture not found」）。
 */
const VIRTUE_ICON_TEXTURE: Readonly<Record<string, string>> = GROWTH_UI_ASSET_KEYS.virtue;

function virtueIconTexture(virtue: string): string {
  return VIRTUE_ICON_TEXTURE[virtue] ?? GROWTH_UI_ASSET_KEYS.fragmentGem;
}

/** 四种节点状态的画法。颜色只取主题令牌（鎏金 / 底衬 / 描边），不写十六进制。 */
interface HeartNodePaint {
  readonly ring: number;
  readonly ringAlpha: number;
  readonly ringWidth: number;
  readonly fill: number;
  readonly fillAlpha: number;
  /** 徽记图标的透明度：点亮 / 可点亮要「一眼看清」，未解锁则压暗。 */
  readonly iconAlpha: number;
  /** 档位星点（1–4 个）的透明度。 */
  readonly pipAlpha: number;
  /** 外圈柔光的透明度（0 = 不画）。 */
  readonly haloAlpha: number;
}

const HEART_NODE_PAINT: Readonly<Record<HeartNodeVisualState, HeartNodePaint>> = {
  unlocked: {
    ring: CARD_TOKENS.gold,
    ringAlpha: 0.95,
    ringWidth: 2.4,
    fill: AVM_THEME.colors.surface,
    fillAlpha: 0.9,
    iconAlpha: 1,
    pipAlpha: 1,
    haloAlpha: 0.16,
  },
  unlockable: {
    ring: CARD_TOKENS.gold,
    ringAlpha: 1,
    ringWidth: 2.2,
    fill: AVM_THEME.colors.surface,
    fillAlpha: 0.86,
    iconAlpha: 1,
    pipAlpha: 0.95,
    haloAlpha: 0.1,
  },
  short: {
    ring: CARD_TOKENS.gold,
    ringAlpha: 0.4,
    ringWidth: 1.6,
    fill: AVM_THEME.colors.surfaceAlt,
    fillAlpha: 0.9,
    iconAlpha: 0.55,
    pipAlpha: 0.45,
    haloAlpha: 0,
  },
  locked: {
    ring: AVM_THEME.colors.border,
    ringAlpha: 0.85,
    ringWidth: 1.4,
    fill: AVM_THEME.colors.surfaceAlt,
    fillAlpha: 0.7,
    iconAlpha: 0.3,
    pipAlpha: 0.3,
    haloAlpha: 0,
  },
};

/** 一段虚线（Phaser Graphics 没有 dash，按长度自己切）。 */
function dashedSegment(
  ink: Phaser.GameObjects.Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dash: number,
  gap: number,
): void {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length <= 0) return;
  const ux = (x2 - x1) / length;
  const uy = (y2 - y1) / length;
  for (let offset = 0; offset < length; offset += dash + gap) {
    const end = Math.min(offset + dash, length);
    ink.lineBetween(x1 + ux * offset, y1 + uy * offset, x1 + ux * end, y1 + uy * end);
  }
}

/** 节点底部的档位星点：残片 1 个 → 瑰宝 4 个，沿圆底排开（不压徽记）。 */
function paintTierPips(
  ink: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  tier: number,
  radius: number,
  alpha: number,
): void {
  const count = tier + 1;
  const pipRadius = Math.max(1.2, radius * 0.08);
  const spacing = pipRadius * 2.5;
  const pipRing = radius - pipRadius * 2.4;
  ink.fillStyle(CARD_TOKENS.gold, alpha);
  for (let index = 0; index < count; index += 1) {
    const spread = (index - (count - 1) / 2) * spacing;
    // 沿圆弧排开：圆心角 = 弦长 / 半径，保证 4 个点时也不会挤出圆形底座。
    const angle = Math.PI / 2 + spread / Math.max(1, pipRing);
    ink.fillCircle(x + Math.cos(angle) * pipRing, y + Math.sin(angle) * pipRing, pipRadius);
  }
}

/**
 * 重画整张星盘（只在状态真正变化时调用：签名绑定见 `heartCanvas`）。
 *
 * `halo` 是单独一层：可点亮节点的柔光画在这里，用 alpha 呼吸（reduced 下不建 tween），
 * 这样呼吸不需要每帧重画几十条线。
 */
function paintHeartMap(
  ink: Phaser.GameObjects.Graphics,
  halo: Phaser.GameObjects.Graphics,
  layout: readonly HeartBranchLayout[],
  branches: readonly HeartBranchRow[],
  selectedId: string | null,
): void {
  ink.clear();
  halo.clear();
  const centerX = HEART_MAP_CENTER.x;
  const centerY = HEART_MAP_CENTER.y;

  // 1) 极淡的同心轨道 + 星点：只给「星盘」定调，不参与任何判定。
  for (const radius of HEART_TIER_RADII) {
    ink.lineStyle(1, CARD_TOKENS.gold, 0.05).strokeCircle(centerX, centerY, radius);
  }
  for (const star of HEART_STARS) {
    ink.fillStyle(CARD_TOKENS.gold, star.alpha).fillCircle(star.x, star.y, star.radius);
  }

  // 2) 「本心」的光晕：两圈同心环 + 一圈柔光底。
  const coreRadius = HEART_CORE_SIZE / 2;
  ink.fillStyle(CARD_TOKENS.gold, 0.05).fillCircle(centerX, centerY, coreRadius + 24);
  ink.lineStyle(1, CARD_TOKENS.gold, 0.1).strokeCircle(centerX, centerY, coreRadius + 17);
  ink.lineStyle(2, CARD_TOKENS.gold, 0.16).strokeCircle(centerX, centerY, coreRadius + 7);

  // 3) 连线：中心 → 残片 → 结晶 → 凝珠 → 瑰宝（线段两端让开节点圆）。
  branches.forEach((branch, index) => {
    const geometry = layout[index];
    if (!geometry) return;
    let fromX: number = centerX;
    let fromY: number = centerY;
    let fromRadius: number = coreRadius;
    branch.nodes.forEach((node, tier) => {
      const point = geometry.nodes[tier];
      if (!point) return;
      const state = heartNodeVisualState(node);
      const parentUnlocked = tier === 0 ? true : branch.nodes[tier - 1]!.unlocked;
      const paint = HEART_LINK_PAINT[heartLinkStyle(parentUnlocked, state)];
      const toRadius = heartNodeDiameter(tier) / 2;
      const dx = point.x - fromX;
      const dy = point.y - fromY;
      const length = Math.hypot(dx, dy);
      if (length > 0) {
        const ux = dx / length;
        const uy = dy / length;
        // 两端只让开 1px：档间距 54、两圆半径和 42–50，缝本来就只有 4–12px，
        // 多缩一点连线就整段藏到圆底下了。
        const startX = fromX + ux * (fromRadius + 1);
        const startY = fromY + uy * (fromRadius + 1);
        const endX = point.x - ux * (toRadius + 1);
        const endY = point.y - uy * (toRadius + 1);
        if (paint.glow) {
          // 点亮段的外发光：同一条线由宽到细、由淡到实画三层。
          // 最宽那层比节点圆还宽，会在两圆之间晕出一圈，看上去是「一条亮起来的链」。
          ink.lineStyle(18, CARD_TOKENS.gold, 0.07).lineBetween(startX, startY, endX, endY);
          ink.lineStyle(10, CARD_TOKENS.gold, 0.12).lineBetween(startX, startY, endX, endY);
          ink.lineStyle(5, CARD_TOKENS.gold, 0.2).lineBetween(startX, startY, endX, endY);
        }
        ink.lineStyle(paint.width, CARD_TOKENS.gold, paint.alpha);
        if (paint.dashed) dashedSegment(ink, startX, startY, endX, endY, 7, 6);
        else ink.lineBetween(startX, startY, endX, endY);
      }
      fromX = point.x;
      fromY = point.y;
      fromRadius = toRadius;
    });
  });

  // 4) 节点徽章：底座 + 金环 + 档位星点；选中环最后画，永远在最上面。
  branches.forEach((branch, index) => {
    const geometry = layout[index];
    if (!geometry) return;
    branch.nodes.forEach((node, tier) => {
      const point = geometry.nodes[tier];
      if (!point) return;
      const state = heartNodeVisualState(node);
      const paint = HEART_NODE_PAINT[state];
      const radius = heartNodeDiameter(tier) / 2;
      if (paint.haloAlpha > 0) {
        ink.fillStyle(CARD_TOKENS.gold, paint.haloAlpha * 0.5).fillCircle(point.x, point.y, radius + 6);
      }
      ink.fillStyle(paint.fill, paint.fillAlpha).fillCircle(point.x, point.y, radius);
      // 已点亮的节点内部再压一层暖金：与「可点亮」（深底 + 亮环 + 外圈柔光）一眼分得开。
      if (state === 'unlocked') {
        ink.fillStyle(CARD_TOKENS.gold, 0.16).fillCircle(point.x, point.y, radius - 1);
      }
      ink.lineStyle(paint.ringWidth, paint.ring, paint.ringAlpha).strokeCircle(point.x, point.y, radius);
      paintTierPips(ink, point.x, point.y, tier, radius, paint.pipAlpha);

      if (state === 'unlockable') {
        // 柔光层：可点亮节点的呼吸光环（reduced 下静止）。
        halo.lineStyle(3, CARD_TOKENS.gold, 0.42).strokeCircle(point.x, point.y, radius + 5);
        halo.lineStyle(1.5, CARD_TOKENS.gold, 0.2).strokeCircle(point.x, point.y, radius + 9);
      }
      if (node.id === selectedId) {
        // 选中环：先铺一圈底（把环和星盘背景隔开），再压一条亮环 + 一圈很淡的外环。
        ink.lineStyle(9, CARD_TOKENS.track, 0.85).strokeCircle(point.x, point.y, radius + 7);
        ink.lineStyle(3, AVM_THEME.colors.focusRing, 1).strokeCircle(point.x, point.y, radius + 7);
        ink.lineStyle(1.5, AVM_THEME.colors.focusRing, 0.32).strokeCircle(point.x, point.y, radius + 12);
      }
    });
  });
}

/** 详情面板的「状态」字样（四种，与星盘上的四种视觉档一一对应）。 */
function heartStatusText(node: HeartNodeRow): string {
  if (node.unlocked) return '已点亮';
  if (!node.available) return '前置未点亮';
  return node.canUnlock ? '可点亮' : '碎片不足';
}

/** 详情面板最后一行那句「点下去会发生什么 / 为什么现在点不了」。 */
function heartActionHint(node: HeartNodeRow, allowUnlock: boolean): string {
  if (node.unlocked) return '加成已生效，同步到角色页与战斗';
  if (!node.available) return '先点亮同分支的前一节点';
  if (!allowUnlock) return '回探索或准备阶段才能点亮';
  if (node.canUnlock) return `消耗 1 枚${node.fragmentName}`;
  return `还差 ${Math.max(0, node.need - node.have)} 枚${node.fragmentName}`;
}

/**
 * 心图页只在「菜单打开 — 点亮 — 再渲染」之间读 RunState。
 *
 * 星盘有 28 个节点 × 多段文案要重算，所以按 `(角色, RunState 引用)` 记忆一份分支行；
 * 点亮后 `run.value` 换了新引用，缓存自动失效，节点 / 徽记 / 连线当帧刷新。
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

/**
 * 星盘画布（616×560）。
 *
 * 层级（下 → 上）：透明点击按钮（ghost 的方形悬停块放在徽章下面，不会切掉圆形底座）→
 * 星盘墨迹 → 中心徽记 → 品格徽记 → 分支标签 → 「本心」小字。
 * 点击按钮只负责「选中」，点亮走详情面板的按钮 —— 点一下节点不会扣碎片。
 */
function heartCanvas(
  characterId: string,
  rowsFor: (characterId: string) => HeartBranchRow[],
  selection: Ref<string | null>,
  anchors: MenuAnchors,
): void {
  const startRows = rowsFor(characterId);
  if (startRows.length !== 7) {
    Text('心图数据缺失。', { size: 'sm', tone: 'muted' });
    return;
  }
  const layout = heartMapLayout(startRows.map((branch) => branch.virtue));
  const selectedId = (): string | null => selection.value ?? defaultHeartNodeId(rowsFor(characterId));

  // 墨迹由内容 lambda 里创建、外面绑定重绘（`Absolute()` 返回后才有 slot 引用）。
  const brush: {
    ink: Phaser.GameObjects.Graphics | null;
    halo: Phaser.GameObjects.Graphics | null;
  } = { ink: null, halo: null };

  const slot = Absolute({ width: HEART_MAP_CANVAS.width, height: HEART_MAP_CANVAS.height }, () => {
    // 0) 星盘画布本身：一块 surfaceAlt 底衬（radius 10 + 描边），星图铺在里面。
    //    图比画布小 2px，让底衬的圆角与描边露一条边，画布边界才说得清。
    Panel({
      position: 'absolute',
      left: 0,
      top: 0,
      width: HEART_MAP_CANVAS.width,
      height: HEART_MAP_CANVAS.height,
      padding: 0,
      variant: 'surfaceAlt',
      radius: 10,
      blockPointer: false,
    });

    // 1) 背景星盘：铺满画布并压一点透明度，不抢前景的节点与文字。
    const sky = Image({
      texture: GROWTH_UI_ASSET_KEYS.heartSky,
      position: 'absolute',
      left: 1,
      top: 1,
      width: HEART_MAP_CANVAS.width - 2,
      height: HEART_MAP_CANVAS.height - 2,
      fit: 'fill',
    });
    sky.image.setAlpha(0.82);

    // 2) 点击层先建：每个节点一颗 56×56 的圆形热区，只做「选中」（不扣碎片）。
    //    用 `interactive` 的 Panel（radius = 半边长 → 正圆）而不是 Button：
    //    Button 只有 primary/secondary/ghost/danger 四种皮肤，ghost 的悬停块是**方的**（radius 3），
    //    在星盘上会露出一块方形底衬；Panel 能自己给半径，悬停 / 按下 / 焦点环都是圆形。
    //    它同时是可聚焦控件：回车 = 选中同一颗星。
    startRows.forEach((branch, branchIndex) => {
      branch.nodes.forEach((node, tier) => {
        const point = heartNodePoint(branchIndex, tier);
        const hit = HEART_NODE_HIT_SIZE;
        const pad = Panel({
          position: 'absolute',
          left: point.x - hit / 2,
          top: point.y - hit / 2,
          width: hit,
          height: hit,
          radius: hit / 2,
          variant: 'plain',
          border: false,
          interactive: true,
          focusOrder: 10 + branchIndex * HEART_TIER_COUNT + tier,
          label: `${branch.name} · ${node.tierName}`,
        });
        anchors.set(`node:${characterId}:${node.id}`, pad);
        pad.on(WIDGET_EVENTS.ACTIVATE, () => {
          selection.value = node.id;
          audioDirector.playClick();
        });
      });
    });

    // 3) 墨迹锚点：透明面板，`blockPointer: false` 不拦指针，只是给 Graphics 一个 z 位置
    //    （在点击层之上、徽记与文字之下）。
    const anchor = Panel({
      position: 'absolute',
      left: 0,
      top: 0,
      width: HEART_MAP_CANVAS.width,
      height: HEART_MAP_CANVAS.height,
      padding: 0,
      variant: 'plain',
      border: false,
      blockPointer: false,
    });
    const ink = anchor.scene.add.graphics();
    anchor.add(ink);
    // 可点亮节点的柔光层：呼吸只动这一层的 alpha。
    const halo = anchor.scene.add.graphics();
    anchor.add(halo);
    brush.ink = ink;
    brush.halo = halo;

    // 4) 中心徽记：heartCore 108px，下缘压一条暗底 + 「本心」小字。
    const core = Image({
      texture: GROWTH_UI_ASSET_KEYS.heartCore,
      position: 'absolute',
      left: HEART_MAP_CENTER.x - HEART_CORE_SIZE / 2,
      top: HEART_MAP_CENTER.y - HEART_CORE_SIZE / 2,
      width: HEART_CORE_SIZE,
      height: HEART_CORE_SIZE,
      fit: 'contain',
    });
    const captionWidth = 60;
    // 小字的暗底**画在徽记自己的坐标系里**（原点 = 徽记左上角），否则会跑到画布右下角。
    const captionInk = core.scene.add.graphics();
    core.add(captionInk);
    captionInk
      .fillStyle(AVM_THEME.colors.surface, 0.72)
      .fillRoundedRect(
        HEART_CORE_SIZE / 2 - captionWidth / 2,
        HEART_CORE_SIZE / 2 + 16,
        captionWidth,
        26,
        13,
      );
    Text('本心', {
      position: 'absolute',
      left: HEART_MAP_CENTER.x - captionWidth / 2,
      top: HEART_MAP_CENTER.y + 19,
      width: captionWidth,
      align: 'center',
      size: 'xs',
      tone: 'primary',
    });

    // 5) 28 个品格徽记：状态变化只改 alpha（图标是纯金线稿，不染色）。
    startRows.forEach((branch, branchIndex) => {
      branch.nodes.forEach((node, tier) => {
        const point = heartNodePoint(branchIndex, tier);
        const icon = heartNodeIconRect(point, tier);
        const widget = Image({
          texture: virtueIconTexture(branch.virtue),
          position: 'absolute',
          left: icon.left,
          top: icon.top,
          width: icon.size,
          height: icon.size,
          fit: 'contain',
        });
        bindValue(widget, () => {
          const row = rowsFor(characterId)[branchIndex]?.nodes[tier] ?? node;
          return HEART_NODE_PAINT[heartNodeVisualState(row)].iconAlpha;
        }, (alpha) => {
          widget.image.setAlpha(alpha);
        });
      });
    });

    // 6) 7 个分支标签：品格名 + 当前加成（锚点与框内对齐来自 `heart-map-view.ts`）。
    for (const geometry of layout) {
      const branch = startRows[geometry.index]!;
      const accent = (): 'primary' | 'muted' =>
        ((rowsFor(characterId)[geometry.index]?.unlocked ?? 0) > 0 ? 'primary' : 'muted');
      Column(
        {
          position: 'absolute',
          left: geometry.label.x - HEART_LABEL_BOX.width / 2,
          top: geometry.label.y - HEART_LABEL_BOX.height / 2,
          width: HEART_LABEL_BOX.width,
          height: HEART_LABEL_BOX.height,
          gap: 0,
          alignItems: geometry.label.align === 'left'
            ? 'start'
            : geometry.label.align === 'right' ? 'end' : 'center',
        },
        () => {
          Text(() => rowsFor(characterId)[geometry.index]?.name ?? branch.name, { size: 'sm', tone: accent });
          Text(() => rowsFor(characterId)[geometry.index]?.bonusText ?? branch.bonusText, {
            size: 'xs',
            tone: accent,
          });
        },
      );
    }
  });

  const ink = brush.ink;
  const halo = brush.halo;
  if (!ink || !halo) return;

  // 7) 状态 → 墨迹：签名变了才重画（点亮 / 换选中 / 读档换角色）。
  const signature = (): string => {
    const states = rowsFor(characterId)
      .map((branch) => branch.nodes.map((node) => {
        const state = heartNodeVisualState(node);
        return state === 'unlocked' ? 'u' : state === 'unlockable' ? 'a' : state === 'short' ? 's' : 'l';
      }).join(''))
      .join('');
    return `${states}|${selectedId() ?? ''}`;
  };
  bindValue(slot, signature, () => {
    paintHeartMap(ink, halo, layout, rowsFor(characterId), selectedId());
  });

  // 8) 可点亮节点的柔光**只做静态高亮**（题述允许「不建动画」）。
  //    理由有两条硬约束：① AGENTS 规则 55「模态里的入场/退场只交给框架，不手写 tween」，
  //    `test/beautify-wp5-menus.test.ts` 直接禁止本文件手写补间；
  //    ② 呼吸必须在 reduced 下降级。两件事合成一条最稳的做法：静态，就一定不会在 reduced 下还动。
  //    静态也一眼能看出「现在能点」——金色实心环 + 外圈双层柔光 + 满亮度徽记，与未解锁的暗环差得很远。
  halo.setAlpha(0.62);
}

/**
 * 选中节点详情（宽 616、固定高）：标题 / 加成 / 消耗 / 原因 + 「点亮」。
 *
 * 「点亮」调用 `model.onUnlockHeartNode(nodeId)`（场景侧扣碎片、写 `heartNodes`）；
 * 这里只决定按钮可不可点、点了做什么。选中节点本身**不扣碎片**。
 */
function heartDetailPanel(
  characterId: string,
  rowsFor: (characterId: string) => HeartBranchRow[],
  model: HeartPageModel,
  selection: Ref<string | null>,
): void {
  const picked = (): HeartNodeSelection | null =>
    heartNodeSelection(rowsFor(characterId), selection.value ?? defaultHeartNodeId(rowsFor(characterId)));

  Panel(
    {
      width: 'fill',
      height: HEART_DETAIL_HEIGHT,
      padding: [12, 14],
      gap: 4,
      variant: 'surfaceAlt',
      radius: 8,
      blockPointer: false,
    },
    () => {
      Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
        Text(() => picked()?.title ?? '心图', { size: 'md', tone: 'primary' });
        Text(() => {
          const hit = picked();
          return hit ? heartStatusText(hit.node) : '';
        }, {
          size: 'xs',
          tone: () => {
            const hit = picked();
            if (!hit) return 'muted';
            if (hit.node.unlocked || hit.node.canUnlock) return 'primary';
            return hit.node.available ? 'danger' : 'muted';
          },
        });
      });
      const cost = Column({ width: 'fill', gap: 4 }, () => {
        Row({ width: 'fill', gap: 12, alignItems: 'center' }, () => {
          Text(() => {
            const hit = picked();
            return hit ? `${hit.node.attributeName} ${hit.node.bonusText}` : '';
          }, { size: 'sm', style: displayFontStyle(24) });
          Text(() => picked()?.node.grantSkillName ? `解锁 ${picked()!.node.grantSkillName}` : '', {
            size: 'xs',
            tone: 'primary',
            maxLines: 1,
          });
        });
        Text(() => {
          const hit = picked();
          if (!hit) return '';
          // 已点亮的节点没有「持有/需要」这回事，直接写已消耗。
          if (hit.node.unlocked) return `${hit.node.fragmentName} · 已消耗`;
          return `${hit.node.fragmentName} · 持有 ${hit.node.have} / 需要 ${hit.node.need}`;
        }, {
          size: 'xs',
          tone: () => {
            const hit = picked();
            if (!hit || hit.node.unlocked) return 'muted';
            return hit.node.have >= hit.node.need ? 'primary' : 'danger';
          },
          maxLines: 1,
        });
      });
      model.anchors.set(`bonus:${characterId}`, cost);
      Row({ width: 'fill', gap: 12, alignItems: 'center' }, () => {
        Button(() => (picked()?.node.unlocked ? '已点亮' : '点亮'), {
          variant: () => (picked()?.node.unlocked ? 'secondary' : 'primary'),
          size: 'sm',
          width: 150,
          disabled: () => !model.allowHeartUnlock || !(picked()?.node.canUnlock ?? false),
          onClick: () => {
            const hit = picked();
            if (!hit) return;
            // 先钉住选中：点亮后 `defaultHeartNodeId` 会往前挪，详情面板不该自己跳走。
            selection.value = hit.node.id;
            model.onUnlockHeartNode(hit.node.id);
          },
        });
        Text(() => {
          const hit = picked();
          return hit ? heartActionHint(hit.node, model.allowHeartUnlock) : '';
        }, { size: 'xs', tone: 'muted', width: 420, wrap: true, maxLines: 2 });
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
      // 选中节点是页面内状态（不进存档）：每个角色一份，切页签回来还是同一颗星。
      const selection = ref<string | null>(null);
      Column(
        {
          width: 'fill',
          gap: TOUCH?.gap ?? 8,
          visible: () => (model.selectedCharacterId.value ?? leader.id) === character.id,
        },
        () => {
          heartCanvas(character.id, rowsFor, selection, model.anchors);
          heartDetailPanel(character.id, rowsFor, model, selection);
        },
      );
    }

    Text(() => model.notice.value, {
      size: 'sm',
      tone: 'primary',
      align: 'center',
      wrap: true,
      maxLines: 2,
      width: 'fill',
      height: 40,
    });
  });
}
