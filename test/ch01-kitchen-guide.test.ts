import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  kitchenGuideBearing,
  kitchenGuideTarget,
  type KitchenGuideInput,
} from '../src/story/ch01-kitchen-guide';

/**
 * 邮件 254 第 4 条：追踪段脚下指引盘的**目标选择**。
 *
 * 场景里那圈盘/箭头靠肉眼验收，但「指谁、什么时候改指、什么时候收起来」
 * 是规则，必须在这里守住——尤其是「跟随段不许指老麦」（AGENTS §44）。
 */
const base: KitchenGuideInput = {
  phase: 'pair',
  hidden: null,
  suspectStarted: false,
  disguised: false,
};

describe('指引盘目标 · 纯函数', () => {
  it('第三幕跟随 → 指向队尾的老肯', () => {
    expect(kitchenGuideTarget(base)).toBe('ken');
  });

  it('目标切到草堆（灶台幕、还没躲、老肯还没起疑）→ 指向草堆', () => {
    expect(
      kitchenGuideTarget({ ...base, phase: 'haystack', suspectStarted: false }),
    ).toBe('hay');
  });

  it('躲进草堆之后不再指路', () => {
    expect(
      kitchenGuideTarget({ ...base, phase: 'haystack', hidden: 'hide.hay' }),
    ).toBeNull();
  });

  it('老肯已经起疑走过来之后不再指路', () => {
    expect(
      kitchenGuideTarget({ ...base, phase: 'haystack', suspectStarted: true }),
    ).toBeNull();
  });

  it('第四、五幕已经换上老肯/老麦的皮 → 没有可追踪的人', () => {
    expect(kitchenGuideTarget({ ...base, phase: 'follow', disguised: true })).toBeNull();
    expect(kitchenGuideTarget({ ...base, phase: 'flight', disguised: true })).toBeNull();
  });

  it('无关的幕（探索/躲屏风/结束）→ null', () => {
    for (const phase of ['intro', 'explore', 'gate', 'hide', 'return', 'expelled', 'done', 'failed']) {
      expect(kitchenGuideTarget({ ...base, phase })).toBeNull();
    }
  });

  it('指针朝向：正东 ≈ 0、正南 ≈ π/2', () => {
    expect(kitchenGuideBearing({ x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(0, 6);
    expect(kitchenGuideBearing({ x: 0, y: 0 }, { x: 0, y: 10 })).toBeCloseTo(Math.PI / 2, 6);
    expect(kitchenGuideBearing({ x: 0, y: 0 }, { x: 0, y: -10 })).toBeCloseTo(-Math.PI / 2, 6);
  });
});

describe('指引盘 · 场景接线（源码级）', () => {
  const source = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');

  it('目标交给纯函数，不在场景里写 if', () => {
    expect(source).toContain('kitchenGuideTarget({');
    expect(source).toContain('suspectStarted: this.stoveSuspectStarted');
  });

  it('跟随段指向老肯（不许指老麦）', () => {
    const from = source.indexOf('private guideTargetPoint(');
    expect(from).toBeGreaterThan(-1);
    const to = source.indexOf('private drawAlertBorder(', from);
    const body = source.slice(from, to);
    expect(body).toContain('this.pairKen?.position');
    expect(body).not.toContain('this.pairMai');
  });

  it('对话/菜单/卡面/演出/转场期间一律收掉盘', () => {
    const from = source.indexOf('private syncGuideDisc()');
    expect(from).toBeGreaterThan(-1);
    const to = source.indexOf('private guideTargetPoint(', from);
    const body = source.slice(from, to);
    for (const flag of [
      'this.dialogue !== null',
      'this.cardVisible',
      'this.warping',
      'this.menuModal?.open === true',
      'this.mapOpen',
      'this.ended',
    ]) {
      expect(body).toContain(flag);
    }
    // 收敛点必须在 update 的最前面（那之后的暂停分支都会提前 return）。
    expect(source.indexOf('this.syncGuideDisc();')).toBeLessThan(
      source.indexOf('this.syncDisguiseBody(dt);'),
    );
  });
});