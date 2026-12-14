import { computeDamage } from '../src/battle/core/damage';
import { resolveSkill } from '../src/battle/data/skills';
import { describe, expect, it } from 'vitest';
import { applyBattleAction } from '../src/battle/core/battle';
import { buildPreviewState } from '../src/battle/core/preview';
import { CH01_KITCHEN_BATTLE as setup } from '../src/battle/data/ch01-kitchen';
import { battleLogPage, battleSummary, LOG_PAGE_SIZE, strikeBadge } from '../src/ui/battle-log';

describe('B06 本场记录', () => {
  it('真实防御至战败保留第 1 条和同一行动的多条记录，新局独立', () => {
    const end = buildPreviewState(setup, 'defeat', 42);
    const fresh = buildPreviewState(setup, 'mid', 42);
    expect(end.log.length).toBeGreaterThan(24);
    expect(fresh.log).toHaveLength(2);
    expect(end.log[0]).toEqual(fresh.log[0]);
    expect(end.log.at(-1)?.text).toBe(setup.defeat.text);
    const last = battleLogPage(end.log, Infinity);
    expect(last.page).toBe(last.count);
    const read = Array.from({ length: last.count }, (_, i) => battleLogPage(end.log, i + 1).lines).flat();
    expect(read).toEqual(end.log.map((entry, i) => `${i + 1}　${entry.text}`));
    expect(battleLogPage(end.log.slice(0, LOG_PAGE_SIZE), 2).count).toBe(1);
    expect(battleLogPage(end.log, 0).page).toBe(1);
  });
  it('摘要跳过回合横幅和受击转身，全文保留，原状态不变', () => {
    const state = buildPreviewState(setup, 'mid', 1);
    expect(battleSummary(state.log)).toBe(state.log[0]!.text);
    const result = applyBattleAction(state, { kind: 'attack', targetId: state.enemies[0]!.id, skillId: 'player.jielitusi' }, setup);
    expect(result.state.log.at(-1)?.text).toContain('转过身');
    expect(battleSummary(result.state.log)).toContain('背袭');
    expect(state.log).toHaveLength(2);
  });
  it('长文只缩略摘要，保留开头与结果，完整页可查', () => {
    const text = '御厨·幻影、帮厨·幻影、御厨·幻影、帮厨·幻影还没反应过来——你先出手。';
    const log = [{ seq: 0, tone: 'normal' as const, text }];
    expect(battleSummary(log)).toMatch(/^御厨.*….*你先出手。$/);
    expect(battleLogPage(log, 1).lines).toEqual([`1　${text}`]);
    expect(battleSummary([])).toBe('');
  });
  it('背袭倍率与扣防前伤害同源，普通攻击走缺省倍率', () => {
    for (const multiplier of [resolveSkill('player.basic').backstabMultiplier,
      resolveSkill('player.jielitusi').backstabMultiplier, 2, 0.5]) {
      const damage = computeDamage({ atk: 10, power: 1, backstab: true, guarding: false,
        ...(multiplier === undefined ? {} : { backstabMultiplier: multiplier }) });
      expect(strikeBadge(false, true, multiplier)).toBe(`背袭 ×${damage / 10}`);
    }
  });
  it.each([[1, '背袭 ×1.5'], [67, '背袭 · 暴击'], [105, '']] as const)('种子 %i 以命中事件决定独立文字', (seed, expected) => {
    const state = buildPreviewState(setup, 'mid', seed);
    const { events } = applyBattleAction(state, { kind: 'attack', targetId: state.enemies[0]!.id, skillId: 'player.jielitusi' }, setup);
    const attack = events.find(e => e.kind === 'attack')!;
    expect(attack.dodged ? '' : strikeBadge(attack.crit, attack.backstab)).toBe(expected);
    expect(events.filter(e => e.kind === 'dodge')).toHaveLength(seed === 105 ? 1 : 0);
    expect(strikeBadge(true)).toBe('暴击');
    expect(strikeBadge(false)).toBe('');
  });
});
