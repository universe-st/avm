import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kitchenGuideTarget, type KitchenGuideInput } from '../src/story/ch01-kitchen-guide';

/**
 * 邮件 254 第 4 条 / 邮件 256 第 2 条：追踪段「剧情该指谁」的**目标选择**。
 *
 * 脚下圆盘已整个退场（2026-12-12 邮件 256 用户原话「画风太突兀，不要了」），
 * 但「自动追踪指谁、什么时候改指、什么时候收起来」仍是规则，必须在这里守住——
 * 尤其是「跟随段不许指老麦」（AGENTS §44）。画面两态（星标/边界箭头）在
 * `test/quest-marker.test.ts` 与实机证据里验。
 */
const base: KitchenGuideInput = {
  phase: 'pair',
  hidden: null,
  suspectStarted: false,
  disguised: false,
};

describe('自动追踪目标 · 纯函数', () => {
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

});

describe('追踪标记 · 场景接线（源码级）', () => {
  const source = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));

  it('目标交给纯函数，不在场景里写 if', () => {
    expect(source).toContain('kitchenGuideTarget({');
    expect(source).toContain('suspectStarted: this.stoveSuspectStarted');
  });

  it('跟随段指向老肯（不许指老麦）', () => {
    const from = source.indexOf('private guideTargetPoint(');
    expect(from).toBeGreaterThan(-1);
    const to = source.indexOf('警觉满格：被梦域吐出去', from);
    const body = source.slice(from, to);
    expect(body).toContain('this.pairKen?.position');
    expect(body).not.toContain('this.pairMai');
  });

  it('对话/菜单/卡面/演出/转场期间一律收掉标记', () => {
    const from = source.indexOf('private syncQuestMarkers()');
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
    expect(source.indexOf('this.syncQuestMarkers();')).toBeLessThan(
      source.indexOf('this.syncDisguiseBody(dt);'),
    );
  });
});
