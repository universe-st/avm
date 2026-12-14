import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { actionIntervalTicks, ticksToFullFrom } from '../src/battle/core/gauge';
import { PLAYER_SKILL_JIELITUSI, SKILLS } from '../src/battle/data/skills';
import { critChance, critDamageBonus, dodgeChance } from '../src/rpg/attributes';
import { statsForLevel } from '../src/rpg/level';
import { starterRun, useFieldItem } from '../src/rpg/run-state';
import { attributeCards } from '../src/ui/rpg-menu-model';

const run = starterRun();
const zhou = run.party[0]!;
const byKey = (cards: ReturnType<typeof attributeCards>, key: string) =>
  cards.find((card) => card.key === key)!;

const RPG_MENU = readFileSync(new URL('../src/ui/rpg-menu.ts', import.meta.url), 'utf8');
const GAME_MENU = readFileSync(new URL('../src/ui/game-menu.ts', import.meta.url), 'utf8');

/** 默认两行（实际影响 / 当前值）里不能出现开发者术语或公式。 */
const DEVELOPER_SPEAK = /tick|0\.\.1000|公式|x²|9x|÷|ceil|floor|最大生命 \+12 ×/i;

describe('C02 · 属性说明默认讲实际影响', () => {
  it('七张卡都给「实际影响 + 真实当前值」两行默认文案', () => {
    const cards = attributeCards(run, zhou);
    expect(cards).toHaveLength(7);
    for (const card of cards) {
      expect(card.effect.length, card.key).toBeGreaterThan(0);
      expect(card.current.length, card.key).toBeGreaterThan(0);
      expect(card.detail.length, card.key).toBeGreaterThan(0);
      expect(card.effect, `${card.key} effect`).not.toMatch(DEVELOPER_SPEAK);
      expect(card.current, `${card.key} current`).not.toMatch(DEVELOPER_SPEAK);
    }
  });

  it('暴击默认同时给出当前概率和倍率', () => {
    const crit = byKey(attributeCards(run, zhou), 'crit');
    expect(crit.current).toBe('当前 10 点：暴击率 10%，暴击伤害 ×1.20');
    const buffed = useFieldItem({ ...run, inventory: { ...run.inventory, spicy: 3 } }, 'spicy');
    if (!buffed.ok) throw new Error(buffed.reason);
    const withBuff = byKey(attributeCards(buffed.run, buffed.run.party[0]!), 'crit');
    expect(withBuff.value).toBe('13');
    expect(withBuff.current).toContain('暴击率 15.1%');
    expect(withBuff.current).toContain('×1.23');
  });

  it('闪避默认给出当前闪避率和「需要相邻空位」', () => {
    const dodge = byKey(attributeCards(run, zhou), 'dodge');
    expect(dodge.current).toContain('闪避率 1.5%');
    expect(dodge.current).toContain('相邻空位');
  });

  it('速度默认给出行动间隔，而不是跑条内幕', () => {
    const lv1 = byKey(attributeCards(run, zhou), 'spd');
    expect(lv1.current).toContain('行动间隔约 72 刻');
    const lv2 = byKey(
      attributeCards(run, { ...zhou, level: 2, hp: statsForLevel(2).hp }),
      'spd',
    );
    expect(lv2.value).toBe('15');
    expect(lv2.current).toContain('行动间隔约 67 刻');
  });

  it('意识强度默认给出正确的意志规则', () => {
    const will = byKey(attributeCards(run, zhou), 'willpower');
    expect(will.current).toContain('意志上限 2 点');
    expect(will.current).toContain('解离突刺消耗 1 点');
    expect(will.current).toContain('非攻击行动各回复 1 点');
  });

  it('防御默认只说明通常按点数抵消，不承诺最终差额', () => {
    const defense = byKey(attributeCards(run, zhou), 'defense');
    expect(defense.current).toContain('通常先按点数抵消伤害');
    expect(defense.current).toContain('背袭穿防时只折算一部分');
    expect(defense.current).not.toContain('少掉');
  });
});

describe('C02 · 详细规则保留准确公式', () => {
  it('展开内容与 rpg/attributes 的真值一致', () => {
    expect(critChance(100)).toBeCloseTo(0.8, 10);
    expect(critDamageBonus(100)).toBeCloseTo(1, 10);
    expect(dodgeChance(100)).toBeCloseTo(0.6, 10);
    expect(actionIntervalTicks(14)).toBe(72);
    expect(actionIntervalTicks(15)).toBe(67);
    expect(ticksToFullFrom(0, 14)).toBe(72);
    expect(ticksToFullFrom(500, 14)).toBe(36);
    expect(ticksToFullFrom(0, 0)).toBe(1000);
  });

  it('每个属性的详细规则都写明关键机制', () => {
    const cards = attributeCards(run, zhou);
    const detail = (key: string) => byKey(cards, key).detail.join('\n');
    expect(detail('crit')).toContain('9 × 点数²');
    expect(detail('crit')).toContain('÷ 900');
    expect(detail('crit')).toContain('倍率 = 1 + 加成');
    expect(detail('crit')).toContain('10 点 = ×1.20');
    expect(detail('dodge')).toContain('1 − 200 ÷');
    expect(detail('dodge')).toContain('100 点 = 60%');
    expect(detail('dodge')).toContain('闪开后移动到相邻空位');
    expect(detail('dodge')).not.toContain('远离攻击者');
    expect(detail('spd')).toContain('0..1000');
    expect(detail('spd')).toContain('1000 ÷ 速度 后向上取整');
    expect(detail('willpower')).toContain('每 10 级 1 点');
    expect(detail('willpower')).toContain(`解离突刺消耗 ${SKILLS[PLAYER_SKILL_JIELITUSI]!.willCost} 点`);
    expect(detail('defense')).toContain('1 − 穿防比例');
    expect(detail('atk')).toContain('有效防御');
    expect(detail('atk')).toContain('只有背袭且该技能带穿防时才折算');
    expect(detail('atk')).toContain(`解离突刺为 ${SKILLS[PLAYER_SKILL_JIELITUSI]!.backstabDefensePierce}`);
    expect(detail('atk')).toContain('防御动作 ×0.5、暴击乘倍率');
    expect(detail('atk')).toContain('四舍五入，至少造成 1 点伤害');
    expect(detail('hp')).toContain('100 + 12 ×（等级 − 1）');
  });
});

describe('C02 · 说明窗交互接线', () => {
  it('详细规则是普通按钮，默认收起、可展开', () => {
    expect(RPG_MENU).toContain('展开详细规则');
    expect(RPG_MENU).toContain('收起详细规则');
    expect(RPG_MENU).toContain('model.detail.value');
    expect(RPG_MENU).toContain('onToggleDetail(!model.detail.value)');
    expect(RPG_MENU).toContain('visible: () => model.detail.value');
    expect(RPG_MENU).toContain('点说明窗外收起');
  });

  it('切换属性 / 角色 / 页签都会收起详细规则', () => {
    expect(GAME_MENU.match(/attributeDetail\.value = false/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(GAME_MENU).toContain('attributeDetail.value = open');
    expect(GAME_MENU).toContain('detail: attributeDetail');
  });

  it('说明窗仍在全页点击层之后（点窗内不穿透）', () => {
    const clickLayer = RPG_MENU.indexOf('onPointerEvent');
    const tooltip = RPG_MENU.lastIndexOf("position: 'absolute'");
    expect(clickLayer).toBeGreaterThan(0);
    expect(tooltip).toBeGreaterThan(clickLayer);
  });
});
