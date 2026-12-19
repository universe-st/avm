import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { actionIntervalTicks } from '../src/battle/core/gauge';
import { createBattle } from '../src/battle/core/battle';
import { computeDamage } from '../src/battle/core/damage';
import { buildPartyFromRun } from '../src/battle/data/party';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';
import { FieldBag } from '../src/app/field-bag';
import {
  ITEM_DEFS,
  activeCritBonus,
  activeDefenseBonus,
  activeSpdBonus,
  buffBonusText,
  buffHudLabel,
  hasActiveBuff,
  planFieldUse,
  tickActiveBuffs,
  type ActiveBuff,
  type ItemId,
} from '../src/rpg/items';
import { statsForLevel } from '../src/rpg/level';
import {
  effectiveStatsForRun,
  normalizeRunState,
  settleBattle,
  starterRun,
  statsForRun,
  useFieldItem,
  type RunStateV1,
} from '../src/rpg/run-state';
import { statusLines } from '../src/ui/battle-status';
import { attributeCards, characterSummary, itemRows } from '../src/ui/rpg-menu-model';

/** 三种探索型持续效果各带 3 个，方便连续使用。 */
function buffRun(): RunStateV1 {
  return { ...starterRun(), inventory: { spicy: 3, nuggets: 3, cola: 3 } };
}

function useField(run: RunStateV1, id: ItemId): RunStateV1 {
  const result = useFieldItem(run, id);
  if (!result.ok) throw new Error(`${id}: ${result.reason}`);
  return result.run;
}

function allBuffs(): { readonly run: RunStateV1; readonly buffs: readonly ActiveBuff[] } {
  let run = buffRun();
  for (const id of ['spicy', 'nuggets', 'cola'] as const) run = useField(run, id);
  return { run, buffs: run.activeBuffs };
}

describe('探索型持续效果：麦乐鸡 / 可乐', () => {
  it('物品定义与持续场次：辣条 3 暴击 5 场、麦乐鸡 防御 2 持续 3 场、可乐 速度 3 持续 3 场', () => {
    expect(ITEM_DEFS.spicy.fieldBuff).toEqual({ battles: 5, critBonus: 3, defenseBonus: 0, spdBonus: 0 });
    expect(ITEM_DEFS.nuggets).toMatchObject({
      name: '麦乐鸡',
      kind: 'consumable',
      contexts: ['field'],
      fieldBuff: { battles: 3, critBonus: 0, defenseBonus: 2, spdBonus: 0 },
    });
    expect(ITEM_DEFS.cola).toMatchObject({
      name: '可乐',
      kind: 'consumable',
      contexts: ['field'],
      fieldBuff: { battles: 3, critBonus: 0, defenseBonus: 0, spdBonus: 3 },
    });
    expect(ITEM_DEFS.nuggets.desc).toContain('防御 +2');
    expect(ITEM_DEFS.cola.desc).toContain('战斗速度 +3');
  });

  it('三种效果可并存，同种不能再叠，超过 3 个时拒绝', () => {
    const first = planFieldUse('nuggets', 1, []);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const nuggets = first.runBuffs[0]!;
    expect(nuggets).toMatchObject({
      itemId: 'nuggets',
      critBonus: 0,
      defenseBonus: 2,
      spdBonus: 0,
      battlesLeft: 3,
    });
    expect(planFieldUse('nuggets', 1, first.runBuffs)).toEqual({ ok: false, reason: 'same-buff' });

    const { buffs } = allBuffs();
    expect(buffs.map((buff) => buff.itemId)).toEqual(['spicy', 'nuggets', 'cola']);
    expect(activeCritBonus(buffs)).toBe(3);
    expect(activeDefenseBonus(buffs)).toBe(2);
    expect(activeSpdBonus(buffs)).toBe(3);
    expect(hasActiveBuff(buffs, 'cola')).toBe(true);
    expect(planFieldUse('spicy', 1, buffs)).toEqual({ ok: false, reason: 'same-buff' });
    expect(planFieldUse('cola', 1, buffs)).toEqual({ ok: false, reason: 'same-buff' });
  });

  it('每场战斗（胜或败）都扣一场；3 场的麦乐鸡/可乐先消失，辣条仍剩 2 场', () => {
    let { buffs } = allBuffs();
    buffs = tickActiveBuffs(buffs);
    expect(buffs.map((buff) => [buff.itemId, buff.battlesLeft])).toEqual([
      ['spicy', 4],
      ['nuggets', 2],
      ['cola', 2],
    ]);
    buffs = tickActiveBuffs(tickActiveBuffs(buffs));
    expect(buffs.map((buff) => [buff.itemId, buff.battlesLeft])).toEqual([['spicy', 2]]);

    const victory = settleBattle(useField(buffRun(), 'nuggets'), {
      victory: true,
      party: [{ id: 'zhou-quan', hp: 40 }],
      enemies: [{ level: 1 }],
      itemsUsed: {},
    });
    expect(victory.run.activeBuffs[0]!.battlesLeft).toBe(2);
    const defeat = settleBattle(useField(buffRun(), 'cola'), {
      victory: false,
      party: [{ id: 'zhou-quan', hp: 0 }],
      enemies: [{ level: 1 }],
      itemsUsed: {},
    });
    expect(defeat.run.activeBuffs[0]!.battlesLeft).toBe(2);
  });

  it('旧档按 itemId + 物品定义恢复，不信任存档里的旧数值', () => {
    const run = normalizeRunState({
      ...starterRun(),
      activeBuffs: [
        { id: 'legacy-spicy', itemId: 'spicy', name: '旧名字', critBonus: 99, battlesLeft: 4 },
        { id: 'legacy-nuggets', itemId: 'nuggets', battlesLeft: 2 },
        { id: 'legacy-cola', itemId: 'cola', battlesLeft: 9 },
        { id: 'not-a-buff', itemId: 'bun', battlesLeft: 2 },
        { id: 'duplicate-spicy', itemId: 'spicy', battlesLeft: 1 },
      ],
    });
    expect(run).not.toBeNull();
    expect(run!.activeBuffs).toEqual([
      {
        id: 'legacy-spicy',
        itemId: 'spicy',
        name: '乃龙辣条',
        critBonus: 3,
        defenseBonus: 0,
        spdBonus: 0,
        battlesLeft: 4,
      },
      {
        id: 'legacy-nuggets',
        itemId: 'nuggets',
        name: '麦乐鸡',
        critBonus: 0,
        defenseBonus: 2,
        spdBonus: 0,
        battlesLeft: 2,
      },
      {
        id: 'legacy-cola',
        itemId: 'cola',
        name: '可乐',
        critBonus: 0,
        defenseBonus: 0,
        spdBonus: 3,
        // 上限按定义夹到 3 场。
        battlesLeft: 3,
      },
    ]);
  });

  it('0 场增益读档后被过滤，不会被夹成 1 场复活', () => {
    const run = normalizeRunState({
      ...starterRun(),
      activeBuffs: [
        { id: 'expired-spicy', itemId: 'spicy', battlesLeft: 0 },
        { id: 'expired-nuggets', itemId: 'nuggets', battlesLeft: 0 },
        { id: 'alive-cola', itemId: 'cola', battlesLeft: 2 },
      ],
    });
    expect(run).not.toBeNull();
    expect(run!.activeBuffs.map((buff) => [buff.itemId, buff.battlesLeft])).toEqual([['cola', 2]]);
  });

  it('加成文案只列非零项', () => {
    const { buffs } = allBuffs();
    const text = Object.fromEntries(buffs.map((buff) => [buff.itemId, buffBonusText(buff)]));
    expect(text).toEqual({ spicy: '暴击 +3', nuggets: '防御 +2', cola: '速度 +3' });
    expect(buffHudLabel([])).toBe('');
    expect(buffHudLabel([buffs[1]!])).toBe('防御 +2');
    expect(buffHudLabel(buffs)).toBe('增益 ×3');
  });
});

describe('有效属性：战斗、跑条、面板同源', () => {
  it('effectiveStatsForRun 在 statsForRun 上只加暴击 / 防御 / 速度', () => {
    const { run } = allBuffs();
    const character = run.party[0]!;
    const base = statsForRun(run, character);
    expect(base).toEqual(statsForLevel(1));
    expect(effectiveStatsForRun(run, character)).toEqual({
      ...base,
      crit: base.crit + 3,
      defense: base.defense + 2,
      spd: base.spd + 3,
    });
  });

  it('战斗队伍带上防御与速度，实际减伤和跑条随之变化', () => {
    const { run } = allBuffs();
    const base = statsForLevel(1);
    const [unit] = buildPartyFromRun(run);
    expect(unit).toMatchObject({
      crit: base.crit + 3,
      defense: base.defense + 2,
      spd: base.spd + 3,
    });

    const hit = (defense: number) =>
      computeDamage({ atk: 16, power: 1, backstab: false, guarding: false, defense });
    expect(hit(unit!.defense ?? 0)).toBe(hit(base.defense) - 2);
    expect(actionIntervalTicks(unit!.spd)).toBe(59);
    expect(actionIntervalTicks(unit!.spd)).toBeLessThan(actionIntervalTicks(base.spd));
  });

  it('角色页属性卡与摘要读同一份有效属性', () => {
    const { run } = allBuffs();
    const character = run.party[0]!;
    const effective = effectiveStatsForRun(run, character);
    const cards = attributeCards(run, character);
    expect(cards.find((card) => card.key === 'defense')?.value).toBe(`${effective.defense}`);
    expect(cards.find((card) => card.key === 'spd')?.value).toBe(`${effective.spd}`);
    expect(cards.find((card) => card.key === 'spd')?.current).toContain(`${actionIntervalTicks(effective.spd)} 刻`);
    expect(cards.find((card) => card.key === 'crit')?.value).toBe(`${effective.crit}`);
    expect(characterSummary(run, character).crit).toBe(effective.crit);
    // 持续效果是临时加成，不写成「本级成长」。
    expect(cards.every((card) => card.growth === 0)).toBe(true);
  });

  it('战斗状态窗逐项展开加成，不再一律写「暴击」', () => {
    const { run } = allBuffs();
    const unit = createBattle({ ...CH01_KITCHEN_BATTLE, party: buildPartyFromRun(run) }).party[0]!;
    const lines = statusLines(unit, run.activeBuffs).join('\n');
    expect(lines).toContain('▲ 乃龙辣条　暴击 +3');
    expect(lines).toContain('▲ 麦乐鸡　防御 +2');
    expect(lines).toContain('▲ 可乐　速度 +3');
    expect(lines).not.toContain('▲ 麦乐鸡　暴击 +0');
  });
});

describe('UI 不再写死暴击', () => {
  it('探索背包反馈按物品给加成文案', () => {
    const bag = new FieldBag(true);
    bag.write({ ...starterRun(), inventory: { nuggets: 1 } });
    const used = bag.use('nuggets');
    expect(used.ok).toBe(true);
    expect(used.message).toContain('防御 +2');
    expect(used.message).not.toContain('暴击');
  });

  it('战斗 HUD 多增益用「增益 ×N」，背包 / 菜单不写死暴击文案', () => {
    const hud = readFileSync('src/ui/battle-hud.ts', 'utf8');
    expect(hud).toContain('buffHudLabel(model.buffs)');
    const bag = readFileSync('src/app/field-bag.ts', 'utf8');
    expect(bag).toContain('buffBonusText(buff)');
    const menu = readFileSync('src/ui/rpg-menu.ts', 'utf8');
    expect(menu).toContain('buffBonusText(buff)');
    expect(menu).not.toContain('暴击 +${buff.critBonus}');
  });

  it('七个物品仍在同一张表里，物品页左列用滚动视口容纳触屏行高', () => {
    const run: RunStateV1 = {
      ...starterRun(),
      inventory: { phone: 1, spicy: 1, nuggets: 1, cola: 1, bun: 1, flour: 1, chip: 1 },
    };
    expect(itemRows(run, 'all').map((row) => row.id)).toEqual([
      'phone', 'spicy', 'nuggets', 'cola', 'bun', 'flour', 'chip',
    ]);
    const menu = readFileSync('src/ui/rpg-menu.ts', 'utf8');
    expect(menu).toContain('Scroll({ width: \'fill\', height: ITEM_LIST_VIEWPORT_HEIGHT }');
    // 视口高度按「总高 − 内边距 − 筛选行 − 间距」算，触屏七行靠滚动、桌面仍能一屏放下。
    expect(menu).toContain('ITEM_LIST_HEIGHT - 16 - AVM_THEME.controlHeight.sm');
  });
});
