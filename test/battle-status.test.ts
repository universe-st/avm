import { describe, expect, it } from 'vitest';
import { createBattle } from '../src/battle/core/battle';
import { CH01_KITCHEN_BATTLE as setup } from '../src/battle/data/ch01-kitchen';
import { CH01_FIRST_BATTLE } from '../src/battle/data/ch01-first';
import { buildPartyFromRun } from '../src/battle/data/party';
import { LEVEL_CAP, statsForLevel } from '../src/rpg/level';
import { previewRun, useFieldItem } from '../src/rpg/run-state';
import { critLoss, lifeFrame, statusLines, willFill } from '../src/ui/battle-status';

describe('B02 战斗状态', () => {
  it('受击立即减实血，残影先停再缩，归零不留底', () => {
    expect(lifeFrame(1, 0.2, 0.3)).toEqual({ solid: 0.2, edge: 1, healing: false });
    expect(lifeFrame(1, 0.2, 0.7).edge).toBeGreaterThan(0.2);
    expect(lifeFrame(1, 0.2, 0.7).edge).toBeLessThan(1);
    expect(lifeFrame(0.7, 0, 1)).toEqual({ solid: 0, edge: 0, healing: false });
  });

  it('治疗只增长新增部分，完成时实血覆盖增长条', () => {
    expect(lifeFrame(0.5, 1, 0.5)).toEqual({ solid: 0.5, edge: 0.75, healing: true });
    expect(lifeFrame(0.5, 1, 1).solid).toBe(1);
  });

  it('七格意志独立变化，消耗与回复方向相反，空格和满格不抖动', () => {
    const row = (a: number, b: number) => Array.from({ length: 7 }, (_, i) => willFill(i, a, b, 0.25));
    expect(row(2, 1)).toEqual([1, 0.75, 0, 0, 0, 0, 0]);
    expect(row(1, 2)).toEqual([1, 0.25, 0, 0, 0, 0, 0]);
    expect(row(7, 7)).toEqual(Array(7).fill(1));
  });

  it('金殿没有意志提示，保留闪避点与同源百分比', () => {
    const lines = statusLines(createBattle(CH01_FIRST_BATTLE).party[0]!, []).join('');
    expect(lines).not.toContain('意志');
    expect(lines).toContain('闪避 1　闪避率 1.5%');
  });

  it('满级辣条持续增益计入暴击一次，说明读取当前生命和防御状态', () => {
    const run = previewRun();
    const result = useFieldItem({ ...run, party: run.party.map(p => ({ ...p, level: LEVEL_CAP })) }, 'spicy');
    if (!result.ok) throw Error(result.reason);
    const unit = createBattle({ ...setup, party: buildPartyFromRun(result.run) }).party[0]!;
    const lines = statusLines({ ...unit, guarding: true }, result.run.activeBuffs).join('');
    expect(lines).toContain('生命 100/688');
    expect(lines).toContain('意志 7/7');
    expect(lines).toContain('防御中');
    expect(lines).toContain('乃龙辣条');
    expect(lines).toContain(`暴击 ${statsForLevel(LEVEL_CAP).crit + 3}　`);
  });

  it('暴击减益按目标实例累计，增援和同名单位不串值', () => {
    const enemy = createBattle(setup).enemies[0]!;
    expect(critLoss(setup, enemy)).toBe(0);
    expect(critLoss(setup, { ...enemy, crit: enemy.crit - 6 })).toBe(6);
    expect(critLoss(setup, { ...enemy, crit: 0, id: 'other' })).toBe(0);
    expect(critLoss({ ...setup, enemies: [], reserve: setup.enemies }, { ...enemy, crit: 0 })).toBe(enemy.crit);
  });
});

// Phaser 场景不能在 Node 中直接挂载，行为另由六视口 Chromium 交互验证。
describe('B02 状态窗接线', () => {
  it('战场与指令共用模态守卫，取消选点后重收可聚焦按钮', async () => {
    const { readFileSync } = await import('node:fs');
    const scene = readFileSync('src/scenes/battle-ch01-scene.ts', 'utf8');
    for (const method of ['playerAction', 'onAttack', 'onMove', 'onItem', 'openCodex', 'onSlotPointer', 'onEnemyPointer']) {
      const start = scene.indexOf(`private ${method}(`);
      expect(start).toBeGreaterThan(0);
      expect(scene.slice(start, scene.indexOf('\n  }', start))).toContain('if (this.hasBattleModal()) return;');
    }
    expect(scene).toContain('this.statusModal !== null');
    expect(scene).toContain('this.mvvm.focus.refresh()');
    expect(scene).toContain("this.statusModal?.close('scene')");
  });
});
