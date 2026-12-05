import { Branch, Button, Column, Divider, Image, Panel, Row, Spacer, Text } from '@phaser-mvvm/widgets/compose';
import type { Ref } from '@phaser-mvvm/core';
import type { AttributeKey } from '../rpg/attributes';
import { RPG_UI_ASSET_KEYS } from '../assets/keys';
import type { RunStateV1 } from '../rpg/run-state';
import { ITEM_DEFS, ITEM_ORDER, type ItemId } from '../rpg/items';
import { itemCount } from '../rpg/run-state';
import {
  attributeCards,
  characterSummary,
  itemRows,
  itemUseState,
  ITEM_ICON_KEYS,
  characterUiInfo,
  type ItemFilter,
} from './rpg-menu-model';

/**
 * 角色 / 物品菜单的 Compose 页面。
 *
 * 只负责「长什么样 + 点哪里」；属性派生值在 `rpg-menu-model.ts`，RunState 在场景侧。
 * 两页共用顶部 tab；底部「返回 / 关闭」由 game-menu 的全局 footer 统一提供，
 * 页面里不再重复放返回键。
 */

export type RpgTab = 'character' | 'items';

export interface RpgPageBase {
  readonly onGoTab: (tab: RpgTab) => void;
  readonly run: Ref<RunStateV1 | null>;
}

export interface CharacterPageModel extends RpgPageBase {
  readonly selectedCharacterId: Ref<string | null>;
  readonly tooltip: Ref<AttributeKey | null>;
  readonly onSelectCharacter: (id: string) => void;
  readonly onShowTooltip: (key: AttributeKey | null) => void;
}

export interface ItemPageModel extends RpgPageBase {
  readonly selectedItemId: Ref<ItemId>;
  readonly filter: Ref<ItemFilter>;
  readonly notice: Ref<string>;
  readonly allowItemUse: boolean;
  readonly onSelectItem: (id: ItemId) => void;
  readonly onFilter: (filter: ItemFilter) => void;
  readonly onUseItem: (id: ItemId) => void;
}

function buildTabs(active: RpgTab, onGo: (tab: RpgTab) => void): void {
  Row({ width: 'fill', gap: 8, justifyContent: 'center' }, () => {
    Button('角色', {
      variant: active === 'character' ? 'primary' : 'secondary',
      size: 'sm',
      width: 180,
      onClick: () => onGo('character'),
    });
    Button('物品', {
      variant: active === 'items' ? 'primary' : 'secondary',
      size: 'sm',
      width: 180,
      onClick: () => onGo('items'),
    });
  });
}

function progressLine(
  label: string,
  current: number,
  max: number,
  color: 'danger' | 'primary',
  valueText: string,
): void {
  const ratio = max <= 0 ? 0 : Math.max(0, Math.min(1, current / max));
  const filled = Math.max(0, Math.min(18, Math.round(18 * ratio)));
  Column({ width: 'fill', gap: 1 }, () => {
    Row({ width: 'fill', justifyContent: 'space-between' }, () => {
      Text(label, { size: 'xs', tone: 'muted' });
      Text(valueText, { size: 'xs', tone: 'muted' });
    });
    Row({ gap: 0 }, () => {
      Text('█'.repeat(filled), { size: 'xs', tone: color });
      Text('░'.repeat(18 - filled), { size: 'xs', tone: 'muted' });
    });
  });
}

function statCard(card: ReturnType<typeof attributeCards>[number], active: () => boolean, onOpen: () => void): void {
  Button(() => `${card.label}  ${card.value}  ⓘ`, {
    variant: () => (active() ? 'primary' : 'secondary'),
    size: 'md',
    width: 276,
    height: 70,
    onClick: onOpen,
  });
}

function buildCharacterBody(run: RunStateV1, characterId: string, model: CharacterPageModel): void {
  const character = run.party.find((entry) => entry.id === characterId);
  if (!character) return;
  const summary = characterSummary(run, character);
  const cards = attributeCards(run, character);

  Column({ width: 'fill', gap: 8 }, () => {
    Row({ width: 'fill', gap: 14, alignItems: 'center' }, () => {
      Panel({ width: 140, height: 140, padding: 3, variant: 'surfaceAlt' }, () => {
        Image({ texture: summary.avatarKey, width: 134, height: 134, fit: 'contain' });
      });
      Column({ grow: 1, gap: 3 }, () => {
        Row({ gap: 8, alignItems: 'end' }, () => {
          Text(summary.name, { size: 'xl' });
          Text(`Lv.${summary.level}`, { size: 'md', tone: 'primary' });
        });
        Text(`${summary.role} · 队伍 ${run.party.length}/4`, { size: 'xs', tone: 'muted' });
      });
    });
    progressLine('生命', summary.hp, summary.maxHp, 'danger', `${summary.hp} / ${summary.maxHp}`);
    progressLine('经验', summary.expCurrent, summary.expNext, 'primary', `${summary.expCurrent} / ${summary.expNext}`);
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

    Text('属性 · 点击查看说明', { size: 'xs', tone: 'muted' });
    const hp = cards.find((card) => card.key === 'hp')!;
    statCard(hp, () => model.tooltip.value === 'hp', () => model.onShowTooltip(model.tooltip.value === 'hp' ? null : 'hp'));

    const rows: readonly (readonly [AttributeKey, AttributeKey])[] = [
      ['atk', 'defense'],
      ['dodge', 'crit'],
      ['spd', 'willpower'],
    ];
    for (const pair of rows) {
      Row({ width: 'fill', gap: 8 }, () => {
        for (const key of pair) {
          const card = cards.find((entry) => entry.key === key)!;
          statCard(card, () => model.tooltip.value === key, () =>
            model.onShowTooltip(model.tooltip.value === key ? null : key),
          );
        }
      });
    }

    if (run.activeBuffs.length > 0) {
      Column({ width: 'fill', gap: 2 }, () => {
        for (const buff of run.activeBuffs) {
          Text(`${buff.name} · 暴击 +${buff.critBonus} · 剩余 ${buff.battlesLeft} 场`, {
            size: 'sm',
            tone: 'primary',
          });
        }
      });
    } else {
      Text('持续效果：暂无', { size: 'xs', tone: 'muted' });
    }
  });

}


/** 当前选中角色的属性卡（说明窗跟着选中角色走，不跟某一份 body 走）。 */
function cardsForSelected(run: RunStateV1, model: CharacterPageModel): ReturnType<typeof attributeCards> {
  const id = model.selectedCharacterId.value ?? run.party[0]?.id;
  const character = run.party.find((entry) => entry.id === id) ?? run.party[0];
  return character ? attributeCards(run, character) : [];
}

export function buildCharacterPage(model: CharacterPageModel): void {
  Column({ width: 'fill', height: 800, gap: 8, alignItems: 'stretch' }, () => {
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

    Panel(
      {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        padding: 14,
        gap: 4,
        variant: 'surfaceAlt',
        visible: () => model.tooltip.value !== null,
      },
      () => {
        Text(() => {
          const key = model.tooltip.value;
          return key ? cardsForSelected(run, model).find((card) => card.key === key)?.label ?? '属性说明' : '';
        }, { size: 'md', tone: 'primary' });
        Text(() => {
          const key = model.tooltip.value;
          return key ? cardsForSelected(run, model).find((card) => card.key === key)?.short ?? '' : '';
        }, { size: 'sm', wrap: true, maxLines: 2, width: 'fill' });
        Text(() => {
          const key = model.tooltip.value;
          return key ? cardsForSelected(run, model).find((card) => card.key === key)?.current ?? '' : '';
        }, { size: 'sm' });
        Text(() => {
          const key = model.tooltip.value;
          return key ? cardsForSelected(run, model).find((card) => card.key === key)?.formula ?? '' : '';
        }, { size: 'xs', tone: 'muted', wrap: true, maxLines: 3, width: 'fill' });
        Text('点任意处关闭', { size: 'xs', tone: 'muted', align: 'right' });
      },
    );
  });
}

function itemRow(
  row: ReturnType<typeof itemRows>[number],
  selected: () => boolean,
  onPick: () => void,
  getRun: () => RunStateV1 | null,
): void {
  const button = Button(() => {
    const current = getRun();
    return `${row.def.name}\n×${current ? itemCount(current, row.id) : 0}`;
  }, {
    variant: () => (selected() ? 'primary' : 'secondary'),
    size: 'sm',
    width: 210,
    height: 60,
    labelAlign: 'left',
    padding: [4, 18, 4, 8],
    onClick: onPick,
  });
  // Button 的 icon 会按内容高度自动缩放；显式给一个 32×32 的 GameObject，
  // 保证四个道具在列表里的图标框完全一致（透明留白不参与视觉尺寸）。
  const iconKey = RPG_UI_ASSET_KEYS.itemTile[row.id as keyof typeof RPG_UI_ASSET_KEYS.itemTile] ?? row.iconKey;
  const icon = button.scene.add.image(0, 0, iconKey).setOrigin(0, 0).setDisplaySize(38, 38);
  button.setIcon(icon);
  // Button 按「图标 + 文本」整体居中，短名字会让图标右移；固定 label 宽度，
  // 让四个图标从同一个 x 开始。
  button.label.setFixedSize(130, 0);
}

function itemDetail(id: ItemId, model: ItemPageModel): void {
  const def = ITEM_DEFS[id];
  Column({ width: 'fill', height: 'fill', gap: 5, alignItems: 'stretch' }, () => {
    Panel({ width: 140, height: 140, padding: 4, variant: 'surfaceAlt', alignSelf: 'center' }, () => {
      Image({ texture: ITEM_ICON_KEYS[id], width: 'fill', height: 'fill', fit: 'contain' });
    });
    Row({ gap: 6, alignItems: 'center' }, () => {
      Text(def.name, { size: 'lg', maxLines: 1, ellipsis: true });
      Text(def.kind === 'story' ? '剧情' : '消耗', { size: 'xs', tone: 'primary' });
    });
    Text(() => {
      const current = model.run.value;
      return `${def.useLabel} · 持有 ×${current ? itemCount(current, id) : 0}`;
    }, { size: 'xs', tone: 'muted' });
    Text(def.desc, { size: 'sm', tone: 'muted', maxLines: 3, width: 'fill' });
    Divider({});
    Text('介绍', { size: 'xs', tone: 'primary' });
    Text(def.lore, { size: 'sm', tone: 'muted', maxLines: 4, width: 'fill' });
    Spacer({ grow: 1 });
    Button(() => (id === 'phone' ? '查看' : def.useLabel), {
      variant: 'primary',
      size: 'md',
      width: 220,
      alignSelf: 'center',
      disabled: () => !itemUseState(model.run.value, id, model.allowItemUse).enabled,
      onClick: () => model.onUseItem(id),
    });
    Text(() => itemUseState(model.run.value, id, model.allowItemUse).reason, {
      size: 'xs',
      tone: 'muted',
      align: 'center',
    });
  });
}

export function buildItemPage(model: ItemPageModel): void {
  Column({ width: 'fill', height: 650, gap: 6, alignItems: 'stretch' }, () => {
    buildTabs('items', model.onGoTab);
    Row({ width: 'fill', height: 575, gap: 0, alignItems: 'stretch' }, () => {
      Column({ width: 218, height: 'fill', gap: 5 }, () => {
        Row({ width: 'fill', gap: 4, alignItems: 'center' }, () => {
          const filters: readonly [ItemFilter, string][] = [
            ['all', '全部'],
            ['story', '剧情'],
            ['consumable', '消耗'],
          ];
          for (const [key, label] of filters) {
            Button(label, {
              variant: () => (model.filter.value === key ? 'primary' : 'secondary'),
              size: 'sm',
              width: 64,
              onClick: () => model.onFilter(key),
            });
          }
        });
        const run = model.run.value;
        if (!run) {
          Text('没有物品数据。', { size: 'sm', tone: 'muted' });
          return;
        }
        const buildList = (filter: ItemFilter): void => {
          const rows = itemRows(run, filter);
          if (rows.length === 0) {
            Text('这个分类暂时没有物品。', { size: 'sm', tone: 'muted' });
            return;
          }
          for (const row of rows) {
            itemRow(
              row,
              () => model.selectedItemId.value === row.id,
              () => model.onSelectItem(row.id),
              () => model.run.value,
            );
          }
        };
        Branch(() => model.filter.value, {
          all: () => buildList('all'),
          story: () => buildList('story'),
          consumable: () => buildList('consumable'),
        });
      });
      Panel({ width: 1, height: 'fill', padding: 0, variant: 'plain' });
      Column({ grow: 1, height: 'fill', padding: 10, gap: 3 }, () => {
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
        Text(() => model.notice.value, { size: 'xs', tone: 'muted', wrap: true, maxLines: 2, width: 'fill' });
      });
    });
  });
}
