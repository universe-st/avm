import { describe, expect, it } from 'vitest';
import {
  DEFEAT_EXP_BADGE,
  defeatPresentation,
  buildSettlementRows,
  buildSettlementView,
  buildVictoryRows,
  buildVictoryView,
  expSnapshotAt,
  gainChips,
  levelUpFraction,
  settlementExpBadge,
  settlementExpLabel,
  settlementHpText,
  victoryTimeline,
  type BattleVictoryReport,
} from '../src/ui/battle-victory-view';

/** 邮件 uid=239 的实机样本：Lv.1 → Lv.2，经验 +59，生命 80/112。 */
const EMAIL_SAMPLE: BattleVictoryReport = {
  expGained: 59,
  levelBefore: 1,
  expBefore: 0,
  levelAfter: 2,
  expAfter: 19,
  hp: 80,
  hpMax: 112,
  levelUps: [{ from: 1, to: 2, gains: { hp: 12, atk: 2, defense: 1, crit: 1 } }],
};

describe('胜利结算文案（buildVictoryRows）', () => {
  it('信息与旧 settlementLines 逐字一致：经验 / 升级 / 属性成长 / 当前生命', () => {
    expect(buildVictoryRows(EMAIL_SAMPLE)).toEqual([
      '获得经验 +59',
      'Lv.1 → Lv.2',
      '生命 +12 · 攻击 +2 · 防御 +1 · 暴击 +1',
      '生命 80/112',
    ]);
  });

  it('没有升级时保留当前等级一行', () => {
    const report: BattleVictoryReport = {
      ...EMAIL_SAMPLE,
      expGained: 5,
      levelBefore: 2,
      expBefore: 10,
      levelAfter: 2,
      expAfter: 15,
      levelUps: [],
    };
    expect(buildVictoryRows(report)).toEqual(['获得经验 +5', 'Lv.2', '生命 80/112']);
  });

  it('多级连升逐级列出一行等级，再列该级成长', () => {
    const report: BattleVictoryReport = {
      ...EMAIL_SAMPLE,
      expGained: 200,
      levelAfter: 3,
      expAfter: 65,
      levelUps: [
        { from: 1, to: 2, gains: { hp: 12, atk: 2 } },
        { from: 2, to: 3, gains: { hp: 12, crit: 1 } },
      ],
    };
    expect(buildVictoryRows(report)).toEqual([
      '获得经验 +200',
      'Lv.1 → Lv.2',
      '生命 +12 · 攻击 +2',
      'Lv.2 → Lv.3',
      '生命 +12 · 暴击 +1',
      '生命 80/112',
    ]);
  });

  it('成长片段只保留非 0 项，并固定属性顺序', () => {
    expect(gainChips({ crit: 1, hp: 12, spd: 0 }).map((chip) => chip.text)).toEqual([
      '生命 +12',
      '暴击 +1',
    ]);
  });
});

describe('经验条滚动（expSnapshotAt）', () => {
  it('滚动起点就是战前经验', () => {
    expect(expSnapshotAt(1, 12, 0)).toEqual({ level: 1, exp: 12, need: 40, ratio: 12 / 40 });
  });

  it('升级瞬间回到新一级的 0 经验', () => {
    expect(expSnapshotAt(1, 0, 39)).toMatchObject({ level: 1, exp: 39 });
    expect(expSnapshotAt(1, 0, 40)).toEqual({ level: 2, exp: 0, need: 95, ratio: 0 });
  });

  it('滚动终点与战后 RunState 对齐', () => {
    expect(expSnapshotAt(1, 0, EMAIL_SAMPLE.expGained)).toEqual({
      level: 2,
      exp: 19,
      need: 95,
      ratio: 19 / 95,
    });
  });

  it('连续跨两级也按阈值逐级结算', () => {
    // Lv.1 → Lv.2 需 40，Lv.2 → Lv.3 需 95，共 135。
    expect(expSnapshotAt(1, 0, 135)).toMatchObject({ level: 3, exp: 0 });
    expect(expSnapshotAt(1, 0, 136)).toMatchObject({ level: 3, exp: 1 });
  });

  it('非法/负数增量被夹到 0，比例永不超过 1', () => {
    expect(expSnapshotAt(1, 0, -10)).toMatchObject({ level: 1, exp: 0 });
    expect(expSnapshotAt(1, 0, Number.NaN)).toMatchObject({ level: 1, exp: 0 });
    const snap = expSnapshotAt(1, 0, 39);
    expect(snap.ratio).toBeGreaterThanOrEqual(0);
    expect(snap.ratio).toBeLessThanOrEqual(1);
  });
});

describe('升级高光时机（levelUpFraction）', () => {
  it('第一次升级发生在本次经验的 40/59', () => {
    expect(levelUpFraction(EMAIL_SAMPLE)).toBeCloseTo(40 / 59, 6);
  });

  it('不升级 / 没经验时不安排高光', () => {
    expect(levelUpFraction({ ...EMAIL_SAMPLE, levelUps: [] })).toBeNull();
    expect(levelUpFraction({ ...EMAIL_SAMPLE, expGained: 0 })).toBeNull();
  });

  it('从半管经验起步时升级来得更早', () => {
    const report: BattleVictoryReport = {
      ...EMAIL_SAMPLE,
      expBefore: 30,
      expGained: 20,
    };
    expect(levelUpFraction(report)).toBeCloseTo(10 / 20, 6);
  });
});

describe('面板视图（buildVictoryView）', () => {
  it('把实机样本拆成经验块 / 升级块 / 生命条', () => {
    const view = buildVictoryView(EMAIL_SAMPLE);
    expect(view.rows).toEqual(buildVictoryRows(EMAIL_SAMPLE));
    expect(view.start).toMatchObject({ level: 1, exp: 0, need: 40, ratio: 0 });
    expect(view.end).toMatchObject({ level: 2, exp: 19, need: 95 });
    expect(view.levelUps).toHaveLength(1);
    expect(view.levelUps[0]).toEqual({
      text: 'Lv.1 → Lv.2',
      chips: [
        { label: '生命', text: '生命 +12' },
        { label: '攻击', text: '攻击 +2' },
        { label: '防御', text: '防御 +1' },
        { label: '暴击', text: '暴击 +1' },
      ],
    });
    expect(view.hp).toEqual({ text: '生命 80/112', ratio: 80 / 112 });
    expect(view.levelUpAt).toBeCloseTo(40 / 59, 6);
  });

  it('生命条比例夹在 0..1（异常数据也不会画出负条）', () => {
    expect(buildVictoryView({ ...EMAIL_SAMPLE, hp: 0 }).hp.ratio).toBe(0);
    expect(buildVictoryView({ ...EMAIL_SAMPLE, hp: 999 }).hp.ratio).toBe(1);
    expect(buildVictoryView({ ...EMAIL_SAMPLE, hpMax: 0 }).hp.ratio).toBe(0);
  });
});

describe('动画节拍（victoryTimeline）', () => {
  it('reduced 下全部为 0：直接落终态，不抖不闪', () => {
    expect(victoryTimeline(true)).toEqual({
      baseDelayMs: 0,
      staggerMs: 0,
      fadeMs: 0,
      counterDelayMs: 0,
      counterMs: 0,
      flashMs: 0,
    });
  });

  it('正常模式有错峰、有滚动，且总时长控制在 1.5s 内', () => {
    const t = victoryTimeline(false);
    expect(t.staggerMs).toBeGreaterThan(0);
    expect(t.fadeMs).toBeGreaterThan(0);
    expect(t.counterMs).toBeGreaterThan(0);
    expect(t.baseDelayMs + t.counterDelayMs + t.counterMs).toBeLessThan(1500);
  });
});

/**
 * 失败结算（2026-12-12 邮件 uid=257）。
 *
 * 失败卡与胜利卡共用同一份数值逻辑：`buildSettlementView(report, 'defeat')` 只换文案标签
 * （「经验 +N（战败 · 仅 10%）」「生命 已恢复至 X/X」），经验条/升级块的算法完全一致。
 */
describe('失败结算视图（buildSettlementView · defeat）', () => {
  /** Lv.1 打双怪 59 经验 → 战败只拿 5（5.9 向下取整），回满血 100/100。 */
  const DEFEAT_SAMPLE: BattleVictoryReport = {
    expGained: 5,
    levelBefore: 1,
    expBefore: 0,
    levelAfter: 1,
    expAfter: 5,
    hp: 100,
    hpMax: 100,
    levelUps: [],
  };

  it('金殿按剧情呈现，经验条与回满生命和同一份败局报告一致', () => {
    const story = defeatPresentation(true, true);
    expect(story).toMatchObject({ kind: 'story', title: '清除协议启动', caption: '金殿 · 剧情事件' });
    const view = buildSettlementView(DEFEAT_SAMPLE, story.kind);
    expect(view.rows).toEqual(['经验 +5（剧情 · 10%）', 'Lv.1', '生命 已恢复至 100/100']);
    expect(view.end).toEqual(buildSettlementView(DEFEAT_SAMPLE, 'defeat').end);
    expect(view.hpValueText).toBe('已恢复至 100/100');
    expect(JSON.stringify([story, view])).not.toMatch(/战败|失败|重试/);
  });

  it('提前耗尽生命不虚报协议，普通遭遇也不误套剧情', () => {
    expect(defeatPresentation(true, false)).toMatchObject({ kind: 'story', title: '梦域连接中断' });
    for (const protocol of [true, false]) {
      expect(defeatPresentation(false, protocol)).toMatchObject({ kind: 'defeat', title: '遭遇战败' });
    }
  });

  it('文案带「战败 · 仅 10%」与「生命 已恢复至」', () => {
    expect(buildSettlementRows(DEFEAT_SAMPLE, 'defeat')).toEqual([
      '经验 +5（战败 · 仅 10%）',
      'Lv.1',
      '生命 已恢复至 100/100',
    ]);
    expect(settlementExpLabel('defeat')).toBe('经验');
    expect(settlementExpBadge('defeat')).toBe(DEFEAT_EXP_BADGE);
    expect(settlementHpText(100, 100, 'defeat')).toBe('生命 已恢复至 100/100');
  });

  it('经验条仍然从战前滚到战后（与胜利同一套 expSnapshotAt）', () => {
    const view = buildSettlementView(DEFEAT_SAMPLE, 'defeat');
    expect(view.kind).toBe('defeat');
    expect(view.start).toMatchObject({ level: 1, exp: 0, need: 40, ratio: 0 });
    expect(view.end).toMatchObject({ level: 1, exp: 5, need: 40, ratio: 5 / 40 });
    expect(view.expGained).toBe(5);
    expect(view.hp).toEqual({ text: '生命 已恢复至 100/100', ratio: 1 });
    expect(view.hpValueText).toBe('已恢复至 100/100');
  });

  it('10% 经验升级时照样出升级块，生命按新上限回满', () => {
    const view = buildSettlementView(
      {
        expGained: 2,
        levelBefore: 1,
        expBefore: 39,
        levelAfter: 2,
        expAfter: 1,
        hp: 112,
        hpMax: 112,
        levelUps: [{ from: 1, to: 2, gains: { hp: 12, atk: 2 } }],
      },
      'defeat',
    );
    expect(view.rows).toEqual([
      '经验 +2（战败 · 仅 10%）',
      'Lv.1 → Lv.2',
      '生命 +12 · 攻击 +2',
      '生命 已恢复至 112/112',
    ]);
    expect(view.levelUps).toEqual([
      { text: 'Lv.1 → Lv.2', chips: [{ label: '生命', text: '生命 +12' }, { label: '攻击', text: '攻击 +2' }] },
    ]);
    expect(view.hpValueText).toBe('已恢复至 112/112');
    expect(view.hp.ratio).toBe(1);
  });

  it('0 经验（本场 <10）不崩：经验条停在战前', () => {
    const view = buildSettlementView(
      { ...DEFEAT_SAMPLE, expGained: 0, expBefore: 7, expAfter: 7, hp: 100, hpMax: 100 },
      'defeat',
    );
    expect(view.rows[0]).toBe('经验 +0（战败 · 仅 10%）');
    expect(view.start).toEqual(view.end);
    expect(view.levelUps).toEqual([]);
  });

  it('胜利视图与 settlement(victory) 完全一致（不复制第二套公式）', () => {
    const victory = buildVictoryView(EMAIL_SAMPLE);
    const settlement = buildSettlementView(EMAIL_SAMPLE, 'victory');
    expect(settlement).toEqual(victory);
    expect(settlement.kind).toBe('victory');
    expect(settlement.expLabel).toBe('获得经验');
    expect(settlement.expBadge).toBeNull();
    expect(settlement.hpValueText).toBe('80/112');
  });
});
