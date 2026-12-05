import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';
import { buildKitchenEncounter } from '../src/battle/data/kitchen-encounter';
import { uniqueEnemyNames } from '../src/battle/data/kitchen-battle';
import { CH01_FIRST_BATTLE } from '../src/battle/data/ch01-first';

/**
 * 开场终端卡（2026-12-05 用户要求）。
 *
 * 御膳房那张卡原来写着：
 *   目标：御厨·幻影 / 御厨·幻影 / 幻影·残影 / 幻影·残影
 *   中间：它是梦里的人，被惊醒时会露出铁皮。「解」已经在你手里。
 *   下面：点「攻击」选技能，再点敌人选目标；只打相邻点位。……
 *
 * 用户原话：「这里中间的介绍删了，下面的操作说明也删了。并且目标里重复的删掉。」
 * 金殿那张卡（清除协议）保留它自己的介绍与规则，别被我顺手一起删。
 */
describe('遭遇战开场卡', () => {
  it('御膳房只留目标：介绍与操作说明都是空', () => {
    expect(CH01_KITCHEN_BATTLE.intro.lines).toEqual([]);
    expect(CH01_KITCHEN_BATTLE.intro.ruleText).toBe('');
    expect(CH01_KITCHEN_BATTLE.intro.target).toBe('御厨·幻影 / 帮厨·幻影');
  });

  it('动态编制里同名幻影去重（两只御厨只写一次）', () => {
    const setup = buildKitchenEncounter({ chasers: 1, kinds: ['cook', 'cook'] });
    const names = setup.enemies.map((enemy) => enemy.name);
    expect(names.length).toBeGreaterThan(1);
    expect(setup.intro.target).toBe(uniqueEnemyNames(names));
    const parts = setup.intro.target.split(' / ');
    expect(new Set(parts).size).toBe(parts.length);
  });

  it('去重保持出场顺序，空名丢掉', () => {
    expect(uniqueEnemyNames(['御厨·幻影', '御厨·幻影', '幻影·残影'])).toBe('御厨·幻影 / 幻影·残影');
    expect(uniqueEnemyNames(['', '  ', '御厨·幻影'])).toBe('御厨·幻影');
    expect(uniqueEnemyNames([])).toBe('');
  });

  it('金殿清除协议那张卡保留自己的介绍与规则', () => {
    expect(CH01_FIRST_BATTLE.intro.lines.length).toBeGreaterThan(0);
    expect(CH01_FIRST_BATTLE.intro.ruleText.length).toBeGreaterThan(0);
  });

  it('卡片组件不画空块（空 Text 会顶出一截多余行距）', () => {
    const modal = readFileSync('src/ui/battle-ch01-modals.ts', 'utf8');
    expect(modal).toContain('if (introLines.length > 0)');
    expect(modal).toContain("const ruleText = (callbacks.ruleText ?? '你只能移动与防御。').trim();");
    expect(modal).toContain("if (ruleText !== '')");
  });
});
