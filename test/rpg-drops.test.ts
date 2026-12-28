import { describe, expect, it } from 'vitest';
import {
  EMPTY_DROPS,
  ENEMY_DROP_TABLE,
  applyDrops,
  dropKeyForEnemy,
  dropLines,
  dropSummaryText,
  dropsForEncounter,
  dropsForEnemy,
  dropsForKitchenKind,
  exchangeChips,
  isEmptyDrops,
  mergeDrops,
} from '../src/rpg/drops';
import { CHIP_EXCHANGE_VALUE, CHIP_ITEM_ID, ITEM_DEFS, ITEM_ORDER, itemDef } from '../src/rpg/items';
import { fragmentCount } from '../src/rpg/fragments';
import { normalizeRunState, previewRun, starterRun } from '../src/rpg/run-state';
import { KITCHEN_ENEMY_TEMPLATES } from '../src/battle/data/kitchen-battle';

/**
 * 掉落（2026-12-16 任务 2，`docs/DESIGN-GROWTH.md` §4）。
 *
 * 这里锁的是**设计表的数量与档位**：改掉落就必须先改文档，再改这张测试的期望值。
 */

describe('掉落表（按 codexId）', () => {
  it('九种敌人的碎片与识能碎屑逐行对齐设计表', () => {
    const table = [
      ['cook-phantom', 'emo.calm.shard', 1],
      ['helper-phantom', 'emo.joy.shard', 1],
      ['eunuch-phantom', 'emo.angry.shard', 1],
      ['guard-phantom', 'emo.worry.shard', 1],
      // 慈宁宫 · 金吾卫：独立图鉴身份，掉落按正常幻影（忧虑残片 ×1 + 碎屑 ×1）。
      ['guard-cining', 'emo.worry.shard', 1],
      ['shade-phantom', 'emo.sad.shard', 1],
      // 矿工三单位统一勤奋残片 ×1 + 碎屑 ×2。
      ['miner.clear-unit', 'virtue.diligent.shard', 2],
      ['miner.patrol-unit', 'virtue.diligent.shard', 2],
      ['miner.guard-unit', 'virtue.diligent.shard', 2],
    ] as const;
    for (const [codexId, fragmentId, chips] of table) {
      expect(dropsForEnemy(codexId)).toEqual({
        fragments: { [fragmentId]: 1 },
        items: { chip: chips },
      });
    }
  });

  it('三种矿工统一掉勤奋的残片 ×1 + 识能碎屑 ×2', () => {
    for (const codexId of ['miner.clear-unit', 'miner.patrol-unit', 'miner.guard-unit'] as const) {
      const drop = dropsForEnemy(codexId);
      expect(drop.fragments).toEqual({ 'virtue.diligent.shard': 1 });
      expect(drop.items.chip).toBe(2);
      expect(ENEMY_DROP_TABLE[codexId]).toEqual({
        fragmentId: 'virtue.diligent.shard',
        chips: 2,
      });
    }
  });

  it('慈宁宫金吾卫按正常幻影掉忧虑的残片 ×1 + 识能碎屑 ×1', () => {
    const drop = dropsForEnemy('guard-cining');
    expect(drop.fragments).toEqual({ 'emo.worry.shard': 1 });
    expect(drop.items.chip).toBe(1);
    expect(ENEMY_DROP_TABLE['guard-cining']).toEqual({
      fragmentId: 'emo.worry.shard',
      chips: 1,
    });
    expect(ENEMY_DROP_TABLE['guard-forged']).toBeUndefined();
  });

  it('未知 codexId / 空值一律空掉落（坏档与新章节的怪不会凭空发东西）', () => {
    for (const value of ['', 'unknown-phantom', 'COOK-PHANTOM', null, undefined]) {
      expect(dropsForEnemy(value)).toEqual(EMPTY_DROPS);
      expect(isEmptyDrops(dropsForEnemy(value))).toBe(true);
    }
  });

  it('御膳房巡逻种类走模板的 type（唯一真值，不另抄一份 codexId）', () => {
    for (const kind of ['cook', 'helper', 'eunuch', 'guard'] as const) {
      expect(dropsForKitchenKind(kind)).toEqual(dropsForEnemy(KITCHEN_ENEMY_TEMPLATES[kind].type));
    }
    expect(dropsForKitchenKind('shade')).toEqual(dropsForEnemy('shade-phantom'));
  });
});

describe('遭遇战汇总', () => {
  it('逐只累加：两只御厨 = 两枚宁静残片 + 两枚识能碎屑', () => {
    const drop = dropsForEncounter([
      { codexId: 'cook-phantom', id: 'cook-phantom#1' },
      { codexId: 'cook-phantom', id: 'cook-phantom#2' },
    ]);
    expect(drop.fragments).toEqual({ 'emo.calm.shard': 2 });
    expect(drop.items).toEqual({ chip: 2 });
  });

  it('场上 + 援军一起算（编制里 reserve 的怪也算参战）', () => {
    const setup = {
      enemies: [
        { codexId: 'cook-phantom', id: 'cook-phantom#1' },
        { codexId: 'helper-phantom', id: 'helper-phantom#1' },
      ],
      reserve: [{ codexId: 'shade-phantom', id: 'shade-phantom#1' }],
    };
    const drop = dropsForEncounter([...setup.enemies, ...setup.reserve]);
    expect(drop.fragments).toEqual({
      'emo.calm.shard': 1,
      'emo.joy.shard': 1,
      'emo.sad.shard': 1,
    });
    expect(drop.items).toEqual({ chip: 3 });
  });

  it('key 优先 codexId，缺省退回 id；两者都没有 = 不掉', () => {
    expect(dropKeyForEnemy({ codexId: 'cook-phantom', id: 'whatever' })).toBe('cook-phantom');
    expect(dropKeyForEnemy({ id: 'miner.clear-unit' })).toBe('miner.clear-unit');
    expect(dropKeyForEnemy({ id: '' })).toBeNull();
    expect(dropsForEncounter([{ id: 'miner.clear-unit' }])).toEqual(
      dropsForEnemy('miner.clear-unit'),
    );
  });

  it('空场 / 全是未知怪 = 空掉落', () => {
    expect(dropsForEncounter([])).toEqual(EMPTY_DROPS);
    expect(dropsForEncounter([{ codexId: 'nobody' }])).toEqual(EMPTY_DROPS);
  });

  it('mergeDrops 合并同 id 并忽略 0/负数', () => {
    expect(
      mergeDrops([
        { fragments: { 'emo.joy.shard': 1 }, items: { chip: 1 } },
        { fragments: { 'emo.joy.shard': 2 }, items: { chip: -3 } },
        EMPTY_DROPS,
      ]),
    ).toEqual({ fragments: { 'emo.joy.shard': 3 }, items: { chip: 1 } });
    expect(mergeDrops([])).toBe(EMPTY_DROPS);
  });
});

describe('掉落入包（applyDrops）', () => {
  it('碎片与碎屑都进对应的库存，原 run 不被修改', () => {
    const run = starterRun();
    const next = applyDrops(run, dropsForEnemy('cook-phantom'));
    expect(next).not.toBe(run);
    expect(run.fragments).toEqual({});
    expect(run.inventory.chip).toBeUndefined();
    expect(fragmentCount(next.fragments, 'emo.calm.shard')).toBe(1);
    expect(next.inventory.chip).toBe(1);
    // 新物品亮标（与 `addItem` 同一口径）。
    expect(next.flags['new.chip']).toBe(true);
  });

  it('同一份掉落重复入包会累加（背刺掉落 + 胜利掉落互不覆盖）', () => {
    const once = applyDrops(starterRun(), dropsForEnemy('eunuch-phantom'));
    const twice = applyDrops(once, dropsForEnemy('eunuch-phantom'));
    expect(fragmentCount(twice.fragments, 'emo.angry.shard')).toBe(2);
    expect(twice.inventory.chip).toBe(2);
  });

  it('上限 99：碎片与碎屑都不会溢出', () => {
    const full = {
      ...starterRun(),
      fragments: { 'emo.joy.shard': 99 },
      inventory: { chip: 99 },
    };
    const next = applyDrops(full, dropsForEnemy('helper-phantom'));
    expect(fragmentCount(next.fragments, 'emo.joy.shard')).toBe(99);
    expect(next.inventory.chip).toBe(99);
  });

  it('未知碎片 id / 未知物品 id 不写进背包（坏表不会带进垃圾）', () => {
    const next = applyDrops(starterRun(), {
      fragments: { 'emo.nobody.shard': 3 },
      items: { 'not-an-item': 2 },
    });
    expect(next).toEqual(starterRun());
  });
});

describe('识能碎屑兑换（exchangeChips）', () => {
  it('1 枚 = 5 零钱，一次全换，库存与 new 标记一起清掉', () => {
    const run = { ...starterRun(), inventory: { chip: 3 }, money: 7, flags: { 'new.chip': true } };
    const result = exchangeChips(run);
    expect(result.ok).toBe(true);
    expect(result.chips).toBe(3);
    expect(result.money).toBe(3 * CHIP_EXCHANGE_VALUE);
    expect(result.run.money).toBe(7 + 15);
    expect(result.run.inventory.chip).toBeUndefined();
    expect(result.run.flags['new.chip']).toBeUndefined();
    // 原 run 不动。
    expect(run.inventory.chip).toBe(3);
    expect(run.money).toBe(7);
  });

  it('没有碎屑时 ok=false、原样返回（不白扣零钱、不改存档）', () => {
    const run = starterRun();
    const result = exchangeChips(run);
    expect(result).toMatchObject({ ok: false, chips: 0, money: 0 });
    expect(result.run).toBe(run);
  });

  it('兑换价与物品定义对得上（1 枚 = 5 零钱）', () => {
    expect(CHIP_EXCHANGE_VALUE).toBe(5);
    expect(ITEM_DEFS[CHIP_ITEM_ID].kind).toBe('exchange');
    expect(ITEM_DEFS[CHIP_ITEM_ID].name).toBe('识能碎屑');
    // 识能碎屑不是任何战斗入口的道具：它没有 field/battle/attack 上下文。
    expect(ITEM_DEFS[CHIP_ITEM_ID].contexts).toEqual([]);
    expect(ITEM_ORDER).toContain(CHIP_ITEM_ID);
    expect(itemDef(CHIP_ITEM_ID)?.useLabel).toBe('兑换');
  });
});

describe('掉落清单（dropLines / dropSummaryText）', () => {
  it('碎片在前、物品在后，文案是「名称 ×数量」', () => {
    const lines = dropLines(dropsForEnemy('miner.clear-unit'));
    expect(lines.map((line) => line.text)).toEqual(['勤奋的残片 ×1', '识能碎屑 ×2']);
    expect(lines.map((line) => line.kind)).toEqual(['fragment', 'item']);
    expect(dropSummaryText(dropsForEnemy('helper-phantom'))).toBe(
      '欢欣的残片 ×1 · 识能碎屑 ×1',
    );
  });

  it('多只怪按 56 件表顺序输出，不随插入顺序跳', () => {
    const drop = dropsForEncounter([
      { codexId: 'shade-phantom' },
      { codexId: 'cook-phantom' },
    ]);
    expect(dropLines(drop).map((line) => line.id)).toEqual(['emo.sad.shard', 'emo.calm.shard', 'chip']);
    expect(dropLines(EMPTY_DROPS)).toEqual([]);
    expect(dropSummaryText(EMPTY_DROPS)).toBe('');
  });
});

describe('旧档与预览兼容', () => {
  it('旧档（没有 fragments / money / chip）读取后照样能掉落与兑换', () => {
    const legacy = normalizeRunState({
      version: 1,
      party: [{ id: 'zhou-quan', level: 1, exp: 0, hp: 100, skillIds: [] }],
      inventory: { phone: 1 },
      flags: {},
      activeBuffs: [],
    });
    expect(legacy).not.toBeNull();
    if (!legacy) return;
    expect(legacy.fragments).toEqual({});
    expect(legacy.money).toBe(0);
    const withDrops = applyDrops(legacy, dropsForEnemy('guard-phantom'));
    expect(withDrops.inventory.chip).toBe(1);
    const exchanged = exchangeChips(withDrops);
    expect(exchanged.ok).toBe(true);
    expect(exchanged.run.money).toBe(5);
  });

  it('预览 run 带 2 枚识能碎屑（截图/兑换演示），但兑换只改样本', () => {
    const preview = previewRun();
    expect(preview.inventory.chip).toBe(2);
    const exchanged = exchangeChips(preview);
    expect(exchanged.run.money).toBe(2 * CHIP_EXCHANGE_VALUE);
    expect(preview.money).toBe(0);
  });
});
