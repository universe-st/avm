import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * 键盘 / 滚轮接线护栏（2026-12-05 邮件 236）。
 *
 * 需求原文：「网页端应该关闭滚轮操作。潜行快捷键设置为 shift，偷袭快捷键设置为 K」。
 * 这里守的是「按钮/提示与实际键位不能各写一份」以及「滚轮默认行为真的被关掉」。
 */
describe('御膳房输入绑定', () => {
  const scene = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');
  const main = readFileSync('src/main.ts', 'utf8');
  const base = readFileSync('src/explore/explore-scene.ts', 'utf8');

  it('偷袭键是 K、潜行键是 Shift，而且注册/注销对称', () => {
    expect(scene).toContain("const BACKSTAB_KEY = 'K'");
    // 键位注册/注销统一在公共 ExploreScene 基类；偷袭键处理动作名是 onAttackKey。
    expect(base).toContain('keyboard.on(`keydown-${BACKSTAB_KEY}`, this.onAttackKey, this)');
    expect(base).toContain("keyboard.on('keydown-SHIFT', this.onSneakKey, this)");
    expect(base).toContain('keyboard.off(`keydown-${BACKSTAB_KEY}`, this.onAttackKey, this)');
    expect(base).toContain("keyboard.off('keydown-SHIFT', this.onSneakKey, this)");
  });

  it('提示文案用同一个 BACKSTAB_KEY，不在别处手写 J', () => {
    // A08 起动作名由六态映射给出（偷袭/攻击），键位仍只认 BACKSTAB_KEY。
    expect(scene).toContain('interactHint(attackVerbFor(');
    expect(scene).toContain('BACKSTAB_KEY');
    expect(scene).not.toContain("keydown-J");
  });

  it('网页端滚轮不再触发浏览器默认行为（页面滚动/手势缩放）', () => {
    expect(main).toContain('preventDefaultWheel: true');
  });
});
