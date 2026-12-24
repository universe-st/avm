import { computeDamage } from '../src/battle/core/damage';
import { resolveSkill } from '../src/battle/data/skills';
import { describe, expect, it } from 'vitest';
import { applyBattleAction } from '../src/battle/core/battle';
import { buildPreviewState } from '../src/battle/core/preview';
import { CH01_KITCHEN_BATTLE as setup } from '../src/battle/data/ch01-kitchen';
import { battleLogPage, battleSummary, LOG_PAGE_SIZE, strikeBadge, summarizeBattleText } from '../src/ui/battle-log';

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

describe('底栏摘要不拦腰截断结果括注（2026-12-24 战斗反馈精修）', () => {
  it('背袭命中的「（-伤害 · 背袭 ×倍率）」结果完整保留，动作名缩成前缀', () => {
    expect(summarizeBattleText('解离突刺从背后扎进去（-23 · 背袭 ×1.5）。')).toBe('解离突刺从…（-23 · 背袭 ×1.5）。');
    expect(summarizeBattleText('普通攻击从背后扎进去（-18 · 背袭 ×1.5）。')).toBe('普通攻击从…（-18 · 背袭 ×1.5）。');
  });
  it('投掷记录保留暴击点括注', () => {
    expect(summarizeBattleText('你把方便面粉包砸在御厨·幻影脸上（-12 · 暴击 −3）。')).toBe('你把方便面粉包…（-12 · 暴击 −3）。');
  });
  it('慈宁宫混编名单去掉句中括注、尾巴从分隔符之后起（不再出现「矿工伪造）挡住了去路」）', () => {
    const text = '太监·幻影、太监·幻影、金吾卫（矿工伪造）、金吾卫（矿工伪造）挡住了去路。';
    const summary = summarizeBattleText(text);
    expect(summary).toBe('太监·幻影、太监·幻…金吾卫挡住了去路。');
    expect(summary).not.toMatch(/[）)]/);
    expect(summary.length).toBeLessThanOrEqual(22);
  });
  it('放得下的一律原样返回（不丢字、不加省略号）', () => {
    for (const text of [
      '解离突刺命中正面（-13）。',
      '菜刀横扫命中左（-8 · 防御减半）。',
      '热油泼洒命中左（-11 · 暴击）。',
      '御厨·幻影从边上挤了进来。',
      '解离突刺擦过——帮厨·幻影闪到左上。',
    ]) expect(summarizeBattleText(text)).toBe(text);
  });
  it('括注本身过长时去掉括注保留动作句，不出现半截括号', () => {
    const summary = summarizeBattleText('解离突刺从背后扎进去（-23 · 背袭 ×1.5 · 暴击）。');
    expect(summary).toBe('解离突刺从背后扎进去。');
    expect(summary).not.toMatch(/（|）/);
  });
  it('兜底留头尾时尾巴不带起首分隔符或孤立右括号', () => {
    const summary = summarizeBattleText('我把方便面粉包砸在御厨·幻影脸上，然后看着它慢慢散掉。');
    expect(summary).toContain('…');
    expect(summary).not.toMatch(/…[）)、，。；：·\s]/);
    expect(summary.length).toBeLessThanOrEqual(22);
  });
});
