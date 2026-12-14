import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { UI_ICON_KEYS } from '../src/assets/keys';
import { PLAYER_SKILL_BASIC, PLAYER_SKILL_JIELITUSI } from '../src/battle/data/skills';
import { ITEM_DEFS } from '../src/rpg/items';
import { battleSkillCard } from '../src/ui/battle-skill-card';

const modals = readFileSync('src/ui/battle-ch01-modals.ts', 'utf8');
const cards = modals.slice(modals.indexOf('function attackCard('), modals.indexOf('export interface BattleItemOption'));

describe('B03 攻击卡', () => {
  it('意志耗尽仍显示免费普攻，突刺给出缺口并禁用', () => {
    expect(battleSkillCard(PLAYER_SKILL_BASIC, 0)).toMatchObject({
      disabled: false, badge: '◆ 意志 0', traits: '单体 · 相邻', icon: UI_ICON_KEYS.attack,
    });
    expect(battleSkillCard(PLAYER_SKILL_JIELITUSI, 0)).toMatchObject({
      disabled: true, badge: '◆ 意志 1 · 还缺 1 点',
    });
  });

  it('意志恰好和有余量时突刺都能发动，区分两种落点规则', () => {
    for (const will of [1, 2, 7]) {
      const thrust = battleSkillCard(PLAYER_SKILL_JIELITUSI, will);
      expect(thrust).toMatchObject({
        disabled: false, badge: '◆ 意志 1', traits: '单体 · 相邻 · 位移', icon: UI_ICON_KEYS.backstab,
      });
      expect(thrust.desc).toContain('非背袭命中后可选落点');
      expect(thrust.desc).toContain('背袭无视一半防御，留在原地');
      expect(thrust.icon).not.toBe(battleSkillCard(PLAYER_SKILL_BASIC, will).icon);
    }
  });

  it('整卡参与按压、键盘聚焦和禁用，直接选择原技能', () => {
    expect(cards).toContain('interactive: true');
    expect(cards).toContain('card.focusRingOnPointer = true');
    expect(cards).toContain('card.setEnabled(!disabled)');
    expect(cards).toContain('options.onSelect(skill.id)');
  });

  it('道具独立分类、使用物品图，说明随内容增高', () => {
    expect(ITEM_DEFS.flour.desc.split('\n')[2]).toBe('目标暴击点 −3');
    expect(cards).toContain('UI_ICON_KEYS.item');
    expect(cards).toContain('ITEM_ICON_KEYS[item.id]');
    expect(cards).toContain('options.onSelectItem?.(item.id)');
    expect(cards).not.toContain('maxLines');
  });
});
