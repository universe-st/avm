import { describe, expect, it, vi } from 'vitest';

/**
 * `attack-target` 要读主题令牌，`theme.ts` 会 import `@phaser-mvvm/phaser`（Node 里拉起 Phaser 会炸）。
 * 与 `test/avm-tokens.test.ts` 同一套挡法：只替换 `DARK_THEME` / `setTheme`。
 */
vi.mock('@phaser-mvvm/phaser', () => ({
  DARK_THEME: {
    name: 'dark',
    colors: {
      background: 0x000000,
      surface: 0x000000,
      surfaceAlt: 0x000000,
      surfaceHover: 0x000000,
      overlay: 0x000000,
      primary: 0x000000,
      primaryHover: 0x000000,
      primaryPressed: 0x000000,
      onPrimary: 0x000000,
      text: 0x000000,
      textMuted: 0x000000,
      textDisabled: 0x000000,
      border: 0x000000,
      borderStrong: 0x000000,
      focusRing: 0x000000,
      danger: 0x000000,
      success: 0x000000,
      warning: 0x000000,
    },
    fontFamily: 'mock',
    fontSize: { xs: 12, sm: 14, md: 16, lg: 20, xl: 24 },
    spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 },
    radius: { sm: 0, md: 3, lg: 6, pill: 999 },
    controlHeight: { sm: 32, md: 40, lg: 48 },
    borderWidth: 1,
    focusRingWidth: 2,
    motion: { enter: 160, exit: 120 },
  },
  setTheme: () => {},
}));
import {
  ATTACK_STATE_LABELS,
  attackStateFromReason,
  attackTargetHint,
  attackToneAlpha,
  attackToneColor,
  attackVerbFor,
  type AttackFeedbackState,
} from '../src/ui/attack-target';
import { AVM_STATE_COLORS, AVM_THEME } from '../src/theme/theme';

/**
 * A08 · 偷袭与攻击状态强化（2026-12-14）。
 *
 * 原文（《游戏界面与操作优化分析》530–556）的六态：
 * 没有目标 / 可以攻击 / 可以偷袭 / 敌人起疑 / 正在追击 / 伪装期间。
 * 这里只测纯映射与色板；场景接线与真实六态在
 * `test/ch01-kitchen-attack-feedback.test.ts` 与 Chromium 取证里。
 */
describe('A08 · 攻击目标状态纯函数', () => {
  it('五种可显示状态与 resolveEngagement().reason 一一对应', () => {
    expect(attackStateFromReason(null)).toBe('none');
    expect(attackStateFromReason('backstab')).toBe('backstab');
    expect(attackStateFromReason('suspicious')).toBe('suspicious');
    expect(attackStateFromReason('chase')).toBe('chase');
    expect(attackStateFromReason('proactive')).toBe('attack');
  });

  it('底部动作名只有偷袭/攻击，绝不把状态词混进去', () => {
    expect(attackVerbFor('backstab')).toBe('偷袭');
    expect(attackVerbFor('none')).toBe('攻击');
    expect(attackVerbFor('attack')).toBe('攻击');
    expect(attackVerbFor('suspicious')).toBe('攻击');
    expect(attackVerbFor('chase')).toBe('攻击');
  });

  it('头顶徽标只写目标 + 状态：名字保留，动作词不出现', () => {
    for (const state of ['backstab', 'attack', 'suspicious', 'chase'] as const) {
      const text = attackTargetHint('御厨', state);
      expect(text).toBe(`◆ 御厨 · ${ATTACK_STATE_LABELS[state]}`);
      expect(text).not.toContain('偷袭');
      expect(text).not.toContain('攻击');
      expect(text).not.toContain('[K]');
    }
    expect(ATTACK_STATE_LABELS).toEqual({
      attack: '交战',
      backstab: '背袭',
      suspicious: '先手',
      chase: '遭遇',
    });
  });

  it('六态颜色全部取主题令牌且彼此可分（没有目标 = 禁用灰）', () => {
    const states: AttackFeedbackState[] = ['none', 'attack', 'backstab', 'suspicious', 'chase'];
    const colors = states.map((state) => attackToneColor(state));
    expect(new Set(colors).size).toBe(states.length);
    expect(attackToneColor('none')).toBe(AVM_THEME.colors.textDisabled);
    expect(attackToneColor('backstab')).toBe(AVM_THEME.colors.focusRing);
    expect(attackToneColor('suspicious')).toBe(AVM_THEME.colors.warning);
    expect(attackToneColor('chase')).toBe(AVM_STATE_COLORS.chase);
    expect(attackToneColor('attack')).toBe(AVM_STATE_COLORS.attack);
  });

  it('目标高亮环：可偷袭最亮，普通攻击最克制，没有目标不画', () => {
    expect(attackToneAlpha('none')).toBe(0);
    expect(attackToneAlpha('backstab')).toBeGreaterThan(attackToneAlpha('attack'));
    expect(attackToneAlpha('chase')).toBeGreaterThan(attackToneAlpha('suspicious'));
  });
});
