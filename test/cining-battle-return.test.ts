import { describe, expect, it } from 'vitest';
import {
  CINING_KEY_HOLDER_ID,
  ciningBattleOutcome,
  ciningEngagedIds,
  ciningReturnPayload,
  ciningVictoryPreviewRun,
  readCiningCarryRun,
} from '../src/battle/data/cining-encounter';
import { previewRun, starterRun } from '../src/rpg/run-state';
import { maxHpForLevel } from '../src/rpg/level';

/**
 * 慈宁宫战斗的**返场判定**（2026-12-19 C3）。
 *
 * 返场只有两个决定：清哪些怪、给不给双齿铜钥。两条都必须满足：
 * - 失败 → 一只都不清（目标仍在），铜钥不给；
 * - 胜利 → 清掉本次真实参战的巡逻 id；铜钥只在**真实持钥来源**参战时给（其余金吾卫不给）；
 * - 预览 → 两条全空（不写盘的第二道保险：就算调用方漏判 preview，也不可能凭预览拿钥）。
 */

const KEY = CINING_KEY_HOLDER_ID;

describe('清怪：只清本次真实参战的巡逻', () => {
  it('胜利清掉全部参战 id（被追上时不止一只）', () => {
    const outcome = ciningBattleOutcome(
      { chasers: 2, kinds: ['eunuch', 'guard'], clearedIds: ['flower', 'guard-east'] },
      true,
    );
    expect(outcome.cleared).toEqual(['flower', 'guard-east']);
    expect(outcome.keyEarned).toBe(false);
  });

  it('失败一只都不清（未清怪，目标保留）', () => {
    const outcome = ciningBattleOutcome(
      { chasers: 2, keyHolder: true, clearedIds: [KEY, 'guard-east'] },
      false,
    );
    expect(outcome.cleared).toEqual([]);
    expect(outcome.keyEarned).toBe(false);
  });

  it('去重、丢空串：坏 id 不会变成「清掉一只空 id 的怪」', () => {
    const outcome = ciningBattleOutcome(
      { chasers: 1, clearedIds: ['guard-east', 'guard-east', '  ', '', 'flower'] },
      true,
    );
    expect(outcome.cleared).toEqual(['guard-east', 'flower']);
  });

  it('顶层便捷字段（clearedIds 不在 encounter 里）也能吃到', () => {
    expect(ciningBattleOutcome({ chasers: 1 }, true, ['guard-east']).cleared).toEqual(['guard-east']);
    // encounter 内的优先：两边都写时不合并、不各算一半。
    expect(
      ciningBattleOutcome({ chasers: 1, clearedIds: ['flower'] }, true, ['guard-east']).cleared,
    ).toEqual(['flower']);
    expect(ciningEngagedIds({ chasers: 1, clearedIds: ['flower'] }, ['guard-east'])).toEqual(['flower']);
  });

  it('不跨场累加：两场各自只回自己那一份（累积是场景的事）', () => {
    const first = ciningBattleOutcome({ chasers: 1, clearedIds: ['flower'] }, true);
    const second = ciningBattleOutcome({ chasers: 1, clearedIds: ['guard-east'] }, true);
    expect(first.cleared).toEqual(['flower']);
    expect(second.cleared).toEqual(['guard-east']);
  });
});

describe('铜钥：只有真实持钥来源 + 胜利才给', () => {
  it('参战 id 含 `key` 且胜利 → 给钥', () => {
    const outcome = ciningBattleOutcome({ chasers: 2, clearedIds: [KEY, 'guard-east'] }, true);
    expect(outcome.keyEarned).toBe(true);
    expect(outcome.cleared).toContain(KEY);
  });

  it('只打了别的金吾卫 → 不给钥（同型不算）', () => {
    const outcome = ciningBattleOutcome(
      { chasers: 1, kinds: ['guard'], clearedIds: ['guard-east'] },
      true,
    );
    expect(outcome.keyEarned).toBe(false);
  });

  it('探索侧漏填 keyHolder 但 id 里有 `key` 时仍然给（id 复核）', () => {
    expect(ciningBattleOutcome({ chasers: 1, clearedIds: [KEY] }, true).keyEarned).toBe(true);
  });

  it('探索侧标了 keyHolder 但不带 id 时也认（flag 权威）', () => {
    expect(ciningBattleOutcome({ chasers: 1, keyHolder: true }, true).keyEarned).toBe(true);
  });

  it('失败不给钥（就算参战名单里有持钥者）', () => {
    expect(ciningBattleOutcome({ chasers: 2, keyHolder: true, clearedIds: [KEY] }, false).keyEarned).toBe(
      false,
    );
  });
});

describe('预览周目 · carry.run 读写', () => {
  it('读得到背包/等级/HP（预览里换过装备、升过级的那份内存周目）', () => {
    const base = previewRun();
    const hp = maxHpForLevel(7);
    const carried = {
      ...base,
      inventory: { ...base.inventory, chip: 9 },
      party: base.party.map((character) => ({ ...character, level: 7, hp })),
    };
    const run = readCiningCarryRun({ maps: { cining: { completed: false } }, run: carried });
    expect(run).not.toBeNull();
    expect(run!.party[0]!.level).toBe(7);
    expect(run!.party[0]!.hp).toBe(hp);
    expect(run!.inventory.chip).toBe(9);
  });

  it('坏数据 / 没传 → null（退回 Lv.1 样本，不覆盖记忆）', () => {
    expect(readCiningCarryRun(undefined)).toBeNull();
    expect(readCiningCarryRun({})).toBeNull();
    expect(readCiningCarryRun({ run: 'nope' })).toBeNull();
    expect(readCiningCarryRun({ run: { version: 99 } })).toBeNull();
  });

  it('演示胜利周目 Lv.6、满血、带「解」（不然预览打不了）', () => {
    const run = ciningVictoryPreviewRun();
    expect(run.party[0]!.level).toBe(6);
    expect(run.party[0]!.hp).toBeGreaterThan(0);
    expect(starterRun().party[0]!.level).toBe(1);
  });
});

describe('返场 payload（交给 C2 的那一份）', () => {
  it('固定 retry=explore，带 victory / cleared / keyEarned', () => {
    const payload = ciningReturnPayload(
      { chasers: 2, keyHolder: true, clearedIds: [KEY, 'guard-east'] },
      { victory: true },
    );
    expect(payload).toEqual({
      retry: 'explore',
      victory: true,
      cleared: [KEY, 'guard-east'],
      keyEarned: true,
      preview: false,
    });
  });

  it('遇敌点原样带回（含 heading，C2 用它恢复八向）', () => {
    const payload = ciningReturnPayload(
      { chasers: 1, clearedIds: ['flower'] },
      { victory: false, point: { x: 480, y: 960, heading: 1.25 } },
    );
    expect(payload.point).toEqual({ x: 480, y: 960, heading: 1.25 });
    expect(payload.victory).toBe(false);
    expect(payload.cleared).toEqual([]);
  });

  it('预览：结果与正式同源，只多一个 preview 标记（内存跟随、不写盘由 C2 保证）', () => {
    const payload = ciningReturnPayload(
      { chasers: 2, keyHolder: true, clearedIds: [KEY, 'guard-east'] },
      { victory: true, preview: true, point: { x: 1, y: 2 } },
    );
    expect(payload.preview).toBe(true);
    // 预览里「打赢了」也要读到真实的下一拍：清怪名单与钥匙判定与正式完全一致。
    expect(payload.cleared).toEqual([KEY, 'guard-east']);
    expect(payload.keyEarned).toBe(true);
    // 落点照样带回去（预览场景靠它复位，但 C2 不会写存档）。
    expect(payload.point).toEqual({ x: 1, y: 2 });
  });

  it('伪造的援军/幻影 id 不会给钥（只认真实巡逻 id `key`）', () => {
    const outcome = ciningBattleOutcome(
      // 场上 4 + 援军 4 的编制：援军 id 是 `guard-cining#3` 这类幻影编号，不是巡逻 id。
      { chasers: 4, clearedIds: ['guard-cining#1', 'guard-cining#2', 'guard-east'] },
      true,
    );
    expect(outcome.keyEarned).toBe(false);
    expect(outcome.cleared).toEqual(['guard-cining#1', 'guard-cining#2', 'guard-east']);
    // 同样编制里只要有真正的 `key` 才给。
    expect(
      ciningBattleOutcome({ chasers: 4, clearedIds: ['guard-cining#1', KEY] }, true).keyEarned,
    ).toBe(true);
  });

  it('浏览器侧的回退 id 也能算（encounter 缺 clearedIds 时）', () => {
    const payload = ciningReturnPayload(
      { chasers: 1 },
      { victory: true, fallbackClearedIds: [KEY] },
    );
    expect(payload.cleared).toEqual([KEY]);
    expect(payload.keyEarned).toBe(true);
  });

  it('整份周目快照原样带回（胜利/失败/预览三条路都不丢机关与箱子）', () => {
    const carry = {
      maps: {
        cining: { westDoor: true, lions: [1, 2, 0, 3], cleared: ['flower'], explored: ['24,66'] },
      },
      bag: { chips: 3, opened: ['ch01.cining.01', 'ch01.cining.02'] },
    };
    const victory = ciningReturnPayload(
      { chasers: 2, clearedIds: ['guard-east'] },
      { victory: true, carry },
    );
    const defeat = ciningReturnPayload({ chasers: 2 }, { victory: false, carry });
    const preview = ciningReturnPayload({ chasers: 2 }, { victory: true, preview: true, carry });
    for (const payload of [victory, defeat, preview]) {
      expect(payload.carry).toEqual(carry);
    }
    // 只带回快照的真实内容：战斗不在这里合并/改写机关与箱子（那是 C2 的归约）。
    expect(victory.carry).toBe(carry);
    // 没传就不带：旧调用方（不传 carry）不受影响。
    expect('carry' in ciningReturnPayload({ chasers: 1 }, { victory: true })).toBe(false);
  });

  it('没有进战事实（空的 encounter）时不崩，也不凭空给东西', () => {
    const payload = ciningReturnPayload(null, { victory: true });
    expect(payload).toEqual({
      retry: 'explore',
      victory: true,
      cleared: [],
      keyEarned: false,
      preview: false,
    });
  });
});
