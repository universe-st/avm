import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EMPTY_DROPS,
  dropLines,
  dropsForEncounter,
} from '../src/rpg/drops';
import {
  buildSettlementRows,
  buildSettlementView,
  buildVictoryRows,
  buildVictoryView,
  type BattleVictoryReport,
} from '../src/ui/battle-victory-view';

/**
 * 战斗胜利结算的掉落（2026-12-16 任务 2）。
 *
 * 口径：
 * - 掉落**单独一块**，不进 `rows`（`rows` 是旧结算文案的逐字契约）；
 * - 战败没有掉落；
 * - 场景按场上 + 援军汇总，预览只展示不写盘。
 */

const root = process.cwd();
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const battleScene = read('src/scenes/battle-ch01-scene.ts');
const modal = read('src/ui/battle-ch01-modals.ts');

const BASE: BattleVictoryReport = {
  expGained: 59,
  levelBefore: 1,
  expBefore: 0,
  levelAfter: 2,
  expAfter: 19,
  hp: 80,
  hpMax: 112,
  levelUps: [{ from: 1, to: 2, gains: { hp: 12, atk: 2 } }],
};

/** 御膳房双怪（御厨 + 帮厨）的胜利掉落。 */
const KITCHEN_DROPS = dropsForEncounter([
  { codexId: 'cook-phantom', id: 'cook-phantom#1' },
  { codexId: 'helper-phantom', id: 'helper-phantom#1' },
]);

describe('胜利结算视图带掉落', () => {
  it('把掉落拆成「名称 ×数量」的行，并保留一行兜底文本', () => {
    const view = buildVictoryView({ ...BASE, drops: dropLines(KITCHEN_DROPS) });
    // 碎片按 56 件表顺序（欢欣在宁静之前），物品在后。
    expect(view.drops.map((line) => line.text)).toEqual([
      '欢欣的残片 ×1',
      '宁静的残片 ×1',
      '识能碎屑 ×2',
    ]);
    expect(view.dropsText).toBe('欢欣的残片 ×1 · 宁静的残片 ×1 · 识能碎屑 ×2');
  });

  it('旧结算文案（rows）一个字都不变——掉落是独立的一块', () => {
    const without = buildVictoryRows(BASE);
    const withDrops = buildVictoryRows({ ...BASE, drops: dropLines(KITCHEN_DROPS) });
    expect(withDrops).toEqual(without);
    expect(withDrops.join('\n')).not.toContain('残片');
    expect(buildSettlementRows({ ...BASE, drops: [] }, 'victory')).toEqual(without);
  });

  it('没有 drops 字段（旧调用方 / 战败）→ 空数组，不炸也不显示空块', () => {
    const view = buildVictoryView(BASE);
    expect(view.drops).toEqual([]);
    expect(view.dropsText).toBe('');
    const defeat = buildSettlementView(
      { ...BASE, expGained: 5, levelBefore: 1, levelAfter: 1, levelUps: [], hp: 100, hpMax: 100 },
      'defeat',
    );
    expect(defeat.drops).toEqual([]);
  });

  it('未知 codexId 的掉落是空的（坏数据不会在卡上列出垃圾行）', () => {
    const none = dropsForEncounter([{ codexId: 'nobody' }]);
    expect(none).toBe(EMPTY_DROPS);
    expect(dropLines(none)).toEqual([]);
    expect(buildVictoryView({ ...BASE, drops: dropLines(none) }).drops).toEqual([]);
  });
});

describe('战斗场景接线（源码级）', () => {
  const settle = (() => {
    const from = battleScene.indexOf('private settleBattleOnce');
    const to = battleScene.indexOf('private settlementReport');
    return battleScene.slice(from, to);
  })();

  it('按场上 + 援军汇总掉落，战败为空', () => {
    expect(settle).toContain('const enemies = [...this.setup.enemies, ...(this.setup.reserve ?? [])];');
    expect(settle).toContain('this.settlementDrops = victory ? dropsForEncounter(enemies) : EMPTY_DROPS;');
  });

  it('预览分支不落盘（慈宁宫只在内存里推进入包），演示掉落仍进报告', () => {
    const previewAt = settle.indexOf('if (this.preview) {');
    expect(previewAt).toBeGreaterThanOrEqual(0);
    // 非预览：结算后入包并写一份存档（只写一次）——原掉落行为不变。
    const applyAt = settle.indexOf('const nextRun = applyDrops(result.run, this.settlementDrops);');
    expect(applyAt).toBeGreaterThan(previewAt);
    expect(settle).toContain('saveRunState(nextRun);');
    expect(settle.split('saveRunState').length - 1).toBe(1);
    // 预览分支：一次存档都不写。
    const previewBranch = settle.slice(previewAt, settle.indexOf('}', settle.indexOf('return;', previewAt)));
    expect(previewBranch).toContain('return;');
    expect(previewBranch).not.toContain('saveRunState');
    /**
     * 慈宁宫预览要把这份内存周目推进到战后（2026-12-19 复核：carry.run 要能带回探索预览），
     * 但只限 `isCining`、只改内存；御膳房/金殿的预览行为保持原样（分支里没有别的 applyDrops）。
     */
    expect(previewBranch).toContain('if (this.isCining) this.run = applyDrops(result.run, this.settlementDrops);');
    expect(previewBranch.split('applyDrops').length - 1).toBe(1);
  });

  it('掉落挂在 settlementReport 上（面板从报告取，不自己算第二遍）', () => {
    const report = battleScene.slice(
      battleScene.indexOf('private settlementReport'),
      battleScene.indexOf('private startVictoryBgm'),
    );
    expect(report).toContain('drops: dropLines(this.settlementDrops),');
  });

  it('每场重开清空上一场的掉落', () => {
    const resetRun = battleScene.slice(
      battleScene.indexOf('private resetRun'),
      battleScene.indexOf('private resetRun') + 800,
    );
    expect(resetRun).toContain('this.settlementDrops = EMPTY_DROPS;');
    expect(resetRun).toContain('this.battleSettled = false;');
  });

  it('不改经验 / HP 结算公式：settleBattle 的入参仍是原来的几项', () => {
    expect(settle).toContain('itemsUsed: this.state.itemsUsed,');
    expect(settle).toContain('party: this.state.party.map((unit) => ({ id: unit.id, hp: unit.hp })),');
    expect(settle).not.toContain('expGained =');
  });
});

describe('结算面板（源码级）', () => {
  it('胜利卡有掉落块；战败卡没有', () => {
    const victory = modal.slice(modal.indexOf('export function openBattleVictory('));
    expect(victory).toContain('composeDropsBlock(view, reveal, theme)');
    const defeat = modal.slice(
      modal.indexOf('export function openBattleDefeat('),
      modal.indexOf('export function openBattleVictory('),
    );
    expect(defeat).not.toContain('composeDropsBlock');
  });

  it('动作名来自纯数据：名称由 rpg/drops 解析，UI 不认识 id', () => {
    const block = modal.slice(
      modal.indexOf('function composeDropsBlock('),
      modal.indexOf('function flashedLevel('),
    );
    expect(block).toContain('view.drops.length === 0');
    expect(block).toContain('line.name');
    expect(block).toContain('line.count');
    // 不写死颜色/资源 key：竖条用主题令牌。
    expect(block).toContain('theme.colors.focusRing');
    expect(block).not.toMatch(/0x[0-9a-f]{6}/i);
  });
});