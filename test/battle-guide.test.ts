import { describe, expect, it } from 'vitest';
import { nextBattleGuide, type BattleLesson } from '../src/story/battle-guide';

const ready = { kitchen: true, pending: false, will: true, attack: true, move: true, guard: true };
const guide = (state: Partial<typeof ready>, ...seen: BattleLesson[]) =>
  nextBattleGuide({ ...ready, ...state }, id => seen.includes(id));

describe('战斗实操指引', () => {
  it('金殿不教技能，即便剧情攻击键可点，也只按可用动作教移动、防御', () => {
    const palace = { kitchen: false };
    expect(guide(palace)).toBe('battle.order');
    expect(guide(palace, 'battle.order')).toBe('battle.move');
    expect(guide({ ...palace, move: false }, 'battle.order')).toBe('battle.guard');
    expect(guide(palace, 'battle.order', 'battle.move', 'battle.guard')).toBeNull();
  });
  it('御膳房复用已学进度，有相邻对手才教攻击', () => {
    expect(guide({}, 'battle.order')).toBe('battle.will');
    expect(guide({}, 'battle.order', 'battle.will')).toBe('battle.attack');
    expect(guide({ attack: false }, 'battle.order', 'battle.will')).toBe('battle.move');
    expect(guide({ attack: false, move: false, guard: false }, 'battle.order', 'battle.will')).toBeNull();
    expect(guide({}, 'battle.order', 'battle.will', 'battle.attack', 'battle.guard')).toBeNull();
  });
  it('未发生落点选择不教，实际进入落点选择时不混入其他步骤', () => {
    expect(guide({ pending: true })).toBe('battle.landing');
    expect(guide({ pending: true }, 'battle.landing')).toBeNull();
  });
});
